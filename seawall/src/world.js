// Turns the map description into meshes: city, trees, lamps, cars, paint, birds, boats.
import * as THREE from 'three';
import { patch, noiseGLSL, G } from './shade.js';
import { TILE } from './textures.js';
import { nets, smin, smax, rbox } from './nets.js';
const V3 = THREE.Vector3;

function seeded(k) { return () => (k = (k * 16807) % 2147483647) / 2147483647; }
const staticMesh = (g, m, scene, cast = true) => { const o = new THREE.Mesh(g, m); o.layers.set(0); if (cast) o.layers.enable(1); o.matrixAutoUpdate = false; scene.add(o); return o; };

// Things that survive a change of district: materials, textures and car bodies
const kept = {}, keep = (k, f) => kept[k] ??= f();
const drop = (g) => { g.removeFromParent(); g.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); };

// One district: replaces whatever stood there before
export function buildWorld(B, gfx, tex) {
  if (gfx.map) drop(gfx.map); gfx.map = new THREE.Group(); gfx.scene.add(gfx.map); gfx.foliage = [];
  if (!gfx.far) { gfx.far = new THREE.Group(); gfx.scene.add(gfx.far); backdrop(gfx); gfx.birds = birds(gfx.far); } gfx.far.visible = gfx.sea.visible = !!B.sea;
  gfx.worldMat = keep('world', () => [worldMat(tex, false), worldMat(tex, true)]); chunked(B, gfx.worldMat, gfx.map);
  if (B.trees.length) { trees(B, gfx); litter(B, gfx); } lamps(B, gfx); cars(B, gfx); decals(B, gfx); sculpture(B, gfx.map); return { birds: gfx.birds };
}
// Pieces dropped by the player: their own meshes, rebuilt on every edit
export function buildExtra(B, gfx) { if (gfx.extra) drop(gfx.extra); gfx.extra = new THREE.Group(); gfx.scene.add(gfx.extra); if (B.pos.length) chunked(B, gfx.worldMat, gfx.extra); }
export function pieceMesh(B, gfx) { const g = new THREE.Group(); if (B.pos.length) chunked(B, gfx.worldMat, g, false); return g; }

