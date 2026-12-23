// Frame pacing. Holds an even frame rate: caps very fast screens, removes timer jitter from the time step,
// and steps picture quality down when frames are being missed. Quality only climbs back while it stays smooth.
export const LEVELS = [[1, 0, 1], [0.85, 0, 1], [0.72, 0, 1], [0.72, 0, 0], [0.6, 0, 0], [0.6, 1, 0], [0.5, 1, 0]]; // [resolution, lighter shading, contact shadows and light shafts]
export class Pace {
  constructor(set, level = 1) { this.set = set; this.L = level; this.best = 0; this.P = 16.67; this.fast = 0; this.win = []; this.skip = 0; this.good = 0; this.since = 99; this.ref = null; this.cap = 0; set(level); }
  go(l) { l = Math.max(this.best, Math.min(LEVELS.length - 1, l)); if (l === this.L) return false; this.L = l; this.set(l); this.skip = 8; this.win.length = 0; this.since = 0; this.good = 0; return true; }
  // true when a frame should wait: 120 and 144 Hz screens draw every second refresh
  early(raw) { return raw < 10; }
  step(raw) { // a time step snapped to whole refreshes, so motion advances evenly
    if (raw > 10 && raw < 15) this.fast = Math.min(60, this.fast + 1); else if (raw < 18) this.fast = Math.max(0, this.fast - 1);
    const base = this.fast > 30 ? 11.1 : 16.67; if (Math.abs(this.P - base) > base * 0.2) this.P = base; if (Math.abs(raw - this.P) < this.P * 0.12) this.P += (raw - this.P) * 0.02;
    const n = Math.round(raw / this.P); return n >= 1 && n <= 3 && Math.abs(raw - n * this.P) < this.P * 0.3 ? n * this.P : raw;
  }
  watch(raw) {
    if (this.skip > 0) { this.skip--; return; } const w = this.win; w.push(raw); if (w.length < 45) return;
    let sum = 0, late = 0; for (const x of w) { sum += x; if (x > this.P * 1.5) late++; } const ft = sum / w.length; late /= w.length; w.length = 0; this.since++;
    if (this.cap && ft < this.cap * 1.25 && ft > this.cap * 0.85) return; // the phone itself limits the frame rate
    if (late > 0.1) {
      this.good = 0; if (this.rose && this.since <= 4) { this.best = this.L + 1; this.rose = false; } // that step up was too much: do not try it again
      const r = this.ref; if (!r) this.ref = { ft, L: this.L }; else if (this.L - r.L >= 4 || this.L === LEVELS.length - 1) { if (ft > r.ft * 0.92) { this.cap = ft; this.ref = null; this.go(r.L); return; } }
      this.rose = false; this.go(this.L + (ft > 27 ? 4 : 1));
    } else { this.cap = 0; this.ref = null; if (late < 0.03 && ++this.good >= 7 && this.L > this.best) { this.go(this.L - 1); this.rose = true; } }
  }
}
