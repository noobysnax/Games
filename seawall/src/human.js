// The skater and the board. Clothes and body are sculpted as distance fields, polygonised, and skinned to 16 bones.
import * as THREE from 'three';
import { patch, noiseGLSL } from './shade.js';
import { nets, smin, smax, ell, cap, rbox } from './nets.js';
const V3 = THREE.Vector3;

// joints: 0 pelvis 1 chest(neck base) 2 head | L: 3 shoulder 4 elbow 5 wrist | R: 6 7 8 | L: 9 hip 10 knee 11 ankle 12 toe | R: 13 14 15 16
export const NJ = 17;
export const BIND = [[0, 0.96, 0], [0, 1.46, 0.015], [0, 1.655, -0.01], [-0.185, 1.415, 0.015], [-0.375, 1.2, 0.02], [-0.555, 1.015, -0.01], [0.185, 1.415, 0.015], [0.375, 1.2, 0.02], [0.555, 1.015, -0.01], [-0.095, 0.93, 0], [-0.125, 0.505, -0.02], [-0.145, 0.09, 0.03], [-0.17, 0.035, -0.135], [0.095, 0.93, 0], [0.125, 0.505, -0.02], [0.145, 0.09, 0.03], [0.17, 0.035, -0.135]];
const J = BIND, len = (a, b) => Math.hypot(J[a][0] - J[b][0], J[a][1] - J[b][1], J[a][2] - J[b][2]);
export const LEN = { arm: len(3, 4), fore: len(4, 5), thigh: len(9, 10), shin: len(10, 11), foot: len(11, 12), spine: len(0, 1), neck: len(1, 2) };
// bones: [from joint, to joint, hint id]
export const BONES = [[0, 1, 0], [0, 1, 1], [1, 2, 1], [1, 2, 2], [3, 4, 3], [4, 5, 3], [4, 5, 3], [6, 7, 4], [7, 8, 4], [7, 8, 4], [9, 10, 5], [10, 11, 5], [11, 12, 7], [13, 14, 6], [14, 15, 6], [15, 16, 8]];
export const NB = BONES.length, NH = 9; // hints: pelvis fwd, chest fwd, head fwd, elbow L/R, knee L/R, foot up L/R
const BHINT = [[0, 0, -1], [0, 0, -1], [0, 0, -1], [0, 0, 1], [0, 0, 1], [0, 0, -1], [0, 0, -1], [0, 1, 0], [0, 1, 0]];
const vx = new V3(), vy = new V3(), vz = new V3(), vo = new V3();
export function boneMatrix(i, Jt, H, out) {
  const [a, b, h] = BONES[i]; vo.fromArray(Jt, a * 3); vy.fromArray(Jt, b * 3).sub(vo).normalize(); vz.fromArray(H, h * 3); vz.addScaledVector(vy, -vz.dot(vy)); if (vz.lengthSq() < 1e-7) vz.set(vy.z, vy.x, vy.y).addScaledVector(vy, -(vy.z * vy.x + vy.x * vy.y + vy.y * vy.z)); vz.normalize(); vx.crossVectors(vy, vz);
  if (i === 1) vo.lerp(vz.clone().fromArray(Jt, b * 3), 0.42); if (i === 6 || i === 9) vo.fromArray(Jt, b * 3); if (i === 3) vo.lerp(vz.clone().fromArray(Jt, b * 3), 0.35);
  if (i === 1 || i === 3) { vz.fromArray(H, h * 3).addScaledVector(vy, -vz.dot(vy)).normalize(); vx.crossVectors(vy, vz); }
  return out.makeBasis(vx, vy, vz).setPosition(vo);
}

