// SHED: the original two-player duel (one screen, 2D or 3D).
(() => {
'use strict';
// ======================================================================
//  constants
// ======================================================================
let duelActive = false;
const W = 1280, H = 720;
const MIN_MASS = 5, START_MASS = 100, WIN_ROUNDS = 3;
const HUNGER_AT = 50;               // seconds into a round before the core starts feeding on players
const CORE_X = W / 2, CORE_Y = H / 2;
const CORE_PULL_R = 360;
const ERUPT_AT = 55;
const PILLARS = [ {x:430,y:200,r:40},{x:430,y:520,r:40},{x:850,y:200,r:40},{x:850,y:520,r:40} ];

const css = getComputedStyle(document.documentElement);
const tok = n => css.getPropertyValue(n).trim();
const COL = { sol: tok('--sol'), nox: tok('--nox'), core: tok('--core'), grid: tok('--grid'),
  floor: tok('--floor'), ground: tok('--ground'), danger: tok('--danger'), text: tok('--text'), muted: tok('--muted'), line: tok('--line') };
function rgba(hex, a) {
  const h = hex.replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
}
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const radiusOf = m => 4 * Math.sqrt(Math.max(m, 0)) + 3;
const speedOf = m => Math.min(470, 255 * Math.pow(40 / Math.max(m, 1), 0.36));
const bulletR = m => 2.8 * Math.sqrt(m) + 2.5;
const coreR = () => 16 + 2.4 * Math.sqrt(core.mass);

// ======================================================================
//  canvas
// ======================================================================
const stage = document.getElementById('stage');
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
let dpr = 1, compact = false;
// view: how the 1280x720 world maps onto the stage. Upright screens rotate the world a quarter turn,
// so SOL sits at the bottom edge and NOX at the top (tabletop mode).
let view = { w: 1, h: 1, k: 1, ox: 0, oy: 0, aw: 1, ah: 1, portrait: false, strip: 0 };
const coarse = matchMedia('(pointer: coarse)');
function resize() {
  const r = stage.getBoundingClientRect();
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.max(1, Math.round(r.width * dpr));
  cv.height = Math.max(1, Math.round(r.height * dpr));
  compact = coarse.matches || Math.min(innerWidth, innerHeight) < 560;
  document.body.classList.toggle('compact', compact);
  const w = Math.max(1, r.width), h = Math.max(1, r.height), portrait = h > w * 1.05;
  document.body.classList.toggle('portrait', portrait);
  let k, strip = 0;
  if (portrait) { strip = compact ? clamp(h * 0.055, 30, 50) : 0; k = Math.min(w / H, (h - 2 * strip) / W); }
  else k = Math.min(w / W, h / H);
  const aw = (portrait ? H : W) * k, ah = (portrait ? W : H) * k;
  view = { w, h, k, portrait, strip, aw, ah, ox: (w - aw) / 2, oy: (h - ah) / 2 };
  if (typeof pointers !== 'undefined') { pointers.clear(); refreshTouch(); }
  if (typeof R3 !== 'undefined' && R3) { glCanvas.hidden = !use3D; if (use3D) fit3D(); }
}
new ResizeObserver(() => resize()).observe(stage);
const screenVecToWorld = (dx, dy) => view.portrait ? { x: -dy, y: dx } : { x: dx, y: dy };

const stain = document.createElement('canvas'); stain.width = W; stain.height = H;
const sctx = stain.getContext('2d');

// ======================================================================
//  audio (synthesised, no files)
// ======================================================================
let AC = null, master = null, muted = false, noiseBuf = null;
try { muted = localStorage.getItem('shed-muted') === '1'; } catch (e) {}
function unlockAudio() {
  if (!AC) {
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      master = AC.createGain(); master.gain.value = 0.45; master.connect(AC.destination);
      noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { AC = null; }
  } else if (AC.state === 'suspended') AC.resume();
}
function tone(f, dur, o = {}) {
  if (!AC || muted) return;
  const t = AC.currentTime + (o.delay || 0);
  const osc = AC.createOscillator(), g = AC.createGain();
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(f, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.vol || 0.15, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g); g.connect(master); osc.start(t); osc.stop(t + dur + 0.03);
}
function noise(dur, o = {}) {
  if (!AC || muted || !noiseBuf) return;
  const t = AC.currentTime + (o.delay || 0);
  const src = AC.createBufferSource(); src.buffer = noiseBuf;
  const f = AC.createBiquadFilter(); f.type = o.type || 'lowpass'; f.Q.value = o.q || 0.8;
  f.frequency.setValueAtTime(o.freq || 1200, t);
  if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
  const g = AC.createGain();
  g.gain.setValueAtTime(o.vol || 0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(master); src.start(t); src.stop(t + dur + 0.03);
}
const throttle = {};
function once(key, ms) { const n = performance.now(); if ((throttle[key] || 0) > n) return false; throttle[key] = n + ms; return true; }
const SFX = {
  shoot(ch) { tone(560 - 300 * ch, 0.1 + 0.12 * ch, { type: 'square', vol: 0.05 + 0.05 * ch, to: 140 - 60 * ch }); noise(0.08 + 0.1 * ch, { freq: 2400, to: 400, vol: 0.06 + 0.08 * ch }); },
  dry() { if (once('dry', 120)) tone(180, 0.06, { type: 'square', vol: 0.04 }); },
  hit(m) { noise(0.18, { freq: 900, to: 120, vol: 0.18 + m * 0.015 }); tone(160, 0.18, { type: 'sine', vol: 0.2, to: 50 }); },
  pickup(n) { if (once('pick', 35)) tone(520 + Math.min(n, 20) * 38, 0.06, { type: 'triangle', vol: 0.045 }); },
  dash() { noise(0.22, { type: 'bandpass', freq: 500, to: 3000, q: 2, vol: 0.18 }); },
  ram() { tone(90, 0.25, { type: 'sawtooth', vol: 0.12, to: 40 }); noise(0.2, { freq: 600, vol: 0.2 }); },
  engulf() { if (once('engulf', 110)) tone(70 + Math.random() * 30, 0.12, { type: 'sawtooth', vol: 0.05, to: 50 }); },
  clash() { tone(1500, 0.08, { type: 'triangle', vol: 0.07, to: 900 }); noise(0.06, { type: 'highpass', freq: 3000, vol: 0.08 }); },
  bounce() { if (once('bnc', 50)) tone(320, 0.04, { type: 'triangle', vol: 0.025 }); },
  swallow() { if (once('swl', 70)) tone(110, 0.1, { type: 'sine', vol: 0.06, to: 60 }); },
  warn() { for (let i = 0; i < 4; i++) tone(220 + i * 70, 0.16, { type: 'square', vol: 0.05, delay: i * 0.4 }); },
  erupt() { noise(1.1, { freq: 1600, to: 60, vol: 0.4 }); tone(70, 0.9, { type: 'sine', vol: 0.35, to: 28 }); },
  pop() { noise(1.2, { freq: 3000, to: 80, vol: 0.45 }); tone(480, 0.7, { type: 'sawtooth', vol: 0.12, to: 40 }); tone(60, 1, { vol: 0.35, to: 25 }); },
  beep(hi) { tone(hi ? 880 : 440, hi ? 0.35 : 0.12, { type: 'square', vol: 0.06 }); },
  hunger() { tone(55, 1.4, { type: 'sawtooth', vol: 0.12, to: 40 }); tone(82, 1.4, { type: 'sawtooth', vol: 0.08, to: 60 }); },
};

// ======================================================================
//  input
// ======================================================================
const keys = new Set();
const tapped = new Set();   // keys pressed since the last frame, so very quick taps still register
// the shared key map, so keys players remap in the lobby work here too
const BIND = window.SHED.BIND;
const BLOCK = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Slash', 'Period', 'Quote']);
addEventListener('keydown', e => {
  if (!duelActive) return;
  if (BLOCK.has(e.code)) e.preventDefault();
  const fresh = !keys.has(e.code);
  keys.add(e.code); tapped.add(e.code); unlockAudio();
  if (fresh) onMenuKey(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

// gamepads: two pads -> one each; a single pad goes to NOX (SOL keeps WASD)
let pads = [], padPrev = [{}, {}];
function pollPads() {
  const list = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
  pads = list.length >= 2 ? [list[0], list[1]] : list.length === 1 ? [null, list[0]] : [null, null];
  for (let i = 0; i < 2; i++) {
    const p = pads[i]; if (!p) continue;
    const bt = n => !!(p.buttons[n] && p.buttons[n].pressed);
    const now = { a: bt(0) || bt(7) || bt(5), start: bt(9) };
    if (now.a && !padPrev[i].a) onMenuPad(i, 'fire');
    if (now.start && !padPrev[i].start) onMenuPad(i, 'start');
    padPrev[i] = now;
  }
}
const dz = v => Math.abs(v) < 0.22 ? 0 : v;

// touch: each player owns one half of the screen. Controls live in screen space (CSS px of the stage).
var pointers = new Map();
let touchMode = false;
const touch = [0, 1].map(() => ({ stick: null, fire: false, dash: false, aim: null, aimPtr: null, used: false }));
function setTouchMode(v) { touchMode = v; document.body.classList.toggle('touch', v); }
function touchLayout() {
  const v = view, u = clamp(Math.min(v.w, v.h) * 0.1, 34, 60), dr = u * 0.64;
  let p1;
  if (v.portrait) {
    const by = v.h - v.strip - u * 1.3;
    p1 = { fire: { x: v.w - u * 1.35, y: by, r: u }, dash: { x: v.w - u * 3.3, y: by + u * 0.4, r: dr } };
    // NOX's controls are SOL's turned half a circle, so they sit under NOX's right thumb
    return { u, pads: [p1, { fire: { x: v.w - p1.fire.x, y: v.h - p1.fire.y, r: u }, dash: { x: v.w - p1.dash.x, y: v.h - p1.dash.y, r: dr } }] };
  }
  const by = v.h - u * 1.3;
  p1 = { fire: { x: u * 1.35, y: by, r: u }, dash: { x: u * 3.3, y: by + u * 0.4, r: dr } };
  return { u, pads: [p1, { fire: { x: v.w - p1.fire.x, y: by, r: u }, dash: { x: v.w - p1.dash.x, y: p1.dash.y, r: dr } }] };
}
function ptrPos(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
function refreshTouch() {
  const R = touchLayout().u * 1.25;
  for (const t of touch) { t.fire = false; t.dash = false; t.stick = null; t.aim = null; t.aimPtr = null; }
  for (const p of pointers.values()) {
    const t = touch[p.pl]; t.used = true;
    const dx = p.x - p.ox, dy = p.y - p.oy, m = Math.hypot(dx, dy);
    if (p.kind === 'fire') {
      t.fire = true; t.aimPtr = p;
      if (m > 16) { const a = screenVecToWorld(dx / m, dy / m); t.aim = a; }
    } else if (p.kind === 'dash') t.dash = true;
    else {
      const k = m > R ? R / m : 1, sx = m < 5 ? 0 : dx * k / R, sy = m < 5 ? 0 : dy * k / R;
      const wv = screenVecToWorld(sx, sy);
      t.stick = { ox: p.ox, oy: p.oy, sx, sy, R, dx: wv.x, dy: wv.y };
    }
  }
}
document.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !touchMode) setTouchMode(true); }, true);
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse') return;
  e.preventDefault(); unlockAudio(); setTouchMode(true);
  const g = ptrPos(e), v = view;
  const pl = v.portrait ? (g.y > v.h / 2 ? 0 : 1) : (g.x < v.w / 2 ? 0 : 1);
  const b = touchLayout().pads[pl];
  let kind = 'stick';
  if (Math.hypot(g.x - b.fire.x, g.y - b.fire.y) < b.fire.r * 1.3) kind = 'fire';
  else if (Math.hypot(g.x - b.dash.x, g.y - b.dash.y) < b.dash.r * 1.4) kind = 'dash';
  // one finger per control: a new finger on the same control replaces the old one
  for (const [id, q] of pointers) if (q.pl === pl && q.kind === kind) pointers.delete(id);
  const o = kind === 'fire' ? b.fire : { x: g.x, y: g.y };
  pointers.set(e.pointerId, { pl, kind, ox: o.x, oy: o.y, x: g.x, y: g.y });
  try { cv.setPointerCapture(e.pointerId); } catch (err) {}
  refreshTouch();
});
cv.addEventListener('pointermove', e => { const p = pointers.get(e.pointerId); if (!p) return; const g = ptrPos(e); p.x = g.x; p.y = g.y; refreshTouch(); });
const endPtr = e => { pointers.delete(e.pointerId); refreshTouch(); };
cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr);
function buzz(ms) { if (!touchMode) return; try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} }

