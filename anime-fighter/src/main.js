// App shell: menus, modes and the main loop. The simulation runs at a fixed 60 Hz; the 3D scene and HUD read from it.
import { createMatch, step, emptyInput, moveList, EX_COST, BURST_COST, hurtBox } from './sim.js';
import { ROSTER, BOSS, OLD_IDS, getFighter } from './roster.js';
import { createAI, aiInput } from './ai.js';
import { createInput, readInput, readInput2, setControlsVisible, setStar, pollPads } from './input.js';
import { TRIALS } from './trials.js';
import { hud } from './hud.js';
import * as audio from './audio.js';
import { Scene } from './gfx/scene.js';
import { STAGES } from './gfx/stages.js';
import { PALETTES, PAL_NAMES } from './gfx/model.js';
import { B } from './gfx/rig.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const store = { get(k, d) { try { const v = localStorage.getItem('acc.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('acc.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } } };
const now = id => { const n = OLD_IDS[id] || id; return ROSTER.some(r => r.id === n) ? n : ''; };
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const LV = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };

// ---------- saved progress ----------
const save = Object.assign({ wins: 0, losses: 0, clears: {}, bestCombo: 0, survival: 0, times: {}, trials: {}, ease: 0, slump: 0 }, store.get('stats', {}));
save.clears = Object.fromEntries(Object.entries(save.clears || {}).map(([k, v]) => [now(k), v]).filter(([k]) => k));
const keep = () => store.set('stats', save);
const trialsDone = id => (save.trials[id] || []).length;
const unlocked = (id, p) => p < 2 || (p === 2 ? trialsDone(id) >= TRIALS[id].length || save.survival >= 5 : !!save.clears[id]);
const LOCK = [null, null, id => `Finish all of ${getFighter(id).name}'s trials, or win 5 in Survival`, id => `Clear Story with ${getFighter(id).name}`];

const opt = Object.assign({ quality: 'auto', shake: true, flash: true, vibrate: true, numbers: true, adapt: true, size: 1, opacity: 0.8, lefty: false }, store.get('opt', {}));
const G = { screen: 'boot', mode: 'attract', m: null, ai: [null, null], paused: false, speed: 1, sel: null, run: null, coach: null, dummy: store.get('dummy', 'stand'), boxes: false, view: {}, acc: 0, last: 0, t: 0, ticks: 0, fps: 60, slow: 0, spin: 0 };

let scene; try { scene = new Scene($('#game'), 'medium'); } catch (e) { if (String(e.message) !== 'webgl2') console.error(e); $('#boot').classList.remove('active'); $('#nogl').hidden = false; throw e; }
const input = createInput(document.body);

// ---------- layout ----------
const portrait = () => innerHeight > innerWidth * 1.05;
function layout() { document.body.classList.toggle('portrait', portrait()); scene.resize(innerWidth, innerHeight); const o = $('#overlay'); o.width = innerWidth; o.height = innerHeight; }
addEventListener('resize', layout); addEventListener('orientationchange', () => setTimeout(layout, 150));
function applyOpt() {
  const q = opt.quality === 'auto' ? (isTouch ? 'medium' : 'high') : opt.quality; if (scene.qn !== q) { scene.setQuality(q); scene.scale = 1; } scene.reduce.motion = !opt.shake || matchMedia('(prefers-reduced-motion: reduce)').matches; scene.reduce.flash = !opt.flash; hud.numbers = opt.numbers; input.vibrate = opt.vibrate;
  const r = document.documentElement.style; document.body.style.setProperty('--bs', opt.size * (portrait() ? 0.92 : innerWidth < 760 ? 0.86 : 1)); r.setProperty('--bo', opt.opacity); document.body.classList.toggle('lefty', opt.lefty); store.set('opt', opt); $('#muteBtn').classList.toggle('muted', audio.isMuted());
}

// ---------- screens ----------
function show(id) { G.screen = id; $$('.screen').forEach(s => s.classList.toggle('active', s.id === id)); const f = id === 'fight'; hud.show(f); document.body.classList.toggle('fight', f); document.body.classList.toggle('lesson', f && !!G.coach); const tc = f && (isTouch || input.usingTouch) && (!input.two || input.padCount < 2); setControlsVisible(input, tc); scene.cam.touch = tc && !opt.lefty; document.body.classList.toggle('touching', tc); input.enabled = f; focusAt(-1); if (id === 'title') titleText(); }
function modal(id, on = true) { $('#' + id).classList.toggle('active', on); focusAt(-1); }
const topModal = () => $$('.modal.active').pop();
function toast(t) { const e = $('#toast'); e.textContent = t; e.style.display = 'block'; clearTimeout(e._t); e._t = setTimeout(() => { e.style.display = 'none'; }, 2600); }
const mmss = f => `${Math.floor(f / 3600)}:${String(Math.floor(f / 60) % 60).padStart(2, '0')}.${Math.floor(f % 60 / 6)}`;
function titleText() { const n = Object.keys(save.clears).length; $('#titleMeta').textContent = save.wins + save.losses ? `Story cleared with ${n} of ${ROSTER.length}. Best combo ${save.bestCombo}. ${save.wins} wins, ${save.losses} losses.` : isTouch ? 'Turn your phone sideways for the widest view.' : 'Arrow keys and Enter work in every menu.'; if (save.survival) $('#mSurv').textContent = `Best run: ${save.survival}`; const bt = Object.keys(LV).reverse().find(k => save.times[k]); if (bt) $('#mTime').textContent = `Best on ${LV[bt]}: ${mmss(save.times[bt])}`; const t = ROSTER.reduce((a, r) => a + trialsDone(r.id), 0); if (t) $('#mTrial').textContent = `${t} of ${ROSTER.reduce((a, r) => a + TRIALS[r.id].length, 0)} landed`; }

// ---------- portraits, rendered from the 3D models ----------
const faces = {}; const faceKey = (id, p = 0) => id + p;
function drawFace(id, pal = 0) {
  const k = faceKey(id, pal); if (faces[k]) return faces[k]; const old = scene.actors, cam = { ...scene.cam }; scene.actors = []; scene.setFighters([[id, pal]]); const m = createMatch({ p1: id }); m.phase = 'fight'; m.p[0].x = 800; const a = scene.actors[0]; const big = ['moss', 'gantry', 'lumen', 'ashgar'].includes(id); const y = a.rig.rest[B.head][1] + (big ? 0.13 : 0.08); const c = PALETTES[id][pal].a; const bg = [1, 3, 5].map(i => (parseInt(c.slice(i, i + 2), 16) / 255) ** 2 * 0.35);
  scene.render(m, 1, 0, { snap: true, bare: bg, turn: [0.95], shot: scene.cam.shot([0.03, y, 0], 0, 0.02, big ? 0.92 : 0.66, 20) }); scene.render(m, 1, 0.001, { snap: true, bare: bg, turn: [0.95], shot: scene.cam.shot([a.at(B.head)[0], y, 0], 0, 0.02, big ? 0.92 : 0.66, 20) });
  const cv = document.createElement('canvas'); cv.width = cv.height = 192; const s = Math.min(scene.w, scene.h); cv.getContext('2d').drawImage(scene.canvas, (scene.w - s) / 2, (scene.h - s) / 2, s, s, 0, 0, 192, 192); scene.actors.forEach(q => q.free()); scene.actors = old; for (const q of ['eye', 'at', 'fov', 'roll', 'mode', 'fx', 'fd']) scene.cam[q] = cam[q]; return (faces[k] = cv);
}

