// Rider physics: fixed-step, renderer-independent. The board rides a C2-smooth surface with an edge-grip model whose
// strength follows the real load on the board (compressions grip, crests go light), ballistic air with three rotation
// axes and a predicted landing, halfpipe airs, curved rail grinds, and butters on the nose or tail.
// Emits events; scoring lives in score.js. No DOM, no three.js.

import { clamp, lerp, damp, smooth, wrapPi, TAU } from './util.js';
import { SURF } from './course.js';

export const STEP = 1 / 120;

export const TUNE = {
  G: 12,
  // ground
  turnMax: 2.7,        // rad/s board yaw rate at low speed
  latMax: 16.5,        // m/s^2 of lateral acceleration the rider asks for at speed
  steerRate: 17,       // 1/s smoothing of steering input
  gripAcc: 26,         // m/s^2 edge hold at 1 g before the board washes out
  skidMu: 0.6, drag: 0.0074, tuckDrag: 0.58,
  pushAcc: 4, pushMax: 6, brakeBase: 6, brakeLin: 0.24, pump: 0.34,
  stickK: 1.9, stickGap: 0.07,
  // jump
  jumpMin: 3.2, jumpMax: 5.7, chargeTime: 0.45, coyote: 0.14, buffer: 0.16,
  // air
  spinMax: 8, flipMax: 6.1, rollMax: 6.6, rotAccel: 10, rotSettle: 9, airDrag: 0.0011,
  crashTilt: 1.08, hardImpact: 20, crashSpeed: 7.5,
  // boost
  boostAcc: 10, boostVmax: 34, boostDrain: 0.28, boostRegen: 0.03,
  // rails and butters
  railMu: 0.03, railDrag: 0.0035, railSpin: 5.4, magnet: 10,
  pressMax: 2.6, pressSpin: 5.2,
  crashTime: 1.05,
};

export const GRABS = [null, 'Indy', 'Mute', 'Melon', 'Stalefish', 'Nose Grab', 'Tail Grab', 'Method', 'Japan'];

const SURFACE = [];
SURFACE[SURF.PISTE] = { mu: 0.036, grip: 11, drag: 0.0012 };
SURFACE[SURF.POWDER] = { mu: 0.05, grip: 8.8, drag: 0.0052 };
SURFACE[SURF.PARK] = { mu: 0.028, grip: 11.5, drag: 0 };
SURFACE[SURF.ICE] = { mu: 0.008, grip: 2, drag: 0 };
SURFACE[SURF.ROCK] = { mu: 0.42, grip: 9, drag: 0 };

const NOSE = [1, 2, 5, 7, 8];   // grab directions that press the nose on snow or steel; the rest press the tail
const S = { h: 0, gx: 0, gz: 0 };

function basisQuat(fx, fy, fz, nx, ny, nz, q) {
  // columns: right = f x n, up = n, back = -f
  const rx = fy * nz - fz * ny, ry = fz * nx - fx * nz, rz = fx * ny - fy * nx;
  const m00 = rx, m10 = ry, m20 = rz, m01 = nx, m11 = ny, m21 = nz, m02 = -fx, m12 = -fy, m22 = -fz;
  const tr = m00 + m11 + m22;
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2;
    q.w = s / 4; q.x = (m21 - m12) / s; q.y = (m02 - m20) / s; q.z = (m10 - m01) / s;
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    q.w = (m21 - m12) / s; q.x = s / 4; q.y = (m01 + m10) / s; q.z = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    q.w = (m02 - m20) / s; q.x = (m01 + m10) / s; q.y = s / 4; q.z = (m12 + m21) / s;
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
    q.w = (m10 - m01) / s; q.x = (m02 + m20) / s; q.y = (m12 + m21) / s; q.z = s / 4;
  }
  return q;
}
function qMulAxis(q, axis, ang) {
  // q = q * R(axis, ang), axis 0=x 1=y 2=z
  const h = ang * 0.5, s = Math.sin(h), c = Math.cos(h);
  const { x, y, z, w } = q;
  if (axis === 0) { q.x = x * c + w * s; q.y = y * c + z * s; q.z = z * c - y * s; q.w = w * c - x * s; }
  else if (axis === 1) { q.x = x * c - z * s; q.y = y * c + w * s; q.z = z * c + x * s; q.w = w * c - y * s; }
  else { q.x = x * c + y * s; q.y = y * c - x * s; q.z = z * c + w * s; q.w = w * c - z * s; }
  return q;
}

export class Rider {
  constructor(course) {
    this.course = course;
    this.pos = { x: 0, y: 0, z: 0 }; this.vel = { x: 0, y: 0, z: 0 }; this.n = { x: 0, y: 1, z: 0 };
    this.quat = { x: 0, y: 0, z: 0, w: 1 };
    this.pred = { t: 0, gx: 0, gz: 0, x: 0, z: 0 };
    this.events = [];
    this.reset(3);
  }

  reset(d = 3) {
    Object.assign(this.pos, this.course.spawn(d));
    this.vel.x = this.vel.y = this.vel.z = 0;
    this.mode = 'ground'; this.yaw = 0; this.sw = 1; this.steerSm = 0; this.holding = d < 12;
    this.charge = 0; this.jumpHeld = false; this.coyote = 0; this.jumpBuf = 0; this.load = TUNE.G;
    this.frameYaw = 0; this.spin = 0; this.flip = 0; this.roll = 0; this.wSpin = 0; this.wFlip = 0; this.wRoll = 0;
    this.spin0 = 0; this.flip0 = 0; this.roll0 = 0; this.flipT = 0; this.rollT = 0; this.spinLock = 0; this.flipLock = 0;
    this.airTime = 0; this.airTop = 0; this.grab = 0; this.grabT = 0; this.grabs = []; this.swTake = 1; this.pipeAir = false; this.takeoffD = d;
    this.press = 0; this.pressT = 0; this.pressYaw = 0; this.pressCool = 0; this.pressVis = 0;
    this.rail = null; this.railS = 0; this.railI = 0; this.railDir = 1; this.railSpeed = 0; this.railYaw = 0; this.railTime = 0;
    this.railCool = 0; this.railQ = 0; this.railPts = 0; this.railSwaps = 0; this.railPress = 0; this.railT = [0, 0, -1];
    this.crashT = 0; this.crashSpin = 0; this.landT = 0; this.boost = 0.6; this.boosting = false; this.clock = 0;
    this.runTime = 0; this.started = false; this.finished = false; this.finishTime = 0;
    this.speed = 0; this.turnRate = 0; this.lean = 0; this.carve = 0; this.skid = 0; this.tuck = 0; this.compress = 0; this.brake = 0;
    this.surf = 0; this.prevTravelYaw = 0; this.height = 0; this.pumping = 0;
    this.events.length = 0;
    this.course.sample(this.pos.x, this.pos.z, S);
    this.setNormal(); this.updateQuat();
  }

