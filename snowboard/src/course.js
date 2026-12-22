// Builds a mountain from a map spec (see maps.js). One analytic height function is sampled into a 0.5 m grid that
// both the physics (through a cubic B-spline, so it is C2 smooth) and the snow mesh read, so the board really sits on
// what you see. Everything that stands on the hill (kickers, rails, trees, rocks, lanterns) is placed here too.
// Course space is (x, d): x across the hill, d metres downhill from the gate. World z = -d.
// No DOM, no three.js: the headless tests import this.

import { clamp, lerp, smooth, fbm, ridged, mulberry32, win } from './util.js';

export const SURF = { PISTE: 0, POWDER: 1, PARK: 2, ICE: 3, ROCK: 4 };
export const PS = 0.5;            // physics / mesh grid step
export const D0 = -36;            // the detailed hill starts this far behind the gate
export const FLOOR = 15;          // valley floor
const DEG = Math.PI / 180, PD0 = -120, PSTEP = 0.25;

/* ------------------------------------------------------------------ the shape of one hill */
export function makeShape(spec) {
  const XH = spec.xh || 72, D1 = D0 + 36 * Math.ceil((spec.length - D0) / 36), FINISH = spec.finish;
  const PN = Math.round((D1 + 700 - PD0) / PSTEP);

  /* fall line: integrate slope angles (positive = descending) */
  const K = spec.slope, prof = new Float32Array(PN + 1);
  const slopeDeg = (d) => {
    if (d <= K[0][0]) return K[0][1];
    for (let i = 0; i < K.length - 1; i++) if (d < K[i + 1][0]) return lerp(K[i][1], K[i + 1][1], smooth(K[i][0], K[i + 1][0], d));
    return K[K.length - 1][1];
  };
  {
    let h = 0;
    for (let i = 0; i <= PN; i++) { prof[i] = h; h -= Math.tan(slopeDeg(PD0 + (i + 0.5) * PSTEP) * DEG) * PSTEP; }
    const shift = 30 - prof[Math.round((FINISH - PD0) / PSTEP)];
    for (let i = 0; i <= PN; i++) prof[i] += shift;
  }
  const profile = (d) => {
    if (d < PD0) return prof[0] - (PD0 - d) * 0.9;
    const f = Math.min((d - PD0) / PSTEP, PN - 1e-3), i = f | 0;
    return prof[i] + (prof[i + 1] - prof[i]) * (f - i);
  };

  /* centreline and its curvature (for banking) */
  const CSTEP = 0.5, CN = Math.round((D1 + 700 - PD0) / CSTEP), cxT = new Float32Array(CN + 1), cppT = new Float32Array(CN + 1);
  const raw = spec.center || (() => 0);
  for (let i = 0; i <= CN; i++) {
    const d = PD0 + i * CSTEP;
    cxT[i] = raw(d); cppT[i] = (raw(d + 1.5) - 2 * raw(d) + raw(d - 1.5)) / 2.25;
  }
  const tab = (T, d) => { const f = clamp((d - PD0) / CSTEP, 0, CN - 1e-3), i = f | 0; return T[i] + (T[i + 1] - T[i]) * (f - i); };
  const centerX = (d) => tab(cxT, d);
  const halfWidth = (d) => {
    let w = spec.width ? spec.width(d) : 17;
    w = lerp(9, w, smooth(6, 30, d));
    return lerp(w, Math.max(w, 34), smooth(FINISH - 16, FINISH + 18, d));
  };

  /* kickers */
  const kickers = (spec.kickers || []).map((k) => ({ sh: k.len * 1.6, ...k, x: raw(k.d) + (k.xo || 0) }));
  const kLat = (k, x) => 1 - smooth(k.w / 2 - Math.min(1.8, k.w * 0.22), k.w / 2, Math.abs(x - k.x));
  const kickerH = (x, d) => {
    let h = 0;
    for (const k of kickers) {
      if (d < k.d - k.len || d > k.d + k.sh || Math.abs(x - k.x) > k.w / 2) continue;
      const lat = kLat(k, x);
      if (d <= k.d) { const t = (d - (k.d - k.len)) / k.len; h += k.h * t * t * lat; }
      else h += k.h * 0.9 * (1 - smooth(0, k.sh, d - k.d)) * lat;
    }
    return h;
  };

  /* halfpipe: elliptic transitions carved into the slope */
  const pipe = spec.pipe ? { w: 18, depth: 5, flat: 4, ...spec.pipe } : null;
  const PC = 0.95, PQ = 1 - Math.sqrt(1 - PC * PC);
  const pipeFade = (d) => (pipe ? win(d, pipe.d0, pipe.d0 + 16, pipe.d1 - 8, pipe.d1 + 6) : 0);
  const pipeCut = (a, d) => {
    const f = pipeFade(d);
    if (f <= 0) return 0;
    const half = pipe.w / 2;
    if (a >= half) return 0;
    const t = clamp((a - pipe.flat / 2) / (half - pipe.flat / 2), 0, 1);
    return -f * pipe.depth * (1 - (1 - Math.sqrt(1 - PC * PC * t * t)) / PQ);
  };

  const gullyW = spec.gully || (() => 0), chute = spec.walls || null;
  const pads = (spec.pads || []).map((p) => ({ ...p, y: profile(p.dy !== undefined ? p.dy : (p.d0 + p.d1) / 2) + (p.lift || 0) }));

  function localH(x, d) {
    const cx = centerX(d), w = halfWidth(d), u = x - cx, a = Math.abs(u), out = Math.max(0, a - w);
    const base = smooth(FINISH - 20, FINISH + 28, d);
    let bank;
    if (chute) {
      const k = chute(d);                                    // 1 = rock walls, 0 = open slope
      const o = Math.min(out, 60), wall = (o * o) / (o + 3.5) * 1.55, cap = 24 + (wall - 24) * 0.42;
      bank = lerp(0.1 * Math.pow(o, 1.15), wall < 24 ? wall : cap, k) + 0.012 * Math.min(a, w) ** 2 * k;
      if (k > 0.02 && out > 1.5) bank += k * ridged(x * 0.035 + 9, d * 0.022 - 4, 3) * 9 * smooth(1.5, 16, out);
    } else {
      const o = Math.min(out, 58), g = gullyW(d);
      bank = (spec.bank === undefined ? 0.16 : spec.bank) * Math.pow(o, 1.22) + 0.004 * Math.min(a, w) ** 2;
      if (g > 0) bank = lerp(bank, Math.max(bank, Math.min(0.17 * out * out, 3.4 + 0.22 * o)), g);
      if (spec.rim) bank += spec.rim * smooth(44, XH, Math.abs(x)) ** 2;
    }
    bank *= 1 - 0.8 * base;
    let h = profile(d) + bank;
    if (spec.rollers) h += spec.rollers(d) * (1 - smooth(w - 2, w + 8, a));
    if (!spec.flatBends) h -= clamp(tab(cppT, d), -0.05, 0.05) * 4.2 * clamp(u, -w - 3, w + 3);
    const off = smooth(w - 1, w + 12, a) * (1 - 0.7 * base) * (1 - smooth(D1, D1 + 90, d)), bump = spec.bumps === undefined ? 1 : spec.bumps;
    if (off > 0.001) h += fbm(x * 0.045 + 3.1, d * 0.045 - 7.7, 3) * 2.6 * off * bump;
    if (a > w) h += fbm(x * 0.17, d * 0.17 + 9, 2) * 0.32 * smooth(w, w + 5, a) * bump;
    h += fbm(x * 0.03 + 11, d * 0.03 + 50, 2) * 0.3;
    if (spec.extra) h += spec.extra(x, d, u, a, w) * (1 - base);
    if (pipe) h += pipeCut(a, d);
    const ax = Math.abs(x);
    if (ax > XH + 8) h -= (ax - XH - 8) * (spec.flank || 0.62);
    for (const p of pads) {
      const px = Math.max(p.x0 - x, 0, x - p.x1), pd = Math.max(p.d0 - d, 0, d - p.d1), r = Math.hypot(px, pd), m = p.margin || 9;
      if (r < m) h = lerp(p.y, h, smooth(1, m, r));
    }
    return h;
  }

  /** Terrain height at course position (x, d): valid everywhere, including the far backdrop. */
  const midD = D1 / 2, ring0 = Math.max(400, D1 / 2 + 130);
  function terrainH(x, d) {
    let h = localH(x, d);
    if (kickers.length) h += kickerH(x, d);
    if (Math.abs(x) <= XH + 8 && d >= D0 - 8 && d <= D1 + 8) return h;
    if (spec.crags) h += spec.crags * ridged(x * 0.006 + 2, d * 0.006 + 7, 4) * smooth(XH + 8, XH + 130, Math.abs(x)) * smooth(FLOOR + 20, FLOOR + 160, h);
    if (h < FLOOR) h = FLOOR;
    const R = Math.hypot(x, d - midD);
    if (R > ring0) {
      const ang = Math.abs(Math.atan2(x, d - midD)), m = smooth(ring0, ring0 + 650, R) * smooth(0.16, 0.7, ang);
      if (m > 0) { const wx = fbm(x * 0.0011, d * 0.0011 + 40, 2) * 260, wd = fbm(x * 0.0011 - 60, d * 0.0011, 2) * 260, r = ridged((x + wx) * 0.00085 + 5, (d + wd) * 0.00085 - 3, 6), b = fbm(x * 0.0007 + 20, d * 0.0007, 3) * 0.5 + 0.5; h += m * ((r * 0.72 + b * 0.42) * (spec.peaks || 420) * 0.92 + 24); }
    }
    return h;
  }
  return { spec, XH, D1, FINISH, profile, slopeDeg, centerX, halfWidth, kickers, kLat, pipe, pipeFade, pads, localH, terrainH,
    isLake: (x, d) => localH(x, d) <= FLOOR };
}

