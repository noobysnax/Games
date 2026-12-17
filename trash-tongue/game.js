/* TRASH TONGUE: engine. Plain script, no build step. */
{
const { LANGS, LEX, LINES, TOPICS, STOP, OPP, RANKS, ITEMS, TAPES, TITLES, ACH } = window.TT;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[’`´]/g, "'").replace(/[^\p{L}\p{N}'\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const seeded = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash = s => [...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);
const ICON_SPK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const REG_LABEL = ['', 'rude', 'vulgar'];
const CROWD = { es: ['¡Uuuuy!', '¡No manches!', '¡Lo mató!'], fr: ['Ohhh la vache !', 'Il l\'a tué !', 'Oh làààà !'], de: ['Uff, Alter!', 'Krass!', 'Autsch!'], it: ['Ma dai!', 'Uhhh!', 'L\'ha distrutto!'], pt: ['Eitaaa!', 'Caraca!', 'Morreu!'], ja: ['うわー！', 'えぐい！', 'やばっ！'] };
const BOO = { es: '¡Buuu!', fr: 'Bouuuh !', de: 'Buuuh!', it: 'Buuu!', pt: 'Uuuuh, fraco!', ja: 'ブーーー！' };

/* ================= save ================= */
const KEY = 'trash-tongue-save-v1';
const fresh = () => ({ v: 1, ts: 0, name: '', lang: null, clout: 120, items: { hype: 1, decoder: 2, ghost: 1, thick: 1, wind: 0 },
  tapes: ['yellow'], tape: 'yellow', titles: ['none'], title: 'none', sound: true, judge: 'quick', autoread: false,
  prog: {}, book: {}, ach: {}, winsLang: {},
  stats: { battles: 0, wins: 0, roasts: 0, crits: 0, parries: 0, parryRun: 0, spots: 0, bestHit: 0, damage: 0, drills: 0 } });
let S = fresh();
function mergeSave(d) {
  const f = fresh(); if (!d || typeof d !== 'object') return f;
  return { ...f, ...d, items: { ...f.items, ...d.items }, stats: { ...f.stats, ...d.stats }, prog: d.prog || {}, book: d.book || {}, ach: d.ach || {}, winsLang: d.winsLang || {} };
}
function loadLocal() { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d) S = mergeSave(d); } catch (e) { /* storage blocked: play without it */ } }
let saveT;
function save() {
  S.ts = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { }
  clearTimeout(saveT); saveT = setTimeout(cloudSave, 1500);
}

/* ================= Claude capabilities (all optional) ================= */
let AI = null, TTS = null, DB = null, UID = null, cloudReady = false;
function caps() {
  const c = window.claude; if (!c || typeof c.use !== 'function') return;
  c.use('sample').then(s => { AI = s || null; paintAiNote(); }).catch(() => { });
  c.use('tts').then(t => { TTS = t || null; }).catch(() => { });
  Promise.all([c.use('db'), c.use('user')]).then(async ([d, u]) => {
    if (!d || !u) return; DB = d; UID = await u.id();
    const snap = await DB.doc('data/users/' + UID + '/save').get();
    if (snap.exists) {
      const row = snap.data();
      if (row && row.ts > (S.ts || 0)) { S = mergeSave(JSON.parse(row.save)); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } refresh(); }
    }
    cloudReady = true; if (S.ts) cloudSave();
  }).catch(() => { });
}
function cloudSave() { if (!DB || !UID || !cloudReady) return; DB.doc('data/users/' + UID + '/save').set({ save: JSON.stringify(S), ts: S.ts }).catch(() => { }); }
function paintAiNote() {
  const el = $('#aiNote'); if (!el) return;
  el.innerHTML = AI ? '<b>Live AI judge</b> Claude grades your grammar, slang and burn, corrects you in red pen, then fires back.'
    : '<b>Street judge</b> Offline: scores slang and sore-spot hits from the lexicon. Open this inside Claude for the live AI judge with real corrections.';
}

/* ================= sound (synthesized, no files) ================= */
let AC;
const ac = () => { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } } if (AC && AC.state === 'suspended') AC.resume(); return AC; };
function noise(dur) { const a = ac(); const b = a.createBuffer(1, a.sampleRate * dur, a.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = a.createBufferSource(); s.buffer = b; return s; }
function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
const SFX = {
  thump() { const a = ac(), t = a.currentTime, o = a.createOscillator(), g = a.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + .25); env(g, t, .005, .9, .3); o.connect(g).connect(a.destination); o.start(t); o.stop(t + .4);
    const n = noise(.15), f = a.createBiquadFilter(), g2 = a.createGain(); f.type = 'lowpass'; f.frequency.value = 1800; env(g2, t, .002, .5, .12); n.connect(f).connect(g2).connect(a.destination); n.start(t); },
  ooh(big) { const a = ac(), t = a.currentTime, out = a.createGain(); out.gain.value = big ? .5 : .32; out.connect(a.destination);
    for (let i = 0; i < 7; i++) { const o = a.createOscillator(), g = a.createGain(), f = a.createBiquadFilter(); o.type = 'sawtooth'; const base = 150 + Math.random() * 140;
      o.frequency.setValueAtTime(base, t); o.frequency.linearRampToValueAtTime(base * (big ? 1.5 : 1.25), t + .5); o.frequency.linearRampToValueAtTime(base * .9, t + 1.3);
      f.type = 'bandpass'; f.frequency.value = 620; f.Q.value = 2.5; env(g, t + Math.random() * .08, .18, .2, 1.1); o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + 1.5); } },
  horn() { const a = ac(), t = a.currentTime; [0, .22, .44].forEach((d, k) => { [466, 471, 233].forEach(fq => { const o = a.createOscillator(), g = a.createGain(); o.type = 'sawtooth'; o.frequency.value = fq; env(g, t + d, .01, .12, k === 2 ? .55 : .17); o.connect(g).connect(a.destination); o.start(t + d); o.stop(t + d + .8); }); }); },
  boo() { const a = ac(), t = a.currentTime; for (let i = 0; i < 6; i++) { const o = a.createOscillator(), g = a.createGain(), f = a.createBiquadFilter(); o.type = 'sawtooth'; const b = 110 + Math.random() * 60; o.frequency.setValueAtTime(b, t); o.frequency.linearRampToValueAtTime(b * .7, t + 1.2); f.type = 'lowpass'; f.frequency.value = 500; env(g, t, .2, .14, 1); o.connect(f).connect(g).connect(a.destination); o.start(t); o.stop(t + 1.4); } },
  ding() { const a = ac(), t = a.currentTime; [880, 1320, 1760].forEach((fq, i) => { const o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.value = fq; env(g, t, .005, .25 / (i + 1), 1.2); o.connect(g).connect(a.destination); o.start(t); o.stop(t + 1.3); }); },
  parry() { const a = ac(), t = a.currentTime; const o = a.createOscillator(), g = a.createGain(); o.type = 'square'; o.frequency.setValueAtTime(1200, t); o.frequency.exponentialRampToValueAtTime(2400, t + .08); env(g, t, .002, .15, .18); o.connect(g).connect(a.destination); o.start(t); o.stop(t + .25);
    const n = noise(.2), f = a.createBiquadFilter(), g2 = a.createGain(); f.type = 'highpass'; f.frequency.value = 4000; env(g2, t, .002, .25, .18); n.connect(f).connect(g2).connect(a.destination); n.start(t); },
  tick() { const a = ac(), t = a.currentTime, o = a.createOscillator(), g = a.createGain(); o.type = 'triangle'; o.frequency.value = 900; env(g, t, .002, .08, .05); o.connect(g).connect(a.destination); o.start(t); o.stop(t + .08); },
  cash() { const a = ac(), t = a.currentTime; [1568, 2093].forEach((fq, i) => { const o = a.createOscillator(), g = a.createGain(); o.type = 'square'; o.frequency.value = fq; env(g, t + i * .09, .003, .09, .25); o.connect(g).connect(a.destination); o.start(t + i * .09); o.stop(t + i * .09 + .3); }); }
};
const sfx = (n, ...a) => { if (!S.sound) return; try { SFX[n](...a); } catch (e) { } };

/* ================= speech ================= */
let speakingBtn = null;
function speak(text, lang, btn) {
  if (!text) return;
  if (speakingBtn) speakingBtn.classList.remove('on');
  speakingBtn = btn || null; if (btn) btn.classList.add('on');
  const done = () => { if (btn) btn.classList.remove('on'); };
  if (TTS) { TTS.speak(String(text).slice(0, 1900), { language: LANGS[lang].tts }).then(done, () => { done(); browserSpeak(text, lang, btn); }); return; }
  browserSpeak(text, lang, btn);
}
function browserSpeak(text, lang, btn) {
  try {
    const u = new SpeechSynthesisUtterance(text); u.lang = LANGS[lang].tts; u.rate = .92;
    const v = speechSynthesis.getVoices().find(v => v.lang && v.lang.toLowerCase().startsWith(LANGS[lang].tts.slice(0, 2)));
    if (v) u.voice = v; u.onend = u.onerror = () => btn && btn.classList.remove('on');
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch (e) { if (btn) btn.classList.remove('on'); toast('No voice available here.'); }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-say]'); if (!b) return;
  speak(b.dataset.say, b.dataset.lang || S.lang, b);
});

/* ================= art: hand-inked portraits ================= */
const INK = '#141110';
function face(f, mood = 'smug') {
  const sk = f.skin, hc = f.hc, k = `stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"`;
  let back = '', front = '', acc = '', eyes = '', brows = '', mouth = '';
  // hair behind the head
  if (f.hair === 'afro') back = `<circle cx="100" cy="72" r="74" fill="${hc}" ${k}/>`;
  if (f.hair === 'bun') back = `<circle cx="100" cy="22" r="24" fill="${hc}" ${k}/>`;
  if (f.hair === 'long') back = `<path d="M44 70 Q40 20 100 22 Q160 20 156 70 L166 178 Q100 196 34 178 Z" fill="${hc}" ${k}/>`;
  if (f.hair === 'perm') back = [30, 54, 78, 100, 122, 146, 170].map((x, i) => `<circle cx="${x}" cy="${58 - Math.sin(i / 6 * Math.PI) * 30}" r="22" fill="${hc}" ${k}/>`).join('');
  const shirt = `<path d="M14 212 Q22 156 100 150 Q178 156 186 212 Z" fill="${f.shirt}" ${k}/><path d="M84 150 L100 172 L116 150" fill="none" ${k}/>`;
  const neck = `<path d="M82 128 L82 156 Q100 166 118 156 L118 128" fill="${sk}" ${k}/>`;
  const head = `<ellipse cx="48" cy="96" rx="11" ry="15" fill="${sk}" ${k}/><ellipse cx="152" cy="96" rx="11" ry="15" fill="${sk}" ${k}/>
    <path d="M48 84 Q46 30 100 30 Q154 30 152 84 Q152 140 100 150 Q48 140 48 84 Z" fill="${sk}" ${k}/>
    <path d="M118 36 Q152 44 152 84 Q152 136 106 149 Q140 120 118 36 Z" fill="url(#dots)"/>`;
  // eyes by mood
  const ex = [78, 122], ey = 90;
  if (mood === 'hurt') eyes = ex.map(x => `<path d="M${x - 8} ${ey - 8} L${x + 8} ${ey + 8} M${x + 8} ${ey - 8} L${x - 8} ${ey + 8}" ${k}/>`).join('');
  else if (mood === 'laugh') eyes = ex.map(x => `<path d="M${x - 10} ${ey + 4} Q${x} ${ey - 10} ${x + 10} ${ey + 4}" fill="none" ${k}/>`).join('');
  else eyes = ex.map(x => `<ellipse cx="${x}" cy="${ey}" rx="10" ry="${mood === 'smug' ? 6 : 9}" fill="#fff" ${k} stroke-width="4"/><circle cx="${x + (mood === 'smug' ? 3 : 0)}" cy="${ey + 1}" r="4.5" fill="${INK}"/>`
    + (mood === 'smug' ? `<path d="M${x - 12} ${ey - 4} L${x + 12} ${ey - 5}" ${k}/>` : '')).join('');
  const bA = [[0, 0], [-6, -6], [8, -8], [-8, 6]][f.brow || 0];
  brows = `<path d="M64 ${72 + bA[1] * .4} L90 ${72 + bA[0] * .6}" ${k} stroke-width="7"/><path d="M110 ${72 + bA[0] * .6} L136 ${72 + (mood === 'hurt' ? -6 : bA[1]) * .4 + (f.brow === 3 ? -8 : 0)}" ${k} stroke-width="7"/>`;
  const nose = `<path d="M100 92 Q94 110 100 114 Q106 116 108 112" fill="none" ${k} stroke-width="4"/>`;
  if (mood === 'hurt') mouth = `<path d="M80 130 Q86 122 92 130 Q98 138 104 130 Q110 122 120 130" fill="none" ${k}/>`;
  else if (mood === 'laugh') mouth = `<path d="M74 122 Q100 156 126 122 Z" fill="#5a1414" ${k}/><path d="M80 124 L120 124 L118 130 L82 130 Z" fill="#fff"/>`;
  else if (mood === 'talk') mouth = `<ellipse cx="100" cy="128" rx="14" ry="10" fill="#5a1414" ${k}/>`;
  else mouth = `<path d="M80 128 Q104 136 124 120" fill="none" ${k}/>`;
  // hair in front / hats
  const H = {
    mohawk: `<path d="M84 36 L78 4 L94 24 L100 -6 L108 24 L122 4 L116 38 Q100 30 84 36Z" fill="${hc}" ${k}/>`,
    bun: `<path d="M50 74 Q52 30 100 30 Q148 30 150 74 Q132 46 100 48 Q66 48 50 74Z" fill="${hc}" ${k}/>`,
    cap: `<path d="M48 70 Q48 22 100 22 Q152 22 152 70 Z" fill="${hc}" ${k}/><path d="M48 66 Q20 70 14 82 Q60 80 100 68" fill="${hc}" ${k}/><circle cx="100" cy="24" r="5" fill="${INK}"/>`,
    chef: `<path d="M56 62 L58 34 Q30 30 40 6 Q56 -10 74 2 Q88 -16 106 -4 Q126 -16 142 4 Q168 10 150 34 L144 62 Z" fill="#fff" ${k}/><path d="M56 62 L144 62" ${k}/>`,
    flattop: `<path d="M50 70 L50 18 L150 18 L150 70 Q140 44 100 44 Q60 44 50 70 Z" fill="${hc}" ${k}/><path d="M52 58 L64 60 M148 58 L136 60" ${k} stroke-width="3"/>`,
    afro: `<path d="M50 70 Q56 40 76 46 Q86 34 100 42 Q116 32 126 46 Q146 40 150 70 Q130 56 100 58 Q70 56 50 70Z" fill="${hc}" ${k}/>`,
    slick: `<path d="M48 78 Q40 26 98 24 Q150 22 156 60 Q140 40 112 44 Q120 52 108 58 Q80 40 48 78 Z" fill="${hc}" ${k}/><path d="M70 40 Q100 30 130 40" fill="none" stroke="#fff" stroke-width="3" opacity=".6"/>`,
    perm: `<path d="M50 72 Q60 40 100 42 Q140 40 150 72 Q130 54 100 56 Q70 54 50 72Z" fill="${hc}" ${k}/>`,
    long: `<path d="M48 84 Q46 26 100 26 Q154 26 152 84 Q140 46 108 44 Q76 50 48 84 Z" fill="${hc}" ${k}/>`,
    crown: `<path d="M52 70 Q54 36 100 36 Q146 36 148 70 Q130 50 100 52 Q70 50 52 70Z" fill="${hc}" ${k}/><path d="M62 40 L60 4 L80 24 L100 -2 L120 24 L140 4 L138 40 Z" fill="#f2b632" ${k}/><circle cx="100" cy="24" r="6" fill="#d8322a" ${k} stroke-width="3"/>`
  };
  front = H[f.hair] || '';
  const A = {
    hoops: `<circle cx="46" cy="118" r="9" fill="none" stroke="#f2b632" stroke-width="5"/><circle cx="154" cy="118" r="9" fill="none" stroke="#f2b632" stroke-width="5"/>`,
    glasses: `<circle cx="78" cy="90" r="17" fill="rgba(255,255,255,.25)" ${k}/><circle cx="122" cy="90" r="17" fill="rgba(255,255,255,.25)" ${k}/><path d="M95 88 L105 88" ${k}/>`,
    shades: `<path d="M58 80 L96 80 L94 100 Q76 108 62 98 Z M104 80 L142 80 L138 98 Q124 108 106 100 Z" fill="${INK}" ${k}/><path d="M66 84 L78 84" stroke="#fff" stroke-width="3"/><path d="M96 84 L104 84" ${k}/>`,
    mustache: `<path d="M76 118 Q88 106 100 116 Q112 106 124 118 Q130 128 120 122 Q110 116 100 122 Q90 116 80 122 Q70 128 76 118Z" fill="${INK}"/>`,
    chain: `<path d="M68 160 Q100 196 132 160" fill="none" stroke="#f2b632" stroke-width="7" stroke-dasharray="7 4"/><circle cx="100" cy="184" r="9" fill="#f2b632" ${k} stroke-width="3"/>`,
    headphones: `<path d="M40 100 Q36 16 100 16 Q164 16 160 100" fill="none" ${k} stroke-width="9"/><rect x="30" y="84" width="22" height="36" rx="8" fill="#d8322a" ${k}/><rect x="148" y="84" width="22" height="36" rx="8" fill="#d8322a" ${k}/>`,
    airpods: `<path d="M44 98 L44 116" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M156 98 L156 116" stroke="#fff" stroke-width="7" stroke-linecap="round"/>`,
    pearls: [70, 80, 90, 100, 110, 120, 130].map((x, i) => `<circle cx="${x}" cy="${160 + Math.sin(i / 6 * Math.PI) * 10}" r="6" fill="#fff" stroke="${INK}" stroke-width="2.5"/>`).join(''),
    star: `<path d="M136 112 l4 9 10 1 -8 6 3 10 -9 -6 -9 6 3 -10 -8 -6 10 -1z" fill="#ffe14d" stroke="${INK}" stroke-width="2.5"/>`,
    monocle: `<circle cx="122" cy="90" r="16" fill="rgba(255,255,255,.3)" stroke="#f2b632" stroke-width="5"/><path d="M136 98 Q150 130 140 160" fill="none" stroke="#f2b632" stroke-width="2.5"/>`
  };
  acc = A[f.acc] || '';
  return `<svg viewBox="0 -10 200 222" role="img" aria-label="portrait"><rect x="-10" y="-20" width="220" height="250" fill="url(#dotsL)"/>
    <g filter="url(#wobble)">${back}${shirt}${neck}${head}${f.acc === 'mustache' ? '' : ''}${eyes}${brows}${nose}${mouth}${front}${acc}</g></svg>`;
}
const BGC = ['#5fe0ff', '#ffe14d', '#b6ff3b', '#ff9a3d', '#ff7ac6', '#8fb4ff', '#c9a7ff', '#7ee0b0', '#ffd0a6', '#f2b632'];
function ransom(name) {
  const r = seeded(hash(name)), fonts = ['var(--poster)', '"Abril Fatface",serif', 'var(--marker)', '"Archivo",sans-serif'];
  const pal = [['#141110', '#f3eee5'], ['#f3eee5', '#141110'], ['#ffe14d', '#141110'], ['#d8322a', '#f3eee5'], ['#ffffff', '#141110'], ['#5fe0ff', '#141110']];
  return `<span class="ransom" aria-label="${esc(name)}">` + [...name].map(ch => {
    if (ch === ' ') return '<span class="sp"></span>';
    const [bg, fg] = pal[Math.floor(r() * pal.length)];
    return `<span aria-hidden="true" style="background:${bg};color:${fg};font-family:${fonts[Math.floor(r() * fonts.length)]};transform:rotate(${(r() * 12 - 6).toFixed(1)}deg) translateY(${(r() * 4 - 2).toFixed(1)}px);font-weight:800">${esc(ch)}</span>`;
  }).join('') + '</span>';
}

/* ================= progression helpers ================= */
const prog = (l = S.lang) => (S.prog[l] ||= { xp: 0, beat: {} });
const level = xp => Math.floor(Math.sqrt(xp / 60)) + 1;
const xpFor = lv => 60 * (lv - 1) ** 2;
const rankOf = lv => RANKS[Math.min(lv - 1, RANKS.length - 1)];
function unlocked(i, l = S.lang) {
  if (i === 0) return true;
  const p = prog(l); return !!p.beat[OPP[i - 1].id] && level(p.xp) >= OPP[i].req;
}
function lockReason(i, l = S.lang) {
  const p = prog(l);
  if (!p.beat[OPP[i - 1].id]) return 'Beat ' + OPP[i - 1].name + ' first';
  return 'Reach level ' + OPP[i].req + ' in ' + LANGS[l].name;
}
const topTier = (l = S.lang) => { let t = 0; OPP.forEach((o, i) => { if (unlocked(i, l)) t = i + 1; }); return t; };
const book = (l = S.lang) => (S.book[l] ||= {});
function addTerm(l, t, data, why) {
  const b = book(l), key = String(t).trim(); if (!key || key.length > 60) return false;
  if (b[key]) return false;
  b[key] = { m: String(data.m || '').slice(0, 160), n: String(data.n || '').slice(0, 200), ex: String(data.ex || '').slice(0, 220), exT: String(data.exT || '').slice(0, 220), reg: data.reg | 0, src: why || 'lex', mas: 0, used: 0, at: Date.now() };
  return true;
}
function syncBook(l = S.lang) {
  const tt = topTier(l); let n = 0;
  LEX[l].forEach(e => { if (e[6] <= tt && addTerm(l, e[0], { m: e[1], reg: e[2], n: e[3], ex: e[4], exT: e[5] }, 'lex')) n++; });
  return n;
}
const lexEntry = (l, term) => LEX[l].find(e => e[0] === term);
function arsenal(l = S.lang) {
  const b = book(l); return Object.keys(b).sort((a, c) => (b[a].mas - b[c].mas) || (b[c].at - b[a].at)).slice(0, 40);
}

/* ================= toast & fx ================= */
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }
function boom(text, x = 50, y = 38) {
  const fx = $('#fx');
  const burst = document.createElement('div'); burst.className = 'burst'; burst.style.left = x + 'vw'; burst.style.top = y + 'vh';
  burst.innerHTML = `<svg viewBox="-100 -100 200 200"><path d="${Array.from({ length: 28 }, (_, i) => { const a = i / 28 * Math.PI * 2, r = i % 2 ? 46 : 98; return (i ? 'L' : 'M') + (Math.cos(a) * r).toFixed(1) + ' ' + (Math.sin(a) * r).toFixed(1); }).join(' ')}Z" fill="#ffe14d" stroke="#141110" stroke-width="5"/></svg>`;
  const b = document.createElement('div'); b.className = 'boom'; b.textContent = text; b.style.left = `calc(${x}vw - 2.6em)`; b.style.top = `calc(${y}vh - .6em)`;
  fx.append(burst, b); setTimeout(() => { burst.remove(); b.remove(); }, 1400);
}
function confetti(n = 60) {
  const fx = $('#fx'), cols = ['#ffe14d', '#d8322a', '#141110', '#f3eee5', '#5fe0ff', '#ff7ac6'];
  for (let i = 0; i < n; i++) { const c = document.createElement('i'); c.className = 'confetti'; c.style.left = Math.random() * 100 + 'vw'; c.style.top = '-30px';
    c.style.background = pick(cols); c.style.animationDelay = Math.random() * .6 + 's'; c.style.animationDuration = 1.4 + Math.random() * 1.2 + 's'; fx.append(c); setTimeout(() => c.remove(), 3400); }
}

