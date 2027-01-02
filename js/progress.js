// SHED progress: Goo (the in-game currency), the skin shop, The Molt (the seasonal reward track),
// titles, match rewards, and the one reserved player name that only its owner can use.
(() => {
'use strict';
const S = window.SHED, P = S.profile;
const clamp = S.clamp;

// ----------------------------------------------------------------------
//  wallet and ownership
// ----------------------------------------------------------------------
S.PRICES = [150, 400, 800, 1400, 2400];
if (!P.eco) {
  // first run with the shop: starters, plus whatever was already equipped, and some Goo to spend
  P.eco = 1; P.goo = 500;
  P.owned = [...new Set([...S.SKINS.filter(s => s.starter).map(s => s.id), P.p1.skin, P.p2.skin].filter(id => S.SKINS.some(s => s.id === id)))];
  P.titles = ['Rookie']; P.p1.title = P.p2.title = 'Rookie';
  P.molt = { season: 1, xp: 0, plus: false, got: {} };
  S.saveProfile();
}
P.goo = Math.max(0, Math.floor(P.goo || 0));
P.owned = Array.isArray(P.owned) ? P.owned : [];
P.titles = Array.isArray(P.titles) && P.titles.length ? P.titles : ['Rookie'];
P.molt = Object.assign({ season: 1, xp: 0, plus: false, got: {} }, P.molt);
S.owns = id => P.owned.includes(id) || !!(S.skin(id).starter);
// anything equipped must be owned (a hand-edited profile falls back to a starter)
for (const w of ['p1', 'p2']) if (!S.owns(P[w].skin)) P[w].skin = w === 'p1' ? 'ember' : 'nightshade';
S.fmtGoo = n => Math.floor(n).toLocaleString('en-US');

const DAY = 86400000;
S.dayIndex = (t = Date.now()) => Math.floor(t / DAY);
S.nextDealIn = () => DAY - (Date.now() % DAY);
// three skins on sale each day, the same for everyone on the same UTC day
S.dailyDeals = () => {
  const r = S.rng(S.hash('deals' + S.dayIndex()));
  const pool = S.SKINS.filter(s => !s.pass && !s.starter);
  const out = []; const used = new Set();
  for (let tries = 0; out.length < 3 && tries < 60; tries++) {
    const s = r.pick(pool); if (used.has(s.id)) continue; used.add(s.id);
    out.push({ id: s.id, off: 0.3 + (out.length === 0 ? 0.1 : 0) });
  }
  return out;
};
S.price = id => {
  const s = S.skin(id); if (s.pass || s.starter) return null;
  const full = S.PRICES[s.rarity]; const d = S.dailyDeals().find(x => x.id === id);
  return { full, now: d ? Math.round(full * (1 - d.off) / 5) * 5 : full, deal: !!d };
};
S.buySkin = id => {
  const p = S.price(id);
  if (!p) return { ok: false, why: 'Not for sale' };
  if (S.owns(id)) return { ok: false, why: 'Already yours' };
  if (P.goo < p.now) return { ok: false, why: `You need ${S.fmtGoo(p.now - P.goo)} more Goo` };
  P.goo -= p.now; P.owned.push(id); S.saveProfile(); S.emitWallet();
  return { ok: true };
};
const walletFns = [];
S.onWallet = fn => walletFns.push(fn);
S.emitWallet = () => { for (const f of walletFns) try { f(); } catch (e) {} };

// ----------------------------------------------------------------------
//  The Molt: season 1, thirty tiers, a free track and Molt+
// ----------------------------------------------------------------------
const F = (goo) => ({ goo }), SK = (skin) => ({ skin }), TI = (title) => ({ title });
S.MOLT = {
  name: 'The Molt', season: 'Season 1 · Event Horizon', tierXP: 500, plusCost: 9500,
  tiers: [
    [F(25), SK('hatchling')], [TI('Fresh Molt'), F(50)], [F(40), TI('Comet Surfer')], [null, F(50)], [F(50), TI('Mass Effect')],
    [SK('static'), F(50)], [F(40), TI('Slingshot Savant')], [null, F(75)], [TI('Hole Hopper'), F(50)], [F(50), SK('gravity')],
    [F(40), F(50)], [null, TI('Gravity Bender')], [F(50), F(75)], [TI('Orb Hoarder'), F(50)], [SK('nebpup'), F(75)],
    [F(50), TI('Mythic Hunter')], [null, F(75)], [F(50), F(50)], [TI('Shed Head'), F(75)], [F(75), SK('molten')],
    [F(50), F(75)], [null, TI('Void Walker')], [F(50), F(75)], [TI('Horizon Chaser'), F(75)], [SK('comet'), SK('voidknight')],
    [F(75), F(100)], [null, TI('Supermassive')], [F(75), F(100)], [TI('Last Blob Standing'), TI('Event Horizon')], [F(125), SK('singular')],
  ],
};
S.MOLT.max = S.MOLT.tiers.length;
S.moltTier = (xp = P.molt.xp) => Math.min(S.MOLT.max, 1 + Math.floor(xp / S.MOLT.tierXP));
S.moltPlusGoo = S.MOLT.tiers.reduce((a, t) => a + (t[1] && t[1].goo || 0), 0);
S.rewardLabel = rw => rw.goo ? `${rw.goo} Goo` : rw.skin ? `${S.skin(rw.skin).name} skin` : rw.title ? `“${rw.title}” title` : '';
function grant(rw, out) {
  if (!rw) return;
  if (rw.goo) P.goo += rw.goo;
  if (rw.skin && !P.owned.includes(rw.skin)) P.owned.push(rw.skin);
  if (rw.title && !P.titles.includes(rw.title)) P.titles.push(rw.title);
  if (out) out.push(rw);
}
// hand out every reward reached so far that hasn't been given yet
function grantReached(out) {
  const tier = S.moltTier();
  for (let t = 1; t <= tier; t++) {
    const [fr, pl] = S.MOLT.tiers[t - 1];
    if (!P.molt.got['f' + t]) { P.molt.got['f' + t] = 1; grant(fr, out); }
    if (P.molt.plus && !P.molt.got['p' + t]) { P.molt.got['p' + t] = 1; grant(pl, out); }
  }
}
S.buyMoltPlus = () => {
  if (P.molt.plus) return { ok: false, why: 'Molt+ is already active' };
  if (P.goo < S.MOLT.plusCost) return { ok: false, why: `You need ${S.fmtGoo(S.MOLT.plusCost - P.goo)} more Goo` };
  P.goo -= S.MOLT.plusCost; P.molt.plus = true;
  const got = []; grantReached(got); S.saveProfile(); S.emitWallet();
  return { ok: true, got };
};
grantReached(null); S.saveProfile();

// ----------------------------------------------------------------------
//  match rewards
// ----------------------------------------------------------------------
// o: { mode, place, of, kills, win, survive } or { mode, flat } for the classic duel.
// The performance score sets Molt XP. Goo is only a small share of it, scaled by how hard the mode is.
S.GOO_SHARE = 0.35;
S.gooRate = id => { const m = S.mode && S.mode(id); return m && m.id === id && m.goo != null ? m.goo : 0.3; };
// ----------------------------------------------------------------------
//  career stats and daily challenges
// ----------------------------------------------------------------------
P.stats = Object.assign({ matches: 0, wins: 0, pops: 0, bestPops: 0, bestStreak: 0, time: 0, modes: {}, wonIn: {} }, P.stats);
S.stats = () => P.stats;
// a challenge: what it counts, how many, and its Goo. mode: a mode id, or null for any mode
const CH_POOL = [
  { k: 'play', n: 3, goo: 30, text: 'Play 3 matches' },
  { k: 'play', n: 5, goo: 45, text: 'Play 5 matches' },
  { k: 'pops', n: 10, goo: 35, text: 'Pop 10 blobs' },
  { k: 'pops', n: 25, goo: 60, text: 'Pop 25 blobs' },
  { k: 'win', n: 1, goo: 50, text: 'Win a match' },
  { k: 'win', n: 3, goo: 90, text: 'Win 3 matches' },
  { k: 'top3', n: 2, goo: 40, text: 'Finish in the top 3 twice' },
  { k: 'popsOne', n: 5, goo: 50, text: 'Pop 5 blobs in a single match' },
  { k: 'survive', n: 180, goo: 40, text: 'Stay alive for 3 minutes in one match' },
  { k: 'modes', n: 3, goo: 45, text: 'Play 3 different modes' },
  { k: 'mode', n: 1, goo: 35 }, { k: 'mode', n: 1, goo: 35 }, { k: 'modeWin', n: 1, goo: 70 },
];
S.challenges = (day = S.dayIndex()) => {
  const r = S.rng(S.hash('chal' + day)).next, pool = CH_POOL.slice(), out = [];
  const modes = (S.MODES || []).filter(m => m.id !== 'duel');
  while (out.length < 3 && pool.length) {
    const c = Object.assign({}, pool.splice(Math.floor(r() * pool.length), 1)[0]);
    if (c.k === 'mode' || c.k === 'modeWin') {
      if (!modes.length || out.some(o => o.k === 'mode' || o.k === 'modeWin')) continue;
      const m = modes[Math.floor(r() * modes.length)]; c.mode = m.id; c.text = c.k === 'mode' ? `Play a match of ${m.name}` : `Win a match of ${m.name}`;
    }
    if (out.some(o => o.k === c.k)) continue;
    c.id = `${day}:${out.length}`; out.push(c);
  }
  return out;
};
function dailyState() {
  const day = S.dayIndex();
  if (!P.daily || P.daily.day !== day) P.daily = { day, prog: [0, 0, 0], done: [false, false, false], modes: [] };
  return P.daily;
}
S.daily = () => { const d = dailyState(); return S.challenges(d.day).map((c, i) => Object.assign({}, c, { prog: Math.min(c.n, d.prog[i] || 0), done: !!d.done[i] })); };
function trackDaily(o) {
  const d = dailyState(), list = S.challenges(d.day), won = [];
  if (o.mode && !d.modes.includes(o.mode)) d.modes.push(o.mode);
  const top3 = (o.place || 99) <= 3 && (o.of || 1) > 3 || (o.win && (o.of || 1) <= 3);
  list.forEach((c, i) => {
    if (d.done[i]) return;
    let v = d.prog[i] || 0;
    if (c.k === 'play') v++;
    else if (c.k === 'pops') v += o.kills || 0;
    else if (c.k === 'win' && o.win) v++;
    else if (c.k === 'top3' && top3) v++;
    else if (c.k === 'popsOne') v = Math.max(v, o.kills || 0);
    else if (c.k === 'survive') v = Math.max(v, Math.floor(o.survive || 0));
    else if (c.k === 'modes') v = d.modes.length;
    else if (c.k === 'mode' && o.mode === c.mode) v++;
    else if (c.k === 'modeWin' && o.mode === c.mode && o.win) v++;
    d.prog[i] = v;
    if (v >= c.n) { d.done[i] = true; P.goo += c.goo; P.molt.xp += 600; won.push(c); }
  });
  return won;
}
function trackStats(o) {
  const st = P.stats;
  st.matches++; if (o.win) { st.wins++; st.wonIn[o.mode] = (st.wonIn[o.mode] || 0) + 1; }
  st.pops += o.kills || 0; st.bestPops = Math.max(st.bestPops, o.kills || 0); st.bestStreak = Math.max(st.bestStreak, o.streak || 0);
  st.time += Math.max(0, Math.round(o.survive || 0));
  if (o.mode) st.modes[o.mode] = (st.modes[o.mode] || 0) + 1;
}
S.award = o => {
  let perf;
  if (o.flat) perf = o.flat;
  else {
    const of = Math.max(1, o.of || 1), place = clamp(o.place || of, 1, of), frac = of > 1 ? (place - 1) / (of - 1) : 0;
    perf = 15 + Math.round(150 * (1 - frac) * (1 - frac)) + (o.win ? 100 : 0) + 10 * (o.kills || 0) + Math.min(40, Math.floor((o.survive || 0) / 15));
  }
  perf = clamp(Math.round(perf), 10, 600);
  const rate = S.gooRate(o.mode);
  const goo = Math.max(1, Math.round(perf * S.GOO_SHARE * rate));
  const xp = 150 + perf * 3;
  const tierFrom = S.moltTier();
  P.goo += goo; P.molt.xp += xp;
  let challenges = [];
  // the classic duel reports no pops or placing, so it only counts as a match played
  const track = o.flat ? { mode: o.mode } : o;
  trackStats(track); challenges = trackDaily(track);
  const unlocked = []; grantReached(unlocked);
  S.saveProfile(); S.emitWallet();
  return { goo, xp, rate, tierFrom, tierTo: S.moltTier(), unlocked, challenges, total: P.goo };
};
// the line of reward chips under a results card
S.rewardHTML = rw => {
  if (!rw) return '';
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const chips = [`<span class="rw-chip goo"><i class="goo-ico"></i>+${S.fmtGoo(rw.goo)} Goo${rw.rate != null && rw.rate !== 1 ? ` · ×${rw.rate}` : ''}</span>`, `<span class="rw-chip">+${S.fmtGoo(rw.xp)} Molt XP</span>`];
  chips.push(rw.tierTo > rw.tierFrom ? `<span class="rw-chip up">Molt tier ${rw.tierFrom} → ${rw.tierTo}</span>` : `<span class="rw-chip">Molt tier ${rw.tierTo}</span>`);
  for (const u of rw.unlocked.filter(u => !u.goo)) chips.push(`<span class="rw-chip new">Unlocked: ${esc(S.rewardLabel(u))}</span>`);
  const extra = rw.unlocked.filter(u => u.goo).reduce((a, u) => a + u.goo, 0);
  if (extra) chips.push(`<span class="rw-chip goo">+${S.fmtGoo(extra)} Goo from The Molt</span>`);
  for (const c of rw.challenges || []) chips.push(`<span class="rw-chip up">Challenge done: ${esc(c.text)} · +${c.goo} Goo</span>`);
  return chips.join('');
};

// ----------------------------------------------------------------------
//  the reserved name: only the holder of the owner key may use it
// ----------------------------------------------------------------------
S.OWNER_NAME = 'BlAhhbleAnBoOk2013zzz';
const OWNER_PUB = { kty: 'EC', crv: 'P-256', x: 'dVQSiV4pgKMZojEhaPqd3b6VqyGjRkkqliPlWOJvL-s', y: 'BKx0MtY4vScz2wj0FyNBPq1V0GhusYFS_1d41FcEbpg' };
const LOOK = { 'а': 'a', 'е': 'e', 'о': 'o', 'с': 'c', 'р': 'p', 'х': 'x', 'у': 'y', 'к': 'k', 'в': 'b', 'н': 'h', 'т': 't', 'м': 'm', 'і': 'i', 'ӏ': 'l', 'ο': 'o', 'α': 'a', 'β': 'b', 'ε': 'e', 'κ': 'k', 'ν': 'v', 'τ': 't', 'ι': 'i',
  '1': 'l', 'i': 'l', '|': 'l', '!': 'l', '0': 'o', '3': 'e', '5': 's', '$': 's', '@': 'a', '4': 'a', '7': 't', '8': 'b' };
const norm = s => [...String(s || '').normalize('NFKD').toLowerCase()].map(c => LOOK[c] || c).join('').replace(/[^a-z0-9]/g, '');
const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
const RES = norm(S.OWNER_NAME);
// the real name, other spellings of it, and close lookalikes are all reserved
S.isReserved = name => { const n = norm(name); return n.length >= RES.length - 3 && n.length <= RES.length + 3 && lev(n, RES) <= 2; };
S.owner = { ok: false };
const subtle = window.crypto && window.crypto.subtle;
const enc = new TextEncoder();
const b64u = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => { const t = atob(String(s).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(t, c => c.charCodeAt(0)); };
let pubKey = null;
const getPub = async () => pubKey || (pubKey = await subtle.importKey('jwk', OWNER_PUB, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']));
const ALG = { name: 'ECDSA', hash: 'SHA-256' };
let privKey = null;
// true when the key matches the public half baked into the game
S.checkOwnerKey = async d => {
  try {
    if (!subtle) return false;
    const key = String(d || '').trim().replace(/\s+/g, '');
    if (!/^[A-Za-z0-9_-]{40,46}$/.test(key)) return false;
    const k = await subtle.importKey('jwk', Object.assign({ d: key, ext: true }, OWNER_PUB), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    const msg = enc.encode('shed-owner-check');
    const ok = await subtle.verify(ALG, await getPub(), await subtle.sign(ALG, k, msg), msg);
    if (ok) privKey = k;
    return ok;
  } catch (e) { return false; }
};
S.unlockOwner = async d => {
  const ok = await S.checkOwnerKey(d);
  if (ok) { P.ownerKey = String(d).trim(); S.owner.ok = true; S.saveProfile(); }
  return ok;
};
// online: the host sends a random challenge, the owner's browser signs it, the host checks the signature
S.ownerProve = async nonce => { try { if (!privKey || typeof nonce !== 'string' || nonce.length > 64) return ''; return b64u(await subtle.sign(ALG, privKey, enc.encode('shed-owner:' + nonce))); } catch (e) { return ''; } };
S.ownerCheck = async (nonce, sig) => { try { if (!subtle || typeof sig !== 'string' || sig.length > 200) return false; return await subtle.verify(ALG, await getPub(), unb64u(sig), enc.encode('shed-owner:' + nonce)); } catch (e) { return false; } };
S.ownerNonce = () => b64u(crypto.getRandomValues(new Uint8Array(18)));
// a local player gets the owner perks only with the key on this device, and only one of them
S.isOwnerName = name => S.owner.ok && S.isReserved(name);
const fixNames = () => {
  let taken = false;
  for (const w of ['p1', 'p2']) {
    if (!S.isReserved(P[w].name)) continue;
    if (S.owner.ok && !taken) { taken = true; continue; }
    P[w].name = w === 'p1' ? 'SOL' : 'NOX';
  }
  S.saveProfile();
  if (S.current === 'lobby' && S.lobbyRefresh) S.lobbyRefresh();
};
// until the key has been checked (a few milliseconds) nobody gets the owner perks
S.ownerReady = (P.ownerKey ? S.checkOwnerKey(P.ownerKey) : Promise.resolve(false)).then(ok => { S.owner.ok = ok; if (!ok && P.ownerKey) { delete P.ownerKey; } fixNames(); return ok; });
})();
