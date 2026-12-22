// Headless checks: every map builds, can be ridden, and its headline mechanic works. `npm test`, or `npm test <map id>`.
import { MAPS } from '../src/maps.js';
import { buildCourse } from '../src/course.js';
import { badgeMet } from '../src/score.js';
import { mergeSaves } from '../src/save.js';
import { ride } from './bot.mjs';

const only = process.argv[2], out = [], T0 = Date.now();
const check = (map, name, ok, info = '') => { out.push(`  ${ok ? 'ok  ' : 'FAIL'} ${map}: ${name}${info !== '' ? `  (${info})` : ''}`); if (!ok) process.exitCode = 1; };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const slowDown = (v) => ({ act: (r, i) => { if (r.mode === 'ground' && r.speed > v) i.pitch = 0.7; else if (r.mode === 'ground' && r.speed > v - 2) i.pitch = 0; } });

for (const m of MAPS) {
  if (only && m.id !== only) continue;
  const c = await buildCourse(m), cruise = ride(c, { tuck: false }), quick = ride(c);
  check(m.id, 'terrain is finite', !c.PH.some(Number.isNaN));
  check(m.id, 'badge ids are unique', new Set(m.badges.map((b) => b.id)).size === m.badges.length);
  if (m.kind !== 'chute') check(m.id, 'can be finished', cruise.r.finished || quick.r.finished, `${(cruise.r.finishTime || quick.r.finishTime).toFixed(1)}s`);
  check(m.id, 'speeds stay sane', quick.stats.topSpeed < 215, `${quick.stats.topSpeed.toFixed(0)} km/h`);
  if (m.kind === 'trees') {
    // a rider who controls their speed has a clean line through; faster riding brushes trunks and scores for it
    let best = null; for (const v of [11, 12.5, 14]) { const r = ride(c, { policy: slowDown(v), maxT: 200, skill: 1.2 }); if (!best || r.log.crashes.length < best.log.crashes.length) best = r; }
    check(m.id, 'a careful rider gets down with at most one crash', best.r.finished && best.log.crashes.length <= 1, `${best.log.crashes.length} crashes`);
    const near = ride(c, { skill: 0.1, policy: { offset: () => 17 } }); check(m.id, 'riding off the cleared line registers near misses', near.stats.nearMisses > 2, near.stats.nearMisses);
    check(m.id, 'speed chains build', Math.max(quick.stats.bestSpeedChain, near.stats.bestSpeedChain) > 4, quick.stats.bestSpeedChain.toFixed(1) + 's');
  }
  if (m.kind === 'chute') {
    check(m.id, 'the slab lets go', quick.log.av.some((e) => e.startsWith('whumpf')) || cruise.log.av.some((e) => e.startsWith('whumpf')));
    const boost = ride(c, { policy: { act: (r, i) => { i.boost = true; } } }); check(m.id, 'the slide can be outrun', [boost, quick, cruise].some((q) => q.r.finished && q.stats.escapes > 0));
    const stop = ride(c, { start: m.slab[0].d0 + 60, tuck: false, policy: { act: (r, i, d, s) => { if (s.av.state === 'idle') s.av.stress = 1; i.pitch = 1; } }, maxT: 40 }); check(m.id, 'stopping gets you buried', stop.r.mode === 'buried');
  }
  if (m.kind === 'park') {
    const lips = c.kickers.filter((k) => !k.xo).map((k) => k.d);
    const spin = ride(c, { policy: { act: (r, i, d) => { if (r.mode === 'ground') { const l = lips.find((k) => d > k - 9 && d < k - 0.4); i.jump = !!l; } else if (r.mode === 'air') { i.pitch = 0; i.steer = r.pred.t > 0.4 ? -1 : 0; i.grab = r.airTime > 0.2 && r.pred.t > 0.35 ? 1 : 0; } } } });
    check(m.id, 'spins and grabs land and score', spin.stats.maxSpin >= 540 && spin.stats.bestTrick > 900, `${spin.stats.bestTrickName} ${spin.stats.bestTrick}`);
    const rail = c.rails[0], g = ride(c, { start: -rail.zMax - 18, maxT: 6, policy: { offset: () => rail.P[0][0] - c.centerX(-rail.zMax) } }); check(m.id, `rides onto the ${rail.name}`, g.log.rails.includes(rail.name));
    check(m.id, 'badges fire from stats', m.badges.some((b) => badgeMet(b, spin.stats)));
  }
  if (c.pipe) {
    let side = 1, was = 'ground';
    const p = ride(c, { start: c.pipe.d0 - 10, policy: { act: (r, i, d) => { const u = r.pos.x - c.centerX(d); if (r.mode === 'ground') { if (was === 'air') side = -Math.sign(u); const e = wrap(-side * 0.95 - (r.sw > 0 ? r.yaw : r.yaw + Math.PI)); i.steer = Math.max(-1, Math.min(1, -e * 2.5)); i.pitch = -1; i.jump = u * side > 4 && u * side < 8.3; } else if (r.mode === 'air') { i.pitch = 0; i.steer = r.pred.t > 0.55 ? -1 : 0; } was = r.mode; } } });
    check(m.id, 'halfpipe airs come back into the pipe', p.stats.pipeHits >= 4 && p.log.crashes.length === 0, `${p.stats.pipeHits} hits, ${p.stats.maxAir.toFixed(1)}s max`);
  }
}
if (!only) {
  const a = { v: 2, maps: { ember: { score: 10, time: 50, badges: { x: 1 } } } }, b = { v: 2, maps: { ember: { score: 30, time: 60, badges: { y: 1 } }, whumpf: { score: 5 } } }, s = mergeSaves(a, b);
  check('save', 'merging keeps the best of both', s.maps.ember.score === 30 && s.maps.ember.time === 50 && s.maps.ember.badges.x && s.maps.ember.badges.y && s.maps.whumpf.score === 5);
}
console.log(out.join('\n') + `\n${process.exitCode ? 'FAILED' : 'all good'} in ${((Date.now() - T0) / 1000).toFixed(1)}s`);
