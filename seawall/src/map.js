// Pier District: one continuous map, built downhill from the courthouse to the sea.
//   y=5   Courthouse terrace   z -92..-42
//   y=2.4 Harbor Plaza         z -42..2
//   y=0   Seawall Park         z   2..76   (pool, mini ramp, vert ramp, street course)
//   west  Signal Hill          a 230 m hill bomb with a bank wall
//   east  The Launch           mega ramp
import { Vector3 } from 'three';
import { Builder, Prof, L, rgb } from './builder.js';
import { SURF } from './collide.js';

const V = (x, y, z) => new Vector3(x, y, z);
const C = { coral: rgb(0xe2694f), teal: rgb(0x3f8f94), sand: rgb(0xe9d9bd), cream: rgb(0xf3ead8), white: [1, 1, 1], dark: rgb(0x4c4f54), navy: rgb(0x2b4660), mint: rgb(0xa9d0c0), yellow: rgb(0xe9b949), pink: rgb(0xe8a79a), steel: rgb(0xa9adb0), warm: rgb(0xefe6d8) };

const KEYS = [[-170, 13.4], [-160, 13.4], [-86, 5.12], [-62, 5.12], [14, 0.0], [90, 0.0]];
const lin = (z) => { if (z <= KEYS[0][0]) return KEYS[0][1]; for (let i = 0; i < KEYS.length - 1; i++) { const [a, ya] = KEYS[i], [b, yb] = KEYS[i + 1]; if (z <= b) return ya + (yb - ya) * (z - a) / (b - a); } return 0; };
export const hillY = (z) => { let s = 0; for (let i = -6; i <= 6; i++) s += lin(z + i); return s / 13; };

