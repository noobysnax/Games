// Lines, points, gaps and challenges. Pure logic: it only listens to physics events.
import { GRINDS } from './tricks.js';
const LINE_T = 2.1, inBox = (p, b) => p && p.x >= b[0] && p.x <= b[2] && p.z >= b[1] && p.z <= b[3];
export class Score {
  constructor(B, say) { this.gaps = B.gaps; this.say = say; this.total = 0; this.reset(); this.best = 0; }
  reset() { this.items = []; this.base = 0; this.timer = 0; this.airs = []; this.grabs = []; this.live = null; this.counts = {}; }
  get mult() { return Math.max(1, this.items.length); }
  add(name, pts, meta = {}) { const n = (this.counts[name] = (this.counts[name] || 0) + 1), p = Math.round(pts / Math.sqrt(n) / 10) * 10; this.items.push({ name, pts: p }); this.base += p; this.timer = LINE_T; this.say('trick', { name, pts: p, ...meta }); }
  flush(e, onto) { // turn what happened in the air into one named trick
    const flips = this.airs.filter((a) => a.d), bodies = this.airs.filter((a) => a.body), grab = this.grabs.sort((a, b) => b.t - a.t)[0], spin = e.spin | 0, stance = e.sw ? (e.nollie ? 'Fakie ' : 'Switch ') : e.nollie ? 'Nollie ' : ''; this.airs = []; this.grabs = [];
    let pts = 0; const w = []; if (spin) { w.push(`${e.fs ? 'FS' : 'BS'} ${spin * 180}`); pts += [0, 100, 300, 600, 1000, 1500, 2200][Math.min(6, spin)]; } for (const f of flips) { w.push((f.late ? 'Late ' : '') + f.d.name); pts += f.d.pts * (f.late ? 1.5 : 1); } for (const b of bodies) { w.push(b.body); pts += 800; } if (grab) { w.push(grab.g.name); pts += grab.g.pts + Math.min(400, grab.t * 260); }
    if (e.foot) { w.unshift(e.foot); pts += 180; } if (e.caveman) { w.unshift('Caveman'); pts += 200; }
    if (!w.length) { if (e.vert && e.above > 0.6) { w.push(`${e.above.toFixed(1)} m air`); pts = e.above * 160; } else if (e.popped && !onto) { w.push(stance ? 'Ollie' : 'Ollie'); pts = 60; } else return null; }
    if (stance) pts *= 1.25; const h = e.above || 0; if (h > 1.2) pts += h * 90; return { name: stance + w.join(' '), pts, flips, spin, grab, bodies };
  }
  on(e, s) {
    switch (e.type) {
      case 'catch': this.airs.push({ d: e.d, late: e.late }); break;
      case 'bodyflip': this.airs.push({ body: e.front ? 'Front flip' : 'Back flip' }); break;
      case 'grabEnd': this.grabs.push(e); break;
      case 'land': { if (e.hop) { this.airs = []; this.grabs = []; break; } const t = this.flush(e); if (t) this.add(t.name, t.pts * (e.clean ? 1.1 : 0.85), { clean: e.clean, big: t.pts > 500 }); for (const g of this.gaps) if (this.gap(g, e.from, e.at) && e.popped | e.above > -0.1) { this.add(g.name, g.pts, { gap: true }); this.say('gap', { id: g.id, flips: t?.flips || [], spin: t?.spin || 0 }); } if (t) this.say('landed', { ...t, e }); this.timer = LINE_T; break; }
      case 'grindStart': { const t = this.flush({ ...e, sw: false }, true); if (t) this.add(t.name, t.pts, {}); this.live = { name: e.name, kinds: new Set([e.kind]), pts: e.name === 'Darkslide' ? 600 : GRINDS[e.kind].pts, rail: e.rail }; this.say('lock', e); break; }
      case 'grindSwitch': if (this.live) { this.live.kinds.add(e.kind); this.live.name += ' to ' + e.name; this.live.pts += GRINDS[e.kind].pts; } break;
      case 'grindEnd': { const l = this.live; this.live = null; if (l && e.dist > 0.35) { this.add(l.name, l.pts + e.dist * 45, { dist: e.dist }); this.say('ground', { ...e, kinds: [...l.kinds], name: l.name }); } break; }
      case 'manual': this.live = { name: `${e.sw ? 'Switch ' : ''}${e.nose ? 'Nose manual' : 'Manual'}`, pts: 40, man: 1 }; break;
      case 'manualEnd': { const l = this.live; this.live = null; if (l && e.t > 0.35) { this.add(l.name, 40 + e.t * 130, {}); this.say('manualed', e); } break; }
      case 'revert': if (this.items.length || e.after < 0.8) { this.add(`${e.fs ? 'FS' : 'BS'} Revert`, 90); this.say('reverted', e); } break;
      case 'hippie': if (e.over) { this.add('Hippie Jump', 350); this.say('hippied', e); } break;
      case 'plantEnd': this.add(e.name, e.pts + e.t * 180); this.say('planted', e); break;
      case 'towEnd': if (e.t > 0.8) { this.add('Skitch', 80 + e.t * 90); this.say('skitched', e); } break;
      case 'dismount': if (this.base) this.bank(); this.reset(); break;
      case 'bail': if (this.base) this.say('lost', { pts: this.base * this.mult }); this.reset(); break;
      default:
    } void s;
  }
  gap(g, a, b) { return inBox(a, g.a) && inBox(b, g.b) || g.two && inBox(a, g.b) && inBox(b, g.a); }
  tick(dt, s) { if (!this.items.length) return; if (s.mode === 'ground' && !s.manual && s.popT > 0.1) { this.timer -= dt; if (this.timer <= 0) this.bank(); } }
  bank() { const pts = this.base * this.mult, n = this.items.length; if (pts) { this.total += pts; this.say('bank', { pts, n, best: pts > this.best }); this.best = Math.max(this.best, pts); } this.reset(); }
}

