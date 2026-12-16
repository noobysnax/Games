import { chromium, URL0, errors, watch, sleep, shot, touch, center } from './lib.mjs';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
const page = await ctx.newPage(); watch(page, 'L4');
await page.goto(URL0); await page.evaluate(() => localStorage.setItem('acc.tutorialDone', 'true')); await page.reload(); await sleep(300);
const cdp = await ctx.newCDPSession(page); const T = touch(cdp);
await page.tap('[data-act="versus"]'); await sleep(200);
await page.evaluate(() => { __game.start({ training: true }); window.__pe = []; for (const t of ['pointerdown','pointerup','pointercancel']) document.addEventListener(t, e => __pe.push(t + ':' + e.pointerId + ':' + (e.target.className||e.target.id)), true); });
await sleep(300);
await page.evaluate(() => { window.__log = []; const m = __game.match; (function loop() { window.__log.push([m.frame, m.p[0].state, m.p[0].move?.id || '']); requestAnimationFrame(loop); })(); });
const z = await page.evaluate(() => { const r = document.querySelector('#stickZone').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
const sx = z[0] + 100, sy = z[1] + z[3] - 90;
const [lx, ly] = await center(page, '.tbtn-light');
await T.start([[sx, sy, 1]]); for (let i = 1; i <= 6; i++) await T.move([[sx + i * 10, sy, 1]]);
await sleep(300);
const xa = await page.evaluate(() => __game.match.p[0].x);
for (let k = 0; k < 3; k++) { await T.start([[sx + 60, sy, 1], [lx, ly, 2]]); await sleep(40); await T.end([[lx, ly, 2]]); await sleep(300); }
const xb = await page.evaluate(() => __game.match.p[0].x);
await T.end([]);
const log = await page.evaluate(() => window.__log);
let n = 0, prev = ''; for (const l of log) { if (l[1] === 'attack' && prev !== 'attack') n++; prev = l[1]; }
console.log('attack starts', n, 'x moved during taps', Math.round(xb - xa), await page.evaluate(() => __pe.join(' ')));
await browser.close(); console.log('ERR', errors);
