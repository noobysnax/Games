// Procedural stages with parallax layers and ambient motion.
import { rng } from './sim.js';

export const STAGES = [
  { id: 'village', name: 'Hidden Leaf Rooftops', time: 'Dusk' },
  { id: 'shrine', name: 'Cursed Shrine', time: 'Blood Moon' },
  { id: 'city', name: 'Shibuya Rooftop', time: 'Midnight' },
];

const cache = new Map();
function geo(id) {
  if (cache.has(id)) return cache.get(id);
  const r = rng(id.length * 977 + 13);
  const g = { far: [], mid: [], near: [], bits: [] };
  if (id === 'village') {
    for (let i = 0; i < 9; i++) g.far.push({ x: i * 340 - 200 + r() * 120, h: 180 + r() * 160, w: 380 + r() * 200 });
    for (let i = 0; i < 16; i++) g.mid.push({ x: i * 170 - 300 + r() * 60, h: 70 + r() * 110, w: 110 + r() * 70, roof: r() < 0.6, lit: r() });
    for (let i = 0; i < 40; i++) g.bits.push({ x: r() * 2400, y: r() * 500, sp: 0.4 + r() * 0.8, ph: r() * 6 });
  } else if (id === 'shrine') {
    for (let i = 0; i < 18; i++) g.far.push({ x: i * 150 - 300 + r() * 60, h: 120 + r() * 200, w: 30 + r() * 30 });
    for (let i = 0; i < 8; i++) g.mid.push({ x: i * 300 - 200 + r() * 80, lantern: r() < 0.7 });
    for (let i = 0; i < 50; i++) g.bits.push({ x: r() * 2400, y: r() * 500, sp: 0.3 + r() * 0.6, ph: r() * 6 });
  } else {
    for (let i = 0; i < 26; i++) g.far.push({ x: i * 95 - 300 + r() * 30, h: 160 + r() * 260, w: 60 + r() * 50, win: Math.floor(r() * 1e6) });
    for (let i = 0; i < 12; i++) g.mid.push({ x: i * 210 - 300 + r() * 80, h: 120 + r() * 160, w: 120 + r() * 70, sign: r() < 0.4, hue: Math.floor(r() * 360), win: Math.floor(r() * 1e6) });
    for (let i = 0; i < 70; i++) g.bits.push({ x: r() * 2400, y: r() * 600, sp: 6 + r() * 5, ph: r() });
  }
  cache.set(id, g);
  return g;
}

