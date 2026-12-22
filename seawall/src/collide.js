// Static triangle world: a uniform XZ grid over triangles with smooth vertex normals.
// The skater rides this directly, so any shape the builder can make is rideable.
import { Vector3 } from 'three';

export const SURF = { CONCRETE: 0, GRANITE: 1, ASPHALT: 2, WOOD: 3, METAL: 4, GRASS: 5, STAIRS: 6, WALL: 7 };

const CELL = 2;
const e1 = new Vector3(), e2 = new Vector3();

export class Collider {
  // V: 9 floats per tri, N: 9 floats per tri (vertex normals), S: surface per tri
  constructor(V, N, S) {
    this.V = Float64Array.from(V); this.N = Float32Array.from(N); this.S = Uint8Array.from(S);
    const n = this.n = S.length;
    this.F = new Float64Array(n * 3);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < n; i++) {
      const o = i * 9;
      e1.set(V[o + 3] - V[o], V[o + 4] - V[o + 1], V[o + 5] - V[o + 2]);
      e2.set(V[o + 6] - V[o], V[o + 7] - V[o + 1], V[o + 8] - V[o + 2]);
      e1.cross(e2).normalize();
      this.F[i * 3] = e1.x; this.F[i * 3 + 1] = e1.y; this.F[i * 3 + 2] = e1.z;
      for (let k = 0; k < 9; k += 3) { x0 = Math.min(x0, V[o + k]); x1 = Math.max(x1, V[o + k]); z0 = Math.min(z0, V[o + k + 2]); z1 = Math.max(z1, V[o + k + 2]); }
    }
    this.x0 = x0 - 0.1; this.z0 = z0 - 0.1;
    this.nx = Math.ceil((x1 - x0 + 0.2) / CELL) + 1; this.nz = Math.ceil((z1 - z0 + 0.2) / CELL) + 1;
    const count = new Uint32Array(this.nx * this.nz + 1);
    const each = (fn) => {
      for (let i = 0; i < n; i++) {
        const o = i * 9;
        const ax = Math.min(V[o], V[o + 3], V[o + 6]), bx = Math.max(V[o], V[o + 3], V[o + 6]);
        const az = Math.min(V[o + 2], V[o + 5], V[o + 8]), bz = Math.max(V[o + 2], V[o + 5], V[o + 8]);
        const ix1 = this.cx(bx), iz1 = this.cz(bz);
        for (let iz = this.cz(az); iz <= iz1; iz++) for (let ix = this.cx(ax); ix <= ix1; ix++) if (this.triCell(i, ix, iz)) fn(iz * this.nx + ix, i);
      }
    };
    each((c) => { count[c + 1]++; });
    for (let i = 1; i < count.length; i++) count[i] += count[i - 1];
    this.start = count; this.items = new Uint32Array(count[count.length - 1]);
    const fill = new Uint32Array(this.nx * this.nz);
    each((c, i) => { this.items[count[c] + fill[c]++] = i; });
    this.stamp = new Uint32Array(n); this.tick = 0;
  }
  cx(x) { return Math.max(0, Math.min(this.nx - 1, Math.floor((x - this.x0) / CELL))); }
  cz(z) { return Math.max(0, Math.min(this.nz - 1, Math.floor((z - this.z0) / CELL))); }
  // separating-axis test in XZ so long diagonal triangles don't fill their whole bounding box
  triCell(i, ix, iz) {
    const V = this.V, o = i * 9, px = this.x0 + (ix + 0.5) * CELL, pz = this.z0 + (iz + 0.5) * CELL, h = CELL / 2 + 0.01;
    for (let k = 0; k < 3; k++) {
      const a = o + k * 3, b = o + ((k + 1) % 3) * 3;
      const nx = V[b + 2] - V[a + 2], nz = V[a] - V[b];
      const ext = h * (Math.abs(nx) + Math.abs(nz)), c = nx * px + nz * pz;
      let lo = Infinity, hi = -Infinity;
      for (let j = 0; j < 9; j += 3) { const d = nx * V[o + j] + nz * V[o + j + 2]; if (d < lo) lo = d; if (d > hi) hi = d; }
      if (lo > c + ext || hi < c - ext) return false;
    }
    return true;
  }

  // Nearest front-facing hit along unit d. Fills `out` {t, p, n (smooth), f (face), surf}.
  ray(ox, oy, oz, dx, dy, dz, max, out) {
    const V = this.V, F = this.F, N = this.N, tick = ++this.tick;
    const ex = ox + dx * max, ez = oz + dz * max;
    const ix0 = this.cx(Math.min(ox, ex)), ix1 = this.cx(Math.max(ox, ex)), iz0 = this.cz(Math.min(oz, ez)), iz1 = this.cz(Math.max(oz, ez));
    let best = max, bi = -1, bu = 0, bv = 0;
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
      const c = iz * this.nx + ix;
      for (let q = this.start[c], qe = this.start[c + 1]; q < qe; q++) {
        const i = this.items[q];
        if (this.stamp[i] === tick) continue;
        this.stamp[i] = tick;
        const j = i * 3, dn = dx * F[j] + dy * F[j + 1] + dz * F[j + 2];
        if (dn > -1e-6) continue;
        const o = i * 9;
        const t = ((V[o] - ox) * F[j] + (V[o + 1] - oy) * F[j + 1] + (V[o + 2] - oz) * F[j + 2]) / dn;
        if (t < 0 || t >= best) continue;
        const ax = V[o + 3] - V[o], ay = V[o + 4] - V[o + 1], az = V[o + 5] - V[o + 2];
        const bx = V[o + 6] - V[o], by = V[o + 7] - V[o + 1], bz = V[o + 8] - V[o + 2];
        const px = ox + dx * t - V[o], py = oy + dy * t - V[o + 1], pz = oz + dz * t - V[o + 2];
        const aa = ax * ax + ay * ay + az * az, ab = ax * bx + ay * by + az * bz, bb = bx * bx + by * by + bz * bz;
        const pa = px * ax + py * ay + pz * az, pb = px * bx + py * by + pz * bz, det = aa * bb - ab * ab;
        if (det < 1e-14) continue;
        const u = (bb * pa - ab * pb) / det, v = (aa * pb - ab * pa) / det;
        if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
        best = t; bi = i; bu = u; bv = v;
      }
    }
    if (bi < 0) return false;
    out.t = best; out.tri = bi; out.surf = this.S[bi];
    out.p.set(ox + dx * best, oy + dy * best, oz + dz * best);
    out.f.set(F[bi * 3], F[bi * 3 + 1], F[bi * 3 + 2]);
    const o = bi * 9, w = 1 - bu - bv;
    out.n.set(N[o] * w + N[o + 3] * bu + N[o + 6] * bv, N[o + 1] * w + N[o + 4] * bu + N[o + 7] * bv, N[o + 2] * w + N[o + 5] * bu + N[o + 8] * bv).normalize();
    return true;
  }

  // Calls fn(depth, nx, ny, nz, surf, px, py, pz, faceNormalY) for triangles touching a sphere, front side only.
  sphere(x, y, z, r, fn) {
    const V = this.V, F = this.F, tick = ++this.tick;
    const ix0 = this.cx(x - r), ix1 = this.cx(x + r), iz0 = this.cz(z - r), iz1 = this.cz(z + r);
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
      const c = iz * this.nx + ix;
      for (let q = this.start[c], qe = this.start[c + 1]; q < qe; q++) {
        const i = this.items[q];
        if (this.stamp[i] === tick) continue;
        this.stamp[i] = tick;
        const j = i * 3, o = i * 9;
        const pd = (x - V[o]) * F[j] + (y - V[o + 1]) * F[j + 1] + (z - V[o + 2]) * F[j + 2];
        if (pd > r || pd < -r) continue;
        closest(V, o, x, y, z, cp);
        const dx = x - cp[0], dy = y - cp[1], dz = z - cp[2], d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > r * r) continue;
        if (pd < 0) { // centre slipped just behind the face: push out along the face normal
          if (d2 > pd * pd + 1e-6) continue;
          fn(r - pd, F[j], F[j + 1], F[j + 2], this.S[i], cp[0], cp[1], cp[2], F[j + 1]);
        } else {
          const d = Math.sqrt(d2);
          if (d < 1e-6) fn(r, F[j], F[j + 1], F[j + 2], this.S[i], cp[0], cp[1], cp[2], F[j + 1]);
          else fn(r - d, dx / d, dy / d, dz / d, this.S[i], cp[0], cp[1], cp[2], F[j + 1]);
        }
      }
    }
  }
}
// The district plus whatever the player has built on it, seen as one world
export class Stack {
  constructor() { this.parts = []; this.sea = true; }
  ray(ox, oy, oz, dx, dy, dz, max, out) { let hit = false; for (const p of this.parts) if (p.ray(ox, oy, oz, dx, dy, dz, max, out)) { hit = true; max = out.t; } return hit; }
  sphere(x, y, z, r, fn) { for (const p of this.parts) p.sphere(x, y, z, r, fn); }
}
export const newHit = () => ({ t: 0, tri: -1, surf: 0, p: new Vector3(), n: new Vector3(), f: new Vector3() });

