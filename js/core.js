// SHED core: shared tools for the lobby and the new modes.
// Audio, input (keyboard, gamepads, mouse, touch), skins, the 3D blob, guns,
// the black hole, the shared WebGL renderer, menus and app switching.
(() => {
'use strict';
const S = window.SHED = window.SHED || {};

// ----------------------------------------------------------------------
//  basics
// ----------------------------------------------------------------------
const css = getComputedStyle(document.documentElement);
const tok = n => css.getPropertyValue(n).trim();
S.COL = {
  ground: tok('--ground'), floor: tok('--floor'), grid: tok('--grid'), line: tok('--line'),
  text: tok('--text'), muted: tok('--muted'), sol: tok('--sol'), nox: tok('--nox'),
  core: tok('--core'), danger: tok('--danger'), ally: tok('--ally') || '#5ef0c8',
};
S.RARITY = [
  { name: 'Common', col: tok('--r0') || '#a3adc8', mul: 1, cost: 1 },
  { name: 'Rare', col: tok('--r1') || '#4da3ff', mul: 1.12, cost: 0.95 },
  { name: 'Epic', col: tok('--r2') || '#b46cff', mul: 1.25, cost: 0.9 },
  { name: 'Legendary', col: tok('--r3') || '#ffc23d', mul: 1.4, cost: 0.85 },
  // only the black hole drops these, one per match
  { name: 'Mythic', col: tok('--r4') || '#ff4fd8', mul: 2, cost: 0 },
];
const rand = S.rand = (a, b) => a + Math.random() * (b - a);
const clamp = S.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
S.lerp = (a, b, t) => a + (b - a) * t;
S.angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
S.rgba = (hex, a) => {
  const h = hex.replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
};
S.shade = (hex, k) => {
  const n = parseInt(hex.replace('#', ''), 16);
  let r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
  if (k < 0) { r *= 1 + k; g *= 1 + k; b *= 1 + k; } else { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; }
  return '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
};
S.hash = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
S.rng = seed => {
  let a = seed >>> 0;
  const next = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  return { next, range: (x, y) => x + next() * (y - x), int: (x, y) => Math.floor(x + next() * (y - x + 1)), pick: arr => arr[Math.floor(next() * arr.length)] };
};
S.shuffle = (arr, r = Math.random) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
S.store = {
  get(k, d) { try { const v = localStorage.getItem('shed-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('shed-' + k, JSON.stringify(v)); } catch (e) {} },
};
S.coarse = matchMedia('(pointer: coarse)');
S.lowPower = S.coarse.matches;
S.fmtTime = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const probe = () => document.getElementById('safeProbe');
S.insets = () => {
  const p = probe(); if (!p) return { t: 0, r: 0, b: 0, l: 0 };
  const cs = getComputedStyle(p);
  return { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
};

// ----------------------------------------------------------------------
//  audio: synthesised, shares the mute setting with the duel
// ----------------------------------------------------------------------
let AC = null, master = null, noiseBuf = null;
S.muted = (() => { try { return localStorage.getItem('shed-muted') === '1'; } catch (e) { return false; } })();
S.unlockAudio = () => {
  if (!AC) {
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      master = AC.createGain(); master.gain.value = 0.42; master.connect(AC.destination);
      noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { AC = null; }
  } else if (AC.state === 'suspended') AC.resume();
};
S.setMuted = v => {
  S.muted = v; try { localStorage.setItem('shed-muted', v ? '1' : '0'); } catch (e) {}
  for (const id of ['lbSound', 'mpSound', 'muteBtn', 'pauseMute']) { const b = document.getElementById(id); if (b) b.textContent = v ? 'Sound off' : 'Sound on'; }
};
function tone(f, dur, o = {}) {
  if (!AC || S.muted) return;
  const v = (o.vol || 0.15) * (o.gain == null ? 1 : o.gain); if (v < 0.002) return;
  const t = AC.currentTime + (o.delay || 0);
  const osc = AC.createOscillator(), g = AC.createGain();
  osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g); g.connect(master); osc.start(t); osc.stop(t + dur + 0.03);
}
function noise(dur, o = {}) {
  if (!AC || S.muted || !noiseBuf) return;
  const v = (o.vol || 0.2) * (o.gain == null ? 1 : o.gain); if (v < 0.002) return;
  const t = AC.currentTime + (o.delay || 0);
  const src = AC.createBufferSource(); src.buffer = noiseBuf;
  const f = AC.createBiquadFilter(); f.type = o.type || 'lowpass'; f.Q.value = o.q || 0.8;
  f.frequency.setValueAtTime(o.freq || 1200, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
  const g = AC.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(master); src.start(t); src.stop(t + dur + 0.03);
}
const thr = {};
const once = (k, ms) => { const n = performance.now(); if ((thr[k] || 0) > n) return false; thr[k] = n + ms; return true; };
// every effect takes a gain (0..1) so far-away bots are quieter
S.sfx = {
  shoot(ch = 0, g = 1) { tone(560 - 300 * ch, 0.1 + 0.12 * ch, { type: 'square', vol: 0.05 + 0.05 * ch, to: 140 - 60 * ch, gain: g }); noise(0.08 + 0.1 * ch, { freq: 2400, to: 400, vol: 0.06 + 0.08 * ch, gain: g }); },
  spray(g = 1) { if (once('spray' + (g > 0.9 ? 1 : 0), 45)) { tone(720, 0.05, { type: 'square', vol: 0.035, to: 300, gain: g }); noise(0.04, { freq: 3000, vol: 0.05, gain: g }); } },
  scatter(g = 1) { noise(0.25, { freq: 1800, to: 200, vol: 0.28, gain: g }); tone(140, 0.2, { type: 'square', vol: 0.06, to: 60, gain: g }); },
  lance(g = 1) { tone(1800, 0.25, { type: 'sawtooth', vol: 0.07, to: 200, gain: g }); noise(0.2, { type: 'highpass', freq: 3000, vol: 0.1, gain: g }); },
  lob(g = 1) { tone(180, 0.18, { type: 'sine', vol: 0.14, to: 90, gain: g }); noise(0.1, { freq: 800, vol: 0.08, gain: g }); },
  orb(g = 1) { tone(90, 0.6, { type: 'sawtooth', vol: 0.08, to: 50, gain: g }); tone(240, 0.6, { type: 'sine', vol: 0.06, to: 120, gain: g }); },
  beam(g = 1) { if (once('beam', 70)) tone(300 + Math.random() * 60, 0.08, { type: 'sawtooth', vol: 0.03, gain: g }); },
  explode(g = 1) { noise(0.6, { freq: 1400, to: 80, vol: 0.32, gain: g }); tone(80, 0.5, { vol: 0.25, to: 30, gain: g }); },
  dry() { if (once('dry', 120)) tone(180, 0.06, { type: 'square', vol: 0.04 }); },
  hit(m = 3, g = 1) { if (once('hit', 30)) { noise(0.16, { freq: 900, to: 120, vol: 0.16 + m * 0.012, gain: g }); tone(160, 0.16, { vol: 0.18, to: 50, gain: g }); } },
  pickup(n = 0) { if (once('pick', 35)) tone(520 + Math.min(n, 20) * 38, 0.06, { type: 'triangle', vol: 0.045 }); },
  gun() { tone(330, 0.08, { type: 'square', vol: 0.06 }); tone(660, 0.12, { type: 'triangle', vol: 0.06, delay: 0.06 }); },
  dash(g = 1) { noise(0.22, { type: 'bandpass', freq: 500, to: 3000, q: 2, vol: 0.18, gain: g }); },
  engulf() { if (once('engulf', 110)) tone(70 + Math.random() * 30, 0.12, { type: 'sawtooth', vol: 0.05, to: 50 }); },
  pop(g = 1) { noise(1.0, { freq: 3000, to: 80, vol: 0.4, gain: g }); tone(480, 0.6, { type: 'sawtooth', vol: 0.1, to: 40, gain: g }); tone(60, 0.9, { vol: 0.3, to: 25, gain: g }); },
  beep(hi) { tone(hi ? 880 : 440, hi ? 0.35 : 0.12, { type: 'square', vol: 0.06 }); },
  click() { tone(900, 0.04, { type: 'triangle', vol: 0.05 }); },
  select() { tone(520, 0.06, { type: 'triangle', vol: 0.06 }); tone(780, 0.09, { type: 'triangle', vol: 0.06, delay: 0.05 }); },
  join() { [440, 554, 660].forEach((f, i) => tone(f, 0.12, { type: 'triangle', vol: 0.07, delay: i * 0.07 })); },
  whoosh() { noise(0.9, { type: 'bandpass', freq: 300, to: 2400, q: 1.5, vol: 0.2 }); },
  land() { noise(0.3, { freq: 600, to: 100, vol: 0.25 }); tone(90, 0.25, { vol: 0.2, to: 45 }); },
  warn() { for (let i = 0; i < 3; i++) tone(240 + i * 80, 0.18, { type: 'square', vol: 0.05, delay: i * 0.3 }); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, { type: 'triangle', vol: 0.09, delay: i * 0.12 })); },
  defeat() { [392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', vol: 0.08, delay: i * 0.16 })); },
  heartbeat(k) { tone(60, 0.12, { vol: 0.2 * k }); tone(55, 0.12, { vol: 0.16 * k, delay: 0.16 }); },
  pulse() { tone(200, 0.8, { type: 'sine', vol: 0.12, to: 900 }); noise(0.6, { type: 'bandpass', freq: 400, to: 4000, vol: 0.1 }); },
  horizon(g = 1) { if (once('horizon', 60)) { tone(1400, 0.12, { type: 'sawtooth', vol: 0.05, to: 500, gain: g }); tone(110, 0.1, { type: 'square', vol: 0.05, to: 70, gain: g }); } },
  nova() { noise(2.4, { freq: 2600, to: 40, vol: 0.5 }); tone(55, 2.2, { vol: 0.4, to: 18 }); tone(880, 1.6, { type: 'sawtooth', vol: 0.06, to: 60 }); [523, 784, 1047, 1568].forEach((f, i) => tone(f, 0.5, { type: 'triangle', vol: 0.05, delay: 0.9 + i * 0.1 })); },
  decoy() { tone(700, 0.08, { type: 'triangle', vol: 0.06 }); tone(500, 0.1, { type: 'triangle', vol: 0.06, delay: 0.08 }); },
};

// ----------------------------------------------------------------------
//  input: keyboard, gamepads, mouse
// ----------------------------------------------------------------------
S.keys = new Set(); S.tapped = new Set();
// every action a player can map to a key. Players change these in the lobby (How to play).
S.ACTIONS = [
  { id: 'up', name: 'Move up' }, { id: 'down', name: 'Move down' }, { id: 'left', name: 'Move left' }, { id: 'right', name: 'Move right' },
  { id: 'fire', name: 'Shoot' }, { id: 'dash', name: 'Dash' }, { id: 'swap', name: 'Pick up / swap' },
  { id: 'prev', name: 'Previous gun' }, { id: 'next', name: 'Next gun' },
  { id: 'slot1', name: 'Gun slot 1' }, { id: 'slot2', name: 'Gun slot 2' }, { id: 'slot3', name: 'Gun slot 3' },
  { id: 'map', name: 'Open map' },
];
S.BIND_DEFAULT = [
  { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], fire: ['KeyF'], dash: ['KeyG', 'ShiftLeft'], swap: ['KeyR'], prev: ['KeyQ'], next: ['KeyE'], slot1: ['Digit1'], slot2: ['Digit2'], slot3: ['Digit3'], map: ['Tab'] },
  { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], fire: ['Period', 'Numpad1'], dash: ['Slash', 'Numpad2'], swap: ['Comma', 'Numpad3'], prev: ['Semicolon', 'Numpad4'], next: ['Quote', 'Numpad6'], slot1: [], slot2: [], slot3: [], map: ['Enter', 'NumpadEnter'] },
];
// S.BIND is kept as the same object so other modules can hold on to it
S.BIND = [{}, {}];
S.setBinds = saved => {
  for (let i = 0; i < 2; i++) {
    const b = S.BIND[i], d = S.BIND_DEFAULT[i], sv = saved && saved[i];
    for (const k of Object.keys(b)) delete b[k];
    for (const a of S.ACTIONS) b[a.id] = sv && Array.isArray(sv[a.id]) ? sv[a.id].filter(c => typeof c === 'string').slice(0, 3) : d[a.id].slice();
  }
};
S.setBinds(null);
// a key goes to one action of one player: binding it takes it off anything else
S.rebind = (i, action, code) => {
  for (let j = 0; j < 2; j++) for (const a of S.ACTIONS) S.BIND[j][a.id] = S.BIND[j][a.id].filter(c => c !== code);
  S.BIND[i][action] = code ? [code] : [];
  S.profile.binds = S.BIND.map(b => Object.assign({}, b)); S.saveProfile();
};
S.resetBinds = () => { S.setBinds(null); delete S.profile.binds; S.saveProfile(); };
const KEY_NAMES = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Period: '.', Comma: ',', Slash: '/', Quote: "'", Semicolon: ';', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', Space: 'Space', Tab: 'Tab', Enter: 'Enter', NumpadEnter: 'Num Enter', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'Alt', AltRight: 'R-Alt', CapsLock: 'Caps', Backspace: 'Backspace' };
S.keyLabel = code => !code ? '' : KEY_NAMES[code] || (code.startsWith('Key') ? code.slice(3) : code.startsWith('Digit') ? code.slice(5) : code.startsWith('Numpad') ? 'Num ' + code.slice(6) : code);
S.bindLabel = (i, action) => { const b = S.BIND[i] && S.BIND[i][action]; return b && b.length ? S.keyLabel(b[0]) : ''; };
const BLOCK = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Slash', 'Period', 'Comma', 'Quote', 'Tab']);
const bound = code => S.BIND.some(b => { for (const k in b) if (b[k].includes(code)) return true; return false; });
const typing = e => { const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable); };
addEventListener('keydown', e => {
  if (!S.current || S.current === 'duel' || typing(e)) return;
  if (BLOCK.has(e.code) || bound(e.code)) e.preventDefault();
  S.unlockAudio();
  if (!S.keys.has(e.code)) { S.tapped.add(e.code); const app = S.apps[S.current]; if (app && app.onKey) app.onKey(e.code, e); }
  S.keys.add(e.code);
});
addEventListener('keyup', e => S.keys.delete(e.code));
addEventListener('blur', () => S.keys.clear());
const held = (codes) => codes.some(c => S.keys.has(c) || S.tapped.has(c));

S.pads = [null, null];
const padPrev = [{}, {}];
S.padTapped = [new Set(), new Set()];
S.pollPads = p2Joined => {
  const list = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
  S.pads = list.length >= 2 ? [list[0], list[1]] : list.length === 1 ? (p2Joined ? [null, list[0]] : [list[0], null]) : [null, null];
  for (let i = 0; i < 2; i++) {
    S.padTapped[i].clear();
    const p = S.pads[i]; if (!p) continue;
    for (let b = 0; b < p.buttons.length; b++) {
      const on = !!(p.buttons[b] && p.buttons[b].pressed);
      if (on && !padPrev[i][b]) S.padTapped[i].add(b);
      padPrev[i][b] = on;
    }
  }
};
const dz = v => Math.abs(v) < 0.22 ? 0 : v;
// keyboard + gamepad for one player. Edges (…P = pressed this frame) are tracked per player.
const edgePrev = [{}, {}];
S.readKP = (i, opts = {}) => {
  const b = S.BIND[i];
  let mx = (held(b.right) ? 1 : 0) - (held(b.left) ? 1 : 0);
  let my = (held(b.down) ? 1 : 0) - (held(b.up) ? 1 : 0);
  let fire = held(b.fire), dash = held(b.dash), swap = held(b.swap);
  let prev = held(b.prev), next = held(b.next), map = held(b.map), s1 = held(b.slot1), s2 = held(b.slot2), s3 = held(b.slot3), zin = false, zout = false;
  if (i === 0) { zin = held(['Equal', 'NumpadAdd']); zout = held(['Minus', 'NumpadSubtract']); }
  let ax = 0, ay = 0;
  const pad = S.pads[i];
  if (pad) {
    mx += dz(pad.axes[0] || 0); my += dz(pad.axes[1] || 0);
    ax = dz(pad.axes[2] || 0); ay = dz(pad.axes[3] || 0);
    const bt = n => !!(pad.buttons[n] && pad.buttons[n].pressed);
    fire = fire || bt(7) || bt(5) || bt(0); dash = dash || bt(4) || bt(1); swap = swap || bt(3);
    // d-pad left and right switch guns, Back/Select opens the map, d-pad up and down zoom it
    prev = prev || bt(14); next = next || bt(15) || bt(2); map = map || bt(8); zin = zin || bt(12); zout = zout || bt(13);
  }
  return { mx, my, ax, ay, fire, dash, swap, prev, next, map, s1, s2, s3, zin, zout, pad: !!pad };
};
const EDGE = ['dash', 'swap', 'prev', 'next', 'map', 's1', 's2', 's3', 'zin', 'zout'];
S.edges = (i, inp) => {
  const pv = edgePrev[i];
  inp.fireP = inp.fire && !pv.fire; inp.fireR = !inp.fire && pv.fire;
  for (const k of EDGE) { inp[k + 'P'] = !!inp[k] && !pv[k]; pv[k] = !!inp[k]; }
  pv.fire = inp.fire;
  return inp;
};
S.resetEdges = () => { edgePrev[0] = {}; edgePrev[1] = {}; };

S.mouse = { x: 0, y: 0, l: false, r: false, last: -1e9, lockDX: 0, lockDY: 0, locked: false, wheel: 0 };
addEventListener('mousemove', e => {
  const m = S.mouse; m.x = e.clientX; m.y = e.clientY; m.last = performance.now();
  if (m.locked) { m.lockDX += e.movementX || 0; m.lockDY += e.movementY || 0; }
});
addEventListener('mousedown', e => {
  if (e.target && e.target.closest && e.target.closest('button, input, .ov, .lobby')) return;
  if (e.button === 0) S.mouse.l = true; if (e.button === 2) S.mouse.r = true; S.mouse.last = performance.now(); S.unlockAudio();
});
addEventListener('mouseup', e => { if (e.button === 0) S.mouse.l = false; if (e.button === 2) S.mouse.r = false; });
addEventListener('wheel', e => { S.mouse.wheel += Math.sign(e.deltaY); }, { passive: true });
document.addEventListener('pointerlockchange', () => { S.mouse.locked = !!document.pointerLockElement; });
S.mouseActive = () => performance.now() - S.mouse.last < 4000;

// ----------------------------------------------------------------------
//  touch: zones per player, each with a floating stick, buttons, and
//  either drag-to-aim on SHOOT or a look area on the right half
// ----------------------------------------------------------------------
S.touchOn = S.coarse.matches;
const setTouchClass = () => document.body.classList.toggle('touch', S.touchOn);
document.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !S.touchOn) { S.touchOn = true; setTouchClass(); } }, true);
S.TouchPad = class {
  constructor(el) {
    this.el = el; this.zones = []; this.ptr = new Map();
    this.st = [0, 1].map(() => ({ stick: null, aim: null, btn: new Set(), lookDX: 0, lookDY: 0 }));
    const pos = e => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    el.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') return;
      const g = pos(e); const z = this.zoneAt(g.x, g.y); if (!z) return;
      e.preventDefault(); S.unlockAudio();
      const l = this.toLocal(z, g.x, g.y);
      let kind = 'stick', id = null, ox = l.x, oy = l.y;
      for (const b of z.buttons) { const bx = b.fx * z.w, by = b.fy * z.h; if (Math.hypot(l.x - bx, l.y - by) < b.r * 1.3) { kind = 'btn'; id = b.id; ox = bx; oy = by; break; } }
      if (kind === 'stick' && z.look && l.x > z.w * 0.45) kind = 'look';
      for (const [pid, q] of this.ptr) if (q.z === z && q.kind === kind && q.id === id) this.ptr.delete(pid);
      this.ptr.set(e.pointerId, { z, kind, id, ox, oy, x: l.x, y: l.y, px: l.x, py: l.y });
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      this.refresh();
    });
    el.addEventListener('pointermove', e => {
      const q = this.ptr.get(e.pointerId); if (!q) return;
      const g = pos(e); const l = this.toLocal(q.z, g.x, g.y);
      if (q.kind === 'look') { this.st[q.z.player].lookDX += l.x - q.x; this.st[q.z.player].lookDY += l.y - q.y; }
      q.x = l.x; q.y = l.y; this.refresh();
    });
    const end = e => { this.ptr.delete(e.pointerId); this.refresh(); };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  setZones(z) { this.zones = z; this.ptr.clear(); this.refresh(); }
  zoneAt(x, y) { return this.zones.find(z => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h); }
  toLocal(z, x, y) { return z.rot ? { x: z.w - (x - z.x), y: z.h - (y - z.y) } : { x: x - z.x, y: y - z.y }; }
  unit(z) { return clamp(Math.min(z.w, z.h) * 0.1, 30, 58); }
  refresh() {
    for (const s of this.st) { s.stick = null; s.aim = null; s.btn.clear(); }
    for (const q of this.ptr.values()) {
      const s = this.st[q.z.player]; const R = this.unit(q.z) * 1.25;
      const dx = q.x - q.ox, dy = q.y - q.oy, m = Math.hypot(dx, dy);
      if (q.kind === 'btn') { s.btn.add(q.id); if (q.id === 'fire' && m > 16) s.aim = { x: dx / m, y: dy / m }; }
      else if (q.kind === 'stick') { const k = m > R ? R / m : 1; s.stick = { x: m < 5 ? 0 : dx * k / R, y: m < 5 ? 0 : dy * k / R, ox: q.ox, oy: q.oy, R }; }
    }
  }
  read(player) { const s = this.st[player]; const o = { stick: s.stick, aim: s.aim, btn: s.btn, lookDX: s.lookDX, lookDY: s.lookDY }; s.lookDX = 0; s.lookDY = 0; return o; }
  draw(ctx, cols, extra = {}) {
    for (const z of this.zones) {
      const s = this.st[z.player], col = cols[z.player] || S.COL.core, u = this.unit(z);
      ctx.save(); ctx.translate(z.x, z.y); if (z.rot) { ctx.translate(z.w, z.h); ctx.rotate(Math.PI); }
      for (const b of z.buttons) {
        if (b.hidden) continue;
        const bx = b.fx * z.w, by = b.fy * z.h, on = s.btn.has(b.id);
        ctx.fillStyle = S.rgba(col, on ? 0.42 : 0.14); ctx.strokeStyle = S.rgba(col, 0.6); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(bx, by, b.r, 0, 6.283); ctx.fill(); ctx.stroke();
        const cd = extra.cooldown && extra.cooldown(z.player, b.id);
        if (cd > 0) { ctx.fillStyle = S.rgba(S.COL.ground, 0.55); ctx.beginPath(); ctx.moveTo(bx, by); ctx.arc(bx, by, b.r, -Math.PI / 2, -Math.PI / 2 + cd * 6.283); ctx.closePath(); ctx.fill(); }
        ctx.fillStyle = S.rgba(S.COL.text, 0.9); ctx.font = `800 ${Math.round(b.r * (b.label.length > 5 ? 0.24 : 0.3))}px Unbounded, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(b.label, bx, by);
      }
      for (const q of this.ptr.values()) {
        if (q.z !== z) continue;
        if (q.kind === 'btn' && q.id === 'fire' && s.aim) {
          ctx.strokeStyle = S.rgba(col, 0.7); ctx.lineWidth = 3; ctx.setLineDash([4, 6]);
          ctx.beginPath(); ctx.moveTo(q.ox, q.oy); ctx.lineTo(q.x, q.y); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = col; ctx.beginPath(); ctx.arc(q.x, q.y, 9, 0, 6.283); ctx.fill();
        }
        if (q.kind === 'stick' && s.stick) {
          ctx.strokeStyle = S.rgba(col, 0.45); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.stick.ox, s.stick.oy, s.stick.R, 0, 6.283); ctx.stroke();
          ctx.fillStyle = S.rgba(col, 0.5); ctx.beginPath(); ctx.arc(s.stick.ox + s.stick.x * s.stick.R, s.stick.oy + s.stick.y * s.stick.R, u * 0.45, 0, 6.283); ctx.fill();
        }
      }
      ctx.restore();
    }
  }
};

// ----------------------------------------------------------------------
//  skins
// ----------------------------------------------------------------------
S.SKINS = [
  { id: 'ember', name: 'Ember', rarity: 0, base: '#ffb13b', accent: '#ffe0a1', pattern: 'belly' },
  { id: 'nightshade', name: 'Nightshade', rarity: 0, base: '#9d7dff', accent: '#d6caff', pattern: 'belly' },
  { id: 'mint', name: 'Mint Drop', rarity: 0, base: '#4fd8a5', accent: '#d2fbe9', pattern: 'spots', acc: 'sprout' },
  { id: 'bubblegum', name: 'Bubblegum', rarity: 1, base: '#ff7eb6', accent: '#ffe3f0', pattern: 'stripes', acc: 'ears' },
  { id: 'glacier', name: 'Glacier', rarity: 1, base: '#7cc8ff', accent: '#f2fbff', pattern: 'gradient', acc: 'spikes', rough: 0.18 },
  { id: 'hornet', name: 'Hornet', rarity: 1, base: '#ffd23f', accent: '#2a2112', pattern: 'stripes', acc: 'antenna', eyes: 'angry' },
  { id: 'magma', name: 'Magma', rarity: 2, base: '#3b100b', accent: '#ff6a1f', pattern: 'cracks', glow: '#ff6a1f', acc: 'horns', eyes: 'angry' },
  { id: 'robo', name: 'Robo Unit', rarity: 2, base: '#9aa3b5', accent: '#4b5366', pattern: 'metal', acc: 'visor', metal: 0.7, rough: 0.32 },
  { id: 'toxic', name: 'Toxic', rarity: 2, base: '#22330d', accent: '#a6ff2e', pattern: 'swirl', glow: '#a6ff2e', acc: 'antenna' },
  { id: 'gent', name: 'Sir Blobbington', rarity: 2, base: '#263a6b', accent: '#e8e1cf', pattern: 'belly', acc: 'tophat', eyes: 'sleepy' },
  { id: 'cosmos', name: 'Cosmos', rarity: 3, base: '#0b0820', accent: '#7a5cff', pattern: 'stars', glow: '#ffffff', acc: 'orbit' },
  { id: 'monarch', name: 'Jelly Monarch', rarity: 3, base: '#ffc93a', accent: '#fff1b8', pattern: 'metal', acc: 'crown', metal: 0.75, rough: 0.25 },
  { id: 'phantom', name: 'Phantom', rarity: 3, base: '#eef0ff', accent: '#b9c2ff', pattern: 'solid', acc: 'halo', opacity: 0.62, eyes: 'sleepy' },
];
S.skin = id => S.SKINS.find(s => s.id === id) || S.SKINS[0];

// the skin's surface as a wrap-around texture (top of the canvas is the top of the blob)
function paintSkin(skin, g, w, h, emissive) {
  const r = S.rng(S.hash(skin.id));
  const A = skin.accent, B = skin.base;
  if (emissive) { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); } else {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, S.shade(B, 0.12)); gr.addColorStop(1, S.shade(B, -0.12));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }
  const wrap = (fn) => { for (const dx of [-w, 0, w]) fn(dx); };
  switch (skin.pattern) {
    case 'belly': if (!emissive) { g.fillStyle = A; g.globalAlpha = 0.85; g.beginPath(); g.ellipse(w * 0.25, h * 0.78, w * 0.2, h * 0.3, 0, 0, 6.283); g.fill(); g.globalAlpha = 1; } break;
    case 'stripes': if (!emissive) { g.fillStyle = A; for (let y = 8; y < h; y += 22) g.fillRect(0, y, w, 10); } break;
    case 'spots': if (!emissive) { g.fillStyle = A; for (let i = 0; i < 26; i++) { const x = r.range(0, w), y = r.range(10, h - 10), rr = r.range(5, 13); wrap(dx => { g.beginPath(); g.arc(x + dx, y, rr, 0, 6.283); g.fill(); }); } } break;
    case 'gradient': if (!emissive) { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, A); gr.addColorStop(0.55, B); gr.addColorStop(1, S.shade(B, -0.25)); g.fillStyle = gr; g.fillRect(0, 0, w, h); } break;
    case 'swirl': { g.strokeStyle = A; g.lineWidth = 9; for (let x = -h; x < w + h; x += 34) { g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 30, h * 0.3, x - 10, h * 0.7, x + 40, h); g.stroke(); } } break;
    case 'cracks': { g.strokeStyle = emissive ? '#fff' : A; g.lineCap = 'round';
      for (let i = 0; i < 18; i++) { let x = r.range(0, w), y = r.range(0, h); g.lineWidth = r.range(1.5, 3.5); g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 6; k++) { x += r.range(-22, 22); y += r.range(-16, 16); g.lineTo(x, y); } g.stroke(); } } break;
    case 'stars': {
      if (!emissive) for (let i = 0; i < 6; i++) { const x = r.range(0, w), y = r.range(0, h); const gr = g.createRadialGradient(x, y, 0, x, y, 40); gr.addColorStop(0, S.rgba(A, 0.5)); gr.addColorStop(1, S.rgba(A, 0)); g.fillStyle = gr; g.fillRect(x - 40, y - 40, 80, 80); }
      g.fillStyle = '#fff'; for (let i = 0; i < 170; i++) { g.globalAlpha = r.range(0.4, 1); g.beginPath(); g.arc(r.range(0, w), r.range(0, h), r.range(0.4, 1.5), 0, 6.283); g.fill(); } g.globalAlpha = 1; } break;
    case 'metal': if (!emissive) { for (let i = 0; i < 260; i++) { g.strokeStyle = r.next() < 0.5 ? S.rgba('#ffffff', r.range(0.03, 0.12)) : S.rgba('#000000', r.range(0.03, 0.12)); g.lineWidth = 1; const y = r.range(0, h); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + r.range(-2, 2)); g.stroke(); }
      g.fillStyle = A; g.globalAlpha = 0.35; g.fillRect(0, h * 0.62, w, 6); g.globalAlpha = 1; } break;
    default: break;
  }
}
const texCache = {};
S.skinTextures = skin => {
  if (texCache[skin.id]) return texCache[skin.id];
  const mk = em => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; paintSkin(skin, c.getContext('2d'), 256, 128, em); return new THREE.CanvasTexture(c); };
  const out = { map: mk(false), emissiveMap: skin.glow ? mk(true) : null };
  texCache[skin.id] = out; return out;
};
// flat 2D swatch for menus
S.skinSwatch = (cv, skin, size = 64) => {
  const pr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = size * pr; cv.height = size * pr; const g = cv.getContext('2d'); g.setTransform(pr, 0, 0, pr, 0, 0);
  const c = size / 2, R = size * 0.4;
  const tile = document.createElement('canvas'); tile.width = 256; tile.height = 128; paintSkin(skin, tile.getContext('2d'), 256, 128, false);
  g.save(); g.globalAlpha = skin.opacity || 1; g.beginPath(); g.arc(c, c + 2, R, 0, 6.283); g.clip();
  g.drawImage(tile, 40, 0, 110, 128, c - R, c + 2 - R, R * 2, R * 2);
  const sh = g.createRadialGradient(c - R * 0.4, c - R * 0.4, R * 0.1, c, c, R * 1.1); sh.addColorStop(0, 'rgba(255,255,255,0.35)'); sh.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.fillStyle = sh; g.fillRect(0, 0, size, size); g.restore(); g.globalAlpha = 1;
  // eyes
  for (const sx of [-1, 1]) {
    const ex = c + sx * R * 0.34, ey = c - R * 0.12, er = R * 0.24 * (skin.eyes === 'sleepy' ? 1 : 1);
    g.fillStyle = '#fbf7ff'; g.beginPath(); g.ellipse(ex, ey, er, er * (skin.eyes === 'sleepy' ? 0.55 : 1), 0, 0, 6.283); g.fill();
    g.fillStyle = '#161022'; g.beginPath(); g.arc(ex, ey + (skin.eyes === 'sleepy' ? 1 : 0), er * 0.5, 0, 6.283); g.fill();
    if (skin.eyes === 'angry') { g.strokeStyle = '#161022'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(ex - sx * er, ey - er * 1.5); g.lineTo(ex + sx * er * 0.6, ey - er * 0.9); g.stroke(); }
  }
  // accessory hint
  const a = skin.acc; g.lineWidth = 2;
  if (a === 'crown') { g.fillStyle = '#ffd34d'; g.beginPath(); g.moveTo(c - 12, c - R + 2); g.lineTo(c - 12, c - R - 10); g.lineTo(c - 6, c - R - 4); g.lineTo(c, c - R - 12); g.lineTo(c + 6, c - R - 4); g.lineTo(c + 12, c - R - 10); g.lineTo(c + 12, c - R + 2); g.closePath(); g.fill(); }
  if (a === 'halo') { g.strokeStyle = '#ffe27a'; g.lineWidth = 3; g.beginPath(); g.ellipse(c, c - R - 5, 12, 4, 0, 0, 6.283); g.stroke(); }
  if (a === 'tophat') { g.fillStyle = '#15131c'; g.fillRect(c - 9, c - R - 16, 18, 16); g.fillRect(c - 14, c - R - 1, 28, 4); g.fillStyle = skin.accent; g.fillRect(c - 9, c - R - 5, 18, 3); }
  if (a === 'ears') { g.fillStyle = skin.base; for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(c + sx * 6, c - R + 4); g.lineTo(c + sx * 18, c - R - 10); g.lineTo(c + sx * 20, c - R + 8); g.closePath(); g.fill(); } }
  if (a === 'horns') { g.fillStyle = '#efe6d2'; for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(c + sx * 8, c - R + 6); g.quadraticCurveTo(c + sx * 22, c - R - 4, c + sx * 16, c - R - 14); g.lineTo(c + sx * 14, c - R + 4); g.closePath(); g.fill(); } }
  if (a === 'antenna') { g.strokeStyle = skin.accent; for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(c + sx * 5, c - R + 3); g.lineTo(c + sx * 11, c - R - 12); g.stroke(); g.fillStyle = skin.glow || skin.accent; g.beginPath(); g.arc(c + sx * 11, c - R - 13, 3, 0, 6.283); g.fill(); } }
  if (a === 'sprout') { g.strokeStyle = '#3c9a53'; g.beginPath(); g.moveTo(c, c - R + 2); g.lineTo(c, c - R - 8); g.stroke(); g.fillStyle = '#6fe28a'; g.beginPath(); g.ellipse(c - 5, c - R - 9, 6, 3, -0.5, 0, 6.283); g.ellipse(c + 5, c - R - 10, 6, 3, 0.5, 0, 6.283); g.fill(); }
  if (a === 'spikes') { g.fillStyle = '#dff6ff'; for (let k = -2; k <= 2; k++) { const x = c + k * 7; g.beginPath(); g.moveTo(x - 4, c - R + 5 + Math.abs(k) * 2); g.lineTo(x, c - R - 9 + Math.abs(k) * 3); g.lineTo(x + 4, c - R + 5 + Math.abs(k) * 2); g.fill(); } }
  if (a === 'visor') { g.fillStyle = 'rgba(80,230,255,0.75)'; g.beginPath(); g.ellipse(c, c - R * 0.12, R * 0.8, R * 0.3, 0, 0, 6.283); g.fill(); }
  if (a === 'orbit') { g.strokeStyle = 'rgba(200,190,255,0.8)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(c, c + 2, R * 1.15, R * 0.35, -0.3, 0, 6.283); g.stroke(); g.fillStyle = '#cfc6ff'; g.beginPath(); g.arc(c + R * 1.05, c - 4, 3, 0, 6.283); g.fill(); }
};

// ----------------------------------------------------------------------
//  three.js helpers
// ----------------------------------------------------------------------
S.has3D = () => !!window.THREE;
const colCache = new Map();
S.color = hex => { let c = colCache.get(hex); if (!c) { c = new THREE.Color(hex); colCache.set(hex, c); } return c; };

let TX = null;
S.tex = () => {
  if (TX) return TX;
  const mk = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return new THREE.CanvasTexture(c); };
  TX = {
    glow: mk(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.22, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }),
    disc: mk(512, 512, (g, S2) => {
      g.translate(256, 256);
      const gr = g.createRadialGradient(0, 0, 92, 0, 0, 256); gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(0.32, 'rgba(255,255,255,0.14)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 256, 0, 6.283); g.fill();
      for (let i = 0; i < 320; i++) { const f = rand(0.37, 0.98), a0 = rand(0, 6.28); g.strokeStyle = `rgba(255,255,255,${(rand(0.08, 0.45) * (1.15 - f)).toFixed(3)})`; g.lineWidth = rand(1, 4.5); g.beginPath(); g.arc(0, 0, f * 256, a0, a0 + rand(0.25, 1.5)); g.stroke(); }
    }),
    stars: mk(2048, 1024, (g, w, h) => {
      g.fillStyle = '#07050d'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) { const x = rand(0, w), y = rand(h * 0.15, h * 0.7), rr = rand(120, 360); const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, S.rgba([S.COL.nox, '#3f6bff', '#ff6aa8'][i % 3], 0.16)); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
      for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(255,255,255,${rand(0.2, 1).toFixed(2)})`; const s = Math.random() < 0.03 ? 2.2 : rand(0.5, 1.4); g.fillRect(rand(0, w), rand(0, h), s, s); }
    }),
    stripes: mk(256, 64, (g, w, h) => { g.clearRect(0, 0, w, h); for (let x = 0; x < w; x += 32) { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x, 0, 14, h); } }),
  };
  TX.stars.mapping = THREE.EquirectangularReflectionMapping;
  TX.stripes.wrapS = THREE.RepeatWrapping;
  return TX;
};

