// City buildings: windows fitted to each wall, plus the trim that gives a street its depth. Scenery only, apart from one plain box for physics.
import { Vector3 } from 'three';
import { L } from './builder.js';
import { SURF } from './collide.js';
const CELL = { [L.GLASS]: 1.5, [L.APART]: 3, [L.CONDO]: 4 };
const hex = (h) => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255].map((c) => Math.pow(c, 2.2));
const AWN = [0xb8442f, 0x2f6f78, 0xe9d9bd, 0x2b4660, 0xc98a2b, 0x4f6b46].map(hex), GREY = hex(0x9a9c9a), DARK = hex(0x4c4f54), PALE = hex(0xe6dfd0);

// w,d along x,z. g: how far the street is above the base. face: directions that people see, as [x, z]
export function building(B, x, z, w, d, y, h, layer, tint, { g = 0, face = [], phys = true } = {}) {
  let k = (Math.abs(Math.round(x * 31 + z * 57 + h * 11)) * 7919 + 101) % 2147483647; const r = () => (k = k * 16807 % 2147483647) / 2147483647; r(); r();
  B.frame(x, y, z); if (phys) B.box(0, 0, 0, w, h, d, { render: false, surf: SURF.WALL, under: false }); const X = w / 2, Z = d / 2, n = { phys: false, bevel: 0 }, trim = tint.map((c) => Math.min(1, c * 1.12 + 0.04)), T = { ...n, layer: L.PLASTER, tint: trim }, cw = CELL[layer];
  const V = (a, b, c) => B.P(a, b, c); B.quad(V(-X, h, -Z), V(X, h, -Z), V(X, h, Z), V(-X, h, Z), new Vector3(0, 1, 0), { layer: L.SMOOTH, tint: GREY, phys: false });
  // f(u, y, out): a point on this wall, u along it from the centre
  const walls = [[1, 0, d], [-1, 0, d], [0, 1, w], [0, -1, w]].map(([nx, nz, len]) => ({ nx, nz, len, seen: face.some((q) => q[0] === nx && q[1] === nz), f: (u, yy, o) => V(nx ? nx * (X + o) : u * nz, yy, nz ? nz * (Z + o) : -u * nx), box: (u, yy, o, bw, bh, bd, opt) => nx ? B.box(nx * (X + o), yy, -u * nx, bd, bh, bw, opt) : B.box(u * nz, yy, nz * (Z + o), bw, bh, bd, opt) }));
  for (const W of walls) {
    const N = new Vector3(W.nx, 0, W.nz), a = W.len / 2, cells = Math.max(1, Math.round(W.len / cw)), U = cells * cw, off = cw * (r() * 40 | 0) * 1, q = (u0, u1, y0, y1, o, opt, uv) => B.quad(W.f(u0, y0, o), W.f(u1, y0, o), W.f(u1, y1, o), W.f(u0, y1, o), N, opt, null, uv);
    q(-a, a, 0, h, 0, { layer, tint, phys: false }, [[off, 0], [off + U, 0], [off + U, h], [off, h]]); if (!W.seen) continue;
    const cu = (i) => -a + (i + 0.5) * W.len / cells, base = g + 3.4, shop = layer !== L.GLASS || r() < 0.5;
    if (shop) { // street level: shopfronts between pillars, a sign band and some awnings
      const m = Math.max(1, Math.round(W.len / 5)), s = W.len / m; q(-a, a, g - 3 > 0 ? g - 3 : 0, base, 0.05, { layer: L.PLASTER, tint: trim.map((c) => c * 0.72), phys: false });
      for (let i = 0; i < m; i++) { const u = -a + (i + 0.5) * s, sw = s - 0.9, o = 1.5 * (r() * 60 | 0), nn = Math.max(1, Math.round(sw / 1.5)) * 1.5; q(u - sw / 2, u + sw / 2, g + 0.35, g + 2.9, 0.07, { layer: L.GLASS, tint: [1, 1, 1], phys: false }, [[o, 0.82], [o + nn, 0.82], [o + nn, 2.98], [o, 2.98]]);
        W.box(u, g + 2.92, 0.12, sw + 0.1, 0.44, 0.16, { ...T, tint: AWN[r() * 6 | 0] }); W.box(u - s / 2, 0, 0.1, 0.42, base, 0.24, T);
        if (r() < 0.55) { const c = AWN[r() * 6 | 0], y1 = g + 2.86, y0 = g + 2.32, p = (uu, yy, oo) => W.f(uu, yy, oo), e = sw / 2, O = { layer: L.PLASTER, tint: c, phys: false }, up = new Vector3(W.nx * 0.4, 0.9, W.nz * 0.4); B.quad(p(u - e, y1, 0.1), p(u + e, y1, 0.1), p(u + e, y0, 1.25), p(u - e, y0, 1.25), up, O); B.quad(p(u - e, y1 - 0.03, 0.1), p(u + e, y1 - 0.03, 0.1), p(u + e, y0 - 0.03, 1.25), p(u - e, y0 - 0.03, 1.25), up.clone().negate(), O); B.quad(p(u - e, y0, 1.25), p(u + e, y0, 1.25), p(u + e, y0 - 0.24, 1.25), p(u - e, y0 - 0.24, 1.25), N, { ...O, tint: c.map((v) => v * 0.8) }); } }
      W.box(0, base, 0.12, W.len + 0.3, 0.24, 0.4, T);
    }
    if (layer === L.CONDO) for (let f = Math.ceil((base + 0.6) / 3); f * 3 < h - 1.5; f++) W.box(0, f * 3 - 0.14, 0.26, W.len - 0.7, 0.3, 0.52, T); // balcony slabs
    if (layer === L.APART) { for (let f = Math.ceil((base + 0.3) / 3); f * 3 + 2 < h; f++) for (let i = 0; i < cells; i++) { const c = r(), fy = f * 3; W.box(cu(i), fy + 0.58, 0.07, 1.75, 0.12, 0.18, T); if (c < 0.13) W.box(cu(i), fy + 0.74, 0.2, 0.72, 0.42, 0.42, { ...n, layer: L.METAL, tint: PALE }); }
      W.box(0, h - 1.1, 0.06, W.len, 0.14, 0.14, T); }
    if (layer === L.GLASS) for (let i = 0; i <= cells; i += 4) W.box(-a + i * W.len / cells, shop ? base : 0, 0.05, 0.16, h - (shop ? base : 0), 0.2, { ...n, layer: L.METAL, tint: GREY });
    if (r() < 0.8) W.box((r() < 0.5 ? -1 : 1) * (a - 0.62), 0, 0.1, 0.11, h, 0.11, { ...n, layer: L.METAL, tint: DARK }); // drainpipe
  }
  if (layer !== L.GLASS) for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(sx * (X - 0.2), 0, sz * (Z - 0.2), 0.56, h, 0.56, T); // corner piers
  B.box(0, h - 0.34, 0, w + 0.44, 0.24, d + 0.44, T); B.box(0, h - 0.1, 0, w + 0.9, 0.2, d + 0.9, T); // cornice, then a low wall round the roof
  for (const s of [-1, 1]) { B.box(s * (X - 0.05), h, 0, 0.26, 0.8, d + 0.2, T); B.box(0, h, s * (Z - 0.05), w + 0.2, 0.8, 0.26, T); }
  const rx = (m) => (r() - 0.5) * (w - m), rz = (m) => (r() - 0.5) * (d - m); if (r() < 0.75) B.box(rx(6), h, rz(6), 3.2, 2.6, 2.6, { ...n, layer: L.PLASTER, tint: trim });
  for (let i = 1 + r() * 3 | 0; i > 0; i--) B.box(rx(4), h, rz(4), 1.6 + r(), 1.1 + r() * 0.5, 1.4, { ...n, layer: L.METAL, tint: GREY });
  if (r() < 0.3) { const a = rx(6), b = rz(6); for (const i of [-0.7, 0.7]) for (const j of [-0.7, 0.7]) B.box(a + i, h, b + j, 0.14, 2.2, 0.14, { ...n, layer: L.METAL, tint: DARK }); B.box(a, h + 2.1, b, 2.3, 2.3, 2.3, { ...n, layer: L.SLAT }); B.box(a, h + 4.4, b, 1.5, 0.5, 1.5, { ...n, layer: L.METAL, tint: DARK }); }
  if (r() < 0.6) { const a = rx(3), b = rz(3), t = 3 + r() * 4; B.box(a, h, b, 0.08, t, 0.08, { ...n, layer: L.METAL, tint: DARK }); B.box(a, h + t * 0.8, b, 1.3, 0.05, 0.05, { ...n, layer: L.METAL, tint: DARK }); }
  B.frame(0, 0, 0);
}
