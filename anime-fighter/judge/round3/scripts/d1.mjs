import { chromium, URL0, errors, watch, sleep, shot } from './lib.mjs';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage(); watch(page, 'D');
await page.goto(URL0); await sleep(400);
const ev = (f, a) => page.evaluate(f, a);
const S = () => ev(() => JSON.stringify(__game.state));
const k = async (key, ms = 120) => { await page.keyboard.press(key); await sleep(ms); };
await shot(page, 'D01-title');
await k('ArrowDown'); await shot(page, 'D02-title-focus');
console.log('focused', await ev(() => document.querySelector('.kfocus')?.innerText));
// navigate to Versus CPU: from Arcade go down
await k('ArrowDown');
console.log('focused', await ev(() => document.querySelector('.kfocus')?.innerText));
await k('Enter', 300); console.log(await S(), 'firstRun', await ev(() => document.querySelector('#firstRun').classList.contains('active')));
await shot(page, 'D03-firstrun');
// choose skip via keyboard
await k('ArrowRight'); await k('ArrowRight'); console.log('focused', await ev(() => document.querySelector('.kfocus')?.innerText));
await k('Enter', 300); console.log(await S());
await shot(page, 'D04-select');
await k('ArrowRight'); await k('ArrowRight'); console.log('focused card', await ev(() => document.querySelector('.kfocus')?.innerText), 'p1', await ev(() => __game.G.sel.p1));
await k('Enter', 300); console.log('after enter', await S(), await ev(() => __game.G.sel.picking));
await shot(page, 'D05-select-p2');
await k('ArrowDown'); await k('Enter', 300); console.log('after enter2', await S());
await shot(page, 'D06-vs');
await k('Enter', 400); console.log('fight?', await S(), 'touch shown', await ev(() => document.querySelector('#touch').classList.contains('show')));
await sleep(1500); await shot(page, 'D07-fight');
// play with keyboard: walk right, attack, double-tap dash, jump
await page.keyboard.down('KeyD'); await sleep(600);
await page.keyboard.press('KeyJ'); await sleep(80); await page.keyboard.press('KeyJ'); await sleep(80); await page.keyboard.press('KeyJ'); await sleep(80); await page.keyboard.press('KeyL');
await sleep(300); await page.keyboard.up('KeyD');
await shot(page, 'D08-fight-kb');
console.log('p0 stats', await ev(() => JSON.stringify(__game.match.p[0].stats)));
// jump crossover test: place close and jump over
await ev(() => { const m = __game.match; __game.G.ai = null; m.p[0].x = 700; m.p[1].x = 790; m.p[0].state='idle'; m.p[1].state='idle'; });
await sleep(200);
await page.keyboard.down('KeyD'); await page.keyboard.down('KeyW'); await sleep(100); await page.keyboard.up('KeyW');
await sleep(250); await shot(page, 'D09-crossover-air');
await sleep(500); await page.keyboard.up('KeyD'); await sleep(300);
console.log('after crossover', await ev(() => { const m = __game.match; return [Math.round(m.p[0].x), m.p[0].facing, Math.round(m.p[1].x), m.p[1].facing]; }));
await shot(page, 'D10-crossover-after');
// Esc pause, navigate
await k('Escape', 300); console.log('paused', await S()); await shot(page, 'D11-pause');
await k('Escape', 300); console.log('esc again', await S());
// finish match: KO
await ev(() => { __game.match.wins = [1, 0]; __game.match.p[1].hp = 0; });
await sleep(5200); await shot(page, 'D12-results');
console.log('results', await ev(() => document.querySelector('#results').classList.contains('active')));
await k('Enter', 400); console.log('after enter on results', await S(), await ev(() => __game.match?.phase));
await browser.close(); console.log('ERR', errors);
