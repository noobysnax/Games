// The eight runs. Pure data plus small shape functions; course.js turns a spec into a rideable mountain.
//   slope    [distance, degrees] keys down the fall line (positive = descending)
//   kickers  d = lip, xo = offset from the centreline, w width, h lip height, len ramp length, sh table length
//   rails    pts = [distance, height above snow, sideways offset]
//   badges   s = run stat, g = goal, fin = only counts once you finish, max = stat must stay at or below the goal

import { smooth, fbm, win, TAU } from './util.js';

const wave = (d, amp, len, ph = 0) => amp * Math.sin((TAU * (d - ph)) / len);
const tiers = (stat, label, unit, goals) => goals.map((g, i) => ({
  id: stat + i, tier: i + 1, s: stat, g, n: ['Bronze ', 'Silver ', 'Gold '][i] + label,
  d: unit.replace('#', g.toLocaleString('en-US')),
}));

const lanternvale = {
  id: 'lanternvale', name: 'Lanternvale Run', kind: 'free', grade: 'blue', seed: 20261, length: 696, finish: 612,
  blurb: 'The home hill. Rollers, two kickers, banked bends, a rail garden and a gully down to the lodge.',
  slope: [[-80, -42], [-24, -40], [-15, -10], [-10, 30], [-4, 26], [-1, 3], [9, 3], [15, 25], [34, 27], [46, 16], [58, 13], [112, 13],
    [120, 19], [136, 19], [143, 8], [150, 8], [156, 27], [196, 27], [208, 15], [305, 14], [316, 10.5], [392, 10.5],
    [402, 18], [420, 23], [440, 23], [447, 20], [452, 20], [459, 30], [520, 30], [534, 14], [596, 12], [607, 5], [618, 0], [640, -2.5], [700, -1], [740, 4], [900, 5], [1000, 0], [1500, 0]],
  center: (d) => wave(d, 5, 260) + win(d, 194, 234, 286, 326) * wave(d, 14, 112, 204) + win(d, 520, 548, 584, 608) * wave(d, 5, 90, 530),
  width: (d) => 17 - 4.5 * win(d, 194, 234, 286, 326) - 8.5 * win(d, 520, 548, 584, 608),
  gully: (d) => win(d, 520, 548, 584, 608),
  rollers: (d) => 1.15 * Math.sin((TAU * (d - 60)) / 21) * win(d, 58, 66, 100, 110),
  kickers: [
    { name: 'Side hit', d: 86, xo: 9.5, w: 6, h: 0.9, len: 5, sh: 8 }, { name: 'First kicker', d: 150, w: 11, h: 1.9, len: 11, sh: 18 },
    { name: 'Bend hip', d: 262, xo: -7, w: 6, h: 1.1, len: 6, sh: 9 }, { name: 'Big Ember', d: 452, w: 13, h: 3, len: 15, sh: 26 },
    { name: 'Gully pop', d: 592, w: 6, h: 1, len: 5.5, sh: 8 }],
  rails: [
    { name: 'Down rail', kind: 'rail', xo: -9, pts: [[328, 0.1], [330.5, 0.55], [342, 0.55]] },
    { name: 'Fun box', kind: 'box', xo: 8.5, pts: [[332, 0.12], [334.2, 0.5], [346, 0.5]] },
    { name: 'Long rail', kind: 'rail', pts: [[351, 0.1], [353.5, 0.6], [375, 0.6]] },
    { name: 'Kink rail', kind: 'rail', xo: -8.5, pts: [[364, 0.1], [366.5, 0.6], [373, 1.35], [380, 0.65], [387, 0.65]] },
    { name: 'Long box', kind: 'box', xo: 9, pts: [[370, 0.12], [372.2, 0.5], [389, 0.5]] },
    { name: 'Gully rail', kind: 'rail', pts: [[556, 0.1], [558.5, 0.6], [574, 0.6]] }],
  pads: [{ lodge: true, x0: 26, x1: 44, d0: 650, d1: 664, lift: 0.25 }], ponds: [{ x: -36, d: 664, r: 12 }], lift: { side: -1, x: 46 },
  sections: [[0, 'Summit'], [44, 'The Rollers'], [116, 'First Kicker'], [200, 'Lantern Bends'], [318, 'Rail Garden'], [398, 'Big Ember'], [528, 'The Gully'], [606, 'Lodge']],
  theme: { tod: 16.9, sunAz: -1.1, fog: 1, snow: 0.55, cover: 0.52, music: 0 }, speedChain: 26,
  badges: [
    { id: 'first', s: 'finished', g: 1, fin: 1, n: 'First Tracks', d: 'Finish the run' },
    { id: 'clean', s: 'crashes', g: 0, max: 1, fin: 1, n: 'Clean Sheet', d: 'Finish without a crash' },
    { id: 'fast', s: 'time', g: 32, max: 1, fin: 1, n: 'Last Chair', d: 'Finish in under 32 seconds' },
    { id: 'rails', s: 'railCount', g: 3, n: 'Steel Garden', d: 'Slide 3 different rails or boxes in one run' },
    ...tiers('score', 'Lantern', 'Score # points in one run', [4000, 10000, 22000])],
};

