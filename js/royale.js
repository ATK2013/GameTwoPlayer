// SHED royale engine. One engine with settings per mode:
// Battle Royale, Bullet Royale, Lance Only, Wandering Hole, Horizon Rumble, Gorge,
// Blob Bomb, Crown Rush and Meteor Mayhem.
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
// Battle Royale's map: 90,000 is the ceiling. Measured with 100 bots: at 120,000 more than
// half of them die in the void even with slingshots, and the map takes about 200 MB to build.
const BIG_R = 90000;
function bigMode(R) {
  const k = R / 21000, a = k * k;
  return { mapR: R, drop: true, zone: true, mass: 60, h0: 420, h1: Math.round(1700 * Math.sqrt(k)), tm: 2.6, orbit: 46, loot: Math.round(720 * a * 0.85), pois: Math.min(240, Math.round(36 * a * 0.55)),
    glideT: 12, glideSp: Math.round(1700 * k * 1.15), maxShards: 12000, food: 8000, feed: 60, big: true, poiGap: Math.round(R * 0.087), slingGap: Math.round(R / 60), firstZone: 0.3, showers: true };
}
const MODE = {
  // the big one: 250 players on the largest map the engine can carry (see bigMode)
  royale: bigMode(BIG_R),
  bullet: { mapR: 1400, drop: true, zone: true, mass: 80, h0: 110, h1: 360, tm: 0.42, orbit: 13, loot: 55, pois: 5, startRarity: 2, dashMul: 0.5, speedMul: 1.12, pads: 8, showers: true },
  lance: { mapR: 1600, drop: true, zone: true, mass: 34, h0: 120, h1: 420, tm: 0.62, orbit: 18, loot: 45, pois: 6, only: 'lance', costMul: 0.6, pads: 8, showers: true },
  wander: { mapR: 2100, drop: true, zone: true, mass: 60, h0: 190, h1: 330, tm: 0.85, orbit: 24, loot: 95, pois: 8, moving: true, sing: 5, pads: 12, showers: true },
  rumble: { mapR: 1500, drop: false, zone: false, mass: 60, h0: 230, h1: 230, loot: 50, pois: 0, respawn: 4, scoreTo: 30, limit: 420, lootRespawn: 14, pads: 8 },
  gorge: { mapR: 1300, drop: false, zone: false, mass: 40, h0: 170, h1: 170, loot: 36, pois: 0, respawn: 3, limit: 180, rain: true, ffa: true, lootRespawn: 12, decayAt: 400, pads: 6 },
  // hot potato: one blob carries a bomb on a fuse, and touching or shooting someone hands it over
  bomb: { mapR: 1150, drop: false, zone: false, mass: 70, h0: 110, h1: 110, loot: 34, pois: 0, ffa: true, bomb: true, gunMul: 0.25, lootRespawn: 10, pads: 10 },
  // king of the hill on the move: hold the crown to score
  crown: { mapR: 1400, drop: false, zone: false, mass: 50, h0: 150, h1: 150, loot: 44, pois: 0, ffa: true, respawn: 3, crown: true, scoreTo: 45, limit: 240, lootRespawn: 12, pads: 10 },
  // the sky falls, faster and faster
  meteor: { mapR: 1500, drop: false, zone: false, mass: 55, h0: 130, h1: 130, loot: 46, pois: 3, ffa: true, meteor: true, limit: 240, lootRespawn: 12, pads: 10 },
  // a couple of blobs turn into zombies; every survivor they touch joins them
  infect: { mapR: 1350, drop: false, zone: false, mass: 60, h0: 120, h1: 120, loot: 50, pois: 3, infect: true, respawn: 5, limit: 150, lootRespawn: 10, pads: 8, noEngulf: true, noNova: true },
  // one enormous blob; pop it to become it, and only the Juggernaut scores
  jugg: { mapR: 1350, drop: false, zone: false, mass: 50, h0: 140, h1: 140, loot: 46, pois: 0, ffa: true, respawn: 3, jugg: true, pts: true, scoreTo: 12, limit: 240, lootRespawn: 12, pads: 10, noEngulf: true, decayAt: 300 },
  // stand alone in the ring to score; it moves every 35 seconds
  hill: { mapR: 1400, drop: false, zone: false, mass: 55, h0: 140, h1: 140, loot: 46, pois: 0, ffa: true, respawn: 3, hill: true, pts: true, scoreTo: 45, limit: 240, lootRespawn: 12, pads: 10 },
  // every pop hands you the next gun on the ladder
  gungame: { mapR: 1350, drop: false, zone: false, mass: 90, h0: 120, h1: 120, loot: 0, pois: 2, ffa: true, respawn: 2, gungame: true, pts: true, scoreTo: 8, limit: 300, pads: 8, noSupply: true, noNova: true, food: 260 },
  // a small platform over the void: damage makes you fly further, and the edge is a long way down
  sumo: { mapR: 950, drop: false, zone: false, mass: 45, h0: 80, h1: 210, holeGrow: 150, loot: 22, pois: 0, ffa: true, respawn: 2, lives: 3, limit: 240, sumo: true, ringOut: true, knock: 2.2, gunMul: 0.35, lootRespawn: 10, pads: 6, obsK: 0.55, noEngulf: true, noNova: true },
  // four a side, one ball, two goals. Shots and dashes move the ball
  ball: { mapR: 1150, drop: false, zone: false, mass: 55, h0: 240, h1: 240, holePos: { x: 0, z: -3200 }, loot: 24, pois: 0, respawn: 3, ball: true, teamN: 4, scoreTo: 5, limit: 300, gunMul: 0.3, lootRespawn: 14, pads: 4, obsK: 0.12, noNova: true, noSupply: true },
  // railguns, one hit pops, three lives each
  oneshot: { mapR: 1050, drop: false, zone: false, mass: 30, h0: 100, h1: 100, loot: 0, pois: 3, ffa: true, respawn: 2, lives: 3, limit: 240, oneShot: true, only: 'lance', costMul: 0.02, pads: 8, noEngulf: true, food: 200 },
  // everyone gets a target: popping yours is worth three, anyone else one
  bounty: { mapR: 1450, drop: false, zone: false, mass: 55, h0: 140, h1: 140, loot: 48, pois: 3, ffa: true, respawn: 3, bounty: true, pts: true, scoreTo: 30, limit: 240, lootRespawn: 12, pads: 10 },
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
const GUN_SCORE = { pebbler: 0, spray: 2, scatter: 2, lance: 2.2, lobber: 1.8, leech: 1.5, singularity: 2.5, horizon: 40, meteor: 40, quasar: 40, crunch: 40 };
const PREF_RANGE = { pebbler: 300, spray: 280, scatter: 130, lance: 560, lobber: 380, leech: 190, singularity: 380, horizon: 620, meteor: 560, quasar: 800, crunch: 450 };
// the black hole explodes once a match: 0.5% chance every second until it does
const NOVA_RATE = 0.005;
const MYTH = 4; // rarity index of the Mythic
// this player always spawns holding a Mythic
const isMyth = g => !!g && g.r === MYTH;
// which Mythic the black hole throws out, by each one's drop chance
function pickMythic() {
  let s = S.MYTHICS.reduce((a, k) => a + S.GUNS[k].drop, 0) * Math.random();
  for (const k of S.MYTHICS) { s -= S.GUNS[k].drop; if (s <= 0) return k; }
  return S.MYTHICS[0];
}
// loot chests: about a third of the floor loot is a closed box, and what's inside is rolled when it opens
const CHESTS = {
  chest: { name: 'Chest', col: '#d9924a', trim: '#ffd9a0', guns: 1, boost: 0.1, min: 0, mass: 14, power: 0.3, myth: 0 },
  gold: { name: 'Golden chest', col: '#ffc23d', trim: '#fff1b8', guns: 2, boost: 0.32, min: 2, mass: 28, power: 0.7, myth: 0.02 },
  supply: { name: 'Supply drop', col: '#5ff0ff', trim: '#ffffff', guns: 2, boost: 0.5, min: 3, mass: 45, power: 1, myth: 0.15 },
};
const isChest = l => !!l && !!CHESTS[l.id];
const lootName = l => isChest(l) ? CHESTS[l.id].name : `${S.RARITY[l.r].name} ${S.GUNS[l.id].name}`;
const lootCol = l => isChest(l) ? CHESTS[l.id].col : S.RARITY[l.r].col;
// power-ups come out of chests and last a little while
const POWERS = {
  shield: { name: 'Shield', col: '#7cc8ff', dur: 25, hp: 40 },
  haste: { name: 'Haste', col: '#5ef0c8', dur: 15 },
  magnet: { name: 'Magnet', col: '#ffc23d', dur: 25 },
  rapid: { name: 'Rapid fire', col: '#ff7eb6', dur: 12 },
};
const POWER_IDS = Object.keys(POWERS);
const modeIntro = M => ({ rumble: `First team to ${M.scoreTo} pops`, gorge: 'Biggest blob in three minutes wins', bomb: 'Touch or shoot someone to pass the bomb. Last blob standing wins', crown: `Grab the crown and hold it for ${M.scoreTo} seconds`, meteor: 'The sky is falling. Last blob standing wins', infect: 'Survive the outbreak until time runs out', jugg: `Pop the Juggernaut to become it. First to ${M.scoreTo} points`, hill: `Stand alone in the ring to score. First to ${M.scoreTo} seconds`, gungame: 'Every pop hands you the next gun. Finish the ladder to win', sumo: 'Knock them off the edge. Damage makes blobs fly further', ball: `Push, dash or shoot the ball into their goal. First to ${M.scoreTo}`, oneshot: 'Railguns. One hit pops. Three lives each', bounty: `Pop your target for 3, anyone else for 1. First to ${M.scoreTo}` })[G.mode] || '';
const hasPw = (p, id) => !!p.pw && p.pw.id === id;
const PAD_COL = '#ff9b3d', MET_COL = '#ff7a2f', BOMB_COL = '#ff5a3d', CROWN_COL = '#ffc23d';
const MULTI = [null, null, 'DOUBLE POP', 'TRIPLE POP', 'QUADRA POP', 'PENTA POP', 'POPOCALYPSE'];
const STREAK = { 3: 'ON A ROLL', 5: 'RAMPAGE', 7: 'UNSTOPPABLE', 10: 'GOOLIKE', 15: 'LEGENDARY BLOB', 20: 'ABSOLUTE UNIT' };
const STREAK_COL = ['#ffffff', '#ffffff', '#5ef0c8', '#4da3ff', '#b06bff', '#ff7eb6', '#ffc23d'];
// one twist per match, chosen from the seed so everyone online gets the same one
const MODS = [
  { id: 'frenzy', name: 'Loot Frenzy', desc: 'Twice the chests, and far more of them golden' },
  { id: 'speed', name: 'Speed Demons', desc: 'Everyone runs faster and dashes twice as often' },
  { id: 'glass', name: 'Glass Cannons', desc: 'Every hit does 60% more damage' },
  { id: 'hungry', name: 'Restless Hole', desc: 'The black hole is five times as likely to go supernova', need: M => !M.only },
  { id: 'storm', name: 'Supply Storm', desc: 'Supply drops fall three times as often', need: M => !!M.drop },
  { id: 'surge', name: 'Power Surge', desc: 'Every chest holds a power-up, and they last longer' },
  { id: 'heavy', name: 'Heavyweights', desc: 'Everyone starts with double mass' },
  { id: 'rain', name: 'Mass Rain', desc: 'Mass falls from the sky all match' },
];
function pickMod(M, seed) { const list = MODS.filter(m => !m.need || m.need(M)); return list[S.rng((seed ^ 0x5bd1e995) >>> 0).int(0, list.length - 1)]; }
const modIs = id => !!G.mod && G.mod.id === id;
const CHEST_VAL = { chest: 1.6, gold: 3.2, supply: 6 };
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
function gridKey(cx, cz) { return (cx + 32768) * 65536 + (cz + 32768); }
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
  if (M.holeGrow) return lerp(M.h0, M.h1, clamp(G.t / M.holeGrow, 0, 1));
  if (!M.zone) return M.h0;
  return lerp(M.h0, M.h1, clamp((G.t - G.zoneStart) / G.zoneTotal, 0, 1));
}
// after the explosion the hole collapses to a speck and grows back over 45 seconds
function holeK() {
  if (G.novaT == null) return 1;
  const k = clamp((G.t - G.novaT) / 45, 0, 1);
  return 0.12 + 0.88 * k * k * (3 - 2 * k);
}
function holeAt(t) {
  const M = G.M;
  if (M.holePos) return M.holePos;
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
  const ids = Object.keys(S.GUNS).filter(k => k !== 'pebbler' && !S.GUNS[k].mythic);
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
  const M = G.M;
  const players = [];
  const mk = (o) => { const p = Object.assign({ id: players.length, human: -1, team: 0, netId: null }, o); players.push(p); return p; };
  if (cfg.net === 'client') {
    // a joined player rebuilds the host's roster as sent
    for (const r of (Array.isArray(cfg.roster) ? cfg.roster : []).slice(0, 300)) {
      const netId = Number.isFinite(r[4]) && r[4] >= 0 ? r[4] : null;
      mk({ name: S.cleanName(r[1], 'Blob'), skin: S.SKINS.some(k => k.id === r[2]) ? r[2] : 'mint', team: r[3] | 0, netId, human: netId != null && netId === cfg.you ? 0 : -1 });
    }
    G.teamCount = Math.max(1, cfg.teamCount | 0); G.teamSize = Math.max(1, cfg.teamSize | 0);
    return players;
  }
  // people: the one or two players on this device, then anyone connected online
  const people = [...(cfg.humans || []).slice(0, 2).map(h => ({ name: h.name, skin: h.skin, human: h.idx, owner: !!h.owner && S.isOwnerName(h.name) })), ...(cfg.remotes || []).map(r => ({ name: r.name, skin: r.skin, human: -1, netId: r.netId, owner: !!r.owner }))];
  // the reserved name's perks belong to one verified player per match
  let ownerSeen = false; for (const x of people) { if (x.owner && !ownerSeen) ownerSeen = true; else x.owner = false; }
  const locals = people.filter(x => x.human >= 0).length;
  const names = (cfg.otherNames || S.botNames(Math.max(20, cfg.players || 15))).filter(n => !people.some(x => x.name === n));
  const nextName = () => names.shift() || 'Blob';
  const bot = (team, nm, skin) => mk({ name: nm || nextName(), skin: skin || S.randomSkin(), team, human: -1 });
  const total = Math.max(cfg.players || 15, people.length + 1);
  if (M.ffa) {
    people.forEach((h, i) => mk(Object.assign({ team: i }, h)));
    while (players.length < total) bot(players.length);
    G.teamCount = players.length;
  } else if (M.infect) {
    // everyone starts as a survivor; the outbreak picks the first zombies
    people.forEach(h => mk(Object.assign({ team: 0 }, h)));
    while (players.length < total) bot(0);
    G.teamCount = 2;
  } else if (G.mode === 'rumble' || M.teamN) {
    const tn = M.teamN || 7;
    people.forEach((h, i) => mk(Object.assign({ team: i < tn ? 0 : 1 }, h)));
    const pb = (cfg.partyBots || []).slice();
    while (players.filter(p => p.team === 0).length < tn) { const b = pb.shift(); bot(0, b && b.name, b && b.skin); }
    while (players.filter(p => p.team === 1).length < tn) bot(1);
    G.teamCount = 2;
  } else {
    const ts = clamp(cfg.teamSize || 1, Math.max(1, locals), 7);
    people.forEach((h, i) => mk(Object.assign({ team: Math.floor(i / ts) }, h)));
    const humanTeams = Math.ceil(people.length / ts);
    const nTeams = Math.max(2, humanTeams, Math.round(total / ts));
    const pb = (cfg.partyBots || []).slice();
    for (let t = 0; t < nTeams && players.length < Math.max(total, people.length); t++) {
      while (players.filter(p => p.team === t).length < ts && players.length < Math.max(total, people.length + 1)) { const b = t === 0 ? pb.shift() : null; bot(t, b && b.name, b && b.skin); }
    }
    G.teamCount = new Set(players.map(p => p.team)).size;
  }
  G.teamSize = M.infect ? 1 : Math.max(...Array.from({ length: G.teamCount }, (_, t) => players.filter(p => p.team === t).length));
  return players;
}

function resetPlayer(p, x, z) {
  const M = G.M;
  Object.assign(p, {
    x, z, y: 0, vy: 0, rock: null, climbT: 0, pw: null, vx: 0, vz: 0, ex: 0, ez: 0, dvx: 0, dvz: 0, mass: M.mass * (modIs('heavy') ? 2 : 1), r: radiusOf(M.mass * (modIs('heavy') ? 2 : 1)), aim: rand(0, TAU), alive: true,
    guns: [{ id: M.only || 'pebbler', r: 0 }, null, null], cur: 0, cd: 0, charge: 0, charging: false, dashCd: 0, dashT: 0, flash: 0, inv: 0,
    beam: null, lastHit: null, lastHitT: -99, lastHow: '', squash: 0, aimDist: 300, hurtT: 0, zoneT: 0, streak: 0, multi: 0, padAir: false, pct: 0,
  });
  if (M.startRarity != null) { p.guns[1] = { id: pickGun(), r: M.startRarity }; p.cur = 1; }
  if (M.respawn) { p.guns[1] = { id: pickGun(), r: 0 }; p.cur = 1; }
  if (p.owner) {
    const slot = p.guns[1] ? 2 : 1, id = pickMythic();
    p.guns[slot] = { id, r: MYTH, gift: true }; p.cur = slot;
    feed(`${p.name} spawned with the Mythic ${S.GUNS[id].name}`, S.RARITY[MYTH].col);
  }
  modeGear(p);
}

function start(cfg) {
  const M = MODE[cfg.mode] || MODE.royale;
  if (R) disposeScene();
  const net = S.net;
  if (cfg.net === 'host') { cfg.remotes = net ? net.list().map(x => ({ name: x.name, skin: x.skin, netId: x.id, owner: !!x.owner })) : []; if (!cfg.remotes.length) cfg.net = null; }
  G = { cfg, mode: cfg.mode, M, t: 0, players: [], net: cfg.net === 'host' || cfg.net === 'client' ? cfg.net : null, fxq: [], feedq: [], lootq: [], lootN: 0, bullets: [], shards: [], loot: [], orbs: [], obstacles: [], pois: [], parts: [], feed: [], floats: [],
    grid: new Map(), hole: { x: 0, z: 0, r: M.h0 }, zone: null, zoneStart: 0, zoneTotal: 1, over: false, ending: 0, paused: false, teamScore: [0, 0], skill: SKILL[clamp(cfg.skill == null ? 1 : cfg.skill, 0, 2)],
    teamPlace: {}, aliveTeams: 0, comet: null, startTime: performance.now(), rainAcc: 0, holeEaten: 0, lootSpots: [], meteors: [], metAcc: 0,
    bomb: M.bomb ? { holder: null, next: 6, round: 0, left: 0, total: 1 } : null, crown: null };
  initModes(M);
  G.seed = G.net === 'client' ? (cfg.seed >>> 0) : ((Math.random() * 4294967295) >>> 0);
  G.mod = cfg.mod === false ? null : cfg.mod && MODS.find(m => m.id === cfg.mod) || pickMod(M, G.seed);
  G.players = buildRoster(cfg);
  if (G.net === 'client' && !G.players.some(p => p.human === 0)) { G = null; setTimeout(() => S.switchTo('lobby'), 0); return; }
  for (const p of G.players) { p.kills = 0; p.dmg = 0; p.peak = M.mass; p.shot = 0; p.place = 0; p.alive = true; p.survive = 0; p.bestStreak = 0; p.crownS = 0; p.pts = 0; p.lives = M.lives || 0; p.zombie = false; p.target = null; resetPlayer(p, 0, 0); }
  buildMap();
  G.lootCap = Math.max(400, G.loot.length * 1.3);
  if (G.net === 'client') G.shards = [];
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
  if (M.crown) { const s = freeSpot(M.h0 + 320); G.crown = { x: s.x, z: s.z, holder: null, dropT: 3 }; }
  buildScene();
  layout();
  if (G.mod) G.banner = { t1: G.mod.name, t2: G.mod.desc, until: 5.2, col: S.COL.ally };
  G.supplyAt = M.drop ? M.orbit * (M.big ? 1.6 : 1.2) + 20 : 50;
  S.resetEdges();
  G.prevTouch = [new Set(), new Set()];
  G.botPrev = new Map();
  G.live = true;
  netStart();
}

function spawnGround(p, first) {
  const M = G.M;
  let s;
  if (G.mode === 'rumble' || M.ball) {
    const bx = (p.team === 0 ? -1 : 1) * M.mapR * (M.ball ? 0.42 : 0.78);
    s = freeSpot(M.h0 + 200, 80, bx, 0, M.ball ? 300 : 220);
  } else if (M.respawn && !first && !p.zombie) {
    // respawns in the arena modes: the safest of a handful of spots, away from enemies (and, in Sumo, the edge). Zombies come back anywhere
    const foes = G.players.filter(q => q !== p && alive(q) && q.state === 'ground' && (M.ffa || q.team !== p.team));
    let best = -1;
    for (let i = 0; i < 14; i++) {
      const c = freeSpot(M.h0 + 480); if (M.ringOut && Math.hypot(c.x, c.z) > M.mapR - 230) continue;
      const d = foes.length ? Math.min(...foes.map(q => Math.hypot(q.x - c.x, q.z - c.z))) : 1e9;
      if (d > best) { best = d; s = c; }
    }
    if (!s) s = freeSpot(M.h0 + 480);
  } else if (M.ringOut) { s = null; for (let i = 0; i < 20 && !s; i++) { const c = freeSpot(M.h0 + 480); if (Math.hypot(c.x, c.z) < M.mapR - 230) s = c; } s = s || freeSpot(M.h0 + 300); }
  else s = freeSpot(M.h0 + 480);
  if (!first) { const k = p.kills, d = p.dmg, pk = p.peak, sh = p.shot, bs = p.bestStreak, cs = p.crownS, pt = p.pts, lv = p.lives, tg = p.target; resetPlayer(p, s.x, s.z); Object.assign(p, { kills: k, dmg: d, peak: pk, shot: sh, bestStreak: bs, crownS: cs, pts: pt, lives: lv, target: tg }); modeGear(p); }
  else { p.x = s.x; p.z = s.z; }
  p.state = 'ground'; p.alive = true; p.inv = M.lives ? 3 : 2;
  if (p.blob) p.blob.root.visible = true;
}

// the map comes from the match seed alone, so online players can build the same one
function buildMap() {
  const orand = Math.random, rng = S.rng(G.seed);
  Math.random = rng.next;
  try { buildMapFrom(rng); } finally { Math.random = orand; }
}
function buildMapFrom(rng) {
  const M = G.M;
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
        if (G.pois.every(q => Math.hypot(q.x - x, q.z - z) > (M.poiGap || 3000))) break;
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
  const n = Math.round(M.mapR * M.mapR / 36000 * (M.obsK == null ? 1 : M.obsK));
  for (let i = 0; i < n; i++) {
    const a = rng.range(0, TAU), d = Math.sqrt(rng.next()) * (M.mapR - 80);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const minHole = (M.moving ? 0 : M.h1) + 160;
    if (Math.hypot(x, z) < minHole) continue;
    if (M.ball && (Math.abs(x) > M.mapR - 460 || Math.hypot(x, z) < 320)) continue;
    if (G.pois.some(p => Math.hypot(x - p.x, z - p.z) < p.r * 0.7)) continue;
    const roll = rng.next();
    const type = roll < 0.45 ? 'rock' : roll < 0.65 ? 'crystal' : roll < 0.85 ? 'tree' : 'pillar';
    const r = type === 'rock' ? rng.range(36, 105) : type === 'crystal' ? rng.range(22, 46) : type === 'tree' ? rng.range(24, 36) : rng.range(26, 38);
    if (insideObs(x, z, r + 30)) continue;
    add(x, z, r, type, type === 'pillar' ? rng.range(120, 220) : 0);
  }
  // slingshots: one at every landmark and thousands more across the map
  G.slings = []; G.slgrid = new Map();
  if (M.big) {
    for (const q of G.pois) addSling(q.x, q.z, q);
    const gap = M.slingGap, inner = M.h1 + 700, outer = M.mapR - 500;
    for (let gx = -outer; gx <= outer; gx += gap) for (let gz = -outer; gz <= outer; gz += gap) {
      for (let tries = 0; tries < 4; tries++) {
        const x = gx + rng.range(-0.35, 0.35) * gap, z = gz + rng.range(-0.35, 0.35) * gap, d = Math.hypot(x, z);
        if (d < inner || d > outer) break;
        if (insideObs(x, z, SLING_R + 30) || G.pois.some(q => Math.abs(q.x - x) < q.r + 200 && Math.abs(q.z - z) < q.r + 200)) continue;
        addSling(x, z, null); break;
      }
    }
  }
  // launch pads: step on one and it throws you into the air. Land on someone for a ground pound
  G.pads = []; G.pdgrid = new Map();
  if (M.big) for (const q of G.pois) for (let j = 0; j < 3; j++) {
    const a = j / 3 * TAU + rng.range(-0.3, 0.3), d = q.r * rng.range(1.3, 1.75), x = q.x + Math.cos(a) * d, z = q.z + Math.sin(a) * d;
    if (!insideObs(x, z, PAD_R + 20)) addPad(x, z);
  }
  for (let i = 0; i < (M.pads || 0); i++) { const s = freeSpot((M.moving ? M.h0 : M.h1) + 200, 40); if (!G.pads.some(q => Math.hypot(q.x - s.x, q.z - s.z) < 320)) addPad(s.x, s.z); }
  // loot: mostly guns lying in the open, with chests (golden ones mostly at landmarks) for about a third
  const frenzy = modIs('frenzy');
  const drop = (s, poi) => {
    const r = rng.next(), gold = (poi ? 0.25 : 0.07) * (frenzy ? 2.6 : 1);
    if (r < (frenzy ? 0.6 : 0.3)) addLoot(s.x, s.z, rng.next() < gold ? 'gold' : 'chest', 0);
    else addLoot(s.x, s.z, pickGun(rng.next), pickRarity(poi ? 0.12 : M.only ? 0.15 : 0));
    G.lootSpots.push(s);
  };
  for (const poi of G.pois) {
    const k = rng.int(3, 5) + (frenzy ? 2 : 0);
    for (let j = 0; j < k; j++) drop(freeSpot(0, 40, poi.x, poi.z, poi.r * 0.7), true);
  }
  const want = M.loot * (frenzy ? 2 : 1);
  while (G.loot.length < want) drop(freeSpot((M.moving ? M.h0 : M.h1) + 120), false);
  for (const l of G.loot) if (M.only && !isChest(l)) l.r = Math.max(1, l.r);
  // starting food
  const food = M.food || M.mapR * M.mapR / 9000;
  for (let i = 0; i < food; i++) { const s = freeSpot(M.h0 + 100, 10); addShard(s.x, s.z, rand(1, 3), null, 0, 0, null); }
}

function addLoot(x, z, id, r, fly = null) {
  const l = { x, z, id, r, t: rand(0, 9), alive: true, mesh: null, lid: G.lootN++, fly }; G.loot.push(l);
  if (r === MYTH) (G.mythLoots || (G.mythLoots = [])).push(l);
  if (id === 'supply') (G.supplies || (G.supplies = [])).push(l);
  lootIndex(l);
  if (G.net === 'host' && G.live) G.lootq.push(['a', l.lid, r0(x), r0(z), id, r, fly ? [r0(fly.sx), r0(fly.sz), r2(fly.T), fly.h == null ? -1 : r0(fly.h)] : 0]);
  return l;
}
// a chest pops open: guns fly out, mass spills, and maybe a power-up
function openChest(p, l) {
  const C = CHESTS[l.id];
  l.alive = false; if (l.mesh) { R.scene.remove(l.mesh); l.mesh = null; }
  if (G.net === 'host') G.lootq.push(['d', l.lid]);
  const n = C.guns, a0 = rand(0, TAU);
  for (let i = 0; i < n; i++) {
    let id, r;
    if (C.myth && !G.M.only && i === 0 && Math.random() < C.myth) { id = pickMythic(); r = MYTH; }
    else { id = pickGun(); r = clamp(Math.max(C.min + (i > 0 ? -1 : 0), pickRarity(C.boost)), 0, 3); }
    const a = a0 + i / n * TAU + rand(-0.4, 0.4), s = freeSpot(0, 20, l.x + Math.cos(a) * 70, l.z + Math.sin(a) * 70, 30);
    addLoot(s.x, s.z, id, r, { sx: l.x, sz: l.z, t0: G.t, T: 0.55, h: 70 });
    if (r === MYTH) feed(`${p.name} found a Mythic ${S.GUNS[id].name} in a ${C.name.toLowerCase()}!`, S.RARITY[MYTH].col);
  }
  burstShards(l.x, l.z, C.mass, C.col, null, 260);
  const pw = modIs('surge') ? 1 : C.power;
  if (Math.random() < pw) givePower(p, POWER_IDS[Math.floor(Math.random() * POWER_IDS.length)]);
  puff(l.x, 30, l.z, C.col, l.id === 'chest' ? 18 : 34, 380, 0.7, 18); puff(l.x, 40, l.z, C.trim, 10, 220, 0.6, 12);
  snd('chest', l.x, l.z, l.id === 'chest' ? 0 : 1);
  if (l.id === 'supply') feed(`${p.name} cracked open the supply drop`, C.col);
  if (G.M.lootRespawn) G.lootQueue = (G.lootQueue || []).concat([{ t: G.t + G.M.lootRespawn }]);
}
function givePower(p, id) {
  const P = POWERS[id], k = modIs('surge') ? 1.5 : 1;
  p.pw = { id, until: G.t + P.dur * k, hp: P.hp || 0 };
  floatText(p.x, p.z, P.name, P.col, true);
  mine(p, 'power');
}
// supply drops fall from the sky with a beam showing where they will land
function supplyDrop() {
  const M = G.M, z = G.zone;
  const live = G.players.filter(q => alive(q) && q.state === 'ground'); if (!live.length) return;
  // near somebody (a person more often than not), so the fight comes to it
  const people = live.filter(q => q.human >= 0 || q.netId != null), who = people.length && Math.random() < 0.8 ? people[Math.floor(Math.random() * people.length)] : live[Math.floor(Math.random() * live.length)];
  let c;
  if (M.big || !z || z.state === 'pre') { const a = rand(0, TAU), d = rand(500, M.big ? 1400 : Math.min(800, M.mapR * 0.4)); c = freeSpot(G.hole.r + 300, 40, who.x + Math.cos(a) * d, who.z + Math.sin(a) * d, 200); }
  else { const w = z.state === 'wait'; c = freeSpot(G.hole.r + 200, 40, w ? z.nx : z.x, w ? z.nz : z.z, Math.max(120, (w ? z.nr : z.r) * 0.7)); }
  addLoot(c.x, c.z, 'supply', 3, { sx: c.x, sz: c.z, t0: G.t, T: 7, h: -2 });
  let poi = null, pd = 3000; for (const q of G.pois) { const d = Math.hypot(q.x - c.x, q.z - c.z); if (d < pd) { pd = d; poi = q; } }
  feed(`Supply drop incoming${poi ? ' near ' + poi.name : ''}`, CHESTS.supply.col);
  snd('warn', c.x, c.z);
}
const flying = l => l.fly && G.t < l.fly.t0 + l.fly.T;
// loot lives in a coarse grid too: the big map holds over ten thousand guns
const LC = 700;
function lootIndex(l) { if (!G.lgrid) G.lgrid = new Map(); const k = gridKey(Math.floor(l.x / LC), Math.floor(l.z / LC)); let a = G.lgrid.get(k); if (!a) G.lgrid.set(k, a = []); a.push(l); }
function lootNear(x, z, r, fn) {
  if (!G.lgrid) { for (const l of G.loot) if (l.alive) fn(l); return; }
  const x0 = Math.floor((x - r) / LC), x1 = Math.floor((x + r) / LC), z0 = Math.floor((z - r) / LC), z1 = Math.floor((z + r) / LC);
  for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) { const a = G.lgrid.get(gridKey(cx, cz)); if (a) for (const l of a) if (l.alive) fn(l); }
}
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
    // on the big map the first circle stays near the middle so nobody is stranded a whole map away
    const span = z.phase <= 0 && M.firstZone ? Math.min(Math.max(0, z.r - nr), M.mapR * M.firstZone) : Math.max(0, z.r - nr);
    const a = rand(0, TAU), d = Math.sqrt(Math.random()) * span;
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
  if (z.state === 'wait' && z.timer <= 0) { Object.assign(z, { state: 'shrink', fx: z.x, fz: z.z, fr: z.r, timer: ph.shrink * G.M.tm, total: ph.shrink * G.M.tm }); S.sfx.warn(); if (G.net === 'host') G.fxq.push(['m', -1, 'warn', []]); feed('The zone is closing', S.COL.danger); }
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

