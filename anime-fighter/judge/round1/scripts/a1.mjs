// Landscape touch: title, first-run, tutorial
import { chromium, URL0, errors, watch, sleep, shot, touch, center, tapBtn } from './lib.mjs';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
const page = await ctx.newPage(); watch(page, 'L');
const t0 = Date.now();
await page.goto(URL0, { waitUntil: 'load' });
console.log('load ms', Date.now() - t0, await page.evaluate(() => JSON.stringify(performance.getEntriesByType('navigation')[0].toJSON().loadEventEnd)));
await sleep(300);
await shot(page, 'L01-title');
const cdp = await ctx.newCDPSession(page); const T = touch(cdp);
// scroll check
console.log('scroll', await page.evaluate(() => [document.documentElement.scrollHeight, innerHeight, document.documentElement.scrollWidth, innerWidth]));
await page.tap('[data-act="versus"]'); await sleep(300);
await shot(page, 'L02-firstrun');
await page.tap('[data-act="startTut"]'); await sleep(500);
await shot(page, 'L03-tut-start');
const st = () => page.evaluate(() => __game.state.tutorialStep);
// idle 2s: step should not advance
await sleep(2000); console.log('tut step after idle', await st());
// step0: walk via stick
const z = await page.evaluate(() => { const r = document.querySelector('#stickZone').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
const sx = z[0] + 100, sy = z[1] + z[3] - 90;
await T.start([[sx, sy, 1]]); for (let i = 1; i <= 6; i++) await T.move([[sx + i * 10, sy, 1]]);
await sleep(700); await shot(page, 'L04-tut-walk'); await T.end([]); await sleep(1200);
console.log('after walk', await st());
// step1 jump: idle a bit then tap up
await sleep(800); console.log('before jump (should be 1)', await st());
await tapBtn(page, cdp, '.tbtn-up'); await sleep(1500); console.log('after jump', await st());
// step2 combo: walk close
await page.evaluate(() => { const m = __game.match; m.p[0].x = m.p[1].x - 90; });
for (let k = 0; k < 3; k++) { await tapBtn(page, cdp, '.tbtn-light', 40); await sleep(70); }
await sleep(300); await shot(page, 'L05-tut-combo'); await sleep(1200); console.log('after combo', await st());
await page.evaluate(() => { const m = __game.match; m.p[0].x = m.p[1].x - 90; });
await tapBtn(page, cdp, '.tbtn-heavy'); await sleep(1500); console.log('after heavy', await st());
await tapBtn(page, cdp, '.tbtn-special'); await sleep(1500); console.log('after special', await st());
// block: dummy attacks. hold B
await page.evaluate(() => { const m = __game.match; m.p[0].x = m.p[1].x - 110; });
const [bx, by] = await center(page, '.tbtn-block');
await T.start([[bx, by, 3]]); await sleep(2500); await shot(page, 'L06-tut-block'); await T.end([]); await sleep(1200);
console.log('after block', await st());
// throw: stick toward + H
await page.evaluate(() => { const m = __game.match; m.p[0].x = m.p[1].x - 80; });
const [hx, hy] = await center(page, '.tbtn-heavy');
await T.start([[sx, sy, 1]]); for (let i = 1; i <= 6; i++) await T.move([[sx + i * 10, sy, 1]]);
await T.start([[sx + 60, sy, 1], [hx, hy, 2]]); await sleep(50); await T.end([[sx + 60, sy, 1]]); await sleep(400); await shot(page, 'L07-tut-throw'); await T.end([]);
await sleep(1500); console.log('after throw', await st());
await sleep(300); await shot(page, 'L08-tut-super-prompt');
await tapBtn(page, cdp, '.tbtn-super'); await sleep(400); await shot(page, 'L09-tut-super'); await sleep(2000); console.log('after super', await st());
await shot(page, 'L10-tut-end');
console.log('ls', await page.evaluate(() => JSON.stringify(localStorage)));
// reload -> no forced tutorial
await page.reload(); await sleep(400);
await page.tap('[data-act="versus"]'); await sleep(300);
console.log('after reload screen', await page.evaluate(() => __game.state.screen), 'firstRun open', await page.evaluate(() => document.querySelector('#firstRun').classList.contains('active')));
await shot(page, 'L11-select-p1');
console.log('ERR', errors);
await browser.close();
