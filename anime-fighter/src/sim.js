// Deterministic, DOM-free fight simulation. Fixed 60 Hz steps. World units: x right, y up, floor at y = 0.
import { buildMoves, getFighter, EX_COST } from './roster.js';

export { EX_COST };

export const FPS = 60;
export const STAGE_W = 1600;
export const GRAVITY = 0.85;
export const ROUND_TIME = 99;
export const MAX_SEPARATION = 900;
export const BUFFER = 10;         // input buffer window, frames
const BUF = { super: 18, special: 14 };        // the star button is forgiving: pressed in the air it comes out on landing
export const PERFECT = 6;         // frames before contact in which a fresh B press is a perfect guard
export const BURST_COST = 50;
const GUARD_MAX = 100;
export const THROW = { range: 120, startup: 5, dmg: 95, recovery: 26, whiff: 22, tech: 10 }; // tech: frames to break a grab with H
const BUTTONS = ['light', 'heavy', 'special', 'super', 'block'];

export function emptyInput() {
  return { left: false, right: false, up: false, down: false, light: false, heavy: false,
    special: false, super: false, block: false, dash: 0 };
}

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeFighter(id, side, boss = false) {
  const def = getFighter(id);
  // Arcade boss variant: +25% health and +10% damage, drawn with a boss aura
  const hp = Math.round(def.stats.hp * (boss ? 1.25 : 1));
  return {
    id: def.id, def, side, boss, moves: buildMoves(def, { dmgMul: boss ? 1.1 : 1 }),
    maxHp: hp, hp, trailHp: hp,
    meter: 0, guard: GUARD_MAX, guardT: 0, guardPress: -99, guardPrev: -99, burstUsed: false, lag: false, grabCd: 0, armor: 0, wallPending: false, wallUsed: false,
    x: side === 0 ? STAGE_W / 2 - 170 : STAGE_W / 2 + 170, y: 0, vx: 0, vy: 0,
    facing: side === 0 ? 1 : -1, state: 'idle', timer: 0, move: null, mf: 0,
    hitsDone: 0, lastHit: -99, moveHit: false, moveBlocked: false, airUsed: false,
    invuln: 0, blocking: false, crouch: false, combo: 0, comboDmg: 0, juggles: 0, airDashed: false,
    flash: 0, prev: emptyInput(), buf: {}, aim: {}, run: false, stride: 0, dashT: 0, cd: 0, anim: 0, lastDamage: 0,
    stats: { hits: 0, blocks: 0, maxCombo: 0, supers: 0, specials: 0, throws: 0, dmg: 0, perfects: 0, ex: 0, bursts: 0, punishes: 0 },
  };
}

export function createMatch({ p1 = 'juno', p2 = 'orrel', seed = 1, roundsToWin = 2, stage = 0, training = false, boss = false, hp = null, meter = null, time = ROUND_TIME, pals = [0, 0] } = {}) {
  const m = {
    frame: 0, rng: rng(seed), stage, training, boss,
    p: [makeFighter(p1, 0), makeFighter(p2, 1, boss)],
    projectiles: [], events: [], pid: 0,
    phase: 'intro', phaseTimer: 100, round: 1, wins: [0, 0], roundsToWin,
    clock: time * FPS, time, hitstop: 0, superFreeze: 0, superBy: -1, slowmo: 0,
    winner: -1, roundWinner: -1, roundResult: '', shake: 0,
  };
  // carried-over health and meter (survival)
  if (hp) m.p.forEach((f, i) => { if (hp[i] != null) f.hp = f.trailHp = Math.min(f.maxHp, hp[i]); });
  if (meter) m.p.forEach((f, i) => { if (meter[i] != null) f.meter = meter[i]; });
  m.p.forEach((f, i) => { f.pal = pals[i] || 0; });
  emit(m, { type: 'round', round: 1 });
  return m;
}

function emit(m, e) { e.frame = m.frame; m.events.push(e); if (m.events.length > 200) m.events.shift(); }

function resetRound(m) {
  m.p.forEach((f, i) => {
    Object.assign(f, {
      hp: f.maxHp, trailHp: f.maxHp, x: i === 0 ? STAGE_W / 2 - 170 : STAGE_W / 2 + 170, y: 0, vx: 0, vy: 0,
      facing: i === 0 ? 1 : -1, state: 'idle', timer: 0, move: null, mf: 0, invuln: 0, combo: 0, comboDmg: 0,
      juggles: 0, flash: 0, buf: {}, run: false, stride: 0, dashT: 0, cd: 0, blocking: false, crouch: false,
      guard: GUARD_MAX, guardT: 0, burstUsed: false, lag: false, grabCd: 0, armor: 0, wallPending: false, wallUsed: false, airDashed: false, airUsed: false,
    });
  });
  m.projectiles.length = 0;
  m.clock = m.time * FPS;
  m.phase = 'intro'; m.phaseTimer = 78;
  emit(m, { type: 'round', round: m.round });
}

const grounded = f => f.y <= 0;
const neutralStates = new Set(['idle', 'walk', 'crouch', 'jump', 'land']);

