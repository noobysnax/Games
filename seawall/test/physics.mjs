// The reference test: is there a body with weight on this board, and does it obey the same rules as a real one?
// Every number here is measured from the drawn skeleton and the ridden path, not read back from a setting.
import { Vector3, PerspectiveCamera } from 'three';
import { Collider, RailSet } from '../src/collide.js';
import { Skater, STEP, ASSIST } from '../src/skater.js';
import { Pose } from '../src/pose.js';
import { Cam } from '../src/camera.js';
const G = 9.81, deg = 180 / Math.PI, bad = []; let n = 0;
const want = (name, v, lo, hi, unit = '') => { n++; const ok = v >= lo && v <= hi; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${Number(v).toFixed(3)}${unit} (${lo} to ${hi})`); if (!ok) { bad.push(name); process.exitCode = 1; } };
// a floor whose height follows a profile along z; normals are smooth
function ground(fn, z0, z1, dz = 0.05) {
  const V = [], N = [], S = []; const nn = (z) => { const d = (fn(z + 1e-3) - fn(z - 1e-3)) / 2e-3, l = Math.hypot(1, d); return [0, 1 / l, -d / l]; };
  for (let z = z0; z < z1 - 1e-6; z += dz) { const a = fn(z), b = fn(z + dz), na = nn(z), nb = nn(z + dz), X = 60; V.push(-X, a, z, -X, b, z + dz, X, b, z + dz, -X, a, z, X, b, z + dz, X, a, z); N.push(...na, ...nb, ...nb, ...na, ...nb, ...na); S.push(0, 0); }
  return new Collider(V, N, S);
}
const FL = 400, flat = new Collider([-FL, 0, -FL, -FL, 0, FL, FL, 0, FL, -FL, 0, -FL, FL, 0, FL, FL, 0, -FL], Array(6).fill([0, 1, 0]).flat(), [0, 0]);
const pop = (id = 'ollie', power = 0.9) => [{ type: 'pop', power }, { type: 'trick', id }];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// one frame = 1/120 s so the drawing is sampled as finely as the physics
function ride(secs, fn, { v0 = 0, at = new Vector3(), yaw = 0, col = flat, assist = 'easy', warm = 0.8 } = {}) {
  const s = new Skater(col, new RailSet([])), pose = new Pose(); s.assist = ASSIST[assist]; s.reset(at, yaw); s.V.copy(s.F).multiplyScalar(v0);
  const inp = { sx: 0, sy: 0, ry: 0, hold: false, hx: 0, hy: 0, manual: 0, events: [] }, log = [], ev = [], cam = new Cam(new PerspectiveCamera(), col); cam.snap(s);
  const W = Math.round(warm / STEP); for (let i = -W; i < secs / STEP; i++) {
    const t = i * STEP; if (i >= 0) fn(s, inp, t, ev, log); s.step(inp); for (const e of s.ev) ev.push({ ...e, tt: t }); s.ev.length = 0; if (s.mode === 'bail') break;
    pose.update(s, STEP, s.outP, s.outQ); cam.follow(s, s.outP, STEP, false); const J = (k) => new Vector3().fromArray(pose.J, k * 3);
    if (i >= 0) log.push({ t, mode: s.mode, P: s.P.clone(), V: s.V.clone(), U: s.U.clone(), F: s.F.clone(), sp: s.speed, hip: J(0), chest: J(1), head: J(2), hand: J(5), a0: J(11), a1: J(15), bp: pose.boardP.clone(), bq: pose.boardQ.clone(), push: s.pushT, gnd: pose.planted, flip: s.flip?.p, yaw: s.spinAcc, cam: cam.c.position.clone(), look: cam.f.clone(), fov: cam.fov });
  }
  return { s, log, ev, land: ev.find((e) => e.type === 'land'), bailed: s.mode === 'bail' };
}
const seg = (r, a, b) => r.log.filter((q) => q.t >= a && q.t < b), max = (l, f) => l.reduce((m, q) => Math.max(m, f(q)), -1e9), min = (l, f) => l.reduce((m, q) => Math.min(m, f(q)), 1e9);

console.log('\n-- rolling'); {
  const r = ride(20, () => {}, { v0: 6 }), a = r.log[0], b = r.log.at(-1); want('coasting at 6 m/s slows by', (a.sp - b.sp) / 20, 0.08, 0.26, ' m/s2');
  const q = ride(4, (s, i) => { i.sy = 1; }), ps = q.ev.filter((e) => e.type === 'push'); want('speed after four seconds of pushing', q.log.at(-1).sp, 8.5, 11.8, ' m/s'); want('time between pushes', (ps[3].tt - ps[1].tt) / 2, 0.55, 1.1, ' s');
  const vs = ps.map((p) => q.log.find((l) => l.t >= p.tt - 0.02).sp); want('first push adds more than the third', (vs[1] - vs[0]) / Math.max(0.01, vs[3] - vs[2]), 1.15, 5, 'x');
  // the pushing foot is on the ground: it must stay where it was put
  let slip = 0, c = 0, i0 = -1; q.log.forEach((l, i) => { const k = l.gnd; if (k === undefined || k < 0 || k === null) { i0 = -1; return; } const f = k ? l.a1 : l.a0; if (i0 < 0) { i0 = i; return; } const p = q.log[i - 1], pf = k ? p.a1 : p.a0; slip = Math.max(slip, Math.hypot(f.x - pf.x, f.z - pf.z) / STEP); c++; });
  want('frames with the pushing foot planted', c, 40, 400); want('planted foot slides at most', c ? slip : 99, 0, 0.8, ' m/s');
}
{
  const acc = (r) => { let m = 0; for (let i = 7; i < r.log.length; i++) m = Math.max(m, (r.log[i].sp - r.log[i - 6].sp) / STEP / 6); return m; };
  const q = ride(16, (s, i) => { i.sy = 0.9; }), t5 = q.log.find((l) => l.sp > 5).t; want('5 m/s from a standstill takes', t5, 1, 1.7, ' s'); want('a push swells, it never kicks you', acc(q), 3, 8, ' m/s2');
  const c = q.log.filter((l) => l.t > 6), ps = q.ev.filter((e) => e.type === 'push' && e.tt > 6).map((e) => e.tt), gaps = ps.slice(1).map((x, i) => x - ps[i]); want('cruising: speed wanders by', max(c, (l) => l.sp) - min(c, (l) => l.sp), 0, 0.8, ' m/s'); want('  longest wait between pushes', Math.max(...gaps), 1, 2.6, ' s'); want('  they keep a beat: longest over shortest', Math.max(...gaps) / Math.min(...gaps), 1, 1.25, 'x');
  const lo = ride(8, (s, i) => { i.sy = 0.4; }), hi = ride(8, (s, i) => { i.sy = 1; }); want('thumb height sets the pace: slow', lo.log.at(-1).sp, 4, 6, ' m/s'); want('  and fast', hi.log.at(-1).sp, 10.8, 12.2, ' m/s');
  const h = q.log.filter((l) => l.t > 0.8 && l.t < 1.8); want('the body works: hips drop into each push by', max(h, (l) => l.hip.y) - min(h, (l) => l.hip.y), 0.06, 0.22, ' m');
}
console.log('\n-- weight in an ollie'); {
  const r = ride(2, (s, i, t, ev, l) => { i.hold = t < 0.35; if (!i.hold && !l.did) { l.did = 1; i.events.push(...pop('ollie', 0.85)); } }, { v0: 6 }), air = r.log.filter((q) => q.mode === 'air'), t0 = air[0].t, T = air.length * STEP, L = r.land;
  want('time in the air', T, 0.55, 0.74, ' s'); want('board peak height', max(air, (q) => q.P.y), 0.62, 0.98, ' m');
  // hips: fit a parabola to the free part of the jump
  const fr = seg(r, t0 + 0.2, t0 + T - 0.06); const X = fr.map((q) => q.t - t0 - T / 2), Y = fr.map((q) => q.hip.y); const m = X.length, S = [0, 1, 2, 3, 4].map((k) => X.reduce((a, x) => a + x ** k, 0)), B = [0, 1, 2].map((k) => X.reduce((a, x, i) => a + Y[i] * x ** k, 0)); void m;
  const A3 = [[S[0], S[1], S[2], B[0]], [S[1], S[2], S[3], B[1]], [S[2], S[3], S[4], B[2]]]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== j) { const k = A3[j][i] / A3[i][i]; for (let c = i; c < 4; c++) A3[j][c] -= k * A3[i][c]; } const co = A3.map((r, i) => r[3] / r[i]);
  want('body falls with gravity', -2 * co[2], 8.8, 10.8, ' m/s2'); want('strays from a true arc by', Math.max(...X.map((x, i) => Math.abs(Y[i] - co[0] - co[1] * x - co[2] * x * x))), 0, 0.035, ' m');
  const top = air.reduce((a, b) => b.P.y > a.P.y ? b : a); want('knees come up over the board', top.hip.y - top.bp.y, 0.42, 0.72, ' m'); const tap = ride(1, (s, i, t, ev, l) => { if (!l.did) { l.did = 1; i.events.push(...pop('ollie', 0.85)); } }, { v0: 6 }), tt = tap.log.reduce((a, b) => b.P.y > a.P.y ? b : a); want('standing pop: board rises further than the body', tt.P.y - (tt.hip.y - tap.log[0].hip.y), 0.1, 0.6, ' m');
  // landing
  const at = L.tt, hl = r.log.find((q) => q.t >= at).hip.y, dip = seg(r, at, at + 0.4).reduce((a, b) => b.hip.y < a.hip.y ? b : a); want('hips sink on landing', hl - dip.hip.y, 0.19, 0.36, ' m'); { const g = r.log.filter((q) => q.mode === 'air'), rise = Math.max(...g.map((q) => (q.P.y - q.look.y))) - (g[0].P.y - g[0].look.y); want('you see the jump: skater climbs in the frame', rise, 0.35, 0.7, ' m'); const ch = (q) => q.chest.y - q.hip.y; want('chest folds down on landing', ch(r.log.find((q) => q.t >= at)) - min(seg(r, at, at + 0.4), ch), 0.03, 0.2, ' m'); } want('lowest point comes after', dip.t - at, 0.06, 0.22, ' s'); want('back to standing height within', (r.log.filter((q) => q.t > at + 0.15 && Math.abs(q.hip.y - r.log.at(-1).hip.y) > 0.05).at(-1)?.t || at) - at, 0.15, 0.75, ' s');
  const vy = r.log.map((q, i) => i ? (q.hip.y - r.log[i - 1].hip.y) / STEP : 0), acc = vy.slice(2).map((v, i) => Math.abs(v - vy[i + 1]) / STEP); want('hardest jolt to the body', Math.max(...acc) / G, 0, 14, ' g'); want('hip fall speed carries through touchdown', Math.abs(vy[r.log.findIndex((q) => q.t >= at) + 2] / vy[r.log.findIndex((q) => q.t >= at) - 2]), 0.7, 1.15, 'x');
  const hs = [0.4, 0.7, 1].map((p) => max(ride(1.6, (s, i, t, e, l) => { if (!l.did) { l.did = 1; i.events.push(...pop('ollie', p)); } }, { v0: 6 }).log, (q) => q.P.y)); want('more power, more height', hs[2] - hs[0], 0.2, 0.7, ' m'); want('and evenly', (hs[2] - hs[1]) / (hs[1] - hs[0]), 0.6, 1.7, 'x');
  const pre = r.log.find((q) => q.mode === 'air').sp; void pre; want('speed kept through an ollie', r.log.find((q) => q.t > L.tt + 0.05).sp / Math.hypot(r.log.find((q) => q.mode === 'air').V.x, r.log.find((q) => q.mode === 'air').V.z), 0.92, 1, 'x');
}
console.log('\n-- feet and board'); {
  const inBoard = (q, a) => a.clone().sub(q.bp).applyQuaternion(q.bq.clone().invert()); let off = 0;
  const r = ride(3, (s, i, t, e, l) => { i.sx = t < 1.5 ? 0.6 : 0; if (t > 1.6 && !l.did) { l.did = 1; i.events.push(...pop('kickflip', 0.9)); } }, { v0: 6 }); for (const q of r.log) if (q.mode === 'ground' && q.t > 0.4) for (const a of [q.a0, q.a1]) { const p = inBoard(q, a); off = Math.max(off, Math.abs(p.y - 0.19), Math.abs(p.x) - 0.09); }
  want('ankles stay on the deck while riding and landing', off, 0, 0.035, ' m');
  const f = r.log.filter((q) => q.flip !== undefined); const ro = []; for (let i = 1; i < f.length; i++) { const d = f[i - 1].bq.clone().invert().multiply(f[i].bq); ro.push(2 * Math.asin(Math.min(1, Math.hypot(d.x, d.y, d.z))) / STEP); } const mid = ro.slice(ro.length * 0.1 | 0, ro.length * 0.85 | 0); want('a kickflip spins at a steady rate', Math.max(...mid) / Math.min(...mid), 1, 1.35, 'x'); want('one turn takes', f.length * STEP, 0.26, 0.46, ' s');
  let clear = 9; for (const q of f) { if (q.flip < 0.2 || q.flip > 0.8) continue; const up = new Vector3(1, 0, 0).applyQuaternion(q.bq); const need = 0.01 + 0.1 * Math.abs(up.y); for (const a of [q.a0, q.a1]) clear = Math.min(clear, a.y - 0.1 - (q.bp.y + 0.06 * new Vector3(0, 1, 0).applyQuaternion(q.bq).y) - need); } want('shoes clear the spinning board', clear, 0, 0.3, ' m');
  const c = r.ev.find((e) => e.type === 'catch'); want('board is caught before it lands', r.land.tt - c.tt, 0.06, 0.35, ' s');
}
console.log('\n-- carving'); {
  let r5 = 0; for (const v of [3.5, 6, 9]) {
    const r = ride(2.4, (s, i) => { i.sx = 1; }, { v0: v }), q = seg(r, 1.2, 1.9), w = Math.abs(wrap(Math.atan2(q.at(-1).V.x, q.at(-1).V.z) - Math.atan2(q[0].V.x, q[0].V.z))) / (q.at(-1).t - q[0].t), sp = q.reduce((a, b) => a + b.sp, 0) / q.length, R = sp / w, need = Math.atan(sp * w / G) * deg; const side = q.map((k) => { const d = k.chest.clone().add(k.hip).multiplyScalar(0.5).sub(k.P); const rt = new Vector3().crossVectors(k.F, k.U); return Math.abs(Math.atan2(d.dot(rt), d.dot(k.U))) * deg; }), lean = side.reduce((a, b) => a + b, 0) / side.length;
    want(`full carve at ${v} m/s pulls`, sp * w / G, 0.55, 1.35, ' g'); want('  a quarter turn takes', (() => { const r = ride(3, (s, i) => { i.sx = 1; }, { v0: v }), a0 = Math.atan2(r.log[0].V.x, r.log[0].V.z); return r.log.find((k) => Math.abs(wrap(Math.atan2(k.V.x, k.V.z) - a0)) > 1.57).t; })(), 0.4, v < 5 ? 0.75 : v < 7 ? 0.95 : 1.3, ' s'); want('  the body leans what that needs, give or take', lean - need, -9, 7, ' deg'); if (v === 3.5) r5 = R; if (v === 9) want('  the faster you go the wider you turn', R / r5, 3, 12, 'x');
  }
  const r = ride(1.2, (s, i, t) => { i.sx = t > 0.1 ? 1 : 0; }, { v0: 6 }), h = r.log.map((q) => Math.atan2(q.V.x, q.V.z)), w = h.map((x, i) => i ? Math.abs(wrap(x - h[i - 1])) / STEP : 0), f = w.at(-1), at = (k) => r.log[w.findIndex((x) => x > f * k)].t - 0.1; want('turn is half built after', at(0.5), 0.04, 0.12, ' s'); want('overshoot', Math.max(...w) / f, 1, 1.12, 'x'); const jerk = w.slice(2).map((x, i) => Math.abs(x - w[i + 1]) / STEP); want('nothing snaps: fastest change of turn', Math.max(...jerk), 2, 24, ' rad/s2');
  const z = ride(6, (s, i, t) => { i.sx = Math.sin(t * 3.4); }, { v0: 5 }); want('linked carves hold speed: change over 6 s', z.log.at(-1).sp - 5, -0.5, 0.8, ' m/s');
  const b = ride(3, (s, i) => { i.sy = i.ry = -1; }, { v0: 7 }), i1 = b.log.findIndex((q) => q.sp < 0.4); want('stopping from 7 m/s takes', i1 * STEP, 0.9, 1.8, ' s');
}
console.log('\n-- transitions'); {
  const R = 2.6, half = 2, lip = 0.42, prof = (z) => { const a = Math.max(0, Math.abs(z) - half); return a >= R * Math.sin(Math.acos(lip)) ? R * (1 - lip) + (a - R * Math.sin(Math.acos(lip))) * Math.sin(Math.acos(lip)) / lip : R - Math.sqrt(R * R - a * a); }, pipe = ground(prof, -8, 8, 0.04);
  const E = (q) => 0.5 * q.sp * q.sp + G * q.P.y; const c = ride(12, () => {}, { v0: 4.6, col: pipe, warm: 0 }); let up = 0, low = E(c.log[5]); for (const q of c.log.slice(5)) { up = Math.max(up, E(q) - low); low = Math.min(low, E(q)); } want('standing still gains no energy', up, 0, 0.35, ' J/kg'); want('and keeps most of it over 12 s', E(c.log.at(-1)) / E(c.log[5]), 0.25, 0.92, 'x');
  const peak = (r) => { const m = []; const l = r.log; for (let i = 2; i < l.length - 2; i++) if (l[i].P.y > 0.25 && l[i].P.y >= l[i - 1].P.y && l[i].P.y > l[i + 1].P.y) m.push(l[i].P.y); return m; };
  const p = ride(9, (s, i) => { i.sy = 1; }, { v0: 4.2, col: pipe, warm: 0 }), pk = peak(p), wk = []; want('pumping climbs higher, per swing (0.33 m of leg against 2.5 g is the most there is)', (Math.max(...pk) - pk[0]) / Math.max(1, pk.indexOf(Math.max(...pk))), 0.04, 0.83, ' m');
  for (const q of p.log.slice(0, 400)) if (q.mode === 'ground') wk.push([q.hip.clone().sub(q.P).dot(q.U), q.U.y]); const fl = wk.filter((k) => k[1] > 0.995).map((k) => k[0]), cu = wk.filter((k) => k[1] < 0.85).map((k) => k[0]); want('legs push: taller in the curve than on the flat', Math.max(...cu) - Math.min(...fl), 0.12, 0.45, ' m');
  const cr = ride(9, (s, i) => { i.hold = true; i.sy = 1; }, { v0: 4.2, col: pipe, warm: 0 }), pc = peak(cr); want('staying crouched does not pump', Math.max(...pc) - pc[0], -1, 0.06, ' m');
}
console.log('\n-- kerbs and drops'); {
  const curb = ground((z) => z < -4 ? 0.12 : z < -3.98 ? 0.12 * (-3.98 - z) / 0.02 : 0, -20, 6, 0.02), r = ride(1.6, () => {}, { v0: 5, col: curb, warm: 0 }); const am = r.log.filter((q) => q.mode === 'air').length * STEP, hi = max(r.log, (q) => q.P.y);
  want('a 12 cm kerb is rolled up, not flown over: time in the air', r.bailed ? 9 : am, 0, 0.1, ' s'); want('  board never rises above the kerb by more than', hi - 0.12, -0.01, 0.06, ' m'); want('  it costs some speed', r.log.at(-1).sp / 5, 0.6, 0.93, 'x'); const vy = r.log.map((q, i) => i ? (q.head.y - r.log[i - 1].head.y) / STEP : 0); want('  the head stays level: fastest rise', Math.max(...vy), 0.1, 1.5, ' m/s');
  const drop = ground((z) => z < -4 ? 0 : 1.4, -40, 6, 0.02), d = ride(2.5, () => {}, { v0: 6.5, col: drop, at: new Vector3(0, 1.4, 0), warm: 0 }), l = d.land; const small = ride(2, (s, i, t, e, g) => { if (!g.did) { g.did = 1; i.events.push(...pop('ollie', 0.5)); } }, { v0: 5, warm: 0 }); const sink = (r) => { const t = r.ev.find((e) => e.type === 'land').tt, q = seg(r, t, t + 0.4); return q[0].hip.y - min(q, (x) => x.hip.y); }; want('falling off a 1.4 m drop takes', l.air, 0.5, 0.58, ' s'); want('  a big drop sinks deeper than an ollie', sink(d) / sink(small), 1.3, 3, 'x');
}
console.log('\n-- spinning'); {
  const w = (r) => r.log.map((q, i) => i && q.mode === 'air' && r.log[i - 1].mode === 'air' ? (q.yaw - r.log[i - 1].yaw) / STEP : 0); const r = ride(1.5, (s, i, t, e, l) => { i.sx = t < 0.5 ? 1 : 0; if (!l.did) { l.did = 1; i.events.push(...pop('ollie', 1)); } }, { v0: 6, warm: 0 }); want('full stick spins', Math.abs(r.land.spin * 180), 180, 180, ' deg');
  const W = w(r); const ac = W.map((x, i) => i > 3 && r.log[i].mode === 'air' && r.log[i - 2].mode === 'air' ? Math.abs(x - W[i - 1]) / STEP : 0); want('spin builds and stops like a body, not a switch', Math.max(...ac), 5, 90, ' rad/s2');
  const p = ride(1.8, (s, i, t, e, l) => { i.sx = 1; i.hold = t < 0.45; if (t >= 0.45 && !l.did) { l.did = 1; i.events.push(...pop('ollie', 1)); } if (s.mode === 'air' && s.land.t < 0.12) i.sx = 0; }, { v0: 6 }); want('winding up first spins further', Math.max(...p.log.map((q) => Math.abs(q.yaw))) * deg, 300, 390, ' deg');
}
console.log('\n-- slams'); {
  const { Ragdoll } = await import('../src/pose.js'); const go = (v) => { const s = new Skater(flat, new RailSet([])), po = new Pose(); s.reset(new Vector3(), 0); s.V.copy(s.F).multiplyScalar(v); const inp = { sx: 0, sy: 0, ry: 0, hold: false, hx: 0, hy: 0, manual: 0, events: [] }; for (let i = 0; i < 60; i++) { s.step(inp); po.update(s, STEP, s.outP, s.outQ); } const p0 = s.P.clone(), rag = new Ragdoll(flat); rag.start(po, s.V, { why: '', v }); let vm = 0, stretch = 0, t = 0; const q = rag.p.slice(); for (let i = 0; i < 4 / STEP; i++) { q.set(rag.p); rag.step(STEP); for (let j = 0; j < rag.p.length; j += 3) { vm = Math.max(vm, Math.hypot(rag.p[j] - q[j], rag.p[j + 1] - q[j + 1], rag.p[j + 2] - q[j + 2]) / STEP); } stretch = Math.max(stretch, Math.abs(Math.hypot(rag.p[0] - rag.p[3], rag.p[1] - rag.p[4], rag.p[2] - rag.p[5]) / rag.L[0] - 1)); if (rag.rest === 0) t = i * STEP; } return { d: Math.hypot(rag.p[0] - p0.x, rag.p[2] - p0.z), vm, stretch, t }; };
  const a = go(4), b = go(8); want('a slam at 4 m/s slides', a.d, 1, 3.4, ' m'); want('a slam at 8 m/s slides', b.d, 3.6, 9, ' m'); want('  no limb is flung faster than the fall allows', b.vm, 7, 17, ' m/s'); want('  the spine does not stretch', b.stretch, 0, 0.12); want('  and it comes to rest after', b.t, 0.7, 3.4, ' s');
}
console.log('\n-- camera'); {
  const r = ride(6, (s, i, t, e, l) => { i.sy = 1; i.sx = Math.sin(t * 1.7) * 0.8; if (t > 2 && !l.did) { l.did = 1; i.events.push(...pop('kickflip', 0.9)); } }, { v0: 6 }); const v = r.log.map((q, i) => i ? q.cam.clone().sub(r.log[i - 1].cam).divideScalar(STEP) : new Vector3()), a = v.map((x, i) => i > 2 ? x.distanceTo(v[i - 1]) / STEP : 0); a.sort((x, y) => x - y); want('camera is never jolted', a.at(-3), 0, 60, ' m/s2'); want('camera height over the ground', r.log.reduce((m, q) => m + q.cam.y, 0) / r.log.length, 0.9, 1.7, ' m'); want('camera distance', r.log.reduce((m, q) => m + q.cam.distanceTo(q.P), 0) / r.log.length, 2.8, 4.4, ' m');
}
console.log(`\n${n - bad.length} of ${n} pass`);