const wr = (x, y, z) => Math.sin(y * 62 + Math.sin(x * 31 + z * 17) * 1.8) * 0.5 + Math.sin(y * 34 - x * 26 + z * 21) * 0.5;
const top = (x, y, z) => {
  const ax = Math.abs(x); let d = smin(ell(x, y - 1.29, z - 0.005, 0.185, 0.235, 0.128), ell(x, y - 1.06, z, 0.166, 0.2, 0.124), 0.12);
  d = smin(d, cap(ax, y, z, [0, 1.425, 0.015], [0.17, 1.408, 0.015], 0.078, 0.078), 0.09); d = smin(d, ell(x, y - 0.945, z, 0.178, 0.075, 0.135), 0.06);
  d = smin(d, cap(ax, y, z, J[6], J[7], 0.076, 0.061), 0.05); d = smin(d, cap(ax, y, z, J[7], [0.54, 1.03, -0.007], 0.063, 0.05), 0.03);
  const cf = Math.hypot(ax - 0.54, y - 1.03, z); d += 0.006 * Math.exp(-cf * cf * 900);
  d = smin(d, Math.hypot(Math.max(0, Math.hypot(x * 0.95, z - 0.05) - 0.088), (y - 1.475 + z * 0.35) * 0.85) - 0.036, 0.03); d = smin(d, ell(x, y - 1.43, z - 0.115, 0.1, 0.075, 0.05), 0.03); // hood
  d = smin(d, rbox(x, y - 1.06, z + 0.118, 0.105 - Math.max(0, y - 1.06) * 0.5, 0.07, 0.014, 0.012), 0.012); // pocket
  d = Math.max(d, 0.905 - y); d = Math.max(d, -(Math.hypot(x, z - 0.004) - 0.062 + Math.max(0, 1.44 - y) * 2));
  const el = Math.exp(-(Math.pow(ax - 0.375, 2) + Math.pow(y - 1.2, 2)) * 60), w = Math.exp(-Math.pow((y - 0.98) / 0.07, 2)), pit = Math.exp(-(Math.pow(ax - 0.17, 2) + Math.pow(y - 1.3, 2)) * 50);
  return (d + wr(ax, y, z) * 0.0055 * (el + w * 0.9 + pit * 0.7 + 0.12)) * 0.85;
};
const pants = (x, y, z) => {
  const ax = Math.abs(x); let d = smin(ell(x, y - 0.935, z, 0.168, 0.1, 0.128), ell(ax - 0.06, y - 0.88, z - 0.035, 0.1, 0.09, 0.095), 0.06);
  let l = cap(ax, y, z, [0.092, 0.88, 0.005], J[14], 0.098, 0.077); l = smin(l, cap(ax, y, z, J[14], [0.145, 0.135, 0.022], 0.075, 0.079), 0.04); l = Math.max(l, 0.075 - y);
  d = smin(d, l, 0.05); d = smin(d, rbox(ax - 0.185, y - 0.62, z - 0.01, 0.018, 0.07, 0.05, 0.015), 0.02); d = Math.max(d, y - 1.0);
  const k = Math.exp(-Math.pow((y - 0.5) / 0.09, 2)), a = Math.exp(-Math.pow((y - 0.17) / 0.1, 2)), c = Math.exp(-Math.pow((y - 0.84) / 0.06, 2)); return (d + wr(ax, y * 0.9, z) * 0.0075 * (k * 0.8 + a * 1.25 + c * 0.6 + 0.1)) * 0.85;
};
// shoe in its own frame: toe along -z, sole at y=0
const shoeT = (f) => (x, y, z) => { const ax = Math.abs(x) - 0.157, a = 0.15, X = ax * Math.cos(a) + z * Math.sin(a), Z = -ax * Math.sin(a) + z * Math.cos(a); return f(X, y, Z + 0.045); };
const foot2 = (x, z, g) => { const w = 0.046 + 0.008 * Math.sin((z + 0.02) * -14) - Math.max(0, z - 0.06) * 0.12; return Math.hypot(Math.max(0, Math.abs(x) - w + 0.036), Math.max(0, Math.abs(z) - 0.143 + 0.036)) - 0.036 - g; };
const sole = shoeT((x, y, z) => smax(foot2(x, z, 0.004), Math.abs(y - 0.015 - Math.max(0, -z - 0.09) * 0.08) - 0.0155, 0.008));
const upper = shoeT((x, y, z) => { const h = 0.058 + 0.052 / (1 + Math.exp(-(z + 0.015) * 45)); let d = smax(foot2(x * 1.04, z, -0.002), y - h - 0.02 * Math.cos(x * 30) + 0.012, 0.045); d = smax(d, 0.022 - y, 0.004); d = smin(d, rbox(x, y - 0.085 + z * -0.35, z + 0.018, 0.021, 0.012, 0.05, 0.01), 0.012); d += 0.0022 * Math.sin(z * 210) * Math.exp(-(x * x) * 3500) * (z < 0.02 && z > -0.075 ? 1 : 0); return d; });
const hands = (x, y, z) => {
  const ax = Math.abs(x), w = J[8], d = [0.69, -0.71, -0.12], f = (a, s, t) => [w[0] + d[0] * a + s * 0.71 * 0.2 + t * 0.6, w[1] + d[1] * a + s * 0.7 * 0.2 + t * 0.55, w[2] + d[2] * a + s];
  let r = cap(ax, y, z, f(-0.03, 0, 0), f(0.03, 0, 0), 0.026, 0.028); r = smin(r, cap(ax, y, z, f(0.045, -0.018, 0), f(0.07, 0.02, 0), 0.02, 0.019), 0.03);
  for (let i = 0; i < 4; i++) { const s = -0.03 + i * 0.019, L = [0.128, 0.142, 0.136, 0.118][i]; const m = f(L - 0.03, s, 0.004), e = f(L, s * 0.95, 0.02); r = smin(r, smin(cap(ax, y, z, f(0.07, s, 0), m, 0.0105, 0.0095), cap(ax, y, z, m, e, 0.0095, 0.008), 0.004), 0.008); }
  return smin(r, smin(cap(ax, y, z, f(0.02, -0.022, 0), f(0.062, -0.052, 0.008), 0.014, 0.0105), cap(ax, y, z, f(0.062, -0.052, 0.008), f(0.09, -0.056, 0.014), 0.0105, 0.009), 0.005), 0.012);
};
const head = (x, y0, z) => {
  const y = y0 - 1.655, ax = Math.abs(x); let d = smin(ell(x, y - 0.03, z - 0.012, 0.077, 0.098, 0.097), ell(x, y + 0.045, z + 0.028, 0.055, 0.066, 0.066), 0.05); d = smin(d, ell(x, y + 0.092, z + 0.066, 0.024, 0.018, 0.02), 0.035);
  d = smin(d, cap(x, y, z, [0, -0.06, 0.02], [0, -0.23, 0.028], 0.052, 0.058), 0.04); d = smax(d, -ell(ax - 0.031, y + 0.001, z + 0.098, 0.02, 0.013, 0.018), 0.018); d = smin(d, cap(ax, y, z, [0.008, 0.022, -0.086], [0.046, 0.02, -0.07], 0.009, 0.008), 0.018);
  d = smin(d, cap(x, y, z, [0, 0.006, -0.088], [0, -0.032, -0.107], 0.0085, 0.0125), 0.014); d = smin(d, ell(ax - 0.012, y + 0.036, z + 0.094, 0.0085, 0.0075, 0.01), 0.008); d = smin(d, ell(x, y + 0.061, z + 0.087, 0.022, 0.006, 0.01), 0.009); d = smin(d, ell(x, y + 0.071, z + 0.085, 0.018, 0.0065, 0.01), 0.007); d = smax(d, -ell(x, y + 0.0655, z + 0.097, 0.021, 0.0014, 0.01), 0.004);
  const e = smax(ell(ax - 0.083, y + 0.008, z - 0.012, 0.011, 0.031, 0.02), -ell(ax - 0.092, y + 0.005, z - 0.004, 0.007, 0.018, 0.011), 0.006); return smin(d, e, 0.01);
};
const beanie = (x, y0, z) => { const y = y0 - 1.655; let d = smin(ell(x, y - 0.045, z - 0.018, 0.09, 0.115, 0.112), ell(x, y - 0.12, z - 0.05, 0.06, 0.05, 0.065), 0.05); d = Math.max(d, 0.04 - y - z * 0.16); const c = y - 0.056 + z * 0.16; d = smin(d, smax(Math.abs(ell(x, y - 0.045, z - 0.018, 0.093, 0.12, 0.115)) - 0.0065, Math.abs(c) - 0.02, 0.006), 0.004); const a = Math.atan2(x, z - 0.018); return (d + 0.0015 * Math.sin(a * 46)) * 0.8; };
const capHat = (x, y0, z) => { const y = y0 - 1.655; let d = smax(ell(x, y - 0.04, z - 0.014, 0.088, 0.108, 0.108), 0.038 - y - z * 0.05, 0.004); const b = Math.max(Math.hypot(x * 0.95, z - 0.10) - 0.088, Math.abs(y - 0.043 + 0.9 * x * x + (z - 0.1) * 0.22) - 0.0035); d = Math.min(d, Math.max(b, 0.085 - z)); const a = Math.atan2(x, z - 0.014); return (d - 0.0008 * Math.pow(Math.abs(Math.cos(a * 3)), 24)) * 0.8; };
const hair = (x, y0, z) => { const y = y0 - 1.655; let d = ell(x, y - 0.036, z - 0.02, 0.09, 0.106, 0.108); d = smin(d, ell(x, y + 0.03, z - 0.062, 0.073, 0.075, 0.055), 0.04); d = smax(d, -(z + 0.052 + y * 0.45 - 0.058 + (Math.abs(x) > 0.055 ? 0.012 : 0)) * 1, 0.012); d = Math.max(d, -(y + 0.095)); return (d + 0.0045 * Math.sin(x * 95 + Math.sin(y * 24) * 1.7) + 0.003 * Math.sin(z * 80 + y * 66)) * 0.7; };
const helmet = (x, y0, z) => { const y = y0 - 1.655; let d = smax(ell(x, y - 0.042, z - 0.014, 0.102, 0.118, 0.12), 0.022 - y - z * 0.12, 0.012); for (const [a, b] of [[-0.035, -0.02], [0.035, -0.02], [0, 0.05], [-0.04, 0.07], [0.04, 0.07]]) d = smax(d, -Math.max(cap(x, y, z, [a, 0.12, b], [a, 0.2, b + 0.03], 0.012, 0.012), -1), 0.006); return d * 0.85; };

