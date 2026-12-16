// WebAudio synthesized SFX + a light taiko/bass music loop. Unlocks on first gesture; never throws.
const A = { ctx: null, master: null, sfx: null, music: null, muted: false, musicOn: true, noise: null, nextBeat: 0, step: 0, playing: false, voice: true };

try { A.muted = localStorage.getItem('acc.muted') === '1'; A.musicOn = localStorage.getItem('acc.music') !== '0'; } catch (e) { /* private mode */ }

export function unlockAudio() {
  try {
    if (!A.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      A.ctx = new AC();
      A.master = A.ctx.createGain(); A.master.gain.value = A.muted ? 0 : 0.8; A.master.connect(A.ctx.destination);
      const comp = A.ctx.createDynamicsCompressor(); comp.connect(A.master);
      A.sfx = A.ctx.createGain(); A.sfx.gain.value = 0.9; A.sfx.connect(comp);
      A.music = A.ctx.createGain(); A.music.gain.value = A.musicOn ? 0.32 : 0; A.music.connect(comp);
      const len = A.ctx.sampleRate;
      A.noise = A.ctx.createBuffer(1, len, A.ctx.sampleRate);
      const d = A.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (A.ctx.state === 'suspended') A.ctx.resume();
  } catch (e) { A.ctx = null; }
}

export const isMuted = () => A.muted;
export function setMuted(v) {
  A.muted = v;
  try { localStorage.setItem('acc.muted', v ? '1' : '0'); } catch (e) {}
  if (A.master) A.master.gain.value = v ? 0 : 0.8;
  if (v && window.speechSynthesis) try { speechSynthesis.cancel(); } catch (e) {}
}
export const isMusicOn = () => A.musicOn;
export function setMusic(v) {
  A.musicOn = v;
  try { localStorage.setItem('acc.music', v ? '1' : '0'); } catch (e) {}
  if (A.music) A.music.gain.value = v ? 0.32 : 0;
}

function ok() { return A.ctx && A.ctx.state === 'running' && !A.muted; }

function tone({ type = 'sine', f0 = 440, f1 = f0, dur = 0.15, vol = 0.3, at = 0, dest = A.sfx, attack = 0.005 }) {
  const t = A.ctx.currentTime + at;
  const o = A.ctx.createOscillator(); const g = A.ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.02);
}

function noise({ dur = 0.1, vol = 0.3, freq = 2000, q = 1, type = 'bandpass', at = 0, f1, dest = A.sfx }) {
  const t = A.ctx.currentTime + at;
  const src = A.ctx.createBufferSource(); src.buffer = A.noise;
  src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const fl = A.ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(freq, t); fl.Q.value = q;
  if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = A.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(fl); fl.connect(g); g.connect(dest); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
}

