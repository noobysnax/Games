// Roster of ten original fighters, their moves, colours and lines. Pure data (no DOM), shared by the sim, AI, UI and 3D.
//
// Story: once a century the Ember Lantern falls from the sky. Whoever holds its last ember gets one wish.
//
// Move fields (frames at 60 Hz):
//  startup/active/recovery, dmg, hitstun, blockstun, kb (push), launch (vy on hit), knockdown, wall (bounces off the wall),
//  guard: 'mid' (default) | 'low' (crouch-block) | 'high' (stand-block),
//  box {x,y,w,h} relative to the feet, x measured forward; hits/hitInterval for multi-hit; lunge (vx while startup+active),
//  invuln (frames from start), armor (hits absorbed), cancel: move ids, blockPenalty: extra recovery when blocked,
//  kind: melee|projectile|rush|rising|slam|teleport|counter|strike|dive|grab, proj: projectile parameters,
//  anim: animation id in gfx/anim.js, fx: effect id in gfx/fx.js.

export const EX_COST = 35;

const BASE = {
  L1: { name: 'Jab', startup: 4, active: 3, recovery: 8, dmg: 28, hitstun: 15, blockstun: 9, kb: 3, anim: 'jab',
    box: { x: 10, y: 95, w: 78, h: 34 }, cancel: ['L2', 'H', 'LH', 'S', 'S2', 'X'] },
  L2: { name: 'Cross', startup: 5, active: 3, recovery: 9, dmg: 32, hitstun: 16, blockstun: 9, kb: 3, blockPenalty: 2, anim: 'cross',
    box: { x: 10, y: 90, w: 84, h: 36 }, cancel: ['L3', 'H', 'LH', 'S', 'S2', 'X'] },
  L3: { name: 'Snap Kick', startup: 6, active: 4, recovery: 14, dmg: 42, hitstun: 20, blockstun: 11, kb: 8, blockPenalty: 9, anim: 'kick',
    box: { x: 10, y: 70, w: 96, h: 44 }, cancel: ['H', 'LH', 'S', 'S2', 'X'] },
  CL: { name: 'Shin Tap', startup: 5, active: 3, recovery: 10, dmg: 26, hitstun: 15, blockstun: 9, kb: 3, blockPenalty: 2, guard: 'low',
    anim: 'lowkick', low: true, box: { x: 10, y: 0, w: 86, h: 40 }, cancel: ['L2', 'H', 'LH', 'S', 'S2', 'X'] },
  H: { name: 'Heavy Strike', startup: 10, active: 4, recovery: 19, dmg: 78, hitstun: 24, blockstun: 14, kb: 13, blockPenalty: 10, wall: true,
    anim: 'heavy', box: { x: 10, y: 75, w: 112, h: 52 }, cancel: ['S', 'S2', 'X'] },
  LH: { name: 'Rising Launcher', startup: 9, active: 5, recovery: 22, dmg: 55, hitstun: 30, blockstun: 12, kb: 2, blockPenalty: 8, anim: 'launcher',
    launch: 16, box: { x: 0, y: 80, w: 92, h: 110 }, cancel: ['S', 'S2', 'X', 'J'] },
  JL: { name: 'Air Jab', air: true, startup: 4, active: 8, recovery: 6, dmg: 32, hitstun: 16, blockstun: 9, kb: 3, guard: 'high', anim: 'airjab',
    box: { x: 5, y: 60, w: 82, h: 44 }, cancel: ['JH', 'S'] },
  JH: { name: 'Falling Kick', air: true, startup: 7, active: 7, recovery: 10, dmg: 58, hitstun: 22, blockstun: 12, kb: 7, guard: 'high', anim: 'airkick',
    box: { x: 0, y: 10, w: 96, h: 70 }, cancel: ['S'] },
};

