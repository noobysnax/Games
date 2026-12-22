// CPU opponent. Uses the same Input interface as a human and only sees the opponent's state
// as it was `react` frames ago, so it cannot react on frame 1.
import { emptyInput, STAGE_W, EX_COST, BURST_COST } from './sim.js';

// guard: keep blocking after being hit/blocking while the attacker is close. reversal: interrupt a pressure string
// (jab / invulnerable special) once the attacker keeps pressing. preBlock: block in advance when the
// opponent is in jab range and has been attacking a lot (covers the reaction window being longer than a jab).
// expect: how strongly a repeated move is answered. wise: jabs in ten seconds before it counts as repeating.
// tech: chance to break a throw by pressing H in time.
export const LEVELS = {
  easy:   { wise: 9, expect: 0.06, react: 34, block: 0.2, aggr: 0.36, combo: 0.05, special: 0.05, superUse: 0.3,  antiAir: 0.12, throwP: 0.06, punish: 0.12, idle: 0.7,  guard: 0.05, reversal: 0.03, preBlock: 0.02, tech: 0.05, mix: 0.05, height: 0.2, ex: 0.05, burst: 0.05, perfect: 0, air: 0.1, wake: 0.1 },
  normal: { wise: 7, expect: 0.82, react: 23, block: 0.36,  aggr: 0.43, combo: 0.28,  special: 0.2, superUse: 0.6,  antiAir: 0.35, throwP: 0.18, punish: 0.4,  idle: 0.28, guard: 0.35, reversal: 0.2,  preBlock: 0.22, tech: 0.25, mix: 0.2, height: 0.72, ex: 0.2, burst: 0.2, perfect: 0.02, air: 0.25, wake: 0.2 },
  hard:   { wise: 6, expect: 0.88, react: 17, block: 0.58, aggr: 0.54,  combo: 0.5,  special: 0.28, superUse: 0.85, antiAir: 0.55, throwP: 0.3, punish: 0.55,  idle: 0.12, guard: 0.55, reversal: 0.4,  preBlock: 0.45, tech: 0.45, mix: 0.35, height: 0.92, ex: 0.4, burst: 0.45, perfect: 0.06, air: 0.35, wake: 0.35 },
  boss:   { wise: 5, expect: 0.92, react: 7,  block: 0.92, aggr: 0.8,  combo: 1.0,  special: 0.4,  superUse: 1.0,  antiAir: 0.85, throwP: 0.5,  punish: 0.95, idle: 0.0,  guard: 0.8,  reversal: 0.8,  preBlock: 0.8, tech: 0.8, mix: 0.6, height: 0.92, ex: 0.75, burst: 0.85, perfect: 0.3, air: 0.5, wake: 0.6 },
};

// Per-style habits, so opponents feel different to fight
const STYLE = {
  'All-rounder': { keep: 0, jump: 1, grab: 1 }, Zoner: { keep: 0.35, jump: 0.7, grab: 0.8 }, Brawler: { keep: -0.1, jump: 0.8, grab: 1 },
  Speed: { keep: 0, jump: 1.2, grab: 0.8 }, Trapper: { keep: 0.25, jump: 0.8, grab: 0.8 }, Power: { keep: -0.05, jump: 0.7, grab: 1.2 },
  Trickster: { keep: 0.15, jump: 1.1, grab: 1 }, Aerial: { keep: 0, jump: 2, grab: 0.7 }, Grappler: { keep: -0.2, jump: 0.8, grab: 2.2 },
  'Zoner / Power': { keep: 0.15, jump: 0.6, grab: 1 },
};

// ease: 0 to 1, slides the opponent towards the next level down (used when a player keeps losing)
function settings(level, ease) {
  const k = LEVELS[level] ? level : 'normal', c = LEVELS[k], lower = LEVELS[{ boss: 'hard', hard: 'normal', normal: 'easy', easy: 'easy' }[k]];
  return ease > 0 ? Object.fromEntries(Object.keys(c).map(q => { const v = c[q] + (lower[q] - c[q]) * ease; return [q, q === 'react' || q === 'wise' ? Math.round(v) : v]; })) : c;
}
export function createAI(level = 'normal', { ease = 0 } = {}) {
  return { level, cfg: settings(level, ease), plan: [], hist: [], think: 0, pressure: [], contacts: [], projTimes: [], habit: {}, jabs: [], lastState: 'idle' };
}

