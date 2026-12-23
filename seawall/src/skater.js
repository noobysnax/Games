// Skateboard physics at a fixed 120 Hz. The board rolls on real triangles through wheel probes, keeps its
// speed through transitions, launches with whatever velocity it has, and lands on whatever is under it.
import { Vector3, Quaternion, Matrix4 } from 'three';
import { newHit, SURF } from './collide.js';
import { FLIPS, DOUBLE, GRABS, GRINDS, grabFor } from './tricks.js';
import { moves } from './moves.js';
import { Body, LEG } from './body.js';

export const STEP = 1 / 120;
export const TUNE = {
  g: 9.81, popMin: 2.35, popMax: 3.55, pushMax: 11.6, pushDv: 2.8, pushAcc: 7.5, brake: 6.5,
  roll: 0.11, drag: 0.0026, turnMax: 3.5, latAcc: 13,
  spin: 6.4, spinVert: 6.8, wheelbase: 0.22, vmax: 24,
};
export const ASSIST = {
  easy: { magnet: 0.75, snap: 0.34, land: 0.95, impact: 15, wall: 12, flipDone: 0.45, balance: 0, autoAlign: 1, clip: 5.5 },
  normal: { magnet: 0.42, snap: 0.24, land: 0.7, impact: 12.5, wall: 9, flipDone: 0.7, balance: 0.75, autoAlign: 0.75, clip: 4 },
  hard: { magnet: 0, snap: 0.15, land: 0.45, impact: 10.5, wall: 6.5, flipDone: 0.88, balance: 1.35, autoAlign: 0.15, clip: 3 },
};
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, UP = new Vector3(0, 1, 0);
const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), v5 = new Vector3(), q1 = new Quaternion(), m1 = new Matrix4();
const hc = newHit(), hf = newHit(), hr = newHit(), hx = newHit(), hy = newHit();

export class Skater {
  constructor(col, rails) {
    this.col = col; this.rails = rails; this.assist = ASSIST.easy; this.goofy = false;
    this.P = new Vector3(); this.V = new Vector3(); this.U = new Vector3(0, 1, 0); this.F = new Vector3(0, 0, -1); this.R = new Vector3(1, 0, 0);
    this.prevP = new Vector3(); this.visOff = new Vector3(); this.visQ = new Quaternion(); this.visV = new Vector3(); this.visR = new Vector3(); this.visW = new Vector3(); this.q = new Quaternion(); this.prevQ = new Quaternion(); this.outP = new Vector3(); this.outQ = new Quaternion();
    this.bd = new Body(); this.ev = []; this.land = { t: 9, p: new Vector3(), n: new Vector3(0, 1, 0), hit: false }; this.safe = { p: new Vector3(), yaw: 0 }; this.vertN = new Vector3(); this.gN = new Vector3();
    this.reset(new Vector3(), 0);
  }
  get speed() { return this.V.length(); }
  get dirSign() { return this.ts; }
  reset(p, yaw) {
    this.P.copy(p); this.P.y += 0.02; this.V.set(0, 0, 0); this.U.set(0, 1, 0); this.F.set(-Math.sin(yaw), 0, -Math.cos(yaw)); this.basis();
    Object.assign(this, { mode: 'ground', ts: 1, lean: 0, steer: 0, yawRate: 0, airT: 0, sinceGround: 0, sinceRail: 9, flip: null, boardYaw: 0, spinAcc: 0, body: null, grab: -1, grabT: 0, holdT: 0, crouch: 0, compress: 0, pushLeft: 0, pushA: 0, pushChain: false, pushT: -1, pushing: false,
      brakeA: 0, slide: 0, manual: 0, manT: 0, bal: 0, balV: 0, gr: null, vert: false, popped: false, popEnd: 1, popT: 9, buffer: null, nAcc: 0, pump: 0, surf: 0, still: 0, bailInfo: null, airMax: 0, y0: this.P.y, stickFresh: false, lastRail: -1, safeT: 0, launchY: this.P.y, hopping: false, impact: 0, yawVis: 0, predT: 0, airTotal: 0, dropT: 9, landT: 9, boardPitch: 0, landQ: 'clean', plant: null, hip: null, w: null, boardRoll: 0, plantK: null, caveman: false, reverted: false, tow: null });
    this.bd.reset(); this.turn = this.turnV = this.turnWant = 0; this.kerb = null;
    this.visOff.set(0, 0, 0); this.visV.set(0, 0, 0); this.visR.set(0, 0, 0); this.visW.set(0, 0, 0); this.visQ.identity(); this.safe.p.copy(p); this.safe.yaw = yaw; this.calcQ(); this.prevP.copy(this.P); this.prevQ.copy(this.q); this.outP.copy(this.P); this.outQ.copy(this.q); this.ev.length = 0; this.land.hit = false;
  }
  basis() { this.F.addScaledVector(this.U, -this.F.dot(this.U)); if (this.F.lengthSq() < 1e-8) this.F.set(this.U.y, -this.U.x, 0.01).normalize(); this.F.normalize(); this.R.crossVectors(this.F, this.U).normalize(); }
  calcQ() { m1.makeBasis(this.R, this.U, v1.copy(this.F).negate()); this.q.setFromRotationMatrix(m1); }
  emit(type, o) { this.ev.push({ type, ...o }); }
  // absorb a jump in the simulated pose into a decaying visual offset. p0 and q0 are what was last drawn, so this replaces the old offset
  // The drawn skater keeps moving at the speed it had: the offset starts from where it would have been, and is let go gently.
  soften(p0, q0) {
    this.eased = true;     this.visOff.copy(p0).addScaledVector(this.V, STEP).sub(this.P); if (this.visOff.length() > 0.9) this.visOff.setLength(0.9); this.visV.set(0, 0, 0);
    this.calcQ(); q1.copy(this.q).invert().multiply(q0).normalize(); if (q1.w < 0) q1.set(-q1.x, -q1.y, -q1.z, -q1.w); const l = Math.hypot(q1.x, q1.y, q1.z), a = 2 * Math.atan2(l, q1.w); this.visR.set(q1.x, q1.y, q1.z).multiplyScalar(l > 1e-6 ? a / l : 0); this.visW.set(0, 0, 0);
  }
  settle(dt) {
    const f = (x, v, w) => { v.addScaledVector(x, -w * w * dt).multiplyScalar(1 / (1 + 2 * w * dt)); x.addScaledVector(v, dt); }; f(this.visOff, this.visV, 19); f(this.visR, this.visW, 17);
    const a = this.visR.length(); if (a > 1e-6) this.visQ.setFromAxisAngle(v1.copy(this.visR).divideScalar(a), a); else this.visQ.identity();
  }

