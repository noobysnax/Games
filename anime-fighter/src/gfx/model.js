// Builds the ten fighters: one skinned mesh each, plus face textures. All shapes are generated from code.
import { Builder } from './builder.js';
import { makeRig, addChain, addSpin, B } from './rig.js';
import { add, sub, mul, norm, mix, shade, mixc, euler, mat, clamp, rand, TAU } from './math.js';

// ---------- palettes: default, alternate, two unlockables ----------
// a main, b second, c third, t trim, m metal, h hair, s skin, eye, aura (effects), glow (emissive parts)
export const PALETTES = {
  juno: [
    { s: '#f2c39c', h: '#1fa7a0', a: '#ff6b2c', b: '#fff1d8', c: '#27314f', t: '#ffc83a', m: '#c9ced8', eye: '#1c8f8a', aura: '#4fe6cf', glow: '#aef7ea' },
    { s: '#c98d63', h: '#f3e6c8', a: '#2f6fe0', b: '#ffffff', c: '#3b2a55', t: '#ff7fb0', m: '#c9ced8', eye: '#3456b8', aura: '#7fb4ff', glow: '#cfe2ff' },
    { s: '#f2c39c', h: '#22252e', a: '#22252e', b: '#8df05a', c: '#3a3f4d', t: '#8df05a', m: '#7a8090', eye: '#58b030', aura: '#a5ff62', glow: '#d6ffb8' },
    { s: '#8a5a3c', h: '#ffd35a', a: '#f7f0e0', b: '#e0a72c', c: '#7a4a18', t: '#ffd35a', m: '#ffd35a', eye: '#b07a10', aura: '#ffdc6b', glow: '#fff0b0' }],
  orrel: [
    { s: '#7c4f38', h: '#dfe3ee', a: '#24346e', b: '#f0e6d0', c: '#141b3a', t: '#e2b04a', m: '#e2b04a', eye: '#7fd8ff', aura: '#8f9bff', glow: '#ffe7a0' },
    { s: '#d9a988', h: '#5a4636', a: '#6b2440', b: '#f4e2cf', c: '#2c0f1e', t: '#d8dbe4', m: '#d8dbe4', eye: '#ff9db4', aura: '#ff7fa6', glow: '#ffd7e2' },
    { s: '#7c4f38', h: '#1a1c26', a: '#15171f', b: '#5b6275', c: '#0b0c11', t: '#63f0e0', m: '#8a94a8', eye: '#63f0e0', aura: '#63f0e0', glow: '#c0fff8' },
    { s: '#5b3826', h: '#fff4d0', a: '#fff4e0', b: '#e0a72c', c: '#8a5a1c', t: '#ffc83a', m: '#ffc83a', eye: '#ffc83a', aura: '#ffdc6b', glow: '#fff0b0' }],
  bram: [
    { s: '#e2a27c', h: '#c8431e', a: '#5a3526', b: '#e9dfcc', c: '#2c2a31', t: '#d89a3a', m: '#6e6a70', eye: '#6b3a16', aura: '#ff7a2a', glow: '#ff9a3a' },
    { s: '#8a5a3e', h: '#2a1c18', a: '#28455c', b: '#dfe6ea', c: '#1b2430', t: '#c0c6cc', m: '#4d5a66', eye: '#3a2a1c', aura: '#5fb4ff', glow: '#7fd0ff' },
    { s: '#e2a27c', h: '#e8e8ec', a: '#1f1f24', b: '#4a4a52', c: '#131316', t: '#ff4fa0', m: '#3a3a42', eye: '#7a2a50', aura: '#ff5fb0', glow: '#ff7fc8' },
    { s: '#c98d63', h: '#8a5a1c', a: '#f7f0e0', b: '#c9a040', c: '#7a4a18', t: '#ffd35a', m: '#e8b83a', eye: '#7a4a10', aura: '#ffdc6b', glow: '#ffe88a' }],
  vesper: [
    { s: '#f0d0bc', h: '#2a2f6b', a: '#e9c43a', b: '#2b3350', c: '#1a1e33', t: '#5fe3ff', m: '#d4dbe6', eye: '#4a6cff', aura: '#6fd8ff', glow: '#9feaff' },
    { s: '#b57a56', h: '#5a1f33', a: '#b5243a', b: '#2a1820', c: '#170c12', t: '#ffb3a0', m: '#d4dbe6', eye: '#c03040', aura: '#ff6f7f', glow: '#ffc0c0' },
    { s: '#f0d0bc', h: '#f1f3fa', a: '#1d2230', b: '#d9deea', c: '#0f121a', t: '#b48cff', m: '#aab2c4', eye: '#8a5cff', aura: '#b48cff', glow: '#dcc8ff' },
    { s: '#f0d0bc', h: '#f0c860', a: '#fff8e8', b: '#c9962c', c: '#6b4414', t: '#ffd35a', m: '#ffe6a0', eye: '#c08a18', aura: '#ffdc6b', glow: '#fff0b0' }],
  moss: [
    { s: '#6b4a30', h: '#4e7a34', a: '#3f6b35', b: '#8a6a42', c: '#2b3a22', t: '#d9c8a0', m: '#8a6a42', eye: '#b8ff5a', aura: '#8fe04a', glow: '#c8ff6a' },
    { s: '#8c8478', h: '#c05a28', a: '#b5521f', b: '#6b5a4c', c: '#4a2414', t: '#f0d8b0', m: '#6b5a4c', eye: '#ffc040', aura: '#ff9a3a', glow: '#ffd070' },
    { s: '#3a3f4a', h: '#bfe6f2', a: '#a8d4e4', b: '#59657a', c: '#2c3a4e', t: '#eef8ff', m: '#59657a', eye: '#7fe0ff', aura: '#8fdcff', glow: '#c8f2ff' },
    { s: '#5a3a18', h: '#ffd35a', a: '#d8a030', b: '#8a5a1c', c: '#5a3a10', t: '#fff0c8', m: '#8a5a1c', eye: '#fff0a0', aura: '#ffdc6b', glow: '#fff0b0' }],
  halla: [
    { s: '#efbd9b', h: '#e3b768', a: '#f0e6d2', b: '#24506e', c: '#d23c2e', t: '#f2c230', m: '#8d98a3', eye: '#2a6a8a', aura: '#5fc4ff', glow: '#ffe9a0' },
    { s: '#6e4530', h: '#1d1a1f', a: '#d9742c', b: '#2f3a34', c: '#23282a', t: '#f4e6c0', m: '#9aa39c', eye: '#5a3a1c', aura: '#5fe0b0', glow: '#c8ffe4' },
    { s: '#efbd9b', h: '#c8cfda', a: '#20242e', b: '#3a4152', c: '#7a1f3a', t: '#ff5f7f', m: '#596070', eye: '#ff5f7f', aura: '#ff6f8f', glow: '#ffb0c0' },
    { s: '#b57a56', h: '#fff0c0', a: '#fff8e8', b: '#c9962c', c: '#8a5a1c', t: '#ffd35a', m: '#ffd35a', eye: '#a87410', aura: '#ffdc6b', glow: '#fff0b0' }],
  lumen: [
    { s: '#e9c8b4', h: '#cfc3ea', a: '#4a2a86', b: '#f4f0fa', c: '#1a1228', t: '#ff5fa8', m: '#e6c46a', eye: '#d04a90', aura: '#c77fff', glow: '#ffc0f0' },
    { s: '#a87050', h: '#2a2320', a: '#16604e', b: '#f6f2e2', c: '#0e1f1b', t: '#ffc83a', m: '#e6c46a', eye: '#1f8a6a', aura: '#4fe0a8', glow: '#d0ffe8' },
    { s: '#e9c8b4', h: '#ff5a5a', a: '#f2f2f6', b: '#17171c', c: '#d8d8e0', t: '#e0263a', m: '#c0c4cc', eye: '#e0263a', aura: '#ff5f6a', glow: '#ffc8c8' },
    { s: '#e9c8b4', h: '#8a5a1c', a: '#c9962c', b: '#fff8e8', c: '#5a3a10', t: '#ffe88a', m: '#ffd35a', eye: '#a87410', aura: '#ffdc6b', glow: '#fff0b0' }],
  dune: [
    { s: '#b87446', h: '#b8421c', a: '#17a2a8', b: '#f0d6a0', c: '#7a2a4a', t: '#ffc23a', m: '#ffc23a', eye: '#1c9aa0', aura: '#6ff0f0', glow: '#a8fbff' },
    { s: '#e6b48c', h: '#1f1b2a', a: '#d8405a', b: '#fbe6d8', c: '#3a1f4a', t: '#d8dbe4', m: '#d8dbe4', eye: '#7a3aa0', aura: '#ff8fb0', glow: '#ffd0e0' },
    { s: '#6e4530', h: '#e8e4f4', a: '#3a2f7a', b: '#b8a8f0', c: '#1a1440', t: '#8f7bff', m: '#b0a8d0', eye: '#8f7bff', aura: '#a08fff', glow: '#d8d0ff' },
    { s: '#7c4f38', h: '#ffd35a', a: '#fff0cc', b: '#d8a030', c: '#8a5a1c', t: '#ffd35a', m: '#ffd35a', eye: '#c08a18', aura: '#ffdc6b', glow: '#fff0b0' }],
  gantry: [
    { s: '#8f969e', h: '#30343a', a: '#f2b01e', b: '#30343a', c: '#59616b', t: '#e8442a', m: '#9aa3ad', eye: '#5fe8ff', aura: '#ffc83a', glow: '#7fecff' },
    { s: '#8f969e', h: '#1f2d3a', a: '#d5dde4', b: '#2a5a8a', c: '#4a5866', t: '#ff8a1e', m: '#aab4be', eye: '#ff9a3a', aura: '#6fc4ff', glow: '#ffb060' },
    { s: '#5a5f66', h: '#17191d', a: '#25282e', b: '#17191d', c: '#3a3f47', t: '#ff2f4a', m: '#5a616b', eye: '#ff2f4a', aura: '#ff4f66', glow: '#ff7a8a' },
    { s: '#c9a040', h: '#6b4414', a: '#ffd35a', b: '#8a5a1c', c: '#c9962c', t: '#fff8e8', m: '#ffd35a', eye: '#fff8e8', aura: '#ffdc6b', glow: '#fff4c8' }],
  ashgar: [
    { s: '#d8cdbd', h: '#2a2226', a: '#2b2529', b: '#6e1f1c', c: '#17131a', t: '#b08a4a', m: '#4a4248', eye: '#ffb23a', aura: '#ff4a1e', glow: '#ff7a24' },
    { s: '#c8d0d8', h: '#1d2430', a: '#26303f', b: '#1f4a7a', c: '#10151e', t: '#b8c4d4', m: '#455060', eye: '#7fe0ff', aura: '#4aa8ff', glow: '#5fc8ff' },
    { s: '#e8e4dc', h: '#dcd8d0', a: '#d8d2c6', b: '#7a7468', c: '#8a8478', t: '#5a5448', m: '#b8b2a4', eye: '#b04aff', aura: '#b04aff', glow: '#c87aff' },
    { s: '#fff0c8', h: '#8a5a1c', a: '#c9962c', b: '#fff4e0', c: '#6b4414', t: '#ffe88a', m: '#ffd35a', eye: '#ffffff', aura: '#ffdc6b', glow: '#fff0b0' }],
};
export const PAL_NAMES = ['Classic', 'Alternate', 'Eclipse', 'Gilded'];

// proportions
const BUILD = {
  juno: { leg: 1.02, torso: 0.95, sh: 0.165, hipw: 0.09, chest: 0.128, waist: 0.095, limb: 0.92 },
  orrel: { leg: 1.12, torso: 1.06, sh: 0.185, arm: 1.08, chest: 0.135, waist: 0.105, limb: 0.9 },
  bram: { leg: 0.94, torso: 1.08, sh: 0.255, hipw: 0.115, arm: 1.04, chest: 0.2, waist: 0.17, limb: 1.45, head: 0.98 },
  vesper: { leg: 1.12, torso: 0.96, sh: 0.16, hipw: 0.088, chest: 0.122, waist: 0.088, limb: 0.84 },
  moss: { leg: 0.94, torso: 1.06, sh: 0.2, arm: 1.16, chest: 0.165, waist: 0.14, limb: 1.05, head: 1.02 },
  halla: { leg: 1.05, torso: 1.06, sh: 0.23, hipw: 0.115, arm: 1.03, chest: 0.175, waist: 0.14, limb: 1.25 },
  lumen: { leg: 1.13, torso: 0.98, sh: 0.17, chest: 0.124, waist: 0.092, limb: 0.86 },
  dune: { leg: 1.07, torso: 0.95, sh: 0.165, hipw: 0.095, chest: 0.12, waist: 0.085, limb: 0.9 },
  gantry: { leg: 0.96, torso: 1.2, sh: 0.33, hipw: 0.15, arm: 1.22, chest: 0.25, waist: 0.19, limb: 1.8, head: 1 },
  ashgar: { leg: 1.12, torso: 1.14, sh: 0.25, hipw: 0.115, arm: 1.08, chest: 0.19, waist: 0.145, limb: 1.25, head: 1 },
};

const at = (rig, b, o = [0, 0, 0]) => add(rig.rest[b], o);
const lerpW = (a, b, t) => t <= 0 ? [[a, 1]] : t >= 1 ? [[b, 1]] : [[a, 1 - t], [b, t]];

