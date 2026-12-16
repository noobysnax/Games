// Roster: original fighters inspired by shonen-anime archetypes (no licensed names or art).
// Every fighter shares a base kit (3-hit light chain, heavy, launcher, air attacks) scaled by stats,
// plus two signature specials and a super.

// Move fields (frames at 60 Hz):
//  startup/active/recovery, dmg, hitstun, blockstun, kb (push), launch (vy on hit), knockdown,
//  box {x,y,w,h} relative to fighter feet, x measured forward; hits/hitInterval for multi-hit;
//  lunge (vx while startup+active), invuln (frames from start), cancel: list of move ids,
//  kind: melee|projectile|rush|rising|slam|teleport|counter|strike, proj: projectile params.

const BASE = {
  L1: { name: 'Jab', startup: 4, active: 3, recovery: 8, dmg: 28, hitstun: 15, blockstun: 9, kb: 3,
    box: { x: 10, y: 95, w: 78, h: 34 }, cancel: ['L2', 'H', 'LH', 'S', 'S2', 'X'], sfx: 'light' },
  L2: { name: 'Cross', startup: 5, active: 3, recovery: 9, dmg: 32, hitstun: 16, blockstun: 9, kb: 3,
    box: { x: 10, y: 90, w: 84, h: 36 }, cancel: ['L3', 'H', 'LH', 'S', 'S2', 'X'], sfx: 'light' },
  L3: { name: 'Snap Kick', startup: 6, active: 4, recovery: 14, dmg: 42, hitstun: 20, blockstun: 11, kb: 8,
    box: { x: 10, y: 70, w: 96, h: 44 }, cancel: ['H', 'LH', 'S', 'S2', 'X'], sfx: 'mid' },
  H: { name: 'Heavy Strike', startup: 10, active: 4, recovery: 19, dmg: 78, hitstun: 24, blockstun: 14, kb: 13,
    box: { x: 10, y: 75, w: 112, h: 52 }, cancel: ['S', 'S2', 'X'], sfx: 'heavy' },
  LH: { name: 'Rising Launcher', startup: 9, active: 5, recovery: 22, dmg: 55, hitstun: 30, blockstun: 12, kb: 2,
    launch: 16, box: { x: 0, y: 80, w: 92, h: 110 }, cancel: ['S', 'S2', 'X', 'J'], sfx: 'mid' },
  JL: { name: 'Air Jab', air: true, startup: 4, active: 8, recovery: 6, dmg: 32, hitstun: 16, blockstun: 9, kb: 3,
    box: { x: 5, y: 60, w: 82, h: 44 }, cancel: ['JH', 'S', 'X'], sfx: 'light' },
  JH: { name: 'Falling Kick', air: true, startup: 7, active: 7, recovery: 10, dmg: 58, hitstun: 22, blockstun: 12, kb: 7,
    box: { x: 0, y: 10, w: 96, h: 70 }, cancel: ['S', 'X'], sfx: 'heavy' },
};

