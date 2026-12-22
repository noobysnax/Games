// `npm run dev`: rebuilds on every page load. Open the printed LAN address on your phone.
import http from 'node:http'; import { networkInterfaces } from 'node:os'; import { bundle } from './build.mjs';
const port = +(process.env.PORT || 8080);
http.createServer(async (q, r) => { if (q.url.split('?')[0] !== '/') { r.writeHead(404); r.end(); return; } try { const h = await bundle({ minify: false }); r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); r.end(h); } catch (e) { r.writeHead(500); r.end(String(e)); } })
  .listen(port, () => { console.log(`http://localhost:${port}/`); for (const l of Object.values(networkInterfaces()).flat()) if (l.family === 'IPv4' && !l.internal) console.log(`http://${l.address}:${port}/`); });