function readInput(i) {
  const b = BIND[i]; const k = a => a.some(c => keys.has(c) || tapped.has(c));
  let mx = (k(b.right) ? 1 : 0) - (k(b.left) ? 1 : 0);
  let my = (k(b.down) ? 1 : 0) - (k(b.up) ? 1 : 0);
  let fire = k(b.fire), dash = k(b.dash), aimx = 0, aimy = 0;
  const pad = pads[i];
  if (pad) {
    mx += dz(pad.axes[0] || 0); my += dz(pad.axes[1] || 0);
    aimx = dz(pad.axes[2] || 0); aimy = dz(pad.axes[3] || 0);
    const bt = n => !!(pad.buttons[n] && pad.buttons[n].pressed);
    fire = fire || bt(7) || bt(0) || bt(5);
    dash = dash || bt(4) || bt(1);
  }
  const t = touch[i];
  if (t.stick) { mx += t.stick.dx; my += t.stick.dy; }
  if (t.aim) { aimx = t.aim.x; aimy = t.aim.y; }
  fire = fire || t.fire; dash = dash || t.dash;
  let mag = Math.hypot(mx, my); if (mag > 1) { mx /= mag; my /= mag; mag = 1; }
  return { mx, my, mag, fire, dash, aimx, aimy, aimMag: Math.hypot(aimx, aimy), snap: !!t.aim, touch: touchMode && t.used };
}

// ======================================================================
//  world state
// ======================================================================
let state = 'title';          // title | countdown | play | roundEnd | over
let paused = false;
let players = [], bullets = [], shards = [], parts = [], rings = [];
let core = null;
let scores = [0, 0], roundTime = 0, countT = 0, roundEndT = 0, slowmo = 0, shake = 0, clock = 0;
let hungerOn = false, banner = null, lastWinner = -1;
const matchStats = [null, null];
const ready = [false, false];

function newStats() { return { shots: 0, hits: 0, dealt: 0, eaten: 0, peak: START_MASS, rams: 0 }; }
function makePlayer(i) {
  return {
    i, name: i ? 'NOX' : 'SOL', col: i ? COL.nox : COL.sol,
    x: i ? W - 170 : 170, y: H / 2, vx: 0, vy: 0, mass: START_MASS,
    ax: i ? -1 : 1, ay: 0, charge: 0, charging: false, cd: 0, dashCd: 0, dashT: 0, dashHit: false,
    inv: 0, flash: 0, alive: true, phase: Math.random() * 9, blink: 0, blinkT: rand(2, 5),
    squash: 0, prevFire: false, prevDash: false, combo: 0, comboT: 0, eatGlow: 0,
  };
}
function resetCore() { core = { mass: 14, state: 'feed', t: 0, spin: 0, pulse: 0 }; }

function startMatch() {
  scores = [0, 0]; matchStats[0] = newStats(); matchStats[1] = newStats();
  ready[0] = ready[1] = false;
  showOverlay(null);
  startRound();
}
function startRound() {
  players = [makePlayer(0), makePlayer(1)];
  bullets = []; shards = []; parts = []; rings = [];
  resetCore(); sctx.clearRect(0, 0, W, H);
  roundTime = 0; hungerOn = false; slowmo = 0;
  state = 'countdown'; countT = 3.2; lastBeep = 4;
  const r = scores[0] + scores[1] + 1;
  const matchPoint = scores[0] === WIN_ROUNDS - 1 || scores[1] === WIN_ROUNDS - 1;
  banner = { text: `Round ${r}`, sub: matchPoint ? 'Match point' : 'First to 3', t: 0, dur: 2.2, col: COL.text };
}
let lastBeep = 4;

// ======================================================================
//  spawning helpers
// ======================================================================
function spawnShards(x, y, mass, o = {}) {
  if (mass <= 0.05) return;
  const n = Math.max(1, Math.round(mass / (o.chunk || 1.4)));
  const m = mass / n;
  for (let k = 0; k < n; k++) {
    let a = rand(0, Math.PI * 2);
    if (o.dir !== undefined) a = o.dir + rand(-(o.spread || 1), o.spread || 1);
    const sp = rand(o.minSp || 60, o.maxSp || 260);
    shards.push({
      x: x + rand(-3, 3), y: y + rand(-3, 3),
      vx: Math.cos(a) * sp + (o.vx || 0), vy: Math.sin(a) * sp + (o.vy || 0),
      m, col: o.col || COL.core, age: 0,
      noPick: o.noPick === undefined ? -1 : o.noPick, noPickT: o.noPickT || 0,
      coreImmune: o.coreImmune || 0,
      rot: rand(0, 6.28), spin: rand(-8, 8), tw: rand(0, 6.28),
    });
  }
}
function burst(x, y, col, n, o = {}) {
  for (let k = 0; k < n; k++) {
    const a = o.dir !== undefined ? o.dir + rand(-(o.spread || 0.6), o.spread || 0.6) : rand(0, 6.28);
    const sp = rand(o.min || 60, o.max || 320);
    const life = rand(o.lmin || 0.25, o.lmax || 0.7);
    parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, max: life, size: rand(o.smin || 1.5, o.smax || 4), col, drag: o.drag || 3 });
  }
}
function ring(x, y, col, r0, vr, life, w) { rings.push({ x, y, r: r0, vr, life, max: life, col, w: w || 3 }); }
function splat(x, y, col, r, a) {
  sctx.globalAlpha = a; sctx.fillStyle = col;
  for (let k = 0; k < 4; k++) { sctx.beginPath(); sctx.arc(x + rand(-r, r) * 0.6, y + rand(-r, r) * 0.6, r * rand(0.3, 0.8), 0, 6.28); sctx.fill(); }
  sctx.globalAlpha = 1; stainDirty = true;
}
let stainDirty = true;
function addShake(v) { shake = Math.min(30, shake + v); }

// ======================================================================
//  actions
// ======================================================================
function assistAngle(p, ang) {
  const o = players[1 - p.i]; if (!o.alive) return ang;
  const ea = Math.atan2(o.y - p.y, o.x - p.x);
  const d = angDiff(ea, ang);
  return Math.abs(d) < (p.assist || 0.32) ? ang + d * 0.75 : ang;
}
function shoot(p) {
  const ch = p.charge;
  let cost = 2.5 + 9.5 * Math.pow(ch, 1.3);
  cost = Math.min(cost, p.mass - MIN_MASS - 0.5);
  if (cost < 1) { SFX.dry(); return; }
  const ang = assistAngle(p, Math.atan2(p.ay, p.ax));
  const c = Math.cos(ang), s = Math.sin(ang);
  const r = bulletR(cost), pr = radiusOf(p.mass);
  const sp = 790 - 180 * ch;
  p.mass -= cost;
  bullets.push({ x: p.x + c * (pr + r + 2), y: p.y + s * (pr + r + 2), vx: c * sp + p.vx * 0.25, vy: s * sp + p.vy * 0.25,
    mass: cost, r, owner: p.i, age: 0, col: p.col, trail: [], ch });
  const rec = 30 + cost * 16;
  p.vx -= c * rec; p.vy -= s * rec;
  p.cd = 0.13 + 0.12 * ch; p.squash = 0.12 + 0.25 * ch;
  matchStats[p.i].shots++;
  burst(p.x + c * pr, p.y + s * pr, p.col, 4 + Math.round(ch * 10), { dir: ang, spread: 0.5, min: 80, max: 380 });
  SFX.shoot(ch);
  if (ch > 0.6) addShake(3 * ch);
}
function dash(p, inp) {
  if (p.dashCd > 0 || p.mass < MIN_MASS + 4) return;
  let dx = inp.mag > 0.2 ? inp.mx / inp.mag : p.ax, dy = inp.mag > 0.2 ? inp.my / inp.mag : p.ay;
  p.vx = dx * 920; p.vy = dy * 920;
  p.dashT = 0.17; p.inv = 0.22; p.dashCd = 0.95; p.dashHit = false;
  const shed = 2.5; p.mass -= shed;
  spawnShards(p.x - dx * radiusOf(p.mass), p.y - dy * radiusOf(p.mass), shed, { col: p.col, dir: Math.atan2(-dy, -dx), spread: 0.6, minSp: 40, maxSp: 160, noPick: p.i, noPickT: 0.6 });
  ring(p.x, p.y, p.col, radiusOf(p.mass), 260, 0.3, 2);
  SFX.dash();
}
function damage(target, amount, x, y, dirx, diry, col, attacker) {
  const loss = Math.min(amount, target.mass);
  target.mass -= loss;
  target.flash = 0.18; buzz(25);
  if (attacker !== undefined) matchStats[attacker].dealt += loss;
  spawnShards(x, y, loss, { col: target.col, dir: Math.atan2(diry, dirx), spread: 1.4, minSp: 120, maxSp: 420, noPick: target.i, noPickT: 1.3 });
  splat(target.x, target.y, target.col, radiusOf(target.mass) * 0.8, 0.08);
  if (target.mass < MIN_MASS) pop(target);
}
function pop(p) {
  if (!p.alive) return;
  popFocus = { x: p.x, y: p.y };
  p.alive = false;
  spawnShards(p.x, p.y, Math.max(p.mass, 0), { col: p.col, minSp: 80, maxSp: 620 });
  p.mass = 0;
  burst(p.x, p.y, p.col, 70, { min: 120, max: 760, smin: 2, smax: 7, lmin: 0.5, lmax: 1.3, drag: 2 });
  burst(p.x, p.y, COL.core, 30, { min: 60, max: 400, lmin: 0.4, lmax: 0.9 });
  ring(p.x, p.y, p.col, 10, 900, 0.7, 6); ring(p.x, p.y, COL.core, 10, 520, 0.9, 2);
  splat(p.x, p.y, p.col, 70, 0.22);
  addShake(26); slowmo = 1.1; SFX.pop(); buzz(160);
  const o = players[1 - p.i];
  if (state === 'play') {
    state = 'roundEnd'; roundEndT = 2.6;
    if (o.alive) { scores[o.i]++; lastWinner = o.i; banner = { text: `${o.name} takes it`, sub: scores[o.i] >= WIN_ROUNDS ? 'Match over' : `${scores[0]} : ${scores[1]}`, t: 0, dur: 2.4, col: o.col }; }
    else { lastWinner = -1; banner = { text: 'Double pop', sub: 'No point', t: 0, dur: 2.4, col: COL.text }; }
  } else if (state === 'roundEnd' && lastWinner === p.i) {
    // the winner popped during the slow-motion: it becomes a draw
    scores[p.i]--; lastWinner = -1; banner = { text: 'Double pop', sub: 'No point', t: 0, dur: 2.4, col: COL.text };
  }
}
function erupt() {
  const m = core.mass - 12;
  core.mass = 12; core.state = 'feed'; core.t = 0;
  spawnShards(CORE_X, CORE_Y, m, { col: COL.core, minSp: 380, maxSp: 860, coreImmune: 1.4, chunk: 1.6 });
  burst(CORE_X, CORE_Y, COL.core, 80, { min: 200, max: 900, smin: 2, smax: 6, lmin: 0.4, lmax: 1.1, drag: 1.8 });
  burst(CORE_X, CORE_Y, COL.danger, 30, { min: 100, max: 600 });
  ring(CORE_X, CORE_Y, COL.core, 30, 1100, 0.8, 8); ring(CORE_X, CORE_Y, COL.danger, 20, 700, 1, 3);
  for (const p of players) {
    if (!p.alive) continue;
    const dx = p.x - CORE_X, dy = p.y - CORE_Y, d = Math.hypot(dx, dy) || 1;
    const k = Math.max(0, 1 - d / 560) * 900; p.vx += dx / d * k; p.vy += dy / d * k;
  }
  addShake(20); SFX.erupt(); buzz(70);
}

// ======================================================================
//  physics helpers
// ======================================================================
function wallBounce(o, r, rest) {
  let hit = false;
  if (o.x < r) { o.x = r; o.vx = Math.abs(o.vx) * rest; hit = true; }
  else if (o.x > W - r) { o.x = W - r; o.vx = -Math.abs(o.vx) * rest; hit = true; }
  if (o.y < r) { o.y = r; o.vy = Math.abs(o.vy) * rest; hit = true; }
  else if (o.y > H - r) { o.y = H - r; o.vy = -Math.abs(o.vy) * rest; hit = true; }
  return hit;
}
function pillarBounce(o, r, rest) {
  let hit = false;
  for (const pl of PILLARS) {
    const dx = o.x - pl.x, dy = o.y - pl.y, d = Math.hypot(dx, dy), rr = r + pl.r;
    if (d < rr && d > 0.001) {
      const nx = dx / d, ny = dy / d;
      o.x = pl.x + nx * rr; o.y = pl.y + ny * rr;
      const vn = o.vx * nx + o.vy * ny;
      if (vn < 0) { o.vx -= (1 + rest) * vn * nx; o.vy -= (1 + rest) * vn * ny; }
      hit = true;
    }
  }
  return hit;
}

// ======================================================================
//  update
// ======================================================================
function update(rdt) {
  clock += rdt;
  updateBanner(rdt);
  if (paused || state === 'title' || state === 'over') { updateFx(rdt * 0.5); core && (core.spin += rdt * 0.6); return; }

  const ts = slowmo > 0 ? 0.28 : 1;
  slowmo = Math.max(0, slowmo - rdt);
  const dt = rdt * ts;

  if (state === 'countdown') {
    countT -= rdt;
    const n = Math.ceil(countT);
    if (n !== lastBeep && n <= 3 && n >= 1) { SFX.beep(false); lastBeep = n; }
    if (countT <= 0) { state = 'play'; SFX.beep(true); banner = { text: 'Shed!', sub: '', t: 0, dur: 0.9, col: COL.core }; }
  }
  if (state === 'play') {
    roundTime += dt;
    if (!hungerOn && roundTime >= HUNGER_AT) {
      hungerOn = true; SFX.hunger();
      banner = { text: 'The core hungers', sub: 'It now feeds on you', t: 0, dur: 2.4, col: COL.danger };
    }
  }
  if (state === 'roundEnd') {
    roundEndT -= rdt;
    if (roundEndT <= 0) {
      if (scores[0] >= WIN_ROUNDS || scores[1] >= WIN_ROUNDS) endMatch();
      else startRound();
      return;
    }
  }

  const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
  const h = dt / steps;
  const inputs = [readInput(0), readInput(1)];
  for (let s = 0; s < steps; s++) step(h, inputs, s === 0);
  updateFx(dt);
}

