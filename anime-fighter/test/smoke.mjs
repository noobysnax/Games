// Browser smoke test. Runs phone landscape, phone portrait and desktop at the same time; fails on any page error.
// NODE_PATH=$(npm root -g) node test/smoke.mjs [screenshot folder]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const port = 8091, out = process.argv[2] || 'test/shots'; mkdirSync(out, { recursive: true });
const srv = spawn(process.execPath, ['tools/serve.mjs', String(port)], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 400));
const browser = await chromium.launch(); const errors = [];
async function run(name, width, height, touch) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 }); const page = await ctx.newPage(); page.setDefaultTimeout(12000); let crash; const crashed = new Promise((_, r) => { crash = r; }); crashed.catch(() => {});
  const fail = t => errors.push(`${name}: ${t}`); page.on('pageerror', e => { fail('pageerror ' + e.message); crash(new Error('stopped at page error')); }); page.on('console', m => { if (m.type() === 'error') fail('console ' + m.text()); });
  const G = f => page.evaluate(f), until = f => page.waitForFunction(f).catch(() => { throw new Error('never happened: ' + f); }), shot = n => page.screenshot({ path: `${out}/${name}-${n}.png` }), act = a => page.click(`.screen.active [data-act="${a}"], .modal.active [data-act="${a}"]`), ok = (v, t) => { if (!v) fail(t); };
  const steps = async () => {
    await page.addInitScript(() => { localStorage.setItem('acc.lastP1', '"nobody"'); localStorage.setItem('acc.opt', '{"quality":"low"}'); });
    await page.goto(`http://localhost:${port}/`); await until(() => window.__game?.screen === 'title'); await G(() => { __game.G.noBlur = true; __game.scene.setScale(0.45); }); await page.waitForTimeout(300); await shot('title');
    // nothing on a menu may sit outside the window or be covered by something else
    const covered = id => page.evaluate(id => [...document.querySelectorAll(`#${id} button`)].filter(b => b.offsetParent).filter(b => { const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.top < 0 || r.left < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || !(e && b.contains(e)); }).map(b => b.textContent || b.ariaLabel), id);
    ok(!(await covered('title')).length, 'title buttons unreachable: ' + await covered('title'));
    await act('versus'); await until(() => __game.screen === 'select'); ok(!(await covered('select')).length, 'select buttons unreachable: ' + await covered('select')); await page.waitForTimeout(400); await shot('select');
    await page.click('.fc[data-id=vesper]'); await act('confirm'); await until(() => __game.G.sel.step === 1 && !__game.G.locking); await page.click('.fc[data-id=moss]'); await act('confirm'); await until(() => __game.screen === 'fight'); ok(await G(() => __game.match.p[0].id === 'vesper' && __game.match.p[1].id === 'moss'), 'picked fighters'); await page.waitForTimeout(500); await shot('intro');
    // controls against a still dummy
    await G(() => { __game.start({ training: true }); __game.G.dummy = 'stand'; }); await page.waitForTimeout(200); const x0 = await G(() => __game.match.p[0].x);
    await G(() => { window.__seen = []; const m = __game.match, o = m.events.push.bind(m.events); m.events.push = (...e) => { __seen.push(...e.map(x => x.type)); return o(...e); }; });
    if (touch) {
      const st = await G(() => { const c = q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }; return { s: c('#stickBase'), l: c('.tbtn-light'), b: [...document.querySelectorAll('.tbtn')].map(b => { const r = b.getBoundingClientRect(); return [r.width, r.left, r.right, r.bottom]; }) }; });
      ok(st.b.every(r => r[0] >= 48 && r[1] >= 0 && r[2] <= width && r[3] <= height), 'touch buttons too small or off screen');
      const cdp = await ctx.newCDPSession(page), T = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y], id) => ({ x, y, id })) }); const [sx, sy] = st.s;
      await T('touchStart', [[sx, sy]]); for (let i = 1; i < 7; i++) await T('touchMove', [[sx + i * 9, sy]]); await page.waitForTimeout(700); for (let i = 0; i < 3; i++) { await T('touchStart', [[sx + 54, sy], st.l]); await page.waitForTimeout(90); await T('touchEnd', [[sx + 54, sy]]); await page.waitForTimeout(90); } await T('touchEnd', []);
    } else { await page.keyboard.down('KeyD'); await page.waitForTimeout(700); for (let i = 0; i < 3; i++) { await page.keyboard.down('KeyJ'); await page.waitForTimeout(90); await page.keyboard.up('KeyJ'); await page.waitForTimeout(90); } await page.keyboard.up('KeyD'); }
    const x1 = await G(() => __game.match.p[0].x), sw = await G(() => window.__seen.includes('swing')); ok(x1 - x0 > 30 && sw, `moved ${x1 - x0}, attacked ${sw}`);
    await act('pause').catch(() => page.click('#pauseBtn')); await until(() => __game.G.paused); await shot('pause'); await page.click('#pauseActs button'); ok(!(await G(() => __game.G.paused)), 'resume');
    // super, then KO, then results
    await G(() => { __game.start({ p1: 'halla', p2: 'dune', stage: 5 }); __game.skipIntro(); const m = __game.match; __game.fillMeter(0); m.p[0].x = 760; m.p[1].x = 850; m.wins[0] = 1; __game.G.ai[1] = null; __game.G.cfg.two = true; }); await page.waitForTimeout(120);
    await page.keyboard.down(touch ? 'KeyI' : 'KeyT'); if (!touch) await page.keyboard.down('KeyI'); await page.waitForTimeout(120); await page.keyboard.up('KeyT'); await page.keyboard.up('KeyI');
    await until(() => __game.match.superFreeze > 0 || __game.match.p[1].hp < __game.match.p[1].maxHp); await page.waitForTimeout(250); await shot('super');
    await G(() => { __game.match.p[1].hp = 1; __game.match.clock = 30; __game.G.cfg.p2 = 'dune'; }); await until(() => __game.screen === 'results'); await page.waitForTimeout(500); ok(!(await covered('results')).length, 'results buttons unreachable'); await shot('results');
    // every arena draws; story, trials and the tutorial start
    for (let i = 0; i < 10; i++) { await G(`__game.start({ stage: ${i} })`); await page.waitForTimeout(120); }
    await G(() => __game.toTitle()); await act('tutorial'); await page.waitForTimeout(400); ok((await page.textContent('#coach')).includes('Move'), 'tutorial text'); await shot('lesson');
    await G(() => __game.toTitle()); await act('trials'); await act('confirm'); await until(() => __game.screen === 'fight'); ok((await page.textContent('#coach')).includes('Trial 1'), 'trial text');
    await G(() => __game.toTitle()); await act('story'); await act('confirm'); await until(() => __game.screen === 'dialogue'); await page.waitForTimeout(400); await shot('talk'); await page.click('#dialogue .box'); await page.click('#dialogue .box'); await until(() => __game.screen === 'fight');
    console.log(name, 'ok, frames per second here (software rendering):', await G(() => __game.G.fps));
  };
  try { await Promise.race([steps(), crashed]); } catch (e) { fail(e.message.split('\n').slice(0, 3).join(' ')); await shot('fail').catch(() => {}); }
  await ctx.close();
}
try { await Promise.all([run('land', 844, 390, true), run('port', 390, 844, true), run('desk', 1280, 720, false)]); } finally { await browser.close(); srv.kill(); }
if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); process.exitCode = 1; } else console.log('smoke passed on all three layouts, no page errors');
