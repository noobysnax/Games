// Procedural cel-shaded fighter drawing: a jointed skeleton posed per state, with per-character
// hair, outfit and accessories. Coordinates: screen pixels, y down. `s` = pixels per world unit.

const TH = 46, SH = 44, TORSO = 54, UA = 30, FA = 30, HEAD = 18;
const OUT = '#0d0a14';

const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
function mix(p, q, t) {
  const r = {};
  for (const k in p) {
    if (Array.isArray(p[k])) r[k] = p[k].map((v, i) => lerp(v, q[k][i], t));
    else r[k] = lerp(p[k], q[k] ?? p[k], t);
  }
  return r;
}

const STANCE = { lean: 0.1, head: 0.05, rot: 0, armF: [1.15, 1.35], armB: [0.75, 1.75], legF: [0.32, -0.3], legB: [-0.32, 0.06], drop: 0 };
const P = {
  stance: STANCE,
  crouch: { ...STANCE, lean: 0.25, legF: [1.25, -1.9], legB: [0.5, -1.6], drop: 0, armF: [1.3, 1.4], armB: [0.9, 1.8] },
  jump: { ...STANCE, lean: 0.05, legF: [1.0, -1.7], legB: [0.4, -1.4], armF: [1.9, 0.9], armB: [-0.6, 0.8] },
  block: { ...STANCE, lean: -0.08, head: 0.25, armF: [2.1, 2.3], armB: [1.9, 2.5], legF: [0.42, -0.5], legB: [-0.35, -0.1] },
  hit: { ...STANCE, lean: -0.5, head: -0.5, armF: [-0.5, 0.6], armB: [-0.9, 0.4], legF: [0.5, -0.4], legB: [-0.2, 0.3] },
  air: { ...STANCE, lean: -0.6, head: -0.6, armF: [2.4, 0.3], armB: [-1.6, 0.3], legF: [0.6, -0.9], legB: [0.1, -0.5] },
  down: { ...STANCE, lean: -1.57, head: -0.2, rot: 0, armF: [0.25, 0.1], armB: [0.1, 0.1], legF: [0.2, -0.1], legB: [-0.1, 0.1] },
  dash: { ...STANCE, lean: 0.55, head: -0.25, armF: [-0.4, 0.4], armB: [-0.8, 0.3], legF: [1.1, -1.2], legB: [-0.7, -0.6] },
  // raised fist held out in front of the shoulder, forearm vertical and clear of the face
  victory: { ...STANCE, lean: -0.05, head: -0.15, armF: [1.45, 1.4], armB: [0.2, 0.6], legF: [0.15, -0.05], legB: [-0.15, 0.0] },
  // attacks: [anticipation, strike]
  jab: [{ ...STANCE, armF: [0.7, 2.0], lean: 0.05 }, { ...STANCE, lean: 0.25, armF: [1.62, 0.02], armB: [0.5, 1.9] }],
  cross: [{ ...STANCE, armB: [0.4, 2.0], lean: -0.05 }, { ...STANCE, lean: 0.35, armB: [1.65, 0.0], armF: [0.6, 2.0], legB: [-0.55, 0.2] }],
  kick: [{ ...STANCE, legF: [0.9, -1.7], lean: -0.05 }, { ...STANCE, lean: -0.35, legF: [1.62, -0.05], legB: [-0.15, 0.05], armF: [0.9, 1.6], armB: [-0.4, 0.8] }],
  heavy: [{ ...STANCE, lean: -0.15, armF: [-0.2, 1.6], armB: [0.4, 1.8], legB: [-0.5, 0.3] }, { ...STANCE, lean: 0.45, armF: [1.65, 0.0], armB: [-0.6, 0.6], legF: [0.75, -0.6], legB: [-0.7, 0.4] }],
  upper: [{ ...P0('crouch'), armF: [0.3, 2.0] }, { ...STANCE, lean: -0.1, head: -0.35, armF: [2.9, 0.1], armB: [0.0, 1.0], legF: [0.2, -0.2], legB: [-0.4, 0.1] }],
  airjab: [{ ...STANCE, armF: [0.9, 1.8], legF: [1.0, -1.5], legB: [0.5, -1.2] }, { ...STANCE, lean: 0.25, armF: [1.3, 0.0], legF: [1.0, -1.5], legB: [0.5, -1.2] }],
  airkick: [{ ...STANCE, legF: [1.2, -1.8], legB: [0.4, -1.2] }, { ...STANCE, lean: -0.2, legF: [0.75, -0.02], legB: [0.2, -1.3], armF: [2.1, 0.6], armB: [-0.8, 0.6] }],
  cast: [{ ...STANCE, lean: -0.15, armF: [0.5, 2.3], armB: [0.4, 2.4] }, { ...STANCE, lean: 0.2, armF: [1.55, 0.05], armB: [1.45, 0.15], legF: [0.5, -0.4], legB: [-0.5, 0.2] }],
  sign: [{ ...STANCE, armF: [0.6, 2.4], armB: [0.6, 2.4] }, { ...STANCE, lean: 0, head: 0.1, armF: [0.95, 2.35], armB: [0.85, 2.45], legF: [0.25, -0.1], legB: [-0.25, 0.05] }],
  slam: [{ ...STANCE, lean: -0.25, armF: [3.0, 0.3], armB: [2.8, 0.4], legF: [0.5, -0.8] }, { ...STANCE, lean: 0.6, armF: [0.6, 0.1], armB: [0.5, 0.1], legF: [1.0, -1.4], legB: [-0.2, -0.9] }],
  grab: [{ ...STANCE, armF: [1.4, 0.4], armB: [1.3, 0.5], lean: 0.3 }, { ...STANCE, lean: -0.3, head: -0.2, armF: [2.6, 0.5], armB: [2.4, 0.6] }],
};
// One bespoke [wind-up, release] pose pair per fighter's super.
const SUPER_POSES = {
  kaito: [{ ...STANCE, lean: 0.35, armF: [0.5, 2.2], armB: [0.6, 2.2], legF: [1.0, -1.5], legB: [0.3, -1.2] },
    { ...STANCE, lean: 0.55, head: -0.2, armF: [1.6, 0.0], armB: [-0.8, 0.5], legF: [0.9, -0.9], legB: [-0.8, 0.3] }],
  sora: [{ ...STANCE, lean: -0.1, head: 0.15, armF: [1.0, 2.3], armB: [0.2, 0.4] },
    { ...STANCE, lean: -0.15, head: 0.1, armF: [1.55, 0.0], armB: [2.7, 0.3], legF: [0.45, -0.3], legB: [-0.45, 0.1] }],
  ryo: [{ ...STANCE, lean: -0.25, armF: [-0.7, 1.5], armB: [0.6, 1.6], legF: [0.6, -1.0], legB: [-0.6, 0.2] },
    { ...STANCE, lean: 0.75, head: -0.3, armF: [1.75, 0.0], armB: [-0.9, 0.4], legF: [1.0, -0.8], legB: [-1.05, 0.2] }],
  raiken: [{ ...STANCE, lean: -0.15, head: -0.3, armF: [3.05, 0.05], armB: [0.6, 1.4], legF: [0.3, -0.2], legB: [-0.3, 0.05] },
    { ...STANCE, lean: 0.45, armF: [1.2, 0.1], armB: [-0.6, 0.4], legF: [0.85, -0.9], legB: [-0.6, 0.1] }],
  tobari: [{ ...STANCE, lean: 0.55, armF: [0.2, 0.2], armB: [0.3, 0.2], legF: [1.3, -2.0], legB: [0.4, -1.5] },
    { ...STANCE, lean: -0.15, head: -0.35, armF: [2.2, 0.3], armB: [-2.2, -0.3], legF: [0.4, -0.2], legB: [-0.4, 0.05] }],
  haru: [{ ...STANCE, lean: 0.1, armF: [0.9, 1.6], armB: [-0.8, 0.6], legF: [0.9, -1.6], legB: [-0.1, 0.0] },
    { ...STANCE, lean: -0.35, head: 0.1, legF: [2.5, -0.15], legB: [-0.05, 0.05], armF: [0.6, 1.4], armB: [-1.1, 0.5] }],
  shuzen: [{ ...STANCE, lean: 0, head: 0.15, armF: [1.2, 2.2], armB: [1.1, 2.3], legF: [0.4, -0.1], legB: [-0.4, 0.05] },
    { ...STANCE, lean: -0.2, head: -0.25, armF: [2.85, 0.4], armB: [1.5, 0.0], legF: [0.5, -0.3], legB: [-0.5, 0.1] }],
  karasu: [{ ...STANCE, lean: 0, head: 0.15, armF: [1.0, 2.6], armB: [0.3, 0.5] },
    { ...STANCE, lean: 0.3, head: 0.1, armF: [1.4, 0.6], armB: [1.85, 0.4], legF: [0.6, -0.4], legB: [-0.5, 0.1] }],
};