// Every fighter has a full set of their own normals. Box changes merge into the base box.
const N = {
  juno: {
    L1: { name: 'Post Jab' }, L2: { name: 'Express Cross' }, L3: { name: 'Return to Sender', anim: 'spinkick' },
    H: { name: 'Doorknocker', anim: 'sidekick' }, LH: { name: 'Air Mail', anim: 'flipkick' }, CL: { name: 'Kerb Hop' },
    JL: { name: 'Satchel Swat' }, JH: { name: 'Rooftop Drop' },
  },
  orrel: {
    L1: { name: 'Staff Prod', startup: 5, recovery: 9, dmg: 24, anim: 'thrust', box: { w: 86 } },
    L2: { name: 'Measured Turn', startup: 6, dmg: 29, anim: 'staffswing', box: { w: 108 } },
    L3: { name: 'Pendulum', startup: 7, recovery: 15, dmg: 40, guard: 'low', anim: 'staffsweep', box: { w: 122, y: 10, h: 60 } },
    CL: { name: 'Low Reading', startup: 6, dmg: 23, anim: 'lowthrust', box: { w: 86 } },
    H: { name: 'Long Division', startup: 12, recovery: 22, dmg: 72, anim: 'staffheavy', box: { w: 152, h: 46, y: 85 } },
    LH: { name: 'Ascendant', startup: 10, dmg: 50, anim: 'staffrise', box: { w: 106 } },
    JL: { name: 'Air Prod', anim: 'airthrust', box: { w: 98 } }, JH: { name: 'Falling Arc', anim: 'airslash', box: { w: 118 } },
  },
  bram: {
    L1: { name: 'Rivet', startup: 4, recovery: 8, dmg: 28, box: { w: 74 } }, L2: { name: 'Hook Rivet', dmg: 34, anim: 'hook', box: { w: 78 } },
    L3: { name: 'Gut Stoker', startup: 7, recovery: 14, dmg: 45, anim: 'bodyblow', lunge: 3, box: { w: 84 } },
    CL: { name: 'Toe Scorch', dmg: 28 },
    H: { name: 'Anvil Hook', startup: 11, recovery: 20, dmg: 88, lunge: 4, anim: 'haymaker', box: { w: 100, h: 60 } },
    LH: { name: 'Chimney', startup: 9, dmg: 58, anim: 'uppercut', box: { w: 84 } },
    JL: { name: 'Air Rivet' }, JH: { name: 'Hammerfall', dmg: 64, anim: 'airsmash' },
  },
  vesper: {
    L1: { name: 'Point', startup: 3, recovery: 8, dmg: 22, anim: 'thrust', box: { w: 84 } },
    L2: { name: 'Counterpoint', startup: 4, dmg: 26, anim: 'slash', box: { w: 92 } },
    L3: { name: 'Flourish', startup: 5, recovery: 14, dmg: 36, anim: 'spinslash', lunge: 3, box: { w: 98 } },
    CL: { name: 'Ankle Prick', startup: 4, dmg: 22, anim: 'lowthrust', box: { w: 86 } },
    H: { name: 'Lunge', startup: 9, recovery: 19, dmg: 64, lunge: 6, anim: 'lunge', box: { w: 118, h: 40, y: 88 } },
    LH: { name: 'Open Umbrella', startup: 8, dmg: 48, anim: 'slashup', box: { w: 86 } },
    JL: { name: 'Drizzle', anim: 'airthrust' }, JH: { name: 'Downpour', dmg: 52, anim: 'airslash', box: { w: 104 } },
  },
  moss: {
    L1: { name: 'Twig', startup: 5, recovery: 9, dmg: 25, anim: 'claw', box: { w: 84 } },
    L2: { name: 'Branch', startup: 6, dmg: 30, anim: 'claw2', box: { w: 100 } },
    L3: { name: 'Root Sweep', startup: 8, recovery: 15, dmg: 40, guard: 'low', anim: 'sweep', box: { w: 118, y: 0, h: 50 } },
    CL: { name: 'Nettle', startup: 6, dmg: 24, box: { w: 86 } },
    H: { name: 'Antler Rush', startup: 12, recovery: 21, dmg: 76, lunge: 5, anim: 'headbutt', box: { w: 116, h: 60, y: 60 } },
    LH: { name: 'Sapling', startup: 10, dmg: 52, anim: 'clawrise', box: { w: 100 } },
    JL: { name: 'Leaf Cut', anim: 'airclaw' }, JH: { name: 'Falling Log', anim: 'airsmash' },
  },
  halla: {
    L1: { name: 'Elbow Light', startup: 5, recovery: 9, dmg: 33, anim: 'elbow', box: { w: 84 } },
    L2: { name: 'Lamp Swing', startup: 7, dmg: 38, anim: 'maulswing', box: { w: 104 } },
    L3: { name: 'Boot the Door', startup: 8, recovery: 16, dmg: 50, kb: 10, anim: 'kick', box: { w: 100 } },
    CL: { name: 'Harbour Boot', startup: 6, dmg: 30 },
    H: { name: 'Beacon Breaker', startup: 14, active: 5, recovery: 23, dmg: 100, kb: 16, blockstun: 16, anim: 'maulheavy', box: { w: 138, h: 80, y: 40 } },
    LH: { name: 'High Beam', startup: 11, recovery: 24, dmg: 66, anim: 'maulrise', box: { w: 104 } },
    JL: { name: 'Gull Knee', anim: 'airknee', dmg: 36 }, JH: { name: 'Lampfall', startup: 9, dmg: 68, anim: 'airsmash', box: { w: 112 } },
  },
  ashgar: {
    L1: { name: 'Backhand', startup: 5, recovery: 9, dmg: 33, anim: 'backhand', box: { w: 84 } },
    L2: { name: 'Decree', startup: 6, dmg: 38, anim: 'claw2', box: { w: 96 } },
    L3: { name: 'Trample', startup: 8, recovery: 16, dmg: 50, kb: 10, anim: 'stomp', box: { w: 100 } },
    CL: { name: 'Kneel', startup: 6, dmg: 30, anim: 'lowkick' },
    H: { name: 'Sentence', startup: 13, active: 5, recovery: 22, dmg: 96, kb: 16, blockstun: 16, anim: 'greatslash', box: { w: 140, h: 70, y: 60 } },
    LH: { name: 'Exile', startup: 11, recovery: 24, dmg: 64, anim: 'slashup', box: { w: 104 } },
    JL: { name: 'Edict', anim: 'airclaw' }, JH: { name: 'Guillotine', dmg: 64, anim: 'airslash', box: { w: 112 } },
  },
  lumen: {
    L1: { name: 'Pick a Card', dmg: 26, anim: 'cardflick', box: { w: 80 } }, L2: { name: 'Cane Rap', anim: 'slash', box: { w: 92 } },
    L3: { name: 'Curtsy Kick', anim: 'spinkick' }, CL: { name: 'Trapdoor Tap', anim: 'lowkick' },
    H: { name: 'Cane Finish', startup: 11, dmg: 74, anim: 'staffheavy', box: { w: 124 } },
    LH: { name: 'Hat Trick', startup: 9, dmg: 52, anim: 'flipkick' },
    JL: { name: 'Sleeve Trick', anim: 'airjab' }, JH: { name: 'Dramatic Entrance', anim: 'airkick' },
  },
  dune: {
    L1: { name: 'Glint', startup: 4, recovery: 9, dmg: 23, anim: 'dualslash1', box: { w: 74 } },
    L2: { name: 'Glimmer', startup: 4, dmg: 27, anim: 'dualslash2', box: { w: 86 } },
    L3: { name: 'Heel Turn', startup: 5, recovery: 13, dmg: 38, anim: 'spinkick', lunge: 2, box: { w: 94 } },
    CL: { name: 'Sand Slide', startup: 6, dmg: 28, anim: 'slide', lunge: 5, box: { w: 90 } },
    H: { name: 'Twin Sunder', startup: 9, recovery: 18, dmg: 70, lunge: 3, anim: 'dualheavy', box: { w: 106 } },
    LH: { name: 'Dune Flip', startup: 8, dmg: 50, anim: 'flipkick' },
    JL: { name: 'Air Glint', anim: 'airspin' }, JH: { name: 'Sunset Heel', anim: 'airkick' },
  },
  gantry: {
    L1: { name: 'Servo Palm', startup: 5, recovery: 9, dmg: 35, anim: 'palm', box: { w: 84 } },
    L2: { name: 'Swing Arm', startup: 7, dmg: 40, anim: 'backhand', box: { w: 96 } },
    L3: { name: 'Shunt', startup: 9, recovery: 17, dmg: 52, kb: 11, anim: 'shoulder', lunge: 4, box: { w: 90, h: 70 } },
    CL: { name: 'Buffer Stop', startup: 7, dmg: 32 },
    H: { name: 'Wrecking Ball', startup: 15, active: 5, recovery: 24, dmg: 104, kb: 18, blockstun: 16, armor: 1, anim: 'haymaker', box: { w: 126, h: 70 } },
    LH: { name: 'Hoist', startup: 12, recovery: 24, dmg: 68, anim: 'uppercut', box: { w: 96 } },
    JL: { name: 'Loose Bolt', dmg: 36 }, JH: { name: 'Deadweight', startup: 9, dmg: 70, anim: 'bodyslam', box: { x: -40, w: 120 } },
  },
};

