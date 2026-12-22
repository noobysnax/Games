// Skeleton layout shared by the model builder and the animator.
// Rest pose: standing, arms down, facing +Z, Y up, +X is the fighter's left. Bones only translate at rest.
export const B = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, uaL: 5, faL: 6, hdL: 7, uaR: 8, faR: 9, hdR: 10, thL: 11, shL: 12, ftL: 13, thR: 14, shR: 15, ftR: 16, wpR: 17, wpL: 18 };
export const BASE_BONES = 19;
export const MAX_BONES = 52;
export const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 10, 7];

export function makeRig(b = {}) {
  const o = { leg: 1, torso: 1, arm: 1, sh: 0.185, hipw: 0.095, scale: 1, head: 1, ...b };
  const th = 0.44 * o.leg, sh = 0.42 * o.leg, ft = 0.085, ua = 0.27 * o.arm, fa = 0.25 * o.arm, T = o.torso;
  const hy = th + sh + ft + 0.03;
  const r = [];
  r[0] = [0, hy, 0]; r[1] = [0, hy + 0.1 * T, 0]; r[2] = [0, r[1][1] + 0.16 * T, 0]; r[3] = [0, r[2][1] + 0.23 * T, -0.01]; r[4] = [0, r[3][1] + 0.075, 0.005];
  for (const [i, s] of [[5, 1], [8, -1]]) { r[i] = [s * o.sh, r[2][1] + 0.165 * T, 0]; r[i + 1] = [s * o.sh, r[i][1] - ua, 0]; r[i + 2] = [s * o.sh, r[i][1] - ua - fa, 0]; }
  for (const [i, s] of [[11, 1], [14, -1]]) { r[i] = [s * o.hipw, hy - 0.03, 0]; r[i + 1] = [s * o.hipw, hy - 0.03 - th, 0]; r[i + 2] = [s * o.hipw, hy - 0.03 - th - sh, 0]; }
  r[17] = [r[10][0], r[10][1] - 0.07, 0]; r[18] = [r[7][0], r[7][1] - 0.07, 0];
  return { o, rest: r, parent: PARENT.slice(), th, sh, ft, ua, fa, chains: [], spins: [], n: BASE_BONES };
}
// Hanging chain (hair, scarf, coat tail). at: rest attach point, dir: rest direction. Returns bone ids.
export function addChain(rig, { parent, at, dir = [0, -1, 0], n = 3, seg = 0.12, stiff = 0.2, grav = 1, drag = 0.9, wind = 1, body = true }) {
  const l = Math.hypot(...dir); dir = dir.map(v => v / l);
  const ids = [];
  for (let i = 0; i < n; i++) { const id = rig.n++; ids.push(id); rig.parent[id] = i ? id - 1 : parent; rig.rest[id] = at.map((v, k) => v + dir[k] * seg * i); }
  rig.chains.push({ parent, ids, dir, seg, stiff, grav, drag, wind, body, at });
  return ids;
}
// Bone that rotates by itself around an axis (orrery rings, crowns), optionally bobbing
export function addSpin(rig, { parent, at, axis = 'y', speed = 1, bob = 0, tilt = [0, 0, 0] }) {
  const id = rig.n++; rig.parent[id] = parent; rig.rest[id] = at.slice(); rig.spins.push({ id, parent, at, axis, speed, bob, tilt }); return id;
}