  emit(type, data) { this.events.push(Object.assign({ type }, data)); }
  setNormal() { const il = 1 / Math.hypot(S.gx, 1, S.gz); this.n.x = -S.gx * il; this.n.y = il; this.n.z = -S.gz * il; }
  get d() { return -this.pos.z; }

  /** Advance one fixed step. inp: { steer, pitch, roll, jump, boost, brake, grab } */
  step(inp, dt = STEP) {
    this.clock += dt;
    this.railCool = Math.max(0, this.railCool - dt); this.landT = Math.max(0, this.landT - dt);
    this.pressCool = Math.max(0, this.pressCool - dt); this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    this.compress = damp(this.compress, 0, 6.5, dt); this.pumping = damp(this.pumping, 0, 8, dt);
    if (this.started && !this.finished && this.mode !== 'buried') this.runTime += dt;
    const wasBoost = this.boosting;
    this.boosting = false;
    if (this.mode === 'ground') this.stepGround(inp, dt);
    else if (this.mode === 'air') this.stepAir(inp, dt);
    else if (this.mode === 'rail') this.stepRail(inp, dt);
    else if (this.mode === 'crash') this.stepCrash(inp, dt);
    else this.stepBuried(dt);
    if (this.boosting && !wasBoost) this.emit('boost');
    if (!this.boosting) this.boost = Math.min(1, this.boost + TUNE.boostRegen * dt);
    this.jumpHeld = !!inp.jump;
    this.pressVis = damp(this.pressVis, this.press, 12, dt);
    if (this.mode !== 'buried') this.collide(dt);
    if (!this.finished && this.started && -this.pos.z > this.course.FINISH && this.mode !== 'buried') {
      this.finished = true; this.finishTime = this.runTime; this.emit('finish', { time: this.runTime });
    }
    this.speed = Math.hypot(this.vel.x, this.vel.y, this.vel.z);
    this.updateQuat();
  }

  /* ------------------------------------------------------------ ground */
  stepGround(inp, dt) {
    const T = TUNE, p = this.pos, v = this.vel, c = this.course;
    c.sample(p.x, p.z, S); this.setNormal();
    let nx = this.n.x, ny = this.n.y, nz = this.n.z;
    const surfId = c.surfaceAt(p.x, p.z), sf = SURFACE[surfId];
    this.surf = surfId;
    const fwd = inp.pitch < -0.3, charging = !!inp.jump;
    let brake = clamp(Math.max(inp.brake || 0, inp.pitch > 0.25 ? inp.pitch : 0), 0, 1);
    if (this.holding) {
      if (fwd || inp.boost || inp.jump || Math.abs(inp.steer) > 0.5) this.holding = false;
      else { v.x = v.y = v.z = 0; this.steerSm = 0; this.tuck = damp(this.tuck, 0, 8, dt); return; }
    }

    // keep velocity in the surface
    let vn = v.x * nx + v.y * ny + v.z * nz;
    v.x -= nx * vn; v.y -= ny * vn; v.z -= nz * vn;
    let s = Math.hypot(v.x, v.y, v.z);
    const load = clamp(this.load / T.G, 0.25, 2.6);

    /* butter: hold a grab direction on the snow to lift the nose or tail, steer to spin the board under you */
    const wantPress = inp.grab && !charging && s > 3 && this.landT < 0.18 && this.pressCool <= 0 && !this.finished;
    if (!this.press && wantPress) { this.press = NOSE.includes(inp.grab) ? 1 : -1; this.pressT = 0; this.pressYaw = 0; this.emit('press', {}); }
    if (this.press) {
      this.pressT += dt;
      if (!inp.grab || charging || this.pressT > T.pressMax || s < 2.2) this.endPress();
      else brake = 0;
    }

    // steer: turn the board about the surface normal, so steep walls and pipe transitions feel the same as flat snow
    this.steerSm = damp(this.steerSm, inp.steer, T.steerRate, dt);
    const wmax = this.press ? T.pressSpin : Math.min(T.turnMax, (T.latMax * clamp(0.55 + 0.45 * load, 0.6, 1.5)) / Math.max(s, 2.5)) * (charging ? 0.82 : 1);
    const dth = -this.steerSm * wmax * dt;
    let fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), fy = -(fx * nx + fz * nz) / ny, il = 1 / Math.hypot(fx, fy, fz);
    fx *= il; fy *= il; fz *= il;
    if (dth) {
      const ct = Math.cos(dth), st = Math.sin(dth), cx = ny * fz - nz * fy, cy = nz * fx - nx * fz, cz = nx * fy - ny * fx;
      fx = fx * ct + cx * st; fy = fy * ct + cy * st; fz = fz * ct + cz * st;
      this.yaw += wrapPi(Math.atan2(-fx, -fz) - this.yaw);
    }
    if (this.press) this.pressYaw += dth;
    if (s > 1 && !this.press && (v.x * fx + v.y * fy + v.z * fz) * this.sw < -0.25 * s) this.sw = -this.sw;
    const ex = fx * this.sw, ey = fy * this.sw, ez = fz * this.sw;
    const lx = ny * ez - nz * ey, ly = nz * ex - nx * ez, lz = nx * ey - ny * ex; // left of travel