function step(dt, inputs, first) {
  const live = state === 'play' || state === 'roundEnd';
  const canAct = state === 'play';

  // ---------------- players ----------------
  for (const p of players) {
    if (!p.alive) continue;
    const inp = inputs[p.i];
    p.cd -= dt; p.dashCd -= dt; p.inv -= dt; p.flash -= dt; p.comboT -= dt; p.eatGlow -= dt;
    p.squash *= Math.exp(-dt * 8);
    p.blinkT -= dt; if (p.blinkT <= 0) { p.blink = 0.14; p.blinkT = rand(2, 5.5); } p.blink -= dt;
    if (p.comboT <= 0) p.combo = 0;

    // aim follows the right stick if present, otherwise the movement direction
    let tx = p.ax, ty = p.ay;
    if (inp.aimMag > 0.35) { tx = inp.aimx; ty = inp.aimy; }
    else if (inp.mag > 0.2) { tx = inp.mx; ty = inp.my; }
    const a0 = Math.atan2(p.ay, p.ax), a1 = Math.atan2(ty, tx);
    const na = a0 + angDiff(a1, a0) * Math.min(1, dt * 20);
    p.ax = Math.cos(na); p.ay = Math.sin(na);
    if (inp.snap) { p.ax = tx; p.ay = ty; }
    p.assist = inp.snap ? 0.12 : inp.touch ? 0.5 : 0.32;

    // movement
    const spd = canAct || state === 'countdown' ? speedOf(p.mass) * (p.charging ? 0.6 : 1) : 0;
    if (p.dashT > 0) { p.dashT -= dt; }
    else {
      const k = Math.min(1, dt * 9);
      p.vx += (inp.mx * spd - p.vx) * k; p.vy += (inp.my * spd - p.vy) * k;
    }
    if (state === 'countdown') { p.vx *= 0.9; p.vy *= 0.9; }

    // shooting and dashing (only during play)
    if (canAct && first) {
      if (inp.fire && !p.prevFire && p.mass <= MIN_MASS + 1.5) SFX.dry();
      if (inp.fire && !p.charging && p.cd <= 0 && p.mass > MIN_MASS + 1.5) { p.charging = true; p.charge = 0; }
      if (!inp.fire && p.charging) { shoot(p); p.charging = false; p.charge = 0; }
      if (inp.dash && !p.prevDash) dash(p, inp);
      p.prevFire = inp.fire; p.prevDash = inp.dash;
    }
    if (p.charging) p.charge = Math.min(1, p.charge + dt / 0.85);
    if (!canAct) p.charging = false;

    // core: gentle pull, painful touch
    const cdx = CORE_X - p.x, cdy = CORE_Y - p.y, cd = Math.hypot(cdx, cdy) || 1;
    const pr = radiusOf(p.mass);
    if (live && cd < 280) { const f = (1 - cd / 280) * (hungerOn ? 260 : 120); p.vx += cdx / cd * f * dt; p.vy += cdy / cd * f * dt; }
    if (live && cd < coreR() + pr * 0.7) {
      const drain = Math.min(p.mass, 20 * dt); p.mass -= drain; core.mass += drain;
      if (Math.random() < 0.5) parts.push({ x: p.x - cdx / cd * pr, y: p.y - cdy / cd * pr, vx: cdx / cd * 200, vy: cdy / cd * 200, life: 0.4, max: 0.4, size: 2.5, col: p.col, drag: 1 });
      p.flash = Math.max(p.flash, 0.05);
      if (p.mass < MIN_MASS) { pop(p); continue; }
    }
    // hunger: bleed mass towards the core
    if (hungerOn && state === 'play') {
      const bleed = Math.min(p.mass, 1.3 * dt); p.mass -= bleed; core.mass += bleed;
      if (Math.random() < 0.25) parts.push({ x: p.x + rand(-pr, pr) * 0.6, y: p.y + rand(-pr, pr) * 0.6, vx: cdx / cd * 160, vy: cdy / cd * 160, life: 0.6, max: 0.6, size: 2, col: p.col, drag: 0.5 });
      if (p.mass < MIN_MASS) { pop(p); continue; }
    }

    p.x += p.vx * dt; p.y += p.vy * dt;
    wallBounce(p, pr, 0.3); pillarBounce(p, pr, 0.3);
    matchStats[p.i].peak = Math.max(matchStats[p.i].peak, p.mass);
  }

  // ---------------- player vs player ----------------
  const A = players[0], B = players[1];
  if (A.alive && B.alive && live) {
    const ra = radiusOf(A.mass), rb = radiusOf(B.mass);
    const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 0.01, rr = ra + rb;
    if (d < rr + 8) {
      const nx = dx / d, ny = dy / d, ov = Math.max(0, rr - d);
      const wa = B.mass / (A.mass + B.mass), wb = 1 - wa;
      A.x -= nx * ov * wa; A.y -= ny * ov * wa; B.x += nx * ov * wb; B.y += ny * ov * wb;
      const rvn = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny;
      if (rvn < 0) {
        const j = -1.6 * rvn / (1 / A.mass + 1 / B.mass);
        A.vx -= j / A.mass * nx; A.vy -= j / A.mass * ny; B.vx += j / B.mass * nx; B.vy += j / B.mass * ny;
      }
      // dash ram
      for (const [p, q, sx] of [[A, B, 1], [B, A, -1]]) {
        if (p.dashT > 0 && !p.dashHit && q.inv <= 0 && state === 'play') {
          p.dashHit = true; matchStats[p.i].rams++;
          q.vx += nx * sx * 520; q.vy += ny * sx * 520;
          burst(q.x - nx * sx * radiusOf(q.mass), q.y - ny * sx * radiusOf(q.mass), COL.core, 18, { min: 100, max: 500 });
          addShake(8); SFX.ram();
          damage(q, 7, q.x, q.y, nx * sx, ny * sx, q.col, p.i);
        }
      }
      // engulf: the bigger blob drinks the smaller one
      if (state === 'play' && A.alive && B.alive) {
        const big = A.mass >= B.mass ? A : B, small = big === A ? B : A;
        if (big.mass > small.mass * 1.18 && small.inv <= 0) {
          const dr = Math.min(small.mass, 32 * dt);
          small.mass -= dr; big.mass += dr; matchStats[big.i].eaten += dr; matchStats[big.i].dealt += dr;
          small.flash = Math.max(small.flash, 0.08); big.eatGlow = 0.2;
          const ex = small.x - big.x, ey = small.y - big.y, ed = Math.hypot(ex, ey) || 1;
          if (Math.random() < 0.6) parts.push({ x: small.x, y: small.y, vx: -ex / ed * 260 + rand(-60, 60), vy: -ey / ed * 260 + rand(-60, 60), life: 0.3, max: 0.3, size: 3, col: small.col, drag: 2 });
          SFX.engulf();
          if (small.mass < MIN_MASS) pop(small);
        }
      }
    }
  }

  // ---------------- bullets ----------------
  const G = 1.1e7 * (0.5 + core.mass / 60);
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.age += dt;
    const dx = CORE_X - b.x, dy = CORE_Y - b.y, d2 = Math.max(dx * dx + dy * dy, 900), d = Math.sqrt(d2);
    const f = Math.min(2600, G / d2);
    b.vx += dx / d * f * dt; b.vy += dy / d * f * dt;
    const fr = Math.exp(-dt * 0.5); b.vx *= fr; b.vy *= fr;
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (first) { b.trail.push(b.x, b.y); if (b.trail.length > 20) b.trail.splice(0, 2); }
    if (wallBounce(b, b.r, 0.78) | pillarBounce(b, b.r, 0.78)) { SFX.bounce(); burst(b.x, b.y, b.col, 3, { min: 40, max: 160, lmax: 0.3 }); }

    let gone = false;
    if (d < coreR()) {
      core.mass += b.mass; burst(b.x, b.y, COL.core, 8, { min: 40, max: 200 }); SFX.swallow(); gone = true;
    }
    if (!gone && Math.hypot(b.vx, b.vy) < 150) {
      spawnShards(b.x, b.y, b.mass, { col: b.col, minSp: 20, maxSp: 120, vx: b.vx * 0.5, vy: b.vy * 0.5 });
      gone = true;
    }
    if (!gone) for (const p of players) {
      if (!p.alive) continue;
      const pr = radiusOf(p.mass);
      if (Math.hypot(p.x - b.x, p.y - b.y) > pr + b.r) continue;
      if (p.i === b.owner) {
        if (b.age > 0.45) { p.mass += b.mass; SFX.pickup(p.combo++); p.comboT = 0.5; burst(b.x, b.y, p.col, 6, { min: 30, max: 140 }); gone = true; break; }
        continue;
      }
      if (p.inv > 0 || state !== 'play') continue;
      const sp = Math.hypot(b.vx, b.vy) || 1;
      const k = b.mass / p.mass;
      p.vx += b.vx * Math.min(1.2, k * 1.4); p.vy += b.vy * Math.min(1.2, k * 1.4);
      // the bullet's own mass splashes back out, plus the chunk it knocks loose
      spawnShards(b.x, b.y, b.mass, { col: b.col, dir: Math.atan2(-b.vy, -b.vx), spread: 1.3, minSp: 80, maxSp: 300 });
      burst(b.x, b.y, p.col, 10 + b.mass * 2, { dir: Math.atan2(b.vy, b.vx), spread: 0.9, min: 100, max: 500, smax: 5 });
      ring(b.x, b.y, b.col, b.r, 300 + b.mass * 20, 0.3, 2);
      addShake(2 + b.mass * 0.8); SFX.hit(b.mass);
      matchStats[b.owner].hits++;
      damage(p, b.mass * 1.6, b.x, b.y, b.vx / sp, b.vy / sp, b.col, b.owner);
      gone = true; break;
    }
    if (gone) { bullets.splice(i, 1); continue; }
  }
  // bullet clashes
  for (let i = bullets.length - 1; i >= 0; i--) {
    const a = bullets[i]; if (!a) continue;
    for (let j = i - 1; j >= 0; j--) {
      const c = bullets[j];
      if (a.owner === c.owner) continue;
      if (Math.hypot(a.x - c.x, a.y - c.y) < a.r + c.r) {
        const mx = (a.x + c.x) / 2, my = (a.y + c.y) / 2;
        spawnShards(mx, my, a.mass, { col: a.col, minSp: 60, maxSp: 260 });
        spawnShards(mx, my, c.mass, { col: c.col, minSp: 60, maxSp: 260 });
        burst(mx, my, COL.core, 16, { min: 120, max: 520, smax: 3 }); ring(mx, my, COL.core, 4, 400, 0.25, 2);
        SFX.clash();
        bullets.splice(i, 1); bullets.splice(j, 1); i--;
        break;
      }
    }
  }

  // ---------------- shards ----------------
  const cr = coreR();
  for (let i = shards.length - 1; i >= 0; i--) {
    const s = shards[i];
    s.age += dt; s.rot += s.spin * dt; s.spin *= Math.exp(-dt);
    const fr = Math.exp(-dt * 2.6); s.vx *= fr; s.vy *= fr;
    // core pull
    const cdx = CORE_X - s.x, cdy = CORE_Y - s.y, cd = Math.hypot(cdx, cdy) || 1;
    if (s.age > s.coreImmune && cd < CORE_PULL_R) {
      const f = (1 - cd / CORE_PULL_R) * (core.state === 'swell' ? 200 : 700) + 60;
      s.vx += cdx / cd * f * dt; s.vy += cdy / cd * f * dt;
      // gentle swirl so it reads as an accretion disc
      s.vx += -cdy / cd * f * 0.35 * dt; s.vy += cdx / cd * f * 0.35 * dt;
    }
    let eaten = false;
    if (s.age > s.coreImmune && cd < cr * 0.85) { core.mass += s.m; eaten = true; if (Math.random() < 0.3) SFX.swallow(); }
    if (!eaten && s.age > 0.22) {
      for (const p of players) {
        if (!p.alive || state === 'countdown') continue;
        if (s.noPick === p.i && s.age < s.noPickT) continue;
        const pr = radiusOf(p.mass), dx = p.x - s.x, dy = p.y - s.y, d = Math.hypot(dx, dy) || 1, mr = pr + 64;
        if (d < mr) {
          const f = 2400 * (1 - d / mr) + 500;
          s.vx += dx / d * f * dt; s.vy += dy / d * f * dt;
          if (d < pr * 0.9 + 4) {
            p.mass += s.m; matchStats[p.i].eaten += s.m;
            p.combo++; p.comboT = 0.45; p.eatGlow = 0.15;
            SFX.pickup(p.combo);
            parts.push({ x: s.x, y: s.y, vx: dx / d * 80, vy: dy / d * 80, life: 0.25, max: 0.25, size: 3, col: s.col, drag: 4 });
            eaten = true; break;
          }
        }
      }
    }
    if (eaten) { shards.splice(i, 1); continue; }
    s.x += s.vx * dt; s.y += s.vy * dt;
    wallBounce(s, 3, 0.5); pillarBounce(s, 3, 0.5);
  }

  // ---------------- core ----------------
  core.spin += dt * (1 + core.mass / 25);
  if (core.state === 'feed' && core.mass >= ERUPT_AT) {
    core.state = 'swell'; core.t = 1.7; SFX.warn();
  }
  if (core.state === 'swell') {
    core.t -= dt; core.pulse += dt;
    if (core.t <= 0) erupt();
  }
}

