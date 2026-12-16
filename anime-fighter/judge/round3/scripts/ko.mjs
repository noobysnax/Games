import { chromium, URL0, errors, watch, sleep, shot } from './lib.mjs';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
const page = await ctx.newPage(); watch(page, 'KO');
await page.goto(URL0); await page.evaluate(() => { localStorage.setItem('acc.tutorialDone', 'true'); }); await page.reload(); await sleep(300);
const ev = (f, a) => page.evaluate(f, a);
await page.tap('[data-act="versus"]'); await sleep(250);
for (const mode of ['tap','natural','tap','tap']) {
await ev(() => { __game.start({ p1: 'kaito', p2: 'sora', level: 'normal' }); });
await sleep(2500);
await ev(() => { __game.skipIntro(); const m=__game.match; m.wins=[1,0]; __game.G.ai=null; m.p[0].x=700; m.p[1].x=780; m.p[1].hp=1; m.p[0].state='idle'; m.p[1].state='idle'; m.p[0].mf=0; m.p[1].mf=0; m.hitstop=0; m.p[0].y=0; m.p[1].y=0; m.p[0].facing=1; m.p[1].facing=-1; m.p[0].move=null; });
const r = await ev(async (mode) => {
  const m=__game.match; let tko=null, fko=null; const kd = c => window.dispatchEvent(new KeyboardEvent('keydown', { code: c }));
  kd('KeyJ'); setTimeout(()=>window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ' })),50);
  return await new Promise(res => { let tapped=false; const chk=()=>{ if(!tko && m.p[1].hp<=0){tko=performance.now(); fko=m.frame;}
    if (tko && mode==='tap' && !tapped && performance.now()-tko>700) { tapped=true; document.querySelector('canvas').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); }
    if (document.querySelector('#results').classList.contains('active')) return res({tapped, ms:Math.round(performance.now()-tko), frames:m.frame-fko, phase:m.phase, fps:__game.state.fps}); requestAnimationFrame(chk);}; chk(); });
}, mode);
console.log(mode, JSON.stringify(r));
await ev(()=>{ document.querySelectorAll('.modal.active').forEach(x=>x.classList.remove('active')); });
}
await browser.close(); console.log('ERR', errors);
