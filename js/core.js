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
  rage(g = 1) { noise(0.8, { type: 'bandpass', freq: 180, to: 1600, q: 1.1, vol: 0.4, gain: g }); tone(98, 0.8, { type: 'sawtooth', vol: 0.14, to: 49, gain: g }); tone(196, 0.55, { type: 'square', vol: 0.06, to: 740, delay: 0.05, gain: g }); [392, 523, 784].forEach((f, i) => tone(f, 0.2, { type: 'sawtooth', vol: 0.05, delay: 0.28 + i * 0.07, gain: g })); },
  streak(n = 1) { const b = 392 * Math.pow(1.12, Math.min(n, 6)); [1, 1.26, 1.5, 2].forEach((k, i) => tone(b * k, 0.17, { type: 'square', vol: 0.05, delay: i * 0.06 })); noise(0.25, { type: 'highpass', freq: 2000, vol: 0.12 }); tone(80, 0.3, { vol: 0.22, to: 40 }); },
  hitmark() { if (once('hm', 45)) tone(1600, 0.035, { type: 'square', vol: 0.028, to: 1150 }); },
  bounce(g = 1) { tone(170, 0.38, { type: 'sine', vol: 0.2, to: 760, gain: g }); tone(340, 0.28, { type: 'triangle', vol: 0.06, to: 1200, gain: g }); },
  meteor(g = 1) { noise(1.0, { freq: 1700, to: 55, vol: 0.42, gain: g }); tone(66, 0.8, { vol: 0.32, to: 26, gain: g }); },
  tick(hi = 0, g = 1) { tone(hi ? 1320 : 880, 0.05, { type: 'square', vol: 0.06, gain: g }); },
  bomb(g = 1) { noise(1.3, { freq: 2600, to: 45, vol: 0.55, gain: g }); tone(52, 1.1, { vol: 0.42, to: 18, gain: g }); tone(320, 0.5, { type: 'sawtooth', vol: 0.09, to: 30, gain: g }); },
  crown(g = 1) { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.07, delay: i * 0.06, gain: g })); },
  fanfare() {
    noise(0.35, { type: 'highpass', freq: 1800, vol: 0.22 }); tone(110, 0.3, { vol: 0.22, to: 50 });
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: 'square', vol: 0.045, delay: 0.12 + i * 0.09 }));
    [523, 659, 784, 1047].forEach(f => { tone(f, 1.4, { type: 'triangle', vol: 0.07, delay: 0.5 }); tone(f * 2, 1.2, { type: 'sine', vol: 0.025, delay: 0.5 }); });
    for (let i = 0; i < 10; i++) tone(1800 + Math.random() * 2200, 0.09, { type: 'sine', vol: 0.03, delay: 0.55 + i * 0.07 });
  },
  confetti() { noise(0.3, { type: 'highpass', freq: 2200, vol: 0.18 }); noise(0.3, { type: 'highpass', freq: 2600, vol: 0.14, delay: 0.05 }); },
  defeat() { [392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', vol: 0.08, delay: i * 0.16 })); },
  heartbeat(k) { tone(60, 0.12, { vol: 0.2 * k }); tone(55, 0.12, { vol: 0.16 * k, delay: 0.16 }); },
  pulse() { tone(200, 0.8, { type: 'sine', vol: 0.12, to: 900 }); noise(0.6, { type: 'bandpass', freq: 400, to: 4000, vol: 0.1 }); },
  horizon(g = 1) { if (once('horizon', 60)) { tone(1400, 0.12, { type: 'sawtooth', vol: 0.05, to: 500, gain: g }); tone(110, 0.1, { type: 'square', vol: 0.05, to: 70, gain: g }); } },
  nova() { noise(2.4, { freq: 2600, to: 40, vol: 0.5 }); tone(55, 2.2, { vol: 0.4, to: 18 }); tone(880, 1.6, { type: 'sawtooth', vol: 0.06, to: 60 }); [523, 784, 1047, 1568].forEach((f, i) => tone(f, 0.5, { type: 'triangle', vol: 0.05, delay: 0.9 + i * 0.1 })); },
  chest(big = 0, g = 1) { noise(0.18, { freq: 900, to: 200, vol: 0.2, gain: g }); tone(150, 0.14, { type: 'square', vol: 0.05, to: 80, gain: g }); (big ? [523, 659, 784, 1047, 1319] : [523, 659, 784]).forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.06 * g, delay: 0.08 + i * 0.06 })); },
  power() { [440, 660, 880, 1320].forEach((f, i) => tone(f, 0.12, { type: 'sine', vol: 0.07, delay: i * 0.045 })); tone(220, 0.4, { type: 'sawtooth', vol: 0.03, to: 880 }); },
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
  { id: 'map', name: 'Open map' }, { id: 'view', name: 'First person view' }, { id: 'rage', name: 'Rage mode' },
];
S.BIND_DEFAULT = [
  { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], fire: ['KeyF'], dash: ['KeyG', 'ShiftLeft'], swap: ['KeyR'], prev: ['KeyQ'], next: ['KeyE'], slot1: ['Digit1'], slot2: ['Digit2'], slot3: ['Digit3'], map: ['Tab'], view: ['KeyV'], rage: ['Space', 'KeyC'] },
  { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], fire: ['Period', 'Numpad1'], dash: ['Slash', 'Numpad2'], swap: ['Comma', 'Numpad3'], prev: ['Semicolon', 'Numpad4'], next: ['Quote', 'Numpad6'], slot1: [], slot2: [], slot3: [], map: ['Enter', 'NumpadEnter'], rage: ['ShiftRight', 'Numpad0'], view: ['Backslash', 'Numpad5'] },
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
  let prev = held(b.prev), next = held(b.next), map = held(b.map), view = held(b.view || []), rage = held(b.rage || []), s1 = held(b.slot1), s2 = held(b.slot2), s3 = held(b.slot3), zin = false, zout = false;
  if (i === 0) { zin = held(['Equal', 'NumpadAdd']); zout = held(['Minus', 'NumpadSubtract']); }
  let ax = 0, ay = 0;
  const pad = S.pads[i];
  if (pad) {
    mx += dz(pad.axes[0] || 0); my += dz(pad.axes[1] || 0);
    ax = dz(pad.axes[2] || 0); ay = dz(pad.axes[3] || 0);
    const bt = n => !!(pad.buttons[n] && pad.buttons[n].pressed);
    fire = fire || bt(7) || bt(5) || bt(0); dash = dash || bt(4) || bt(1); swap = swap || bt(3);
    // d-pad left and right switch guns, Back/Select opens the map, d-pad up and down zoom it
    prev = prev || bt(14); next = next || bt(15) || bt(2); map = map || bt(8); zin = zin || bt(12); zout = zout || bt(13); view = view || bt(11); rage = rage || bt(6) || bt(10);
  }
  return { mx, my, ax, ay, fire, dash, swap, prev, next, map, view, rage, s1, s2, s3, zin, zout, pad: !!pad };
};
const EDGE = ['dash', 'swap', 'prev', 'next', 'map', 'view', 'rage', 's1', 's2', 's3', 'zin', 'zout'];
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
// starter skins are owned by everyone; the rest come from the shop (Goo) or from The Molt (pass: 'free' or 'plus')
// look: base and accent colours, a painted pattern, optional glow (emissive), accessories (acc, one or a list),
// an aura of particles, eye colour (iris), animated surface (anim: pulse | flow | spin), gloss (clearcoat) and rim light
S.SKINS = [
  // common
  { id: 'ember', name: 'Ember', rarity: 0, base: '#ffb13b', accent: '#ffe0a1', pattern: 'belly', starter: true },
  { id: 'nightshade', name: 'Nightshade', rarity: 0, base: '#9d7dff', accent: '#d6caff', pattern: 'belly', starter: true },
  { id: 'mint', name: 'Mint Drop', rarity: 0, base: '#4fd8a5', accent: '#d2fbe9', pattern: 'spots', acc: 'sprout', starter: true },
  { id: 'lemon', name: 'Lemon Drop', rarity: 0, base: '#ffe14d', accent: '#fffbe0', pattern: 'dots', acc: 'leaf' },
  { id: 'seafoam', name: 'Seafoam', rarity: 0, base: '#36bfd6', accent: '#e6fcff', pattern: 'waves', acc: 'fin' },
  { id: 'peach', name: 'Peach Fuzz', rarity: 0, base: '#ff9f8a', accent: '#ffe2d6', pattern: 'fuzz', acc: 'bow' },
  // rare
  { id: 'bubblegum', name: 'Bubblegum', rarity: 1, base: '#ff7eb6', accent: '#ffe3f0', pattern: 'stripes', acc: 'ears', gloss: 1 },
  { id: 'glacier', name: 'Glacier', rarity: 1, base: '#7cc8ff', accent: '#f2fbff', pattern: 'gradient', acc: 'spikes', rough: 0.18, gloss: 1 },
  { id: 'hornet', name: 'Hornet', rarity: 1, base: '#ffd23f', accent: '#2a2112', pattern: 'stripes', acc: 'antenna', eyes: 'angry' },
  { id: 'tiger', name: 'Tiger Jelly', rarity: 1, base: '#ff8a1f', accent: '#1b120c', pattern: 'tiger', acc: 'catears', eyes: 'angry', iris: '#7dff6a' },
  { id: 'camo', name: 'Jungle Camo', rarity: 1, base: '#5d7a3a', accent: '#2f4220', pattern: 'camo', acc: 'shades', rough: 0.6, gloss: 0 },
  { id: 'checker', name: 'Checkmate', rarity: 1, base: '#f4f1ea', accent: '#1d1a24', pattern: 'checker', acc: 'mohawk', rim: '#ff4f8a' },
  { id: 'cherry', name: 'Cherry Pop', rarity: 1, base: '#e8264a', accent: '#ffd9e0', pattern: 'dots', acc: 'stem', gloss: 1, rough: 0.15 },
  { id: 'koi', name: 'Koi', rarity: 1, base: '#f7f2ea', accent: '#ff6a2a', pattern: 'koi', acc: 'fin', gloss: 1 },
  // epic
  { id: 'magma', name: 'Magma', rarity: 2, base: '#3b100b', accent: '#ff6a1f', pattern: 'cracks', glow: '#ff6a1f', acc: 'horns', eyes: 'angry', anim: 'pulse', aura: 'embers', iris: '#ffb347' },
  { id: 'robo', name: 'Robo Unit', rarity: 2, base: '#9aa3b5', accent: '#4b5366', pattern: 'metal', acc: 'visor', metal: 0.7, rough: 0.32, rim: '#50e6ff' },
  { id: 'toxic', name: 'Toxic', rarity: 2, base: '#22330d', accent: '#a6ff2e', pattern: 'swirl', glow: '#a6ff2e', acc: 'antenna', anim: 'spin', aura: 'bubbles', iris: '#a6ff2e' },
  { id: 'gent', name: 'Sir Blobbington', rarity: 2, base: '#263a6b', accent: '#e8e1cf', pattern: 'belly', acc: ['tophat', 'monocle'], eyes: 'sleepy' },
  { id: 'circuit', name: 'Circuit', rarity: 2, base: '#101826', accent: '#36f1ff', pattern: 'circuit', glow: '#36f1ff', acc: 'headphones', iris: '#36f1ff', anim: 'pulse', metal: 0.4 },
  { id: 'dragon', name: 'Dragonhide', rarity: 2, base: '#1f6b3a', accent: '#9bff6a', pattern: 'scales', acc: ['horns', 'mohawk'], eyes: 'angry', iris: '#ffcc33', aura: 'embers' },
  { id: 'frost', name: 'Frostbite', rarity: 2, base: '#bfe9ff', accent: '#ffffff', pattern: 'facets', acc: 'spikes', aura: 'snow', rough: 0.1, gloss: 1, rim: '#8fd8ff', iris: '#3fa8ff' },
  { id: 'pixel', name: 'Pixel Pop', rarity: 2, base: '#2a2350', accent: '#ff5fd2', pattern: 'pixels', glow: '#ffffff', acc: 'shades', anim: 'pulse' },
  { id: 'archmage', name: 'Archmage', rarity: 2, base: '#2b1f6b', accent: '#ffd76a', pattern: 'moons', glow: '#ffd76a', acc: 'wizard', aura: 'sparkle', iris: '#ffd76a' },
  { id: 'party', name: 'Party Animal', rarity: 2, base: '#ff5fa2', accent: '#ffe66d', pattern: 'confetti', acc: 'partyhat', aura: 'confetti', gloss: 1 },
  // legendary
  { id: 'cosmos', name: 'Cosmos', rarity: 3, base: '#0b0820', accent: '#7a5cff', pattern: 'stars', glow: '#ffffff', acc: 'orbit', anim: 'spin', aura: 'stars' },
  { id: 'monarch', name: 'Jelly Monarch', rarity: 3, base: '#ffc93a', accent: '#fff1b8', pattern: 'metal', acc: 'crown', metal: 0.75, rough: 0.25, aura: 'sparkle', iris: '#ff4f8a' },
  { id: 'phantom', name: 'Phantom', rarity: 3, base: '#eef0ff', accent: '#b9c2ff', pattern: 'solid', acc: 'halo', opacity: 0.62, eyes: 'sleepy', aura: 'wisps', rim: '#b9c2ff', rimK: 0.8 },
  { id: 'supernova', name: 'Supernova', rarity: 3, base: '#ff5a1f', accent: '#ffe08a', pattern: 'plasma', glow: '#ffb347', anim: 'flow', acc: 'flame', aura: 'embers', iris: '#fff2b0' },
  { id: 'abyss', name: 'Abyss', rarity: 3, base: '#06040f', accent: '#ff3fa4', pattern: 'vortex', glow: '#ff3fa4', anim: 'spin', acc: 'saturn', aura: 'stars', iris: '#ff3fa4', rimK: 0.7 },
  { id: 'prism', name: 'Prism', rarity: 3, base: '#f2f2ff', accent: '#ffffff', pattern: 'rainbow', glow: '#ffffff', anim: 'flow', acc: 'unicorn', aura: 'sparkle', gloss: 1, rough: 0.08 },
  { id: 'seraph', name: 'Seraph', rarity: 3, base: '#fff6e0', accent: '#ffd56b', pattern: 'feathers', acc: ['wings', 'halo'], aura: 'sparkle', iris: '#4fb8ff', rim: '#ffd56b', rimK: 0.6 },
  // The Molt, season 1: only from the reward track
  { id: 'static', name: 'Static', rarity: 1, base: '#ffe14d', accent: '#3a2cff', pattern: 'bolts', glow: '#7a6bff', glowK: 0.7, acc: 'antenna', anim: 'pulse', pass: 'free' },
  { id: 'nebpup', name: 'Nebula Pup', rarity: 2, base: '#3b1f7a', accent: '#ff8ad8', pattern: 'nebula', glow: '#ffffff', acc: 'catears', aura: 'stars', anim: 'spin', pass: 'free' },
  { id: 'comet', name: 'Comet Rider', rarity: 3, base: '#1b2a5a', accent: '#bfe8ff', pattern: 'streaks', glow: '#9fe0ff', anim: 'flow', acc: 'shades', aura: 'sparkle', pass: 'free' },
  { id: 'hatchling', name: 'Horizon Hatchling', rarity: 1, base: '#ffcf8a', accent: '#ff7a3d', pattern: 'fuzz', acc: ['eggshell', 'sprout'], pass: 'plus' },
  { id: 'gravity', name: 'Gravity Well', rarity: 2, base: '#0e0a1f', accent: '#7a5cff', pattern: 'rings', glow: '#9d7dff', anim: 'spin', acc: 'orbit', aura: 'stars', iris: '#9d7dff', pass: 'plus' },
  { id: 'molten', name: 'Molten Monarch', rarity: 3, base: '#2a0d05', accent: '#ffb02e', pattern: 'cracks', glow: '#ff8a1f', anim: 'pulse', acc: ['crown', 'flame'], aura: 'embers', iris: '#ffd24d', metal: 0.3, pass: 'plus' },
  { id: 'voidknight', name: 'Void Knight', rarity: 3, base: '#2a2c38', accent: '#b44cff', pattern: 'metal', glow: '#b44cff', metal: 0.85, rough: 0.26, acc: ['visor', 'mohawk'], aura: 'wisps', rim: '#b44cff', pass: 'plus' },
  // Mythic: the shop's top shelf, each with something alive on it
  { id: 'phoenix', name: 'Phoenix', rarity: 4, base: '#ff4a1c', accent: '#ffd24d', pattern: 'feathers', glow: '#ff8a1f', anim: 'pulse', acc: ['firewings', 'flame'], aura: 'embers', iris: '#fff2b0', rim: '#ffb347', rimK: 0.85 },
  { id: 'leviathan', name: 'Leviathan', rarity: 4, base: '#0b2a4a', accent: '#3fe0d0', pattern: 'scales', glow: '#3fe0d0', glowK: 0.6, anim: 'flow', acc: ['tentacles', 'fin'], aura: 'bubbles', iris: '#ffe066', rim: '#3fe0d0', rimK: 0.75, gloss: 1 },
  { id: 'aurora', name: 'Aurora', rarity: 4, base: '#0a1630', accent: '#7dffb2', pattern: 'waves', glow: '#7dffb2', glowK: 0.7, anim: 'flow', acc: 'aurora', aura: 'snow', iris: '#c9a6ff', rim: '#7dffb2', rimK: 0.8, rimCycle: 0.06 },
  { id: 'glitch', name: 'Glitch', rarity: 4, base: '#101018', accent: '#ff2bd6', pattern: 'pixels', glow: '#00f0ff', glowK: 0.8, anim: 'pulse', acc: ['glitch', 'visor'], aura: 'sparkle', iris: '#00f0ff', rim: '#ff2bd6', rimK: 0.9, rimCycle: 0.35 },
  { id: 'starforged', name: 'Starforged', rarity: 4, base: '#1a1040', accent: '#9fe8ff', pattern: 'facets', glow: '#9fe8ff', glowK: 0.6, metal: 0.6, rough: 0.2, acc: ['shards', 'crown'], aura: 'stars', iris: '#9fe8ff', rim: '#c9a6ff', rimK: 0.8 },
  { id: 'singular', name: 'The Singularity', rarity: 4, base: '#000000', accent: '#ffb347', pattern: 'accretion', glow: '#ffb347', anim: 'spin', acc: 'disk', aura: 'stars', iris: '#ffb347', rim: '#ff7a3d', rimK: 0.9, pass: 'plus' },
];
S.skin = id => S.SKINS.find(s => s.id === id) || S.SKINS[0];