/* ================= navigation ================= */
let screen = 'title';
function go(name) {
  if (B && B.phase !== 'over' && name !== 'battle') { stopClock(); B = null; }
  $$('.over').forEach(o => o.remove());
  screen = name;
  $$('.screen').forEach(s => s.hidden = s.id !== name);
  $('#bar').hidden = name === 'title';
  $$('#bar nav [data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === name));
  ({ title: renderTitle, ladder: renderLadder, book: renderBook, shop: renderShop, sheet: renderSheet }[name] || (() => { }))();
  paintBar(); window.scrollTo(0, 0);
}
function refresh() { applyTape(); go(S.lang && S.name ? (screen === 'title' ? 'ladder' : screen) : 'title'); }
function paintBar() {
  if (!S.lang) return;
  const p = prog(), lv = level(p.xp), lo = xpFor(lv), hi = xpFor(lv + 1);
  $('#barLang').textContent = LANGS[S.lang].native;
  $('#barRank').textContent = rankOf(lv);
  $('#barLvl').textContent = ' level ' + lv + ' · ' + LANGS[S.lang].name;
  $('#barXp').style.width = clamp((p.xp - lo) / (hi - lo) * 100, 0, 100) + '%';
  $('#barClout').textContent = S.clout.toLocaleString();
  $('#muteBtn').textContent = S.sound ? 'Sound on' : 'Sound off';
}
function applyTape() { const t = TAPES.find(t => t.id === S.tape) || TAPES[0]; document.documentElement.style.setProperty('--tape', t.c); }

/* ================= title ================= */
function renderTitle() {
  const lineup = [OPP[0], OPP[3], OPP[7], OPP[9]];
  const langBtns = Object.entries(LANGS).map(([id, L], i) =>
    `<button type="button" class="lang${id === 'ja' ? ' jp' : ''}" data-lang="${id}" aria-pressed="${S.lang === id}" style="--lc:${L.ink};--rot:${[-3, 2, -1, 3, -2, 1][i]}deg">${esc(L.native)}<small>${esc(L.name)}${S.prog[id] ? ' · lvl ' + level(S.prog[id].xp) : ''}</small></button>`).join('');
  $('#title').innerHTML = `
  <div class="hero">
    <div class="mast">
      <h1><span>Trash</span><span>Tongue</span></h1>
      <div class="sticker">Learn a language by talking trash to people who deserve it.</div>
      <div class="lineup">${lineup.map((o, i) => `<figure style="--bgc:${BGC[OPP.indexOf(o)]};background:${BGC[OPP.indexOf(o)]}" class="${i % 2 ? 'tape' : ''}">${face(o.face, i === 3 ? 'smug' : pick(['smug', 'laugh', 'talk']))}<figcaption>${esc(o.name)}</figcaption></figure>`).join('')}</div>
    </div>
    <form class="paper signup tape" id="signup" autocomplete="off">
      <h2>Sign the waiver</h2>
      <p class="muted" style="margin:0">Ten opponents. One ladder. You only get louder in a language you are learning.</p>
      <label for="handle">Your ring name</label>
      <input id="handle" maxlength="22" placeholder="Big Vocab Energy" value="${esc(S.name)}" required>
      <label id="pickLab">Pick your weapon</label>
      <div class="langs" role="group" aria-labelledby="pickLab">${langBtns}</div>
      <button class="btn go" type="submit">${S.name ? 'Back in the ring' : 'Step into the ring'}</button>
      <p class="ai-note" id="aiNote"></p>
    </form>
  </div>
  <div class="how">
    <div class="ticket"><b>1</b><h3>Spit it in their language</h3><p>Type a roast. Use the slang in your arsenal, aim at their sore spot, keep it about the roast, not about who they are.</p></div>
    <div class="ticket"><b>2</b><h3>Get marked in red pen</h3><p>The judge scores grammar, slang and burn, fixes your mistakes and shows how a local would have said it.</p></div>
    <div class="ticket"><b>3</b><h3>Parry, then cash out</h3><p>They fire back in the language. Understand it to parry. Bigger names pay more clout and unlock dirtier slang.</p></div>
  </div>`;
  paintAiNote();
  let chosen = S.lang;
  $$('.lang', $('#title')).forEach(b => b.onclick = () => { chosen = b.dataset.lang; $$('.lang').forEach(x => x.setAttribute('aria-pressed', x === b)); sfx('tick'); });
  $('#signup').onsubmit = e => {
    e.preventDefault(); ac();
    const name = $('#handle').value.trim();
    if (!name) { toast('The ring needs a name.'); $('#handle').focus(); return; }
    if (!chosen) { toast('Pick a language first.'); return; }
    S.name = name.slice(0, 22); S.lang = chosen; prog(); syncBook(); save(); sfx('horn'); go('ladder');
  };
}

/* ================= ladder ================= */
function renderLadder() {
  syncBook();
  const p = prog(); let next = -1;
  OPP.forEach((o, i) => { if (next < 0 && unlocked(i) && !p.beat[o.id]) next = i; });
  $('#ladder').innerHTML = `
  <div class="screen-head"><h2>Tonight's card</h2><p>${esc(LANGS[S.lang].flavor)}. Climb from the laundromat to the penthouse. Every win pays clout and unlocks new slang.</p></div>
  <div class="card">${OPP.map((o, i) => {
    const open = unlocked(i), st = p.beat[o.id] || 0;
    return `<button class="fight${open ? '' : ' locked'}${i === next ? ' next' : ''}" data-fight="${i}" style="--rot:${(i % 2 ? .5 : -.6)}deg;--bgc:${BGC[i]}" ${open ? '' : 'aria-disabled="true"'}>
      <span class="n">${i + 1}</span>
      <span class="pic" style="background:${BGC[i]}">${face(o.face, st ? 'hurt' : 'smug')}</span>
      <span><span>${ransom(o.name)}</span>
        <span class="meta"><span><i>${esc(o.title)}</i></span><span>${esc(o.venue)}</span><span>Sore spot: <i>${esc(o.topic === 'all' ? 'everything' : TOPICS[o.topic].en)}</i></span><span>Ego ${o.ego}</span></span></span>
      <span class="purse"><b>${o.purse}</b> clout${st ? `<span class="stars" aria-label="${st} stars">${'★'.repeat(st)}${'☆'.repeat(3 - st)}</span>` : ''}</span>
      ${open ? '' : `<span class="lockmsg">${esc(lockReason(i))}</span>`}
    </button>`; }).join('')}</div>`;
  $$('.fight').forEach(b => b.onclick = () => { const i = +b.dataset.fight; if (!unlocked(i)) { toast(lockReason(i)); return; } startBattle(i); });
}

/* ================= battle ================= */
let B = null, clockT = null;
function startBattle(i) {
  ac();
  const o = OPP[i], p = prog(), lv = level(p.xp);
  B = { i, o, tier: i + 1, oMax: o.ego, oEgo: o.ego, pMax: 100 + 5 * (lv - 1), round: 1, maxRounds: i >= 5 ? 7 : 6, crowd: 10, streak: 0, crits: 0, parried: 0, parryRun: 0,
    hype: false, thick: false, wind: false, used: new Set(), log: [], phase: 'attack', clock: 45, t0: 0, reply: null, dealt: 0, spotHits: 0, mood: 'smug' };
  B.pEgo = B.pMax;
  sfx('horn');
  renderBattle();
  const open = takeLine();
  addOpp(open[0], open[1], open[2] || '', true);
  B.log.push({ who: o.name, text: open[0] });
  sysLine(`${o.name} steps up at ${o.venue}. Sore spot: ${o.topic === 'all' ? 'everything' : TOPICS[o.topic].en}. Your move.`);
  startClock();
}
function takeLine() {
  const pool = LINES[S.lang].filter(l => !B.used.has(l[0]));
  const l = pick(pool.length ? pool : LINES[S.lang]); B.used.add(l[0]); return l;
}
function renderBattle() {
  const o = B.o;
  $$('.screen').forEach(s => s.hidden = s.id !== 'battle'); screen = 'battle'; $('#bar').hidden = false;
  $$('#bar nav [data-go]').forEach(b => b.classList.remove('on'));
  $('#battle').innerHTML = `
  <div class="arena">
    <aside class="corner">
      <div class="round"><span id="rnd">Round 1 <small>of ${B.maxRounds}</small></span><button class="quit" id="quit">Walk out</button></div>
      <div class="paper foe tape" id="foe">
        <div class="portrait" id="portrait" style="--bgc:${BGC[B.i]};background:${BGC[B.i]}">${face(o.face, 'smug')}<span class="venue">${esc(o.venue)}</span></div>
        <div>${ransom(o.name)}</div>
        <div class="tit">${esc(o.title)}</div>
        <div class="ego"><div class="top"><span>Their ego</span><b id="oEgoN">${B.oEgo}</b></div><div class="bar"><u id="oEgoGhost" style="width:100%"></u><i id="oEgoBar" style="width:100%"></i></div></div>
        <div class="sore">Sore spot <b>${esc(o.topic === 'all' ? 'everything' : TOPICS[o.topic].en)}</b></div>
      </div>
      <div class="paper me">
        <div class="name">${esc(S.name)}</div>
        <div class="muted" style="font-size:13px">${esc(rankOf(level(prog().xp)))}${S.title !== 'none' ? ' · ' + esc((TITLES.find(t => t.id === S.title) || {}).name || '') : ''}</div>
        <div class="ego"><div class="top"><span>Your ego</span><b id="pEgoN">${B.pEgo}</b></div><div class="bar"><i id="pEgoBar" style="width:100%"></i></div></div>
      </div>
      <div class="paper crowd"><div class="ego" style="margin:0"><div class="top"><span>Crowd</span><span id="crowdTxt" class="marker">warming up</span></div><div class="bar"><i id="crowdBar" style="width:15%"></i></div></div></div>
    </aside>
    <div class="stage">
      <div></div>
      <div class="feed" id="feed" aria-live="polite"></div>
      <form class="composer" id="composer" autocomplete="off">
        <div class="hud" aria-hidden="true"><div>Them <b id="hO">${B.oEgo}</b><div class="bar"><i id="hOb" style="width:100%"></i></div></div><div>You <b id="hP">${B.pEgo}</b><div class="bar"><i id="hPb" style="width:100%"></i></div></div></div>
        <div id="ghostBox"></div>
        <div class="arsenal" id="arsenal"></div>
        <div class="spit">
          <textarea id="roast" maxlength="280" placeholder="Roast them in ${esc(LANGS[S.lang].name)}…" lang="${LANGS[S.lang].tts}" aria-label="Your roast"></textarea>
          <button class="btn" id="spitBtn" type="submit">Spit it</button>
        </div>
        <div class="items" id="items"></div>
      </form>
    </div>
  </div>`;
  paintArsenal(); paintItems();
  $('#composer').onsubmit = e => { e.preventDefault(); submitRoast(); };
  $('#roast').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitRoast(); } });
  $('#quit').onclick = () => { if ($('#quit').dataset.sure) { stopClock(); B = null; go('ladder'); } else { $('#quit').dataset.sure = 1; $('#quit').textContent = 'Sure? Tap again'; } };
  window.scrollTo(0, 0);
}
function paintArsenal() {
  const b = book();
  $('#arsenal').innerHTML = '<span class="lab">Arsenal</span>' + arsenal().map(t => `<button type="button" class="${b[t].reg === 2 ? 'r2' : ''}" data-term="${esc(t)}" title="${esc(b[t].m)}">${esc(t)}</button>`).join('');
  $$('#arsenal [data-term]').forEach(x => x.onclick = () => insertTerm(x.dataset.term));
}
function insertTerm(t) {
  const ta = $('#roast'); if (!ta || ta.disabled) return;
  const s = ta.selectionStart ?? ta.value.length, v = ta.value;
  const pre = v.slice(0, s), post = v.slice(ta.selectionEnd ?? s);
  const pad = pre && !/\s$/.test(pre) && S.lang !== 'ja' ? ' ' : '';
  ta.value = pre + pad + t + (S.lang !== 'ja' ? ' ' : '') + post; ta.focus();
  const c = (pre + pad + t).length + 1; ta.setSelectionRange(c, c);
  const e = book()[t]; if (e) toast(t + ' = ' + e.m);
}
function paintItems() {
  const box = $('#items'); if (!box || !B) return;
  const can = id => (S.items[id] || 0) > 0;
  box.innerHTML = ITEMS.map(it => {
    const armed = (it.id === 'hype' && B.hype) || (it.id === 'thick' && B.thick);
    const dis = !can(it.id) || (it.id === 'wind' && B.wind) || (it.id === 'decoder' && B.phase !== 'parry') || (['hype', 'ghost'].includes(it.id) && B.phase !== 'attack');
    return `<button type="button" data-item="${it.id}" class="${armed ? 'armed' : ''}" title="${esc(it.desc)}" ${dis && !armed ? 'disabled' : ''}>${esc(it.name)} <b>${S.items[it.id] || 0}</b></button>`;
  }).join('') + `<span class="clock" id="clock"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="16" stroke="#3a3330"/><circle id="clockArc" cx="20" cy="20" r="16" stroke="var(--tape)" stroke-dasharray="100.5" stroke-dashoffset="0"/></svg><span id="clockN">${B.clock}s</span></span>`;
  $$('#items [data-item]').forEach(b => b.onclick = () => useItem(b.dataset.item));
}
function useItem(id) {
  if (!B || (S.items[id] || 0) <= 0) return;
  if (id === 'hype') { if (B.hype) return; B.hype = true; toast('Hype Man is warmed up. Next roast hits 1.6x.'); }
  else if (id === 'thick') { if (B.thick) return; B.thick = true; toast('Thick Skin on. Next comeback does half damage.'); }
  else if (id === 'wind') { if (B.wind) return; B.wind = true; B.pEgo = Math.min(B.pMax, B.pEgo + 35); paintEgo(); toast('Second wind. +35 ego.'); }
  else if (id === 'ghost') { if (B.phase !== 'attack') return; ghost(); }
  else if (id === 'decoder') { if (B.phase !== 'parry') return; const btn = $$('.parry [data-ok="1"]').pop(); if (!btn) return; btn.style.outline = '5px solid #0b7a4b'; btn.style.outlineOffset = '2px'; toast('Decoded. The outlined one is the truth.'); }
  S.items[id]--; sfx('tick'); save(); paintItems();
}
function ghost() {
  const l = S.lang, topic = B.o.topic, tt = topTier();
  const stems = topic === 'all' ? [] : TOPICS[topic][l].split(' ').map(norm);
  const pool = LEX[l].filter(e => e[6] <= tt);
  const onTopic = pool.filter(e => stems.some(s => norm(e[4]).includes(s)));
  const e = pick(onTopic.length ? onTopic : pool);
  B.ghostEx = norm(e[4]);
  $('#ghostBox').innerHTML = `<div class="ghost"><b>Ghostwriter:</b> <span lang="${LANGS[l].tts}">${esc(e[4])}</span> <span class="muted">(${esc(e[5])})</span><br>Use it as a frame. Swap in your own words: copied word for word, it only scores half.</div>`;
}
function startClock() {
  stopClock(); if (!B) return; B.clock = 45; B.t0 = Date.now();
  clockT = setInterval(() => {
    if (!B || B.phase !== 'attack') return;
    B.clock = Math.max(0, 45 - Math.floor((Date.now() - B.t0) / 1000));
    const n = $('#clockN'), a = $('#clockArc'); if (n) n.textContent = B.clock ? B.clock + 's' : 'no bonus';
    if (a) a.setAttribute('stroke-dashoffset', (100.5 * (1 - B.clock / 45)).toFixed(1));
    if (B.clock <= 5 && B.clock > 0) sfx('tick');
  }, 1000);
}
function stopClock() { clearInterval(clockT); clockT = null; }
function setMood(m, ms) {
  if (!B) return; const p = $('#portrait'); if (!p) return;
  const svg = p.querySelector('svg'); if (svg) svg.outerHTML = face(B.o.face, m);
  clearTimeout(B.moodT); if (ms) B.moodT = setTimeout(() => setMood('smug'), ms);
}
function feed(html) { const f = $('#feed'); if (!f) return null; f.insertAdjacentHTML('beforeend', html); const el = f.lastElementChild; requestAnimationFrame(() => el.scrollIntoView({ behavior: 'smooth', block: 'nearest' })); return el; }
function sysLine(t) { feed(`<div class="sys">${esc(t)}</div>`); }
function addOpp(line, meaning, reading, reveal) {
  const el = feed(`<div class="msg opp"><span class="who">${esc(B.o.name)}</span>
    <div class="line"><span lang="${LANGS[S.lang].tts}" class="${S.lang === 'ja' ? 'jp' : ''}">${esc(line)}</span><button type="button" class="speak" data-say="${esc(line)}" aria-label="Hear it">${ICON_SPK}</button></div>
    ${reading ? `<div class="read">${esc(reading)}</div>` : ''}
    <div class="gloss ${reveal ? '' : 'hid gloss-reveal'}">${esc(meaning)}</div></div>`);
  if (S.autoread) speak(line, S.lang, el.querySelector('.speak'));
  if (reveal) { const g = el.querySelector('.gloss'); g.classList.add('hid'); g.title = 'Tap to reveal'; g.style.cursor = 'pointer'; g.onclick = () => g.classList.remove('hid'); }
  return el;
}
function paintEgo() {
  if (!B) return;
  const o = clamp(B.oEgo / B.oMax * 100, 0, 100), p = clamp(B.pEgo / B.pMax * 100, 0, 100);
  $('#oEgoBar').style.width = o + '%'; $('#oEgoGhost').style.width = o + '%'; $('#oEgoN').textContent = Math.max(0, Math.round(B.oEgo));
  $('#pEgoBar').style.width = p + '%'; $('#pEgoN').textContent = Math.max(0, Math.round(B.pEgo));
  $('#crowdBar').style.width = clamp(B.crowd, 0, 100) + '%';
  $('#hOb').style.width = o + '%'; $('#hO').textContent = Math.max(0, Math.round(B.oEgo)); $('#hPb').style.width = p + '%'; $('#hP').textContent = Math.max(0, Math.round(B.pEgo));
  $('#crowdTxt').textContent = B.crowd >= 100 ? 'on their feet' : B.crowd >= 65 ? 'hyped' : B.crowd >= 35 ? 'listening' : B.crowd > 10 ? 'restless' : 'booing';
  $('#rnd').innerHTML = `Round ${Math.min(B.round, B.maxRounds)} <small>of ${B.maxRounds}</small>`;
}
function lock(on) { const ta = $('#roast'), b = $('#spitBtn'); if (ta) ta.disabled = on; if (b) b.disabled = on; }

