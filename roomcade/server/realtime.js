// WebSocket hub: who is online, game rooms, message relay, invites.
import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';
import { createLimiter, sha } from './util.js';

const CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeCode = () => Array.from(crypto.randomBytes(5), (b) => CODE[b % 32]).join('');
export const EMOTES = ['👋', '😂', '🔥', '👍', '😮', '😢', '🎉', 'GG'];
const GAME = 'SELECT g.*, u.banned owner_banned FROM games g JOIN users u ON u.id=g.owner_id';
const LIMITS = { message: 8 * 1024, stateKeys: 128, stateBytes: 64 * 1024, perSecond: 60, burst: 120, socketsPerIp: 40, buffered: 1024 * 1024, emptyMs: 45_000 };

export function createRealtime({ server, db, auth, cfg, clientIp }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
  const rooms = new Map(); // code -> room
  const online = new Map(); // user id -> Set<client>
  const perIp = new Map();
  const limiter = createLimiter();

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {});
    let url;
    try { url = new URL(req.url, 'http://x'); } catch { return socket.destroy(); }
    if (url.pathname !== '/ws') return socket.destroy();
    const ip = clientIp(req);
    if ((perIp.get(ip) || 0) >= LIMITS.socketsPerIp) { socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n'); return socket.destroy(); }
    // Cookies count only for our own pages. Downloaded games connect from elsewhere and play as guests.
    const own = req.headers.origin === cfg.publicUrl;
    const sid = own && /(?:^|;\s*)sid=([^;]+)/.exec(req.headers.cookie || '')?.[1];
    const user = sid ? auth.userFor(sid) : null;
    wss.handleUpgrade(req, socket, head, (ws) => connect(ws, user, ip));
  });

  const sendRaw = (c, text) => {
    if (c.ws.readyState !== 1) return;
    if (c.ws.bufferedAmount > LIMITS.buffered) return c.ws.terminate(); // hopelessly behind
    c.ws.send(text);
  };
  const send = (c, m) => sendRaw(c, JSON.stringify(m));
  const cast = (room, m, except) => { const t = JSON.stringify(m); for (const p of room.players.values()) if (p !== except) sendRaw(p, t); };
  const pub = (c) => ({ id: c.pid, name: c.name, color: c.color, ...(c.user && { user: c.user.username }) });
  const blocked = (a, b) => a && b && !!db.get('SELECT 1 x FROM blocks WHERE (user_id=? AND target_id=?) OR (user_id=? AND target_id=?)', a.id, b.id, b.id, a.id);

  function connect(ws, user, ip) {
    const n = crypto.randomInt(1000, 9999);
    const c = { ws, user, ip, room: null, pid: null, name: user ? user.username : `Guest ${n}`, color: user ? user.color : n % 8, tokens: LIMITS.burst, refill: Date.now() };
    perIp.set(ip, (perIp.get(ip) || 0) + 1);
    if (user) {
      const first = !online.has(user.id);
      if (first) online.set(user.id, new Set());
      online.get(user.id).add(c);
      if (first) announce(user.id);
    }
    ws.on('pong', () => { ws.waiting = false; });
    ws.on('error', () => {});
    ws.on('message', (data, binary) => {
      if (binary) return;
      const t = Date.now();
      c.tokens = Math.min(LIMITS.burst, c.tokens + ((t - c.refill) / 1000) * LIMITS.perSecond); c.refill = t;
      if (c.tokens < 1) { if ((c.dropped = (c.dropped || 0) + 1) > 2000) ws.close(1008, 'too many messages'); return; }
      c.tokens--;
      let m;
      try { m = JSON.parse(data); } catch { return; }
      if (m && typeof m === 'object') try { handle(c, m, data.length); } catch (e) { console.error('ws message failed', e); }
    });
    ws.on('close', () => {
      leave(c);
      const left = perIp.get(ip) - 1;
      if (left > 0) perIp.set(ip, left); else perIp.delete(ip);
      const set = user && online.get(user.id);
      if (set) { set.delete(c); if (!set.size) { online.delete(user.id); announce(user.id); } }
    });
    send(c, { t: 'hello', name: c.name });
  }

  function handle(c, m, size) {
    switch (m.t) {
      case 'join': return join(c, m);
      case 'leave': return leave(c);
      case 'invite': return invite(c, m);
      case 'ping': return send(c, { t: 'pong', at: m.at });
    }
    const room = c.room;
    if (!room) return;
    if (m.t === 'msg') {
      if (size > LIMITS.message) return;
      if (m.to) { const p = room.players.get(m.to); if (p) send(p, { t: 'msg', f: c.pid, d: m.d }); } else cast(room, { t: 'msg', f: c.pid, d: m.d }, c);
    } else if (m.t === 'state') {
      if (typeof m.k !== 'string' || m.k.length > 100 || size > LIMITS.message) return;
      const next = m.v === undefined || m.v === null ? 0 : JSON.stringify(m.v).length + m.k.length;
      const had = room.sizes.get(m.k) || 0;
      if (next && ((!had && room.sizes.size >= LIMITS.stateKeys) || room.bytes - had + next > LIMITS.stateBytes)) return send(c, { t: 'error', code: 'state_full', message: 'Shared state is full.' });
      room.bytes += next - had;
      if (next) { room.sizes.set(m.k, next); room.state.set(m.k, m.v); } else { room.sizes.delete(m.k); room.state.delete(m.k); }
      // Everyone, the sender included, applies changes in the order the server saw them.
      cast(room, { t: 'state', k: m.k, v: next ? m.v : null, f: c.pid });
    } else if (m.t === 'emote') {
      if (EMOTES.includes(m.e) && limiter.take(`emote:${c.pid}`, 8, 10_000)) cast(room, { t: 'emote', f: c.pid, e: m.e });
    }
  }

  function join(c, m) {
    const refuse = (code, message) => send(c, { t: 'error', code, message, join: true });
    if (!limiter.take(`join:${c.ip}`, 60, 60_000)) return refuse('slow', 'Too many attempts. Wait a minute and try again.');
    let game, room;
    if (m.mode === 'code') {
      room = rooms.get(String(m.room || '').toUpperCase());
      if (!room) return refuse('no_room', 'That room has closed or the code is wrong.');
      if (m.game && room.slug !== m.game) return refuse('other_game', 'That room code is for a different game.');
      game = db.get(`${GAME} WHERE g.id=?`, room.gameId);
    } else game = db.get(`${GAME} WHERE g.slug=?`, String(m.game || ''));
    if (!game || game.status === 'removed' || game.owner_banned || (game.status !== 'live' && game.owner_id !== c.user?.id && !room)) return refuse('no_game', 'This game is not available.');
    if (game.max_players < 2) return refuse('solo', 'This game is for one player.');
    leave(c);

    let pid = null;
    const back = room && typeof m.resume === 'string' && room.gone.get(sha(m.resume));
    if (back && back.until > Date.now()) { pid = back.pid; room.gone.delete(sha(m.resume)); }
    if (m.mode === 'quick') {
      for (const r of rooms.values()) {
        if (r.gameId !== game.id || r.private || !r.players.size || r.players.size >= r.max) continue;
        if (c.user && [...r.players.values()].some((p) => blocked(c.user, p.user))) continue;
        if (!room || r.players.size > room.players.size) room = r;
      }
    }
    if (room) {
      if (room.players.size >= room.max) return refuse('full', 'That room is full.');
      if (c.user && [...room.players.values()].some((p) => blocked(c.user, p.user))) return refuse('no_room', 'That room has closed or the code is wrong.');
    } else {
      let code; do code = makeCode(); while (rooms.has(code));
      room = { code, slug: game.slug, title: game.title, gameId: game.id, max: game.max_players, private: m.mode !== 'quick', players: new Map(), state: new Map(), sizes: new Map(), bytes: 0, host: null, gone: new Map(), timer: null, seq: 0 };
      rooms.set(code, room);
    }
    clearTimeout(room.timer); room.timer = null;
    c.pid = pid || `p${++room.seq}`;
    c.resume = crypto.randomBytes(12).toString('hex');
    c.room = room;
    room.players.set(c.pid, c);
    // Two tabs of one account are not two people.
    if (!room.counted && new Set([...room.players.values()].map((p) => (p.user ? p.user.id : p))).size > 1) {
      room.counted = true;
      db.run('INSERT INTO together VALUES (?,?)', room.gameId, Date.now());
    }
    if (!room.host) room.host = c.pid;
    send(c, { t: 'room', code: room.code, game: room.slug, private: room.private, max: room.max, you: c.pid, host: room.host, resume: c.resume, players: [...room.players.values()].map(pub), state: Object.fromEntries(room.state) });
    cast(room, { t: 'join', p: pub(c) }, c);
    if (c.user) announce(c.user.id);
  }

  function leave(c) {
    const room = c.room;
    if (!room) return;
    c.room = null;
    room.players.delete(c.pid);
    room.gone.set(sha(c.resume), { pid: c.pid, until: Date.now() + LIMITS.emptyMs });
    if (room.gone.size > 50) room.gone.delete(room.gone.keys().next().value);
    cast(room, { t: 'leave', id: c.pid });
    if (room.host === c.pid) {
      room.host = room.players.keys().next().value || null;
      if (room.host) cast(room, { t: 'host', id: room.host });
    }
    // Hold an empty room briefly so a dropped connection can come back to it.
    if (!room.players.size) { room.timer = setTimeout(() => rooms.delete(room.code), LIMITS.emptyMs); room.timer.unref(); }
    if (c.user) announce(c.user.id);
  }

  const friendIds = (id) => db.all('SELECT CASE WHEN a=? THEN b ELSE a END id FROM friends WHERE accepted=1 AND (a=? OR b=?)', id, id, id).map((r) => r.id);

  function invite(c, m) {
    if (!c.user || !c.room || !limiter.take(`invite:${c.user.id}`, 20, 60_000)) return;
    const to = db.get('SELECT id FROM users WHERE username=?', String(m.to || ''));
    if (!to || !friendIds(c.user.id).includes(to.id)) return;
    notify(to.id, { kind: 'invite', from: c.user.username, game: c.room.slug, title: c.room.title, room: c.room.code });
  }
  function notify(userId, m) { for (const c of online.get(userId) || []) send(c, { t: 'notify', ...m }); }
  function presence(userId) {
    const set = online.get(userId);
    if (!set) return { online: false };
    for (const c of set) if (c.room) return { online: true, game: c.room.slug, title: c.room.title, room: c.room.players.size < c.room.max ? c.room.code : null };
    return { online: true };
  }
  let closing = false;
  function announce(userId) {
    if (closing) return;
    const u = db.get('SELECT username FROM users WHERE id=?', userId);
    if (!u) return;
    const p = presence(userId);
    for (const id of friendIds(userId)) if (online.has(id)) for (const c of online.get(id)) send(c, { t: 'presence', user: u.username, ...p });
  }

  const beat = setInterval(() => {
    for (const ws of wss.clients) if (ws.waiting) ws.terminate(); else { ws.waiting = true; ws.ping(); }
  }, 30_000);
  beat.unref();

  return {
    notify, presence,
    playersIn(gameId) { let n = 0; for (const r of rooms.values()) if (r.gameId === gameId) n += r.players.size; return n; },
    counts: () => ({ rooms: rooms.size, sockets: wss.clients.size, online: online.size }),
    kickUser(id) { for (const c of [...(online.get(id) || [])]) c.ws.close(1008, 'signed out'); },
    closeGame(id) { for (const r of [...rooms.values()]) if (r.gameId === id) { cast(r, { t: 'error', code: 'closed', message: 'This game was taken down.' }); for (const c of [...r.players.values()]) leave(c); clearTimeout(r.timer); rooms.delete(r.code); } },
    updateGame(id, { max, title }) { for (const r of rooms.values()) if (r.gameId === id) { r.max = max; r.title = title; } },
    close() { closing = true; clearInterval(beat); limiter.stop(); for (const ws of wss.clients) ws.close(1012, 'server restarting'); wss.close(); },
  };
}