// --- named sounds ---
export const SFX = {
  ui() { tone({ type: 'triangle', f0: 880, f1: 1320, dur: 0.07, vol: 0.18 }); },
  uiBack() { tone({ type: 'triangle', f0: 660, f1: 440, dur: 0.08, vol: 0.16 }); },
  select() { tone({ type: 'square', f0: 520, f1: 1040, dur: 0.12, vol: 0.12 }); tone({ type: 'sine', f0: 1040, dur: 0.2, vol: 0.12, at: 0.06 }); },
  whiff(p = 0) { noise({ dur: 0.09 + p * 0.03, vol: 0.12 + p * 0.04, freq: 1800 - p * 400, f1: 700, q: 0.8 }); },
  hit(power = 0) {
    noise({ dur: 0.07 + power * 0.05, vol: 0.4 + power * 0.12, freq: 2600 - power * 500, q: 0.7 });
    tone({ type: 'sine', f0: 190 - power * 30, f1: 45, dur: 0.12 + power * 0.08, vol: 0.5 + power * 0.1 });
    if (power >= 2) tone({ type: 'square', f0: 90, f1: 30, dur: 0.25, vol: 0.18 });
    if (power >= 3) noise({ dur: 0.5, vol: 0.3, freq: 400, type: 'lowpass', f1: 80 });
  },
  block() { tone({ type: 'square', f0: 1700, f1: 1500, dur: 0.05, vol: 0.12 }); noise({ dur: 0.06, vol: 0.25, freq: 4200, q: 3 }); tone({ type: 'triangle', f0: 2400, f1: 2200, dur: 0.1, vol: 0.08, at: 0.01 }); },
  jump() { tone({ type: 'sine', f0: 260, f1: 520, dur: 0.1, vol: 0.12 }); noise({ dur: 0.06, vol: 0.08, freq: 900 }); },
  land(heavy) { tone({ type: 'sine', f0: heavy ? 110 : 160, f1: 50, dur: heavy ? 0.25 : 0.08, vol: heavy ? 0.5 : 0.18 }); noise({ dur: heavy ? 0.2 : 0.06, vol: heavy ? 0.25 : 0.1, freq: 500, type: 'lowpass' }); },
  dash() { noise({ dur: 0.18, vol: 0.2, freq: 900, f1: 3000, q: 1 }); },
  throw() { noise({ dur: 0.15, vol: 0.2, freq: 600 }); tone({ type: 'sawtooth', f0: 200, f1: 80, dur: 0.2, vol: 0.12 }); },
  counter() { tone({ type: 'sine', f0: 1500, f1: 3000, dur: 0.18, vol: 0.2 }); tone({ type: 'triangle', f0: 750, f1: 1500, dur: 0.25, vol: 0.15, at: 0.03 }); },
  clash() { tone({ type: 'square', f0: 2200, f1: 1800, dur: 0.15, vol: 0.12 }); noise({ dur: 0.2, vol: 0.3, freq: 3000, q: 2 }); },
  // per-fighter / element specials
  special(fx) {
    switch (fx) {
      case 'orb': tone({ type: 'sawtooth', f0: 300, f1: 1200, dur: 0.35, vol: 0.12 }); noise({ dur: 0.4, vol: 0.18, freq: 800, f1: 3000, q: 3 }); break;
      case 'well': tone({ type: 'sine', f0: 900, f1: 120, dur: 0.6, vol: 0.25 }); tone({ type: 'sine', f0: 905, f1: 125, dur: 0.6, vol: 0.18 }); break;
      case 'veil': tone({ type: 'sine', f0: 1200, f1: 1400, dur: 0.5, vol: 0.12 }); tone({ type: 'sine', f0: 1800, f1: 2100, dur: 0.5, vol: 0.08 }); break;
      case 'hexfist': case 'spark': tone({ type: 'sawtooth', f0: 120, f1: 60, dur: 0.3, vol: 0.18 }); noise({ dur: 0.25, vol: 0.2, freq: 300, type: 'lowpass' }); break;
      case 'lightning': case 'dragon': for (let i = 0; i < 6; i++) noise({ dur: 0.05, vol: 0.25, freq: 3000 + Math.random() * 3000, q: 4, at: i * 0.035 }); tone({ type: 'square', f0: 3000, f1: 1200, dur: 0.3, vol: 0.06 }); break;
      case 'hound': tone({ type: 'sawtooth', f0: 140, f1: 90, dur: 0.35, vol: 0.18 }); noise({ dur: 0.3, vol: 0.12, freq: 400, q: 4 }); break;
      case 'feathers': noise({ dur: 0.35, vol: 0.2, freq: 1200, f1: 400 }); break;
      case 'quake': case 'petals': case 'tempest': tone({ type: 'sine', f0: 80, f1: 30, dur: 0.6, vol: 0.6 }); noise({ dur: 0.5, vol: 0.4, freq: 250, type: 'lowpass' }); break;
      case 'slash': noise({ dur: 0.12, vol: 0.35, freq: 5000, f1: 1500, q: 2 }); tone({ type: 'sawtooth', f0: 2400, f1: 600, dur: 0.12, vol: 0.06 }); break;
      case 'fire': noise({ dur: 0.7, vol: 0.35, freq: 600, f1: 200, type: 'lowpass' }); tone({ type: 'sawtooth', f0: 90, f1: 60, dur: 0.5, vol: 0.1 }); break;
      case 'crows': case 'smoke': case 'reverie': for (let i = 0; i < 4; i++) noise({ dur: 0.08, vol: 0.15, freq: 1400, q: 5, at: i * 0.06 }); break;
      default: tone({ type: 'triangle', f0: 400, f1: 900, dur: 0.3, vol: 0.15 });
    }
  },
  superStart(id) {
    // per-fighter stinger: a short motif in the fighter's own timbre on top of the shared riser
    const ST = { kaito: ['square', [523, 659, 784]], sora: ['sine', [1568, 1175, 2093]], ryo: ['sawtooth', [98, 92, 82]],
      raiken: ['square', [1760, 2637, 3520]], tobari: ['triangle', [147, 175, 131]], haru: ['triangle', [659, 880, 1047]],
      shuzen: ['sawtooth', [73, 69, 55]], karasu: ['sine', [440, 415, 330]] }[id];
    if (ST) ST[1].forEach((f, i) => tone({ type: ST[0], f0: f, f1: f * 1.01, dur: 0.16, vol: ST[0] === 'sine' ? 0.16 : 0.08, at: 0.08 + i * 0.11 }));
    tone({ type: 'sawtooth', f0: 110, f1: 880, dur: 0.7, vol: 0.18 });
    tone({ type: 'square', f0: 220, f1: 1760, dur: 0.7, vol: 0.06 });
    noise({ dur: 0.8, vol: 0.25, freq: 400, f1: 5000, q: 1 });
    tone({ type: 'sine', f0: 60, f1: 30, dur: 0.9, vol: 0.6, at: 0.65 });
  },
  ko() { tone({ type: 'sine', f0: 140, f1: 25, dur: 1.2, vol: 0.8 }); noise({ dur: 1.0, vol: 0.45, freq: 600, f1: 60, type: 'lowpass' }); tone({ type: 'sawtooth', f0: 440, f1: 110, dur: 0.8, vol: 0.08 }); },
  gong() { [196, 392, 587].forEach((f, i) => tone({ type: 'sine', f0: f, f1: f * 0.98, dur: 1.4, vol: 0.18 / (i + 1), attack: 0.002 })); noise({ dur: 0.3, vol: 0.12, freq: 2500, q: 2 }); },
};

