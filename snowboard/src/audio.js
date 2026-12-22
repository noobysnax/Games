// Procedural sound and music, no samples. Continuous layers follow the ride (wind, edge, rail, avalanche), one-shots mark
// events, and a small generative band plays along: more layers as the chain grows, drums when a slide is behind you.

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const MOODS = [
  { bpm: 94, root: 50, prog: [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 17]], arp: [0, 7, 12, 16, 19, 16, 12, 7], cut: 1500 },  // golden hour
  { bpm: 82, root: 48, prog: [[0, 4, 7, 14], [-3, 4, 7, 12], [5, 9, 12, 19], [2, 9, 12, 17]], arp: [0, 4, 12, 7, 14, 12, 7, 4], cut: 1250 },  // woods
  { bpm: 104, root: 45, prog: [[0, 3, 7, 10], [-4, 3, 8, 12], [3, 7, 10, 15], [-2, 5, 10, 14]], arp: [0, 12, 7, 15, 12, 19, 15, 7], cut: 1700 }, // night
  { bpm: 126, root: 43, prog: [[0, 3, 7, 12], [0, 3, 8, 12], [1, 5, 8, 13], [-2, 3, 7, 10]], arp: [0, 7, 12, 7, 15, 12, 7, 3], cut: 1300 },   // slide
];

