// The rider: a bevel-edged voxel figure posed every frame with two-bone IK, with springs for weight and a cloth scarf.
// Rig space matches the board: -Z is the nose, +Y is up off the base, +X is the toe edge (regular stance).

import * as THREE from 'three';
import { clamp, lerp, damp, smoothDamp } from './util.js';

/** Boards you unlock with badges. a/b/c: base, accent, detail; j/k: jacket colours; p: pants; h: beanie. */
export const BOARDS = [
  { id: 'ember', name: 'Ember', need: 0, a: '#1c2233', b: '#f08a3c', c: '#f3ede2', art: 'bands', j: 0xf08a3c, k: 0xc9662a, p: 0x27324c, h: 0x2a8f8c },
  { id: 'glacier', name: 'Glacier', need: 4, a: '#dff0fa', b: '#2f7fe0', c: '#0f2a52', art: 'shards', j: 0x2f7fe0, k: 0x1d56a4, p: 0x2b2f3a, h: 0xf2c23c },
  { id: 'larch', name: 'Goldleaf', need: 9, a: '#2c1c14', b: '#f4bb3e', c: '#c6551e', art: 'rings', j: 0xf2c23c, k: 0xc98a1e, p: 0x4a3626, h: 0xb63a2a },
  { id: 'aurora', name: 'Aurora', need: 16, a: '#0b1030', b: '#3df0a0', c: '#9a5cf0', art: 'waves', j: 0x6a4ad0, k: 0x43309a, p: 0x15182c, h: 0x3df0a0 },
  { id: 'whiteout', name: 'Whiteout', need: 26, a: '#f7f9fc', b: '#c3cfdd', c: '#e0452f', art: 'topo', j: 0xf1f4f8, k: 0xc9d4e2, p: 0xdfe6ef, h: 0xe0452f },
  { id: 'crown', name: 'Lantern King', need: 40, a: '#120d08', b: '#ffcf6a', c: '#ff8a2a', art: 'crown', j: 0x1b1712, k: 0xe0a53a, p: 0x1b1712, h: 0xe0a53a },
];
export function drawBoard(ctx, B, W, H) {
  ctx.fillStyle = B.a; ctx.fillRect(0, 0, W, H); const u = W / 64, v = H / 256;
  if (B.art === 'bands') { ctx.fillStyle = B.b; for (const [y, h] of [[40, 10], [54, 4], [186, 26], [218, 6]]) ctx.fillRect(0, y * v, W, h * v); ctx.fillStyle = B.c; ctx.fillRect(0, 60 * v, W, 3 * v); ctx.beginPath(); ctx.arc(32 * u, 128 * v, 15 * u, 0, 7); ctx.fill(); ctx.fillStyle = B.b; ctx.beginPath(); ctx.arc(32 * u, 128 * v, 10 * u, 0, 7); ctx.fill(); }
  else if (B.art === 'shards') { let k = 7; const r = () => ((k = (k * 73 + 41) % 997) / 997); for (let i = 0; i < 26; i++) { ctx.fillStyle = i % 3 ? B.b : B.c; ctx.globalAlpha = 0.35 + r() * 0.6; const x = r() * W, y = r() * H; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.3) * 40 * u, y + r() * 60 * v); ctx.lineTo(x - r() * 24 * u, y + r() * 40 * v); ctx.fill(); } ctx.globalAlpha = 1; }
  else if (B.art === 'rings') { for (let i = 13; i > 0; i--) { ctx.fillStyle = i % 2 ? B.b : B.c; if (i % 3 === 0) ctx.fillStyle = B.a; ctx.beginPath(); ctx.ellipse(32 * u, 150 * v, i * 5 * u, i * 10 * v, 0.12, 0, 7); ctx.fill(); } }
  else if (B.art === 'waves') { for (let i = 0; i < 9; i++) { ctx.strokeStyle = i % 2 ? B.b : B.c; ctx.globalAlpha = 0.9 - i * 0.05; ctx.lineWidth = (6 - i * 0.4) * u; ctx.beginPath(); for (let y = -10; y <= 266; y += 6) ctx.lineTo((10 + i * 6 + 9 * Math.sin(y * 0.032 + i * 0.35)) * u, y * v); ctx.stroke(); } ctx.globalAlpha = 1; }
  else if (B.art === 'topo') { ctx.strokeStyle = B.b; ctx.lineWidth = 1.6 * u; for (let i = 0; i < 12; i++) { ctx.beginPath(); for (let a = 0; a <= 6.4; a += 0.15) { const q = i * 7 + 6 + 3 * Math.sin(a * 3 + i * 0.3); ctx.lineTo((26 + Math.cos(a) * q * 0.8) * u, (96 + Math.sin(a) * q * 1.9) * v); } ctx.stroke(); } ctx.fillStyle = B.c; ctx.fillRect(0, 214 * v, W, 5 * v); }
  else { ctx.fillStyle = B.b; for (let i = 0; i < 5; i++) { const x = (6 + i * 13) * u; ctx.beginPath(); ctx.moveTo(x - 6 * u, 150 * v); ctx.lineTo(x, (i % 2 ? 112 : 92) * v); ctx.lineTo(x + 6 * u, 150 * v); ctx.fill(); } ctx.fillRect(0, 150 * v, W, 12 * v); ctx.fillStyle = B.c; for (let i = 0; i < 4; i++) ctx.fillRect((8 + i * 13.5) * u, 153 * v, 6 * u, 6 * v); ctx.fillStyle = B.b; ctx.fillRect(0, 30 * v, W, 3 * v); ctx.fillRect(0, 220 * v, W, 3 * v); }
}

