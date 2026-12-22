// Builds render geometry, physics triangles and grind edges from the same calls,
// so what you see is what you ride.
import { Vector3, ShapeUtils, Vector2 } from 'three';
import { SURF } from './collide.js';

// Texture layers, shared with the material painter in gfx/textures.js
export const L = { SMOOTH: 0, PAVER: 1, ASPHALT: 2, WALK: 3, GRANITE: 4, BRICK: 5, WOOD: 6, METAL: 7, GRASS: 8, PLASTER: 9, GLASS: 10, APART: 11, CONDO: 12, TILE: 13, SLAT: 14, ROCK: 15 };
const LS = [SURF.CONCRETE, SURF.GRANITE, SURF.ASPHALT, SURF.CONCRETE, SURF.GRANITE, SURF.CONCRETE, SURF.WOOD, SURF.METAL, SURF.GRASS, SURF.CONCRETE, SURF.WALL, SURF.WALL, SURF.WALL, SURF.GRANITE, SURF.WOOD, SURF.GRASS];
const rgb = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255].map((c) => Math.pow(c, 2.2));
const WHITE = [1, 1, 1];
const RAD = Math.PI / 180;

export class Prof { // side profile made of tangent-continuous lines and arcs: points [along, height, smooth]
  constructor(a = 0, y = 0, psi = 0) { this.a = a; this.y = y; this.psi = psi * RAD; this.pts = [[a, y, false]]; }
  line(len) { this.a += Math.cos(this.psi) * len; this.y += Math.sin(this.psi) * len; this.pts.push([this.a, this.y, true]); return this; }
  arc(R, toDeg) {
    const to = toDeg * RAD, d = to - this.psi, n = Math.max(2, Math.ceil(Math.abs(d) / (4.5 * RAD))), s = Math.sign(d), p0 = this.psi, a0 = this.a, y0 = this.y;
    for (let i = 1; i <= n; i++) {
      const p = p0 + d * i / n;
      this.a = a0 + s * R * (Math.sin(p) - Math.sin(p0)); this.y = y0 - s * R * (Math.cos(p) - Math.cos(p0));
      this.pts.push([this.a, this.y, true]);
    }
    this.psi = to; return this;
  }
  corner(toDeg) { this.pts[this.pts.length - 1][2] = false; this.psi = toDeg * RAD; return this; }
  to(a, y) { this.pts[this.pts.length - 1][2] = false; this.a = a; this.y = y; this.pts.push([a, y, false]); return this; }
}

export class Builder {
  constructor() {
    this.V = []; this.N = []; this.S = []; this.rails = [];
    this.pos = []; this.nor = []; this.uv = []; this.lay = []; this.tin = [];
    this.props = []; this.decals = []; this.trees = []; this.lamps = [];
    this.frame(0, 0, 0, 0);
  }
  frame(x, y, z, deg = 0) { this.ox = x; this.oy = y; this.oz = z; const r = deg * RAD; this.c = Math.cos(r); this.s = Math.sin(r); this.deg = deg; return this; }
  // local (b = across, y, a = along) to world
  P(b, y, a) { return new Vector3(this.ox + b * this.c + a * this.s, this.oy + y, this.oz - b * this.s + a * this.c); }
  D(b, y, a) { return new Vector3(b * this.c + a * this.s, y, -b * this.s + a * this.c); }

