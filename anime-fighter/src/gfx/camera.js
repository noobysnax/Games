// Camera director: follows the fight, and cuts to authored shots for intros, supers, KOs and victories.
import { mat, perspective, lookAt, mmul, clamp, mix, mix3, smooth, sub, norm, cross } from './math.js';

export class Camera {
  constructor() { this.eye = [0, 1.5, 9]; this.at = [0, 1.2, 0]; this.fov = 30; this.roll = 0; this.asp = 16 / 9; this.shake = 0; this.punch = 0; this.mode = ''; this.P = mat(); this.Vw = mat(); this.VP = mat(); this.reduce = false; this.shift = [0, 0]; this.t = 0; this.fx = 0; this.fd = 6; this.sw = 1; }
  // frame a point so that `w` metres fit across the narrower dimension
  shot(c, yaw, pitch, h, fov, roll = 0) { const t = Math.tan(fov * Math.PI / 360); const d = Math.max(h / (2 * t), h * 0.62 / (2 * t * this.asp)); return { at: c, eye: [c[0] + Math.sin(yaw) * Math.cos(pitch) * d, Math.max(0.15, c[1] + Math.sin(pitch) * d), c[2] + Math.cos(yaw) * Math.cos(pitch) * d], fov, roll }; }
  fight(m, dt) {
    const [a, b] = m.p; const x0 = a.x / 100 - 8, x1 = b.x / 100 - 8; const sep = Math.abs(x1 - x0), apex = f => f.y + (f.y > 0 && f.vy > 0 ? f.vy * f.vy / 1.7 : 0), top = Math.max(apex(a), apex(b)) / 100, T = this.touch; const fov = 30, t = Math.tan(fov * Math.PI / 360);
    const half = Math.max(this.asp < 1 ? 1.75 : 2.5, this.asp >= 1 && T ? sep * (this.asp < 1.95 ? 0.72 : 0.66) + 1.7 : sep / 2 + (this.asp < 1 ? 0.95 : 1.4)); const d = Math.max(half / (t * this.asp), this.asp < 1 ? 5.3 + top * 0.8 : 5.3, this.asp < 1 ? 0 : (top + (this.tall || 1.6) + 0.35) / (1.4 * t));
    const k = 1 - Math.exp(-dt * 7); const mid = clamp((x0 + x1) / 2, -7.6 + Math.min(half, 5) - (T ? 0.8 : 0), 7.6 - Math.min(half, 5) + (T ? 1.5 : 0)); this.fx += (mid - this.fx) * k; this.fd += (d - this.fd) * (1 - Math.exp(-dt * (d > this.fd ? 12 : 3)));
    const vis = this.fd * t; const ay = this.asp < 1 ? Math.max(1.0, vis * 0.72) + top * 0.35 : Math.max(1.0, vis * 0.74); return { at: [this.fx, ay, 0], eye: [this.fx * 0.94, ay + 0.12, this.fd], fov, roll: 0 };
  }
  update(m, actors, dt, opt = {}) {
    this.t += dt; this.tall = Math.max(...actors.map(a => a.rig.rest[4][1])); const f = this.fight(m, dt); let s = f, mode = 'fight', cut = false; const A = i => { const c = actors[i]?.pos || [0, 0, 0]; return c; }; const ht = i => (actors[i]?.rig.rest[4][1] || 1.55); const T = m.phaseTimer; const E = opt.cinema !== false;
    if (opt.shot) { s = opt.shot; mode = opt.shotId || 'shot'; }
    else if (m.phase === 'intro' && m.round === 1 && E && T > 34) { const i = T > 67 ? 0 : 1; const u = i ? (67 - T) / 33 : (100 - T) / 33; const p = A(i), d = m.p[i].facing; s = this.shot([p[0] + d * 0.12, mix(0.8, ht(i) - 0.12, smooth(u)), 0], d * mix(1.0, 0.45, u), 0.04, mix(1.9, 1.35, smooth(u)), 26, d * 0.06); mode = 'intro' + i; cut = true; }
    else if (m.superFreeze > 0 && E) { const i = m.superBy, p = A(i), d = m.p[i].facing, u = 1 - m.superFreeze / 46; const g = 1 - Math.pow(1 - u, 3); s = this.shot([p[0] + d * 0.1, p[1] + ht(i) - 0.22, 0], d * mix(1.15, 0.35, g), mix(-0.2, 0.02, g), mix(1.9, 1.2, g), 30, this.reduce ? 0 : d * mix(0.24, 0.05, g)); mode = 'super' + i; cut = true; }
    else if (E && m.phase !== 'fight' && m.phase !== 'intro' && m.roundWinner >= 0) {
      const w = m.roundWinner, v = m.p[w], el = m.phaseTotal - T;
      if (v.state === 'victory' || m.phase === 'matchEnd') { const p = A(w), d = v.facing; const u = Math.min(1, v.anim / 80); s = this.shot([p[0] + (opt.offset || 0), mix(1.0, ht(w) - 0.42, smooth(u)), 0], d * mix(0.9, 0.3, smooth(u)) + Math.sin(this.t * 0.4) * 0.05, 0.03, mix(2.6, 2.0, smooth(u)), 28, d * 0.03); mode = 'win'; cut = this.mode !== 'win'; }
      else if (m.roundResult === 'ko') { const l = 1 - w, p = A(l), q = A(w); const u = clamp(el / 60); const mx = (p[0] * 0.65 + q[0] * 0.35); s = this.shot([mx, Math.max(0.8, p[1] + 0.8), 0], m.p[w].facing * mix(-0.55, 0.15, smooth(u)), 0.06, mix(2.9, 3.4, u), 32, this.reduce ? 0 : 0.08 * m.p[w].facing * (1 - u)); mode = 'ko'; cut = true; }
    } else if (E && !this.reduce) { // active supers: lower, tilted, drifting
      const i = m.p.findIndex(q => q.state === 'attack' && q.move?.super); if (i >= 0) { const q = m.p[i]; if (q.mf < q.move.startup + q.move.active + 4) { s = { at: [f.at[0], f.at[1] + 0.1, 0], eye: [f.eye[0] - q.facing * 1.3, 0.75, f.eye[2] * 0.98], fov: 33, roll: q.facing * 0.045 }; mode = 'act'; cut = this.mode.startsWith('super'); } }
    }
    const jump = cut && mode !== this.mode; const back = !cut && /^(intro|super|ko|win)/.test(this.mode) && mode === 'fight' && m.phase !== 'fight'; if (mode !== this.mode) { this.blend = 0; this.mode = mode; } this.blend = Math.min(1, (this.blend ?? 1) + dt * 2.2);
    const k = jump || opt.snap || back ? 1 : cut ? 1 - Math.exp(-dt * 16) : 1 - Math.exp(-dt * mix(5, 22, this.blend));
    this.eye = mix3(this.eye, s.eye, k); this.at = mix3(this.at, s.at, k); this.fov = mix(this.fov, s.fov, k); this.roll = mix(this.roll, s.roll || 0, k);
    this.shake = Math.max(0, Math.max(this.shake * Math.exp(-dt * 7), m.hitstop > 0 || m.shake > 0 ? Math.min(12, m.shake || 0) : 0)); this.punch *= Math.exp(-dt * 11);
    return this;
  }
  finish(sway = 0) {
    const q = this.reduce ? 0.25 : 1, a = this.shake * 0.0075 * q, t = this.t * 47; const o = [Math.sin(t * 1.1) * a, Math.sin(t * 1.37 + 1) * a, 0]; const eye = [this.eye[0] + o[0] * 1.5, this.eye[1] + o[1] * 1.5, this.eye[2]], at = [this.at[0] + o[0], this.at[1] + o[1], this.at[2]];
    perspective(this.P, (this.fov - this.punch * 2.4 * q) * Math.PI / 180, this.asp, 0.25, 160); this.P[8] = this.shift[0]; this.P[9] = this.shift[1]; lookAt(this.Vw, eye, at, this.roll + sway + Math.sin(t * 0.9) * a * 0.12); mmul(this.VP, this.P, this.Vw); this.e = eye; const z = norm(sub(eye, at)); this.right = [this.Vw[0], this.Vw[4], this.Vw[8]]; this.up = [this.Vw[1], this.Vw[5], this.Vw[9]]; void cross; void z; return this;
  }
  project(p) { const V = this.VP, w = V[3] * p[0] + V[7] * p[1] + V[11] * p[2] + V[15]; return [(V[0] * p[0] + V[4] * p[1] + V[8] * p[2] + V[12]) / w * 0.5 + 0.5, 0.5 - (V[1] * p[0] + V[5] * p[1] + V[9] * p[2] + V[13]) / w * 0.5, w]; }
}
export function invert(m) { const a = m, o = mat(); const b = []; const s = [a[0] * a[5] - a[1] * a[4], a[0] * a[6] - a[2] * a[4], a[0] * a[7] - a[3] * a[4], a[1] * a[6] - a[2] * a[5], a[1] * a[7] - a[3] * a[5], a[2] * a[7] - a[3] * a[6]], c = [a[8] * a[13] - a[9] * a[12], a[8] * a[14] - a[10] * a[12], a[8] * a[15] - a[11] * a[12], a[9] * a[14] - a[10] * a[13], a[9] * a[15] - a[11] * a[13], a[10] * a[15] - a[11] * a[14]]; const d = 1 / (s[0] * c[5] - s[1] * c[4] + s[2] * c[3] + s[3] * c[2] - s[4] * c[1] + s[5] * c[0]); void b;
  o[0] = (a[5] * c[5] - a[6] * c[4] + a[7] * c[3]) * d; o[1] = (a[2] * c[4] - a[1] * c[5] - a[3] * c[3]) * d; o[2] = (a[13] * s[5] - a[14] * s[4] + a[15] * s[3]) * d; o[3] = (a[10] * s[4] - a[9] * s[5] - a[11] * s[3]) * d; o[4] = (a[6] * c[2] - a[4] * c[5] - a[7] * c[1]) * d; o[5] = (a[0] * c[5] - a[2] * c[2] + a[3] * c[1]) * d; o[6] = (a[14] * s[2] - a[12] * s[5] - a[15] * s[1]) * d; o[7] = (a[8] * s[5] - a[10] * s[2] + a[11] * s[1]) * d; o[8] = (a[4] * c[4] - a[5] * c[2] + a[7] * c[0]) * d; o[9] = (a[1] * c[2] - a[0] * c[4] - a[3] * c[0]) * d; o[10] = (a[12] * s[4] - a[13] * s[2] + a[15] * s[0]) * d; o[11] = (a[9] * s[2] - a[8] * s[4] - a[11] * s[0]) * d; o[12] = (a[5] * c[1] - a[4] * c[3] - a[6] * c[0]) * d; o[13] = (a[0] * c[3] - a[1] * c[1] + a[2] * c[0]) * d; o[14] = (a[13] * s[1] - a[12] * s[3] - a[14] * s[0]) * d; o[15] = (a[8] * s[3] - a[9] * s[1] + a[10] * s[0]) * d; return o; }
