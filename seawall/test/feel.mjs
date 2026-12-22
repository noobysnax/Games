// Measures how the game responds on an empty floor, the way a thumb would drive it, and guards the numbers that make it feel right.
import { Vector3, Quaternion, PerspectiveCamera } from 'three';
import { Collider, RailSet } from '../src/collide.js';
import { Skater, STEP, ASSIST } from '../src/skater.js';
import { Cam } from '../src/camera.js';
import { Flick } from '../src/flick.js';
import { Input } from '../src/input.js';
const Z = 400, N = Array(6).fill([0, 1, 0]).flat(), col = new Collider([-Z, 0, -Z, -Z, 0, Z, Z, 0, Z, -Z, 0, -Z, Z, 0, Z, Z, 0, -Z], N, [0, 0]);
const FR = 1 / 60, deg = 180 / Math.PI, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), out = {}; void Quaternion;
// stick deflection in pixels goes through the same curve as a real thumb
const curve = (px) => Input.curve ? Input.curve(px) : (() => { const x = Math.min(1, Math.abs(px) / 54); return Math.sign(px) * Math.pow(Math.max(0, x - 0.13) / 0.87, 1.25); })();
function run(secs, fn, v0 = 0) {
  const s = new Skater(col, new RailSet([])); s.assist = ASSIST.easy; s.reset(new Vector3(), 0); s.V.copy(s.F).multiplyScalar(v0); const c = new PerspectiveCamera(), cam = new Cam(c, col); cam.snap(s); const inp = { sx: 0, sy: 0, ry: 0, hold: false, hx: 0, hy: 0, manual: 0, events: [] }, ev = []; let t = 0;
  for (let i = 0; i < secs / FR; i++) { fn(s, inp, t, cam, ev); for (let k = 0; k < 2; k++) { s.step(inp); for (const e of s.ev) ev.push({ ...e, tt: t }); s.ev.length = 0; } cam.follow(s, s.outP, FR, false); t += FR; }
  return { s, cam, ev };
}
const pop = (id, power = 0.78) => [{ type: 'pop', power }, { type: 'trick', id }], head = (v) => Math.atan2(v.x, v.z);
{ const at = {}; run(6, (s, i, t) => { i.sy = 1; for (const v of [1, 3, 5, 7]) if (s.speed > v && !at[v]) at[v] = t; }); out.pushTo1 = at[1]; out.pushTo3 = at[3]; out.pushTo5 = at[5]; out.pushTo7 = at[7]; }
for (const px of [12, 20, 30, 54]) { let h0 = null, a = 0, lag = 0, t90 = 0, off = 0; run(3, (s, i, t, cam) => { i.sy = 0; i.sx = curve(px); const h = head(s.V); if (h0 !== null) a += Math.abs(wrap(h - h0)); h0 = h; const l = Math.abs(wrap(head(cam.dir) - h)); lag = Math.max(lag, l); if (a > Math.PI / 2 && !t90) { t90 = t; off = l; } }, 6); out[`turn${px}px`] = `${(a * deg / 3).toFixed(0)} deg/s, 90 in ${t90.toFixed(2)}s, camera trails ${(lag * deg).toFixed(0)} deg`; if (px === 54) out.lag = lag * deg; if (px === 20) out.t20 = a * deg / 3; }
{ let t0 = 0; run(4, (s, i, t) => { i.sy = i.ry = -1; if (!t0 && s.speed < 0.3) t0 = t; }, 7); out.brake7 = t0; }
for (const [n, id] of [['ollie', 'ollie'], ['kickflip', 'kickflip']]) { const r = run(2, (s, i, t, c, ev) => { if (t === 0) i.events.push(...pop(id)); }, 6); const l = r.ev.find((e) => e.type === 'land'); out[n] = `air ${l.air.toFixed(2)}s, height ${l.above.toFixed(2)}m, speed after ${r.s.speed.toFixed(1)}`; out.air = l.air; out.above = l.above; }
for (const px of [20, 30, 38, 54]) { const r = run(1.6, (s, i, t) => { i.sx = t < 1.0 ? curve(px) : 0; if (Math.abs(t - 0.2) < 0.008) i.events.push(...pop('ollie')); }, 6); const l = r.ev.find((e) => e.type === 'land'); out[`popWhileSteer${px}px`] = l ? l.spin * 180 + ' spin, slip ' + l.slip.toFixed(2) : 'no landing'; out['sp' + px] = l?.spin; }
{ let y = 0, yc = 0; run(1.2, (s, i, t, cam) => { if (t === 0) i.events.push(...pop('ollie')); y = Math.max(y, s.outP.y); yc = Math.max(yc, cam.f.y - 0.92); }, 6); out.camRise = `skater ${y.toFixed(2)} m, camera ${yc.toFixed(2)} m`; }
{ let n = 0, t2 = 0; run(3, (s, i, t, c, ev) => { if (t === 0 || s.mode === 'ground' && n === 1 && s.landT >= 0) { if (n < 2) { i.events.push(...pop('ollie')); n++; if (n === 2) t2 = t; } } }, 6); void t2; }
{ let first = 0; run(4, (s, i, t, c, ev) => { i.sy = 1; if (t === 0) i.events.push(...pop('ollie')); const l = ev.find((e) => e.type === 'land'), p = ev.find((e) => e.type === 'push' && l && e.tt > l.tt); if (p && !first) first = p.tt - l.tt; }, 5); out.pushAfterLand = first; }
for (const [n, dur] of [['quick', 0.07], ['easy', 0.16], ['slow', 0.3]]) { let tp = null, tk = null, pw = 0; const f = new Flick((e) => { if (e.type === 'pop') { tp = now; pw = e.power; } else tk = now; }); let now = 0; f.down(0, 0, 0, false); for (now = FR; now <= dur + 0.001; now += FR) f.move(0, 1.7 * Math.min(1, now / dur), now, false); f.up(now, false); out['flick_' + n] = `pop ${(tp * 1000).toFixed(0)} ms, trick ${(tk * 1000).toFixed(0)} ms, power ${pw.toFixed(2)}`; }
for (const [k, v] of Object.entries(out)) if (!/^(lag|t20|air|above|sp\d+)$/.test(k)) console.log(k.padEnd(20), typeof v === 'number' ? v.toFixed(2) + ' s' : v);
// guards: what a thumb should be able to expect
const bad = [], want = (n, ok) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}`); if (!ok) { bad.push(n); process.exitCode = 1; } };
want('two pushes reach 5 m/s inside 1.4 s', out.pushTo5 < 1.4); want('a 20 px slide turns you', out.t20 > 40); want('camera stays within 15 degrees in a hard carve', out.lag < 15);
want('carving into an ollie does not spin you', !out.sp20 && !out.sp30 && !out.sp38); want('full over spins 180', out.sp54 === 1); want('pushing resumes quickly after landing', out.pushAfterLand < 0.45); want('ollie clears knee height', out.above > 0.6);
{ // what is drawn never jumps, even when landings, bumps and pops come back to back
  const s = new Skater(col, new RailSet([])); s.assist = ASSIST.easy; s.reset(new Vector3(), 0); const inp = { sx: 0, sy: 1, ry: 0, hold: false, hx: 0, hy: 0, manual: 0, events: [] }; let worst = 0, turn = 0; const p = new Vector3(), q = new Quaternion();
  for (let i = 0; i < 120 * 60; i++) { if (i % 37 === 0) inp.events.push(...pop(i % 3 ? 'ollie' : 'shove', 0.4)); if (i % 50 === 0) inp.sx = Math.sin(i); p.copy(s.outP); q.copy(s.outQ); s.step(inp); if (s.mode === 'bail') s.reset(new Vector3(), 0); else { worst = Math.max(worst, p.distanceTo(s.outP) - s.speed * STEP); turn = Math.max(turn, q.angleTo(s.outQ)); } s.ev.length = 0; }
  want(`drawn motion is continuous (worst ${(worst * 100).toFixed(1)} cm, ${(turn * deg).toFixed(1)} deg per step)`, worst < 0.06 && turn < 0.35);
}
console.log(bad.length ? `${bad.length} failed` : 'feel checks pass');
