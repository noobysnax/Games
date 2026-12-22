// Menu, HUD and result rendering. Pure DOM: main.js owns the state and passes it in.

import { MAPS, KINDS, GRADES } from './maps.js';
import { badgeMet, badgeProgress } from './score.js';
import { BOARDS, drawBoard } from './riderRig.js';
import { D0 } from './course.js';

export const $ = (id) => document.getElementById(id);
export const fmtRun = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
export const fmtNum = (n) => Math.round(n).toLocaleString('en-US');
export const REACH = MAPS.reduce((n, m) => n + m.badges.length, 0);

/** Piste-map signs: green circle, blue square, black diamond, double diamond. */
export const sign = (g) => `<svg class="sign" viewBox="0 0 20 20" aria-hidden="true">${{ green: '<circle cx="10" cy="10" r="8" fill="var(--green)"/>', blue: '<rect x="2.5" y="2.5" width="15" height="15" rx="1.5" fill="var(--blue)"/>',
  black: '<path d="M10 1l9 9-9 9-9-9z" fill="#14151d" stroke="var(--black)" stroke-width="1.6"/>', double: '<path d="M6 3.4l6 6.6-6 6.6L0 10zM14 3.4l6 6.6-6 6.6L8 10z" fill="#14151d" stroke="var(--black)" stroke-width="1.4"/>' }[g]}</svg>`;

const GLYPH = {
  free: '<path d="M17 9h6v2h2v12h-10V11h2zM18.5 14h3v5h-3z" fill-rule="evenodd"/><rect x="18" y="6" width="4" height="2"/>',
  trees: '<path d="M20 6l7 9h-4l5 7h-6v5h-4v-5h-6l5-7h-4z"/>',
  park: '<path d="M8 25h24v3H8zM8 23c8 0 14-4 17-11l4 1.6V23z"/>',
  chute: '<path d="M7 27l9-17 4 7 3-5 10 15zM16 10l-2.4 6 3 1.4 2.6-1.6z" fill-rule="evenodd"/>',
};
/** Enamel pin for a badge; the rim says which tier it is. */
export function pin(kind, tier) {
  const c = [['#ffb562', '#7a3d14'], ['#d08a55', '#5a3018'], ['#dfe6ee', '#4a5668'], ['#ffd76a', '#7a5310']][tier || 0];
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 1.5l16 9.2v18.6l-16 9.2-16-9.2V10.7z" fill="${c[0]}"/><path d="M20 5l13 7.5v15L20 35 7 27.5v-15z" fill="${c[1]}"/><g fill="${c[0]}" transform="translate(4 4) scale(.8)">${GLYPH[kind]}</g></svg>`;
}
const badgeItem = (m, b, has, stats) => `<li class="badge${has ? '' : ' off'}">${pin(m.kind, b.tier)}<div><b>${b.n}</b><small>${b.d}</small>${!has && stats && !b.max && badgeProgress(b, stats) > 0 ? `<div class="bar" style="margin-top:4px"><i style="width:${badgeProgress(b, stats) * 100}%"></i></div>` : ''}</div></li>`;
export const badgeList = (m, owned, stats, only) => `<ul class="badges">${m.badges.filter((b) => !only || only.includes(b.id)).map((b) => badgeItem(m, b, owned[b.id], stats)).join('')}</ul>`;