function P0(k) { return k === 'crouch' ? { lean: 0.25, head: 0.05, rot: 0, armF: [1.3, 1.4], armB: [0.9, 1.8], legF: [1.25, -1.9], legB: [0.5, -1.6], drop: 0 } : STANCE; }

function attackPose(f) {
  const mv = f.move;
  const id = mv.id;
  const k = f.def.look;
  let key = 'jab';
  if (id === 'L1') key = 'jab';
  else if (id === 'L2') key = 'cross';
  else if (id === 'L3') key = 'kick';
  else if (id === 'H') key = 'heavy';
  else if (id === 'LH') key = 'upper';
  else if (id === 'JL') key = 'airjab';
  else if (id === 'JH') key = 'airkick';
  else {
    const kind = mv.kind;
    if (kind === 'projectile' || kind === 'strike') key = 'cast';
    else if (kind === 'rising') key = 'upper';
    else if (kind === 'slam') key = 'slam';
    else if (kind === 'counter') key = 'sign';
    else if (kind === 'teleport') key = (f.mf < mv.startup ? 'sign' : 'heavy');
    else if (kind === 'melee' && mv.super) key = (mv.box.x < 0 ? 'sign' : 'cast');
    else key = 'heavy';
  }
  const sp = mv.super && SUPER_POSES[f.def.id];
  const [a, b] = sp || P[key];
  const { startup, active, recovery } = mv;
  let pose;
  if (f.mf < startup) pose = mix(STANCE_FOR(f), a, ease(f.mf / Math.max(1, startup * 0.7)));
  else if (f.mf < startup + active) {
    pose = mix(a, b, ease((f.mf - startup + 1) / 2.5));
    // barrage: alternate punches
    if (mv.hits > 3 && sp && mv.kind === 'rush') {
      if (Math.floor(f.mf / 3) % 2) pose = { ...b, armF: [b.armF[0] - 0.6, b.armF[1] + 1.0], armB: [1.65, 0.0] };
    } else if (mv.hits > 3 && (key === 'heavy')) {
      const alt = Math.floor(f.mf / 3) % 2;
      pose = alt ? b : mix(b, P.cross[1], 1);
    }
  } else pose = mix(b, STANCE_FOR(f), ease((f.mf - startup - active) / Math.max(1, recovery)));
  return { pose, key };
}
function STANCE_FOR(f) { return f.move?.air || f.y > 5 ? P.jump : STANCE; }

