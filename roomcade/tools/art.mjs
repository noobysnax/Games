// Redraws icons, the share picture and starter-game covers. Needs Playwright; run it only when the look changes.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright'); }
const root = path.resolve(import.meta.dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f));
const b = await pw.chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const mark = read('public/img/mark.svg').toString(), font = read('public/fonts/gabarito.woff2').toString('base64'), carpet = read('public/img/carpet.svg').toString('base64');
const p = await b.newPage();
for (const [name, size, pad] of [['icon-192', 192, 0], ['icon-512', 512, 0], ['icon-mask', 512, 60]]) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<body style="margin:0;background:${pad ? '#1b1f5e' : 'transparent'}"><div style="padding:${pad}px;box-sizing:border-box;width:${size}px;height:${size}px">${mark.replace('<svg', '<svg style="display:block;width:100%"')}</div>`);
  await p.screenshot({ path: path.join(root, `public/img/${name}.png`), omitBackground: true });
}
await p.setViewportSize({ width: 1200, height: 630 });
await p.setContent(`<style>@font-face{font-family:G;src:url(data:font/woff2;base64,${font});font-weight:400 900}body{margin:0;width:1200px;height:630px;background:#1b1f5e url(data:image/svg+xml;base64,${carpet}) 0 0/420px;display:grid;place-items:center;font-family:G;color:#fff}div{background:#1b1f5e;padding:50px 64px;border-radius:14px;width:800px}h1{font-size:88px;line-height:.98;margin:0;font-weight:800;letter-spacing:-.015em}p{font-size:34px;margin:24px 0 0;color:#dcdcf8}</style><div><h1>Jump into a game with your friends</h1><p>Free, in your browser. All made by people using AI.</p></div>`);
await p.evaluate(() => document.fonts.ready);
await p.screenshot({ path: path.join(root, 'public/img/share.png') });

// Covers: play each starter game to a good moment. THREE_DIR stands in for the CDN on machines that cannot reach it.
const p2 = await b.newPage({ viewport: { width: 960, height: 600 } });
if (process.env.THREE_DIR) await p2.route('https://cdn.jsdelivr.net/npm/three@0.160.0/**', (r) => r.fulfill({ path: path.join(process.env.THREE_DIR, new URL(r.request().url()).pathname.replace('/npm/three@0.160.0/', '')), headers: { 'access-control-allow-origin': '*' } }));
const wait = (ms) => p2.waitForTimeout(ms);
const moments = {
  'comet-catchers': async () => { await p2.click('#go'); await wait(2500); await p2.keyboard.down('KeyD'); await wait(700); await p2.evaluate(() => { document.getElementById('c').style.transform = 'scale(1.45)'; for (const i of ['hud', 'time']) document.getElementById(i).style.display = 'none'; }); await p2.keyboard.press('Space'); await wait(120); },
  'four-lanterns': async () => { for (const c of [4, 3, 5, 4]) { await p2.waitForFunction(() => /Your turn|win/.test(document.getElementById('say').textContent)); await p2.click(`.col:nth-child(${c})`, { timeout: 1500 }).catch(() => {}); } await wait(1200); await p2.evaluate(() => { document.body.style.transform = 'scale(1.35)'; }); await wait(100); },
  'tower-tap': async () => { await p2.keyboard.press('Space'); await p2.evaluate(() => new Promise((r) => { const t = setInterval(() => { if (score >= 11) { clearInterval(t); r(); } else if (mv && Math.abs(mv[mv.ax] - T[T.length - 1][mv.ax]) < (score % 4 === 2 ? 17 : 6)) tap(); }, 4); })); await wait(500); },
  'ink-tide': async () => { for (const i of [0, 2, 1, 3]) { await p2.click(`#p button:not(:disabled) >> nth=${i}`); await wait(350); } await p2.evaluate(() => { document.body.style.transform = 'scale(1.5)'; }); await wait(100); },
  'lanternvale-slopes': async () => { await p2.waitForTimeout(4000); await p2.getByRole('button', { name: 'Drop in' }).click(); await p2.keyboard.press('KeyH'); await p2.keyboard.down('KeyW'); await wait(14000); },
};
for (const [name, play] of Object.entries(moments)) {
  if (process.argv[2] && !process.argv.slice(2).includes(name)) continue;
  // The same dice every time, so a cover only changes when the game does.
  await p2.addInitScript((s) => { let n = s; Math.random = () => { n = (n * 16807) % 2147483647; return n / 2147483647; }; }, Number(process.env.SEED || 11));
  await p2.goto(`file://${path.join(root, 'seed-games', `${name}.html`)}`); await wait(400); await play();
  await p2.screenshot({ path: path.join(root, 'seed-games', `${name}.jpg`), type: 'jpeg', quality: 84 });
}
await b.close();
