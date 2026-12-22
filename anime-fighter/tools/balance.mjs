// Balance report: round-robin AI vs AI plus simple one-trick player bots, split over processes. node tools/balance.mjs [seeds]
import { execFile } from 'node:child_process';
import { createMatch, step, emptyInput } from '../src/sim.js';
import { createAI, aiInput } from '../src/ai.js';
import { ROSTER } from '../src/roster.js';
const I = o => ({ ...emptyInput(), ...o });
export function play(p1, p2, l1, l2, seed, bot) {
  const m = createMatch({ p1, p2, seed }); const a = l1 && createAI(l1), b = createAI(l2); let n = 0;
  while (m.phase !== 'matchEnd' && n++ < 60 * 400) step(m, { p1: bot ? bot(m, n) : aiInput(m, 0, a), p2: aiInput(m, 1, b) });
  return m;
}
export const BOTS = {
  mash: (m, n) => { const f = m.p[0], o = m.p[1], tw = o.x > f.x ? 'right' : 'left'; return I({ [tw]: Math.abs(o.x - f.x) > 100, light: n % 4 < 2, heavy: n % 9 === 0 }); },
  mashAll: (m, n) => { const f = m.p[0], o = m.p[1], tw = o.x > f.x ? 'right' : 'left'; return I({ [tw]: Math.abs(o.x - f.x) > 100, light: n % 4 < 2, heavy: n % 9 === 0, special: n % 23 < 2, super: n % 31 < 2 }); },
  fireball: (m, n) => { const f = m.p[0], o = m.p[1], aw = o.x > f.x ? 'left' : 'right'; return I({ special: n % 20 < 2, [aw]: Math.abs(o.x - f.x) < 260 && n % 20 > 4 }); },
  // walks in and repeats one move: a special, a grab, a low, or jab until EX
  repeat: (m, n) => { const f = m.p[0], o = m.p[1], tw = o.x > f.x ? 'right' : 'left'; return Math.abs(o.x - f.x) > 110 ? I({ [tw]: true }) : I({ down: true, special: n % 6 < 2 }); },
  grab: (m, n) => { const f = m.p[0], o = m.p[1], tw = o.x > f.x ? 'right' : 'left'; return Math.abs(o.x - f.x) > 140 ? I({ [tw]: true }) : I({ special: n % 6 < 2 }); },
  // light and special in turn, and guard then clamp or EX
  LS: (m, n) => { const f = m.p[0], o = m.p[1], tw = o.x > f.x ? 'right' : 'left', g = [6, 10, 14][o.def.name.length % 3]; return Math.abs(o.x - f.x) > 125 ? I({ [tw]: true }) : I({ light: n % (2 * g) < 2, special: (n + g) % (2 * g) < 2 }); },
  guardS: (m, n) => { const f = m.p[0], o = m.p[1], tw = o.x > f.x ? 'right' : 'left', go = n % 50 < 4 && !f.grabCd; return Math.abs(o.x - f.x) > 125 ? I({ [tw]: true }) : I({ block: !go, light: n % 50 > 24 && n % 50 < 27, special: go && f.meter < 35, super: go && f.meter >= 35 }); },
  low: (m, n) => { const f = m.p[0], o = m.p[1], tw = o.x > f.x ? 'right' : 'left'; return Math.abs(o.x - f.x) > 95 ? I({ [tw]: true }) : I({ down: true, light: n % 6 < 2 }); },
  // taps light from the very edge of its range, standing and crouching
  tip: (m, n) => { const f = m.p[0], o = m.p[1], tw = o.x > f.x ? 'right' : 'left'; return Math.abs(o.x - f.x) > 122 ? I({ [tw]: true }) : I({ light: n % 5 < 2 }); },
  tipLow: (m, n) => { const f = m.p[0], o = m.p[1], tw = o.x > f.x ? 'right' : 'left'; return Math.abs(o.x - f.x) > 135 ? I({ [tw]: true }) : I({ down: true, light: n % 5 < 2 }); },
  dive: (m, n) => { const f = m.p[0], o = m.p[1], tw = o.x > f.x ? 'right' : 'left'; return I({ [tw]: Math.abs(o.x - f.x) > 60, up: n % 36 < 3, special: f.y > 60 && n % 4 < 2 }); },
  jabEX: (m, n) => { const f = m.p[0], o = m.p[1], tw = o.x > f.x ? 'right' : 'left'; return I({ [tw]: Math.abs(o.x - f.x) > 95, light: n % 6 < 2, super: f.meter >= 35 && n % 5 < 2 }); },
  jumper: (m, n) => { const f = m.p[0], o = m.p[1], tw = o.x > f.x ? 'right' : 'left'; return I({ [tw]: true, up: n % 40 < 3, heavy: n % 40 > 22 && n % 40 < 25, light: n % 40 > 32 && n % 4 < 2 }); },
  // blocks when attacked, punishes, simple combos: a competent beginner
  solid: (m, n) => { const f = m.p[0], o = m.p[1], tw = o.x > f.x ? 'right' : 'left', aw = tw === 'left' ? 'right' : 'left', d = Math.abs(o.x - f.x);
    const atk = o.state === 'attack' && o.move && o.mf > 9 && o.mf < o.move.startup + o.move.active + 2 || m.projectiles.some(p => p.owner === 1 && !p.dead && Math.abs(p.x - f.x) < 200);
    if (atk && !['attack', 'throw'].includes(f.state)) return I({ block: true, [aw]: true });
    if (f.meter >= 100 && d < 130 && f.moveHit) return I({ super: true });
    if (d > 95) return I({ [tw]: true });
    if (o.state === 'blockstun' || n % 200 > 170) return I({ [tw]: true, heavy: n % 12 < 2 });
    return I({ light: n % 6 < 2, special: f.move?.id === 'L3' && f.moveHit }); },
};
const LV = ['normal', 'hard', 'boss'];
function part(k, of, N) {
  const w = {}, g = {}, S = { ex: 0, bursts: 0, perfects: 0, supers: 0, specials: 0, throws: 0 }, bots = {}, tiers = {}; let fr = 0, games = 0, i = 0;
  for (let s = 0; s < N; s++) for (const a of ROSTER) for (const b of ROSTER) if (a !== b && i++ % of === k) { const m = play(a.id, b.id, 'hard', 'hard', s * 977 + 13 + ROSTER.indexOf(a) * 31 + ROSTER.indexOf(b)); games++; fr += m.frame; for (const d of [a, b]) g[d.id] = (g[d.id] || 0) + 1; if (m.winner >= 0) { const q = [a, b][m.winner].id; w[q] = (w[q] || 0) + 1; } for (const p of m.p) for (const q in S) S[q] += p.stats[q]; }
  for (const bn in BOTS) for (const l of LV) for (const a of ROSTER) for (let s = 0; s < 6; s++) if (i++ % of === k) { const m = play(a.id, ROSTER[(ROSTER.indexOf(a) + s + 1) % 10].id, null, l, s * 131 + 7 + ROSTER.indexOf(a), BOTS[bn]); const q = `${bn}|${l}|${a.id}`; (bots[q] ||= [0, 0])[1]++; if (m.winner === 0) bots[q][0]++; }
  for (const [x, y] of [['normal', 'easy'], ['hard', 'normal'], ['boss', 'hard']]) for (let s = 0; s < 40; s++) if (i++ % of === k && play(ROSTER[s % 10].id, ROSTER[(s * 3 + 1) % 10].id, x, y, s + 5).winner === 0) tiers[`${x} beats ${y}`] = (tiers[`${x} beats ${y}`] || 0) + 1;
  return { w, g, S, bots, tiers, fr, games };
}
if (process.argv[1]?.endsWith('balance.mjs')) {
  const N = +process.argv[2] || 14, of = 4;
  if (process.argv[3] !== undefined) console.log(JSON.stringify(part(+process.argv[3], of, N)));
  else {
    const R = await Promise.all([...Array(of).keys()].map(k => new Promise((ok, no) => execFile(process.execPath, [process.argv[1], N, k], { maxBuffer: 1e7 }, (e, o) => (e ? no(e) : ok(JSON.parse(o)))))));
    const sum = f => R.reduce((t, r) => t + (f(r) || 0), 0), games = sum(r => r.games);
    console.log(`win% on Hard (${games / 5} matches each):`, ROSTER.map(d => `${d.id} ${Math.round(100 * sum(r => r.w[d.id]) / sum(r => r.g[d.id]))}`).join('  '));
    console.log('average match', (sum(r => r.fr) / games / 60).toFixed(1), 's; per match', Object.keys(R[0].S).map(k => `${k} ${(sum(r => r.S[k]) / games).toFixed(1)}`).join(', '));
    console.log('one-trick bots, wins out of 60, and their best fighters (of 6):');
    for (const bn in BOTS) console.log(' ', bn.padEnd(9), LV.map(l => { const per = ROSTER.map(d => [d.id, sum(r => r.bots[`${bn}|${l}|${d.id}`]?.[0])]).sort((a, b) => b[1] - a[1]); return `${l} ${per.reduce((t, p) => t + p[1], 0)} (${per.filter(p => p[1] > 3).slice(0, 3).map(p => p.join(' ')).join(', ')})`; }).join('  '));
    console.log(Object.keys(R[0].tiers).map(k => `${k} ${sum(r => r.tiers[k])}/40`).join(', '));
  }
}