function chunked(B, mat, group, cast = true) { // split into chunks for culling
  const chunks = new Map(), n = B.pos.length / 9;
  for (let i = 0; i < n; i++) { const o = i * 9, x = (B.pos[o] + B.pos[o + 3] + B.pos[o + 6]) / 3, z = (B.pos[o + 2] + B.pos[o + 5] + B.pos[o + 8]) / 3, w = B.lay[i * 3] >= 10 && B.lay[i * 3] <= 12 ? 1 : 0, k = w ? 'w' : Math.floor(x / 60) + ',' + Math.floor(z / 60); let l = chunks.get(k); if (!l) { chunks.set(k, l = []); l.w = w; } l.push(i); }
  for (const l of chunks.values()) {
    const m = l.length * 3, p = new Float32Array(m * 3), nn = new Float32Array(m * 3), u = new Float32Array(m * 2), a = new Float32Array(m), t = new Float32Array(m * 3); let k = 0;
    for (const i of l) for (let j = 0; j < 3; j++, k++) { const v = i * 3 + j; for (let c = 0; c < 3; c++) { p[k * 3 + c] = B.pos[v * 3 + c]; nn[k * 3 + c] = B.nor[v * 3 + c]; t[k * 3 + c] = B.tin[v * 3 + c]; } u[k * 2] = B.uv[v * 2]; u[k * 2 + 1] = B.uv[v * 2 + 1]; a[k] = B.lay[v]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('auv', new THREE.BufferAttribute(u, 2)); g.setAttribute('alay', new THREE.BufferAttribute(a, 1)); g.setAttribute('atint', new THREE.BufferAttribute(t, 3)); g.computeBoundingSphere(); staticMesh(g, mat[l.w], group, cast);
  }
}
const FACADE = /* glsl */`
// Windows with depth: the wall is cut back to the glass, and behind it stands a room, all worked out per pixel.
float gIn, gB, gSh = 1.0; vec3 gEm;
bool inr(vec2 p, vec4 r){ return p.x > r.x && p.x < r.z && p.y > r.y && p.y < r.w; }
void facade(int li, inout vec3 al, float cd){
  vec2 c = li == 10 ? vec2(1.5, 3.) : li == 11 ? vec2(3.) : vec2(4., 3.), id = floor(vTU / c), q = vTU - id * c; if (vTU.y < .01) return;
  vec4 R = li == 10 ? vec4(.05, .82, 1.45, 2.95) : li == 11 ? vec4(.78, .72, 2.22, 2.40) : vec4(.24, .28, 3.76, 2.46); if (!inr(q, R)) return;
  if (li == 12 && q.y < 1.29) { float bl = abs(fract(q.x * 9.) - .5), bw = fwidth(vTU.x * 9.); gB = mix(clamp(.5 + (.13 - bl) / max(bw, .001), 0., 1.), .26, smoothstep(.35, .8, bw)); if (q.y > 1.20 || gB > .98) { gB = 0.; gAl.a = .5; gNr = vec4(.5, .5, .8, 0.); al = vec3(.10, .11, .115); gIn = 1.; return; } }
  vec3 N = normalize(vWN), d1 = dFdx(vWP), d2 = dFdy(vWP), r1 = cross(d2, N), r0 = cross(N, d1); vec2 s0 = dFdx(vTU), s1 = dFdy(vTU); vec3 T = normalize(r1 * s0.x + r0 * s1.x), Bt = normalize(r1 * s0.y + r0 * s1.y), v = (vWP - cameraPosition) / cd; if (Bt.y < 0.) { Bt = -Bt; T = -T; } T *= sign(dot(r1 * s0.x + r0 * s1.x, T));
  vec3 r = vec3(dot(v, T), dot(v, Bt), max(-dot(v, N), .02)); float dep = li == 10 ? .04 : li == 11 ? .24 : 1.05; vec2 p = q + r.xy / r.z * dep; vec3 S = vec3(dot(uSunD, T), dot(uSunD, Bt), dot(uSunD, N)); gIn = 1.;
  if (!inr(p, R)) { // the side of the opening
    vec2 a = (mix(R.xy, R.zw, step(0., r.xy)) - q) / r.xy; float t = min(a.x, a.y) * r.z / dep; bool side = a.x < a.y; al = al * (side ? .8 : r.y > 0. ? .5 : 1.) * vTi; gAl.a = .9; gNr = vec4(.5, .5, .8, 0.); vec2 h = q + r.xy * min(a.x, a.y) + S.xy / max(S.z, .02) * dep * t; gSh = S.z > 0. && inr(h + (vec2(.5 * (R.x + R.z), .5 * (R.y + R.w)) - h) * .002, R) ? 1. : 0.; gIn = 1. - .55 * t * (li == 12 ? 1. : .6); return; }
  vec2 sp = p + S.xy / max(S.z, .02) * dep; gSh = S.z > .02 ? smoothstep(-.03, .03, min(min(sp.x - R.x, R.z - sp.x), min(sp.y - R.y, R.w - sp.y))) : 0.; if (li == 10) gSh = 1.;
  vec2 f = p - R.xy, sz = R.zw - R.xy; float fr = min(min(f.x, sz.x - f.x), min(f.y, sz.y - f.y)); float hh = h12(id + 7.), h2 = h12(id + 31.), h3 = h12(id * 1.7 + 3.);
  float bar = li == 11 ? min(fr - .055, min(abs(f.x - sz.x * .5) - .03, abs(f.y - sz.y * .52) - .025)) : li == 12 ? min(fr - .05, min(abs(f.x - sz.x * .33) - .03, abs(f.x - sz.x * .66) - .03)) : fr - .012; float aa = fwidth(q.x) + fwidth(q.y); float fm = smoothstep(aa, -aa * .3, bar);
  float cw = h2 < .3 ? 0. : (.10 + .34 * h3) * sz.x, cu = max(smoothstep(cw + .02, cw, f.x), smoothstep(sz.x - cw * .8 - .02, sz.x - cw * .8, f.x)); float bl = h3 > .55 ? step(sz.y * (1. - .75 * h2), f.y) : 0.; float cov = li == 10 ? bl * .9 : max(cu, bl);
  float ff = 1.; vec3 rc = vec3(.38, .33, .28); if (cd < 75. && cov < .95 && fm < .95) {
  vec3 rd = r, o = vec3(p, 0.); vec3 t3 = vec3((rd.x > 0. ? c.x - o.x : -o.x) / rd.x, (rd.y > 0. ? 2.75 - o.y : .02 - o.y) / rd.y, 3.6 / rd.z); float t = min(max(t3.x, 0.), min(max(t3.y, 0.), t3.z)); vec3 h = o + rd * t;
  vec3 wall = mix(mix(vec3(.62, .55, .45), vec3(.35, .45, .47), step(.5, h2)), vec3(.60, .38, .30), step(.82, h3)); rc = wall; if (t3.y <= t + .001) rc = rd.y > 0. ? vec3(.75) : mix(vec3(.30, .19, .11), vec3(.32, .30, .29), step(.6, h3)); else if (t3.z <= t + .001) { vec2 w = h.xy - vec2(c.x * (.25 + .4 * h2), 1.25); rc = abs(w.x) < .38 && abs(w.y - .25) < .3 ? mix(vec3(.75, .7, .6), vec3(.15, .3, .4), h12(floor(w * 7.) + id)) : rc; if (abs(h.x - c.x * .82) < .42 && h.y < 2.05) rc = vec3(.12, .09, .07); }
  ff = 1. - .16 * h.z; float tq = (1.5 + 1.2 * h3) / rd.z; if (tq < t) { vec3 k = o + rd * tq; float x0 = c.x * (.1 + .5 * h3); if (k.x > x0 && k.x < x0 + 1.1 && k.y < .95) { rc = mix(vec3(.30, .12, .08), vec3(.10, .16, .19), h2) * (.6 + .4 * smoothstep(.95, .4, k.y)); ff = .8; } if (length((k.xy - vec2(x0 + 1.35, 1.45)) * vec2(1., 1.2)) < .17) { rc = vec3(3.2, 2.6, 1.7); } } }
  float on = max(step(.52, hh), li == 10 && id.y < .5 ? uNight : 0.); vec3 wc = mix(vec3(1., .60, .28), vec3(1., .84, .62), h2) * (.45 + .75 * h3); float nt = uNight; vec3 lum = wc * on * mix(.34, 1.25, nt) + mix(vec3(.10, .115, .13), vec3(.006, .008, .014), nt);
  vec3 cc = mix(vec3(.80, .76, .68), vec3(.55, .36, .28), step(.75, h2)) * (.72 + .28 * sin(f.x * 46. + 2. * sin(f.y * 2.))); vec3 bc = vec3(.72, .70, .64) * (.62 + .38 * step(.3, fract(f.y * 14.)));
  vec3 ci = rc * ff * lum; vec3 co = (bl > cu ? bc : cc); ci = mix(ci, co * (lum * .75), cov);
  gEm = ci * (1. - fm); gNr = vec4(.5, .5, .8, 1. - fm); gAl.a = mix(.05, .55, fm); al = mix(mix(vec3(.012), co * .30, cov), li == 10 ? vec3(.30, .32, .33) : mix(vec3(.72, .70, .66), vec3(.11, .13, .13), step(.7, h12(vec2(floor(vTU.x / 120.), 3.)))), fm); if (li == 12) gIn = .55;
}
`;
// Two programs: walls with windows, and everything else, so the ground never carries the cost of the rooms
function worldMat(tex, fac) {
  const mat = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }), {
    key: fac ? 'facade' : 'world', uniforms: { uAlb: { value: tex.albedo }, uNrm: { value: tex.normal } },
    vert: 'attribute vec2 auv; attribute float alay; attribute vec3 atint; varying vec2 vTU; varying vec3 vTi; flat varying float vLa;', vertMain: 'vTU = auv; vTi = atint; vLa = alay;',
    frag: `precision highp sampler2DArray; uniform sampler2DArray uAlb, uNrm; varying vec2 vTU; varying vec3 vTi; flat varying float vLa; const float TS[16] = float[16](${TILE.map((t) => t.toFixed(2)).join(',')}); vec4 gAl, gNr; float gWear, gWet; ${noiseGLSL} ${fac ? FACADE : 'const float gIn = 0., gSh = 1.;'}`,
    map: /* glsl */`int li = int(vLa + .5); vec2 tuv = vTU / TS[li]; gAl = texture(uAlb, vec3(tuv, vLa)); gNr = texture(uNrm, vec3(tuv, vLa));
      vec3 al = pow(gAl.rgb, vec3(2.2)); float cd = length(vWP - cameraPosition);
      if (uLite < .5 && cd < 14.0 && li != 10) { vec4 d2 = texture(uAlb, vec3(tuv * 3.7 + .37, vLa)); al *= mix(1.0, .72 + .56 * d2.g / max(gAl.g, .12), .45 * smoothstep(14.0, 3.0, cd) * step(vLa, 9.5) * (li == 5 || li == 1 ? 0.0 : 1.0)); }
      vec2 mw = abs(vWN.y) > .5 ? vWP.xz : vec2(vWP.x + vWP.z, vWP.y * 1.5); float mac = fbt(mw * .13) * .6 + fbt(mw * .9 + 9.) * .4; al *= .80 + .40 * mac;
      vec2 a0 = swAO(); float grime = smoothstep(.86, .45, a0.x); al *= mix(vec3(1.), vec3(.74, .70, .64), grime * (.5 + .7 * mac));
      if (li == 9 || li == 11 || li == 12) { float st = smoothstep(.52, .85, vnt(vec2((vWP.x + vWP.z) * 1.7, vWP.y * .22))); al *= 1. - .22 * st; }
      gWear = 0.; if (li == 0 || li == 4) { float w = smoothstep(.60, .78, fbt(mw * vec2(1.3, .5) + 3.)); gWear = w; al *= 1. - .10 * w; }
      gWet = 0.; ${fac ? '' : /* glsl */`if (li < 5 && vWN.y > .7 && uLite < .5 && cd < 90.) { float far = smoothstep(90., 55., cd); // ground: stains, damp hollows, tyre and wheel marks
        float n1 = vnt(vWP.xz * .55 + 60.), n2 = vnt(vWP.xz * 1.9); float st = smoothstep(.62, .80, n1 * .72 + n2 * .28) * far; al *= 1. - .20 * st; if (vWN.y > .999 && li != 4) { float pd = vnt(vWP.xz * .15 + 23.) * .8 + n1 * .14 + n2 * .06; gWet = smoothstep(.735, .765, pd) * far; al *= 1. - .42 * smoothstep(.70, .75, pd) * far; }
        if (li == 2 && cd < 30.) { float oil = smoothstep(.16, .02, length(fract(vWP.xz * .11 + vnt(floor(vWP.xz * .11)) ) - .5) + .1 * vnt(vWP.xz * 3.)); al *= 1. - .35 * oil; } }`}
      vec3 ti = vTi; ${fac ? /* glsl */`gIn = gB = 0.; gSh = 1.; gEm = vec3(0.); if (li >= 10 && li <= 12 && uLite < .5 && cd < 130. && abs(vWN.y) < .5) { facade(li, al, cd); al = mix(al, vec3(.10, .11, .115), gB); gEm *= 1. - gB; if (gIn > 0.) ti = vec3(1.); }` : ''}
      diffuseColor.rgb = al * ti;`,
    rough: 'float roughnessFactor = mix(clamp(gAl.a - gWear * .18, .05, 1.), .05, gWet); float metalnessFactor = (li == 7) ? gNr.a : 0.; float glass = (li >= 10 && li <= 12) ? gNr.a : 0.;',
    normal: /* glsl */`{ vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vTU), s1 = dFdy(vTU); vec3 N = normal, r1 = cross(q1, N), r0 = cross(N, q0); vec3 T = r1 * s0.x + r0 * s1.x, Bt = r1 * s0.y + r0 * s1.y; float im = inversesqrt(max(max(dot(T, T), dot(Bt, Bt)), 1e-20)); vec2 nn = (gNr.xy * 2. - 1.) * smoothstep(60., 8., cd) * (glass > .5 ? .15 : 1.); nn *= 1. - gWet; normal = normalize(T * im * nn.x + Bt * im * nn.y + N * sqrt(max(1. - dot(nn, nn), .05))); diffuseColor.rgb *= mix(1., clamp(gNr.z * 1.35, .5, 1.1), .6); }`,
    emissive: !fac ? ' ' : /* glsl */`totalEmissiveRadiance += gEm; if (glass > .5 && gIn <= 0.) { vec2 cell = li == 10 ? floor(vTU / vec2(1.5, 3.)) : li == 11 ? floor(vTU / 3.) : floor(vTU / vec2(4., 3.)); float hh = h12(cell + 7.); float on = step(.52, hh); vec3 wc = mix(vec3(1., .62, .30), vec3(1., .86, .64), h12(cell + 31.)); totalEmissiveRadiance += wc * on * (uNight * 1.5 + .05) * (.55 + .45 * vnt(vTU * 2.)); }`,
  });
  // glass reflects the sky at grazing angles
  const g0 = mat.onBeforeCompile; mat.onBeforeCompile = (s) => { g0(s); s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor = mix(material.specularColor, vec3(.13), glass);').replace('directLight.color *= swSun();', 'directLight.color *= swSun() * gSh;').replace('vec2 sw = swAO();', 'vec2 sw = swAO(); if (gIn > 0.) sw.x *= gIn; if (gWet > 0.) material.specularColor = mix(material.specularColor, vec3(.03), gWet);').replace('vec3 totalSpecular = reflectedLight.directSpecular', 'reflectedLight.directSpecular /= 1. + reflectedLight.directSpecular * (vWN.y > .7 ? .85 : .25); vec3 totalSpecular = reflectedLight.directSpecular'); };
  return mat;
}