    let skid = 0;
    if (s > 0.05 && !this.press) {
      const alpha = Math.atan2((v.x * lx + v.y * ly + v.z * lz) / s, (v.x * ex + v.y * ey + v.z * ez) / s);
      // heading relaxes toward travel when hands-off, and hard just after landing
      const kh = this.landT > 0 ? 11 : Math.abs(inp.steer) < 0.1 ? 1.6 : 0, dyaw = alpha * (1 - Math.exp(-kh * dt));
      this.yaw += dyaw;
      // edge grip turns travel toward the board without costing speed, up to what the load can hold
      const grip = sf.grip * (this.landT > 0 ? 0.4 : 1) * clamp(0.4 + 0.6 * load, 0.4, 1.5);
      let a2 = dyaw + (alpha - dyaw) * Math.exp(-grip * dt);
      const maxd = (T.gripAcc * clamp(load, 0.4, 1.8) * dt) / Math.max(s, 1);
      a2 = alpha + clamp(a2 - alpha, -maxd, maxd);
      skid = Math.abs(Math.sin(a2 - dyaw));
      s = Math.max(0, s - T.skidMu * T.G * Math.max(ny, 0.5) * skid * dt);
      const ca = Math.cos(a2), sa = Math.sin(a2);
      v.x = (ex * ca + lx * sa) * s; v.y = (ey * ca + ly * sa) * s; v.z = (ez * ca + lz * sa) * s;
    }

    // gravity along the slope: the board runs along its length, the edge holds the rest up to its limit
    const gtx = T.G * ny * nx, gty = -T.G + T.G * ny * ny, gtz = T.G * ny * nz;
    if (this.press) { v.x += gtx * dt; v.y += gty * dt; v.z += gtz * dt; }
    else {
      const ga = gtx * ex + gty * ey + gtz * ez, gl = gtx * lx + gty * ly + gtz * lz;
      const hold = T.skidMu * this.load * (sf.grip > 5 ? 0.9 : 0.15), gs = Math.sign(gl) * Math.max(0, Math.abs(gl) - hold);
      v.x += (ex * ga + lx * gs) * dt; v.y += (ey * ga + ly * gs) * dt; v.z += (ez * ga + lz * gs) * dt;
    }
    s = Math.hypot(v.x, v.y, v.z);

    // resistances
    this.tuck = damp(this.tuck, fwd || charging || inp.boost ? 1 : 0, 9, dt);
    const dragMul = lerp(1, T.tuckDrag, this.tuck) * (1 + brake * 0.4);
    let dec = sf.mu * this.load + (T.drag * dragMul + sf.drag) * s * s + brake * (T.brakeBase + T.brakeLin * s) + (this.press ? 0.5 : 0);
    if (this.finished) dec += 2.4 + 0.12 * s;
    if (s > 1e-4) { const s2 = Math.max(0, s - dec * dt); v.x *= s2 / s; v.y *= s2 / s; v.z *= s2 / s; s = s2; }
    // thrust: push off when slow, pump compressions while crouched, boost when asked
    let thr = 0;
    if (fwd && s < T.pushMax && !this.finished) thr += T.pushAcc * (1 - s / T.pushMax);
    if ((charging || fwd) && load > 1.12 && s > 5 && s < 30 && !this.finished) { const k = Math.min(1.1, load - 1.12); thr += T.pump * T.G * k; this.pumping = Math.min(1, k * 2); }
    if (inp.boost && this.boost > 0.02 && !this.finished) {
      this.boosting = true; this.boost = Math.max(0, this.boost - T.boostDrain * dt);
      thr += T.boostAcc * clamp((T.boostVmax - s) / 6, 0, 1);
    }
    if (thr > 0) {
      const inv = s > 2 ? 1 / s : 0;
      v.x += (inv ? v.x * inv : ex) * thr * dt; v.y += (inv ? v.y * inv : ey) * thr * dt; v.z += (inv ? v.z * inv : ez) * thr * dt;
    }
    if (s < 0.25 && thr === 0 && Math.hypot(S.gx, S.gz) < sf.mu + 0.05) v.x = v.y = v.z = 0;
    if (!this.started && (s > 1.5 || -p.z > 12)) this.started = true;

    // jump: release to pop, with a short buffer so a press just before touchdown still counts
    if (charging) this.charge = Math.min(1, this.charge + dt / T.chargeTime);
    const released = (this.jumpHeld && !inp.jump) || (this.jumpBuf > 0 && !inp.jump);
    this.brake = brake; this.skid = clamp(skid * clamp(s / 6, 0, 1) + brake * clamp(s / 4, 0, 1), 0, 1);
    if (released) {
      if (this.jumpBuf > 0) { this.charge = Math.max(this.charge, 0.35); this.jumpBuf = 0; }
      this.jumpOff(nx, ny, nz); this.takeoff(inp, true); this.integrateAir(dt); return;
    }
    if (!charging) this.charge = 0;

    // move, then resolve against the surface; the normal correction tells us the load on the board
    p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt;
    c.sample(p.x, p.z, S); this.setNormal();
    nx = this.n.x; ny = this.n.y; nz = this.n.z;
    const gap = p.y - S.h;
    vn = v.x * nx + v.y * ny + v.z * nz;
    this.load = damp(this.load, clamp(T.G * ny - vn / dt, 0, 45), 22, dt);
    if (gap <= 0) {
      p.y = S.h;
      if (vn < 0) { v.x -= nx * vn; v.y -= ny * vn; v.z -= nz * vn; if (vn < -0.6) this.compress = Math.max(this.compress, Math.min(0.7, -vn * 0.12)); }
    } else if (vn <= T.stickK * T.G * ny * dt + 0.015 && gap < T.stickGap) {
      p.y = S.h; v.x -= nx * vn; v.y -= ny * vn; v.z -= nz * vn;
    } else { if (this.press) this.endPress(); this.takeoff(inp, false); return; }
    this.height = 0;
    this.compress = Math.max(this.compress, clamp((load - 1.25) * 0.4, 0, 0.6));

