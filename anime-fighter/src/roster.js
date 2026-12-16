// Roster: original fighters inspired by shonen-anime archetypes (no licensed names or art).
// Every fighter has a 3-hit light chain, heavy, launcher and air attacks. Frame data, reach and damage of those normals
// come from one of four archetype profiles (balanced / rush / power / reach), scaled by stats. Each fighter adds two
// signature specials and a super.

// Move fields (frames at 60 Hz):
//  startup/active/recovery, dmg, hitstun, blockstun, kb (push), launch (vy on hit), knockdown,
//  box {x,y,w,h} relative to fighter feet, x measured forward; hits/hitInterval for multi-hit;
//  lunge (vx while startup+active), invuln (frames from start), cancel: list of move ids,
//  blockPenalty: extra recovery frames when the move was blocked (makes enders punishable),
//  kind: melee|projectile|rush|rising|slam|teleport|counter|strike, proj: projectile params.

const BASE = {
  L1: { name: 'Jab', startup: 4, active: 3, recovery: 8, dmg: 28, hitstun: 15, blockstun: 9, kb: 3,
    box: { x: 10, y: 95, w: 78, h: 34 }, cancel: ['L2', 'H', 'LH', 'S', 'S2', 'X'], sfx: 'light' },
  L2: { name: 'Cross', startup: 5, active: 3, recovery: 9, dmg: 32, hitstun: 16, blockstun: 9, kb: 3, blockPenalty: 2,
    box: { x: 10, y: 90, w: 84, h: 36 }, cancel: ['L3', 'H', 'LH', 'S', 'S2', 'X'], sfx: 'light' },
  L3: { name: 'Snap Kick', startup: 6, active: 4, recovery: 14, dmg: 42, hitstun: 20, blockstun: 11, kb: 8, blockPenalty: 9,
    box: { x: 10, y: 70, w: 96, h: 44 }, cancel: ['H', 'LH', 'S', 'S2', 'X'], sfx: 'mid' },
  H: { name: 'Heavy Strike', startup: 10, active: 4, recovery: 19, dmg: 78, hitstun: 24, blockstun: 14, kb: 13, blockPenalty: 10,
    box: { x: 10, y: 75, w: 112, h: 52 }, cancel: ['S', 'S2', 'X'], sfx: 'heavy' },
  LH: { name: 'Rising Launcher', startup: 9, active: 5, recovery: 22, dmg: 55, hitstun: 30, blockstun: 12, kb: 2, blockPenalty: 8,
    launch: 16, box: { x: 0, y: 80, w: 92, h: 110 }, cancel: ['S', 'S2', 'X', 'J'], sfx: 'mid' },
  JL: { name: 'Air Jab', air: true, startup: 4, active: 8, recovery: 6, dmg: 32, hitstun: 16, blockstun: 9, kb: 3,
    box: { x: 5, y: 60, w: 82, h: 44 }, cancel: ['JH', 'S', 'X'], sfx: 'light' },
  JH: { name: 'Falling Kick', air: true, startup: 7, active: 7, recovery: 10, dmg: 58, hitstun: 22, blockstun: 12, kb: 7,
    box: { x: 0, y: 10, w: 96, h: 70 }, cancel: ['S', 'X'], sfx: 'heavy' },
};

