// Canvas renderer: camera, stage, fighters, projectiles, particles, HUD, cut-ins, announcer text.
import { STAGE_W, ROUND_TIME, FPS } from './sim.js';
import { drawFighter, drawPortrait, shadeColor } from './fighterArt.js';
import { drawStage, STAGES } from './stages.js';

const MAX_PARTICLES = 420;
const VIEW_H = 470;        // world units visible vertically
const FLOOR_MARGIN = 92;   // world units below floor (room for thumbs in landscape)

export const SCALE_MIN = 1, SCALE_MAX = 2;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const R = {
    canvas, ctx, dpr: 1, scale: 0, cap: 2, w: 0, h: 0, rect: { x: 0, y: 0, w: 0, h: 0 },
    cam: { x: STAGE_W / 2, zoom: 1 }, particles: [], flash: 0, flashColor: '#fff', texts: [],
    time: 0, comboShow: [null, null], off: document.createElement('canvas'),
  };
  R.offCtx = R.off.getContext('2d');
  return R;
}

// The backing store uses its own render scale (adaptive, see main.js), capped by the device pixel ratio and 2.
export function resize(R, cssW, cssH, gameRect) {
  R.cap = Math.max(SCALE_MIN, Math.min(window.devicePixelRatio || 1, SCALE_MAX));
  if (!R.scale) R.scale = R.cap;
  R.w = cssW; R.h = cssH;
  R.canvas.style.width = cssW + 'px'; R.canvas.style.height = cssH + 'px';
  R.rect = gameRect;
  setRenderScale(R, R.scale, true);
}

export function setRenderScale(R, scale, force = false) {
  const sc = Math.max(Math.min(SCALE_MIN, R.cap), Math.min(R.cap, scale));
  if (!force && sc === R.scale) return false;
  R.scale = sc; R.dpr = sc;
  R.canvas.width = Math.round(R.w * sc); R.canvas.height = Math.round(R.h * sc);
  return true;
}

export function hudMetrics(rect, opts = {}) {
  const pad = Math.max(10, opts.safeTop || 0);
  const barH = Math.max(14, Math.min(22, rect.h * 0.045));
  const fs = Math.max(12, Math.min(18, rect.w / 48));
  const top = rect.y + pad + 4;
  const mH = Math.max(8, barH * 0.55);
  return { pad, barH, fs, top, mH, barsBottom: top + barH + fs * 1.4, bottom: top + barH + fs * 1.9 + Math.max(mH, 16) + 4 };
}

function computeView(R, m, opts = {}) {
  const rect = R.rect;
  const [a, b] = m.p;
  const sep = Math.abs(a.x - b.x);
  const baseS = rect.h / VIEW_H;
  const padR = opts.padRight || 0; // CSS px on the right kept clear of fighters (landscape touch buttons)
  let s = baseS;
  const need = sep + (rect.w > rect.h * 1.4 ? 640 : 380); // landscape: keep fighters clear of the thumb buttons
  if (need * s > rect.w) s = rect.w / need;
  // zoom out a little while someone is high in the air, so heads stay below the health bars
  const hud = hudMetrics(rect, opts);
  const topNeed = Math.max(a.y, b.y) + 175;
  const sAir = (rect.y + rect.h - hud.barsBottom) / (topNeed + FLOOR_MARGIN);
  if (sAir < s) s = sAir;
  const sMin = rect.w / STAGE_W;
  s = Math.max(s, sMin); // never zoom out past the stage width
  // smooth zoom
  R.cam.zoom += (s - R.cam.zoom) * 0.12;
  if (!isFinite(R.cam.zoom) || R.cam.zoom <= 0) R.cam.zoom = s;
  s = R.cam.zoom;
  const visW = rect.w / s;
  let cx = (a.x + b.x) / 2;
  R.cam.x += (cx - R.cam.x) * 0.15;
  // the view may run past the right stage edge by padR, so a cornered fighter is never under the buttons
  // keep the right-most fighter (and a body lying on the floor) clear of the thumb buttons
  const right = Math.max(a.x, b.x) + 110 + padR / s;
  if (padR && R.cam.x + visW / 2 < right) R.cam.x += (right - visW / 2 - R.cam.x) * 0.3;
  R.cam.x = Math.max(visW / 2, Math.min(STAGE_W - visW / 2 + (padR ? padR / s + 120 : 0), R.cam.x));
  const x0 = R.cam.x - visW / 2;
  const groundY = rect.y + rect.h - FLOOR_MARGIN * s;
  return { rect, s, x0, groundY, visW, baseS, baseGroundY: rect.y + rect.h - FLOOR_MARGIN * baseS, sMin, x0Max: STAGE_W + (padR ? padR / sMin + 120 : 0), hud };
}

const toScreen = (v, x, y) => [v.rect.x + (x - v.x0) * v.s, v.groundY - y * v.s];

// Screen boxes around each fighter's head and shoulders (hair, horns and a raised victory fist included).
// HUD text is placed so it never overlaps these.
function headBoxes(v, m) {
  return m.p.map(f => {
    const flat = (f.state === 'down' || f.state === 'ko') && f.y <= 0;
    const [x, y0] = toScreen(v, f.x, f.y + (flat ? 70 : 205));
    const y1 = toScreen(v, f.x, f.y + (flat ? 0 : 120))[1];
    const hw = (flat ? 120 : 58) * v.s;
    return { x0: x - hw, x1: x + hw, y0, y1 };
  });
}
const overlaps = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

