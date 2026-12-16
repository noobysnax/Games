import { chromium, URL0, errors, watch, sleep, shot } from './lib.mjs';
import { freeze, stepN, unfreeze } from './stepper.mjs';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
const page = await ctx.newPage(); watch(page, 'L7');
await page.goto(URL0); await page.evaluate(() => localStorage.setItem('acc.tutorialDone', 'true')); await page.reload(); await sleep(300);
await page.tap('[data-act="versus"]'); await sleep(200);
const ev = (f, a) => page.evaluate(f, a);
const press = async (code, extra) => { await ev(([c, x]) => { if (x) window.dispatchEvent(new KeyboardEvent('keydown', { code: x })); window.dispatchEvent(new KeyboardEvent('keydown', { code: c })); }, [code, extra]); await stepN(page, 1); await ev(([c, x]) => { window.dispatchEvent(new KeyboardEvent('keyup', { code: c })); if (x) window.dispatchEvent(new KeyboardEvent('keyup', { code: x })); }, [code, extra]); };
const ids = ['kaito','sora','ryo','raiken','tobari','haru','shuzen','karasu'];
for (let k = 0; k < ids.length; k++) {
  const id = ids[k];
  const opp = ids[(k + 1) % 8];
  // super
  await unfreeze(page);
  await ev(([a, b, s]) => { __game.start({ p1: a, p2: b, stage: s, level: 'easy' }); __game.skipIntro(); }, [id, opp, k % 3]);
  await sleep(150);
  await ev(() => { const m = __game.match; m.p[0].x = 700; m.p[1].x = 830; __game.G.ai = null; __game.fillMeter(0); });
  await freeze(page);
  await press('KeyI');
  await stepN(page, 12); await shot(page, `S-${id}-super1-cutin`);
  await stepN(page, 36); // end of freeze
  const mv = await ev(() => __game.match.p[0].move);
  const st = mv ? mv.startup : 20;
  await stepN(page, st + 6); await shot(page, `S-${id}-super2-payoff`);
  await stepN(page, 14); await shot(page, `S-${id}-super3`);
  // special S
  await unfreeze(page);
  await ev(([a, b, s]) => { __game.start({ p1: a, p2: b, stage: s, training: true }); }, [id, opp, k % 3]);
  await sleep(150);
  await ev(() => { const m = __game.match; m.p[0].x = 650; m.p[1].x = 820; m.p[0].meter = 0; });
  await freeze(page);
  await press('KeyL');
  const s1 = await ev(() => __game.match.p[0].move?.startup || 10);
  await stepN(page, s1 + 3); await shot(page, `S-${id}-S`);
  await unfreeze(page); await sleep(900);
  await ev(() => { const m = __game.match; m.p[0].x = 650; m.p[1].x = 800; });
  await sleep(100); await freeze(page);
  await press('KeyL', 'KeyS');
  const s2 = await ev(() => __game.match.p[0].move?.startup || 10);
  const kind = await ev(() => __game.match.p[0].move?.kind);
  await stepN(page, s2 + 2); await shot(page, `S-${id}-S2`);
  console.log(id, 'S2 kind', kind);
}
await browser.close(); console.log('ERR', errors);
