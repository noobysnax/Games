import { cleanText, DAY, fail, now, REPORT_REASONS } from '../util.js';

const URGENT = ['minor_safety', 'nonconsensual'];
export default function (ctx) {
  const { app, db, cfg, catalog, needAdmin, mail, rt } = ctx;
  const log = (admin, action, target, note = '') => db.run('INSERT INTO audit (admin_id, action, target, note, at) VALUES (?,?,?,?,?)', admin.id, action, target, note, now());
  const brief = (g) => ({ ...catalog.card(g), status: g.status, description: g.description, howMade: g.how_made, aiTool: g.ai_tool, statusNote: g.status_note, updatedAt: g.updated_at });

  app.get('/api/admin', async (req) => {
    needAdmin(req);
    const one = (sql, ...a) => db.get(sql, ...a).n, t = now();
    return {
      stats: {
        users: one('SELECT COUNT(*) n FROM users'), usersDay: one('SELECT COUNT(*) n FROM users WHERE created_at>?', t - DAY),
        games: one(`SELECT COUNT(*) n FROM games WHERE status='live'`),
        playersDay: one('SELECT COUNT(DISTINCT viewer) n FROM plays WHERE seconds>=10 AND started_at>?', t - DAY),
        playersWeek: one('SELECT COUNT(DISTINCT user_id) n FROM plays WHERE user_id IS NOT NULL AND seconds>=10 AND started_at>?', t - 7 * DAY),
        togetherWeek: one('SELECT COUNT(*) n FROM together WHERE at>?', t - 7 * DAY),
        // Of accounts made 1 to 8 days ago, how many played again a day or more later.
        returned: db.get(`SELECT COUNT(*) made, COALESCE(SUM(EXISTS(SELECT 1 FROM plays p WHERE p.user_id=u.id AND p.seconds>=10 AND p.started_at BETWEEN u.created_at+${DAY} AND u.created_at+${2 * DAY})),0) back FROM users u WHERE created_at BETWEEN ? AND ?`, t - 9 * DAY, t - 2 * DAY),
        ...rt.counts(),
      },
      pending: db.all(`SELECT id FROM games WHERE status='pending' ORDER BY updated_at`).map((g) => brief(catalog.byId(g.id))),
      changed: db.all(`SELECT id FROM games WHERE status='live' AND needs_check=1 ORDER BY updated_at DESC LIMIT 50`).map((g) => brief(catalog.byId(g.id))),
      reports: db.all(`SELECT r.*, g.slug, g.title, g.status game_status, tu.username target, ru.username reporter FROM reports r LEFT JOIN games g ON g.id=r.game_id LEFT JOIN users tu ON tu.id=r.user_id LEFT JOIN users ru ON ru.id=r.reporter_id WHERE r.open=1 ORDER BY r.reason IN ('minor_safety','nonconsensual') DESC, r.at LIMIT 200`)
        .map((r) => ({ id: r.id, reason: REPORT_REASONS[r.reason], urgent: URGENT.includes(r.reason), detail: r.detail, contact: r.contact, at: r.at, dueBy: r.at + 2 * DAY, game: r.slug && { slug: r.slug, title: r.title, status: r.game_status }, user: r.target, reporter: r.reporter })),
      log: db.all('SELECT a.action, a.target, a.note, a.at, u.username admin FROM audit a LEFT JOIN users u ON u.id=a.admin_id ORDER BY a.id DESC LIMIT 30'),
    };
  });

  app.post('/api/admin/games/:slug', async (req) => {
    const admin = needAdmin(req), g = catalog.bySlug(req.params.slug) || fail(404, 'No such game.');
    const { action } = req.body || {}, note = cleanText(req.body?.note, 500), t = now();
    const owner = db.get('SELECT * FROM users WHERE id=?', g.owner_id);
    if (action === 'approve') {
      db.run(`UPDATE games SET status='live', status_note='', needs_check=0, published_at=COALESCE(published_at, ?) WHERE id=?`, t, g.id);
      db.run('UPDATE users SET trusted=1 WHERE id=?', g.owner_id);
      if (g.status === 'pending') mail.send(owner.email, `${g.title} is live`, `Hi ${owner.username},\n\nYour game is live. Share this link and anyone can play it:\n\n${cfg.publicUrl}/game/${g.slug}`);
    } else if (action === 'reject') {
      db.run(`UPDATE games SET status='draft', status_note=? WHERE id=?`, note || 'This game needs changes before it can go live.', g.id);
      rt.closeGame(g.id);
      mail.send(owner.email, `${g.title} needs a change`, `Hi ${owner.username},\n\nYour game is not live yet.\n\n${note || 'It needs changes before it can go live.'}\n\nEdit it and publish again: ${cfg.publicUrl}/studio/${g.slug}`);
    } else if (action === 'remove') {
      db.run(`UPDATE games SET status='removed', status_note=?, needs_check=0 WHERE id=?`, note, g.id);
      rt.closeGame(g.id);
      db.run('UPDATE reports SET open=0 WHERE game_id=?', g.id);
      mail.send(owner.email, `${g.title} was taken down`, `Hi ${owner.username},\n\nWe took this game down because it breaks our rules.\n\n${note}\n\nIf you think this is a mistake, reply to ${cfg.contactEmail}.`);
    } else if (action === 'restore') {
      db.run(`UPDATE games SET status='live', status_note='', published_at=COALESCE(published_at, ?) WHERE id=?`, t, g.id);
    } else if (action === 'checked') db.run('UPDATE games SET needs_check=0 WHERE id=?', g.id);
    else fail(400, 'Unknown action.');
    log(admin, action, g.slug, note);
    return { ok: true };
  });

  app.post('/api/admin/users/:name', async (req) => {
    const admin = needAdmin(req), u = db.get('SELECT * FROM users WHERE username=?', req.params.name) || fail(404, 'No such user.');
    const { action } = req.body || {}, note = cleanText(req.body?.note, 500);
    if (u.id === admin.id) fail(400, 'You can’t do that to yourself.');
    if (action === 'ban') {
      db.run('UPDATE users SET banned=1, trusted=0 WHERE id=?', u.id);
      ctx.auth.endAll(u.id); rt.kickUser(u.id);
      for (const g of db.all('SELECT id FROM games WHERE owner_id=?', u.id)) rt.closeGame(g.id);
      db.run('UPDATE reports SET open=0 WHERE user_id=?', u.id);
    } else if (action === 'unban') db.run('UPDATE users SET banned=0 WHERE id=?', u.id);
    else fail(400, 'Unknown action.');
    log(admin, action, u.username, note);
    return { ok: true };
  });
  app.post('/api/admin/reports/:id/close', async (req) => {
    const admin = needAdmin(req);
    db.run('UPDATE reports SET open=0 WHERE id=?', Number(req.params.id) || 0);
    log(admin, 'close report', String(req.params.id));
    return { ok: true };
  });
}