  step(inp) {
    const dt = STEP, T = TUNE;
    this.prevP.copy(this.P); this.calcQ(); this.prevQ.copy(this.q);
    this.pOutP = this.pOutP || new Vector3(); this.pOutQ = this.pOutQ || new Quaternion(); this.pOutP.copy(this.outP); this.pOutQ.copy(this.outQ);
    this.popT += dt; this.dropT += dt; this.landT += dt; this.sinceRail += dt; this.compress = Math.max(0, this.compress - dt * 2.6);
    this.steer = damp(this.steer, inp.sx, 32, dt);
    const ry = inp.ry ?? inp.sy; if (Math.abs(ry) < 0.4) this.stickFresh = true;
    for (const e of inp.events) this.command(e, inp);
    inp.events.length = 0;
    this.holdT = inp.hold ? this.holdT + dt : 0;
    if (this.mode === 'ground') this.ground(inp, dt); else if (this.mode === 'air') this.air(inp, dt); else if (this.mode === 'grind') this.grind(inp, dt); else if (this.mode === 'plant') this.plantStep(inp, dt); else if (this.mode === 'walk') this.walkStep(inp, dt);
    if (this.hip) this.hipTick(dt);
    if (this.mode === 'bail') return;
    if (!this.eased && (this.mode === 'ground' || this.mode === 'air')) { v1.copy(this.P).sub(this.prevP).addScaledVector(this.V, -dt); const l = v1.length(); if (l > 0.025 && l < 0.9) this.visOff.addScaledVector(v1, -(l - 0.01) / l); } this.eased = false; // squeezed out of something solid: move at once, show it gently
    if (this.mode === 'ground') this.bd.ground(this, inp, dt); else if (this.mode === 'grind' || this.mode === 'plant') this.bd.rail(this, dt); else if (this.mode === 'walk') this.bd.reset();
    if (this.buffer && (this.buffer.t -= dt) <= 0) this.buffer = null;
    if (!Number.isFinite(this.P.x + this.P.y + this.P.z + this.V.x)) { this.emit('oob', {}); this.reset(this.safe.p, this.safe.yaw); return; }
    if (this.V.length() > T.vmax) this.V.setLength(T.vmax);
    if (this.P.y < -6 || this.col.sea !== false && this.P.z > 77.5 && this.P.y < -0.5) this.emit(this.col.sea !== false && this.P.z > 76 ? 'splash' : 'oob', {});
    this.settle(dt);
    { const w = 13; this.yawVV = ((this.yawVV || 0) - w * w * this.yawVis * dt) / (1 + 2 * w * dt); this.yawVis += this.yawVV * dt; if (Math.abs(this.yawVis) < 1e-4 && Math.abs(this.yawVV) < 1e-3) this.yawVis = this.yawVV = 0; } // a revert swings round, it does not snap
    this.calcQ(); this.outP.copy(this.P).add(this.visOff); this.outQ.copy(this.q).multiply(this.visQ); v1.set(0, 1, 0).applyQuaternion(this.outQ); this.bd.balance(v1.x, v1.y, v1.z, dt);
  }

  command(e, inp) {
    if (this.mode === 'walk') { if (e.type === 'pop') this.w.want = 0.18; if (e.type === 'board') this.mount(); return; }
    if (e.type === 'board') { this.dismount(); return; } if (e.type === 'hippie') { this.hippie(); return; }
    if (e.type === 'finger') { if (this.mode === 'air' && this.grab >= 0 && this.land.t > 0.36) { this.emit('grabEnd', { g: GRABS[this.grab], t: this.grabT }); this.grab = -1; this.startFlip('finger'); } return; }
    if (this.hip || this.mode === 'plant') return;
    if (e.type === 'pop') {
      if (this.mode === 'ground' || this.mode === 'grind') this.pop(e, inp);
      else if (this.mode === 'air') {
        if (!this.popped && this.airT < 0.16) this.pop(e, inp); // coyote time off lips and ledges
        else if (this.land.hit && this.land.t < 0.16) this.buffer = { ...e, t: 0.22 };
      }
    } else if (e.type === 'trick') {
      if (this.buffer) { this.buffer.trick = e.id; return; }
      if (this.mode === 'air') this.startFlip(e.id);
    }
  }
  pop(e, inp) {
    this.flickRate = e.rate || 1; const T = TUNE, was = this.mode, coyote = was === 'air', pw = clamp(e.power ?? 0.8, 0.4, 1), vp = T.popMin + (T.popMax - T.popMin) * pw, n = coyote ? this.gN : this.U;
    const steep = n.y < 0.62, foot = was === 'ground' && !steep && (inp.ry ?? inp.sy) < -0.45 && this.speed > 0.8; // a foot goes down: boneless, or no comply off the nose
    if (was === 'grind') { const g = this.gr; this.leaveGrind(); this.V.y = Math.max(this.V.y, 0) + vp * 0.92; v1.crossVectors(this.V, UP).setY(0).normalize(); this.V.addScaledVector(v1, inp.sx * 1.5); void g; }
    else if (steep) { this.V.y += (this.V.y > 0.5 ? 1.2 : 0.5) * pw; if (!coyote) this.V.addScaledVector(n, this.V.y > 1 ? 0.25 : 1.6); if ((inp.ry ?? inp.sy) > 0.6) this.transfer = true; }
    else { v1.copy(n).lerp(UP, 0.6).normalize(); const vn = this.V.dot(v1); this.V.addScaledVector(v1, coyote ? Math.max(0, vp * 0.85 - Math.max(0, vn) * 0.35) : Math.max(vp, vp * 0.9 + Math.max(0, this.V.y) * 0.1)); if (foot) this.V.y += e.nollie ? 0.1 : 0.75; }
    if (was === 'ground' && !steep) { this.P.addScaledVector(this.U, 0.012); this.visOff.addScaledVector(this.U, -0.012); }
    if (!coyote) this.goAir(steep);
    if (steep && this.vert) this.setVert(inp);
    this.bd.pop(Math.max(0, vp)); this.bd.tuck = steep ? 0 : LEG.tuck * (0.45 + 0.55 * pw);
    this.plantK = foot ? (e.nollie ? 'No Comply' : 'Boneless') : null; this.popped = true; this.popT = 0; this.popEnd = (e.nollie ? -1 : 1) * this.ts; this.nollie = !!e.nollie; this.manual = 0; this.pushT = -1; this.pushing = false;
    if (Math.abs(inp.sx) > 0.4 && !steep && !this.carried(inp.sx)) { const w = Math.max(0, this.bd.wind * Math.sign(inp.sx)); this.wound = w; this.yawRate = -inp.sx * T.spin * (0.7 + 0.85 * w); } // shoulders wound up while crouched
    this.predT = 0; this.predict(); this.airTotal = this.land.t;
    this.emit('pop', { nollie: e.nollie, sw: this.ts < 0, surf: this.surf, power: pw, foot: this.plantK });
  }
  // The steer you were already holding when you left the ground is a carve, not a spin. Push further, or full over, to spin.
  carried(sx) { const c = this.sx0; if (c && sx * c > 0 && Math.abs(sx) < Math.min(0.95, Math.abs(c) + 0.3)) return true; this.sx0 = 0; return false; }
  goAir(steep) {
    this.sx0 = Math.abs(this.steer) > 0.05 ? this.steer : 0;
    if (this.mode !== 'air') { this.airT = 0; this.gN.copy(this.U); this.launchY = this.P.y; this.airMax = this.P.y; this.spinAcc = 0; this.popped = false; this.nollie = false; this.launch = this.P.clone(); this.launchTs = this.ts; }
    this.mode = 'air'; this.vert = !!steep; this.manual = 0; this.body = null; this.grab = -1; this.grabT = 0; this.stickFresh = false; this.hopping = false; this.pushT = -1; this.pushing = false; this.pushLeft = this.pushA = 0; this.brakeA = 0; this.slide = 0; this.predT = 0; this.transfer = false; this.yawRate = 0; this.wound = 0; this.bd.tuck = 0; this.bd.tk = 0; this.bd.tv = 0; this.kerb = null; this.turn = this.turnV = this.turnWant = 0;
  }
  setVert(inp) { // leaving a steep lip: come back to the ramp unless transferring
    const g = TUNE.g; v1.set(this.gN.x, 0, this.gN.z).normalize(); this.vertN.copy(v1);
    const vh = this.V.dot(v1), vy = Math.max(0, this.V.y), t = 2 * vy / g;
    if (this.transfer) { this.vert = false; this.V.addScaledVector(v1, -vh - clamp(1.15 / Math.max(0.45, t), 0.6, 1.9)); return; }
    if (vy < 0.4) return;
    this.V.addScaledVector(v1, clamp(0.2 / Math.max(0.3, t), 0.05, 0.5) - vh);
  }

