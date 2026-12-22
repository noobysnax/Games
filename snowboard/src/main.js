// Boot, level loading, fixed-step loop with render interpolation, chase camera, HUD wiring and menus.

import * as THREE from 'three';
import { createGfx, REDUCED } from './gfx.js';
import { buildCourse, sectionAt, SURF } from './course.js';
import { MAPS, mapById } from './maps.js';
import { STEP } from './physics.js';
import { Sim } from './sim.js';
import { badgeMet } from './score.js';
import { buildWorld } from './world.js';
import { createRider, BOARDS } from './riderRig.js';
import { createFx } from './fx.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createSave } from './save.js';
import * as UI from './ui.js';
import { clamp, damp, lerp, smooth, smoothDamp, wrapPi } from './util.js';

const { $, fmtNum, fmtRun, setText } = UI;
const canvas = $('gl'), gfx = createGfx(canvas), { scene, camera, renderer } = gfx, audio = createAudio();
const rig = createRider(gfx), fx = createFx(gfx); scene.add(rig.root, rig.scarf);

let mode = 'menu', pane = 'runs', ctlTab = 'keyboard', spec = MAPS[0], course = null, world = null, sim = null, input = null, loading = false, pendingMap = null, goalOf = null;
let time = 0, acc = 0, last = performance.now(), hudT = 0, slow = 1, slowT = 0, jumpGuard = false, timeLapse = false, hudOff = false, finishAt = 0, finished = false, practice = false, savedRun = false, runBadges = [], bestAtStart = null, menuT = 0;
const prevPos = new THREE.Vector3(), curPos = new THREE.Vector3(), pos = new THREE.Vector3(), prevQ = new THREE.Quaternion(), curQ = new THREE.Quaternion(), quat = new THREE.Quaternion();
const debug = { freeze: false, noAuto: false }, S = { h: 0, gx: 0, gz: 0 };
const save = createSave((fresh) => { if (fresh) { Object.assign(opts, save.data.set); setQuality(opts.quality); } applyBoard(); if (mode === 'menu') renderPane(); renderDetail(); });
const opts = Object.assign({ quality: 'auto', sound: true, music: true, cam: 'mid' }, save.data.set);

/* ------------------------------------------------------------------ loading a run */
async function loadMap(id) {
  if (loading) { pendingMap = id; return; }
  loading = true; spec = mapById(id); save.data.last = id; renderDetail(); $('startBtn').disabled = true; $('load').hidden = false;
  let yielded = 0;        // give the browser a turn every 45 ms of work, not on every step
  const tick = async (f, label) => { $('loadFill').style.width = (f * 100).toFixed(0) + '%'; if (label) $('loadText').textContent = label; if (performance.now() - yielded > 45) { await new Promise((r) => setTimeout(r, 0)); yielded = performance.now(); } };
  try {
    await tick(0.02, 'Shaping the mountain');
    const c = await buildCourse(spec, (p) => tick(0.02 + p * 0.38)), old = world; world = null; if (old) old.dispose();
    const w = await buildWorld(gfx, c, (p, l) => tick(0.4 + p * 0.58, l));
    course = c; world = w; sim = new Sim(c); goalOf = spec;
    fx.setLevel(c, w.smoke, spec.theme); gfx.setTheme(spec.theme, c.PH.reduce((a, b) => Math.max(a, b), 0)); audio.setMood(spec.theme.music); resetRun(3); menuT = 0;
    w.update(time, 0, camera, true); try { renderer.compile(scene, camera); } catch (_) { /* warm-up only */ }
  } finally { loading = false; }
  if (pendingMap && pendingMap !== id) { const n = pendingMap; pendingMap = null; return loadMap(n); }
  pendingMap = null; $('load').hidden = true; $('startBtn').disabled = false; renderDetail(); UI.drawStrip($('mapStrip'), course);
}

/* ------------------------------------------------------------------ run control */
function resetRun(d = 3) {
  sim.reset(d); practice = d > 4; const r = sim.rider;
  curPos.set(r.pos.x, r.pos.y, r.pos.z); prevPos.copy(curPos); curQ.set(r.quat.x, r.quat.y, r.quat.z, r.quat.w); prevQ.copy(curQ); pos.copy(curPos); quat.copy(curQ);
  cam.init = false; acc = 0; slow = 1; slowT = 0; finishAt = 0; finished = false; savedRun = false; runBadges = []; bestAtStart = { ...save.map(spec.id) }; whiteout = 0; fx.trail.clear(); rig.snap();
  $('finish').hidden = true; $('callout').classList.remove('show'); $('avy').hidden = $('rear').hidden = true; $('goals')._v = '';
}
function play() {
  if (loading || !sim) return;
  mode = 'play'; jumpGuard = true; $('menu').hidden = $('pause').hidden = $('finish').hidden = true; $('hud').hidden = false; setText('runName', spec.name);
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  $('touch').hidden = input.device !== 'touch'; audio.init(); audio.setOn(opts.sound); audio.setMusic(opts.music); audio.play(true); canvas.focus(); last = performance.now();
  try { if (navigator.wakeLock && !play.lock) navigator.wakeLock.request('screen').then((l) => { play.lock = l; l.addEventListener('release', () => { play.lock = null; }); }).catch(() => {}); } catch (_) { /* optional */ }
}
function pause() {
  if (mode !== 'play' || finished) return;
  mode = 'paused'; audio.play(false); $('pause').hidden = false; $('touch').hidden = true; $('pauseSet').innerHTML = UI.settingsHTML(settingsState(), spec, true); $('pauseGoals').innerHTML = UI.badgeList(spec, save.map(spec.id).badges, sim.score.stats); setTimeout(() => $('resumeBtn').focus(), 0);
}
function toMenu() { mode = 'menu'; audio.play(false); $('pause').hidden = $('finish').hidden = $('hud').hidden = $('touch').hidden = true; $('menu').hidden = false; pane = 'runs'; resetRun(3); renderPane(); renderDetail(); if (course) UI.drawStrip($('mapStrip'), course); setTimeout(() => $('startBtn').focus(), 0); }
function restart(d = 3) { resetRun(d); play(); }

