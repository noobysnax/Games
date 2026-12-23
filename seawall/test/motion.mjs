// Random riding over the real map while every drawn joint is watched: no part of the skater may jump, stretch or leave the board.
import { Vector3 } from 'three';
import { buildMap } from '../src/districts.js';
import { Collider, RailSet } from '../src/collide.js';
import { Skater, STEP, ASSIST } from '../src/skater.js';
import { Pose } from '../src/pose.js';
const B = buildMap(), col = new Collider(B.V, B.N, B.S), rails = new RailSet(B.rails), ids = ['ollie', 'kickflip', 'tre', 'shove', 'heelflip', 'laser'];
let seed = +(process.env.SEED || 11); const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, hip = [], foot = [], reach = [], where = new Map(); let time = 0;
for (let k = 0; k < 24; k++) {
  const sp = B.spots[(k * 5 + 1) % B.spots.length], s = new Skater(col, rails), pose = new Pose(); s.assist = ASSIST.easy; s.reset(sp.p, sp.yaw); const inp = { sx: 0, sy: 1, ry: 1, hold: false, hx: 0, hy: 0, manual: 0, events: [] }, p = new Vector3(), v = new Vector3(), q = new Vector3(), u = new Vector3(); let warm = 0, last = '';
  for (let i = 0; i < 25 / STEP; i++) {
    if (rnd() < 0.012) { inp.sx = rnd() < 0.5 ? 0 : rnd() * 2 - 1; inp.sy = inp.ry = rnd() < 0.85 ? 1 : rnd() * 2 - 1; } if (rnd() < 0.007) inp.events.push({ type: 'pop', power: 0.4 + rnd() * 0.6 }, { type: 'trick', id: ids[rnd() * 6 | 0] }); if (rnd() < 0.008) inp.hold = !inp.hold; if (rnd() < 0.003) inp.manual = [0, 1, -1][rnd() * 3 | 0];
    s.step(inp); const ev = s.ev.map((e) => e.type).join(); s.ev.length = 0; if (ev) last = ev + ' ' + s.mode; if (s.mode === 'bail' || /oob|splash/.test(ev)) { s.reset(s.mode === 'bail' ? s.safe.p.clone() : sp.p, sp.yaw); pose.S = {}; warm = 0; continue; }
    pose.update(s, STEP, s.outP, s.outQ); time += STEP; q.fromArray(pose.J, 0); u.copy(q).sub(p).divideScalar(STEP); p.copy(q);
    if (++warm > 3) { const a = u.distanceTo(v) / STEP / 9.81; hip.push(a); if (a > 60) where.set(last, (where.get(last) || 0) + 1); for (const j of [11, 15]) { const h = new Vector3().fromArray(pose.J, (j - 2) * 3), an = new Vector3().fromArray(pose.J, j * 3); reach.push(h.distanceTo(an)); if (s.mode === 'ground' && s.pushT < 0 && s.landT > 0.3 && !s.hip && !(pose.S.push > 0.02)) { an.sub(pose.boardP).applyQuaternion(pose.boardQ.clone().invert()); foot.push(Math.abs(an.y - 0.19)); } } } v.copy(u);
  }
}
const at = (a, f) => a.sort((x, y) => x - y)[Math.min(a.length - 1, a.length * f | 0)], want = (n, v, hi, unit) => { const ok = v <= hi; if (!ok) process.exitCode = 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}: ${v.toFixed(3)}${unit} (up to ${hi})`); };
console.log(`${(time / 60).toFixed(1)} minutes of random riding`);
want('body jolt, 999 steps in 1000', at(hip, 0.999), 32, ' g'); want('body jolt, worst', at(hip, 1), 165, ' g'); want('foot off the deck while rolling, 99 in 100', at(foot, 0.99), 0.03, ' m'); want('legs never stretch', at(reach, 1), 0.9, ' m');
console.log('jolts over 60 g follow:', [...where].sort((a, b) => b[1] - a[1]).slice(0, 14).map((x) => x.join(' x')).join(' | '));
