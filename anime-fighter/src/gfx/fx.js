// Particles, ribbons, projectiles and the ten super set-pieces. Positions are world metres (x = sim/100 - 8).
import { hex, clamp, mix, TAU, rand, norm, add, mul, sub, len } from './math.js';
import { B } from './rig.js';

export const SH = { glow: 0, spark: 1, ring: 2, smoke: 3, leaf: 4, card: 5, kite: 6, star: 7, shard: 8, burst: 9, rain: 10, slash: 11, crack: 12, disc: 13, flame: 14 };
const MAX = 1500, F = 16;
const R = Math.random, rr = (a, b) => a + R() * (b - a), pick = a => a[Math.floor(R() * a.length)];
const lin = (h, k = 1) => hex(h).map(v => v * v * k);
const wx = x => x / 100 - 8, wy = y => y / 100;

// look of each effect family: spark colours, debris shape, smoke tint
export const THEME = {
  wind: { c: ['#7fffe0', '#d8fff4', '#2fd0b4'], d: 'leaf', dc: ['#d8fff4', '#ff8a3c'], s: '#c8f4ea' }, kites: { c: ['#ffb03a', '#7fffe0', '#fff1c0'], d: 'kite', dc: ['#ff7a2c', '#2fd0b4', '#ffd35a', '#f4efe0'], s: '#ffe0b8' },
  star: { c: ['#ffe08a', '#a8c4ff', '#fff8e0'], d: 'star', dc: ['#ffe9a8', '#a8c4ff'], s: '#8a9ae8' }, eclipse: { c: ['#b8a0ff', '#ffe08a', '#6a5aff'], d: 'star', dc: ['#e0d0ff'], s: '#5a4ab8' }, beam: { c: ['#fff0b0', '#8ab4ff', '#ffffff'], d: 'star', dc: ['#fff0b0', '#c0d4ff'], s: '#8aa0f0' },
  fire: { c: ['#ffb040', '#ff6a1c', '#fff0b0'], d: 'flame', dc: ['#ff8a2a', '#ff5a1a'], s: '#5a4440' }, steam: { c: ['#fff0d8', '#ffb868', '#ffffff'], d: 'smoke', dc: ['#f0e8e0'], s: '#f4ece4' }, meltdown: { c: ['#fff4c0', '#ff7a1c', '#ff3a10'], d: 'flame', dc: ['#ffb040', '#ff5a1a', '#ff2a10'], s: '#6a4038' },
  rain: { c: ['#8fe8ff', '#dff8ff', '#4aa8ff'], d: 'spark', dc: ['#a8f0ff'], s: '#a8c8e8' }, storm: { c: ['#e0f4ff', '#7ad0ff', '#b8a0ff'], d: 'spark', dc: ['#ffffff', '#9ae4ff'], s: '#8aa0d0' },
  leaf: { c: ['#b8ff6a', '#6affa8', '#f4ffc0'], d: 'leaf', dc: ['#7ac84a', '#4a9a3a', '#c8e06a'], s: '#8aa878' }, overgrowth: { c: ['#c8ff7a', '#5affb0', '#ffb0d8'], d: 'leaf', dc: ['#7ac84a', '#ff9ac8', '#c8e06a'], s: '#7a9a68' },
  wave: { c: ['#a8f0ff', '#ffe9a0', '#ffffff'], d: 'glow', dc: ['#8adcff', '#e0fbff'], s: '#c8ecf8' }, chain: { c: ['#ffe9a0', '#d8e8f0', '#ffffff'], d: 'spark', dc: ['#ffe9a0'], s: '#b8c8d0' }, maelstrom: { c: ['#7ae0ff', '#ffe9a0', '#ffffff'], d: 'glow', dc: ['#5ac8ff', '#d0f8ff'], s: '#a8e0f4' },
  magic: { c: ['#ff7ac8', '#ffe08a', '#d0a0ff'], d: 'card', dc: ['#ff4f9a', '#7a5aff', '#ffd35a'], s: '#a070c8' }, finale: { c: ['#ffe08a', '#ff7ac8', '#ffffff'], d: 'card', dc: ['#ff4f9a', '#7a5aff', '#ffd35a', '#2fd0c4'], s: '#c890d8' },
  glass: { c: ['#a8fbff', '#ffd8a0', '#ffffff'], d: 'shard', dc: ['#8af0f4', '#d0ffff', '#5ac8d0'], s: '#e8d0b0' }, sand: { c: ['#ffd890', '#fff0c8', '#e8a860'], d: 'smoke', dc: ['#e8c08a', '#d8a870'], s: '#e0b880' }, shatter: { c: ['#a8fbff', '#ffffff', '#ffb8e0'], d: 'shard', dc: ['#8af0f4', '#ffffff', '#ffc890'], s: '#e8d8c8' },
  metal: { c: ['#ffd060', '#fff4d0', '#ff9a30'], d: 'spark', dc: ['#ffd060'], s: '#a8a49c' }, fullload: { c: ['#ffd060', '#ffffff', '#ff7a30'], d: 'spark', dc: ['#ffd060', '#fff0c0'], s: '#b0a898' },
  ember: { c: ['#ff9a3a', '#ffd890', '#ff4a1a'], d: 'flame', dc: ['#ff7a24', '#ff4a1a'], s: '#3a2a30' }, lastember: { c: ['#ffb84a', '#ff4a1a', '#fff0c8'], d: 'flame', dc: ['#ff8a2a', '#ff3a10', '#ffd060'], s: '#33222a' },
  hit: { c: ['#ffe9a8', '#ffffff', '#ffb050'], d: 'spark', dc: ['#ffe0a0'], s: '#d8ccc0' }, throw: { c: ['#ffe9a8', '#ffffff', '#ffb050'], d: 'smoke', dc: ['#d8ccc0'], s: '#d8ccc0' },
};
const PROJFX = { orbit: 'star', star: 'star', bolt: 'storm', hare: 'leaf', seed: 'leaf', spore: 'leaf', card: 'magic', cardlet: 'magic', shard: 'glass', arc: 'ember' };

