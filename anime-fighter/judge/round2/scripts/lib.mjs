import { createRequire } from 'node:module';
export const { chromium } = createRequire(import.meta.url)('playwright');
export const URL0 = 'http://localhost:8096/';
export const OUT = '/home/user/Games/anime-fighter/judge/round2';
export const errors = [];
export function watch(page, tag) {
  page.on('pageerror', e => errors.push(`${tag} pageerror: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' || m.type()==='warning') errors.push(`${tag} console.${m.type()}: ${m.text()}`); });
}
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function shot(page, name) { await page.screenshot({ path: `${OUT}/${name}.png` }); }
export function touch(cdp) {
  const tp = pts => pts.map(p => ({ x: p[0], y: p[1], id: p[2] }));
  return {
    start: pts => cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: tp(pts) }),
    move: pts => cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: tp(pts) }),
    end: pts => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: tp(pts) }),
  };
}
export async function center(page, sel) { return page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width, r.height]; }, sel); }
export async function tapBtn(page, cdp, sel, hold = 60, id = 9) {
  const [x, y] = await center(page, sel); const T = touch(cdp);
  await T.start([[x, y, id]]); await sleep(hold); await T.end([]);
}