// part index -> palette slot
const PART = { top: 0, pants: 1, upper: 2, sole: 3, skin: 4, hat: 5, hair: 6 };
const masks = { torso: [0, 1, 2, 4, 5, 7, 8], legs: [0, 1, 10, 11, 13, 14], foot: [12, 15], hand: [6, 9], head: [2, 3], hat: [3] };
const mid = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const SEG = [[mid(J[0], J[1], -0.1), mid(J[0], J[1], 0.3)], [mid(J[0], J[1], 0.42), mid(J[0], J[1], 0.75)], [mid(J[0], J[1], 0.82), J[1]], [mid(J[1], J[2], 0.55), [0, 1.8, 0]], [J[3], J[4]], [J[4], J[5]], [J[5], [-0.65, 0.92, -0.02]], [J[6], J[7]], [J[7], J[8]], [J[8], [0.65, 0.92, -0.02]], [J[9], J[10]], [J[10], J[11]], [J[11], J[12]], [J[13], J[14]], [J[14], J[15]], [J[15], J[16]]];
function skinWeights(x, y, z, mask, out) {
  let list = []; for (const b of mask) { if (b >= 10 && (b < 13 ? x > 0.015 : x < -0.015)) continue; const d = Math.max(0.001, cap(x, y, z, SEG[b][0], SEG[b][1], 0, 0)); const arm = b >= 4 && b < 10; list.push([b, Math.pow(d + (arm && Math.abs(x) < 0.19 ? 0.07 : 0), -5)]); }
  list.sort((a, b) => b[1] - a[1]); list = list.slice(0, 4); const s = list.reduce((q, l) => q + l[1], 0); for (let i = 0; i < 4; i++) { out.i.push(list[i]?.[0] ?? 0); out.w.push((list[i]?.[1] ?? 0) / s); }
}