async function submitRoast() {
  if (!B || B.phase !== 'attack') return;
  const ta = $('#roast'); const text = ta.value.trim().slice(0, 280);
  if (!text) { toast('Say something. Anything. In ' + LANGS[S.lang].name + '.'); ta.focus(); return; }
  B.phase = 'judging'; lock(true); stopClock(); paintItems();
  const secs = (Date.now() - B.t0) / 1000;
  ta.value = ''; $('#ghostBox').innerHTML = '';
  const meEl = feed(`<div class="msg me"><span class="who">${esc(S.name)}</span><div class="line"><span lang="${LANGS[S.lang].tts}">${esc(text)}</span></div></div>`);
  const think = feed(`<div class="thinking"><i></i><i></i><i></i> ${AI ? 'The judge is reading your roast' : 'The crowd is processing'}</div>`);
  setMood('talk');
  let R;
  if (AI) {
    try { R = await aiJudge(text); }
    catch (e) {
      const code = e && e.code;
      if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(code)) { AI = null; toast('AI judge is off for this view. Switching to the street judge.'); }
      else if (code === 'refused') { R = { ...offlineJudge(text), foul: true, coach: 'The judge refused to read that one. Roast the person, not who they are.' }; }
      else if (code === 'rate_limited') toast('The AI judge needs a breather. Street judge this round.');
      else toast('Judge mic cut out. Street judge this round.');
      if (!R) R = offlineJudge(text);
    }
  } else { await sleep(650 + Math.random() * 500); R = offlineJudge(text); }
  think.remove();
  if (!B) return;
  B.log.push({ who: S.name, text });
  if (R.meaning) meEl.insertAdjacentHTML('beforeend', `<div class="gloss">${esc(R.meaning)}</div>`);
  resolveHit(R, text, secs);
}