// the black hole goes supernova once a match and throws out the Mythic
function rollNova(dt) {
  if (G.novaT != null || G.over || G.M.only || G.M.noNova || G.t < 1) return;
  if (Math.random() < 1 - Math.pow(1 - NOVA_RATE * (modIs('hungry') ? 5 : 1), dt)) supernova();
}
function supernova() {
  const M = G.M, h = G.hole, hx = h.x, hz = h.z, hr = h.r;
  G.novaT = G.t;
  const W = hr * 5 + 900;
  // the blast throws everyone nearby outward
  for (const q of G.players) {
    if (!alive(q) || q.state !== 'ground') continue;
    const dx = q.x - hx, dz = q.z - hz, d = Math.hypot(dx, dz) || 1;
    if (d > W) continue;
    const k = 1 - d / W;
    q.ex += dx / d * 1800 * k; q.ez += dz / d * 1800 * k;
    hurt(q, 22 * k, null, 'hole');
  }
  // everything it swallowed comes back out
  let left = Math.min(900, G.holeEaten + 60); G.holeEaten = 0;
  while (left > 0.3) { const m = Math.min(left, rand(2, 5)); left -= m; const a = rand(0, TAU), rr = hr * rand(1.05, 1.5), sp = rand(250, 1100); addShard(hx + Math.cos(a) * rr, hz + Math.sin(a) * rr, m, S.COL.core, Math.cos(a) * sp, Math.sin(a) * sp); }
  // the Mythic lands inside the safe zone where there is one, clear of the hole as it grows back
  const z = G.zone, keep = Math.max(hr, M.h1) * 1.3 + 300;
  let c = null;
  if (z && z.state !== 'pre') { const w = z.state === 'wait'; c = freeSpot(keep, 80, w ? z.nx : z.x, w ? z.nz : z.z, Math.max(150, (w ? z.nr : z.r) * 0.6)); }
  if (!c || Math.hypot(c.x - hx, c.z - hz) < keep) c = freeSpot(keep, 80, hx, hz, clamp(M.mapR * 0.3, keep + 400, 9000));
  const T = clamp(Math.hypot(c.x - hx, c.z - hz) / 1400, 1.8, 5);
  const id = pickMythic();
  addLoot(c.x, c.z, id, MYTH, { sx: hx, sz: hz, t0: G.t, T });
  let poi = null, pd = 2600; for (const q of G.pois) { const d = Math.hypot(q.x - c.x, q.z - c.z); if (d < pd) { pd = d; poi = q; } }
  feed(`Supernova! A Mythic ${S.GUNS[id].name} is falling${poi ? ' near ' + poi.name : ''}`, S.RARITY[MYTH].col);
  if (G.net === 'host') G.fxq.push(['x', r0(hx), r0(hz), r0(hr), r0(W), id]);
  novaFx(hx, hz, hr, W, id);
}
// what everyone sees and hears, on this device or mirrored online
function novaFx(x, z, hr, W, id) {
  G.boomFx = { x, z, hr, W, t0: G.t };
  G.banner = { t1: 'Supernova', t2: `The black hole dropped a Mythic ${S.GUNS[id] && S.GUNS[id].mythic ? S.GUNS[id].name : 'weapon'}`, until: G.t + 4.5 };
  S.sfx.nova();
  puff(x, hr * 0.5, z, S.COL.core, 60, 1500, 1.4, 70, true); puff(x, hr * 0.5, z, '#ffffff', 30, 900, 1, 90, true); puff(x, hr * 0.5, z, S.RARITY[MYTH].col, 30, 1200, 1.2, 60, true);
  for (const v of views) { const d = Math.hypot(v.cx - x, v.cz - z); v.shake = Math.min(26, v.shake + 26 * clamp(1 - d / (W * 3), 0.15, 1)); }
}
// every Mythic in the match: in someone's hands, on the ground or in the air
function mythAll() {
  if (G.net === 'client') return G.mythPos || [];
  const out = [];
  for (const p of G.players) if (alive(p) && p.state !== 'orbit' && p.guns.some(isMyth)) out.push({ x: p.x, z: p.z, held: p });
  if (G.mythLoots) { G.mythLoots = G.mythLoots.filter(l => l.alive); for (const l of G.mythLoots) out.push({ x: l.x, z: l.z, held: null }); }
  return out;
}

// ----------------------------------------------------------------------
//  feed, floats, particles
// ----------------------------------------------------------------------
function feed(text, col) { G.feed.push({ text, col: col || S.COL.text, t: G.t }); if (G.feed.length > 6) G.feed.shift(); if (G.net === 'host') G.feedq.push([text, col || S.COL.text]); }
function floatText(x, z, txt, col, big) { if (G.floats.length < 60) G.floats.push({ x, z, txt, col, t: 0, big }); if (G.net === 'host') G.fxq.push(['f', r0(x), r0(z), txt, col, big ? 1 : 0]); }
function puff(x, y, z, col, n, sp = 220, life = 0.6, size = 14, local = false) {
  if (G.net === 'host' && n >= 5 && !local) G.fxq.push(['p', r0(x), r0(y), r0(z), col, n, sp, life, size]);
  const c = S.color(col);
  for (let i = 0; i < n && G.parts.length < 1500; i++) { const a = rand(0, TAU), u = rand(-0.3, 1), s = rand(0.3, 1) * sp; G.parts.push({ x, y, z, vx: Math.cos(a) * s, vy: u * s * 0.8, vz: Math.sin(a) * s, life, max: life, c, s: size * rand(0.6, 1.3) }); }
}
const r0 = v => Math.round(v), r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
// a sound in the world: heard here by distance, and sent to online players
function snd(name, x, z, ...args) {
  S.sfx[name](...args, sfxGain(x, z));
  if (G.net === 'host') G.fxq.push(['s', name, r0(x), r0(z), args]);
}
// a sound only one player hears: the local human, or an online player
function mine(p, name, ...args) {
  if (p.human >= 0) S.sfx[name](...args);
  else if (G.net === 'host' && p.netId != null) G.fxq.push(['m', p.netId, name, args]);
}
function sfxGain(x, z) {
  let best = 0;
  for (const v of views) { const d = Math.hypot(x - v.cx, z - v.cz); best = Math.max(best, clamp(1 - d / 1500, 0, 1)); }
  return best;
}

// a banner everyone sees, here and online
function bannerAll(t1, t2, col, dur = 4) {
  G.banner = { t1, t2, until: G.t + dur, col };
  if (G.net === 'host') G.fxq.push(['b', t1, t2, col, dur]);
}
// big centre-screen callouts for one player: multi-pops, streaks, the bomb, the crown
function announce(p, t1, t2, col) {
  if (p.human >= 0) { const vw = views.find(w => w.p === p); if (vw) vw.ann = { t1, t2, col, t0: G.t }; }
  else if (G.net === 'host' && p.netId != null) G.fxq.push(['a', p.netId, t1, t2 || '', col]);
}
function hitMark(p) {
  if (p.human >= 0) { const vw = views.find(w => w.p === p); if (vw) vw.hitT = G.t; S.sfx.hitmark(); }
  else if (G.net === 'host' && p.netId != null && G.t - (p.hmAt || -9) > 0.08) { p.hmAt = G.t; G.fxq.push(['k', p.netId]); }
}
// a pop: count the streak and call it out
function popStreak(by, v, vs) {
  by.streak = (by.streak || 0) + 1; by.bestStreak = Math.max(by.bestStreak || 0, by.streak);
  by.multi = G.t - (by.multiT || -99) < 4.5 ? (by.multi || 0) + 1 : 1; by.multiT = G.t;
  const s = by.streak, m = by.multi;
  let t1 = null, t2 = null, lv = 0;
  if (m >= 2) { t1 = MULTI[Math.min(m, 6)]; t2 = s >= 3 ? `${s} pops in a row` : 'Keep going'; lv = Math.min(m, 6); }
  else if (STREAK[s]) { t1 = STREAK[s]; t2 = `${s} pops without dying`; lv = s >= 10 ? 6 : s >= 5 ? 4 : 2; }
  if (vs >= 5) {
    // ending someone's streak pays out
    burstShards(v.x, v.z, 10 + vs * 2, CROWN_COL, null, 300);
    feed(`SHUTDOWN · ${by.name} stopped ${v.name} at ${vs} pops`, CROWN_COL);
    if (!t1) { t1 = 'SHUTDOWN'; t2 = `Ended a ${vs} pop streak`; lv = 5; }
  }
  if (t1) { announce(by, t1, t2, STREAK_COL[lv] || '#ffffff'); mine(by, 'streak', lv); }
  if (s === 5 || s === 10 || s === 15 || s === 20) feed(`${by.name} · ${STREAK[s]} · ${s} pops`, '#ff7eb6');
}

// launch pads live in the same kind of grid as slingshots
const PAD_R = 46, PAD_POOL = 120;
function addPad(x, z) {
  const q = { x, z, i: G.pads.length }; G.pads.push(q);
  const k = gridKey(Math.floor(x / SLC), Math.floor(z / SLC)); let a = G.pdgrid.get(k); if (!a) G.pdgrid.set(k, a = []); a.push(q);
}
function padNear(x, z, r, fn) {
  if (!G.pdgrid) return;
  const x0 = Math.floor((x - r) / SLC), x1 = Math.floor((x + r) / SLC), z0 = Math.floor((z - r) / SLC), z1 = Math.floor((z + r) / SLC);
  for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) { const a = G.pdgrid.get(gridKey(cx, cz)); if (a) for (const q of a) fn(q); }
}
function padCheck(p) {
  if (!G.pads || !G.pads.length || (p.y || 0) > 0 || p.rock || G.t < (p.padAt || 0)) return;
  let hit = null; padNear(p.x, p.z, PAD_R + p.r, q => { if (!hit && Math.hypot(q.x - p.x, q.z - p.z) < PAD_R + p.r * 0.3) hit = q; });
  if (!hit) return;
  const sp = Math.hypot(p.vx, p.vz), a = sp > 40 ? Math.atan2(p.vz, p.vx) : p.aim;
  p.vy = 980; p.y = 2; p.padAir = true; p.padAt = G.t + 1.2; p.ex += Math.cos(a) * 760; p.ez += Math.sin(a) * 760; p.squash = 0.7;
  snd('bounce', p.x, p.z); puff(hit.x, 8, hit.z, PAD_COL, 18, 380, 0.5, 18);
}
// coming down from a launch pad hits everyone you land near
function slam(p) {
  const R0 = 130 + p.r;
  puff(p.x, 6, p.z, PAD_COL, 30, 520, 0.5, 20); puff(p.x, 6, p.z, S.skin(p.skin).base, 14, 300, 0.5, 18);
  snd('explode', p.x, p.z);
  for (const v of views) { const d = Math.hypot(v.cx - p.x, v.cz - p.z); if (d < 600) v.shake = Math.min(18, v.shake + 9 * (1 - d / 600)); }
  for (const q of G.players) {
    if (q === p || q.team === p.team || !alive(q) || q.state !== 'ground') continue;
    const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1;
    if (d > R0 + q.r) continue;
    const k = 1 - d / (R0 + q.r) * 0.6;
    hurt(q, (10 + p.mass * 0.06) * k, p, 'slam'); q.ex += dx / d * 620 * k * knockK(q); q.ez += dz / d * 620 * k * knockK(q);
  }
}

// meteors: a shower now and then in the royales, nonstop in Meteor Mayhem
function addMeteor(x, z) { G.meteors.push({ x, z, r: rand(85, 140), t0: G.t, T: rand(1.5, 2.1), a: rand(0, TAU) }); }
function meteorSpot() {
  const live = G.players.filter(q => alive(q) && q.state === 'ground'); if (!live.length) return null;
  const people = live.filter(q => q.human >= 0 || q.netId != null);
  const who = people.length && Math.random() < (G.M.big ? 0.85 : 0.35) ? people[Math.floor(Math.random() * people.length)] : live[Math.floor(Math.random() * live.length)];
  const a = rand(0, TAU), d = Math.sqrt(Math.random()) * 420, x = who.x + Math.cos(a) * d + who.vx * 0.7, z = who.z + Math.sin(a) * d + who.vz * 0.7;
  if (Math.hypot(x, z) > G.M.mapR - 40 || Math.hypot(x - G.hole.x, z - G.hole.z) < G.hole.r + 40) return null;
  return { x, z };
}
function updateMeteors(dt) {
  const M = G.M;
  let rate = 0;
  if (M.meteor && !G.over) {
    const n = G.players.filter(alive).length;
    rate = Math.min(10, 1.2 + n * 0.08 + G.t * 0.025);
  } else if (M.showers && !G.over && G.zone && G.zone.state !== 'pre') {
    if (G.showerAt == null) G.showerAt = G.t + rand(20, 45);
    if (!G.shower && G.t >= G.showerAt) { G.shower = G.t + 12; G.showerAt = G.t + rand(75, 120); bannerAll('Meteor shower', 'Watch the ground for red circles', MET_COL, 3.5); S.sfx.warn(); if (G.net === 'host') G.fxq.push(['m', -1, 'warn', []]); }
    if (G.shower && G.t < G.shower) rate = M.big ? 8 : 4;
    else G.shower = 0;
  }
  G.metAcc += dt * rate;
  while (G.metAcc >= 1) { G.metAcc--; const s = meteorSpot(); if (s) addMeteor(s.x, s.z); }
  if (!G.meteors.length) return;
  G.meteors = G.meteors.filter(m => { if (G.t < m.t0 + m.T) return true; meteorHit(m); return false; });
}
function meteorHit(m) {
  puff(m.x, 10, m.z, MET_COL, 36, 560, 0.7, 26); puff(m.x, 10, m.z, '#ffe08a', 14, 320, 0.5, 30);
  snd('meteor', m.x, m.z);
  for (const v of views) { const d = Math.hypot(v.cx - m.x, v.cz - m.z); if (d < 700) v.shake = Math.min(22, v.shake + 14 * (1 - d / 700)); }
  for (const q of G.players) {
    if (!alive(q) || q.state !== 'ground') continue;
    const dx = q.x - m.x, dz = q.z - m.z, dd = Math.hypot(dx, dz) || 1, d = dd - q.r * 0.5;
    if (d > m.r) continue;
    const k = 1 - Math.max(0, d) / m.r * 0.6;
    hurt(q, 34 * k, null, 'meteor'); q.ex += dx / dd * 700 * k; q.ez += dz / dd * 700 * k;
  }
  // every meteor is made of mass
  burstShards(m.x, m.z, G.M.meteor ? 9 : 6, MET_COL, null, 220);
}

// Blob Bomb: the fuse burns down on whoever holds it
function bombStep(dt) {
  const B = G.bomb; if (!B || G.over) return;
  if (!B.holder) {
    if (G.t >= B.next) { const live = G.players.filter(q => alive(q) && q.state === 'ground'); if (live.length >= 2) giveBomb(live[Math.floor(Math.random() * live.length)], null, true); }
    return;
  }
  const h = B.holder;
  if (!alive(h)) { B.holder = null; B.next = G.t + 1.5; return; }
  B.left -= dt;
  const sec = Math.ceil(B.left);
  if (sec !== B.lastSec && sec <= 10 && sec > 0) { B.lastSec = sec; snd('tick', h.x, h.z, sec <= 3 ? 1 : 0); }
  if (B.left <= 0) bombBoom(h);
}
function giveBomb(to, from, fresh) {
  const B = G.bomb;
  if (fresh) { B.round++; B.total = Math.max(8, 20 - B.round * 1.5); B.left = B.total; B.lastSec = null; bannerAll('Blob Bomb', `${to.name} has the bomb · ${Math.round(B.total)} second fuse`, BOMB_COL, 3); }
  B.holder = to; B.from = from; B.passT = G.t + 0.45;
  if (from) { to.lastHit = from; to.lastHitT = G.t; announce(from, 'PASSED IT', 'Now run', S.COL.ally); feed(`${from.name} passed the bomb to ${to.name}`, '#ff8a5a'); }
  else if (!fresh) feed(`${to.name} caught the bomb`, '#ff8a5a');
  announce(to, 'YOU HAVE THE BOMB', 'Touch or shoot someone to pass it', BOMB_COL);
  mine(to, 'warn'); snd('click', to.x, to.z);
  puff(to.x, to.r, to.z, BOMB_COL, 20, 300, 0.5, 16);
}
// touching or shooting someone hands the bomb over, but never straight back
function tryPass(from, to) {
  const B = G.bomb;
  if (!B || B.holder !== from || from === to || !alive(to) || to.state !== 'ground' || G.t < B.passT || G.over) return;
  if (to === B.from && G.t < B.passT + 1.2) return;
  giveBomb(to, from, false);
}
function bombBoom(h) {
  const B = G.bomb, W = 260;
  B.holder = null; B.next = G.t + 2.5;
  puff(h.x, 20, h.z, BOMB_COL, 60, 800, 0.9, 34); puff(h.x, 20, h.z, '#ffe08a', 26, 500, 0.6, 40); puff(h.x, 20, h.z, '#2a1f3d', 20, 300, 1, 40);
  snd('bomb', h.x, h.z);
  for (const v of views) { const d = Math.hypot(v.cx - h.x, v.cz - h.z); if (d < 1200) v.shake = Math.min(28, v.shake + 26 * (1 - d / 1200)); }
  for (const q of G.players) {
    if (q === h || !alive(q) || q.state !== 'ground') continue;
    const dx = q.x - h.x, dz = q.z - h.z, d = Math.hypot(dx, dz) || 1;
    if (d > W + q.r) continue;
    const k = 1 - d / (W + q.r) * 0.7;
    hurt(q, 30 * k, null, 'bomb'); q.ex += dx / d * 900 * k; q.ez += dz / d * 900 * k;
  }
  h.inv = 0; h.pw = null; kill(h, null, 'bomb');
}

// Crown Rush: whoever holds the crown scores every second
function crownStep(dt) {
  const C = G.crown; if (!C || G.over) return;
  const h = C.holder;
  if (h) {
    if (!alive(h) || h.state !== 'ground') { dropCrown(h); return; }
    C.x = h.x; C.z = h.z; h.crownS = (h.crownS || 0) + dt;
    const s = Math.floor(h.crownS), to = G.M.scoreTo;
    if (s !== C.lastS) { C.lastS = s; if (to - s <= 5 && s < to) snd('tick', h.x, h.z, 1); if (s === to - 10) feed(`${h.name} is 10 seconds from winning`, CROWN_COL); }
    if (h.crownS >= to) finish(1.2);
  } else if (G.t >= C.dropT) {
    for (const q of G.players) if (alive(q) && q.state === 'ground' && (q.y || 0) < 30 && Math.hypot(q.x - C.x, q.z - C.z) < q.r + 34) { takeCrown(q); break; }
  }
}
function takeCrown(q) {
  const C = G.crown; C.holder = q; C.lastS = null;
  snd('crown', q.x, q.z); puff(q.x, q.r * 2, q.z, CROWN_COL, 26, 380, 0.6, 18);
  feed(`${q.name} grabbed the crown`, CROWN_COL);
  announce(q, 'YOU HAVE THE CROWN', 'Hold it to score · everyone is coming', CROWN_COL);
}
function dropCrown(h) {
  const C = G.crown; C.holder = null; C.dropT = G.t + 1;
  let x = h.x, z = h.z;
  if (Math.hypot(x - G.hole.x, z - G.hole.z) < G.hole.r + 140 || Math.hypot(x, z) > G.M.mapR - 60) { const s = freeSpot(G.hole.r + 320); x = s.x; z = s.z; }
  C.x = x; C.z = z;
  puff(x, 30, z, CROWN_COL, 20, 300, 0.5, 16);
  feed(`${h.name} dropped the crown`, CROWN_COL);
}


// ----------------------------------------------------------------------
//  the party pack: Infection, Juggernaut, King of the Hill, Gun Game, Horizon Sumo, Blob Ball,
//  One Shot and Bounty Hunt, all riding on the same engine
// ----------------------------------------------------------------------
const ZOMBIE_COL = '#7dff4d', JUGG_COL = '#ff3d6e', HILL_COL = '#4dffd2', BALL_COL = '#f4f0ff', BOUNTY_COL = '#ffb13b', SUMO_COL = '#ff9bd2';
// Gun Game climbs through every gun, ending on a Mythic
const LADDER = ['pebbler', 'spray', 'scatter', 'leech', 'lobber', 'lance', 'singularity', 'horizon'];
const PTS = {
  jugg: { title: 'Juggernaut points', unit: '', win: 'Unstoppable', lose: n => `${n} ruled as the Juggernaut`, row: 'Points' },
  hill: { title: 'Hill time', unit: 's', win: 'King of the hill', lose: n => `${n} held the hill`, row: 'Hill time' },
  gungame: { title: 'Gun level', unit: '', win: 'Through the whole arsenal', lose: n => `${n} finished the ladder`, row: 'Gun level' },
  bounty: { title: 'Bounty points', unit: '', win: 'Top bounty hunter', lose: n => `${n} collected the most`, row: 'Points' },
};
const BALL_R = 62, GOAL_R = 150, goalX = () => G.M.mapR - 175;
// how far a hit throws you: Horizon Sumo throws harder the more damage you have taken
const knockK = q => (G.M.knock || 1) * (1 + (q.pct || 0) / 90);
const ptsShow = (q, M = G.M) => M.gungame ? `${Math.min(LADDER.length, (q.pts | 0) + 1)}/${LADDER.length}` : M.pts && PTS[G.mode] && PTS[G.mode].unit === 's' ? `${Math.floor(q.pts || 0)}s` : String(Math.floor(q.pts || 0));
function playAll(name) { S.sfx[name](); if (G.net === 'host') G.fxq.push(['m', -1, name, []]); }
function initModes(M) {
  G.jugg = M.jugg ? { holder: null, next: 5 } : null;
  G.hill = M.hill ? { x: 0, z: 0, r: 240, owner: null, contested: false, moveAt: 0, lastS: null } : null;
  G.ball = M.ball ? { x: 0, z: 0, vx: 0, vz: 0, r: BALL_R, freeze: 3, last: null, spin: 0 } : null;
  G.infect = M.infect ? { at: 7, started: false } : null;
}
// what a player carries in the newer modes: the Gun Game rung, a zombie's empty hands, the Juggernaut's bulk
function modeGear(p) {
  const M = G.M;
  if (M.gungame) { const id = LADDER[clamp(p.pts | 0, 0, LADDER.length - 1)]; p.guns = [{ id, r: S.GUNS[id].mythic ? MYTH : 2, gift: true }, null, null]; p.cur = 0; p.charging = false; p.charge = 0; }
  if (p.zombie) { p.guns = [{ id: 'pebbler', r: 0, gift: true }, null, null]; p.cur = 0; p.mass = 48; p.r = radiusOf(48); }
}
function modesStep(dt) {
  if (G.over) return;
  const M = G.M;
  // Juggernaut: one huge blob; pop it to become it
  const J = G.jugg;
  if (J) {
    if (J.holder && !alive(J.holder)) J.holder = null;
    if (!J.holder && G.t >= J.next) { const live = G.players.filter(q => alive(q) && q.state === 'ground'); if (live.length > 1) makeJugg(live[Math.floor(Math.random() * live.length)], true); }
    if (J.holder) { const h = J.holder; if (h.mass < 220) h.mass = Math.min(220, h.mass + 4 * dt); }
  }
  // King of the Hill: stand in the ring alone to score
  const H = G.hill;
  if (H) {
    if (G.t >= H.moveAt) moveHill(H.moveAt === 0);
    else if (H.moveAt - G.t < 5 && !H.warned) { H.warned = true; bannerAll('The hill is moving', 'Five seconds left on this one', HILL_COL, 2.4); }
    let n = 0, who = null;
    for (const q of G.players) if (alive(q) && q.state === 'ground' && Math.hypot(q.x - H.x, q.z - H.z) < H.r) { n++; if (!who || q.mass > who.mass) who = q; }
    // alone in the ring: full speed. Contested: the heaviest blob inside scores at half speed
    H.owner = who; H.contested = n > 1;
    if (H.owner) {
      const o = H.owner; o.pts = (o.pts || 0) + dt * (n > 1 ? 0.5 : 1);
      const s = Math.floor(o.pts); if (s !== H.lastS) { H.lastS = s; if (M.scoreTo - s <= 5 && s < M.scoreTo) snd('tick', o.x, o.z, 1); if (s === M.scoreTo - 10) feed(`${o.name} is 10 seconds from winning`, HILL_COL); }
      if (o.pts >= M.scoreTo) finish(1.2);
    }
  }
  // Infection: the outbreak starts a few seconds in, then the survivors have to last
  const I = G.infect;
  if (I) {
    if (!I.started && G.t >= I.at) {
      I.started = true;
      const live = G.players.filter(q => alive(q) && q.state === 'ground');
      for (let i = live.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [live[i], live[j]] = [live[j], live[i]]; }
      const first = live.slice(0, Math.max(1, Math.round(live.length / 8)));
      for (const q of first) { q.p0 = true; turnZombie(q, null); }
      bannerAll('Outbreak', `${first.map(q => q.name).join(' and ')} ${first.length > 1 ? 'are' : 'is'} infected · survive ${Math.round(M.limit - G.t)} seconds`, ZOMBIE_COL, 3.5);
      playAll('infect'); for (const v of views) v.shake = Math.min(20, v.shake + 10);
    }
    if (I.started && !G.players.some(q => q.team === 0)) finish(1.4);
  }
  if (G.ball) ballStep(dt);
  // Bounty Hunt: everyone always has someone to hunt
  if (M.bounty) for (const q of G.players) if (alive(q) && (!q.target || q.target === q)) q.target = pickTarget(q);
}
function makeJugg(q, fresh) {
  const J = G.jugg; J.holder = q;
  q.mass = Math.max(q.mass, 200); q.r = radiusOf(q.mass); q.inv = Math.max(q.inv, 1); q.pw = null;
  snd('horizon', q.x, q.z); puff(q.x, q.r, q.z, JUGG_COL, 40, 460, 0.7, 24);
  announce(q, 'YOU ARE THE JUGGERNAUT', 'Every pop scores · everyone is coming', JUGG_COL);
  if (fresh) bannerAll('Juggernaut', `${q.name} is the Juggernaut. Pop them to take over`, JUGG_COL, 3);
  else feed(`${q.name} is the new Juggernaut`, JUGG_COL);
}
function moveHill(first) {
  const H = G.hill;
  let s = null;
  for (let i = 0; i < 30; i++) { const c = freeSpot(G.hole.r + H.r + 140, 40); if (first || Math.hypot(c.x - H.x, c.z - H.z) > G.M.mapR * 0.6) { s = c; break; } s = c; }
  H.x = s.x; H.z = s.z; H.moveAt = G.t + 35; H.warned = false; H.lastS = null;
  if (!first) { bannerAll('The hill moved', 'Follow the beam', HILL_COL, 2.4); snd('whoosh', H.x, H.z); }
}
function turnZombie(q, by) {
  q.team = 1; q.zombie = true;
  if (alive(q)) { modeGear(q); q.inv = 1; puff(q.x, q.r, q.z, ZOMBIE_COL, 30, 380, 0.7, 20); }
  announce(q, 'YOU ARE INFECTED', 'Touch survivors to turn them', ZOMBIE_COL);
  if (!by) feed(`${q.name} is patient zero`, ZOMBIE_COL);
}
function pickTarget(q) {
  const live = G.players.filter(o => o !== q && o.state !== 'dead');
  if (!live.length) return null;
  // spread the hunters out: favour whoever is hunted by the fewest
  const n = new Map(); for (const o of G.players) if (o.target) n.set(o.target, (n.get(o.target) || 0) + 1);
  live.sort((a, b) => (n.get(a) || 0) - (n.get(b) || 0) + (Math.random() - 0.5) * 0.9);
  return live[0];
}
// the scoring side of a pop
function modesKill(v, by, how) {
  const M = G.M;
  if (M.infect && v.team === 0 && G.infect && G.infect.started) {
    turnZombie(v, by); v.respawnT = G.t + 4;
    feed(by ? `${by.name} infected ${v.name}` : `${v.name} joined the horde`, ZOMBIE_COL);
    const left = G.players.filter(q => q.team === 0).length;
    if (left === 1) { const last = G.players.find(q => q.team === 0); if (last) { announce(last, 'LAST SURVIVOR', 'Hold on', ZOMBIE_COL); feed(`${last.name} is the last survivor`, ZOMBIE_COL); } }
  }
  if (G.jugg) {
    const J = G.jugg;
    if (J.holder === v) {
      J.holder = null;
      if (by && by !== v && alive(by)) { by.pts = (by.pts || 0) + 1; makeJugg(by, false); announce(by, 'JUGGERNAUT DOWN', 'Now you are it', JUGG_COL); }
      else J.next = G.t + 3;
    } else if (by && J.holder === by) by.pts = (by.pts || 0) + 1;
    if (by && by.pts >= M.scoreTo) finish(1.2);
  }
  if (M.gungame && by && by !== v) {
    if (how === 'ram' || how === 'slam') { if (v.pts > 0) { v.pts--; announce(v, 'HUMILIATED', 'You lost a gun level', S.COL.danger); } feed(`${by.name} humiliated ${v.name}`, '#ff7eb6'); }
    by.pts = (by.pts || 0) + 1;
    if (by.pts >= LADDER.length) { by.pts = LADDER.length; feed(`${by.name} finished the ladder`, S.RARITY[MYTH].col); finish(1.2); }
    else {
      modeGear(by); const nx = LADDER[by.pts];
      announce(by, by.pts === LADDER.length - 1 ? 'FINAL GUN' : 'LEVEL UP', `${S.GUNS[nx].name} · ${by.pts + 1} of ${LADDER.length}`, by.pts === LADDER.length - 1 ? S.RARITY[MYTH].col : S.COL.ally);
      if (by.pts === LADDER.length - 1) feed(`${by.name} is on the final gun`, S.RARITY[MYTH].col);
    }
  }
  if (M.bounty && by && by !== v) {
    const hit = by.target === v, gain = hit ? 3 : 1;
    by.pts = (by.pts || 0) + gain;
    if (hit) { announce(by, 'BOUNTY CLAIMED', `+3 · new target coming`, BOUNTY_COL); by.target = null; }
    if (by.pts >= M.scoreTo) finish(1.2);
  }
}
// Blob Ball
function ballStep(dt) {
  const Bl = G.ball, M = G.M;
  if (G.t < Bl.freeze) { Bl.vx = Bl.vz = 0; return; }
  const k = Math.exp(-0.5 * dt); Bl.vx *= k; Bl.vz *= k;
  const sp = Math.hypot(Bl.vx, Bl.vz); if (sp > 1500) { Bl.vx *= 1500 / sp; Bl.vz *= 1500 / sp; }
  Bl.x += Bl.vx * dt; Bl.z += Bl.vz * dt;
  // walls: the edge of the pitch and the rocks
  const d = Math.hypot(Bl.x, Bl.z), lim = M.mapR - Bl.r;
  if (d > lim) { const nx = Bl.x / d, nz = Bl.z / d, vn = Bl.vx * nx + Bl.vz * nz; Bl.x = nx * lim; Bl.z = nz * lim; if (vn > 0) { Bl.vx -= 1.75 * vn * nx; Bl.vz -= 1.75 * vn * nz; if (vn > 250) snd('bounce', Bl.x, Bl.z, 0.5); } }
  nearObs(Bl.x, Bl.z, Bl.r, o => {
    const dx = Bl.x - o.x, dz = Bl.z - o.z, dd = Math.hypot(dx, dz) || 1;
    if (dd >= o.r + Bl.r) return false;
    const nx = dx / dd, nz = dz / dd, vn = Bl.vx * nx + Bl.vz * nz; Bl.x = o.x + nx * (o.r + Bl.r); Bl.z = o.z + nz * (o.r + Bl.r);
    if (vn < 0) { Bl.vx -= 1.7 * vn * nx; Bl.vz -= 1.7 * vn * nz; }
    return true;
  });
  // blobs push it; a dash is a kick
  for (const q of G.players) {
    if (!alive(q) || q.state !== 'ground' || (q.y || 0) > 40) continue;
    const dx = Bl.x - q.x, dz = Bl.z - q.z, dd = Math.hypot(dx, dz) || 1, rr = Bl.r + q.r;
    if (dd >= rr) continue;
    const nx = dx / dd, nz = dz / dd;
    Bl.x = q.x + nx * rr; Bl.z = q.z + nz * rr;
    const qvx = q.vx + q.dvx + q.ex, qvz = q.vz + q.dvz + q.ez, rel = (qvx - Bl.vx) * nx + (qvz - Bl.vz) * nz;
    if (rel > 0) { Bl.vx += nx * rel * 1.3; Bl.vz += nz * rel * 1.3; }
    if (q.dashT > 0 && G.t - (q.kickT || -9) > 0.4) { q.kickT = G.t; Bl.vx += nx * 720; Bl.vz += nz * 720; snd('bounce', Bl.x, Bl.z, 1); puff(Bl.x, 20, Bl.z, '#ffffff', 10, 260, 0.35, 12); }
    Bl.last = q;
  }
  Bl.spin += Math.hypot(Bl.vx, Bl.vz) * dt / Bl.r;
  // goals: team 0 defends the left one
  const gx = goalX();
  for (const sd of [-1, 1]) {
    if (Math.hypot(Bl.x - sd * gx, Bl.z) > GOAL_R) continue;
    const t = sd < 0 ? 1 : 0;
    G.teamScore[t]++;
    const who = Bl.last && Bl.last.team === t ? Bl.last : null, own = Bl.last && Bl.last.team !== t;
    if (who) who.pts = (who.pts || 0) + 1;
    const [a, b] = G.teamScore, ht = humanTeam();
    bannerAll(own ? 'OWN GOAL' : 'GOAL', `${who ? who.name : own ? Bl.last.name + ' (oops)' : 'Nobody'} · ${t === 0 ? 'Left' : 'Right'} team · ${a} – ${b}`, t === ht || ht < 0 ? S.COL.ally : S.COL.danger, 2.6);
    feed(`${who ? who.name + ' scored' : own ? Bl.last.name + ' scored an own goal' : 'Goal'} · ${a} – ${b}`, t === ht ? S.COL.ally : S.COL.danger);
    playAll('goal'); puff(Bl.x, 40, Bl.z, t === 0 ? '#4da3ff' : '#ff5a6e', 60, 700, 0.9, 26); puff(Bl.x, 40, Bl.z, '#ffffff', 30, 500, 0.7, 20);
    for (const v of views) v.shake = Math.min(22, v.shake + 12);
    if (G.teamScore[t] >= M.scoreTo) { finish(2); return; }
    Bl.x = 0; Bl.z = 0; Bl.vx = Bl.vz = 0; Bl.freeze = G.t + 2.2; Bl.last = null;
    return;
  }
}
function kickBall(b) {
  const Bl = G.ball, sp = Math.hypot(b.vx, b.vz) || 1, f = (140 + b.m * 46) * (b.kind === 'myth' ? 0.5 : 1);
  Bl.vx += b.vx / sp * f; Bl.vz += b.vz / sp * f; Bl.last = b.owner;
  puff(b.x, b.y || 20, b.z, b.col, 5, 180, 0.3, 9); snd('hit', b.x, b.z, b.m);
}
// what a bot wants to do in the newer modes, or null to fall back to the usual
function modeGoal(p, B, enemy, ed) {
  const M = G.M;
  const hunt = (q, extra) => { if (B.target !== q) { B.seenT = G.t; B.target = q; } return Object.assign({ mode: 'fight' }, extra); };
  if (p.zombie) {
    if (enemy) { if (B.target !== enemy) { B.seenT = G.t; B.target = enemy; } return { x: enemy.x, z: enemy.z, mode: 'chase', dash: ed < 300 && Math.random() < 0.35 }; }
    // nobody in sight: the horde always knows roughly where the nearest survivor is
    let near = null, nd = 1e9;
    for (const q of G.players) if (q.team === 0 && alive(q) && q.state === 'ground') { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < nd) { nd = d; near = q; } }
    if (near) return { x: near.x + (B.err || 0) * 120, z: near.z, mode: 'chase' };
    return null;
  }
  if (M.infect && enemy && ed < 700) return hunt(enemy);
  if (G.jugg && G.jugg.holder && G.jugg.holder !== p && alive(G.jugg.holder)) { const h = G.jugg.holder; if (Math.hypot(h.x - p.x, h.z - p.z) < 2200) return hunt(h); }
  if (G.hill) {
    const H = G.hill, hd = Math.hypot(H.x - p.x, H.z - p.z);
    if (hd < H.r + 60 && enemy && ed < 420) return hunt(enemy, { x: H.x, z: H.z, fight: true });
    if (!B.hillOff || B.hillOff.moveAt !== H.moveAt) { const a = rand(0, TAU), rr = rand(0, H.r * 0.55); B.hillOff = { moveAt: H.moveAt, x: Math.cos(a) * rr, z: Math.sin(a) * rr }; }
    const g = { x: H.x + B.hillOff.x, z: H.z + B.hillOff.z, mode: 'hill' };
    if (enemy && ed < 300) { B.target = enemy; g.fight = true; }
    return g;
  }
  if (M.bounty && p.target && alive(p.target) && p.target.state === 'ground') { const t = p.target; if (Math.hypot(t.x - p.x, t.z - p.z) < 2600 && !(enemy && ed < 260 && enemy !== t)) return hunt(t); }
  if (G.ball) {
    const Bl = G.ball, gx = goalX(), eg = p.team === 0 ? gx : -gx, og = -eg;
    const mates = G.players.filter(q => q.team === p.team && alive(q) && q.state === 'ground');
    const bd = q => Math.hypot(Bl.x - q.x, Bl.z - q.z);
    mates.sort((a, b) => bd(a) - bd(b));
    const rank = mates.indexOf(p), d = bd(p);
    if (rank === 0 || d < 240) {
      B.target = null;
      const ux0 = eg - Bl.x, uz0 = -Bl.z, ul = Math.hypot(ux0, uz0) || 1, ux = ux0 / ul, uz = uz0 / ul;
      const rx = p.x - Bl.x, rz = p.z - Bl.z, along = rx * ux + rz * uz, R = Bl.r + p.r + 40;
      if (along > -Bl.r * 0.6) {
        // wrong side of the ball: swing round it
        const side = rx * uz - rz * ux > 0 ? 1 : -1;
        return { x: Bl.x - ux * R + uz * side * R * 0.9, z: Bl.z - uz * R - ux * side * R * 0.9, mode: 'ball' };
      }
      const lat = Math.abs(rx * uz - rz * ux), lined = lat < Bl.r * 0.7;
      return { x: Bl.x + ux * 80, z: Bl.z + uz * 80, mode: 'ball', shootBall: lined && d < 520, dash: lined && d < Bl.r + p.r + 90 && Math.random() < 0.3 };
    }
    if (rank === mates.length - 1 && mates.length > 2) {
      // the keeper: stay between the ball and our goal
      const g = { x: lerp(og, Bl.x, 0.25), z: Bl.z * 0.3, mode: 'guard' };
      if (enemy && ed < 420) { B.target = enemy; g.fight = true; }
      return g;
    }
    // everyone else: get upfield, and shoot whoever is near the ball
    const g = { x: lerp(Bl.x, eg, 0.35) + rand(-80, 80), z: Bl.z + (rank % 2 ? 220 : -220), mode: 'support' };
    if (enemy && ed < 480) { B.target = enemy; g.fight = true; }
    return g;
  }
  return null;
}

