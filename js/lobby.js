// SHED lobby: 3D party stage, mode picker, locker, party bar, matchmaking.
(() => {
'use strict';
const S = window.SHED;
const $ = id => document.getElementById(id);

// ----------------------------------------------------------------------
//  modes
// ----------------------------------------------------------------------
S.MODES = [
  { id: 'royale', app: 'royale', family: 'Battle royale', name: 'Battle Royale', party: true, players: 250,
    tag: 'Two hundred and fifty blobs ride the comet over a colossal map with a supermassive black hole at its heart. Drop anywhere, slingshot between landmarks, loot guns and be the last party standing.',
    meta: ['250 players', 'Solo to squads of 7', '15 to 18 min'] },
  { id: 'bullet', app: 'royale', family: 'Battle royale', name: 'Bullet Royale', party: true, players: 15,
    tag: 'Royale on fast forward. Smaller map, quicker zone, everyone lands with an Epic gun.',
    meta: ['15 players', 'Epic start', '2 to 3 min'] },
  { id: 'lance', app: 'royale', family: 'Battle royale', name: 'Lance Only', party: true, players: 15,
    tag: 'Railguns and nothing else. Everyone starts light, so every shot you land nearly ends someone.',
    meta: ['15 players', 'Railguns only', '4 min'] },
  { id: 'wander', app: 'royale', family: 'Battle royale', name: 'Wandering Hole', party: true, players: 15,
    tag: 'The black hole will not sit still. It drifts across the map eating everything in its way, and Singularity guns are everywhere.',
    meta: ['15 players', 'Moving hole', '6 min'] },
  { id: 'rumble', app: 'royale', family: 'Team battle', name: 'Horizon Rumble', party: false, fixedParty: 7, players: 14,
    tag: 'Seven against seven around a hungry black hole. Respawn in four seconds. First team to 30 pops wins.',
    meta: ['7 v 7', 'Respawns', 'First to 30'] },
  { id: 'gorge', app: 'royale', family: 'Free for all', name: 'Gorge', party: false, players: 12,
    tag: 'Mass rains from the sky for three minutes. Eat, shoot, engulf. Whoever is biggest when time runs out wins.',
    meta: ['12 players', 'Respawns', '3 min'] },
  { id: 'hide', app: 'hide', family: 'First person', name: 'Hide & Seek', party: false, players: 6,
    tag: 'A dark maze under a black hole sky. One seeker has the only gun. Everyone else runs, hides and drops decoys until the timer ends.',
    meta: ['4 to 8 players', 'First person', '2.5 min rounds'] },
  { id: 'duel', app: 'duel', family: 'Classic', name: 'Classic Duel', party: false, players: 2,
    tag: 'The original one-screen 1v1 for two people on one keyboard, gamepad or phone. First to three rounds.',
    meta: ['2 players', 'Local', 'Best of 5'] },
];
S.mode = id => S.MODES.find(m => m.id === id) || S.MODES[0];

const BOT_NAMES = ['Gloop', 'Mr Wobble', 'Splort', 'Squishmaster', 'Puddle', 'Goober', 'Blorbo', 'Dr Ooze', 'Wigglet', 'Drip', 'Mochi', 'Bloop',
  'Gelatina', 'Smudge', 'Sir Squelch', 'Tapioca', 'Noodle', 'Slurp', 'Glorp', 'Bubbles', 'Custard', 'Flan', 'Marmalade', 'Pudding', 'Wobbler',
  'Gummy', 'Oozie', 'Splat', 'Blubber', 'Jiggles', 'Boba', 'Sludge', 'Captain Goo', 'Plop', 'Mush', 'Turbo Jelly', 'Slimeon', 'Quiver',
  'Gelato', 'Squidge', 'Moss', 'Honeydew', 'Lumpy', 'Treacle', 'Pip', 'Wibble', 'Gooseberry', 'Fondue', 'Nugget', 'Sorbet', 'Dumpling', 'Glimmer',
  'Brine', 'Muffin', 'Kelp', 'Tofu', 'Snorkel', 'Pebble', 'Splodge', 'Zest', 'Velvet', 'Dollop', 'Gravy', 'Goop Dogg', 'Lady Gloop', 'Professor Plop',
  'Wobbly Bob', 'Ooze Almighty', 'Taffy', 'Meringue', 'Squash', 'Fudge', 'Gumdrop', 'Biscuit', 'Jellybean', 'Mallow', 'Smoothie', 'Crumble'];
S.botNames = (n, avoid = []) => {
  const pool = S.shuffle(BOT_NAMES.filter(x => !avoid.includes(x)));
  const out = []; for (let i = 0; i < n; i++) out.push(i < pool.length ? pool[i] : pool[i % pool.length] + ' ' + (2 + Math.floor(i / pool.length)));
  return out;
};
S.randomSkin = (avoid = []) => { const list = S.SKINS.filter(s => !avoid.includes(s.id)); return S.rng((Math.random() * 1e9) | 0).pick(list.length ? list : S.SKINS).id; };

// ----------------------------------------------------------------------
//  mode thumbnails, drawn procedurally
// ----------------------------------------------------------------------
function drawArt(cv, id) {
  const pr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(160, cv.clientWidth || 320), h = Math.max(80, cv.clientHeight || 160);
  cv.width = Math.round(w * pr); cv.height = Math.round(h * pr);
  const g = cv.getContext('2d'); g.setTransform(pr, 0, 0, pr, 0, 0);
  const r = S.rng(S.hash(id)), C = S.COL;
  const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#1d1533'); bg.addColorStop(1, '#0b0814'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${r.range(0.15, 0.8).toFixed(2)})`; g.fillRect(r.range(0, w), r.range(0, h), 1.2, 1.2); }
  const hole = (x, y, R, col = C.core) => {
    const gr = g.createRadialGradient(x, y, R * 0.8, x, y, R * 3); gr.addColorStop(0, S.rgba(col, 0.45)); gr.addColorStop(1, S.rgba(col, 0)); g.fillStyle = gr; g.fillRect(x - R * 3, y - R * 3, R * 6, R * 6);
    g.save(); g.translate(x, y); g.scale(1, 0.32); g.strokeStyle = S.rgba(col, 0.75); g.lineWidth = R * 0.5; g.beginPath(); g.arc(0, 0, R * 1.8, 0, 6.283); g.stroke(); g.restore();
    g.fillStyle = '#020104'; g.beginPath(); g.arc(x, y, R, 0, 6.283); g.fill();
    g.strokeStyle = col; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, R + 1, 0, 6.283); g.stroke();
    g.save(); g.beginPath(); g.rect(x - R * 3, y, R * 6, R * 2); g.clip(); g.translate(x, y); g.scale(1, 0.32); g.strokeStyle = S.rgba(col, 0.9); g.lineWidth = R * 0.5; g.beginPath(); g.arc(0, 0, R * 1.8, 0, Math.PI); g.stroke(); g.restore();
  };
  const blob = (x, y, R, col, face = true) => {
    const gr = g.createRadialGradient(x - R * 0.35, y - R * 0.4, R * 0.1, x, y, R); gr.addColorStop(0, S.shade(col, 0.35)); gr.addColorStop(1, S.shade(col, -0.2));
    g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, R * 1.04, R * 0.96, 0, 0, 6.283); g.fill();
    if (face && R > 5) for (const s of [-1, 1]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x + s * R * 0.32, y - R * 0.12, R * 0.22, 0, 6.283); g.fill(); g.fillStyle = '#140e1f'; g.beginPath(); g.arc(x + s * R * 0.32 + R * 0.04, y - R * 0.1, R * 0.11, 0, 6.283); g.fill(); }
  };
  const skins = S.SKINS.map(s => s.base).filter(c => c !== '#0b0820' && c !== '#22330d' && c !== '#3b100b');
  if (id === 'royale' || id === 'bullet' || id === 'lance' || id === 'wander') {
    const hot = id === 'bullet' ? '#ff8a3d' : C.danger;
    g.fillStyle = S.rgba(hot, 0.12); g.fillRect(0, 0, w, h);
    g.save(); g.beginPath(); g.ellipse(w * 0.52, h * 0.55, w * 0.42, h * 0.36, 0, 0, 6.283); g.fillStyle = '#1e1832'; g.fill(); g.clip();
    g.strokeStyle = 'rgba(255,255,255,0.06)'; for (let x = 0; x < w; x += 14) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } g.restore();
    g.strokeStyle = hot; g.lineWidth = 2; g.beginPath(); g.ellipse(w * 0.52, h * 0.55, w * 0.42, h * 0.36, 0, 0, 6.283); g.stroke();
    g.setLineDash([4, 4]); g.strokeStyle = '#fff'; g.lineWidth = 1; g.beginPath(); g.ellipse(w * 0.62, h * 0.5, w * 0.17, h * 0.16, 0, 0, 6.283); g.stroke(); g.setLineDash([]);
    if (id === 'wander') { g.strokeStyle = S.rgba(C.core, 0.5); g.setLineDash([2, 5]); g.lineWidth = 2; g.beginPath(); g.moveTo(w * 0.2, h * 0.75); g.bezierCurveTo(w * 0.35, h * 0.2, w * 0.6, h * 0.95, w * 0.82, h * 0.35); g.stroke(); g.setLineDash([]); hole(w * 0.42, h * 0.58, h * 0.1); }
    else hole(w * 0.52, h * 0.55, h * 0.12);
    for (let i = 0; i < 12; i++) blob(r.range(w * 0.15, w * 0.88), r.range(h * 0.28, h * 0.85), r.range(3, 6), r.pick(skins), false);
    if (id === 'lance') for (let i = 0; i < 3; i++) { const y = r.range(h * 0.25, h * 0.8); g.strokeStyle = S.rgba('#bfe4ff', 0.9); g.lineWidth = 2; g.shadowColor = '#4da3ff'; g.shadowBlur = 8; g.beginPath(); g.moveTo(r.range(0, w * 0.3), y); g.lineTo(r.range(w * 0.6, w), y + r.range(-20, 20)); g.stroke(); g.shadowBlur = 0; }
    if (id === 'bullet') { g.strokeStyle = 'rgba(255,220,160,0.35)'; g.lineWidth = 1.5; for (let i = 0; i < 16; i++) { const y = r.range(0, h), x = r.range(0, w); g.beginPath(); g.moveTo(x, y); g.lineTo(x - r.range(20, 50), y); g.stroke(); } }
    // comet
    const cx = w * 0.18, cy = h * 0.2; const tg = g.createLinearGradient(cx - 60, cy - 20, cx, cy); tg.addColorStop(0, 'rgba(255,255,255,0)'); tg.addColorStop(1, 'rgba(255,240,210,0.9)');
    g.strokeStyle = tg; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx - 60, cy - 18); g.lineTo(cx, cy); g.stroke(); g.fillStyle = '#fff8e6'; g.beginPath(); g.arc(cx, cy, 5, 0, 6.283); g.fill();
  } else if (id === 'rumble') {
    hole(w * 0.5, h * 0.55, h * 0.16);
    for (let i = 0; i < 7; i++) { blob(w * 0.12 + r.range(0, w * 0.18), h * 0.25 + r.range(0, h * 0.6), r.range(6, 9), C.ally); blob(w * 0.7 + r.range(0, w * 0.18), h * 0.25 + r.range(0, h * 0.6), r.range(6, 9), C.danger); }
    g.font = `900 ${Math.round(h * 0.16)}px Unbounded, sans-serif`; g.textAlign = 'center'; g.fillStyle = C.text; g.fillText('7 v 7', w * 0.5, h * 0.22);
  } else if (id === 'gorge') {
    for (let i = 0; i < 60; i++) { const x = r.range(0, w), y = r.range(0, h); g.strokeStyle = S.rgba(r.pick(skins), 0.6); g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x, y); g.stroke(); g.fillStyle = r.pick(skins); g.beginPath(); g.arc(x, y, 2, 0, 6.283); g.fill(); }
    hole(w * 0.82, h * 0.3, h * 0.07);
    blob(w * 0.42, h * 0.6, h * 0.26, '#ff7eb6'); blob(w * 0.72, h * 0.72, h * 0.1, '#4fd8a5'); blob(w * 0.16, h * 0.72, h * 0.08, '#7cc8ff');
  } else if (id === 'hide') {
    const N = 9, cs = Math.min(w / (N + 4), h / N); const ox = w * 0.5 - cs * N / 2, oy = h * 0.5 - cs * N / 2;
    const mz = S.rng(7); g.strokeStyle = '#5b4f86'; g.lineWidth = 3; g.lineCap = 'round';
    for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) { if (mz.next() < 0.45) { g.beginPath(); g.moveTo(ox + x * cs, oy + y * cs); g.lineTo(ox + (x + 1) * cs, oy + y * cs); g.stroke(); } if (mz.next() < 0.45) { g.beginPath(); g.moveTo(ox + x * cs, oy + y * cs); g.lineTo(ox + x * cs, oy + (y + 1) * cs); g.stroke(); } }
    const sx = ox + cs * 2.5, sy = oy + cs * 6.5; const cone = g.createRadialGradient(sx, sy, 0, sx, sy, cs * 4); cone.addColorStop(0, 'rgba(255,240,200,0.5)'); cone.addColorStop(1, 'rgba(255,240,200,0)');
    g.fillStyle = cone; g.beginPath(); g.moveTo(sx, sy); g.arc(sx, sy, cs * 4, -0.9, -0.1); g.closePath(); g.fill();
    blob(sx, sy, cs * 0.38, C.danger); for (let i = 0; i < 4; i++) blob(ox + cs * (mz.int(0, N - 1) + 0.5), oy + cs * (mz.int(0, N - 1) + 0.5), cs * 0.28, r.pick(skins));
    hole(w * 0.88, h * 0.2, h * 0.07);
  } else {
    g.fillStyle = '#1b1629'; g.fillRect(w * 0.08, h * 0.12, w * 0.84, h * 0.76); g.strokeStyle = '#3b3358'; g.strokeRect(w * 0.08, h * 0.12, w * 0.84, h * 0.76);
    const cg = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, h * 0.18); cg.addColorStop(0, '#fff'); cg.addColorStop(1, S.rgba(C.core, 0)); g.fillStyle = cg; g.beginPath(); g.arc(w / 2, h / 2, h * 0.18, 0, 6.283); g.fill();
    blob(w * 0.25, h * 0.55, h * 0.16, C.sol); blob(w * 0.75, h * 0.45, h * 0.13, C.nox);
    g.fillStyle = C.sol; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(w * (0.36 + i * 0.05), h * (0.52 - i * 0.012), 3, 0, 6.283); g.fill(); }
  }
}
S.drawModeArt = drawArt;