/** Box with bevelled edges and flat normals: catches light on every edge. */
function bevel(w, h, d, c = 0.02, cy = c) {
  const X = w / 2, Yy = h / 2, Z = d / 2, x = X - c, y = Yy - cy, z = Z - c, pos = [], nor = [], q = (...v) => { const [a, b, e] = v, n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(e, a)).normalize(), mid = new THREE.Vector3(); v.forEach((p) => mid.add(p)); if (n.dot(mid) < 0) { v.reverse(); n.negate(); } for (const i of v.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) { pos.push(v[i].x, v[i].y, v[i].z); nor.push(n.x, n.y, n.z); } }, P = (a, b, e) => new THREE.Vector3(a, b, e);
  for (const s of [-1, 1]) { q(P(s * X, -y, -z), P(s * X, y, -z), P(s * X, y, z), P(s * X, -y, z)); q(P(-x, s * Yy, -z), P(x, s * Yy, -z), P(x, s * Yy, z), P(-x, s * Yy, z)); q(P(-x, -y, s * Z), P(x, -y, s * Z), P(x, y, s * Z), P(-x, y, s * Z));
    for (const t of [-1, 1]) { q(P(s * X, t * y, -z), P(s * X, t * y, z), P(s * x, t * Yy, z), P(s * x, t * Yy, -z)); q(P(s * X, -y, t * z), P(s * X, y, t * z), P(s * x, y, t * Z), P(s * x, -y, t * Z)); q(P(-x, s * Yy, t * z), P(x, s * Yy, t * z), P(x, s * y, t * Z), P(-x, s * y, t * Z)); for (const r of [-1, 1]) q(P(s * X, t * y, r * z), P(s * x, t * Yy, r * z), P(s * x, t * y, r * Z)); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
}
/** Curved twin-tip deck: rockered nose and tail, sidecut waist. */
function boardGeometry(thick, top) {
  const n = 40, L = 0.86, pos = [], nor = [], uv = [], I = [];
  const prof = (t) => { const a = Math.abs(t), tip = Math.max(0, (a - 0.74) / 0.26), w = 0.148 * (1 - 0.13 * Math.cos(a * 1.9)) * Math.sqrt(Math.max(0, 1 - Math.pow(tip, 2.6))), y = 0.013 * Math.cos(a * 2.1) + 0.16 * Math.pow(tip, 1.7); return [w + 0.004, y]; };
  for (let i = 0; i <= n; i++) { const t = (i / n) * 2 - 1, [w, y] = prof(t), z = t * L; for (const s of [-1, 1]) { pos.push(s * w, y + (top ? thick : 0), z); nor.push(0, top ? 1 : -1, 0); uv.push(s * w / 0.32 + 0.5, i / n); } if (i < n) { const v = i * 2; if (top) I.push(v, v + 2, v + 1, v + 2, v + 3, v + 1); else I.push(v, v + 1, v + 2, v + 2, v + 1, v + 3); } }
  if (!top) for (const s of [-1, 1]) { const b = pos.length / 3; for (let i = 0; i <= n; i++) { const t = (i / n) * 2 - 1, [w, y] = prof(t); for (const h of [0, thick]) { pos.push(s * w, y + h, t * L); nor.push(s, 0, 0); uv.push(0, 0); } if (i < n) { const v = b + i * 2; if (s > 0) I.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); else I.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(I); if (top) g.computeVertexNormals(); return g;
}

// where the hand goes for each grab (board space) and how the board tweaks toward it: [pitch, roll, yaw]
const GRAB_POSE = [null,
  { hand: 'back', at: [0.17, 0.05, 0.06], tweak: [0, 0.3, 0] }, { hand: 'front', at: [0.17, 0.05, -0.06], tweak: [0, 0.3, 0.2] },
  { hand: 'front', at: [-0.17, 0.05, -0.08], tweak: [0, -0.35, 0] }, { hand: 'back', at: [-0.17, 0.05, 0.1], tweak: [0, -0.35, -0.2] },
  { hand: 'front', at: [0.02, 0.12, -0.76], tweak: [0.45, 0, 0] }, { hand: 'back', at: [0.02, 0.12, 0.76], tweak: [-0.45, 0, 0] },
  { hand: 'front', at: [-0.17, 0.05, -0.1], tweak: [-0.35, -0.75, 0.5] }, { hand: 'front', at: [0.17, 0.05, -0.3], tweak: [0.3, 0.55, -0.4] }];
const V = () => new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);

export function createRider(gfx) {
  const mat = (color, o = {}, p = { rim: 0.55 }) => gfx.patchMaterial(new THREE.MeshLambertMaterial(Object.assign({ color, emissive: color, emissiveIntensity: 0.10 }, o)), p);
  const M = { jacket: mat(0xffffff), jacket2: mat(0xffffff), pants: mat(0xffffff), boot: mat(0x1b1d24), glove: mat(0x20222b), skin: mat(0xe9b891), beanie: mat(0xffffff), strap: mat(0x15161b), edge: mat(0x8e97a6), base: mat(0xffffff), pack: mat(0x2a2f3d), scarf: mat(0xd8402c, { side: THREE.DoubleSide }), lens: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 0.95, 0.25) }) };
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 512; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; M.deck = mat(0xffffff, { map: tex, emissiveIntensity: 0.03 });
  const root = new THREE.Group(), lean = new THREE.Group(); root.scale.setScalar(1.14); root.add(lean);
  const mk = (g, m, parent = lean) => { const o = new THREE.Mesh(g, m); o.castShadow = true; parent.add(o); return o; }, bx = (w, h, d, m, parent, c, x = 0, y = 0, z = 0) => { const o = mk(bevel(w, h, d, c), m, parent); o.position.set(x, y, z); return o; };

  const board = new THREE.Group(); lean.add(board); mk(boardGeometry(0.02, true), M.deck, board); mk(boardGeometry(0.02, false), M.edge, board);
  for (const s of [-1, 1]) { bx(0.27, 0.03, 0.16, M.strap, board, 0.008, 0, 0.05, s * 0.27); const hb = bx(0.03, 0.2, 0.13, M.strap, board, 0.01, -0.13, 0.17, s * 0.27); hb.rotation.z = -0.16; bx(0.05, 0.05, 0.17, M.jacket2, board, 0.012, 0.07, 0.15, s * 0.27); }
  const seg = (w, m, d = w) => mk(bevel(w, 1, d, 0.024, 0.05), m);
  const thigh = [seg(0.175, M.pants, 0.165), seg(0.175, M.pants, 0.165)], shin = [seg(0.16, M.pants, 0.155), seg(0.16, M.pants, 0.155)], knee = [bx(0.17, 0.15, 0.16, M.pants, lean, 0.04), bx(0.17, 0.15, 0.16, M.pants, lean, 0.04)];
  const foot = [0, 1].map(() => { const g = new THREE.Group(); lean.add(g); bx(0.29, 0.1, 0.13, M.boot, g, 0.025, 0.03, 0, 0); bx(0.16, 0.16, 0.135, M.boot, g, 0.025, -0.035, 0.09, 0); return g; });
  const upper = [seg(0.135, M.jacket), seg(0.135, M.jacket)], fore = [seg(0.12, M.jacket), seg(0.12, M.jacket)], cuff = [bx(0.135, 0.05, 0.135, M.jacket2, lean, 0.012), bx(0.135, 0.05, 0.135, M.jacket2, lean, 0.012)];
  const hand = [0, 1].map(() => { const g = new THREE.Group(); lean.add(g); bx(0.115, 0.13, 0.095, M.glove, g, 0.028); bx(0.04, 0.075, 0.05, M.glove, g, 0.012, 0.06, -0.01, 0.045); return g; });
  const torso = new THREE.Group(); lean.add(torso);
  bx(0.265, 0.17, 0.4, M.pants, torso, 0.04, 0, 0.02, 0); bx(0.29, 0.2, 0.44, M.jacket2, torso, 0.035, 0, 0.13, 0); bx(0.285, 0.33, 0.46, M.jacket, torso, 0.05, 0, 0.365, 0); bx(0.012, 0.42, 0.03, M.jacket2, torso, 0.004, 0.144, 0.31, 0); bx(0.012, 0.09, 0.12, M.jacket2, torso, 0.004, 0.144, 0.42, 0.12);
  bx(0.12, 0.34, 0.3, M.pack, torso, 0.04, -0.19, 0.33, 0); bx(0.05, 0.12, 0.2, M.jacket2, torso, 0.015, -0.26, 0.28, 0); bx(0.2, 0.09, 0.27, M.jacket, torso, 0.03, -0.06, 0.54, 0); const neck = bx(0.2, 0.1, 0.22, M.scarf, torso, 0.03, 0.01, 0.56, 0);
  const head = new THREE.Group(); torso.add(head); head.position.y = 0.6;
  bx(0.25, 0.26, 0.25, M.skin, head, 0.045, 0, 0.13, 0); bx(0.285, 0.1, 0.285, M.beanie, head, 0.03, 0, 0.235, 0); bx(0.25, 0.1, 0.25, M.beanie, head, 0.045, -0.005, 0.315, 0); bx(0.09, 0.09, 0.09, M.base, head, 0.028, -0.01, 0.395, 0);
  bx(0.275, 0.055, 0.275, M.strap, head, 0.015, 0, 0.165, 0); bx(0.045, 0.11, 0.235, M.base, head, 0.018, 0.128, 0.16, 0); mk(bevel(0.03, 0.08, 0.2, 0.012), M.lens, head).position.set(0.145, 0.16, 0);

  /* scarf tail: a short verlet chain blown back by your own speed */
  const SN = 8, sp = Array.from({ length: SN }, () => ({ p: V(), o: V() })), sg = new THREE.BufferGeometry(), sPos = new Float32Array(SN * 6), sI = []; for (let i = 0; i < SN - 1; i++) { const v = i * 2; sI.push(v, v + 2, v + 1, v + 2, v + 3, v + 1); }
  sg.setAttribute('position', new THREE.BufferAttribute(sPos, 3).setUsage(THREE.DynamicDrawUsage)); sg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(SN * 6).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); sg.setIndex(sI); const scarf = new THREE.Mesh(sg, M.scarf); scarf.frustumCulled = false; scarf.castShadow = true;
  let scarfInit = false;

  const LT = 0.44, LS = 0.44, AU = 0.33, AF = 0.31, s = { crouch: 0.2, grab: 0, grabId: 0, air: 0, lean: 0, tw: [0, 0, 0], headYaw: 1.1, crash: 0, wob: 0, sink: 0, sv: { v: 0 }, press: 0, look: 0, sway: 0, wv: { v: 0 } };
  const _a = V(), _b = V(), _d = V(), _p = V(), _t = V(), _pole = V(), _e = new THREE.Euler(), hip = V(), sh = [V(), V()], ft = [V(), V()], hd = V(), kn = V(), el = V(), tmp = V(), _w = V(), _side = V();
  function ik(a, b, l1, l2, pole, mid) {
    _d.subVectors(b, a); let D = _d.length(); const max = (l1 + l2) * 0.999;
    if (D > max) { _d.multiplyScalar(max / D); b.copy(a).add(_d); D = max; } if (D < 1e-4) { mid.copy(a); return; }
    _d.multiplyScalar(1 / D); const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    _p.copy(pole).addScaledVector(_d, -pole.dot(_d)); if (_p.lengthSq() < 1e-6) _p.set(1, 0, 0); _p.normalize(); mid.copy(a).addScaledVector(_d, x).addScaledVector(_p, h);
  }
  function limb(m, a, b) { _d.subVectors(b, a); const l = _d.length() || 1e-4; m.position.copy(a).addScaledVector(_d, 0.5); m.quaternion.setFromUnitVectors(Y, _d.multiplyScalar(1 / l)); m.scale.y = l; }

  function update(r, pos, quat, dt, time) {
    const air = r.mode === 'air', rail = r.mode === 'rail', crash = r.mode === 'crash' || r.mode === 'buried';
    root.position.copy(pos); root.position.y += 0.012; root.quaternion.copy(quat);
    const gp = air && r.grab ? GRAB_POSE[r.grab] : null;
    s.grab = damp(s.grab, gp ? 1 : 0, gp ? 15 : 10, dt); if (gp) s.grabId = r.grab; const g = GRAB_POSE[s.grabId] || GRAB_POSE[1];
    for (let i = 0; i < 3; i++) s.tw[i] = damp(s.tw[i], gp ? gp.tweak[i] : 0, 10, dt);
    s.air = damp(s.air, air ? 1 : 0, 9, dt); s.crash = damp(s.crash, crash ? 1 : 0, 10, dt);
    const near = air ? clamp(1 - r.pred.t / 0.42, 0, 1) : 0;       // reach for the landing
    let crouch = 0.2 + 0.1 * clamp(r.speed / 24, 0, 1) + r.tuck * 0.34 + r.charge * 0.3 + Math.abs(r.lean) * 0.24 + r.brake * 0.15;
    if (air) crouch = (0.34 + s.grab * 0.52 + clamp((Math.abs(r.wFlip) + Math.abs(r.wRoll)) / 6, 0, 1) * 0.36 + r.charge * 0.2) * (1 - near * 0.6);
    if (rail) crouch = 0.42 + r.charge * 0.3; if (crash) crouch = 0.5 + 0.3 * Math.sin(time * 9);
    s.crouch = damp(s.crouch, clamp(crouch, 0, 1), air ? 10 : 13, dt);
    // the body is a sprung mass over the board: landings and rollers push it down, it rebounds a touch
    s.sink = smoothDamp(s.sink, r.compress * 0.62, s.sv, r.compress > s.sink ? 0.05 : 0.17, dt);
    s.lean = damp(s.lean, air || rail ? 0 : r.lean * r.sw, 12, dt); s.wob = damp(s.wob, rail || r.press ? 1 : 0, 6, dt); s.press = r.pressVis;
    lean.rotation.set(0, 0, s.lean + s.wob * Math.sin(time * 7.3) * 0.05); lean.position.set(0, Math.abs(Math.sin(s.lean)) * 0.13, 0);
    _e.set(s.tw[0] - s.press * 0.42, s.tw[2] + (air || rail ? 0 : r.brake * 0.95 * (r.steerSm < -0.1 ? -1 : 1)), s.tw[1], 'YXZ'); board.quaternion.setFromEuler(_e); board.position.set(0, s.grab * 0.06 + Math.abs(s.press) * 0.2, 0);

    const c = clamp(s.crouch + s.sink, 0, 1.08), hipY = lerp(0.84, 0.42, c), hipX = lerp(-0.03, -0.16, c) - s.grab * 0.03;
    s.sway = damp(s.sway, -r.turnRate * 0.05 * r.sw, 6, dt); hip.set(hipX, hipY + Math.abs(s.press) * 0.05, -s.press * 0.22);
    const bend = lerp(0.12, 0.92, c) + s.grab * 0.15, twist = air ? clamp(r.wSpin / 8, -1, 1) * 0.55 : -r.steerSm * 0.24 * r.sw;
    torso.position.copy(hip); torso.rotation.set(s.sway + s.press * 0.2, twist, -bend, 'YZX');
    s.headYaw = damp(s.headYaw, (r.sw > 0 ? 1.15 : -1.15) - twist * 0.6 + (air ? clamp(-r.wSpin * 0.08, -0.5, 0.5) : 0), 8, dt); head.rotation.set(0, s.headYaw, bend * 0.78 - (air ? 0.22 : 0), 'ZYX');
    for (let i = 0; i < 2; i++) {
      const q = i ? 1 : -1; ft[i].set(0.02, 0.15, q * 0.27).applyQuaternion(board.quaternion).add(board.position); _a.set(hipX, hip.y - 0.02, hip.z + q * 0.11); _pole.set(1, 0.15, q * 0.55); _b.copy(ft[i]); ik(_a, _b, LT, LS, _pole, kn); limb(thigh[i], _a, kn); limb(shin[i], kn, _b); knee[i].position.copy(kn); knee[i].quaternion.copy(shin[i].quaternion);
      foot[i].position.set(0.03, 0.115, q * 0.27).applyQuaternion(board.quaternion).add(board.position); foot[i].quaternion.copy(board.quaternion);
    }
    torso.updateMatrix();
    for (let i = 0; i < 2; i++) {
      const q = i ? 1 : -1, front = !i; sh[i].set(0, 0.46, q * 0.27).applyMatrix4(torso.matrix); const sw = Math.sin(time * 2.1 + i * 2.4) * 0.03;
      tmp.set(0.2 + 0.1 * c + s.wob * 0.02 * Math.sin(time * 6 + i), lerp(-0.3, 0.04, Math.max(s.air, s.wob * 0.8)) + sw + (front ? -1 : 1) * s.lean * 0.3 - r.tuck * 0.12 * (1 - s.air) + s.sink * 0.25, q * lerp(0.36, 0.5, Math.max(s.air, s.wob)) - (front ? 0.06 : -0.02) + s.press * 0.1);
      if (s.crash > 0.01) { tmp.x += Math.sin(time * 13 + i * 3) * 0.3 * s.crash; tmp.y += (0.25 + Math.cos(time * 11 + i) * 0.3) * s.crash; }
      _t.copy(sh[i]).add(tmp);
      if (s.grab > 0.001 && (g.hand === 'front') === front) { hd.set(...g.at).applyQuaternion(board.quaternion).add(board.position); _t.lerp(hd, s.grab); } else if (s.grab > 0.001) { _t.y += 0.32 * s.grab; _t.z += q * 0.12 * s.grab; }
      _pole.set(-0.5, -0.6, q * 0.8); ik(sh[i], _t, AU, AF, _pole, el); limb(upper[i], sh[i], el); limb(fore[i], el, _t); hand[i].position.copy(_t); hand[i].quaternion.copy(fore[i].quaternion); cuff[i].position.lerpVectors(el, _t, 0.82); cuff[i].quaternion.copy(fore[i].quaternion);
    }
    // scarf
    root.updateMatrixWorld(true); neck.getWorldPosition(_w);
    if (!scarfInit || sp[0].p.distanceTo(_w) > 5) { sp.forEach((q, i) => { q.p.copy(_w); q.p.y -= i * 0.05; q.o.copy(q.p); }); scarfInit = true; }
    if (dt > 0) {
      const h = Math.min(dt, 0.033), f = 0.9;
      for (let i = 1; i < SN; i++) { const q = sp[i], vx = (q.p.x - q.o.x) * f, vy = (q.p.y - q.o.y) * f, vz = (q.p.z - q.o.z) * f; q.o.copy(q.p); const fl = Math.sin(time * 17 + i * 1.1) * r.speed * 0.9; q.p.x += vx * 0.5 + (Math.cos(r.prevTravelYaw || 0) * fl * 0.3) * h * h * 8; q.p.y += vy * 0.5 - (6 - Math.min(5.4, r.speed * 0.3)) * h * h * 8 + fl * h * h * 3; q.p.z += vz * 0.5; }
      sp[0].p.copy(_w); for (let k = 0; k < 4; k++) for (let i = 1; i < SN; i++) { _d.subVectors(sp[i].p, sp[i - 1].p); const l = _d.length() || 1e-3; sp[i].p.copy(sp[i - 1].p).addScaledVector(_d, 0.1 / l); }
    }
    _side.set(0, 1, 0).applyQuaternion(root.quaternion).multiplyScalar(0.055);
    for (let i = 0; i < SN; i++) { const p = sp[i].p, k = i * 6, t = 1 - i * 0.05; sPos[k] = p.x - _side.x * t; sPos[k + 1] = p.y - _side.y * t; sPos[k + 2] = p.z - _side.z * t; sPos[k + 3] = p.x + _side.x * t; sPos[k + 4] = p.y + _side.y * t; sPos[k + 5] = p.z + _side.z * t; }
    sg.attributes.position.needsUpdate = true;
  }
  function setBoard(B) {
    drawBoard(cv.getContext('2d'), B, 128, 512); tex.needsUpdate = true;
    const set = (m, c) => { m.color.set(c); m.emissive.set(c); }; set(M.jacket, B.j); set(M.jacket2, B.k); set(M.pants, B.p); set(M.beanie, B.h); set(M.base, B.c);
  }
  setBoard(BOARDS[0]);
  return { root, scarf, update, setBoard, snap() { scarfInit = false; } };
}
