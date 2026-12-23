// Everything that is not rolling, flying or grinding: lip tricks, hippie jumps, reverts, and skating without the skateboard.
import { Vector3, Quaternion } from 'three';
import { newHit, SURF } from './collide.js';
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), q1 = new Quaternion(), h1 = newHit(), h2 = newHit(), UP = new Vector3(0, 1, 0);
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const WALK = { walk: 1.7, run: 4.9, acc: 15, air: 4, jump: 4.3, step: 0.46, climb: 1.55, r: 0.24, fall: 10.5 };

export const moves = {
  // ---------- on the board ----------
  revert(sx) { // half a turn on the wheels, line kept alive
    this.F.negate(); this.ts = -this.ts; this.basis(); this.yawVis += (sx > 0 ? -1 : 1) * Math.PI; this.visR.x *= -1; this.visR.z *= -1; this.visW.x *= -1; this.visW.z *= -1; this.V.multiplyScalar(0.94); this.compress = Math.max(this.compress, 0.35);
    this.emit('revert', { fs: sx * (this.goofy ? -1 : 1) * this.ts > 0, after: this.landT });
  },
  hippie() { // you jump, the board does not
    if (this.mode !== 'ground' || this.hip || this.manual || this.speed < 1.4 || this.U.y < 0.93) return; this.hip = { t: 0, over: false }; this.pushT = -1; this.emit('hop', { hippie: true });
  },
  hipTick(dt) { const h = this.hip; if (!h) return; h.t += dt / 0.78; if (h.t >= 1) { this.hip = null; this.compress = Math.max(this.compress, 0.5); this.emit('hippie', { over: h.over }); this.emit('bump', { v: 3 }); } },
  get hipY() { return this.hip ? Math.sin(Math.PI * clamp(this.hip.t, 0, 1)) : 0; },

  // Holding on to a car. `grabCar` is set by the city.
  towStep(inp, dt) {
    const T = this.tow; if (!T) { if (inp.hold && this.holdT > 0.1 && this.grabCar && this.speed > 0.5 && !this.manual && !this.hip) { const c = this.grabCar(this); if (c && Math.hypot(this.V.x - c.c.dx * c.c.v, this.V.z - c.c.dz * c.c.v) < 7) { this.tow = { ...c, t: 0, l0: 0 }; this.pushT = -1; this.crouch = 0; this.emit('towStart', {}); } } return false; }
    const c = T.c; T.t += dt; if (!inp.hold || this.mode !== 'ground') { this.tow = null; this.V.set(c.dx, 0, c.dz).multiplyScalar(c.v * 1.12 + 0.6); this.V.addScaledVector(this.U, -this.V.dot(this.U)); this.emit('towEnd', { t: T.t }); return false; }
    T.l = clamp(T.l + inp.sx * -1.1 * dt * (Math.abs(T.f) > 2 ? 1 : 0), -0.85, 0.85) * (Math.abs(T.f) > 2 ? 1 : 0) + (Math.abs(T.f) > 2 ? 0 : T.l); const k = Math.min(1, dt * 7), tx = c.x + c.dx * T.f + c.dz * T.l, tz = c.z + c.dz * T.f - c.dx * T.l;
    this.V.set(c.dx * c.v + (tx - this.P.x) * 5, this.V.y, c.dz * c.v + (tz - this.P.z) * 5); const l = this.V.length(); if (l > 14) this.V.multiplyScalar(14 / l); this.V.addScaledVector(this.U, -this.V.dot(this.U)); v1.set(c.dx, 0, c.dz).multiplyScalar(this.ts); this.F.lerp(v1, k); this.basis(); this.turn = 0; this.slide = 0; this.brakeA = 0; this.pushing = false;
    this.P.addScaledVector(this.V, dt); this.follow(inp, dt); if (this.mode !== 'ground') { this.tow = null; this.emit('towEnd', { t: T.t }); } return true;
  },

  // ---------- on the coping ----------
  tryPlant(inp) { // called as the wheels leave a steep lip
    const hand = inp.hold && this.holdT > 0.1, stall = (inp.ry ?? inp.sy) < -0.45; if (!hand && !stall || this.V.y > (hand ? 6.5 : 4) || (inp.ry ?? inp.sy) > 0.6 && !hand) return false;
    let best = 0.75, q = null, tan = null; for (const i of this.rails.near(this.P.x, this.P.z)) { const s = this.rails.segs[i]; if (s.r.kind !== 'coping') continue; v1.copy(s.b).sub(s.a); const L = v1.length(); v1.divideScalar(L); const t = clamp(v2.copy(this.P).sub(s.a).dot(v1), 0, L); v3.copy(s.a).addScaledVector(v1, t); const d = v3.distanceTo(this.P); if (d < best) { best = d; q = v3.clone(); tan = v1.clone(); } }
    if (!q) return false; const n = new Vector3(this.U.x, 0, this.U.z).normalize(); if (n.lengthSq() < 0.5) return false;
    tan.crossVectors(UP, n).normalize(); const kind = hand ? 'hand' : Math.abs(inp.sx) > 0.4 ? 'axle' : 'rock';
    this.plant = { kind, q, n, tan, t: 0, out: 0, p0: this.P.clone(), u0: this.U.clone(), f0: this.F.clone(), sd: Math.sign(inp.sx) || 1, bal: 0 };
    this.mode = 'plant'; this.manual = 0; this.pushT = -1; this.crouch = 0; this.flip = null; this.grab = -1; this.vert = false; this.V.set(0, 0, 0); this.spinAcc = 0; this.launchTs = this.ts; this.emit('plant', { kind }); return true;
  },
  plantStep(inp, dt) {
    const p = this.plant, H = p.kind === 'hand'; p.t += dt; const want = H ? inp.hold : (inp.ry ?? inp.sy) < -0.3; this.holdPlant = (this.holdPlant || 0) + dt;
    if (!p.leaving && p.t > 0.34 && (!want || p.t > 2.4)) p.leaving = true; if (p.leaving) p.out += dt;
    const a = ease(p.t / 0.32) * (1 - ease(p.out / 0.3)), { P, U, F } = this;
    if (H) { // the body carries on over the hand; the board ends up above it
      P.copy(p.p0).lerp(v1.copy(p.q).addScaledVector(p.n, 0.16).addScaledVector(UP, 1.62), a); P.addScaledVector(p.n, 0.35 * Math.sin(Math.PI * a)); q1.setFromAxisAngle(p.tan, a * 1.5 * Math.sign(v1.crossVectors(p.u0, v2.set(0, -1, 0)).dot(p.tan) || 1)); U.copy(p.u0).applyQuaternion(q1); F.copy(p.f0).applyQuaternion(q1);
    } else {
      P.copy(p.p0).lerp(v1.copy(p.q).addScaledVector(p.n, p.kind === 'rock' ? 0.02 : 0.0).addScaledVector(UP, 0.03), a); U.copy(p.u0).lerp(v2.copy(UP).addScaledVector(p.n, p.kind === 'rock' ? 0.18 : 0.04), a).normalize();
      if (p.kind === 'axle') { F.copy(p.f0).lerp(v1.copy(p.tan).multiplyScalar(p.sd * this.launchTs), a); if (p.leaving) { v2.copy(p.f0).negate(); F.copy(v1.copy(p.tan).multiplyScalar(p.sd * this.launchTs)).lerp(v2, 1 - a); } } else F.copy(p.f0).addScaledVector(p.n, -0.9 * a * this.launchTs);
    }
    this.basis(); this.compress = 0.15;
    if (p.leaving && p.out >= 0.3) { // back in
      const t = p.t - 0.3; this.plant = null; P.copy(p.p0).addScaledVector(p.n, 0.05); U.copy(p.u0); this.visOff.addScaledVector(p.n, -0.05); this.eased = true; F.copy(p.f0); if (p.kind === 'axle') F.negate(); this.basis(); this.V.copy(p.n).multiplyScalar(0.35); this.V.y = -0.6; this.goAir(true); this.vertN.copy(p.n); this.gN.copy(p.u0); this.predict(); this.airTotal = this.land.t; this.hopping = true; this.popT = 9; this.ts = p.kind === 'axle' ? this.launchTs : -this.launchTs;
      this.emit('plantEnd', { name: { hand: this.launchTs < 0 ? 'Eggplant' : 'Handplant', axle: 'Axle Stall', rock: 'Rock to Fakie' }[p.kind], kind: p.kind, t, pts: { hand: 420, axle: 160, rock: 140 }[p.kind] });
    }
  },

  // ---------- off the board ----------
  dismount() {
    if (this.mode === 'grind') this.leaveGrind(); if (this.mode === 'plant' || this.mode === 'bail' || this.mode === 'walk') return false;
    v1.copy(this.F).multiplyScalar(this.ts).setY(0); if (v1.lengthSq() < 0.05) v1.copy(this.U).setY(0); v1.normalize(); this.mode = 'walk'; this.flip = null; this.body = null; this.grab = -1; this.manual = 0; this.pushT = -1; this.crouch = 0; this.slide = 0; this.hip = null; this.vert = false; this.gr = null; this.lean = 0; this.boardYaw = 0; this.turn = 0;
    this.F.copy(v1); this.U.copy(UP); this.basis(); this.ts = 1; this.w = { gnd: false, air: 0, climb: null, ph: 0, sp: 0, jumped: false }; this.V.multiplyScalar(0.75); this.emit('dismount', {}); return true;
  },
  mount() {
    if (this.mode !== 'walk' || this.w.climb) return false; const w = this.w, sp = Math.hypot(this.V.x, this.V.z); this.ts = 1;
    if (sp > 0.6) { this.F.copy(this.V).setY(0).normalize(); } this.basis(); this.boardYaw = 0; this.manT = 0;
    if (w.gnd) { this.V.copy(this.F).multiplyScalar(Math.max(sp + 0.8, 1.6)); this.mode = 'ground'; this.landT = 0.05; this.nAcc = 0; this.compress = 0.6; this.surf = w.surf || 0; } else { this.goAir(false); this.popped = false; this.hopping = false; this.launchTs = 1; this.caveman = true; this.predict(); this.airTotal = this.land.t; }
    this.emit('mount', { air: !w.gnd }); return true;
  },
  walkStep(inp, dt) {
    const { P, V, F, U, col } = this, w = this.w, K = WALK; U.copy(UP);
    if (w.climb) { const c = w.climb; c.t += dt / c.dur; const a = clamp(c.t, 0, 1); P.x = c.a.x + (c.b.x - c.a.x) * ease(a * 1.7 - 0.7); P.z = c.a.z + (c.b.z - c.a.z) * ease(a * 1.7 - 0.7); P.y = c.a.y + (c.b.y - c.a.y) * ease(a * 1.45); if (c.t >= 1) { w.climb = null; w.gnd = true; V.copy(F).multiplyScalar(1.4); } return; }
    // stick is read relative to the camera
    const cd = this.camDir || F, ry = inp.ry ?? inp.sy, m = Math.min(1, Math.hypot(inp.sx, ry)); v1.set(0, 0, 0); if (m > 0.12) { v1.set(cd.x * ry - cd.z * inp.sx, 0, cd.z * ry + cd.x * inp.sx).normalize(); }
    const tgt = m > 0.12 ? (m < 0.6 ? K.walk * m / 0.6 : K.walk + (K.run - K.walk) * (m - 0.6) / 0.4) : 0, slow = this.surf === SURF.GRASS ? 0.9 : 1;
    v2.copy(v1).multiplyScalar(tgt * slow); v2.x -= V.x; v2.z -= V.z; const dl = Math.hypot(v2.x, v2.z), mx = (w.gnd ? K.acc : K.air) * dt; if (dl > 1e-6) { const k = Math.min(1, mx / dl); V.x += v2.x * k; V.z += v2.z * k; }
    const sp = Math.hypot(V.x, V.z); if (sp > 0.3 && m > 0.12 || sp > 1.5) { v2.set(V.x / sp, 0, V.z / sp); const a = Math.atan2(F.x * v2.z - F.z * v2.x, F.dot(v2)), st = clamp(a, -11 * dt, 11 * dt), c = Math.cos(st), s = Math.sin(st); F.set(F.x * c - F.z * s, 0, F.x * s + F.z * c).normalize(); w.lean = a; } this.basis(); w.sp = sp;
    if (w.want > 0) { w.want -= dt; if (w.gnd || w.air < 0.12) { if (!this.climbUp(1.1)) { V.y = K.jump; w.gnd = false; w.air = 0.13; w.jumped = true; P.y += 0.02; this.emit('jump', {}); } w.want = 0; } }
    // move, walls, then floor
    if (!w.gnd) V.y -= 10.6 * dt; const y0 = P.y; P.addScaledVector(V, dt);
    for (const y of [0.62, 1.0, 1.45]) col.sphere(P.x, P.y + y, P.z, K.r, (d, x, yy, z) => { if (yy > 0.7) return; if (yy < -0.7) { if (V.y > 0) V.y = 0; return; } const l = Math.hypot(x, z) || 1; x /= l; z /= l; P.x += x * d; P.z += z * d; const vn = V.x * x + V.z * z; if (vn < 0) { V.x -= x * vn; V.z -= z * vn; } });
    const up = w.gnd ? K.step : 0.52, hit = col.ray(P.x, Math.max(P.y, y0) + up, P.z, 0, -1, 0, up + Math.max(0, y0 - P.y) + (w.gnd ? 0.42 : 0.02), h1), flat = hit && (h1.n.y > 0.62 || h1.surf === SURF.STAIRS);
    if (hit && flat && (V.dot(h1.n) <= 0.1 || h1.p.y > P.y + 0.03)) {
      if (!w.gnd) { const v = -V.y; w.gnd = true; if (v > K.fall) { P.copy(h1.p); return this.bail('Long way down', v); } this.emit('step', { v, land: true }); if (v > 5) { V.x *= 0.6; V.z *= 0.6; w.crouch = 1; } }
      V.y = 0; const dy = h1.p.y - P.y; P.y = h1.p.y; this.visOff.y -= clamp(dy - (w.last || 0), -0.4, 0.4) * (Math.abs(dy) > 0.05 ? 0.9 : 0); w.air = 0; this.surf = w.surf = h1.surf; w.jumped = false;
      if (h1.n.y > 0.8 && P.y > -0.3 && (this.safeT += dt) > 0.6) { this.safeT = 0; this.safe.p.copy(P); this.safe.yaw = Math.atan2(-F.x, -F.z); }
    } else if (hit && !flat) { w.gnd = false; const vn = V.dot(h1.n); if (vn < 0) V.addScaledVector(h1.n, -vn); P.addScaledVector(h1.n, 0.01 + Math.max(0, h1.p.y - P.y) * h1.n.y); } // too steep to stand on
    else { w.gnd = false; w.air += dt; if (w.air > 0.05 && V.y < 2.2 && m > 0.3 && this.climbUp(1.0)) return; }
    w.crouch = Math.max(0, (w.crouch || 0) - dt * 3); const ph0 = w.ph; if (w.gnd) w.ph += sp * dt / (0.9 + 0.36 * sp); if (w.gnd && Math.floor(ph0 * 2) !== Math.floor(w.ph * 2) && sp > 0.5) this.emit('step', { v: sp * 0.4 });
  },
  climbUp(reach) { // pull up onto a ledge in front of you
    const { P, F, col } = this, x = P.x + F.x * 0.55, z = P.z + F.z * 0.55, top = P.y + WALK.climb + (this.w.gnd ? 0.15 : 0); if (!col.ray(P.x, P.y + 0.35, P.z, F.x, 0, F.z, 0.5 + reach * 0.1, h2) || h2.f.y > 0.5) return false;
    if (!col.ray(x, top, z, 0, -1, 0, WALK.climb - 0.4, h1) || h1.n.y < 0.75) return false; const h = h1.p.y - P.y; if (h < WALK.step) return false; if (col.ray(x, h1.p.y + 0.1, z, 0, 1, 0, 1.6, h2) || col.ray(P.x, h1.p.y + 0.5, P.z, F.x, 0, F.z, 0.7, h2)) return false;
    this.w.climb = { t: 0, dur: 0.34 + h * 0.2, a: P.clone(), b: h1.p.clone(), h }; this.V.set(0, 0, 0); this.w.gnd = false; this.emit('climb', { h }); return true;
  },
};