export function createAudio() {
  let ctx = null, master, sfxBus, musBus, delay, wind, windF, carve, carveF, rail, railF, slide, slideF, noiseBuf, on = true, music = true, mood = MOODS[0], step = 0, nextT = 0, level = 0, danger = 0, playing = false, timer = 0;
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(ctx.destination);
      master = ctx.createGain(); master.gain.value = on ? 0.8 : 0; master.connect(comp); sfxBus = ctx.createGain(); sfxBus.connect(master); musBus = ctx.createGain(); musBus.gain.value = music ? 0.5 : 0; musBus.connect(master);
      delay = ctx.createDelay(1); delay.delayTime.value = 0.36; const fb = ctx.createGain(), dl = ctx.createBiquadFilter(); fb.gain.value = 0.38; dl.type = 'lowpass'; dl.frequency.value = 2200; delay.connect(dl).connect(fb).connect(delay); const wet = ctx.createGain(); wet.gain.value = 0.5; dl.connect(wet).connect(musBus);
      const len = ctx.sampleRate * 3, brown = ctx.createBuffer(1, len, ctx.sampleRate); noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate); const b = brown.getChannelData(0), w = noiseBuf.getChannelData(0); let last = 0;
      for (let i = 0; i < len; i++) { const x = Math.random() * 2 - 1; w[i] = x; last = (last + 0.02 * x) / 1.02; b[i] = last * 3.5; }
      const loop = (buf, type, f, q) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(sfxBus); s.start(0, Math.random() * 2); return [g, fl]; };
      [wind, windF] = loop(brown, 'lowpass', 380, 0.5); [carve, carveF] = loop(noiseBuf, 'bandpass', 2400, 0.8); [rail, railF] = loop(noiseBuf, 'bandpass', 3300, 9); [slide, slideF] = loop(brown, 'lowpass', 120, 0.7);
      timer = setInterval(schedule, 60); nextT = ctx.currentTime + 0.1;
    } catch (_) { ctx = null; }
  }
  const setOn = (v) => { on = v; if (master) master.gain.setTargetAtTime(v ? 0.8 : 0, ctx.currentTime, 0.1); };
  const setMusic = (v) => { music = v; if (musBus) musBus.gain.setTargetAtTime(v ? 0.5 : 0, ctx.currentTime, 0.2); };
  function tone(f0, f1, dur, vol, type = 'sine', dly = 0, out = sfxBus, att = 0.006, cut = 0) {
    if (!ctx) return; const t = ctx.currentTime + dly, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let n = o; if (cut) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; o.connect(f); n = f; } n.connect(g).connect(out); if (out === musBus && type === 'triangle') g.connect(delay); o.start(t); o.stop(t + dur + 0.03);
  }
  function noise(dur, vol, freq, q = 0.7, dly = 0, type = 'bandpass', out = sfxBus, sweep = 0) {
    if (!ctx) return; const t = ctx.currentTime + dly, s = ctx.createBufferSource(); s.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur); f.Q.value = q; const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 2, dur + 0.05);
  }
  const at = (t) => Math.max(0, t - ctx.currentTime);
  function schedule() {
    if (!ctx || !playing || ctx.state !== 'running') { if (ctx) nextT = ctx.currentTime + 0.1; return; }
    if (nextT < ctx.currentTime - 0.3) nextT = ctx.currentTime + 0.05;
    while (nextT < ctx.currentTime + 0.16) { note(step, nextT); nextT += 60 / mood.bpm / 4; step = (step + 1) % 128; }
  }
  function note(s, t) {
    const bar = Math.floor(s / 32) % 4, ch = mood.prog[bar], q = s % 16, beat = 60 / mood.bpm, d = at(t), hard = danger > 0.3, L = Math.max(level, danger);
    if (s % 32 === 0) for (const n of ch) { tone(mtof(mood.root + 12 + n) * 1.003, mtof(mood.root + 12 + n) * 1.003, beat * 8.4, 0.026, 'sawtooth', d, musBus, beat * 1.4, mood.cut * (0.5 + L * 0.6)); tone(mtof(mood.root + 12 + n) * 0.997, mtof(mood.root + 12 + n) * 0.997, beat * 8.4, 0.026, 'sawtooth', d, musBus, beat * 1.4, mood.cut * (0.5 + L * 0.6)); }
    if (q % 2 === 0 && (level > 0.12 || (s >> 1) % 3 !== 1)) { const n = mood.arp[(s >> 1) % 8]; tone(mtof(mood.root + 24 + ch[0] + n), mtof(mood.root + 24 + ch[0] + n), beat * 0.8, 0.035 + level * 0.025, 'triangle', d, musBus); }
    if (level > 0.3 && q % 4 === 3) tone(mtof(mood.root + 36 + ch[(s >> 2) % 4]), mtof(mood.root + 36 + ch[(s >> 2) % 4]), beat * 0.5, 0.03, 'triangle', d, musBus);
    if ([0, 6, 8, 14].includes(q) && (L > 0.05 || q === 0)) tone(mtof(mood.root - 12 + ch[0]), mtof(mood.root - 12 + ch[0]), beat * (q % 8 ? 0.45 : 0.9), 0.15, 'triangle', d, musBus, 0.01, 420);
    if (hard ? q % 4 === 0 : L > 0.08 && (q === 0 || q === 10)) tone(145, 42, 0.2, 0.34, 'sine', d, musBus);
    if (L > 0.18 && (q === 4 || q === 12)) noise(0.15, 0.13, 1900, 0.6, d, 'bandpass', musBus);
    if (L > 0.1 && q % 2 === 0 && (hard || q % 4 === 2)) noise(0.045, 0.05 + 0.03 * L, 8200, 0.8, d, 'highpass', musBus);
    if (hard && q % 4 === 2) tone(mtof(mood.root + (q === 14 ? 1 : 0)), mtof(mood.root), beat * 0.3, 0.08, 'sawtooth', d, musBus, 0.005, 700);
  }
  const sfx = {
    jump: (p) => { noise(0.14, 0.2, 1800); tone(180, 320 + p * 140, 0.12, 0.08, 'triangle'); },
    land: (i) => { const k = Math.min(1, i / 14); tone(115, 40, 0.24, 0.2 + k * 0.4); noise(0.28, 0.14 + k * 0.32, 800, 0.5); },
    crash: () => { tone(160, 36, 0.45, 0.6); noise(0.6, 0.55, 500, 0.4); noise(0.12, 0.3, 2400, 1, 0.05); },
    tree: () => { tone(220, 90, 0.12, 0.45, 'square', 0, sfxBus, 0.002, 500); noise(0.35, 0.3, 3200, 0.5); },
    near: (row) => { if (!ctx) return; noise(0.2, 0.26, 900 + row * 60, 1.4, 0, 'bandpass', sfxBus, 2600 + row * 120); const f = 520 * Math.pow(2, Math.min(row, 12) / 12); tone(f, f, 0.16, 0.07, 'triangle', 0.02); },
    railOn: (k) => { if (k === 'log') { tone(240, 180, 0.12, 0.25, 'triangle'); noise(0.1, 0.2, 900, 1); } else { tone(1900, 1500, 0.25, 0.08, 'square'); tone(2830, 2400, 0.3, 0.05); noise(0.08, 0.25, 4000, 2); } },
    swap: () => { noise(0.06, 0.18, 3600, 2); }, press: () => noise(0.12, 0.12, 1300, 0.8),
    boost: () => { noise(0.6, 0.26, 500, 0.6, 0, 'bandpass', sfxBus, 2400); tone(180, 560, 0.45, 0.07, 'sawtooth', 0, sfxBus, 0.02, 1400); }, bump: () => tone(140, 60, 0.12, 0.28),
    trick: (q) => { const b = q === 'perfect' ? 784 : 587; tone(b, b, 0.12, 0.07, 'triangle'); if (q === 'perfect') tone(b * 1.5, b * 1.5, 0.2, 0.07, 'triangle', 0.07); },
    bank: (p) => { const n = p > 8000 ? 5 : p > 2500 ? 4 : 3; [523, 659, 784, 1047, 1319].slice(0, n).forEach((f, i) => tone(f, f, 0.28, 0.09, 'triangle', i * 0.07)); }, lost: () => tone(330, 140, 0.4, 0.12, 'triangle'),
    badge: () => { [659, 880, 1109, 1319, 1760].forEach((f, i) => tone(f, f, 0.55, 0.1, 'triangle', i * 0.09)); noise(0.9, 0.05, 7000, 0.8, 0.1, 'highpass'); },
    whumpf: () => { tone(62, 24, 1.3, 0.95); tone(95, 30, 0.6, 0.5); noise(0.18, 0.5, 260, 0.5); noise(1.6, 0.22, 2600, 0.7, 0.12, 'bandpass', sfxBus, 300); }, finish: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.4, 0.12, 'triangle', i * 0.12)),
    ui: () => tone(660, 720, 0.06, 0.05, 'triangle'),
  };
  /** Continuous layers, called about ten times a second. */
  function update(r, active, av, chain) {
    if (!ctx || !wind) return; const t = ctx.currentTime, s = active ? r.speed : 0, ground = r.mode === 'ground';
    wind.gain.setTargetAtTime(0.02 + s * 0.0055 + (active && r.mode === 'air' ? 0.03 : 0), t, 0.2); windF.frequency.setTargetAtTime(230 + s * 26, t, 0.2);
    const edge = active && ground ? Math.min(1, 0.12 * Math.min(1, s / 8) + r.carve * 0.55 + r.skid * 0.9) : 0; carve.gain.setTargetAtTime(edge * 0.1, t, 0.05); carveF.frequency.setTargetAtTime((r.surf === 1 ? 900 : 1600) + r.skid * 1200 + s * 38, t, 0.1);
    rail.gain.setTargetAtTime(active && r.mode === 'rail' && r.rail && r.rail.kind !== 'log' ? 0.14 : 0, t, 0.03); railF.frequency.setTargetAtTime(2600 + s * 60, t, 0.1);
    const run = av && av.state === 'run', near = run ? Math.max(0.15, 1 - Math.max(0, av.gap) / 70) : 0; slide.gain.setTargetAtTime(active ? near * near * 1.5 : 0, t, 0.25); slideF.frequency.setTargetAtTime(90 + near * 260, t, 0.3);
    level = active ? Math.min(1, 0.08 + chain * 0.9 + s / 90) : 0; danger = active ? (av && av.active ? 0.5 + near * 0.5 : 0) : 0;
  }
  return { init, setOn, setMusic, sfx, update, setMood: (i) => { mood = MOODS[i] || MOODS[0]; step = 0; if (delay) delay.delayTime.value = Math.min(0.95, 45 / mood.bpm); }, play: (v) => { playing = v; }, get on() { return on; }, get music() { return music; }, stop: () => clearInterval(timer) };
}
