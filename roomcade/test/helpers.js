import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';

const freePort = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });

export async function boot(over = {}) {
  const port = await freePort(), dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arcade-'));
  const cfg = loadConfig({}, { port, host: '127.0.0.1', publicUrl: `http://127.0.0.1:${port}`, dataDir, adminEmails: ['admin@example.com'], contactEmail: 'help@example.com', quiet: true, ...over });
  const app = await createApp(cfg);
  await app.listen({ port, host: '127.0.0.1' });
  return { app, cfg, db: app.ctx.db, url: cfg.publicUrl, async stop() { await app.close(); fs.rmSync(dataDir, { recursive: true, force: true }); } };
}

/** A tiny browser: keeps cookies and sends the right Origin. */
export class Person {
  constructor(site) { this.site = site; this.jar = new Map(); }
  get cookie() { return [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '); }
  async req(method, url, body, headers = {}) {
    const form = body instanceof FormData;
    const r = await fetch(this.site.url + url, { method, redirect: 'manual', headers: { cookie: this.cookie, origin: this.site.url, ...(body && !form && { 'content-type': 'application/json' }), ...headers }, body: form ? body : body && JSON.stringify(body) });
    for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); if (v) this.jar.set(k, v); else this.jar.delete(k); }
    const text = await r.text();
    let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: r.status, data, headers: r.headers };
  }
  get(u) { return this.req('GET', u); }
  post(u, b = {}) { return this.req('POST', u, b); }
  async signup(username, extra = {}) {
    const r = await this.post('/api/signup', { username, email: `${username}@example.com`, password: 'plum-tractor-9', birthday: '1995-05-05', agree: true, ...extra });
    this.name = username;
    return r;
  }
  async member(username, extra) {
    await this.signup(username, extra);
    this.site.db.run('UPDATE users SET verified=1 WHERE username=?', username);
    this.id = this.site.db.get('SELECT id FROM users WHERE username=?', username).id;
    return this;
  }
  upload(url, name, content) { const f = new FormData(); f.append('file', new Blob([content]), name); return this.req('POST', url, f); }
  async publish(title, extra = {}, html = '<!doctype html><title>x</title><canvas></canvas>') {
    const { slug } = (await this.upload('/api/games', 'game.html', html)).data;
    await this.req('PATCH', `/api/games/${slug}`, { title, description: 'A perfectly good test game.', aiTool: 'Claude', ...extra });
    return (await this.post(`/api/games/${slug}/publish`, { rights: true })).data;
  }
  socket({ origin = this.site.url } = {}) {
    const ws = new WebSocket(`${this.site.url.replace('http', 'ws')}/ws`, { headers: { cookie: this.cookie }, origin });
    const log = [], waits = [];
    ws.on('message', (d) => { const m = JSON.parse(d); const i = waits.findIndex((w) => w.ok(m)); if (i >= 0) waits.splice(i, 1)[0].yes(m); else log.push(m); });
    return {
      ws, log, send: (m) => ws.send(JSON.stringify(m)), close: () => ws.close(),
      open: new Promise((r) => ws.on('open', r)),
      next(t, also = () => true) {
        const ok = (m) => m.t === t && also(m), i = log.findIndex(ok);
        if (i >= 0) return Promise.resolve(log.splice(i, 1)[0]);
        return new Promise((yes, no) => { waits.push({ ok, yes }); setTimeout(() => no(new Error(`no "${t}" arrived; saw ${JSON.stringify(log)}`)), 2000).unref(); });
      },
    };
  }
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
