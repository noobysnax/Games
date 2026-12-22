// Everything you hear is synthesised here: effects, voices, ten arena tracks and ten super themes.
const A = { ctx: null, vol: { music: 0.7, sfx: 0.9, voice: 0.8 }, muted: false, speech: true, playing: null, step: 0, next: 0, heat: 0, duck: 1 };
try { A.muted = localStorage.getItem('acc.muted') === '1'; const v = JSON.parse(localStorage.getItem('acc.vol') || 'null'); if (v) Object.assign(A.vol, v); if (localStorage.getItem('acc.music') === '0' && !v) A.vol.music = 0; A.speech = localStorage.getItem('acc.speech') !== 'false'; } catch (e) { /* private mode */ }

export function unlockAudio() {
  try {
    if (!A.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const c = A.ctx = new AC(); const g = v => { const n = c.createGain(); n.gain.value = v; return n; };
      A.master = g(A.muted ? 0 : 0.85); A.master.connect(c.destination); const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.16; comp.connect(A.master);
      A.sfx = g(A.vol.sfx); A.sfx.connect(comp); A.voice = g(A.vol.voice); A.voice.connect(comp); A.musicBus = g(1); A.music = g(A.vol.music * 0.5); A.musicBus.connect(A.music); A.music.connect(comp);
      const n = A.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // a short synthetic hall
      const ir = c.createBuffer(2, c.sampleRate * 1.7, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); let lp = 0; for (let i = 0; i < q.length; i++) { const t = i / q.length; lp += ((Math.random() * 2 - 1) - lp) * (0.75 - t * 0.6); q[i] = lp * Math.pow(1 - t, 3.2); } }
      const cv = c.createConvolver(); cv.buffer = ir; A.verb = g(0.3); A.verb.connect(cv); cv.connect(comp); A.mverb = g(0.35); A.mverb.connect(cv);
      const dl = c.createDelay(1); dl.delayTime.value = 0.28; const fb = g(0.32); A.echo = g(0.3); A.echo.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(A.music); A.dl = dl;
      const sh = A.dist = c.createWaveShaper(); const cu = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; cu[i] = Math.tanh(x * 3.2); } sh.curve = cu; const dg = g(0.5); sh.connect(dg); dg.connect(A.sfx); A.mdist = c.createWaveShaper(); A.mdist.curve = cu; const mg = g(0.3); A.mdist.connect(mg); mg.connect(A.musicBus);
    }
    if (A.ctx.state !== 'running') A.ctx.resume();
  } catch (e) { A.ctx = null; }
}
export function suspendAudio(v) { try { if (A.ctx) v ? A.ctx.suspend() : A.ctx.resume(); } catch (e) { /* ignore */ } }
export const isMuted = () => A.muted;
export function setMuted(v) { A.muted = v; try { localStorage.setItem('acc.muted', v ? '1' : '0'); } catch (e) { /* private mode */ } if (A.master) A.master.gain.value = v ? 0 : 0.85; if (v) try { speechSynthesis.cancel(); } catch (e) { /* none */ } }
export const volumes = A.vol;
export function setVolume(k, v) { A.vol[k] = v; try { localStorage.setItem('acc.vol', JSON.stringify(A.vol)); } catch (e) { /* private mode */ } if (A.ctx) { A.music.gain.value = A.vol.music * 0.5; A.sfx.gain.value = A.vol.sfx; A.voice.gain.value = A.vol.voice; } }
export const speechOn = () => A.speech;
export function setSpeech(v) { A.speech = v; try { localStorage.setItem('acc.speech', JSON.stringify(v)); } catch (e) { /* private mode */ } }
const ok = () => A.ctx && A.ctx.state === 'running' && !A.muted;

