import { chromium, URL0, errors, watch, sleep, shot, touch, center, tapBtn } from './lib.mjs';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
const page = await ctx.newPage(); watch(page, 'L2');
await page.goto(URL0); await page.evaluate(() => localStorage.setItem('acc.tutorialDone', 'true')); await page.reload(); await sleep(300);
const cdp = await ctx.newCDPSession(page); const T = touch(cdp);
let taps = 0; const tap = async s => { taps++; await page.tap(s); await sleep(250); };
await tap('[data-act="versus"]');
await tap('#confirmBtn'); await shot(page, 'L12-select-p2');
await tap('#confirmBtn'); await shot(page, 'L13-vs');
await tap('#vs'); console.log('taps to fight', taps, await page.evaluate(() => __game.state.screen));
await sleep(500); await shot(page, 'L14-round1');
await sleep(1000); await shot(page, 'L15-fight-intro-fight');
// button rects
const rects = await page.evaluate(() => [...document.querySelectorAll('.tbtn, #pauseBtn, #stickZone, #stickBase')].map(e => { const r = e.getBoundingClientRect(); return [e.className || e.id, Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; }));
console.log('rects', JSON.stringify(rects));
// overlap check between buttons
const bs = rects.filter(r => r[0].startsWith('tbtn'));
for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) { const a = bs[i], b = bs[j]; const ca = [a[1] + a[3] / 2, a[2] + a[4] / 2], cb = [b[1] + b[3] / 2, b[2] + b[4] / 2]; const d = Math.hypot(ca[0] - cb[0], ca[1] - cb[1]); if (d < (a[3] + b[3]) / 2) console.log('OVERLAP', a[0], b[0], d.toFixed(1)); }
// multi-touch: hold stick right + tap light x3 (in real versus fight)
await page.evaluate(() => { __game.skipIntro(); const m = __game.match; m.p[1].x = m.p[0].x + 400; });
const z = await page.evaluate(() => { const r = document.querySelector('#stickZone').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
const sx = z[0] + 100, sy = z[1] + z[3] - 90;
const [lx, ly] = await center(page, '.tbtn-light');
await T.start([[sx, sy, 1]]); for (let i = 1; i <= 6; i++) await T.move([[sx + i * 10, sy, 1]]);
const x0 = await page.evaluate(() => __game.match.p[0].x); await sleep(400);
const x1 = await page.evaluate(() => __game.match.p[0].x);
let atk = 0;
for (let k = 0; k < 3; k++) { await T.start([[sx + 60, sy, 1], [lx, ly, 2]]); await sleep(30); if (await page.evaluate(() => __game.match.p[0].state === 'attack')) atk++; await shot(page, 'L16-multitouch-' + k); await T.end([[sx + 60, sy, 1]]); await sleep(150); }
const x2 = await page.evaluate(() => __game.match.p[0].x);
await T.end([]);
console.log('multitouch moved', Math.round(x1 - x0), 'then', Math.round(x2 - x1), 'attacks seen', atk);
// double tap / pinch zoom check
const [cx, cy] = [422, 120];
for (let k = 0; k < 2; k++) { await T.start([[cx, cy, 5]]); await sleep(30); await T.end([]); await sleep(60); }
await T.start([[300, 150, 6], [500, 150, 7]]); for (let i = 1; i < 8; i++) await T.move([[300 - i * 20, 150, 6], [500 + i * 20, 150, 7]]); await T.end([]);
await sleep(300);
console.log('viewport scale', await page.evaluate(() => [visualViewport.scale, scrollY, document.documentElement.scrollHeight, innerHeight]));
await shot(page, 'L17-after-doubletap-pinch');
// latency: press light and count frames
console.log('state before lat', JSON.stringify(await page.evaluate(()=>({st:__game.state, ph:__game.match.phase, s0:__game.match.p[0].state, hp:[__game.match.p[0].hp,__game.match.p[1].hp]}))));
const lat = await page.evaluate(async () => {
  const m = __game.match; m.p[0].x = 700; m.p[1].x = 1000; await new Promise(r => setTimeout(r, 300));
  const f0 = m.frame; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' }));
  return await new Promise(res => { const chk = () => { if (m.p[0].state === 'attack') { window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ' })); res(m.frame - f0); } else if (m.frame - f0 > 120) res('TIMEOUT '+m.p[0].state+' '+m.phase); else requestAnimationFrame(chk); }; chk(); });
});
console.log('keydown->attack frames', lat);
await browser.close(); console.log('ERR', errors);