// ----------------------------------------------------------------------
//  state
// ----------------------------------------------------------------------
const P = S.profile;
let partyBots = [];
const regenBots = () => { const names = S.botNames(6); partyBots = names.map(n => ({ name: n, skin: S.randomSkin([P.p1.skin, P.p2.skin]) })); };
regenBots();
let tab = 'play', lockerFor = 0, mmTimer = null, joinBounce = [0, 0, 0, 0, 0, 0, 0];

const NET = S.net;
const netClient = () => NET && NET.role === 'client' && NET.online;
const netHost = () => NET && NET.role === 'host';
const shownMode = () => (netClient() && NET.lobby ? S.mode(NET.lobby.mode) : S.mode(P.mode));
function partyMembers() {
  const m = shownMode();
  if (netClient()) {
    // a joined player sees the host's lobby
    const L = NET.lobby || { host: { name: 'Host', skin: 'ember' }, list: [] };
    return [{ kind: 'net', name: L.host.name, skin: L.host.skin, note: 'Host' }, ...L.list.map(x => x.id === NET.me ? { kind: 'p1', name: P.p1.name || 'SOL', skin: P.p1.skin } : { kind: 'net', name: x.name, skin: x.skin, note: 'Online' })];
  }
  const out = [{ kind: 'p1', name: P.p1.name || 'SOL', skin: P.p1.skin }];
  if (P.p2Joined || m.id === 'duel') out.push({ kind: 'p2', name: P.p2.name || 'NOX', skin: P.p2.skin });
  if (netHost()) for (const x of NET.list()) out.push({ kind: 'net', name: x.name, skin: x.skin, note: 'Online', netId: x.id });
  let size = out.length;
  if (m.party) size = Math.max(P.teamSize, out.length);
  if (m.fixedParty) size = m.fixedParty;
  for (let i = out.length; i < size; i++) out.push({ kind: 'bot', name: partyBots[i - 1] ? partyBots[i - 1].name : 'Bot', skin: partyBots[i - 1] ? partyBots[i - 1].skin : 'mint' });
  return out;
}