// ---------- body parts ----------
function torso(b, r, { k = 1, col = null, belly = null, bust = 0, y0 = -0.1, y1 = 1, q = 0.25 } = {}) {
  const R = r.rest, o = r.o, T = o.torso, h = R[0][1], c = o.chest * k, w = o.waist * k, hp = o.hipw * 1.42 * k;
  const ring = (y, rx, rz, z, b0, cc) => ({ p: [0, h + y * T, z], rx, rz, b: b0, c: cc, q });
  const all = [
    ring(-0.1, hp * 0.8, hp * 0.72, 0, [[0, 1]], belly), ring(-0.04, hp, hp * 0.8, 0, [[0, 1]], belly), ring(0.04, mix(hp, w, 0.5), hp * 0.72, 0, [[0, 0.8], [1, 0.2]], belly),
    ring(0.12, w, w * 0.8, 0.002, [[0, 0.2], [1, 0.7], [2, 0.1]], col), ring(0.2, mix(w, c, 0.6), w * 0.88, 0.006, [[1, 0.5], [2, 0.5]], col),
    ring(0.3, c * 1.08, c * (0.82 + bust), 0.012 + bust * 0.03, [[2, 1]], col), ring(0.38, c * 1.16, c * (0.78 + bust * 0.4), 0.006, [[2, 1]], col),
    ring(0.45, c * 0.98, c * 0.62, -0.006, [[2, 1]], col), ring(0.49, c * 0.5, c * 0.42, -0.01, [[2, 0.8], [3, 0.2]], col)];
  b.loft(all.filter(q2 => { const y = (q2.p[1] - h) / T; return y >= y0 && y <= y1; }), { n: 16 });
}
function limb(b, r, side, { arm = true, from = 0, to = 2, k = 1, cuff = 0, flare = 0, n = 10, cols = null } = {}) {
  // from/to: 0 joint, 1 elbow/knee, 2 wrist/ankle
  const i = arm ? (side > 0 ? B.uaL : B.uaR) : (side > 0 ? B.thL : B.thR);
  const R = r.rest, L = r.o.limb * k; const A = R[i], M = R[i + 1], E = R[i + 2];
  const rad = arm ? [0.058, 0.052, 0.043, 0.046, 0.032] : [0.086, 0.078, 0.056, 0.06, 0.038];
  const par = arm ? B.chest : B.hips; const rings = [];
  for (let s = 0; s <= 8; s++) {
    const t = s / 4; if (t < from - 0.01 || t > to + 0.01) continue;
    const p = t <= 1 ? add(A, mul(sub(M, A), t)) : add(M, mul(sub(E, M), t - 1));
    const q = t * 2, a = Math.min(3, Math.floor(q)); let rr = mix(rad[a], rad[a + 1], q - a) * L;
    if (t > to - 0.3) rr += cuff; if (flare) rr *= 1 + flare * clamp((t - from) / (to - from));
    let w; if (t < 0.25 && !arm) w = lerpW(par, i, 0.6 + t * 1.6); else if (t < 0.15) w = [[i, 0.8], [par, 0.2]]; else if (Math.abs(t - 1) < 0.3) w = lerpW(i, i + 1, 0.5 + (t - 1) * 1.8); else w = [[t < 1 ? i : i + 1, 1]];
    const bulge = arm ? 0 : t > 1 ? -0.014 * Math.sin((t - 1) * 3.1) : 0.012 * Math.sin(t * 3.1);
    rings.push({ p: add(p, [0, 0, bulge]), rx: rr, rz: rr * (arm ? 1 : 1.06), b: w, c: cols ? cols(t) : undefined });
  }
  b.loft(rings, { n });
  if (arm && from === 0) b.bone([[i, 0.75], [par, 0.25]]).ball(add(A, [0, -0.01, 0]), 0.066 * L, { nu: 10, nv: 7 }); // deltoid
}
function hand(b, r, side, { k = 1, open = false } = {}) {
  const h = side > 0 ? B.hdL : B.hdR, w = r.rest[h]; const s = 0.9 * k * Math.sqrt(r.o.limb); b.bone(h);
  if (open) {
    b.loft([{ p: add(w, [0, 0, 0]), rx: 0.02 * s, rz: 0.03 * s }, { p: add(w, [0, -0.045 * s, 0]), rx: 0.022 * s, rz: 0.045 * s }, { p: add(w, [0, -0.09 * s, 0]), rx: 0.018 * s, rz: 0.044 * s }], { n: 8 });
    for (let i = 0; i < 4; i++) b.spike(add(w, [0, -0.085 * s, (i - 1.5) * 0.023 * s]), [-side * 0.12, -1, (i - 1.5) * 0.12], (i === 0 || i === 3 ? 0.065 : 0.08) * s, 0.0135 * s, { n: 5, seg: 3, pw: 0.35, tip: 0.45 });
  } else {
    b.ball(add(w, [0, -0.055 * s, 0.004]), [0.042 * s, 0.05 * s, 0.05 * s], { nu: 10, nv: 7, deform: u => { const m = 1 / Math.max(Math.abs(u[0]), Math.abs(u[1]), Math.abs(u[2])); return mul(u, mix(1, m, 0.35)); } });
    for (let i = 0; i < 4; i++) b.ball(add(w, [side * -0.012 * s, -0.098 * s, (i - 1.5) * 0.022 * s]), [0.028 * s, 0.016 * s, 0.0135 * s], { nu: 6, nv: 4 }); // knuckles
  }
  b.spike(add(w, [-side * 0.01 * s, -0.03 * s, 0.042 * s]), [-side * 0.5, -1, 0.35], 0.055 * s, 0.015 * s, { n: 5, seg: 2, pw: 0.3, tip: 0.5 });
}
function shoe(b, r, side, { k = 1, col, sole, h = 0.06, heel = 0, toe = 1 } = {}) {
  const f = side > 0 ? B.ftL : B.ftR, a = r.rest[f]; const s = k * Math.sqrt(r.o.limb); b.bone(f);
  const y = a[1] - 0.085; // floor
  if (col) b.paint(col, { s: 0.25 });
  const ring = (z, rx, ry, yy) => ({ p: [a[0], y + yy, z], rx: rx * s, rz: ry * s, q: 0.35 });
  b.loft([ring(-0.062 * s, 0.026, 0.03, 0.045 + heel), ring(-0.03 * s, 0.04, 0.05, 0.055 + heel), ring(0.03 * s, 0.043, 0.05, 0.054 + heel * 0.6), ring(0.09 * s, 0.047, 0.036, 0.042), ring(0.15 * s * toe, 0.043, 0.026, 0.032), ring(0.178 * s * toe, 0.024, 0.015, 0.026)], { n: 10, ref: [1, 0, 0] });
  b.loft([{ p: [a[0], a[1] - 0.03, 0], rx: 0.044 * s, rz: 0.05 * s }, { p: [a[0], a[1] + h, 0], rx: 0.046 * s, rz: 0.049 * s, b: [[f, 0.4], [f - 1, 0.6]] }], { n: 10 });
  if (sole) { b.paint(sole, { s: 0.1 }); b.loft([ring(-0.066 * s, 0.03, 0.013, 0.013), ring(-0.02 * s, 0.045, 0.014, 0.014), ring(0.09 * s, 0.052, 0.014, 0.014), ring(0.16 * s * toe, 0.044, 0.013, 0.013), ring(0.186 * s * toe, 0.022, 0.011, 0.012)], { n: 8 }); }
}
// anime head: rounded cranium, tapered jaw, pointed chin. Face is textured from the atlas.
function headShape(jaw = 0.42) {
  return u => { let [x, y, z] = u;
    if (y < 0.1) { const t = clamp((0.1 - y) / 1.1); x *= 1 - jaw * Math.pow(t, 1.35); z *= 1 - 0.18 * t; if (z > 0) z += 0.1 * t * z; y *= 1 + 0.06 * t; }
    if (z > 0) z *= 0.93; else z *= 1.06;
    return [x, y, z]; };
}
const HR = [0.108, 0.138, 0.118];
function head(b, r, p, { jaw = 0.42, ears = true, face = true } = {}) {
  const k = r.o.head * 1.1, c = at(r, B.head, [0, 0.105 * k, 0.012]); const R = HR.map(v => v * k); r.hc = c; r.hr = R;
  b.paint(p.s, { s: 0.08 }).bone([[B.neck, 0.5], [B.chest, 0.5]]);
  b.loft([{ p: at(r, B.neck, [0, -0.05, -0.01]), rx: 0.052 * r.o.limb, rz: 0.05 * r.o.limb, b: [[B.chest, 0.7], [B.neck, 0.3]] }, { p: at(r, B.neck, [0, 0.03, -0.002]), rx: 0.043 * Math.sqrt(r.o.limb), rz: 0.043 * Math.sqrt(r.o.limb), b: [[B.neck, 1]] }, { p: at(r, B.head, [0, 0.05, 0]), rx: 0.044, rz: 0.044, b: [[B.head, 1]] }], { n: 10 });
  b.bone(B.head);
  const uv = q => { const x = (q[0] - c[0]) / R[0], y = (q[1] - c[1]) / R[1]; return [0.5 + x * 0.5, 0.5 + (y + 0.12) * 0.56]; };
  const front = t => t.every(u => u[2] > -0.02);
  const S = { nu: 28, nv: 18, deform: headShape(jaw) };
  if (face) { b.ball(c, R, { ...S, uv, keep: front }); b.ball(c, R, { ...S, keep: t => !front(t) }); } else b.ball(c, R, S);
  if (face) { b.spike(add(c, [0, -0.012 * k, R[2] * 0.93]), [0, -0.55, 1], 0.02 * k, 0.011 * k, { n: 5, seg: 2 }); }
  if (ears) for (const s of [1, -1]) b.ball(add(c, [s * R[0] * 0.98, -0.012, -0.012]), [0.013, 0.03, 0.02], { nu: 6, nv: 5 });
}
// hair cap: upper back of the skull, open at the face
function hairCap(b, r, { k = 1.07, front = 0.42, low = -0.35 } = {}) {
  const c = r.hc, R = mul(r.hr, k); b.bone(B.head);
  b.ball(add(c, [0, 0.006, -0.006]), R, { nu: 22, nv: 14, deform: headShape(0.3), keep: t => t.every(u => u[1] > front + 0.25 * Math.abs(u[0]) || (u[2] < 0.3 - Math.max(0, -u[1]) * 0.9 && u[1] > low)) });
}
// lock of hair: angles in the head frame. az: 0 front, + to the left; el: 0 equator, 90 top
function lock(b, r, az, el, l, w, dir, { bend = [0, -0.4, 0], flat = 0.55, seg = 5, n = 6, bone = B.head, c2 = null, out = 1.0 } = {}) {
  const a = az * Math.PI / 180, e = el * Math.PI / 180, u = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
  const p = add(r.hc, [u[0] * r.hr[0] * out, u[1] * r.hr[1] * out, u[2] * r.hr[2] * out]);
  const d = dir || u; let ref = norm([d[2] || 0.01, 0, -d[0]]); if (Math.abs(d[1]) > 0.95) ref = norm([Math.cos(a), 0, -Math.sin(a)]);
  b.bone(bone).spike(p, d, l, w, { bend, flatten: flat, seg, n, ref, c2, pw: 0.7 });
}
// hanging cloth panel or ribbon on a physics chain
function panel(b, r, { parent, p, dir = [0, -1, 0], n = 3, seg = 0.13, w0, w1, th = 0.008, face = [0, 0, 1], cols = null, stiff = 0.25, grav = 1, wind = 1, ragged = false, attach = null, drag = 0.9 }) {
  const ids = addChain(r, { parent, at: p, dir, n, seg, stiff, grav, wind, drag }); const d = norm(dir); const f = norm(face);
  const ref = norm([d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]]); const rings = [];
  const N = n * 2;
  for (let i = 0; i <= N; i++) { const t = i / N, q = t * n, k = Math.min(n - 1, Math.floor(q)), fr = q - k;
    const w = mix(w0, w1, t) * (ragged && i === N ? 0.35 : 1);
    const bw = i === 0 ? (attach || [[parent, 0.6], [ids[0], 0.4]]) : fr < 0.4 && k > 0 ? [[ids[k - 1], 0.5 - fr], [ids[k], 0.5 + fr]] : [[ids[k], 1]];
    rings.push({ p: add(p, mul(d, seg * q)), rx: w, rz: th, b: bw, c: cols ? cols(t) : undefined, q: 0.7 }); }
  b.loft(rings, { n: 8, ref, round: 0.1 });
  return ids;
}
// rope-like chain: braids, ponytails
function tail(b, r, { parent, p, dir = [0, -1, 0], n = 5, seg = 0.1, r0, r1, lumps = 0, cols = null, stiff = 0.12, grav = 1, wind = 0.6, flat = 1, tip = true, prof = null }) {
  const ids = addChain(r, { parent, at: p, dir, n, seg, stiff, grav, wind }); const d = norm(dir); const rings = []; const N = n * (lumps ? 4 : 2);
  for (let i = 0; i <= N; i++) { const t = i / N, q = t * n, k = Math.min(n - 1, Math.floor(q)), fr = q - k; let w = prof ? prof(t) : mix(r0, r1, t); if (lumps) w *= 1 + lumps * Math.sin(t * n * TAU); if (tip && i === N) w *= 0.15;
    const bw = i === 0 ? [[parent, 0.7], [ids[0], 0.3]] : fr < 0.4 && k > 0 ? [[ids[k - 1], 0.5 - fr], [ids[k], 0.5 + fr]] : [[ids[k], 1]];
    rings.push({ p: add(p, mul(d, seg * q)), rx: w, rz: w * flat, b: bw, c: cols ? cols(t) : undefined }); }
  b.loft(rings, { n: 8, ref: Math.abs(d[0]) > 0.8 ? [0, 0, 1] : [1, 0, 0] });
  return ids;
}
const belt = (b, r, y, k, th, col, m) => { const o = r.o, h = r.rest[0][1]; b.paint(col, m).bone([[0, 0.8], [1, 0.2]]); const w = mix(o.hipw * 1.42, o.waist, 0.5) * k; b.loft([{ p: [0, h + y - th, 0], rx: w * 1.03, rz: w * 0.86, q: 0.25 }, { p: [0, h + y + th, 0], rx: w, rz: w * 0.84, q: 0.25 }], { n: 16, round: 0.05 }); };
// scaled copies of simple parts following a hand
const wp = (r, b, s = 1) => r.rest[s > 0 ? B.wpR : B.wpL];