// the blob: wobbling body (a vertex-shader wobble keeps it cheap for many blobs), eyes, accessory
let BG = null;
function blobGeos() {
  if (BG) return BG;
  BG = { hi: new THREE.SphereGeometry(1, 40, 28), low: new THREE.SphereGeometry(1, 26, 18), eye: new THREE.SphereGeometry(1, 16, 12), box: new THREE.BoxGeometry(1, 1, 1),
    white: new THREE.MeshStandardMaterial({ color: 0xfbf7ff, roughness: 0.22 }), pupil: new THREE.MeshBasicMaterial({ color: 0x140e1f }) };
  return BG;
}
function wobble(mat) {
  mat.userData.u = { uTime: { value: 0 }, uPhase: { value: Math.random() * 9 } };
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = mat.userData.u.uTime; sh.uniforms.uPhase = mat.userData.u.uPhase;
    sh.vertexShader = 'uniform float uTime;\nuniform float uPhase;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nfloat az_ = atan(position.z, position.x);\nfloat w_ = 1.0 + 0.045*sin(uTime*3.2 + az_*3.0 + uPhase) + 0.028*sin(uTime*5.1 - az_*5.0 + position.y*3.0 + uPhase*2.0) + 0.02*sin(uTime*4.2 + position.y*6.0);\ntransformed *= w_;');
  };
  mat.customProgramCacheKey = () => 'shed-blob';
}
function accessory(skin) {
  const T = THREE, g = new T.Group(), a = skin.acc;
  const M = (c, o = {}) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.4 }, o));
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, s = null) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); if (s) m.scale.set(s[0], s[1], s[2]); g.add(m); return m; };
  if (a === 'crown') {
    const gold = M('#ffcf40', { metalness: 0.8, roughness: 0.25, emissive: '#5a3a00', emissiveIntensity: 0.4 });
    add(new T.CylinderGeometry(0.36, 0.4, 0.18, 24, 1, true), gold, 0, 0.98, 0);
    for (let k = 0; k < 5; k++) { const an = k / 5 * 6.283; add(new T.ConeGeometry(0.07, 0.22, 8), gold, Math.cos(an) * 0.37, 1.16, Math.sin(an) * 0.37); add(blobGeos().eye, M('#ff4f8a', { emissive: '#ff4f8a', emissiveIntensity: 0.4 }), Math.cos(an) * 0.39, 0.98, Math.sin(an) * 0.39, 0, 0, 0, [0.05, 0.05, 0.05]); }
  } else if (a === 'halo') {
    const h = add(new T.TorusGeometry(0.45, 0.05, 10, 40), new T.MeshBasicMaterial({ color: '#ffe27a' }), 0, 1.35, 0, Math.PI / 2);
    g.userData.update = t => { h.position.y = 1.35 + Math.sin(t * 2) * 0.05; h.rotation.z = t * 0.6; };
  } else if (a === 'tophat') {
    const blk = M('#16131d', { roughness: 0.6 });
    add(new T.CylinderGeometry(0.3, 0.32, 0.5, 24), blk, 0, 1.16, 0); add(new T.CylinderGeometry(0.52, 0.52, 0.04, 28), blk, 0, 0.92, 0);
    add(new T.CylinderGeometry(0.315, 0.325, 0.08, 24), M(skin.accent), 0, 0.98, 0);
  } else if (a === 'ears') {
    for (const s of [-1, 1]) add(new T.ConeGeometry(0.2, 0.36, 4), M(skin.base), -0.05, 0.86, s * 0.45, s * 0.35, 0, 0);
  } else if (a === 'horns') {
    for (const s of [-1, 1]) add(new T.ConeGeometry(0.11, 0.5, 10), M('#efe6d2'), -0.05, 0.92, s * 0.42, s * 0.6, 0, -0.2);
  } else if (a === 'antenna') {
    const tip = new T.MeshBasicMaterial({ color: skin.glow || skin.accent });
    for (const s of [-1, 1]) { add(new T.CylinderGeometry(0.02, 0.02, 0.5, 6), M('#222'), 0, 1.08, s * 0.16, s * 0.35, 0, 0); add(blobGeos().eye, tip, 0, 1.32, s * 0.25, 0, 0, 0, [0.08, 0.08, 0.08]); }
  } else if (a === 'sprout') {
    add(new T.CylinderGeometry(0.025, 0.03, 0.3, 6), M('#3c9a53'), 0, 1.06, 0);
    for (const s of [-1, 1]) add(blobGeos().eye, M('#6fe28a'), 0, 1.2, s * 0.13, s * 0.6, 0, 0, [0.06, 0.04, 0.16]);
  } else if (a === 'spikes') {
    const ice = M('#e3f7ff', { roughness: 0.1, transparent: true, opacity: 0.85, emissive: '#5fb8ff', emissiveIntensity: 0.3 });
    for (let k = 0; k < 6; k++) { const an = -1 + k * 0.4; add(new T.ConeGeometry(0.1, 0.36, 6), ice, -Math.cos(an) * 0.35 - 0.1, 0.9, Math.sin(an) * 0.45, Math.sin(an) * 0.5, 0, Math.cos(an) * 0.4); }
  } else if (a === 'visor') {
    add(new T.CylinderGeometry(0.86, 0.86, 0.26, 32, 1, true, Math.PI / 2 - 0.95, 1.9), new T.MeshStandardMaterial({ color: '#50e6ff', emissive: '#1fb7d6', emissiveIntensity: 0.8, transparent: true, opacity: 0.75, side: T.DoubleSide, roughness: 0.1 }), 0, 0.58, 0);
  } else if (a === 'orbit') {
    const ring = add(new T.TorusGeometry(1.35, 0.018, 6, 64), new T.MeshBasicMaterial({ color: '#c9bfff', transparent: true, opacity: 0.7 }), 0, 0.5, 0, Math.PI / 2 - 0.35);
    const moon = add(blobGeos().eye, new T.MeshBasicMaterial({ color: '#d9d1ff' }), 1.35, 0.5, 0, 0, 0, 0, [0.09, 0.09, 0.09]);
    g.userData.update = t => { const a2 = t * 1.4; moon.position.set(Math.cos(a2) * 1.35, 0.5 + Math.sin(a2) * 0.45, Math.sin(a2) * 1.27); ring.rotation.z = t * 0.2; };
  }
  return g.children.length ? g : null;
}
S.makeBlob = (skin, o = {}) => {
  const T = THREE, G = blobGeos();
  const tx = S.skinTextures(skin);
  const mat = new T.MeshStandardMaterial({ color: 0xffffff, map: tx.map, roughness: skin.rough == null ? 0.42 : skin.rough, metalness: skin.metal || 0.04,
    emissive: skin.glow || skin.base, emissiveMap: tx.emissiveMap, emissiveIntensity: skin.glow ? 0.9 : 0.06, transparent: (skin.opacity || 1) < 1, opacity: skin.opacity || 1 });
  wobble(mat);
  const body = new T.Mesh(o.low ? G.low : G.hi, mat); body.castShadow = !!o.shadow;
  const bodyG = new T.Group(); bodyG.add(body);
  const head = new T.Group();
  const eyes = [-1, 1].map(side => {
    const w = new T.Mesh(G.eye, G.white), pu = new T.Mesh(G.eye, G.pupil), br = new T.Mesh(G.box, G.pupil);
    const base = new T.Vector3(0.62, 0.62, side * 0.44).normalize().multiplyScalar(0.93);
    w.position.copy(base); head.add(w, pu, br); return { w, pu, br, base, side };
  });
  const acc = accessory(skin); if (acc) head.add(acc);
  const hold = new T.Group(); head.add(hold); // guns attach here
  const root = new T.Group(); root.add(bodyG, head);
  const st = { phase: Math.random() * 9, blinkT: rand(1, 4), blink: 0 };
  const er0 = 0.25;
  function pose(q) {
    const t = q.t || 0, r = q.r, dt = q.dt || 0.016;
    root.position.set(q.x, q.y || 0, q.z);
    const vx = q.vx || 0, vz = q.vz || 0, sp = Math.hypot(vx, vz), va = Math.atan2(vz, vx);
    const stretch = Math.min(0.2, sp / 2600) + (q.dash ? 0.22 : 0);
    const charge = q.charge || 0, squash = q.squash || 0;
    const squat = 0.94 + 0.03 * Math.sin(t * 2.2 + st.phase) - charge * 0.12 - squash * 0.25 - stretch * 0.3 + (q.hop || 0);
    const cy = r * squat * 0.92;
    bodyG.position.y = cy; bodyG.rotation.y = -va; bodyG.scale.set(r * (1 + stretch), r * squat, r * (1 - stretch * 0.4));
    head.position.y = cy; head.rotation.y = -(q.aim || 0); head.scale.set(r, r * squat, r);
    st.blinkT -= dt; if (st.blinkT <= 0) { st.blink = 0.14; st.blinkT = rand(2, 5.5); } st.blink -= dt;
    const bk = (st.blink > 0 ? 0.15 : 1) * (skin.eyes === 'sleepy' ? 0.55 : 1);
    const nervous = q.nervous || 0, er = er0 + nervous * 0.08;
    const rel = q.look == null ? 0 : q.look - (q.aim || 0);
    const lx = Math.cos(rel), lz = Math.sin(rel);
    const angry = skin.eyes === 'angry' || charge > 0.4;
    for (const e of eyes) {
      e.w.scale.set(er, er * bk, er);
      const px = e.base.x * 0.55 + lx * 0.6, py = e.base.y * 0.55, pz = e.base.z * 0.55 + lz * 0.6, m = Math.hypot(px, py, pz);
      e.pu.position.set(e.base.x + px / m * er * 0.62, e.base.y + py / m * er * 0.62 * bk, e.base.z + pz / m * er * 0.62);
      const ps = er * (0.52 - nervous * 0.12); e.pu.scale.set(ps, ps * bk, ps);
      e.br.visible = angry;
      if (angry) { e.br.position.set(e.base.x - 0.02, e.base.y + er * 1.15, e.base.z); e.br.rotation.set(e.side * 0.45, 0, 0); e.br.scale.set(er * 0.4, er * 0.3, er * 1.5); }
    }
    if (acc && acc.userData.update) acc.userData.update(t);
    mat.userData.u.uTime.value = t;
    const f = Math.min(1, (q.flash || 0) * 5); mat.color.setScalar(1 + f * 2.5);
    const op = (q.opacity == null ? 1 : q.opacity) * (skin.opacity || 1); mat.opacity = op; mat.transparent = op < 0.999;
  }
  return { root, head, hold, mat, pose, skin, dispose() { mat.dispose(); } };
};

