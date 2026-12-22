// The park builder: a palette of rideable pieces, a cursor that drops them on whatever is underneath, and codes to share the result.
import * as THREE from 'three';
import { Builder, Prof, L, rgb } from './builder.js';
import { SURF, newHit } from './collide.js';
import { COLORS as C } from './map.js';
const RAD = Math.PI / 180, V3 = THREE.Vector3, clamp = (x, a, b) => x < a ? a : x > b ? b : x, h = newHit(), q1 = new THREE.Quaternion(), UP = new V3(0, 1, 0);
const deg = (h0, R) => Math.acos(Math.max(0, 1 - h0 / R)) / RAD;
const bank = (H, a, R1 = 3, R2 = 2) => { const s = Math.sin(a * RAD), c = 1 - Math.cos(a * RAD), p = new Prof(0, 0, 0).arc(R1, a).line(Math.max(0.05, (H - (R1 + R2) * c) / s)).arc(R2, 0); p.pts.forEach((q) => { q[1] = clamp(q[1], 0, H); }); return p; };
const wood = { layer: L.WOOD, side: L.SLAT };
// each build gets (B, at): at(b, y, a, turn) moves the frame relative to the piece
const stairs = (n, run, rail, hub) => (B, at0) => { const H = n * 0.18, up = bank(H, 24), len = n * run, pl = 5, c = (pl + up.a) / 2, at = (b, y, a, t) => at0(b, y, a + c, t); at(0, 0, -len / 2 - pl / 2); B.box(0, 0, 0, 7, H, pl, { layer: L.GRANITE, side: L.SMOOTH }); at(0, H, -len / 2); B.stairs(7, n, H, run); if (rail) B.bar([[0, 0.64, -1.1], [0, 0.64, 0], [0, 0.64 - H, len], [0, 0.64 - H, len + 1.1]], { tint: C.coral, name: 'Your handrail', ground: (t, i) => i === 0 ? B.oy : i === 1 ? B.oy - H * t : B.oy - H }); if (hub) for (const s of [-1, 1]) B.hubba(s * 3.1, 0.6, H, len, 0.5, { name: 'Your hubba', tint: C.warm }); at(0, 0, -len / 2 - pl - up.a); B.extrude(up.pts, 7, { layer: L.SMOOTH, tint: C.warm }); };
const quarter = (w, R, H, dk) => (B, at) => { const l = R * Math.sin(deg(H, R) * RAD); at(0, 0, -(l + dk) / 2); B.quarter(w, R, H, dk, { ...wood, sideTint: C.teal, name: 'Your coping' }); };
const half = (w, R, H, F, dk) => (B, at) => { const a = new Prof(0, 0, 0).arc(R, H >= R ? 90 : deg(H, R)); if (H > R) a.line(H - R); const l = a.a, T = 2 * (dk + l) + F, up = a.pts.map((p) => [p[0] + dk + l + F, p[1], p[2]]), dn = a.pts.slice().reverse().map((p) => [dk + l - p[0], p[1], p[2]]); dn[0][2] = false; up[up.length - 1][2] = false; dn[dn.length - 1][2] = up[0][2] = true; at(0, 0.02, -T / 2); B.extrude([[0, H, false], ...dn, ...up, [T, H, false]], w, { ...wood, sideTint: C.navy }); B.coping(w, H, dk, { dir: 1, name: 'Your coping' }); B.coping(w, H, T - dk, { name: 'Your coping' }); };
export const PIECES = [
  ['ledge', 'Ledge', 0.8, 4, (B) => B.box(0, 0, 0, 0.8, 0.44, 4, { layer: L.GRANITE, grind: true, steel: true, name: 'Your ledge' })],
  ['ledgel', 'Long ledge', 0.8, 9, (B) => B.box(0, 0, 0, 0.8, 0.44, 9, { layer: L.GRANITE, grind: true, steel: true, name: 'Your ledge' })],
  ['high', 'High ledge', 1, 5, (B) => B.box(0, 0, 0, 1, 0.72, 5, { layer: L.SMOOTH, tint: C.pink, grind: true, steel: true, name: 'Your high ledge' })],
  ['bar', 'Flat bar', 0.3, 6, (B) => B.bar([[0, 0.38, -3], [0, 0.38, 3]], { tint: C.coral, square: true, name: 'Your flat bar' })],
  ['rail', 'Round rail', 0.3, 9, (B) => B.bar([[0, 0.5, -4.5], [0, 0.5, 4.5]], { tint: C.yellow, name: 'Your rail' })],
  ['rainbow', 'Rainbow rail', 0.3, 7, (B) => B.bar(Array.from({ length: 11 }, (_, i) => { const u = i / 5 - 1; return [0, 0.25 + 0.6 * (1 - u * u), u * 3.4]; }), { tint: C.teal, name: 'Rainbow rail', gap: 9 })],
  ['pad', 'Manual pad', 3, 6, (B) => B.box(0, 0, 0, 3, 0.2, 6, { layer: L.WOOD, side: L.WOOD, grind: true, name: 'Your pad' })],
  ['step', 'Step-up block', 5, 5, (B) => B.box(0, 0, 0, 5, 0.36, 5, { layer: L.SMOOTH, tint: C.mint, grind: true, name: 'Your block' })],
  ['kick', 'Kicker', 2.6, 2.4, (B, at) => { at(0, 0, -1); B.extrude(new Prof(0, 0, 0).arc(4, 24).line(0.4).pts, 2.6, wood); }],
  ['launch', 'Launch ramp', 4, 5.4, (B, at) => { at(0, 0, -2.6); B.extrude(new Prof(0, 0, 0).arc(7, 32).line(1.4).pts, 4, { ...wood, sideTint: C.coral }); }],
  ['land', 'Landing ramp', 5, 9, (B, at) => { const p = bank(2.4, 24, 6, 4); p.line(1.2); at(0, 0, p.a / 2, 180); B.extrude(p.pts, 5, { ...wood, sideTint: C.coral }); }],
  ['qs', 'Small quarter', 6, 3, quarter(6, 2.2, 1.2, 1.4)], ['qm', 'Quarter pipe', 8, 4, quarter(8, 2.6, 1.9, 1.6)], ['ql', 'Big quarter', 10, 5, quarter(10, 3.3, 3.3, 2)],
  ['bank', 'Bank', 8, 5, (B, at) => { const p = bank(1.5, 28); p.line(1.4); at(0, 0, -p.a / 2); B.extrude(p.pts, 8, { layer: L.BRICK, side: L.SMOOTH }); }],
  ['bankl', 'Bank to ledge', 8, 5, (B, at) => { const p = bank(1.1, 26), a = p.a; p.line(1.2); at(0, 0, -p.a / 2); B.extrude(p.pts, 8, { layer: L.SMOOTH, tint: C.sand }); B.box(0, 1.1, a + 0.55, 8, 0.36, 0.6, { layer: L.GRANITE, grind: true, steel: true, name: 'Bank ledge' }); }],
  ['pyr', 'Pyramid', 9, 9, (B) => B.frustum(3, 3, 0.95, 2.8, { tint: C.sand })],
  ['fun', 'Funbox', 9, 10, (B, at) => { B.frustum(4, 4.6, 1, 2.8, { tint: C.teal }); at(0, 1, 0); B.box(-1.2, 0, 0, 0.55, 0.36, 4.6, { layer: L.GRANITE, grind: true, steel: true, edges: [1, 3], name: 'Your funbox ledge' }); at(0, 0, 0); B.bar([[1.4, 1.38, -4.6], [1.4, 1.38, 2.4]], { tint: C.coral, name: 'Your funbox rail', ground: () => B.oy + 0.95 }); }],
  ['spine', 'Spine', 7, 4.4, (B, at) => { const q = new Prof(0, 0, 0).arc(2.2, deg(1.4, 2.2)), l = q.a, m = q.pts.slice().reverse().map((p) => [2 * l + 0.16 - p[0], p[1], p[2]]), a = q.pts.map((p) => [...p]); a[a.length - 1][2] = false; m[0][2] = false; at(0, 0, -l - 0.08); B.extrude([...a, ...m], 7, { layer: L.WOOD, side: L.WOOD, sideTint: C.navy }); B.coping(7, 1.4, l, { name: 'Your spine' }); B.coping(7, 1.4, l + 0.16, { dir: 1, name: 'Your spine' }); }],
  ['roller', 'Roller', 5, 5, (B, at) => { const p = new Prof(0, 0, 0).arc(3, 20).arc(3.2, -20).arc(3, 0); p.pts.forEach((q) => { q[1] = Math.max(0, q[1]); }); at(0, 0, -p.a / 2); B.extrude(p.pts, 5, { layer: L.SMOOTH, tint: C.mint }); }],
  ['mini', 'Mini ramp', 8, 11, half(8, 2.1, 1.4, 3.8, 1.2)], ['vert', 'Vert ramp', 11, 16, half(11, 3.2, 3.6, 4.6, 1.8)],
  ['st5', '5 stairs', 7, 10, stairs(5, 0.36, false, false)], ['st8', '8 stairs and rail', 7, 12.6, stairs(8, 0.34, true, false)], ['st12', '12 stairs and hubbas', 7, 15.8, stairs(12, 0.33, true, true)],
  ['wall', 'Wallride', 5, 1.4, (B, at) => { const p = new Prof(0, 0, 0).arc(1.3, 78).line(1.6); at(0, 0, -0.9); B.extrude([...p.pts, [p.a + 0.3, p.y, false]], 5, { ...wood, sideTint: C.coral }); }],
  ['jersey', 'Jersey barrier', 0.6, 3, (B) => { B.box(0, 0, 0, 0.62, 0.3, 3, { layer: L.SMOOTH }); B.box(0, 0.3, 0, 0.3, 0.45, 3, { layer: L.SMOOTH, grind: true, name: 'Jersey barrier' }); }],
  ['table', 'Picnic table', 1.9, 1.6, (B) => { B.box(0, 0.7, 0, 1.9, 0.07, 0.75, { layer: L.SLAT, grind: true, name: 'Picnic table' }); for (const s of [-0.65, 0.65]) { B.box(0, 0.4, s, 1.9, 0.06, 0.28, { layer: L.SLAT }); B.box(s, 0, 0, 0.09, 0.7, 1.3, { layer: L.METAL, tint: C.dark, phys: false }); } B.box(0, 0, 0, 1.8, 0.69, 0.4, { render: false }); }],
  ['bench', 'Bench', 2.1, 0.6, (B) => { B.box(0, 0.36, 0, 2.1, 0.08, 0.5, { layer: L.SLAT, grind: true, edges: [0, 2], name: 'Bench' }); for (const s of [-0.8, 0.8]) B.box(s, 0, 0, 0.1, 0.36, 0.42, { layer: L.METAL, tint: C.dark, phys: false }); B.box(0, 0, 0, 2, 0.36, 0.42, { render: false }); }],
  ['cont', 'Container', 2.5, 6.2, (B) => B.box(0, 0, 0, 2.5, 2.6, 6.2, { layer: L.METAL, tint: C.teal, grind: true, name: 'Container', bevel: 0.03 })],
  ['deck', 'Platform', 6, 6, (B) => B.box(0, 0, 0, 6, 1.4, 6, { layer: L.WOOD, side: L.SLAT, sideTint: C.teal, grind: true, name: 'Platform edge' })],
].map(([id, name, w, d, f]) => ({ id, name, w, d, f }));
const BY = Object.fromEntries(PIECES.map((p) => [p.id, p]));
export const MAX = 120;
void SURF; void rgb;