export function sectionAt(spec, d) {
  let s = spec.sections[0];
  for (const c of spec.sections) if (d >= c[0] - 4) s = c;
  return s[1];
}

/* ------------------------------------------------------------------ build */
/** Build a course from a map spec. `onProgress(fraction)` may return a promise so the caller can yield. */
export async function buildCourse(spec, onProgress = () => {}) {
  const shape = makeShape(spec), { XH, D1, FINISH, centerX, halfWidth, terrainH, kickers, pipe } = shape;
  const NPX = Math.round((XH * 2) / PS) + 1, NPD = Math.round((D1 - D0) / PS) + 1;
  const PH = new Float32Array(NPX * NPD);
  for (let j = 0; j < NPD; j++) {
    const d = D0 + j * PS;
    for (let i = 0; i < NPX; i++) PH[j * NPX + i] = terrainH(-XH + i * PS, d);
    if ((j & 63) === 0) await onProgress(0.7 * (j / NPD));
  }

  /** Smooth height + gradient at world (x, z). Writes out.h, out.gx, out.gz. */
  function sample(x, z, out) {
    const fx = clamp((x + XH) / PS, 1, NPX - 3.001), fd = clamp((-z - D0) / PS, 1, NPD - 3.001);
    const ix = fx | 0, id = fd | 0, tx = fx - ix, td = fd - id;
    const tx2 = tx * tx, tx3 = tx2 * tx, td2 = td * td, td3 = td2 * td, ux = 1 - tx, ud = 1 - td;
    const wx0 = (ux * ux * ux) / 6, wx1 = (3 * tx3 - 6 * tx2 + 4) / 6, wx2 = (-3 * tx3 + 3 * tx2 + 3 * tx + 1) / 6, wx3 = tx3 / 6;
    const ex0 = -0.5 * ux * ux, ex1 = 1.5 * tx2 - 2 * tx, ex2 = -1.5 * tx2 + tx + 0.5, ex3 = 0.5 * tx2;
    const wd0 = (ud * ud * ud) / 6, wd1 = (3 * td3 - 6 * td2 + 4) / 6, wd2 = (-3 * td3 + 3 * td2 + 3 * td + 1) / 6, wd3 = td3 / 6;
    const ed0 = -0.5 * ud * ud, ed1 = 1.5 * td2 - 2 * td, ed2 = -1.5 * td2 + td + 0.5, ed3 = 0.5 * td2;
    let h = 0, hx = 0, hd = 0, r = (id - 1) * NPX + ix - 1, a, b;
    a = PH[r] * wx0 + PH[r + 1] * wx1 + PH[r + 2] * wx2 + PH[r + 3] * wx3;
    b = PH[r] * ex0 + PH[r + 1] * ex1 + PH[r + 2] * ex2 + PH[r + 3] * ex3;
    h += a * wd0; hx += b * wd0; hd += a * ed0; r += NPX;
    a = PH[r] * wx0 + PH[r + 1] * wx1 + PH[r + 2] * wx2 + PH[r + 3] * wx3;
    b = PH[r] * ex0 + PH[r + 1] * ex1 + PH[r + 2] * ex2 + PH[r + 3] * ex3;
    h += a * wd1; hx += b * wd1; hd += a * ed1; r += NPX;
    a = PH[r] * wx0 + PH[r + 1] * wx1 + PH[r + 2] * wx2 + PH[r + 3] * wx3;
    b = PH[r] * ex0 + PH[r + 1] * ex1 + PH[r + 2] * ex2 + PH[r + 3] * ex3;
    h += a * wd2; hx += b * wd2; hd += a * ed2; r += NPX;
    a = PH[r] * wx0 + PH[r + 1] * wx1 + PH[r + 2] * wx2 + PH[r + 3] * wx3;
    b = PH[r] * ex0 + PH[r + 1] * ex1 + PH[r + 2] * ex2 + PH[r + 3] * ex3;
    h += a * wd3; hx += b * wd3; hd += a * ed3;
    out.h = h; out.gx = hx / PS; out.gz = -hd / PS;
    return out;
  }
  const _s = { h: 0, gx: 0, gz: 0 };
  const heightAt = (x, z) => sample(x, z, _s).h;

  /* surface masks per grid node: groomed, rock, plus a type the physics reads */
  const gGroom = new Uint8Array(NPX * NPD), gRock = new Uint8Array(NPX * NPD), gAO = new Uint8Array(NPX * NPD).fill(255), gLight = new Uint8Array(NPX * NPD), surf = new Uint8Array(NPX * NPD);
  const ungroomed = !!spec.ungroomed, ponds = spec.ponds || [];
  for (let j = 0; j < NPD; j++) {
    const d = D0 + j * PS, cx = centerX(d), w = halfWidth(d), base = smooth(FINISH - 30, FINISH, d);
    for (let i = 0; i < NPX; i++) {
      const x = -XH + i * PS, q = j * NPX + i, a = Math.abs(x - cx), out = a - w;
      const i0 = Math.max(0, i - 1), i1 = Math.min(NPX - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(NPD - 1, j + 1);
      const slope = Math.hypot((PH[j * NPX + i1] - PH[j * NPX + i0]) / ((i1 - i0) * PS), (PH[j1 * NPX + i] - PH[j0 * NPX + i]) / ((j1 - j0) * PS));
      let g = (1 - smooth(-1.2, 0.8, out)) * (ungroomed ? base : 1), rk = 0;
      rk = Math.max(smooth(1.0, 1.3, slope) * smooth(0.5, 3, out), smooth(1.9, 2.5, slope) * (pipe && a < pipe.w / 2 + 1 && shape.pipeFade(d) > 0 ? 0 : 1));
      if (d < -8 && slope > 0.7) rk = Math.max(rk, smooth(0, 0.3, fbm(x * 0.09, d * 0.09, 2)));
      if (spec.rockPatches && out > 6) rk = Math.max(rk, smooth(0.42, 0.55, fbm(x * 0.05 + 3, d * 0.05, 3)) * spec.rockPatches);
      let s = g > 0.5 ? SURF.PISTE : SURF.POWDER;
      for (const k of kickers) if (d > k.d - k.len - 1 && d < k.d + 2 && shape.kLat(k, x) > 0.3) { s = SURF.PARK; rk = 0; g = Math.max(g, k.natural ? 0 : 0.45); }
      if (pipe && a < pipe.w / 2 + 0.5 && shape.pipeFade(d) > 0.05) { s = SURF.PARK; rk = 0; g = Math.min(g, 0.25); }
      if (rk > 0.55) s = SURF.ROCK;
      for (const p of ponds) if (Math.hypot(x - p.x, d - p.d) < p.r) { s = SURF.ICE; g = 0; rk = 0; }
      gGroom[q] = g * 255; gRock[q] = rk * 255; surf[q] = s;
    }
    if ((j & 63) === 0) await onProgress(0.7 + 0.2 * (j / NPD));
  }
  const node = (x, z) => clamp(Math.round((-z - D0) / PS), 0, NPD - 1) * NPX + clamp(Math.round((x + XH) / PS), 0, NPX - 1);
  const surfaceAt = (x, z) => surf[node(x, z)];

  /* rails: Catmull-Rom through the control points, resampled finely so grinding round a bend is smooth */
  const rails = (spec.rails || []).map((def) => {
    const x0 = centerX(def.pts[0][0]) + (def.xo || 0);
    const C = def.pts.map(([d, off, dx]) => { const x = x0 + (dx || 0); return [x, terrainH(x, d) + off, -d]; });
    const P = [];
    const cr = (a, b, c, e, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t * t + (3 * b - a - 3 * c + e) * t * t * t);
    for (let i = 0; i < C.length - 1; i++) {
      const p0 = C[Math.max(0, i - 1)], p1 = C[i], p2 = C[i + 1], p3 = C[Math.min(C.length - 1, i + 2)];
      const n = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]) / 0.7));
      for (let k = 0; k < n; k++) {
        const t = k / n;
        P.push(def.curve ? [0, 1, 2].map((q) => cr(p0[q], p1[q], p2[q], p3[q], t)) : [0, 1, 2].map((q) => lerp(p1[q], p2[q], t)));
      }
    }
    P.push(C[C.length - 1]);
    const L = [0], T = [];
    for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]));
    for (let i = 0; i < P.length; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      T.push([(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l]);
    }
    let xa = 1e9, xb = -1e9;
    for (const p of P) { xa = Math.min(xa, p[0]); xb = Math.max(xb, p[0]); }
    const wide = def.kind === 'box' ? 0.5 : def.kind === 'log' ? 0.28 : 0.07;
    // pack the snow under and beside it
    for (const p of P) for (let i = -3; i <= 3; i++) { const q = node(p[0] + i * PS, p[2]); if (surf[q] !== SURF.PARK) surf[q] = SURF.PARK; gRock[q] = 0; }
    return { name: def.name, kind: def.kind, half: wide, capture: def.kind === 'box' ? 0.85 : 0.6, P, L, T, len: L[L.length - 1], xMin: xa, xMax: xb, zMax: P[0][2], zMin: P[P.length - 1][2] };
  });
  const nearRail = (x, d, m) => rails.some((r) => d > -r.zMax - 7 && d < -r.zMin + 7 && x > r.xMin - m && x < r.xMax + m);
  const onKicker = (x, d) => kickers.some((k) => d > k.d - k.len - 5 && d < k.d + k.sh + 6 && Math.abs(x - k.x) < k.w / 2 + 2.5);
  const onPad = (x, d, m) => shape.pads.some((p) => x > p.x0 - m && x < p.x1 + m && d > p.d0 - m && d < p.d1 + m);
  const onPond = (x, d) => ponds.some((p) => Math.hypot(x - p.x, d - p.d) < p.r + 5);

  /* props */
  const rnd = mulberry32(spec.seed || 1), trees = [], rocks = [], lanterns = [], colliders = [];
  const TR = spec.trees || { cell: 5.5, gap: 1.4 };
  const cell = TR.cell, jit = Math.max(0, cell - (TR.gap || 1.6));
  for (let gd = -6; gd < D1 - 6; gd += cell) for (let gx = -XH + 2.5; gx < XH - 2.5; gx += cell) {
    const x = gx + rnd() * jit, d = gd + rnd() * jit, roll = rnd(), kr = rnd(), sr = rnd(), rot = rnd() * 6.283;
    const u = x - centerX(d), a = Math.abs(u), w = halfWidth(d), out = a - w, q = node(x, -d);
    if (onKicker(x, d) || nearRail(x, d, 2.6) || onPad(x, d, 5) || onPond(x, d) || d > FINISH - 14 && a < 48) continue;
    if (d < 16 && a < 11) continue;
    let p;
    if (TR.density) p = TR.density(x, d, u, a, w, out);
    else p = out < 2.6 ? 0 : clamp(0.3 + fbm(x * 0.02 + 50, d * 0.02 - 20, 3) * 1.3, 0.04, 0.9) * smooth(14, 80, d);
    const rocky = gRock[q] > 90, y = heightAt(x, -d);
    if (rocky || roll > p) {
      const rp = spec.rockChance === undefined ? 0.06 : spec.rockChance;
      if (kr < rp && out > 3.5 && surf[q] !== SURF.ICE) { const v = (sr * 3) | 0; rocks.push({ x, d, y, r: 0.95 + v * 0.45, variant: v, rot, s: 0.85 + rnd() * 0.4 }); }
      continue;
    }
    let kind = 'spruce', acc = 0;
    for (const [k, wgt] of Object.entries(TR.mix || { spruce: 1 })) { acc += wgt; if (kr < acc) { kind = k; break; } }
    trees.push({ x, d, y, kind, variant: (sr * 997 | 0) % 3, s: 0.8 + ((sr * 31.7) % 1) * 0.5, rot, r: kind === 'birch' ? 0.26 : 0.36 });
  }
  for (const r of spec.boulders || []) { const x = centerX(r[0]) + r[1]; rocks.push({ x, d: r[0], y: heightAt(x, -r[0]), r: 0.95 + r[2] * 0.45, variant: r[2], rot: r[0], s: 1 }); }
  for (const t of trees) colliders.push({ x: t.x, z: -t.d, r: t.r * t.s, y0: t.y, h: 9 * t.s, kind: 'tree', nm: -9 });
  for (const r of rocks) colliders.push({ x: r.x, z: -r.d, r: r.r * r.s * 0.92, y0: r.y, h: (0.7 + r.variant * 0.45) * r.s, kind: 'rock', nm: -9 });

  if (spec.lanterns !== false) {
    let side = 1;
    for (let d = 18; d < FINISH + 20; d += spec.lanterns || 13) {
      side = -side;
      const x = centerX(d) + side * (halfWidth(d) + 1.6);
      if (Math.abs(x) > XH - 3 || onKicker(x, d) || nearRail(x, d, 1.2)) continue;
      lanterns.push({ x, d, y: heightAt(x, -d) });
    }
  }
  for (const l of lanterns) colliders.push({ x: l.x, z: -l.d, r: 0.16, y0: l.y, h: 2.4, kind: 'post' });
  const flags = [];
  for (const k of kickers) if (!k.natural && k.h >= 1.4) for (const s of [-1, 1]) {
    const x = k.x + s * (k.w / 2 + 0.9), d = k.d - 0.6;
    flags.push({ x, d, y: heightAt(x, -d), color: s < 0 ? 'red' : 'blue' });
    colliders.push({ x, z: -d, r: 0.12, y0: heightAt(x, -d), h: 3, kind: 'post' });
  }
  const gates = [{ kind: 'start', x: centerX(10), d: 10.5, half: 5.5 }, { kind: 'finish', x: centerX(FINISH), d: FINISH + 0.5, half: 12 }];
  for (const g of gates) {
    g.y = heightAt(g.x, -g.d);
    for (const s of [-1, 1]) { const px = g.x + s * g.half; colliders.push({ x: px, z: -g.d, r: 0.55, y0: heightAt(px, -g.d), h: 7, kind: 'post' }); }
  }
  const boxes = [];
  const lodge = shape.pads.find((p) => p.lodge) || null;
  if (lodge) boxes.push({ x0: lodge.x0, x1: lodge.x1, z0: -lodge.d1, z1: -lodge.d0, y1: lodge.y + 12 });
  // chairlift line beside the run
  let lift = null;
  if (spec.lift) {
    const sd = spec.lift.side || 1, x = sd * (spec.lift.x || 40), towers = [];
    for (let d = 6; d <= FINISH + 24; d += (FINISH + 18) / Math.round((FINISH + 18) / 62)) { const y = heightAt(x, -d); towers.push({ x, d, y, h: 9.5 }); colliders.push({ x, z: -d, r: 0.4, y0: y, h: 10, kind: 'post' }); }
    for (let i = trees.length - 1; i >= 0; i--) if (Math.abs(trees[i].x - x) < 3.4) { const t = trees.splice(i, 1)[0]; const k = colliders.findIndex((c) => c.kind === 'tree' && c.x === t.x && c.z === -t.d); if (k >= 0) colliders.splice(k, 1); }
    lift = { x, towers };
  }

  // spatial hash for the cylinder colliders
  const CELL = 8, hash = new Map(), key = (cx, cz) => cx * 8192 + cz;
  for (const c of colliders) { const k = key(Math.floor(c.x / CELL), Math.floor(c.z / CELL)); let a = hash.get(k); if (!a) hash.set(k, (a = [])); a.push(c); }
  function collidersNear(x, z, visit) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = hash.get(key(cx + i, cz + j)); if (a) for (const c of a) visit(c); }
  }

  /* contact shadows and lantern glow, baked into the grid */
  const splat = (x, d, R, fn) => {
    const ci = (x + XH) / PS, cj = (d - D0) / PS, rr = R / PS;
    for (let j = Math.max(0, Math.ceil(cj - rr)); j <= Math.min(NPD - 1, cj + rr); j++) for (let i = Math.max(0, Math.ceil(ci - rr)); i <= Math.min(NPX - 1, ci + rr); i++) {
      const t = Math.hypot(i - ci, j - cj) / rr;
      if (t < 1) fn(j * NPX + i, t);
    }
  };
  for (const t of trees) splat(t.x, t.d, 2.7 * t.s, (q, k) => { gAO[q] = Math.min(gAO[q], 255 * (t.kind === 'spruce' ? 0.56 : 0.76)) + (gAO[q] - Math.min(gAO[q], 255 * (t.kind === 'spruce' ? 0.56 : 0.76))) * smooth(0, 1, k); });
  for (const r of rocks) splat(r.x, r.d, r.r * 2, (q, k) => { gAO[q] *= 0.6 + 0.4 * smooth(0.3, 1, k); });
  for (const l of lanterns) splat(l.x, l.d, 9.5, (q, k) => { gLight[q] = Math.max(gLight[q], 255 * (1 - k) ** 1.6); });
  for (const f of spec.floods || []) splat(centerX(f[0]) + f[1], f[0], f[2] || 20, (q, k) => { gLight[q] = Math.max(gLight[q], 190 * (1 - k * k)); });
  await onProgress(1);

  const spawn = (d) => { const x = centerX(d), z = -d; return { x, y: heightAt(x, z), z }; };
  return {
    spec, shape, XH, D1, FINISH, NPX, NPD, PH, gGroom, gRock, gAO, gLight, sample, heightAt, surfaceAt, centerX, halfWidth, terrainH,
    kickers, pipe, pipeFade: shape.pipeFade, rails, trees, rocks, lanterns, flags, gates, boxes, lodge, lift, ponds: ponds.map((p) => ({ ...p, y: heightAt(p.x, -p.d) })),
    collidersNear, spawn, bounds: { xMin: -XH + 4, xMax: XH - 4, zMax: 10, zMin: -D1 + 8 },
  };
}
