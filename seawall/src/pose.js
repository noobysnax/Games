// Procedural animation. Physics state in, 17 joints out. Every pose is a target; springs and two-bone IK do the rest,
// so tricks blend into each other and into the ragdoll without canned clips.
import { Vector3, Quaternion, Matrix4 } from 'three';
import { NJ, NH, LEN, BONES } from './human.js';
import { GRABS, GRINDS } from './tricks.js';
import { TUNE } from './skater.js';
import { SURF } from './collide.js';
const V3 = Vector3, clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, bell = (a, m, b, x) => x < m ? ss(a, m, x) : 1 - ss(m, b, x);
const X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1), t1 = new V3(), t2 = new V3(), t3 = new V3(), q1 = new Quaternion(), q2 = new Quaternion();

export class Pose {
  constructor() {
    this.J = new Float32Array(NJ * 3); this.H = new Float32Array(NH * 3); this.prev = new Float32Array(NJ * 3); this.vel = new Float32Array(NJ * 3); this.first = true;
    // smoothed targets in the board frame (regular stance)
    this.S = {}; this.boardP = new V3(); this.boardQ = new Quaternion(); this.blend = 0; this.from = new Float32Array(NJ * 3); this.fromH = new Float32Array(NH * 3); this.t = 0; this.idle = 0; this.look = new V3(0, 0, -1);
  }
  sm(k, v, rate, dt) { const a = 1 - Math.exp(-rate * dt); if (Array.isArray(v)) { const s = this.S[k] || (this.S[k] = v.slice()); for (let i = 0; i < v.length; i++) s[i] += (v[i] - s[i]) * a; return s; } if (this.S[k] === undefined) this.S[k] = v; return this.S[k] += (v - this.S[k]) * a; }
  startBlend() { this.from.set(this.J); this.fromH.set(this.H); this.blend = 1; }

