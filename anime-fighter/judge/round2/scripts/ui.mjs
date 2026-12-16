import { chromium, URL0, errors, watch, sleep, shot } from './lib.mjs';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
const page = await ctx.newPage(); watch(page, 'UI');
await page.goto(URL0); await page.evaluate(() => { localStorage.clear(); localStorage.setItem('acc.tutorialDone', 'true'); }); await page.reload(); await sleep(400);
const ev = (f, a) => page.evaluate(f, a);
const scan = tag => ev(tag => { const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const t = n.textContent.trim(); if (!t) continue; const el = n.parentElement; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || cs.display==='none' || +cs.opacity === 0) continue; let p = el, vis = true; while (p) { const c = getComputedStyle(p); if (c.display === 'none' || c.visibility==='hidden' || +c.opacity===0) { vis = false; break; } p = p.parentElement; } if (!vis) continue; if (r.bottom < 0 || r.top > innerHeight || r.right<0 || r.left>innerWidth) continue; const fs = parseFloat(cs.fontSize); if (fs < 12) out.push(`${fs}px "${t.slice(0, 30)}" (${el.id||el.className})`); } return tag + ': ' + (out.length ? out.join(' | ') : 'all >=12px'); }, tag);
console.log(await scan('title'));
await page.tap('[data-act="versus"]'); await sleep(300); console.log(await scan('select'));
await page.tap('#confirmBtn'); await sleep(300); await page.tap('#confirmBtn'); await sleep(300); console.log(await scan('vs'));
await page.tap('#vs'); await sleep(2500); console.log(await scan('fight'));
await page.tap('#pauseBtn'); await sleep(300); console.log(await scan('pause'));
await page.tap('#pause [data-act="moves"]').catch(()=>console.log('no moves btn')); await sleep(300); console.log(await scan('movelist'));
await page.keyboard.press('Escape'); await sleep(200); await page.keyboard.press('Escape'); await sleep(300);
// corner test: push p1 into right corner, AI off
await ev(() => { __game.G.ai = null; const m = __game.match; m.p[0].x = 2000; m.p[1].x = 1700; m.p[0].facing=-1; m.p[1].facing=1; });
await sleep(1500); await shot(page, 'X-corner-right');
const rel = await ev(() => { const m = __game.match, R = __game.R; return { p0x: m.p[0].x, p1x: m.p[1].x, cam: R.cam, stageW: 0 }; });
console.log('corner', JSON.stringify(rel));
// knock p1 (CPU side) into right corner with KO: set CPU at right, KO it
await ev(() => { const m = __game.match; m.p[0].x = 1900; m.p[1].x = 2050; m.p[0].facing=1; m.p[1].facing=-1; m.p[1].hp = 1; m.wins=[1,0]; });
await sleep(400);
await ev(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyK' })); setTimeout(()=>window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyK' })),60); });
await sleep(2000); await shot(page, 'X-corner-ko');
await browser.close(); console.log('ERR', errors);
