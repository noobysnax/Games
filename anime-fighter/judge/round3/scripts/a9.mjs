import { chromium, URL0, errors, watch, sleep, shot } from './lib.mjs';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
const page = await ctx.newPage(); watch(page, 'L9');
await page.goto(URL0); await page.evaluate(() => localStorage.setItem('acc.tutorialDone', 'true')); await page.reload(); await sleep(300);
const ev = (f, a) => page.evaluate(f, a);
const S = () => ev(() => JSON.stringify(__game.state));
let taps = 0;
await page.tap('[data-act="arcade"]'); taps++; await sleep(200);
await shot(page, 'L40-arcade-select');
await page.tap('#confirmBtn'); taps++; await sleep(400);
await shot(page, 'L41-arcade-vs1'); console.log('arcade taps to VS', taps, await S());
async function winRound() {
  await ev(() => { __game.skipIntro(); const m = __game.match; __game.G.ai = null; m.p[0].x = 700; m.p[1].x = 790; m.p[1].hp = 1; m.p[0].state = 'idle'; m.p[1].state='idle'; });
  await sleep(80);
  await ev(async () => { const kd = c => window.dispatchEvent(new KeyboardEvent('keydown', { code: c })), ku = c => window.dispatchEvent(new KeyboardEvent('keyup', { code: c })); kd('KeyJ'); await new Promise(r => setTimeout(r, 60)); ku('KeyJ'); });
  await ev(() => __game.setSpeed(4));
  for (let i = 0; i < 60; i++) { await sleep(100); const ph = await ev(() => __game.match?.phase); if (ph === 'intro' || ph === 'matchEnd') break; }
  await ev(() => __game.setSpeed(1));
}
for (let fight = 0; fight < 5; fight++) {
  for (let i = 0; i < 40 && (await ev(() => __game.state.screen)) !== 'fight'; i++) await sleep(100);
  await sleep(200);
  const info = await ev(() => [__game.G.arcade.idx, __game.match.p[1].id, __game.match.stage, __game.G.ai?.level, __game.match.p[1].maxHp||__game.match.p[1].hpMax, __game.match.boss]);
  if (fight === 0 || fight === 4) await shot(page, `L42-arcade-fight${fight}`);
  await winRound(); await winRound();
  for (let i = 0; i < 60 && !(await ev(() => document.querySelector('#results').classList.contains('active') || document.querySelector('#ending').classList.contains('active'))); i++) await sleep(100);
  if (await ev(() => document.querySelector('#ending').classList.contains('active'))) { await sleep(300); await shot(page, 'L44a-arcade-ending'); console.log('ENDING', await ev(()=>document.querySelector('#ending').innerText.replace(/\n/g,'|'))); await page.tap('[data-act="endingDone"]'); await sleep(400); }
  console.log('fight', fight, 'opp/stage/ai', info, 'phase', await ev(() => __game.match.phase), 'btns', await ev(() => document.querySelector('#resBtns').innerText.replace(/\n/g, '|')));
  if (fight === 0) await shot(page, 'L43-arcade-result1');
  if (fight < 4) { await page.tap('#resBtns [data-act="arcadeNext"]'); await sleep(300); }
}
await shot(page, 'L44-arcade-champion');
console.log('title', await ev(() => document.querySelector('#resTitle').innerText), 'ls', await ev(() => localStorage.getItem('acc.stats')));
await page.tap('#resBtns [data-act="quit"]'); await sleep(300); await shot(page, 'L45-title-after-clear');
// lose path + continue
await page.tap('[data-act="arcade"]'); await sleep(200); await page.tap('#confirmBtn'); await sleep(2300);
await ev(() => { __game.skipIntro(); __game.match.wins = [0, 1]; __game.match.p[0].hp = 0; });
for (let i = 0; i < 80 && !(await ev(() => document.querySelector('#results').classList.contains('active'))); i++) await sleep(100);
await shot(page, 'L46-arcade-lose'); console.log('lose btns', await ev(() => document.querySelector('#resBtns').innerText.replace(/\n/g, '|')));
await page.tap('#resBtns [data-act="arcadeRetry"]'); await sleep(300); console.log('continue ->', await S(), await ev(() => __game.G.arcade.idx));
await browser.close(); console.log('ERR', errors);