function startMove(m, f, id) {
  const mv = f.moves[id];
  if (!mv) return false;
  if (mv.super) {
    if (f.meter < 100) return false;
    f.meter = 0; f.stats.supers++;
    m.superFreeze = 46; m.superBy = f.side;
    emit(m, { type: 'super', side: f.side, name: mv.name, id: f.id });
  } else if (mv.ex) {
    if (f.meter < EX_COST) return false;
    if (mv.kind === 'grab') { if (f.grabCd > 0) return false; f.grabCd = 84; } // shares the clamp's recharge, and costs nothing while it is not ready
    f.meter -= EX_COST; f.stats.ex++;
    emit(m, { type: 'ex', side: f.side, name: mv.name, id: f.id, fx: mv.fx });
  } else if (mv.special) {
    if (f.cd > 0) return false;
    if (mv.kind === 'grab') { if (f.grabCd > 0) { if (f.prev.special && f.buf.special === undefined) emit(m, { type: 'notReady', side: f.side }); return false; } f.grabCd = 84; }
    if (mv.kind === 'projectile' && m.projectiles.some(p => p.owner === f.side && !p.dead && p.kind === mv.proj.kind)) return false;
    f.cd = mv.kind === 'projectile' ? 48 : 32; f.stats.specials++; // projectiles recharge slower (anti-spam)
    emit(m, { type: 'special', side: f.side, name: mv.name, id: f.id, fx: mv.fx || mv.proj?.kind });
  }
  f.state = 'attack'; f.move = mv; f.mf = 0; f.hitsDone = 0; f.lastHit = -99; f.moveHit = false; f.moveBlocked = false;
  f.invuln = mv.invuln || 0; f.armor = mv.armor || 0;
  if (mv.air && mv.special) f.vy = Math.max(f.vy, 3);
  f.crouch = !!mv.low;
  if (mv.air) f.airUsed = true;
  if (!mv.air && !mv.lunge && grounded(f)) { const fw = f.vx * f.facing; f.vx = fw > 3 ? f.facing * Math.min(6, fw * 0.75) : f.vx * 0.3; } // walking or running in carries into the hit
  if (mv.heal) f.hp = Math.min(f.maxHp, f.hp + mv.heal);
  if (!mv.special) emit(m, { type: 'swing', side: f.side, power: mv.dmg });
  return true;
}

function pressed(f, k, frame) { return f.buf[k] !== undefined && frame - f.buf[k] <= (BUF[k] || BUFFER); }
function consume(f, k) { delete f.buf[k]; }
// A move uses the direction held when its button was pressed (or just after), not whatever is held once it comes out
function aimed(f, k, inp) { const d = f.aim[k]; return d ? { down: d.down, fwd: f.facing > 0 ? d.right : d.left } : { down: inp.down, fwd: f.facing > 0 ? inp.right : inp.left }; }

// Pick an attack from the buffered presses. Returns true if a move started.
function tryAttack(m, f, opp, inp, allowed) {
  const fr = m.frame;
  const ok = id => !allowed || allowed.includes(id);
  const air = !grounded(f);
  if (!air && pressed(f, 'super', fr)) {
    // Star button: full meter = super; with Down, or with a part-full meter = EX special
    const { down } = aimed(f, 'super', inp);
    if (f.meter >= 100 && !down && ok('X')) { consume(f, 'super'); return startMove(m, f, 'X'); }
    if (f.meter >= EX_COST && ok('S') && (f.meter < 100 || down)) { consume(f, 'super'); return startMove(m, f, down ? 'ES2' : 'ES'); }
  }
  if (pressed(f, 'special', fr) && ok('S')) {
    if (air) { if (f.moves.JS && f.cd <= 0 && (!f.airUsed || allowed) && f.y > 25) { consume(f, 'special'); return startMove(m, f, 'JS'); } }
    else if (f.cd <= 0) { const a = aimed(f, 'special', inp); consume(f, 'special'); return startMove(m, f, a.down ? 'S2' : a.fwd ? 'S3' : 'S'); }
  }
  if (air) {
    if (f.airUsed && !allowed) return false;
    if (pressed(f, 'heavy', fr) && ok('JH')) { consume(f, 'heavy'); return startMove(m, f, 'JH'); }
    if (pressed(f, 'light', fr) && ok('JL')) { consume(f, 'light'); return startMove(m, f, 'JL'); }
    return false;
  }
  if (pressed(f, 'heavy', fr)) {
    const a = aimed(f, 'heavy', inp);
    if (!allowed && a.fwd && Math.abs(opp.x - f.x) < THROW.range && grounded(opp)) { consume(f, 'heavy'); return startThrow(m, f); }
    const id = a.down ? 'LH' : 'H';
    if (ok(id)) { consume(f, 'heavy'); return startMove(m, f, id); }
  }
  if (pressed(f, 'light', fr)) {
    let id = aimed(f, 'light', inp).down ? 'CL' : 'L1';
    if (allowed) id = allowed.find(a => a[0] === 'L') || null;
    if (id && ok(id)) { consume(f, 'light'); return startMove(m, f, id); }
  }
  return false;
}

function startThrow(m, f) {
  f.state = 'throw'; f.mf = 0; f.move = null; f.vx = 0;
  emit(m, { type: 'swing', side: f.side, power: 40 });
  return true;
}

function faceOpponent(f, opp) {
  if (Math.abs(opp.x - f.x) > 4) f.facing = opp.x > f.x ? 1 : -1;
}

function moveBox(f, box) {
  const x0 = f.facing > 0 ? f.x + box.x : f.x - box.x - box.w;
  return { x0, x1: x0 + box.w, y0: f.y + box.y, y1: f.y + box.y + box.h };
}

export function hurtBox(f) {
  if (f.state === 'down' || f.state === 'ko' || f.state === 'getup') return { x0: f.x - 60, x1: f.x + 60, y0: f.y, y1: f.y + 40 };
  const h = f.crouch ? 108 : 170;
  return { x0: f.x - 34, x1: f.x + 34, y0: f.y, y1: f.y + h };
}

const overlap = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

// 0 = not blocking, 1 = correct guard, 2 = wrong height (only the B button covers that, at a heavy guard-gauge cost)
function canBlock(f, inp, attackerX, guard, tapped = false) { // tapped: B was pressed and let go inside the perfect-guard window
  if (!grounded(f) || f.lag) return 0;
  if (!(neutralStates.has(f.state) || f.state === 'blockstun')) return 0;
  const away = attackerX > f.x ? inp.left : inp.right;
  if (!inp.block && !away && !tapped) return 0;
  const right = guard === 'low' ? inp.down : guard === 'high' ? !inp.down : true;
  return right ? 1 : inp.block || tapped ? 2 : 0;
}

