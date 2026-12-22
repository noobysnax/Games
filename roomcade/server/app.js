import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { openDb } from './db.js';
import { createAuth, SESSION_DAYS } from './auth.js';
import { createMailer } from './mail.js';
import { createCatalog } from './catalog.js';
import { createRealtime } from './realtime.js';
import { createLimiter, DAY, fail, now, sha, token } from './util.js';
import accountRoutes from './routes/account.js';
import gameRoutes from './routes/games.js';
import socialRoutes from './routes/social.js';
import adminRoutes from './routes/admin.js';
import pageRoutes from './routes/pages.js';

export async function createApp(cfg) {
  const db = openDb(cfg.dataDir);
  const auth = createAuth(db);
  const limiter = createLimiter();
  const app = Fastify({ trustProxy: cfg.trustProxy || false, bodyLimit: 256 * 1024, logger: false, routerOptions: { maxParamLength: 400 } });

  const clientIp = (raw) => {
    const direct = raw.socket.remoteAddress || '';
    if (cfg.clientIpHeader) return String(raw.headers[cfg.clientIpHeader] || direct).split(',')[0].trim();
    if (!cfg.trustProxy) return direct;
    const hops = String(raw.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
    return hops[Math.max(0, hops.length - cfg.trustProxy)] || direct;
  };
  const rt = createRealtime({ server: app.server, db, auth, cfg, clientIp });
  const live = {
    playing: (id) => Math.max(rt.playersIn(id), playingNow.get(id) || 0),
  };
  let playingNow = new Map();
  const catalog = createCatalog({ db, cfg, live });
  const refresh = () => {
    playingNow = new Map(db.all('SELECT game_id, COUNT(DISTINCT viewer) n FROM plays WHERE last_at>? GROUP BY 1', now() - 75_000).map((r) => [r.game_id, r.n]));
  };

  // Guests are counted with a hash whose salt is thrown away daily: no cookie, and not traceable later.
  let salt = { day: 0, v: '' };
  const viewer = (req) => {
    if (req.user) return `u${req.user.id}`;
    const day = Math.floor(now() / DAY);
    if (salt.day !== day) salt = { day, v: token() };
    return `g${sha(`${salt.v}|${clientIp(req.raw)}|${req.headers['user-agent'] || ''}`).slice(0, 20)}`;
  };

  const isAdmin = (u) => !!u && !!u.verified && cfg.adminEmails.includes(u.email.toLowerCase());
  const ctx = {
    app, cfg, db, auth, limiter, rt, catalog, mail: createMailer(cfg), clientIp, viewer, isAdmin,
    limit(req, name, max, windowMs, key = clientIp(req.raw)) {
      if (!limiter.take(`${name}:${key}`, max, windowMs)) fail(429, 'Too many tries. Wait a little and try again.');
    },
    need: (req) => req.user || fail(401, 'Log in to do that.', { code: 'login' }),
    needVerified(req) {
      const u = ctx.need(req);
      if (!u.verified) fail(403, 'Confirm your email first. We sent you a link when you signed up.', { code: 'verify' });
      return u;
    },
    needAdmin: (req) => (isAdmin(req.user) ? req.user : fail(404, 'Not found')),
    setSession(reply, t) {
      reply.setCookie('sid', t, { path: '/', httpOnly: true, sameSite: 'lax', secure: cfg.publicUrl.startsWith('https'), maxAge: SESSION_DAYS * 86400 });
    },
    gameDir: (id, v = '') => path.join(cfg.dataDir, 'games', String(id), v),
    async dropFiles(id) {
      await fs.promises.rm(path.join(cfg.dataDir, 'games', String(id)), { recursive: true, force: true });
      for (const k of ['png', 'jpg', 'webp']) await fs.promises.rm(path.join(cfg.dataDir, 'covers', `${id}.${k}`), { force: true });
    },
  };

  await app.register(cookie);
  await app.register(multipart, { limits: { fileSize: cfg.maxUploadMb * 1024 * 1024, files: 1, fields: 5 } });
  await app.register(fastifyStatic, {
    root: path.join(cfg.root, 'public'), prefix: '/', index: false, wildcard: true, cacheControl: false,
    setHeaders(reply, file) {
      const p = file.replaceAll('\\', '/');
      reply.header('Cache-Control', /\.(woff2|png|svg|ico)$/.test(p) ? 'public, max-age=604800' : 'no-cache');
      if (p.endsWith('/sdk.js')) { reply.header('Access-Control-Allow-Origin', '*'); reply.header('Cross-Origin-Resource-Policy', 'cross-origin'); }
    },
  });

  const ws = cfg.publicUrl.replace(/^http/, 'ws');
  const SITE_CSP = [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self'",
    `connect-src 'self' ${ws}`, "frame-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join('; ');

  const home = new URL(cfg.publicUrl).host;
  app.decorateRequest('user', null);
  app.addHook('onRequest', async (req, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff').header('Referrer-Policy', 'strict-origin-when-cross-origin')
      .header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()')
      .header('Cross-Origin-Opener-Policy', 'same-origin').header('Content-Security-Policy', SITE_CSP);
    if (cfg.publicUrl.startsWith('https')) reply.header('Strict-Transport-Security', 'max-age=31536000');
    // One address only. Logging in from any other one would fail, so send people to the real one.
    if (req.headers.host !== home && req.method === 'GET' && req.url !== '/healthz') return reply.redirect(cfg.publicUrl + (req.url.startsWith('/') ? req.url : '/'), 302);
    if (cfg.blockCountries.length && req.url !== '/healthz' && cfg.blockCountries.includes(String(req.headers[cfg.countryHeader] || '').toLowerCase())) {
      return reply.code(451).type('text/plain').send(`${cfg.siteName} is not available in your country yet.`);
    }
    if (req.url.startsWith('/api/')) {
      reply.header('Cache-Control', 'no-store');
      // Every change must come from our own pages. This, plus SameSite cookies, stops cross-site requests.
      if (!['GET', 'HEAD'].includes(req.method) && req.headers.origin !== cfg.publicUrl) return reply.code(403).send({ error: `This request did not come from ${cfg.siteName}.` });
      req.user = auth.userFor(req.cookies.sid);
    }
  });
  app.setErrorHandler((e, req, reply) => {
    let status = e.statusCode || 500, message = e.message;
    if (e.code === 'FST_REQ_FILE_TOO_LARGE') message = `That file is over ${cfg.maxUploadMb} MB. Compress images and audio, then try again.`;
    else if (e.code === 'FST_ERR_CTP_BODY_TOO_LARGE') message = 'That is too large to send.';
    if (status >= 500) { console.error(`${req.method} ${req.url.split('?')[0]}`, e); message = 'Something broke on our side. Try again in a moment.'; }
    reply.code(status).send({ error: message, ...e.extra });
  });

  accountRoutes(ctx); gameRoutes(ctx); socialRoutes(ctx); adminRoutes(ctx); pageRoutes(ctx);

  catalog.refreshStats(); catalog.refreshSimilarity(); refresh();
  const every = (ms, fn) => { const t = setInterval(() => { try { fn(); } catch (e) { console.error('Background job failed', e); } }, ms); t.unref(); return t; };
  const backup = async () => {
    const dir = path.join(cfg.dataDir, 'backups');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `site-${new Date().toISOString().slice(0, 10)}.db`);
    if (!fs.existsSync(file)) await db.raw.backup(file);
    for (const old of fs.readdirSync(dir).filter((f) => f.endsWith('.db')).sort().slice(0, -cfg.backups)) fs.rmSync(path.join(dir, old));
  };
  const timers = [
    every(20_000, refresh), every(60_000, () => catalog.refreshStats()), every(300_000, () => catalog.refreshSimilarity()),
    every(3600_000, () => { auth.sweep(); if (cfg.backups > 0) backup().catch((e) => console.error('Backup failed', e)); }),
  ];
  app.addHook('preClose', async () => rt.close());
  app.addHook('onClose', async () => { timers.forEach(clearInterval); limiter.stop(); db.close(); });
  app.ctx = ctx;
  ctx.backup = backup;
  return app;
}