const goldleaf = {
  id: 'goldleaf', name: 'Goldleaf Glades', kind: 'trees', grade: 'green', seed: 811, length: 684, finish: 606,
  blurb: 'Wide-open larch woods still holding their autumn gold. Room to learn how close is close enough.',
  slope: [[-80, -40], [-24, -36], [-12, 14], [-2, 3], [9, 4], [18, 18], [60, 17], [110, 14], [150, 18], [240, 16], [262, 11], [282, 20], [360, 17], [430, 14], [450, 20], [520, 18], [585, 13], [600, 5], [618, 0], [700, -1], [760, 4], [1000, 0], [1500, 0]],
  center: (d) => smooth(10, 60, d) * (wave(d, 15, 210, 20) + wave(d, 6, 83)), width: () => 5.5, flatBends: true,
  ungroomed: true, bank: 0.012, rim: 9, bumps: 0.55, lanterns: 34, rockChance: 0.02,
  extra: (x, d, u, a) => 0.35 * Math.sin(d * 0.21 + x * 0.06) * smooth(30, 60, d),
  trees: { cell: 8.6, gap: 3.4, mix: { larch: 0.66, birch: 0.24, spruce: 0.1 }, density: (x, d, u, a, w, out) => out < 0 ? 0 : (0.5 + fbm(x * 0.02 + 5, d * 0.02, 2) * 0.55) * smooth(14, 46, d) },
  kickers: [{ name: 'Wind lip', natural: 1, d: 122, w: 9, h: 1, len: 7, sh: 11 }, { name: 'Wind lip', natural: 1, d: 270, w: 10, h: 1.3, len: 8, sh: 14 }, { name: 'Wind lip', natural: 1, d: 440, w: 10, h: 1.3, len: 8, sh: 14 }],
  rails: [{ name: 'Fallen larch', kind: 'log', pts: [[196, 0.05], [198.5, 0.5], [212, 0.65]] }, { name: 'Mossback', kind: 'log', xo: 2, pts: [[352, 0.05], [354.5, 0.55], [370, 0.7]] }],
  pads: [{ lodge: true, x0: 28, x1: 46, d0: 640, d1: 654, lift: 0.25 }],
  sections: [[0, 'Trailhead'], [40, 'Upper Glade'], [190, 'Larch Rows'], [330, 'Mossback'], [450, 'Lower Glade'], [596, 'Meadow']],
  theme: { tod: 8.4, sunAz: 2.05, fog: 0.9, snow: 0.35, cover: 0.58, music: 1 }, speedChain: 15,
  badges: [
    { id: 'first', s: 'finished', g: 1, fin: 1, n: 'Leaf Peeper', d: 'Reach the meadow' },
    { id: 'notouch', s: 'treeHits', g: 0, max: 1, fin: 1, n: 'Leave No Trace', d: 'Finish without touching a tree' },
    { id: 'near', s: 'nearMisses', g: 8, n: 'Bark Whisperer', d: '8 near misses in one run' },
    { id: 'speed', s: 'bestSpeedChain', g: 14, n: 'Wind in the Larches', d: 'Hold a speed chain for 14 seconds' },
    ...tiers('bestChain', 'Glade Chain', 'Bank a single chain worth #', [1500, 4500, 10000])],
};

