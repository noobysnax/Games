// Turns one thumb into tricks. Units: 1 = a comfortable short thumb move. x right, y up.
//   tap / hold and release : ollie, higher the longer you hold
//   swipe                  : the direction (and curve) picks the flip
//   pull down first        : optional, loads the tail like the real thing
//   push up slowly, flick down : the same tricks off the nose (nollie)
// The pop fires the instant a swipe starts; the flip is decided a few frames later, mid-air.
// That keeps input latency at zero while still reading curves.
const deg = (x, y) => Math.atan2(x, y) * 180 / Math.PI, wrap = (a) => ((a + 540) % 360) - 180;
export const FIRE = 0.42, FAST = 3.4;

export class Flick {
  constructor(emit) { this.emit = emit; this.active = false; this.pts = []; this.hx = this.hy = 0; this.hold = false; }
  down(x, y, t, airborne) { this.active = true; this.fired = false; this.done = false; this.doneT = 0; this.load = 0; this.t0 = t; this.pts = [{ x, y, t }]; this.ax = this.ox = x; this.ay = this.oy = y; this.at = t; this.hold = true; this.hx = this.hy = 0; this.air0 = airborne; this.x = x; this.y = y; this.quick = false; this.idle = t; }
  vel(t) { const p = this.pts, n = p.length; let i = n - 1; while (i > 0 && t - p[i].t < 0.045) i--; const a = p[i], b = p[n - 1], d = Math.max(0.008, b.t - a.t); return [(b.x - a.x) / d, (b.y - a.y) / d]; }
  move(x, y, t, airborne) {
    if (!this.active) return;
    this.pts.push({ x, y, t }); if (this.pts.length > 160) this.pts.shift(); this.x = x; this.y = y;
    const [vx, vy] = this.vel(t), sp = Math.hypot(vx, vy); if (sp > 1) this.idle = t;
    if (this.fired) { if (!this.done) this.track(t, sp); else this.offset(); return; }
    const dx = x - this.ax, dy = y - this.ay, d = Math.hypot(dx, dy), vert = Math.abs(vy) > Math.abs(vx) * 1.5;
    if (this.load === 0) {
      if (sp > FAST && vy < 0 && vert) { if (dy < -0.25) { this.load = -1; this.quick = true; this.anchor(x, y, t); } }
      else if (sp > FAST) { if (d > FIRE) this.fire(t); }
      else { if (dy < -0.4) { this.load = -1; this.anchor(x, y, t); } else if (dy > 0.45 && vert) { this.load = 1; this.anchor(x, y, t); } else if (Math.abs(dx) > 0.5) this.anchor(x, y, t); }
    } else {
      const k = -this.load, away = dy * k; // away: movement back off the loaded end
      if (away < 0 && (vert || sp < FAST)) this.anchor(x, y, t);
      else if (sp > FAST) { if (d > FIRE) this.fire(t); }
      else if (d > 0.5) { if (away > 0.5) this.load = 0; this.anchor(x, y, t); }
    }
    this.offset(); void airborne;
  }
  anchor(x, y, t) { this.ax = x; this.ay = y; this.at = t; }
  offset() { const c = (v) => Math.max(-1, Math.min(1, v)); this.hx = c((this.x - this.ox) / 0.95); this.hy = c((this.y - this.oy) / 0.95); }
  // the harder the flick, the faster the board turns
  fire(t) { this.fired = true; this.tf = t; this.nollie = this.load === 1; this.hold = false; const [vx, vy] = this.vel(t); this.emit({ type: 'pop', nollie: this.nollie, power: Math.min(1, 0.66 + (t - this.t0) * 1.1), rate: Math.min(1.15, Math.max(0.88, 0.86 + Math.hypot(vx, vy) * 0.014)) }); }
  track(t, sp) { if (t - this.tf > 0.14 || t - this.tf > 0.035 && sp < 2.4) this.finish(t); }
  finish(t) { this.done = true; this.id = classify(this.pts.filter((p) => p.t >= this.at - 1e-6), this.ax, this.ay, this.nollie); this.emit({ type: 'trick', id: this.id }); this.ox = this.x; this.oy = this.y; this.hx = this.hy = 0; this.doneT = t; }
  update(t) { if (!this.active) return; if (this.fired && !this.done) this.track(t, t - this.pts[this.pts.length - 1].t > 0.05 ? 0 : 9); if (this.done && !this.hold && t - this.doneT > 0.12) this.hold = true; }
  up(t, airborne) {
    if (!this.active) return; const grabbing = this.hold && airborne && (this.done || this.air0) && t - (this.doneT || this.t0) > 0.25; this.active = false; this.hold = false;
    if (grabbing) { const [vx, vy] = this.vel(t); if (Math.hypot(vx, vy) > FAST * 1.3) { this.emit({ type: 'finger' }); return; } }
    if (this.fired) { if (!this.done) this.finish(t); return; }
    const held = t - this.t0; if (airborne && (held > 0.22 || this.air0 && held > 0.12)) return;
    const nollie = this.load === 1 || this.load === -1 && this.quick && held < 0.24;
    if (this.load !== -1) { const p = this.pts[0]; if (Math.hypot(this.x - p.x, this.y - p.y) > 0.6) { this.id = classify(this.pts, p.x, p.y, false); this.emit({ type: 'pop', nollie: false, power: 0.86 }); this.emit({ type: 'trick', id: this.id }); return; } } // a slow swipe still means what it draws
    this.emit({ type: 'pop', nollie, power: Math.min(1, 0.5 + held * 1.3) }); this.emit({ type: 'trick', id: 'ollie' }); this.id = nollie ? 'nollie' : 'ollie';
  }
  cancel() { this.active = this.hold = false; }
}

export function classify(pts, ax, ay, flipY) {
  const s = flipY ? -1 : 1, P = pts.map((p) => [p.x - ax, (p.y - ay) * s]).filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 0.004);
  if (P.length < 2) return 'ollie';
  const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const len = cum[cum.length - 1], at = (f) => { const t = f * len; let i = 1; while (i < cum.length - 1 && cum[i] < t) i++; const k = (t - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k]; };
  const a = at(0.02), b = at(0.4), c = at(0.6), d = at(1), a1 = deg(b[0] - a[0], b[1] - a[1]), a2 = deg(d[0] - c[0], d[1] - c[1]), th = deg(d[0], d[1]), turn = wrap(a2 - a1);
  if (len > 0.75 && Math.abs(turn) > 48) {
    if (Math.abs(a1) > 50 && Math.abs(a2) < 58) return a1 < 0 ? 'tre' : 'laser';
    if (Math.abs(a1) < 52 && Math.abs(a2) > 58) return a2 < 0 ? 'hardflip' : 'inward';
  }
  const l = th < 0, m = Math.abs(th);
  if (m <= 20) return 'ollie'; if (m <= 67) return l ? 'kickflip' : 'heelflip';
  if (m <= 113) return len > 2.3 ? (l ? 'shove360' : 'fsshove360') : l ? 'shove' : 'fsshove';
  return l ? 'varial' : 'varheel';
}