function storeRun() {
  if (savedRun) return; savedRun = true;
  const st = sim.score.stats, m = Object.assign({}, save.map(spec.id)); m.badges = { ...m.badges }; m.runs++;
  m.score = Math.max(m.score, st.score); m.chain = Math.max(m.chain, st.bestChain); if (st.bestTrick > m.trick) { m.trick = st.bestTrick; m.trickName = st.bestTrickName; }
  if (st.finished && !practice) m.time = m.time ? Math.min(m.time, st.time) : st.time; save.data.maps[spec.id] = m; save.commit();
}
function checkBadges() {
  const st = sim.score.stats, m = save.data.maps[spec.id] || (save.data.maps[spec.id] = { ...save.map(spec.id), badges: {} }); let got = false;
  for (const b of spec.badges) if (!m.badges[b.id] && !(b.fin && practice) && badgeMet(b, st)) {
    const before = save.badgeCount(); m.badges[b.id] = 1; got = true; runBadges.push(b.id); audio.sfx.badge(); UI.toast(`${UI.pin(spec.kind, b.tier)}<div><b>${b.n}</b><small>${b.d}</small></div>`, true, 3800); $('goals')._v = '';
    for (const B of BOARDS) if (B.need === before + 1) UI.toast(`<div></div><div><b>New board: ${B.name}</b><small>Pick it up in the Boards tab</small></div>`, true, 4600);
  }
  if (got) save.commit();
}
function showResults(buried) {
  finished = true; storeRun(); const st = sim.score.stats;
  $('finTitle').textContent = buried ? 'Buried' : st.score > bestAtStart.score && st.score > 0 ? 'New best run' : 'Run complete';
  $('finStats').innerHTML = UI.resultsHTML(st, bestAtStart, buried); $('finBadges').innerHTML = runBadges.length ? UI.badgeList(spec, save.map(spec.id).badges, st, runBadges) : '';
  $('finish').hidden = false; $('touch').hidden = true; setTimeout(() => $('againBtn').focus(), 0);
}

/* ------------------------------------------------------------------ events from the simulation */
let whiteout = 0;
function handleEvents() {
  const r = sim.rider;
  for (const e of r.events) switch (e.type) {
    case 'jump': audio.sfx.jump(e.power); fx.burst(r.pos, r.vel, 0.04 + e.power * 0.16); break;
    case 'land': { const k = clamp(e.impact / 14, 0, 1); if (e.air > 0.18) { audio.sfx.land(e.impact); fx.burst(r.pos, r.vel, 0.12 + k * 0.88); cam.shake = Math.max(cam.shake, 0.06 + k * 0.5); input.rumble(0.25 + k * 0.75, 0.2 + k * 0.5, 110 + k * 170); } break; }
    case 'crash': audio.sfx.crash(); fx.burst(r.pos, r.vel, 1); cam.shake = 0.9; input.rumble(1, 0.8, 380); UI.callout(e.reason, '', true); break;
    case 'hit': if (e.kind === 'tree') { audio.sfx.tree(); fx.shake(e.x, r.pos.y, e.z, 2); } break;
    case 'near': if (e.kind === 'tree') fx.shake(e.x, r.pos.y, e.z, 0.6); break;
    case 'railStart': audio.sfx.railOn(e.kind); input.rumble(0.15, 0.5, 90); break;
    case 'railSwap': audio.sfx.swap(); input.rumble(0.1, 0.4, 50); break;
    case 'press': audio.sfx.press(); break;
    case 'boost': audio.sfx.boost(); input.rumble(0.1, 0.4, 160); break;
    case 'bump': audio.sfx.bump(); if (e.kind === 'tree') { audio.sfx.tree(); fx.shake(e.x, r.pos.y, e.z, 1.2); } input.rumble(0.5, 0.3, 90); cam.shake = Math.max(cam.shake, 0.3); break;
    case 'finish': audio.sfx.finish(); finishAt = time + 1.5; break;
    case 'buried': audio.sfx.crash(); input.rumble(1, 1, 600); cam.shake = 1.2; UI.callout('Buried', '', true); finishAt = time + 2.4; break;
    default: break;
  }
  for (const e of sim.avEvents) {
    if (e.type === 'whumpf') { audio.sfx.whumpf(); input.rumble(1, 0.6, 500); cam.shake = 0.8; UI.callout('Whumpf', 'Slab released. Point it downhill', true); if (!REDUCED && !debug.freeze) slowT = 1.25; }
    if (e.type === 'escaped') { UI.callout('Outrun', '+1,500 and a full boost'); audio.sfx.badge(); }
  }
  for (const e of sim.score.events) {
    if (e.type === 'trick') { if (e.points >= 120) audio.sfx.trick(e.quality); if (e.quality === 'perfect' && e.points >= 300 || e.points >= 900) UI.callout(e.quality === 'perfect' ? 'Perfect' : 'Clean', `${e.name}  +${fmtNum(e.points)}`); else if (e.quality === 'sketchy') UI.callout('Sketchy', '', true); if (e.points > 500) world.cheer(Math.min(1, e.points / 2500)); }
    else if (e.type === 'near') { audio.sfx.near(e.row, e.side); UI.nearPop(e.side, e.row, e.points); input.rumble(0, 0.35, 45); }
    else if (e.type === 'bank') { if (e.points >= 400) { audio.sfx.bank(e.points); UI.toast(`<span class="num">+${fmtNum(e.points)}</span> chain banked`, false, 1700); world.cheer(Math.min(1, e.points / 6000)); } checkBadges(); }
    else if (e.type === 'lost' && e.points > 100) { audio.sfx.lost(); UI.toast(`Chain lost: <span class="num">${fmtNum(e.points)}</span>`, false, 1700); }
  }
  sim.drain();
}

