// One lighting model shared by every material: hardware-PCF sun shadows (a sharp static map of the city plus a
// small moving one for the skater), height-field ambient occlusion with baked lamp pools, and aerial fog.
import * as THREE from 'three';

export const G = {
  uSS: { value: null }, uSM: { value: new THREE.Matrix4() }, uDS: { value: null }, uDM: { value: new THREE.Matrix4() }, uSTexel: { value: 1 / 4096 },
  uAO: { value: null }, uAORect: { value: new THREE.Vector4(-92, -172, 1 / 188, 1 / 254) },
  uFogC: { value: new THREE.Color() }, uFogS: { value: new THREE.Color() }, uFogD: { value: 0.004 }, uSunD: { value: new THREE.Vector3(0, 1, 0) },
  uLampC: { value: new THREE.Color() }, uTime: { value: 0 }, uNight: { value: 0 }, uLite: { value: 0 }, uNoise: { value: null }, uFbm: { value: null }, uAmb: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) }, uBounce: { value: new THREE.Color() },
};
{ const n = new Uint8Array(65536); let k = 90210; for (let i = 0; i < n.length; i++) n[i] = (k = k * 16807 % 2147483647) >> 8; const t = G.uNoise.value = new THREE.DataTexture(n, 256, 256, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; }
// four octaves of tiling noise, worked out once: 32 cells across, so f(p) = texture(p / 32)
{ const N = 512, n = new Uint8Array(N * N), F = new Float32Array(N * N); let k = 4711; const rnd = () => (k = k * 16807 % 2147483647) / 2147483647;
  for (let o = 0, C = 32, a = .5; o < 4; o++, C *= 2, a /= 2) { const g = Float32Array.from({ length: C * C }, rnd), s = N / C; for (let y = 0; y < N; y++) { const Y = y / s | 0, v = y / s - Y, w = v * v * (3 - 2 * v), r0 = Y * C, r1 = (Y + 1) % C * C; for (let x = 0; x < N; x++) { const X = x / s | 0, u = x / s - X, q = u * u * (3 - 2 * u), X1 = (X + 1) % C, t0 = g[r0 + X] + (g[r0 + X1] - g[r0 + X]) * q, t1 = g[r1 + X] + (g[r1 + X1] - g[r1 + X]) * q; F[y * N + x] += a * (t0 + (t1 - t0) * w); } } }
  for (let i = 0; i < n.length; i++) n[i] = F[i] * 255; const t = G.uFbm.value = new THREE.DataTexture(n, N, N, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; }
const PARS = /* glsl */`
uniform highp sampler2DShadow uSS; uniform highp sampler2DShadow uDS; uniform mat4 uSM; uniform mat4 uDM; uniform float uSTexel;
uniform sampler2D uAO; uniform vec4 uAORect; uniform vec3 uFogC, uFogS, uSunD, uLampC, uBounce; uniform float uFogD, uTime, uNight, uLite; uniform sampler2D uNoise, uFbm; uniform vec3 uAmb[6]; vec2 gAO = vec2(-1.0);
varying vec3 vWP; varying vec3 vWN;
float swSun(){
  vec3 n = normalize(vWN) * (gl_FrontFacing ? 1.0 : -1.0); float nl = max(dot(n, uSunD), 0.0);
  if (nl <= 0.0) return 0.0; vec4 s = uSM * vec4(vWP + n * (0.035 + 0.09 * (1.0 - nl)), 1.0); float lit = 1.0;
  if (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0 && s.z < 1.0) {
    vec2 o = vec2(uSTexel * 1.1); float z = s.z - 0.00025;
    lit = texture(uSS, vec3(s.xy, z)); if (uLite < 0.5) { lit = lit * 2.0 + texture(uSS, vec3(s.xy + vec2(o.x, o.y * .4), z)) + texture(uSS, vec3(s.xy + vec2(-o.x * .4, o.y), z)) + texture(uSS, vec3(s.xy + vec2(-o.x, -o.y * .4), z)) + texture(uSS, vec3(s.xy + vec2(o.x * .4, -o.y), z));
    lit /= 6.0; }
  }
  #ifndef NO_DYN
  vec4 d = uDM * vec4(vWP + n * 0.012, 1.0);
  if (d.x > 0.0 && d.x < 1.0 && d.y > 0.0 && d.y < 1.0 && d.z > 0.0 && d.z < 1.0) {
    vec2 o = vec2(1.0 / 1024.0); float z = d.z - 0.0012;
    lit *= (texture(uDS, vec3(d.xy, z)) * 2.0 + texture(uDS, vec3(d.xy + vec2(o.x, o.y * .4), z)) + texture(uDS, vec3(d.xy + vec2(-o.x * .4, o.y), z)) + texture(uDS, vec3(d.xy + vec2(-o.x, -o.y * .4), z)) + texture(uDS, vec3(d.xy + vec2(o.x * .4, -o.y), z))) / 6.0;
  }
  #endif
  return lit;
}
vec2 swAO0(){ // x: ambient visibility, y: lamp light
  vec3 n = normalize(vWN); vec2 uv = (vWP.xz + n.xz * 0.3 - uAORect.xy) * uAORect.zw; if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec2(1.0, 0.0);
  vec3 a = texture2D(uAO, uv).rgb; float up = vWP.y - a.r; float ao = mix(a.g * mix(0.62, 1.0, clamp(n.y, 0.0, 1.0)), 1.0, smoothstep(0.02, 2.4, up)); ao = mix(ao, 0.42, smoothstep(0.25, 1.0, -up) * step(up, -0.25));
  return vec2(ao, a.b * (0.35 + 0.65 * max(n.y, 0.0)) * smoothstep(6.0, 0.0, up) * smoothstep(-1.2, -0.2, up));
}
vec2 swAO(){ if (gAO.x < 0.0) gAO = swAO0(); return gAO; }
// the same value noise as below, read from a small texture
float vnt(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return texture2D(uNoise, (i + f + 0.5) / 256.0).r; }
float fbt(vec2 p){ return texture2D(uFbm, p / 32.0).r; }
// soft sky light from six directions, in place of blurred reflection lookups
vec3 ambCube(vec3 n){ vec3 q = n * n; return q.x * (n.x > 0. ? uAmb[0] : uAmb[1]) + q.y * (n.y > 0. ? uAmb[2] : uAmb[3]) + q.z * (n.z > 0. ? uAmb[4] : uAmb[5]); }
vec3 swFog(vec3 c){
  vec3 v = vWP - cameraPosition; float d = length(v); v /= d; float f = 1.0 - exp(-pow(d * uFogD, 1.35)); f *= mix(1.0, 0.55, clamp(v.y * 3.0, 0.0, 1.0));
  float s = pow(max(dot(v, uSunD), 0.0), 6.0); return mix(c, mix(uFogC, uFogS, s), f);
}
`;
const ENV = THREE.ShaderChunk.envmap_physical_pars_fragment
  .replace('vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );', 'vec4 envMapColor = vec4( ambCube( worldNormal ), 1.0 );')
  .replace('vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );', 'vec4 envMapColor; if ( roughness > 0.62 ) envMapColor = vec4( ambCube( reflectVec ), 1.0 ); else envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );');
if (!ENV.includes('ambCube( worldNormal )') || !ENV.includes('ambCube( reflectVec )')) throw new Error('three.js changed its environment lighting');
export function patch(m, { vert = '', vertMain = '', frag = '', map = '', rough = '', normal = '', emissive = '', key = '', uniforms = {}, leaf = false } = {}) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, G, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform float uTime;\n${vert}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertMain}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n vec4 swp = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n swp = instanceMatrix * swp;\n#endif\n vWP = (modelMatrix * swp).xyz; vWN = inverseTransformDirection(transformedNormal, viewMatrix);`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}\n${frag}`);
    if (map) f = f.replace('#include <map_fragment>', map);
    if (rough) f = f.replace('#include <roughnessmap_fragment>', rough).replace('#include <metalnessmap_fragment>', '');
    if (normal) f = f.replace('#include <normal_fragment_maps>', normal);
    if (emissive) f = f.replace('#include <emissivemap_fragment>', emissive);
    const lights = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= swSun();${leaf ? ' reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(1.05,1.15,.45) * 0.10 * (0.4 + 1.6 * pow(max(dot(normalize(vWP - cameraPosition), uSunD), 0.0), 3.0));' : ''}`);
    f = f.replace('#include <envmap_physical_pars_fragment>', ENV).replace('#include <lights_fragment_begin>', lights)
      .replace('#include <aomap_fragment>', `vec2 sw = swAO(); reflectedLight.indirectDiffuse *= sw.x; reflectedLight.indirectSpecular *= sw.x * sw.x;
        reflectedLight.indirectDiffuse += diffuseColor.rgb * (uLampC * sw.y + uBounce * sw.x * (0.55 - 0.45 * normalize(vWN).y));`)
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = swFog(gl_FragColor.rgb);');
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => key || (vert + vertMain + frag + map + rough + normal + emissive + leaf); return m;
}
export const noiseGLSL = /* glsl */`
float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h12(i), h12(i+vec2(1,0)), f.x), mix(h12(i+vec2(0,1)), h12(i+vec2(1,1)), f.x), f.y); }
float fb(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
`;
