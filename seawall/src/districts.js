// The other districts: Hillcrest campus, the Works, and an empty lot to build on. Same builder as the pier, so what you see is what you ride.
import { building } from './buildings.js';
import { Vector3 } from 'three';
import { Builder, Prof, L, rgb } from './builder.js';
import { SURF } from './collide.js';
import { buildPier, PIER_SPOTS, PIER_GAPS, COLORS as C } from './map.js';
const V = (x, y, z) => new Vector3(x, y, z), RAD = Math.PI / 180;

export const DISTRICTS = [
  { id: 'pier', name: 'Pier District', blurb: 'Courthouse, plaza, park, ramps and a hill' },
  { id: 'campus', name: 'Hillcrest Campus', blurb: 'Long steps, brick banks, an amphitheatre and a bowl' },
  { id: 'works', name: 'The Works', blurb: 'A drainage canal, loading docks and a warehouse park' },
  { id: 'lot', name: 'The Lot', blurb: 'Empty concrete. Build your own park on it' },
];

const CITY = [L.GLASS, L.APART, L.CONDO];
const kit = (B, seed) => {
  let k = seed; const rnd = () => { k = (k * 16807) % 2147483647; return k / 2147483647; }, tints = [C.cream, C.pink, C.sand, C.mint, C.warm, C.coral, C.yellow];
  const K = {
    rnd,
    bld: (x, z, w, d, y, h, layer, tint, g = 0, face) => CITY.includes(layer) ? building(B, x, z, w, d, y, h, layer, tint, { g, face: face || [[-Math.sign(x), 0], [0, -Math.sign(z)]] }) : K.shed(x, z, w, d, y, h, layer, tint),
    shed: (x, z, w, d, y, h, layer, tint) => { B.frame(x, y, z); B.box(0, 0, 0, w, h, d, { layer: L.PLASTER, side: layer, tint: C.dark, sideTint: tint, bevel: 0, surf: SURF.WALL, under: false }); B.box(0, h, 0, w + 0.5, 0.5, d + 0.5, { layer: L.PLASTER, tint, phys: false, bevel: 0.06 }); },
    row: (ax, at, from, to, y, layers, hmin = 9, hv = 12) => { const sg = Math.sign(at); for (let t = from; t < to - 0.5;) { let d = 12 + rnd() * 10 | 0; if (to - t - d < 6) d = to - t; const h = hmin + rnd() * hv, l = layers[rnd() * layers.length | 0], c = tints[rnd() * 7 | 0]; ax === 'x' ? K.bld(at + sg * 8, t + d / 2, 16, d - 0.02, y - 3, h + 3, l, c, 3, [[-sg, 0]]) : K.bld(t + d / 2, at + sg * 8, d - 0.02, 16, y - 3, h + 3, l, c, 3, [[0, -sg]]); t += d; } },
    skyline: (R) => { for (let i = 0; i < 64; i++) { const a = i / 64 * 6.283, r = R + 40 + rnd() * 170, s = 14 + rnd() * 16, h = 16 + rnd() * rnd() * 80; B.frame(Math.cos(a) * r, -4, Math.sin(a) * r); B.box(0, 0, 0, s, h, s * (0.7 + rnd() * 0.6), { layer: L.PLASTER, side: [L.GLASS, L.APART, L.CONDO][rnd() * 3 | 0], sideTint: tints[rnd() * 5 | 0], tint: C.dark, bevel: 0, phys: false }); } B.frame(0, 0, 0); B.rect(-420, -420, 420, 420, -3, { layer: L.ASPHALT, tint: [0.7, 0.72, 0.68], phys: false }); },
    wallTop: (x0, z0, x1, z1, y, name) => { B.frame(0, y, 0); const l = Math.hypot(x1 - x0, z1 - z0), hz = x0 === x1; B.box((x0 + x1) / 2, 0, (z0 + z1) / 2, hz ? 0.35 : l, 0.62, hz ? l : 0.35, { layer: L.SMOOTH, tint: C.cream, grind: true, name }); },
    rail: (b, n, h, run, up, o) => { const len = n * run; B.bar([[b, up, -1.1], [b, up, 0], [b, up - h, len], [b, up - h, len + 1.1]], { ...o, ground: (t, i) => i === 0 ? B.oy : i === 1 ? B.oy - h * t : B.oy - h }); },
    bench: (x, y, z, deg) => { B.frame(x, y, z, deg); B.box(0, 0.36, 0, 2.1, 0.08, 0.5, { layer: L.SLAT, grind: true, edges: [0, 2], name: 'Bench' }); for (const s of [-0.8, 0.8]) B.box(s, 0, 0, 0.1, 0.36, 0.42, { layer: L.METAL, tint: C.dark, phys: false }); B.box(0, 0, 0, 2, 0.36, 0.42, { render: false }); },
    tree: (x, y, z, kind = 'round') => { B.trees.push({ x, y, z, kind }); B.frame(x, y, z); B.box(0, 0, 0, 0.3, 5, 0.3, { render: false, layer: L.SLAT, surf: SURF.WALL }); },
    planter: (x, y, z, w, d, name = 'Planter ledge', trees = 1) => { B.frame(0, y, 0); B.box(x, 0, z, w, 0.42, d, { layer: L.GRANITE, tint: C.warm, grind: true, steel: true, name }); B.box(x, 0.42, z, w - 0.8, 0.05, d - 0.8, { layer: L.GRASS, bevel: 0, phys: false }); for (let i = 0; i < trees; i++) { const u = (i + 0.5) / trees - 0.5; K.tree(x + (w > d ? u * (w - 2) : 0), y + 0.42, z + (w > d ? 0 : u * (d - 2))); } },
    lamp: (x, y, z) => { B.lamps.push({ x, y, z, a: 1 }); B.frame(x, y, z); B.box(0, 0, 0, 0.26, 4, 0.26, { render: false, surf: SURF.WALL }); },
    car: (x, y, z, c, deg = 0) => { B.props.push({ kind: 'car', x, y, z, c, pitch: 0, yaw: deg * RAD }); B.frame(x, y, z, deg); B.box(0, 0.05, 0, 1.8, 0.75, 4.4, { render: false, surf: SURF.METAL, under: false }); B.box(0, 0.8, 0.1, 1.5, 0.55, 2.2, { render: false, surf: SURF.METAL, under: false }); },
    kicker: (x, y, z, deg, w = 2.6, a = 24, layer = L.WOOD) => { B.frame(x, y, z, deg); B.extrude(new Prof(0, 0, 0).arc(4, a).line(0.4).pts, w, { layer, side: layer }); },
    half: (cx, y, cz, w, R, h, F, dk, name, tint, deg = 90) => { const a = new Prof(0, 0, 0).arc(R, h >= R ? 90 : Math.acos(1 - h / R) / RAD); if (h > R) a.line(h - R); const l = a.a, up = a.pts.map((p) => [p[0] + dk + l + F, p[1], p[2]]), dn = a.pts.slice().reverse().map((p) => [dk + l - p[0], p[1], p[2]]); dn[0][2] = false; up[up.length - 1][2] = false; dn[dn.length - 1][2] = up[0][2] = true; const T = 2 * (dk + l) + F, r = deg * RAD; B.frame(cx - Math.sin(r) * T / 2, y + 0.02, cz - Math.cos(r) * T / 2, deg); B.extrude([[0, h, false], ...dn, ...up, [T, h, false]], w, { layer: L.WOOD, side: L.SLAT, sideTint: tint }); B.coping(w, h, dk, { dir: 1, name }); B.coping(w, h, T - dk, { name }); },
    bank: (h, ang, R1 = 4, R2 = 3) => { const s = Math.sin(ang * RAD), c = 1 - Math.cos(ang * RAD), p = new Prof(0, 0, 0).arc(R1, ang).line((h - (R1 + R2) * c) / s).arc(R2, 0); p.pts.forEach((q) => { q[1] = Math.min(h, Math.max(0, q[1])); }); return p; },
  };
  return K;
};
const D = (B) => (id, x, y, z, w, h, n, deg = 0, o = {}) => B.decals.push({ id, x, y, z, w, h, n, deg, ...o });