// guns: stats live here so every mode shares them
S.GUNS = {
  pebbler: { name: 'Pebbler', kind: 'charge', cost: 2.5, costMax: 11, speed: 800, speedMax: 640, cd: 0.15, dmg: 1.6, spread: 0, range: 520, weight: 8, desc: 'Tap for pellets, hold to hurl a chunk' },
  spray: { name: 'Spray', kind: 'auto', cost: 1.1, speed: 940, cd: 0.075, dmg: 1.7, spread: 0.13, range: 420, weight: 22, desc: 'Fast and wild' },
  scatter: { name: 'Scatter', kind: 'pellets', pellets: 7, cost: 0.95, speed: 800, cd: 0.75, dmg: 1.9, spread: 0.3, drag: 1.7, range: 220, weight: 18, desc: 'Seven pellets up close' },
  lance: { name: 'Lance', kind: 'rail', cost: 7, speed: 2500, cd: 1.0, dmg: 3.3, spread: 0, drag: 0.08, range: 900, weight: 11, desc: 'Railgun that pierces' },
  lobber: { name: 'Lobber', kind: 'lob', cost: 7, cd: 0.9, dmg: 26, blast: 125, range: 560, weight: 12, desc: 'Arcing blob that bursts' },
  leech: { name: 'Leech', kind: 'beam', cost: 2.5, cd: 0, dps: 26, range: 300, weight: 6, desc: 'Beam that drinks their mass' },
  singularity: { name: 'Singularity', kind: 'orb', cost: 14, cd: 2.2, dps: 16, pull: 280, speed: 300, life: 2.6, weight: 4, desc: 'Fires a tiny black hole' },
  // Mythics: never in normal loot. The black hole throws one out when it explodes; drop is its chance of being the one
  horizon: { name: 'Event Horizon', kind: 'myth', mythic: true, drop: 40, cost: 0, speed: 2600, cd: 0.12, dmg: 3, bolts: 3, spread: 0.09, seek: 7, range: 1150, weight: 0, desc: 'Free, seeking bolts that pierce blobs and walls' },
  meteor: { name: 'Meteor Shower', kind: 'lob', mythic: true, drop: 30, cost: 0, cd: 0.55, dmg: 34, blast: 190, range: 1100, volley: 5, weight: 0, desc: 'Rains five bursting meteors at once' },
  quasar: { name: 'Quasar', kind: 'ray', mythic: true, drop: 20, cost: 0, cd: 0, dps: 150, push: 900, width: 26, range: 1500, weight: 0, desc: 'A beam through everything in its path' },
  crunch: { name: 'Big Crunch', kind: 'orb', mythic: true, drop: 10, cost: 0, cd: 1.4, dps: 80, pull: 720, force: 2400, speed: 460, life: 3.6, weight: 0, desc: 'Fires a black hole big enough to swallow a squad' },
};
S.MYTHICS = Object.keys(S.GUNS).filter(k => S.GUNS[k].mythic);
const gunMats = {};
S.gunMesh = (id, rarity = 0) => {
  const T = THREE, g = new T.Group();
  const key = 'r' + rarity;
  if (!gunMats[key]) gunMats[key] = { body: new T.MeshStandardMaterial({ color: '#2b2440', roughness: 0.45, metalness: 0.5 }), acc: new T.MeshStandardMaterial({ color: S.RARITY[rarity].col, emissive: S.RARITY[rarity].col, emissiveIntensity: 0.55, roughness: 0.3 }), dark: new T.MeshBasicMaterial({ color: '#05030a' }) };
  const M = gunMats[key];
  const box = (w, h, d, x, y, z, m = M.body) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; };
  const cyl = (r, l, x, y, z, m = M.body, rz = Math.PI / 2) => { const o = new T.Mesh(new T.CylinderGeometry(r, r, l, 12), m); o.position.set(x, y, z); o.rotation.z = rz; g.add(o); return o; };
  switch (id) {
    case 'spray': box(0.7, 0.2, 0.16, 0.1, 0, 0); box(0.12, 0.28, 0.1, 0.05, -0.2, 0, M.acc); cyl(0.05, 0.35, 0.6, 0.02, 0); box(0.5, 0.05, 0.17, 0.1, 0.12, 0, M.acc); break;
    case 'scatter': cyl(0.07, 0.8, 0.35, 0.04, 0.06); cyl(0.07, 0.8, 0.35, 0.04, -0.06); box(0.4, 0.18, 0.2, -0.1, -0.04, 0, M.acc); break;
    case 'lance': cyl(0.04, 1.3, 0.45, 0, 0); box(0.45, 0.16, 0.14, -0.2, -0.03, 0); cyl(0.06, 0.4, -0.05, 0.14, 0, M.acc); for (let k = 0; k < 3; k++) { const r = new T.Mesh(new T.TorusGeometry(0.08, 0.02, 6, 16), M.acc); r.position.set(0.4 + k * 0.2, 0, 0); r.rotation.y = Math.PI / 2; g.add(r); } break;
    case 'lobber': cyl(0.17, 0.85, 0.25, 0, 0); { const r = new T.Mesh(new T.TorusGeometry(0.18, 0.04, 8, 20), M.acc); r.position.set(0.66, 0, 0); r.rotation.y = Math.PI / 2; g.add(r); } box(0.2, 0.25, 0.12, -0.1, -0.2, 0); break;
    case 'leech': box(0.5, 0.2, 0.18, 0, 0, 0); for (const s of [-1, 1]) { const c = new T.Mesh(new T.ConeGeometry(0.05, 0.4, 8), M.acc); c.position.set(0.42, 0, s * 0.07); c.rotation.z = -Math.PI / 2; g.add(c); } { const b = new T.Mesh(new T.SphereGeometry(0.1, 12, 10), M.acc); b.position.set(0.05, 0.16, 0); g.add(b); } break;
    case 'singularity': box(0.45, 0.22, 0.2, -0.1, 0, 0); { const r = new T.Mesh(new T.TorusGeometry(0.17, 0.04, 8, 24), M.acc); r.position.set(0.35, 0, 0); r.rotation.y = Math.PI / 2; g.add(r); const h = new T.Mesh(new T.SphereGeometry(0.11, 14, 10), M.dark); h.position.set(0.35, 0, 0); g.add(h); } break;
    case 'horizon': {
      box(0.55, 0.24, 0.22, -0.15, 0, 0); box(0.14, 0.3, 0.12, -0.2, -0.22, 0, M.acc);
      const h = new T.Mesh(new T.SphereGeometry(0.17, 16, 12), M.dark); h.position.set(0.38, 0, 0); g.add(h);
      for (let k = 0; k < 2; k++) { const r = new T.Mesh(new T.TorusGeometry(0.26 + k * 0.08, 0.03, 8, 32), M.acc); r.position.set(0.38, 0, 0); r.rotation.set(k ? 0.9 : 0, Math.PI / 2, k ? 0.5 : 0); g.add(r); }
      for (let k = 0; k < 3; k++) { const c = new T.Mesh(new T.ConeGeometry(0.045, 0.42, 8), M.acc); const a = k / 3 * Math.PI * 2; c.position.set(0.72, Math.cos(a) * 0.12, Math.sin(a) * 0.12); c.rotation.z = -Math.PI / 2; g.add(c); }
      break;
    }
    case 'meteor': {
      cyl(0.22, 0.7, 0.2, 0, 0); { const r = new T.Mesh(new T.TorusGeometry(0.23, 0.05, 8, 24), M.acc); r.position.set(0.56, 0, 0); r.rotation.y = Math.PI / 2; g.add(r); }
      for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2, b = new T.Mesh(new T.DodecahedronGeometry(0.07, 0), M.acc); b.position.set(0.1 + (k % 2) * 0.2, 0.26 + Math.cos(a) * 0.05, Math.sin(a) * 0.18); g.add(b); }
      box(0.2, 0.26, 0.12, -0.2, -0.22, 0);
      break;
    }
    case 'quasar': {
      box(0.6, 0.2, 0.2, -0.05, 0, 0); cyl(0.07, 0.6, 0.5, 0, 0, M.acc);
      for (let k = 0; k < 4; k++) { const f = new T.Mesh(new T.BoxGeometry(0.04, 0.34, 0.04), M.acc); f.position.set(-0.1 + k * 0.12, 0, 0); f.rotation.x = k * 0.8; g.add(f); }
      const c = new T.Mesh(new T.SphereGeometry(0.09, 12, 10), M.acc); c.position.set(0.82, 0, 0); g.add(c);
      break;
    }
    case 'crunch': {
      box(0.5, 0.26, 0.24, -0.15, 0, 0);
      const h = new T.Mesh(new T.SphereGeometry(0.24, 16, 12), M.dark); h.position.set(0.42, 0.05, 0); g.add(h);
      for (let k = 0; k < 3; k++) { const r = new T.Mesh(new T.TorusGeometry(0.3 + k * 0.05, 0.025, 8, 32), M.acc); r.position.set(0.42, 0.05, 0); r.rotation.set(k * 0.7, Math.PI / 2, k * 0.4); g.add(r); }
      break;
    }
    default: box(0.45, 0.2, 0.16, 0, 0, 0); cyl(0.05, 0.3, 0.35, 0.02, 0); box(0.12, 0.22, 0.1, -0.12, -0.17, 0, M.acc); break;
  }
  return g;
};