// Apply a hit from source (move or projectile data) owned by attacker onto defender.
function applyHit(m, atk, def, h, inpDef, hx, hy, isProj, hitIdx = 0) {
  if (def.invuln > 0 || def.state === 'ko' || def.state === 'down' || def.state === 'getup') return false;
  if (def.juggles >= 7 && !grounded(def)) return false;
  // Counter stance: absorb and retaliate
  if (def.state === 'attack' && def.move?.kind === 'counter' && def.mf >= def.move.startup &&
      def.mf < def.move.startup + def.move.active) {
    emit(m, { type: 'counter', side: def.side, x: hx, y: hy });
    def.x = atk.x - atk.facing * 70;
    def.x = Math.max(40, Math.min(STAGE_W - 40, def.x));
    def.facing = atk.x > def.x ? 1 : -1;
    def.mf = def.move.startup + def.move.active; // jump to strike phase
    def.state = 'counterStrike'; def.timer = 0; def.hitsDone = 0;
    atk.state = 'hitstun'; atk.timer = 30; atk.move = null; atk.vx = 0;
    m.hitstop = 10;
    return 'counter';
  }
  // Armour: soak the hit for half damage and keep going
  if (def.state === 'attack' && def.armor > 0 && !h.super && def.mf < def.move.startup + def.move.active) {
    def.armor--; def.flash = 6; def.hp = Math.max(1, def.hp - Math.round(h.dmg * 0.5)); def.lastDamage = m.frame;
    m.hitstop = Math.max(m.hitstop, 6);
    emit(m, { type: 'armor', side: def.side, x: hx, y: hy });
    return 'armor';
  }
  const blocked = canBlock(def, inpDef, atk.x, h.guard, m.frame - def.guardPress <= PERFECT);
  const dir = (def.x >= atk.x ? 1 : -1);
  if (blocked && m.frame - def.guardPress <= PERFECT && !h.super) {
    // Perfect guard: no chip, no guard loss, meter, and the attacker is left open
    def.stats.perfects++; def.meter = Math.min(100, def.meter + 10); def.guard = Math.min(GUARD_MAX, def.guard + 15);
    def.state = 'idle'; def.vx = 0; def.guardPress = -99;
    m.hitstop = Math.max(m.hitstop, 10);
    if (!isProj && atk.state === 'attack') { atk.state = 'stagger'; atk.timer = 26; atk.move = null; atk.vx = -dir * 4; }
    emit(m, { type: 'perfect', side: def.side, x: hx, y: hy });
    return 'block';
  }
  if (blocked) {
    const g = (h.guardDmg ?? 4 + Math.min(120, h.dmg) * 0.08) * (blocked === 2 ? 2.4 : 1);
    def.guard -= g; def.guardT = 60;
    if (def.guard <= 0) {
      def.guard = 60; def.state = 'crushed'; def.timer = 58; def.move = null; def.vx = dir * 5; def.crouch = false;
      m.hitstop = 14; m.shake = Math.max(m.shake, 8);
      emit(m, { type: 'guardCrush', side: def.side, x: hx, y: hy });
      return 'block';
    }
    const chip = Math.round(h.dmg * (h.chip ?? 0.12));
    def.hp = Math.max(m.training ? 1 : 0, def.hp - chip);
    def.state = 'blockstun'; def.timer = h.blockstun || 10; def.vx = dir * Math.max(3, (h.kb || 4) * 0.6);
    def.move = null;
    atk.meter = Math.min(100, atk.meter + 3); def.meter = Math.min(100, def.meter + 4);
    def.stats.blocks++;
    m.hitstop = Math.max(m.hitstop, 4);
    def.crouch = !!inpDef.down;
    emit(m, { type: 'block', side: def.side, x: hx, y: hy, power: h.dmg, wrong: blocked === 2 });
    if (!isProj && grounded(atk) && h.kind !== 'rush') atk.vx = -dir * 2.5;
    return 'block';
  }
  // Punish: first hit on an opponent stuck in recovery (or a whiffed throw) deals bonus damage
  const punish = def.combo === 0 && (def.state === 'crushed' || def.state === 'stagger' || def.lag || (def.state === 'attack' && def.move &&
    def.mf >= def.move.startup + def.move.active) || (def.state === 'throw' && def.mf > THROW.startup && def.mf < 100));
  def.combo++;
  const scale = Math.max(0.35, 1 - 0.09 * (def.combo - 1));
  const dmg = Math.max(1, Math.round(h.dmg * scale * (punish ? 1.15 : 1)));
  if (punish) { atk.stats.punishes = (atk.stats.punishes || 0) + 1; emit(m, { type: 'punish', side: atk.side, x: hx, y: hy }); }
  def.hp = Math.max(m.training ? 1 : 0, def.hp - dmg);
  def.comboDmg += dmg; def.lastDamage = m.frame;
  def.flash = 6; def.move = null; def.crouch = false; def.lag = false;
  atk.stats.hits++; atk.stats.dmg += dmg;
  atk.stats.maxCombo = Math.max(atk.stats.maxCombo, def.combo);
  const surge = f => (f.hp / f.maxHp < 0.25 ? 1.4 : 1); // last-stand: meter builds faster when nearly beaten
  if (!h.super && !h.ex) atk.meter = Math.min(100, atk.meter + Math.max(2.2, dmg * 0.09) * surge(atk));
  def.meter = Math.min(100, def.meter + dmg * 0.07 * surge(def));
  const power = h.super ? 3 : dmg >= 70 ? 2 : dmg >= 40 ? 1 : 0;
  m.hitstop = Math.max(m.hitstop, [4, 6, 9, 11][power]);
  m.shake = Math.max(m.shake, [0, 3, 7, 12][power]);
  const finalHit = h.hits && hitIdx + 1 >= h.hits;
  const launch = (finalHit && h.finalLaunch) || h.launch;
  const nearWall = dir > 0 ? def.x > STAGE_W - 230 : def.x < 230;
  const splat = h.wall && nearWall && !def.wallUsed;
  if (h.wall) def.wallPending = true;
  if (launch || !grounded(def) || h.knockdown || splat) {
    def.state = 'juggle'; def.juggles++;
    def.vy = launch || (h.knockdown ? 9 : Math.max(6, 9 - def.juggles));
    def.y = Math.max(def.y, 1);
    def.vx = dir * Math.max(2, (h.kb || 4) * (h.wall ? 0.75 : 0.45));
  } else {
    def.state = 'hitstun'; const long = Math.max(0, def.combo - 7);
    def.timer = Math.round((h.hitstun || 16) * (h.super ? 1 : Math.max(0.3, 1 - 0.12 * long))); // long strings wear off, so nothing loops for ever
    if (long && nearWall && !isProj && grounded(atk)) atk.vx = -dir * 6;
    def.vx = dir * (h.kb || 4) * 0.7;
  }
  if (h.pull) def.vx = -dir * h.pull;
  emit(m, { type: 'hit', side: def.side, x: hx, y: hy, power, dmg, combo: def.combo, fx: h.fx || h.kind, mid: h.mid || h.id });
  if (def.combo >= 2) emit(m, { type: 'combo', side: atk.side, count: def.combo });
  if (def.hp <= 0) koFighter(m, def, dir);
  return 'hit';
}