export function buildPier() {
  const B = new Builder(), U = 5, P = 2.4;

  // ---------- ground plates ----------
  B.rect(-46, -92, 46, -42, U, { layer: L.PAVER, tint: C.warm });
  B.rect(-46, -42, 46, 2, P, { layer: L.PAVER });
  const pool = [], PN = 72;
  for (let i = 0; i < PN; i++) { const t = i / PN * Math.PI * 2, x = 9.6 * Math.cos(t), z = 6.6 * Math.sin(t); pool.push([-28 + x, 32 + z + 0.02 * x * x - 0.8]); }
  B.rect(-46, 2, 46, 64, 0, { layer: L.SMOOTH }, [pool]);
  B.rect(-46, 64, 46, 76, 0, { layer: L.WALK, tint: C.warm });
  B.rect(46, -92, 76, 76, 0, { layer: L.ASPHALT, tint: [0.95, 0.95, 0.95] });
  const W = { layer: L.SMOOTH, tint: C.cream, surf: SURF.WALL };
  B.wall(-46, -42, 46, -42, P, U, 0, 1, W); B.wall(-46, 2, 46, 2, 0, P, 0, 1, W);
  B.wall(46, -92, 46, -42, 0, U, 1, 0, W); B.wall(46, -42, 46, 2, 0, P, 1, 0, W);
  B.wall(-46, -92, -46, -42, 0, U, -1, 0, W); B.wall(-46, -42, -46, 2, 0, P, -1, 0, W);

  // ---------- Signal Hill ----------
  const bank = new Prof(0, 0, 0).arc(3.2, 40).line(1.7).arc(0.7, 0).pts, bw = bank[bank.length - 1][0], bh = bank[bank.length - 1][1];
  const sect = [[-72, bh - 0.14, false, L.WALK]];
  for (let i = bank.length - 1; i >= 0; i--) sect.push([-65.4 - bank[i][0], bank[i][1] - 0.14, i < bank.length - 1 && i > 0, L.SMOOTH, C.warm]);
  sect[1][2] = false;
  sect[sect.length - 1][3] = L.ASPHALT; sect[sect.length - 1][4] = undefined;
  sect.push([-53.2, -0.14, false, L.GRANITE, C.steel], [-53.16, 0, false, L.WALK], [-46, 0, false, L.SMOOTH, C.cream], [-45.98, -6, false, L.SMOOTH]);
  B.ribbon(sect, -160, 76, 2, hillY);
  { // curb is grindable
    const pts = []; for (let z = -158; z <= 74; z += 4) pts.push(V(-53.17, hillY(z) + 0.005, z));
    B.rail(pts, 'ledge', { surf: SURF.CONCRETE, out: V(-1, 0, 0), name: 'Signal Hill curb' });
    const top = []; for (let z = -158; z <= 74; z += 4) top.push(V(-65.4 - bw, hillY(z) + bh - 0.13, z));
    void top;
  }
  // curb cuts into the park
  for (const z of [20, 34, 50, 66]) { B.frame(-53.9, -0.14, z, 90); B.extrude([[0, 0, false], [0.76, 0.14, false]], 4, { layer: L.WALK, tint: C.yellow, base: 0 }); }

  // ---------- Courthouse terrace ----------
  B.frame(0, U, 0);
  // Main stair: 14 steps with a centre rail and two hubbas
  B.frame(0, U, -42); const SR = 0.34, big = B.stairs(13, 14, U - P, SR);
  const slopeRail = (b, n, h, run, up, o) => { const len = n * run; B.bar([[b, up, -1.1], [b, up, 0], [b, up - h, len], [b, up - h, len + 1.1]], { ...o, ground: (t, i) => i === 0 ? B.oy : i === 1 ? B.oy - h * t : B.oy - h }); };
  slopeRail(0, 14, U - P, SR, 0.66, { tint: C.steel, name: 'Courthouse 14' });
  B.hubba(-6.2, 0.6, U - P, big, 0.55, { name: 'Courthouse hubba', tint: C.warm }); B.hubba(6.2, 0.6, U - P, big, 0.55, { name: 'Courthouse hubba', tint: C.warm });
  // The Banks (west side): brick bank all the way down
  B.frame(-27, P, -34.6, 180); B.extrude(new Prof(0, 0, 0).arc(4, 22).line(3.9).arc(3, 0).to(7.4, U - P).pts.map((p) => [p[0], Math.min(p[1], U - P), p[2]]), 14, { layer: L.BRICK, side: L.SMOOTH });
  // Double set (east side): 6 down, landing, 6 down, kinked rail
  B.frame(27, U, -42); { const n = 6, h = 1.3, len = n * SR; B.stairs(7, n, h, SR);
    B.box(0, -(U - P), len + 1.9, 7, U - P - h, 3.8, { layer: L.GRANITE }); B.frame(27, U - h, -42 + len + 3.8); B.stairs(7, n, h, SR);
    B.frame(27, U, -42); const a2 = len + 3.8;
    B.bar([[-1.2, 0.66, -1], [-1.2, 0.66, 0], [-1.2, 0.66 - h, len], [-1.2, 0.66 - h, a2], [-1.2, 0.66 - 2 * h, a2 + len], [-1.2, 0.66 - 2 * h, a2 + len + 1]], { tint: C.coral, name: 'Double-kink rail', ground: (t, i) => [U, U - h * t, U - h, U - h - h * t, P][i] });
    B.hubba(3.2, 0.5, h, len, 0.5, { name: 'Double set ledge', lead: 0.5 }); }
  B.frame(0, U, 0);
  B.box(-15, 0, -66, 0.7, 0.42, 9, { layer: L.GRANITE, grind: true, steel: true, name: 'Courthouse ledge', edges: [1, 3] });
  B.box(15, 0, -66, 0.7, 0.42, 9, { layer: L.GRANITE, grind: true, steel: true, name: 'Courthouse ledge', edges: [1, 3] });
  B.bar([[-6.5, 0.36, -66], [-6.5, 0.36, -58]], { tint: C.yellow, square: true, name: 'Terrace flat bar' });
  B.box(28, 0, -64, 6, 0.2, 3.2, { layer: L.SMOOTH, tint: C.teal, grind: true, name: 'Terrace pad', sideTint: C.cream });
  B.frame(-30, U, -62, 0); B.extrude(new Prof(0, 0, 0).arc(4.5, 22).line(0.5).pts, 2.6, { layer: L.WOOD, side: L.WOOD }); // kicker over the bench
  B.frame(0, U, 0); B.box(-30, 0, -57.4, 2, 0.45, 0.6, { layer: L.SLAT, grind: true, name: 'Kicker bench' });
  // Courthouse building: steps, columns, pediment
  B.box(0, 0, -86, 44, 0.45, 5, { layer: L.GRANITE, tint: C.cream, grind: true, edges: [2], name: 'Courthouse stoop' });
  B.box(0, 0, -88, 40, 0.9, 5, { layer: L.GRANITE, tint: C.cream, grind: true, edges: [2], name: 'Upper stoop' });
  B.box(0, 0, -96, 40, 11, 12, { layer: L.APART, tint: C.cream, surf: SURF.WALL });
  B.box(0, 9.2, -88.4, 42, 1.4, 4.4, { layer: L.PLASTER, tint: C.cream });
  for (let i = 0; i < 8; i++) { const x = -17.5 + i * 5; B.box(x, 0.9, -86.9, 1.2, 0.3, 1.2, { layer: L.GRANITE, tint: C.cream }); B.tube([V(x, U + 1.2, -86.9), V(x, U + 9.2, -86.9)], (t) => 0.46 - 0.08 * t, { layer: L.PLASTER, tint: C.cream, seg: 16 }); }
  { const a = V(-21, U + 10.6, -86.2), b = V(21, U + 10.6, -86.2), t = V(0, U + 14.4, -86.2), n = V(0, 0, 1), bk = V(0, 0, -16);
    B.tri([a, b, t], [n, n, n], [[0, 0], [42, 0], [21, 4]], { layer: L.PLASTER, tint: C.cream, phys: false });
    for (const [p, q, o] of [[a, t, V(-1, 3, 0)], [t, b, V(1, 3, 0)]]) B.quad(p, q, q.clone().add(bk), p.clone().add(bk), o, { layer: L.PLASTER, tint: C.coral, phys: false }); }

  // ---------- Harbor Plaza ----------
  B.frame(0, P, 0);
  for (const x of [-5, 5]) B.box(x, 0, -21, 0.8, 0.44, 11, { layer: L.GRANITE, grind: true, steel: true, edges: [1, 3], name: 'Harbor ledge' });
  B.box(-16, 0, -22, 3, 0.2, 7, { layer: L.GRANITE, tint: C.pink, grind: true, name: 'Plaza pad' });
  B.box(-16, 0.2, -25.2, 3, 0.26, 0.6, { layer: L.GRANITE, grind: true, name: 'Pad to ledge' });
  B.box(0, 0, -8.5, 3.4, 0.22, 5.4, { layer: L.GRANITE, tint: C.mint, grind: true, name: 'Harbor manual pad' });
  { // round fountain ring with a dish inside
    const cx = 34.5, cz = -20, r0 = 4.6, r1 = 5.2, N = 40, ring = (r, y) => Array.from({ length: N }, (_, i) => V(cx + Math.cos(i / N * 6.28319) * r, P + y, cz + Math.sin(i / N * 6.28319) * r));
    const a = ring(r1, 0), b = ring(r1, 0.44), c = ring(r0, 0.44), d = ring(r0, 0.03), g = { layer: L.GRANITE }, up = V(0, 1, 0);
    for (let i = 0; i < N; i++) { const j = (i + 1) % N, o = (k) => V(a[k].x - cx, 0, a[k].z - cz).normalize(), oi = o(i), oj = o(j), u0 = i * 0.8, u1 = u0 + 0.8, ni = oi.clone().negate(), nj = oj.clone().negate();
      B.quad(a[i], a[j], b[j], b[i], oi, g, [oi, oj, oj, oi], [[u0, 0], [u1, 0], [u1, 0.44], [u0, 0.44]]); B.quad(b[i], b[j], c[j], c[i], up, g, null, [[u0, 0], [u1, 0], [u1, 0.6], [u0, 0.6]]); B.quad(c[i], c[j], d[j], d[i], ni, { layer: L.TILE }, [ni, nj, nj, ni], [[u0, 0], [u1, 0], [u1, 0.44], [u0, 0.44]]); }
    B.flat(ring(r0, 0).map((p) => [p.x, p.z]), P + 0.03, { layer: L.TILE });
    B.rail(ring(r1, 0.445), 'ledge', { closed: true, surf: SURF.GRANITE, name: 'Fountain ring' });
    B.props.push({ kind: 'sculpture', x: cx, y: P, z: cz }); B.frame(cx, P, cz); B.box(0, 0, 0, 1.4, 0.7, 1.4, { layer: L.GRANITE, tint: C.dark }); }
  B.frame(-31, P, -13, 0); B.extrude(new Prof(0, 0, 0).arc(3, 20).line(0.9).pts, 3.4, { layer: L.BRICK, side: L.SMOOTH }); // bump to bar
  B.frame(0, P, 0); B.bar([[-33, 0.86, -10.4], [-29, 0.86, -10.4]], { tint: C.coral, name: 'Bump to bar' });
  B.bar([[13, 0.4, -14], [13, 0.4, -5]], { tint: C.teal, name: 'Plaza round bar' });
  B.frame(24, P, -13, 0); B.frustum(3, 3, 0.62, 2.2, { layer: L.PAVER, tint: C.pink });
  const planter = (x, z, w, d, y, tree) => { B.frame(0, y, 0); B.box(x, 0, z, w, 0.46, d, { layer: L.GRANITE, tint: C.warm, grind: true, name: 'Planter ledge' }); B.box(x, 0.46, z, w - 0.7, 0.05, d - 0.7, { layer: L.GRASS, bevel: 0, phys: false }); B.trees.push({ x, y: y + 0.45, z, kind: tree || 'round' }); B.frame(x, y + 0.4, z); B.box(0, 0, 0, 0.3, 5, 0.3, { render: false, layer: L.SLAT, surf: SURF.WALL }); };
  for (const z of [-34, -25]) planter(-41, z, 3, 3, P); planter(-41, -4, 3, 3, P); for (const z of [-34, -21, -3]) planter(42, z, 3, 3, P);
  planter(-37, -52, 3, 3, U); planter(-37, -74, 3, 3, U); planter(38, -52, 3, 3, U); planter(38, -74, 3, 3, U); planter(15, -29, 2.6, 5, P); 

  // ---------- plaza into the park ----------
  const south = (x, w, f) => { B.frame(x, 0, 2, 180); f(w); };
  const drop = new Prof(0, 0, 0).arc(3, 66).pts, dl = (() => { const max = Math.acos(1 - 2.4 / 3.1); return 3.1 * Math.sin(max); })();
  void drop;
  const wq = (x, w, tint) => { B.frame(x, 0, 2 + dl, 180); B.quarter(w, 3.1, 2.4, 0.001, { layer: L.SMOOTH, tint, name: 'Plaza coping' }); };
  wq(-29, 26, C.warm); wq(33, 22, C.warm);
  { const pr = new Prof(0, 0, 0).arc(5, 27), l2 = (2.4 - 2 * 5 * (1 - Math.cos(27 * Math.PI / 180))) / Math.sin(27 * Math.PI / 180); pr.line(l2).arc(5, 0); B.frame(-3, 0, 2 + pr.a, 180); B.extrude(pr.pts, 20, { layer: L.SMOOTH, tint: C.teal, side: L.SMOOTH, sideTint: C.cream }); }
  B.frame(14.5, P, 2); { const len = B.stairs(12, 12, P, 0.33); slopeRail(-1.5, 12, P, 0.33, 0.62, { tint: C.yellow, name: 'Harbor 12 rail' }); B.hubba(5.7, 0.6, P, len, 0.5, { name: 'Harbor hubba', tint: C.warm }); B.hubba(-5.7, 0.6, P, len, 0.5, { name: 'Harbor hubba', tint: C.warm }); }

  // ---------- Seawall Park ----------
  B.pool(pool, 0, 2.5, 2.35, { layer: L.SMOOTH, tint: rgb(0xe4eef0), name: 'Pool coping' });
  B.frame(-3, 0, 31); B.frustum(4.2, 5, 1.05, 2.9, { tint: C.sand });
  B.frame(-3, 1.05, 31); B.box(-1.3, 0, 0, 0.55, 0.36, 5, { layer: L.GRANITE, grind: true, steel: true, edges: [1, 3], name: 'Funbox ledge' });
  B.frame(-3, 0, 31); B.bar([[1.5, 1.4, -5.6 + 2.9 - 0.2], [1.5, 1.4, 2.6]], { tint: C.coral, name: 'Funbox rail', ground: () => 1.0 });
  { // spine: two back-to-back quarters
    const w = 9; B.frame(12, 0, 31.4, 0); const q = new Prof(0, 0, 0).arc(2.2, Math.acos(1 - 1.45 / 2.2) / Math.PI * 180), lip = q.a, m = q.pts.slice().reverse().map((p) => [2 * lip + 0.16 - p[0], p[1], p[2]]);
    const a = q.pts.map((p) => [...p]); a[a.length - 1][2] = false; m[0][2] = false; B.extrude([...a, ...m], w, { layer: L.WOOD, side: L.WOOD, sideTint: C.navy });
    B.coping(w, 1.45, lip, { name: 'Spine coping' }); B.coping(w, 1.45, lip + 0.16, { dir: 1, name: 'Spine coping' }); }
  // south quarters
  B.frame(0, 0, 58.6); B.quarter(30, 2.5, 1.75, 2.6, { layer: L.SMOOTH, tint: C.warm, side: L.SMOOTH, sideTint: C.coral, name: 'Seaside coping' });
  B.frame(-31, 0, 58.6); { const pr = new Prof(0, 0, 0).arc(4, 30).line(1.4).arc(2, 0); pr.line(1.5); B.extrude(pr.pts, 16, { layer: L.BRICK, side: L.SMOOTH }); }
  B.frame(27, 0, 58.2); B.quarter(12, 3, 2.5, 2.6, { layer: L.SMOOTH, tint: C.teal, sideTint: C.cream, name: 'Big seaside coping' });
  // street course
  B.frame(0, 0, 0);
  B.bar([[-12, 0.4, 43], [-12, 0.4, 52]], { tint: C.coral, name: 'Park flat bar' });
  B.bar([[21, 0.72, 19], [21, 0.72, 22], [21, 0.34, 25], [21, 0.34, 29]], { tint: C.yellow, name: 'Down rail' });
  B.box(5, 0, 47, 0.8, 0.45, 9, { layer: L.SMOOTH, grind: true, steel: true, edges: [1, 3], name: 'Park ledge' });
  B.box(-4, 0, 47, 3, 0.2, 6, { layer: L.WOOD, side: L.WOOD, grind: true, name: 'Park pad' });
  B.box(19, 0, 47, 0.8, 0.6, 7, { layer: L.GRANITE, tint: C.pink, grind: true, steel: true, edges: [1, 3], name: 'High ledge' });
  B.frame(-13, 0, 17, 0); B.extrude(new Prof(0, 0, 0).arc(4, 24).line(0.4).pts, 2.6, { layer: L.WOOD, side: L.WOOD }); B.frame(-13, 0, 25.6, 180); B.extrude(new Prof(0, 0, 0).arc(4, 22).line(0.6).pts, 2.8, { layer: L.WOOD, side: L.WOOD });
  // mini ramp
  { const w = 11, R = 2.1, h = 1.5, g = Math.acos(1 - h / R) * 180 / Math.PI, a = new Prof(0, 0, 0).arc(R, g), l = a.a, F = 4.2, dk = 1.3;
    const up = a.pts.map((p) => [p[0] + dk + l + F, p[1], p[2]]), dn = a.pts.slice().reverse().map((p) => [dk + l - p[0], p[1], p[2]]); dn[0][2] = false; up[up.length - 1][2] = false; dn[dn.length - 1][2] = up[0][2] = true;
    const T = 2 * (dk + l) + F; B.frame(35 - T / 2, 0.02, 33, 90); B.extrude([[0, h, false], ...dn, ...up, [T, h, false]], w, { layer: L.WOOD, side: L.SLAT, sideTint: C.teal });
    B.coping(w, h, dk, { dir: 1, name: 'Mini ramp coping' }); B.coping(w, h, T - dk, { name: 'Mini ramp coping' }); }
  // ---------- vert ramp ----------
  { const w = 15, R = 3.3, h = 3.7, a = new Prof(0, 0, 0).arc(R, 90).line(h - R), l = a.a, F = 4.8, dk = 1.8, T = 2 * (dk + l) + F;
    const up = a.pts.map((p) => [p[0] + dk + l + F, p[1], p[2]]), dn = a.pts.slice().reverse().map((p) => [dk + l - p[0], p[1], p[2]]); dn[0][2] = false; up[up.length - 1][2] = false; dn[dn.length - 1][2] = up[0][2] = true;
    B.frame(61 - T / 2, 0.02, 36, 90); B.extrude([[0, h, false], ...dn, ...up, [T, h, false]], w, { layer: L.WOOD, side: L.SLAT, sideTint: C.navy });
    B.coping(w, h, dk, { dir: 1, name: 'Vert coping' }); B.coping(w, h, T - dk, { name: 'Vert coping' });
    for (const x of [T - 0.06]) { B.tube([B.P(-w / 2, h + 1, x), B.P(w / 2, h + 1, x)], 0.025, { tint: C.steel }); for (let k = 0; k <= 6; k++) B.tube([B.P(-w / 2 + k * w / 6, h, x), B.P(-w / 2 + k * w / 6, h + 1, x)], 0.02, { tint: C.steel, seg: 6 }); } }
  // ---------- mega ramp ----------
  { const p = new Prof(0, 15, 0).line(5).arc(6, -42), drop1 = 15 - p.y, R2 = 11, d2 = R2 * (1 - Math.cos(42 * Math.PI / 180));
    p.line((15 - drop1 - d2) / Math.sin(42 * Math.PI / 180)).arc(R2, 0); p.line(6).arc(14, 27).line(2.2);
    p.pts.forEach((q) => { q[1] = Math.max(0, q[1]); });
    B.frame(61, 0.02, -90); B.extrude(p.pts, 8, { layer: L.WOOD, side: L.SLAT, sideTint: C.coral });
    const g = p.a + 11.5, q = new Prof(0, 2.7, 0).line(3).arc(9, -25), y1 = q.y, d3 = 9 * (1 - Math.cos(25 * Math.PI / 180)); q.line((y1 - d3) / Math.sin(25 * Math.PI / 180)).arc(9, 0); q.pts.forEach((r) => { r[1] = Math.max(0, r[1]); });
    B.frame(61, 0.02, -90 + g); B.extrude(q.pts, 8, { layer: L.WOOD, side: L.SLAT, sideTint: C.coral });
    B.megaKick = -90 + p.a; B.megaLand = -90 + g;
    const qz = -90 + g + q.a + 13; B.megaQ = qz;
    B.frame(61, 0, qz); B.quarter(13, 5.2, 5.9, 3, { layer: L.WOOD, side: L.SLAT, sideTint: C.coral, name: 'Mega coping' });
    for (const sg of [-1, 1]) { B.frame(61, 0, -90); const pts = p.pts.filter((r, i) => i % 2 === 0 && r[1] > 3); B.tube(pts.map((r) => B.P(sg * 3.95, r[1] + 1, r[0])), 0.03, { tint: C.steel }); for (const r of pts) B.tube([B.P(sg * 3.95, r[1], r[0]), B.P(sg * 3.95, r[1] + 1, r[0])], 0.022, { tint: C.steel, seg: 6 }); }
  }

  // ---------- edges of the world ----------
  B.frame(0, 0, 0);
  B.box(5, 0, 75.6, 141, 0.5, 0.8, { layer: L.SMOOTH, tint: C.cream, grind: true, edges: [0], name: 'The Seawall' });
  B.wall(-74, 76, 76, 76, -4, 0, 0, 1, { layer: L.ROCK, phys: false });
  for (const [x, z, w, d] of [[77.4, 75.2, 4, 5], [-73.97, 75.2, 4, 5], [-69, 77.4, 7, 5]]) B.box(x, -3, z, w, 15, d, { render: false, surf: SURF.WALL, under: false }); // close the corners where the wall meets the buildings
  const bld = (x, z, w, d, y, h, layer, tint) => { B.frame(x, y, z); B.box(0, 0, 0, w, h, d, { layer: L.PLASTER, side: layer, tint: C.dark, sideTint: tint, bevel: 0, surf: SURF.WALL, under: false }); B.box(0, h, 0, w + 0.5, 0.5, d + 0.5, { layer: L.PLASTER, tint, phys: false, bevel: 0.06 }); };
  const tints = [C.cream, C.pink, C.sand, C.mint, C.warm, C.coral, C.yellow]; let k = 3; const rnd = () => { k = (k * 16807) % 2147483647; return k / 2147483647; };
  for (let z = -160; z < 72;) { const d = 11 + rnd() * 9 | 0, h = 9 + rnd() * 16; const dd = Math.min(d, 74 - z); bld(-80, z + dd / 2, 16, dd - 0.02, hillY(z + dd / 2) - 3, h + 5, rnd() > 0.45 ? L.CONDO : L.APART, tints[rnd() * 7 | 0]); z += dd; }
  for (let z = -92; z < 74;) { const d = 13 + rnd() * 10 | 0, h = 8 + rnd() * 14, dd = Math.min(d, 75 - z); bld(84, z + dd / 2, 16, dd - 0.02, 0, h, [L.APART, L.CONDO, L.GLASS][rnd() * 3 | 0], tints[rnd() * 7 | 0]); z += dd; }
  for (let z = -160; z < -93;) { const d = 12 + rnd() * 8 | 0, dd = Math.min(d, -92 - z); bld(-38, z + dd / 2, 16, dd - 0.02, hillY(z + dd / 2) - 3, 13 + rnd() * 9, rnd() > 0.5 ? L.CONDO : L.APART, tints[rnd() * 7 | 0]); z += dd; }
  bld(-59, -165, 26, 10, 10, 17, L.APART, C.cream); bld(-33, -99, 26, 14, 2, 17, L.CONDO, C.mint); bld(33, -99, 26, 14, 2, 21, L.GLASS, C.white); bld(61, -99, 30, 14, 0, 26, L.CONDO, C.sand);
  // skyline, scenery only
  for (let i = 0; i < 60; i++) { const a = Math.PI + (i / 59) * Math.PI, r = 170 + rnd() * 190, x = Math.cos(a) * r * 1.15, z = -40 + Math.sin(a) * r, s = 14 + rnd() * 16, h = 18 + rnd() * rnd() * 95; if (z > 20) continue; B.frame(x, -4, z); B.box(0, 0, 0, s, h, s * (0.7 + rnd() * 0.6), { layer: L.PLASTER, side: [L.GLASS, L.APART, L.CONDO][rnd() * 3 | 0], sideTint: tints[rnd() * 5 | 0], tint: C.dark, bevel: 0, phys: false }); }

  // low walls that keep the levels apart
  const fence = (x0, z0, x1, z1, y) => { B.frame(0, y, 0); const l = Math.hypot(x1 - x0, z1 - z0), hz = x0 === x1; B.box((x0 + x1) / 2, 0, (z0 + z1) / 2, hz ? 0.35 : l, 0.62, hz ? l : 0.35, { layer: L.SMOOTH, tint: C.cream, grind: true, name: 'Terrace wall' }); };
  fence(-34.2, -42.2, -45.8, -42.2, U); fence(-19.8, -42.2, -7, -42.2, U); fence(7, -42.2, 23.3, -42.2, U); fence(30.7, -42.2, 45.8, -42.2, U);
  fence(45.8, -91, 45.8, -42.4, U); fence(45.8, -42, 45.8, 1.8, P); fence(20.7, 1.8, 21.8, 1.8, P); fence(7.2, 1.8, 8.3, 1.8, P); fence(44.2, 1.8, 45.6, 1.8, P);
  fence(-45.8, -61, -45.8, -42.4, U);

  // ---------- street furniture ----------
  const bench = (x, y, z, deg) => { B.frame(x, y, z, deg); B.box(0, 0.36, 0, 2.1, 0.08, 0.5, { layer: L.SLAT, grind: true, edges: [0, 2], name: 'Bench' }); for (const s of [-0.8, 0.8]) B.box(s, 0, 0, 0.1, 0.36, 0.42, { layer: L.METAL, tint: C.dark, phys: false }); B.box(0, 0, 0, 2, 0.36, 0.42, { render: false }); };
  bench(-24, P, -32, 0); bench(33, P, -31, 0); bench(-20, U, -52, 0); bench(20, U, -52, 0); bench(-6, 0, 68, 0); bench(8, 0, 68, 0); bench(26, 0, 68, 0); bench(-28, 0, 68, 0); bench(-42, 0, 12, 90);
  const table = (x, y, z, deg) => { B.frame(x, y, z, deg); B.box(0, 0.7, 0, 1.9, 0.07, 0.75, { layer: L.SLAT, grind: true, name: 'Picnic table' }); for (const s of [-0.65, 0.65]) { B.box(0, 0.4, s, 1.9, 0.06, 0.28, { layer: L.SLAT }); } for (const s of [-0.65, 0.65]) B.box(s, 0, 0, 0.09, 0.7, 1.3, { layer: L.METAL, tint: C.dark, phys: false }); B.box(0, 0, 0, 1.8, 0.69, 0.4, { render: false }); };
  table(30, U, -76, 0); table(-28, U, -78, 20); table(10, 0, 20, 90); table(-40, 0, 52, 0);
  B.frame(0, 0, 0);
  for (const [x, z, y] of [[-49, -140, 0], [-49, -110, 0], [-49, -80, 0], [-49, -50, 0], [-49, -20, 0], [-49, 10, 0], [-49, 40, 0], [-49, 68, 0]]) B.lamps.push({ x, y: hillY(z), z, a: -1 });
  for (const [x, z, y] of [[-10, -76, U], [10, -76, U], [-22, -47, U], [22, -47, U], [-12.6, -36, P], [12, -36, P], [-22, -4, P], [18, -2, P], [-15, 9, 0], [22, 10, 0], [-14, 38, 0], [24, 44, 0], [-44, 44, 0], [48, 12, 0], [48, 60, 0], [48, -30, 0], [74, -60, 0], [-20, 73, 0], [0, 73, 0], [20, 73, 0], [40, 73, 0]]) B.lamps.push({ x, y, z, a: 1 });
  for (const l of B.lamps) { B.frame(l.x, l.y, l.z); B.box(0, 0, 0, 0.26, 4, 0.26, { render: false, surf: SURF.WALL }); }
  for (const x of [-38, -14, 14, 36, 60]) B.trees.push({ x, y: 0, z: 71, kind: 'palm' }); for (const z of [-130, -96, -66, -36, -6, 24, 54]) B.trees.push({ x: -47.6, y: hillY(z), z, kind: 'palm' });
  for (const z of [-20, 10, 62]) B.trees.push({ x: 74, y: 0, z, kind: 'palm' });
  for (const t of B.trees) if (t.kind === 'palm') { B.frame(t.x, t.y, t.z); B.box(0, 0, 0, 0.3, 5, 0.3, { render: false, surf: SURF.WALL }); }
  for (const [x, z, y, c] of [[-55, -122, 0, 0], [-55, -58, 0, 1], [-55, -14, 0, 2], [-55, 42, 0, 3], [72, 20, 1, 4], [72, 27, 1, 1], [72, 56, 1, 0], [50, -70, 1, 2]]) { const yy = y ? 0 : hillY(z) - 0.14; B.props.push({ kind: 'car', x, y: yy, z, c, pitch: y ? 0 : Math.atan(hillY(z + 1) - hillY(z - 1)) / 2 }); B.frame(x, yy, z); B.box(0, 0.05, 0, 1.8, 0.75, 4.4, { render: false, surf: SURF.METAL, under: false }); B.box(0, 0.8, 0.1, 1.5, 0.55, 2.2, { render: false, surf: SURF.METAL, under: false }); }

  // ---------- paint and graffiti ----------
  const D = (id, x, y, z, w, h, n, deg = 0, o = {}) => B.decals.push({ id, x, y, z, w, h, n, deg, ...o }); // n: 'y' floor, or wall facing
  D('wave', -3, 0, 21, 9, 4.5, 'y'); D('logo', -26, P, 1.0 - 9, 6, 3, 'y', 180); D('logo', 0, U, -52, 9, 4.5, 'y', 180); D('stripe', 61, 0, qzero(B), 6, 3, 'y');
  D('sun', 10, 0, 54, 6, 6, 'y'); D('crack', -9, P, -14, 4, 4, 'y'); D('crack', 6, 0, 38, 5, 5, 'y', 60); D('crack', -30, U, -70, 4, 4, 'y', 30); D('stain', 2, P, -31, 4, 4, 'y'); D('stain', -20, 0, 48, 5, 5, 'y', 40); D('stain', 20, U, -60, 4, 4, 'y', 10);
  D('tag1', -13.5, P, -42, 9, 2.2, 's'); D('tag2', 15, P, -42, 11, 2.3, 's'); D('tag3', -39.9, P, -42, 9, 2.2, 's'); D('tag2', 46, 0, -20, 9, 2.1, 'e'); D('tag1', 46, 0, -62, 14, 3.6, 'e'); D('mural', 46, 0, -80, 18, 4.6, 'e'); D('tag3', 46, 0, -38, 9, 2.2, 'e');
  D('mural', 76, 0.6, 38, 14, 6, 'w'); D('mural2', -72, 1, 58, 16, 7, 'e'); D('mural2', 76, 0.6, -20, 15, 7, 'w'); D('poster', 27, P, -42, 1, 1, 's');
  for (let z = -152; z < 70; z += 6) D('dash', -59.3, hillY(z) - 0.14, z, 0.14, 2.6, 'y', 0, { slope: hillY(z + 1.3) - hillY(z - 1.3) });
  for (const z of [-72, 8, 58]) for (let i = 0; i < 9; i++) D('bar', -64.4 + i * 1.28, hillY(z) - 0.14, z, 0.55, 3, 'y', 0, { slope: hillY(z + 1.5) - hillY(z - 1.5) });
  for (let i = 0; i < 9; i++) D('dash', 70 - 0, 0, 12 + i * 7, 5, 0.12, 'y');
  B.spawn = { p: V(0, U, -74), yaw: Math.PI };
  B.city = {
    roads: [{ pts: [[-63.2, -148], [-63.2, 66], [-58.0, 66], [-58.0, -148]], n: 5, speed: 8.5, r: 2.6 }],
    walks: [{ pts: [[-43, 69.6], [43, 69.6], [43, 74.2], [-43, 74.2]], n: 3 }, { pts: [[-51.6, -140], [-51.6, 60], [-50.4, 60], [-50.4, -140]], n: 4 }, { pts: [[-38.4, -38], [38, -38], [38, -31], [28, -31], [28, -2.5], [-38.4, -2.5]], n: 3 }],
    riders: [{ kind: 'ramp', p: [35, 0, 33], yaw: -Math.PI / 2, axis: 'x', half: 4.4 }, { kind: 'ramp', p: [54.4, 3.7, 36], yaw: -Math.PI / 2, axis: 'x', half: 6 }, { kind: 'loop', y: 2.4, v: 5, pts: [[-21, -36], [21, -36], [21, -17], [9, -14], [9, -3.5], [-21, -3.5]] }],
    guard: { pts: [[-20, -79], [20, -79], [20, -57], [-20, -57]], zone: [-45, -91, 45, -42], y: 5, patience: 26 },
  };
  B.spots = PIER_SPOTS(B);
  B.races = [{ id: 'bomb', name: 'Signal Hill Bomb', text: 'Top of the hill to the harbor, through traffic', p: V(-59.5, 12.84, -156), yaw: Math.PI, gates: [[-60.4, -110, 4.5], [-61.5, -66, 4.5], [-60, -24, 4.5], [-60.5, 20, 4.5], [-60, 56, 4.5]], par: [23, 27, 34] }, { id: 'court', name: 'Courthouse to Sea', text: 'Three levels, any way you can', p: V(0, 5, -74), yaw: Math.PI, gates: [[3, -43, 3], [0, -14, 5], [-3, 3, 5], [5, 40, 5], [-10, 68, 5]], par: [18.5, 23, 31] }, { id: 'loop', name: 'Park Circuit', text: 'Two laps around the park', p: V(20, 0, 15), yaw: Math.PI / 2, laps: 2, gates: [[2, 13], [-12, 28], [-9, 53], [12, 54], [24, 36], [20, 15]], par: [32, 38, 50] }];
  B.meat = [{ id: 'mcourt', name: 'Jury duty', text: 'Get wrecked on the Courthouse stairs', p: V(3, 5, -74), yaw: Math.PI, goal: 9000 }, { id: 'mmega', name: 'Off The Launch', text: 'Miss the landing of the mega ramp', p: V(61, 15, -88), yaw: Math.PI, goal: 20000 }];
  return B;
}
const qzero = (B) => B.megaQ - 7;