/* ------------------------------------------------------------------ camera */
const cam = { yaw: 0, tan: 0.2, pos: new THREE.Vector3(), look: new THREE.Vector3(), vx: { v: 0 }, vy: { v: 0 }, vz: { v: 0 }, shake: 0, fov: 66, rush: 0, side: 0, back: 0, roll: 0, air: 0, init: false };
const _des = new THREE.Vector3(), _lk = new THREE.Vector3();
function updateCamera(dt, wantBack) {
  const r = sim.rider, hs = Math.hypot(r.vel.x, r.vel.z), board = r.yaw + (r.sw < 0 ? Math.PI : 0);
  const target = r.mode === 'crash' || r.mode === 'buried' || r.press ? (hs > 2 ? Math.atan2(-r.vel.x, -r.vel.z) : cam.yaw) : hs > 2.5 ? Math.atan2(-r.vel.x, -r.vel.z) : r.mode === 'ground' ? board : cam.yaw;
  // in the pipe the camera stays pointed down it instead of whipping from wall to wall
  const inPipe = course.pipe ? course.pipeFade(r.d) : 0, aim = inPipe > 0 ? lerp(cam.yaw + wrapPi(target - cam.yaw), Math.atan2(-(course.centerX(r.d + 20) - course.centerX(r.d)), 20), inPipe * 0.85) : target;
  if (!cam.init) cam.yaw = aim;
  cam.yaw += wrapPi(aim - cam.yaw) * (1 - Math.exp(-(r.mode === 'air' ? 1.8 : 2.8 + Math.min(hs, 25) * 0.1) * dt));
  cam.back = damp(cam.back, wantBack ? 1 : 0, wantBack ? 9 : 7, dt);
  const fX = -Math.sin(cam.yaw), fZ = -Math.cos(cam.yaw);
  course.sample(pos.x + fX * 2, pos.z + fZ * 2, S);
  const h = Math.max(0, pos.y - course.heightAt(pos.x, pos.z)); cam.tan = damp(cam.tan, clamp(-(S.gx * fX + S.gz * fZ), -0.3, 1.35), 2.6, dt); cam.air = damp(cam.air, smooth(1, 8, h), 4, dt);
  const zoom = { near: 0.84, mid: 1, far: 1.28 }[opts.cam] || 1, narrow = camera.aspect < 0.8 ? 1.25 : 1, chase = sim.av.state === 'run' ? 1.5 : 0;
  const dist = (4.7 + r.speed * 0.085 + cam.air * 2.4 + chase) * zoom * narrow, up = (1.95 + r.speed * 0.016 + cam.air * 0.8 + chase * 0.5) * (0.6 + 0.4 * zoom);
  cam.side = damp(cam.side, r.mode === 'rail' ? 1.6 : 0, 3, dt);
  _des.set(pos.x - fX * dist - fZ * cam.side, pos.y + up + dist * cam.tan * 0.82, pos.z - fZ * dist + fX * cam.side);
  const ahead = 3.4 + r.speed * 0.13; _lk.set(pos.x + fX * ahead, pos.y + 0.95 - ahead * cam.tan * 0.6 - cam.air * 1.4, pos.z + fZ * ahead);
  if (!cam.init) { cam.pos.copy(_des); cam.look.copy(_lk); cam.vx.v = cam.vy.v = cam.vz.v = 0; cam.init = true; }
  // follow in the rider's frame: spring only the offset, so speed never makes the camera lag or jitter
  const ox = cam.pos.x + r.vel.x * dt * slow, oy = cam.pos.y + r.vel.y * dt * slow * (r.mode === 'air' ? 0.55 : 0.85), oz = cam.pos.z + r.vel.z * dt * slow;
  cam.pos.x = smoothDamp(ox, _des.x, cam.vx, 0.17, dt); cam.pos.y = smoothDamp(oy, _des.y, cam.vy, r.mode === 'air' ? 0.24 : 0.19, dt); cam.pos.z = smoothDamp(oz, _des.z, cam.vz, 0.17, dt);
  const floor = course.heightAt(cam.pos.x, cam.pos.z) + 1.15; if (cam.pos.y < floor) cam.pos.y = lerp(cam.pos.y, floor, 1 - Math.exp(-22 * dt));
  if (cam.pos.y < floor - 0.8) cam.pos.y = floor - 0.8;
  const kl = 1 - Math.exp(-13 * dt); cam.look.x += r.vel.x * dt * slow; cam.look.y += r.vel.y * dt * slow * 0.7; cam.look.z += r.vel.z * dt * slow; cam.look.lerp(_lk, kl);
  camera.position.copy(cam.pos); _lk.copy(cam.look);
  if (cam.back > 0.01) { // swing round to look uphill past the rider
    const k = smooth(0, 1, cam.back), bx = pos.x + fX * 6.5 + fZ * 1.6, bz = pos.z + fZ * 6.5 - fX * 1.6, by = Math.max(pos.y + 2.2 - 6.5 * cam.tan * 0.9, course.heightAt(bx, bz) + 1.3), a = k * Math.PI, rad = Math.sin(a) * 5; camera.position.lerp(_des.set(bx, by, bz), k); camera.position.x -= fZ * rad; camera.position.z += fX * rad; camera.position.y += Math.sin(a) * 1.4; _lk.lerp(_des.set(pos.x - fX * 14, pos.y + 1 + 14 * cam.tan, pos.z - fZ * 14), k);
    const f2 = course.heightAt(camera.position.x, camera.position.z) + 1.1; if (camera.position.y < f2) camera.position.y = f2;
  }
  cam.shake = damp(cam.shake, 0, 5, dt); const av = sim.av, rumble = av.state === 'run' ? smooth(45, 4, av.gap) * 0.55 : 0, sk = REDUCED ? 0 : cam.shake + rumble;
  if (sk > 0.005) { camera.position.x += (Math.sin(time * 61) + Math.sin(time * 37.7)) * 0.055 * sk; camera.position.y += (Math.sin(time * 53) + Math.cos(time * 41.3)) * 0.07 * sk; }
  camera.lookAt(_lk); cam.roll = damp(cam.roll, r.mode === 'ground' ? clamp(-r.turnRate * 0.04, -0.1, 0.1) : 0, 5, dt); if (!REDUCED) camera.rotateZ(cam.roll * (1 - cam.back));
  cam.rush = damp(cam.rush, r.boosting ? 1 : smooth(24, 40, r.speed) * 0.75, 4, dt); cam.fov = damp(cam.fov, REDUCED ? 68 : 64 + smooth(5, 36, r.speed) * 19 + cam.rush * 4, 3.2, dt); camera.fov = cam.fov * (camera.aspect < 0.8 ? 1.12 : 1); camera.updateProjectionMatrix();
}
/** Trailhead view: a slow flight down the selected run. */
function menuCamera(dt) {
  menuT += dt; const span = course.FINISH - 90, d = REDUCED ? 40 : 30 + ((menuT * 8.5) % span), at = (q, up) => { const x = course.centerX(q); return [x, course.heightAt(x, -q) + up, -q]; };
  const a = at(d, 0), a2 = at(d + 14, 0), a0 = at(Math.max(-30, d - 12), 0), b = at(d + 46, 0), y = Math.max((a0[1] + a[1] + a2[1]) / 3 + 9, a0[1] + 4, a[1] + 6.5);
  _des.set(a[0] * 0.7 + 3, y, a[2] + 6); _lk.set(b[0] * 0.8 - 13 * Math.min(1, camera.aspect), b[1] + 5, b[2]);
  if (!cam.init) { cam.pos.copy(_des); cam.look.copy(_lk); cam.init = true; } const k = 1 - Math.exp(-1.6 * dt); if (cam.pos.distanceTo(_des) > 80) { cam.pos.copy(_des); cam.look.copy(_lk); } cam.pos.lerp(_des, k); cam.look.lerp(_lk, k);
  camera.position.copy(cam.pos); camera.lookAt(cam.look); camera.fov = 60; camera.updateProjectionMatrix();
}
/* small rear-view picture while a slide is chasing you */
const rearCam = new THREE.PerspectiveCamera(58, 300 / 112, 0.3, 900); rearCam.layers.enable(1); let rearRT = null;
function drawRear() {
  const box = $('rear').getBoundingClientRect(); if (!rearRT) rearRT = new THREE.WebGLRenderTarget(420, 157, { type: THREE.HalfFloatType, samples: 2 });
  const fX = -Math.sin(cam.yaw), fZ = -Math.cos(cam.yaw); rearCam.position.set(pos.x + fX * 4, pos.y + 3, pos.z + fZ * 4); const f = course.heightAt(rearCam.position.x, rearCam.position.z) + 1.6; if (rearCam.position.y < f) rearCam.position.y = f; rearCam.lookAt(pos.x - fX * 20, pos.y + 1.5 + 20 * cam.tan, pos.z - fZ * 20); rearCam.updateMatrixWorld();
  renderer.setRenderTarget(rearRT); renderer.shadowMap.needsUpdate = false; fx.rearCloud(true); renderer.render(scene, rearCam); fx.rearCloud(false);
  const p = gfx.post, u = p.u, keep = [u.uBloom.value, u.uRays.value, u.uRush.value, u.uFrost.value, u.uWhite.value]; u.uBloom.value = u.uRays.value = u.uRush.value = u.uFrost.value = u.uWhite.value = 0; u.tScene.value = rearRT.texture;
  renderer.setRenderTarget(null); renderer.setViewport(box.left, innerHeight - box.bottom, box.width, box.height); renderer.setScissor(box.left, innerHeight - box.bottom, box.width, box.height); renderer.setScissorTest(true); p.pass(p.mFinal, null, false); renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight);
  [u.uBloom.value, u.uRays.value, u.uRush.value, u.uFrost.value, u.uWhite.value] = keep;
}

