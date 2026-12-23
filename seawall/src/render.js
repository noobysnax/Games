// Renderer, sky, sea, sun shadows, ambient occlusion bake and the post chain.
import * as THREE from 'three';
import { G, noiseGLSL } from './shade.js';

const col = (h) => new THREE.Color(h);
export const TIMES = {
  golden: { name: 'Golden hour', az: 214, el: 21, sun: [5.6, 3.55, 1.95], zen: '#3f74ad', mid: '#9fbccb', hor: '#ffd3a0', glow: '#ffb060', fog: '#bfc0c4', fogS: '#ffcf9c', fogD: 0.0027, env: 1.35, exp: 0.94, cloud: ['#fff0dc', '#c9917a'], sea: '#1f5a66', night: 0, bounce: [0.27, 0.20, 0.15], ground: '#8d7a66' },
  day: { name: 'Midday', az: 160, el: 54, sun: [4.6, 4.25, 3.7], zen: '#1f66b8', mid: '#76aede', hor: '#cfe4ee', glow: '#fff3da', fog: '#bfd6e2', fogS: '#e6e8e0', fogD: 0.0022, env: 1.0, exp: 0.84, cloud: ['#ffffff', '#b9c6d2'], sea: '#13607a', night: 0, bounce: [0.17, 0.155, 0.135], ground: '#8f887c' },
  night: { name: 'Blue hour', az: 250, el: 40, sun: [0.55, 0.72, 1.15], zen: '#0b1a3a', mid: '#27416e', hor: '#c9786a', glow: '#f0a07c', fog: '#33415f', fogS: '#8a6472', fogD: 0.0036, env: 1.1, exp: 1.32, cloud: ['#6d6f8f', '#2a3354'], sea: '#0c2c42', night: 1, bounce: [0.03, 0.035, 0.05], ground: '#2f3344' },
};
const SKY = /* glsl */`
uniform vec3 uZen, uMid, uHor, uGlow, uC0, uC1, uGround, uSkySun; uniform vec3 uSunD; uniform float uNight, uTime;
${noiseGLSL}
uniform sampler2D uFbm; float F(vec2 p){ return texture2D(uFbm, p / 32.).r; }
vec3 sky(vec3 d, float detail){
  float y = max(d.y, 0.0); vec3 c = mix(uHor, uMid, smoothstep(0.0, 0.22, y)); c = mix(c, uZen, smoothstep(0.12, 0.85, y));
  float s = max(dot(d, uSunD), 0.0), az = max(dot(normalize(vec3(d.x, 0.0001, d.z)), normalize(vec3(uSunD.x, 0.0, uSunD.z))), 0.0);
  c = mix(c, uGlow, pow(az, 3.0) * exp(-y * 7.0) * 0.55); c += uGlow * (pow(s, 24.0) * 0.32 + pow(s, 260.0) * 1.1) * (1.0 - uNight * 0.75);
  if (d.y > 0.01) { vec2 p = d.xz / (d.y + 0.16) * 1.15 + uTime * 0.0035; float a = F(p * vec2(1.0, 1.9)), b = F(p * vec2(1.0, 1.9) + uSunD.xz * 0.22); float cl = smoothstep(0.50, 0.78, a) * smoothstep(0.015, 0.16, d.y); vec3 cc = mix(uC0, uC1, clamp((b - a) * 3.0 + 0.42, 0.0, 1.0)); cc += uGlow * pow(s, 8.0) * 0.5; c = mix(c, cc, cl * 0.82); }
  if (detail > 0.5) { c += uSkySun * smoothstep(0.99965, 0.99985, dot(d, uSunD)) * 9.0; if (uNight > 0.5) { vec2 q = d.xz / (d.y + 0.35) * 90.0; float st = step(0.9965, h12(floor(q))) * smoothstep(0.35, 0.0, length(fract(q) - 0.5)); c += st * smoothstep(0.05, 0.5, d.y) * 0.9; } }
  if (d.y < 0.0) c = mix(uHor, uGround, smoothstep(0.0, -0.12, d.y));
  return c;
}`;