// heading is a yaw where 0 looks to -Z and PI looks to +Z (toward the sea)
export const PIER_SPOTS = (B) => [
  { id: 'court', name: 'Courthouse 14', blurb: 'Big stairs, hubbas, handrail', p: V(0, 5, -74), yaw: Math.PI, r: 26, c: [0, -44] },
  { id: 'plaza', name: 'Harbor Plaza', blurb: 'Granite ledges and pads', p: V(-10, 2.4, -33), yaw: Math.PI, r: 24, c: [0, -16] },
  { id: 'park', name: 'Seawall Park', blurb: 'Banks, funbox, quarters', p: V(-3, 2.4, -3), yaw: Math.PI, r: 30, c: [2, 34] },
  { id: 'pool', name: 'The Kidney', blurb: 'Tiled pool with real coping', p: V(-28, 0, 19), yaw: Math.PI, r: 13, c: [-28, 32] },
  { id: 'mini', name: 'Mini ramp', blurb: 'Learn to pump and air', p: V(35, 0, 33), yaw: -Math.PI / 2, r: 9, c: [35, 33] },
  { id: 'vert', name: 'Vert ramp', blurb: 'Hold the stick up, go huge', p: V(56.5, 3.7, 36).setX(61 - 5.7 - 0.9), yaw: -Math.PI / 2, r: 12, c: [61, 36] },
  { id: 'mega', name: 'The Launch', blurb: '15 m roll-in, 11 m gap', p: V(61, 15, -88), yaw: Math.PI, r: 55, c: [61, -45] },
  { id: 'hill', name: 'Signal Hill', blurb: '230 m downhill bomb', p: V(-59.5, 12.84, -156), yaw: Math.PI, r: 100, c: [-59, -40] },
];