  startFlip(id) {
    let d = FLIPS[id]; if (!d || id === 'ollie') return;
    const left = this.land.hit ? this.land.t : 2;
    if (this.flip && this.flip.p < 0.75) { // same flick again mid-flip = double
      if (DOUBLE[id] && this.flip.id === id && left > 0.42 && !this.flip.dbl) { const f = this.flip; f.d = DOUBLE[id]; f.dbl = true; f.p *= 0.5; f.dur = Math.min(left / (1 - f.p), 0.68); this.emit('flip', { d: f.d, dbl: true }); }
      return;
    }
    if (left < 0.2 && this.assist !== ASSIST.easy) return;
    if (this.grab >= 0) { this.grab = -1; }
    const base = Math.abs(d.shove) > 1 ? 0.56 : d.flip && d.shove ? 0.5 : 0.44;
    this.flip = { id, d, t: 0, p: 0, dur: clamp(left - 0.09, 0.24, base) / (this.flickRate || 1), late: this.airT > 0.32 && this.popped };
    this.emit('flip', { d, late: this.flip.late });
  }

  // ---------- rolling ----------
  ground(inp, dt) {
    if (this.towStep(inp, dt)) return;
    const T = TUNE, V = this.V, U = this.U, F = this.F, A = this.assist;
    if (this.buffer && this.landT < 0.1 && this.landT > 0.02) { const b = this.buffer; this.buffer = null; this.pop(b, inp); if (b.trick) this.startFlip(b.trick); if (this.mode === 'air') this.air(inp, dt); return; }
    let sp = V.length(); const vf = V.dot(F);
    if (Math.abs(vf) > 0.35) this.ts = vf > 0 ? 1 : -1;
    const steepness = 1 - U.y, onStairs = this.surf === SURF.STAIRS, grass = this.surf === SURF.GRASS;
    this.crouch = damp(this.crouch, inp.hold ? 1 : 0, inp.hold ? 9 : 7, dt);
    // gravity along the surface
    v1.set(0, -T.g, 0); v1.addScaledVector(U, -v1.dot(U)); V.addScaledVector(v1, dt);
    // carving: yaw the board, wheels redirect the velocity without scrubbing speed
    // the board answers your weight: the turn builds and unwinds, it is never switched on
    const want0 = this.turnWant = this.steer * Math.min(T.turnMax, T.latAcc / Math.max(sp, 0.1)) * (this.manual ? 0.55 : 1) * (sp < 0.4 ? 0.8 : 1); this.turnV += (400 * (want0 - this.turn) - 40 * this.turnV) * dt; const turn = this.turn + this.turnV * dt;
    this.turn = turn; q1.setFromAxisAngle(U, -turn * dt); F.applyQuaternion(q1); V.applyQuaternion(q1); this.R.crossVectors(F, U);
    const vl = V.dot(this.R), vn0 = V.length();
    if (Math.abs(vl) > 1e-5) { const k = 1 - Math.exp(-(this.slide > 0.3 ? 2 : 16) * dt); V.addScaledVector(this.R, -vl * k); if (vn0 > 0.3) V.setLength(vn0 - Math.abs(vl) * k * 0.08); }
    // resistance
    sp = V.length();
    if (sp > 1e-4) {
      const dec = T.roll * (this.surf === SURF.WOOD ? 0.8 : this.surf === SURF.ASPHALT ? 1.3 : 1) + (grass ? 5 : 0) + (onStairs ? 7 : 0) + T.drag * sp * sp + 0.2 * (turn * sp / 9.81) ** 2;
      V.setLength(Math.max(0, sp - dec * dt));
    }
    // coming up out of a carve throws your weight down the line: linked turns hold their speed
    if (this.turn * this.turnV < 0 && sp > 1.5 && sp < 9.5 && !this.manual && this.slide < 0.1) V.setLength(V.length() + 0.15 * Math.min(1, Math.abs(this.bd.lean) / 0.6) * Math.abs(this.turnV) * dt * clamp((9.5 - sp) / 1.5, 0, 1));
    // stick: up pushes, down brakes
    const flatish = U.y > 0.93;
    const want = inp.sy > 0.35 ? T.pushMax * clamp(0.15 + inp.sy * 0.85, 0, 1) : 0;
    this.pushing = false;
    if (this.pushT >= 0) { // reach, plant, drive, swing back. While planted the foot belongs to the ground, so the stroke is as short as your speed makes it
      const c = this.pushT; let du;
      if (c < 0.22) du = 0.22 * dt / 0.14;
      else if (c < 0.6) {
        du = 0.38 * Math.max(sp, 0.55) * dt / 0.84;
        if (!this.pushHit) { this.pushHit = true; this.pushLeft = sp < want + 0.6 ? clamp(0.34 * (want + 0.8 - sp), 0.35, T.pushDv) : 0; this.emit('push', { surf: this.surf }); }
        if (c + du >= 0.6) this.pushChain = !!want && sp + this.pushLeft < want - 0.9; // still well short of the pace you asked for: the foot goes straight round again
      } else du = 0.4 * dt / (this.pushChain ? 0.44 : 0.38);
      this.pushT += du; this.pushing = true;
      if (this.pushT >= 1 && this.pushChain && want && flatish && !inp.hold && !this.manual) { this.pushT = 0.22; this.pushHit = false; }
      else if (this.pushT >= 1 || inp.hold || this.manual || !flatish && this.pushT < 0.2) { this.pushT = -1; this.pushChain = false; this.pushRest = 0.3; }
    } else if (want && sp < want - 0.3 && flatish && (!(this.bd.ramp > 0) || sp < 5) && !inp.hold && !this.manual && this.landT > 0.12 && (this.pushRest = (this.pushRest || 0) - dt) <= 0) { this.pushT = 0; this.pushHit = this.pushChain = false; if (sp < 0.4 && this.ts < 0) this.ts = 1; }
    // a leg can only pull so hard: each stroke swells and fades, and the body's swing carries it on after the foot has left
    this.pushA = damp(this.pushA || 0, this.pushLeft > 0 ? Math.min(T.pushAcc, 0.8 + this.pushLeft * 9) : 0, 26, dt);
    if (this.pushLeft > 0) { const d = Math.min(this.pushLeft, this.pushA * dt); this.pushLeft -= d; if (sp > 0.3) V.setLength(V.length() + d); else V.addScaledVector(F, this.ts * d); }
    const br = inp.sy < -0.45 && !this.manual; this.brakeA = damp(this.brakeA, br ? 1 : 0, 10, dt);
    if (br) { sp = V.length(); if (sp > 0.02) V.setLength(Math.max(0, sp - T.brake * dt * (0.55 + 0.45 * Math.min(1, sp / 5)))); }
    this.slide = damp(this.slide, br && sp > 3.2 && flatish ? 1 : 0, br ? 12 : 9, dt);
    if (!br) this.reverted = false; else if (!this.reverted && Math.abs(inp.sx) > 0.8 && sp > 2 && U.y > 0.9 && !this.hip) { this.reverted = true; this.revert(inp.sx); }
    this.doManual(inp, dt);
    if (this.kerb) return this.kerbStep(inp, dt);
    // obstacles ahead, then move
    if (this.obstacle(inp, dt)) return;
    const p0 = v5.copy(this.P); this.P.addScaledVector(V, dt);
    if (this.crossRail(p0)) return;
    this.follow(inp, dt);
  }