// ----------------------------------------------------------------------
//  3D stage
// ----------------------------------------------------------------------
const clampN = x => Math.max(-1, Math.min(1, x));
const SLOT_X = [0, 150, -150, 290, -290, 420, -420], SLOT_Z = [0, -40, -40, -110, -110, -190, -190];
let W3 = null;
function build3D() {
  if (W3 !== null) return W3;
  W3 = false;
  const gl = S.gl(); if (!gl) return W3;
  const T = THREE, tx = S.tex();
  const scene = new T.Scene();
  scene.fog = new T.Fog(0x120f1d, 1400, 4200);
  const camera = new T.PerspectiveCamera(32, 1, 10, 9000);
  scene.add(new T.HemisphereLight(0xb9a6ff, 0x120f1d, 0.6));
  const key = new T.DirectionalLight(0xfff1dc, 1.05); key.position.set(320, 700, 600); key.castShadow = !S.lowPower;
  key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -620, right: 620, top: 420, bottom: -420, near: 10, far: 2000 }); key.shadow.bias = -0.0015;
  scene.add(key);
  const rim = new T.DirectionalLight(0x9d7dff, 0.7); rim.position.set(-500, 300, -700); scene.add(rim);
  const sky = new T.Mesh(new T.SphereGeometry(6000, 48, 24), new T.MeshBasicMaterial({ map: tx.stars, side: T.BackSide, fog: false, depthWrite: false }));
  sky.rotation.y = 1.2; scene.add(sky);
  const bh = S.makeBlackHole({ jets: false, tiltX: 0.42, tiltZ: -0.3 }); bh.group.position.set(520, 520, -2300); scene.add(bh.group);
  const floor = new T.Mesh(new T.CircleGeometry(1800, 96), new T.MeshStandardMaterial({ color: 0x1b1629, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const ringMat = new T.MeshBasicMaterial({ color: S.COL.line, transparent: true, opacity: 0.7 });
  for (const rr of [560, 760, 1040]) { const ring = new T.Mesh(new T.RingGeometry(rr, rr + 3, 128), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.5; scene.add(ring); }
  const pedGeo = new T.CylinderGeometry(70, 78, 22, 40), pedMat = new T.MeshStandardMaterial({ color: 0x2a2342, roughness: 0.55, metalness: 0.2 });
  const glowGeo = new T.TorusGeometry(72, 2.4, 8, 64);
  const slots = SLOT_X.map((x, i) => {
    const ped = new T.Mesh(pedGeo, pedMat); ped.position.set(x, 11, SLOT_Z[i]); ped.receiveShadow = true; ped.castShadow = true; scene.add(ped);
    const ring = new T.Mesh(glowGeo, new T.MeshBasicMaterial({ color: S.COL.line })); ring.rotation.x = Math.PI / 2; ring.position.set(x, 22.5, SLOT_Z[i]); scene.add(ring);
    return { ped, ring, blob: null, key: '', gun: null };
  });
  const motes = S.makeGlow(220); scene.add(motes.points);
  const moteSeed = Array.from({ length: 160 }, () => ({ x: S.rand(-900, 900), y: S.rand(20, 600), z: S.rand(-900, 300), s: S.rand(3, 9), p: S.rand(0, 6) }));
  W3 = { scene, camera, key, bh, slots, motes, moteSeed, gl };
  return W3;
}

function syncBlobs() {
  if (!W3) return;
  const mem = partyMembers();
  W3.slots.forEach((s, i) => {
    const m = mem[i]; const k = m ? m.kind + ':' + m.skin : '';
    if (k !== s.key) {
      if (s.blob) { W3.scene.remove(s.blob.root); s.blob.dispose(); s.blob = null; }
      if (m) {
        s.blob = S.makeBlob(S.skin(m.skin), { shadow: !S.lowPower, low: S.lowPower && i > 2 });
        s.blob.root.traverse(o => { if (o.isMesh) o.castShadow = !S.lowPower; });
        const gun = S.gunMesh(m.kind === 'bot' ? ['spray', 'scatter', 'lance', 'lobber', 'leech', 'singularity'][i % 6] : (m.kind === 'p1' ? 'lance' : 'scatter'), m.kind === 'bot' ? i % 3 : 3);
        gun.position.set(0.55, 0.0, 0.85); gun.scale.setScalar(0.62); gun.rotation.y = -0.5; s.blob.hold.add(gun);
        W3.scene.add(s.blob.root); joinBounce[i] = 1;
      }
      s.key = k;
    }
    const col = !m ? S.COL.line : m.kind === 'p1' ? S.COL.sol : m.kind === 'p2' ? S.COL.nox : S.COL.ally;
    s.ring.material.color.set(col);
    s.ped.visible = s.ring.visible = i < Math.max(1, mem.length) || i < 3;
  });
}

function frame3D(dt, t) {
  const v = S.view, gl = W3.gl;
  // centre the party inside the stage box
  const st = $('lbStage').getBoundingClientRect();
  const panelHidden = tab === 'how';
  const box = panelHidden || st.width < 40 || st.height < 40 ? { left: 0, top: v.h * 0.12, width: v.w, height: v.h * 0.62 } : st;
  const mem = partyMembers();
  const n = Math.max(1, mem.length);
  const spanX = (n > 1 ? SLOT_X[Math.min(6, n - 1)] * (n > 2 ? 2 : 1) + (n === 2 ? 150 : 0) : 0) + 400;
  const spanY = 400;
  const fov = W3.camera.fov * Math.PI / 180, tanF = Math.tan(fov / 2);
  const upp = Math.max(spanX / Math.max(80, box.width), spanY / Math.max(80, box.height));
  const d = upp * v.h / (2 * tanF);
  const midX = n === 2 ? 75 : 0;
  const look = new THREE.Vector3(midX, 70, -60);
  const yaw = Math.sin(t * 0.13) * 0.06;
  W3.camera.position.set(midX + Math.sin(yaw) * d, 70 + d * 0.16, -60 + Math.cos(yaw) * d);
  W3.camera.lookAt(look);
  W3.camera.aspect = v.w / v.h;
  const cx = box.left + box.width / 2, cy = box.top + box.height * 0.56;
  W3.camera.setViewOffset(v.w, v.h, v.w / 2 - cx, v.h / 2 - cy, v.w, v.h);
  W3.camera.updateProjectionMatrix();
  // party
  const mx = S.mouseActive() ? clampN(S.mouse.x / v.w * 2 - 1) : Math.sin(t * 0.4) * 0.25;
  W3.slots.forEach((s, i) => {
    if (!s.blob) return;
    joinBounce[i] = Math.max(0, joinBounce[i] - dt * 1.6);
    const jb = joinBounce[i], hop = Math.sin(jb * Math.PI) * 0.5 * jb;
    const x = SLOT_X[i], z = SLOT_Z[i];
    const aim = Math.PI / 2 - mx * 0.5 - (x / 900);
    s.blob.pose({ x, y: 22 + hop * 120, z, r: 52, aim, look: aim + mx * 0.3, t: t + i * 0.7, dt, squash: jb > 0.85 ? (jb - 0.85) * 3 : 0, nervous: 0 });
  });
  // ambience
  W3.bh.update(t, 120, { spin: 0.5, haloOpacity: 0.3 });
  const m = W3.motes; m.n = 0; const c = S.color(S.COL.core);
  for (const p of W3.moteSeed) { const y = (p.y + t * 14) % 620; m.add(p.x + Math.sin(t * 0.4 + p.p) * 20, y, p.z, c, 0.25 * Math.sin((y / 620) * Math.PI), p.s); }
  m.flush(); m.scale(v.h * v.pr, W3.camera.fov);
  W3.key.position.set(320 + midX, 700, 600);
  gl.renderer.setScissorTest(false); gl.renderer.setViewport(0, 0, v.w, v.h);
  gl.renderer.render(W3.scene, W3.camera);
  // name tags
  const g = S.ui; if (!g) return;
  g.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); g.clearRect(0, 0, v.w, v.h);
  const pv = new THREE.Vector3();
  mem.forEach((mm, i) => {
    if (!W3.slots[i].blob) return;
    pv.set(SLOT_X[i], 22 + 52 * 2.2 + 26, SLOT_Z[i]).project(W3.camera);
    const sx = (pv.x + 1) / 2 * v.w, sy = (1 - pv.y) / 2 * v.h;
    const col = mm.kind === 'p1' ? S.COL.sol : mm.kind === 'p2' ? S.COL.nox : S.COL.ally;
    const label = mm.kind === 'bot' ? mm.name : mm.name.toUpperCase();
    const fs = Math.round(S.clamp(13 * (300 / (d / 4)), 10, 15));
    g.font = `800 ${fs}px Unbounded, sans-serif`; const tw = g.measureText(label).width;
    g.fillStyle = S.rgba('#120f1d', 0.75); g.beginPath(); g.roundRect ? g.roundRect(sx - tw / 2 - 9, sy - fs, tw + 18, fs * 1.75, 99) : g.rect(sx - tw / 2 - 9, sy - fs, tw + 18, fs * 1.75); g.fill();
    g.strokeStyle = col; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = S.COL.text; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, sx, sy - fs * 0.12);
    if (mm.kind === 'bot') { g.font = `700 ${fs - 3}px Manrope, sans-serif`; g.fillStyle = S.COL.muted; g.fillText('BOT', sx, sy + fs * 1.35); }
  });
}

// 2D fallback when WebGL is missing: swatches in a row
function frame2D() {
  const v = S.view, g = S.ui; if (!g) return;
  g.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); g.clearRect(0, 0, v.w, v.h);
  const st = $('lbStage').getBoundingClientRect(); const mem = partyMembers();
  const size = Math.min(96, st.width / Math.max(3, mem.length + 1));
  mem.forEach((m, i) => {
    if (!fallbackSw[m.skin]) { fallbackSw[m.skin] = document.createElement('canvas'); S.skinSwatch(fallbackSw[m.skin], S.skin(m.skin), 96); }
    const x = st.left + st.width / 2 + (i - (mem.length - 1) / 2) * size * 1.1 - size / 2, y = st.top + st.height / 2 - size / 2;
    g.drawImage(fallbackSw[m.skin], x, y, size, size);
    g.fillStyle = S.COL.text; g.font = '800 12px Unbounded, sans-serif'; g.textAlign = 'center'; g.fillText(m.name, x + size / 2, y + size + 14);
  });
}
const fallbackSw = {};