export const LOOKS = {
  top: [['Coral hoodie', 0xd9583c], ['Sea hoodie', 0x2a7a80], ['Oat hoodie', 0xe3d5bb], ['Washed black', 0x2a2c30], ['Mustard', 0xd9a02f], ['Lilac', 0xa594c9]],
  pants: [['Khaki', 0xa58a62], ['Raw denim', 0x2f4460], ['Black work pants', 0x232426], ['Olive', 0x5a6040], ['Stone', 0xcdc3ae], ['Brick cord', 0x8a4332]],
  shoes: [['Gum suede', 0x34383e, 0xb98a56], ['Classic white', 0xe9e6df, 0xf2efe8], ['Burgundy', 0x6e2430, 0xefe8da], ['Teal suede', 0x2b6f74, 0xf0eadc]],
  hat: [['Beanie', 'beanie', 0x23484e], ['Coral beanie', 'beanie', 0xd9583c], ['Backwards cap', 'cap', 0x24344a], ['Helmet', 'helmet', 0xeee6d4], ['No hat', 'none', 0]],
  skin: [['1', 0xf0c8a8], ['2', 0xd9a27c], ['3', 0xb07a52], ['4', 0x8a5a3a], ['5', 0x5e3b27]],
  hair: [['Black', 0x17120f], ['Brown', 0x4a2f1c], ['Blond', 0xc29a5a], ['Red', 0x8c3b1c], ['Bleached', 0xe9dcb8]],
  deck: [['Sunset swell', 0], ['Checker reef', 1], ['Gull', 2], ['Tide lines', 3], ['Kickback', 4], ['Bare maple', 5], ['Your brand', 6]],
  wheels: [['Bone', 0xefe9da], ['Coral', 0xe2694f], ['Mint', 0x9fd8c4], ['Yellow', 0xf0c040]],
};
export const DEFAULT_LOOK = { top: 0, pants: 0, shoes: 0, hat: 0, skin: 1, hair: 1, deck: 0, wheels: 0 };