// ---------- building blocks ----------
function env(g, t, a, d, v, s = 0.0001) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(v, 0.0002), t + a); g.gain.exponentialRampToValueAtTime(s, t + a + d); }
function out(node, dest, pan, wet, music) { let n = node; if (pan) { const p = A.ctx.createStereoPanner(); p.pan.value = pan; n.connect(p); n = p; } n.connect(dest); if (wet) { const w = A.ctx.createGain(); w.gain.value = wet; n.connect(w); w.connect(music ? A.mverb : A.verb); } return n; }
function tone(f0, f1, dur, vol, { type = 'sine', at = 0, a = 0.004, dest = A.sfx, pan = 0, wet = 0, lp = 0, det = 0, time } = {}) { const c = A.ctx, t = time ?? c.currentTime + at; const o = c.createOscillator(), g = c.createGain(); o.type = type; o.detune.value = det; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t + dur); env(g, t, a, dur, vol); if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(lp, t); f.frequency.exponentialRampToValueAtTime(Math.max(120, lp * 0.3), t + dur); o.connect(f); f.connect(g); } else o.connect(g); out(g, dest, pan, wet, dest === A.musicBus); o.start(t); o.stop(t + a + dur + 0.03); }
function noise(freq, f1, dur, vol, { type = 'bandpass', q = 1, at = 0, a = 0.002, dest = A.sfx, pan = 0, wet = 0, time } = {}) { const c = A.ctx, t = time ?? c.currentTime + at; const s = c.createBufferSource(); s.buffer = A.noise; s.playbackRate.value = 0.85 + Math.random() * 0.3; const f = c.createBiquadFilter(), g = c.createGain(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur); env(g, t, a, dur, vol); s.connect(f); f.connect(g); out(g, dest, pan, wet, dest === A.musicBus); s.start(t, Math.random()); s.stop(t + a + dur + 0.03); }
function bell(f, dur, vol, o = {}) { for (const [r, v] of [[1, 1], [2.76, 0.45], [5.4, 0.2], [8.9, 0.09]]) tone(f * r, f * r, dur / Math.sqrt(r), vol * v, { a: 0.002, ...o }); }
const R = (a, b) => a + Math.random() * (b - a);

// a grunt or shout: buzzing source through two moving formants
const VOW = { a: [750, 1200], o: [480, 850], e: [520, 1800], i: [320, 2300], u: [340, 760] };
function voice(v, kind, pan = 0) {
  if (!v || A.vol.voice <= 0) return; const c = A.ctx, t = c.currentTime; const T = { attack: [0.15, 1.18, 0.8, 'a', 'e', 0.5], heavy: [0.3, 1.3, 0.65, 'a', 'o', 0.75], hurt: [0.17, 1.35, 0.7, 'u', 'a', 0.5], super: [0.85, 0.95, 1.4, 'o', 'a', 0.95], ko: [1.0, 1.4, 0.45, 'a', 'u', 0.8], win: [0.45, 0.95, 1.25, 'e', 'a', 0.6] }[kind]; const [dur, p0, p1, v0, v1, vol] = T;
  if (v.t === 'robot') { for (let i = 0; i < (kind === 'super' ? 6 : 2); i++) tone(v.f * [2, 3, 4, 3, 6, 8][i], v.f * [2, 3, 4, 3, 6, 8][i], 0.09, 0.12 * vol, { type: 'square', at: i * 0.1, dest: A.voice, wet: 0.3, lp: 1800 }); return; }
  const o = c.createOscillator(), o2 = c.createOscillator(), src = c.createGain(), g = c.createGain(); o.type = 'sawtooth'; o2.type = v.t === 'wood' ? 'sine' : 'square'; const f = v.f * R(0.96, 1.05) * (kind === 'attack' ? 1.1 : 1); for (const q of [o, o2]) { q.frequency.setValueAtTime(f * p0, t); q.frequency.linearRampToValueAtTime(f * (p0 + p1) / 2 * 1.1, t + dur * 0.3); q.frequency.exponentialRampToValueAtTime(f * p1, t + dur); } o2.detune.value = 9; const m2 = c.createGain(); m2.gain.value = 0.3; o.connect(src); o2.connect(m2); m2.connect(src);
  const n = c.createBufferSource(); n.buffer = A.noise; const ng = c.createGain(); ng.gain.value = v.t === 'rough' || v.t === 'deep' ? 0.3 : v.t === 'wood' ? 0.6 : 0.14; n.connect(ng); ng.connect(src); const sc = v.f > 180 ? 1.16 : v.f < 90 ? 0.86 : 1;
  for (let i = 0; i < 2; i++) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = 6; b.frequency.setValueAtTime(VOW[v0][i] * sc, t); b.frequency.linearRampToValueAtTime(VOW[v1][i] * sc, t + dur * 0.7); const bg = c.createGain(); bg.gain.value = i ? 0.8 : 1.3; src.connect(b); b.connect(bg); bg.connect(g); } env(g, t, 0.018, dur, vol * 1.1); out(g, A.voice, pan, kind === 'super' || kind === 'ko' ? 0.6 : 0.2); for (const q of [o, o2, n]) { q.start(t); q.stop(t + dur + 0.1); }
}

