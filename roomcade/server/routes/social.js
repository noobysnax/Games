import { fail, now } from '../util.js';

const HOUR = 3600_000;
export default function (ctx) {
  const { app, db, rt, limit, need, needVerified } = ctx;
  const byName = (n) => db.get('SELECT id, username, color, banned, created_at FROM users WHERE username=?', String(n || '')) || fail(404, 'No one has that username.');
  const link = (a, b) => db.get('SELECT * FROM friends WHERE (a=? AND b=?) OR (a=? AND b=?)', a, b, b, a);
  const hasBlocked = (a, b) => !!db.get('SELECT 1 x FROM blocks WHERE user_id=? AND target_id=?', a, b);

  app.get('/api/friends', async (req) => {
    const u = need(req);
    const rows = db.all('SELECT f.*, o.username, o.color, o.id oid FROM friends f JOIN users o ON o.id=CASE WHEN f.a=? THEN f.b ELSE f.a END WHERE (f.a=? OR f.b=?) AND o.banned=0 ORDER BY o.username', u.id, u.id, u.id);
    const slim = (r) => ({ username: r.username, color: r.color });
    return {
      friends: rows.filter((r) => r.accepted).map((r) => ({ ...slim(r), ...rt.presence(r.oid) })),
      incoming: rows.filter((r) => !r.accepted && r.b === u.id).map(slim),
      outgoing: rows.filter((r) => !r.accepted && r.a === u.id).map(slim),
      blocked: db.all('SELECT o.username, o.color FROM blocks b JOIN users o ON o.id=b.target_id WHERE b.user_id=?', u.id),
    };
  });

  app.post('/api/friends/:name', async (req) => {
    const u = needVerified(req);
    limit(req, 'friend', 40, HOUR, u.id);
    const o = byName(req.params.name);
    if (o.id === u.id) fail(400, 'That is you.');
    const f = link(u.id, o.id);
    if (f?.accepted) return { state: 'friends' };
    if (f && f.b === u.id) {
      db.run('UPDATE friends SET accepted=1, at=? WHERE a=? AND b=?', now(), f.a, f.b);
      rt.notify(o.id, { kind: 'accepted', from: u.username });
      return { state: 'friends' };
    }
    if (f) return { state: 'sent' };
    if (hasBlocked(u.id, o.id)) fail(400, `Unblock ${o.username} first.`);
    if (db.get('SELECT COUNT(*) n FROM friends WHERE a=? OR b=?', u.id, u.id).n >= 500) fail(400, 'Your friends list is full.');
    // If they blocked you, say nothing: it looks like any unanswered request.
    if (!hasBlocked(o.id, u.id) && !o.banned) {
      db.run('INSERT INTO friends VALUES (?,?,0,?)', u.id, o.id, now());
      rt.notify(o.id, { kind: 'request', from: u.username });
    }
    return { state: 'sent' };
  });
  app.delete('/api/friends/:name', async (req) => {
    const u = need(req), o = byName(req.params.name);
    db.run('DELETE FROM friends WHERE (a=? AND b=?) OR (a=? AND b=?)', u.id, o.id, o.id, u.id);
    return { state: 'none' };
  });
  app.post('/api/blocks/:name', async (req) => {
    const u = need(req), o = byName(req.params.name);
    if (o.id === u.id) fail(400, 'That is you.');
    db.run('INSERT OR IGNORE INTO blocks VALUES (?,?)', u.id, o.id);
    db.run('DELETE FROM friends WHERE (a=? AND b=?) OR (a=? AND b=?)', u.id, o.id, o.id, u.id);
    return { ok: true };
  });
  app.delete('/api/blocks/:name', async (req) => {
    const u = need(req), o = byName(req.params.name);
    db.run('DELETE FROM blocks WHERE user_id=? AND target_id=?', u.id, o.id);
    return { ok: true };
  });

  app.get('/api/users/:name', async (req) => {
    const o = byName(req.params.name), u = req.user;
    if (o.banned) fail(404, 'No one has that username.');
    let relation = 'none';
    if (u?.id === o.id) relation = 'me';
    else if (u) {
      const f = link(u.id, o.id);
      if (hasBlocked(u.id, o.id)) relation = 'blocked';
      else if (f) relation = f.accepted ? 'friends' : f.a === u.id ? 'sent' : 'incoming';
    }
    return { username: o.username, color: o.color, joined: o.created_at, relation, games: ctx.catalog.list({ owner: o.id, sort: 'popular', size: 60 }).games };
  });
}
