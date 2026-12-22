// Assembles a course into meshes: chunked snow with level of detail, far ranges, forests, features and buildings.

import * as THREE from 'three';
import { D0, FLOOR } from './course.js';
import { clamp, damp, fbm, mulberry32, smooth } from './util.js';
import { treeGeometry, farTreeGeometry, rockGeometry, lodgeGeometry, gateGeometry, personGeometry, chairGeometry } from './voxel.js';

/* ------------------------------------------------------------------ near terrain: 36 m chunks, 4 levels of detail */
const CN = 72, ROW = CN + 1;
const lodIndex = [];
function chunkIndex(l) {
  if (lodIndex[l]) return lodIndex[l];
  const st = 1 << l, I = [], V = (i, j) => j * ROW + i, SK = ROW * ROW, sk = (e, k) => SK + e * ROW + k;
  for (let j = 0; j < CN; j += st) for (let i = 0; i < CN; i += st) { const a = V(i, j), b = V(i + st, j), c = V(i + st, j + st), d = V(i, j + st); if (((i + j) / st) & 1) I.push(a, b, c, a, c, d); else I.push(a, b, d, b, c, d); }
  // skirts hide the cracks between neighbouring levels
  for (let k = 0; k < CN; k += st) {
    I.push(V(k, 0), sk(0, k), V(k + st, 0), V(k + st, 0), sk(0, k), sk(0, k + st)); I.push(V(k, CN), V(k + st, CN), sk(1, k), V(k + st, CN), sk(1, k + st), sk(1, k));
    I.push(V(0, k), V(0, k + st), sk(2, k), V(0, k + st), sk(2, k + st), sk(2, k)); I.push(V(CN, k), sk(3, k), V(CN, k + st), V(CN, k + st), sk(3, k), sk(3, k + st));
  }
  return (lodIndex[l] = new THREE.BufferAttribute(new Uint16Array(I), 1));
}
function buildChunk(c, ci, cj, mat) {
  const nV = ROW * ROW + 4 * ROW, pos = new Float32Array(nV * 3), nor = new Int8Array(nV * 4), sf = new Uint8Array(nV * 4), au = new Float32Array(nV), S = { h: 0, gx: 0, gz: 0 };
  const put = (v, i, j, drop) => {
    const gi = ci * CN + i, gj = cj * CN + j, x = -c.XH + gi * 0.5, d = D0 + gj * 0.5, q = gj * c.NPX + gi;
    c.sample(x, -d, S);
    const il = 127 / Math.hypot(S.gx, 1, S.gz);
    pos[v * 3] = x; pos[v * 3 + 1] = S.h - drop; pos[v * 3 + 2] = -d; nor[v * 4] = -S.gx * il; nor[v * 4 + 1] = il; nor[v * 4 + 2] = -S.gz * il;
    sf[v * 4] = c.gGroom[q]; sf[v * 4 + 1] = c.gRock[q]; sf[v * 4 + 2] = c.gAO[q]; sf[v * 4 + 3] = c.gLight[q]; au[v] = x - c.centerX(d);
  };
  for (let j = 0; j <= CN; j++) for (let i = 0; i <= CN; i++) put(j * ROW + i, i, j, 0);
  for (let k = 0; k <= CN; k++) { const b = ROW * ROW; put(b + k, k, 0, 2.5); put(b + ROW + k, k, CN, 2.5); put(b + 2 * ROW + k, 0, k, 2.5); put(b + 3 * ROW + k, CN, k, 2.5); }
  const A = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 4, true), aSurf: new THREE.BufferAttribute(sf, 4, true), aU: new THREE.BufferAttribute(au, 1) };
  const geos = [0, 1, 2, 3].map((l) => { const g = new THREE.BufferGeometry(); for (const k in A) g.setAttribute(k, A[k]); g.setIndex(chunkIndex(l)); return g; });
  geos[0].computeBoundingSphere(); for (const g of geos) g.boundingSphere = geos[0].boundingSphere;
  const m = new THREE.Mesh(geos[2], mat); m.receiveShadow = true; m.castShadow = true;
  m.userData = { geos, cx: -c.XH + ci * 36 + 18, cz: -(D0 + cj * 36 + 18), lod: 2 };
  return m;
}