const CONTROLS = {
  keyboard: [['<kbd>A</kbd> <kbd>D</kbd>', 'Carve. In the air: spin'], ['<kbd>W</kbd> <kbd>S</kbd>', 'Tuck, brake. In the air: front flip, back flip'], ['<kbd>Space</kbd>', 'Hold to crouch, release to jump'], ['<kbd>Shift</kbd>', 'Speed boost'],
    ['<kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd>', 'In the air: grabs, combine two for more. On snow or a rail: press the nose or tail'], ['<kbd>Q</kbd> <kbd>E</kbd>', 'Barrel roll'], ['<kbd>C</kbd>', 'Look back'], ['<kbd>R</kbd> <kbd>Esc</kbd>', 'Restart, pause']],
  gamepad: [['<kbd>Left stick</kbd>', 'Carve, tuck, brake. In the air: spin and flip'], ['<kbd>A</kbd>', 'Hold to crouch, release to jump'], ['<kbd>RT</kbd> <kbd>LT</kbd>', 'Boost, brake'], ['<kbd>Right stick</kbd>', 'In the air: eight grabs. On snow or a rail: press the nose or tail'],
    ['<kbd>LB</kbd> <kbd>RB</kbd>', 'Barrel roll in the air. LB on snow: look back'], ['<kbd>Menu</kbd> <kbd>View</kbd>', 'Pause, restart']],
  touch: [['<kbd>Left thumb</kbd>', 'Carve, up to tuck, down to brake. In the air: spin and flip'], ['<kbd>Jump</kbd>', 'Hold to crouch, release to jump'], ['<kbd>Boost</kbd>', 'Hold for speed'], ['<kbd>Grab</kbd>', 'In the air: hold, drag to choose. On snow: press the nose or tail']],
};
const TIPS = [
  'Every trick, press, near miss and speed chain links into one chain. Keep it alive and the multiplier climbs. It banks when the timer runs out, and a crash loses it.',
  'Between jumps, hold a grab direction on the snow to press the nose or tail. Steer while pressing to butter a spin. It keeps the chain going.',
  'Crouch through dips and up pipe walls to pump for free speed.', 'Repeating the same trick pays less each time. Mix grabs, spins and flips.',
];
export const controlsHTML = (dev) => `<div class="tabs" role="tablist" aria-label="Control type">${['keyboard', 'gamepad', 'touch'].map((k) => `<button class="tab" type="button" role="tab" data-ctl="${k}" id="ctl-${k}" aria-selected="${k === dev}">${{ keyboard: 'Keyboard', gamepad: 'Xbox controller', touch: 'Touch' }[k]}</button>`).join('')}</div>
  <dl class="keys">${CONTROLS[dev].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${dev === 'gamepad' ? '<p class="note">Plug in or pair the controller and press any button. If nothing happens, open the game in its own browser tab.</p>' : ''}
  <div class="set" style="margin-top:18px"><h3>How chains work</h3>${TIPS.map((t) => `<p class="note" style="margin-bottom:8px">${t}</p>`).join('')}</div>`;

export function settingsHTML(S, spec, inRun) {
  const sel = (id, label, opts, v) => `<div class="field"><label for="${id}">${label}</label><select id="${id}">${opts.map(([a, b]) => `<option value="${a}"${String(a) === String(v) ? ' selected' : ''}>${b}</option>`).join('')}</select></div>`;
  return `<div class="fields">${inRun ? sel('setFrom', 'Start from', spec.sections.map((s) => [s[0] < 3 ? 3 : s[0] + 4, s[1]]), '') : ''}${sel('setQ', 'Graphics', [['auto', 'Automatic'], [0, 'Light'], [1, 'Balanced'], [2, 'High'], [3, 'Ultra']], S.quality)}${sel('setSnd', 'Sound', [[1, 'On'], [0, 'Off']], S.sound ? 1 : 0)}${sel('setMus', 'Music', [[1, 'On'], [0, 'Off']], S.music ? 1 : 0)}${sel('setCam', 'Camera', [['near', 'Close'], ['mid', 'Normal'], ['far', 'Far']], S.cam)}</div>
    <div class="field" style="margin-top:12px"><div class="lab"><label for="setTod">Time of day</label><output id="todOut">${S.todText}</output></div><input type="range" id="setTod" min="0" max="24" step="0.05" value="${S.tod.toFixed(2)}"></div>`;
}
export const runsHTML = (save, cur) => `<ul class="runs">${MAPS.map((m) => { const s = save.map(m.id), n = Object.keys(s.badges).length; return `<li><button class="run" type="button" data-run="${m.id}" id="run-${m.id}" aria-current="${m.id === cur}">${sign(m.grade)}<span><b>${m.name}</b><small>${KINDS[m.kind]} · ${GRADES[m.grade]}</small></span><span class="pins">${n}/${m.badges.length}</span></button></li>`; }).join('')}</ul>`;
export const badgesHTML = (save) => `<p class="note" style="margin-bottom:14px">${save.badgeCount()} of ${REACH} collected. Badges unlock boards.</p>` + MAPS.map((m) => `<div class="set"><h3>${sign(m.grade)}${m.name}</h3>${badgeList(m, save.map(m.id).badges)}</div>`).join('');
export function boardsHTML(save) { const n = save.badgeCount(); return `<div class="boards">${BOARDS.map((b) => `<button class="bd" type="button" data-board="${b.id}" id="board-${b.id}" aria-pressed="${save.data.board === b.id}"${n >= b.need ? '' : ' disabled'}><canvas width="68" height="264" data-art="${b.id}"></canvas><span>${b.name}</span><small>${n >= b.need ? (save.data.board === b.id ? 'Riding' : 'Unlocked') : `${b.need} badges`}</small></button>`).join('')}</div>`; }
export const paintBoards = (root) => { for (const c of root.querySelectorAll('canvas[data-art]')) drawBoard(c.getContext('2d'), BOARDS.find((b) => b.id === c.dataset.art), 68, 264); };

