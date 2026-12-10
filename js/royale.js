// SHED royale engine. One engine with settings per mode:
// Battle Royale, Bullet Royale, Lance Only, Wandering Hole, Horizon Rumble, Gorge.
(() => {
'use strict';
const S = window.SHED;
const { rand, clamp, lerp, angDiff } = S;
const TAU = Math.PI * 2;
const MIN_MASS = 5;
const radiusOf = m => 4 * Math.sqrt(Math.max(0, m)) + 3;
const speedOf = m => Math.min(470, 255 * Math.pow(40 / Math.max(1, m), 0.36));
const bulletR = m => 2.8 * Math.sqrt(m) + 2.5;

const ZONE = [
  { wait: 45, shrink: 40, r: 0.62, dps: 1.5 }, { wait: 40, shrink: 35, r: 0.42, dps: 2.5 }, { wait: 32, shrink: 30, r: 0.26, dps: 4 },
  { wait: 26, shrink: 25, r: 0.14, dps: 6 }, { wait: 20, shrink: 20, r: 0.06, dps: 9 }, { wait: 15, shrink: 40, r: 0, dps: 14 },
];
const MODE = {
  // the big one: 100 players on a map ten times wider (a hundred times the area) than the variants
  royale: { mapR: 21000, drop: true, zone: true, mass: 60, h0: 420, h1: 1700, tm: 2, orbit: 40, loot: 720, pois: 36, glideT: 10, glideSp: 1700, maxShards: 9000, food: 6000, feed: 45, big: true },
  bullet: { mapR: 1400, drop: true, zone: true, mass: 80, h0: 110, h1: 360, tm: 0.42, orbit: 13, loot: 55, pois: 5, startRarity: 2, dashMul: 0.5, speedMul: 1.12 },
  lance: { mapR: 1600, drop: true, zone: true, mass: 34, h0: 120, h1: 420, tm: 0.62, orbit: 18, loot: 45, pois: 6, only: 'lance', costMul: 0.6 },
  wander: { mapR: 2100, drop: true, zone: true, mass: 60, h0: 190, h1: 330, tm: 0.85, orbit: 24, loot: 95, pois: 8, moving: true, sing: 5 },
  rumble: { mapR: 1500, drop: false, zone: false, mass: 60, h0: 230, h1: 230, loot: 50, pois: 0, respawn: 4, scoreTo: 30, limit: 420, lootRespawn: 14 },
  gorge: { mapR: 1300, drop: false, zone: false, mass: 40, h0: 170, h1: 170, loot: 36, pois: 0, respawn: 3, limit: 180, rain: true, ffa: true, lootRespawn: 12, decayAt: 400 },
};
const POI_NAMES = ['Gloopy Gulch', 'Wobble Woods', 'Crystal Crater', 'Splat Station', 'Ooze Oasis', 'Jelly Junction', 'Drip Docks', 'Squish Spires', 'Puddle Plaza', 'Mochi Mesa'];
const POI_A = ['Gloopy', 'Wobble', 'Crystal', 'Splat', 'Ooze', 'Jelly', 'Drip', 'Squish', 'Puddle', 'Mochi', 'Fizzy', 'Sticky', 'Gooey', 'Bouncy', 'Murky', 'Sparkle', 'Slushy', 'Wiggly', 'Syrup', 'Custard'];
const POI_B = ['Gulch', 'Woods', 'Crater', 'Station', 'Oasis', 'Junction', 'Docks', 'Spires', 'Plaza', 'Mesa', 'Hollow', 'Falls', 'Ridge', 'Lagoon', 'Fields', 'Bluffs', 'Grotto', 'Market', 'Harbor', 'Peaks'];
function poiNames(n, rng) {
  if (n <= POI_NAMES.length) return POI_NAMES.slice(0, n);
  const used = new Set(POI_NAMES), out = POI_NAMES.slice();
  while (out.length < n) { const nm = rng.pick(POI_A) + ' ' + rng.pick(POI_B); if (!used.has(nm)) { used.add(nm); out.push(nm); } }
  return out;
}
const GUN_SCORE = { pebbler: 0, spray: 2, scatter: 2, lance: 2.2, lobber: 1.8, leech: 1.5, singularity: 2.5 };
const PREF_RANGE = { pebbler: 300, spray: 280, scatter: 130, lance: 560, lobber: 380, leech: 190, singularity: 380 };
const SKILL = [ { err: 0.32, react: 0.65, lead: 0.3, dodge: 0 }, { err: 0.16, react: 0.35, lead: 0.7, dodge: 0.15 }, { err: 0.06, react: 0.16, lead: 1, dodge: 0.45 } ];
const $ = id => document.getElementById(id);

let G = null;       // the match
let R = null;       // render objects for the match
let touch = null;   // S.TouchPad on #ui
let views = [];

// ----------------------------------------------------------------------
//  obstacle grid
// ----------------------------------------------------------------------
const CELL = 220;
let stamp = 0;
function gridKey(cx, cz) { return (cx + 512) * 2048 + (cz + 512); }
function addObs(o) {
  const x0 = Math.floor((o.x - o.r) / CELL), x1 = Math.floor((o.x + o.r) / CELL), z0 = Math.floor((o.z - o.r) / CELL), z1 = Math.floor((o.z + o.r) / CELL);
  for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) { const k = gridKey(cx, cz); let a = G.grid.get(k); if (!a) G.grid.set(k, a = []); a.push(o); }
}
function nearObs(x, z, r, fn) {
  stamp++;
  const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL), z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL);
  for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
    const a = G.grid.get(gridKey(cx, cz)); if (!a) continue;
    for (const o of a) { if (o.stamp === stamp) continue; o.stamp = stamp; if (fn(o)) return o; }
  }
  return null;
}
function insideObs(x, z, r) { return nearObs(x, z, r, o => Math.hypot(x - o.x, z - o.z) < o.r + r); }
function pushOut(e, r) {
  nearObs(e.x, e.z, r, o => {
    const dx = e.x - o.x, dz = e.z - o.z, d = Math.hypot(dx, dz), m = o.r + r;
    if (d < m && d > 0.01) {
      e.x = o.x + dx / d * m; e.z = o.z + dz / d * m;
      const nx = dx / d, nz = dz / d;
      const vn = e.vx * nx + e.vz * nz; if (vn < 0) { e.vx -= vn * nx; e.vz -= vn * nz; }
      if (e.ex != null) { const en = e.ex * nx + e.ez * nz; if (en < 0) { e.ex -= en * nx; e.ez -= en * nz; } }
    }
    return false;
  });
}

// ----------------------------------------------------------------------
//  match setup
// ----------------------------------------------------------------------
function holeR() {
  const M = G.M;
  if (!M.zone) return M.h0;
  return lerp(M.h0, M.h1, clamp((G.t - G.zoneStart) / G.zoneTotal, 0, 1));
}
function holeAt(t) {
  const M = G.M;
  if (!M.moving) return { x: 0, z: 0 };
  const A = M.mapR * 0.45, w = TAU / 95;
  return { x: A * Math.sin(w * t), z: A * Math.sin(w * 1.3 * t + 1) };
}
function freeSpot(minHole, tries = 80, nearX = null, nearZ = null, spread = 0) {
  const M = G.M;
  for (let i = 0; i < tries; i++) {
    let x, z;
    if (nearX != null) { const a = rand(0, TAU), d = Math.sqrt(Math.random()) * spread; x = nearX + Math.cos(a) * d; z = nearZ + Math.sin(a) * d; }
    else { const a = rand(0, TAU), d = Math.sqrt(rand(0, 1)) * (M.mapR - 80); x = Math.cos(a) * d; z = Math.sin(a) * d; }
    if (Math.hypot(x, z) > M.mapR - 60) continue;
    if (Math.hypot(x - G.hole.x, z - G.hole.z) < minHole) continue;
    if (insideObs(x, z, 40)) continue;
    return { x, z };
  }
  const a = rand(0, TAU); return { x: Math.cos(a) * M.mapR * 0.7, z: Math.sin(a) * M.mapR * 0.7 };
}
function pickGun(rng = Math.random) {
  const M = G.M;
  if (M.only) return M.only;
  const ids = Object.keys(S.GUNS).filter(k => k !== 'pebbler');
  const wt = ids.map(k => S.GUNS[k].weight * (k === 'singularity' && M.sing ? M.sing : 1));
  let s = wt.reduce((a, b) => a + b, 0) * rng();
  for (let i = 0; i < ids.length; i++) { s -= wt[i]; if (s <= 0) return ids[i]; }
  return ids[0];
}
function pickRarity(boost = 0) {
  const r = Math.random() - boost;
  return r < 0.05 ? 3 : r < 0.2 ? 2 : r < 0.5 ? 1 : 0;
}

function buildRoster(cfg) {
  const M = G.M; const humans = cfg.humans.slice(0, 2);
  const names = (cfg.otherNames || S.botNames(20)).slice();
  const used = new Set([...humans.map(h => h.skin)]);
  const nextName = () => names.shift() || 'Blob';
  const players = [];
  const mk = (o) => { const p = Object.assign({ id: players.length, human: -1, team: 0 }, o); players.push(p); return p; };
  const bot = (team, nm, skin) => mk({ name: nm || nextName(), skin: skin || S.randomSkin(), team, human: -1 });
  const total = cfg.players || 15;
  if (M.ffa) {
    humans.forEach((h, i) => mk({ name: h.name, skin: h.skin, team: i, human: h.idx }));
    while (players.length < total) bot(players.length);
    G.teamCount = players.length;
  } else if (G.mode === 'rumble') {
    humans.forEach(h => mk({ name: h.name, skin: h.skin, team: 0, human: h.idx }));
    (cfg.partyBots || []).forEach(b => { if (players.length < 7) bot(0, b.name, b.skin); });
    while (players.length < 7) bot(0);
    while (players.length < 14) bot(1);
    G.teamCount = 2;
  } else {
    const ts = clamp(cfg.teamSize || 1, Math.max(1, humans.length), 7);
    const nTeams = Math.max(2, Math.round(total / ts));
    const sizes = []; let left = Math.min(total, nTeams * ts);
    for (let i = 0; i < nTeams && left > 0; i++) { sizes.push(Math.min(ts, left)); left -= ts; }
    humans.forEach(h => mk({ name: h.name, skin: h.skin, team: 0, human: h.idx }));
    const pb = (cfg.partyBots || []).slice();
    while (players.length < sizes[0]) { const b = pb.shift(); bot(0, b && b.name, b && b.skin); }
    for (let t = 1; t < sizes.length; t++) for (let k = 0; k < sizes[t]; k++) bot(t);
    G.teamCount = sizes.length;
  }
  G.teamSize = Math.max(...Array.from({ length: G.teamCount }, (_, t) => players.filter(p => p.team === t).length));
  void used;
  return players;
}

function resetPlayer(p, x, z) {
  const M = G.M;
  Object.assign(p, {
    x, z, y: 0, vx: 0, vz: 0, ex: 0, ez: 0, dvx: 0, dvz: 0, mass: M.mass, r: radiusOf(M.mass), aim: rand(0, TAU), alive: true,
    guns: [{ id: M.only || 'pebbler', r: 0 }, null, null], cur: 0, cd: 0, charge: 0, charging: false, dashCd: 0, dashT: 0, flash: 0, inv: 0,
    beam: null, lastHit: null, lastHitT: -99, lastHow: '', squash: 0, aimDist: 300, hurtT: 0, zoneT: 0,
  });
  if (M.startRarity != null) { p.guns[1] = { id: pickGun(), r: M.startRarity }; p.cur = 1; }
  if (M.respawn) { p.guns[1] = { id: pickGun(), r: 0 }; p.cur = 1; }
}

function start(cfg) {
  const M = MODE[cfg.mode] || MODE.royale;
  if (R) disposeScene();
  G = { cfg, mode: cfg.mode, M, t: 0, players: [], bullets: [], shards: [], loot: [], orbs: [], obstacles: [], pois: [], parts: [], feed: [], floats: [],
    grid: new Map(), hole: { x: 0, z: 0, r: M.h0 }, zone: null, zoneStart: 0, zoneTotal: 1, over: false, ending: 0, paused: false, teamScore: [0, 0], skill: SKILL[clamp(cfg.skill == null ? 1 : cfg.skill, 0, 2)],
    teamPlace: {}, aliveTeams: 0, comet: null, startTime: performance.now(), rainAcc: 0, holeEaten: 0, lootSpots: [] };
  G.players = buildRoster(cfg);
  for (const p of G.players) { p.kills = 0; p.dmg = 0; p.peak = M.mass; p.shot = 0; p.place = 0; p.alive = true; p.survive = 0; resetPlayer(p, 0, 0); }
  buildMap();
  // spawn
  if (M.drop) {
    const orbitR = M.mapR * 0.62;
    G.comet = { a: rand(0, TAU), r: orbitR, w: TAU / M.orbit, t: 0, x: 0, z: 0 };
    for (const p of G.players) { p.state = 'orbit'; if (p.human < 0) p.dropAt = rand(0.08, 0.9) * M.orbit; }
    G.zoneStart = M.orbit * 0.7;
  } else {
    for (const p of G.players) spawnGround(p, true);
  }
  if (M.zone) {
    G.zoneTotal = ZONE.reduce((a, z) => a + (z.wait + z.shrink) * M.tm, 0);
    G.zone = { x: 0, z: 0, r: M.mapR * 1.08, fx: 0, fz: 0, fr: M.mapR * 1.08, nx: 0, nz: 0, nr: M.mapR * 1.08, phase: -1, state: 'pre', timer: G.zoneStart, total: G.zoneStart };
  }
  buildScene();
  layout();
  S.resetEdges();
  G.prevTouch = [new Set(), new Set()];
  G.botPrev = new Map();
}

function spawnGround(p, first) {
  const M = G.M;
  let s;
  if (G.mode === 'rumble') {
    const bx = (p.team === 0 ? -1 : 1) * M.mapR * 0.78;
    s = freeSpot(M.h0 + 200, 80, bx, 0, 220);
  } else s = freeSpot(M.h0 + 480);
  if (!first) { const k = p.kills, d = p.dmg, pk = p.peak, sh = p.shot; resetPlayer(p, s.x, s.z); Object.assign(p, { kills: k, dmg: d, peak: pk, shot: sh }); }
  else { p.x = s.x; p.z = s.z; }
  p.state = 'ground'; p.alive = true; p.inv = 2;
  if (p.blob) p.blob.root.visible = true;
}

