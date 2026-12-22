// Procedural mesh builder. Everything in the game is generated here: no model or texture files.
// Paint state: colour + material (e emissive, s specular, k kind: 0 cloth/skin, .5 hair band, 1 metal, o outline width).
import { add, sub, mul, dot, cross, norm, len, hex, mix, mix3, clamp, TAU, xf, xd } from './math.js';

export class Builder {
  constructor() {
    this.pos = []; this.nrm = []; this.out = []; this.col = []; this.mat = []; this.bon = []; this.wgt = []; this.uv = []; this.idx = [];
    this.c = [1, 1, 1]; this.m = { e: 0, s: 0.1, k: 0, o: 1 }; this.b = [[0, 1]]; this.T = null; this.uvf = null; this.grad = null;
  }
  paint(c, m = {}) { this.c = hex(c); this.m = { e: 0, s: 0.1, k: 0, o: 1, ...m }; return this; }
  bone(b, w) { this.b = Array.isArray(b) ? b : [[b, w ?? 1]]; return this; }
  // transform applied to every following primitive (or null)
  at(m) { this.T = m; return this; }

  // verts: [{p, b?, c?}], tris: [[a,b,c]]
  prim(verts, tris, { flat = false, uv = null, inside = null } = {}) {
    const T = this.T;
    const P = verts.map(v => T ? xf(T, v.p) : v.p);
    if (!inside && tris.length) { // closed shapes: make the signed volume positive so every surface faces out
      let c = [0, 0, 0], vol = 0; for (const p of P) c = add(c, p); c = mul(c, 1 / P.length);
      for (const t of tris) vol += dot(sub(P[t[0]], c), cross(sub(P[t[1]], c), sub(P[t[2]], c)));
      if (vol < 0) for (const t of tris) { const x = t[1]; t[1] = t[2]; t[2] = x; }
    }
    // smooth normals welded by position
    const key = p => `${Math.round(p[0] * 2e4)},${Math.round(p[1] * 2e4)},${Math.round(p[2] * 2e4)}`;
    const acc = new Map(); const K = P.map(key);
    const fn = [];
    // orient consistently outward when an inside point is given
    for (const t of tris) {
      let n = cross(sub(P[t[1]], P[t[0]]), sub(P[t[2]], P[t[0]]));
      if (inside) { const c = mul(add(add(P[t[0]], P[t[1]]), P[t[2]]), 1 / 3); const ip = T ? xf(T, inside) : inside; if (dot(n, sub(c, ip)) < 0) { const x = t[1]; t[1] = t[2]; t[2] = x; n = mul(n, -1); } }
      const l = len(n);
      fn.push(l > 1e-12 ? mul(n, 1 / l) : [0, 0, 0]);
      if (l > 1e-12) for (const i of t) {
        // angle-free accumulation of unit normals, de-duplicated per direction for clean box corners
        const a = acc.get(K[i]) || []; const u = fn[fn.length - 1];
        if (!a.some(q => dot(q.n, u) > 0.995)) a.push({ n: u, w: 1 });
        acc.set(K[i], a);
      }
    }
    const sm = K.map(k => { const a = acc.get(k); if (!a) return [0, 1, 0]; return norm(a.reduce((s, q) => add(s, q.n), [0, 0, 0])); });
    const push = (i, n) => {
      const v = verts[i], p = P[i];
      this.pos.push(...p); this.nrm.push(...n); this.out.push(...sm[i]);
      const c = v.c ? hex(v.c) : this.c; const g = this.grad ? this.grad(p, n) : 1;
      this.col.push(clamp(c[0] * g) * 255, clamp(c[1] * g) * 255, clamp(c[2] * g) * 255, clamp(v.e ?? this.m.e) * 255);
      this.mat.push(this.m.s * 255, this.m.k * 255, clamp(v.t ?? 0) * 255, (v.o ?? this.m.o) * 255);
      const bs = (v.b || this.b).slice(0, 4); let sum = 0; for (const q of bs) sum += q[1];
      let left = 255; const B = [0, 0, 0, 0], W = [0, 0, 0, 0];
      bs.forEach((q, j) => { B[j] = q[0]; W[j] = j === bs.length - 1 ? left : Math.round(q[1] / sum * 255); left -= W[j]; });
      this.bon.push(...B); this.wgt.push(...W);
      const U = uv ? uv(v.p) : null; this.uv.push(U ? U[0] : -1, U ? U[1] : -1);
      return this.pos.length / 3 - 1;
    };
    if (flat) tris.forEach((t, k) => { if (fn[k][0] || fn[k][1] || fn[k][2]) this.idx.push(push(t[0], fn[k]), push(t[1], fn[k]), push(t[2], fn[k])); });
    else { const base = verts.map((_, i) => push(i, sm[i])); for (const t of tris) this.idx.push(base[t[0]], base[t[1]], base[t[2]]); }
    return this;
  }