// ---------- Hillcrest campus ----------
function campus() {
  const B = new Builder(), K = kit(B, 11), U = 6, M = 3, X = 60, d = D(B);
  const ac = [-31, -13], AR = 11.2, AN = 48, ring = (r) => Array.from({ length: AN }, (_, i) => [ac[0] + Math.cos(i / AN * 6.28319) * r, ac[1] + Math.sin(i / AN * 6.28319) * r]);
  B.rect(-X, -76, X, -34, U, { layer: L.PAVER, tint: C.warm }); B.rect(-X, -34, X, 8, M, { layer: L.WALK, tint: C.sand }, [ring(AR)]);
  const bowl = []; for (let i = 0; i < 84; i++) { const t = i / 84 * Math.PI * 2, r = 1 + 0.17 * Math.cos(2 * t) + 0.05 * Math.cos(3 * t + 0.6); bowl.push([26 + 13 * Math.cos(t) * r, 38 + 8.6 * Math.sin(t) * r]); }
  B.rect(-X, 8, X, 58, 0, { layer: L.SMOOTH }, [bowl]); B.rect(-X, 58, X, 60, 0, { layer: L.WALK }); B.rect(-X, 60, X, 74, -0.14, { layer: L.ASPHALT }); B.wall(-X, 60, X, 60, -0.14, 0, 0, 1, { layer: L.GRANITE, tint: C.steel }); B.rail([V(-58, 0.005, 60), V(58, 0.005, 60)], 'ledge', { surf: SURF.CONCRETE, out: V(0, 0, 1), name: 'College Road curb' });
  B.rect(-X, 74, X, 78, 0, { layer: L.WALK }); B.wall(-X, 74, X, 74, -0.14, 0, 0, -1, { layer: L.GRANITE });
  const W = { layer: L.BRICK, tint: C.warm, surf: SURF.WALL }; B.wall(-X, -34, X, -34, M, U, 0, 1, W); B.wall(-X, 8, X, 8, 0, M, 0, 1, W);

  // Library: a long stoop, columns, and the upper terrace
  B.frame(0, U, 0); B.box(0, 0, -72.5, 60, 0.44, 7, { layer: L.GRANITE, tint: C.cream, grind: true, steel: true, edges: [2], name: 'Library stoop' }); B.box(0, 0, -79, 64, 15, 8, { layer: L.BRICK, side: L.CONDO, sideTint: C.pink, tint: C.dark, surf: SURF.WALL, bevel: 0 }); B.box(0, 8.4, -72.4, 60, 0.7, 6.6, { layer: L.PLASTER, tint: C.cream }); for (let i = 0; i < 11; i++) B.box(-28 + i * 5.6, 0.44, -70, 0.7, 8, 0.7, { layer: L.PLASTER, tint: C.cream, surf: SURF.WALL });
  for (const s of [-1, 1]) { K.planter(s * 15, U, -56, 2.4, 13, 'Library planter', 2); K.planter(s * 40, U, -58, 8, 3, 'Reading ledge', 1); K.bench(s * 27, U, -62, 0); }
  B.frame(0, U, 0); B.box(0, 0, -57, 3.2, 0.24, 7, { layer: L.GRANITE, tint: C.mint, grind: true, name: 'Library pad' }); B.bar([[-26, 0.4, -52], [-26, 0.4, -43]], { tint: C.coral, name: 'Terrace bar' }); B.box(27, 0, -50, 0.8, 0.46, 11, { layer: L.GRANITE, grind: true, steel: true, edges: [1, 3], name: 'Terrace ledge' });

  // The Long Steps: three fives with landings, hubba-height ledges down both sides
  { const n = 5, h = 1, run = 0.36, len = n * run, lan = 4.4; let z = -34, y = U; for (let i = 0; i < 3; i++) { B.frame(0, y, z); B.stairs(13, n, h, run); for (const s of [-1, 1]) B.hubba(s * 6.2, 0.6, h, len, 0.46, { name: 'Long Steps ledge', lead: i === 2 ? 1 : 2.2, tint: C.warm }); if (i === 1) K.rail(0, n, h, run, 0.62, { tint: C.steel, name: 'Long Steps rail' }); y -= h; z += len; if (i < 2) { B.frame(0, M, z + lan / 2); B.box(0, 0, 0, 13, y - M, lan, { layer: L.GRANITE, side: L.SMOOTH, bevel: 0 }); z += lan; } } B.longZ = z; }
  // Library 16 on the east, brick banks on the west
  B.frame(30, U, -34); { const len = B.stairs(11, 16, 3, 0.33); K.rail(0, 16, 3, 0.33, 0.64, { tint: C.yellow, name: 'Library 16' }); B.hubba(-5.2, 0.6, 3, len, 0.52, { name: 'Library hubba', tint: C.warm }); B.hubba(5.2, 0.6, 3, len, 0.52, { name: 'Library hubba', tint: C.warm }); }
  { const p = K.bank(3, 26); B.frame(-32, M, -34 + p.a, 180); B.extrude(p.pts, 34, { layer: L.BRICK, side: L.SMOOTH }); B.bankZ = -34 + p.a; }
  // Amphitheatre: ring seats down to a stage, with a smooth ramp cut on the open side
  { const T = [[AR, M], [AR - 1.3, M - 0.4], [AR - 2.6, M - 0.8], [AR - 3.9, M - 1.2]], fl = M - 1.6, up = V(0, 1, 0), g = { layer: L.GRANITE, tint: C.warm }; const pt = (r, i, y) => V(ac[0] + Math.cos(i / AN * 6.28319) * r, y, ac[1] + Math.sin(i / AN * 6.28319) * r), inn = (i) => V(-Math.cos(i / AN * 6.28319), 0, -Math.sin(i / AN * 6.28319)), ramp = (i) => i >= 3 && i < 13; // ramps toward +z
    for (let i = 0; i < AN; i++) { const j = i + 1, u0 = i * 1.4, u1 = u0 + 1.4;
      if (ramp(i)) { const r1 = AR - 5.2, s = V(0, AR - r1, 0).addScaledVector(inn(i + 0.5), 1.6).normalize(); B.quad(pt(AR, i, M), pt(AR, j, M), pt(r1, j, fl), pt(r1, i, fl), s, { layer: L.SMOOTH, tint: C.teal }, null, [[u0, 0], [u1, 0], [u1, 5], [u0, 5]]); for (const [e, k] of [[ramp(i - 1), i], [ramp(i + 1), j]]) if (!e) { const nn = V(-Math.sin(k / AN * 6.28319), 0, Math.cos(k / AN * 6.28319)).multiplyScalar(k === i ? 1 : -1); for (let q = 0; q < 4; q++) { const ra = AR - 1.3 * q, rb = ra - 1.3, ya = M - 0.4 * q - 0.4, hh = (r) => M - 1.6 * (AR - r) / 5.2; B.quad(pt(ra, k, hh(ra)), pt(rb, k, hh(rb)), pt(rb, k, ya), pt(ra, k, ya), nn.clone().negate(), g); B.quad(pt(ra, k, hh(ra)), pt(rb, k, hh(rb)), pt(rb, k, ya), pt(ra, k, ya), nn, g); } } continue; }
      T.forEach(([r, y], q) => { const y1 = y - 0.4, r1 = q < 3 ? T[q + 1][0] : AR - 5.2; B.quad(pt(r, i, y), pt(r, j, y), pt(r, j, y1), pt(r, i, y1), inn(i + 0.5), g, [inn(i), inn(j), inn(j), inn(i)], [[u0, 0], [u1, 0], [u1, 0.4], [u0, 0.4]]); B.quad(pt(r, i, y1), pt(r, j, y1), pt(r1, j, y1), pt(r1, i, y1), up, g, null, [[u0, 0], [u1, 0], [u1, 1.3], [u0, 1.3]]); }); }
    B.flat(ring(AR - 5.2), fl, { layer: L.PAVER, tint: C.pink });
    for (const [r, y] of T) { const pts = []; for (let i = 13; i <= AN + 3; i++) pts.push(pt(r, i, y + 0.005)); B.rail(pts, 'ledge', { surf: SURF.GRANITE, name: 'Amphitheatre step' }); }
    B.frame(ac[0], fl, ac[1]); B.box(-1.5, 0, -0.5, 4, 0.24, 2.6, { layer: L.WOOD, side: L.SLAT, grind: true, name: 'The stage' }); }
  // Quad: lawns with ledge edges, a covered walk, pads
  for (const [x, z, w, dd] of [[13, -9, 3, 14], [41, -14, 7, 3], [41, -3, 7, 3], [-11, -9, 3, 14]]) K.planter(x, M, z, w, dd, 'Quad ledge', 2);
  B.frame(0, M, 0); B.box(1, 0, -5, 3.4, 0.22, 6, { layer: L.GRANITE, tint: C.pink, grind: true, name: 'Quad pad' }); B.bar([[25, 0.38, -15], [25, 0.38, -5]], { tint: C.teal, name: 'Quad flat bar', square: true });
  for (let i = 0; i < 7; i++) for (const x of [48, 53]) B.box(x, 0, -31 + i * 6, 0.5, 3.6, 0.5, { layer: L.BRICK, tint: C.warm, surf: SURF.WALL }); B.box(50.5, 3.6, -13, 6.4, 0.35, 38, { layer: L.PLASTER, tint: C.cream }); B.box(56.5, 0, -13, 1, 0.46, 34, { layer: L.GRANITE, grind: true, steel: true, edges: [3], name: 'Covered walk ledge' });
  // quad to the sports level
  B.frame(-2, M, 8); { const len = B.stairs(12, 14, 3, 0.34); K.rail(-2, 14, 3, 0.34, 0.64, { tint: C.coral, name: 'Gym 14' }); K.rail(2, 14, 3, 0.34, 0.64, { tint: C.steel, name: 'Gym 14' }); B.hubba(-5.7, 0.6, 3, len, 0.5, { name: 'Gym hubba', tint: C.warm }); B.hubba(5.7, 0.6, 3, len, 0.5, { name: 'Gym hubba', tint: C.warm }); }
  { const l = 3.4 * Math.sin(Math.acos(1 - 3 / 3.4)); B.frame(-34, 0, 8 + l, 180); B.quarter(28, 3.4, 3, 0.001, { layer: L.SMOOTH, tint: C.mint, name: 'Field house coping' }); }
  { const p = K.bank(3, 28); B.frame(30, 0, 8 + p.a, 180); B.extrude(p.pts, 30, { layer: L.SMOOTH, tint: C.sand, side: L.SMOOTH }); }
  // Sports level: the bowl, a snake run of humps, the court
  B.pool(bowl, 0, 2.7, 2.6, { layer: L.SMOOTH, tint: rgb(0xe9e2d6), name: 'Basin coping' });
  B.frame(-30, 0, 34); B.frustum(5, 4, 0.95, 2.8, { tint: C.teal }); B.frame(-30, 0.95, 34); B.box(0, 0, 0, 0.6, 0.34, 4, { layer: L.GRANITE, grind: true, steel: true, edges: [1, 3], name: 'Pyramid ledge' });
  B.frame(-34, 0, 51); B.quarter(30, 2.4, 1.7, 2.4, { layer: L.SMOOTH, tint: C.coral, sideTint: C.cream, name: 'College coping' }); { const p = K.bank(1.5, 27, 3, 2); B.frame(2, 0, 51); p.line(2); B.extrude(p.pts, 14, { layer: L.BRICK, side: L.SMOOTH }); }
  B.frame(0, 0, 0); B.box(-8, 0, 34, 0.8, 0.46, 10, { layer: L.GRANITE, grind: true, steel: true, edges: [1, 3], name: 'Court ledge' }); B.box(-1, 0, 36, 3, 0.2, 6, { layer: L.WOOD, side: L.WOOD, grind: true, name: 'Court pad' }); B.bar([[-15, 0.42, 26], [-15, 0.42, 36]], { tint: C.yellow, name: 'Court bar' }); K.kicker(-46, 0, 24, 0); K.kicker(-46, 0, 33.4, 180); K.kicker(8, 0, 24, 0, 2.6, 22);

  K.row('x', -X, -76, 78, 0, [L.APART, L.CONDO], 15, 10); K.row('x', X, -76, 78, 0, [L.APART, L.CONDO], 15, 10); K.row('z', 78, -X, X, 0, [L.CONDO, L.APART, L.GLASS], 10, 12); K.bld(-46, -84, 28, 16, 0, 22, L.APART, C.sand); K.bld(46, -84, 28, 16, 0, 22, L.APART, C.cream); K.skyline(90);
  for (const [a, b] of [[-59.6, -49.3], [-14.7, -6.8], [6.8, 24.1], [35.9, 59.6]]) K.wallTop(a, -34.2, b, -34.2, U, 'Terrace wall'); for (const [a, b] of [[-59.6, -48.2], [-19.8, -8.2], [4.2, 14.8], [45.2, 59.6]]) K.wallTop(a, 7.8, b, 7.8, M, 'Quad wall');
  for (const [x, z, y] of [[-20, -48, U], [20, -44, U], [-50, -60, U], [50, -60, U], [-15, -28, M], [16, -25, M], [-48, 2, M], [45, -30, M], [-6, 2, M], [20, 2, M], [-22, 22, 0], [10, 28, 0], [44, 26, 0], [44, 52, 0], [-14, 56, 0], [14, 56, 0], [-50, 44, 0], [-40, 75.5, 0], [0, 75.5, 0], [40, 75.5, 0]]) K.lamp(x, y, z);
  for (const x of [-50, -30, -10, 10, 30, 50]) K.tree(x, 0, 76.6); for (const z of [-26, -4]) K.tree(-57, M, z); for (const [x, z] of [[-54, -44], [54, -44]]) K.tree(x, U, z);
  K.bench(-20, M, 2, 0); K.bench(20, M, -28, 0); K.bench(-52, 0, 40, 90); K.bench(8, 0, 56, 0); K.car(-44, -0.14, 72.8, 1, 90);
  d('wave', -30, 0, 22, 9, 4.5, 'y'); d('sun', -20, 0, 44, 6, 6, 'y'); d('logo', 0, U, -44, 9, 4.5, 'y', 180); d('tag1', 18, M, -34, 9, 2.2, 's'); d('tag3', -11, M, -34, 7, 2, 's'); d('tag2', 9.6, 0, 8, 9, 2.1, 's'); d('mural2', 60, 0.6, 38, 16, 7, 'w'); d('mural', -60, 0.6, 34, 16, 7, 'e'); d('crack', 20, M, 3, 4, 4, 'y'); d('stain', -20, U, -40, 4, 4, 'y'); d('crack', -46, 0, 46, 5, 5, 'y', 50);
  for (let x = -56; x < 58; x += 6) d('dash', x, -0.14, 67, 2.6, 0.14, 'y'); for (let i = 0; i < 9; i++) d('bar', 0, -0.14, 61.4 + i * 1.28, 3, 0.55, 'y');
  B.bounds = [-62, -82, 62, 82]; B.name = 'Hillcrest Campus';
  B.spots = [
    { id: 'lib', name: 'The Library', blurb: '16 stairs, big hubbas, long stoop', p: V(30, U, -64), yaw: Math.PI, r: 22, c: [30, -40] },
    { id: 'long', name: 'Long Steps', blurb: 'Three fives in a row', p: V(4, U, -64), yaw: Math.PI, r: 18, c: [0, -28] },
    { id: 'quad', name: 'The Quad', blurb: 'Lawns with ledges, pads, a covered walk', p: V(19, M, -30), yaw: Math.PI, r: 24, c: [22, -8] },
    { id: 'amph', name: 'Amphitheatre', blurb: 'Curved granite steps and a ramp in', p: V(-26.5, M, 5), yaw: 0.2, r: 14, c: ac },
    { id: 'gym', name: 'Gym 14', blurb: 'Two handrails side by side', p: V(-4, M, -14), yaw: Math.PI, r: 14, c: [-2, 10] },
    { id: 'basin', name: 'The Basin', blurb: 'A deep peanut bowl', p: V(26, 0, 23), yaw: Math.PI, r: 17, c: [26, 38] },
  ];
  B.gaps = [
    { id: 'l16', name: 'Library 16', pts: 1700, a: [25, -42, 35, -33.5], b: [25, -28.9, 35, -12] },
    { id: 'l5', name: 'Long Steps: all three', pts: 4200, a: [-6, -44, 6, -33.5], b: [-6, B.longZ - 0.2, 6, 4] },
    { id: 'l2', name: 'Long Steps: double', pts: 1500, a: [-6, -44, 6, -33.5], b: [-6, -26, 6, B.longZ - 0.2] },
    { id: 'g14', name: 'Gym 14', pts: 1400, a: [-8, 0, 4, 8.5], b: [-8, 12.6, 4, 26] },
    { id: 'kk', name: 'Field kickers', pts: 800, a: [-47.4, 24, -44.6, 26.6], b: [-47.5, 29, -44.5, 36], two: true },
    { id: 'amph', name: 'Amphitheatre drop', pts: 900, a: [-46, -26, -18, -22.6], b: [-37, -19, -25, -7] },
  ];
  B.city = { roads: [{ pts: [[-52, 64], [52, 64], [52, 69.4], [-52, 69.4]], n: 4, speed: 7.5, r: 2.4 }], walks: [{ pts: [[-50, -40], [50, -40], [50, -66], [-50, -66]], n: 4 }, { pts: [[5, -14], [9, 4], [22, 4], [30, -20], [17, -27]], n: 3 }, { pts: [[-54, 57], [54, 57], [54, 59], [-54, 59]], n: 3 }], guard: { pts: [[-24, -67.6], [24, -67.6], [24, -49], [-24, -49]], zone: [-45, -75, 45, -35], y: U, patience: 30 }, riders: [{ kind: 'loop', y: 0, v: 5, pts: [[-20, 18], [6, 18], [6, 46], [-12, 47], [-24, 42]] }, { kind: 'loop', y: M, v: 5.2, pts: [[7, -14], [7, 3], [18, 3], [18, -28], [8, -20]] }, { kind: 'loop', y: 0, v: 5, pts: [[-42, 40], [-20, 44], [-20, 24], [-42, 24]] }] };
  B.races = [{ id: 'finals', name: 'Late for Finals', text: 'Library to College Road', p: V(4, U, -64), yaw: Math.PI, gates: [[0, -44], [0, -9], [-3, 7, 3], [-2, 18], [-12, 42], [6, 56]], par: [17, 21, 28] }, { id: 'quadloop', name: 'Quad Circuit', text: 'Two laps round the sports level', p: V(-20, 0, 18), yaw: -Math.PI / 2, laps: 2, gates: [[4, 19], [7, 44], [-12, 47], [-24, 40], [-18, 20]], par: [26, 31, 41] }];
  B.meat = [{ id: 'mlib', name: 'Overdue', text: 'Throw yourself down the Library 16', p: V(27, U, -60), yaw: Math.PI, goal: 9000 }];
  return B;
}