const MAKE = {
  juno(b, r, p) {
    head(b, r, p);
    // body: cream top, cropped windbreaker with a big collar, shorts
    b.paint(p.s); torso(b, r, { y0: 0.1, y1: 1 }); b.paint(p.b, { s: 0.05 }); torso(b, r, { k: 1.03, y0: 0.19, y1: 0.46, bust: 0.12 });
    b.paint(p.a, { s: 0.15 }); torso(b, r, { k: 1.16, y0: 0.19, y1: 0.46, bust: 0.12 });
    b.bone(B.chest).paint(p.b).loft([{ p: at(r, B.chest, [0, 0.035, r.o.chest * 1.09]), rx: 0.03, rz: 0.012 }, { p: at(r, B.chest, [0, 0.13, r.o.chest * 1.02]), rx: 0.05, rz: 0.012 }], { n: 6 });
    b.paint(p.a).torus(at(r, B.neck, [0, -0.035, -0.012]), 0.082, 0.024, { n: 18, a0: 0, a1: TAU, ry: 0.036 });
    for (const s of [1, -1]) {
      b.paint(p.s); limb(b, r, s, { from: 0.8, to: 2 }); b.paint(p.a, { s: 0.15 }); limb(b, r, s, { from: 0, to: 1.25, k: 1.28, cuff: 0.004, cols: t => t > 0.4 && t < 0.62 ? p.b : p.a });
      b.paint(p.c); b.bone(s > 0 ? B.faL : B.faR).loft([{ p: at(r, s > 0 ? B.hdL : B.hdR, [0, 0.055, 0]), rx: 0.04 }, { p: at(r, s > 0 ? B.hdL : B.hdR, [0, -0.01, 0]), rx: 0.036 }], { n: 8 }); hand(b, r, s);
      b.paint(p.s); limb(b, r, s, { arm: false, from: 0.4, to: 2 }); b.paint(p.c); limb(b, r, s, { arm: false, from: 0, to: 0.62, k: 1.18, flare: 0.12 });
      b.paint(p.t); b.bone([[s > 0 ? B.shL : B.shR, 0.6], [s > 0 ? B.thL : B.thR, 0.4]]).ball(at(r, s > 0 ? B.shL : B.shR, [0, 0, 0.034]), [0.05, 0.062, 0.036], { nu: 8, nv: 6 });
      b.paint(p.b); limb(b, r, s, { arm: false, from: 1.45, to: 2, k: 1.16 }); shoe(b, r, s, { k: 1.22, col: p.a, sole: p.b, h: 0.04 });
      b.paint(p.b).bone(s > 0 ? B.ftL : B.ftR).ball(at(r, s > 0 ? B.ftL : B.ftR, [0, -0.045, 0.14]), [0.045, 0.024, 0.045], { nu: 8, nv: 5 });
    }
    b.paint(p.c); torso(b, r, { k: 1.1, y0: -0.11, y1: 0.05 }); belt(b, r, 0.06, 1.16, 0.014, p.t, { k: 0 });
    // satchel and strap
    b.paint(p.t, { s: 0.2 }).bone([[2, 1]]).torus(at(r, B.chest, [0, 0.02, 0]), 0.165, 0.013, { axis: [0.75, 0.62, 0], n: 22, ry: 0.024 });
    b.paint(shade(p.c, 1.35)).bone(0).box(at(r, 0, [-0.17, -0.02, -0.03]), [0.07, 0.13, 0.17], { top: 1.05 }); b.paint(p.t, { s: 0.3 }).box(at(r, 0, [-0.21, 0.015, -0.03]), [0.012, 0.06, 0.18]);
    // hair: swept-back bob
    b.paint(p.h, { k: 0.5, s: 0.3 }); hairCap(b, r); const tipc = mixc(p.h, '#ffffff', 0.35);
    for (const [az, el, l, w] of [[-38, 40, 0.12, 0.036], [-14, 46, 0.13, 0.04], [12, 46, 0.115, 0.038], [40, 36, 0.13, 0.036]]) lock(b, r, az, el, l, w, norm([Math.sin(az / 40) * 0.7 - 0.35, -0.75, 0.75]), { bend: [-0.25, -0.35, -0.3] });
    for (const s of [1, -1]) { lock(b, r, s * 82, 14, 0.17, 0.045, [s * 0.35, -1, 0.05], { bend: [0, 0.1, -0.5] }); lock(b, r, s * 105, 2, 0.19, 0.05, [s * 0.45, -0.8, -0.45], { bend: [0, 0.35, -0.3] }); }
    for (const [az, el, l] of [[180, 20, 0.17], [150, 5, 0.19], [210, 5, 0.19], [165, -12, 0.16], [195, -12, 0.16], [180, 48, 0.17], [140, 38, 0.17], [220, 38, 0.17]]) lock(b, r, az, el, l, 0.056, null, { bend: [0, 0.25, -0.25], c2: tipc });
    // goggles on the forehead
    b.paint(shade(p.c, 0.8)).bone(B.head).torus(add(r.hc, [0, 0.058, 0.0]), 0.124, 0.011, { axis: [0, 1, -0.22], n: 24, ry: 0.017 });
    for (const s of [1, -1]) { b.paint(p.m, { k: 1, s: 0.8 }).torus(add(r.hc, [s * 0.043, 0.088, 0.107]), 0.031, 0.009, { axis: [s * 0.2, 0.3, 1], n: 14 }); b.paint(p.t, { s: 1, e: 0.25 }).ball(add(r.hc, [s * 0.043, 0.087, 0.105]), [0.028, 0.027, 0.014], { nu: 8, nv: 6 }); }
    // kite-tail scarf: two ribbons with bows
    const sc = p.t; b.paint(sc, { s: 0.1 }); b.bone([[B.neck, 0.6], [B.chest, 0.4]]).torus(at(r, B.neck, [0, 0.0, -0.005]), 0.07, 0.026, { n: 16 });
    for (const s of [1, -1]) panel(b, r, { parent: B.chest, p: at(r, B.neck, [s * 0.04, -0.01, -0.075]), dir: [s * 0.18, -0.45, -1], n: 6, seg: 0.135, w0: 0.03, w1: 0.05, face: [0, 1, -0.4], stiff: 0.03, grav: 0.35, wind: 2.2, cols: t => (Math.floor(t * 6 + 0.25) % 2 ? p.a : sc) });
    // folded kite on the back
    b.bone(B.chest); const kc = at(r, B.chest, [0, 0.1, -r.o.chest * 1.15]);
    b.paint(p.a, { s: 0.2 }).plate([[0, 0.24], [0.13, 0.05], [0, -0.26], [-0.13, 0.05]], kc, norm([1, 0.25, 0]), norm([-0.25, 1, -0.12]), 0.018);
    b.paint(p.b).plate([[0, 0.17], [0.075, 0.04], [0, -0.17], [-0.075, 0.04]], add(kc, [0, 0, -0.013]), norm([1, 0.25, 0]), norm([-0.25, 1, -0.12]), 0.012);
  },

  orrel(b, r, p) {
    head(b, r, p, { jaw: 0.36 });
    b.paint(p.b); torso(b, r, { y0: 0.1 }); b.paint(p.a, { s: 0.12 }); torso(b, r, { k: 1.14, y0: -0.1, y1: 0.46 }); belt(b, r, 0.09, 1.2, 0.03, p.t, { k: 1, s: 0.6 });
    b.paint(p.b).bone(B.chest).loft([{ p: at(r, B.chest, [0, -0.08, r.o.chest * 1.0]), rx: 0.02, rz: 0.016 }, { p: at(r, B.chest, [0, 0.17, r.o.chest * 0.9]), rx: 0.055, rz: 0.016 }], { n: 8 });
    // tall star collar
    b.paint(p.a).bone([[B.chest, 0.8], [B.neck, 0.2]]); for (const s of [1, -1]) b.plate([[0, 0], [0.12, 0.02], [0.15, 0.2], [0.02, 0.1]], at(r, B.chest, [s * 0.03, 0.17, -0.06]), [s, 0, 0.12], norm([0, 1, -0.15]), 0.014);
    for (const s of [1, -1]) {
      b.paint(p.a, { s: 0.12 }); limb(b, r, s, { k: 1.2 }); limb(b, r, s, { from: 1.1, to: 1.9, k: 1.5, flare: 0.75, cols: t => t > 1.82 ? p.t : p.a });
      b.paint(p.s); hand(b, r, s);
      b.paint(p.t, { k: 1, s: 0.7 }).bone([[s > 0 ? B.uaL : B.uaR, 0.7], [B.chest, 0.3]]).ball(at(r, s > 0 ? B.uaL : B.uaR, [s * 0.015, 0.02, 0]), [0.085, 0.05, 0.085], { nu: 12, nv: 7, keep: t => t.every(u => u[1] > -0.2) });
      b.paint(p.c); limb(b, r, s, { arm: false, k: 1.04 }); shoe(b, r, s, { k: 1.08, col: p.c, sole: p.t, h: 0.12 });
    }
    b.paint(p.a); const o = r.o, h = r.rest[0][1];
    for (const [a, w] of [[0.55, 0.085], [-0.55, 0.085], [1.45, 0.1], [-1.45, 0.1], [2.5, 0.1], [-2.5, 0.1]]) panel(b, r, { parent: 0, p: [Math.sin(a) * 0.135, h - 0.01, Math.cos(a) * 0.115], dir: [Math.sin(a) * 0.22, -1, Math.cos(a) * 0.2], face: [Math.sin(a), 0, Math.cos(a)], n: 3, seg: 0.21, w0: w * 0.75, w1: w * 1.35, stiff: 0.22, wind: 0.6, cols: t => t > 0.93 ? p.t : t > 0.8 ? p.c : p.a });
    // hair swept back, tied; beard
    b.paint(p.h, { k: 0.5, s: 0.35 }); hairCap(b, r, { front: 0.55 });
    for (const [az, el, l] of [[-30, 62, 0.17], [0, 66, 0.18], [30, 62, 0.17], [-62, 42, 0.17], [62, 42, 0.17]]) lock(b, r, az, el, l, 0.05, norm([Math.sin(az / 57), 0.65, -0.6]), { bend: [0, -0.35, -0.7], out: 0.98 });
    tail(b, r, { parent: B.head, p: add(r.hc, [0, 0.03, -r.hr[2] * 1.02]), dir: [0, -0.6, -0.8], n: 4, seg: 0.12, r0: 0.045, r1: 0.03, prof: t => 0.03 + 0.035 * Math.sin(t * 2.6) });
    for (const [x, l, w] of [[0, 0.17, 0.045], [0.035, 0.13, 0.034], [-0.035, 0.13, 0.034], [0.062, 0.09, 0.026], [-0.062, 0.09, 0.026]]) b.bone(B.head).spike(add(r.hc, [x, -0.1 + Math.abs(x) * 0.6, 0.078 - Math.abs(x) * 0.6]), [x * 2, -1, 0.25], l, w, { flatten: 0.7, bend: [0, 0, 0.15] });
    for (const s of [1, -1]) b.spike(add(r.hc, [s * 0.012, -0.043, 0.114]), [s, -0.25, 0.1], 0.07, 0.013, { bend: [0, 0.35, -0.3] });
    // monocle, diadem
    b.paint(p.t, { k: 1, s: 0.9 }).torus(add(r.hc, [0.045, 0.012, 0.106]), 0.032, 0.005, { axis: [0.35, 0, 1], n: 18 }); b.torus(add(r.hc, [0, 0.062, 0]), 0.121, 0.006, { axis: [0, 1, -0.2], n: 24 }); b.paint(p.glow, { e: 0.8 }).gem(add(r.hc, [0, 0.092, 0.117]), 0.014, 0.024);
    // orrery behind the shoulders
    const oc = at(r, B.chest, [0, 0.13, -0.24]); const s1 = addSpin(r, { parent: B.chest, at: oc, axis: 'z', speed: 0.5, tilt: [0.25, 0.1, 0] }), s2 = addSpin(r, { parent: B.chest, at: oc, axis: 'z', speed: -0.85, tilt: [-0.2, -0.35, 0] });
    b.paint(p.m, { k: 1, s: 0.9 }).bone(s1).torus(oc, 0.33, 0.009, { axis: [0, 0, 1], n: 40 }); b.bone(s2).torus(oc, 0.235, 0.008, { axis: [0, 0, 1], n: 32 });
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; b.bone(s1).box(add(oc, [Math.cos(a) * 0.33, Math.sin(a) * 0.33, 0]), [0.016, 0.016, 0.02]); }
    b.bone(s1).paint(p.aura, { e: 0.55 }).ball(add(oc, [0.33, 0, 0]), 0.042, { nu: 10, nv: 8 }); b.paint(p.t, { e: 0.35, s: 0.5 }).ball(add(oc, [-0.23, -0.236, 0]), 0.03, { nu: 8, nv: 6 });
    b.bone(s2).paint(p.glow, { e: 0.9 }).ball(add(oc, [0, 0.235, 0]), 0.03, { nu: 8, nv: 6 }); b.paint(p.m, { k: 1, s: 0.9 }).bone(B.chest).loft([{ p: oc, rx: 0.02 }, { p: add(oc, [0, 0, 0.12]), rx: 0.014 }], { n: 6 });
    // staff: held at the middle, points along -Y of the weapon bone
    const w = wp(r); b.bone(B.wpR).paint(p.c, { s: 0.4 }).loft([{ p: add(w, [0, 0.62, 0]), rx: 0.012 }, { p: add(w, [0, -0.92, 0]), rx: 0.013 }], { n: 8 });
    b.paint(p.m, { k: 1, s: 0.9 }).torus(add(w, [0, -1.03, 0]), 0.105, 0.011, { axis: [1, 0, 0], n: 26 }); b.torus(add(w, [0, -1.03, 0]), 0.07, 0.007, { axis: [0.4, 0, 1], n: 20 }); b.paint(p.glow, { e: 1 }).gem(add(w, [0, -1.045, 0]), 0.034, 0.06);
    b.paint(p.m, { k: 1, s: 0.9 }); for (const y of [0.05, -0.05, -0.9]) b.loft([{ p: add(w, [0, y + 0.015, 0]), rx: 0.019 }, { p: add(w, [0, y - 0.015, 0]), rx: 0.019 }], { n: 8 }); b.spike(add(w, [0, 0.61, 0]), [0, 1, 0], 0.09, 0.02);
    r.trail = [[0, -0.6, 0], [0, -1.12, 0]];
  },

  bram(b, r, p) {
    head(b, r, p, { jaw: 0.24 });
    b.paint(p.s); torso(b, r, { bust: 0.05 }); b.paint(p.b); torso(b, r, { k: 1.03, y0: 0.02, y1: 0.4, bust: 0.05 });
    b.paint(p.a, { s: 0.25 }); torso(b, r, { k: 1.07, y0: -0.11, y1: 0.31 }); belt(b, r, 0.06, 1.14, 0.028, p.c, { s: 0.4 }); b.paint(p.t, { k: 1, s: 0.8 }).bone(0).box(at(r, 0, [0, 0.06, 0.18]), [0.09, 0.07, 0.02]);
    for (const s of [1, -1]) {
      b.paint(p.a, { s: 0.25 }).bone(B.chest).loft([{ p: at(r, B.chest, [s * 0.09, 0.02, 0.175]), rx: 0.024, rz: 0.01 }, { p: at(r, B.chest, [s * 0.11, 0.15, 0.15]), rx: 0.024, rz: 0.01 }, { p: at(r, B.chest, [s * 0.115, 0.215, 0.02]), rx: 0.024, rz: 0.01 }, { p: at(r, B.chest, [s * 0.09, 0.13, -0.14]), rx: 0.024, rz: 0.01 }, { p: at(r, B.chest, [s * 0.05, 0, -0.17]), rx: 0.024, rz: 0.01 }], { n: 6 });
      b.paint(p.s); limb(b, r, s, { to: 1.4 });
      // furnace gauntlets
      const f = s > 0 ? B.faL : B.faR, h = f + 1, W = r.rest[h]; b.bone(f).paint(p.m, { k: 1, s: 0.55 });
      b.loft([{ p: add(W, [0, 0.19, 0]), rx: 0.072 }, { p: add(W, [0, 0.17, 0]), rx: 0.1 }, { p: add(W, [0, 0.02, 0]), rx: 0.118 }, { p: add(W, [0, -0.02, 0]), rx: 0.1 }], { n: 12, flat: true });
      b.paint(p.t, { k: 1, s: 0.8 }).torus(add(W, [0, 0.168, 0]), 0.098, 0.014, { n: 16 }).torus(add(W, [0, 0.02, 0]), 0.117, 0.013, { n: 16 });
      b.paint(p.glow, { e: 1, o: 0 }); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.3; b.box(add(W, [Math.sin(a) * 0.106, 0.095, Math.cos(a) * 0.106]), [0.034, 0.085, 0.034]); }
      b.paint(p.m, { k: 1, s: 0.5 }); for (const z of [-0.05, 0.02]) { b.loft([{ p: add(W, [s * 0.1, 0.09, z]), rx: 0.022 }, { p: add(W, [s * 0.155, 0.19, z - 0.02]), rx: 0.022 }, { p: add(W, [s * 0.165, 0.27, z - 0.03]), rx: 0.029 }], { n: 8 }); }
      b.bone(h).paint(p.m, { k: 1, s: 0.6 }).ball(add(W, [0, -0.085, 0]), [0.1, 0.092, 0.108], { nu: 10, nv: 7, flat: true, deform: u => { const m = 1 / Math.max(...u.map(Math.abs)); return mul(u, mix(1, m, 0.45)); } });
      b.paint(p.t, { k: 1, s: 0.8 }); for (let i = 0; i < 4; i++) b.box(add(W, [0, -0.17, (i - 1.5) * 0.048]), [0.11, 0.045, 0.04], { top: 1.1 });
      b.paint(p.glow, { e: 0.9, o: 0 }).box(add(W, [0, -0.145, 0]), [0.13, 0.012, 0.19]);
      b.paint(p.c); limb(b, r, s, { arm: false, k: 1.08 }); shoe(b, r, s, { k: 1.18, col: shade(p.a, 0.75), sole: '#17131a', h: 0.13 }); b.paint(p.m, { k: 1, s: 0.6 }).bone(s > 0 ? B.ftL : B.ftR).ball(at(r, s > 0 ? B.ftL : B.ftR, [0, -0.045, 0.17]), [0.058, 0.036, 0.05], { nu: 8, nv: 5 });
    }
    b.paint(p.a, { s: 0.25 }); panel(b, r, { parent: 0, p: at(r, 0, [0, 0.02, 0.165]), dir: [0, -1, 0.1], n: 3, seg: 0.16, w0: 0.16, w1: 0.2, th: 0.012, stiff: 0.3, wind: 0.3, cols: t => t > 0.85 ? shade(p.a, 0.7) : p.a });
    // flat cap, goggles, mutton chops and beard
    b.paint(p.h, { k: 0.5, s: 0.2 }); hairCap(b, r, { front: 0.62, k: 1.05 });
    for (const s of [1, -1]) for (const [az, el, l, w] of [[70, -12, 0.13, 0.045], [55, -34, 0.13, 0.045], [35, -52, 0.13, 0.042], [84, 6, 0.1, 0.04]]) lock(b, r, s * az, el, l, w, norm([s * Math.sin(az / 57) * 0.9, -0.75, Math.cos(az / 57) * 0.9]), { bend: [0, 0.35, 0.1] });
    for (const [x, l] of [[0, 0.17], [0.045, 0.14], [-0.045, 0.14]]) b.bone(B.head).spike(add(r.hc, [x, -0.105, 0.08]), [x * 3, -1, 0.5], l, 0.05, { flatten: 0.8, bend: [0, 0.2, 0.2] });
    for (const s of [1, -1]) b.spike(add(r.hc, [s * 0.008, -0.04, 0.118]), [s, -0.35, 0.1], 0.1, 0.022, { bend: [0, 0.4, -0.2] });
    b.paint(p.c, { s: 0.1 }).bone(B.head).ball(add(r.hc, [0, 0.105, -0.012]), [0.14, 0.055, 0.15], { nu: 16, nv: 8 }); b.ball(add(r.hc, [0, 0.082, 0.12]), [0.1, 0.014, 0.065], { nu: 12, nv: 5 });
    for (const s of [1, -1]) { b.paint(p.t, { k: 1, s: 0.8 }).torus(add(r.hc, [s * 0.045, 0.125, 0.118]), 0.032, 0.01, { axis: [s * 0.15, 0.55, 1], n: 12 }); b.paint(p.glow, { e: 0.5, s: 1 }).ball(add(r.hc, [s * 0.045, 0.124, 0.115]), [0.028, 0.026, 0.014], { nu: 8, nv: 5 }); }
    // boiler stack on the back
    b.bone(B.chest).paint(p.m, { k: 1, s: 0.5 }).loft([{ p: at(r, B.chest, [0, -0.1, -0.23]), rx: 0.1 }, { p: at(r, B.chest, [0, 0.14, -0.23]), rx: 0.1 }], { n: 12 }); b.paint(p.t, { k: 1, s: 0.8 }).torus(at(r, B.chest, [0, -0.06, -0.23]), 0.1, 0.012, { n: 14 }).torus(at(r, B.chest, [0, 0.1, -0.23]), 0.1, 0.012, { n: 14 });
    for (const s of [1, -1]) b.paint(p.m, { k: 1, s: 0.5 }).loft([{ p: at(r, B.chest, [s * 0.055, 0.15, -0.24]), rx: 0.026 }, { p: at(r, B.chest, [s * 0.07, 0.36, -0.29]), rx: 0.026 }, { p: at(r, B.chest, [s * 0.072, 0.4, -0.3]), rx: 0.036 }], { n: 8 });
  },

  vesper(b, r, p) {
    head(b, r, p, { jaw: 0.46 });
    b.paint(p.c); torso(b, r, { bust: 0.1 }); b.paint(p.a, { s: 0.45 }); torso(b, r, { k: 1.14, y0: 0.02, y1: 0.46, bust: 0.12 });
    b.paint(p.b).bone(B.chest).loft([{ p: at(r, B.chest, [0, -0.1, 0.118]), rx: 0.008, rz: 0.014 }, { p: at(r, B.chest, [0, 0.16, 0.115]), rx: 0.038, rz: 0.016 }], { n: 6 });
    belt(b, r, 0.09, 1.2, 0.016, p.b, { s: 0.4 }); b.paint(p.t, { e: 0.5 }).bone(0).box(at(r, 0, [0, 0.09, 0.118]), [0.045, 0.034, 0.012]);
    for (const s of [1, -1]) {
      b.paint(p.a, { s: 0.45 }); limb(b, r, s, { k: 1.26, cols: t => t > 1.55 && t < 1.7 ? p.t : p.a }); b.paint(p.b); hand(b, r, s);
      b.paint(p.b, { s: 0.2 }); limb(b, r, s, { arm: false, k: 1 }); b.paint(p.c, { s: 0.5 }); limb(b, r, s, { arm: false, from: 1.08, to: 2, k: 1.2 }); b.paint(p.t, { e: 0.35 }); limb(b, r, s, { arm: false, from: 1.0, to: 1.25, k: 1.25 }); shoe(b, r, s, { k: 1.0, col: p.c, sole: p.b, h: 0.1, heel: 0.02 });
      // caped shoulders of the raincoat
      b.paint(p.a, { s: 0.45 }).bone([[B.chest, 0.6], [s > 0 ? B.uaL : B.uaR, 0.4]]).ball(at(r, s > 0 ? B.uaL : B.uaR, [-s * 0.04, -0.03, 0]), [0.125, 0.105, 0.115], { nu: 12, nv: 8 });
    }
    const h = r.rest[0][1];
    for (const [a, w, l] of [[0.75, 0.06, 0.13], [-0.75, 0.06, 0.13], [1.7, 0.085, 0.17], [-1.7, 0.085, 0.17], [2.75, 0.085, 0.19], [-2.75, 0.085, 0.19]]) { b.paint(p.a, { s: 0.45 }); panel(b, r, { parent: 0, p: [Math.sin(a) * 0.125, h + 0.05, Math.cos(a) * 0.105], dir: [Math.sin(a) * 0.3, -1, Math.cos(a) * 0.3], face: [Math.sin(a), 0, Math.cos(a)], n: 3, seg: l, w0: w * 0.8, w1: w * 1.35, stiff: 0.2, wind: 1, cols: t => t > 0.82 && t < 0.95 ? p.t : p.a }); }
    // hood and collar
    b.paint(p.a, { s: 0.45 }).bone(B.chest).ball(at(r, B.chest, [0, 0.2, -0.085]), [0.105, 0.07, 0.07], { nu: 12, nv: 8 }); b.torus(at(r, B.neck, [0, -0.03, -0.01]), 0.075, 0.024, { n: 18, ry: 0.034 });
    // hair: straight fringe, long braid
    b.paint(p.h, { k: 0.5, s: 0.4 }); hairCap(b, r); for (const [az, l] of [[-48, 0.15], [-28, 0.115], [-9, 0.105], [10, 0.105], [29, 0.115], [48, 0.15]]) lock(b, r, az, 42, l, 0.034, norm([Math.sin(az / 57) * 0.55, -0.9, 0.62]), { bend: [0, -0.1, -0.32], flat: 0.5 });
    for (const s of [1, -1]) lock(b, r, s * 78, 20, 0.24, 0.036, [s * 0.18, -1, 0.12], { bend: [0, 0, -0.1] });
    tail(b, r, { parent: B.head, p: add(r.hc, [0, -0.02, -r.hr[2]]), dir: [0, -0.75, -0.6], n: 7, seg: 0.105, r0: 0.042, r1: 0.024, lumps: 0.24, stiff: 0.05, wind: 0.8, cols: t => t > 0.86 && t < 0.92 ? p.t : p.h });
    // conductor cap
    b.paint(p.b, { s: 0.25 }).bone(B.head).loft([{ p: add(r.hc, [0, 0.075, -0.006]), rx: 0.119, rz: 0.13 }, { p: add(r.hc, [0, 0.118, -0.008]), rx: 0.119, rz: 0.13 }, { p: add(r.hc, [0, 0.15, -0.002]), rx: 0.15, rz: 0.158 }, { p: add(r.hc, [0, 0.172, -0.01]), rx: 0.135, rz: 0.142 }], { n: 20, round: 0.1 });
    b.paint(p.t, { e: 0.35 }).torus(add(r.hc, [0, 0.092, -0.006]), 0.121, 0.009, { n: 24 }); b.paint(p.c, { s: 0.8 }).ball(add(r.hc, [0, 0.076, 0.105]), [0.088, 0.01, 0.062], { nu: 12, nv: 5 }); b.paint(p.m, { k: 1, s: 1 }).gem(add(r.hc, [0, 0.118, 0.134]), 0.021, 0.026);
    // umbrella rapier: blade along -Y, canopy on its own bone so it can open
    const w = wp(r); b.bone(B.wpR).paint(p.m, { k: 1, s: 1 }).loft([{ p: add(w, [0, -0.02, 0]), rx: 0.011 }, { p: add(w, [0, -0.98, 0]), rx: 0.006 }], { n: 6 }); b.spike(add(w, [0, -0.97, 0]), [0, -1, 0], 0.09, 0.008);
    b.paint(p.b, { s: 0.4 }).loft([{ p: add(w, [0, 0.12, 0]), rx: 0.015 }, { p: add(w, [0, -0.05, 0]), rx: 0.016 }], { n: 8 }); b.torus(add(w, [0, 0.14, 0.035]), 0.035, 0.012, { axis: [1, 0, 0], n: 14, a0: -0.4, a1: 2.9 });
    b.paint(p.t, { k: 1, s: 0.8 }).torus(add(w, [0, -0.06, 0]), 0.045, 0.008, { n: 16 });
    r.canopy = r.n++; r.parent[r.canopy] = B.wpR; r.rest[r.canopy] = add(w, [0, -0.62, 0]); b.bone(r.canopy);
    const R0 = 0.52, V = [], Tt = []; const rim = 8;
    b.paint(p.a, { s: 0.5 }); for (let i = 0; i <= 5; i++) for (let j = 0; j <= rim * 2; j++) { const t = i / 5, a = j / (rim * 2) * TAU, sc = 1 - (j % 2 ? 0.05 * t : 0); const y = -0.02 + 0.3 * (1 - Math.cos(t * 1.35)) / (1 - Math.cos(1.35)); V.push({ p: add(w, [Math.cos(a) * R0 * Math.sin(t * 1.4) * sc, -0.62 + y - (j % 2 ? 0.025 * t : 0), Math.sin(a) * R0 * Math.sin(t * 1.4) * sc]), c: Math.floor(j / 2) % 2 && t > 0.1 ? p.b : p.a }); }
    const row = rim * 2 + 1; for (let i = 0; i < 5; i++) for (let j = 0; j < rim * 2; j++) { const a = i * row + j; Tt.push([a, a + row, a + 1], [a + 1, a + row, a + row + 1]); }
    b.prim(V.map(v => ({ ...v })), Tt.map(t => t.slice()), { flat: true }); // outside
    b.prim(V.map(v => ({ p: add(v.p, [0, 0.008, 0]), c: p.c })), Tt.map(t => t.slice()), { flat: true }); { const n = Tt.length * 3; const I = b.idx; for (let i = I.length - n; i < I.length; i += 3) { const x = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = x; } }
    r.trail = [[0, -0.35, 0], [0, -1.05, 0]];
  },

  moss(b, r, p) {
    // carved mask instead of a face
    head(b, r, { ...p, s: shade(p.s, 0.5) }, { face: false, ears: false }); const k = r.o.head;
    b.paint(p.t, { s: 0.15 }).bone(B.head).ball(add(r.hc, [0, -0.01, 0.022]), [0.125 * k, 0.175 * k, 0.125 * k], { nu: 18, nv: 14, deform: u => { let [x, y, z] = u; const t = clamp(-y); x *= 1 - 0.42 * t * t; z += 0.16 * Math.max(0, 1 - Math.abs(x) * 2.4) * (y < 0.4 ? 1 : 0.4) * (z > 0 ? 1 : 0); return [x, y, z]; }, keep: t => t.every(u => u[2] > 0.02), col: u => (Math.abs(u[0]) < 0.1 && u[1] > -0.1) || (Math.abs(u[1] + 0.55) < 0.09 && u[2] > 0.3) ? p.b : p.t });
    for (const s of [1, -1]) { b.paint('#0c0f08', { o: 0 }).ball(add(r.hc, [s * 0.05, 0.022, 0.125]), [0.037, 0.022, 0.02], { nu: 10, nv: 6 }); b.paint(p.eye, { e: 1, o: 0 }).ball(add(r.hc, [s * 0.05, 0.02, 0.139]), [0.019, 0.013, 0.012], { nu: 8, nv: 5 });
      b.paint(p.b); b.spike(add(r.hc, [s * 0.05, 0.062, 0.13]), [s, 0.35, -0.3], 0.1, 0.02, { bend: [0, 0.4, 0] }); }
    // antlers
    for (const s of [1, -1]) { b.paint(p.b, { s: 0.15 }).bone(B.head); const A = [[0.05, 0.12, 0], [0.13, 0.22, -0.02], [0.22, 0.31, -0.03], [0.26, 0.43, 0], [0.24, 0.55, 0.03]].map(q => add(r.hc, [q[0] * s, q[1], q[2]])); b.loft(A.map((q, i) => ({ p: q, rx: [0.028, 0.024, 0.02, 0.015, 0.004][i] })), { n: 7 });
      b.spike(A[1], [s * 0.3, 0.8, 0.6], 0.14, 0.016, { bend: [0, 0.4, 0] }).spike(A[2], [s, 0.25, 0.25], 0.17, 0.016, { bend: [0, 0.6, 0] }).spike(A[3], [s * 0.9, 0.5, -0.2], 0.12, 0.012, { bend: [0, 0.4, 0] }).spike(A[2], [-s * 0.3, 1, 0], 0.13, 0.013);
      b.paint(p.h); for (const q of [A[2], A[3], add(A[2], [s * 0.15, 0.1, 0.03])]) for (let i = 0; i < 3; i++) b.spike(q, [s * (i - 1), 0.4 - i * 0.3, i - 1], 0.075, 0.024, { flatten: 0.25, seg: 3 }); }
    // shaggy mane of leaves
    const rr = rand(7); b.paint(p.h, { s: 0.1 }); for (let i = 0; i < 26; i++) { const az = 70 + rr() * 220, el = -40 + rr() * 110; lock(b, r, az, el, 0.13 + rr() * 0.1, 0.045, null, { bend: [0, -0.6, 0], flat: 0.3, seg: 3, c2: i % 3 ? null : p.a }); }
    b.paint(p.s, { s: 0.05 }); torso(b, r, {}); b.paint(p.c); torso(b, r, { k: 1.07, y0: -0.11, y1: 0.13 });
    b.paint(p.b); for (let i = 0; i < 4; i++) b.bone([[2, 0.7], [1, 0.3]]).torus(at(r, B.chest, [0, -0.03 + i * 0.045, 0]), 0.158 + i * 0.006, 0.01, { axis: [0.2 * (i % 2 ? 1 : -1), 1, 0.12], n: 18 });
    for (const s of [1, -1]) {
      b.paint(p.s); limb(b, r, s, { k: 0.95 }); b.paint(p.b, { s: 0.1 }); limb(b, r, s, { from: 1.05, to: 2, k: 1.45, flare: 0.15 });
      const h = s > 0 ? B.hdL : B.hdR, W = r.rest[h]; b.bone(h).ball(add(W, [0, -0.04, 0]), [0.048, 0.055, 0.055], { nu: 8, nv: 6, flat: true });
      b.paint(p.t, { s: 0.3 }); for (let i = 0; i < 4; i++) b.spike(add(W, [0, -0.07, (i - 1.5) * 0.03]), [-s * 0.15, -1, (i - 1.5) * 0.25], 0.19, 0.018, { bend: [-s * 0.35, 0.1, 0], n: 5 }); b.spike(add(W, [-s * 0.03, -0.03, 0.045]), [-s * 0.5, -0.7, 0.6], 0.12, 0.018, { n: 5 });
      b.paint(p.h); for (let i = 0; i < 5; i++) b.bone(s > 0 ? B.faL : B.faR).spike(at(r, s > 0 ? B.faL : B.faR, [s * 0.05, -0.02 - i * 0.04, -0.02]), [s, 0.5, -0.5], 0.09, 0.022, { flatten: 0.3, seg: 3 });
      b.paint(p.c); limb(b, r, s, { arm: false, k: 1.15 }); b.paint(p.b); limb(b, r, s, { arm: false, from: 1.2, to: 2, k: 1.35, flare: 0.2 }); shoe(b, r, s, { k: 1.15, col: p.b, h: 0.04, toe: 0.9 }); b.paint(p.t); for (const x of [-0.03, 0, 0.03]) b.bone(s > 0 ? B.ftL : B.ftR).spike(at(r, s > 0 ? B.ftL : B.ftR, [x, -0.06, 0.15]), [x * 6, -0.15, 1], 0.075, 0.017, { n: 5, seg: 2 });
      // shoulder mushrooms
      const S = at(r, s > 0 ? B.uaL : B.uaR, [s * 0.02, 0.055, 0]); b.bone([[B.chest, 0.4], [s > 0 ? B.uaL : B.uaR, 0.6]]); b.paint(p.a).ball(add(S, [0, -0.02, 0]), [0.11, 0.07, 0.11], { nu: 10, nv: 7, flat: true });
      for (const [x, y, z, q] of [[0.02, 0.07, 0.03, 1], [0.06, 0.04, -0.03, 0.75], [-0.02, 0.05, -0.05, 0.6]]) { const c = add(S, [s * x, y, z]); b.paint(p.t).loft([{ p: add(c, [0, -0.05, 0]), rx: 0.012 * q }, { p: c, rx: 0.01 * q }], { n: 6 }); b.paint(p.glow, { e: 0.75 }).ball(c, [0.045 * q, 0.03 * q, 0.045 * q], { nu: 10, nv: 6, keep: t => t.every(u => u[1] > -0.35) }); }
    }
    // leaf cloak
    const h = r.rest[B.chest][1] + 0.16; for (const [a, w, z] of [[1.75, 0.1, 0], [-1.75, 0.1, 0], [2.35, 0.12, 0], [-2.35, 0.12, 0], [3.14, 0.13, 0]]) { b.paint(p.a, { s: 0.08 }); panel(b, r, { parent: B.chest, p: [Math.sin(a) * 0.19, h, Math.cos(a) * 0.13 - 0.02], dir: [Math.sin(a) * 0.25, -1, Math.cos(a) * 0.35], face: [Math.sin(a), 0, Math.cos(a)], n: 4, seg: 0.2, w0: w * 0.8, w1: w * 1.35, th: 0.016, stiff: 0.15, wind: 0.8, ragged: true, cols: t => (Math.floor(t * 8 + 0.1) % 2 ? p.c : p.a) }); }
  },

  halla(b, r, p) {
    head(b, r, p, { jaw: 0.34 });
    // roll-neck jumper, waders, rubber boots and gloves
    b.paint(p.a, { s: 0.03 }); torso(b, r, { k: 1.07, bust: 0.16, y0: 0.02 }); b.bone([[B.neck, 0.6], [B.chest, 0.4]]).torus(at(r, B.neck, [0, 0.005, -0.006]), 0.072, 0.03, { n: 18, ry: 0.036 });
    b.paint(p.b, { s: 0.3 }); torso(b, r, { k: 1.15, y0: -0.11, y1: 0.21, bust: 0.06 }); b.bone(B.chest).loft([{ p: at(r, B.chest, [0, -0.05, 0.155]), rx: 0.125, rz: 0.02 }, { p: at(r, B.chest, [0, 0.075, 0.185]), rx: 0.09, rz: 0.018 }], { n: 10, ref: [1, 0, 0] });
    belt(b, r, 0.07, 1.22, 0.02, p.t, { s: 0.3 }); b.paint(p.m, { k: 1, s: 0.8 }).bone(0).torus(at(r, 0, [0, 0.07, 0.185]), 0.028, 0.008, { axis: [0, 0, 1], n: 14 });
    for (const s of [1, -1]) {
      b.paint(p.b, { s: 0.3 }).bone(B.chest).loft([{ p: at(r, B.chest, [s * 0.075, 0.06, 0.185]), rx: 0.02, rz: 0.008 }, { p: at(r, B.chest, [s * 0.1, 0.17, 0.12]), rx: 0.02, rz: 0.008 }, { p: at(r, B.chest, [s * 0.1, 0.2, 0]), rx: 0.02, rz: 0.008 }, { p: at(r, B.chest, [s * 0.06, 0.08, -0.15]), rx: 0.02, rz: 0.008 }], { n: 6 }); b.paint(p.m, { k: 1, s: 0.9 }).ball(at(r, B.chest, [s * 0.075, 0.06, 0.196]), 0.016, { nu: 8, nv: 5 });
      b.paint(p.a, { s: 0.03 }); limb(b, r, s, { from: 0, to: 1.3, k: 1.2, cuff: 0.008 }); b.paint(p.s); limb(b, r, s, { from: 1.1, to: 2, k: 1.02 }); b.paint(p.c, { s: 0.55 }); limb(b, r, s, { from: 1.55, to: 2, k: 1.35, flare: 0.1 }); hand(b, r, s, { k: 1.15 });
      b.paint(p.b, { s: 0.3 }); limb(b, r, s, { arm: false, k: 1.12 }); b.paint(p.c, { s: 0.6 }); limb(b, r, s, { arm: false, from: 1.1, to: 2, k: 1.28 }); b.paint(p.a); limb(b, r, s, { arm: false, from: 1.02, to: 1.27, k: 1.34 }); shoe(b, r, s, { k: 1.12, col: p.c, sole: '#17131a', h: 0.1 });
      // thick braids over the shoulders
      b.paint(p.h, { k: 0.5, s: 0.3 }); tail(b, r, { parent: B.head, p: add(r.hc, [s * 0.095, -0.06, -0.01]), dir: [s * 0.35, -1, 0.15], n: 4, seg: 0.105, r0: 0.045, r1: 0.032, lumps: 0.2, stiff: 0.08, grav: 1.2, wind: 0.3, cols: t => t > 0.8 && t < 0.88 ? p.t : p.h });
    }
    b.paint(p.h, { k: 0.5, s: 0.3 }); hairCap(b, r); for (const [az, l] of [[-42, 0.12], [-20, 0.12], [6, 0.13], [34, 0.13]]) lock(b, r, az, 44, l, 0.042, norm([Math.sin(az / 57) * 0.8 + 0.4, -0.6, 0.7]), { bend: [0.3, -0.3, -0.3] }); for (const s of [1, -1]) lock(b, r, s * 76, 18, 0.13, 0.036, [s * 0.3, -1, 0.1]);
    // knitted cap
    b.paint(p.b, { s: 0.03 }).bone(B.head).ball(add(r.hc, [0, 0.055, -0.012]), [0.128, 0.125, 0.138], { nu: 20, nv: 12, keep: t => t.every(u => u[1] > 0.02) }); b.paint(p.c).torus(add(r.hc, [0, 0.062, -0.01]), 0.125, 0.024, { axis: [0, 1, -0.12], n: 26, ry: 0.03 }); b.paint(p.a).ball(add(r.hc, [0, 0.19, -0.02]), 0.036, { nu: 8, nv: 6, flat: true });
    // lamp maul
    const w = wp(r); b.bone(B.wpR).paint('#6b4a30', { s: 0.2 }).loft([{ p: add(w, [0, 0.4, 0]), rx: 0.018 }, { p: add(w, [0, -0.72, 0]), rx: 0.02 }], { n: 8 }); b.paint(p.m, { k: 1, s: 0.8 }); for (const y of [0.4, 0.05, -0.12, -0.68]) b.loft([{ p: add(w, [0, y + 0.02, 0]), rx: 0.029 }, { p: add(w, [0, y - 0.02, 0]), rx: 0.029 }], { n: 8 });
    b.paint(p.c, { k: 1, s: 0.5 }).loft([{ p: add(w, [0, -0.7, 0]), rx: 0.07 }, { p: add(w, [0, -0.735, 0]), rx: 0.17 }, { p: add(w, [0, -0.775, 0]), rx: 0.17 }], { n: 8, flat: true, round: 0.05 }).loft([{ p: add(w, [0, -1.02, 0]), rx: 0.17 }, { p: add(w, [0, -1.06, 0]), rx: 0.17 }, { p: add(w, [0, -1.16, 0]), rx: 0.05 }], { n: 8, flat: true, round: 0.3 });
    b.paint(p.m, { k: 1, s: 0.8 }); for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; b.loft([{ p: add(w, [Math.cos(a) * 0.145, -0.77, Math.sin(a) * 0.145]), rx: 0.011 }, { p: add(w, [Math.cos(a) * 0.145, -1.02, Math.sin(a) * 0.145]), rx: 0.011 }], { n: 5 }); }
    b.paint(p.glow, { e: 1, o: 0 }).loft([{ p: add(w, [0, -0.78, 0]), rx: 0.1 }, { p: add(w, [0, -0.9, 0]), rx: 0.118 }, { p: add(w, [0, -1.02, 0]), rx: 0.1 }], { n: 10 });
    r.trail = [[0, -0.7, 0], [0, -1.15, 0]]; r.twoHand = 0.32;
  },

  lumen(b, r, p) {
    head(b, r, p, { jaw: 0.48 });
    b.paint(p.b); torso(b, r, {}); b.paint(p.a, { s: 0.25 }); torso(b, r, { k: 1.12, y0: 0.02, y1: 0.46 });
    b.bone(B.chest).paint(p.b).loft([{ p: at(r, B.chest, [0, -0.08, 0.118]), rx: 0.02, rz: 0.012 }, { p: at(r, B.chest, [0, 0.15, 0.108]), rx: 0.055, rz: 0.012 }], { n: 6 }); b.paint(p.m, { k: 1, s: 0.9 }); for (const y of [-0.05, 0, 0.05]) b.ball(at(r, B.chest, [0, y, 0.133]), 0.009, { nu: 6, nv: 4 });
    b.paint(p.t, { s: 0.2 }); for (const s of [1, -1]) { b.plate([[0, 0], [0.065, 0.032], [0.065, -0.032]], at(r, B.neck, [0, -0.045, 0.062]), [s, 0, 0.1], [0, s, 0], 0.016); b.paint(shade(p.a, 1.25), { s: 0.25 }).plate([[0, 0], [0.075, 0.02], [0.06, 0.13], [0.02, 0.17]], at(r, B.chest, [s * 0.03, -0.03, 0.128]), [s, 0, -0.25], [0, 1, -0.12], 0.01); b.paint(p.t); }
    belt(b, r, 0.07, 1.17, 0.012, p.m, { k: 1, s: 0.8 });
    for (const s of [1, -1]) {
      b.paint(p.a, { s: 0.25 }); limb(b, r, s, { k: 1.16, cols: t => t > 1.7 ? p.t : p.a }); b.paint(p.b); hand(b, r, s, { open: s > 0 });
      b.paint(p.c, { s: 0.2 }); limb(b, r, s, { arm: false, k: 1.0 }); shoe(b, r, s, { k: 0.98, col: p.c, sole: p.t, h: 0.03, toe: 1.12 }); b.paint(p.b); limb(b, r, s, { arm: false, from: 1.7, to: 2, k: 1.25 });
      // tailcoat tails
      b.paint(p.a, { s: 0.25 }); panel(b, r, { parent: 0, p: at(r, 0, [s * 0.065, 0.05, -0.1]), dir: [s * 0.12, -1, -0.3], face: [0, 0, -1], n: 3, seg: 0.19, w0: 0.06, w1: 0.035, stiff: 0.2, cols: t => t > 0.9 ? p.t : p.a });
    }
    // half cape from one shoulder, star-lined
    const h = r.rest[B.chest][1] + 0.18; for (const [a, w] of [[2.1, 0.09], [2.75, 0.1], [-2.85, 0.1]]) { b.paint(p.c, { s: 0.2 }); panel(b, r, { parent: B.chest, p: [Math.sin(a) * 0.16, h, Math.cos(a) * 0.1 - 0.01], dir: [Math.sin(a) * 0.3, -1, Math.cos(a) * 0.35], face: [Math.sin(a), 0, Math.cos(a)], n: 4, seg: 0.2, w0: w * 0.8, w1: w * 1.6, stiff: 0.1, wind: 1.3, cols: t => t > 0.93 ? p.m : t > 0.8 ? p.t : p.c }); }
    b.paint(p.m, { k: 1, s: 0.9 }).bone(B.chest).gem(at(r, B.chest, [0.12, 0.17, 0.07]), 0.024, 0.03);
    // hair, half mask, top hat
    b.paint(p.h, { k: 0.5, s: 0.4 }); hairCap(b, r); for (const [az, l, dx] of [[-50, 0.16, -0.2], [-26, 0.15, 0.1], [-2, 0.13, 0.5], [22, 0.11, 0.7]]) lock(b, r, az, 40, l, 0.038, norm([Math.sin(az / 57) + dx, -0.8, 0.6]), { bend: [0.15, -0.15, -0.35] }); for (const s of [1, -1]) { lock(b, r, s * 80, 12, 0.16, 0.036, [s * 0.35, -1, 0], { bend: [s * 0.2, 0.4, 0] }); lock(b, r, s * 115, -8, 0.15, 0.045, [s * 0.5, -0.8, -0.5], { bend: [0, 0.4, 0] }); } lock(b, r, 180, -10, 0.15, 0.06, [0, -0.7, -0.7], { bend: [0, 0.4, 0] });
    b.paint(p.b, { s: 0.6 }).bone(B.head).ball(r.hc, mul(r.hr, 1.035), { nu: 28, nv: 18, deform: headShape(0.48), keep: t => t.every(u => u[2] > 0.25 && u[0] > 0.02 && u[1] < 0.5 && u[1] > -0.38 && !(Math.abs(u[0] - 0.42) < 0.13 && Math.abs(u[1] - 0.02) < 0.1)) }); b.paint(p.t, { e: 0.8, o: 0 }).ball(add(r.hc, [0.046, 0.002, 0.107]), [0.017, 0.012, 0.012], { nu: 8, nv: 5 });
    const hb = euler(mat(), 0.1, -0.12, -0.16, add(r.hc, [0.018, 0.1, -0.012])); b.at(hb).paint(p.c, { s: 0.4 }).loft([{ p: [0, 0, 0], rx: 0.112, rz: 0.12 }, { p: [0, 0.1, 0], rx: 0.106, rz: 0.114 }, { p: [0, 0.225, 0], rx: 0.128, rz: 0.134 }], { n: 20, round: 0.03 }); b.loft([{ p: [0, -0.006, 0], rx: 0.19, rz: 0.2 }, { p: [0, 0.008, 0], rx: 0.19, rz: 0.2 }], { n: 22, round: 0.05 }); b.paint(p.t, { s: 0.3 }).loft([{ p: [0, 0.012, 0], rx: 0.115, rz: 0.123 }, { p: [0, 0.055, 0], rx: 0.112, rz: 0.12 }], { n: 20, round: 0.02 }); b.paint(p.glow, { e: 0.7 }).gem([0.06, 0.035, 0.108], 0.02, 0.026); b.at(null);
    // cane
    const w = wp(r); b.bone(B.wpR).paint(p.c, { s: 0.6 }).loft([{ p: add(w, [0, 0.1, 0]), rx: 0.013 }, { p: add(w, [0, -0.78, 0]), rx: 0.011 }], { n: 8 }); b.paint(p.b).loft([{ p: add(w, [0, -0.78, 0]), rx: 0.013 }, { p: add(w, [0, -0.86, 0]), rx: 0.011 }], { n: 8 }); b.paint(p.m, { k: 1, s: 1 }).ball(add(w, [0, 0.11, 0]), 0.024, { nu: 8, nv: 6 }); b.paint(p.glow, { e: 1 }).gem(add(w, [0, 0.15, 0]), 0.034, 0.05, { n: 5 });
    r.trail = [[0, -0.3, 0], [0, -0.86, 0]];
  },

  dune(b, r, p) {
    head(b, r, p, { jaw: 0.46 });
    b.paint(p.s); torso(b, r, { bust: 0.08 }); b.paint(p.a, { s: 0.2 }); torso(b, r, { k: 1.07, y0: 0.29, y1: 0.42, bust: 0.12 }); b.paint(p.t, { k: 1, s: 0.9 }).bone(B.chest).torus(at(r, B.chest, [0, 0.03, 0.004]), 0.128, 0.008, { n: 24, ry: 0.01 }); b.paint(p.c); torso(b, r, { k: 1.08, y0: -0.11, y1: 0.05 });
    belt(b, r, 0.05, 1.2, 0.02, p.t, { k: 1, s: 0.9 }); b.paint(p.glow, { e: 0.6 }).bone(0).gem(at(r, 0, [0, 0.045, 0.13]), 0.026, 0.034);
    b.paint(p.t, { k: 1, s: 0.9 }).bone([[B.neck, 0.5], [B.chest, 0.5]]).torus(at(r, B.neck, [0, -0.02, -0.004]), 0.062, 0.014, { n: 18, ry: 0.02 });
    for (const s of [1, -1]) {
      b.paint(p.s); limb(b, r, s, {}); hand(b, r, s); b.paint(p.b); limb(b, r, s, { from: 1.2, to: 1.9, k: 1.16 }); b.paint(p.t, { k: 1, s: 0.9 }); for (const t of [0.5, 1.95]) { const A = r.rest[s > 0 ? B.uaL : B.uaR], y = t < 1 ? A[1] - r.ua * t : A[1] - r.ua - r.fa * (t - 1); b.bone(t < 1 ? (s > 0 ? B.uaL : B.uaR) : (s > 0 ? B.faL : B.faR)).torus([A[0], y, 0], t < 1 ? 0.05 : 0.038, 0.011, { n: 14 }); }
      b.paint(p.s); limb(b, r, s, { arm: false }); b.paint(p.b); limb(b, r, s, { arm: false, from: 1.35, to: 2, k: 1.12 }); shoe(b, r, s, { k: 0.92, col: p.s, h: 0.02 }); b.paint(p.b).bone(s > 0 ? B.ftL : B.ftR).torus(at(r, s > 0 ? B.ftL : B.ftR, [0, -0.045, 0.07]), 0.042, 0.012, { axis: [0, 0.2, 1], n: 12 }); b.paint(p.t, { k: 1, s: 0.9 }).bone(s > 0 ? B.shL : B.shR).torus(at(r, s > 0 ? B.ftL : B.ftR, [0, 0.035, 0]), 0.045, 0.012, { n: 14 });
      // arm ribbons
      b.paint(p.a, { s: 0.2 }); panel(b, r, { parent: s > 0 ? B.uaL : B.uaR, p: at(r, s > 0 ? B.uaL : B.uaR, [s * 0.04, -0.13, -0.02]), dir: [s * 0.3, -0.6, -1], face: [s, 0.4, 0], n: 5, seg: 0.12, w0: 0.018, w1: 0.04, stiff: 0.03, grav: 0.4, wind: 1.8, cols: t => t > 0.85 ? p.t : p.a });
      // glass crescent blades, one per hand
      const wb = s < 0 ? B.wpR : B.wpL, w = r.rest[wb]; b.bone(wb).paint(p.b).loft([{ p: add(w, [0, 0.06, 0]), rx: 0.015 }, { p: add(w, [0, -0.07, 0]), rx: 0.015 }], { n: 7 }); b.paint(p.t, { k: 1, s: 1 }).box(add(w, [0, -0.08, 0]), [0.03, 0.02, 0.11]);
      b.paint(p.glow, { e: 0.42, s: 1 }).plate([[0.03, 0], [0.075, -0.16], [0.08, -0.34], [0.03, -0.52], [-0.06, -0.63], [-0.012, -0.46], [0.004, -0.3], [-0.02, -0.12], [-0.03, 0]].map(q => [q[0], q[1]]), add(w, [0, -0.09, 0]), [0, 0, 1], [0, 1, 0], 0.016);
    }
    // sarong
    const h = r.rest[0][1]; for (const [a, w, l] of [[0.0, 0.06, 0.2], [1.5, 0.1, 0.19], [-1.5, 0.1, 0.15], [2.6, 0.11, 0.21], [-2.6, 0.11, 0.21]]) { b.paint(p.a, { s: 0.2 }); panel(b, r, { parent: 0, p: [Math.sin(a) * 0.135, h + 0.03, Math.cos(a) * 0.118], dir: [Math.sin(a) * 0.3, -1, Math.cos(a) * 0.3], face: [Math.sin(a), 0, Math.cos(a)], n: 3, seg: l, w0: w * 0.75, w1: w * 1.25, stiff: 0.12, wind: 1.2, cols: t => t > 0.9 ? p.t : t > 0.72 ? p.b : p.a }); }
    // high ponytail with gold rings
    b.paint(p.h, { k: 0.5, s: 0.4 }); hairCap(b, r, { front: 0.5 }); for (const [az, l] of [[-46, 0.16], [44, 0.16], [-20, 0.1], [18, 0.1]]) lock(b, r, az, 44, l, 0.034, norm([Math.sin(az / 57) * 1.1, -0.8, 0.5]), { bend: [0, 0, -0.35] });
    b.ball(add(r.hc, [0, 0.13, -0.07]), 0.05, { nu: 10, nv: 7 }); b.paint(p.t, { k: 1, s: 0.9 }).torus(add(r.hc, [0, 0.155, -0.1]), 0.04, 0.014, { axis: [0, 1, -1], n: 14 });
    b.paint(p.h, { k: 0.5, s: 0.4 }); tail(b, r, { parent: B.head, p: add(r.hc, [0, 0.16, -0.105]), dir: [0, 0.1, -1], n: 6, seg: 0.12, prof: t => 0.032 + 0.045 * Math.sin(Math.min(1, t * 1.15) * 2.7), stiff: 0.05, wind: 1, cols: t => (Math.abs(t - 0.35) < 0.03 || Math.abs(t - 0.68) < 0.03) ? p.t : p.h, r0: 0.04, r1: 0.02 });
    b.paint(p.t, { k: 1, s: 0.9 }).bone(B.head).torus(add(r.hc, [0, 0.055, 0]), 0.121, 0.006, { axis: [0, 1, -0.25], n: 24 }); b.paint(p.glow, { e: 0.7 }).gem(add(r.hc, [0, 0.075, 0.121]), 0.013, 0.018); for (const s of [1, -1]) b.paint(p.t, { k: 1, s: 0.9 }).gem(add(r.hc, [s * 0.115, -0.065, 0]), 0.013, 0.03);
    r.trail = [[0, -0.2, 0], [0, -0.7, -0.05]]; r.dual = true;
  },

  gantry(b, r, p) {
    const o = r.o, M = { k: 1, s: 0.45 }; const hz = (t) => Math.floor(t * 6) % 2 ? p.b : p.a; r.hc = at(r, B.head, [0, 0.07, 0.03]); r.hr = [0.12, 0.1, 0.12];
    b.paint(p.b, M).bone([[B.neck, 0.5], [B.chest, 0.5]]).loft([{ p: at(r, B.neck, [0, -0.1, 0]), rx: 0.09 }, { p: at(r, B.head, [0, 0.03, 0]), rx: 0.075 }], { n: 10 });
    // cab head with a visor bar
    b.bone(B.head).paint(p.a, { s: 0.3 }).box(at(r, B.head, [0, 0.09, 0.015]), [0.27, 0.19, 0.25], { top: 0.8, topz: 0.72 }); b.paint(p.b, { s: 0.6 }).box(at(r, B.head, [0, 0.085, 0.125]), [0.225, 0.085, 0.05], { top: 0.92 }); b.paint(p.eye, { e: 1, o: 0 }).box(at(r, B.head, [0, 0.088, 0.147]), [0.17, 0.028, 0.018]); b.paint(p.m, M).box(at(r, B.head, [0, 0.015, 0.12]), [0.15, 0.04, 0.05]);
    b.paint(p.t, { e: 0.8 }).loft([{ p: at(r, B.head, [0, 0.18, -0.01]), rx: 0.032 }, { p: at(r, B.head, [0, 0.23, -0.01]), rx: 0.028 }], { n: 10 }); for (const s of [1, -1]) b.paint(p.m, M).loft([{ p: at(r, B.head, [s * 0.13, 0.08, 0]), rx: 0.035 }, { p: at(r, B.head, [s * 0.165, 0.08, 0]), rx: 0.03 }], { n: 8 });
    // container torso with hazard stripes
    const c = at(r, B.chest, [0, 0.03, 0]); b.bone(B.chest).paint(p.a, { s: 0.3 }).box(c, [0.52, 0.36, 0.36], { top: 1.12, topz: 1.0 }); b.paint(p.b, { s: 0.3 }).box(add(c, [0, 0.165, 0]), [0.6, 0.05, 0.38]); for (let i = 0; i < 5; i++) b.paint(i % 2 ? p.a : p.b, { s: 0.2, o: 0.4 }).box(add(c, [-0.2 + i * 0.1, -0.13, 0.185]), [0.1, 0.075, 0.014], { sx: 0.04 });
    b.paint(p.b, { s: 0.5 }).box(add(c, [0, 0.03, 0.19]), [0.26, 0.16, 0.02]); b.paint(p.glow, { e: 0.75, o: 0 }); for (const x of [-0.07, 0, 0.07]) b.box(add(c, [x, 0.035, 0.203]), [0.035, 0.1, 0.012]);
    b.paint(p.b, M).bone([[1, 0.7], [0, 0.3]]); for (let i = 0; i < 3; i++) b.torus(at(r, 0, [0, 0.06 + i * 0.06, 0]), 0.13, 0.036, { n: 16 }); b.bone(0).paint(p.c, M).box(at(r, 0, [0, -0.03, 0]), [0.4, 0.14, 0.28], { top: 1.05 }); b.paint(p.t, { s: 0.3 }).box(at(r, 0, [0, -0.03, 0.145]), [0.12, 0.09, 0.015]);
    for (const s of [1, -1]) {
      const u = s > 0 ? B.uaL : B.uaR, f = u + 1, h = u + 2, U = r.rest[u], F = r.rest[f], W = r.rest[h];
      b.bone([[u, 0.8], [B.chest, 0.2]]).paint(p.m, M).ball(U, 0.105, { nu: 12, nv: 8 }); b.bone(u).paint(p.a, { s: 0.3 }).box(add(U, [s * 0.05, 0.05, 0]), [0.19, 0.15, 0.25], { top: 0.75 }); b.paint(p.b, { s: 0.2, o: 0.4 }).box(add(U, [s * 0.06, -0.015, 0]), [0.2, 0.03, 0.26]);
      b.paint(p.c, M).loft([{ p: U, rx: 0.055 }, { p: F, rx: 0.055 }], { n: 8 }); b.paint(p.m, { k: 1, s: 0.9 }).loft([{ p: add(U, [0, -0.06, -0.075]), rx: 0.018 }, { p: add(F, [0, 0.02, -0.075]), rx: 0.018 }], { n: 6 }); b.bone([[u, 0.5], [f, 0.5]]).paint(p.b, M).ball(F, 0.075, { nu: 10, nv: 7 });
      b.bone(f).paint(p.a, { s: 0.3 }).loft([{ p: add(F, [0, -0.04, 0]), rx: 0.075, q: 0.5 }, { p: add(F, [0, -0.1, 0]), rx: 0.115, q: 0.5 }, { p: add(W, [0, 0.03, 0]), rx: 0.13, q: 0.5 }, { p: W, rx: 0.1, q: 0.5 }], { n: 12, flat: true }); b.paint(p.b, { s: 0.2, o: 0.4 }).loft([{ p: add(W, [0, 0.1, 0]), rx: 0.129, q: 0.5 }, { p: add(W, [0, 0.055, 0]), rx: 0.133, q: 0.5 }], { n: 12, flat: true, round: 0.02 });
      // clamp hand: three steel jaws
      b.bone(h).paint(p.b, M).loft([{ p: W, rx: 0.075 }, { p: add(W, [0, -0.06, 0]), rx: 0.085 }], { n: 10 }); b.paint(p.m, { k: 1, s: 0.7 }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + (s > 0 ? 0.5 : 2.6); const d = [Math.sin(a), 0, Math.cos(a)]; b.loft([{ p: add(W, add(mul(d, 0.07), [0, -0.05, 0])), rx: 0.034 }, { p: add(W, add(mul(d, 0.115), [0, -0.13, 0])), rx: 0.034 }, { p: add(W, add(mul(d, 0.075), [0, -0.215, 0])), rx: 0.024 }, { p: add(W, add(mul(d, 0.028), [0, -0.25, 0])), rx: 0.01 }], { n: 6, flat: true }); }
      const t = s > 0 ? B.thL : B.thR, T0 = r.rest[t], K = r.rest[t + 1], A = r.rest[t + 2]; b.bone([[t, 0.7], [0, 0.3]]).paint(p.m, M).ball(T0, 0.095, { nu: 10, nv: 7 }); b.bone(t).paint(p.c, M).loft([{ p: T0, rx: 0.075 }, { p: K, rx: 0.065 }], { n: 8 }); b.paint(p.a, { s: 0.3 }).box(add(mix3(T0, K, 0.5), [s * 0.03, 0, 0.03]), [0.17, 0.25, 0.19], { top: 1.1 }); b.bone([[t, 0.5], [t + 1, 0.5]]).paint(p.b, M).ball(K, 0.085, { nu: 10, nv: 7 });
      b.bone(t + 1).paint(p.a, { s: 0.3 }).loft([{ p: add(K, [0, -0.05, 0.01]), rx: 0.085, q: 0.5 }, { p: add(A, [0, 0.03, 0.01]), rx: 0.12, q: 0.5 }], { n: 12, flat: true, round: 0.05 }); b.paint(p.m, { k: 1, s: 0.9 }).loft([{ p: add(K, [0, -0.02, -0.095]), rx: 0.018 }, { p: add(A, [0, 0.06, -0.11]), rx: 0.018 }], { n: 6 });
      b.bone(t + 2).paint(p.b, M).box(add(A, [0, -0.045, 0.045]), [0.2, 0.08, 0.32], { top: 0.8, topz: 0.7 }); b.paint(p.t, { s: 0.2 }).box(add(A, [0, -0.055, 0.2]), [0.17, 0.045, 0.02]);
    }
    // boom arm and hook over the shoulder, exhausts
    b.bone(B.chest).paint(p.a, { s: 0.3 }); const j = [at(r, B.chest, [-0.14, 0.15, -0.2]), at(r, B.chest, [-0.2, 0.52, -0.32]), at(r, B.chest, [-0.1, 0.72, -0.1])]; b.loft(j.map((q, i) => ({ p: q, rx: [0.045, 0.036, 0.026][i], q: 0.7 })), { n: 8, flat: true }); b.paint(p.m, M).ball(j[1], 0.05, { nu: 8, nv: 6 });
    b.paint(p.b, M); const hk = tail(b, r, { parent: B.chest, p: j[2], dir: [0, -1, 0], n: 2, seg: 0.13, r0: 0.008, r1: 0.008, stiff: 0.02, wind: 0.2, tip: false }); b.bone(hk[1]).paint(p.t, { k: 1, s: 0.6 }).ball(add(j[2], [0, -0.27, 0]), 0.032, { nu: 8, nv: 6 }).torus(add(j[2], [0, -0.33, 0]), 0.038, 0.013, { axis: [0, 0, 1], n: 14, a0: -2.4, a1: 1.9 });
    for (const x of [0.09, 0.17]) { b.bone(B.chest).paint(p.c, M).loft([{ p: at(r, B.chest, [x, 0.12, -0.21]), rx: 0.03 }, { p: at(r, B.chest, [x, 0.36, -0.25]), rx: 0.03 }, { p: at(r, B.chest, [x, 0.41, -0.29]), rx: 0.034 }], { n: 8 }); }
  },

  ashgar(b, r, p) {
    const A = { k: 1, s: 0.45 }; head(b, r, { ...p }, { jaw: 0.38, ears: false });
    b.paint(p.c); torso(b, r, {}); b.paint(p.a, A); torso(b, r, { k: 1.12, y0: 0.18, y1: 0.46 }); torso(b, r, { k: 1.06, y0: -0.1, y1: 0.05 });
    // ribbed waist, chest crack glowing
    for (let i = 0; i < 4; i++) b.paint(p.m, A).bone([[1, 0.7], [i < 2 ? 0 : 2, 0.3]]).torus(at(r, 0, [0, 0.07 + i * 0.035, 0]), 0.142 + i * 0.005, 0.018, { n: 18 });
    b.paint(p.glow, { e: 1, o: 0 }).bone(B.chest); const z = r.o.chest * 0.93; for (const [x0, y0, x1, y1] of [[0, 0.13, -0.03, 0.06], [-0.03, 0.06, 0.02, 0], [0.02, 0, -0.01, -0.07], [-0.03, 0.06, -0.1, 0.03], [0.02, 0, 0.09, 0.03], [0.09, 0.03, 0.12, 0.09]]) b.loft([{ p: at(r, B.chest, [x0, y0, z - Math.abs(x0) * 0.45]), rx: 0.011 }, { p: at(r, B.chest, [x1, y1, z - Math.abs(x1) * 0.45]), rx: 0.007 }], { n: 5 });
    b.paint(p.t, { k: 1, s: 0.8 }).torus(at(r, B.neck, [0, -0.045, -0.01]), 0.11, 0.022, { n: 20, ry: 0.04 }); belt(b, r, 0.04, 1.2, 0.024, p.t, { k: 1, s: 0.8 }); b.bone(0).paint(p.glow, { e: 0.9 }).gem(at(r, 0, [0, 0.03, 0.165]), 0.034, 0.045);
    for (const s of [1, -1]) {
      const u = s > 0 ? B.uaL : B.uaR; b.paint(p.c); limb(b, r, s, { k: 1 }); b.paint(p.a, A); limb(b, r, s, { from: 1.05, to: 1.95, k: 1.4, flare: 0.1 }); b.paint(p.t, { k: 1, s: 0.8 }); limb(b, r, s, { from: 1.75, to: 2, k: 1.5 }); b.paint(p.m, A); hand(b, r, s, { k: 1.12 });
      b.paint(p.a, A).bone(s > 0 ? B.faL : B.faR).spike(at(r, s > 0 ? B.faL : B.faR, [s * 0.04, 0, -0.02]), [s * 0.5, 0.7, -0.8], 0.14, 0.03, { n: 5 });
      // layered spiked pauldrons
      b.bone([[u, 0.55], [B.chest, 0.45]]); for (let i = 0; i < 3; i++) { b.paint(i === 0 ? p.t : p.a, A).ball(at(r, u, [s * (0.02 + i * 0.022), 0.05 - i * 0.045, 0]), [0.135 - i * 0.008, 0.075, 0.13 - i * 0.008], { nu: 14, nv: 8, keep: t => t.every(q => q[1] > -0.25) }); } for (const [x, y, l] of [[0.05, 0.09, 0.2], [0.1, 0.05, 0.16], [0.0, 0.1, 0.15]]) b.paint(p.m, A).spike(at(r, u, [s * x, y, -0.02]), [s * (0.5 + x * 4), 1, -0.25], l, 0.034, { n: 5, bend: [-s * 0.3, 0.1, 0] });
      b.paint(p.a, A); limb(b, r, s, { arm: false, k: 1.12 }); b.paint(p.m, A); limb(b, r, s, { arm: false, from: 1.1, to: 2, k: 1.32 }); b.paint(p.t, { k: 1, s: 0.8 }).bone([[s > 0 ? B.shL : B.shR, 0.6], [s > 0 ? B.thL : B.thR, 0.4]]).ball(at(r, s > 0 ? B.shL : B.shR, [0, 0.01, 0.04]), [0.066, 0.075, 0.05], { nu: 10, nv: 7 }); shoe(b, r, s, { k: 1.18, col: p.a, sole: p.c, h: 0.1 }); b.paint(p.glow, { e: 0.9, o: 0 }).bone(s > 0 ? B.shL : B.shR).box(at(r, s > 0 ? B.shL : B.shR, [0, -0.2, 0.078]), [0.014, 0.16, 0.014]);
    }
    // tattered cape + front tabard
    const h = r.rest[B.chest][1] + 0.15; for (const [a, w, l] of [[2.0, 0.1, 0.24], [2.55, 0.12, 0.26], [3.14, 0.13, 0.27], [-2.55, 0.12, 0.25], [-2.0, 0.1, 0.23]]) { b.paint(p.b, { s: 0.08 }); panel(b, r, { parent: B.chest, p: [Math.sin(a) * 0.22, h, Math.cos(a) * 0.15 - 0.02], dir: [Math.sin(a) * 0.25, -1, Math.cos(a) * 0.32], face: [Math.sin(a), 0, Math.cos(a)], n: 4, seg: l, w0: w * 0.85, w1: w * 1.4, th: 0.012, stiff: 0.08, wind: 1.1, ragged: true, cols: t => t > 0.94 ? p.glow : t > 0.75 ? p.c : p.b }); }
    b.paint(p.b); panel(b, r, { parent: 0, p: at(r, 0, [0, 0.02, 0.17]), dir: [0, -1, 0.12], n: 3, seg: 0.19, w0: 0.085, w1: 0.075, stiff: 0.2, ragged: true, cols: t => t > 0.85 ? p.t : p.b });
    // skull helm: brow plate, cheek guards, burning eyes in the sockets, floating flame crown
    b.bone(B.head).paint(p.a, A).ball(add(r.hc, [0, 0.018, -0.008]), mul(r.hr, 1.12), { nu: 24, nv: 14, deform: headShape(0.3), keep: t => t.every(u => u[1] > 0.34 || (u[2] < 0.25 && u[1] > -0.6)) }); for (const s of [1, -1]) { b.spike(add(r.hc, [s * 0.112, 0.06, 0.05]), [s * 0.1, -1, 0.35], 0.19, 0.036, { flatten: 0.5, n: 5, bend: [-s * 0.15, 0, 0.1], ref: [0, 0, 1] }); b.paint(p.t, { k: 1, s: 0.8 }).spike(add(r.hc, [s * 0.03, 0.055, 0.128]), [s, 0.42, -0.35], 0.13, 0.017, { n: 5 }); b.paint(p.a, A); }
    const cr = addSpin(r, { parent: B.head, at: add(r.hc, [0, 0.21, -0.01]), axis: 'y', speed: 0.7, bob: 0.014 }); b.bone(cr); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, c = add(r.rest[cr], [Math.sin(a) * 0.12, 0, Math.cos(a) * 0.12]); b.paint(p.glow, { e: 1 }).gem(c, 0.022, i % 2 ? 0.085 : 0.13, { n: 5 }); } b.paint(p.t, { k: 1, s: 0.9 }).torus(add(r.rest[cr], [0, -0.035, 0]), 0.12, 0.009, { n: 26, ry: 0.014 });
    // greatsword: obsidian slab with an ember edge
    const w = wp(r); b.bone(B.wpR).paint(p.c, { s: 0.2 }).loft([{ p: add(w, [0, 0.26, 0]), rx: 0.018 }, { p: add(w, [0, -0.09, 0]), rx: 0.018 }], { n: 7 }); b.paint(p.t, { k: 1, s: 0.8 }).ball(add(w, [0, 0.28, 0]), 0.034, { nu: 8, nv: 6 }).loft([{ p: add(w, [0, -0.1, -0.15]), rx: 0.025 }, { p: add(w, [0, -0.11, 0]), rx: 0.035 }, { p: add(w, [0, -0.1, 0.15]), rx: 0.025 }], { n: 6, ref: [1, 0, 0] });
    b.paint(p.c, { k: 1, s: 0.7 }).plate([[0.07, 0], [0.085, -0.5], [0.06, -0.95], [-0.02, -1.18], [-0.08, -0.9], [-0.07, -0.5], [-0.07, 0]], add(w, [0, -0.12, 0]), [0, 0, 1], [0, 1, 0], 0.03); b.paint(p.glow, { e: 1, o: 0 }).plate([[0.095, -0.05], [0.108, -0.5], [0.08, -0.97], [-0.02, -1.24], [0.045, -0.94], [0.062, -0.5], [0.05, -0.05]], add(w, [0, -0.12, 0]), [0, 0, 1], [0, 1, 0], 0.014); b.box(add(w, [0, -0.55, -0.01]), [0.034, 0.6, 0.012]);
    r.trail = [[0, -0.4, 0], [0, -1.3, 0]]; r.twoHand = -0.17;
  },
};
function mix3(a, b, t) { return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]; }