export function addPiece(B, o) { const p = BY[o.k]; if (!p) return; const c = Math.cos(o.r * RAD), s = Math.sin(o.r * RAD), at = (b, y, a, turn = 0) => B.frame(o.x + b * c + a * s, o.y + y, o.z - b * s + a * c, o.r + turn); at(0, 0, 0); const n = B.rails.length; p.f(B, at); for (let i = n; i < B.rails.length; i++) B.rails[i].mine = true; }
export function buildPieces(list) { const B = new Builder(); for (const o of list) addPiece(B, o); return B; }
// Share codes: map, then five numbers per piece in base 36
const enc = (n) => (n < 0 ? '-' : '') + Math.abs(Math.round(n)).toString(36);
export const toCode = (map, list) => `SW1.${map}.` + list.map((o) => [PIECES.indexOf(BY[o.k]).toString(36), enc(o.x * 4), enc(o.z * 4), enc(o.y * 50), enc(o.r / 15)].join('_')).join('.');
export function fromCode(t) { const m = String(t).trim().split('.'); if (m[0] !== 'SW1' || !['pier', 'campus', 'works', 'lot'].includes(m[1])) return null; const list = []; for (const q of m.slice(2)) { if (!q) continue; const v = q.split('_').map((x) => parseInt(x, 36)); if (v.length !== 5 || v.some((x) => !Number.isFinite(x)) || !PIECES[v[0]] || list.length >= MAX || Math.abs(v[1]) > 1200 || Math.abs(v[2]) > 1200) return null; list.push({ k: PIECES[v[0]].id, x: v[1] / 4, y: v[3] / 50, z: v[2] / 4, r: v[4] * 15 }); } return { map: m[1], list }; }