function updateFx(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const q = parts[i]; q.life -= dt;
    if (q.life <= 0) { parts.splice(i, 1); continue; }
    const fr = Math.exp(-dt * q.drag); q.vx *= fr; q.vy *= fr; q.x += q.vx * dt; q.y += q.vy * dt;
    if (q.h === undefined) { q.h = rand(6, 34); q.vh = rand(-30, 220); }
    q.vh -= 520 * dt; q.h += q.vh * dt; if (q.h < 1) { q.h = 1; q.vh = -q.vh * 0.35; }
  }
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i]; r.life -= dt; r.r += r.vr * dt; r.vr *= Math.exp(-dt * 3);
    if (r.life <= 0) rings.splice(i, 1);
  }
  shake *= Math.exp(-dt * 9);
  // slowly fade old stains
  stainFade += dt;
  if (stainFade > 0.3) {
    stainFade = 0;
    sctx.globalCompositeOperation = 'destination-out'; sctx.fillStyle = 'rgba(0,0,0,0.02)'; sctx.fillRect(0, 0, W, H);
    sctx.globalCompositeOperation = 'source-over'; stainDirty = true;
  }
}
let stainFade = 0;
function updateBanner(dt) { if (banner) { banner.t += dt; if (banner.t > banner.dur) banner = null; } }

// ======================================================================
//  render
// ======================================================================
const floorDots = (() => {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = COL.floor; g.fillRect(0, 0, W, H);
  g.fillStyle = COL.grid;
  for (let x = 20; x < W; x += 40) for (let y = 20; y < H; y += 40) { g.beginPath(); g.arc(x, y, 1.4, 0, 6.28); g.fill(); }
  // concentric survey rings around the core: the floor is marked where the pull begins
  g.strokeStyle = rgba(COL.core, 0.05); g.lineWidth = 1;
  for (let r = 60; r <= CORE_PULL_R; r += 60) { g.beginPath(); g.arc(CORE_X, CORE_Y, r, 0, 6.28); g.stroke(); }
  g.setLineDash([4, 10]); g.strokeStyle = rgba(COL.core, 0.12); g.beginPath(); g.arc(CORE_X, CORE_Y, CORE_PULL_R, 0, 6.28); g.stroke(); g.setLineDash([]);
  // spawn pads
  for (const [x, col] of [[170, COL.sol], [W - 170, COL.nox]]) {
    g.strokeStyle = rgba(col, 0.16); g.lineWidth = 2; g.beginPath(); g.arc(x, H / 2, 54, 0, 6.28); g.stroke();
    g.strokeStyle = rgba(col, 0.08); g.beginPath(); g.arc(x, H / 2, 70, 0, 6.28); g.stroke();
  }
  const vg = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.7);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  return c;
})();

function render() {
  const cw = cv.width, ch = cv.height, v = view;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (R3 && use3D) {
    ctx.clearRect(0, 0, cw, ch);
    render3D();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawLabels3D();
  } else render2DWorld(cw, ch, v);
  overlayLayer();
}
function render2DWorld(cw, ch, v) {
  ctx.fillStyle = COL.ground; ctx.fillRect(0, 0, cw, ch);
  const sx = (Math.random() - 0.5) * shake * v.k, sy = (Math.random() - 0.5) * shake * v.k;
  const K = dpr * v.k;
  if (v.portrait) ctx.setTransform(0, -K, K, 0, dpr * (v.ox + sx), dpr * (v.oy + v.ah + sy));
  else ctx.setTransform(K, 0, 0, K, dpr * (v.ox + sx), dpr * (v.oy + sy));

  // floor
  ctx.drawImage(floorDots, 0, 0);
  ctx.drawImage(stain, 0, 0);
  // arena rim
  ctx.strokeStyle = COL.line; ctx.lineWidth = 3; roundRect(1.5, 1.5, W - 3, H - 3, 18); ctx.stroke();

  drawCore();
  for (const pl of PILLARS) drawPillar(pl);
  drawShards();
  for (const p of players) if (p.alive) drawShadow(p);
  drawBullets();
  for (const p of players) if (p.alive) drawPlayer(p);
  drawFx();
}
function overlayLayer() {
  // everything below is drawn upright in screen space
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const inGame = state === 'play' || state === 'countdown' || state === 'roundEnd';
  if (compact && state !== 'title') drawCompactHud();
  if (touchMode && inGame && !paused) drawTouch();
  drawBanner();
  if (state === 'countdown' && countT > 0 && countT <= 3) drawCount();
}
function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

function drawPillar(pl) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(pl.x + 6, pl.y + 10, pl.r, pl.r * 0.9, 0, 0, 6.28); ctx.fill();
  const g = ctx.createRadialGradient(pl.x - pl.r * 0.4, pl.y - pl.r * 0.4, 2, pl.x, pl.y, pl.r);
  g.addColorStop(0, '#4a4166'); g.addColorStop(1, '#241e36');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(pl.x, pl.y, pl.r, 0, 6.28); ctx.fill();
  ctx.strokeStyle = COL.line; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = rgba(COL.core, 0.08); ctx.beginPath(); ctx.arc(pl.x, pl.y, pl.r * 0.6, 0, 6.28); ctx.stroke();
}

function drawCore() {
  if (!core) return;
  const r = coreR();
  const swell = core.state === 'swell';
  const fill = Math.min(1, core.mass / ERUPT_AT);
  const pulse = swell ? Math.sin(core.pulse * (10 + (1.7 - core.t) * 14)) * 0.5 + 0.5 : 0;
  const R = r * (1 + pulse * 0.15);
  // glow
  ctx.globalCompositeOperation = 'lighter';
  const gl = ctx.createRadialGradient(CORE_X, CORE_Y, R * 0.5, CORE_X, CORE_Y, R * 3.4);
  gl.addColorStop(0, rgba(swell ? COL.danger : COL.core, 0.18 + fill * 0.12 + pulse * 0.2));
  gl.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(CORE_X, CORE_Y, R * 3.4, 0, 6.28); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  // swirl arcs
  ctx.lineCap = 'round';
  for (let k = 0; k < 5; k++) {
    const rr = R * (1.25 + k * 0.32);
    const a = core.spin * (1.4 - k * 0.18) + k * 1.3;
    ctx.strokeStyle = rgba(swell ? COL.danger : COL.core, 0.42 - k * 0.07);
    ctx.lineWidth = 2.6 - k * 0.35;
    ctx.beginPath(); ctx.arc(CORE_X, CORE_Y, rr, a, a + 1.4 + fill); ctx.stroke();
    ctx.beginPath(); ctx.arc(CORE_X, CORE_Y, rr, a + Math.PI, a + Math.PI + 0.8 + fill * 0.6); ctx.stroke();
  }
  // event horizon
  ctx.fillStyle = '#07050c'; ctx.beginPath(); ctx.arc(CORE_X, CORE_Y, R, 0, 6.28); ctx.fill();
  ctx.strokeStyle = swell ? COL.danger : COL.core; ctx.lineWidth = 2.5; ctx.stroke();
  // fill gauge
  ctx.strokeStyle = rgba(swell ? COL.danger : COL.core, 0.7); ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(CORE_X, CORE_Y, R * 0.62, -Math.PI / 2, -Math.PI / 2 + fill * 6.283); ctx.stroke();
  ctx.lineCap = 'butt';
}