/* ------------------------------------------------------------------ per-frame effects */
function emitFx(dt) {
  const r = sim.rider, T = fx.trail;
  if (r.mode === 'ground' && r.speed > 1.5 && !r.holding) {
    const hs = Math.hypot(r.vel.x, r.vel.z) || 1, tx = r.vel.x / hs, tz = r.vel.z / hs, powder = r.surf === SURF.POWDER, amt = (r.carve * 1.1 + r.skid * 1.5 + (powder ? 0.34 : 0.07) * clamp(r.speed / 14, 0, 1)) * dt * 60;
    if (amt > 0.02 && r.surf !== SURF.ICE) { const sg = r.turnRate > 0 ? 1 : -1, f = r.brake * 0.8; fx.spray(pos, r.vel, -tz * sg + tx * f, tx * sg + tz * f, amt, r.speed, powder); }
    const side = Math.abs(r.lean) * 0.1 * Math.sign(r.lean); T.to(pos.x + tz * side, pos.z - tx * side, 0.17 + r.skid * 0.55 + (powder ? 0.07 : 0) + (r.press ? -0.03 : 0), clamp((powder ? 0.95 : 0.55) + r.carve * 0.4, 0, 1), r.surf !== SURF.ICE && r.surf !== SURF.ROCK);
  } else T.to(0, 0, 0, 0, false);
  if (r.mode === 'rail' && r.rail && r.rail.kind !== 'log') fx.spark(pos, r.vel);
  if ((r.mode === 'crash' || r.mode === 'buried') && r.speed > 3 && r.height < 0.3) fx.spray(pos, r.vel, 0, 0, 0.6 * dt * 60, r.speed, true);
}

