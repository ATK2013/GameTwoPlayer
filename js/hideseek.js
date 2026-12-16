// SHED Hide & Seek: first person in a maze under a black hole sky.
// One seeker carries the only gun. Hiders sprint, hide and drop decoys until the timer ends.
(() => {
'use strict';
const S = window.SHED;
const { rand, clamp, lerp, angDiff } = S;
const TAU = Math.PI * 2;
const B = 100, WALL_H = 150;
const BLIND = 12, ROUND = 150;
const HIDER_R = 24, SEEKER_R = 29, COLL_R = 21;
const SKILL = [{ err: 0.09, react: 0.9, see: 700 }, { err: 0.05, react: 0.6, see: 780 }, { err: 0.018, react: 0.25, see: 1100 }];
const $ = id => document.getElementById(id);

let H = null, R = null, touch = null, views = [];

// ----------------------------------------------------------------------
//  maze
// ----------------------------------------------------------------------
function makeMaze(N, seed) {
  const r = S.rng(seed), GS = 2 * N + 1;
  const wall = Array.from({ length: GS }, () => new Array(GS).fill(true));
  const seen = Array.from({ length: N }, () => new Array(N).fill(false));
  const stack = [[r.int(0, N - 1), r.int(0, N - 1)]]; seen[stack[0][0]][stack[0][1]] = true; wall[stack[0][0] * 2 + 1][stack[0][1] * 2 + 1] = false;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const opts = dirs.filter(([dx, dy]) => { const nx = cx + dx, ny = cy + dy; return nx >= 0 && ny >= 0 && nx < N && ny < N && !seen[nx][ny]; });
    if (!opts.length) { stack.pop(); continue; }
    const [dx, dy] = r.pick(opts), nx = cx + dx, ny = cy + dy;
    seen[nx][ny] = true; wall[cx * 2 + 1 + dx][cy * 2 + 1 + dy] = false; wall[nx * 2 + 1][ny * 2 + 1] = false;
    stack.push([nx, ny]);
  }
  // braid: knock out some walls so there are loops to run around
  for (let i = 1; i < GS - 1; i++) for (let j = 1; j < GS - 1; j++) {
    if (!wall[i][j] || (i % 2 === 1 && j % 2 === 1) || (i % 2 === 0 && j % 2 === 0)) continue;
    if (r.next() < 0.13) wall[i][j] = false;
  }
  // open centre room
  const c = N, rr = N > 9 ? 3 : 2;
  for (let i = c - rr; i <= c + rr; i++) for (let j = c - rr; j <= c + rr; j++) wall[i][j] = false;
  for (let i = c - rr + 1; i <= c + rr - 1; i += 2) { /* keep pillars out for an open room */ }
  // dead ends (good hiding spots)
  const dead = [];
  for (let i = 1; i < GS - 1; i++) for (let j = 1; j < GS - 1; j++) {
    if (wall[i][j]) continue;
    const open = dirs.filter(([dx, dy]) => !wall[i + dx][j + dy]).length;
    if (open === 1 && Math.hypot(i - c, j - c) > rr + 2) dead.push([i, j]);
  }
  return { GS, wall, dead, c, rr };
}
const toW = i => (i + 0.5 - H.mz.GS / 2) * B;
const toC = x => Math.floor(x / B + H.mz.GS / 2);
const isWall = (i, j) => i < 0 || j < 0 || i >= H.mz.GS || j >= H.mz.GS || H.mz.wall[i][j];
const wallAt = (x, z) => isWall(toC(x), toC(z));
function collide(e, r) {
  const ci = toC(e.x), cj = toC(e.z);
  for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
    if (!isWall(i, j)) continue;
    const x0 = toW(i) - B / 2, x1 = x0 + B, z0 = toW(j) - B / 2, z1 = z0 + B;
    const px = clamp(e.x, x0, x1), pz = clamp(e.z, z0, z1);
    const dx = e.x - px, dz = e.z - pz, d = Math.hypot(dx, dz);
    if (d < r) { if (d > 0.001) { e.x = px + dx / d * r; e.z = pz + dz / d * r; } else { e.x += r; } }
  }
}
function los(x0, z0, x1, z1) {
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 20);
  for (let k = 1; k < n; k++) { const t = k / n; if (wallAt(lerp(x0, x1, t), lerp(z0, z1, t))) return false; }
  return true;
}
function rayWall(x, z, ang, max = 3000) {
  const c = Math.cos(ang), s = Math.sin(ang);
  for (let d = 0; d < max; d += 6) if (wallAt(x + c * d, z + s * d)) return d;
  return max;
}
function bfs(fromI, fromJ, goal) {
  const GS = H.mz.GS, prev = new Int32Array(GS * GS).fill(-1), q = [fromI * GS + fromJ]; prev[q[0]] = q[0];
  let found = -1, head = 0;
  while (head < q.length) {
    const k = q[head++], i = Math.floor(k / GS), j = k % GS;
    if (goal(i, j)) { found = k; break; }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + dx, nj = j + dy; if (isWall(ni, nj)) continue; const nk = ni * GS + nj; if (prev[nk] >= 0) continue; prev[nk] = k; q.push(nk); }
  }
  if (found < 0) return null;
  const path = []; let k = found;
  while (prev[k] !== k) { path.push([Math.floor(k / GS), k % GS]); k = prev[k]; }
  return path.reverse();
}
function distField(i0, j0) {
  const GS = H.mz.GS, dist = new Int32Array(GS * GS).fill(-1), q = [i0 * GS + j0]; dist[q[0]] = 0; let head = 0;
  while (head < q.length) { const k = q[head++], i = Math.floor(k / GS), j = k % GS; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + dx, nj = j + dy; if (isWall(ni, nj)) continue; const nk = ni * GS + nj; if (dist[nk] >= 0) continue; dist[nk] = dist[k] + 1; q.push(nk); } }
  return dist;
}

