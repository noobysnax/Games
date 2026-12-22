import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ageFrom } from '../server/auth.js';
import { isRude } from '../server/util.js';
import { loadConfig } from '../server/config.js';
import { boot, Person } from './helpers.js';

let site;
before(async () => { site = await boot(); });
after(() => site.stop());
const linkIn = (to, kind) => site.app.ctx.mail.sent.filter((m) => m.to === to).map((m) => new RegExp(`/${kind}\\?token=([\\w-]+)`).exec(m.text)?.[1]).filter(Boolean).pop();

test('sign up, confirm email, log out, log in', async () => {
  const p = new Person(site);
  const r = await p.signup('ana');
  assert.equal(r.status, 200);
  assert.equal(r.data.me.verified, false);
  assert.match(r.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);
  assert.equal((await p.post('/api/verify', { token: linkIn('ana@example.com', 'verify') })).status, 200);
  assert.equal((await p.get('/api/me')).data.me.verified, true);
  await p.post('/api/logout');
  assert.equal((await p.get('/api/me')).data.me, null);
  assert.equal((await p.post('/api/login', { login: 'ANA', password: 'wrong-one-1' })).status, 401);
  assert.equal((await p.post('/api/login', { login: 'ana@example.com', password: 'plum-tractor-9' })).status, 200);
});
test('bad sign-ups say which field is wrong', async () => {
  const cases = [[{ username: 'a' }, 'username'], [{ username: 'fuck_you' }, 'username'], [{ username: 'admin' }, 'username'], [{ email: 'nope' }, 'email'], [{ password: 'short' }, 'password'], [{ password: 'password123' }, 'password'], [{ birthday: '2020-02-31' }, 'birthday'], [{ agree: false }, 'agree'], [{ username: 'ANA' }, 'username'], [{ email: 'ANA@example.com' }, 'email']];
  site.app.ctx.limiter.clear('signup:127.0.0.1');
  for (const [extra, field] of cases) {
    const r = await new Person(site).signup('fresh_name', extra);
    assert.equal(r.data.field, field, JSON.stringify([extra, r.data]));
    site.app.ctx.limiter.clear('signup:127.0.0.1');
  }
});
test('someone under 13 is refused, told nothing about the cutoff, and cannot retry', async () => {
  const p = new Person(site), y = new Date().getUTCFullYear() - 10;
  const r = await p.signup('kiddo', { birthday: `${y}-01-01` });
  assert.equal(r.status, 403);
  assert.doesNotMatch(r.data.error, /13|age|old/i);
  assert.equal((await p.signup('kiddo', { birthday: '1990-01-01' })).status, 403);
  assert.equal(site.db.get('SELECT COUNT(*) n FROM users WHERE username=?', 'kiddo').n, 0);
});
test('age is worked out to the day', () => {
  const at = new Date('2026-12-22T12:00:00Z');
  assert.equal(ageFrom('2013-12-22', at), 13);
  assert.equal(ageFrom('2013-12-23', at), 12);
  assert.equal(ageFrom('2030-01-01', at), null);
});
test('password reset logs out every device', async () => {
  site.app.ctx.limiter.clear('signup:127.0.0.1');
  const p = new Person(site), q = new Person(site);
  await p.signup('resetter');
  assert.equal((await q.post('/api/forgot', { email: 'resetter@example.com' })).status, 200);
  assert.equal((await q.post('/api/forgot', { email: 'nobody@example.com' })).status, 200);
  const token = linkIn('resetter@example.com', 'reset');
  assert.equal((await q.post('/api/reset', { token, password: 'new-plum-tractor' })).status, 200);
  assert.equal((await p.get('/api/me')).data.me, null);
  assert.equal((await q.post('/api/reset', { token, password: 'new-plum-tractor' })).status, 400);
});
test('requests from other sites are refused', async () => {
  const p = new Person(site);
  for (const origin of ['https://evil.example', 'null']) assert.equal((await p.req('POST', '/api/logout', {}, { origin })).status, 403);
});
test('repeated wrong passwords get slowed down', async () => {
  const p = new Person(site);
  let last;
  for (let i = 0; i < 14; i++) last = await p.post('/api/login', { login: 'ana', password: 'nope-nope' });
  assert.equal(last.status, 429);
});
test('export and delete remove everything about a person', async () => {
  site.app.ctx.limiter.clear('signup:127.0.0.1');
  const p = await new Person(site).member('leaver');
  const g = await p.publish('Short Lived');
  assert.equal((await p.get('/api/me/export')).data.games[0].slug, g.slug);
  assert.equal((await p.req('DELETE', '/api/me', { password: 'bad-password' })).status, 400);
  assert.equal((await p.req('DELETE', '/api/me', { password: 'plum-tractor-9' })).status, 200);
  assert.equal(site.db.get('SELECT COUNT(*) n FROM games WHERE slug=?', g.slug).n, 0);
  assert.equal((await p.get(`/api/games/${g.slug}`)).status, 404);
});
test('word filter catches tricks and leaves ordinary words alone', () => {
  for (const w of ['f.u.c.k', 'FuCk3r', 'sh1t', 'Nazis']) assert.ok(isRude(w), w);
  for (const w of ['Scunthorpe', 'Dickens', 'grape', 'Essex', 'classic bass', 'cockpit', 'analysis', 'therapist class']) assert.ok(!isRude(w), w);
});
test('production refuses to start half configured', () => {
  assert.throws(() => loadConfig({ NODE_ENV: 'production' }), /PUBLIC_URL, ADMIN_EMAILS, CONTACT_EMAIL/);
  assert.throws(() => loadConfig({ NODE_ENV: 'production', PUBLIC_URL: 'http://x.com', ADMIN_EMAILS: 'a@b.co', CONTACT_EMAIL: 'a@b.co' }), /https/);
});