// ---------- starting a fight ----------
function begin(o) {
  const c = G.cfg = { stage: 0, pals: [0, 0], rounds: 2, level: 'normal', two: false, training: false, boss: false, time: 99, ...o };
  if (c.p1 === c.p2 && c.pals[0] === c.pals[1]) c.pals = [c.pals[0], c.pals[0] ? 0 : 1];
  G.m = createMatch({ p1: c.p1, p2: c.p2, stage: c.stage, seed: (Math.random() * 1e9) | 0, roundsToWin: c.rounds, training: c.training, boss: c.boss, time: c.time, pals: c.pals, hp: c.hp, meter: c.meter });
  scene.setStage(c.stage); scene.setFighters([[c.p1, c.pals[0]], [c.p2, c.pals[1]]]); scene.actors.forEach(a => { a.x1 = a.y1 = undefined; a.ghosts = []; }); G.ai = [c.level1 ? createAI(c.level1) : null, c.two ? null : createAI(c.level, { ease: opt.adapt && ['story', 'versus'].includes(G.mode) ? save.ease : 0 })]; input.two = c.two; G.acc = 0; G.done = false; G.paused = false; G.view = {}; G.adv = null; G.track = [];
}
function fight(o) { begin(o); if (o.two) toast(isTouch && input.padCount === 1 ? 'Player 1 uses the touch buttons, player 2 the gamepad' : 'Player 1: WASD, F G H R T. Player 2: arrows, J K L I O. Pause to see moves.'); hud.setup(G.m, [drawFace(o.p1, G.cfg.pals[0]), drawFace(o.p2, G.cfg.pals[1])], G.cfg.boss ? [null, 'ASHGAR, UNBOUND'] : null); audio.startMusic(STAGES[G.cfg.stage].music); audio.setHeat(0); show('fight'); versus(o); if (G.cfg.training || G.coach) { G.m.phase = 'fight'; } }
// versus card: holds the fight for a moment while both names are up; any press skips it
function versus(o) {
  const v = $('#vs'); clearTimeout(G.vsT); G.hold = false; v.classList.remove('active'); if (o.novs || G.coach || G.cfg.training || !['versus', 'two', 'story'].includes(G.mode)) return;
  G.m.p.forEach((f, i) => { const s = v.children[i], c = s.querySelector('canvas'); s.style.setProperty('--c', PALETTES[f.def.id][G.cfg.pals[i]].a); const g = c.getContext('2d'); g.clearRect(0, 0, 192, 192); g.save(); if (i) { g.translate(192, 0); g.scale(-1, 1); } g.drawImage(drawFace(f.def.id, G.cfg.pals[i]), 0, 0); g.restore(); s.querySelector('b').textContent = nice(f.def.name); s.querySelector('span').textContent = G.cfg.boss && i ? 'Unbound' : f.def.title; });
  $('#vsStage').textContent = STAGES[G.cfg.stage].name; v.classList.add('active'); G.hold = true; audio.play('gong'); G.vsT = setTimeout(endVersus, 1700);
}
function endVersus() { if (!G.hold) return; clearTimeout(G.vsT); G.hold = false; $('#vs').classList.remove('active'); }
addEventListener('pointerdown', endVersus); addEventListener('keydown', endVersus);
function attract() { const a = ROSTER[Math.floor(Math.random() * 10)], b = ROSTER.filter(r => r !== a)[Math.floor(Math.random() * 9)]; begin({ p1: a.id, p2: b.id, stage: Math.random() < 0.5 ? a.home : b.home, level1: 'hard', level: 'hard', rounds: 1, pals: [Math.random() < 0.3 ? 1 : 0, Math.random() < 0.3 ? 1 : 0] }); G.mode = 'attract'; G.m.phase = 'fight'; G.view = {}; }
function toTitle() { endVersus(); G.run = null; G.coach = null; $$('.modal.active').forEach(m => m.classList.remove('active')); input.two = false; attract(); show('title'); audio.startMusic('title'); audio.setHeat(0); }

// ---------- character select ----------
const MODES = { story: ['Story', 1], versus: ['Versus', 2], two: ['Two players', 2], survival: ['Survival', 1], time: ['Time attack', 1], trials: ['Trials', 1], training: ['Training', 2] };
function openSelect(mode) { G.mode = mode; G.coach = null; const last = now(store.get('lastP1', 'juno')) || 'juno'; G.sel = { step: 0, ids: [last, now(store.get('lastP2', 'orrel')) || 'orrel'], pals: [0, 0], stage: -1, level: store.get('difficulty', 'normal') }; buildGrid(); pickView(); show('select'); audio.startMusic('title'); }
function buildGrid() { const g = $('#grid'); g.innerHTML = ''; for (const d of ROSTER) { const b = document.createElement('button'); b.className = 'fc'; b.dataset.id = d.id; b.style.setProperty('--c', PALETTES[d.id][0].a); b.setAttribute('aria-label', `${d.name}, ${d.title}`); const c = document.createElement('canvas'); c.width = c.height = 192; if (faces[d.id + 0]) c.getContext('2d').drawImage(faces[d.id + 0], 0, 0); b.append(c); const n = document.createElement('span'); n.textContent = d.name[0] + d.name.slice(1).toLowerCase(); b.append(n); if (save.clears[d.id]) { const s = document.createElement('i'); s.className = 'st'; s.title = 'Story cleared'; b.append(s); } b.addEventListener('click', () => { const s = G.sel; if (s.ids[s.step] === d.id) confirmPick(); else { audio.play('ui'); s.ids[s.step] = d.id; s.pals[s.step] = 0; pickView(); } }); g.append(b); } }
const nice = n => n === 'GANTRY' ? n : n[0] + n.slice(1).toLowerCase();
function pickView() {
  const s = G.sel, id = s.ids[s.step], d = getFighter(id), pal = s.pals[s.step]; const two = MODES[G.mode][1] === 2;
  $('#selTitle').textContent = !two ? `${MODES[G.mode][0]}: choose your fighter` : s.step === 0 ? (G.mode === 'two' ? 'Player 1, choose' : 'Choose your fighter') : G.mode === 'two' ? 'Player 2, choose' : 'Choose your opponent';
  $('#iStyle').textContent = d.style; $('#iName').textContent = nice(d.name); $('#iTitle').textContent = d.title; $('#iBlurb').textContent = d.blurb;
  const st = d.stats, mv = createMatch({ p1: id }).p[0].moves, reach = mv.H.box.x + mv.H.box.w; $('#iBars').innerHTML = [['Health', (st.hp - 820) / 2.9], ['Speed', (st.speed - 0.78) * 240], ['Power', (mv.H.dmg - 55) * 1.6], ['Reach', (reach - 80) / 1.1]].map(([n, v]) => `<div>${n}<i style="--v:${Math.round(Math.max(12, Math.min(100, v)))}"></i></div>`).join('');
  $('#iPals').innerHTML = PALETTES[id].map((p, i) => `<button data-pal="${i}" class="${i === pal ? 'on' : ''} ${unlocked(id, i) ? '' : 'lock'}" aria-label="${PAL_NAMES[i]}${unlocked(id, i) ? '' : ', locked'}" style="background:linear-gradient(100deg,${p.a} 0 45%,${p.b} 45% 70%,${p.c} 70%)"></button>`).join('');
  $$('#grid .fc').forEach(c => { c.classList.toggle('on', c.dataset.id === id); c.classList.toggle('p1', s.step === 1 && c.dataset.id === s.ids[0]); });
  const o = []; if (['story', 'versus', 'survival', 'time'].includes(G.mode)) o.push(`<button class="chip" data-act="level"><small>Difficulty</small>${LV[s.level]}</button>`); if (two) o.push(`<button class="chip" data-act="stage"><small>Arena</small>${s.stage < 0 ? "Opponent's home" : STAGES[s.stage].name}</button>`); if (G.mode === 'trials') o.push(`<span class="chip"><small>Trials landed</small>${trialsDone(id)} of ${TRIALS[id].length}</span>`); $('#selOpts').innerHTML = o.join('');
  $('#confirmBtn b').textContent = two && s.step === 0 ? 'Next' : 'Fight';
  const m = createMatch({ p1: id, p2: id }); m.phase = 'select'; m.events.length = 0; m.p[0].x = 800; G.m = m; G.ai = [null, null]; scene.setStage(s.stage >= 0 ? s.stage : d.home); scene.setFighters([[id, pal]]); scene.actors[0].x1 = undefined; G.spin = 0.95; G.view = { select: true };
}
function confirmPick() {
  const s = G.sel; if (G.locking) return; if (!unlocked(s.ids[s.step], s.pals[s.step])) { toast(LOCK[s.pals[s.step]](s.ids[s.step])); return; }
  audio.play('select'); audio.speak(getFighter(s.ids[s.step]), 'win'); const f = G.m.p[0]; f.state = 'victory'; f.anim = 0; G.locking = true;
  setTimeout(() => { G.locking = false; if (G.screen !== 'select') return; if (MODES[G.mode][1] === 2 && s.step === 0) { s.step = 1; pickView(); return; } store.set('lastP1', s.ids[0]); if (s.step) store.set('lastP2', s.ids[1]); store.set('difficulty', s.level); launch(); }, 620);
}
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const home = s => (s.stage >= 0 ? s.stage : getFighter(s.ids[1]).home);
function launch() {
  const s = G.sel, me = s.ids[0], pal = s.pals[0]; const foes = shuffle(ROSTER.filter(r => r.id !== me && r.id !== BOSS).map(r => r.id));
  if (G.mode === 'versus' || G.mode === 'two') fight({ p1: me, p2: s.ids[1], pals: s.pals.slice(), stage: home(s), level: s.level, two: G.mode === 'two' });
  else if (G.mode === 'training') { fight({ p1: me, p2: s.ids[1], pals: s.pals.slice(), stage: home(s), training: true, level: 'normal' }); }
  else if (G.mode === 'story') { const lv = { easy: ['easy', 'easy', 'easy', 'easy', 'normal', 'normal'], normal: ['easy', 'normal', 'normal', 'normal', 'hard', 'hard'], hard: ['normal', 'hard', 'hard', 'hard', 'hard', 'boss'] }[s.level]; G.run = { me, pal, foes: [...foes.slice(0, 5), BOSS], lv, i: 0, frames: 0, retries: 0 }; storyFight(); }
  else if (G.mode === 'survival') { G.run = { me, pal, foes, n: 0, hp: null, meter: 0, level: s.level }; survivalFight(); }
  else if (G.mode === 'time') { G.run = { me, pal, foes, i: 0, frames: 0, level: s.level }; timeFight(); }
  else if (G.mode === 'trials') startTrials(me, pal);
}

