// Browser smoke test: loads the game in a phone-sized landscape viewport with touch, plays a bit, checks for errors.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const port = 8091;
const srv = spawn(process.execPath, ['tools/serve.mjs', String(port)], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 400));
const out = process.argv[2] || 'test/shots';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const errors = [];
try {
  for (const vp of [{ width: 844, height: 390, name: 'land' }, { width: 390, height: 844, name: 'port' }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(vp.name + ' pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(vp.name + ' console: ' + m.text()); });
    await page.goto(`http://localhost:${port}/`);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/${vp.name}-title.png` });
    await page.evaluate(() => localStorage.setItem('acc.tutorialDone', 'true'));
    await page.tap('[data-act="versus"]');
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${out}/${vp.name}-select.png` });
    await page.tap('#confirmBtn'); await page.waitForTimeout(100);
    await page.tap('#confirmBtn'); await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/${vp.name}-vs.png` });
    await page.tap('#vs');
    await page.waitForTimeout(2200);
    await page.screenshot({ path: `${out}/${vp.name}-fight.png` });
    // input test against a standing training dummy (deterministic)
    await page.evaluate(() => { __game.start({ training: true }); });
    await page.waitForTimeout(200);
    // hold stick right + tap light via dispatched pointer events
    const st = await page.evaluate(() => {
      const z = document.querySelector('#stickZone').getBoundingClientRect();
      const l = document.querySelector('.tbtn-light').getBoundingClientRect();
      return { z, l };
    });
    const cdp = await ctx.newCDPSession(page);
    const sx = st.z.left + 80, sy = st.z.bottom - 80;
    const lx = st.l.left + st.l.width / 2, ly = st.l.top + st.l.height / 2;
    const tp = (pts) => pts.map((p, i) => ({ x: p[0], y: p[1], id: p[2] ?? i }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: tp([[sx, sy, 1]]) });
    for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: tp([[sx + i * 10, sy, 1]]) });
    const x0 = await page.evaluate(() => __game.match.p[0].x);
    await page.waitForTimeout(500);
    const x1 = await page.evaluate(() => __game.match.p[0].x);
    let attacked = false;
    for (let k = 0; k < 3; k++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: tp([[sx + 60, sy, 1], [lx, ly, 2]]) });
      await page.waitForTimeout(40);
      attacked = attacked || await page.evaluate(() => __game.match.p[0].state === 'attack');
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: tp([[sx + 60, sy, 1]]) });
      await page.waitForTimeout(60);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    console.log(vp.name, 'moved', Math.round(x1 - x0), 'attacked', attacked);
    // super cut-in in a real match
    await page.evaluate(() => { __game.start(); __game.skipIntro(); });
    await page.waitForTimeout(100);
    await page.evaluate(() => { __game.fillMeter(0); const m = __game.match; m.p[0].x = 760; m.p[1].x = 860; });
    await page.keyboard.down('KeyI'); await page.waitForTimeout(50); await page.keyboard.up('KeyI');
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${out}/${vp.name}-super.png` });
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${out}/${vp.name}-super2.png` });
    const fps = await page.evaluate(() => __game.state.fps);
    console.log(vp.name, 'fps', fps);
    await page.evaluate(() => { __game.match.p[1].hp = 1; });
    await page.keyboard.down('KeyJ'); await page.waitForTimeout(50); await page.keyboard.up('KeyJ');
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}/${vp.name}-ko.png` });
    await ctx.close();
  }
} finally {
  await browser.close(); srv.kill();
}
if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); process.exitCode = 1; } else console.log('no console errors');
