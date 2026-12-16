// Keyboard + multi-touch virtual controls. Everything acts on keydown / pointerdown (never click).
import { emptyInput } from './sim.js';

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', Space: 'up',
  ArrowDown: 'down', KeyS: 'down', KeyJ: 'light', KeyZ: 'light', KeyK: 'heavy', KeyX: 'heavy', KeyL: 'special', KeyC: 'special',
  KeyI: 'super', KeyV: 'super', KeyO: 'block', ShiftLeft: 'block', ShiftRight: 'block',
};

export const BUTTONS = [
  { id: 'light', label: 'L', sub: 'Light' },
  { id: 'heavy', label: 'H', sub: 'Heavy' },
  { id: 'special', label: 'S', sub: 'Special' },
  { id: 'block', label: 'B', sub: 'Block' },
  { id: 'up', label: '▲', sub: 'Jump' },
  { id: 'super', label: '★', sub: 'Super' },
];

export function createInput(root) {
  const I = {
    keys: new Set(), touch: emptyInput(), dash: 0, lastTap: {}, enabled: false, usingTouch: false,
    stick: { id: null, ox: 0, oy: 0, x: 0, y: 0, lastX: 0, lastT: 0 }, btnEls: {}, onAny: null, layoutMode: 'landscape',
  };

  window.addEventListener('keydown', e => {
    const k = KEYMAP[e.code];
    if (k && I.enabled) e.preventDefault();
    if (!k || e.repeat) return;
    if ((k === 'left' || k === 'right') && I.enabled) {
      const now = performance.now();
      if (I.lastTap[k] && now - I.lastTap[k] < 230) I.dash = k === 'right' ? 1 : -1;
      I.lastTap[k] = now;
    }
    I.keys.add(k);
  }, { passive: false });
  window.addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) I.keys.delete(k); });
  window.addEventListener('blur', () => { I.keys.clear(); releaseAll(I); });

  // --- touch overlay ---
  const wrap = document.createElement('div');
  wrap.id = 'touch';
  wrap.innerHTML = `<div id="stickZone"><div id="stickBase"><div id="stickKnob"></div></div></div><div id="btnZone"></div>`;
  root.appendChild(wrap);
  I.wrap = wrap;
  const zone = wrap.querySelector('#stickZone');
  const base = wrap.querySelector('#stickBase');
  const knob = wrap.querySelector('#stickKnob');
  I.zone = zone; I.base = base; I.knob = knob;
  const btnZone = wrap.querySelector('#btnZone');
  for (const b of BUTTONS) {
    const el = document.createElement('div');
    el.className = `tbtn tbtn-${b.id}`;
    el.dataset.btn = b.id;
    el.innerHTML = `<span class="tl">${b.label}</span><span class="ts">${b.sub}</span>`;
    el.setAttribute('role', 'button'); el.setAttribute('aria-label', b.sub);
    btnZone.appendChild(el);
    I.btnEls[b.id] = el;
    const down = e => {
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      el.classList.add('down'); I.touch[b.id] = true; I.usingTouch = true;
      if (I.onAny) I.onAny();
      if (navigator.vibrate && b.id !== 'block') try { navigator.vibrate(8); } catch (_) {}
    };
    const up = e => { e.preventDefault(); el.classList.remove('down'); I.touch[b.id] = false; };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
  }

  const R = 52; // stick radius px
  zone.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (I.stick.id !== null) return;
    try { zone.setPointerCapture(e.pointerId); } catch (_) {}
    I.usingTouch = true;
    const r = zone.getBoundingClientRect();
    I.stick.id = e.pointerId; I.stick.ox = e.clientX; I.stick.oy = e.clientY; I.stick.x = 0; I.stick.y = 0;
    base.style.left = (e.clientX - r.left) + 'px'; base.style.top = (e.clientY - r.top) + 'px';
    base.classList.add('active');
    if (I.onAny) I.onAny();
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId !== I.stick.id) return;
    e.preventDefault();
    let dx = e.clientX - I.stick.ox, dy = e.clientY - I.stick.oy;
    const d = Math.hypot(dx, dy);
    if (d > R) {
      // drag the base along so direction changes stay responsive
      const k = (d - R) / d;
      I.stick.ox += dx * k; I.stick.oy += dy * k; dx -= dx * k; dy -= dy * k;
      const r = zone.getBoundingClientRect();
      base.style.left = (I.stick.ox - r.left) + 'px'; base.style.top = (I.stick.oy - r.top) + 'px';
    }
    const nx = dx / R, ny = dy / R;
    const now = performance.now();
    // flick = dash
    // double flick (out-in-out within ~300 ms) = dash, mirroring keyboard double-tap
    if (Math.abs(nx) > 0.8 && Math.abs(I.stick.lastX) <= 0.8 && now - I.stick.lastT < 160) {
      const dir = Math.sign(nx);
      if (I.stick.flickDir === dir && now - I.stick.flickT < 320) { I.dash = dir; I.stick.flickDir = 0; }
      else { I.stick.flickDir = dir; I.stick.flickT = now; }
    }
    if (Math.abs(nx) < 0.3) { I.stick.lastT = now; }
    I.stick.lastX = nx;
    I.stick.x = nx; I.stick.y = ny;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  const end = e => {
    if (e.pointerId !== I.stick.id) return;
    I.stick.id = null; I.stick.x = 0; I.stick.y = 0; I.stick.lastX = 0;
    knob.style.transform = 'translate(0px,0px)';
    base.classList.remove('active');
    base.style.left = ''; base.style.top = '';
  };
  zone.addEventListener('pointerup', end);
  zone.addEventListener('pointercancel', end);
  zone.addEventListener('lostpointercapture', end);
  // block browser gestures on the overlay
  for (const ev of ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu']) wrap.addEventListener(ev, e => e.preventDefault(), { passive: false });
  return I;
}

function releaseAll(I) {
  for (const k in I.touch) if (typeof I.touch[k] === 'boolean') I.touch[k] = false;
  for (const el of Object.values(I.btnEls)) el.classList.remove('down');
}

export function setControlsVisible(I, v) {
  I.wrap.classList.toggle('show', v);
  if (!v) { releaseAll(I); I.stick.id = null; I.stick.x = I.stick.y = 0; }
}

export function readInput(I) {
  const inp = emptyInput();
  const k = I.keys;
  const sx = I.stick.x, sy = I.stick.y;
  inp.left = k.has('left') || sx < -0.38;
  inp.right = k.has('right') || sx > 0.38;
  inp.up = k.has('up') || sy < -0.6 || I.touch.up;
  inp.down = k.has('down') || sy > 0.55;
  for (const b of ['light', 'heavy', 'special', 'super', 'block']) inp[b] = k.has(b) || I.touch[b];
  if (inp.left && inp.right) { inp.left = inp.right = false; }
  inp.dash = I.dash; I.dash = 0;
  return inp;
}

export function setSuperReady(I, ready) { I.btnEls.super?.classList.toggle('ready', ready); }