function drawShards() {
  for (const s of shards) {
    const z = 2.2 + Math.sqrt(s.m) * 2.4;
    const tw = 0.75 + 0.25 * Math.sin(clock * 5 + s.tw);
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot);
    ctx.fillStyle = s.col; ctx.globalAlpha = tw;
    ctx.beginPath(); ctx.moveTo(0, -z); ctx.lineTo(z * 0.7, 0); ctx.lineTo(0, z); ctx.lineTo(-z * 0.7, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawBullets() {
  ctx.lineCap = 'round';
  for (const b of bullets) {
    const t = b.trail;
    for (let k = 2; k < t.length; k += 2) {
      const a = k / t.length;
      ctx.strokeStyle = rgba(b.col, a * 0.5); ctx.lineWidth = b.r * 2 * a;
      ctx.beginPath(); ctx.moveTo(t[k - 2], t[k - 1]); ctx.lineTo(t[k], t[k + 1]); ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = 'lighter';
  for (const b of bullets) {
    const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r * 2.6);
    g.addColorStop(0, rgba(b.col, 0.55)); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 2.6, 0, 6.28); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  for (const b of bullets) {
    ctx.fillStyle = b.col; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.28); ctx.fill();
    ctx.fillStyle = rgba(COL.core, 0.8); ctx.beginPath(); ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.35, 0, 6.28); ctx.fill();
  }
  ctx.lineCap = 'butt';
}

function drawShadow(p) {
  const r = radiusOf(p.mass);
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(p.x + 5, p.y + r * 0.35 + 6, r * 0.95, r * 0.6, 0, 0, 6.28); ctx.fill();
}

function blobPath(p, r) {
  const n = 48, t = clock;
  const sp = Math.hypot(p.vx, p.vy), va = Math.atan2(p.vy, p.vx);
  const stretch = Math.min(0.2, sp / 2600) + (p.dashT > 0 ? 0.22 : 0);
  const sq = p.squash, aa = Math.atan2(p.ay, p.ax);
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2;
    let k = 1 + 0.045 * Math.sin(t * 3.2 + a * 3 + p.phase) + 0.025 * Math.sin(t * 5.1 - a * 5 + p.phase * 2);
    k *= 1 + stretch * Math.cos(2 * (a - va));
    k *= 1 - sq * 0.5 * Math.cos(2 * (a - aa)) + sq * 0.15;
    const x = p.x + Math.cos(a) * r * k, y = p.y + Math.sin(a) * r * k;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
}

function drawPlayer(p) {
  const r = radiusOf(p.mass);
  const o = players[1 - p.i];
  const aim = assistAngle(p, Math.atan2(p.ay, p.ax));
  // aim guide
  if (state === 'play' || state === 'countdown') {
    const len = 26 + p.charge * 110;
    const c = Math.cos(aim), s = Math.sin(aim);
    ctx.strokeStyle = rgba(p.col, 0.35 + p.charge * 0.5); ctx.lineWidth = 2; ctx.setLineDash([3, 6]);
    ctx.beginPath(); ctx.moveTo(p.x + c * (r + 6), p.y + s * (r + 6)); ctx.lineTo(p.x + c * (r + 6 + len), p.y + s * (r + 6 + len)); ctx.stroke(); ctx.setLineDash([]);
    const hx = p.x + c * (r + 10 + len), hy = p.y + s * (r + 10 + len);
    ctx.fillStyle = rgba(p.col, 0.5 + p.charge * 0.5);
    ctx.beginPath(); ctx.moveTo(hx + c * 8, hy + s * 8); ctx.lineTo(hx - s * 6, hy + c * 6); ctx.lineTo(hx + s * 6, hy - c * 6); ctx.closePath(); ctx.fill();
  }
  const alpha = p.inv > 0 ? 0.55 : 1;
  ctx.globalAlpha = alpha;
  // eat glow
  if (p.eatGlow > 0) {
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(p.x, p.y, r * 0.8, p.x, p.y, r * 1.6);
    g.addColorStop(0, rgba(p.col, 0.35 * p.eatGlow / 0.2)); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.6, 0, 6.28); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }
  // body
  blobPath(p, r);
  const g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.45, r * 0.1, p.x, p.y, r * 1.1);
  g.addColorStop(0, rgba('#ffffff', 0.55)); g.addColorStop(0.18, p.col); g.addColorStop(1, shade(p.col, -0.45));
  ctx.fillStyle = g; ctx.fill();
  if (p.flash > 0) { ctx.fillStyle = rgba('#ffffff', Math.min(0.8, p.flash * 5)); ctx.fill(); }
  ctx.strokeStyle = shade(p.col, 0.35); ctx.lineWidth = 2; ctx.stroke();

  // charge ring
  if (p.charging) {
    ctx.strokeStyle = p.charge >= 1 ? COL.core : p.col; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, r + 7, -Math.PI / 2, -Math.PI / 2 + p.charge * 6.283); ctx.stroke();
    // the chunk being torn off, growing at the front
    const cm = 2.5 + 9.5 * Math.pow(p.charge, 1.3), br = bulletR(Math.min(cm, Math.max(1, p.mass - MIN_MASS - 0.5)));
    ctx.fillStyle = rgba(p.col, 0.9);
    ctx.beginPath(); ctx.arc(p.x + Math.cos(aim) * (r - br * 0.2), p.y + Math.sin(aim) * (r - br * 0.2), br * (0.6 + 0.4 * p.charge), 0, 6.28); ctx.fill();
  }

  // eyes look where you aim; tiny blobs get nervous big eyes
  const nervous = clamp((30 - p.mass) / 25, 0, 1);
  const er = Math.max(3.4, r * (0.2 + nervous * 0.1));
  const look = Math.atan2(p.ay, p.ax);
  const fx = Math.cos(look), fy = Math.sin(look);
  const px = -fy, py = fx;
  const blinkK = p.blink > 0 ? 0.15 : 1;
  for (const side of [-1, 1]) {
    const ex = p.x + fx * r * 0.32 + px * side * r * 0.34, ey = p.y + fy * r * 0.32 + py * side * r * 0.34 - r * 0.06;
    ctx.save(); ctx.translate(ex, ey); ctx.scale(1, blinkK);
    ctx.fillStyle = '#fbf7ff'; ctx.beginPath(); ctx.arc(0, 0, er, 0, 6.28); ctx.fill();
    // pupils glance at the opponent when idle
    let lx = fx, ly = fy;
    if (o && o.alive && Math.hypot(p.vx, p.vy) < 30) { const oa = Math.atan2(o.y - ey, o.x - ex); lx = Math.cos(oa); ly = Math.sin(oa); }
    ctx.fillStyle = '#161022'; ctx.beginPath(); ctx.arc(lx * er * 0.42, ly * er * 0.42, er * (0.5 - nervous * 0.12), 0, 6.28); ctx.fill();
    ctx.restore();
  }
  // brows when charging hard
  if (p.charge > 0.4) {
    ctx.strokeStyle = shade(p.col, -0.6); ctx.lineWidth = Math.max(2, r * 0.06); ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const bx = p.x + fx * r * 0.32 + px * side * r * 0.34, by = p.y + fy * r * 0.32 + py * side * r * 0.34 - r * 0.06 - er * 1.25;
      ctx.beginPath(); ctx.moveTo(bx - px * side * er * 0.9, by - er * 0.35); ctx.lineTo(bx + px * side * er * 0.4, by + er * 0.15); ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }
  ctx.globalAlpha = 1;
  // mass label, turned to face its owner when the arena is rotated
  const lr = view.portrait ? (p.i === 0 ? Math.PI / 2 : -Math.PI / 2) : 0;
  const lox = view.portrait ? (p.i === 0 ? -1 : 1) : 0, loy = view.portrait ? 0 : 1;
  ctx.save(); ctx.translate(p.x + lox * (r + 16), p.y + loy * (r + 16)); ctx.rotate(lr);
  ctx.font = '600 13px "IBM Plex Mono", ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = rgba(COL.text, 0.75);
  ctx.fillText(Math.max(0, Math.round(p.mass)), 0, 0);
  if (p.dashCd <= 0) { ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(0, 14, 2.5, 0, 6.28); ctx.fill(); }
  ctx.restore();
}
function shade(hex, k) {
  const h = hex.replace('#', ''); const n = parseInt(h, 16);
  let r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
  if (k < 0) { r *= 1 + k; g *= 1 + k; b *= 1 + k; } else { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function drawFx() {
  ctx.globalCompositeOperation = 'lighter';
  for (const q of parts) {
    const a = q.life / q.max;
    ctx.fillStyle = rgba(q.col, a);
    ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (0.4 + a * 0.6), 0, 6.28); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  for (const r of rings) {
    ctx.strokeStyle = rgba(r.col, r.life / r.max * 0.8); ctx.lineWidth = r.w;
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 6.28); ctx.stroke();
  }
}

// where screen-space text goes: one spot facing SOL, plus one turned toward NOX in tabletop mode
function textSpots(frac) {
  const v = view;
  if (v.portrait) return [[v.w / 2, v.oy + v.ah * (1 - frac), 0], [v.w / 2, v.oy + v.ah * frac, Math.PI]];
  return [[v.ox + v.aw / 2, v.oy + v.ah * frac, 0]];
}
function fitFont(text, weight, size, family, maxW) {
  ctx.font = `${weight} ${size}px ${family}`;
  const w = ctx.measureText(text).width;
  if (w > maxW) { size = Math.max(10, size * maxW / w); ctx.font = `${weight} ${size}px ${family}`; }
  return size;
}
function drawBanner() {
  if (!banner) return;
  const t = banner.t, d = banner.dur, v = view;
  const a = Math.min(1, t / 0.15, (d - t) / 0.35);
  const s = 1 + Math.max(0, 0.25 - t) * 1.2;
  const base = v.portrait ? clamp(56 * v.k * 1.6, 24, 60) : clamp(64 * v.k, 24, 64);
  for (const [x, y, rot] of textSpots(v.portrait ? 0.22 : 0.3)) {
    ctx.save(); ctx.globalAlpha = Math.max(0, a);
    ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const fs = fitFont(banner.text, 900, base, 'Unbounded, "Arial Black", sans-serif', v.aw * 0.88);
    ctx.lineJoin = 'round'; ctx.lineWidth = fs * 0.16; ctx.strokeStyle = rgba(COL.ground, 0.85); ctx.strokeText(banner.text, 0, 0);
    ctx.fillStyle = banner.col; ctx.fillText(banner.text, 0, 0);
    if (banner.sub) {
      const ss = Math.max(11, fs * 0.3);
      ctx.font = `700 ${ss}px Manrope, system-ui, sans-serif`;
      ctx.fillStyle = COL.text; ctx.lineWidth = ss * 0.35; ctx.strokeText(banner.sub.toUpperCase(), 0, fs * 0.85); ctx.fillText(banner.sub.toUpperCase(), 0, fs * 0.85);
    }
    ctx.restore();
  }
}
function drawCount() {
  const n = Math.ceil(countT), f = countT - Math.floor(countT), v = view;
  const base = (v.portrait ? clamp(90 * v.k * 1.25, 40, 100) : clamp(100 * v.k, 40, 110)) * (1 + (1 - f) * 0.4);
  for (const [x, y, rot] of textSpots(v.portrait ? 0.43 : 0.58)) {
    ctx.save(); ctx.globalAlpha = Math.min(1, f * 2.5);
    ctx.translate(x, y); ctx.rotate(rot);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `900 ${base}px Unbounded, "Arial Black", sans-serif`;
    ctx.lineJoin = 'round'; ctx.lineWidth = base * 0.12; ctx.strokeStyle = rgba(COL.ground, 0.85); ctx.strokeText(n, 0, 0);
    ctx.fillStyle = COL.core; ctx.fillText(n, 0, 0);
    ctx.restore();
  }
}
function drawTouch() {
  const L = touchLayout(), v = view;
  for (let i = 0; i < 2; i++) {
    const b = L.pads[i], col = i ? COL.nox : COL.sol, t = touch[i], p = players[i];
    const rot = v.portrait && i === 1 ? Math.PI : 0;
    // SHOOT: charge ring around the button; DASH: cooldown sweep
    for (const [key, label] of [['fire', 'SHOOT'], ['dash', 'DASH']]) {
      const c = b[key], on = t[key];
      ctx.fillStyle = rgba(col, on ? 0.42 : 0.13); ctx.strokeStyle = rgba(col, 0.6); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, 6.28); ctx.fill(); ctx.stroke();
      if (key === 'fire' && p && p.charging) {
        ctx.strokeStyle = p.charge >= 1 ? COL.core : col; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(c.x, c.y, c.r + 6, -Math.PI / 2 + rot, -Math.PI / 2 + rot + p.charge * 6.283); ctx.stroke();
      }
      if (key === 'dash' && p && p.dashCd > 0) {
        ctx.fillStyle = rgba(COL.ground, 0.55);
        ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.arc(c.x, c.y, c.r, -Math.PI / 2 + rot, -Math.PI / 2 + rot + (p.dashCd / 0.95) * 6.283); ctx.closePath(); ctx.fill();
      }
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(rot);
      ctx.fillStyle = rgba(COL.text, 0.9); ctx.font = `800 ${Math.round(c.r * (key === 'fire' ? 0.27 : 0.32))}px Unbounded, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, 0, 0);
      ctx.restore();
    }
    // drag-to-aim line from the SHOOT button
    if (t.aimPtr && t.aim) {
      const a = t.aimPtr;
      ctx.strokeStyle = rgba(col, 0.7); ctx.lineWidth = 3; ctx.setLineDash([4, 6]);
      ctx.beginPath(); ctx.moveTo(a.ox, a.oy); ctx.lineTo(a.x, a.y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(a.x, a.y, 9, 0, 6.28); ctx.fill();
    }
    // movement stick
    if (t.stick) {
      const s = t.stick;
      ctx.strokeStyle = rgba(col, 0.45); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.ox, s.oy, s.R, 0, 6.28); ctx.stroke();
      ctx.fillStyle = rgba(col, 0.5); ctx.beginPath(); ctx.arc(s.ox + s.sx * s.R, s.oy + s.sy * s.R, L.u * 0.45, 0, 6.28); ctx.fill();
    } else if (state === 'countdown') {
      // first-time hint in each player's zone
      const hx = v.portrait ? (i ? v.w * 0.62 : v.w * 0.38) : (i ? v.w * 0.7 : v.w * 0.3);
      const hy = v.portrait ? (i ? v.h * 0.2 : v.h * 0.8) : v.h * 0.72;
      ctx.save(); ctx.translate(hx, hy); ctx.rotate(rot);
      ctx.fillStyle = rgba(col, 0.75); ctx.font = '700 13px Manrope, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('DRAG HERE TO MOVE', 0, 0);
      ctx.restore();
    }
  }
  // seam between the two players' halves
  ctx.strokeStyle = rgba(COL.core, 0.07); ctx.setLineDash([6, 10]); ctx.lineWidth = 1; ctx.beginPath();
  if (v.portrait) { ctx.moveTo(0, v.h / 2); ctx.lineTo(v.w, v.h / 2); } else { ctx.moveTo(v.w / 2, 0); ctx.lineTo(v.w / 2, v.h); }
  ctx.stroke(); ctx.setLineDash([]);
}
// phones: each player's score sits at their own end of the screen
function drawCompactHud() {
  const v = view;
  if (v.portrait) {
    for (let i = 0; i < 2; i++) {
      ctx.save();
      if (i === 1) { ctx.translate(v.w, v.h); ctx.rotate(Math.PI); }
      hudPanel(i, 6, v.h - v.strip, v.w - 12, v.strip, 'strip');
      ctx.restore();
    }
  } else {
    if (R3 && use3D) {
      // the 3D arena narrows towards the back, leaving the screen's top corners free
      const pw = Math.min(220, v.w * 0.26);
      hudPanel(0, 8, 6, pw, 38, 'left'); hudPanel(1, v.w - 8 - pw, 6, pw, 38, 'right');
    } else {
      const pw = Math.min(230, v.aw * 0.3);
      hudPanel(0, v.ox + 12, v.oy + 8, pw, 40, 'left');
      hudPanel(1, v.ox + v.aw - 12 - pw, v.oy + 8, pw, 40, 'right');
    }
  }
}
function hudPanel(i, x, y, w, h, mode) {
  const p = players[i], col = i ? COL.nox : COL.sol, name = i ? 'NOX' : 'SOL';
  const mass = p ? Math.max(0, Math.round(p.mass)) : START_MASS;
  const right = mode === 'right';
  const mid = y + h * 0.42, fs = clamp(h * 0.36, 12, 17);
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${fs}px Unbounded, sans-serif`; ctx.fillStyle = col; ctx.textAlign = right ? 'right' : 'left';
  const nx = right ? x + w : x;
  ctx.fillText(name, nx, mid);
  const nw = ctx.measureText(name).width;
  // round pips
  for (let k = 0; k < WIN_ROUNDS; k++) {
    const px = right ? nx - nw - 12 - k * 14 - 10 : nx + nw + 12 + k * 14;
    ctx.fillStyle = k < scores[i] ? col : COL.grid; ctx.fillRect(px, mid - 3, 10, 6);
  }
  ctx.font = `600 ${fs + 2}px "IBM Plex Mono", monospace`; ctx.fillStyle = COL.text; ctx.textAlign = right ? 'left' : 'right';
  ctx.fillText(mass, right ? x : x + w, mid);
  // mass bar
  const by = y + h * 0.82;
  ctx.fillStyle = COL.grid; ctx.fillRect(x, by - 2, w, 4);
  const fw = w * Math.min(1, mass / 160);
  ctx.fillStyle = col; ctx.fillRect(right ? x + w - fw : x, by - 2, fw, 4);
  if (mode === 'strip') {
    const tsec = Math.floor(roundTime);
    ctx.font = `600 ${fs - 2}px "IBM Plex Mono", monospace`; ctx.textAlign = 'center';
    ctx.fillStyle = hungerOn ? COL.danger : COL.muted;
    ctx.fillText(hungerOn ? 'HUNGER' : `${Math.floor(tsec / 60)}:${String(tsec % 60).padStart(2, '0')}`, x + w / 2, mid);
  }
}


// ======================================================================
//  3D renderer (three.js). Gameplay stays on the flat arena plane:
//  game (x, y) maps to world (x - W/2, height, y - H/2), with Y pointing up.
// ======================================================================
const glCanvas = document.getElementById('gl');
let use3D = true;
try { use3D = localStorage.getItem('shed-view') !== '2d'; } catch (e) {}
let R3 = null;
const X3 = x => x - W / 2, Z3 = y => y - H / 2;
const lowPower = coarse.matches;

function init3D() {
  if (!window.THREE) return null;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  if (!renderer.getContext()) return null;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const V3 = THREE.Vector3, Cl = h => new THREE.Color(h);
  const scene = new THREE.Scene();
  scene.background = Cl(COL.ground);
  const cam = new THREE.PerspectiveCamera(32, 16 / 9, 10, 9000);
  const colors = { sol: Cl(COL.sol), nox: Cl(COL.nox), core: Cl(COL.core), danger: Cl(COL.danger), white: Cl('#ffffff') };
  const colCache = new Map();
  const colOf = hex => { let c = colCache.get(hex); if (!c) { c = Cl(hex); colCache.set(hex, c); } return c; };

  // ---- textures drawn once on 2D canvases ----
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.22, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
  })();
  const discTex = (() => {
    const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
    g.translate(S / 2, S / 2);
    const gr = g.createRadialGradient(0, 0, S * 0.18, 0, 0, S / 2);
    gr.addColorStop(0, 'rgba(255,255,255,0.45)'); gr.addColorStop(0.32, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, S / 2, 0, 6.28); g.fill();
    for (let i = 0; i < 320; i++) {
      const f = rand(0.37, 0.98), r0 = f * S / 2, a0 = rand(0, 6.28);
      g.strokeStyle = `rgba(255,255,255,${(rand(0.08, 0.45) * (1.15 - f)).toFixed(3)})`; g.lineWidth = rand(1, 4.5);
      g.beginPath(); g.arc(0, 0, r0, a0, a0 + rand(0.25, 1.5)); g.stroke();
    }
    return new THREE.CanvasTexture(c);
  })();

  // ---- lights ----
  scene.add(new THREE.HemisphereLight(0xcfc2ff, 0x1d1630, 0.72));
  const sun = new THREE.DirectionalLight(0xfff0dd, 0.62);
  sun.position.set(-380, 1000, 560); sun.castShadow = true;
  const sm = lowPower ? 1024 : 2048; sun.shadow.mapSize.set(sm, sm);
  Object.assign(sun.shadow.camera, { left: -800, right: 800, top: 520, bottom: -520, near: 300, far: 2400 });
  sun.shadow.bias = -0.0006;
  scene.add(sun, sun.target);

  // ---- arena ----
  const floorTex = new THREE.CanvasTexture(floorDots);
  floorTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.92, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const stainTex = new THREE.CanvasTexture(stain);
  const stainMesh = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: stainTex, transparent: true, depthWrite: false }));
  stainMesh.rotation.x = -Math.PI / 2; stainMesh.position.y = 0.5; scene.add(stainMesh);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshStandardMaterial({ color: COL.ground, roughness: 1 }));
  outer.rotation.x = -Math.PI / 2; outer.position.y = -30; outer.receiveShadow = true; scene.add(outer);
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x2a2340, roughness: 0.55, metalness: 0.25 });
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0x51477a });
  const T = 18, WH = 26;
  for (const [w, d, x, z] of [[W + 2 * T, T, 0, -H / 2 - T / 2], [W + 2 * T, T, 0, H / 2 + T / 2], [T, H, -W / 2 - T / 2, 0], [T, H, W / 2 + T / 2, 0]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, WH + 30, d), wallMat); m.position.set(x, (WH - 30) / 2, z);
    m.castShadow = m.receiveShadow = true; scene.add(m);
    const e = new THREE.Mesh(new THREE.BoxGeometry(w, 2, d + 0.5), edgeMat); e.position.set(x, WH + 1, z); scene.add(e);
  }
  const pilMat = new THREE.MeshStandardMaterial({ color: 0x3d3558, roughness: 0.42, metalness: 0.35 });
  const capMat = new THREE.MeshBasicMaterial({ color: COL.core, transparent: true, opacity: 0.22 });
  for (const pl of PILLARS) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(pl.r, pl.r * 1.08, 120, 48), pilMat);
    m.position.set(X3(pl.x), 60, Z3(pl.y)); m.castShadow = m.receiveShadow = true; scene.add(m);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(pl.r * 0.62, 1.4, 8, 48), capMat);
    ring.rotation.x = Math.PI / 2; ring.position.set(X3(pl.x), 120.5, Z3(pl.y)); scene.add(ring);
  }

  // ---- the core: a floating black hole with an accretion disc ----
  const coreG = new THREE.Group(); scene.add(coreG);
  const hole = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshBasicMaterial({ color: 0x040208 }));
  coreG.add(hole);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: COL.core, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  coreG.add(halo);
  const tilt = new THREE.Group(); tilt.rotation.z = 0.22; tilt.rotation.x = 0.12; coreG.add(tilt);
  const discMat = new THREE.MeshBasicMaterial({ map: discTex, color: COL.core, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const disc = new THREE.Mesh(new THREE.RingGeometry(1.25, 3.4, 128, 1), discMat); disc.rotation.x = -Math.PI / 2; tilt.add(disc);
  const disc2Mat = discMat.clone(); disc2Mat.opacity = 0.55;
  const disc2 = new THREE.Mesh(disc.geometry, disc2Mat); disc2.rotation.x = -Math.PI / 2; disc2.scale.setScalar(0.82); tilt.add(disc2);
  const rimMat = new THREE.MeshBasicMaterial({ color: COL.core });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.03, 0.04, 8, 96), rimMat); rim.rotation.x = Math.PI / 2; tilt.add(rim);
  const coreLight = new THREE.PointLight(COL.core, 1.2, 700, 1.2); coreG.add(coreLight);

  // ---- blobs ----
  const sphereGeo = new THREE.SphereGeometry(1, 44, 30);
  const eyeGeo = new THREE.SphereGeometry(1, 20, 14);
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfbf7ff, roughness: 0.22 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x120c1c });
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const pl3 = [0, 1].map(i => {
    const col = i ? COL.nox : COL.sol;
    const geo = sphereGeo.clone();
    const base = Float32Array.from(geo.attributes.position.array);
    const az = new Float32Array(base.length / 3);
    for (let k = 0; k < az.length; k++) az[k] = Math.atan2(base[k * 3 + 2], base[k * 3]);
    const mat = new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.45, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.35, emissive: col, emissiveIntensity: 0.06, transparent: true });
    const body = new THREE.Mesh(geo, mat); body.castShadow = true;
    const g = new THREE.Group(); g.add(body); scene.add(g);
    const eyes = [0, 1].map(() => {
      const w = new THREE.Mesh(eyeGeo, whiteMat), pu = new THREE.Mesh(eyeGeo, pupilMat), br = new THREE.Mesh(boxGeo, pupilMat);
      scene.add(w, pu, br); return { w, pu, br };
    });
    const chunk = new THREE.Mesh(eyeGeo, new THREE.MeshBasicMaterial({ color: col })); scene.add(chunk);
    const light = new THREE.PointLight(col, 0.8, 240, 1.4); scene.add(light);
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(7, 18, 3), new THREE.MeshBasicMaterial({ color: col, transparent: true }));
    arrow.rotation.order = 'YXZ'; scene.add(arrow);
    return { g, body, geo, base, az, mat, eyes, chunk, light, arrow, col: colOf(col), hex: col };
  });

  // ---- bullets and shards as instanced meshes ----
  const MAXB = 160, MAXS = 700;
  const bulletMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial(), MAXB);
  const shardMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.45, flatShading: true, emissive: 0x2a2238 }), MAXS);
  for (const [m, n] of [[bulletMesh, MAXB], [shardMesh, MAXS]]) {
    for (let k = 0; k < n; k++) m.setColorAt(k, colors.white);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.castShadow = true; scene.add(m);
  }

  // ---- additive glow points: particles, bullet glows and trails, aim dots, charge rings ----
  const MAXG = 6000;
  const gPos = new Float32Array(MAXG * 3), gCol = new Float32Array(MAXG * 4), gSize = new Float32Array(MAXG);
  const gGeo = new THREE.BufferGeometry();
  gGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3).setUsage(THREE.DynamicDrawUsage));
  gGeo.setAttribute('rgba', new THREE.BufferAttribute(gCol, 4).setUsage(THREE.DynamicDrawUsage));
  gGeo.setAttribute('size', new THREE.BufferAttribute(gSize, 1).setUsage(THREE.DynamicDrawUsage));
  const glowMat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 500 }, map: { value: glowTex } },
    vertexShader: 'attribute float size; attribute vec4 rgba; varying vec4 vC; uniform float uScale;\n' +
      'void main(){ vC = rgba; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uScale / max(1.0, -mv.z); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec4 vC; uniform sampler2D map;\n' +
      'void main(){ float a = texture2D(map, gl_PointCoord).a; gl_FragColor = vec4(vC.rgb, vC.a * a); }',
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  });
  const glowPts = new THREE.Points(gGeo, glowMat); glowPts.frustumCulled = false; scene.add(glowPts);
  const glow = { n: 0 };
  glow.add = (x, y, z, c, a, size) => {
    if (glow.n >= MAXG) return; const n = glow.n++;
    gPos[n * 3] = x; gPos[n * 3 + 1] = y; gPos[n * 3 + 2] = z;
    gCol[n * 4] = c.r; gCol[n * 4 + 1] = c.g; gCol[n * 4 + 2] = c.b; gCol[n * 4 + 3] = a; gSize[n] = size;
  };

  // ---- shockwave rings ----
  const ringGeo = new THREE.RingGeometry(0.9, 1, 72);
  const ringPool = [...Array(28)].map(() => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); return m;
  });

  return { renderer, scene, cam, colors, colOf, floorTex, stainTex, coreG, hole, halo, disc, disc2, discMat, disc2Mat, rimMat, rim, coreLight,
    pl3, bulletMesh, shardMesh, glow, gGeo, glowMat, ringPool, dummy: new THREE.Object3D(), V3,
    fit: { dir: new V3(0, 1, 0), target: new V3(), d: 1500 }, lastStain: 0, zoom: 0, focus: new V3() };
}