// ----------------------------------------------------------------------
//  DOM
// ----------------------------------------------------------------------
const PARTY_LABELS = ['Solo', 'Duo', 'Trio', 'Squad', 'Five', 'Six', 'Seven'];
const SKILLS = ['Chill', 'Normal', 'Sweaty'];
function seg(el, items, cur, onPick) {
  el.innerHTML = '';
  items.forEach(it => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = it.label; if (it.title) b.title = it.title;
    b.classList.toggle('on', it.value === cur);
    b.addEventListener('click', () => { S.unlockAudio(); S.sfx.click(); onPick(it.value); });
    el.appendChild(b);
  });
}
function refresh() {
  const m = shownMode();
  if (P.p2Joined && m.party && P.teamSize < 2) P.teamSize = 2;
  $('modeFamily').textContent = m.family; $('modeName').textContent = m.name; $('modeTag').textContent = m.tag;
  $('modeMeta').innerHTML = m.meta.map(x => `<span>${x}</span>`).join('');
  drawArt($('modeArt'), m.id);
  $('fieldParty').hidden = !m.party;
  seg($('segParty'), PARTY_LABELS.map((l, i) => ({ label: i < 4 ? l : String(i + 1), value: i + 1, title: l })), P.teamSize, v => { P.teamSize = Math.max(v, P.p2Joined ? 2 : 1); S.saveProfile(); refresh(); });
  $('partyLabel').textContent = PARTY_LABELS[P.teamSize - 1];
  $('fieldPlayers').hidden = m.id !== 'hide'; $('fieldSeeker').hidden = m.id !== 'hide';
  seg($('segPlayers'), [4, 5, 6, 7, 8].map(n => ({ label: String(n), value: n })), P.hidePlayers, v => { P.hidePlayers = v; S.saveProfile(); refresh(); });
  $('playersLabel').textContent = P.hidePlayers;
  const seekers = [{ label: 'Random', value: 'random' }, { label: (P.p1.name || 'SOL'), value: 'p1' }];
  if (P.p2Joined) seekers.push({ label: (P.p2.name || 'NOX'), value: 'p2' });
  seekers.push({ label: 'A bot', value: 'bot' });
  if (P.seeker === 'p2' && !P.p2Joined) P.seeker = 'random';
  seg($('segSeeker'), seekers, P.seeker, v => { P.seeker = v; S.saveProfile(); refresh(); });
  $('fieldBots').hidden = m.id === 'duel';
  seg($('segBots'), SKILLS.map((l, i) => ({ label: l, value: i })), P.bots, v => { P.bots = v; S.saveProfile(); refresh(); });
  const needs3D = m.app !== 'duel' && !S.gl();
  const offline = netHost() && NET.list().length && m.app !== 'royale';
  const blocked = needs3D || netClient() || offline;
  $('playSub').textContent = needs3D ? 'Needs WebGL' : netClient() ? 'Waiting for the host' : offline ? 'Online plays the royale modes' : S.touchOn ? m.name : 'Enter · ' + m.name;
  $('playBtn').disabled = blocked; $('playBtn').style.opacity = blocked ? 0.5 : 1;
  $('changeMode').hidden = netClient();
  renderParty(); renderLocker(); syncBlobs(); renderOnline();
  if (netHost()) NET.syncLobby();
}
function renderParty() {
  const bar = $('partyBar'); bar.innerHTML = '';
  const mem = partyMembers(); const m = S.mode(P.mode);
  mem.forEach((p, i) => {
    const c = document.createElement('div'); c.className = 'pcard ' + p.kind;
    const cv = document.createElement('canvas'); S.skinSwatch(cv, S.skin(p.skin), 40); c.appendChild(cv);
    if (p.kind === 'bot') {
      c.insertAdjacentHTML('beforeend', `<b style="font:800 13px var(--f-display)">${p.name}</b><small>Bot · fills slot ${i + 1}</small>`);
    } else if (p.kind === 'net') {
      const b = document.createElement('b'); b.style.font = '800 13px var(--f-display)'; b.textContent = p.name;
      const sm = document.createElement('small'); sm.textContent = p.note || 'Online';
      c.append(b, sm);
    } else {
      const who = p.kind === 'p1' ? 'p1' : 'p2';
      const inp = document.createElement('input'); inp.maxLength = 24; inp.value = P[who].name; inp.setAttribute('aria-label', (who === 'p1' ? 'Player 1' : 'Player 2') + ' name');
      inp.addEventListener('input', () => { P[who].name = inp.value.trim() || (who === 'p1' ? 'SOL' : 'NOX'); S.saveProfile(); });
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); e.stopPropagation(); });
      c.appendChild(inp);
      if (who === 'p2' && m.id !== 'duel') {
        const x = document.createElement('button'); x.className = 'x'; x.type = 'button'; x.textContent = 'Leave party';
        x.addEventListener('click', () => { P.p2Joined = false; S.saveProfile(); S.sfx.click(); refresh(); }); c.appendChild(x);
      } else c.insertAdjacentHTML('beforeend', `<small>${who === 'p1' ? 'Player 1' : 'Player 2'}${S.pads[who === 'p1' ? 0 : 1] ? ' · gamepad' : ''}</small>`);
    }
    bar.appendChild(c);
  });
  if (!P.p2Joined && m.id !== 'duel' && !netClient()) {
    const j = document.createElement('div'); j.className = 'pcard join'; j.setAttribute('role', 'button'); j.tabIndex = 0;
    j.innerHTML = `<span style="grid-row:span 2;font:900 22px var(--f-display);width:40px;text-align:center">+</span><b>Player 2</b><small>${S.touchOn ? 'Tap to join (split screen)' : 'Press ' + (S.bindLabel(1, 'fire') || '.') + ' or a gamepad A'}</small>`;
    j.addEventListener('click', join2); j.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); join2(); } });
    bar.appendChild(j);
  }
}
function join2() {
  if (P.p2Joined) return;
  P.p2Joined = true; if (S.mode(P.mode).party && P.teamSize < 2) P.teamSize = 2;
  S.saveProfile(); S.unlockAudio(); S.sfx.join(); refresh();
}
function renderLocker() {
  const sf = $('segLockerFor');
  const opts = [{ label: P.p1.name || 'SOL', value: 0 }]; if (P.p2Joined) opts.push({ label: P.p2.name || 'NOX', value: 1 });
  if (!P.p2Joined) lockerFor = 0;
  seg(sf, opts, lockerFor, v => { lockerFor = v; renderLocker(); });
  const who = lockerFor ? 'p2' : 'p1';
  $('lockerNote').textContent = `Every skin is unlocked. Equipped for ${P[who].name || (who === 'p1' ? 'SOL' : 'NOX')}: ${S.skin(P[who].skin).name}.`;
  const grid = $('skinGrid');
  if (!grid.children.length) {
    for (const sk of S.SKINS) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'skin'; b.dataset.skin = sk.id;
      b.style.setProperty('--rc', S.RARITY[sk.rarity].col);
      const cv = document.createElement('canvas'); S.skinSwatch(cv, sk, 64); b.appendChild(cv);
      b.insertAdjacentHTML('beforeend', `<b>${sk.name}</b><small>${S.RARITY[sk.rarity].name}</small>`);
      b.addEventListener('click', () => {
        const w = lockerFor ? 'p2' : 'p1'; P[w].skin = sk.id; S.saveProfile(); S.unlockAudio(); S.sfx.select();
        if (partyBots.some(pb => pb.skin === sk.id)) regenBots();
        refresh();
        const slot = lockerFor && W3 ? 1 : 0; joinBounce[slot] = 1;
      });
      grid.appendChild(b);
    }
  }
  for (const b of grid.children) b.classList.toggle('on', b.dataset.skin === P[who].skin);
}
// key mapping: click a key, press the new one
let listening = null;
function renderKeys() {
  for (let i = 0; i < 2; i++) {
    const el = $(i ? 'keysP2' : 'keysP1'); if (!el) continue;
    el.innerHTML = '';
    const h = document.createElement('h4'); h.textContent = (i ? (P.p2.name || 'NOX') : (P.p1.name || 'SOL')) + ' · keyboard'; el.appendChild(h);
    const dl = document.createElement('dl');
    for (const a of S.ACTIONS) {
      const dt = document.createElement('dt'); dt.textContent = a.name + (i === 0 && a.id === 'fire' ? ' (or left mouse)' : i === 0 && a.id === 'dash' ? ' (or right mouse)' : '');
      const dd = document.createElement('dd'), b = document.createElement('button');
      b.type = 'button'; b.className = 'keybtn'; b.dataset.p = i; b.dataset.a = a.id;
      const on = listening && listening.p === i && listening.a === a.id, codes = S.BIND[i][a.id];
      b.textContent = on ? 'Press a key' : codes.length ? codes.map(S.keyLabel).join(' / ') : 'none';
      if (on) b.classList.add('listen'); else if (!codes.length) b.classList.add('none');
      b.setAttribute('aria-label', `${i ? 'Player 2' : 'Player 1'} ${a.name}: ${b.textContent}. Click to change`);
      b.addEventListener('click', () => { S.sfx.click(); listening = on ? null : { p: i, a: a.id }; renderKeys(); });
      dd.appendChild(b); dl.append(dt, dd);
    }
    el.appendChild(dl);
  }
}
addEventListener('keydown', e => {
  if (!listening) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const { p, a } = listening; listening = null;
  if (e.code === 'Escape') { renderKeys(); return; }
  S.rebind(p, a, e.code === 'Backspace' || e.code === 'Delete' ? null : e.code);
  S.sfx.click(); renderKeys(); refresh();
}, true);
function setTab(t) {
  tab = t; listening = null;
  for (const b of document.querySelectorAll('.lb-tab')) b.classList.toggle('on', b.dataset.tab === t);
  for (const p of document.querySelectorAll('.lb-panel')) p.hidden = p.dataset.pane !== t;
  if (t === 'locker') renderLocker();
  if (t === 'how') renderKeys();
}
function openModes() {
  const grid = $('modeGrid'); grid.innerHTML = '';
  for (const m of S.MODES) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'mcard' + (m.id === P.mode ? ' on' : '');
    const cv = document.createElement('canvas'); b.appendChild(cv);
    b.insertAdjacentHTML('beforeend', `<b>${m.name}</b><span>${m.tag}</span><em>${m.meta.join(' · ')}</em>`);
    b.addEventListener('click', () => { P.mode = m.id; S.saveProfile(); S.sfx.select(); $('modeSelect').hidden = true; refresh(); });
    grid.appendChild(b);
  }
  $('modeSelect').hidden = false;
  requestAnimationFrame(() => { let i = 0; for (const b of grid.children) drawArt(b.querySelector('canvas'), S.MODES[i++].id); });
}