export const ROSTER = [
  {
    id: 'kaito', name: 'KAITO', title: 'Whirlwind Ninja',
    blurb: 'Loud, relentless, never gives up. Fills the screen with clones.',
    stats: { hp: 1000, speed: 1.0, power: 1.0, jump: 1.0 },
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
    id: 'sora', name: 'SORA', title: 'Limitless Sorcerer',
    blurb: 'Blindfolded and untouchable. Bends space itself to pull foes in.',
    stats: { hp: 950, speed: 0.95, power: 1.05, jump: 1.0 },
    look: { skin: '#f6dcc4', hair: '#f2f5ff', hairStyle: 'swept', top: '#15161f', top2: '#2a2c3c', bottom: '#15161f',
      accent: '#8fd8ff', accessory: 'blindfold', eye: '#7fe3ff', aura: '#6f8bff' },
    S: { name: 'Lapse: Blue', kind: 'projectile', startup: 14, active: 1, recovery: 22, dmg: 20, hitstun: 20, blockstun: 10,
      kb: -3, proj: { speed: 6.5, w: 70, h: 70, y: 80, life: 90, hits: 4, hitInterval: 7, kind: 'blue', pull: 2.2 },
      sfx: 'charge' },
    S2: { name: 'Infinity', kind: 'counter', startup: 3, active: 30, recovery: 14, dmg: 70, hitstun: 26, blockstun: 12,
      kb: 14, box: { x: 0, y: 60, w: 110, h: 90 }, fx: 'infinity', sfx: 'charge' },
    X: { name: 'Hollow: Purple', kind: 'melee', startup: 30, active: 36, recovery: 30, dmg: 42, hits: 7, hitInterval: 5,
      invuln: 30, hitstun: 30, blockstun: 10, kb: 6, chip: 0.25, box: { x: 30, y: 30, w: 1500, h: 170 },
      fx: 'purple', sfx: 'super' },
  },
  {
    id: 'ryo', name: 'RYO', title: 'Cursed Brawler',
    blurb: 'Freakishly strong fists with a delayed second impact.',
    stats: { hp: 1050, speed: 1.05, power: 1.05, jump: 1.05 },
    look: { skin: '#f0c49c', hair: '#ff8fb1', hairStyle: 'messy', top: '#1c2135', top2: '#c22a3a', bottom: '#1c2135',
      accent: '#c22a3a', accessory: 'hood', eye: '#7a4a2c', aura: '#ff4d6d' },
    S: { name: 'Divergent Fist', kind: 'rush', startup: 10, active: 16, recovery: 16, dmg: 44, hits: 2, hitInterval: 12,
      lunge: 7, hitstun: 24, blockstun: 13, kb: 11, box: { x: 10, y: 85, w: 78, h: 48 }, fx: 'cursed', sfx: 'heavy' },
    S2: { name: 'Rising Fist', kind: 'rising', startup: 5, active: 10, recovery: 22, dmg: 70, hitstun: 30, blockstun: 12,
      kb: 3, launch: 17, rise: 15, invuln: 7, box: { x: 0, y: 90, w: 80, h: 120 }, fx: 'cursed', sfx: 'mid' },
    X: { name: 'Black Flash', kind: 'rush', startup: 18, active: 8, recovery: 26, dmg: 330, lunge: 16, invuln: 18,
      hitstun: 40, blockstun: 16, kb: 22, finalLaunch: 13, chip: 0.2, box: { x: 10, y: 70, w: 100, h: 80 },
      fx: 'blackflash', sfx: 'super' },
  },
  {
    id: 'raiken', name: 'RAIKEN', title: 'Lightning Avenger',
    blurb: 'Cold, fast, precise. Strikes like a thunderclap.',
    stats: { hp: 950, speed: 1.12, power: 1.0, jump: 1.05 },
    look: { skin: '#f3d2b5', hair: '#1a1c2b', hairStyle: 'duck', top: '#d8d6e8', top2: '#4b3a7a', bottom: '#24223a',
      accent: '#6b4fd1', accessory: 'rope', eye: '#d02040', aura: '#9fd6ff' },
    S: { name: 'Thunder Chirp', kind: 'rush', startup: 12, active: 12, recovery: 20, dmg: 30, hits: 3, hitInterval: 4,
      lunge: 14, hitstun: 22, blockstun: 12, kb: 12, box: { x: 10, y: 80, w: 90, h: 50 }, fx: 'lightning', sfx: 'zap' },
    S2: { name: 'Flash Step', kind: 'teleport', startup: 10, active: 4, recovery: 14, dmg: 52, hitstun: 20, blockstun: 10,
      kb: 8, invuln: 10, box: { x: 0, y: 80, w: 100, h: 56 }, fx: 'lightning', sfx: 'zap' },
    X: { name: 'Heaven\'s Kirin', kind: 'strike', startup: 26, active: 1, recovery: 34, dmg: 70, invuln: 26,
      hitstun: 34, blockstun: 12, kb: 6, chip: 0.3,
      proj: { w: 150, h: 600, y: 0, life: 40, delay: 18, hits: 4, hitInterval: 5, kind: 'kirin', track: true },
      fx: 'lightning', sfx: 'super' },
  },
  {
    id: 'megu', name: 'MEGU', title: 'Shadow Summoner',
    blurb: 'Calls beasts out of his own shadow. Controls the ground.',
    stats: { hp: 980, speed: 1.0, power: 0.95, jump: 1.0 },
    look: { skin: '#f1d0b2', hair: '#121420', hairStyle: 'spiky', top: '#141826', top2: '#2d3550', bottom: '#141826',
      accent: '#d9b650', accessory: 'collar', eye: '#3a7a6a', aura: '#3a3f66' },
    S: { name: 'Shadow Hound', kind: 'projectile', startup: 12, active: 1, recovery: 20, dmg: 52, hitstun: 22, blockstun: 12,
      kb: 9, proj: { speed: 10, w: 90, h: 55, y: 0, life: 80, hits: 1, kind: 'hound', low: true }, sfx: 'growl' },
    S2: { name: 'Nue Ascent', kind: 'rising', startup: 6, active: 12, recovery: 22, dmg: 62, hitstun: 30, blockstun: 12,
      kb: 4, launch: 16, rise: 17, invuln: 8, box: { x: 0, y: 90, w: 90, h: 120 }, fx: 'feathers', sfx: 'whoosh' },
    X: { name: 'Shadow Garden', kind: 'melee', startup: 28, active: 44, recovery: 26, dmg: 38, hits: 7, hitInterval: 6,
      invuln: 28, hitstun: 30, blockstun: 10, kb: 4, chip: 0.25, box: { x: -800, y: 0, w: 1600, h: 90 },
      unblockableAir: true, fx: 'shadowgarden', sfx: 'super' },
  },
  {
    id: 'haru', name: 'HARU', title: 'Blossom Brawler',
    blurb: 'Precise chakra control turns every punch into an earthquake.',
    stats: { hp: 1020, speed: 0.95, power: 1.15, jump: 0.95 },
    look: { skin: '#f6d6bd', hair: '#ff9ec7', hairStyle: 'bob', top: '#d6273d', top2: '#f4f0e8', bottom: '#3a3238',
      accent: '#f4f0e8', accessory: 'forehead', eye: '#3aaa6a', aura: '#ff9ec7' },
    S: { name: 'Petal Quake', kind: 'slam', startup: 18, active: 6, recovery: 18, dmg: 88, hitstun: 26, blockstun: 16,
      kb: 10, knockdown: true, box: { x: -60, y: 0, w: 290, h: 70 }, fx: 'quake', sfx: 'quake' },
    S2: { name: 'Cherry Upper', kind: 'rising', startup: 6, active: 9, recovery: 22, dmg: 76, hitstun: 30, blockstun: 12,
      kb: 3, launch: 16, rise: 13, invuln: 7, box: { x: 0, y: 90, w: 84, h: 110 }, fx: 'petals', sfx: 'mid' },
    X: { name: 'Hundred Blossom Seal', kind: 'rush', startup: 22, active: 30, recovery: 24, dmg: 40, hits: 6,
      hitInterval: 5, lunge: 8, invuln: 22, heal: 120, hitstun: 26, blockstun: 10, kb: 5, finalLaunch: 14,
      box: { x: -10, y: 50, w: 130, h: 120 }, fx: 'petals', sfx: 'super' },
  },
  {
    id: 'shuzen', name: 'SHUZEN', title: 'Oni King',
    blurb: 'An ancient demon king wearing a borrowed body. Cuts at a distance.',
    stats: { hp: 1000, speed: 1.0, power: 1.1, jump: 1.0 },
    look: { skin: '#efc6a2', hair: '#ff9bb0', hairStyle: 'undercut', top: '#f3eee6', top2: '#2a2026', bottom: '#2a2026',
      accent: '#1a1016', accessory: 'markings', eye: '#e01a3a', aura: '#d0103a' },
    S: { name: 'Dismantle', kind: 'projectile', startup: 9, active: 1, recovery: 18, dmg: 40, hitstun: 18, blockstun: 10,
      kb: 6, proj: { speed: 15, w: 60, h: 100, y: 60, life: 60, hits: 1, kind: 'slash' }, sfx: 'slash' },
    S2: { name: 'Cleave', kind: 'rush', startup: 14, active: 6, recovery: 22, dmg: 95, lunge: 12, hitstun: 26, blockstun: 16,
      kb: 16, knockdown: true, box: { x: 10, y: 50, w: 120, h: 100 }, fx: 'slash', sfx: 'slash' },
    X: { name: 'Malevolent Shrine', kind: 'melee', startup: 34, active: 48, recovery: 26, dmg: 36, hits: 9, hitInterval: 5,
      invuln: 34, hitstun: 30, blockstun: 8, kb: 2, chip: 0.3, box: { x: -2000, y: 0, w: 4000, h: 400 },
      fx: 'shrine', sfx: 'super' },
  },
  {
    id: 'karasu', name: 'KARASU', title: 'Crow Illusionist',
    blurb: 'Quiet genius. Fire, crows and illusions no one sees through.',
    stats: { hp: 960, speed: 1.02, power: 1.0, jump: 1.0 },
    look: { skin: '#f0d0b4', hair: '#15151c', hairStyle: 'long', top: '#16161e', top2: '#9e1a26', bottom: '#16161e',
      accent: '#9e1a26', accessory: 'cloak', eye: '#ff2a3a', aura: '#ff5a2a' },
    S: { name: 'Great Fireball', kind: 'projectile', startup: 13, active: 1, recovery: 20, dmg: 60, hitstun: 22, blockstun: 12,
      kb: 10, proj: { speed: 8, w: 96, h: 96, y: 70, life: 110, hits: 1, kind: 'fire' }, sfx: 'fire' },
    S2: { name: 'Crow Clone', kind: 'counter', startup: 3, active: 26, recovery: 16, dmg: 74, hitstun: 26, blockstun: 12,
      kb: 12, box: { x: 0, y: 60, w: 110, h: 90 }, fx: 'crows', sfx: 'poof' },
    X: { name: 'Moon Reader', kind: 'teleport', startup: 24, active: 30, recovery: 24, dmg: 40, hits: 7, hitInterval: 4,
      invuln: 26, hitstun: 30, blockstun: 10, kb: 3, finalLaunch: 14, chip: 0.2,
      box: { x: -40, y: 30, w: 180, h: 160 }, fx: 'crows', sfx: 'super' },
  },
];

export function buildMoves(def) {
  const p = def.stats.power;
  const moves = {};
  for (const [id, m] of Object.entries(BASE)) moves[id] = { ...m, id, dmg: Math.round(m.dmg * p) };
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