/* ------------------------------------------------------------------ backdrop grids */
function buildFar(c, cell, x0, x1, d0, d1, hole, sink, mat) {
  const nx = Math.round((x1 - x0) / cell), nd = Math.round((d1 - d0) / cell), W = nx + 1, H = new Float32Array(W * (nd + 1)), lift = new Uint8Array(W * (nd + 1));
  const pos = new Float32Array(W * (nd + 1) * 3), nor = new Int8Array(W * (nd + 1) * 4), sf = new Uint8Array(W * (nd + 1) * 4), I = [];
  const T = (x, d) => c.terrainH(x, d), e = cell * 0.5;
  for (let j = 0; j <= nd; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * cell, d = d0 + j * cell, v = j * W + i, inside = x > hole[0] + 0.1 && x < hole[1] - 0.1 && d > hole[2] + 0.1 && d < hole[3] - 0.1;
    if (inside && x > hole[0] + cell * 1.1 && x < hole[1] - cell * 1.1 && d > hole[2] + cell * 1.1 && d < hole[3] - cell * 1.1) { lift[v] = 2; continue; }
    const h = T(x, d), gx = (T(x + e, d) - T(x - e, d)) / cell, gd = (T(x, d + e) - T(x, d - e)) / cell, il = 127 / Math.hypot(gx, 1, gd), slope = Math.hypot(gx, gd);
    H[v] = h; pos[v * 3] = x; pos[v * 3 + 1] = h - (inside ? sink : 0.06); pos[v * 3 + 2] = -d; nor[v * 4] = -gx * il; nor[v * 4 + 1] = il; nor[v * 4 + 2] = gd * il;
    const treeline = 1 - smooth(230, 330, h), forest = treeline * smooth(FLOOR + 1, FLOOR + 8, h) * smooth(-0.15, 0.2, fbm(x * 0.004 + 9, d * 0.004 - 4, 3)) * (1 - smooth(0.9, 1.3, slope));
    sf[v * 4] = 255 * forest; sf[v * 4 + 1] = 255 * smooth(0.85, 1.35, slope); sf[v * 4 + 2] = 255; sf[v * 4 + 3] = 0;
  }
  for (let j = 0; j < nd; j++) for (let i = 0; i < nx; i++) { const a = j * W + i, b = a + 1, cc = a + W + 1, d = a + W; if (lift[a] === 2 || lift[b] === 2 || lift[cc] === 2 || lift[d] === 2) continue; I.push(a, b, d, b, cc, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aSurf', new THREE.BufferAttribute(sf, 4, true)); g.setAttribute('aU', new THREE.BufferAttribute(new Float32Array(W * (nd + 1)), 1));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1)); g.computeBoundingSphere();
  return { mesh: new THREE.Mesh(g, mat), H, W, nx, nd, x0, d0, cell, sf, lift };
}

/* ------------------------------------------------------------------ forest: instances sorted into detail levels as you ride */
class Forest {
  constructor(items, mat, group, farMat) {
    this.items = items; this.batches = new Map(); this.last = new THREE.Vector3(1e9, 0, 0); this.lastDir = new THREE.Vector3(); this.scale = 1;
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), count = {};
    for (const t of items) { const k = t.kind + t.variant; count[k] = (count[k] || 0) + 1; }
    for (const k in count) {
      const t = items.find((q) => q.kind + q.variant === k), lods = [0, 1, 2].map((l) => {
        const im = new THREE.InstancedMesh(treeGeometry(t.kind, t.variant, l), l === 2 ? farMat : mat, count[k]);
        im.count = 0; im.castShadow = l < 2; im.receiveShadow = l < 2; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(im); return im;
      });
      this.batches.set(k, lods);
    }
    for (const t of items) { Q.setFromAxisAngle(Y, t.rot); V.set(t.x, t.y - 0.1, -t.d); S.setScalar(t.s); M.compose(V, Q, S); t.m = new Float32Array(M.elements); t.b = this.batches.get(t.kind + t.variant); }
    this.dir = new THREE.Vector3();
  }
  update(cam, force) {
    cam.getWorldDirection(this.dir);
    if (!force && cam.position.distanceToSquared(this.last) < 4 && this.dir.dot(this.lastDir) > 0.997) return;
    this.last.copy(cam.position); this.lastDir.copy(this.dir);
    for (const l of this.batches.values()) for (const m of l) m.count = 0;
    const px = cam.position.x, pz = cam.position.z, dx = this.dir.x, dz = this.dir.z, r0 = 16 * this.scale, r1 = 60 * this.scale, cosA = Math.cos(Math.min(1.45, (cam.fov * Math.PI / 360) * Math.max(1, cam.aspect) + 0.42)), hl = Math.hypot(dx, dz) || 1;
    for (const t of this.items) {
      const ex = t.x - px, ez = -t.d - pz, q = ex * ex + ez * ez;
      if (q > 900) { const dist = Math.sqrt(q); if ((ex * dx + ez * dz) / (dist * hl) < cosA) continue; }
      const dist = Math.sqrt(q), m = t.b[dist < r0 ? 0 : dist < r1 ? 1 : 2];
      m.instanceMatrix.array.set(t.m, m.count++ * 16);
    }
    for (const l of this.batches.values()) for (const m of l) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; }
  }
}