// ----------------------------------------------------------------------
//  online pane
// ----------------------------------------------------------------------
function renderOnline() {
  if (!NET) return;
  const role = NET.role, joined = netClient();
  $('onDot').hidden = !(role === 'host' ? NET.list().length : joined);
  $('onIdle').hidden = !!role;
  $('onLeave').hidden = !role;
  $('onHostBox').hidden = role !== 'host';
  $('onClientBox').hidden = !(role === 'client' && $('onReplyOut').value && !joined);
  $('onStatus').textContent = NET.status || (role ? '' : 'Play with friends on other devices. One of you hosts, everyone else joins.');
  $('onError').hidden = !NET.error; $('onError').textContent = NET.error || '';
  if (role === 'host') {
    $('onRoomWrap').hidden = !NET.code; $('onRoomCode').textContent = NET.code || '';
    $('onRoomNote').textContent = NET.code ? 'Friends open this same page, go to Online and type the code under Join a game.'
      : NET.roomAvailable === false ? 'Room codes need the published page. Here, invite friends with a code below.' : 'Getting a room code…';
    if (NET.roomAvailable === false) $('onManual').open = true;
  }
  if (!NET.supported) { $('onHost').disabled = $('onJoin').disabled = $('onAnswer').disabled = true; $('onStatus').textContent = 'This browser cannot connect to other players.'; }
  const list = $('onList'); list.innerHTML = '';
  const add = (name, me, note) => { const li = document.createElement('li'); li.textContent = name + (note ? ' · ' + note : ''); if (me) li.className = 'me'; list.appendChild(li); };
  if (role === 'host') { add(P.p1.name || 'SOL', true, 'host'); for (const x of NET.list()) add(x.name, false); }
  else if (joined && NET.lobby) { add(NET.lobby.host.name, false, 'host'); for (const x of NET.lobby.list) add(x.id === NET.me ? (P.p1.name || 'SOL') : x.name, x.id === NET.me); }
}
const copy = async (el, btn) => { try { await navigator.clipboard.writeText(el.value); btn.textContent = 'Copied'; } catch (e) { el.select(); btn.textContent = 'Select and copy'; } setTimeout(() => { btn.textContent = btn.dataset.label; }, 1600); };
const guard = async (fn) => { try { await fn(); } catch (e) { if (!NET.error) { NET.error = e && e.message && e.message.length < 120 ? e.message : 'That did not work. Try again'; NET.emit(); } } };
function wireOnline() {
  if (!NET) return;
  NET.on(() => { if (S.current === 'lobby') refresh(); else renderOnline(); });
  for (const id of ['onCopy', 'onCopyReply']) $(id).dataset.label = $(id).textContent;
  $('onHost').addEventListener('click', () => guard(async () => { S.unlockAudio(); S.sfx.select(); $('onInviteOut').value = ''; await NET.host(); }));
  $('onJoin').addEventListener('click', () => guard(async () => { S.unlockAudio(); S.sfx.select(); $('onReplyOut').value = ''; await NET.joinRoom($('onCode').value); }));
  $('onCode').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') $('onJoin').click(); });
  for (const id of ['onInvite', 'onReply']) $(id).addEventListener('keydown', e => e.stopPropagation());
  $('onAnswer').addEventListener('click', () => guard(async () => { S.unlockAudio(); $('onReplyOut').value = await NET.answerInvite($('onInvite').value); renderOnline(); }));
  $('onMakeInvite').addEventListener('click', () => guard(async () => { const c = await NET.invite(); $('onInviteOut').value = c; $('onInviteOut').hidden = false; $('onCopy').hidden = false; }));
  $('onCopy').addEventListener('click', () => copy($('onInviteOut'), $('onCopy')));
  $('onCopyReply').addEventListener('click', () => copy($('onReplyOut'), $('onCopyReply')));
  $('onAccept').addEventListener('click', () => guard(async () => { await NET.acceptReply($('onReply').value); $('onReply').value = ''; }));
  $('onLeave').addEventListener('click', () => { NET.leave(); $('onReplyOut').value = ''; $('onInviteOut').value = ''; $('onInviteOut').hidden = $('onCopy').hidden = true; refresh(); });
}