// Fit the camera so the whole arena is on screen, then publish the arena's on-screen bounds
// so banners and touch controls can line up with it.
function fit3D() {
  const R = R3, v = view, cam = R.cam;
  const pr = Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2);
  R.renderer.setPixelRatio(pr); R.renderer.setSize(v.w, v.h, false);
  cam.aspect = v.w / v.h; cam.fov = v.portrait ? 34 : 30; cam.clearViewOffset(); cam.updateProjectionMatrix();
  const elev = v.portrait ? Math.PI / 2 : 0.98;
  const dir = new R.V3(0, Math.sin(elev), Math.cos(elev));
  if (v.portrait) cam.up.set(1, 0, 0); else cam.up.set(0, 1, 0);
  const target = new R.V3(0, 0, v.portrait ? 0 : 10);
  const yLim = 1 - (v.portrait ? 2 * v.strip / v.h : 0) - 0.03, xLim = 0.97;
  const pts = [];
  for (const x of [-W / 2 - 18, W / 2 + 18]) for (const z of [-H / 2 - 18, H / 2 + 18]) for (const y of [0, 28]) pts.push(new R.V3(x, y, z));
  const tmp = new R.V3();
  const place = d => { cam.position.copy(target).addScaledVector(dir, d); cam.lookAt(target); cam.updateMatrixWorld(); };
  const bounds = () => { let a = 9, b = -9, c = 9, e = -9; for (const p of pts) { tmp.copy(p).project(cam); a = Math.min(a, tmp.x); b = Math.max(b, tmp.x); c = Math.min(c, tmp.y); e = Math.max(e, tmp.y); } return { x0: a, x1: b, y0: c, y1: e }; };
  const search = () => {
    let lo = 200, hi = 9000;
    for (let it = 0; it < 26; it++) {
      const mid = (lo + hi) / 2; place(mid); const bb = bounds();
      if (bb.x0 >= -xLim && bb.x1 <= xLim && bb.y0 >= -yLim && bb.y1 <= yLim) hi = mid; else lo = mid;
    }
    place(hi); return hi;
  };
  let d = search();
  // centre the trapezoid vertically, then fit again
  for (let pass = 0; pass < 2; pass++) {
    const bb = bounds(), cy = (bb.y0 + bb.y1) / 2;
    const off = (cam.view && cam.view.enabled ? cam.view.offsetY : 0) - cy * v.h / 2;
    cam.setViewOffset(v.w, v.h, 0, off, v.w, v.h); cam.updateProjectionMatrix();
    d = search();
  }
  R.fit = { dir, target, d };
  R.glowMat.uniforms.uScale.value = (v.h * pr) / (2 * Math.tan(cam.fov * Math.PI / 360));
  // arena floor bounds on screen
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const x of [-W / 2, W / 2]) for (const z of [-H / 2, H / 2]) {
    tmp.set(x, 0, z).project(cam);
    const sx = (tmp.x + 1) / 2 * v.w, sy = (1 - tmp.y) / 2 * v.h;
    x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
  }
  view.ox = x0; view.oy = y0; view.aw = x1 - x0; view.ah = y1 - y0; view.k = view.aw / (v.portrait ? H : W);
}