/* ------------------------------------------------------------------ helpers for solid parts */
function merge(list) {
  let n = 0; const parts = list.map((g) => (g.index ? g.toNonIndexed() : g)); parts.forEach((p) => (n += p.attributes.position.count));
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const p of parts) { pos.set(p.attributes.position.array, o * 3); nor.set(p.attributes.normal.array, o * 3); o += p.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return g;
}
const box = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
/** A tube of the given cross-section swept along a rail's path. */
function sweep(r, prof, drop = 0) {
  const n = r.P.length, k = prof.length, pos = [], nor = [], ind = [];
  for (let i = 0; i < n; i++) {
    const t = r.T[i], hl = Math.hypot(t[0], t[2]), sx = -t[2] / hl, sz = t[0] / hl, ux = -t[0] * t[1] / hl, uy = hl, uz = -t[2] * t[1] / hl, P = r.P[i];
    for (let e = 0; e < k; e++) { const a = prof[e], b = prof[(e + 1) % k], nx = a[1] - b[1], ny = b[0] - a[0], nl = Math.hypot(nx, ny); for (const q of [a, b]) { pos.push(P[0] + sx * q[0] + ux * (q[1] - drop), P[1] + uy * (q[1] - drop), P[2] + sz * q[0] + uz * (q[1] - drop)); nor.push((sx * nx + ux * ny) / nl, (uy * ny) / nl, (sz * nx + uz * ny) / nl); } }
  }
  const row = k * 2;
  for (let i = 0; i < n - 1; i++) for (let e = 0; e < k; e++) { const a = i * row + e * 2, b = a + 1, c = a + row, d = c + 1; ind.push(a, b, c, b, d, c); }
  for (const i of [0, n - 1]) for (let e = 1; e < k - 1; e++) { const s = i * row; if (i) ind.push(s, s + e * 2, s + e * 2 + 2); else ind.push(s, s + e * 2 + 2, s + e * 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3)); g.setIndex(ind); return g;
}
const circle = (r, n) => Array.from({ length: n }, (_, i) => { const a = -(i / n) * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r]; });
const rect = (w, y0, y1) => [[w, y1], [w, y0], [-w, y0], [-w, y1]];