// ---------- particles ----------
function addP(R, p) {
  if (R.particles.length >= MAX_PARTICLES) R.particles.shift();
  p.age = 0; R.particles.push(p);
}
const AURAS = {};
export function onEvent(R, e, m) {
  const r = Math.random;
  switch (e.type) {
    case 'hit': {
      const n = 6 + e.power * 6;
      const col = e.power >= 3 ? '#ffe36a' : e.power === 2 ? '#ffd0a0' : '#ffffff';
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2, sp = 4 + r() * (6 + e.power * 4);
        addP(R, { type: 'spark', x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 12 + r() * 10, color: col, size: 2 + e.power });
      }
      addP(R, { type: 'ring', x: e.x, y: e.y, life: 12 + e.power * 3, size: 20 + e.power * 22, color: e.power >= 2 ? '#ffb347' : '#ffffff' });
      addP(R, { type: 'star', x: e.x, y: e.y, life: 8, size: 26 + e.power * 16, color: '#fff', rot: r() * 3 });
      if (e.fx === 'spark') {
        R.flash = 10; R.flashColor = '#000';
        for (let i = 0; i < 18; i++) addP(R, { type: 'bolt', x: e.x, y: e.y, a: r() * Math.PI * 2, len: 80 + r() * 140, life: 18, color: i % 2 ? '#ff1030' : '#111' });
        addText(R, 'EMBER BREAK!', e.x, e.y + 80, '#ff2040', 40);
      }
      if (e.power >= 2) R.flash = Math.max(R.flash, 3);
      if (e.fx === 'lightning' || e.fx === 'dragon') for (let i = 0; i < 4; i++) addP(R, { type: 'bolt', x: e.x, y: e.y, a: r() * Math.PI * 2, len: 50 + r() * 60, life: 10, color: '#bfe8ff' });
      if (e.fx === 'petals' || e.fx === 'quake' || e.fx === 'tempest') for (let i = 0; i < 8; i++) addP(R, { type: 'petal', x: e.x, y: e.y, vx: (r() - 0.5) * 8, vy: r() * 8, life: 40, color: '#ffb0d0', rot: r() * 6 });
      break;
    }
    case 'block':
      addP(R, { type: 'shield', x: e.x, y: e.y, life: 12, size: 34, color: '#7fd8ff' });
      for (let i = 0; i < 5; i++) addP(R, { type: 'spark', x: e.x, y: e.y, vx: (r() - 0.5) * 6, vy: (r() - 0.5) * 6, life: 10, color: '#9fe0ff', size: 2 });
      break;
    case 'land': case 'jump': case 'dash':
      for (let i = 0; i < (e.heavy ? 12 : 5); i++) addP(R, { type: 'dust', x: e.x + (r() - 0.5) * 40, y: 2, vx: (r() - 0.5) * 4, vy: r() * 2, life: 22 + r() * 10, size: 8 + r() * 10, color: 'rgba(230,220,210,0.5)' });
      break;
    case 'teleport':
      for (let i = 0; i < 14; i++) addP(R, { type: 'dust', x: e.x + (r() - 0.5) * 70, y: 40 + r() * 120, vx: (r() - 0.5) * 3, vy: r() * 2, life: 26, size: 16 + r() * 14, color: 'rgba(240,240,255,0.6)' });
      break;
    case 'quake':
      for (let i = 0; i < 22; i++) addP(R, { type: 'rock', x: e.x + (r() - 0.5) * 300, y: 0, vx: (r() - 0.5) * 6, vy: 6 + r() * 10, life: 40, size: 5 + r() * 8, color: '#8a6a5a' });
      addP(R, { type: 'crack', x: e.x, y: 0, life: 50, size: 180 });
      break;
    case 'special': {
      const f = m.p[e.side];
      AURAS[e.side] = 20;
      addText(R, e.name, f.x, 225, f.def.look.aura, 22, true);
      if (e.fx === 'crows') for (let i = 0; i < 10; i++) addP(R, { type: 'crow', x: f.x, y: 100 + r() * 60, vx: (r() - 0.5) * 10, vy: 2 + r() * 5, life: 40, size: 10 });
      break;
    }
    case 'super': {
      R.cutin = { side: e.side, name: e.name, t: 0, id: e.id };
      break;
    }
    case 'counter':
      addText(R, 'COUNTER!', e.x, e.y + 90, '#7fe3ff', 30);
      R.flash = 4; R.flashColor = '#bff';
      break;
    case 'throw':
      addText(R, 'THROW', e.x, 225, '#ffd84a', 24, true);
      break;
    case 'tech':
      addText(R, 'TECH!', e.x, 225, '#9fffb0', 26, true);
      for (let i = 0; i < 10; i++) { const a = r() * 6.28; addP(R, { type: 'spark', x: e.x, y: e.y, vx: Math.cos(a) * 7, vy: Math.sin(a) * 7, life: 12, color: '#bfffd0', size: 3 }); }
      break;
    case 'punish':
      addText(R, 'PUNISH!', e.x, e.y + 70, '#ffb347', 26, true);
      break;
    case 'clash':
      for (let i = 0; i < 16; i++) { const a = r() * 6.28; addP(R, { type: 'spark', x: e.x, y: e.y, vx: Math.cos(a) * 9, vy: Math.sin(a) * 9, life: 16, color: '#fff', size: 3 }); }
      break;
    case 'ko':
      R.flash = 14; R.flashColor = '#fff';
      break;
  }
}

// clampHud: keep this callout below the HUD (special names, throw/tech/punish labels)
function addText(R, text, x, y, color, size, clampHud = false) {
  R.texts.push({ text, x, y, color, size, age: 0, life: 60, clampHud });
  if (R.texts.length > 8) R.texts.shift();
}

function stepParticles(R) {
  for (const p of R.particles) {
    p.age++;
    if (p.vx !== undefined) { p.x += p.vx; p.y += p.vy; }
    if (p.type === 'spark') { p.vx *= 0.86; p.vy *= 0.86; }
    if (p.type === 'dust') { p.vx *= 0.92; p.vy *= 0.92; p.size *= 1.02; }
    if (p.type === 'rock') { p.vy -= 0.8; if (p.y < 0) { p.y = 0; p.vy *= -0.3; p.vx *= 0.7; } }
    if (p.type === 'petal') { p.vy -= 0.15; p.vx *= 0.97; p.rot += 0.1; }
    if (p.type === 'crow') { p.vy += 0.1; }
  }
  R.particles = R.particles.filter(p => p.age < p.life);
  for (const t of R.texts) t.age++;
  R.texts = R.texts.filter(t => t.age < t.life);
}