/* ------------------------------------------------------------------ HUD */
function updateHud() {
  const r = sim.rider, sc = sim.score, st = sc.stats, av = sim.av, best = bestAtStart ? bestAtStart.score : 0;
  setText('spd', String(Math.round(r.speed * 3.6))); setText('score', fmtNum(sc.score)); setText('best', fmtNum(Math.max(best, sc.score))); $('boostFill').style.width = (r.boost * 100).toFixed(0) + '%'; $('boostWrap').classList.toggle('on', r.boosting);
  setText('runInfo', `${fmtRun(r.finished ? r.finishTime : r.runTime)} · ${sectionAt(spec, r.d)}`); setText('spdChain', sc.speedOn ? `Speed chain ${sc.speedT.toFixed(1)}s` : ''); setText('fps', debug.fps ? `${Math.round(1 / perf.avg)} fps · ${gfx.post.scale.toFixed(2)}x` : '');
  UI.chainHUD(sc, r.liveTrick());
  const g = UI.goalsHTML(goalOf, save.map(spec.id).badges, st); if ($('goals')._v !== g) { $('goals')._v = g; $('goals').innerHTML = g; }
  const zone = av.zones[av.zone], loaded = av.state === 'idle' && zone && r.d > zone.d0 - 30 && r.d < zone.d1, show = loaded || av.active; $('avy').hidden = !show; $('tLook').hidden = !av.active; $('rear').hidden = !(av.state === 'run' && gfx.quality > 0 && cam.back < 0.2 && !finished && r.mode !== 'buried');
  if (show) { $('avy').classList.toggle('run', av.active); setText('avyText', av.active ? 'Avalanche' : 'Slab load'); $('avyFill').style.width = (av.active ? clamp(1 - av.gap / 60, 0.02, 1) : av.stress) * 100 + '%'; setText('avyGap', av.active ? `${Math.max(0, Math.round(av.gap))} m behind` : av.stress > 0.7 ? 'About to go' : ''); }
  const pr = $('prompt'), dev = input.device, msg = r.holding ? { keyboard: 'Hold W to drop in', gamepad: 'Push the left stick up to drop in', touch: 'Push the stick up to drop in' }[dev] : ''; pr.hidden = !msg; if (msg) setText('prompt', msg);
  audio.update(r, mode === 'play' && !finished, av, Math.min(1, sc.base * sc.mult / 9000 + sc.items.length * 0.06));
}

