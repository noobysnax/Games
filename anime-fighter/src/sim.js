// Deterministic, DOM-free fight simulation. Fixed 60 Hz steps. World units: x right, y up, floor at y = 0.
import { buildMoves, getFighter } from './roster.js';

export const FPS = 60;
export const STAGE_W = 1600;
export const GRAVITY = 0.85;
export const ROUND_TIME = 99;
export const MAX_SEPARATION = 900;
export const BUFFER = 8;          // input buffer window, frames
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
    meter: 0, x: side === 0 ? STAGE_W / 2 - 170 : STAGE_W / 2 + 170, y: 0, vx: 0, vy: 0,
    facing: side === 0 ? 1 : -1, state: 'idle', timer: 0, move: null, mf: 0,
    hitsDone: 0, lastHit: -99, moveHit: false, moveBlocked: false, airUsed: false,
    invuln: 0, blocking: false, crouch: false, combo: 0, comboDmg: 0, juggles: 0,
    flash: 0, prev: emptyInput(), buf: {}, dashT: 0, cd: 0, anim: 0, lastDamage: 0,
    stats: { hits: 0, blocks: 0, maxCombo: 0, supers: 0, specials: 0, throws: 0, dmg: 0 },
  };
}

export function createMatch({ p1 = 'kaito', p2 = 'sora', seed = 1, roundsToWin = 2, stage = 0, training = false, boss = false } = {}) {
  const m = {
    frame: 0, rng: rng(seed), stage, training, boss,
    p: [makeFighter(p1, 0), makeFighter(p2, 1, boss)],
    projectiles: [], events: [],
    phase: 'intro', phaseTimer: 100, round: 1, wins: [0, 0], roundsToWin,
    clock: ROUND_TIME * FPS, hitstop: 0, superFreeze: 0, superBy: -1, slowmo: 0,
    winner: -1, roundWinner: -1, roundResult: '', shake: 0,
  };
  emit(m, { type: 'round', round: 1 });
  return m;
}

function emit(m, e) { e.frame = m.frame; m.events.push(e); if (m.events.length > 200) m.events.shift(); }

function resetRound(m) {
  m.p.forEach((f, i) => {
    Object.assign(f, {
      hp: f.maxHp, trailHp: f.maxHp, x: i === 0 ? STAGE_W / 2 - 170 : STAGE_W / 2 + 170, y: 0, vx: 0, vy: 0,
      facing: i === 0 ? 1 : -1, state: 'idle', timer: 0, move: null, mf: 0, invuln: 0, combo: 0, comboDmg: 0,
      juggles: 0, flash: 0, buf: {}, dashT: 0, cd: 0, blocking: false, crouch: false,
    });
  });
  m.projectiles.length = 0;
  m.clock = ROUND_TIME * FPS;
  m.phase = 'intro'; m.phaseTimer = 100;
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
  } else if (mv.special) {
    if (f.cd > 0) return false;
    if (mv.kind === 'projectile' && m.projectiles.some(p => p.owner === f.side && !p.dead)) return false;
    f.cd = mv.kind === 'projectile' ? 48 : 32; f.stats.specials++; // projectiles recharge slower (anti-spam)
    emit(m, { type: 'special', side: f.side, name: mv.name, id: f.id, fx: mv.fx || mv.proj?.kind });
  }
  f.state = 'attack'; f.move = mv; f.mf = 0; f.hitsDone = 0; f.lastHit = -99; f.moveHit = false; f.moveBlocked = false;
  f.invuln = mv.invuln || 0;
  f.crouch = false;
  if (mv.air) f.airUsed = true;
  if (!mv.air && !mv.lunge && grounded(f)) f.vx *= 0.3;
  if (mv.heal) f.hp = Math.min(f.maxHp, f.hp + mv.heal);
  if (!mv.special) emit(m, { type: 'swing', side: f.side, power: mv.dmg });
  return true;
}

function pressed(f, k, frame) { return f.buf[k] !== undefined && frame - f.buf[k] <= BUFFER; }
function consume(f, k) { delete f.buf[k]; }