function buildMap() {
  const M = G.M, rng = S.rng((Math.random() * 1e9) | 0);
  const add = (x, z, r, type, h) => { const o = { x, z, r, type, h: h || r, rot: rng.range(0, TAU), col: rng.next() }; G.obstacles.push(o); addObs(o); return o; };
  // points of interest
  const nP = M.pois, names = poiNames(nP, rng);
  const a0 = rng.range(0, TAU);
  for (let i = 0; i < nP; i++) {
    let a = a0 + i / nP * TAU + rng.range(-0.2, 0.2), d = rng.range(M.h1 + 420, M.mapR - 280);
    if (M.big) {
      // spread landmarks over the whole disc, keeping them apart
      const lo = (M.h1 + 900) / M.mapR, hi = (M.mapR - 700) / M.mapR;
      for (let tries = 0; tries < 60; tries++) {
        a = rng.range(0, TAU); d = Math.sqrt(rng.range(lo * lo, hi * hi)) * M.mapR;
        const x = Math.cos(a) * d, z = Math.sin(a) * d;
        if (G.pois.every(q => Math.hypot(q.x - x, q.z - z) > 3000)) break;
      }
    }
    const poi = { name: names[i], x: Math.cos(a) * d, z: Math.sin(a) * d, r: rng.range(170, 240) * (M.big ? 1.5 : 1), kind: i % 4 };
    G.pois.push(poi);
    const k = rng.int(5, 8) * (M.big ? 2 : 1);
    for (let j = 0; j < k; j++) {
      const b = j / k * TAU + rng.range(-0.2, 0.2), rr = poi.r * rng.range(0.75, 1.1);
      const type = poi.kind === 0 ? 'crystal' : poi.kind === 1 ? 'tree' : poi.kind === 2 ? 'pillar' : 'rock';
      add(poi.x + Math.cos(b) * rr, poi.z + Math.sin(b) * rr, type === 'rock' ? rng.range(40, 70) : type === 'crystal' ? rng.range(26, 44) : rng.range(28, 40), type, type === 'pillar' ? rng.range(140, 220) : 0);
    }
  }
  // rumble bases get cover
  if (G.mode === 'rumble') for (const s of [-1, 1]) for (let j = 0; j < 6; j++) { const b = j / 6 * TAU; add(s * M.mapR * 0.78 + Math.cos(b) * 300, Math.sin(b) * 300, 34, 'pillar', 170); }
  // scatter
  const n = Math.round(M.mapR * M.mapR / 36000);
  for (let i = 0; i < n; i++) {
    const a = rng.range(0, TAU), d = Math.sqrt(rng.next()) * (M.mapR - 80);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const minHole = (M.moving ? 0 : M.h1) + 160;
    if (Math.hypot(x, z) < minHole) continue;
    if (G.pois.some(p => Math.hypot(x - p.x, z - p.z) < p.r * 0.7)) continue;
    const roll = rng.next();
    const type = roll < 0.45 ? 'rock' : roll < 0.65 ? 'crystal' : roll < 0.85 ? 'tree' : 'pillar';
    const r = type === 'rock' ? rng.range(36, 105) : type === 'crystal' ? rng.range(22, 46) : type === 'tree' ? rng.range(24, 36) : rng.range(26, 38);
    if (insideObs(x, z, r + 30)) continue;
    add(x, z, r, type, type === 'pillar' ? rng.range(120, 220) : 0);
  }
  // loot
  for (const poi of G.pois) {
    const k = rng.int(3, 5);
    for (let j = 0; j < k; j++) { const s = freeSpot(0, 40, poi.x, poi.z, poi.r * 0.7); addLoot(s.x, s.z, pickGun(rng.next), pickRarity(0.12)); G.lootSpots.push(s); }
  }
  while (G.loot.length < M.loot) { const s = freeSpot((M.moving ? M.h0 : M.h1) + 120); addLoot(s.x, s.z, pickGun(rng.next), pickRarity(M.only ? 0.15 : 0)); G.lootSpots.push(s); }
  for (const l of G.loot) if (M.only) l.r = Math.max(1, l.r);
  // starting food
  const food = M.food || M.mapR * M.mapR / 9000;
  for (let i = 0; i < food; i++) { const s = freeSpot(M.h0 + 100, 10); addShard(s.x, s.z, rand(1, 3), null, 0, 0, null); }
}

function addLoot(x, z, id, r) { const l = { x, z, id, r, t: rand(0, 9), alive: true, mesh: null }; G.loot.push(l); return l; }
function addShard(x, z, m, col, vx = 0, vz = 0, noPick = null, y = 0, vy = 0) {
  if (G.shards.length > (G.M.maxShards || 1500)) G.shards.shift();
  G.shards.push({ x, z, y, vy, vx, vz, m, r: 2.5 + Math.sqrt(m) * 2.4, col: col || S.COL.core, noPick, t: 0, spin: rand(0, 9) });
}
function burstShards(x, z, total, col, noPick, speed = 260) {
  let left = total;
  while (left > 0.3) {
    const m = Math.min(left, rand(1.5, 4)); left -= m;
    const a = rand(0, TAU), s = rand(0.3, 1) * speed;
    addShard(x + Math.cos(a) * 8, z + Math.sin(a) * 8, m, col, Math.cos(a) * s, Math.sin(a) * s, noPick);
  }
}

// ----------------------------------------------------------------------
//  zone and hole
// ----------------------------------------------------------------------
function pickNext(nr, endT) {
  const z = G.zone, M = G.M;
  const hr = M.moving ? 0 : lerp(M.h0, M.h1, clamp((endT - G.zoneStart) / G.zoneTotal, 0, 1));
  let best = null;
  for (let i = 0; i < 80; i++) {
    const a = rand(0, TAU), d = Math.sqrt(Math.random()) * Math.max(0, z.r - nr);
    const x = z.x + Math.cos(a) * d, zz = z.z + Math.sin(a) * d;
    if (Math.hypot(x, zz) + nr * 0.6 > M.mapR) continue;
    const dh = Math.hypot(x, zz) - hr;
    if (dh > nr * 0.55 + 60) return { x, z: zz };
    if (!best || dh > best.dh) best = { x, z: zz, dh };
  }
  return best || { x: z.x, z: z.z };
}
function updateZone(dt) {
  const z = G.zone; if (!z) return;
  z.timer -= dt;
  if (z.state === 'pre') { if (z.timer <= 0) { z.phase = 0; const n = pickNext(G.M.mapR * ZONE[0].r, G.t + ZONE[0].wait * G.M.tm); Object.assign(z, { nx: n.x, nz: n.z, nr: G.M.mapR * ZONE[0].r, state: 'wait', timer: ZONE[0].wait * G.M.tm, total: ZONE[0].wait * G.M.tm }); feed('The safe zone has appeared', S.COL.core); } return; }
  const ph = ZONE[z.phase];
  if (z.state === 'wait' && z.timer <= 0) { Object.assign(z, { state: 'shrink', fx: z.x, fz: z.z, fr: z.r, timer: ph.shrink * G.M.tm, total: ph.shrink * G.M.tm }); S.sfx.warn(); feed('The zone is closing', S.COL.danger); }
  else if (z.state === 'shrink') {
    const k = 1 - clamp(z.timer / z.total, 0, 1);
    z.x = lerp(z.fx, z.nx, k); z.z = lerp(z.fz, z.nz, k); z.r = lerp(z.fr, z.nr, k);
    if (z.timer <= 0 && z.phase < ZONE.length - 1) {
      z.phase++; const np = ZONE[z.phase];
      const nr = G.M.mapR * np.r; const n = pickNext(nr, G.t + (np.wait + np.shrink) * G.M.tm);
      Object.assign(z, { nx: n.x, nz: n.z, nr, state: 'wait', timer: np.wait * G.M.tm, total: np.wait * G.M.tm });
    }
  }
}
const zoneDps = () => G.zone && G.zone.phase >= 0 ? ZONE[G.zone.phase].dps * (G.mode === 'bullet' ? 1.6 : 1) : 1;
const outsideZone = (x, z) => G.zone && G.zone.state !== 'pre' && Math.hypot(x - G.zone.x, z - G.zone.z) > G.zone.r;
function gravity(x, z, k = 1) {
  const h = G.hole, dx = h.x - x, dz = h.z - z, d = Math.max(1, Math.hypot(dx, dz));
  const a = Math.min(1400, 900 * Math.pow(h.r / d, 2.6)) * k;
  return { ax: dx / d * a, az: dz / d * a, d };
}

// ----------------------------------------------------------------------
//  feed, floats, particles
// ----------------------------------------------------------------------
function feed(text, col) { G.feed.push({ text, col: col || S.COL.text, t: G.t }); if (G.feed.length > 6) G.feed.shift(); }
function floatText(x, z, txt, col, big) { if (G.floats.length < 60) G.floats.push({ x, z, txt, col, t: 0, big }); }
function puff(x, y, z, col, n, sp = 220, life = 0.6, size = 14) {
  const c = S.color(col);
  for (let i = 0; i < n && G.parts.length < 1500; i++) { const a = rand(0, TAU), u = rand(-0.3, 1), s = rand(0.3, 1) * sp; G.parts.push({ x, y, z, vx: Math.cos(a) * s, vy: u * s * 0.8, vz: Math.sin(a) * s, life, max: life, c, s: size * rand(0.6, 1.3) }); }
}
function sfxGain(x, z) {
  let best = 0;
  for (const v of views) { const d = Math.hypot(x - v.cx, z - v.cz); best = Math.max(best, clamp(1 - d / 1500, 0, 1)); }
  return best;
}

// ----------------------------------------------------------------------
//  damage
// ----------------------------------------------------------------------
function hurt(v, amount, by, how, o = {}) {
  if (!v.alive || v.state !== 'ground' || v.inv > 0 || amount <= 0 || G.over) return 0;
  amount = Math.min(amount, v.mass);
  v.mass -= amount; v.flash = 0.22; v.hurtT = 0.4;
  if (by && by !== v) { by.dmg += amount; v.lastHit = by; v.lastHitT = G.t; v.lastHow = how; }
  if (!o.noShards) burstShards(v.x, v.z, amount * 0.5, S.skin(v.skin).base, v, 240);
  if (o.float !== false && amount >= 1) floatText(v.x, v.z, Math.round(amount), by && by.human >= 0 ? S.COL.text : S.COL.danger, amount > 15);
  if (v.human >= 0) { const vw = views.find(w => w.p === v); if (vw) { vw.shake = Math.min(18, vw.shake + amount * 0.6); vw.hurt = 1; } }
  if (v.mass < MIN_MASS) kill(v, by, how);
  return amount;
}
function kill(v, by, how) {
  if (!v.alive) return;
  if ((!by || by === v) && v.lastHit && G.t - v.lastHitT < 6) by = v.lastHit;
  if (by && by.team === v.team) by = null;
  v.alive = false; v.state = 'dead'; v.deadT = G.t; v.survive = G.t; v.killer = by ? by.name : how === 'hole' ? 'the black hole' : how === 'zone' ? 'the void' : null;
  const col = S.skin(v.skin).base;
  burstShards(v.x, v.z, Math.max(0, v.mass) + 6, col, null, 340);
  for (let i = 1; i < 3; i++) if (v.guns[i]) { const a = rand(0, TAU); addLoot(v.x + Math.cos(a) * 40, v.z + Math.sin(a) * 40, v.guns[i].id, v.guns[i].r); }
  puff(v.x, v.r, v.z, col, 40, 420, 0.9, 22);
  S.sfx.pop(sfxGain(v.x, v.z));
  if (v.blob) v.blob.root.visible = false;
  const g = how === 'hole' ? 'fell into the black hole' : how === 'zone' ? 'dissolved in the void' : how === 'engulf' ? 'got swallowed' : 'popped';
  if (by) {
    by.kills++;
    if (G.mode === 'rumble') G.teamScore[by.team]++;
    const w = how === 'engulf' ? 'swallowed' : how === 'hole' ? 'pushed' : how === 'zone' ? 'outlasted' : 'popped';
    feed(`${by.name} ${w} ${v.name}${how && S.GUNS[how] ? ' · ' + S.GUNS[how].name : how === 'hole' ? ' into the hole' : ''}`, by.human >= 0 ? (by.human === 0 ? S.COL.sol : S.COL.nox) : by.team === humanTeam() ? S.COL.ally : S.COL.text);
    if (by.human >= 0) S.sfx.beep(true);
  } else feed(`${v.name} ${g}`, v.team === humanTeam() ? S.COL.danger : S.COL.muted);
  if (G.M.respawn) v.respawnT = G.t + G.M.respawn;
  else checkTeams(v.team);
}
const humanTeam = () => { const h = G.players.find(p => p.human === 0); return h ? h.team : -1; };
const alive = p => p.alive && p.state !== 'dead';
function checkTeams(team) {
  const live = new Set(G.players.filter(alive).map(p => p.team));
  if (team != null && !live.has(team) && G.teamPlace[team] == null) {
    G.teamPlace[team] = live.size + 1;
    for (const p of G.players) if (p.team === team) p.place = live.size + 1;
  }
  G.aliveTeams = live.size;
  if (live.size <= 1 && !G.over) {
    for (const t of live) { G.teamPlace[t] = 1; for (const p of G.players) if (p.team === t) { p.place = 1; if (p.alive) p.survive = G.t; } }
    finish(1.4);
    return;
  }
  // every human team is out
  const hTeams = new Set(G.players.filter(p => p.human >= 0).map(p => p.team));
  if ([...hTeams].every(t => !live.has(t)) && !G.over) finish(1.8);
}