export const SFX = {
  ui() { tone(720, 980, 0.05, 0.13, { type: 'triangle' }); noise(5200, 0, 0.02, 0.06, { q: 2 }); }, uiBack() { tone(560, 380, 0.07, 0.13, { type: 'triangle' }); },
  select() { bell(660, 0.5, 0.12, { wet: 0.5 }); bell(990, 0.6, 0.09, { at: 0.07, wet: 0.5 }); noise(400, 3000, 0.16, 0.12); }, unlock() { [523, 659, 784, 1047].forEach((f, i) => bell(f, 0.8, 0.12, { at: i * 0.09, wet: 0.7 })); },
  whiff(p = 0, pan = 0) { noise(1500 - p * 380, 420, 0.1 + p * 0.05, 0.16 + p * 0.07, { q: 0.9, pan, a: 0.02 }); },
  hit(p = 1, pan = 0, dmg = 40) { noise(3400 - p * 500, 900, 0.05 + p * 0.03, 0.42 + p * 0.1, { q: 0.6, pan }); tone(210 - p * 26, 42, 0.11 + p * 0.07, 0.62 + p * 0.1, { pan }); tone(130, 50, 0.08 + p * 0.03, 0.3, { type: 'square', dest: A.dist, pan }); if (p >= 2) { noise(900, 160, 0.18, 0.35, { type: 'lowpass', pan, wet: 0.3 }); } if (p >= 3 || dmg > 120) { tone(74, 26, 0.5, 0.75, { wet: 0.3 }); noise(260, 60, 0.5, 0.5, { type: 'lowpass', wet: 0.5 }); noise(5200, 1200, 0.12, 0.2, { wet: 0.5 }); } },
  block(pan = 0) { noise(3800, 2400, 0.05, 0.3, { q: 2.5, pan }); tone(420, 260, 0.08, 0.22, { type: 'triangle', pan }); bell(1500, 0.12, 0.05, { pan }); },
  perfect() { bell(1320, 0.7, 0.2, { wet: 0.8 }); bell(1980, 0.8, 0.14, { at: 0.04, wet: 0.8 }); noise(6000, 2000, 0.2, 0.2, { wet: 0.5 }); }, crush() { noise(5000, 500, 0.4, 0.45, { q: 0.7, wet: 0.5 }); for (let i = 0; i < 7; i++) bell(R(900, 3200), 0.2, 0.06, { at: i * 0.03, wet: 0.4 }); tone(160, 30, 0.5, 0.6); },
  burst() { tone(60, 420, 0.25, 0.5, { type: 'sawtooth', lp: 3000 }); noise(300, 6000, 0.3, 0.4, { wet: 0.6 }); tone(90, 26, 0.7, 0.8, { at: 0.1, wet: 0.4 }); }, armor() { bell(320, 0.3, 0.24); noise(2400, 0, 0.06, 0.3, { q: 3 }); }, wall() { tone(90, 30, 0.35, 0.8, { wet: 0.4 }); noise(700, 90, 0.4, 0.5, { type: 'lowpass', wet: 0.4 }); },
  jump() { noise(700, 1500, 0.09, 0.12, { a: 0.02 }); tone(180, 330, 0.08, 0.1); }, land(h) { tone(h ? 95 : 140, 38, h ? 0.25 : 0.08, h ? 0.6 : 0.2); noise(500, 200, h ? 0.2 : 0.06, h ? 0.3 : 0.1, { type: 'lowpass' }); }, dash() { noise(600, 2600, 0.16, 0.2, { a: 0.03 }); }, throw() { noise(500, 1200, 0.18, 0.26, { a: 0.03 }); tone(160, 70, 0.2, 0.3, { type: 'triangle' }); },
  counter() { bell(1180, 0.5, 0.2, { wet: 0.6 }); tone(500, 1500, 0.15, 0.12, { type: 'triangle' }); }, clash() { bell(880, 0.4, 0.2, { wet: 0.5 }); noise(4000, 1500, 0.2, 0.35, { q: 1.5 }); }, low() { tone(880, 880, 0.06, 0.08, { type: 'square' }); },
  count() { bell(330, 0.5, 0.18, { wet: 0.5 }); }, ko() { tone(150, 22, 1.5, 1, { wet: 0.6 }); noise(900, 50, 1.3, 0.6, { type: 'lowpass', wet: 0.7 }); bell(196, 2.4, 0.22, { at: 0.06, wet: 1 }); }, gong() { bell(147, 2, 0.24, { wet: 0.9 }); noise(2600, 800, 0.4, 0.1, { q: 1.5, wet: 0.7 }); }, win() { [392, 494, 587, 784].forEach((f, i) => tone(f, f, 0.5, 0.11, { type: 'sawtooth', at: i * 0.1, lp: 2400, wet: 0.6 })); }, lose() { [330, 294, 247].forEach((f, i) => tone(f, f * 0.99, 0.6, 0.11, { type: 'triangle', at: i * 0.18, wet: 0.7 })); },
  // one voice per element family
  fx(k, ex) {
    const v = ex ? 1.25 : 1; switch (k) {
      case 'wind': case 'kites': noise(500, 3200, 0.4, 0.3 * v, { a: 0.09, q: 1.6, wet: 0.4 }); tone(620, 1240, 0.22, 0.09 * v, { type: 'triangle', wet: 0.4 }); break;
      case 'star': case 'eclipse': case 'orbit': [880, 1318, 1760, 2637].forEach((f, i) => bell(f, 0.4, 0.07 * v, { at: i * 0.045, wet: 0.8 })); break; case 'beam': tone(110, 880, 0.6, 0.2, { type: 'sawtooth', lp: 4000, wet: 0.5 }); break;
      case 'fire': case 'meltdown': case 'ember': case 'lastember': case 'arc': noise(420, 1300, 0.4, 0.45 * v, { type: 'lowpass', a: 0.05, wet: 0.3 }); tone(90, 46, 0.35, 0.3 * v, { type: 'sawtooth', lp: 700 }); break; case 'steam': noise(5000, 2500, 0.45, 0.24 * v, { type: 'highpass', a: 0.03 }); tone(130, 260, 0.2, 0.25); break;
      case 'rain': case 'storm': case 'bolt': for (let i = 0; i < 5; i++) noise(R(3000, 6500), 1200, 0.04, 0.24 * v, { q: 3, at: i * 0.03, pan: R(-0.4, 0.4) }); tone(1900, 700, 0.2, 0.05 * v, { type: 'square' }); break; case 'leaf': case 'overgrowth': case 'hare': case 'seed': case 'spore': for (let i = 0; i < 5; i++) noise(R(900, 2200), 500, 0.06, 0.24 * v, { q: 4, at: i * 0.04 }); tone(200, 95, 0.3, 0.28, { type: 'triangle' }); break;
      case 'wave': case 'maelstrom': noise(300, 1700, 0.55, 0.42 * v, { a: 0.12, q: 0.7, wet: 0.4 }); tone(70, 44, 0.5, 0.4); break; case 'chain': for (let i = 0; i < 8; i++) bell(R(1500, 2600), 0.07, 0.05, { at: i * 0.026 }); break; case 'magic': case 'finale': case 'card': case 'cardlet': [1047, 1319, 1175, 1568].forEach((f, i) => tone(f, f * 1.02, 0.13, 0.08 * v, { type: 'triangle', at: i * 0.05, wet: 0.7 })); noise(3000, 6000, 0.14, 0.12); break;
      case 'glass': case 'shatter': case 'shard': for (let i = 0; i < 6; i++) bell(R(1800, 4200), 0.28, 0.05 * v, { at: i * 0.028, wet: 0.6 }); break; case 'sand': noise(1200, 3200, 0.45, 0.26 * v, { a: 0.08, q: 0.7 }); break; case 'metal': case 'fullload': bell(180, 0.5, 0.26 * v, { wet: 0.3 }); noise(1500, 500, 0.12, 0.3, { q: 2 }); break; default: tone(320, 700, 0.25, 0.14, { type: 'triangle' });
    }
  },
  zap() { for (let i = 0; i < 6; i++) noise(R(2500, 7000), 900, 0.06, 0.4, { q: 2, at: i * 0.03, wet: 0.5 }); tone(120, 28, 0.6, 0.8, { wet: 0.5 }); },
  superStart(id) { // riser plus the fighter's own theme phrase
    const M = SUPER[id] || SUPER.juno; duck(0.25, 1.6); tone(55, 660, 0.72, 0.2, { type: 'sawtooth', lp: 2600, a: 0.1, wet: 0.4 }); noise(300, 7000, 0.75, 0.26, { a: 0.3, wet: 0.4 }); M.n.forEach((n, i) => { const f = 440 * Math.pow(2, (n - 69) / 12), at = 0.04 + i * M.d; for (const d of [-7, 7]) tone(f, f, M.l || 0.26, M.v || 0.09, { type: M.t, at, det: d, lp: M.lp || 3600, wet: 0.6 }); if (M.b) bell(f * 2, 0.4, 0.05, { at, wet: 0.7 }); }); tone(70, 24, 1.1, 0.95, { at: 0.72, wet: 0.5 }); noise(1800, 120, 0.7, 0.4, { at: 0.72, wet: 0.6, type: 'lowpass' });
  },
};
const SUPER = { juno: { t: 'square', n: [74, 78, 81, 86, 85, 90], d: 0.1, v: 0.055 }, orrel: { t: 'sine', n: [69, 76, 81, 83, 88], d: 0.13, b: 1, v: 0.12 }, bram: { t: 'sawtooth', n: [45, 45, 48, 45, 51, 50], d: 0.11, v: 0.13, lp: 1500 }, vesper: { t: 'triangle', n: [86, 85, 81, 78, 74, 73, 69], d: 0.075, v: 0.14 }, moss: { t: 'triangle', n: [50, 53, 57, 56, 50], d: 0.14, v: 0.2, lp: 1400 }, halla: { t: 'sawtooth', n: [57, 64, 69, 71, 76], d: 0.13, v: 0.09, lp: 2200 }, lumen: { t: 'triangle', n: [72, 75, 71, 74, 70, 73, 84], d: 0.085, v: 0.14, b: 1 }, dune: { t: 'square', n: [74, 75, 78, 79, 81, 82, 86], d: 0.08, v: 0.05 }, gantry: { t: 'square', n: [38, 38, 50, 38, 45, 50], d: 0.1, v: 0.09, lp: 1200 }, ashgar: { t: 'sawtooth', n: [38, 39, 45, 44, 38], d: 0.15, l: 0.4, v: 0.14, lp: 1700 } };
function duck(v, s) { if (!A.ctx || !A.musicBus) return; const g = A.musicBus.gain, t = A.ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v, t + 0.06); g.setValueAtTime(v, t + s); g.linearRampToValueAtTime(1, t + s + 0.5); }