function koFighter(m, f, dir) {
  f.state = 'ko'; f.vy = 13; f.vx = dir * 7; f.y = Math.max(f.y, 1); f.move = null;
  m.slowmo = 15; m.hitstop = Math.max(m.hitstop, 18); m.shake = 16;
  emit(m, { type: 'ko', side: f.side, x: f.x, y: f.y + 100 });
}

function updateInputs(m, f, inp) {
  for (const k of BUTTONS) {
    if (inp[k] && !f.prev[k]) { f.buf[k] = m.frame; f.aim[k] = { t: 5 }; }
    const a = f.aim[k]; if (a && a.t > 0) { a.t--; a.down ||= inp.down; a.left ||= inp.left; a.right ||= inp.right; }
  }
  if (inp.block && !f.prev.block && !inp.soft) { if (m.frame - f.guardPrev > 24) f.guardPress = m.frame; f.guardPrev = m.frame; } // mashing B never gives a perfect guard
  if (inp.dash) f.buf.dash = { dir: inp.dash, frame: m.frame };
  f.prev = { ...inp };
}

function updateFighter(m, f, opp, inp) {
  if (f.invuln > 0) f.invuln--;
  if (f.flash > 0) f.flash--;
  if (f.cd > 0) f.cd--;
  if (f.grabCd > 0) f.grabCd--;
  if (f.lag && f.state !== 'jump' && f.state !== 'land') f.lag = false; // thrown, hit or otherwise interrupted: the missed-uppercut penalty is over
  f.anim++; if (f.state !== 'walk' && f.state !== 'attack') f.run = false;
  const fr = m.frame;
  if (f.guardT > 0) f.guardT--; else if (f.guard < GUARD_MAX) f.guard = Math.min(GUARD_MAX, f.guard + 0.35);
  // Burst: star button while being comboed. Once per round, costs half the meter, blows the attacker away.
  if ((f.state === 'hitstun' || f.state === 'juggle') && f.hp > 0 && !f.burstUsed && f.meter >= BURST_COST && f.buf.super !== undefined &&
      fr - f.buf.super <= 4 && !(opp.move && opp.move.super)) {
    consume(f, 'super'); f.burstUsed = true; f.meter -= BURST_COST; f.stats.bursts++;
    endCombo(m, f); f.state = grounded(f) ? 'idle' : 'jump'; f.timer = 0; f.invuln = 24; f.vx = 0; f.vy = grounded(f) ? 0 : 4; f.airUsed = false;
    if (Math.abs(opp.x - f.x) < 420 && opp.state !== 'ko') { opp.state = 'juggle'; opp.move = null; opp.y = Math.max(1, opp.y); opp.vy = 9; opp.vx = Math.sign(opp.x - f.x || 1) * 11; opp.juggles = 7; }
    m.projectiles.forEach(p => { if (p.owner !== f.side) p.dead = true; });
    m.hitstop = 12; m.shake = 10;
    emit(m, { type: 'burst', side: f.side, x: f.x, y: f.y + 90 });
  }

  switch (f.state) {
    case 'hitstun':
    case 'crushed':
    case 'stagger':
    case 'blockstun':
      f.timer--;
      if (f.timer <= 0) { f.state = 'idle'; if (f.combo) endCombo(m, f); }
      break;
    case 'juggle':
      if (f.wallPending && !f.wallUsed && (f.x <= 42 || f.x >= STAGE_W - 42) && !grounded(f)) {
        const d = f.x <= 42 ? 1 : -1;
        f.wallUsed = true; f.wallPending = false; f.vx = d * 4.5; f.vy = 11; f.juggles = Math.min(f.juggles, 5);
        m.hitstop = Math.max(m.hitstop, 7); m.shake = Math.max(m.shake, 9);
        emit(m, { type: 'wall', side: f.side, x: f.x, y: f.y + 80, dir: d });
      }
      if (grounded(f) && f.vy <= 0) {
        f.state = 'down'; f.timer = 34; f.vx *= 0.3;
        emit(m, { type: 'land', side: f.side, x: f.x, heavy: true });
      }
      break;
    case 'down':
      f.timer--;
      if (f.timer < 20 && !m.p[1 - f.side].move?.super && (inp.up || BUTTONS.some(k => f.buf[k] !== undefined && fr - f.buf[k] < 12))) f.timer = 0; // press anything to get up sooner
      if (f.timer <= 0) {
        f.state = 'getup'; f.timer = 16; f.invuln = 18; if (f.combo) endCombo(m, f);
        // wake-up roll: hold a direction while getting up
        const rd = inp.right ? 1 : inp.left ? -1 : 0;
        f.roll = rd; if (rd) { f.timer = 20; f.invuln = 22; emit(m, { type: 'roll', side: f.side, x: f.x, dir: rd }); }
      }
      break;
    case 'getup':
      f.timer--;
      if (f.roll) f.vx = f.roll * 7.5;
      if (f.timer <= 0) f.state = 'idle';
      break;
    case 'thrown':
      f.timer--;
      // Throw tech: pressing H within the first frames of being grabbed breaks the throw
      if (!f.noTech && f.timer >= 18 - THROW.tech && f.buf.heavy !== undefined && f.buf.heavy >= f.grabbedAt && opp.state === 'throw') {
        consume(f, 'heavy');
        const dir = f.x >= opp.x ? 1 : -1;
        f.state = 'land'; f.timer = 8; f.vx = dir * 7;
        opp.state = 'land'; opp.timer = 12; opp.mf = 0; opp.vx = -dir * 7;
        m.hitstop = Math.max(m.hitstop, 6);
        emit(m, { type: 'tech', side: f.side, x: (f.x + opp.x) / 2, y: 110 });
        break;
      }
      if (f.timer <= 0) {
        f.state = 'juggle'; f.vy = 11; f.y = 1; f.vx = f.facing * -7; f.juggles = 5;
      }
      break;
    case 'throw': {
      f.mf++;
      if (f.mf === THROW.startup) {
        const ok = Math.abs(opp.x - f.x) < THROW.range + 10 && grounded(opp) && opp.invuln <= 0 &&
          !['ko', 'down', 'getup', 'juggle', 'thrown'].includes(opp.state) && !(opp.state === 'attack' && opp.move?.invuln);
        if (ok) {
          f.mf = 100; // success branch
          opp.state = 'thrown'; opp.timer = 18; opp.move = null; opp.noTech = false; f.grabMv = null; opp.vx = 0; opp.grabbedAt = m.frame;
          opp.facing = -f.facing;
          opp.x = f.x + f.facing * 60;
          f.stats.throws++;
          emit(m, { type: 'throw', side: f.side, x: opp.x, y: 100 });
        }
      }
      if (f.mf === 100 + 16) {
        const tdmg = f.grabMv ? Math.round(f.grabMv.dmg * Math.max(0.55, 1 - 0.12 * opp.combo)) : Math.round(THROW.dmg * f.def.stats.power);
        f.facing = -f.facing; // toss over the shoulder
        opp.hp = Math.max(m.training ? 1 : 0, opp.hp - tdmg);
        opp.combo = 1; opp.comboDmg = tdmg; opp.lastDamage = m.frame; f.stats.dmg += tdmg;
        if (!f.grabMv?.super && !f.grabMv?.ex) f.meter = Math.min(100, f.meter + 10);
        m.hitstop = f.grabMv?.super ? 16 : 9; m.shake = f.grabMv ? 14 : 8;
        opp.x = f.x + f.facing * 40;
        emit(m, { type: 'hit', side: opp.side, x: opp.x, y: 90, power: f.grabMv ? 3 : 2, dmg: tdmg, combo: 1, fx: f.grabMv ? f.grabMv.fx : 'throw', mid: f.grabMv ? f.grabMv.id : 'T' });
        if (opp.hp <= 0) koFighter(m, opp, f.facing);
        else { opp.timer = 1; opp.facing = -f.facing; }
      }
      if ((f.mf > THROW.startup && f.mf < 100 && f.mf >= THROW.startup + THROW.whiff) || f.mf >= 100 + 30) {
        f.state = 'idle'; f.mf = 0;
      }
      break;
    }
    case 'dash':
      f.timer--;
      if (f.timer < 11 && grounded(f) && tryAttack(m, f, opp, inp)) break; // dash-cancel into attacks
      { const fwd = Math.sign(f.vx) === f.facing, hold = f.facing > 0 ? inp.right : inp.left;
        if (f.timer < 11 && inp.up) { jump(m, f, inp, 7.4); break; }
        if (f.timer < 9 && fwd && (inp.block || inp.down)) { f.state = 'idle'; f.vx *= 0.35; break; }
        if (f.timer <= 0) { if (fwd && hold) { f.state = 'walk'; f.run = true; f.vx = f.facing * RUN * f.def.stats.speed; } else { f.state = 'idle'; f.vx *= 0.3; } } }
      break;
    case 'airdash':
      f.timer--; f.vy = 0; f.y = Math.max(f.y, 20);
      if (f.timer < 9 && tryAttack(m, f, opp, inp)) break;
      if (f.timer <= 0) { f.state = 'jump'; f.vx *= 0.6; f.vy = -1; }
      break;
    case 'counterStrike': {
      // Retaliation strike after a successful counter stance
      const mv = f.move;
      f.timer++;
      if (f.timer >= 4 && f.timer <= 8 && f.hitsDone === 0 && mv) {
        const hb = moveBox(f, mv.box);
        if (overlap(hb, hurtBox(opp))) {
          f.hitsDone = 1;
          applyHit(m, f, opp, { ...mv, kind: 'melee' }, opp.prev, (hb.x0 + hb.x1) / 2, (hb.y0 + hb.y1) / 2, false);
        }
      }
      if (f.timer > 24) { f.state = 'idle'; f.move = null; }
      break;
    }
    case 'attack':
      updateAttack(m, f, opp, inp);
      break;
    case 'ko':
    case 'victory':
      break;
    default: // neutral: idle / walk / crouch / jump / land
      neutral(m, f, opp, inp, fr);
  }

  // physics
  f.x += f.vx;
  f.y += f.vy;
  if ((f.y > 0 || f.vy > 0) && f.state !== 'airdash') f.vy -= GRAVITY;
  if (f.y <= 0) {
    const wasAir = f.vy < -1;
    f.y = 0;
    if (f.vy < 0) f.vy = 0;
    if (wasAir) {
      if (f.state === 'jump') { f.state = 'land'; f.timer = f.lag ? 17 : 3; f.landed = ''; f.airUsed = false; emit(m, { type: 'land', side: f.side, x: f.x }); }
      else if (f.state === 'attack' && f.move?.air) {
        const dive = f.move.kind === 'dive';
        if (f.move.quake) { m.shake = Math.max(m.shake, 9); emit(m, { type: 'quake', side: f.side, x: f.x }); }
        f.state = 'land'; f.timer = dive ? f.move.recovery + (f.moveBlocked ? 5 : 0) : f.move.kind === 'rising' && !f.moveHit ? 17 : 6; f.lag = f.move.kind === 'rising' && !f.moveHit; f.landed = f.move.id; f.move = null; f.airUsed = false;
        emit(m, { type: 'land', side: f.side, x: f.x });
      }
      else if (f.state === 'ko') { f.vx *= 0.5; emit(m, { type: 'land', side: f.side, x: f.x, heavy: true }); }
    }
    if (!['walk', 'dash', 'juggle'].includes(f.state) && !(f.state === 'attack' && f.move?.lunge &&
        f.mf < f.move.startup + f.move.active)) f.vx *= 0.78;
  }
  if (Math.abs(f.vx) < 0.05) f.vx = 0;
}

