// Small-voxel models, vertex-coloured with baked corner occlusion. Shapes are functions of metres, so the same tree can
// be meshed at several voxel sizes for its levels of detail and keep its silhouette.

import * as THREE from 'three';
import { clamp, hash3, mulberry32 } from './util.js';

const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const FACES = [];
for (let d = 0; d < 6; d++) {
  const a = d >> 1, s = d & 1 ? -1 : 1, u = (a + 1) % 3, v = (a + 2) % 3, n = [0, 0, 0]; n[a] = s;
  const cs = s < 0 ? [[0, 1], [1, 1], [1, 0], [0, 0]] : [[0, 0], [1, 0], [1, 1], [0, 1]];
  FACES.push({ n, c: cs.map(([du, dv]) => { const o = [0, 0, 0], p = [0, 0, 0], q = [0, 0, 0]; o[a] = s > 0 ? 1 : 0; o[u] = du; o[v] = dv; p[u] = du ? 1 : -1; q[v] = dv ? 1 : -1; return { o, p, q }; }) });
}
const AO = [0.42, 0.62, 0.82, 1];

export class Grid {
  constructor(nx, ny, nz) { this.nx = nx; this.ny = ny; this.nz = nz; this.d = new Uint32Array(nx * ny * nz); this.g = null; }
  i(x, y, z) { return (y * this.nz + z) * this.nx + x; }
  get(x, y, z) { return x < 0 || y < 0 || z < 0 || x >= this.nx || y >= this.ny || z >= this.nz ? 0 : this.d[this.i(x, y, z)]; }
  /** colour is 0xRRGGBB; add GLOW to make it a light source */
  set(x, y, z, c) { if (x >= 0 && y >= 0 && z >= 0 && x < this.nx && y < this.ny && z < this.nz) this.d[this.i(x, y, z)] = c | 0x1000000; }
  box(x0, y0, z0, x1, y1, z1, c) { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.set(x, y, z, typeof c === 'function' ? c(x, y, z) : c); }
  clear(x, y, z) { if (this.get(x, y, z)) this.d[this.i(x, y, z)] = 0; }
  /** Lay snow on every voxel open to the sky. */
  snow(chance = 1, color = 0xeef4fb, deep = 0) {
    for (let z = 0; z < this.nz; z++) for (let x = 0; x < this.nx; x++) for (let y = this.ny - 1, open = 0; y >= 0; y--) {
      const c = this.get(x, y, z);
      if (!c) { open++; continue; }
      if (open > 0 && !(c & GLOW) && hash3(x, y, z) < chance) { this.set(x, y, z, color); if (deep && hash3(z, y, x) < deep && this.get(x, y - 1, z)) this.set(x, y - 1, z, 0xd5e1f0); }
      open = 0;
    }
  }
  mesh(size, ox, oy, oz, { jitter = 0.09, glow = false } = {}) {
    const pos = [], nor = [], col = [], gl = [], ind = [], { nx, ny, nz } = this;
    for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
      const c = this.d[this.i(x, y, z)];
      if (!c) continue;
      const sh = 1 - jitter / 2 + hash3(x, y, z) * jitter, r = lin((c >> 16) & 255) * sh, g = lin((c >> 8) & 255) * sh, b = lin(c & 255) * sh, lit = c & GLOW ? 1 : 0;
      for (let f = 0; f < 6; f++) {
        const F = FACES[f], ax = x + F.n[0], ay = y + F.n[1], az = z + F.n[2];
        if (this.get(ax, ay, az) || (f === 3 && y === 0)) continue;
        const vb = pos.length / 3, ao = [];
        for (const C of F.c) {
          const s1 = this.get(ax + C.p[0], ay + C.p[1], az + C.p[2]) ? 1 : 0, s2 = this.get(ax + C.q[0], ay + C.q[1], az + C.q[2]) ? 1 : 0, cr = this.get(ax + C.p[0] + C.q[0], ay + C.p[1] + C.q[1], az + C.p[2] + C.q[2]) ? 1 : 0;
          const a = s1 && s2 ? 0 : 3 - s1 - s2 - cr, k = lit ? 1 : AO[a]; ao.push(a);
          pos.push((x + C.o[0]) * size + ox, (y + C.o[1]) * size + oy, (z + C.o[2]) * size + oz); nor.push(F.n[0] * 127, F.n[1] * 127, F.n[2] * 127);
          col.push(r * k * 65535, g * k * 65535, b * k * 65535); gl.push(lit * 255);
        }
        if (ao[0] + ao[2] < ao[1] + ao[3]) ind.push(vb + 1, vb + 2, vb + 3, vb + 1, vb + 3, vb); else ind.push(vb, vb + 1, vb + 2, vb, vb + 2, vb + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nor), 3, true));
    geo.setAttribute('color', new THREE.BufferAttribute(new Uint16Array(col.map((v) => Math.min(65535, v))), 3, true));
    if (glow) geo.setAttribute('aGlow', new THREE.BufferAttribute(new Uint8Array(gl), 1, true));
    geo.setIndex(ind.length && pos.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(ind), 1) : ind); geo.computeBoundingSphere();
    return geo;
  }
}
export const GLOW = 0x2000000;
const mixc = (a, b, t) => { const f = (s) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t) << s; return f(16) | f(8) | f(0); };