  follow(inp, dt) {
    const { P, V, U, F, col } = this, T = TUNE, up = 0.5, snap = 0.1, w = T.wheelbase;
    const cast = (s, h) => col.ray(P.x + F.x * s + U.x * up, P.y + F.y * s + U.y * up, P.z + F.z * s + U.z * up, -U.x, -U.y, -U.z, up + snap + Math.abs(s) * 0.35, h);
    const c = cast(0, hc) && hc.t < up + snap, f = cast(w, hf), r = cast(-w, hr);
    if (!c && !(f && r && Math.abs(hf.t - hr.t) < 0.12)) return this.leave(inp);
    const nn = v1; let both = f && r && hf.n.dot(U) > 0.5 && hr.n.dot(U) > 0.5;
    if (both) {
      v2.copy(hf.p).sub(hr.p).normalize(); if (v2.dot(F) < 0.8) both = false;
      else { nn.copy(hf.n).add(hr.n); if (c) nn.addScaledVector(hc.n, 1.5); nn.addScaledVector(v2, -nn.dot(v2)).normalize(); }
    }
    if (!both) { if (!c) return this.leave(inp); nn.copy(hc.n); }
    if (nn.dot(U) > 0.8 && V.lengthSq() < 9) { nn.lerp(U, 0.85 * (1 - V.length() / 3)).normalize(); if (both) v2.addScaledVector(nn, -v2.dot(nn)).normalize(); } // barely moving across an edge, the board rocks over it, it does not chatter
    const sp = V.length(), vn = V.dot(nn), inst = vn / dt;
    this.nAcc += (inst - this.nAcc) * (1 - Math.exp(-dt / 0.035));
    if (vn > 0 && sp > 2.5 && this.nAcc > T.g * nn.y + 3.5) return this.leave(inp, true);
    if (nn.dot(U) < 0.55 && vn > 0) return this.leave(inp, true);
    // concave corners cost a little speed, smooth transitions cost none
    const keep = vn < -1.2 ? 1 - 0.1 * Math.min(1, (-vn - 1.2) / 3) : 1; if (vn < -0.9) this.bd.hit(Math.min(2.5, -vn * 0.5)); if (vn < -2.5) { this.compress = Math.max(this.compress, 0.4); this.emit('bump', { v: -vn }); }
    V.addScaledVector(nn, -vn); if (V.lengthSq() > 1e-8) V.setLength(sp * keep);
    const tgt = v3; if (both) { tgt.copy(hf.p).add(hr.p).multiplyScalar(0.5); if (c && tgt.distanceTo(hc.p) > 0.05) tgt.copy(hc.p); } else tgt.copy(hc.p);
    v4.copy(tgt).sub(P); const nd = v4.dot(nn); P.addScaledVector(nn, nd); if (this.landT > 0.02 && Math.abs(nd) > 0.003 && Math.abs(nd) < 0.2) this.bd.h = clamp(this.bd.h - nd * 0.85, LEG.min, LEG.max);
    U.copy(nn); if (both) F.copy(v2); this.basis();
    this.surf = c ? hc.surf : hf.surf;
    if (this.surf === SURF.STAIRS && sp > 2) { this.rattle = (this.rattle || 0) + sp * dt; if (this.rattle > 0.36) { this.rattle = 0; this.emit('bump', { v: 1.6 }); } if (sp > 7.5 && this.assist !== ASSIST.easy) return this.bail('Stairs', sp * 0.5); }
    this.airT = 0; this.sinceGround = 0;
    // body against walls
    if (this.bodyHit(false)) return;
    if (U.y > 0.985 && sp < 9 && this.surf < 4 && (this.safeT += dt) > 0.6) { this.safeT = 0; if (P.y > -0.3 || P.x < -46) { this.safe.p.copy(P); v2.copy(F).multiplyScalar(this.ts); this.safe.yaw = Math.atan2(-v2.x, -v2.z); } }
  }

  leave(inp, crest) {
    const { P, V, U } = this, sp = V.length();
    if (!crest && U.y > 0.9 && sp < 5.5 && sp > 0.05 && this.dropIn()) return;
    const steep = U.y < 0.62 && V.y > 0.3; if (steep && this.tryPlant(inp)) return;
    this.goAir(steep); if (steep) this.setVert(inp);
    this.predict(); this.airTotal = this.land.t;
    void P;
  }
  // Rolling slowly off a deck into a transition: put the wheels on the wall and go
  dropIn() {
    const { P, V, col } = this; v1.copy(V).setY(0); if (v1.lengthSq() < 1e-6) return false; v1.normalize();
    const ox = P.x + v1.x * 0.7, oz = P.z + v1.z * 0.7, oy = P.y - 0.42;
    if (!col.ray(ox, oy, oz, -v1.x, 0, -v1.z, 0.9, hx)) return false;
    const n = hx.n; if (n.y < 0.02 && !(n.y > -0.01) || n.y > 0.8 || n.dot(v1) < 0.45) return false;
    if (n.y < 0.05) { if (!col.ray(ox + v1.x * 2, P.y - 2, oz + v1.z * 2, -v1.x, 0, -v1.z, 3.5, hy) || hy.n.y < 0.05) return false; } // a plain wall, not a ramp
    const p0 = this.outP.clone(), q0 = this.outQ.clone(), sg = V.dot(this.F) >= 0 ? 1 : -1;
    P.copy(hx.p).addScaledVector(n, 0.005); this.U.copy(n);
    v2.copy(UP).negate().addScaledVector(n, n.y).normalize(); // straight down the wall
    const lat = v3.crossVectors(v1, UP), l = V.dot(lat);
    V.copy(v2).multiplyScalar(Math.max(2.6, this.speed * 0.9)).addScaledVector(lat, l * 0.6); this.F.copy(v2).multiplyScalar(sg); this.basis();
    this.soften(p0, q0); this.mode = 'ground'; this.nAcc = 0; this.dropT = 0; this.compress = 0.5; this.emit('dropin', {}); return true;
  }