export function play(name, ...a) { if (!ok()) return; try { SFX[name](...a); } catch (e) { /* never break the game over a sound */ } }
export function speak(f, kind, pan = 0) { if (!ok()) return; try { voice(f.voice, kind, pan); } catch (e) { /* ignore */ } }
export function announce(text) { play('gong'); if (A.muted || !A.speech || A.vol.voice <= 0) return; try { const S = window.speechSynthesis; if (!S) return; S.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 1.05; u.pitch = 0.55; u.volume = A.vol.voice; S.speak(u); } catch (e) { /* not available */ } }

// simulation events -> sound, panned to where they happen
export function onEvent(e, m) {
  const f = m.p[e.side], pan = Math.max(-0.7, Math.min(0.7, ((e.x ?? f?.x ?? 800) - (m.p[0].x + m.p[1].x) / 2) / 620)); const def = f?.def;
  switch (e.type) {
    case 'hit': play('hit', e.power, pan, e.dmg); if (e.dmg >= 40 && Math.random() < 0.5) speak(def, 'hurt', pan); break; case 'block': play('block', pan); break; case 'perfect': play('perfect'); break; case 'guardCrush': play('crush'); break; case 'burst': play('burst'); speak(def, 'heavy'); break; case 'armor': play('armor'); break; case 'wall': play('wall'); break;
    case 'swing': play('whiff', e.power > 60 ? 2 : e.power > 35 ? 1 : 0, pan); if (e.power > 60 ? Math.random() < 0.8 : Math.random() < 0.22) speak(def, e.power > 60 ? 'heavy' : 'attack', pan); break; case 'jump': play('jump'); break; case 'land': play('land', e.heavy); break; case 'dash': case 'airdash': case 'roll': play('dash'); break;
    case 'special': play('fx', e.fx); speak(def, 'attack', pan); break; case 'ex': play('fx', e.fx, true); play('counter'); speak(def, 'heavy', pan); break; case 'projectile': if (e.kind !== 'bolt') play('fx', e.kind); else setTimeout(() => play('zap'), 330); break; case 'super': play('superStart', e.id); speak(def, 'super', pan); break;
    case 'punish': case 'counter': play('counter'); break; case 'ko': play('ko'); speak(def, 'ko', pan); duck(0.12, 1.4); break; case 'throw': play('throw'); break; case 'tech': case 'clash': play('clash'); break; case 'quake': play('wall'); break; case 'teleport': play('fx', 'magic'); break;
  }
}