/* -------- the street judge (offline) -------- */
function matchTerms(l, raw) {
  const n = norm(raw), pad = ' ' + n + ' ', hits = [];
  LEX[l].forEach(e => {
    const forms = [e[0], ...(e[7] || [])].map(norm).filter(Boolean);
    const ok = forms.some(f => {
      if (l !== 'ja') return pad.includes(' ' + f + ' ');
      if (/^w+$/.test(f)) return /[wｗ]{2,}\s*[。！!]?\s*$/i.test(raw);
      return n.includes(f);
    });
    if (ok) hits.push(e);
  });
  return hits;
}
function hitsTopic(l, topic, raw) {
  const n = norm(raw), toks = n.split(' ');
  const topics = topic === 'all' ? Object.keys(TOPICS) : [topic];
  return topics.some(tp => TOPICS[tp][l].split(' ').map(norm).filter(Boolean).some(s => l === 'ja' ? n.includes(s) : toks.some(t => s.length >= 4 ? t.startsWith(s) : t === s)));
}
function offlineJudge(raw) {
  const l = S.lang, n = norm(raw), toks = n.split(' ').filter(Boolean);
  const set = w => new Set(norm(w).split(' '));
  const tgt = set(STOP[l]), en = set(STOP.en);
  const hits = matchTerms(l, raw);
  let tHits = toks.filter(t => tgt.has(t)).length, eHits = toks.filter(t => en.has(t) && !tgt.has(t)).length;
  const cjk = (raw.match(/[\u3040-\u30ff\u3400-\u9fff]/g) || []).length / Math.max(1, raw.replace(/\s/g, '').length);
  const words = l === 'ja' ? Math.max(toks.length, Math.round(raw.replace(/\s/g, '').length / 3)) : toks.length;
  if (l === 'ja') tHits += Math.round(cjk * words);
  const tRatio = tHits / Math.max(1, words), eRatio = eHits / Math.max(1, words);
  const inLang = (tHits + hits.length * 2) > eHits * 1.2 && (tHits > 0 || hits.length > 0);
  const copied = B.ghostEx && norm(raw) === B.ghostEx || LEX[l].some(e => norm(e[4]) === n);
  const spot = hitsTopic(l, B.o.topic, raw);
  let g = clamp(2.5 + tRatio * 7 + (words >= 4 ? 1 : 0) - eRatio * 8, 0, 8);
  let s = clamp(hits.length * 3 + (hits.some(e => e[2] > 0) ? .6 : 0), 0, 9);
  const compare = /\b(tan|so|si|tellement|wie|cosi|tao|que|als|di|than|plus|mas|piu|mais)\b|より|みたい|すぎ/.test(n) || /より|みたい|すぎ/.test(raw);
  let b = clamp(1 + (spot ? 3 : 0) + (compare ? 1.5 : 0) + (/[!?¡¿！？]/.test(raw) ? .5 : 0) + (words >= 6 && words <= 30 ? 1.2 : 0) + (hits.length ? .8 : 0), 0, 8.5);
  if (copied) { s *= .5; b *= .5; }
  if (!inLang) { g = Math.min(g, 1); s = Math.min(s, 2); b = Math.min(b, 2); }
  const b0 = book(); const newSlang = hits.filter(e => !b0[e[0]]).map(e => ({ term: e[0], meaning: e[1], note: e[3] }));
  const tt = topTier(), stems = B.o.topic === 'all' ? [] : TOPICS[B.o.topic][l].split(' ').map(norm);
  const pool = LEX[l].filter(e => e[6] <= Math.max(tt, 1));
  const better = pick(pool.filter(e => stems.some(st => norm(e[4]).includes(st))).concat(pool.filter(e => !hits.includes(e))).slice(0, 8)) || pool[0];
  const reply = takeLine();
  const decoys = shuffle(LINES[l].filter(x => x[1] !== reply[1])).slice(0, 2).map(x => x[1]);
  let coach;
  if (!inLang) coach = 'That was not ' + LANGS[l].name + '. The crowd paid to hear ' + LANGS[l].name + '.';
  else if (copied) coach = 'Straight off the cue card. Swap some words and make it yours.';
  else if (!hits.length) coach = 'No slang, no sting. Tap a word from your arsenal and build around it.';
  else if (!spot) coach = 'Decent, but you missed the sore spot: go after ' + (B.o.topic === 'all' ? 'anything personal-ish' : TOPICS[B.o.topic].en) + '.';
  else coach = 'Slang plus sore spot. That is how you do it. Make it longer and meaner next time.';
  return { src: 'lex', inLang, foul: false, meaning: '', corrected: '', fixes: [], native: better[4], nativeMeaning: better[5], g, s, b, spot,
    slangUsed: hits.map(e => e[0]), newSlang, coach, crowd: inLang && b >= 5 ? pick(CROWD[l]) : BOO[l],
    reply: reply[0], replyReading: reply[2] || '', replyMeaning: reply[1], decoys, replySlang: matchTerms(l, reply[0]).map(e => ({ term: e[0], meaning: e[1] })) };
}