  update(s, dt, P, Q) { // P,Q: interpolated board pose from physics
    if (s.mode === 'walk') { if (!this.onFoot) { this.onFoot = true; this.startBlend(); this.bq0 = this.boardQ.clone(); this.bp0 = this.boardP.clone(); } const w = s.w; this.walk({ sp: w.sp, ph: w.ph, gnd: w.gnd, climb: w.climb, crouch: w.crouch || 0, vy: s.V.y, lean: w.lean || 0, carry: true }, dt, P, Q); this.S = {}; return; }
    if (this.onFoot) { this.onFoot = false; this.S = {}; this.startBlend(); }
    const plant = s.plant, hip = s.hipY;
    this.t += dt; const t = this.t, sp = s.speed, air = s.mode === 'air', gr = s.gr, tl = s.land.hit ? s.land.t : 1.2, ts = s.ts, c = s.goofy ? -1 : 1, f = s.flip, now = s.popT;
    // ---- crouch and hips ----
    let k = 0.10 + s.crouch * 0.62, hipX = -0.02, bend = 0.16, yawP = 0.45, yawC = 0.75, arms = 0, hipZ = 0.0, rate = 13;
    k += s.compress * 0.6; const press = s.mode === 'ground' ? clamp(-s.nAcc / 45, 0, 1) : 0; k += press * 0.35 + (s.mode === 'ground' && s.U.y < 0.9 && s.V.y > 1 ? 0.12 : 0); if (sp > 7.5 && s.mode === 'ground') k += clamp((sp - 7.5) / 9, 0, 0.35);
    if (air) { const total = Math.max(0.3, s.airTotal), up = s.popped ? 1 - ss(0.02, 0.2, now) : 0, reach = ss(0.26, 0.06, tl); k = lerp(0.56, -0.02, up); k = lerp(k, 0.18, reach); if (s.hopping) k = 0.35; arms = 0.75; rate = 20; void total; }
    if (s.manual) { k = 0.26; arms = 0.9; hipZ += 0.10 * s.manual; } if (gr) { k = 0.36 + s.crouch * 0.35 + s.compress * 0.3; arms = 1; const d = GRINDS[gr.kind]; if (d.pitch) hipZ += d.pitch > 0 ? 0.08 : -0.08; }
    if (s.mode === "ground") arms = Math.max(arms, 0.75 * clamp((Math.abs(s.bd.lean) - 0.25) / 0.45, 0, 1));
    if (s.slide > 0.05) { k = lerp(k, 0.5, s.slide); arms = Math.max(arms, s.slide); hipX -= 0.14 * s.slide; }
    if (plant) { k = plant.kind === 'hand' ? 0.12 : 0.34; arms = 0.9; rate = 9; } if (hip) { k = lerp(k, 0.62, hip); arms = Math.max(arms, 0.9 * hip); }
    const grab = s.grab >= 0 ? GRABS[s.grab] : null; const G = this.sm('grab', grab ? 1 : 0, 16, dt); if (grab) this.lastGrab = grab;
    const bd = s.bd; { const kb = (0.955 - bd.h) / 0.44; if (plant || hip) { k = this.sm('k', k, rate, dt); this.kx = k - kb; } else { this.kx = (this.kx || 0) * Math.exp(-9 * dt); k = this.S.k = kb + this.kx; } } k = lerp(k, 0.98, G); bend += clamp(k, 0, 1) * 0.78 + G * 0.35; if (s.mode === 'ground' && s.landT < 0.6) { bend += 0.3 * clamp((0.86 - bd.h) / 0.3, 0, 1); arms = Math.max(arms, 0.55 * (1 - ss(0.2, 0.6, s.landT))); }
    // ---- pushing ----
    const ph = s.pushT >= 0 ? s.pushT : -1, PU = this.sm('push', ph >= 0 && (ph < 0.86 || s.pushChain) ? 1 : 0, 11, dt); if (ph >= 0) this.ph = ph; const u = this.ph || 0;
    yawP = lerp(yawP, 1.25, PU); yawC = lerp(yawC, 1.35, PU); if (PU > 0.02) { hipX += 0.05 * PU; bend = lerp(bend, 0.5 + 0.24 * Math.sin(Math.PI * ss(0.05, 0.75, u)), PU); }
    this.planted = -1; const spin = air ? clamp(-s.yawRate * 0.11, -0.8, 0.8) * c : 0; // shoulders lead the spin
    if (ts < 0 && !gr) { yawC = lerp(yawC, -0.5, 1 - PU); yawP = lerp(yawP, 0.1, 1 - PU); }
    yawP = this.sm('yp', yawP, 9, dt); yawC = this.sm('yc', yawC + spin + (f ? (-0.22 * Math.sign(f.d.shove || 0) - 0.12 * Math.sign(f.d.flip || 0)) * bell(0, 0.3, 0.95, f.p) * Math.min(1.6, 0.6 + Math.abs(f.d.shove || 0) * 0.5) : 0) + (air ? 0 : 0.7 * bd.wind * c), 9, dt); hipX = this.sm('hx', hipX - Math.max(0, k) * 0.09, 12, dt); hipZ = this.sm('hz', hipZ, 10, dt); bend = this.sm('bend', bend, 13, dt); arms = this.sm('arms', arms, 9, dt);
    // ---- idle: foot down ----
    this.idle = s.mode === 'ground' && sp < 0.35 && ph < 0 && s.crouch < 0.1 ? this.idle + dt : 0; const ID = this.sm('idle', this.idle > 0.7 ? 1 : 0, 5, dt);
    // ---- lean into turns, balance against gravity ----
    let lean = bd.lean; const wob = gr || s.manual ? (s.bal || 0) * 0.32 : 0; lean += this.sm('wob2', this.sm('wob', gr ? wob : 0, 14, dt), 14, dt); const fore = this.sm('fore2', this.sm('fore', s.manual ? wob : 0, 14, dt), 14, dt) - bd.fore + (s.landQ === 'sketchy' ? 0.12 * Math.sin(s.landT * 17) * ss(0, 0.16, s.landT) * clamp(1 - s.landT * 1.6, 0, 1) : 0);
    // ---- the board itself ----
    let pitch = 0, roll = 0, yaw = s.yawVis + (this.sm('sl2', this.sm('sl', s.slide * ts, 26, dt), 22, dt) * 1.2 * -c), lift = 0; const bp = this.boardP, bq = this.boardQ, end = s.popEnd * 1;
    if (air && s.popped && !s.hopping) { pitch = end * (0.62 * bell(0, 0.05, f ? 0.16 : 0.30, now) - 0.10 * bell(0.2, 0.34, 0.5, now)); lift = 0.05 * bell(0, 0.15, 0.4, now); } if (air && s.hopping) pitch = ts * 0.3 * bell(0, 0.08, 0.25, now);
    pitch += 0.2 * bd.kick; if (s.manual) pitch += 0.23 * s.manual * ts + s.bal * 0.05; if (gr) { const d = GRINDS[gr.kind]; pitch += this.sm('gp', (d.pitch || 0) * (d.slide ? 0 : ts), 12, dt); if (d.dip) roll += 0.16 * gr.side; } else this.S.gp = 0;
    const mdir = c; let flipR = 0, flipY = 0; if (f) { const p = f.p, e = p; flipR = f.d.flip * e * Math.PI * 2 * mdir; flipY = -f.d.shove * e * Math.PI * mdir * ts; lift -= 0.12 * bell(0, 0.22, 1, p); }
    flipR += (s.boardRoll || 0) * Math.PI * mdir; lift += G * 0.16 + (air && !f ? 0.03 : 0); if (this.lastGrab?.tweak) { roll += G * 0.45 * mdir; }
    // ---- root ----
    const root = this.root = (this.root || new Matrix4()), rq = q1.copy(Q); rq.multiply(q2.setFromAxisAngle(Y, yaw)); if (s.body) { t1.set(0, 0.62, 0).applyQuaternion(rq); P = this.tmpP = (this.tmpP || new V3()).copy(P).add(t1); rq.multiply(q2.setFromAxisAngle(X, s.body.a)); t1.set(0, 0.62, 0).applyQuaternion(rq); P.sub(t1); }
    this.rq = (this.rq || new Quaternion()).copy(rq); this.rp = (this.rp || new V3()).copy(P); root.makeRotationFromQuaternion(rq).setPosition(P);
    // board = root * lift * pitch(roll) * (shove, flip about its own centre)
    const by = 0.06; const bl = this.bl = this.bl || new Matrix4(), M = this.M = this.M || new Matrix4(); bl.makeRotationFromQuaternion(q2.setFromAxisAngle(X, pitch)); bl.setPosition(0, lift + (s.manual || Math.abs(bd.kick) > 0.01 || air && s.popped ? Math.abs(Math.sin(pitch)) * 0.2 : gr ? Math.abs(Math.sin(pitch)) * 0.19 : 0), 0); this.feetM = (this.feetM || new Matrix4()).copy(bl); M.makeRotationZ(roll); bl.multiply(M); this.feetM.multiply(M);
    M.makeTranslation(0, by, 0); bl.multiply(M); M.makeRotationY(flipY + s.boardYaw * Math.PI); bl.multiply(M); M.makeRotationZ(flipR); bl.multiply(M); M.makeTranslation(0, -by, 0); bl.multiply(M); M.multiplyMatrices(root, bl); M.decompose(bp, bq, t1);

    // ---- body in the regular-stance frame (mirrored for goofy at the end) ----
    const L = this.L = this.L || Array.from({ length: NJ }, () => new V3()), Hn = this.Hn = this.Hn || Array.from({ length: NH }, () => new V3()), set = (i, x, y, z) => L[i].set(x, y, z);
    const hipY = lerp(0.955, 0.515, clamp(k, -0.1, 1.05)) + G * 0.09 + Math.sin(t * 1.7) * 0.004 + hip * 0.86; set(0, hipX + ID * 0.09, hipY - ID * 0.015, hipZ + 0.02 + ID * 0.02);
    const fc = (a) => t3.set(Math.cos(a), 0, -Math.sin(a)); // facing: 0 = toe side, + turns toward the nose
    const pf = fc(yawP).clone(), cf = fc(yawC).clone(), mid = fc(lerp(yawP, yawC, 0.5)).clone(); set(1, L[0].x + mid.x * Math.sin(bend) * LEN.spine, L[0].y + Math.cos(bend) * LEN.spine, L[0].z + mid.z * Math.sin(bend) * LEN.spine);
    // ---- feet ----
    const feet = [[-0.055, 0.19, -0.205], [-0.05, 0.19, 0.225]], toes = [[0.86, 0, -0.5], [0.985, 0, 0.17]], gnd = [0, 0];
    if (gr && GRINDS[gr.kind].slide) feet[0][2] = -0.215;
    if (air && s.popped && !s.hopping) { const F = s.popEnd * ts > 0 ? 0 : 1, zs = F ? 1 : -1; const drag = bell(0.0, 0.12, 0.34, now); feet[F][2] += -zs * 0.09 * (1 - ss(0, 0.13, now)); feet[F][0] += 0.02 * drag; }
    if (f) { const p = f.p, e = bell(0, 0.22, 0.62, p), hi = ss(0, 0.16, p) * (1 - ss(0.8, 1, p)), kick = Math.sign(f.d.flip) || 0; feet[0][1] += 0.19 * hi; feet[1][1] += 0.19 * hi; feet[s.popEnd * ts > 0 ? 1 : 0][1] += 0.07 * bell(0, 0.24, 0.6, p); feet[0][0] += -kick * 0.23 * e; feet[0][2] += -0.13 * e * Math.abs(kick); feet[1][0] += (f.d.shove > 0 ? -0.17 : f.d.shove < 0 ? 0.17 : 0) * e; feet[1][2] += (f.d.shove ? 0.07 : 0) * e; /* the front foot kicks off the edge, the back foot scoops */ }
    if (hip) for (const q of feet) { q[1] += hip * 0.98; q[0] += hip * 0.05; }
    const FM = this.feetM; for (let i = 0; i < 2; i++) { t1.set(feet[i][0], feet[i][1], feet[i][2]).applyMatrix4(FM); feet[i] = [t1.x, t1.y, t1.z]; }
    if (s.plantK && air && now < 0.32) { const w = 1 - ss(0.12, 0.32, now), i = ts >= 0 ? 0 : 1; feet[i] = [lerp(feet[i][0], 0.3, w), lerp(feet[i][1], 0.09 - Math.max(0, s.P.y - s.launchY), w), feet[i][2] + (i ? 0.1 : -0.1) * w]; }
    if (PU > 0.01) { const p = ts >= 0 ? 1 : 0, o = 1 - p, zz = ts >= 0 ? 1 : -1, g = [0.235, 0.088, 0]; let z, y; if (u < 0.22) { const a = ss(0, 0.22, u); z = lerp(0.2, -0.22, a); y = lerp(0.19, 0.088, a * a) + 0.16 * Math.sin(Math.PI * a); } else if (u < 0.6) { const a = (u - 0.22) / 0.38; z = lerp(-0.22, 0.62, a); y = 0.088 + 0.06 * ss(0.7, 1, a); gnd[p] = 1; if (a > 0.06 && a < 0.9 && PU > 0.78) this.planted = p; } else { const a = ss(0.6, 0.95, u); z = lerp(0.62, 0.21, a); if (s.pushChain) { z = lerp(0.62, -0.22, a); y = lerp(0.148, 0.088, a) + 0.17 * Math.sin(Math.PI * a); } else { y = 0.12 + 0.24 * Math.sin(Math.PI * a) + 0.07 * a; g[0] = lerp(0.235, -0.05, ss(0.5, 1, a)); } } const w = clamp(PU * 1.3, 0, 1); feet[p] = [lerp(feet[p][0], g[0], w), lerp(feet[p][1], y, w), lerp(feet[p][2], z * zz, w)]; toes[p] = [lerp(toes[p][0], 0.12, w), -0.25 * ss(0.5, 0.65, u) * (1 - ss(0.75, 1, u)), lerp(toes[p][2], -1 * zz, w)]; toes[o] = [lerp(toes[o][0], 0.35, w), 0, lerp(toes[o][2], -0.94 * zz, w)]; }
    if (ID > 0.01) { feet[1] = [lerp(feet[1][0], 0.25, ID), lerp(feet[1][1], 0.088, ID) + 0.08 * Math.sin(Math.PI * ID) * (ID < 0.98 ? 1 : 0), lerp(feet[1][2], 0.13, ID)]; toes[1] = [0.8, 0, lerp(0.1, -0.6, ID)]; }
    const fr = gnd[0] || gnd[1] ? 900 : PU > 0.3 || air && s.popped || f ? 90 : 24; for (let i = 0; i < 2; i++) { const a = this.sm('ft' + i, feet[i], fr, dt), o = this.sm('to' + i, toes[i], 18, dt); const an = i ? 15 : 11; set(an, a[0], a[1], a[2]); t1.set(o[0], o[1], o[2]).normalize(); const pt = i ? t2.set(0, 0, 0) : t2.set(0, 0, 0); void pt; L[an + 1].copy(L[an]).addScaledVector(t1, LEN.foot * 0.94); L[an + 1].y -= LEN.foot * 0.33; if (!gnd[i] && ID * i < 0.5 && PU < 0.5) L[an + 1].y += L[an + 1].z * Math.sin(-pitch) * 0.2; Hn[7 + i].set(0, 1, 0); }
    // lean the body around the board
    const leanQ = q1.setFromAxisAngle(Z, -lean).multiply(q2.setFromAxisAngle(X, fore)); { const sp3 = t2.subVectors(L[1], L[0]).clone(); L[0].applyQuaternion(leanQ); { const tu = t1.fromArray(bd.up).applyQuaternion(q2.copy(this.rq).invert()); tu.x *= c; if (tu.y > 0.3 && !s.body) { q2.setFromUnitVectors(Y, tu.normalize()); L[0].applyQuaternion(q2); sp3.applyQuaternion(q2); } } sp3.applyAxisAngle(X, fore).applyAxisAngle(Z, -lean * 0.5); L[1].copy(L[0]).add(sp3); } const upB = t1.copy(Y).applyQuaternion(leanQ).clone();
    // pelvis, hips
    const ax = (d, o) => o.set(-d.z, 0, d.x); // skater's right given a facing: facing x up
    const hr = ax(pf, new V3()), cr = ax(cf, new V3()), spine = new V3().subVectors(L[1], L[0]).normalize(); cr.addScaledVector(spine, -cr.dot(spine)).normalize();
    hr.y += (PU * 0.05); L[9].copy(L[0]).addScaledVector(hr, -0.095).addScaledVector(upB, -0.03); L[13].copy(L[0]).addScaledVector(hr, 0.095).addScaledVector(upB, -0.03);
    // which hip serves the front foot: regular skater's left leg is in front
    this.ik(L, 9, 10, 11, LEN.thigh, LEN.shin, t2.copy(pf).multiplyScalar(0.8).add(t3.set(0.35 + 0.2 * k, 0.1, -0.42 - 0.2 * k)), Hn[5]); this.ik(L, 13, 14, 15, LEN.thigh, LEN.shin, t2.copy(pf).multiplyScalar(0.8).add(t3.set(0.35 + 0.2 * k, 0.1, 0.38 + 0.2 * k)), Hn[6]);
    // ---- arms ----
    L[3].copy(L[1]).addScaledVector(cr, -0.185).addScaledVector(spine, -0.045); L[6].copy(L[1]).addScaledVector(cr, 0.185).addScaledVector(spine, -0.045);
    const br = Math.sin(t * 1.7) * 0.01, sw = PU * Math.sin(u * 6.283 + 0.6); // targets relative to the chest: [out, up, forward]
    let lA = [0.17 + br, -0.44, 0.10], rA = [0.17 + br, -0.44, 0.06]; const mix = (a, b, w) => a.map((v, i) => lerp(v, b[i], clamp(w, 0, 1)));
    lA = mix(lA, [0.10, -0.40, 0.10 + 0.30 * sw], PU); rA = mix(rA, [0.12, -0.42, 0.06 - 0.32 * sw], PU); lA = mix(lA, [0.46, -0.14 + 0.05 * Math.sin(t * 5.1), 0.12], arms); rA = mix(rA, [0.45, -0.10 + 0.05 * Math.sin(t * 4.3 + 1), 0.02], arms); { const th = this.sm('thr', air ? clamp(s.V.y * 0.055, -0.13, 0.17) : -0.16 * clamp((0.84 - bd.h) / 0.25, 0, 1) * (s.landT < 0.6 ? 1 : 0), 9, dt); lA[1] += th; rA[1] += th * 0.7; const sc = this.sm('sc', f ? clamp((f.d.shove || 0) * 0.5 + (f.d.flip || 0) * 0.3, -1, 1) * bell(0, 0.35, 1, f.p) : 0, 12, dt); lA[1] -= 0.16 * sc; rA[1] += 0.12 * sc; lA[2] += 0.12 * sc; } // arms are thrown up by the jump and drop with the landing
    const ld = clamp(s.crouch * (s.mode === 'ground' ? 1 : 0), 0, 1); lA = mix(lA, [0.24, -0.46, 0.16], ld * 0.8); rA = mix(rA, [0.30, -0.30, -0.24], ld * 0.8); if (air && s.popped) { const w = bell(0, 0.13, 0.5, now); lA = mix(lA, [0.38, 0.12, 0.26], w); rA = mix(rA, [0.40, 0.08, 0.14], w); }
    if (s.compress > 0.3 && s.mode === 'ground') { const w = s.compress; lA = mix(lA, [0.36, -0.26, 0.26], w); rA = mix(rA, [0.38, -0.2, 0.18], w); } const tilt = lean * 0.5; lA[1] += tilt * 0.6 + wob * 0.9; rA[1] -= tilt * 0.6 + wob * 0.9;
    if (spin) { lA[2] += spin * 0.25; rA[2] -= spin * 0.25; }
    const la = this.sm('la', lA, 13, dt), ra = this.sm('ra', rA, 13, dt); L[5].copy(L[1]).addScaledVector(cr, -0.185 - la[0]).addScaledVector(spine, la[1]).addScaledVector(cf, la[2] + 0.04); L[8].copy(L[1]).addScaledVector(cr, 0.185 + ra[0]).addScaledVector(spine, ra[1]).addScaledVector(cf, ra[2] + 0.04);
    if (G > 0.02 && this.lastGrab) { const g = this.lastGrab; t1.set(g.at[0], 0.11, g.at[1]).applyMatrix4(this.feetM); const front = g.hand === 'f', i = front ? 5 : 8; L[i].lerp(t1, G); const o = front ? 8 : 5; t1.copy(L[1]).addScaledVector(cr, front ? 0.62 : -0.62).addScaledVector(Y, 0.24); L[o].lerp(t1, G * 0.85); }
    const tw = this.sm('tow', s.tow ? 1 : 0, 9, dt); if (tw > 0.02) { t1.set(L[1].x * 0.5 + 0.1, 0.98, L[1].z - 0.62 * ts); L[ts > 0 ? 5 : 8].lerp(t1, tw); }
    if (plant?.kind === 'hand') { const w = ss(0.05, 0.25, plant.t) * (1 - ss(0.1, 0.3, plant.out)); t1.copy(plant.q); t1.y += 0.03; M.copy(root).invert(); t1.applyMatrix4(M); t1.x *= c; L[5].lerp(t1, w); t1.set(0.12, 0.11, 0.05).applyMatrix4(this.feetM); L[8].lerp(t1, w); }
    for (const [sh, el, wr, h, sg] of [[3, 4, 5, 3, -1], [6, 7, 8, 4, 1]]) { t2.copy(cf).multiplyScalar(-0.75).addScaledVector(Y, -0.65).addScaledVector(cr, sg * 0.5); this.ik(L, sh, el, wr, LEN.arm, LEN.fore, t2, Hn[h]); Hn[h].negate(); Hn[h].copy(t2).normalize(); }
    // ---- head looks where you're going ----
    const lk = t1.set(0.12, -0.05 - 0.22 * k, -1 * (ts < 0 && s.mode !== 'air' ? -1 : 1)); if (air && tl < 0.6) lk.y -= 0.35; if (Math.abs(lean) > 0.02) lk.x += lean * 1.1; if (ID > 0.1) lk.lerp(t2.set(0.7 + 0.5 * Math.sin(t * 0.31), 0.02, -0.7 + 0.6 * Math.sin(t * 0.23 + 1)), ID); lk.normalize();
    const lv = this.look.lerp(lk, 1 - Math.exp(-8 * dt)); t2.copy(lv).normalize(); { const a = Math.acos(clamp(t2.dot(cf), -1, 1)); if (a > 1.35) t2.lerp(cf, (a - 1.35) / a).normalize(); } Hn[2].copy(t2); t3.copy(spine).multiplyScalar(0.35).addScaledVector(Y, 0.75).addScaledVector(t2, 0.10).normalize(); L[2].copy(L[1]).addScaledVector(t3, LEN.neck);
    Hn[0].copy(pf); Hn[1].copy(cf);
    // ---- to world, mirroring for goofy ----
    const Jt = this.J, H = this.H, swp = (i, o) => c > 0 ? i : o[i]; for (let i = 0; i < NJ; i++) { t1.copy(L[i]); t1.x *= c; t1.applyMatrix4(root); t1.toArray(Jt, swp(i, MIR) * 3); } for (let i = 0; i < NH; i++) { t1.copy(Hn[i]); t1.x *= c; t1.applyQuaternion(this.rq); t1.toArray(H, swp(i, MIRH) * 3); }
    this.groundFoot(s, gnd, ID);
    if (this.blend > 0) { this.blend = Math.max(0, this.blend - dt * 2.8); const b = ss(0, 1, this.blend); for (let i = 0; i < Jt.length; i++) Jt[i] = lerp(Jt[i], this.from[i], b); for (let i = 0; i < H.length; i++) H[i] = lerp(H[i], this.fromH[i], b); }
    if (this.first) { this.prev.set(Jt); this.first = false; } if (dt > 0) for (let i = 0; i < Jt.length; i++) { this.vel[i] = lerp(this.vel[i], (Jt[i] - this.prev[i]) / dt, 0.5); this.prev[i] = Jt[i]; }
  }
  groundFoot() {}
  // On foot: the skater carrying a board, and everyone else in the city. P is the ground point, Q faces -z.
  walk(w, dt, P, Q) {
    this.t += dt; const t = this.t + (this.seed || 0), sp = this.sm('wsp', w.sp, 10, dt), run = ss(2.2, 4.2, sp), go = ss(0.05, 0.7, sp), air = this.sm('wair', w.gnd || w.climb ? 0 : 1, 16, dt), cl = w.climb ? Math.sin(Math.PI * clamp(w.climb.t, 0, 1)) : 0, cr = this.sm('wcr', w.crouch, 14, dt);
    const L = this.L = this.L || Array.from({ length: NJ }, () => new V3()), Hn = this.Hn = this.Hn || Array.from({ length: NH }, () => new V3()), ph = w.ph * Math.PI * 2, S = this.root = this.root || new Matrix4(); S.makeRotationFromQuaternion(Q).setPosition(P); this.rq = (this.rq || new Quaternion()).copy(Q);
    const stride = (0.30 + 0.13 * sp) * go, bob = go * (0.018 + 0.035 * run), hy = 0.93 - 0.05 * run * go - 0.30 * cr - 0.16 * cl - 0.03 * air + bob * Math.cos(ph * 2) + Math.sin(t * 1.6) * 0.004 * (1 - go), lean = this.sm('wln', clamp(-(w.lean || 0) * sp * 0.14, -0.3, 0.3), 8, dt), fwd = 0.04 + 0.20 * run + 0.35 * cr + 0.4 * cl;
    L[0].set(Math.sin(ph) * 0.02 * go + lean * 0.12, hy, 0); L[1].set(L[0].x + lean * LEN.spine, L[0].y + Math.cos(fwd) * LEN.spine, -Math.sin(fwd) * LEN.spine);
    const tw = Math.sin(ph) * (0.16 + 0.16 * run) * go, pf = t3.set(Math.sin(tw * 0.6), 0, -Math.cos(tw * 0.6)).clone(), cf = new V3(-Math.sin(tw), 0, -Math.cos(tw)), hr = new V3(-pf.z, 0, pf.x), cc = new V3(-cf.z, 0, cf.x), spine = new V3().subVectors(L[1], L[0]).normalize(); cc.addScaledVector(spine, -cc.dot(spine)).normalize();
    L[9].copy(L[0]).addScaledVector(hr, -0.095); L[13].copy(L[0]).addScaledVector(hr, 0.095); L[9].y -= 0.03; L[13].y -= 0.03;
    const duty = lerp(0.6, 0.36, run); for (let i = 0; i < 2; i++) { let q = (w.ph + i * 0.5) % 1; const an = i ? 15 : 11, x = i ? 0.09 : -0.09; let z, y, toe = 0; if (q < duty) { const a = q / duty; z = lerp(-stride, stride, a); y = 0.088 + 0.07 * ss(0.72, 1, a) * go; toe = -0.8 * ss(0.72, 1, a) * go; } else { const a = (q - duty) / (1 - duty); z = lerp(stride, -stride, ss(0, 1, a)); y = 0.088 + go * (0.10 + 0.26 * run) * Math.sin(Math.PI * a) + 0.07 * (1 - a) * go; toe = lerp(-0.8, 0.25, a) * go; }
      if (air > 0.01) { const up = clamp(w.vy * 0.2, -1, 1); y = lerp(y, 0.16 + (i ? 0.24 : 0.06) + 0.1 * up, air); z = lerp(z, i ? -0.22 : 0.24, air); toe = lerp(toe, -0.3, air); } if (cl) { y += cl * (i ? 0.5 : 0.12); z -= cl * (i ? 0.25 : 0); }
      L[an].set(x + (1 - go) * (i ? 0.03 : -0.03), y, z + (1 - go) * (i ? 0.05 : -0.04)); L[an + 1].set(L[an].x + (i ? 0.03 : -0.03), y - LEN.foot * 0.33 + toe * 0.06, L[an].z - LEN.foot * 0.94); Hn[7 + i].set(0, 1, 0); this.ik(L, i ? 13 : 9, an - 1, an, LEN.thigh, LEN.shin, t2.set(i ? 0.05 : -0.05, 0.1, -1), Hn[5 + i]); }
    L[3].copy(L[1]).addScaledVector(cc, -0.185).addScaledVector(spine, -0.045); L[6].copy(L[1]).addScaledVector(cc, 0.185).addScaledVector(spine, -0.045);
    const sw = Math.sin(ph) * go * (0.17 + 0.16 * run), el = 0.13 * run, C = w.carry ? 1 : 0, tk = w.phone ? 1 : 0; let la = [0.10, -0.47 + el + Math.abs(sw) * 0.15, 0.04 + el - sw * (1 - 0.7 * C)], ra = [0.10, -0.47 + el + Math.abs(sw) * 0.15, 0.04 + el + sw]; if (C) la = [0.13, -0.44, 0.03 - sw * 0.25]; if (tk) ra = [0.0, -0.10, 0.27]; if (w.wave) ra = [0.22, 0.3 + 0.05 * Math.sin(t * 11), 0.1]; if (w.scare) { la = [0.3, 0.05, 0.25]; ra = [0.3, 0.12, 0.25]; }
    if (air > 0.01) { la = la.map((v, i) => lerp(v, [0.34, -0.2, 0.1][i], air * (1 - 0.6 * C))); ra = ra.map((v, i) => lerp(v, [0.42, -0.02, 0.12][i], air)); } if (cl) { ra = [0.05, 0.18 - 0.5 * w.climb.t, 0.36]; la = [0.05, 0.12 - 0.5 * w.climb.t, 0.34]; } la = this.sm('wla', la, 16, dt); ra = this.sm('wra', ra, 16, dt);
    L[5].copy(L[1]).addScaledVector(cc, -0.185 - la[0]).addScaledVector(spine, la[1]).addScaledVector(cf, la[2]); L[8].copy(L[1]).addScaledVector(cc, 0.185 + ra[0]).addScaledVector(spine, ra[1]).addScaledVector(cf, ra[2]);
    for (const [sh, e, wr, h, sg] of [[3, 4, 5, 3, -1], [6, 7, 8, 4, 1]]) { t2.copy(cf).multiplyScalar(-0.8).addScaledVector(Y, -0.55).addScaledVector(cc, sg * 0.35); this.ik(L, sh, e, wr, LEN.arm, LEN.fore, t2, Hn[h]); Hn[h].copy(t2).normalize(); }
    const lk = t2.set(Math.sin(t * 0.37) * 0.35 * (1 - go) + lean, tk ? -0.55 : -0.05 - 0.12 * run, -1).normalize(); this.look.lerp(lk, 1 - Math.exp(-7 * dt)).normalize(); Hn[2].copy(this.look); t3.copy(spine).multiplyScalar(0.4).addScaledVector(Y, 0.7).addScaledVector(this.look, 0.08).normalize(); L[2].copy(L[1]).addScaledVector(t3, LEN.neck); Hn[0].copy(pf); Hn[1].copy(cf);
    const J = this.J, H = this.H; for (let i = 0; i < NJ; i++) t1.copy(L[i]).applyMatrix4(S).toArray(J, i * 3); for (let i = 0; i < NH; i++) t1.copy(Hn[i]).applyQuaternion(Q).toArray(H, i * 3);
    if (this.blend > 0) { this.blend = Math.max(0, this.blend - dt * 3.2); const b = ss(0, 1, this.blend); for (let i = 0; i < J.length; i++) J[i] = lerp(J[i], this.from[i], b); for (let i = 0; i < H.length; i++) H[i] = lerp(H[i], this.fromH[i], b); }
    if (C) { // board under the arm, nose up
      t1.fromArray(J, 15); this.boardQ.copy(Q).multiply(q1.setFromAxisAngle(X, 1.05 + 0.1 * Math.sin(ph) * go)).multiply(q2.setFromAxisAngle(Z, 1.45)); t2.set(-0.02, 0.05, 0.05).applyQuaternion(Q); this.boardP.copy(t1).add(t2); if (this.blend > 0 && this.bp0) { const b = ss(0, 1, this.blend); this.boardQ.slerp(this.bq0, b); this.boardP.lerp(t2.copy(this.bp0).add(P).sub(this.lastP || P), b); } }
    this.lastP = (this.lastP || new V3()).copy(P); if (this.first) { this.prev.set(J); this.first = false; } if (dt > 0) for (let i = 0; i < J.length; i++) { this.vel[i] = lerp(this.vel[i], (J[i] - this.prev[i]) / dt, 0.5); this.prev[i] = J[i]; }
  }
  ik(L, a, m, e, l1, l2, pole, hint) { // solve in place; clamps the end inside reach
    const A = L[a], E = L[e], d = new V3().subVectors(E, A), len = clamp(d.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.998); if (d.lengthSq() < 1e-8) d.set(0, -1, 0); d.normalize(); if (e === 5 || e === 8) E.copy(A).addScaledVector(d, len); else if (len < L[e].distanceTo(A) - 1e-4) { const over = L[e].distanceTo(A) - len; A.addScaledVector(d, over); }
    const p = new V3().copy(pole).addScaledVector(d, -pole.dot(d)); if (p.lengthSq() < 1e-6) p.set(d.y, -d.x, 0); p.normalize(); const x = clamp((l1 * l1 - l2 * l2 + len * len) / (2 * len), -l1, l1), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); L[m].copy(A).addScaledVector(d, x).addScaledVector(p, h); hint.copy(p);
  }
}
const MIR = [0, 1, 2, 6, 7, 8, 3, 4, 5, 13, 14, 15, 16, 9, 10, 11, 12], MIRH = [0, 1, 2, 4, 3, 6, 5, 8, 7];

