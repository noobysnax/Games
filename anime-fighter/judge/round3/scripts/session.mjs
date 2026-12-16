import { chromium, URL0, errors, watch, sleep, shot } from './lib.mjs';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
const page = await ctx.newPage(); watch(page, 'SES');
page.on('requestfailed', r => errors.push('reqfail ' + r.url()));
const cdp = await ctx.newCDPSession(page);
await page.goto(URL0); await page.evaluate(() => { localStorage.clear(); localStorage.setItem('acc.tutorialDone', 'true'); }); await page.reload(); await sleep(300);
const ev = (f, a) => page.evaluate(f, a);
const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); const h = await cdp.send('Runtime.getHeapUsage'); return (h.usedSize/1e6).toFixed(2); };
await page.tap('[data-act="versus"]'); await sleep(250); await page.tap('#confirmBtn'); await sleep(250); await page.tap('#confirmBtn'); await sleep(250); await page.tap('#vs'); await sleep(300);
const h0 = await heap();
async function playMatch(tag) {
  const t0 = Date.now();
  await ev(() => __game.setSpeed(6));
  for (let i = 0; i < 600; i++) { await sleep(100); if (await ev(() => document.querySelector('#results').classList.contains('active'))) break; }
  await ev(() => __game.setSpeed(1));
  console.log(tag, 'results after', ((Date.now()-t0)/1000).toFixed(1),'s wall', await ev(()=>document.querySelector('#resTitle').innerText), 'heap', await heap());
}
await playMatch('m1');
await page.tap('#resBtns [data-act="rematch"]'); await sleep(300); await playMatch('m2 rematch');
await page.tap('#resBtns [data-act="chars"]'); await sleep(300);
await page.tap('.card:nth-child(5)').catch(e=>console.log('card tap fail')); await sleep(200);
await page.tap('#confirmBtn'); await sleep(250); await page.tap('#confirmBtn'); await sleep(300); await page.tap('#vs').catch(()=>{}); await sleep(300);
console.log('p1 now', await ev(() => __game.match?.p[0].id));
await playMatch('m3 char change');
const h1 = await heap();
console.log('heap MB start', h0, 'end', h1);
// KO to results timing at speed 1
await page.tap('#resBtns [data-act="rematch"]'); await sleep(2500);
await ev(() => { __game.skipIntro(); __game.match.wins = [1, 0]; __game.match.p[1].hp = 1; __game.G.ai=null; const m=__game.match; m.p[0].x=700; m.p[1].x=790; m.p[1].state='idle'; m.p[0].state='idle'; });
await sleep(100);
await ev(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' })); setTimeout(()=>window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ' })),60); });
const tk = Date.now(); let tKO=null;
for (let i=0;i<100;i++){ await sleep(50); const s=await ev(()=>[__game.match.p[1].hp, document.querySelector('#results').classList.contains('active')]); if(s[0]<=0&&!tKO) tKO=Date.now(); if (s[1]) break; }
console.log('KO->results ms', Date.now()-(tKO||tk));
await browser.close(); console.log('ERR', errors);