/* -------- the live judge (Claude) -------- */
async function aiJudge(text) {
  const L = LANGS[S.lang], o = B.o, tier = B.tier;
  const topic = o.topic === 'all' ? 'anything: clothes, voice, money, phone, fame, hair, cooking' : TOPICS[o.topic].en;
  const history = B.log.slice(-6).map(x => `${x.who}: ${x.text}`).join('\n');
  const known = arsenal().slice(0, 16).join(', ');
  const prompt = `You are the referee, the opponent and the language coach in TRASH TONGUE, a comedy roast-battle game that teaches ${L.name} (${L.flavor}).
Player ring name: ${S.name}. Fight ${tier} of 10. Difficulty: tier 1 = beginner (A1), tier 10 = advanced (C1). Slang the player has unlocked: ${known}.
Opponent: ${o.name}, "${o.title}", at ${o.venue}. Persona: ${o.persona}. Sore spot: ${topic}.

House rules: this is playful comedy-club roasting. Slang, insults about style, skills, habits and choices, and comedy-club swearing are fine. Off limits: slurs; attacks on race, ethnicity, nationality, religion, gender, sexuality or disability; sexual content; threats. If the player breaks a house rule, set "foul": true and all scores to 0. The opponent never breaks them either.

Battle so far:
${history}

The player's new roast (judge exactly this):
"""${text.replace(/"""/g, '"')}"""

Judge it as a tough, fair, funny coach. A plain "you are ugly" scores burn 2. Specific, clever, sore-spot hits with real slang score 8 to 10. Grammar is judged for a learner at this tier; mixing in English lowers grammar. If it is mostly not ${L.name}, set "in_target_language": false.
Then fire back as ${o.name}: a comeback in ${L.name}, 1 or 2 short sentences, in character, aimed at what the player just said, sized for tier ${tier} (simple words early, dense slang and idioms late).

Reply with only this JSON object:
{"in_target_language":true,"foul":false,
"meaning":"natural English translation of what the player actually wrote",
"corrected":"the player's roast with grammar, spelling and accents fixed, same meaning, in ${L.name}; identical if already correct",
"fixes":[{"wrong":"exact wrong words","right":"fixed words","why":"short English reason"}],
"native_version":"how a sharp native speaker would land the same burn, punchier, with real slang",
"native_meaning":"English meaning of native_version",
"scores":{"grammar":0,"slang":0,"burn":0},
"hit_sore_spot":false,
"slang_used":["slang or colloquial terms the player used, as written"],
"new_slang":[{"term":"a slang term from native_version","meaning":"English meaning","note":"register and region in a few words"}],
"coach":"one salty but useful sentence of coaching, in English",
"crowd":"2 to 4 word crowd reaction in ${L.name}",
"reply":"the comeback in ${L.name}",
"reply_reading":"${S.lang === 'ja' ? 'Hepburn romanization of the comeback' : ''}",
"reply_meaning":"accurate English meaning of the comeback",
"decoys":["a plausible but wrong English meaning","another plausible but wrong English meaning"],
"reply_slang":[{"term":"slang in the comeback","meaning":"English meaning"}]}
Scores are integers 0 to 10. fixes has at most 4 items (empty if none). new_slang has 1 or 2 items. Decoys must be about as long as reply_meaning and clearly different from it.`;
  const j = await AI.json(prompt, { modelTier: S.judge === 'sharp' ? 'default' : 'quick', cache: false });
  const str = v => typeof v === 'string' ? v.slice(0, 400) : '';
  const num = v => clamp(Math.round(+v || 0), 0, 10);
  const arr = v => Array.isArray(v) ? v : [];
  const sc = j && j.scores || {};
  const R = { src: 'ai', inLang: j.in_target_language !== false, foul: !!j.foul, meaning: str(j.meaning), corrected: str(j.corrected),
    fixes: arr(j.fixes).slice(0, 4).map(f => ({ wrong: str(f && f.wrong), right: str(f && f.right), why: str(f && f.why) })).filter(f => f.wrong || f.right),
    native: str(j.native_version), nativeMeaning: str(j.native_meaning), g: num(sc.grammar), s: num(sc.slang), b: num(sc.burn), spot: !!j.hit_sore_spot,
    slangUsed: arr(j.slang_used).map(str).filter(Boolean).slice(0, 6),
    newSlang: arr(j.new_slang).slice(0, 2).map(x => ({ term: str(x && x.term), meaning: str(x && x.meaning), note: str(x && x.note) })).filter(x => x.term && x.meaning),
    coach: str(j.coach), crowd: str(j.crowd).slice(0, 40), reply: str(j.reply), replyReading: str(j.reply_reading), replyMeaning: str(j.reply_meaning),
    decoys: arr(j.decoys).map(str).filter(Boolean).slice(0, 2),
    replySlang: arr(j.reply_slang).slice(0, 2).map(x => ({ term: str(x && x.term), meaning: str(x && x.meaning) })).filter(x => x.term && x.meaning) };
  if (!R.reply || !R.replyMeaning) { const r = takeLine(); R.reply = r[0]; R.replyMeaning = r[1]; R.replyReading = r[2] || ''; }
  while (R.decoys.length < 2) { const d = pick(LINES[S.lang])[1]; if (d !== R.replyMeaning && !R.decoys.includes(d)) R.decoys.push(d); }
  if (R.foul) { R.g = R.s = R.b = 0; }
  return R;
}

