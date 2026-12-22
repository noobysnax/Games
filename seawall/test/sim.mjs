// Headless rides: bots check that every part of the map is rideable and that nothing can break the physics.
import { Vector3 } from 'three';
import { buildMap, GAPS } from '../src/map.js';
import { Collider, RailSet, newHit } from '../src/collide.js';
import { Skater, STEP, ASSIST } from '../src/skater.js';
const B = buildMap(), col = new Collider(B.V, B.N, B.S), rails = new RailSet(B.rails), hit = newHit();
const V = (x, y, z) => new Vector3(x, y, z), results = []; const verbose = process.argv.includes('-v');
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
const check = (n, ok, info = '') => { results.push(ok); if (!ok) process.exitCode = 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${n} ${info}`); };
function ride(name, p, yaw, fn, secs, { assist = 'easy', v0 = 0 } = {}) {
  if (only && !name.includes(only)) return null;
  const s = new Skater(col, rails); s.assist = ASSIST[assist]; s.reset(p, yaw); s.V.copy(s.F).multiplyScalar(v0);
  const inp = { sx: 0, sy: 0, hold: false, hx: 0, hy: 0, manual: 0, events: [] }, log = [], st = {}; let maxY = -99, maxV = 0;
  for (let i = 0; i < secs / STEP; i++) {
    const t = i * STEP; fn(s, inp, t, st); s.step(inp); maxY = Math.max(maxY, s.P.y); maxV = Math.max(maxV, s.speed);
    for (const e of s.ev) { log.push({ ...e, tt: t, p: s.P.clone() }); if (verbose && !['push', 'bump'].includes(e.type)) console.log('   ', t.toFixed(2), e.type, e.name || e.why || e.d?.name || '', s.P.toArray().map((x) => x.toFixed(2)).join(','), 'v', s.speed.toFixed(1), e.type === 'land' ? `air ${e.air.toFixed(2)} vn ${e.vn.toFixed(1)} spin ${e.spin} above ${e.above.toFixed(2)}` : ''); }
    s.ev.length = 0; if (s.mode === 'bail') break;
  }
  return { s, log, maxY, maxV, has: (t, f = () => true) => log.some((e) => e.type === t && f(e)), bailed: s.mode === 'bail', n: (t) => log.filter((e) => e.type === t).length };
}
const pop = (id = 'ollie', power = 0.9) => [{ type: 'pop', power }, { type: 'trick', id }];
const once = (st, k, c, f) => { if (c && !st[k]) { st[k] = 1; f(); } };
let r;
if ((r = ride('flat', V(-10, 2.4, -38), Math.PI, (s, i) => { i.sy = 1; }, 4))) check('pushing reaches cruising speed', r.maxV > 6 && r.maxV < 10 && !r.bailed, r.maxV.toFixed(1));
if ((r = ride('ollie', V(-10, 2.4, -38), Math.PI, (s, i, t, st) => { i.sy = 1; once(st, 'a', t > 1.5, () => i.events.push(...pop('kickflip'))); }, 3))) { const l = r.log.find((e) => e.type === 'land'); check('kickflip lands', r.has('catch') && l?.clean, `air ${l?.air.toFixed(2)}s height ${l?.above.toFixed(2)}m`); }
if ((r = ride('spin', V(-10, 2.4, -38), Math.PI, (s, i, t, st) => { i.sy = t < 1.5 ? 1 : 0; once(st, 'a', t > 1.6, () => { i.sx = 1; i.events.push(...pop('ollie', 1)); }); if (s.airT > 0.4) i.sx = 0; }, 3.2))) check('ollie 180', r.has('land', (e) => e.spin === 1 && !e.fs), JSON.stringify(r.log.filter((e) => e.type === 'land').map((e) => [e.spin, e.fs])));
if ((r = ride('c14', V(3, 5, -74), Math.PI, (s, i, t, st) => { i.sy = 1; once(st, 'a', s.P.z > -43.2, () => i.events.push(...pop('tre', 1))); }, 8))) check('Courthouse 14 cleared with a 360 flip', r.has('land', (e) => e.at.z > -37.3 && e.from.z < -42) && !r.bailed, `v ${r.maxV.toFixed(1)}`);
if ((r = ride('rail14', V(0.25, 5, -74), Math.PI, (s, i, t, st) => { i.sy = 1; once(st, 'a', s.P.z > -45.6, () => i.events.push(...pop('ollie', 1))); }, 7))) check('Courthouse handrail grinds', r.has('grindStart', (e) => e.rail.name === 'Courthouse 14') && r.has('grindEnd', (e) => e.dist > 4) && !r.bailed, r.log.filter((e) => e.type === 'grindEnd').map((e) => e.dist.toFixed(1)).join());
if ((r = ride('hubba', V(-5.7, 5, -74), Math.PI, (s, i, t, st) => { i.sy = 1; once(st, 'a', s.P.z > -45, () => i.events.push(...pop('ollie', 1))); }, 7))) check('hubba grinds', r.has('grindStart', (e) => /hubba/.test(e.rail.name)) && !r.bailed);
if ((r = ride('ledge', V(-4.2, 2.4, -36), Math.PI, (s, i, t, st) => { i.sy = 1; once(st, 'a', s.P.z > -26.8, () => i.events.push(...pop('ollie', 0.7))); once(st, 'b', s.gr && s.gr.t > 0.4, () => i.events.push(...pop('kickflip'))); }, 5))) check('ledge grind, kickflip out', r.has('grindStart', (e) => e.rail.name === 'Harbor ledge') && r.has('catch') && !r.bailed);
if ((r = ride('kink', V(25.8, 5, -60), Math.PI, (s, i, t, st) => { i.sy = 1; once(st, 'a', s.P.z > -45, () => i.events.push(...pop('ollie', 1))); }, 7))) check('kinked rail end to end', r.has('grindEnd', (e) => e.dist > 8) && !r.bailed, r.log.filter((e) => e.type === 'grindEnd').map((e) => e.dist.toFixed(1)).join());
if ((r = ride('vert', V(54.4, 3.7, 36), -Math.PI / 2, (s, i) => { i.sy = 1; }, 24))) { const a = r.log.filter((e) => e.type === 'land' && e.vert); check('vert ramp: drop in, pump to big airs, never bail', r.has('dropin') && a.length >= 4 && Math.max(...a.map((e) => e.above)) > 1.6 && !r.bailed, `airs ${a.length} best ${Math.max(0, ...a.map((e) => e.above)).toFixed(2)}m`); }
if ((r = ride('vertspin', V(54.4, 3.7, 36), -Math.PI / 2, (s, i) => { i.sy = 1; i.sx = s.mode === 'air' && s.vert && s.airTotal > 0.9 && s.land.t > 0.35 ? 1 : 0; }, 24))) check('vert spins land', r.has('land', (e) => e.vert && e.spin >= 1) && !r.bailed, r.log.filter((e) => e.type === 'land').map((e) => e.spin * 180).join());
if ((r = ride('mini', V(35, 0, 33), -Math.PI / 2, (s, i) => { i.sy = 1; }, 15))) check('mini ramp keeps you going', r.n('land') >= 3 && !r.bailed && Math.abs(r.s.P.z - 33) < 4, `lands ${r.n('land')} at ${r.s.P.toArray().map((x) => x.toFixed(1))}`);
if ((r = ride('pool', V(-28, 0, 20), Math.PI, (s, i) => { i.sy = 0.5; }, 14))) check('pool: roll in and carve', r.log.length > 0 && !r.bailed, `vmax ${r.maxV.toFixed(1)} end ${r.s.P.toArray().map((x) => x.toFixed(1))}`);
if ((r = ride('mega', V(61, 15, -88), Math.PI, (s, i) => { i.sy = 1; }, 12))) { const l = r.log.find((e) => e.type === 'land' && e.air > 0.8); check('mega ramp gap cleared', !r.bailed && l && l.at.z > B.megaLand, `vmax ${r.maxV.toFixed(1)} land z ${l?.at.z.toFixed(1)} (deck starts ${B.megaLand.toFixed(1)})`); check('mega quarter launches above the lip', r.maxY > 7.2 || r.log.some((e) => e.vert && e.above > 1), r.log.filter((e) => e.type === 'land').map((e) => e.above.toFixed(1)).join()); }
if ((r = ride('hill', V(-59.5, 13.3, -156), Math.PI, (s, i) => { i.sy = 1; i.sx = Math.max(-1, Math.min(1, (s.P.x + 59.5) * 0.4 + s.F.x * 2)); }, 22))) check('hill bomb', r.maxV > 10 && !r.bailed && r.s.P.z > 0, `vmax ${(r.maxV * 3.6).toFixed(0)} km/h end z ${r.s.P.z.toFixed(0)}`);
if ((r = ride('line', V(-3, 2.4, -3), Math.PI, (s, i) => { i.sy = 1; i.sx = Math.max(-1, Math.min(1, (s.P.x + 4.5) * 0.5 * Math.sign(s.V.z || 1) + 0)); }, 12))) check('plaza bank into the funbox flows', !r.bailed && r.maxV > 6, `vmax ${r.maxV.toFixed(1)}`);
if ((r = ride('manual', V(-16, 2.4, -36), Math.PI, (s, i, t, st) => { i.sy = 1; once(st, 'a', s.P.z > -28.2, () => { i.events.push(...pop('ollie', 0.5)); i.manual = 1; }); }, 4))) check('manual pad', r.has('manual') && !r.bailed);
// curb hop
if ((r = ride('curb', V(-58, 0, 30), -Math.PI / 2, (s, i) => { i.sy = 1; }, 4))) check('curbs are hopped for you', r.has('hop') && !r.bailed && r.s.P.x > -50, r.s.P.x.toFixed(1));
// fuzz: random thumbs everywhere, nothing may tunnel, stick or explode
if (!only || only === 'fuzz') {
  let seed = +(process.env.SEED || 7); const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647; let under = 0, nan = 0, bails = 0, why = {}, time = 0, oob = 0; const ids = ['ollie', 'kickflip', 'tre', 'shove', 'heelflip', 'laser']; const where = [];
  for (const assist of ['easy', 'normal', 'hard']) for (let k = 0; k < 40; k++) {
    const sp = B.spots[k % B.spots.length], s = new Skater(col, rails); s.assist = ASSIST[assist]; s.reset(sp.p, sp.yaw); const inp = { sx: 0, sy: 1, hold: false, hx: 0, hy: 0, manual: 0, events: [] };
    for (let i = 0; i < 40 / STEP; i++) {
      time += STEP; if (rnd() < 0.012) { inp.sx = rnd() < 0.5 ? 0 : rnd() * 2 - 1; inp.sy = rnd() < 0.8 ? 1 : rnd() * 2 - 1; } if (rnd() < 0.007) inp.events.push(...pop(ids[rnd() * 6 | 0], rnd())); if (rnd() < 0.01) { inp.hold = !inp.hold; inp.hx = rnd() * 2 - 1; inp.hy = rnd() * 2 - 1; } if (rnd() < 0.004) inp.manual = [0, 1, -1][rnd() * 3 | 0];
      s.step(inp); if (!Number.isFinite(s.P.x + s.F.x + s.U.x + s.outQ.x)) { nan++; break; }
      if (s.ev.some((e) => e.type === 'oob')) { oob++; where.push(s.P.toArray().map((x) => x.toFixed(1)).join()); s.reset(sp.p, sp.yaw); }
      if (s.ev.some((e) => e.type === 'splash')) s.reset(sp.p, sp.yaw);
      if (s.mode === 'bail') { bails++; why[s.bailInfo.why] = (why[s.bailInfo.why] || 0) + 1; s.reset(s.safe.p.clone(), s.safe.yaw); }
      s.ev.length = 0;
      if (i % 60 === 0 && !col.ray(s.P.x, s.P.y + 0.4, s.P.z, 0, -1, 0, 40, hit) && s.P.z < 75.5) { under++; where.push('U' + s.P.toArray().map((x) => x.toFixed(1)).join()); s.reset(sp.p, sp.yaw); }
    }
  }
  check('fuzz: no NaN, no falling through the world', !nan && !under && !oob, `${(time / 60).toFixed(0)} min ridden, bails ${bails} ${JSON.stringify(why)} oob ${oob} under ${under} ${where.slice(0, 6).join(' | ')}`);
}
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