export function poseFor(f, t) {
  const st = f.state;
  let pose = STANCE, extra = {};
  const breathe = Math.sin(f.anim * 0.09);
  switch (st) {
    case 'idle': case 'land': case 'getup':
      pose = { ...STANCE, lean: STANCE.lean + breathe * 0.025, armF: [STANCE.armF[0] + breathe * 0.05, STANCE.armF[1]],
        legF: [STANCE.legF[0] + breathe * 0.04, STANCE.legF[1] - breathe * 0.08], drop: breathe * 1.5 };
      if (st === 'getup') pose = mix(P.crouch, STANCE, 1 - f.timer / 16);
      if (st === 'land') pose = mix(STANCE, P.crouch, 0.4);
      break;
    case 'walk': {
      const ph = f.anim * 0.22 * Math.sign(f.vx * f.facing || 1);
      const sw = Math.sin(ph), cw = Math.cos(ph);
      pose = { ...STANCE, lean: 0.14, legF: [0.1 + sw * 0.5, -0.2 - Math.max(0, cw) * 0.7], legB: [-0.1 - sw * 0.5, -0.2 - Math.max(0, -cw) * 0.7],
        armF: [1.0 + sw * 0.15, 1.4], armB: [0.7 - sw * 0.15, 1.8] };
      break;
    }
    case 'crouch': pose = P.crouch; break;
    case 'jump': pose = f.vy > 6 ? mix(P.crouch, P.jump, 0.6) : P.jump; break;
    case 'dash': pose = (f.vx * f.facing > 0) ? P.dash : { ...P.jump, lean: -0.3 }; break;
    case 'blockstun': pose = P.block; break;
    case 'hitstun': pose = mix(P.hit, STANCE, 0.15); break;
    case 'juggle': case 'thrown': pose = P.air; extra.rot = Math.max(-1.3, Math.min(0.6, -f.vy * 0.06)) - 0.2; break;
    case 'down': case 'ko':
      if (f.y <= 0) { pose = P.down; extra.flat = true; } else { pose = P.air; extra.rot = -0.6; }
      break;
    case 'victory': {
      const v = victoryPose(f);
      pose = { ...v, lean: v.lean + breathe * 0.02 };
      break;
    }
    case 'throw': pose = f.mf < 100 ? P.grab[0] : P.grab[1]; break;
    case 'counterStrike': pose = mix(P.sign[1], P.heavy[1], Math.min(1, f.timer / 4)); break;
    case 'attack': pose = attackPose(f).pose; break;
    default: pose = STANCE;
  }
  if ((st === 'idle' || st === 'walk') && f.blocking) pose = P.block;
  return { pose, ...extra };
}

function victoryPose(f) {
  switch (f.def.id) {
    case 'sora': return { ...STANCE, lean: -0.05, armF: [0.9, 1.9], armB: [0.2, 0.3], legF: [0.15, 0], legB: [-0.1, 0] };
    // calm open palm held out at chest height (a crow perches there in the illusionist's ending)
    case 'karasu': return { ...STANCE, lean: 0, head: 0.05, armF: [1.35, 0.35], armB: [0.25, 0.5], legF: [0.2, -0.05], legB: [-0.2, 0.05] };
    // summoner's beckon: hand forward of the body, below the chin
    case 'tobari': return { ...STANCE, lean: 0.02, head: 0.05, armF: [0.9, 1.25], armB: [-0.3, 0.6], legF: [0.25, -0.1], legB: [-0.25, 0.05] };
    // arms flung wide in a V, both hands well away from the head
    case 'shuzen': return { ...STANCE, lean: -0.15, head: -0.3, armF: [1.4, 1.0], armB: [-1.7, -0.75], legF: [0.3, 0], legB: [-0.3, 0] };
    case 'raiken': return { ...STANCE, lean: 0, armF: [0.2, 0.3], armB: [0.2, 0.3], head: 0.2 };
    default: return P.victory;
  }
}

function seg(x, y, a, len, facing, s) {
  return [x + Math.sin(a) * len * s * facing, y + Math.cos(a) * len * s];
}

function limb(ctx, pts, w, color, s) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.strokeStyle = OUT; ctx.lineWidth = (w + 4.5) * s; ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = w * s; ctx.stroke();
}