// ----------------------------------------------------------------------
//  shooting
// ----------------------------------------------------------------------
function pay(p, c) { if (p.mass - c < MIN_MASS + 1) { if (p.human >= 0) S.sfx.dry(); return false; } p.mass -= c; p.shot += c; return true; }
function addBullet(p, ang, m, speed, gun, mul, kind, extra = {}) {
  const r = bulletR(m), cos = Math.cos(ang), sin = Math.sin(ang);
  const b = Object.assign({ x: p.x + cos * (p.r + r + 2), z: p.z + sin * (p.r + r + 2), y: 22, vx: cos * speed + p.vx * 0.25, vz: sin * speed + p.vz * 0.25,
    m, r, owner: p, team: p.team, dmg: gun.dmg * mul, life: (gun.range || 500) / speed * (gun.drag ? 1.8 : 1.15), drag: gun.drag || 0, kind, gun: gun.name, gid: p.guns[p.cur].id,
    col: S.skin(p.skin).base, age: 0, hit: null }, extra);
  if (insideObs(b.x, b.z, b.r)) { addShard(b.x - cos * r * 2, b.z - sin * r * 2, m * 0.7, b.col); return null; }
  G.bullets.push(b); return b;
}
function shoot(p, inp, dt) {
  p.cd -= dt;
  const slot = p.guns[p.cur]; if (!slot) { p.cur = 0; return; }
  const gun = S.GUNS[slot.id], rar = S.RARITY[slot.r], cm = rar.cost * (G.M.costMul || 1), mul = rar.mul;
  const ang = p.aim, g = sfxGain(p.x, p.z);
  p.beam = null;
  switch (gun.kind) {
    case 'charge':
      if (inp.fire && p.cd <= 0 && p.mass > MIN_MASS + 3) { p.charging = true; p.charge = Math.min(1, p.charge + dt / 0.9); }
      if (p.charging && !inp.fire) {
        const c = p.charge, m = lerp(gun.cost, gun.costMax, c) * cm;
        if (pay(p, m)) { addBullet(p, ang, m / cm, lerp(gun.speed, gun.speedMax, c), gun, mul, 'pellet'); S.sfx.shoot(c, g); p.squash = 0.3 + c * 0.4; }
        p.charge = 0; p.charging = false; p.cd = gun.cd;
      }
      break;
    case 'auto':
      if (inp.fire && p.cd <= 0) { p.cd = gun.cd; if (pay(p, gun.cost * cm)) { addBullet(p, ang + rand(-1, 1) * gun.spread * 0.5, gun.cost, gun.speed * rand(0.95, 1.05), gun, mul, 'pellet'); S.sfx.spray(g); p.squash = 0.12; } }
      break;
    case 'pellets':
      if (inp.fire && p.cd <= 0) { p.cd = gun.cd; if (pay(p, gun.cost * gun.pellets * cm)) { for (let k = 0; k < gun.pellets; k++) addBullet(p, ang + (k / (gun.pellets - 1) - 0.5) * gun.spread * 2 + rand(-0.05, 0.05), gun.cost, gun.speed * rand(0.85, 1.12), gun, mul, 'pellet'); S.sfx.scatter(g); p.squash = 0.4; p.ex -= Math.cos(ang) * 160; p.ez -= Math.sin(ang) * 160; } }
      break;
    case 'rail':
      if (inp.fire && p.cd <= 0) { p.cd = gun.cd; if (pay(p, gun.cost * cm)) { addBullet(p, ang, gun.cost, gun.speed, gun, mul, 'rail', { hit: new Set(), life: gun.range / gun.speed }); S.sfx.lance(g); p.squash = 0.35; puff(p.x + Math.cos(ang) * p.r, 22, p.z + Math.sin(ang) * p.r, '#bfe4ff', 10, 260, 0.3, 10); } }
      break;
    case 'lob':
      if (inp.fire && p.cd <= 0) {
        p.cd = gun.cd;
        if (pay(p, gun.cost * cm)) {
          const dist = clamp(p.aimDist || gun.range * 0.75, 90, gun.range), T = 0.45 + dist / 1000;
          const b = addBullet(p, ang, gun.cost, dist / T, gun, mul, 'lob', { life: T, T, H: 110 + dist * 0.3, blast: gun.blast, flat: gun.dmg * mul });
          if (b) { b.x = p.x + Math.cos(ang) * p.r * 0.6; b.z = p.z + Math.sin(ang) * p.r * 0.6; b.vx = Math.cos(ang) * dist / T; b.vz = Math.sin(ang) * dist / T; }
          S.sfx.lob(g); p.squash = 0.3;
        }
      }
      break;
    case 'beam':
      if (inp.fire && p.mass > MIN_MASS + 2) {
        p.mass -= gun.cost * cm * dt; p.shot += gun.cost * cm * dt;
        let best = null, bd = gun.range + 1;
        for (const q of G.players) {
          if (q === p || q.team === p.team || !alive(q) || q.state !== 'ground') continue;
          const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) - q.r;
          if (d > gun.range || d > bd) continue;
          if (Math.abs(angDiff(Math.atan2(dz, dx), ang)) > 0.32) continue;
          best = q; bd = d;
        }
        const ex = best ? best.x : p.x + Math.cos(ang) * gun.range, ez = best ? best.z : p.z + Math.sin(ang) * gun.range;
        p.beam = { x: ex, z: ez, hit: !!best };
        if (best) { const got = hurt(best, gun.dps * mul * dt, p, 'leech', { noShards: true, float: false }); p.mass += got * 0.75; }
        S.sfx.beam(g);
      }
      break;
    case 'orb':
      if (inp.fire && p.cd <= 0) {
        p.cd = gun.cd;
        if (pay(p, gun.cost * cm)) {
          const c = Math.cos(ang), s = Math.sin(ang);
          G.orbs.push({ x: p.x + c * (p.r + 20), z: p.z + s * (p.r + 20), vx: c * gun.speed, vz: s * gun.speed, life: gun.life, max: gun.life, owner: p, team: p.team, mul, gun, absorbed: gun.cost * 0.5, mesh: null });
          S.sfx.orb(g); p.squash = 0.4;
        }
      }
      break;
  }
}
function explode(b) {
  const g = sfxGain(b.x, b.z); S.sfx.explode(g);
  puff(b.x, 10, b.z, b.col, 46, 520, 0.7, 26); puff(b.x, 10, b.z, '#ffffff', 12, 300, 0.4, 30);
  for (const q of G.players) {
    if (!alive(q) || q.state !== 'ground' || q.team === b.team) continue;
    const d = Math.hypot(q.x - b.x, q.z - b.z) - q.r;
    if (d < b.blast) { const k = 1 - Math.max(0, d) / b.blast * 0.6; hurt(q, b.flat * k, b.owner, b.gid); const a = Math.atan2(q.z - b.z, q.x - b.x); q.ex += Math.cos(a) * 420 * k; q.ez += Math.sin(a) * 420 * k; }
  }
  for (const v of views) { const d = Math.hypot(v.cx - b.x, v.cz - b.z); if (d < 600) v.shake = Math.min(20, v.shake + 10 * (1 - d / 600)); }
  burstShards(b.x, b.z, b.m * 0.6, b.col, null, 200);
}

// ----------------------------------------------------------------------
//  pickups
// ----------------------------------------------------------------------
function nearLoot(p) {
  let best = null, bd = 1e9;
  for (const l of G.loot) { if (!l.alive) continue; const d = Math.hypot(l.x - p.x, l.z - p.z); if (d < p.r + 38 && d < bd) { bd = d; best = l; } }
  return best;
}
function pickup(p, l) {
  let slot = p.guns[1] ? (p.guns[2] ? (p.cur === 0 ? 1 : p.cur) : 2) : 1;
  if (G.M.only) slot = 0;
  const old = p.guns[slot];
  p.guns[slot] = { id: l.id, r: l.r }; p.cur = slot; p.charge = 0; p.charging = false; p.cd = 0.2;
  l.alive = false; if (l.mesh) { R.scene.remove(l.mesh); l.mesh = null; }
  if (old && !(G.M.only && slot === 0 && false)) { const nl = addLoot(l.x, l.z, old.id, old.r); nl.cool = G.t + 0.8; nl.coolFor = p; }
  if (G.M.lootRespawn) G.lootQueue = (G.lootQueue || []).concat([{ t: G.t + G.M.lootRespawn }]);
  if (p.human >= 0) S.sfx.gun();
}
function cycle(p) {
  for (let k = 1; k <= 3; k++) { const i = (p.cur + k) % 3; if (p.guns[i]) { if (i !== p.cur) { p.cur = i; p.charge = 0; p.charging = false; p.cd = Math.max(p.cd, 0.15); if (p.human >= 0) S.sfx.click(); } return; } }
}

// ----------------------------------------------------------------------
//  players
// ----------------------------------------------------------------------
function startGlide(p) {
  const c = G.comet;
  p.state = 'glide'; p.x = c.x; p.z = c.z; p.y = 900; p.glide = G.M.glideT || 3.6; p.vx = 0; p.vz = 0;
  if (p.blob) p.blob.root.visible = true;
  if (p.human >= 0) S.sfx.whoosh();
}
function land(p) {
  p.state = 'ground'; p.y = 0;
  p.x = clamp(p.x, -G.M.mapR, G.M.mapR); p.z = clamp(p.z, -G.M.mapR, G.M.mapR);
  const d = Math.hypot(p.x, p.z); if (d > G.M.mapR - 60) { p.x *= (G.M.mapR - 60) / d; p.z *= (G.M.mapR - 60) / d; }
  for (let i = 0; i < 8 && insideObs(p.x, p.z, p.r); i++) pushOut(p, p.r);
  const hd = Math.hypot(p.x - G.hole.x, p.z - G.hole.z);
  if (hd < G.hole.r + 120) { const a = Math.atan2(p.z - G.hole.z, p.x - G.hole.x); p.x = G.hole.x + Math.cos(a) * (G.hole.r + 140); p.z = G.hole.z + Math.sin(a) * (G.hole.r + 140); }
  p.squash = 0.8; p.inv = 0.6;
  puff(p.x, 4, p.z, S.skin(p.skin).base, 18, 300, 0.5, 18);
  if (p.human >= 0) S.sfx.land();
}
function updatePlayer(p, inp, dt) {
  const M = G.M;
  if (p.state === 'orbit') { if (inp.fireP || (p.human < 0 && G.comet.t >= p.dropAt) || G.comet.t > M.orbit * 0.97) startGlide(p); return; }
  if (p.state === 'glide') {
    const sp = M.glideSp || 650, gT = M.glideT || 3.6;
    const k = 1 - Math.exp(-4 * dt);
    p.vx += (inp.mx * sp - p.vx) * k; p.vz += (inp.mz * sp - p.vz) * k;
    p.x += p.vx * dt; p.z += p.vz * dt;
    const d = Math.hypot(p.x, p.z); if (d > M.mapR - 40) { p.x *= (M.mapR - 40) / d; p.z *= (M.mapR - 40) / d; }
    p.glide -= dt; p.y = Math.max(0, 900 * (p.glide / gT));
    if (Math.hypot(inp.mx, inp.mz) > 0.2) p.aim = Math.atan2(inp.mz, inp.mx);
    if (p.glide <= 0) land(p);
    return;
  }
  if (p.state !== 'ground') return;
  p.inv = Math.max(0, p.inv - dt);
  if (inp.aim != null) p.aim = inp.aim;
  if (inp.aimDist != null) p.aimDist = inp.aimDist;
  const sp = speedOf(p.mass) * (M.speedMul || 1) * (p.charging ? 0.82 : 1) * (p.beam ? 0.75 : 1);
  const k = 1 - Math.exp(-9 * dt);
  p.vx += (inp.mx * sp - p.vx) * k; p.vz += (inp.mz * sp - p.vz) * k;
  // dash
  p.dashCd -= dt; p.dashT -= dt;
  if (inp.dashP && p.dashCd <= 0 && p.mass > MIN_MASS + 4) {
    const ml = Math.hypot(inp.mx, inp.mz), a = ml > 0.2 ? Math.atan2(inp.mz, inp.mx) : p.aim;
    p.dvx = Math.cos(a) * 980; p.dvz = Math.sin(a) * 980; p.mass -= 2.5; p.dashCd = 1.1 * (M.dashMul || 1); p.dashT = 0.24; p.rammed = null;
    S.sfx.dash(sfxGain(p.x, p.z)); puff(p.x, 10, p.z, S.skin(p.skin).base, 10, 200, 0.4, 12);
  }
  const dd = Math.exp(-7 * dt); p.dvx *= dd; p.dvz *= dd;
  // the hole pulls
  const gv = gravity(p.x, p.z);
  p.ex += gv.ax * dt; p.ez += gv.az * dt;
  const ed = Math.exp(-1.6 * dt); p.ex *= ed; p.ez *= ed;
  p.x += (p.vx + p.dvx + p.ex) * dt; p.z += (p.vz + p.dvz + p.ez) * dt;
  // world edge
  const d = Math.hypot(p.x, p.z), lim = M.mapR - p.r;
  if (d > lim) { p.x *= lim / d; p.z *= lim / d; const nx = p.x / d, nz = p.z / d, en = p.ex * nx + p.ez * nz; if (en > 0) { p.ex -= en * nx; p.ez -= en * nz; } }
  pushOut(p, p.r);
  // horizon
  if (gv.d < G.hole.r * 0.95 + p.r * 0.25) { kill(p, null, 'hole'); return; }
  // zone
  if (outsideZone(p.x, p.z)) { p.zoneT += dt; hurt(p, zoneDps() * dt, null, 'zone', { noShards: true, float: false }); if (!p.alive) return; } else p.zoneT = 0;
  // big blobs slowly shed
  const dAt = M.decayAt || 160; if (p.mass > dAt) p.mass -= (p.mass - dAt) * 0.02 * dt;
  // swap / pick up
  if (inp.swapP) { const l = nearLoot(p); if (l && !(l.cool > G.t && l.coolFor === p)) pickup(p, l); else cycle(p); }
  shoot(p, inp, dt);
  p.r = radiusOf(p.mass); p.peak = Math.max(p.peak, p.mass);
  p.flash = Math.max(0, p.flash - dt); p.squash = Math.max(0, p.squash - dt * 2.5); p.hurtT = Math.max(0, p.hurtT - dt);
}
function interact(dt) {
  const ps = G.players;
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i]; if (!alive(a) || a.state !== 'ground') continue;
    for (let j = i + 1; j < ps.length; j++) {
      const b = ps[j]; if (!alive(b) || b.state !== 'ground') continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01, rr = a.r + b.r;
      if (d > rr + 10) continue;
      const nx = dx / d, nz = dz / d;
      if (a.team !== b.team) {
        // dash ram
        for (const [p, q] of [[a, b], [b, a]]) if (p.dashT > 0 && !p.rammed && d < rr + 4) { p.rammed = true; hurt(q, 7 + p.mass * 0.05, p, 'ram'); q.ex += (q === b ? nx : -nx) * 500; q.ez += (q === b ? nz : -nz) * 500; }
        const big = a.mass > b.mass * 1.18 ? a : b.mass > a.mass * 1.18 ? b : null;
        if (big && d < rr + 8 && a.inv <= 0 && b.inv <= 0) {
          const small = big === a ? b : a;
          const m = Math.min(small.mass, 34 * dt * (1 + big.mass / 200));
          small.mass -= m; big.mass += m * 0.85; small.flash = 0.1; small.lastHit = big; small.lastHitT = G.t;
          big.dmg += m;
          if (big.human >= 0 || small.human >= 0) S.sfx.engulf();
          if (small.mass < MIN_MASS) { small.mass = 0; kill(small, big, 'engulf'); }
          continue;
        }
      }
      if (d < rr) { const push = (rr - d) * 0.5; a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push; }
    }
  }
}
function updateBullets(dt) {
  const keep = [];
  for (const b of G.bullets) {
    b.age += dt; b.life -= dt;
    if (b.kind === 'lob') {
      b.x += b.vx * dt; b.z += b.vz * dt;
      const s = clamp(b.age / b.T, 0, 1); b.y = 20 + 4 * b.H * s * (1 - s);
      if (b.life <= 0) { explode(b); continue; }
      keep.push(b); continue;
    }
    const gv = gravity(b.x, b.z, 1.4); b.vx += gv.ax * dt; b.vz += gv.az * dt;
    for (const o of G.orbs) { const dx = o.x - b.x, dz = o.z - b.z, d = Math.hypot(dx, dz); if (d < o.gun.pull && o.team !== b.team) { const a = 1400 * (1 - d / o.gun.pull); b.vx += dx / d * a * dt; b.vz += dz / d * a * dt; } }
    if (b.drag) { const k = Math.exp(-b.drag * dt); b.vx *= k; b.vz *= k; }
    b.x += b.vx * dt; b.z += b.vz * dt;
    if (gv.d < G.hole.r) { G.holeEaten += b.m; continue; }
    const sp = Math.hypot(b.vx, b.vz);
    if (b.life <= 0 || (b.drag && sp < 140) || Math.hypot(b.x, b.z) > G.M.mapR + 40) { if (b.m >= 0.5 && Math.hypot(b.x, b.z) < G.M.mapR) addShard(b.x, b.z, b.m, b.col, b.vx * 0.15, b.vz * 0.15); continue; }
    const ob = nearObs(b.x, b.z, b.r, o => Math.hypot(b.x - o.x, b.z - o.z) < o.r + b.r);
    if (ob) {
      const a = Math.atan2(b.z - ob.z, b.x - ob.x);
      addShard(ob.x + Math.cos(a) * (ob.r + 8), ob.z + Math.sin(a) * (ob.r + 8), b.m * 0.8, b.col, Math.cos(a) * 60, Math.sin(a) * 60);
      puff(b.x, b.y, b.z, b.col, 5, 150, 0.3, 8); continue;
    }
    let dead = false;
    for (const q of G.players) {
      if (q.team === b.team || !alive(q) || q.state !== 'ground') continue;
      if (b.hit && b.hit.has(q)) continue;
      const d = Math.hypot(q.x - b.x, q.z - b.z);
      if (d < q.r + b.r) {
        if (q.inv > 0) { dead = true; break; }
        hurt(q, b.m * b.dmg, b.owner, b.gid);
        q.ex += b.vx / sp * (60 + b.m * 22); q.ez += b.vz / sp * (60 + b.m * 22);
        puff(b.x, b.y, b.z, b.col, 6, 200, 0.35, 10);
        S.sfx.hit(b.m, sfxGain(b.x, b.z));
        if (b.hit) { b.hit.add(q); continue; }
        dead = true; break;
      }
    }
    if (!dead) keep.push(b);
  }
  G.bullets = keep;
}
function updateOrbs(dt) {
  G.orbs = G.orbs.filter(o => {
    o.life -= dt;
    const k = Math.exp(-1.2 * dt); o.vx *= k; o.vz *= k; o.x += o.vx * dt; o.z += o.vz * dt;
    if (insideObs(o.x, o.z, 14)) { o.vx *= -0.5; o.vz *= -0.5; }
    for (const q of G.players) {
      if (!alive(q) || q.state !== 'ground' || q.team === o.team) continue;
      const dx = o.x - q.x, dz = o.z - q.z, d = Math.hypot(dx, dz) || 1;
      if (d < o.gun.pull + q.r) { const a = 900 * (1 - d / (o.gun.pull + q.r)); q.ex += dx / d * a * dt; q.ez += dz / d * a * dt; }
      if (d < 60 + q.r * 0.6) o.absorbed += hurt(q, o.gun.dps * o.mul * dt, o.owner, 'singularity', { noShards: true, float: false });
    }
    for (const s of G.shards) { const dx = o.x - s.x, dz = o.z - s.z, d = Math.hypot(dx, dz); if (d < o.gun.pull) { if (d < 22) { o.absorbed += s.m; s.m = 0; } else { s.vx += dx / d * 900 * dt; s.vz += dz / d * 900 * dt; } } }
    if (o.life <= 0) {
      burstShards(o.x, o.z, o.absorbed, S.skin(o.owner.skin).base, null, 320);
      puff(o.x, 20, o.z, '#b9a6ff', 30, 420, 0.6, 20); S.sfx.explode(sfxGain(o.x, o.z) * 0.6);
      if (o.mesh) { R.scene.remove(o.mesh); o.mesh = null; }
      return false;
    }
    return true;
  });
}
// shards live in a coarse grid so 100 players and thousands of shards stay cheap
const SC = 160;
function buildShardGrid() {
  const g = new Map();
  for (const s of G.shards) { if (s.m <= 0.01) continue; const k = gridKey(Math.floor(s.x / SC), Math.floor(s.z / SC)); let a = g.get(k); if (!a) g.set(k, a = []); a.push(s); }
  G.sgrid = g;
}
function nearShards(x, z, r, fn) {
  if (!G.sgrid) return;
  const x0 = Math.floor((x - r) / SC), x1 = Math.floor((x + r) / SC), z0 = Math.floor((z - r) / SC), z1 = Math.floor((z + r) / SC);
  for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) { const a = G.sgrid.get(gridKey(cx, cz)); if (a) for (const s of a) if (s.m > 0.01) fn(s); }
}
function updateShards(dt) {
  const keep = [];
  const hx = G.hole.x, hz = G.hole.z, hr = G.hole.r;
  for (const s of G.shards) {
    if (s.m <= 0.01) continue;
    s.t += dt;
    if (s.y > 0 || s.vy) { s.vy -= 1200 * dt; s.y += s.vy * dt; if (s.y <= 0) { s.y = 0; s.vy = 0; } }
    const dhx = hx - s.x, dhz = hz - s.z;
    if (Math.abs(dhx) < hr * 2.2 && Math.abs(dhz) < hr * 2.2) {
      const dh = Math.hypot(dhx, dhz);
      if (dh < hr) { G.holeEaten += s.m; continue; }
      if (dh < hr * 2.2) { const a = 260 * (1 - dh / (hr * 2.2)) + 30; s.vx += dhx / dh * a * dt; s.vz += dhz / dh * a * dt; }
    }
    if (s.vx || s.vz) {
      const k = Math.exp(-3 * dt); s.vx *= k; s.vz *= k;
      s.x += s.vx * dt; s.z += s.vz * dt;
      if (Math.abs(s.vx) + Math.abs(s.vz) < 0.5) { s.vx = 0; s.vz = 0; }
    }
    keep.push(s);
  }
  G.shards = keep;
  buildShardGrid();
  for (const p of G.players) {
    if (!alive(p) || p.state !== 'ground') continue;
    nearShards(p.x, p.z, p.r + 60, s => {
      if (s.y > 1 || s.t <= 0.25 || (s.noPick === p && s.t < 1.2)) return;
      const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz);
      if (d < p.r + s.r) { p.mass += s.m; s.m = 0; if (p.human >= 0) S.sfx.pickup(G.pickN = ((G.pickN || 0) + 1) % 24); }
      else if (d < p.r + 46) { s.vx += dx / d * 780 * dt; s.vz += dz / d * 780 * dt; }
    });
  }
}
// on the big map, food keeps appearing around whoever is still alive
function feedTheWorld(dt) {
  const M = G.M; if (!M.feed) return;
  const live = G.players.filter(p => alive(p) && p.state === 'ground'); if (!live.length) return;
  G.feedAcc = (G.feedAcc || 0) + dt * M.feed;
  while (G.feedAcc >= 1) {
    G.feedAcc--;
    const p = live[Math.floor(Math.random() * live.length)];
    const a = rand(0, TAU), d = rand(500, 1700), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
    if (Math.hypot(x, z) > M.mapR - 60 || Math.hypot(x - G.hole.x, z - G.hole.z) < G.hole.r + 120 || insideObs(x, z, 12)) continue;
    addShard(x, z, rand(1, 3), null);
  }
}