// the black hole: horizon, glow, tilted accretion discs, photon ring, optional jets
S.makeBlackHole = (o = {}) => {
  const T = THREE, tx = S.tex(), g = new T.Group();
  const hole = new T.Mesh(new T.SphereGeometry(1, 48, 32), new T.MeshBasicMaterial({ color: 0x030106 })); g.add(hole);
  const haloMat = new T.SpriteMaterial({ map: tx.glow, color: S.COL.core, blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
  const halo = new T.Sprite(haloMat); g.add(halo);
  const tilt = new T.Group(); tilt.rotation.set(o.tiltX == null ? 0.12 : o.tiltX, 0, o.tiltZ == null ? 0.22 : o.tiltZ); g.add(tilt);
  const dm = new T.MeshBasicMaterial({ map: tx.disc, color: S.COL.core, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false });
  const disc = new T.Mesh(new T.RingGeometry(1.25, 3.4, 128, 1), dm); disc.rotation.x = -Math.PI / 2; tilt.add(disc);
  const dm2 = dm.clone(); dm2.opacity = 0.5;
  const disc2 = new T.Mesh(disc.geometry, dm2); disc2.rotation.x = -Math.PI / 2; disc2.scale.setScalar(0.82); tilt.add(disc2);
  const rimMat = new T.MeshBasicMaterial({ color: S.COL.core, fog: false });
  const rim = new T.Mesh(new T.TorusGeometry(1.03, 0.035, 8, 96), rimMat); rim.rotation.x = Math.PI / 2; tilt.add(rim);
  let jets = null;
  if (o.jets) {
    const jm = new T.MeshBasicMaterial({ color: '#b9a6ff', transparent: true, opacity: 0.18, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false });
    jets = new T.Group();
    for (const s of [1, -1]) { const c = new T.Mesh(new T.ConeGeometry(0.5, 7, 24, 1, true), jm); c.position.y = s * 3.8; c.rotation.x = s > 0 ? Math.PI : 0; jets.add(c); }
    tilt.add(jets);
  }
  const light = o.light ? new T.PointLight(S.COL.core, 1.2, 1, 1.2) : null; if (light) g.add(light);
  return {
    group: g,
    update(t, R, u = {}) {
      const danger = u.danger || 0, c = danger > 0 ? S.color(S.COL.danger) : S.color(S.COL.core);
      hole.scale.setScalar(R);
      halo.scale.setScalar(R * (u.halo || 3.6)); haloMat.color.copy(c); haloMat.opacity = (u.haloOpacity || 0.32) + danger * 0.3;
      disc.scale.setScalar(R); disc.rotation.z = -t * (u.spin || 0.8); disc2.scale.setScalar(R * 0.82); disc2.rotation.z = t * 0.5 * (u.spin || 0.8);
      dm.color.copy(c); dm2.color.copy(c); dm.opacity = u.discOpacity || 0.6; rimMat.color.copy(c); rim.scale.setScalar(R);
      if (jets) { jets.scale.setScalar(R); jets.rotation.y = t * 0.3; }
      if (light) { light.distance = R * 6; light.intensity = 1 + danger; light.color.copy(c); }
    },
  };
};

// additive glow points for particles, trails, aim dots
S.makeGlow = (max = 4000) => {
  const T = THREE, tx = S.tex();
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 4), size = new Float32Array(max);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage));
  geo.setAttribute('rgba', new T.BufferAttribute(col, 4).setUsage(T.DynamicDrawUsage));
  geo.setAttribute('size', new T.BufferAttribute(size, 1).setUsage(T.DynamicDrawUsage));
  const mat = new T.ShaderMaterial({
    uniforms: { uScale: { value: 500 }, map: { value: tx.glow } },
    vertexShader: 'attribute float size; attribute vec4 rgba; varying vec4 vC; uniform float uScale;\nvoid main(){ vC = rgba; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(size * uScale / max(1.0, -mv.z), 256.0); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec4 vC; uniform sampler2D map;\nvoid main(){ float a = texture2D(map, gl_PointCoord).a; gl_FragColor = vec4(vC.rgb, vC.a * a); }',
    blending: T.AdditiveBlending, depthWrite: false, transparent: true,
  });
  const points = new T.Points(geo, mat); points.frustumCulled = false;
  const G = { points, n: 0, mat,
    add(x, y, z, c, a, s) { if (G.n >= max) return; const n = G.n++; pos[n * 3] = x; pos[n * 3 + 1] = y; pos[n * 3 + 2] = z; col[n * 4] = c.r; col[n * 4 + 1] = c.g; col[n * 4 + 2] = c.b; col[n * 4 + 3] = a; size[n] = s; },
    flush() { geo.attributes.position.needsUpdate = true; geo.attributes.rgba.needsUpdate = true; geo.attributes.size.needsUpdate = true; geo.setDrawRange(0, G.n); },
    scale(pxH, fovDeg) { mat.uniforms.uScale.value = pxH / (2 * Math.tan(fovDeg * Math.PI / 360)); },
  };
  return G;
};