const hollow = {
  id: 'hollow', name: 'Hollow Pines', kind: 'trees', grade: 'black', seed: 4177, length: 756, finish: 676,
  blurb: 'Tight spruce, a natural gully and fallen logs. The line is there if you look two trees ahead.',
  slope: [[-80, -42], [-24, -38], [-12, 18], [-2, 3], [9, 5], [18, 24], [80, 23], [130, 19], [170, 24], [250, 22], [276, 15], [292, 28], [340, 27], [365, 19], [440, 21], [470, 16], [486, 28], [560, 25], [640, 17], [664, 6], [690, 0], [780, -1], [840, 4], [1100, 0], [1600, 0]],
  center: (d) => smooth(10, 50, d) * (wave(d, 14, 168, 30) + wave(d, 7, 71)), width: (d) => 3.6 + 3 * win(d, 140, 156, 190, 214) + 3.5 * win(d, 276, 292, 330, 356) + 3 * win(d, 470, 486, 520, 544), flatBends: true,
  ungroomed: true, bank: 0.03, rim: 11, bumps: 0.8, lanterns: 42, rockChance: 0.07,
  extra: (x, d, u, a) => 0.26 * Math.sin(d * 0.27 + x * 0.09) * smooth(30, 60, d) - win(d, 355, 385, 440, 470) * 3.2 * (1 - smooth(4, 15, a)),
  trees: { cell: 7, gap: 3, mix: { spruce: 0.9, dead: 0.1 }, density: (x, d, u, a, w, out) => out < 0 ? 0 : (0.6 + fbm(x * 0.022 + 5, d * 0.022, 2) * 0.55) * smooth(14, 40, d) },
  kickers: [{ name: 'Root drop', natural: 1, d: 150, w: 8, h: 1.1, len: 7, sh: 10 }, { name: 'Hollow lip', natural: 1, d: 284, w: 9, h: 1.7, len: 9, sh: 14 }, { name: 'Stump lip', natural: 1, d: 478, w: 9, h: 1.6, len: 9, sh: 14 }],
  rails: [{ name: 'Leaning spruce', kind: 'log', pts: [[204, 0.05], [207, 0.7], [222, 1.1]] }, { name: 'Gully log', kind: 'log', pts: [[398, 0.05], [401, 0.7], [420, 0.7]] }, { name: 'Widow log', kind: 'log', xo: 1, pts: [[584, 0.05], [587, 0.7], [604, 0.9]] }],
  boulders: [[236, 7, 1], [318, -6, 2], [520, 7, 2], [612, -7, 1]],
  sections: [[0, 'Ridge'], [40, 'The Pines'], [200, 'Leaning Spruce'], [290, 'Hollow Drop'], [360, 'The Hollow'], [480, 'Stump Alley'], [660, 'Clearing']],
  theme: { tod: 15.6, sunAz: -0.75, fog: 1.5, snow: 0.9, cover: 0.42, music: 1 }, speedChain: 16,
  badges: [
    { id: 'first', s: 'finished', g: 1, fin: 1, n: 'Out of the Woods', d: 'Reach the clearing' },
    { id: 'notouch', s: 'treeHits', g: 0, max: 1, fin: 1, n: 'Ghost of the Pines', d: 'Finish without touching a tree' },
    { id: 'near', s: 'nearMisses', g: 16, n: 'Splinter Dodger', d: '16 near misses in one run' },
    { id: 'speed', s: 'bestSpeedChain', g: 18, n: 'Slipstream', d: 'Hold a speed chain for 18 seconds' },
    ...tiers('bestChain', 'Pine Chain', 'Bank a single chain worth #', [2000, 5500, 12000])],
};