// ----------------------------------------------------------------------
//  damage
// ----------------------------------------------------------------------
function hurt(v, amount, by, how, o = {}) {
  if (!v.alive || v.state !== 'ground' || v.inv > 0 || amount <= 0 || G.over) return 0;
  const env = how === 'zone' || how === 'hole';
  if (!env && modIs('glass')) amount *= 1.6;
  if (G.M.gunMul && how !== 'bomb' && how !== 'meteor' && !env) amount *= G.M.gunMul;
  if (!env && G.M.oneShot && by && by !== v) amount = v.mass + 10;
  if (!env && G.jugg && G.jugg.holder) { if (v === G.jugg.holder) amount *= 0.7; else if (by === G.jugg.holder) amount *= 1.25; }
  if (!env && G.M.sumo) v.pct = Math.min(400, (v.pct || 0) + amount * 7);
  if (!env && hasPw(v, 'shield')) {
    const soak = Math.min(amount, v.pw.hp); v.pw.hp -= soak; amount -= soak; v.flash = 0.1;
    if (v.pw.hp <= 0) { v.pw = null; puff(v.x, v.r, v.z, POWERS.shield.col, 20, 320, 0.5, 16); floatText(v.x, v.z, 'Shield broke', POWERS.shield.col, false); }
    if (amount <= 0.01) return 0;
  }
  amount = Math.min(amount, v.mass);
  v.mass -= amount; v.flash = 0.22; v.hurtT = 0.4;
  if (by && by !== v) { by.dmg += amount; v.lastHit = by; v.lastHitT = G.t; v.lastHow = how; hitMark(by); }
  if (!o.noShards) burstShards(v.x, v.z, amount * 0.5, S.skin(v.skin).base, v, 240);
  if (o.float !== false && amount >= 1) floatText(v.x, v.z, Math.round(amount), by && by.human >= 0 ? S.COL.text : S.COL.danger, amount > 15);
  if (v.human >= 0) { const vw = views.find(w => w.p === v); if (vw) { vw.shake = Math.min(18, vw.shake + amount * 0.6); vw.hurt = 1; } }
  else if (G.net === 'host' && v.netId != null && o.float !== false) G.fxq.push(['h', v.netId, r1(amount)]);
  if (v.mass < MIN_MASS) kill(v, by, how);
  return amount;
}
function kill(v, by, how) {
  if (!v.alive) return;
  if ((!by || by === v) && v.lastHit && G.t - v.lastHitT < 6) by = v.lastHit;
  if (by && by.team === v.team) by = null;
  v.alive = false; v.state = 'dead'; v.deadT = G.t; v.survive = G.t; v.killer = by ? by.name : how === 'hole' ? 'the black hole' : how === 'zone' ? 'the void' : how === 'meteor' ? 'a meteor' : how === 'bomb' ? 'the bomb' : how === 'fall' ? 'the edge' : null;
  const vs = v.streak || 0; v.streak = 0; v.multi = 0;
  if (G.crown && G.crown.holder === v) dropCrown(v);
  const col = S.skin(v.skin).base;
  burstShards(v.x, v.z, Math.max(0, v.mass) + 6, col, null, 340);
  for (let i = 1; i < 3; i++) if (v.guns[i] && !v.guns[i].gift) { const a = rand(0, TAU); addLoot(v.x + Math.cos(a) * 40, v.z + Math.sin(a) * 40, v.guns[i].id, v.guns[i].r); }
  puff(v.x, v.r, v.z, col, 40, 420, 0.9, 22);
  snd('pop', v.x, v.z);
  if (v.blob) v.blob.root.visible = false;
  const g = how === 'hole' ? 'fell into the black hole' : how === 'zone' ? 'dissolved in the void' : how === 'engulf' ? 'got swallowed' : how === 'meteor' ? 'got flattened by a meteor' : how === 'bomb' ? 'blew up' : how === 'fall' ? 'fell off the edge' : 'popped';
  if (by) {
    by.kills++;
    if (G.mode === 'rumble') G.teamScore[by.team]++;
    const w = how === 'engulf' ? 'swallowed' : how === 'hole' ? 'pushed' : how === 'zone' ? 'outlasted' : how === 'bomb' ? 'bombed' : how === 'bite' ? 'bit' : how === 'fall' ? 'knocked' : 'popped';
    const tail = how && S.GUNS[how] ? ' · ' + S.GUNS[how].name : how === 'hole' ? ' into the hole' : how === 'slam' ? ' · ground pound' : how === 'meteor' ? ' · meteor' : how === 'ram' ? ' · dash ram' : how === 'fall' ? ' off the edge' : '';
    feed(`${by.name} ${w} ${v.name}${tail}`, by.human >= 0 ? (by.human === 0 ? S.COL.sol : S.COL.nox) : by.team === humanTeam() ? S.COL.ally : S.COL.text);
    mine(by, 'beep', true);
    popStreak(by, v, vs);
  } else feed(`${v.name} ${g}`, v.team === humanTeam() ? S.COL.danger : S.COL.muted);
  // popping the bomb carrier hands the bomb to whoever did it (or the nearest blob)
  if (G.bomb && G.bomb.holder === v && how !== 'bomb') {
    let to = by && alive(by) ? by : null;
    if (!to) { let bd = 1e9; for (const q of G.players) if (q !== v && alive(q) && q.state === 'ground') { const d = Math.hypot(q.x - v.x, q.z - v.z); if (d < bd) { bd = d; to = q; } } }
    if (to) giveBomb(to, null, false); else G.bomb.holder = null;
  }
  modesKill(v, by, how);
  if (G.M.lives) { v.lives = Math.max(0, (v.lives || 0) - 1); if (v.lives > 0) announce(v, `${v.lives} ${v.lives === 1 ? 'LIFE' : 'LIVES'} LEFT`, '', S.COL.danger); }
  if (G.M.respawn && (!G.M.lives || v.lives > 0)) v.respawnT = G.t + G.M.respawn;
  else { v.respawnT = Infinity; checkTeams(v.team); }
}
const humanTeam = () => { const h = G.players.find(p => p.human === 0); return h ? h.team : -1; };
const alive = p => p.alive && p.state !== 'dead';
// still in the match: alive, or waiting to respawn with lives left
const inGame = p => alive(p) || (G.M.respawn && p.respawnT != null && p.respawnT < Infinity && (!G.M.lives || p.lives > 0));
function checkTeams(team) {
  const live = new Set(G.players.filter(inGame).map(p => p.team));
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
  const hTeams = new Set(G.players.filter(p => p.human >= 0 || (G.net === 'host' && p.netId != null && S.net.peers.has(p.netId))).map(p => p.team));
  if ([...hTeams].every(t => !live.has(t)) && !G.over) finish(1.8);
}

