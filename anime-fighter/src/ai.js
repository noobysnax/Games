// CPU opponent. Uses the same Input interface as a human and only sees the opponent's state
// as it was `react` frames ago, so it cannot react on frame 1.
import { emptyInput, STAGE_W } from './sim.js';

export const LEVELS = {
  easy:   { react: 26, block: 0.22, aggr: 0.35, combo: 0.25, special: 0.12, superUse: 0.35, antiAir: 0.18, throwP: 0.08, punish: 0.25, idle: 0.35 },
  normal: { react: 16, block: 0.5,  aggr: 0.55, combo: 0.6,  special: 0.25, superUse: 0.7,  antiAir: 0.45, throwP: 0.25, punish: 0.6,  idle: 0.12 },
  hard:   { react: 10, block: 0.78, aggr: 0.7,  combo: 0.9,  special: 0.35, superUse: 0.95, antiAir: 0.75, throwP: 0.45, punish: 0.9,  idle: 0.03 },
  boss:   { react: 8,  block: 0.85, aggr: 0.8,  combo: 1.0,  special: 0.4,  superUse: 1.0,  antiAir: 0.85, throwP: 0.5,  punish: 0.95, idle: 0.0 },
};

export function createAI(level = 'normal') {
  return { level, cfg: LEVELS[level] || LEVELS.normal, plan: [], hist: [], think: 0, pressure: [], lastState: 'idle' };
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

  // A movement-only plan is dropped the moment we see an attack coming
  const threat = (o.state === 'attack' && o.move && o.mf < o.move.startup + o.move.active && dist < moveReach(o.move) + 60);
  if (ai.plan.length && threat && f.state !== 'attack') {
    const st = ai.plan[0].inp;
    if (!st.light && !st.heavy && !st.special && !st.super && !st.block) ai.plan = [];
  }
  // Keep executing the current plan
  if (ai.plan.length) {
    const st = ai.plan[0];
    st.frames--;
    if (st.frames <= 0) ai.plan.shift();
    return { ...emptyInput(), ...st.inp };
  }
  const busy = !['idle', 'walk', 'crouch', 'land', 'jump', 'blockstun'].includes(f.state);
  if (busy) return emptyInput();

  const push = (inp, frames) => ai.plan.push({ inp, frames });
  const press = (btn, extra = {}, gap = 3) => { push({ ...extra, [btn]: true }, 2); push({ ...extra }, gap); };
  const holdBlock = n => push({ block: true, [away]: true }, n);

  // 1) Defend against attacks we have "seen"
  const oAttacking = o.state === 'attack' && o.move && o.mf < o.move.startup + o.move.active;
  const myProjRisk = m.projectiles.find(p => p.owner !== side && !p.dead &&
    Math.abs(p.x - f.x) < 380 && Math.sign(f.x - p.x) === Math.sign(p.vx || towardDir * -1));
  // Track pressure (how often the opponent starts attacks) for reversal decisions
  const wasBlocking = ai.lastState === 'blockstun';
  ai.lastState = f.state;
  if (o.state === 'attack' && o.mf === 1) ai.pressure.push(m.frame);
  while (ai.pressure.length && m.frame - ai.pressure[0] > 120) ai.pressure.shift();
  if (f.state === 'blockstun') { ai.plan = []; return { ...emptyInput(), block: true, [away]: true }; }
  if (wasBlocking && dist < 160 && r() < c.punish * (ai.pressure.length >= 3 ? 1 : 0.4)) {
    const s2 = f.moves.S2;
    const reversal = s2 && (s2.invuln || s2.kind === 'counter') && f.cd <= 0;
    if (reversal && r() < 0.6) press('special', { down: true }, 14);
    else if (f.meter >= 100 && f.moves.X.invuln) press('super', {}, 10);
    else comboString(ai, f, c, r, toward);
    ai.plan[0].frames = 1;
    return { ...emptyInput(), ...ai.plan[0].inp };
  }
  const blockP = Math.min(0.95, c.block + (ai.pressure.length >= 3 ? 0.15 : 0));
  if (oAttacking && (dist < moveReach(o.move) || o.move.super)) {
    if (r() < blockP) { holdBlock(Math.max(8, o.move.startup + o.move.active - o.mf + 8)); return { ...emptyInput(), block: true }; }
    if (r() < c.antiAir * 0.25 && !o.move.super) { push({}, 1); return { ...emptyInput(), dash: -towardDir }; }
  }
  if (myProjRisk) {
    const rr = r();
    if (rr < c.block) { holdBlock(16); return { ...emptyInput(), block: true }; }
    if (rr < c.block + 0.2) { push({ up: true, [toward]: true }, 4); return { ...emptyInput(), up: true, [toward]: true }; }
  }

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
  if (oRecovering && dist < 170 && r() < c.punish) {
    comboString(ai, f, c, r, toward);
    return emptyInput();
  }

  // 5) Neutral game
  const hasProj = f.moves.S.kind === 'projectile';
  if (dist < 115) {
    const rr = r();
    if (rr < c.throwP * 0.5 && opp.state !== 'jump') { press('heavy', { [toward]: true }, 14); }
    else if (rr < 0.15 + (1 - c.aggr) * 0.25) { push({ [away]: true }, 10 + Math.floor(r() * 12)); }
    else if (rr < 0.25 + (1 - c.aggr) * 0.3) { holdBlock(10 + Math.floor(r() * 10)); }
    else comboString(ai, f, c, r, toward);
  } else if (dist < 360) {
    const rr = r();
    if (hasProj && rr < c.special) press('special', {}, 16);
    else if (rr < c.special * 0.5 + 0.08 && f.moves.S.kind !== 'projectile' && f.cd <= 0 && dist < 260) press('special', {}, 16);
    else if (rr < 0.12 + (1 - c.block) * 0.2) { push({ up: true, [toward]: true }, 3); push({ [toward]: true }, 14); push({ heavy: true, [toward]: true }, 2); push({}, 10); }
    else if (rr < 0.5) { push({ dash: towardDir }, 1); push({}, 10); }
    else if (rr < 0.5 + c.aggr * 0.45) push({ [toward]: true }, 10 + Math.floor(r() * 16));
    else if (rr < 0.92) { push({ [away]: true }, 8 + Math.floor(r() * 10)); }
    else push({ down: true }, 12);
  } else {
    const rr = r();
    if (hasProj && rr < c.special * 1.6) press('special', {}, 18);
    else if (rr < 0.3) { push({ dash: towardDir }, 1); push({ [toward]: true }, 10); }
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
  for (let i = 0; i < len; i++) press('light', {}, 4);
  const rr = r();
  if (rr < c.combo * 0.55 && f.cd <= 0) press('special', r() < 0.3 ? { down: true } : {}, 16);
  else if (rr < c.combo * 0.8) press('heavy', r() < 0.35 ? { down: true } : {}, 14);
  else push({}, 6);
  if (f.meter >= 100 && r() < c.superUse * 0.6) press('super', {}, 10);
}
