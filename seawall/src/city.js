// The living city: traffic to dodge or hold on to, people on foot, other skaters on the same physics as you, and security.
import * as THREE from 'three';
import { newHit } from './collide.js';
import { Skater, STEP, ASSIST } from './skater.js';
import { Pose, Ragdoll } from './pose.js';
import { Person, LOOKS } from './human.js';
const V3 = THREE.Vector3, clamp = (x, a, b) => x < a ? a : x > b ? b : x, UP = new V3(0, 1, 0), t1 = new V3(), t2 = new V3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), ONE = new V3(1, 1, 1), h = newHit();
const seeded = (k) => () => (k = (k * 16807) % 2147483647) / 2147483647;

// A closed loop with rounded corners, sampled by distance
export class Loop {
  constructor(pts, r = 1) { const P = [], n = pts.length; for (let i = 0; i < n; i++) { const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n], u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), k = Math.min(r, lu / 2, lv / 2); const p = [b[0] + u[0] / lu * k, b[1] + u[1] / lu * k], q = [b[0] + v[0] / lv * k, b[1] + v[1] / lv * k]; for (let j = 0; j <= 8; j++) { const t = j / 8, s = 1 - t; P.push([s * s * p[0] + 2 * s * t * b[0] + t * t * q[0], s * s * p[1] + 2 * s * t * b[1] + t * t * q[1]]); } } this.p = P; this.c = [0]; for (let i = 0; i < P.length; i++) { const q = P[(i + 1) % P.length]; this.c.push(this.c[i] + Math.hypot(q[0] - P[i][0], q[1] - P[i][1])); } this.len = this.c[P.length]; }
  at(s, o) { s = ((s % this.len) + this.len) % this.len; let a = 0, b = this.p.length; while (b - a > 1) { const m = (a + b) >> 1; this.c[m] <= s ? a = m : b = m; } const p = this.p[a], q = this.p[(a + 1) % this.p.length], L = this.c[a + 1] - this.c[a] || 1, k = (s - this.c[a]) / L; o.x = p[0] + (q[0] - p[0]) * k; o.z = p[1] + (q[1] - p[1]) * k; o.dx = (q[0] - p[0]) / L; o.dz = (q[1] - p[1]) / L; return o; }
}

