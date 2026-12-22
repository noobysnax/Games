// Renderer, shared atmosphere, the snow shader and time of day. Everything is procedural: no image files.

import * as THREE from 'three';
import { Post } from './post.js';
import { clamp, lerp, smooth, mulberry32 } from './util.js';

export const REDUCED = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// fade shadows out at the edge of the shadow map instead of cutting them off
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace('return shadow;', 'vec2 sE=abs(shadowCoord.xy-0.5); return mix(shadow,1.0,smoothstep(0.40,0.495,max(sE.x,sE.y)));');

const SKY_GLSL = `
uniform vec3 uZenith,uHorizonSun,uHorizonAway,uSunGlow,uSunDir; uniform float uSkyInt,uFogDensity,uFogBase;
vec3 skyColor(vec3 dir){
  float sd=dot(dir,uSunDir),h=clamp(dir.y,0.0,1.0);
  vec3 col=mix(mix(uHorizonAway,uHorizonSun,pow(sd*0.5+0.5,3.0)),uZenith,pow(h,0.42));
  float g=max(sd,0.0);
  return (col+uSunGlow*(pow(g,8.0)*0.38+pow(g,60.0)*1.1)*(1.0-0.5*h))*uSkyInt;
}
vec3 applyFog(vec3 col,vec3 wdir,float dist,float wy){
  float d=uFogDensity*(0.28+0.72*exp(-max(wy-uFogBase,0.0)*0.009));
  float f=1.0-exp(-d*d*dist*dist);
  return mix(col,skyColor(normalize(vec3(wdir.x,max(wdir.y,0.0)*0.25+0.015,wdir.z))),f);
}`;
const FOG_FRAG = `{ vec3 rel=-vViewPosition; float dist0=length(rel); vec3 wdir=normalize((vec4(rel,0.0)*viewMatrix).xyz);
  gl_FragColor.rgb=applyFog(gl_FragColor.rgb,wdir,dist0,cameraPosition.y+wdir.y*dist0*0.6); }`;

