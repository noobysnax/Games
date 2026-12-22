// Scoring: tricks, near misses, speed chains and outrunning slides all feed one chain. The chain stays alive for a
// couple of seconds after each link; let it lapse and it banks (points × multiplier), crash and it is gone.
// Also keeps the run stats that badges are judged on. Headless.

export const WINDOW = 2.6;

export class Scorer {
  constructor(spec) { this.spec = spec; this.events = []; this.reset(); }
  reset() {
    this.score = 0; this.events.length = 0; this.clear();
    this.speedT = 0; this.speedLow = 0; this.speedPts = 0; this.speedOn = false; this.closePts = 0; this.closeT = 0; this.nearRow = 0; this.sinceNear = 99;
    this.railSet = new Set(); this.trickCount = {};
    this.stats = { score: 0, bestTrick: 0, bestTrickName: '', bestChain: 0, bestChainLen: 0, nearMisses: 0, treeHits: 0, crashes: 0, finished: 0, time: 0, maxSpin: 0, maxFlips: 0, maxAir: 0,
      railCount: 0, pipeHits: 0, topSpeed: 0, triggers: 0, escapes: 0, closeTime: 0, bestSpeedChain: 0 };
  }
  clear() { this.items = []; this.base = 0; this.weight = 0; this.timer = 0; this.live = false; }
  get mult() { return Math.min(12, 1 + this.weight); }
  get total() { return Math.round(this.base * this.mult); }
  emit(type, data) { this.events.push(Object.assign({ type }, data)); }

  add(name, pts, { weight = 0.5, group = false, hold = WINDOW, trick = false } = {}) {
    if (trick) {
      // repeating a trick within a run is worth less each time
      const key = name.replace(/ · .*/, ''), n = this.trickCount[key] = (this.trickCount[key] || 0) + 1;
      pts *= [1, 0.85, 0.65, 0.5, 0.4][Math.min(n, 5) - 1];
    }
    pts = Math.round(pts / 5) * 5;
    const last = this.items[this.items.length - 1];
    if (group && last && last.name === name) { last.points += pts; last.count++; }
    else this.items.push({ name, points: pts, count: 1 });
    this.base += pts; this.weight += weight; this.timer = Math.max(this.timer, hold); this.live = true;
    return pts;
  }
  bank() {
    if (!this.live) return;
    const pts = Math.round(this.total / 10) * 10, n = this.items.reduce((a, i) => a + (i.trick === false ? 0 : i.count), 0), st = this.stats;
    this.score += pts; st.score = this.score;
    const best = pts > st.bestChain;
    if (best) st.bestChain = pts;
    st.bestChainLen = Math.max(st.bestChainLen, n);
    this.emit('bank', { points: pts, items: this.items, mult: this.mult, best });
    this.clear();
  }
  drop(why) { if (this.live && this.base > 0) this.emit('lost', { points: this.total, why }); this.clear(); this.speedOn = false; this.speedT = this.speedPts = 0; this.closePts = 0; this.nearRow = 0; }