export class Human {
  build(k) {
    const groups = {}, A = { p: [], n: [], part: [], i: [], w: [], idx: [] };
    const add = (name, f, lo, hi, res, part, mask) => { const r = nets(f, lo, hi, res * k), b = A.p.length / 3, s0 = A.idx.length; for (const v of r.pos) A.p.push(v); for (const v of r.nor) A.n.push(v); for (let i = 0; i < r.pos.length; i += 3) { A.part.push(part); skinWeights(r.pos[i], r.pos[i + 1], r.pos[i + 2], masks[mask], A); } for (const v of r.idx) A.idx.push(v + b); groups[name] = [s0, A.idx.length - s0]; };
    add('top', top, [-0.66, 0.86, -0.2], [0.66, 1.58, 0.24], 0.0155, PART.top, 'torso'); add('pants', pants, [-0.27, 0.05, -0.2], [0.27, 1.04, 0.2], 0.0145, PART.pants, 'legs');
    add('sole', sole, [-0.26, -0.02, -0.24], [0.26, 0.06, 0.16], 0.008, PART.sole, 'foot'); add('upper', upper, [-0.26, 0, -0.24], [0.26, 0.16, 0.16], 0.0085, PART.upper, 'foot');
    add('hands', hands, [-0.72, 0.85, -0.1], [0.72, 1.07, 0.08], 0.0072, PART.skin, 'hand'); add('head', head, [-0.12, 1.4, -0.15], [0.12, 1.8, 0.14], 0.0072, PART.skin, 'head');
    const base = A.idx.length; add('beanie', beanie, [-0.13, 1.64, -0.14], [0.13, 1.86, 0.17], 0.0066, PART.hat, 'hat'); add('cap', capHat, [-0.12, 1.66, -0.13], [0.12, 1.83, 0.23], 0.0066, PART.hat, 'hat'); add('helmet', helmet, [-0.14, 1.62, -0.14], [0.14, 1.85, 0.17], 0.0075, PART.hat, 'hat'); add('hair', hair, [-0.13, 1.52, -0.14], [0.13, 1.82, 0.17], 0.0075, PART.hair, 'hat');
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(A.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(A.n, 3)); g.setAttribute('apart', new THREE.Float32BufferAttribute(A.part, 1)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(A.i, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(A.w, 4)); g.setIndex(A.idx); return { g, base, groups, full: new Uint32Array(A.idx) };
  }
  // the cloth and skin material, one per palette
  static material(pal, hi, logo = 1) {
    return patch(hi ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.9, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new THREE.Color(0.35, 0.33, 0.3) }) : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), { key: 'human', uniforms: { uPal: { value: pal }, uLogo: { value: logo } }, vert: 'attribute float apart; varying float vPt; varying vec3 vBP;', vertMain: 'vPt = apart; vBP = position;', frag: `uniform float uLogo; uniform vec3 uPal[7]; varying float vPt; varying vec3 vBP; ${noiseGLSL}
      // creases: drapes down the body, rings that gather at elbows, knees, cuffs and waist
      float foldH(vec3 p, int k){ float n = vnt(p.xy * 9. + p.z * 7.), a; if (k == 0) { float arm = smoothstep(.17, .24, abs(p.x)); float d = vnt(vec2(p.x * 26. + p.z * 20. + n * 1.4, p.y * 5.5)); float r = vnt(vec2(abs(p.x) * 34. + n * 2.6, p.y * 9. + p.z * 11.)); float w = smoothstep(1.14, .98, p.y); float b = vnt(vec2(p.y * 40. + n * 2., (p.x + p.z) * 7.)); a = mix(mix(d, b, w * .7), r, arm); }
        else { float l = vnt(vec2((p.x + p.z) * 22. + n, p.y * 4.)), r = vnt(vec2(p.y * 34. + n * 2.6, (p.x - p.z) * 8.)); float g = max(smoothstep(.12, .02, abs(p.y - .50)), max(smoothstep(.24, .10, p.y), smoothstep(.10, .02, abs(p.y - .84)))); a = mix(l, r, .25 + .7 * g); }
        return smoothstep(.15, .85, a); }`,
      map: /* glsl */`int pt = int(vPt + .5); vec3 pc = uPal[pt]; float rg = .92; float cdH = length(vWP - cameraPosition); float near = smoothstep(7., 1.5, cdH);
        if (pt == 0) { pc *= .93 + .1 * vnt(vBP.xy * 40.); float rib = step(vBP.y, .955) + step(.50, abs(vBP.x)) * step(abs(vBP.x) * .7 - vBP.y, -.62); pc *= 1. - .16 * near * clamp(rib, 0., 1.) * (.5 + .5 * sin((vBP.x + vBP.z) * 700.) * smoothstep(1.6, .5, fwidth((vBP.x + vBP.z) * 700.))); vec2 lg = vec2(vBP.x, vBP.y - 1.30); if (vBP.z < -.05 && abs(lg.x) < .085 && abs(lg.y) < .026 && uLogo > .5) { float wv = abs(lg.y - .010 * sin(lg.x * 74.)); pc = mix(pc, vec3(.93, .88, .78), smoothstep(.0062, .0038, wv)); } if (vBP.z > .06 && uLogo > .5) { vec2 q = vBP.xy - vec2(0., 1.22); float wv = 1.; for (int i = 0; i < 3; i++) wv = min(wv, abs(q.y + float(i) * .036 - .036 - .013 * sin(q.x * 52. + float(i) * .9))); float pr = smoothstep(.0100, .0080, wv) * smoothstep(.108, .105, abs(q.x)); pc = mix(pc, vec3(.93, .88, .78), pr * .93); } }
        else if (pt == 1) { float wv = (vBP.x * 1.2 + vBP.y) * 900., tw = sin(wv) * smoothstep(1.6, .5, fwidth(wv)); pc *= .94 + .07 * tw * near + .14 * (vnt(vBP.xy * 22.) - .5); pc *= mix(1., 1.18, smoothstep(.10, .0, length(vec2(abs(vBP.x) - .125, (vBP.y - .53) * .6))) * .5); float seam = smoothstep(.003, .001, abs(vBP.z - .002)) * step(.05, abs(vBP.x)); pc *= 1. - .35 * seam * near; }
        else if (pt == 2) { rg = .85; pc *= .9 + .2 * vnt(vBP.xz * 90.); float str = smoothstep(.0045, .003, abs(vBP.y - .042 - .25 * abs(vBP.z + .02))) * step(-.09, vBP.z) * step(vBP.z, .07); pc = mix(pc, vec3(.9, .87, .8), str); }
        else if (pt == 3) { rg = .7; pc *= .93; pc = mix(pc, pc * .55, smoothstep(.0015, .0005, abs(vBP.y - .020))); }
        else if (pt == 4) { rg = .52; if (vBP.y > 1.5) { vec3 h = vBP - vec3(0., 1.655, 0.); float ax = abs(h.x); float ear = smoothstep(.030, .024, length(h.yz - vec2(-.006, .012))) * smoothstep(.070, .076, ax); float cut = smoothstep(-.004, .008, h.z - .016 + (h.y + .02) * -.35 * step(h.y, .03) + .03 * smoothstep(.0, .05, h.y)) * smoothstep(-.092, -.080, h.y) * (1. - ear); pc = mix(pc, uPal[6] * .8 + pc * .12, cut * .88); rg = mix(rg, .85, cut); if (h.z < -.03) { float lh = .0105 * sqrt(max(0., 1. - ax * ax / .00053)); float lip = smoothstep(lh, lh - .004, abs(h.y + .066)) * step(ax, .023); pc = mix(pc, pc * vec3(.86, .62, .60), lip * .7); pc *= 1. - .55 * smoothstep(.0022, .0006, abs(h.y + .0655)) * smoothstep(.022, .014, ax); float brow = smoothstep(.0065, .003, abs(h.y - .025 + pow(max(ax - .03, 0.), 2.) * 9.)) * smoothstep(.010, .016, ax) * smoothstep(.054, .046, ax); pc = mix(pc, uPal[6] * .7, brow * .9); vec2 ev = vec2(ax - .031, h.y + .001); float ew = smoothstep(1.06, .92, length(ev / vec2(.0136, .0062))) * smoothstep(.0044, .0032, ev.y + ev.x * .10); vec3 ec = mix(vec3(.62, .58, .54), vec3(.13, .085, .05), smoothstep(.0066, .0056, length(ev))); ec = mix(ec, vec3(.01), smoothstep(.0032, .0025, length(ev))); pc = mix(pc, vec3(.05, .03, .025), smoothstep(1.35, 1.05, length((ev - vec2(0., .0004)) / vec2(.0146, .0066))) * .75); pc = mix(pc, ec, ew); rg = mix(rg, .12, ew); pc *= 1. + vec3(.10, -.02, -.02) * smoothstep(.03, .0, length(vec2(ax - .042, h.y + .034))); } } }
        else if (pt == 5) { rg = .9; pc *= .95; } else { rg = .55; pc *= .75 + .5 * vnt(vec2(vBP.x * 260., vBP.y * 30.)); }
        if (pt < 2 && cdH < 14.) pc *= .80 + .36 * foldH(vBP, pt); diffuseColor.rgb = pc;`,
      normal: /* glsl */`{ int pn = int(vPt + .5); if (pn < 2) { float dc = length(vWP - cameraPosition); if (dc < 7. && uLite < .5) { float ka = .011 * smoothstep(7., 4.5, dc), fh = foldH(vBP, pn), fx = foldH(vBP + dFdx(vBP), pn) - fh, fy = foldH(vBP + dFdy(vBP), pn) - fh; vec3 sx = dFdx(vViewPosition) * -1., sy = dFdy(vViewPosition) * -1., R1 = cross(sy, normal), R2 = cross(normal, sx); float dt = dot(sx, R1); vec3 gr = sign(dt) * ka * (fx * R1 + fy * R2); normal = normalize(abs(dt) * normal - clamp(gr, -abs(dt) * 1.2, abs(dt) * 1.2)); } } }`, rough: 'float roughnessFactor = rg; float metalnessFactor = 0.;' });
  }
  constructor(hq, hi) {
    this.lods = [this.build(hi ? 1.15 : hq ? 1.75 : 2), this.build(2.3), this.build(3.1)]; const g = this.lods[0].g; // the second is only for the shadow
    this.pal = Array.from({ length: 7 }, () => new THREE.Color());
    this.mat = Human.material(this.pal, hi);
    this.bones = []; const inv = [], bj = new Float32Array(BIND.flat()), bh = new Float32Array(BHINT.flat()); this.inv = inv; for (let i = 0; i < NB; i++) { const b = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; this.bones.push(b); inv.push(boneMatrix(i, bj, bh, new THREE.Matrix4()).clone().invert()); }
    this.mesh = new THREE.SkinnedMesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.bindMode = 'detached'; this.mesh.bind(new THREE.Skeleton(this.bones, inv), new THREE.Matrix4()); this.mesh.matrixAutoUpdate = false;
    const sh = this.shade = new THREE.SkinnedMesh(this.lods[hi ? 1 : 2].g, this.mat); sh.frustumCulled = false; sh.bindMode = 'detached'; sh.bind(this.mesh.skeleton, new THREE.Matrix4()); sh.matrixAutoUpdate = false; sh.layers.set(2); this.hat('beanie');
  }
  hat(kind) { // draw a compact index for the chosen headwear
    for (const { g, base, groups, full } of this.lods) { const R = [[0, base]]; if (kind !== 'none') R.push(groups[kind]); if (kind === 'none' || kind === 'cap') R.push(groups.hair); const out = new Uint32Array(R.reduce((a, r) => a + r[1], 0)); let k = 0; for (const [s, c] of R) { out.set(full.subarray(s, s + c), k); k += c; } g.setIndex(new THREE.BufferAttribute(out, 1)); }
  }
  look(l) { const P = this.pal, s = (i, h) => P[i].set(h); s(0, LOOKS.top[l.top][1]); s(1, LOOKS.pants[l.pants][1]); s(2, LOOKS.shoes[l.shoes][1]); s(3, LOOKS.shoes[l.shoes][2]); s(4, LOOKS.skin[l.skin][1]); s(5, LOOKS.hat[l.hat][2] || 0); s(6, LOOKS.hair[l.hair][1]); this.hat(LOOKS.hat[l.hat][1]); }
  pose(Jt, H) { for (let i = 0; i < NB; i++) boneMatrix(i, Jt, H, this.bones[i].matrixWorld); }
}

