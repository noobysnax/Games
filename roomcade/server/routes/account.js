import { ageFrom, checkPassword, hashPassword, validatePassword } from '../auth.js';
import { DAY, fail, GENRES, isRude, now } from '../util.js';

const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;.]{2,}$/;
const HOUR = 3600_000;

export default function (ctx) {
  const { app, db, cfg, auth, mail, limit, need, limiter } = ctx;

  const me = (u) => u && {
    username: u.username, email: u.email, color: u.color, verified: !!u.verified, interests: JSON.parse(u.interests),
    admin: ctx.isAdmin(u), personalized: ctx.catalog.canPersonalize(u),
    requests: db.get('SELECT COUNT(*) n FROM friends WHERE b=? AND accepted=0', u.id).n,
  };
  const pickInterests = (v) => (Array.isArray(v) ? [...new Set(v)].filter((g) => GENRES[g]).slice(0, 6) : []);
  const sendVerify = (u) => mail.send(u.email, `Confirm your email for ${cfg.siteName}`,
    `Hi ${u.username},\n\nOpen this link to confirm your email. It works for 3 days.\n\n${cfg.publicUrl}/verify?token=${auth.newToken(u.id, 'verify', 3 * DAY)}\n\nIf you did not sign up, ignore this email.`);

  app.get('/api/me', async (req) => ({ me: me(req.user) }));

  app.post('/api/signup', async (req, reply) => {
    limit(req, 'signup', 10, HOUR);
    const { username, email, password, birthday, interests, agree } = req.body || {};
    // Someone who was turned away for their age should not simply try another birthday.
    if (req.cookies.nb) fail(403, 'We can’t create an account for you right now.');
    const name = String(username || '').trim(), mailTo = String(email || '').trim();
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(name)) fail(400, 'Usernames are 3 to 20 letters, numbers or underscores.', { field: 'username' });
    if (isRude(name) || /^(admin|moderator|mod|staff|support|guest\d*|official|system)$/i.test(name) || name.toLowerCase().includes(cfg.siteName.toLowerCase().replace(/\W/g, ''))) fail(400, 'Pick a different username.', { field: 'username' });
    if (mailTo.length > 200 || !EMAIL.test(mailTo)) fail(400, 'Enter a working email address.', { field: 'email' });
    validatePassword(password, name);
    const age = ageFrom(birthday);
    if (age === null || age > 120) fail(400, 'Enter your full birthday.', { field: 'birthday' });
    if (agree !== true) fail(400, 'Agree to the terms and privacy policy to continue.', { field: 'agree' });
    if (age < cfg.minAge) {
      reply.setCookie('nb', '1', { path: '/', httpOnly: true, sameSite: 'lax', secure: cfg.publicUrl.startsWith('https'), maxAge: 86400 });
      fail(403, 'We can’t create an account for you right now.');
    }
    if (db.get('SELECT 1 x FROM users WHERE username=?', name)) fail(409, 'That username is taken.', { field: 'username' });
    if (db.get('SELECT 1 x FROM users WHERE email=?', mailTo)) fail(409, 'There is already an account with that email. Log in instead.', { field: 'email' });
    const hash = await hashPassword(password);
    let u;
    try {
      // Only the birth year is kept, not the full birthday.
      u = db.get('INSERT INTO users (username,email,pass_hash,birth_year,interests,color,created_at) VALUES (?,?,?,?,?,?,?) RETURNING *',
        name, mailTo, hash, Number(birthday.slice(0, 4)), JSON.stringify(pickInterests(interests)), Math.floor(Math.random() * 8), now());
    } catch (e) {
      if (String(e.code).startsWith('SQLITE_CONSTRAINT')) fail(409, 'That username or email is taken.', { field: 'username' });
      throw e;
    }
    ctx.setSession(reply, auth.newSession(u.id));
    sendVerify(u);
    return { me: me(u) };
  });

  app.post('/api/login', async (req, reply) => {
    const id = String(req.body?.login || '').trim(), pw = String(req.body?.password || '');
    limit(req, 'login', 30, 15 * 60_000);
    if (!limiter.take(`login-as:${id.toLowerCase()}`, 12, 15 * 60_000)) fail(429, 'Too many tries for that account. Wait 15 minutes or reset your password.');
    const u = db.get('SELECT * FROM users WHERE email=? OR username=?', id, id);
    if (pw.length > 200 || !(await checkPassword(pw, u?.pass_hash)) || !u) fail(401, 'That username or password is not right.');
    if (u.banned) fail(403, `This account is suspended. Write to ${cfg.contactEmail || 'the site owner'} to appeal.`);
    limiter.clear(`login-as:${id.toLowerCase()}`);
    ctx.setSession(reply, auth.newSession(u.id));
    return { me: me(u) };
  });

  app.post('/api/logout', async (req, reply) => {
    auth.endSession(req.cookies.sid);
    reply.clearCookie('sid', { path: '/' });
    return { ok: true };
  });

  app.post('/api/verify', async (req) => {
    limit(req, 'verify', 30, HOUR);
    const id = auth.useToken(req.body?.token, 'verify');
    if (!id) {
      if (req.user?.verified) return { ok: true };
      fail(400, 'That link has expired or was already used. Send yourself a new one from Settings.');
    }
    db.run('UPDATE users SET verified=1 WHERE id=?', id);
    return { ok: true };
  });
  app.post('/api/verify/resend', async (req) => {
    const u = need(req);
    limit(req, 'resend', 4, HOUR, u.id);
    if (!u.verified && !(await sendVerify(u))) fail(502, 'The email could not be sent. Try again in a few minutes.');
    return { ok: true };
  });

  app.post('/api/forgot', async (req) => {
    limit(req, 'forgot', 8, HOUR);
    const u = db.get('SELECT * FROM users WHERE email=?', String(req.body?.email || '').trim());
    if (u && !u.banned && limiter.take(`forgot-to:${u.id}`, 3, HOUR)) {
      mail.send(u.email, `Reset your ${cfg.siteName} password`, `Hi ${u.username},\n\nOpen this link to choose a new password. It works for 1 hour.\n\n${cfg.publicUrl}/reset?token=${auth.newToken(u.id, 'reset', HOUR)}\n\nIf you did not ask for this, ignore this email. Your password stays the same.`);
    }
    return { ok: true };
  });
  app.post('/api/reset', async (req, reply) => {
    limit(req, 'reset', 20, HOUR);
    validatePassword(req.body?.password);
    const id = auth.useToken(req.body?.token, 'reset');
    if (!id) fail(400, 'That link has expired or was already used. Ask for a new one.');
    db.run('UPDATE users SET pass_hash=?, verified=1 WHERE id=?', await hashPassword(req.body.password), id);
    auth.endAll(id);
    ctx.rt.kickUser(id);
    const u = db.get('SELECT * FROM users WHERE id=?', id);
    if (u.banned) fail(403, 'This account is suspended.');
    ctx.setSession(reply, auth.newSession(id));
    return { me: me(u) };
  });

  app.patch('/api/me', async (req) => {
    const u = need(req), b = req.body || {};
    if (b.interests !== undefined) db.run('UPDATE users SET interests=? WHERE id=?', JSON.stringify(pickInterests(b.interests)), u.id);
    if (Number.isInteger(b.color) && b.color >= 0 && b.color < 8) db.run('UPDATE users SET color=? WHERE id=?', b.color, u.id);
    if (b.newPassword !== undefined) {
      limit(req, 'chpw', 10, HOUR, u.id);
      if (!(await checkPassword(String(b.password || ''), u.pass_hash))) fail(400, 'Your current password is not right.', { field: 'password' });
      validatePassword(b.newPassword, u.username);
      db.run('UPDATE users SET pass_hash=? WHERE id=?', await hashPassword(b.newPassword), u.id);
      auth.endAll(u.id, req.cookies.sid);
    }
    return { me: me(db.get('SELECT * FROM users WHERE id=?', u.id)) };
  });

  app.get('/api/me/export', async (req, reply) => {
    const u = need(req);
    limit(req, 'export', 5, HOUR, u.id);
    const q = (sql) => db.all(sql, u.id);
    reply.header('Content-Disposition', `attachment; filename="${u.username}-data.json"`);
    return {
      account: { username: u.username, email: u.email, birthYear: u.birth_year, verified: !!u.verified, interests: JSON.parse(u.interests), createdAt: new Date(u.created_at) },
      games: q('SELECT slug,title,description,genre,tags,status,how_made,created_at FROM games WHERE owner_id=?'),
      plays: q('SELECT g.slug,p.started_at,p.seconds FROM plays p JOIN games g ON g.id=p.game_id WHERE p.user_id=?'),
      votes: q('SELECT g.slug,x.v,x.at FROM votes x JOIN games g ON g.id=x.game_id WHERE x.user_id=?'),
      favorites: q('SELECT g.slug,x.at FROM favorites x JOIN games g ON g.id=x.game_id WHERE x.user_id=?'),
      downloads: q('SELECT g.slug,x.at FROM downloads x JOIN games g ON g.id=x.game_id WHERE x.user_id=?'),
      scores: q('SELECT g.slug,x.score,x.at FROM scores x JOIN games g ON g.id=x.game_id WHERE x.user_id=?'),
      saves: q('SELECT g.slug,x.data,x.at FROM saves x JOIN games g ON g.id=x.game_id WHERE x.user_id=?'),
      friends: db.all('SELECT u.username,f.accepted FROM friends f JOIN users u ON u.id=CASE WHEN f.a=? THEN f.b ELSE f.a END WHERE f.a=? OR f.b=?', u.id, u.id, u.id),
      blocked: q('SELECT u.username FROM blocks b JOIN users u ON u.id=b.target_id WHERE b.user_id=?'),
      reports: q('SELECT reason,detail,at FROM reports WHERE reporter_id=?'),
    };
  });

  app.delete('/api/me', async (req, reply) => {
    const u = need(req);
    limit(req, 'delme', 10, HOUR, u.id);
    if (!(await checkPassword(String(req.body?.password || ''), u.pass_hash))) fail(400, 'That password is not right.', { field: 'password' });
    const games = db.all('SELECT id FROM games WHERE owner_id=?', u.id);
    for (const g of games) ctx.rt.closeGame(g.id);
    ctx.rt.kickUser(u.id);
    db.run('DELETE FROM users WHERE id=?', u.id);
    for (const g of games) await ctx.dropFiles(g.id);
    reply.clearCookie('sid', { path: '/' });
    return { ok: true };
  });
}
