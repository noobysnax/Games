// Everything that moves in the air or marks the snow: board tracks (persistent, on the GPU), spray, sparks, snowfall,
// chimney smoke, and the avalanche's powder cloud, rolling blocks and fracture line.

import * as THREE from 'three';
import { clamp, fbm, smooth } from './util.js';

/* ------------------------------------------------------------------ board tracks: a wrapping 64 m texture stamped as you ride */
class Trail {
  constructor(gfx) {
    this.size = 64; this.gfx = gfx;
    this.rt = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false });
    const MAXQ = 160; this.max = MAXQ; this.n = 0;
    this.pos = new Float32Array(MAXQ * 12); this.dat = new Float32Array(MAXQ * 12);
    const g = new THREE.BufferGeometry(), I = []; for (let i = 0; i < MAXQ; i++) I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aD', new THREE.BufferAttribute(this.dat, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(I);
    const mk = (eq, frag) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: eq, blendSrc: THREE.OneFactor, blendDst: eq === THREE.MaxEquation ? THREE.OneFactor : THREE.ZeroFactor,
      vertexShader: 'attribute vec3 aD; varying vec3 vD; void main(){vD=aD;gl_Position=vec4(position.xy/32.0-1.0,0.0,1.0);}', fragmentShader: frag });
    this.mStamp = mk(THREE.MaxEquation, 'varying vec3 vD; void main(){float a=abs(vD.x);float gr=smoothstep(0.66,0.50,a)*vD.y,be=smoothstep(0.55,0.72,a)*smoothstep(1.0,0.76,a)*vD.y;gl_FragColor=vec4(gr,be,0.0,1.0);}');
    this.mClear = mk(THREE.AddEquation, 'void main(){gl_FragColor=vec4(0.0,0.0,0.0,1.0);}');
    this.mesh = new THREE.Mesh(g, this.mStamp); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.cam = new THREE.Camera();
    this.cg = new THREE.BufferGeometry(); this.cp = new Float32Array(4 * 4 * 3); this.cg.setAttribute('position', new THREE.BufferAttribute(this.cp, 3)); this.cg.setAttribute('aD', new THREE.BufferAttribute(new Float32Array(48), 3)); const ci = []; for (let i = 0; i < 4; i++) ci.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); this.cg.setIndex(ci);
    this.lx = this.lz = 0; this.pen = false; this.lw = 0.3; this.needClear = true;
    gfx.commonU.uTrail.value = this.rt.texture; gfx.commonU.uTrailSize.value = 64;
  }
  clear() { this.needClear = true; this.pen = false; this.n = 0; }
  /** Extend the track to (x, z) with a half-width w and depth 0..1; down=false lifts the pen. */
  to(x, z, w, depth, down) {
    if (!down) { this.pen = false; return; }
    if (!this.pen) { this.pen = true; this.lx = x; this.lz = z; this.lw = w; this.nx = undefined; return; }
    const dx = x - this.lx, dz = z - this.lz, l = Math.hypot(dx, dz); if (l < 0.1) return;
    if (l > 6) { this.lx = x; this.lz = z; this.nx = undefined; return; }
    const nx = -dz / l, nz = dx / l, px = this.nx === undefined ? nx : this.nx, pz = this.nx === undefined ? nz : this.nz, S = 64;
    const bx = Math.floor(x / S) * S, bz = Math.floor(z / S) * S;
    for (let ox = 0; ox < 2; ox++) for (let oz = 0; oz < 2; oz++) {
      const sx = (x - bx < 4 ? -S : S) * ox, sz = (z - bz < 4 ? -S : S) * oz;
      if ((ox && x - bx > 4 && x - bx < S - 4) || (oz && z - bz > 4 && z - bz < S - 4) || this.n >= this.max) continue;
      const q = this.n++, P = this.pos, D = this.dat, X = bx + sx, Z = bz + sz, w0 = this.lw, k = q * 12;
      P.set([this.lx - px * w0 - X, this.lz - pz * w0 - Z, 0, this.lx + px * w0 - X, this.lz + pz * w0 - Z, 0, x + nx * w - X, z + nz * w - Z, 0, x - nx * w - X, z - nz * w - Z, 0], k);
      D.set([-1, depth, 0, 1, depth, 0, 1, depth, 0, -1, depth, 0], k);
    }
    this.lx = x; this.lz = z; this.lw = w; this.nx = nx; this.nz = nz;
  }
  flush(cx, cz) {
    const r = this.gfx.renderer, S = 64, mod = (v) => ((v % S) + S) % S;
    this.gfx.commonU.uTrailC.value.set(cx, cz);
    r.autoClear = false; r.setRenderTarget(this.rt);
    if (this.needClear) { r.setClearColor(0, 1); r.clear(true, false, false); this.needClear = false; }
    // wipe the seam opposite the rider so old tracks never wrap back into view
    const a = mod(cx + 32), b = mod(cz + 32), p = this.cp, quad = (i, x0, y0, x1, y1) => p.set([x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0], i * 12);
    quad(0, a - 1.6, 0, a + 1.6, S); quad(1, (a < 32 ? a + S : a - S) - 1.6, 0, (a < 32 ? a + S : a - S) + 1.6, S); quad(2, 0, b - 1.6, S, b + 1.6); quad(3, 0, (b < 32 ? b + S : b - S) - 1.6, S, (b < 32 ? b + S : b - S) + 1.6);
    this.cg.attributes.position.needsUpdate = true; const g = this.mesh.geometry; this.mesh.geometry = this.cg; this.mesh.material = this.mClear; r.render(this.scene, this.cam); this.mesh.geometry = g;
    if (this.n) { g.setDrawRange(0, this.n * 6); g.attributes.position.needsUpdate = true; g.attributes.aD.needsUpdate = true; this.mesh.material = this.mStamp; r.render(this.scene, this.cam); this.n = 0; }
    r.setRenderTarget(null); r.autoClear = true;
  }
}