function drawParticles(R, v) {
  const ctx = R.ctx;
  for (const p of R.particles) {
    const [x, y] = toScreen(v, p.x, p.y);
    const k = 1 - p.age / p.life;
    const s = v.s;
    switch (p.type) {
      case 'spark':
        ctx.strokeStyle = p.color; ctx.lineWidth = p.size * s; ctx.globalAlpha = k;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - p.vx * 2.2 * s, y + p.vy * 2.2 * s); ctx.stroke();
        break;
      case 'ring':
        ctx.strokeStyle = p.color; ctx.lineWidth = 4 * s * k; ctx.globalAlpha = k;
        ctx.beginPath(); ctx.arc(x, y, p.size * (1.3 - k) * s * 1.6, 0, Math.PI * 2); ctx.stroke();
        break;
      case 'star': {
        ctx.fillStyle = p.color; ctx.globalAlpha = k;
        ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot);
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2, rr = (i % 2 ? 0.25 : 1) * p.size * s * (0.6 + k * 0.6);
          ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.fill(); ctx.restore();
        break;
      }
      case 'shield':
        ctx.strokeStyle = p.color; ctx.lineWidth = 3 * s; ctx.globalAlpha = k;
        ctx.beginPath();
        for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI * 2 + 0.5; ctx.lineTo(x + Math.cos(a) * p.size * s, y + Math.sin(a) * p.size * s); }
        ctx.stroke(); ctx.fillStyle = 'rgba(120,210,255,0.25)'; ctx.fill();
        break;
      case 'dust':
        ctx.fillStyle = p.color; ctx.globalAlpha = k * 0.8;
        ctx.beginPath(); ctx.arc(x, y, p.size * s, 0, Math.PI * 2); ctx.fill();
        break;
      case 'rock':
        ctx.fillStyle = p.color; ctx.globalAlpha = Math.min(1, k * 2);
        ctx.fillRect(x - p.size * s / 2, y - p.size * s / 2, p.size * s, p.size * s);
        break;
      case 'crack':
        ctx.strokeStyle = '#1a0c08'; ctx.lineWidth = 3 * s; ctx.globalAlpha = k;
        ctx.beginPath();
        for (let i = -4; i <= 4; i++) { ctx.moveTo(x, y); ctx.lineTo(x + i * p.size / 4 * s, y + (Math.abs(i) % 2 ? 6 : 12) * s); }
        ctx.stroke();
        break;
      case 'bolt':
        ctx.strokeStyle = p.color; ctx.lineWidth = 3 * s; ctx.globalAlpha = k;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let i = 1; i <= 5; i++) {
          const d = p.len * i / 5 * s;
          ctx.lineTo(x + Math.cos(p.a) * d + (Math.random() - 0.5) * 14 * s, y + Math.sin(p.a) * d + (Math.random() - 0.5) * 14 * s);
        }
        ctx.stroke();
        break;
      case 'petal':
        ctx.fillStyle = p.color; ctx.globalAlpha = k;
        ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot); ctx.beginPath(); ctx.ellipse(0, 0, 6 * s, 3 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        break;
      case 'crow':
        drawCrow(ctx, x, y, p.size * s, p.age, k);
        break;
    }
  }
  ctx.globalAlpha = 1;
}

function drawCrow(ctx, x, y, sz, age, alpha) {
  ctx.globalAlpha = alpha; ctx.fillStyle = '#08080c';
  const flap = Math.sin(age * 0.6) * sz * 0.8;
  ctx.beginPath(); ctx.moveTo(x - sz * 1.6, y - flap); ctx.lineTo(x, y + sz * 0.3); ctx.lineTo(x + sz * 1.6, y - flap); ctx.lineTo(x, y - sz * 0.2); ctx.fill();
  ctx.fillStyle = '#ff2030'; ctx.fillRect(x + sz * 0.15, y - sz * 0.1, sz * 0.2, sz * 0.2);
}