// The editor itself: owns the cursor, the ghost piece and the camera while building
export class Editor {
  constructor(app, mesh) { this.app = app; this.mesh = mesh; this.k = 'ledge'; this.r = 0; this.cur = new V3(); this.az = 0; this.el = 0.72; this.dist = 13; this.undo = []; this.ghost = null; this.pt = new Map(); this.moved = 0; const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd034, transparent: true, opacity: 0.42, depthTest: false })); m.renderOrder = 9; this.foot = m; const a = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.7, 3).rotateX(Math.PI / 2), m.material); a.scale.y = 0.05; a.renderOrder = 9; this.arrow = a; }
  get list() { return this.app.pieces; }
  start(p, yaw) { this.cur.copy(p); this.az = yaw; this.undo = []; this.setPiece(this.k); this.app.gfx.scene.add(this.foot, this.arrow); this.cam(1); }
  stop() { this.clearGhost(); this.foot.removeFromParent(); this.arrow.removeFromParent(); if (this.held) { this.list.push(this.held); this.held = null; this.app.rebuildPieces(); } }
  clearGhost() { if (!this.ghost) return; this.ghost.removeFromParent(); this.ghost.traverse((o) => o.geometry?.dispose()); this.ghost = null; }
  setPiece(k) { this.k = k; this.clearGhost(); const B = new Builder(); addPiece(B, { k, x: 0, y: 0, z: 0, r: 0 }); this.ghost = this.mesh(B); this.app.gfx.scene.add(this.ghost); this.place(); }
  floor(x, z) { const b = this.app.B.bounds; return this.app.col.ray(clamp(x, b[0], b[2]), 40, clamp(z, b[1], b[3]), 0, -1, 0, 60, h) ? h.p.y : 0; }
  // nearest solid ground below the camera's line of sight, so roofs do not catch the cursor
  place() { const g = this.cur, x = Math.round(g.x * 4) / 4, z = Math.round(g.z * 4) / 4; let y = this.floor(x, z); if (y > g.y + 5 && this.app.col.ray(x, g.y + 3, z, 0, -1, 0, 20, h)) y = h.p.y; g.y = y; this.at = { x, z, y: Math.round(y * 50) / 50 }; const p = BY[this.k]; this.ghost.position.set(x, y + 0.004, z); this.ghost.rotation.y = this.r * RAD; this.foot.position.set(x, y + 0.03, z); this.foot.rotation.y = this.r * RAD; this.foot.scale.set(p.w + 0.3, 1, p.d + 0.3); const s = this.r * RAD, d = p.d / 2 + 0.8; this.arrow.position.set(x + Math.sin(s) * d, y + 0.05, z + Math.cos(s) * d); this.arrow.rotation.y = s; const ok = this.ok(); this.foot.material.color.set(ok ? 0xffd034 : 0xe4472e); }
  ok() { const b = this.app.B.bounds, a = this.at; return this.list.length < MAX && a.x > b[0] + 1 && a.x < b[2] - 1 && a.z > b[1] + 1 && a.z < b[3] - 1; }
  move(dx, dy) { const k = this.dist * 0.0021, f = [-Math.sin(this.az), -Math.cos(this.az)], r = [Math.cos(this.az), -Math.sin(this.az)], b = this.app.B.bounds; this.cur.x = clamp(this.cur.x + (r[0] * dx - f[0] * dy) * k, b[0], b[2]); this.cur.z = clamp(this.cur.z + (r[1] * dx - f[1] * dy) * k, b[1], b[3]); this.place(); }
  turn(a) { this.r = ((this.r + a) % 360 + 360) % 360; this.place(); }
  add() { if (!this.ok()) return false; this.undo.push(['add']); this.list.push({ k: this.k, x: this.at.x, y: this.at.y, z: this.at.z, r: this.r }); this.held = null; this.app.rebuildPieces(); this.place(); return true; }
  back() { const u = this.undo.pop(); if (!u) return false; if (u[0] === 'add') this.list.pop(); else this.list.splice(0, this.list.length, ...u[1]); this.app.rebuildPieces(); this.place(); return true; }
  pick(o) { this.undo.push(['set', this.list.slice()]); this.list.splice(this.list.indexOf(o), 1); this.held = o; this.r = o.r; this.cur.set(o.x, o.y, o.z); this.app.rebuildPieces(); this.setPiece(o.k); }
  remove() { if (this.held) { this.held = null; this.setPiece('ledge'); return true; } const o = this.near(this.cur.x, this.cur.z); if (!o) return false; this.undo.push(['set', this.list.slice()]); this.list.splice(this.list.indexOf(o), 1); this.app.rebuildPieces(); this.place(); return true; }
  clear() { if (!this.list.length) return; this.undo.push(['set', this.list.slice()]); this.list.length = 0; this.app.rebuildPieces(); this.place(); }
  near(x, z) { let best = null, bd = 1e9; for (const o of this.list) { const p = BY[o.k], c = Math.cos(o.r * RAD), s = Math.sin(o.r * RAD), dx = x - o.x, dz = z - o.z, b = Math.abs(dx * c - dz * s), a = Math.abs(dx * s + dz * c); if (b < p.w / 2 + 0.6 && a < p.d / 2 + 0.6) { const d = Math.hypot(dx, dz); if (d < bd) { bd = d; best = o; } } } return best; }
  tap(cx, cy) { const c = this.app.gfx.cam, v = new V3(cx / innerWidth * 2 - 1, 1 - cy / innerHeight * 2, 0.5).unproject(c).sub(c.position).normalize(); if (!this.app.col.ray(c.position.x, c.position.y, c.position.z, v.x, v.y, v.z, 120, h)) return; const o = !this.held && this.near(h.p.x, h.p.z); if (o) this.pick(o); else { this.cur.copy(h.p); this.place(); } }
  pointer(e) {
    if (e.type === 'pointerdown') { this.pt.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (this.pt.size === 1) { this.moved = 0; this.multi = false; } else this.multi = true; return; } const p = this.pt.get(e.pointerId); if (!p) return;
    if (e.type === 'pointermove') { const dx = e.clientX - p.x, dy = e.clientY - p.y; if (this.pt.size === 1) { this.moved += Math.hypot(dx, dy); if (this.moved > 7 && !this.multi) e.buttons & 2 ? this.orbit(dx, dy) : this.move(dx, dy); } else { const o = [...this.pt.values()].find((q) => q !== p), d0 = Math.hypot(p.x - o.x, p.y - o.y), a0 = Math.atan2(p.y - o.y, p.x - o.x), d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y), a1 = Math.atan2(e.clientY - o.y, e.clientX - o.x); this.dist = clamp(this.dist * d0 / Math.max(20, d1), 6, 42); let da = a1 - a0; da = Math.atan2(Math.sin(da), Math.cos(da)); this.az += da; this.el = clamp(this.el + dy * 0.002, 0.25, 1.35); } p.x = e.clientX; p.y = e.clientY; return; }
    if (this.moved <= 7 && !this.multi && e.type === 'pointerup') this.tap(e.clientX, e.clientY); this.pt.delete(e.pointerId);
  }
  orbit(dx, dy) { this.az -= dx * 0.006; this.el = clamp(this.el + dy * 0.004, 0.25, 1.35); }
  cam(dt) { const c = this.app.gfx.cam, t = this.look = this.look || new V3(); if (dt >= 1) t.copy(this.cur); else t.lerp(this.cur, 1 - Math.exp(-9 * dt)); const ce = Math.cos(this.el); c.position.set(t.x + Math.sin(this.az) * ce * this.dist, t.y + Math.sin(this.el) * this.dist, t.z + Math.cos(this.az) * ce * this.dist); c.up.set(0, 1, 0); c.fov = 50; c.lookAt(t); c.updateProjectionMatrix(); }
}
void q1; void UP;