// Everyone else: the light mesh with its own palette and bones
export class Person {
  constructor(H, c, hat) {
    const { g, base, groups, full } = H.lods[2], G = new THREE.BufferGeometry(); for (const k in g.attributes) G.setAttribute(k, g.attributes[k]); const R = [[0, base]]; if (hat !== 'none') R.push(groups[hat]); if (hat === 'none' || hat === 'cap') R.push(groups.hair); const ix = new Uint32Array(R.reduce((a, r) => a + r[1], 0)); let k = 0; for (const [s, n] of R) { ix.set(full.subarray(s, s + n), k); k += n; } G.setIndex(new THREE.BufferAttribute(ix, 1));
    const pal = ['top', 'pants', 'shoes', 'sole', 'skin', 'hat', 'hair'].map((q) => new THREE.Color(c[q])); this.bones = H.inv.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; return b; }); const m = this.mesh = new THREE.SkinnedMesh(G, Human.material(pal, false, 0)); m.frustumCulled = false; m.bindMode = 'detached'; m.bind(new THREE.Skeleton(this.bones, H.inv), new THREE.Matrix4()); m.matrixAutoUpdate = false;
  }
  pose(p) { for (let i = 0; i < NB; i++) boneMatrix(i, p.J, p.H, this.bones[i].matrixWorld); }
}