/* -------- resolving a roast -------- */
function resolveHit(R, text, secs) {
  const l = S.lang;
  B.used.add(R.reply);
  S.stats.roasts++;
  // flow: speed + streak + shape
  const quality = R.s >= 4;
  B.streak = quality ? B.streak + 1 : 0;
  const words = l === 'ja' ? text.replace(/\s/g, '').length / 3 : text.split(/\s+/).length;
  const f = clamp((secs < 15 ? 4 : secs < 30 ? 3 : secs < 45 ? 1 : 0) + Math.min(B.streak, 3) * 1.4 + (words >= 5 && words <= 30 ? 1.5 : 0), 0, 10);
  let dmg = 0, tag = '', cls = '';
  if (R.foul) {
    B.crowd = clamp(B.crowd - 25, 0, 100); B.pEgo -= 8;
    tag = 'FOUL'; cls = 'miss'; sfx('boo'); setMood('laugh', 1600);
    sysLine('The ref grabbed the mic. Roast the person, not who they are. -8 ego, crowd turns on you.');
  } else {
    const raw = R.g * 1.2 + R.s * 1.0 + R.b * 1.4 + f * .6;
    const k = .26 + (B.tier <= 2 ? .06 : 0);
    dmg = raw / 42 * B.oMax * k;
    const crit = R.b >= 9 || (R.spot && R.b >= 8);
    if (R.spot) { dmg *= 1.12; B.spotHits++; S.stats.spots++; }
    if (crit) { dmg *= 1.35; B.crits++; S.stats.crits++; }
    if (B.hype) { dmg *= 1.6; B.hype = false; }
    let roar = false;
    if (R.inLang) { B.crowd += R.b * 4 + R.s * 2 - 14; if (B.crowd >= 100) { dmg *= 1.5; roar = true; B.crowd = 30; } }
    else { dmg *= .15; B.crowd -= 15; }
    B.crowd = clamp(B.crowd, 0, 100);
    dmg = Math.max(R.inLang ? 3 : 0, Math.round(dmg));
    B.oEgo -= dmg; B.dealt += dmg; S.stats.damage += dmg; S.stats.bestHit = Math.max(S.stats.bestHit, dmg);
    if (!R.inLang) { tag = 'ENGLISH? -' + dmg; cls = 'miss'; sfx('boo'); setMood('laugh', 1500); }
    else if (roar) { tag = 'CROWD ERUPTS -' + dmg; cls = 'crit'; sfx('horn'); sfx('ooh', true); boom(R.crowd || pick(CROWD[l])); shake(); confetti(30); setMood('hurt', 1800); }
    else if (crit) { tag = 'CRITICAL -' + dmg; cls = 'crit'; sfx('thump'); sfx('ooh', true); boom(R.crowd || pick(CROWD[l])); shake(); setMood('hurt', 1800); }
    else if (dmg >= B.oMax * .12) { tag = '-' + dmg + ' ego'; sfx('thump'); sfx('ooh'); setMood('hurt', 1300); }
    else { tag = '-' + dmg + ' weak'; cls = 'miss'; sfx('thump'); setMood('laugh', 1200); }
    $('#foe')?.classList.remove('hit'); void $('#foe')?.offsetWidth; $('#foe')?.classList.add('hit');
  }
  feed(`<div class="stamp dmg ${cls}">${esc(tag)}</div>`);
  // learning: slang used, new slang
  const bk = book(); const learned = [];
  R.slangUsed.forEach(t => { const key = Object.keys(bk).find(k => norm(k) === norm(t)); if (key) { bk[key].used++; bk[key].mas = Math.min(5, bk[key].mas + 1); } });
  R.newSlang.forEach(x => { const lx = LEX[l].find(e => norm(e[0]) === norm(x.term)); if (addTerm(l, lx ? lx[0] : x.term, lx ? { m: lx[1], reg: lx[2], n: lx[3], ex: lx[4], exT: lx[5] } : { m: x.meaning, n: x.note, ex: R.native, exT: R.nativeMeaning }, R.src)) learned.push(lx ? lx[0] : x.term); });
  // the judge's slip
  const sc = (n, v) => `<div class="score"><span>${n}</span><b>${Math.round(v)}</b><i style="--w:${clamp(v * 10, 0, 100)}%"></i></div>`;
  feed(`<div class="slip"><h4>Judge's slip <span class="muted" style="font:600 13px var(--body)">${R.src === 'ai' ? 'live AI judge' : 'street judge (offline)'}</span></h4>
    <div class="scores">${sc('Grammar', R.g)}${sc('Slang', R.s)}${sc('Burn', R.b)}${sc('Flow', f)}</div>
    ${R.spot ? '<div class="pen">Sore spot. Right where it hurts.</div>' : ''}
    ${R.fixes.length ? `<div class="label">Red pen</div><ul class="fixes">${R.fixes.map(x => `<li><s>${esc(x.wrong)}</s> <span class="pen">${esc(x.right)}</span> <span class="muted">${esc(x.why)}</span></li>`).join('')}</ul>` : ''}
    ${R.corrected && norm(R.corrected) !== norm(text) ? `<div><span class="label">Clean copy:</span> <span lang="${LANGS[l].tts}">${esc(R.corrected)}</span></div>` : ''}
    ${R.native ? `<div class="native"><div><span lang="${LANGS[l].tts}">${esc(R.native)}</span><small>${R.src === 'ai' ? 'How a local would say it' : 'Try one like this'}: ${esc(R.nativeMeaning)}</small></div><button type="button" class="speak" data-say="${esc(R.native)}" aria-label="Hear it">${ICON_SPK}</button></div>` : ''}
    ${R.coach ? `<div class="pen" style="font-size:18px">${esc(R.coach)}</div>` : ''}
    ${learned.length ? `<div class="newterms"><span class="label">New in your Burn Book:</span>${learned.map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div>` : ''}
  </div>`);
  if (learned.length) paintArsenal();
  if (R.g >= 9 && !R.foul) unlockAch('clean');
  paintEgo(); save();
  if (B.oEgo <= 0) { setTimeout(() => endBattle(true), 1100); B.phase = 'over'; return; }
  if (B.pEgo <= 0) { setTimeout(() => endBattle(false), 1100); B.phase = 'over'; return; }
  setTimeout(() => oppReply(R), 900);
}
function shake() { const s = $('.stage'); if (!s) return; s.classList.remove('shake'); void s.offsetWidth; s.classList.add('shake'); }
function oppReply(R) {
  if (!B) return;
  B.phase = 'parry'; setMood('talk', 1600);
  addOpp(R.reply, R.replyMeaning, R.replyReading, false);
  B.log.push({ who: B.o.name, text: R.reply });
  B.reply = R;
  const opts = shuffle([{ t: R.replyMeaning, ok: 1 }, ...R.decoys.map(t => ({ t, ok: 0 }))]);
  const el = feed(`<div class="parry"><div class="q">Parry it: what did they just say?</div>
    ${opts.map(o => `<button type="button" data-ok="${o.ok}">${esc(o.t)}</button>`).join('')}</div>`);
  $$('button', el).forEach(b => b.onclick = () => parry(b, el));
  paintItems();
}
function parry(btn, el) {
  if (!B || B.phase !== 'parry') return;
  const ok = btn.dataset.ok === '1', R = B.reply;
  $$('button', el).forEach(b => { b.disabled = true; if (b.dataset.ok === '1') b.classList.add('right'); });
  if (!ok) btn.classList.add('wrong');
  $$('.gloss-reveal').forEach(g => g.classList.remove('hid', 'gloss-reveal'));
  let dmg = (11 + B.tier * 2.4) * (0.85 + Math.random() * .35);
  if (ok) { dmg *= .35; B.parried++; B.parryRun++; S.stats.parries++; S.stats.parryRun = Math.max(S.stats.parryRun, B.parryRun); sfx('parry'); B.crowd = clamp(B.crowd + 8, 0, 100); if (B.parryRun >= 5) unlockAch('parry5'); }
  else { B.parryRun = 0; sfx('thump'); shake(); }
  if (B.thick) { dmg *= .5; B.thick = false; }
  dmg = Math.round(dmg); B.pEgo -= dmg;
  feed(`<div class="stamp dmg hurt">${ok ? 'PARRIED -' + dmg : 'OUCH -' + dmg} your ego</div>`);
  const got = [];
  R.replySlang.forEach(x => { const lx = LEX[S.lang].find(e => norm(e[0]) === norm(x.term)); if (addTerm(S.lang, lx ? lx[0] : x.term, lx ? { m: lx[1], reg: lx[2], n: lx[3], ex: lx[4], exT: lx[5] } : { m: x.meaning, ex: R.reply, exT: R.replyMeaning }, 'heard')) got.push(lx ? lx[0] : x.term); });
  if (got.length) { sysLine('Picked up from them: ' + got.join(', ')); paintArsenal(); }
  paintEgo(); save();
  if (B.pEgo <= 0) { B.phase = 'over'; setMood('laugh'); setTimeout(() => endBattle(false), 1000); return; }
  B.round++;
  if (B.round > B.maxRounds) { B.phase = 'over'; const win = B.oEgo / B.oMax < B.pEgo / B.pMax; sysLine('Time. It goes to the judges\' scorecards…'); setTimeout(() => endBattle(win, true), 1400); return; }
  B.phase = 'attack'; lock(false); paintEgo(); paintItems(); startClock(); $('#roast')?.focus({ preventScroll: true });
}

/* -------- end of a fight -------- */
function endBattle(win, decision) {
  if (!B) return; stopClock();
  const l = S.lang, p = prog(), o = B.o, before = level(p.xp), tierBefore = topTier();
  const pct = B.pEgo / B.pMax, prevStars = p.beat[o.id] || 0;
  let stars = 0, clout, xp;
  if (win) {
    stars = pct >= .7 ? 3 : pct >= .4 ? 2 : 1;
    clout = Math.round(o.purse * (1 + .5 * (stars - 1)) * (prevStars ? .6 : 1.5));
    xp = Math.round(B.dealt * .6 + 45 * B.tier + 20 * stars);
    p.beat[o.id] = Math.max(prevStars, stars);
    S.stats.wins++; S.winsLang[l] = (S.winsLang[l] || 0) + 1;
  } else { clout = 10 * B.tier; xp = Math.round(B.dealt * .4 + 15 * B.tier); }
  S.stats.battles++;
  S.clout += clout; p.xp += xp;
  const after = level(p.xp), gained = syncBook(), tierAfter = topTier();
  const un = [];
  if (after > before) un.push(`New rank in ${LANGS[l].name}: ${rankOf(after)} (level ${after})`);
  if (tierAfter > tierBefore && OPP[tierAfter - 1]) un.push(`${OPP[tierAfter - 1].name} will see you now at ${OPP[tierAfter - 1].venue}`);
  if (gained) un.push(`${gained} new slang ${gained === 1 ? 'term' : 'terms'} unlocked in your arsenal`);
  if (win && B.i === 9) un.push('You own the penthouse. Try another language.');
  // achievements
  if (win) unlockAch('first');
  if (win && pct >= .9) unlockAch('untouch');
  if (B.crits >= 3) unlockAch('crit3');
  if (Object.keys(S.winsLang).length >= 2) unlockAch('bi');
  if (Object.keys(S.winsLang).length >= 6) unlockAch('poly');
  if (win && B.i === 9) unlockAch('boss');
  if (S.stats.spots >= 10) unlockAch('spot');
  checkWealth();
  save(); paintBar();
  B.phase = 'over';
  if (win) { sfx('horn'); sfx('cash'); confetti(90); setMood('hurt'); } else { sfx('boo'); setMood('laugh'); }
  const i = B.i, nextOpen = OPP[i + 1] && unlocked(i + 1);
  const ov = document.createElement('div'); ov.className = 'over';
  ov.innerHTML = `<div class="paper verdict tape" role="dialog" aria-modal="true" aria-labelledby="vt">
    <h2 id="vt" class="${win ? 'win' : ''}">${win ? 'Cooked them' : 'You got cooked'}</h2>
    <div class="sub">${esc(decision ? 'Judges\' decision. ' : '')}${esc(win ? pick(['They will be thinking about that one in the shower.', 'Ego: deceased. Cause of death: you.', 'Someone call their mom.']) : pick(['Even your arsenal looked away.', 'The crowd wants a refund.', 'Study the Burn Book, come back meaner.']))}</div>
    ${win ? `<div class="stars" aria-label="${stars} stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>` : ''}
    <div class="loot"><div><b>+${clout}</b><span>clout</span></div><div><b>+${xp}</b><span>xp in ${esc(LANGS[l].name)}</span></div><div><b>${B.parried}/${Math.max(1, Math.min(B.round, B.maxRounds))}</b><span>parries</span></div></div>
    ${un.length ? `<div class="unlocks">${un.map(u => `<div>${esc(u)}</div>`).join('')}</div>` : ''}
    <div class="row">${win && nextOpen ? '<button class="btn" data-v="next">Next fight</button>' : ''}<button class="btn ${win && nextOpen ? 'alt' : ''}" data-v="again">${win ? 'Run it back' : 'Rematch'}</button><button class="btn alt" data-v="ladder">Ladder</button></div></div>`;
  document.body.append(ov);
  ov.querySelector('button').focus();
  ov.onclick = e => {
    const v = e.target.closest('[data-v]')?.dataset.v; if (!v) return;
    ov.remove(); B = null;
    if (v === 'next') startBattle(i + 1); else if (v === 'again') startBattle(i); else go('ladder');
  };
}
function unlockAch(id) {
  if (S.ach[id]) return; S.ach[id] = Date.now();
  const a = ACH.find(a => a.id === id); if (a) setTimeout(() => { toast('Achievement: ' + a.name); sfx('ding'); }, 600);
}
function checkWealth() {
  if (S.clout >= 1000) unlockAch('rich');
  const total = Object.values(S.book).reduce((n, b) => n + Object.keys(b).length, 0); if (total >= 50) unlockAch('book50');
}

/* ================= Burn Book & sparring ================= */
let bookLang = null, drill = null;
function renderBook() {
  const langs = Object.keys(S.prog); bookLang = bookLang && langs.includes(bookLang) ? bookLang : S.lang;
  syncBook(bookLang);
  const n = Object.keys(book(bookLang)).length;
  $('#book').innerHTML = `
  <div class="screen-head"><h2>Burn Book</h2><p>Every word you have earned, overheard or been corrected into. ${n} collected in ${esc(LANGS[bookLang].name)}. Spar to raise mastery and earn clout.</p></div>
  <div class="tabs" role="group" aria-label="Language">${langs.map(l => `<button data-bl="${l}" aria-pressed="${l === bookLang}">${esc(LANGS[l].native)} · ${Object.keys(S.book[l] || {}).length}</button>`).join('')}</div>
  <div class="bookwrap"><div class="terms" id="termsBox"></div><aside class="paper gym tape" id="gym"></aside></div>`;
  $$('[data-bl]').forEach(x => x.onclick = () => { bookLang = x.dataset.bl; drill = null; renderBook(); });
  paintTerms(); paintGym();
}
function paintTerms() {
  const box = $('#termsBox'); if (!box) return;
  const b = book(bookLang), tt = topTier(bookLang), tl = LANGS[bookLang].tts;
  const mine = Object.entries(b).sort((x, y) => y[1].at - x[1].at);
  const locked = LEX[bookLang].filter(e => e[6] > tt);
  box.innerHTML = mine.map(([t, e]) => `<article class="term" style="--rot:${((Math.abs(hash(t)) % 5) - 2) * .4}deg">
      <header><h3 lang="${tl}" class="${bookLang === 'ja' ? 'jp' : ''}">${esc(t)}</h3><button class="speak" data-say="${esc(t)}" data-lang="${bookLang}" aria-label="Hear ${esc(t)}">${ICON_SPK}</button></header>
      <div class="m">${esc(e.m)} ${e.reg ? `<span class="reg r${e.reg}">${REG_LABEL[e.reg]}</span>` : ''}</div>
      ${e.ex ? `<div class="ex"><span lang="${tl}">${esc(e.ex)}</span><br><span class="muted">${esc(e.exT)}</span></div>` : ''}
      ${e.n ? `<div class="note">${esc(e.n)}</div>` : ''}
      <div class="mastery" aria-label="Mastery ${e.mas} of 5">${[0, 1, 2, 3, 4].map(k => `<i class="${k < e.mas ? 'on' : ''}"></i>`).join('')}</div>
      <div class="note">${e.src === 'ai' ? 'Learned from the judge' : e.src === 'heard' ? 'Overheard in a fight' : 'Arsenal'}${e.used ? ' · used ' + e.used + 'x' : ''}</div>
    </article>`).join('')
    + locked.map(e => `<article class="term locked" style="--rot:0deg"><header><h3 aria-hidden="true">${esc(e[0])}</h3></header><div class="m">Unlocks at fight ${e[6]}: ${esc(OPP[e[6] - 1].name)}</div></article>`).join('');
}
function paintGym() {
  const g = $('#gym'); if (!g) return;
  const terms = Object.keys(book(bookLang));
  if (!drill) {
    g.innerHTML = `<h3>Sparring</h3><p>Eight quick rounds on your own Burn Book: meanings, fill-the-gap and reverse. 6 clout per hit, mastery goes up, misses take it down.</p>
      <button class="btn" id="drillGo" ${terms.length < 4 ? 'disabled' : ''}>Start sparring</button>${terms.length < 4 ? '<p class="muted">Collect 4 terms first.</p>' : ''}`;
    $('#drillGo') && ($('#drillGo').onclick = () => { drill = { n: 0, ok: 0, qs: makeDrill(bookLang) }; paintGym(); });
    return;
  }
  if (drill.n >= drill.qs.length) {
    const ok = drill.ok, total = drill.qs.length, earn = ok * 6; drill = null;
    S.clout += earn; S.stats.drills++; checkWealth(); save(); paintBar(); paintTerms(); sfx(ok >= 6 ? 'cash' : 'ding');
    g.innerHTML = `<h3>${ok}/${total}</h3><p class="marker" style="font-size:22px">${ok >= 7 ? 'Dangerous. Go use it.' : ok >= 4 ? 'Getting sharper.' : 'Soft. Again.'}</p><p>+${earn} clout</p><button class="btn" id="drillAgain">Again</button>`;
    $('#drillAgain').onclick = () => { drill = { n: 0, ok: 0, qs: makeDrill(bookLang) }; paintGym(); };
    return;
  }
  const q = drill.qs[drill.n];
  g.innerHTML = `<h3>Round ${drill.n + 1}</h3><div class="muted">${esc(q.kind)}</div><div class="q" lang="${q.lang ? LANGS[bookLang].tts : 'en'}">${esc(q.q)}</div>
    <div class="opts">${q.opts.map(o => `<button data-o="${esc(o)}">${esc(o)}</button>`).join('')}</div><div class="prog"><i style="width:${drill.n / drill.qs.length * 100}%"></i></div>`;
  $$('.opts button', g).forEach(b => b.onclick = () => {
    const ok = b.dataset.o === q.a, e = book(bookLang)[q.term];
    $$('.opts button', g).forEach(x => { x.disabled = true; if (x.dataset.o === q.a) x.classList.add('right'); });
    if (!ok) b.classList.add('wrong');
    if (e) e.mas = clamp(e.mas + (ok ? 1 : -1), 0, 5);
    if (ok) { drill.ok++; sfx('parry'); } else sfx('thump');
    save(); setTimeout(() => { drill.n++; paintGym(); }, ok ? 550 : 1300);
  });
}
function makeDrill(l) {
  const b = book(l), terms = shuffle(Object.keys(b)).sort((x, y) => b[x].mas - b[y].mas);
  const pickN = terms.slice(0, 8), all = Object.keys(b);
  return pickN.map((t, i) => {
    const e = b[t], others = shuffle(all.filter(x => x !== t)).slice(0, 3);
    const kind = i % 3;
    if (kind === 1 && e.ex && e.ex.includes(t)) return { kind: 'Fill the gap', q: e.ex.replace(t, '____'), lang: 1, a: t, term: t, opts: shuffle([t, ...others]) };
    if (kind === 2) return { kind: 'Which one means…', q: e.m, a: t, term: t, opts: shuffle([t, ...others]) };
    return { kind: 'What does it mean?', q: t, lang: 1, a: e.m, term: t, opts: shuffle([e.m, ...others.map(o => b[o].m)]) };
  });
}

/* ================= The Plug ================= */
function renderShop() {
  const rot = i => ((i % 3) - 1) * .7 + 'deg';
  $('#shop').innerHTML = `
  <div class="screen-head"><h2>The Plug</h2><p>Clout buys advantages. Bigger fights pay bigger. You have <b>${S.clout.toLocaleString()}</b> clout.</p></div>
  <div class="shopgrid">${ITEMS.map((it, i) => `<div class="ware tape" style="--rot:${rot(i)}"><h3>${esc(it.name)}</h3><div>${esc(it.desc)}</div><div class="price">${it.price}</div><div class="own">You have ${S.items[it.id] || 0}</div><button class="btn small" data-buy="${it.id}" ${S.clout < it.price ? 'disabled' : ''}>Buy</button></div>`).join('')}</div>
  <div class="shop-sec">Mic tape</div>
  <div class="shopgrid">${TAPES.map((t, i) => { const own = S.tapes.includes(t.id); return `<div class="ware" style="--rot:${rot(i + 1)}"><div class="sw" style="background:${t.c}"></div><h3>${esc(t.name)}</h3><div class="price">${t.price || 'Free'}</div>
    ${own ? `<button class="btn small ${S.tape === t.id ? '' : 'alt'}" data-tape="${t.id}" ${S.tape === t.id ? 'disabled' : ''}>${S.tape === t.id ? 'Wearing it' : 'Wear it'}</button>` : `<button class="btn small" data-btape="${t.id}" ${S.clout < t.price ? 'disabled' : ''}>Buy</button>`}</div>`; }).join('')}</div>
  <div class="shop-sec">Titles</div>
  <div class="shopgrid">${TITLES.map((t, i) => { const own = S.titles.includes(t.id); return `<div class="ware" style="--rot:${rot(i + 2)}"><h3 class="marker">${esc(t.name)}</h3><div class="price">${t.price || 'Free'}</div>
    ${own ? `<button class="btn small ${S.title === t.id ? '' : 'alt'}" data-title="${t.id}" ${S.title === t.id ? 'disabled' : ''}>${S.title === t.id ? 'Equipped' : 'Equip'}</button>` : `<button class="btn small" data-btitle="${t.id}" ${S.clout < t.price ? 'disabled' : ''}>Buy</button>`}</div>`; }).join('')}</div>`;
  const pay = (n, then) => { if (S.clout < n) { toast('Not enough clout. Go roast someone.'); return; } S.clout -= n; then(); sfx('cash'); save(); paintBar(); renderShop(); };
  $$('[data-buy]').forEach(b => b.onclick = () => { const it = ITEMS.find(x => x.id === b.dataset.buy); pay(it.price, () => { S.items[it.id] = (S.items[it.id] || 0) + 1; toast(it.name + ' in your pocket.'); }); });
  $$('[data-btape]').forEach(b => b.onclick = () => { const t = TAPES.find(x => x.id === b.dataset.btape); pay(t.price, () => { S.tapes.push(t.id); S.tape = t.id; applyTape(); }); });
  $$('[data-tape]').forEach(b => b.onclick = () => { S.tape = b.dataset.tape; applyTape(); save(); renderShop(); });
  $$('[data-btitle]').forEach(b => b.onclick = () => { const t = TITLES.find(x => x.id === b.dataset.btitle); pay(t.price, () => { S.titles.push(t.id); S.title = t.id; }); });
  $$('[data-title]').forEach(b => b.onclick = () => { S.title = b.dataset.title; save(); renderShop(); });
}

/* ================= Rap Sheet ================= */
function renderSheet() {
  const st = S.stats, langs = Object.keys(S.prog);
  const winRate = st.battles ? Math.round(st.wins / st.battles * 100) : 0;
  $('#sheet').innerHTML = `
  <div class="screen-head"><h2>Rap sheet</h2><p>Known associates: everyone you have ever roasted.</p></div>
  <div class="sheet">
    <div class="paper mug tape">
      <div class="big">${esc(S.name)}</div>
      <div>${S.title !== 'none' ? `<span class="chip">${esc((TITLES.find(t => t.id === S.title) || {}).name)}</span>` : ''}</div>
      <div class="stats">
        <div><b>${st.wins}/${st.battles}</b><span>wins (${winRate}%)</span></div><div><b>${st.roasts}</b><span>roasts thrown</span></div><div><b>${st.crits}</b><span>criticals</span></div>
        <div><b>${st.parries}</b><span>parries</span></div><div><b>${st.bestHit}</b><span>biggest hit</span></div><div><b>${st.spots}</b><span>sore spots hit</span></div>
      </div>
      <div class="label">Fluency in disrespect</div>
      ${langs.map(l => { const p = S.prog[l], lv = level(p.xp), beat = Object.keys(p.beat).length; return `<div class="langrow"><span>${esc(LANGS[l].native)}</span><div class="bar"><i style="width:${beat * 10}%"></i></div><span>lvl ${lv}</span></div>`; }).join('')}
      <div class="row" style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn small" id="switchLang">Switch language</button></div>
    </div>
    <div class="paper mug">
      <div class="label">Achievements · ${Object.keys(S.ach).length}/${ACH.length}</div>
      <div class="achs">${ACH.map(a => `<div class="ach ${S.ach[a.id] ? 'got' : ''}"><b>${esc(a.name)}</b><span>${esc(a.desc)}</span></div>`).join('')}</div>
      <div class="label" style="margin-top:8px">Settings</div>
      <div class="settings">
        <label>AI judge <select id="setJudge"><option value="quick">Fast: snappy rounds</option><option value="sharp">Sharp: slower, deeper corrections</option></select></label>
        <label><input type="checkbox" id="setRead"> Read comebacks aloud</label>
        <label><input type="checkbox" id="setSound"> Sound effects</label>
        <label>Ring name <input id="setName" maxlength="22" style="border:3px solid var(--ink);padding:8px;font-size:16px;min-height:44px" value="${esc(S.name)}"></label>
        <button class="btn small alt" id="wipe">Wipe my record</button>
      </div>
    </div>
  </div>`;
  $('#setJudge').value = S.judge; $('#setRead').checked = S.autoread; $('#setSound').checked = S.sound;
  $('#setJudge').onchange = e => { S.judge = e.target.value; save(); };
  $('#setRead').onchange = e => { S.autoread = e.target.checked; save(); };
  $('#setSound').onchange = e => { S.sound = e.target.checked; save(); paintBar(); };
  $('#setName').onchange = e => { const v = e.target.value.trim(); if (v) { S.name = v.slice(0, 22); save(); renderSheet(); } };
  $('#switchLang').onclick = () => go('title');
  $('#wipe').onclick = e => { const b = e.target; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'This deletes everything. Tap again.'; return; } S = fresh(); save(); applyTape(); go('title'); };
}

/* ================= wiring & boot ================= */
$$('#bar nav [data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
$('#logoBtn').onclick = () => go('ladder');
$('#barLang').onclick = () => go('title');
$('#muteBtn').onclick = () => { S.sound = !S.sound; save(); paintBar(); };
addEventListener('keydown', e => { if (e.key === 'Escape') { const ov = $('.over'); if (ov) { ov.remove(); B = null; go('ladder'); } } });

function start(d) {
  loadLocal();
  if (d && d.S && (d.S.ts || 0) >= (S.ts || 0)) S = mergeSave(d.S);
  applyTape();
  go(S.name && S.lang ? 'ladder' : 'title');
  caps();
}
const hot = window.claude && window.claude.hot;
if (hot) { try { hot.snapshot(() => ({ S })); } catch (e) { } }
if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
}