// Archetype overrides for the normals. Box changes are merged into the base box.
export const NORMALS = {
  balanced: {},
  rush: { // fast and short: wins scrambles up close
    L1: { name: 'Quick Jab', startup: 3, recovery: 7, dmg: 25, box: { w: 70 } },
    L2: { name: 'Elbow', startup: 4, dmg: 30, box: { w: 74 } },
    L3: { name: 'Knee Rush', startup: 5, recovery: 13, dmg: 40, lunge: 3, box: { w: 84 } },
    H: { name: 'Dash Hook', startup: 8, recovery: 17, dmg: 70, lunge: 4, box: { w: 92 } },
    LH: { name: 'Flip Kick', startup: 8, dmg: 52, box: { w: 82 } },
  },
  power: { // slow and heavy: big damage, long recovery
    L1: { name: 'Palm Strike', startup: 5, recovery: 9, dmg: 33, box: { w: 84 } },
    L2: { name: 'Hammer Fist', startup: 6, dmg: 38, box: { w: 90 } },
    L3: { name: 'Stomp Kick', startup: 8, recovery: 16, dmg: 50, kb: 10, box: { w: 100 } },
    H: { name: 'Crushing Blow', startup: 13, active: 5, recovery: 22, dmg: 98, kb: 16, blockstun: 16, box: { w: 124, h: 60 } },
    LH: { name: 'Uppercut Quake', startup: 11, recovery: 24, dmg: 66, box: { w: 96 } },
  },
  reach: { // long pokes: controls space, weak up close
    L1: { name: 'Long Jab', startup: 5, recovery: 9, dmg: 24, box: { w: 96 } },
    L2: { name: 'Reaching Palm', startup: 6, dmg: 29, box: { w: 104 } },
    L3: { name: 'Sweep Kick', startup: 7, recovery: 15, dmg: 40, box: { w: 120, y: 20, h: 60 } },
    H: { name: 'Long Thrust', startup: 11, recovery: 21, dmg: 72, box: { w: 148, h: 40, y: 90 } },
    LH: { name: 'Arc Launcher', startup: 10, dmg: 50, box: { w: 104 } },
  },
};