/** Build everything for a course. Returns { group, update(...), dispose() }. */
export async function buildWorld(gfx, c, progress) {
  const group = new THREE.Group(), { patchMaterial } = gfx, spec = c.spec, mats = [];
  const M = (color, o = {}, p = {}) => { const m = patchMaterial(new THREE.MeshLambertMaterial(Object.assign({ color }, o)), p); mats.push(m); return m; };
  const snow = gfx.snowMaterial(false), snowFar = gfx.snowMaterial(true); mats.push(snow, snowFar);

  /* terrain */
  const chunks = [], ncx = Math.ceil((c.XH * 2) / 36), ncd = Math.round((c.D1 - D0) / 36);
  for (let j = 0; j < ncd; j++) { for (let i = 0; i < ncx; i++) { const m = buildChunk(c, i, j, snow); chunks.push(m); group.add(m); } if (j % 3 === 0) await progress((0.5 * j) / ncd, 'Smoothing snow'); }
  const mx = c.XH + 216, md0 = D0 - 216, md1 = c.D1 + 216;
  const mid = buildFar(c, 6, -mx, mx, md0, md1, [-c.XH, c.XH, D0, c.D1], 3, snowFar); mid.mesh.receiveShadow = false; group.add(mid.mesh);
  await progress(0.66, 'Raising the far ranges');
  const E = 36 * 76; group.add(buildFar(c, 36, -E, E, D0 - 36 * 72, D0 + 36 * (72 + ncd), [-mx, mx, md0, md1], 16, snowFar).mesh);
  await progress(0.78, 'Planting the forest');

  /* trees */
  const treeMat = M(0xffffff, { vertexColors: true }, { sway: true, fade: true }), treeFar = M(0xffffff, { vertexColors: true });
  const forest = new Forest(c.trees, treeMat, group, treeFar); let farTrees = null, farMax = 0;
  {
    const rnd = mulberry32(8), spots = [], cap = 1700;
    for (let tries = 0; tries < 26000 && spots.length < cap; tries++) {
      const i = (rnd() * mid.nx) | 0, j = (rnd() * mid.nd) | 0, v = j * mid.W + i; if (mid.lift[v] || mid.sf[v * 4] < 90) continue;
      const x = mid.x0 + (i + rnd()) * 6, d = mid.d0 + (j + rnd()) * 6; if (Math.abs(x) < c.XH + 3 && d > D0 - 3 && d < c.D1 + 3) continue;
      spots.push([x, mid.H[v] - 0.4, -d, 0.9 + rnd() * 0.6]);
    }
    const im = new THREE.InstancedMesh(farTreeGeometry(), treeFar, spots.length || 1), m = new THREE.Matrix4();
    spots.forEach((s, i) => { m.makeScale(s[3], s[3] * 1.1, s[3]); m.setPosition(s[0], s[1], s[2]); im.setMatrixAt(i, m); }); im.count = farMax = spots.length; im.frustumCulled = false; group.add(im); farTrees = im;
  }
  const solid = M(0xffffff, { vertexColors: true }, { fade: true }), glowMat = M(0xffffff, { vertexColors: true }, { glow: true });
  {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), BAND = 120;
    for (let v = 0; v < 3; v++) for (let b = -1; b <= c.D1 / BAND; b++) {
      const list = c.rocks.filter((r) => r.variant === v && Math.floor(r.d / BAND) === b); if (!list.length) continue;
      const im = new THREE.InstancedMesh(rockGeometry(v), solid, list.length);
      list.forEach((r, i) => { m.compose(new THREE.Vector3(r.x, r.y - 0.12, -r.d), q.setFromAxisAngle(Y, r.rot), new THREE.Vector3().setScalar(r.s)); im.setMatrixAt(i, m); });
      im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
    }
  }
  await progress(0.86, 'Building features');

  /* buildings */
  const smoke = [];
  if (c.lodge) {
    const L = c.lodge, { geo, smoke: s } = lodgeGeometry(L.x1 - L.x0, L.d1 - L.d0), m = new THREE.Mesh(geo, glowMat);
    m.position.set(L.x0, L.y, -L.d1); m.castShadow = m.receiveShadow = true; group.add(m); smoke.push([L.x0 + s[0], L.y + s[1], -L.d1 + s[2]]);
  }
  for (const g of c.gates) { const m = new THREE.Mesh(gateGeometry(g.kind, g.half), glowMat); m.position.set(g.x, g.y, -g.d); m.castShadow = true; group.add(m); }

  /* lantern posts */
  if (c.lanterns.length) {
    const n = c.lanterns.length, m = new THREE.Matrix4();
    const post = merge([box(0.14, 1.8, 0.14, 0, 0.7, 0), box(0.24, 0.1, 0.24, 0, 0.05, 0), box(0.44, 0.07, 0.44, 0, 1.63, 0)]);
    const frame = merge([box(0.46, 0.06, 0.46, 0, 2.1, 0), box(0.34, 0.08, 0.34, 0, 2.17, 0), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => box(0.045, 0.42, 0.045, a * 0.18, 1.87, b * 0.18))]);
    const core = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.2, 0.8) }); gfx.lanternCore = core; mats.push(core);
    const mk = (g, mat, cast) => { const im = new THREE.InstancedMesh(g, mat, n); c.lanterns.forEach((l, i) => { m.makeTranslation(l.x, l.y, -l.d); im.setMatrixAt(i, m); }); im.castShadow = cast; im.computeBoundingSphere(); group.add(im); };
    mk(post, M(0x3a2a1e), true); mk(frame, M(0x1f1c1b), true); mk(merge([box(0.5, 0.08, 0.5, 0, 2.24, 0)]), M(0xeef4fb), false); mk(merge([box(0.27, 0.34, 0.27, 0, 1.86, 0)]), core, false);
  } else gfx.lanternCore = null;

  /* kicker lips: paint lines that follow the snow, and flags */
  const paint = [], lip = M(0x2f7fe0, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }); lip.shadowSide = THREE.DoubleSide;
  const ribbon = (x0, x1, da, db) => { const n = Math.max(2, Math.round((x1 - x0) / 0.5)), pos = [], nor = [], ind = [], S = { h: 0, gx: 0, gz: 0 }; for (let i = 0; i <= n; i++) for (const d of [da, db]) { const x = x0 + ((x1 - x0) * i) / n; c.sample(x, -d, S); pos.push(x, S.h + 0.025, -d); const il = 1 / Math.hypot(S.gx, 1, S.gz); nor.push(-S.gx * il, il, -S.gz * il); if (i < n && d === da) { const v = i * 2; ind.push(v, v + 2, v + 1, v + 2, v + 3, v + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ind); return g; };
  for (const k of c.kickers) if (!k.natural) { const hw = k.w / 2 - 1.2; paint.push(ribbon(k.x - hw, k.x + hw, k.d - 0.85, k.d - 0.5)); if (k.h > 1.6) { paint.push(ribbon(k.x - hw, k.x + hw, k.d - 2.6, k.d - 2.42)); paint.push(ribbon(k.x - hw, k.x + hw, k.d + k.sh - 0.2, k.d + k.sh + 0.1)); } }
  if (c.pipe) for (const s of [-1, 1]) for (let d = c.pipe.d0 + 14; d < c.pipe.d1 - 10; d += 8) { const x = c.centerX(d) + s * (c.pipe.w / 2 + 0.35); paint.push(ribbon(x - 0.12, x + 0.12, d, d + 5)); }
  if (paint.length) { const m = new THREE.Mesh(merge(paint), lip); m.receiveShadow = true; group.add(m); }
  if (c.flags.length) {
    const pole = [], cloth = { red: [], blue: [] };
    for (const f of c.flags) { pole.push(box(0.08, 3.2, 0.08, f.x, f.y + 1.6, -f.d)); cloth[f.color].push(box(0.9, 0.55, 0.04, f.x + 0.48, f.y + 2.86, -f.d)); }
    const add = (g, m) => { const o = new THREE.Mesh(merge(g), m); o.castShadow = true; group.add(o); };
    add(pole, M(0x3a3f4a)); add(cloth.red, M(0xe0452f)); add(cloth.blue, M(0x2f7fe0));
  }

  /* rails, boxes and logs */
  {
    const steel = [], deck = [], wood = [], bark = [], legs = [];
    for (const r of c.rails) {
      const isBox = r.kind === 'box', log = r.kind === 'log';
      if (isBox) { deck.push(sweep(r, rect(0.46, -0.05, 0))); wood.push(sweep(r, rect(0.5, -0.42, -0.05))); steel.push(sweep(r, [[0.52, 0.015], [0.52, -0.06], [0.44, -0.06], [0.44, 0.015]])); steel.push(sweep(r, [[-0.44, 0.015], [-0.44, -0.06], [-0.52, -0.06], [-0.52, 0.015]])); }
      else if (log) { bark.push(sweep(r, circle(0.27, 8), 0.27)); deck.push(sweep(r, [[0.12, 0.012], [0.12, -0.04], [-0.12, -0.04], [-0.12, 0.012]])); }
      else steel.push(sweep(r, circle(0.055, 8), 0.055));
      if (!log) for (let s = 1.2; s < r.len; s += isBox ? 2.6 : 2.2) {
        let i = 0; while (r.L[i + 1] < s) i++; const P = r.P[i], gy = c.heightAt(P[0], P[2]) - 0.4, th = isBox ? 0.3 : 0.08, h = P[1] - th - gy; if (h < 0.45) continue;
        if (isBox) for (const q of [-0.36, 0.36]) legs.push(box(0.1, h, 0.1, P[0] + q, gy + h / 2, P[2])); else legs.push(box(0.09, h, 0.09, P[0], gy + h / 2, P[2]));
      }
    }
    const add = (l, m) => { if (!l.length) return; const o = new THREE.Mesh(merge(l), m); o.castShadow = o.receiveShadow = true; group.add(o); };
    add(steel, M(0xc4ccd8, {}, { rim: 0.6 })); add(deck, M(0xf3f1ea)); add(wood, M(0xe07a26)); add(bark, M(0x5a4030)); add(legs, M(0xc9611c));
  }

  /* floodlights */
  if (spec.floods) {
    const pole = [], head = [];
    for (const [d, xo] of spec.floods) { const x = c.centerX(d) + xo * 1.12, y = c.heightAt(x, -d); pole.push(box(0.24, 9, 0.24, x, y + 4.2, -d)); head.push(box(1.7, 0.5, 0.18, x - Math.sign(xo) * 0.3, y + 8.8, -d)); }
    const o = new THREE.Mesh(merge(pole), M(0x2b2f3a)); o.castShadow = true; group.add(o);
    const hm = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 8, 6.4) }); mats.push(hm); group.add(new THREE.Mesh(merge(head), hm));
  }

  /* frozen ponds */
  for (const p of c.ponds) { const m = new THREE.Mesh(new THREE.CircleGeometry(p.r * 0.96, 40), M(0x9fcbe2, { transparent: true, opacity: 0.86 }, { rim: 1.1 })); m.rotation.x = -Math.PI / 2; m.position.set(p.x, p.y + 0.12, -p.d); m.receiveShadow = true; group.add(m); }

  /* chairlift */
  let chairs = null;
  if (c.lift) {
    const T = c.lift.towers, x = c.lift.x, metal = [], cable = [];
    for (const t of T) { metal.push(box(0.42, t.h + 1, 0.42, x, t.y + t.h / 2 - 0.5, -t.d), box(4.2, 0.26, 0.3, x, t.y + t.h, -t.d), box(0.3, 0.3, 1.3, x - 1.9, t.y + t.h + 0.2, -t.d), box(0.3, 0.3, 1.3, x + 1.9, t.y + t.h + 0.2, -t.d)); }
    const seg = []; let L = 0; for (let i = 0; i < T.length - 1; i++) { const a = T[i], b = T[i + 1], l = Math.hypot(b.d - a.d, b.y + b.h - a.y - a.h); seg.push([L, l, a, b]); L += l; }
    const at = (s, out) => { s = ((s % L) + L) % L; for (const [l0, l, a, b] of seg) if (s <= l0 + l) { const f = (s - l0) / l; out.set(0, a.y + a.h + 0.3 + (b.y + b.h - a.y - a.h) * f - 4 * 1.1 * f * (1 - f), -(a.d + (b.d - a.d) * f)); return out; } return out; };
    const p = new THREE.Vector3(), q = new THREE.Vector3();
    for (const sx of [-1.9, 1.9]) for (let s = 0; s < L; s += 6) { at(s, p); at(Math.min(L - 0.01, s + 6), q); const g = new THREE.BoxGeometry(0.05, 0.05, p.distanceTo(q)); g.lookAt(q.clone().sub(p)); g.translate(x + sx, (p.y + q.y) / 2, (p.z + q.z) / 2); cable.push(g); }
    const o = new THREE.Mesh(merge(metal), M(0x4a5263)); o.castShadow = true; group.add(o); group.add(new THREE.Mesh(merge(cable), M(0x22252d)));
    const n = Math.floor(L / 16), im = new THREE.InstancedMesh(chairGeometry(), M(0xffffff, { vertexColors: true }), n * 2); im.frustumCulled = false; group.add(im);
    const m = new THREE.Matrix4(), rot = new THREE.Matrix4().makeRotationY(Math.PI);
    chairs = (time) => { for (let i = 0; i < n; i++) { at(i * 16 + time * 2.4, p); m.makeTranslation(x - 1.9, p.y, p.z); im.setMatrixAt(i, m); at(i * 16 - time * 2.4, p); m.makeTranslation(x + 1.9, p.y, p.z).multiply(rot); im.setMatrixAt(n + i, m); } im.instanceMatrix.needsUpdate = true; };
  }

  /* spectators beside the big features */
  let crowd = null;
  if (spec.crowd) {
    const rnd = mulberry32(4), P = [], cols = [0xe0452f, 0x2f7fe0, 0xf2c23c, 0x2a8f8c, 0xf08a3c, 0x8a5ad0, 0xf4f4f4, 0x3fae5a];
    for (const [d, xo] of spec.crowd) for (let i = 0; i < 13; i++) { const x = c.centerX(d) + Math.sign(xo) * (Math.abs(xo) + 1 + rnd() * 2.4), dd = d - 5 + rnd() * 15; P.push([x, c.heightAt(x, -dd), -dd, rnd() * 6.28, cols[(rnd() * cols.length) | 0], Math.sign(xo)]); }
    const im = new THREE.InstancedMesh(personGeometry(), M(0xffffff, { vertexColors: true }), P.length), m = new THREE.Matrix4(), col = new THREE.Color(), rot = new THREE.Matrix4(); im.castShadow = true;
    P.forEach((p, i) => im.setColorAt(i, col.set(p[4]).lerp(new THREE.Color(1, 1, 1), 0.12))); im.frustumCulled = false; group.add(im);
    let cheer = 0;
    crowd = (time, dt, amt) => { cheer = Math.max(amt, damp(cheer, 0, 0.6, dt)); P.forEach((p, i) => { const j = Math.max(0, Math.sin(time * (6 + (i % 3)) + p[3])) * (0.03 + cheer * 0.42); rot.makeRotationY(p[5] * Math.PI / 2 + Math.sin(time * 0.7 + p[3]) * 0.3); m.makeTranslation(p[0], p[1] + j, p[2]).multiply(rot); im.setMatrixAt(i, m); }); im.instanceMatrix.needsUpdate = true; };
  }
  await progress(1, 'Ready');

  /** Per-frame: detail levels around the camera, moving parts. */
  let cheerAmt = 0;
  function update(time, dt, camera, force) {
    const k = gfx.QUALITY[gfx.quality].tree, px = camera.position.x, pz = camera.position.z;
    for (const m of chunks) {
      const u = m.userData, d = Math.max(0, Math.max(Math.abs(u.cx - px), Math.abs(u.cz - pz)) - 18), l = d < 20 * k ? 0 : d < 62 * k ? 1 : d < 170 * k ? 2 : 3;
      if (l !== u.lod) { u.lod = l; m.geometry = u.geos[l]; } m.castShadow = d < 46;
    }
    farTrees.count = Math.round(farMax * Math.min(1, k * 0.7)); forest.scale = clamp(k, 0.6, 1.8); forest.update(camera, force);
    if (chairs) chairs(time); if (crowd) { crowd(time, dt, cheerAmt); cheerAmt = 0; }
  }
  function dispose() {
    group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !o.userData.shared) { if (o.userData.geos) o.userData.geos.forEach((g) => g.dispose()); else if (!o.isInstancedMesh) o.geometry.dispose(); } });
    for (const m of mats) m.dispose(); gfx.scene.remove(group); gfx.lanternCore = null;
  }
  gfx.scene.add(group);
  return { group, smoke, update, dispose, cheer: (a) => { cheerAmt = Math.max(cheerAmt, a); }, stats: { chunks: chunks.length, trees: c.trees.length } };
}