function endCombo(m, f) {
  if (f.combo >= 2) emit(m, { type: 'comboEnd', side: 1 - f.side, count: f.combo, dmg: f.comboDmg });
  f.combo = 0; f.comboDmg = 0; f.juggles = 0; f.wallPending = false; f.wallUsed = false;
}

const RUN = 7.4;
function jump(m, f, inp, speed) {
  f.state = 'jump'; f.vy = 17.5 * f.def.stats.jump; f.y = 0.01; f.run = false; f.airUsed = false; f.airDashed = false;
  f.vx = (inp.right ? 1 : inp.left ? -1 : 0) * speed * f.def.stats.speed;
  emit(m, { type: 'jump', side: f.side, x: f.x });
}

function neutral(m, f, opp, inp, fr) {
  if (f.state === 'land') { f.timer--; if (f.timer > 0) return; f.state = 'idle'; f.lag = false; }
  if (grounded(f)) {
    f.airUsed = false; f.airDashed = false;
    if (f.combo) endCombo(m, f);
    faceOpponent(f, opp);
    if (tryAttack(m, f, opp, inp)) return;
    const d = f.buf.dash;
    if (d && fr - d.frame <= 4) {
      f.buf.dash = undefined;
      const fwd = d.dir === f.facing;
      f.state = 'dash'; f.timer = fwd ? 14 : 16;
      f.vx = d.dir * (fwd ? 11 : 9.5) * f.def.stats.speed;
      if (!fwd) f.invuln = 9;
      emit(m, { type: 'dash', side: f.side, x: f.x, dir: d.dir });
      return;
    }
    if (inp.up) {
      jump(m, f, inp, f.run ? 7 : 5.2);
      return;
    }
    f.crouch = !!inp.down; f.blocking = !!inp.block;
    if (inp.down) { f.state = 'crouch'; f.run = false; f.vx *= 0.5; return; }
    const dir = inp.right ? 1 : inp.left ? -1 : 0;
    if (dir && !inp.block) {
      const back = dir !== f.facing; { const far = Math.abs(opp.x - f.x); f.stride = back ? 0 : f.stride + 1; f.run = !back && far > 135 && (f.run || (f.stride > 20 && far > 300)); } // keep walking at a distant foe and it becomes a run
      f.vx = dir * (back ? 3.4 : f.run ? Math.min(RUN, Math.max(4.6, Math.abs(f.vx) / f.def.stats.speed + 0.35)) : 4.6) * f.def.stats.speed;
      f.state = 'walk';
    } else {
      f.state = 'idle'; f.run = false; f.stride = 0;
      f.vx *= 0.6;
    }
    f.blocking = inp.block;
  } else {
    f.crouch = false;
    if (f.state !== 'jump') f.state = 'jump';
    if (tryAttack(m, f, opp, inp)) return;
    const steer = inp.right ? 1 : inp.left ? -1 : 0, top = Math.max(5.2 * f.def.stats.speed, Math.abs(f.vx));
    if (steer && !f.lag) f.vx = Math.max(-top, Math.min(top, f.vx + steer * 0.24)); // a little steering in the air
    if (inp.down && f.vy < 0 && !f.lag) f.vy -= 0.7; // hold down to drop faster
    const d = f.buf.dash;
    if (d && fr - d.frame <= 5 && !f.airDashed && f.y > 30) {
      f.buf.dash = undefined; f.airDashed = true;
      f.state = 'airdash'; f.timer = 13; f.vx = d.dir * 11 * f.def.stats.speed; f.vy = 0;
      emit(m, { type: 'airdash', side: f.side, x: f.x, y: f.y + 80, dir: d.dir });
    }
  }
}