    // visual / audio outputs
    const ty = s > 1 ? Math.atan2(-v.x, -v.z) : this.prevTravelYaw, w = wrapPi(ty - this.prevTravelYaw) / dt;
    this.prevTravelYaw = ty;
    this.turnRate = damp(this.turnRate, clamp(w, -4, 4), 10, dt);
    this.lean = clamp(Math.atan((s * this.turnRate) / T.G) * 0.95, -0.95, 0.95);
    this.carve = clamp((Math.abs(s * this.turnRate) / 14) * clamp(s / 5, 0, 1), 0, 1);
    this.steerToRail(dt, true);
    this.tryRail();
  }

  endPress() {
    const half = Math.round(Math.abs(this.pressYaw) / Math.PI), t = this.pressT;
    if (t > 0.35) {
      const pts = 70 * t + 90 * half + 30 * half * half;
      this.emit('trick', { name: (this.press > 0 ? 'Nose Press' : 'Tail Press') + (half ? ' ' + half * 180 : ''), points: Math.round(pts), kind: 'press', keep: 1 });
    }
    this.press = 0; this.pressT = 0; this.pressCool = 0.45; this.landT = Math.max(this.landT, 0.25);
    const v = this.vel, dot = -Math.sin(this.yaw) * v.x - Math.cos(this.yaw) * v.z;
    this.sw = dot < 0 ? -1 : 1;
  }

  jumpOff(nx, ny, nz) {
    const J = lerp(TUNE.jumpMin, TUNE.jumpMax, this.charge), v = this.vel;
    const jx = nx * 0.55, jy = ny * 0.55 + 0.45, jz = nz * 0.55, il = J / Math.hypot(jx, jy, jz);
    v.x += jx * il; v.y += jy * il; v.z += jz * il;
    this.emit('jump', { power: this.charge });
  }

  takeoff(inp, jumped) {
    const v = this.vel, n = this.n, c = this.course, p = this.pos;
    // halfpipe: kill the outward drift so the rider comes back down onto the wall instead of the deck
    this.pipeAir = false;
    if (c.pipe && c.pipeFade(-p.z) > 0.4) {
      const u = p.x - c.centerX(-p.z), sg = Math.sign(u);
      if (Math.abs(u) > c.pipe.w * 0.27 && v.x * sg > 0.6 && v.y > 1.2) { const up = Math.hypot(v.y, v.x * 0.55); v.y = up < 7 ? up : 7 + 3.4 * (1 - Math.exp(-(up - 7) / 5)); v.x = -sg * 0.9; this.pipeAir = true; }
    }
    const hs = Math.hypot(v.x, v.z);
    this.frameYaw = this.pipeAir ? this.yaw + (this.sw < 0 ? Math.PI : 0) : hs > 0.5 ? Math.atan2(-v.x, -v.z) : this.yaw + (this.sw < 0 ? Math.PI : 0);
    const sy = Math.sin(this.frameYaw), cy = Math.cos(this.frameYaw);
    this.spin = wrapPi(this.yaw - this.frameYaw);
    this.flip = Math.asin(clamp(n.x * sy + n.z * cy, -1, 1)); this.roll = -Math.asin(clamp(n.x * cy - n.z * sy, -1, 1));
    this.spin0 = Math.round(this.spin / Math.PI) * Math.PI; this.flip0 = this.flip; this.roll0 = this.roll;
    this.flipT = this.flip; this.rollT = 0;
    const wind = jumped ? 0.35 + 0.45 * this.charge : this.jumpHeld || inp.jump ? 0.5 * this.charge : 0, pitch = inp.pitch || 0;
    this.wSpin = -this.steerSm * TUNE.spinMax * wind; this.wFlip = pitch > 0 ? pitch * TUNE.flipMax * wind * 0.8 : 0; this.wRoll = 0;
    // riding off an edge with the stick already held (carving, tucking, braking) must not start a trick by accident:
    // it has to come back to centre first. Forward is the tuck, so it never becomes a front flip on its own.
    this.spinLock = !jumped && Math.abs(inp.steer) > 0.3 ? Math.sign(inp.steer) : 0;
    this.flipLock = pitch < -0.3 ? -1 : !jumped && pitch > 0.3 ? 1 : 0;
    this.enterAir(jumped);
    this.swTake = Math.abs(this.spin) > Math.PI / 2 ? -1 : 1;
    this.coyote = jumped ? 0 : TUNE.coyote;
    if (jumped) this.charge = 0;
  }
  enterAir(jumped) {
    this.mode = 'air'; this.airTime = 0; this.airTop = this.pos.y; this.takeoffD = -this.pos.z; this.grab = 0; this.grabT = 0; this.grabs = [];
    this.carve = 0; this.skid = 0; this.lean = 0; this.turnRate = 0; this.press = 0; this.load = 0; this.jumpedOff = jumped; this.predict();
  }

  /* ------------------------------------------------------------ air */
  /** March the ballistic path to find when, where and onto what slope we land. */
  predict() {
    const p = this.pos, v = this.vel, c = this.course, P = this.pred, h = 0.07, G = TUNE.G;
    let x = p.x, y = p.y, z = p.z, vy = v.y, t = 0;
    for (let i = 0; i < 70; i++) {
      x += v.x * h; z += v.z * h; y += vy * h - 0.5 * G * h * h; vy -= G * h; t += h;
      if (vy > 0 && i < 3) continue;
      c.sample(x, z, S);
      if (y <= S.h) { const over = Math.min(1, (S.h - y) / Math.max(0.05, -vy * h + 0.01)); P.t = Math.max(0, t - over * h); P.gx = S.gx; P.gz = S.gz; P.x = x; P.z = z; return; }
    }
    c.sample(x, z, S); P.t = t; P.gx = S.gx; P.gz = S.gz; P.x = x; P.z = z;
  }

  stepAir(inp, dt) {
    const T = TUNE, v = this.vel;
    this.airTime += dt; this.airTop = Math.max(this.airTop, this.pos.y);
    if (this.coyote > 0) {                                   // late pop just after riding off an edge
      this.coyote -= dt;
      if (inp.jump) this.charge = Math.min(1, this.charge + dt / T.chargeTime);
      if (this.jumpHeld && !inp.jump) { this.jumpOff(0, 1, 0); this.coyote = 0; this.charge = 0; }
    } else if (!inp.jump) { if (this.jumpHeld) this.jumpBuf = T.buffer; this.charge = 0; }
    else this.charge = Math.min(1, this.charge + dt / T.chargeTime);

    if (((this.clock / dt) | 0) % 5 === 0) this.predict(); else this.pred.t = Math.max(0, this.pred.t - dt);
    const P = this.pred;
    // the reference heading follows where we are actually going, so a clean landing is always "board along travel"
    if (Math.hypot(v.x, v.z) > 1.5) this.frameYaw += wrapPi(Math.atan2(-v.x, -v.z) - this.frameYaw) * (1 - Math.exp(-(this.pipeAir ? 3.2 : 6) * dt));
    // ...and the resting tilt is the slope we are about to land on
    const il = 1 / Math.hypot(P.gx, 1, P.gz), sy = Math.sin(this.frameYaw), cy = Math.cos(this.frameYaw);
    const near = smooth(1.6, 0.25, P.t), k = 1 - Math.exp(-(3 + 9 * near) * dt);
    this.flipT += (Math.asin(clamp((-P.gx * sy - P.gz * cy) * il, -1, 1)) - this.flipT) * k;
    this.rollT += (-Math.asin(clamp((-P.gx * cy + P.gz * sy) * il, -1, 1)) - this.rollT) * k;

    if (this.spinLock && (inp.steer * this.spinLock < 0.3 || this.airTime > 0.4)) this.spinLock = 0;
    if (this.flipLock && inp.pitch * this.flipLock < 0.3) this.flipLock = 0;
    const spinIn = this.spinLock ? 0 : -inp.steer, flipIn = this.flipLock ? 0 : inp.pitch, rollIn = -(inp.roll || 0), g2 = this.grab ? 1.1 : 1;
    // hands-off, ease onto the nearest landable angle, timed to arrive just before touchdown
    const settle = (ang, w, target) => damp(w, clamp((target - ang) / clamp(P.t * 0.45, 0.1, 0.26), -5.6, 5.6), T.rotSettle, dt);
    if (Math.abs(spinIn) > 0.15) this.wSpin = damp(this.wSpin, spinIn * T.spinMax * g2, T.rotAccel, dt);
    else this.wSpin = settle(this.spin, this.wSpin, Math.round(this.spin / Math.PI + clamp(this.wSpin, -1.2, 1.2) * 0.22) * Math.PI);
    if (Math.abs(flipIn) > 0.2) this.wFlip = damp(this.wFlip, flipIn * T.flipMax * g2, T.rotAccel, dt);
    else this.wFlip = settle(this.flip, this.wFlip, Math.round((this.flip - this.flipT) / TAU + clamp(this.wFlip, -1, 1) * 0.17) * TAU + this.flipT);
    if (Math.abs(rollIn) > 0.2) this.wRoll = damp(this.wRoll, rollIn * T.rollMax * g2, T.rotAccel, dt);
    else this.wRoll = settle(this.roll, this.wRoll, Math.round((this.roll - this.rollT) / TAU + clamp(this.wRoll, -1, 1) * 0.17) * TAU + this.rollT);
    this.spin += this.wSpin * dt; this.flip += this.wFlip * dt; this.roll += this.wRoll * dt;

    const g = this.airTime > 0.08 ? inp.grab | 0 : 0;
    if (g !== this.grab) { this.grab = g; this.grabT = 0; if (g) this.grabs.push({ id: g, t: 0 }); }
    else if (g) { this.grabT += dt; this.grabs[this.grabs.length - 1].t = this.grabT; }
    this.tuck = damp(this.tuck, g ? 1 : 0.25, 8, dt);
    // a little body-english: enough to nudge a landing, not enough to fly
    if (Math.abs(inp.steer) > 0.2 && !this.pipeAir) { v.x += Math.cos(this.frameYaw) * inp.steer * 2.4 * dt; v.z -= Math.sin(this.frameYaw) * inp.steer * 2.4 * dt; }
    this.steerToRail(dt, false);
    this.integrateAir(dt);
  }

  integrateAir(dt) {
    const T = TUNE, p = this.pos, v = this.vel, c = this.course;
    v.y -= T.G * dt;
    const k = 1 - T.airDrag * Math.hypot(v.x, v.y, v.z) * dt;
    v.x *= k; v.y *= k; v.z *= k;
    p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt;
    if (this.tryRail()) return;
    c.sample(p.x, p.z, S);
    this.height = p.y - S.h;
    if (p.y <= S.h) this.land();
  }

  land() {
    const T = TUNE, p = this.pos, v = this.vel;
    p.y = S.h; this.setNormal();
    const nx = this.n.x, ny = this.n.y, nz = this.n.z;
    // how far the board is from flat on the snow, and from pointing along travel
    const sr = Math.sin(this.roll), cr = Math.cos(this.roll), sf = Math.sin(this.flip), cf = Math.cos(this.flip);
    const ux = -sr * cf, uy = cr * cf, uz = sf, sy = Math.sin(this.frameYaw), cy = Math.cos(this.frameYaw);
    const wx = ux * cy + uz * sy, wz = -ux * sy + uz * cy, tilt = Math.acos(clamp(wx * nx + uy * ny + wz * nz, -1, 1));
    const vn = v.x * nx + v.y * ny + v.z * nz, impact = Math.max(0, -vn);
    if (vn < 0) { v.x -= nx * vn; v.y -= ny * vn; v.z -= nz * vn; }
    const hs = Math.hypot(v.x, v.z), travel = hs > 0.5 ? Math.atan2(-v.x, -v.z) : this.frameYaw;
    const e = Math.abs(wrapPi(this.frameYaw + this.spin - travel)), spinErr = this.pipeAir ? Math.min(e, Math.PI - e) * 0.6 : Math.min(e, Math.PI - e);
    const item = this.airItem(), air = this.airTime, drop = this.airTop - p.y;
    if (tilt > T.crashTilt || impact > T.hardImpact * 1.7) { this.emit('land', { impact, quality: 'crash', air, drop }); this.crash('Bail'); return; }
    let quality = 'clean';
    if (spinErr > 0.9 || tilt > 0.74 || impact > T.hardImpact) quality = 'sketchy';
    else if (spinErr < 0.32 && tilt < 0.36 && air > 0.5) quality = 'perfect';
    const keep = (quality === 'sketchy' ? 0.66 : 1) * (1 - clamp((impact - 9) * 0.006, 0, 0.1));
    v.x *= keep; v.y *= keep; v.z *= keep;
    this.yaw = this.frameYaw + this.spin;
    this.mode = 'ground'; this.landT = 0.28; this.grab = 0; this.prevTravelYaw = travel; this.steerSm *= 0.4;
    this.compress = clamp(impact / 12, 0.12, 1); this.height = 0; this.load = T.G * ny + impact * 6;
    this.sw = Math.abs(wrapPi(this.yaw - travel)) > Math.PI / 2 ? -1 : 1;
    const inPipe = this.pipeAir && this.course.pipeFade(-p.z) > 0.1;
    if (item && inPipe) { item.name = 'Pipe ' + item.name; item.points = Math.round(item.points * 1.15); }
    this.emit('land', { impact, quality, air, item, drop, pipe: inPipe && air > 0.55, dist: -p.z - this.takeoffD });
    this.pipeAir = false;
  }

  /** Summarise the current air as a trick (or null when nothing happened). */
  airItem(live = false) {
    const rnd = live ? (x) => Math.floor(x + 0.2) : Math.round;
    const dS = this.spin - this.spin0, dF = this.flip - this.flip0, dR = this.roll - this.roll0;
    const half = rnd(Math.abs(dS) / Math.PI), flips = rnd(Math.abs(dF) / TAU), rolls = rnd(Math.abs(dR) / TAU), parts = [];
    const count = ['', 'Double ', 'Triple ', 'Quad '], nm = (n) => count[Math.min(n, 4) - 1];
    let pts = 0;
    if (flips > 0) { parts.push(nm(flips) + (dF > 0 ? 'Backflip' : 'Frontflip')); pts += 320 * flips + 130 * flips * flips; }
    if (rolls > 0) { parts.push(nm(rolls) + 'Barrel Roll'); pts += 280 * rolls + 130 * rolls * rolls; }
    if (half > 0) {
      parts.push((this.swTake < 0 ? 'Switch ' : '') + ((dS > 0) === (this.swTake > 0) ? 'FS ' : 'BS ') + half * 180);
      pts += (45 * half * (half + 1)) * (this.swTake < 0 ? 1.2 : 1);
    }
    const seen = new Set();
    for (const g of this.grabs) if (g.t >= 0.18 && !seen.has(g.id)) { seen.add(g.id); parts.push(GRABS[g.id]); pts += 120 + 280 * Math.min(g.t, 1.6); }
    if ((flips > 0 || rolls > 0) && half > 0) pts *= 1.3;
    if (flips > 0 && rolls > 0) pts *= 1.2;
    if (this.airTime > 0.6) pts += 32 * this.airTime * this.airTime;
    if (!parts.length) { if (this.airTime < 0.95) return null; parts.push('Air'); }
    return { name: parts.join(' + '), points: Math.round(pts), spin: half * 180, flips: flips + rolls, grabs: [...seen] };
  }

  crash(reason) {
    if (this.mode === 'buried') return;
    this.mode = 'crash'; this.crashT = 0; this.grab = 0; this.charge = 0; this.rail = null; this.boosting = false; this.press = 0; this.pipeAir = false;
    this.emit('crash', { reason });
  }
  bury() {
    if (this.mode === 'buried') return;
    this.mode = 'buried'; this.crashT = 0; this.rail = null; this.press = 0; this.grab = 0; this.emit('buried', {});
  }

  /* ------------------------------------------------------------ rails */
  /** Gentle magnetism: line the rider up with a rail they are clearly aiming for. */
  steerToRail(dt, grounded) {
    if (this.railCool > 0 || this.finished) return;
    const p = this.pos, v = this.vel, sp = Math.hypot(v.x, v.z);
    if (sp < 4 || v.z > -2) return;
    for (const r of this.course.rails) {
      if (p.x < r.xMin - 2 || p.x > r.xMax + 2 || p.z < r.zMin + 1 || p.z > r.zMax + (grounded ? 9 : 0)) continue;
      const i = this.railIndex(r, Math.min(p.z - (grounded ? 0 : 1.2), r.zMax)), q = r.P[i], lat = p.x - q[0], dy = p.y - q[1];
      if (Math.abs(lat) > (grounded ? 1.1 : 1.5) || (!grounded && (dy < -0.3 || dy > 3.2 || v.y > 2))) continue;
      if (grounded && Math.abs(this.steerSm) > 0.7) continue;
      const want = clamp(-lat * (grounded ? 2.2 : 4), -4, 4), a = clamp((want - v.x) * 7, -TUNE.magnet, TUNE.magnet) * (grounded ? 0.45 : 1);
      v.x += a * dt;
      return;
    }
  }
  railIndex(r, z) { let lo = 0, hi = r.P.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (r.P[m][2] > z) lo = m; else hi = m; } return lo; }

  tryRail() {
    if (this.railCool > 0) return false;
    const p = this.pos, v = this.vel, grounded = this.mode === 'ground';
    for (const r of this.course.rails) {
      if (p.z > r.zMax + 0.1 || p.z < r.zMin || p.x < r.xMin - 1.6 || p.x > r.xMax + 1.6) continue;
      const i = this.railIndex(r, p.z), a = r.P[i], b = r.P[i + 1], f = clamp((p.z - a[2]) / (b[2] - a[2]), 0, 1), t = r.T[i];
      const lat = Math.abs(p.x - lerp(a[0], b[0], f)), dy = p.y - lerp(a[1], b[1], f);
      if (lat > r.capture + (grounded ? 0.35 : 0) || dy > 0.42 || dy < -0.36) continue;
      const va = v.x * t[0] + v.y * t[1] + v.z * t[2];
      if (Math.abs(va) < 3 || (!grounded && v.y > 3.2 && t[1] < 0.25)) continue;
      const boardYaw = grounded ? this.yaw : this.frameYaw + this.spin;
      const item = grounded ? null : this.airItem();
      if (item) this.emit('trick', { ...item, kind: 'air' });
      this.mode = 'rail'; this.rail = r; this.railI = i; this.railS = lerp(r.L[i], r.L[i + 1], f); this.railDir = va > 0 ? 1 : -1;
      this.railSpeed = Math.max(Math.abs(va), Math.hypot(v.x, v.y, v.z) * 0.94);
      this.railYaw = wrapPi(boardYaw - Math.atan2(-t[0] * this.railDir, -t[2] * this.railDir));
      this.railQ = Math.round(this.railYaw / (Math.PI / 2)); this.railTime = 0; this.railPts = 0; this.railSwaps = 0; this.railPress = 0;
      this.charge = 0; this.grab = 0; this.press = 0; this.lean = 0; this.carve = 0; this.skid = 0; this.height = 0; this.pipeAir = false;
      this.emit('railStart', { name: r.name, kind: r.kind });
      this.placeOnRail();
      return true;
    }
    return false;
  }
  placeOnRail() {
    const r = this.rail, s = clamp(this.railS, 0, r.len);
    while (this.railI < r.P.length - 2 && s > r.L[this.railI + 1]) this.railI++;
    while (this.railI > 0 && s < r.L[this.railI]) this.railI--;
    const i = this.railI, f = (s - r.L[i]) / (r.L[i + 1] - r.L[i]), A = r.P[i], B = r.P[i + 1], TA = r.T[i], TB = r.T[i + 1], T = this.railT, sg = this.railDir;
    for (let q = 0; q < 3; q++) T[q] = lerp(TA[q], TB[q], f);
    const l = 1 / Math.hypot(T[0], T[1], T[2]);
    T[0] *= l; T[1] *= l; T[2] *= l;
    this.pos.x = lerp(A[0], B[0], f); this.pos.y = lerp(A[1], B[1], f) + 0.02; this.pos.z = lerp(A[2], B[2], f);
    this.vel.x = T[0] * sg * this.railSpeed; this.vel.y = T[1] * sg * this.railSpeed; this.vel.z = T[2] * sg * this.railSpeed;
  }
  railName() {
    const side = Math.abs(this.railQ) % 2 === 1, base = side ? 'Boardslide' : this.railPress > 0.35 ? 'Press' : Math.abs(this.railQ) % 4 === 2 ? 'Switch 50-50' : '50-50';
    return base + (this.railSwaps > 0 ? ' +' + this.railSwaps : '');
  }
  stepRail(inp, dt) {
    const T = TUNE, r = this.rail, sg = this.railDir;
    this.railSpeed += (-T.G * this.railT[1] * sg - T.railMu * T.G - T.railDrag * this.railSpeed * this.railSpeed) * dt;
    this.railS += sg * this.railSpeed * dt;
    const ended = this.railSpeed < 1.2 || this.railS >= r.len || this.railS <= 0;
    this.placeOnRail();
    // swing the board on the rail; hands-off it settles square or sideways
    this.steerSm = damp(this.steerSm, inp.steer, T.steerRate, dt);
    if (Math.abs(inp.steer) > 0.15) this.railYaw -= inp.steer * T.railSpin * dt;
    else this.railYaw = damp(this.railYaw, Math.round(this.railYaw / (Math.PI / 2)) * (Math.PI / 2), 9, dt);
    const q = Math.round(this.railYaw / (Math.PI / 2));
    if (q !== this.railQ) { this.railQ = q; this.railSwaps++; this.railPts += 110; this.emit('railSwap', {}); }
    this.railTime += dt;
    if (inp.grab) this.railPress += dt;
    this.press = inp.grab ? (NOSE.includes(inp.grab) ? 1 : -1) : 0;
    this.railPts += (Math.abs(q) % 2 === 1 ? 300 : 190) * (inp.grab ? 1.6 : 1) * dt;
    this.tuck = damp(this.tuck, inp.jump ? 1 : 0.3, 9, dt);
    if (inp.jump) this.charge = Math.min(1, this.charge + dt / T.chargeTime);
    const released = this.jumpHeld && !inp.jump;
    if (released || ended) this.leaveRail(inp, released);
  }
  leaveRail(inp, jumped) {
    const r = this.rail, t = this.railT, v = this.vel, sg = this.railDir;
    this.emit('trick', { name: this.railName() + ' · ' + r.name, points: Math.round(60 + this.railPts), kind: 'rail', rail: r.name });
    this.emit('railEnd', { name: r.name, time: this.railTime });
    this.frameYaw = Math.atan2(-t[0] * sg, -t[2] * sg);
    if (jumped) {
      this.jumpOff(0, 1, 0);
      const side = inp.steer * 2.2;
      v.x += Math.cos(this.frameYaw) * side; v.z += -Math.sin(this.frameYaw) * side;
    } else v.y += 0.8;
    this.spin = this.railYaw; this.spin0 = Math.round(this.spin / Math.PI) * Math.PI;
    this.flip = this.flip0 = this.flipT = Math.asin(clamp(t[1] * sg, -1, 1)); this.roll = this.roll0 = this.rollT = 0;
    this.wSpin = jumped ? -this.steerSm * TUNE.spinMax * 0.5 : 0; this.wFlip = 0; this.wRoll = 0;
    this.swTake = Math.abs(wrapPi(this.spin)) > Math.PI / 2 ? -1 : 1;
    this.spinLock = 0; this.flipLock = (inp.pitch || 0) < -0.3 ? -1 : !jumped && inp.pitch > 0.3 ? 1 : 0;
    this.rail = null; this.railCool = 0.35; this.coyote = 0; this.charge = 0;
    this.enterAir(jumped);
  }

  /* ------------------------------------------------------------ crash and burial */
  stepCrash(inp, dt) {
    const T = TUNE, p = this.pos, v = this.vel, c = this.course;
    this.crashT += dt;
    v.y -= T.G * dt;
    p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt;
    c.sample(p.x, p.z, S);
    let s = Math.hypot(v.x, v.y, v.z);
    if (p.y <= S.h + 0.02) {
      p.y = S.h; this.setNormal();
      const n = this.n, vn = v.x * n.x + v.y * n.y + v.z * n.z;
      if (vn < 0) { v.x -= n.x * vn; v.y -= n.y * vn; v.z -= n.z * vn; }
      s = Math.hypot(v.x, v.y, v.z);
      if (s > 1e-3) { const s2 = Math.max(0, s - (6 + T.G * (1 - n.y) + 0.4 * s) * dt); v.x *= s2 / s; v.y *= s2 / s; v.z *= s2 / s; s = s2; }
    }
    this.crashSpin += (3 + s * 0.8) * dt;
    this.height = p.y - S.h;
    const early = inp.jump && !this.jumpHeld && this.crashT > 0.55;    // tap jump to get back up sooner
    if (((this.crashT > T.crashTime && s < 9) || early || this.crashT > 2.2) && this.height < 0.15) {
      this.mode = 'ground'; this.sw = 1; this.crashSpin = 0;
      const look = -p.z + 12;
      this.yaw = s > 2 ? Math.atan2(-v.x, -v.z) : Math.atan2(-(clamp(c.centerX(look), p.x - 6, p.x + 6) - p.x), 12);
      this.prevTravelYaw = this.yaw; this.landT = 0.2; this.steerSm = 0; this.charge = 0; this.load = T.G;
      if (s < 3.5) { v.x = -Math.sin(this.yaw) * 3.5; v.z = -Math.cos(this.yaw) * 3.5; v.y = 0; }   // hop back up already rolling
      this.emit('recover', {});
    }
  }
  stepBuried(dt) {
    const p = this.pos, v = this.vel;
    this.crashT += dt;
    const k = Math.exp(-0.7 * dt);
    v.x *= Math.exp(-2 * dt); v.y *= k; v.z *= k;
    p.x += v.x * dt; p.z += v.z * dt;
    this.course.sample(p.x, p.z, S); this.setNormal();
    p.y = S.h - Math.min(0.9, this.crashT * 0.5);
    this.crashSpin += (2 + Math.abs(v.z) * 0.3) * dt; this.height = 0;
  }

  /* ------------------------------------------------------------ obstacles, near misses and bounds */
  collide(dt) {
    const p = this.pos, v = this.vel, c = this.course, T = TUNE;
    if (this.mode !== 'rail') {
      const sp2 = v.x * v.x + v.z * v.z, sp = Math.sqrt(sp2);
      c.collidersNear(p.x, p.z, (col) => {
        const dx = p.x - col.x, dz = p.z - col.z, rr = col.r + 0.27, d2 = dx * dx + dz * dz;
        if (d2 > 9 || p.y > col.y0 + col.h || p.y < col.y0 - 2) return;
        if (d2 >= rr * rr) {
          // closest approach this step? then it was a near miss if we were moving
          if (sp > 8 && col.kind !== 'post' && this.mode !== 'crash' && this.clock - col.nm > 2) {
            const since = (dx * v.x + dz * v.z) / sp2, gap = Math.sqrt(d2) - rr;
            if (since >= 0 && since < dt * 1.01 && gap < 1.15) { col.nm = this.clock; this.emit('near', { gap, speed: sp, kind: col.kind, side: Math.sign(dx * v.z - dz * v.x), x: col.x, z: col.z }); }
          }
          return;
        }
        const dist = Math.sqrt(d2) || 1e-3, nx = dx / dist, nz = dz / dist;
        p.x += nx * (rr - dist); p.z += nz * (rr - dist);
        const vn = v.x * nx + v.z * nz;
        if (vn >= 0) return;
        const hit = -vn;
        v.x -= nx * vn * 1.2; v.z -= nz * vn * 1.2;
        if (col.kind === 'post') { v.x *= 0.88; v.z *= 0.88; if (hit > 3) this.emit('bump', { hit, kind: 'post' }); return; }
        col.nm = this.clock;
        if (hit > T.crashSpeed && this.mode !== 'crash') { v.x *= 0.45; v.y *= 0.45; v.z *= 0.45; this.emit('hit', { kind: col.kind, x: col.x, z: col.z }); this.crash(col.kind === 'tree' ? 'Timber' : 'Rocked'); }
        else if (hit > 1.2) this.emit('bump', { hit, kind: col.kind, x: col.x, z: col.z });
      });
      for (const b of c.boxes) {
        const m = 0.4;
        if (p.x < b.x0 - m || p.x > b.x1 + m || p.z < b.z0 - m || p.z > b.z1 + m || p.y > b.y1) continue;
        const pen = [p.x - (b.x0 - m), b.x1 + m - p.x, p.z - (b.z0 - m), b.z1 + m - p.z];
        let k = 0;
        for (let i = 1; i < 4; i++) if (pen[i] < pen[k]) k = i;
        if (k === 0) { p.x = b.x0 - m; if (v.x > 0) v.x *= -0.2; } else if (k === 1) { p.x = b.x1 + m; if (v.x < 0) v.x *= -0.2; }
        else if (k === 2) { p.z = b.z0 - m; if (v.z > 0) v.z *= -0.2; } else { p.z = b.z1 + m; if (v.z < 0) v.z *= -0.2; }
      }
    }
    // soft edges: the hill pushes you back before the hard stop
    const B = c.bounds, soft = 7;
    if (p.x < B.xMin + soft) v.x += (B.xMin + soft - p.x) * 2.4 * dt; else if (p.x > B.xMax - soft) v.x -= (p.x - B.xMax + soft) * 2.4 * dt;
    if (p.x < B.xMin) { p.x = B.xMin; if (v.x < 0) v.x = 0; } if (p.x > B.xMax) { p.x = B.xMax; if (v.x > 0) v.x = 0; }
    if (p.z > B.zMax) { p.z = B.zMax; if (v.z > 0) v.z = 0; } if (p.z < B.zMin) { p.z = B.zMin; if (v.z < 0) v.z = 0; }
  }

  /* ------------------------------------------------------------ orientation */
  updateQuat() {
    const q = this.quat, n = this.n;
    if (this.mode === 'air') {
      q.x = 0; q.y = Math.sin(this.frameYaw / 2); q.z = 0; q.w = Math.cos(this.frameYaw / 2);
      qMulAxis(q, 2, this.roll); qMulAxis(q, 0, this.flip); qMulAxis(q, 1, this.spin);
    } else if (this.mode === 'rail') {
      const t = this.railT, s = this.railDir, tx = t[0] * s, ty = t[1] * s, tz = t[2] * s, il = 1 / Math.hypot(tx * ty, 1 - ty * ty, tz * ty);
      basisQuat(tx, ty, tz, -tx * ty * il, (1 - ty * ty) * il, -tz * ty * il, q);
      qMulAxis(q, 1, this.railYaw);
    } else {
      let fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), fy = -(fx * n.x + fz * n.z) / n.y;
      const il = 1 / Math.hypot(fx, fy, fz);
      basisQuat(fx * il, fy * il, fz * il, n.x, n.y, n.z, q);
      if (this.mode === 'crash' || this.mode === 'buried') { qMulAxis(q, 0, -this.crashSpin); qMulAxis(q, 2, this.crashSpin * 0.37); }
    }
  }

  /** Short text for what the rider is doing right now (HUD). */
  liveTrick() {
    if (this.mode === 'air') { const it = this.airItem(true); return it && it.name !== 'Air' ? it.name : ''; }
    if (this.mode === 'rail') return this.railName();
    if (this.press && this.pressT > 0.35) { const h = Math.floor(Math.abs(this.pressYaw) / Math.PI + 0.2); return (this.press > 0 ? 'Nose Press' : 'Tail Press') + (h ? ' ' + h * 180 : ''); }
    return '';
  }
}