// Pick an attack from the buffered presses. Returns true if a move started.
function tryAttack(m, f, opp, inp, allowed) {
  const fr = m.frame;
  const ok = id => !allowed || allowed.includes(id);
  const air = !grounded(f);
  if (pressed(f, 'super', fr) && ok('X') && f.meter >= 100) { consume(f, 'super'); return startMove(m, f, 'X'); }
  if (pressed(f, 'special', fr)) {
    const id = inp.down ? 'S2' : 'S';
    if (ok(id) && f.cd <= 0) { consume(f, 'special'); return startMove(m, f, id); }
  }
  if (air) {
    if (f.airUsed && !allowed) return false;
    if (pressed(f, 'heavy', fr) && ok('JH')) { consume(f, 'heavy'); return startMove(m, f, 'JH'); }
    if (pressed(f, 'light', fr) && ok('JL')) { consume(f, 'light'); return startMove(m, f, 'JL'); }
    return false;
  }
  if (pressed(f, 'heavy', fr)) {
    const fwd = f.facing > 0 ? inp.right : inp.left;
    if (!allowed && fwd && Math.abs(opp.x - f.x) < THROW.range && grounded(opp)) { consume(f, 'heavy'); return startThrow(m, f); }
    const id = inp.down ? 'LH' : 'H';
    if (ok(id)) { consume(f, 'heavy'); return startMove(m, f, id); }
  }
  if (pressed(f, 'light', fr)) {
    let id = 'L1';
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
  if (f.state === 'down' || f.state === 'ko') return { x0: f.x - 60, x1: f.x + 60, y0: f.y, y1: f.y + 40 };
  const h = f.crouch ? 108 : 170;
  return { x0: f.x - 34, x1: f.x + 34, y0: f.y, y1: f.y + h };
}

const overlap = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

function canBlock(f, inp, attackerX) {
  if (!grounded(f)) return false;
  if (!(neutralStates.has(f.state) || f.state === 'blockstun')) return false;
  const away = attackerX > f.x ? inp.left : inp.right;
  return inp.block || away;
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
  const blocked = !h.unblockable && !(h.unblockableAir && !grounded(def)) && canBlock(def, inpDef, atk.x);
  const dir = (def.x >= atk.x ? 1 : -1);
  if (blocked) {
    const chip = Math.round(h.dmg * (h.chip ?? 0.12));
    def.hp = Math.max(m.training ? 1 : 0, def.hp - chip);
    def.state = 'blockstun'; def.timer = h.blockstun || 10; def.vx = dir * Math.max(3, (h.kb || 4) * 0.6);
    def.move = null;
    atk.meter = Math.min(100, atk.meter + 3); def.meter = Math.min(100, def.meter + 4);
    def.stats.blocks++;
    m.hitstop = Math.max(m.hitstop, 4);
    emit(m, { type: 'block', side: def.side, x: hx, y: hy, power: h.dmg });
    if (!isProj && grounded(atk) && h.kind !== 'rush') atk.vx = -dir * 2.5;
    return 'block';
  }
  // Punish: first hit on an opponent stuck in recovery (or a whiffed throw) deals bonus damage
  const punish = def.combo === 0 && ((def.state === 'attack' && def.move &&
    def.mf >= def.move.startup + def.move.active) || (def.state === 'throw' && def.mf > THROW.startup && def.mf < 100));
  def.combo++;
  const scale = Math.max(0.35, 1 - 0.09 * (def.combo - 1));
  const dmg = Math.max(1, Math.round(h.dmg * scale * (punish ? 1.15 : 1)));
  if (punish) { atk.stats.punishes = (atk.stats.punishes || 0) + 1; emit(m, { type: 'punish', side: atk.side, x: hx, y: hy }); }
  def.hp = Math.max(m.training ? 1 : 0, def.hp - dmg);
  def.comboDmg += dmg; def.lastDamage = m.frame;
  def.flash = 6; def.move = null; def.crouch = false;
  atk.stats.hits++; atk.stats.dmg += dmg;
  atk.stats.maxCombo = Math.max(atk.stats.maxCombo, def.combo);
  atk.meter = Math.min(100, atk.meter + (h.super ? 0 : Math.max(3, dmg * 0.11)));
  def.meter = Math.min(100, def.meter + dmg * 0.07);
  const power = h.super ? 3 : dmg >= 70 ? 2 : dmg >= 40 ? 1 : 0;
  m.hitstop = Math.max(m.hitstop, [4, 6, 9, 11][power]);
  m.shake = Math.max(m.shake, [0, 3, 7, 12][power]);
  const finalHit = h.hits && hitIdx + 1 >= h.hits;
  const launch = (finalHit && h.finalLaunch) || h.launch;
  if (launch || !grounded(def) || h.knockdown) {
    def.state = 'juggle'; def.juggles++;
    def.vy = launch || (h.knockdown ? 9 : Math.max(6, 9 - def.juggles));
    def.y = Math.max(def.y, 1);
    def.vx = dir * Math.max(2, (h.kb || 4) * 0.45);
  } else {
    def.state = 'hitstun'; def.timer = h.hitstun || 16;
    def.vx = dir * (h.kb || 4) * 0.7;
  }
  if (h.pull) def.vx = -dir * h.pull;
  emit(m, { type: 'hit', side: def.side, x: hx, y: hy, power, dmg, combo: def.combo, fx: h.fx || h.kind });
  if (def.combo >= 2) emit(m, { type: 'combo', side: atk.side, count: def.combo });
  if (def.hp <= 0) koFighter(m, def, dir);
  return 'hit';
}

function koFighter(m, f, dir) {
  f.state = 'ko'; f.vy = 13; f.vx = dir * 7; f.y = Math.max(f.y, 1); f.move = null;
  m.slowmo = 45; m.hitstop = Math.max(m.hitstop, 18); m.shake = 16;
  emit(m, { type: 'ko', side: f.side, x: f.x, y: f.y + 100 });
}

function updateInputs(m, f, inp) {
  for (const k of BUTTONS) if (inp[k] && !f.prev[k]) f.buf[k] = m.frame;
  if (inp.dash) f.buf.dash = { dir: inp.dash, frame: m.frame };
  f.prev = { ...inp };
}

function updateFighter(m, f, opp, inp) {
  if (f.invuln > 0) f.invuln--;
  if (f.flash > 0) f.flash--;
  if (f.cd > 0) f.cd--;
  f.anim++;
  const fr = m.frame;

  switch (f.state) {
    case 'hitstun':
    case 'blockstun':
      f.timer--;
      if (f.timer <= 0) { f.state = 'idle'; if (f.combo) endCombo(m, f); }
      break;
    case 'juggle':
      if (grounded(f) && f.vy <= 0) {
        f.state = 'down'; f.timer = 38; f.vx *= 0.3;
        emit(m, { type: 'land', side: f.side, x: f.x, heavy: true });
      }
      break;
    case 'down':
      f.timer--;
      if (f.timer <= 0) { f.state = 'getup'; f.timer = 16; f.invuln = 18; if (f.combo) endCombo(m, f); }
      break;
    case 'getup':
      f.timer--;
      if (f.timer <= 0) f.state = 'idle';
      break;
    case 'thrown':
      f.timer--;
      // Throw tech: pressing H within the first frames of being grabbed breaks the throw
      if (f.timer >= 18 - THROW.tech && f.buf.heavy !== undefined && f.buf.heavy >= f.grabbedAt && opp.state === 'throw') {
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
          opp.state = 'thrown'; opp.timer = 18; opp.move = null; opp.vx = 0; opp.grabbedAt = m.frame;
          opp.facing = -f.facing;
          opp.x = f.x + f.facing * 60;
          f.stats.throws++;
          emit(m, { type: 'throw', side: f.side, x: opp.x, y: 100 });
        }
      }
      if (f.mf === 100 + 16) {
        f.facing = -f.facing; // toss over the shoulder
        opp.hp = Math.max(m.training ? 1 : 0, opp.hp - Math.round(THROW.dmg * f.def.stats.power));
        opp.combo = 1; opp.comboDmg = THROW.dmg;
        f.meter = Math.min(100, f.meter + 10);
        m.hitstop = 9; m.shake = 8;
        opp.x = f.x + f.facing * 40;
        emit(m, { type: 'hit', side: opp.side, x: opp.x, y: 90, power: 2, dmg: THROW.dmg, combo: 1, fx: 'throw' });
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
      if (f.timer <= 0) { f.state = 'idle'; f.vx *= 0.3; }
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
  if (f.y > 0 || f.vy > 0) f.vy -= GRAVITY;
  if (f.y <= 0) {
    const wasAir = f.vy < -1;
    f.y = 0;
    if (f.vy < 0) f.vy = 0;
    if (wasAir) {
      if (f.state === 'jump') { f.state = 'land'; f.timer = 4; f.airUsed = false; emit(m, { type: 'land', side: f.side, x: f.x }); }
      else if (f.state === 'attack' && f.move?.air) { f.state = 'land'; f.timer = 6; f.move = null; f.airUsed = false; }
      else if (f.state === 'ko') { f.vx *= 0.5; emit(m, { type: 'land', side: f.side, x: f.x, heavy: true }); }
    }
    if (!['walk', 'dash', 'juggle'].includes(f.state) && !(f.state === 'attack' && f.move?.lunge &&
        f.mf < f.move.startup + f.move.active)) f.vx *= 0.78;
  }
  if (Math.abs(f.vx) < 0.05) f.vx = 0;
}

function endCombo(m, f) {
  if (f.combo >= 2) emit(m, { type: 'comboEnd', side: 1 - f.side, count: f.combo, dmg: f.comboDmg });
  f.combo = 0; f.comboDmg = 0; f.juggles = 0;
}

function neutral(m, f, opp, inp, fr) {
  if (f.state === 'land') { f.timer--; if (f.timer > 0) return; f.state = 'idle'; }
  if (grounded(f)) {
    f.airUsed = false;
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
      f.state = 'jump'; f.vy = 17.5 * f.def.stats.jump;
      f.vx = (inp.right ? 1 : inp.left ? -1 : 0) * 5.2 * f.def.stats.speed;
      f.y = 0.01;
      emit(m, { type: 'jump', side: f.side, x: f.x });
      return;
    }
    f.crouch = !!inp.down && !inp.block;
    if (inp.down) { f.state = 'crouch'; f.vx = 0; return; }
    const dir = inp.right ? 1 : inp.left ? -1 : 0;
    if (dir && !inp.block) {
      const back = dir !== f.facing;
      f.vx = dir * (back ? 3.2 : 4.4) * f.def.stats.speed;
      f.state = 'walk';
    } else {
      f.state = 'idle';
      f.vx *= 0.6;
    }
    f.blocking = inp.block;
  } else {
    f.crouch = false;
    if (f.state !== 'jump') f.state = 'jump';
    tryAttack(m, f, opp, inp);
  }
}

function updateAttack(m, f, opp, inp) {
  const mv = f.move;
  f.mf++;
  const { startup, active, recovery } = mv;
  const inActive = f.mf >= startup && f.mf < startup + active;
  if (mv.lunge && f.mf < startup + active) f.vx = f.facing * mv.lunge * (f.mf < startup ? 0.35 : 1);
  if (mv.kind === 'rising' && f.mf === startup) { f.vy = mv.rise; f.y = Math.max(f.y, 1); f.vx = f.facing * 2; }
  if (mv.kind === 'teleport' && f.mf === startup) {
    const side = f.x < opp.x ? 1 : -1;
    f.x = Math.max(40, Math.min(STAGE_W - 40, opp.x + side * 80));
    f.facing = opp.x > f.x ? 1 : -1;
    emit(m, { type: 'teleport', side: f.side, x: f.x });
  }
  if (mv.kind === 'slam' && f.mf === startup) { m.shake = Math.max(m.shake, 8); emit(m, { type: 'quake', side: f.side, x: f.x }); }
  if ((mv.kind === 'projectile' || mv.kind === 'strike') && f.mf === startup) spawnProjectile(m, f, opp, mv);
  if (inActive && mv.box) {
    const hits = mv.hits || 1;
    const interval = mv.hitInterval || 99;
    if (f.hitsDone < hits && (f.hitsDone === 0 || f.mf - f.lastHit >= interval)) {
      const hb = moveBox(f, mv.box);
      if (overlap(hb, hurtBox(opp))) {
        const ix = Math.max(hb.x0, Math.min(hb.x1, opp.x));
        const iy = Math.max(hb.y0, Math.min(hb.y1, opp.y + 110));
        const res = applyHit(m, f, opp, mv, opp.prev, ix, iy, false, f.hitsDone);
        if (res) {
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
    f.move = null; f.mf = 0;
    if (grounded(f)) tryAttack(m, f, opp, inp); // buffered follow-up
  }
}

function spawnProjectile(m, f, opp, mv) {
  const p = mv.proj;
  const x = p.track ? opp.x : f.x + f.facing * 70;
  m.projectiles.push({
    owner: f.side, x, y: p.y, vx: p.track ? 0 : f.facing * p.speed, w: p.w, h: p.h, life: p.life, age: 0,
    delay: p.delay || 0, hits: p.hits || 1, hitInterval: p.hitInterval || 99, hitsDone: 0, lastHit: -99,
    dmg: mv.dmg, hitstun: mv.hitstun, blockstun: mv.blockstun, kb: mv.kb, chip: mv.chip, pull: p.pull,
    kind: p.kind, low: p.low, super: mv.super, facing: f.facing, dead: false,
  });
  emit(m, { type: 'projectile', side: f.side, kind: p.kind, x, y: p.y });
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
  p.x += p.vx;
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
  const passable = s => ['ko', 'down', 'thrown'].includes(s);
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
  m.phase = 'roundEnd'; m.phaseTimer = m.phaseTotal = last ? 90 : 170; m.roundWinner = winner; m.roundResult = result;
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
  if (m.hitstop > 0) { m.hitstop--; return; }
  if (m.superFreeze > 0) { m.superFreeze--; return; }
  if (m.slowmo > 0) { m.slowmo--; if (m.slowmo % 3 !== 0) return; }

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
  return [
    ['Light chain', 'L, L, L'],
    ['Heavy', 'H'],
    ['Launcher', 'Down + H'],
    ['Throw (beats block)', 'Forward + H, close'],
    ['Air attacks', 'L or H while jumping'],
    ['Dash / back-dodge', 'Double-tap (or flick stick) fwd / back'],
    [f.S.name, 'S'],
    [f.S2.name, 'Down + S'],
    [f.X.name + ' (super)', 'SUPER when meter is full'],
    ['Block', 'Hold B, or hold away'],
  ];
}