export class Gfx {
  constructor(canvas, tier) {
    this.tier = tier; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false });
    r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.autoClear = true; r.shadowMap.enabled = false; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(60, 1, 0.12, 1400); this.scale = 1; this.time = 0;
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.scene.add(this.sun, this.sun.target);
    this.su = { uZen: { value: col('#fff') }, uMid: { value: col('#fff') }, uHor: { value: col('#fff') }, uGlow: { value: col('#fff') }, uC0: { value: col('#fff') }, uC1: { value: col('#fff') }, uGround: { value: col('#fff') }, uSkySun: { value: new THREE.Vector3() }, uSunD: G.uSunD, uNight: G.uNight, uTime: G.uTime, uFbm: G.uFbm };
    const mk = (det) => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: det > 0, uniforms: this.su, vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }', fragmentShader: `varying vec3 vD; ${SKY} void main(){ gl_FragColor = vec4(sky(normalize(vD), ${det}.0), 1.0); }` });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mk(1)); this.skyMesh.frustumCulled = false; this.skyMesh.renderOrder = 50; this.scene.add(this.skyMesh);
    this.envScene = new THREE.Scene(); const em = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: this.su, vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 vD; ${SKY} void main(){ gl_FragColor = vec4(min(sky(normalize(vD), 0.0), vec3(6.0)), 1.0); }` })); this.envScene.add(em);
    this.pm = new THREE.PMREMGenerator(r); this.makeSea(); this.makeShadows(); this.makePost();
  }
  makeSea() {
    this.seaU = { ...this.su, uSea: { value: col('#fff') }, uFogC: G.uFogC, uFogS: G.uFogS, uFogD: G.uFogD, uSunC: { value: new THREE.Vector3() } };
    const g = new THREE.PlaneGeometry(1600, 900, 1, 1); g.rotateX(-Math.PI / 2); g.translate(0, -2.2, 76 + 450 - 1.5);
    const m = this.sea = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.seaU, vertexShader: 'varying vec3 vWP; void main(){ vWP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: /* glsl */`
      varying vec3 vWP; uniform vec3 uSea, uFogC, uFogS, uSunC; uniform float uFogD; ${SKY}
      float wh(vec2 p){ float t = uTime; return F(p * .35 + vec2(t * .25, t * .4)) * .72 + F(p * 1.1 + vec2(-t * .5, t * .35)) * .35; }
      void main(){ vec3 v = vWP - cameraPosition; float d = length(v); v /= d; vec2 p = vWP.xz; float e = .08 + d * .004; float h = wh(p); float amp = 1.7 / (1. + d * .012); vec3 n = normalize(vec3((h - wh(p + vec2(e, 0.))) / e * amp * .55, 1., (h - wh(p + vec2(0., e))) / e * amp * .55));
        vec3 r = reflect(v, n); r.y = abs(r.y); float fr = .02 + .98 * pow(1. - max(dot(-v, n), 0.), 5.); vec3 c = mix(uSea * (.45 + .8 * h), sky(r, 0.), clamp(fr, 0., .92)); float sp = pow(max(dot(r, uSunD), 0.), 420.); c += uSunC * sp * 5.;
        float foam = smoothstep(80.5, 75.5, p.y + sin(p.x * .4 + uTime) * .8 + (h - .5) * 4.) * smoothstep(.35, .62, F(p * 1.6 + uTime * .3)); c = mix(c, vec3(.85, .88, .86) * (uSunC * .12 + .35), foam * .7);
        float f = 1. - exp(-pow(d * uFogD * .8, 1.35)); c = mix(c, mix(uFogC, uFogS, pow(max(dot(v, uSunD), 0.), 6.)), f); gl_FragColor = vec4(c, 1.); }` }));
    m.frustumCulled = false; this.scene.add(m);
  }
  makeShadows() {
    const dep = (s) => { const t = new THREE.DepthTexture(s, s, THREE.UnsignedIntType); t.compareFunction = THREE.LessEqualCompare; t.minFilter = t.magFilter = THREE.LinearFilter; return new THREE.WebGLRenderTarget(s, s, { depthTexture: t, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); };
    this.sSize = Math.min(this.r.capabilities.maxTextureSize, this.tier.shadow); this.sRT = dep(this.sSize); this.dRT = dep(1024); G.uSS.value = this.sRT.depthTexture; G.uDS.value = this.dRT.depthTexture; G.uSTexel.value = 1 / this.sSize;
    this.sCam = new THREE.OrthographicCamera(); this.dCam = new THREE.OrthographicCamera(-2.4, 2.4, 2.4, -2.4, 0.1, 24); this.depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    this.bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  }
  // layers: 0 scenery, 1 casts static shadow, 2 skater, 3 foliage (own alpha-tested depth)
  bakeStatic() {
    const S = G.uSunD.value, c = this.sCam, [bx0, bz0, bx1, bz1] = this.bounds, ctr = new THREE.Vector3((bx0 + bx1) / 2, 0, (bz0 + bz1) / 2); c.position.copy(ctr).addScaledVector(S, 220); c.up.set(0, 0, 1); c.lookAt(ctr); c.updateMatrixWorld();
    const inv = c.matrixWorldInverse.copy(c.matrixWorld).invert(), p = new THREE.Vector3(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const x of [bx0, bx1]) for (const z of [bz0, bz1]) for (const y of [-3, this.topY || 8]) { p.set(x, y, z).applyMatrix4(inv); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    Object.assign(c, { left: x0, right: x1, bottom: y0, top: y1, near: Math.max(1, -z1 - 90), far: -z0 + 5 }); c.updateProjectionMatrix(); G.uSM.value.multiplyMatrices(this.bias, c.projectionMatrix).multiply(c.matrixWorldInverse);
    const s = this.scene; this.r.setRenderTarget(this.sRT); this.r.clear(); this.r.autoClear = false; c.layers.set(1); s.overrideMaterial = this.depthMat; this.r.render(s, c); s.overrideMaterial = null;
    c.layers.set(3); this.swapFoliage(true); this.r.render(s, c); this.swapFoliage(false); this.r.autoClear = true; this.r.setRenderTarget(null);
  }
  swapFoliage(on) { for (const m of this.foliage || []) { if (on) { m.userData.mat = m.material; m.material = m.userData.depth; } else m.material = m.userData.mat; } }
  dynShadow(focus) {
    const c = this.dCam, S = G.uSunD.value; c.position.copy(focus).addScaledVector(S, 12); c.up.set(0, 0, 1); c.lookAt(focus); c.updateMatrixWorld(); c.updateProjectionMatrix(); c.matrixWorldInverse.copy(c.matrixWorld).invert(); G.uDM.value.multiplyMatrices(this.bias, c.projectionMatrix).multiply(c.matrixWorldInverse); c.layers.set(2);
    const s = this.scene; this.r.setRenderTarget(this.dRT); this.r.clear(); s.overrideMaterial = this.depthMat; this.r.render(s, c); s.overrideMaterial = null; this.r.setRenderTarget(null);
  }
  setBounds(B) { const [x0, z0, x1, z1] = this.bounds = B.bounds; this.topY = B.sea ? 8 : 14; if (B.sea) G.uAORect.value.set(-92, -172, 1 / 188, 1 / 254); else G.uAORect.value.set(x0 - 2, z0 - 2, 1 / (x1 - x0 + 4), 1 / (z1 - z0 + 4)); }
  // Top-down height map, then horizon-based occlusion and lamp pools from it
  bakeAO(lamps) {
    const n = this.tier.ao, [x0, z0, sx, sz] = G.uAORect.value.toArray(), W = 1 / sx, H = 1 / sz, before = G.uAO.value, o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    const h = new THREE.WebGLRenderTarget(n, n, { ...o, type: this.r.extensions.has('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), out = new THREE.WebGLRenderTarget(n, n, { ...o, depthBuffer: false });
    const c = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 1, 200); c.position.set(x0 + W / 2, 120, z0 + H / 2); c.up.set(0, 0, -1); c.lookAt(c.position.x, 0, c.position.z); c.updateMatrixWorld(); c.layers.set(1);
    const hm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float vY; void main(){ vec4 p = vec4(position,1.);\n#ifdef USE_INSTANCING\n p = instanceMatrix * p;\n#endif\n p = modelMatrix * p; vY = p.y; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: 'varying float vY; void main(){ gl_FragColor = vec4(vY, 0., 0., 1.); }' });
    const s = this.scene, bg = this.r.getClearColor(new THREE.Color()).clone(); s.overrideMaterial = hm; this.r.setRenderTarget(h); this.r.setClearColor(0x000000, 1); this.r.render(s, c); s.overrideMaterial = null; this.r.setClearColor(bg, 1);
    const L = lamps.slice(0, 40).map((l) => new THREE.Vector4(l.x + l.dx, l.y, l.z + l.dz, 1)); while (L.length < 40) L.push(new THREE.Vector4());
    const am = new THREE.ShaderMaterial({ uniforms: { t: { value: h.texture }, m: { value: new THREE.Vector4(x0, z0, W, H) }, L: { value: L } }, vertexShader: FV, fragmentShader: /* glsl */`
      precision highp float; varying vec2 vUv; uniform sampler2D t; uniform vec4 m; uniform vec4 L[40]; float H(vec2 u){ return texture2D(t, vec2(u.x, 1. - u.y)).r; } float hh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main(){ vec2 w = m.xy + vUv * m.zw; float h0 = H(vUv); float a = 0., j = 0.; for (int i = 0; i < 12; i++) { float an = (float(i) + j) / 12. * 6.2831853; vec2 d = vec2(cos(an), sin(an)); float hz = 0.; float r = .13; for (int k = 0; k < 9; k++) { float dh = H(vUv + d * r / m.zw) - h0; if (dh > .015) { float s = dh / sqrt(dh * dh + r * r); hz = max(hz, s * (1. - smoothstep(2., 7., r) * .75)); } r *= 1.6; } a += hz; }
        float ao = clamp(1. - a / 12. * .95, 0., 1.); float l = 0.; for (int i = 0; i < 40; i++) if (L[i].w > .5) { vec3 v = vec3(L[i].x, L[i].y + 5.2, L[i].z) - vec3(w.x, h0, w.y); float d2 = dot(v, v); l += max(v.y, 0.) / sqrt(d2) * 26. / (d2 + 6.) * smoothstep(400., 60., d2); } l = 1.25 * l / (l + .8); gl_FragColor = vec4(h0, ao * ao * .4 + ao * .6, l, 1.); }` }); this.full(am, out); am.dispose();
    h.dispose(); hm.dispose(); G.uAO.value = out.texture; if (this.aoRT) this.aoRT.dispose(); this.aoRT = out; void before;
  }
  full(mat, target) { this.fs = this.fs || new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.fc = this.fc || new THREE.Camera(); this.fs.frustumCulled = false; mat.depthTest = mat.depthWrite = false; this.fs.material = mat; this.r.setRenderTarget(target); this.r.render(this.fs, this.fc); this.r.setRenderTarget(null); }

  setTime(id) {
    const T = TIMES[id] || TIMES.golden; this.T = T; const a = T.az * Math.PI / 180, e = T.el * Math.PI / 180; G.uSunD.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).normalize();
    const u = this.su; u.uZen.value.set(T.zen); u.uMid.value.set(T.mid); u.uHor.value.set(T.hor); u.uGlow.value.set(T.glow); u.uC0.value.set(T.cloud[0]); u.uC1.value.set(T.cloud[1]); u.uGround.value.set(T.ground); u.uSkySun.value.set(...T.sun);
    this.seaU.uSea.value.set(T.sea); this.seaU.uSunC.value.set(...T.sun); G.uFogC.value.set(T.fog); G.uFogS.value.set(T.fogS); G.uFogD.value = T.fogD; G.uNight.value = T.night; G.uBounce.value.setRGB(...T.bounce); G.uLampC.value.setRGB(...(T.night ? [2.0, 1.34, 0.74] : [0, 0, 0]));
    this.sun.color.setRGB(...T.sun); this.sun.intensity = 1; this.sun.position.copy(G.uSunD.value).multiplyScalar(100); this.sun.target.position.set(0, 0, 0); this.sun.updateMatrixWorld(); this.sun.target.updateMatrixWorld();
    const old = this.env; this.env = this.pm.fromScene(this.envScene, 0, 0.1, 50); this.scene.environment = this.env.texture; this.scene.environmentIntensity = T.env; if (old) old.dispose(); this.ambient(); this.comp.uniforms.uExp.value = T.exp; if (this.ready) this.bakeStatic();
  }

  // the six soft-light colours, read once from the blurred sky
  ambient() {
    const h = this.env.height, m = new THREE.ShaderMaterial({ defines: { ENVMAP_TYPE_CUBE_UV: '', CUBEUV_TEXEL_WIDTH: 1 / this.env.width, CUBEUV_TEXEL_HEIGHT: 1 / h, CUBEUV_MAX_MIP: `${Math.log2(h) - 2}.0` }, uniforms: { e: { value: this.env.texture } }, vertexShader: FV, fragmentShader: '#include <common>\n#include <cube_uv_reflection_fragment>\nuniform sampler2D e; varying vec2 vUv; void main(){ int i = int(vUv.x * 6.); vec3 d = i == 0 ? vec3(1., 0., 0.) : i == 1 ? vec3(-1., 0., 0.) : i == 2 ? vec3(0., 1., 0.) : i == 3 ? vec3(0., -1., 0.) : i == 4 ? vec3(0., 0., 1.) : vec3(0., 0., -1.); gl_FragColor = vec4(textureCubeUV(e, d, 1.).rgb, 1.); }' });
    const t = new THREE.WebGLRenderTarget(6, 1, { type: THREE.HalfFloatType, depthBuffer: false }), px = new Uint16Array(24); this.full(m, t); this.r.readRenderTargetPixels(t, 0, 0, 6, 1, px); const H = THREE.DataUtils.fromHalfFloat; G.uAmb.value.forEach((v, i) => v.set(H(px[i * 4]), H(px[i * 4 + 1]), H(px[i * 4 + 2]))); t.dispose(); m.dispose();
  }
  makePost() {
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }; this.bl = []; for (let i = 0; i < 5; i++) this.bl.push(new THREE.WebGLRenderTarget(4, 4, o));
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, samples: this.tier.msaa, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }); this.rt.depthTexture.minFilter = this.rt.depthTexture.magFilter = THREE.NearestFilter; this.fx = 2; const u8 = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }; this.aoT = new THREE.WebGLRenderTarget(4, 4, u8); this.ray = new THREE.WebGLRenderTarget(4, 4, o); if (this.r.extensions.has('EXT_color_buffer_float')) { const slim = (t) => { t.internalFormat = 'R11F_G11F_B10F'; t.format = THREE.RGBFormat; }; slim(this.rt.texture); slim(this.ray.texture); this.bl.forEach((b) => slim(b.texture)); } // half the memory traffic
    this.dn = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }, vertexShader: FV, fragmentShader: 'varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(vec2 o){ return min(texture2D(t, vUv + o * px).rgb, vec3(24.)); } void main(){ vec3 c = s(vec2(0)) * 4. + s(vec2(-1,-1)) + s(vec2(1,-1)) + s(vec2(-1,1)) + s(vec2(1,1)); c /= 8.; if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.85, 2.6, l); } gl_FragColor = vec4(c, 1.); }' });
    this.up = new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() } }, vertexShader: FV, fragmentShader: 'varying vec2 vUv; uniform sampler2D t; uniform vec2 px; vec3 s(vec2 o){ return texture2D(t, vUv + o * px).rgb; } void main(){ gl_FragColor = vec4((s(vec2(-2,0)) + s(vec2(2,0)) + s(vec2(0,-2)) + s(vec2(0,2)) + 2. * (s(vec2(-1,1)) + s(vec2(1,1)) + s(vec2(1,-1)) + s(vec2(-1,-1)))) / 12., 1.); }' });
    // contact shadows from the depth buffer, at half resolution
    this.ssao = new THREE.ShaderMaterial({ uniforms: { d: { value: this.rt.depthTexture }, pi: { value: new THREE.Vector4() }, px: { value: new THREE.Vector2() } }, vertexShader: FV, fragmentShader: /* glsl */`
      precision highp float; precision highp sampler2D; varying vec2 vUv; uniform sampler2D d; uniform vec4 pi; uniform vec2 px; float Z(vec2 u){ return pi.w / (texture2D(d, u).r * 2. - 1. + pi.z); } vec3 P(vec2 u){ u = (floor(u / px) + .5) * px; float z = Z(u); return vec3((u * 2. - 1.) * pi.xy * z, z); }
      void main(){ vec2 C = vUv - px * .25; vec3 p = P(C); if (p.z > 70.) { gl_FragColor = vec4(1., 1., 1., 1.); return; } vec3 a = P(C + vec2(px.x, 0.)) - p, b = p - P(C - vec2(px.x, 0.)), c = P(C + vec2(0., px.y)) - p, e = p - P(C - vec2(0., px.y)); vec3 n = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(e.z) ? c : e)); if (dot(n, p) > 0.) n = -n;
        float j = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))), R = .55, s = 0.; vec2 k = R / (pi.xy * 2. * p.z); k *= min(1., .16 / max(k.x, k.y));
        for (int i = 0; i < 8; i++) { float r = (float(i) + j) / 8., an = (float(i) + j) * 2.39996; vec3 v = P(C + vec2(cos(an), sin(an)) * r * k) - p; float l = dot(v, v); s += max(dot(v, n) - .012 - .0016 * p.z, 0.) / (l + .015) * smoothstep(1., .1, l / (R * R)); }
        gl_FragColor = vec4(mix(1., pow(clamp(1. - s * .131, 0., 1.), 1.5), smoothstep(70., 40., p.z)), clamp(p.z / 70., 0., 1.), 1., 1.); }` });
    // light shafts: smear the bright sky away from the sun
    this.rays = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, s: { value: new THREE.Vector3() }, asp: { value: 1 } }, vertexShader: FV, fragmentShader: 'varying vec2 vUv; uniform sampler2D t; uniform vec3 s; uniform float asp; void main(){ vec2 v = (s.xy - vUv) * .82 / 14.; float j = fract(52.98 * fract(dot(floor(gl_FragCoord.xy), vec2(.0671, .00584)))); vec3 c = vec3(0.); float w = 1.; vec2 u = vUv + v * j; for (int i = 0; i < 14; i++) { vec2 e = (u - s.xy) * vec2(asp, 1.); c += min(texture2D(t, u).rgb, vec3(3.)) * w * smoothstep(.55, .0, length(e)); u += v; w *= .935; } gl_FragColor = vec4(c / 14. * s.z, 1.); }' });
    this.comp = new THREE.ShaderMaterial({ uniforms: { o: { value: this.aoT.texture }, ry: { value: this.ray.texture }, opx: { value: new THREE.Vector2() }, uFx: { value: 1 }, t: { value: null }, b: { value: null }, uExp: { value: 1 }, uT: { value: 0 }, px: { value: new THREE.Vector2() }, uFast: { value: 0 }, uFade: { value: 0 }, uAsp: { value: 1 }, uGrey: { value: 0 } }, vertexShader: FV, fragmentShader: /* glsl */`
      varying vec2 vUv; uniform sampler2D t, b, o, ry; uniform vec2 opx; uniform float uFx; uniform float uExp, uT, uFast, uFade, uAsp, uGrey; uniform vec2 px;
      vec3 aces(vec3 x){ mat3 a = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777), o = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x = a * x; x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081); return clamp(o * x, 0., 1.); }
      void main(){ vec2 q = vUv - .5; float r2 = dot(q * vec2(min(uAsp, 1.), min(1. / uAsp, 1.)), q * vec2(min(uAsp, 1.), min(1. / uAsp, 1.)));
        vec3 c = texture2D(t, vUv).rgb; vec3 n = texture2D(t, vUv + vec2(px.x, 0.)).rgb + texture2D(t, vUv - vec2(px.x, 0.)).rgb + texture2D(t, vUv + vec2(0., px.y)).rgb + texture2D(t, vUv - vec2(0., px.y)).rgb; vec3 sh = c - n * .25; c = max(c + clamp(sh, -.25, .25) * .32, 0.);
        if (uFx > 1.5) { vec2 m = texture2D(o, vUv).rg; float a = 0., w = 0.; for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { vec2 k = texture2D(o, vUv + (vec2(x, y) * 2. - 1.) * opx).rg; float q = 1. / (.004 + abs(k.g - m.g) / (.02 + m.g)); a += k.r * q; w += q; } a /= w; float lm = max(c.r, max(c.g, c.b)); c *= mix(vec3(a) * mix(vec3(1.06, 1., .97), vec3(1.), a), vec3(1.), smoothstep(.9, 3.5, lm) * .75); }
        if (uFast > .01) { vec3 s = c; float w = 1.; for (int i = 1; i < 6; i++) { float k = 1. - float(i) * .012 * uFast * smoothstep(.02, .28, r2); s += texture2D(t, .5 + q * k).rgb; w += 1.; } c = mix(c, s / w, smoothstep(.03, .2, r2)); }
        c += texture2D(b, vUv).rgb * .13; if (uFx > .5) c += texture2D(ry, vUv).rgb * .55; c *= uExp * (1. - .60 * r2); c = aces(c * 1.12); float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, 1.14 * (1. - uGrey * .8)); c = mix(c, c * c * (3. - 2. * c), .22); c = pow(max(c, 0.), vec3(1. / 2.2)); c += mix(vec3(-.006, .002, .010), vec3(.010, .003, -.008), l);
        float g = fract(sin(dot(gl_FragCoord.xy + fract(uT) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5; c += g * .018; gl_FragColor = vec4(c * (1. - uFade), 1.); }` });
  }
  resize(w, h, dpr) { this.w = w; this.h = h; this.dpr = dpr; this.r.setPixelRatio(1); this.setScale(this.scale); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  setScale(s) { this.scale = s; const W = Math.max(8, Math.round(this.w * this.dpr * s)), H = Math.max(8, Math.round(this.h * this.dpr * s)); this.r.setSize(W, H, false); this.rt.setSize(W, H); this.aoT.setSize(W >> 1, H >> 1); this.ray.setSize(W >> 2, H >> 2); this.comp.uniforms.opx.value.set(1.5 / W, 1.5 / H); this.ssao.uniforms.px.value.set(1 / W, 1 / H); this.rays.uniforms.asp.value = W / H; this.bl.forEach((b, i) => b.setSize(Math.max(2, W >> (i + 2)), Math.max(2, H >> (i + 2)))); this.comp.uniforms.px.value.set(1 / W, 1 / H); this.comp.uniforms.uAsp.value = W / H; }
  setFx(n) { this.fx = n; this.rt.resolveDepthBuffer = n > 1; this.comp.uniforms.uFx.value = n; } // 2: contact shadows and light shafts, 1: light shafts, 0: neither
  // draw everything once, in view or not, so nothing has to load or compile mid-ride
  warm(focus) { const off = []; this.scene.traverse((o) => { if (o.isMesh || o.isPoints) { if (o.frustumCulled) { off.push(o); o.frustumCulled = false; } } }); this.render(focus, 0); for (const o of off) o.frustumCulled = true; }
  render(focus, t) {
    G.uTime.value = t; this.comp.uniforms.uT.value = t % 10; const r = this.r; r.info.reset(); this.dynShadow(focus); this.cam.layers.set(0);
    r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.setRenderTarget(null);
    let src = this.rt; r.autoClear = false; for (let i = 0; i < this.bl.length; i++) { this.dn.uniforms.t.value = src.texture; this.dn.uniforms.px.value.set(1 / src.width, 1 / src.height); this.dn.uniforms.first.value = i ? 0 : 1; this.full(this.dn, this.bl[i]); src = this.bl[i]; }
    for (let i = this.bl.length - 1; i > 0; i--) { this.up.uniforms.t.value = this.bl[i].texture; this.up.uniforms.px.value.set(1 / this.bl[i].width, 1 / this.bl[i].height); this.full(this.up, this.bl[i - 1]); }
    if (this.fx) {
      const e = this.cam.projectionMatrix.elements; this.ssao.uniforms.pi.value.set(1 / e[0], 1 / e[5], e[10], e[14]); if (this.fx > 1) this.full(this.ssao, this.aoT); const v = this.sv = this.sv || new THREE.Vector3(); v.copy(G.uSunD.value).transformDirection(this.cam.matrixWorldInverse); const f = -v.z, u = this.rays.uniforms, on = f > 0.05; u.s.value.set(on ? 0.5 + 0.5 * v.x / f * e[0] : 0, on ? 0.5 + 0.5 * v.y / f * e[5] : 0, 0); const q = u.s.value, out = Math.max(Math.abs(q.x - 0.5), Math.abs(q.y - 0.5)) - 0.5; q.z = on ? Math.max(0, 1 - Math.max(0, out) * 1.6) * (G.uNight.value ? 0.35 : 1) : 0; u.t.value = this.bl[1].texture; if (q.z > 0 || this.rayOn) this.full(this.rays, this.ray); this.rayOn = q.z > 0;
    }
    r.autoClear = true; this.comp.uniforms.t.value = this.rt.texture; this.comp.uniforms.b.value = this.bl[0].texture; this.full(this.comp, null);
  }
}
const FV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