function snap(f) {
  return { x: f.x, y: f.y, vy: f.vy, state: f.state, mf: f.mf, move: f.move, facing: f.facing };
}

function moveReach(mv) {
  if (!mv) return 0;
  if (mv.proj) return 2000;
  if (!mv.box) return 0;
  return mv.box.x + mv.box.w + (mv.lunge ? mv.lunge * mv.active : 0) + 30;
}

export function aiInput(m, side, ai) {
  let inp = think(m, side, ai);
  // Against someone who keeps jabbing, do not swing into the jab: only when it is recovering and this move reaches
  const fo = m.p[side], op = m.p[1 - side], d0 = Math.abs(op.x - fo.x);
  if (ai.jabs.length >= ai.cfg.wise && m.phase === 'fight' && ['idle', 'walk', 'crouch'].includes(fo.state) && fo.y <= 0 && op.y <= 0 && d0 < 190 && (inp.light !== inp.heavy || inp.special) && ['idle', 'walk', 'crouch', 'attack'].includes(op.state)) {
    const mv = inp.special ? fo.moves[inp.down ? 'S2' : 'S'] : inp.heavy ? fo.moves.H : fo.moves[inp.down ? 'CL' : 'L1'];
    const left = op.state === 'attack' ? op.move.startup + op.move.active + op.move.recovery - op.mf + 3 : 0, reach = mv.box ? mv.box.x + mv.box.w + 30 + (mv.lunge || 0) * 4 : 300;
    const safe = op.state === 'attack' && op.mf >= op.move.startup + op.move.active - 1 && left >= mv.startup - 1 && d0 <= reach || mv.invuln;
    if (!safe && m.rng() < ai.cfg.expect) { ai.plan = []; return { ...emptyInput(), block: true, [op.x > fo.x ? 'left' : 'right']: true, down: ai.jabs.filter(j => j[1]).length * 2 > ai.jabs.length }; }
  }
  // Idle next to someone who keeps jabbing? Keep the guard up instead.
  const f = m.p[side], o = m.p[1 - side];
  if (ai.jabs.length >= ai.cfg.wise && m.phase === 'fight' && ['idle', 'walk'].includes(f.state) && Math.abs(o.x - f.x) < 125 && !Object.values(inp).some(v => v) && (o.state !== 'attack' || o.mf < o.move.startup + o.move.active)) {
    if (ai.idleGuard === undefined || m.frame % 20 === 0) ai.idleGuard = m.rng() < ai.cfg.expect;
    if (ai.idleGuard) inp = { ...inp, block: true, down: ai.jabs.filter(j => j[1]).length * 2 > ai.jabs.length };
  }
  // The CPU only gets perfect guards when its level says so, never by accident of reaction timing
  if (inp.block) { if (!ai.guarding) ai.soft = m.rng() > ai.cfg.perfect; if (ai.soft) inp.soft = true; ai.guarding = true; } else ai.guarding = false;
  return inp;
}

