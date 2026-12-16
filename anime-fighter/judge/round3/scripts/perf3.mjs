import { chromium, URL0, errors, watch, sleep, shot } from './lib.mjs';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
const page = await ctx.newPage(); watch(page, 'P');
await page.goto(URL0); await page.evaluate(() => localStorage.setItem('acc.tutorialDone', 'true')); await page.reload(); await sleep(300);
const cdp = await ctx.newCDPSession(page);
const ev = (f, a) => page.evaluate(f, a);
await page.tap('[data-act="versus"]'); await sleep(200);
async function measure(tag, p1, p2, stage) {
  await ev(([a, b, s]) => { __game.start({ p1: a, p2: b, stage: s, level: 'hard' }); __game.skipIntro(); }, [p1, p2, stage]);
  // drive p1 with an AI too: patch input by holding keys? use a second AI via import
  await ev(async () => {
    const { createAI, aiInput } = await import('/src/ai.js');
    window.__ai0 = createAI('hard');
  });
  const r = await ev(async () => {
    const d = []; let last = performance.now(); let running = true;
    const m = __game.match;
    const kd = c => window.dispatchEvent(new KeyboardEvent('keydown', { code: c })), ku = c => window.dispatchEvent(new KeyboardEvent('keyup', { code: c }));
    const loop = t => { d.push(t - last); last = t; if (running) requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    const t0 = performance.now(); let k = 0;
    while (performance.now() - t0 < 10000) {
      await new Promise(r => setTimeout(r, 50)); k++;
      const mm = __game.match; if (!mm) break;
      if (k % 50 === 1) { __game.fillMeter(0); __game.fillMeter(1); mm.p[0].hp = mm.p[0].maxHp; mm.p[1].hp = mm.p[1].maxHp; mm.p[0].x = 700; mm.p[1].x = 820; kd('KeyI'); setTimeout(() => ku('KeyI'), 60); }
      else if (k % 4 === 0) { kd(['KeyJ', 'KeyK', 'KeyL'][k % 3]); setTimeout(() => ku(['KeyJ', 'KeyK', 'KeyL'][k % 3]), 40); }
      if (mm.phase !== 'fight' && mm.phase !== 'intro') { mm.phase = 'fight'; }
    }
    running = false;
    const ds = d.slice(5).sort((a, b) => a - b);
    const avg = 1000 / (ds.reduce((a, b) => a + b, 0) / ds.length);
    const p99 = ds[Math.floor(ds.length * 0.99)];
    return { long: ds.filter(x=>x>25).map(x=>Math.round(x)), frames: ds.length, avgFps: avg.toFixed(1), low1: (1000 / p99).toFixed(1), maxParticles: __game.R.particles.length, scale: __game.R.scale, canvasW: document.querySelector("canvas").width };
  });
  console.log(tag, JSON.stringify(r));
}
const heap = () => ev(() => performance.memory ? performance.memory.usedJSHeapSize : -1);
await cdp.send('HeapProfiler.collectGarbage'); const h0 = await heap();
await measure('unthrottled kaito-sora', 'kaito', 'sora', 0);
await measure('unthrottled shuzen-karasu', 'shuzen', 'karasu', 1);
await measure('unthrottled raiken-tobari city', 'raiken', 'tobari', 2);
await cdp.send('HeapProfiler.collectGarbage'); const h1 = await heap();
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await measure('4x throttle kaito-sora', 'kaito', 'sora', 0);
await measure('4x throttle shuzen-karasu', 'shuzen', 'karasu', 1);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
// 3 more matches for memory
for (let i = 0; i < 3; i++) await measure('mem run ' + i, 'ryo', 'haru', i);
await cdp.send('HeapProfiler.collectGarbage'); const h2 = await heap();
console.log('heap MB', (h0 / 1e6).toFixed(2), (h1 / 1e6).toFixed(2), (h2 / 1e6).toFixed(2));
await browser.close(); console.log('ERR', errors);