export function factsHTML(m, s, c) {
  const drop = c ? Math.round(c.heightAt(c.centerX(0), 0) - c.heightAt(c.centerX(m.finish), -m.finish)) : 0;
  return [['Drop', drop ? drop + ' m' : '…'], ['Steepest', Math.round(Math.max(...m.slope.filter((q) => q[0] > 0 && q[0] < m.finish).map((q) => (q[1] > 58 ? 0 : q[1])))) + '°'], ['Best score', s.score ? fmtNum(s.score) : '–'], ['Best chain', s.chain ? fmtNum(s.chain) : '–'], ['Best time', s.time ? fmtRun(s.time) : '–']].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
}
/** The run as a strip of shaded relief, summit on the left. */
export function drawStrip(cv, c) {
  const W = (cv.width = Math.max(200, cv.clientWidth * 2)), H = (cv.height = Math.max(60, cv.clientHeight * 2)), x2 = cv.getContext('2d'), im = x2.createImageData(W, H), dMax = c.FINISH + 40, XR = 46, S = { h: 0, gx: 0, gz: 0 }, night = c.spec.theme.tod > 19;
  for (let i = 0; i < W; i++) { const d = -4 + (i / W) * dMax, cx = c.centerX(d) * 0.4; for (let j = 0; j < H; j++) { const x = cx + ((j / H) * 2 - 1) * XR; c.sample(x, -d, S); const il = 1 / Math.hypot(S.gx, 1, S.gz), sh = Math.max(0, (S.gx * 0.75 + 0.62 - S.gz * 0.03) * il), q = Math.min(c.NPD - 1, Math.max(0, Math.round((d - D0) * 2))) * c.NPX + Math.min(c.NPX - 1, Math.max(0, Math.round((x + c.XH) * 2))), rk = c.gRock[q] / 255, g = c.gGroom[q] / 255, k = 0.35 + sh * 0.75, o = (j * W + i) * 4; const base = night ? [92, 112, 168] : [214, 224, 240]; im.data[o] = (base[0] + g * 14) * k * (1 - rk * 0.6); im.data[o + 1] = (base[1] + g * 10) * k * (1 - rk * 0.6); im.data[o + 2] = (base[2] + g * 6) * k * (1 - rk * 0.52); im.data[o + 3] = 255; } }
  x2.putImageData(im, 0, 0);
  const px = (d) => ((d + 4) / dMax) * W, py = (x, d) => (((x - c.centerX(d) * 0.4) / XR + 1) / 2) * H, R = H / 110;
  for (const t of c.trees) { x2.fillStyle = t.kind === 'larch' || t.kind === 'birch' ? '#d99a2e' : '#1f4434'; x2.beginPath(); x2.arc(px(t.d), py(t.x, t.d), 1.7 * R, 0, 7); x2.fill(); }
  for (const z of c.spec.slab || []) { x2.fillStyle = 'rgba(224,69,47,.30)'; x2.fillRect(px(z.d0), 0, px(z.d1) - px(z.d0), H); }
  x2.strokeStyle = '#e0772e'; x2.lineWidth = 2.6 * R; for (const r of c.rails) { x2.beginPath(); r.P.forEach((p) => x2.lineTo(px(-p[2]), py(p[0], -p[2]))); x2.stroke(); }
  x2.fillStyle = '#2f7fe0'; for (const k of c.kickers) { const a = px(k.d), y = py(k.x, k.d), h = (k.w / XR / 4) * H; x2.beginPath(); x2.moveTo(a - 8 * R, y - h); x2.lineTo(a + 2 * R, y); x2.lineTo(a - 8 * R, y + h); x2.fill(); }
}