// ---------- modes ----------
function storyFight() { const r = G.run, foe = r.foes[r.i], d = getFighter(foe), a = getFighter(r.me); const boss = foe === BOSS; begin({ p1: r.me, p2: foe, pals: [r.pal, foe === r.me ? (r.pal ? 0 : 1) : 0], stage: d.home, level: r.lv[r.i], boss }); talk([[1, d.before[r.i % 3]], [0, a.before[(r.i + 1) % 3]]], () => fight(G.cfg)); }
function talk(lines, then) { const f = G.m; f.phase = 'talk'; f.events.length = 0; hud.show(false); let k = 0; const line = () => { const [i, t] = lines[k]; const d = f.p[i].def; $('#dWho').textContent = nice(d.name); $('#dLine').textContent = t; $('#dialogue small').textContent = isTouch ? 'Tap to continue' : 'Click or press Enter'; $('#dialogue').classList.toggle('right', i === 1); G.view = { talk: i }; audio.speak(d, i ? 'heavy' : 'attack'); }; G.next = () => { audio.play('ui'); if (++k < lines.length) line(); else { G.next = null; then(); } }; show('dialogue'); audio.startMusic(STAGES[G.cfg.stage].music); line(); }
function survivalFight() { const r = G.run, foe = r.foes[r.n % r.foes.length]; fight({ p1: r.me, p2: foe, pals: [r.pal, r.n >= r.foes.length ? 1 : 0], stage: getFighter(foe).home, rounds: 1, level: ['easy', 'normal', 'hard', 'boss'][[[4, 10, 18], [2, 6, 11], [0, 2, 7]][['easy', 'normal', 'hard'].indexOf(r.level)].filter(x => r.n >= x).length], hp: [r.hp, null], meter: [r.meter, 0] }); hud.sub(`Foe ${r.n + 1}`); }
function timeFight() { const r = G.run, foe = r.foes[r.i]; fight({ p1: r.me, p2: foe, pals: [r.pal, 0], stage: getFighter(foe).home, rounds: 1, level: r.level }); if (r.i) G.m.phaseTimer = 50; }

const KEYN = isTouch ? { light: 'L', heavy: 'H', special: 'S', super: '★', block: 'B', up: '▲', down: 'Down', fwd: 'Forward' } : { light: 'J', heavy: 'K', special: 'L', super: 'I', block: 'O', up: 'W', down: 'S', fwd: 'Forward' };
const STEPN = { L1: 'light', L2: 'light', L3: 'light', CL: 'down+light', H: 'heavy', LH: 'down+heavy', JL: 'light', JH: 'heavy', S: 'special', S2: 'down+special', S3: 'fwd+special', JS: 'special', J: 'up', X: 'super' };
const keyOf = s => STEPN[s].split('+').map(k => KEYN[k]).join(' + ');
function startTrials(id, pal) { const list = TRIALS[id].map(t => t.split(' ')); const done = new Set(save.trials[id] || []); let i = Math.max(0, list.findIndex((_, k) => !done.has(k))); const load = () => { const q = list[i]; G.track = []; const f = G.m.p[0]; f.meter = q.includes('X') ? 100 : 0; G.m.p[0].x = 720; G.m.p[1].x = 800; };
  G.coach = { kind: 'trial', tick() { const q = list[i], need = q.filter(x => x !== 'J'); const f = G.m.p[0]; if (q.includes('X') && f.meter < 100 && f.state === 'idle' && G.m.p[1].combo === 0) f.meter = 100; const hit = G.track; let k = 0; while (k < need.length && hit[k] === need[k]) k++; let c = 0; const seq = q.map(x => { const o = x === 'J' ? c < k || (c === k && f.y > 0 && k > 0) : c < k; if (x !== 'J') c++; return `<i class="${o ? 'ok' : ''}">${keyOf(x)}</i>`; }).join(''); hud.coach(`Trial ${i + 1} of ${list.length}${done.has(i) ? ' (landed)' : ''}<div class="seq">${seq}</div>`, k === need.length); if (k === need.length && !this.wait) { this.wait = 70; audio.play('unlock'); hud.call(0, 'Landed!'); if (!done.has(i)) { done.add(i); save.trials[id] = [...done]; keep(); if (done.size === list.length) toast(`${nice(getFighter(id).name)}'s Eclipse colours unlocked`); } } if (this.wait && --this.wait === 0) { i = (i + 1) % list.length; load(); } }, skip(d) { i = (i + d + list.length) % list.length; load(); } };
  fight({ p1: id, p2: id === 'orrel' ? 'juno' : 'orrel', pals: [pal, 0], stage: getFighter(id).home, training: true }); G.dummyNow = 'stand'; load(); }