// ---------- ragdoll: verlet joints against the real world ----------
const RAD = [0.13, 0.12, 0.11, 0.08, 0.055, 0.05, 0.08, 0.055, 0.05, 0.1, 0.07, 0.055, 0.04, 0.1, 0.07, 0.055, 0.04], MASS = [6, 7, 4, 3, 1.5, 0.8, 3, 1.5, 0.8, 4, 2.5, 1.4, 0.6, 4, 2.5, 1.4, 0.6];
const STICK = [[0, 1], [1, 2], [1, 3], [1, 6], [3, 6], [3, 4], [4, 5], [6, 7], [7, 8], [0, 9], [0, 13], [9, 13], [9, 10], [10, 11], [11, 12], [13, 14], [14, 15], [15, 16], [3, 0], [6, 0], [3, 9], [6, 13], [3, 13], [6, 9], [1, 9], [1, 13], [2, 3], [2, 6], [10, 12], [14, 16]];
const KEEP = [[10, 14, 0.13], [11, 15, 0.12], [5, 0, 0.2], [8, 0, 0.2], [4, 0, 0.2], [7, 0, 0.2], [9, 11, 0.32], [13, 15, 0.32], [3, 5, 0.18], [6, 8, 0.18], [10, 1, 0.3], [14, 1, 0.3], [5, 8, 0.1], [2, 10, 0.3], [2, 14, 0.3]];
export class Ragdoll {
  constructor(col) { this.col = col; this.p = new Float64Array(NJ * 3); this.o = new Float64Array(NJ * 3); this.L = STICK.map(() => 0); this.b = { p: new Float64Array(12), o: new Float64Array(12) }; this.active = false; this.hits = []; }
  start(pose, vel, info) {
    this.active = true; this.t = 0; this.rest = 0; this.hits.length = 0; const J = pose.J, dt = 1 / 120; this.L = STICK.map(([a, b]) => Math.hypot(J[a * 3] - J[b * 3], J[a * 3 + 1] - J[b * 3 + 1], J[a * 3 + 2] - J[b * 3 + 2]));
    const tw = new V3((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2), hv = Math.hypot(vel.x, vel.z), dir = new V3(vel.x, 0, vel.z).normalize(), ax = new V3(dir.z, 0, -dir.x), w = clamp(hv * 0.42, 0.4, 4.5) * (info.n && info.n.dot(dir) < -0.4 ? -0.25 : 1); const cy = (J[1] + J[4]) / 2;
    for (let i = 0; i < NJ; i++) { const x = J[i * 3], y = J[i * 3 + 1], z = J[i * 3 + 2], r = t1.set(x - J[0], y - cy, z - J[2]), v = t2.crossVectors(ax, r).multiplyScalar(w); const vx = vel.x + v.x + clamp(pose.vel[i * 3] - vel.x, -3, 3) * 0.25 + tw.x * r.y, vy = vel.y + v.y + 0.25, vz = vel.z + v.z + clamp(pose.vel[i * 3 + 2] - vel.z, -3, 3) * 0.25 + tw.z * r.y; this.p.set([x, y, z], i * 3); this.o.set([x - vx * dt, y - vy * dt, z - vz * dt], i * 3); }
    // the board flies off as four rigidly linked points
    const c = [[-0.08, 0.05, -0.36], [0.08, 0.05, -0.36], [0, 0.05, 0.38], [0, 0.13, 0]], sp = new V3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 12); c.forEach((q, i) => { t1.fromArray(q); const l = t2.crossVectors(sp, t1).applyQuaternion(pose.boardQ).clone(); t1.applyQuaternion(pose.boardQ).add(pose.boardP); this.b.p.set(t1.toArray(), i * 3); this.b.o.set([t1.x - (vel.x * 1.12 + l.x) * dt, t1.y - (vel.y + 1.3 + l.y) * dt, t1.z - (vel.z * 1.12 + l.z) * dt], i * 3); }); this.bl = []; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) this.bl.push([i, j, Math.hypot(c[i][0] - c[j][0], c[i][1] - c[j][1], c[i][2] - c[j][2])]);
  }
  push(x, z, dt) { const a = 9 * dt * dt; for (let i = 0; i < NJ; i++) { this.o[i * 3] -= x * a; this.o[i * 3 + 2] -= z * a; } } // steer the fall
  step(dt) {
    this.t += dt; this.verlet(this.p, this.o, NJ, dt, RAD, true); for (let k = 0; k < 7; k++) { for (let i = 0; i < STICK.length; i++) this.link(this.p, STICK[i][0], STICK[i][1], this.L[i], 0, MASS); for (const [a, b, d] of KEEP) this.link(this.p, a, b, d, 1, MASS); } this.clip(this.p, this.o, NJ, RAD, dt, true);
    this.verlet(this.b.p, this.b.o, 4, dt); for (let k = 0; k < 5; k++) for (const [a, b, d] of this.bl) this.link(this.b.p, a, b, d, 0); this.clip(this.b.p, this.b.o, 4, BR, dt, false);
    let e = 0; for (let i = 0; i < NJ * 3; i++) e += Math.abs(this.p[i] - this.o[i]); this.rest = e / dt / NJ / 3 < 0.35 ? this.rest + dt : 0;
  }
  verlet(p, o, n, dt) { for (let i = 0; i < n * 3; i++) { const v = (p[i] - o[i]) * 0.9988; o[i] = p[i]; p[i] += v - (i % 3 === 1 ? 9.81 * dt * dt : 0); } }
  link(p, a, b, d, minOnly, m) { const A = a * 3, B = b * 3, x = p[B] - p[A], y = p[B + 1] - p[A + 1], z = p[B + 2] - p[A + 2], l = Math.hypot(x, y, z) || 1e-6; if (minOnly && l > d) return; const wa = m ? m[b] / (m[a] + m[b]) : 0.5, k = (l - d) / l; p[A] += x * k * wa; p[A + 1] += y * k * wa; p[A + 2] += z * k * wa; p[B] -= x * k * (1 - wa); p[B + 1] -= y * k * (1 - wa); p[B + 2] -= z * k * (1 - wa); }
  clip(p, o, n, R, dt, body) {
    for (let i = 0; i < n; i++) { const a = i * 3; // swept ray first so fast limbs can't tunnel
      const dx = p[a] - o[a], dy = p[a + 1] - o[a + 1], dz = p[a + 2] - o[a + 2], l = Math.hypot(dx, dy, dz); if (l > R[i] * 0.6 && this.col.ray(o[a], o[a + 1], o[a + 2], dx / l, dy / l, dz / l, l, RH)) { p[a] = RH.p.x + RH.f.x * R[i] * 0.9; p[a + 1] = RH.p.y + RH.f.y * R[i] * 0.9; p[a + 2] = RH.p.z + RH.f.z * R[i] * 0.9; }
      this.col.sphere(p[a], p[a + 1], p[a + 2], R[i], (d, x, y, z) => { const vx = p[a] - o[a], vy = p[a + 1] - o[a + 1], vz = p[a + 2] - o[a + 2], vn = vx * x + vy * y + vz * z; p[a] += x * d; p[a + 1] += y * d; p[a + 2] += z * d; if (vn < 0) { if (-vn / dt > 2.2) this.hits.push({ v: -vn / dt, i: body ? i : -1 }); const tx = vx - x * vn, ty = vy - y * vn, tz = vz - z * vn, vt = Math.hypot(tx, ty, tz), fr = Math.min(0.9, (body ? 0.5 : 0.28) * -vn / (vt + 1e-9)), e = body ? 1.1 : 1.36; // cloth on concrete: friction is a share of how hard you are pressed down, so a slam slides
         o[a] = p[a] - (vx - x * vn * e) * (1 - fr); o[a + 1] = p[a + 1] - (vy - y * vn * e) * (1 - fr); o[a + 2] = p[a + 2] - (vz - z * vn * e) * (1 - fr); } }); }
  }
  write(pose) { // joints and hints back into the pose
    const J = pose.J, H = pose.H; for (let i = 0; i < NJ * 3; i++) J[i] = this.p[i]; const g = (i, o) => o.fromArray(J, i * 3), hints = (i, v) => v.toArray(H, i * 3);
    const r = g(13, new V3()).sub(g(9, t1)).normalize(), up = g(1, new V3()).sub(g(0, t1)).normalize(), pf = new V3().crossVectors(up, r).normalize(), cr = g(6, new V3()).sub(g(3, t1)).normalize(), cf = new V3().crossVectors(up, cr).normalize(); hints(0, pf); hints(1, cf); hints(2, cf);
    for (const [a, m, e, h, d] of [[3, 4, 5, 3, cf.clone().negate()], [6, 7, 8, 4, cf.clone().negate()], [9, 10, 11, 5, pf], [13, 14, 15, 6, pf]]) { g(a, t1).add(g(e, t2)).multiplyScalar(0.5); g(m, t3).sub(t1); const l = t3.length(); t3.multiplyScalar(1 / (l || 1)).lerp(d, clamp(1 - l / 0.09, 0, 1)).normalize(); hints(h, t3); } for (const [an, kn, h] of [[11, 10, 7], [15, 14, 8]]) { g(kn, t1).sub(g(an, t2)).normalize(); hints(h, t1); }
    const b = this.b.p, A = new V3(b[0], b[1], b[2]), B = new V3(b[3], b[4], b[5]), C = new V3(b[6], b[7], b[8]), D = new V3(b[9], b[10], b[11]), n = A.clone().add(B).multiplyScalar(0.5), zz = C.clone().sub(n).normalize(), yy = D.sub(n).addScaledVector(zz, -D.dot(zz)).normalize(), xx = new V3().crossVectors(yy, zz); pose.boardQ.setFromRotationMatrix(new Matrix4().makeBasis(xx, yy, zz)); pose.boardP.copy(n).addScaledVector(zz, 0.36).addScaledVector(yy, -0.05);
  }
}
const BR = [0.05, 0.05, 0.05, 0.04], RH = { t: 0, tri: 0, surf: 0, p: new V3(), n: new V3(), f: new V3() };
void BONES; void SURF;
