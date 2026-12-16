import { chromium, URL0, errors, watch, sleep, shot, touch, center, tapBtn } from './lib.mjs';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
const page = await ctx.newPage(); watch(page, 'PT');
await page.goto(URL0); await page.evaluate(() => localStorage.setItem('acc.tutorialDone', 'true')); await page.reload(); await sleep(300);
const cdp = await ctx.newCDPSession(page);
const ev = (f, a) => page.evaluate(f, a);
await page.tap('[data-act="versus"]'); await sleep(200);
await page.tap('#confirmBtn'); await sleep(150); await page.tap('#confirmBtn'); await sleep(2300);
await ev(() => __game.skipIntro()); await sleep(800);
for (const [w,h] of [[390,844],[844,390],[390,844]]) {
  await page.setViewportSize({ width: w, height: h }); await sleep(500);
  for (const b of ['heavy','light','special']) {
    await ev(() => { const m = __game.match; __game.G.ai = null; for (const p of m.p) { p.state='idle'; p.mf=0; p.vx=0; p.y=0; } m.p[0].x = 700; m.p[1].x = 790; m.p[0].facing=1; m.p[1].facing=-1; m.p[0].meter=100; });
    await sleep(200);
    const st = [];
    const [x,y] = await center(page, '.tbtn-'+b);
    await ev(()=>{ window.__seen=[]; const f=()=>{ const p=__game.match.p[0]; window.__seen.push(p.state+(p.move?':'+p.move.id:'')); if(window.__seen.length<40) requestAnimationFrame(f); }; f(); });
    await tapBtn(page, cdp, '.tbtn-'+b, 60); await sleep(700);
    const seen = await ev(()=>[...new Set(window.__seen)].join(','));
    console.log(w+'x'+h, b, 'at', Math.round(x), Math.round(y), 'p1hp', await ev(()=>__game.match.p[1].hp), 'seen', seen, 'elementAt', await ev(([x,y])=>{const e=document.elementFromPoint(x,y); return e.id||e.className;}, [x,y]));
  }
  await shot(page, `PT-${w}x${h}`);
}
await browser.close(); console.log('ERR', errors);