function circle(ctx, x, y, r, fill, s, outline = true) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  if (outline) { ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(x, y, r + 2.2 * s, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
  ctx.fillStyle = fill; ctx.fill();
}

// Draws fighter with feet at (sx, sy). opts: {tint, alpha, ghost}
export function drawFighter(ctx, f, sx, sy, s, opts = {}) {
  const look = f.def.look;
  const { pose, rot = 0, flat = false } = poseFor(f);
  const facing = f.facing;
  ctx.save();
  ctx.globalAlpha = opts.alpha ?? 1;

  // Leg heights determine hip height so feet touch the floor
  const legH = (l) => Math.cos(l[0]) * TH + Math.cos(l[0] + l[1]) * SH;
  let hipH = Math.max(legH(pose.legF), legH(pose.legB)) + (pose.drop || 0);
  if (flat) hipH = 14;
  let hx = sx, hy = sy - hipH * s;
  ctx.translate(hx, hy);
  if (rot) ctx.rotate(rot * facing);
  if (flat) ctx.rotate(-Math.PI / 2 * facing * 0.98);
  hx = 0; hy = 0;

  const lean = flat ? 0 : pose.lean;
  const neck = seg(hx, hy, Math.PI + lean, TORSO, facing, s);
  const shoulder = seg(hx, hy, Math.PI + lean, TORSO - 6, facing, s);
  const legPts = (l) => { const k = seg(hx, hy, l[0], TH, facing, s); const ft = seg(k[0], k[1], l[0] + l[1], SH, facing, s); return [[hx, hy], k, ft]; };
  const armPts = (a) => { const e = seg(shoulder[0], shoulder[1], a[0] + lean, UA, facing, s); const h = seg(e[0], e[1], a[0] + a[1] + lean, FA, facing, s); return [shoulder, e, h]; };
  const shade = (c, amt) => shadeColor(c, amt);

  // cloak / hood / scarf behind
  const flow = Math.sin(f.anim * 0.12) * 6 * s;
  if (look.accessory === 'cloak') {
    // wide flared long coat: a bell shape that reaches the shins, red lining showing at the hem
    ctx.beginPath();
    ctx.moveTo(neck[0] - 14 * s * facing, neck[1] - 4 * s);
    ctx.quadraticCurveTo(-58 * s * facing + flow, hy + 4 * s, -66 * s * facing + flow * 1.5, hy + 78 * s);
    ctx.lineTo(-20 * s * facing + flow, hy + 70 * s);
    ctx.lineTo(18 * s * facing, hy + 74 * s);
    ctx.quadraticCurveTo(22 * s * facing, hy + 20 * s, neck[0] + 10 * s * facing, neck[1] + 6 * s);
    ctx.closePath();
    ctx.fillStyle = OUT; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = look.top2; ctx.fillRect(-90 * s, hy + 58 * s, 180 * s, 30 * s);
    ctx.restore();
    ctx.save(); ctx.translate(0, -3 * s); ctx.scale(0.93, 0.93); ctx.fillStyle = '#20202c'; ctx.fill(); ctx.restore();
    // ragged feather tips along the hem (crow mantle)
    ctx.fillStyle = look.top2;
    for (let k = 0; k < 5; k++) {
      const bx = (-60 + k * 16) * s * facing + flow * (1.4 - k * 0.25), by = hy + (72 - k * 1.2) * s;
      ctx.beginPath(); ctx.moveTo(bx - 7 * s, by - 10 * s); ctx.lineTo(bx + 1 * s * facing, by + 12 * s); ctx.lineTo(bx + 7 * s, by - 10 * s); ctx.closePath(); ctx.fill();
    }
  } else if (look.accessory === 'scarf') {
    // long ochre scarf trailing behind in two tails
    const w = Math.sin(f.anim * 0.18) * 8 * s;
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      ctx.moveTo(neck[0] - 6 * s * facing, neck[1] + 4 * s);
      ctx.bezierCurveTo(-30 * s * facing, neck[1] + (6 + k * 10) * s + w, -50 * s * facing, neck[1] + (12 + k * 18) * s - w,
        -(74 - k * 14) * s * facing, neck[1] + (22 + k * 26) * s + w);
      ctx.lineWidth = (12 - k * 2) * s; ctx.strokeStyle = OUT; ctx.lineCap = 'round'; ctx.stroke();
      ctx.lineWidth = (8 - k * 2) * s; ctx.strokeStyle = k ? shade(look.accent, -0.2) : look.accent; ctx.stroke();
    }
  }
  if (look.weapon === 'katana') {
    // sheathed sword across the back: hilt above the rear shoulder
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(lean * facing);
    const p0 = [18 * s * facing, 12 * s], p1 = [-60 * s * facing, -TORSO * s - 16 * s];
    ctx.lineCap = 'butt';
    ctx.strokeStyle = OUT; ctx.lineWidth = 9 * s; ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
    ctx.strokeStyle = '#2a2030'; ctx.lineWidth = 5.5 * s; ctx.stroke();
    const hl = [lerp(p0[0], p1[0], 0.8), lerp(p0[1], p1[1], 0.8)];
    ctx.strokeStyle = '#d8c070'; ctx.lineWidth = 11 * s; ctx.beginPath(); ctx.moveTo(hl[0] - 5 * s * facing, hl[1] + 1 * s); ctx.lineTo(hl[0] + 5 * s * facing, hl[1] - 1 * s); ctx.stroke();
    ctx.strokeStyle = '#e8e4f2'; ctx.lineWidth = 5 * s; ctx.beginPath(); ctx.moveTo(hl[0], hl[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
    ctx.restore();
  }

  const armB = armPts(pose.armB), armF = armPts(pose.armF);
  const legB = legPts(pose.legB), legF = legPts(pose.legF);
  const sleeve = look.top, skin = look.skin;
  const backTint = c => shade(c, -0.28);

  // back limbs
  limb(ctx, [armB[0], armB[1]], 11, backTint(sleeve), s);
  limb(ctx, [armB[1], armB[2]], 9.5, backTint(look.accessory === 'cloak' ? sleeve : look.accessory === 'wraps' ? '#ece4d2' : skin), s);
  circle(ctx, armB[2][0], armB[2][1], 5.5 * s, backTint(skin), s);
  limb(ctx, [legB[0], legB[1]], 15, backTint(look.bottom), s);
  limb(ctx, [legB[1], legB[2]], 12.5, backTint(look.bottom), s);
  foot(ctx, legB[2], facing, s, '#1a1620');

  // torso
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(lean * facing);
  const tw = 19 * s;
  ctx.beginPath();
  ctx.moveTo(-tw * 0.85, 4 * s); ctx.lineTo(tw * 0.85, 4 * s);
  ctx.lineTo(tw * 1.08, -TORSO * s + 6 * s); ctx.quadraticCurveTo(0, -TORSO * s - 2 * s, -tw * 1.08, -TORSO * s + 6 * s);
  ctx.closePath();
  ctx.lineWidth = 4.5 * s; ctx.strokeStyle = OUT; ctx.stroke();
  ctx.fillStyle = look.top; ctx.fill();
  // cel shade on back side
  ctx.save(); ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(-tw * 1.2 * facing - (facing > 0 ? 0 : -tw * 0.5), -TORSO * s, tw * 0.5 * (facing > 0 ? 1 : 1), TORSO * s + 6 * s);
  // outfit details
  ctx.fillStyle = look.top2;
  if (f.def.id === 'kaito') { ctx.fillRect(-tw * 1.1, -TORSO * s + 4 * s, tw * 2.2, 14 * s); }
  else if (f.def.id === 'haru') { ctx.fillRect(-tw * 1.1, -10 * s, tw * 2.2, 8 * s); }
  else if (f.def.id === 'raiken') { ctx.fillRect(-tw * 1.1, -14 * s, tw * 2.2, 10 * s); }
  else if (f.def.id === 'shuzen') { ctx.beginPath(); ctx.moveTo(-6 * s, -TORSO * s); ctx.lineTo(4 * s, -TORSO * s); ctx.lineTo(10 * s, -16 * s); ctx.lineTo(0, -16 * s); ctx.fill(); ctx.fillRect(-tw * 1.1, -10 * s, tw * 2.2, 8 * s); }
  else if (f.def.id === 'ryo') { ctx.fillRect(-tw * 1.1, -TORSO * s + 2 * s, tw * 2.2, 8 * s); ctx.fillRect(-2 * s, -TORSO * s, 4 * s, TORSO * s); }
  else if (f.def.id === 'karasu') {
    // layered feather chevrons down the chest
    ctx.strokeStyle = look.top2; ctx.lineWidth = 2.6 * s;
    for (let i = 0; i < 3; i++) { const y = -40 * s + i * 11 * s; ctx.beginPath(); ctx.moveTo(-12 * s, y); ctx.lineTo(0, y + 7 * s); ctx.lineTo(12 * s, y); ctx.stroke(); }
  }
  else { ctx.fillRect(-2 * s, -TORSO * s, 4 * s, TORSO * s); }
  ctx.restore();
  ctx.restore();

  // front leg
  limb(ctx, [legF[0], legF[1]], 15, look.bottom, s);
  limb(ctx, [legF[1], legF[2]], 12.5, look.bottom, s);
  if (f.def.id === 'kaito' || f.def.id === 'tobari' || f.def.id === 'karasu') {
    // shin wraps
    ctx.strokeStyle = '#e8e4dc'; ctx.lineWidth = 6 * s;
    ctx.beginPath(); ctx.moveTo(lerp(legF[1][0], legF[2][0], 0.55), lerp(legF[1][1], legF[2][1], 0.55));
    ctx.lineTo(lerp(legF[1][0], legF[2][0], 0.85), lerp(legF[1][1], legF[2][1], 0.85)); ctx.stroke();
  }
  foot(ctx, legF[2], facing, s, '#1a1620');

  // head
  const hd = seg(neck[0], neck[1], Math.PI + lean + pose.head, HEAD + 2, facing, s);
  limb(ctx, [shoulder, neck], 9, skin, s);
  if (look.accessory === 'cloak') {
    // tall standing collar framing the back of the head
    ctx.save(); ctx.translate(neck[0], neck[1]); ctx.rotate(lean * facing);
    ctx.beginPath();
    ctx.moveTo(10 * s * facing, 8 * s); ctx.lineTo(-18 * s * facing, 8 * s); ctx.lineTo(-24 * s * facing, -26 * s);
    ctx.lineTo(-8 * s * facing, -12 * s); ctx.lineTo(8 * s * facing, -4 * s); ctx.closePath();
    ctx.fillStyle = OUT; ctx.fill(); ctx.lineWidth = 3 * s; ctx.strokeStyle = OUT; ctx.stroke();
    ctx.save(); ctx.scale(0.85, 0.85); ctx.fillStyle = look.top2; ctx.fill(); ctx.restore();
    ctx.restore();
  }
  drawHead(ctx, f, hd[0], hd[1], s, facing, lean + pose.head);
  if (look.accessory === 'scarf') {
    ctx.save(); ctx.translate(neck[0], neck[1]); ctx.rotate(lean * facing);
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.ellipse(0, 2 * s, 14 * s, 8 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = look.accent; ctx.beginPath(); ctx.ellipse(0, 2 * s, 11.5 * s, 5.5 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // front arm
  limb(ctx, [armF[0], armF[1]], 11.5, sleeve, s);
  limb(ctx, [armF[1], armF[2]], 10, look.accessory === 'cloak' || f.def.id === 'sora' ? sleeve : look.accessory === 'wraps' ? '#ece4d2' : skin, s);
  circle(ctx, armF[2][0], armF[2][1], 6.2 * s, skin, s);
  if (f.def.id === 'raiken' && f.state === 'attack' && f.move?.special) {
    ctx.fillStyle = 'rgba(160,220,255,0.85)';
    ctx.beginPath(); ctx.arc(armF[2][0], armF[2][1], (10 + Math.random() * 6) * s, 0, Math.PI * 2); ctx.fill();
  }

  // hit flash: white overlay drawn via composite
  ctx.restore();
  return { hand: armF[2], hip: [sx, sy - hipH * s] };
}

function foot(ctx, p, facing, s, color) {
  ctx.fillStyle = OUT;
  ctx.beginPath(); ctx.ellipse(p[0] + 5 * s * facing, p[1] + 1 * s, 12 * s, 6.5 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(p[0] + 5 * s * facing, p[1] + 1 * s, 9.5 * s, 4.3 * s, 0, 0, Math.PI * 2); ctx.fill();
}

export function drawHead(ctx, f, x, y, s, facing, tilt = 0, big = false) {
  const look = f.def ? f.def.look : f.look;
  const id = f.def ? f.def.id : f.id;
  const r = HEAD * s;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt * facing * 0.6);
  ctx.scale(facing, 1);
  // hair back layer
  ctx.fillStyle = OUT;
  hairShape(ctx, look.hairStyle, r, true, f.anim || 0);
  ctx.fill();
  ctx.fillStyle = look.hair;
  ctx.save(); ctx.scale(0.93, 0.93); hairShape(ctx, look.hairStyle, r, true, f.anim || 0); ctx.fill(); ctx.restore();
  // face
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.92 + 2 * s, r + 2 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = look.skin; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.92, r, 0, 0, Math.PI * 2); ctx.fill();
  // jaw point toward facing
  ctx.beginPath(); ctx.moveTo(r * 0.2, r * 0.6); ctx.lineTo(r * 0.75, r * 0.75); ctx.lineTo(r * 0.85, r * 0.2); ctx.fill();
  // eyes
  const ex = r * 0.42, ey = r * 0.05;
  if (look.accessory === 'eyeband') {
    // polished silver eye-band with a small gem at the centre
    ctx.fillStyle = OUT; ctx.fillRect(-r * 0.97, -r * 0.2, r * 1.94, r * 0.34);
    ctx.fillStyle = '#c8cedc'; ctx.fillRect(-r * 0.95, -r * 0.17, r * 1.9, r * 0.28);
    ctx.fillStyle = '#eef2fa'; ctx.fillRect(-r * 0.95, -r * 0.15, r * 1.9, r * 0.07);
    ctx.fillStyle = look.eye; ctx.beginPath(); ctx.moveTo(r * 0.42, -r * 0.2); ctx.lineTo(r * 0.54, -r * 0.03); ctx.lineTo(r * 0.42, r * 0.14); ctx.lineTo(r * 0.3, -r * 0.03); ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(ex, ey, r * 0.2, r * 0.25, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = look.eye; ctx.beginPath(); ctx.ellipse(ex + r * 0.06, ey + r * 0.02, r * 0.12, r * 0.19, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(ex + r * 0.07, ey + r * 0.03, r * 0.06, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex + r * 0.03, ey - r * 0.06, r * 0.04, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = 2.2 * s;
    ctx.beginPath(); ctx.moveTo(ex - r * 0.25, ey - r * 0.32); ctx.lineTo(ex + r * 0.25, ey - r * 0.25); ctx.stroke();
    if (look.marks === 'plaster') {
      // sticking plaster across the cheek
      ctx.save(); ctx.translate(r * 0.2, r * 0.42); ctx.rotate(-0.35);
      ctx.fillStyle = '#f4e2c4'; ctx.fillRect(-r * 0.2, -r * 0.08, r * 0.4, r * 0.16);
      ctx.strokeStyle = '#b89a70'; ctx.lineWidth = 1 * s; ctx.strokeRect(-r * 0.2, -r * 0.08, r * 0.4, r * 0.16);
      ctx.restore();
    }
  }
  if (look.accessory === 'oniStripes') {
    // oni war paint: two red fangs sweeping down from the cheekbone to the jaw
    ctx.fillStyle = '#c8102e';
    for (const k of [0, 1]) {
      ctx.beginPath(); ctx.moveTo(-r * 0.25 + k * r * 0.2, r * 0.22 + k * r * 0.12); ctx.lineTo(r * 0.08 + k * r * 0.2, r * 0.28 + k * r * 0.12);
      ctx.lineTo(-r * 0.05 + k * r * 0.2, r * 0.62 + k * r * 0.06); ctx.closePath(); ctx.fill();
    }
  }
  // mouth
  ctx.strokeStyle = OUT; ctx.lineWidth = 1.6 * s;
  ctx.beginPath(); ctx.moveTo(r * 0.42, r * 0.55); ctx.lineTo(r * 0.62, r * 0.53); ctx.stroke();
  // hair front layer
  ctx.fillStyle = OUT; hairShape(ctx, look.hairStyle, r, false, f.anim || 0); ctx.fill();
  ctx.fillStyle = look.hair; ctx.save(); ctx.translate(0, -1.2 * s); ctx.scale(0.95, 0.95); hairShape(ctx, look.hairStyle, r, false, f.anim || 0); ctx.fill(); ctx.restore();
  // accessories
  if (look.accessory === 'goggles') {
    // flight goggles pushed up on the forehead: elastic strap plus two round lenses
    ctx.fillStyle = look.top2; ctx.fillRect(-r * 0.95, -r * 0.7, r * 1.9, r * 0.2);
    for (const gx of [0.12, 0.6]) {
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(r * gx, -r * 0.62, r * 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8fe8ff'; ctx.beginPath(); ctx.arc(r * gx, -r * 0.62, r * 0.17, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(r * (gx - 0.06), -r * 0.68, r * 0.05, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (look.accessory === 'hairpin') {
    // five-petal flower pin above the ear
    const px = -r * 0.25, py = -r * 0.72;
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(px, py, r * 0.34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = look.accent;
    for (let k = 0; k < 5; k++) { const a = k * 1.2566; ctx.beginPath(); ctx.arc(px + Math.cos(a) * r * 0.15, py + Math.sin(a) * r * 0.15, r * 0.13, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#ffd23a'; ctx.beginPath(); ctx.arc(px, py, r * 0.08, 0, Math.PI * 2); ctx.fill();
  }
  if (look.horns) {
    // two short curved horns
    for (const hxp of [-0.35, 0.4]) {
      ctx.beginPath();
      ctx.moveTo(r * (hxp - 0.18), -r * 0.78); ctx.quadraticCurveTo(r * (hxp - 0.25), -r * 1.35, r * (hxp - 0.05), -r * 1.75);
      ctx.quadraticCurveTo(r * (hxp + 0.02), -r * 1.3, r * (hxp + 0.18), -r * 0.82); ctx.closePath();
      ctx.fillStyle = '#e9dcc4'; ctx.fill(); ctx.lineWidth = 2 * s; ctx.strokeStyle = OUT; ctx.stroke();
    }
  }
  if (look.accessory === 'collar') { ctx.fillStyle = '#141826'; ctx.fillRect(-r * 0.8, r * 0.75, r * 1.6, r * 0.45); }

  ctx.restore();
}

function hairShape(ctx, style, r, back, anim) {
  ctx.beginPath();
  const sway = Math.sin(anim * 0.07) * r * 0.05;
  switch (style) {
    case 'spiky': {
      const spikes = back ? [[-1.3, -0.3], [-1.45, -0.9], [-1.0, -1.5], [-0.3, -1.75], [0.4, -1.65], [1.0, -1.25], [1.25, -0.6]] : [[0.95, -0.4], [0.7, -0.2], [0.55, -0.55], [0.2, -0.25], [0.05, -0.6], [-0.4, -0.3]];
      ctx.moveTo(-r, back ? r * 0.2 : -r * 0.5);
      if (back) {
        for (let i = 0; i < spikes.length; i++) {
          const [sx, sy] = spikes[i];
          const a = Math.atan2(sy, sx);
          ctx.lineTo(Math.cos(a - 0.25) * r * 0.95, Math.sin(a - 0.25) * r * 0.95);
          ctx.lineTo(sx * r + sway, sy * r);
        }
        ctx.lineTo(r * 0.95, -r * 0.1);
        ctx.quadraticCurveTo(0, -r * 0.4, -r, r * 0.2);
      } else {
        ctx.lineTo(-r * 0.9, -r * 0.95); ctx.quadraticCurveTo(0, -r * 1.25, r * 0.95, -r * 0.8);
        for (const [sx, sy] of spikes) ctx.lineTo(sx * r, sy * r);
      }
      break;
    }
    case 'swept': // tall white hair swept up
      if (back) {
        ctx.moveTo(-r * 1.0, r * 0.1);
        ctx.lineTo(-r * 1.25, -r * 0.8); ctx.lineTo(-r * 0.8, -r * 1.2); ctx.lineTo(-r * 0.6, -r * 1.85); ctx.lineTo(-r * 0.1, -r * 1.35);
        ctx.lineTo(r * 0.3, -r * 1.95); ctx.lineTo(r * 0.55, -r * 1.3); ctx.lineTo(r * 1.15, -r * 1.55); ctx.lineTo(r * 1.0, -r * 0.6);
        ctx.quadraticCurveTo(0, -r * 0.6, -r, r * 0.1);
      } else {
        ctx.moveTo(-r * 0.9, -r * 0.3); ctx.quadraticCurveTo(-r * 0.6, -r * 1.2, r * 0.3, -r * 1.05);
        ctx.lineTo(r * 1.0, -r * 0.65); ctx.lineTo(r * 0.75, -r * 0.45); ctx.lineTo(r * 0.5, -r * 0.6); ctx.lineTo(r * 0.3, -r * 0.4);
        ctx.quadraticCurveTo(-r * 0.3, -r * 0.6, -r * 0.9, -r * 0.3);
      }
      break;
    case 'messy':
      if (back) {
        ctx.moveTo(-r, r * 0.1); ctx.lineTo(-r * 1.15, -r * 0.55); ctx.lineTo(-r * 0.85, -r * 0.95); ctx.lineTo(-r * 0.75, -r * 1.3);
        ctx.lineTo(-r * 0.2, -r * 1.15); ctx.lineTo(r * 0.2, -r * 1.4); ctx.lineTo(r * 0.55, -r * 1.1); ctx.lineTo(r * 1.0, -r * 1.05);
        ctx.lineTo(r * 1.0, -r * 0.4); ctx.quadraticCurveTo(0, -r * 0.5, -r, r * 0.1);
      } else {
        ctx.moveTo(-r * 0.9, -r * 0.4); ctx.quadraticCurveTo(-r * 0.4, -r * 1.25, r * 0.6, -r * 1.0);
        ctx.lineTo(r * 1.0, -r * 0.6); ctx.lineTo(r * 0.7, -r * 0.55); ctx.lineTo(r * 0.75, -r * 0.3); ctx.lineTo(r * 0.45, -r * 0.5);
        ctx.lineTo(r * 0.2, -r * 0.3); ctx.lineTo(r * 0.05, -r * 0.55); ctx.quadraticCurveTo(-r * 0.4, -r * 0.6, -r * 0.9, -r * 0.4);
      }
      break;
    case 'topknot': // short cropped hair with a tied topknot and a single long fringe lock
      if (back) {
        ctx.moveTo(-r * 0.95, r * 0.15); ctx.quadraticCurveTo(-r * 1.2, -r * 1.1, r * 0.1, -r * 1.12);
        ctx.quadraticCurveTo(r * 1.1, -r * 1.0, r * 0.98, -r * 0.3); ctx.quadraticCurveTo(0, -r * 0.5, -r * 0.95, r * 0.15);
        // knot and tail
        ctx.moveTo(-r * 0.55, -r * 0.95); ctx.lineTo(-r * 0.35, -r * 1.45); ctx.lineTo(-r * 0.05, -r * 1.42); ctx.lineTo(-r * 0.1, -r * 1.05);
        ctx.moveTo(-r * 0.4, -r * 1.35); ctx.lineTo(-r * 1.25 + sway, -r * 1.15); ctx.lineTo(-r * 1.55 + sway, -r * 0.55); ctx.lineTo(-r * 0.6, -r * 1.05);
      } else {
        ctx.moveTo(-r * 0.85, -r * 0.5); ctx.quadraticCurveTo(-r * 0.1, -r * 1.2, r * 0.85, -r * 0.75);
        ctx.lineTo(r * 0.92, -r * 0.45); ctx.lineTo(r * 0.7, -r * 0.62); ctx.lineTo(r * 0.78, r * 0.15); ctx.lineTo(r * 0.6, -r * 0.6);
        ctx.quadraticCurveTo(-r * 0.1, -r * 0.72, -r * 0.85, -r * 0.5);
      }
      break;
    case 'feather': // layered, swept-back feather cut with pointed tips at the nape
      if (back) {
        ctx.moveTo(-r * 0.7, r * 0.5); ctx.lineTo(-r * 1.5, r * 0.25 + sway); ctx.lineTo(-r * 1.05, r * 0.0); ctx.lineTo(-r * 1.65, -r * 0.4 + sway);
        ctx.lineTo(-r * 1.1, -r * 0.6); ctx.lineTo(-r * 1.45, -r * 1.05 + sway); ctx.lineTo(-r * 0.6, -r * 1.1); ctx.quadraticCurveTo(r * 0.3, -r * 1.35, r * 1.0, -r * 0.7);
        ctx.lineTo(r * 0.95, -r * 0.2); ctx.quadraticCurveTo(0, -r * 0.5, -r * 0.7, r * 0.5);
      } else {
        ctx.moveTo(-r * 0.9, -r * 0.35); ctx.quadraticCurveTo(-r * 0.3, -r * 1.25, r * 0.75, -r * 0.95);
        ctx.lineTo(r * 1.05, -r * 0.4); ctx.lineTo(r * 0.72, -r * 0.55); ctx.lineTo(r * 0.62, -r * 0.2); ctx.lineTo(r * 0.42, -r * 0.55);
        ctx.quadraticCurveTo(-r * 0.3, -r * 0.62, -r * 0.9, -r * 0.35);
      }
      break;
    case 'wild': // big shaggy mane sweeping back and down to the nape
      if (back) {
        ctx.moveTo(-r * 0.5, r * 0.7); ctx.lineTo(-r * 1.9, r * 0.55 + sway); ctx.lineTo(-r * 1.35, r * 0.1); ctx.lineTo(-r * 2.1, -r * 0.35 + sway);
        ctx.lineTo(-r * 1.3, -r * 0.7); ctx.lineTo(-r * 1.75, -r * 1.3 + sway); ctx.lineTo(-r * 0.75, -r * 1.25); ctx.lineTo(-r * 0.55, -r * 1.85);
        ctx.lineTo(-r * 0.05, -r * 1.3); ctx.lineTo(r * 0.45, -r * 1.7); ctx.lineTo(r * 0.6, -r * 1.15); ctx.lineTo(r * 1.15, -r * 1.2);
        ctx.lineTo(r * 1.0, -r * 0.5); ctx.quadraticCurveTo(0, -r * 0.4, -r * 0.5, r * 0.7);
      } else {
        ctx.moveTo(-r * 0.9, -r * 0.35); ctx.quadraticCurveTo(-r * 0.4, -r * 1.3, r * 0.7, -r * 1.0);
        ctx.lineTo(r * 1.1, -r * 0.35); ctx.lineTo(r * 0.8, -r * 0.45); ctx.lineTo(r * 0.85, -r * 0.05); ctx.lineTo(r * 0.55, -r * 0.4);
        ctx.lineTo(r * 0.35, -r * 0.15); ctx.lineTo(r * 0.2, -r * 0.5); ctx.quadraticCurveTo(-r * 0.4, -r * 0.6, -r * 0.9, -r * 0.35);
      }
      break;
    case 'bob':
      if (back) {
        ctx.moveTo(-r * 1.05, r * 0.85); ctx.quadraticCurveTo(-r * 1.35, -r * 1.25, r * 0.2, -r * 1.2);
        ctx.quadraticCurveTo(r * 1.25, -r * 1.0, r * 0.95, r * 0.3); ctx.lineTo(r * 0.7, r * 0.7); ctx.lineTo(-r * 0.2, r * 0.4); ctx.closePath();
      } else {
        ctx.moveTo(-r * 0.9, -r * 0.2); ctx.quadraticCurveTo(-r * 0.5, -r * 1.2, r * 0.6, -r * 0.95);
        ctx.quadraticCurveTo(r * 1.05, -r * 0.7, r * 1.0, -r * 0.05); ctx.lineTo(r * 0.75, -r * 0.4); ctx.lineTo(r * 0.3, -r * 0.55);
        ctx.quadraticCurveTo(-r * 0.3, -r * 0.5, -r * 0.9, -r * 0.2);
      }
      break;
    case 'undercut':
      if (back) {
        ctx.moveTo(-r * 0.95, -r * 0.1); ctx.lineTo(-r * 1.0, -r * 0.8); ctx.lineTo(-r * 0.6, -r * 1.35); ctx.lineTo(-r * 0.1, -r * 1.2);
        ctx.lineTo(r * 0.35, -r * 1.45); ctx.lineTo(r * 0.75, -r * 1.05); ctx.lineTo(r * 1.0, -r * 0.6); ctx.quadraticCurveTo(0, -r * 0.6, -r * 0.95, -r * 0.1);
      } else {
        ctx.moveTo(-r * 0.85, -r * 0.55); ctx.quadraticCurveTo(-r * 0.2, -r * 1.25, r * 0.8, -r * 0.85);
        ctx.lineTo(r * 0.95, -r * 0.55); ctx.lineTo(r * 0.6, -r * 0.7); ctx.quadraticCurveTo(-r * 0.1, -r * 0.75, -r * 0.85, -r * 0.55);
      }
      break;
    case 'long':
      if (back) {
        ctx.moveTo(-r * 1.0, r * 0.2); ctx.quadraticCurveTo(-r * 1.25, -r * 1.25, r * 0.1, -r * 1.15);
        ctx.quadraticCurveTo(r * 1.15, -r * 1.0, r * 0.95, -r * 0.2);
        ctx.lineTo(r * 0.4, -r * 0.3); ctx.lineTo(-r * 0.6, r * 0.3);
        ctx.lineTo(-r * 1.6 + sway, r * 2.3); ctx.lineTo(-r * 1.8 + sway, r * 2.1); ctx.closePath();
      } else {
        ctx.moveTo(-r * 0.9, -r * 0.3); ctx.quadraticCurveTo(-r * 0.4, -r * 1.2, r * 0.55, -r * 1.0);
        ctx.quadraticCurveTo(r * 1.05, -r * 0.75, r * 1.05, r * 0.7); ctx.lineTo(r * 0.85, r * 0.65); ctx.lineTo(r * 0.82, -r * 0.4);
        ctx.lineTo(r * 0.35, -r * 0.6); ctx.quadraticCurveTo(-r * 0.3, -r * 0.65, -r * 0.9, -r * 0.3);
      }
      break;
    default:
      ctx.arc(0, -r * 0.3, r, Math.PI, 0);
  }
}

export function shadeColor(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (amt < 0) { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
  else { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// Bust portrait used by select screen, VS screen and super cut-in.
export function drawPortrait(ctx, def, cx, cy, size, facing = 1, anim = 0) {
  const s = size / 60;
  const fake = { def, anim, facing };
  ctx.save();
  // shoulders
  ctx.fillStyle = OUT;
  ctx.beginPath(); ctx.ellipse(cx, cy + 46 * s, 40 * s, 26 * s, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = def.look.top;
  ctx.beginPath(); ctx.ellipse(cx, cy + 47 * s, 37 * s, 23 * s, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = def.look.top2;
  ctx.fillRect(cx - 6 * s, cy + 26 * s, 12 * s, 22 * s);
  ctx.fillStyle = def.look.skin; ctx.fillRect(cx - 7 * s, cy + 12 * s, 14 * s, 14 * s);
  const L = def.look;
  if (L.weapon === 'katana') {
    ctx.lineCap = 'butt';
    ctx.strokeStyle = OUT; ctx.lineWidth = 7 * s; ctx.beginPath(); ctx.moveTo(cx + 26 * s * facing, cy + 40 * s); ctx.lineTo(cx - 30 * s * facing, cy - 22 * s); ctx.stroke();
    ctx.strokeStyle = '#e8e4f2'; ctx.lineWidth = 4 * s; ctx.stroke();
    ctx.strokeStyle = '#d8c070'; ctx.lineWidth = 9 * s; ctx.beginPath(); ctx.moveTo(cx - 14 * s * facing, cy - 2 * s); ctx.lineTo(cx - 20 * s * facing, cy - 10 * s); ctx.stroke();
  }
  if (L.accessory === 'cloak') {
    ctx.fillStyle = OUT;
    for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + d * 8 * s, cy + 28 * s); ctx.lineTo(cx + d * 26 * s, cy + 26 * s); ctx.lineTo(cx + d * 24 * s, cy - 6 * s); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = L.top2;
    for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + d * 10 * s, cy + 25 * s); ctx.lineTo(cx + d * 23 * s, cy + 23 * s); ctx.lineTo(cx + d * 22 * s, cy - 1 * s); ctx.closePath(); ctx.fill(); }
  }
  drawHead(ctx, fake, cx, cy, s * 1.0, facing, 0, true);
  if (L.accessory === 'scarf') {
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.ellipse(cx, cy + 22 * s, 20 * s, 9 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = L.accent; ctx.beginPath(); ctx.ellipse(cx, cy + 22 * s, 17.5 * s, 6.5 * s, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
