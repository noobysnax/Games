// Avalanche simulation: wind slabs that load up as you ride them, crack, release above you and chase you out.
// The slide is a moving front along the course with a ragged lateral profile. Headless; fx.js draws it.

import { clamp, smooth, damp, fbm } from './util.js';

export class Avalanche {
  constructor(course) { this.course = course; this.spec = course.spec; this.zones = this.spec.slab || []; this.reset(); }
  reset() {
    this.state = 'idle'; this.zone = 0; this.stress = 0; this.t = 0; this.front = -1e9; this.start = 0; this.crack = 0; this.v = 0; this.gap = 999;
    this.size = 0; this.seed = 0; this.stopAt = 0; this.saved = false;
  }
  get active() { return this.state === 'crack' || this.state === 'run'; }
  /** Front position (distance downhill) at lateral position x. */
  frontAt(x) {
    const c = this.course, u = x - c.centerX(this.front), w = c.halfWidth(this.front) + 7;
    return this.front - 7 * (u / w) * (u / w) + fbm(x * 0.12 + this.seed, this.front * 0.03, 2) * 3.5;
  }
  step(dt, r, events) {
    if (!this.zones.length) return;
    const d = -r.pos.z, z = this.zones[this.zone];
    if (this.state === 'idle') {
      if (!z || r.finished) return;
      const inside = d > z.d0 && d < z.d1;
      if (inside && r.mode === 'ground') this.stress += (0.015 + r.carve * 0.12 + r.skid * 0.04 + smooth(15, 27, r.speed) * 0.1) * z.sens * dt;
      else if (!inside) this.stress = Math.max(0, this.stress - 0.12 * dt);
      for (const e of r.events) if (inside && ((e.type === 'land' && !e.seen) || e.type === 'crash')) { e.seen = 1; this.stress += e.type === 'crash' ? 0.4 : clamp((e.impact - 3) / 16, 0, 0.7) * z.sens; }
      if (this.stress >= 1 || (z.force && d > z.d1 - 4)) {
        this.stress = 1; this.state = 'crack'; this.t = 0; this.seed += 7.3; this.start = this.crack = Math.max(-20, d - z.lead); this.front = this.start; this.v = 0; this.size = 0;
        this.stopAt = this.zone > 0 && this.spec.av.stop2 ? this.spec.av.stop2 : this.spec.av.stop;
        events.push({ type: 'whumpf', d: this.crack });
      }
      return;
    }
    if (this.state === 'crack') {
      this.t += dt; this.gap = d - this.front;
      if (this.t > 0.9) { this.state = 'run'; this.t = 0; this.v = 9; events.push({ type: 'release' }); }
      return;
    }
    if (this.state === 'run') {
      this.t += dt; this.size = damp(this.size, 1, 0.8, dt);
      const slope = this.course.shape.slopeDeg(this.front) * Math.PI / 180, gap = d - this.frontAt(r.pos.x);
      // terminal speed follows the slope; it closes in when you are far ahead and hangs on your heels when it is close
      let vt = this.spec.av.base * Math.sqrt(clamp(Math.sin(slope) / 0.66, 0.02, 1.4));
      vt *= 1 + clamp((gap - 20) / 55, 0, 0.6) - 0.07 * smooth(14, 4, gap);
      if (this.front > this.stopAt) vt *= Math.max(0, 1 - (this.front - this.stopAt) / 55);
      this.v = damp(this.v, vt, vt > this.v ? 1.1 : 1.6, dt);
      this.front += this.v * Math.cos(slope) * dt;
      this.gap = gap;
      if (r.mode !== 'buried' && !r.finished && gap < -0.8 && r.height < 4.5) { r.bury(); events.push({ type: 'caught' }); }
      if (this.v < 2.5 || this.front > this.stopAt + 60) {
        this.state = 'done'; this.t = 0; this.gap = 999;
        if (r.mode !== 'buried' && !this.saved) { this.saved = true; events.push({ type: 'escaped' }); }
      } else if (r.finished && r.mode !== 'buried' && !this.saved) { this.saved = true; events.push({ type: 'escaped' }); }
      return;
    }
    if (this.state === 'done') {
      this.t += dt; this.size = damp(this.size, 0, 0.5, dt);
      if (this.zone < this.zones.length - 1 && this.t > 1.5) { this.zone++; this.state = 'idle'; this.stress = 0; this.saved = false; }
    }
  }
}
