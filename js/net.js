// SHED online. Browsers connect straight to each other over WebRTC and the host's
// browser runs the match. Two ways to find each other:
//  - room codes, through the published page's live room (claude.use('room')), when the page has one
//  - invite codes that players copy and paste to each other, which work anywhere
(() => {
'use strict';
const S = window.SHED;
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }];
const MAX_PLAYERS = 8;
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const enc = new TextEncoder(), dec = new TextDecoder();

// names come from other people's browsers: keep them short and plain
const clean = (s, fallback = 'Player') => { const t = String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f<>&"'`\\]/g, '').trim().slice(0, 24); return t || fallback; };
S.cleanName = clean;
const cleanSkin = id => (S.SKINS.some(k => k.id === id) ? id : 'ember');

// ----------------------------------------------------------------------
//  connection descriptions <-> short codes
// ----------------------------------------------------------------------
const b64u = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = str => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
async function pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
async function pack(desc) {
  const raw = enc.encode(JSON.stringify({ t: desc.type, s: desc.sdp }));
  if (typeof CompressionStream === 'function') { try { return 'SHED1z' + b64u(await pipe(raw, new CompressionStream('deflate-raw'))); } catch (e) { /* fall through */ } }
  return 'SHED1j' + b64u(raw);
}
async function unpack(code) {
  code = String(code || '').replace(/\s+/g, '');
  if (code.startsWith('SHED1')) code = code.slice(5);
  const kind = code[0]; let bytes = unb64u(code.slice(1));
  if (kind === 'z') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
  else if (kind !== 'j') throw new Error('That is not a SHED code');
  const o = JSON.parse(dec.decode(bytes));
  if (!o || (o.t !== 'offer' && o.t !== 'answer') || typeof o.s !== 'string') throw new Error('That is not a SHED code');
  return { type: o.t, sdp: o.s };
}
const chunk = (s, n = 900) => { const out = []; for (let i = 0; i < s.length; i += n) out.push(s.slice(i, i + n)); return out; };
function gathered(pc, ms = 3000) {
  return new Promise(res => {
    if (pc.iceGatheringState === 'complete') return res();
    const t = setTimeout(res, ms);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
  });
}

// ----------------------------------------------------------------------
//  one connection: a reliable channel for events, an unreliable one for snapshots
// ----------------------------------------------------------------------
class Link {
  constructor(offerer) {
    this.pc = new RTCPeerConnection({ iceServers: ICE });
    this.open = false; this.dead = false;
    if (offerer) { this.attach(this.pc.createDataChannel('r', { ordered: true })); this.attach(this.pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 })); }
    else this.pc.ondatachannel = e => this.attach(e.channel);
    this.pc.onconnectionstatechange = () => {
      const st = this.pc.connectionState;
      if (st === 'failed' || st === 'closed') this.close();
      else if (st === 'disconnected') { clearTimeout(this.dc); this.dc = setTimeout(() => { if (this.pc.connectionState === 'disconnected') this.close(); }, 6000); }
    };
  }
  attach(ch) {
    if (ch.label !== 'r' && ch.label !== 'u') return;
    this[ch.label] = ch;
    ch.onopen = () => this.check();
    ch.onclose = () => this.close();
    ch.onmessage = e => { if (typeof e.data !== 'string' || e.data.length > 200000) return; let m; try { m = JSON.parse(e.data); } catch (err) { return; } if (m && typeof m.t === 'string' && this.onmsg) this.onmsg(m); };
  }
  check() { if (!this.open && this.r && this.u && this.r.readyState === 'open' && this.u.readyState === 'open') { this.open = true; if (this.onopen) this.onopen(); } }
  send(m, reliable = true) {
    const ch = reliable ? this.r : this.u;
    if (!ch || ch.readyState !== 'open') return false;
    if (!reliable && ch.bufferedAmount > 96000) return false; // a slow link skips snapshots instead of queueing them
    try { ch.send(typeof m === 'string' ? m : JSON.stringify(m)); return true; } catch (e) { return false; }
  }
  close() { if (this.dead) return; this.dead = true; this.open = false; try { this.pc.close(); } catch (e) { /* closed */ } if (this.onclose) this.onclose(); }
  async offer() { await this.pc.setLocalDescription(await this.pc.createOffer()); await gathered(this.pc); return pack(this.pc.localDescription); }
  async answer(code) { await this.pc.setRemoteDescription(await unpack(code)); await this.pc.setLocalDescription(await this.pc.createAnswer()); await gathered(this.pc); return pack(this.pc.localDescription); }
  async accept(code) { await this.pc.setRemoteDescription(await unpack(code)); }
}