  obstacle(inp, dt) {
    const { P, V, U, col, assist: A } = this, sp = V.length(); if (sp < 0.15) return false;
    const d = v1.copy(V).divideScalar(sp), len = 0.4 + sp * dt;
    if (!col.ray(P.x + U.x * 0.1, P.y + U.y * 0.1, P.z + U.z * 0.1, d.x, d.y, d.z, len, hx)) return false;
    const fn = hx.f; if (fn.dot(U) > 0.45 || fn.dot(d) > -0.2) return false;
    const ix = hx.p.x + d.x * 0.09, iy = hx.p.y + d.y * 0.09, iz = hx.p.z + d.z * 0.09;
    let step = 9; if (col.ray(ix + U.x * 0.6, iy + U.y * 0.6, iz + U.z * 0.6, -U.x, -U.y, -U.z, 0.75, hy) && hy.n.dot(U) > 0.75) step = v2.copy(hy.p).sub(P).dot(U);
    if (step < 0.03) return false;
    if (step < 0.32 && step >= 0.03 && A !== ASSIST.hard && sp > 0.8 && U.y > 0.8) { // lift the front wheels and roll up it
      this.kerb = { h: step, s: 0, len: hx.t + 0.3, y: 0, u: U.clone(), f: this.F.clone(), v: Math.min(0.5, step * 1.35) }; this.pushT = -1; this.emit('kerb', { h: step }); this.kerbStep(inp, dt); return true;
    }
    if (step < 0.06) { P.addScaledVector(U, step); return false; }
    return this.hitWall(fn, sp, 'Wall');
  }
  // Weight back, front wheels up, back wheels follow: the board climbs the kerb while the legs fold so the body stays level
  kerbStep(inp, dt) {
    const k = this.kerb, { P, V } = this, sp = V.length(); if (sp < 0.5) V.setLength(0.5); k.s += Math.max(sp, 0.5) * dt; const p = clamp(k.s / k.len, 0, 1), e = p * p * (3 - 2 * p), y = k.h * e, dy = y - k.y; k.y = y;
    P.addScaledVector(V, dt).addScaledVector(k.u, dy); this.bd.h = Math.max(LEG.min, this.bd.h - dy * 0.75); V.multiplyScalar(1 - k.v * dt * Math.max(sp, 0.5) / k.len);
    q1.setFromAxisAngle(this.R, Math.sin(Math.PI * p) * Math.min(0.32, k.h * 1.7) * this.ts); this.F.copy(k.f).applyQuaternion(q1); this.U.copy(k.u).applyQuaternion(q1); this.R.crossVectors(this.F, this.U).normalize(); this.airT = 0; this.nAcc = 0;
    if (this.bodyHit(false)) return; if (p >= 1) { this.U.copy(k.u); this.F.copy(k.f); this.basis(); this.kerb = null; this.compress = Math.max(this.compress, 0.3); this.emit('bump', { v: 1.6 }); this.follow(inp, dt); }
  }
  hitWall(n, sp, why) {
    const V = this.V, vn = -V.dot(n); if (vn <= 0) return false;
    if (vn > this.assist.wall) { this.bail(why, vn, n); return true; }
    V.addScaledVector(n, vn * 1.25); if (vn > 1) { this.emit('bonk', { v: vn }); this.compress = Math.max(this.compress, 0.3); }
    if (this.mode === 'ground') { V.addScaledVector(this.U, -V.dot(this.U)); const s = V.length(); if (s > 0.6 && vn < sp * 0.9) { const p0 = this.outP.clone(), q0 = this.outQ.clone(); this.F.copy(V).multiplyScalar(this.ts / s); this.basis(); this.soften(p0, q0); } }
    this.visV.addScaledVector(n, -Math.min(7.5, vn * 1.25) * 0.85); return false; // the board stops, you are still arriving
  }
  crossRail(p0) { // rolling straight into a rail trips you
    const P = this.P;
    for (const i of this.rails.near(P.x, P.z)) {
      const s = this.rails.segs[i]; if (s.r.kind !== 'rail') continue;
      const ax = s.a.x, az = s.a.z, bx = s.b.x - ax, bz = s.b.z - az, c0 = bx * (p0.z - az) - bz * (p0.x - ax), c1 = bx * (P.z - az) - bz * (P.x - ax);
      if (c0 * c1 > 0 || c0 === c1) continue;
      const l2 = bx * bx + bz * bz, t = ((P.x - ax) * bx + (P.z - az) * bz) / l2; if (t < -0.02 || t > 1.02) continue;
      const h = s.a.y + (s.b.y - s.a.y) * t - P.y; if (h < 0.08 || h > 1.5) continue; if (this.hip && h < 0.25 + this.hipY * 0.9) { this.hip.over = true; continue; }
      const n = v1.set(-bz, 0, bx).normalize().clone(), sd = Math.abs(c1) / Math.sqrt(l2); if (n.dot(this.V) > 0) n.negate();
      P.addScaledVector(n, sd + 0.02); /* stay on this side, keep sliding along it */ if (this.hitWall(n, this.speed, 'Clotheslined')) return true; return false;
    }
    return false;
  }
  bodyHit(air) {
    const { P, U, V, col } = this; let done = false; const up = this.hip ? this.hipY * 0.8 : 0;
    const hs = air ? AIRS : GRS;
    for (let k = 0; k < hs.length && !done; k++) {
      const h = hs[k][0] + up, r = hs[k][1]; let bd = 0, bn = null, by = 0;
      col.sphere(P.x + U.x * h, P.y + U.y * h, P.z + U.z * h, r, (d, x, y, z, s, px, py) => { if (s === SURF.STAIRS) return; if (x * U.x + y * U.y + z * U.z > 0.5 || y > 0.75) return; if (d > bd) { bd = d; bn = [x, y, z]; by = py; } });
      if (!bn) continue;
      v3.set(bn[0], bn[1], bn[2]); // undersides (tables, overhangs) push sideways, never down into the floor
      if (v3.y < 0) { const h = Math.hypot(v3.x, v3.z); if (h < 0.25) { if (V.y > 0) V.y = 0; continue; } v3.y = 0; v3.divideScalar(h); }
      const vn = -V.dot(v3);
      if (air && k === 0 && by - P.y < 0.3 && vn > 0 && this.assist !== ASSIST.hard && v3.y > -0.2) { // forgive a clipped edge: lift onto it
        const lift = 0.3; if (col.ray(P.x - v3.x * 0.32, P.y + lift + 0.2, P.z - v3.z * 0.32, 0, -1, 0, lift + 0.4, hy) && hy.p.y - P.y < lift && hy.n.y > 0.7) { this.eased = true; this.visOff.y -= Math.max(0, hy.p.y + 0.03 - P.y); P.y = Math.max(P.y, hy.p.y + 0.03); V.y = Math.max(V.y, 0.4); continue; }
      }
      P.addScaledVector(v3, bd + 0.001);
      if (vn > 0) { if (vn > (air ? this.assist.clip : this.assist.wall)) { this.bail(air ? 'Clipped it' : 'Wall', vn, v3.clone()); done = true; } else { V.addScaledVector(v3, vn * 1.1); this.visV.addScaledVector(v3, -Math.min(7.5, vn * 1.1) * 0.85); if (vn > 1.2) this.emit('bonk', { v: vn }); } }
    }
    return done;
  }

  doManual(inp, dt) {
    const m = inp.manual && this.speed > 1.2 && this.U.y > 0.8 ? inp.manual : 0;
    if (m && !this.manual) { this.manual = m; this.manT = 0; this.bal = (Math.random() - 0.5) * 0.1; this.balV = 0; this.pushT = -1; this.emit('manual', { nose: m < 0, sw: this.ts < 0 }); }
    if (!this.manual) return;
    this.manT += dt;
    if (!m) { this.manual = 0; this.emit('manualEnd', { t: this.manT }); return; }
    this.manual = m;
    if (this.balance(-inp.sy, dt)) { this.manual = 0; this.emit('manualEnd', { t: this.manT, lost: true }); inp.manualLock = true; }
  }
  balance(ctrl, dt) { // an inverted pendulum you nudge with the stick
    const k = this.assist.balance; if (!k) { this.bal = Math.sin((this.manT + (this.gr ? this.gr.t : 0)) * 3.1) * 0.22; return false; }
    const t = this.gr ? this.gr.t : this.manT; this.balV += (this.bal * 5.5 * k + Math.sin(t * 2.3 + this.P.x) * 0.9 * k - ctrl * 7.5) * dt; this.balV *= Math.exp(-1.6 * dt); this.bal += this.balV * dt; return Math.abs(this.bal) > 1;
  }