export class FX {
  constructor() { this.p = []; this.data = new Float32Array(MAX * F); this.n = 0; this.lights = []; this.rib = [new Ribbon(), new Ribbon()]; this.q = 1; this.dim = 0; this.reduce = false; this.r = rand(7); }
  clear() { this.p.length = 0; this.lights.length = 0; this.rib.forEach(r => r.clear()); this.dim = 0; }
  // one particle: pos, vel, size s0->s1, colour (linear, may exceed 1), alpha, life seconds, shape, options
  add(o) { if (this.p.length >= MAX * this.q) this.p.shift(); this.p.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0.1, s1: null, c: [1, 1, 1], a: 1, l: 0.4, t: 0, sh: 0, add: 1, g: 0, dr: 0, rot: 0, sp: 0, flip: 0, fl: 0, st: 0, sd: R(), dl: 0, in: 0, ...o }); }
  light(x, y, z, c, r, l) { if (this.lights.length > 7) this.lights.shift(); this.lights.push({ x, y, z, c, r, l, t: 0 }); }

  sparks(x, y, z, n, c, { sp = 5, dir = 0, up = 0.4, s = 0.12, l = 0.35, spread = 1, k = 3 } = {}) { n = Math.ceil(n * this.q); for (let i = 0; i < n; i++) { const a = R() * TAU, v = sp * rr(0.3, 1.2); this.add({ x, y, z, vx: Math.cos(a) * v * spread + dir * sp * 0.7, vy: Math.sin(a) * v * spread + up * sp, vz: rr(-0.5, 0.5) * v, s: s * rr(0.5, 1.2), s1: 0.01, c: lin(pick(c), k), l: l * rr(0.6, 1.4), sh: SH.spark, st: 0.12, g: 7, dr: 2.4 }); } }
  smoke(x, y, z, n, c, { sp = 1, s = 0.3, l = 0.7, up = 0.6, a = 0.55, w = 0.3 } = {}) { n = Math.ceil(n * this.q); for (let i = 0; i < n; i++) this.add({ x: x + rr(-w, w), y: y + rr(0, 0.15), z: z + rr(-0.25, 0.25), vx: rr(-1, 1) * sp, vy: rr(0.2, 1) * up, vz: rr(-0.4, 0.4) * sp, s: s * rr(0.5, 0.8), s1: s * rr(1.3, 1.9), c: lin(c, 0.8), a, l: l * rr(0.7, 1.3), sh: SH.smoke, add: 0, dr: 2.5, rot: R() * 6, sp: rr(-1, 1) }); }
  debris(x, y, z, n, T, { sp = 4, dir = 0, up = 3, s = 0.13, l = 0.8 } = {}) {
    n = Math.ceil(n * this.q); const sh = SH[T.d]; const solid = ['leaf', 'card', 'kite', 'shard'].includes(T.d);
    for (let i = 0; i < n; i++) { const a = R() * TAU, v = sp * rr(0.4, 1.1); this.add({ x, y, z, vx: Math.cos(a) * v + dir * sp * 0.5, vy: Math.sin(a) * v * 0.7 + up * rr(0.4, 1), vz: rr(-1, 1) * v * 0.5, s: s * rr(0.7, 1.4) * (T.d === 'flame' || T.d === 'smoke' ? 2 : 1), s1: T.d === 'smoke' ? s * 4 : solid ? s * 0.8 : 0.02, c: lin(pick(T.dc), solid ? 1.1 : 2.4), a: solid ? 1 : 0.9, l: l * rr(0.6, 1.3), sh, add: solid || T.d === 'smoke' ? 0 : 1, g: solid ? 6 : T.d === 'flame' ? -3 : 3, dr: solid ? 1.6 : 2.2, rot: T.d === 'flame' ? 0 : R() * 6, sp: solid ? rr(-9, 9) : 0, flip: solid ? rr(3, 9) : 0, st: T.d === 'spark' ? 0.12 : 0 }); }
  }
  ring(x, y, z, r, c, { l = 0.35, flat = 0, a = 0.9, k = 2.4, r0 = 0.15 } = {}) { this.add({ x, y, z, s: r * r0, s1: r, c: lin(c, k), a, l, sh: SH.ring, fl: flat, ease: 1 }); }
  burst(x, y, z, r, c, l = 0.2, k = 2.6) { this.add({ x, y, z: z + 0.3, s: r * 0.55, s1: r, c: lin(c, k), l, sh: SH.burst, ease: 1, rot: R() * 6, add: 0.75 }); }
  slash(x, y, z, r, c, rot, dir, l = 0.18, k = 2.8) { this.add({ x, y, z: z + 0.35, s: r * 0.8, s1: r * 1.12, c: lin(c, k), l, sh: SH.slash, rot, flip: 0, mx: dir, ease: 1, add: 0.85 }); }
  crack(x, r, c, l = 1.6) { this.add({ x, y: 0.03, z: 0.1, s: r * 0.7, s1: r, c: lin(c, 1.8), a: 0.9, l, sh: SH.crack, fl: 1, ease: 1, rot: R() * 6 }); }

  impact(fx, x, y, power, dir, dmg = 40) {
    const T = THEME[fx] || THEME.hit, P = clamp(power, 1, 4), z = 0.25; const c = T.c;
    this.burst(x, y, z, 0.32 + P * 0.15, c[0], 0.09 + P * 0.025, 1.7); this.add({ x, y, z: z + 0.35, s: 0.4 + P * 0.2, s1: 0.1, c: lin(c[1], 1.6), l: 0.12, sh: SH.star, rot: rr(-0.4, 0.4) });
    this.sparks(x, y, z, 7 + P * 7, c, { sp: 3.4 + P * 1.8, dir: dir * 0.8, s: 0.09 + P * 0.02 }); if (P >= 2) { this.ring(x, y, z, 0.6 + P * 0.32, c[0], { l: 0.28 }); this.debris(x, y, z, 3 + P * 3, T, { sp: 2.4 + P, dir }); }
    if (P >= 3) { this.smoke(x, y - 0.2, z, 5, T.s, { sp: 2, s: 0.34 }); this.ring(x, y, z, 1.9, '#ffffff', { l: 0.4, a: 0.5 }); this.sparks(x, y, z, 14, ['#ffffff'], { sp: 10, dir, s: 0.1, l: 0.25 }); }
    this.light(x, y, 1.0, lin(c[0], 1.4 + P * 0.7), 2.2 + P * 0.7, 0.16 + P * 0.04);
  }
  dust(x, n = 5, c = '#cbbfb2', s = 0.26) { this.smoke(wx(x), 0.05, 0.15, n, c, { sp: 1.6, s, up: 0.5, l: 0.5, a: 0.4 }); }

  event(e, m, actors) {
    const x = wx(e.x ?? 800), y = wy(e.y ?? 90); const f = m.p[e.side]; const dir = f ? -f.facing : 0; const A = actors[e.side];
    switch (e.type) {
      case 'hit': { const a = m.p[1 - e.side]?.move; const multi = a?.super && a.hits > 1; this.impact(e.fx, x + (multi ? rr(-0.3, 0.3) : 0), y + (multi ? rr(-0.35, 0.35) : 0), multi ? 1.2 : e.power + (e.dmg > 140 ? 1 : 0), dir, e.dmg); break; }
      case 'block': this.sparks(x, y, 0.3, 7, e.wrong ? ['#ffb060', '#ff8040'] : ['#a8d8ff', '#ffffff'], { sp: 3.4, dir: dir * 0.5, l: 0.22 }); this.ring(x, y, 0.3, 0.55, e.wrong ? '#ff9a50' : '#7ac0ff', { l: 0.2 }); this.add({ x, y, z: 0.35, s: 0.55, s1: 0.75, c: lin(e.wrong ? '#ff9a50' : '#7ac0ff', 1.3), a: 0.6, l: 0.16, sh: SH.disc }); break;
      case 'perfect': this.ring(x, y, 0.3, 1.7, '#7affff', { l: 0.4, k: 3 }); this.ring(x, y, 0.3, 0.9, '#ffffff', { l: 0.3 }); this.add({ x, y, z: 0.45, s: 1.3, s1: 0.2, c: lin('#a8ffff', 3), l: 0.28, sh: SH.star }); this.sparks(x, y, 0.3, 26, ['#a8ffff', '#ffffff'], { sp: 7, s: 0.1 }); this.light(x, y, 1, lin('#8affff', 3), 4, 0.3); break;
      case 'guardCrush': this.burst(x, y, 0.3, 1.2, '#ff5a7a', 0.3); this.ring(x, y, 0.3, 2.2, '#ff5a7a', { l: 0.45 }); this.debris(x, y, 0.3, 18, { d: 'shard', dc: ['#a8d8ff', '#ffffff', '#ff8aa0'] }, { sp: 6 }); break;
      case 'burst': for (let i = 0; i < 3; i++) this.ring(x, y, 0.2, 1.4 + i * 0.8, ['#ffffff', '#7affd8', '#ffd35a'][i], { l: 0.35 + i * 0.1, k: 3 }); this.burst(x, y, 0.2, 1.6, '#a8ffe8', 0.3); this.sparks(x, y, 0.3, 40, ['#ffffff', '#7affd8'], { sp: 10, s: 0.14 }); this.ring(x, 0.05, 0, 3, '#7affd8', { flat: 1, l: 0.5 }); this.light(x, y, 1, lin('#a8ffe8', 4), 6, 0.4); break;
      case 'armor': this.ring(x, y, 0.3, 0.9, '#ffb030', { l: 0.25, k: 3 }); this.sparks(x, y, 0.3, 14, ['#ffd060', '#ffffff'], { sp: 6 }); break;
      case 'counter': case 'clash': this.burst(x, y, 0.3, 0.9, '#ffffff', 0.18); this.ring(x, y, 0.3, 1.3, '#c8b0ff', { l: 0.35 }); this.sparks(x, y, 0.3, 22, ['#ffffff', '#c8b0ff', '#ffe08a'], { sp: 7 }); break;
      case 'ko': this.burst(x, y, 0.3, 1.8, '#ffffff', 0.3); for (let i = 0; i < 3; i++) this.ring(x, y, 0.2, 2 + i * 1.4, i ? '#ffb050' : '#ffffff', { l: 0.4 + i * 0.16 }); this.sparks(x, y, 0.3, 46, ['#ffffff', '#ffd890', '#ff9a50'], { sp: 12, s: 0.16, l: 0.6 }); this.light(x, y, 1.2, lin('#ffd8a0', 5), 8, 0.5); break;
      case 'wall': this.crackWall(x + e.dir * 0.4, y, e.dir); this.smoke(x + e.dir * 0.3, y, 0, 8, '#d0c4b8', { sp: 2, s: 0.4 }); this.ring(x, y, 0.1, 1.4, '#ffffff', { l: 0.3 }); break;
      case 'land': this.dust(e.x, e.heavy ? 9 : 4, this.dustC, e.heavy ? 0.36 : 0.22); if (e.heavy) this.ring(x, 0.05, 0, 1.0, '#e8dccc', { flat: 1, l: 0.35, k: 1, a: 0.5 }); break;
      case 'jump': this.dust(e.x, 4, this.dustC, 0.2); break;
      case 'dash': this.dust(e.x, 5, this.dustC, 0.22); for (let i = 0; i < 4; i++) this.add({ x: x - e.dir * rr(0, 0.5), y: rr(0.4, 1.6), z: rr(-0.3, 0.3), vx: -e.dir * 2, s: 0.35, s1: 0.1, c: lin('#ffffff', 0.7), a: 0.5, l: 0.2, sh: SH.spark, st: 0.4 }); break;
      case 'airdash': this.ring(x, y, 0, 0.7, '#ffffff', { l: 0.25, a: 0.6 }); this.smoke(x, y, 0, 3, '#ffffff', { s: 0.2, a: 0.35 }); break;
      case 'roll': this.dust(e.x, 5, this.dustC, 0.2); break;
      case 'quake': { const T = THEME[f.move?.fx] || THEME.hit; const qx = x + f.facing * 0.9; this.crack(qx, 1.9, T.c[0]); this.ring(qx, 0.05, 0.1, 2.6, T.c[0], { flat: 1, l: 0.45 }); this.smoke(qx, 0.05, 0.2, 12, T.s, { sp: 3.4, s: 0.42, w: 0.8 }); this.debris(qx, 0.2, 0.2, 16, T, { sp: 3.4, up: 6 }); this.sparks(qx, 0.1, 0.2, 18, T.c, { sp: 5, up: 1.2 }); this.light(qx, 0.5, 1, lin(T.c[0], 3), 4.5, 0.35); break; }
      case 'teleport': { const T = THEME[f.move?.fx] || THEME.magic; for (const q of [A ? A.pos[0] : x, x]) { this.smoke(q, 0.8, 0.1, 7, T.s, { s: 0.4, sp: 1.2, up: 1.4, w: 0.25, l: 0.45 }); this.debris(q, 1.1, 0.1, 9, T, { sp: 2.6, up: 1.4 }); this.ring(q, 0.05, 0, 0.9, T.c[0], { flat: 1 }); } break; }
      case 'special': case 'ex': { const T = THEME[e.fx] || THEME.hit; const p = A ? A.at(B.chest) : [x, 1.2, 0]; this.ring(p[0], 0.05, 0, e.type === 'ex' ? 1.5 : 0.9, T.c[0], { flat: 1, l: 0.4 }); this.debris(p[0], 0.4, 0, e.type === 'ex' ? 12 : 5, T, { sp: 1.8, up: 2.4 }); if (e.type === 'ex') { this.add({ x: p[0], y: p[1] + 0.2, z: 0.5, s: 1.1, s1: 0.2, c: lin('#ffd35a', 3), l: 0.3, sh: SH.star }); this.sparks(p[0], p[1], 0.3, 20, ['#ffd35a', ...T.c], { sp: 5 }); this.light(p[0], p[1], 1, lin('#ffd35a', 2.5), 4, 0.35); } break; }
      case 'throw': this.ring(x, 1.1, 0.3, 1.0, '#ffffff', { l: 0.25 }); break;
      case 'tech': this.ring(x, 1.2, 0.3, 1.2, '#7affff', { l: 0.3 }); this.sparks(x, 1.2, 0.3, 16, ['#ffffff', '#7affff'], { sp: 6 }); break;
      case 'projectile': { const T = THEME[PROJFX[e.kind]] || THEME.hit; if (e.kind !== 'bolt' && e.kind !== 'seed') { this.ring(x, y + 0.35, 0.2, 0.7, T.c[0], { l: 0.25 }); this.sparks(x, y + 0.35, 0.2, 8, T.c, { sp: 3 }); } break; }
      case 'fizzle': { const T = THEME[PROJFX[e.kind]] || THEME.hit; this.debris(x, 0.1, 0.1, 8, T, { sp: 2, up: 2.6 }); this.ring(x, 0.05, 0, 0.8, T.c[0], { flat: 1 }); break; }
    }
  }
  crackWall(x, y, dir) { this.add({ x, y, z: 0, s: 0.9, s1: 1.3, c: lin('#ffffff', 1.6), a: 0.9, l: 0.7, sh: SH.crack, ease: 1, rot: R() * 6 }); this.debris(x, y, 0.1, 12, { d: 'shard', dc: ['#d8ccc0', '#a89a90'] }, { sp: 4, dir: -dir }); }

  // continuous effects driven by what each fighter and projectile is doing
  frame(m, actors, dt, t) {
    this.step(m.hitstop > 0 ? dt * 0.25 : dt); this.hare = []; this.seeds = [];
    const live = m.hitstop <= 0 && dt > 0; this.dim += ((m.superFreeze > 0 || m.p.some(f => f.state === 'attack' && f.move?.super && f.mf < f.move.startup + f.move.active) || m.projectiles.some(p => p.super && !p.dead) ? 1 : 0) - this.dim) * Math.min(1, dt * 9);
    m.p.forEach((f, i) => {
      const A = actors[i]; if (!A || !A.ext[0].length) return; const mv = f.move; const T = THEME[mv?.fx] || null;
      const acting = f.state === 'attack' && mv; const hot = acting && f.mf >= mv.startup - 2 && f.mf <= mv.startup + mv.active + 3;
      this.rib[i].push(live && (hot || f.state === 'throw') ? A.swing() : null, dt); this.rib[i].color = T ? lin(T.c[0], 1.6) : lin(A.colors.aura, 1.1);
      if (m.superFreeze > 0 && m.superBy === i) this.charge(A, THEME[f.moves?.X?.fx] || THEME.hit, m.superFreeze, t);
      if (!live) return;
      if (hot && T) this.trail(f, A, mv, T, t);
      if (acting && mv.super) this.set(f, A, mv, T, m, t);
      if (f.boss && R() < 0.35) this.add({ x: A.pos[0] + rr(-0.4, 0.4), y: rr(0, 1.8), z: rr(-0.3, 0.1), vy: 1.4, s: 0.16, s1: 0.02, c: lin('#ff6a1c', 2), l: 0.6, sh: SH.flame });
      if (f.meter >= 100 && R() < 0.3) this.add({ x: A.pos[0] + rr(-0.45, 0.45), y: rr(0, 0.4), z: rr(-0.3, 0.3), vy: rr(1, 2.2), s: 0.07, s1: 0.01, c: lin('#ffd35a', 2.4), l: 0.7, sh: SH.star });
      if (f.state === 'juggle' && R() < 0.5) { const c = A.at(B.hips); this.add({ x: c[0], y: c[1], z: c[2], s: 0.22, s1: 0.4, c: lin('#ffffff', 0.5), a: 0.25, l: 0.35, sh: SH.smoke, add: 0 }); }
      if (f.state === 'crushed' || f.state === 'stagger') if (R() < 0.3) { const h = A.at(B.head, [0, 0.35, 0]); const a = t * 6; this.add({ x: h[0] + Math.cos(a) * 0.28, y: h[1], z: h[2] + Math.sin(a) * 0.2, s: 0.09, s1: 0.03, c: lin('#ffe08a', 2.4), l: 0.35, sh: SH.star }); }
    });
    for (const p of m.projectiles) if (!p.dead) this.proj(p, dt, live, t);
  }
  charge(A, T, left, t) { const c = A.at(B.chest); const k = 1 - left / 46; for (let i = 0; i < 3; i++) { const a = R() * TAU, r = rr(1.2, 2.4); this.add({ x: c[0] + Math.cos(a) * r, y: c[1] + Math.sin(a) * r, z: rr(-0.4, 0.4), vx: -Math.cos(a) * r * 3.4, vy: -Math.sin(a) * r * 3.4, s: 0.13, s1: 0.03, c: lin(pick(T.c), 3), l: 0.28, sh: SH.spark, st: 0.1 }); } if (left === 45 || left === 26) this.ring(A.pos[0], 0.05, 0, 2.4, T.c[0], { flat: 1, l: 0.5 }); if (R() < 0.6) this.add({ x: A.pos[0] + rr(-0.5, 0.5), y: rr(0, 0.6), z: rr(-0.4, 0.2), vy: 3 + k * 3, s: 0.22, s1: 0.03, c: lin(pick(T.c), 1.2), l: 0.5, sh: T.d === 'flame' ? SH.flame : SH.spark, st: T.d === 'flame' ? 0 : 0.25 }); this.light(c[0], c[1], 1, lin(T.c[0], 1.6 + k * 2), 4, 0.06); }
  trail(f, A, mv, T, t) {
    const [, tip, v] = A.swing(); if (v < 1 && !mv.lunge) return; const d = f.facing; const x = tip[0], y = tip[1], z = tip[2];
    if (T.d === 'flame') { for (let i = 0; i < 2; i++) this.add({ x: x + rr(-0.1, 0.1), y: y + rr(-0.1, 0.1), z, vx: -d * 0.8, vy: 1.5, s: rr(0.18, 0.34), s1: 0.04, c: lin(pick(T.dc), 2.2), l: 0.32, sh: SH.flame }); if (R() < 0.4) this.smoke(x, y, z - 0.1, 1, T.s, { s: 0.2, a: 0.35, w: 0.05, l: 0.5 }); }
    else if (T.d === 'smoke') this.smoke(x, y, z, 2, T.s, { s: 0.24, w: 0.1, a: 0.5, l: 0.5 });
    else if (R() < 0.75) this.debris(x, y, z, 1, T, { sp: 1.4, up: 0.8, l: 0.5, s: 0.1 });
    if (R() < 0.7) this.sparks(x, y, z, 1, T.c, { sp: 2, dir: -d, s: 0.09, l: 0.25 });
    if (mv.lunge && R() < 0.6) this.add({ x: A.pos[0] - d * rr(0.2, 0.9), y: rr(0.3, 1.7), z: rr(-0.3, 0.4), vx: -d * 5, s: 0.45, s1: 0.1, c: lin(T.c[1], 0.9), a: 0.55, l: 0.18, sh: SH.spark, st: 0.2 });
    if (mv.hits > 2 && f.mf % 4 === 0) this.slash(A.pos[0] + d * 0.7, 1.15 + rr(-0.2, 0.25), 0.1, 0.75, pick(T.c), rr(-1, 1), d);
    if (mv.kind === 'counter') { const c = A.at(B.chest); if (f.mf % 6 === 0) this.ring(c[0] + d * 0.25, c[1], 0.3, 0.9, T.c[0], { l: 0.3 }); }
    if (mv.kind === 'dive') this.add({ x: x - d * 0.1, y: y + 0.1, z: 0.2, s: 0.5, s1: 0.2, c: lin(T.c[0], 1), a: 0.5, l: 0.14, sh: SH.glow });
    if (T.d !== 'smoke' && f.mf % 2 === 0) this.light(x, y, 0.9, lin(T.c[0], 1.1), 2.4, 0.07);
  }

  // super set-pieces
  set(f, A, mv, T, m, t) {
    const k = f.mf - mv.startup, d = f.facing, x = A.pos[0], opp = m.p[1 - f.side], ox = wx(opp.x); const on = k >= 0 && k < mv.active;
    switch (mv.fx) {
      case 'kites': if (on) { for (let i = 0; i < 3; i++) { const z = rr(-2.4, 1.2); this.add({ x: x - d * rr(3, 6), y: rr(0.4, 3), z, vx: d * rr(13, 19), vy: rr(-0.6, 1.4), s: rr(0.16, 0.34), s1: 0.2, c: lin(pick(T.dc), 1.25), l: rr(0.5, 0.8), sh: SH.kite, add: 0, rot: -d * 1.3 + rr(-0.3, 0.3), sp: rr(-1, 1) }); } if (k % 3 === 0) this.slash(x + d * 0.9, rr(0.7, 1.9), 0.3, rr(0.9, 1.4), pick(T.c), rr(-1.4, 1.4), d, 0.2); } if (k === mv.active) { this.ring(x + d, 1.2, 0.2, 3, '#7fffe0', { l: 0.5 }); for (let i = 0; i < 22; i++) this.debris(x + d, 1.4, 0, 1, T, { sp: 8, up: 5, s: 0.2, l: 1.1 }); } break;
      case 'beam': { const h = A.at(B.hdR); if (k < 0) { this.add({ x: h[0] + d * 0.4, y: 1.3, z: 0.2, s: 0.25 + f.mf * 0.02, c: lin('#fff0b0', 2), l: 0.06, sh: SH.glow }); break; } if (on) { const y = 1.25, sx = x + d * 0.7; const w = 0.75 + Math.sin(k * 1.3) * 0.08; for (let i = 0; i < 2; i++) this.add({ x: sx + d * 8, y, z: 0.15, s: 8.4, c: lin(i ? '#ffffff' : '#7aa0ff', i ? 2.6 : 1.5), l: 0.035, sh: SH.rain, beam: w * (i ? 0.42 : 1) }); this.add({ x: sx, y, z: 0.4, s: 0.7, s1: 0.8, c: lin('#fff0b0', 1.8), l: 0.05, sh: SH.glow }); if (k % 3 === 0) this.ring(sx + d * rr(0.5, 5), y, 0.2, 1.2, '#ffe08a', { l: 0.25 }); for (let i = 0; i < 4; i++) this.add({ x: sx + d * rr(0, 7), y: y + rr(-0.6, 0.6), z: rr(-0.4, 0.6), vx: d * rr(5, 12), vy: rr(-1.5, 1.5), s: 0.12, s1: 0.02, c: lin(pick(T.c), 3), l: 0.35, sh: pick([SH.star, SH.spark]), st: 0 }); this.light(sx + d * 2.4, 1.3, 1, lin('#a8c4ff', 3), 6, 0.06); this.light(sx, 1.3, 1, lin('#ffe08a', 2.4), 4, 0.06); } break; }
      case 'meltdown': { const h = A.at(B.hdR); if (k < 0) { for (let i = 0; i < 3; i++) this.add({ x: h[0] + rr(-0.15, 0.15), y: h[1] + rr(-0.1, 0.1), z: h[2] + 0.1, vy: 2, s: 0.16 + f.mf * 0.012, s1: 0.05, c: lin(pick(T.dc), 1.8), l: 0.25, sh: SH.flame }); this.light(h[0], h[1], 1, lin('#ff7a1c', 3), 4, 0.06); } if (k === 0) this.shock = 0; if (on) for (let i = 0; i < 3; i++) this.add({ x: h[0] - d * rr(0, 1.0), y: h[1] + rr(-0.2, 0.2), z: rr(-0.6, -0.2), vx: -d * 2, vy: 2, s: rr(0.22, 0.45), s1: 0.1, c: lin(pick(T.dc), 2.6), l: 0.4, sh: SH.flame }); if (f.moveHit && !f.boomed) { f.boomed = 1; this.explode(ox, 1.2, T, 1.5); } if (k < 0) f.boomed = 0; break; }
      case 'overgrowth': if (k === -10) this.crack(x, 3, '#c8ff7a', 1.8); if (on && k % 3 === 0) for (let i = 0; i < 3; i++) { const px = x + rr(-6, 6); this.thorn(px, rr(-0.7, 0.5), rr(1.1, 2.4)); } if (on && k % 6 === 0) { this.thorn(ox + rr(-0.3, 0.3), 0.1, 2.6); this.debris(ox, 0.4, 0.2, 8, T, { sp: 3, up: 6 }); this.light(ox, 0.8, 1, lin('#a8ff6a', 2.4), 4, 0.2); } if (on) for (let i = 0; i < 2; i++) this.add({ x: x + rr(-5, 5), y: rr(0, 2.4), z: rr(-1, 1), vy: 1, vx: rr(-1, 1), s: 0.09, s1: 0.02, c: lin(pick(['#c8ff7a', '#5affb0']), 3), l: 0.8, sh: SH.glow }); break;
      case 'maelstrom': if (on) { const n = 9; for (let i = 0; i < n; i++) { const h = i / n, a = t * 14 + i * 1.4, r = 0.55 + h * 1.1; this.add({ x: x + Math.cos(a) * r, y: 0.1 + h * 2.6, z: Math.sin(a) * r * 0.7, vx: -Math.sin(a) * 5, vy: 0.8, vz: Math.cos(a) * 4, s: 0.3 + h * 0.15, s1: 0.1, c: lin(pick(T.dc), 0.9), a: 0.6, l: 0.26, sh: i % 3 ? SH.spark : SH.glow, st: 0.12 }); } if (k % 4 === 0) { this.ring(x, 0.05, 0, 2.6, '#7ae0ff', { flat: 1 }); this.slash(x, 1.2, 0.2, 1.4, '#a8f0ff', rr(-0.4, 0.4), k % 8 ? 1 : -1); this.smoke(x, 0.1, 0.2, 3, '#d8f4fc', { sp: 4, s: 0.4 }); } const l = A.at(B.wpR, A.rig.trail ? A.rig.trail[1] : [0, -1, 0]); this.light(l[0], l[1], 1, lin('#ffe9a0', 3), 5, 0.06); } if (k === mv.active) this.explode(x + d, 1.1, T, 1.2); break;
      case 'finale': if (on) { if (k % 3 === 0) { const a = R() * TAU; for (let i = 0; i < 7; i++) this.add({ x: ox + Math.cos(a) * 3, y: 1.4 + Math.sin(a) * 1.8, z: rr(-0.4, 0.6), vx: -Math.cos(a) * 15 + rr(-2, 2), vy: -Math.sin(a) * 9 + rr(-2, 2), s: 0.17, s1: 0.15, c: lin(pick(T.dc), 1.4), l: 0.5, sh: SH.card, add: 0, rot: a, sp: 12, flip: 9 }); this.slash(ox, 1.3, 0.3, 1.2, pick(T.c), R() * 6, 1); } if (k % 8 === 0) { const fx = ox + rr(-3, 3), fy = rr(2.6, 3.8), c = pick(T.dc); for (let i = 0; i < 26; i++) { const q = i / 26 * TAU; this.add({ x: fx, y: fy, z: -1.4, vx: Math.cos(q) * 4, vy: Math.sin(q) * 4, s: 0.11, s1: 0.02, c: lin(c, 3.4), l: 0.7, sh: SH.star, g: 2.4, dr: 1.4 }); } this.light(fx, fy, 0, lin(c, 3), 5, 0.3); } } if (k === mv.active) this.explode(ox, 1.3, T, 1.1); break;
      case 'shatter': if (on) { for (let i = 0; i < 3; i++) { const a = t * 11 + i * 2.1, r = rr(0.7, 1.7); this.add({ x: x + d * 0.6 + Math.cos(a) * r, y: 1.2 + Math.sin(a * 0.7) * 0.9, z: Math.sin(a) * r * 0.6, vx: -Math.sin(a) * 6, vy: rr(-1, 2), vz: Math.cos(a) * 3, s: rr(0.1, 0.24), s1: 0.05, c: lin(pick(T.dc), 1.7), l: 0.4, sh: SH.shard, add: 0.3, rot: a, sp: 14, flip: 8 }); } if (k % 3 === 0) this.slash(x + d * 0.8, rr(0.7, 1.8), 0.3, rr(0.9, 1.3), pick(T.c), rr(-1.5, 1.5), k % 6 ? 1 : -1, 0.2); } if (k === mv.active) this.explode(ox, 1.4, T, 1.3); break;
      case 'lastember': if (k < 0) { const s = clamp(f.mf / mv.startup); this.add({ x: x + d * 0.3, y: 3.5, z: -0.2, s: 0.3 + s * 1.5, c: lin('#ff6a1c', 2), l: 0.05, sh: SH.glow }); this.add({ x: x + d * 0.3, y: 3.5, z: -0.1, s: 0.15 + s * 0.6, c: lin('#fff0c8', 3), l: 0.05, sh: SH.disc }); this.light(x, 3, 1, lin('#ff7a24', 3), 7, 0.06); } if (on) { this.add({ x: x + d * 0.3, y: 3.5, z: -0.1, s: 0.8 + Math.sin(k) * 0.05, c: lin('#ffdca0', 3), l: 0.05, sh: SH.disc }); this.add({ x: x + d * 0.3, y: 3.5, z: -0.2, s: 2.4, c: lin('#ff5a1c', 1.6), l: 0.05, sh: SH.glow }); for (let i = 0; i < 2; i++) { const px = ox + rr(-3.4, 3.4), z = rr(-1.4, 0.4); this.add({ x: px + 2, y: 6, z, vx: -6, vy: -17, s: 0.4, s1: 0.3, c: lin(pick(T.c), 3), l: 0.34, sh: SH.spark, st: 0.14 }); this.add({ x: px, y: 0.4, z, vy: 1.6, s: rr(0.5, 0.9), s1: 0.1, c: lin(pick(T.dc), 2), l: 0.5, sh: SH.flame, dl: 0.32 }); } if (k % 6 === 0) { this.ring(ox, 0.05, 0, 2.2, '#ff7a24', { flat: 1 }); this.burst(ox + rr(-0.4, 0.4), rr(0.6, 1.6), 0.2, 0.9, '#ffb84a'); this.light(ox, 1, 1, lin('#ff7a24', 3.4), 5, 0.12); } } break;
      case 'fullload': if (k === 0) this.ring(x + d, 1.2, 0.2, 2, '#ffd060'); break;
    }
  }
  thorn(x, z, h) { this.thorns = this.thorns || []; if (this.thorns.length < 40) this.thorns.push({ x, z, h, t: 0, r: rr(-0.35, 0.35), y: R() * 6 }); this.debris(x, 0.1, z, 3, THEME.leaf, { sp: 1.4, up: 3 }); }
  explode(x, y, T, k) { this.burst(x, y, 0.3, 2.2 * k, T.c[0], 0.34, 3.4); for (let i = 0; i < 3; i++) this.ring(x, y, 0.2, (1.6 + i * 1.1) * k, T.c[i], { l: 0.4 + i * 0.12, k: 3 }); this.ring(x, 0.05, 0, 3.6 * k, T.c[0], { flat: 1, l: 0.6 }); this.smoke(x, y - 0.3, 0, 14, T.s, { sp: 4.5, s: 0.7 * k, w: 0.5, l: 0.9 }); this.debris(x, y, 0.2, 30, T, { sp: 8 * k, up: 4, s: 0.17, l: 1 }); this.sparks(x, y, 0.3, 46, T.c, { sp: 12 * k, s: 0.15, l: 0.5 }); this.crack(x, 2.4 * k, T.c[0], 2); this.light(x, y, 1.2, lin(T.c[0], 6), 9, 0.5); }

  proj(p, dt, live, t) {
    const x = wx(p.x), y = wy(p.y + p.h / 2), d = p.facing, T = THEME[PROJFX[p.kind]] || THEME.hit, ex = p.ex; const A = (o) => this.add({ x, y, z: 0.1, l: 0.03, ...o }); const n = live ? 1 : 0;
    switch (p.kind) {
      case 'orbit': A({ s: 0.62, c: lin('#6a80ff', 1.5), sh: SH.glow }); A({ s: 0.2, c: lin('#fff0c0', 2.6), sh: SH.disc, z: 0.15 }); for (let i = 0; i < 3; i++) { const a = p.age * 0.25 + i * 2.1; A({ x: x + Math.cos(a) * 0.42, y: y + Math.sin(a) * 0.17, z: 0.1 + Math.sin(a) * 0.35, s: 0.1, c: lin('#ffe08a', 2.6), sh: SH.star }); } if (n && R() < 0.7) this.add({ x, y: y + rr(-0.2, 0.2), z: 0, vx: -d, s: 0.09, s1: 0.01, c: lin(pick(T.c), 2.6), l: 0.45, sh: SH.star }); break;
      case 'star': A({ s: 0.5, c: lin('#ffd060', 1.6), sh: SH.glow }); A({ s: 0.42, c: lin('#fff0c0', 2.8), sh: SH.star, rot: p.age * 0.2, z: 0.2 }); if (n) this.add({ x, y, z: 0, s: 0.24, s1: 0.03, c: lin(pick(T.c), 2), l: 0.3, sh: SH.glow }); break;
      case 'hare': { const hop = Math.abs(Math.sin(p.age * 0.32)) * 0.32; this.hare = this.hare || []; this.hare.push({ x, y: hop, d, a: Math.cos(p.age * 0.32) * 0.45, ex }); if (n && p.age % 5 === 0) this.debris(x - d * 0.2, 0.1, 0.05, 2, T, { sp: 1.2, up: 1.6, s: 0.09 }); if (n && R() < 0.5) this.dust(p.x, 1, this.dustC, 0.16); break; }
      case 'seed': { const k = clamp(p.age / Math.max(1, p.delay || 1)); if (k < 1) A({ y: 0.12, s: 0.16 + k * 0.1, c: lin('#c8ff6a', 1.6), sh: SH.glow }); else { const u = 0.7 + 0.3 * Math.sin(t * 5); A({ y: 0.05, s: 0.62, c: lin('#8aff5a', 0.8 * u), sh: SH.ring, fl: 1 }); A({ y: 0.16, s: 0.34, c: lin('#c8ff6a', 1.7 * u), sh: SH.glow }); } this.seeds = this.seeds || []; this.seeds.push({ x, k }); break; }
      case 'spore': A({ s: 0.36, c: lin('#8aff8a', 1), sh: SH.glow }); A({ s: 0.2, c: lin('#c8e06a', 0.9), sh: SH.smoke, add: 0, sd: 0.3, rot: p.age * 0.1 }); if (n) this.add({ x, y, z: 0, vx: rr(-1, 1), vy: rr(-0.5, 1), s: 0.12, s1: 0.02, c: lin('#c8ff6a', 1.8), l: 0.5, sh: SH.glow }); break;
      case 'card': A({ s: 0.55, c: lin('#ff5fb8', 1.2), sh: SH.glow }); for (let i = 0; i < 5; i++) { const a = p.age * 0.42 + i * TAU / 5; A({ x: x + Math.cos(a) * 0.27, y: y + Math.sin(a) * 0.27, z: 0.2, s: 0.18, c: lin(T.dc[i % 3], 1.3), sh: SH.card, add: 0, rot: a }); } if (n) this.debris(x - d * 0.2, y, 0, R() < 0.4 ? 1 : 0, T, { sp: 1, up: 0.5 }); if (n) this.add({ x, y: y + rr(-0.2, 0.2), z: 0, vx: -d * 2, s: 0.12, s1: 0.01, c: lin(pick(T.c), 2.8), l: 0.35, sh: SH.star }); break;
      case 'cardlet': A({ s: 0.2, c: lin(T.dc[p.id % 3], 1.3), sh: SH.card, add: 0, rot: p.age * 0.5 }); A({ s: 0.34, c: lin('#ff5fb8', 0.8), sh: SH.glow }); break;
      case 'shard': A({ s: 0.34, c: lin('#8af0f4', 1), sh: SH.glow }); A({ s: 0.3, c: lin('#d0ffff', 1.5), sh: SH.shard, add: 0.3, rot: -d * 1.57 + p.age * 0.1, z: 0.2 }); if (n) this.add({ x, y, z: 0, vx: -d * 2, s: 0.4, s1: 0.05, c: lin('#a8fbff', 1.6), l: 0.2, sh: SH.spark, st: 0.2 }); break;
      case 'arc': A({ s: 0.95, c: lin('#ff7a24', 2.8), sh: SH.slash, rot: -d * 1.45, mx: d, z: 0.2, add: 0.85 }); A({ s: 0.9, c: lin('#ff5a1a', 0.9), sh: SH.glow }); if (n) for (let i = 0; i < 2; i++) this.add({ x: x - d * 0.1, y: y + rr(-0.5, 0.5), z: 0, vx: -d, vy: 1.4, s: 0.26, s1: 0.03, c: lin(pick(T.dc), 2.2), l: 0.34, sh: SH.flame }); break;
      case 'bolt': { if (p.age < p.delay) { A({ y: 0.05, s: 0.8, c: lin('#9ae4ff', 1.2), sh: SH.ring, fl: 1 }); if (n) this.add({ x: x + rr(-0.7, 0.7), y: 3, z: rr(-0.5, 0.5), vy: -14, s: 0.35, c: lin('#a8e8ff', 1.3), a: 0.6, l: 0.2, sh: SH.rain, st: 0.2 }); } else { this.bolt(x, p.age, T); if ((p.age - p.delay) % 5 === 0 && n) { this.ring(x, 0.05, 0, 2.2, '#9ae4ff', { flat: 1 }); this.sparks(x, 0.2, 0.2, 14, T.c, { sp: 7, up: 1 }); this.light(x, 1, 1, lin('#c0e8ff', 5), 7, 0.14); } } break; }
    }
    if (p.kind !== 'hare' && p.kind !== 'seed' && p.kind !== 'bolt') this.light(x, y, 0.8, lin(T.c[0], 1.4), 2.6, 0.05);
  }
  bolt(x, age, T) { const s = Math.floor(age / 2); const q = rand(s * 77 + 5); let a = [x + (q() - 0.5) * 1.4, 7, -0.1]; for (let i = 1; i <= 9; i++) { const b = [x + (q() - 0.5) * 0.9 * (1 - i / 9), 7 - i * 0.78, (q() - 0.5) * 0.3]; for (const [w, c, k] of [[0.34, '#5ab8ff', 1.4], [0.12, '#ffffff', 4]]) this.seg(a, b, w, c, k); if (q() < 0.35) this.seg(b, [b[0] + (q() - 0.5) * 1.6, b[1] - 0.6, b[2]], 0.1, '#9ae4ff', 2.4); a = b; } this.add({ x, y: 0.3, z: 0.2, s: 1.4, c: lin('#c0e8ff', 1.7), l: 0.03, sh: SH.glow }); }
  seg(a, b, w, c, k) { const d = sub(b, a), l = len(d); this.add({ x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2 + 0.05, s: l * 0.62, c: lin(c, k), l: 0.03, sh: SH.rain, beam: w, rot: Math.atan2(d[1], d[0]) }); }

  ambient(kind, cols, cam, dt, wind) { // drifting scenery particles in a box around the camera target
    this.acc = (this.acc || 0) + dt * this.q; const x = cam[0]; const sp = (r, f) => { while (this.acc > r) { this.acc -= r; f(); } };
    switch (kind) {
      case 'petal': sp(0.12, () => this.add({ x: x - 7 + R() * 9, y: rr(1, 5), z: rr(-6, 1.5), vx: rr(1, 2.4) * wind, vy: rr(-0.7, 0), s: rr(0.04, 0.08), c: lin(pick(cols), 1), l: 4, in: 0.5, sh: pick([SH.leaf, SH.kite]), add: 0, rot: R() * 6, sp: rr(-3, 3), flip: rr(2, 5) })); break;
      case 'dust': sp(0.12, () => this.add({ x: x + rr(-7, 7), y: rr(0.2, 5), z: rr(-7, 2), vx: rr(-0.1, 0.3) * wind, vy: rr(-0.05, 0.12), s: rr(0.02, 0.05), c: lin(pick(cols), 1.4), a: 0.7, l: 5, in: 1, sh: SH.glow })); break;
      case 'ember': case 'ash': sp(0.05, () => { const g = kind === 'ash' && R() < 0.4; this.add({ x: x + rr(-8, 8), y: rr(-0.4, 1), z: rr(-8, 2), vx: rr(-0.4, 0.6), vy: rr(0.6, 1.8), s: rr(0.02, 0.06), c: lin(g ? cols[2] : pick(cols.slice(0, 2)), g ? 0.7 : 3), l: rr(2, 4), in: 0.3, sh: g ? SH.disc : SH.glow, add: g ? 0 : 1, wob: 1 }); }); break;
      case 'rain': sp(0.012, () => this.add({ x: x + rr(-8, 9), y: 6, z: rr(-9, 3), vx: -1.4 * wind, vy: -13, s: rr(0.14, 0.26), c: lin(cols[0], 0.8), a: 0.45, l: 0.48, sh: SH.rain, beam: 0.012, rot: -1.57 - 0.11 * wind })); break;
      case 'firefly': sp(0.1, () => this.add({ x: x + rr(-8, 8), y: rr(0.2, 3.5), z: rr(-8, 1.6), vx: rr(-0.3, 0.3), vy: rr(-0.1, 0.3), s: rr(0.04, 0.08), c: lin(pick(cols), 3), l: 4, in: 1, sh: SH.glow, wob: 1 })); break;
      case 'confetti': sp(0.16, () => this.add({ x: x + rr(-7, 7), y: 5.6, z: rr(-5, 1.8), vx: rr(-0.3, 0.3), vy: rr(-1.2, -0.7), s: rr(0.03, 0.055), c: lin(pick(cols), 1.2), l: 5.5, sh: SH.shard, add: 0, rot: R() * 6, sp: rr(-4, 4), flip: rr(3, 7) })); break;
      case 'sand': sp(0.05, () => this.add({ x: x - 8 + R() * 6, y: rr(0.02, 0.9), z: rr(-7, 2.4), vx: rr(3, 6), vy: rr(-0.1, 0.3), s: rr(0.02, 0.05), c: lin(pick(cols), 1.4), a: 0.7, l: 2.4, in: 0.4, sh: SH.glow })); break;
    }
  }
  step(dt) {
    this.p = this.p.filter(p => p.l > 0.05); this.lights = this.lights.filter(l => l.l > 0.08); // one-frame visuals are re-issued every tick
    for (const p of this.p) { if (p.dl > 0) { p.dl -= dt; continue; } p.t += dt; const k = Math.exp(-p.dr * dt); p.vx *= k; p.vy = p.vy * k - p.g * dt; p.vz *= k; p.x += p.vx * dt + (p.wob ? Math.sin(p.t * 2.4 + p.sd * 40) * dt * 0.4 : 0); p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.sp * dt; if (p.y < 0.03 && p.g > 0) { p.y = 0.03; p.vy *= -0.35; p.vx *= 0.7; } }
    this.p = this.p.filter(p => p.t < p.l); for (const l of this.lights) l.t += dt; this.lights = this.lights.filter(l => l.t < l.l);
    if (this.thorns) { this.thorns.forEach(t => { t.t += dt; }); this.thorns = this.thorns.filter(t => t.t < 0.8); }
    this.rib.forEach(r => r.step(dt));
  }
  // write the instance buffer
  pack() {
    const D = this.data; let o = 0, n = 0;
    for (const p of this.p) {
      if (p.dl > 0 || n >= MAX) continue; let u = p.t / p.l; const e = p.ease ? 1 - (1 - u) * (1 - u) * (1 - u) : u; const s = p.s1 === null ? p.s : mix(p.s, p.s1, e); const one = p.l <= 0.05; let a = one ? p.a : p.a * (u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45); if (p.in && p.t < p.in) a *= p.t / p.in;
      D[o] = p.x; D[o + 1] = p.y; D[o + 2] = p.z; D[o + 3] = s;
      if (p.st) { const v = Math.hypot(p.vx, p.vy, p.vz) || 1; D[o + 4] = p.vx; D[o + 5] = p.vy; D[o + 6] = p.vz; D[o + 7] = p.st; void v; } else { D[o + 4] = p.rot; D[o + 5] = p.beam ? -(p.beam / s) : p.flip ? Math.abs(Math.cos(p.t * p.flip)) : 1; D[o + 6] = p.mx || 1; D[o + 7] = 0; }
      D[o + 8] = p.c[0]; D[o + 9] = p.c[1]; D[o + 10] = p.c[2]; D[o + 11] = a; D[o + 12] = p.sh; D[o + 13] = p.add; D[o + 14] = p.fl; D[o + 15] = p.sd; o += F; n++;
    }
    this.n = n; return D.subarray(0, o);
  }
  topLights(n = 4) { const L = this.lights.map(l => { const k = 1 - l.t / l.l; return { ...l, w: k * (l.c[0] + l.c[1] + l.c[2]), k }; }).sort((a, b) => b.w - a.w).slice(0, n); const P = new Float32Array(16), C = new Float32Array(12); L.forEach((l, i) => { P.set([l.x, l.y, l.z, l.r], i * 4); C.set(l.c.map(v => v * l.k), i * 3); }); return [P, C]; }
}

