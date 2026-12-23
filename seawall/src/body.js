// The weight on the board. The rider's mass sits on two legs that can only push so hard: it keeps falling when the
// board stops, trails the board when the tail snaps, has to lean into every turn, and earns speed by standing up in a curve.
export const LEG = { max: 0.96, min: 0.4, stand: 0.88, low: 0.62, air: 0.88, tuck: 0.27, pump: 0.38 };
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export class Body {
  constructor() { this.up = [0, 1, 0]; this.w = [0, 0, 0]; this.pu = [0, 1, 0]; this.reset(); }
  // h: hips above the board, v: their speed relative to it. tk: how far the board is pulled up toward the body in the air
  reset() { this.fresh = true; this.h = LEG.stand; this.v = 0; this.tk = 0; this.tv = 0; this.tuck = 0; this.lean = 0; this.lv = 0; this.fore = 0; this.fv = 0; this.wind = 0; this.kick = 0; this.k = 0; this.trans = this.ramp = 0; this.vf0 = 0; this.acc = 0; }
  spring(want, w, z, dt) { let a = w * w * (want - this.h) - 2 * z * w * this.v; if (this.h < 0.6) a += 900 * (0.6 - this.h) - (this.v < 0 ? 34 * this.v : 0); /* knees near full bend push back hard, never a dead stop */ this.v += a * dt; this.h += this.v * dt; if (this.h < LEG.min) { this.h = LEG.min; this.v = Math.max(0, this.v); } if (this.h > LEG.max) { this.h = LEG.max; this.v = Math.min(0, this.v); } }
  pop(v) { const w = v * 0.92; this.v -= w * Math.cos(this.lean); this.lv += w * Math.sin(this.lean) / Math.max(0.5, this.h); } // the board jumps straight up first, however far you are leaning; the legs drive the body after it
  hit(v) { this.v -= v; } // the board stops, the body does not

  ground(s, inp, dt) {
    const sp = s.speed, up = s.U.y, soft = s.landT < 0.55; this.tk = this.tv = 0;
    // curvature of the ground being ridden, positive in a transition
    const kr = sp > 1.2 ? clamp(-s.nAcc / (sp * sp), -0.6, 0.75) : 0; this.k += (kr - this.k) * (1 - Math.exp(-24 * dt));
    this.trans = this.k > 0.1 ? 1.1 : Math.max(0, this.trans - dt); const pumping = s.landT > 0.12 && this.trans > 0 && inp.sy > 0.3 && !inp.hold && !s.manual && s.brakeA < 0.2;
    this.ramp = this.k > 0.1 && s.landT > 0.15 ? 1.1 : Math.max(0, (this.ramp || 0) - dt); let want = LEG.stand; if (pumping) want = this.k > 0.1 && up > 0.5 ? LEG.max - 0.01 : 0.64;
    want -= (LEG.stand - LEG.low) * s.crouch; if (!pumping) want -= clamp((sp - 7) / 9, 0, 1) * 0.1 + clamp(-s.nAcc * 0.0022, 0, 0.07); if (s.pushT >= 0) want -= 0.05 + 0.13 * Math.max(0, Math.sin(Math.PI * clamp((s.pushT - 0.08) / 0.6, 0, 1))); // sink onto the riding leg so the other can reach if (s.manual) want = Math.min(want, 0.8); want -= 0.15 * s.slide + 0.27 * Math.min(1, Math.abs(this.lean) / 0.8); if (s.w0) want -= 0;
    const h0 = this.h; this.spring(want, pumping ? 8.5 : soft ? 8 : 12, soft && !pumping ? 0.56 : 0.9, dt);
    // standing up against the curve is work, and the work becomes speed (angular momentum about the centre of the curve)
    if (pumping && this.k > 0.1) { const dh = this.h - h0, g = LEG.pump * dh * this.k / Math.max(0.35, 1 - this.k * this.h), cap = dh > 0 ? clamp((13.2 - sp) / 3, 0, 1) : 1; s.V.multiplyScalar(1 + 2 * g * cap); }
    // sideways: lean far enough that gravity balances the turn
    const cmd = s.turnWant ?? 0; this.side(Math.atan2(cmd * sp, 9.81 * Math.max(0.35, up)), 12, 0.85, dt);
    const vf = s.V.dot(s.F), al = clamp((vf - this.vf0) / dt, -14, 14); this.vf0 = vf; this.acc += (al - this.acc) * (1 - Math.exp(-14 * dt)); this.surge(soft || Math.abs(s.nAcc) > 6 ? 0 : clamp(this.acc * s.ts / 9.81 * 0.34, -0.3, 0.14) * s.ts, dt);
    const tw = inp.hold && Math.abs(inp.sx) > 0.5 ? Math.sign(inp.sx) : 0; this.wind += (tw - this.wind) * (1 - Math.exp(-(tw ? 5.5 : 9) * dt));
    const kt = !s.manual && Math.abs(s.steer) > 0.55 && sp > 0.2 && sp < 2.4 && up > 0.9 ? s.ts : 0; this.kick += (kt - this.kick) * (1 - Math.exp(-10 * dt));
  }
  // The torso has its own idea of upright. It follows the board's tilt smoothly, so a crack or a kerb turns the ankles, not the head.
  balance(x, y, z, dt) {
    const u = this.up, w = this.w, p = this.pu; if (this.fresh) { this.fresh = false; u[0] = p[0] = x; u[1] = p[1] = y; u[2] = p[2] = z; w[0] = w[1] = w[2] = 0; return; }
    const K = 15, ex = u[1] * z - u[2] * y, ey = u[2] * x - u[0] * z, ez = u[0] * y - u[1] * x, tx = (p[1] * z - p[2] * y) / dt, ty = (p[2] * x - p[0] * z) / dt, tz = (p[0] * y - p[1] * x) / dt, d = 2 * K * dt / (1 + 2 * K * dt);
    w[0] += K * K * ex * dt + (tx - w[0]) * d; w[1] += K * K * ey * dt + (ty - w[1]) * d; w[2] += K * K * ez * dt + (tz - w[2]) * d; p[0] = x; p[1] = y; p[2] = z;
    const a = u[0] + (w[1] * u[2] - w[2] * u[1]) * dt, b = u[1] + (w[2] * u[0] - w[0] * u[2]) * dt, c = u[2] + (w[0] * u[1] - w[1] * u[0]) * dt, l = Math.hypot(a, b, c); u[0] = a / l; u[1] = b / l; u[2] = c / l;
  }
  side(want, w, z, dt) { this.lv += (w * w * (want - this.lean) - 2 * z * w * this.lv) * dt; this.lean += this.lv * dt; }
  surge(want, dt) { this.fv += (81 * (want - this.fore) - 2 * 0.8 * 9 * this.fv) * dt; this.fore += this.fv * dt; }
  // In the air the body flies one clean arc; pulling the knees up lifts the board along it. Returns how far the board moves up.
  air(s, dt) {
    const tl = s.land.hit ? s.land.t : 2, want = s.vert || tl < 0.19 || s.airT < 0.015 ? 0 : this.tuck, w = want ? 15 : 21, t0 = this.tk; this.tv += (w * w * (want - this.tk) - 2 * w * this.tv) * dt; this.tk = Math.max(0, this.tk + this.tv * dt); if (!this.tk) this.tv = Math.max(0, this.tv);
    const d = this.tk - t0; this.h += t0; this.spring((s.vert ? 0.74 : tl < 0.2 ? 0.93 : LEG.air) - (s.body ? 0.2 : 0), s.airT < 0.06 ? 14.5 : s.popped ? 21 : 14, s.airT < 0.06 ? 0.45 : 1, dt); this.h = clamp(this.h - this.tk, 0.4, LEG.max); if (this.h === 0.4) this.v = Math.max(0, this.v);
    this.side(0, 7, 1, dt); this.surge(0, dt); this.wind *= Math.exp(-4 * dt); this.kick *= Math.exp(-12 * dt); this.k = 0; this.trans = Math.max(this.trans, 0.6); this.vf0 = s.V.dot(s.F); this.acc = 0; return d;
  }
  rail(s, dt) { this.tk = this.tv = 0; this.spring(0.8 - 0.14 * s.crouch, 11, 0.7, dt); this.side(0, 8, 0.9, dt); this.surge(0, dt); this.wind *= Math.exp(-5 * dt); this.kick = 0; this.vf0 = s.gr ? s.gr.v : 0; }
}