  tri(p, n, uv, o) { // p,n,uv arrays of 3; o:{layer,tint,surf,phys,render}
    if (o.phys !== false) { for (let i = 0; i < 3; i++) { this.V.push(p[i].x, p[i].y, p[i].z); this.N.push(n[i].x, n[i].y, n[i].z); } this.S.push(o.surf ?? LS[o.layer]); }
    if (o.render !== false) {
      const t = o.tint || WHITE;
      for (let i = 0; i < 3; i++) { this.pos.push(p[i].x, p[i].y, p[i].z); this.nor.push(n[i].x, n[i].y, n[i].z); this.uv.push(uv[i][0], uv[i][1]); this.lay.push(o.layer); this.tin.push(t[0], t[1], t[2]); }
    }
  }
  // quad a,b,c,d around the edge; `out` picks which side is the front
  quad(a, b, c, d, out, o, nn, uvs) {
    const fn = new Vector3().subVectors(c, a).cross(new Vector3().subVectors(d, b)).normalize();
    const flip = fn.dot(out) < 0; if (flip) fn.negate();
    const n = nn || [fn, fn, fn, fn], P4 = [a, b, c, d], U = uvs || P4.map((p) => this.planar(p, fn));
    const idx = flip ? [[0, 2, 1], [0, 3, 2]] : [[0, 1, 2], [0, 2, 3]];
    for (const t of idx) {
      const p = t.map((i) => P4[i]);
      if (new Vector3().subVectors(p[1], p[0]).cross(new Vector3().subVectors(p[2], p[0])).lengthSq() < 1e-12) continue;
      this.tri(p, t.map((i) => n[i]), t.map((i) => U[i]), o);
    }
  }
  planar(p, n) {
    if (Math.abs(n.y) > 0.6) { const x = p.x - this.ox, z = p.z - this.oz; return [x * this.c - z * this.s, x * this.s + z * this.c]; }
    const h = Math.hypot(n.x, n.z) || 1; return [(p.x * n.z - p.z * n.x) / h, p.y];
  }
  // flat polygon with holes, world XZ points
  flat(pts, y, o, holes = []) {
    const c = pts.map((p) => new Vector2(p[0], p[1])), H = holes.map((h) => h.map((p) => new Vector2(p[0], p[1])));
    if (ShapeUtils.isClockWise(c)) c.reverse();
    for (const h of H) if (!ShapeUtils.isClockWise(h)) h.reverse();
    const all = c.concat(...H), up = new Vector3(0, 1, 0);
    for (const f of ShapeUtils.triangulateShape(c, H)) {
      const p = [f[2], f[1], f[0]].map((i) => new Vector3(all[i].x, y, all[i].y));
      const fy = (p[1].z - p[0].z) * (p[2].x - p[0].x) - (p[1].x - p[0].x) * (p[2].z - p[0].z);
      if (fy < 0) p.reverse();
      this.tri(p, [up, up, up], p.map((q) => [q.x, q.z]), o);
    }
  }
  rect(x0, z0, x1, z1, y, o, holes) { this.flat([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y, o, holes); }
  wall(x0, z0, x1, z1, y0, y1, nx, nz, o) { this.quad(new Vector3(x0, y0, z0), new Vector3(x1, y0, z1), new Vector3(x1, y1, z1), new Vector3(x0, y1, z0), new Vector3(nx, 0, nz), o); }

  rail(pts, kind, opt = {}) { const r = { pts, kind, ...opt }; this.rails.push(r); return r; }

  // Box centred on (b,a) in the local frame, with bevelled render edges and optional grind edges
  box(b, y, a, w, h, d, o = {}) {
    const layer = o.layer ?? L.SMOOTH, side = o.side ?? layer, r = Math.min(o.bevel ?? 0.018, h * 0.3), tint = o.tint, st = o.sideTint || tint;
    const x0 = b - w / 2, x1 = b + w / 2, z0 = a - d / 2, z1 = a + d / 2, y1 = y + h;
    const T = { layer, tint, phys: o.phys, surf: o.surf }, S = { layer: side, tint: st, phys: o.phys, surf: o.surf };
    const faces = [[[x0, z0], [x1, z0], [0, -1]], [[x1, z0], [x1, z1], [1, 0]], [[x1, z1], [x0, z1], [0, 1]], [[x0, z1], [x0, z0], [-1, 0]]];
    const Pt = (q, yy) => this.P(q[0], yy, q[1]), up = new Vector3(0, 1, 0);
    const ins = (q) => [q[0] + Math.sign(b - q[0]) * r, q[1] + Math.sign(a - q[1]) * r];
    const phys = o.phys !== false, bev = r > 0.002 && o.render !== false;
    if (phys) { // plain box for physics
      const pt = { ...T, render: false }, ps = { ...S, render: false };
      this.quad(Pt([x0, z0], y1), Pt([x1, z0], y1), Pt([x1, z1], y1), Pt([x0, z1], y1), up, pt);
      for (const [p, q, n] of faces) this.quad(Pt(p, y), Pt(q, y), Pt(q, y1), Pt(p, y1), this.D(n[0], 0, n[1]), ps);
      if (y > 0.02 && o.under !== false) this.quad(Pt([x0, z0], y), Pt([x1, z0], y), Pt([x1, z1], y), Pt([x0, z1], y), up.clone().negate(), ps);
    }
    if (o.render !== false) {
      const rt = { ...T, phys: false }, rs = { ...S, phys: false }, q = bev ? ins : (p) => p, e = bev ? r : 0;
      const top = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map((p) => Pt(q(p), y1));
      const N1 = faces.map(([, , n]) => this.D(n[0], 0, n[1]));
      this.quad(...top, up, rt);
      faces.forEach(([p, s, n], i) => {
        const D = N1[i];
        this.quad(Pt(p, y), Pt(s, y), Pt(s, y1 - e), Pt(p, y1 - e), D, rs);
        if (bev) this.quad(Pt(p, y1 - e), Pt(s, y1 - e), Pt(q(s), y1), Pt(q(p), y1), D.clone().add(up), rt, [D, D, up, up]);
      });
      if (y > 0.02) this.quad(Pt([x0, z0], y), Pt([x1, z0], y), Pt([x1, z1], y), Pt([x0, z1], y), up.clone().negate(), rs);
    }
    if (o.grind) {
      const kind = o.grind === true ? 'ledge' : o.grind;
      faces.forEach(([p, s, n], i) => {
        if (o.edges && !o.edges.includes(i)) return;
        this.rail([Pt(p, y1), Pt(s, y1)], kind, { out: this.D(n[0], 0, n[1]), surf: LS[layer], name: o.name });
      });
      if (o.steel) faces.forEach(([p, s, n], i) => { // steel angle-iron along the edge
        if (o.edges && !o.edges.includes(i)) return;
        const D = this.D(n[0], 0, n[1]).multiplyScalar(0.004), U = new Vector3(0, 0.004, 0), m = { layer: L.METAL, tint: rgb(0x9a9a98), phys: false };
        const A = Pt(p, y1), B = Pt(s, y1), I = D.clone().normalize().multiplyScalar(-0.05);
        this.quad(A.clone().add(U).add(D), B.clone().add(U).add(D), B.clone().add(U).add(I), A.clone().add(U).add(I), up, m);
        const dn = new Vector3(0, -0.05, 0);
        this.quad(A.clone().add(D).add(U), B.clone().add(D).add(U), B.clone().add(D).add(dn), A.clone().add(D).add(dn), D, m);
      });
    }
    return this;
  }

  // Extrude a side profile across width w. The profile runs along +a, solid below down to `base`.
  extrude(pts, w, o = {}) {
    const n = pts.length, base = o.base ?? 0, hw = w / 2, seg = [], layer = o.layer ?? L.SMOOTH;
    for (let i = 0; i < n - 1; i++) { const da = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(da, dy); seg.push({ l, na: -dy / l, ny: da / l }); }
    let u = 0;
    for (let i = 0; i < n - 1; i++) {
      const s = seg[i], p = pts[i], q = pts[i + 1];
      const nrm = (k, other) => {
        if (!pts[k][2] || !seg[other]) return this.D(0, s.ny, s.na);
        const t = seg[other], a = s.na + t.na, y = s.ny + t.ny, l = Math.hypot(a, y); return this.D(0, y / l, a / l);
      };
      const n0 = nrm(i, i - 1), n1 = nrm(i + 1, i + 1), lay = p[3] ?? layer;
      this.quad(this.P(-hw, p[1], p[0]), this.P(hw, p[1], p[0]), this.P(hw, q[1], q[0]), this.P(-hw, q[1], q[0]), this.D(0, s.ny, s.na),
        { layer: lay, tint: o.tint, surf: o.surf }, [n0, n0, n1, n1], [[-hw, u], [hw, u], [hw, u + s.l], [-hw, u + s.l]]);
      u += s.l;
    }
    const so = { layer: o.side ?? layer, tint: o.sideTint || o.tint, surf: SURF.CONCRETE };
    if (o.caps !== false) for (const sg of [-1, 1]) for (let i = 0; i < n - 1; i++) {
      const p = pts[i], q = pts[i + 1]; if (p[1] - base < 1e-4 && q[1] - base < 1e-4) continue;
      if (Math.abs(q[0] - p[0]) < 1e-6) continue;
      this.quad(this.P(sg * hw, base, p[0]), this.P(sg * hw, base, q[0]), this.P(sg * hw, q[1], q[0]), this.P(sg * hw, p[1], p[0]), this.D(sg, 0, 0), so);
    }
    const f = pts[0], e = pts[n - 1];
    if (f[1] - base > 1e-3) this.quad(this.P(-hw, base, f[0]), this.P(hw, base, f[0]), this.P(hw, f[1], f[0]), this.P(-hw, f[1], f[0]), this.D(0, 0, -1), so);
    if (e[1] - base > 1e-3) this.quad(this.P(-hw, base, e[0]), this.P(hw, base, e[0]), this.P(hw, e[1], e[0]), this.P(-hw, e[1], e[0]), this.D(0, 0, 1), so);
    return this;
  }
  coping(w, y, a, opt = {}) { // steel pipe at the lip, in the local frame
    const A = this.P(-w / 2, y + 0.012, a), B = this.P(w / 2, y + 0.012, a);
    this.tube([A, B], 0.03, { layer: L.METAL, tint: rgb(0xb9b9b4) });
    this.rail([A.clone().setY(A.y + 0.03), B.clone().setY(B.y + 0.03)], 'coping', { surf: SURF.METAL, out: this.D(0, 0, opt.dir ?? -1), name: opt.name });
  }
  // Quarter pipe rising toward +a; a=0 is where the transition starts
  quarter(w, R, h, deck, o = {}) {
    const p = new Prof(0, 0, 0), max = h >= R ? 90 : Math.acos(1 - h / R) / RAD;
    p.arc(R, max); if (h > R) p.line(h - R);
    const lip = p.a, top = p.y; p.to(lip + deck, top);
    this.extrude(p.pts, w, o); this.coping(w, top, lip, o);
    return lip;
  }

  tube(pts, r, o = {}, closed = false) {
    const m = pts.length, K = o.seg || 8, rings = [];
    for (let i = 0; i < m; i++) {
      const a = pts[closed ? (i - 1 + m) % m : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % m : Math.min(m - 1, i + 1)], t = new Vector3().subVectors(b, a).normalize();
      const sd = Math.abs(t.y) > 0.95 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0), x = new Vector3().crossVectors(t, sd).normalize(), y = new Vector3().crossVectors(x, t).normalize();
      rings.push(Array.from({ length: K }, (_, k) => { const g = k / K * Math.PI * 2 + (K === 4 ? Math.PI / 4 : 0); return x.clone().multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g)); }));
    }
    let u = 0;
    for (let i = 0; i < (closed ? m : m - 1); i++) {
      const j = (i + 1) % m, l = pts[i].distanceTo(pts[j]);
      for (let k = 0; k < K; k++) {
        const q = (k + 1) % K, A = rings[i][k], B = rings[i][q], C = rings[j][q], D = rings[j][k], rr = typeof r === 'function' ? r : () => r, r0 = rr(i / (m - 1)), r1 = rr(j / (m - 1));
        const mid = A.clone().add(B);
        this.quad(pts[i].clone().addScaledVector(A, r0), pts[i].clone().addScaledVector(B, r0), pts[j].clone().addScaledVector(C, r1), pts[j].clone().addScaledVector(D, r1), mid,
          { layer: o.layer ?? L.METAL, tint: o.tint, phys: false }, K > 4 ? [A, B, C, D] : null, [[k / K * r0 * 6.3, u], [(k + 1) / K * r0 * 6.3, u], [(k + 1) / K * r0 * 6.3, u + l], [k / K * r0 * 6.3, u + l]]);
      }
      u += l;
    }
  }
  // Handrail / flat bar through local points [b,y,a]; posts drop to ground heights gy (one per point)
  bar(lp, o = {}) {
    const pts = lp.map((p) => this.P(...p)), r = o.r ?? 0.03, tint = o.tint || rgb(0xc7502f);
    this.tube(pts, r * (o.square ? 1.2 : 1), { layer: L.METAL, tint, seg: o.square ? 4 : 10 });
    this.rail(pts.map((p) => p.clone().setY(p.y + r)), 'rail', { surf: SURF.METAL, name: o.name });
    let L0 = 0; for (let i = 1; i < pts.length; i++) L0 += pts[i].distanceTo(pts[i - 1]);
    for (let i = 0; i < pts.length - 1; i++) {
      const seg = pts[i].distanceTo(pts[i + 1]), k = Math.max(1, Math.round(seg / (o.gap || 1.8)));
      for (let j = i ? 1 : 0; j <= k; j++) {
        const t = Math.min(0.97, Math.max(0.03, j / k)), p = pts[i].clone().lerp(pts[i + 1], t), g = o.ground ? o.ground(t, i) : this.oy;
        this.tube([new Vector3(p.x, g, p.z), p], 0.022, { tint, seg: 6 });
        if (i === 0 && j === 0 || o.plates !== false) this.quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => new Vector3(p.x + x * 0.07, g + 0.006, p.z + z * 0.07)), new Vector3(0, 1, 0), { layer: L.METAL, tint, phys: false });
      }
    }
  }
  // Stairs descending along +a from y=0 (frame height) by h in n steps. Physics is a rough slope.
  stairs(w, n, h, run, o = {}) {
    const st = h / n, hw = w / 2, S = { layer: o.layer ?? L.GRANITE, tint: o.tint, phys: false }, up = new Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) {
      const y1 = -st * i, y0 = -st * (i + 1), a0 = run * i, a1 = run * (i + 1);
      this.quad(this.P(-hw, y1, a0), this.P(hw, y1, a0), this.P(hw, y0, a0), this.P(-hw, y0, a0), this.D(0, 0, 1), { ...S, tint: (o.tint || WHITE).map((c) => c * 0.86) });
      this.quad(this.P(-hw, y0, a0), this.P(hw, y0, a0), this.P(hw, y0, a1), this.P(-hw, y0, a1), up, S);
      const e = { layer: L.METAL, tint: rgb(0x3a3b3d), phys: false };
      this.quad(this.P(-hw, y1 + 0.003, a0 - 0.05), this.P(hw, y1 + 0.003, a0 - 0.05), this.P(hw, y1 + 0.003, a0 - 0.015), this.P(-hw, y1 + 0.003, a0 - 0.015), up, e);
      for (const sg of [-1, 1]) this.quad(this.P(sg * hw, -h, a0), this.P(sg * hw, -h, a1), this.P(sg * hw, y0, a1), this.P(sg * hw, y0, a0), this.D(sg, 0, 0), S);
    }
    const len = run * n, nn = this.D(0, len, h).normalize();
    this.quad(this.P(-hw, 0, 0), this.P(hw, 0, 0), this.P(hw, -h, len), this.P(-hw, -h, len), nn, { layer: 0, surf: SURF.STAIRS, render: false });
    return len;
  }
  // Sloped ledge beside stairs, following the drop
  hubba(b, w, h, len, up, o = {}) {
    const lead = o.lead ?? 0.7, pts = [[-lead, up, false], [0, up, false], [len, up - h, false], [len + lead, up - h, false]], hw = w / 2, x = { layer: o.layer ?? L.GRANITE, tint: o.tint };
    const oo = [this.ox, this.oy, this.oz], q = this.P(b, 0, 0); this.ox = q.x; this.oz = q.z;
    this.extrude(pts, w, { ...x, base: -h - 0.01 });
    for (const sg of [-1, 1]) this.rail(pts.map((p) => this.P(sg * hw, p[1], p[0])), 'ledge', { out: this.D(sg, 0, 0), surf: SURF.GRANITE, name: o.name });
    [this.ox, this.oy, this.oz] = oo;
  }
  // Flat-topped pyramid
  frustum(tw, td, h, run, o = {}) {
    const T = [[-tw / 2, -td / 2], [tw / 2, -td / 2], [tw / 2, td / 2], [-tw / 2, td / 2]], B = [[-tw / 2 - run, -td / 2 - run], [tw / 2 + run, -td / 2 - run], [tw / 2 + run, td / 2 + run], [-tw / 2 - run, td / 2 + run]];
    const N = [[0, -1], [1, 0], [0, 1], [-1, 0]], up = new Vector3(0, 1, 0), x = { layer: o.layer ?? L.SMOOTH, tint: o.tint };
    this.quad(...T.map((p) => this.P(p[0], h, p[1])), up, x);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(this.P(B[i][0], 0, B[i][1]), this.P(B[j][0], 0, B[j][1]), this.P(T[j][0], h, T[j][1]), this.P(T[i][0], h, T[i][1]), this.D(N[i][0] * h, run, N[i][1] * h), x); }
  }
  // Pool: closed lip curve (world XZ, any winding), circular transition of radius R down to `depth`
  pool(curve, y, R, depth, o = {}) {
    const m = curve.length, area = curve.reduce((s, p, i) => { const q = curve[(i + 1) % m]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), sg = area > 0 ? 1 : -1;
    const inn = curve.map((p, i) => { const a = curve[(i - 1 + m) % m], b = curve[(i + 1) % m], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz); return [-tz / l * sg, tx / l * sg]; });
    const K = 18, max = depth >= R ? Math.PI / 2 : Math.acos(1 - depth / R), vert = Math.max(0, depth - R), rows = [];
    for (let k = 0; k <= K; k++) { const f = max * (1 - k / K); rows.push({ off: R * Math.sin(max) - R * Math.sin(f), y: -depth + R * (1 - Math.cos(f)), ny: Math.cos(f), nh: Math.sin(f) }); }
    if (vert) rows.unshift({ off: 0, y: 0, ny: 0, nh: 1 });
    const pt = (i, r) => new Vector3(curve[i][0] + inn[i][0] * r.off, y + r.y, curve[i][1] + inn[i][1] * r.off), nm = (i, r) => new Vector3(inn[i][0] * r.nh, r.ny, inn[i][1] * r.nh).normalize();
    const cum = [0]; for (let i = 0; i < m; i++) { const q = curve[(i + 1) % m]; cum.push(cum[i] + Math.hypot(q[0] - curve[i][0], q[1] - curve[i][1])); }
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m; let v = 0;
      for (let k = 0; k < rows.length - 1; k++) {
        const a = rows[k], b = rows[k + 1], dl = Math.hypot(b.off - a.off, b.y - a.y);
        const tile = -b.y < 0.32, n = [nm(i, a), nm(j, a), nm(j, b), nm(i, b)];
        this.quad(pt(i, a), pt(j, a), pt(j, b), pt(i, b), n[0].clone().add(n[2]), { layer: tile ? L.TILE : o.layer ?? L.SMOOTH, tint: tile ? null : o.tint, surf: SURF.CONCRETE }, n, [[cum[i], v], [cum[i + 1], v], [cum[i + 1], v + dl], [cum[i], v + dl]]);
        v += dl;
      }
    }
    this.flat(curve.map((p, i) => { const q = pt(i, rows[rows.length - 1]); return [q.x, q.z]; }), y - depth, { layer: o.layer ?? L.SMOOTH, tint: o.tint });
    const lip = curve.map((p) => new Vector3(p[0], y + 0.03, p[1]));
    this.rail(lip.map((p) => p.clone().setY(y + 0.05)), 'coping', { closed: true, surf: SURF.CONCRETE, name: o.name });
    // coping blocks: a rounded concrete collar
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m, q = (k, off, h) => new Vector3(curve[k][0] + inn[k][0] * off, y + h, curve[k][1] + inn[k][1] * off), up = new Vector3(0, 1, 0), c = { layer: L.GRANITE, tint: rgb(0xf0ebe0), phys: false };
      const nI = (k) => new Vector3(inn[k][0], 0, inn[k][1]), nO = (k) => nI(k).negate(), uv = (o0, o1) => [[cum[i], o0], [cum[i + 1], o0], [cum[i + 1], o1], [cum[i], o1]];
      this.quad(q(i, 0.05, 0.02), q(j, 0.05, 0.02), q(j, 0.02, 0.05), q(i, 0.02, 0.05), nI(i).add(up), c, [nI(i), nI(j), up, up], uv(0, 0.05));
      this.quad(q(i, 0.05, -0.05), q(j, 0.05, -0.05), q(j, 0.05, 0.02), q(i, 0.05, 0.02), nI(i), c, null, uv(0, 0.07));
      this.quad(q(i, 0.02, 0.05), q(j, 0.02, 0.05), q(j, -0.24, 0.05), q(i, -0.24, 0.05), up, c, null, uv(0, 0.26));
      this.quad(q(i, -0.24, 0.05), q(j, -0.24, 0.05), q(j, -0.32, 0.0), q(i, -0.32, 0.0), nO(i).add(up), c, null, uv(0, 0.1));
    }
  }
  // Swept cross-section along Z following height h(z). sect: [x, y, smooth, layer]
  ribbon(sect, z0, z1, dz, h, o = {}) {
    const n = Math.round((z1 - z0) / dz), seg = [];
    for (let i = 0; i < sect.length - 1; i++) { const dx = sect[i + 1][0] - sect[i][0], dy = sect[i + 1][1] - sect[i][1], l = Math.hypot(dx, dy); seg.push([-dy / l, dx / l, l]); }
    const nr = (i, k, z) => {
      let s = seg[k]; if (sect[i][2]) { const a = seg[i - 1], b = seg[i]; if (a && b) { const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); s = [x / l, y / l]; } }
      const dh = (h(z + 0.05) - h(z - 0.05)) / 0.1; return new Vector3(s[0], s[1], -dh * s[1]).normalize();
    };
    for (let j = 0; j < n; j++) {
      const a = z0 + (z1 - z0) * j / n, b = z0 + (z1 - z0) * (j + 1) / n, ha = h(a), hb = h(b); let u = 0;
      for (let k = 0; k < sect.length - 1; k++) {
        const p = sect[k], q = sect[k + 1], N4 = [nr(k, k, a), nr(k + 1, k, a), nr(k + 1, k, b), nr(k, k, b)];
        this.quad(new Vector3(p[0], p[1] + ha, a), new Vector3(q[0], q[1] + ha, a), new Vector3(q[0], q[1] + hb, b), new Vector3(p[0], p[1] + hb, b), N4[0].clone().add(N4[2]), { layer: p[3], tint: p[4] }, N4, [[u, a], [u + seg[k][2], a], [u + seg[k][2], b], [u, b]]);
        u += seg[k][2];
      }
    }
  }
}
export { rgb };