export function createFx(gfx) {
  const { scene, commonU } = gfx, pointScale = { value: 500 }, trail = new Trail(gfx), L = { uLit: { value: new THREE.Color() }, uShade: { value: new THREE.Color() } };
  let level = null, smokePts = null;

  /* CPU particles drawn as soft lit points */
  function pool(n, { additive = false, soft = 1, maxPx = 220 }) {
    const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), dat = new Float32Array(n * 3), life = new Float32Array(n), max = new Float32Array(n), s0 = new Float32Array(n), grow = new Float32Array(n), al = new Float32Array(n), geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('aD', new THREE.BufferAttribute(dat, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uScale: pointScale, uLit: L.uLit, uShade: L.uShade, uCol: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: `attribute vec3 aD; uniform float uScale; varying float vA,vS; void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(aD.x*uScale/-mv.z,1.0,${maxPx.toFixed(1)});vA=aD.y*smoothstep(0.3,1.6,-mv.z);vS=aD.z;}`,
      fragmentShader: additive ? 'uniform vec3 uCol; varying float vA; void main(){float d=length(gl_PointCoord-0.5);float a=smoothstep(0.5,0.1,d)*vA;if(a<0.01)discard;gl_FragColor=vec4(uCol*a,a);}'
        : `uniform vec3 uLit,uShade; varying float vA,vS; void main(){vec2 c=gl_PointCoord-0.5;float d=length(c)*2.0;${soft ? 'float an=atan(c.y,c.x);d+=0.10*sin(an*3.0+vS*40.0)+0.07*sin(an*5.0-vS*70.0);float a=smoothstep(1.0,0.15,d)*vA;' : 'float a=smoothstep(1.0,0.75,d)*vA;'}if(a<0.012)discard;gl_FragColor=vec4(mix(uShade,uLit,clamp(0.72-c.y*0.8,0.0,1.0)),a);}`,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 8; scene.add(pts);
    let head = 0;
    return { mat,
      emit(x, y, z, vx, vy, vz, size, ttl, g = 0, a = 1) { const i = head; head = (head + 1) % n; pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz; s0[i] = size; grow[i] = g; al[i] = a; life[i] = max[i] = ttl; dat[i * 3 + 2] = Math.random(); },
      update(dt, grav, drag) {
        let live = 0; const k = Math.exp(-drag * dt);
        for (let i = 0; i < n; i++) {
          if (life[i] <= 0) { dat[i * 3 + 1] = 0; continue; }
          live++; life[i] -= dt; vel[i * 3] *= k; vel[i * 3 + 1] = vel[i * 3 + 1] * k - grav * dt; vel[i * 3 + 2] *= k;
          pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
          const t = clamp(life[i] / max[i], 0, 1); dat[i * 3] = s0[i] + grow[i] * (1 - t); dat[i * 3 + 1] = al[i] * Math.min(1, t * 1.8) * Math.min(1, (1 - t) * 12 + 0.3);
        }
        pts.visible = live > 0; if (live) { geo.attributes.position.needsUpdate = true; geo.attributes.aD.needsUpdate = true; }
      } };
  }
  const grains = pool(900, { soft: 0, maxPx: 9 }), puffs = pool(420, { soft: 1 }), sparks = pool(200, { additive: true, maxPx: 20 });
  sparks.mat.uniforms.uCol.value.setRGB(7, 3, 0.7);

  /* snowfall: a wrapped box of flakes around the camera, stretched by speed */
  const flakeN = 1500, flakes = (() => {
    const pos = new Float32Array(flakeN * 3), seed = new Float32Array(flakeN); for (let i = 0; i < flakeN; i++) { pos[i * 3] = Math.random() * 60; pos[i * 3 + 1] = Math.random() * 36; pos[i * 3 + 2] = Math.random() * 60; seed[i] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const m = new THREE.ShaderMaterial({ uniforms: { uTime: commonU.uTime, uScale: pointScale, uCam: { value: new THREE.Vector3() }, uLit: L.uLit, uAmt: { value: 0.5 } },
      vertexShader: `attribute float aSeed; uniform float uTime,uScale; uniform vec3 uCam; varying float vA;
        void main(){vec3 p=position+vec3(sin(uTime*0.6+aSeed*40.0)*0.8+uTime*1.1,-uTime*(1.3+aSeed*1.2),cos(uTime*0.5+aSeed*29.0)*0.8);
          p=mod(p-uCam+vec3(30.0,18.0,30.0),vec3(60.0,36.0,60.0))-vec3(30.0,18.0,30.0)+uCam;float dc=length(p-uCam);vec4 mv=modelViewMatrix*vec4(p,1.0);gl_Position=projectionMatrix*mv;
          gl_PointSize=clamp((0.03+aSeed*0.035)*uScale/-mv.z,1.0,7.0);vA=(1.0-smoothstep(17.0,30.0,dc))*smoothstep(0.8,2.6,dc)*(0.3+0.5*aSeed);}`,
      fragmentShader: 'uniform vec3 uLit; uniform float uAmt; varying float vA; void main(){float a=vA*uAmt*smoothstep(0.5,0.2,length(gl_PointCoord-0.5));if(a<0.01)discard;gl_FragColor=vec4(uLit,a);}', transparent: true, depthWrite: false });
    const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 9; scene.add(p); return m;
  })();

  /* avalanche cloud: sorted billboards with fake volume lighting */
  const CN = 300, cPos = new Float32Array(CN * 3), cDat = new Float32Array(CN * 4), cl = [];
  for (let i = 0; i < CN; i++) { cl.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1, g: 1, t: 0, T: 1, on: false, k: 0, seed: Math.random() }); }
  const cg = new THREE.InstancedBufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); cg.setIndex([0, 1, 2, 0, 2, 3]);
  cg.setAttribute('iP', new THREE.InstancedBufferAttribute(cPos, 3).setUsage(THREE.DynamicDrawUsage)); cg.setAttribute('iD', new THREE.InstancedBufferAttribute(cDat, 4).setUsage(THREE.DynamicDrawUsage)); cg.instanceCount = 0;
  const cloudMat = new THREE.ShaderMaterial({ uniforms: { uNoise: commonU.uNoise, uLit: L.uLit, uShade: L.uShade, uSunV: { value: new THREE.Vector3() }, uTime: commonU.uTime },
    vertexShader: `attribute vec3 iP; attribute vec4 iD; varying vec2 vQ; varying vec4 vD; varying float vN;
      void main(){vQ=position.xy;vD=iD;vec4 mv=viewMatrix*vec4(iP,1.0);float a=iD.w;mv.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*iD.x;vN=smoothstep(1.2,7.0,-mv.z);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform sampler2D uNoise; uniform vec3 uLit,uShade,uSunV; uniform float uTime; varying vec2 vQ; varying vec4 vD; varying float vN;
      void main(){float r=length(vQ);if(r>1.0)discard;vec4 n=texture2D(uNoise,vQ*0.16+vD.z*7.0+uTime*0.01),m=texture2D(uNoise,vQ*0.42+vD.z*3.0-uTime*0.02);
        float e=1.0-r+(n.r-0.5)*0.75+(m.r-0.5)*0.35;float a=smoothstep(0.08,0.52,e)*vD.y*vN;if(a<0.01)discard;
        vec2 rq=mat2(cos(vD.w),sin(vD.w),-sin(vD.w),cos(vD.w))*vQ;vec3 N=normalize(vec3(rq+(n.gb-0.5)*1.5+(m.gb-0.5)*0.8,0.55+0.5*(1.0-r)));
        float l=clamp(dot(N,uSunV)*0.5+0.5,0.0,1.0);gl_FragColor=vec4(mix(uShade,uLit,l*l*0.9+0.1*N.y),a);}`, transparent: true, depthWrite: false });
  const cloud = new THREE.Mesh(cg, cloudMat); cloud.frustumCulled = false; cloud.renderOrder = 7; cloud.visible = false; scene.add(cloud);
  const KN = 190, blockMat = gfx.patchMaterial(new THREE.MeshLambertMaterial({ color: 0xdfe9f6 }), {}), blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), blockMat, KN), bk = [];
  for (let i = 0; i < KN; i++) bk.push({ u: Math.random() * 2 - 1, back: Math.random() ** 1.6 * 24, s: 0.14 + Math.random() ** 3 * 1.0, p: Math.random() * 6.28, w: 3 + Math.random() * 6, h: 0.4 + Math.random() * 1.8 });
  blocks.castShadow = true; blocks.frustumCulled = false; blocks.visible = false; scene.add(blocks);
  const crackMat = gfx.patchMaterial(new THREE.MeshLambertMaterial({ color: 0x4d6f9c, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), {}); let crack = null;
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _sun = new THREE.Vector3(); let emitAcc = 0, cloudFront = 0, cloudAll = 0;

  gfx.onTOD.push((t) => {
    const P = t.P, amb = 0.30 + P.li * 0.20, W = new THREE.Color(0.86, 0.92, 1);
    L.uLit.value.copy(P.light).lerp(W, 0.45).multiplyScalar(amb * (1.55 - P.night * 0.7)); L.uShade.value.copy(P.zen).lerp(P.ha, 0.6).lerp(W, 0.34).multiplyScalar(amb * (0.92 - P.night * 0.45));
  });

  function drawCrack(course, d, prog) {
    if (crack) { scene.remove(crack); crack.geometry.dispose(); crack = null; }
    const w = course.halfWidth(d) + 7, cx = course.centerX(d), pos = [], nor = [], I = [], n = 60;
    for (let i = 0; i <= n; i++) { const u = (i / n) * 2 - 1, x = cx + u * w * prog, dd = d + 5 * u * u + fbm(x * 0.35, d * 0.3, 2) * 2.2, y = course.heightAt(x, -dd), hw = 0.32 * (1 - u * u * 0.8); pos.push(x, y + 0.03, -(dd - hw), x, y + 0.03, -(dd + hw)); nor.push(0, 1, 0, 0, 1, 0); if (i < n) { const v = i * 2; I.push(v, v + 2, v + 1, v + 2, v + 3, v + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(I); crack = new THREE.Mesh(g, crackMat); crack.frustumCulled = false; scene.add(crack);
  }

  function updateAvalanche(dt, av, course, camera) {
    const run = av && av.state === 'run', U = commonU.uAv.value;
    if (av && av.state === 'crack') drawCrack(course, av.crack, smooth(0, 0.35, av.t));
    if (!av || av.state === 'idle') { if (U.x) U.x = 0; if (crack && (!av || av.zone === 0)) { scene.remove(crack); crack.geometry.dispose(); crack = null; } }
    else if (av.state !== 'crack') { U.set(1, av.front, av.start, course.halfWidth(av.front) + 6); }
    // cloud
    if (run && dt > 0) {
      emitAcc += dt * (70 + av.v * 3.2) * (0.35 + av.size * 0.65);
      while (emitAcc > 1) {
        emitAcc--; let c = cl.find((q) => !q.on); if (!c) break;
        const w = course.halfWidth(av.front) + 5, u = Math.random() * 2 - 1, x = course.centerX(av.front) + u * w, back = Math.random() ** 1.5 * 16, d = av.frontAt(x) - back + 1.5, y = course.heightAt(x, -d);
        c.on = true; c.t = 0; c.T = 1.5 + Math.random() * 1.7; c.x = x; c.y = y + 0.8 + Math.random() * 1.5 + back * 0.12; c.z = -d; const k = 0.62 + Math.random() * 0.34, sl = Math.tan(course.shape.slopeDeg(d) * Math.PI / 180);
        c.vx = u * 2.2 + (Math.random() - 0.5) * 4; c.vz = -av.v * k * 0.82; c.vy = -av.v * k * 0.82 * sl * 0.8 + 2.4 + Math.random() * 3.4; c.s = 1.4 + Math.random() * 1.8; c.g = 4 + Math.random() * 5.5 * (0.4 + av.size * 0.6); c.k = 0.72 + Math.random() * 0.28;
      }
    }
    let n = 0; const cp = camera.position;
    for (const c of cl) if (c.on) {
      c.t += dt; if (c.t >= c.T) { c.on = false; continue; }
      const k = Math.exp(-0.5 * dt); c.vx *= k; c.vz *= k; c.vy = c.vy * k + 0.4 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      const gy = course.heightAt(c.x, c.z) + c.s * 0.25; if (c.y < gy) { c.y = gy; if (c.vy < 0) c.vy *= -0.1; } c.dist = (c.x - cp.x) ** 2 + (c.y - cp.y) ** 2 + (c.z - cp.z) ** 2; n++;
    }
    cloud.visible = n > 0;
    if (n) {
      // puffs in front of the camera are drawn first; those behind it are only needed by the rear view. A budget on total
      // screen coverage keeps a cloud that is right on top of you from drowning the GPU.
      camera.getWorldDirection(_v); const tn = Math.tan((camera.fov * Math.PI) / 360), front = [], behind = []; let area = 0;
      for (const c of cl) if (c.on) { const z = (c.x - cp.x) * _v.x + (c.y - cp.y) * _v.y + (c.z - cp.z) * _v.z, R = c.s + c.g * Math.sqrt(c.t / c.T); if (z > 1.2) { c.area = Math.min(1, (R / (z * tn)) ** 2 / camera.aspect); area += c.area; front.push(c); } else behind.push(c); }
      const keep = Math.min(1, (gfx.quality > 0 ? 11 : 6) / Math.max(0.01, area)), far = (a, b) => b.dist - a.dist, vis = front.filter((c) => c.area < 0.02 || (c.seed * 13.7) % 1 < keep).sort(far), L2 = vis.concat(behind.sort(far));
      cloudFront = vis.length; cloudAll = L2.length;
      L2.forEach((c, i) => { const t = c.t / c.T; cPos[i * 3] = c.x; cPos[i * 3 + 1] = c.y; cPos[i * 3 + 2] = c.z; cDat[i * 4] = c.s + c.g * Math.sqrt(t); cDat[i * 4 + 1] = c.k * smooth(0, 0.08, t) * (1 - smooth(0.45, 1, t)); cDat[i * 4 + 2] = c.seed; cDat[i * 4 + 3] = c.seed * 40 + c.t * 0.35; });
      cg.instanceCount = cloudFront; cg.attributes.iP.needsUpdate = true; cg.attributes.iD.needsUpdate = true;
      _sun.copy(gfx.tod.lightDir).transformDirection(camera.matrixWorldInverse); cloudMat.uniforms.uSunV.value.copy(_sun);
    }
    blocks.visible = !!run;
    if (run) {
      const t = commonU.uTime.value, w = course.halfWidth(av.front) + 5;
      for (let i = 0; i < KN; i++) {
        const b = bk[i], x = course.centerX(av.front) + b.u * w, d = av.frontAt(x) - b.back + 1.2 * Math.sin(t * 1.3 + b.p), y = course.heightAt(x, -d), h = Math.abs(Math.sin(t * b.w * 0.6 + b.p)) * b.h * av.size;
        _e.set(-t * b.w, b.p, t * b.w * 0.4); _m.compose(_v.set(x, y + h + b.s * 0.3, -d), _q.setFromEuler(_e), _s.setScalar(b.s * (0.3 + av.size * 0.7))); blocks.setMatrixAt(i, _m);
      }
      blocks.instanceMatrix.needsUpdate = true;
    }
  }

  /** Throw snow from the edge. side = unit vector the spray leaves along. */
  function spray(p, vel, sx, sz, amt, speed, powder) {
    let n = amt * 11; n = Math.min(18, Math.floor(n + Math.random()));
    for (let i = 0; i < n; i++) { const a = 0.3 + Math.random() * 1.0, f = 1.8 + speed * 0.17; grains.emit(p.x + (Math.random() - 0.5) * 0.8, p.y + 0.05, p.z + (Math.random() - 0.5) * 0.8, vel.x * 0.4 + sx * a * f + (Math.random() - 0.5) * 1.6, 1 + Math.random() * (1.8 + speed * 0.13), vel.z * 0.4 + sz * a * f + (Math.random() - 0.5) * 1.6, 0.02 + Math.random() * 0.04, 0.4 + Math.random() * 0.5, 0, 0.95); }
    let m = amt * (powder ? 2.6 : 1.5); m = Math.min(5, Math.floor(m + Math.random()));
    for (let i = 0; i < m; i++) { const a = 0.3 + Math.random() * 0.8, f = 1.4 + speed * 0.12; puffs.emit(p.x, p.y + 0.12, p.z, vel.x * 0.32 + sx * a * f, 0.5 + Math.random() * 1.5, vel.z * 0.32 + sz * a * f, 0.25 + Math.random() * 0.3, 0.5 + Math.random() * 0.6, 1.1 + speed * 0.05, 0.34 + 0.2 * amt); }
  }
  function burst(p, vel, power) {
    const n = Math.floor(14 + power * 46);
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = (1.2 + Math.random() * 4.5) * (0.5 + power); grains.emit(p.x, p.y + 0.1, p.z, vel.x * 0.35 + Math.cos(a) * s, 0.8 + Math.random() * 3.4 * (0.5 + power), vel.z * 0.35 + Math.sin(a) * s, 0.022 + Math.random() * 0.05, 0.45 + Math.random() * 0.6, 0, 0.95); }
    for (let i = 0; i < 4 + power * 14; i++) { const a = Math.random() * 6.28, s = (1 + Math.random() * 3) * (0.5 + power); puffs.emit(p.x, p.y + 0.15, p.z, vel.x * 0.25 + Math.cos(a) * s, 0.4 + Math.random() * 1.4, vel.z * 0.25 + Math.sin(a) * s, 0.35 + Math.random() * 0.4, 0.6 + Math.random() * 0.8, 1.4 + power * 2.2, 0.5); }
  }
  /** Snow shaken off a tree you brushed past. */
  function shake(x, y, z, k) { for (let i = 0; i < 16 * k + 6; i++) { const a = Math.random() * 6.28, r = 0.3 + Math.random() * 1.3; grains.emit(x + Math.cos(a) * r, y + 1.8 + Math.random() * 4, z + Math.sin(a) * r, (Math.random() - 0.5) * 1.2, -0.5 - Math.random(), (Math.random() - 0.5) * 1.2, 0.05 + Math.random() * 0.08, 0.7 + Math.random() * 0.7, 0, 0.9); } for (let i = 0; i < 5; i++) puffs.emit(x + (Math.random() - 0.5) * 1.6, y + 1.6 + Math.random() * 3, z + (Math.random() - 0.5) * 1.6, 0, -0.8, 0, 0.5, 0.9 + Math.random() * 0.6, 1.8, 0.4); }
  function spark(p, vel) { for (let i = 0; i < 2; i++) sparks.emit(p.x, p.y + 0.02, p.z, -vel.x * 0.1 + (Math.random() - 0.5) * 3, 0.5 + Math.random() * 2.4, -vel.z * 0.1 + (Math.random() - 0.5) * 3, 0.03 + Math.random() * 0.03, 0.2 + Math.random() * 0.35); }

  function setLevel(course, smokeAt, theme) {
    level = course; trail.clear(); flakes.uniforms.uAmt.value = theme.snow; for (const c of cl) c.on = false; if (crack) { scene.remove(crack); crack.geometry.dispose(); crack = null; }
    if (smokePts) { scene.remove(smokePts); smokePts.geometry.dispose(); smokePts = null; }
    if (smokeAt.length) {
      const per = 36, n = smokeAt.length * per, pos = new Float32Array(n * 3), seed = new Float32Array(n); for (let i = 0; i < n; i++) { pos.set(smokeAt[(i / per) | 0], i * 3); seed[i] = (i % per) / per + Math.random() * 0.02; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
      smokePts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uTime: commonU.uTime, uScale: pointScale, uLit: L.uLit, uShade: L.uShade }, vertexShader: `attribute float aSeed; uniform float uTime,uScale; varying float vA; void main(){float l=fract(uTime*0.06+aSeed);vec3 p=position;p.y+=l*15.0;p.x+=sin(aSeed*40.0+uTime*0.5)*l*1.4+l*l*7.0;p.z+=cos(aSeed*23.0+uTime*0.4)*l*1.2+l*l*2.5;vec4 mv=modelViewMatrix*vec4(p,1.0);gl_Position=projectionMatrix*mv;gl_PointSize=min((0.6+l*3.8)*uScale/-mv.z,200.0);vA=smoothstep(0.0,0.1,l)*(1.0-l)*0.4;}`, fragmentShader: 'uniform vec3 uLit,uShade; varying float vA; void main(){vec2 c=gl_PointCoord-0.5;float a=smoothstep(0.5,0.05,length(c))*vA;if(a<0.004)discard;gl_FragColor=vec4(mix(uShade,uLit,0.5-c.y),a);}', transparent: true, depthWrite: false }));
      smokePts.frustumCulled = false; smokePts.renderOrder = 8; scene.add(smokePts);
    }
  }
  function update(dt, camera, riderPos, av) {
    pointScale.value = gfx.post.H / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    grains.update(dt, 8.5, 1.3); puffs.update(dt, 0.6, 2.1); sparks.update(dt, 8, 0.6);
    flakes.uniforms.uCam.value.copy(camera.position);
    if (level) updateAvalanche(dt, av, level, camera);
    trail.flush(riderPos.x, riderPos.z);
  }
  /** The rear view also needs the puffs behind the main camera. */
  const rearCloud = (on) => { cg.instanceCount = on ? cloudAll : cloudFront; };
  return { rearCloud, update, spray, burst, shake, spark, trail, setLevel };
}