// ----------------------------------------------------------------------
//  bots
// ----------------------------------------------------------------------
function botInput(p, dt) {
  const B = p.bot || (p.bot = { think: 0, mode: 'wander', tx: p.x, tz: p.z, target: null, strafe: 1, strafeT: 0, err: 0, seenT: 0, charge: 0.5, prev: {}, stuck: 0, lx: p.x, lz: p.z, dash: false, swap: false });
  const sk = G.skill, M = G.M;
  const inp = { mx: 0, mz: 0, fire: false, dash: false, swap: false, aim: null, aimDist: null };
  if (p.state === 'orbit') return inp;
  if (p.state === 'glide') {
    if (B.landX == null) {
      const reach = (M.glideSp || 650) * (M.glideT || 3.6) * 0.8;
      const near = G.pois.filter(q => Math.hypot(q.x - p.x, q.z - p.z) < reach);
      const poi = near.length && Math.random() < 0.6 ? near[Math.floor(Math.random() * near.length)] : null;
      const s = poi ? freeSpot(0, 30, poi.x, poi.z, poi.r) : M.big ? freeSpot(M.h1 + 200, 40, p.x, p.z, reach) : freeSpot(M.h1 + 200);
      B.landX = s.x; B.landZ = s.z;
    }
    const dx = B.landX - p.x, dz = B.landZ - p.z, d = Math.hypot(dx, dz); if (d > 20) { inp.mx = dx / d * Math.min(1, d / 200); inp.mz = dz / d * Math.min(1, d / 200); }
    return inp;
  }
  B.think -= dt;
  if (B.think <= 0) {
    B.think = rand(0.18, 0.32);
    // stuck check
    if (Math.hypot(p.x - B.lx, p.z - B.lz) < 8 && B.mode !== 'fight') B.stuck++; else B.stuck = 0;
    B.lx = p.x; B.lz = p.z;
    let enemy = null, ed = 1e9;
    for (const q of G.players) { if (q.team === p.team || !alive(q) || q.state !== 'ground') continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < ed) { ed = d; enemy = q; } }
    const sight = 680;
    const hd = Math.hypot(p.x - G.hole.x, p.z - G.hole.z) - G.hole.r;
    const z = G.zone;
    let goal = null;
    if (hd < 240 + p.r) { const a = Math.atan2(p.z - G.hole.z, p.x - G.hole.x) + rand(-0.4, 0.4); goal = { x: p.x + Math.cos(a) * 500, z: p.z + Math.sin(a) * 500, mode: 'escape' }; }
    else if (z && z.state !== 'pre' && (Math.hypot(p.x - z.x, p.z - z.z) > z.r - 50 || (z.state === 'wait' && z.timer < 22 && Math.hypot(p.x - z.nx, p.z - z.nz) > z.nr - 40))) {
      const tx = z.state === 'wait' && z.timer < 22 ? z.nx : z.x, tz = z.state === 'wait' && z.timer < 22 ? z.nz : z.z;
      goal = { x: tx, z: tz, mode: 'zone' };
      if (enemy && ed < 380) { B.target = enemy; goal.fight = true; }
    }
    if (!goal && enemy && ed < sight) {
      if (B.target !== enemy) { B.seenT = G.t; B.target = enemy; }
      if (p.mass < 16 && enemy.mass > p.mass * 1.3) { const a = Math.atan2(p.z - enemy.z, p.x - enemy.x); goal = { x: p.x + Math.cos(a) * 400, z: p.z + Math.sin(a) * 400, mode: 'flee' }; }
      else goal = { mode: 'fight' };
    }
    if (!goal) {
      B.target = null;
      let bl = null, bv = 0;
      const val = s => s ? GUN_SCORE[s.id] + s.r * 0.9 : -1;
      const worst = Math.min(val(p.guns[1]), val(p.guns[2]));
      for (const l of G.loot) { if (!l.alive || (l.cool > G.t && l.coolFor === p)) continue; const d = Math.hypot(l.x - p.x, l.z - p.z); if (d > 650) continue; const v = GUN_SCORE[l.id] + l.r * 0.9 - worst - d / 600; if (v > bv && (G.M.only ? l.r > p.guns[0].r : true)) { bv = v; bl = l; } }
      if (bl) goal = { x: bl.x, z: bl.z, mode: 'loot', loot: bl };
    }
    if (!goal) {
      let bs = null, bd = 380;
      nearShards(p.x, p.z, 440, s => { if (s.y > 2) return; const d = Math.hypot(s.x - p.x, s.z - p.z) - s.m * 6; if (d < bd) { bd = d; bs = s; } });
      if (bs) goal = { x: bs.x, z: bs.z, mode: 'eat' };
    }
    if (!goal) {
      const lead = G.players.find(q => q.human >= 0 && q.team === p.team && alive(q) && q.state === 'ground');
      if (lead && Math.hypot(lead.x - p.x, lead.z - p.z) > 260) goal = { x: lead.x + rand(-120, 120), z: lead.z + rand(-120, 120), mode: 'follow' };
    }
    if (!goal) {
      if (B.mode !== 'wander' || Math.hypot(B.tx - p.x, B.tz - p.z) < 80 || B.stuck > 4) {
        const c = M.big ? (() => { const s = freeSpot(G.hole.r + 300, 30, p.x, p.z, 2600); if (z && z.state !== 'pre' && Math.hypot(s.x - z.x, s.z - z.z) > z.r * 0.8) return freeSpot(0, 30, lerp(p.x, z.x, 0.35), lerp(p.z, z.z, 0.35), 1500); return s; })()
          : z && z.state !== 'pre' ? freeSpot(0, 30, z.x, z.z, Math.max(100, z.r * 0.7)) : freeSpot(G.hole.r + 300);
        B.tx = c.x; B.tz = c.z;
      }
      goal = { x: B.tx, z: B.tz, mode: 'wander' };
    }
    B.mode = goal.mode; B.goal = goal;
    B.err = (Math.random() + Math.random() - 1) * sk.err;
    B.strafeT -= 0.25; if (B.strafeT <= 0) { B.strafe = Math.random() < 0.5 ? -1 : 1; B.strafeT = rand(0.8, 2.2); }
    // best gun for range
    if (B.target) {
      const d = Math.hypot(B.target.x - p.x, B.target.z - p.z);
      let bi = p.cur, bs = -1e9;
      p.guns.forEach((g, i) => { if (!g) return; const s = -Math.abs(PREF_RANGE[g.id] - d) / 200 + GUN_SCORE[g.id] + g.r * 0.5; if (s > bs) { bs = s; bi = i; } });
      B.swap = bi !== p.cur;
    } else B.swap = false;
    B.charge = rand(0.25, 1);
    B.dash = false;
    if (sk.dodge && B.target) for (const b of G.bullets) { if (b.team === p.team) continue; const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz); if (d < 260 && (dx * b.vx + dz * b.vz) / (d * (Math.hypot(b.vx, b.vz) || 1)) > 0.95 && Math.random() < sk.dodge) { B.dash = true; break; } }
    if (B.target && B.target.mass * 1.25 < p.mass && Math.hypot(B.target.x - p.x, B.target.z - p.z) < 220 && Math.random() < 0.3) B.dash = true;
  }
  const goal = B.goal || { mode: 'wander', x: p.x, z: p.z };
  let tx = goal.x, tz = goal.z;
  const tgt = B.target && alive(B.target) && B.target.state === 'ground' ? B.target : null;
  if (tgt) {
    const dx = tgt.x - p.x, dz = tgt.z - p.z, d = Math.hypot(dx, dz) || 1;
    const gun = p.guns[p.cur], pr = PREF_RANGE[gun.id];
    const spd = gun.id === 'lance' ? 2500 : gun.id === 'spray' ? 940 : 760;
    const lt = d / spd * sk.lead;
    const ax = tgt.x + tgt.vx * lt - p.x, az = tgt.z + tgt.vz * lt - p.z;
    inp.aim = Math.atan2(az, ax) + B.err; inp.aimDist = Math.hypot(ax, az);
    if (goal.mode === 'fight' || goal.fight) {
      const nx = dx / d, nz = dz / d;
      const want = d > pr + 70 ? 1 : d < pr - 70 ? -1 : 0;
      const big = tgt.mass * 1.25 < p.mass;
      tx = p.x + nx * (big ? 1 : want) * 200 - nz * B.strafe * 140; tz = p.z + nz * (big ? 1 : want) * 200 + nx * B.strafe * 140;
      if (goal.fight) { tx = (tx + goal.x) / 2; tz = (tz + goal.z) / 2; }
    }
    const ready = G.t - B.seenT > sk.react;
    const range = (S.GUNS[gun.id].range || 400) * 1.05;
    if (ready && d < range + tgt.r && (p.mass > 14 || gun.id === 'leech')) {
      if (S.GUNS[gun.id].kind === 'charge') { inp.fire = !(p.charging && p.charge >= B.charge * clamp(d / 450, 0.3, 1)); }
      else inp.fire = true;
    }
  }
  // steer with simple obstacle avoidance
  let dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
  if (d > 8) {
    dx /= d; dz /= d;
    const look = p.r + 70;
    const o = nearObs(p.x + dx * look, p.z + dz * look, p.r + 10, q => Math.hypot(p.x + dx * look - q.x, p.z + dz * look - q.z) < q.r + p.r + 6);
    if (o) { const side = (o.x - p.x) * dz - (o.z - p.z) * dx > 0 ? 1 : -1; const nx = dx + -dz * side * 1.4, nz = dz + dx * side * 1.4, m = Math.hypot(nx, nz); dx = nx / m; dz = nz / m; }
    if (B.stuck > 4) { const t0 = dx; dx = -dz; dz = t0; }
    const slow = goal.mode === 'eat' || goal.mode === 'loot' ? clamp(d / 60, 0.4, 1) : 1;
    inp.mx = dx * slow; inp.mz = dz * slow;
  }
  if (!tgt && Math.hypot(inp.mx, inp.mz) > 0.2) inp.aim = Math.atan2(inp.mz, inp.mx);
  if (goal.mode === 'loot' && goal.loot && goal.loot.alive && Math.hypot(goal.loot.x - p.x, goal.loot.z - p.z) < p.r + 34) inp.swap = !B.prev.swap;
  else if (B.swap) inp.swap = !B.prev.swap;
  inp.dash = B.dash; B.dash = false;
  // edges
  inp.fireP = inp.fire && !B.prev.fire; inp.dashP = inp.dash && !B.prev.dash; inp.swapP = inp.swap && !B.prev.swap;
  B.prev = { fire: inp.fire, dash: inp.dash, swap: inp.swap };
  if (inp.swapP) B.swap = false;
  return inp;
}