// tutorial: each step watches the match until the player has done it
function startTutorial() {
  G.mode = 'tutorial'; let i = 0, n = 0, wait = 0, start = 0; const ev = (t, side) => G.evs.some(e => e.type === t && (side === undefined || e.side === side)); const me = () => G.m.p[0]; const K = KEYN; const move = isTouch ? 'the stick' : 'A and D, or the arrow keys';
  const S = [
    [`Move with ${move}.`, 'Walk back and forth. Keep going toward a distant foe and you break into a run.', 'stand', () => { if (me().state === 'walk') n++; return n > 40; }],
    [`Jump with ${isTouch ? '▲, or push the stick up' : 'W'}.`, 'Attacks in the air must be blocked standing.', 'stand', () => ev('jump', 0)],
    [`${K.light}, ${K.light}, ${K.light} is a quick chain.`, 'Get close and land all three.', 'stand', () => ['L1', 'L2', 'L3'].every(x => G.track.includes(x))],
    [`${K.heavy} hits hard. ${K.down} + ${K.heavy} launches.`, `After a launch, jump with ${K.up} and keep hitting.`, 'stand', () => G.track.includes('LH')],
    [`${K.special} is a special move.`, 'Try it alone, with Forward, with Down, and in the air. Each is different.', 'stand', () => { if (ev('special', 0)) n++; return n >= 2; }],
    [`Hold ${K.block} to block.`, 'The guard bar under your health breaks if you only block. Block three hits.', 'attack', () => { if (ev('block', 0)) n++; return n >= 3; }],
    [`Tap ${K.block} just before a hit lands.`, 'Bram swings half a second after "Ready". A perfect guard stuns the attacker.', 'timed', () => ev('perfect', 0)],
    [`Forward + ${K.heavy} up close throws.`, 'Throws beat blocking. Press heavy to break one.', 'block', () => ev('throw', 0)],
    [`${K.super} with part of a meter is an EX move.`, 'It costs a third of your meter and hits much harder.', 'stand', () => ev('ex', 0), () => { me().meter = 60; }],
    [`${K.super} while being hit is a Burst.`, 'It throws the attacker off. Once per round, for half a meter.', 'combo', () => ev('burst', 0), () => { me().meter = 70; me().burstUsed = false; }],
    [`Full meter? ${K.super} is your super.`, 'Finish the lesson in style.', 'stand', () => ev('super', 0), () => { me().meter = 100; }],
  ];
  const enter = () => { n = 0; G.track = []; start = G.ticks; G.dummyNow = S[i][2]; S[i][4]?.(); };
  G.coach = { kind: 'lesson', tick() { const s = S[i]; hud.coach(`${s[0]}<small>${s[1]}</small>`, wait > 0); if (s[4] && !wait && G.ticks % 45 === 0 && ['idle', 'walk'].includes(me().state)) s[4](); if (wait) { if (--wait === 0) { if (++i >= S.length) { store.set('tutorialDone', true); finishLesson(); return; } enter(); } return; } if (G.ticks - start > 20 && s[3]()) { wait = i === S.length - 1 ? 170 : 55; audio.play('unlock'); hud.call(0, 'Nice!'); } }, skip(d) { i = Math.max(0, Math.min(S.length - 1, i + d)); wait = 0; enter(); } };
  fight({ p1: 'juno', p2: 'bram', stage: 0, training: true }); enter();
}
function finishLesson() { G.coach = null; results({ kick: 'Lesson complete', title: 'Ready', quote: 'That is everything. The rest is practice.', stats: [], acts: [['Start Story', () => openSelect('story')], ['Trials', () => openSelect('trials')], ['Title', toTitle]] }); }

function dummy(kind, m) {
  const i = emptyInput(), f = m.p[1], o = m.p[0], away = f.x > o.x ? 'right' : 'left', to = away === 'right' ? 'left' : 'right', d = Math.abs(f.x - o.x);
  if (kind === 'crouch') i.down = true; else if (kind === 'jump') i.up = f.y <= 0; else if (kind === 'block') i[o.state === 'attack' || m.projectiles.length ? 'block' : 'none'] = true; else if (kind === 'low') { i.down = true; i.block = true; }
  else if (kind === 'timed') { const k = G.ticks % 110; if (d > 100) i[to] = true; else { if (k === 60) { hud.call(1, 'Ready'); audio.play('count'); } if (k === 90) i.heavy = true; } }
  else if (kind === 'attack') { if (d > 120) i[to] = true; else if (G.ticks % 75 === 0) i.light = true; } else if (kind === 'combo') { if (d > 95) i[to] = true; else if (G.ticks % 90 < 40) i.light = G.ticks % 5 === 0; }
  return i;
}