export const ROSTER = [
  {
    id: 'kaito', name: 'KAITO', title: 'Whirlwind Ninja',
    blurb: 'Loud, relentless, never gives up. Fills the screen with clones.',
    style: 'Rushdown', normals: 'balanced',
    ending: 'The whole rooftop district chants his name. He just wants a bowl of noodles.',
    stats: { hp: 1000, speed: 1.05, power: 1.0, jump: 1.05 },
    look: { skin: '#f3c9a0', hair: '#ffd23f', hairStyle: 'spiky', top: '#ff7a1a', top2: '#20232e', bottom: '#ff7a1a',
      accent: '#2f6fe0', accessory: 'headband', eye: '#3aa0ff', marks: 'whiskers', aura: '#5fc7ff' },
    S: { name: 'Spiral Sphere', kind: 'rush', startup: 12, active: 14, recovery: 18, dmg: 34, hits: 3, hitInterval: 5,
      lunge: 9, hitstun: 22, blockstun: 12, kb: 12, box: { x: 10, y: 75, w: 80, h: 60 }, fx: 'orb', sfx: 'whoosh' },
    S2: { name: 'Clone Feint', kind: 'teleport', startup: 14, active: 5, recovery: 16, dmg: 60, hitstun: 22, blockstun: 12,
      kb: 9, invuln: 14, box: { x: 0, y: 70, w: 100, h: 60 }, fx: 'smoke', sfx: 'poof' },
    X: { name: 'Thousand Clone Barrage', kind: 'rush', startup: 10, active: 40, recovery: 22, dmg: 34, hits: 9,
      hitInterval: 4, lunge: 10, invuln: 14, hitstun: 26, blockstun: 10, kb: 4, finalLaunch: 15,
      box: { x: -10, y: 40, w: 130, h: 140 }, fx: 'clones', sfx: 'super' },
  },
  {
    id: 'sora', name: 'SORA', title: 'Blindfold Savant',
    blurb: 'Blindfolded and untouchable. Bends space itself to pull foes in.',
    style: 'Zoner', normals: 'reach',
    ending: 'He lifts the blindfold for one second, sighs, and puts it back on. "Too easy."',
    stats: { hp: 930, speed: 0.95, power: 1.1, jump: 1.0 },
    look: { skin: '#f6dcc4', hair: '#f2f5ff', hairStyle: 'swept', top: '#15161f', top2: '#2a2c3c', bottom: '#15161f',
      accent: '#8fd8ff', accessory: 'blindfold', eye: '#7fe3ff', aura: '#6f8bff' },
    S: { name: 'Gravity Well', kind: 'projectile', startup: 14, active: 1, recovery: 22, dmg: 20, hitstun: 20, blockstun: 10,
      kb: -3, proj: { speed: 6.5, w: 70, h: 70, y: 80, life: 90, hits: 4, hitInterval: 7, kind: 'well', pull: 2.2 },
      sfx: 'charge' },
    S2: { name: 'Null Veil', kind: 'counter', startup: 3, active: 30, recovery: 14, dmg: 70, hitstun: 26, blockstun: 12,
      kb: 14, box: { x: 0, y: 60, w: 110, h: 90 }, fx: 'veil', sfx: 'charge' },
    X: { name: 'Void Lance', kind: 'melee', startup: 30, active: 36, recovery: 30, dmg: 42, hits: 7, hitInterval: 5,
      invuln: 30, hitstun: 30, blockstun: 10, kb: 6, chip: 0.25, box: { x: 30, y: 30, w: 1500, h: 170 },
      fx: 'voidlance', sfx: 'super' },
  },
  {
    id: 'ryo', name: 'RYO', title: 'Cursed Brawler',
    blurb: 'Freakishly strong fists with a delayed second impact.',
    style: 'Brawler', normals: 'rush',
    ending: 'He wins, apologizes to everyone he punched, and runs off to catch the last train.',
    stats: { hp: 1040, speed: 1.08, power: 1.0, jump: 1.08 },
    look: { skin: '#f0c49c', hair: '#ff8fb1', hairStyle: 'messy', top: '#1c2135', top2: '#c22a3a', bottom: '#1c2135',
      accent: '#c22a3a', accessory: 'hood', eye: '#7a4a2c', aura: '#ff4d6d' },
    S: { name: 'Echo Fist', kind: 'rush', startup: 10, active: 16, recovery: 16, dmg: 44, hits: 2, hitInterval: 12,
      lunge: 7, hitstun: 24, blockstun: 13, kb: 11, box: { x: 10, y: 85, w: 78, h: 48 }, fx: 'cursed', sfx: 'heavy' },
    S2: { name: 'Rising Fist', kind: 'rising', startup: 5, active: 10, recovery: 22, dmg: 70, hitstun: 30, blockstun: 12,
      kb: 3, launch: 17, rise: 15, invuln: 7, box: { x: 0, y: 90, w: 80, h: 120 }, fx: 'cursed', sfx: 'mid' },
    X: { name: 'Crimson Spark', kind: 'rush', startup: 18, active: 8, recovery: 26, dmg: 330, lunge: 16, invuln: 18,
      hitstun: 40, blockstun: 16, kb: 22, finalLaunch: 13, chip: 0.2, box: { x: 10, y: 70, w: 100, h: 80 },
      fx: 'spark', sfx: 'super' },
  },
  {
    id: 'raiken', name: 'RAIKEN', title: 'Lightning Avenger',
    blurb: 'Cold, fast, precise. Strikes like a thunderclap. Fragile if you catch him.',
    style: 'Speed', normals: 'rush',
    ending: 'Without a word, he sheathes his blade and walks into the storm. Still not satisfied.',
    stats: { hp: 900, speed: 1.2, power: 1.1, jump: 1.1 },
    look: { skin: '#f3d2b5', hair: '#28305a', hairStyle: 'duck', top: '#e6e4f2', top2: '#4b3a7a', bottom: '#2c2850',
      accent: '#6b4fd1', accessory: 'rope', weapon: 'katana', eye: '#d02040', aura: '#9fd6ff' },
    S: { name: 'Thunder Chirp', kind: 'rush', startup: 12, active: 12, recovery: 20, dmg: 30, hits: 3, hitInterval: 4,
      lunge: 14, hitstun: 22, blockstun: 12, kb: 12, box: { x: 10, y: 80, w: 90, h: 50 }, fx: 'lightning', sfx: 'zap' },
    S2: { name: 'Flash Step', kind: 'teleport', startup: 10, active: 4, recovery: 14, dmg: 52, hitstun: 20, blockstun: 10,
      kb: 8, invuln: 10, box: { x: 0, y: 80, w: 100, h: 56 }, fx: 'lightning', sfx: 'zap' },
    X: { name: 'Storm Dragon Bolt', kind: 'strike', startup: 26, active: 1, recovery: 34, dmg: 70, invuln: 26,
      hitstun: 34, blockstun: 12, kb: 6, chip: 0.3,
      proj: { w: 150, h: 600, y: 0, life: 40, delay: 18, hits: 4, hitInterval: 5, kind: 'dragon', track: true },
      fx: 'lightning', sfx: 'super' },
  },
  {
    id: 'tobari', name: 'TOBARI', title: 'Ink Beast Tamer',
    blurb: 'Paints beasts out of his own shadow. Controls the ground with long reach.',
    style: 'Trapper', normals: 'reach',
    ending: 'His ink hound curls up at his feet. For once, the shadows are quiet.',
    stats: { hp: 990, speed: 0.98, power: 1.05, jump: 1.0 },
    look: { skin: '#ecc9a8', hair: '#1b2f3c', hairStyle: 'wild', top: '#1f6a5c', top2: '#0f2e2a', bottom: '#1a2830',
      accent: '#e8a93a', accessory: 'scarf', eye: '#3ad0a0', aura: '#8a5cff' },
    S: { name: 'Shadow Hound', kind: 'projectile', startup: 15, active: 1, recovery: 22, dmg: 52, hitstun: 22, blockstun: 12,
      kb: 9, proj: { speed: 8, w: 90, h: 55, y: 0, life: 80, hits: 1, kind: 'hound', low: true }, sfx: 'growl' },
    S2: { name: 'Night Owl Rise', kind: 'rising', startup: 6, active: 12, recovery: 22, dmg: 62, hitstun: 30, blockstun: 12,
      kb: 4, launch: 16, rise: 17, invuln: 8, box: { x: 0, y: 90, w: 90, h: 120 }, fx: 'feathers', sfx: 'whoosh' },
    X: { name: 'Ink Abyss', kind: 'melee', startup: 28, active: 44, recovery: 26, dmg: 38, hits: 7, hitInterval: 6,
      invuln: 28, hitstun: 30, blockstun: 10, kb: 4, chip: 0.25, box: { x: -800, y: 0, w: 1600, h: 90 },
      unblockableAir: true, fx: 'abyss', sfx: 'super' },
  },
  {
    id: 'haru', name: 'HARU', title: 'Blossom Brawler',
    blurb: 'Precise energy control turns every punch into an earthquake. Slow, but every hit hurts.',
    style: 'Power', normals: 'power',
    ending: 'She patches up every opponent she flattened, then flattens the referee for fun.',
    stats: { hp: 1060, speed: 0.9, power: 1.12, jump: 0.95 },
    look: { skin: '#f6d6bd', hair: '#ff9ec7', hairStyle: 'bob', top: '#d6273d', top2: '#f4f0e8', bottom: '#3a3238',
      accent: '#f4f0e8', accessory: 'forehead', eye: '#3aaa6a', aura: '#ff9ec7' },
    S: { name: 'Petal Quake', kind: 'slam', startup: 18, active: 6, recovery: 18, dmg: 88, hitstun: 26, blockstun: 16,
      kb: 10, knockdown: true, box: { x: -60, y: 0, w: 290, h: 70 }, fx: 'quake', sfx: 'quake' },
    S2: { name: 'Cherry Upper', kind: 'rising', startup: 6, active: 9, recovery: 22, dmg: 76, hitstun: 30, blockstun: 12,
      kb: 3, launch: 16, rise: 13, invuln: 7, box: { x: 0, y: 90, w: 84, h: 110 }, fx: 'petals', sfx: 'mid' },
    X: { name: 'Blossom Tempest', kind: 'rush', startup: 22, active: 30, recovery: 24, dmg: 40, hits: 6,
      hitInterval: 5, lunge: 8, invuln: 22, heal: 120, hitstun: 26, blockstun: 10, kb: 5, finalLaunch: 14,
      box: { x: -10, y: 50, w: 130, h: 120 }, fx: 'tempest', sfx: 'super' },
  },
  {
    id: 'shuzen', name: 'SHUZEN', title: 'Oni King',
    blurb: 'An ancient horned demon king. Tough, heavy, and cuts at a distance.',
    style: 'Zoner / Power', normals: 'power',
    ending: 'He sits on a throne of broken rooftops and laughs until the red moon sets.',
    stats: { hp: 1100, speed: 0.92, power: 1.06, jump: 0.95 },
    look: { skin: '#efc6a2', hair: '#8a1830', hairStyle: 'undercut', horns: true, top: '#f3eee6', top2: '#2a2026', bottom: '#2a2026',
      accent: '#1a1016', accessory: 'markings', eye: '#e01a3a', aura: '#d0103a' },
    S: { name: 'Rending Gale', kind: 'projectile', startup: 9, active: 1, recovery: 18, dmg: 40, hitstun: 18, blockstun: 10,
      kb: 6, proj: { speed: 15, w: 60, h: 100, y: 60, life: 60, hits: 1, kind: 'slash' }, sfx: 'slash' },
    S2: { name: 'Butcher\'s Arc', kind: 'rush', startup: 14, active: 6, recovery: 22, dmg: 95, lunge: 12, hitstun: 26, blockstun: 16,
      kb: 16, knockdown: true, box: { x: 10, y: 50, w: 120, h: 100 }, fx: 'slash', sfx: 'slash' },
    X: { name: 'Crimson Altar', kind: 'melee', startup: 34, active: 48, recovery: 26, dmg: 36, hits: 9, hitInterval: 5,
      invuln: 34, hitstun: 30, blockstun: 8, kb: 2, chip: 0.3, box: { x: -2000, y: 0, w: 4000, h: 400 },
      fx: 'shrine', sfx: 'super' },
  },
  {
    id: 'karasu', name: 'KARASU', title: 'Crow Illusionist',
    blurb: 'Quiet genius. Fire, crows and illusions no one sees through.',
    style: 'Trickster', normals: 'balanced',
    ending: 'A crow lands on his shoulder. When it flies off, he is already gone.',
    stats: { hp: 950, speed: 1.04, power: 1.04, jump: 1.0 },
    look: { skin: '#f0d0b4', hair: '#15151c', hairStyle: 'long', top: '#1a1a24', top2: '#b01c2c', bottom: '#1a1a24',
      accent: '#9e1a26', accessory: 'cloak', eye: '#ff2a3a', aura: '#ff5a2a' },
    S: { name: 'Great Fireball', kind: 'projectile', startup: 14, active: 1, recovery: 24, dmg: 60, hitstun: 22, blockstun: 12,
      kb: 10, proj: { speed: 8, w: 96, h: 96, y: 70, life: 110, hits: 1, kind: 'fire' }, sfx: 'fire' },
    S2: { name: 'Crow Clone', kind: 'counter', startup: 3, active: 26, recovery: 16, dmg: 74, hitstun: 26, blockstun: 12,
      kb: 12, box: { x: 0, y: 60, w: 110, h: 90 }, fx: 'crows', sfx: 'poof' },
    X: { name: 'Scarlet Dream', kind: 'teleport', startup: 24, active: 30, recovery: 24, dmg: 40, hits: 7, hitInterval: 4,
      invuln: 26, hitstun: 30, blockstun: 10, kb: 3, finalLaunch: 14, chip: 0.2,
      box: { x: -40, y: 30, w: 180, h: 160 }, fx: 'dream', sfx: 'super' },
  },
];

export function normalsFor(def) {
  const prof = NORMALS[def.normals] || NORMALS.balanced;
  const out = {};
  for (const [id, m] of Object.entries(BASE)) {
    const o = prof[id] || {};
    out[id] = { ...m, ...o, box: { ...m.box, ...(o.box || {}) } };
  }
  return out;
}

export function buildMoves(def, { dmgMul = 1 } = {}) {
  const p = def.stats.power * dmgMul;
  const moves = {};
  for (const [id, m] of Object.entries(normalsFor(def))) moves[id] = { ...m, id, dmg: Math.round(m.dmg * p) };
  for (const id of ['S', 'S2', 'X']) {
    const m = def[id];
    moves[id] = { ...m, id, special: true, super: id === 'X', dmg: Math.round(m.dmg * p),
      cancel: m.cancel || (id === 'X' ? [] : ['X']) };
  }
  return moves;
}

export function getFighter(id) {
  return ROSTER.find(r => r.id === id) || ROSTER[0];
}