const blackwood = {
  id: 'blackwood', name: 'Blackwood', kind: 'trees', grade: 'double', seed: 9091, length: 792, finish: 716,
  blurb: 'Steep, dense and after dark. Pillow drops, boulders and trunks that arrive faster than you would like.',
  slope: [[-80, -44], [-24, -40], [-12, 20], [-2, 3], [9, 6], [18, 29], [90, 29], [112, 18], [116, 58], [121, 58], [126, 31], [200, 29], [222, 18], [226, 60], [232, 60], [238, 32], [330, 28], [352, 17], [356, 60], [363, 60], [370, 33], [470, 30], [520, 24], [540, 31], [640, 27], [690, 14], [706, 5], [730, 0], [820, -1], [880, 4], [1200, 0], [1700, 0]],
  center: (d) => smooth(10, 50, d) * (wave(d, 15, 142, 24) + wave(d, 6, 59)), width: (d) => 2.9 + 4 * win(d, 104, 116, 152, 172) + 4.5 * win(d, 214, 226, 266, 290) + 5 * win(d, 344, 356, 402, 426) + 3 * win(d, 440, 450, 480, 500), flatBends: true,
  ungroomed: true, bank: 0.02, rim: 12, bumps: 0.9, lanterns: 24, rockChance: 0.12,
  extra: (x, d) => 0.24 * Math.sin(d * 0.3 + x * 0.11) * smooth(30, 60, d),
  trees: { cell: 6.1, gap: 2.8, mix: { spruce: 0.78, dead: 0.22 }, density: (x, d, u, a, w, out) => out < 0 ? 0 : (0.66 + fbm(x * 0.025 + 5, d * 0.025, 2) * 0.6) * smooth(14, 40, d) },
  kickers: [{ name: 'Dead lip', natural: 1, d: 448, w: 8, h: 1.7, len: 9, sh: 13 }],
  rails: [{ name: 'Hanged log', kind: 'log', pts: [[286, 0.05], [289, 0.8], [304, 1.1]] }, { name: 'Black log', kind: 'log', pts: [[560, 0.05], [563, 0.8], [580, 0.9]] }],
  boulders: [[150, 6, 2], [176, -5, 1], [262, 6, 2], [324, -6, 2], [398, 5, 1], [430, -6, 2], [512, 6, 2], [606, -5, 1], [630, 6, 2]],
  sections: [[0, 'Black Gate'], [40, 'Gallows'], [116, 'First Pillow'], [226, 'Second Pillow'], [356, 'The Long Drop'], [470, 'No Moon'], [690, 'Lantern Field']],
  theme: { tod: 21.4, sunAz: -1.1, fog: 1.35, snow: 0.7, cover: 0.62, aurora: 1, music: 2 }, speedChain: 17,
  badges: [
    { id: 'first', s: 'finished', g: 1, fin: 1, n: 'Night Shift', d: 'Reach the lantern field' },
    { id: 'notouch', s: 'treeHits', g: 0, max: 1, fin: 1, n: 'Untouchable', d: 'Finish without touching a tree' },
    { id: 'near', s: 'nearMisses', g: 26, n: 'Paint Off the Bark', d: '26 near misses in one run' },
    { id: 'speed', s: 'bestSpeedChain', g: 20, n: 'Blackout', d: 'Hold a speed chain for 20 seconds' },
    ...tiers('bestChain', 'Blackwood Chain', 'Bank a single chain worth #', [3000, 8000, 18000])],
};

