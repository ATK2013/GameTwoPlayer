// SHED lobby: 3D party stage, mode picker, locker, party bar, matchmaking.
(() => {
'use strict';
const S = window.SHED;
const $ = id => document.getElementById(id);

// ----------------------------------------------------------------------
//  modes
// ----------------------------------------------------------------------
S.MODES = [
  { id: 'royale', goo: 1, app: 'royale', family: 'Battle royale', name: 'Battle Royale', party: true, players: 250,
    tag: 'Two hundred and fifty blobs ride the comet over a colossal map with a supermassive black hole at its heart. Drop anywhere, slingshot between landmarks, loot guns and be the last party standing.',
    meta: ['250 players', 'Solo to squads of 7', '15 to 18 min'] },
  { id: 'bullet', goo: 0.5, app: 'royale', family: 'Battle royale', name: 'Bullet Royale', party: true, players: 15,
    tag: 'Royale on fast forward. Smaller map, quicker zone, everyone lands with an Epic gun.',
    meta: ['15 players', 'Epic start', '2 to 3 min'] },
  { id: 'lance', goo: 0.6, app: 'royale', family: 'Battle royale', name: 'Lance Only', party: true, players: 15,
    tag: 'Railguns and nothing else. Everyone starts light, so every shot you land nearly ends someone.',
    meta: ['15 players', 'Railguns only', '4 min'] },
  { id: 'wander', goo: 0.7, app: 'royale', family: 'Battle royale', name: 'Wandering Hole', party: true, players: 15,
    tag: 'The black hole will not sit still. It drifts across the map eating everything in its way, and Singularity guns are everywhere.',
    meta: ['15 players', 'Moving hole', '6 min'] },
  { id: 'rumble', goo: 0.4, app: 'royale', family: 'Team battle', name: 'Horizon Rumble', party: false, fixedParty: 7, players: 14,
    tag: 'Seven against seven around a hungry black hole. Respawn in four seconds. First team to 30 pops wins.',
    meta: ['7 v 7', 'Respawns', 'First to 30'] },
  { id: 'gorge', goo: 0.35, app: 'royale', family: 'Free for all', name: 'Gorge', party: false, players: 12,
    tag: 'Mass rains from the sky for three minutes. Eat, shoot, engulf. Whoever is biggest when time runs out wins.',
    meta: ['12 players', 'Respawns', '3 min'] },
  { id: 'bomb', goo: 0.4, app: 'royale', family: 'Party chaos', name: 'Blob Bomb', party: false, players: 12,
    tag: 'Hot potato with guns. One blob carries a bomb on a burning fuse. Touch or shoot someone to hand it over, and never straight back. When the fuse runs out, the carrier goes up with everyone near it.',
    meta: ['12 players', 'Pass the bomb', 'Last one standing'] },
  { id: 'crown', goo: 0.4, app: 'royale', family: 'Party chaos', name: 'Crown Rush', party: false, players: 12,
    tag: 'One crown, twelve blobs. Grab it and every second you hold it scores, but it slows you down and everyone can see where you are. Pop the king and the crown hits the floor.',
    meta: ['12 players', 'Respawns', 'First to 45 seconds'] },
  { id: 'meteor', goo: 0.45, app: 'royale', family: 'Party chaos', name: 'Meteor Mayhem', party: false, players: 16,
    tag: 'The sky is falling and it is speeding up. Red circles show where each rock lands. Every meteor drops mass, so the brave get big. Last blob standing wins.',
    meta: ['16 players', 'Dodge and fight', '4 min'] },
  { id: 'ball', goo: 0.4, app: 'royale', family: 'Team battle', name: 'Blob Ball', party: false, fixedParty: 4, players: 8, isNew: true,
    tag: 'Four a side, one giant ball, two goals. Shove it, dash into it or shoot it, because every shot pushes the ball. Guns still pop people, but they barely sting.',
    meta: ['4 v 4', 'First to 5 goals', 'Respawns'] },
  { id: 'jugg', goo: 0.4, app: 'royale', family: 'Free for all', name: 'Juggernaut', party: false, players: 12, isNew: true,
    tag: 'One blob becomes a huge, armoured Juggernaut that hits harder and only scores by popping people. Pop the Juggernaut and you become it.',
    meta: ['12 players', 'First to 12', 'Respawns'] },
  { id: 'hill', goo: 0.4, app: 'royale', family: 'Free for all', name: 'King of the Hill', party: false, players: 12, isNew: true,
    tag: 'A glowing ring on the floor scores a point every second for whoever stands in it alone. Crowd in and only the biggest blob inside scores, at half speed. Every 35 seconds it jumps somewhere new.',
    meta: ['12 players', 'First to 45 seconds', 'Moving hill'] },
  { id: 'gungame', goo: 0.45, app: 'royale', family: 'Free for all', name: 'Gun Game', party: false, players: 12, isNew: true,
    tag: 'No loot. Every pop swaps your gun for the next one on an eight-gun ladder, ending on the Mythic Event Horizon. A dash ram or ground pound knocks your victim down a level.',
    meta: ['12 players', '8 gun ladder', 'Respawns'] },
  { id: 'bounty', goo: 0.4, app: 'royale', family: 'Free for all', name: 'Bounty Hunt', party: false, players: 14, isNew: true,
    tag: 'Everyone is handed a secret target. Pop yours for three points and get a new one; anyone else is worth one. Somebody is hunting you too.',
    meta: ['14 players', 'First to 30', 'Respawns'] },
  { id: 'infect', goo: 0.45, app: 'royale', family: 'Party chaos', name: 'Infection', party: false, players: 16, isNew: true,
    tag: 'Seven seconds in, a couple of blobs turn into fast, gunless zombies. Every survivor they touch joins the horde. Last out the clock to win, or help the horde take everyone.',
    meta: ['16 players', 'Survive 2.5 min', 'Zombies'] },
  { id: 'sumo', goo: 0.4, app: 'royale', family: 'Party chaos', name: 'Horizon Sumo', party: false, players: 10, isNew: true,
    tag: 'A small platform floating over the void, with a black hole growing in the middle. Damage barely dents you but sends you flying further. Three lives each; fall off and you lose one.',
    meta: ['10 players', '3 lives', 'Ring out'] },
  { id: 'oneshot', goo: 0.45, app: 'royale', family: 'Party chaos', name: 'One Shot', party: false, players: 10, isNew: true,
    tag: 'Free railguns, and every hit pops. So does every dash ram. Three lives each, no loot, no second chances. Last blob with a life left wins.',
    meta: ['10 players', '3 lives', 'Railguns'] },
  { id: 'hide', goo: 0.3, app: 'hide', family: 'First person', name: 'Hide & Seek', party: false, players: 6,
    tag: 'A dark maze under a black hole sky. One seeker has the only gun. Everyone else runs, hides and drops decoys until the timer ends.',
    meta: ['4 to 8 players', 'First person', '2.5 min rounds'] },
  { id: 'duel', goo: 0.2, app: 'duel', family: 'Classic', name: 'Classic Duel', party: false, players: 2,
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
const lerp = (a, b, k) => a + (b - a) * k;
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
  } else if (id === 'bomb') {
    // blobs scatter from the one holding the bomb
    g.fillStyle = 'rgba(255,90,61,0.1)'; g.fillRect(0, 0, w, h);
    const bx = w * 0.5, by = h * 0.62, R = h * 0.13;
    for (let i = 0; i < 3; i++) { g.strokeStyle = `rgba(255,90,61,${0.5 - i * 0.14})`; g.lineWidth = 2; g.beginPath(); g.ellipse(bx, by + R * 0.6, R * (1.8 + i * 0.9), R * (0.6 + i * 0.3), 0, 0, 6.283); g.stroke(); }
    blob(bx, by, R, r.pick(skins));
    const oy = by - R * 2.1; g.fillStyle = '#1a1424'; g.beginPath(); g.arc(bx, oy, R * 0.75, 0, 6.283); g.fill(); g.fillStyle = 'rgba(255,255,255,0.4)'; g.beginPath(); g.arc(bx - R * 0.25, oy - R * 0.25, R * 0.18, 0, 6.283); g.fill();
    g.strokeStyle = '#d9b27a'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(bx + R * 0.2, oy - R * 0.7); g.quadraticCurveTo(bx + R * 0.6, oy - R * 1.2, bx + R * 0.4, oy - R * 1.4); g.stroke();
    const sp = g.createRadialGradient(bx + R * 0.4, oy - R * 1.4, 0, bx + R * 0.4, oy - R * 1.4, R * 0.6); sp.addColorStop(0, '#fff3c0'); sp.addColorStop(0.4, 'rgba(255,160,60,0.8)'); sp.addColorStop(1, 'rgba(255,90,61,0)'); g.fillStyle = sp; g.beginPath(); g.arc(bx + R * 0.4, oy - R * 1.4, R * 0.6, 0, 6.283); g.fill();
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + 0.3, d = R * r.range(2.6, 3.6); const x = bx + Math.cos(a) * d * 1.6, y = by + Math.sin(a) * d * 0.55; blob(x, y, R * 0.5, r.pick(skins)); g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - Math.cos(a) * R * 0.7, y - Math.sin(a) * R * 0.3); g.lineTo(x - Math.cos(a) * R * 1.4, y - Math.sin(a) * R * 0.6); g.stroke(); }
    g.font = `900 ${Math.round(h * 0.12)}px Unbounded, sans-serif`; g.textAlign = 'center'; g.fillStyle = '#ff5a3d'; g.fillText('0:03', w * 0.84, h * 0.22);
  } else if (id === 'crown') {
    const bx = w * 0.5, by = h * 0.66, R = h * 0.16;
    const beam = g.createLinearGradient(0, 0, 0, by); beam.addColorStop(0, 'rgba(255,194,61,0)'); beam.addColorStop(1, 'rgba(255,194,61,0.28)'); g.fillStyle = beam; g.fillRect(bx - R * 0.9, 0, R * 1.8, by);
    blob(bx, by, R, r.pick(skins));
    const cy = by - R * 1.55, cw = R * 1.1; g.fillStyle = '#ffc23d'; g.beginPath(); g.moveTo(bx - cw, cy + R * 0.35); g.lineTo(bx - cw, cy - R * 0.25); g.lineTo(bx - cw * 0.5, cy + R * 0.05); g.lineTo(bx, cy - R * 0.45); g.lineTo(bx + cw * 0.5, cy + R * 0.05); g.lineTo(bx + cw, cy - R * 0.25); g.lineTo(bx + cw, cy + R * 0.35); g.closePath(); g.fill();
    g.fillStyle = '#ff3d6e'; g.beginPath(); g.arc(bx, cy + R * 0.12, R * 0.12, 0, 6.283); g.fill();
    for (let i = 0; i < 7; i++) { const a = r.range(0, 6.283), d = r.range(R * 2.4, w * 0.45); blob(bx + Math.cos(a) * d, by + Math.sin(a) * d * 0.35, r.range(4, 8), r.pick(skins), false); }
    g.font = `900 ${Math.round(h * 0.12)}px Unbounded, sans-serif`; g.textAlign = 'left'; g.fillStyle = '#ffc23d'; g.fillText('47 / 60', w * 0.06, h * 0.2);
  } else if (id === 'meteor') {
    g.fillStyle = 'rgba(255,122,47,0.08)'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5; i++) {
      const tx = r.range(w * 0.1, w * 0.9), ty = r.range(h * 0.55, h * 0.9), rr = r.range(h * 0.06, h * 0.11), k = r.range(0.2, 0.95);
      g.strokeStyle = 'rgba(255,61,61,0.85)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(tx, ty, rr * 1.6, rr * 0.55, 0, 0, 6.283); g.stroke();
      g.fillStyle = 'rgba(255,122,47,0.25)'; g.beginPath(); g.ellipse(tx, ty, rr * 1.6 * k, rr * 0.55 * k, 0, 0, 6.283); g.fill();
      const mx = tx + (1 - k) * h * 0.5, my = ty - (1 - k) * h * 0.9;
      const tr = g.createLinearGradient(mx, my, mx + h * 0.35, my - h * 0.6); tr.addColorStop(0, 'rgba(255,200,120,0.9)'); tr.addColorStop(1, 'rgba(255,90,40,0)');
      g.strokeStyle = tr; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(mx, my); g.lineTo(mx + h * 0.35, my - h * 0.6); g.stroke();
      g.fillStyle = '#ffe08a'; g.beginPath(); g.arc(mx, my, 4.5, 0, 6.283); g.fill();
    }
    for (let i = 0; i < 6; i++) blob(r.range(w * 0.1, w * 0.9), r.range(h * 0.5, h * 0.92), r.range(4, 7), r.pick(skins), false);
  } else if (id === 'ball') {
    // a pitch: halfway line, two goals and the ball flying in
    g.fillStyle = '#1b2a2a'; g.fillRect(0, 0, w, h);
    g.save(); g.beginPath(); g.ellipse(w * 0.5, h * 0.56, w * 0.46, h * 0.38, 0, 0, 6.283); g.fillStyle = '#1e3a34'; g.fill(); g.clip();
    for (let x = 0; x < w; x += 22) { g.fillStyle = (x / 22) % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)'; g.fillRect(x, 0, 22, h); } g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(w * 0.5, h * 0.2); g.lineTo(w * 0.5, h * 0.93); g.stroke(); g.beginPath(); g.ellipse(w * 0.5, h * 0.56, h * 0.13, h * 0.08, 0, 0, 6.283); g.stroke();
    for (const [gx, gc] of [[w * 0.12, '#4da3ff'], [w * 0.88, '#ff5a6e']]) { g.strokeStyle = gc; g.lineWidth = 3; g.beginPath(); g.ellipse(gx, h * 0.56, h * 0.12, h * 0.07, 0, 0, 6.283); g.stroke(); g.fillStyle = S.rgba(gc, 0.25); g.fill(); g.fillStyle = '#fff'; for (const s2 of [-1, 1]) g.fillRect(gx - 2, h * 0.56 + s2 * h * 0.07 - h * 0.18, 4, h * 0.18); g.fillRect(gx - 2, h * 0.56 - h * 0.25, 4, h * 0.18); }
    for (let i = 0; i < 4; i++) blob(r.range(w * 0.2, w * 0.45), r.range(h * 0.35, h * 0.85), r.range(5, 7), '#4da3ff', false);
    for (let i = 0; i < 4; i++) blob(r.range(w * 0.55, w * 0.8), r.range(h * 0.35, h * 0.85), r.range(5, 7), '#ff5a6e', false);
    const bx = w * 0.7, by = h * 0.45, br = h * 0.11;
    g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 3; g.beginPath(); g.moveTo(bx - br * 3, by + br * 0.8); g.lineTo(bx - br, by + br * 0.2); g.stroke();
    g.fillStyle = '#f4f0ff'; g.beginPath(); g.arc(bx, by, br, 0, 6.283); g.fill(); g.fillStyle = '#2a2140'; for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.4; g.beginPath(); g.arc(bx + Math.cos(a) * br * 0.5, by + Math.sin(a) * br * 0.5, br * 0.25, 0, 6.283); g.fill(); }
  } else if (id === 'jugg') {
    g.fillStyle = 'rgba(255,61,110,0.08)'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + 0.3, d = h * 0.38; const x = w * 0.5 + Math.cos(a) * d * 1.5, y = h * 0.58 + Math.sin(a) * d * 0.7; blob(x, y, r.range(6, 9), r.pick(skins), true); g.strokeStyle = 'rgba(255,240,200,0.6)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(lerp(x, w * 0.5, 0.45), lerp(y, h * 0.58, 0.45)); g.stroke(); }
    g.strokeStyle = '#ff3d6e'; g.lineWidth = 3; g.beginPath(); g.ellipse(w * 0.5, h * 0.74, h * 0.34, h * 0.09, 0, 0, 6.283); g.stroke();
    blob(w * 0.5, h * 0.55, h * 0.26, '#ff3d6e', true);
    g.fillStyle = '#ffe08a'; for (let k = -2; k <= 2; k++) { const x = w * 0.5 + k * h * 0.08; g.beginPath(); g.moveTo(x - h * 0.035, h * 0.3); g.lineTo(x, h * 0.2 - Math.abs(k) * 0); g.lineTo(x + h * 0.035, h * 0.3); g.closePath(); g.fill(); }
  } else if (id === 'hill') {
    g.save(); g.beginPath(); g.ellipse(w * 0.5, h * 0.6, w * 0.45, h * 0.34, 0, 0, 6.283); g.fillStyle = '#1e1832'; g.fill(); g.restore();
    const bm = g.createLinearGradient(0, 0, 0, h * 0.7); bm.addColorStop(0, 'rgba(77,255,210,0)'); bm.addColorStop(1, 'rgba(77,255,210,0.3)'); g.fillStyle = bm; g.beginPath(); g.moveTo(w * 0.46, 0); g.lineTo(w * 0.54, 0); g.lineTo(w * 0.66, h * 0.66); g.lineTo(w * 0.34, h * 0.66); g.closePath(); g.fill();
    g.strokeStyle = '#4dffd2'; g.lineWidth = 3; g.beginPath(); g.ellipse(w * 0.5, h * 0.66, w * 0.18, h * 0.12, 0, 0, 6.283); g.stroke(); g.fillStyle = 'rgba(77,255,210,0.16)'; g.fill();
    blob(w * 0.5, h * 0.62, h * 0.12, r.pick(skins), true);
    for (let i = 0; i < 6; i++) blob(r.pick([r.range(w * 0.08, w * 0.28), r.range(w * 0.72, w * 0.92)]), r.range(h * 0.45, h * 0.9), r.range(4, 7), r.pick(skins), false);
    g.font = `900 ${Math.round(h * 0.13)}px Unbounded, sans-serif`; g.textAlign = 'center'; g.fillStyle = '#4dffd2'; g.fillText('38s', w * 0.5, h * 0.36);
  } else if (id === 'gungame') {
    const guns = ['pebbler', 'spray', 'scatter', 'leech', 'lobber', 'lance', 'singularity', 'horizon'];
    const cols = ['#cfc6e6', '#4da3ff', '#4da3ff', '#b06bff', '#b06bff', '#ffc23d', '#ffc23d', '#ff3d6e'];
    guns.forEach((id2, i) => { const x = w * 0.1 + i * w * 0.115, y = h * 0.78 - i * h * 0.075; g.fillStyle = S.rgba(cols[i], 0.2); g.fillRect(x - 2, y - 2, w * 0.1, h * 0.14); g.strokeStyle = cols[i]; g.lineWidth = 2; g.strokeRect(x - 2, y - 2, w * 0.1, h * 0.14); g.fillStyle = cols[i]; g.font = `800 ${Math.round(h * 0.07)}px Unbounded, sans-serif`; g.textAlign = 'center'; g.fillText(String(i + 1), x + w * 0.048, y + h * 0.095); });
    blob(w * 0.86, h * 0.2, h * 0.1, '#ff3d6e', true);
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.setLineDash([3, 4]); g.lineWidth = 2; g.beginPath(); g.moveTo(w * 0.12, h * 0.7); g.lineTo(w * 0.8, h * 0.22); g.stroke(); g.setLineDash([]);
  } else if (id === 'bounty') {
    g.fillStyle = 'rgba(255,177,59,0.07)'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) blob(r.range(w * 0.1, w * 0.9), r.range(h * 0.35, h * 0.9), r.range(4, 7), r.pick(skins), false);
    const tx = w * 0.62, ty = h * 0.55; blob(tx, ty, h * 0.11, r.pick(skins), true);
    g.strokeStyle = '#ffb13b'; g.lineWidth = 2.5; g.beginPath(); g.arc(tx, ty, h * 0.2, 0, 6.283); g.stroke(); g.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(tx + dx * h * 0.14, ty + dy * h * 0.14); g.lineTo(tx + dx * h * 0.28, ty + dy * h * 0.28); } g.stroke();
    g.font = `900 ${Math.round(h * 0.11)}px Unbounded, sans-serif`; g.textAlign = 'center'; g.fillStyle = '#ffb13b'; g.fillText('+3', tx, ty - h * 0.26);
    blob(w * 0.2, h * 0.7, h * 0.09, r.pick(skins), true);
  } else if (id === 'infect') {
    g.fillStyle = 'rgba(125,255,77,0.07)'; g.fillRect(0, 0, w, h);
    const fog = g.createRadialGradient(w * 0.3, h * 0.7, 4, w * 0.3, h * 0.7, h * 0.7); fog.addColorStop(0, 'rgba(125,255,77,0.35)'); fog.addColorStop(1, 'rgba(125,255,77,0)'); g.fillStyle = fog; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5; i++) blob(r.range(w * 0.08, w * 0.42), r.range(h * 0.45, h * 0.9), r.range(6, 9), '#5fbf3a', true);
    for (let i = 0; i < 4; i++) blob(r.range(w * 0.58, w * 0.92), r.range(h * 0.3, h * 0.8), r.range(5, 8), r.pick(skins), true);
    g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 1.5; for (let i = 0; i < 4; i++) { const y = r.range(h * 0.35, h * 0.8); g.beginPath(); g.moveTo(w * 0.9, y); g.lineTo(w * 0.55, y + r.range(-10, 10)); g.stroke(); }
    g.font = `900 ${Math.round(h * 0.12)}px Unbounded, sans-serif`; g.textAlign = 'left'; g.fillStyle = '#7dff4d'; g.fillText('0:42', w * 0.06, h * 0.22);
  } else if (id === 'sumo') {
    g.fillStyle = '#05030a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,255,255,${r.range(0.2, 0.7).toFixed(2)})`; g.fillRect(r.range(0, w), r.range(0, h), 1.2, 1.2); }
    g.fillStyle = '#231b3a'; g.beginPath(); g.ellipse(w * 0.5, h * 0.6, w * 0.34, h * 0.22, 0, 0, 6.283); g.fill();
    g.fillStyle = '#150f26'; g.beginPath(); g.ellipse(w * 0.5, h * 0.64, w * 0.34, h * 0.22, 0, 0, Math.PI); g.fill();
    g.strokeStyle = '#ff9bd2'; g.lineWidth = 2.5; g.beginPath(); g.ellipse(w * 0.5, h * 0.6, w * 0.34, h * 0.22, 0, 0, 6.283); g.stroke();
    hole(w * 0.5, h * 0.6, h * 0.06);
    for (let i = 0; i < 4; i++) blob(r.range(w * 0.28, w * 0.72), r.range(h * 0.5, h * 0.72), r.range(5, 7), r.pick(skins), false);
    blob(w * 0.9, h * 0.35, h * 0.08, r.pick(skins), true);
    g.strokeStyle = 'rgba(255,155,210,0.6)'; g.setLineDash([3, 4]); g.lineWidth = 2; g.beginPath(); g.moveTo(w * 0.7, h * 0.58); g.quadraticCurveTo(w * 0.84, h * 0.3, w * 0.9, h * 0.35); g.stroke(); g.setLineDash([]);
    g.font = `900 ${Math.round(h * 0.11)}px Unbounded, sans-serif`; g.textAlign = 'center'; g.fillStyle = '#ff9bd2'; g.fillText('187%', w * 0.9, h * 0.2);
  } else if (id === 'oneshot') {
    g.fillStyle = 'rgba(191,228,255,0.05)'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) { const y1 = r.range(h * 0.25, h * 0.85), y2 = r.range(h * 0.25, h * 0.85); g.strokeStyle = 'rgba(191,228,255,0.85)'; g.lineWidth = 2.5; g.shadowColor = '#bfe4ff'; g.shadowBlur = 10; g.beginPath(); g.moveTo(0, y1); g.lineTo(w, y2); g.stroke(); g.shadowBlur = 0; }
    for (let i = 0; i < 6; i++) blob(r.range(w * 0.1, w * 0.9), r.range(h * 0.3, h * 0.88), r.range(5, 7), r.pick(skins), true);
    g.font = `900 ${Math.round(h * 0.12)}px Unbounded, sans-serif`; g.textAlign = 'left'; g.fillStyle = '#ff4f6e'; g.fillText('♥♥♡', w * 0.06, h * 0.2);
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
let preview = null; // a skin being tried on in the locker
const skinFor = who => (preview && tab === 'locker' && (lockerFor ? 'p2' : 'p1') === who ? preview : P[who].skin);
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
    return [{ kind: 'net', name: L.host.name, skin: L.host.skin, note: 'Host' }, ...L.list.map(x => x.id === NET.me ? { kind: 'p1', name: P.p1.name || 'SOL', skin: skinFor('p1'), title: P.p1.title } : { kind: 'net', name: x.name, skin: x.skin, note: 'Online' })];
  }
  const out = [{ kind: 'p1', name: P.p1.name || 'SOL', skin: skinFor('p1'), title: P.p1.title }];
  if (P.p2Joined || m.id === 'duel') out.push({ kind: 'p2', name: P.p2.name || 'NOX', skin: skinFor('p2'), title: P.p2.title });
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
    else if (mm.title) { g.font = `700 ${fs - 3}px Manrope, sans-serif`; g.fillStyle = col; g.fillText(mm.title, sx, sy + fs * 1.35); }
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
  const m = shownMode(); updateDailyDot();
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
  updateGoo(); renderParty(); if (tab === 'locker') renderLocker(); if (tab === 'molt') renderMolt(); syncBlobs(); renderOnline();
  if (netHost()) NET.syncLobby();
}
function renderParty() {
  const bar = $('partyBar'); bar.innerHTML = '';
  const mem = partyMembers(); const m = S.mode(P.mode);
  mem.forEach((p, i) => {
    const c = document.createElement('div'); c.className = 'pcard ' + p.kind;
    const cv = document.createElement('canvas'); thumbInto(cv, p.skin, 40); c.appendChild(cv);
    if (p.kind === 'bot') {
      c.insertAdjacentHTML('beforeend', `<b style="font:800 13px var(--f-display)">${p.name}</b><small>Bot · fills slot ${i + 1}</small>`);
    } else if (p.kind === 'net') {
      const b = document.createElement('b'); b.style.font = '800 13px var(--f-display)'; b.textContent = p.name;
      const sm = document.createElement('small'); sm.textContent = p.note || 'Online';
      c.append(b, sm);
    } else {
      const who = p.kind === 'p1' ? 'p1' : 'p2';
      const inp = document.createElement('input'); inp.maxLength = 24; inp.value = P[who].name; inp.setAttribute('aria-label', (who === 'p1' ? 'Player 1' : 'Player 2') + ' name');
      inp.addEventListener('input', () => {
        const v = inp.value.trim(), other = who === 'p1' ? 'p2' : 'p1';
        // the reserved name needs the owner key, and only one player may have it
        if (S.isReserved(v) && !(S.owner.ok && !S.isReserved(P[other].name))) { askOwner(who, inp, v); return; }
        P[who].name = v || (who === 'p1' ? 'SOL' : 'NOX'); S.saveProfile();
      });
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
// ----------------------------------------------------------------------
//  skin portraits: rendered a few per frame so opening the locker never stalls
// ----------------------------------------------------------------------
const thumbQ = [];
function thumbInto(cv, id, size) {
  const sk = S.skin(id);
  if (!S.gl() || S.skinThumbCached(id)) { S.skinThumb(cv, sk, size); return; }
  S.skinSwatch(cv, sk, size); thumbQ.push({ cv, id, size });
}
function pumpThumbs() {
  for (let n = 0; n < 3 && thumbQ.length; n++) { const q = thumbQ.shift(); if (q.cv.isConnected) S.skinThumb(q.cv, S.skin(q.id), q.size); else if (!S.skinThumbCached(q.id)) S.skinThumbImage(S.skin(q.id)); }
}
const gooIcon = '<i class="goo-ico" aria-hidden="true"></i>';
function updateGoo() { $('gooAmt').textContent = S.fmtGoo(P.goo); const l = $('lockerGoo'); if (l) l.textContent = S.fmtGoo(P.goo); }
const passTier = id => { const i = S.MOLT.tiers.findIndex(t => t.some(r => r && r.skin === id)); return i < 0 ? null : { tier: i + 1, plus: S.MOLT.tiers[i][1] && S.MOLT.tiers[i][1].skin === id }; };

// ----------------------------------------------------------------------
//  locker: equip what you own, buy the rest with Goo, try anything on
// ----------------------------------------------------------------------
let lockerFilter = 'all', toast = '';
const FILTERS = [{ label: 'All', value: 'all' }, { label: 'Owned', value: 'owned' }, { label: 'Shop', value: 'shop' }, { label: 'Molt', value: 'molt' }];
function pickSkin(id) {
  const w = lockerFor ? 'p2' : 'p1'; S.unlockAudio(); toast = '';
  if (S.owns(id)) { P[w].skin = id; preview = null; S.saveProfile(); S.sfx.select(); if (partyBots.some(pb => pb.skin === id)) regenBots(); }
  else { preview = preview === id ? null : id; S.sfx.click(); }
  refresh();
  const slot = lockerFor && W3 ? 1 : 0; joinBounce[slot] = 1;
}
function renderLocker() {
  const sf = $('segLockerFor');
  const opts = [{ label: P.p1.name || 'SOL', value: 0 }]; if (P.p2Joined) opts.push({ label: P.p2.name || 'NOX', value: 1 });
  if (!P.p2Joined) lockerFor = 0;
  seg(sf, opts, lockerFor, v => { lockerFor = v; preview = null; refresh(); });
  const who = lockerFor ? 'p2' : 'p1';
  updateGoo();
  // daily deals
  const row = $('dealRow'); row.innerHTML = '';
  for (const d of S.dailyDeals()) {
    const sk = S.skin(d.id), pr = S.price(d.id), own = S.owns(d.id);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'deal' + (preview === d.id ? ' sel' : '') + (own ? ' owned' : ''); b.style.setProperty('--rc', S.RARITY[sk.rarity].col);
    const cv = document.createElement('canvas'); thumbInto(cv, d.id, 56); b.appendChild(cv);
    const tx = document.createElement('div'); tx.innerHTML = `<b></b><small>${S.RARITY[sk.rarity].name}</small><span class="price">${own ? 'Owned' : `${gooIcon}${S.fmtGoo(pr.now)} <s>${S.fmtGoo(pr.full)}</s>`}</span>`;
    tx.querySelector('b').textContent = sk.name; b.appendChild(tx);
    if (!own) b.insertAdjacentHTML('beforeend', `<em>−${Math.round(d.off * 100)}%</em>`);
    b.addEventListener('click', () => pickSkin(d.id)); row.appendChild(b);
  }
  const ms = S.nextDealIn(); $('dealTimer').textContent = `New deals in ${Math.floor(ms / 3600000)}h ${Math.floor(ms / 60000) % 60}m`;
  seg($('segLockerFilter'), FILTERS, lockerFilter, v => { lockerFilter = v; renderLocker(); });
  // the grid
  const grid = $('skinGrid'); grid.innerHTML = '';
  const list = S.SKINS.filter(s => lockerFilter === 'all' || (lockerFilter === 'owned' ? S.owns(s.id) : lockerFilter === 'shop' ? !s.pass && !S.owns(s.id) : !!s.pass));
  if (!list.length) grid.innerHTML = `<p class="note">${lockerFilter === 'shop' ? 'You own every skin in the shop.' : 'Nothing here yet.'}</p>`;
  for (const sk of list) {
    const own = S.owns(sk.id), on = P[who].skin === sk.id, pt = sk.pass ? passTier(sk.id) : null, pr = S.price(sk.id);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'skin' + (on ? ' on' : '') + (preview === sk.id ? ' sel' : '') + (own ? '' : ' locked'); b.dataset.skin = sk.id;
    b.style.setProperty('--rc', S.RARITY[sk.rarity].col);
    const cv = document.createElement('canvas'); thumbInto(cv, sk.id, 72); b.appendChild(cv);
    const nm = document.createElement('b'); nm.textContent = sk.name; b.appendChild(nm);
    const sub = own ? (on ? 'Equipped' : S.RARITY[sk.rarity].name) : pt ? `Molt tier ${pt.tier}${pt.plus ? ' +' : ''}` : '';
    b.insertAdjacentHTML('beforeend', own || pt ? `<small>${sub}</small>` : `<span class="price">${gooIcon}${S.fmtGoo(pr.now)}${pr.deal ? ` <s>${S.fmtGoo(pr.full)}</s>` : ''}</span>`);
    b.setAttribute('aria-label', `${sk.name}, ${S.RARITY[sk.rarity].name}. ${own ? (on ? 'Equipped' : 'Owned, click to equip') : pt ? 'Reward in The Molt, tier ' + pt.tier : 'Costs ' + pr.now + ' Goo, click to try it on'}`);
    b.addEventListener('click', () => pickSkin(sk.id)); grid.appendChild(b);
  }
  // titles
  $('titleNow').textContent = P[who].title || 'Rookie';
  seg($('segTitle'), P.titles.map(t => ({ label: t, value: t })), P[who].title || 'Rookie', v => { P[who].title = v; S.saveProfile(); S.sfx.select(); refresh(); });
  // the try-on and buy bar
  const bar = $('buyBar');
  if (!preview || S.owns(preview)) { bar.hidden = !toast; bar.innerHTML = toast ? `<p class="toast">${toast}</p>` : ''; return; }
  const sk = S.skin(preview), pt = sk.pass ? passTier(sk.id) : null, pr = S.price(sk.id);
  bar.hidden = false; bar.innerHTML = '';
  const cv = document.createElement('canvas'); thumbInto(cv, sk.id, 48); bar.appendChild(cv);
  const tx = document.createElement('div'); tx.innerHTML = `<b></b><small>Trying on · ${S.RARITY[sk.rarity].name}</small>`; tx.querySelector('b').textContent = sk.name; bar.appendChild(tx);
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn';
  if (pt) {
    btn.textContent = `The Molt, tier ${pt.tier}${pt.plus ? ' (Molt+)' : ''}`;
    btn.addEventListener('click', () => { S.sfx.click(); setTab('molt'); });
  } else {
    const short = pr.now - P.goo;
    btn.innerHTML = short > 0 ? `Need ${S.fmtGoo(short)} more Goo` : `Buy ${gooIcon}${S.fmtGoo(pr.now)}`;
    btn.disabled = short > 0;
    btn.addEventListener('click', () => {
      const res = S.buySkin(sk.id);
      if (res.ok) { const w = lockerFor ? 'p2' : 'p1'; P[w].skin = sk.id; preview = null; toast = `${sk.name} is yours and equipped`; S.saveProfile(); S.sfx.gun(); joinBounce[lockerFor && W3 ? 1 : 0] = 1; refresh(); }
      else { toast = res.why; S.sfx.dry ? S.sfx.dry() : S.sfx.click(); renderLocker(); }
    });
  }
  bar.appendChild(btn);
}

// ----------------------------------------------------------------------
//  The Molt
// ----------------------------------------------------------------------
function rewardChip(rw, cls) {
  const d = document.createElement('div'); d.className = 'rw ' + cls;
  if (!rw) { d.classList.add('empty'); return d; }
  if (rw.skin) { const cv = document.createElement('canvas'); thumbInto(cv, rw.skin, 34); d.appendChild(cv); const b = document.createElement('span'); b.textContent = S.skin(rw.skin).name; d.appendChild(b); d.style.setProperty('--rc', S.RARITY[S.skin(rw.skin).rarity].col); d.classList.add('skinrw'); }
  else if (rw.goo) d.innerHTML = `${gooIcon}<span>${S.fmtGoo(rw.goo)} Goo</span>`;
  else if (rw.title) { const b = document.createElement('span'); b.textContent = `“${rw.title}”`; d.innerHTML = '<small>Title</small>'; d.appendChild(b); }
  return d;
}
function renderDaily() {
  const list = S.daily(), ms = S.nextDealIn(), hh = Math.floor(ms / 3600000), mm = Math.floor(ms % 3600000 / 60000);
  $('dailyReset').textContent = `New in ${hh}h ${mm}m`;
  const ul = $('chalList'); ul.innerHTML = '';
  for (const c of list) {
    const li = document.createElement('li'); li.className = c.done ? 'done' : '';
    const b = document.createElement('b'); b.textContent = (c.done ? '✓ ' : '') + c.text;
    const pay = document.createElement('span'); pay.className = 'pay'; pay.textContent = `+${c.goo} Goo`;
    const bar = document.createElement('div'); bar.className = 'bar'; const fill = document.createElement('i'); fill.style.width = `${(c.prog / c.n * 100).toFixed(1)}%`; bar.appendChild(fill);
    const sm = document.createElement('small'); sm.textContent = c.done ? 'Done · paid' : c.k === 'survive' ? `${Math.floor(c.prog / 60)}:${String(c.prog % 60).padStart(2, '0')} / 3:00` : `${c.prog} / ${c.n}`;
    li.append(b, pay, bar, sm); ul.appendChild(li);
  }
  const st = S.stats(), tm = Math.round(st.time / 60);
  const cells = [['Matches', st.matches], ['Wins', st.wins], ['Win rate', st.matches ? Math.round(st.wins / st.matches * 100) + '%' : '–'], ['Pops', st.pops], ['Best match', st.bestPops + ' pops'], ['Best streak', st.bestStreak ? '★' + st.bestStreak : '–'], ['Time alive', tm >= 60 ? `${Math.floor(tm / 60)}h ${tm % 60}m` : `${tm}m`], ['Modes tried', `${Object.keys(st.modes).length} / ${S.MODES.length}`], ['Favourite', (() => { const f = Object.entries(st.modes).sort((a, b) => b[1] - a[1])[0]; return f ? S.mode(f[0]).name : '–'; })()]];
  const gr = $('statGrid'); gr.innerHTML = '';
  for (const [k, v] of cells) { const d = document.createElement('div'); const b = document.createElement('b'); b.textContent = String(v); const sm = document.createElement('small'); sm.textContent = k; d.append(b, sm); gr.appendChild(d); }
  const mb = $('modeBars'); mb.innerHTML = '';
  const ent = Object.entries(st.modes).sort((a, b) => b[1] - a[1]).slice(0, 6), top = ent.length ? ent[0][1] : 1;
  for (const [id, n] of ent) { const d = document.createElement('div'); const a = document.createElement('span'); a.textContent = S.mode(id).name; const w = document.createElement('span'); const i = document.createElement('i'); i.style.width = `${(n / top * 100).toFixed(1)}%`; w.appendChild(i); const c = document.createElement('span'); c.textContent = String(n); d.append(a, w, c); mb.appendChild(d); }
  updateDailyDot();
}
// the dot on the Daily tab: new challenges you have not looked at yet today
function updateDailyDot() { const d = $('dailyDot'); if (d) d.hidden = P.dailySeen === S.dayIndex() || S.daily().every(c => c.done); }
function renderMolt() {
  const M = S.MOLT, m = P.molt, tier = S.moltTier(), maxed = tier >= M.max;
  $('moltSeason').textContent = M.season;
  const into = m.xp - (tier - 1) * M.tierXP, pct = maxed ? 100 : Math.min(100, into / M.tierXP * 100);
  const top = $('moltTop'); top.innerHTML = `
    <div class="tier-badge"><small>Tier</small><b>${tier}</b><small>of ${M.max}</small></div>
    <div class="xp"><div class="xpbar"><i style="width:${pct.toFixed(1)}%"></i></div><small>${maxed ? 'Season complete. Every reward is yours.' : `${S.fmtGoo(into)} / ${S.fmtGoo(M.tierXP)} XP to tier ${tier + 1}`}</small></div>`;
  const plus = document.createElement('div'); plus.className = 'plus-box' + (m.plus ? ' on' : '');
  if (m.plus) plus.innerHTML = '<b>Molt+ is active</b><small>You get both tracks. New tiers pay out the moment you reach them.</small>';
  else {
    plus.innerHTML = `<div><b>Molt+</b><small>Unlock the second track: ${S.MOLT.tiers.filter(x => x[1] && x[1].skin).length} exclusive skins, including the Mythic Singularity, ${S.MOLT.tiers.filter(x => x[1] && x[1].title).length} titles and ${S.fmtGoo(S.moltPlusGoo)} Goo. Rewards for tiers you've already reached arrive at once.</small></div>`;
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn';
    const short = M.plusCost - P.goo; btn.innerHTML = short > 0 ? `Need ${S.fmtGoo(short)} more Goo` : `Unlock ${gooIcon}${S.fmtGoo(M.plusCost)}`; btn.disabled = short > 0;
    btn.addEventListener('click', () => { const r = S.buyMoltPlus(); if (r.ok) { S.sfx.victory(); renderMolt(); updateGoo(); } });
    plus.appendChild(btn);
  }
  top.appendChild(plus);
  const tr = $('moltTrack'); tr.innerHTML = '<li class="thead"><span></span><span>Free</span><span>Molt+</span></li>';
  M.tiers.forEach(([fr, pl], i) => {
    const t = i + 1, li = document.createElement('li'); li.className = 'trow' + (t <= tier ? ' got' : '') + (t === tier ? ' now' : '');
    const n = document.createElement('span'); n.className = 'tnum'; n.textContent = t; li.appendChild(n);
    li.appendChild(rewardChip(fr, 'f' + (t <= tier && fr ? ' have' : '')));
    li.appendChild(rewardChip(pl, 'p' + (m.plus && t <= tier && pl ? ' have' : '') + (!m.plus && pl ? ' lock' : '')));
    tr.appendChild(li);
  });
  const now = tr.querySelector('.now'), panel = tr.closest('.lb-panel');
  // keep the current tier in view, but leave the top of the panel alone for early tiers
  if (now && panel) requestAnimationFrame(() => { const y = now.getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop; panel.scrollTop = tier > 3 ? Math.max(0, y - panel.clientHeight * 0.5) : 0; });
}

// ----------------------------------------------------------------------
//  the reserved name
// ----------------------------------------------------------------------
let ownerAsk = null;
function askOwner(who, inp, want) {
  const other = who === 'p1' ? 'p2' : 'p1';
  ownerAsk = { who, inp, want };
  const taken = S.owner.ok && S.isReserved(P[other].name);
  $('opText').textContent = taken ? 'Only one player can use this name, and the other player already has it.'
    : 'This name belongs to one player. To use it on this device, enter the owner key.';
  $('opKeyWrap').hidden = taken; $('opUnlock').hidden = taken; $('opErr').hidden = true; $('opKey').value = '';
  $('ownerPrompt').hidden = false; if (!taken) setTimeout(() => $('opKey').focus(), 30);
}
function closeOwner(keep) {
  const a = ownerAsk; ownerAsk = null; $('ownerPrompt').hidden = true;
  if (!a) return;
  if (keep) { P[a.who].name = a.want; S.saveProfile(); }
  a.inp.value = P[a.who].name; refresh();
}
async function tryOwner() {
  if (!ownerAsk) return;
  $('opUnlock').disabled = true;
  const ok = await S.unlockOwner($('opKey').value);
  $('opUnlock').disabled = false;
  if (ok) { S.sfx.victory(); closeOwner(true); }
  else { $('opErr').hidden = false; $('opErr').textContent = 'That key does not match.'; S.sfx.click(); }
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
  if (t !== 'locker') { preview = null; toast = ''; }
  tab = t; listening = null;
  for (const b of document.querySelectorAll('.lb-tab')) b.classList.toggle('on', b.dataset.tab === t);
  for (const p of document.querySelectorAll('.lb-panel')) p.hidden = p.dataset.pane !== t;
  if (t === 'locker') renderLocker();
  if (t === 'how') renderKeys();
  if (t === 'molt') renderMolt();
  if (t === 'daily') { P.dailySeen = S.dayIndex(); S.saveProfile(); renderDaily(); }
  syncBlobs(); renderParty();
}
function openModes() {
  const grid = $('modeGrid'); grid.innerHTML = '';
  const fams = []; for (const m of S.MODES) if (!fams.includes(m.family)) fams.push(m.family);
  const cards = [];
  for (const f of fams) {
    const h = document.createElement('h3'); h.className = 'mode-fam'; h.textContent = f; grid.appendChild(h);
    for (const m of S.MODES.filter(x => x.family === f)) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mcard' + (m.id === P.mode ? ' on' : '');
      const cv = document.createElement('canvas'); b.appendChild(cv);
      const played = (S.stats && S.stats().modes[m.id]) || 0;
      b.insertAdjacentHTML('beforeend', `<b>${m.name}${m.isNew ? ' <i class="new-badge">NEW</i>' : ''}</b><span>${m.tag}</span><em>${m.meta.join(' · ')}</em><em class="goo-rate"><i class="goo-ico"></i>Goo ×${m.goo}${m.goo === 1 ? ' · full pay' : ''}${played ? ` · played ${played}` : ''}</em>`);
      b.addEventListener('click', () => { P.mode = m.id; S.saveProfile(); S.sfx.select(); $('modeSelect').hidden = true; refresh(); });
      grid.appendChild(b); cards.push([b, m.id]);
    }
  }
  $('modeSelect').hidden = false;
  requestAnimationFrame(() => { for (const [b, id] of cards) drawArt(b.querySelector('canvas'), id); });
}
// Surprise me: any mode but the one you are on
function surpriseMode() {
  const pool = S.MODES.filter(m => m.id !== P.mode && m.id !== 'duel');
  const m = pool[Math.floor(Math.random() * pool.length)];
  P.mode = m.id; S.saveProfile(); S.sfx.select(); $('modeSelect').hidden = true; refresh();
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
  const humans = mem.filter(x => x.kind === 'p1' || x.kind === 'p2').map(x => ({ name: x.name, skin: P[x.kind].skin, idx: x.kind === 'p1' ? 0 : 1, owner: S.isOwnerName(x.name) }));
  const remotes = netHost() && m.app === 'royale' ? NET.list().map(x => ({ name: x.name, skin: x.skin, netId: x.id, owner: !!x.owner })) : [];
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
  if ($('surpriseMode')) $('surpriseMode').addEventListener('click', () => { S.unlockAudio(); surpriseMode(); });
  $('closeModes').addEventListener('click', () => { $('modeSelect').hidden = true; });
  $('modeSelect').addEventListener('click', e => { if (e.target.id === 'modeSelect') $('modeSelect').hidden = true; });
  $('playBtn').addEventListener('click', play);
  $('lbGoo').addEventListener('click', () => { S.unlockAudio(); S.sfx.click(); setTab('locker'); });
  $('opUnlock').addEventListener('click', tryOwner);
  $('opCancel').addEventListener('click', () => closeOwner(false));
  $('opKey').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') tryOwner(); else if (e.key === 'Escape') closeOwner(false); });
  S.onWallet(() => { updateGoo(); if (S.current === 'lobby') { if (tab === 'locker') renderLocker(); if (tab === 'molt') renderMolt(); } });
  S.lobbyRefresh = refresh;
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
    if (!$('ownerPrompt').hidden) { if (code === 'Escape') closeOwner(false); return; }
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
    pumpThumbs();
    if (W3) frame3D(dt, t0); else frame2D();
  },
};
})();