// ---------- end of match ----------
function matchOver() {
  G.done = true; const m = G.m, w = m.winner, a = m.p[0], b = m.p[1]; if (G.mode === 'attract') { attract(); return; }
  const st = a.stats; save.bestCombo = Math.max(save.bestCombo, st.maxCombo); const won = w === 0; const two = G.mode === 'two'; if (!two) { save[won ? 'wins' : 'losses']++; }
  // losing twice in a row makes the next opponent a little easier; winning brings them back up (Story and Versus only)
  let eased = false; if (G.mode === 'story' || G.mode === 'versus') { const e = save.ease; if (won) { save.slump = 0; save.ease = Math.max(0, e - 0.34); } else if (w === 1 && ++save.slump >= 2) { save.ease = Math.min(1, e + 0.34); eased = opt.adapt && G.cfg.level !== 'easy' && save.ease > e; } }
   keep(); audio.play(won || two ? 'win' : 'lose'); if (w >= 0) audio.speak(m.p[w].def, 'win');
  const quote = w >= 0 ? m.p[w].def.win[Math.floor(Math.random() * 2)] : 'Neither of them is getting up.'; const base = [['Longest combo', st.maxCombo], ['Damage', Math.round(st.dmg)], ['Perfect guards', st.perfects], ['Punishes', st.punishes || 0]]; const menu = ['Title', toTitle], pick = ['Change fighter', () => openSelect(G.mode)]; const r = G.run;
  const title = w < 0 ? 'Draw' : two ? `Player ${w + 1} wins` : won ? 'Victory' : 'Defeat';
  if (G.mode === 'story') {
    r.frames += m.frame; if (!won) { r.retries++; results({ kick: eased ? 'They will go easier next time' : `Fight ${r.i + 1} of 6`, title: w < 0 ? 'Draw' : 'Defeat', quote, stats: base, acts: [['Try again', storyFight], pick, menu] }); return; }
    if (++r.i < r.foes.length) { results({ kick: `Fight ${r.i} of 6 won`, title: 'Victory', quote, stats: base, acts: [['Next fight', storyFight], pick, menu] }); return; }
    const fresh = !save.clears[r.me]; save.clears[r.me] = true; keep(); results({ kick: 'The last ember is yours', title: nice(a.def.name), quote: a.def.ending, stats: [['Time', mmss(r.frames)], ['Retries', r.retries], ['Story clears', `${Object.keys(save.clears).length} of 10`]], unlock: fresh ? `${nice(a.def.name)}'s Gilded colours unlocked` : '', acts: [['Play again', () => openSelect('story')], menu] }); audio.play('unlock'); return;
  }
  if (G.mode === 'survival') {
    r.dmg = (r.dmg || 0) + st.dmg; r.combo = Math.max(r.combo || 0, st.maxCombo); r.perf = (r.perf || 0) + st.perfects;
    if (won) { r.n++; r.hp = Math.min(a.maxHp, a.hp + a.maxHp * 0.2); r.meter = a.meter; const best = r.n > save.survival; const five = save.survival < 5 && r.n >= 5; if (best) { save.survival = r.n; keep(); } if (five) toast('Eclipse colours unlocked for everyone'); hud.big(`${r.n} down`); setTimeout(() => { if (G.mode === 'survival' && G.screen === 'fight' && G.done) survivalFight(); }, 900); return; }
    results({ kick: 'Survival', title: `${r.n} ${r.n === 1 ? 'win' : 'wins'}`, quote, stats: [['Best run', save.survival], ['Longest combo', r.combo], ['Total damage', Math.round(r.dmg)], ['Perfect guards', r.perf]], acts: [['Try again', () => { G.run = { ...r, n: 0, hp: null, meter: 0, dmg: 0, combo: 0, perf: 0, foes: shuffle(r.foes) }; survivalFight(); }], pick, menu] }); return;
  }
  if (G.mode === 'time') {
    r.frames += m.frame; if (won) { if (++r.i < r.foes.length) { timeFight(); return; } const best = !save.times[r.level] || r.frames < save.times[r.level]; if (best) { save.times[r.level] = r.frames; keep(); } results({ kick: best ? 'New best time' : 'Time attack', title: mmss(r.frames), quote, stats: [[`Best on ${LV[r.level]}`, mmss(save.times[r.level])], ['Foes beaten', 8]], acts: [['Run it again', () => { G.run = { ...r, i: 0, frames: 0, foes: shuffle(r.foes) }; timeFight(); }], pick, menu] }); return; }
    results({ kick: `Beaten by foe ${r.i + 1} of 8`, title: 'Defeat', quote, stats: base, acts: [['Start over', () => { G.run = { ...r, i: 0, frames: 0 }; timeFight(); }], pick, menu] }); return;
  }
  results({ kick: eased ? 'They will go easier next time' : `${nice(a.def.name)} vs ${nice(b.def.name)}`, title, quote, stats: two ? [['Longest combo', `${st.maxCombo} / ${b.stats.maxCombo}`], ['Damage', `${Math.round(st.dmg)} / ${Math.round(b.stats.dmg)}`]] : base, acts: [['Rematch', () => fight(G.cfg)], pick, menu] });
}
function results(o) { $('#rKick').textContent = o.kick; $('#rTitle').textContent = o.title; $('#rQuote').textContent = o.quote; $('#rStats').innerHTML = o.stats.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join(''); $('#rUnlock').hidden = !o.unlock; $('#rUnlock').textContent = o.unlock || ''; const c = $('#rActs'); c.innerHTML = ''; c.classList.toggle('two', o.acts.length === 2); o.acts.forEach(([t, f], i) => { const b = document.createElement('button'); b.className = 'btn slim' + (i ? '' : ' primary'); b.innerHTML = `<b>${t}</b>`; b.addEventListener('click', () => { audio.play('ui'); f(); }); c.append(b); }); show('results'); G.shownAt = performance.now(); }

