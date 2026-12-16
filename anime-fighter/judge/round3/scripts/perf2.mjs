import { chromium, URL0, errors, watch, sleep } from './lib.mjs';
const browser = await chromium.launch();
for (const dsf of [2, 1.5]) {
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: dsf });
const page = await ctx.newPage(); watch(page, 'P2');
await page.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.__cbt = []; window.requestAnimationFrame = cb => raf(t => { const a = performance.now(); cb(t); window.__cbt.push(performance.now() - a); if (window.__cbt.length > 2000) window.__cbt.shift(); }); });
await page.goto(URL0); await page.evaluate(() => localStorage.setItem('acc.tutorialDone', 'true')); await page.reload(); await sleep(300);
const cdp = await ctx.newCDPSession(page);
await page.tap('[data-act="versus"]'); await sleep(200);
const run = async (tag) => {
  await page.evaluate(() => { __game.start({ p1: 'shuzen', p2: 'karasu', stage: 1, level: 'hard' }); __game.skipIntro(); window.__cbt = []; });
  const h0 = (await cdp.send('Runtime.getHeapUsage')).usedSize;
  await sleep(5000);
  const r = await page.evaluate(() => { const a = __cbt.slice().sort((x, y) => x - y); return { n: a.length, med: a[a.length >> 1].toFixed(2), p95: a[Math.floor(a.length * .95)].toFixed(2), canvas: [document.querySelector('#game').width, document.querySelector('#game').height] }; });
  console.log('dsf', dsf, tag, JSON.stringify(r));
};
await run('unthrottled');
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await run('4x');
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
// memory over 3 matches precise
await cdp.send('HeapProfiler.collectGarbage'); const a = (await cdp.send('Runtime.getHeapUsage')).usedSize;
for (let i = 0; i < 3; i++) { await page.evaluate(() => { __game.start({ p1: 'kaito', p2: 'ryo', stage: 2, level: 'hard' }); __game.skipIntro(); __game.setSpeed(4); }); await sleep(6000); }
await cdp.send('HeapProfiler.collectGarbage'); const b = (await cdp.send('Runtime.getHeapUsage')).usedSize;
console.log('dsf', dsf, 'heap MB before/after 3 matches', (a / 1e6).toFixed(2), (b / 1e6).toFixed(2));
await ctx.close();
}
await browser.close(); console.log('ERR', errors);