export class Traffic {
  constructor(roads, col) { this.col = col; this.cars = []; roads.forEach((r) => { const L = new Loop(r.pts, r.r || 2.5); for (let i = 0; i < r.n; i++) this.cars.push({ L, s: L.len * i / r.n, v: r.speed, vm: r.speed * (0.92 + (i % 3) * 0.08), x: 0, y: 0, z: 0, dx: 0, dz: 1, px: 0, py: 0, pz: 0, pit: 0, honk: 0, c: i % 5, slope: 0 }); }); this.cars.forEach((c, i) => { c.i = i; c.L.at(c.s, c); this.floor(c, true); c.px = c.x; c.py = c.y; c.pz = c.z; }); }
  floor(c, snap) { const g = (k) => this.col.ray(c.x + c.dx * k, (snap ? 30 : c.y + 2.5), c.z + c.dz * k, 0, -1, 0, snap ? 60 : 5, h) ? h.p.y : c.y; const a = g(1.33), b = g(-1.33); c.ty = (a + b) / 2; c.tp = Math.atan2(a - b, 2.66); if (snap) { c.y = c.ty; c.pit = c.tp; } }
  step(dt, s) {
    for (const c of this.cars) {
      c.px = c.x; c.py = c.y; c.pz = c.z; let want = c.vm; const K = this.cars; for (const o of K) if (o !== c && o.L === c.L) { const d = ((o.s - c.s) % c.L.len + c.L.len) % c.L.len; if (d < 16) want = Math.min(want, Math.max(0, (d - 6) * 0.9)); }
      const cv = Math.abs(c.turn || 0); if (cv > 0.1) want = Math.min(want, 3.6); if (s) { const rx = s.P.x - c.x, rz = s.P.z - c.z, f = rx * c.dx + rz * c.dz, l = Math.abs(rx * c.dz - rz * c.dx); if (f > 1.5 && f < 5 + c.v * 1.1 && l < 1.35 && Math.abs(s.P.y - c.y) < 2) { want = Math.min(want, Math.max(0, (f - 4.2) * 0.9)); if (c.v > 2 && c.honk <= 0 && s.speed < 3) { c.honk = 4; this.onHonk?.(c); } } } c.honk -= dt;
      c.v += clamp(want - c.v, -9 * dt, 2.6 * dt); c.s += c.v * dt; const ox = c.dx, oz = c.dz; c.L.at(c.s, c); const mx = ox + (c.dx - ox) * Math.min(1, dt * 7), mz = oz + (c.dz - oz) * Math.min(1, dt * 7), l = Math.hypot(mx, mz) || 1; c.turn = (ox * c.dz - oz * c.dx); c.dx = mx / l; c.dz = mz / l; if ((c.fl = (c.fl || 0) + 1) % 12 === c.i % 12) this.floor(c); c.y += (c.ty - c.y) * Math.min(1, dt * 9); c.pit += (c.tp - c.pit) * Math.min(1, dt * 7);
      if (s) this.touch(c, s, dt);
    }
  }
  // the skater as a point against each car's box
  touch(c, s, dt) {
    const rx = s.P.x - c.x, rz = s.P.z - c.z; if (rx * rx + rz * rz > 16 || s.mode === 'bail' || s.mode === 'plant') return; const f = rx * c.dx + rz * c.dz, l = rx * c.dz - rz * c.dx, dy = s.P.y - c.y;
    if (s.tow?.c === c) return; const R = s.mode === 'walk' ? 0.26 : 0.2; if (Math.abs(f) > 2.12 + R || Math.abs(l) > 0.9 + R || dy > 1.25 || dy < -1) return;
    const df = 2.12 + R - Math.abs(f), dl = 0.9 + R - Math.abs(l); let nx, nz, d; if (df < dl) { const k = Math.sign(f) || 1; nx = c.dx * k; nz = c.dz * k; d = df; } else { const k = Math.sign(l) || 1; nx = c.dz * k; nz = -c.dx * k; d = dl; }
    const cx = c.dx * c.v, cz = c.dz * c.v, vn = -((s.V.x - cx) * nx + (s.V.z - cz) * nz); s.P.x += nx * d; s.P.z += nz * d; if (vn <= 0) return;
    if (vn > (s.assist === ASSIST.easy ? 6.5 : 4.5)) { s.V.x += nx * vn * 1.15 + cx * 0.3; s.V.z += nz * vn * 1.15 + cz * 0.3; s.V.y += 2.2; if (s.mode === 'grind') s.gr = null; s.bail('Hit by a car', vn, new V3(nx, 0, nz)); this.onHonk?.(c); } else { s.V.x += nx * vn * 1.1; s.V.z += nz * vn * 1.1; if (vn > 1) s.emit('bonk', { v: vn }); }
    void dt;
  }
  // bumper within reach of a held hand?
  grabbable(s) { let best = null, bd = 9; for (const c of this.cars) { const rx = s.P.x - c.x, rz = s.P.z - c.z, f = rx * c.dx + rz * c.dz, l = rx * c.dz - rz * c.dx; if (Math.abs(s.P.y - c.y) > 0.8 || s.V.x * c.dx + s.V.z * c.dz < -1) continue; const back = f < -1.9 && f > -4.3 && Math.abs(l) < 1.3, side = Math.abs(f) < 2 && Math.abs(l) < 1.9; if ((back || side) && Math.abs(l) + Math.abs(f) < bd) { bd = Math.abs(l) + Math.abs(f); best = { c, l: back ? clamp(l, -0.65, 0.65) : 1.3 * Math.sign(l), f: back ? -2.95 : -1.0 }; } } return best; }
}

export const PED = [['#5b7a8c', '#3a3d44'], ['#c9a45c', '#51483f'], ['#7d8f6a', '#2f3a4a'], ['#b06a5a', '#6b6358'], ['#e4ddcc', '#46566b'], ['#4c5a73', '#8d8577'], ['#94677f', '#33383d'], ['#3f8f94', '#7a6a55']];
class Walker {
  constructor(ped, i, loop, s, speed) { this.p = ped; this.L = loop; this.s = s; this.dir = i % 2 ? 1 : -1; this.v0 = speed; this.v = speed; this.pose = new Pose(); this.pose.seed = i * 7.3; this.ph = i * 0.37; this.x = this.z = 0; this.y = 0; this.side = 0; this.ts = 0; this.yaw = 0; this.o = {}; this.w = { sp: 0, ph: 0, gnd: true, climb: null, crouch: 0, vy: 0, lean: 0, phone: i % 4 === 1 }; this.scare = 0; this.down = 0; this.P = new V3(); this.wait = 0; this.first = true; }
}

