// The renderer: owns the WebGL context, arena, fighters, effects, camera and post-processing.
import { createGL, program, use, setU, bindTex, mesh, draw, target } from './gl.js';
import * as G from './shaders.js';
import { STAGES, buildStage, SB, T } from './stages.js';
import { Actor } from './actor.js';
import { FX } from './fx.js';
import { Camera, invert } from './camera.js';
import { mat, mmul, hex, clamp, mix, norm } from './math.js';

const SQ = h => hex(h).map(v => v * v);
export const QUALITY = {
  low: { dpr: 1, max: 0.9e6, msaa: 0, bloom: 3, refl: 0, parts: 0.45, ghosts: 0 },
  medium: { dpr: 1.5, max: 1.6e6, msaa: 0, bloom: 4, refl: 0.35, parts: 0.75, ghosts: 1 },
  high: { dpr: 2, max: 2.6e6, msaa: 4, bloom: 5, refl: 0.5, parts: 1, ghosts: 1 },
};
export class Scene {
  constructor(canvas, q = 'high') {
    const gl = this.gl = createGL(canvas); if (!gl) throw new Error('webgl2'); this.canvas = canvas; this.lost = false;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; }); canvas.addEventListener('webglcontextrestored', () => this.onrestore?.());
    const P = (v, f, n) => program(gl, v, f, n);
    this.pr = { fighter: P(G.FIGHTER_VS, G.FIGHTER_FS, 'fighter'), ghost: P(G.FIGHTER_VS, G.GHOST_FS, 'ghost'), outline: P(G.OUTLINE_VS, G.OUTLINE_FS, 'outline'), shadow: P(G.SHADOW_VS, G.SHADOW_FS, 'shadow'), stage: P(G.STAGE_VS, G.STAGE_FS, 'stage'), floor: P(G.FLOOR_VS, G.FLOOR_FS, 'floor'), sky: P(G.QUAD_VS, G.SKY_FS, 'sky'), part: P(G.PART_VS, G.PART_FS, 'part'), rib: P(G.RIB_VS, G.RIB_FS, 'rib'), bright: P(G.QUAD_VS, G.BRIGHT_FS, 'bright'), down: P(G.QUAD_VS, G.DOWN_FS, 'down'), up: P(G.QUAD_VS, G.UP_FS, 'up'), final: P(G.QUAD_VS, G.FINAL_FS, 'final') };
    this.cam = new Camera(); this.fx = new FX(); this.actors = []; this.quad = gl.createVertexArray(); this.setQuality(q); this.scale = 1; this.t = 0; this.post = { impact: 0, impactC: [1, 1, 1], flash: 0, flashC: [1, 1, 1], rad: 0, ca: 0, lines: 0 }; this.reduce = { flash: false, motion: false }; this.dt = 0; this.fade = 0; this.wash = 0;
    // instance buffer for particles
    this.pb = gl.createBuffer(); this.pv = gl.createVertexArray(); gl.bindVertexArray(this.pv); gl.bindBuffer(gl.ARRAY_BUFFER, this.pb); gl.bufferData(gl.ARRAY_BUFFER, this.fx.data.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(i, 1); }
    this.rd = new Float32Array(9 * 1400); this.rb = gl.createBuffer(); this.rv = gl.createVertexArray(); gl.bindVertexArray(this.rv); gl.bindBuffer(gl.ARRAY_BUFFER, this.rb); gl.bufferData(gl.ARRAY_BUFFER, this.rd.byteLength, gl.DYNAMIC_DRAW); for (const [i, n, o] of [[0, 3, 0], [7, 2, 12], [2, 4, 20]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, o); } gl.bindVertexArray(null);
    this.white = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.white); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    this.props = this.makeProps(); this.setStage(0);
  }
  makeProps() {
    const mk = f => { const b = new SB(); f(b); return mesh(this.gl, b.data()); };
    return {
      hare: mk(b => { b.paint('#5a7a34').ball([0, 0.3, 0], [0.2, 0.19, 0.34], { nu: 9, nv: 7, flat: true }); b.paint('#7a5a34').ball([0, 0.5, 0.3], [0.13, 0.13, 0.17], { nu: 8, nv: 6, flat: true }); for (const s of [-1, 1]) { b.paint('#6a9a3a').spike([s * 0.06, 0.58, 0.24], [s * 0.25, 1, -0.7], 0.42, 0.06, { flatten: 0.4, n: 5 }); b.paint('#d8ff7a', { e: 1 }).ball([s * 0.09, 0.54, 0.41], 0.028, { nu: 6, nv: 5 }); b.paint('#4a3a22').spike([s * 0.12, 0.2, -0.2], [s * 0.2, -0.5, -0.8], 0.34, 0.07, { n: 5 }).spike([s * 0.1, 0.22, 0.2], [s * 0.1, -0.6, 0.7], 0.3, 0.05, { n: 5 }); } b.paint('#8a3a5a'); for (let i = 0; i < 9; i++) { const a = i * 2.4; b.spike([Math.cos(a) * 0.13, 0.42 + Math.sin(i) * 0.04, -0.26 + i * 0.06], [Math.cos(a) * 0.7, 1, -0.4], 0.17, 0.03, { n: 4 }); } }),
      thorn: mk(b => { b.paint('#4a6a2a'); b.spike([0, -0.1, 0], [0, 1, 0], 1.1, 0.13, { n: 6, bend: [0.28, 0, 0], seg: 6 }); b.paint('#a8d85a'); for (let i = 0; i < 6; i++) b.spike([0.03 * i, 0.12 + i * 0.13, 0], [i % 2 ? 1 : -1, 0.5, (i % 3) - 1], 0.17, 0.035, { n: 4 }); b.paint('#ff9ac8', { e: 0.4 }).ball([0.25, 0.86, 0.02], 0.06, { nu: 6, nv: 5, flat: true }); }),
      seed: mk(b => { b.paint('#8a5a2a').gem([0, 0.12, 0], 0.1, 0.24, { n: 6 }); b.paint('#c8ff6a', { e: 0.8 }).spike([0, 0.2, 0], [0.2, 1, 0], 0.2, 0.03, { n: 5 }).spike([0, 0.2, 0], [-0.3, 0.8, 0.1], 0.15, 0.03, { n: 5 }); }),
    };
  }
  setQuality(q) { this.qn = q; this.q = QUALITY[q] || QUALITY.high; this.fx.q = this.q.parts; if (this.w) this.resize(this.cw, this.ch, true); }
  resize(cw, ch, force) {
    this.cw = cw; this.ch = ch; const d = Math.min(this.q.dpr, globalThis.devicePixelRatio || 1); let w = cw * d, h = ch * d; const k = Math.min(1, Math.sqrt(this.q.max / (w * h))) * this.scale; w = Math.max(2, Math.round(w * k)); h = Math.max(2, Math.round(h * k)); if (!force && w === this.w && h === this.h) return; this.w = w; this.h = h; this.canvas.width = w; this.canvas.height = h; const gl = this.gl;
    this.main?.free(); this.refl?.free(); this.bl?.forEach(b => b.free()); this.main = target(gl, w, h, { hdr: true, depth: true, msaa: this.q.msaa }); this.refl = this.q.refl ? target(gl, Math.ceil(w * this.q.refl), Math.ceil(h * this.q.refl), { hdr: true, depth: true }) : null; this.bl = []; for (let i = 0, a = w, b = h; i < this.q.bloom; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.bl.push(target(gl, a, b, { hdr: true })); } gl._cur = null; this.cam.asp = w / h;
  }
  setScale(s) { this.scale = clamp(s, 0.45, 1); this.resize(this.cw, this.ch); }
  setStage(i) {
    const s = STAGES[i % STAGES.length]; if (this.stage === s) return; const gl = this.gl; this.sm?.free(); this.dyn?.forEach(d => d.mesh.free()); this.fm?.free(); this.stage = s; const b = buildStage(s); this.sm = mesh(gl, b.data); this.dyn = b.dyn.map(d => ({ mesh: mesh(gl, d.data), m: d.m }));
    const quad = (z0, y, z1 = 14) => ({ pos: new Float32Array([-70, y, z1, 70, y, z1, 70, y, z0, -70, y, z0]), idx: [0, 1, 2, 0, 2, 3] }); this.fm = mesh(gl, quad(s.floor.z0, 0)); this.sea?.free(); this.sea = s.sea || s.cloudsea ? mesh(gl, quad(-150, s.sea ? -2.2 : -7)) : null;
    this.fx.dustC = { rooftops: '#e8b89a', elderwood: '#a8b890', dunes: '#f0d0a0', throne: '#8a7078', stormdeck: '#c8dce4', station: '#a8c0e0' }[s.id] || '#cbbfb2'; this.fx.clear(); for (let k = 0; k < 90; k++) { this.fx.ambient(s.amb, s.ambCol, this.cam.at, 0.05, s.wind); this.fx.step(0.05); }
  }
  setFighters(list) { // [[id, pal], ...]; keeps matching actors
    const old = this.actors; this.actors = list.map(([id, pal], i) => { const o = old[i]; if (o && o.id === id && o.pal === (pal || 0)) { old[i] = null; o.fresh = true; o.key = ''; return o; } return new Actor(this.gl, id, pal || 0); }); old.forEach(o => o?.free()); this.fx.clear();
  }
  // one simulation tick (60 Hz): effects and event reactions
  tick(m, events) {
    this.m = m; this.actors.forEach((a, i) => { const f = m.p[i]; if (!f) return; a.x0 = a.x1 ?? f.x; a.y0 = a.y1 ?? f.y; a.x1 = f.x; a.y1 = f.y; if (Math.abs(a.x1 - a.x0) > 60) { a.x0 = f.x; a.y0 = f.y; } }); const F = this.fx, C = this.cam, X = this.post, q = this.reduce.flash;
    for (const e of events) { F.event(e, m, this.actors); const big = e.type === 'hit' && (e.power >= 3 || e.dmg >= 90); if (e.type === 'hit') { C.punch = Math.max(C.punch, clamp(e.power * 0.4, 0.2, 1.6)); if (big && !q && this.t - (this.lastImp ?? -9) > 0.7) { this.lastImp = this.t; X.impact = Math.max(X.impact, 2); X.impactC = [1, 1, 1]; X.ca = 0.012; X.rad = 0.05; this.focus(e); } } else if (e.type === 'ko') { X.impact = q ? 0 : 7; this.lastImp = this.t; X.impactC = [1, 1, 1]; X.rad = 0.16; X.ca = 0.02; C.punch = 2.4; this.focus(e); } else if (e.type === 'super') { X.lines = 1; X.rad = 0.1; } else if (e.type === 'perfect' || e.type === 'burst') { X.ca = 0.014; X.rad = 0.08; C.punch = 1; this.focus(e); if (!q) X.flash = 0.25; X.flashC = [0.7, 1, 1]; } else if (e.type === 'guardCrush') { X.ca = 0.02; C.punch = 1.4; this.focus(e); } else if (e.type === 'round') this.actors.forEach(a => { a.fresh = true; a.key = ''; }); }
    F.frame(m, this.actors, 1 / 60, this.t); F.ambient(this.stage.amb, this.stage.ambCol, C.at, 1 / 60, this.stage.wind);
    X.lines = m.superFreeze > 0 ? 1 : X.lines * 0.8; X.rad *= 0.85; X.ca *= 0.88; X.flash *= 0.8; X.impact = Math.max(0, X.impact - 1);
    if (this.q.ghosts) this.actors.forEach((a, i) => { const f = m.p[i]; if (!f) return; a.ghosts = (a.ghosts || []).filter(g => (g.t += 1 / 60) < 0.24); const mv = f.move; if (m.hitstop <= 0 && m.superFreeze <= 0 && (['dash', 'airdash'].includes(f.state) || (mv && (mv.ex || mv.super || mv.lunge > 7) && f.state === 'attack')) && m.frame % 4 === 0) a.ghosts.push({ s: a.skin.slice(), w: a.world.slice(), t: 0, d: a.dir, c: SQ(mv?.ex ? '#ffd35a' : a.colors.aura) }); });
  }
  focus(e) { const p = this.cam.project([(e.x ?? 800) / 100 - 8, (e.y ?? 90) / 100, 0]); this.cen = [clamp(p[0]), clamp(1 - p[1])]; }

  // draw one frame. al: sub-tick 0..1, dt: wall seconds
  render(m, al, dt, opt = {}) {
    if (this.lost || !this.main) return; const gl = this.gl, S = this.stage, C = this.cam; dt = Math.min(dt, 0.05); this.bare = opt.bare || null; this.t += opt.paused ? 0 : dt; const frozen = m.hitstop > 0, sf = m.superFreeze > 0; const slow = m.slowmo > 0 ? 0.33 : 1; const adt = opt.paused ? 0 : frozen ? 0 : dt * slow;
    this.actors.forEach((a, i) => {
      const f = m.p[i]; if (!f) return; const turn = opt.turn ? opt.turn[i] : f.state === 'victory' ? 0.85 * clamp(f.anim / 14) : m.phase === 'intro' && m.round === 1 ? 0.5 * clamp((m.phaseTimer - 30) / 12) : sf && m.superBy === i ? 0.35 : 0; a.turn = opt.turn ? turn : (a.turn || 0) + (turn - (a.turn || 0)) * Math.min(1, dt * 12);
      a.update(f, this.t, sf && m.superBy !== i ? 0 : adt, al, { wind: S.wind, z: opt.z?.[i] || 0, snap: opt.snap, face: opt.faces?.[i] });
      if (frozen && ['hitstun', 'juggle', 'blockstun', 'thrown', 'ko'].includes(f.state)) a.world[12] += Math.sin(this.t * 150) * Math.min(0.045, m.hitstop * 0.006);
      a.flash = f.flash > 0 && !this.reduce.flash ? clamp(f.flash / 6) * (m.p[1 - i]?.move?.super ? 0.14 : 0.3) : 0; const mv = f.state === 'attack' ? f.move : null; const au = mv?.super || (sf && m.superBy === i) ? 1 : mv?.ex ? 0.8 : f.boss ? 0.35 : f.meter >= 100 ? 0.25 + 0.12 * Math.sin(this.t * 6) : 0; a.aura += (au - a.aura) * Math.min(1, dt * 14); a.auraC = SQ(mv?.ex ? '#ffc83a' : f.boss && au < 0.5 ? '#ff5a1c' : a.colors.aura).map(v => v * 1.8);
    });
    C.reduce = this.reduce.motion; C.update(m, this.actors, opt.paused ? 0 : dt, opt); const sway = S.rock && !this.reduce.motion ? Math.sin(this.t * 0.7) * S.rock : 0; C.finish(sway);
    const [PL, PC] = this.fx.topLights(); let dim = this.fx.dim; if (S.storm && !this.reduce.flash) { const k = (this.t % 7.3); this.bolt = k < 0.09 || (k > 0.16 && k < 0.22) ? 1 : 0; }
    const L = { ...(this.bare ? PORTRAIT : S.light), uEye: C.e, uPL: PL, uPLc: PC, uDim: dim, uTime: this.t }; if (this.bolt) L.uAmb = L.uAmb.map(v => v * 2.4); this.L = L;
    // reflections
    const wantR = !this.bare && this.refl && S.floor.gloss > 0.25 && dim < 0.98;
    if (wantR) { const R = this.refl; R.bind(); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); const M = mat(); M[5] = -1; const VP = mmul(mat(), C.VP, M); this.world(VP, true); }
    const T0 = this.main; T0.bind(); gl.colorMask(true, true, true, true); gl.depthMask(true); gl.clearColor(...(this.bare || S.light.uFog), 1); gl.clearStencil(0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT); this.world(C.VP, false, wantR); T0.resolve(); this.composite(opt);
  }
  sky(VP) { const gl = this.gl, s = this.stage.sky; gl.depthMask(false); gl.disable(gl.CULL_FACE); const V = this.cam.Vw.slice(); V[12] = V[13] = V[14] = 0; const inv = invert(mmul(mat(), this.cam.P, V)); use(gl, this.pr.sky, { uMode: 0, uStars: 0, uClouds: 0, uAurora: 0, uCloud: [1, 1, 1], ...s, uInv: inv, uTime: this.t, uDim: this.fx.dim }); gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true); }
  world(VP, mir, refl) {
    const gl = this.gl, S = this.stage, L = this.L, pr = this.pr; gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); const cw = (d, on = true) => { gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace((d < 0) !== mir ? gl.CW : gl.CCW); void on; };
    if (this.bare) { this.chars(VP, mir, cw); return; }
    this.sky(VP);
    use(gl, pr.stage, { ...L, uVP: VP, uWorld: ID, uWind: S.wind, uGlow: 2.6, uAlpha: 1, uTintC: [1, 1, 1], uClipY: mir ? 1 : 0 }); gl.disable(gl.CULL_FACE); draw(gl, this.sm); for (const d of this.dyn) { setU(gl, pr.stage, { uWorld: d.m(this.t) }); draw(gl, d.mesh); }
    for (const h of this.fx.hare || []) { const w = T(h.x, h.y, 0.05, h.d * Math.PI / 2, -h.a, 0); setU(gl, pr.stage, { uWorld: w }); draw(gl, this.props.hare); } for (const s of this.fx.seeds || []) { setU(gl, pr.stage, { uWorld: T(s.x, (s.k - 1) * 0.1, 0.05, this.t) }); draw(gl, this.props.seed); }
    for (const t of this.fx.thorns || []) { const k = Math.min(1, t.t * 9) * (t.t > 0.55 ? 1 - (t.t - 0.55) / 0.25 : 1), w = T(t.x, 0, t.z, t.y, 0, t.r); for (let i = 0; i < 12; i++) w[i] *= (i > 3 && i < 8 ? k : 0.6 + 0.4 * k) * t.h; setU(gl, pr.stage, { uWorld: w }); draw(gl, this.props.thorn); }
    if (!mir) {
      if (refl) { bindTex(gl, 1, this.refl.tex); } else bindTex(gl, 1, this.white); const f = S.floor; const fu = { ...L, uVP: VP, uReflT: 1, uRes: [this.w, this.h], uGloss: f.gloss };
      if (this.sea) { use(gl, pr.floor, { ...fu, uRefl: 0, uType: S.sea ? 10 : 11, uA: S.sea ? hex('#17384c') : hex('#a8ccec'), uB: S.sea ? hex('#2a5f78') : hex('#ffffff'), uC: S.sea ? hex('#d8f0f4') : hex('#c8e0f4') }); draw(gl, this.sea); }
      use(gl, pr.floor, { ...fu, uRefl: refl ? 1 : 0, uType: f.type, uA: hex(f.a), uB: hex(f.b), uC: hex(f.c) }); draw(gl, this.fm);
      // shadows: stencil keeps overlaps from doubling up
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); gl.depthMask(false); use(gl, pr.shadow, { uVP: VP, uKeyDir: S.light.uKeyDir, uA: mix(0.62, 0.2, this.fx.dim), uCol: SQ(S.shadow) }); for (const a of this.actors) { if (a.hide) continue; setU(gl, pr.shadow, { uBones: a.skin, uWorld: a.world }); draw(gl, a.mesh); } gl.disable(gl.STENCIL_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
    }
    this.chars(VP, mir, cw);
    // transparent
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    if (!mir) for (const a of this.actors) for (const g of a.ghosts || []) { cw(g.d); use(gl, pr.ghost, { uVP: VP, uWorld: g.w, uBones: g.s, uEye: L.uEye, uCol: g.c, uA: 0.9 * (1 - g.t / 0.24) }); draw(gl, a.mesh); }
    gl.disable(gl.CULL_FACE); this.parts(VP); gl.depthMask(true); gl.disable(gl.BLEND);
  }
  chars(VP, mir, cw) {
    const gl = this.gl, L = this.L, pr = this.pr;
    for (const a of this.actors) { if (a.hide) continue; cw(a.dir); const c = a.face % 4, r = Math.floor(a.face / 4); bindTex(gl, 0, a.tex); use(gl, pr.fighter, { ...L, uVP: VP, uWorld: a.world, uBones: a.skin, uFace: 0, uCell: [c, r], uFlash: a.flash, uFlashCol: a.flashC || [1.3, 1.2, 1.1], uFade: a.fade, uGlow: 2.6, uAura: a.auraC || [0, 0, 0], uAuraK: a.aura, uClipY: mir ? 1 : 0 }); draw(gl, a.mesh); }
    if (!mir) { gl.enable(gl.CULL_FACE); for (const a of this.actors) { if (a.hide) continue; cw(a.dir); gl.cullFace(gl.FRONT); use(gl, pr.outline, { uVP: VP, uWorld: a.world, uBones: a.skin, uEye: L.uEye, uW: 1, uFocal: 0.0016 * (this.cam.fov / 30), uTint: [1, 1, 1], uFlash: a.flash, uFlashCol: [2, 2, 2], uFade: a.fade, uClipY: 0 }); draw(gl, a.mesh); } gl.cullFace(gl.BACK); }
  }
  parts(VP) {
    const gl = this.gl, F = this.fx; const d = F.pack(); let n = 0; const m = []; for (const r of F.rib) { const c = r.write(this.rd, n * 9); m.push([n, c]); n += c; }
    if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, this.rb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.rd.subarray(0, n * 9)); use(gl, this.pr.rib, { uVP: VP }); gl.bindVertexArray(this.rv); gl.drawArrays(gl.TRIANGLES, 0, n); }
    if (F.n) { gl.bindBuffer(gl.ARRAY_BUFFER, this.pb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d); use(gl, this.pr.part, { uVP: VP, uRight: this.cam.right, uUp: this.cam.up }); gl.bindVertexArray(this.pv); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, F.n); }
  }
  composite(opt) {
    const gl = this.gl, B = this.bl, X = this.post, S = this.stage, g = S.grade; gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.bindVertexArray(this.quad); const pass = (P, t, src, u) => { t.bind(); bindTex(gl, 0, src.tex); use(gl, P, { uT: 0, uPx: [1 / src.w, 1 / src.h], ...u }); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    pass(this.pr.bright, B[0], this.main); for (let i = 1; i < B.length; i++) pass(this.pr.down, B[i], B[i - 1]); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = B.length - 1; i > 0; i--) pass(this.pr.up, B[i - 1], B[i], { uK: 0.8 }); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h); bindTex(gl, 0, this.main.tex); bindTex(gl, 1, B[0].tex); const mo = this.reduce.motion ? 0.3 : 1; const imp = X.impact > 0 && !this.reduce.flash ? (X.impact % 4 >= 2 ? 2 : 1) : 0;
    use(gl, this.pr.final, { uT: 0, uB: 1, uPx: [1 / this.w, 1 / this.h], uBloom: 0.2, uVig: 0.34 + this.fx.dim * 0.25 + (opt.vig || 0), uCA: X.ca * mo, uRad: X.rad * mo, uSat: g.sat * (opt.sat ?? 1), uTime: this.t, uImpact: imp, uFxaa: this.q.msaa ? 0 : 1, uLines: X.lines * 0.7 * mo, uLineC: (this.m && this.m.superBy >= 0 && this.actors[this.m.superBy]?.auraC) || [1, 1, 1], uExp: 1.0, uGrain: 0.02, uCen: this.cen || [0.5, 0.5], uLift: g.lift, uGain: g.gain.map(v => v * (opt.gain ?? 1)), uFlashC: imp ? X.impactC : X.flashC, uFlashK: X.flash }); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  snap() { this.actors.forEach(a => { a.fresh = true; }); }
}
const ID = mat();
const PORTRAIT = { uKeyDir: norm([-0.5, 0.6, 0.7]), uKeyCol: [1.05, 1, 0.95], uAmb: [0.34, 0.33, 0.42], uAmbLow: [0.2, 0.16, 0.24], uRim: [1.6, 1.3, 1], uFog: [0, 0, 0], uFogR: [50, 90] };