/** Rasterise a metric shape function (x, y, z) -> colour or 0 into a mesh at the given voxel size. */
function raster(fn, R, H, size, { snow = 0.9, deep = 0, below = 0.6 } = {}) {
  const n = Math.ceil((R * 2) / size) | 1, ny = Math.ceil((H + below) / size), G = new Grid(n, ny, n), h = (n * size) / 2;
  for (let y = 0; y < ny; y++) for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    const c = fn((x + 0.5) * size - h, (y + 0.5) * size - below, (z + 0.5) * size - h, size);
    if (c) G.set(x, y, z, c);
  }
  if (snow) G.snow(snow, 0xeef4fb, deep);
  return G.mesh(size, -h, -below, -h);
}

/* ------------------------------------------------------------------ trees */
function spruce(seed) {
  const r = mulberry32(seed), H = 8.2 + r() * 2.6, Rm = 1.75 + r() * 0.4, tier = 1.05 + r() * 0.2, ph = r() * 6, tip = 0.93, tw = r() * 2 - 1;
  const fn = (x, y, z, s) => {
    const d = Math.hypot(x, z), a = Math.atan2(z, x);
    if (d < Math.max(s * 0.55, 0.2 - y * 0.012) && y < (s > 0.6 ? 1.9 : H * 0.6)) return mixc(0x4a3524, 0x6b4d33, hash3(x * 9 | 0, y * 9 | 0, z * 9 | 0));
    if (y < 1.35) return 0;
    const t = (y - 1.35) / (H - 1.35), p = ((y - 1.35) / tier) % 1; if (t > (s > 0.3 ? tip : 1)) return 0;
    const cone = Rm * Math.pow(1 - t, 0.7), rr = Math.max(s * 0.52, cone * (1.16 - 0.5 * p) + (0.2 * Math.sin(a * 5 + ph + y * tw) + 0.13 * Math.sin(a * 9 - ph * 2)) * (1 - t) + 0.1);
    if (d > rr) return 0;
    if (p < 0.2 && d > rr * 0.8 && Math.sin(a * 7 + ph * 3 + y) > 0.1) return 0;   // ragged bough tips
    const edge = clamp(d / (rr + 0.01), 0, 1);
    return mixc(mixc(0x244d33, 0x42805a, edge), 0x5fa56b, hash3(x * 7 | 0, y * 5 | 0, z * 7 | 0) * 0.35);
  };
  return { fn, R: Rm + 0.5, H: H + 0.4, snow: 0.6, deep: 0.12 };
}
function larch(seed) {
  const r = mulberry32(seed), H = 8.6 + r() * 2.2, Rm = 1.5 + r() * 0.35, ph = r() * 6;
  const fn = (x, y, z, s) => {
    const d = Math.hypot(x, z), a = Math.atan2(z, x);
    if (d < Math.max(s * 0.55, 0.18 - y * 0.01) && y < (s > 0.6 ? 2.2 : H * 0.6)) return mixc(0x5a4334, 0x7d624c, hash3(x * 9 | 0, y * 9 | 0, z * 9 | 0));
    if (y < 1.8) return 0;
    const t = (y - 1.8) / (H - 1.8), p = ((y - 1.8) / 0.95) % 1; if (t > 1) return 0;
    const rr = Math.max(s * 0.52, Rm * Math.pow(1 - t, 0.66) * (1.05 - 0.4 * p) + 0.22 * (1 - t) * Math.sin(a * 4 + ph + y * 1.7));
    if (d > rr || (p > 0.72 && s < 0.6 && d > rr * 0.5)) return 0;
    if (hash3(Math.round(x / s) + 40, Math.round(y / s), Math.round(z / s) + 40) < 0.14) return 0;
    return mixc(0xc67a1e, 0xf4bb3e, clamp(d / rr * 0.7 + hash3(x * 5 | 0, y * 5 | 0, z * 5 | 0) * 0.45, 0, 1));
  };
  return { fn, R: Rm + 0.5, H: H + 0.3, snow: 0.42, deep: 0 };
}
function birch(seed) {
  const r = mulberry32(seed), H = 7 + r() * 2, blobs = [];
  for (let i = 0; i < 6; i++) { const a = r() * 6.28, y = 3.4 + (i / 6) * (H - 3.6), q = (0.5 + r() * 0.9) * (1 - i * 0.08); blobs.push([Math.cos(a) * q, y, Math.sin(a) * q, 0.62 + r() * 0.45]); }
  const bend = (r() - 0.5) * 0.05;
  const fn = (x, y, z, s) => {
    const cx = bend * y * y * 0.4, d = Math.hypot(x - cx, z);
    if (d < Math.max(s * 0.55, 0.15) && y < H - 0.7) return hash3(Math.round(x / s), Math.round(y / s), Math.round(z / s)) < 0.17 ? 0x2c2a2b : 0xe6e2da;
    for (const b of blobs) {
      const e = Math.hypot((x - b[0] - cx) / b[3], (y - b[1]) / (b[3] * 1.15), (z - b[2]) / b[3]);
      if (e < 1 && hash3(Math.round(x / s) + 9, Math.round(y / s), Math.round(z / s) + 9) > 0.2) return mixc(0xd99024, 0xffd05a, clamp(e * 0.6 + hash3(x * 6 | 0, y * 6 | 0, z * 6 | 0) * 0.5, 0, 1));
      if (Math.abs(y - b[1] + 0.4 + Math.hypot(b[0], b[2]) * 0.4 * (1 - d / 1.4)) < s * 0.55 && Math.abs(x * b[2] - z * b[0]) < s * 0.7 && x * b[0] + z * b[2] > 0 && d < Math.hypot(b[0], b[2])) return 0xb9b2a8;
    }
    return 0;
  };
  return { fn, R: 2.4, H: H + 0.4, snow: 0.45, deep: 0 };
}
function dead(seed) {
  const r = mulberry32(seed), H = 6.4 + r() * 2.4, br = [];
  for (let i = 0; i < 9; i++) br.push([r() * 6.28, 1.8 + r() * (H - 2.6), 0.7 + r() * 1.1, 0.35 + r() * 0.5]);
  const fn = (x, y, z, s) => {
    const d = Math.hypot(x, z), c = mixc(0x3a302b, 0x5e5049, hash3(x * 9 | 0, y * 9 | 0, z * 9 | 0));
    if (d < Math.max(s * 0.55, 0.23 - y * 0.02) && y < H) return c;
    for (const b of br) { const l = x * Math.cos(b[0]) + z * Math.sin(b[0]), o = Math.abs(-x * Math.sin(b[0]) + z * Math.cos(b[0])); if (l > 0 && l < b[2] && o < s * 0.6 && Math.abs(y - b[1] - l * b[3]) < s * 0.6) return c; }
    return 0;
  };
  return { fn, R: 1.9, H: H + 0.2, snow: 0.6, deep: 0 };
}
const KIND = { spruce, larch, birch, dead };
const cache = new Map();
/** Geometry for one tree species/variant at detail level 0 (near) .. 2 (far). */
export function treeGeometry(kind, variant, lod) {
  const key = kind + variant + lod;
  if (!cache.has(key)) { const t = KIND[kind](101 + variant * 37 + kind.length * 7); cache.set(key, raster(t.fn, t.R, t.H, [0.21, 0.42, 0.9][lod], { snow: t.snow, deep: lod === 0 ? t.deep : 0 })); }
  return cache.get(key);
}
export function farTreeGeometry() {
  if (!cache.has('far')) {
    const g = new Grid(5, 7, 5), G = 0x24493a;
    g.box(2, 0, 2, 2, 6, 2, G); g.box(1, 1, 1, 3, 2, 3, G); g.box(0, 1, 1, 4, 1, 3, G); g.box(1, 1, 0, 3, 1, 4, G); g.box(1, 3, 2, 3, 4, 2, G); g.box(2, 3, 1, 2, 4, 3, G); g.snow(0.8);
    cache.set('far', g.mesh(1.25, -3.125, -1, -3.125));
  }
  return cache.get('far');
}
export function rockGeometry(variant) {
  const key = 'rock' + variant;
  if (!cache.has(key)) {
    const r = mulberry32(300 + variant), R = 0.95 + variant * 0.45, k = [];
    for (let i = 0; i < 7; i++) { const a = r() * 6.28, b = r() * 1.6 - 0.4; k.push([Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b), 0.72 + r() * 0.3]); }
    const fn = (x, y, z) => {
      const q = [x / R, (y - 0.05) / (R * 0.8), z / R]; if (Math.hypot(...q) > 1.12) return 0;
      for (const p of k) if (q[0] * p[0] + q[1] * p[1] + q[2] * p[2] > p[3]) return 0;
      return mixc(0x55565f, 0x8a8a92, hash3(x * 4 | 0, y * 5 | 0, z * 4 | 0) * 0.7 + clamp(y / R, 0, 1) * 0.3);
    };
    cache.set(key, raster(fn, R * 1.15, R * 1.2, 0.2, { snow: 0.97, deep: 0.6, below: 0.6 }));
  }
  return cache.get(key);
}