  // ---------- flying ----------
  air(inp, dt) {
    const T = TUNE, { P, V, U, F, assist: A } = this;
    this.airT += dt; this.crouch = damp(this.crouch, 0, 8, dt);
    V.y -= T.g * dt; P.addScaledVector(V, dt); P.y += this.bd.air(this, dt); this.airMax = Math.max(this.airMax, P.y);
    if ((this.predT -= dt) <= 0) { this.predict(); this.predT = 0.04; } else this.land.t -= dt;
    const L = this.land, tl = L.hit ? Math.max(0, L.t) : 3, ry = inp.ry ?? inp.sy;
    // board flip
    const f = this.flip; if (f) { if (!(inp.hold && Math.abs(f.d.flip) === 1 && f.p > 0.44 && f.p < 0.6 && this.railT > 0 && tl > 0.14)) f.t += dt, f.p = Math.min(1, f.p + dt * Math.max(1 / f.dur, Math.min(5.5, (1 - f.p) / Math.max(0.02, tl - 0.07)))); // thumb kept down over a rail: hold it upside down for a darkslide
      if (f.p >= 1) this.catchFlip(); }
    // grabs: keep a thumb down in the air
    if (inp.hold && this.airT > 0.14 && this.holdT > 0.13 && !this.flip && tl > 0.16 && !this.body && (this.airTotal > 0.5 || this.vert)) { const g = grabFor(inp.hx, inp.hy); if (this.grab !== g) { this.grab = g; this.emit('grab', { g: GRABS[g] }); this.grabT = 0; } this.grabT += dt; }
    else if (this.grab >= 0 && (!inp.hold || tl < 0.16)) { if (this.assist === ASSIST.hard && inp.hold && tl < 0.03) { this.bail('Held on too long', 4); return; } if (!inp.hold || tl < 0.16) { this.emit('grabEnd', { g: GRABS[this.grab], t: this.grabT }); this.grab = -1; } }
    // body flips on big airs: fresh push up or pull down
    if (!this.body && this.stickFresh && Math.abs(ry) > 0.8 && Math.abs(inp.sx) < 0.5 && tl > 0.75 && !this.hopping) { this.body = { dir: ry > 0 ? -1 : 1, t: 0, dur: clamp(tl - 0.22, 0.6, 1.05), a: 0 }; this.stickFresh = false; }
    if (this.body) { const b = this.body; b.t += dt; const p = Math.min(1, b.t / b.dur); b.a = (p * p * (3 - 2 * p)) * Math.PI * 2 * b.dir * this.ts; if (p >= 1) { this.emit('bodyflip', { front: b.dir < 0 }); this.body = null; } }
    // spin
    const sx = Math.abs(inp.sx) > 0.4 && !this.body && !this.carried(inp.sx) ? inp.sx : 0, big = this.vert || this.airTotal > 1.1; let err = 0, have = false;
    v1.copy(V); v1.y -= T.g * tl * (L.hit ? 1 : 0); v1.addScaledVector(L.n, -v1.dot(L.n));
    if (L.hit && v1.lengthSq() > 0.25) { v1.normalize(); v2.copy(v1).addScaledVector(U, -v1.dot(U)); if (v2.lengthSq() > 0.04) { v2.normalize(); let a = Math.atan2(v3.crossVectors(F, v2).dot(U), F.dot(v2)); if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI; err = a; have = true; } }
    const yr0 = this.yawRate, lock = have && A.autoAlign > 0 && (tl < 0.3 && Math.abs(err) < 1.1 * A.autoAlign || !sx);
    if (lock) { const w = !sx || A.autoAlign === 1 ? clamp(err / Math.max(0.07, Math.min(tl * 0.6, 0.25)), -9, 9) * A.autoAlign : this.yawRate; this.yawRate = damp(this.yawRate, w, tl < 0.3 ? 26 : sx ? 0 : 7, dt); }
    else this.yawRate = damp(this.yawRate, -sx * (big ? T.spinVert : T.spin) * (0.95 + 0.72 * (this.wound || 0)), sx ? 9 : 3, dt);
    { const m = 72 * dt, d = clamp(this.yawRate - yr0, -m, m); this.yawRate = yr0 + d; } // a body has inertia
    if (this.hopping && !sx) this.yawRate = damp(this.yawRate, 0, 10, dt);
    q1.setFromAxisAngle(U, this.yawRate * dt); F.applyQuaternion(q1); this.spinAcc += this.yawRate * dt;
    // tilt toward the landing surface
    v2.copy(L.hit ? L.n : UP); if (this.vert && tl > 0.35) v2.lerp(UP, 0.12).normalize();
    const c = clamp(U.dot(v2), -1, 1); if (c < 0.99999) { const ang = Math.acos(c), rate = ang / Math.max(0.06, (tl - 0.05) * 0.55); v3.crossVectors(U, v2); if (v3.lengthSq() < 1e-8) v3.copy(this.R); v3.normalize(); q1.setFromAxisAngle(v3, Math.min(ang, Math.max(rate, 0.4) * dt)); U.applyQuaternion(q1); F.applyQuaternion(q1); }
    this.basis();
    if (this.tryGrind(inp, dt)) return;
    if (this.touch(inp)) return;
    this.bodyHit(true);
  }
  catchFlip() { const f = this.flip; this.boardYaw = (this.boardYaw + f.d.shove) % 2; this.flip = null; this.boardRoll = 0; if (!f.d.quiet) this.emit('catch', { d: f.d, late: f.late }); }

  // Where the wheels come down with the legs back out, or sooner if something higher is under the lifted board
  predict() {
    const L = this.land, tk = this.bd.tk; this.trace(L, -tk); if (tk < 0.04) return; const M = this.land2 || (this.land2 = { t: 9, p: new Vector3(), n: new Vector3(0, 1, 0), hit: false }); this.trace(M, 0);
    if (M.hit && (!L.hit || M.p.y > L.p.y + 0.07)) { L.hit = true; L.t = Math.max(0, M.t - 0.03); L.p.copy(M.p); L.n.copy(M.n); L.surf = M.surf; }
  }
  trace(L, dy0) {
    const { P, V, col } = this, g = TUNE.g; let x = P.x + this.U.x * 0.06, y = P.y + this.U.y * 0.06 + dy0, z = P.z + this.U.z * 0.06, vy = V.y, t = 0; const h = 0.045;
    L.hit = false; L.t = 9;
    for (let i = 0; i < 70; i++) {
      const dx = V.x * h, dy = vy * h - 0.5 * g * h * h, dz = V.z * h, l = Math.hypot(dx, dy, dz) || 1e-6;
      if (col.ray(x, y, z, dx / l, dy / l, dz / l, l, hx) && (hx.n.y > 0.3 || this.vert && hx.n.dot(this.vertN) > 0.5)) { L.hit = true; L.t = t + h * hx.t / l; L.p.copy(hx.p); L.n.copy(hx.n); L.surf = hx.surf; if (hx.surf === SURF.STAIRS) L.n.lerp(UP, 0.4).normalize(); return; }
      x += dx; y += dy; z += dz; vy -= g * h; t += h; if (y < -8) return;
    }
  }

