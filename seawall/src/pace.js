// Frame pacing. An even frame rate comes first: very fast screens draw every second refresh, timer jitter is taken
// out of the time step, and picture quality steps down as soon as frames are missed. If even the lightest picture
// misses, the game locks to every second refresh, because a steady 30 looks far smoother than a wavering 45.
export const LEVELS = [[1, 0, 2], [1, 0, 1], [0.87, 0, 1], [0.75, 0, 1], [0.65, 0, 0], [0.6, 1, 0], [0.5, 1, 0]]; // [resolution, lighter shading, 2 contact shadows + light shafts / 1 light shafts]
const LAST = LEVELS.length - 1;
export class Pace {
  constructor(set, level = 2) { this.set = set; this.L = level; this.from = level; this.best = 0; this.P = 16.67; this.fast = 0; this.win = []; this.skip = 0; this.good = 0; this.since = 99; this.bad = this.floor = 0; this.half = false; this.quick = 0; this.pr = 0; this.spare = 0; this.fps = 60; set(level); }
  go(l) { l = Math.max(this.best, Math.min(LAST, l)); if (l === this.L) return false; this.L = l; this.set(l); this.skip = 8; this.win.length = 0; this.since = 0; this.good = this.bad = 0; return true; }
  // true when a frame should wait. Called on every refresh with the time since the last drawn frame
  early(raw) {
    const gap = raw > this.pr ? raw - this.pr : raw; this.quick = gap < 10 ? Math.min(60, this.quick + 2) : Math.max(0, this.quick - 1);
    const wait = this.half ? raw < this.P * 2 - 5 : raw < 10 && this.quick > 10; if (this.half && wait) this.spare++; this.pr = wait ? raw : 0; return wait;
  }
  step(raw) { // a time step snapped to whole refreshes, so motion advances evenly
    if (raw > 10 && raw < 15) this.fast = Math.min(60, this.fast + 1); else if (raw < 18) this.fast = Math.max(0, this.fast - 1);
    const base = this.fast > 30 ? 11.1 : 16.67; if (Math.abs(this.P - base) > base * 0.2) this.P = base; if (Math.abs(raw - this.P) < this.P * 0.12) this.P += (raw - this.P) * 0.02;
    const n = Math.round(raw / this.P); return n >= 1 && n <= 4 && Math.abs(raw - n * this.P) < this.P * 0.3 ? n * this.P : raw;
  }
  watch(raw) {
    if (this.skip > 0) { this.skip--; return; } const w = this.win, T = this.half ? this.P * 2 : this.P; w.push(raw); if (w.length < 45) return;
    let sum = 0, late = 0; for (const x of w) { sum += x; if (x > T * 1.4) late++; } const ft = sum / w.length; late /= w.length; w.length = 0; this.since++; this.fps = 1000 / ft;
    if (this.half) { const s = this.spare; this.spare = 0; if (s > 30) { if (this.capped) { this.half = this.capped = false; return; } } else if (s < 3 && late < 0.1) this.capped = true; } // the phone's own 30 fps limit came, or went
    if (late > 0.04) {
      this.good = 0; if (late < 0.12 && ++this.bad < 2) return; // one stray hitch is not a trend
      if (this.rose && this.since <= 4) this.best = Math.min(LAST, this.L + 1); this.rose = false; // that step up was too much: do not try it again
      if (this.L === LAST) { if (!this.half && late > 0.15 && ++this.floor >= 2) { this.half = true; this.best = 0; this.floor = this.spare = 0; this.go(this.from); } return; }
      this.floor = 0; if (this.fell !== true) { this.from = this.L; this.fell = true; } this.go(this.L + (ft > T * 1.6 ? 4 : late > 0.4 ? 2 : 1));
    } else { this.bad = 0; this.fell = false; if (late < 0.02 && ++this.good >= 7 && this.L > this.best) { this.go(this.L - 1); this.rose = true; } }
  }
}