export class City {
  constructor(app, B, human, board) { this.human = human; this.board = board;
    this.app = app; this.B = B; this.C = B.city || {}; this.on = true; const g = this.group = new THREE.Group(); g.matrixAutoUpdate = false; const r = seeded(41);
    this.traffic = new Traffic(this.C.roads || [], app.col); this.traffic.onHonk = (c) => app.snd.honk(app.s.P.distanceTo(t1.set(c.x, c.y, c.z)));
    const n = this.traffic.cars.length, parts = app.gfx.carParts || []; this.carM = n ? parts.map(([geo, m], k) => { const o = new THREE.InstancedMesh(geo, m, n); o.frustumCulled = false; if (!k) this.traffic.cars.forEach((c, i) => o.setColorAt(i, new THREE.Color([0x3f6f8f, 0xd8d2c4, 0x8a3a30, 0x2e3a36, 0xe0a63c][c.c]))); g.add(o); return o; }) : [];
    // people
    const loops = (this.C.walks || []).map((w) => new Loop(w.pts, 1.2)); this.peds = []; (this.C.walks || []).forEach((w, k) => { for (let i = 0; i < w.n; i++) { const id = this.peds.length, c = PED[id % PED.length], who = new Person(human, { top: c[0], pants: c[1], shoes: '#2c2a28', sole: '#d8d2c4', skin: LOOKS.skin[r() * 5 | 0][1], hat: '#6b4a3a', hair: LOOKS.hair[r() * 4 | 0][1] }, r() > 0.75 ? 'beanie' : 'none'); g.add(who.mesh); this.peds.push(new Walker(who, id, loops[k], loops[k].len * (i + r() * 0.5) / w.n, 1.05 + r() * 0.5)); } });
    if (this.C.guard) { const who = new Person(human, { top: '#1d2a44', pants: '#22252b', shoes: '#111', sole: '#111', skin: LOOKS.skin[2][1], hat: '#1d2a44', hair: '#17120f' }, 'cap'); g.add(who.mesh); const w = this.guard = new Walker(who, 0, new Loop(this.C.guard.pts, 1.5), 0, 1.2); w.guard = this.C.guard; w.anger = 0; this.peds.push(w); }
    // other skaters
    const looks = [{ top: '#3f8f94', pants: '#e0d6c0', shoes: '#23282c', sole: '#efe9da', skin: LOOKS.skin[3][1], hat: '#e9b949', hair: '#17120f' }, { top: '#e9e3d4', pants: '#23344a', shoes: '#b54a34', sole: '#efe9da', skin: LOOKS.skin[0][1], hat: '#23484e', hair: '#8c3b1c' }, { top: '#4b3d63', pants: '#4f4a42', shoes: '#efe9da', sole: '#c9a45c', skin: LOOKS.skin[1][1], hat: '#d9583c', hair: '#4a2f1c' }];
    this.riders = (this.C.riders || []).map((R, i) => { const who = new Person(human, looks[i % 3], ['beanie', 'cap', 'helmet'][i % 3]), b = board.copy(); g.add(who.mesh, b); const s = new Skater(app.col, app.rails); s.assist = ASSIST.easy; s.goofy = i % 2 === 1; const p = { R, s, who, b, pose: new Pose(), rag: null, inp: { sx: 0, sy: 1, hold: false, hx: 0, hy: 0, manual: 0, events: [] }, L: R.pts ? new Loop(R.pts, 3) : null, d: 0, t: 0, next: 3 + i * 2, name: ['Mara', 'Dex', 'Oki'][i % 3], P: new V3(), Q: new THREE.Quaternion() }; this.putRider(p); return p; });
    this.nb = n + this.peds.length + this.riders.length + 4; for (const w of this.peds) w.mesh = w.p.mesh;
    // soft contact shadows
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.62)'); gr.addColorStop(0.55, 'rgba(0,0,0,.34)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2); this.blob = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), Math.max(1, this.nb)); this.blob.frustumCulled = false; this.blob.renderOrder = 3; g.add(this.blob); app.gfx.scene.add(g);
  }
  dispose() { this.app.gfx.scene.remove(this.group); for (const p of [...this.peds.map((w) => w.p), ...this.riders.map((r) => r.who)]) { p.mesh.geometry.dispose(); p.mesh.skeleton.dispose(); p.mesh.material.dispose(); } for (const m of this.carM) m.dispose(); this.blob.geometry.dispose(); this.blob.material.map.dispose(); this.blob.material.dispose(); this.blob.dispose(); }
  // riders brought in by a race or a game
  spawn(o) { const who = new Person(this.human, o.look, o.hat), b = this.board.copy(); this.group.add(who.mesh, b); const s = new Skater(this.app.col, this.app.rails); s.assist = ASSIST.easy; const p = { vis: true, R: { p: o.p.toArray(), yaw: o.yaw }, s, who, b, pose: new Pose(), rag: null, inp: { sx: 0, sy: 0, hold: false, hx: 0, hy: 0, manual: 0, events: [] }, brain: o.brain, L: null, d: 0, t: 0, name: o.name, P: new V3(), Q: new THREE.Quaternion() }; this.putRider(p); this.riders.push(p); return p; }
  unspawn(p) { const i = this.riders.indexOf(p); if (i < 0) return; this.riders.splice(i, 1); this.group.remove(p.who.mesh, p.b); p.who.mesh.geometry.dispose(); p.who.mesh.skeleton.dispose(); p.who.mesh.material.dispose(); }
  set(on) { this.on = on; if (!on && this.app.s) this.app.s.tow = null; }
  putRider(p) { const R = p.R; if (p.L) { p.L.at(p.d, p); t1.set(p.x, R.y + 1, p.z); this.app.col.ray(t1.x, t1.y, t1.z, 0, -1, 0, 6, h) && (t1.y = h.p.y); p.s.reset(t1, Math.atan2(-p.dx, -p.dz)); } else p.s.reset(new V3(...R.p), R.yaw); p.rag = null; p.pose.S = {}; p.pose.first = true; p.t = 0; }

  // fixed step, alongside the player's physics
  step(dt, s) {
    if (this.on) this.traffic.step(dt, s);
    for (const p of this.riders) {
      if (p.far && !p.vis || !this.on && !p.vis) continue; if (p.vis) { this.guest(p, dt); continue; } p.t += dt; const R = p.s; if (p.rag) { p.rag.step(dt); if (p.rag.t > 2.6) this.putRider(p); continue; } this.drive(p, dt); R.step(p.inp); if (R.mode === 'bail') { p.rag = p.rag || new Ragdoll(this.app.col); p.rag.start(p.pose, R.V, R.bailInfo); } else if (R.ev.some((e) => e.type === 'oob' || e.type === 'splash')) this.putRider(p); R.ev.length = 0;
      if (s && s.mode !== 'bail' && !p.rag) { // two people never share one space: whoever is not you gives way
        const dx = R.P.x - s.P.x, dz = R.P.z - s.P.z, near = Math.hypot(dx, dz), up = Math.abs(R.P.y - s.P.y); if (near < (p.L ? 1.5 : 3) && up < 3 && R.mode !== 'grind' && R.mode !== 'plant') { if (p.L) { const l = near || 1; R.P.x += dx / l * Math.max(0, 1.5 - near) * 1.6 * dt; R.P.z += dz / l * (1.5 - near) * 1.6 * dt; } else { const k = p.R.axis === 'x' ? 'z' : 'x', o = R.P[k] - s.P[k], c = p.R.p[k === 'z' ? 2 : 0], sd = R.P[k] - c > (p.R.half || 4) - 1 ? -1 : R.P[k] - c < 1 - (p.R.half || 4) ? 1 : Math.sign(this.app.cam?.dir[k]) || Math.sign(o) || 1; if (o * sd < 2.4) R.P[k] += sd * 2.2 * dt; /* to the far side, out of the shot */ } } }
      if (s && s.mode !== 'bail' && !p.rag) { t1.copy(s.P).sub(R.P); if (t1.lengthSq() < 0.3 && Math.abs(t1.y) < 0.9) { t1.y = 0; if (t1.lengthSq() < 1e-4) t1.set(1, 0, 0); t1.normalize(); const v = t2.copy(R.V).sub(s.V).dot(t1); if (v > 0) { s.V.addScaledVector(t1, v * 0.6); R.V.addScaledVector(t1, -v * 0.6); s.emit('bonk', { v }); if (v > (s.assist === ASSIST.easy ? 9 : 6)) s.bail('Ran into ' + p.name, v, t1.clone()); if (v > 6) { p.rag = new Ragdoll(this.app.col); p.rag.start(p.pose, R.V, { why: '', v }); } } } }
    }
  }
  guest(p, dt) { const s = p.s; if (p.hold) { s.V.set(0, 0, 0); return; } if (p.rag) { p.rag.step(dt); if (p.rag.t > 1.5) { const g = p.g, q = s.safe.p.clone(), y = s.safe.yaw; p.rag = null; s.reset(q, y); p.g = g; p.pose.S = {}; p.pose.startBlend(); } return; } p.brain(p, dt, this.app.col); s.step(p.inp); if (s.mode === 'bail') { p.rag = new Ragdoll(this.app.col); p.rag.start(p.pose, s.V, s.bailInfo); } else if (s.ev.some((e) => e.type === 'oob' || e.type === 'splash')) s.reset(s.safe.p.clone(), s.safe.yaw); s.ev.length = 0; }
  drive(p, dt) { // simple, honest bot: it only has a stick and a flick, like you
    const s = p.s, i = p.inp, R = p.R; i.sx = 0; p.next -= dt;
    if (p.L) { const o = p.o = p.o || {}; let best = 1e9; for (let k = -1; k < 4; k += 0.5) { p.L.at(p.d + k, o); const d = Math.hypot(o.x - s.P.x, o.z - s.P.z); if (d < best) { best = d; p.nd = p.d + k; } } p.d = p.nd; p.L.at(p.d + 2.4 + s.speed * 0.45, o); t1.set(o.x - s.P.x, 0, o.z - s.P.z).normalize(); t2.copy(s.F).multiplyScalar(s.ts).setY(0).normalize(); if (s.mode === 'ground') i.sx = clamp(Math.atan2(t2.x * t1.z - t2.z * t1.x, t2.dot(t1)) * 1.9, -1, 1); i.sy = s.speed > (R.v || 5) ? 0 : 0.8; if (best > 7 || p.t > 6 && s.speed < 0.3 && s.mode === 'ground' && (p.stuck = (p.stuck || 0) + dt) > 3) { p.stuck = 0; this.putRider(p); }
      if (p.next < 0 && s.mode === 'ground' && s.speed > 3.5 && Math.abs(i.sx) < 0.2) { p.next = 2.5 + Math.random() * 4; const T = ['ollie', 'kickflip', 'heelflip', 'shove', 'tre', 'varial']; i.events.push({ type: 'pop', power: 0.7 + Math.random() * 0.3 }, { type: 'trick', id: T[Math.random() * T.length | 0] }); } }
    else { i.sy = 1; const c = R.p, off = R.axis === 'x' ? s.P.z - c[2] : s.P.x - c[0]; if (Math.abs(off) > (R.half || 4)) this.putRider(p); const big = s.mode === 'air' && s.vert && s.airTotal > 0.75; if (big && !p.air) { p.air = 1; p.do = Math.random(); } if (!big) p.air = 0; i.hold = !!big && p.do < 0.5 && s.airT > 0.12 && s.land.t > 0.25; i.hx = p.do * 4 - 1; i.hy = 0.8; i.sx = big && p.do > 0.7 && s.land.t > 0.4 && s.airTotal > 0.95 ? 1 : 0; if (R.half && s.P.y > R.p[1] + 0.3 && s.mode === 'ground' && s.speed < 0.4 && p.t > 3 && (p.stuck = (p.stuck || 0) + dt) > 2) { p.stuck = 0; this.putRider(p); } }
  }

  // once per frame: people, matrices, culling
  frame(dt, a) {
    const live = this.on; const cam = this.app.gfx.cam, s = this.app.s, C = cam.position; cam.getWorldDirection(t2); const fx = t2.x, fz = t2.z; let nb = 0; const seen = (x, z, r) => { const dx = x - C.x, dz = z - C.z, d = Math.hypot(dx, dz); return d < r && (d < 6 || (dx * fx + dz * fz) / d > -0.1); };
    const blob = (x, y, z, w, l, yaw) => { M.compose(t1.set(x, y + 0.015, z), Q.setFromAxisAngle(UP, yaw), t2.set(w, 1, l)); this.blob.setMatrixAt(nb++, M); };
    let nc = 0; if (live) for (const c of this.traffic.cars) { const x = c.px + (c.x - c.px) * a, y = c.py + (c.y - c.py) * a, z = c.pz + (c.z - c.pz) * a; c.vx = x; c.vz = z; if (!seen(x, z, 130)) continue; const yaw = Math.atan2(-c.dx, -c.dz); E.set(c.pit, yaw, 0, 'YXZ'); Q.setFromEuler(E); M.compose(t1.set(x, y, z), Q, ONE); for (const m of this.carM) m.setMatrixAt(nc, M); if (this.carM[0].instanceColor) this.carM[0].setColorAt(nc, CC.set([0x3f6f8f, 0xd8d2c4, 0x8a3a30, 0x2e3a36, 0xe0a63c][c.c])); nc++; blob(x, y, z, 2.7, 5.4, yaw); }
    for (const m of this.carM) { m.count = nc; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    for (const w of this.peds) { if (!live) { w.mesh.visible = false; continue; } this.walk(w, dt, s); const v = w.p.mesh.visible = seen(w.x, w.z, 48); if (v) { if (w.rag) { w.rag.write(w.pose); w.p.pose(w.pose); } else { w.pose.walk(w.w, dt, w.P.set(w.x, w.y, w.z), Q.setFromAxisAngle(UP, w.yaw)); w.p.pose(w.pose); blob(w.x, w.y, w.z, 0.95, 0.95, 0); } } }
    for (const p of this.riders) { const d = Math.hypot(p.s.P.x - C.x, p.s.P.z - C.z); p.far = d > (p.vis ? 160 : 75) || !live && !p.vis; const v = !p.far && seen(p.s.P.x, p.s.P.z, p.vis ? 150 : 70); p.who.mesh.visible = p.b.visible = v; if (p.far) continue; const S = p.s; if (p.rag) p.rag.write(p.pose); else { p.P.copy(S.pOutP || S.outP).lerp(S.outP, a); p.Q.copy(S.pOutQ || S.outQ).slerp(S.outQ, a); p.pose.update(S, dt, p.P, p.Q); } if (v) { p.who.pose(p.pose); p.b.position.copy(p.pose.boardP); p.b.quaternion.copy(p.pose.boardQ); if (S.mode === 'ground') blob(S.P.x, S.P.y, S.P.z, 0.8, 1.1, 0); } }
    this.blob.count = nb; this.blob.instanceMatrix.needsUpdate = true;
  }
  knock(w, v, why) { const r = w.rag = new Ragdoll(this.app.col); w.pose.vel.fill(0); if (w.pose.first) w.pose.walk(w.w, 0.016, w.P.set(w.x, w.y, w.z), Q.setFromAxisAngle(UP, w.yaw)); r.start(w.pose, v, { why, v: v.length() }); w.down = 0; }
  walk(w, dt, s) {
    if (w.rag) { const n = Math.min(4, Math.round(dt * 120)); for (let i = 0; i < n; i++) w.rag.step(STEP); w.down += dt; if (w.down > 3.4) { const p = w.rag.p; w.x = p[0]; w.z = p[2]; w.rag.write(w.pose); w.pose.startBlend(); w.rag = null; w.back = 1; } return; }
    const L = w.L, o = w.o, dx = s.P.x - w.x, dz = s.P.z - w.z, d = Math.hypot(dx, dz), near = Math.abs(s.P.y - w.y) < 1.4 && s.mode !== 'bail'; let v = w.v0; w.w.wave = false;
    const g = w.guard; let tx, tz;
    if (g) { const z = g.zone, inz = s.P.x > z[0] && s.P.x < z[2] && s.P.z > z[1] && s.P.z < z[3] && s.P.y > g.y - 0.6 && s.mode !== 'walk'; w.anger = inz && this.app.mode === 'play' ? Math.min(g.patience + 6, w.anger + dt * (d < 16 ? 1.6 : 0.7)) : Math.max(0, w.anger - dt * 2.5); const hot = w.anger > g.patience; if (hot && !w.hot) this.app.ui.note('Security', 'Leave the terrace, or outrun him', false, 2.2); w.hot = hot; if (hot && w.x > z[0] - 1) { tx = dx / (d || 1); tz = dz / (d || 1); v = 4.7; w.back = 1; if (d < 0.75 && near) { t1.set(tx * 3, 1.5, tz * 3); s.V.add(t1); if (s.mode === 'grind') s.gr = null; s.bail('Tackled by security', 6, new V3(-tx, 0, -tz)); w.anger = 0; this.app.meat?.('guard'); } } }
    const cl = d > 0.01 ? -(s.V.x * dx + s.V.z * dz) / d : 0; // closing speed
    if (!g && near && s.mode !== 'walk' && d < 5.5 && cl > 2.2 && d < cl * 1.1) { w.scare = 0.9; w.dodge = Math.sign(dx * s.V.z - dz * s.V.x) || 1; const l = Math.hypot(s.V.x, s.V.z) || 1; w.ax = -s.V.z / l * w.dodge; w.az = s.V.x / l * w.dodge; if (!w.yelled) { w.yelled = 1; this.app.snd.hey(d); } } if (w.scare > 0) { w.scare -= dt; v = 0; if (w.scare < 0) w.yelled = 0; }
    if (near && d < 0.52 && !g) { const sp = s.speed, l = d || 1; if (sp > 4.2 && s.mode !== 'walk') { t1.copy(s.V).multiplyScalar(0.7); t1.y = 1.6; this.knock(w, t1, ''); this.app.snd.slam(5); if (sp > (s.assist === ASSIST.easy ? 8 : 5.5)) s.bail('Took someone out', sp, new V3(dx / l, 0, dz / l)); else s.V.multiplyScalar(0.55); this.app.meat?.('ped'); return; } s.P.x += dx / l * (0.52 - d); s.P.z += dz / l * (0.52 - d); }
    if (tx === undefined) { if (w.back) { L.at(w.s, o); const bx = o.x - w.x, bz = o.z - w.z, bl = Math.hypot(bx, bz); if (bl < 0.4) w.back = 0; else { tx = bx / bl; tz = bz / bl; if (bl > 40) { w.x = o.x; w.z = o.z; } } } if (!w.back) { w.s += w.dir * v * dt; L.at(w.s, o); w.off = (w.off || 0) + (0 - (w.off || 0)) * Math.min(1, dt * 0.8); tx = o.dx * w.dir; tz = o.dz * w.dir; if (w.first) { w.x = o.x; w.z = o.z; w.first = false; w.y = 60; } else { w.x += (o.x - w.x) * Math.min(1, dt * 5); w.z += (o.z - w.z) * Math.min(1, dt * 5); } } }
    if (w.back) { w.x += tx * v * dt; w.z += tz * v * dt; } if (w.scare > 0.35) { w.x += w.ax * 2.4 * dt; w.z += w.az * 2.4 * dt; w.back = 1; }
    if (this.app.col.ray(w.x, w.y + 1.1, w.z, 0, -1, 0, w.y > 50 ? 90 : 3.2, h)) { const y = h.p.y; w.y = w.y > 50 || Math.abs(y - w.y) > 1.2 ? y : w.y + (y - w.y) * Math.min(1, dt * 14); }
    const yaw = w.scare > 0 ? Math.atan2(-dx, -dz) : Math.atan2(-tx, -tz); let dy = yaw - w.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); w.yaw += clamp(dy, -7 * dt, 7 * dt); const W = w.w; W.sp = w.scare > 0.35 ? 1.6 : v; W.ph += W.sp * dt / (0.9 + 0.36 * W.sp); W.scare = w.scare > 0;
  }
}
const CC = new THREE.Color();