/** Tileable noise: R = fbm, G/B = its slope, A = white noise. */
function noiseTexture() {
  const N = 256, r = mulberry32(5), g = [], d = new Uint8Array(N * N * 4), h = new Float32Array(N * N);
  for (let o = 0; o < 5; o++) { const n = 8 << o, a = new Float32Array(n * n); for (let i = 0; i < n * n; i++) a[i] = r(); g.push([n, a]); }
  let mn = 9, mx = -9;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0, amp = 0.5;
    for (const [n, a] of g) {
      const fx = (x / N) * n, fy = (y / N) * n, x0 = fx | 0, y0 = fy | 0, s = (t) => t * t * t * (t * (t * 6 - 15) + 10), tx = s(fx - x0), ty = s(fy - y0), x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
      v += amp * lerp(lerp(a[y0 * n + x0], a[y0 * n + x1], tx), lerp(a[y1 * n + x0], a[y1 * n + x1], tx), ty); amp *= 0.55;
    }
    h[y * N + x] = v; mn = Math.min(mn, v); mx = Math.max(mx, v);
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, gx = h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)], gy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
    d[i * 4] = (255 * (h[i] - mn)) / (mx - mn); d[i * 4 + 1] = clamp(128 - gx * 1500, 0, 255); d[i * 4 + 2] = clamp(128 - gy * 1500, 0, 255); d[i * 4 + 3] = r() * 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export function createGfx(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
  renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.info.autoReset = false;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.15, 7000), post = new Post(renderer);
  camera.layers.enable(1);

  const skyU = {
    uZenith: { value: new THREE.Color() }, uHorizonSun: { value: new THREE.Color() }, uHorizonAway: { value: new THREE.Color() }, uSunGlow: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(1, 0.1, 0) }, uSkyInt: { value: 1 }, uFogDensity: { value: 0.002 }, uFogBase: { value: 40 },
  };
  const commonU = {
    uTime: { value: 0 }, uLanternCol: { value: new THREE.Color(1, 0.55, 0.2) }, uLanternStr: { value: 1 }, uNoise: { value: noiseTexture() }, uSparkle: { value: 1 }, uSunLight: { value: new THREE.Color() },
    uTrail: { value: null }, uTrailC: { value: new THREE.Vector2() }, uTrailSize: { value: 64 }, uAv: { value: new THREE.Vector4(0, -1e4, 0, 0) }, uFade: { value: 3.4 },
  };

  /** Lambert material + shared fog. Options: sway (instanced trees), fade (dissolve near the camera), glow (attribute aGlow). */
  function patchMaterial(mat, { sway = false, fade = false, glow = false, rim = 0 } = {}) {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, skyU, commonU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime; ${glow ? 'attribute float aGlow; varying float vGlow;' : ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          ${glow ? 'vGlow=aGlow;' : ''}
          ${sway ? `{ float ph=instanceMatrix[3].x*0.7+instanceMatrix[3].z*0.45; float k=max(position.y-2.0,0.0); transformed.xz+=vec2(sin(uTime*1.25+ph),cos(uTime*1.05+ph*1.3))*0.0022*k*k*(1.0+0.6*sin(uTime*0.37+ph*0.2)); }` : ''}`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${SKY_GLSL}\nuniform vec3 uLanternCol; uniform float uLanternStr,uTime,uFade; ${glow ? 'varying float vGlow;' : ''}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          ${fade ? `{ float cd=length(vViewPosition); if(cd<uFade){ float dz=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(0.06711056,0.00583715)))); if(dz>smoothstep(uFade*0.28,uFade,cd)) discard; } }` : ''}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          ${glow ? 'totalEmissiveRadiance+=diffuseColor.rgb*uLanternCol*vGlow*(0.9+uLanternStr*2.6);' : ''}
          ${rim ? `{ float fr=pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),3.0); totalEmissiveRadiance+=skyColor(vec3(0.0,0.35,-0.93))*fr*${rim.toFixed(2)}; }` : ''}`)
        .replace('#include <fog_fragment>', FOG_FRAG);
    };
    mat.customProgramCacheKey = () => `p${+sway}${+fade}${+glow}${rim}`;
    return mat;
  }

  /** The snow. Attributes: aSurf = groomed, rock, occlusion, lantern light; aU = metres from the centreline. */
  function snowMaterial(far) {
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, skyU, commonU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSurf; attribute float aU; varying vec4 vSurf; varying float vU; varying vec3 vWP,vWN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf=aSurf; vU=aU; vWP=position; vWN=normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        ${SKY_GLSL}
        varying vec4 vSurf; varying float vU; varying vec3 vWP,vWN;
        uniform sampler2D uNoise,uTrail; uniform vec2 uTrailC; uniform float uTrailSize,uLanternStr,uTime,uSparkle; uniform vec3 uLanternCol,uSunLight; uniform vec4 uAv;
        vec3 hash32(vec2 p){vec3 p3=fract(vec3(p.xyx)*vec3(0.1031,0.1030,0.0973));p3+=dot(p3,p3.yxz+33.33);return fract((p3.xxy+p3.yzz)*p3.zyx);}
        float hash13(vec3 p){p=fract(p*0.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
        vec3 sN; float sGlint,sRock;`)
        .replace('#include <color_fragment>', `
        vec3 wp=vWP; float cdist=length(cameraPosition-wp); vec3 VV=(cameraPosition-wp)/cdist;
        sN=normalize(vWN); sGlint=0.0;
        vec4 n1=texture2D(uNoise,wp.xz*${far ? '0.013' : '0.085'}), n2=texture2D(uNoise,wp.xz*${far ? '0.0031' : '0.017'}+0.37);
        float steep=clamp((1.0-sN.y)*3.0,0.0,1.0);
        vec4 n3=texture2D(uNoise,vec2(wp.x*0.6+wp.z*0.6,wp.y*1.1)*${far ? '0.012' : '0.075'});
        sRock=smoothstep(0.40,0.60,vSurf.y+(n1.r-0.5)*0.42*vSurf.y+(n3.r-0.5)*0.55*step(0.02,vSurf.y));
        float groom=${far ? '0.0' : 'vSurf.x'}*(1.0-sRock);
        vec3 alb=mix(vec3(0.845,0.892,0.962),vec3(0.885,0.922,0.975),groom);
        ${far ? `alb=mix(alb,vec3(0.10,0.165,0.14)*(0.7+0.6*n1.a),vSurf.x*0.82*(1.0-sRock)*smoothstep(0.3,0.5,n1.r+n1.a*0.25));
        sN=normalize(sN+vec3(n1.g-0.5,0.0,n1.b-0.5)*(0.35+0.9*sRock));` : `
        float near=1.0-smoothstep(16.0,85.0,cdist);
        // wind-rippled powder and soft lumps
        vec2 rip=(n1.gb-0.5)*0.30*near+(n2.gb-0.5)*0.34;
        vec4 n4=texture2D(uNoise,wp.xz*0.61+n2.gb*0.1); rip+=(n4.gb-0.5)*0.20*(1.0-smoothstep(5.0,26.0,cdist));
        sN.xz+=rip*(1.0-groom*0.86);
        // corduroy from the groomer, plus the broad light and dark passes it leaves
        float cw=fwidth(vU)*6.5, cf=groom*(1.0-smoothstep(0.22,0.62,cw)); float ph=vU*6.2831853*6.5;
        sN.x+=sin(ph)*0.20*cf; alb*=1.0-(0.5+0.5*cos(ph))*0.055*cf;
        alb*=1.0-0.022*groom*step(0.5,fract(vU*0.13+0.25));
        // board tracks: a lit groove with a raised lip
        vec2 td=abs(wp.xz-uTrailC); float tm=1.0-smoothstep(0.42,0.47,max(td.x,td.y)/uTrailSize);
        if(tm>0.0&&sRock<0.5){ vec2 tuv=wp.xz/uTrailSize; float e=1.5/1024.0;
          vec2 t0=texture2D(uTrail,tuv).rg,tx=texture2D(uTrail,tuv+vec2(e,0.0)).rg,tz=texture2D(uTrail,tuv+vec2(0.0,e)).rg;
          float h0=t0.g*0.6-t0.r,hx=tx.g*0.6-tx.r,hz=tz.g*0.6-tz.r; float g=1.0-smoothstep(10.0,36.0,cdist);
          sN.xz-=vec2(hx-h0,hz-h0)*(0.4+1.5*g)*tm; alb*=mix(vec3(1.0),vec3(0.74,0.83,0.96),t0.r*tm*0.75); }
        // avalanche debris: churned blocks behind the front
        if(uAv.x>0.01){ float dd=-wp.z; float in0=smoothstep(uAv.y-1.0,uAv.y-9.0,dd)*smoothstep(uAv.z-2.0,uAv.z+3.0,dd)*(1.0-smoothstep(uAv.w,uAv.w+6.0,abs(vU)))*uAv.x;
          if(in0>0.0){ vec4 a1=texture2D(uNoise,wp.xz*0.19),a2=texture2D(uNoise,wp.xz*0.43+0.2); sN.xz+=((a1.gb-0.5)*1.9+(a2.gb-0.5)*1.3)*in0; alb*=mix(1.0,0.78+0.3*a1.r,in0); sRock*=1.0-in0; } }`}
        // rock: faceted blocks with strata, dusted where it is flat enough to hold snow
        if(sRock>0.003){ vec3 q=wp*${far ? 'vec3(0.07,0.10,0.07)' : 'vec3(0.42,0.95,0.42)'}+(n3.gbr-0.5)*vec3(1.5,1.1,1.5)+(n1.gbr-0.5)*0.8; vec3 id=floor(q); float hh=hash13(id),h2=hash13(id+17.3);
          float band=texture2D(uNoise,vec2(0.13,wp.y*${far ? '0.0016' : '0.021'}+n2.r*0.10)).r;
          vec3 rk=mix(vec3(0.150,0.150,0.172),vec3(0.330,0.312,0.315),clamp(band*0.95+hh*0.26-0.12,0.0,1.0))*(0.66+0.62*n3.r)*(0.9+0.2*n1.a);
          float dust=smoothstep(0.50,0.80,sN.y+(h2-0.5)*0.34+(n1.r-0.5)*0.4); rk=mix(rk,alb*0.96,dust*0.92);
          vec3 fn=normalize(vec3(hh-0.5,(h2-0.5)*0.7,hash13(id+5.1)-0.5)); sN=normalize(mix(sN,normalize(sN+fn*0.42+vec3(n3.g-0.5,(n1.g-0.5)*0.5,n3.b-0.5)*0.95),sRock));
          alb=mix(alb,rk,sRock); }
        sN=normalize(sN);
        alb*=mix(vec3(0.40,0.50,0.70),vec3(1.0),${far ? '1.0' : 'vSurf.z'});
        ${far ? '' : `
        // ice crystals: a hashed facet per cell that flashes when the view angle lines up; cells grow with distance
        if(uSparkle>0.02&&sRock<0.4&&cdist<70.0){ float lv=floor(max(0.0,log2(cdist*0.30))); vec2 gq=wp.xz*30.0/exp2(lv),id=floor(gq); vec3 hs=hash32(id);
          float on=step(0.80,hs.x),ph2=fract(hs.y*7.0+dot(VV,vec3(5.3,3.1,4.7))*2.2+hs.z*3.0); vec2 fo=fract(gq)-0.5-(hs.yz-0.5)*0.5;
          sGlint=on*pow(1.0-abs(ph2*2.0-1.0),26.0)*smoothstep(0.30,0.05,length(fo))*(1.0-smoothstep(34.0,70.0,cdist))*vSurf.z; }`}
        diffuseColor.rgb=alb;`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize((viewMatrix*vec4(sN,0.0)).xyz);')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance+=alb*uLanternCol*${far ? '0.0' : '(vSurf.w*vSurf.w*uLanternStr)'};
          { float snowK=1.0-sRock; float back=pow(max(dot(-VV,uSunDir),0.0),5.0),fr=pow(1.0-max(dot(sN,VV),0.0),3.0);
            totalEmissiveRadiance+=uSunLight*alb*snowK*(0.035*max(0.0,dot(vWN,uSunDir)+0.55)+0.10*back*fr); }
          totalEmissiveRadiance+=(uSunLight*1.1+vec3(0.10,0.14,0.22))*sGlint*uSparkle;`)
        .replace('#include <fog_fragment>', FOG_FRAG);
    };
    mat.customProgramCacheKey = () => 'snow' + (far ? 'F' : 'N');
    return mat;
  }

  /* lights */
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05; sun.shadow.radius = 1.6;
  let SE = 58;
  Object.assign(sun.shadow.camera, { left: -SE, right: SE, top: SE, bottom: -SE, near: 1, far: 560 });
  const hemi = new THREE.HemisphereLight(0x9ab8ff, 0x3a2a1c, 0.6);
  scene.add(sun, sun.target, hemi);

  /* sky dome with stars, moon and aurora */
  const NOISE_GLSL = `
  float hash12(vec2 p){vec3 p3=fract(vec3(p.xyx)*0.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
  float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.0-2.0*f);return mix(mix(hash12(i),hash12(i+vec2(1,0)),u.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),u.x),u.y);}
  float fbm5(vec2 p){float s=0.0,a=0.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<5;i++){s+=a*vnoise(p);p=m*p;a*=0.5;}return s;}`;
  const skyMat = new THREE.ShaderMaterial({
    uniforms: Object.assign({ uSunDisc: { value: new THREE.Color() }, uNight: { value: 0 }, uAurora: { value: 0 }, uMoonDir: { value: new THREE.Vector3() }, uTime: commonU.uTime }, skyU),
    vertexShader: 'varying vec3 vW; void main(){vec4 w=modelMatrix*vec4(position,1.0);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;gl_Position.z=gl_Position.w;}',
    fragmentShader: `${SKY_GLSL}${NOISE_GLSL}
    uniform vec3 uSunDisc,uMoonDir; uniform float uNight,uTime,uAurora; varying vec3 vW;
    float h31(vec3 p){p=fract(p*0.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
    void main(){
      vec3 dir=normalize(vW-cameraPosition),col=skyColor(dir); float sd=dot(dir,uSunDir);
      col+=uSunDisc*smoothstep(0.99935,0.99965,sd)*smoothstep(-0.02,0.01,dir.y);
      if(uNight>0.01){
        vec3 p=dir*190.0,id=floor(p),f=fract(p)-0.5; float h=h31(id);
        if(h>0.982){vec3 o=vec3(h31(id+1.7),h31(id+3.1),h31(id+5.3))-0.5;float d=length(f-o*0.6),tw=0.65+0.35*sin(uTime*(1.5+h*4.0)+h*80.0);
          col+=mix(vec3(0.75,0.85,1.0),vec3(1.0,0.86,0.7),h31(id+9.0))*smoothstep(0.13,0.0,d)*tw*uNight*smoothstep(0.0,0.25,dir.y)*(h>0.996?3.4:1.1);}
        float mw=fbm5(dir.xz/(0.35+abs(dir.y))*1.4+3.0); col+=vec3(0.05,0.06,0.10)*smoothstep(0.45,0.8,mw)*uNight*smoothstep(0.05,0.5,dir.y);
        float md=dot(dir,uMoonDir); col+=vec3(0.95,0.97,1.05)*(smoothstep(0.99955,0.9998,md)*3.5+pow(max(md,0.0),300.0)*0.25)*uNight;
        if(uAurora>0.01&&dir.y>0.03){
          vec3 au=vec3(0.0);
          for(int i=0;i<7;i++){ float k=float(i),alt=0.55+k*0.036; vec2 q=dir.xz/dir.y*alt; float w=vnoise(q*vec2(0.55,1.6)+vec2(uTime*0.02,uTime*0.012));
            float s=abs(sin(q.y*1.15+w*3.4+uTime*0.05+sin(q.x*0.6)*0.8)); float ray=0.55+0.45*vnoise(vec2(q.x*7.0+w*4.0,uTime*0.22));
            au+=mix(vec3(0.10,0.95,0.55),vec3(0.50,0.25,0.95),k/6.0)*pow(1.0-s,7.0)*ray*(1.0-k/8.5); }
          col+=au*0.24*uAurora*uNight*smoothstep(0.13,0.42,dir.y)*(1.0-smoothstep(0.55,0.95,dir.y)); }
      }
      gl_FragColor=vec4(col,1.0);
    }`, side: THREE.BackSide, depthWrite: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 40, 20), skyMat);
  sky.renderOrder = 5; sky.frustumCulled = false; scene.add(sky);
  skyMat.depthFunc = THREE.LessEqualDepth;

  const cloudMat = new THREE.ShaderMaterial({
    uniforms: Object.assign({ uTime: commonU.uTime, uLit: { value: new THREE.Color() }, uShade: { value: new THREE.Color() }, uCover: { value: 0.52 } }, skyU),
    vertexShader: 'varying vec3 vW; void main(){vec4 w=modelMatrix*vec4(position,1.0);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `${SKY_GLSL}${NOISE_GLSL}
    uniform float uTime,uCover; uniform vec3 uLit,uShade; varying vec3 vW;
    float dens(vec2 p){return fbm5(p)+0.38*fbm5(p*3.3+7.0)-0.17;}
    void main(){
      vec3 rel=vW-cameraPosition; float dist=length(rel); vec3 dir=rel/dist; vec2 p=vW.xz*0.0012+vec2(uTime*0.0045,uTime*0.0017);
      float d=dens(p),cov=smoothstep(uCover,uCover+0.3,d),fade=1.0-smoothstep(1800.0,4000.0,dist);
      if(cov*fade<0.003) discard;
      float lit=clamp(0.55+(d-dens(p+normalize(uSunDir.xz+1e-4)*0.04))*5.0,0.0,1.0);
      vec3 col=mix(uShade,uLit,lit); float sd=max(dot(dir,uSunDir),0.0);
      col+=uSunGlow*uSkyInt*pow(sd,7.0)*(1.15-cov)*1.6; col*=mix(1.0,0.82,smoothstep(0.75,1.0,cov));
      gl_FragColor=vec4(mix(col,skyColor(dir),smoothstep(0.3,0.0,dir.y)*0.65),cov*fade*0.96);
    }`, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const clouds = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), cloudMat);
  clouds.rotation.x = -Math.PI / 2; clouds.position.y = 560; clouds.frustumCulled = false; clouds.renderOrder = 6; scene.add(clouds);

  /* quality presets; the post chain scales resolution between them to hold the frame rate */
  const QUALITY = [
    { name: 'Light', pr: 1, shadow: 1024, msaa: 0, se: 46, tree: 0.6, clouds: true, grain: 0 },
    { name: 'Balanced', pr: 1.35, shadow: 2048, msaa: 2, se: 56, tree: 1, clouds: true, grain: 0.014 },
    { name: 'High', pr: 1.75, shadow: 3072, msaa: 4, se: 62, tree: 1.4, clouds: true, grain: 0.016 },
    { name: 'Ultra', pr: 2.5, shadow: 4096, msaa: 4, se: 70, tree: 2, clouds: true, grain: 0.016 },
  ];
  let qi = 1;
  function resize() {
    const Q = QUALITY[qi], w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, Q.pr);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Math.max(Q.pr, 1.5))); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix(); post.configure(w, h, pr, Q.msaa);
  }
  function applyQuality(i) {
    qi = clamp(i, 0, QUALITY.length - 1);
    const Q = QUALITY[qi]; SE = Q.se;
    Object.assign(sun.shadow.camera, { left: -SE, right: SE, top: SE, bottom: -SE }); sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.mapSize.set(Q.shadow, Q.shadow);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    post.scale = 1; post.u.uGrain.value = REDUCED ? 0 : Q.grain; resize();
    return Q;
  }

  /* time of day */
  const KEYS = [
    { e: -90, zen: 0x02040c, hs: 0x0c1630, ha: 0x060c1e, glow: 0x0a1020, light: 0x9db4f0, li: 0.62, hemi: 0.62, fog: 0.0019, exp: 1.25, lant: 1, night: 1, cl: 0x262f4a, cs: 0x0a0f1e },
    { e: -9, zen: 0x040a1e, hs: 0x1c2446, ha: 0x0a1228, glow: 0x1a1a38, light: 0x9db4f0, li: 0.62, hemi: 0.62, fog: 0.0019, exp: 1.2, lant: 1, night: 1, cl: 0x323858, cs: 0x0e1428 },
    { e: -3, zen: 0x13224a, hs: 0xb85a4a, ha: 0x2c3462, glow: 0x903a28, light: 0xff8050, li: 0.35, hemi: 0.62, fog: 0.0019, exp: 1.0, lant: 0.95, night: 0.55, cl: 0xb86a5e, cs: 0x2a2c50 },
    { e: 1, zen: 0x22417e, hs: 0xff8648, ha: 0x6a6aa2, glow: 0xff6a28, light: 0xff7a3c, li: 1.9, hemi: 0.75, fog: 0.0017, exp: 0.8, lant: 0.8, night: 0.08, cl: 0xff9468, cs: 0x5a5a92 },
    { e: 6.5, zen: 0x1d4ca8, hs: 0xffb474, ha: 0x8c9fd6, glow: 0xff7e30, light: 0xffa45a, li: 3.2, hemi: 0.92, fog: 0.0013, exp: 0.64, lant: 0.55, night: 0, cl: 0xffbe8c, cs: 0x8a86b8 },
    { e: 16, zen: 0x2b62b8, hs: 0xffdcb0, ha: 0xa9c0e6, glow: 0xffb070, light: 0xffd2a0, li: 3.7, hemi: 1.0, fog: 0.0011, exp: 0.56, lant: 0.15, night: 0, cl: 0xfff0dc, cs: 0xa8b4d0 },
    { e: 40, zen: 0x2460c4, hs: 0xd2e4f8, ha: 0xb2cdf0, glow: 0xfff0d8, light: 0xfff3e2, li: 3.9, hemi: 1.05, fog: 0.0009, exp: 0.52, lant: 0.05, night: 0, cl: 0xffffff, cs: 0xb6c2d8 },
    { e: 90, zen: 0x2460c4, hs: 0xd2e4f8, ha: 0xb2cdf0, glow: 0xfff0d8, light: 0xfff3e2, li: 3.9, hemi: 1.05, fog: 0.0009, exp: 0.52, lant: 0.05, night: 0, cl: 0xffffff, cs: 0xb6c2d8 },
  ];
  const CKEYS = ['zen', 'hs', 'ha', 'glow', 'light', 'cl', 'cs'], NK = ['li', 'hemi', 'fog', 'exp', 'lant', 'night'];
  for (const k of KEYS) for (const c of CKEYS) k[c] = new THREE.Color(k[c]);
  const P = {}; for (const c of CKEYS) P[c] = new THREE.Color();
  const tod = { t: 17, sunElev: 0, sunDir: new THREE.Vector3(), moonDir: new THREE.Vector3(), lightDir: new THREE.Vector3(), P };
  const theme = { az: -1.1, fog: 1, aurora: 0 }, onTOD = [];
  let lanternCore = null;
  function setTheme(t, topY) {
    theme.az = t.sunAz; theme.fog = t.fog || 1; theme.aurora = t.aurora || 0;
    cloudMat.uniforms.uCover.value = t.cover || 0.52; skyU.uFogBase.value = t.fogBase || 40; clouds.position.y = Math.max(560, topY + 330);
    setTOD(t.tod);
  }
  function setTOD(t) {
    tod.t = ((t % 24) + 24) % 24;
    const el = Math.sin(((tod.t - 6) / 12) * Math.PI) * 0.96, elev = Math.asin(clamp(el, -1, 1)) * 0.95;
    // each map fixes where its light comes from; the sun still swings a little through the day
    const az = theme.az + ((tod.t < 12 ? tod.t - 8 : tod.t - 17) / 12) * 1.6;
    tod.sunDir.set(Math.cos(az) * Math.cos(elev), Math.sin(elev), Math.sin(az) * Math.cos(elev)).normalize();
    tod.moonDir.set(Math.cos(theme.az + 0.5) * 0.8, 0.52, Math.sin(theme.az + 0.5) * 0.8).normalize();
    tod.sunElev = (elev * 180) / Math.PI;
    let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1].e < tod.sunElev) i++;
    const A = KEYS[i], B = KEYS[i + 1], f = smooth(0, 1, clamp((tod.sunElev - A.e) / (B.e - A.e), 0, 1));
    for (const c of CKEYS) P[c].copy(A[c]).lerp(B[c], f);
    for (const k of NK) P[k] = lerp(A[k], B[k], f);
    skyU.uZenith.value.copy(P.zen); skyU.uHorizonSun.value.copy(P.hs); skyU.uHorizonAway.value.copy(P.ha); skyU.uSunGlow.value.copy(P.glow);
    skyU.uSunDir.value.copy(tod.sunDir); skyU.uFogDensity.value = P.fog * theme.fog;
    skyMat.uniforms.uSunDisc.value.copy(P.light).multiplyScalar(40 * smooth(-3, 1, tod.sunElev));
    skyMat.uniforms.uNight.value = P.night; skyMat.uniforms.uMoonDir.value.copy(tod.moonDir); skyMat.uniforms.uAurora.value = theme.aurora;
    cloudMat.uniforms.uLit.value.copy(P.cl); cloudMat.uniforms.uShade.value.copy(P.cs);
    if (tod.sunElev > -4) { const e = Math.max(elev, (17 * Math.PI) / 180); tod.lightDir.set(Math.cos(az) * Math.cos(e), Math.sin(e), Math.sin(az) * Math.cos(e)); } else tod.lightDir.copy(tod.moonDir);
    sun.color.copy(P.light); sun.intensity = P.li; commonU.uSunLight.value.copy(P.light).multiplyScalar(P.li);
    const hs = P.zen.clone().lerp(P.ha, 0.55), m = Math.max(hs.r, hs.g, hs.b, 1e-4);
    hemi.color.copy(hs.multiplyScalar(1 / m)).lerp(new THREE.Color(0.72, 0.82, 1), 0.1 + P.night * 0.46); hemi.groundColor.setRGB(0.5, 0.56, 0.7).lerp(P.light, 0.2); hemi.intensity = P.hemi * 1.25;
    commonU.uLanternStr.value = 0.25 + P.lant * 1.9;
    commonU.uSparkle.value = (1 - P.night) * smooth(-2, 8, tod.sunElev) * 2.4 + P.night * 1.2;
    if (lanternCore) lanternCore.color.setRGB(1, 0.56, 0.2).multiplyScalar(2.5 + P.lant * 9);
    post.u.uNight.value = P.night; post.u.uExp.value = P.exp; post.u.uRayCol.value.copy(P.glow).lerp(P.light, 0.5);
    for (const fn of onTOD) fn(tod);
  }

  const _sp = new THREE.Vector3(), _cd = new THREE.Vector3(), _snap = new THREE.Vector3(), _lr = new THREE.Vector3(), _lu = new THREE.Vector3(), _lf = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  /** Per-frame atmosphere update + draw. `focus` is where shadows should be centred (the rider). */
  function render(time, focus, fx = {}) {
    renderer.info.reset();
    commonU.uTime.value = time; const u = post.u;
    u.uTime.value = time % 100; u.uRush.value = REDUCED ? 0 : fx.rush || 0; u.uFrost.value = fx.frost || 0; u.uWhite.value = fx.white || 0; u.uDesat.value = fx.desat || 0;
    camera.updateMatrixWorld();
    commonU.uLanternStr.value = (0.25 + P.lant * 1.9) * (1 + (Math.sin(time * 11.3) * 0.5 + Math.sin(time * 7.1 + 1.3) * 0.3) * 0.03);
    sky.position.copy(camera.position); clouds.position.x = camera.position.x; clouds.position.z = camera.position.z;
    clouds.visible = camera.position.y < clouds.position.y;
    // shadow frustum follows the rider, snapped to texels so shadows do not shimmer
    const texel = (2 * SE) / sun.shadow.mapSize.x;
    _cd.set(0, 0, -1).applyQuaternion(camera.quaternion);
    _snap.copy(focus).addScaledVector(_cd, SE * 0.52);
    _lf.copy(tod.lightDir).negate(); _lr.crossVectors(_lf, UP).normalize(); _lu.crossVectors(_lr, _lf);
    const a = Math.round(_snap.dot(_lr) / texel) * texel, b = Math.round(_snap.dot(_lu) / texel) * texel, c = _snap.dot(_lf);
    _snap.copy(_lr).multiplyScalar(a).addScaledVector(_lu, b).addScaledVector(_lf, c);
    sun.target.position.copy(_snap); sun.position.copy(_snap).addScaledVector(tod.lightDir, 280); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
    // light shafts
    _sp.copy(camera.position).addScaledVector(tod.sunDir, 1000).project(camera);
    const on = Math.abs(_sp.x) < 1.6 && Math.abs(_sp.y) < 1.6 && _sp.z < 1;
    post.mRays.uniforms.sun.value.set(_sp.x * 0.5 + 0.5, _sp.y * 0.5 + 0.5);
    u.uRays.value = on && qi > 0 ? smooth(0.25, 0.75, _cd.dot(tod.sunDir)) * smooth(-2, 4, tod.sunElev) * (1.1 - smooth(10, 40, tod.sunElev) * 0.7) * 0.55 : 0;
    renderer.shadowMap.needsUpdate = true;
    post.render(scene, camera);
  }
  addEventListener('resize', resize);
  return {
    renderer, scene, camera, post, sun, skyU, commonU, patchMaterial, snowMaterial, tod, setTOD, setTheme, onTOD, applyQuality, resize, render, QUALITY,
    get quality() { return qi; }, set lanternCore(m) { lanternCore = m; },
    fmtTime: (t) => { const h = Math.floor(t), m = Math.floor((t - h) * 60); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; },
  };
}