function updateAttack(m, f, opp, inp) {
  const mv = f.move;
  f.mf++;
  const { startup, active, recovery } = mv;
  const inActive = f.mf >= startup && f.mf < startup + active;
  if (mv.lunge && f.mf < startup + active) f.vx = f.facing * mv.lunge * (f.mf < startup ? 0.35 : 1);
  if (mv.kind === 'dive') {
    if (f.mf < startup) { f.vx *= 0.7; f.vy = 1.2; }
    else if (f.mf === startup) { f.vx = f.facing * mv.dive[0]; f.vy = mv.dive[1]; }
    else if (!f.moveHit && !f.moveBlocked) f.vy = mv.dive[1];
  }
  if (mv.kind === 'grab' && inActive && Math.abs(opp.x - f.x) < mv.range && grounded(opp) && opp.invuln <= 0 &&
      !['ko', 'down', 'getup', 'juggle', 'thrown', ...(mv.super ? [] : ['hitstun', 'blockstun'])].includes(opp.state) &&
      !(opp.state === 'attack' && opp.invuln > 0)) {
    // Command grab: unblockable, cannot be teched, loses to jumping and cannot be comboed into (the super can)
    f.state = 'throw'; f.grabMv = mv; f.mf = 100; f.move = null; f.vx = 0;
    opp.state = 'thrown'; opp.timer = 18; opp.move = null; opp.vx = 0; opp.grabbedAt = m.frame; opp.noTech = true;
    opp.facing = -f.facing; opp.x = f.x + f.facing * 70; f.stats.throws++;
    emit(m, { type: 'throw', side: f.side, x: opp.x, y: 100, big: true });
    return;
  }
  if (mv.clears && inActive) for (const p of m.projectiles) {
    if (p.owner !== f.side && !p.dead && !p.super && Math.abs(p.x - (f.x + f.facing * 60)) < 90) { p.dead = true; emit(m, { type: 'clash', x: p.x, y: p.y + 40 }); }
  }
  if (mv.kind === 'rising' && f.mf === startup) { f.vy = mv.rise; f.y = Math.max(f.y, 1); f.vx = f.facing * 2; }
  if (mv.kind === 'teleport' && f.mf === startup) {
    const side = f.x < opp.x ? 1 : -1;
    f.x = Math.max(40, Math.min(STAGE_W - 40, opp.x + side * 80));
    f.facing = opp.x > f.x ? 1 : -1;
    emit(m, { type: 'teleport', side: f.side, x: f.x });
  }
  if (mv.kind === 'slam' && f.mf === startup) { m.shake = Math.max(m.shake, 8); emit(m, { type: 'quake', side: f.side, x: f.x }); }
  if ((mv.kind === 'projectile' || mv.kind === 'strike') && f.mf === startup) spawnProjectile(m, f, opp, mv);
  if (inActive && mv.box && mv.kind !== 'counter') { // a counter stance only answers an attack, it never strikes first
    const hits = mv.hits || 1;
    const interval = mv.hitInterval || 99;
    if (f.hitsDone < hits && (f.hitsDone === 0 || f.mf - f.lastHit >= interval)) {
      const hb = moveBox(f, mv.box);
      if (overlap(hb, hurtBox(opp))) {
        const ix = Math.max(hb.x0, Math.min(hb.x1, opp.x));
        const iy = Math.max(hb.y0, Math.min(hb.y1, opp.y + 110));
        const res = applyHit(m, f, opp, mv, opp.prev, ix, iy, false, f.hitsDone);
        if (res) {
          if (res === 'block' && f.state === 'stagger') return; // perfect-guarded
          f.hitsDone++; f.lastHit = f.mf;
          if (res === 'hit') f.moveHit = true; else if (res === 'block') f.moveBlocked = true;
          if (f.state !== 'attack') return; // countered
        }
      }
    }
  }
  // Cancels: on hit, the full chain list (L1 > L2 > L3 > H/S...). On block only specials and the super may
  // cancel, so a mashed light string stops after the first blocked jab and can be interrupted.
  if ((f.moveHit || f.moveBlocked) && mv.cancel && f.mf >= startup) {
    const list = f.moveHit ? mv.cancel : mv.cancel.filter(id => id === 'S' || id === 'S2' || id === 'X');
    if (f.moveHit && list.includes('J') && inp.up && grounded(f) && f.mf >= startup + active) {
      f.state = 'jump'; f.move = null; f.vy = 17.5 * f.def.stats.jump; f.y = 0.01; f.airUsed = false;
      f.vx = f.facing * 3; emit(m, { type: 'jump', side: f.side, x: f.x });
      return;
    }
    if (list.length && tryAttack(m, f, opp, inp, list)) return;
  }
  // Blocked enders (L3, H, ...) carry extra recovery, so they are punishable
  const extra = f.moveBlocked && !f.moveHit ? (mv.blockPenalty || 0) : 0;
  if (f.mf >= startup + active + recovery + extra) {
    f.state = grounded(f) ? 'idle' : 'jump';
    if (mv.kind === 'rising' && !f.moveHit && !grounded(f)) { f.lag = true; f.airUsed = true; f.airDashed = true; } // a missed uppercut falls, and lands wide open
    if (mv.kind === 'rising' && !f.moveHit && grounded(f)) { f.state = 'land'; f.timer = 17; f.lag = true; f.move = null; f.mf = 0; return; }
    f.move = null; f.mf = 0;
    if (grounded(f)) tryAttack(m, f, opp, inp); // buffered follow-up
  }
}