// ----------------------------------------------------------------------
//  shooting
// ----------------------------------------------------------------------
function pay(p, c) { if (p.mass - c < MIN_MASS + 1) { mine(p, 'dry'); return false; } p.mass -= c; p.shot += c; return true; }
function addBullet(p, ang, m, speed, gun, mul, kind, extra = {}) {
  const r = bulletR(m), cos = Math.cos(ang), sin = Math.sin(ang);
  const high = (p.y || 0) > 25;
  const b = Object.assign({ x: p.x + cos * (p.r + r + 2), z: p.z + sin * (p.r + r + 2), y: 22 + (p.y || 0), hy: high, vx: cos * speed + p.vx * 0.25, vz: sin * speed + p.vz * 0.25,
    m, r, owner: p, team: p.team, dmg: gun.dmg * mul * (high ? 1.15 : 1), life: (gun.range || 500) / speed * (gun.drag ? 1.8 : 1.15), drag: gun.drag || 0, kind, gun: gun.name, gid: p.guns[p.cur].id,
    col: S.skin(p.skin).base, age: 0, hit: null }, extra);
  if (kind !== 'myth' && !high && insideObs(b.x, b.z, b.r)) { addShard(b.x - cos * r * 2, b.z - sin * r * 2, m * 0.7, b.col); return null; }
  G.bullets.push(b); return b;
}
function shoot(p, inp, dt) {
  p.cd -= dt * (hasPw(p, 'rapid') ? 1.8 : 1);
  const slot = p.guns[p.cur]; if (!slot) { p.cur = 0; return; }
  const gun = S.GUNS[slot.id], rar = S.RARITY[slot.r], cm = rar.cost * (G.M.costMul || 1), mul = rar.mul;
  const ang = p.aim, g = sfxGain(p.x, p.z);
  p.beam = null;
  switch (gun.kind) {
    case 'charge':
      if (inp.fire && p.cd <= 0 && p.mass > MIN_MASS + 3) { p.charging = true; p.charge = Math.min(1, p.charge + dt / 0.9); }
      if (p.charging && !inp.fire) {
        const c = p.charge, m = lerp(gun.cost, gun.costMax, c) * cm;
        if (pay(p, m)) { addBullet(p, ang, m / cm, lerp(gun.speed, gun.speedMax, c), gun, mul, 'pellet'); snd('shoot', p.x, p.z, c); p.squash = 0.3 + c * 0.4; }
        p.charge = 0; p.charging = false; p.cd = gun.cd;
      }
      break;
    case 'auto':
      if (inp.fire && p.cd <= 0) { p.cd = gun.cd; if (pay(p, gun.cost * cm)) { addBullet(p, ang + rand(-1, 1) * gun.spread * 0.5, gun.cost, gun.speed * rand(0.95, 1.05), gun, mul, 'pellet'); snd('spray', p.x, p.z); p.squash = 0.12; } }
      break;
    case 'pellets':
      if (inp.fire && p.cd <= 0) { p.cd = gun.cd; if (pay(p, gun.cost * gun.pellets * cm)) { for (let k = 0; k < gun.pellets; k++) addBullet(p, ang + (k / (gun.pellets - 1) - 0.5) * gun.spread * 2 + rand(-0.05, 0.05), gun.cost, gun.speed * rand(0.85, 1.12), gun, mul, 'pellet'); snd('scatter', p.x, p.z); p.squash = 0.4; p.ex -= Math.cos(ang) * 160; p.ez -= Math.sin(ang) * 160; } }
      break;
    case 'rail':
      if (inp.fire && p.cd <= 0) { p.cd = gun.cd; if (pay(p, gun.cost * cm)) { addBullet(p, ang, gun.cost, gun.speed, gun, mul, 'rail', { hit: new Set(), life: gun.range / gun.speed }); snd('lance', p.x, p.z); p.squash = 0.35; puff(p.x + Math.cos(ang) * p.r, 22, p.z + Math.sin(ang) * p.r, '#bfe4ff', 10, 260, 0.3, 10); } }
      break;
    case 'lob':
      if (inp.fire && p.cd <= 0) {
        p.cd = gun.cd;
        if (pay(p, gun.cost * cm)) {
          const n = gun.volley || 1;
          for (let k = 0; k < n; k++) {
            // a volley fans out around the aim point
            const a = ang + (n > 1 ? (k / (n - 1) - 0.5) * 0.5 : 0), dist = clamp((p.aimDist || gun.range * 0.75) * (n > 1 ? rand(0.8, 1.15) : 1), 90, gun.range), T = 0.45 + dist / 1000;
            const b = addBullet(p, a, gun.cost || 6, dist / T, gun, mul, 'lob', { life: T, T, H: 110 + dist * 0.3, blast: gun.blast, flat: gun.dmg * mul, free: !gun.cost });
            if (b) { b.x = p.x + Math.cos(a) * p.r * 0.6; b.z = p.z + Math.sin(a) * p.r * 0.6; b.vx = Math.cos(a) * dist / T; b.vz = Math.sin(a) * dist / T; }
          }
          snd('lob', p.x, p.z); p.squash = 0.3;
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
    case 'myth':
      // free to fire: a fan of bolts that seek, pierce and ignore cover
      if (inp.fire && p.cd <= 0) {
        p.cd = gun.cd;
        const tg = autoTarget(p, ang, 0.6, gun.range);
        for (let k = 0; k < gun.bolts; k++) addBullet(p, ang + (k - (gun.bolts - 1) / 2) * gun.spread + rand(-0.02, 0.02), 4, gun.speed, gun, mul, 'myth', { hit: new Set(), life: gun.range / gun.speed, free: true, tgt: tg, col: S.RARITY[MYTH].col });
        snd('horizon', p.x, p.z); p.squash = 0.15;
      }
      break;
    case 'ray':
      // a straight beam through every enemy, wall and all, that shoves them along
      if (inp.fire) {
        const c = Math.cos(ang), sn = Math.sin(ang);
        let hit = false;
        for (const q of G.players) {
          if (q === p || q.team === p.team || !alive(q) || q.state !== 'ground') continue;
          const dx = q.x - p.x, dz = q.z - p.z, along = dx * c + dz * sn;
          if (along < 0 || along > gun.range + q.r || Math.abs(dx * sn - dz * c) > q.r + gun.width) continue;
          hit = true; hurt(q, gun.dps * mul * dt, p, slot.id, { float: false }); q.ex += c * gun.push * dt; q.ez += sn * gun.push * dt;
        }
        p.beam = { x: p.x + c * gun.range, z: p.z + sn * gun.range, hit };
        S.sfx.beam(g);
      }
      break;
    case 'orb':
      if (inp.fire && p.cd <= 0) {
        p.cd = gun.cd;
        if (pay(p, gun.cost * cm)) {
          const c = Math.cos(ang), s = Math.sin(ang);
          G.orbs.push({ x: p.x + c * (p.r + 20), z: p.z + s * (p.r + 20), vx: c * gun.speed, vz: s * gun.speed, life: gun.life, max: gun.life, owner: p, team: p.team, mul, gun, gid: slot.id, absorbed: gun.cost * 0.5, mesh: null });
          snd('orb', p.x, p.z); p.squash = 0.4;
        }
      }
      break;
  }
}
function explode(b) {
  snd('explode', b.x, b.z);
  puff(b.x, 10, b.z, b.col, 46, 520, 0.7, 26); puff(b.x, 10, b.z, '#ffffff', 12, 300, 0.4, 30);
  for (const q of G.players) {
    if (!alive(q) || q.state !== 'ground' || q.team === b.team) continue;
    const d = Math.hypot(q.x - b.x, q.z - b.z) - q.r;
    if (d < b.blast) { const k = 1 - Math.max(0, d) / b.blast * 0.6; tryPass(b.owner, q); hurt(q, b.flat * k, b.owner, b.gid); const a = Math.atan2(q.z - b.z, q.x - b.x); q.ex += Math.cos(a) * 420 * k * knockK(q); q.ez += Math.sin(a) * 420 * k * knockK(q); }
  }
  for (const v of views) { const d = Math.hypot(v.cx - b.x, v.cz - b.z); if (d < 600) v.shake = Math.min(20, v.shake + 10 * (1 - d / 600)); }
  if (!b.free) burstShards(b.x, b.z, b.m * 0.6, b.col, null, 200);
}

// ----------------------------------------------------------------------
//  pickups
// ----------------------------------------------------------------------
function nearLoot(p) {
  if (p.zombie || G.M.gungame) return null; // zombies carry nothing and Gun Game hands out the guns
  let best = null, bd = 1e9;
  // the Mythic wins over anything lying next to it
  lootNear(p.x, p.z, p.r + 60, l => { if (flying(l)) return; const d = Math.hypot(l.x - p.x, l.z - p.z), my = l.r === MYTH; if (d < p.r + 38 + (my ? 20 : 0) && d - (my ? 500 : 0) < bd) { bd = d - (my ? 500 : 0); best = l; } });
  return best;
}
function pickup(p, l) {
  let slot = p.guns[1] ? (p.guns[2] ? (p.cur === 0 ? 1 : p.cur) : 2) : 1;
  if (p.guns[slot] && p.guns[slot].gift) slot = slot === 1 ? 2 : 1; // never swap away the named player's own Mythic
  if (G.M.only) slot = 0;
  const old = p.guns[slot];
  p.guns[slot] = { id: l.id, r: l.r }; p.cur = slot; p.charge = 0; p.charging = false; p.cd = 0.2;
  l.alive = false; if (l.mesh) { R.scene.remove(l.mesh); l.mesh = null; }
  if (G.net === 'host') G.lootq.push(['d', l.lid]);
  if (old && !old.gift) { const nl = addLoot(l.x, l.z, old.id, old.r); nl.cool = G.t + 0.8; nl.coolFor = p; }
  if (G.M.lootRespawn) G.lootQueue = (G.lootQueue || []).concat([{ t: G.t + G.M.lootRespawn }]);
  mine(p, 'gun');
}
// next (dir 1) or previous (dir -1) gun you hold
function cycle(p, dir = 1) {
  for (let k = 1; k <= 3; k++) { const i = (p.cur + k * dir + 6) % 3; if (p.guns[i]) { if (i !== p.cur) select(p, i); return; } }
}
function select(p, i) { if (p.human >= 0 || p.netId != null) p.switchedOnce = true; p.cur = i; p.charge = 0; p.charging = false; p.cd = Math.max(p.cd, 0.15); mine(p, 'click'); }

// ----------------------------------------------------------------------
//  players
// ----------------------------------------------------------------------
function startGlide(p) {
  const c = G.comet;
  p.state = 'glide'; p.x = c.x; p.z = c.z; p.y = 900; p.glide = G.M.glideT || 3.6; p.vx = 0; p.vz = 0;
  if (p.blob) p.blob.root.visible = true;
  mine(p, 'whoosh');
}
// big map: slingshots fling you into another glide. Kept in a grid so thousands stay cheap.
const SLING_R = 60, SLC = 2000, SLING_POOL = 240;
function addSling(x, z, poi) {
  const q = { x, z, poi, i: G.slings.length }; G.slings.push(q);
  const k = gridKey(Math.floor(x / SLC), Math.floor(z / SLC)); let a = G.slgrid.get(k); if (!a) G.slgrid.set(k, a = []); a.push(q);
}
function slingNear(x, z, r, fn) {
  if (!G.slgrid) return;
  const x0 = Math.floor((x - r) / SLC), x1 = Math.floor((x + r) / SLC), z0 = Math.floor((z - r) / SLC), z1 = Math.floor((z + r) / SLC);
  for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) { const a = G.slgrid.get(gridKey(cx, cz)); if (a) for (const q of a) fn(q); }
}
function nearestSling(x, z, r) { let best = null, bd = r; slingNear(x, z, r, q => { const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; best = q; } }); return best; }
function slingCheck(p) {
  if (!G.M.big || G.t < (p.slingAt || 0)) return;
  const q = nearestSling(p.x, p.z, SLING_R + p.r * 0.5);
  if (q) {
    p.state = 'glide'; p.y = 900; p.glide = G.M.glideT; p.vx *= 0.3; p.vz *= 0.3; p.charge = 0; p.charging = false; p.beam = null;
    if (p.bot) p.bot.landX = null;
    G.slingN = (G.slingN || 0) + 1;
    snd('whoosh', p.x, p.z); puff(p.x, 10, p.z, S.COL.ally, 24, 500, 0.6, 20);
    return;
  }
}
function land(p) {
  p.state = 'ground'; p.y = 0; p.landT = G.t; p.slingAt = G.t + 2; p.dashT = 0;
  p.x = clamp(p.x, -G.M.mapR, G.M.mapR); p.z = clamp(p.z, -G.M.mapR, G.M.mapR);
  const d = Math.hypot(p.x, p.z); if (d > G.M.mapR - 60) { p.x *= (G.M.mapR - 60) / d; p.z *= (G.M.mapR - 60) / d; }
  for (let i = 0; i < 8 && insideObs(p.x, p.z, p.r); i++) pushOut(p, p.r);
  const hd = Math.hypot(p.x - G.hole.x, p.z - G.hole.z);
  if (hd < G.hole.r + 120) { const a = Math.atan2(p.z - G.hole.z, p.x - G.hole.x); p.x = G.hole.x + Math.cos(a) * (G.hole.r + 140); p.z = G.hole.z + Math.sin(a) * (G.hole.r + 140); }
  p.squash = 0.8; p.inv = 0.6;
  puff(p.x, 4, p.z, S.skin(p.skin).base, 18, 300, 0.5, 18);
  mine(p, 'land');
}
function updatePlayer(p, inp, dt) {
  const M = G.M;
  if (p.state === 'orbit') { if (inp.fireP || (p.human < 0 && G.comet.t >= p.dropAt) || G.comet.t > M.orbit * 0.97) startGlide(p); return; }
  if (p.state === 'glide') {
    const gT = M.glideT || 3.6;
    // dash in the air for a burst of glide speed
    p.dashCd -= dt; p.dashT -= dt;
    if (inp.dashP && p.dashCd <= 0) { p.dashCd = 1.1 * (M.dashMul || 1); p.dashT = 0.7; mine(p, 'dash'); puff(p.x, p.y, p.z, S.skin(p.skin).base, 10, 260, 0.4, 14); }
    const sp = (M.glideSp || 650) * (M.big ? 0.3 + 0.7 * clamp(p.glide / gT, 0, 1) : 1) * (p.dashT > 0 ? 1.9 : 1);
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
  if (p.pw && G.t > p.pw.until) p.pw = null;
  if (inp.aim != null) p.aim = inp.aim;
  if (inp.aimDist != null) p.aimDist = inp.aimDist;
  const fast = (modIs('speed') ? 1.3 : 1) * (hasPw(p, 'haste') ? 1.35 : 1) * (G.bomb && G.bomb.holder === p ? 1.2 : 1) * (G.crown && G.crown.holder === p ? 0.9 : 1) * (p.zombie ? 1.12 : 1) * (G.jugg && G.jugg.holder === p ? 1.12 : 1);
  const dashK = (modIs('speed') ? 0.5 : 1) * (hasPw(p, 'haste') ? 0.6 : 1);
  const sp = speedOf(p.mass) * (M.speedMul || 1) * fast * (p.charging ? 0.82 : 1) * (p.beam ? 0.75 : 1);
  const k = 1 - Math.exp(-9 * dt);
  p.vx += (inp.mx * sp - p.vx) * k; p.vz += (inp.mz * sp - p.vz) * k;
  // dash
  p.dashCd -= dt; p.dashT -= dt;
  if (inp.dashP && p.dashCd <= 0 && p.mass > MIN_MASS + 4) {
    const ml = Math.hypot(inp.mx, inp.mz), a = ml > 0.2 ? Math.atan2(inp.mz, inp.mx) : p.aim;
    p.dvx = Math.cos(a) * 980; p.dvz = Math.sin(a) * 980; p.mass -= 2.5; p.dashCd = 1.1 * (M.dashMul || 1) * dashK; p.dashT = 0.24; p.rammed = null;
    snd('dash', p.x, p.z); puff(p.x, 10, p.z, S.skin(p.skin).base, 10, 200, 0.4, 12);
  }
  const dd = Math.exp(-7 * dt); p.dvx *= dd; p.dvz *= dd;
  // the hole pulls
  const gv = gravity(p.x, p.z);
  p.ex += gv.ax * dt; p.ez += gv.az * dt;
  const ed = Math.exp(-1.6 * dt); p.ex *= ed; p.ez *= ed;
  if (M.lives && p.inv > 0) { p.ex = 0; p.ez = 0; }
  p.x += (p.vx + p.dvx + p.ex) * dt; p.z += (p.vz + p.dvz + p.ez) * dt;
  // world edge
  const d = Math.hypot(p.x, p.z), lim = M.mapR - p.r;
  if (M.ringOut) { if (d > M.mapR + 4 && (p.y || 0) < 3 && !p.rock) { puff(p.x, 0, p.z, S.skin(p.skin).base, 24, 300, 0.7, 16); snd('whoosh', p.x, p.z); kill(p, null, 'fall'); return; } }
  else if (d > lim) { p.x *= lim / d; p.z *= lim / d; const nx = p.x / d, nz = p.z / d, en = p.ex * nx + p.ez * nz; if (en > 0) { p.ex -= en * nx; p.ez -= en * nz; } }
  climb(p, inp, dt);
  // horizon
  if (gv.d < G.hole.r * 0.95 + p.r * 0.25) { kill(p, null, 'hole'); return; }
  // zone
  if (outsideZone(p.x, p.z)) { p.zoneT += dt; hurt(p, zoneDps() * dt, null, 'zone', { noShards: true, float: false }); if (!p.alive) return; } else p.zoneT = 0;
  // big blobs slowly shed
  const dAt = M.decayAt || 160; if (p.mass > dAt) p.mass -= (p.mass - dAt) * 0.02 * dt;
  slingCheck(p);
  if (p.state !== 'ground') return;
  padCheck(p);
  // swap / pick up / open
  if (!p.zombie) {
    if (inp.swapP) { const l = (p.y || 0) < 20 && !M.gungame ? nearLoot(p) : null; if (l && !(l.cool > G.t && l.coolFor === p)) { if (isChest(l)) openChest(p, l); else pickup(p, l); } else cycle(p); }
    if (inp.prevP) cycle(p, -1); if (inp.nextP) cycle(p, 1);
    if (inp.slot != null && p.guns[inp.slot] && inp.slot !== p.cur) select(p, inp.slot);
    shoot(p, inp, dt);
  }
  p.r = radiusOf(p.mass); p.peak = Math.max(p.peak, p.mass);
  p.flash = Math.max(0, p.flash - dt); p.squash = Math.max(0, p.squash - dt * 2.5); p.hurtT = Math.max(0, p.hurtT - dt);
}
// rocks can be climbed: push into one for a moment and you hop on top. Walk off the edge to drop down.
const rockTop = (o, d) => o.r * (0.3 + 0.72 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.min(d, o.r * 0.95) / o.r, 2))));
function climb(p, inp, dt) {
  if (p.rock) {
    const o = p.rock, d = Math.hypot(p.x - o.x, p.z - o.z);
    o.top = G.t;
    if (d > o.r * 0.86) {
      // off the edge: a little hop outward
      p.rock = null; p.vy = 160; const a = Math.atan2(p.z - o.z, p.x - o.x); p.ex += Math.cos(a) * 260; p.ez += Math.sin(a) * 260;
    } else { const h = rockTop(o, d); p.y += (h - p.y) * Math.min(1, dt * 14); return; }
  }
  if (p.y > 0) {
    p.vy -= 1500 * dt; p.y += p.vy * dt;
    if (p.y <= 0) { const hard = p.padAir && p.vy < -700; p.y = 0; p.vy = 0; p.padAir = false; p.squash = Math.max(p.squash, hard ? 0.9 : 0.5); if (hard) slam(p); }
    if (p.y > 12) return;
  }
  // pushing into a rock that is big enough to stand on
  let hit = null;
  nearObs(p.x, p.z, p.r + 4, o => { if (o.type === 'rock' && o.r >= p.r * 0.75 && Math.hypot(p.x - o.x, p.z - o.z) < o.r + p.r + 3) { hit = o; return true; } return false; });
  const ml = Math.hypot(inp.mx, inp.mz);
  if (hit && ml > 0.4 && p.y === 0) {
    const dx = hit.x - p.x, dz = hit.z - p.z, d = Math.hypot(dx, dz) || 1;
    if ((inp.mx * dx + inp.mz * dz) / (ml * d) > 0.55) p.climbT += dt; else p.climbT = 0;
    if (p.climbT > 0.16) {
      p.climbT = 0; p.rock = hit; hit.top = G.t;
      p.x = hit.x - dx / d * hit.r * 0.55; p.z = hit.z - dz / d * hit.r * 0.55; p.ex *= 0.3; p.ez *= 0.3; p.dvx = p.dvz = 0;
      p.squash = 0.6; puff(p.x, 10, p.z, '#8f83b8', 8, 160, 0.4, 12); mine(p, 'dash');
      return;
    }
  } else p.climbT = 0;
  pushOut(p, p.r);
}
function interact(dt) {
  const ps = G.players;
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i]; if (!alive(a) || a.state !== 'ground') continue;
    for (let j = i + 1; j < ps.length; j++) {
      const b = ps[j]; if (!alive(b) || b.state !== 'ground' || Math.abs((a.y || 0) - (b.y || 0)) > 30) continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01, rr = a.r + b.r;
      if (d > rr + 24) continue;
      if (G.bomb && G.bomb.holder && d < rr + 22) { if (G.bomb.holder === a) tryPass(a, b); else if (G.bomb.holder === b) tryPass(b, a); }
      const nx = dx / d, nz = dz / d;
      if (a.team !== b.team) {
        // zombies bite whoever they touch
        if (G.M.infect && a.zombie !== b.zombie && d < rr + 6) { const zq = a.zombie ? a : b, sq = zq === a ? b : a; hurt(sq, 42 * dt, zq, 'bite', { float: false, noShards: true }); if (G.t - (zq.biteFx || 0) > 0.25) { zq.biteFx = G.t; puff(sq.x, sq.r, sq.z, ZOMBIE_COL, 6, 160, 0.4, 10); } }
        // dash ram
        for (const [p, q] of [[a, b], [b, a]]) if (p.dashT > 0 && !p.rammed && d < rr + 4) { p.rammed = true; hurt(q, 7 + p.mass * 0.05, p, 'ram'); q.ex += (q === b ? nx : -nx) * 500 * knockK(q); q.ez += (q === b ? nz : -nz) * 500 * knockK(q); }
        const big = G.M.bomb || G.M.noEngulf ? null : a.mass > b.mass * 1.18 ? a : b.mass > a.mass * 1.18 ? b : null; // no swallowing in Blob Bomb: it is all touching
        if (big && d < rr + 8 && a.inv <= 0 && b.inv <= 0) {
          const small = big === a ? b : a;
          const m = Math.min(small.mass, 34 * dt * (1 + big.mass / 200));
          small.mass -= m; big.mass += m * 0.85; small.flash = 0.1; small.lastHit = big; small.lastHitT = G.t;
          big.dmg += m;
          if (big.human >= 0 || small.human >= 0) S.sfx.engulf();
          for (const q of [big, small]) if (q.netId != null && G.t - (q.engulfAt || -9) > 0.2) { q.engulfAt = G.t; mine(q, 'engulf'); }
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
    const gv = gravity(b.x, b.z, b.free ? 0.4 : 1.4); b.vx += gv.ax * dt; b.vz += gv.az * dt;
    if (b.tgt) {
      const q = b.tgt;
      if (!alive(q) || q.state !== 'ground' || b.hit.has(q)) b.tgt = null;
      else { const sp = Math.hypot(b.vx, b.vz), a = Math.atan2(b.vz, b.vx), turn = clamp(angDiff(Math.atan2(q.z - b.z, q.x - b.x), a), -S.GUNS.horizon.seek * dt, S.GUNS.horizon.seek * dt); b.vx = Math.cos(a + turn) * sp; b.vz = Math.sin(a + turn) * sp; }
    }
    for (const o of G.orbs) { const dx = o.x - b.x, dz = o.z - b.z, d = Math.hypot(dx, dz); if (d < o.gun.pull && o.team !== b.team) { const a = 1400 * (1 - d / o.gun.pull); b.vx += dx / d * a * dt; b.vz += dz / d * a * dt; } }
    if (b.drag) { const k = Math.exp(-b.drag * dt); b.vx *= k; b.vz *= k; }
    b.x += b.vx * dt; b.z += b.vz * dt;
    if (gv.d < G.hole.r) { if (!b.free) G.holeEaten += b.m; continue; }
    const sp = Math.hypot(b.vx, b.vz);
    if (b.life <= 0 || (b.drag && sp < 140) || Math.hypot(b.x, b.z) > G.M.mapR + 40) { if (!b.free && b.m >= 0.5 && Math.hypot(b.x, b.z) < G.M.mapR) addShard(b.x, b.z, b.m, b.col, b.vx * 0.15, b.vz * 0.15); continue; }
    // shots from high ground sail over rocks and crystals; a rock with someone on top lets shots through to them
    const ob = b.kind === 'myth' ? null : nearObs(b.x, b.z, b.r, o => Math.hypot(b.x - o.x, b.z - o.z) < o.r + b.r && !(b.hy && (o.type === 'rock' || o.type === 'crystal')) && !(o.type === 'rock' && G.t - (o.top || -9) < 0.15));
    if (ob) {
      const a = Math.atan2(b.z - ob.z, b.x - ob.x);
      addShard(ob.x + Math.cos(a) * (ob.r + 8), ob.z + Math.sin(a) * (ob.r + 8), b.m * 0.8, b.col, Math.cos(a) * 60, Math.sin(a) * 60);
      puff(b.x, b.y, b.z, b.col, 5, 150, 0.3, 8); continue;
    }
    if (G.ball && !b.kicked && (b.y || 0) < 130 && Math.hypot(b.x - G.ball.x, b.z - G.ball.z) < G.ball.r + b.r) { kickBall(b); if (!b.hit) continue; b.kicked = true; }
    let dead = false;
    for (const q of G.players) {
      if (q.team === b.team || !alive(q) || q.state !== 'ground') continue;
      if (b.hit && b.hit.has(q)) continue;
      const d = Math.hypot(q.x - b.x, q.z - b.z);
      if (d < q.r + b.r) {
        if (q.inv > 0) { dead = true; break; }
        tryPass(b.owner, q);
        hurt(q, b.m * b.dmg, b.owner, b.gid);
        q.ex += b.vx / sp * (60 + b.m * 22) * knockK(q); q.ez += b.vz / sp * (60 + b.m * 22) * knockK(q);
        puff(b.x, b.y, b.z, b.col, 6, 200, 0.35, 10);
        snd('hit', b.x, b.z, b.m);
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
      if (d < o.gun.pull + q.r) { const a = (o.gun.force || 900) * (1 - d / (o.gun.pull + q.r)); q.ex += dx / d * a * dt; q.ez += dz / d * a * dt; }
      if (d < 60 * o.gun.pull / 280 + q.r * 0.6) o.absorbed += hurt(q, o.gun.dps * o.mul * dt, o.owner, o.gid || 'singularity', { noShards: true, float: false });
    }
    for (const s of G.shards) { const dx = o.x - s.x, dz = o.z - s.z, d = Math.hypot(dx, dz); if (d < o.gun.pull) { if (d < 22) { o.absorbed += s.m; s.m = 0; } else { s.vx += dx / d * 900 * dt; s.vz += dz / d * 900 * dt; } } }
    if (o.life <= 0) {
      burstShards(o.x, o.z, o.absorbed, S.skin(o.owner.skin).base, null, 320);
      puff(o.x, 20, o.z, '#b9a6ff', 30, 420, 0.6, 20); snd('explode', o.x, o.z);
      if (o.mesh) { R.scene.remove(o.mesh); o.mesh = null; }
      return false;
    }
    return true;
  });
}
// shards live in a coarse grid so 250 players and thousands of shards stay cheap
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
    if (!alive(p) || p.state !== 'ground' || (p.y || 0) > 20) continue;
    const mag = hasPw(p, 'magnet'), reach = mag ? 300 : 46;
    nearShards(p.x, p.z, p.r + reach + 14, s => {
      if (s.y > 1 || s.t <= 0.25 || (s.noPick === p && s.t < 1.2)) return;
      const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz);
      if (d < p.r + s.r) { p.mass += s.m; s.m = 0; if (p.human >= 0 || p.netId != null) mine(p, 'pickup', p.pickN = ((p.pickN || 0) + 1) % 24); }
      else if (d < p.r + reach) { const k = mag ? 1500 : 780; s.vx += dx / d * k * dt; s.vz += dz / d * k * dt; }
    });
  }
}
// on the big map, food keeps appearing around whoever is still alive
function feedTheWorld(dt) {
  const M = G.M; if (!M.feed) return;
  const live = G.players.filter(p => alive(p) && p.state === 'ground'); if (!live.length) return;
  G.feedAcc = (G.feedAcc || 0) + dt * M.feed * (modIs('rain') ? 3 : 1);
  while (G.feedAcc >= 1) {
    G.feedAcc--;
    const p = live[Math.floor(Math.random() * live.length)];
    const a = rand(0, TAU), d = rand(500, 1700), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
    if (Math.hypot(x, z) > M.mapR - 60 || Math.hypot(x - G.hole.x, z - G.hole.z) < G.hole.r + 120 || insideObs(x, z, 12)) continue;
    if (modIs('rain')) addShard(x, z, rand(1.5, 4), S.SKINS[Math.floor(Math.random() * S.SKINS.length)].accent, 0, 0, null, rand(300, 600), -200);
    else addShard(x, z, rand(1, 3), null);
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
      const reach = (M.glideSp || 650) * (M.glideT || 3.6) * (M.big ? 0.5 : 0.8);
      const zz = G.zone;
      if (p.landT != null && zz && zz.state !== 'pre') {
        // after a slingshot: glide toward the safe zone
        const w = zz.state === 'wait', cx = w ? zz.nx : zz.x, cz = w ? zz.nz : zz.z, dx = cx - p.x, dz = cz - p.z, d = Math.hypot(dx, dz) || 1, go = Math.min(d, reach * 0.9);
        const s = freeSpot(0, 30, p.x + dx / d * go, p.z + dz / d * go, 400); B.landX = s.x; B.landZ = s.z;
      }
    }
    if (B.landX == null) {
      const reach = (M.glideSp || 650) * (M.glideT || 3.6) * (M.big ? 0.5 : 0.8);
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
    // a red circle on the ground means a meteor is coming: get out
    let met = null; for (const m of G.meteors) if (G.t - m.t0 > sk.react * 0.6 && Math.hypot(m.x - p.x, m.z - p.z) < m.r + p.r + 25) { met = m; break; }
    if (hd < 240 + p.r) { const a = Math.atan2(p.z - G.hole.z, p.x - G.hole.x) + rand(-0.4, 0.4); goal = { x: p.x + Math.cos(a) * 500, z: p.z + Math.sin(a) * 500, mode: 'escape' }; }
    else if (M.ringOut && Math.hypot(p.x, p.z) > M.mapR - 150 - p.r) { goal = { x: p.x * 0.2, z: p.z * 0.2, mode: 'escape', dash: Math.hypot(p.x, p.z) > M.mapR - 70 - p.r && Math.random() < 0.4 }; if (enemy && ed < 300) { B.target = enemy; goal.fight = true; } }
    else if (met) { const a = Math.atan2(p.z - met.z, p.x - met.x) + rand(-0.3, 0.3); goal = { x: met.x + Math.cos(a) * (met.r + p.r + 120), z: met.z + Math.sin(a) * (met.r + p.r + 120), mode: 'escape', dash: Math.random() < 0.4 }; }
    else if (z && z.state !== 'pre' && (Math.hypot(p.x - z.x, p.z - z.z) > z.r - 50 || (z.state === 'wait' && (z.timer < 22 || zoneLate(p)) && Math.hypot(p.x - z.nx, p.z - z.nz) > z.nr - 40))) {
      const early = z.state === 'wait' && (z.timer < 22 || zoneLate(p)), tx = early ? z.nx : z.x, tz = early ? z.nz : z.z;
      goal = { x: tx, z: tz, mode: 'zone' };
      // a long way to go: walk to the nearest slingshot instead
      if (M.big && Math.hypot(tx - p.x, tz - p.z) > 4000) { let sl = null, sd = 3200; const far = Math.hypot(p.x - tx, p.z - tz) + 1500; slingNear(p.x, p.z, sd, q => { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < sd && Math.hypot(q.x - tx, q.z - tz) < far) { sd = d; sl = q; } }); if (sl) { goal.x = sl.x; goal.z = sl.z; goal.sling = true; } }
      if (enemy && ed < 380) { B.target = enemy; goal.fight = true; }
    }
    if (!goal) goal = modeGoal(p, B, enemy, ed);
    // Blob Bomb: the carrier hunts the nearest blob, everyone else keeps away from it
    if (!goal && G.bomb && G.bomb.holder && alive(G.bomb.holder)) {
      const bh = G.bomb.holder;
      if (bh === p && enemy) { if (B.target !== enemy) { B.seenT = G.t; B.target = enemy; } goal = { x: enemy.x, z: enemy.z, mode: 'chase', dash: ed < 280 && Math.random() < 0.5 }; }
      else if (bh !== p && Math.hypot(bh.x - p.x, bh.z - p.z) < 520) { const a = Math.atan2(p.z - bh.z, p.x - bh.x) + rand(-0.5, 0.5); goal = { x: p.x + Math.cos(a) * 500, z: p.z + Math.sin(a) * 500, mode: 'flee' }; if (Math.hypot(bh.x - p.x, bh.z - p.z) < 200 && Math.random() < 0.4) goal.dash = true; }
    }
    // Crown Rush: go for a loose crown, hunt whoever has it, run if it's yours
    if (!goal && G.crown) {
      const C = G.crown, h = C.holder;
      if (!h) goal = { x: C.x, z: C.z, mode: 'crown' };
      else if (h === p) { if (enemy && ed < 420) { const a = Math.atan2(p.z - enemy.z, p.x - enemy.x) + rand(-0.6, 0.6); goal = { x: p.x + Math.cos(a) * 420, z: p.z + Math.sin(a) * 420, mode: 'flee', fight: false }; B.target = enemy; } }
      else if (alive(h) && Math.hypot(h.x - p.x, h.z - p.z) < 1800) { if (B.target !== h) { B.seenT = G.t; B.target = h; } goal = { mode: 'fight' }; }
    }
    if (!goal && enemy && ed < sight) {
      if (B.target !== enemy) { B.seenT = G.t; B.target = enemy; }
      if (p.mass < 16 && enemy.mass > p.mass * 1.3) { const a = Math.atan2(p.z - enemy.z, p.x - enemy.x); goal = { x: p.x + Math.cos(a) * 400, z: p.z + Math.sin(a) * 400, mode: 'flee' }; }
      else goal = { mode: 'fight' };
    }
    // everyone within reach races for the Mythic once it is about to land
    if (!goal && G.mythLoots && !p.guns.some(isMyth)) {
      let ml = null, md = 4000;
      for (const l of G.mythLoots) { if (!l.alive || (l.fly && G.t < l.fly.t0 + l.fly.T - 1.5)) continue; const d = Math.hypot(l.x - p.x, l.z - p.z); if (d < md) { md = d; ml = l; } }
      if (ml) goal = { x: ml.x, z: ml.z, mode: 'loot', loot: ml };
    }
    // supply drops pull in everyone nearby once they are about to land
    if (!goal && G.supplies && G.supplies.length) {
      G.supplies = G.supplies.filter(l => l.alive);
      let sl = null, sd = 1800;
      for (const l of G.supplies) { if (l.fly && G.t < l.fly.t0 + l.fly.T - 2) continue; const d = Math.hypot(l.x - p.x, l.z - p.z); if (d < sd) { sd = d; sl = l; } }
      if (sl) goal = { x: sl.x, z: sl.z, mode: 'loot', loot: sl };
    }
    if (!goal && !p.zombie && !M.gungame) {
      B.target = null;
      let bl = null, bv = 0;
      const val = s => s ? GUN_SCORE[s.id] + s.r * 0.9 : -1;
      const worst = Math.min(val(p.guns[1]), val(p.guns[2]));
      lootNear(p.x, p.z, 650, l => { if (flying(l) || (l.cool > G.t && l.coolFor === p)) return; const d = Math.hypot(l.x - p.x, l.z - p.z); if (d > 650) return; const ch = isChest(l), v = (ch ? CHEST_VAL[l.id] : GUN_SCORE[l.id] + l.r * 0.9 - worst) - d / 600; if (v > bv && (ch || !G.M.only || l.r > p.guns[0].r)) { bv = v; bl = l; } });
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
    B.dash = !!goal.dash;
    if (sk.dodge && B.target) for (const b of G.bullets) { if (b.team === p.team) continue; const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz); if (d < 260 && (dx * b.vx + dz * b.vz) / (d * (Math.hypot(b.vx, b.vz) || 1)) > 0.95 && Math.random() < sk.dodge) { B.dash = true; break; } }
    if (B.target && B.target.mass * 1.25 < p.mass && Math.hypot(B.target.x - p.x, B.target.z - p.z) < 220 && Math.random() < 0.3) B.dash = true;
  }
  const goal = B.goal || { mode: 'wander', x: p.x, z: p.z };
  let tx = goal.x, tz = goal.z;
  const tgt = B.target && alive(B.target) && B.target.state === 'ground' ? B.target : null;
  if (tgt) {
    const dx = tgt.x - p.x, dz = tgt.z - p.z, d = Math.hypot(dx, dz) || 1;
    const gun = p.guns[p.cur], pr = tgt.zombie ? Math.max(380, PREF_RANGE[gun.id]) : PREF_RANGE[gun.id];
    const spd = gun.id === 'lance' ? 2500 : gun.id === 'horizon' ? 2600 : gun.kind === 'ray' ? 1e9 : gun.id === 'spray' ? 940 : 760;
    const lt = d / spd * sk.lead;
    const ax = tgt.x + tgt.vx * lt - p.x, az = tgt.z + tgt.vz * lt - p.z;
    inp.aim = Math.atan2(az, ax) + B.err; inp.aimDist = Math.hypot(ax, az);
    if (goal.mode === 'chase') { tx = tgt.x + tgt.vx * 0.3; tz = tgt.z + tgt.vz * 0.3; }
    else if (goal.mode === 'fight' || goal.fight) {
      const nx = dx / d, nz = dz / d;
      const want = d > pr + 70 ? 1 : d < pr - 70 ? -1 : 0;
      const big = tgt.mass * 1.25 < p.mass && !G.M.noEngulf && !G.M.bomb;
      tx = p.x + nx * (big ? 1 : want) * 200 - nz * B.strafe * 140; tz = p.z + nz * (big ? 1 : want) * 200 + nx * B.strafe * 140;
      if (goal.fight) { tx = (tx + goal.x) / 2; tz = (tz + goal.z) / 2; }
    }
    const ready = G.t - B.seenT > sk.react;
    const range = (S.GUNS[gun.id].range || 400) * 1.05;
    if (ready && d < range + tgt.r && (p.mass > 14 || gun.id === 'leech' || S.GUNS[gun.id].mythic)) {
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
  if (goal.mode === 'ball' && G.ball) { const Bl = G.ball; inp.aim = Math.atan2(Bl.z - p.z, Bl.x - p.x) + B.err * 0.5; inp.aimDist = Math.hypot(Bl.x - p.x, Bl.z - p.z); const gk = S.GUNS[p.guns[p.cur].id].kind; inp.fire = !!goal.shootBall && p.mass > 18 && (gk !== 'charge' || !(p.charging && p.charge > 0.55)); }
  if (p.zombie) inp.fire = false;
  if (goal.mode === 'loot' && goal.loot && goal.loot.alive && Math.hypot(goal.loot.x - p.x, goal.loot.z - p.z) < p.r + 34) inp.swap = !B.prev.swap;
  else if (B.swap) inp.swap = !B.prev.swap;
  inp.dash = B.dash; B.dash = false;
  // edges
  inp.fireP = inp.fire && !B.prev.fire; inp.dashP = inp.dash && !B.prev.dash; inp.swapP = inp.swap && !B.prev.swap;
  B.prev = { fire: inp.fire, dash: inp.dash, swap: inp.swap };
  if (inp.swapP) B.swap = false;
  return inp;
}

// will this bot miss the next circle if it waits for the usual 22 seconds?
function zoneLate(p) {
  const z = G.zone, d = Math.hypot(p.x - z.nx, p.z - z.nz) - z.nr * 0.6;
  return d / (speedOf(p.mass) * 0.75) > z.timer + ZONE[Math.max(0, z.phase)].shrink * G.M.tm * 0.4;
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
function humanInput(p, vw, dt = 0.016) {
  const i = p.human;
  const kp = S.readKP(i);
  const tp = touch && S.touchOn ? touch.read(i) : null;
  let mx = kp.mx, my = kp.my;
  if (tp && tp.stick) { mx += tp.stick.x; my += tp.stick.y; }
  const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
  const tb = tp ? tp.btn : new Set();
  const prev = G.prevTouch[i] || new Set();
  const mouseOK = i === 0 && !S.touchOn && S.mouseActive() && inView(vw, S.mouse.x, S.mouse.y);
  const locked = i === 0 && S.mouse.locked && views.length === 1;
  const inp = { mx, mz: my, fire: kp.fire || tb.has('fire') || ((mouseOK || locked) && S.mouse.l), dash: kp.dash || tb.has('dash') || ((mouseOK || locked) && S.mouse.r), swap: kp.swap || tb.has('swap'),
    prev: kp.prev, next: kp.next, map: kp.map || tb.has('map'), s1: kp.s1, s2: kp.s2, s3: kp.s3, zin: kp.zin || tb.has('zin'), zout: kp.zout || tb.has('zout'), view: kp.view, aim: null, aimDist: null };
  if (tb.has('pause') && !prev.has('pause')) pause(true);
  G.prevTouch[i] = new Set(tb);
  S.edges(i, inp);
  inp.slot = inp.s1P ? 0 : inp.s2P ? 1 : inp.s3P ? 2 : null;
  // first person: a key (V by default) switches the camera into the blob's eyes
  if (inp.viewP && !S.touchOn) setFP(vw, !vw.fp);
  // the map: toggle it, zoom it with the wheel, keys, d-pad or its touch buttons
  if (inp.mapP) { vw.map = !vw.map; vw.mapZ = 1; if (touch && S.touchOn) layoutTouch(); mine(vw.p, 'click'); }
  const wheel = i === 0 && !S.touchOn && inView(vw, S.mouse.x, S.mouse.y) ? S.mouse.wheel : 0;
  if (wheel) S.mouse.wheel = 0; // used once, even if the game steps twice this frame
  if (vw.map) {
    const z = (inp.zinP ? 1 : 0) - (inp.zoutP ? 1 : 0) - Math.sign(wheel);
    if (z) vw.mapZ = clamp((vw.mapZ || 1) * (z > 0 ? 2 : 0.5), 1, 16);
  } else if (wheel) { if (wheel > 0) inp.nextP = true; else inp.prevP = true; }
  if (p.state !== 'ground') { if (i === 0) { S.mouse.lockDX = 0; S.mouse.lockDY = 0; } return inp; }
  if (vw.fp && !S.touchOn) {
    // move relative to where you look; the mouse (once captured) or the right stick turns you
    let fwd = -kp.my, str = 0, turn = 0;
    if (kp.pad) { const ax0 = S.pads[i] ? (Math.abs(S.pads[i].axes[0] || 0) > 0.22 ? S.pads[i].axes[0] : 0) : 0; str = ax0; turn = kp.ax * 1.2 + (kp.mx - ax0); vw.pitch = clamp((vw.pitch || 0) - kp.ay * dt * 1.4, -0.5, 0.35); }
    else if (locked) str = kp.mx; else turn = kp.mx;
    if (locked) { vw.yaw += S.mouse.lockDX * 0.0024; vw.pitch = clamp((vw.pitch || 0) - S.mouse.lockDY * 0.0018, -0.5, 0.35); }
    if (i === 0) { S.mouse.lockDX = 0; S.mouse.lockDY = 0; }
    vw.yaw += turn * 2.7 * dt;
    const a = vw.yaw, c = Math.cos(a), sn = Math.sin(a);
    let wx = c * fwd - sn * str, wz = sn * fwd + c * str; const wl = Math.hypot(wx, wz); if (wl > 1) { wx /= wl; wz /= wl; }
    inp.mx = wx; inp.mz = wz; inp.aim = a; inp.aimDist = 420;
    // without a mouse, a little help: shots bend onto an enemy right in front of you
    if (!locked) { const tg = autoTarget(p, a, 0.13, 620); if (tg) inp.aim = Math.atan2(tg.z - p.z, tg.x - p.x); }
    return inp;
  }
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

function setFP(vw, on) {
  vw.fp = !!on; vw.yaw = vw.p.aim || 0; vw.pitch = 0;
  const fp = Array.isArray(S.profile.fp) ? S.profile.fp.slice(0, 2) : [false, false]; fp[vw.i] = vw.fp; S.profile.fp = fp; S.saveProfile();
  if (!vw.fp && document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
  mine(vw.p, 'click');
}
function wantLock() { return !!G && !G.paused && !G.over && views.length === 1 && views[0].fp && !S.touchOn && !S.resultsCard.open; }

// ----------------------------------------------------------------------
//  step
// ----------------------------------------------------------------------
function step(dt) {
  const M = G.M;
  G.t += dt;
  if (G.comet) { const c = G.comet; c.t += dt; c.a += c.w * dt; c.x = Math.cos(c.a) * c.r; c.z = Math.sin(c.a) * c.r; }
  const hp = holeAt(G.t); G.hole.x = hp.x; G.hole.z = hp.z; G.hole.r = (holeR() + Math.min(60, Math.sqrt(G.holeEaten) * 0.8)) * holeK();
  rollNova(dt);
  updateZone(dt);
  for (const p of G.players) {
    if (p.state === 'dead') {
      if (M.respawn && !G.over && G.t >= p.respawnT) spawnGround(p, false);
      continue;
    }
    const vw = p.human >= 0 ? views.find(v => v.p === p) : null;
    const inp = vw ? humanInput(p, vw, dt) : G.net === 'host' && p.netId != null && netLive(p.netId) ? netInput(p) : botInput(p, dt);
    updatePlayer(p, inp, dt);
  }
  // humans who are dead still read edges so a held key does not fire on respawn
  for (const vw of views) if (!alive(vw.p)) { const kp = S.readKP(vw.i); S.edges(vw.i, kp); if (touch && S.touchOn) { const tp = touch.read(vw.i); if (tp.btn.has('pause') && !(G.prevTouch[vw.i] || new Set()).has('pause')) pause(true); G.prevTouch[vw.i] = new Set(tp.btn); } }
  interact(dt);
  updateBullets(dt);
  updateOrbs(dt);
  updateShards(dt);
  feedTheWorld(dt);
  updateMeteors(dt);
  bombStep(dt);
  crownStep(dt);
  modesStep(dt);
  if (M.rain || (modIs('rain') && !M.feed)) { G.rainAcc += dt * (M.rain ? 26 : 12); while (G.rainAcc >= 1) { G.rainAcc--; const s = freeSpot(M.h0 + 60, 6); const big = Math.random() < 0.05; addShard(s.x, s.z, big ? rand(6, 10) : rand(1, 3.2), S.SKINS[Math.floor(Math.random() * S.SKINS.length)].accent, 0, 0, null, rand(300, 600), -200); } }
  if (G.lootQueue) { G.lootQueue = G.lootQueue.filter(q => { if (G.t < q.t) return true; const s = G.lootSpots[Math.floor(Math.random() * G.lootSpots.length)] || freeSpot(M.h0 + 200); if (Math.random() < 0.3) addLoot(s.x, s.z, Math.random() < 0.12 ? 'gold' : 'chest', 0); else addLoot(s.x, s.z, pickGun(), pickRarity(G.mode === 'rumble' ? 0.05 : 0)); return false; }); }
  if (!G.over && G.t >= G.supplyAt && !M.only && !M.noSupply) { G.supplyAt = G.t + (M.big ? 55 : 45) / (modIs('storm') ? 3 : 1); if (G.players.some(q => alive(q) && q.state === 'ground')) supplyDrop(); }
  for (const pt of G.parts) { pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt; pt.vy -= 300 * dt; pt.vx *= 0.97; pt.vz *= 0.97; }
  G.parts = G.parts.filter(pt => pt.life > 0);
  for (const f of G.floats) f.t += dt;
  G.floats = G.floats.filter(f => f.t < 0.9);
  for (const p of G.players) if (alive(p)) p.survive = G.t;
  if (!G.over) {
    if (G.mode === 'rumble' && (G.teamScore[0] >= M.scoreTo || G.teamScore[1] >= M.scoreTo || G.t >= M.limit)) finish(1.2);
    if (G.mode === 'gorge' && G.t >= M.limit) finish(0.6);
    if ((G.mode === 'crown' || M.pts || M.infect || M.ball) && M.limit && G.t >= M.limit) finish(0.6);
    if ((G.mode === 'meteor' || M.lives) && M.limit && G.t >= M.limit) {
      // still standing at the end: ranked by lives left, then size
      G.players.filter(q => alive(q) || (M.lives && q.lives > 0)).sort((a, b) => (b.lives || 0) - (a.lives || 0) || b.kills - a.kills || b.mass - a.mass).forEach((q, i) => { q.place = i + 1; G.teamPlace[q.team] = i + 1; });
      finish(0.6);
    }
    if (M.drop && G.t > 1 && G.aliveTeams === 0) checkTeams(null);
  }
  if (G.over && !G.shown && G.t >= G.endAt) showResults();
}
function finish(delay) { if (G.over) return; G.over = true; G.endAt = G.t + delay; }
function showResults() {
  if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
  G.shown = true;
  const M = G.M;
  const hs = G.players.filter(p => p.human >= 0).sort((a, b) => a.human - b.human);
  const m = S.mode(G.mode);
  let place, title, color = S.COL.text, win = false;
  const both = f => hs.map(f).join(' · ');
  const rows = [];
  if (M.ball) {
    const my = hs[0].team, a = G.teamScore[my], b = G.teamScore[1 - my];
    win = a > b; place = win ? 'Win' : a === b ? 'Draw' : 'Loss'; title = win ? 'Back of the net' : a === b ? 'Honours even' : 'Beaten on the pitch';
    rows.push(['Score', `${a} – ${b}`], ['Your goals', both(h => h.pts | 0)]);
  } else if (M.infect) {
    const surv = G.players.some(q => q.team === 0), my = hs.some(h => h.team === 0);
    win = surv ? my : hs.some(h => h.p0);
    place = win ? 'Win' : 'Loss'; title = surv ? (my ? 'You survived the outbreak' : 'Some survivors got away') : win ? 'Patient zero wins' : 'The horde took everyone';
    rows.push(['Survivors left', String(G.players.filter(q => q.team === 0).length)], ['You ended as', both(h => (h.team === 0 ? 'Survivor' : 'Zombie'))]);
  } else if (M.pts) {
    const info = PTS[G.mode], rank = G.players.slice().sort((x, y) => (y.pts || 0) - (x.pts || 0));
    const best = Math.min(...hs.map(h => rank.indexOf(h) + 1));
    win = best === 1; place = '#' + best; title = win ? info.win : info.lose(rank[0].name);
    rows.push([info.row, both(h => ptsShow(h))]);
  } else if (G.mode === 'rumble') {
    const my = hs[0].team, a = G.teamScore[my], b = G.teamScore[1 - my];
    win = a > b; place = win ? 'Win' : a === b ? 'Draw' : 'Loss'; title = win ? 'Your team ruled the horizon' : a === b ? 'Dead even' : 'The other team took it';
    rows.push(['Team pops', `${a} – ${b}`]);
  } else if (G.mode === 'gorge') {
    const rank = G.players.slice().sort((x, y) => (alive(y) ? y.mass : 0) - (alive(x) ? x.mass : 0));
    const best = Math.min(...hs.map(h => rank.indexOf(h) + 1));
    win = best === 1; place = '#' + best; title = win ? 'Biggest blob in the room' : `${rank[0].name} ate the most`;
    rows.push(['Final mass', both(h => alive(h) ? Math.round(h.mass) : 0)]);
  } else if (G.mode === 'crown') {
    const rank = G.players.slice().sort((x, y) => (y.crownS || 0) - (x.crownS || 0));
    const best = Math.min(...hs.map(h => rank.indexOf(h) + 1));
    win = best === 1; place = '#' + best; title = win ? 'Long live the king' : `${rank[0].name} kept the crown`;
    rows.push(['Crown time', both(h => `${Math.floor(h.crownS || 0)}s of ${M.scoreTo}`)]);
  } else {
    const pl = Math.min(...hs.map(h => h.place || (G.aliveTeams + 1)));
    win = pl === 1; place = '#' + pl;
    const k = hs[0];
    title = win ? (G.teamSize > 1 ? 'Last party standing' : 'Last blob standing') : (k.killer ? `Popped by ${k.killer}` : 'Out of the match');
    rows.push(['Placement', `${pl} of ${G.teamCount} ${G.teamSize > 1 ? 'parties' : 'players'}`]);
  }
  if (win) color = S.COL.sol;
  // Goo and Molt XP for this device's players
  if (!G.reward && S.award) {
    const kills = hs.reduce((a, h) => a + (h.kills || 0), 0), survive = Math.max(...hs.map(h => h.survive || 0));
    let pl = 1, of = 2;
    if (G.mode === 'rumble' || M.ball || M.infect) { pl = win ? 1 : 2; }
    else if (G.mode === 'gorge' || G.mode === 'crown' || M.pts) { pl = parseInt(place.slice(1), 10) || G.players.length; of = G.players.length; }
    else { pl = parseInt(place.slice(1), 10) || G.teamCount; of = G.teamCount; }
    G.reward = S.award({ mode: G.mode, place: pl, of, kills, win, survive, streak: Math.max(...hs.map(h => h.bestStreak || 0)) });
  }
  if (hs.length > 1) rows.push(['', hs.map(h => h.name).join(' · ')]);
  rows.push(['Pops', both(h => h.kills)], ['Best streak', both(h => h.bestStreak || 0)], ['Damage dealt', both(h => Math.round(h.dmg))], ['Peak mass', both(h => Math.round(h.peak))], ['Mass fired', both(h => Math.round(h.shot))], ['Time alive', both(h => S.fmtTime(h.survive))]);
  const again = G.net === 'client' ? () => { $('resTitle').textContent = 'Waiting for the host to start the next match'; } : () => { S.resultsCard.hide(); start(G.cfg); };
  S.resultsCard.show({ eyebrow: m.name + (G.net ? ' · online' : ''), place, title, color, rows, onAgain: again, reward: G.reward, win });
  if (G.net === 'host') netEnd();
  if (win) S.victoryFx.play({ sub: title }); else S.sfx.defeat();
}
function pause(on) {
  if (!G || G.over && on) return;
  if (G.net) {
    // an online match never stops: the menu just sits on top
    if (on) S.pauseCard.show({ onResume: () => S.pauseCard.hide(), onRestart: G.net === 'host' ? () => { S.pauseCard.hide(); start(G.cfg); } : null });
    else S.pauseCard.hide();
    S.keys.clear(); return;
  }
  G.paused = on;
  if (on && document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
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
function chestMesh(l) {
  const T = THREE, C = CHESTS[l.id], k = l.id === 'chest' ? 1 : l.id === 'gold' ? 1.15 : 1.4;
  if (!R.chestRes) R.chestRes = {};
  if (!R.chestGeo) R.chestGeo = { box: new T.BoxGeometry(1, 1, 1), chute: new T.SphereGeometry(1, 20, 10, 0, TAU, 0, Math.PI / 2), line: new T.CylinderGeometry(0.6, 0.6, 1, 4) };
  let m = R.chestRes[l.id];
  if (!m) {
    const fancy = l.id !== 'chest';
    m = R.chestRes[l.id] = {
      body: new T.MeshStandardMaterial({ color: C.col, roughness: fancy ? 0.3 : 0.7, metalness: fancy ? 0.55 : 0.05, emissive: C.col, emissiveIntensity: fancy ? 0.3 : 0.08 }),
      trim: new T.MeshStandardMaterial({ color: l.id === 'chest' ? '#5a3418' : C.trim, roughness: 0.35, metalness: 0.7, emissive: C.trim, emissiveIntensity: fancy ? 0.35 : 0.05 }),
      lock: new T.MeshBasicMaterial({ color: C.trim }),
      seam: new T.MeshBasicMaterial({ color: C.trim, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false }),
      beam: new T.MeshBasicMaterial({ color: C.col, transparent: true, opacity: l.id === 'supply' ? 0.26 : 0.12, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }),
      ring: new T.MeshBasicMaterial({ color: C.col, transparent: true, opacity: 0.75 }),
      chute: new T.MeshStandardMaterial({ color: '#e8fbff', emissive: C.col, emissiveIntensity: 0.25, side: T.DoubleSide, roughness: 0.6 }),
    };
  }
  const geo = R.chestGeo, g = new T.Group(), c = new T.Group(); c.scale.setScalar(k); g.add(c);
  const box = (mat, w, h, d, x, y, z, par = c) => { const b = new T.Mesh(geo.box, mat); b.scale.set(w, h, d); b.position.set(x, y, z); par.add(b); return b; };
  box(m.body, 44, 22, 28, 0, 11, 0);
  box(m.trim, 46, 3, 30, 0, 2, 0);
  for (const sx of [-1, 1]) box(m.trim, 4, 23, 30, sx * 15, 11.5, 0);
  const seam = box(m.seam, 43, 1.6, 27, 0, 22.4, 0);
  const lid = new T.Group(); lid.position.set(0, 22.5, -14); c.add(lid);
  box(m.body, 44, 9, 28, 0, 4.5, 14, lid); box(m.trim, 46, 2, 30, 0, 9, 14, lid);
  for (const sx of [-1, 1]) box(m.trim, 4, 9.4, 30, sx * 15, 4.6, 14, lid);
  box(m.lock, 6, 7, 2, 0, 1, 29.2, lid);
  c.rotation.y = l.t; // each chest faces its own way
  let beam = null;
  if (l.id === 'supply') { beam = new T.Mesh(R.lootGeo.myth, m.beam); beam.position.y = 3500; beam.renderOrder = 2; g.add(beam); }
  else if (l.id === 'gold') { beam = new T.Mesh(R.lootGeo.beam, m.beam); beam.scale.set(2.2, 1.3, 2.2); beam.position.y = 100; g.add(beam); }
  const ring = new T.Mesh(R.lootGeo.ring, m.ring); ring.rotation.x = -Math.PI / 2; ring.position.y = 1; ring.scale.setScalar(k * (l.id === 'supply' ? 1.8 : 1.15)); g.add(ring);
  let chute = null;
  if (l.id === 'supply') {
    chute = new T.Group(); const dome = new T.Mesh(geo.chute, m.chute); dome.scale.set(46, 30, 46); dome.position.y = 95; chute.add(dome);
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.78, ln = new T.Mesh(geo.line, m.trim); ln.scale.set(1, 70, 1); ln.position.set(Math.cos(a) * 22, 62, Math.sin(a) * 22); ln.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3); chute.add(ln); }
    c.add(chute);
  }
  g.position.set(l.x, 0, l.z); g.userData = { chest: true, lid, seam, beam, ring, chute, c };
  R.scene.add(g); l.mesh = g;
}
function lootMesh(l) {
  const T = THREE;
  if (!R.lootRes) R.lootRes = S.RARITY.map(r => ({ beam: new T.MeshBasicMaterial({ color: r.col, transparent: true, opacity: 0.13, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }), ring: new T.MeshBasicMaterial({ color: r.col, transparent: true, opacity: 0.8 }) }));
  if (!R.lootGeo) R.lootGeo = { beam: new T.CylinderGeometry(3, 8, 150, 10, 1, true), ring: new T.RingGeometry(24, 29, 32), myth: new T.CylinderGeometry(22, 80, 7000, 16, 1, true) };
  if (isChest(l)) return chestMesh(l);
  const g = new T.Group(), myth = l.r === MYTH;
  const gun = gunClone(l.id, l.r); gun.scale.setScalar(myth ? 64 : 40); gun.position.y = 32; g.add(gun);
  // the Mythic's beam reaches the sky so it can be seen from across the map
  const beam = myth ? new T.Mesh(R.lootGeo.myth, R.lootRes[l.r].beam) : new T.Mesh(R.lootGeo.beam, R.lootRes[l.r].beam); beam.position.y = myth ? 3500 : 75; g.add(beam);
  if (myth) { R.lootRes[l.r].beam.opacity = 0.3; beam.renderOrder = 2; }
  const ring = new T.Mesh(R.lootGeo.ring, R.lootRes[l.r].ring); ring.rotation.x = -Math.PI / 2; ring.position.y = 1; if (myth) ring.scale.setScalar(2.4); g.add(ring);
  g.position.set(l.x, 0, l.z); g.userData.gun = gun; g.userData.beam = beam; g.userData.ring = ring;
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
  // slingshot pads at the heart of every landmark on the big map
  R.slings = [];
  if (M.big) {
    const padMat = new T.MeshBasicMaterial({ color: S.COL.ally, transparent: true, opacity: 0.75, depthWrite: false }), padIn = new T.MeshBasicMaterial({ color: S.COL.ally, transparent: true, opacity: 0.16, depthWrite: false });
    const rg = new T.RingGeometry(SLING_R * 0.78, SLING_R, 48), cg = new T.CircleGeometry(SLING_R * 0.78, 48);
    for (let i = 0; i < SLING_POOL; i++) { const g = new T.Group(); const a = new T.Mesh(rg, padMat), b = new T.Mesh(cg, padIn); a.rotation.x = b.rotation.x = -Math.PI / 2; a.position.y = 1.6; b.position.y = 1.4; g.add(a, b); g.visible = false; scene.add(g); R.slings.push(g); }
  }
  // launch pads
  R.pads = [];
  if (G.pads && G.pads.length) {
    const T2 = T, ringM = new T2.MeshBasicMaterial({ color: PAD_COL, transparent: true, opacity: 0.85, depthWrite: false }), inM = new T2.MeshBasicMaterial({ color: PAD_COL, transparent: true, opacity: 0.22, depthWrite: false }), arM = new T2.MeshBasicMaterial({ color: '#ffe2c0', transparent: true, opacity: 0.7, depthWrite: false });
    const rg2 = new T2.RingGeometry(PAD_R * 0.8, PAD_R, 40), cg2 = new T2.CircleGeometry(PAD_R * 0.8, 40), ag = new T2.RingGeometry(PAD_R * 0.3, PAD_R * 0.42, 3);
    for (let i = 0; i < Math.min(PAD_POOL, G.pads.length); i++) { const g2 = new T2.Group(); const a = new T2.Mesh(rg2, ringM), b = new T2.Mesh(cg2, inM), c = new T2.Mesh(ag, arM); for (const m of [a, b, c]) m.rotation.x = -Math.PI / 2; a.position.y = 1.8; b.position.y = 1.5; c.position.y = 2; g2.add(a, b, c); g2.visible = false; g2.userData.arrow = c; scene.add(g2); R.pads.push(g2); }
  }
  // meteors, the bomb and the crown
  R.metMesh = new T.InstancedMesh(new T.DodecahedronGeometry(1, 0), new T.MeshStandardMaterial({ color: 0x3a2418, roughness: 0.8, emissive: MET_COL, emissiveIntensity: 0.55, flatShading: true }), 80);
  R.metMesh.frustumCulled = false; R.metMesh.count = 0; scene.add(R.metMesh);
  const disc = new T.CircleGeometry(1, 40); disc.rotateX(-Math.PI / 2);
  R.metZone = new T.InstancedMesh(disc, new T.MeshBasicMaterial({ color: '#ff3d3d', transparent: true, opacity: 0.16, depthWrite: false }), 80);
  R.metFill = new T.InstancedMesh(disc, new T.MeshBasicMaterial({ color: MET_COL, transparent: true, opacity: 0.32, depthWrite: false }), 80);
  for (const m of [R.metZone, R.metFill]) { m.frustumCulled = false; m.count = 0; m.renderOrder = 1; scene.add(m); }
  if (G.bomb) {
    const b = new T.Group(), body = new T.Mesh(new T.SphereGeometry(1, 24, 16), new T.MeshStandardMaterial({ color: 0x3a2d52, roughness: 0.3, metalness: 0.35, emissive: BOMB_COL, emissiveIntensity: 0.25 }));
    const cap = new T.Mesh(new T.CylinderGeometry(0.32, 0.38, 0.3, 12), new T.MeshStandardMaterial({ color: 0x9a8fb8, metalness: 0.8, roughness: 0.3 })); cap.position.y = 0.95;
    const fuse = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 0.5, 6), new T.MeshBasicMaterial({ color: 0xd9b27a })); fuse.position.set(0.12, 1.3, 0); fuse.rotation.z = -0.4;
    const shine = new T.Mesh(new T.SphereGeometry(0.22, 10, 8), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 })); shine.position.set(-0.4, 0.45, 0.6);
    b.add(body, cap, fuse, shine); b.scale.setScalar(16); b.visible = false; scene.add(b); R.bombObj = b; R.bombBody = body;
  }
  if (G.crown) {
    const c = new T.Group(), gold = new T.MeshStandardMaterial({ color: CROWN_COL, metalness: 0.85, roughness: 0.25, emissive: '#7a4a00', emissiveIntensity: 0.5, side: T.DoubleSide });
    const band = new T.Mesh(new T.CylinderGeometry(1, 1, 0.55, 20, 1, true), gold); c.add(band);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU, sp = new T.Mesh(new T.ConeGeometry(0.24, 0.75, 8), gold); sp.position.set(Math.cos(a) * 0.92, 0.6, Math.sin(a) * 0.92); c.add(sp);
      const gem = new T.Mesh(new T.SphereGeometry(0.11, 8, 6), new T.MeshBasicMaterial({ color: ['#ff3d6e', '#4da3ff', '#5ef0c8'][i % 3] })); gem.position.set(Math.cos(a + 0.52) * 1.01, 0, Math.sin(a + 0.52) * 1.01); c.add(gem);
    }
    c.scale.setScalar(15); scene.add(c); R.crownObj = c;
    const beam = new T.Mesh(new T.CylinderGeometry(8, 22, 900, 14, 1, true), new T.MeshBasicMaterial({ color: CROWN_COL, transparent: true, opacity: 0.16, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
    beam.position.y = 450; scene.add(beam); R.crownBeam = beam;
  }
  if (G.hill) {
    // the hill: a ring on the floor, a soft fill and a tall beam so you can find it
    const H = G.hill, grp = new T.Group();
    const ring = new T.Mesh(new T.RingGeometry(H.r - 10, H.r, 72), new T.MeshBasicMaterial({ color: HILL_COL, transparent: true, opacity: 0.9, depthWrite: false }));
    const fill = new T.Mesh(new T.CircleGeometry(H.r - 10, 72), new T.MeshBasicMaterial({ color: HILL_COL, transparent: true, opacity: 0.12, depthWrite: false }));
    const beam = new T.Mesh(new T.CylinderGeometry(H.r * 0.18, H.r * 0.5, 1200, 24, 1, true), new T.MeshBasicMaterial({ color: HILL_COL, transparent: true, opacity: 0.1, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
    ring.rotation.x = fill.rotation.x = -Math.PI / 2; ring.position.y = 2.2; fill.position.y = 1.8; beam.position.y = 600;
    grp.add(ring, fill, beam); scene.add(grp); R.hill = { grp, ring, fill, beam };
  }
  if (G.ball) {
    // the ball: a white sphere with dark patches, drawn on a canvas
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const c2 = cv.getContext('2d');
    c2.fillStyle = '#f4f0ff'; c2.fillRect(0, 0, 256, 128);
    c2.fillStyle = '#2a2140'; for (let i = 0; i < 12; i++) { const x = (i % 6) * 43 + (i > 5 ? 21 : 0), y = i > 5 ? 88 : 34; c2.beginPath(); for (let k = 0; k < 5; k++) { const a = k / 5 * TAU - Math.PI / 2; c2.lineTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14); } c2.closePath(); c2.fill(); }
    c2.fillStyle = '#ff5a8a'; c2.fillRect(0, 60, 256, 8);
    const tex = new T.CanvasTexture(cv);
    const ball = new T.Mesh(new T.SphereGeometry(1, 32, 20), new T.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.05, emissive: '#221a33', emissiveIntensity: 0.6 }));
    ball.scale.setScalar(G.ball.r); scene.add(ball); R.ball = ball;
    const shadow = new T.Mesh(new T.CircleGeometry(G.ball.r * 0.95, 32), new T.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.35, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 1.2; scene.add(shadow); R.ballShadow = shadow;
    // goals, the halfway line and the centre circle
    const gx = goalX();
    for (const sd of [-1, 1]) {
      const team = sd < 0 ? 0 : 1, gc = team === 0 ? '#4da3ff' : '#ff5a6e';
      const ring = new T.Mesh(new T.RingGeometry(GOAL_R - 10, GOAL_R, 64), new T.MeshBasicMaterial({ color: gc, transparent: true, opacity: 0.9, depthWrite: false }));
      const fill = new T.Mesh(new T.CircleGeometry(GOAL_R - 10, 64), new T.MeshBasicMaterial({ color: gc, transparent: true, opacity: 0.18, depthWrite: false }));
      ring.rotation.x = fill.rotation.x = -Math.PI / 2; ring.position.set(sd * gx, 2.4, 0); fill.position.set(sd * gx, 2, 0); scene.add(ring, fill);
      for (const pz of [-1, 1]) { const post = new T.Mesh(new T.CylinderGeometry(7, 7, 120, 10), new T.MeshStandardMaterial({ color: '#ffffff', emissive: gc, emissiveIntensity: 0.5 })); post.position.set(sd * gx, 60, pz * GOAL_R); scene.add(post); }
    }
    const lineM = new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, depthWrite: false });
    const mid = new T.Mesh(new T.PlaneGeometry(8, M.mapR * 2), lineM); mid.rotation.x = -Math.PI / 2; mid.position.y = 1.6; scene.add(mid);
    const cc = new T.Mesh(new T.RingGeometry(210, 218, 64), lineM); cc.rotation.x = -Math.PI / 2; cc.position.y = 1.6; scene.add(cc);
  }
  if (G.M.ringOut) {
    // Horizon Sumo: a glowing lip round the edge of the platform
    const lip = new T.Mesh(new T.RingGeometry(M.mapR - 14, M.mapR, 120), new T.MeshBasicMaterial({ color: SUMO_COL, transparent: true, opacity: 0.8, depthWrite: false }));
    lip.rotation.x = -Math.PI / 2; lip.position.y = 2.5; scene.add(lip); R.lip = lip;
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
  // supernova shockwave and flash
  R.boom = new T.Mesh(new T.RingGeometry(0.9, 1, 128), new T.MeshBasicMaterial({ color: S.RARITY[MYTH].col, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false }));
  R.boom.rotation.x = -Math.PI / 2; R.boom.visible = false; scene.add(R.boom);
  R.boomFlash = new T.Sprite(new T.SpriteMaterial({ map: tx.glow, color: '#ffffff', blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); R.boomFlash.visible = false; scene.add(R.boomFlash);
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
// where the minimap sits in a view; tapping it opens the big map
function miniRect(W, H, li) { const mr = clamp(Math.min(W, H) * 0.14, 48, 92); return { mr, mx: W - li.r - mr - 14, my: li.t + mr + 14 }; }
function buttonsFor(vw, li) {
  const u = clamp(Math.min(vw.w, vw.h) * 0.1, 30, 58), mm = miniRect(vw.w, vw.h, li);
  const extra = [{ id: 'map', fx: mm.mx / vw.w, fy: mm.my / vw.h, r: mm.mr * 0.8, label: '', hidden: true }];
  if (vw.map) extra.push({ id: 'zin', fx: mm.mx / vw.w, fy: (mm.my + mm.mr + 46) / vw.h, r: 22, label: '+' }, { id: 'zout', fx: mm.mx / vw.w, fy: (mm.my + mm.mr + 100) / vw.h, r: 22, label: '−' });
  return [...extra,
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
function layoutTouch() {
  if (touch) touch.setZones(S.touchOn ? views.map(vw => ({ x: vw.x, y: vw.y, w: vw.w, h: vw.h, player: vw.i, rot: vw.rot, buttons: buttonsFor(vw, vw.li) })) : []);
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
    Object.assign(vw, { p: hs[i], i: hs[i].human, cam: o ? o.cam : new THREE.PerspectiveCamera(46, 1, 5, 24000), cx: o ? o.cx : 0, cz: o ? o.cz : 0, D: o ? o.D : G.M.mapR * 2, shake: 0, hurt: 0, map: o ? o.map : false, mapZ: o ? o.mapZ : 1,
      fp: o ? o.fp : !!(Array.isArray(S.profile.fp) && S.profile.fp[hs[i].human]), yaw: o ? o.yaw : 0, pitch: o ? o.pitch : 0 });
    vw.li = localInsets(vw);
  });
  G.touchState = S.touchOn;
  layoutTouch();
}
function spectateTarget(p) {
  const mates = G.players.filter(q => q.team === p.team && alive(q) && q.state !== 'orbit');
  if (mates.length && !G.M.infect) return mates[0];
  if (G.M.lives) { const any = G.players.filter(q => q !== p && alive(q) && q.state === 'ground').sort((a, b) => b.kills - a.kills)[0]; if (any) return any; }
  if (G.net === 'host') { const pal = G.players.find(q => q.netId != null && alive(q) && q.state !== 'orbit'); if (pal) return pal; }
  return null;
}
function viewTarget(vw) {
  const p = vw.p, M = G.M;
  const k = Math.pow(clamp(vw.h / vw.w, 1, 2.2), 0.55) * (S.touchOn ? 1.22 : 1);
  if (p.state === 'orbit') return { x: G.comet.x * 0.45, z: G.comet.z * 0.45, D: M.mapR * 1.75 * k, label: null };
  if (p.state === 'glide') return { x: p.x, z: p.z, D: lerp(760, M.mapR * (M.big ? 0.42 : 1.1), Math.pow(p.glide / (M.glideT || 3.6), M.big ? 1.6 : 1)) * k };
  if (!alive(p)) {
    if ((!M.respawn || (M.lives && p.lives <= 0)) && !G.over) { const s = spectateTarget(p); if (s) { vw.spect = s; return { x: s.x, z: s.z, D: (s.state === 'glide' ? 1400 : 680 + s.r * 6) * k }; } }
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
    const vis = (p.state === 'ground' || p.state === 'glide') && !p.netHidden && nearView(p.x, p.z, p.state === 'glide' ? 1200 : 300, 16000);
    p.blob.root.visible = vis; p.ring.visible = vis && p.state === 'ground'; p.shadow.visible = vis;
    if (!vis) continue;
    const gs = p.guns[p.cur], key = gs ? gs.id + gs.r : '';
    if (key !== p.gunKey) { if (p.gunObj) p.blob.hold.remove(p.gunObj); p.gunObj = null; if (gs) { p.gunObj = gunClone(gs.id, gs.r); p.gunObj.position.set(0.42, -0.12, 0.8); p.gunObj.scale.setScalar(0.8); p.blob.hold.add(p.gunObj); } p.gunKey = key; }
    if (p.gunObj) p.gunObj.visible = p.state === 'ground';
    p.blob.pose({ x: p.x, y: p.y, z: p.z, r: p.r, aim: p.aim, look: p.aim, vx: p.vx + p.dvx, vz: p.vz + p.dvz, t: t + p.id, dt, charge: p.charge, squash: p.squash, flash: p.flash,
      opacity: p.inv > 0 && p.state === 'ground' ? 0.55 + 0.3 * Math.sin(t * 22) : 1, dash: p.dashT > 0, nervous: p.mass < 15 ? 1 : 0 });
    const gy = p.state === 'ground' ? (p.y || 0) : 0;
    p.ring.position.set(p.x, gy + 1.2, p.z); p.ring.scale.setScalar(p.r);
    const hs = p.state === 'glide' ? 1 + p.y / 500 : 1;
    p.shadow.position.set(p.x, gy + 0.9, p.z); p.shadow.scale.setScalar(p.r * 1.02 * hs); p.shadow.material.opacity = 0.33;
    const bc = S.color(S.skin(p.skin).base);
    if (p.state === 'glide') for (let i = 0; i < 6; i++) glow.add(p.x - p.vx * i * 0.02, p.y + p.r + i * 18, p.z - p.vz * i * 0.02, bc, 0.4 * (1 - i / 6), p.r * 1.4);
    if (isMyth(gs)) { const mc = S.color(S.RARITY[MYTH].col); for (let i = 0; i < 10; i++) { const a = t * 2.4 + i / 10 * TAU; glow.add(p.x + Math.cos(a) * p.r * 1.7, p.r * (0.6 + 0.5 * Math.sin(t * 3 + i)), p.z + Math.sin(a) * p.r * 1.7, mc, 0.55, p.r * 0.7); } }
    if (p.pw && p.state === 'ground') {
      const P = POWERS[p.pw.id], pc = S.color(P.col), y0 = p.y || 0, left = p.pw.until - G.t, blink = left < 3 ? 0.5 + 0.5 * Math.sin(t * 16) : 1;
      if (p.pw.id === 'shield') for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + t * 1.3; glow.add(p.x + Math.cos(a) * p.r * 1.3, y0 + p.r * (0.95 + 0.4 * Math.sin(t * 2.5 + i * 1.7)), p.z + Math.sin(a) * p.r * 1.3, pc, 0.4 * blink, p.r * 0.6); }
      else if (p.pw.id === 'haste') for (let i = 1; i < 7; i++) glow.add(p.x - (p.vx + p.dvx) * i * 0.025, y0 + p.r * 0.6, p.z - (p.vz + p.dvz) * i * 0.025, pc, 0.4 * (1 - i / 7) * blink, p.r * 1.1);
      else if (p.pw.id === 'magnet') for (let i = 0; i < 8; i++) { const ph = (t * 0.8 + i / 8) % 1, a = i * 2.4 + t * 2, rr = p.r * (1.2 + 3 * (1 - ph)); glow.add(p.x + Math.cos(a) * rr, y0 + 12, p.z + Math.sin(a) * rr, pc, 0.5 * ph * blink, 12); }
      else for (let i = 0; i < 6; i++) { const a = p.aim + (i - 2.5) * 0.25, rr = p.r * 1.25; glow.add(p.x + Math.cos(a) * rr, y0 + p.r * (0.7 + 0.2 * Math.sin(t * 20 + i)), p.z + Math.sin(a) * rr, pc, 0.45 * blink, 10); }
    }
    if (p.dashT > 0) for (let i = 0; i < 5; i++) glow.add(p.x - p.dvx * i * 0.012, p.r * 0.8, p.z - p.dvz * i * 0.012, bc, 0.35 * (1 - i / 5), p.r * 1.3);
    if (p.state === 'ground') {
      const y0 = p.y || 0;
      if ((p.streak || 0) >= 5) { const gc = S.color(CROWN_COL); glow.add(p.x, y0 + p.r * 2.4, p.z, gc, 0.35 + 0.15 * Math.sin(t * 5), p.r * 0.9); }
    }
    if (p.beam) {
      const ray = gs && S.GUNS[gs.id].kind === 'ray', n = ray ? 60 : 24, cc = S.color(ray ? S.RARITY[MYTH].col : p.beam.hit ? '#9dff7a' : '#c9ffb0'), wc = S.color('#ffffff');
      for (let i = 0; i <= n; i++) { const k = i / n, wob = (ray ? 3 : 8) * Math.sin(t * 30 + i) * Math.sin(k * Math.PI); const bx = lerp(p.x, p.beam.x, k), bz = lerp(p.z, p.beam.z, k); glow.add(bx + wob, 24, bz - wob, cc, 0.7, ray ? 44 : 16); if (ray && i % 2) glow.add(bx, 24, bz, wc, 0.6, 16); }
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
    if (s.m <= 0.01 || !nearView(s.x, s.z, 60, 9000)) continue; // shards are specks from high up
    dm.position.set(s.x, s.y + s.r * 0.8 + Math.sin(t * 3 + s.spin) * 1.5, s.z); dm.rotation.set(s.spin + t * 1.3, s.spin * 2 + t, 0); dm.scale.setScalar(s.r);
    dm.updateMatrix(); R.shardMesh.setMatrixAt(n, dm.matrix); R.shardMesh.setColorAt(n, S.color(s.col)); n++;
  }
  R.shardMesh.count = n; R.shardMesh.instanceMatrix.needsUpdate = true; if (R.shardMesh.instanceColor) R.shardMesh.instanceColor.needsUpdate = true;
  // bullets
  n = 0;
  dm.rotation.set(0, 0, 0);
  for (const b of G.bullets) {
    if (n >= 900) break;
    if (!nearView(b.x, b.z, 200, 16000)) continue;
    dm.position.set(b.x, b.y, b.z); dm.scale.setScalar(b.kind === 'lob' ? b.r * 1.6 : b.r); dm.updateMatrix();
    R.bulletMesh.setMatrixAt(n, dm.matrix); col.set(b.col).lerp(S.color('#ffffff'), 0.25); R.bulletMesh.setColorAt(n, col); n++;
    const bc = S.color(b.col);
    glow.add(b.x, b.y, b.z, bc, 0.5, b.r * 4);
    if (b.kind === 'rail') { const sp = Math.hypot(b.vx, b.vz) || 1; for (let i = 1; i < 14; i++) glow.add(b.x - b.vx / sp * i * 14, b.y, b.z - b.vz / sp * i * 14, S.color('#bfe4ff'), 0.6 * (1 - i / 14), 14); }
    else if (b.kind === 'myth') { const sp = Math.hypot(b.vx, b.vz) || 1, mc = S.color(S.RARITY[MYTH].col); for (let i = 1; i < 10; i++) glow.add(b.x - b.vx / sp * i * 16, b.y, b.z - b.vz / sp * i * 16, mc, 0.7 * (1 - i / 10), 20 - i); }
    else if (b.kind === 'lob') glow.add(b.x, 1, b.z, S.color('#000000'), 0, 0);
    else glow.add(b.x - b.vx * 0.02, b.y, b.z - b.vz * 0.02, bc, 0.25, b.r * 2.5);
  }
  R.bulletMesh.count = n; R.bulletMesh.instanceMatrix.needsUpdate = true; if (R.bulletMesh.instanceColor) R.bulletMesh.instanceColor.needsUpdate = true;
  // orbs
  for (const o of G.orbs) {
    if (!o.mesh) { const k = o.gun.pull / 280; o.mesh = new THREE.Group(); const core = new THREE.Mesh(R.orbGeo, R.orbMat); core.scale.setScalar(18 * k); o.mesh.add(core); const h = new THREE.Sprite(R.orbHalo); h.scale.setScalar(160 * k); o.mesh.add(h); R.scene.add(o.mesh); }
    const life = o.life / o.max; o.mesh.position.set(o.x, 26, o.z); o.mesh.scale.setScalar(0.6 + 0.4 * Math.sin(Math.min(1, (1 - life) * 6) * Math.PI / 2) + Math.sin(t * 20) * 0.04);
    const cc = S.color('#b9a6ff');
    for (let i = 0; i < 18; i++) { const a = i / 18 * TAU + t * 3, rr = o.gun.pull * (0.3 + 0.7 * ((t * 0.8 + i * 0.37) % 1)); glow.add(o.x + Math.cos(a) * rr * (1 - ((t * 0.8 + i * 0.37) % 1)), 20, o.z + Math.sin(a) * rr * (1 - ((t * 0.8 + i * 0.37) % 1)), cc, 0.5, 12); }
  }
  // loot
  for (const l of G.loot) {
    const near = l.alive && (l.r === MYTH || nearView(l.x, l.z, 400, 6000));
    if (near && !l.mesh) lootMesh(l);
    else if (!near && l.mesh) { R.scene.remove(l.mesh); l.mesh = null; }
    if (!l.mesh) continue;
    const u = l.mesh.userData;
    if (u.chest) {
      // golden chests and supply drops breathe light through the seam
      const fancy = l.id !== 'chest', pu = 0.5 + 0.5 * Math.sin(t * 3 + l.t);
      u.lid.rotation.x = fancy ? -0.05 - 0.07 * pu : 0; u.seam.material.opacity = fancy ? 0.5 + 0.5 * pu : 0.35;
      if (fancy && nearView(l.x, l.z, 0, 3000)) glow.add(l.x, 30, l.z, S.color(CHESTS[l.id].col), 0.18 + 0.12 * pu, 90);
    } else { u.gun.rotation.y = t * 1.4 + l.t; u.gun.position.y = 32 + Math.sin(t * 2 + l.t) * 6; }
    if (l.fly) {
      const f = l.fly, k = clamp((t - f.t0) / f.T, 0, 1), air = k < 1;
      if (f.h === -2) {
        // a supply drop floats down under its chute; the beam marks where it lands
        const y = air ? 1600 * (1 - k) : 0;
        l.mesh.position.set(l.x, y, l.z); if (u.beam) u.beam.position.y = 3500 - y; if (u.chute) u.chute.visible = air;
        u.c.rotation.z = air ? Math.sin(t * 1.7) * 0.08 : 0;
        if (!air && !f.landed) { f.landed = true; puff(l.x, 20, l.z, CHESTS.supply.col, 30, 600, 0.8, 26, true); if (nearView(l.x, l.z, 0, 3000)) S.sfx.land(); }
      } else {
        // the Mythic arcs out of the hole and lands with a thump; guns hop out of chests
        const myth = l.r === MYTH, H = f.h > 0 ? f.h : 500 + f.T * 260;
        const x = lerp(f.sx, l.x, k), z = lerp(f.sz, l.z, k), y = air ? 4 * H * k * (1 - k) : 0;
        l.mesh.position.set(x, y, z); u.beam.visible = !air; u.ring.visible = !air;
        if (air && myth) { const mc = S.color(S.RARITY[MYTH].col); for (let i = 0; i < 6; i++) glow.add(x, y + 40 + i * 30, z, mc, 0.6 - i * 0.08, 90 - i * 10); }
        else if (!air && !f.landed) { f.landed = true; if (myth) { puff(l.x, 20, l.z, S.RARITY[MYTH].col, 40, 700, 0.9, 30, true); S.sfx.land(); } else puff(l.x, 10, l.z, S.RARITY[l.r].col, 8, 180, 0.4, 12, true); }
      }
    }
    if (l.r === MYTH) u.ring.rotation.z = t * 2;
  }
  // slingshots
  if (R.slings.length) {
    const ac = S.color(S.COL.ally), seen = new Set();
    let n = 0;
    for (const v of views) {
      if (v.D > 9000) continue;
      const r = Math.min(v.D * 1.7 + 300, 9000);
      slingNear(v.cx, v.cz, r, q => {
        if (n >= SLING_POOL || seen.has(q) || Math.abs(q.x - v.cx) > r || Math.abs(q.z - v.cz) > r) return;
        seen.add(q); const m = R.slings[n++]; m.position.set(q.x, 0, q.z); m.visible = true;
        for (let j = 0; j < 3; j++) { const k = (t * 0.9 + j / 3 + q.i * 0.13) % 1; glow.add(q.x, 10 + k * 160, q.z, ac, 0.5 * (1 - k), SLING_R * (1.1 - k * 0.6)); }
      });
    }
    for (let i = n; i < R.slings.length; i++) R.slings[i].visible = false;
  }
  // launch pads
  if (R.pads.length) {
    const pc = S.color(PAD_COL), seen = new Set();
    let n = 0;
    for (const v of views) {
      if (v.D > 9000) continue;
      const r = Math.min(v.D * 1.7 + 300, 7000);
      padNear(v.cx, v.cz, r, q => {
        if (n >= R.pads.length || seen.has(q) || Math.abs(q.x - v.cx) > r || Math.abs(q.z - v.cz) > r) return;
        seen.add(q); const m = R.pads[n++]; m.position.set(q.x, 0, q.z); m.visible = true; m.userData.arrow.rotation.z = t * 2 + q.i;
        for (let j = 0; j < 3; j++) { const k = (t * 1.6 + j / 3 + q.i * 0.21) % 1; glow.add(q.x, 6 + k * 90, q.z, pc, 0.55 * (1 - k), PAD_R * (0.9 - k * 0.5)); }
      });
    }
    for (let i = n; i < R.pads.length; i++) R.pads[i].visible = false;
  }
  // meteors: the warning circle on the ground fills in, and the rock comes down at a slant
  {
    let n = 0;
    const rc = S.color(MET_COL), wc = S.color('#ffe08a'), dc = S.color('#ff3d3d');
    for (const m of G.meteors) {
      if (!nearView(m.x, m.z, 300, 9000)) continue;
      const k = clamp((t - m.t0) / m.T, 0, 1), pulse = 0.55 + 0.35 * Math.sin(t * (10 + k * 14));
      for (let i = 0; i < 30; i++) { const a = i / 30 * TAU + t * 0.6; glow.add(m.x + Math.cos(a) * m.r, 3, m.z + Math.sin(a) * m.r, dc, pulse, 15); }
      const ir = m.r * k; for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; glow.add(m.x + Math.cos(a) * ir, 3, m.z + Math.sin(a) * ir, wc, 0.45, 11); }
      glow.add(m.x, 2, m.z, rc, 0.3 * k, m.r * 1.8);
      if (n < 80) { dm.rotation.set(0, 0, 0); dm.position.set(m.x, 2.2, m.z); dm.scale.setScalar(m.r); dm.updateMatrix(); R.metZone.setMatrixAt(n, dm.matrix); dm.position.y = 2.6; dm.scale.setScalar(Math.max(0.1, m.r * k)); dm.updateMatrix(); R.metFill.setMatrixAt(n, dm.matrix); }
      const h = 1500 * Math.pow(1 - k, 1.4), ox = Math.cos(m.a) * h * 0.5, oz = Math.sin(m.a) * h * 0.5, y = h + 20, sz = 18 + m.r * 0.12;
      if (n < 80) { dm.position.set(m.x + ox, y, m.z + oz); dm.rotation.set(t * 3 + m.a, t * 2, 0); dm.scale.setScalar(sz); dm.updateMatrix(); R.metMesh.setMatrixAt(n++, dm.matrix); }
      glow.add(m.x + ox, y, m.z + oz, wc, 0.9, sz * 3.4); glow.add(m.x + ox, y, m.z + oz, rc, 0.7, sz * 6);
      for (let i = 1; i < 10; i++) { const s2 = i * 0.03; glow.add(m.x + ox + Math.cos(m.a) * s2 * 750, y + s2 * 1500, m.z + oz + Math.sin(m.a) * s2 * 750, rc, 0.6 * (1 - i / 10), sz * (4.5 - i * 0.35)); }
    }
    R.metMesh.count = n; R.metMesh.instanceMatrix.needsUpdate = true;
    R.metZone.count = R.metFill.count = n; R.metZone.instanceMatrix.needsUpdate = true; R.metFill.instanceMatrix.needsUpdate = true;
  }
  // the bomb rides on its carrier's head, sparking faster as the fuse runs down
  if (R.bombObj) {
    const B = G.bomb, h = B && B.holder;
    const show = !!h && alive(h) && h.state === 'ground' && !h.netHidden;
    R.bombObj.visible = show;
    if (show) {
      const left = Math.max(0, B.left), beat = left < 3 ? 14 : left < 6 ? 8 : 4, pu = 0.5 + 0.5 * Math.sin(t * beat), y = (h.y || 0) + h.r * 2 + 24;
      R.bombObj.position.set(h.x, y + pu * 3, h.z); R.bombObj.scale.setScalar(20 + pu * (left < 3 ? 5 : 2)); R.bombObj.rotation.y = t * 1.2;
      R.bombBody.material.emissiveIntensity = 0.2 + (left < 6 ? pu * 0.8 : pu * 0.25);
      glow.add(h.x, y, h.z, S.color(BOMB_COL), 0.35 + pu * 0.35, 70 + pu * 20);
      const sc = S.color('#ffe08a'), bc2 = S.color(BOMB_COL);
      for (let i = 0; i < 5; i++) glow.add(h.x + rand(-6, 6), y + 26 + rand(0, 10), h.z + rand(-6, 6), i % 2 ? sc : bc2, 0.9, rand(8, 18));
      for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; glow.add(h.x + Math.cos(a) * (h.r + 26 + pu * 10), (h.y || 0) + 3, h.z + Math.sin(a) * (h.r + 26 + pu * 10), bc2, 0.35 + pu * 0.4, 14); }
    }
  }
  if (R.crownObj) {
    const C = G.crown, h = C && C.holder;
    if (h && alive(h) && !h.netHidden) { R.crownObj.position.set(h.x, (h.y || 0) + h.r * 2 + 14 + Math.sin(t * 4) * 2, h.z); R.crownObj.rotation.y = t * 1.5; R.crownObj.scale.setScalar(Math.max(11, h.r * 0.55)); R.crownBeam.visible = false; R.crownObj.visible = true; }
    else if (C) { R.crownObj.visible = true; R.crownObj.position.set(C.x, 52 + Math.sin(t * 2.5) * 8, C.z); R.crownObj.rotation.y = t * 2; R.crownObj.scale.setScalar(24); R.crownBeam.visible = true; R.crownBeam.position.set(C.x, 450, C.z); }
    if (C) { const cc = S.color(CROWN_COL), cx = h ? h.x : C.x, cz = h ? h.z : C.z; for (let i = 0; i < 8; i++) { const a = t * 2 + i / 8 * TAU; glow.add(cx + Math.cos(a) * 30, (h ? (h.y || 0) + h.r * 2 + 18 : 40) + Math.sin(t * 3 + i) * 6, cz + Math.sin(a) * 30, cc, 0.5, 12); } }
  }
  // the newer modes
  if (R.hill) {
    const H = G.hill, c = H.owner ? (H.owner.human === 0 ? S.COL.sol : H.owner.human === 1 ? S.COL.nox : HILL_COL) : H.contested ? S.COL.danger : HILL_COL, pu = 0.5 + 0.5 * Math.sin(t * (H.contested ? 10 : 3));
    R.hill.grp.position.set(H.x, 0, H.z); R.hill.ring.material.color.set(c); R.hill.fill.material.color.set(c); R.hill.beam.material.color.set(c);
    R.hill.fill.material.opacity = 0.08 + pu * 0.1; R.hill.beam.material.opacity = 0.07 + pu * 0.06;
    const moving = H.moveAt - G.t < 5, cc = S.color(c);
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU + t * 0.6; glow.add(H.x + Math.cos(a) * H.r, 6 + (moving ? Math.abs(Math.sin(t * 8 + i)) * 20 : 0), H.z + Math.sin(a) * H.r, cc, 0.5 + pu * 0.3, moving ? 22 : 14); }
  }
  if (R.ball) {
    const Bl = G.ball, fz = G.t < Bl.freeze;
    R.ball.position.set(Bl.x, Bl.r + (fz ? 10 + Math.sin(t * 4) * 8 : 0), Bl.z);
    const sp = Math.hypot(Bl.vx, Bl.vz); if (sp > 1) { R.ball.rotation.y = Math.atan2(-Bl.vz, Bl.vx); } R.ball.rotation.z = -Bl.spin;
    R.ballShadow.position.set(Bl.x, 1.2, Bl.z);
    const bc = S.color('#ffffff'); if (sp > 500) for (let i = 1; i < 6; i++) glow.add(Bl.x - Bl.vx * i * 0.018, Bl.r, Bl.z - Bl.vz * i * 0.018, bc, 0.35 * (1 - i / 6), Bl.r * 1.2);
    if (fz) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + t * 2; glow.add(Bl.x + Math.cos(a) * (Bl.r + 24), 8, Bl.z + Math.sin(a) * (Bl.r + 24), bc, 0.5, 12); }
  }
  if (R.lip) R.lip.material.opacity = 0.55 + 0.3 * Math.sin(t * 2);
  if (G.jugg && G.jugg.holder && alive(G.jugg.holder) && !G.jugg.holder.netHidden) {
    const h = G.jugg.holder, jc = S.color(JUGG_COL), y0 = h.y || 0;
    for (let i = 0; i < 18; i++) { const a = i / 18 * TAU - t * 1.5; glow.add(h.x + Math.cos(a) * (h.r + 20), y0 + 4, h.z + Math.sin(a) * (h.r + 20), jc, 0.5 + 0.3 * Math.sin(t * 6 + i), 18); }
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + t; glow.add(h.x + Math.cos(a) * h.r * 0.7, y0 + h.r * 2.3 + Math.sin(t * 5 + i) * 4, h.z + Math.sin(a) * h.r * 0.7, jc, 0.7, 16); }
  }
  if (G.M.infect) {
    const zc = S.color(ZOMBIE_COL), dk = S.color('#2f6b1a');
    for (const q of G.players) {
      if (!q.zombie || !alive(q) || q.netHidden || !nearView(q.x, q.z, 200)) continue;
      const y0 = q.y || 0;
      for (let i = 0; i < 6; i++) { const ph = (t * 1.2 + i / 6 + q.id * 0.13) % 1, a = i * 2.4 + q.id; glow.add(q.x + Math.cos(a) * q.r * 0.8, y0 + q.r * (0.5 + 1.8 * ph), q.z + Math.sin(a) * q.r * 0.8, i % 2 ? zc : dk, 0.6 * (1 - ph), q.r * 0.5); }
      glow.add(q.x, y0 + 2, q.z, zc, 0.35, q.r * 2.6);
    }
  }
  if (G.M.bounty) {
    const bc = S.color(BOUNTY_COL);
    for (const vw of views) { const q = vw.p.target; if (!q || !alive(q) || q.netHidden) continue; for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + t * 2; glow.add(q.x + Math.cos(a) * (q.r + 18), (q.y || 0) + q.r, q.z + Math.sin(a) * (q.r + 18), bc, 0.8, 14); } }
  }
  if (G.M.sumo) {
    const sc = S.color(SUMO_COL);
    for (const q of G.players) { if (!alive(q) || q.netHidden || (q.pct || 0) < 90 || !nearView(q.x, q.z, 200)) continue; const k = clamp(((q.pct || 0) - 90) / 160, 0, 1); glow.add(q.x, (q.y || 0) + q.r, q.z, sc, 0.2 + 0.35 * k * (0.5 + 0.5 * Math.sin(t * 10)), q.r * 2.2); }
  }
  // supernova
  const bf = G.boomFx, be = bf ? t - bf.t0 : 99;
  R.boom.visible = R.boomFlash.visible = be < 2.4;
  if (be < 2.4) {
    const k = be / 2.4, e = 1 - Math.pow(1 - k, 3);
    R.boom.position.set(bf.x, 6, bf.z); R.boom.scale.setScalar(Math.max(1, bf.W * e)); R.boom.material.opacity = (1 - k) * 0.9;
    R.boomFlash.position.set(bf.x, bf.hr * 0.6, bf.z); R.boomFlash.scale.setScalar(bf.hr * (4 + 10 * e)); R.boomFlash.material.opacity = Math.max(0, 1 - k * 1.6);
  }
  if (G.loot.length > (G.lootCap || Math.max(400, M.loot * 1.3))) { G.loot = G.loot.filter(l => l.alive); if (G.lgrid) { G.lgrid = new Map(); for (const l of G.loot) lootIndex(l); } }
  // particles
  for (const pt of G.parts) if (nearView(pt.x, pt.z, 100, 20000)) glow.add(pt.x, pt.y, pt.z, pt.c, pt.life / pt.max * 0.8, pt.s);
  glow.flush();
}
function render(dt) {
  const gl = S.gl(), rd = gl.renderer, v = S.view, M = G.M;
  updateMeshes(dt);
  rd.setScissorTest(true);
  for (const vw of views) {
    const fpOn = vw.fp && !S.touchOn && alive(vw.p) && vw.p.state === 'ground';
    const tg = viewTarget(vw);
    const k = 1 - Math.exp(-7 * dt), kd = 1 - Math.exp(-2.6 * dt);
    if (fpOn) { vw.cx = vw.p.x; vw.cz = vw.p.z; vw.D += (1500 - vw.D) * Math.min(1, dt * 6); }
    else { vw.cx += (tg.x - vw.cx) * (vw.p.state === 'orbit' ? kd : k); vw.cz += (tg.z - vw.cz) * (vw.p.state === 'orbit' ? kd : k); vw.D += (tg.D - vw.D) * kd; }
    vw.shake *= Math.exp(-8 * dt); vw.hurt = Math.max(0, vw.hurt - dt * 2.2);
    const sx = (Math.random() - 0.5) * vw.shake, sz = (Math.random() - 0.5) * vw.shake;
    const cam = vw.cam;
    cam.aspect = vw.w / vw.h;
    const me = vw.p;
    if (fpOn) {
      // first person: eyes at the top of the blob, looking where it aims
      const yaw = G.net === 'client' || me.human >= 0 ? vw.yaw : me.aim, c = Math.cos(yaw), sn = Math.sin(yaw), eye = (me.y || 0) + me.r * 1.5 + 8, pit = vw.pitch || 0;
      cam.fov = 74; cam.near = 2; cam.far = 16000; cam.updateProjectionMatrix();
      cam.position.set(me.x - c * me.r * 0.35 + sx * 0.3, eye + sz * 0.3, me.z - sn * me.r * 0.35); cam.up.set(0, 1, 0);
      cam.lookAt(me.x + c * 500, eye - 70 + Math.tan(pit) * 500, me.z + sn * 500);
      // the gun you hold, in the corner of your eye
      const gs = me.guns[me.cur], key = gs ? gs.id + gs.r : '';
      if (vw.vmKey !== key) { if (vw.vm) cam.remove(vw.vm); vw.vm = null; if (gs) { vw.vm = gunClone(gs.id, gs.r); vw.vm.scale.setScalar(8); vw.vm.rotation.set(0, Math.PI / 2 + 0.08, 0); cam.add(vw.vm); } vw.vmKey = key; }
      if (cam.parent !== R.scene) R.scene.add(cam);
      if (vw.vm) { const bob = Math.hypot(me.vx, me.vz) / 300; vw.vm.position.set(8 + Math.sin(G.t * 9) * bob * 0.6, -8 + Math.abs(Math.cos(G.t * 9)) * bob * 0.8 - me.charge * 1.5, -22 + (me.cd > 0 ? Math.min(me.cd, 0.15) * 20 : 0)); }
    } else {
      cam.fov = 46; cam.near = clamp(vw.D * 0.01, 5, 400); cam.far = vw.D * 4 + 12000; cam.updateProjectionMatrix();
      cam.position.set(vw.cx + sx, vw.D * 0.88, vw.cz + vw.D * 0.48 + sz); cam.up.set(0, 1, 0); cam.lookAt(vw.cx + sx, 0, vw.cz - 10 + sz);
    }
    for (const w of views) if (w.vm) w.vm.visible = w === vw && fpOn;
    const hideMe = fpOn && me.blob && me.blob.root.visible; if (hideMe) { me.blob.root.visible = false; me.ring.visible = false; me.shadow.visible = false; }
    R.sky.position.copy(cam.position); R.sky.scale.setScalar(cam.far * 0.85 / 10000);
    // from high up (comet, early glide) obstacles are smaller than a pixel, so skip them
    const reach = vw.D > 14000 ? -1 : vw.D * 3.2 + 2600; for (const tl of R.tiles) { const on = Math.hypot(tl.x - vw.cx, tl.z - vw.cz) < reach; for (const m of tl.meshes) m.visible = on; }
    R.gu.uGridFade.value = clamp(1 - (vw.D - 2500) / 5000, 0, 1);
    if (vw.rot) cam.rotateZ(Math.PI);
    R.scene.fog.near = fpOn ? 1400 : vw.D * 0.9; R.scene.fog.far = fpOn ? 5200 : vw.D * 2.8 + 1000;
    R.sun.position.set(vw.cx + 350, 1100, vw.cz + 500); R.sun.target.position.set(vw.cx, 0, vw.cz); R.sun.target.updateMatrixWorld();
    const sc = R.sun.shadow.camera, ext = clamp(vw.D * 0.85, 500, 1600); if (sc.right !== ext) { sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.updateProjectionMatrix(); }
    R.sun.castShadow = !S.lowPower && vw.D < 2200;
    const lo = clamp((vw.D - 1000) / 900, 0.12, 0.95), lr = vw.D > 16000 ? -1 : Math.max(4000, vw.D * 1.6); for (const l of R.labels) { l.visible = Math.abs(l.position.x - vw.cx) < lr && Math.abs(l.position.z - vw.cz) < lr; l.material.opacity = lo; const s = clamp(vw.D / 1500, 0.5, Math.max(2.2, M.mapR / 2500)); l.scale.set(l.material.map.image.width * 0.62 * s, l.material.map.image.height * 0.62 * s, 1); }
    R.glow.scale(vw.h * v.pr, cam.fov);
    rd.setViewport(vw.x, v.h - vw.y - vw.h, vw.w, vw.h); rd.setScissor(vw.x, v.h - vw.y - vw.h, vw.w, vw.h);
    rd.render(R.scene, cam);
    if (hideMe) { me.blob.root.visible = true; me.ring.visible = true; me.shadow.visible = true; }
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
  if (S.touchOn) return { fire: 'SHOOT', swap: 'SWAP', dash: 'DASH', drop: 'DROP', map: 'Tap the minimap', prev: 'SWAP', next: 'SWAP' }[what];
  if (S.pads[i]) return { fire: 'RT', swap: 'Y', dash: 'LB', drop: 'RT', map: 'Back', prev: 'D-pad ←', next: 'D-pad →', view: 'R3' }[what];
  return S.bindLabel(i, what === 'drop' ? 'fire' : what) || '—';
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
    for (let k = 0; k < touch.zones.length; k++) {
      const p = views[k] && views[k].p; if (!p) continue;
      for (const b of touch.zones[k].buttons) {
        if (b.id === 'fire') b.label = p.state === 'orbit' ? 'DROP' : 'SHOOT';
      }
    }
    touch.draw(g, [S.COL.sol, S.COL.nox], { cooldown: (pl, id) => {
      const w = views.find(x => x.i === pl); if (!w) return 0; const p = w.p;
      if (id !== 'dash') return 0; return clamp(p.dashCd / (1.1 * (G.M.dashMul || 1)), 0, 1);
    } });
  }
}
function endWord(p) {
  const M = G.M;
  if (M.ball) { const a = G.teamScore[p.team], b = G.teamScore[1 - p.team]; return a > b ? 'Full time · you win' : a < b ? 'Full time' : 'Full time · draw'; }
  if (M.infect) { const surv = G.players.some(q => q.team === 0); return surv ? (p.team === 0 ? 'You survived' : 'The survivors held out') : 'The horde wins'; }
  if (M.pts) { const top = G.players.reduce((a, q) => ((q.pts || 0) > (a.pts || 0) ? q : a), G.players[0]); return top === p ? 'Winner' : G.t >= M.limit ? 'Time' : `${top.name} wins`; }
  if (G.mode === 'rumble' || G.mode === 'gorge' || (G.mode === 'meteor' && G.t >= M.limit)) return 'Time';
  if (G.mode === 'crown') return G.crown && G.crown.holder === p ? 'Crowned' : 'Crown claimed';
  return p.place === 1 ? 'Victory' : 'Eliminated';
}
function hudView(g, vw, li) {
  const W = vw.w, H = vw.h, p = vw.p, M = G.M, small = Math.min(W, H) < 520;
  const me = p.human === 0 ? S.COL.sol : S.COL.nox;
  // world labels
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const q of G.players) {
    if (!(q.state === 'ground' || q.state === 'glide') || q.netHidden) continue;
    const mate = q.team === p.team && !M.ffa, isMe = q === p;
    if (!mate && !isMe && Math.hypot(q.x - vw.cx, q.z - vw.cz) > vw.D * (small ? 0.45 : 0.9)) continue;
    const s = proj(vw, q.x, q.y + q.r * 2.1 + 14, q.z); if (!s) continue;
    const col = q.human === 0 ? S.COL.sol : q.human === 1 ? S.COL.nox : mate ? S.COL.ally : S.COL.danger;
    const bombed = G.bomb && G.bomb.holder === q, crowned = G.crown && G.crown.holder === q, jg = G.jugg && G.jugg.holder === q, hunted = M.bounty && p.target === q && !isMe;
    if (bombed || crowned || jg || hunted || (q.zombie && !isMe)) {
      // the carrier gets a tag everyone can read, yourself included
      const tag = bombed ? `BOMB ${Math.max(0, G.bomb.left).toFixed(1)}` : crowned ? `CROWN ${Math.floor(q.crownS || 0)}` : jg ? 'JUGGERNAUT' : hunted ? 'YOUR TARGET' : 'ZOMBIE';
      const tc = bombed ? BOMB_COL : crowned ? CROWN_COL : jg ? JUGG_COL : hunted ? BOUNTY_COL : ZOMBIE_COL, ty = s.y - (isMe ? 0 : 22) - 30;
      g.font = F(900, small ? 11 : 13); const w2 = g.measureText(tag).width;
      pill(g, s.x - w2 / 2 - 9, ty - 11, w2 + 18, 22, S.rgba('#120f1d', 0.85), tc); g.fillStyle = tc; g.fillText(tag, s.x, ty + 0.5);
    }
    const st = q.streak || 0;
    const label = isMe ? '' : (q.human >= 0 ? q.name.toUpperCase() : q.name) + (mate ? '' : '  ' + (M.sumo ? `${Math.round(q.pct || 0)}%` : M.gungame ? `L${Math.min(LADDER.length, (q.pts | 0) + 1)}` : Math.round(q.mass))) + (st >= 3 ? `  ★${st}` : '');
    if (!label) continue;
    g.font = F(800, small ? 10 : 12); const tw = g.measureText(label).width;
    pill(g, s.x - tw / 2 - 7, s.y - 9, tw + 14, 18, S.rgba('#120f1d', 0.7), st >= 5 ? CROWN_COL : S.rgba(col, 0.8));
    g.fillStyle = mate || q.human >= 0 ? S.COL.text : '#ffd0d8'; g.fillText(label, s.x, s.y + 0.5);
  }
  if (M.big && alive(p) && p.state === 'ground') {
    const sq = nearestSling(p.x, p.z, 900);
    const s = sq && proj(vw, sq.x, 0, sq.z + SLING_R);
    if (s) { const wait = Math.ceil((p.slingAt || 0) - G.t), txt = wait > 0 ? `Slingshot · ${wait}s` : 'Slingshot'; g.font = F(800, small ? 10 : 11); const tw = g.measureText(txt).width, y = s.y + 18; pill(g, s.x - tw / 2 - 8, y - 10, tw + 16, 20, S.rgba('#120f1d', 0.75), S.COL.ally); g.fillStyle = S.COL.text; g.fillText(txt, s.x, y + 0.5); }
  }
  for (const f of G.floats) { const s = proj(vw, f.x, 40 + f.t * 90, f.z); if (!s) continue; g.globalAlpha = 1 - f.t / 0.9; g.font = F(900, f.big ? 20 : 14); g.lineWidth = 4; g.strokeStyle = 'rgba(10,6,20,0.8)'; g.strokeText(f.txt, s.x, s.y); g.fillStyle = f.col; g.fillText(f.txt, s.x, s.y); g.globalAlpha = 1; }
  // hurt and void vignette
  const outside = alive(p) && p.state === 'ground' && outsideZone(p.x, p.z);
  const vig = Math.max(vw.hurt * 0.45, outside ? 0.3 + 0.1 * Math.sin(G.t * 6) : 0);
  if (vig > 0.01) { const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, S.rgba(S.COL.danger, vig)); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  // carrying the bomb: the screen throbs with the fuse
  const myBomb = G.bomb && G.bomb.holder === p && alive(p);
  const heat = myBomb ? 0.16 + 0.16 * Math.max(0, Math.sin(G.t * (G.bomb.left < 3 ? 14 : 7))) : 0;
  if (heat > 0.01) { const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.72); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.6, S.rgba(BOMB_COL, heat * 0.35)); gr.addColorStop(1, S.rgba(BOMB_COL, heat)); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  // minimap: the whole map, or on the big map the area around you
  const { mr, mx, my } = miniRect(W, H, li), z = G.zone;
  const mall = mythAll(), mc = S.RARITY[MYTH].col;
  // the Mythic pointer goes to the nearest one that isn't mine
  let mw = null, mwd = Infinity;
  for (const w of mall) { if (w.held === p) continue; const d = Math.hypot(w.x - p.x, w.z - p.z); if (d < mwd) { mwd = d; mw = w; } }
  const fp = alive(p) && p.state !== 'orbit' ? p : vw.spect;
  if (!vw.map) {
    const local = M.big && !!fp;
    g.beginPath(); g.arc(mx, my, mr + 3, 0, TAU); g.fillStyle = S.rgba('#0b0816', 0.82); g.fill(); g.strokeStyle = S.COL.line; g.lineWidth = 1.5; g.stroke();
    drawMap(g, { p, fp, me, mall, local, cx: mx, cy: my, r: mr, s: local ? mr / MINI_R : mr / M.mapR, ox: local ? fp.x : 0, oz: local ? fp.z : 0 });
  }
  // zone / timer text under minimap
  g.textAlign = 'right'; g.textBaseline = 'top';
  let ty = my + mr + 10;
  const line = (txt, col, font) => { g.font = font || F(800, small ? 10 : 11.5); g.fillStyle = col || S.COL.text; g.fillText(txt, W - li.r - 14, ty); ty += small ? 15 : 18; };
  if (!S.touchOn && !vw.map) line(`${keyName(p.human, 'map')} · Map   ${keyName(p.human, 'view')} · ${vw.fp ? 'Top view' : 'First person'}`, S.COL.muted, FB(700, small ? 9.5 : 10.5));
  if (G.mod) line(G.mod.name, S.COL.ally, FB(800, small ? 10 : 11.5));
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
  if (G.mode === 'rumble' || M.ball) {
    const my2 = p.team, a = G.teamScore[my2], b = G.teamScore[1 - my2];
    g.font = F(900, small ? 18 : 24); g.fillStyle = S.COL.ally; g.fillText(String(a), lx, ly); const aw = g.measureText(String(a)).width;
    g.fillStyle = S.COL.muted; g.fillText(' · ', lx + aw, ly); const dw = g.measureText(' · ').width; g.fillStyle = S.COL.danger; g.fillText(String(b), lx + aw + dw, ly);
    ly += small ? 24 : 30; g.font = FB(700, 11); g.fillStyle = S.COL.muted; g.fillText(M.ball ? `FIRST TO ${M.scoreTo} GOALS · YOU ATTACK ${p.team === 0 ? 'RIGHT' : 'LEFT'}` : `FIRST TO ${M.scoreTo}`, lx, ly); ly += 18;
  } else if (M.pts) {
    const info = PTS[G.mode], rank = G.players.slice().sort((x, y) => (y.pts || 0) - (x.pts || 0)).slice(0, small ? 3 : 5);
    g.font = F(900, small ? 13 : 15); g.fillStyle = info.col || (G.mode === 'jugg' ? JUGG_COL : G.mode === 'hill' ? HILL_COL : G.mode === 'bounty' ? BOUNTY_COL : S.RARITY[MYTH].col); g.fillText(info.title, lx, ly); ly += small ? 19 : 22;
    const barC = G.mode === 'jugg' ? JUGG_COL : G.mode === 'hill' ? HILL_COL : G.mode === 'bounty' ? BOUNTY_COL : S.RARITY[MYTH].col;
    rank.forEach((q, i) => {
      const star = (G.jugg && G.jugg.holder === q) || (G.hill && G.hill.owner === q);
      g.font = FB(star ? 800 : 700, small ? 11 : 12.5); g.fillStyle = q === p ? me : q.human >= 0 ? (q.human === 0 ? S.COL.sol : S.COL.nox) : S.COL.text;
      g.fillText(`${i + 1}. ${q.name}  ${ptsShow(q)}${star ? ' ◆' : ''}`, lx, ly);
      g.fillStyle = S.COL.grid; g.fillRect(lx, ly + (small ? 13 : 15), 110, 3); g.fillStyle = barC; g.fillRect(lx, ly + (small ? 13 : 15), 110 * clamp((M.gungame ? (q.pts | 0) + 1 : q.pts || 0) / M.scoreTo, 0, 1), 3);
      ly += small ? 19 : 22;
    });
    if (!rank.includes(p)) { g.font = FB(700, small ? 11 : 12); g.fillStyle = me; g.fillText(`You · ${ptsShow(p)}`, lx, ly); ly += 18; }
    if (G.hill && alive(p)) { const H = G.hill, inside = Math.hypot(p.x - H.x, p.z - H.z) < H.r; g.font = FB(800, small ? 11 : 12); g.fillStyle = H.owner === p ? HILL_COL : inside && H.contested ? S.COL.danger : S.COL.muted; g.fillText(H.owner === p ? (H.contested ? 'HOLDING · CONTESTED, HALF SPEED' : 'HOLDING THE HILL') : inside && H.contested ? 'CONTESTED · clear them out' : `Hill moves in ${Math.max(0, Math.ceil(H.moveAt - G.t))}s`, lx, ly); ly += 18; }
    if (M.bounty && p.target) { g.font = FB(800, small ? 11 : 12); g.fillStyle = BOUNTY_COL; g.fillText(`TARGET · ${p.target.name}`, lx, ly); ly += 18; }
    if (M.gungame) { const nx = LADDER[Math.min(LADDER.length - 1, p.pts | 0)]; g.font = FB(800, small ? 11 : 12); g.fillStyle = S.COL.text; g.fillText(`YOUR GUN · ${S.GUNS[nx].name}`, lx, ly); ly += 18; }
    g.font = FB(700, 11); g.fillStyle = S.COL.muted; g.fillText(M.gungame ? `POP WITH THE FINAL GUN TO WIN` : `FIRST TO ${M.scoreTo}${PTS[G.mode].unit} WINS`, lx, ly); ly += 18;
  } else if (M.infect) {
    const surv = G.players.filter(q => q.team === 0).length, zed = G.players.length - surv, I = G.infect;
    g.font = F(900, small ? 18 : 24); g.fillStyle = S.COL.text; g.fillText(`${surv}`, lx, ly); const sw2 = g.measureText(`${surv}`).width;
    g.font = FB(700, small ? 11 : 12); g.fillStyle = S.COL.muted; g.fillText(' SURVIVORS', lx + sw2 + 2, ly + (small ? 5 : 8)); ly += small ? 24 : 30;
    g.font = FB(800, small ? 11 : 12); g.fillStyle = ZOMBIE_COL; g.fillText(I && !I.started ? `OUTBREAK IN ${Math.max(0, Math.ceil(I.at - G.t))}s` : `${zed} ZOMBIES`, lx, ly); ly += 18;
    g.fillStyle = p.zombie ? ZOMBIE_COL : S.COL.text; g.fillText(p.zombie ? 'YOU ARE A ZOMBIE · TOUCH THEM' : `${p.kills} POPS · STAY ALIVE`, lx, ly); ly += 20;
  } else if (G.mode === 'gorge') {
    const rank = (G.net === 'client' ? (G.netRank || []).map(id => G.players[id]).filter(Boolean) : G.players.filter(alive).sort((x, y) => y.mass - x.mass)).slice(0, small ? 3 : 5);
    g.font = F(900, small ? 13 : 15); g.fillStyle = S.COL.text; g.fillText('Biggest', lx, ly); ly += small ? 19 : 22;
    rank.forEach((q, i) => { g.font = FB(700, small ? 11 : 12.5); g.fillStyle = q === p ? me : q.human >= 0 ? (q.human === 0 ? S.COL.sol : S.COL.nox) : S.COL.text; g.fillText(`${i + 1}. ${q.name}  ${Math.round(q.mass)}`, lx, ly); ly += small ? 15 : 17; });
    ly += 6;
  } else if (G.mode === 'crown') {
    const rank = G.players.slice().sort((x, y) => (y.crownS || 0) - (x.crownS || 0)).slice(0, small ? 3 : 5);
    g.font = F(900, small ? 13 : 15); g.fillStyle = CROWN_COL; g.fillText('Crown time', lx, ly); ly += small ? 19 : 22;
    rank.forEach((q, i) => {
      const held = G.crown && G.crown.holder === q;
      g.font = FB(held ? 800 : 700, small ? 11 : 12.5); g.fillStyle = q === p ? me : q.human >= 0 ? (q.human === 0 ? S.COL.sol : S.COL.nox) : S.COL.text;
      g.fillText(`${i + 1}. ${q.name}${held ? ' ♛' : ''}`, lx, ly);
      g.fillStyle = S.COL.grid; g.fillRect(lx, ly + (small ? 13 : 15), 110, 3); g.fillStyle = CROWN_COL; g.fillRect(lx, ly + (small ? 13 : 15), 110 * clamp((q.crownS || 0) / M.scoreTo, 0, 1), 3);
      ly += small ? 19 : 22;
    });
    if (!rank.includes(p)) { g.font = FB(700, small ? 11 : 12); g.fillStyle = me; g.fillText(`You · ${Math.floor(p.crownS || 0)}s`, lx, ly); ly += 18; }
    g.font = FB(700, 11); g.fillStyle = S.COL.muted; g.fillText(`FIRST TO ${M.scoreTo}s WINS`, lx, ly); ly += 18;
  } else {
    const left = G.net === 'client' ? (G.netAlive || 0) : G.players.filter(alive).length;
    g.font = F(900, small ? 18 : 24); g.fillStyle = S.COL.text; g.fillText(`${left}`, lx, ly); const lw = g.measureText(`${left}`).width;
    g.font = FB(700, small ? 11 : 12); g.fillStyle = S.COL.muted; g.fillText(G.teamSize > 1 ? ` LEFT · ${G.aliveTeams || G.teamCount} PARTIES` : ' LEFT', lx + lw + 2, ly + (small ? 5 : 8));
    ly += small ? 24 : 30;
    g.font = FB(700, small ? 11 : 12); g.fillStyle = S.COL.text; g.fillText(`${p.kills} POPS${(p.streak || 0) >= 2 ? `  ·  ★${p.streak} STREAK` : ''}`, lx, ly); ly += 20;
    if (M.lives) { const hearts = '♥'.repeat(clamp(p.lives | 0, 0, 5)) + '♡'.repeat(Math.max(0, M.lives - (p.lives | 0))); g.font = F(900, small ? 13 : 16); g.fillStyle = S.COL.danger; g.fillText(hearts, lx, ly); if (M.sumo && alive(p)) { const pw = g.measureText(hearts + ' ').width, pc = Math.round(p.pct || 0); g.font = F(900, small ? 13 : 16); g.fillStyle = pc > 150 ? S.COL.danger : pc > 70 ? '#ffb13b' : S.COL.text; g.fillText(`${pc}%`, lx + pw + 6, ly); } ly += small ? 20 : 24; }
    if (G.bomb) {
      const B = G.bomb, h = B.holder;
      g.font = FB(800, small ? 11 : 12); g.fillStyle = BOMB_COL;
      g.fillText(h ? `BOMB · ${h === p ? 'YOU' : h.name} · ${Math.max(0, B.left).toFixed(1)}s` : 'BOMB · next one coming', lx, ly); ly += 20;
    }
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
    const l = (p.y || 0) < 20 ? nearLoot(p) : null;
    g.textBaseline = 'middle';
    if (l) { const txt = `Tap SWAP · ${isChest(l) ? 'Open ' : ''}${lootName(l)}`; g.font = F(800, small ? 11 : 13); const tw = g.measureText(txt).width; pill(g, W / 2 - tw / 2 - 14, H * 0.62 - 14, tw + 28, 28, S.rgba('#120f1d', 0.85), lootCol(l)); g.fillStyle = S.COL.text; g.fillText(txt, W / 2, H * 0.62 + 0.5); }
    if (p.pw) powerPill(g, p, W / 2, li.t + 62, small);
    if (p.mass < 14) { g.font = F(800, small ? 10 : 12); g.fillStyle = S.COL.danger; g.fillText('Low mass. Eat shards first', W / 2, H * 0.62 - 30); }
  } else if (alive(p) && p.state === 'ground') {
    const sw = small ? 64 : 92, sh = small ? 38 : 48, gap = 6, dw = small ? 48 : 64, pad = !!S.pads[p.human];
    const total = sw * 3 + gap * 2 + (small ? 62 : 96) + gap + gap + dw;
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
        const gun = p.zombie ? { name: 'Bite', cd: 0 } : S.GUNS[sl.id];
        g.fillStyle = S.rgba(rc, 0.18); g.fillRect(x + 3, by + sh - 6, sw - 6, 3);
        if (i === p.cur) {
          if (p.charging) { g.fillStyle = me; g.fillRect(x + 3, by + sh - 6, (sw - 6) * p.charge, 3); }
          else if (p.cd > 0 && gun.cd > 0.3) { g.fillStyle = S.COL.muted; g.fillRect(x + 3, by + sh - 6, (sw - 6) * (1 - clamp(p.cd / gun.cd, 0, 1)), 3); }
        }
        { let fs = small ? 9.5 : 12; g.font = F(800, fs); const nw = g.measureText(gun.name).width; if (nw > sw - 10) { fs *= (sw - 10) / nw; g.font = F(800, fs); } } g.fillStyle = S.COL.text; g.fillText(gun.name, x + sw / 2, by + sh * 0.38);
        g.font = FB(700, small ? 8 : 9); g.fillStyle = p.zombie ? ZOMBIE_COL : rc; g.fillText(p.zombie ? 'TOUCH THEM' : S.RARITY[sl.r].name.toUpperCase(), x + sw / 2, by + sh * 0.68);
      } else { g.font = FB(700, small ? 9 : 10); g.fillStyle = S.COL.muted; g.fillText('empty', x + sw / 2, by + sh / 2); }
      const sk = pad ? '' : S.bindLabel(p.human, 'slot' + (i + 1));
      if (sk) { g.font = FM(small ? 8 : 9); g.textAlign = 'left'; g.fillStyle = S.COL.muted; g.fillText(sk, x + 5, by + 8); g.textAlign = 'center'; }
    }
    // dash: its key and how long until it's ready
    {
      const x = bx + (small ? 62 : 96) + gap + 3 * (sw + gap), cdMax = 1.1 * (M.dashMul || 1), ready = p.dashCd <= 0;
      box(g, x, by, dw, sh, 10, S.rgba('#120f1d', 0.78), ready ? S.rgba(me, 0.7) : S.COL.line);
      if (!ready) { g.fillStyle = S.rgba(me, 0.25); g.fillRect(x + 3, by + sh - 6, (dw - 6) * (1 - clamp(p.dashCd / cdMax, 0, 1)), 3); }
      g.font = F(800, small ? 9 : 11); g.fillStyle = ready ? S.COL.text : S.COL.muted; g.fillText('DASH', x + dw / 2, by + sh * 0.38);
      g.font = FM(small ? 8 : 9.5); g.fillStyle = S.COL.muted; g.fillText(keyName(p.human, 'dash'), x + dw / 2, by + sh * 0.7);
    }
    // prompts
    const l = (p.y || 0) < 20 ? nearLoot(p) : null;
    let py = S.touchOn ? H * 0.6 : by - 22;
    if (p.pw) { powerPill(g, p, W / 2, py, small); py -= 32; }
    if (p.guns.filter(Boolean).length > 1 && !p.switchedOnce) {
      if (vw.gunHintT == null) vw.gunHintT = G.t;
      if (G.t - vw.gunHintT < 9) {
        const txt = pad ? 'D-pad ← → switch guns' : `${keyName(p.human, 'prev')} / ${keyName(p.human, 'next')} switch guns${S.bindLabel(p.human, 'slot1') ? ` · ${S.bindLabel(p.human, 'slot1')} ${S.bindLabel(p.human, 'slot2')} ${S.bindLabel(p.human, 'slot3')} pick one` : ''}${p.human === 0 ? ' · or scroll' : ''}`;
        g.font = F(800, small ? 10 : 12); const tw = g.measureText(txt).width;
        pill(g, W / 2 - tw / 2 - 12, py - 12, tw + 24, 24, S.rgba('#120f1d', 0.8), S.COL.line); g.fillStyle = S.COL.text; g.fillText(txt, W / 2, py + 0.5); py -= 30;
      }
    }
    if (l) {
      const txt = `${keyName(p.human, 'swap')}  ·  ${isChest(l) ? 'Open' : 'Pick up'} ${lootName(l)}`;
      g.font = F(800, small ? 11 : 13); const tw = g.measureText(txt).width;
      pill(g, W / 2 - tw / 2 - 14, py - 14, tw + 28, 28, S.rgba('#120f1d', 0.85), lootCol(l)); g.fillStyle = S.COL.text; g.fillText(txt, W / 2, py + 0.5);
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
    if (M.respawn && !(M.lives && p.lives <= 0)) big(`${M.infect && p.zombie ? 'Rising as a zombie in' : 'Respawning in'} ${Math.max(0, Math.ceil(p.respawnT - G.t))}`, p.killer ? `Popped by ${p.killer}` : null);
    else if (M.lives && p.lives <= 0 && !vw.spect) big('Out of lives', p.killer ? `Popped by ${p.killer}` : null);
    else if (vw.spect) big(`Spectating ${vw.spect.name}`, p.killer ? `You were popped by ${p.killer}` : null);
  }
  else if (M.big && alive(p) && p.state === 'ground' && p.landT != null && G.t - p.landT < 7 && p.landT < G.M.orbit * 1.4 && !(G.banner && G.t < G.banner.until)) big('Long way to go?', small ? 'Step on a glowing pad to glide again' : 'Step on any glowing slingshot pad to glide again. They are everywhere');
  else if (G.t < 4 && !M.drop && !(G.banner && G.t < G.banner.until)) big(S.mode(G.mode).name, modeIntro(M));
  if (G.over && !G.shown) big(endWord(p));
  // the bomb fuse, right at the top
  if (alive(p) && p.state === 'ground') {
    const top = li.t + (S.touchOn ? 62 : 44);
    if (G.bomb && G.bomb.holder === p) {
      const left = Math.max(0, G.bomb.left), pu = 0.5 + 0.5 * Math.sin(G.t * (left < 3 ? 14 : 7));
      g.font = F(900, (small ? 22 : 34) + pu * 4); g.lineWidth = 7; g.strokeStyle = 'rgba(10,6,20,0.85)'; const tx = `BOMB ${left.toFixed(1)}`;
      g.strokeText(tx, W / 2, top + 10); g.fillStyle = left < 3 ? '#ffffff' : BOMB_COL; g.fillText(tx, W / 2, top + 10);
    }
  }
  // callouts: DOUBLE POP, RAMPAGE, YOU HAVE THE BOMB
  const bn = G.banner, an = vw.ann;
  if (an) {
    const age = G.t - an.t0;
    if (age > 2.2 || age < -1) vw.ann = null;
    else {
      const sc = 1 + 0.8 * Math.exp(-Math.max(0, age) * 10), a = clamp((2.2 - age) * 2.5, 0, 1), y = H * (bn && G.t < bn.until ? 0.33 : 0.29);
      g.save(); g.globalAlpha = a; g.translate(W / 2, y); g.rotate(-0.04 * Math.exp(-Math.max(0, age) * 6)); g.scale(sc, sc);
      g.font = F(900, small ? 24 : 44); g.lineWidth = 9; g.strokeStyle = 'rgba(10,6,20,0.88)'; g.strokeText(an.t1, 0, 0);
      g.shadowColor = an.col; g.shadowBlur = 26; g.fillStyle = an.col; g.fillText(an.t1, 0, 0); g.shadowBlur = 0;
      if (an.t2) { g.font = FB(800, small ? 12 : 16); g.lineWidth = 5; g.strokeText(an.t2, 0, small ? 25 : 40); g.fillStyle = S.COL.text; g.fillText(an.t2, 0, small ? 25 : 40); }
      g.restore();
    }
  }
  // supernova banner
  if (bn && G.t < bn.until) {
    const a = clamp(Math.min((G.t - (bn.until - 4.5)) * 4, bn.until - G.t), 0, 1), y = H * 0.17;
    g.globalAlpha = a; g.lineWidth = 7; g.strokeStyle = 'rgba(10,6,20,0.8)';
    g.font = F(900, small ? 26 : 44); g.strokeText(bn.t1.toUpperCase(), W / 2, y); g.fillStyle = bn.col || mc; g.fillText(bn.t1.toUpperCase(), W / 2, y);
    g.font = FB(800, small ? 12 : 16); g.lineWidth = 5; g.strokeText(bn.t2, W / 2, y + (small ? 26 : 40)); g.fillStyle = S.COL.text; g.fillText(bn.t2, W / 2, y + (small ? 26 : 40));
    g.globalAlpha = 1;
  }
  // a pointer to the Mythic (and the crown) when it is off screen
  const pointTo = (wx, wz, held, what, col, lab, offOnly) => {
    const sp = proj(vw, wx, 40, wz), d = Math.hypot(wx - p.x, wz - p.z);
    const dist = d >= 1000 ? (d / 1000).toFixed(1) + 'k' : String(Math.round(d));
    const label = (lab || (held ? (held.human >= 0 ? held.name.toUpperCase() : held.name) + ' has the ' + what : what)) + ' · ' + dist;
    g.font = F(800, small ? 10 : 12);
    if (sp && sp.x > 30 && sp.x < W - 30 && sp.y > 40 && sp.y < H - 40) {
      if (!held && !offOnly) { const tw = g.measureText(label).width; pill(g, sp.x - tw / 2 - 8, sp.y - 52, tw + 16, 20, S.rgba('#120f1d', 0.8), col); g.fillStyle = S.COL.text; g.fillText(label, sp.x, sp.y - 41.5); }
    } else {
      let dx = wx - vw.cx, dz = wz - vw.cz; if (vw.rot) { dx = -dx; dz = -dz; }
      const a = Math.atan2(dz, dx), ex = W / 2 - 70, ey = H / 2 - 70, k = 1 / Math.max(Math.abs(Math.cos(a)) / ex, Math.abs(Math.sin(a)) / ey);
      const ax = W / 2 + Math.cos(a) * k, ay = H / 2 + Math.sin(a) * k;
      g.save(); g.translate(ax, ay); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(16, 0); g.lineTo(-8, 10); g.lineTo(-3, 0); g.lineTo(-8, -10); g.closePath(); g.fill(); g.restore();
      const tw = g.measureText(label).width, lxx = clamp(ax - Math.cos(a) * 30, tw / 2 + 10, W - tw / 2 - 10), lyy = clamp(ay - Math.sin(a) * 26, 14, H - 14);
      pill(g, lxx - tw / 2 - 8, lyy - 10, tw + 16, 20, S.rgba('#120f1d', 0.8), col); g.fillStyle = S.COL.text; g.fillText(label, lxx, lyy + 0.5);
    }
  };
  if (mw && mw.held !== p && alive(p) && p.state === 'ground' && !(bn && G.t < bn.until - 1.5)) pointTo(mw.x, mw.z, mw.held, 'Mythic', mc);
  if (G.crown && G.crown.holder !== p && alive(p) && p.state === 'ground') { const C = G.crown, h = C.holder; pointTo(h ? h.x : C.x, h ? h.z : C.z, h, 'crown', CROWN_COL); }
  if (alive(p) && p.state === 'ground') {
    if (G.jugg && G.jugg.holder && G.jugg.holder !== p) { const h = G.jugg.holder; pointTo(h.x, h.z, h, '', JUGG_COL, `Juggernaut ${h.name}`); }
    if (G.hill && Math.hypot(p.x - G.hill.x, p.z - G.hill.z) > G.hill.r) pointTo(G.hill.x, G.hill.z, null, 'Hill', HILL_COL, null, true);
    if (G.ball) pointTo(G.ball.x, G.ball.z, null, 'Ball', BALL_COL, null, true);
    if (M.bounty && p.target && alive(p.target) && p.target.state === 'ground') pointTo(p.target.x, p.target.z, p.target, '', BOUNTY_COL, `Target ${p.target.name}`);
  }
  // hit marker
  if (vw.hitT != null && G.t - vw.hitT < 0.16 && alive(p) && p.state === 'ground') {
    const dd = vw.fp ? 380 : clamp(p.aimDist || 300, 90, 520), s2 = proj(vw, p.x + Math.cos(p.aim) * dd, 22 + (p.y || 0), p.z + Math.sin(p.aim) * dd);
    if (s2) { const k = 1 - (G.t - vw.hitT) / 0.16; g.strokeStyle = S.rgba('#ffffff', 0.95 * k); g.lineWidth = 2.5; g.beginPath(); for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { g.moveTo(s2.x + a * 6, s2.y + b * 6); g.lineTo(s2.x + a * 13, s2.y + b * 13); } g.stroke(); }
  }
  // first person: a crosshair where shots go, and a hint to capture the mouse
  if (vw.fp && !S.touchOn && alive(p) && p.state === 'ground' && !vw.map) {
    const s = proj(vw, p.x + Math.cos(p.aim) * 380, 22 + (p.y || 0), p.z + Math.sin(p.aim) * 380) || { x: W / 2, y: H / 2 };
    g.strokeStyle = 'rgba(10,6,20,0.7)'; g.lineWidth = 4;
    const cross = () => { g.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(s.x + a * 5, s.y + b * 5); g.lineTo(s.x + a * 13, s.y + b * 13); } g.stroke(); };
    cross(); g.strokeStyle = me; g.lineWidth = 2; cross();
    g.fillStyle = me; g.beginPath(); g.arc(s.x, s.y, 1.8, 0, TAU); g.fill();
    if (p.human === 0 && views.length === 1 && !S.mouse.locked && !S.pads[0]) { g.font = FB(700, small ? 10.5 : 12); g.textAlign = 'center'; g.fillStyle = S.COL.muted; g.fillText('Click to aim with the mouse · A and D turn until then', W / 2, s.y + 34); }
  }
  if (vw.map) drawFullMap(g, vw, W, H, li, { p, fp, me, mall, small, mm: { mr, mx, my } });
}
function powerPill(g, p, x, y, small) {
  const P = POWERS[p.pw.id], left = Math.max(0, p.pw.until - G.t), txt = `${P.name.toUpperCase()}  ${Math.ceil(left)}s${p.pw.id === 'shield' ? '  ·  ' + Math.ceil(p.pw.hp) : ''}`;
  g.font = F(800, small ? 10 : 12); g.textAlign = 'center'; g.textBaseline = 'middle';
  const tw = g.measureText(txt).width, w = tw + 30, full = P.dur * (modIs('surge') ? 1.5 : 1);
  pill(g, x - w / 2, y - 12, w, 24, S.rgba('#120f1d', 0.85), P.col);
  g.fillStyle = S.rgba(P.col, 0.35); g.fillRect(x - w / 2 + 12, y + 7, (w - 24) * clamp(left / full, 0, 1), 2);
  g.fillStyle = P.col; g.fillText(txt, x, y);
}

