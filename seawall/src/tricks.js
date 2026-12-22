// Trick definitions. flip: heel/toe rolls (+ = kickflip way), shove: half-turns (+ = backside).
export const FLIPS = {
  ollie: { name: 'Ollie', flip: 0, shove: 0, pts: 60 },
  kickflip: { name: 'Kickflip', flip: 1, shove: 0, pts: 150 },
  heelflip: { name: 'Heelflip', flip: -1, shove: 0, pts: 150 },
  shove: { name: 'Pop Shove-it', flip: 0, shove: 1, pts: 120 },
  fsshove: { name: 'FS Shove-it', flip: 0, shove: -1, pts: 120 },
  varial: { name: 'Varial Kickflip', flip: 1, shove: 1, pts: 220 },
  varheel: { name: 'Varial Heelflip', flip: -1, shove: -1, pts: 220 },
  hardflip: { name: 'Hardflip', flip: 1, shove: -1, pts: 280 },
  inward: { name: 'Inward Heelflip', flip: -1, shove: 1, pts: 280 },
  tre: { name: '360 Flip', flip: 1, shove: 2, pts: 400 },
  laser: { name: 'Laser Flip', flip: -1, shove: -2, pts: 450 },
  shove360: { name: '360 Shove-it', flip: 0, shove: 2, pts: 260 },
  finger: { name: 'Fingerflip', flip: 1, shove: 0, pts: 380 },
  fsshove360: { name: 'FS 360 Shove-it', flip: 0, shove: -2, pts: 260 },
};
export const DOUBLE = { kickflip: { name: 'Double Kickflip', flip: 2, shove: 0, pts: 380 }, heelflip: { name: 'Double Heelflip', flip: -2, shove: 0, pts: 380 } };

// hand: f(ront)/b(ack); at: point on the board (x toe side +, z nose -)
export const GRABS = [
  { name: 'Nosegrab', hand: 'f', at: [0, -0.4], pts: 140 }, { name: 'Mute', hand: 'f', at: [0.11, -0.06], pts: 150 },
  { name: 'Indy', hand: 'b', at: [0.11, 0.05], pts: 130 }, { name: 'Crail', hand: 'b', at: [0.05, -0.34], pts: 220 },
  { name: 'Tailgrab', hand: 'b', at: [0, 0.4], pts: 140 }, { name: 'Stalefish', hand: 'b', at: [-0.11, 0.08], pts: 210 },
  { name: 'Melon', hand: 'f', at: [-0.11, -0.05], pts: 150 }, { name: 'Method', hand: 'f', at: [-0.11, -0.08], pts: 220, tweak: 1 },
];
// direction of the held thumb: 0 = up, clockwise in 45 degree steps; centre = Indy
export const grabFor = (x, y) => Math.hypot(x, y) < 0.45 ? 2 : ((Math.round(Math.atan2(x, y) / (Math.PI / 4)) + 8) % 8);

export const GRINDS = {
  fifty: { name: '50-50', pts: 100, pitch: 0, yaw: 0 }, fiveo: { name: '5-0', pts: 160, pitch: 0.26, yaw: 0 }, nose: { name: 'Nosegrind', pts: 180, pitch: -0.26, yaw: 0 },
  crook: { name: 'Crooked Grind', pts: 230, pitch: -0.24, yaw: 0.42 }, smith: { name: 'Smith Grind', pts: 240, pitch: 0.2, yaw: 0.34, dip: 1 }, feeble: { name: 'Feeble Grind', pts: 220, pitch: 0.16, yaw: -0.34, dip: 1 },
  board: { name: 'Boardslide', pts: 150, slide: 1, off: 0 }, lip: { name: 'Lipslide', pts: 200, slide: 1, off: 0 },
  noses: { name: 'Noseslide', pts: 170, slide: 1, off: 0.3 }, tails: { name: 'Tailslide', pts: 200, slide: 1, off: -0.3 },
};