function think(m, side, ai) {
  const f = m.p[side];
  const opp = m.p[1 - side];
  ai.hist.push(snap(opp));
  if (ai.hist.length > 40) ai.hist.shift();
  const o = ai.hist[Math.max(0, ai.hist.length - 1 - ai.cfg.react)];
  const r = m.rng;
  const c = ai.cfg;
  const toward = o.x > f.x ? 'right' : 'left';
  const away = toward === 'right' ? 'left' : 'right';
  const towardDir = toward === 'right' ? 1 : -1;
  const dist = Math.abs(o.x - f.x);

  if (m.phase !== 'fight') { ai.plan = []; return emptyInput(); }

  const push = (inp, frames) => ai.plan.push({ inp, frames });
  const press = (btn, extra = {}, gap = 3) => { push({ ...extra, [btn]: true }, 2); push({ ...extra }, gap); };
  const st = STYLE[f.def.style] || STYLE['All-rounder'];
  // Guard the height of the attack we have seen (or, on easier levels, only sometimes)
  const lowSeen = (o.state === 'attack' && o.move?.guard === 'low') || m.projectiles.some(p => p.owner !== side && !p.dead && p.guard === 'low' && Math.abs(p.x - f.x) < 260);
  const guardInp = () => (lowSeen && ai.reads ? { block: true, [away]: true, down: true } : { block: true, [away]: true });
  if (m.frame % 30 === 0 || ai.reads === undefined) ai.reads = r() < c.height;
  const holdBlock = n => push(guardInp(), n);
  const runPlan = () => { const pl = ai.plan[0]; pl.frames--; if (pl.frames <= 0) ai.plan.shift(); return { ...emptyInput(), ...pl.inp }; };

  // Track pressure (how often the opponent starts attacks, as seen after the reaction delay)
  if (o.state === 'attack' && o.mf === 1) ai.pressure.push(m.frame);
  while (ai.pressure.length && m.frame - ai.pressure[0] > 120) ai.pressure.shift();

  // Remember which specials the opponent leans on: seeing the same one twice in ten seconds teaches the CPU to wait for it
  if (o.state === 'attack' && o.move?.special && !o.move.super && !o.move.proj && o.mf < (ai.seenMf ?? 99)) (ai.habit[o.move.kind === 'grab' ? 'grab' : o.move.id] ||= { mv: o.move, t: [] }).t.push(m.frame);
  if (o.state === 'attack' && ['L1', 'CL'].includes(o.move?.id) && o.mf < (ai.seenMf ?? 99)) ai.jabs.push([m.frame, o.move.id === 'CL']);
  while (ai.jabs.length && m.frame - ai.jabs[0][0] > 600) ai.jabs.shift();
  ai.seenMf = o.state === 'attack' ? o.mf : 99;
  let habit = null; for (const k in ai.habit) { const h = ai.habit[k]; while (h.t.length && m.frame - h.t[0] > (h.mv.kind === 'grab' ? 1500 : 600)) h.t.shift(); if (h.t.length >= (h.mv.kind === 'rising' || h.mv.kind === 'grab' ? 2 : 5) && h.mv.kind !== 'counter' && (!habit || h.t.length > habit.t.length)) habit = h; }

  const lows = ai.jabs.filter(j => j[1]).length; const masher = ai.jabs.length >= ai.cfg.wise;
  const wary = habit ? Math.min(0.97, c.expect * habit.t.length / (habit.mv.kind === 'grab' ? 1.6 : 3)) : 0;

  // Track the opponent's projectile spam
  for (const p of m.projectiles) if (p.owner !== side && p.age === 1) ai.projTimes.push(m.frame);
  while (ai.projTimes.length && m.frame - ai.projTimes[0] > 180) ai.projTimes.shift();
  const zoned = ai.projTimes.length >= 2;

  // Own-state transitions (no reaction delay: a player always knows when they got hit)
  const stun = st => st === 'hitstun' || st === 'blockstun';
  const prev = ai.lastState;
  ai.lastState = f.state;
  if (stun(f.state) && prev !== f.state) { ai.contacts.push(m.frame); ai.plan = []; }
  while (ai.contacts.length && m.frame - ai.contacts[0] > 90) ai.contacts.shift();
  if (f.state === 'blockstun') {
    // releasing and re-pressing B just before a known multi-hit follow-up lands = perfect guard
    if (r() < c.perfect * 0.25) return { ...emptyInput(), [away]: true };
    return { ...emptyInput(), ...guardInp() };
  }
  if (f.state === 'hitstun' || f.state === 'juggle') {
    if (f.combo >= 3 && !f.burstUsed && f.meter >= BURST_COST && (f.comboDmg > 130 || f.hp < 250) && r() < c.burst * 0.12) return { ...emptyInput(), super: true };
    return emptyInput();
  }
  if (f.state === 'crushed' || f.state === 'stagger') return emptyInput();
  if (f.state === 'down') {
    if (ai.wakeAt !== m.round * 1e6 + f.stats.hits) { ai.wakeAt = m.round * 1e6 + f.stats.hits; ai.wakeDir = r() < c.wake ? (r() < 0.6 ? away : toward) : ''; }
    return { ...emptyInput(), ...(ai.wakeDir ? { [ai.wakeDir]: true } : {}) };
  }
  // Grabbed: try to tech the throw (needs a fresh H press inside the tech window)
  if (f.state === 'thrown') {
    if (prev !== 'thrown') ai.techTry = r() < c.tech ? 2 + Math.floor(r() * 6) : -1;
    if (ai.techTry > 0 && --ai.techTry === 0) return { ...emptyInput(), heavy: true };
    return emptyInput();
  }
  // Leaving hitstun/blockstun with the attacker still close: guard up, or break the string.
  if (stun(prev) && ['idle', 'walk', 'crouch'].includes(f.state) && dist < 170 && opp.state !== 'down' && opp.state !== 'ko') {
    ai.plan = [];
    const pressured = ai.contacts.length >= 2;
    const oRec = opp.state === 'attack' && opp.move && opp.mf >= opp.move.startup + opp.move.active;
    const left = oRec ? opp.move.startup + opp.move.active + opp.move.recovery - opp.mf : 0;
    if (prev === 'blockstun' && oRec && left > 6 && r() < (left > 14 ? Math.min(0.97, c.punish * 1.3) : c.punish)) { // blocked something unsafe: punish it
      const d = Math.abs(opp.x - f.x); if (!punishString(ai, f, c, r, toward, d)) { push({ [toward]: true }, Math.min(12, Math.ceil((d - 95) / 4.2))); comboString(ai, f, c, r, toward); }
    } else if (pressured && r() < c.reversal) {
      const s2 = f.moves.S2;
      const rr = r();
      if (masher && s2?.kind === 'rising' && f.meter >= EX_COST && f.meter < 100 && r() < c.ex) press('super', { down: true }, 16);
      else if (s2 && s2.invuln && s2.kind !== 'counter' && f.cd <= 0 && rr < 0.3) press('special', { down: true }, 14); // invulnerable reversal
      else if (rr < (masher ? 0.25 : 0.75) && habit?.mv.kind !== 'rising') press('light', {}, 6); // fastest normal beats the next mashed jab
      else holdBlock(12);
    } else if (r() < c.guard) {
      holdBlock(10 + Math.floor(r() * 12));
    }
    if (ai.plan.length) return runPlan();
  }

  // A movement-only plan is dropped the moment we see an attack coming
  const projSeen = m.projectiles.find(p => p.owner !== side && !p.dead && p.age >= c.react * 0.5 &&
    Math.abs(p.x - f.x) < 420 && (p.vx === 0 || Math.sign(f.x - p.x) === Math.sign(p.vx)));
  const threat = projSeen || (o.state === 'attack' && o.move && o.mf < o.move.startup + o.move.active && dist < moveReach(o.move) + 60);
  if (ai.plan.length && threat && f.state !== 'attack') {
    const pi = ai.plan[0].inp;
    if (!pi.light && !pi.heavy && !pi.special && !pi.super && !pi.block) ai.plan = [];
  }
  if (masher && ai.plan.length && f.state !== 'attack' && dist < 175) { const pi = ai.plan[0].inp; if (pi[toward] && !pi.light && !pi.heavy && !pi.special && !pi.super && r() < c.expect) ai.plan = []; }
  // Keep executing the current plan
  if (ai.plan.length) return runPlan();
  const busy = !['idle', 'walk', 'crouch', 'land', 'jump'].includes(f.state);
  if (busy) return emptyInput();

  // 0) A staggered or guard-crushed opponent is a free combo
  if ((o.state === 'crushed' || o.state === 'stagger') && f.y <= 0) {
    if (dist > 105) return { ...emptyInput(), [toward]: true };
    comboString(ai, f, c, r, toward);
    return runPlan();
  }
  // They missed an uppercut: walk under it and hit them as they land
  if ((opp.lag || (o.state === 'attack' && o.move?.kind === 'rising' && opp.state === 'attack' && opp.mf > opp.move.startup + opp.move.active)) && f.y <= 0 && ai.riseP === undefined) ai.riseP = r() < Math.min(0.97, c.punish * 1.15);
  if (!opp.lag && opp.state !== 'attack') ai.riseP = undefined;
  if (ai.riseP && f.y <= 0) {
    const d = Math.abs(opp.x - f.x), t2 = opp.x > f.x ? 'right' : 'left';
    if (d > 92) return { ...emptyInput(), [t2]: true };
    if (opp.lag && opp.state === 'land') { ai.riseP = undefined; comboString(ai, f, c, r, t2); return runPlan(); }
    return opp.lag ? emptyInput() : { ...emptyInput(), block: true };
  }
  // Airborne: dive, air special or a jump-in depending on where the opponent is
  if (f.y > 45 && f.state === 'jump' && !f.airUsed && r() < c.air * 0.09 * st.jump) {
    const js = f.moves.JS;
    if (js && f.cd <= 0 && dist < (js.kind === 'dive' ? 300 : 480) && dist > 40 && f.vy < 6) { press('special', {}, 6); return runPlan(); }
    if (!f.airDashed && dist > 220 && dist < 480 && r() < 0.4) return { ...emptyInput(), dash: towardDir };
    if (dist < 150) { press(r() < 0.6 ? 'heavy' : 'light', {}, 6); return runPlan(); }
  }

  // 1) Defend against attacks we have "seen"
  const oAttacking = o.state === 'attack' && o.move && o.mf < o.move.startup + o.move.active;
  const myProjRisk = projSeen;
  if (prev === 'blockstun' && dist < 160 && r() < c.punish * (ai.pressure.length >= 3 ? 1 : 0.4)) {
    const s2 = f.moves.S2;
    const reversal = s2 && (s2.invuln || s2.kind === 'counter') && f.cd <= 0;
    if (reversal && r() < 0.6) press('special', { down: true }, 14);
    else if (f.meter >= 100 && f.moves.X.invuln) press('super', {}, 10);
    else comboString(ai, f, c, r, toward);
    ai.plan[0].frames = 1;
    return { ...emptyInput(), ...ai.plan[0].inp };
  }
  const blockP = Math.min(0.95, c.block + (ai.pressure.length >= 3 ? 0.15 : 0));
  if (dist < 135 && ai.pressure.length >= 2 && f.y <= 0 && r() < c.preBlock * 0.5) {
    holdBlock(8 + Math.floor(r() * 10));
    return { ...emptyInput(), block: true, [away]: true };
  }
  // A repeated command grab can't be blocked, only jumped: hop it and land a heavy
  if (habit?.mv.kind === 'grab' && f.y <= 0 && opp.y <= 0 && !['down', 'thrown', 'hitstun', 'juggle'].includes(opp.state) && dist < (habit.mv.range || 130) + 45 && !(opp.state === 'attack' && opp.mf > opp.move.startup + opp.move.active) && r() < wary) {
    const k = r(), HP = 0.28; // mostly step out of range or jab first: a guessed hop can be baited
    if (opp.state === 'attack' && opp.move.kind === 'grab' ? k < 0.8 : k < HP) { push({ up: true }, 3); push({}, 24); if (r() < c.combo) press('heavy', {}, 8); return { ...emptyInput(), up: true }; }
    if (dist < 115 && k < HP + (1 - HP) * 0.5) { comboString(ai, f, c, r, toward); return runPlan(); }
    push({ [away]: true }, 10); return { ...emptyInput(), [away]: true };
  }
  // A move they keep repeating: stand your ground in its range with the guard up, then punish
  if (habit && habit.mv.kind !== 'grab' && f.y <= 0 && opp.y <= 0 && ['idle', 'walk', 'dash', 'crouch', 'getup'].includes(opp.state) && dist < moveReach(habit.mv) + 50 && r() < wary) {
    holdBlock(9);
    return { ...emptyInput(), block: true, [away]: true };
  }
  if (masher && !ai.plan.length && opp.state === 'attack' && ['L1', 'CL'].includes(opp.move?.id) && f.y <= 0 && dist < 185 && dist > 150 && r() < c.expect) return { ...emptyInput(), [away]: r() < 0.5 };
  // Someone mashing jabs: guard inside their range, swing the longer heavy from outside it, never walk into it
  if (masher && f.y <= 0 && opp.y <= 0 && dist < 175 && ['idle', 'walk', 'crouch', 'dash', 'attack', 'land'].includes(opp.state) && r() < c.expect) {
    const open = opp.state === 'attack' && opp.mf >= opp.move.startup + opp.move.active - 1;
    const far = f.moves.L1.box.x + f.moves.L1.box.w + 26, k = r();
    if (dist <= far && open && k < c.punish * 0.45) { comboString(ai, f, c, r, toward); return runPlan(); }
    if (dist > 85 && k > 0.93) { push({ up: true, [toward]: true }, 4); push({ [toward]: true }, 15); push({ heavy: true, [toward]: true }, 2); push({ [toward]: true }, 12); comboString(ai, f, c, r, toward); return runPlan(); }
    const g = { block: true, [away]: true, down: lows * 2 > ai.jabs.length && r() < c.height }; push(g, 6); return { ...emptyInput(), ...g };
  }
  // Specials announce themselves (aura flash + name callout on frame 1), so they are read faster than normals.
  const oq = ai.hist[Math.max(0, ai.hist.length - 1 - Math.round(c.react * 0.6))];
  if (oq.state === 'attack' && oq.move && oq.move.special && !oq.move.super && oq.mf < oq.move.startup &&
      opp.state === 'attack' && dist < moveReach(oq.move) + 60 && r() < blockP) {
    holdBlock(Math.max(8, oq.move.startup + oq.move.active - oq.mf - Math.round(c.react * 0.6) + 10));
    return { ...emptyInput(), block: true, [away]: true };
  }
  // The AI sees the opponent `react` frames late, but knows frame data, so it estimates where the move is now.
  if (o.state === 'attack' && o.move && opp.state === 'attack') {
    const mv = o.move, now = o.mf + c.react, act = mv.startup + mv.active;
    const total = act + mv.recovery;
    if (now < act + 3 && (dist < moveReach(mv) || mv.super)) {
      if (r() < blockP) { holdBlock(Math.max(6, act - now + 6)); return { ...emptyInput(), block: true, [away]: true }; }
    } else if (now >= act && total - now >= 6 && dist < 260 && !mv.air && r() < c.punish) {
      if (punishString(ai, f, c, r, toward, dist)) return runPlan(); // whiff/recovery punish
    }
  }
  if (myProjRisk) {
    const rr = r();
    const guardP = Math.max(c.block, c.preBlock + 0.15);
    if (rr < guardP) { holdBlock(16); return { ...emptyInput(), block: true }; }
    if (rr < guardP + 0.25) { push({ up: true, [toward]: true }, 4); return { ...emptyInput(), up: true, [toward]: true }; }
  }
  // Don't dash into a stream of attacks or a live projectile
  const noDash = ai.pressure.length >= 2 || m.projectiles.some(p => p.owner !== side && !p.dead);

  // 2) Anti-air
  if (o.y > 30 && o.vy !== undefined && dist < 260 && Math.sign(o.x - f.x) !== 0) {
    if (r() < c.antiAir) {
      const rising = f.moves.S2?.kind === 'rising';
      if (rising && f.cd <= 0) press('special', { down: true }, 12);
      else press('heavy', { down: true }, 14);
      return { ...emptyInput() };
    }
    if (r() < c.block) { holdBlock(14); return { ...emptyInput(), block: true }; }
  }

  // Thinking pauses make easier levels slower and more readable
  if (ai.think > 0) { ai.think--; return { ...emptyInput() }; }
  if (r() < c.idle * 0.15) { ai.think = 6 + Math.floor(r() * 20); return emptyInput(); }

  // 3) Super
  const xReach = f.moves.X.box ? (f.moves.X.box.x + f.moves.X.box.w + (f.moves.X.lunge || 0) * f.moves.X.active) : 2000;
  if (f.meter >= 100 && dist < Math.min(xReach, 1400) && opp.state !== 'down' && opp.state !== 'getup' && r() < c.superUse * 0.12) {
    press('super', {}, 10);
    return emptyInput();
  }

  // 4) Punish recovery
  const oRecovering = o.state === 'attack' && o.move && o.mf >= o.move.startup + o.move.active;
  if (oRecovering && o.move.kind !== 'rising' && dist < 170 && r() < c.punish) {
    comboString(ai, f, c, r, toward);
    return emptyInput();
  }

  // 5) Neutral game
  if (habit?.mv.kind === 'rising' && dist < moveReach(habit.mv) + 60 && r() < wary) { if (r() < 0.8) holdBlock(12); else push({ [away]: true }, 10); return emptyInput(); }
  const hasProj = f.moves.S.kind === 'projectile';
  // Zoners step back to their own range; grapplers never do
  if (st.keep > 0 && dist < 260 && dist > 115 && r() < st.keep * 0.4 && f.x > 200 && f.x < STAGE_W - 200) { push({ [away]: true }, 10 + Math.floor(r() * 12)); return emptyInput(); }
  if (f.moves.S3 && f.cd <= 0 && dist > 115 && dist < 420 && r() < c.special * 0.4) {
    const s3 = f.moves.S3, rs = s3.proj ? (s3.proj.speed ? 420 : 330) : s3.kind === 'teleport' ? 420 : moveReach(s3) - 30;
    if (dist < rs) { press('special', { [toward]: true }, 18); return emptyInput(); }
  }
  if (f.meter >= EX_COST && f.meter < 90 && hasProj && dist > 240 && r() < c.ex * 0.05) { press('super', {}, 18); return emptyInput(); }
  if (dist < 115) {
    const rr = r();
    const grab = f.moves.S.kind === 'grab' && f.cd <= 0 && !f.grabCd;
    if (rr < c.throwP * 0.5 * st.grab && opp.state !== 'jump') { if (grab && r() < 0.65) press(f.meter >= EX_COST && !f.grabCd && r() < c.ex * 0.4 ? 'super' : 'special', {}, 18); else press('heavy', { [toward]: true }, 14); }
    else if (r() < c.mix * 0.3) lowOrHigh(ai, f, c, r, toward);
    else if (rr < 0.15 + (1 - c.aggr) * 0.25) { push({ [away]: true }, 10 + Math.floor(r() * 12)); }
    else if (rr < 0.25 + (1 - c.aggr) * 0.3) { holdBlock(10 + Math.floor(r() * 10)); }
    else comboString(ai, f, c, r, toward);
  } else if (zoned && dist > 170 && dist < 520 && r() < c.preBlock + 0.25) {
    // Being zoned: block while a projectile is out, otherwise walk in between shots
    if (m.projectiles.some(p => p.owner !== side && !p.dead)) holdBlock(12 + Math.floor(r() * 8));
    else if (r() < 0.5) push({ [toward]: true }, 10 + Math.floor(r() * 8)); // walk in; the plan drops when a projectile is seen
    else { push({ up: true, [toward]: true }, 3); push({ [toward]: true }, 12); push({ heavy: true, [toward]: true }, 2); push({}, 8); }
  } else if (dist < 240 && ai.pressure.length >= 2 && r() < c.preBlock + 0.2) {
    // The opponent keeps swinging: don't run into it. Guard, or poke the space it walks into.
    const rr = r();
    const hReach = f.moves.H.box.x + f.moves.H.box.w + (f.moves.H.lunge || 0) * f.moves.H.active;
    if (rr < c.preBlock) holdBlock(10 + Math.floor(r() * 12));
    else if (dist < hReach + 25 && rr < c.preBlock + 0.25) press('heavy', {}, 12);
    else if (hasProj && f.cd <= 0) press('special', {}, 16);
    else push({ [away]: true }, 8 + Math.floor(r() * 8));
  } else if (dist < 360) {
    const rr = r();
    if (hasProj && rr < c.special) press('special', {}, 16);
    else if (rr < c.special * 0.5 + 0.08 && f.moves.S.kind !== 'projectile' && f.cd <= 0 && dist < 260) press('special', {}, 16);
    else if (rr < 0.12 + (1 - c.block) * 0.2 && !noDash) { push({ up: true, [toward]: true }, 3); push({ [toward]: true }, 14); push({ heavy: true, [toward]: true }, 2); push({}, 10); }
    else if (rr < 0.5 && !noDash) { push({ dash: towardDir }, 1); push({}, 10); }
    else if (rr < 0.5 + c.aggr * 0.45) push({ [toward]: true }, 10 + Math.floor(r() * 16));
    else if (rr < 0.92) { push({ [away]: true }, 8 + Math.floor(r() * 10)); }
    else push({ down: true }, 12);
  } else {
    const rr = r();
    if (hasProj && rr < c.special * 1.6) press('special', {}, 18);
    else if (rr < 0.3 && !noDash) { push({ dash: towardDir }, 1); push({ [toward]: true }, 10); }
    else push({ [toward]: true }, 16 + Math.floor(r() * 20));
  }
  // Avoid hugging the corner forever
  if (f.x < 120 || f.x > STAGE_W - 120) {
    if (r() < 0.04) { ai.plan = []; push({ up: true, [toward]: true }, 4); push({ [toward]: true }, 20); }
  }
  return emptyInput();
}

