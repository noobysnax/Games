import * as THREE from 'three';
import { buildMap } from './map.js';
import { Collider, RailSet, SURF } from './collide.js';
import { Skater, STEP, ASSIST } from './skater.js';
import { Input } from './input.js';
import { Gfx } from './render.js';
import { G } from './shade.js';
import { paintTextures } from './textures.js';
import { buildWorld } from './world.js';
import { Human, Board, DEFAULT_LOOK, LOOKS, NB, drawDeck } from './human.js';
import { Pose, Ragdoll } from './pose.js';
import { Cam } from './camera.js';
import { Sound } from './audio.js';
import { Score, Challenges, CHALLENGES } from './game.js';
import { Fx } from './fx.js';
import { UI, $ } from './ui.js';

const KEY = 'seawall.v1', DEF = { look: { ...DEFAULT_LOOK }, assist: 'easy', time: 'golden', goofy: false, lefty: false, steer: 1, cam: 1, gfx: 'auto', haptic: true, speedo: false, sound: true, music: 0.45, done: [], best: 0, total: 0, jam: 0, taught: false };
const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)) || {}; return { ...DEF, ...s, look: { ...DEF.look, ...s.look } }; } catch { return { ...DEF, look: { ...DEF.look } }; } };
const V3 = THREE.Vector3, wait = () => new Promise((r) => setTimeout(r, 0)), clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const fail = (h, p) => { const e = $('err'); e.hidden = false; e.children[0].textContent = h; e.children[1].textContent = p; };