const F = (e, id) => e.flips.some((f) => f.d.name === id);
// on(type, data, session memory) => true when done
export const CHALLENGES = [
  { id: 'c1', spot: 'court', name: 'Clear the 14', text: 'Ollie down the whole Courthouse stair set', on: (t, d) => t === 'gap' && d.id === 'c14' },
  { id: 'c2', spot: 'court', name: 'Flip the 14', text: 'Land any flip trick down the 14 stairs', on: (t, d) => t === 'gap' && d.id === 'c14' && d.flips.length },
  { id: 'c3', spot: 'court', name: 'The long way down', text: 'Grind 4 m or more of the Courthouse handrail', on: (t, d) => t === 'ground' && d.rail.name === 'Courthouse 14' && d.dist > 4 },
  { id: 'c4', spot: 'court', name: 'Double kink', text: 'Ride the kinked rail for 8 m', on: (t, d) => t === 'ground' && d.rail.name === 'Double-kink rail' && d.dist > 8 },
  { id: 'p1', spot: 'plaza', name: 'Ledge vocabulary', text: 'Three different grinds on granite ledges', on: (t, d, m) => t === 'ground' && d.rail.kind === 'ledge' && (d.kinds.forEach((k) => (m.k ||= {})[k] = 1), Object.keys(m.k).length >= 3) },
  { id: 'p2', spot: 'plaza', name: 'Balance sheet', text: 'Hold a manual for 2 seconds', on: (t, d) => t === 'manualed' && d.t >= 2 },
  { id: 'p3', spot: 'plaza', name: 'Flip in, flip out', text: 'One line with two flip tricks and a grind', line: true, on: (t, d, m) => { if (t === 'bank' || t === 'lost') { m.f = m.g = 0; } if (t === 'landed') m.f = (m.f || 0) + d.flips.length; if (t === 'trick' && /flip|shove/i.test(d.name) && !d.dist && m.last !== d) { m.t = (m.t || 0) + 1; } if (t === 'ground') m.g = 1; return m.g && m.f >= 2; } },
  { id: 'k1', spot: 'park', name: 'Harbor 12', text: 'Slide or grind the yellow rail into the park', on: (t, d) => t === 'ground' && d.rail.name === 'Harbor 12 rail' && d.dist > 2.5 },
  { id: 'k2', spot: 'park', name: 'Spine transfer', text: 'Go up one side of the spine and down the other', on: (t, d) => t === 'gap' && d.id === 'spine' },
  { id: 'k3', spot: 'park', name: 'Five-piece', text: 'Bank a line of five tricks', on: (t, d) => t === 'bank' && d.n >= 5 },
  { id: 'o1', spot: 'pool', name: 'Tile work', text: 'Grind the pool coping', on: (t, d) => t === 'ground' && d.rail.name === 'Pool coping' && d.dist > 1 },
  { id: 'o2', spot: 'pool', name: 'Out the deep end', text: 'Air 0.8 m above the pool lip', on: (t, d, m, s) => t === 'landed' && d.e.vert && d.e.above > 0.8 && s.map === 'pier' && s.P.y < 0.5 && s.P.x < -14 },
  { id: 'v1', spot: 'vert', name: 'Two metres up', text: 'Get 2 m above the vert coping', on: (t, d, m, s) => t === 'landed' && d.e.vert && d.e.above > 2 && s.map === 'pier' && s.P.x > 48 && s.P.z > 25 },
  { id: 'v2', spot: 'vert', name: 'Five-forty', text: 'Land a 540 on the vert ramp', on: (t, d) => t === 'landed' && d.e.vert && d.spin >= 3 },
  { id: 'v3', spot: 'vert', name: 'Upside down', text: 'Land a front flip or back flip', on: (t, d) => t === 'landed' && d.bodies.length },
  { id: 'm1', spot: 'mega', name: 'Send it', text: 'Clear the gap on The Launch', on: (t, d) => t === 'gap' && d.id === 'launch' },
  { id: 'm2', spot: 'mega', name: 'Send it with style', text: 'Clear The Launch with a flip or a 360', on: (t, d) => t === 'gap' && d.id === 'launch' && (d.flips.length || d.spin >= 2) },
  { id: 'h1', spot: 'hill', name: 'Speed check', text: 'Hit 45 km/h on Signal Hill', on: (t, d, m, s) => t === 'tick' && s.map === 'pier' && s.P.x < -46 && s.speed * 3.6 > 45 && s.mode === 'ground' },
  { id: 'h2', spot: 'hill', name: 'Curb your speed', text: 'Grind 12 m of the Signal Hill curb', on: (t, d) => t === 'ground' && d.rail.name === 'Signal Hill curb' && d.dist > 12 },
  { id: 'x1', spot: 'park', name: 'Ten thousand', text: 'Bank a 10,000 point line', on: (t, d) => t === 'bank' && d.pts >= 10000 },
  { id: 'x2', spot: 'court', name: 'Tre', text: 'Land a clean 360 Flip anywhere', on: (t, d) => t === 'landed' && F(d, '360 Flip') && d.e.clean },
  { id: 'l1', spot: 'lib', name: 'Overdue book', text: 'Clear all 16 stairs at The Library', on: (t, d) => t === 'gap' && d.id === 'l16' },
  { id: 'l2', spot: 'lib', name: 'Loud in the library', text: 'Land a flip down the 16', on: (t, d) => t === 'gap' && d.id === 'l16' && d.flips.length },
  { id: 'l3', spot: 'lib', name: 'Shelf life', text: 'Grind 4 m of the Library hubba', on: (t, d) => t === 'ground' && d.rail.name === 'Library hubba' && d.dist > 4 },
  { id: 'n1', spot: 'long', name: 'Two at once', text: 'Clear two of the Long Steps in one ollie', on: (t, d) => t === 'gap' && d.id === 'l2' },
  { id: 'n2', spot: 'long', name: 'All three', text: 'Clear every one of the Long Steps in one go', on: (t, d) => t === 'gap' && d.id === 'l5' },
  { id: 'g1', spot: 'gym', name: 'Handrail class', text: 'Grind 3 m of either Gym 14 rail', on: (t, d) => t === 'ground' && d.rail.name === 'Gym 14' && d.dist > 3 },
  { id: 'g2', spot: 'gym', name: 'Upside down board', text: 'Darkslide any rail or ledge', on: (t, d) => t === 'ground' && /Darkslide/.test(d.name) },
  { id: 'q1', spot: 'quad', name: 'Covered walk', text: 'Grind 6 m of the covered walk ledge', on: (t, d) => t === 'ground' && d.rail.name === 'Covered walk ledge' && d.dist > 6 },
  { id: 'q2', spot: 'quad', name: 'Mind the bar', text: 'Hippie jump over a rail', on: (t) => t === 'hippied' },
  { id: 'a1', spot: 'amph', name: 'Front row', text: 'Drop the whole Amphitheatre', on: (t, d) => t === 'gap' && d.id === 'amph' },
  { id: 'b1', spot: 'basin', name: 'Pool party', text: 'Grind 3 m of the Basin coping', on: (t, d) => t === 'ground' && d.rail.name === 'Basin coping' && d.dist > 3 },
  { id: 'b2', spot: 'basin', name: 'On your hands', text: 'Hold a handplant for a second', on: (t, d) => t === 'planted' && /plant/i.test(d.name) && d.t >= 1 },
  { id: 's1', spot: 'spill', name: 'Flood warning', text: 'Hit 50 km/h in the canal', on: (t, d, m, s) => t === 'tick' && s.map === 'works' && s.speed * 3.6 > 50 && s.mode === 'ground' },
  { id: 's2', spot: 'canal', name: 'Drum gap', text: 'Clear the canal kicker gap', on: (t, d) => t === 'gap' && d.id === 'drum' },
  { id: 's3', spot: 'canal', name: 'Off the bridge', text: 'Ollie from the bridge to the canal floor', on: (t, d) => t === 'gap' && d.id === 'bridge' },
  { id: 'w1', spot: 'ware', name: 'Night shift', text: 'Grind 3 m of a warehouse ledge', on: (t, d) => t === 'ground' && d.rail.name === 'Warehouse ledge' && d.dist > 3 },
  { id: 'w2', spot: 'ware', name: 'Turn it around', text: 'Three reverts in one line', on: (t, d, m) => { if (t === 'bank' || t === 'lost') m.n = 0; if (t === 'reverted') m.n = (m.n || 0) + 1; return m.n >= 3; } },
  { id: 'e1', spot: 'dock', name: 'Special delivery', text: 'Jump clean over the flatbed', on: (t, d) => t === 'gap' && d.id === 'flat' },
  { id: 'e2', spot: 'cont', name: 'Stacked', text: 'Hop between the containers', on: (t, d) => t === 'gap' && d.id === 'boxes' },
  { id: 'e3', spot: 'hill', name: 'Free ride', text: 'Hold on to a car for 4 seconds', on: (t, d) => t === 'skitched' && d.t >= 4 },
  { id: 'x3', spot: 'mega', name: 'Hall of pain', text: 'Take a slam at 12 m/s or more', on: (t, d) => t === 'slam' && d.v >= 12 },
];
export class Challenges {
  constructor(done, say) { this.done = new Set(done); this.say = say; this.mem = {}; }
  feed(t, d, s) { for (const c of CHALLENGES) if (!this.done.has(c.id)) { if (c.on(t, d, this.mem[c.id] ||= {}, s)) { this.done.add(c.id); this.say(c); } } }
}