// ----------------------------------------------------------------------
//  setup
// ----------------------------------------------------------------------
function start(cfg) {
  if (R) disposeScene();
  const total = clamp(cfg.players || 6, Math.max(3, cfg.humans.length + 1), 8);
  const N = total <= 5 ? 8 : 10;
  H = { cfg, t: 0, over: false, shown: false, paused: false, skill: SKILL[clamp(cfg.skill == null ? 1 : cfg.skill, 0, 2)], players: [], decoys: [], parts: [], bolts: [], feed: [], pulse: null, beatT: 0 };
  H.mz = makeMaze(N, (Math.random() * 1e9) | 0);
  const names = (cfg.otherNames || S.botNames(10)).slice();
  cfg.humans.forEach(h => H.players.push({ name: h.name, skin: h.skin, human: h.idx }));
  while (H.players.length < total) H.players.push({ name: names.shift() || 'Blob', skin: S.randomSkin(), human: -1 });
  // seeker
  let si;
  if (cfg.seeker === 'p1') si = H.players.findIndex(p => p.human === 0);
  else if (cfg.seeker === 'p2') si = H.players.findIndex(p => p.human === 1);
  else if (cfg.seeker === 'bot') si = H.players.findIndex(p => p.human < 0);
  if (si == null || si < 0) si = Math.floor(Math.random() * H.players.length);
  const c = H.mz.c;
  H.players.forEach((p, i) => {
    const a = i / H.players.length * TAU;
    Object.assign(p, { id: i, seeker: i === si, x: toW(c) + (i === si ? 0 : Math.cos(a) * B * 1.2), z: toW(c) + (i === si ? 0 : Math.sin(a) * B * 1.2), yaw: a + Math.PI, pitch: 0,
      vx: 0, vz: 0, stamina: 1, caught: false, caughtT: 0, cd: 0, ability: 3, decoys: 0, shots: 0, catches: 0, path: null, bot: null, r: i === si ? SEEKER_R : HIDER_R, bob: 0, sprinting: false });
  });
  H.seeker = H.players[si];
  buildScene();
  layout();
  S.resetEdges(); H.prevTouch = [new Set(), new Set()];
  const sk = H.seeker;
  feed(sk.human >= 0 ? `${sk.name} is the seeker. Everyone else, run!` : `${sk.name} is seeking. Run and hide!`, S.COL.danger);
}

