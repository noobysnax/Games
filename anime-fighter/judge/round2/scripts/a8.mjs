import { chromium, URL0, errors, watch, sleep, shot, touch, center, tapBtn } from './lib.mjs';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
const page = await ctx.newPage(); watch(page, 'L8');
await page.goto(URL0); await page.evaluate(() => localStorage.setItem('acc.tutorialDone', 'true')); await page.reload(); await sleep(300);
const cdp = await ctx.newCDPSession(page); const T = touch(cdp);
const ev = (f, a) => page.evaluate(f, a);
const S = () => ev(() => JSON.stringify(__game.state));
await page.tap('[data-act="versus"]'); await sleep(200);
await page.tap('#confirmBtn'); await sleep(150); await page.tap('#confirmBtn'); await sleep(2300);
await ev(() => __game.skipIntro()); await sleep(1500);
await shot(page, 'L30-versus-midfight');
// pause button (touch)
await tapBtn(page, cdp, '#pauseBtn'); await sleep(300); console.log('after pause', await S()); await shot(page, 'L31-pause');
await page.tap('#pause [data-act="moves"]'); await sleep(300); await shot(page, 'L32-movelist');
await page.tap('#movesModal [data-act="closeMoves"]'); await sleep(200);
await page.tap('#pause [data-act="resume"]'); await sleep(300); console.log('after resume', await S());
// auto pause on visibilitychange
await ev(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
await sleep(200); console.log('after hidden', await S());
await ev(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
const fr0 = await ev(() => __game.match.frame); await sleep(500); console.log('frames advanced while paused', (await ev(() => __game.match.frame)) - fr0);
await page.tap('#pause [data-act="resume"]'); await sleep(200);
// rotate mid-fight to portrait
await page.setViewportSize({ width: 390, height: 844 }); await sleep(500);
await shot(page, 'L33-rotated-portrait-midfight');
console.log('portrait rects', await ev(() => [...document.querySelectorAll('.tbtn,#stickZone')].map(e => { const r = e.getBoundingClientRect(); return e.className.split(' ').pop() + ':' + [r.left, r.top, r.width, r.height].map(Math.round).join(','); }).join(' ')));
console.log('scroll', await ev(() => [document.documentElement.scrollHeight, innerHeight]));
const hp1a = await ev(() => { const m = __game.match; m.p[0].x = 700; m.p[1].x = 790; __game.G.ai = null; return m.p[1].hp; });
await sleep(300);
await tapBtn(page, cdp, '.tbtn-heavy', 60); await sleep(500);
console.log('portrait heavy tap: p1 hp', hp1a, '->', await ev(() => __game.match.p[1].hp), 'stats', await ev(() => JSON.stringify(__game.match.p[0].stats)));
await page.setViewportSize({ width: 844, height: 390 }); await sleep(500);
await shot(page, 'L34-rotated-back');
await ev(() => { const m = __game.match; m.p[0].x = 700; m.p[1].x = 790; m.p[0].state='idle'; });
await sleep(300);
const sw = await ev(() => __game.match.p[0].stats.hits);
await tapBtn(page, cdp, '.tbtn-light', 60); await sleep(400);
console.log('landscape light tap after rotate: hits', sw, '->', await ev(() => __game.match.p[0].stats.hits));
// time over: p0 more hp
await ev(() => { const m = __game.match; m.clock = 90; m.p[0].hp = 800; m.p[1].hp = 500; });
await sleep(1800); await shot(page, 'L35-timeover');
console.log('time over', await ev(() => { const m = __game.match; return [m.phase, m.roundResult, m.roundWinner, m.wins.join('-')]; }));
// fast-forward to next round & draw by time
await ev(() => __game.setSpeed(6)); await sleep(800); await ev(() => __game.setSpeed(1));
await ev(() => { __game.skipIntro(); const m = __game.match; m.clock = 60; m.p[0].hp = m.p[0].maxHp; m.p[1].hp = m.p[1].maxHp; __game.G.ai = null; });
await sleep(1500); console.log('draw by time', await ev(() => { const m = __game.match; return [m.phase, m.roundResult, m.roundWinner, m.wins.join('-'), m.round]; }));
await shot(page, 'L36-time-draw');
// finish match via KO
await ev(() => __game.setSpeed(6)); await sleep(900); await ev(() => __game.setSpeed(1));
await ev(() => { __game.skipIntro(); const m = __game.match; m.p[0].x = 700; m.p[1].x = 790; m.p[1].hp = 1; });
await sleep(100); await tapBtn(page, cdp, '.tbtn-light', 60);
await sleep(300); await shot(page, 'L37-ko'); await sleep(500); await shot(page, 'L37-ko-b');
await sleep(3500); console.log('after KO', await S(), await ev(() => __game.match?.phase));
await shot(page, 'L38-results');
console.log('results visible', await ev(() => document.querySelector('#results').classList.contains('active')), await ev(() => document.querySelector('#resBtns').innerText));
// rematch 1 tap
await page.tap('#resBtns [data-act="rematch"]'); await sleep(400); console.log('rematch ->', await S(), await ev(() => __game.match.phase));
// character change via results
await ev(() => { __game.skipIntro(); const m = __game.match; m.wins = [1, 0]; m.p[1].hp = 0; });
await sleep(4500); await page.tap('#resBtns [data-act="chars"]'); await sleep(300); console.log('chars ->', await S());
await shot(page, 'L39-chars-after-results');
console.log('ls', await ev(() => JSON.stringify(localStorage)));
await browser.close(); console.log('ERR', errors);