/* ------------------------------------------------------------------ frame pacing: snap to the display rate, scale resolution to hold it */
const perf = { per: 1 / 60, avg: 1 / 60, debt: 0, bad: 0, good: 0, cool: 3, tries: 0 };
function pace(raw) {
  if (raw < 0.05) perf.per += (clamp(raw, 1 / 165, 1 / 28) - perf.per) * 0.02;
  const n = Math.round(raw / perf.per); let dt = raw; if (n >= 1 && n <= 3 && Math.abs(raw - n * perf.per) < 0.22 * perf.per) dt = n * perf.per;
  perf.debt += raw - dt; const fix = clamp(perf.debt, -0.0006, 0.0006); perf.debt -= fix; if (Math.abs(perf.debt) > 0.05) perf.debt = 0; return clamp(dt + fix, 0.0001, 0.05);
}
function adapt(raw) {
  if (raw > 0.25) return; perf.avg += (raw - perf.avg) * 0.04; if (mode !== 'play' || debug.noAuto) return; perf.cool -= raw; if (perf.cool > 0) return;
  if (perf.avg > 1 / 50) { perf.bad += raw; perf.good = 0; } else { perf.good += raw; perf.bad = 0; }
  const P = gfx.post;
  if (perf.bad > 0.8) { perf.bad = 0; perf.cool = 1.6; if (P.scale > 0.66) P.setScale(P.scale - (perf.avg > 1 / 36 ? 0.2 : 0.1)); else if (opts.quality === 'auto' && gfx.quality > 0) { gfx.applyQuality(gfx.quality - 1); perf.cool = 3; } }
  else if (perf.good > 10 + perf.tries * 12 && P.scale < 1) { perf.good = 0; perf.tries++; P.setScale(Math.min(1, P.scale + 0.1)); perf.cool = 2; }
}

/* ------------------------------------------------------------------ loop */
let badgeT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0.0001, (now - last) / 1000), dt = pace(raw); last = now; adapt(raw);
  if (!sim || !world) { input.poll(dt, true); return; }
  const r = sim.rider, inp = input.poll(dt, mode !== 'play' || finished, r.mode !== 'air');
  if (jumpGuard) { if (inp.jump) inp.jump = false; else jumpGuard = false; }        // the press that started the run is not a jump
  const running = mode === 'play' && !debug.freeze; let fdt = 0;
  if (mode !== 'paused') time += dt;
  if (running) {
    slowT = Math.max(0, slowT - dt); slow = damp(slow, slowT > 0 ? 0.28 : 1, slowT > 0 ? 14 : 5, dt); fdt = dt * slow; acc += fdt;
    const act = finished ? { steer: 0, pitch: 0, roll: 0, jump: false, boost: false, brake: 0, grab: 0 } : inp; let n = 0;
    while (acc >= STEP && n < 12) { prevPos.copy(curPos); prevQ.copy(curQ); sim.step(act); curPos.set(r.pos.x, r.pos.y, r.pos.z); curQ.set(r.quat.x, r.quat.y, r.quat.z, r.quat.w); if (r.events.length || sim.avEvents.length || sim.score.events.length) handleEvents(); acc -= STEP; n++; }
    if (n === 12) acc = 0; if (timeLapse) gfx.setTOD(gfx.tod.t + dt * 0.4);
    badgeT += dt; if (badgeT > 0.3) { badgeT = 0; checkBadges(); }
    if (finishAt && time > finishAt && !finished) { checkBadges(); showResults(r.mode === 'buried'); }
  }
  const al = clamp(acc / STEP, 0, 1); pos.lerpVectors(prevPos, curPos, al); quat.slerpQuaternions(prevQ, curQ, al);
  const inMenu = mode === 'menu'; rig.root.visible = rig.scarf.visible = !inMenu;
  if (!inMenu) rig.update(r, pos, quat, mode === 'paused' ? 0 : fdt, time);
  if (inMenu) menuCamera(dt); else if (mode === 'play') { updateCamera(dt, inp.look || slowT > 0); if (running) emitFx(fdt); }
  const av = sim.av; whiteout = damp(whiteout, r.mode === 'buried' && !inMenu ? 0.86 : 0, 2.2, dt);
  fx.update(running ? fdt : 0, camera, inMenu ? camera.position : pos, inMenu ? null : av); world.update(time, dt, camera, false);
  gfx.render(time, inMenu ? _lk.copy(camera.position).setY(camera.position.y - 6) : pos, inMenu ? {} : { rush: mode === 'play' ? cam.rush : 0, frost: av.state === 'run' && r.mode !== 'buried' ? smooth(15, 1.5, av.gap) * 0.75 : 0, white: whiteout, desat: slowT > 0 ? 0.35 : 0 });
  if (mode === 'play' && !$('rear').hidden) drawRear();
  hudT += dt; if (hudT > 0.06 && mode === 'play') { hudT = 0; updateHud(); }
}