// ---------- faces: 4 x 2 atlas painted on a 2D canvas ----------
export const FACE = { neutral: 0, blink: 1, attack: 2, hurt: 3, smile: 4, focus: 5, ko: 6, shout: 7 };
const FACE_STYLE = {
  juno: { lash: 1, brow: 1.1, eye: 1.08, fr: 1, blush: 1 }, orrel: { lash: 0, brow: 1.3, eye: 0.82, old: 1 }, bram: { lash: 0, brow: 2, eye: 0.78, scar: 1 }, vesper: { lash: 1.3, brow: 0.8, eye: 0.98, lip: '#b0485a', cool: 1 },
  halla: { lash: 0.8, brow: 1.4, eye: 0.98, fr: 1, blush: 1 }, lumen: { lash: 0.7, brow: 0.9, eye: 0.95, lip: '#c05a80', cool: 1, mole: 1 }, dune: { lash: 1.3, brow: 1, eye: 1.05, paint: 1, lip: '#a04a3a' }, ashgar: { skull: 1 }, moss: null, gantry: null,
};
export function paintFace(id, p) {
  const st = FACE_STYLE[id]; const S = 256; const c = document.createElement('canvas'); c.width = S * 4; c.height = S * 2; const g = c.getContext('2d');
  if (!st) return c;
  for (let i = 0; i < 8; i++) { g.save(); g.beginPath(); g.rect((i % 4) * S, Math.floor(i / 4) * S, S, S); g.clip(); g.translate((i % 4) * S + S / 2, Math.floor(i / 4) * S + S / 2); (st.skull ? skull : drawFace)(g, st, p, i); g.restore(); }
  return c;
}
const css = c => Array.isArray(c) ? `rgb(${c.map(v => Math.round(v * 255)).join(',')})` : c;
function skull(g, st, p, e) {
  g.fillStyle = 'rgba(20,10,12,0.96)'; for (const s of [1, -1]) { g.beginPath(); g.ellipse(s * 48, -4, 34, 28, s * 0.25, 0, TAU); g.fill(); }
  g.beginPath(); g.moveTo(0, 26); g.lineTo(-11, 48); g.lineTo(-3, 44); g.lineTo(3, 44); g.lineTo(11, 48); g.fill();
  if (e !== 6) for (const s of [1, -1]) { const k = e === 1 ? 0.25 : e === 3 ? 0.55 : 1; const gr = g.createRadialGradient(s * 47, -3, 1, s * 47, -3, 22); gr.addColorStop(0, '#fff6d0'); gr.addColorStop(0.3, p.eye); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.save(); g.translate(s * 47, -3); g.scale(1, k); g.beginPath(); g.arc(0, 0, 22, 0, TAU); g.fill(); g.restore(); }
  const open = e === 2 || e === 7 || e === 3 ? 12 : 0; g.fillStyle = 'rgba(20,10,12,0.96)'; if (open) g.fillRect(-34, 66, 68, open + 4); g.strokeStyle = 'rgba(30,18,18,0.95)'; g.lineWidth = 3; g.beginPath(); g.moveTo(-40, 66); g.quadraticCurveTo(0, 74, 40, 66); g.stroke(); for (let i = -4; i <= 4; i++) { g.beginPath(); g.moveTo(i * 8.5, 58); g.lineTo(i * 8.5, 80 + open); g.stroke(); }
  g.lineWidth = 2.5; g.strokeStyle = 'rgba(60,40,36,0.7)'; g.beginPath(); g.moveTo(30, -70); g.lineTo(38, -48); g.lineTo(30, -36); g.stroke();
}
function drawFace(g, st, p, e) {
  const ink = '#231820', skin = css(shade(p.s, 0.72)), hair = css(shade(p.h, 0.62));
  const closed = e === 1 || e === 4 || e === 6, wide = e === 3 ? 0.62 : e === 2 || e === 7 ? 0.92 : e === 5 ? 0.78 : st.cool ? 0.86 : 1;
  const ex = 47, ey = -2, w = 25 * st.eye, h = 27 * st.eye * wide;
  if (st.blush || e === 4) for (const s of [1, -1]) { const gr = g.createRadialGradient(s * 62, 34, 2, s * 62, 34, 24); gr.addColorStop(0, 'rgba(230,80,70,0.34)'); gr.addColorStop(1, 'rgba(230,80,70,0)'); g.fillStyle = gr; g.fillRect(-128, 0, 256, 70); }
  if (st.fr) { g.fillStyle = css(shade(p.s, 0.68)); for (const s of [1, -1]) for (const [x, y] of [[52, 30], [64, 36], [74, 28]]) { g.beginPath(); g.arc(s * x, y, 2, 0, TAU); g.fill(); } }
  if (st.paint) { g.fillStyle = css(p.t); for (const s of [1, -1]) { g.beginPath(); g.moveTo(s * 40, 28); g.lineTo(s * 47, 28); g.lineTo(s * 44, 58); g.fill(); g.beginPath(); g.arc(s * 58, 32, 3.4, 0, TAU); g.arc(s * 66, 26, 2.8, 0, TAU); g.fill(); } }
  if (st.scar) { g.strokeStyle = css(shade(p.s, 0.62)); g.lineWidth = 5; g.beginPath(); g.moveTo(66, -52); g.lineTo(54, -20); g.moveTo(48, 28); g.lineTo(42, 44); g.stroke(); }
  if (st.old) { g.strokeStyle = skin; g.lineWidth = 2.5; for (const s of [1, -1]) { g.beginPath(); g.moveTo(s * 30, 26); g.quadraticCurveTo(s * 46, 34, s * 62, 26); g.moveTo(s * 80, -4); g.lineTo(s * 90, -10); g.moveTo(s * 80, 4); g.lineTo(s * 91, 4); g.stroke(); } }
  if (st.mole) { g.fillStyle = ink; g.beginPath(); g.arc(-56, 32, 2.6, 0, TAU); g.fill(); }
  for (const s of [1, -1]) {
    g.save(); g.translate(s * ex, ey); g.scale(s, 1);
    if (closed) {
      g.strokeStyle = ink; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath();
      if (e === 6) { g.moveTo(-16, -12); g.lineTo(14, 12); g.moveTo(14, -12); g.lineTo(-16, 12); } else if (e === 4) { g.moveTo(-w, 6); g.quadraticCurveTo(0, -20, w, 6); } else { g.moveTo(-w, 0); g.quadraticCurveTo(0, 15, w + 3, -3); }
      g.stroke();
    } else {
      const eye = () => { g.beginPath(); g.moveTo(-w, h * 0.12); g.quadraticCurveTo(-w * 0.55, -h * 0.98, w * 0.35, -h * 0.9); g.quadraticCurveTo(w * 1.02, -h * 0.6, w * 1.02, -h * 0.08); g.quadraticCurveTo(w * 0.7, h * 0.85, 0, h * 0.86); g.quadraticCurveTo(-w * 0.7, h * 0.8, -w, h * 0.12); };
      eye(); g.fillStyle = '#fff'; g.fill(); g.save(); eye(); g.clip();
      const ir = 17.5 * st.eye * (e === 3 ? 0.72 : 1), ix = -3, gr = g.createLinearGradient(0, -ir, 0, ir * 1.2); gr.addColorStop(0, css(shade(p.eye, 0.32))); gr.addColorStop(0.55, css(p.eye)); gr.addColorStop(1, css(shade(p.eye, 1.55)));
      g.fillStyle = gr; g.beginPath(); g.ellipse(ix, 0, ir * 0.86, ir * 1.16, 0, 0, TAU); g.fill(); g.strokeStyle = css(shade(p.eye, 0.25)); g.lineWidth = 3; g.stroke(); g.fillStyle = '#120c14'; g.beginPath(); g.ellipse(ix, 0, ir * 0.36, ir * 0.52, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(30,20,50,0.28)'; g.fillRect(-w, -h, w * 2.2, h * 0.52); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(ix + s * -5, -ir * 0.5, 5.4, 6.6, 0, 0, TAU); g.fill(); g.beginPath(); g.arc(ix + s * 5, ir * 0.55, 2.8, 0, TAU); g.fill(); g.restore();
      // upper lash line, thick at the outer corner
      g.fillStyle = ink; g.beginPath(); g.moveTo(-w - 1, h * 0.16); g.quadraticCurveTo(-w * 0.55, -h * 1.1, w * 0.35, -h * 1.05); g.quadraticCurveTo(w * 1.1, -h * 0.8, w * 1.18, -h * 0.02); if (st.lash) g.lineTo(w * 1.18 + 9 * st.lash, -h * 0.42); g.quadraticCurveTo(w * 0.95, -h * 0.55, w * 0.35, -h * 0.76); g.quadraticCurveTo(-w * 0.45, -h * 0.8, -w - 1, h * 0.16); g.fill();
      g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); g.moveTo(w * 0.95, h * 0.2); g.quadraticCurveTo(w * 0.6, h * 0.86, 0, h * 0.88); g.stroke();
    }
    // brows
    const ang = e === 2 || e === 7 ? 0.42 : e === 5 ? 0.28 : e === 3 ? -0.3 : e === 4 ? -0.08 : st.cool ? 0.1 : 0.06; g.translate(0, -36 + (e === 2 || e === 7 ? 7 : e === 4 ? -4 : 0)); g.rotate(ang); g.fillStyle = hair; const bt = 5 * st.brow; g.beginPath(); g.moveTo(-26, bt * 0.6); g.quadraticCurveTo(0, -bt * 1.6, 29, 1); g.quadraticCurveTo(2, bt * 0.6, -25, bt * 1.6); g.fill();
    g.restore();
  }
  // mouth
  const mc = st.lip || css(shade(p.s, 0.48)); g.strokeStyle = mc; g.fillStyle = '#5a1822'; g.lineWidth = st.lip ? 5 : 4; g.lineCap = 'round'; g.beginPath();
  if (e === 2) { g.moveTo(-20, 62); g.quadraticCurveTo(0, 56, 20, 60); g.quadraticCurveTo(19, 74, 0, 75); g.quadraticCurveTo(-19, 75, -20, 62); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = ink; g.lineWidth = 3.4; g.stroke(); g.beginPath(); g.moveTo(-19, 67); g.lineTo(19, 66); g.lineWidth = 2; g.stroke(); }
  else if (e === 7) { g.ellipse(0, 68, 15, 17, 0, 0, TAU); g.fill(); g.strokeStyle = ink; g.lineWidth = 3.4; g.stroke(); g.fillStyle = '#fff'; g.fillRect(-10, 53, 20, 6); g.fillStyle = '#d8606a'; g.beginPath(); g.ellipse(0, 79, 9, 6, 0, 0, TAU); g.fill(); }
  else if (e === 3) { g.moveTo(-15, 70); g.quadraticCurveTo(-6, 58, 4, 66); g.quadraticCurveTo(12, 72, 17, 64); g.stroke(); }
  else if (e === 6) { g.ellipse(0, 68, 9, 7, 0, 0, TAU); g.fill(); g.stroke(); }
  else if (e === 4) { g.moveTo(-20, 56); g.quadraticCurveTo(0, 60, 20, 56); g.quadraticCurveTo(13, 78, 0, 78); g.quadraticCurveTo(-13, 78, -20, 56); g.fill(); g.strokeStyle = ink; g.lineWidth = 3; g.stroke(); }
  else { const k = st.cool ? 0.5 : 1; g.moveTo(-13, 63); g.quadraticCurveTo(k * 2, 67 + k * 2, 14, 61); g.stroke(); }
}

const cache = new Map();
// Returns { rig, data, face, pal } for a fighter + palette
export function buildFighter(id, pal = 0) {
  const key = id + pal; if (cache.has(key)) return cache.get(key);
  const p = PALETTES[id][pal] || PALETTES[id][0]; const rig = makeRig(BUILD[id]); const b = new Builder();
  // soft baked occlusion: darker toward the floor and on downward faces
  b.grad = (q, n) => 0.86 + 0.14 * clamp(q[1] / 0.9) - 0.06 * clamp(-n[1]);
  MAKE[id](b, rig, p);
  const out = { id, rig, data: b.data(), face: paintFace(id, p), pal: p, tris: b.idx.length / 3 }; cache.set(key, out); return out;
}