// one WebGL renderer shared by the lobby, royale and hide-and-seek
let GL;
S.gl = () => {
  if (GL !== undefined) return GL;
  GL = null;
  if (!window.THREE) return GL;
  try {
    const canvas = document.getElementById('world');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: !S.lowPower || (window.devicePixelRatio || 1) < 2, powerPreference: 'high-performance' });
    if (!renderer.getContext()) return GL;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    GL = { renderer, canvas };
  } catch (e) { GL = null; }
  return GL;
};
S.view = { w: 1, h: 1, dpr: 1 };
const uiCv = () => document.getElementById('ui');
S.ui = null;
S.resize = () => {
  const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), dpr = Math.min(window.devicePixelRatio || 1, 2);
  S.view = { w, h, dpr, pr: Math.min(dpr, S.lowPower ? 1.5 : 2) };
  const cv = uiCv();
  if (cv) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); S.ui = cv.getContext('2d'); }
  const gl = S.gl();
  if (gl) { gl.renderer.setPixelRatio(S.view.pr); gl.renderer.setSize(w, h, false); }
  const app = S.current && S.apps[S.current]; if (app && app.onResize) app.onResize();
};
addEventListener('resize', () => S.resize());

// pause and results cards shared by the new modes
const $ = id => document.getElementById(id);
S.pauseCard = {
  show(h) { this.h = h; $('mPause').hidden = false; $('mpRestart').hidden = !h.onRestart; },
  hide() { $('mPause').hidden = true; },
  get open() { return !$('mPause').hidden; },
};
S.resultsCard = {
  show(r) {
    this.r = r; $('resEyebrow').textContent = r.eyebrow || ''; $('resPlace').textContent = r.place || '';
    $('resPlace').style.color = r.color || 'var(--text)'; $('resTitle').textContent = r.title || '';
    const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    $('resBody').innerHTML = (r.rows || []).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('');
    $('mResults').hidden = false;
  },
  hide() { $('mResults').hidden = true; },
  get open() { return !$('mResults').hidden; },
};
// boot once every script has run
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => S.boot());
else setTimeout(() => S.boot(), 0);
const bindMenus = () => {
  $('mpResume').addEventListener('click', () => S.pauseCard.h && S.pauseCard.h.onResume());
  $('mpRestart').addEventListener('click', () => S.pauseCard.h && S.pauseCard.h.onRestart && S.pauseCard.h.onRestart());
  $('mpLobby').addEventListener('click', () => { S.pauseCard.hide(); S.switchTo('lobby'); });
  $('mpSound').addEventListener('click', () => { S.unlockAudio(); S.setMuted(!S.muted); });
  $('resAgain').addEventListener('click', () => S.resultsCard.r && S.resultsCard.r.onAgain());
  $('resLobby').addEventListener('click', () => { S.resultsCard.hide(); S.switchTo('lobby'); });
  for (const b of document.querySelectorAll('.fs-btn')) {
    if (!(document.fullscreenEnabled || document.webkitFullscreenEnabled)) { b.hidden = true; continue; }
    b.addEventListener('click', () => {
      const el = document.documentElement;
      try {
        if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
        else { const r = (el.requestFullscreen || el.webkitRequestFullscreen).call(el); if (r && r.catch) r.catch(() => {}); }
      } catch (e) {}
    });
  }
  S.setMuted(S.muted);
};

