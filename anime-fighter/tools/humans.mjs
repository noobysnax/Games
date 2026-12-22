// Win rates for human-like players: late reactions, uneven timing, missed presses, wrong guesses. node tools/humans.mjs [level]
import { createMatch, step, emptyInput } from '../src/sim.js';
import { createAI, aiInput } from '../src/ai.js';
import { ROSTER } from '../src/roster.js';
import { execFile } from 'node:child_process';
// react: frames late; guard: chance to answer an attack with block; miss: share of presses that never happen; plan: share of follow-ups known
export const PEOPLE = { newcomer: { react: 26, guard: 0.3, miss: 0.25, plan: 0.1, jump: 0.2, wait: 26 }, casual: { react: 20, guard: 0.55, miss: 0.12, plan: 0.45, jump: 0.14, wait: 18 }, skilled: { react: 15, guard: 0.8, miss: 0.04, plan: 0.85, jump: 0.1, wait: 11 } };
export function human(kind, seed) {
  const c = PEOPLE[kind]; let s = seed * 7919 + 1; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); const seen = []; let q = [], hold = {}, holdT = 0, guess = false, last = '';
  const press = (k, dir = {}, wait = 0) => { if (r() < c.miss) return; q.push({ t: Math.round(wait + r() * 5), k, dir }); };
  return m => {
    const f = m.p[0], o = m.p[1]; seen.push({ st: o.state, mv: o.move, mf: o.mf, x: o.x, y: o.y, shot: m.projectiles.some(p => p.owner === 1 && !p.dead && Math.abs(p.x - f.x) < 320) }); if (seen.length > c.react) seen.shift(); const v = seen[0];
    const tw = v.x > f.x ? 'right' : 'left', aw = tw === 'left' ? 'right' : 'left', d = Math.abs(v.x - f.x), out = emptyInput();
    const threat = v.st + (v.mv?.id || ''); if (threat !== last) { last = threat; guess = r() < c.guard; }
    if ((f.state === 'blockstun' || (v.st === 'attack' && d < 330) || v.shot) && guess) { out.block = true; out[aw] = true; if (v.mv?.guard === 'low') out.down = true; q = []; holdT = 0; return out; }
    if (q.length) { const e = q[0]; if (e.t-- <= 0) { Object.assign(out, e.dir, { [e.k]: true }); if (e.t < -3) q.shift(); return out; } }
    else if (f.moveHit && f.state === 'attack' && r() < 0.3) { if (r() < c.plan) press(f.meter >= 100 ? 'super' : f.move.id === 'L3' || r() < 0.3 ? 'special' : 'light'); else press('light'); }
    else if (holdT-- <= 0) {
      const k = r();
      if (d > 190) { if (k < c.jump) { q.push({ t: 0, k: 'up', dir: { [tw]: true } }); press('heavy', {}, 16); } else if (k < 0.3) press('special'); else { hold = { [tw]: true }; holdT = 8 + r() * 16; } }
      else if (d > 125) { hold = k < 0.75 ? { [tw]: true } : { [aw]: true }; holdT = 5 + r() * 10; if (k > 0.9) press('heavy'); }
      else { if (k < 0.5) press('light'); else if (k < 0.62) press('heavy'); else if (k < 0.72) press('heavy', { [tw]: true }); else if (k < 0.8) press('light', { down: true }); else if (k < 0.88) press('special', r() < 0.4 ? { down: true } : {}); else if (k < 0.92) press('super'); hold = {}; holdT = r() * c.wait; }
    }
    if (holdT > 0) Object.assign(out, hold); return out;
  };
}
export function match(kind, me, foe, level, seed, opt = {}) {
  const m = createMatch({ p1: me, p2: foe, seed }), h = human(kind, seed + 3), ai = createAI(level, opt); let n = 0, stuck = 0, run = 0, worst = 0;
  while (m.phase !== 'matchEnd' && n++ < 24000) { step(m, { p1: h(m), p2: aiInput(m, 1, ai) }); if (m.phase === 'fight') { const f = m.p[0]; if (['hitstun', 'juggle', 'down', 'getup', 'thrown', 'crushed', 'stagger', 'blockstun'].includes(f.state)) { stuck++; worst = Math.max(worst, ++run); } else run = 0; } }
  return { win: m.winner === 0, close: Math.min(...m.wins) > 0, hits: m.p[0].stats.hits, combo: m.p[0].stats.maxCombo, stuck: stuck / m.frame, worst, sec: m.frame / 60 };
}
if (process.argv[1]?.endsWith('humans.mjs')) {
  const L = process.argv[2];
  if (!L) { const o = await Promise.all(['easy', 'normal', 'hard'].map(l => new Promise(ok => execFile(process.execPath, [process.argv[1], l], (e, s) => ok(e ? String(e) : s))))); console.log(o.join('').trim()); }
  else for (const k in PEOPLE) { const t = { win: 0, close: 0, hits: 0, combo: 0, stuck: 0, worst: 0, sec: 0 }; let n = 0; for (const a of ROSTER) for (let s = 0; s < 20; s++) { const x = match(k, a.id, ROSTER[(ROSTER.indexOf(a) + 1 + s % 9) % 10].id, L, s * 53 + 11); n++; for (const q in t) t[q] += +x[q]; } console.log(`${L.padEnd(7)}${k.padEnd(9)} wins ${Math.round(t.win / n * 100)}%  went to round 3 ${Math.round(t.close / n * 100)}%  hits ${(t.hits / n).toFixed(0)}  best combo ${(t.combo / n).toFixed(1)}  no control ${Math.round(t.stuck / n * 100)}% (longest ${(t.worst / n / 60).toFixed(1)} s)  ${(t.sec / n).toFixed(0)} s`); }
}