// ----------------------------------------------------------------------
//  the published page's live room, when there is one
// ----------------------------------------------------------------------
let roomP = null;
function getRoom() {
  if (!roomP) roomP = (async () => {
    try {
      if (!window.claude || typeof window.claude.use !== 'function') return null;
      return await Promise.race([window.claude.use('room'), new Promise(r => setTimeout(() => r(null), 9000))]);
    } catch (e) { return null; }
  })();
  return roomP;
}
const peerKey = p => 'p_' + String(p.peer).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);

// ----------------------------------------------------------------------
//  state
// ----------------------------------------------------------------------
const N = S.net = {
  supported: typeof RTCPeerConnection === 'function',
  role: null,          // 'host' | 'client' | null
  code: null,          // room code while hosting or joined through a room
  status: '',
  error: '',
  peers: new Map(),    // host: id -> { id, link, name, skin }
  inputs: new Map(),   // host: id -> latest input from that player
  me: null,            // client: my player id given by the host
  hostLink: null,      // client: the link to the host
  lobby: null,         // client: what the host's lobby shows { host, mode, list }
  game: null,          // set by the match while one is running
  roomAvailable: null,
  listeners: new Set(),
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
  emit() { for (const fn of this.listeners) { try { fn(); } catch (e) { console.error(e); } } },
  get online() { return this.role === 'host' ? true : this.role === 'client' && !!(this.hostLink && this.hostLink.open); },
  count() { return this.role === 'host' ? 1 + this.list().length : this.lobby ? this.lobby.list.length + 1 : 0; },
  list() { return [...this.peers.values()].filter(p => p.link.open && p.ready).map(p => ({ id: p.id, name: p.name, skin: p.skin, owner: !!p.owner })); },
};
let nextId = 1, pending = null, room = null, roomStop = null;
function setStatus(s, err = '') { N.status = s; N.error = err; N.emit(); }
N.checkRoom = async () => { const r = await getRoom(); N.roomAvailable = !!r; N.emit(); return N.roomAvailable; };

// ----------------------------------------------------------------------
//  hosting
// ----------------------------------------------------------------------
function myProfile() { const p = S.profile.p1; return { name: clean(p.name, 'SOL'), skin: cleanSkin(p.skin) }; }
function lobbyState() { return { t: 'lobby', host: myProfile(), mode: S.profile.mode, list: N.list() }; }
N.syncLobby = () => { if (N.role === 'host') N.broadcast(lobbyState()); };

function addPeer(link, onGone) {
  const peer = { id: nextId++, link, name: 'Player', skin: 'ember', ready: false };
  N.peers.set(peer.id, peer);
  link.onmsg = m => hostMsg(peer, m);
  link.onopen = () => { setStatus('A player connected'); };
  link.onclose = () => {
    N.peers.delete(peer.id); N.inputs.delete(peer.id); if (onGone) onGone();
    if (peer.ready) { setStatus(`${peer.name} left`); N.syncLobby(); if (N.game && N.game.left) N.game.left(peer.id); }
    else N.emit();
  };
  if (link.open) link.onopen();
  return peer;
}
function hostMsg(peer, m) {
  if (m.t === 'hi') {
    if (N.list().length >= MAX_PLAYERS - 1) { peer.link.send({ t: 'full' }); setTimeout(() => peer.link.close(), 400); return; }
    peer.name = clean(m.name); peer.skin = cleanSkin(m.skin); peer.ready = true; peer.owner = false;
    // the reserved name has to be proven with the owner key before anyone sees it
    if (S.isReserved && S.isReserved(peer.name)) { peer.claim = peer.name; peer.name = 'Impostor ' + peer.id; peer.nonce = S.ownerNonce(); peer.link.send({ t: 'prove', n: peer.nonce }); }
    peer.link.send({ t: 'yo', id: peer.id });
    setStatus(`${peer.name} joined`); N.syncLobby();
    if (N.game && N.game.joined) N.game.joined(peer.id);
  } else if (m.t === 'i' && peer.ready) {
    const f = v => (Number.isFinite(v) ? v : 0);
    const old = N.inputs.get(peer.id); if (old && f(m.q) < old.seq && old.seq - f(m.q) < 1000) return; // late packet
    let mx = clamp1(f(m.mx)), mz = clamp1(f(m.mz)); const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    N.inputs.set(peer.id, { mx, mz, a: Number.isFinite(m.a) ? m.a : null, ad: Number.isFinite(m.ad) ? Math.max(0, Math.min(3000, m.ad)) : null,
      f: !!m.f, d: !!m.d, w: !!m.w, fn: f(m.fn), dn: f(m.dn), wn: f(m.wn), pn: f(m.pn), nn: f(m.nn), sn: f(m.sn), rn: f(m.rn), s: Math.max(0, Math.min(2, f(m.s) | 0)), x: f(m.x), z: f(m.z), D: Math.max(300, Math.min(60000, f(m.D) || 900)), seq: f(m.q), at: performance.now() });
  } else if (m.t === 'proof' && peer.nonce) {
    const nonce = peer.nonce; peer.nonce = null;
    S.ownerCheck(nonce, m.s).then(ok => {
      const taken = (S.isOwnerName(S.profile.p1.name) || (S.profile.p2Joined && S.isOwnerName(S.profile.p2.name))) || [...N.peers.values()].some(q => q !== peer && q.owner);
      if (ok && !taken) { peer.owner = true; peer.name = peer.claim; setStatus(`${peer.name} joined`); }
      else setStatus(ok ? `${peer.claim} is already in this game, so the new one plays as ${peer.name}` : `${peer.name} tried to use a reserved name`);
      N.syncLobby();
    });
  } else if (N.game && N.game.hostMsg) N.game.hostMsg(peer.id, m);
}
const clamp1 = v => Math.max(-1, Math.min(1, v));