// ---------- The Works ----------
function works() {
  const B = new Builder(), K = kit(B, 29), Y = 4, X = 56, Z = 88, d = D(B), half = 7;
  const p = K.bank(Y, 36, 4.5, 2.4), bw = p.a, lip = half + bw; B.lip = lip;
  const sect = [[-X, Y, false, L.ASPHALT]]; for (let i = p.pts.length - 1; i >= 0; i--) sect.push([-half - p.pts[i][0], p.pts[i][1], i > 0 && i < p.pts.length - 1 || i === 0, L.SMOOTH, C.sand]); p.pts.forEach((q, i) => sect.push([half + q[0], q[1], i < p.pts.length - 1, i === p.pts.length - 1 ? L.ASPHALT : L.SMOOTH, i === p.pts.length - 1 ? undefined : C.sand])); sect.push([X, Y, false, L.ASPHALT]); sect[1][2] = false; B.ribbon(sect, -Z, Z, 8, () => 0);
  // Spillway: a 13 m roll-in at the head of the canal; a tall quarter at the mouth
  { const q = new Prof(0, 13, 0).line(4).arc(7, -38), d1 = 13 - q.y, R = 13, d2 = R * (1 - Math.cos(38 * RAD)); q.line((13 - d1 - d2) / Math.sin(38 * RAD)).arc(R, 0); q.pts.forEach((r) => { r[1] = Math.max(0, r[1]); }); B.frame(0, 0.02, -Z); B.extrude(q.pts, 2 * lip - 1, { layer: L.SMOOTH, tint: C.warm }); B.spillEnd = -Z + q.a; }
  B.frame(0, 0, Z - 7.5); B.quarter(2 * lip - 1, 4.6, 5.6, 3, { layer: L.SMOOTH, tint: C.warm, name: 'Outfall coping' });
  // in the canal
  B.frame(0, 0, -8); B.frustum(4, 5, 1, 2.6, { tint: C.steel }); B.frame(0, 1, -8); B.bar([[0, 0.4, -4.4], [0, 0.4, 2.4]], { tint: C.yellow, name: 'Island rail', ground: () => 0.9 });
  B.frame(0, 0, 0); B.box(-2.6, 0, 26, 0.9, 0.44, 14, { layer: L.SMOOTH, tint: C.cream, grind: true, steel: true, edges: [1, 3], name: 'Canal ledge' }); B.bar([[3, 0.42, 20], [3, 0.42, 32]], { tint: C.coral, name: 'Canal pipe', r: 0.06 }); K.kicker(0, 0, 44, 0, 5, 25, L.WOOD); K.kicker(0, 0, 57.5, 180, 6, 22, L.WOOD); B.frame(0, 0, 0); B.box(0, 0, 50.4, 7, 0.5, 1.6, { layer: L.METAL, tint: C.coral, grind: true, name: 'Oil drum bench' });
  // two bridges over the canal
  for (const [z, w] of [[6, 7], [68, 6]]) { B.frame(0, Y, 0); B.box(0, 0, z, 2 * lip + 1.4, 0.18, w, { layer: L.SMOOTH, tint: C.steel, bevel: 0.01 }); for (const s of [-1, 1]) { B.box(0, 0.18, z + s * (w / 2 - 0.2), 2 * lip - 1, 0.5, 0.4, { layer: L.SMOOTH, tint: C.cream, grind: true, steel: true, name: 'Bridge wall' }); K.kickRamp?.(); B.frame(s * (lip + 0.7), Y, z, s > 0 ? 90 : -90); B.extrude([[0, 0.18, false], [1.4, 0, false]], w, { layer: L.SMOOTH, tint: C.steel, base: 0 }); B.frame(0, Y, 0); B.box(s * 4.6, -Y, z, 0.7, Y, 0.7, { layer: L.SMOOTH, tint: C.steel, surf: SURF.WALL }); } }
  // West yard: the warehouse, an open steel frame over a wooden park
  { const x0 = -53, x1 = -19, z0 = -46, z1 = 14; for (let z = z0; z <= z1; z += 12) { for (const x of [x0, x1]) { B.frame(x, Y, z); B.box(0, 0, 0, 0.5, 8, 0.5, { layer: L.METAL, tint: C.coral, surf: SURF.WALL }); } B.frame((x0 + x1) / 2, Y, z); B.box(0, 8, 0, x1 - x0 + 1, 0.7, 0.4, { layer: L.METAL, tint: C.coral, surf: SURF.WALL }); } for (let z = z0 + 1; z < z1; z += 6) { B.frame((x0 + x1) / 2, Y, z + 1.5); B.box(0, 8.7, 0, x1 - x0 + 2, 0.12, 3, { layer: L.METAL, tint: C.steel, surf: SURF.WALL, bevel: 0 }); }
    B.frame(0, Y, 0); B.box((x0 + x1) / 2, 0, z0 - 0.3, x1 - x0 + 1, 8, 0.5, { layer: L.BRICK, surf: SURF.WALL, bevel: 0 });
    K.half(-36, Y, -36, 14, 2.6, 2.1, 4.6, 1.4, 'Warehouse coping', C.teal); // half pipe across the back
    B.frame(-41, Y, 9.6); B.quarter(18, 2.4, 1.7, 1.6, { layer: L.WOOD, side: L.WOOD, name: 'Loft coping' }); B.frame(-36, Y, -10); B.frustum(3.6, 4.4, 0.9, 2.5, { layer: L.WOOD, tint: C.sand }); B.frame(-36, Y + 0.9, -10); B.box(-1.1, 0, 0, 0.5, 0.34, 4.4, { layer: L.GRANITE, grind: true, steel: true, edges: [1, 3], name: 'Shop ledge' }); B.frame(-36, Y, -10); B.bar([[1.2, 1.28, -4.9], [1.2, 1.28, 2.2]], { tint: C.yellow, name: 'Shop rail', ground: () => Y + 0.8 }); B.frame(0, Y, 0); B.box(-46.5, 0, -12, 3, 0.22, 7, { layer: L.WOOD, side: L.SLAT, grind: true, name: 'Pallet pad' }); B.box(-25.5, 0, -8, 0.8, 0.45, 9, { layer: L.GRANITE, grind: true, steel: true, edges: [1, 3], name: 'Warehouse ledge' }); }
  B.frame(-38, Y, 40); B.frustum(6, 6, 1.1, 3, { layer: L.SMOOTH, tint: C.teal }); B.frame(0, Y, 0); B.bar([[-28, 0.4, 26], [-28, 0.4, 38]], { tint: C.steel, name: 'Yard bar', square: true }); B.box(-46, 0, 58, 12, 0.44, 0.9, { layer: L.SMOOTH, tint: C.yellow, grind: true, steel: true, name: 'Jersey ledge' }); K.kicker(-22, Y, 56, 90, 3); 
  // East yard: loading docks, containers, a trailer
  B.frame(0, Y, 0); B.box(46, 0, -30, 14, 1.2, 40, { layer: L.SMOOTH, tint: C.warm, grind: true, steel: true, edges: [2, 3], name: 'Loading dock' }); { const q = K.bank(1.2, 16, 5, 3); B.frame(46, Y, -10 + q.a, 180); B.extrude(q.pts, 6, { layer: L.SMOOTH, tint: C.steel }); B.frame(39 - q.a, Y, -44, 90); B.extrude(q.pts, 5, { layer: L.SMOOTH, tint: C.steel }); }
  B.frame(39, Y + 1.2, -28, -90); { const len = B.stairs(6, 6, 1.2, 0.34); K.rail(0, 6, 1.2, 0.34, 0.6, { tint: C.coral, name: 'Dock 6' }); void len; }
  const box = (x, y, z, deg, t) => { B.frame(x, Y + y, z, deg); B.box(0, 0, 0, 2.5, 2.6, 6.2, { layer: L.METAL, tint: t, grind: true, name: 'Container', bevel: 0.03 }); };
  box(50, 0, 6, 0, C.coral); box(47.2, 0, 6, 0, C.teal); box(50, 2.6, 6, 0, C.yellow); box(48, 0, 16, 90, C.navy); box(28, 0, 26, 90, C.teal); box(28, 0, 29, 90, C.coral); box(50, 0, 62, 0, C.mint); box(47.2, 0, 62, 0, C.yellow); box(47.2, 2.6, 62, 0, C.coral);
  { const q = K.bank(2.6, 30, 4, 2.5); B.frame(28, Y, 24.7 - q.a, 0); B.extrude(q.pts, 5, { layer: L.WOOD, side: L.SLAT }); B.frame(28, Y, 30.3 + q.a, 180); B.extrude(q.pts, 5, { layer: L.WOOD, side: L.SLAT }); }
  B.frame(0, Y, 0); B.box(24, 0, -52, 2.6, 0.9, 11, { layer: L.WOOD, side: L.METAL, sideTint: C.navy, grind: true, steel: true, name: 'Flatbed' }); K.kicker(24, Y, -61.5, 0, 2.6, 26); B.frame(0, Y, 0); B.bar([[40, 0.5, 40], [40, 0.5, 52]], { tint: C.yellow, name: 'Water main', r: 0.09 }); B.box(30, 0, 60, 3, 0.24, 8, { layer: L.SMOOTH, tint: C.pink, grind: true, name: 'Yard pad' }); B.frame(40, Y, 77); B.quarter(28, 2.8, 2.2, 3, { layer: L.SMOOTH, tint: C.warm, side: L.SMOOTH, sideTint: C.coral, name: 'Fence line coping' }); B.frame(-38, Y, 77); { const q = K.bank(2, 32, 3.5, 2); q.line(3); B.extrude(q.pts, 28, { layer: L.BRICK, side: L.SMOOTH }); }
  // the Gutter: half of a huge concrete pipe
  { const R = 2.6, a = new Prof(0, 0, 0).arc(R, 78).pts, sg = [...a.slice().reverse().map((q) => [-q[0], q[1], q[2]]), ...a.slice(1)]; sg[0][2] = false; sg[sg.length - 1][2] = false; const w = a[a.length - 1][0]; B.frame(22, Y + 0.02, -21, 90); B.extrude(sg.map((q) => [q[0], q[1], q[2]]), 16, { layer: L.SMOOTH, tint: C.steel }); for (const s of [-1, 1]) B.coping(16, a[a.length - 1][1], s * w, { dir: -s, name: 'Gutter lip' }); }

  B.frame(0, 0, 0); for (const s of [-1, 1]) { B.wall(s * X, -Z, s * X, Z, Y, Y + 3, -s, 0, { layer: L.BRICK, surf: SURF.WALL }); K.row('x', s * X, -Z, Z, Y, [L.BRICK, L.APART, L.PLASTER], 9, 9); K.row('z', s * Z, -X, X, Y, [L.BRICK, L.PLASTER, L.CONDO], 14, 8); } K.skyline(110);
  for (const [x, z] of [[-20, -70], [20, -70], [-20, 22], [20, 14], [34, -8], [-52, 28], [36, 34], [-20, 66], [20, 52], [52, 30], [-52, 68], [-52, -56], [34, -66], [20, -40]]) K.lamp(x, Y, z); for (const [x, z] of [[-50, 48], [-30, 62], [-52, -66], [54, 76]]) K.tree(x, Y, z); K.car(-44, Y, -62, 4); K.car(-38, Y, -62, 3); K.car(-32, Y, -62, 0); K.car(36, Y, 4, 2);
  d('mural', -X, Y + 0.5, 40, 16, 7, 'e'); d('mural2', X, Y + 0.5, 36, 15, 7, 'w'); d('tag1', -36, Y + 0.6, -45.75 + 0.02, 14, 3.4, 's'); d('tag2', X, Y, -14, 10, 2.4, 'w'); d('tag3', X, Y, 66, 9, 2.3, 'w'); d('tag2', -X, Y, 4, 10, 2.4, 'e'); for (const [x, y, z] of [[0, 0, 14], [2, 0, -30], [-30, Y, 30], [30, Y, 44]]) d('crack', x, y, z, 5, 5, 'y', z * 7); d('stain', 1, 0, 38, 5, 5, 'y'); d('stain', -3, 0, -22, 6, 6, 'y'); d('wave', 0, 0, 62, 8, 4, 'y'); d('stripe', 22, Y, 6, 5, 2.6, 'y'); d('logo', 0, 0, 12, 8, 4, 'y', 180);
  B.bounds = [-58, -92, 58, 92]; B.name = 'The Works';
  B.spots = [
    { id: 'spill', name: 'The Spillway', blurb: '13 m of concrete into the canal', p: V(0, 13, -86.6), yaw: Math.PI, r: 26, c: [0, -56] },
    { id: 'canal', name: 'The Canal', blurb: 'Endless banks, a ledge, a kicker gap', p: V(0, 0, 12), yaw: Math.PI, r: 34, c: [0, 38] },
    { id: 'ware', name: 'The Warehouse', blurb: 'Half pipe, funbox and ledges under the roof', p: V(-36, Y, -25), yaw: Math.PI, r: 30, c: [-36, -14] },
    { id: 'dock', name: 'Loading Docks', blurb: 'Dock drops, the flatbed, the gutter', p: V(24, Y, -76), yaw: Math.PI, r: 28, c: [34, -34] },
    { id: 'cont', name: 'Container Row', blurb: 'Up the ramp, over the boxes', p: V(28, Y, 6), yaw: Math.PI, r: 22, c: [34, 30] },
  ];
  B.gaps = [
    { id: 'drum', name: 'Canal kicker gap', pts: 1200, a: [-3.5, 44, 3.5, 47], b: [-4, 53, 4, 66], two: true },
    { id: 'bridge', name: 'Off the bridge', pts: 1600, a: [-9, 2, 9, 10], b: [-7, 10.4, 7, 24] },
    { id: 'flat', name: 'Over the flatbed', pts: 1300, a: [22, -62, 26, -58.5], b: [21, -46.6, 27, -30] },
    { id: 'dock', name: 'Dock drop', pts: 600, a: [38.4, -50, 53, -9.8], b: [26, -50, 36.9, -8] },
    { id: 'boxes', name: 'Container hop', pts: 1200, a: [25, 14, 31, 25], b: [25, 30.2, 31, 40], two: true },
  ];
  B.city = { roads: [], walks: [{ pts: [[-20, 18], [-20, 72], [-54, 72], [-54, 18]], n: 3 }, { pts: [[19, 36], [36, 36], [36, 70], [19, 70]], n: 2 }], riders: [{ kind: 'ramp', p: [-36, Y, -36], yaw: -Math.PI / 2, axis: 'x', half: 6 }, { kind: 'loop', y: 0, v: 6, pts: [[-3, 14], [-3.6, 40], [5, 40], [6, 14]] }, { kind: 'loop', y: Y, v: 5, pts: [[-22, 20], [-22, 44], [-31, 50], [-31, 24]] }] };
  B.races = [{ id: 'flood', name: 'Flash Flood', text: 'Spillway to the outfall', p: V(0, 13, -86.6), yaw: Math.PI, gates: [[0, -52, 5], [5, -8, 4], [0, 14, 5], [0.5, 38, 5], [6, 52, 4], [0, 74, 6]], par: [15.5, 19, 26] }, { id: 'yard', name: 'Yard Laps', text: 'Two laps of both bridges', p: V(-20, Y, 0), yaw: Math.PI, laps: 2, gates: [[-19, 6], [0, 6, 3], [21, 8], [20, 44], [21, 66], [0, 68, 2.6], [-20, 64], [-20, 30]], par: [48, 57, 74] }];
  B.meat = [{ id: 'mspill', name: 'Washed out', text: 'Bail at speed on the Spillway', p: V(6, 13, -86.6), yaw: Math.PI, goal: 14000 }];
  return B;
}