// ----------------------------------------------------------------------
//  scene
// ----------------------------------------------------------------------
function canvasTex(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); return t; }
function buildScene() {
  const T = THREE, tx = S.tex(), GS = H.mz.GS;
  const scene = new T.Scene(); scene.background = new T.Color(0x07050d); scene.fog = new T.Fog(0x0a0714, 160, 1500);
  R = { scene };
  scene.add(new T.HemisphereLight(0x8f7cff, 0x120c22, 0.55));
  const moon = new T.DirectionalLight(0xd9ceff, 0.35); moon.position.set(-400, 1000, -600); scene.add(moon);
  const sky = new T.Mesh(new T.SphereGeometry(9000, 40, 20), new T.MeshBasicMaterial({ map: tx.stars, side: T.BackSide, fog: false, depthWrite: false })); scene.add(sky);
  R.hole = S.makeBlackHole({ jets: true, tiltX: 0.5, tiltZ: 0.35 }); R.hole.group.position.set(600, 2600, -4200); scene.add(R.hole.group);
  // walls
  const wallMap = canvasTex(256, 384, (g, w, h) => {
    g.fillStyle = '#251d3d'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#33295a'; g.lineWidth = 4; for (let y = 0; y < h; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let y = 0; y < h; y += 64) for (let x = (y / 64) % 2 ? 0 : 64; x < w; x += 128) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 64); g.stroke(); }
    g.fillStyle = '#1a1430'; g.fillRect(0, h - 40, w, 40);
  });
  const wallEm = canvasTex(256, 384, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.fillRect(0, h - 46, w, 5); g.fillStyle = '#555'; g.fillRect(0, 6, w, 2); });
  const wm = new T.MeshStandardMaterial({ map: wallMap, emissiveMap: wallEm, emissive: S.COL.nox, emissiveIntensity: 0.85, roughness: 0.85 });
  const walls = [];
  for (let i = 0; i < GS; i++) for (let j = 0; j < GS; j++) if (H.mz.wall[i][j]) walls.push([i, j]);
  const im = new T.InstancedMesh(new T.BoxGeometry(B, WALL_H, B), wm, walls.length);
  const dm = new T.Object3D();
  walls.forEach(([i, j], k) => { dm.position.set(toW(i), WALL_H / 2, toW(j)); dm.updateMatrix(); im.setMatrixAt(k, dm.matrix); });
  scene.add(im);
  // caps along the top edge so walls read against the sky
  const capM = new T.MeshStandardMaterial({ color: 0x2e2552, roughness: 0.8, emissive: 0x1a1236 });
  const cap = new T.InstancedMesh(new T.BoxGeometry(B + 1, 3, B + 1), capM, walls.length);
  walls.forEach(([i, j], k) => { dm.position.set(toW(i), WALL_H + 1.5, toW(j)); dm.updateMatrix(); cap.setMatrixAt(k, dm.matrix); });
  scene.add(cap);
  // floor
  const floorMap = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#17122a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2b2348'; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4); g.fillStyle = '#211a39'; g.fillRect(10, 10, w - 20, h - 20); });
  floorMap.wrapS = floorMap.wrapT = T.RepeatWrapping; floorMap.repeat.set(GS, GS);
  const floor = new T.Mesh(new T.PlaneGeometry(GS * B, GS * B), new T.MeshStandardMaterial({ map: floorMap, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  // centre room marking
  const ring = new T.Mesh(new T.RingGeometry(H.mz.rr * B * 0.9, H.mz.rr * B * 0.9 + 6, 64), new T.MeshBasicMaterial({ color: S.COL.danger, transparent: true, opacity: 0.5 }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(toW(H.mz.c), 1, toW(H.mz.c)); scene.add(ring);
  // players
  for (const p of H.players) {
    p.blob = S.makeBlob(S.skin(p.skin), { low: true });
    scene.add(p.blob.root);
    if (p.seeker) {
      const gun = S.gunMesh('lance', 3); gun.position.set(0.4, -0.1, 0.8); gun.scale.setScalar(0.85); p.blob.hold.add(gun);
      const spot = new T.SpotLight(0xffe7c2, 2.2, 1100, 0.42, 0.55, 1.1); spot.position.set(0, 0, 0); p.blob.root.add(spot); p.blob.root.add(spot.target);
      p.spot = spot;
      const halo = new T.Sprite(new T.SpriteMaterial({ map: tx.glow, color: S.COL.danger, blending: T.AdditiveBlending, depthWrite: false, transparent: true })); halo.scale.setScalar(120); p.blob.root.add(halo); halo.position.y = 30;
    }
  }
  R.glow = S.makeGlow(3000); scene.add(R.glow.points);
  R.decoyBlobs = [];
}
function disposeScene() {
  if (!R) return;
  R.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  for (const v of views) if (v.vm) v.cam.remove(v.vm);
  R = null;
}

// ----------------------------------------------------------------------
//  views
// ----------------------------------------------------------------------
function buttonsFor(vw, p) {
  const u = clamp(Math.min(vw.w, vw.h) * 0.1, 30, 58), ins = vw.li;
  const b = [{ id: 'pause', fx: 0.5, fy: (ins.t + 24) / vw.h, r: 18, label: 'II' }];
  if (p.seeker) b.push({ id: 'fire', fx: 0.84, fy: 0.72, r: u * 1.15, label: 'SHOOT' }, { id: 'dash', fx: 0.64, fy: 0.86, r: u * 0.75, label: 'RUN' }, { id: 'swap', fx: 0.9, fy: 0.44, r: u * 0.72, label: 'PULSE' });
  else b.push({ id: 'dash', fx: 0.84, fy: 0.74, r: u * 1.05, label: 'RUN' }, { id: 'swap', fx: 0.88, fy: 0.46, r: u * 0.75, label: 'DECOY' });
  return b;
}
function localInsets(vw) {
  const ins = S.insets(), v = S.view;
  if (vw.rot) return { t: 0, b: ins.t, l: ins.r, r: ins.l };
  return { t: vw.y < 1 ? ins.t : 0, b: vw.y + vw.h >= v.h - 1 ? ins.b : 0, l: vw.x < 1 ? ins.l : 0, r: vw.x + vw.w >= v.w - 1 ? ins.r : 0 };
}
function layout() {
  if (!H) return;
  const v = S.view;
  const hs = H.players.filter(p => p.human >= 0).sort((a, b) => a.human - b.human);
  const old = views; views = [];
  if (hs.length === 1) views.push({ x: 0, y: 0, w: v.w, h: v.h, rot: false });
  else if (S.touchOn && v.h > v.w) { views.push({ x: 0, y: v.h / 2, w: v.w, h: v.h / 2, rot: false }); views.push({ x: 0, y: 0, w: v.w, h: v.h / 2, rot: true }); }
  else { views.push({ x: 0, y: 0, w: v.w / 2, h: v.h, rot: false }); views.push({ x: v.w / 2, y: 0, w: v.w / 2, h: v.h, rot: false }); }
  views.forEach((vw, i) => {
    const o = old[i];
    vw.p = hs[i]; vw.i = hs[i].human;
    vw.cam = o && o.cam ? o.cam : new THREE.PerspectiveCamera(75, 1, 2, 20000);
    vw.cam.rotation.order = 'YXZ';
    if (!vw.cam.parent && R) R.scene.add(vw.cam);
    if (o && o.vm) { vw.cam.remove(o.vm); }
    vw.vm = null;
    if (vw.p.seeker) { const gun = S.gunMesh('lance', 3); gun.scale.setScalar(26); gun.position.set(14, -15, -30); gun.rotation.y = Math.PI / 2 + 0.08; vw.cam.add(gun); vw.vm = gun; }
    vw.kick = 0; vw.li = localInsets(vw);
    if (R && vw.cam.parent !== R.scene) R.scene.add(vw.cam);
  });
  H.touchState = S.touchOn;
  if (touch) touch.setZones(S.touchOn ? views.map(vw => ({ x: vw.x, y: vw.y, w: vw.w, h: vw.h, player: vw.i, rot: vw.rot, look: true, buttons: buttonsFor(vw, vw.p) })) : []);
}

// ----------------------------------------------------------------------
//  input
// ----------------------------------------------------------------------
function humanInput(p, vw, dt) {
  const i = p.human, kp = S.readKP(i);
  const tp = touch && S.touchOn ? touch.read(i) : null;
  const locked = i === 0 && S.mouse.locked && views.length === 1;
  const tb = tp ? tp.btn : new Set();
  const prev = H.prevTouch[i] || new Set();
  if (tb.has('pause') && !prev.has('pause')) pause(true);
  H.prevTouch[i] = new Set(tb);
  let fwd = -kp.my, str = 0, turn = 0;
  const pd = S.pads[i];
  if (pd) {
    const dz = a => Math.abs(a || 0) > 0.2 ? a : 0, ax0 = dz(pd.axes[0]);
    str = ax0; turn = dz(pd.axes[2]) * 1.1 + (kp.mx - ax0);
    p.pitch = clamp(p.pitch - dz(pd.axes[3]) * dt * 1.6, -0.55, 0.45);
  } else if (locked) str = kp.mx;
  else turn = kp.mx;
  if (tp && tp.stick) { fwd += -tp.stick.y; str += tp.stick.x; }
  if (tp) { p.yaw += tp.lookDX * 0.0065; p.pitch = clamp(p.pitch - tp.lookDY * 0.005, -0.55, 0.45); }
  if (locked) { p.yaw += S.mouse.lockDX * 0.0024; p.pitch = clamp(p.pitch - S.mouse.lockDY * 0.0024, -0.55, 0.45); }
  if (i === 0) { S.mouse.lockDX = 0; S.mouse.lockDY = 0; }
  p.yaw += turn * 2.6 * dt;
  const inp = { fwd: clamp(fwd, -1, 1), str: clamp(str, -1, 1), fire: kp.fire || tb.has('fire') || (locked && S.mouse.l), dash: kp.dash || tb.has('dash') || (locked && S.mouse.r), swap: kp.swap || tb.has('swap'), alt: kp.alt };
  S.edges(i, inp);
  return inp;
}

// ----------------------------------------------------------------------
//  bots
// ----------------------------------------------------------------------
function visibleTo(a, b, range, fov) {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
  if (d > range) return false;
  if (fov && Math.abs(angDiff(Math.atan2(dz, dx), a.yaw)) > fov && d > 120) return false;
  return los(a.x, a.z, b.x, b.z);
}
function followPath(p, inp) {
  if (!p.path || !p.path.length) return false;
  const [i, j] = p.path[0], tx = toW(i), tz = toW(j);
  const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
  if (d < 26) { p.path.shift(); return followPath(p, inp); }
  const want = Math.atan2(dz, dx);
  const da = angDiff(want, p.yaw); p.yaw += clamp(da, -6 * inp.dt, 6 * inp.dt);
  inp.fwd = Math.abs(da) < 1.2 ? 1 : 0.2;
  return true;
}
function goTo(p, i, j) { p.path = bfs(toC(p.x), toC(p.z), (a, b) => a === i && b === j); }
function botInput(p, dt) {
  const b = p.bot || (p.bot = { think: rand(0, 0.3), mode: 'hide', last: null, lastT: -99, seenT: -99, target: null, err: 0, spot: null, prev: {} });
  const inp = { fwd: 0, str: 0, fire: false, dash: false, swap: false, dt };
  const sk = H.skill;
  if (p.seeker) {
    if (H.t < BLIND) return inp;
    b.think -= dt;
    if (b.think <= 0) {
      b.think = 0.2;
      let best = null, bd = 1e9;
      const cands = H.players.filter(q => !q.seeker && !q.caught).concat(H.decoys);
      for (const q of cands) { if (!visibleTo(p, q, sk.see, 1.0)) continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; best = q; } }
      if (H.pulse && H.pulse.by === p && H.t < H.pulse.until) for (const q of H.pulse.hits) if (!q.caught) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (!best && d < bd + 400) { b.last = { x: q.x, z: q.z }; b.lastT = H.t; } }
      if (best) { if (b.target !== best) b.seenT = H.t; b.target = best; b.last = { x: best.x, z: best.z }; b.lastT = H.t; b.err = (Math.random() - 0.5) * 2 * sk.err; }
      else b.target = null;
      if (!best) {
        if (b.last && H.t - b.lastT < 7) { if (!p.path || !p.path.length) goTo(p, toC(b.last.x), toC(b.last.z)); if (!p.path || !p.path.length) b.last = null; }
        else if (!p.path || !p.path.length) { const d = H.mz.dead[Math.floor(Math.random() * H.mz.dead.length)] || [H.mz.c, H.mz.c]; goTo(p, d[0], d[1]); }
        if (p.ability <= 0 && Math.random() < 0.15) inp.swap = true;
      }
    }
    const t = b.target && !b.target.caught && (b.target.life == null || b.target.life > 0) ? b.target : null;
    if (t) {
      const want = Math.atan2(t.z - p.z, t.x - p.x) + b.err, da = angDiff(want, p.yaw);
      p.yaw += clamp(da, -3.4 * dt, 3.4 * dt);
      const d = Math.hypot(t.x - p.x, t.z - p.z);
      inp.fwd = d > 160 ? 1 : 0.2; inp.dash = d > 260 && p.stamina > 0.3;
      if (Math.abs(da) < 0.07 && H.t - b.seenT > sk.react && p.cd <= 0) inp.fire = true;
      p.path = null;
    } else { followPath(p, inp); inp.dash = p.stamina > 0.6 && Math.random() < 0.02 ? true : (b.prev.dash && p.stamina > 0.2); }
  } else {
    b.think -= dt;
    const sp = H.seeker;
    if (b.think <= 0) {
      b.think = rand(0.2, 0.35);
      const sees = H.t > BLIND - 2 && visibleTo(p, sp, 650, 0) ;
      if (sees) {
        b.scaredT = H.t;
        if (b.mode !== 'flee' || !p.path || p.path.length < 2) {
          b.mode = 'flee';
          const df = distField(toC(sp.x), toC(sp.z)), GS = H.mz.GS;
          let bestK = -1, bv = -1e9;
          const mine = distField(toC(p.x), toC(p.z));
          for (let k = 0; k < df.length; k++) { if (df[k] < 0 || mine[k] < 0 || mine[k] > 16) continue; const v = df[k] * 1.4 - mine[k] * 0.6 + Math.random() * 3; if (v > bv) { bv = v; bestK = k; } }
          if (bestK >= 0) goTo(p, Math.floor(bestK / GS), bestK % GS);
        }
        if (p.ability <= 0 && Math.random() < 0.35) inp.swap = true;
      } else if (b.mode === 'flee' && H.t - (b.scaredT || 0) > 4) { b.mode = 'hide'; b.spot = null; }
      if (b.mode === 'hide' && !b.spot) {
        const taken = H.players.filter(q => q !== p && q.bot && q.bot.spot).map(q => q.bot.spot.join());
        const opts = H.mz.dead.filter(d => !taken.includes(d.join()));
        b.spot = opts.length ? opts[Math.floor(Math.random() * opts.length)] : [H.mz.c + 1, H.mz.c + 1];
        goTo(p, b.spot[0], b.spot[1]);
      }
    }
    const moving = followPath(p, inp);
    inp.dash = b.mode === 'flee' ? p.stamina > 0.05 : (H.t < BLIND && p.stamina > 0.4);
    if (!moving && b.mode === 'hide') { p.yaw += dt * 0.4 * Math.sin(H.t * 0.5 + p.id); }
  }
  inp.fireP = inp.fire && !b.prev.fire; inp.dashP = inp.dash && !b.prev.dash; inp.swapP = inp.swap && !b.prev.swap;
  b.prev = { fire: inp.fire, dash: inp.dash, swap: inp.swap };
  return inp;
}

// ----------------------------------------------------------------------
//  simulation
// ----------------------------------------------------------------------
function feed(text, col) { H.feed.push({ text, col: col || S.COL.text, t: H.t }); if (H.feed.length > 5) H.feed.shift(); }
function puff(x, y, z, col, n, sp = 200, life = 0.6, size = 12) { const c = S.color(col); for (let i = 0; i < n && H.parts.length < 800; i++) { const a = rand(0, TAU), u = rand(-0.4, 1), s = rand(0.3, 1) * sp; H.parts.push({ x, y, z, vx: Math.cos(a) * s, vy: u * s, vz: Math.sin(a) * s, life, max: life, c, s: size * rand(0.6, 1.3) }); } }
function catchHider(q, by) {
  q.caught = true; q.caughtT = H.t; by.catches++;
  puff(q.x, 30, q.z, S.skin(q.skin).base, 40, 380, 0.9, 18);
  S.sfx.pop(q.human >= 0 || by.human >= 0 ? 1 : gainAt(q.x, q.z));
  feed(`${by.name} caught ${q.name}`, q.human >= 0 ? S.COL.danger : S.COL.text);
  if (H.players.every(p => p.seeker || p.caught)) finish('seeker');
}
function gainAt(x, z) { let g = 0; for (const v of views) g = Math.max(g, clamp(1 - Math.hypot(v.p.x - x, v.p.z - z) / 1200, 0, 1)); return g; }
function fire(p) {
  p.cd = 0.85; p.shots++;
  const ex = p.x + Math.cos(p.yaw) * 20, ez = p.z + Math.sin(p.yaw) * 20;
  const wd = rayWall(ex, ez, p.yaw);
  let hit = null, hd = wd;
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  for (const q of H.players.concat(H.decoys)) {
    if (q === p || q.seeker || q.caught || (q.life != null && q.life <= 0)) continue;
    const dx = q.x - ex, dz = q.z - ez, along = dx * c + dz * s; if (along < 0 || along > hd) continue;
    const perp = Math.abs(-dx * s + dz * c); if (perp < (q.r || HIDER_R) + 4) { hit = q; hd = along; }
  }
  H.bolts.push({ x0: ex, z0: ez, x1: ex + c * hd, z1: ez + s * hd, t: 0 });
  S.sfx.lance(p.human >= 0 ? 1 : gainAt(p.x, p.z));
  const vw = views.find(v => v.p === p); if (vw) vw.kick = 1;
  if (hit) {
    if (hit.life != null) { hit.life = 0; puff(hit.x, 26, hit.z, '#ffffff', 26, 300, 0.6, 14); feed(`${p.name} shot a decoy`, S.COL.muted); S.sfx.decoy(); }
    else catchHider(hit, p);
  } else puff(ex + c * hd, 60, ez + s * hd, '#bfe4ff', 10, 160, 0.4, 10);
}
function updatePlayer(p, inp, dt) {
  if (p.caught) return;
  const blind = p.seeker && H.t < BLIND;
  p.cd -= dt; p.ability = Math.max(0, p.ability - dt);
  const want = !blind && inp.dash && p.stamina > 0.02 && (Math.abs(inp.fwd) + Math.abs(inp.str) > 0.1);
  p.sprinting = want;
  p.stamina = clamp(p.stamina + (want ? -0.32 : 0.14) * dt, 0, 1);
  const base = p.seeker ? 235 : 215, run = p.seeker ? 305 : 325;
  const sp = blind ? 0 : (want ? run : base);
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  let mx = c * inp.fwd - s * inp.str, mz = s * inp.fwd + c * inp.str; const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
  const k = 1 - Math.exp(-10 * dt);
  p.vx += (mx * sp - p.vx) * k; p.vz += (mz * sp - p.vz) * k;
  p.x += p.vx * dt; p.z += p.vz * dt;
  collide(p, COLL_R);
  p.bob += Math.hypot(p.vx, p.vz) * dt * 0.035;
  if (!blind) {
    if (p.seeker && inp.fire && p.cd <= 0) fire(p);
    if (inp.swapP && p.ability <= 0) {
      if (p.seeker) {
        p.ability = 20; H.pulse = { by: p, x: p.x, z: p.z, t: H.t, until: H.t + 2.6, hits: H.players.filter(q => !q.seeker && !q.caught && Math.hypot(q.x - p.x, q.z - p.z) < 950) };
        S.sfx.pulse(); feed(`${p.name} sent out a pulse`, S.COL.danger);
      } else {
        p.ability = 18; p.decoys++;
        const path = bfs(toC(p.x), toC(p.z), (i, j) => Math.hypot(i - toC(p.x), j - toC(p.z)) > 7 && Math.random() < 0.08);
        const d = { x: p.x, z: p.z, yaw: p.yaw, r: HIDER_R, life: 9, path, skin: p.skin, owner: p, bob: 0 };
        d.blob = S.makeBlob(S.skin(p.skin), { low: true }); R.scene.add(d.blob.root);
        H.decoys.push(d);
        if (p.human >= 0) S.sfx.decoy();
      }
    } else if (inp.swapP && p.human >= 0) S.sfx.dry();
  }
}
function updateDecoys(dt) {
  H.decoys = H.decoys.filter(d => {
    d.life -= dt;
    if (d.life <= 0) { R.scene.remove(d.blob.root); d.blob.dispose(); puff(d.x, 24, d.z, S.skin(d.skin).base, 16, 200, 0.5, 12); return false; }
    const inp = { fwd: 0, str: 0, dt };
    if (d.path && d.path.length) { const p = d; followPath(p, inp); }
    const sp = 300 * inp.fwd; d.vx = Math.cos(d.yaw) * sp; d.vz = Math.sin(d.yaw) * sp; d.x += d.vx * dt; d.z += d.vz * dt; collide(d, COLL_R); d.bob += sp * dt * 0.035;
    return true;
  });
}
function step(dt) {
  H.t += dt;
  for (const p of H.players) {
    const vw = p.human >= 0 ? views.find(v => v.p === p) : null;
    const inp = vw ? humanInput(p, vw, dt) : botInput(p, dt);
    updatePlayer(p, inp, dt);
  }
  // hiders bump into each other softly
  const ps = H.players.filter(p => !p.caught);
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    const a = ps[i], b = ps[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, m = COLL_R * 2;
    if (d < m) { const k = (m - d) / 2, ka = a.seeker ? 0 : b.seeker ? 2 : 1, kb = b.seeker ? 0 : a.seeker ? 2 : 1; a.x -= dx / d * k * ka; a.z -= dz / d * k * ka; b.x += dx / d * k * kb; b.z += dz / d * k * kb; collide(a, COLL_R); collide(b, COLL_R); }
  }
  updateDecoys(dt);
  for (const pt of H.parts) { pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt; pt.vy -= 300 * dt; }
  H.parts = H.parts.filter(pt => pt.life > 0);
  for (const b of H.bolts) b.t += dt;
  H.bolts = H.bolts.filter(b => b.t < 0.35);
  if (H.t >= BLIND && !H.released) { H.released = true; S.sfx.warn(); feed('The seeker is loose', S.COL.danger); }
  // heartbeat for human hiders
  H.beatT -= dt;
  const humHiders = views.filter(v => !v.p.seeker && !v.p.caught);
  if (humHiders.length && H.t > BLIND) {
    const d = Math.min(...humHiders.map(v => Math.hypot(v.p.x - H.seeker.x, v.p.z - H.seeker.z)));
    const k = clamp(1 - d / 700, 0, 1);
    if (k > 0 && H.beatT <= 0) { S.sfx.heartbeat(0.4 + k * 0.6); H.beatT = lerp(1.1, 0.42, k); }
    for (const v of humHiders) v.fear = clamp(1 - Math.hypot(v.p.x - H.seeker.x, v.p.z - H.seeker.z) / 700, 0, 1);
  }
  if (!H.over && H.t >= BLIND + ROUND) finish('hiders');
  if (H.over && !H.shown && H.t >= H.endAt) showResults();
}
function finish(who) { if (H.over) return; H.over = true; H.winner = who; H.endAt = H.t + 1.5; if (who === 'hiders') feed('Time! The hiders survive', S.COL.ally); }
function showResults() {
  H.shown = true;
  const hs = H.players.filter(p => p.human >= 0).sort((a, b) => a.human - b.human);
  const left = H.players.filter(p => !p.seeker && !p.caught).length, total = H.players.length - 1;
  const meWin = hs.some(h => (H.winner === 'seeker') === h.seeker);
  const title = H.winner === 'seeker' ? `${H.seeker.name} found everyone` : `${left} of ${total} stayed hidden`;
  const rows = [];
  if (hs.length > 1) rows.push(['', hs.map(h => h.name).join(' · ')]);
  const both = f => hs.map(f).join(' · ');
  rows.push(['Role', both(h => h.seeker ? 'Seeker' : 'Hider')]);
  rows.push(['Result', both(h => h.seeker ? `Caught ${h.catches} of ${total}` : h.caught ? `Caught at ${S.fmtTime(h.caughtT - BLIND)}` : 'Never found')]);
  rows.push(['Decoys dropped', both(h => h.decoys)], ['Shots fired', both(h => h.shots)]);
  if (!H.reward && S.award) H.reward = S.award({ mode: 'hide', place: meWin ? 1 : 2, of: 2, win: meWin, kills: hs.reduce((n, h) => n + (h.catches || 0), 0), survive: Math.min(ROUND, H.t - BLIND) });
  S.resultsCard.show({ eyebrow: 'Hide & Seek', place: H.winner === 'seeker' ? 'Seeker wins' : 'Hiders win', color: meWin ? S.COL.sol : S.COL.text, title, rows, reward: H.reward, win: meWin, onAgain: () => { S.resultsCard.hide(); start(H.cfg); } });
  if (meWin) S.victoryFx.play({ sub: H.winner === 'seeker' ? 'Seeker wins' : 'Hiders win' }); else S.sfx.defeat();
}
function pause(on) {
  if (!H || (H.over && on)) return;
  H.paused = on;
  if (on) { if (document.pointerLockElement) document.exitPointerLock(); S.pauseCard.show({ onResume: () => pause(false), onRestart: () => { S.pauseCard.hide(); start(H.cfg); } }); }
  else S.pauseCard.hide();
  S.keys.clear();
}

// ----------------------------------------------------------------------
//  render
// ----------------------------------------------------------------------
const pv = { v: null };
function proj(vw, x, y, z) {
  const v = pv.v || (pv.v = new THREE.Vector3());
  v.set(x, y, z).project(vw.cam);
  const behind = v.z > 1;
  let sx = (v.x + 1) / 2 * vw.w, sy = (1 - v.y) / 2 * vw.h;
  if (behind) { sx = vw.w - sx; sy = vw.h; }
  if (vw.rot) { sx = vw.w - sx; sy = vw.h - sy; }
  return { x: sx, y: sy, behind, on: !behind && v.x > -1 && v.x < 1 && v.y > -1 && v.y < 1 };
}
function render(dt) {
  const gl = S.gl(), rd = gl.renderer, v = S.view, t = H.t;
  R.hole.update(t, 300, { spin: 0.4, haloOpacity: 0.35 });
  // blobs
  for (const p of H.players) {
    p.blob.root.visible = !p.caught;
    if (p.caught) continue;
    const sp = Math.hypot(p.vx, p.vz);
    p.blob.pose({ x: p.x, y: Math.abs(Math.sin(p.bob)) * 5, z: p.z, r: p.r, aim: p.yaw, look: p.yaw, vx: p.vx, vz: p.vz, t: t + p.id, dt, nervous: !p.seeker && H.seeker && Math.hypot(p.x - H.seeker.x, p.z - H.seeker.z) < 400 ? 1 : 0, charge: p.seeker ? 0.6 : 0, squash: 0, opacity: 1 });
    if (p.spot) { p.spot.position.set(0, p.r * 1.4, 0); p.spot.target.position.set(Math.cos(p.yaw) * 400, p.r * 0.4, Math.sin(p.yaw) * 400); p.spot.intensity = H.t < BLIND ? 0.3 : 2.2; }
    void sp;
  }
  for (const d of H.decoys) d.blob.pose({ x: d.x, y: Math.abs(Math.sin(d.bob)) * 5, z: d.z, r: d.r, aim: d.yaw, look: d.yaw, vx: d.vx || 0, vz: d.vz || 0, t: t + 3, dt, nervous: 1, opacity: d.life < 1 ? d.life : 1 });
  // glow: bolts, particles, pulse ring
  const g = R.glow; g.n = 0;
  for (const b of H.bolts) { const n = Math.ceil(Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 18), a = 1 - b.t / 0.35, c = S.color('#bfe4ff'); for (let k = 0; k <= n; k++) g.add(lerp(b.x0, b.x1, k / n), 46, lerp(b.z0, b.z1, k / n), c, 0.8 * a, 12); }
  for (const pt of H.parts) g.add(pt.x, pt.y, pt.z, pt.c, pt.life / pt.max * 0.8, pt.s);
  if (H.pulse && t < H.pulse.t + 1.2) { const k = (t - H.pulse.t) / 1.2, rr = k * 950, c = S.color(S.COL.danger); for (let i = 0; i < 90; i++) { const a = i / 90 * TAU; g.add(H.pulse.x + Math.cos(a) * rr, 20, H.pulse.z + Math.sin(a) * rr, c, 0.6 * (1 - k), 22); } }
  g.flush();
  rd.setScissorTest(true);
  for (const vw of views) {
    const p = vw.p, cam = vw.cam;
    cam.aspect = vw.w / vw.h; cam.fov = vw.w / vw.h < 0.8 ? 82 : 72; cam.updateProjectionMatrix();
    let fx = p.x, fz = p.z, fy = p.seeker ? 54 : 44, yaw = p.yaw, pitch = p.pitch;
    vw.kick = Math.max(0, (vw.kick || 0) - dt * 5);
    if (p.caught) {
      // ghost cam: drift above and behind the seeker
      const s = H.seeker; const back = 160;
      fx = s.x - Math.cos(s.yaw) * back; fz = s.z - Math.sin(s.yaw) * back; fy = 230; yaw = s.yaw; pitch = -0.75;
    } else fy += Math.sin(p.bob * 2) * 2.5;
    cam.position.set(fx, fy, fz);
    cam.rotation.set(pitch + vw.kick * 0.05, -yaw - Math.PI / 2, vw.rot ? Math.PI : 0);
    if (vw.vm) { vw.vm.visible = !p.caught; vw.vm.position.set(14, -15 + Math.sin(p.bob * 2) * 1.2, -30 + vw.kick * 6); }
    for (const q of H.players) q.blob.root.visible = !q.caught && (q !== p || p.caught);
    R.glow.scale(vw.h * v.pr, cam.fov);
    rd.setViewport(vw.x, v.h - vw.y - vw.h, vw.w, vw.h); rd.setScissor(vw.x, v.h - vw.y - vw.h, vw.w, vw.h);
    rd.render(R.scene, cam);
  }
  rd.setScissorTest(false);
  drawHUD();
}
const F = (w, s) => `${w} ${s}px Unbounded, sans-serif`, FB = (w, s) => `${w} ${s}px Manrope, sans-serif`;
function keyName(i, what) {
  if (S.touchOn) return { fire: 'SHOOT', swap: what === 'swap' ? '' : '', dash: 'RUN' }[what];
  if (S.pads[i]) return { fire: 'RT', swap: 'Y', dash: 'LB' }[what];
  return S.bindLabel(i, what);
}
function drawHUD() {
  const g = S.ui, v = S.view; if (!g) return;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  for (const vw of views) {
    g.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); g.save(); g.beginPath(); g.rect(vw.x, vw.y, vw.w, vw.h); g.clip();
    g.translate(vw.x, vw.y); if (vw.rot) { g.translate(vw.w, vw.h); g.rotate(Math.PI); }
    try { hudView(g, vw, vw.li); } catch (e) { console.error(e); }
    g.restore();
  }
  g.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
  if (views.length > 1) { g.fillStyle = S.COL.ground; const a = views[1]; if (a.y === 0 && a.x > 0) g.fillRect(a.x - 1.5, 0, 3, v.h); else g.fillRect(0, v.h / 2 - 1.5, v.w, 3); }
  if (touch && S.touchOn) touch.draw(g, [S.COL.sol, S.COL.nox], { cooldown: (pl, id) => { const vw = views.find(w => w.i === pl); if (!vw) return 0; const p = vw.p; if (id === 'swap') return clamp(p.ability / (p.seeker ? 20 : 18), 0, 1); if (id === 'fire') return clamp(p.cd / 0.85, 0, 1); return 0; } });
}
function hudView(g, vw, li) {
  const W = vw.w, Hh = vw.h, p = vw.p, small = Math.min(W, Hh) < 520, t = H.t;
  const me = p.human === 0 ? S.COL.sol : S.COL.nox;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  // blind screen for the seeker
  if (p.seeker && t < BLIND) {
    g.fillStyle = 'rgba(7,5,13,0.94)'; g.fillRect(0, 0, W, Hh);
    g.font = F(900, small ? 46 : 80); g.fillStyle = S.COL.danger; g.fillText(String(Math.ceil(BLIND - t)), W / 2, Hh * 0.45);
    g.font = F(800, small ? 14 : 18); g.fillStyle = S.COL.text; g.fillText('You are the seeker. Eyes closed.', W / 2, Hh * 0.45 + (small ? 46 : 70));
    g.font = FB(700, small ? 12 : 14); g.fillStyle = S.COL.muted; g.fillText(`${keyName(p.human, 'fire') ? keyName(p.human, 'fire') + ' shoots · ' : ''}one hit catches a hider · ${S.touchOn ? 'PULSE' : keyName(p.human, 'swap')} reveals nearby hiders`, W / 2, Hh * 0.45 + (small ? 70 : 104));
    return;
  }
  // fear vignette
  if (!p.seeker && !p.caught && vw.fear > 0) { const k = vw.fear * (0.6 + 0.4 * Math.abs(Math.sin(t * 5))); const gr = g.createRadialGradient(W / 2, Hh / 2, Math.min(W, Hh) * 0.25, W / 2, Hh / 2, Math.max(W, Hh) * 0.7); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, S.rgba(S.COL.danger, 0.4 * k)); g.fillStyle = gr; g.fillRect(0, 0, W, Hh); }
  // pulse reveal markers for the seeker
  if (p.seeker && H.pulse && H.pulse.by === p && t < H.pulse.until) {
    for (const q of H.pulse.hits) { if (q.caught) continue; const s = proj(vw, q.x, 40, q.z); const x = clamp(s.x, 20, W - 20), y = clamp(s.y, 20, Hh - 20);
      g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.strokeStyle = S.COL.danger; g.lineWidth = 3; g.strokeRect(-9, -9, 18, 18); g.restore();
      g.font = FB(800, 11); g.fillStyle = S.COL.danger; g.fillText(`${Math.round(Math.hypot(q.x - p.x, q.z - p.z) / 10)}m`, x, y + 20); }
  }
  // seeker label for hiders when visible
  if (!p.seeker && !p.caught) { const sk = H.seeker; if (Math.hypot(sk.x - p.x, sk.z - p.z) < 900 && los(p.x, p.z, sk.x, sk.z)) { const s = proj(vw, sk.x, 95, sk.z); if (s.on) { g.font = F(900, small ? 11 : 13); g.fillStyle = S.COL.danger; g.fillText('SEEKER', s.x, s.y); } } }
  // crosshair
  if (!p.caught) {
    const cx = W / 2, cy = Hh / 2;
    if (p.seeker) {
      g.strokeStyle = S.rgba(S.COL.text, 0.9); g.lineWidth = 2; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.beginPath(); g.moveTo(cx + dx * 6, cy + dy * 6); g.lineTo(cx + dx * 14, cy + dy * 14); g.stroke(); }
      if (p.cd > 0) { g.strokeStyle = S.COL.danger; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, 20, -Math.PI / 2, -Math.PI / 2 + (1 - p.cd / 0.85) * TAU); g.stroke(); }
    } else { g.fillStyle = S.rgba(S.COL.text, 0.7); g.beginPath(); g.arc(cx, cy, 2.5, 0, TAU); g.fill(); }
  }
  // top centre: timer and status
  const top = li.t + (S.touchOn ? 52 : 14);
  g.font = F(900, small ? 18 : 24); g.fillStyle = S.COL.text; g.textBaseline = 'top';
  const tl = t < BLIND ? BLIND - t : BLIND + ROUND - t;
  g.fillText(S.fmtTime(tl), W / 2, top);
  g.font = FB(700, small ? 10.5 : 12); g.fillStyle = t < BLIND ? S.COL.danger : S.COL.muted;
  const hiding = H.players.filter(q => !q.seeker && !q.caught).length;
  g.fillText(t < BLIND ? 'THE SEEKER IS COUNTING' : `${hiding} STILL HIDING`, W / 2, top + (small ? 22 : 30));
  // role badge
  g.textAlign = 'left';
  g.font = F(900, small ? 12 : 14); g.fillStyle = p.seeker ? S.COL.danger : S.COL.ally;
  g.fillText(p.caught ? 'CAUGHT · SPECTATING' : p.seeker ? 'SEEKER' : 'HIDER', li.l + 14, li.t + 14);
  g.font = FB(700, small ? 10.5 : 12); g.fillStyle = S.COL.muted; g.fillText(p.name, li.l + 14, li.t + (small ? 32 : 36));
  // feed
  g.textAlign = 'right'; let fy = li.t + 14;
  for (const f of H.feed) { const age = t - f.t; if (age > 6) continue; g.globalAlpha = clamp(6 - age, 0, 1); g.font = FB(700, small ? 10.5 : 12); g.fillStyle = f.col; g.fillText(f.text, W - li.r - 14, fy); fy += small ? 15 : 18; g.globalAlpha = 1; }
  // bottom: stamina and ability
  if (!p.caught) {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const bw = small ? 140 : 220, bx = (S.touchOn ? li.l + 20 + bw / 2 : W / 2) - bw / 2, by = S.touchOn ? li.t + 64 + (small ? 30 : 40) : Hh - li.b - 46;
    g.fillStyle = S.rgba('#120f1d', 0.75); g.fillRect(bx - 6, by - 6, bw + 12, 34);
    g.fillStyle = S.COL.grid; g.fillRect(bx, by, bw, 6); g.fillStyle = p.stamina < 0.2 ? S.COL.danger : me; g.fillRect(bx, by, bw * p.stamina, 6);
    g.font = FB(700, small ? 9.5 : 10.5); g.fillStyle = S.COL.text;
    const ab = p.seeker ? 'PULSE' : 'DECOY', key = S.touchOn ? '' : keyName(p.human, 'swap') + ' ';
    g.fillText(S.touchOn || small ? `${ab} ${p.ability > 0 ? Math.ceil(p.ability) + 's' : 'ready'}` : `STAMINA · ${keyName(p.human, 'dash')} to sprint     ${key}${ab} ${p.ability > 0 ? Math.ceil(p.ability) + 's' : 'ready'}`, bx + bw / 2, by + 16);
  } else {
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = F(900, small ? 20 : 28); g.fillStyle = S.COL.danger; g.fillText('Caught', W / 2, Hh * 0.72);
    g.font = FB(700, small ? 12 : 14); g.fillStyle = S.COL.muted; g.fillText(`Watching ${H.seeker.name} hunt`, W / 2, Hh * 0.72 + 28);
  }
  // opening banner for hiders
  if (!p.seeker && t < BLIND && !p.caught) {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = F(900, small ? 22 : 34); g.lineWidth = 6; g.strokeStyle = 'rgba(10,6,20,0.7)'; g.strokeText('Run and hide', W / 2, Hh * 0.3); g.fillStyle = S.COL.text; g.fillText('Run and hide', W / 2, Hh * 0.3);
    g.font = FB(700, small ? 12 : 15); g.fillStyle = S.COL.muted;
    const how = S.touchOn ? 'Left side moves, drag the right side to look' : (views.length === 1 && p.human === 0 && !S.pads[0] ? 'W/S move · A/D turn · click the view for mouse look' : (p.human === 0 ? 'W/S move · A/D turn' : '↑/↓ move · ←/→ turn'));
    g.strokeText(how, W / 2, Hh * 0.3 + (small ? 28 : 40)); g.fillText(how, W / 2, Hh * 0.3 + (small ? 28 : 40));
  }
  if (H.over && !H.shown) { g.textAlign = 'center'; g.font = F(900, small ? 24 : 36); g.fillStyle = S.COL.text; g.fillText(H.winner === 'seeker' ? 'Everyone found' : 'Time!', W / 2, Hh * 0.38); }
}