const ember = {
  id: 'ember', name: 'Ember Park', kind: 'park', grade: 'blue', seed: 330, length: 756, finish: 676,
  blurb: 'Four kickers and ten things to slide. Pick a lane, link it all together, come back for the gold.',
  slope: [[-80, -40], [-24, -36], [-12, 14], [-2, 3], [9, 4], [16, 20], [36, 18], [52, 11], [96, 12], [104, 17], [118, 16], [126, 8], [134, 8], [139, 24], [160, 24], [172, 12], [226, 12], [234, 18], [256, 18], [266, 8], [276, 8], [282, 27], [312, 27], [326, 12], [392, 12],
    [402, 19], [426, 20], [437, 9], [448, 9], [455, 29], [492, 29], [506, 12], [548, 12], [556, 20], [580, 21], [592, 10], [604, 10], [611, 30], [652, 28], [664, 9], [684, 0], [760, -1], [820, 4], [1100, 0], [1600, 0]],
  center: (d) => wave(d, 3, 400), width: () => 22, flatBends: true, bank: 0.2,
  kickers: [
    { name: 'Warm-up', d: 134, w: 10, h: 1.3, len: 8.5, sh: 13 }, { name: 'Small side', d: 132, xo: 14, w: 7, h: 1, len: 6, sh: 8 },
    { name: 'Second table', d: 276, w: 11, h: 1.75, len: 11.5, sh: 19 }, { name: 'Left hip', d: 274, xo: -14.5, w: 7, h: 1.4, len: 8, sh: 11 },
    { name: 'Third table', d: 448, w: 12, h: 2.3, len: 14, sh: 24 }, { name: 'Ember booter', d: 604, w: 13, h: 2.9, len: 16, sh: 28 }],
  rails: [
    { name: 'Starter box', kind: 'box', pts: [[60, 0.12], [62.4, 0.45], [74, 0.45]] }, { name: 'Flat bar', kind: 'rail', xo: -10, pts: [[60, 0.1], [62.5, 0.5], [77, 0.5]] }, { name: 'Down bar', kind: 'rail', xo: 10, pts: [[64, 0.1], [66.5, 0.6], [80, 0.6]] },
    { name: 'Rainbow', kind: 'rail', curve: 1, xo: 0, pts: [[190, 0.05], [194, 1], [200, 2.1], [206, 1.9], [212, 0.7]] },
    { name: 'Long box', kind: 'box', xo: -11, pts: [[186, 0.12], [188.5, 0.55], [212, 0.55]] }, { name: 'S-rail', kind: 'rail', curve: 1, xo: 10, pts: [[184, 0.05], [188, 0.6], [196, 0.7, 2.2], [204, 0.7, -0.6], [214, 0.6, 0]] },
    { name: 'Triple kink', kind: 'rail', pts: [[342, 0.05], [345, 0.7], [352, 1.5], [359, 0.9], [366, 1.6], [376, 0.6]] },
    { name: 'Wide box', kind: 'box', xo: 11, pts: [[344, 0.12], [346.5, 0.6], [372, 0.6]] }, { name: 'Left line', kind: 'rail', xo: -11, pts: [[340, 0.1], [343, 0.7], [378, 0.7]] },
    { name: 'Closer', kind: 'rail', xo: 0, pts: [[514, 0.1], [517, 0.7], [542, 0.7]] }, { name: 'Closer box', kind: 'box', xo: 10, pts: [[516, 0.12], [518.5, 0.6], [540, 0.6]] }],
  pads: [{ lodge: true, x0: 30, x1: 48, d0: 706, d1: 720, lift: 0.25 }], lift: { side: -1, x: 50 }, lanterns: 17, crowd: [[134, 9], [276, -10], [448, 10], [604, -10], [604, 10]],
  sections: [[0, 'Drop-in'], [50, 'Jib Yard'], [110, 'Warm-up'], [180, 'Rainbow Row'], [240, 'Second Table'], [334, 'Kink Row'], [410, 'Third Table'], [508, 'Closer'], [566, 'Ember Booter'], [664, 'Park Lodge']],
  theme: { tod: 17.35, sunAz: -1.25, fog: 0.85, snow: 0.3, cover: 0.5, music: 0 }, speedChain: 99,
  badges: [
    ...tiers('bestTrick', 'Trick', 'Land one trick worth #', [900, 2200, 4200]),
    ...tiers('bestChain', 'Chain', 'Bank a single chain worth #', [3000, 9000, 22000]),
    { id: 'rails', s: 'railCount', g: 4, n: 'Jib Collector', d: 'Slide 4 different features in one run' },
    { id: 'spin', s: 'maxSpin', g: 720, n: 'Seven Up', d: 'Land a 720' },
    { id: 'link', s: 'bestChainLen', g: 8, n: 'Daisy Chain', d: 'Link 8 tricks into one chain' }],
};