// Named gaps: leave the ground in A, touch down in B
export const PIER_GAPS = (B) => [
  { id: 'c14', name: 'Courthouse 14', pts: 1400, a: [-6, -50, 6, -41.5], b: [-6, -37.4, 6, -22] },
  { id: 'dbl', name: 'Double set', pts: 1200, a: [23.5, -48, 30.5, -41.5], b: [23.5, -35, 30.5, -22] },
  { id: 'h12', name: 'Harbor 12', pts: 1100, a: [9, -5, 20, 2.4], b: [9, 5.8, 20, 18] },
  { id: 'launch', name: 'The Launch', pts: 3000, a: [57, -70, 65, B.megaKick + 0.4], b: [57, B.megaLand, 65, B.megaLand + 26] },
  { id: 'bench', name: 'Kicker over the bench', pts: 700, a: [-32, -62, -28, -58.6], b: [-32, -57, -28, -46] },
  { id: 'spine', name: 'Spine transfer', pts: 900, a: [7.5, 30, 16.5, 33.7], b: [7.5, 33.75, 16.5, 38], two: true },
  { id: 'park', name: 'Kicker to kicker', pts: 800, a: [-14.4, 17, -11.6, 20], b: [-14.5, 21.9, -11.5, 27], two: true },
  { id: 'fun', name: 'Funbox gap', pts: 700, a: [-9, 22, 3, 29.4], b: [-9, 32.6, 3, 42], two: true },
];
export { C as COLORS };