// ---------- pause, moves, settings ----------
function pause(v = true) { if (G.screen !== 'fight' || (v && G.done)) return; G.paused = v; audio.suspendAudio(v); input.keys.clear(); input.keys2.clear(); input.tapped.forEach(t => t.clear()); if (v) { const a = $('#pauseActs'); const L = [['Resume', () => pause(false), 1], ...(G.cfg.two ? [['Player 1 moves', () => openMoves(G.cfg.p1, 0)], ['Player 2 moves', () => openMoves(G.cfg.p2, 1)]] : [['Move list', () => openMoves(G.cfg.p1)]])]; if (G.coach) L.push(['Next step', () => { G.coach.skip(1); pause(false); }], ['Previous step', () => { G.coach.skip(-1); pause(false); }]); else if (G.mode === 'training') L.push([`Dummy: ${DUM[G.dummy]}`, () => { const k = Object.keys(DUM); G.dummy = k[(k.indexOf(G.dummy) + 1) % k.length]; store.set('dummy', G.dummy); pause(true); }], [`Hitboxes: ${G.boxes ? 'on' : 'off'}`, () => { G.boxes = !G.boxes; pause(true); }], [`Meter: ${G.endless ? 'always full' : 'normal'}`, () => { G.endless = !G.endless; pause(true); }], ['Reset positions', () => { G.m.p[0].x = 630; G.m.p[1].x = 970; pause(false); }]); else L.push(['Restart', () => { pause(false); G.mode === 'survival' || G.mode === 'time' || G.mode === 'story' ? { survival: () => { G.run.n = G.run.dmg = G.run.combo = G.run.perf = 0; G.run.hp = null; G.run.meter = 0; survivalFight(); }, time: () => { G.run.i = 0; G.run.frames = 0; timeFight(); }, story: () => fight(G.cfg) }[G.mode]() : fight(G.cfg); }]); L.push(['Settings', openSettings], ['Quit to title', () => { pause(false); toTitle(); }]); a.innerHTML = ''; L.forEach(([t, f, p]) => { const b = document.createElement('button'); b.className = 'btn' + (p ? ' primary' : ''); b.innerHTML = `<b>${t}</b>`; b.addEventListener('click', f); a.append(b); }); } modal('pause', v); }
const DUM = { stand: 'stands', crouch: 'crouches', jump: 'jumps', block: 'blocks', low: 'blocks low', attack: 'attacks', cpu: 'fights back' };
function openMoves(id, side) { $('#mvName').textContent = nice(getFighter(id).name); $('#mvList').innerHTML = moveList(id).map(([a, b]) => (b ? `<div class="mv">${a}<span>${b}</span></div>` : `<div class="mv h">${a.replace(/—/g, '').trim()}</div>`)).join('') + (side !== undefined ? `<div class="mv h">Keys</div><div class="mv">Move<span>${side ? 'Arrows' : 'WASD'}</span></div><div class="mv">L, H, S<span>${side ? 'J, K, L' : 'F, G, H'}</span></div><div class="mv">★, B<span>${side ? 'I, O' : 'R, T'}</span></div><div class="mv">Gamepad L, H, S<span>X, Y, B</span></div><div class="mv">Gamepad ★, B<span>Right, left shoulder</span></div>` : isTouch ? '' : `<div class="mv h">Keys</div><div class="mv">Move<span>WASD or arrows</span></div><div class="mv">L, H, S<span>J, K, L (or Z, X, C)</span></div><div class="mv">★, B<span>I, O (or V, Shift)</span></div>`); modal('moves'); }
function openSettings() {
  const L = $('#setList'); L.innerHTML = ''; const row = (t, s, c) => { const d = document.createElement('div'); d.className = 'set'; d.innerHTML = `<div>${t}${s ? `<small>${s}</small>` : ''}</div>`; d.append(c); L.append(d); }; const range = (v, f, a = 0, b = 1, st = 0.05, n = '') => { const i = document.createElement('input'); i.type = 'range'; i.min = a; i.max = b; i.step = st; i.value = v; i.setAttribute('aria-label', n); i.addEventListener('input', () => f(+i.value)); return i; }; const seg = (o, v, f) => { const d = document.createElement('div'); d.className = 'seg'; for (const [k, t] of o) { const b = document.createElement('button'); b.textContent = t; b.classList.toggle('on', k === v); b.addEventListener('click', () => { d.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); f(k); applyOpt(); audio.play('ui'); }); d.append(b); } return d; }; const yn = (k, on = 'On', off = 'Off') => seg([[true, on], [false, off]], opt[k], v => { opt[k] = v; });
  row('Music', '', range(audio.volumes.music, v => audio.setVolume('music', v), 0, 1, 0.05, 'Music volume')); row('Effects', '', range(audio.volumes.sfx, v => { audio.setVolume('sfx', v); audio.play('block'); }, 0, 1, 0.05, 'Effects volume')); row('Voices', '', range(audio.volumes.voice, v => { audio.setVolume('voice', v); audio.speak(ROSTER[0], 'attack'); }, 0, 1, 0.05, 'Voice volume')); row('Announcer', 'Reads rounds aloud', seg([[true, 'On'], [false, 'Off']], audio.speechOn(), audio.setSpeech));
  row('Graphics', 'Auto picks for this device and adjusts sharpness to stay smooth', seg([['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], opt.quality, v => { opt.quality = v; })); row('Adaptive opponent', 'Eases off in Story and Versus after two losses in a row', yn('adapt')); row('Camera shake', 'Also tilts and zooms', yn('shake')); row('Flashes', 'Bright flashes on big hits', yn('flash')); row('Damage numbers', '', yn('numbers'));
  if (isTouch || input.usingTouch) { row('Button size', '', range(opt.size, v => { opt.size = v; applyOpt(); }, 0.75, 1.25, 0.05, 'Button size')); row('Button visibility', '', range(opt.opacity, v => { opt.opacity = v; applyOpt(); }, 0.3, 1, 0.05, 'Button visibility')); row('Stick side', '', seg([[false, 'Left'], [true, 'Right']], opt.lefty, v => { opt.lefty = v; })); row('Vibration', '', yn('vibrate')); }
  modal('settings');
}

const ACT = {
  story: () => openSelect('story'), versus: () => openSelect('versus'), survival: () => openSelect('survival'), time: () => openSelect('time'), trials: () => openSelect('trials'), training: () => openSelect('training'), tutorial: startTutorial,
  two: () => { if (isTouch && !input.padCount) { toast('Two players needs a keyboard or a gamepad. Connect one, press a button on it, then try again.'); return; } openSelect('two');  },
  settings: openSettings, mute: () => { audio.setMuted(!audio.isMuted()); applyOpt(); }, full: fullscreen, back: () => { audio.play('uiBack'); if (G.sel.step) { G.sel.step = 0; pickView(); } else toTitle(); }, confirm: confirmPick, moves: () => openMoves(G.sel.ids[G.sel.step]), next: () => G.next?.(), pause: () => pause(true), close: () => { audio.play('uiBack'); topModal()?.classList.remove('active'); },
  level: () => { const k = Object.keys(LV); G.sel.level = k[(k.indexOf(G.sel.level) + 1) % 3]; pickView(); }, stage: () => { G.sel.stage = G.sel.stage >= 9 ? -1 : G.sel.stage + 1; pickView(); },
};
document.addEventListener('click', e => { audio.unlockAudio(); audio.resumeMusic(); const p = e.target.closest?.('[data-pal]'); if (p) { const s = G.sel, i = +p.dataset.pal; if (!unlocked(s.ids[s.step], i)) { toast(LOCK[i](s.ids[s.step])); return; } s.pals[s.step] = i; audio.play('ui'); pickView(); return; } const b = e.target.closest?.('[data-act]'); if (!b) return; if (!['next', 'confirm', 'back', 'close'].includes(b.dataset.act)) audio.play('ui'); ACT[b.dataset.act]?.(); });
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { audio.unlockAudio(); audio.resumeMusic(); }, { passive: true });
function fullscreen() { const d = document, el = d.documentElement; try { if (d.fullscreenElement || d.webkitFullscreenElement) { (d.exitFullscreen || d.webkitExitFullscreen).call(d); return; } const f = el.requestFullscreen || el.webkitRequestFullscreen; if (!f) { toast('Full screen isn\'t available in this browser'); return; } const p = f.call(el, { navigationUI: 'hide' }); p?.then?.(() => { screen.orientation?.lock?.('landscape')?.catch?.(() => {}); })?.catch?.(() => toast('The browser blocked full screen here')); } catch (e) { toast('Full screen isn\'t available here'); } }
// drag the model round on the select screen
let drag = null; $('#select').addEventListener('pointerdown', e => { if (e.target.id === 'select') drag = e.clientX; }); addEventListener('pointermove', e => { if (drag !== null) { G.spin += (e.clientX - drag) * 0.012; drag = e.clientX; } }); addEventListener('pointerup', () => { drag = null; }); addEventListener('pointercancel', () => { drag = null; });

// ---------- keyboard and gamepad menus ----------
let fi = -1; const focusables = () => { const r = topModal() || (G.screen === 'fight' ? null : $('#' + G.screen)); return r ? [...r.querySelectorAll('button:not([disabled]),input[type=range],[data-act=next]')].filter(b => b.offsetParent !== null) : []; };
function focusAt(i) { $$('.kfocus').forEach(b => b.classList.remove('kfocus')); fi = i; const f = focusables()[i]; if (f) { f.classList.add('kfocus'); f.scrollIntoView?.({ block: 'nearest' }); } }
function nav(k) {
  if (G.screen === 'dialogue') { if (k === 'a') G.next?.(); return; } const L = focusables(); if (!L.length) return; if (k === 'a') { if (fi < 0) (L.find(b => b.classList.contains('primary')) || L[0]).click(); else L[fi]?.click(); return; } if (k === 'b') { const m = topModal(); if (m) m.id === 'pause' ? pause(false) : ACT.close(); else if (G.screen === 'select') ACT.back(); return; }
  if (fi < 0) { const p = G.screen === 'select' && !topModal() ? L.findIndex(b => b.classList.contains('fc') && b.classList.contains('on')) : L.findIndex(b => b.classList.contains('primary')); focusAt(Math.max(0, p)); audio.play('ui'); return; }
  const c = L[fi]; if (c?.type === 'range' && (k === 'left' || k === 'right')) { c.value = +c.value + (k === 'right' ? 1 : -1) * c.step; c.dispatchEvent(new Event('input')); return; } const r = c.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let best = -1, bs = 1e9; L.forEach((b, i) => { if (i === fi) return; const q = b.getBoundingClientRect(), dx = q.left + q.width / 2 - cx, dy = q.top + q.height / 2 - cy; const [m, o] = { left: [-dx, dy], right: [dx, dy], up: [-dy, dx], down: [dy, dx] }[k]; if (m < 6) return; const s = m + Math.abs(o) * 2.2; if (s < bs) { bs = s; best = i; } }); if (best >= 0) { focusAt(best); audio.play('ui'); const b = L[best]; if (b.classList.contains('fc') && G.sel.ids[G.sel.step] !== b.dataset.id) { G.sel.ids[G.sel.step] = b.dataset.id; G.sel.pals[G.sel.step] = 0; pickView(); focusAt(focusables().findIndex(x => x.dataset.id === b.dataset.id)); } }
}
addEventListener('keydown', e => { if (e.code === 'Escape' || e.code === 'KeyP') { if (topModal()) { nav('b'); return; } if (G.screen === 'fight') { pause(true); return; } nav('b'); return; } if (G.screen === 'fight' && !topModal()) return; const k = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down', Enter: 'a', Space: 'a' }[e.code]; if (k) { e.preventDefault(); nav(k); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (G.screen === 'fight' && !G.paused) pause(true); else audio.suspendAudio(true); } else if (!G.paused) audio.suspendAudio(false); }); addEventListener('blur', () => { if (G.screen === 'fight' && !G.paused && !G.noBlur) pause(true); });

// ---------- match events -> HUD ----------
const EXN = f => f.colors?.aura || '#ffc84a';
function onEvents(m, evs) {
  const live = G.screen === 'fight'; for (const e of evs) {
    if (G.mode !== 'attract') audio.onEvent(e, m); if (!live) continue; const f = m.p[e.side];
    switch (e.type) {
      case 'round': if (!m.training) { hud.big(G.mode === 'survival' || G.mode === 'time' ? 'Ready' : m.wins.every(w => w === m.roundsToWin - 1) && m.roundsToWin > 1 ? 'Final round' : `Round ${e.round}`); audio.announce(m.wins.every(w => w === m.roundsToWin - 1) && m.roundsToWin > 1 ? 'Final round' : `Round ${e.round}`); } break; case 'fight': hud.big('Fight'); audio.play('count'); break; case 'ko': hud.big('K.O.', true); audio.announce('K O'); buzz(60); break; case 'roundEnd': if (e.result === 'time') hud.big('Time'); else if (e.result === 'double') hud.big('Double K.O.', true); break; case 'flawless': setTimeout(() => { if (G.screen === 'fight') hud.big('Flawless'); }, 1100); break;
      case 'hit': { const a = 1 - e.side; if (e.combo >= 2) hud.combo(a, e.combo, f.comboDmg, m); const p = scene.cam.project([e.x / 100 - 8 + (Math.random() - 0.5) * 0.3, e.y / 100 + 0.35, 0]); hud.num(p[0] * innerWidth, p[1] * innerHeight, e.dmg, e.dmg >= 90); if (a === 0) { if (e.combo === 1) G.track = []; if (G.track[G.track.length - 1] !== e.mid) G.track.push(e.mid); } if (!e.side && !input.two) buzz(e.power >= 2 ? 30 : 12); break; }
      case 'super': hud.superName(e.name, EXN(scene.actors[e.side])); break; case 'ex': hud.call(e.side, 'EX ' + e.name); break; case 'special': hud.call(e.side, e.name); break; case 'punish': hud.call(e.side, 'Punish'); break; case 'counter': hud.call(e.side, 'Counter'); break; case 'perfect': hud.call(e.side, 'Perfect guard'); break; case 'guardCrush': hud.call(1 - e.side, 'Guard break'); break; case 'burst': hud.call(e.side, 'Burst'); break; case 'notReady': hud.call(e.side, 'Recharging'); break; case 'wall': hud.call(1 - e.side, 'Wall bounce'); break; case 'armor': hud.call(e.side, 'Armour'); break; case 'tech': hud.call(e.side, 'Throw broken'); break;
    }
  }
}
function buzz(ms) { if (opt.vibrate && input.usingTouch) try { navigator.vibrate?.(ms); } catch (e) { /* unsupported */ } }

// frame data for training: how many frames sooner (or later) you recover than the dummy
const busy = f => !['idle', 'walk', 'crouch', 'jump', 'land'].includes(f.state);
function frameData(m) { const [a, b] = m.p; if (a.state === 'attack' && a.mf <= 1 && a.move) { G.fd = { mv: a.move, a: 0, b: 0, on: true }; } const d = G.fd; if (d?.on) { if (busy(a)) d.a = m.frame; if (['hitstun', 'blockstun', 'crushed', 'juggle', 'down', 'getup'].includes(b.state)) { d.b = m.frame; d.hit = b.state === 'blockstun' ? 'on block' : 'on hit'; } if (!busy(a) && !busy(b)) d.on = false; const adv = d.b ? d.b - d.a : null; hud.data(`${d.mv.name || d.mv.id}: startup ${d.mv.startup}, active ${d.mv.active}, recovery ${d.mv.recovery}${!d.on && adv !== null ? `, ${adv >= 0 ? '+' : ''}${adv} ${d.hit}` : ''}`); } }
function drawBoxes() { const c = $('#overlay'), g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); if (!G.boxes || G.screen !== 'fight' || G.mode !== 'training') return; const box = (b, col) => { const p = scene.cam.project([b.x0 / 100 - 8, b.y0 / 100, 0]), q = scene.cam.project([b.x1 / 100 - 8, b.y1 / 100, 0]); g.fillStyle = col + '44'; g.strokeStyle = col; g.lineWidth = 2; const r = [p[0] * c.width, q[1] * c.height, (q[0] - p[0]) * c.width, (p[1] - q[1]) * c.height]; g.fillRect(...r); g.strokeRect(...r); }; for (const f of G.m.p) { box(hurtBox(f), '#46d8c4'); const v = f.move; if (f.state === 'attack' && v?.box && f.mf >= v.startup && f.mf < v.startup + v.active) { const x0 = f.facing > 0 ? f.x + v.box.x : f.x - v.box.x - v.box.w; box({ x0, x1: x0 + v.box.w, y0: f.y + v.box.y, y1: f.y + v.box.y + v.box.h }, '#ff4f6e'); } } for (const p of G.m.projectiles) if (!p.dead) box({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, y0: p.y, y1: p.y + p.h }, '#ff4f6e'); }

// ---------- main loop ----------
function tick() {
  const m = G.m; G.ticks++; if (G.locking || ['select', 'talk'].includes(m.phase)) m.p.forEach(f => { f.anim++; });
  if (m.phase === 'select' || m.phase === 'talk') { scene.tick(m, []); return; }
  const live = G.screen === 'fight'; const i1 = G.ai[0] ? aiInput(m, 0, G.ai[0]) : live ? readInput(input) : emptyInput(); let i2;
  if (G.cfg.two) i2 = readInput2(input); else if (G.coach) i2 = dummy(G.dummyNow, m); else if (G.mode === 'training') i2 = G.dummy === 'cpu' ? aiInput(m, 1, G.ai[1]) : dummy(G.dummy, m); else i2 = aiInput(m, 1, G.ai[1]);
  if (G.mode === 'training' && G.endless) m.p[0].meter = 100;
  const evs = G.evs = G.pre || []; G.pre = null; const k = m.events.length ? m.events.splice(0) : []; evs.push(...k); step(m, { p1: i1, p2: i2 }); evs.push(...m.events.splice(0)); scene.tick(m, evs); onEvents(m, evs);
  if (live) { hud.update(m); document.body.classList.toggle('cutin', m.superFreeze > 0); if (G.coach) G.coach.tick(); if (G.mode === 'training') frameData(m); const f = m.p[0]; setStar(input, ['hitstun', 'juggle'].includes(f.state) && f.meter >= BURST_COST && !f.burstUsed ? 'burst' : f.meter >= 100 ? 'super' : f.meter >= EX_COST ? 'ex' : 'none'); if (G.ticks % 30 === 0) audio.setHeat(m.p.some(p => p.hp / p.maxHp < 0.3) || m.wins.some(w => w === m.roundsToWin - 1 && m.roundsToWin > 1) ? 1 : 0); if (G.mode === 'time') hud.sub(mmss(G.run.frames + m.frame)); }
  if (m.phase === 'matchEnd' && !G.done) { G.done = true; setTimeout(() => { if (G.m === m) matchOver(); }, G.mode === 'attract' ? 1400 : 250); }
}
function view(m, dt) {
  const p = portrait(), v = { paused: G.paused }; const cam = scene.cam; cam.shift = [0, 0];
  if (G.view.select) { if (drag === null) G.spin += Math.sin(G.t * 0.5) * dt * 0.16; const h = (scene.actors[0]?.rig.rest[4][1] || 1.5) + 0.3; v.turn = [G.spin]; v.shot = p ? cam.shot([0, h * 0.5, 0], 0, 0.03, h * 2.5, 24) : cam.shot([0, h * 0.42, 0], 0, 0.03, h * 1.32, 24); cam.shift = p ? [0, -0.3] : [0.2, -0.1]; v.shotId = 'sel'; v.vig = 0.15; }
  else if (m.phase === 'talk') { const i = G.view.talk, a = scene.actors[i], x = m.p[i].x / 100 - 8, d = m.p[i].facing, h = (a?.rig.rest[4][1] || 1.5); v.turn = [0.55, 0.55]; v.shot = cam.shot([x + d * (p ? 0.12 : 0.35), h - 0.22, 0], d * 0.25, 0.02, p ? 2.1 : 1.5, 26); v.shotId = 'talk' + i; if (cam.mode !== v.shotId) v.snap = true; v.faces = i ? [undefined, m.p[1].anim % 40 < 20 ? 2 : 0] : [m.p[0].anim % 40 < 20 ? 2 : 0]; if (p) cam.shift = [0, -0.25]; }
  else if (G.screen === 'results') { if (p) cam.shift = [0, -0.42]; else v.offset = 0.75; }
  else if (G.screen === 'title') { cam.shift = p ? [0, -0.5] : [-0.44, 0]; v.cinema = false; v.vig = 0.12; }
  else if (!p && cam.touch && m.phase === 'fight') { // lift the scene above the buttons, and lower it again for jumps so heads stay clear of the bars
    const on = m.superFreeze > 0 ? 0 : 1, air = Math.min(1, Math.max(...m.p.map(f => f.y + (f.vy > 0 && f.y > 0 ? f.vy * f.vy / 1.7 : 0))) / 90), e = Math.min(1, dt * 7);
    const apart = Math.max(0, Math.min(1, (Math.abs(m.p[0].x - m.p[1].x) - 200) / 300)); // close up they fill the screen and need no lift
    G.sx = (G.sx || 0) + (0.1 * on - (G.sx || 0)) * e; G.sy = (G.sy || 0) + (-0.36 * on * apart * (1 - air) - (G.sy || 0)) * e; cam.shift = [G.sx, G.sy]; }
  else if (p) cam.shift = [0, m.superFreeze > 0 || m.phase !== 'fight' ? -0.3 : -0.45];
  return v;
}
function frame(ts) {
  requestAnimationFrame(frame); const raw = Math.min(100, ts - (G.last || ts)); G.last = ts; if (!G.m || scene.lost) return; const dt = raw / 1000; G.t += dt;
  for (const [i, k] of pollPads(input)) { if (k === 'start') { if (G.screen === 'fight') topModal() ? pause(false) : pause(true); else nav('a'); } else if (G.screen !== 'fight' || topModal()) { if (k === 'up' && input.pads[i].a) nav('a'); else nav(k); } }
  adapt(raw); // before drawing: resizing the canvas clears it
  let al = 1; if (!G.paused && !G.hold) { const T = 1000 / 60, slow = G.m.slowmo > 0, good = raw > 13 && raw < 20.5;
    // On a 60 Hz screen, run one step per frame and stay on that even if a frame is late; other screens blend between steps.
    G.lock = good ? Math.min(30, (G.lock || 0) + 1) : Math.max(0, (G.lock || 0) - 5);
    if (G.lock >= 10 && G.speed === 1 && !slow) { G.acc = T * 0.999; for (let n = Math.max(1, Math.min(4, Math.round(raw / T))); n--;) tick(); }
    else { G.acc = (G.acc || 0) + raw * G.speed * (slow ? 1 / 3 : 1); let n = 0; while (G.acc >= T && n++ < 6) { G.acc -= T; tick(); } if (n >= 6) G.acc = 0; al = G.acc / T; } }
  scene.render(G.m, al, G.paused ? 0 : Math.max(dt, 0.001), view(G.m, dt)); if (G.boxes || G.hadBoxes) { drawBoxes(); G.hadBoxes = G.boxes; }
}
// keep the frame rate up by lowering the 3D resolution before anything else; text and buttons stay sharp
const A = { n: 0, sum: 0, bad: 0, hold: 0 }; function adapt(ms) { if (G.paused || ms > 90 || document.hidden) return; A.sum += ms; if (++A.n < 40) return; const avg = A.sum / A.n; A.n = A.sum = 0; G.fps = Math.round(1000 / avg); if (avg > 19.8) { A.bad++; if (scene.scale > 0.46) { scene.setScale(scene.scale - (avg > 28 ? 0.16 : 0.08)); A.hold = 12; } else if (opt.quality === 'auto' && scene.qn !== 'low' && A.bad > 3) { scene.scale = 0.7; scene.setQuality('low'); A.bad = 0; } } else { A.bad = 0; if (avg < 17.4 && scene.scale < 1 && --A.hold < 0) { scene.setScale(scene.scale + 0.05); A.hold = 10; } } }

// ---------- boot ----------
async function boot() {
  const bar = $('#bootBar'), wait = () => new Promise(r => setTimeout(r, 0)); layout(); applyOpt(); scene.onrestore = () => location.reload(); try { await Promise.race([Promise.all([document.fonts.load('800 20px Grenze'), document.fonts.load('600 16px Barlow'), document.fonts.load('italic 800 20px BarlowNum')]), new Promise(r => setTimeout(r, 1500))]); } catch (e) { /* fall back to system fonts */ }
  const sc = scene.scale; scene.resize(256, 256); for (let i = 0; i < ROSTER.length; i++) { drawFace(ROSTER[i].id); bar.style.width = 10 + i * 9 + '%'; $('#bootMsg').textContent = `Waking ${nice(ROSTER[i].name)}`; await wait(); } scene.scale = sc; layout(); toTitle(); $('#boot').classList.remove('active'); if (!store.get('tutorialDone', false) && !save.wins) $('[data-act=tutorial] small').textContent = 'New here? Start with this'; requestAnimationFrame(frame);
}
boot();

// hooks for the automated tests
window.__game = { get screen() { return G.screen; }, get match() { return G.m; }, get G() { return G; }, scene, input, show, fight, openSelect, toTitle, matchOver, results, roster: ROSTER, start(o = {}) { G.mode = o.training ? 'training' : 'versus'; G.coach = null; o = { novs: true, ...o }; G.sel = G.sel || { step: 0, ids: ['juno', 'orrel'], pals: [0, 0], stage: -1, level: 'normal' }; fight({ p1: 'juno', p2: 'orrel', stage: 0, ...o }); }, skipIntro() { G.m.phase = 'fight'; }, fillMeter(i = 0) { G.m.p[i].meter = 100; }, setHp(i, v) { G.m.p[i].hp = v; }, setSpeed(v) { G.speed = v; }, faces };