// view: {x0 (world left), s (px/unit), groundY (screen y of floor), rect}
export function drawStage(ctx, stageIdx, view, t, dim = 0) {
  const st = STAGES[stageIdx % STAGES.length];
  const { rect, s, groundY } = view;
  const g = geo(st.id);
  const W = rect.w, H = rect.h;
  ctx.save();
  ctx.beginPath(); ctx.rect(rect.x, rect.y, W, H); ctx.clip();
  const px = (x, depth) => rect.x + (x - view.x0 * depth) * s * (0.6 + depth * 0.4);

  if (st.id === 'village') {
    const sky = ctx.createLinearGradient(0, rect.y, 0, groundY);
    sky.addColorStop(0, '#3b2a6b'); sky.addColorStop(0.45, '#e2685a'); sky.addColorStop(0.8, '#ffb36b'); sky.addColorStop(1, '#ffd79a');
    ctx.fillStyle = sky; ctx.fillRect(rect.x, rect.y, W, H);
    // sun
    ctx.fillStyle = 'rgba(255,235,180,0.9)';
    ctx.beginPath(); ctx.arc(rect.x + W * 0.7 - view.x0 * s * 0.03, groundY - 180 * s, 60 * s, 0, Math.PI * 2); ctx.fill();
    // clouds
    ctx.fillStyle = 'rgba(255,200,170,0.35)';
    for (let i = 0; i < 5; i++) {
      const cx = ((i * 520 + t * 0.15) % 2600) - 400;
      ctx.beginPath(); ctx.ellipse(px(cx, 0.1), groundY - (330 + i * 25) * s, 140 * s, 16 * s, 0, 0, Math.PI * 2); ctx.fill();
    }
    // far mountains
    ctx.fillStyle = '#7a3f63';
    for (const m of g.far) {
      ctx.beginPath(); ctx.moveTo(px(m.x - m.w / 2, 0.25), groundY);
      ctx.quadraticCurveTo(px(m.x, 0.25), groundY - m.h * 2 * s, px(m.x + m.w / 2, 0.25), groundY); ctx.fill();
    }
    // mid houses
    for (const b of g.mid) {
      const x = px(b.x, 0.55), w = b.w * s * 0.82, h = b.h * s;
      ctx.fillStyle = '#4a2a4a'; ctx.fillRect(x, groundY - h - 20 * s, w, h + 20 * s);
      ctx.fillStyle = b.lit > 0.4 ? 'rgba(255,200,110,0.85)' : 'rgba(255,170,90,0.35)';
      ctx.fillRect(x + w * 0.2, groundY - h * 0.7, w * 0.18, h * 0.2); ctx.fillRect(x + w * 0.6, groundY - h * 0.7, w * 0.18, h * 0.2);
      if (b.roof) { ctx.fillStyle = '#a3402e'; ctx.beginPath(); ctx.moveTo(x - 14 * s, groundY - h - 18 * s); ctx.lineTo(x + w / 2, groundY - h - 56 * s); ctx.lineTo(x + w + 14 * s, groundY - h - 18 * s); ctx.fill(); }
    }
    // drifting leaves
    ctx.fillStyle = 'rgba(120,190,90,0.8)';
    for (const l of g.bits) {
      const x = rect.x + (((l.x + t * l.sp * 1.4) % 2400) - view.x0 * 0.9) * s * 0.7;
      const y = rect.y + ((l.y + t * l.sp * 0.6) % (H / s)) * s;
      ctx.save(); ctx.translate(x % (W + 50), y); ctx.rotate(t * 0.03 + l.ph);
      ctx.beginPath(); ctx.ellipse(0, 0, 5 * s, 2.4 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    // floor: wooden rooftop
    ctx.fillStyle = '#5b3424'; ctx.fillRect(rect.x, groundY, W, rect.y + H - groundY);
    ctx.fillStyle = '#7b4a31';
    for (let i = -2; i < 40; i++) {
      const x = rect.x + (i * 80 - (view.x0 % 80)) * s;
      ctx.fillRect(x, groundY, 3 * s, rect.y + H - groundY);
    }
    ctx.fillStyle = '#a3624a'; ctx.fillRect(rect.x, groundY, W, 6 * s);
  } else if (st.id === 'shrine') {
    const sky = ctx.createLinearGradient(0, rect.y, 0, groundY);
    sky.addColorStop(0, '#07040d'); sky.addColorStop(0.6, '#2a0718'); sky.addColorStop(1, '#5a0f24');
    ctx.fillStyle = sky; ctx.fillRect(rect.x, rect.y, W, H);
    // moon
    const mx = rect.x + W * 0.3 - view.x0 * s * 0.04, my = groundY - 300 * s;
    const mg = ctx.createRadialGradient(mx, my, 10 * s, mx, my, 120 * s);
    mg.addColorStop(0, 'rgba(255,60,60,0.9)'); mg.addColorStop(0.45, 'rgba(200,20,40,0.6)'); mg.addColorStop(1, 'rgba(120,0,20,0)');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, 120 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff3a3a'; ctx.beginPath(); ctx.arc(mx, my, 48 * s, 0, Math.PI * 2); ctx.fill();
    // dead trees
    ctx.strokeStyle = '#12060c';
    for (const tr of g.far) {
      const x = px(tr.x, 0.3);
      ctx.lineWidth = 6 * s; ctx.beginPath(); ctx.moveTo(x, groundY); ctx.lineTo(x + 6 * s, groundY - tr.h * s); ctx.stroke();
      ctx.lineWidth = 3 * s; ctx.beginPath(); ctx.moveTo(x + 4 * s, groundY - tr.h * 0.6 * s); ctx.lineTo(x + tr.w * s, groundY - tr.h * 0.85 * s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 5 * s, groundY - tr.h * 0.8 * s); ctx.lineTo(x - tr.w * 0.7 * s, groundY - tr.h * 1.0 * s); ctx.stroke();
    }
    // torii gate (center back)
    const tx = px(800, 0.6);
    ctx.fillStyle = '#8a0f1c';
    ctx.fillRect(tx - 150 * s, groundY - 260 * s, 18 * s, 260 * s); ctx.fillRect(tx + 132 * s, groundY - 260 * s, 18 * s, 260 * s);
    ctx.fillRect(tx - 175 * s, groundY - 268 * s, 350 * s, 18 * s); ctx.fillRect(tx - 150 * s, groundY - 222 * s, 300 * s, 12 * s);
    ctx.fillStyle = '#1a0408'; ctx.fillRect(tx - 190 * s, groundY - 282 * s, 380 * s, 14 * s);
    // lanterns (flicker)
    for (const l of g.mid) {
      if (!l.lantern) continue;
      const x = px(l.x, 0.75);
      const fl = 0.75 + Math.sin(t * 0.3 + l.x) * 0.15 + Math.sin(t * 0.71 + l.x * 2) * 0.1;
      const lg = ctx.createRadialGradient(x, groundY - 110 * s, 2, x, groundY - 110 * s, 60 * s);
      lg.addColorStop(0, `rgba(255,150,60,${0.55 * fl})`); lg.addColorStop(1, 'rgba(255,80,40,0)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(x, groundY - 110 * s, 60 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2a0a10'; ctx.fillRect(x - 3 * s, groundY - 90 * s, 6 * s, 90 * s);
      ctx.fillStyle = `rgba(255,${130 + fl * 60},70,1)`; ctx.fillRect(x - 11 * s, groundY - 124 * s, 22 * s, 30 * s);
    }
    // embers rising
    for (const e of g.bits) {
      const x = rect.x + ((e.x - view.x0 * 0.8) % 2400 + 2400) % 2400 * s * 0.6;
      const y = groundY - ((e.y + t * e.sp) % 520) * s;
      ctx.fillStyle = `rgba(255,${80 + (e.ph * 20 | 0)},60,${0.4 + 0.4 * Math.sin(t * 0.1 + e.ph)})`;
      ctx.fillRect(x, y, 2.5 * s, 2.5 * s);
    }
    // stone floor
    ctx.fillStyle = '#1d1419'; ctx.fillRect(rect.x, groundY, W, rect.y + H - groundY);
    ctx.fillStyle = '#2d1f26';
    for (let i = -2; i < 40; i++) {
      const x = rect.x + (i * 120 - (view.x0 % 120)) * s;
      ctx.fillRect(x, groundY + 4 * s, 116 * s, 18 * s);
    }
    ctx.fillStyle = 'rgba(255,60,60,0.25)'; ctx.fillRect(rect.x, groundY, W, 3 * s);
  } else {
    const sky = ctx.createLinearGradient(0, rect.y, 0, groundY);
    sky.addColorStop(0, '#050816'); sky.addColorStop(0.7, '#141a3a'); sky.addColorStop(1, '#2a2050');
    ctx.fillStyle = sky; ctx.fillRect(rect.x, rect.y, W, H);
    // far skyline
    for (const b of g.far) {
      const x = px(b.x, 0.3), w = b.w * s * 0.7, h = b.h * s;
      ctx.fillStyle = '#0d1128'; ctx.fillRect(x, groundY - h, w, h);
      let bits = b.win;
      ctx.fillStyle = 'rgba(255,220,140,0.55)';
      for (let yy = 0; yy < 8; yy++) for (let xx = 0; xx < 3; xx++) {
        bits = (bits * 1103515245 + 12345) & 0x7fffffff;
        if ((bits >> 7) % 3 === 0) ctx.fillRect(x + (6 + xx * 14) * s * 0.7, groundY - h + (10 + yy * 18) * s, 5 * s, 7 * s);
      }
    }
    // tower with blinking light
    const tw = px(1000, 0.2);
    ctx.fillStyle = '#20183a'; ctx.beginPath(); ctx.moveTo(tw - 30 * s, groundY); ctx.lineTo(tw, groundY - 420 * s); ctx.lineTo(tw + 30 * s, groundY); ctx.fill();
    ctx.fillStyle = (t >> 5) % 2 ? '#ff3040' : '#601018'; ctx.beginPath(); ctx.arc(tw, groundY - 420 * s, 5 * s, 0, Math.PI * 2); ctx.fill();
    for (const b of g.mid) {
      const x = px(b.x, 0.6), w = b.w * s * 0.85, h = b.h * s;
      ctx.fillStyle = '#161634'; ctx.fillRect(x, groundY - h, w, h);
      if (b.sign) {
        const on = Math.sin(t * 0.05 + b.hue) > -0.7;
        ctx.fillStyle = on ? `hsla(${b.hue},90%,60%,0.9)` : `hsla(${b.hue},50%,30%,0.6)`;
        ctx.fillRect(x + w * 0.15, groundY - h + 12 * s, w * 0.7, 22 * s);
      }
    }
    // rain
    ctx.strokeStyle = 'rgba(160,180,255,0.25)'; ctx.lineWidth = 1.2 * s; ctx.beginPath();
    for (const d of g.bits) {
      const x = rect.x + ((d.x + t * 2) % 2400) * s * 0.5;
      const y = rect.y + ((d.y + t * d.sp) % (H / s + 50)) * s;
      ctx.moveTo(x, y); ctx.lineTo(x - 3 * s, y + 16 * s);
    }
    ctx.stroke();
    // rooftop floor
    ctx.fillStyle = '#23253a'; ctx.fillRect(rect.x, groundY, W, rect.y + H - groundY);
    ctx.fillStyle = '#ffcc33';
    for (let i = -2; i < 40; i++) {
      const x = rect.x + (i * 140 - (view.x0 % 140)) * s;
      ctx.fillRect(x, groundY + 14 * s, 60 * s, 4 * s);
    }
    ctx.fillStyle = 'rgba(140,160,255,0.35)'; ctx.fillRect(rect.x, groundY, W, 3 * s);
  }
  if (dim > 0) { ctx.fillStyle = `rgba(0,0,0,${dim})`; ctx.fillRect(rect.x, rect.y, W, H); }
  ctx.restore();
}