function spawnProjectile(m, f, opp, mv) {
  const p = mv.proj;
  const n = p.count || 1;
  for (let i = 0; i < n; i++) {
    const x = p.track ? opp.x : Math.max(60, Math.min(STAGE_W - 60, f.x + f.facing * (p.ahead || 70)));
    const y = p.air ? f.y + 70 : p.y;
    m.projectiles.push({
      owner: f.side, x, y, vx: p.track ? 0 : f.facing * (p.speed + (i - (n - 1) / 2) * (p.spread || 0)), vy: p.vy || 0, w: p.w, h: p.h, life: p.life, age: 0,
      delay: p.delay || 0, hits: p.hits || 1, hitInterval: p.hitInterval || 99, hitsDone: 0, lastHit: -99,
      dmg: mv.dmg, hitstun: mv.hitstun, blockstun: mv.blockstun, kb: mv.kb, chip: mv.chip, pull: p.pull, guard: mv.guard, launch: mv.launch,
      kind: p.kind, mid: mv.id, low: p.low, super: mv.super, ex: mv.ex, fx: mv.fx, facing: f.facing, dead: false, id: ++m.pid,
    });
    emit(m, { type: 'projectile', side: f.side, kind: p.kind, x, y });
  }
}

function updateProjectiles(m) {
  const ps = m.projectiles;
  for (const p of ps) if (!p.dead) updateProjectile(m, p);
  // projectile clash
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    const a = ps[i], b = ps[j];
    const canClash = !(a.dead || b.dead || a.owner === b.owner || a.super || b.super || a.vx === 0 || b.vx === 0);
    if (canClash && Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < 80) {
      a.dead = b.dead = true;
      emit(m, { type: 'clash', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + 40 });
    }
  }
  if (ps.length > 12) m.projectiles = ps.filter(p => !p.dead);
}

function updateProjectile(m, p) {
  p.age++;
  p.x += p.vx; p.y += p.vy;
  if (p.vy < 0 && p.y < 0) { p.dead = true; emit(m, { type: 'fizzle', x: p.x, y: 5, kind: p.kind }); return; }
  if (p.age > p.life || p.x < -200 || p.x > STAGE_W + 200) { p.dead = true; return; }
  if (p.age < p.delay) return;
  const def = m.p[1 - p.owner];
  const atk = m.p[p.owner];
  const box = { x0: p.x - p.w / 2, x1: p.x + p.w / 2, y0: p.y, y1: p.y + p.h };
  if (p.hitsDone < p.hits && (p.hitsDone === 0 || p.age - p.lastHit >= p.hitInterval) && overlap(box, hurtBox(def))) {
    if (applyHit(m, atk, def, p, def.prev, p.x, p.y + p.h / 2, true, p.hitsDone) !== false) {
      p.hitsDone++; p.lastHit = p.age;
      if (p.hitsDone >= p.hits && !p.super) p.dead = true;
    }
  }
}