// ----------------------------------------------------------------------
//  app
// ----------------------------------------------------------------------
let lockBound = false;
S.apps.hide = {
  enter(cfg) {
    if (!touch) touch = new S.TouchPad($('ui'));
    if (!lockBound) {
      lockBound = true;
      $('ui').addEventListener('click', () => { if (S.current === 'hide' && H && !H.paused && views.length === 1 && !S.touchOn && !document.pointerLockElement) { try { const r = $('ui').requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) {} } });
    }
    start(cfg); S.resize();
  },
  exit() { if (touch) touch.setZones([]); if (document.pointerLockElement) document.exitPointerLock(); disposeScene(); for (const v of views) if (v.cam.parent) v.cam.parent.remove(v.cam); H = null; views = []; },
  onResize() { if (H) layout(); },
  onKey(code) {
    if (!H) return;
    if (S.resultsCard.open) { if (code === 'Enter' || code === 'NumpadEnter') S.resultsCard.r.onAgain(); else if (code === 'Escape') S.switchTo('lobby'); return; }
    if (code === 'Escape' || code === 'KeyP') pause(!H.paused);
    else if (code === 'KeyM') S.setMuted(!S.muted);
  },
  frame(dt) {
    if (!H) return;
    if (H.touchState !== S.touchOn) layout();
    // leaving pointer lock with Esc pauses the game
    if (H.hadLock && !S.mouse.locked && !H.paused && !H.over) pause(true);
    H.hadLock = S.mouse.locked;
    if (S.padTapped[0].has(9) || S.padTapped[1].has(9)) { if (S.resultsCard.open) S.resultsCard.r.onAgain(); else pause(!H.paused); }
    if (!H.paused) step(dt);
    if (H) render(dt);
  },
};
window.__hide = { get H() { return H; }, get views() { return views; }, step: dt => step(dt) };
})();