// ---------- foliage ----------
function leafTex(draw, s = 256) { const c = document.createElement('canvas'); c.width = c.height = s; draw(c.getContext('2d'), s); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function trees(B, gfx) {
  const r = seeded(77);
  const leaf = keep('leaf', () => leafTex((x, s) => { x.clearRect(0, 0, s, s); for (let i = 0; i < 95; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * s * 0.40, px = s / 2 + Math.cos(a) * d, py = s / 2 + Math.sin(a) * d, l = 14 + r() * 13; x.save(); x.translate(px, py); x.rotate(r() * 6.28); const g = 72 + r() * 70; x.fillStyle = `rgb(${g * 0.72 | 0},${g * 1.12 | 0},${g * 0.36 | 0})`; x.beginPath(); x.moveTo(-l, 0); x.quadraticCurveTo(0, -l * 0.62, l, 0); x.quadraticCurveTo(0, l * 0.62, -l, 0); x.fill(); x.strokeStyle = 'rgba(210,225,150,.35)'; x.lineWidth = 1; x.beginPath(); x.moveTo(-l, 0); x.lineTo(l, 0); x.stroke(); x.restore(); } }));
  const frond = keep('frond', () => leafTex((x, s) => { x.clearRect(0, 0, s, s); x.strokeStyle = 'rgb(128,130,70)'; x.lineWidth = 5; x.beginPath(); x.moveTo(s / 2, s); x.lineTo(s / 2, 4); x.stroke(); for (let i = 0; i < 46; i++) { const y = s - 14 - i * (s - 24) / 46, w = Math.sin(Math.min(1, (i + 3) / 14) * 1.57) * (1 - Math.pow(i / 47, 4)) * s * 0.47; for (const k of [-1, 1]) { const g = 80 + r() * 55; x.strokeStyle = `rgb(${g * 0.75 | 0},${g * 1.05 | 0},${g * 0.42 | 0})`; x.lineWidth = 4.6; x.beginPath(); x.moveTo(s / 2, y); x.quadraticCurveTo(s / 2 + k * w * 0.6, y - 8, s / 2 + k * w, y + 16 + r() * 8 - 26); x.stroke(); } } }));
  const sets = { round: { p: [], n: [], u: [], t: leaf }, palm: { p: [], n: [], u: [], t: frond } }, tr = { p: [], n: [] };
  const card = (S, c, x, y, nn) => { const P = [c.clone().sub(x).sub(y), c.clone().add(x).sub(y), c.clone().add(x).add(y), c.clone().sub(x).add(y)], U = [[0, 0], [1, 0], [1, 1], [0, 1]]; for (const i of [0, 1, 2, 0, 2, 3]) { S.p.push(...P[i].toArray()); S.u.push(...U[i]); const q = nn(P[i]); S.n.push(q.x, q.y, q.z); } };
  const tube = (pts, r0, r1) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 1, 8, false), p = g.attributes.position, nn = g.attributes.normal, ix = g.index; for (let i = 0; i < p.count; i++) { const ring = Math.floor(i / 9), c = new THREE.CatmullRomCurve3(pts).getPointAt(ring / 10), k = r0 + (r1 - r0) * ring / 10; p.setXYZ(i, c.x + nn.getX(i) * k, c.y + nn.getY(i) * k, c.z + nn.getZ(i) * k); } for (let i = 0; i < ix.count; i++) { const j = ix.getX(i); tr.p.push(p.getX(j), p.getY(j), p.getZ(j)); tr.n.push(nn.getX(j), nn.getY(j), nn.getZ(j)); } };
  for (const t of B.trees) {
    const o = new V3(t.x, t.y, t.z);
    if (t.kind === 'palm') {
      const h = 8 + r() * 3.5, lx = (r() - 0.5) * 1.8, lz = (r() - 0.5) * 1.8, top = o.clone().add(new V3(lx, h, lz)); tube([o.clone(), o.clone().add(new V3(lx * 0.1, h * 0.33, lz * 0.1)), o.clone().add(new V3(lx * 0.5, h * 0.7, lz * 0.5)), top], 0.23, 0.13);
      const N = 17; for (let i = 0; i < N; i++) { const a = i / N * 6.283 * 2.618, el = 0.95 - i / N * 1.5, L = 2.7 + r() * 0.7, d = new V3(Math.cos(a), 0, Math.sin(a)); let p = top.clone(), e = el; const w = 0.62, side = new V3(-d.z, 0, d.x), K = 5; for (let k = 0; k < K; k++) { const q = p.clone().addScaledVector(d, Math.cos(e) * L / K).add(new V3(0, Math.sin(e) * L / K, 0)), S = sets.palm, sag = 0.16; for (const s of [-1, 1]) { const A = [p, p.clone().addScaledVector(side, s * w).add(new V3(0, -sag, 0)), q.clone().addScaledVector(side, s * w).add(new V3(0, -sag, 0)), q], U = [[0.5, k / K], [0.5 + s * 0.5, k / K], [0.5 + s * 0.5, (k + 1) / K], [0.5, (k + 1) / K]]; for (const j of [0, 1, 2, 0, 2, 3]) { S.p.push(A[j].x, A[j].y, A[j].z); S.u.push(...U[j]); const nq = new V3(0, 1, 0).addScaledVector(d, 0.35).normalize(); S.n.push(nq.x, nq.y, nq.z); } } p = q; e -= 0.42; } }
    } else {
      const h = 2.5 + r() * 0.6, R = 1.75 + r() * 0.5, c = o.clone().add(new V3(0, h + R * 0.75, 0)); tube([o.clone(), o.clone().add(new V3(0.05, h * 0.5, 0.04)), o.clone().add(new V3(-0.04, h, 0)), c], 0.13, 0.05);
      for (let i = 0; i < 4; i++) { const a = i * 1.57 + r(); tube([o.clone().add(new V3(0, h * 0.85, 0)), o.clone().add(new V3(Math.cos(a) * 0.5, h + 0.5, Math.sin(a) * 0.5)), c.clone().add(new V3(Math.cos(a) * R * 0.7, 0.2, Math.sin(a) * R * 0.7))], 0.06, 0.02); }
      for (let i = 0; i < 125; i++) { const a = r() * 6.283, y = r() * 2 - 1, s = Math.sqrt(1 - y * y), k = 0.55 + 0.45 * Math.sqrt(r()), lump = 1 + 0.22 * Math.sin(a * 3 + y * 4), d = new V3(Math.cos(a) * s * lump, y * 0.78, Math.sin(a) * s * lump), p = c.clone().addScaledVector(d, R * k), x = new V3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), yv = new V3(r() - 0.5, r() - 0.5, r() - 0.5).cross(x).normalize(), z = 0.42 + r() * 0.2; card(sets.round, p, x.multiplyScalar(z), yv.multiplyScalar(z), (q) => q.clone().sub(c).add(new V3(0, 0.5, 0)).normalize()); }
    }
  }
  for (const [id, S] of Object.entries(sets)) {
    if (!S.p.length) continue;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(S.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(S.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(S.u, 2));
    const m = keep('foliage' + id, () => { const m = patch(new THREE.MeshStandardMaterial({ map: S.t, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.72, envMapIntensity: 0.7 }), { leaf: true, vertMain: 'transformed += vec3(sin(uTime * 1.3 + position.x * .7 + position.y), .3 * sin(uTime * 1.9 + position.z), cos(uTime * 1.1 + position.z * .8)) * .035;' });
    const fm = m.onBeforeCompile; m.onBeforeCompile = (s) => { fm(s); s.fragmentShader = s.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); }; m.userData.depth = new THREE.MeshBasicMaterial({ map: S.t, alphaTest: 0.42, side: THREE.DoubleSide, colorWrite: false }); return m; });
    const o = new THREE.Mesh(g, m); o.layers.set(0); o.layers.enable(3); o.userData.depth = m.userData.depth; o.matrixAutoUpdate = false; gfx.map.add(o); gfx.foliage.push(o);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tr.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(tr.n, 3));
  const o = new THREE.Mesh(g, keep('trunk', () => patch(new THREE.MeshStandardMaterial({ color: 0x7a6248, roughness: 0.95 }), { frag: noiseGLSL, map: 'diffuseColor.rgb *= .55 + .7 * vnt(vec2(vWP.y * 9., vWP.x + vWP.z)) ;', key: 'trunk' }))); o.layers.enable(3); o.userData.depth = keep('solid2', () => new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })); o.matrixAutoUpdate = false; gfx.map.add(o); gfx.foliage.push(o);
}

