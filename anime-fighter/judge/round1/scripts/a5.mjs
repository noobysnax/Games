import { chromium, URL0, errors, watch, sleep, shot, touch, center, tapBtn } from './lib.mjs';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
const page = await ctx.newPage(); watch(page, 'L5');
await page.goto(URL0); await page.evaluate(() => localStorage.setItem('acc.tutorialDone', 'true')); await page.reload(); await sleep(300);
const cdp = await ctx.newCDPSession(page); const T = touch(cdp);
await page.tap('[data-act="versus"]'); await sleep(200);
const ev = s => page.evaluate(s);
// ---- heavy hit sequence, slowed down. Training dummy stands.
await ev(() => { __game.start({ p1: 'ryo', p2: 'kaito', training: true, stage: 0 }); });
await sleep(300);
await ev(() => { const m = __game.match; m.p[0].x = 700; m.p[1].x = 800; __game.setSpeed(0.06); });
await ev(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyK' })));
await sleep(150); await ev(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyK' })));
// capture frames
const seq = [];
for (let i = 0; i < 16; i++) { const s = await ev(() => { const m = __game.match; return [m.frame, m.p[0].state, m.p[0].mf, m.p[1].state, m.hitstop, Math.round(m.shake*10)/10, m.p[1].flash]; }); seq.push(s.join('/')); await shot(page, `L20-heavyhit-${String(i).padStart(2,'0')}`); await sleep(40); }
console.log('heavy seq frame/p0state/mf/p1state/hitstop/shake/flash:\n ' + seq.join('\n '));
await ev(() => __game.setSpeed(1)); await sleep(800);
// ---- blocked heavy vs clean
await ev(() => { __game.G.training.dummy = 'block'; const m = __game.match; m.p[0].x = 700; m.p[1].x = 800; m.p[0].state='idle'; m.p[1].state='idle'; });
await sleep(300);
await ev(() => { __game.setSpeed(0.06); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyK' })); });
await sleep(150); await ev(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyK' })));
for (let i = 0; i < 10; i++) { const s = await ev(() => { const m = __game.match; return [m.frame, m.p[1].state, m.hitstop, m.shake, m.p[1].hp]; }); if (i % 2 == 0) await shot(page, `L21-blocked-${i}`); console.log('blk', s.join('/')); await sleep(60); }
await ev(() => __game.setSpeed(1)); await sleep(500);
// ---- light hit: shake check
await ev(() => { __game.G.training.dummy = 'stand'; const m = __game.match; m.p[0].x = 700; m.p[1].x = 790; });
await sleep(300);
await ev(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' }))); 
let maxShake = 0, maxStop = 0; for (let i = 0; i < 15; i++) { const s = await ev(() => [__game.match.shake, __game.match.hitstop]); maxShake = Math.max(maxShake, s[0]); maxStop = Math.max(maxStop, s[1]); await sleep(10); }
await ev(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ' })));
console.log('light hit maxShake', maxShake, 'maxHitstop', maxStop);
await browser.close(); console.log('ERR', errors);
