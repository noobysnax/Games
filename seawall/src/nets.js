// Surface nets: polygonise a signed distance function into a smooth closed mesh.
export function nets(sdf, min, max, res) {
  const nx = Math.ceil((max[0] - min[0]) / res) + 1, ny = Math.ceil((max[1] - min[1]) / res) + 1, nz = Math.ceil((max[2] - min[2]) / res) + 1;
  const V = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), I = (x, y, z) => x + nx * (y + ny * z);
  // sample coarsely first and skip cells that are clearly far from the surface
  const S = 4; for (let z = 0; z < nz; z += S) for (let y = 0; y < ny; y += S) for (let x = 0; x < nx; x += S) {
    const c = sdf(min[0] + (x + S / 2) * res, min[1] + (y + S / 2) * res, min[2] + (z + S / 2) * res), far = Math.abs(c) > res * S * 1.35;
    for (let k = z; k < Math.min(nz, z + S); k++) for (let j = y; j < Math.min(ny, y + S); j++) for (let i = x; i < Math.min(nx, x + S); i++) V[I(i, j, k)] = far ? c : sdf(min[0] + i * res, min[1] + j * res, min[2] + k * res);
  }
  const pos = [], nor = [], idx = [], e = res * 0.35;
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let sx = 0, sy = 0, sz = 0, n = 0; const v = [V[I(x, y, z)], V[I(x + 1, y, z)], V[I(x, y + 1, z)], V[I(x + 1, y + 1, z)], V[I(x, y, z + 1)], V[I(x + 1, y, z + 1)], V[I(x, y + 1, z + 1)], V[I(x + 1, y + 1, z + 1)]];
    let neg = 0; for (let i = 0; i < 8; i++) if (v[i] < 0) neg++; if (!neg || neg === 8) continue;
    for (const [a, b] of EDGES) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
    let px = min[0] + (x + sx / n) * res, py = min[1] + (y + sy / n) * res, pz = min[2] + (z + sz / n) * res, gx, gy, gz, l;
    for (let k = 0; k < 2; k++) { const d = sdf(px, py, pz); gx = sdf(px + e, py, pz) - sdf(px - e, py, pz); gy = sdf(px, py + e, pz) - sdf(px, py - e, pz); gz = sdf(px, py, pz + e) - sdf(px, py, pz - e); l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; const m = Math.max(-res * 0.5, Math.min(res * 0.5, d)); if (!k) { px -= gx * m; py -= gy * m; pz -= gz * m; } }
    id[I(x, y, z)] = pos.length / 3; pos.push(px, py, pz); nor.push(gx, gy, gz);
  }
  const q = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const a = V[I(x, y, z)] < 0;
    if (a !== V[I(x + 1, y, z)] < 0) q(id[I(x, y - 1, z - 1)], id[I(x, y, z - 1)], id[I(x, y, z)], id[I(x, y - 1, z)], a);
    if (a !== V[I(x, y + 1, z)] < 0) q(id[I(x - 1, y, z - 1)], id[I(x - 1, y, z)], id[I(x, y, z)], id[I(x, y, z - 1)], a);
    if (a !== V[I(x, y, z + 1)] < 0) q(id[I(x - 1, y - 1, z)], id[I(x, y - 1, z)], id[I(x, y, z)], id[I(x - 1, y, z)], a);
  }
  return { pos, nor, idx };
}
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const ell = (x, y, z, rx, ry, rz) => { const k0 = Math.hypot(x / rx, y / ry, z / rz), k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz)); return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1; };
export const cap = (x, y, z, a, b, r0, r1) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1); return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (r0 + (r1 - r0) * h); };
export const rbox = (x, y, z, hx, hy, hz, r) => { const a = Math.abs(x) - hx + r, b = Math.abs(y) - hy + r, c = Math.abs(z) - hz + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r; };
