// One run: rider + avalanche + scoring stepped together. main.js draws it, the tests ride it with bots.

import { Rider, STEP } from './physics.js';
import { Avalanche } from './avalanche.js';
import { Scorer } from './score.js';

export class Sim {
  constructor(course) {
    this.course = course; this.rider = new Rider(course); this.av = new Avalanche(course); this.score = new Scorer(course.spec); this.avEvents = [];
  }
  reset(d = 3) {
    this.rider.reset(d); this.av.reset(); this.score.reset(); this.avEvents.length = 0;
    // starting part-way down skips the slabs above
    while (this.av.zone < this.av.zones.length - 1 && d > this.av.zones[this.av.zone].d1) this.av.zone++;
  }
  /** Advance one physics step. Events pile up in rider.events, avEvents and score.events until the caller drains them. */
  step(inp) {
    this.rider.step(inp, STEP);
    this.av.step(STEP, this.rider, this.avEvents);
    this.score.step(STEP, this.rider, this.av, this.avEvents);
  }
  drain() { this.rider.events.length = 0; this.avEvents.length = 0; this.score.events.length = 0; }
}