// ---------- projectiles ----------
function drawProjectile(R, v, p, t) {
  const ctx = R.ctx, s = v.s;
  const [x, yb] = toScreen(v, p.x, p.y);
  const cy = yb - p.h / 2 * s;
  const w = p.w * s, h = p.h * s;
  const k = Math.min(1, (p.life - p.age) / 10);
  ctx.save(); ctx.globalAlpha = k;
  switch (p.kind) {
    case 'well': {
      const g = ctx.createRadialGradient(x, cy, 2, x, cy, w * 0.9);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, '#5fb0ff'); g.addColorStop(0.6, 'rgba(30,60,200,0.7)'); g.addColorStop(1, 'rgba(20,20,120,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, cy, w * 0.9, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(160,210,255,0.7)'; ctx.lineWidth = 2 * s;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(x, cy, w * (0.5 + i * 0.2), w * 0.18, t * 0.1 + i, 0, Math.PI * 2); ctx.stroke(); }
      break;
    }
    case 'fire': {
      for (let i = 4; i >= 0; i--) {
        ctx.fillStyle = ['#fff6b0', '#ffd040', '#ff8a20', '#e83a10', 'rgba(160,20,0,0.5)'][4 - i];
        ctx.beginPath(); ctx.arc(x - p.facing * i * 12 * s, cy + Math.sin(t * 0.4 + i) * 4 * s, w * 0.5 * (1 - i * 0.12), 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'hound': {
      ctx.translate(x, yb); ctx.scale(p.facing, 1);
      const run = Math.sin(t * 0.6) * 6 * s;
      ctx.fillStyle = '#05050a';
      ctx.beginPath(); ctx.ellipse(0, -h * 0.55, w * 0.42, h * 0.3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(w * 0.3, -h * 0.7); ctx.lineTo(w * 0.55, -h * 0.75); ctx.lineTo(w * 0.5, -h * 0.5); ctx.lineTo(w * 0.25, -h * 0.4); ctx.fill();
      ctx.beginPath(); ctx.moveTo(w * 0.32, -h * 0.85); ctx.lineTo(w * 0.36, -h * 1.1); ctx.lineTo(w * 0.42, -h * 0.82); ctx.fill();
      ctx.fillRect(-w * 0.3 + run, -h * 0.35, 6 * s, h * 0.35); ctx.fillRect(w * 0.15 - run, -h * 0.35, 6 * s, h * 0.35);
      ctx.fillStyle = '#fff'; ctx.fillRect(w * 0.4, -h * 0.72, 4 * s, 3 * s);
      ctx.fillStyle = 'rgba(20,20,40,0.5)'; ctx.fillRect(-w * 0.9, -h * 0.65, w * 0.5, h * 0.2);
      break;
    }
    case 'slash': {
      ctx.translate(x, cy); ctx.scale(p.facing, 1);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5 * s; ctx.shadowColor = '#ff3050'; ctx.shadowBlur = 10 * s;
      ctx.beginPath(); ctx.arc(-w * 0.4, 0, h * 0.5, -1.1, 1.1); ctx.stroke();
      ctx.lineWidth = 2 * s; ctx.beginPath(); ctx.arc(-w * 0.6, 0, h * 0.45, -1.0, 1.0); ctx.stroke();
      break;
    }
    case 'dragon': {
      if (p.age < p.delay) {
        ctx.fillStyle = `rgba(160,220,255,${0.2 + 0.3 * Math.sin(t * 0.8)})`;
        ctx.fillRect(x - w / 2, v.rect.y, w, yb - v.rect.y);
        ctx.strokeStyle = '#bfe8ff'; ctx.lineWidth = 2 * s; ctx.beginPath(); ctx.ellipse(x, yb, w * 0.6, 10 * s, 0, 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(200,240,255,0.9)'; ctx.fillRect(x - w * 0.25, v.rect.y, w * 0.5, yb - v.rect.y);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 6 * s; ctx.beginPath(); ctx.moveTo(x, v.rect.y);
        for (let yy = v.rect.y; yy < yb; yy += 40 * s) ctx.lineTo(x + (Math.random() - 0.5) * w * 0.8, yy);
        ctx.lineTo(x, yb); ctx.stroke();
        // dragon head
        ctx.fillStyle = '#e0f6ff'; ctx.beginPath(); ctx.moveTo(x - w * 0.6, yb - h * 0.5); ctx.lineTo(x + w * 0.6, yb - h * 0.55); ctx.lineTo(x, yb - h * 0.3); ctx.fill();
        R.flash = Math.max(R.flash, 2); R.flashColor = '#cdf';
      }
      break;
    }
    default:
      ctx.fillStyle = '#fff'; ctx.fillRect(x - w / 2, cy - h / 2, w, h);
  }
  ctx.restore();
}

// Big signature-move visuals attached to an attacking fighter
function drawMoveFx(R, v, f, t) {
  const mv = f.move; if (!mv || f.state !== 'attack') return;
  const ctx = R.ctx, s = v.s;
  const active = f.mf >= mv.startup && f.mf < mv.startup + mv.active;
  const [fx, fy] = toScreen(v, f.x, f.y);
  const charge = f.mf < mv.startup;
  if ((mv.special || mv.super) && charge) {
    // aura
    const g = ctx.createRadialGradient(fx, fy - 85 * s, 10 * s, fx, fy - 85 * s, 120 * s);
    g.addColorStop(0, hexA(f.def.look.aura, 0.0)); g.addColorStop(0.6, hexA(f.def.look.aura, 0.28)); g.addColorStop(1, hexA(f.def.look.aura, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(fx, fy - 85 * s, 90 * s, 130 * s, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (!active && !(mv.fx === 'prismlance' && f.mf > mv.startup - 18)) return;
  switch (mv.fx) {
    case 'orb': { const hx = fx + f.facing * 70 * s, hy = fy - 100 * s;
      const g = ctx.createRadialGradient(hx, hy, 2, hx, hy, 36 * s); g.addColorStop(0, '#fff'); g.addColorStop(0.4, '#7fd0ff'); g.addColorStop(1, 'rgba(60,140,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(hx, hy, 36 * s, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#e0f4ff'; ctx.lineWidth = 2 * s; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(hx, hy, (12 + i * 7) * s, t * 0.4 + i * 2, t * 0.4 + i * 2 + 3.5); ctx.stroke(); }
      break; }
    case 'clones': {
      for (let i = 0; i < 3; i++) {
        const off = ((t * 7 + i * 47) % 140 - 70);
        drawFighter(ctx, { ...f, state: 'attack', anim: f.anim + i * 10, mf: mv.startup + ((f.mf + i * 2) % 6) }, fx + off * s * f.facing, fy - (i % 2) * 30 * s, s, { alpha: 0.55 });
      }
      break; }
    case 'prismlance': {
      const len = 1500 * s, y = fy - 115 * s, x0 = fx + f.facing * 40 * s;
      const grow = Math.min(1, (f.mf - mv.startup + 18) / 22);
      const hgt = 170 * s * (active ? 1 : grow * 0.4);
      const g = ctx.createLinearGradient(0, y - hgt / 2, 0, y + hgt / 2);
      g.addColorStop(0, 'rgba(120,40,220,0)'); g.addColorStop(0.3, 'rgba(170,80,255,0.85)'); g.addColorStop(0.5, '#fff'); g.addColorStop(0.7, 'rgba(170,80,255,0.85)'); g.addColorStop(1, 'rgba(120,40,220,0)');
      ctx.fillStyle = g;
      ctx.fillRect(f.facing > 0 ? x0 : x0 - len * grow, y - hgt / 2, len * grow, hgt);
      ctx.fillStyle = '#e8d0ff'; ctx.beginPath(); ctx.arc(x0, y, hgt * 0.45 + 10 * s, 0, Math.PI * 2); ctx.fill();
      if (active) { R.flash = Math.max(R.flash, 1); R.flashColor = '#c9f'; }
      break; }
    case 'carnage': {
      ctx.save(); ctx.fillStyle = 'rgba(60,0,10,0.35)'; ctx.fillRect(v.rect.x, v.rect.y, v.rect.w, v.rect.h);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5 * s;
      for (let i = 0; i < 14; i++) {
        const x = v.rect.x + Math.random() * v.rect.w, y = v.rect.y + Math.random() * v.rect.h, l = (40 + Math.random() * 120) * s, a = Math.random() * 3;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
      }
      ctx.restore(); break; }
    case 'abyss': { // Ink Abyss: the floor floods with violet-rimmed ink and tendrils lash up across the screen
      const rc = v.rect, k = Math.min(1, (f.mf - mv.startup + 2) / 6);
      ctx.save();
      ctx.fillStyle = `rgba(40,10,90,${0.55 * k})`; ctx.fillRect(rc.x, rc.y, rc.w, rc.h);
      const lvl = (50 + 40 * k) * s;
      ctx.beginPath(); ctx.moveTo(rc.x, rc.y + rc.h);
      for (let x = 0; x <= rc.w + 20; x += 18 * s) ctx.lineTo(rc.x + x, v.groundY - lvl - (Math.sin(x * 0.04 + t * 0.3) * 14 + Math.sin(x * 0.11 - t * 0.2) * 9) * s);
      ctx.lineTo(rc.x + rc.w, rc.y + rc.h); ctx.closePath();
      ctx.fillStyle = '#07040f'; ctx.fill();
      ctx.strokeStyle = '#b48cff'; ctx.lineWidth = 3 * s; ctx.stroke();
      // tendrils
      for (let i = 0; i < 12; i++) {
        const bx = rc.x + ((i * 157 + 40) % rc.w), hgt = (v.groundY - rc.y) * (0.5 + ((i * 53) % 40) / 100) * k;
        const sway = Math.sin(t * 0.25 + i) * 30 * s;
        ctx.beginPath(); ctx.moveTo(bx - 12 * s, v.groundY - lvl + 10 * s);
        ctx.quadraticCurveTo(bx + sway, v.groundY - lvl - hgt * 0.6, bx + sway * 1.6, v.groundY - lvl - hgt);
        ctx.quadraticCurveTo(bx + sway + 6 * s, v.groundY - lvl - hgt * 0.5, bx + 12 * s, v.groundY - lvl + 10 * s);
        ctx.fillStyle = '#07040f'; ctx.fill(); ctx.strokeStyle = '#9d6bff'; ctx.lineWidth = 2.5 * s; ctx.stroke();
      }
      // glowing eyes in the ink
      ctx.fillStyle = '#e8d8ff';
      for (let i = 0; i < 7; i++) { const ex = rc.x + ((i * 211 + t * 2) % rc.w); ctx.fillRect(ex, v.groundY - lvl * 0.5, 6 * s, 3 * s); ctx.fillRect(ex + 10 * s, v.groundY - lvl * 0.5, 6 * s, 3 * s); }
      ctx.restore();
      break; }
    case 'reverie': { // Raven Reverie: the world sinks into a violet night under a pale crescent, feathers and crows swirl
      const rc = v.rect, k = Math.min(1, (f.mf - mv.startup + 3) / 5);
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = `rgba(110,70,210,${0.9 * k})`; ctx.fillRect(rc.x, rc.y, rc.w, rc.h);
      ctx.globalCompositeOperation = 'source-over';
      const mx = rc.x + rc.w * 0.5, my = rc.y + rc.h * 0.34, mr = Math.min(rc.w, rc.h) * 0.3 * k;
      ctx.fillStyle = 'rgba(236,226,255,0.95)'; ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(40,20,90,0.98)'; ctx.beginPath(); ctx.arc(mx + mr * 0.42, my - mr * 0.18, mr * 0.9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(220,200,255,0.8)';
      for (let i = 0; i < 26; i++) {
        const px = rc.x + ((i * 83 + t * (3 + i % 4)) % (rc.w + 40)) - 20, py = rc.y + ((i * 47 + t * (1.5 + i % 3)) % rc.h);
        ctx.beginPath(); ctx.ellipse(px, py, 7 * s, 2.2 * s, t * 0.08 + i, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 16; i++) drawCrow(ctx, rc.x + ((i * 97 + t * (4 + i % 3)) % (rc.w + 60)) - 30, my + Math.sin(t * 0.1 + i) * rc.h * 0.3, (9 + i % 4) * s, t + i * 3, 0.95);
      ctx.restore();
      break; }
    case 'tempest': { // Blossom Tempest: pink wash and a petal storm across the whole screen
      const rc = v.rect;
      ctx.save();
      ctx.fillStyle = 'rgba(255,150,200,0.22)'; ctx.fillRect(rc.x, rc.y, rc.w, rc.h);
      for (let i = 0; i < 70; i++) {
        const px = rc.x + ((i * 61 + t * (9 + (i % 5) * 2)) % (rc.w + 40)) - 20;
        const py = rc.y + ((i * 37 + Math.sin(t * 0.07 + i) * 40 + t * (1 + i % 3)) % rc.h);
        ctx.fillStyle = i % 3 ? '#ffb0d0' : '#fff0f6';
        ctx.beginPath(); ctx.ellipse(px, py, 7 * s, 3.5 * s, t * 0.15 + i, 0, Math.PI * 2); ctx.fill();
      }
      const hx = fx + f.facing * 50 * s;
      ctx.fillStyle = 'rgba(255,170,200,0.5)'; ctx.beginPath(); ctx.ellipse(hx, fy, 160 * s, 20 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      break; }
    case 'hexfist': case 'spark': {
      const hx = fx + f.facing * 70 * s, hy = fy - 100 * s;
      ctx.strokeStyle = mv.fx === 'spark' ? '#ff1030' : '#ff4d6d'; ctx.lineWidth = 3 * s;
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + (Math.random() - 0.5) * 70 * s, hy + (Math.random() - 0.5) * 70 * s); ctx.stroke(); }
      break; }
    case 'lightning': {
      const hx = fx + f.facing * 60 * s, hy = fy - 100 * s;
      ctx.strokeStyle = '#d0f0ff'; ctx.lineWidth = 3 * s;
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(hx, hy); let x = hx, y = hy; for (let j = 0; j < 4; j++) { x -= f.facing * (10 + Math.random() * 20) * s; y += (Math.random() - 0.5) * 30 * s; ctx.lineTo(x, y); } ctx.stroke(); }
      break; }
    case 'quake': case 'petals': {
      const hx = fx + f.facing * 50 * s;
      ctx.fillStyle = 'rgba(255,170,200,0.5)'; ctx.beginPath(); ctx.ellipse(hx, fy, 140 * s, 18 * s, 0, 0, Math.PI * 2); ctx.fill();
      break; }
    case 'slash': {
      const hx = fx + f.facing * 70 * s, hy = fy - 90 * s;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 6 * s; ctx.beginPath(); ctx.arc(hx - f.facing * 30 * s, hy, 70 * s, -1.2, 1.2); ctx.stroke();
      break; }
    case 'veil': {
      ctx.strokeStyle = 'rgba(140,220,255,0.8)'; ctx.lineWidth = 2 * s;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(fx, fy - 90 * s, (70 + i * 14 + (t % 10)) * s, 0, Math.PI * 2); ctx.stroke(); }
      break; }
    case 'crows': {
      for (let i = 0; i < 6; i++) drawCrow(ctx, fx + Math.cos(t * 0.2 + i) * 90 * s, fy - (80 + Math.sin(t * 0.3 + i * 2) * 60) * s, 10 * s, t + i * 5, 1);
      break; }
    case 'feathers': case 'smoke': default: break;
  }
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function drawShadow(ctx, v, f) {
  const [x, y] = toScreen(v, f.x, 0);
  const k = Math.max(0.3, 1 - f.y / 300);
  ctx.fillStyle = `rgba(0,0,0,${0.35 * k})`;
  ctx.beginPath(); ctx.ellipse(x, y + 2 * v.s, 44 * v.s * k, 9 * v.s * k, 0, 0, Math.PI * 2); ctx.fill();
}

function drawFighterWithFlash(R, v, f) {
  const ctx = R.ctx;
  const [x, y] = toScreen(v, f.x, f.y);
  if (f.flash > 0 || (f.invuln > 0 && f.state === 'getup')) {
    // render to offscreen, tint white, composite
    const size = Math.ceil(360 * v.s);
    const off = R.off; if (off.width < size) { off.width = size; off.height = size; }
    const oc = R.offCtx; oc.setTransform(1, 0, 0, 1, 0, 0); oc.clearRect(0, 0, off.width, off.height);
    oc.globalCompositeOperation = 'source-over';
    drawFighter(oc, f, size / 2, size * 0.78, v.s);
    oc.globalCompositeOperation = 'source-atop';
    oc.fillStyle = f.flash > 0 ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.35)';
    oc.fillRect(0, 0, size, size);
    oc.globalCompositeOperation = 'source-over';
    ctx.drawImage(off, 0, 0, size, size, x - size / 2, y - size * 0.78, size, size);
  } else {
    drawFighter(ctx, f, x, y, v.s);
  }
}

// ---------- main frame ----------
export function render(R, m, opts = {}) {
  const ctx = R.ctx;
  R.time++;
  const t = R.time;
  ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
  // In landscape the stage covers the whole canvas, so skip the full clear (one less full-screen fill)
  if (!m || R.rect.h < R.h - 1 || R.rect.w < R.w - 1) { ctx.fillStyle = '#07060c'; ctx.fillRect(0, 0, R.w, R.h); }
  if (!m) return;
  if (R.rect.h < R.h - 4) drawControlDeck(R, m);
  const v = computeView(R, m, opts);
  // screen shake
  const sh = m.shake * (opts.reduceShake ? 0.4 : 1);
  ctx.save();
  if (sh > 0) ctx.translate((Math.random() - 0.5) * sh * 1.4, (Math.random() - 0.5) * sh);
  const superDim = m.superFreeze > 0 ? 0.55 : 0;
  drawStage(ctx, m.stage, v, t, superDim, R.scale);
  ctx.save(); ctx.beginPath(); ctx.rect(v.rect.x, v.rect.y, v.rect.w, v.rect.h); ctx.clip();
  for (const f of m.p) drawShadow(ctx, v, f);
  // the fighter who acted last is drawn on top
  const order = m.p[0].state === 'attack' ? [m.p[1], m.p[0]] : [m.p[0], m.p[1]];
  for (const f of order) { if (f.boss) drawBossAura(ctx, v, f, t); drawMoveFx(R, v, f, t); }
  for (const f of order) drawFighterWithFlash(R, v, f);
  for (const p of m.projectiles) if (!p.dead) drawProjectile(R, v, p, t);
  if (!opts.frozen) stepParticles(R);
  drawParticles(R, v);
  const minY = v.hud.bottom + 6;
  for (const tx of R.texts) {
    const size = Math.round(tx.size * Math.min(1.25, 0.8 + v.s * 0.4));
    let [x, y] = toScreen(v, tx.x, tx.y + tx.age * 0.6);
    if (tx.clampHud) {
      y = Math.max(y, minY + size / 2);
      ctx.font = `italic 900 ${size}px "Arial Black", Impact, system-ui, sans-serif`;
      const hw = ctx.measureText(tx.text).width / 2 + 6;
      x = Math.max(v.rect.x + hw, Math.min(v.rect.x + v.rect.w - hw, x));
    }
    ctx.globalAlpha = Math.min(1, (tx.life - tx.age) / 15);
    outlineText(ctx, tx.text, x, y, size, tx.color, 'center');
    ctx.globalAlpha = 1;
  }
  if (opts.hitboxes) drawHitboxes(ctx, v, m);
  ctx.restore();
  ctx.restore();

  if (R.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, R.flash / 10); ctx.fillStyle = R.flashColor;
    ctx.fillRect(v.rect.x, v.rect.y, v.rect.w, v.rect.h); ctx.globalAlpha = 1;
    R.flash--;
  }
  if (m.superFreeze > 0 && R.cutin) drawCutin(R, v, m, R.cutin);
  else R.cutin = null;
  if (!opts.hideHud) drawHUD(R, v, m, opts);
  drawAnnouncer(R, v, m, opts);
}

function drawBossAura(ctx, v, f, t) {
  const [x, y] = toScreen(v, f.x, f.y);
  const s = v.s;
  ctx.save();
  ctx.globalAlpha = 0.5 + 0.15 * Math.sin(t * 0.15);
  ctx.fillStyle = 'rgba(200,0,40,0.35)';
  ctx.beginPath(); ctx.ellipse(x, y - 90 * s, 70 * s, 120 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ff2a40'; ctx.lineWidth = 2.5 * s;
  for (let i = 0; i < 5; i++) {
    const a = t * 0.08 + i * 1.26, rx = Math.cos(a) * 55 * s;
    ctx.beginPath(); ctx.moveTo(x + rx, y - 10 * s); ctx.quadraticCurveTo(x + rx * 1.3, y - 110 * s, x + rx * 0.4, y - (190 + 20 * Math.sin(t * 0.2 + i)) * s); ctx.stroke();
  }
  ctx.restore();
}

function drawHitboxes(ctx, v, m) {
  ctx.lineWidth = 1.5;
  for (const f of m.p) {
    const hb = { x0: f.x - 34, x1: f.x + 34, y0: f.y, y1: f.y + (f.crouch ? 108 : 170) };
    const a = toScreen(v, hb.x0, hb.y1), b = toScreen(v, hb.x1, hb.y0);
    ctx.strokeStyle = '#3f9'; ctx.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
    if (f.state === 'attack' && f.move?.box && f.mf >= f.move.startup && f.mf < f.move.startup + f.move.active) {
      const bx = f.move.box; const x0 = f.facing > 0 ? f.x + bx.x : f.x - bx.x - bx.w;
      const p = toScreen(v, x0, f.y + bx.y + bx.h), q = toScreen(v, x0 + bx.w, f.y + bx.y);
      ctx.strokeStyle = '#f33'; ctx.strokeRect(p[0], p[1], q[0] - p[0], q[1] - p[1]);
    }
  }
}

export function outlineText(ctx, text, x, y, size, color, align = 'center', stroke = '#0b0810', font = 'italic 900') {
  ctx.font = `${font} ${size}px "Arial Black", "Helvetica Neue", Impact, system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(3, size * 0.18); ctx.strokeText(text, x, y);
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}

function drawCutin(R, v, m, c) {
  const ctx = R.ctx, rect = v.rect;
  c.t++;
  const k = Math.min(1, c.t / 8);
  const out = m.superFreeze < 8 ? m.superFreeze / 8 : 1;
  const f = m.p[c.side];
  const bandH = Math.min(rect.h * 0.42, 190);
  const cy = rect.y + rect.h * 0.42;
  ctx.save();
  ctx.globalAlpha = out;
  // speed lines
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
  const cx = rect.x + rect.w / 2;
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2 + c.t * 0.01;
    const r0 = Math.max(rect.w, rect.h) * (0.35 + ((i * 37 + c.t * 9) % 50) / 200);
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * r0 * 2, cy + Math.sin(a) * r0 * 2); ctx.stroke();
  }
  // diagonal band
  const dir = c.side === 0 ? 1 : -1;
  ctx.save();
  ctx.beginPath();
  const slide = (1 - k) * rect.w * dir * -1;
  ctx.moveTo(rect.x + slide, cy - bandH / 2 + 16); ctx.lineTo(rect.x + rect.w + slide, cy - bandH / 2 - 16);
  ctx.lineTo(rect.x + rect.w + slide, cy + bandH / 2 - 16); ctx.lineTo(rect.x + slide, cy + bandH / 2 + 16); ctx.closePath();
  const g = ctx.createLinearGradient(rect.x, 0, rect.x + rect.w, 0);
  g.addColorStop(0, shadeColor(f.def.look.aura, -0.6)); g.addColorStop(0.5, f.def.look.aura); g.addColorStop(1, shadeColor(f.def.look.aura, -0.6));
  ctx.fillStyle = g; ctx.fill();
  ctx.clip();
  // stripes
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  for (let i = 0; i < 12; i++) ctx.fillRect(rect.x + ((i * 120 + c.t * 25 * dir) % (rect.w + 240)) - 120, cy - bandH, 40, bandH * 2);
  // portrait
  const px = c.side === 0 ? rect.x + rect.w * 0.26 : rect.x + rect.w * 0.74;
  drawPortrait(ctx, f.def, px + slide, cy - bandH * 0.05, bandH * 0.62, c.side === 0 ? 1 : -1, c.t);
  ctx.restore();
  const tx = c.side === 0 ? rect.x + rect.w * 0.47 : rect.x + rect.w * 0.53;
  const maxW = rect.w * 0.5;
  let fs = Math.max(16, Math.min(46, rect.w / 18));
  ctx.font = `italic 900 ${fs}px "Arial Black", Impact, system-ui, sans-serif`;
  const tw = ctx.measureText(c.name.toUpperCase()).width;
  if (tw > maxW) fs = Math.max(14, Math.floor(fs * maxW / tw));
  outlineText(ctx, c.name.toUpperCase(), tx - slide * 0.3, cy - fs * 0.15, fs, '#fff', c.side === 0 ? 'left' : 'right');
  outlineText(ctx, f.def.name, tx, cy + fs * 0.95, Math.max(12, Math.round(fs * 0.5)), '#ffe36a', c.side === 0 ? 'left' : 'right');
  ctx.restore();
}

// ---------- HUD ----------
function drawControlDeck(R, m) {
  const ctx = R.ctx, y = R.rect.y + R.rect.h, h = R.h - y;
  const g = ctx.createLinearGradient(0, y, 0, R.h);
  g.addColorStop(0, '#1a1224'); g.addColorStop(1, '#0a0810');
  ctx.fillStyle = g; ctx.fillRect(0, y, R.w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let i = 0; i < 14; i++) ctx.fillRect((i * 61 + R.time * 0.2) % (R.w + 60) - 60, y, 2, h);
  ctx.fillStyle = m.p[0].def.look.aura; ctx.globalAlpha = 0.6; ctx.fillRect(0, y, R.w, 3); ctx.globalAlpha = 1;
  // mini move reminder
  const f = m.p[0].def;
  ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(246,239,228,0.55)';
  ctx.fillText(`S: ${f.S.name}  ·  ↓+S: ${f.S2.name}  ·  →+H close: Throw`, R.w / 2, y + 22);
}

function drawHUD(R, v, m, opts) {
  const ctx = R.ctx, rect = v.rect;
  const { barH, fs, top, mH } = v.hud;
  const W = rect.w;
  const barW = Math.min(W * 0.38, 420);
  const cx = rect.x + W / 2;
  for (let i = 0; i < 2; i++) {
    const f = m.p[i];
    const left = i === 0;
    const x = left ? cx - 42 - barW : cx + 42;
    // frame
    ctx.fillStyle = 'rgba(8,6,14,0.75)'; ctx.fillRect(x - 3, top - 3, barW + 6, barH + 6);
    const frac = f.hp / f.maxHp, trail = f.trailHp / f.maxHp;
    const fill = (fr, col) => { const w = barW * Math.max(0, fr); ctx.fillStyle = col; ctx.fillRect(left ? x + barW - w : x, top, w, barH); };
    fill(trail, '#e8343f');
    const hpCol = frac > 0.5 ? '#ffd23a' : frac > 0.25 ? '#ff9a2a' : '#ff4a3a';
    fill(frac, hpCol);
    ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(x, top, barW, barH * 0.35);
    // name (+ BOSS tag)
    const nm = f.boss ? `${f.def.name} · BOSS` : f.def.name;
    outlineText(ctx, nm, left ? x : x + barW, top + barH + fs * 0.9, fs, f.boss ? '#ff6a6a' : '#fff', left ? 'left' : 'right', '#0b0810', 'italic 800');
    // round pips
    for (let w = 0; w < m.roundsToWin; w++) {
      const px = left ? x + barW - 10 - w * 20 : x + 10 + w * 20;
      ctx.fillStyle = '#0b0810'; ctx.beginPath(); ctx.arc(px, top + barH + fs * 0.9, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = m.wins[i] > w ? '#ffd23a' : '#3a3448'; ctx.beginPath(); ctx.arc(px, top + barH + fs * 0.9, 5, 0, Math.PI * 2); ctx.fill();
    }
    // meter; "SUPER READY" is written on the bar itself so nothing else sits in this row
    const full = f.meter >= 100;
    const mW = barW * 0.62, mHH = full ? Math.max(mH, 16) : mH;
    const my = top + barH + fs * 1.9;
    const mx = left ? x : x + barW - mW;
    ctx.fillStyle = 'rgba(8,6,14,0.75)'; ctx.fillRect(mx - 2, my - 2, mW + 4, mHH + 4);
    const mw = mW * f.meter / 100;
    ctx.fillStyle = full ? (R.time % 20 < 10 ? '#3fd0ff' : '#7ff6ff') : '#3fb5ff';
    ctx.fillRect(left ? mx : mx + mW - mw, my, mw, mHH);
    if (full) {
      ctx.font = 'italic 900 12px "Arial Black", Impact, system-ui, sans-serif';
      const label = ctx.measureText('SUPER READY').width + 8 < mW ? 'SUPER READY' : 'READY';
      outlineText(ctx, label, mx + mW / 2, my + mHH / 2 + 0.5, 12, '#ffffff', 'center', '#06304a');
    }
    // combo counter: below the HUD, at mid-height on the attacker's side
    if (m.p[1 - i].combo >= 2) R.comboShow[i] = { n: m.p[1 - i].combo, dmg: m.p[1 - i].comboDmg, t: 70 };
    const cs = R.comboShow[i];
    if (cs && cs.t > 0 && !m.superFreeze) {
      cs.t--;
      // in the band right under the HUD, on the attacker's side; slides sideways if a head is in that band
      const minX = rect.x + 14 + (opts.safeLeft || 0), maxX = rect.x + W - 14 - (opts.safeRight || 0) - (opts.padRight || 0);
      const cyy = v.hud.bottom + fs * 1.6;
      ctx.font = `italic 900 ${Math.round(fs * 2.6)}px "Arial Black", Impact, system-ui, sans-serif`;
      const bw = Math.max(ctx.measureText(`${cs.n}`).width, fs * 5.2) + 6;
      const box = x => ({ x0: x, x1: x + bw, y0: cyy - fs * 1.4, y1: cyy + fs * 3.6 });
      const heads = headBoxes(v, m);
      const want = left ? minX : maxX - bw;
      const cands = [want];
      for (const hb of heads) cands.push(hb.x1 + 6, hb.x0 - 6 - bw);
      let bx = null;
      for (const c of cands.filter(c => c >= minX && c + bw <= maxX).sort((a, b) => Math.abs(a - want) - Math.abs(b - want))) {
        if (!heads.some(hb => overlaps(box(c), hb))) { bx = c; break; }
      }
      ctx.globalAlpha = Math.min(1, cs.t / 15) * (bx === null ? 0.45 : 1);
      const cxx = bx === null ? want : bx;
      outlineText(ctx, `${cs.n}`, cxx, cyy, Math.round(fs * 2.6), '#ffe36a', 'left');
      outlineText(ctx, 'HITS', cxx, cyy + fs * 1.9, Math.max(12, Math.round(fs * 1.1)), '#fff', 'left');
      outlineText(ctx, `${cs.dmg} dmg`, cxx, cyy + fs * 3.1, Math.max(12, Math.round(fs * 0.85)), '#ffb0b0', 'left');
      ctx.globalAlpha = 1;
    }
  }
  // timer
  ctx.fillStyle = 'rgba(8,6,14,0.8)';
  ctx.beginPath(); ctx.moveTo(cx - 34, top - 4); ctx.lineTo(cx + 34, top - 4); ctx.lineTo(cx + 28, top + barH + 22); ctx.lineTo(cx - 28, top + barH + 22); ctx.fill();
  const secs = m.training ? '∞' : String(Math.ceil(m.clock / FPS)).padStart(2, '0');
  outlineText(ctx, secs, cx, top + barH * 0.5 + 9, Math.round(barH + 12), m.clock < 10 * FPS && !m.training ? '#ff5050' : '#fff');
  // training chip sits under the timer, between the two name plates
  if (opts.training) {
    const cy = top + barH + 34;
    ctx.fillStyle = 'rgba(40,180,120,0.9)';
    ctx.fillRect(cx - 38, cy - 9, 76, 18);
    outlineText(ctx, 'TRAINING', cx, cy + 0.5, 12, '#fff', 'center', '#0b3020', '800');
  }
}

function drawAnnouncer(R, v, m, opts) {
  const ctx = R.ctx, rect = v.rect;
  const big = Math.max(30, Math.min(84, rect.w / 10, rect.h * 0.15));
  const cx = rect.x + rect.w / 2;
  const heads = headBoxes(v, m);
  // Draws centred lines in the band right under the HUD. The block shrinks (down to 55%) so its bottom stays above
  // every head that sits under it; announcements never hide the fighters' heads or victory poses.
  const block = lines => {
    const top = v.hud.bottom + 4;
    let k = 1;
    for (let it = 0; it < 3; it++) {
      const H = lines.reduce((a, l) => a + l.size * k * 1.08, 0);
      let halfW = 0;
      for (const l of lines) { ctx.font = `italic 900 ${Math.round(l.size * k)}px "Arial Black", Impact, system-ui, sans-serif`; halfW = Math.max(halfW, ctx.measureText(l.text).width / 2 + 8); }
      let floor = Math.max(top + 1, rect.y + rect.h * 0.55);
      for (const hb of heads) if (hb.x0 < cx + halfW && hb.x1 > cx - halfW) floor = Math.min(floor, hb.y0 - 4);
      const need = Math.max(0.55, Math.min(1, (floor - top) / (H / k)));
      if (Math.abs(need - k) < 0.01) break;
      k = need;
    }
    let y = top;
    for (const l of lines) {
      const sz = Math.round(l.size * k);
      y += sz * 0.54; outlineText(ctx, l.text, cx, y, sz, l.color); y += sz * 0.54;
    }
  };
  if (m.phase === 'intro' && !m.training) {
    const t = 100 - m.phaseTimer;
    if (m.phaseTimer > 30) {
      const k = Math.min(1, t / 10);
      const label = m.round >= 3 && m.wins[0] === m.wins[1] && m.wins[0] === m.roundsToWin - 1 ? 'FINAL ROUND' : `ROUND ${m.round}`;
      ctx.globalAlpha = k; block([{ text: label, size: big * (1.4 - k * 0.4), color: '#fff' }]); ctx.globalAlpha = 1;
    } else {
      const k = 1 - m.phaseTimer / 30;
      block([{ text: 'FIGHT!', size: big * (1 + k * 0.3), color: '#ffd23a' }]);
    }
  }
  if (m.phase === 'roundEnd' || m.phase === 'matchEnd') {
    const total = m.phaseTotal || 170;
    const t = total - m.phaseTimer;
    if (t < total * 0.56 && m.phase === 'roundEnd') {
      const label = m.roundResult === 'time' ? 'TIME' : m.roundResult === 'double' ? 'DOUBLE K.O.' : 'K.O.';
      const k = Math.min(1, t / 8);
      block([{ text: label, size: big * (2 - k), color: m.roundResult === 'time' ? '#fff' : '#ff3a3a' }]);
    } else if (m.phase === 'roundEnd') {
      const label = m.roundWinner < 0 ? 'DRAW' : `${m.p[m.roundWinner].def.name} WINS`;
      const lines = [{ text: label, size: big * 0.75, color: '#fff' }];
      if (m.roundResult === 'ko' && m.roundWinner >= 0 && m.p[m.roundWinner].hp === m.p[m.roundWinner].maxHp)
        lines.push({ text: 'PERFECT', size: big * 0.5, color: '#ffd23a' });
      block(lines);
    }
  }
}

export { STAGES };