// Fallen leaves around every tree: one draw call
function litter(B, gfx) {
  const r = seeded(311), T = B.trees.filter((t) => t.kind !== 'palm'), n = T.length * 26; if (!n) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 0, .25, -.5, 1, 0, 0, -1, 0, 0, 1, 0, 0, 0, .3, .5], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  const m = keep('litter', () => patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide }), { key: 'plain' })), o = new THREE.InstancedMesh(g, m, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(), C = [0xb0702c, 0x8c4a22, 0xc49a3a, 0x6d6a2c, 0x7a3b22]; let k = 0;
  for (const t of T) for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = 0.8 + Math.pow(r(), 0.7) * 6.5, x = t.x + Math.cos(a) * d + 0.9, z = t.z + Math.sin(a) * d, y = gfx.floorAt ? gfx.floorAt(x, z, t.y + 0.8) : null; if (y === null) continue; e.set((r() - 0.5) * 0.4, r() * 6.283, (r() - 0.5) * 0.4); const s = 0.035 + r() * 0.04; M.compose(new V3(x, y + 0.012, z), q.setFromEuler(e), new V3(s, s, s)); o.setMatrixAt(k, M); o.setColorAt(k++, c.set(C[r() * 5 | 0])); }
  o.count = k; o.computeBoundingSphere(); gfx.map.add(o);
}
function lamps(B, gfx) {
  const mg = mergeGeo([[new THREE.CylinderGeometry(0.05, 0.085, 5.4, 10), [0, 2.7, 0]], [new THREE.CylinderGeometry(0.13, 0.17, 0.5, 12), [0, 0.25, 0]], [new THREE.CylinderGeometry(0.035, 0.04, 1.5, 8), [0.7, 5.45, 0], [0, 0, Math.PI / 2 - 0.12]], [new THREE.BoxGeometry(0.66, 0.09, 0.24), [1.5, 5.52, 0]]]);
  const lg = mergeGeo([[new THREE.BoxGeometry(0.52, 0.03, 0.17), [1.5, 5.465, 0]]]);
  const m = keep('post', () => patch(new THREE.MeshStandardMaterial({ color: 0x23383c, roughness: 0.45, metalness: 0.5 }), { key: 'plain' })), lm = keep('lamp', () => new THREE.MeshBasicMaterial({ color: 0xffffff })); gfx.lampMat = lm;
  const a = new THREE.InstancedMesh(mg, m, B.lamps.length), b = new THREE.InstancedMesh(lg, lm, B.lamps.length), M = new THREE.Matrix4(), q = new THREE.Quaternion();
  B.lamps.forEach((l, i) => { const ang = l.a < 0 ? Math.PI : (l.x > 40 ? Math.PI : (i % 4) * Math.PI / 2); q.setFromAxisAngle(new V3(0, 1, 0), ang); l.dx = Math.cos(ang) * 1.5; l.dz = -Math.sin(ang) * 1.5; M.compose(new V3(l.x, l.y, l.z), q, new V3(1, 1, 1)); a.setMatrixAt(i, M); b.setMatrixAt(i, M); });
  for (const o of [a, b]) { o.frustumCulled = false; gfx.map.add(o); } a.layers.enable(3); a.userData.depth = keep('solid', () => new THREE.MeshBasicMaterial({ colorWrite: false })); gfx.foliage.push(a);
}
function mergeGeo(list) { const p = [], n = []; for (const [g0, t, r] of list) { const g = g0.toNonIndexed(); if (r) g.rotateX(r[0]).rotateY(r[1]).rotateZ(r[2]); g.translate(...t); p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g; }
const fromNets = (r) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(r.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(r.nor, 3)); g.setIndex(r.idx); return g; };