function comboString(ai, f, c, r, toward) {
  const push = (inp, frames) => ai.plan.push({ inp, frames });
  const press = (btn, extra = {}, gap = 3) => { push({ ...extra, [btn]: true }, 2); push({ ...extra }, gap); };
  const len = r() < c.combo ? 3 : 1 + Math.floor(r() * 2);
  for (let i = 0; i < len; i++) press('light', i === 0 && r() < c.mix * 0.4 ? { down: true } : {}, 4);
  const rr = r();
  if (f.meter >= EX_COST && f.meter < 100 && r() < c.ex * 0.3) press('super', {}, 16);
  else if (rr < c.combo * 0.55 && f.cd <= 0) press('special', r() < 0.3 ? { down: true } : {}, 16);
  else if (rr < c.combo * 0.8) press('heavy', r() < 0.35 ? { down: true } : {}, 14);
  else push({}, 6);
  if (f.meter >= 100 && r() < c.superUse * 0.6) press('super', {}, 10);
}

// Punish with whatever reaches: jab chain up close, else a lunging special or the heavy.
function punishString(ai, f, c, r, toward, dist) {
  const reach = mv => mv.box ? mv.box.x + mv.box.w + 34 + (mv.lunge || 0) * mv.active * 0.8 : 0;
  const push = (inp, frames) => ai.plan.push({ inp, frames });
  if (dist <= reach(f.moves.L1) + 10) { comboString(ai, f, c, r, toward); return true; }
  const S = f.moves.S;
  if (f.cd <= 0 && (S.kind === 'rush' || S.kind === 'teleport') && dist <= reach(S) + 10) { push({ special: true }, 2); push({}, 16); return true; }
  if (dist <= reach(f.moves.H) + 10) { push({ heavy: true }, 2); push({}, 14); return true; }
  return false;
}

// Open up a guarding opponent: a low string, an overhead special, or a hop-in
function lowOrHigh(ai, f, c, r, toward) {
  const push = (inp, frames) => ai.plan.push({ inp, frames });
  const press = (btn, extra = {}, gap = 3) => { push({ ...extra, [btn]: true }, 2); push({ ...extra }, gap); };
  const k = r();
  if (k < 0.45) { press('light', { down: true }, 4); press('light', {}, 4); press('light', {}, 4); if (r() < c.combo && f.cd <= 0) press('special', {}, 14); }
  else if (k < 0.75 && f.moves.S3?.guard && f.cd <= 0) press('special', { [toward]: true }, 18);
  else { push({ up: true, [toward]: true }, 3); push({ [toward]: true }, 14); push({ heavy: true }, 2); push({}, 12); }
}