/* ------------------------------------------------------------------ HUD */
export function toast(html, isPin, ms = 2400) { const t = document.createElement('div'); t.className = 'toast' + (isPin ? ' pin' : ''); t.innerHTML = html; const box = $('toasts'); while (box.children.length > 2) box.firstChild.remove(); box.appendChild(t); setTimeout(() => t.remove(), ms); }
export function callout(big, pts, bad) { const c = $('callout'); c.querySelector('.big').textContent = big; c.querySelector('.pts').textContent = pts || ''; c.classList.toggle('bad', !!bad); c.classList.add('show'); clearTimeout(callout.t); callout.t = setTimeout(() => c.classList.remove('show'), bad ? 1300 : 1900); }
export function nearPop(side, row, pts) { const e = $(side < 0 ? 'nearL' : 'nearR'); e.innerHTML = `${['Close', 'Closer', 'Threading', 'Unreal', 'Ghosting'][Math.min(4, Math.floor((row - 1) / 2))]}<b>+${pts}${row > 1 ? ` · ${row} in a row` : ''}</b>`; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); }
export function goalsHTML(m, owned, stats) {
  return m.badges.filter((b) => !owned[b.id]).filter((b, i, a) => !b.tier || a.findIndex((q) => q.s === b.s && q.tier) === i).sort((a, b) => badgeProgress(b, stats) - badgeProgress(a, stats)).slice(0, 3)
    .map((b) => `<li>${b.d}${b.max ? (badgeMet({ ...b, fin: 0 }, stats) ? '' : ' (missed)') : `<div class="bar"><i style="width:${badgeProgress(b, stats) * 100}%"></i></div>`}</li>`).join('');
}
const setText = (id, v) => { const e = $(id); if (e._v !== v) { e._v = v; e.textContent = v; } };
export { setText };
export function chainHUD(sc, live) {
  const el = $('chain'), items = sc.items, show = sc.live || live || sc.speedOn;
  el.classList.toggle('show', !!show); if (!show) return;
  const names = items.slice(-3).map((i) => i.name + (i.count > 1 ? ` ×${i.count}` : '')); if (items.length > 3) names.unshift('…'); if (live) names.push(live); if (sc.closeT > 0.4) names.push('Powder breath');
  setText('cItems', names.join('  +  ')); const e = $('cTotal'), k = sc.base ? `${fmtNum(sc.base)}|${sc.mult.toFixed(1)}` : ''; if (e._v !== k) { e._v = k; e.innerHTML = sc.base ? `${fmtNum(sc.base)}<span>× ${sc.mult.toFixed(1)}</span>` : ''; }
  $('cTimer').style.width = (sc.live ? Math.max(0, Math.min(1, sc.timer / 2.6)) * 100 : 0) + '%';
}
export function resultsHTML(st, best, buried) {
  const c = (k, v, sub, hot) => `<div><dt>${k}</dt><dd${hot ? ' class="hot"' : ''}>${v}</dd>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const out = [c('Score', fmtNum(st.score), `Best ${fmtNum(Math.max(best.score, st.score))}`, st.score > best.score), c('Time', buried ? '–' : fmtRun(st.time), best.time ? `Best ${fmtRun(best.time)}` : '', !buried && best.time && st.time < best.time), c('Top speed', Math.round(st.topSpeed) + ' km/h')];
  out.push(c('Best trick', fmtNum(st.bestTrick), st.bestTrickName || 'None landed', st.bestTrick > best.trick), c('Best chain', fmtNum(st.bestChain), st.bestChainLen ? `${st.bestChainLen} links` : '', st.bestChain > best.chain));
  out.push(st.triggers ? c('Closest call', st.closeTime.toFixed(1) + ' s', 'within 15 m') : st.nearMisses ? c('Near misses', st.nearMisses, `${st.treeHits} trees hit`) : c('Longest air', st.maxAir.toFixed(1) + ' s'));
  return out.join('');
}