// apps: lobby, royale, hide, duel. One is current at a time.
S.apps = S.apps || {};
S.apps.duel = { enter() { window.SHED_DUEL && window.SHED_DUEL.enter(); }, exit() { window.SHED_DUEL && window.SHED_DUEL.exit(); }, frame() {} };
S.current = null;
S.switchTo = (name, cfg) => {
  const prev = S.current;
  if (prev && S.apps[prev]) { try { S.apps[prev].exit(); } catch (e) { console.error(e); } }
  S.pauseCard.hide(); S.resultsCard.hide();
  if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
  S.current = name; S.keys.clear(); S.resetEdges();
  $('world-wrap').hidden = name === 'duel';
  $('lobby').hidden = name !== 'lobby';
  const c = S.ui; if (c) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, c.canvas.width, c.canvas.height); }
  S.apps[name].enter(cfg || {});
};

// main loop for everything except the duel, which keeps its own
let last = performance.now();
function loop(now) {
  S.rawDt = Math.min(0.25, (now - last) / 1000);
  const dt = Math.min(0.05, S.rawDt); last = now;
  if (S.current && S.current !== 'duel') {
    S.pollPads(S.profile && S.profile.p2Joined);
    const app = S.apps[S.current];
    try { app && app.frame(dt); } catch (e) { console.error(e); }
  }
  S.tapped.clear(); S.mouse.wheel = 0;
  requestAnimationFrame(loop);
}