const skyline = {
  id: 'skyline', name: 'Skyline Superpark', kind: 'park', grade: 'double', seed: 712, length: 1008, finish: 916,
  blurb: 'Contest night. Two big tables, a technical rail deck, one enormous booter and a full halfpipe under the aurora.',
  slope: [[-80, -40], [-24, -36], [-12, 14], [-2, 3], [9, 5], [16, 24], [52, 24], [68, 9], [80, 9], [87, 31], [126, 31], [142, 14], [158, 20], [182, 22], [196, 9], [208, 9], [215, 31], [258, 31], [276, 12], [384, 12.5], [396, 22], [440, 24], [462, 8], [478, 8], [486, 34], [558, 34], [576, 16], [592, 17.5], [880, 17.5], [900, 9], [918, 0], [1000, -1], [1080, 4], [1400, 0], [2000, 0]],
  center: (d) => wave(d, 2, 500), width: (d) => 22 - 6 * win(d, 560, 600, 880, 900), flatBends: true, bank: 0.2,
  kickers: [
    { name: 'Booter one', d: 80, w: 13, h: 2.3, len: 15, sh: 26 }, { name: 'Booter two', d: 208, w: 13, h: 2.5, len: 16, sh: 28 },
    { name: 'The Skyline', d: 478, w: 15, h: 3.6, len: 21, sh: 40 }],
  rails: [
    { name: 'Deck rail', kind: 'rail', pts: [[290, 0.1], [293, 0.8], [316, 0.8]] }, { name: 'C-rail', kind: 'rail', curve: 1, xo: -11, pts: [[288, 0.05], [292, 0.7], [302, 0.9, 3.4], [312, 0.9, 3.6], [322, 0.7, 0.4]] },
    { name: 'Up-flat-down', kind: 'box', xo: 11, pts: [[290, 0.1], [294, 1.5], [304, 2.3], [312, 1.2], [320, 0.5]] },
    { name: 'Rainbow box', kind: 'box', curve: 1, pts: [[336, 0.05], [341, 1.3], [348, 2.7], [355, 2.3], [362, 0.8]] }, { name: 'Battleship', kind: 'rail', xo: -10, pts: [[338, 0.1], [342, 1.1], [350, 1.1], [355, 2.1], [364, 2.1], [370, 0.9]] },
    { name: 'Double kink', kind: 'rail', xo: 10, pts: [[336, 0.05], [339, 0.8], [348, 1.9], [357, 1], [368, 0.7]] }],
  pipe: { d0: 600, d1: 880, w: 19, depth: 5.2, flat: 4 }, lanterns: 15, floods: [[80, 16, 24], [80, -16, 24], [208, 16, 24], [208, -16, 24], [310, 18, 26], [345, -18, 26], [478, 18, 28], [478, -18, 28], [620, 14, 24], [680, -14, 24], [740, 14, 24], [800, -14, 24], [860, 14, 24]],
  lift: { side: 1, x: 52 }, crowd: [[80, 10], [208, -10], [478, 11], [478, -11], [660, 14], [760, -14], [860, 14]],
  sections: [[0, 'Drop-in'], [50, 'Booter One'], [150, 'Booter Two'], [276, 'Rail Deck'], [390, 'The Skyline'], [585, 'Halfpipe'], [896, 'Finish Corral']],
  theme: { tod: 20.6, sunAz: -1.2, fog: 0.9, snow: 0.3, cover: 0.6, aurora: 1, music: 2 }, speedChain: 99,
  badges: [
    ...tiers('bestTrick', 'Trick', 'Land one trick worth #', [1500, 4000, 8000]),
    ...tiers('bestChain', 'Chain', 'Bank a single chain worth #', [5000, 16000, 40000]),
    { id: 'pipe', s: 'pipeHits', g: 5, n: 'Pipe Dream', d: 'Land 5 halfpipe airs in one run' },
    { id: 'spin', s: 'maxSpin', g: 1080, n: 'Ten Eighty', d: 'Land a 1080' },
    { id: 'air', s: 'maxAir', g: 3.2, n: 'Hang Time', d: 'Stay airborne for 3.2 seconds and land it' }],
};

