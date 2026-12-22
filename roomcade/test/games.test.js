import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { strToU8, zipSync } from 'fflate';
import { packGame, readUpload } from '../server/bundle.js';
import { boot, Person } from './helpers.js';

let site, admin, maker, fan;
before(async () => { site = await boot(); admin = await new Person(site).member('admin_1', { email: 'admin@example.com' }); maker = await new Person(site).member('maker'); fan = await new Person(site).member('fan'); });
beforeEach(() => ['signup', 'report'].forEach((k) => site.app.ctx.limiter.clear(`${k}:127.0.0.1`)));
after(() => site.stop());
const played = (p, slug, seconds = 60, ago = 0) => { const g = site.db.get('SELECT id FROM games WHERE slug=?', slug); const t = Date.now() - ago; site.db.run('INSERT INTO plays VALUES (?,?,?,?,?,?,?)', `${Math.random()}`, g.id, p.id, `u${p.id}`, t, t, seconds); };
const zip = (o) => Buffer.from(zipSync(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? strToU8(v) : v]))));

test('first game waits for a check, the next goes straight out, and new posters must confirm email', async () => {
  const newbie = new Person(site); await newbie.signup('newbie');
  const up = await newbie.upload('/api/games', 'a.html', '<p>hi</p>');
  await newbie.req('PATCH', `/api/games/${up.data.slug}`, { title: 'Hi', description: 'long enough text', aiTool: 'Claude' });
  assert.equal((await newbie.post(`/api/games/${up.data.slug}/publish`, { rights: true })).data.code, 'verify');

  const g = await maker.publish('Star Farm!');
  assert.deepEqual(g, { slug: 'star-farm', status: 'pending' });
  assert.equal((await fan.get('/api/games/star-farm')).status, 404);
  assert.equal((await maker.get('/api/games/star-farm')).status, 200);
  assert.equal((await fan.get('/api/admin')).status, 404);
  assert.equal((await admin.get('/api/admin')).data.pending[0].slug, 'star-farm');
  assert.equal((await admin.post('/api/admin/games/star-farm', { action: 'approve' })).status, 200);
  assert.equal((await fan.get('/api/games/star-farm')).status, 200);
  const second = await maker.publish('Star Farm!');
  assert.deepEqual(second, { slug: 'star-farm-2', status: 'live' });
  assert.ok((await admin.get('/api/admin')).data.changed.some((x) => x.slug === 'star-farm-2'));
});
test('other people cannot change or delete a game', async () => {
  for (const [m, u] of [['PATCH', ''], ['DELETE', ''], ['POST', '/publish'], ['POST', '/unpublish'], ['PUT', '/cover']]) assert.equal((await fan.req(m, `/api/games/star-farm${u}`, {})).status, 404, m + u);
  assert.equal((await fan.upload('/api/games/star-farm/version', 'x.html', '<p>')).status, 404);
});
test('game files are sealed off from the site', async () => {
  const { game } = (await fan.get('/api/games/star-farm')).data, r = await fan.get(game.frame), csp = r.headers.get('content-security-policy');
  assert.equal(r.status, 200);
  assert.match(csp, /^sandbox allow-scripts allow-pointer-lock allow-forms;/);
  assert.doesNotMatch(csp, /allow-same-origin|allow-popups|allow-top/);
  assert.match(r.data, /<script src="[^"]+\/sdk\.js">/);
  for (const bad of ['../packed.html', '..%2fpacked.html', '%2e%2e/packed.html', '..%2f..%2f..%2f..%2fsite.db', 'nope.html']) assert.notEqual((await fan.get(game.frame.replace('index.html', bad))).data.includes?.('canvas'), true, bad);
});
test('uploads: folders, bad files and traps', async () => {
  const files = readUpload('g.zip', zip({ 'my-game/dist/index.html': '<script src="/assets/a.js"></script>', 'my-game/dist/assets/a.js': '1', 'my-game/readme.exe': 'x', '__MACOSX/x.js': '' }), 1e6);
  assert.deepEqual([...files.files.keys()].sort(), ['assets/a.js', 'index.html']);
  assert.match(Buffer.from(files.files.get('index.html')).toString(), /src="\.\/assets\/a\.js"/);
  assert.throws(() => readUpload('g.zip', zip({ '../../evil.js': '1', 'index.html': '<p>' }), 1e6), /unsafe path/);
  assert.throws(() => readUpload('g.zip', zip({ 'a.js': '1' }), 1e6), /No index\.html/);
  assert.throws(() => readUpload('g.zip', zip({ 'index.html': '<p>', 'big.txt': new Uint8Array(5e6) }), 1e6), /Unzipped/);
  assert.throws(() => readUpload('g.zip', Buffer.from('PK broken'), 1e6), /could not be opened/);
  assert.throws(() => readUpload('g.png', Buffer.from('x'), 1e6), /Upload an/);
  // A zip that lies about how big it is inside.
  const liar = zip({ 'index.html': '<p>', 'big.txt': new Uint8Array(5e6) }), at = liar.lastIndexOf(Buffer.from('big.txt'));
  liar.writeUInt32LE(10, at - 46 + 24);
  let size = 0; try { size = readUpload('g.zip', liar, 1e6).size; } catch { /* refused is fine too */ }
  assert.ok(size < 1e6);
  const r = await fan.upload('/api/games', 'x.html', Buffer.alloc(41 * 1048576, 'a'));
  assert.equal(r.status, 413); assert.match(r.data.error, /40 MB/);
});
test('packing puts every local file inside one page', () => {
  const f = new Map(Object.entries({
    'index.html': '<!doctype html><html><head><link rel="stylesheet" href="s.css"><script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three","mine":"./lib/a.js"}}</script></head><body><img src="p.png"><script defer src="old.js"></script><script type="module" src="./main.js"></script></body></html>',
    's.css': 'body{background:url(p.png)}', 'p.png': 'PNG', 'old.js': 'window.x="</script>"', 'main.js': "import a from './lib/a.js';import {b} from \"./lib/b.js\";import 'three'", 'lib/a.js': "import '../lib/b.js'; export default 1", 'lib/b.js': "import './a.js'; export const b=2", 'lvl/1.json': '{}',
  }).map(([k, v]) => [k, Buffer.from(v)]));
  const { html, needsInternet } = packGame(f, 'index.html');
  assert.equal(needsInternet, true);
  const map = JSON.parse(/<script type="importmap">(.*?)<\/script>/.exec(html)[1]).imports;
  assert.deepEqual(Object.keys(map).sort(), ['mine', 'pc:/lib/a.js', 'pc:/lib/b.js', 'three']);
  assert.equal(map.mine, 'pc:/lib/a.js');
  assert.match(Buffer.from(map['pc:/lib/a.js'].split(',')[1], 'base64').toString(), /import 'pc:\/lib\/b\.js'/);
  assert.match(html, /__pcFiles=\{.*"lvl\/1\.json":"data:application\/json/);
  assert.doesNotMatch(html, /(?:src|href)="(?!data:)/);
});
test('counting: the maker, short plays and repeat plays do not inflate popularity', async () => {
  played(maker, 'star-farm-2', 600); played(fan, 'star-farm-2', 5);
  site.app.ctx.catalog.refreshStats();
  assert.equal((await fan.get('/api/games/star-farm-2')).data.game.players, 0);
  for (const ago of [1000, 2000, 5000]) played(fan, 'star-farm-2', 60, ago); // same day, different moments
  site.app.ctx.catalog.refreshStats();
  assert.equal((await fan.get('/api/games/star-farm-2')).data.game.players, 1);
  assert.equal((await fan.get('/api/games?sort=popular')).data.games[0].slug, 'star-farm-2');
  assert.equal((await maker.get('/api/studio')).data.games.find((g) => g.slug === 'star-farm-2').daily.at(-1), 1);
});
test('trending favors recent plays, popular favors more people', async () => {
  await maker.publish('Old Hit'); await maker.publish('New Spark');
  const crowd = await Promise.all(Array.from({ length: 6 }, async (_, i) => { site.db.run("INSERT INTO users (username,email,pass_hash,birth_year,created_at) VALUES (?,?,'x',1990,1)", `c${i}`, `c${i}@e.co`); return site.db.get('SELECT id FROM users WHERE username=?', `c${i}`); }));
  crowd.forEach((c) => played(c, 'old-hit', 300, 20 * 86400_000)); crowd.slice(0, 4).forEach((c) => played(c, 'new-spark', 300));
  site.app.ctx.catalog.refreshStats();
  assert.equal((await fan.get('/api/games?sort=popular')).data.games[0].slug, 'old-hit');
  assert.equal((await fan.get('/api/games?sort=trending')).data.games[0].slug, 'new-spark');
});
test('votes need a real play, scores keep the best, saves come back', async () => {
  assert.equal((await maker.post('/api/games/star-farm/vote', { v: 1 })).status, 400);
  assert.equal((await fan.post('/api/games/star-farm/vote', { v: 1 })).status, 400);
  played(fan, 'star-farm');
  assert.deepEqual((await fan.post('/api/games/star-farm/vote', { v: 1 })).data, { vote: 1, up: 1, down: 0 });
  await fan.post('/api/games/star-farm/score', { score: 50 });
  assert.equal((await fan.post('/api/games/star-farm/score', { score: 20 })).data.best, 50);
  assert.equal((await fan.post('/api/games/star-farm/score', { score: 'lots' })).status, 400);
  await fan.req('PUT', '/api/games/star-farm/save', { data: { level: '7' } });
  assert.deepEqual((await fan.get('/api/games/star-farm/save')).data, { data: { level: '7' } });
});
test('play time comes from the server clock and only the same visitor can add to it', async () => {
  const { id } = (await fan.post('/api/play', { game: 'star-farm' })).data;
  site.db.run('UPDATE plays SET last_at=last_at-30000 WHERE id=?', id);
  assert.equal((await maker.post(`/api/play/${id}/beat`)).data.ok, false);
  await fan.post(`/api/play/${id}/beat`); await fan.post(`/api/play/${id}/beat`);
  assert.equal(site.db.get('SELECT seconds FROM plays WHERE id=?', id).seconds, 30);
});
test('downloads: one page, counted, and the creator can turn them off', async () => {
  const r = await fan.get('/api/games/star-farm/download');
  assert.match(r.headers.get('content-disposition'), /attachment; filename="star-farm\.html"/);
  assert.match(r.data, /window\.Arcade/);
  assert.equal((await fan.get('/api/library')).data.downloads[0].slug, 'star-farm');
  await maker.req('PATCH', '/api/games/star-farm', { allowDownload: false });
  assert.equal((await fan.get('/api/games/star-farm/download')).status, 403);
});
test('hostile text in a title cannot break out of any page', async () => {
  const g = await maker.publish('</script><img src=x onerror=alert(1)>');
  for (const u of [`/game/${g.slug}`, `/api/games/${g.slug}/download`]) { const { data } = await fan.get(u); assert.ok(!data.includes('<img src=x'), u); assert.ok(!data.includes('</script><img'), u); }
});
test('reports work without an account, and enough of them hide a game', async () => {
  const guest = new Person(site);
  assert.equal((await guest.post('/api/report', { reason: 'nonconsensual', detail: 'see link' })).data.field, 'contact');
  assert.equal((await guest.post('/api/report', { reason: 'nonconsensual', detail: 'see link', contact: 'me@x.co', game: 'old-hit' })).status, 200);
  assert.ok(site.app.ctx.mail.sent.some((m) => m.to === 'admin@example.com' && /48 hours/.test(m.subject)));
  assert.equal((await admin.get('/api/admin')).data.reports[0].urgent, true);
  assert.equal((await guest.get('/api/games/old-hit')).status, 200); // guests alone cannot take a game down
  site.db.run('UPDATE users SET created_at=1');
  for (const p of [fan, admin]) await p.post('/api/report', { reason: 'sexual', game: 'old-hit' });
  assert.equal((await guest.get('/api/games/old-hit')).status, 404);
  await admin.post('/api/admin/games/old-hit', { action: 'remove', note: 'Rule 1' });
  assert.equal((await maker.get('/api/games/old-hit')).status, 404);
});
test('suspending someone ends their session and hides their games', async () => {
  const bad = await new Person(site).member('badguy');
  const g = await bad.publish('Bad Thing'); await admin.post(`/api/admin/games/${g.slug}`, { action: 'approve' });
  const { frame } = (await fan.get(`/api/games/${g.slug}`)).data.game;
  await admin.post('/api/admin/users/badguy', { action: 'ban' });
  assert.equal((await bad.get('/api/me')).data.me, null);
  assert.equal((await fan.get(`/api/games/${g.slug}`)).status, 404);
  assert.equal((await fan.get(frame)).status, 404);
});
test('pages have the right titles, status codes and search files', async () => {
  const p = new Person(site), r = await p.get('/game/star-farm');
  assert.match(r.data, /<title>Star Farm! \| Roomcade<\/title>/); assert.match(r.data, /og:image/);
  assert.equal((await p.get('/game/nope')).status, 404); assert.equal((await p.get('/what')).status, 404);
  assert.match((await p.get('/sitemap.xml')).data, /\/game\/star-farm</);
  for (const u of ['/', '/games', '/terms', '/privacy', '/rules', '/copyright', '/safety', '/healthz', '/manifest.webmanifest', '/robots.txt', '/sw.js', '/api/legal/terms']) assert.equal((await p.get(u)).status, 200, u);
  assert.equal((await p.get('/api/legal/constructor')).status, 404);
});
test('any other address leads to the real one', async () => {
  const http = await import('node:http');
  const r = await new Promise((yes) => http.get({ host: '127.0.0.1', port: site.cfg.port, path: '/games?q=a', headers: { host: 'other.example' } }, yes));
  assert.equal(r.statusCode, 302); assert.equal(r.headers.location, `${site.url}/games?q=a`); r.resume();
});
test('blocked countries get a clear answer', async () => {
  const s = await boot({ blockCountries: ['gb'] }), p = new Person(s);
  assert.equal((await p.req('GET', '/', null, { 'cf-ipcountry': 'GB' })).status, 451);
  assert.equal((await p.req('GET', '/', null, { 'cf-ipcountry': 'US' })).status, 200);
  await s.stop();
});
test('database backups can be opened', async () => {
  await site.app.ctx.backup();
  const { default: Database } = await import('better-sqlite3'), fs = await import('node:fs');
  const dir = `${site.cfg.dataDir}/backups`, b = new Database(`${dir}/${fs.readdirSync(dir)[0]}`, { readonly: true });
  assert.ok(b.prepare('SELECT COUNT(*) n FROM games').get().n > 0); b.close();
});