// ---------- The Lot ----------
function lot() {
  const B = new Builder(), K = kit(B, 47), S = 34, d = D(B); B.rect(-S, -S, S, S, 0, { layer: L.SMOOTH }); K.wallTop(-S, -S + 0.2, S, -S + 0.2, 0, 'Lot wall'); K.wallTop(-S, S - 0.2, S, S - 0.2, 0, 'Lot wall'); K.wallTop(-S + 0.2, -S, -S + 0.2, S, 0, 'Lot wall'); K.wallTop(S - 0.2, -S, S - 0.2, S, 0, 'Lot wall');
  B.frame(0, 0, 0); for (const [x0, z0, x1, z1] of [[-46, -46, 46, -S], [-46, S, 46, 46], [-46, -S, -S, S], [S, -S, 46, S]]) B.rect(x0, z0, x1, z1, 0, { layer: L.ASPHALT }); for (const s of [-1, 1]) { K.row('x', s * 46, -46, 46, 0, [L.APART, L.BRICK, L.CONDO], 8, 10); K.row('z', s * 46, -46, 46, 0, [L.APART, L.CONDO, L.GLASS], 8, 12); } K.skyline(70);
  for (const x of [-32, 0, 32]) for (const z of [-36, 36]) K.lamp(x, 0, z); for (const z of [-14, 14]) for (const x of [-36, 36]) K.lamp(x, 0, z); for (const [x, z] of [[-40, -40], [40, -40], [-40, 40], [40, 40], [-40, 0], [40, 0]]) K.tree(x, 0, z); K.car(40, 0, 18, 1); K.car(-40, 0, -18, 3);
  d('logo', 0, 0, 0, 10, 5, 'y', 180); d('mural', 46, 0.5, 0, 16, 7, 'w'); d('mural2', -46, 0.5, 6, 16, 7, 'e'); d('crack', 14, 0, 12, 5, 5, 'y', 20); d('stain', -16, 0, -10, 5, 5, 'y');
  B.bounds = [-52, -52, 52, 52]; B.name = 'The Lot'; B.spots = [{ id: 'lot', name: 'The Lot', blurb: 'Your park goes here', p: V(0, 0, -26), yaw: Math.PI, r: 40, c: [0, 0] }]; B.gaps = []; B.races = []; B.meat = []; B.city = { roads: [], walks: [], riders: [] };
  return B;
}

export function buildMap(id = 'pier') {
  let B; if (id === 'campus') B = campus(); else if (id === 'works') B = works(); else if (id === 'lot') B = lot(); else { B = buildPier(); id = 'pier'; B.sea = true; B.bounds = [-73, -165, 76, 78]; B.name = 'Pier District'; B.gaps = PIER_GAPS(B); }
  B.id = id; return B;
}
void PIER_SPOTS;
