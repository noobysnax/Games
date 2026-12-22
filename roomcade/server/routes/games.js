import fs from 'node:fs';
import path from 'node:path';
import { ext, imageKind, injectHead, OFFLINE_LIMIT, packGame, readUpload, TYPES } from '../bundle.js';
import { standalonePage } from '../standalone.js';
import { AI_TOOLS, cleanText, DAY, fail, GENRES, isRude, now, REPORT_REASONS, sha, token } from '../util.js';

const HOUR = 3600_000;
const CDN = 'https://cdn.jsdelivr.net https://unpkg.com https://cdnjs.cloudflare.com https://esm.sh https://ga.jspm.io https://code.jquery.com https://cdn.babylonjs.com https://cdn.tailwindcss.com https://threejs.org';
const FONTS = 'https://fonts.googleapis.com https://fonts.gstatic.com';

export default function (ctx) {
  const { app, db, cfg, catalog, limit, need, needVerified } = ctx;

  const visible = (g, user) => g && g.status !== 'removed' && !g.owner_banned && (g.status === 'live' || (user && (g.owner_id === user.id || ctx.isAdmin(user))));
  const find = (req) => {
    const g = catalog.bySlug(req.params.slug);
    if (!visible(g, req.user)) fail(404, 'That game does not exist or was taken down.');
    return g;
  };
  const mine = (req) => {
    const u = need(req), g = catalog.bySlug(req.params.slug);
    if (!g || g.owner_id !== u.id) fail(404, 'That game is not yours, or does not exist.');
    return g;
  };
  const detail = (g, user) => ({
    ...catalog.card(g), description: g.description, howToPlay: g.how_to_play, aiTool: g.ai_tool, howMade: g.how_made,
    allowDownload: !!g.allow_download, offline: !!g.offline, needsInternet: !!g.needs_internet, size: g.size, updatedAt: g.updated_at,
    plays: g.plays, up: g.up, down: g.down, frame: g.version_id && `/play-files/${g.id}/${g.version_id}/${g.entry.split('/').map(encodeURIComponent).join('/')}`,
    ...(user && (g.owner_id === user.id || ctx.isAdmin(user)) && { status: g.status, statusNote: g.status_note, hasCover: !!g.cover, mine: g.owner_id === user.id }),
  });

  app.get('/api/home', async (req) => {
    const u = req.user;
    const row = (sort, size, extra) => catalog.list({ sort, size, ...extra }).games;
    return {
      recent: u ? catalog.recent(u.id, 8) : [],
      picks: catalog.picksFor(u, 12),
      popular: row('popular', 10), trending: row('trending', 8), multiplayer: row('popular', 8, { multiplayer: true }), fresh: row('new', 8),
    };
  });

  app.get('/api/games', async (req) => {
    const q = req.query;
    const page = Math.min(200, Math.max(1, Math.floor(Number(q.page)) || 1));
    return catalog.list({ sort: q.sort, genre: GENRES[q.genre] ? q.genre : null, q: cleanText(q.q, 80), multiplayer: q.multiplayer === '1', touch: q.touch === '1', page });
  });

  app.get('/api/games/:slug', async (req) => {
    const g = find(req), u = req.user;
    return {
      game: detail(g, u),
      my: u && {
        vote: db.get('SELECT v FROM votes WHERE user_id=? AND game_id=?', u.id, g.id)?.v || 0,
        favorite: !!db.get('SELECT 1 x FROM favorites WHERE user_id=? AND game_id=?', u.id, g.id),
        downloaded: !!db.get('SELECT 1 x FROM downloads WHERE user_id=? AND game_id=?', u.id, g.id),
        score: db.get('SELECT score FROM scores WHERE user_id=? AND game_id=?', u.id, g.id)?.score ?? null,
      },
      scores: db.all('SELECT u.username, u.color, s.score FROM scores s JOIN users u ON u.id=s.user_id WHERE s.game_id=? AND u.banned=0 ORDER BY s.score DESC, s.at LIMIT 10', g.id),
      similar: catalog.similarTo(g),
    };
  });

  // ---- playing ----
  app.post('/api/play', async (req) => {
    limit(req, 'play', 60, 60_000);
    const g = catalog.bySlug(String(req.body?.game || ''));
    if (!visible(g, req.user)) fail(404, 'That game does not exist or was taken down.');
    const id = token(12), t = now();
    if (g.status === 'live') db.run('INSERT INTO plays VALUES (?,?,?,?,?,?,0)', id, g.id, req.user?.id ?? null, ctx.viewer(req), t, t);
    return { id };
  });
  app.post('/api/play/:id/beat', async (req) => {
    const p = db.get('SELECT * FROM plays WHERE id=?', req.params.id);
    if (!p || p.viewer !== ctx.viewer(req)) return { ok: false };
    // Time comes from our clock, and long gaps (a closed laptop) do not count as play.
    const t = now(), gap = (t - p.last_at) / 1000;
    db.run('UPDATE plays SET last_at=?, seconds=seconds+? WHERE id=?', t, gap <= 50 ? Math.round(gap) : 0, p.id);
    return { ok: true };
  });

  app.get('/api/games/:slug/save', async (req) => {
    const u = need(req), g = find(req);
    return { data: JSON.parse(db.get('SELECT data FROM saves WHERE user_id=? AND game_id=?', u.id, g.id)?.data || '{}') };
  });
  app.put('/api/games/:slug/save', async (req) => {
    const u = need(req), g = find(req), d = req.body?.data;
    if (!d || typeof d !== 'object' || Array.isArray(d)) fail(400, 'Bad save data.');
    const text = JSON.stringify(d);
    if (text.length > 200_000) fail(413, 'That save is too large.');
    db.run('INSERT INTO saves VALUES (?,?,?,?) ON CONFLICT DO UPDATE SET data=excluded.data, at=excluded.at', u.id, g.id, text, now());
    return { ok: true };
  });
  app.post('/api/games/:slug/score', async (req) => {
    const u = needVerified(req), g = find(req), s = req.body?.score;
    limit(req, 'score', 60, 60_000, u.id);
    if (typeof s !== 'number' || !Number.isFinite(s) || Math.abs(s) > 1e12) fail(400, 'Bad score.');
    if (g.status !== 'live' || !db.get('SELECT 1 x FROM plays WHERE user_id=? AND game_id=? AND last_at>?', u.id, g.id, now() - 120_000)) return { ok: false };
    db.run('INSERT INTO scores VALUES (?,?,?,?) ON CONFLICT DO UPDATE SET score=excluded.score, at=excluded.at WHERE excluded.score>score', g.id, u.id, s, now());
    return { ok: true, best: db.get('SELECT score FROM scores WHERE game_id=? AND user_id=?', g.id, u.id).score };
  });

  // ---- reactions ----
  app.post('/api/games/:slug/vote', async (req) => {
    const u = need(req), g = find(req), v = Math.sign(Number(req.body?.v) || 0);
    if (g.owner_id === u.id) fail(400, 'You can’t rate your own game.');
    if (v && !db.get('SELECT 1 x FROM plays WHERE user_id=? AND game_id=? AND seconds>=10', u.id, g.id)) fail(400, 'Play it for a moment first, then rate it.');
    if (v) db.run('INSERT INTO votes VALUES (?,?,?,?) ON CONFLICT DO UPDATE SET v=excluded.v, at=excluded.at', u.id, g.id, v, now());
    else db.run('DELETE FROM votes WHERE user_id=? AND game_id=?', u.id, g.id);
    return { vote: v, ...db.get('SELECT COALESCE(SUM(v>0),0) up, COALESCE(SUM(v<0),0) down FROM votes WHERE game_id=?', g.id) };
  });
  app.post('/api/games/:slug/favorite', async (req) => {
    const u = need(req), g = find(req), on = !!req.body?.on;
    if (on) db.run('INSERT OR IGNORE INTO favorites VALUES (?,?,?)', u.id, g.id, now());
    else db.run('DELETE FROM favorites WHERE user_id=? AND game_id=?', u.id, g.id);
    return { favorite: on };
  });
  app.delete('/api/games/:slug/download', async (req) => {
    const u = need(req), g = catalog.bySlug(req.params.slug);
    if (g) db.run('DELETE FROM downloads WHERE user_id=? AND game_id=?', u.id, g.id);
    return { ok: true };
  });
  app.get('/api/library', async (req) => {
    const u = need(req);
    return { downloads: catalog.saved(u.id, 'downloads'), favorites: catalog.saved(u.id, 'favorites'), recent: catalog.recent(u.id, 24) };
  });

  // ---- downloads ----
  const packed = async (g) => {
    if (!g.allow_download) fail(403, 'The creator turned off downloads for this game.');
    if (!g.offline) fail(409, 'This game only works online.');
    return fs.promises.readFile(path.join(ctx.gameDir(g.id, g.version_id), 'packed.html'), 'utf8');
  };
  app.get('/api/games/:slug/download', async (req, reply) => {
    limit(req, 'download', 60, 10 * 60_000);
    const g = find(req);
    const page = standalonePage(cfg, detail(g), await packed(g), { site: false });
    if (g.status === 'live') {
      if (req.user) db.run('INSERT INTO downloads VALUES (?,?,?) ON CONFLICT DO UPDATE SET at=excluded.at', req.user.id, g.id, now());
      else db.run('UPDATE games SET anon_downloads=anon_downloads+1 WHERE id=?', g.id);
    }
    return reply.type('text/html; charset=utf-8').header('Content-Disposition', `attachment; filename="${g.slug}.html"`).send(page);
  });
  // The same page, opened on the site and kept by the service worker for playing with no connection.
  app.get('/offline/:slug', async (req, reply) => {
    limit(req, 'download', 60, 10 * 60_000);
    req.user = ctx.auth.userFor(req.cookies.sid);
    const g = find(req);
    const page = standalonePage(cfg, detail(g), await packed(g), { site: true });
    if (req.user && g.status === 'live') db.run('INSERT INTO downloads VALUES (?,?,?) ON CONFLICT DO UPDATE SET at=excluded.at', req.user.id, g.id, now());
    const ws = cfg.publicUrl.replace(/^http/, 'ws');
    return reply.type('text/html; charset=utf-8').header('Cache-Control', 'no-cache').header('Content-Security-Policy', [
      "default-src 'none'", `script-src 'unsafe-inline' 'unsafe-eval' blob: data: ${CDN}`, `style-src 'unsafe-inline' data: ${CDN} ${FONTS}`,
      `img-src 'self' data: blob: ${CDN}`, `media-src data: blob: ${CDN}`, `font-src data: ${CDN} ${FONTS}`, `connect-src ${ws} data: blob: ${CDN}`,
      'worker-src blob: data:', 'frame-src about: data: blob:', "form-action 'none'", "base-uri 'none'", "frame-ancestors 'none'",
    ].join('; ')).send(page);
  });

  // ---- the game files themselves ----
  // The sandbox header gives every game its own throwaway origin. It cannot read our cookies, storage or pages,
  // even when someone opens its address directly.
  app.get('/play-files/:id/:version/*', async (req, reply) => {
    const { id, version } = req.params, file = req.params['*'];
    const g = /^\d+$/.test(id) && db.get('SELECT g.id, g.status FROM games g JOIN users u ON u.id=g.owner_id WHERE g.id=? AND u.banned=0', Number(id));
    const v = g && g.status !== 'removed' && db.get('SELECT id FROM versions WHERE id=? AND game_id=?', version, g.id);
    const root = v && path.join(ctx.gameDir(g.id, v.id), 'files');
    const full = root && path.join(root, file);
    if (!full || !full.startsWith(root + path.sep) || !TYPES[ext(full)]) return reply.code(404).type('text/plain').send('Not found');
    const stat = await fs.promises.stat(full).catch(() => null);
    if (!stat?.isFile()) return reply.code(404).type('text/plain').header('Access-Control-Allow-Origin', '*').send('Not found');
    const own = `${cfg.publicUrl}/play-files/${g.id}/${v.id}/`, sdk = `${cfg.publicUrl}/sdk.js`;
    reply.type(TYPES[ext(full)]).header('Access-Control-Allow-Origin', '*').header('Cross-Origin-Resource-Policy', 'cross-origin')
      .header('Cross-Origin-Opener-Policy', 'unsafe-none').header('Content-Security-Policy', [
        'sandbox allow-scripts allow-pointer-lock allow-forms', "default-src 'none'", `script-src ${sdk} ${own} 'unsafe-inline' 'unsafe-eval' blob: data: ${CDN}`,
        `style-src ${own} 'unsafe-inline' data: ${CDN} ${FONTS}`, `img-src ${own} data: blob: ${CDN}`, `media-src ${own} data: blob: ${CDN}`,
        `font-src ${own} data: ${CDN} ${FONTS}`, `connect-src ${own} data: blob: ${CDN}`, `worker-src ${own} blob: data:`,
        "frame-src 'none'", "object-src 'none'", "form-action 'none'", `base-uri ${own}`, `frame-ancestors ${cfg.publicUrl}`,
      ].join('; '));
    if (/^html?$/.test(ext(full))) {
      reply.header('Cache-Control', 'no-cache');
      return reply.send(injectHead(await fs.promises.readFile(full, 'utf8'), `<script src="${sdk}"></script>`));
    }
    reply.header('Cache-Control', 'private, max-age=86400, immutable').header('Accept-Ranges', 'bytes');
    // Safari will not play audio or video without range support.
    const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (r && (r[1] || r[2]) && stat.size) {
      const start = r[1] ? Number(r[1]) : Math.max(0, stat.size - Number(r[2]));
      const end = r[1] && r[2] ? Math.min(Number(r[2]), stat.size - 1) : stat.size - 1;
      if (start > end) return reply.code(416).header('Content-Range', `bytes */${stat.size}`).send();
      return reply.code(206).header('Content-Range', `bytes ${start}-${end}/${stat.size}`).header('Content-Length', end - start + 1).send(fs.createReadStream(full, { start, end }));
    }
    return reply.header('Content-Length', stat.size).send(fs.createReadStream(full));
  });

  app.get('/covers/:id', async (req, reply) => {
    const g = db.get('SELECT id, title, genre, cover, status FROM games WHERE id=?', Number(req.params.id) || 0);
    if (!g || g.status === 'removed') return reply.code(404).type('text/plain').send('Not found');
    reply.header('Cache-Control', 'private, max-age=3600').header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    if (g.cover) {
      const kind = g.cover.split('.').pop(), file = path.join(cfg.dataDir, 'covers', `${g.id}.${kind}`);
      if (fs.existsSync(file)) return reply.type(TYPES[kind]).send(fs.createReadStream(file));
    }
    return reply.type('image/svg+xml').send(autoCover(g));
  });

  // ---- posting ----
  async function storeVersion(gameId, filename, buf) {
    const up = readUpload(filename, buf, cfg.maxUploadMb * 1048576);
    let pack;
    try { pack = packGame(up.files, up.entry); } catch (e) { console.error('Could not pack game', e); pack = { html: null, needsInternet: false }; }
    if (pack.html && pack.html.length > OFFLINE_LIMIT * 2) pack.html = null;
    const vid = token(12), dir = ctx.gameDir(gameId, vid), root = path.join(dir, 'files');
    for (const [name, data] of up.files) {
      const full = path.join(root, name);
      if (!full.startsWith(root + path.sep)) fail(400, 'That zip has a file with an unsafe path.');
      await fs.promises.mkdir(path.dirname(full), { recursive: true });
      await fs.promises.writeFile(full, data);
    }
    if (pack.html) await fs.promises.writeFile(path.join(dir, 'packed.html'), pack.html);
    db.run('INSERT INTO versions VALUES (?,?,?,?,?,?,?)', vid, gameId, up.entry, up.size, pack.html ? 1 : 0, pack.needsInternet ? 1 : 0, now());
    db.run('UPDATE games SET version_id=?, updated_at=? WHERE id=?', vid, now(), gameId);
    // Keep the version before this one so people mid-game are not cut off; drop older ones.
    for (const old of db.all('SELECT id FROM versions WHERE game_id=? ORDER BY created_at DESC, rowid DESC LIMIT -1 OFFSET 2', gameId)) {
      db.run('DELETE FROM versions WHERE id=?', old.id);
      await fs.promises.rm(ctx.gameDir(gameId, old.id), { recursive: true, force: true });
    }
    return { skipped: up.skipped?.slice(0, 20) || [] };
  }
  // Uploads are held in memory while they are checked, so take two at a time and let the rest wait.
  let busy = 0;
  const line = [];
  const inTurn = async (fn) => {
    if (busy >= 2) await new Promise((r) => line.push(r)); else busy++;
    try { return await fn(); } finally { if (line.length) line.shift()(); else busy--; }
  };
  const readFile = async (req) => {
    if (!req.isMultipart()) fail(400, 'Choose a file to upload.');
    const part = await req.file();
    if (!part) fail(400, 'Choose a file to upload.');
    const buf = await part.toBuffer();
    // Reading does not always raise the size error itself, so check: a cut-off upload must never be stored.
    if (part.file.truncated || buf.length >= cfg.maxUploadMb * 1048576) fail(413, `That file is over ${cfg.maxUploadMb} MB. Compress images and audio, then try again.`);
    if (!buf.length) fail(400, 'That file is empty.');
    return { name: part.filename || '', buf };
  };
  ctx.storeVersion = storeVersion;

  app.post('/api/games', (req) => inTurn(async () => {
    const u = need(req);
    limit(req, 'upload', 20, HOUR, u.id);
    if (db.get('SELECT COUNT(*) n FROM games WHERE owner_id=?', u.id).n >= cfg.maxGamesPerUser) fail(400, `You have reached the limit of ${cfg.maxGamesPerUser} games. Delete one to post another.`);
    const { name, buf } = await readFile(req);
    const title = cleanText(name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '), 60);
    const slug = `draft-${token(8).toLowerCase().replace(/[^a-z0-9]/g, '0')}`, t = now();
    const g = db.get('INSERT INTO games (slug, owner_id, title, created_at, updated_at) VALUES (?,?,?,?,?) RETURNING id', slug, u.id, /^index$/i.test(title) ? '' : title, t, t);
    try { return { slug, ...(await storeVersion(g.id, name, buf)) }; } catch (e) {
      db.run('DELETE FROM games WHERE id=?', g.id); await ctx.dropFiles(g.id); throw e;
    }
  }));
  app.post('/api/games/:slug/version', (req) => inTurn(async () => {
    const g = mine(req);
    limit(req, 'upload', 20, HOUR, g.owner_id);
    if (g.status === 'removed') fail(403, 'This game was taken down and can’t be updated.');
    const { name, buf } = await readFile(req);
    const r = await storeVersion(g.id, name, buf);
    if (g.status === 'live') {
      if (cfg.reviewMode === 'all') db.run(`UPDATE games SET status='pending' WHERE id=?`, g.id);
      else if (cfg.reviewMode === 'first') db.run('UPDATE games SET needs_check=1 WHERE id=?', g.id);
    }
    return { slug: g.slug, ...r };
  }));

  app.put('/api/games/:slug/cover', { bodyLimit: 3 * 1048576 }, async (req) => {
    const g = mine(req), m = /^data:image\/[a-z]+;base64,([A-Za-z0-9+/=]+)$/.exec(req.body?.image || '');
    limit(req, 'cover', 60, HOUR, g.owner_id);
    const buf = m && Buffer.from(m[1], 'base64'), kind = buf && imageKind(buf);
    if (!kind) fail(400, 'Use a PNG, JPG or WebP picture.');
    for (const k of ['png', 'jpg', 'webp']) await fs.promises.rm(path.join(cfg.dataDir, 'covers', `${g.id}.${k}`), { force: true });
    await fs.promises.writeFile(path.join(cfg.dataDir, 'covers', `${g.id}.${kind}`), buf);
    const cover = `${sha(buf).slice(0, 8)}.${kind}`;
    db.run('UPDATE games SET cover=?, needs_check=CASE WHEN status=? THEN 1 ELSE needs_check END WHERE id=?', cover, cfg.reviewMode === 'none' ? '-' : 'live', g.id);
    return { cover: catalog.coverUrl({ id: g.id, cover }) };
  });

  app.patch('/api/games/:slug', async (req) => {
    const g = mine(req), b = req.body || {}, set = {};
    if (g.status === 'removed') fail(403, 'This game was taken down and can’t be edited.');
    if (b.title !== undefined) { set.title = cleanText(b.title, 60).replace(/\s+/g, ' '); if (set.title.length < 2) fail(400, 'Give your game a title.', { field: 'title' }); }
    if (b.description !== undefined) set.description = cleanText(b.description, 2000);
    if (b.howToPlay !== undefined) set.how_to_play = cleanText(b.howToPlay, 600);
    if (b.howMade !== undefined) set.how_made = cleanText(b.howMade, 4000);
    if (b.genre !== undefined) { if (!GENRES[b.genre]) fail(400, 'Pick a genre.', { field: 'genre' }); set.genre = b.genre; }
    if (b.tags !== undefined) set.tags = JSON.stringify([...new Set((Array.isArray(b.tags) ? b.tags : []).map((t) => cleanText(t, 20).toLowerCase().replace(/[^\p{L}\p{N} -]/gu, '').trim()).filter(Boolean))].slice(0, 6));
    if (b.controls !== undefined) { set.controls = JSON.stringify(['keyboard', 'mouse', 'touch', 'gamepad'].filter((c) => Array.isArray(b.controls) && b.controls.includes(c))); if (set.controls === '[]') fail(400, 'Pick at least one way to control the game.', { field: 'controls' }); }
    if (b.maxPlayers !== undefined) { const n = Math.floor(Number(b.maxPlayers)); if (!(n >= 1 && n <= 16)) fail(400, 'Players must be between 1 and 16.', { field: 'maxPlayers' }); set.max_players = n; }
    if (b.aiTool !== undefined) { if (!AI_TOOLS.includes(b.aiTool)) fail(400, 'Pick the AI you used.', { field: 'aiTool' }); set.ai_tool = b.aiTool; }
    if (b.rating !== undefined) set.rating = b.rating === 'teen' ? 'teen' : 'everyone';
    if (b.allowDownload !== undefined) set.allow_download = b.allowDownload ? 1 : 0;
    for (const k of ['title', 'description', 'how_to_play', 'how_made', 'tags']) if (set[k] && isRude(set[k])) fail(400, 'Please take out the slurs or sexual words, then save again.', { field: k === 'how_to_play' ? 'howToPlay' : k === 'how_made' ? 'howMade' : k });
    const keys = Object.keys(set);
    if (keys.length) db.run(`UPDATE games SET ${keys.map((k) => `${k}=?`).join(', ')}, updated_at=? WHERE id=?`, ...keys.map((k) => set[k]), now(), g.id);
    if (g.status === 'live' && cfg.reviewMode !== 'none' && ['title', 'description', 'how_to_play', 'how_made'].some((k) => k in set && set[k] !== g[k])) db.run('UPDATE games SET needs_check=1 WHERE id=?', g.id);
    const after = catalog.byId(g.id);
    ctx.rt.updateGame(g.id, { max: after.max_players, title: after.title });
    return { game: detail(after, req.user) };
  });

  app.post('/api/games/:slug/publish', async (req) => {
    const u = needVerified(req), g = mine(req);
    if (g.status === 'live' || g.status === 'pending') return { slug: g.slug, status: g.status };
    if (g.status === 'removed') fail(403, 'This game was taken down and can’t be published.');
    if (req.body?.rights !== true) fail(400, 'Confirm that you made this game and are allowed to share it.', { field: 'rights' });
    if (g.title.length < 2) fail(400, 'Give your game a title.', { field: 'title' });
    if (g.description.length < 10) fail(400, 'Describe your game in a sentence or two.', { field: 'description' });
    if (!g.ai_tool) fail(400, 'Pick the AI you used.', { field: 'aiTool' });
    limit(req, 'publish', 10, DAY, u.id);
    let slug = g.slug;
    if (slug.startsWith('draft-')) {
      const base = g.title.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'game';
      slug = base.startsWith('draft-') ? `game-${base}` : base;
      for (let n = 2; db.get('SELECT 1 x FROM games WHERE slug=?', slug); n++) slug = `${base}-${n}`;
    }
    const open = cfg.reviewMode === 'none' || (cfg.reviewMode === 'first' && u.trusted);
    const t = now();
    db.run('UPDATE games SET slug=?, status=?, status_note=?, needs_check=?, published_at=?, updated_at=? WHERE id=?', slug, open ? 'live' : 'pending', '', open && cfg.reviewMode !== 'none' ? 1 : 0, open ? (g.published_at || t) : g.published_at, t, g.id);
    if (!open) for (const to of cfg.adminEmails) ctx.mail.send(to, `New game to check: ${g.title}`, `${u.username} wants to publish "${g.title}".\n\nPlay it and approve it here: ${cfg.publicUrl}/admin`);
    return { slug, status: open ? 'live' : 'pending' };
  });
  app.post('/api/games/:slug/unpublish', async (req) => {
    const g = mine(req);
    if (g.status === 'removed') fail(403, 'This game was taken down.');
    db.run(`UPDATE games SET status='draft' WHERE id=?`, g.id);
    ctx.rt.closeGame(g.id);
    return { ok: true };
  });
  app.delete('/api/games/:slug', async (req) => {
    const g = mine(req);
    ctx.rt.closeGame(g.id);
    db.run('DELETE FROM games WHERE id=?', g.id);
    await ctx.dropFiles(g.id);
    return { ok: true };
  });

  app.get('/api/studio', async (req) => {
    const u = need(req);
    const games = db.all('SELECT id FROM games WHERE owner_id=? ORDER BY updated_at DESC', u.id).map(({ id }) => {
      const g = catalog.byId(id);
      const days = Object.fromEntries(db.all(`SELECT CAST((? - started_at)/${DAY} AS INTEGER) d, COUNT(DISTINCT viewer) n FROM plays WHERE game_id=? AND seconds>=10 AND started_at>? AND (user_id IS NULL OR user_id<>?) GROUP BY 1`, now(), id, now() - 14 * DAY, u.id).map((r) => [r.d, r.n]));
      return {
        ...detail(g, u), players7: g.players_7, avgMinutes: Math.round(g.avg_minutes * 10) / 10,
        favorites: db.get('SELECT COUNT(*) n FROM favorites WHERE game_id=?', id).n, downloads: g.anon_downloads + db.get('SELECT COUNT(*) n FROM downloads WHERE game_id=?', id).n,
        daily: Array.from({ length: 14 }, (_, i) => days[13 - i] || 0),
      };
    });
    return { games };
  });

  // ---- reports: open to everyone, account or not ----
  app.post('/api/report', async (req) => {
    limit(req, 'report', 15, HOUR);
    const b = req.body || {}, u = req.user;
    if (!REPORT_REASONS[b.reason]) fail(400, 'Pick a reason.', { field: 'reason' });
    const g = b.game ? catalog.bySlug(String(b.game)) : null;
    const target = b.user ? db.get('SELECT id FROM users WHERE username=?', String(b.user)) : null;
    const contact = cleanText(b.contact, 200), detailText = cleanText(b.detail, 4000);
    if (!g && !target && !detailText) fail(400, 'Tell us what to look at. Paste the link or name.', { field: 'detail' });
    if (['nonconsensual', 'copyright'].includes(b.reason) && !u && !contact) fail(400, 'Leave an email so we can reply to you.', { field: 'contact' });
    if (u && db.get('SELECT 1 x FROM reports WHERE reporter_id=? AND open=1 AND reason=? AND game_id IS ? AND user_id IS ? AND at>?', u.id, b.reason, g?.id ?? null, target?.id ?? null, now() - DAY)) return { ok: true, ref: 'already sent' };
    const { lastInsertRowid } = db.run('INSERT INTO reports (reporter_id, game_id, user_id, reason, detail, contact, at) VALUES (?,?,?,?,?,?,?)', u?.id ?? null, g?.id ?? null, target?.id ?? null, b.reason, detailText, contact || u?.email || '', now());
    if (g?.status === 'live' && b.reason !== 'broken') {
      // Several separate, confirmed people reporting takes a game offline until an admin looks.
      const n = db.get(`SELECT COUNT(DISTINCT r.reporter_id) n FROM reports r JOIN users u ON u.id=r.reporter_id WHERE r.game_id=? AND r.open=1 AND r.reason<>'broken' AND u.verified=1 AND u.created_at<?`, g.id, now() - DAY).n;
      const urgent = ['minor_safety', 'nonconsensual', 'sexual'].includes(b.reason);
      if (n >= (urgent ? 2 : 5)) {
        db.run(`UPDATE games SET status='pending', status_note='Hidden while we look at reports.' WHERE id=?`, g.id);
        ctx.rt.closeGame(g.id);
      }
    }
    if (['minor_safety', 'nonconsensual'].includes(b.reason)) for (const to of cfg.adminEmails) ctx.mail.send(to, 'Urgent report: act within 48 hours', `Someone reported: ${REPORT_REASONS[b.reason]}\n\nOpen ${cfg.publicUrl}/admin to deal with it.`);
    return { ok: true, ref: `R${lastInsertRowid}` };
  });
}

/** A cover drawn from the title, for games without a picture. */
function autoCover(g) {
  const pal = [['#ff5c8a', '#ffd23f'], ['#2ec4b6', '#1b1f5e'], ['#ffd23f', '#e2417a'], ['#6c63ff', '#2ec4b6'], ['#ff8a3d', '#1b1f5e'], ['#36a9e1', '#ffd23f']];
  let h = [...`${g.id}${g.title}`].reduce((n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const rnd = () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 2 ** 32; };
  const [bg, fg] = pal[h % pal.length];
  let cells = '';
  for (let y = 0; y < 5; y++) for (let x = 0; x < 4; x++) if (rnd() > 0.45) for (const cx of [x, 7 - x]) cells += `<rect x="${160 + cx * 40}" y="${100 + y * 40}" width="40.5" height="40.5"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><rect width="640" height="400" fill="${bg}"/><g fill="${fg}">${cells}</g></svg>`;
}