// shut lines, sills, bumpers, handles, grille and plates, drawn onto the body
const CARMAP = /* glsl */`vec3 lp = vLP; float ax = abs(lp.x), cTrim = 0.; float w0 = .006 + fwidth(lp.z) * .7; float sd = step(.6, ax) * step(.30, lp.y);
  float ln = max(max(smoothstep(w0, w0 * .4, abs(lp.z - .06)), smoothstep(w0, w0 * .4, abs(lp.z + .92))), smoothstep(w0, w0 * .4, abs(lp.z - .95 + .25 * max(0., .7 - lp.y)))) * sd * step(lp.y, 1.38); float wy = .006 + fwidth(lp.y) * .7; ln = max(ln, smoothstep(wy, wy * .4, abs(lp.y - .36)) * sd * step(abs(lp.z), .95));
  float wx = .006 + fwidth(lp.x) * .7; float top = step(.78, lp.y); ln = max(ln, top * step(lp.z, -.98) * smoothstep(wx, wx * .4, abs(ax - .70))); ln = max(ln, top * step(1.18, lp.z) * smoothstep(wx, wx * .4, abs(ax - .68)));
  float hd = step(abs(lp.y - .80), .018) * step(.6, ax) * (step(abs(lp.z + .0), .0) + step(abs(lp.z - .82), .08) + step(abs(lp.z + .08), .08)); cTrim = max(step(lp.y, .335), max(hd, 0.)); float en = step(1.98, abs(lp.z)); cTrim = max(cTrim, en * step(lp.y, .50)); if (lp.z < -2. && ax < .42 && abs(lp.y - .655) < .06) { cTrim = 1.; }
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018), max(cTrim, ln * .85)); if (en > .5 && ax < .19 && abs(lp.y - .46) < .05) { diffuseColor.rgb = vec3(.75, .74, .68) * (1. - .8 * step(abs(lp.y - .46), .026) * step(.35, fract(lp.x * 21.)) * step(ax, .155)); }`;
const NEAR = 'float nc = length(vWP - cameraPosition); if (nc < 3.2 && h12(gl_FragCoord.xy) > smoothstep(1.9, 3.2, nc)) discard; '; // a car right by the camera fades out of the way
function cars(B, gfx) {
  const all = B.props.filter((p) => p.kind === 'car').sort((a, b) => a.z - b.z), COL = [0xb8442f, 0x2f6f78, 0xe8e2d4, 0xd9a441, 0x33383d];
  const parts = gfx.carParts = keep('cars', () => {
  const cabin = (x, y, z, e) => { const t = Math.max(0, (y - 0.85) / 0.6), hz = 1.32 - t * 0.5, hx = 0.80 - t * 0.15; return rbox(x, y - 1.05, z - 0.12 - t * 0.04, hx + e, 0.42 + e, hz + e, 0.14); };
  const wheel = (x, y, z, r, w) => { let d = 9; for (const a of [-1.32, 1.34]) d = Math.min(d, Math.max(Math.hypot(y - 0.33, z - a) - r, 0.62 - Math.abs(x) - w)); return d; };
  const body = (x, y, z) => { const nose = 0.06 * Math.pow(Math.abs(z) / 2.1, 4); let d = rbox(x, y - 0.58 - 0.03 * z * -0.4, z, 0.9 - 0.12 * Math.pow(Math.abs(z) / 2.15, 6) - Math.max(0, y - 0.6) * 0.12, 0.30 - nose, 2.12, 0.13); d = smin(d, cabin(x, y, z, 0), 0.12); d = smax(d, -wheel(x, y, z, 0.41, 0.02), 0.03); return d; };
  const glass = (x, y, z) => { let w = 9; const t = Math.max(0, (y - 0.85) / 0.6); w = Math.min(w, rbox(x, y - 1.15, z + 0.42, 2, 0.17, 0.48, 0.05), rbox(x, y - 1.15, z - 0.62, 2, 0.17, 0.44, 0.05), rbox(x, y - 1.15, z - 0.12, 0.60 - t * 0.12, 0.19, 3, 0.05)); return Math.max(cabin(x, y, z, 0.012), w); };
  const bg = fromNets(nets(body, [-1.05, 0.15, -2.3], [1.05, 1.65, 2.3], 0.085)), gg = fromNets(nets(glass, [-0.95, 0.85, -1.6], [0.95, 1.5, 1.7], 0.07));
  const wl = [], hub = []; for (const x of [-0.8, 0.8]) for (const z of [-1.32, 1.34]) { wl.push([new THREE.CylinderGeometry(0.33, 0.33, 0.22, 24), [x, 0.33, z], [0, 0, Math.PI / 2]]); hub.push([new THREE.CylinderGeometry(0.2, 0.21, 0.235, 14), [x, 0.33, z], [0, 0, Math.PI / 2]]); }
  for (const x of [-0.98, 0.98]) wl.push([new THREE.BoxGeometry(0.2, 0.13, 0.16), [x, 0.97, -0.72]]); for (const k of [0, 1, 2, 3, 4]) for (const x of [-0.8, 0.8]) for (const z of [-1.32, 1.34]) hub.push([new THREE.BoxGeometry(0.25, 0.06, 0.3), [x, 0.33, z], [k * Math.PI / 5, 0, 0]]);
  const li = []; for (const x of [-0.62, 0.62]) { li.push([new THREE.BoxGeometry(0.34, 0.1, 0.05), [x, 0.66, -2.09]]); } const tl = []; for (const x of [-0.64, 0.64]) tl.push([new THREE.BoxGeometry(0.32, 0.09, 0.05), [x, 0.68, 2.09]]);
  const list = [[bg, patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0.12 }), { key: 'carpaint', vert: 'varying vec3 vLP;', vertMain: 'vLP = position;', frag: 'varying vec3 vLP;' + noiseGLSL, map: NEAR + CARMAP, rough: 'float roughnessFactor = mix(roughness, .85, cTrim); float metalnessFactor = metalness;' })], [gg, patch(new THREE.MeshStandardMaterial({ color: 0x0a0e11, roughness: 0.06, metalness: 0.6 }), { key: 'carplain', frag: noiseGLSL, map: NEAR })], [mergeGeo(wl), patch(new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.9 }), { key: 'carplain', frag: noiseGLSL, map: NEAR })], [mergeGeo(hub), patch(new THREE.MeshStandardMaterial({ color: 0xb5b8ba, roughness: 0.3, metalness: 0.8 }), { key: 'carplain', frag: noiseGLSL, map: NEAR })], [mergeGeo(li), patch(new THREE.MeshStandardMaterial({ color: 0xf4f0e4, roughness: 0.15 }), { key: 'carplain', frag: noiseGLSL, map: NEAR })], [mergeGeo(tl), patch(new THREE.MeshStandardMaterial({ color: 0x8e1712, roughness: 0.2 }), { key: 'carplain', frag: noiseGLSL, map: NEAR })]];
  for (const q of list) q[0].userData.keep = true; return list; });
  for (let c = 0; c < all.length; c += 2) { const list = all.slice(c, c + 2); parts.forEach(([g, m], k) => { // in pairs, so cars out of view cost nothing
    const o = new THREE.InstancedMesh(g, m, list.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(); list.forEach((c, i) => { q.setFromEuler(new THREE.Euler(-c.pitch, c.yaw || 0, 0)); M.compose(new V3(c.x, c.y, c.z), q, new V3(1, 1, 1)); o.setMatrixAt(i, M); if (!k) o.setColorAt(i, new THREE.Color(COL[c.c])); });  if (k < 3) o.layers.enable(1); gfx.map.add(o); }); }
}