export const ROSTER = [
  {
    id: 'juno', name: 'JUNO', title: 'Kite Courier', style: 'All-rounder', home: 0, voice: { f: 300, t: 'bright' },
    blurb: 'Delivers anything, anywhere, usually through a window. Rides the wind and keeps the pressure on.',
    ending: 'Juno wishes for one day with no deliveries. By noon she is bored, and the whole city hears her laughing on the wind.',
    before: ['Package for you. It is a kick.', 'I have nine stops after this one.', 'Wind is up. Try to keep up!'], win: ['Signed, sealed, floored.', 'Please rate your delivery!'],
    stats: { hp: 1020, speed: 1.1, power: 1.116, jump: 1.06 },
    S: { name: 'Slipstream', kind: 'rush', startup: 12, active: 14, recovery: 18, dmg: 34, hits: 3, hitInterval: 5, anim: 'spiral',
      lunge: 9, hitstun: 22, blockstun: 12, kb: 12, box: { x: 10, y: 75, w: 80, h: 60 }, fx: 'wind' },
    S2: { name: 'Kite Swap', kind: 'teleport', startup: 14, active: 5, recovery: 16, dmg: 60, hitstun: 22, blockstun: 12, anim: 'sidekick',
      kb: 9, invuln: 14, box: { x: 0, y: 70, w: 100, h: 60 }, fx: 'wind' },
    S3: { name: 'Tailwind Axe', kind: 'rush', startup: 20, active: 5, recovery: 18, dmg: 72, lunge: 7, hitstun: 24, blockstun: 13, anim: 'axekick',
      kb: 6, guard: 'high', knockdown: true, box: { x: 10, y: 20, w: 90, h: 120 }, fx: 'wind' },
    JS: { name: 'Kite Dive', kind: 'dive', air: true, startup: 8, active: 40, recovery: 10, dmg: 58, dive: [10, -11], hitstun: 22, blockstun: 12, anim: 'divekick',
      kb: 7, guard: 'high', box: { x: -10, y: 0, w: 80, h: 70 }, fx: 'wind' },
    X: { name: 'Thousand Kites', kind: 'rush', startup: 10, active: 40, recovery: 22, dmg: 34, hits: 9, hitInterval: 4, anim: 'barrage',
      lunge: 10, invuln: 14, hitstun: 26, blockstun: 10, kb: 4, finalLaunch: 15, box: { x: -10, y: 40, w: 130, h: 140 }, fx: 'kites' },
  },
  {
    id: 'orrel', name: 'ORREL', title: 'Clockwork Astronomer', style: 'Zoner', home: 1, voice: { f: 120, t: 'calm' },
    blurb: 'Charts the sky with a brass staff and drops small pieces of it on people. Best kept at arm\'s length.',
    ending: 'Orrel wishes to know what is beyond the last star. The answer takes them eleven years to write down, and they smile the whole time.',
    before: ['You are four minutes late.', 'The stars suggest you duck.', 'Hold still. I am measuring.'], win: ['Precisely as predicted.', 'A small error, corrected.'],
    stats: { hp: 975, speed: 0.97, power: 1.152, jump: 1.0 },
    S: { name: 'Orbit Stone', kind: 'projectile', startup: 14, active: 1, recovery: 22, dmg: 20, hitstun: 20, blockstun: 10, anim: 'cast',
      kb: -3, proj: { speed: 6.5, w: 70, h: 70, y: 80, life: 90, hits: 4, hitInterval: 7, kind: 'orbit', pull: 2.2 }, fx: 'star' },
    S2: { name: 'Eclipse Guard', kind: 'counter', startup: 3, active: 30, recovery: 14, dmg: 72, hitstun: 26, blockstun: 12, anim: 'counter',
      kb: 14, box: { x: 0, y: 60, w: 130, h: 90 }, fx: 'eclipse' },
    S3: { name: 'Meridian Sweep', kind: 'melee', startup: 13, active: 5, recovery: 22, dmg: 62, hitstun: 24, blockstun: 13, anim: 'staffsweep',
      kb: 5, guard: 'low', knockdown: true, box: { x: 10, y: 0, w: 170, h: 46 }, fx: 'star' },
    JS: { name: 'Falling Star', kind: 'projectile', air: true, startup: 9, active: 1, recovery: 18, dmg: 46, hitstun: 20, blockstun: 11, anim: 'aircast',
      kb: 5, guard: 'high', proj: { speed: 7, vy: -6.5, w: 50, h: 50, air: true, life: 70, hits: 1, kind: 'star' }, fx: 'star' },
    X: { name: 'Zenith Beam', kind: 'melee', startup: 30, active: 36, recovery: 30, dmg: 42, hits: 7, hitInterval: 5, anim: 'beam',
      invuln: 30, hitstun: 30, blockstun: 10, kb: 6, chip: 0.25, box: { x: 30, y: 30, w: 1500, h: 170 }, fx: 'beam' },
  },
  {
    id: 'bram', name: 'BRAM', title: 'Furnace Boxer', style: 'Brawler', home: 2, voice: { f: 95, t: 'rough' },
    blurb: 'A foundry stoker with two lit furnaces for fists. Every punch has a second, hotter one behind it.',
    ending: 'Bram wishes the foundry would never go cold. It has not since, and there is soup on the stove for anyone who knocks.',
    before: ['Mind the hands. They are hot.', 'I start work at six. Be quick.', 'You look cold. I can fix that.'], win: ['Good scrap. Soup?', 'Well done. Medium, actually.'],
    stats: { hp: 1070, speed: 1.05, power: 1.098, jump: 1.02 },
    S: { name: 'Piston Rush', kind: 'rush', startup: 10, active: 16, recovery: 16, dmg: 44, hits: 2, hitInterval: 12, anim: 'piston',
      lunge: 7, hitstun: 24, blockstun: 13, kb: 11, box: { x: 10, y: 80, w: 84, h: 54 }, fx: 'fire' },
    S2: { name: 'Steam Riser', kind: 'rising', startup: 5, active: 10, recovery: 22, dmg: 68, hitstun: 30, blockstun: 12, anim: 'uppercutjump',
      kb: 3, launch: 17, rise: 15, invuln: 7, box: { x: 0, y: 90, w: 84, h: 120 }, fx: 'steam' },
    S3: { name: 'Bellows Smash', kind: 'slam', startup: 21, active: 5, recovery: 19, dmg: 80, hitstun: 26, blockstun: 17, anim: 'smash',
      kb: 8, guard: 'high', guardDmg: 26, knockdown: true, lunge: 4, box: { x: 0, y: 0, w: 130, h: 140 }, fx: 'fire' },
    JS: { name: 'Cannonball', kind: 'dive', air: true, startup: 9, active: 40, recovery: 14, dmg: 64, dive: [8, -13], hitstun: 24, blockstun: 13, anim: 'cannonball',
      kb: 8, guard: 'high', box: { x: -30, y: 0, w: 90, h: 80 }, fx: 'fire' },
    X: { name: 'Meltdown', kind: 'rush', startup: 18, active: 8, recovery: 26, dmg: 330, lunge: 16, invuln: 18, anim: 'haymaker',
      hitstun: 40, blockstun: 16, kb: 22, finalLaunch: 13, chip: 0.2, wall: true, box: { x: 10, y: 60, w: 104, h: 90 }, fx: 'meltdown' },
  },
  {
    id: 'vesper', name: 'VESPER', title: 'Rainline Fencer', style: 'Speed', home: 3, voice: { f: 230, t: 'cool' },
    blurb: 'Rides the last night train with a rapier hidden in an umbrella. Lightning fast, and light enough to break.',
    ending: 'Vesper wishes for one clear night. The rain stops, the platform empties, and at last someone steps off the train.',
    before: ['Stand behind the yellow line.', 'This will take one stop.', 'You forgot your umbrella.'], win: ['Mind the gap.', 'End of the line.'],
    stats: { hp: 910, speed: 1.16, power: 1.135, jump: 1.08 },
    S: { name: 'Needle Rain', kind: 'rush', startup: 12, active: 14, recovery: 19, dmg: 25, hits: 4, hitInterval: 4, anim: 'flurry',
      lunge: 12, hitstun: 22, blockstun: 12, kb: 11, box: { x: 10, y: 80, w: 104, h: 50 }, fx: 'rain' },
    S2: { name: 'Puddle Step', kind: 'teleport', startup: 10, active: 4, recovery: 14, dmg: 52, hitstun: 20, blockstun: 10, anim: 'spinslash',
      kb: 8, invuln: 10, box: { x: 0, y: 80, w: 100, h: 56 }, fx: 'rain' },
    S3: { name: 'Parasol Spin', kind: 'melee', startup: 9, active: 20, recovery: 15, dmg: 18, hits: 4, hitInterval: 5, clears: true, anim: 'parasol',
      hitstun: 20, blockstun: 11, kb: 5, box: { x: 10, y: 40, w: 96, h: 110 }, fx: 'rain' },
    JS: { name: 'Sleet Lance', kind: 'dive', air: true, startup: 7, active: 40, recovery: 11, dmg: 56, dive: [13, -10], hitstun: 21, blockstun: 11, anim: 'divelance',
      kb: 6, guard: 'high', box: { x: 0, y: 0, w: 96, h: 70 }, fx: 'rain' },
    X: { name: 'Cloudburst', kind: 'strike', startup: 26, active: 1, recovery: 34, dmg: 74, invuln: 26, hitstun: 34, blockstun: 12, kb: 6, chip: 0.3, anim: 'skycast',
      proj: { w: 150, h: 600, y: 0, life: 40, delay: 18, hits: 4, hitInterval: 5, kind: 'bolt', track: true }, fx: 'storm' },
  },
  {
    id: 'moss', name: 'MOSS', title: 'Elderwood Warden', style: 'Trapper', home: 4, voice: { f: 80, t: 'wood' },
    blurb: 'Nobody has seen who is under the antlered mask. The forest does the talking, and it holds grudges.',
    ending: 'Moss wishes for nothing. They plant the ember instead, and by spring there is a tree that glows all winter.',
    before: ['...the roots remember you.', '...tread softly.', '...it is pruning season.'], win: ['...good compost.', '...hush now.'],
    stats: { hp: 1030, speed: 0.99, power: 1.106, jump: 1.0 },
    S: { name: 'Thorn Hare', kind: 'projectile', startup: 15, active: 1, recovery: 22, dmg: 52, hitstun: 22, blockstun: 12, anim: 'groundcast',
      kb: 9, guard: 'low', proj: { speed: 8, w: 90, h: 55, y: 0, life: 80, hits: 1, kind: 'hare', low: true }, fx: 'leaf' },
    S2: { name: 'Briar Rise', kind: 'rising', startup: 6, active: 12, recovery: 22, dmg: 62, hitstun: 30, blockstun: 12, anim: 'clawjump',
      kb: 4, launch: 16, rise: 17, invuln: 8, box: { x: 0, y: 90, w: 90, h: 120 }, fx: 'leaf' },
    S3: { name: 'Snare Seed', kind: 'projectile', startup: 14, active: 1, recovery: 18, dmg: 46, hitstun: 34, blockstun: 14, anim: 'groundcast',
      kb: 0, guard: 'low', launch: 11, proj: { speed: 0, ahead: 190, w: 80, h: 50, y: 0, life: 420, delay: 34, hits: 1, kind: 'seed' }, fx: 'leaf' },
    JS: { name: 'Spore Drop', kind: 'projectile', air: true, startup: 8, active: 1, recovery: 16, dmg: 44, hitstun: 22, blockstun: 11, anim: 'aircast',
      kb: 4, guard: 'high', proj: { speed: 2.5, vy: -7, w: 60, h: 60, air: true, life: 70, hits: 1, kind: 'spore' }, fx: 'leaf' },
    X: { name: 'Overgrowth', kind: 'melee', startup: 28, active: 44, recovery: 26, dmg: 38, hits: 7, hitInterval: 6, anim: 'groundsuper',
      invuln: 28, hitstun: 30, blockstun: 10, kb: 4, chip: 0.25, box: { x: -800, y: 0, w: 1600, h: 90 }, unblockableAir: true, fx: 'overgrowth' },
  },
  {
    id: 'halla', name: 'HALLA', title: 'Lighthouse Keeper', style: 'Power', home: 5, voice: { f: 190, t: 'strong' },
    blurb: 'Tore the lamp off her own lighthouse and swings it like a maul. Slow, steady, and very hard to argue with.',
    ending: 'Halla wishes every ship home. The harbour is so full that night you could walk across it, deck to deck.',
    before: ['Storm coming. That is me.', 'Rocks ahead, little boat.', 'Lights on. Eyes up.'], win: ['Safe harbour. For me.', 'Down you go. Mind the tide.'],
    stats: { hp: 1055, speed: 0.9, power: 0.977, jump: 0.95 },
    S: { name: 'Lantern Drop', kind: 'slam', startup: 18, active: 6, recovery: 18, dmg: 88, hitstun: 26, blockstun: 16, anim: 'maulslam',
      kb: 10, knockdown: true, box: { x: -60, y: 0, w: 290, h: 70 }, fx: 'wave' },
    S2: { name: 'Breaker', kind: 'rising', startup: 6, active: 9, recovery: 22, dmg: 76, hitstun: 30, blockstun: 12, anim: 'mauljump',
      kb: 3, launch: 16, rise: 13, invuln: 7, box: { x: 0, y: 90, w: 90, h: 110 }, fx: 'wave' },
    S3: { name: 'Tow Line', kind: 'melee', startup: 16, active: 5, recovery: 22, dmg: 48, hitstun: 30, blockstun: 12, anim: 'towline',
      kb: 0, pull: 17, box: { x: 40, y: 70, w: 330, h: 50 }, fx: 'chain' },
    JS: { name: 'Depth Charge', kind: 'dive', air: true, startup: 11, active: 40, recovery: 16, dmg: 74, dive: [4, -15], hitstun: 26, blockstun: 14, anim: 'airsmash',
      kb: 9, guard: 'high', knockdown: true, box: { x: -20, y: 0, w: 110, h: 80 }, fx: 'wave' },
    X: { name: 'Maelstrom', kind: 'rush', startup: 22, active: 30, recovery: 24, dmg: 42, hits: 6, hitInterval: 5, lunge: 8, invuln: 22, heal: 100, anim: 'maulspin',
      hitstun: 26, blockstun: 10, kb: 5, finalLaunch: 14, box: { x: -10, y: 50, w: 140, h: 120 }, fx: 'maelstrom' },
  },
  {
    id: 'lumen', name: 'LUMEN', title: 'Midnight Conjurer', style: 'Trickster', home: 6, voice: { f: 170, t: 'sly' },
    blurb: 'Stage magician, card cheat, impeccable tailoring. What you just hit was not there.',
    ending: 'Lumen wishes for a trick nobody can explain, then vanishes mid-bow. The audience is still clapping.',
    before: ['Nothing up my sleeve. Look closer.', 'I need a volunteer. You will do.', 'Watch the hat. Not the hand.'], win: ['And for my next trick: leaving.', 'Thank you, you have been terrible.'],
    stats: { hp: 1000, speed: 1.04, power: 1.088, jump: 1.0 },
    S: { name: 'Card Comet', kind: 'projectile', startup: 14, active: 1, recovery: 24, dmg: 60, hitstun: 22, blockstun: 12, anim: 'cardthrow',
      kb: 10, proj: { speed: 8, w: 90, h: 80, y: 74, life: 110, hits: 1, kind: 'card' }, fx: 'magic' },
    S2: { name: 'Vanishing Act', kind: 'counter', startup: 3, active: 26, recovery: 16, dmg: 74, hitstun: 26, blockstun: 12, anim: 'counter',
      kb: 12, box: { x: 0, y: 60, w: 120, h: 90 }, fx: 'magic' },
    S3: { name: 'False Bottom', kind: 'teleport', startup: 16, active: 5, recovery: 17, dmg: 54, hitstun: 22, blockstun: 11, anim: 'spinkick',
      kb: 8, invuln: 15, box: { x: 0, y: 50, w: 104, h: 80 }, fx: 'magic' },
    JS: { name: 'Card Rain', kind: 'projectile', air: true, startup: 9, active: 1, recovery: 18, dmg: 26, hitstun: 20, blockstun: 10, anim: 'aircast',
      kb: 3, guard: 'high', proj: { speed: 6, vy: -7, count: 3, spread: 2.6, w: 42, h: 42, air: true, life: 60, hits: 1, kind: 'cardlet' }, fx: 'magic' },
    X: { name: 'Grand Finale', kind: 'teleport', startup: 24, active: 30, recovery: 24, dmg: 40, hits: 7, hitInterval: 4, anim: 'finale',
      invuln: 26, hitstun: 30, blockstun: 10, kb: 3, finalLaunch: 14, chip: 0.2, box: { x: -40, y: 30, w: 180, h: 160 }, fx: 'finale' },
  },
  {
    id: 'dune', name: 'DUNE', title: 'Glass Dancer', style: 'Aerial', home: 7, voice: { f: 260, t: 'warm' },
    blurb: 'Dances on the glass sea with a blade in each hand. Rarely on the ground, never in the same place twice.',
    ending: 'Dune wishes for rain on the glass sea. For one evening the whole desert rings like a bell.',
    before: ['Do you hear the sand humming?', 'Shall we dance?', 'Careful. I shatter things.'], win: ['Lovely footwork. Until the end.', 'One more song?'],
    stats: { hp: 1080, speed: 1.14, power: 1.171, jump: 1.16 },
    S: { name: 'Mirage Waltz', kind: 'rush', startup: 11, active: 16, recovery: 18, dmg: 26, hits: 4, hitInterval: 4, lunge: 9, anim: 'dualspin',
      hitstun: 22, blockstun: 12, kb: 10, box: { x: 0, y: 60, w: 92, h: 80 }, fx: 'glass' },
    S2: { name: 'Dust Devil', kind: 'rising', startup: 6, active: 14, recovery: 22, dmg: 25, hits: 3, hitInterval: 4, hitstun: 30, blockstun: 11, anim: 'dualjump',
      kb: 3, launch: 14, rise: 17, invuln: 8, box: { x: -20, y: 40, w: 110, h: 150 }, fx: 'sand' },
    S3: { name: 'Glass Shard', kind: 'projectile', startup: 12, active: 1, recovery: 20, dmg: 42, hitstun: 19, blockstun: 10, anim: 'cardthrow',
      kb: 6, proj: { speed: 13, w: 60, h: 40, y: 84, life: 32, hits: 1, kind: 'shard' }, fx: 'glass' },
    JS: { name: 'Comet Heel', kind: 'dive', air: true, startup: 6, active: 40, recovery: 9, dmg: 54, dive: [11, -12], hitstun: 22, blockstun: 11, anim: 'divekick',
      kb: 6, guard: 'high', box: { x: -10, y: 0, w: 84, h: 70 }, fx: 'sand' },
    X: { name: 'Shatterstorm', kind: 'rush', startup: 14, active: 40, recovery: 24, dmg: 35, hits: 9, hitInterval: 4, lunge: 9, invuln: 16, anim: 'dualbarrage',
      hitstun: 26, blockstun: 10, kb: 4, finalLaunch: 15, box: { x: -20, y: 30, w: 140, h: 150 }, fx: 'shatter' },
  },
  {
    id: 'gantry', name: 'GANTRY', title: 'Runaway Dock Crane', style: 'Grappler', home: 8, voice: { f: 65, t: 'robot' },
    blurb: 'A cargo automaton that walked off the job. Slow to arrive. Blocking will not help you when it does.',
    ending: 'GANTRY wishes for a holiday. It stands on a beach for nine days, holding a very small ice cream.',
    before: ['LOAD DETECTED.', 'THIS UNIT IS ON BREAK.', 'PLEASE REMAIN PALLET-SHAPED.'], win: ['CARGO SECURED.', 'BREAK RESUMED.'],
    stats: { hp: 1085, speed: 0.87, power: 0.782, jump: 0.92 },
    S: { name: 'Crane Clamp', kind: 'grab', startup: 11, active: 4, recovery: 38, dmg: 128, range: 118, hitstun: 20, blockstun: 10, kb: 6, lunge: 3, anim: 'grab', fx: 'metal' },
    S2: { name: 'Ballast Lift', kind: 'rising', startup: 7, active: 10, recovery: 24, dmg: 78, hitstun: 30, blockstun: 13, anim: 'uppercutjump',
      kb: 3, launch: 16, rise: 12, invuln: 8, box: { x: -10, y: 80, w: 100, h: 130 }, fx: 'steam' },
    S3: { name: 'Freight Charge', kind: 'rush', startup: 15, active: 18, recovery: 22, dmg: 78, lunge: 9, armor: 1, hitstun: 26, blockstun: 15, anim: 'shoulder',
      kb: 15, wall: true, box: { x: 0, y: 40, w: 96, h: 100 }, fx: 'metal' },
    JS: { name: 'Drop Hammer', kind: 'dive', air: true, startup: 12, active: 40, recovery: 18, dmg: 80, dive: [2, -17], hitstun: 26, blockstun: 15, anim: 'bodyslam',
      kb: 9, guard: 'high', knockdown: true, quake: true, box: { x: -60, y: 0, w: 130, h: 80 }, fx: 'metal' },
    X: { name: 'Full Load', kind: 'grab', startup: 12, active: 14, recovery: 34, dmg: 330, range: 190, lunge: 12, invuln: 20, hitstun: 30, blockstun: 10, kb: 8, anim: 'grab', fx: 'fullload' },
  },
  {
    id: 'ashgar', name: 'ASHGAR', title: 'The Ash Regent', style: 'Zoner / Power', home: 9, voice: { f: 72, t: 'deep' }, bossOf: true,
    blurb: 'Won the Ember a century ago and never let go. The crown burned into the skull. The skull does not mind.',
    ending: 'Ashgar wins again, and wishes, again, for one more century. The throne room is very quiet.',
    before: ['Another moth.', 'Kneel. It is warmer down here.', 'I have been bored since the last comet.'], win: ['Ash. All of it.', 'Next century, perhaps.'],
    stats: { hp: 1020, speed: 0.92, power: 0.973, jump: 0.95 },
    S: { name: 'Cinder Arc', kind: 'projectile', startup: 9, active: 1, recovery: 19, dmg: 40, hitstun: 18, blockstun: 10, anim: 'greatslash',
      kb: 6, proj: { speed: 14, w: 60, h: 100, y: 60, life: 60, hits: 1, kind: 'arc' }, fx: 'ember' },
    S2: { name: 'Regent\'s Toll', kind: 'rush', startup: 14, active: 6, recovery: 22, dmg: 92, lunge: 12, hitstun: 26, blockstun: 16, anim: 'greatchop',
      kb: 16, knockdown: true, wall: true, box: { x: 10, y: 50, w: 124, h: 100 }, fx: 'ember' },
    S3: { name: 'Ash Step', kind: 'teleport', startup: 17, active: 5, recovery: 20, dmg: 66, hitstun: 24, blockstun: 13, anim: 'greatslash',
      kb: 8, invuln: 14, box: { x: 0, y: 50, w: 120, h: 90 }, fx: 'ember' },
    JS: { name: 'Falling Crown', kind: 'dive', air: true, startup: 11, active: 40, recovery: 16, dmg: 70, dive: [6, -14], hitstun: 25, blockstun: 14, anim: 'airslash',
      kb: 9, guard: 'high', knockdown: true, box: { x: -20, y: 0, w: 110, h: 80 }, fx: 'ember' },
    X: { name: 'Last Ember', kind: 'melee', startup: 34, active: 48, recovery: 26, dmg: 36, hits: 9, hitInterval: 5, anim: 'skycast',
      invuln: 34, hitstun: 30, blockstun: 8, kb: 2, chip: 0.3, box: { x: -2000, y: 0, w: 4000, h: 400 }, fx: 'lastember' },
  },
];
for (const d of ROSTER) d.N = N[d.id];