// ---------- music ----------
// Each track: tempo, root note, scale, chord roots (scale degrees, one per bar), drum and bass patterns, lead phrase, timbres.
const SC = { minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phryg: [0, 1, 4, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], harm: [0, 2, 3, 5, 7, 8, 11], mixo: [0, 2, 4, 5, 7, 9, 10] };
const TR = {
  title: { bpm: 104, root: 50, sc: 'harm', ch: [0, 5, 3, 4], k: 'x.....x.x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', b: 'x..x..x.x..x..x.', lead: [0, null, 2, null, 4, null, 7, 6, null, 4, null, 2, 1, null, null, null], lt: 'triangle', bt: 'sawtooth', pad: 1 },
  market: { bpm: 138, root: 50, sc: 'mixo', ch: [0, 6, 3, 0], k: 'x...x...x...x...', s: '....x.......x..x', h: 'x.xxx.xxx.xxx.xx', b: 'x.x..x.xx.x..x.x', lead: [4, null, 4, 5, 7, null, 5, 4, 2, null, 4, null, 2, 1, 0, null], lt: 'square', bt: 'triangle', pluck: 1 },
  stars: { bpm: 122, root: 45, sc: 'lydian', ch: [0, 1, 4, 5], k: 'x.....x...x.....', s: '........x.......', h: '..x...x...x...x.', b: 'x.......x..x....', lead: [7, null, null, 4, null, 6, null, null, 9, null, 8, null, 4, null, null, null], lt: 'sine', bt: 'triangle', pad: 1, bell: 1 },
  forge: { bpm: 146, root: 40, sc: 'minor', ch: [0, 0, 5, 6], k: 'x..x..x.x..x..x.', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', b: 'x.xxx.xxx.xxx.xx', lead: [0, null, 0, 2, null, 3, null, 2, 0, null, null, 4, 3, null, 2, null], lt: 'sawtooth', bt: 'sawtooth', dist: 1, clang: 1 },
  rain: { bpm: 128, root: 47, sc: 'dorian', ch: [0, 3, 5, 4], k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', b: '..x...x...x...x.', lead: [4, null, 6, null, 7, null, null, 6, 4, null, 2, null, 3, null, null, null], lt: 'sawtooth', bt: 'square', pad: 1, arp: 1 },
  grove: { bpm: 116, root: 45, sc: 'dorian', ch: [0, 0, 6, 3], k: 'x..x....x..x....', s: '......x.......x.', h: 'x..x..x.x..x..x.', b: 'x.....x.x.......', lead: [0, null, 1, 2, null, null, 4, null, 3, null, 2, null, 0, null, null, null], lt: 'triangle', bt: 'sine', pluck: 1, toms: 1 },
  tide: { bpm: 132, root: 43, sc: 'dorian', ch: [0, 6, 5, 6], k: 'x.....x.....x...', s: '......x.........', h: 'x..x..x..x..x...', b: 'x..x..x..x..x...', lead: [7, null, null, 6, null, 4, 5, null, null, 4, null, 2, 4, null, null, null], lt: 'square', bt: 'sawtooth', pad: 1 },
  stage: { bpm: 134, root: 48, sc: 'harm', ch: [0, 4, 0, 5], k: 'x.......x.......', s: '....x.......x...', h: 'x..xx..xx..xx..x', b: 'x...x...x...x...', lead: [4, null, 3, 2, null, 6, null, 7, null, 6, 4, null, 2, null, 0, null], lt: 'triangle', bt: 'triangle', pluck: 1, swing: 0.16 },
  mirage: { bpm: 126, root: 50, sc: 'phryg', ch: [0, 1, 0, 6], k: 'x..x..x.x...x...', s: '....x.....x.x...', h: 'x.xx.xx.x.xx.xx.', b: 'x..x..x.x...x...', lead: [0, 1, 2, null, 1, 0, null, 2, 3, 4, 3, 2, 1, null, 0, null], lt: 'square', bt: 'triangle', pluck: 1, toms: 1 },
  dock: { bpm: 142, root: 48, sc: 'major', ch: [0, 4, 5, 3], k: 'x...x...x...x...', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', b: 'x.x.x.x.x.x.x.x.', lead: [4, null, null, 2, 4, null, 7, null, 6, null, null, 4, 2, null, 1, null], lt: 'sawtooth', bt: 'square', arp: 1 },
  throne: { bpm: 150, root: 38, sc: 'harm', ch: [0, 5, 0, 4], k: 'x.xx..x.x.xx..x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', b: 'xxx.xxx.xxx.xxx.', lead: [0, null, null, 6, 7, null, 6, null, 5, null, 4, null, 2, null, 1, null], lt: 'sawtooth', bt: 'sawtooth', dist: 1, pad: 1, toms: 1 },
};
const mf = n => 440 * Math.pow(2, (n - 69) / 12);
export function startMusic(id = 'title') { A.want = id; if (!A.ctx) return; if (A.playing === id) return; const was = A.playing; A.playing = id; A.next = A.ctx.currentTime + 0.12; A.step = 0; if (A.dl) A.dl.delayTime.value = Math.min(0.9, 60 / (TR[id] || TR.title).bpm * 0.75); if (!was) pump(); }
export function stopMusic() { A.playing = null; A.want = null; }
export function resumeMusic() { if (A.want && A.ctx && !A.playing) startMusic(A.want); }
export function setHeat(v) { A.heat = v; } // 0..1: adds layers when a round gets close
function pump() { if (!A.playing || !A.ctx) return; const T = TR[A.playing] || TR.title; const sp = 60 / T.bpm / 4; if (A.next < A.ctx.currentTime - 0.5) A.next = A.ctx.currentTime + 0.05; while (A.next < A.ctx.currentTime + 0.22) { if (ok() && A.vol.music > 0) try { bar(T, A.step, A.next + (A.step % 2 ? sp * (T.swing || 0) : 0), sp); } catch (e) { /* skip a step */ } A.next += sp; A.step++; } setTimeout(pump, 70); }
function bar(T, n, t, sp) {
  const s = n % 16, br = Math.floor(n / 16), sec = Math.floor(br / 4) % 4, sc = SC[T.sc], M = A.musicBus; const deg = (d, o = 0) => mf(T.root + 12 * o + sc[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7)); const ch = T.ch[br % 4]; const full = sec !== 0 || br > 15 || A.heat > 0.5; const hot = A.heat > 0.5; const o = { time: t, dest: M };
  if (T.k[s] === 'x' && (full || s % 8 === 0)) { tone(150, 42, 0.2, 0.75, o); noise(3000, 0, 0.012, 0.16, o); } if (T.s[s] === 'x' && full) { noise(1900, 1100, 0.13, 0.36, { ...o, q: 0.7, wet: 0.25 }); tone(210, 130, 0.09, 0.25, { ...o, type: 'triangle' }); } if (T.h[s] === 'x') noise(8200, 0, s % 4 === 2 ? 0.07 : 0.025, 0.09 * (s % 4 ? 0.7 : 1), { ...o, type: 'highpass', pan: 0.25 });
  if (T.toms && (s === 10 || s === 13 || (s === 7 && hot))) tone([170, 130, 210][s % 3], 70, 0.18, 0.4, { ...o, wet: 0.3, pan: -0.3 }); if (T.clang && s === 12 && full) bell(410, 0.25, 0.1, { ...o, wet: 0.4, pan: 0.35 }); if (br % 4 === 3 && s >= 12 && full) noise(1700, 900, 0.07, 0.16 + (s - 12) * 0.05, { ...o, q: 0.8 }); if (s === 0 && br % 8 === 0 && full) noise(6000, 2500, 1.1, 0.16, { ...o, type: 'highpass', wet: 0.4 });
  if (T.b[s] === 'x') { const f = deg(ch + (s === 14 ? 2 : s === 11 ? 4 : 0), -1); tone(f, f, sp * 1.5, T.dist ? 0.3 : 0.3, { ...o, type: T.bt, lp: hot ? 1300 : 800 }); tone(f / 2 < 30 ? f : f / 2, f / 2 < 30 ? f : f / 2, sp * 1.6, 0.26, o); if (T.dist && full) tone(deg(ch, 0), deg(ch, 0), sp * 1.2, 0.09, { time: t, dest: A.mdist, type: 'sawtooth' }); }
  if (T.pad && s === 0) for (const d of [0, 2, 4]) for (const q of [-8, 8]) tone(deg(ch + d, 1), deg(ch + d, 1), sp * 15, 0.026, { ...o, type: 'sawtooth', a: sp * 3, lp: 1500, det: q, wet: 0.5, pan: q / 16 });
  if (T.arp && full) { const d = [0, 2, 4, 7, 4, 2][n % 6]; tone(deg(ch + d, 2), deg(ch + d, 2), sp * 1.1, 0.035, { ...o, type: 'square', lp: 2600, pan: n % 2 ? 0.4 : -0.4, wet: 0.2 }); } if (T.pluck && (s % 4 === 2 || s === 7)) for (const d of [0, 2, 4]) tone(deg(ch + d, 1), deg(ch + d, 1), 0.12, 0.05, { ...o, type: 'triangle', lp: 3200, pan: -0.2 });
  if (sec >= 2 || hot) { const l = T.lead[(s + (br % 2) * 0) % 16]; if (l !== null && l !== undefined) { const f = deg(l + (br % 4 === 2 ? ch % 3 : 0) + (br % 8 === 7 && s > 8 ? 2 : 0), 2); for (const q of [-6, 6]) tone(f, f, sp * 2.4, T.lt === 'sine' || T.lt === 'triangle' ? 0.075 : 0.034, { ...o, type: T.lt, det: q, lp: 3400, wet: 0.35, a: 0.012 }); if (T.bell) bell(f * 2, 0.5, 0.025, { ...o, wet: 0.6 }); const e = A.ctx.createGain(); void e; } if (sec === 3 && s % 8 === 4) tone(deg(ch + 4, 2), deg(ch + 4, 2), sp * 3, 0.03, { time: t, dest: A.echo, type: 'triangle' }); }
}
export const TRACKS = Object.keys(TR);