// the skin's surface as a wrap-around texture (top of the canvas is the top of the blob).
// Drawn in a 256 x 128 space; patterns tile left to right so animated skins can scroll around the body
function paintSkin(skin, g, w, h, emissive) {
  const r = S.rng(S.hash(skin.id));
  const A = skin.accent, B = skin.base, E = emissive;
  if (E) { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); } else {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, S.shade(B, 0.14)); gr.addColorStop(1, S.shade(B, -0.16));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }
  const wrap = (fn) => { for (const dx of [-w, 0, w]) fn(dx); };
  const blot = (x, y, rx, ry, col, a = 1) => { g.fillStyle = col; g.globalAlpha = a; wrap(dx => { g.beginPath(); g.ellipse(x + dx, y, rx, ry, 0, 0, 6.283); g.fill(); }); g.globalAlpha = 1; };
  const soft = (x, y, rr, col, a) => wrap(dx => { const gr = g.createRadialGradient(x + dx, y, 0, x + dx, y, rr); gr.addColorStop(0, S.rgba(col, a)); gr.addColorStop(1, S.rgba(col, 0)); g.fillStyle = gr; g.fillRect(x + dx - rr, y - rr, rr * 2, rr * 2); });
  const starDots = (n, col = '#fff') => { g.fillStyle = col; for (let i = 0; i < n; i++) { g.globalAlpha = r.range(0.35, 1); g.beginPath(); g.arc(r.range(0, w), r.range(0, h), r.range(0.4, 1.4), 0, 6.283); g.fill(); } g.globalAlpha = 1; };
  switch (skin.pattern) {
    case 'belly': if (!E) { g.fillStyle = A; g.globalAlpha = 0.85; g.beginPath(); g.ellipse(w * 0.25, h * 0.78, w * 0.2, h * 0.3, 0, 0, 6.283); g.fill(); g.globalAlpha = 1; } break;
    case 'stripes': if (!E) { g.fillStyle = A; for (let y = 8; y < h; y += 22) g.fillRect(0, y, w, 10); } break;
    case 'spots': if (!E) { for (let i = 0; i < 26; i++) blot(r.range(0, w), r.range(10, h - 10), r.range(5, 13), 0, A); } break;
    case 'gradient': if (!E) { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, A); gr.addColorStop(0.55, B); gr.addColorStop(1, S.shade(B, -0.25)); g.fillStyle = gr; g.fillRect(0, 0, w, h); } break;
    case 'swirl': { g.strokeStyle = E ? '#fff' : A; g.lineWidth = 9; for (let x = -h; x < w + h; x += 32) { g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 30, h * 0.3, x - 10, h * 0.7, x + 40, h); g.stroke(); } } break;
    case 'cracks': { g.strokeStyle = E ? '#fff' : A; g.lineCap = 'round';
      for (let i = 0; i < 22; i++) { let x = r.range(0, w), y = r.range(0, h); g.lineWidth = r.range(1.5, 3.5); const pts = [[x, y]];
        for (let k = 0; k < 6; k++) { x += r.range(-22, 22); y += r.range(-16, 16); pts.push([x, y]); }
        wrap(dx => { g.beginPath(); pts.forEach(([px, py], k) => k ? g.lineTo(px + dx, py) : g.moveTo(px + dx, py)); g.stroke(); }); } } break;
    case 'stars': {
      if (!E) for (let i = 0; i < 7; i++) soft(r.range(0, w), r.range(0, h), 40, A, 0.55);
      starDots(170); } break;
    case 'metal': if (!E) { for (let i = 0; i < 260; i++) { g.strokeStyle = r.next() < 0.5 ? S.rgba('#ffffff', r.range(0.03, 0.12)) : S.rgba('#000000', r.range(0.03, 0.12)); g.lineWidth = 1; const y = r.range(0, h); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + r.range(-2, 2)); g.stroke(); }
      g.fillStyle = A; g.globalAlpha = 0.45; g.fillRect(0, h * 0.62, w, 6); g.globalAlpha = 1; }
      else if (skin.glow) { g.fillStyle = '#fff'; g.fillRect(0, h * 0.62, w, 4); for (let x = 8; x < w; x += 32) g.fillRect(x, h * 0.62 - 10, 2, 24); } break;
    case 'dots': if (!E) { g.fillStyle = A; for (let row = 0, y = 10; y < h; y += 20, row++) for (let x = (row % 2) * 16; x < w + 16; x += 32) { g.beginPath(); g.arc(x, y, 5.5, 0, 6.283); g.fill(); } } break;
    case 'waves': if (!E) { g.lineCap = 'round';
      for (let k = 0; k < 6; k++) { g.strokeStyle = S.rgba(A, 0.35 + (k % 2) * 0.35); g.lineWidth = 4 + (k % 3); g.beginPath();
        for (let x = 0; x <= w; x += 4) { const y = 14 + k * 20 + Math.sin(x / w * 6.283 * 3 + k * 1.3) * 6; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); } } break;
    case 'fuzz': if (!E) { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, S.rgba(A, 0.75)); gr.addColorStop(0.5, S.rgba(A, 0)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 700; i++) { g.fillStyle = S.rgba(r.next() < 0.5 ? A : S.shade(B, -0.2), r.range(0.15, 0.45)); g.fillRect(r.range(0, w), r.range(0, h), 1.2, 1.2); } } break;
    case 'tiger': if (!E) { g.fillStyle = A;
      for (let i = 0; i < 14; i++) { const x0 = i * w / 14 + r.range(-4, 4), len = r.range(0.45, 0.8) * h, wd = r.range(4, 7);
        wrap(dx => { g.beginPath(); g.moveTo(x0 + dx - wd, 0); for (let y = 0; y <= len; y += 8) g.lineTo(x0 + dx - wd * (1 - y / len) + Math.sin(y * 0.12 + i) * 5, y);
          for (let y = len; y >= 0; y -= 8) g.lineTo(x0 + dx + wd * (1 - y / len) + Math.sin(y * 0.12 + i) * 5, y); g.closePath(); g.fill(); }); }
      const gr = g.createLinearGradient(0, h * 0.6, 0, h); gr.addColorStop(0, S.rgba('#fff4e0', 0)); gr.addColorStop(1, S.rgba('#fff4e0', 0.85)); g.fillStyle = gr; g.fillRect(0, h * 0.6, w, h * 0.4); } break;
    case 'camo': if (!E) { const cols = [S.shade(B, 0.18), A, S.shade(A, -0.3), '#7a6a3a'];
      for (let i = 0; i < 60; i++) { const c = cols[i % 4], x = r.range(0, w), y = r.range(0, h); for (let k = 0; k < 3; k++) blot(x + r.range(-9, 9), y + r.range(-5, 5), r.range(6, 14), r.range(4, 8), c); } } break;
    case 'checker': if (!E) { g.fillStyle = A; for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) if ((x + y) % 2) g.fillRect(x * 16, y * 16, 16, 16); } break;
    case 'koi': if (!E) {
      for (let i = 0; i < 7; i++) { const x = r.range(0, w), y = r.range(16, h - 16), col = i % 3 === 2 ? '#1d1a24' : A, s = i % 3 === 2 ? 0.45 : 1; for (let k = 0; k < 4; k++) blot(x + r.range(-12, 12) * s, y + r.range(-8, 8) * s, r.range(10, 18) * s, r.range(7, 12) * s, col); }
      g.strokeStyle = 'rgba(0,0,0,0.07)'; g.lineWidth = 1; for (let row = 0, y = 0; y < h + 10; y += 8, row++) for (let x = (row % 2) * 6; x < w + 12; x += 12) { g.beginPath(); g.arc(x, y, 6, 0, Math.PI); g.stroke(); } } break;
    case 'circuit': { g.strokeStyle = E ? '#fff' : A; g.fillStyle = E ? '#fff' : A; g.lineWidth = 1.6; g.lineCap = 'square';
      if (!E) { g.globalAlpha = 0.08; g.lineWidth = 1; for (let x = 0; x < w; x += 8) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } g.globalAlpha = 1; g.lineWidth = 1.6; }
      for (let i = 0; i < 34; i++) { let x = Math.round(r.range(0, w) / 8) * 8, y = Math.round(r.range(0, h) / 8) * 8; const pts = [[x, y]];
        for (let k = 0; k < 5; k++) { if (r.next() < 0.5) x += (r.next() < 0.5 ? -1 : 1) * 8 * r.int(1, 4); else y += (r.next() < 0.5 ? -1 : 1) * 8 * r.int(1, 3); pts.push([x, y]); }
        wrap(dx => { g.beginPath(); pts.forEach(([px, py], k) => k ? g.lineTo(px + dx, py) : g.moveTo(px + dx, py)); g.stroke();
          g.beginPath(); g.arc(pts[0][0] + dx, pts[0][1], 2.6, 0, 6.283); g.fill(); g.beginPath(); g.arc(x + dx, y, 2.6, 0, 6.283); g.fill(); }); } } break;
    case 'scales': if (!E) { for (let row = 0, y = -4; y < h + 12; y += 10, row++) for (let x = (row % 2) * 8; x < w + 16; x += 16) {
        g.fillStyle = S.shade(B, -0.05 + (row % 3) * 0.06); g.beginPath(); g.arc(x, y, 8.5, 0, Math.PI); g.fill();
        g.strokeStyle = S.rgba(A, 0.55); g.lineWidth = 1.3; g.beginPath(); g.arc(x, y, 8.5, 0.15, Math.PI - 0.15); g.stroke(); }
      const gr = g.createLinearGradient(0, h * 0.55, 0, h); gr.addColorStop(0, S.rgba(A, 0)); gr.addColorStop(1, S.rgba(A, 0.6)); g.fillStyle = gr; g.fillRect(0, h * 0.55, w, h * 0.45); } break;
    case 'facets': if (!E) { const N = 12, M = 6, cw = w / N, ch = h / M, pt = [];
      for (let j = 0; j <= M; j++) { pt.push([]); for (let i = 0; i <= N; i++) pt[j].push([i * cw + (i % N ? r.range(-6, 6) : 0), j * ch + (j % M ? r.range(-5, 5) : 0)]); }
      for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = pt[j][i], b = pt[j][i + 1], c = pt[j + 1][i], d = pt[j + 1][i + 1];
        for (const tri of [[a, b, d], [a, d, c]]) { g.fillStyle = S.shade(r.next() < 0.3 ? A : B, r.range(-0.12, 0.18) - j * 0.03); g.beginPath(); g.moveTo(tri[0][0], tri[0][1]); g.lineTo(tri[1][0], tri[1][1]); g.lineTo(tri[2][0], tri[2][1]); g.closePath(); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 0.6; g.stroke(); } } } break;
    case 'pixels': { const pal = [A, '#5ff0ff', '#ffe66d', '#7dff6a'];
      for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) { const v = r.next(); if (v < 0.42) { g.fillStyle = E ? (v < 0.12 ? '#fff' : '#000') : pal[Math.floor(v * 10) % 4]; g.fillRect(x * 16 + 1, y * 16 + 1, 14, 14); } } } break;
    case 'moons': { if (!E) for (let i = 0; i < 5; i++) soft(r.range(0, w), r.range(0, h), 34, '#7a5cff', 0.35);
      g.fillStyle = E ? '#fff' : A;
      for (let i = 0; i < 9; i++) { const x = r.range(0, w), y = r.range(10, h - 10), rr = r.range(5, 9); wrap(dx => { g.beginPath(); g.arc(x + dx, y, rr, 0.6, 5.7); g.arc(x + dx + rr * 0.45, y - rr * 0.1, rr * 0.8, 5.5, 0.8, true); g.closePath(); g.fill(); }); }
      for (let i = 0; i < 22; i++) { const x = r.range(0, w), y = r.range(0, h), s = r.range(1.5, 3.5); wrap(dx => { g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, l = k % 2 ? s * 0.35 : s; g.lineTo(x + dx + Math.cos(a) * l, y + Math.sin(a) * l); } g.closePath(); g.fill(); }); } } break;
    case 'confetti': if (!E) { const pal = [A, '#5ff0ff', '#7dff6a', '#ffffff', '#9d7dff'];
      for (let i = 0; i < 140; i++) { const x = r.range(0, w), y = r.range(0, h), a = r.range(0, 3.1), c = r.pick(pal); wrap(dx => { g.save(); g.translate(x + dx, y); g.rotate(a); g.fillStyle = c; g.fillRect(-3.5, -1.5, 7, 3); g.restore(); }); } } break;
    case 'plasma': {
      if (!E) { for (let i = 0; i < 14; i++) soft(r.range(0, w), r.range(0, h), r.range(20, 46), i % 2 ? A : '#ff2e1f', 0.7); }
      g.strokeStyle = E ? '#fff' : S.rgba('#fff6c8', 0.8); g.lineCap = 'round';
      for (let i = 0; i < 16; i++) { let x = r.range(0, w), y = r.range(0, h); g.lineWidth = r.range(1.5, 4); const pts = [[x, y]]; for (let k = 0; k < 5; k++) { x += r.range(-18, 18); y += r.range(-12, 12); pts.push([x, y]); }
        wrap(dx => { g.beginPath(); pts.forEach(([px, py], k) => k ? g.lineTo(px + dx, py) : g.moveTo(px + dx, py)); g.stroke(); }); }
      if (E) for (let i = 0; i < 8; i++) soft(r.range(0, w), r.range(0, h), 30, '#ffffff', 0.5); } break;
    case 'vortex': { for (let k = 0; k < 5; k++) { const x0 = k * w / 5;
        wrap(dx => { const gr = g.createLinearGradient(x0 + dx, 0, x0 + dx + 70, h); gr.addColorStop(0, S.rgba(E ? '#fff' : A, 0)); gr.addColorStop(0.5, S.rgba(E ? '#fff' : A, E ? 0.9 : 0.75)); gr.addColorStop(1, S.rgba(E ? '#fff' : A, 0));
          g.fillStyle = gr; g.beginPath(); g.moveTo(x0 + dx, 0); g.bezierCurveTo(x0 + dx + 40, h * 0.3, x0 + dx + 10, h * 0.6, x0 + dx + 60, h); g.lineTo(x0 + dx + 74, h); g.bezierCurveTo(x0 + dx + 26, h * 0.6, x0 + dx + 56, h * 0.3, x0 + dx + 18, 0); g.closePath(); g.fill(); }); }
      if (!E) starDots(60); } break;
    case 'rainbow': { const gr = g.createLinearGradient(0, 0, w, 0); for (let k = 0; k <= 6; k++) gr.addColorStop(k / 6, `hsl(${k * 60},95%,${E ? 55 : 72}%)`);
      g.fillStyle = gr; g.globalAlpha = E ? 0.55 : 0.85; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
      if (!E) { const hl = g.createLinearGradient(0, 0, 0, h); hl.addColorStop(0, 'rgba(255,255,255,0.7)'); hl.addColorStop(0.35, 'rgba(255,255,255,0)'); hl.addColorStop(0.8, 'rgba(255,255,255,0.25)'); hl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = hl; g.fillRect(0, 0, w, h); } } break;
    case 'feathers': if (!E) { for (let row = 0, y = -6; y < h + 14; y += 13, row++) for (let x = (row % 2) * 10; x < w + 20; x += 20) {
        g.fillStyle = S.shade(row % 2 ? B : A, -0.04 - row * 0.012); g.beginPath(); g.ellipse(x, y, 9.5, 14, 0, 0, Math.PI); g.fill();
        g.strokeStyle = S.rgba(A, 0.7); g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 13); g.stroke(); } } break;
    case 'bolts': { g.strokeStyle = E ? '#fff' : A; g.lineJoin = 'miter'; g.lineWidth = E ? 2.5 : 5;
      for (let i = 0; i < 14; i++) { let x = i * w / 9 + r.range(-6, 6), y = 0; const pts = [[x, y]]; while (y < h) { x += r.range(-14, 14); y += r.range(10, 22); pts.push([x, y]); }
        wrap(dx => { g.beginPath(); pts.forEach(([px, py], k) => k ? g.lineTo(px + dx, py) : g.moveTo(px + dx, py)); g.stroke(); }); } } break;
    case 'nebula': { if (!E) { const cols = [A, '#4fc3ff', '#9d7dff']; for (let i = 0; i < 12; i++) soft(r.range(0, w), r.range(0, h), r.range(26, 52), cols[i % 3], 0.5); }
      starDots(E ? 70 : 120); } break;
    case 'streaks': { if (!E) { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2f4a9a'); gr.addColorStop(1, B); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
      g.lineCap = 'round'; for (let i = 0; i < 26; i++) { const x = r.range(0, w), y = r.range(0, h), l = r.range(20, 60);
        wrap(dx => { const gr = g.createLinearGradient(x + dx, y, x + dx + l, y - l * 0.3); gr.addColorStop(0, S.rgba(E ? '#fff' : A, 0)); gr.addColorStop(1, S.rgba(E ? '#fff' : A, 0.95)); g.strokeStyle = gr; g.lineWidth = r.range(1.5, 3.5); g.beginPath(); g.moveTo(x + dx, y); g.lineTo(x + dx + l, y - l * 0.3); g.stroke(); }); } } break;
    case 'rings': { for (let k = 0; k < 7; k++) { const y = 10 + k * 17; g.fillStyle = E ? '#fff' : A; g.globalAlpha = E ? (k % 2 ? 0.9 : 0.4) : (k % 2 ? 0.8 : 0.3); g.fillRect(0, y, w, k % 2 ? 3 : 1.5); } g.globalAlpha = 1; if (!E) starDots(40); } break;
    case 'accretion': { const y0 = h * 0.52;
      const gr = g.createLinearGradient(0, y0 - 26, 0, y0 + 26); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, E ? '#ffffff' : A); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, y0 - 26, w, 52);
      g.strokeStyle = E ? '#fff' : '#fff1d0'; g.lineWidth = 1.2; for (let i = 0; i < 40; i++) { const x = r.range(0, w), y = y0 + r.range(-14, 14), l = r.range(12, 40); wrap(dx => { g.globalAlpha = r.range(0.3, 0.9); g.beginPath(); g.moveTo(x + dx, y); g.lineTo(x + dx + l, y + r.range(-2, 2)); g.stroke(); }); } g.globalAlpha = 1;
      if (!E) starDots(50); } break;
    default: break;
  }
}
const texCache = {};
S.skinTextures = skin => {
  if (texCache[skin.id]) return texCache[skin.id];
  const mk = em => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.scale(2, 2); paintSkin(skin, g, 256, 128, em);
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  };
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
    white: new THREE.MeshStandardMaterial({ color: 0xfbf7ff, roughness: 0.22 }), pupil: new THREE.MeshBasicMaterial({ color: 0x140e1f }), glint: new THREE.MeshBasicMaterial({ color: 0xffffff }) };
  return BG;
}
// vertex wobble, plus a rim light in the skin's colour that makes the jelly read as lit from inside
function wobble(mat, rim, rimK) {
  mat.userData.u = { uTime: { value: 0 }, uPhase: { value: Math.random() * 9 }, uRim: { value: new THREE.Color(rim) }, uRimK: { value: rimK } };
  mat.onBeforeCompile = sh => {
    const u = mat.userData.u; sh.uniforms.uTime = u.uTime; sh.uniforms.uPhase = u.uPhase; sh.uniforms.uRim = u.uRim; sh.uniforms.uRimK = u.uRimK;
    sh.vertexShader = 'uniform float uTime;\nuniform float uPhase;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nfloat az_ = atan(position.z, position.x);\nfloat w_ = 1.0 + 0.045*sin(uTime*3.2 + az_*3.0 + uPhase) + 0.028*sin(uTime*5.1 - az_*5.0 + position.y*3.0 + uPhase*2.0) + 0.02*sin(uTime*4.2 + position.y*6.0);\ntransformed *= w_;');
    sh.fragmentShader = 'uniform vec3 uRim;\nuniform float uRimK;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\nfloat rim_ = 1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);\ntotalEmissiveRadiance += uRim * uRimK * pow(rim_, 2.4);');
  };
  mat.customProgramCacheKey = () => 'shed-blob2';
}
let auroraTex = null, diskTex = null;
function accessory(skin) {
  const T = THREE, g = new T.Group(), list = Array.isArray(skin.acc) ? skin.acc : skin.acc ? [skin.acc] : [], ups = [];
  const M = (c, o = {}) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.4 }, o));
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, s = null, parent = g) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); if (s) m.scale.set(s[0], s[1], s[2]); parent.add(m); return m; };
  const sub = (x = 0, y = 0, z = 0) => { const q = new T.Group(); q.position.set(x, y, z); g.add(q); return q; };
  const glowMat = c => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false });
  for (const a of list) {
    if (a === 'crown') {
      const gold = M('#ffcf40', { metalness: 0.8, roughness: 0.25, emissive: '#5a3a00', emissiveIntensity: 0.4 });
      add(new T.CylinderGeometry(0.36, 0.4, 0.18, 24, 1, true), gold, 0, 0.98, 0);
      for (let k = 0; k < 5; k++) { const an = k / 5 * 6.283; add(new T.ConeGeometry(0.07, 0.22, 8), gold, Math.cos(an) * 0.37, 1.16, Math.sin(an) * 0.37); add(blobGeos().eye, M('#ff4f8a', { emissive: '#ff4f8a', emissiveIntensity: 0.6 }), Math.cos(an) * 0.39, 0.98, Math.sin(an) * 0.39, 0, 0, 0, [0.05, 0.05, 0.05]); }
    } else if (a === 'halo') {
      const h = add(new T.TorusGeometry(0.45, 0.05, 10, 40), new T.MeshBasicMaterial({ color: '#ffe27a' }), 0, 1.35, 0, Math.PI / 2);
      const hg = add(new T.TorusGeometry(0.45, 0.13, 8, 40), glowMat('#ffd56b'), 0, 1.35, 0, Math.PI / 2); hg.material.opacity = 0.25;
      ups.push(t => { h.position.y = hg.position.y = 1.35 + Math.sin(t * 2) * 0.05; h.rotation.z = t * 0.6; });
    } else if (a === 'tophat') {
      const blk = M('#16131d', { roughness: 0.6 });
      add(new T.CylinderGeometry(0.3, 0.32, 0.5, 24), blk, 0, 1.16, 0); add(new T.CylinderGeometry(0.52, 0.52, 0.04, 28), blk, 0, 0.92, 0);
      add(new T.CylinderGeometry(0.315, 0.325, 0.08, 24), M(skin.accent), 0, 0.98, 0);
    } else if (a === 'monocle') {
      add(new T.TorusGeometry(0.2, 0.025, 8, 24), M('#ffcf40', { metalness: 0.8, roughness: 0.25 }), 0.86, 0.6, 0.41, 0, Math.PI / 2 - 0.4, 0);
      add(new T.CylinderGeometry(0.008, 0.008, 0.6, 4), M('#ffcf40'), 0.8, 0.25, 0.5, 0.3, 0, 0);
    } else if (a === 'ears') {
      for (const s of [-1, 1]) add(new T.ConeGeometry(0.2, 0.36, 4), M(skin.base), -0.05, 0.86, s * 0.45, s * 0.35, 0, 0);
    } else if (a === 'catears') {
      for (const s of [-1, 1]) { const e = sub(-0.05, 0.84, s * 0.46); e.rotation.set(s * 0.42, 0, 0);
        add(new T.ConeGeometry(0.24, 0.42, 16), M(skin.base), 0, 0.12, 0, 0, 0, 0, [0.55, 1, 1], e); add(new T.ConeGeometry(0.15, 0.3, 16), M('#ff9ec4'), 0.07, 0.1, 0, 0, 0, 0, [0.3, 1, 1], e); }
    } else if (a === 'horns') {
      for (const s of [-1, 1]) add(new T.ConeGeometry(0.11, 0.5, 10), M('#efe6d2'), -0.05, 0.92, s * 0.42, s * 0.6, 0, -0.2);
    } else if (a === 'antenna') {
      const tip = new T.MeshBasicMaterial({ color: skin.glow || skin.accent });
      for (const s of [-1, 1]) { add(new T.CylinderGeometry(0.02, 0.02, 0.5, 6), M('#222'), 0, 1.08, s * 0.16, s * 0.35, 0, 0); const b = add(blobGeos().eye, tip, 0, 1.32, s * 0.25, 0, 0, 0, [0.08, 0.08, 0.08]); ups.push(t => { const k = 0.08 + 0.02 * Math.sin(t * 6 + s); b.scale.set(k, k, k); }); }
    } else if (a === 'sprout') {
      add(new T.CylinderGeometry(0.025, 0.03, 0.3, 6), M('#3c9a53'), 0, 1.06, 0);
      for (const s of [-1, 1]) add(blobGeos().eye, M('#6fe28a'), 0, 1.2, s * 0.13, s * 0.6, 0, 0, [0.06, 0.04, 0.16]);
    } else if (a === 'leaf' || a === 'stem') {
      add(new T.CylinderGeometry(0.02, 0.03, 0.34, 6), M(a === 'stem' ? '#5a3a1a' : '#3c9a53'), 0.05, 1.08, 0, 0, 0, -0.25);
      add(blobGeos().eye, M('#57d36b', { roughness: 0.5 }), -0.06, 1.2, 0.14, 0.5, 0, 0.5, [0.06, 0.05, 0.24]);
    } else if (a === 'bow') {
      const bm = M('#ff5f8f', { roughness: 0.35 }), b = sub(0.05, 0.9, 0.4); b.rotation.set(0.5, 0, 0);
      for (const s of [-1, 1]) add(new T.ConeGeometry(0.16, 0.3, 12), bm, 0, 0, s * 0.17, s * Math.PI / 2, 0, 0, [0.6, 1, 1], b);
      add(blobGeos().eye, bm, 0, 0, 0, 0, 0, 0, [0.07, 0.07, 0.07], b);
    } else if (a === 'spikes') {
      const ice = M('#e3f7ff', { roughness: 0.1, transparent: true, opacity: 0.85, emissive: '#5fb8ff', emissiveIntensity: 0.4 });
      for (let k = 0; k < 6; k++) { const an = -1 + k * 0.4; add(new T.ConeGeometry(0.1, 0.36, 6), ice, -Math.cos(an) * 0.35 - 0.1, 0.9, Math.sin(an) * 0.45, Math.sin(an) * 0.5, 0, Math.cos(an) * 0.4); }
    } else if (a === 'mohawk') {
      const mm = M(skin.accent, { emissive: skin.glow || '#000', emissiveIntensity: skin.glow ? 0.6 : 0 });
      for (let k = 0; k < 7; k++) { const x = 0.45 - k * 0.17, y = Math.sqrt(Math.max(0, 1 - x * x)) * 0.92; add(new T.ConeGeometry(0.08, 0.34 - Math.abs(k - 2) * 0.03, 8), mm, x, y + 0.14, 0, 0, 0, x * 0.9, [1, 1, 0.45]); }
    } else if (a === 'fin') {
      add(new T.ConeGeometry(0.34, 0.62, 3), M(skin.accent, { roughness: 0.3, transparent: true, opacity: 0.92 }), -0.25, 1.02, 0, 0, 0, 0.55, [1, 1, 0.16]);
    } else if (a === 'visor') {
      add(new T.CylinderGeometry(0.86, 0.86, 0.26, 32, 1, true, Math.PI / 2 - 0.95, 1.9), new T.MeshStandardMaterial({ color: skin.glow || '#50e6ff', emissive: skin.glow || '#1fb7d6', emissiveIntensity: 0.8, transparent: true, opacity: 0.78, side: T.DoubleSide, roughness: 0.1 }), 0, 0.58, 0);
    } else if (a === 'shades') {
      const lens = M('#0b0a10', { metalness: 0.9, roughness: 0.12, emissive: skin.glow || '#000', emissiveIntensity: skin.glow ? 0.15 : 0 }), fr = M('#111', { roughness: 0.4 });
      for (const s of [-1, 1]) { add(new T.BoxGeometry(0.05, 0.24, 0.34), lens, 0.88, 0.6, s * 0.38, 0, s * 0.35, 0); add(new T.BoxGeometry(0.6, 0.03, 0.03), fr, 0.55, 0.66, s * 0.66, 0, s * 0.5, 0); }
      add(new T.BoxGeometry(0.04, 0.04, 0.18), fr, 0.94, 0.66, 0);
    } else if (a === 'headphones') {
      const band = M('#1d1f2b', { roughness: 0.5, metalness: 0.4 }), cup = M(skin.accent, { emissive: skin.glow || skin.accent, emissiveIntensity: 0.6 });
      add(new T.TorusGeometry(1.0, 0.06, 8, 32, Math.PI), band, -0.05, 0.08, 0, 0, Math.PI / 2, 0);
      for (const s of [-1, 1]) { add(new T.CylinderGeometry(0.26, 0.26, 0.16, 20), band, -0.05, 0.1, s * 1.0, Math.PI / 2, 0, 0); add(new T.CylinderGeometry(0.17, 0.17, 0.02, 20), cup, -0.05, 0.1, s * 1.09, Math.PI / 2, 0, 0); }
    } else if (a === 'wizard') {
      const hat = M(skin.base === '#2b1f6b' ? '#3a2a8f' : skin.base, { roughness: 0.7 }), w = sub(-0.06, 0.86, 0); w.rotation.z = 0.18;
      add(new T.CylinderGeometry(0.78, 0.78, 0.05, 32), hat, 0, 0, 0, 0, 0, 0, null, w); add(new T.ConeGeometry(0.46, 1.15, 24), hat, -0.06, 0.6, 0, 0, 0, 0.15, null, w);
      add(new T.CylinderGeometry(0.44, 0.47, 0.1, 24), M(skin.accent, { emissive: skin.accent, emissiveIntensity: 0.5 }), 0, 0.08, 0, 0, 0, 0, null, w);
      const st = add(blobGeos().eye, new T.MeshBasicMaterial({ color: skin.accent }), -0.2, 1.18, 0, 0, 0, 0, [0.06, 0.06, 0.06], w); ups.push(t => { const k = 0.06 + 0.025 * Math.sin(t * 5); st.scale.set(k, k, k); });
    } else if (a === 'partyhat') {
      const ph = sub(0.05, 0.9, 0.15); ph.rotation.set(0.3, 0, -0.15);
      add(new T.ConeGeometry(0.3, 0.7, 24), M(skin.accent, { roughness: 0.35 }), 0, 0.35, 0, 0, 0, 0, null, ph);
      for (let k = 0; k < 3; k++) add(new T.TorusGeometry(0.27 - k * 0.075, 0.025, 6, 24), M('#5ff0ff'), 0, 0.1 + k * 0.17, 0, Math.PI / 2, 0, 0, null, ph);
      add(blobGeos().eye, M('#ffffff', { roughness: 0.9 }), 0, 0.72, 0, 0, 0, 0, [0.09, 0.09, 0.09], ph);
    } else if (a === 'flame') {
      const fl = [];
      for (let k = 0; k < 8; k++) { const an = k / 8 * 6.283, rr = k % 2 ? 0.28 : 0.2; fl.push(add(new T.ConeGeometry(0.11, 0.5, 10), glowMat(k % 2 ? '#ff8a1f' : '#ffd24d'), Math.cos(an) * rr, 1.12, Math.sin(an) * rr)); }
      fl.push(add(new T.ConeGeometry(0.17, 0.75, 12), glowMat('#fff2b0'), 0, 1.22, 0));
      ups.push(t => fl.forEach((f, k) => { const s = 0.8 + 0.35 * Math.sin(t * 9 + k * 1.7) + 0.15 * Math.sin(t * 23 + k); f.scale.set(1, s, 1); f.position.y = (k === fl.length - 1 ? 1.22 : 1.12) + (s - 1) * 0.2; }));
    } else if (a === 'saturn') {
      const ring = add(new T.RingGeometry(1.35, 1.8, 72), new T.MeshBasicMaterial({ color: skin.accent, transparent: true, opacity: 0.55, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false }), 0, 0, 0, -Math.PI / 2 + 0.38, 0, 0.2);
      const ring2 = add(new T.RingGeometry(1.9, 1.98, 72), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, side: T.DoubleSide, depthWrite: false }), 0, 0, 0, -Math.PI / 2 + 0.38, 0, 0.2);
      ups.push(t => { ring.rotation.z = ring2.rotation.z = t * 0.4; });
    } else if (a === 'unicorn') {
      const pearl = M('#fff4d6', { metalness: 0.5, roughness: 0.2, emissive: '#ffd6f5', emissiveIntensity: 0.35 });
      const h = sub(0.46, 0.9, 0); h.rotation.z = -0.55;
      add(new T.ConeGeometry(0.11, 0.62, 16), pearl, 0, 0.28, 0, 0, 0, 0, null, h);
      for (let k = 0; k < 5; k++) add(new T.TorusGeometry(0.1 - k * 0.018, 0.012, 6, 16), M('#ffd56b', { metalness: 0.8, roughness: 0.2 }), 0, 0.06 + k * 0.1, 0, Math.PI / 2 + 0.25, 0, 0, null, h);
    } else if (a === 'wings') {
      const wm = M('#ffffff', { roughness: 0.6, emissive: '#fff1c8', emissiveIntensity: 0.25 }), wg = [];
      for (const s of [-1, 1]) { const w = sub(-0.4, 0.6, s * 0.7); wg.push([w, s]);
        for (let k = 0; k < 4; k++) add(blobGeos().eye, wm, -0.15 - k * 0.12, 0.05 + k * 0.16, s * (0.25 + k * 0.06), 0, 0, -0.4 - k * 0.12, [0.09, 0.2 + k * 0.05, 0.42 - k * 0.04], w); }
      ups.push(t => wg.forEach(([w, s]) => { w.rotation.x = s * (0.25 + 0.3 * Math.sin(t * 4)); }));
    } else if (a === 'eggshell') {
      const sh = M('#fff8ea', { roughness: 0.55, side: T.DoubleSide });
      add(new T.SphereGeometry(1.07, 28, 14, 0, 6.283, Math.PI * 0.58, Math.PI * 0.42), sh, 0, 0, 0);
      const ry = Math.cos(Math.PI * 0.58) * 1.07, rr = Math.sin(Math.PI * 0.58) * 1.07;
      for (let k = 0; k < 14; k++) { const an = k / 14 * 6.283; add(new T.ConeGeometry(0.1, 0.2 + (k % 2) * 0.08, 4), sh, Math.cos(an) * rr, ry + 0.1, Math.sin(an) * rr, 0, -an, 0); }
    } else if (a === 'orbit') {
      const ring = add(new T.TorusGeometry(1.35, 0.018, 6, 64), new T.MeshBasicMaterial({ color: '#c9bfff', transparent: true, opacity: 0.7 }), 0, 0.5, 0, Math.PI / 2 - 0.35);
      const moon = add(blobGeos().eye, new T.MeshBasicMaterial({ color: skin.glow || '#d9d1ff' }), 1.35, 0.5, 0, 0, 0, 0, [0.09, 0.09, 0.09]);
      ups.push(t => { const a2 = t * 1.4; moon.position.set(Math.cos(a2) * 1.35, 0.5 + Math.sin(a2) * 0.45, Math.sin(a2) * 1.27); ring.rotation.z = t * 0.2; });
    } else if (a === 'disk') {
      if (!diskTex) { const c = document.createElement('canvas'); c.width = c.height = 256; const q = c.getContext('2d'); const gr = q.createRadialGradient(128, 128, 60, 128, 128, 128);
        gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,210,140,0.95)'); gr.addColorStop(0.6, 'rgba(255,120,40,0.55)'); gr.addColorStop(1, 'rgba(120,20,60,0)'); q.fillStyle = gr; q.fillRect(0, 0, 256, 256);
        q.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 40; k++) { q.strokeStyle = `rgba(0,0,0,${(Math.random() * 0.5).toFixed(2)})`; q.lineWidth = 1 + Math.random() * 2; q.beginPath(); q.arc(128, 128, 64 + Math.random() * 60, Math.random() * 6, Math.random() * 6 + 1.5); q.stroke(); }
        diskTex = new T.CanvasTexture(c); }
      const d = add(new T.RingGeometry(1.15, 2.4, 96), new T.MeshBasicMaterial({ map: diskTex, transparent: true, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false }), 0, 0, 0, -Math.PI / 2 + 0.3, 0, 0);
      ups.push(t => { d.rotation.z = -t * 0.9; });
    } else if (a === 'firewings') {
      // wings made of flame that beat slowly
      const ws = [];
      for (const s of [-1, 1]) {
        const w = sub(-0.5, 0.3, s * 0.8); w.scale.setScalar(1.45);
        for (let k = 0; k < 6; k++) { const f = add(new T.ConeGeometry(0.12, 0.9 - k * 0.08, 8), glowMat(k % 2 ? '#ff6a1f' : '#ffd24d'), -0.12 - k * 0.12, 0.1 + k * 0.07, s * (0.2 + k * 0.08), s * (1.45 - k * 0.07), 0, 0.35 + k * 0.17, null, w); f.userData.k = k; }
        ws.push([w, s]);
      }
      ups.push(t => ws.forEach(([w, s]) => { w.rotation.x = s * (0.1 + 0.32 * Math.sin(t * 3.2)); w.children.forEach(f => { const q = 0.85 + 0.25 * Math.sin(t * 11 + f.userData.k * 1.9 + s); f.scale.set(1, q, 1); }); }));
    } else if (a === 'tentacles') {
      // six tentacles that curl and sway under the body
      const tm = M(skin.accent, { roughness: 0.3, emissive: skin.glow || skin.accent, emissiveIntensity: 0.35 }), arms = [];
      for (let k = 0; k < 6; k++) {
        const an = k / 6 * 6.283 + 0.3, segs = [];
        for (let j = 0; j < 6; j++) segs.push(add(blobGeos().eye, tm, 0, 0, 0, 0, 0, 0, [0.17 - j * 0.022, 0.17 - j * 0.022, 0.17 - j * 0.022]));
        arms.push({ an, segs });
      }
      ups.push(t => arms.forEach((A, k) => A.segs.forEach((m, j) => {
        const w = Math.sin(t * 2.4 - j * 0.7 + k * 1.3) * 0.18 * j, rr = 0.78 + j * 0.16, a2 = A.an + w * 0.6;
        m.position.set(Math.cos(a2) * rr, -0.6 - j * 0.045 + Math.max(0, Math.sin(t * 3 + j + k)) * 0.05 * j, Math.sin(a2) * rr);
      })));
    } else if (a === 'aurora') {
      // curtains of northern light hanging in a ring around the head, fading upward
      if (!auroraTex) { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const q = c.getContext('2d'); const gr = q.createLinearGradient(0, 128, 0, 0);
        gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.12, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = gr; q.fillRect(0, 0, 64, 128);
        q.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 9; k++) { q.fillStyle = `rgba(0,0,0,${(0.2 + Math.random() * 0.5).toFixed(2)})`; q.fillRect(Math.random() * 64, 0, 2 + Math.random() * 5, 128); }
        auroraTex = new T.CanvasTexture(c); auroraTex.wrapS = T.RepeatWrapping; }
      const cols = ['#3dff8a', '#2fb8ff', '#b05cff'], rib = [];
      for (let k = 0; k < 3; k++) {
        const tx = auroraTex.clone(); tx.needsUpdate = true; tx.repeat.set(3, 1);
        const m = add(new T.CylinderGeometry(1.2 + k * 0.1, 1.2 + k * 0.1, 1.1, 40, 1, true, k * 2.094, 1.9), new T.MeshBasicMaterial({ color: cols[k], map: tx, transparent: true, opacity: 0.6, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }), 0, 1.25 + k * 0.12, 0);
        rib.push(m);
      }
      ups.push(t => rib.forEach((m, k) => { m.rotation.y = t * 0.35; m.material.map.offset.x = t * 0.15 * (k + 1); m.material.opacity = 0.45 + 0.25 * Math.sin(t * 1.6 + k * 2); m.scale.y = 1 + 0.15 * Math.sin(t * 2.1 + k); }));
    } else if (a === 'glitch') {
      // stray pixels that blink around the blob, jumping a few times a second
      const cols = ['#ff2bd6', '#00f0ff', '#ffffff', '#b6ff3b'], px = [];
      for (let k = 0; k < 10; k++) px.push(add(new T.BoxGeometry(0.16, 0.16, 0.16), new T.MeshBasicMaterial({ color: cols[k % cols.length], transparent: true, opacity: 0.9 }), 0, 0, 0));
      ups.push(t => { const f = Math.floor(t * 7); px.forEach((m, k) => {
        const h1 = S.hash(k + ':' + f) / 4294967296, h2 = S.hash(f + ':' + k) / 4294967296, an = h1 * 6.283, el = (h2 - 0.4) * 2.4;
        m.position.set(Math.cos(an) * Math.cos(el) * 1.25, 0.9 + Math.sin(el) * 1.1, Math.sin(an) * Math.cos(el) * 1.25); m.visible = h2 > 0.18; const q = 0.6 + h1 * 0.9; m.scale.set(q, q, q);
      }); });
    } else if (a === 'shards') {
      // a ring of crystals that orbit and spin
      const cm = new T.MeshStandardMaterial({ color: '#dff6ff', roughness: 0.1, metalness: 0.3, emissive: skin.glow || '#9fe8ff', emissiveIntensity: 0.7, flatShading: true }), cs = [];
      for (let k = 0; k < 6; k++) cs.push(add(new T.OctahedronGeometry(0.16, 0), cm, 0, 0, 0, 0, 0, 0, [0.8, 1.6, 0.8]));
      ups.push(t => cs.forEach((m, k) => { const an = t * 0.9 + k / 6 * 6.283; m.position.set(Math.cos(an) * 1.5, 0.7 + Math.sin(t * 2 + k) * 0.22, Math.sin(an) * 1.5); m.rotation.y = t * 2 + k; }));
    }
  }
  if (!g.children.length) return null;
  g.userData.update = t => { for (const f of ups) f(t); };
  return g;
}
// particles around the fancier skins, all from one small Points object per blob
const AURA = {
  embers: { n: 16, cols: s => [s.glow || s.accent, '#ffd24d'], size: 0.16, f: (q, t) => { const ph = (t * 0.45 + q.a) % 1, an = q.b * 6.283 + t * 0.35, rr = (0.7 + 0.3 * q.c) * (1 - ph * 0.4); return [Math.cos(an) * rr, 0.45 + ph * 1.9, Math.sin(an) * rr, Math.sin(ph * Math.PI)]; } },
  wisps: { n: 12, cols: s => [s.rim || s.accent, '#ffffff'], size: 0.26, f: (q, t) => { const ph = (t * 0.22 + q.a) % 1, an = q.b * 6.283 + t * 0.2 + ph * 2, rr = 0.85 + 0.35 * q.c; return [Math.cos(an) * rr, 0.3 + ph * 2.1, Math.sin(an) * rr, Math.sin(ph * Math.PI) * 0.6]; } },
  bubbles: { n: 12, cols: s => [s.glow || s.accent], size: 0.13, f: (q, t) => { const ph = (t * 0.35 + q.a) % 1, an = q.b * 6.283, rr = 0.9 + 0.2 * q.c; return [Math.cos(an) * rr + Math.sin(t * 3 + q.c * 9) * 0.06, 0.2 + ph * 2.0, Math.sin(an) * rr, Math.sin(ph * Math.PI) * 0.8]; } },
  snow: { n: 16, cols: () => ['#ffffff', '#cfefff'], size: 0.13, f: (q, t) => { const ph = (t * 0.16 + q.a) % 1, an = q.b * 6.283 + t * 0.25, rr = 1.05 + 0.5 * q.c; return [Math.cos(an) * rr, 2.3 - ph * 2.3, Math.sin(an) * rr, Math.sin(ph * Math.PI) * 0.85]; } },
  confetti: { n: 18, cols: s => [s.accent, '#5ff0ff', '#7dff6a', '#ffffff', '#9d7dff'], size: 0.12, f: (q, t) => { const ph = (t * 0.2 + q.a) % 1, an = q.b * 6.283 + t * 0.5, rr = 1.0 + 0.6 * q.c; return [Math.cos(an) * rr, 2.4 - ph * 2.4, Math.sin(an) * rr, Math.sin(ph * Math.PI)]; } },
  sparkle: { n: 14, cols: s => ['#ffffff', s.accent], size: 0.2, f: (q, t) => { const cy = t * 0.9 + q.a * 9, k = Math.floor(cy), ph = cy - k, h1 = S.hash(q.i + ':' + k) / 4294967296, h2 = S.hash(k + ':' + q.i) / 4294967296;
    const an = h1 * 6.283, el = (h2 - 0.3) * 2.2; return [Math.cos(an) * Math.cos(el) * 1.18, 0.9 + Math.sin(el) * 1.05, Math.sin(an) * Math.cos(el) * 1.18, Math.pow(Math.sin(ph * Math.PI), 3)]; } },
  stars: { n: 16, cols: s => [s.glow || '#ffffff', s.accent], size: 0.15, f: (q, t) => { const an = q.a * 6.283 + t * (0.5 + 0.5 * q.b), rr = 1.45 + 0.35 * q.c; return [Math.cos(an) * rr, 0.9 + Math.sin(an * 2 + q.b * 6) * 0.3 + (q.c - 0.5) * 0.4, Math.sin(an) * rr, 0.55 + 0.45 * Math.sin(t * 4 + q.i)]; } },
};
function makeAura(skin, low) {
  const A = AURA[skin.aura]; if (!A) return null;
  const T = THREE, n = low ? Math.ceil(A.n * 0.6) : A.n, r = S.rng(S.hash(skin.id + 'aura'));
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
  const cols = A.cols(skin).map(c => new T.Color(c));
  const seeds = Array.from({ length: n }, (_, i) => ({ i, a: r.next(), b: r.next(), c: r.next(), col: cols[i % cols.length] }));
  const mat = new T.PointsMaterial({ size: 1, map: S.tex().glow, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true });
  const pts = new T.Points(geo, mat); pts.frustumCulled = false;
  const g = new T.Group(); g.add(pts);
  return { g, update(t, rad) {
    for (const q of seeds) { const v = A.f(q, t); pos[q.i * 3] = v[0]; pos[q.i * 3 + 1] = v[1]; pos[q.i * 3 + 2] = v[2]; const b = Math.max(0, v[3]); col[q.i * 3] = q.col.r * b; col[q.i * 3 + 1] = q.col.g * b; col[q.i * 3 + 2] = q.col.b * b; }
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; g.scale.setScalar(rad); mat.size = rad * A.size * 2.2;
  }, dispose() { geo.dispose(); mat.dispose(); } };
}
const pupilMats = {};
S.makeBlob = (skin, o = {}) => {
  const T = THREE, G = blobGeos();
  const tx = S.skinTextures(skin);
  const physical = !S.lowPower && !o.low;
  const prm = { color: 0xffffff, map: tx.map, roughness: skin.rough == null ? 0.38 : skin.rough, metalness: skin.metal || 0.04,
    emissive: skin.glow || skin.base, emissiveMap: tx.emissiveMap, emissiveIntensity: skin.glow ? (skin.glowK || 0.9) : 0.06, transparent: (skin.opacity || 1) < 1, opacity: skin.opacity || 1 };
  if (physical) { prm.clearcoat = skin.gloss == null ? 0.5 : skin.gloss; prm.clearcoatRoughness = 0.2; }
  const mat = physical ? new T.MeshPhysicalMaterial(prm) : new T.MeshStandardMaterial(prm);
  const eI = mat.emissiveIntensity;
  wobble(mat, skin.rim || skin.glow || skin.accent, skin.rimK == null ? (skin.glow ? 0.55 : 0.32) : skin.rimK);
  const body = new T.Mesh(o.low ? G.low : G.hi, mat); body.castShadow = !!o.shadow;
  const bodyG = new T.Group(); bodyG.add(body);
  const head = new T.Group();
  const pm = skin.iris ? (pupilMats[skin.iris] || (pupilMats[skin.iris] = new T.MeshBasicMaterial({ color: skin.iris }))) : G.pupil;
  const eyes = [-1, 1].map(side => {
    const w = new T.Mesh(G.eye, G.white), pu = new T.Mesh(G.eye, pm), br = new T.Mesh(G.box, G.pupil);
    const gl = o.low ? null : new T.Mesh(G.eye, G.glint);
    const core = skin.iris ? new T.Mesh(G.eye, G.pupil) : null; // coloured iris with a dark centre
    const base = new T.Vector3(0.62, 0.62, side * 0.44).normalize().multiplyScalar(0.93);
    w.position.copy(base); head.add(w, pu, br); if (gl) head.add(gl); if (core) head.add(core); return { w, pu, br, gl, core, base, side };
  });
  const acc = accessory(skin); if (acc) head.add(acc);
  const hold = new T.Group(); head.add(hold); // guns attach here
  const root = new T.Group(); root.add(bodyG, head);
  const aura = o.noAura ? null : makeAura(skin, o.low); if (aura) root.add(aura.g);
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
      if (e.core) { const cs = ps * 0.55; e.core.scale.set(cs, cs * bk, cs); e.core.position.set(e.pu.position.x + px / m * ps * 0.5, e.pu.position.y + py / m * ps * 0.5 * bk, e.pu.position.z + pz / m * ps * 0.5); }
      if (e.gl) { e.gl.visible = bk > 0.3; e.gl.position.set(e.pu.position.x + px / m * ps * 0.55 - 0.02, e.pu.position.y + ps * 0.45, e.pu.position.z + pz / m * ps * 0.55 - e.side * ps * 0.25); const gs = ps * 0.3; e.gl.scale.set(gs, gs, gs); }
      e.br.visible = angry;
      if (angry) { e.br.position.set(e.base.x - 0.02, e.base.y + er * 1.15, e.base.z); e.br.rotation.set(e.side * 0.45, 0, 0); e.br.scale.set(er * 0.4, er * 0.3, er * 1.5); }
    }
    if (acc) acc.userData.update(t);
    if (aura) aura.update(t, r);
    if (skin.anim === 'pulse') mat.emissiveIntensity = eI * (0.6 + 0.4 * Math.sin(t * 3.4));
    else if (skin.anim) { const k = (skin.anim === 'spin' ? 0.05 : 0.025) * t; tx.map.offset.x = k; if (tx.emissiveMap) tx.emissiveMap.offset.x = k; }
    mat.userData.u.uTime.value = t;
    if (skin.rimCycle) mat.userData.u.uRim.value.setHSL((t * skin.rimCycle) % 1, 1, 0.6);
    const f = Math.min(1, (q.flash || 0) * 5); mat.color.setScalar(1 + f * 2.5);
    const op = (q.opacity == null ? 1 : q.opacity) * (skin.opacity || 1); mat.opacity = op; mat.transparent = op < 0.999;
  }
  return { root, head, hold, mat, pose, skin, dispose() { mat.dispose(); if (aura) aura.dispose(); } };
};

