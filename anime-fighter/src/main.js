// App shell: screens, game loop (fixed 60 Hz), arcade ladder, versus, training, tutorial, pause, results.
import { createMatch, step, emptyInput, FPS, moveList } from './sim.js';
import { ROSTER, getFighter } from './roster.js';
import { createAI, aiInput } from './ai.js';
import { createRenderer, resize, render, setRenderScale, onEvent as fxEvent, STAGES, SCALE_MIN } from './render.js';
import { drawPortrait } from './fighterArt.js';
import { createInput, readInput, setControlsVisible, setSuperReady } from './input.js';
import * as audio from './audio.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const store = {
  get(k, d) { try { const v = localStorage.getItem('acc.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('acc.' + k, JSON.stringify(v)); } catch (e) {} },
};

const canvas = $('#game');
const R = createRenderer(canvas);
const input = createInput(document.body);
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

const G = {
  screen: 'title', mode: null, match: null, ai: null, paused: false, speed: 1,
  sel: { p1: store.get('lastP1', 'kaito'), p2: 'sora', difficulty: store.get('difficulty', 'normal'), stage: -1, picking: 1, focus: 0 },
  arcade: null, training: { dummy: 'stand' }, tutorial: null, hitboxes: false,
  fps: 0, frameTimes: [], resultTimer: 0, safe: { t: 0, r: 0, b: 0, l: 0 },
};

// ---------------- layout ----------------
function readSafe() {
  const cs = getComputedStyle($('#safeProbe'));
  G.safe = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
}
function layout() {
  readSafe();
  const w = window.innerWidth, h = window.innerHeight;
  const portrait = h > w * 1.05;
  document.body.classList.toggle('portrait', portrait);
  document.body.classList.toggle('short', !portrait && h < 360);
  let rect;
  if (portrait) {
    const gh = Math.round(Math.min(h * 0.56, w * 1.05));
    rect = { x: 0, y: 0, w, h: gh };
    document.documentElement.style.setProperty('--gameH', gh + 'px');
  } else {
    rect = { x: 0, y: 0, w, h };
    document.documentElement.style.setProperty('--gameH', h + 'px');
  }
  resize(R, w, h, rect);
  if (G.screen === 'vs') drawVs();
}
window.addEventListener('resize', layout);
window.addEventListener('orientationchange', () => setTimeout(layout, 120));

// ---------------- screens ----------------
function show(id) {
  G.screen = id;
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  $('#fightUI').classList.toggle('active', id === 'fight');
  setControlsVisible(input, id === 'fight' && (isTouch || input.usingTouch));
  clearKFocus();
  if (id === 'title') drawTitleArt();
}
function openModal(id, on = true) { $('#' + id).classList.toggle('active', on); clearKFocus(); }
function modalOpen() { return $$('.modal.active').pop(); }
function toast(msg, ms = 1800) { const t = $('#toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(t._h); t._h = setTimeout(() => t.style.display = 'none', ms); }

// ---------------- title ----------------
function titleMeta() {
  const st = store.get('stats', { wins: 0, losses: 0, clears: {}, bestCombo: 0 });
  const n = Object.keys(st.clears || {}).length;
  $('#titleMeta').textContent = `Arcade cleared with ${n}/${ROSTER.length} fighters · Best combo ${st.bestCombo || 0} · Record ${st.wins || 0}W ${st.losses || 0}L`;
  $('#keyHint').hidden = isTouch;
}
function drawTitleArt() {
  titleMeta();
  const c = $('#titleArt'); const r = c.getBoundingClientRect();
  const dpr = Math.min(2, devicePixelRatio || 1);
  c.width = r.width * dpr; c.height = r.height * dpr;
  const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const picks = ['kaito', 'sora', 'ryo', 'karasu'];
  const sz = Math.min(r.height * 0.32, r.width * 0.28);
  picks.forEach((id, i) => {
    const x = r.width * (0.25 + 0.22 * i) + (i % 2 ? 0 : 0);
    const y = r.height * (i % 2 ? 0.62 : 0.42);
    ctx.globalAlpha = 0.95;
    drawPortrait(ctx, getFighter(id), x, y, sz * (i % 2 ? 0.95 : 1.1), i < 2 ? 1 : -1, 0);
  });
}
$('#muteBtn').addEventListener('click', () => { audio.unlockAudio(); audio.setMuted(!audio.isMuted()); syncAudioBtns(); });
$('#musicBtn').addEventListener('click', () => { audio.unlockAudio(); audio.setMusic(!audio.isMusicOn()); syncAudioBtns(); });
$('#fsBtn').addEventListener('click', toggleFullscreen);
function syncAudioBtns() {
  $('#muteBtn').textContent = audio.isMuted() ? '🔇' : '🔊';
  $('#musicBtn').style.opacity = audio.isMusicOn() ? 1 : 0.4;
  $('#mute2').textContent = 'Sound: ' + (audio.isMuted() ? 'off' : 'on');
}
function toggleFullscreen() {
  const d = document;
  try {
    if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else {
      const el = d.documentElement; const fn = el.requestFullscreen || el.webkitRequestFullscreen;
      if (!fn) { toast('Fullscreen not supported here. On iPhone: Share → Add to Home Screen'); return; }
      const p = fn.call(el, { navigationUI: 'hide' });
      if (p && p.then) p.then(() => { try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch (e) {} }).catch(() => toast('Fullscreen was blocked'));
    }
  } catch (e) { toast('Fullscreen not available'); }
}

// ---------------- select ----------------
function buildGrid() {
  const grid = $('#grid');
  grid.innerHTML = '';
  const clears = store.get('stats', {}).clears || {};
  ROSTER.forEach((def, i) => {
    const b = document.createElement('button');
    b.className = 'card'; b.dataset.id = def.id; b.dataset.i = i;
    b.innerHTML = `<canvas></canvas><span class="nm">${def.name}</span>${clears[def.id] ? '<span class="clr" title="Arcade cleared">★ CLEAR</span>' : ''}`;
    b.addEventListener('click', () => { pickCard(def.id); });
    grid.appendChild(b);
  });
  requestAnimationFrame(drawCards);
}
function drawCards() {
  $$('#grid .card').forEach(card => {
    const c = card.querySelector('canvas'); const r = c.getBoundingClientRect();
    if (!r.width) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    c.width = r.width * dpr; c.height = r.height * dpr;
    const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const def = getFighter(card.dataset.id);
    const g = ctx.createLinearGradient(0, 0, 0, r.height);
    g.addColorStop(0, def.look.aura); g.addColorStop(1, '#0d0a14');
    ctx.fillStyle = g; ctx.globalAlpha = 0.55; ctx.fillRect(0, 0, r.width, r.height); ctx.globalAlpha = 1;
    drawPortrait(ctx, def, r.width / 2, r.height * 0.42, r.height * 0.5, 1, 0);
  });
}
function selectTitles() {
  const s = G.sel;
  const step = G.mode === 'versus' ? (s.picking === 1 ? 'Step 1 of 2 · You' : 'Step 2 of 2 · CPU opponent') : G.mode === 'arcade' ? 'Arcade' : G.mode === 'training' ? 'Training' : '';
  $('#selStep').textContent = step;
  $('#selTitle').textContent = s.picking === 1 ? 'Choose your fighter' : 'Choose your opponent';
  $('#confirmBtn').textContent = G.mode === 'versus' && s.picking === 1 ? 'Next →' : G.mode === 'training' ? 'Train' : 'Fight!';
}
function pickCard(id) {
  audio.unlockAudio(); audio.play('ui');
  if (G.sel.picking === 1) G.sel.p1 = id; else G.sel.p2 = id;
  refreshSelect();
}
function refreshSelect() {
  const s = G.sel;
  const cur = s.picking === 1 ? s.p1 : s.p2;
  $$('#grid .card').forEach(c => {
    c.classList.toggle('sel', c.dataset.id === cur);
    c.classList.toggle('taken', s.picking === 2 && c.dataset.id === s.p1);
  });
  const def = getFighter(cur);
  const st = def.stats;
  const bar = (v, lo, hi) => `<div class="bar"><i style="width:${Math.round(20 + 80 * (v - lo) / (hi - lo))}%"></i></div>`;
  const style = def.style;
  $('#info').innerHTML = `
    <div class="nm">${def.name}</div><div class="tt">${def.title} · ${style}</div>
    <p class="bl">${def.blurb}</p>
    <div class="stats"><span>Power</span>${bar(st.power, 0.95, 1.15)}<span>Speed</span>${bar(st.speed, 0.88, 1.22)}<span>Health</span>${bar(st.hp, 880, 1110)}</div>
    <div class="moves"><b>${def.S.name}</b><span>S</span><b>${def.S2.name}</b><span>↓ + S</span><b>★ ${def.X.name}</b><span>Super</span></div>`;
  selectTitles();
  buildOpts();
}
function buildOpts() {
  const o = $('#selOpts');
  const parts = [];
  if (G.mode !== 'training') {
    parts.push(`<div><div class="lbl">Difficulty</div><div class="seg" id="diffSeg">${['easy', 'normal', 'hard'].map(d => `<button data-diff="${d}" class="${G.sel.difficulty === d ? 'on' : ''}">${d}</button>`).join('')}</div></div>`);
  }
  if (G.mode === 'versus' || G.mode === 'training') {
    const stg = G.sel.stage;
    parts.push(`<div><div class="lbl">Stage</div><div class="seg" id="stageSeg"><button data-stage="-1" class="${stg < 0 ? 'on' : ''}">Random</button>${STAGES.map((s, i) => `<button data-stage="${i}" class="${stg === i ? 'on' : ''}">${s.id}</button>`).join('')}</div></div>`);
  }
  if (G.mode === 'versus' && G.sel.picking === 2) parts.push(`<button class="btn" data-act="randomOpp" style="min-height:44px">Random</button>`);
  o.innerHTML = parts.join('');
  o.querySelectorAll('[data-diff]').forEach(b => b.addEventListener('click', () => { G.sel.difficulty = b.dataset.diff; store.set('difficulty', b.dataset.diff); audio.play('ui'); buildOpts(); }));
  o.querySelectorAll('[data-stage]').forEach(b => b.addEventListener('click', () => { G.sel.stage = +b.dataset.stage; audio.play('ui'); buildOpts(); }));
}
function openSelect(mode) {
  G.mode = mode; G.sel.picking = 1;
  show('select');
  buildGrid(); refreshSelect();
}
function confirmSelect() {
  audio.play('select');
  const s = G.sel;
  store.set('lastP1', s.p1);
  if (G.mode === 'versus' && s.picking === 1) {
    s.picking = 2;
    if (s.p2 === s.p1) s.p2 = ROSTER[(ROSTER.findIndex(r => r.id === s.p1) + 1) % ROSTER.length].id;
    refreshSelect(); return;
  }
  if (G.mode === 'arcade') startArcade();
  else if (G.mode === 'versus') { const stage = s.stage < 0 ? Math.floor(Math.random() * STAGES.length) : s.stage; goVs({ p1: s.p1, p2: s.p2, stage, level: s.difficulty }); }
  else if (G.mode === 'training') startFight({ p1: s.p1, p2: 'kaito', stage: s.stage < 0 ? 0 : s.stage, training: true });
}

// ---------------- arcade ----------------
function startArcade() {
  const p1 = G.sel.p1;
  const others = ROSTER.map(r => r.id).filter(id => id !== p1 && id !== 'shuzen');
  for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
  const boss = p1 === 'shuzen' ? 'sora' : 'shuzen';
  const ladder = others.filter(id => id !== boss).slice(0, 4).concat([boss]);
  G.arcade = { ladder, idx: 0, p1, base: G.sel.difficulty, retries: 0, stats: { dmg: 0, maxCombo: 0, supers: 0, perfects: 0, time: 0 } };
  arcadeNext();
}
function arcadeLevel(i) {
  const lv = ['easy', 'normal', 'hard'];
  const b = lv.indexOf(G.arcade.base);
  if (i === 4) return b >= 2 ? 'boss' : lv[Math.min(2, b + 1)];
  return lv[Math.min(2, b + (i >= 3 ? 1 : 0))];
}
function arcadeNext() {
  const a = G.arcade;
  const boss = a.idx === a.ladder.length - 1;
  goVs({ p1: a.p1, p2: a.ladder[a.idx], stage: boss ? 1 : a.idx % STAGES.length, level: arcadeLevel(a.idx), boss });
}

// ---------------- VS screen ----------------
let vsTimer = null, vsData = null;
function goVs(opts) {
  vsData = opts;
  show('vs');
  drawVs();
  audio.play('gong');
  clearTimeout(vsTimer);
  vsTimer = setTimeout(() => { if (G.screen === 'vs') startFight(opts); }, 1900);
}
function drawVs() {
  const c = $('#vsCanvas'); const w = innerWidth, h = innerHeight;
  const dpr = Math.min(2, devicePixelRatio || 1);
  c.width = w * dpr; c.height = h * dpr;
  const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const a = getFighter(vsData.p1), b = getFighter(vsData.p2);
  const g1 = ctx.createLinearGradient(0, 0, w, h); g1.addColorStop(0, a.look.aura); g1.addColorStop(0.5, '#0b0810'); g1.addColorStop(1, b.look.aura);
  ctx.fillStyle = g1; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.moveTo(w * 0.55, 0); ctx.lineTo(w * 0.45, h); ctx.lineTo(w * 0.47, h); ctx.lineTo(w * 0.57, 0); ctx.fill();
  const sz = Math.min(h * 0.5, w * 0.3);
  drawPortrait(ctx, a, w * 0.25, h * 0.45, sz, 1, 0);
  drawPortrait(ctx, b, w * 0.75, h * 0.45, sz, -1, 0);
  const fs = Math.min(w / 14, 56);
  txt(ctx, a.name, w * 0.25, h * 0.82, fs * 0.8, '#fff'); txt(ctx, a.title, w * 0.25, h * 0.82 + fs * 0.7, fs * 0.3, '#ffd23a');
  txt(ctx, b.name, w * 0.75, h * 0.82, fs * 0.8, '#fff'); txt(ctx, b.title, w * 0.75, h * 0.82 + fs * 0.7, fs * 0.3, '#ffd23a');
  txt(ctx, 'VS', w / 2, h * 0.45, fs * 1.6, '#ff5a2a');
  const sub = G.mode === 'arcade' ? `STAGE ${G.arcade.idx + 1} / ${G.arcade.ladder.length}${G.arcade.idx === 4 ? ' · BOSS' : ''} · ${STAGES[vsData.stage].name}` : `${STAGES[vsData.stage].name} · ${vsData.level.toUpperCase()}`;
  txt(ctx, sub, w / 2, Math.max(28, h * 0.1), Math.max(13, fs * 0.32), '#fff');
}
function txt(ctx, t, x, y, size, col) {
  ctx.font = `italic 900 ${Math.round(size)}px "Arial Black", Impact, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size * 0.16); ctx.strokeStyle = '#0b0810'; ctx.lineJoin = 'round'; ctx.strokeText(t, x, y); ctx.fillStyle = col; ctx.fillText(t, x, y);
}
$('#vs').addEventListener('pointerdown', () => { if (G.screen === 'vs') { clearTimeout(vsTimer); startFight(vsData); } });

// ---------------- fight ----------------
function startFight({ p1, p2, stage = 0, level = 'normal', training = false, tutorial = false, boss = false }) {
  audio.unlockAudio();
  G.match = createMatch({ p1, p2, stage, seed: (Math.random() * 1e9) | 0, training: training || tutorial, boss });
  G.match.p2Level = level;
  G.ai = training || tutorial ? null : createAI(level);
  G.last = { p1, p2, stage, level, training, tutorial, boss };
  G.roundEndAt = 0; adapt.skip = 8; adapt.win.length = 0; adapt.n = 0;
  G.paused = false; G.resultTimer = 0;
  R.particles.length = 0; R.texts.length = 0; R.cam.x = 800; R.cutin = null;
  $('#trainBox').hidden = !training;
  $('#tutBox').hidden = !tutorial;
  if (training || tutorial) G.match.phase = 'fight';
  show('fight');
  layout();
  audio.startMusic();
  G.acc = 0;
}

function dummyInput(m) {
  const d = m.p[1], me = m.p[0];
  const inp = emptyInput();
  const mode = G.tutorial ? G.tutorial.dummy : G.training.dummy;
  const away = me.x > d.x ? 'left' : 'right';
  const toward = away === 'left' ? 'right' : 'left';
  if (mode === 'block') { inp.block = true; }
  else if (mode === 'jump') { inp.up = m.frame % 70 < 2; }
  else if (mode === 'attack') {
    const ph = m.frame % 80;
    if (Math.abs(me.x - d.x) > 140) inp[toward] = ph < 40;
    if (ph === 60 || ph === 61) inp.heavy = true;
  } else if (mode === 'cpu') {
    if (!G.trainAI) G.trainAI = createAI('normal');
    return aiInput(m, 1, G.trainAI);
  }
  return inp;
}

function tick() {
  const m = G.match;
  let p1 = readInput(input);
  if (G.tutorial) tutorialInputHook(p1);
  const p2 = G.ai ? aiInput(m, 1, G.ai) : dummyInput(m);
  step(m, { p1, p2 });
  if (m.training) { m.p[0].meter = G.tutorial && G.tutorial.step < 7 ? Math.min(m.p[0].meter, 99) : m.p[0].meter; if (!G.tutorial) m.p[0].meter = 100; }
  for (const e of m.events) {
    fxEvent(R, e, m);
    audio.onEvent(e);
    if (e.type === 'round') setTimeout(() => G.match === m && audio.announce(m.round >= 3 && m.wins[0] === m.wins[1] ? 'Final round' : 'Round ' + m.round), 60);
    if (e.type === 'fight') audio.announce('Fight!');
    if (e.type === 'ko') setTimeout(() => audio.announce('K.O.'), 250);
    if (e.type === 'roundEnd' && e.result === 'time') audio.announce('Time');
    if (e.type === 'roundEnd') G.roundEndAt = performance.now();
    if (G.tutorial) tutorialEvent(e);
  }
  m.events.length = 0;
  setSuperReady(input, m.p[0].meter >= 100);
  if (m.training && !G.tutorial) updateInputDisplay(p1);
  if (m.phase === 'matchEnd') {
    G.resultTimer++;
    if (G.resultTimer === 10) showResults();
  }
}

function updateInputDisplay(p) {
  const d = (p.up ? '↑' : '') + (p.down ? '↓' : '') + (p.left ? '←' : '') + (p.right ? '→' : '') || '·';
  const b = ['light', 'heavy', 'special', 'super', 'block'].filter(k => p[k]).map(k => k[0].toUpperCase()).join('');
  const f = G.match.p[0];
  const mv = f.move ? ` · ${f.move.name} (${f.move.startup}/${f.move.active}/${f.move.recovery})` : '';
  $('#inputDisp').textContent = `${d} ${b}${mv}`;
}

// ---------------- results ----------------
function showResults() {
  const m = G.match;
  const won = m.winner === 0, draw = m.winner < 0;
  const p = m.p[0];
  const st = store.get('stats', { wins: 0, losses: 0, clears: {}, bestCombo: 0 });
  if (won) st.wins++; else if (!draw) st.losses++;
  st.bestCombo = Math.max(st.bestCombo || 0, p.stats.maxCombo);
  store.set('stats', st);
  audio.announce(draw ? 'Draw' : won ? 'You win' : 'You lose');
  $('#resTitle').textContent = draw ? 'DRAW' : won ? 'YOU WIN' : 'YOU LOSE';
  $('#resTitle').style.color = draw ? '#fff' : won ? '#ffd23a' : '#ff6a6a';
  const c = $('#resPortrait'); const r = c.getBoundingClientRect();
  const dpr = Math.min(2, devicePixelRatio || 1);
  const winnerDef = (draw ? p : m.p[m.winner]).def;
  requestAnimationFrame(() => {
    const rr = c.getBoundingClientRect(); c.width = rr.width * dpr; c.height = rr.height * dpr;
    const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = ctx.createLinearGradient(0, 0, 0, rr.height); g.addColorStop(0, winnerDef.look.aura); g.addColorStop(1, '#0d0a14');
    ctx.fillStyle = g; ctx.fillRect(0, 0, rr.width, rr.height);
    drawPortrait(ctx, winnerDef, rr.width / 2, rr.height * 0.42, Math.min(rr.height * 0.55, rr.width * 0.55), 1, 0);
  });
  $('#resStats').innerHTML = [
    ['Rounds', `${m.wins[0]} – ${m.wins[1]}`], ['Damage dealt', p.stats.dmg], ['Max combo', p.stats.maxCombo + ' hits'],
    ['Supers / specials', `${p.stats.supers} / ${p.stats.specials}`], ['Throws', p.stats.throws], ['Hits blocked', p.stats.blocks],
  ].map(([a, b]) => `<span>${a}</span><b>${b}</b>`).join('');
  const btns = [];
  const lad = $('#resLadder');
  lad.innerHTML = '';
  if (G.mode === 'arcade' && G.arcade) {
    const a = G.arcade;
    a.stats.dmg += p.stats.dmg; a.stats.maxCombo = Math.max(a.stats.maxCombo, p.stats.maxCombo); a.stats.supers += p.stats.supers;
    if (won) a.idx++;
    lad.innerHTML = a.ladder.map((id, i) => `<span class="${i < a.idx ? 'done' : i === a.idx ? 'cur' : ''}">${i === 4 ? '★ ' : ''}${getFighter(id).name}</span>`).join('');
    if (won && a.idx >= a.ladder.length) {
      st.clears = st.clears || {}; st.clears[a.p1] = true; store.set('stats', st);
      $('#resTitle').textContent = 'CHAMPION!';
      $('#resStats').innerHTML += `<span>Arcade</span><b>Cleared on ${a.base}${a.retries ? ` (${a.retries} ${a.retries === 1 ? 'retry' : 'retries'})` : ''}</b>`;
      btns.push(['primary', 'Menu', 'quit'], ['', 'Play again', 'arcadeAgain']);
    } else if (won) btns.push(['primary', 'Next fight →', 'arcadeNext'], ['ghost', 'Quit', 'quit']);
    else btns.push(['primary', 'Retry', 'arcadeRetry'], ['ghost', 'Quit', 'quit']);
  } else {
    btns.push(['primary', 'Rematch', 'rematch'], ['', 'Characters', 'chars'], ['ghost', 'Menu', 'quit']);
  }
  $('#resBtns').innerHTML = btns.map(([c, t, a]) => `<button class="btn ${c}" data-act="${a}">${t}</button>`).join('');
  setControlsVisible(input, false);
  if (G.mode === 'arcade' && G.arcade && won && G.arcade.idx >= G.arcade.ladder.length) showEnding(p.def);
  else openModal('results');
}

// Arcade ending splash: a short epilogue for the fighter who cleared the ladder, then the results
function showEnding(def) {
  $('#endTitle').textContent = `${def.name} · Ending`;
  $('#endTx').textContent = def.ending || '';
  openModal('ending');
  requestAnimationFrame(() => {
    const c = $('#endArt'); const rr = c.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    c.width = rr.width * dpr; c.height = rr.height * dpr;
    const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = ctx.createLinearGradient(0, 0, rr.width, rr.height);
    g.addColorStop(0, def.look.aura); g.addColorStop(0.6, '#1a1024'); g.addColorStop(1, '#07060c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, rr.width, rr.height);
    ctx.fillStyle = 'rgba(255,240,200,0.85)';
    ctx.beginPath(); ctx.arc(rr.width * 0.72, rr.height * 0.34, Math.min(rr.width, rr.height) * 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    for (let i = 0; i < 9; i++) ctx.fillRect(i * rr.width / 9, rr.height * (0.62 + (i % 3) * 0.05), rr.width / 9 - 4, rr.height);
    drawPortrait(ctx, def, rr.width * 0.34, rr.height * 0.48, Math.min(rr.height * 0.6, rr.width * 0.45), 1, 0);
  });
}

// ---------------- tutorial ----------------
const TUT = [
  { txt: '<b>Move:</b> drag the stick on the left (or A / D) to walk toward the dummy.', dummy: 'stand', check: e => false, walk: true },
  { txt: '<b>Jump:</b> push the stick up or tap <b>▲</b> (W / ↑ on keyboard).', dummy: 'stand', ev: 'jump' },
  { txt: '<b>Combo:</b> get close and tap <b>L</b> three times quickly (J key).', dummy: 'stand', ev: 'combo3' },
  { txt: '<b>Heavy:</b> tap <b>H</b> (K) for a heavy strike. Hold ↓ + H to launch!', dummy: 'stand', ev: 'heavy' },
  { txt: '<b>Special:</b> tap <b>S</b> (L key) for your signature technique.', dummy: 'stand', ev: 'special' },
  { txt: '<b>Block:</b> the dummy will attack. Hold <b>B</b> (O / Shift) or hold away from it.', dummy: 'attack', ev: 'block' },
  { txt: '<b>Throw:</b> the dummy now blocks. Walk in close, hold toward + tap <b>H</b>. Throws beat blocking!', dummy: 'block', ev: 'throw' },
  { txt: '<b>Super:</b> your meter is full. Tap <b>★</b> (I key) to unleash your super!', dummy: 'stand', ev: 'super', meter: true },
  { txt: '<b>You are ready!</b> Meter builds as you hit and get hit. Pause anytime for the move list.', dummy: 'stand', end: true },
];
function startTutorial() {
  openModal('firstRun', false);
  G.mode = 'tutorial';
  G.tutorial = { step: 0, dummy: 'stand', walked: 0, doneT: 0 };
  startFight({ p1: G.sel.p1 || 'kaito', p2: 'kaito', stage: 0, tutorial: true });
  setTut(0);
}
function setTut(i) {
  const t = G.tutorial; t.step = i; t.doneT = 0;
  const s = TUT[i];
  t.dummy = s.dummy;
  $('#tutPg').textContent = `Tutorial · ${Math.min(i + 1, TUT.length)} / ${TUT.length}`;
  $('#tutTx').innerHTML = s.txt;
  $('#tutSkip').textContent = s.end ? 'Finish' : 'Skip';
  if (s.meter) G.match.p[0].meter = 100;
  if (s.end) { store.set('tutorialDone', true); audio.play('select'); }
}
function tutAdvance() {
  const t = G.tutorial;
  if (t.doneT) return;
  t.doneT = 1;
  audio.play('select');
  $('#tutTx').innerHTML = TUT[t.step].txt.replace(/^<b>[^<]*<\/b>/, '<b class="done">✓ Nice!</b>');
  setTimeout(() => { if (G.tutorial === t && t.step < TUT.length - 1) setTut(t.step + 1); }, 900);
}
function tutorialInputHook(p1) {
  const t = G.tutorial; const s = TUT[t.step];
  if (s.walk && (p1.left || p1.right)) { t.walked++; if (t.walked > 25) tutAdvance(); }
}
function tutorialEvent(e) {
  const t = G.tutorial; const s = TUT[t.step];
  if (!s || !s.ev) return;
  const mine = e.side === 0;
  if (s.ev === 'jump' && e.type === 'jump' && mine) tutAdvance();
  if (s.ev === 'combo3' && e.type === 'combo' && mine && e.count >= 3) tutAdvance();
  if (s.ev === 'heavy' && e.type === 'hit' && e.side === 1 && ['H', 'LH'].includes(G.match.p[0].move?.id)) tutAdvance();
  if (s.ev === 'special' && e.type === 'special' && mine) tutAdvance();
  if (s.ev === 'block' && e.type === 'block' && e.side === 0) tutAdvance();
  if (s.ev === 'throw' && e.type === 'throw' && mine) tutAdvance();
  if (s.ev === 'super' && e.type === 'super' && mine) tutAdvance();
}
$('#tutSkip').addEventListener('click', () => {
  store.set('tutorialDone', true);
  G.tutorial = null; G.mode = null;
  setControlsVisible(input, false);
  show('title'); audio.play('uiBack');
});

// ---------------- pause ----------------
function pause(on) {
  if (G.screen !== 'fight' || (G.match && G.match.phase === 'matchEnd' && on)) return;
  G.paused = on;
  openModal('pause', on);
  setControlsVisible(input, !on && (isTouch || input.usingTouch));
  if (on) audio.play('uiBack');
}
$('#pauseBtn').addEventListener('pointerdown', e => { e.preventDefault(); pause(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (G.screen === 'fight' && !G.paused && G.match?.phase !== 'matchEnd') pause(true); input.keys.clear(); } });
window.addEventListener('blur', () => { if (G.screen === 'fight' && !G.paused && G.match?.phase !== 'matchEnd' && !G.tutorial) pause(true); });
$('#dummyBtn').addEventListener('click', () => {
  const modes = ['stand', 'block', 'jump', 'attack', 'cpu'];
  G.training.dummy = modes[(modes.indexOf(G.training.dummy) + 1) % modes.length];
  $('#dummyBtn').textContent = 'Dummy: ' + G.training.dummy[0].toUpperCase() + G.training.dummy.slice(1);
});

function showMoves() {
  // the move list replaces the pause panel rather than stacking on top of it
  if ($('#pause').classList.contains('active')) { G.movesFromPause = true; openModal('pause', false); }
  const id = G.screen === 'select' ? (G.sel.picking === 1 ? G.sel.p1 : G.sel.p2) : (G.match ? G.match.p[0].id : 'kaito');
  const def = getFighter(id);
  $('#mvTitle').textContent = def.name + ' · Moves';
  $('#mvList').innerHTML = moveList(id).map(([n, k]) => `<b>${n}</b><span>${k}</span>`).join('');
  openModal('movesModal');
}

// ---------------- actions ----------------
const ACTIONS = {
  arcade: () => maybeTutorial(() => openSelect('arcade')),
  versus: () => maybeTutorial(() => openSelect('versus')),
  training: () => openSelect('training'),
  tutorial: () => startTutorial(),
  howto: () => openModal('howto'),
  closeHowto: () => openModal('howto', false),
  back: () => { if (G.screen === 'select' && G.sel.picking === 2) { G.sel.picking = 1; refreshSelect(); } else show('title'); audio.play('uiBack'); },
  confirm: () => confirmSelect(),
  randomOpp: () => { const o = ROSTER.filter(r => r.id !== G.sel.p1); G.sel.p2 = o[Math.floor(Math.random() * o.length)].id; refreshSelect(); confirmSelect(); },
  moves: () => showMoves(),
  closeMoves: () => { openModal('movesModal', false); if (G.movesFromPause) { G.movesFromPause = false; if (G.paused) openModal('pause'); } },
  endingDone: () => { openModal('ending', false); openModal('results'); },
  resume: () => pause(false),
  restart: () => { openModal('pause', false); if (G.tutorial) startTutorial(); else startFight(G.last); },
  quit: () => { G.movesFromPause = false; $$('.modal').forEach(m => m.classList.remove('active')); G.paused = false; G.tutorial = null; G.arcade = null; G.match = null; audio.stopMusic(); show('title'); },
  mute2: () => { audio.setMuted(!audio.isMuted()); syncAudioBtns(); },
  hitbox: () => { G.hitboxes = !G.hitboxes; $('#hitboxBtn').textContent = 'Hitboxes: ' + (G.hitboxes ? 'on' : 'off'); },
  rematch: () => { openModal('results', false); startFight(G.last); },
  chars: () => { openModal('results', false); G.match = null; openSelect(G.mode === 'arcade' ? 'arcade' : 'versus'); },
  arcadeNext: () => { openModal('results', false); arcadeNext(); },
  arcadeRetry: () => { openModal('results', false); G.arcade.retries++; arcadeNext(); },
  arcadeAgain: () => { openModal('results', false); openSelect('arcade'); },
  startTut: () => startTutorial(),
  skipTut: () => { store.set('tutorialDone', true); openModal('firstRun', false); const f = G.pendingAfterTut; G.pendingAfterTut = null; f && f(); },
};
function maybeTutorial(fn) {
  if (store.get('tutorialDone', false)) return fn();
  G.pendingAfterTut = fn;
  openModal('firstRun');
}
document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-act]');
  if (!b) return;
  audio.unlockAudio();
  const a = ACTIONS[b.dataset.act];
  if (a) { if (!['back', 'confirm'].includes(b.dataset.act)) audio.play('ui'); a(); }
});
// Make every pointerdown on a button feel immediate
document.addEventListener('pointerdown', e => { audio.unlockAudio(); const b = e.target.closest?.('.btn,.card'); if (b) { b.classList.add('pressed'); setTimeout(() => b.classList.remove('pressed'), 120); } });

// ---------------- keyboard menu navigation ----------------
function focusables() {
  const modal = modalOpen();
  const root = modal || $('.screen.active');
  if (!root || G.screen === 'fight' && !modal) return [];
  return [...root.querySelectorAll('button')].filter(b => b.offsetParent !== null && !b.disabled);
}
let kf = null;
function clearKFocus() { if (kf) kf.classList.remove('kfocus'); kf = null; }
function setKFocus(el) { clearKFocus(); kf = el; if (el) { el.classList.add('kfocus'); el.scrollIntoView?.({ block: 'nearest' }); } }
function moveFocus(dx, dy) {
  const els = focusables(); if (!els.length) return;
  if (!kf || !els.includes(kf)) {
    const pref = els.find(b => b.classList.contains('sel')) || els.find(b => b.classList.contains('primary')) || els[0];
    return setKFocus(pref);
  }
  const r0 = kf.getBoundingClientRect(); const c0 = [r0.left + r0.width / 2, r0.top + r0.height / 2];
  let best = null, bd = 1e9;
  for (const el of els.filter(b => b !== kf)) {
    const r = el.getBoundingClientRect(); const c = [r.left + r.width / 2, r.top + r.height / 2];
    const vx = c[0] - c0[0], vy = c[1] - c0[1];
    const along = vx * dx + vy * dy;
    const d = along + Math.abs(vx * dy - vy * dx) * 2.2;
    if (along > 4 && d < bd) { bd = d; best = el; }
  }
  if (best) { setKFocus(best); audio.play('ui'); if (best.classList.contains('card')) pickCard(best.dataset.id); }
}
window.addEventListener('keydown', e => {
  audio.unlockAudio();
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (G.screen === 'fight' && !modalOpen()) { pause(true); return; }
    const m = modalOpen();
    if (m) { const back = m.dataset.back; if (back && ACTIONS[back]) ACTIONS[back](); return; }
    if (G.screen === 'select') ACTIONS.back();
    return;
  }
  if (G.screen === 'vs' && ['Enter', 'Space'].includes(e.code)) { clearTimeout(vsTimer); startFight(vsData); return; }
  if (G.screen === 'fight' && !modalOpen()) { trySkipOutro(); return; }
  const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] };
  if (dirs[e.code]) { e.preventDefault(); moveFocus(...dirs[e.code]); return; }
  if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyJ') {
    e.preventDefault();
    if (!kf) { moveFocus(0, 1); if (!kf) return; }
    if (kf.classList.contains('card') && G.screen === 'select') { pickCard(kf.dataset.id); confirmSelect(); return; }
    kf.click();
  }
});

// Tap or press any key during the final K.O. outro to jump straight to the results.
function trySkipOutro() {
  const m = G.match;
  if (!m || G.paused || modalOpen() || performance.now() - (G.roundEndAt || 0) < 600) return;
  if (m.phase === 'roundEnd' && m.phaseTotal < 170 && m.phaseTimer > 1) { m.slowmo = 0; m.hitstop = 0; m.phaseTimer = 1; }
  else if (m.phase === 'matchEnd' && G.resultTimer < 9) G.resultTimer = 9;
}
document.addEventListener('pointerdown', () => { if (G.screen === 'fight') trySkipOutro(); }, true);

// Adaptive render resolution. Decisions use the MEDIAN frame time of a rolling ~1.5 s window, so isolated long frames
// (GC, a tab hiccup, a 150 ms stall) never move it: at least half of the recent frames must be slow. Step back up
// after ~3 s of good frames. A failed step-up blocks that scale for 10 s only, so the scale always recovers to the cap.
// A value is persisted only after it has held for 10 s, so transient stalls are never remembered across sessions.
const ADAPT_WIN = 90, ADAPT_EVERY = 12;
function adapt(dt) {
  const A = adapt;
  if (A.skip > 0) { A.skip--; return; }
  const w = A.win;
  w.push(dt); if (w.length > ADAPT_WIN) w.shift();
  A.since += dt;
  if (A.since > 10000 && A.saved !== R.scale) { store.set('renderScale', R.scale); A.saved = R.scale; }
  if (++A.n < ADAPT_EVERY || w.length < 24) return;
  A.n = 0;
  const sorted = [...w].sort((x, y) => x - y);
  const med = sorted[sorted.length >> 1];
  const now = performance.now();
  if (now > A.failedUntil) A.failed = 99;
  const change = next => { setRenderScale(R, next); A.since = 0; A.good = 0; A.skip = 10; w.length = 0; };
  if (med > 20 && R.scale > SCALE_MIN) {
    A.failed = R.scale; A.failedUntil = now + 10000;
    change(Math.max(SCALE_MIN, Math.min(R.scale - 0.25, Math.floor(R.scale * Math.sqrt(17 / med) * 4) / 4)));
  } else if (med < 17.6) {
    const up = R.scale + 0.25;
    if (++A.good >= 15 && up <= R.cap && up < A.failed) change(up);
  } else A.good = 0;
}
adapt.win = []; adapt.good = 0; adapt.n = 0; adapt.failed = 99; adapt.failedUntil = 0; adapt.skip = 0;
adapt.since = 0; adapt.saved = null;

const tutBoxEl = $('#tutBox');
// ---------------- main loop ----------------
const STEP_MS = 1000 / FPS;
let last = performance.now();
G.acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = now - last; last = now;
  if (dt > 100) dt = 100; // clamp after tab switch / hitch
  G.frameTimes.push(dt); if (G.frameTimes.length > 60) G.frameTimes.shift();
  G.fps = 1000 / (G.frameTimes.reduce((a, b) => a + b, 0) / G.frameTimes.length);
  if (G.screen === 'fight' && G.match) {
    if (!G.paused) {
      G.acc += dt * G.speed;
      let n = 0;
      while (G.acc >= STEP_MS && n++ < 8) { tick(); G.acc -= STEP_MS; }
      if (n >= 8) G.acc = 0;
    }
    if (!G.paused) adapt(dt);
    if (G.tutorial) tutBoxEl.classList.toggle('hideFx', G.match.superFreeze > 0);
    const landscapeTouch = (isTouch || input.usingTouch) && !document.body.classList.contains('portrait');
    render(R, G.match, {
      hitboxes: G.hitboxes, frozen: G.paused, safeTop: G.safe.t, safeLeft: G.safe.l, safeRight: G.safe.r,
      training: G.match.training && !G.tutorial, padRight: landscapeTouch ? 250 : 0,
    });
  } else if (G.screen === 'select' || G.screen === 'title') {
    // idle: nothing to draw on the game canvas
  }
}

// ---------------- test hooks ----------------
window.__game = {
  get state() { return { screen: G.screen, mode: G.mode, paused: G.paused, fps: Math.round(G.fps), tutorialStep: G.tutorial?.step ?? null }; },
  get match() { return G.match; },
  G, R, input,
  start(opts = {}) { startFight({ p1: 'kaito', p2: 'sora', stage: 0, level: 'normal', ...opts }); return G.match; },
  setSpeed(s) { G.speed = s; },
  fillMeter(side = 0) { if (G.match) G.match.p[side].meter = 100; },
  setHp(side, hp) { if (G.match) G.match.p[side].hp = hp; },
  skipIntro() { if (G.match) { G.match.phase = 'fight'; G.match.phaseTimer = 0; } },
  roster: ROSTER.map(r => r.id),
};

// ---------------- boot ----------------
R.scale = +store.get('renderScale', 0) || 0;
layout();
syncAudioBtns();
show('title');
requestAnimationFrame(frame);
if (!isTouch) setControlsVisible(input, false);
input.onAny = () => audio.unlockAudio();
