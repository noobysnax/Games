// Procedural stages with parallax layers and ambient motion.
// Static layers (sky, far and mid parallax) are pre-rendered once into offscreen canvases and blitted each frame;
// only animated bits (clouds, leaves, lanterns, embers, rain, neon signs) and the floor are drawn live.
import { rng } from './sim.js';

export const STAGES = [
  { id: 'village', name: 'Leafshade Rooftops', time: 'Dusk' },
  { id: 'shrine', name: 'Cursed Shrine', time: 'Blood Moon' },
  { id: 'city', name: 'Neon District Rooftop', time: 'Midnight' },
];

const geoCache = new Map();
function geo(id) {
  if (geoCache.has(id)) return geoCache.get(id);
  const r = rng(id.length * 977 + 13);
  const g = { far: [], mid: [], near: [], bits: [] };
  if (id === 'village') {
    for (let i = 0; i < 11; i++) g.far.push({ x: i * 340 - 200 + r() * 120, h: 180 + r() * 160, w: 380 + r() * 200 });
    for (let i = 0; i < 22; i++) g.mid.push({ x: i * 170 - 300 + r() * 60, h: 70 + r() * 110, w: 110 + r() * 70, roof: r() < 0.6, lit: r() });
    for (let i = 0; i < 40; i++) g.bits.push({ x: r() * 2400, y: r() * 500, sp: 0.4 + r() * 0.8, ph: r() * 6 });
  } else if (id === 'shrine') {
    for (let i = 0; i < 24; i++) g.far.push({ x: i * 150 - 300 + r() * 60, h: 120 + r() * 200, w: 30 + r() * 30 });
    for (let i = 0; i < 10; i++) g.mid.push({ x: i * 300 - 200 + r() * 80, lantern: r() < 0.7 });
    for (let i = 0; i < 50; i++) g.bits.push({ x: r() * 2400, y: r() * 500, sp: 0.3 + r() * 0.6, ph: r() * 6 });
  } else {
    const words = ['BAR', '24H', 'NOODLE', 'HOTEL', 'KARAOKE', 'RAMEN', 'OPEN', 'CAFE'];
    for (let i = 0; i < 34; i++) g.far.push({ x: i * 95 - 300 + r() * 30, h: 160 + r() * 260, w: 60 + r() * 50, win: Math.floor(r() * 1e6) });
    for (let i = 0; i < 17; i++) {
      const sign = r() < 0.55;
      g.mid.push({ x: i * 210 - 300 + r() * 80, h: 120 + r() * 160, w: 120 + r() * 70, sign, hue: [320, 190, 50, 280, 0, 150][Math.floor(r() * 6)],
        word: words[Math.floor(r() * words.length)], vertical: r() < 0.35, win: Math.floor(r() * 1e6) });
    }
    for (let i = 0; i < 70; i++) g.bits.push({ x: r() * 2400, y: r() * 600, sp: 6 + r() * 5, ph: r() });
  }
  geoCache.set(id, g);
  return g;
}

const kOf = d => 0.6 + d * 0.4; // parallax scale factor of a layer at depth d

