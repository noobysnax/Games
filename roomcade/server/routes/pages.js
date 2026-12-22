import fs from 'node:fs';
import path from 'node:path';
import { legalPages } from '../legal.js';
import { AI_TOOLS, escapeHtml, fail, GENRES, REPORT_REASONS } from '../util.js';
import { EMOTES } from '../realtime.js';

export default function (ctx) {
  const { app, cfg, db, catalog } = ctx;
  const shell = fs.readFileSync(path.join(cfg.root, 'public/shell.html'), 'utf8');
  const legal = legalPages(cfg);
  const settings = JSON.stringify({
    name: cfg.siteName, url: cfg.publicUrl, contact: cfg.contactEmail, genres: GENRES, tools: AI_TOOLS, reasons: REPORT_REASONS, emotes: EMOTES,
    maxMb: cfg.maxUploadMb, legal: Object.fromEntries(Object.entries(legal).map(([k, v]) => [k, v.title])),
  }).replace(/</g, '\\u003c');

  function page(req, reply, { title, description, image, status = 200, noindex = false, body = '' }) {
    const t = title ? `${title} | ${cfg.siteName}` : `${cfg.siteName}: instant games to play with friends`;
    const d = description || 'Free games you can start in seconds and play with friends by sending a link. All made by people using AI. Post your own, too.';
    const url = cfg.publicUrl + req.url.split('?')[0];
    const meta = `<title>${escapeHtml(t)}</title>
<meta name="description" content="${escapeHtml(d)}">
<link rel="canonical" href="${escapeHtml(url)}">
<meta property="og:site_name" content="${escapeHtml(cfg.siteName)}"><meta property="og:type" content="website"><meta property="og:title" content="${escapeHtml(title || t)}">
<meta property="og:description" content="${escapeHtml(d)}"><meta property="og:url" content="${escapeHtml(url)}">
<meta property="og:image" content="${escapeHtml(cfg.publicUrl + (image || '/img/share.png'))}"><meta name="twitter:card" content="summary_large_image">
${noindex ? '<meta name="robots" content="noindex">' : ''}`;
    const out = { '<!--meta-->': meta, '<!--settings-->': settings, '<!--body-->': body && `<div class="wrap read">${body}</div>` };
    return reply.code(status).type('text/html; charset=utf-8').header('Cache-Control', 'no-cache').send(shell.replace(/<!--(?:meta|settings|body)-->/g, (k) => out[k]));
  }
  const sentence = (s) => { const one = s.replace(/\s+/g, ' ').trim(); return one.length > 155 ? `${one.slice(0, 152)}…` : one; };

  const gamePage = (playing) => async (req, reply) => {
    const g = catalog.bySlug(req.params.slug);
    if (!g || g.owner_banned || g.status !== 'live') return page(req, reply, { title: 'Game not found', status: g && !g.owner_banned && g.status !== 'removed' ? 200 : 404, noindex: true });
    const invited = playing && req.query.room;
    const cover = g.cover && !g.cover.endsWith('webp') ? catalog.coverUrl(g) : null;
    return page(req, reply, {
      title: invited ? `Join me in ${g.title}` : g.title, description: sentence(g.description), image: cover, noindex: playing,
      body: `<h1>${escapeHtml(g.title)}</h1><p>${escapeHtml(g.description)}</p><p>By ${escapeHtml(g.owner)}. ${GENRES[g.genre]} game for ${g.max_players > 1 ? `up to ${g.max_players} players` : 'one player'}.</p>`,
    });
  };
  app.get('/game/:slug', gamePage(false));
  app.get('/play/:slug', gamePage(true));
  app.get('/', (req, reply) => page(req, reply, { body: catalog.list({ sort: 'popular', size: 24 }).games.map((g) => `<a href="/game/${g.slug}">${escapeHtml(g.title)}</a>`).join(' ') }));
  for (const [url, title, noindex] of [['/games', 'All games'], ['/library', 'Library', 1], ['/friends', 'Friends', 1], ['/studio', 'Post a game'], ['/login', 'Log in', 1], ['/signup', 'Sign up'],
    ['/settings', 'Settings', 1], ['/verify', 'Confirm your email', 1], ['/forgot', 'Reset your password', 1], ['/reset', 'Choose a new password', 1], ['/admin', 'Admin', 1], ['/report', 'Report something'], ['/make', 'Make a game with AI']]) {
    app.get(url, (req, reply) => page(req, reply, { title, noindex: !!noindex }));
  }
  app.get('/studio/:slug', (req, reply) => page(req, reply, { title: 'Edit game', noindex: true }));
  app.get('/u/:name', (req, reply) => page(req, reply, { title: String(req.params.name).slice(0, 20), noindex: true }));
  for (const [k, v] of Object.entries(legal)) app.get(`/${k}`, (req, reply) => page(req, reply, { title: v.title, body: v.html }));
  app.get('/api/legal/:page', async (req) => (Object.hasOwn(legal, req.params.page) ? legal[req.params.page] : fail(404, 'No such page.')));

  app.get('/healthz', async (req, reply) => { db.get('SELECT 1 x'); reply.header('Cache-Control', 'no-store'); return { ok: true }; });
  app.get('/robots.txt', (req, reply) => reply.type('text/plain').send(`User-agent: *\nDisallow: /api/\nDisallow: /play-files/\nDisallow: /offline/\nSitemap: ${cfg.publicUrl}/sitemap.xml\n`));
  app.get('/sitemap.xml', (req, reply) => {
    const urls = ['/', '/games', '/make', ...Object.keys(legal).map((k) => `/${k}`), ...db.all(`SELECT g.slug FROM games g JOIN users u ON u.id=g.owner_id WHERE g.status='live' AND u.banned=0 ORDER BY g.published_at DESC LIMIT 40000`).map((g) => `/game/${g.slug}`)];
    return reply.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${cfg.publicUrl}${u}</loc></url>`).join('')}</urlset>`);
  });
  app.get('/manifest.webmanifest', (req, reply) => reply.type('application/manifest+json').send({
    name: cfg.siteName, short_name: cfg.siteName.slice(0, 12), description: 'Play, share and download games made with AI.', id: '/', start_url: '/', scope: '/', display: 'standalone',
    background_color: '#1b1f5e', theme_color: '#1b1f5e', categories: ['games', 'entertainment'],
    icons: [{ src: '/img/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/img/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/img/icon-mask.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
    shortcuts: [{ name: 'Library', url: '/library' }, { name: 'Post a game', url: '/studio' }],
  }));

  app.get('/badge.svg', (req, reply) => reply.type('image/svg+xml').header('Cache-Control', 'public, max-age=86400').header('Cross-Origin-Resource-Policy', 'cross-origin')
    .send(`<svg xmlns="http://www.w3.org/2000/svg" width="210" height="48" role="img" aria-label="Play on ${escapeHtml(cfg.siteName)}"><rect width="210" height="48" rx="8" fill="#1b1f5e"/><circle cx="26" cy="24" r="13" fill="#ffd23f"/><path d="M22 17l10 7-10 7z" fill="#1b1f5e"/><text x="50" y="30" font-family="system-ui,sans-serif" font-size="16" font-weight="700" fill="#fff" textLength="${Math.min(148, 60 + cfg.siteName.length * 9)}" lengthAdjust="spacingAndGlyphs">Play on ${escapeHtml(cfg.siteName)}</text></svg>`));

  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/')) return reply.code(404).send({ error: 'Not found' });
    if (req.method !== 'GET' || /\.[a-z0-9]{2,5}$/i.test(req.url.split('?')[0])) return reply.code(404).type('text/plain').send('Not found');
    return page(req, reply, { title: 'Page not found', status: 404, noindex: true });
  });
}