const whumpf = {
  id: 'whumpf', name: 'Whumpf Couloir', kind: 'chute', grade: 'black', seed: 555, length: 1080, finish: 990,
  blurb: 'Forty degrees between rock walls, loaded with wind slab. Ride hard and it lets go behind you.',
  slope: [[-80, -48], [-24, -44], [-12, 24], [-2, 3], [9, 6], [22, 36], [70, 41], [180, 42], [260, 39], [300, 42], [420, 40], [480, 35], [600, 29], [720, 24], [820, 19], [930, 13], [976, 6], [1000, 0], [1080, -1], [1140, 4], [1500, 0], [2200, 0]],
  center: (d) => 15 * smooth(120, 260, d) - 21 * smooth(280, 430, d) + wave(d, 3, 110) * win(d, 60, 120, 460, 560), width: (d) => 10 - 1.8 * win(d, 220, 270, 300, 350) + 3 * smooth(360, 450, d) + 22 * smooth(470, 640, d),
  walls: (d) => win(d, 6, 46, 460, 560), ungroomed: true, flatBends: true, flank: 0.34, crags: 90, peaks: 620, xh: 72, rockPatches: 0.8, rockChance: 0.05, bumps: 0.8,
  extra: (x, d, u, a) => 0.4 * Math.sin(d * 0.16 + u * 0.05) * win(d, 50, 90, 900, 960),
  trees: { cell: 7.5, gap: 3, mix: { spruce: 0.85, dead: 0.15 }, density: (x, d, u, a, w, out) => out < 7 ? 0 : 0.55 * smooth(600, 800, d) },
  kickers: [{ name: 'Slab lip', natural: 1, d: 330, w: 9, h: 1.3, len: 8, sh: 10 }, { name: 'Apron roller', natural: 1, d: 560, w: 14, h: 1.9, len: 11, sh: 16 }, { name: 'Last roller', natural: 1, d: 742, w: 14, h: 1.9, len: 11, sh: 18 }],
  slab: [{ d0: 70, d1: 330, lead: 34, sens: 1 }], av: { base: 27.5, stop: 900 }, lanterns: false,
  sections: [[0, 'The Notch'], [40, 'Upper Couloir'], [250, 'The Pinch'], [440, 'The Apron'], [700, 'Runout'], [960, 'Safe Ground']],
  theme: { tod: 9.6, sunAz: 2.5, fog: 0.75, fogBase: 60, snow: 0.45, cover: 0.55, music: 3 }, speedChain: 27,
  badges: [
    { id: 'first', s: 'finished', g: 1, fin: 1, n: 'Safe Ground', d: 'Make it out the bottom' },
    { id: 'escape', s: 'escapes', g: 1, n: 'Outrun', d: 'Trigger an avalanche and escape it' },
    { id: 'close', s: 'closeTime', g: 6, n: 'Powder Breath', d: 'Spend 6 seconds within 15 m of the slide' },
    { id: 'ghost', s: 'triggers', g: 0, max: 1, fin: 1, n: 'Light Touch', d: 'Finish without setting it off' },
    { id: 'speed', s: 'topSpeed', g: 125, n: 'Terminal', d: 'Reach 125 km/h' },
    ...tiers('score', 'Couloir', 'Score # points in one run', [3000, 8000, 18000])],
};