// ---------------- static layer painters ----------------
// Each gets (ctx, P, s, gy, g) where P(x) = screen x of a world x on that layer, s = px per world unit, gy = floor y.
const LAYERS = {
  village: [
    { d: 0.25, h: 560, paint(ctx, P, s, gy, g) {
      ctx.fillStyle = '#7a3f63';
      for (const m of g.far) {
        ctx.beginPath(); ctx.moveTo(P(m.x - m.w / 2), gy);
        ctx.quadraticCurveTo(P(m.x), gy - m.h * 2 * s, P(m.x + m.w / 2), gy); ctx.fill();
      }
    } },
    { d: 0.55, h: 320, paint(ctx, P, s, gy, g) {
      for (const b of g.mid) {
        const x = P(b.x), w = b.w * s * 0.82, h = b.h * s;
        ctx.fillStyle = '#4a2a4a'; ctx.fillRect(x, gy - h - 20 * s, w, h + 20 * s);
        ctx.fillStyle = b.lit > 0.4 ? 'rgba(255,200,110,0.85)' : 'rgba(255,170,90,0.35)';
        ctx.fillRect(x + w * 0.2, gy - h * 0.7, w * 0.18, h * 0.2); ctx.fillRect(x + w * 0.6, gy - h * 0.7, w * 0.18, h * 0.2);
        if (b.roof) { ctx.fillStyle = '#a3402e'; ctx.beginPath(); ctx.moveTo(x - 14 * s, gy - h - 18 * s); ctx.lineTo(x + w / 2, gy - h - 56 * s); ctx.lineTo(x + w + 14 * s, gy - h - 18 * s); ctx.fill(); }
      }
    } },
  ],
  shrine: [
    { d: 0.3, h: 420, paint(ctx, P, s, gy, g) {
      ctx.strokeStyle = '#12060c';
      for (const tr of g.far) {
        const x = P(tr.x);
        ctx.lineWidth = 6 * s; ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + 6 * s, gy - tr.h * s); ctx.stroke();
        ctx.lineWidth = 3 * s; ctx.beginPath(); ctx.moveTo(x + 4 * s, gy - tr.h * 0.6 * s); ctx.lineTo(x + tr.w * s, gy - tr.h * 0.85 * s); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + 5 * s, gy - tr.h * 0.8 * s); ctx.lineTo(x - tr.w * 0.7 * s, gy - tr.h * 1.0 * s); ctx.stroke();
      }
    } },
    { d: 0.6, h: 320, paint(ctx, P, s, gy) {
      const tx = P(800);
      ctx.fillStyle = '#8a0f1c';
      ctx.fillRect(tx - 150 * s, gy - 260 * s, 18 * s, 260 * s); ctx.fillRect(tx + 132 * s, gy - 260 * s, 18 * s, 260 * s);
      ctx.fillRect(tx - 175 * s, gy - 268 * s, 350 * s, 18 * s); ctx.fillRect(tx - 150 * s, gy - 222 * s, 300 * s, 12 * s);
      ctx.fillStyle = '#1a0408'; ctx.fillRect(tx - 190 * s, gy - 282 * s, 380 * s, 14 * s);
    } },
  ],
  city: [
    { d: 0.3, h: 460, paint(ctx, P, s, gy, g) {
      for (const b of g.far) {
        const x = P(b.x), w = b.w * s * 0.7, h = b.h * s;
        ctx.fillStyle = '#0d1128'; ctx.fillRect(x, gy - h, w, h);
        let bits = b.win;
        ctx.fillStyle = 'rgba(255,220,140,0.55)';
        for (let yy = 0; yy < 8; yy++) for (let xx = 0; xx < 3; xx++) {
          bits = (bits * 1103515245 + 12345) & 0x7fffffff;
          if ((bits >> 7) % 3 === 0) ctx.fillRect(x + (6 + xx * 14) * s * 0.7, gy - h + (10 + yy * 18) * s, 5 * s, 7 * s);
        }
      }
    } },
    { d: 0.6, h: 320, paint(ctx, P, s, gy, g) {
      for (const b of g.mid) {
        const x = P(b.x), w = b.w * s * 0.85, h = b.h * s;
        ctx.fillStyle = '#161634'; ctx.fillRect(x, gy - h, w, h);
        ctx.fillStyle = '#20204a'; ctx.fillRect(x, gy - h, w, 4 * s); // roof edge
        let bits = b.win;
        ctx.fillStyle = 'rgba(150,170,255,0.18)';
        for (let yy = 0; yy < 5; yy++) for (let xx = 0; xx < 4; xx++) {
          bits = (bits * 1103515245 + 12345) & 0x7fffffff;
          if ((bits >> 8) % 4 === 0) ctx.fillRect(x + w * (0.1 + xx * 0.22), gy - h + (50 + yy * 26) * s, w * 0.12, 12 * s);
        }
      }
    } },
  ],
};