// ----------------------------------------------------------------------
//  matchmaking and launch
// ----------------------------------------------------------------------
function launchCfg() {
  const m = S.mode(P.mode); const mem = partyMembers();
  const humans = mem.filter(x => x.kind === 'p1' || x.kind === 'p2').map(x => ({ name: x.name, skin: x.skin, idx: x.kind === 'p1' ? 0 : 1 }));
  const remotes = netHost() && m.app === 'royale' ? NET.list().map(x => ({ name: x.name, skin: x.skin, netId: x.id })) : [];
  return { mode: m.id, teamSize: m.party ? Math.max(P.teamSize, humans.length) : (m.fixedParty || 1), skill: P.bots, humans, remotes, net: remotes.length ? 'host' : null,
    partyBots: mem.filter(x => x.kind === 'bot').map(x => ({ name: x.name, skin: x.skin })), players: m.id === 'hide' ? Math.max(P.hidePlayers, humans.length + 1) : m.players, seeker: P.seeker };
}
function play() {
  if (!$('matchmaking').hidden || !$('modeSelect').hidden || $('playBtn').disabled) return;
  const m = S.mode(P.mode); S.unlockAudio();
  if (m.app === 'duel') { S.sfx.select(); setTimeout(() => S.switchTo('duel'), 0); return; }
  if (!S.gl()) return;
  const cfg = launchCfg();
  const others = S.botNames(cfg.players, cfg.partyBots.map(b => b.name));
  cfg.otherNames = others;
  $('mmMode').textContent = m.name; $('mmList').innerHTML = ''; $('matchmaking').hidden = false;
  S.sfx.whoosh();
  const names = [...cfg.humans.map(h => h.name), ...cfg.remotes.map(h => h.name), ...cfg.partyBots.map(b => b.name)];
  const total = cfg.players; let have = Math.min(total, names.length);
  const show = () => { $('mmCount').textContent = `${have} / ${total} players`; };
  for (const n of names) { const li = document.createElement('li'); li.textContent = n; $('mmList').appendChild(li); }
  show();
  let k = 0; const step = Math.max(14, 1300 / Math.max(1, total - have));
  const tick = () => {
    if (have < total) {
      for (let j = Math.min(total - have, Math.ceil(total / 90)); j > 0; j--) { have++; const li = document.createElement('li'); li.textContent = others[k++] || 'Bot'; $('mmList').appendChild(li); }
      while ($('mmList').children.length > 24) $('mmList').firstChild.remove();
      show(); if (total <= 20 || have % 4 === 0) S.sfx.pickup(have % 24); mmTimer = setTimeout(tick, step);
    }
    else { $('mmCount').textContent = 'Match found'; S.sfx.beep(true); mmTimer = setTimeout(() => { mmTimer = null; $('matchmaking').hidden = true; S.switchTo(m.app, cfg); }, 420); }
  };
  mmTimer = setTimeout(tick, 300);
}
function cancelMM() { if (mmTimer) { clearTimeout(mmTimer); mmTimer = null; } $('matchmaking').hidden = true; }