// ---------- the board ----------
export class Board {
  constructor() {
    const root = this.root = new THREE.Group(); root.matrixAutoUpdate = true; const L = 0.81, W = 0.206, nx = 12, nz = 56, T = 0.0115, y0 = 0.094;
    const at = (u, v) => { // u across -1..1, v along -1..1
      const z = v * L / 2, k = Math.max(0, Math.abs(z) - 0.235), kick = k < 0.05 ? k * k * 3.4 : 0.0085 + (k - 0.05) * 0.36, e = Math.max(0, Math.abs(z) - (L / 2 - W * 0.5)) / (W * 0.5), hw = W / 2 * Math.sqrt(Math.max(0, 1 - Math.pow(e, 2.3))) * (1 - 0.03 * Math.cos(z * 6)), x = u * hw; return [x, y0 + kick + 0.011 * u * u * (1 - Math.min(1, k * 8)), z];
    };
    const mk = (off, flip, mat) => { const p = [], uv = [], ix = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, v = Math.sin((j / nz - 0.5) * Math.PI * 0.94) / Math.sin(Math.PI * 0.47), q = at(u, v); p.push(q[0], q[1] + off, q[2]); uv.push(q[0] / W + 0.5, 0.5 - q[2] / L); } for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; flip ? ix.push(a, b, c, b, d, c) : ix.push(a, c, b, b, c, d); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return new THREE.Mesh(g, mat); };
    const grip = patch(new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.97 }), { key: 'grip', frag: noiseGLSL, map: 'diffuseColor.rgb *= .6 + .9 * h12(floor(vWP.xz * 900.));' });
    this.art = new THREE.CanvasTexture(document.createElement('canvas')); this.art.colorSpace = THREE.SRGBColorSpace; this.art.anisotropy = 8;
    const wood = patch(new THREE.MeshPhysicalMaterial({ map: this.art, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.25 }), { key: 'art' }), ply = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), { key: 'plainvc' });
    root.add(mk(T / 2, false, grip), mk(-T / 2, true, wood));
    { const p = [], c = [], ix = [], ring = [], C = [[0.78, 0.62, 0.42], [0.86, 0.35, 0.24], [0.8, 0.66, 0.46], [0.18, 0.5, 0.53], [0.8, 0.66, 0.46]]; for (let j = 0; j <= nz; j++) ring.push([1, j]); for (let i = nx - 1; i >= 0; i--) ring.push([i / nx * 2 - 1, nz]); for (let j = nz - 1; j >= 0; j--) ring.push([-1, j]); for (let i = 1; i < nx; i++) ring.push([i / nx * 2 - 1, 0]); const m = ring.length; for (let l = 0; l < 5; l++) for (let i = 0; i <= m; i++) { const [u, j] = ring[i % m], v = Math.sin((j / nz - 0.5) * Math.PI * 0.94) / Math.sin(Math.PI * 0.47), q = at(u, v); for (const e of [l, l + 1]) { p.push(q[0], q[1] - T / 2 + T * e / 5, q[2]); c.push(...C[l].map((x) => x * x)); } if (i < m) { const a = (l * (m + 1) + i) * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); root.add(new THREE.Mesh(g, ply)); }
    const metal = patch(new THREE.MeshStandardMaterial({ color: 0xb9bcbf, roughness: 0.32, metalness: 0.85 }), { key: 'plain' }), dark = patch(new THREE.MeshStandardMaterial({ color: 0x35373a, roughness: 0.5, metalness: 0.6 }), { key: 'plain' }), bush = patch(new THREE.MeshStandardMaterial({ color: 0xd9583c, roughness: 0.5 }), { key: 'plain' });
    this.wheelMat = patch(new THREE.MeshPhysicalMaterial({ color: 0xefe9da, roughness: 0.35, clearcoat: 0.3 }), { key: 'paint2' }); this.wheels = []; this.trucks = [];
    const prof = [[0.010, -0.0155], [0.0205, -0.0155], [0.0255, -0.0115], [0.0268, -0.006], [0.0268, 0.006], [0.0255, 0.0115], [0.0205, 0.0155], [0.010, 0.0155]].map((q) => new THREE.Vector2(q[0], q[1])), wg = new THREE.LatheGeometry(prof, 28); wg.rotateZ(Math.PI / 2);
    for (const s of [-1, 1]) {
      const bp = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.008, 0.085), metal); bp.position.set(0, y0 - T / 2 - 0.004, s * 0.2); root.add(bp); const kp = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.026, 12), bush); kp.position.set(0, y0 - 0.026, s * 0.2 - s * 0.004); kp.rotation.x = s * 0.4; root.add(kp);
      for (const x of [-0.021, 0.021]) for (const z of [-0.027, 0.027]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.0016, 8), metal); b.position.set(x, y0 + T / 2 + 0.0008, s * 0.2 + z); root.add(b); }
      const tr = new THREE.Group(); tr.position.set(0, 0.0268, s * 0.2); const hg = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.138, 12), metal); hg.rotation.z = Math.PI / 2; const hb = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.026, 0.04, 12), metal); hb.position.y = 0.024; hb.scale.z = 0.7; const ax = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.212, 8), dark); ax.rotation.z = Math.PI / 2; tr.add(hg, hb, ax);
      for (const x of [-0.086, 0.086]) { const w = new THREE.Group(); w.position.x = x; const wm = new THREE.Mesh(wg, this.wheelMat), be = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.024, 12), metal); be.rotation.z = Math.PI / 2; const mk2 = new THREE.Mesh(new THREE.BoxGeometry(0.0318, 0.004, 0.014), dark); mk2.position.y = 0.0175; w.add(wm, be, mk2); tr.add(w); this.wheels.push(w); }
      root.add(tr); this.trucks.push(tr);
    }
    root.traverse((o) => { o.layers.enable(2); o.frustumCulled = false; }); this.deck(0);
  }
  deck(k) { const c = this.art.image; c.width = 256; c.height = 1024; const x = c.getContext('2d'); drawDeck(x, k); this.art.needsUpdate = true; this.art.dispose(); }
  copy() { const r = this.root.clone(true); r.traverse((o) => { o.layers.set(0); }); return r; }
  roll(d, lean) { for (const w of this.wheels) w.rotation.x -= d / 0.0268; this.trucks[0].rotation.y = -lean * 0.35; this.trucks[1].rotation.y = lean * 0.35; }
}
export const BRAND = { text: 'SEAWALL', bg: '#17333a', ink: '#ffd034' }; // the player's own board company
export function drawDeck(x, k, W = 256, H = 1024) {
  const F = '900 150px "Saira Stencil One","Arial Black",Impact,sans-serif'; x.save(); x.scale(W / 256, H / 1024); const f = (c, ...r) => { x.fillStyle = c; x.fillRect(...r); };
  if (k === 0) { const g = x.createLinearGradient(0, 0, 0, 1024); g.addColorStop(0, '#f3c04e'); g.addColorStop(0.5, '#ec6a4b'); g.addColorStop(1, '#a43468'); x.fillStyle = g; x.fillRect(0, 0, 256, 1024); x.fillStyle = '#ffe9bd'; x.beginPath(); x.arc(128, 380, 92, 0, 7); x.fill(); ['#1d7f8a', '#15616f', '#0e4656'].forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, 1024); for (let a = 0; a <= 256; a += 6) x.lineTo(a, 560 + i * 130 + Math.sin(a * 0.03 + i * 2) * 36); x.lineTo(256, 1024); x.fill(); x.strokeStyle = '#f8efd9'; x.lineWidth = 7; x.stroke(); }); }
  else if (k === 1) { f('#f3ead8', 0, 0, 256, 1024); for (let j = 0; j < 32; j++) for (let i = 0; i < 8; i++) if ((i + j) % 2) f(j % 8 < 4 ? '#2a7a80' : '#17333a', i * 32 + Math.sin(j * 0.55) * 12, j * 32, 32, 32); }
  else if (k === 2) { f('#8fc7cf', 0, 0, 256, 1024); x.strokeStyle = '#fff'; x.lineWidth = 16; x.lineCap = 'round'; for (let i = 0; i < 9; i++) { const a = 60 + (i * 83) % 150, b = 80 + i * 108, s = 34 + (i * 17) % 26; x.beginPath(); x.arc(a - s, b + s * 0.4, s, -2.5, -0.35); x.stroke(); x.beginPath(); x.arc(a + s, b + s * 0.4, s, -2.8, -0.65); x.stroke(); } }
  else if (k === 3) { f('#17333a', 0, 0, 256, 1024); ['#e2694f', '#f0b64e', '#9fd8c4', '#f3ead8'].forEach((c, i) => { x.strokeStyle = c; x.lineWidth = 15; for (let q = 0; q < 3; q++) { x.beginPath(); for (let a = 0; a <= 1024; a += 8) x.lineTo(40 + i * 56 + Math.sin(a * 0.009 + i * 0.6 + q * 0.2) * 40, a); x.stroke(); } }); }
  else if (k === 4) { f('#d9583c', 0, 0, 256, 1024); x.save(); x.translate(128, 512); x.rotate(-Math.PI / 2); x.font = F; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 26; x.strokeStyle = '#17333a'; x.strokeText('SEAWALL', 0, 6, 860); x.fillStyle = '#f8efd9'; x.fillText('SEAWALL', 0, 6, 860); x.restore(); }
  else if (k === 6) { f(BRAND.bg, 0, 0, 256, 1024); x.strokeStyle = BRAND.ink; x.lineWidth = 12; x.strokeRect(26, 60, 204, 904); x.save(); x.translate(128, 512); x.rotate(-Math.PI / 2); x.font = F; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = BRAND.ink; x.fillText((BRAND.text || 'BRAND').toUpperCase(), 0, 6, 820); x.restore(); }
  else { f('#d8b483', 0, 0, 256, 1024); for (let i = 0; i < 70; i++) { x.strokeStyle = `rgba(120,80,40,${0.05 + (i % 5) * 0.03})`; x.lineWidth = 1 + (i % 3); x.beginPath(); for (let a = 0; a <= 1024; a += 16) x.lineTo(i * 3.8 + Math.sin(a * 0.006 + i * 0.4) * 5, a); x.stroke(); } }
  x.restore();
}