// an online host keeps its match running while its tab is hidden, or everyone else would freeze.
// Hidden tabs pause animation frames, so a small worker supplies the ticks instead.
let bgWorker = null, bgTimer = null, bgLast = 0;
function bgTick() {
  if (!document.hidden) { bgLast = 0; return; }
  const app = S.current && S.apps[S.current]; if (!app || !app.bgFrame) return;
  const now = performance.now(), dt = bgLast ? Math.min(0.25, (now - bgLast) / 1000) : 0.033; bgLast = now;
  try { app.bgFrame(dt); } catch (e) { console.error(e); }
}
S.keepAlive = on => {
  if (on && !bgWorker && !bgTimer) {
    try { bgWorker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33)'], { type: 'text/javascript' }))); bgWorker.onmessage = bgTick; }
    catch (e) { bgWorker = null; bgTimer = setInterval(bgTick, 33); }
  } else if (!on) { if (bgWorker) bgWorker.terminate(); if (bgTimer) clearInterval(bgTimer); bgWorker = bgTimer = null; }
};

// the player profile: names, skins, party, chosen mode
S.profile = Object.assign({ p1: { name: 'SOL', skin: 'ember' }, p2: { name: 'NOX', skin: 'nightshade' }, p2Joined: false, mode: 'royale', teamSize: 1, bots: 1, hidePlayers: 6, seeker: 'random' }, S.store.get('profile', {}));
S.saveProfile = () => S.store.set('profile', S.profile);
S.setBinds(S.profile.binds);

S.boot = () => {
  bindMenus(); setTouchClass(); S.resize();
  S.switchTo('lobby');
  requestAnimationFrame(loop);
};
})();