// ----------------------------------------------------------------------
//  wiring
// ----------------------------------------------------------------------
let wired = false;
function wire() {
  if (wired) return; wired = true;
  $('keysReset').addEventListener('click', () => { S.sfx.click(); listening = null; S.resetBinds(); renderKeys(); refresh(); });
  for (const b of document.querySelectorAll('.lb-tab')) b.addEventListener('click', () => { S.unlockAudio(); S.sfx.click(); setTab(b.dataset.tab); });
  $('changeMode').addEventListener('click', () => { S.unlockAudio(); S.sfx.click(); openModes(); });
  $('closeModes').addEventListener('click', () => { $('modeSelect').hidden = true; });
  $('modeSelect').addEventListener('click', e => { if (e.target.id === 'modeSelect') $('modeSelect').hidden = true; });
  $('playBtn').addEventListener('click', play);
  $('lbSound').addEventListener('click', () => { S.unlockAudio(); S.setMuted(!S.muted); });
  $('matchmaking').addEventListener('click', cancelMM);
  wireOnline();
}

let t0 = 0;
S.apps.lobby = {
  enter() {
    wire(); build3D(); cancelMM(); $('modeSelect').hidden = true;
    if (S.mode(P.mode).id === 'duel' && false) P.mode = 'royale';
    setTab(tab); refresh(); S.resize();
  },
  exit() { cancelMM(); $('modeSelect').hidden = true; const g = S.ui; if (g) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height); } },
  onResize() { if (S.current === 'lobby') { drawArt($('modeArt'), S.mode(P.mode).id); } },
  onKey(code) {
    if (code === 'Escape') { if (!$('matchmaking').hidden) cancelMM(); else if (!$('modeSelect').hidden) $('modeSelect').hidden = true; else if (tab !== 'play') setTab('play'); return; }
    if (code === 'Enter' || code === 'NumpadEnter') { play(); return; }
    if (S.BIND[1].fire.includes(code) && !P.p2Joined && S.mode(P.mode).id !== 'duel') { join2(); return; }
    if (code === 'KeyM') S.setMuted(!S.muted);
  },
  frame(dt) {
    t0 += dt;
    // gamepads: start or A on player one's pad plays, A on a second pad joins
    if (S.padTapped[0].has(9) || S.padTapped[0].has(0)) play();
    if (S.padTapped[1].has(0) || S.padTapped[1].has(9)) { if (!P.p2Joined) join2(); else play(); }
    if (navigator.getGamepads && Array.from(navigator.getGamepads()).filter(Boolean).length >= 2 && !P.p2Joined && S.padTapped[1].size) join2();
    if (W3) frame3D(dt, t0); else frame2D();
  },
};
})();