const SKY = {
  village(ctx, W, H, gy, s) {
    const sky = ctx.createLinearGradient(0, 0, 0, gy);
    sky.addColorStop(0, '#3b2a6b'); sky.addColorStop(0.45, '#e2685a'); sky.addColorStop(0.8, '#ffb36b'); sky.addColorStop(1, '#ffd79a');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,235,180,0.9)';
    ctx.beginPath(); ctx.arc(W * 0.7, gy - 180 * s, 60 * s, 0, Math.PI * 2); ctx.fill();
  },
  shrine(ctx, W, H, gy, s) {
    const sky = ctx.createLinearGradient(0, 0, 0, gy);
    sky.addColorStop(0, '#07040d'); sky.addColorStop(0.6, '#2a0718'); sky.addColorStop(1, '#5a0f24');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    const mx = W * 0.3, my = gy - 300 * s;
    const mg = ctx.createRadialGradient(mx, my, 10 * s, mx, my, 120 * s);
    mg.addColorStop(0, 'rgba(255,60,60,0.9)'); mg.addColorStop(0.45, 'rgba(200,20,40,0.6)'); mg.addColorStop(1, 'rgba(120,0,20,0)');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, 120 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff3a3a'; ctx.beginPath(); ctx.arc(mx, my, 48 * s, 0, Math.PI * 2); ctx.fill();
  },
  city(ctx, W, H, gy, s) {
    const sky = ctx.createLinearGradient(0, 0, 0, gy);
    sky.addColorStop(0, '#050816'); sky.addColorStop(0.7, '#141a3a'); sky.addColorStop(1, '#2a2050');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 30; i++) ctx.fillRect((i * 137) % W, ((i * 71) % 100) / 100 * gy * 0.5, 1.5, 1.5);
  },
};

// ---------------- cache ----------------
// key: stage + layout + quality. Strips are rendered at the base (most zoomed-in) scale and blitted with a uniform
// scale for the current zoom: in a parallax layer positions scale with s*k and sizes with s, so this is exact.
const cache = { key: '', sky: null, strips: [] };
function mk(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }

function buildCache(st, view, quality) {
  const { rect, baseS, x0Max } = view;
  const W = rect.w, H = rect.h;
  const g = geo(st.id);
  // the sky is rendered at backing-store resolution so it can be copied 1:1 (the cheapest blit there is)
  const sky = mk(W * quality, H * quality);
  const sc = sky.getContext('2d'); sc.setTransform(quality, 0, 0, quality, 0, 0);
  SKY[st.id](sc, W, H, view.baseGroundY - rect.y, baseS);
  const sMin = view.sMin;
  const strips = LAYERS[st.id].map(L => {
    const k = kOf(L.d);
    const xmin = -60, xmax = x0Max * L.d + W / (sMin * k) + 80;
    const ox = -xmin * baseS * k;
    const wCss = (xmax - xmin) * baseS * k, hCss = L.h * baseS;
    const q = Math.min(quality, 1.25, 5000 / wCss);
    const c = mk(wCss * q, hCss * q);
    const cx = c.getContext('2d'); cx.setTransform(q, 0, 0, q, 0, 0);
    L.paint(cx, x => ox + x * baseS * k, baseS, hCss, g);
    return { c, d: L.d, k, ox, wCss, hCss };
  });
  return { sky, strips };
}

