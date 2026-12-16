import { chromium, URL0, errors, watch, sleep, shot } from './lib.mjs';
import { freeze, stepN, unfreeze } from './stepper.mjs';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
const page = await ctx.newPage(); watch(page, 'L6');
await page.goto(URL0); await page.evaluate(() => localStorage.setItem('acc.tutorialDone', 'true')); await page.reload(); await sleep(300);
await page.tap('[data-act="versus"]'); await sleep(200);
const ev = (f, a) => page.evaluate(f, a);
const st = () => ev(() => { const m = __game.match; return `f${m.frame} p0:${m.p[0].state}/${m.p[0].move?.id||''}/mf${m.p[0].mf} p1:${m.p[1].state} hp${m.p[1].hp} stop${m.hitstop} shake${m.shake.toFixed(1)} flash${m.p[1].flash} parts${__game.R.particles.length}`; });
const press = async code => { await ev(c => window.dispatchEvent(new KeyboardEvent('keydown', { code: c })), code); await stepN(page, 1); await ev(c => window.dispatchEvent(new KeyboardEvent('keyup', { code: c })), code); };
await ev(() => __game.start({ p1: 'ryo', p2: 'kaito', training: true, stage: 0 })); await sleep(400);
await ev(() => { const m = __game.match; m.p[0].x = 700; m.p[1].x = 800; });
await sleep(200); await freeze(page);
// Heavy: startup 10 => hit on ~frame 10
await press('KeyK');
const log = [];
for (let i = 0; i < 9; i++) { await stepN(page, 1); log.push(await st()); }
for (let i = 0; i < 8; i++) { await stepN(page, 1); log.push(await st()); await shot(page, `L22-heavy-f${String(i).padStart(2,'0')}`); }
console.log(log.join('\n'));
// clean light hit
await unfreeze(page); await sleep(800); await ev(() => { const m = __game.match; m.p[0].x = 700; m.p[1].x = 790; }); await sleep(200); await freeze(page);
await press('KeyJ'); for (let i = 0; i < 4; i++) await stepN(page, 1); await shot(page, 'L23-light-clean'); console.log('light', await st());
// blocked heavy
await unfreeze(page); await ev(() => { __game.G.training.dummy = 'block'; }); await sleep(900); await ev(() => { const m = __game.match; m.p[0].x = 700; m.p[1].x = 800; }); await sleep(200); await freeze(page);
await press('KeyK'); for (let i = 0; i < 10; i++) await stepN(page, 1); console.log('blocked', await st()); await shot(page, 'L24-heavy-blocked'); await stepN(page, 2); await shot(page, 'L24-heavy-blocked-b');
// throw beats block
await unfreeze(page); await sleep(700); await ev(() => { const m = __game.match; m.p[0].x = 700; m.p[1].x = 780; }); await sleep(200);
const thr = await ev(async () => { const m = __game.match; const kd = c => window.dispatchEvent(new KeyboardEvent('keydown', { code: c })), ku = c => window.dispatchEvent(new KeyboardEvent('keyup', { code: c }));
  const hp0 = m.p[1].hp; kd('KeyD'); kd('KeyK'); await new Promise(r => setTimeout(r, 50)); ku('KeyK'); ku('KeyD'); await new Promise(r => setTimeout(r, 300)); const mid = m.p[1].state; await new Promise(r => setTimeout(r, 400)); return [hp0, m.p[1].hp, mid, m.p[0].stats.throws]; });
console.log('throw vs blocking dummy', thr); await shot(page, 'L25-throw');
// meter rise + spend
await unfreeze(page);
await ev(() => __game.start({ p1: 'kaito', p2: 'sora', stage: 1 })); await sleep(200); await ev(() => __game.skipIntro());
await ev(() => { const m = __game.match; m.p[0].x = 700; m.p[1].x = 790; });
const mtr = await ev(async () => { const m = __game.match; const kd = c => window.dispatchEvent(new KeyboardEvent('keydown', { code: c })), ku = c => window.dispatchEvent(new KeyboardEvent('keyup', { code: c }));
  const a = m.p[0].meter; for (let i = 0; i < 3; i++) { kd('KeyJ'); await new Promise(r => setTimeout(r, 40)); ku('KeyJ'); await new Promise(r => setTimeout(r, 120)); } return [a, m.p[0].meter, m.p[1].meter]; });
console.log('meter before/after p0, p1', mtr);
await browser.close(); console.log('ERR', errors);