// ----------------------------------------------------------------------
//  human input
// ----------------------------------------------------------------------
let ray = null, plane = null;
const inView = (vw, x, y) => x >= vw.x && x < vw.x + vw.w && y >= vw.y && y < vw.y + vw.h;
function mouseWorld(vw) {
  if (!ray) { ray = new THREE.Raycaster(); plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -22); }
  const n = new THREE.Vector2((S.mouse.x - vw.x) / vw.w * 2 - 1, -((S.mouse.y - vw.y) / vw.h) * 2 + 1);
  ray.setFromCamera(n, vw.cam);
  const out = new THREE.Vector3(); return ray.ray.intersectPlane(plane, out) ? out : null;
}
function autoTarget(p, base, cone, range) {
  let best = null, bs = 1e9;
  for (const q of G.players) {
    if (q.team === p.team || !alive(q) || q.state !== 'ground') continue;
    const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
    if (d > range + q.r) continue;
    const da = Math.abs(angDiff(Math.atan2(dz, dx), base)); if (da > cone) continue;
    const s = d + da * 300; if (s < bs) { bs = s; best = q; }
  }
  return best;
}
function humanInput(p, vw) {
  const i = p.human;
  const kp = S.readKP(i);
  const tp = touch && S.touchOn ? touch.read(i) : null;
  let mx = kp.mx, my = kp.my;
  if (tp && tp.stick) { mx += tp.stick.x; my += tp.stick.y; }
  const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
  const tb = tp ? tp.btn : new Set();
  const prev = G.prevTouch[i] || new Set();
  const mouseOK = i === 0 && !S.touchOn && S.mouseActive() && inView(vw, S.mouse.x, S.mouse.y);
  const inp = { mx, mz: my, fire: kp.fire || tb.has('fire') || (mouseOK && S.mouse.l), dash: kp.dash || tb.has('dash') || (mouseOK && S.mouse.r), swap: kp.swap || tb.has('swap'), alt: kp.alt, aim: null, aimDist: null };
  if (tb.has('pause') && !prev.has('pause')) pause(true);
  G.prevTouch[i] = new Set(tb);
  S.edges(i, inp);
  if (p.state !== 'ground') return inp;
  if (tp && tp.aim) inp.aim = Math.atan2(tp.aim.y, tp.aim.x);
  else if (kp.pad && Math.hypot(kp.ax, kp.ay) > 0.3) inp.aim = Math.atan2(kp.ay, kp.ax);
  else if (mouseOK) { const w = mouseWorld(vw); if (w) { inp.aim = Math.atan2(w.z - p.z, w.x - p.x); inp.aimDist = Math.hypot(w.x - p.x, w.z - p.z); } }
  if (inp.aim == null || (tp && tp.aim) || (kp.pad && Math.hypot(kp.ax, kp.ay) > 0.3)) {
    const base = inp.aim != null ? inp.aim : ml > 0.15 ? Math.atan2(my, mx) : p.aim;
    const cone = inp.aim != null ? 0.22 : tp ? (inp.fire ? Math.PI : 0) : 0.5;
    const tg = cone > 0 ? autoTarget(p, base, cone, 560) : null;
    if (tg) { const d = Math.hypot(tg.x - p.x, tg.z - p.z), lt = d / 900; inp.aim = Math.atan2(tg.z + tg.vz * lt - p.z, tg.x + tg.vx * lt - p.x); inp.aimDist = d; }
    else inp.aim = base;
  }
  return inp;
}

// ----------------------------------------------------------------------
//  step
// ----------------------------------------------------------------------
function step(dt) {
  const M = G.M;
  G.t += dt;
  if (G.comet) { const c = G.comet; c.t += dt; c.a += c.w * dt; c.x = Math.cos(c.a) * c.r; c.z = Math.sin(c.a) * c.r; }
  const hp = holeAt(G.t); G.hole.x = hp.x; G.hole.z = hp.z; G.hole.r = holeR() + Math.min(60, Math.sqrt(G.holeEaten) * 0.8);
  updateZone(dt);
  for (const p of G.players) {
    if (p.state === 'dead') {
      if (M.respawn && !G.over && G.t >= p.respawnT) spawnGround(p, false);
      continue;
    }
    const vw = p.human >= 0 ? views.find(v => v.p === p) : null;
    const inp = vw ? humanInput(p, vw) : botInput(p, dt);
    updatePlayer(p, inp, dt);
  }
  // humans who are dead still read edges so a held key does not fire on respawn
  for (const vw of views) if (!alive(vw.p)) { const kp = S.readKP(vw.i); S.edges(vw.i, kp); if (touch && S.touchOn) { const tp = touch.read(vw.i); if (tp.btn.has('pause') && !(G.prevTouch[vw.i] || new Set()).has('pause')) pause(true); G.prevTouch[vw.i] = new Set(tp.btn); } }
  interact(dt);
  updateBullets(dt);
  updateOrbs(dt);
  updateShards(dt);
  feedTheWorld(dt);
  if (M.rain) { G.rainAcc += dt * 26; while (G.rainAcc >= 1) { G.rainAcc--; const s = freeSpot(M.h0 + 60, 6); const big = Math.random() < 0.05; addShard(s.x, s.z, big ? rand(6, 10) : rand(1, 3.2), S.SKINS[Math.floor(Math.random() * S.SKINS.length)].accent, 0, 0, null, rand(300, 600), -200); } }
  if (G.lootQueue) { G.lootQueue = G.lootQueue.filter(q => { if (G.t < q.t) return true; const s = G.lootSpots[Math.floor(Math.random() * G.lootSpots.length)] || freeSpot(M.h0 + 200); addLoot(s.x, s.z, pickGun(), pickRarity(G.mode === 'rumble' ? 0.05 : 0)); return false; }); }
  for (const pt of G.parts) { pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt; pt.vy -= 300 * dt; pt.vx *= 0.97; pt.vz *= 0.97; }
  G.parts = G.parts.filter(pt => pt.life > 0);
  for (const f of G.floats) f.t += dt;
  G.floats = G.floats.filter(f => f.t < 0.9);
  for (const p of G.players) if (alive(p)) p.survive = G.t;
  if (!G.over) {
    if (G.mode === 'rumble' && (G.teamScore[0] >= M.scoreTo || G.teamScore[1] >= M.scoreTo || G.t >= M.limit)) finish(1.2);
    if (G.mode === 'gorge' && G.t >= M.limit) finish(0.6);
    if (M.drop && G.t > 1 && G.aliveTeams === 0) checkTeams(null);
  }
  if (G.over && !G.shown && G.t >= G.endAt) showResults();
}
function finish(delay) { if (G.over) return; G.over = true; G.endAt = G.t + delay; }
function showResults() {
  G.shown = true;
  const hs = G.players.filter(p => p.human >= 0).sort((a, b) => a.human - b.human);
  const m = S.mode(G.mode);
  let place, title, color = S.COL.text, win = false;
  const both = f => hs.map(f).join(' · ');
  const rows = [];
  if (G.mode === 'rumble') {
    const my = hs[0].team, a = G.teamScore[my], b = G.teamScore[1 - my];
    win = a > b; place = win ? 'Win' : a === b ? 'Draw' : 'Loss'; title = win ? 'Your team ruled the horizon' : a === b ? 'Dead even' : 'The other team took it';
    rows.push(['Team pops', `${a} – ${b}`]);
  } else if (G.mode === 'gorge') {
    const rank = G.players.slice().sort((x, y) => (alive(y) ? y.mass : 0) - (alive(x) ? x.mass : 0));
    const best = Math.min(...hs.map(h => rank.indexOf(h) + 1));
    win = best === 1; place = '#' + best; title = win ? 'Biggest blob in the room' : `${rank[0].name} ate the most`;
    rows.push(['Final mass', both(h => alive(h) ? Math.round(h.mass) : 0)]);
  } else {
    const pl = Math.min(...hs.map(h => h.place || (G.aliveTeams + 1)));
    win = pl === 1; place = '#' + pl;
    const k = hs[0];
    title = win ? (G.teamSize > 1 ? 'Last party standing' : 'Last blob standing') : (k.killer ? `Popped by ${k.killer}` : 'Out of the match');
    rows.push(['Placement', `${pl} of ${G.teamCount} ${G.teamSize > 1 ? 'parties' : 'players'}`]);
  }
  if (win) color = S.COL.sol;
  if (hs.length > 1) rows.push(['', hs.map(h => h.name).join(' · ')]);
  rows.push(['Pops', both(h => h.kills)], ['Damage dealt', both(h => Math.round(h.dmg))], ['Peak mass', both(h => Math.round(h.peak))], ['Mass fired', both(h => Math.round(h.shot))], ['Time alive', both(h => S.fmtTime(h.survive))]);
  S.resultsCard.show({ eyebrow: m.name, place, title, color, rows, onAgain: () => { S.resultsCard.hide(); start(G.cfg); } });
  if (win) S.sfx.victory(); else S.sfx.defeat();
}
function pause(on) {
  if (!G || G.over && on) return;
  G.paused = on;
  if (on) S.pauseCard.show({ onResume: () => pause(false), onRestart: () => { S.pauseCard.hide(); start(G.cfg); } });
  else S.pauseCard.hide();
  S.keys.clear();
}