function pushApart(m) {
  const [a, b] = m.p;
  const ha = hurtBox(a), hb = hurtBox(b);
  const passable = s => ['ko', 'down', 'thrown', 'getup'].includes(s);
  if (!passable(a.state) && !passable(b.state) && ha.y0 < hb.y1 && ha.y1 > hb.y0) {
    const minD = 62;
    const d = b.x - a.x;
    if (Math.abs(d) < minD) {
      const s = d === 0 ? (a.side === 0 ? 1 : -1) : Math.sign(d);
      const push = (minD - Math.abs(d)) / 2;
      a.x -= s * push; b.x += s * push;
    }
  }
  for (const f of m.p) f.x = Math.max(40, Math.min(STAGE_W - 40, f.x));
  // keep both on camera
  const sep = b.x - a.x;
  if (Math.abs(sep) > MAX_SEPARATION) {
    const over = (Math.abs(sep) - MAX_SEPARATION) / 2 * Math.sign(sep);
    a.x += over; b.x -= over;
  }
}

function endRound(m, winner, result) {
  if (winner >= 0) m.wins[winner]++;
  // the match-ending round gets a shorter outro so KO-to-results stays under 3 s
  const last = m.wins.some(w => w >= m.roundsToWin) || m.round >= 5;
  if (result === 'ko' && winner >= 0 && m.p[winner].hp === m.p[winner].maxHp) { m.p[winner].stats.perfectRounds = (m.p[winner].stats.perfectRounds || 0) + 1; emit(m, { type: 'flawless', side: winner }); }
  m.phase = 'roundEnd'; m.phaseTimer = m.phaseTotal = last ? 90 : 140; m.roundWinner = winner; m.roundResult = result;
  emit(m, { type: 'roundEnd', winner, result });
}

export function step(m, inputs) {
  m.frame++;
  const inp = [inputs?.p1 || emptyInput(), inputs?.p2 || emptyInput()];
  if (m.shake > 0) m.shake = Math.max(0, m.shake - 0.8);
  for (const f of m.p) {
    // damage trail chases hp after a short delay
    if (f.trailHp > f.hp && m.frame - f.lastDamage > 30) f.trailHp = Math.max(f.hp, f.trailHp - 6);
    if (f.trailHp < f.hp) f.trailHp = f.hp;
  }
  if (m.phase === 'matchEnd') return;
  if (m.phase === 'fight') m.p.forEach((f, i) => updateInputs(m, f, inp[i]));
  if (m.hitstop > 0 || m.superFreeze > 0) { // presses made during a freeze do not age, so a follow-up tapped on impact always comes out
    if (m.hitstop > 0) m.hitstop--; else m.superFreeze--;
    for (const f of m.p) for (const k in f.buf) { if (k === 'dash') { if (f.buf.dash) f.buf.dash.frame++; } else f.buf[k]++; }
    return;
  }
  if (m.slowmo > 0) m.slowmo--; // the screen plays these steps at a third of the speed

  if (m.phase === 'intro') {
    m.phaseTimer--;
    m.p.forEach(f => { f.anim++; });
    if (m.phaseTimer === 30) emit(m, { type: 'fight' });
    if (m.phaseTimer <= 0) m.phase = 'fight';
    return;
  }
  const live = m.phase === 'fight';
  const [a, b] = m.p;
  const ia = live ? inp[0] : emptyInput();
  const ib = live ? inp[1] : emptyInput();
  updateFighter(m, a, b, ia);
  updateFighter(m, b, a, ib);
  updateProjectiles(m);
  pushApart(m);
  if (m.training) for (const f of m.p) {
    if (f.combo === 0 && f.hp < f.maxHp && m.frame - f.lastDamage > 90) f.hp = f.trailHp = f.maxHp;
  }

  if (m.phase === 'fight') {
    if (!m.training) m.clock--;
    const koA = a.hp <= 0, koB = b.hp <= 0;
    if (koA || koB) endRound(m, koA && koB ? -1 : koA ? 1 : 0, koA && koB ? 'double' : 'ko');
    else if (m.clock <= 0) {
      const ra = a.hp / a.maxHp, rb = b.hp / b.maxHp;
      endRound(m, ra === rb ? -1 : ra > rb ? 0 : 1, 'time');
    }
  } else if (m.phase === 'roundEnd') {
    m.phaseTimer--;
    if (m.phaseTimer === 60 && m.roundWinner >= 0) {
      const w = m.p[m.roundWinner];
      if (w.state !== 'ko') { w.state = 'victory'; w.anim = 0; }
    }
    if (m.phaseTimer <= 0) {
      const done = m.wins.some(w => w >= m.roundsToWin) || m.round >= 5;
      if (done) {
        m.phase = 'matchEnd';
        m.winner = m.wins[0] === m.wins[1] ? -1 : m.wins[0] > m.wins[1] ? 0 : 1;
        emit(m, { type: 'matchEnd', winner: m.winner });
      } else {
        m.round++;
        resetRound(m);
      }
    }
  }
}

// Exposed for UI/tests
export function moveList(id) {
  const f = getFighter(id);
  const g = mv => (mv.guard === 'low' ? ' · low' : mv.guard === 'high' ? ' · overhead' : mv.kind === 'grab' ? ' · unblockable' : '');
  return [
    ['— Specials —', ''],
    [f.S.name + g(f.S), 'S'],
    [f.S3.name + g(f.S3), 'Forward + S'],
    [f.S2.name + g(f.S2), 'Down + S'],
    [f.JS.name + g(f.JS), 'S in the air'],
    [`EX ${f.S.name}`, '★ with 35 meter'],
    [`EX ${f.S2.name}`, 'Down + ★ with 35 meter'],
    [f.X.name + ' (super)', '★ with full meter'],
    ['— Normals —', ''],
    [`${f.N.L1.name}, ${f.N.L2.name}, ${f.N.L3.name}`, 'L, L, L'],
    [f.N.CL.name + ' · low', 'Down + L'],
    [f.N.H.name + ' · wall bounce', 'H'],
    [f.N.LH.name + ' · launcher', 'Down + H'],
    [`${f.N.JL.name} / ${f.N.JH.name} · overhead`, 'L / H in the air'],
    ['Throw (beats block)', 'Forward + H, close'],
    ['— Defence —', ''],
    ['Block (B covers every height)', 'Hold B, or hold away'],
    ['Perfect guard', 'Tap B just before impact'],
    ['Burst (once per round)', '★ while being hit, 50 meter'],
    ['Break a throw', 'H as you are grabbed'],
    ['Dash, back-dodge, air dash', 'Double-tap or flick twice'],
    ['Wake-up roll', 'Hold a direction on the floor'],
  ];
}