const cp = [0, 0, 0];
function closest(V, o, px, py, pz, out) { // Ericson, closest point on triangle
  const ax = V[o], ay = V[o + 1], az = V[o + 2], bx = V[o + 3], by = V[o + 4], bz = V[o + 5], cx = V[o + 6], cy = V[o + 7], cz = V[o + 8];
  const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) { out[0] = ax; out[1] = ay; out[2] = az; return; }
  const bpx = px - bx, bpy = py - by, bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) { out[0] = bx; out[1] = by; out[2] = bz; return; }
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); out[0] = ax + abx * v; out[1] = ay + aby * v; out[2] = az + abz * v; return; }
  const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) { out[0] = cx; out[1] = cy; out[2] = cz; return; }
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); out[0] = ax + acx * w; out[1] = ay + acy * w; out[2] = az + acz * w; return; }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); out[0] = bx + (cx - bx) * w; out[1] = by + (cy - by) * w; out[2] = bz + (cz - bz) * w; return; }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  out[0] = ax + abx * v + acx * w; out[1] = ay + aby * v + acy * w; out[2] = az + abz * v + acz * w;
}

// Grindable edges: polylines with a coarse grid for lookup.
export class RailSet {
  constructor(rails) { this.set(rails); }
  set(rails) {
    this.rails = rails; this.segs = []; this.map = new Map();
    rails.forEach((r, ri) => {
      r.id = ri; r.cum = [0];
      const m = r.closed ? r.pts.length : r.pts.length - 1;
      r.nseg = m;
      for (let i = 0; i < m; i++) {
        const a = r.pts[i], b = r.pts[(i + 1) % r.pts.length];
        r.cum.push(r.cum[i] + a.distanceTo(b));
        const si = this.segs.length; this.segs.push({ r, i, a, b });
        const x0 = Math.floor((Math.min(a.x, b.x) - 1.2) / 4), x1 = Math.floor((Math.max(a.x, b.x) + 1.2) / 4);
        const z0 = Math.floor((Math.min(a.z, b.z) - 1.2) / 4), z1 = Math.floor((Math.max(a.z, b.z) + 1.2) / 4);
        for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
          const k = x * 4096 + z; let l = this.map.get(k); if (!l) this.map.set(k, l = []); l.push(si);
        }
      }
      r.len = r.cum[m];
    });
  }
  near(x, z) { return this.map.get(Math.floor(x / 4) * 4096 + Math.floor(z / 4)) || EMPTY; }
  // position and tangent at arc length s
  at(r, s, p, t) {
    if (r.closed) s = ((s % r.len) + r.len) % r.len;
    let i = 0; while (i < r.nseg - 1 && r.cum[i + 1] < s) i++;
    const a = r.pts[i], b = r.pts[(i + 1) % r.pts.length], L = r.cum[i + 1] - r.cum[i];
    t.copy(b).sub(a).divideScalar(L || 1); p.copy(a).addScaledVector(t, s - r.cum[i]);
    return i;
  }
}
const EMPTY = [];