  // Tube through rings {p, rx, rz, b?, c?, q?(squareness 0..1), ox?}; x axis reference keeps the cross-section from twisting.
  loft(rings, { n = 12, ref = [1, 0, 0], cap = true, flat = false, round = 0.5, shape = null } = {}) {
    const verts = [], tris = [];
    const R = rings.length;
    const dir = i => norm(sub(rings[Math.min(R - 1, i + 1)].p, rings[Math.max(0, i - 1)].p));
    rings.forEach((r, i) => {
      const d = dir(i); let x = sub(ref, mul(d, dot(ref, d))); x = len(x) < 1e-4 ? norm(cross([0, 0, 1], d)) : norm(x); const z = cross(x, d);
      for (let j = 0; j < n; j++) {
        const a = j / n * TAU; let cx = Math.cos(a), cz = Math.sin(a);
        const q = r.q ?? 0; if (q) { const m = 1 / Math.max(Math.abs(cx), Math.abs(cz)); const k = mix(1, m, q); cx *= k; cz *= k; }
        const s = shape ? shape(a, i) : 1;
        verts.push({ p: add(r.p, add(mul(x, cx * r.rx * s), mul(z, cz * (r.rz ?? r.rx) * s))), b: r.b, c: r.c, e: r.e, o: r.o, t: r.t });
      }
    });
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < n; j++) {
      const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n; tris.push([a, c, b], [b, c, d]);
    }
    if (cap) for (const [i, s] of [[0, -1], [R - 1, 1]]) {
      const r = rings[i], d = mul(dir(i), s); const k = verts.length;
      verts.push({ p: add(r.p, mul(d, Math.min(r.rx, r.rz ?? r.rx) * round)), b: r.b, c: r.c, e: r.e, o: r.o, t: r.t });
      for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n; tris.push(s > 0 ? [a, k, b] : [a, b, k]); }
    }
    return this.prim(verts, tris, { flat });
  }
  // ellipsoid with optional deform(p unit) -> p
  ball(c, r, { nu = 14, nv = 10, deform = null, flat = false, uv = null, keep = null, col = null } = {}) {
    r = Array.isArray(r) ? r : [r, r, r];
    const verts = [], tris = [], us = [];
    for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) {
      const th = i / nv * Math.PI, ph = j / nu * TAU; let u = [Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph)];
      us.push(u); if (deform) u = deform(u);
      verts.push({ p: [c[0] + u[0] * r[0], c[1] + u[1] * r[1], c[2] + u[2] * r[2]], c: col ? col(us[us.length - 1]) : undefined });
    }
    for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) {
      const a = i * (nu + 1) + j, b = a + 1, c2 = a + nu + 1, d = c2 + 1;
      for (const t of [[a, c2, b], [b, c2, d]]) { if (keep && !keep(t.map(k => us[k]))) continue; tris.push(t); }
    }
    return this.prim(verts, tris, { flat, uv });
  }
  // box with optional bevel-free taper: s=[w,h,d], top scale
  box(c, s, { top = 1, topz = null, flat = true, sx = 0, sz = 0 } = {}) {
    const v = []; topz = topz ?? top;
    for (const y of [-1, 1]) for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const k = y > 0 ? top : 1, kz = y > 0 ? topz : 1; v.push({ p: [c[0] + x * s[0] / 2 * k + (y > 0 ? sx : 0), c[1] + y * s[1] / 2, c[2] + z * s[2] / 2 * kz + (y > 0 ? sz : 0)] }); }
    const q = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
    const t = []; for (const f of q) t.push([f[0], f[1], f[2]], [f[0], f[2], f[3]]);
    return this.prim(v, t, { flat, inside: [c[0] + sx / 2, c[1], c[2] + sz / 2] });
  }
  // curved cone: hair locks, horns, spikes
  spike(p, d, l, r, { bend = [0, 0, 0], n = 6, seg = 4, flatten = 1, tip = 0.02, b, c2 = null, ref = [1, 0, 0], pw = 0.8 } = {}) {
    d = norm(d); const rings = []; const c1 = this.c;
    for (let i = 0; i <= seg; i++) { const t = i / seg; const k = Math.max(tip, Math.pow(1 - t, pw)) * (i === 0 ? 0.75 : 1);
      rings.push({ p: add(add(p, mul(d, l * t)), mul(bend, t * t * l)), rx: r * k, rz: r * k * flatten, b, c: c2 ? mix3(c1, hex(c2), t) : undefined }); }
    return this.loft(rings, { n, ref, round: 0.3 });
  }
  torus(c, R, r, { axis = [0, 1, 0], n = 24, m = 6, a0 = 0, a1 = TAU, ry = null } = {}) {
    const z = norm(axis); let x = Math.abs(z[1]) > 0.9 ? [1, 0, 0] : norm(cross([0, 1, 0], z)); const y = cross(z, x); const verts = [], tris = [];

    for (let i = 0; i <= n; i++) { const a = mix(a0, a1, i / n); const e = add(mul(x, Math.cos(a)), mul(y, Math.sin(a)));
      for (let j = 0; j <= m; j++) { const b = j / m * TAU; verts.push({ p: add(c, add(mul(e, R + Math.cos(b) * r), mul(z, Math.sin(b) * (ry ?? r)))) }); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + 1, c2 = a + m + 1, d = c2 + 1; tris.push([a, c2, b], [b, c2, d]); }
    return this.prim(verts, tris);
  }
  // extruded convex/fan polygon in the plane (u,v) with thickness along w
  plate(pts, c, u, v, th, { flat = true } = {}) {
    const w = norm(cross(u, v)); const n = pts.length; const V = [];
    const cen = mul(pts.reduce((s, p) => [s[0] + p[0], s[1] + p[1], 0], [0, 0, 0]), 1 / n);
    const P = (p, s) => ({ p: add(add(add(c, mul(u, p[0])), mul(v, p[1])), mul(w, s * th / 2)) });
    for (const s of [1, -1]) { for (const p of pts) V.push(P(p, s)); V.push(P(cen, s)); }
    const t = [];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; t.push([i, j, n], [n + 1 + j, n + 1 + i, 2 * n + 1], [i, n + 1 + i, j], [j, n + 1 + i, n + 1 + j]); }
    // fix winding if the polygon is clockwise
    let ar = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; ar += a[0] * b[1] - b[0] * a[1]; }
    if (ar < 0) for (const q of t) { const x = q[1]; q[1] = q[2]; q[2] = x; }
    return this.prim(V, t, { flat });
  }
  gem(c, r, h, { n = 6, flat = true, low = 0.6 } = {}) {
    return this.loft([{ p: [c[0], c[1] - h * low, c[2]], rx: 0.001 }, { p: c, rx: r }, { p: [c[0], c[1] + h, c[2]], rx: 0.001 }], { n, flat, cap: false });
  }
  data() {
    return { pos: new Float32Array(this.pos), nrm: new Float32Array(this.nrm), out: new Float32Array(this.out), col: new Uint8Array(this.col.map(v => Math.round(v))),
      mat: new Uint8Array(this.mat.map(v => Math.round(v))), bone: new Uint8Array(this.bon), wgt: new Uint8Array(this.wgt), uv: new Float32Array(this.uv), idx: this.idx };
  }
}