// ----------------------------------------------------------------------
//  scene
// ----------------------------------------------------------------------
const gunTpl = {};
const gunClone = (id, r) => { const k = id + r; if (!gunTpl[k]) gunTpl[k] = S.gunMesh(id, r); return gunTpl[k].clone(); };
function textSprite(text, size = 64) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  g.font = `900 ${size}px Unbounded, sans-serif`; const w = Math.ceil(g.measureText(text).width) + 40;
  c.width = w; c.height = size * 1.6; g.font = `900 ${size}px Unbounded, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 10; g.strokeStyle = 'rgba(10,6,20,0.85)'; g.strokeText(text, w / 2, c.height / 2); g.fillStyle = '#ede7f6'; g.fillText(text, w / 2, c.height / 2);
  const tx = new THREE.CanvasTexture(c);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, depthTest: false, fog: false }));
  sp.scale.set(w * 1.6, c.height * 1.6, 1); sp.renderOrder = 5; return sp;
}
function lootMesh(l) {
  const T = THREE;
  if (!R.lootRes) R.lootRes = S.RARITY.map(r => ({ beam: new T.MeshBasicMaterial({ color: r.col, transparent: true, opacity: 0.13, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }), ring: new T.MeshBasicMaterial({ color: r.col, transparent: true, opacity: 0.8 }) }));
  if (!R.lootGeo) R.lootGeo = { beam: new T.CylinderGeometry(3, 8, 150, 10, 1, true), ring: new T.RingGeometry(24, 29, 32) };
  const g = new T.Group();
  const gun = gunClone(l.id, l.r); gun.scale.setScalar(40); gun.position.y = 32; g.add(gun);
  const beam = new T.Mesh(R.lootGeo.beam, R.lootRes[l.r].beam); beam.position.y = 75; g.add(beam);
  const ring = new T.Mesh(R.lootGeo.ring, R.lootRes[l.r].ring); ring.rotation.x = -Math.PI / 2; ring.position.y = 1; g.add(ring);
  g.position.set(l.x, 0, l.z); g.userData.gun = gun;
  R.scene.add(g); l.mesh = g;
}
function buildScene() {
  const T = THREE, M = G.M, tx = S.tex();
  const scene = new T.Scene(); scene.background = new T.Color(0x07050d); scene.fog = new T.Fog(0x07050d, 1500, 4000);
  R = { scene };
  scene.add(new T.HemisphereLight(0xc2b2ff, 0x18122c, 0.8));
  const sun = new T.DirectionalLight(0xfff0dd, 0.95); sun.castShadow = !S.lowPower;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0012; Object.assign(sun.shadow.camera, { near: 10, far: 3000 });
  scene.add(sun); scene.add(sun.target); R.sun = sun;
  const sky = new T.Mesh(new T.SphereGeometry(10000, 40, 20), new T.MeshBasicMaterial({ map: tx.stars, side: T.BackSide, fog: false, depthWrite: false })); sky.renderOrder = -1; scene.add(sky); R.sky = sky;
  // ground with zone, grid, hole glow and map edge drawn in the shader
  R.gu = { uZone: { value: new T.Vector3(0, 0, 1e6) }, uNext: { value: new T.Vector3(0, 0, 0) }, uHole: { value: new T.Vector3(0, 0, M.h0) }, uMapR: { value: M.mapR }, uTime: { value: 0 }, uNextOn: { value: 0 }, uGridFade: { value: 1 },
    uGridC: { value: new T.Color(S.COL.grid) }, uDanger: { value: new T.Color(S.COL.danger) }, uCore: { value: new T.Color(S.COL.core) } };
  const gm = new T.MeshStandardMaterial({ color: 0x221b36, roughness: 0.92 });
  gm.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, R.gu);
    sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vWP;\nuniform vec3 uZone; uniform vec3 uNext; uniform vec3 uHole; uniform float uMapR; uniform float uTime; uniform float uNextOn; uniform float uGridFade; uniform vec3 uGridC; uniform vec3 uDanger; uniform vec3 uCore;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 wp = vWP.xz;
        vec2 gg = abs(fract(wp / 140.0) - 0.5) * 140.0;
        float gln = 1.0 - smoothstep(0.0, 2.2, min(gg.x, gg.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, uGridC, gln * 0.5 * uGridFade);
        float dhh = length(wp - uHole.xy) - uHole.z;
        diffuseColor.rgb = mix(diffuseColor.rgb, uCore, exp(-max(dhh, 0.0) / (uHole.z * 0.55)) * 0.5);`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        float dzz = length(wp - uZone.xy) - uZone.z;
        float outZ = smoothstep(0.0, 40.0, dzz);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 0.35 + uDanger * 0.16, outZ);
        gl_FragColor.rgb += uDanger * (1.0 - smoothstep(0.0, 12.0, abs(dzz))) * 0.7;
        float dnn = abs(length(wp - uNext.xy) - uNext.z);
        gl_FragColor.rgb += vec3(0.9) * (1.0 - smoothstep(0.0, 5.0, dnn)) * 0.45 * uNextOn * (0.6 + 0.4 * sin(uTime * 4.0));
        float dee = length(wp) - uMapR;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.02, 0.015, 0.04), smoothstep(-10.0, 90.0, dee));
        gl_FragColor.rgb += uCore * (1.0 - smoothstep(0.0, 6.0, abs(dee))) * 0.35;`);
  };
  const ground = new T.Mesh(new T.CircleGeometry(M.mapR + 900, 180), gm); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  // zone wall
  if (M.zone) {
    const st = tx.stripes; st.repeat.set(60, 1);
    R.wallMat = new T.MeshBasicMaterial({ map: st, color: S.COL.danger, transparent: true, opacity: 0.32, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false });
    R.wall = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 160, 1, true), R.wallMat); scene.add(R.wall);
  }
  // the hole
  R.hole = S.makeBlackHole({ jets: true, light: true, tiltX: 0.16, tiltZ: 0.1 }); scene.add(R.hole.group);
  // obstacles
  const types = {
    rock: { geo: new T.DodecahedronGeometry(1, 0), mat: new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), cols: ['#3d3456', '#463b63', '#352d4c'] },
    crystal: { geo: new T.OctahedronGeometry(1, 0), mat: new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15, metalness: 0.1, emissive: 0x2a1a55, flatShading: true, transparent: true, opacity: 0.9 }), cols: [S.COL.nox, '#4da3ff', '#5ef0c8', '#ff7eb6'] },
    pillar: { geo: new T.CylinderGeometry(1, 1.12, 1, 10), mat: new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }), cols: ['#4a3f6b', '#54487a'] },
    trunk: { geo: new T.CylinderGeometry(0.3, 0.42, 1, 8), mat: new T.MeshStandardMaterial({ color: 0x3a2d4f, roughness: 0.8 }), cols: ['#3a2d4f'] },
    canopy: { geo: new T.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat: new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, transparent: true, opacity: 0.55, emissive: 0x150a25, side: T.DoubleSide, depthWrite: false }), cols: ['#ff7eb6', '#4fd8a5', '#7cc8ff', '#ffc23d'] },
  };
  // obstacles are batched per tile so the big map only draws what is near each camera
  const TILE = 3200, tiles = new Map();
  const tileOf = o => { const k = Math.floor(o.x / TILE) + ',' + Math.floor(o.z / TILE); let t = tiles.get(k); if (!t) tiles.set(k, t = { x: (Math.floor(o.x / TILE) + 0.5) * TILE, z: (Math.floor(o.z / TILE) + 0.5) * TILE, lists: { rock: [], crystal: [], pillar: [], trunk: [], canopy: [] }, meshes: [] }); return t; };
  for (const o of G.obstacles) { const L = tileOf(o).lists; if (o.type === 'tree') { L.trunk.push(o); L.canopy.push(o); } else L[o.type].push(o); }
  const dummy = new T.Object3D(), col = new T.Color();
  R.tiles = [...tiles.values()];
  for (const tile of R.tiles) for (const k in tile.lists) {
    const L = tile.lists[k]; if (!L.length) continue; const ty = types[k];
    const im = new T.InstancedMesh(ty.geo, ty.mat, L.length); im.castShadow = !S.lowPower && k !== 'canopy'; im.receiveShadow = true;
    im.frustumCulled = false; // three r128 culls instanced meshes by the base geometry, not the instances
    L.forEach((o, i) => {
      dummy.rotation.set(0, o.rot, 0);
      if (k === 'rock') { dummy.position.set(o.x, o.r * 0.3, o.z); dummy.scale.set(o.r, o.r * 0.75, o.r); dummy.rotation.set(o.rot * 0.3, o.rot, 0); }
      else if (k === 'crystal') { dummy.position.set(o.x, o.r * 1.1, o.z); dummy.scale.set(o.r * 0.75, o.r * 2, o.r * 0.75); dummy.rotation.set(0.15 * Math.sin(o.rot), o.rot, 0.1); }
      else if (k === 'pillar') { dummy.position.set(o.x, o.h / 2, o.z); dummy.scale.set(o.r, o.h, o.r); }
      else if (k === 'trunk') { dummy.position.set(o.x, 42, o.z); dummy.scale.set(o.r, 84, o.r); }
      else { dummy.position.set(o.x, 82, o.z); dummy.scale.set(o.r * 1.7, o.r * 0.8, o.r * 1.7); }
      dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
      col.set(ty.cols[Math.floor(o.col * ty.cols.length)]); im.setColorAt(i, col);
    });
    scene.add(im); tile.meshes.push(im);
  }
  // points of interest
  R.labels = [];
  for (const p of G.pois) {
    const d = new T.Mesh(new T.CircleGeometry(p.r * 1.15, 48), new T.MeshBasicMaterial({ color: [S.COL.nox, '#ff7eb6', '#4da3ff', '#ffc23d'][p.kind], transparent: true, opacity: 0.09, depthWrite: false }));
    d.rotation.x = -Math.PI / 2; d.position.set(p.x, 0.7, p.z); scene.add(d);
    const sp = textSprite(p.name); sp.position.set(p.x, 120, p.z); scene.add(sp); R.labels.push(sp);
  }
  if (G.mode === 'rumble') for (const s of [-1, 1]) { const d = new T.Mesh(new T.RingGeometry(330, 342, 64), new T.MeshBasicMaterial({ color: s < 0 ? S.COL.ally : S.COL.danger, transparent: true, opacity: 0.6 })); d.rotation.x = -Math.PI / 2; d.position.set(s * M.mapR * 0.78, 1, 0); scene.add(d); }
  // shards and bullets
  R.shardMesh = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.1, emissive: 0x1a1426, flatShading: true }), 3000);
  R.shardMesh.frustumCulled = false; R.shardMesh.setColorAt(0, col.set('#fff')); R.shardMesh.count = 0; scene.add(R.shardMesh);
  R.bulletMesh = new T.InstancedMesh(new T.SphereGeometry(1, 12, 8), new T.MeshBasicMaterial({ color: 0xffffff }), 900);
  R.bulletMesh.frustumCulled = false; R.bulletMesh.setColorAt(0, col.set('#fff')); R.bulletMesh.count = 0; scene.add(R.bulletMesh);
  R.glow = S.makeGlow(8000); scene.add(R.glow.points);
  R.dummy = dummy; R.col = col;
  // comet
  if (G.comet) {
    R.comet = new T.Group();
    R.cometK = Math.max(1, M.mapR / 2100 * 0.4);
    R.comet.add(new T.Mesh(new T.SphereGeometry(40, 24, 16), new T.MeshBasicMaterial({ color: '#fff4dc', fog: false })));
    const halo = new T.Sprite(new T.SpriteMaterial({ map: tx.glow, color: '#ffd9a0', blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); halo.scale.setScalar(360); R.comet.add(halo);
    R.comet.scale.setScalar(R.cometK); scene.add(R.comet);
  }
  // players
  const ringGeo = new T.RingGeometry(1.12, 1.4, 40), discGeo = new T.CircleGeometry(1, 24);
  const shadowMat = new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.33, depthWrite: false });
  for (const p of G.players) {
    p.blob = S.makeBlob(S.skin(p.skin), { low: S.lowPower || (G.players.length > 8 && p.human < 0), shadow: false });
    p.blob.root.traverse(o => { if (o.isMesh && o.geometry && o.geometry.parameters && o.geometry.parameters.widthSegments >= 26) o.castShadow = !S.lowPower; });
    scene.add(p.blob.root);
    const relCol = p.human === 0 ? S.COL.sol : p.human === 1 ? S.COL.nox : p.team === humanTeam() ? S.COL.ally : S.COL.danger;
    p.ring = new T.Mesh(ringGeo, new T.MeshBasicMaterial({ color: relCol, transparent: true, opacity: p.human >= 0 || p.team === humanTeam() ? 0.9 : 0.35, depthWrite: false }));
    p.ring.rotation.x = -Math.PI / 2; scene.add(p.ring);
    p.shadow = new T.Mesh(discGeo, shadowMat); p.shadow.rotation.x = -Math.PI / 2; scene.add(p.shadow);
    p.gunKey = '';
  }
  // lob landing marker
  R.marker = new T.Mesh(new T.RingGeometry(0.9, 1, 48), new T.MeshBasicMaterial({ color: S.COL.danger, transparent: true, opacity: 0.6, depthWrite: false })); R.marker.rotation.x = -Math.PI / 2; R.marker.visible = false; scene.add(R.marker);
  R.marker2 = R.marker.clone(); R.marker2.material = R.marker.material.clone(); scene.add(R.marker2);
  R.orbGeo = new T.SphereGeometry(1, 20, 14); R.orbMat = new T.MeshBasicMaterial({ color: 0x030106 });
  R.orbHalo = new T.SpriteMaterial({ map: tx.glow, color: '#b9a6ff', blending: T.AdditiveBlending, depthWrite: false, transparent: true });
}
function disposeScene() {
  if (!R) return;
  R.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map && o.material.map !== S.tex().stars && o.material.map !== S.tex().glow && o.material.map !== S.tex().stripes && o.isSprite && R.labels.includes(o)) o.material.map.dispose(); o.material.dispose(); } });
  R = null;
}

// ----------------------------------------------------------------------
//  views and drawing
// ----------------------------------------------------------------------
function buttonsFor(vw, li) {
  const u = clamp(Math.min(vw.w, vw.h) * 0.1, 30, 58);
  return [
    { id: 'fire', fx: 0.84, fy: 0.76, r: u * 1.15, label: 'SHOOT' },
    { id: 'dash', fx: 0.63, fy: 0.88, r: u * 0.75, label: 'DASH' },
    { id: 'swap', fx: 0.9, fy: 0.5, r: u * 0.7, label: 'SWAP' },
    { id: 'pause', fx: 0.5, fy: (li.t + 24) / vw.h, r: 18, label: 'II' },
  ];
}
function localInsets(vw) {
  const ins = S.insets(), v = S.view;
  if (vw.rot) return { t: 0, b: ins.t, l: ins.r, r: ins.l };
  return { t: vw.y < 1 ? ins.t : 0, b: vw.y + vw.h >= v.h - 1 ? ins.b : 0, l: vw.x < 1 ? ins.l : 0, r: vw.x + vw.w >= v.w - 1 ? ins.r : 0 };
}
function layout() {
  if (!G) return;
  const v = S.view;
  const hs = G.players.filter(p => p.human >= 0).sort((a, b) => a.human - b.human);
  const old = views; views = [];
  if (hs.length === 1) views.push({ x: 0, y: 0, w: v.w, h: v.h, rot: false });
  else if (S.touchOn && v.h > v.w) { views.push({ x: 0, y: v.h / 2, w: v.w, h: v.h / 2, rot: false }); views.push({ x: 0, y: 0, w: v.w, h: v.h / 2, rot: true }); }
  else { views.push({ x: 0, y: 0, w: v.w / 2, h: v.h, rot: false }); views.push({ x: v.w / 2, y: 0, w: v.w / 2, h: v.h, rot: false }); }
  views.forEach((vw, i) => {
    const o = old[i] && old[i].p === hs[i] ? old[i] : null;
    Object.assign(vw, { p: hs[i], i: hs[i].human, cam: o ? o.cam : new THREE.PerspectiveCamera(46, 1, 5, 24000), cx: o ? o.cx : 0, cz: o ? o.cz : 0, D: o ? o.D : G.M.mapR * 2, shake: 0, hurt: 0 });
    vw.li = localInsets(vw);
  });
  G.touchState = S.touchOn;
  if (touch) touch.setZones(S.touchOn ? views.map(vw => ({ x: vw.x, y: vw.y, w: vw.w, h: vw.h, player: vw.i, rot: vw.rot, buttons: buttonsFor(vw, vw.li) })) : []);
}
function spectateTarget(p) {
  const mates = G.players.filter(q => q.team === p.team && alive(q) && q.state !== 'orbit');
  if (mates.length) return mates[0];
  return null;
}
function viewTarget(vw) {
  const p = vw.p, M = G.M;
  const k = Math.pow(clamp(vw.h / vw.w, 1, 2.2), 0.55) * (S.touchOn ? 1.22 : 1);
  if (p.state === 'orbit') return { x: G.comet.x * 0.45, z: G.comet.z * 0.45, D: M.mapR * 1.75 * k, label: null };
  if (p.state === 'glide') return { x: p.x, z: p.z, D: lerp(760, M.mapR * (M.big ? 0.42 : 1.1), Math.pow(p.glide / (M.glideT || 3.6), M.big ? 1.6 : 1)) * k };
  if (!alive(p)) {
    if (!M.respawn && !G.over) { const s = spectateTarget(p); if (s) { vw.spect = s; return { x: s.x, z: s.z, D: (s.state === 'glide' ? 1400 : 680 + s.r * 6) * k }; } }
    vw.spect = null;
    return { x: p.x, z: p.z, D: 900 * k };
  }
  vw.spect = null;
  return { x: p.x + Math.cos(p.aim) * 40, z: p.z + Math.sin(p.aim) * 40, D: (470 + p.r * 5.5) * k };
}
const pv3 = { v: null };
function proj(vw, x, y, z) {
  const v = pv3.v || (pv3.v = new THREE.Vector3());
  v.set(x, y, z).project(vw.cam); if (v.z > 1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2) return null;
  let sx = (v.x + 1) / 2 * vw.w, sy = (1 - v.y) / 2 * vw.h;
  if (vw.rot) { sx = vw.w - sx; sy = vw.h - sy; }
  return { x: sx, y: sy };
}
// is a point close enough to any camera to be worth drawing?
function nearView(x, z, pad, maxD = 1e9) {
  for (const v of views) { if (v.D > maxD) continue; const r = v.D * 1.9 + pad; if (Math.abs(x - v.cx) < r && Math.abs(z - v.cz) < r) return true; }
  return false;
}
function updateMeshes(dt) {
  const M = G.M, t = G.t, dm = R.dummy, col = R.col;
  // ground uniforms
  const z = G.zone;
  R.gu.uTime.value = t; R.gu.uHole.value.set(G.hole.x, G.hole.z, G.hole.r);
  if (z && z.state !== 'pre') { R.gu.uZone.value.set(z.x, z.z, z.r); R.gu.uNext.value.set(z.nx, z.nz, z.nr); R.gu.uNextOn.value = z.state === 'wait' ? 1 : 0; }
  else R.gu.uNextOn.value = z && z.state === 'pre' ? 0 : 0;
  if (R.wall) {
    const wh = M.big ? clamp((views[0] ? views[0].D : 800) * 0.3, 320, 2400) : 320;
    R.wall.visible = z.state !== 'pre' && z.r < M.mapR * 1.05; R.wall.position.set(z.x, wh / 2, z.z); R.wall.scale.set(Math.max(1, z.r), wh, Math.max(1, z.r));
    R.wallMat.map.offset.x = -t * 0.05; R.wallMat.map.repeat.x = Math.max(60, Math.round(z.r / 35));
  }
  // hole
  const danger = views.some(v => alive(v.p) && v.p.state === 'ground' && Math.hypot(v.p.x - G.hole.x, v.p.z - G.hole.z) < G.hole.r * 2.2) ? 0.6 : 0;
  R.hole.group.position.set(G.hole.x, G.hole.r * 0.55, G.hole.z); R.hole.update(t, G.hole.r, { danger, spin: 0.6, halo: 3.2 });
  // comet
  const glow = R.glow; glow.n = 0;
  if (R.comet) {
    const c = G.comet, live = G.players.some(p => p.state === 'orbit');
    R.comet.visible = live || c.t < M.orbit + 4;
    R.comet.position.set(c.x, 900, c.z);
    const cc = S.color('#ffe2b0');
    for (let i = 0; i < 40; i++) { const a = c.a - i * 0.012; glow.add(Math.cos(a) * c.r, 900, Math.sin(a) * c.r, cc, 0.5 * (1 - i / 40), 140 * R.cometK * (1 - i / 50)); }
  }
  // players
  for (const p of G.players) {
    const vis = (p.state === 'ground' || p.state === 'glide') && nearView(p.x, p.z, p.state === 'glide' ? 1200 : 300, 16000);
    p.blob.root.visible = vis; p.ring.visible = vis && p.state === 'ground'; p.shadow.visible = vis;
    if (!vis) continue;
    const gs = p.guns[p.cur], key = gs ? gs.id + gs.r : '';
    if (key !== p.gunKey) { if (p.gunObj) p.blob.hold.remove(p.gunObj); p.gunObj = null; if (gs) { p.gunObj = gunClone(gs.id, gs.r); p.gunObj.position.set(0.42, -0.12, 0.8); p.gunObj.scale.setScalar(0.8); p.blob.hold.add(p.gunObj); } p.gunKey = key; }
    if (p.gunObj) p.gunObj.visible = p.state === 'ground';
    p.blob.pose({ x: p.x, y: p.y, z: p.z, r: p.r, aim: p.aim, look: p.aim, vx: p.vx + p.dvx, vz: p.vz + p.dvz, t: t + p.id, dt, charge: p.charge, squash: p.squash, flash: p.flash,
      opacity: p.inv > 0 && p.state === 'ground' ? 0.55 + 0.3 * Math.sin(t * 22) : 1, dash: p.dashT > 0, nervous: p.mass < 15 ? 1 : 0 });
    p.ring.position.set(p.x, 1.2, p.z); p.ring.scale.setScalar(p.r);
    const hs = p.state === 'glide' ? 1 + p.y / 500 : 1;
    p.shadow.position.set(p.x, 0.9, p.z); p.shadow.scale.setScalar(p.r * 1.02 * hs); p.shadow.material.opacity = 0.33;
    const bc = S.color(S.skin(p.skin).base);
    if (p.state === 'glide') for (let i = 0; i < 6; i++) glow.add(p.x - p.vx * i * 0.02, p.y + p.r + i * 18, p.z - p.vz * i * 0.02, bc, 0.4 * (1 - i / 6), p.r * 1.4);
    if (p.dashT > 0) for (let i = 0; i < 5; i++) glow.add(p.x - p.dvx * i * 0.012, p.r * 0.8, p.z - p.dvz * i * 0.012, bc, 0.35 * (1 - i / 5), p.r * 1.3);
    if (p.beam) {
      const n = 24, cc = S.color(p.beam.hit ? '#9dff7a' : '#c9ffb0');
      for (let i = 0; i <= n; i++) { const k = i / n, wob = Math.sin(t * 30 + i) * 8 * Math.sin(k * Math.PI); const bx = lerp(p.x, p.beam.x, k), bz = lerp(p.z, p.beam.z, k); glow.add(bx + wob, 24, bz - wob, cc, 0.7, 16); }
    }
    if (p.human >= 0 && p.state === 'ground') {
      const g = S.GUNS[p.guns[p.cur].id];
      if (g.kind !== 'lob') for (let i = 0; i < 6; i++) { const d = p.r + 22 + i * 22; glow.add(p.x + Math.cos(p.aim) * d, 22, p.z + Math.sin(p.aim) * d, bc, 0.35 - i * 0.04, 9 + p.charge * 8); }
      const mk = p.human === 0 ? R.marker : R.marker2;
      mk.visible = g.kind === 'lob';
      if (mk.visible) { const dd = clamp(p.aimDist || g.range * 0.75, 90, g.range); mk.position.set(p.x + Math.cos(p.aim) * dd, 2, p.z + Math.sin(p.aim) * dd); mk.scale.setScalar(g.blast); mk.material.color.set(p.human === 0 ? S.COL.sol : S.COL.nox); }
    } else if (p.human >= 0) (p.human === 0 ? R.marker : R.marker2).visible = false;
  }
  if (!views.some(v => v.p.human === 1)) R.marker2.visible = false;
  // shards
  let n = 0;
  for (const s of G.shards) {
    if (n >= 3000) break;
    if (s.m <= 0.01 || !nearView(s.x, s.z, 60)) continue;
    dm.position.set(s.x, s.y + s.r * 0.8 + Math.sin(t * 3 + s.spin) * 1.5, s.z); dm.rotation.set(s.spin + t * 1.3, s.spin * 2 + t, 0); dm.scale.setScalar(s.r);
    dm.updateMatrix(); R.shardMesh.setMatrixAt(n, dm.matrix); R.shardMesh.setColorAt(n, S.color(s.col)); n++;
  }
  R.shardMesh.count = n; R.shardMesh.instanceMatrix.needsUpdate = true; if (R.shardMesh.instanceColor) R.shardMesh.instanceColor.needsUpdate = true;
  // bullets
  n = 0;
  dm.rotation.set(0, 0, 0);
  for (const b of G.bullets) {
    if (n >= 900) break;
    if (!nearView(b.x, b.z, 200)) continue;
    dm.position.set(b.x, b.y, b.z); dm.scale.setScalar(b.kind === 'lob' ? b.r * 1.6 : b.r); dm.updateMatrix();
    R.bulletMesh.setMatrixAt(n, dm.matrix); col.set(b.col).lerp(S.color('#ffffff'), 0.25); R.bulletMesh.setColorAt(n, col); n++;
    const bc = S.color(b.col);
    glow.add(b.x, b.y, b.z, bc, 0.5, b.r * 4);
    if (b.kind === 'rail') { const sp = Math.hypot(b.vx, b.vz) || 1; for (let i = 1; i < 14; i++) glow.add(b.x - b.vx / sp * i * 14, b.y, b.z - b.vz / sp * i * 14, S.color('#bfe4ff'), 0.6 * (1 - i / 14), 14); }
    else if (b.kind === 'lob') glow.add(b.x, 1, b.z, S.color('#000000'), 0, 0);
    else glow.add(b.x - b.vx * 0.02, b.y, b.z - b.vz * 0.02, bc, 0.25, b.r * 2.5);
  }
  R.bulletMesh.count = n; R.bulletMesh.instanceMatrix.needsUpdate = true; if (R.bulletMesh.instanceColor) R.bulletMesh.instanceColor.needsUpdate = true;
  // orbs
  for (const o of G.orbs) {
    if (!o.mesh) { o.mesh = new THREE.Group(); const core = new THREE.Mesh(R.orbGeo, R.orbMat); core.scale.setScalar(18); o.mesh.add(core); const h = new THREE.Sprite(R.orbHalo); h.scale.setScalar(160); o.mesh.add(h); R.scene.add(o.mesh); }
    const life = o.life / o.max; o.mesh.position.set(o.x, 26, o.z); o.mesh.scale.setScalar(0.6 + 0.4 * Math.sin(Math.min(1, (1 - life) * 6) * Math.PI / 2) + Math.sin(t * 20) * 0.04);
    const cc = S.color('#b9a6ff');
    for (let i = 0; i < 18; i++) { const a = i / 18 * TAU + t * 3, rr = o.gun.pull * (0.3 + 0.7 * ((t * 0.8 + i * 0.37) % 1)); glow.add(o.x + Math.cos(a) * rr * (1 - ((t * 0.8 + i * 0.37) % 1)), 20, o.z + Math.sin(a) * rr * (1 - ((t * 0.8 + i * 0.37) % 1)), cc, 0.5, 12); }
  }
  // loot
  for (const l of G.loot) {
    const near = l.alive && nearView(l.x, l.z, 400, 6000);
    if (near && !l.mesh) lootMesh(l);
    else if (!near && l.mesh) { R.scene.remove(l.mesh); l.mesh = null; }
    if (l.mesh) { l.mesh.userData.gun.rotation.y = t * 1.4 + l.t; l.mesh.userData.gun.position.y = 32 + Math.sin(t * 2 + l.t) * 6; }
  }
  if (G.loot.length > Math.max(400, M.loot * 2)) G.loot = G.loot.filter(l => l.alive);
  // particles
  for (const pt of G.parts) if (nearView(pt.x, pt.z, 100)) glow.add(pt.x, pt.y, pt.z, pt.c, pt.life / pt.max * 0.8, pt.s);
  glow.flush();
}
function render(dt) {
  const gl = S.gl(), rd = gl.renderer, v = S.view, M = G.M;
  updateMeshes(dt);
  rd.setScissorTest(true);
  for (const vw of views) {
    const tg = viewTarget(vw);
    const k = 1 - Math.exp(-7 * dt), kd = 1 - Math.exp(-2.6 * dt);
    vw.cx += (tg.x - vw.cx) * (vw.p.state === 'orbit' ? kd : k); vw.cz += (tg.z - vw.cz) * (vw.p.state === 'orbit' ? kd : k); vw.D += (tg.D - vw.D) * kd;
    vw.shake *= Math.exp(-8 * dt); vw.hurt = Math.max(0, vw.hurt - dt * 2.2);
    const sx = (Math.random() - 0.5) * vw.shake, sz = (Math.random() - 0.5) * vw.shake;
    const cam = vw.cam;
    cam.aspect = vw.w / vw.h; cam.near = clamp(vw.D * 0.01, 5, 400); cam.far = vw.D * 4 + 12000; cam.updateProjectionMatrix();
    cam.position.set(vw.cx + sx, vw.D * 0.88, vw.cz + vw.D * 0.48 + sz); cam.up.set(0, 1, 0); cam.lookAt(vw.cx + sx, 0, vw.cz - 10 + sz);
    R.sky.position.copy(cam.position); R.sky.scale.setScalar(cam.far * 0.85 / 10000);
    const reach = vw.D * 3.2 + 2600; for (const tl of R.tiles) { const on = Math.hypot(tl.x - vw.cx, tl.z - vw.cz) < reach; for (const m of tl.meshes) m.visible = on; }
    R.gu.uGridFade.value = clamp(1 - (vw.D - 2500) / 5000, 0, 1);
    if (vw.rot) cam.rotateZ(Math.PI);
    R.scene.fog.near = vw.D * 0.9; R.scene.fog.far = vw.D * 2.8 + 1000;
    R.sun.position.set(vw.cx + 350, 1100, vw.cz + 500); R.sun.target.position.set(vw.cx, 0, vw.cz); R.sun.target.updateMatrixWorld();
    const sc = R.sun.shadow.camera, ext = clamp(vw.D * 0.85, 500, 1600); if (sc.right !== ext) { sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.updateProjectionMatrix(); }
    R.sun.castShadow = !S.lowPower && vw.D < 2200;
    const lo = clamp((vw.D - 1000) / 900, 0.12, 0.95); for (const l of R.labels) { l.material.opacity = lo; const s = clamp(vw.D / 1500, 0.5, Math.max(2.2, M.mapR / 2500)); l.scale.set(l.material.map.image.width * 0.62 * s, l.material.map.image.height * 0.62 * s, 1); }
    R.glow.scale(vw.h * v.pr, cam.fov);
    rd.setViewport(vw.x, v.h - vw.y - vw.h, vw.w, vw.h); rd.setScissor(vw.x, v.h - vw.y - vw.h, vw.w, vw.h);
    rd.render(R.scene, cam);
  }
  rd.setScissorTest(false);
  drawHUD();
}

// ----------------------------------------------------------------------
//  HUD
// ----------------------------------------------------------------------
const F = (w, s) => `${w} ${s}px Unbounded, sans-serif`, FM = s => `600 ${s}px "IBM Plex Mono", monospace`, FB = (w, s) => `${w} ${s}px Manrope, sans-serif`;
function pill(g, x, y, w, h, fill, stroke) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, h / 2); else g.rect(x, y, w, h); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1.5; g.stroke(); } }
function box(g, x, y, w, h, r, fill, stroke) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1.5; g.stroke(); } }
function keyName(i, what) {
  if (S.touchOn) return { fire: 'SHOOT', swap: 'SWAP', dash: 'DASH', drop: 'DROP' }[what];
  if (S.pads[i]) return { fire: 'RT', swap: 'Y', dash: 'LB', drop: 'RT' }[what];
  if (i === 0) return { fire: 'F', swap: 'R', dash: 'G', drop: 'F' }[what];
  return { fire: '.', swap: ',', dash: '/', drop: '.' }[what];
}
function drawHUD() {
  const g = S.ui, v = S.view; if (!g) return;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  for (const vw of views) {
    g.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); g.save(); g.beginPath(); g.rect(vw.x, vw.y, vw.w, vw.h); g.clip();
    g.translate(vw.x, vw.y); if (vw.rot) { g.translate(vw.w, vw.h); g.rotate(Math.PI); }
    try { hudView(g, vw, vw.li || { t: 0, b: 0, l: 0, r: 0 }); } catch (e) { console.error(e); }
    g.restore();
  }
  g.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
  if (views.length > 1) { g.fillStyle = S.COL.ground; const a = views[1]; if (a.y === 0 && a.x > 0) g.fillRect(a.x - 1.5, 0, 3, v.h); else g.fillRect(0, v.h / 2 - 1.5, v.w, 3); }
  if (touch && S.touchOn) {
    for (let k = 0; k < touch.zones.length; k++) { const p = views[k] && views[k].p; if (p) touch.zones[k].buttons[0].label = p.state === 'orbit' ? 'DROP' : 'SHOOT'; }
    touch.draw(g, [S.COL.sol, S.COL.nox], { cooldown: (pl, id) => { const p = views.find(w => w.i === pl); if (!p || id !== 'dash') return 0; return clamp(p.p.dashCd / (1.1 * (G.M.dashMul || 1)), 0, 1); } });
  }
}
function hudView(g, vw, li) {
  const W = vw.w, H = vw.h, p = vw.p, M = G.M, small = Math.min(W, H) < 520;
  const me = p.human === 0 ? S.COL.sol : S.COL.nox;
  // world labels
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const q of G.players) {
    if (!(q.state === 'ground' || q.state === 'glide')) continue;
    const mate = q.team === p.team && !M.ffa, isMe = q === p;
    if (!mate && !isMe && Math.hypot(q.x - vw.cx, q.z - vw.cz) > vw.D * (small ? 0.45 : 0.9)) continue;
    const s = proj(vw, q.x, q.y + q.r * 2.1 + 14, q.z); if (!s) continue;
    const col = q.human === 0 ? S.COL.sol : q.human === 1 ? S.COL.nox : mate ? S.COL.ally : S.COL.danger;
    const label = isMe ? '' : (q.human >= 0 ? q.name.toUpperCase() : q.name) + (mate ? '' : '  ' + Math.round(q.mass));
    if (!label) continue;
    g.font = F(800, small ? 10 : 12); const tw = g.measureText(label).width;
    pill(g, s.x - tw / 2 - 7, s.y - 9, tw + 14, 18, S.rgba('#120f1d', 0.7), S.rgba(col, 0.8));
    g.fillStyle = mate || q.human >= 0 ? S.COL.text : '#ffd0d8'; g.fillText(label, s.x, s.y + 0.5);
  }
  for (const f of G.floats) { const s = proj(vw, f.x, 40 + f.t * 90, f.z); if (!s) continue; g.globalAlpha = 1 - f.t / 0.9; g.font = F(900, f.big ? 20 : 14); g.lineWidth = 4; g.strokeStyle = 'rgba(10,6,20,0.8)'; g.strokeText(f.txt, s.x, s.y); g.fillStyle = f.col; g.fillText(f.txt, s.x, s.y); g.globalAlpha = 1; }
  // hurt and void vignette
  const outside = alive(p) && p.state === 'ground' && outsideZone(p.x, p.z);
  const vig = Math.max(vw.hurt * 0.45, outside ? 0.3 + 0.1 * Math.sin(G.t * 6) : 0);
  if (vig > 0.01) { const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, S.rgba(S.COL.danger, vig)); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  // minimap
  const mr = clamp(Math.min(W, H) * 0.14, 48, 92), mx = W - li.r - mr - 14, my = li.t + mr + 14, s = mr / M.mapR;
  g.save();
  g.beginPath(); g.arc(mx, my, mr + 3, 0, TAU); g.fillStyle = S.rgba('#0b0816', 0.82); g.fill(); g.strokeStyle = S.COL.line; g.lineWidth = 1.5; g.stroke();
  g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.clip();
  g.fillStyle = '#1d1730'; g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill();
  const z = G.zone;
  if (z && z.state !== 'pre') {
    g.fillStyle = S.rgba(S.COL.danger, 0.28); g.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(mx + z.x * s, my + z.z * s, z.r * s, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over';
    g.fillStyle = S.rgba('#1d1730', 0); g.strokeStyle = S.COL.text; g.lineWidth = 1.5; g.beginPath(); g.arc(mx + z.x * s, my + z.z * s, z.r * s, 0, TAU); g.stroke();
    if (z.state === 'wait') { g.setLineDash([3, 3]); g.strokeStyle = '#ffffff'; g.beginPath(); g.arc(mx + z.nx * s, my + z.nz * s, Math.max(1, z.nr * s), 0, TAU); g.stroke(); g.setLineDash([]); }
  }
  const hg = g.createRadialGradient(mx + G.hole.x * s, my + G.hole.z * s, G.hole.r * s * 0.8, mx + G.hole.x * s, my + G.hole.z * s, G.hole.r * s * 2.4);
  hg.addColorStop(0, S.rgba(S.COL.core, 0.55)); hg.addColorStop(1, S.rgba(S.COL.core, 0)); g.fillStyle = hg; g.beginPath(); g.arc(mx + G.hole.x * s, my + G.hole.z * s, G.hole.r * s * 2.4, 0, TAU); g.fill();
  g.fillStyle = '#000'; g.beginPath(); g.arc(mx + G.hole.x * s, my + G.hole.z * s, Math.max(2, G.hole.r * s), 0, TAU); g.fill();
  if (mr > 66 && G.pois.length <= 10) { g.font = FB(700, 8.5); g.fillStyle = S.rgba(S.COL.text, 0.75); for (const poi of G.pois) g.fillText(poi.name, mx + poi.x * s, my + poi.z * s); }
  if (G.mode === 'rumble') for (const sd of [-1, 1]) { g.strokeStyle = sd < 0 ? S.COL.ally : S.COL.danger; g.beginPath(); g.arc(mx + sd * M.mapR * 0.78 * s, my, 330 * s, 0, TAU); g.stroke(); }
  if (G.comet && G.players.some(q => q.state === 'orbit')) { g.setLineDash([2, 4]); g.strokeStyle = S.rgba('#ffe2b0', 0.6); g.beginPath(); g.arc(mx, my, G.comet.r * s, 0, TAU); g.stroke(); g.setLineDash([]); g.fillStyle = '#fff4dc'; g.beginPath(); g.arc(mx + G.comet.x * s, my + G.comet.z * s, 3.5, 0, TAU); g.fill(); }
  for (const q of G.players) {
    if (!alive(q) || q === p || q.state === 'orbit') continue;
    if (!(q.team === p.team && !M.ffa)) continue;
    g.fillStyle = q.human === 0 ? S.COL.sol : q.human === 1 ? S.COL.nox : S.COL.ally; g.beginPath(); g.arc(mx + q.x * s, my + q.z * s, 3, 0, TAU); g.fill();
  }
  const fp = alive(p) && p.state !== 'orbit' ? p : vw.spect;
  if (fp) { g.save(); g.translate(mx + fp.x * s, my + fp.z * s); g.rotate(fp.aim); g.fillStyle = fp === p ? me : S.COL.ally; g.beginPath(); g.moveTo(7, 0); g.lineTo(-4, 4.5); g.lineTo(-2, 0); g.lineTo(-4, -4.5); g.closePath(); g.fill(); g.restore(); }
  g.restore();
  // zone / timer text under minimap
  g.textAlign = 'right'; g.textBaseline = 'top';
  let ty = my + mr + 10;
  const line = (txt, col, font) => { g.font = font || F(800, small ? 10 : 11.5); g.fillStyle = col || S.COL.text; g.fillText(txt, W - li.r - 14, ty); ty += small ? 15 : 18; };
  if (z) {
    if (z.state === 'pre') line(`Zone appears in ${S.fmtTime(z.timer)}`, S.COL.muted);
    else if (z.state === 'wait') line(`Zone closes in ${S.fmtTime(z.timer)}`);
    else line(`Zone closing ${S.fmtTime(z.timer)}`, S.COL.danger);
    if (outside) line('You are in the void', S.COL.danger);
  }
  if (M.limit) line(`${G.mode === 'gorge' ? 'Feast ends' : 'Time'} ${S.fmtTime(M.limit - G.t)}`, M.limit - G.t < 20 ? S.COL.danger : S.COL.text);
  ty += 4;
  for (const f of G.feed) { const age = G.t - f.t; if (age > 6) continue; g.globalAlpha = clamp(6 - age, 0, 1); line(f.text, f.col, FB(700, small ? 10.5 : 12)); g.globalAlpha = 1; }
  // top-left status
  g.textAlign = 'left'; g.textBaseline = 'top';
  const lx = li.l + 14; let ly = li.t + 12;
  if (G.mode === 'rumble') {
    const my2 = p.team, a = G.teamScore[my2], b = G.teamScore[1 - my2];
    g.font = F(900, small ? 18 : 24); g.fillStyle = S.COL.ally; g.fillText(String(a), lx, ly); const aw = g.measureText(String(a)).width;
    g.fillStyle = S.COL.muted; g.fillText(' · ', lx + aw, ly); const dw = g.measureText(' · ').width; g.fillStyle = S.COL.danger; g.fillText(String(b), lx + aw + dw, ly);
    ly += small ? 24 : 30; g.font = FB(700, 11); g.fillStyle = S.COL.muted; g.fillText(`FIRST TO ${M.scoreTo}`, lx, ly); ly += 18;
  } else if (G.mode === 'gorge') {
    const rank = G.players.filter(alive).sort((x, y) => y.mass - x.mass).slice(0, small ? 3 : 5);
    g.font = F(900, small ? 13 : 15); g.fillStyle = S.COL.text; g.fillText('Biggest', lx, ly); ly += small ? 19 : 22;
    rank.forEach((q, i) => { g.font = FB(700, small ? 11 : 12.5); g.fillStyle = q === p ? me : q.human >= 0 ? (q.human === 0 ? S.COL.sol : S.COL.nox) : S.COL.text; g.fillText(`${i + 1}. ${q.name}  ${Math.round(q.mass)}`, lx, ly); ly += small ? 15 : 17; });
    ly += 6;
  } else {
    const left = G.players.filter(alive).length;
    g.font = F(900, small ? 18 : 24); g.fillStyle = S.COL.text; g.fillText(`${left}`, lx, ly); const lw = g.measureText(`${left}`).width;
    g.font = FB(700, small ? 11 : 12); g.fillStyle = S.COL.muted; g.fillText(G.teamSize > 1 ? ` LEFT · ${G.aliveTeams || G.teamCount} PARTIES` : ' LEFT', lx + lw + 2, ly + (small ? 5 : 8));
    ly += small ? 24 : 30;
    g.font = FB(700, small ? 11 : 12); g.fillStyle = S.COL.text; g.fillText(`${p.kills} POPS`, lx, ly); ly += 20;
  }
  // teammates
  if (!M.ffa && G.teamSize > 1 && (!small || views.length === 1)) {
    const mates = G.players.filter(q => q.team === p.team && q !== p);
    for (const q of mates.slice(0, 6)) {
      const col = q.human === 0 ? S.COL.sol : q.human === 1 ? S.COL.nox : S.COL.ally;
      g.globalAlpha = alive(q) ? 1 : 0.4;
      g.fillStyle = col; g.beginPath(); g.arc(lx + 5, ly + 7, 4, 0, TAU); g.fill();
      g.font = FB(700, small ? 10.5 : 12); g.fillStyle = S.COL.text; const nm = q.name + (q.state === 'glide' ? ' · dropping' : q.state === 'orbit' ? ' · on comet' : !alive(q) ? ' · out' : '');
      g.fillText(nm, lx + 14, ly); ly += 14;
      if (alive(q) && q.state === 'ground') { g.fillStyle = S.COL.grid; g.fillRect(lx + 14, ly, 70, 3); g.fillStyle = col; g.fillRect(lx + 14, ly, 70 * clamp(q.mass / 120, 0, 1), 3); }
      ly += 9; g.globalAlpha = 1;
    }
  }
  // status block: mass and gun slots
  if (alive(p) && p.state === 'ground' && S.touchOn) {
    // compact status beside the SHOOT button
    const u = clamp(Math.min(W, H) * 0.1, 30, 58), fx = 0.84 * W, fy = 0.76 * H - u * 1.15 - 12;
    const sl = p.guns[p.cur], gun = S.GUNS[sl.id];
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.font = FM(small ? 18 : 22); g.fillStyle = p.mass < 14 ? S.COL.danger : S.COL.text; g.lineWidth = 4; g.strokeStyle = 'rgba(10,6,20,0.7)';
    g.strokeText(String(Math.round(p.mass)), fx, fy - 14); g.fillText(String(Math.round(p.mass)), fx, fy - 14);
    g.font = F(800, small ? 10 : 12); g.fillStyle = S.RARITY[sl.r].col; g.strokeText(gun.name, fx, fy); g.fillText(gun.name, fx, fy);
    if (p.charging) { g.fillStyle = S.COL.grid; g.fillRect(fx - 30, fy + 5, 60, 4); g.fillStyle = me; g.fillRect(fx - 30, fy + 5, 60 * p.charge, 4); }
    const others = p.guns.filter((x, i) => x && i !== p.cur).map(x => S.GUNS[x.id].name).join(' · ');
    if (others) { const su = clamp(Math.min(W, H) * 0.1, 30, 58) * 0.7; g.font = FB(700, 9.5); g.fillStyle = S.COL.muted; g.strokeText(others, 0.9 * W - 10, 0.5 * H - su - 8); g.fillText(others, 0.9 * W - 10, 0.5 * H - su - 8); }
    const l = nearLoot(p);
    g.textBaseline = 'middle';
    if (l) { const txt = `Tap SWAP · ${S.RARITY[l.r].name} ${S.GUNS[l.id].name}`; g.font = F(800, small ? 11 : 13); const tw = g.measureText(txt).width; pill(g, W / 2 - tw / 2 - 14, H * 0.62 - 14, tw + 28, 28, S.rgba('#120f1d', 0.85), S.RARITY[l.r].col); g.fillStyle = S.COL.text; g.fillText(txt, W / 2, H * 0.62 + 0.5); }
    if (p.mass < 14) { g.font = F(800, small ? 10 : 12); g.fillStyle = S.COL.danger; g.fillText('Low mass. Eat shards first', W / 2, H * 0.62 - 30); }
  } else if (alive(p) && p.state === 'ground') {
    const sw = small ? 64 : 92, sh = small ? 38 : 48, gap = 6;
    const total = sw * 3 + gap * 2 + (small ? 62 : 96) + gap;
    const bx = S.touchOn ? (W - total) / 2 : (W - total) / 2, by = S.touchOn ? li.t + 50 : H - li.b - sh - 16;
    box(g, bx, by, small ? 62 : 96, sh, 10, S.rgba('#120f1d', 0.78), S.COL.line);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = FM(small ? 16 : 22); g.fillStyle = p.mass < 14 ? S.COL.danger : S.COL.text; g.fillText(String(Math.round(p.mass)), bx + (small ? 31 : 48), by + sh * 0.42);
    g.font = FB(700, small ? 8 : 9.5); g.fillStyle = S.COL.muted; g.fillText('MASS', bx + (small ? 31 : 48), by + sh * 0.8);
    for (let i = 0; i < 3; i++) {
      const x = bx + (small ? 62 : 96) + gap + i * (sw + gap), sl = p.guns[i];
      const rc = sl ? S.RARITY[sl.r].col : S.COL.line;
      box(g, x, by, sw, sh, 10, S.rgba('#120f1d', 0.78), i === p.cur ? S.COL.text : S.rgba(rc, 0.6));
      if (sl) {
        const gun = S.GUNS[sl.id];
        g.fillStyle = S.rgba(rc, 0.18); g.fillRect(x + 3, by + sh - 6, sw - 6, 3);
        if (i === p.cur) {
          if (p.charging) { g.fillStyle = me; g.fillRect(x + 3, by + sh - 6, (sw - 6) * p.charge, 3); }
          else if (p.cd > 0 && gun.cd > 0.3) { g.fillStyle = S.COL.muted; g.fillRect(x + 3, by + sh - 6, (sw - 6) * (1 - clamp(p.cd / gun.cd, 0, 1)), 3); }
        }
        g.font = F(800, small ? 9.5 : 12); g.fillStyle = S.COL.text; g.fillText(gun.name, x + sw / 2, by + sh * 0.38);
        g.font = FB(700, small ? 8 : 9); g.fillStyle = rc; g.fillText(S.RARITY[sl.r].name.toUpperCase(), x + sw / 2, by + sh * 0.68);
      } else { g.font = FB(700, small ? 9 : 10); g.fillStyle = S.COL.muted; g.fillText('empty', x + sw / 2, by + sh / 2); }
    }
    // prompts
    const l = nearLoot(p);
    let py = S.touchOn ? H * 0.6 : by - 22;
    if (l) {
      const txt = `${keyName(p.human, 'swap')}  ·  Pick up ${S.RARITY[l.r].name} ${S.GUNS[l.id].name}`;
      g.font = F(800, small ? 11 : 13); const tw = g.measureText(txt).width;
      pill(g, W / 2 - tw / 2 - 14, py - 14, tw + 28, 28, S.rgba('#120f1d', 0.85), S.RARITY[l.r].col); g.fillStyle = S.COL.text; g.fillText(txt, W / 2, py + 0.5);
      py -= 34;
    }
    if (p.mass < 14) { g.font = F(800, small ? 10 : 12); g.fillStyle = S.COL.danger; g.fillText('Low mass. Eat shards before you shoot', W / 2, py); }
  }
  // centre messages
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const big = (t1, t2) => {
    g.font = F(900, small ? 20 : 30); g.lineWidth = 6; g.strokeStyle = 'rgba(10,6,20,0.7)'; g.strokeText(t1, W / 2, H * 0.3); g.fillStyle = S.COL.text; g.fillText(t1, W / 2, H * 0.3);
    if (t2) { g.font = FB(700, small ? 12 : 15); g.strokeText(t2, W / 2, H * 0.3 + (small ? 26 : 36)); g.fillStyle = S.COL.muted; g.fillText(t2, W / 2, H * 0.3 + (small ? 26 : 36)); }
  };
  if (p.state === 'orbit') big(`${keyName(p.human, 'drop') === 'DROP' ? 'Tap DROP' : 'Press ' + keyName(p.human, 'drop')} to jump`, `Riding the comet · auto drop in ${Math.max(0, Math.ceil(M.orbit * 0.97 - G.comet.t))}s`);
  else if (p.state === 'glide') big('Steer your landing', p.glide > (M.glideT || 3.6) - 1 ? 'Guns glow where they lie' : null);
  else if (!alive(p) && !G.over) {
    if (M.respawn) big(`Respawning in ${Math.max(0, Math.ceil(p.respawnT - G.t))}`, p.killer ? `Popped by ${p.killer}` : null);
    else if (vw.spect) big(`Spectating ${vw.spect.name}`, p.killer ? `You were popped by ${p.killer}` : null);
  }
  else if (G.t < 4 && !M.drop) big(S.mode(G.mode).name, G.mode === 'rumble' ? `First team to ${M.scoreTo} pops` : 'Biggest blob in three minutes wins');
  if (G.over && !G.shown) big(G.mode === 'rumble' || G.mode === 'gorge' ? 'Time' : (p.place === 1 ? 'Victory' : 'Eliminated'));
}

// ----------------------------------------------------------------------
//  app
// ----------------------------------------------------------------------
S.apps.royale = {
  enter(cfg) { if (!touch) touch = new S.TouchPad($('ui')); start(cfg); S.resize(); },
  exit() { if (touch) touch.setZones([]); disposeScene(); G = null; views = []; },
  onResize() { if (G) layout(); },
  onKey(code) {
    if (!G) return;
    if (S.resultsCard.open) { if (code === 'Enter' || code === 'NumpadEnter') S.resultsCard.r.onAgain(); else if (code === 'Escape') S.switchTo('lobby'); return; }
    if (code === 'Escape' || code === 'KeyP') pause(!G.paused);
    else if (code === 'KeyM') S.setMuted(!S.muted);
  },
  frame(dt) {
    if (!G) return;
    if (G.touchState !== S.touchOn) layout();
    if (S.padTapped[0].has(9) || S.padTapped[1].has(9)) { if (S.resultsCard.open) S.resultsCard.r.onAgain(); else pause(!G.paused); }
    if (!G.paused) step(dt);
    if (G) render(dt);
  },
};
window.__royale = { get G() { return G; }, get views() { return views; }, step: dt => step(dt) };
})();
