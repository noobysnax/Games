// Simulated phones: the pacer has to settle, not hunt.
import { Pace, LEVELS } from '../src/pace.js';
let bad = 0; const ok = (n, c, d = '') => { console.log((c ? 'ok   ' : 'FAIL ') + n + ' ' + d); if (!c) bad++; };
function phone(cost, hz = 60, secs = 90, start = 1, lim = 0) {
  let changes = 0, L = start; const p = new Pace((l) => { L = l; changes++; }, start), T = 1000 / hz; let t = 0, last = 0, seed = 1, late = 0, n = 0, steps = [], lastChange = 0, seen = L; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  while (t < secs * 1000) { const busy = cost(LEVELS[L], t) * (0.94 + rnd() * 0.12); t += Math.max(T, lim, Math.ceil(busy / T - 1e-6) * T); let raw = t - last; if (p.early(raw)) { t += T; raw = t - last; } last = t; const dt = p.step(raw + (rnd() - 0.5) * 1.6); p.watch(raw); if (L !== seen) { seen = L; lastChange = t; } if (t > secs * 500) { n++; if (raw > p.P * 1.5) late++; steps.push(dt); } }
  const m = steps.reduce((a, b) => a + b) / n; return { L, changes, late: late / n, fps: 1000 / m, lastChange: lastChange / 1000, jit: Math.sqrt(steps.reduce((a, b) => a + (b - m) ** 2, 0) / n) };
}
const gpu = (full, fixed = 3) => ([s, lite]) => fixed + full * s * s * (lite ? 0.7 : 1), say = (r) => `level ${r.L}, ${r.fps.toFixed(0)} fps, ${(r.late * 100).toFixed(1)}% late, last change ${r.lastChange.toFixed(0)} s, step jitter ${r.jit.toFixed(2)} ms`;
let r = phone(gpu(8)); ok('fast phone reaches full quality', r.L === 0 && r.late < 0.01 && r.jit < 0.4, say(r));
r = phone(gpu(17)); ok('mid phone settles smooth', r.late < 0.02 && r.lastChange < 45, say(r));
r = phone(gpu(30)); ok('slow phone settles smooth', r.late < 0.02 && r.lastChange < 45, say(r));
r = phone(gpu(55, 2)); ok('very slow phone uses lighter shading', r.L >= 4 && r.late < 0.05, say(r));
r = phone(gpu(8), 60, 90, 1, 33.34); ok('30 fps battery saver keeps its picture', r.L <= 1 && r.fps > 29, say(r));
r = phone(gpu(8), 120); ok('120 Hz draws an even 60', Math.abs(r.fps - 60) < 1 && r.L === 0 && r.jit < 0.4, say(r));
r = phone(gpu(6, 2), 90); ok('90 Hz runs at 90', r.fps > 85, say(r));
r = phone((l, t) => gpu(t > 40000 ? 28 : 9)(l)); ok('phone that heats up steps down', r.L >= 2 && r.late < 0.05, say(r));
r = phone(gpu(20, 19)); ok('overloaded phone locks to a steady 30', Math.abs(r.fps - 30) < 1 && r.jit < 0.4 && r.lastChange < 60, say(r));
let worst = 0; for (let f = 4; f < 80; f += 4) for (const b of [2, 8, 14]) { r = phone(gpu(f, b)); if (r.jit > worst) worst = r.jit; if (r.jit > 1.6 || r.fps < 29) ok(`phone with ${f} + ${b} ms a frame stays even`, false, say(r)); } ok('57 other phones stay even', worst <= 1.6, `worst jitter ${worst.toFixed(2)} ms`);
if (bad) process.exit(1); console.log('pacing checks pass');
