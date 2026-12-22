// A fighter on stage: solves the skeleton from a pose (IK), simulates cloth and hair, and fills the bone palette.
import { mesh } from './gl.js';
import { buildFighter, FACE } from './model.js';
import { B, MAX_BONES } from './rig.js';
import { P, STANCE, evalPose } from './anim.js';
import { mat, mmul, euler, basis, xf, xd, add, sub, mul, dot, cross, norm, len, clamp, smooth, TAU } from './math.js';

const M = () => mat();
const tA = M(), tB = M();
export class Actor {
  constructor(gl, id, pal = 0) {
    this.gl = gl; this.id = id; this.pal = pal; const m = buildFighter(id, pal); this.model = m; this.rig = m.rig; this.colors = m.pal;
    this.mesh = mesh(gl, m.data); this.tex = faceTexture(gl, m.face);
    this.bones = Array.from({ length: MAX_BONES }, M); this.skin = new Float32Array(MAX_BONES * 12);
    this.world = M(); this.cur = Float32Array.from(STANCE[id]); this.off = new Float32Array(P.N); this.vo = new Float32Array(P.N); this.spd = new Float32Array(P.N); this.old = Float32Array.from(this.cur); this.goal = new Float32Array(P.N);
    this.mem = { walk: 0 }; this.key = ''; this.bt = 1; this.bl = 1; this.face = 0; this.blink = 2; this.fresh = true; this.scale = 1;
    this.ext = [[], [], [], [], [], []]; this.vel = [0, 0, 0, 0, 0]; this.flash = 0; this.aura = 0; this.fade = 1; this.pos = [0, 0, 0]; this.dir = 1;
    const R = this.rig; this.ky = R.rest[B.uaL][1] / 1.4; this.kz = (R.ua + R.fa) / 0.52; this.kl = R.rest[0][1] / 0.975; this.kx = Math.max(1, R.o.sh / 0.185); this.kh = Math.max(1, R.o.hipw / 0.095);
    this.reach = Math.min(1.15, this.kz);
    this.local = R.rest.map((r, i) => (R.parent[i] < 0 ? r.slice() : sub(r, R.rest[R.parent[i]])));
    this.pts = R.chains.map(c => c.ids.map(() => ({ p: null, q: null })).concat([{ p: null, q: null }]));
    this.canopy = 0;
  }
  free() { this.mesh.free(); this.gl.deleteTexture(this.tex); }

  // f: sim fighter (or a lookalike), t: seconds, dt: seconds of animation time to advance, al: sub-frame 0..1
  update(f, t, dt, al = 1, opt = {}) {
    const s = this.mem; const fr = dt * 60;
    if (f.state === 'walk') s.walk += Math.abs(f.vx) * fr * (f.run ? 0.0128 : 0.0168) / this.kl * (Math.sign(f.vx) === f.facing ? 1 : 1);
    evalPose(this.goal, f, s, t, al - 1);
    const key = f.state + (f.run ? 'run' : '') + (f.state === 'attack' ? f.move?.id + (f.stats?.swings || '') + (f.mf < this.lastMf ? 'n' + (this.nk = (this.nk || 0) + 1) : 'n' + (this.nk || 0)) : f.state === 'hitstun' ? (s.hits || 0) : '');
    this.lastMf = f.state === 'attack' ? f.mf : 0;
    if (key !== this.key) {
      // keep the motion that was already there: carry the pose and its speed over, and let the difference die out
      this.key = key; this.bt = 0; this.bl = Math.max(1, s.bl); const w = 3.4 / Math.max(2.4, this.bl);
      for (let i = 0; i < P.N; i++) {
        let d = this.cur[i] - this.goal[i]; if (i === P.fp || i === P.fy) d -= Math.round(d / TAU) * TAU; // take the short way round
        const lim = Math.abs(d) * w + 0.004; this.off[i] = d; this.vo[i] = clamp(this.spd[i], -lim, lim) + w * d;
      }
    }
    this.bt += fr; const w = 3.4 / Math.max(2.4, this.bl), e0 = Math.exp(-w * this.bt);
    if (this.fresh || opt.snap) { this.off.fill(0); this.vo.fill(0); }
    this.old.set(this.cur); for (let i = 0; i < P.N; i++) this.cur[i] = this.goal[i] + (this.off[i] + this.vo[i] * this.bt) * e0;
    if (fr > 0.05) for (let i = 0; i < P.N; i++) { const d = this.cur[i] - this.old[i]; this.spd[i] = this.fresh || Math.abs(d) > 2 ? 0 : d / fr; }
    const ix = this.x1 === f.x ? this.x0 + (f.x - this.x0) * al : f.x, iy = this.y1 === f.y ? this.y0 + (f.y - this.y0) * al : f.y; const y = iy / 100, x = ix / 100 - 8;
    this.pos = [x, y, opt.z || 0]; this.dir = f.facing;
    this.solve(this.cur, x, y, opt.z || 0, f.facing, t);
    this.cloth(this.fresh ? 0 : dt, t, opt.wind ?? 0.5);
    this.finish(); this.fresh = false;
    // expression
    this.blink -= dt; if (this.blink < -0.11) this.blink = 1.6 + Math.random() * 3.2;
    const st = f.state, mv = f.move;
    this.face = st === 'ko' ? FACE.ko : ['hitstun', 'juggle', 'thrown', 'crushed', 'stagger', 'down'].includes(st) ? FACE.hurt : st === 'victory' ? FACE.smile
      : st === 'attack' || st === 'counterStrike' ? (mv && (mv.super || mv.dmg >= 60) && f.mf >= mv.startup - 2 ? FACE.shout : f.mf >= (mv ? mv.startup - 1 : 0) ? FACE.attack : FACE.focus)
        : st === 'throw' ? FACE.attack : f.blocking || st === 'blockstun' || st === 'dash' ? FACE.focus : this.blink < 0 ? FACE.blink : FACE.neutral;
    if (opt.face !== undefined) this.face = opt.face;
    // extremity speeds, for trails
    const e = this.extremities(); if (dt > 0) e.forEach((p, i) => { const q = this.ext[i]; this.vel[i] = q.length ? len(sub(p, q)) / dt : 0; }); this.ext = e;
  }

