import { chromium, URL0, errors, watch, sleep, shot } from './lib.mjs';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
const page = await ctx.newPage(); watch(page, 'V');
await page.goto(URL0); await page.evaluate(() => { localStorage.setItem('acc.tutorialDone', 'true'); }); await page.reload(); await sleep(300);
const ev = (f, a) => page.evaluate(f, a);
await page.tap('[data-act="versus"]'); await sleep(250);
for (const id of await ev(() => __game.roster)) {
  await ev(id => { __game.start({ p1: id, p2: id==='sora'?'kaito':'sora', level: 'normal', stage: 0 }); __game.skipIntro(); __game.G.ai=null; const m=__game.match; m.p[0].x=560; m.p[1].x=650; m.p[1].hp=1; }, id);
  await sleep(150);
  await ev(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyK' })); setTimeout(()=>window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyK' })),60); });
  for (let i=0;i<60;i++){ await sleep(100); if (await ev(()=>__game.match.p[0].state==='victory')) break; }
  await sleep(500);
  await shot(page, 'V-'+id);
  const st = await ev(() => [__game.match.p[0].state, __game.match.p[1].state]);
  console.log(id, st);
}
await browser.close(); console.log('ERR', errors);
