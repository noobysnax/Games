// Draws thousands of sloppy thumbs at the recogniser.
import { Flick } from '../src/flick.js';
let seed = 11; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, n = () => rnd() + rnd() + rnd() - 1.5;
const dir = (a, l) => [Math.sin(a * Math.PI / 180) * l, Math.cos(a * Math.PI / 180) * l];
function play(path, { hz = 60, jitter = 0.012 } = {}) { // path: [x, y, seconds to get there]
  const out = [], f = new Flick((e) => out.push(e)); let t = 0, x = 0, y = 0; f.down(0, 0, 0); let tFire = null; const p0 = f.emit; f.emit = (e) => { if (e.type === 'pop') tFire = t; p0(e); };
  for (const [tx, ty, d] of path) { const k = Math.max(1, Math.round(d * hz)), sx = x, sy = y; for (let i = 1; i <= k; i++) { t += 1 / hz; const u = i / k; x = sx + (tx - sx) * u; y = sy + (ty - sy) * u; f.update(t); f.move(x + n() * jitter, y + n() * jitter, t); } }
  t += 1 / hz; f.up(t); return { pop: out.find((e) => e.type === 'pop'), id: out.find((e) => e.type === 'trick')?.id, count: out.filter((e) => e.type === 'pop').length, tFire };
}
const arc = (cx, cy, r, a0, a1, d, k = 8, ox = 0, oy = 0) => Array.from({ length: k }, (_, i) => { const a = (a0 + (a1 - a0) * (i + 1) / k) * Math.PI / 180; return [ox + cx + Math.sin(a) * r, oy + cy + Math.cos(a) * r, d / k]; });
const cases = {
  ollie: () => [[...dir(n() * 10, 1.6), 0.09 + rnd() * 0.06]], kickflip: () => [[...dir(-45 + n() * 12, 1.6), 0.09 + rnd() * 0.06]], heelflip: () => [[...dir(45 + n() * 12, 1.6), 0.09 + rnd() * 0.06]],
  shove: () => [[...dir(-90 + n() * 12, 1.5), 0.1 + rnd() * 0.05]], fsshove: () => [[...dir(90 + n() * 12, 1.5), 0.1 + rnd() * 0.05]],
  varial: () => [[...dir(-133 + n() * 8, 1.5), 0.12]], varheel: () => [[...dir(133 + n() * 8, 1.5), 0.12]],
  tre: () => arc(0, 1, 1 + rnd() * 0.2, 180, 285, 0.15), laser: () => arc(0, 1, 1 + rnd() * 0.2, 180, 75, 0.15),
  hardflip: () => arc(-1, 0, 1 + rnd() * 0.2, 90, -15, 0.15), inward: () => arc(1, 0, 1 + rnd() * 0.2, -90, 15, 0.15),
};
// arcs start at their own first point, so shift them to the origin
const shift = (p, o) => p.map(([x, y, d]) => [x + o[0], y + o[1], d]);
let bad = 0; const N = 400;
for (const pre of ['swipe', 'pull-down', 'nollie']) for (const [id, mk] of Object.entries(cases)) {
  let ok = 0, multi = 0, nol = 0, lat = 0; const wrong = {};
  for (let i = 0; i < N; i++) {
    let p = mk(); if (pre === 'nollie') p = p.map(([x, y, d]) => [x, -y, d]);
    const o = pre === 'swipe' ? [0, 0] : pre === 'pull-down' ? [n() * 0.1, -0.9 - rnd() * 0.4] : [n() * 0.1, 0.8 + rnd() * 0.3];
    const lead = pre === 'swipe' ? [] : pre === 'pull-down' ? [[...o, rnd() < 0.5 ? 0.12 : 0.35], [...o, 0.03 + rnd() * 0.3]] : [[...o, 0.4], [...o, 0.06 + rnd() * 0.2]];
    const r = play([...lead, ...shift(p, o)], { hz: rnd() < 0.5 ? 60 : 120 }); if (r.id === id) ok++; else wrong[r.id] = (wrong[r.id] || 0) + 1; if (r.count !== 1) multi++; if (r.pop?.nollie) nol++;
    lat += r.tFire - lead.reduce((s, q) => s + q[2], 0);
  }
  const acc = ok / N, want = pre === 'nollie' ? nol / N > 0.97 : nol / N < 0.03, pass = acc > 0.95 && !multi && want; if (!pass) { bad++; process.exitCode = 1; }
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${pre.padEnd(9)} ${id.padEnd(9)} ${(acc * 100).toFixed(1)}%  pop after ${(lat / N * 1000).toFixed(0)} ms ${multi ? 'multi ' + multi : ''} ${want ? '' : 'nollie ' + nol} ${JSON.stringify(wrong)}`);
}
const tap = play([[0.02, 0.01, 0.06]]), hold = play([[0.02, 0.01, 0.5]]), ql = play([[0, -1, 0.08], [0, -1, 0.03]]);
for (const [k, v] of [['tap ollies', tap.id === 'ollie' && !tap.pop.nollie], ['longer hold pops higher', hold.pop.power > tap.pop.power + 0.2], ['quick down-flick is a nollie', ql.pop.nollie]]) { if (!v) { bad++; process.exitCode = 1; } console.log(v ? 'ok  ' : 'FAIL', k); }
console.log(bad ? `${bad} failed` : 'all gestures pass');