const widowmaker = {
  id: 'widowmaker', name: 'Widowmaker Face', kind: 'chute', grade: 'double', seed: 1313, length: 1296, finish: 1204,
  blurb: 'Fifty degrees, a five-metre pinch, two cliff drops and two loaded slabs. It will slide. Be gone.',
  slope: [[-80, -52], [-24, -46], [-12, 26], [-2, 3], [9, 8], [22, 43], [70, 49], [170, 50], [206, 38], [211, 71], [216, 71], [224, 48], [330, 49], [396, 46], [424, 34], [430, 72], [436, 72], [445, 46], [560, 43], [660, 36], [780, 30], [900, 25], [1020, 20], [1140, 13], [1188, 6], [1214, 0], [1300, -1], [1360, 4], [1700, 0], [2400, 0]],
  center: (d) => -13 * smooth(70, 170, d) + 18 * smooth(236, 360, d) - 15 * smooth(450, 580, d) + wave(d, 2.5, 90) * win(d, 60, 100, 540, 640), width: (d) => 9 - 3.2 * win(d, 290, 328, 344, 374) + 2.5 * win(d, 180, 206, 236, 262) + 3 * win(d, 400, 424, 460, 480) + 24 * smooth(570, 740, d),
  walls: (d) => win(d, 6, 40, 560, 680), ungroomed: true, flatBends: true, flank: 0.3, crags: 130, peaks: 760, rockPatches: 0.9, rockChance: 0.07, bumps: 0.9,
  extra: (x, d, u, a) => 0.4 * Math.sin(d * 0.15 + u * 0.05) * win(d, 50, 90, 1100, 1160),
  trees: { cell: 7.5, gap: 3, mix: { spruce: 0.75, dead: 0.25 }, density: (x, d, u, a, w, out) => out < 8 ? 0 : 0.5 * smooth(780, 960, d) },
  kickers: [{ name: 'Apron lip', natural: 1, d: 690, w: 14, h: 2.2, len: 12, sh: 18 }, { name: 'Last lip', natural: 1, d: 912, w: 15, h: 2.3, len: 12, sh: 20 }],
  boulders: [[760, 9, 2], [820, -10, 2], [880, 6, 1], [980, -8, 2], [1050, 9, 2]],
  slab: [{ d0: 60, d1: 200, lead: 34, sens: 1.5, force: 1 }, { d0: 640, d1: 780, lead: 40, sens: 1.4, force: 1 }], av: { base: 30, stop: 560, stop2: 1110 }, lanterns: false,
  sections: [[0, 'The Lip'], [40, 'Hanging Face'], [206, 'First Cliff'], [290, 'The Pinch'], [424, 'Second Cliff'], [560, 'The Fan'], [860, 'Boulder Field'], [1170, 'Safe Ground']],
  theme: { tod: 16.2, sunAz: -2.0, fog: 0.8, fogBase: 80, snow: 0.8, cover: 0.46, music: 3 }, speedChain: 30,
  badges: [
    { id: 'first', s: 'finished', g: 1, fin: 1, n: 'Widowmaker', d: 'Make it out the bottom' },
    { id: 'escape', s: 'escapes', g: 2, n: 'Twice Lucky', d: 'Escape both slides in one run' },
    { id: 'close', s: 'closeTime', g: 10, n: 'Edge of the Cloud', d: 'Spend 10 seconds within 15 m of a slide' },
    { id: 'clean', s: 'crashes', g: 0, max: 1, fin: 1, n: 'Nerves of Ice', d: 'Finish without a crash' },
    { id: 'speed', s: 'topSpeed', g: 140, n: 'Free Fall', d: 'Reach 140 km/h' },
    ...tiers('score', 'Face', 'Score # points in one run', [5000, 13000, 30000])],
};

export const MAPS = [lanternvale, goldleaf, hollow, blackwood, ember, skyline, whumpf, widowmaker];
export const KINDS = { free: 'Freeride', trees: 'Trees', park: 'Terrain park', chute: 'Avalanche chute' };
export const GRADES = { green: 'Easy', blue: 'Intermediate', black: 'Advanced', double: 'Expert' };
export const mapById = (id) => MAPS.find((m) => m.id === id) || MAPS[0];