N.host = async () => {
  N.leave(true);
  N.role = 'host'; N.code = null; setStatus('Hosting. Share a code with your friends');
  const r = await getRoom();
  if (N.role !== 'host') return;
  if (!r) { N.roomAvailable = false; N.emit(); return; }
  N.roomAvailable = true;
  try {
    let code = '';
    for (let i = 0; i < 4; i++) { code = ''; for (let k = 0; k < 4; k++) code += CODE_ABC[Math.floor(Math.random() * CODE_ABC.length)]; room = await r.join('shed-' + code.toLowerCase()); if (!room.peers().some(p => !p.sameTab && p.presence && p.presence.shed === 'host')) break; await room.leave(); room = null; }
    if (!room || N.role !== 'host') return;
    N.code = code;
    await room.presence({ shed: 'host', v: 1 });
    const answers = {}, handled = new Map();
    const push = () => room && room.presence({ ans: Object.keys(answers).length ? Object.assign({}, answers) : null }).catch(() => {});
    roomStop = room.onPeers(ch => {
      for (const p of ch.peers) {
        if (p.sameTab || p.kind !== 'viewer') continue;
        const pr = p.presence || {};
        if (pr.shed !== 'join' || !Array.isArray(pr.off) || !pr.off.every(x => typeof x === 'string')) continue;
        const key = peerKey(p), offer = pr.off.join('');
        if (handled.get(key) === offer || offer.length > 8000) continue;
        handled.set(key, offer);
        (async () => {
          if (N.list().length >= MAX_PLAYERS - 1) return;
          const link = new Link(false);
          let ans; try { ans = await link.answer(offer); } catch (e) { link.close(); return; }
          answers[key] = chunk(ans); push();
          addPeer(link, () => { if (answers[key]) { delete answers[key]; push(); } });
          link.onopen = () => { delete answers[key]; push(); setStatus('A player connected'); };
        })();
      }
      for (const p of ch.left) { const key = peerKey(p); if (answers[key]) { delete answers[key]; push(); } }
    }, () => {});
    setStatus('Hosting. Share the room code');
  } catch (e) { room = null; setStatus('Hosting. Room codes are unavailable here, so use invite codes'); }
};
// copy-paste invites: the host makes a code, the friend answers with a reply code
N.invite = async () => {
  if (N.role !== 'host') await N.host();
  if (pending && !pending.open) pending.close();
  pending = new Link(true);
  const link = pending;
  addPeer(link);
  return link.offer();
};
N.acceptReply = async code => {
  if (!pending || pending.dead) throw new Error('Make a new invite first');
  await pending.accept(code);
  setStatus('Connecting…');
};