// ----------------------------------------------------------------------
//  maps: the minimap and the full map share one drawing routine
// ----------------------------------------------------------------------
const MINI_R = 14000; // how far around you the big map's minimap reaches
function drawMap(g, o) {
  const M = G.M, { p, fp, cx, cy, s, ox, oz } = o, full = !!o.full;
  const X = x => cx + (x - ox) * s, Y = z => cy + (z - oz) * s;
  const shape = () => { g.beginPath(); if (o.r) g.arc(cx, cy, o.r, 0, TAU); else if (g.roundRect) g.roundRect(o.x0, o.y0, o.w, o.h, 14); else g.rect(o.x0, o.y0, o.w, o.h); };
  const hw = (o.r || Math.max(o.w, o.h) / 2) / s * 1.05; // half the shown area, in world units
  // keep a marker inside the map frame so off-map things still show which way they are
  const pin = (x, zz, inset = 7) => {
    let sx = X(x), sy = Y(zz);
    if (o.r) { const dx = sx - cx, dy = sy - cy, d = Math.hypot(dx, dy), lim = o.r - inset; if (d > lim) { sx = cx + dx / d * lim; sy = cy + dy / d * lim; } }
    else { sx = clamp(sx, o.x0 + inset, o.x0 + o.w - inset); sy = clamp(sy, o.y0 + inset, o.y0 + o.h - inset); }
    return [sx, sy];
  };
  g.save(); shape(); g.clip(); g.fillStyle = '#0b0816'; g.fill();
  g.fillStyle = '#1d1730'; g.beginPath(); g.arc(X(0), Y(0), M.mapR * s, 0, TAU); g.fill();
  const z = G.zone;
  if (z && z.state !== 'pre') {
    g.beginPath(); g.arc(X(0), Y(0), M.mapR * s, 0, TAU); g.moveTo(X(z.x) + z.r * s, Y(z.z)); g.arc(X(z.x), Y(z.z), z.r * s, 0, TAU, true);
    g.fillStyle = S.rgba(S.COL.danger, 0.28); g.fill('evenodd');
    g.strokeStyle = S.COL.text; g.lineWidth = 1.5; g.beginPath(); g.arc(X(z.x), Y(z.z), z.r * s, 0, TAU); g.stroke();
    if (z.state === 'wait') { g.setLineDash([3, 3]); g.strokeStyle = '#ffffff'; g.beginPath(); g.arc(X(z.nx), Y(z.nz), Math.max(1, z.nr * s), 0, TAU); g.stroke(); g.setLineDash([]); }
  }
  const hx = X(G.hole.x), hy = Y(G.hole.z), hr = G.hole.r * s;
  const hg = g.createRadialGradient(hx, hy, hr * 0.8, hx, hy, hr * 2.4 + 1);
  hg.addColorStop(0, S.rgba(S.COL.core, 0.55)); hg.addColorStop(1, S.rgba(S.COL.core, 0)); g.fillStyle = hg; g.beginPath(); g.arc(hx, hy, hr * 2.4 + 1, 0, TAU); g.fill();
  g.fillStyle = '#000'; g.beginPath(); g.arc(hx, hy, Math.max(2, hr), 0, TAU); g.fill();
  // slingshots, once they're far enough apart to read
  if (M.big && s * M.slingGap > 7) {
    const d = full ? 2.6 : 1.8; g.fillStyle = S.rgba(S.COL.ally, full ? 0.6 : 0.5);
    slingNear(ox, oz, hw, q => { const sx = X(q.x), sy = Y(q.z); g.fillRect(sx - d / 2, sy - d / 2, d, d); });
  }
  // landmark names, nearest first, skipping any that would overlap
  const items = G.pois.filter(q => Math.abs(q.x - ox) < hw && Math.abs(q.z - oz) < hw);
  if (full || o.local || (o.r > 60 && items.length <= 12)) {
    const ref = fp || { x: ox, z: oz }, fs = full ? (o.small ? 10.5 : 12) : 8.5, placed = [];
    items.sort((a, b) => Math.hypot(a.x - ref.x, a.z - ref.z) - Math.hypot(b.x - ref.x, b.z - ref.z));
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = FB(800, fs);
    for (const q of items) {
      const sx = X(q.x), sy = Y(q.z), ly = sy - (full ? 10 : 6), tw = g.measureText(q.name).width, th = fs + 3;
      g.fillStyle = S.rgba(S.COL.text, 0.55); g.beginPath(); g.arc(sx, sy, full ? 2.6 : 1.6, 0, TAU); g.fill();
      const rx = sx - tw / 2 - 3, ry = ly - th / 2;
      // only names that fit inside the frame
      if (o.r ? Math.hypot(Math.max(Math.abs(rx - cx), Math.abs(rx + tw + 6 - cx)), Math.max(Math.abs(ry - cy), Math.abs(ry + th - cy))) > o.r - 2 : rx < o.x0 + 2 || rx + tw + 6 > o.x0 + o.w - 2 || ry < o.y0 + 2 || ry + th > o.y0 + o.h - 2) continue;
      if (placed.some(r => rx < r[0] + r[2] && rx + tw + 6 > r[0] && ry < r[1] + r[3] && ry + th > r[1])) continue;
      placed.push([rx, ry, tw + 6, th]);
      g.lineWidth = 3; g.strokeStyle = 'rgba(11,8,22,0.85)'; g.strokeText(q.name, sx, ly); g.fillStyle = S.rgba(S.COL.text, full ? 0.95 : 0.82); g.fillText(q.name, sx, ly);
    }
  }
  if (G.mode === 'rumble') for (const sd of [-1, 1]) { g.strokeStyle = sd < 0 ? S.COL.ally : S.COL.danger; g.beginPath(); g.arc(X(sd * M.mapR * 0.78), Y(0), 330 * s, 0, TAU); g.stroke(); }
  if (G.comet && G.players.some(q => q.state === 'orbit')) { g.setLineDash([2, 4]); g.strokeStyle = S.rgba('#ffe2b0', 0.6); g.beginPath(); g.arc(X(0), Y(0), G.comet.r * s, 0, TAU); g.stroke(); g.setLineDash([]); g.fillStyle = '#fff4dc'; g.beginPath(); g.arc(X(G.comet.x), Y(G.comet.z), 3.5, 0, TAU); g.fill(); }
  // which way the safe zone is, when it is off the minimap
  if (o.local && z && z.state !== 'pre') {
    const tx = z.state === 'wait' ? z.nx : z.x, tz = z.state === 'wait' ? z.nz : z.z, d = Math.hypot(tx - ox, tz - oz);
    if (d > hw * 0.8) { const a = Math.atan2(tz - oz, tx - ox), ax = cx + Math.cos(a) * (o.r - 9), ay = cy + Math.sin(a) * (o.r - 9); g.save(); g.translate(ax, ay); g.rotate(a); g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(6, 0); g.lineTo(-4, 5); g.lineTo(-4, -5); g.closePath(); g.fill(); g.restore(); }
  }
  for (const q of G.players) {
    if (!alive(q) || q === p || q.state === 'orbit' || q.netHidden) continue;
    if (!(q.team === p.team && !M.ffa)) continue;
    const [sx, sy] = pin(q.x, q.z), col = q.human === 0 ? S.COL.sol : q.human === 1 ? S.COL.nox : S.COL.ally;
    g.fillStyle = col; g.beginPath(); g.arc(sx, sy, full ? 4 : 3, 0, TAU); g.fill();
    if (full) { g.font = FB(800, 10.5); g.textAlign = 'left'; g.lineWidth = 3; g.strokeStyle = 'rgba(11,8,22,0.85)'; g.strokeText(q.name, sx + 7, sy); g.fillStyle = col; g.fillText(q.name, sx + 7, sy); g.textAlign = 'center'; }
  }
  // every Mythic, on the ground or in someone's hands, shows for everyone
  const mc = S.RARITY[MYTH].col;
  for (const w of o.mall) {
    const [qx, qz] = pin(w.x, w.z), pu = 0.5 + 0.5 * Math.sin(G.t * 6);
    g.strokeStyle = S.rgba(mc, 0.9 - pu * 0.6); g.lineWidth = 2; g.beginPath(); g.arc(qx, qz, 5 + pu * 7, 0, TAU); g.stroke();
    g.fillStyle = mc; g.beginPath(); g.moveTo(qx, qz - 5.5); g.lineTo(qx + 4.5, qz); g.lineTo(qx, qz + 5.5); g.lineTo(qx - 4.5, qz); g.closePath(); g.fill();
  }
  // supply drops: falling or landed
  for (const l of G.supplies || []) {
    if (!l.alive) continue;
    const [qx, qz] = pin(l.x, l.z), pu = 0.5 + 0.5 * Math.sin(G.t * 5), sc = CHESTS.supply.col;
    g.strokeStyle = S.rgba(sc, 0.9 - pu * 0.6); g.lineWidth = 2; g.beginPath(); g.arc(qx, qz, 5 + pu * 6, 0, TAU); g.stroke();
    g.fillStyle = sc; g.fillRect(qx - 3.5, qz - 3.5, 7, 7);
  }
  for (const m of G.meteors) { const sx = X(m.x), sy = Y(m.z); g.strokeStyle = S.rgba(MET_COL, 0.8); g.lineWidth = 1.2; g.beginPath(); g.arc(sx, sy, Math.max(2, m.r * s), 0, TAU); g.stroke(); }
  if (G.crown) { const C = G.crown, h = C.holder, [qx, qz] = pin(h ? h.x : C.x, h ? h.z : C.z), pu = 0.5 + 0.5 * Math.sin(G.t * 5); g.strokeStyle = S.rgba(CROWN_COL, 0.9 - pu * 0.6); g.lineWidth = 2; g.beginPath(); g.arc(qx, qz, 5 + pu * 6, 0, TAU); g.stroke(); g.fillStyle = CROWN_COL; g.beginPath(); g.moveTo(qx - 5, qz + 3); g.lineTo(qx - 5, qz - 3); g.lineTo(qx - 2.5, qz); g.lineTo(qx, qz - 4); g.lineTo(qx + 2.5, qz); g.lineTo(qx + 5, qz - 3); g.lineTo(qx + 5, qz + 3); g.closePath(); g.fill(); }
  if (G.hill) { const H = G.hill, [qx, qz] = pin(H.x, H.z); g.strokeStyle = H.owner === p ? S.COL.sol : H.contested ? S.COL.danger : HILL_COL; g.lineWidth = 2; g.beginPath(); g.arc(qx, qz, Math.max(5, H.r * s), 0, TAU); g.stroke(); g.fillStyle = S.rgba(HILL_COL, 0.25); g.fill(); }
  if (G.ball) { const gx = goalX(); for (const sd of [-1, 1]) { g.strokeStyle = (sd < 0 ? 0 : 1) === p.team ? S.COL.ally : S.COL.danger; g.lineWidth = 2; g.beginPath(); g.arc(X(sd * gx), Y(0), Math.max(3, GOAL_R * s), 0, TAU); g.stroke(); } const [qx, qz] = pin(G.ball.x, G.ball.z); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(qx, qz, 4.5, 0, TAU); g.fill(); g.strokeStyle = '#120f1d'; g.lineWidth = 1.5; g.stroke(); }
  if (G.jugg && G.jugg.holder && G.jugg.holder !== p) { const h = G.jugg.holder, [qx, qz] = pin(h.x, h.z); g.fillStyle = JUGG_COL; g.beginPath(); g.arc(qx, qz, 5, 0, TAU); g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 1; g.stroke(); }
  if (G.M.bounty && p.target && alive(p.target)) { const [qx, qz] = pin(p.target.x, p.target.z); g.strokeStyle = BOUNTY_COL; g.lineWidth = 2; g.beginPath(); g.arc(qx, qz, 5, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(qx - 8, qz); g.lineTo(qx + 8, qz); g.moveTo(qx, qz - 8); g.lineTo(qx, qz + 8); g.stroke(); }
  if (G.bomb && G.bomb.holder && G.bomb.holder !== p) { const h = G.bomb.holder, [qx, qz] = pin(h.x, h.z); g.fillStyle = BOMB_COL; g.beginPath(); g.arc(qx, qz, 4, 0, TAU); g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 1; g.stroke(); }
  if (fp) { const [sx, sy] = pin(fp.x, fp.z), k = full ? 1.4 : 1; g.save(); g.translate(sx, sy); g.rotate(fp.aim); g.scale(k, k); g.fillStyle = fp === p ? o.me : S.COL.ally; g.strokeStyle = '#0b0816'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(7, 0); g.lineTo(-4, 4.5); g.lineTo(-2, 0); g.lineTo(-4, -4.5); g.closePath(); g.stroke(); g.fill(); g.restore(); }
  g.restore();
}
// the full map: the whole disc with every landmark, zoomable
function drawFullMap(g, vw, W, H, li, o) {
  const M = G.M, small = o.small, top = li.t + (small ? 72 : 54), bottom = H - li.b - (small ? 34 : 14);
  const side = Math.max(120, Math.min(W - li.l - li.r - 24, bottom - top - 26));
  const x0 = li.l + (W - li.l - li.r - side) / 2, y0 = top + 26;
  const zf = vw.mapZ || 1, s = zf * side / 2 / M.mapR, half = side / 2 / s;
  const ref = o.fp || (G.comet && o.p.state === 'orbit' ? G.comet : { x: 0, z: 0 });
  const ox = zf > 1 ? clamp(ref.x, -M.mapR + half, M.mapR - half) : 0, oz = zf > 1 ? clamp(ref.z, -M.mapR + half, M.mapR - half) : 0;
  g.fillStyle = 'rgba(8,6,16,0.55)'; g.fillRect(0, 0, W, H);
  box(g, x0 - 3, y0 - 3, side + 6, side + 6, 16, null, S.COL.line);
  drawMap(g, { p: o.p, fp: o.fp, me: o.me, mall: o.mall, full: true, small, x0, y0, w: side, h: side, cx: x0 + side / 2, cy: y0 + side / 2, s, ox, oz });
  // header: title, zone timer and how to close or zoom
  g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = F(900, small ? 13 : 16); g.fillStyle = S.COL.text; g.fillText('MAP', x0, y0 - 14);
  const z = G.zone, zt = !z ? '' : z.state === 'pre' ? `Zone appears in ${S.fmtTime(z.timer)}` : z.state === 'wait' ? `Zone closes in ${S.fmtTime(z.timer)}` : `Zone closing ${S.fmtTime(z.timer)}`;
  const i = o.p.human, help = S.touchOn ? 'Tap ✕ to close · + and − zoom' : S.pads[i] ? 'Back closes · d-pad up and down zoom' : `${keyName(i, 'map')} closes · ${i === 0 ? 'wheel or + and − zoom' : 'zoom with the wheel'}`;
  g.textAlign = 'right'; g.font = FB(700, small ? 10 : 11.5); g.fillStyle = S.COL.muted;
  if (small) { g.fillText(`${zt}${zt ? '  ·  ' : ''}×${zf}`, x0 + side, y0 - 14); g.textAlign = 'center'; g.fillText(help, x0 + side / 2, y0 + side + 16); }
  else g.fillText(`${zt}${zt ? '   ·   ' : ''}${help}   ·   ×${zf}`, x0 + side, y0 - 14);
  if (S.touchOn) { const { mx, my } = o.mm; g.fillStyle = S.rgba('#120f1d', 0.85); g.strokeStyle = S.COL.line; g.lineWidth = 1.5; g.beginPath(); g.arc(mx, my, 20, 0, TAU); g.fill(); g.stroke(); g.fillStyle = S.COL.text; g.font = F(900, 14); g.textAlign = 'center'; g.fillText('✕', mx, my + 1); }
}


// ----------------------------------------------------------------------
//  online: the host runs the match and streams it, everyone else mirrors it
// ----------------------------------------------------------------------
const STATES = ['orbit', 'glide', 'ground', 'dead'];
const ZSTATES = ['pre', 'wait', 'shrink'];
const KINDS = ['pellet', 'rail', 'lob', 'myth'];
function netStart() {
  const N = S.net;
  if (!N) return;
  if (G.net === 'host') {
    N.game = {
      left(id) { const p = G && G.players.find(q => q.netId === id); if (p && G.live) feed(`${p.name} disconnected · a bot takes over`, S.COL.muted); },
      joined() {},
      hostMsg() {},
    };
    const roster = G.players.map(p => [p.id, p.name, p.skin, p.team, p.netId != null ? p.netId : -1]);
    const base = { mode: G.mode, seed: G.seed, roster, teamCount: G.teamCount, teamSize: G.teamSize, skill: G.cfg.skill };
    S.keepAlive(true);
    for (const p of G.players) if (p.netId != null) N.sendTo(p.netId, { t: 'start', cfg: Object.assign({ you: p.netId }, base) });
  } else if (G.net === 'client') {
    G.snapN = -1; G.snapT = 0; G.snapAt = performance.now(); G.netAlive = G.players.length; G.cn = { fn: 0, dn: 0, wn: 0, pn: 0, nn: 0, sn: 0, s: 0, q: 0 }; G.inAcc = 0;
    for (const p of G.players) if (p.human !== 0) p.netHidden = true;
    N.game = {
      clientMsg: m => { if (G && G.net === 'client') clientMsg(m); },
      hostLost: () => { if (G && G.net === 'client' && !G.shown) { G.shown = true; S.resultsCard.show({ eyebrow: 'Online', place: 'Offline', title: 'The host left the game', rows: [], onAgain: () => S.switchTo('lobby') }); } },
    };
  }
}
const netLive = id => { const i = S.net.inputs.get(id); return !!i && performance.now() - (i.at || 0) < 2500; };
function netInput(p) {
  const n = S.net.inputs.get(p.netId);
  const st = p.netSt || (p.netSt = { fn: n.fn, dn: n.dn, wn: n.wn, pn: n.pn, nn: n.nn, sn: n.sn });
  const inp = { mx: n.mx, mz: n.mz, fire: n.f, dash: n.d, swap: n.w, aim: n.a, aimDist: n.ad };
  inp.fireP = n.fn > st.fn; inp.dashP = n.dn > st.dn; inp.swapP = n.wn > st.wn;
  inp.prevP = n.pn > st.pn; inp.nextP = n.nn > st.nn; if (n.sn > st.sn) inp.slot = n.s;
  if (inp.fireP && !inp.fire) inp.fire = true; // a tap that came and went between two packets
  st.fn = n.fn; st.dn = n.dn; st.wn = n.wn; st.pn = n.pn; st.nn = n.nn; st.sn = n.sn;
  return inp;
}
function encPlayer(p) {
  const fl = (p.alive ? 1 : 0) | (p.inv > 0 ? 2 : 0) | (p.charging ? 4 : 0) | (p.dashT > 0 ? 8 : 0) | (p.beam ? 16 : 0) | (p.beam && p.beam.hit ? 32 : 0);
  return [p.id, r0(p.x), r0(p.z), r0(p.y || 0), r2(p.aim), r1(p.mass), Math.max(0, STATES.indexOf(p.state)), fl, r0(p.vx + p.dvx + p.ex), r0(p.vz + p.dvz + p.ez),
    p.guns.map(g => (g ? g.id + ':' + g.r : '')).join(','), p.cur, r2(p.charge || 0), r2(p.flash || 0), r2(p.squash || 0), p.beam ? r0(p.beam.x) : 0, p.beam ? r0(p.beam.z) : 0, r1(p.glide || 0),
    p.pw ? POWER_IDS.indexOf(p.pw.id) + 1 : 0, p.pw ? r1(p.pw.until - G.t) : 0, p.pw ? r0(p.pw.hp) : 0, p.streak || 0, r1(p.crownS || 0), r1(p.pts || 0), p.lives | 0, p.team, r0(p.pct || 0), p.zombie ? 1 : 0];
}
function snapshotFor(id) {
  const me = G.players.find(p => p.netId === id); if (!me) return null;
  const inp = S.net.inputs.get(id);
  const fx = inp ? inp.x : me.x, fz = inp ? inp.z : me.z, D = inp ? inp.D : 900;
  const near = clamp(D * 2 + 400, 900, 3200), pr = near + 700;
  const cols = [], ci = new Map(); const col = c => { let k = ci.get(c); if (k == null) { k = cols.length; cols.push(c); ci.set(c, k); } return k; };
  const ps = [];
  for (const p of G.players) {
    const mate = p.team === me.team && !G.M.ffa;
    if (p === me || mate || ((p.state === 'ground' || p.state === 'glide') && Math.abs(p.x - fx) < pr && Math.abs(p.z - fz) < pr)) ps.push(encPlayer(p));
  }
  const bs = [];
  for (const b of G.bullets) { if (bs.length >= 160) break; if (Math.abs(b.x - fx) < near && Math.abs(b.z - fz) < near) bs.push([r0(b.x), r0(b.z), r0(b.y), r1(b.r), col(b.col), KINDS.indexOf(b.kind), r0(b.vx), r0(b.vz)]); }
  const z = G.zone, c = G.comet;
  const out = { t: 's', n: G.snapN, T: r2(G.t), al: G.players.filter(alive).length, at: G.aliveTeams, h: [r0(G.hole.x), r0(G.hole.z), r1(G.hole.r)], p: ps, b: bs,
    me: [me.kills, r0(me.dmg), r0(me.peak), r0(me.shot), r2(me.dashCd), r2(me.cd), r1(me.respawnT || 0), me.place || 0, r1(me.survive || 0), me.killer || '', me.bestStreak || 0, r1(me.crownS || 0), me.target ? me.target.id : -1] };
  if (G.bomb) out.bm = [G.bomb.holder ? G.bomb.holder.id : -1, r1(G.bomb.left), r1(G.bomb.total)];
  if (G.crown) out.cr = [G.crown.holder ? G.crown.holder.id : -1, r0(G.crown.x), r0(G.crown.z), G.players.slice().sort((a, b) => (b.crownS || 0) - (a.crownS || 0)).slice(0, 6).map(q => [q.id, r1(q.crownS || 0)])];
  if (G.meteors.length) out.mt = G.meteors.filter(m => Math.abs(m.x - fx) < pr && Math.abs(m.z - fz) < pr).slice(0, 40).map(m => [r0(m.x), r0(m.z), r0(m.r), r2(m.t0 + m.T - G.t), r2(m.T), r2(m.a)]);
  if (z) out.z = [r0(z.x), r0(z.z), r0(z.r), r0(z.nx), r0(z.nz), r0(z.nr), z.phase, ZSTATES.indexOf(z.state), r1(z.timer), r1(z.total)];
  if (c) out.c = [Math.round(c.a * 1e4) / 1e4, r2(c.t)];
  if (G.mode === 'rumble' || G.ball) out.ts = G.teamScore;
  if (G.M.pts) out.lb = G.players.slice().sort((a, b) => (b.pts || 0) - (a.pts || 0)).slice(0, 6).map(q => [q.id, r1(q.pts || 0)]);
  if (G.jugg) out.jg = G.jugg.holder ? G.jugg.holder.id : -1;
  if (G.hill) out.hl = [r0(G.hill.x), r0(G.hill.z), r0(G.hill.r), G.hill.owner ? G.hill.owner.id : -1, G.hill.contested ? 1 : 0, r1(G.hill.moveAt - G.t)];
  if (G.ball) out.ba = [r0(G.ball.x), r0(G.ball.z), r0(G.ball.vx), r0(G.ball.vz), r1(Math.max(0, G.ball.freeze - G.t))];
  if (G.infect) out.inf = [G.infect.started ? 1 : 0, r1(G.infect.at - G.t), G.players.filter(q => q.team === 0).map(q => q.id)];
  { const ws = mythAll(); out.my = ws.length ? ws.map(w => [r0(w.x), r0(w.z), w.held ? w.held.id : -1]) : 0; }
  if (G.mode === 'gorge') out.rk = G.players.filter(alive).sort((x, y) => y.mass - x.mass).slice(0, 5).map(q => [q.id, r1(q.mass)]);
  if (G.orbs.length) out.o = G.orbs.filter(o => Math.abs(o.x - fx) < pr && Math.abs(o.z - fz) < pr).map(o => [r0(o.x), r0(o.z), r2(o.life), r2(o.max), r0(o.vx), r0(o.vz), o.gid === 'crunch' ? 1 : 0]);
  const fxl = [];
  for (const e of G.fxq) {
    if (e[0] === 'm' || e[0] === 'h' || e[0] === 'a' || e[0] === 'k') { if (e[1] === id || e[1] === -1) fxl.push(e); continue; }
    if (e[0] === 'x' || e[0] === 'b') { fxl.push(e); continue; }
    const ex = e[0] === 'p' ? e[1] : e[0] === 'f' ? e[1] : e[2], ez = e[0] === 'p' ? e[3] : e[0] === 'f' ? e[2] : e[3];
    if (Math.abs(ex - fx) < pr && Math.abs(ez - fz) < pr) fxl.push(e);
  }
  if (fxl.length) out.fx = fxl.slice(-80);
  // shards change slowly, so they ride along on every third snapshot
  if (G.snapN % 3 === 0) {
    const sh = [];
    nearShards(fx, fz, near, q => { if (sh.length < 420) sh.push([r0(q.x), r0(q.z), r1(q.m), col(q.col), r0(q.y || 0)]); });
    out.sh = sh;
  }
  out.cl = cols;
  let str = JSON.stringify(out);
  if (str.length > 15000 && out.sh) { out.sh = out.sh.slice(0, 120); str = JSON.stringify(out); }
  if (str.length > 15000) { out.b = out.b.slice(0, 40); delete out.fx; str = JSON.stringify(out); }
  return str;
}
function hostNet(dt) {
  const N = S.net;
  if (G.feedq.length) { N.broadcast({ t: 'fd', l: G.feedq.slice(-12) }); G.feedq = []; }
  if (G.lootq.length) { N.broadcast({ t: 'lt', l: G.lootq }); G.lootq = []; }
  G.netAcc = (G.netAcc || 0) + dt;
  if (G.netAcc < 1 / 15) return;
  G.netAcc = 0; G.snapN = (G.snapN || 0) + 1;
  for (const p of G.players) if (p.netId != null) { const s = snapshotFor(p.netId); if (s) N.sendTo(p.netId, s, false); }
  G.fxq = [];
}
function netEnd() {
  S.net.broadcast({ t: 'end', at: G.aliveTeams, tc: G.teamCount, tz: G.teamSize, ts: G.teamScore,
    ps: G.players.map(p => [p.id, p.kills, r0(p.dmg), r0(p.peak), r0(p.shot), r1(p.survive), p.place || 0, p.killer || '', p.alive ? 1 : 0, r1(p.mass), p.bestStreak || 0, r1(p.crownS || 0), r1(p.pts || 0), p.lives | 0, p.team]) });
}

// the joined side
const num = v => (Number.isFinite(v) ? v : 0);
const text = (v, n = 24) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>&"'`\\]/g, '').slice(0, n);
function clientMsg(m) {
  if (m.t === 's') { if (!(m.n > G.snapN)) return; G.snapN = m.n; applySnap(m); }
  else if (m.t === 'fd' && Array.isArray(m.l)) { for (const [t, col] of m.l) feed(text(t, 80), text(col, 9)); }
  else if (m.t === 'lt' && Array.isArray(m.l)) {
    for (const e of m.l) {
      if (e[0] === 'a' && (S.GUNS[e[4]] || CHESTS[e[4]])) {
        if (G.loot.some(l => l.lid === e[1])) continue;
        const f = Array.isArray(e[6]) ? { sx: num(e[6][0]), sz: num(e[6][1]), t0: G.t, T: clamp(num(e[6][2]), 0.1, 8), h: e[6][3] === -2 ? -2 : num(e[6][3]) > 0 ? num(e[6][3]) : null } : null;
        const l = { x: num(e[2]), z: num(e[3]), id: e[4], r: clamp(e[5] | 0, 0, MYTH), t: rand(0, 9), alive: true, mesh: null, lid: e[1], fly: f }; G.loot.push(l); lootIndex(l);
        if (l.id === 'supply') (G.supplies || (G.supplies = [])).push(l);
      }
      else if (e[0] === 'd') { const l = G.loot.find(q => q.lid === e[1]); if (l) { l.alive = false; if (l.mesh) { R.scene.remove(l.mesh); l.mesh = null; } } }
    }
  } else if (m.t === 'end' && Array.isArray(m.ps)) {
    for (const a of m.ps) { const p = G.players[a[0]]; if (!p) continue; Object.assign(p, { kills: num(a[1]), dmg: num(a[2]), peak: num(a[3]), shot: num(a[4]), survive: num(a[5]), place: num(a[6]), killer: a[7] ? text(a[7]) || null : null, alive: !!a[8], mass: num(a[9]), bestStreak: num(a[10]), crownS: num(a[11]), pts: num(a[12]), lives: num(a[13]) | 0, team: a[14] == null ? p.team : num(a[14]) | 0 }); if (!p.alive) p.state = 'dead'; }
    G.aliveTeams = num(m.at); if (Array.isArray(m.ts)) G.teamScore = m.ts.map(num);
    G.over = true;
    if (!G.shown) showResults();
  }
}
function applySnap(s) {
  G.snapT = num(s.T); G.snapAt = performance.now();
  if (Math.abs(G.t - G.snapT) > 0.6) G.t = G.snapT;
  const cols = Array.isArray(s.cl) ? s.cl.map(c => (typeof c === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(c) ? c : '#ffffff')) : [];
  const colOf = i => cols[i] || '#ffffff';
  if (Array.isArray(s.h)) { G.hole.x = num(s.h[0]); G.hole.z = num(s.h[1]); G.hole.r = Math.max(1, num(s.h[2])); }
  if (Array.isArray(s.z) && G.zone) { const a = s.z.map(num); Object.assign(G.zone, { x: a[0], z: a[1], r: a[2], nx: a[3], nz: a[4], nr: a[5], phase: a[6], state: ZSTATES[a[7]] || 'pre', timer: a[8], total: a[9] || 1 }); }
  if (Array.isArray(s.c) && G.comet) { G.comet.a = num(s.c[0]); G.comet.t = num(s.c[1]); G.comet.x = Math.cos(G.comet.a) * G.comet.r; G.comet.z = Math.sin(G.comet.a) * G.comet.r; }
  G.netAlive = num(s.al); G.aliveTeams = num(s.at);
  if (Array.isArray(s.ts)) G.teamScore = s.ts.map(num);
  if (Array.isArray(s.lb)) for (const e of s.lb) { const q = Array.isArray(e) && G.players[e[0]]; if (q) q.pts = num(e[1]); }
  if (G.jugg && s.jg != null) G.jugg.holder = G.players[s.jg] || null;
  if (G.hill && Array.isArray(s.hl)) { const a = s.hl; Object.assign(G.hill, { x: num(a[0]), z: num(a[1]), r: Math.max(20, num(a[2])), owner: G.players[a[3]] || null, contested: !!a[4], moveAt: G.t + num(a[5]) }); }
  if (G.ball && Array.isArray(s.ba)) { const a = s.ba; const nx = num(a[0]), nz = num(a[1]); if (Math.hypot(G.ball.x - nx, G.ball.z - nz) > 160) { G.ball.x = nx; G.ball.z = nz; } G.ball.tx = nx; G.ball.tz = nz; G.ball.vx = num(a[2]); G.ball.vz = num(a[3]); G.ball.freeze = G.t + num(a[4]); }
  if (G.infect && Array.isArray(s.inf)) { G.infect.started = !!s.inf[0]; G.infect.at = G.t + num(s.inf[1]); if (Array.isArray(s.inf[2])) { const sv = new Set(s.inf[2]); for (const q of G.players) { const z = G.infect.started && !sv.has(q.id); q.team = z ? 1 : 0; q.zombie = z; } } }
  if (s.my != null) G.mythPos = Array.isArray(s.my) ? s.my.slice(0, 40).filter(Array.isArray).map(w => ({ x: num(w[0]), z: num(w[1]), held: G.players[w[2]] || null })) : [];
  if (Array.isArray(s.rk)) { G.netRank = []; for (const [id, m] of s.rk) { const p = G.players[id]; if (p) { p.mass = num(m); G.netRank.push(id); } } }
  if (Array.isArray(s.bm) && G.bomb) { G.bomb.holder = G.players[s.bm[0]] || null; G.bomb.left = num(s.bm[1]); G.bomb.total = Math.max(1, num(s.bm[2])); }
  if (Array.isArray(s.cr) && G.crown) {
    G.crown.holder = G.players[s.cr[0]] || null; G.crown.x = num(s.cr[1]); G.crown.z = num(s.cr[2]);
    if (Array.isArray(s.cr[3])) for (const e of s.cr[3]) { const q = Array.isArray(e) && G.players[e[0]]; if (q) q.crownS = num(e[1]); }
  }
  G.meteors = Array.isArray(s.mt) ? s.mt.filter(Array.isArray).map(a => { const T = Math.max(0.1, num(a[4])); return { x: num(a[0]), z: num(a[1]), r: clamp(num(a[2]), 20, 300), T, t0: G.t - (T - num(a[3])), a: num(a[5]) }; }) : [];
  const seen = new Set();
  for (const a of Array.isArray(s.p) ? s.p : []) { const p = G.players[a[0]]; if (!p || !Array.isArray(a)) continue; seen.add(p); applyPlayer(p, a); }
  for (const p of G.players) p.netHidden = !seen.has(p);
  if (Array.isArray(s.b)) G.bullets = s.b.map(a => ({ x: num(a[0]), z: num(a[1]), y: num(a[2]), r: Math.max(1, num(a[3])), col: colOf(a[4]), kind: KINDS[a[5]] || 'pellet', vx: num(a[6]), vz: num(a[7]) }));
  if (Array.isArray(s.sh)) G.shards = s.sh.map(a => { const m = Math.max(0.1, num(a[2])); return { x: num(a[0]), z: num(a[1]), m, col: colOf(a[3]), y: num(a[4]), vy: 0, vx: 0, vz: 0, r: 2.5 + Math.sqrt(m) * 2.4, t: 1, spin: Math.abs(a[0] * 0.37 + a[1] * 0.11) % 9 }; });
  const os = Array.isArray(s.o) ? s.o : [];
  while (G.orbs.length > os.length) { const o = G.orbs.pop(); if (o.mesh) R.scene.remove(o.mesh); }
  os.forEach((a, i) => {
    const gun = a[6] === 1 ? S.GUNS.crunch : S.GUNS.singularity;
    if (G.orbs[i] && G.orbs[i].gun !== gun) { if (G.orbs[i].mesh) R.scene.remove(G.orbs[i].mesh); G.orbs[i] = null; }
    const o = G.orbs[i] || (G.orbs[i] = { mesh: null, gun }); Object.assign(o, { x: num(a[0]), z: num(a[1]), life: num(a[2]), max: Math.max(0.1, num(a[3])), vx: num(a[4]), vz: num(a[5]) }); });
  const me = G.players.find(p => p.human === 0);
  if (me && Array.isArray(s.me)) { const a = s.me; Object.assign(me, { kills: num(a[0]), dmg: num(a[1]), peak: num(a[2]), shot: num(a[3]), dashCd: num(a[4]), cd: num(a[5]), respawnT: num(a[6]), place: num(a[7]), survive: num(a[8]), killer: a[9] ? text(a[9]) || null : null, bestStreak: num(a[10]), crownS: num(a[11]), target: G.players[a[12]] || null }); }
  for (const e of Array.isArray(s.fx) ? s.fx : []) playFx(e);
}
function applyPlayer(p, a) {
  const prev = p.state, wasHidden = p.netHidden;
  p.state = STATES[a[6]] || 'ground';
  p.alive = !!(a[7] & 1) && p.state !== 'dead';
  const x = num(a[1]), z = num(a[2]);
  p.tx = x; p.tz = z;
  if (wasHidden || prev !== p.state || Math.hypot(p.x - x, p.z - z) > 500) { p.x = x; p.z = z; }
  p.y = num(a[3]);
  const keepAim = p.human === 0 && p.state === 'ground' && G.localAim != null;
  if (!keepAim) p.aim = num(a[4]);
  p.mass = Math.max(0, num(a[5])); p.r = radiusOf(p.mass);
  p.vx = num(a[8]); p.vz = num(a[9]); p.dvx = 0; p.dvz = 0;
  p.inv = a[7] & 2 ? 1 : 0; p.charging = !!(a[7] & 4); p.dashT = a[7] & 8 ? 0.1 : 0;
  p.beam = a[7] & 16 ? { x: num(a[15]), z: num(a[16]), hit: !!(a[7] & 32) } : null;
  if (typeof a[10] === 'string') {
    const gs = a[10].split(',');
    p.guns = [0, 1, 2].map(i => { const q = gs[i]; if (!q) return null; const [gid, r] = q.split(':'); return S.GUNS[gid] ? { id: gid, r: clamp(r | 0, 0, MYTH) } : null; });
    if (!p.guns[0]) p.guns[0] = { id: 'pebbler', r: 0 };
  }
  p.cur = p.guns[a[11]] ? a[11] : 0;
  p.charge = num(a[12]); p.flash = Math.max(p.flash || 0, num(a[13])); p.squash = Math.max(p.squash || 0, num(a[14])); p.glide = num(a[17]);
  const pi = num(a[18]) | 0; p.pw = pi > 0 && POWER_IDS[pi - 1] ? { id: POWER_IDS[pi - 1], until: G.t + num(a[19]), hp: num(a[20]) } : null;
  p.streak = num(a[21]) | 0; p.crownS = num(a[22]); p.pts = num(a[23]); p.lives = num(a[24]) | 0; p.team = num(a[25]) | 0; p.pct = num(a[26]); p.zombie = !!a[27];
}
function playFx(e) {
  if (!Array.isArray(e)) return;
  const k = e[0];
  if (k === 'p') { const n = clamp(e[5] | 0, 0, 60); if (n) puff(num(e[1]), num(e[2]), num(e[3]), String(e[4]), n, num(e[6]) || 220, num(e[7]) || 0.6, num(e[8]) || 14); }
  else if (k === 'f') floatText(num(e[1]), num(e[2]), String(e[3]).slice(0, 8), String(e[4]), !!e[5]);
  else if (k === 's' && SNDS.has(e[1])) {
    const x = num(e[2]), z = num(e[3]), args = Array.isArray(e[4]) ? e[4].slice(0, 2).map(num) : [];
    S.sfx[e[1]](...args, sfxGain(x, z));
    if (e[1] === 'explode') for (const v of views) { const d = Math.hypot(v.cx - x, v.cz - z); if (d < 600) v.shake = Math.min(20, v.shake + 10 * (1 - d / 600)); }
    if (e[1] === 'meteor' || e[1] === 'bomb') for (const v of views) { const d = Math.hypot(v.cx - x, v.cz - z), R2 = e[1] === 'bomb' ? 1200 : 700; if (d < R2) v.shake = Math.min(26, v.shake + 20 * (1 - d / R2)); }
  } else if (k === 'm' && SNDS.has(e[2])) S.sfx[e[2]](...(Array.isArray(e[3]) ? e[3].slice(0, 2).map(v => (typeof v === 'boolean' ? v : num(v))) : []));
  else if (k === 'x') { if (G.boomFx && G.t - G.boomFx.t0 < 3) return; novaFx(num(e[1]), num(e[2]), Math.max(1, num(e[3])), Math.max(1, num(e[4])), String(e[5])); }
  else if (k === 'h') { const vw = views[0]; if (vw) { vw.shake = Math.min(18, vw.shake + num(e[2]) * 0.6); vw.hurt = 1; } }
  else if (k === 'a') { const vw = views[0]; if (vw) vw.ann = { t1: text(e[2], 24), t2: text(e[3], 60), col: /^#[0-9a-fA-F]{3,8}$/.test(e[4]) ? e[4] : '#ffffff', t0: G.t }; }
  else if (k === 'k') { const vw = views[0]; if (vw) { vw.hitT = G.t; S.sfx.hitmark(); } }
  else if (k === 'b') G.banner = { t1: text(e[1], 30), t2: text(e[2], 80), col: /^#[0-9a-fA-F]{3,8}$/.test(e[3]) ? e[3] : null, until: G.t + clamp(num(e[4]), 1, 8) };
}
const SNDS = new Set(['chest', 'power', 'shoot', 'spray', 'scatter', 'lance', 'lob', 'orb', 'explode', 'pop', 'hit', 'dash', 'engulf', 'pickup', 'gun', 'click', 'dry', 'whoosh', 'land', 'beep', 'warn', 'horizon',
  'streak', 'bounce', 'meteor', 'tick', 'bomb', 'crown', 'goal', 'infect']);
function clientStep(dt) {
  G.t += dt;
  const target = G.snapT + (performance.now() - G.snapAt) / 1000;
  if (G.snapN >= 0) G.t += (Math.min(target, G.snapT + 0.4) - G.t) * Math.min(1, dt * 3);
  if (G.comet) { const c = G.comet; c.t += dt; c.a += c.w * dt; c.x = Math.cos(c.a) * c.r; c.z = Math.sin(c.a) * c.r; }
  if (G.zone) G.zone.timer = Math.max(0, G.zone.timer - dt);
  if (G.bomb && G.bomb.holder) G.bomb.left = Math.max(0, G.bomb.left - dt);
  if (G.ball && G.t >= G.ball.freeze) { const Bl = G.ball; Bl.x += Bl.vx * dt; Bl.z += Bl.vz * dt; if (Bl.tx != null) { Bl.tx += Bl.vx * dt; Bl.tz += Bl.vz * dt; Bl.x += (Bl.tx - Bl.x) * Math.min(1, dt * 8); Bl.z += (Bl.tz - Bl.z) * Math.min(1, dt * 8); } Bl.spin += Math.hypot(Bl.vx, Bl.vz) * dt / Bl.r; }
  if (G.hill && G.hill.owner && G.M.pts) G.hill.owner.pts = (G.hill.owner.pts || 0) + dt * (G.hill.contested ? 0.5 : 1);
  const k = 1 - Math.exp(-14 * dt);
  for (const p of G.players) {
    if (p.tx == null || p.state === 'dead') continue;
    p.tx += p.vx * dt; p.tz += p.vz * dt;
    p.x += (p.tx - p.x) * k; p.z += (p.tz - p.z) * k;
    p.flash = Math.max(0, (p.flash || 0) - dt); p.squash = Math.max(0, (p.squash || 0) - dt * 2.5);
    if (p.state === 'glide') p.glide = Math.max(0, p.glide - dt);
  }
  for (const b of G.bullets) { b.x += b.vx * dt; b.z += b.vz * dt; }
  for (const o of G.orbs) { o.x += o.vx * dt; o.z += o.vz * dt; o.life -= dt; }
  for (const pt of G.parts) { pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt; pt.vy -= 300 * dt; pt.vx *= 0.97; pt.vz *= 0.97; }
  G.parts = G.parts.filter(pt => pt.life > 0);
  for (const f of G.floats) f.t += dt;
  G.floats = G.floats.filter(f => f.t < 0.9);
  // read this device's controls and send them to the host
  const vw = views[0]; if (!vw) return;
  const p = vw.p, inp = humanInput(p, vw, dt);
  if (p.state === 'ground' && inp.aim != null) { p.aim = inp.aim; if (inp.aimDist != null) p.aimDist = inp.aimDist; G.localAim = inp.aim; } else G.localAim = null;
  if (inp.fireP) G.cn.fn++; if (inp.dashP) G.cn.dn++; if (inp.swapP) G.cn.wn++;
  if (inp.prevP) G.cn.pn++; if (inp.nextP) G.cn.nn++; if (inp.slot != null) { G.cn.sn++; G.cn.s = inp.slot; }
  const gunKey = inp.prevP || inp.nextP || inp.slot != null;
  G.inAcc += dt;
  if (G.inAcc >= 1 / 30 || inp.fireP || inp.dashP || inp.swapP || gunKey) {
    G.inAcc = 0;
    S.net.send({ t: 'i', q: G.cn.q++, mx: r2(inp.mx), mz: r2(inp.mz), a: inp.aim != null ? Math.round(inp.aim * 1000) / 1000 : null, ad: inp.aimDist != null ? r0(inp.aimDist) : null,
      f: inp.fire ? 1 : 0, d: inp.dash ? 1 : 0, w: inp.swap ? 1 : 0, fn: G.cn.fn, dn: G.cn.dn, wn: G.cn.wn, pn: G.cn.pn, nn: G.cn.nn, sn: G.cn.sn, s: G.cn.s, x: r0(vw.cx), z: r0(vw.cz), D: r0(vw.D) }, false);
  }
  // out of the match with nobody left to cheer on: show how it went
  if (!G.shown && (!G.M.respawn || (G.M.lives && p.lives <= 0)) && p.state === 'dead' && G.t - (p.deadSeen || (p.deadSeen = G.t)) > 2.2 && !G.players.some(q => q !== p && q.team === p.team && !G.M.ffa && alive(q))) showResults();
  if (p.state !== 'dead') p.deadSeen = 0;
}

// ----------------------------------------------------------------------
//  app
// ----------------------------------------------------------------------
S.apps.royale = {
  enter(cfg) {
    if (!touch) {
      touch = new S.TouchPad($('ui'));
      $('ui').addEventListener('click', () => { if (S.current === 'royale' && wantLock() && !document.pointerLockElement) { try { const r = $('ui').requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) {} } });
    }
    start(cfg); S.resize();
  },
  exit() {
    if (G && G.net === 'host' && S.net) S.net.broadcast({ t: 'back' });
    if (S.net) S.net.game = null;
    S.keepAlive(false);
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
    if (touch) touch.setZones([]); for (const v of views) if (v.cam.parent) v.cam.parent.remove(v.cam); disposeScene(); G = null; views = [];
  },
  onResize() { if (G) layout(); },
  // runs while the tab is hidden: only an online host needs to keep going
  bgFrame(dt) {
    if (!G || G.net !== 'host') return;
    for (let left = dt; left > 0.0001; left -= 0.05) step(Math.min(0.05, left));
    if (G) hostNet(dt);
  },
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
    if (G.net === 'client') clientStep(dt);
    else if (G.net === 'host') { const real = Math.max(dt, S.rawDt || dt); for (let left = real; left > 0.0001 && G; left -= 0.05) step(Math.min(0.05, left)); } // slow frames must not slow the match for everyone
    else if (!G.paused) step(dt);
    if (G && G.net === 'host') hostNet(Math.max(dt, S.rawDt || dt));
    if (G) render(dt);
  },
};
window.__royale = { get G() { return G; }, get views() { return views; }, step: dt => step(dt), MODE, bigMode, nova: () => supernova(), pick: () => pickMythic(), shoot: (p, inp, dt) => shoot(p, inp, dt), supply: () => supplyDrop(), give: (p, id) => givePower(p, id), hurt: (v, a, by, how) => hurt(v, a, by, how), CHESTS, MODS, meteor: (x, z) => addMeteor(x, z), bombBoom: () => G.bomb && G.bomb.holder && bombBoom(G.bomb.holder) };
})();
