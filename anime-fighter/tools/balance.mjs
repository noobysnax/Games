// Balance report: round-robin AI vs AI plus simple player bots. node tools/balance.mjs [seeds]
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
  // walks in and repeats one special
  repeat: (m, n) => { const f = m.p[0], o = m.p[1], tw = o.x > f.x ? 'right' : 'left'; return Math.abs(o.x - f.x) > 110 ? I({ [tw]: true }) : I({ down: true, special: n % 6 < 2 }); },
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
if (process.argv[1].endsWith('balance.mjs')) {
  const N = +process.argv[2] || 4;
  const w = {}, g = {}; let fr = 0, ko = 0, games = 0; const S = { ex: 0, bursts: 0, perfects: 0, supers: 0, specials: 0, throws: 0 };
  for (const a of ROSTER) for (const b of ROSTER) if (a !== b) for (let s = 0; s < N; s++) {
    const m = play(a.id, b.id, 'hard', 'hard', s * 977 + 13 + ROSTER.indexOf(a) * 31 + ROSTER.indexOf(b)); games++; fr += m.frame;
    g[a.id] = (g[a.id] || 0) + 1; g[b.id] = (g[b.id] || 0) + 1;
    if (m.winner >= 0) { const k = [a, b][m.winner].id; w[k] = (w[k] || 0) + 1; }
    for (const p of m.p) for (const k in S) S[k] += p.stats[k];
  }
  console.log('win% hard mirror-level:', ROSTER.map(r => `${r.id} ${Math.round(100 * (w[r.id] || 0) / g[r.id])}`).join('  '));
  console.log('avg match s', (fr / games / 60).toFixed(1), 'per match', Object.entries(S).map(([k, v]) => `${k} ${(v / games).toFixed(1)}`).join(' '));
  for (const [bn, bot] of Object.entries(BOTS)) console.log(bn.padEnd(9), ['easy', 'normal', 'hard'].map(l => { let k = 0, t = 0; for (const a of ROSTER) for (let s = 0; s < 5; s++) { const m = play(a.id, ROSTER[(ROSTER.indexOf(a) + s * 2 + 1) % 10].id, null, l, s * 131 + 7 + ROSTER.indexOf(a), bot); t++; if (m.winner === 0) k++; } return `${l} ${k}/${t}`; }).join('  '));
  for (const [x, y] of [['normal', 'easy'], ['hard', 'normal'], ['boss', 'hard']]) { let k = 0; for (let s = 0; s < 40; s++) { const m = play(ROSTER[s % 10].id, ROSTER[(s * 3 + 1) % 10].id, x, y, s + 5); if (m.winner === 0) k++; } console.log(x, 'beats', y, k, '/40'); }
}
