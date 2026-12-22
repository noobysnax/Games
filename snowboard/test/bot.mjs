// A bot rider: steers for the best line (centreline, trees and rocks avoided) and can throw tricks.
import { Sim } from '../src/sim.js';
import { STEP } from '../src/physics.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export function ride(course, { policy = () => {}, start = 3, maxT = 150, avoid = true, tuck = true, skill = 1 } = {}) {
  const sim = new Sim(course), r = sim.rider; sim.reset(start);
  const inp = { steer: 0, pitch: 0, roll: 0, jump: false, boost: false, brake: 0, grab: 0 };
  const log = { crashes: [], airs: [], speeds: {}, tricks: [], av: [], rails: [], banks: [], near: 0 };
  let t = 0, air = null, aim = 0, k = 0;
  while (t < maxT) {
    const d = r.d, sp = Math.max(r.speed, 4);
    if (k++ % 6 === 0) {
      // sample headings, score each by clearance from obstacles and distance from the centreline ahead
      let best = 1e9; const horizon = 9 + sp * 0.95;
      for (let i = -9; i <= 9; i++) {
        const a = i * 0.085, dx = Math.sin(a), dz = Math.cos(a), ex = r.pos.x + dx * horizon, ed = d + dz * horizon;
        const w = Math.max(2, course.halfWidth(ed) * 0.45);
        let c = Math.max(0, Math.abs(ex - course.centerX(ed) - (policy.offset ? policy.offset(d) : 0)) - (policy.offset ? 0 : w * 0.5)) * 0.28 + Math.abs(a - aim) * 0.6;
        if (avoid) for (let q = 1; q <= 5; q++) {
          const f = (q / 5) * horizon, x = r.pos.x + dx * f, z = -(d + dz * f);
          course.collidersNear(x, z, (o) => {
            const wx = o.x - r.pos.x, wd = -o.z - d, al = wx * dx + wd * dz; if (al < 0 || al > horizon + 3) return;
            const lat = Math.abs(wx * dz - wd * dx), m = o.r + 0.5 + skill * 0.55; if (lat < m) c += (m - lat) * 26 / (3 + al * 0.25);
          });
        }
        if (c < best) { best = c; aim = a; }
      }
    }
    const board = r.sw > 0 ? r.yaw : r.yaw + Math.PI, err = wrap(-aim - board);
    Object.assign(inp, { steer: r.mode === 'ground' ? Math.max(-1, Math.min(1, -err * 3.2)) : 0, pitch: r.mode === 'ground' && (tuck || d < 16) ? -1 : 0, roll: 0, jump: false, boost: false, brake: 0, grab: 0 });
    policy.act && policy.act(r, inp, d, sim);
    sim.step(inp); t += STEP;
    for (const m of course.spec.sections) if (!(m[0] in log.speeds) && d >= m[0]) log.speeds[m[0]] = +r.speed.toFixed(1);
    if (r.mode === 'air' && !air) air = { d, v: r.speed, h: 0 };
    if (air) { air.h = Math.max(air.h, r.height); if (r.mode !== 'air') { air.t = +(r.airTime).toFixed(2); air.len = d - air.d; if (air.len > 6) log.airs.push(air); air = null; } }
    for (const e of r.events) { if (e.type === 'crash') log.crashes.push(`${e.reason}@${d.toFixed(0)}`); if (e.type === 'railStart') log.rails.push(e.name); if (e.type === 'near') log.near++; }
    for (const e of sim.avEvents) log.av.push(`${e.type}@${d.toFixed(0)}`);
    for (const e of sim.score.events) { if (e.type === 'trick') log.tricks.push(`${e.name} ${e.points}`); if (e.type === 'bank') log.banks.push(e.points); }
    if (Number.isNaN(r.pos.x + r.pos.y + r.pos.z)) throw new Error('NaN at d=' + d);
    sim.drain();
    if ((r.finished && r.speed < 1) || (r.mode === 'buried' && r.crashT > 1)) break;
  }
  return { sim, r, log, stats: sim.score.stats };
}