// ----------------------------------------------------------------------
//  joining
// ----------------------------------------------------------------------
function clientLink(link) {
  N.hostLink = link; N.role = 'client'; N.me = null;
  link.onopen = () => { const me = myProfile(); link.send({ t: 'hi', name: me.name, skin: me.skin }); setStatus('Connected. Saying hello…'); if (room) room.presence({ off: null, shed: 'in' }).catch(() => {}); };
  link.onmsg = clientMsg;
  link.onclose = () => {
    if (N.hostLink !== link) return;
    N.hostLink = null; N.lobby = null; N.me = null;
    setStatus('', 'The host closed the game or the connection dropped');
    if (N.game && N.game.hostLost) N.game.hostLost();
  };
  if (link.open) link.onopen();
}
function clientMsg(m) {
  if (m.t === 'prove') { const n = m.n; S.ownerProve(n).then(s => { if (N.hostLink) N.hostLink.send({ t: 'proof', s }); }); }
  else if (m.t === 'yo') { N.me = m.id | 0; setStatus('In the host\'s lobby. Waiting for the host to start'); }
  else if (m.t === 'full') setStatus('', 'That game is full');
  else if (m.t === 'lobby') {
    const host = m.host || {};
    N.lobby = { host: { name: clean(host.name, 'Host'), skin: cleanSkin(host.skin) }, mode: S.MODES.some(x => x.id === m.mode) ? m.mode : 'royale',
      list: (Array.isArray(m.list) ? m.list : []).slice(0, MAX_PLAYERS).map(p => ({ id: p.id | 0, name: clean(p.name), skin: cleanSkin(p.skin) })) };
    N.emit();
  } else if (m.t === 'start') {
    const cfg = m.cfg; if (!cfg || !S.MODES.some(x => x.id === cfg.mode && x.app === 'royale')) return;
    S.switchTo('royale', Object.assign({}, cfg, { net: 'client', you: N.me }));
  } else if (m.t === 'back') { if (S.current !== 'lobby') S.switchTo('lobby'); }
  else if (N.game && N.game.clientMsg) N.game.clientMsg(m);
}
N.joinRoom = async code => {
  code = String(code || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  if (code.length !== 4) throw new Error('Room codes are four letters');
  N.leave(true);
  setStatus('Looking for the room…');
  const r = await getRoom();
  if (!r) { N.roomAvailable = false; setStatus('', 'Room codes only work on the published page. Use an invite code instead'); throw new Error('no room'); }
  room = await r.join('shed-' + code.toLowerCase());
  N.code = code;
  const link = new Link(true);
  clientLink(link); N.hostLink = link;
  const off = await link.offer();
  await room.presence({ shed: 'join', off: chunk(off) });
  const mine = () => { const me = room && room.peers().find(p => p.sameTab); return me ? peerKey(me) : null; };
  await new Promise((res, rej) => {
    let done = false;
    const finish = (err) => { if (done) return; done = true; clearTimeout(t); stop(); if (err) rej(err); else res(); };
    const t = setTimeout(() => {
      const hosts = room ? room.peers().filter(p => p.presence && p.presence.shed === 'host') : [];
      setStatus('', hosts.length ? 'The host did not answer. Try again' : 'No game with that code');
      finish(new Error('timeout'));
    }, 20000);
    const look = peers => {
      if (done) return; const k = mine(); if (!k) return;
      const h = peers.find(p => p.presence && p.presence.shed === 'host');
      const a = h && h.presence.ans && h.presence.ans[k];
      if (!Array.isArray(a)) return;
      link.accept(a.join('')).then(() => { setStatus('Connecting…'); finish(); }, e => finish(e));
    };
    const stop = room.onPeers(ch => look(ch.peers), () => {});
    look(room.peers());
  });
};
N.answerInvite = async code => {
  N.leave(true);
  const link = new Link(false);
  clientLink(link);
  const reply = await link.answer(code);
  setStatus('Send the reply code back to the host');
  return reply;
};

// ----------------------------------------------------------------------
//  sending
// ----------------------------------------------------------------------
N.send = (m, reliable = true) => (N.hostLink ? N.hostLink.send(m, reliable) : false);
N.sendTo = (id, m, reliable = true) => { const p = N.peers.get(id); return p && p.ready ? p.link.send(m, reliable) : false; };
N.broadcast = (m, reliable = true) => { const s = JSON.stringify(m); for (const p of N.peers.values()) if (p.ready) p.link.send(s, reliable); };

N.leave = (quiet = false) => {
  if (roomStop) { try { roomStop(); } catch (e) { /* gone */ } roomStop = null; }
  if (room) { room.leave().catch(() => {}); room = null; }
  if (pending) { pending.close(); pending = null; }
  const hl = N.hostLink; N.hostLink = null; if (hl) hl.close();
  for (const p of [...N.peers.values()]) p.link.close();
  N.peers.clear(); N.inputs.clear();
  N.role = null; N.code = null; N.me = null; N.lobby = null;
  if (!quiet) setStatus('');
};
addEventListener('pagehide', () => N.leave(true));
})();
