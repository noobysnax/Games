// Touch, keyboard, mouse and gamepad merged into one input state.
//   left half of the screen : rest a thumb to push, slide to steer, pull down to brake
//   right half              : flick (see flick.js)
import { Flick } from './flick.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

const REACH = 44; // thumb travel in px for full steer
export class Input {
  static curve(px) { const a = Math.min(1, Math.abs(px) / REACH), dz = 0.07; return Math.sign(px) * Math.pow(Math.max(0, a - dz) / (1 - dz), 1.08); }
  constructor(el) {
    this.state = { sx: 0, sy: 0, ry: 0, hold: false, hx: 0, hy: 0, manual: 0, events: [], manualLock: false }; this.enabled = false; this.airborne = false; this.lefty = false; this.keys = new Set(); this.trail = []; this.stick = null; this.btnManual = 0; this.kind = 'touch'; this.steerK = 1; this.walking = false; this.lookX = 0;
    this.flick = new Flick((e) => { this.state.events.push(e); if (e.type === 'trick') this.onTrick?.(e.id); }); this.pad = new Flick((e) => this.state.events.push(e)); this.fid = null; this.lid = null;
    const now = (e) => e.timeStamp / 1000, U = () => clamp(Math.min(innerWidth, innerHeight) * 0.135, 40, 74);
    el.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return; e.preventDefault(); this.kind = e.pointerType === 'mouse' ? 'mouse' : 'touch'; const left = (e.clientX < innerWidth * 0.5) !== this.lefty && e.pointerType !== 'mouse';
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
      if (left) { if (this.lid !== null) return; this.lid = e.pointerId; this.stick = { x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY }; }
      else { if (this.fid !== null) { this.flick.cancel(); } this.fid = e.pointerId; this.ox = e.clientX; this.oy = e.clientY; this.u = U(); this.lx = e.clientX; this.trail = [{ x: e.clientX, y: e.clientY, t: now(e) }]; this.flick.down(0, 0, now(e), this.airborne); }
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.lid) { const s = this.stick; s.x = e.clientX; s.y = e.clientY; const R = 46, dx = s.x - s.cx, dy = s.y - s.cy, d = Math.hypot(dx, dy); if (d > R * 1.25) { const k = (d - R * 1.25) / d; s.cx += dx * k; s.cy += dy * k; } }
      else if (e.pointerId === this.fid) { const l = e.getCoalescedEvents?.() || []; for (const c of l.length ? l : [e]) { const t = now(c) || now(e); this.flick.move((c.clientX - this.ox) / this.u, -(c.clientY - this.oy) / this.u, t, this.airborne); this.trail.push({ x: c.clientX, y: c.clientY, t }); } if (this.walking) { this.lookX += e.clientX - (this.lx ?? e.clientX); this.lx = e.clientX; } }
    });
    const up = (e) => { if (e.pointerId === this.lid) { this.lid = null; this.stick = null; } else if (e.pointerId === this.fid) { if (e.type === 'pointerup') this.flick.up(now(e), this.airborne); else this.flick.cancel(); this.fid = null; this.upT = now(e); } };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('contextmenu', (e) => e.preventDefault());
    const K = { ArrowUp: 'ollie', ArrowLeft: 'kickflip', ArrowRight: 'heelflip', ArrowDown: 'shove', KeyJ: 'varial', KeyL: 'varheel', KeyI: 'hardflip', KeyK: 'inward', KeyQ: 'tre', KeyE: 'laser', KeyU: 'fsshove' }; const ONE = { KeyF: 'board', KeyX: 'hippie' };
    addEventListener('keydown', (e) => { if (!this.enabled || e.target.closest?.('input,select')) return; if (e.repeat) { if (K[e.code] || e.code === 'Space') e.preventDefault(); return; } this.keys.add(e.code); if (/^Key|^Arrow|^Space|^Shift/.test(e.code)) this.kind = 'keys'; if (ONE[e.code]) this.state.events.push({ type: ONE[e.code] }); if (K[e.code]) { e.preventDefault(); this.state.events.push({ type: 'pop', power: this.keys.has('Space') ? 1 : 0.86, nollie: this.keys.has('AltLeft') }, { type: 'trick', id: K[e.code] }); this.spaceUsed = true; this.onTrick?.(K[e.code]); } if (e.code === 'Space') { e.preventDefault(); this.spaceT = performance.now(); this.spaceUsed = false; } });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.code === 'Space' && this.enabled && !this.spaceUsed && !this.airborne) { const h = (performance.now() - this.spaceT) / 1000; this.state.events.push({ type: 'pop', power: Math.min(1, 0.55 + h * 1.3) }, { type: 'trick', id: 'ollie' }); } });
    addEventListener('blur', () => this.release());
  }
  release() { this.keys.clear(); this.lid = this.fid = null; this.stick = null; this.flick.cancel(); this.btnManual = 0; this.state.events.length = 0; }
  poll(airborne) {
    this.airborne = airborne; const s = this.state, t = performance.now() / 1000, k = this.keys; let sx = 0, ry = 0, push = false; this.flick.update(t);
    if (this.stick) { const q = this.stick; sx = Input.curve(q.x - q.cx); ry = this.walking ? Input.curve(q.cy - q.y) : clamp((q.cy - q.y) / 54, -1, 1); push = ry > -0.5; }
    if (k.has('KeyA')) sx = -1; if (k.has('KeyD')) sx = 1; if (k.has('KeyW')) { ry = 1; push = true; } if (k.has('KeyS')) { ry = -1; push = false; }
    let hold = this.flick.hold, hx = this.flick.hx, hy = this.flick.hy; if (k.has('Space')) hold = true; if (k.has('KeyG')) { hold = true; hx = sx; hy = ry; if (airborne) sx = ry = 0; }
    let man = this.btnManual; if (k.has('ShiftLeft')) man = 1; if (k.has('ShiftRight') || k.has('KeyC')) man = -1;
    const gp = navigator.getGamepads?.()[0]; if (gp && gp.axes.length >= 4) { const a = gp.axes, D = (v) => Math.abs(v) < 0.16 ? 0 : v, B = (i) => gp.buttons[i]?.pressed; if (D(a[0]) || D(a[1])) { sx = D(a[0]); ry = -D(a[1]); push = push || ry > 0.35; this.kind = 'pad'; } if (B(0)) push = true; if (B(4)) man = 1; if (B(5)) man = -1; const r = Math.hypot(a[2], a[3]), P = this.pad; if (r > 0.2) { this.kind = 'pad'; if (!P.active) P.down(0, 0, t, airborne); P.move(a[2] * 1.5, -a[3] * 1.5, t, airborne); } else if (P.active) { if (P.fired) P.up(t, airborne); else { if (P.load) P.up(t, airborne); else P.cancel(); } } P.update(t); if (P.active) { hold = P.hold; hx = P.hx; hy = P.hy; } if (B(6) || B(7)) { hold = true; hx = D(a[0]); hy = -D(a[1]); } this.menuBtn = B(9); if (B(3) && !this.yB) s.events.push({ type: 'board' }); this.yB = B(3); if (B(2) && !this.xB) s.events.push({ type: 'hippie' }); this.xB = B(2); } else this.menuBtn = false;
    s.sx = clamp(sx * this.steerK, -1, 1); s.ry = ry; s.sy = push ? Math.max(ry, 0.8) : ry; s.hold = hold; s.hx = hx; s.hy = hy; if (!man) s.manualLock = false; s.manual = s.manualLock ? 0 : man; return s;
  }
}
