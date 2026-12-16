import { chromium, URL0, errors, watch, sleep, shot, touch, center } from './lib.mjs';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
const page = await ctx.newPage(); watch(page, 'L3');
await page.goto(URL0); await page.evaluate(() => localStorage.setItem('acc.tutorialDone', 'true')); await page.reload(); await sleep(300);
const cdp = await ctx.newCDPSession(page); const T = touch(cdp);
await page.tap('[data-act="versus"]'); await sleep(200);
await page.evaluate(() => { __game.start({ training: true }); });
await sleep(300);
// instrument: log state per frame
await page.evaluate(() => { window.__log = []; const m = __game.match; const orig = __game.G; setInterval(() => {}, 1000);
  (function loop() { window.__log.push([m.frame, m.p[0].state, m.p[0].move?.id || '']); requestAnimationFrame(loop); })(); });
const z = await page.evaluate(() => { const r = document.querySelector('#stickZone').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
const sx = z[0] + 100, sy = z[1] + z[3] - 90;
const [lx, ly] = await center(page, '.tbtn-light');
await T.start([[sx, sy, 1]]); for (let i = 1; i <= 6; i++) await T.move([[sx + i * 10, sy, 1]]);
await sleep(300);
const sw0 = await page.evaluate(() => __game.match.p[0].stats.hits);
for (let k = 0; k < 3; k++) { await T.start([[sx + 60, sy, 1], [lx, ly, 2]]); await sleep(40); await T.end([[sx + 60, sy, 1]]); await sleep(300); }
await T.end([]);
const log = await page.evaluate(() => window.__log);
const atkFrames = log.filter(l => l[1] === 'attack').length;
console.log('attack-state samples', atkFrames, 'moves', [...new Set(log.map(l => l[2]))]);
// latency test with keyboard while idle, far from dummy
await page.evaluate(() => { const m = __game.match; m.p[0].x = 500; m.p[1].x = 1100; });
await sleep(500);
for (let k = 0; k < 3; k++) {
  const r = await page.evaluate(async () => { const m = __game.match; const st = m.p[0].state; const f0 = m.frame; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' }));
    return await new Promise(res => { const chk = () => { if (m.p[0].state === 'attack') { window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ' })); res([st, m.frame - f0]); } else requestAnimationFrame(chk); }; chk(); }); });
  console.log('latency', r); await sleep(400);
}
// buffer: press light during recovery of heavy
const buf = await page.evaluate(async () => { const m = __game.match; m.p[0].x = 500; m.p[1].x = 1100;
  const kd = c => window.dispatchEvent(new KeyboardEvent('keydown', { code: c })), ku = c => window.dispatchEvent(new KeyboardEvent('keyup', { code: c }));
  kd('KeyK'); await new Promise(r => setTimeout(r, 30)); ku('KeyK');
  await new Promise(r => { const c = () => { if (m.p[0].move?.id === 'H' && m.p[0].mf >= 10 + 4 + 13) r(); else requestAnimationFrame(c); }; c(); });
  const mfAt = m.p[0].mf; kd('KeyJ'); await new Promise(r => setTimeout(r, 30)); ku('KeyJ');
  await new Promise(r => setTimeout(r, 250)); return [mfAt, m.p[0].stats, window.__log.slice(-30).map(l => l[2]).join(',')]; });
console.log('buffer', JSON.stringify(buf));
await browser.close(); console.log('ERR', errors);
