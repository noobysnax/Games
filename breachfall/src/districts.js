// The three districts outside the old compound (which fills the south-west quarter of the map):
//
//   z 96 +---------------------+----------------------+
//        | J  park & cemetery  | I  rail yard & docks |
//   z 48 +---------------------+----------------------+
//        |  the old compound   | H  downtown          |
//   z 0  +---------------------+----------------------+
//        x 0                  48                     96
//
// H opens from the street through a rusted roadblock (tier 2). H, I and J are open to each other. The park also
// connects back to the research block through a concrete gate (tier 3), so the whole map is a loop.

import { VOX, FY, ID } from './config.js';
import { hash3 } from './voxels.js';

export function buildDistricts(w, h) {
  const { v, box, brick, conc, blast, stripes, planksV, planksH, lamp, sphere, cyl, frame, crate, barrel, tree, streetLamp } = h;
  const { ASPHALT, DIRT, TILE, TIMBER, TIMBER_D, PLASTER, GLASS, BRICK, CONC, CONC_B, SHEET, HAZ2, HAZ3, BLK2, BLK3, LEAF, TRUNK, RUST, CRATE, GRASS, FABRIC, PAINT_B, PAINT_Y, LAMP, SCREEN, FUEL, STEEL } = ID;
  const PH = 4.5, G0 = FY - 2;
  const ground = (x0, z0, x1, z1, mat) => w.fill(v(x0), G0, v(z0), v(x1), FY, v(z1), mat);
  const grass = (x, y, z) => (hash3(x >> 3, 5, z >> 3) < 0.2 || y === G0 ? DIRT : GRASS);
  // a hollow box building shell: walls `t` metres thick, no floor or roof
  const shell = (x0, z0, x1, z1, y0, y1, mat, t = 0.375) => { box(x0, y0, z0, x1, y1, z1, mat); box(x0 + t, y0, z0 + t, x1 - t, y1, z1 - t, 0); };
  const car = (x, z, color, alongX = true, len = 4) => {
    const L = alongX ? len : 1.8, D = alongX ? 1.8 : len;
    box(x, 0.3, z, x + L, 0.95, z + D, color);
    const cx0 = alongX ? x + len * 0.25 : x + 0.1, cx1 = alongX ? x + len * 0.72 : x + 1.7, cz0 = alongX ? z + 0.1 : z + len * 0.25, cz1 = alongX ? z + 1.7 : z + len * 0.72;
    box(cx0, 0.95, cz0, cx1, 1.45, cz1, GLASS); box(cx0 + 0.12, 0.95, cz0 + 0.12, cx1 - 0.12, 1.33, cz1 - 0.12, 0); box(cx0, 1.33, cz0, cx1, 1.45, cz1, color);
    for (const a of [0.12, 0.7]) for (const s of [0, 1]) {
      const wx = alongX ? x + len * a : x + (s ? 1.6 : -0.05), wz = alongX ? z + (s ? 1.6 : -0.05) : z + len * a;
      box(wx, 0, wz, wx + (alongX ? 0.7 : 0.25), 0.65, wz + (alongX ? 0.25 : 0.7), BLK2);
    }
  };
  const container = (x, z, color, y = 0, alongX = true) => {
    const L = alongX ? 6 : 2.5, D = alongX ? 2.5 : 6;
    box(x, y, z, x + L, y + 2.6, z + D, color); box(x + 0.125, y + 0.125, z + 0.125, x + L - 0.125, y + 2.475, z + D - 0.125, 0);
    w.fill(v(x), FY + v(y), v(z), v(x + L), FY + v(y + 2.6), v(z + D), (xx, yy, zz) => (w.get(xx, yy, zz) === color && (alongX ? xx : zz) % 4 === 0 ? RUST : -1));
  };
  const bench = (x, z, alongX = true) => {
    const L = alongX ? 1.8 : 0.5, D = alongX ? 0.5 : 1.8;
    box(x, 0.4, z, x + L, 0.5, z + D, TIMBER); box(x, 0, z, x + 0.12, 0.4, z + 0.12, SHEET); box(x + L - 0.12, 0, z + D - 0.12, x + L, 0.4, z + D, SHEET);
  };

  /* ------------------------------------------------- outer wall and gates */
  box(48, 0, 0, 96, PH, 1, blast); box(0, 0, 95, 96, PH, 96, blast); box(0, 0, 48, 1, PH, 96, blast); box(95, 0, 0, 96, PH, 96, blast);
  // roadblock out of the street into downtown: rusted plate, tier 2
  box(47, 0, 2, 48, PH, 6, 0);
  box(47.25, 0, 2, 47.75, PH, 6, (x, y, z) => ((z + (y >> 3)) % 9 === 0 ? BLK2 : hash3(x >> 2, y >> 3, z >> 3) < 0.4 ? PAINT_Y : RUST));
  frame(47.25, 0, 2, 47.75, 2.9, 6, HAZ2, BLK2);
  // gate from the research block out into the park: concrete, tier 3
  box(30.4, 0, 47, 32.2, 2.75, 48, conc); frame(30.4, 0, 47, 32.2, 2.75, 48, HAZ3, BLK3);
  // chain-link fence between downtown and the docks, open at the cross street; low wall along the park
  box(48, 0, 47, 68, 2.5, 47.125, (x, y, z) => ((x + y) % 2 ? SHEET : -1)); box(74, 0, 47, 95, 2.5, 47.125, (x, y, z) => ((x + y) % 2 ? SHEET : -1));
  for (let x = 48; x < 95; x += 2) if (x < 68 || x >= 74) box(x, 0, 46.95, x + 0.125, 2.7, 47.2, SHEET);
  box(47.6, 0, 48, 48, 1.25, 69.5, brick); box(47.6, 0, 72.5, 48, 1.25, 95, brick);

  /* ------------------------------------------------------- H: downtown */
  // avenue, cross street, raised pavements
  for (let x = 49; x < 94; x += 3) w.fill(v(x), FY - 1, v(7.4), v(x + 1.5), FY, v(7.6), PLASTER);
  for (let z = 13; z < 46; z += 3) w.fill(v(70.9), FY - 1, v(z), v(71.1), FY, v(z + 1.5), PLASTER);
  const pave = (x0, z0, x1, z1) => w.fill(v(x0), FY, v(z0), v(x1), FY + 1, v(z1), (x, y, z) => (x % 8 === 0 || z % 8 === 0 ? CONC : CONC_B));
  pave(48, 1, 95, 4.5); pave(48, 10.5, 68, 11.5); pave(74, 10.5, 95, 11.5); pave(67, 11.5, 68, 47); pave(74, 11.5, 75, 47); pave(49.5, 12.5, 61.5, 21.5); pave(75.5, 13.5, 92.5, 28.5);
  // shop row along the south wall
  const SIGNS = [PAINT_B, FABRIC, PAINT_Y];
  let si = 0;
  for (const x0 of [50, 55.4, 60.8, 76, 81.4, 86.8]) {
    const x1 = x0 + 5.2, sign = SIGNS[si++ % 3];
    box(x0, 0.125, 1, x0 + 0.375, 3.2, 3.5, brick); box(x1 - 0.375, 0.125, 1, x1, 3.2, 3.5, brick);
    box(x0, 3.0, 1, x1, 3.2, 3.6, CONC); box(x0, 3.2, 3.3, x1, 3.8, 3.6, sign);
    box(x0 + 0.375, 0.125, 3.375, x1 - 0.375, 3.0, 3.5, GLASS); box(x0 + 2, 0.125, 3.375, x0 + 3.2, 2.2, 3.5, 0);
    box(x0 + 0.375, 0.125, 3.3, x1 - 0.375, 0.6, 3.5, brick); box(x0 + 2, 0.125, 3.3, x0 + 3.2, 0.6, 3.5, 0);
    box(x0, 2.5, 3.6, x1, 2.6, 4.3, (x, y, z) => ((x >> 2) & 1 ? sign : PLASTER));
    box(x0 + 0.6, 0.125, 1.2, x1 - 0.6, 1.0, 1.7, TIMBER); crate(x0 + 3.6, 2.2, 0.5, 0.125);
    lamp(x0 + 2.6, 2.87, 2.3, 0xffd9a8, 0.7);
  }
  // diner: chrome skirt, big windows, counter and booths
  shell(50, 13, 61, 21, 0.125, 3.0, PLASTER, 0.25);
  box(50, 0.125, 13, 61, 0.9, 13.25, SHEET); box(50, 0.9, 13, 61, 2.2, 13.25, GLASS); box(55, 0.125, 13, 56.2, 2.2, 13.25, 0);
  box(50, 0.9, 14.5, 50.25, 2.2, 19.5, GLASS); box(60.75, 0.125, 16, 61, 2.1, 17.2, 0);
  box(49.7, 3.0, 12.7, 61.3, 3.15, 21.3, SHEET); box(52, 3.15, 13, 59, 4.1, 13.4, FABRIC); box(52.4, 3.35, 12.95, 58.6, 3.9, 13.0, LAMP);
  box(51, 0.125, 18.4, 59, 1.05, 19.0, SHEET); box(50.9, 1.05, 18.3, 59.1, 1.12, 19.1, TILE);
  for (let x = 51.6; x < 59; x += 1.2) { cyl(x, 17.8, 0.125, 0.7, 0.07, SHEET); cyl(x, 17.8, 0.7, 0.8, 0.2, FABRIC); }
  box(50.25, 0.125, 19.9, 60.75, 3.0, 20.1, PLASTER); box(53, 0.125, 19.9, 54.1, 2.1, 20.1, 0);
  for (const x of [51, 53.6, 57.2, 59]) { box(x, 0.125, 13.5, x + 0.4, 1.1, 14.9, FABRIC); if (x === 51 || x === 57.2) box(x + 0.7, 0.75, 13.7, x + 1.5, 0.82, 14.7, TIMBER), box(x + 1.05, 0.125, 14.1, x + 1.15, 0.75, 14.2, SHEET); }
  lamp(53, 2.87, 16.5, 0xffe2b0, 1.1); lamp(58, 2.87, 16.5, 0xffe2b0, 1.1); barrel(60, 20.5, FUEL);
  // gas station: canopy on posts, three pumps, fuel drums. The pumps and drums explode.
  box(51, 3.6, 24, 63, 3.9, 28.5, SHEET); box(51, 3.9, 24, 63, 4.05, 24.2, FABRIC); box(51, 3.9, 28.3, 63, 4.05, 28.5, FABRIC);
  for (const [x, z] of [[51.4, 24.4], [62.3, 24.4], [51.4, 27.8], [62.3, 27.8]]) box(x, 0, z, x + 0.3, 3.6, z + 0.3, SHEET);
  box(52.5, 0, 25.7, 61.5, 0.2, 26.8, CONC);
  for (const x of [54, 57, 60]) { box(x - 0.3, 0.2, 26.05, x + 0.3, 1.7, 26.45, FUEL); box(x - 0.2, 1.2, 26.0, x + 0.2, 1.5, 26.05, SCREEN); box(x - 0.34, 1.7, 26.0, x + 0.34, 1.82, 26.5, BLK2); }
  for (const x of [54, 57, 60]) lamp(x, 3.47, 26.2, 0xdff0ff, 1.0);
  barrel(63.4, 29.2, FUEL); barrel(64.1, 29.5, FUEL); barrel(63.7, 28.5, RUST); box(64.6, 0, 23.6, 64.8, 4.6, 23.8, SHEET); box(64.0, 3.4, 23.55, 65.4, 4.6, 23.85, BLK2); box(64.1, 3.5, 23.5, 65.3, 4.5, 23.55, SCREEN);
  // apartment block: three storeys of brick. Only the ground floor can be walked, the rest is there to bring down.
  shell(76, 14, 92, 28, 0.125, 9.0, brick);
  for (const y of [3, 6]) box(76.375, y, 14.375, 91.625, y + 0.25, 27.625, planksH);
  box(75.8, 9.0, 13.8, 92.2, 9.25, 28.2, CONC); cyl(88.5, 24.5, 9.25, 10.2, 0.9, RUST); box(78, 9.25, 16, 79.2, 9.9, 17.2, SHEET);
  for (let f = 0; f < 3; f++) {
    for (let x = 77.5; x < 91; x += 3) { if (f === 0 && Math.abs(x - 83.5) < 1) continue; box(x, f * 3 + 1.0, 14, x + 1.2, f * 3 + 2.2, 14.375, GLASS); box(x, f * 3 + 1.0, 27.625, x + 1.2, f * 3 + 2.2, 28, GLASS); }
    for (let z = 15.6; z < 27; z += 3) { if (f === 0 && Math.abs(z - 20.6) < 1.2) continue; box(76, f * 3 + 1.0, z, 76.375, f * 3 + 2.2, z + 1.2, GLASS); box(91.625, f * 3 + 1.0, z, 92, f * 3 + 2.2, z + 1.2, GLASS); }
  }
  box(83.4, 0.125, 14, 84.6, 2.2, 14.375, 0); box(76, 0.125, 20.4, 76.375, 2.2, 21.6, 0);
  box(83, 2.3, 13.3, 85, 2.4, 14, FABRIC);
  box(76.375, 0.125, 19.9, 91.625, 3.0, 20.1, PLASTER); box(76.375, 0.125, 22, 91.625, 3.0, 22.2, PLASTER);
  for (const x of [80, 85.2, 88.4]) { box(x, 0.125, 14.375, x + 0.2, 3.0, 19.9, PLASTER); box(x, 0.125, 22.2, x + 0.2, 3.0, 27.625, PLASTER); }
  for (const x of [78, 82.5, 86.6, 90]) { box(x, 0.125, 19.9, x + 1.1, 2.1, 20.1, 0); box(x, 0.125, 22, x + 1.1, 2.1, 22.2, 0); }
  box(83.4, 0.125, 19.9, 84.6, 2.1, 20.1, 0);
  for (const [x, z] of [[77, 15], [81.5, 15.2], [86.5, 15], [89.5, 16], [77, 25.5], [82, 26], [86.4, 25.8], [90, 25.4]]) { box(x, 0.125, z, x + 1.9, 0.45, z + 0.9, TIMBER_D); box(x, 0.45, z, x + 1.9, 0.58, z + 0.9, FABRIC); }
  crate(78.6, 17.6, 0.6, 0.125); crate(87, 18, 0.7, 0.125); crate(79, 23, 0.6, 0.125); barrel(91, 21);
  lamp(78, 2.87, 21, 0xffd9a8, 0.9); lamp(84, 2.87, 21, 0xffd9a8, 0.9); lamp(90, 2.87, 21, 0xffd9a8, 0.9); lamp(84, 2.87, 17, 0xffd9a8, 0.8);
  // parking lot: bays, wrecks, a billboard
  for (let x = 50; x <= 66; x += 2.6) { w.fill(v(x), FY - 1, v(32.5), v(x + 0.1), FY, v(36.5), PLASTER); w.fill(v(x), FY - 1, v(41.5), v(x + 0.1), FY, v(45.5), PLASTER); }
  car(50.4, 32.8, PAINT_B, false); car(55.6, 32.6, RUST, false); car(63.4, 33, PAINT_Y, false, 4.6);
  car(53, 41.6, FABRIC, false); car(58.2, 41.8, SHEET, false); car(60.8, 41.5, PAINT_B, false);
  car(62, 37.6, RUST, true); barrel(66.3, 45.8, FUEL);
  box(52.2, 0, 46.3, 52.5, 6.2, 46.6, SHEET); box(57.5, 0, 46.3, 57.8, 6.2, 46.6, SHEET); box(51.5, 3.2, 46.25, 58.5, 6.2, 46.4, PLASTER);
  box(51.9, 3.5, 46.2, 54.6, 5.9, 46.25, FABRIC); box(55, 4.2, 46.2, 58.1, 4.6, 46.25, BLK2); box(55, 5.0, 46.2, 57.2, 5.4, 46.25, PAINT_B);
  // clock-tower plaza
  w.fill(v(75), G0, v(32), v(95), FY, v(46), (x, y, z) => (((x >> 3) + (z >> 3)) & 1 ? TILE : CONC_B));
  cyl(84.5, 39, 0, 0.6, 2.2, CONC, 3); cyl(84.5, 39, 0, 0.3, 1.9, GLASS); cyl(84.5, 39, 0, 1.7, 0.3, CONC); cyl(84.5, 39, 1.7, 1.85, 0.7, CONC_B); lamp(84.5, 1.85, 39, 0xbfe4ff, 0.8, 2);
  box(89.5, 0, 41.5, 92.5, 9.0, 44.5, brick); box(89.9, 0.125, 41.9, 92.1, 8.6, 44.1, 0); box(90.4, 0.125, 41.5, 91.6, 2.2, 41.9, 0);
  for (const [a, b, c, d] of [[90.2, 41.42, 91.8, 41.5], [90.2, 44.5, 91.8, 44.58]]) box(a, 6.8, b, c, 8.4, d, PLASTER);
  box(89.42, 6.8, 42.2, 89.5, 8.4, 43.8, PLASTER); box(90.9, 7.5, 41.38, 91.1, 8.2, 41.42, BLK2); box(90.9, 7.5, 41.38, 91.5, 7.62, 41.42, BLK2);
  box(89.3, 9.0, 41.3, 92.7, 9.2, 44.7, CONC); lamp(91, 9.2, 43, 0xffc070, 1.6, 4);
  bench(79, 35); bench(88, 35); bench(79, 43); bench(81.5, 38.2, false);
  for (const [x, z] of [[77, 33.5], [77, 44.5], [93, 33.5]]) { box(x - 0.7, 0, z - 0.7, x + 0.7, 0.45, z + 0.7, brick); box(x - 0.55, 0.3, z - 0.55, x + 0.55, 0.45, z + 0.55, DIRT); tree(x, z, 3.0, 1.6); }
  for (const [x, z, dx, dz] of [[52, 10.9, 0, -0.9], [64, 4.1, 0, 0.9], [78, 10.9, 0, -0.9], [90, 4.1, 0, 0.9], [67.5, 24, 0.9, 0], [74.4, 36, -0.9, 0], [67.5, 44, 0.9, 0], [58, 31.2, 0, 0.9]]) streetLamp(x, z, dx, dz);
  car(60, 5, FABRIC, true); car(82, 8.2, SHEET, true, 4.6); car(70.2, 28, PAINT_Y, false); barrel(94, 9.8, FUEL); barrel(49, 4.9); crate(93.6, 11.8, 0.8, 0.125);

  /* ------------------------------------------- I: rail yard and docks */
  // the line: gravel bed, sleepers, rails, three cars
  ground(48, 51.5, 95, 56.5, (x, y, z) => (hash3(x >> 1, y, z >> 1) < 0.5 ? DIRT : ASPHALT));
  for (let x = 48.6; x < 94.5; x += 0.75) box(x, 0, 52.3, x + 0.25, 0.125, 55.7, TIMBER_D);
  box(48.5, 0.125, 53.0, 94.6, 0.25, 53.125, RUST); box(48.5, 0.125, 54.875, 94.6, 0.25, 55, RUST);
  const bogies = (x0, x1) => { for (const x of [x0 + 0.6, x0 + 1.5, x1 - 2.1, x1 - 1.2]) for (const z of [52.85, 54.85]) box(x, 0.25, z, x + 0.6, 0.85, z + 0.3, BLK2); box(x0, 0.85, 52.7, x1, 1.05, 55.3, RUST); };
  bogies(52, 61); box(52, 1.05, 52.7, 61, 3.7, 55.3, (x, y, z) => (x % 4 === 0 ? TIMBER_D : RUST)); box(52.125, 1.05, 52.825, 60.875, 3.575, 55.175, 0);
  box(55, 1.05, 52.7, 58, 3.1, 52.825, 0); box(55, 1.05, 55.175, 57, 3.1, 55.3, 0); crate(52.6, 53.2, 0.8, 1.05); crate(59.6, 53.9, 0.7, 1.05); crate(53.5, 54.2, 0.6, 1.05);
  bogies(63.5, 72.5);
  { // tanker: a steel shell full of fuel. Explosives open it, and then it goes up.
    const Y = FY + v(2.3), Z = v(54), R = v(1.25);
    w.fill(v(63.8), Y - R, Z - R, v(72.2), Y + R, Z + R, (x, y, z) => { const d = Math.hypot(y + 0.5 - Y, z + 0.5 - Z); return d > R ? -1 : d > R - 2 || x < v(63.8) + 2 || x >= v(72.2) - 2 ? (x % 16 < 2 ? BLK2 : RUST) : FUEL; });
    box(67.6, 3.5, 53.6, 68.4, 3.8, 54.4, RUST);
  }
  bogies(75, 85); crate(75.6, 53, 0.9, 1.05); crate(76.8, 53.6, 0.9, 1.05); crate(76.1, 53.3, 0.8, 1.95); crate(80, 53, 1.0, 1.05); crate(81.4, 53.9, 0.7, 1.05); box(82.6, 1.05, 52.9, 84.6, 1.5, 55.1, TIMBER);
  // container yard: two rows of stacks with aisles between
  const CC = [PAINT_B, PAINT_Y, RUST, SHEET, FABRIC];
  let ci = 0;
  for (const z of [60, 66, 72, 78]) for (const x of [50, 58.5]) {
    const c = CC[ci++ % CC.length]; container(x, z, c);
    if ((ci * 7) % 3 !== 0) container(x + (ci % 2 ? 0.25 : 0), z, CC[(ci + 2) % CC.length], 2.6);
  }
  barrel(57.3, 61, FUEL); barrel(57.2, 73.4); crate(57, 67.2, 0.9); crate(65.2, 64, 0.8);
  // gantry crane with a container hanging from it: cut the cable or a leg
  for (const [x, z] of [[70, 62], [70, 82], [80, 62], [80, 82]]) { box(x, 0, z, x + 0.5, 8.5, z + 0.5, RUST); box(x - 0.3, 0, z - 0.3, x + 0.8, 0.3, z + 0.8, CONC); }
  box(70, 8.5, 62, 70.5, 9.0, 82.5, RUST); box(80, 8.5, 62, 80.5, 9.0, 82.5, RUST);
  for (const z of [62, 82]) { box(70, 5.5, z + 0.125, 80.5, 5.75, z + 0.375, RUST); }
  box(70, 8.4, 71.6, 80.5, 9.1, 72.4, PAINT_Y); box(74.3, 7.8, 71.3, 75.7, 8.4, 72.7, BLK2); box(74.9, 4.9, 71.9, 75.15, 7.8, 72.15, SHEET);
  container(72, 70.75, PAINT_B, 2.3); box(74.4, 4.9, 71.5, 75.6, 5.0, 72.5, SHEET);
  box(70.6, 6.2, 61.5, 72, 8.2, 62.6, PAINT_Y); box(70.7, 6.9, 61.45, 71.9, 7.8, 61.5, GLASS);
  // dock shed, open to the west
  box(84, 0, 60, 95, 5, 60.25, SHEET); box(84, 0, 79.75, 95, 5, 80, SHEET); box(83.6, 5, 59.6, 95, 5.125, 80.4, SHEET);
  for (let z = 62; z < 80; z += 3) box(84, 4.7, z, 95, 5, z + 0.25, TIMBER_D);
  for (const z of [60, 66.5, 73, 79.5]) box(84, 0, z, 84.3, 5, z + 0.3, RUST);
  for (const [x, z, s, y] of [[86, 61, 1.1, 0], [87.3, 61.2, 0.9, 0], [86.3, 61.1, 0.9, 1.1], [92, 62, 1.2, 0], [93.2, 63.4, 0.9, 0], [86, 77.4, 1.2, 0], [87.6, 78, 0.9, 0], [91.5, 77.6, 1.0, 0], [91.8, 77.8, 0.8, 1.0], [89, 66, 0.8, 0]]) crate(x, z, s, y);
  barrel(93.8, 75, FUEL); barrel(93.2, 75.7, FUEL); barrel(93.9, 76.2); barrel(85, 73.6, PAINT_B);
  for (const z of [65, 75]) { box(89.5, 4.2, z - 0.03, 89.56, 4.7, z + 0.03, BLK2); lamp(89.5, 4.1, z, 0xffd9a8, 1.3, 3); }
  // quay: low wall, bollards, a boat hauled out for repair
  box(48.5, 0, 86.4, 94.5, 0.5, 86.8, conc); box(66, 0, 86.4, 70, 0.5, 86.8, 0);
  for (let x = 50; x < 94; x += 5.5) cyl(x, 87.6, 0, 0.6, 0.22, BLK2);
  box(54, 0.5, 89.4, 64, 2.0, 92.6, planksV); box(54.25, 0.75, 89.65, 63.75, 2.0, 92.35, 0); box(53.2, 1.0, 90.4, 54, 2.0, 91.6, TIMBER_D);
  box(59.5, 2.0, 89.9, 63.2, 3.6, 92.1, PLASTER); box(59.75, 2.0, 90.15, 62.95, 3.45, 91.85, 0); box(59.5, 2.6, 90.4, 59.75, 3.2, 91.6, GLASS);
  for (const x of [55.5, 58.5, 61.5]) for (const z of [89.5, 92.3]) box(x, 0, z, x + 0.25, 0.5, z + 0.25, TIMBER_D);
  for (const [x, z, dx, dz] of [[49.5, 57.6, 0.9, 0], [66.8, 70, 0.9, 0], [82.5, 57.6, 0, 0.9], [72, 85.6, 0, -0.9], [92, 85.6, 0, -0.9], [49.5, 84, 0.9, 0]]) streetLamp(x, z, dx, dz);
  car(76, 86.9, RUST, true); crate(67, 91, 1.0); crate(68.2, 91.4, 0.7); barrel(81, 88, FUEL); barrel(81.8, 88.5);

  /* -------------------------------------------- J: park and cemetery */
  ground(1, 48, 47.6, 95, grass);
  ground(1, 70, 47.6, 72, DIRT); ground(23, 48, 25, 95, DIRT); ground(30.4, 48, 32.2, 50, DIRT);
  // bandstand
  cyl(12, 60, 0, 0.5, 3.0, TIMBER); cyl(12, 60, 0, 0.375, 2.6, TIMBER_D);
  for (let a = 0; a < 6; a++) { const x = 12 + Math.cos(a * 1.047) * 2.7, z = 60 + Math.sin(a * 1.047) * 2.7; box(x - 0.1, 0.5, z - 0.1, x + 0.1, 3.3, z + 0.1, TIMBER_D); }
  cyl(12, 60, 3.3, 3.5, 3.4, TIMBER_D); cyl(12, 60, 3.5, 3.8, 2.4, TIMBER); cyl(12, 60, 3.8, 4.1, 1.2, TIMBER_D); lamp(12, 3.17, 60, 0xffc98a, 1.2);
  // hedge maze
  const hedge = (x0, z0, x1, z1) => box(x0, 0, z0, x1, 1.7, z1, (x, y, z) => (hash3(x, y, z) < 0.93 ? LEAF : -1));
  for (const [a, b, c, d] of [[30, 50.5, 45.5, 51], [30, 61.5, 45.5, 62], [30, 50.5, 30.5, 55], [30, 57, 30.5, 62], [45, 50.5, 45.5, 62], [33, 53, 33.5, 59.5], [33, 53, 40, 53.5], [42, 51, 42.5, 56], [36, 55.5, 36.5, 61.5], [36, 55.5, 39.5, 56], [39, 58, 45, 58.5], [39, 58, 39.5, 59.5]]) hedge(a, b, c, d);
  box(37.4, 0, 59.4, 38.2, 0.9, 60.2, CONC); lamp(37.8, 0.9, 59.8, 0xbfe4ff, 0.7, 2);
  // trees, benches, lamps
  for (const [x, z, hh, r] of [[5, 51, 3.2, 1.8], [19, 51.5, 2.8, 1.5], [27.5, 55, 3.0, 1.6], [4, 64, 2.6, 1.5], [19.5, 63, 3.4, 1.9], [28, 67, 2.8, 1.5], [40, 66.5, 3.2, 1.8], [45.5, 68, 2.6, 1.4], [9, 74.5, 3.0, 1.6], [35, 75.5, 3.4, 1.9], [44.5, 77, 2.8, 1.5], [27, 79, 2.6, 1.4], [45, 86, 3.0, 1.7], [16, 68, 2.6, 1.4]]) tree(x, z, hh, r);
  bench(20.6, 72.3); bench(26, 72.3); bench(25.3, 58, false); bench(36, 69.3);
  for (const [x, z, dx, dz] of [[22.6, 69.4, 0.9, 0], [25.4, 80, -0.9, 0], [38, 72.6, 0, -0.9], [8, 69.4, 0, 0.9], [25.4, 52, -0.9, 0]]) streetLamp(x, z, dx, dz);
  // cemetery: railings, graves, a mausoleum, bare trees
  for (let x = 2; x < 22.2; x += 0.5) if (x < 11 || x >= 13) box(x, 0, 74.4, x + 0.125, 1.3, 74.525, SHEET);
  box(2, 1.0, 74.4, 11, 1.1, 74.525, SHEET); box(13, 1.0, 74.4, 22.2, 1.1, 74.525, SHEET);
  for (let z = 76.5; z < 85; z += 2.6) for (let x = 3.4; x < 21.5; x += 2.3) {
    const k = hash3(v(x), 3, v(z));
    if (k < 0.12) continue;
    if (k < 0.3) { box(x + 0.22, 0, z, x + 0.38, 1.3, z + 0.16, CONC); box(x, 0.8, z, x + 0.6, 0.96, z + 0.16, CONC); }
    else { box(x, 0, z, x + 0.6, 0.7 + k * 0.5, z + 0.2, k < 0.65 ? CONC : CONC_B); }
    if (k > 0.7) box(x - 0.1, 0, z + 0.3, x + 0.7, 0.125, z + 1.9, DIRT);
  }
  shell(4, 86.5, 9.5, 91.5, 0, 3.0, conc, 0.375); box(9.125, 0, 88.4, 9.5, 2.1, 89.6, 0); box(3.7, 3.0, 86.2, 9.8, 3.3, 91.8, CONC_B); box(5.5, 3.3, 87.5, 8, 3.6, 90.5, CONC);
  box(5, 0, 88.2, 7.4, 0.8, 89.8, CONC_B); lamp(6.2, 2.87, 89, 0xb8d8ff, 0.6);
  for (const [x, z] of [[12.5, 88], [19, 91.5], [20.5, 86.6]]) { box(x - 0.15, 0, z - 0.15, x + 0.15, 3.4, z + 0.15, TRUNK); box(x, 2.2, z - 0.1, x + 1.4, 2.4, z + 0.1, TRUNK); box(x - 1.1, 2.9, z - 0.08, x, 3.05, z + 0.08, TRUNK); }
  // chapel with a steeple, built against the north wall
  shell(28, 85, 42, 95, 0, 5.0, brick); box(28.375, 0, 94.625, 41.625, 5, 95, 0);
  box(27.7, 5.0, 84.7, 42.3, 5.25, 95, planksH); box(31, 5.25, 84.7, 39, 5.6, 95, planksH); box(33.5, 5.6, 84.7, 36.5, 5.95, 95, TIMBER_D);
  for (let x = 30.5; x < 42; x += 2.4) box(x, 4.75, 85.375, x + 0.25, 5.0, 94.625, TIMBER_D);
  shell(33.5, 82, 36.5, 85.375, 0, 9.0, brick); box(34.3, 0, 82, 35.7, 2.4, 82.375, 0); box(34.3, 0, 85, 35.7, 2.4, 85.375, 0);
  box(33.3, 9.0, 81.8, 36.7, 9.2, 85.6, CONC); box(34.4, 9.2, 82.9, 35.6, 9.9, 84.1, TIMBER_D); lamp(35, 8.87, 83.7, 0xffc070, 1.4, 3);
  for (const z of [87, 90, 93]) { box(28, 1.2, z, 28.375, 3.6, z + 0.9, GLASS); box(41.625, 1.2, z, 42, 3.6, z + 0.9, GLASS); }
  for (let z = 86.6; z < 92.5; z += 1.3) { for (const x of [29.2, 36.4]) { box(x, 0.4, z, x + 4.4, 0.5, z + 0.45, TIMBER); box(x, 0, z + 0.4, x + 4.4, 0.95, z + 0.5, TIMBER_D); } }
  box(33.6, 0, 93.4, 36.4, 1.0, 94.2, CONC_B); box(34.85, 1.0, 93.7, 35.15, 2.6, 93.8, TIMBER_D); box(34.3, 1.9, 93.7, 35.7, 2.1, 93.8, TIMBER_D);
  lamp(31, 4.62, 89.5, 0xffd9a8, 1.0); lamp(39, 4.62, 89.5, 0xffd9a8, 1.0);
  barrel(46.4, 93.6); crate(2, 93.4, 0.9); crate(2.2, 49, 0.8); barrel(46.6, 49.4, FUEL);
}

export const DISTRICT_ZONES = [
  { id: 'H', name: 'Downtown', rects: [[48, 1, 95, 47]], spawns: [[52, 7], [66, 8], [80, 6.2], [93, 7.5], [71, 20], [71, 40], [54, 39], [64, 31], [84.5, 34], [93, 30.5], [78, 30.5], [71, 31]] },
  { id: 'I', name: 'Rail Yard & Docks', rects: [[48, 47.2, 95, 95]], spawns: [[50, 58], [67, 58.5], [75, 66], [82, 58.5], [67.5, 84], [90, 84], [58, 84.5], [75, 91], [67.5, 74], [49.2, 70]] },
  { id: 'J', name: 'Park & Cemetery', rects: [[1, 48, 47.6, 95]], spawns: [[6, 54], [21, 56], [41, 64.5], [8, 68], [31, 74], [44, 91], [24, 84], [15, 93], [24, 62], [42, 80]] },
];