// A swing trail between two moving points (weapon base and tip), smoothed with Catmull-Rom.
class Ribbon {
  constructor() { this.pts = []; this.color = [1, 1, 1]; }
  clear() { this.pts.length = 0; }
  push(s) { if (s && s[2] > 3.2) this.pts.unshift({ a: s[0], b: s[1], t: 0, k: clamp((s[2] - 3.2) / 5) }); else if (this.pts.length && this.pts[0].k > 0 && s) this.pts.unshift({ a: s[0], b: s[1], t: 0, k: 0 }); if (this.pts.length > 14) this.pts.pop(); }
  step(dt) { this.pts.forEach(p => { p.t += dt; }); this.pts = this.pts.filter(p => p.t < 0.17); }
  write(V, o) { // returns vertex count; layout pos3 uv2 col4
    const P = this.pts, n = P.length; if (n < 3) return 0; let c = 0; const S = 4; const cr = (a, b, d, e, t) => 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t); const row = u => { const i = Math.min(n - 2, Math.floor(u)), t = u - i; const q = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(n - 1, i + 2)]]; const g = k => [0, 1, 2].map(j => cr(q[0][k][j], q[1][k][j], q[2][k][j], q[3][k][j], t)); const life = 1 - mix(q[1].t, q[2].t, t) / 0.17; return [g('a'), g('b'), Math.max(0, life) * mix(q[1].k, q[2].k, t)]; };
    const put = (p, u, v, k) => { V[o++] = p[0]; V[o++] = p[1]; V[o++] = p[2] + 0.02; V[o++] = u; V[o++] = v; V[o++] = this.color[0]; V[o++] = this.color[1]; V[o++] = this.color[2]; V[o++] = k; c++; };
    let a = row(0); for (let i = 1; i <= (n - 1) * S; i++) { const b = row(i / S); const u0 = 1 - (i - 1) / ((n - 1) * S), u1 = 1 - i / ((n - 1) * S); put(a[0], u0, 0, a[2]); put(a[1], u0, 1, a[2]); put(b[1], u1, 1, b[2]); put(a[0], u0, 0, a[2]); put(b[1], u1, 1, b[2]); put(b[0], u1, 0, b[2]); a = b; } return c;
  }
}