function sculpture(B, scene) {
  const p = B.props.find((q) => q.kind === 'sculpture'); if (!p) return;
  const f = (x, y, z) => { let d = 9; for (let i = 0; i < 3; i++) { const a = i * 2.094, X = x * Math.cos(a) + z * Math.sin(a), Z = -x * Math.sin(a) + z * Math.cos(a), r = Math.hypot(X - 0.55, y - 1.5 - i * 0.28); d = smin(d, Math.hypot(r - 1.05 - i * 0.12, Z) - 0.13, 0.3); } return d; };
  const o = new THREE.Mesh(fromNets(nets(f, [-2.3, 0, -2.3], [2.3, 4, 2.3], 0.1)), patch(new THREE.MeshPhysicalMaterial({ color: 0xe0593c, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.15 }), { key: 'paint' })); o.position.set(p.x, p.y + 0.5, p.z); o.layers.enable(1); scene.add(o);
}

// ---------- paint ----------
function decals(B, gfx) {
  const [R, m] = keep('paint', () => { const S = 2048, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), R = {}, r = seeded(5);
  const cell = (id, px, py, w, h, fn) => { R[id] = [px / S, 1 - (py + h) / S, w / S, h / S]; x.save(); x.beginPath(); x.rect(px + 2, py + 2, w - 4, h - 4); x.clip(); x.translate(px, py); fn(w, h); x.restore(); };
  const F = '"Saira Stencil One","Arial Black",Impact,sans-serif';
  const graf = (txt, fill, out, sh) => (w, h) => { x.textAlign = 'center'; x.textBaseline = 'middle'; const n = txt.length, fs = h * 0.80; for (let pass = 0; pass < 4; pass++) for (let i = 0; i < n; i++) { x.save(); x.translate(w * (0.5 + (i - (n - 1) / 2) * 0.86 / n), h * (0.52 + Math.sin(i * 2.1) * 0.035)); x.rotate(Math.sin(i * 1.7) * 0.13); x.scale(Math.min(1.35, w / n / fs * 1.34), 1); x.font = `900 ${fs}px ${F}`; x.lineJoin = 'round'; if (pass === 0) { x.strokeStyle = sh; x.lineWidth = fs * 0.24; x.strokeText(txt[i], fs * 0.05, fs * 0.05); } else if (pass === 1) { x.strokeStyle = out; x.lineWidth = fs * 0.16; x.strokeText(txt[i], 0, 0); } else if (pass === 2) { const g = x.createLinearGradient(0, -fs / 2, 0, fs / 2); fill.forEach((f, k) => g.addColorStop(k / (fill.length - 1), f)); x.fillStyle = g; x.fillText(txt[i], 0, 0); } else { x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = fs * 0.022; x.beginPath(); x.moveTo(-fs * 0.18, -fs * 0.25); x.lineTo(-fs * 0.02, -fs * 0.29); x.stroke(); } x.restore(); } for (let i = 0; i < 26; i++) { x.fillStyle = fill[i % fill.length]; x.globalAlpha = 0.6; x.fillRect(r() * w, h * (0.7 + r() * 0.1), 2, r() * h * 0.2); } };
  cell('tag1', 0, 0, 1024, 256, graf('KICKBACK', ['#ffe08a', '#ff7a4d', '#d8345f'], '#16202c', '#6fd3d6')); cell('tag2', 1024, 0, 1024, 256, graf('LOWTIDE', ['#c9fff2', '#35b7b4', '#175b86'], '#0f1a24', '#ffb35c')); cell('tag3', 0, 256, 1024, 256, graf('SALTY', ['#ffffff', '#ffc3d8', '#f0628b'], '#2a1430', '#7ee08f'));
  cell('mural', 0, 512, 1024, 448, (w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#f6b26b'); g.addColorStop(0.55, '#ef7b62'); g.addColorStop(1, '#b8476b'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#ffe9b8'; x.beginPath(); x.arc(w * 0.7, h * 0.48, h * 0.27, 0, 7); x.fill(); const wv = ['#1c7a86', '#14606f', '#0e4a5b', '#0a3546']; wv.forEach((q, i) => { x.fillStyle = q; x.beginPath(); x.moveTo(0, h); for (let k = 0; k <= w; k += 8) x.lineTo(k, h * (0.55 + i * 0.12) + Math.sin(k * 0.012 * (1 + i * 0.2) + i * 1.9) * h * 0.06); x.lineTo(w, h); x.fill(); x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 5; x.beginPath(); for (let k = 0; k <= w; k += 8) x.lineTo(k, h * (0.55 + i * 0.12) + Math.sin(k * 0.012 * (1 + i * 0.2) + i * 1.9) * h * 0.06 + 5); x.stroke(); }); x.fillStyle = '#16202c'; x.save(); x.translate(w * 0.32, h * 0.40); x.rotate(-0.35); x.beginPath(); x.roundRect(-130, -9, 260, 18, 9); x.fill(); for (const k of [-85, 85]) { x.beginPath(); x.arc(k, 22, 15, 0, 7); x.fill(); } x.restore(); });
  cell('mural2', 1024, 512, 1024, 448, (w, h) => { x.fillStyle = '#f0e6d2'; x.fillRect(0, 0, w, h); const C = ['#e2694f', '#3f8f94', '#e9b949', '#2b4660', '#e8a79a']; for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) { const s = w / 9; x.save(); x.translate((i + 0.5) * s, (j + 0.5) * s); x.rotate(Math.floor(r() * 4) * Math.PI / 2); x.fillStyle = C[Math.floor(r() * 5)]; const k = r(); if (k < 0.45) { x.beginPath(); x.moveTo(-s / 2, -s / 2); x.arc(-s / 2, -s / 2, s, 0, Math.PI / 2); x.fill(); } else if (k < 0.75) { x.beginPath(); x.arc(0, 0, s * 0.42, 0, 7); x.fill(); x.fillStyle = C[Math.floor(r() * 5)]; x.beginPath(); x.arc(0, 0, s * 0.2, 0, 7); x.fill(); } else { x.beginPath(); x.moveTo(-s / 2, -s / 2); x.lineTo(s / 2, -s / 2); x.lineTo(-s / 2, s / 2); x.fill(); } x.restore(); } });
  cell('wave', 0, 960, 512, 256, (w, h) => { x.strokeStyle = 'rgba(245,240,228,.92)'; x.lineWidth = 17; x.lineCap = 'round'; for (let j = 0; j < 4; j++) { x.beginPath(); for (let k = 24; k <= w - 24; k += 4) x.lineTo(k, h * (0.2 + j * 0.2) + Math.sin(k * 0.037) * 19); x.stroke(); } });
  cell('logo', 512, 960, 512, 256, (w, h) => { x.fillStyle = 'rgba(246,240,226,.9)'; x.font = `900 104px ${F}`; x.textAlign = 'center'; x.fillText('SEAWALL', w / 2, h * 0.56, w * 0.94); x.font = `900 34px ${F}`; x.fillText('PIER DISTRICT SKATE PLAZA', w / 2, h * 0.76, w * 0.92); x.fillRect(16, h * 0.83, w - 32, 8); });
  cell('sun', 1024, 960, 256, 256, (w, h) => { x.fillStyle = 'rgba(233,185,73,.95)'; x.translate(w / 2, h / 2); x.beginPath(); x.arc(0, 0, 62, 0, 7); x.fill(); for (let i = 0; i < 12; i++) { x.rotate(Math.PI / 6); x.beginPath(); x.moveTo(-13, -76); x.lineTo(13, -76); x.lineTo(0, -118); x.fill(); } });
  cell('stripe', 1280, 960, 256, 256, (w, h) => { x.fillStyle = 'rgba(245,240,228,.92)'; for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(i * 44, h); x.lineTo(i * 44 + 22, h); x.lineTo(i * 44 + 22 + 60, 0); x.lineTo(i * 44 + 60, 0); x.fill(); } });
  cell('crack', 1536, 960, 256, 256, (w, h) => { const walk = (px, py, a, l, th) => { x.lineWidth = th; x.strokeStyle = 'rgba(28,26,24,.72)'; x.beginPath(); x.moveTo(px, py); for (let i = 0; i < l; i++) { a += (r() - 0.5) * 0.9; px += Math.cos(a) * 9; py += Math.sin(a) * 9; x.lineTo(px, py); if (r() < 0.13 && th > 1) { x.stroke(); walk(px, py, a + (r() - 0.5) * 2, l * 0.4, th * 0.6); x.lineWidth = th; x.beginPath(); x.moveTo(px, py); } } x.stroke(); }; walk(20, h * 0.4, 0.2, 24, 2.4); });
  cell('stain', 1792, 960, 256, 256, (w, h) => { for (let i = 0; i < 26; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1), s = 14 + r() * 48; x.save(); x.translate(w * (0.25 + r() * 0.5), h * (0.25 + r() * 0.5)); x.scale(s, s); g.addColorStop(0, 'rgba(30,27,24,.13)'); g.addColorStop(0.8, 'rgba(30,27,24,.09)'); g.addColorStop(1, 'rgba(30,27,24,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore(); } });
  cell('dash', 0, 1220, 64, 64, (w, h) => { x.fillStyle = 'rgba(240,235,222,.88)'; x.fillRect(0, 0, w, h); }); cell('bar', 70, 1220, 128, 256, (w, h) => { x.fillStyle = 'rgba(238,234,224,.9)'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260; i++) { x.globalAlpha = r() * 0.55; x.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 14); } });
  cell('poster', 210, 1220, 200, 260, (w, h) => { x.fillStyle = '#e2694f'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = `900 44px ${F}`; x.textAlign = 'center'; x.fillText('SKATE', w / 2, 90); x.fillText('JAM', w / 2, 140); });
  // spray wear so paint sits in the surface
  x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 9000; i++) { x.globalAlpha = r() * 0.35; const s = r() * 5; x.fillRect(r() * S, r() * 960, s, s); } x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return [R, patch(new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.72, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }), { key: 'decal' })]; });
  const p = [], n = [], u = [];
  for (const d of B.decals) { const q = R[d.id]; if (!q) continue; const a = d.deg * Math.PI / 180, e = 0.012; let X, Y, N, O; if (d.n === 'y') { X = new V3(Math.cos(a), 0, -Math.sin(a)); Y = new V3(-Math.sin(a), 0, -Math.cos(a)); if (d.slope) Y.y = -d.slope / d.h; N = new V3(0, 1, 0); O = new V3(d.x, d.y + e, d.z); } else { const s = { s: [0, 1], e: [1, 0], w: [-1, 0] }[d.n]; N = new V3(s[0], 0, s[1]); Y = new V3(0, 1, 0); X = Y.clone().cross(N); O = new V3(d.x, d.y + d.h / 2 + 0.05, d.z).addScaledVector(N, e); }
    const P = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([i, j]) => O.clone().addScaledVector(X, i * d.w).addScaledVector(Y, j * d.h)), U = [[0, 0], [1, 0], [1, 1], [0, 1]]; for (const i of [0, 1, 2, 0, 2, 3]) { p.push(P[i].x, P[i].y, P[i].z); n.push(N.x, N.y, N.z); u.push(q[0] + U[i][0] * q[2], q[1] + U[i][1] * q[3]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  const o = new THREE.Mesh(g, m); o.renderOrder = 2; o.matrixAutoUpdate = false; gfx.map.add(o);
}

function backdrop(gfx) {
  // headlands, a suspension bridge across the bay and a few sails
  const mat = patch(new THREE.MeshStandardMaterial({ color: 0x5d6b52, roughness: 1 }), { key: 'plain', }), pl = new THREE.PlaneGeometry(1, 1, 90, 10), hill = (x, z, w, h, d, s) => { const g = pl.clone(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i) + 0.5; const e = Math.pow(Math.max(0, 1 - 4 * u * u), 0.7), r = (0.6 + 0.28 * Math.sin(u * 13 + s) + 0.16 * Math.sin(u * 31 + s * 2) + 0.07 * Math.sin(u * 67 + s)); p.setXYZ(i, x + u * w, -3 + Math.sin(v * 1.57) * h * e * r, z + (1 - v) * -d + Math.sin(u * 22 + s) * 8 * v); } g.computeVertexNormals(); const o = new THREE.Mesh(g, mat); mat.side = THREE.DoubleSide; gfx.far.add(o); };
  hill(-420, 420, 620, 95, 120, 1); hill(480, 520, 700, 120, 140, 4); hill(60, 760, 900, 60, 100, 7);
  const list = [], T = (x) => [[new THREE.BoxGeometry(4, 92, 5), [x, 44, 352]], [new THREE.BoxGeometry(4, 92, 5), [x, 44, 376]], [new THREE.BoxGeometry(3.4, 4, 24), [x, 60, 364]], [new THREE.BoxGeometry(3.4, 4, 24), [x, 86, 364]]]; list.push(...T(-150), ...T(110), [new THREE.BoxGeometry(900, 2.4, 22), [-20, 24, 364]]);
  const span = (x0, x1, y0, y1, sag) => { const pts = []; for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push(new V3(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u - sag * 4 * u * (1 - u), 0)); } for (const z of [353, 375]) { list.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.75, 5), [0, 0, z]]); for (let i = 1; i < 24; i++) list.push([new THREE.BoxGeometry(0.35, Math.max(0.5, pts[i].y - 24), 0.35), [pts[i].x, (pts[i].y + 24) / 2, z]]); } };
  span(-150, 110, 90, 90, 62); span(-390, -150, 26, 90, 18); span(110, 350, 90, 26, 18);
  const o = new THREE.Mesh(mergeGeo(list), patch(new THREE.MeshStandardMaterial({ color: 0xb5482f, roughness: 0.7 }), { key: 'plain' })); gfx.far.add(o);
  const sl = [], hl = [], r = seeded(31); for (let i = 0; i < 9; i++) { const x = -190 + r() * 400, z = 135 + r() * 170, s = 0.7 + r() * 0.6; sl.push([new THREE.ConeGeometry(2.2 * s, 9 * s, 3), [x, 3.4 * s - 1, z], [0, r() * 6, 0]]); hl.push([new THREE.BoxGeometry(5 * s, 0.9 * s, 1.7 * s), [x, -1.9, z]]); } for (const [l, c] of [[sl, 0xf4eee0], [hl, 0x7c3426]]) gfx.far.add(new THREE.Mesh(mergeGeo(l), patch(new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, side: THREE.DoubleSide }), { key: 'plain' })));
}
function birds(scene) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.35, 0, 0, 0.3, 0.75, 0.1, 0.1, 0, 0, 0.3, 0, 0, -0.35, -0.75, 0.1, 0.1], 3)); const N = 11, m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xe9e6de, side: THREE.DoubleSide }), N), M = new THREE.Matrix4(), q = new THREE.Quaternion(), E = new THREE.Euler(); m.frustumCulled = false; scene.add(m);
  return (t) => { for (let i = 0; i < N; i++) { const a = t * (0.13 + i * 0.007) + i * 1.9, R = 26 + i * 5; E.set(0, -a, Math.sin(t * 1.1 + i) * 0.25 - 0.25, 'YXZ'); q.setFromEuler(E); M.compose(new V3(Math.cos(a) * R + 8 - i * 4, 15 + i * 1.3 + Math.sin(t * 0.4 + i) * 2, 62 + Math.sin(a) * R * 0.8), q, new V3(1, 0.4 + Math.abs(Math.sin(t * 6 + i * 2)) * 2.2 * (Math.sin(t * 0.5 + i) > 0 ? 1 : 0.15) + 0.2, 1)); m.setMatrixAt(i, M); } m.instanceMatrix.needsUpdate = true; m.material.color.setScalar(0.75 - 0.55 * G.uNight.value); };
}