export function play(name, ...args) {
  if (!ok()) return;
  try { SFX[name](...args); } catch (e) { /* ignore */ }
}

export function announce(text) {
  play('gong');
  if (A.muted || !A.voice) return;
  try {
    if (!window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.05; u.pitch = 0.6; u.volume = 0.9;
    speechSynthesis.speak(u);
  } catch (e) { /* not available */ }
}

// Map simulation events to sounds
export function onEvent(e) {
  switch (e.type) {
    case 'hit': play('hit', e.power); break;
    case 'block': play('block'); break;
    case 'swing': play('whiff', e.power > 60 ? 2 : e.power > 35 ? 1 : 0); break;
    case 'jump': play('jump'); break;
    case 'land': if (e.heavy) play('land', true); break;
    case 'dash': play('dash'); break;
    case 'special': play('special', e.fx); break;
    case 'projectile': if (e.kind === 'dragon') play('special', 'dragon'); break;
    case 'super': play('superStart', e.id); break;
    case 'punish': play('counter'); break;
    case 'ko': play('ko'); break;
    case 'throw': play('throw'); break;
    case 'counter': play('counter'); break;
    case 'clash': play('clash'); break;
    case 'quake': play('special', 'quake'); break;
  }
}

// --- music: simple taiko + bass + pentatonic lead, scheduled ahead ---
const BPM = 132;
const BASS = [0, 0, 3, 0, 5, 0, 3, -2];
const LEAD = [12, -1, 15, 17, -1, 15, 12, 10, 12, -1, 7, -1, 10, 12, -1, -1];
export function startMusic() {
  if (!A.ctx || A.playing) return;
  A.playing = true; A.nextBeat = A.ctx.currentTime + 0.1; A.step = 0;
  tick();
}
export function stopMusic() { A.playing = false; }
function tick() {
  if (!A.playing || !A.ctx) return;
  const spb = 60 / BPM / 2; // eighth notes
  while (A.nextBeat < A.ctx.currentTime + 0.25) {
    const at = A.nextBeat - A.ctx.currentTime;
    const s = A.step % 16;
    if (A.musicOn && !A.muted && A.ctx.state === 'running') {
      if (s % 4 === 0) tone({ type: 'sine', f0: 120, f1: 40, dur: 0.25, vol: 0.55, at, dest: A.music });
      if (s % 8 === 6) tone({ type: 'sine', f0: 200, f1: 90, dur: 0.12, vol: 0.3, at, dest: A.music });
      if (s % 2 === 1) noise({ dur: 0.03, vol: 0.06, freq: 7000, q: 1, at, dest: A.music });
      if (s % 2 === 0) { const n = BASS[(s / 2 + Math.floor(A.step / 16) * 0) % 8]; tone({ type: 'triangle', f0: 55 * Math.pow(2, n / 12), dur: spb * 1.8, vol: 0.22, at, dest: A.music }); }
      const l = LEAD[s];
      if (l >= 0 && Math.floor(A.step / 16) % 4 >= 2) tone({ type: 'square', f0: 220 * Math.pow(2, l / 12), dur: spb * 0.9, vol: 0.035, at, dest: A.music });
    }
    A.nextBeat += spb; A.step++;
  }
  setTimeout(tick, 60);
}
