import { chromium, URL0, errors, watch, sleep, shot } from './lib.mjs';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
const page = await ctx.newPage(); watch(page, 'H');
await page.goto(URL0); await page.evaluate(() => { localStorage.clear(); localStorage.setItem('acc.tutorialDone', 'true'); }); await page.reload(); await sleep(300);
const ev = (f, a) => page.evaluate(f, a);
await page.tap('[data-act="versus"]'); await sleep(200);
await ev(() => { __game.start({ p1: 'kaito', p2: 'sora', level: 'normal' }); __game.skipIntro(); });
await sleep(4000); console.log('scale start', await ev(() => __game.R.scale));
for (let k=0;k<3;k++){ await ev(() => { const t=performance.now(); while(performance.now()-t<150){} }); await sleep(1500); console.log('after hitch', k, await ev(() => __game.R.scale)); }
await sleep(15000); console.log('after 15s steady', await ev(() => [__game.R.scale, __game.state.fps, localStorage.getItem('acc.renderScale')]));
await shot(page, 'X-after-hitch-scale');
await browser.close(); console.log('ERR', errors);