  touch(inp) {
    const { P, V, U, col, prevP: Q } = this; let hit = false;
    const ox = Q.x + U.x * 0.3, oy = Q.y + U.y * 0.3, oz = Q.z + U.z * 0.3; let dx = P.x - U.x * 0.005 - ox, dy = P.y - U.y * 0.005 - oy, dz = P.z - U.z * 0.005 - oz, l = Math.hypot(dx, dy, dz);
    if (col.ray(ox, oy, oz, dx / l, dy / l, dz / l, l, hc) && V.dot(hc.f) < 0.05) hit = true;
    if (!hit && col.ray(Q.x, Q.y + 0.3, Q.z, 0, -1, 0, Q.y + 0.3 - P.y + 0.005, hc) && V.dot(hc.f) < 0.05 && hc.n.y > 0.5) hit = true;
    if (!hit) return false;
    const n = hc.n;
    if (n.dot(U) < 0.35) { if (n.y < 0.5) { P.copy(Q); return this.hitWall(hc.f, V.length(), 'Wall'); } }
    this.touchdown(n, hc.p, hc.surf, inp); return true;
  }
  touchdown(n, p, surf, inp) {
    const { P, V, U, F, assist: A } = this, vn = -V.dot(n), air = this.airT, p0 = this.outP.clone(), q0 = this.outQ.clone();
    if (this.airT < 0.12 && !this.popped && !this.hopping) { // skipping over a seam
      this.bd.hit(vn * 0.6); P.copy(p); V.addScaledVector(n, vn); U.copy(n); this.basis(); this.soften(p0, q0); this.mode = 'ground'; this.nAcc = 0; this.surf = surf; this.flip = null; return;
    }
    if (this.flip) { if (this.flip.p >= A.flipDone) this.catchFlip(); else { this.flip = null; return this.bail('Missed the catch', Math.max(3, vn)); } }
    if (this.body && this.body.t / this.body.dur < 0.86) return this.bail('Under-rotated', Math.max(5, vn));
    if (this.body) { this.emit('bodyflip', { front: this.body.dir < 0 }); this.body = null; }
    if (vn > A.impact) return this.bail('Too much impact', vn);
    if (U.dot(n) < 0.45) return this.bail('Bad angle', Math.max(4, vn));
    if (this.grab >= 0) { this.emit('grabEnd', { g: GRABS[this.grab], t: this.grabT }); this.grab = -1; }
    this.bd.hit(vn); V.addScaledVector(n, vn); { const s0 = V.length(), k = clamp((0.85 - n.y) * 1.6, 0, 0.85); if (k > 0 && s0 > 1.5) V.setLength(Math.sqrt(s0 * s0 + k * vn * vn)); } /* dropping into a slope, the legs push against the curve and hand the fall back as speed */ const sp = V.length();
    P.copy(p); U.copy(n); F.addScaledVector(U, -F.dot(U)).normalize(); this.R.crossVectors(F, U);
    let slip = 0;
    if (sp > 0.6) {
      v2.copy(V).divideScalar(sp); let a = Math.atan2(v3.crossVectors(F, v2).dot(U), F.dot(v2)); if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI;
      slip = Math.abs(a); if (slip > A.land && sp > 2.2 && !this.hopping) return this.bail('Landed sideways', Math.max(3, sp * 0.5));
      q1.setFromAxisAngle(U, a); F.applyQuaternion(q1); this.basis(); this.yawVis = 0; V.multiplyScalar(1 - 0.25 * slip * slip);
    }
    const clean = slip < 0.2 && vn < A.impact * 0.72; if (surf === SURF.STAIRS) V.multiplyScalar(0.8);
    this.ts = V.dot(F) >= 0 ? 1 : -1; this.compress = clamp(0.28 + vn * 0.085, 0.3, 1); this.impact = vn; this.landT = 0; this.nAcc = 0; this.surf = surf; this.mode = 'ground'; this.pushRest = 0.04; this.landQ = clean ? 'clean' : 'sketchy';
    const spin = this.spinAcc; this.spinAcc = 0;
    this.emit('land', { air, vn, clean, slip, spin: Math.round(Math.abs(spin) / Math.PI), fs: spin * (this.goofy ? -1 : 1) * this.launchTs > 0, popped: this.popped, nollie: this.nollie, sw: this.launchTs < 0, hop: this.hopping, foot: this.plantK, caveman: this.caveman, from: this.launch, at: P.clone(), height: this.airMax - Math.min(this.launchY, P.y), above: this.airMax - this.launchY, vert: this.vert, surf });
    this.soften(p0, q0); this.popped = false; this.hopping = false; this.vert = false; this.yawRate = 0; this.plantK = null; this.caveman = false; if (surf !== undefined) this.boardRoll = 0;
  }