  solve(p, x, y, z, face, t) {
    const R = this.rig, L = this.local, b = this.bones, kl = this.kl;
    const hips = [p[P.hx], R.rest[0][1] - p[P.hd] * kl, p[P.hz] * kl];
    // world = T * facing(mirrored for the left-facing side) * flip about the hips
    const s = this.scale, W = this.world; const ph = -face * (this.turn || 0), cp = Math.cos(ph) * s, sp = Math.sin(ph) * s; basis(tA, [-sp, 0, -cp], [0, s, 0], [face * cp, 0, -face * sp], [x, y, z]);
    if (p[P.fp] || p[P.fy]) { const a = euler(M(), p[P.fy], 0, 0, hips), q = euler(tB, 0, p[P.fp], 0); const u = mmul(M(), a, q); const v = M(); v[12] = -hips[0]; v[13] = -hips[1]; v[14] = -hips[2]; mmul(u, u.slice(), v); mmul(W, tA, u); } else W.set(tA);
    euler(b[0], p[P.hr], p[P.hr + 1], p[P.hr + 2], hips);
    euler(tB, p[P.cr] * 0.45, p[P.cr + 1] * 0.5, p[P.cr + 2] * 0.5, L[1]); mmul(b[1], b[0], tB);
    euler(tB, p[P.cr] * 0.55, p[P.cr + 1] * 0.5, p[P.cr + 2] * 0.5, L[2]); mmul(b[2], b[1], tB);
    euler(tB, p[P.head], p[P.head + 1], p[P.head + 2]);
    const n = b[3], c = b[2]; const mixv = i => norm([c[i] + tB[i], c[i + 1] + tB[i + 1], c[i + 2] + tB[i + 2]]); const ny = mixv(4), nz0 = mixv(8), nx = norm(cross(ny, nz0)); basis(n, nx, ny, cross(nx, ny), xf(c, L[3]));
    basis(b[4], [tB[0], tB[1], tB[2]], [tB[4], tB[5], tB[6]], [tB[8], tB[9], tB[10]], xf(n, L[4]));
    // weapon directions
    const wr = norm([p[P.w], p[P.w + 1], p[P.w + 2]]), wl = norm([p[P.w2], p[P.w2 + 1], p[P.w2 + 2]]);
    const hand = i => [p[i] * this.kx, p[i + 1] * this.ky, p[i + 2] * this.kz];
    const hr = hand(P.R); let hl = hand(P.L);
    this.arm(B.uaR, -1, hr, p[P.er]);
    if (R.twoHand && p[P.th] > 0) { const g = add([b[B.hdR][12], b[B.hdR][13], b[B.hdR][14]], mul(wr, R.twoHand)); const k = p[P.th]; hl = [hl[0] + (g[0] - hl[0]) * k, hl[1] + (g[1] - hl[1]) * k, hl[2] + (g[2] - hl[2]) * k]; }
    this.arm(B.uaL, 1, hl, p[P.el]);
    this.leg(B.thL, 1, p, P.fl, p[P.tl]); this.leg(B.thR, -1, p, P.fr, p[P.tr]);
    this.weapon(B.wpR, B.hdR, wr); this.weapon(B.wpL, B.hdL, wl);
    if (R.canopy) { this.canopy = p[P.op]; const o = clamp(p[P.op]); const m = b[R.canopy]; const pm = b[B.wpR]; const l = sub(R.rest[R.canopy], R.rest[B.wpR]); const sx = 0.1 + 0.9 * o, sy = 1.35 - 0.35 * o; mmul(m, pm, M()); const o3 = xf(pm, l); for (let i = 0; i < 3; i++) { m[i] *= sx; m[4 + i] *= sy; m[8 + i] *= sx; } m[12] = o3[0]; m[13] = o3[1]; m[14] = o3[2]; }
    for (const q of R.spins) { const l = sub(q.at, R.rest[q.parent]); if (q.bob) l[1] += Math.sin(t * 2.3) * q.bob; const a = t * q.speed; euler(tA, q.tilt[1], q.tilt[0], 0, l); euler(tB, q.axis === 'y' ? a : 0, 0, q.axis === 'z' ? a : 0); mmul(b[q.id], b[q.parent], mmul(M(), tA, tB)); }
  }
  two(A, T, l1, l2, pole) {
    let d = sub(T, A), D = len(d); const mx = (l1 + l2) * 0.998; if (D > mx) { d = mul(d, mx / D); D = mx; } if (D < 0.06) { d = [0, -0.06, 0]; D = 0.06; } D = Math.max(D, Math.abs(l1 - l2) + 0.01);
    const n = norm(d); let q = sub(pole, mul(n, dot(pole, n))); q = len(q) < 1e-3 ? [0, 0, 1] : norm(q);
    const a = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); const mid = add(A, add(mul(n, a), mul(q, h)));
    return [mid, add(A, mul(n, D)), q];
  }
  seg(i, a, c, front) { const y = norm(sub(a, c)); let z = sub(front, mul(y, dot(front, y))); z = len(z) < 1e-3 ? [0, 0, 1] : norm(z); const x = cross(y, z); basis(this.bones[i], x, y, z, a); }
  arm(i, s, T, flare) {
    const R = this.rig, A = xf(this.bones[2], this.local[i]); const [m, e, q] = this.two(A, T, R.ua, R.fa, [s * (0.25 + flare * 1.3), -1, -0.45]);
    const fr = mul(q, -1); this.seg(i, A, m, fr); this.seg(i + 1, m, e, fr); const d = norm(sub(e, m)); this.seg(i + 2, e, add(e, d), fr);
  }
  leg(i, s, p, k, toe) {
    const R = this.rig, A = xf(this.bones[0], this.local[i]), kl = this.kl; const pit = p[k + 3]; const g = 0.085;
    const T = [p[k] * this.kh, p[k + 1] * kl + g + (pit > 0 ? Math.sin(Math.min(1.5, pit)) * 0.09 : 0), p[k + 2] * kl]; const [m, e, q] = this.two(A, T, R.th, R.sh, [Math.sin(toe) * 0.5 + s * 0.16, 0.12, 1]);
    this.seg(i, A, m, q); this.seg(i + 1, m, e, q); euler(this.bones[i + 2], toe, pit, 0, e);
  }
  weapon(i, h, w) { const b = this.bones, o = xf(b[h], [0, -0.06, 0.0]); const y = mul(w, -1); let z = Math.abs(w[1]) > 0.8 ? [0, 0, 1] : [0, -1, 0]; z = norm(sub(z, mul(y, dot(z, y)))); basis(b[i], cross(y, z), y, z, o); }

  // Verlet chains in world space, so hair and coats react to real motion
  cloth(dt, t, wind) {
    const R = this.rig, W = this.world, b = this.bones; const s2 = this.scale * this.scale, inv = v => { const d = sub(v, [W[12], W[13], W[14]]); return [(W[0] * d[0] + W[1] * d[1] + W[2] * d[2]) / s2, (W[4] * d[0] + W[5] * d[1] + W[6] * d[2]) / s2, (W[8] * d[0] + W[9] * d[1] + W[10] * d[2]) / s2]; };
    const invd = v => norm([W[0] * v[0] + W[1] * v[1] + W[2] * v[2], W[4] * v[0] + W[5] * v[1] + W[6] * v[2], W[8] * v[0] + W[9] * v[1] + W[10] * v[2]]);
    const hc = xf(W, [b[0][12], b[0][13], b[0][14]]), cc = xf(W, [b[2][12], b[2][13], b[2][14]]); const rad = Math.max(R.o.hipw * 1.55, 0.13) * this.scale;
    const st = Math.min(2, Math.max(1, Math.round(dt * 60))), h = st ? Math.min(dt / st, 1 / 45) : 0;
    R.chains.forEach((c, ci) => {
      const pts = this.pts[ci], pb = b[c.parent], N = c.ids.length; const at = sub(c.at, R.rest[c.parent]); const a0 = xf(W, xf(pb, at)); const rd = norm(xd(W, xd(pb, c.dir))); const sg = c.seg * this.scale;
      if (!pts[0].p || len(sub(a0, pts[0].p)) > 1.4 || dt === 0) pts.forEach((q, i) => { q.p = add(a0, mul(rd, sg * i)); q.q = q.p.slice(); });
      for (let it = 0; it < st && h > 0; it++) {
        const gy = -9.8 * c.grav * h * h * 1.1; const w = (Math.sin(t * 2.1 + ci * 1.7) * 0.6 + Math.sin(t * 5.3 + ci) * 0.3 + 0.9) * wind * c.wind * h * h * 3.2;
        for (let i = 1; i <= N; i++) { const q = pts[i]; const v = mul(sub(q.p, q.q), c.drag); const vl = len(v); if (vl > 0.22) { v[0] *= 0.22 / vl; v[1] *= 0.22 / vl; v[2] *= 0.22 / vl; } q.q = q.p; q.p = [q.p[0] + v[0] + w * 1.2, q.p[1] + v[1] + gy, q.p[2] + v[2] + Math.sin(t * 3 + i + ci) * w * 0.25]; }
        pts[0].p = a0; pts[0].q = a0;
        for (let i = 1; i <= N; i++) {
          const q = pts[i], prev = pts[i - 1].p; const want = add(prev, mul(i === 1 ? rd : norm(sub(prev, pts[i - 2].p)), sg)); const k = c.stiff * (1 - (i - 1) / (N + 1) * 0.6); q.p = add(mul(q.p, 1 - k), mul(want, k));
          if (c.body && this.cur[P.fp] === 0) { const top = q.p[1] > (hc[1] + cc[1]) / 2 ? cc : hc; const dx = q.p[0] - top[0], dz = q.p[2] - top[2], d = Math.hypot(dx, dz); if (d < rad && q.p[1] < cc[1] + 0.1 && d > 1e-4) { const m = Math.min(0.05, rad - d) / d; q.p[0] += dx * m; q.p[2] += dz * m; } }
          if (q.p[1] < 0.02) q.p[1] = 0.02;
          const d = sub(q.p, prev), l = len(d) || 1; q.p = add(prev, mul(d, sg / l));
        }
      }
      let pr = pb; for (let i = 0; i < N; i++) {
        const o = inv(pts[i].p), d = invd(sub(pts[i + 1].p, pts[i].p)); const r0 = norm(xd(pr, c.dir)); const m = b[c.ids[i]];
        // rotate the parent frame by the smallest turn that takes its rest direction onto the simulated one
        const ax = cross(r0, d), cs = dot(r0, d), k = 1 / (1 + Math.max(-0.95, cs)); const rot = v => { const cv = cross(ax, v); return add(add(mul(v, cs), cv), mul(ax, dot(ax, v) * k)); };
        basis(m, norm(rot([pr[0], pr[1], pr[2]])), norm(rot([pr[4], pr[5], pr[6]])), norm(rot([pr[8], pr[9], pr[10]])), o); pr = m;
      }
    });
  }
  finish() {
    const R = this.rig, S = this.skin; for (let i = 0; i < R.n; i++) { const m = this.bones[i], r = R.rest[i], o = i * 12; for (let k = 0; k < 3; k++) { S[o + k * 4] = m[k]; S[o + k * 4 + 1] = m[k + 4]; S[o + k * 4 + 2] = m[k + 8]; S[o + k * 4 + 3] = m[k + 12] - (m[k] * r[0] + m[k + 4] * r[1] + m[k + 8] * r[2]); } }
  }
  at(bone, o = [0, 0, 0]) { return xf(this.world, xf(this.bones[bone], o)); }
  // world positions: weapon tip, left hand/tip, left foot, right foot, right hand
  extremities() { const R = this.rig; return [R.trail ? this.at(B.wpR, R.trail[1]) : this.at(B.hdR, [0, -0.1, 0]), R.dual ? this.at(B.wpL, R.trail[1]) : this.at(B.hdL, [0, -0.1, 0]), this.at(B.ftL, [0, -0.02, 0.1]), this.at(B.ftR, [0, -0.02, 0.1]), this.at(B.hdR, [0, -0.1, 0])]; }
  // the pair of points a swing trail is drawn between, for the fastest extremity
  swing() { const v = this.vel; let k = 0; for (let i = 1; i < 4; i++) if (v[i] > v[k]) k = i; const R = this.rig; if (k === 0 && R.trail) return [this.at(B.wpR, R.trail[0]), this.ext[0], v[0]]; if (k === 1 && R.dual) return [this.at(B.wpL, R.trail[0]), this.ext[1], v[1]]; const b = [B.hdR, B.hdL, B.ftL, B.ftR][k], f = b - 1; return [this.at(f, [0, -0.12, 0]), this.ext[k], v[k]]; }
}
function faceTexture(gl, cv) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t;
}