export const BOSS = 'ashgar';
// ids used by saves from earlier versions of the game
export const OLD_IDS = { kaito: 'juno', sora: 'orrel', ryo: 'bram', raiken: 'vesper', tobari: 'moss', haru: 'halla', shuzen: 'ashgar', karasu: 'lumen' };

export function normalsFor(def) {
  const out = {};
  for (const [id, m] of Object.entries(BASE)) {
    const o = def.N[id] || {};
    out[id] = { ...m, ...o, box: { ...m.box, ...(o.box || {}) } };
  }
  return out;
}

// EX versions: faster, stronger, harder to stop. Cost EX_COST meter.
function exMove(m, id) {
  const e = { ...m, id, ex: true, startup: m.kind === 'grab' ? m.startup + 1 : Math.max(3, m.startup - 3), dmg: Math.round(m.dmg * 1.08), hitstun: m.hitstun + 4, blockstun: m.blockstun + 3,
    recovery: m.recovery + (m.kind === 'rush' ? 6 : 0), invuln: Math.max(m.invuln || 0, m.kind === 'projectile' ? 0 : 6) };
  if (m.proj) e.proj = { ...m.proj, speed: m.proj.speed * 1.35, hits: m.proj.hits + 1, hitInterval: m.proj.hitInterval || 8 };
  if (m.range) e.range = m.range + 40;
  if (m.lunge) e.lunge = m.lunge + 2;
  return e;
}

export function buildMoves(def, { dmgMul = 1 } = {}) {
  const p = def.stats.power * dmgMul;
  const moves = {};
  for (const [id, m] of Object.entries(normalsFor(def))) moves[id] = { ...m, id, dmg: Math.round(m.dmg * p) };
  for (const id of ['S', 'S2', 'S3', 'JS', 'X']) {
    const m = def[id];
    moves[id] = { ...m, id, special: true, super: id === 'X', dmg: Math.round(m.dmg * p), cancel: m.cancel || (id === 'X' ? [] : ['X']) };
  }
  moves.ES = exMove(moves.S, 'ES');
  moves.ES2 = exMove(moves.S2, 'ES2');
  return moves;
}

export function getFighter(id) {
  return ROSTER.find(r => r.id === (OLD_IDS[id] || id)) || ROSTER[0];
}