  // ---------- grinding ----------
  tryGrind(inp, dt) {
    const { P, V, assist: A, rails } = this; if (this.airT < 0.07 || this.body) return false;
    const vh = Math.hypot(V.x, V.z); if (vh < 0.9) return false;
    this.railT = (this.railT || 0) - dt; let best = null, bd = 1e9, mag = null, md = 1e9, guide = null;
    for (const i of rails.near(P.x, P.z)) {
      const s = rails.segs[i]; if (s.r.id === this.lastRail && this.sinceRail < 0.4) continue;
      v1.copy(s.b).sub(s.a); const L = v1.length(); v1.divideScalar(L);
      const va = V.dot(v1), hx2 = v1.x * V.x + v1.z * V.z; if (Math.abs(va) < 1) continue;
      let t = (P.x - s.a.x) * v1.x + (P.y - s.a.y) * v1.y + (P.z - s.a.z) * v1.z; const fl = Math.hypot(v1.x, v1.z); t = ((P.x - s.a.x) * v1.x + (P.z - s.a.z) * v1.z) / (fl * fl);
      if (t < -0.12 || t > L + 0.12) continue; const tc = clamp(t, 0, L), qx = s.a.x + v1.x * tc, qy = s.a.y + v1.y * tc, qz = s.a.z + v1.z * tc;
      const lat = Math.hypot(P.x - qx, P.z - qz), dyy = P.y - qy; const cosA = Math.abs(hx2) / (vh * fl);
      if (s.r.kind === 'coping') { if (this.vert && Math.abs(va) < Math.max(1.2, Math.abs(V.y) * 0.8)) continue; if (cosA < 0.45) continue; }
      else if (lat < 0.8 && dyy > -0.3 && dyy < 1.2) this.railT = 0.1;
      if (s.r.kind === 'coping') { /* checked above */ }
      else if (cosA < (A === ASSIST.hard ? 0.72 : 0.5)) continue;
      const rel = V.y - va * v1.y; // vertical speed relative to a sloped rail
      if (lat < A.snap && dyy < 0.06 + A.snap * 0.25 && dyy > -0.2 && rel < 1.4) { const d = lat + Math.abs(dyy); if (d < bd) { bd = d; best = { s, tc, va }; } }
      else if (A.magnet && dyy > -0.35 && s.r.kind !== 'coping' && s.r.name !== 'Terrace wall' && lat < 1.4 && cosA > 0.86 && this.popped) {
        if (va * v1.y < -1.5 && lat < A.magnet * 0.8 && dyy > 0 && dyy < 1.4 && t < L - 0.4 && this.popT > 0.16) { guide = va * v1.y - 4.5 * Math.max(0, dyy - this.bd.tk); this.bd.tuck = 0; if (lat < md) { md = lat; mag = [(P.x - qx) * 5, (P.z - qz) * 5, 0]; } continue; }
        const tt = (rel + Math.sqrt(Math.max(0, rel * rel + 2 * TUNE.g * Math.max(0, dyy)))) / TUNE.g; if (tt < 0.02 || tt > 0.7) continue;
        const ta = t + hx2 / fl * tt; if (ta < -0.3 || ta > L) continue;
        const ex = P.x + V.x * tt - (s.a.x + v1.x * ta), ez = P.z + V.z * tt - (s.a.z + v1.z * ta), el = Math.hypot(ex, ez); if (s.r.low === undefined) s.r.low = this.heightOver(s) < 0.27; if (s.r.low) continue;
        if (el < A.magnet && el < md) { md = el; mag = [ex / tt, ez / tt, dyy]; }
      }
    }
    if (best) return this.lockGrind(best, inp);
    if (guide !== null && guide < V.y) V.y += (guide - V.y) * (1 - Math.exp(-9 * A.magnet * dt)); // ride a descending rail down instead of sailing over it
    if (mag && this.airT > 0.05) { const k = 1 - Math.exp(-9 * dt); V.x -= mag[0] * k; V.z -= mag[1] * k; if (V.y < 1.2 && mag[2] > 0.05) V.y -= 13 * A.magnet * dt; }
    return false;
  }
  heightOver(s) { const mx = (s.a.x + s.b.x) / 2, mz = (s.a.z + s.b.z) / 2, y = (s.a.y + s.b.y) / 2; const o = s.r.out || v4.set(s.b.z - s.a.z, 0, s.a.x - s.b.x).normalize(); return this.col.ray(mx + o.x * 0.3, y + 0.1, mz + o.z * 0.3, 0, -1, 0, 5, hy) ? y - hy.p.y : 5; }
  lockGrind({ s, tc, va }, inp) {
    let dark = false; if (this.flip && inp.hold && Math.abs(this.flip.d.flip) === 1 && this.flip.p > 0.22 && this.flip.p < 0.8) { dark = true; this.boardRoll = Math.sign(this.flip.d.flip); this.flip = null; } // thumb kept down: land it upside down
    if (this.flip) { if (this.flip.p >= this.assist.flipDone * 0.8) this.catchFlip(); else { this.flip = null; this.bail('Landed on the board', 5); return true; } }
    const { P, V, F, U } = this, p0 = this.outP.clone(), q0 = this.outQ.clone(), r = s.r; let sAt = r.cum[s.i] + tc; if (!r.closed) sAt = clamp(sAt, 0.01, r.len - 0.01);
    const t = v1.copy(s.b).sub(s.a).normalize(), dir = va > 0 ? 1 : -1, rel = Math.max(0, -(V.y - va * t.y));
    v2.set(P.x - this.V.x * 0.15 - s.a.x, 0, P.z - this.V.z * 0.15 - s.a.z); // where we came from
    const side = Math.sign(t.z * v2.x - t.x * v2.z) || 1, chest = v3.copy(this.R).multiplyScalar(this.goofy ? -1 : 1), across = v4.set(t.z, 0, -t.x);
    const fs = chest.dot(across) * -side > 0, flat = v5.copy(t).setY(0).normalize(), al = Math.abs(F.dot(flat));
    this.spinName = Math.round(Math.abs(this.spinAcc) / Math.PI * 2) / 2;
    const slide = al < 0.72 || dark; this.gr = { dark, r, s: sAt, dir, v: Math.abs(va) * 0.985, t: 0, dist: 0, kind: null, slide, side, fs, yaw: 0, start: P.clone() };
    this.mode = 'grind'; this.bd.hit(rel); this.sinceRail = 0; this.lastRail = r.id; this.grab = -1; this.bal = (Math.random() - 0.5) * 0.12; this.balV = 0; this.compress = clamp(0.25 + rel * 0.08, 0.25, 0.8); this.vert = false; this.pushT = -1; this.yawRate = 0;
    if (this.grab >= 0) this.grab = -1;
    U.copy(UP).addScaledVector(t, -t.y).normalize(); this.basis(); this.pickGrind(inp, true); this.placeGrind(1); this.soften(p0, q0);
    this.emit('grindStart', { kind: this.gr.kind, name: this.grindName(), rail: r, spin: Math.floor(Math.abs(this.spinAcc) / Math.PI + 0.35), popped: this.popped, vn: rel }); this.spinAcc = 0; this.popped = false; return true;
  }
  grindName() { const g = this.gr, d = GRINDS[g.kind]; if (g.dark) return 'Darkslide'; return (d.slide || g.kind === 'smith' || g.kind === 'feeble' || g.kind === 'crook' ? (g.fs ? 'FS ' : 'BS ') : '') + d.name; }
  pickGrind(inp, first) {
    const g = this.gr, ledge = g.r.kind !== 'rail'; let k = g.kind; if (g.dark && !first) return;
    if (!g.dark && inp.hold && this.holdT > 0.08 && Math.hypot(inp.hx, inp.hy) > 0.45) {
      const o = Math.round(Math.atan2(inp.hx, inp.hy) / (Math.PI / 4)); // 0 up .. +-4 down
      k = o === 0 ? 'nose' : Math.abs(o) === 1 ? 'crook' : Math.abs(o) === 2 ? (ledge ? (o < 0 ? 'noses' : 'tails') : (o < 0 ? 'board' : 'lip')) : Math.abs(o) === 3 ? (o < 0 ? 'smith' : 'feeble') : 'fiveo';
    } else if (first) k = g.slide ? (ledge ? (this.F.dot(v1.set(-(g.r.pts[1].z - g.r.pts[0].z), 0, g.r.pts[1].x - g.r.pts[0].x)) * g.side > 0 ? 'tails' : 'noses') : (this.spinName >= 1.5 ? 'lip' : 'board')) : 'fifty';
    if (k !== g.kind) { g.kind = k; g.since = 0; if (!first) this.emit('grindSwitch', { kind: k, name: this.grindName() }); }
  }
  placeGrind(k) {
    const g = this.gr, d = GRINDS[g.kind], { P, F, U } = this; this.rails.at(g.r, g.s, v1, v2);
    U.copy(UP).addScaledVector(v2, -UP.dot(v2)).normalize(); v3.copy(v2).multiplyScalar(g.dir); // travel direction
    v4.crossVectors(v3, U); // right of travel
    // target facing
    if (d.slide) { const s = F.dot(v4) >= 0 ? 1 : -1; v5.copy(v4).multiplyScalar(s); if (Math.abs(F.dot(v4)) < 0.05) v5.copy(v4); }
    else { const s = F.dot(v3) >= 0 ? 1 : -1, a = d.yaw * (g.side * g.dir > 0 ? 1 : -1) * s; v5.copy(v3).multiplyScalar(s * Math.cos(a)).addScaledVector(v4, Math.sin(a)); }
    const a = Math.atan2(v2.crossVectors(F, v5).dot(U), F.dot(v5)); q1.setFromAxisAngle(U, a * k); F.applyQuaternion(q1); this.basis();
    P.copy(v1); if (d.slide) P.addScaledVector(this.F, -d.off); P.addScaledVector(U, d.slide ? -0.062 : -0.028);
  }
  grind(inp, dt) {
    const g = this.gr, r = g.r, T = TUNE; g.t += dt; g.since = (g.since || 0) + dt; this.crouch = damp(this.crouch, inp.hold ? 0.8 : 0.25, 8, dt);
    this.rails.at(r, g.s, v1, v2); const slope = v2.y * g.dir, d = GRINDS[g.kind];
    const mu = (r.kind === 'rail' ? 0.05 : r.surf === SURF.METAL ? 0.06 : 0.085) * (d.slide ? 1.25 : 1) * (this.assist.balance ? 1 : 0.7);
    g.v += (-T.g * slope - T.g * mu * Math.sqrt(1 - slope * slope)) * dt; g.s += g.v * g.dir * dt; g.dist += g.v * dt;
    this.pickGrind(inp); this.balance(this.steer * (d.slide ? 0.6 : 1), dt) && this.assist.balance && (g.fall = true);
    this.placeGrind(1 - Math.exp(-14 * dt)); this.rails.at(r, g.s, v1, v2); this.V.copy(v2).multiplyScalar(g.v * g.dir);
    if (g.fall) return this.bail('Lost balance', 3 + g.v * 0.3);
    if (!r.closed && (g.s <= 0 || g.s >= r.len)) { this.leaveGrind(); this.V.y += 0.7; return; }
    if (g.v < 0.45) { const o = r.out && r.kind !== 'coping' ? r.out : v3.copy(r.out || this.R); this.leaveGrind(); this.V.addScaledVector(o, 1.1); this.V.y += 0.5; }
  }
  leaveGrind() {
    const g = this.gr; this.P.addScaledVector(this.U, 0.07); this.visOff.addScaledVector(this.U, -0.07); this.eased = true; this.emit('grindEnd', { t: g.t, dist: g.dist, rail: g.r, kind: g.kind, dark: g.dark });
    this.gr = null; this.sinceRail = 0; this.ts = this.V.dot(this.F) >= 0 ? 1 : -1; this.goAir(false); this.airT = 0.0; this.popped = false; this.predict(); this.airTotal = this.land.t;
    if (g.dark) this.flip = { id: 'dark', d: { name: '', flip: 0.5 * this.boardRoll, shove: 0, quiet: true, pts: 0 }, t: 0, p: 0, dur: clamp(this.land.t - 0.05, 0.12, 0.3), late: false };
  }

  bail(why, v, n) { if (this.mode === 'bail') return; this.mode = 'bail'; this.bailInfo = { why, v, n }; this.flip = null; this.body = null; this.plant = null; this.hip = null; this.tow = null; this.emit('bail', { why, v }); }
}
Object.defineProperties(Skater.prototype, Object.getOwnPropertyDescriptors(moves));
const GRS = [[0.62, 0.2], [1.15, 0.22]], AIRS = [[0.24, 0.2], [0.85, 0.22], [1.35, 0.2]];