// view: {x0 (world left), s (px/unit), groundY, rect, baseS, baseGroundY, sMin, x0Max}
export function drawStage(ctx, stageIdx, view, t, dim = 0, quality = 1) {
  const st = STAGES[stageIdx % STAGES.length];
  const { rect, s, groundY } = view;
  const g = geo(st.id);
  const W = rect.w, H = rect.h;
  const key = `${st.id}|${W}x${H}|${quality}|${view.baseS.toFixed(4)}|${Math.round(view.x0Max)}`;
  if (cache.key !== key) { Object.assign(cache, buildCache(st, view, quality)); cache.key = key; }
  ctx.save();
  ctx.beginPath(); ctx.rect(rect.x, rect.y, W, H); ctx.clip();
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(cache.sky, Math.round(rect.x * quality), Math.round(rect.y * quality)); ctx.restore();
  // low-power mode: nearest-neighbour strip blits are far cheaper for a software rasterizer
  if (quality <= 1) ctx.imageSmoothingEnabled = false;
  const f = s / view.baseS;
  const blit = (i) => {
    const L = cache.strips[i];
    const dx = rect.x - L.ox * f - view.x0 * L.d * s * L.k;
    ctx.drawImage(L.c, dx, groundY - L.hCss * f, L.wCss * f, L.hCss * f);
  };
  const px = (x, depth) => rect.x + (x - view.x0 * depth) * s * kOf(depth);

  if (st.id === 'village') {
    // clouds drift between sky and mountains
    ctx.fillStyle = 'rgba(255,200,170,0.35)';
    for (let i = 0; i < 5; i++) {
      const cx = ((i * 520 + t * 0.15) % 2600) - 400;
      ctx.beginPath(); ctx.ellipse(px(cx, 0.1), groundY - (330 + i * 25) * s, 140 * s, 16 * s, 0, 0, Math.PI * 2); ctx.fill();
    }
    blit(0); blit(1);
    // drifting leaves
    ctx.fillStyle = 'rgba(120,190,90,0.8)';
    for (const l of g.bits) {
      const x = rect.x + ((((l.x + t * l.sp * 1.4) % 2400) - view.x0 * 0.9) * s * 0.7) % (W + 50);
      const y = rect.y + ((l.y + t * l.sp * 0.6) % (H / s)) * s;
      const a = t * 0.03 + l.ph;
      ctx.beginPath(); ctx.ellipse(x, y, 5 * s, 2.4 * s, a, 0, Math.PI * 2); ctx.fill();
    }
    // floor: wooden rooftop
    ctx.fillStyle = '#5b3424'; ctx.fillRect(rect.x, groundY, W, rect.y + H - groundY);
    ctx.fillStyle = '#7b4a31';
    for (let i = -2; i < 40; i++) {
      const x = rect.x + (i * 80 - (view.x0 % 80)) * s;
      if (x < rect.x + W) ctx.fillRect(x, groundY, 3 * s, rect.y + H - groundY);
    }
    ctx.fillStyle = '#a3624a'; ctx.fillRect(rect.x, groundY, W, 6 * s);
  } else if (st.id === 'shrine') {
    blit(0); blit(1);
    // lanterns (flicker)
    for (const l of g.mid) {
      if (l.lantern) {
        const x = px(l.x, 0.75);
        if (x > rect.x - 80 && x < rect.x + W + 80) {
          const fl = 0.75 + Math.sin(t * 0.3 + l.x) * 0.15 + Math.sin(t * 0.71 + l.x * 2) * 0.1;
          ctx.fillStyle = `rgba(255,120,50,${0.22 * fl})`;
          ctx.beginPath(); ctx.arc(x, groundY - 110 * s, 60 * s, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(x, groundY - 110 * s, 34 * s, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#2a0a10'; ctx.fillRect(x - 3 * s, groundY - 90 * s, 6 * s, 90 * s);
          ctx.fillStyle = `rgba(255,${130 + fl * 60 | 0},70,1)`; ctx.fillRect(x - 11 * s, groundY - 124 * s, 22 * s, 30 * s);
        }
      }
    }
    // embers rising
    for (const e of g.bits) {
      const x = rect.x + ((e.x - view.x0 * 0.8) % 2400 + 2400) % 2400 * s * 0.6;
      const y = groundY - ((e.y + t * e.sp) % 520) * s;
      ctx.fillStyle = `rgba(255,${80 + (e.ph * 20 | 0)},60,${(0.4 + 0.4 * Math.sin(t * 0.1 + e.ph)).toFixed(2)})`;
      ctx.fillRect(x, y, 2.5 * s, 2.5 * s);
    }
    // stone floor
    ctx.fillStyle = '#1d1419'; ctx.fillRect(rect.x, groundY, W, rect.y + H - groundY);
    ctx.fillStyle = '#2d1f26';
    for (let i = -2; i < 40; i++) {
      const x = rect.x + (i * 120 - (view.x0 % 120)) * s;
      if (x < rect.x + W) ctx.fillRect(x, groundY + 4 * s, 116 * s, 18 * s);
    }
    ctx.fillStyle = 'rgba(255,60,60,0.25)'; ctx.fillRect(rect.x, groundY, W, 3 * s);
  } else {
    // tower with blinking light (behind the skyline)
    const tw = px(1000, 0.2);
    ctx.fillStyle = '#20183a'; ctx.beginPath(); ctx.moveTo(tw - 30 * s, groundY); ctx.lineTo(tw, groundY - 420 * s); ctx.lineTo(tw + 30 * s, groundY); ctx.fill();
    ctx.fillStyle = (t >> 5) % 2 ? '#ff3040' : '#601018'; ctx.beginPath(); ctx.arc(tw, groundY - 420 * s, 5 * s, 0, Math.PI * 2); ctx.fill();
    blit(0); blit(1);
    for (const b of g.mid) if (b.sign) drawNeon(ctx, b, px(b.x, 0.6), b.w * s * 0.85, b.h * s, groundY, s, t, rect, W);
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
      if (x < rect.x + W) ctx.fillRect(x, groundY + 14 * s, 60 * s, 4 * s);
    }
    ctx.fillStyle = 'rgba(140,160,255,0.35)'; ctx.fillRect(rect.x, groundY, W, 3 * s);
  }
  if (dim > 0) { ctx.fillStyle = `rgba(0,0,0,${dim})`; ctx.fillRect(rect.x, rect.y, W, H); }
  ctx.restore();
}

// A neon sign mounted on a building: dark backing frame, glowing tube outline and lit lettering, with flicker.
function drawNeon(ctx, b, x, w, h, gy, s, t, rect, W) {
  if (x + w < rect.x || x > rect.x + W) return;
  const flick = Math.sin(t * 0.05 + b.hue) > -0.85 && !((t + b.hue) % 97 < 3);
  const col = flick ? `hsl(${b.hue},95%,62%)` : `hsl(${b.hue},40%,28%)`;
  let sx, sy, sw, sh;
  if (b.vertical) { sw = 26 * s; sh = Math.min(h * 0.7, 26 * s * b.word.length); sx = x + w - sw - 6 * s; sy = gy - h + 14 * s; }
  else { sw = w * 0.74; sh = 26 * s; sx = x + w * 0.13; sy = gy - h - 34 * s; }
  // bracket/poles
  ctx.fillStyle = '#0a0a18';
  if (!b.vertical) { ctx.fillRect(sx + sw * 0.2, sy + sh, 3 * s, 34 * s); ctx.fillRect(sx + sw * 0.8, sy + sh, 3 * s, 34 * s); }
  ctx.fillRect(sx - 3 * s, sy - 3 * s, sw + 6 * s, sh + 6 * s);
  if (flick) { ctx.fillStyle = `hsla(${b.hue},95%,60%,0.18)`; ctx.fillRect(sx - 9 * s, sy - 9 * s, sw + 18 * s, sh + 18 * s); }
  ctx.strokeStyle = col; ctx.lineWidth = 2 * s; ctx.strokeRect(sx, sy, sw, sh);
  ctx.fillStyle = col;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (b.vertical) {
    const n = Math.min(b.word.length, Math.floor(sh / (18 * s)));
    ctx.font = `900 ${Math.round(15 * s)}px system-ui, sans-serif`;
    for (let i = 0; i < n; i++) ctx.fillText(b.word[i], sx + sw / 2, sy + (i + 0.5) * sh / n);
  } else {
    ctx.font = `italic 900 ${Math.round(17 * s)}px system-ui, sans-serif`;
    ctx.fillText(b.word, sx + sw / 2, sy + sh / 2 + 1, sw - 8 * s);
  }
}