const _v = { a: null };
function render3D() {
  const R = R3, t = clock, v = view, cam = R.cam, glow = R.glow, C = R.colors;
  glow.n = 0;

  // ---- camera: fitted framing, a slow orbit behind the menus, a push-in on a pop, and shake ----
  const f = R.fit;
  const menu = state === 'title' || state === 'over';
  const yaw = menu && !v.portrait ? Math.sin(t * 0.12) * 0.55 : 0;
  R.zoom += ((slowmo > 0 && popFocus ? 1 : 0) - R.zoom) * 0.08;
  if (popFocus) R.focus.set(X3(popFocus.x), 0, Z3(popFocus.y));
  const tx = f.target.x + (R.focus.x - f.target.x) * R.zoom * 0.35, tz = f.target.z + (R.focus.z - f.target.z) * R.zoom * 0.35;
  const d = f.d * (1 - R.zoom * 0.18);
  const dx = f.dir.x * Math.cos(yaw) + f.dir.z * Math.sin(yaw), dz = -f.dir.x * Math.sin(yaw) + f.dir.z * Math.cos(yaw);
  const sh = shake * 0.8;
  cam.position.set(tx + dx * d + (Math.random() - 0.5) * sh, f.dir.y * d + (Math.random() - 0.5) * sh, tz + dz * d + (Math.random() - 0.5) * sh);
  cam.lookAt(tx, 0, tz);

  // ---- stains ----
  if (stainDirty && t - R.lastStain > 0.12) { R.stainTex.needsUpdate = true; stainDirty = false; R.lastStain = t; }

  // ---- core ----
  if (core) {
    const cr = coreR(), swell = core.state === 'swell', fill = Math.min(1, core.mass / ERUPT_AT);
    const pulse = swell ? Math.sin(core.pulse * (10 + (1.7 - core.t) * 14)) * 0.5 + 0.5 : 0;
    const R0 = cr * (1 + pulse * 0.15), cc = swell ? C.danger : C.core;
    R.coreG.position.set(0, 44 + Math.sin(t * 1.3) * 4, 0);
    R.hole.scale.setScalar(R0);
    R.halo.scale.setScalar(R0 * (3.4 + fill * 1.2 + pulse * 2));
    R.halo.material.color.copy(cc); R.halo.material.opacity = 0.28 + fill * 0.18 + pulse * 0.35;
    R.disc.scale.setScalar(R0); R.disc.rotation.z = -core.spin * 0.8;
    R.disc2.scale.setScalar(R0 * 0.82); R.disc2.rotation.z = core.spin * 0.5;
    R.discMat.color.copy(cc); R.disc2Mat.color.copy(cc); R.rimMat.color.copy(cc);
    R.discMat.opacity = 0.45 + fill * 0.35 + pulse * 0.2; R.disc2Mat.opacity = 0.3 + fill * 0.2;
    R.rim.scale.setScalar(R0);
    R.coreLight.color.copy(cc); R.coreLight.intensity = 0.9 + fill * 1.1 + pulse * 2.5;
    // fill gauge drawn as dots on the floor
    const gr = cr * 2.1, n = Math.round(56 * fill);
    for (let k = 0; k < n; k++) { const a = -Math.PI / 2 + k / 56 * Math.PI * 2; glow.add(Math.cos(a) * gr, 2, Math.sin(a) * gr, cc, 0.55, 6); }
  }

  // ---- blobs ----
  for (let i = 0; i < 2; i++) {
    const p = players[i], o3 = R.pl3[i];
    const vis = !!(p && p.alive);
    o3.g.visible = vis; o3.chunk.visible = false; o3.arrow.visible = false; o3.light.visible = vis;
    for (const e of o3.eyes) { e.w.visible = e.pu.visible = vis; e.br.visible = false; }
    if (!vis) continue;
    const r = radiusOf(p.mass);
    // wobble the surface
    const pos = o3.geo.attributes.position.array, base = o3.base, az = o3.az;
    for (let k = 0, j = 0; k < pos.length; k += 3, j++) {
      const y = base[k + 1];
      const w = 1 + 0.045 * Math.sin(t * 3.2 + az[j] * 3 + p.phase) + 0.028 * Math.sin(t * 5.1 - az[j] * 5 + y * 3 + p.phase * 2) + 0.02 * Math.sin(t * 4.2 + y * 6);
      pos[k] = base[k] * w; pos[k + 1] = y * w; pos[k + 2] = base[k + 2] * w;
    }
    o3.geo.attributes.position.needsUpdate = true; o3.geo.computeVertexNormals();
    // squash and stretch
    const sp = Math.hypot(p.vx, p.vy), va = Math.atan2(p.vy, p.vx);
    const stretch = Math.min(0.2, sp / 2600) + (p.dashT > 0 ? 0.22 : 0);
    const squat = 0.94 + 0.03 * Math.sin(t * 2.2 + p.phase) - p.charge * 0.12 - p.squash * 0.25 - stretch * 0.3;
    const cx = X3(p.x), cz = Z3(p.y), cy = r * squat * 0.92;
    o3.g.position.set(cx, cy, cz);
    o3.g.rotation.y = -va;
    o3.g.scale.set(r * (1 + stretch + p.squash * 0.1), r * squat, r * (1 - stretch * 0.4 + p.squash * 0.1));
    o3.mat.emissive.copy(p.flash > 0 ? C.white : o3.col);
    o3.mat.emissiveIntensity = p.flash > 0 ? Math.min(0.9, p.flash * 5) : 0.06 + Math.max(0, p.eatGlow) * 2;
    o3.mat.opacity = p.inv > 0 ? 0.55 : 1;
    o3.light.position.set(cx, 6, cz); o3.light.intensity = 0.45 + Math.max(0, p.eatGlow) * 4 + p.charge * 0.8; o3.light.distance = r * 5 + 80;
    // eyes
    const ax = p.ax, ay = p.ay, sx = -ay, sz = ax;
    const nervous = clamp((30 - p.mass) / 25, 0, 1);
    const er = Math.max(4.2, r * (0.25 + nervous * 0.1));
    const blinkK = p.blink > 0 ? 0.15 : 1;
    const o = players[1 - i];
    let lx = ax, lz = ay;
    if (o && o.alive && sp < 30) { const oa = Math.atan2(o.y - p.y, o.x - p.x); lx = Math.cos(oa); lz = Math.sin(oa); }
    for (let e = 0; e < 2; e++) {
      const side = e ? 1 : -1, E = o3.eyes[e];
      let ex = ax * 0.62 + sx * side * 0.44, ey = 0.62, ez = ay * 0.62 + sz * side * 0.44;
      const m = Math.hypot(ex, ey, ez); ex /= m; ey /= m; ez /= m;
      const ex3 = cx + ex * r * 0.94, ey3 = cy + ey * r * squat * 0.94, ez3 = cz + ez * r * 0.94;
      E.w.position.set(ex3, ey3, ez3); E.w.scale.set(er, er * blinkK, er);
      let px = ex * 0.55 + lx * 0.6, py = ey * 0.55, pz = ez * 0.55 + lz * 0.6; const pm = Math.hypot(px, py, pz);
      E.pu.position.set(ex3 + px / pm * er * 0.62, ey3 + py / pm * er * 0.62 * blinkK, ez3 + pz / pm * er * 0.62);
      const ps = er * (0.52 - nervous * 0.12); E.pu.scale.set(ps, ps * blinkK, ps);
      if (p.charge > 0.4) {
        E.br.visible = true;
        E.br.position.set(ex3, ey3 + er * 1.15, ez3);
        E.br.rotation.set(0, -Math.atan2(sz, sx), side * 0.45);
        E.br.scale.set(er * 1.5, er * 0.3, er * 0.4);
      }
    }
    // the chunk being torn off while charging
    const aim = assistAngle(p, Math.atan2(ay, ax)), ca = Math.cos(aim), sa = Math.sin(aim);
    if (p.charging) {
      const cm = 2.5 + 9.5 * Math.pow(p.charge, 1.3), br = bulletR(Math.min(cm, Math.max(1, p.mass - MIN_MASS - 0.5)));
      o3.chunk.visible = true; o3.chunk.position.set(cx + ca * (r - br * 0.2), cy * 0.9, cz + sa * (r - br * 0.2));
      o3.chunk.scale.setScalar(br * (0.6 + 0.4 * p.charge));
      // charge ring of dots around the blob
      const n = Math.round(44 * p.charge), rr = r + 10;
      const cc = p.charge >= 1 ? C.core : o3.col;
      for (let k = 0; k < n; k++) { const a = -Math.PI / 2 + k / 44 * Math.PI * 2; glow.add(cx + Math.cos(a) * rr, 3, cz + Math.sin(a) * rr, cc, 0.8, 7); }
    }
    // aim guide on the floor
    if (state === 'play' || state === 'countdown') {
      const len = 26 + p.charge * 110;
      for (let q = r + 10; q < r + 10 + len; q += 13) glow.add(cx + ca * q, 3, cz + sa * q, o3.col, 0.35 + p.charge * 0.5, 7);
      const q = r + 18 + len;
      o3.arrow.visible = true; o3.arrow.position.set(cx + ca * q, 4, cz + sa * q);
      o3.arrow.rotation.set(Math.PI / 2, Math.PI / 2 - aim, 0);
      o3.arrow.material.opacity = 0.55 + p.charge * 0.45;
    }
  }

  // ---- bullets ----
  const dm = R.dummy;
  const BY = 24;
  let nb = 0;
  for (const b of bullets) {
    if (nb >= 160) break;
    dm.position.set(X3(b.x), BY, Z3(b.y)); dm.rotation.set(0, 0, 0); dm.scale.setScalar(b.r); dm.updateMatrix();
    R.bulletMesh.setMatrixAt(nb, dm.matrix); const bc = R.colOf(b.col); R.bulletMesh.setColorAt(nb, bc); nb++;
    glow.add(X3(b.x), BY, Z3(b.y), bc, 0.9, b.r * 6);
    const tr = b.trail;
    for (let k = 0; k < tr.length; k += 2) { const a = (k + 2) / tr.length; glow.add(X3(tr[k]), BY, Z3(tr[k + 1]), bc, a * 0.45, b.r * 2.6 * a + 2); }
  }
  R.bulletMesh.count = nb; R.bulletMesh.instanceMatrix.needsUpdate = true; if (R.bulletMesh.instanceColor) R.bulletMesh.instanceColor.needsUpdate = true;

  // ---- shards ----
  let ns = 0;
  for (const s of shards) {
    if (ns >= 700) break;
    const z = 2.2 + Math.sqrt(s.m) * 2.4, tw = 0.75 + 0.25 * Math.sin(t * 5 + s.tw);
    dm.position.set(X3(s.x), z * 0.9 + 1 + Math.sin(t * 2 + s.tw) * 1.2, Z3(s.y));
    dm.rotation.set(0.5, s.rot + t * 0.6, 0.3); dm.scale.set(z * 0.72, z, z * 0.72); dm.updateMatrix();
    R.shardMesh.setMatrixAt(ns, dm.matrix); const sc = R.colOf(s.col); R.shardMesh.setColorAt(ns, sc); ns++;
    glow.add(X3(s.x), z, Z3(s.y), sc, 0.22 * tw, z * 3.2);
  }
  R.shardMesh.count = ns; R.shardMesh.instanceMatrix.needsUpdate = true; if (R.shardMesh.instanceColor) R.shardMesh.instanceColor.needsUpdate = true;

  // ---- particles ----
  for (const q of parts) {
    const a = q.life / q.max;
    glow.add(X3(q.x), q.h || 10, Z3(q.y), R.colOf(q.col), a, q.size * 4.2 * (0.4 + a * 0.6));
  }
  // ---- shockwave rings ----
  for (let k = 0; k < R.ringPool.length; k++) {
    const m = R.ringPool[k], rg = rings[k];
    if (!rg) { m.visible = false; continue; }
    m.visible = true; m.position.set(X3(rg.x), 3 + k * 0.05, Z3(rg.y)); m.scale.setScalar(Math.max(1, rg.r));
    m.material.color.copy(R.colOf(rg.col)); m.material.opacity = rg.life / rg.max * 0.85;
  }

  const g = R.gGeo;
  g.attributes.position.needsUpdate = true; g.attributes.rgba.needsUpdate = true; g.attributes.size.needsUpdate = true;
  g.setDrawRange(0, glow.n);
  R.renderer.render(R.scene, cam);
}