  /** Feed rider + avalanche events, then advance timers. `boost(x)` tops up the rider's boost meter. */
  step(dt, r, av, avEvents) {
    const st = this.stats;
    st.topSpeed = Math.max(st.topSpeed, r.speed * 3.6);
    this.sinceNear += dt;
    for (const e of r.events) {
      if (e.scored) continue;
      e.scored = 1;
      if (e.type === 'land') {
        if (e.quality === 'crash') continue;
        if (e.air > 0.6) st.maxAir = Math.max(st.maxAir, e.air);
        if (e.pipe) st.pipeHits++;
        if (e.item) {
          const q = e.quality === 'perfect' ? 1.25 : e.quality === 'sketchy' ? 0.45 : 1;
          const pts = this.add(e.item.name, e.item.points * q, { trick: true, weight: e.item.name === 'Air' ? 0.15 : 0.5, hold: e.quality === 'sketchy' ? 1.1 : WINDOW });
          if (pts > st.bestTrick) { st.bestTrick = pts; st.bestTrickName = e.item.name; }
          st.maxSpin = Math.max(st.maxSpin, e.item.spin); st.maxFlips = Math.max(st.maxFlips, e.item.flips);
          r.boost = Math.min(1, r.boost + pts / 4200 + (e.quality === 'perfect' ? 0.07 : 0));
          this.emit('trick', { name: e.item.name, points: pts, quality: e.quality });
        }
      } else if (e.type === 'trick') {
        const pts = this.add(e.name, e.points, { trick: true, weight: e.kind === 'press' ? 0.25 : 0.5 });
        if (pts > st.bestTrick) { st.bestTrick = pts; st.bestTrickName = e.name; }
        if (e.rail) { this.railSet.add(e.rail); st.railCount = this.railSet.size; }
        r.boost = Math.min(1, r.boost + pts / 4200);
        this.emit('trick', { name: e.name, points: pts, quality: 'clean' });
      } else if (e.type === 'near') {
        st.nearMisses++;
        this.nearRow = this.sinceNear < 2.6 ? this.nearRow + 1 : 1; this.sinceNear = 0;
        const close = 1 - Math.min(1, e.gap / 1.15), pts = (40 + 90 * close) * Math.min(2, Math.max(0.6, e.speed / 14)) * (1 + 0.12 * Math.min(8, this.nearRow - 1));
        const got = this.add('Near miss', pts, { group: true, weight: 0.12 });
        r.boost = Math.min(1, r.boost + 0.025 + 0.03 * close);
        this.emit('near', { points: got, row: this.nearRow, close, side: e.side });
      } else if (e.type === 'crash') { st.crashes++; this.drop('crash'); }
      else if (e.type === 'hit' || e.type === 'bump') { if (e.kind === 'tree') { st.treeHits++; if (e.type === 'bump') { this.endSpeed(); this.nearRow = 0; } } }
      else if (e.type === 'buried') this.drop('buried');
      else if (e.type === 'finish') { this.endSpeed(); this.endClose(); this.bank(); st.finished = 1; st.time = e.time; }
    }
    for (const e of avEvents) {
      if (e.scored) continue;
      e.scored = 1;
      if (e.type === 'whumpf') st.triggers++;
      if (e.type === 'escaped') { this.endClose(); st.escapes++; this.add('Outran the slide', 1500, { weight: 1 }); r.boost = 1; this.emit('escape', {}); if (r.finished) this.bank(); }
    }
    if (r.finished || r.mode === 'buried' || r.mode === 'crash') return;

    // speed chain: stay above the map's threshold, tiers climb every four seconds
    const thr = this.spec.speedChain;
    if (r.speed > thr) { this.speedT += dt; this.speedLow = 0; if (!this.speedOn && this.speedT > 1.6) this.speedOn = true; }
    else if (this.speedT > 0) { this.speedLow += dt; if (!this.speedOn || this.speedLow > 0.7) this.endSpeed(); }
    if (this.speedOn) { this.speedPts += (r.speed / thr) ** 2 * (14 + 8 * Math.min(5, Math.floor(this.speedT / 4))) * dt; st.bestSpeedChain = Math.max(st.bestSpeedChain, this.speedT); }

    // riding right in front of the slide pays
    if (av && av.state === 'run' && av.gap < 15 && av.gap > 0) { this.closeT += dt; this.closePts += (16 - av.gap) * 14 * dt; st.closeTime += dt; } else if (this.closeT > 0 && (!av || av.gap > 22 || av.state !== 'run')) this.endClose();

    if (this.live) {
      const holding = r.mode === 'air' ? r.airTime > 0.25 || this.timer < 0.6 : r.mode === 'rail' || r.press !== 0;
      if (!holding) this.timer -= dt * (this.speedOn || this.closeT > 0 ? 0.45 : 1);
      if (this.timer <= 0) this.bank();
    }
  }
  endSpeed() {
    if (this.speedOn && this.speedPts > 40) this.add(`Speed chain ${this.speedT.toFixed(1)}s`, this.speedPts, { weight: 0.08 * Math.floor(this.speedT / 2) });
    this.speedOn = false; this.speedT = 0; this.speedPts = 0; this.speedLow = 0;
  }
  endClose() { if (this.closePts > 30) this.add(`Powder breath ${this.closeT.toFixed(1)}s`, this.closePts, { weight: 0.5 }); this.closePts = 0; this.closeT = 0; }
}

/** Which of a map's badges do these stats satisfy? */
export function badgeMet(b, s) {
  if (b.fin && !s.finished) return false;
  return b.max ? s[b.s] <= b.g : s[b.s] >= b.g;
}
/** 0..1 progress for a badge, for the pause and result screens. */
export function badgeProgress(b, s) { return badgeMet(b, s) ? 1 : b.max ? 0 : Math.max(0, Math.min(0.99, (s[b.s] || 0) / b.g)); }