/* ------------------------------------------------------------------ menu */
function settingsState() { return { quality: opts.quality, sound: opts.sound, music: opts.music, cam: opts.cam, tod: gfx.tod.t, todText: gfx.fmtTime(gfx.tod.t) }; }
function renderPane() {
  for (const t of $('menuTabs').children) t.setAttribute('aria-selected', String(t.dataset.pane === pane)); const p = $('pane');
  p.innerHTML = pane === 'runs' ? UI.runsHTML(save, spec.id) : pane === 'badges' ? UI.badgesHTML(save) : pane === 'boards' ? UI.boardsHTML(save) : pane === 'controls' ? UI.controlsHTML(ctlTab) : UI.settingsHTML(settingsState(), spec, false);
  if (pane === 'boards') UI.paintBoards(p); p.scrollTop = 0; $('detail').hidden = pane !== 'runs'; if (pane === 'runs' && course && !loading) UI.drawStrip($('mapStrip'), course);
}
function renderDetail() { $('dBlurb').textContent = spec.blurb; $('dFacts').innerHTML = UI.factsHTML(spec, save.map(spec.id), course && course.spec === spec ? course : null); }
function applyBoard() { const b = BOARDS.find((q) => q.id === save.data.board) || BOARDS[0]; rig.setBoard(save.badgeCount() >= b.need ? b : BOARDS[0]); }
function autoQuality() { const coarse = matchMedia('(hover:none) and (pointer:coarse)').matches, px = innerWidth * innerHeight * Math.min(devicePixelRatio || 1, 2) ** 2, cores = navigator.hardwareConcurrency || 8; let gpu = ''; try { const g = renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); gpu = e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; } catch (_) { /* unknown */ } return /swiftshader|llvmpipe|basic render/i.test(gpu) ? 0 : coarse ? 1 : cores <= 4 || /intel(?!.*arc)/i.test(gpu) ? 1 : px > 9e6 ? 2 : 2; }
function setQuality(v) { opts.quality = v; gfx.applyQuality(v === 'auto' ? autoQuality() : +v); perf.cool = 2; perf.tries = 0; }
function keepOpts() { save.data.set = { ...opts }; save.commit(); }
const TOD = { tod1: [6.9, 'First light'], tod2: [12.5, 'Midday'], tod3: [16.9, 'Golden hour'], tod4: [22.6, 'Night ride'] };
function screen() { return !$('finish').hidden ? $('finish') : !$('pause').hidden ? $('pause') : mode === 'menu' ? $('menu') : null; }
function nav([dx, dy]) {
  const root = screen(); if (!root) return; const list = [...root.querySelectorAll('button,select,input')].filter((e) => !e.disabled && e.offsetParent !== null), cur = root.contains(document.activeElement) ? document.activeElement : null; if (!cur) { (list.find((e) => e.classList.contains('btn')) || list[0]).focus(); return; }
  if (dx && cur.type === 'range') { cur.value = +cur.value + dx * 0.5; cur.dispatchEvent(new Event('input', { bubbles: true })); return; } if (dx && cur.tagName === 'SELECT') { const i = clamp(cur.selectedIndex + dx, 0, cur.options.length - 1); if (i !== cur.selectedIndex) { cur.selectedIndex = i; cur.dispatchEvent(new Event('change', { bubbles: true })); } return; }
  const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best = null, bs = 1e9;
  for (const e of list) { if (e === cur) continue; const b = e.getBoundingClientRect(), x = clamp(ax, b.left, b.right) - ax, y = b.top + b.height / 2 - ay, along = dx ? (b.left + b.width / 2 - ax) * dx : y * dy, off = dx ? Math.abs(y) : Math.abs(x); if (along < 4) continue; const s = along + off * 2.5; if (s < bs) { bs = s; best = e; } } if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); audio.sfx.ui(); }
}
function onAction(a, arg) {
  if (a === 'padConnected') { UI.toast(`${arg} connected`); ctlTab = 'gamepad'; if (pane === 'controls') renderPane(); return; } if (a === 'padDisconnected') { UI.toast('Controller disconnected'); pause(); return; }
  if (a === 'nav') return nav(arg); const root = screen();
  if (a === 'confirm') { if (!root) return; const e = root.contains(document.activeElement) ? document.activeElement : root.querySelector('.btn:not(:disabled)'); if (e) e.click(); return; }
  if (a === 'back') { if (mode === 'paused') play(); else if (mode === 'menu') { pane = 'runs'; renderPane(); } else if (finished) toMenu(); return; }
  if (a === 'tab') { if (mode === 'menu') { const k = [...$('menuTabs').children], i = (k.findIndex((t) => t.dataset.pane === pane) + arg + k.length) % k.length; pane = k[i].dataset.pane; renderPane(); k[i].focus(); } return; }
  if (a === 'pause') { if (mode === 'play') pause(); else if (mode === 'paused') play(); return; }
  if (mode === 'menu') return; if (a === 'restart') { restart(); return; } if (mode !== 'play') return;
  if (a === 'mute') { opts.sound = !opts.sound; audio.setOn(opts.sound); keepOpts(); UI.toast(opts.sound ? 'Sound on' : 'Sound off'); } else if (a === 'hud') { hudOff = !hudOff; $('hud').classList.toggle('off', hudOff); }
  else if (a === 'quality') { setQuality((gfx.quality + 1) % 4); keepOpts(); UI.toast(`Graphics: ${gfx.QUALITY[gfx.quality].name}`); debug.fps = true; } else if (a === 'timelapse') { timeLapse = !timeLapse; UI.toast(timeLapse ? 'Time-lapse on' : 'Time-lapse off'); } else if (TOD[a]) { gfx.setTOD(TOD[a][0]); UI.toast(TOD[a][1]); }
}
document.addEventListener('click', (e) => {
  const t = e.target.closest ? e.target.closest('button') : null; if (!t) return;
  if (t.dataset.pane) { pane = t.dataset.pane; if (pane === 'controls') ctlTab = input.device; renderPane(); } else if (t.dataset.ctl) { ctlTab = t.dataset.ctl; renderPane(); const f = $('ctl-' + ctlTab); if (f) f.focus(); }
  else if (t.dataset.run) { const id = t.dataset.run; for (const b of document.querySelectorAll('.run')) b.setAttribute('aria-current', String(b === t)); if (id !== spec.id || loading) loadMap(id); else if (e.detail === 0 && !loading) $('startBtn').focus(); }
  else if (t.dataset.board) { save.data.board = t.dataset.board; save.commit(); applyBoard(); renderPane(); $('board-' + save.data.board).focus(); }
});
document.addEventListener('dblclick', (e) => { const t = e.target.closest && e.target.closest('.run'); if (t && t.dataset.run === spec.id && !loading) restart(); });
document.addEventListener('change', (e) => { const v = e.target.value; switch (e.target.id) { case 'setQ': setQuality(v === 'auto' ? v : +v); keepOpts(); break; case 'setSnd': opts.sound = v === '1'; audio.setOn(opts.sound); keepOpts(); break; case 'setMus': opts.music = v === '1'; audio.setMusic(opts.music); keepOpts(); break; case 'setCam': opts.cam = v; keepOpts(); break; case 'setFrom': restart(+v); break; default: } });
document.addEventListener('input', (e) => { if (e.target.id === 'setTod') { gfx.setTOD(+e.target.value); $('todOut').textContent = gfx.fmtTime(gfx.tod.t); timeLapse = false; } });
$('startBtn').addEventListener('click', () => restart()); $('resumeBtn').addEventListener('click', play); $('restartBtn').addEventListener('click', () => restart()); $('menuBtn').addEventListener('click', toMenu); $('againBtn').addEventListener('click', () => restart()); $('finMenuBtn').addEventListener('click', toMenu); $('pauseBtn').addEventListener('click', pause);
$('nextBtn').addEventListener('click', () => { const i = MAPS.findIndex((m) => m.id === spec.id), n = MAPS[(i + 1) % MAPS.length]; toMenu(); loadMap(n.id); renderPane(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }); addEventListener('blur', () => { if (input && input.device === 'keyboard') pause(); });
addEventListener('resize', () => { if (mode === 'menu' && course && !loading) UI.drawStrip($('mapStrip'), course); });

/* ------------------------------------------------------------------ boot */
(async () => {
  const q = new URLSearchParams(location.search);
  input = createInput({ canvas, touchRoot: $('touch'), onAction, onDevice: (d) => { document.body.classList.toggle('touch', d === 'touch'); $('touch').hidden = !(d === 'touch' && mode === 'play' && !finished); if (d === 'keyboard' || d === 'gamepad') ctlTab = d; } });
  document.body.classList.toggle('touch', input.device === 'touch'); ctlTab = input.device;
  if (q.has('q')) { setQuality(+q.get('q')); debug.noAuto = true; } else setQuality(opts.quality);
  applyBoard(); spec = mapById(q.get('map') || save.data.last); renderPane(); renderDetail(); requestAnimationFrame(frame);
  await loadMap(spec.id); $('startBtn').focus();
})().catch((err) => { console.error(err); $('loadText').textContent = 'This device could not start WebGL 2. Try a recent browser.'; });

window.__game = { debug, gfx, fx, cam, audio, save, loadMap, restart, play, pause, toMenu, perf, get sim() { return sim; }, get rider() { return sim && sim.rider; }, get course() { return course; }, get mode() { return mode; }, get input() { return input; }, get loading() { return loading; }, get world() { return world; },
  /** test hook: run the real simulation n steps with a fixed input, drawing nothing */
  sim_(n, inp) { const base = { steer: 0, pitch: 0, roll: 0, jump: false, boost: false, brake: 0, grab: 0 }, r = sim.rider; for (let i = 0; i < n; i++) { sim.step(Object.assign({}, base, typeof inp === 'function' ? inp(r, sim) : inp)); if (i % 2 === 0) { pos.set(r.pos.x, r.pos.y, r.pos.z); emitFx(STEP * 2); if (i % 40 === 0) fx.trail.flush(pos.x, pos.z); } if (r.events.length || sim.avEvents.length || sim.score.events.length) handleEvents(); } curPos.set(r.pos.x, r.pos.y, r.pos.z); prevPos.copy(curPos); curQ.set(r.quat.x, r.quat.y, r.quat.z, r.quat.w); prevQ.copy(curQ); return { d: r.d, mode: r.mode, v: r.speed }; } };