// mass labels in screen space, facing each player
function drawLabels3D() {
  const R = R3, v = view, tmp = new R.V3();
  for (const p of players) {
    if (!p || !p.alive) continue;
    const r = radiusOf(p.mass);
    let rot = 0;
    if (v.portrait) { tmp.set(X3(p.x) + (p.i ? 1 : -1) * (r + 16), 0, Z3(p.y)); rot = p.i ? Math.PI : 0; }
    else tmp.set(X3(p.x), 0, Z3(p.y) + r + 18);
    tmp.project(R.cam);
    if (tmp.z > 1) continue;
    const sx = (tmp.x + 1) / 2 * v.w, sy = (1 - tmp.y) / 2 * v.h;
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(rot);
    ctx.font = '600 12px "IBM Plex Mono", ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3; ctx.strokeStyle = rgba(COL.ground, 0.7); const txt = String(Math.max(0, Math.round(p.mass)));
    ctx.strokeText(txt, 0, 0); ctx.fillStyle = rgba(COL.text, 0.85); ctx.fillText(txt, 0, 0);
    if (p.dashCd <= 0) { ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(0, 12, 2.5, 0, 6.28); ctx.fill(); }
    ctx.restore();
  }
}
function setView3D(on) {
  use3D = !!(on && R3);
  try { localStorage.setItem('shed-view', use3D ? '3d' : '2d'); } catch (e) {}
  for (const id of ['viewBtn', 'pauseView']) { const b = document.getElementById(id); b.textContent = use3D ? '3D on' : '3D off'; b.hidden = !R3; }
  glCanvas.hidden = !use3D;
  resize();
}
let popFocus = null;

// ======================================================================
//  HUD + menus
// ======================================================================
const $ = id => document.getElementById(id);
const hud = { m: [$('m0'), $('m1')], b: [$('b0'), $('b1')], s: [$('s0'), $('s1')], clock: $('clock'), hint: $('hint') };
for (const el of hud.s) el.innerHTML = '<b></b>'.repeat(WIN_ROUNDS);
let hudCache = '';
function updateHud() {
  const m0 = players[0] ? Math.max(0, Math.round(players[0].mass)) : START_MASS;
  const m1 = players[1] ? Math.max(0, Math.round(players[1].mass)) : START_MASS;
  const tsec = Math.floor(roundTime);
  const hint = state === 'title' ? 'first to 3 rounds' : hungerOn ? 'the core hungers' : `core ${Math.round(core.mass)} / ${ERUPT_AT}`;
  const key = `${m0}|${m1}|${scores}|${tsec}|${hint}`;
  if (key === hudCache) return; hudCache = key;
  hud.m[0].textContent = m0; hud.m[1].textContent = m1;
  hud.b[0].style.width = Math.min(100, m0 / 1.6) + '%'; hud.b[1].style.width = Math.min(100, m1 / 1.6) + '%';
  for (let i = 0; i < 2; i++) [...hud.s[i].children].forEach((b, k) => b.classList.toggle('on', k < scores[i]));
  hud.clock.textContent = `${Math.floor(tsec / 60)}:${String(tsec % 60).padStart(2, '0')}`;
  hud.hint.textContent = hint; hud.hint.classList.toggle('hot', hungerOn || (core && core.state === 'swell'));
}

const overlays = { title: $('title'), pause: $('pause'), over: $('over') };
function showOverlay(name) {
  for (const k in overlays) overlays[k].hidden = k !== name;
  if (name !== 'over' && window.SHED.victoryFx) window.SHED.victoryFx.stop();
}
function setReady(i, v) {
  ready[i] = v;
  const el = $('r' + i); el.classList.toggle('on', v);
  el.textContent = v ? 'ready' : 'press ' + window.SHED.bindLabel(i, 'fire');
  if (ready[0] && ready[1]) setTimeout(startMatch, 250);
}
function setPaused(v) {
  if (!(state === 'play' || state === 'countdown' || state === 'roundEnd')) return;
  paused = v; showOverlay(v ? 'pause' : null);
  $('pauseBtn').textContent = v ? 'Resume' : 'Pause';
}
function toTitle() { paused = false; state = 'title'; ready[0] = ready[1] = false; setReady(0, false); setReady(1, false); scores = [0, 0]; roundTime = 0; showOverlay('title'); idleWorld(); $('pauseBtn').textContent = 'Pause'; }
function endMatch() {
  state = 'over';
  const w = scores[0] >= WIN_ROUNDS ? 0 : 1;
  $('overTitle').textContent = `${w ? 'NOX' : 'SOL'} wins`;
  $('overTitle').style.color = w ? 'var(--nox)' : 'var(--sol)';
  $('overSub').textContent = `${scores[0]} : ${scores[1]}`;
  const rows = [
    ['Shots fired', s => s.shots],
    ['Accuracy', s => s.shots ? Math.round(s.hits / s.shots * 100) + '%' : '—'],
    ['Mass knocked off', s => Math.round(s.dealt)],
    ['Mass eaten', s => Math.round(s.eaten)],
    ['Biggest size', s => Math.round(s.peak)],
    ['Dash rams', s => s.rams],
  ];
  $('statBody').innerHTML = rows.map(([n, f]) => `<tr><td>${n}</td><td>${f(matchStats[0])}</td><td>${f(matchStats[1])}</td></tr>`).join('');
  const rw = window.SHED.award && window.SHED.award({ mode: 'duel', flat: 40 + 10 * Math.max(scores[0], scores[1]) });
  if (rw && $('overReward')) $('overReward').innerHTML = window.SHED.rewardHTML(rw);
  ready[0] = ready[1] = false;
  showOverlay('over');
  overlays.over.querySelector('.card').classList.add('win');
  const V = window.SHED.victoryFx;
  if (V) { window.SHED.unlockAudio && window.SHED.unlockAudio(); V.play({ sub: `${w ? 'NOX' : 'SOL'} wins ${Math.max(scores[0], scores[1])} : ${Math.min(scores[0], scores[1])}` }); }
}
function onMenuKey(code) {
  if (code === 'KeyM') return toggleMute();
  if (code === 'Escape' || code === 'KeyP') { if (state === 'title' || state === 'over') return; return setPaused(!paused); }
  if (state === 'title') {
    if (code === 'Enter' || code === 'NumpadEnter') return startMatch();
    for (let i = 0; i < 2; i++) if (BIND[i].fire.includes(code)) setReady(i, !ready[i]);
  } else if (state === 'over') {
    if (code === 'Enter' || code === 'NumpadEnter') return startMatch();
    for (let i = 0; i < 2; i++) if (BIND[i].fire.includes(code)) { ready[i] = true; if (ready[0] && ready[1]) startMatch(); }
  }
}
function onMenuPad(i, btn) {
  unlockAudio();
  if (btn === 'start') { if (state === 'title' || state === 'over') return startMatch(); return setPaused(!paused); }
  if (state === 'title') setReady(i, !ready[i]);
  else if (state === 'over') { ready[i] = true; if (ready[0] && ready[1]) startMatch(); }
}
function toggleMute() {
  muted = !muted; try { localStorage.setItem('shed-muted', muted ? '1' : '0'); } catch (e) {}
  $('muteBtn').textContent = $('pauseMute').textContent = muted ? 'Sound off' : 'Sound on';
}
$('muteBtn').textContent = $('pauseMute').textContent = muted ? 'Sound off' : 'Sound on';
$('pauseMute').addEventListener('click', () => { unlockAudio(); toggleMute(); });
$('viewBtn').addEventListener('click', () => setView3D(!use3D));
$('pauseView').addEventListener('click', () => setView3D(!use3D));
$('fab').addEventListener('click', () => { unlockAudio(); setPaused(!paused); });
const fsOK = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
for (const b of document.querySelectorAll('.fs-btn')) {
  if (!fsOK) { b.hidden = true; continue; }
  b.addEventListener('click', () => {
    const el = document.documentElement;
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else { const r = (el.requestFullscreen || el.webkitRequestFullscreen).call(el); if (r && r.catch) r.catch(() => {}); }
    } catch (e) {}
  });
}
$('muteBtn').addEventListener('click', () => { unlockAudio(); toggleMute(); });
$('pauseBtn').addEventListener('click', () => setPaused(!paused));
$('startBtn').addEventListener('click', () => { unlockAudio(); startMatch(); });
$('resumeBtn').addEventListener('click', () => setPaused(false));
$('quitBtn').addEventListener('click', toTitle);
$('againBtn').addEventListener('click', () => { unlockAudio(); startMatch(); });
$('menuBtn').addEventListener('click', toTitle);
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') setPaused(true); });

// a living arena behind the title card
function idleWorld() {
  players = [makePlayer(0), makePlayer(1)]; bullets = []; parts = []; rings = []; shards = [];
  resetCore(); core.mass = 30; sctx.clearRect(0, 0, W, H);
  for (let k = 0; k < 40; k++) spawnShards(rand(80, W - 80), rand(60, H - 60), 1.4, { col: [COL.sol, COL.nox, COL.core][k % 3], minSp: 0, maxSp: 1 });
}

// ======================================================================
//  rule illustrations on the title card
// ======================================================================
const demos = [...document.querySelectorAll('canvas[data-demo]')].map(c => ({ c, g: c.getContext('2d'), kind: c.dataset.demo }));
function drawDemos(t) {
  if (overlays.title.hidden) return;
  for (const d of demos) {
    const r = d.c.getBoundingClientRect(); if (!r.width) continue;
    const pr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(r.width * pr), h = Math.round(r.height * pr);
    if (d.c.width !== w || d.c.height !== h) { d.c.width = w; d.c.height = h; }
    const g = d.g; g.setTransform(pr, 0, 0, pr, 0, 0); const cw = r.width, ch = r.height;
    g.clearRect(0, 0, cw, ch);
    const blob = (x, y, rad, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, rad, 0, 6.28); g.fill(); g.fillStyle = '#fbf7ff'; g.beginPath(); g.arc(x + rad * 0.3, y - rad * 0.15, rad * 0.22, 0, 6.28); g.fill(); g.fillStyle = '#161022'; g.beginPath(); g.arc(x + rad * 0.38, y - rad * 0.15, rad * 0.11, 0, 6.28); g.fill(); };
    const dia = (x, y, z, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(x, y - z); g.lineTo(x + z * 0.7, y); g.lineTo(x, y + z); g.lineTo(x - z * 0.7, y); g.closePath(); g.fill(); };
    if (d.kind === 'shoot') {
      const ph = (t * 0.6) % 1;
      const rad = 20 - ph * 7;
      blob(36, ch / 2, rad, COL.sol);
      for (let k = 0; k < 3; k++) { const q = (ph + k / 3) % 1; g.fillStyle = COL.sol; g.beginPath(); g.arc(60 + q * (cw - 80), ch / 2, 4 + (1 - k / 3) * 3, 0, 6.28); g.fill(); }
    } else if (d.kind === 'eat') {
      const ph = (t * 0.35) % 1;
      const x = 20 + ph * (cw - 40);
      for (let k = 0; k < 6; k++) { const sx = 30 + k * (cw - 60) / 5; if (sx > x + 6) dia(sx, ch / 2 + Math.sin(k * 2) * 8, 5, k % 2 ? COL.sol : COL.nox); }
      blob(x, ch / 2, 12 + ph * 8, COL.nox);
    } else if (d.kind === 'size') {
      const ph = (Math.sin(t * 1.2) + 1) / 2;
      blob(cw * 0.32 + ph * 14, ch / 2, 24, COL.sol);
      blob(cw * 0.32 + 52 + ph * 40, ch / 2, 9, COL.nox);
      g.strokeStyle = rgba(COL.nox, 0.5); g.lineWidth = 2; g.setLineDash([2, 5]); g.beginPath(); g.moveTo(cw * 0.32 + 70 + ph * 40, ch / 2); g.lineTo(cw - 14, ch / 2); g.stroke(); g.setLineDash([]);
    } else if (d.kind === 'core') {
      const cx = cw / 2, cy = ch / 2, ph = (t * 0.25) % 1;
      for (let k = 0; k < 8; k++) { const a = k / 8 * 6.28 + t * 1.5; const rr = 26 * (1 - ((ph + k / 8) % 1)) + 6; dia(cx + Math.cos(a) * rr * 1.8, cy + Math.sin(a) * rr, 3.5, COL.core); }
      g.fillStyle = '#07050c'; g.beginPath(); g.arc(cx, cy, 10 + ph * 5, 0, 6.28); g.fill(); g.strokeStyle = COL.core; g.lineWidth = 2; g.stroke();
    }
  }
}

// ======================================================================
//  main loop
// ======================================================================
setTouchMode(coarse.matches);
idleWorld();
let tried3D = false;
function ensure3D() { if (!tried3D) { tried3D = true; R3 = init3D(); } setView3D(use3D); }
let last = performance.now();
function frame(now) {
  if (!duelActive) { last = now; requestAnimationFrame(frame); return; }
  const rdt = Math.min(0.05, (now - last) / 1000); last = now;
  pollPads();
  update(rdt);
  render();
  updateHud();
  drawDemos(now / 1000);
  tapped.clear();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// the lobby switches the duel on and off
window.SHED_DUEL = {
  enter() { duelActive = true; document.getElementById('app').hidden = false; ensure3D(); toTitle(); resize(); },
  exit() { duelActive = false; paused = false; state = 'title'; keys.clear(); showOverlay(null); document.getElementById('app').hidden = true; },
};
const toLobby = () => { if (window.SHED && SHED.switchTo) SHED.switchTo('lobby'); };
for (const id of ['lobbyBtn', 'lobbyBtn2', 'lobbyBtn3']) { const b = document.getElementById(id); if (b) b.addEventListener('click', toLobby); }

// test hook (harmless in play): lets automated checks peek at the game state
window.__shed = { get state() { return state; }, get players() { return players; }, get core() { return core; }, get shards() { return shards; }, get bullets() { return bullets; }, startMatch };
})();