/* ------------------------------------------------------------------ buildings (0.5 m voxels) */
const plank = (x, y) => (y % 2 ? 0x9c6a3e : 0xb07b49) - ((x * 7 + y * 3) % 5 === 0 ? 0x0a0806 : 0), beam = 0x4b3423, stone = (x, y, z) => mixc(0x6b6a70, 0x97969b, hash3(x >> 1, y >> 1, z >> 1)), pane = 0xffc873 | GLOW;
export function lodgeGeometry(W, D) {
  const w = W * 2, d = D * 2, m = 6, G = new Grid(w + m * 2 + 6, 38, d + m * 2), X0 = m + 6, Z0 = m, X1 = X0 + w - 1, Z1 = Z0 + d - 1, F = 6, WH = F + 13;
  G.box(X0, 0, Z0, X1, F, Z1, stone);
  for (let y = F + 1; y <= WH; y++) for (let x = X0; x <= X1; x++) for (let z = Z0; z <= Z1; z++) {
    if (x > X0 && x < X1 && z > Z0 && z < Z1) continue;
    const corner = (x < X0 + 2 || x > X1 - 2) && (z < Z0 + 2 || z > Z1 - 2), t = x === X0 || x === X1 ? z - Z0 : x - X0, yy = y - F, floor = yy === 7;
    let c = corner || floor ? beam : plank(t, y);
    const q = t % 6, wy = (yy >= 2 && yy <= 5) || (yy >= 9 && yy <= 12);
    if (!corner && wy && q >= 1 && q <= 4) c = q === 1 || q === 4 || yy === 2 || yy === 5 || yy === 9 || yy === 12 ? 0x5c3d24 : pane;
    G.set(x, y, z, c);
  }
  // porch on the piste side: deck, posts, balcony
  const zm = Z0 + (d >> 1);
  G.box(X0 - 6, F - 1, Z0 + 2, X0 - 1, F, Z1 - 2, (x, y, z) => (z % 2 ? 0x8d6238 : 0x9d7044));
  for (const z of [Z0 + 2, Z0 + 9, Z1 - 9, Z1 - 2]) G.box(X0 - 6, 0, z, X0 - 6, F + 7, z, beam);
  G.box(X0 - 6, F + 7, Z0 + 1, X0 - 1, F + 7, Z1 - 1, beam); for (let z = Z0 + 1; z < Z1; z++) if (z % 2) G.box(X0 - 6, F + 8, z, X0 - 6, F + 9, z, 0x6b4a2d); G.box(X0 - 6, F + 10, Z0 + 1, X0 - 6, F + 10, Z1 - 1, beam);
  G.box(X0, F + 1, zm - 2, X0, F + 5, zm + 1, (x, y, z) => (z === zm - 2 || z === zm + 1 || y === F + 5 ? beam : y > F + 3 ? pane : 0x7a3b28));
  for (let i = 0; i < 5; i++) G.box(X0 - 2, F + 1, Z0 + 4 + i, X0 - 2, F + 4 + (i % 2), Z0 + 4 + i, [0xd8402c, 0x2f7fe0, 0xf2c23c, 0x2a8f8c, 0xf08a3c][i]);
  for (let zl = Z0 - 4, zr = Z1 + 4, y = WH; zl <= zr; zl++, zr--, y += 1) { const yy = WH - 1 + Math.floor((zl - Z0 + 4) * 0.72); G.box(X0 - 3, yy, zl, X1 + 3, yy + 1, zl, 0x46536b); G.box(X0 - 3, yy, zr, X1 + 3, yy + 1, zr, 0x46536b);
    for (let z = Math.max(zl + 1, Z0); z < Math.min(zr, Z1 + 1); z++) for (const x of [X0, X1]) { const win = Math.abs(z - zm) < 4 && yy > WH + 1 && yy < WH + 6; G.set(x, yy, z, win ? pane : plank(z, yy)); G.set(x, yy + 1, z, win ? pane : plank(z, yy + 1)); } void y; }
  G.box(X1 - 9, F, Z0 + 5, X1 - 6, 35, Z0 + 8, stone);
  G.snow(1); for (let x = X0 - 3; x <= X1 + 3; x++) for (const z of [Z0 - 4, Z1 + 4]) if (hash3(x, 1, z) < 0.45) G.set(x, WH - 2 - (hash3(x, 2, z) < 0.4 ? 1 : 0), z, 0xd6ecfa);
  return { geo: G.mesh(0.5, -X0 * 0.5, -F * 0.5 - 0.5, -Z0 * 0.5, { glow: true }), smoke: [(X1 - 7 - X0) * 0.5, (35 - F) * 0.5, (Z0 + 7 - Z0) * 0.5] };
}
export function gateGeometry(kind, half) {
  const s = 0.4, hw = Math.round(half / s), n = hw * 2 + 5, top = kind === 'start' ? 14 : 19, G = new Grid(n, top + 10, 5), c = n >> 1, y0 = 5;
  for (const sg of [-1, 1]) for (let y = 0; y < y0 + top; y++) for (let x = 0; x < 3; x++) for (let z = 1; z < 4; z++) G.set(c + sg * hw + (x - 1), y, z, y % 5 === 0 ? 0x4d382a : mixc(0x7a5a44, 0x946f54, hash3(x, y, z)));
  G.box(c - hw - 1, y0 + top, 1, c + hw + 1, y0 + top + 1, 3, 0x4b3423);
  for (let x = c - hw + 2; x <= c + hw - 2; x++) for (let y = 0; y < 5; y++) {
    let col;
    if (kind === 'start') col = y === 0 || y === 4 ? 0xfff0d8 : 0xe87a2c; else col = ((x >> 1) + (y >> 1)) % 2 ? 0x1c1c22 : 0xf4f4f4;
    G.set(x, y0 + top - 1 - y, 2, col);
  }
  for (let x = c - hw; x <= c + hw; x += 4) G.set(x, y0 + top - 6, 2, 0xffcf7d | GLOW);
  G.snow(1);
  return G.mesh(s, (-n * s) / 2, -y0 * s, -2.5 * s, { glow: true });
}
export function personGeometry() {
  const G = new Grid(5, 13, 4), J = 0xffffff;     // white parts take the instance colour
  G.box(1, 0, 1, 1, 4, 2, 0x2b3350); G.box(3, 0, 1, 3, 4, 2, 0x2b3350); G.box(1, 5, 1, 3, 9, 2, J); G.box(0, 6, 1, 0, 9, 2, J); G.box(4, 6, 1, 4, 9, 2, J); G.box(1, 10, 1, 3, 11, 2, 0xe9b891); G.box(1, 12, 1, 3, 12, 2, J);
  return G.mesh(0.145, -0.36, 0, -0.29);
}
export function chairGeometry() {
  const G = new Grid(9, 14, 5); G.box(4, 5, 2, 4, 13, 2, 0x3a3f4a); G.box(0, 2, 1, 8, 2, 3, 0x7a4a2a); G.box(0, 3, 1, 8, 5, 1, 0x8a5630); for (const x of [0, 8]) G.box(x, 2, 1, x, 5, 3, 0x3a3f4a); G.snow(0.7);
  return G.mesh(0.24, -1.08, -3.3, -0.6);
}