class App {
  constructor() { this.save = load(); this.mode = 'load'; this.acc = 0; this.t = 0; this.fade = 0; this.fadeTo = 0; this.marker = null; this.jam = 0; this.hist = []; this.ft = 16; this.slowmo = 1; }
  persist() { try { localStorage.setItem(KEY, JSON.stringify(this.save)); } catch { /* private mode */ } }
  async boot() {
    const bar = (p, t) => { $('play').firstChild.style.width = p * 100 + '%'; $('play').children[1].textContent = t; return wait(); };
    const coarse = matchMedia('(pointer:coarse)').matches, q = this.save.gfx, hi = q === 'high' || q === 'auto' && !coarse, lo = q === 'low';
    this.tier = { shadow: lo ? 2048 : 4096, ao: lo ? 1024 : 2048, tex: hi ? 1024 : lo ? 256 : 512, msaa: lo ? 2 : 4, dpr: Math.min(devicePixelRatio || 1, hi ? 2 : lo ? 1.25 : 1.9), hq: !lo };
    await bar(0.08, 'Pouring concrete'); try { await Promise.race([document.fonts?.load('400 40px "Saira Stencil One"'), new Promise((r) => setTimeout(r, 1500))]); } catch { /* fallback font */ }
    this.B = buildMap(); this.col = new Collider(this.B.V, this.B.N, this.B.S); this.rails = new RailSet(this.B.rails);
    await bar(0.25, 'Painting the walls'); try { this.gfx = new Gfx($('gl'), this.tier); } catch (e) { console.error(e); fail('This browser can’t draw the game', 'Seawall needs WebGL 2. Update your browser or try another one.'); return; }
    $('gl').addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.mode = 'dead'; fail('The graphics were interrupted', 'Reload the page to keep skating. Your progress is saved.'); });
    const tex = paintTextures(this.gfx.r, this.tier.tex); await bar(0.42, 'Planting palms'); this.world = buildWorld(this.B, this.gfx, tex);
    await bar(0.58, 'Lacing shoes'); this.human = new Human(this.tier.hq); this.board = new Board(); this.gfx.scene.add(this.human.mesh, this.board.root, ...this.human.bones); await bar(0.82, 'Waiting for the light');
    this.s = new Skater(this.col, this.rails); this.pose = new Pose(); this.rag = new Ragdoll(this.col); this.cam = new Cam(this.gfx.cam, this.col); this.snd = new Sound(); this.fx = new Fx(this.gfx.scene); this.inp = new Input($('gl'));
    this.ch = new Challenges(this.save.done, (c) => this.challengeDone(c)); this.sc = new Score(this.B, (t, d) => this.scoreEvent(t, d)); this.ui = new UI(this);
    this.gfx.bakeAO(this.B.lamps); this.gfx.ready = true; this.apply(); this.buttons(); addEventListener('resize', () => this.resize()); this.resize(); this.s.reset(new V3(-2.2, 0, 71.5), Math.PI); this.s.assist = ASSIST[this.save.assist]; this.titleP = this.s.P.clone();
    for (let i = 0; i < 60; i++) this.pose.update(this.s, 1 / 30, this.s.outP, this.s.outQ); this.human.pose(this.pose.J, this.pose.H); this.cam.orbitAt(this.titleP, 0, this.port); this.gfx.cam.updateMatrixWorld(); this.gfx.render(this.titleP, 0); await bar(1, 'Skate'); $('play').disabled = false; $('play').firstChild.style.width = 0;
    this.mode = 'title'; $('play').onclick = () => this.begin(); this.last = performance.now(); requestAnimationFrame((t) => this.frame(t));
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.mode === 'play') this.pause(); this.snd.ctx?.suspend(); } else this.snd.ctx?.resume(); }); addEventListener('keydown', (e) => { if (e.code === 'Escape') this.mode === 'play' ? this.pause() : this.mode === 'menu' ? this.resume() : this.mode === 'replay' && this.exitReplay(); if (this.mode === 'play' && e.code === 'KeyR') this.goMarker(); if (e.code === 'Enter' && this.mode === 'title' && e.target.id !== 'play') this.begin(); });
  }
  apply() { const S = this.save; this.gfx.setTime(S.time); this.gfx.lampMat.color.setRGB(...(G.uNight.value ? [7, 4.6, 2.4] : [0.8, 0.8, 0.76])); this.fx.o.material.uniforms.uTint.value.setRGB(...(G.uNight.value ? [0.25, 0.28, 0.36] : [0.85, 0.76, 0.64])); this.human.look(S.look); this.board.deck(S.look.deck); this.board.wheelMat.color.set(LOOKS.wheels[S.look.wheels][1]); this.settings(); }
  settings() { const S = this.save; this.s.assist = ASSIST[S.assist] || ASSIST.easy; this.s.goofy = S.goofy; this.inp.lefty = S.lefty; $('hud').classList.toggle('lefty', S.lefty); this.inp.steerK = S.steer; this.cam.dist = S.cam; this.snd.on = S.sound; this.snd.mute(S.sound); this.snd.setMusic(S.music); $('spd').hidden = !S.speedo; }
  resize() { const w = innerWidth, h = innerHeight; if (!w || !h) return; this.port = h > w; this.gfx.resize(w, h, this.tier.dpr); this.fx.o.material.uniforms.uH.value = h * this.tier.dpr; const o = $('ov'), d = Math.min(2, devicePixelRatio || 1); o.width = w * d; o.height = h * d; this.ox = o.getContext('2d'); this.ox.setTransform(d, 0, 0, d, 0, 0); }
  buttons() {
    const m = $('man'); m.addEventListener('pointerdown', (e) => { e.preventDefault(); this.my = e.clientY; m.setPointerCapture(e.pointerId); this.inp.btnManual = 1; m.classList.add('on'); }); m.addEventListener('pointermove', (e) => { if (this.inp.btnManual) { this.inp.btnManual = e.clientY < this.my - 26 ? -1 : 1; m.textContent = this.inp.btnManual < 0 ? 'Nose' : 'Manual'; } }); const u = () => { this.inp.btnManual = 0; m.classList.remove('on'); m.textContent = 'Manual'; }; m.addEventListener('pointerup', u); m.addEventListener('pointercancel', u); m.addEventListener('lostpointercapture', u);
    const k = $('bMark'); let T = 0, held = false; k.addEventListener('pointerdown', () => { held = false; T = setTimeout(() => { held = true; this.setMarker(); }, 420); }); k.addEventListener('pointerup', () => clearTimeout(T)); k.addEventListener('pointercancel', () => clearTimeout(T)); k.addEventListener('click', () => { if (!held) this.goMarker(); held = false; }); k.addEventListener('contextmenu', (e) => e.preventDefault());
    $('bRep').onclick = () => this.replay(); $('rPlay').onclick = () => { this.rp.on = !this.rp.on; if (this.rp.on && this.rp.i >= this.hist.length - 2) this.rp.i = 0; this.repUI(); }; $('rSlow').onclick = () => { this.rp.slow = !this.rp.slow; this.repUI(); }; $('rCam').onclick = () => { this.rp.cam = (this.rp.cam + 1) % 4; this.rp.tri = null; this.repUI(); }; $('rHide').onclick = () => { $('rep').hidden = true; this.rp.hidden = true; }; $('rExit').onclick = () => this.exitReplay(); $('scrub').oninput = (e) => { this.rp.i = e.target.value * (this.hist.length - 1); this.rp.on = false; this.repUI(); }; $('gl').addEventListener('pointerdown', () => { if (this.mode === 'replay' && this.rp.hidden) { this.rp.hidden = false; $('rep').hidden = false; } if (this.mode === 'play' && this.s.mode === 'bail' && this.rag.t > 0.55) this.getUp = true; });
  }
  begin() { if (this.mode !== 'title') return; this.snd.start(); this.snd.setMusic(this.save.music); $('title').classList.add('out'); setTimeout(() => { $('title').hidden = true; }, 480); this.mode = 'play'; this.inp.enabled = true; this.ui.hud(true); if (!this.save.taught) this.lessons(); else this.go('plaza', true); $('gl').focus?.({ preventScroll: true }); }
  pause() { if (this.mode !== 'play') return; this.mode = 'menu'; this.inp.enabled = false; this.inp.release(); this.ui.show(true); this.snd.ctx?.suspend(); this.save.total = this.totalAll(); this.persist(); }
  resume() { this.mode = 'play'; this.inp.enabled = true; this.ui.show(false); this.snd.ctx?.resume(); this.last = performance.now(); $('gl').focus?.({ preventScroll: true }); }
  totalAll() { return this.sc.total; }
  act(a, v) {
    const S = this.save; if (a === 'spot') { this.resume(); this.endJam(); this.go(v); } else if (a === 'jam') { this.resume(); this.startJam(); } else if (a === 'lessons') { this.resume(); this.lessons(); } else if (a === 'music') { S.music = +v; this.snd.setMusic(S.music); }
    else if (a === 'look') { const [k, i] = v.split(':'); S.look[k] = +i; this.human.look(S.look); this.board.deck(S.look.deck); this.board.wheelMat.color.set(LOOKS.wheels[S.look.wheels][1]); } else if (a === 'set') { const [k, x] = v.split(':'); S[k] = x === 'true' ? true : x === 'false' ? false : isNaN(+x) ? x : +x; if (k === 'time') this.apply(); else this.settings(); } this.persist();
  }
  place(p, yaw) { this.s.reset(p, yaw); this.rag.active = false; this.pose.S = {}; this.pose.blend = 0; this.pose.first = true; this.cam.snap(this.s); this.inp.state.events.length = 0; this.fade = 1; this.ui.slam(); }
  go(id, quiet) { const p = this.B.spots.find((s) => s.id === id); this.spot = p; this.sc.reset(); this.place(p.p, p.yaw); if (id === 'vert' || id === 'mini') this.cam.sideOn(new V3(1, 0, 0)); this.marker = { p: p.p.clone(), yaw: p.yaw }; $('spot').textContent = p.name; const c = CHALLENGES.find((q) => q.spot === id && !this.ch.done.has(q.id)); if (!quiet && c) this.ui.note(c.name, c.text, false, 3.2); }
  setMarker() { if (this.s.mode !== 'ground' || this.s.U.y < 0.9) { this.ui.note('Marker not set', 'Roll on flat ground first', false, 1.4); return; } const f = this.s.F, k = this.s.ts; this.marker = { p: this.s.P.clone(), yaw: Math.atan2(-f.x * k, -f.z * k) }; this.buzz(18); this.ui.note('Marker set', 'Tap the pin to come back here', false, 1.4); }
  goMarker() { if (!this.marker || this.mode !== 'play') return; this.sc.reset(); this.place(this.marker.p, this.marker.yaw); }
  startJam() { this.jam = 90; this.sc.reset(); this.jam0 = this.sc.total; $('jam').hidden = false; this.ui.note('90 second jam', 'Every banked line counts', false, 2); } endJam() { this.jam = 0; $('jam').hidden = true; }
  buzz(p) { if (this.save.haptic && this.inp.kind === 'touch') try { navigator.vibrate?.(p); } catch { /* unsupported */ } }

  lessons() { this.go('plaza', true); this.place(new V3(-9, 2.4, -34), Math.PI); this.marker = { p: new V3(-9, 2.4, -34), yaw: Math.PI }; const tk = this.inp.kind === 'keys' || !matchMedia('(pointer:coarse)').matches; this.les = { i: 0, k: 0, list: [{ g: 'stick', t: tk ? 'Hold W to push. Steer with A and D.' : 'Rest your left thumb on the screen to push. Slide it to steer.', ok: (e, s, dt) => (this.les.k += s.speed > 3 ? dt : 0) > 1.4 }, { g: 'ollie', t: tk ? 'Press the up arrow, or drag up with the mouse, to ollie.' : 'Swipe up with your right thumb to ollie.', ok: (e) => e?.type === 'land' && e.popped }, { g: 'kickflip', t: tk ? 'Press the left arrow to kickflip.' : 'Swipe up and left to kickflip.', ok: (e) => e?.type === 'landed' && e.flips.length }, { g: 'ollie', t: 'Roll beside a granite ledge and ollie. The board finds the edge.', ok: (e) => e?.type === 'grindEnd' && e.dist > 0.8, at: [new V3(-4.0, 2.4, -34), Math.PI] }, { g: 'tre', t: tk ? 'Last one. Press Q for a 360 flip.' : 'Last one. Scoop left, then up, for a 360 flip.', ok: (e) => e?.type === 'landed' && e.flips.some((f) => f.d.name === '360 Flip') }] }; this.ui.lesson(this.les.list[0]); }
  lessonTick(e, dt = 0) { const L = this.les; if (!L) return; if (L.list[L.i].ok(e, this.s, dt)) { this.snd.chime(); L.i++; L.k = 0; const n = L.list[L.i]; if (!n) { this.endLessons(); this.ui.note('You can skate', 'The city is open. Pause for spots and tricks', true, 3); } else { this.ui.lesson(n); if (n.at) { this.marker = { p: n.at[0], yaw: n.at[1] }; this.pendingPlace = n.at; } } } }
  endLessons() { this.les = null; this.ui.lesson(null); this.save.taught = true; this.persist(); }

  challengeDone(c) { this.snd.chime(2); this.buzz([20, 40, 30]); this.save.done = [...this.ch.done]; this.persist(); const n = this.ch.done.size; this.ui.note(c.name, n % 3 === 0 ? 'Challenge done. New gear unlocked' : 'Challenge done', true, 2.4); }
  scoreEvent(t, d) { if (t === 'bank') { this.ui.closeLine('bank', d.pts); this.snd.chime(-1); if (d.pts > this.save.best) { this.save.best = d.pts; if (d.pts > 2500) this.ui.note('Best line yet', d.pts.toLocaleString() + ' points', false, 1.8); } this.persist(); $('tot').textContent = this.sc.total.toLocaleString(); } if (t === 'lost') this.ui.closeLine('lost', d.pts); if (t === 'trick' && d.gap) this.ui.note(d.name, '+' + d.pts, false, 1.3); this.ch.feed(t, d, this.s); if (t === 'landed') this.lessonTick({ type: 'landed', ...d }); }
  events() {
    const s = this.s, S = this.snd, fx = this.fx; for (const e of s.ev) {
      if (e.type === 'pop') { S.pop(e.power); this.buzz(12); if (e.surf !== SURF.METAL) fx.burst(s.P, 4, 1, 0.7, s.V); } if (e.type === 'hop') S.bump(3);
      if (e.type === 'land') { S.land(e.vn, e.surf); this.buzz(clamp(e.vn * 3, 8, 34)); this.cam.shake = Math.max(this.cam.shake, clamp(e.vn / 13, 0, 0.8)); if (e.vn > 3) fx.burst(s.P, 7, 1, 1.3, s.V); if (e.vert && e.air > 0.3) this.cam.vertLand(s.vertN); } if (e.type === 'dropin') { S.land(3, s.surf); this.cam.vertLand(s.U); }
      if (e.type === 'catch') S.catchIt(); if (e.type === 'push') S.push(); if (e.type === 'bump') S.bump(e.v); if (e.type === 'bonk') { S.slam(e.v * 0.7); this.buzz(20); } if (e.type === 'grindStart') { S.lock(e.rail.kind === 'rail' || e.rail.surf === SURF.METAL); this.buzz(16); } if (e.type === 'grindSwitch') S.clack();
      if (e.type === 'bail') this.startBail(e); if (e.type === 'splash') { S.splash(); fx.burst(new V3(s.P.x, -2, s.P.z), 50, 2, 7, s.V); this.ui.note('Man overboard', 'Back on dry land', false, 1.4); this.respawn(); } if (e.type === 'oob') this.respawn();
      this.sc.on(e, s); this.lessonTick(e);
    } s.ev.length = 0;
  }
  respawn() { const p = this.s.safe.p.clone(), y = this.s.safe.yaw; this.sc.reset(); this.place(p, y); this.s.ev.length = 0; }
  startBail(e) { const s = this.s; this.rag.start(this.pose, s.V, s.bailInfo); this.snd.slam(e.v); this.buzz([30, 30, 50]); this.cam.shake = 1; this.slamMax = e.v; this.slamWhy = e.why; this.getUp = false; }

  physics(dt) {
    const s = this.s, inp = this.inp.poll(s.mode === 'air'); if (this.pendingPlace && s.mode === 'ground') { const [p, y] = this.pendingPlace; this.pendingPlace = null; this.place(p, y); }
    this.acc = Math.min(this.acc + dt * this.slowmo, 0.1); while (this.acc >= STEP) {
      this.acc -= STEP; if (s.mode === 'bail') { this.rag.step(STEP); continue; } s.step(inp); if (s.ev.length) this.events(); this.sc.tick(STEP, s); if (this.sc.live && s.gr) this.sc.live.pts += s.gr.v * STEP * 45; else if (this.sc.live?.man) this.sc.live.pts += STEP * 130;
    }
    if (s.mode === 'bail') { this.bailTick(dt); return; }
    const a = this.acc / STEP; this.iP = (this.iP || new V3()).copy(s.pOutP || s.outP).lerp(s.outP, a); this.iQ = (this.iQ || new THREE.Quaternion()).copy(s.pOutQ || s.outQ).slerp(s.outQ, a); if (this.iP.distanceTo(s.outP) > 1.5) { this.iP.copy(s.outP); this.iQ.copy(s.outQ); }
    this.pose.update(s, dt * this.slowmo, this.iP, this.iQ); this.focus = this.iP; this.cam.follow(s, this.iP, dt, this.port); this.board.roll(s.V.dot(s.F) * dt * (s.mode === 'grind' ? 0 : 1), s.steer * (s.mode === 'ground' ? 0.8 : 0));
    this.ch.feed('tick', null, s); this.lessonTick(null, dt); if (s.gr && s.gr.v > 1) { const m = s.gr.r.kind === 'rail' || s.gr.r.surf === SURF.METAL; this.sp = (this.sp || 0) + dt * (m ? 70 : 26); while (this.sp > 1) { this.sp--; const p = s.P; this.fx.add(p.x, p.y + 0.06, p.z, s.V.x * 0.55 + (Math.random() - 0.5) * 1.8, Math.random() * 1.9, s.V.z * 0.55 + (Math.random() - 0.5) * 1.8, m ? 0.28 + Math.random() * 0.25 : 0.4, m ? 0 : 1); } } if (s.slide > 0.4 && s.speed > 3 && s.mode === 'ground') this.fx.burst(s.P, 1, 1, 0.9, s.V);
  }
  bailTick(dt) { const r = this.rag, s = this.s; for (const h of r.hits) { if (h.i < 0) { if (h.v > 2.6) this.snd.clack(); } else { this.slamMax = Math.max(this.slamMax, h.v); if (h.v > 3.4 && r.t - (this.hitT || 0) > 0.07 | r.t < this.hitT) { this.hitT = r.t; this.snd.slam(h.v); this.fx.burst(new V3().fromArray(r.p, h.i * 3), 4, 1, 1.3, s.V); if (h.v > 7) this.buzz(30); } } } r.hits.length = 0; r.write(this.pose); this.focus = (this.fP = this.fP || new V3()).fromArray(this.pose.J, 0); this.cam.bail(this.focus, dt, this.port); if (r.t > 0.5) this.ui.slam(this.slamWhy, `${this.slamMax.toFixed(1)} m/s slam. ${this.inp.kind === 'keys' ? 'R to go again' : 'Tap to get up'}`);
    if (this.getUp || r.t > 1.1 && r.rest > 0.35 || r.t > 4.2 || this.focus.y < -5) { this.ch.feed('slam', { v: this.slamMax }, s); this.getUp = false; const y = this.focus.y < -5; this.respawn(); if (y) this.fade = 1; } }

  // ---------- replay ----------
  record() { const n = NB * 7 + 7 + 4, a = this.hist.length >= 840 ? this.hist.shift() : new Float32Array(n + 3), p = this.rv = this.rv || new V3(), q = this.rqq = this.rqq || new THREE.Quaternion(), s = this.rs = this.rs || new V3(); let k = 0; for (const b of this.human.bones) { b.matrixWorld.decompose(p, q, s); a[k++] = p.x; a[k++] = p.y; a[k++] = p.z; a[k++] = q.x; a[k++] = q.y; a[k++] = q.z; a[k++] = q.w; } const r = this.board.root; for (const v of [r.position.x, r.position.y, r.position.z, r.quaternion.x, r.quaternion.y, r.quaternion.z, r.quaternion.w, this.s.speed, this.cam.dir.x, this.cam.dir.z, this.dtF]) a[k++] = v; this.hist.push(a); }
  replay() { if (this.hist.length < 60 || this.mode !== 'play') return; this.mode = 'replay'; this.inp.enabled = false; this.inp.release(); this.ui.hud(false); $('rep').hidden = false; this.rp = { i: Math.max(0, this.hist.length - 480), on: true, slow: false, cam: 0, tri: null }; this.repUI(); this.snd.ctx?.suspend(); }
  repUI() { $('rPlay').textContent = this.rp.on ? 'Pause' : 'Play'; $('rPlay').setAttribute('aria-pressed', this.rp.on); $('rSlow').setAttribute('aria-pressed', this.rp.slow); $('rCam').textContent = 'Camera: ' + ['follow', 'fisheye', 'tripod', 'drone'][this.rp.cam]; }
  exitReplay() { this.mode = 'play'; this.inp.enabled = true; $('rep').hidden = true; this.ui.hud(true); this.snd.ctx?.resume(); this.last = performance.now(); this.cam.snap(this.s); }
  replayTick(dt) {
    const R = this.rp, H = this.hist, c = this.gfx.cam; if (R.on) { let d = dt * (R.slow ? 0.25 : 1); while (d > 0 && R.i < H.length - 1) { const f = H[Math.floor(R.i)], ft = f[f.length - 1 - 0] || 0.0167, left = (1 - (R.i % 1)) * ft; if (d < left) { R.i += d / ft; d = 0; } else { d -= left; R.i = Math.floor(R.i) + 1; } } if (R.i >= H.length - 1) { R.i = H.length - 1.001; R.on = false; this.repUI(); } $('scrub').value = R.i / (H.length - 1); }
    const i = Math.min(H.length - 2, Math.floor(R.i)), u = R.i - i, A = H[i], B = H[i + 1], p = new V3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), one = new V3(1, 1, 1); const get = (k) => { p.set(A[k] + (B[k] - A[k]) * u, A[k + 1] + (B[k + 1] - A[k + 1]) * u, A[k + 2] + (B[k + 2] - A[k + 2]) * u); q.set(A[k + 3], A[k + 4], A[k + 5], A[k + 6]).slerp(q2.set(B[k + 3], B[k + 4], B[k + 5], B[k + 6]), u); };
    for (let b = 0; b < NB; b++) { get(b * 7); this.human.bones[b].matrixWorld.compose(p, q, one); } const body = new V3(A[0], A[1], A[2]).lerp(new V3(B[0], B[1], B[2]), u); get(NB * 7); this.board.root.position.copy(p); this.board.root.quaternion.copy(q); const dir = new V3(A[NB * 7 + 8], 0, A[NB * 7 + 9]).normalize(), bd = p.clone(), f = this.focus = body; if (R.f && R.f.distanceTo(f) < 4) R.f.lerp(f, 1 - Math.exp(-12 * dt)); else R.f = f.clone(); const F = R.f; if (!R.d) R.d = dir.clone(); R.d.lerp(dir, 1 - Math.exp(-4 * dt)).normalize(); const sd = new V3(-R.d.z, 0, R.d.x); let fov = 50; c.up.set(0, 1, 0); const land = !this.port;
    if (R.cam === 0) { c.position.copy(F).addScaledVector(R.d, -3.2).addScaledVector(sd, 0.9); c.position.y += 0.15; fov = land ? 54 : 68; } else if (R.cam === 1) { c.position.copy(F).addScaledVector(sd, 1.25).addScaledVector(R.d, 0.55); c.position.y += -0.55; fov = 96; } else if (R.cam === 2) { if (!R.tri || R.tri.distanceTo(F) > 11) R.tri = F.clone().addScaledVector(R.d, 7).addScaledVector(sd, 3.4).add(new V3(0, -0.2, 0)); c.position.copy(R.tri); fov = clamp(220 / Math.max(3, R.tri.distanceTo(F)), 24, 62); } else { c.position.copy(F).addScaledVector(R.d, -4.2).addScaledVector(sd, -2.6); c.position.y += 3.6; fov = land ? 46 : 60; }
    const h = this.rh = this.rh || { t: 0, p: new V3(), n: new V3(), f: new V3() }, v = c.position.clone().sub(F), L = v.length(); v.divideScalar(L); if (this.col.ray(F.x, F.y, F.z, v.x, v.y, v.z, L + 0.2, h)) c.position.copy(F).addScaledVector(v, Math.max(0.5, h.t - 0.25)); if (this.col.ray(c.position.x, c.position.y + 0.8, c.position.z, 0, -1, 0, 1, h)) c.position.y = Math.max(c.position.y, h.p.y + 0.18); c.fov = fov; c.lookAt(F.clone().lerp(bd, 0.35)); c.updateProjectionMatrix();
  }

  overlay() {
    const x = this.ox, w = innerWidth, h = innerHeight; x.clearRect(0, 0, w, h); if (this.mode !== 'play') return; const t = performance.now() / 1000, I = this.inp; if (I.stick) { const q = I.stick; x.lineWidth = 3; x.strokeStyle = 'rgba(238,246,245,.38)'; x.beginPath(); x.arc(q.cx, q.cy, 54, 0, 7); x.stroke(); const dx = q.x - q.cx, dy = q.y - q.cy, d = Math.hypot(dx, dy), k = d > 54 ? 54 / d : 1; x.fillStyle = 'rgba(238,246,245,.62)'; x.beginPath(); x.arc(q.cx + dx * k, q.cy + dy * k, 22, 0, 7); x.fill(); }
    const T = I.trail; while (T.length && t - T[0].t > 0.42) T.shift(); if (T.length > 1) { x.lineCap = 'round'; for (let i = 1; i < T.length; i++) { const a = 1 - (t - T[i].t) / 0.42; x.strokeStyle = `rgba(255,208,52,${a * 0.9})`; x.lineWidth = 3 + 9 * a; x.beginPath(); x.moveTo(T[i - 1].x, T[i - 1].y); x.lineTo(T[i].x, T[i].y); x.stroke(); } } if (I.flick.active && T.length) { const l = T[T.length - 1]; x.strokeStyle = 'rgba(255,208,52,.7)'; x.lineWidth = 3; x.beginPath(); x.arc(l.x, l.y, 30 - 8 * this.s.crouch, 0, 7); x.stroke(); }
  }
  adapt(ms) { // hold frame rate by trading resolution, unless resolution is not what is slow (30 fps battery savers)
    if (this.save.gfx === 'high' || document.hidden) return; this.ft += (ms - this.ft) * 0.12; this.at = (this.at || 0) + ms; this.capT = Math.max(0, (this.capT || 0) - ms); if (this.at < 700) return; this.at = 0; const s = this.gfx.scale, set = (v) => this.gfx.setScale(Math.round(v * 100) / 100);
    if (this.ft > 19.5 && !this.capT) {
      if (!this.ref) { this.ref = { ft: this.ft, s }; return; } if (this.ref.s === s) this.ref.ft = this.ft; // let the average settle first
      if (this.ref.s - s >= 0.25 || s <= 0.5) { if (this.ft > this.ref.ft * 0.9) { set(this.ref.s); this.capT = 20000; this.ref = null; return; } this.ref = { ft: this.ft, s }; }
      if (s > 0.5) set(Math.max(0.5, s - (this.ft > 27 ? 0.15 : 0.1))); this.up = 0;
    } else { this.ref = null; if (this.ft < 17.3 && s < 1 && (this.up = (this.up || 0) + 1) > 8) { set(Math.min(1, s + 0.05)); this.up = 0; } }
  }
  gearView(dt) { // the skater turns beside the gear list
    this.gt = (this.gt || 0) + dt; const s = this.s, f = this.gv = (this.gv || new V3()).fromArray(this.pose.J, 0), c = this.gfx.cam, a = Math.atan2(s.F.x, s.F.z) + (s.goofy ? 1.5 : -1.5) * s.ts + Math.sin(this.gt * 0.5) * 0.9, d = new V3(Math.sin(a), 0.06, Math.cos(a)), h = this.gh = this.gh || { t: 0, p: new V3(), n: new V3(), f: new V3() }; f.y -= 0.05; let D = this.port ? 5.2 : 4; if (this.col.ray(f.x, f.y, f.z, d.x, d.y, d.z, D + 0.2, h)) D = Math.max(1.2, h.t - 0.2);
    c.position.copy(f).addScaledVector(d, D); c.up.set(0, 1, 0); c.fov = this.port ? 60 : 40; c.lookAt(f); const w = innerWidth, H = innerHeight; c.setViewOffset(w, H, this.port ? 0 : -w * 0.29, this.port ? H * 0.19 : 0, w, H); c.updateProjectionMatrix(); this.human.pose(this.pose.J, this.pose.H); this.gfx.comp.uniforms.uFast.value = 0; this.gfx.render(f, this.t += dt); c.clearViewOffset();
  }
  frame(now) {
    if (this.mode === 'dead') return; requestAnimationFrame((t) => this.frame(t)); const raw = now - this.last; this.last = now; const dt = this.dtF = clamp(raw / 1000, 0.001, 0.05); this.t += dt; if (this.mode === 'menu') { if (this.ui.tab === 'gear') this.gearView(dt); return; } if (raw < 200) this.adapt(raw);
    this.tick(dt);
  }
  tick(dt) {
    if (this.mode === 'title') { this.pose.update(this.s, dt, this.s.outP, this.s.outQ); this.focus = this.titleP; this.cam.orbitAt(this.titleP, this.t, this.port); }
    if (this.mode === 'play') this.physics(dt);
    if (this.mode === 'replay') this.replayTick(dt); else { this.human.pose(this.pose.J, this.pose.H); this.board.root.position.copy(this.pose.boardP); this.board.root.quaternion.copy(this.pose.boardQ); if (this.mode === 'play') this.record(); }
    this.fade = Math.max(0, this.fade - dt * 3.4); const U = this.gfx.comp.uniforms; U.uFade.value = this.fade * this.fade; U.uFast.value = this.mode === 'play' ? clamp((this.s.speed - 9) / 9, 0, 1) : 0; U.uGrey.value += ((this.mode === 'play' && this.s.mode === 'bail' ? 0.55 : 0) - U.uGrey.value) * Math.min(1, dt * 5);
    this.fx.update(dt); this.world.birds(this.t); this.snd.update(this.s, dt, this.mode === 'play' && this.s.mode !== 'bail'); if (this.mode === 'play') { this.ui.line(this.sc); this.hudTick(dt); } this.overlay(); this.gfx.render(this.focus, this.t);
  }
  hudTick(dt) { const s = this.s, b = $('bal'), on = s.assist.balance > 0 && (s.manual || s.gr); if (b.hidden === !!on) b.hidden = !on; if (on) b.firstChild.style.transform = `translateX(${clamp(s.bal, -1, 1) * 88}px)`; if (this.save.speedo) $('spd').textContent = Math.round(s.speed * 3.6) + ' km/h'; if (this.jam > 0) { this.jam -= dt; $('jam').textContent = Math.max(0, Math.ceil(this.jam)) + ' s'; if (this.jam <= 0) { this.sc.bank(); const p = this.sc.total - this.jam0, rec = p > this.save.jam; if (rec) { this.save.jam = p; this.persist(); } this.ui.note(p.toLocaleString() + ' points', rec ? 'New jam record' : `Record is ${this.save.jam.toLocaleString()}`, rec, 4); this.endJam(); } } }
}
const app = window.__app = new App(); app.boot().catch((e) => { console.error(e); fail('Seawall could not start', 'Reload the page. If it keeps happening, update your browser.'); }); void drawDeck;