// skin portraits for menus: the real 3D blob rendered once into a small image
let TH = null;
const thumbs = {};
S.skinThumbImage = skin => {
  if (thumbs[skin.id]) return thumbs[skin.id];
  const gl = S.gl(); if (!gl) return null;
  const T = THREE, R = gl.renderer;
  if (!TH) {
    const scene = new T.Scene();
    scene.add(new T.HemisphereLight(0xd6ccff, 0x1a1428, 0.85));
    const key = new T.DirectionalLight(0xfff1dc, 1.15); key.position.set(3, 5, 6); scene.add(key);
    const rim = new T.DirectionalLight(0x9d7dff, 0.9); rim.position.set(-4, 2, -5); scene.add(rim);
    const cam = new T.PerspectiveCamera(30, 1, 0.1, 60);
    const N = 256, rt = new T.WebGLRenderTarget(N, N);
    TH = { scene, cam, rt, N, buf: new Uint8Array(N * N * 4) };
  }
  const blob = S.makeBlob(skin, {});
  blob.pose({ x: 0, y: 0, z: 0, r: 1, aim: Math.PI / 2 - 0.42, look: Math.PI / 2 - 0.3, t: 1.25, dt: 0 });
  const wide = /orbit|saturn|disk|wings|shards|tentacles/.test(String(skin.acc));
  const tall = /wizard|partyhat|flame|halo|unicorn|aurora/.test(String(skin.acc));
  const D = wide ? 7.2 : tall ? 6.2 : 5.3; TH.cam.position.set(D * 0.12, 1.2 + D * 0.1, D); TH.cam.lookAt(0, tall ? 1.25 : 1.0, 0); TH.cam.updateProjectionMatrix();
  TH.scene.add(blob.root);
  const prevCol = new T.Color(); R.getClearColor(prevCol); const prevA = R.getClearAlpha(), prevRT = R.getRenderTarget(), prevSh = R.shadowMap.enabled;
  R.shadowMap.enabled = false; R.setRenderTarget(TH.rt); R.setClearColor(0x000000, 0); R.clear(); R.render(TH.scene, TH.cam);
  R.readRenderTargetPixels(TH.rt, 0, 0, TH.N, TH.N, TH.buf);
  R.setRenderTarget(prevRT); R.setClearColor(prevCol, prevA); R.shadowMap.enabled = prevSh;
  TH.scene.remove(blob.root); blob.dispose();
  const c = document.createElement('canvas'); c.width = c.height = TH.N; const g = c.getContext('2d'), img = g.createImageData(TH.N, TH.N), N = TH.N, b = TH.buf;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const s = ((N - 1 - y) * N + x) * 4, d = (y * N + x) * 4, a = b[s + 3];
    const k = a > 0 && a < 255 ? 255 / a : 1; img.data[d] = Math.min(255, b[s] * k); img.data[d + 1] = Math.min(255, b[s + 1] * k); img.data[d + 2] = Math.min(255, b[s + 2] * k); img.data[d + 3] = a; }
  g.putImageData(img, 0, 0);
  thumbs[skin.id] = c; return c;
};
S.skinThumbCached = id => !!thumbs[id];
// draw a skin portrait into a menu canvas, falling back to the flat swatch without WebGL
S.skinThumb = (cv, skin, size = 64) => {
  const im = S.skinThumbImage(skin);
  if (!im) { S.skinSwatch(cv, skin, size); return; }
  const pr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(size * pr); cv.height = Math.round(size * pr);
  const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, cv.width, cv.height);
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
    const rw = $('resReward'); if (rw) { rw.innerHTML = r.reward && S.rewardHTML ? S.rewardHTML(r.reward) : ''; rw.hidden = !r.reward; }
    $('mResults').querySelector('.ov-card').classList.toggle('win', !!r.win);
    $('mResults').hidden = false;
  },
  hide() { $('mResults').hidden = true; $('mResults').querySelector('.ov-card').classList.remove('win'); S.victoryFx.stop(); },
  get open() { return !$('mResults').hidden; },
};
// BLOB VICTORY: gold flash, rays, slammed title and a confetti storm over the results
S.victoryFx = (() => {
  const GOLD = ['#ffd34d', '#ffbf1f', '#fff1a8', '#e0a400', '#ffe27a', '#ffcf3a'];
  const POP = ['#ff5c8a', '#3dd6ff', '#7dff6a', '#b05cff', '#ffffff', '#ff9a3d'];
  let root = null, stage = null, raf = 0, timers = [], fade = null;
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const onKey = () => fade && fade();
  function stop() {
    cancelAnimationFrame(raf); raf = 0; timers.forEach(clearTimeout); timers = []; fade = null;
    removeEventListener('keydown', onKey, true);
    if (root) { root.remove(); root = stage = null; }
  }
  function play(o = {}) {
    stop();
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    root = document.createElement('div'); root.className = 'vfx' + (reduce ? ' calm' : '');
    root.innerHTML = '<div class="vfx-stage"><div class="vfx-flash"></div><div class="vfx-rays"></div><div class="vfx-ring"></div><div class="vfx-ring r2"></div>'
      + '<h2 class="vfx-word"><span class="vfx-l1"></span><span class="vfx-l2"></span></h2><p class="vfx-sub"></p><p class="vfx-skip">Tap to continue</p></div><canvas class="vfx-conf"></canvas>';
    stage = root.querySelector('.vfx-stage');
    root.querySelector('.vfx-l1').textContent = o.top || 'Blob';
    root.querySelector('.vfx-l2').textContent = o.word || 'Victory';
    root.querySelector('.vfx-sub').textContent = o.sub || '';
    root.querySelector('.vfx-skip').textContent = S.touchOn ? 'Tap to continue' : 'Click or press any key';
    document.body.appendChild(root);
    // the title card fades after a few seconds, or at once on a tap or key
    fade = () => {
      if (!stage || stage.classList.contains('out')) return;
      stage.classList.add('out'); const st = stage; later(() => { st.remove(); if (!cv.isConnected) stop(); }, 600);
      removeEventListener('keydown', onKey, true);
    };
    stage.addEventListener('pointerdown', fade);
    later(() => addEventListener('keydown', onKey, true), 350);
    later(fade, o.hold || 3200);
    // confetti
    const cv = root.querySelector('.vfx-conf'), g = cv.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let W = 0, H = 0;
    const size = () => { W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; };
    size();
    const unit = Math.max(6, Math.min(W, H) / 85);
    const parts = [];
    const add = (x, y, vx, vy) => {
      const r = Math.random(), gold = Math.random() < 0.7;
      parts.push({ x, y, vx, vy, rot: Math.random() * 6.3, vr: (Math.random() - 0.5) * 14, tilt: Math.random() * 6.3, vt: 5 + Math.random() * 9,
        wob: Math.random() * 6.3, ws: 2 + Math.random() * 3, col: (gold ? GOLD : POP)[Math.random() * 6 | 0], gold,
        shape: r < 0.14 ? 1 : r < 0.24 ? 2 : r < 0.32 ? 3 : 0, s: unit * (0.7 + Math.random() * 0.7) });
    };
    const cannon = (left, n) => {
      for (let i = 0; i < n; i++) {
        const a = (left ? -62 : -118) * Math.PI / 180 + (Math.random() - 0.5) * 0.5, sp = H * (1.15 + Math.random() * 1.1);
        add(left ? -10 : W + 10, H + 10, Math.cos(a) * sp, Math.sin(a) * sp);
      }
    };
    const rain = n => { for (let i = 0; i < n; i++) add(Math.random() * W, -20 - Math.random() * H * 0.9, (Math.random() - 0.5) * 60, 60 + Math.random() * 160); };
    if (reduce) rain(70);
    else {
      later(() => { cannon(true, 95); cannon(false, 95); }, 70);
      later(() => { cannon(true, 65); cannon(false, 65); S.sfx.confetti && S.sfx.confetti(); }, 760);
      rain(140);
    }
    let last = performance.now(), t0 = last;
    const star = (s) => { g.beginPath(); for (let k = 0; k < 8; k++) { const rr = k % 2 ? s * 0.28 : s; const a = k * Math.PI / 4; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); };
    const frame = now => {
      if (!root) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (innerWidth !== W || innerHeight !== H) size();
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const drag = Math.exp(-1.9 * dt);
      let live = 0;
      for (const p of parts) {
        p.vy += 760 * dt; p.vx *= drag; p.vy *= drag;
        p.x += (p.vx + Math.sin(p.wob) * 40) * dt; p.y += p.vy * dt;
        p.wob += p.ws * dt; p.rot += p.vr * dt; p.tilt += p.vt * dt;
        if (p.y > H + 40) continue;
        live++;
        const c = Math.cos(p.tilt);
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
        g.fillStyle = p.gold && Math.abs(c) > 0.92 ? '#fffbe6' : p.col;
        if (p.shape === 1) { g.beginPath(); g.arc(0, 0, p.s * 0.38, 0, 6.29); g.fill(); }
        else if (p.shape === 2) { g.scale(1, c); g.fillRect(-p.s * 0.14, -p.s * 1.1, p.s * 0.28, p.s * 2.2); }
        else if (p.shape === 3) { g.scale(0.6 + 0.4 * Math.abs(c), 0.6 + 0.4 * Math.abs(c)); star(p.s * 0.75); }
        else { g.scale(1, c); g.fillRect(-p.s * 0.5, -p.s * 0.3, p.s, p.s * 0.6); }
        g.restore();
      }
      if (live || now - t0 < 1000) raf = requestAnimationFrame(frame);
      else { cv.remove(); if (!stage || !stage.isConnected) stop(); }
    };
    raf = requestAnimationFrame(frame);
    S.sfx.fanfare ? S.sfx.fanfare() : S.sfx.victory();
  }
  return { play, stop };
})();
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
