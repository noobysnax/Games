// Compact HDR post chain: scene -> bright pass -> 5-level bloom -> light shafts -> one final pass that does tone mapping,
// grading, speed blur, frost and grain. Fewer, smaller passes than a stock composer, and the scene target can change
// resolution on the fly to hold the frame rate.

import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main(){vUv=position.xy*0.5+0.5;gl_Position=vec4(position.xy,0.0,1.0);}';

export class Post {
  constructor(renderer) {
    this.r = renderer; this.scale = 1; this.w = this.h = 16; this.pr = 1; this.samples = 2; this.bloomOn = true;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false; this.fs = new THREE.Scene(); this.fs.add(this.tri);
    const mat = (fragmentShader, uniforms, extra) => new THREE.ShaderMaterial(Object.assign({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false }, extra));
    this.mBright = mat(`uniform sampler2D t; uniform vec2 px; uniform float th; varying vec2 vUv;
      vec3 s(vec2 o){vec3 c=min(texture2D(t,vUv+o*px).rgb,vec3(24.0));float l=max(c.r,max(c.g,c.b));c*=smoothstep(th,th*1.9,l);return c/(1.0+l*0.25);}
      void main(){vec3 c=(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*0.25;gl_FragColor=vec4(c/(1.0-min(0.8,max(c.r,max(c.g,c.b))*0.25)),1.0);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 1.35 } });
    this.mDown = mat(`uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
      void main(){vec3 c=texture2D(t,vUv).rgb*0.5;c+=(texture2D(t,vUv+px*vec2(-1,-1)).rgb+texture2D(t,vUv+px*vec2(1,-1)).rgb+texture2D(t,vUv+px*vec2(-1,1)).rgb+texture2D(t,vUv+px).rgb)*0.125;gl_FragColor=vec4(c,1.0);}`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.mUp = mat(`uniform sampler2D t; uniform vec2 px; uniform float k; varying vec2 vUv;
      void main(){vec3 c=texture2D(t,vUv+px*vec2(-1,0)).rgb+texture2D(t,vUv+px*vec2(1,0)).rgb+texture2D(t,vUv+px*vec2(0,1)).rgb+texture2D(t,vUv+px*vec2(0,-1)).rgb;
      c=c*2.0+texture2D(t,vUv+px*vec2(-1,-1)).rgb+texture2D(t,vUv+px*vec2(1,-1)).rgb+texture2D(t,vUv+px*vec2(-1,1)).rgb+texture2D(t,vUv+px).rgb;gl_FragColor=vec4(c/12.0*k,1.0);}`,
    { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.mRays = mat(`uniform sampler2D t; uniform vec2 sun; uniform float asp; varying vec2 vUv;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){const int N=20;vec2 dl=(vUv-sun)*(0.9/float(N)),uv=vUv-dl*h(vUv*713.0);float il=1.0;vec3 a=vec3(0.0);
        for(int i=0;i<N;i++){uv-=dl;vec2 q=(uv-sun)*vec2(asp,1.0);a+=min(texture2D(t,clamp(uv,0.002,0.998)).rgb,vec3(6.0))*il*exp(-dot(q,q)*6.0);il*=0.94;}
        vec2 p=(vUv-sun)*vec2(asp,1.0);gl_FragColor=vec4(a/float(N)/(1.0+dot(p,p)*7.0),1.0);}`, { t: { value: null }, sun: { value: new THREE.Vector2(0.5, 0.5) }, asp: { value: 1 } });
    this.mFinal = mat(`uniform sampler2D tScene,tBloom,tRays; uniform float uExp,uBloom,uRays,uRush,uNight,uGrain,uTime,uWhite,uFrost,uDesat,uAsp; uniform vec3 uRayCol; varying vec2 vUv;
      float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      vec3 aces(vec3 c){c*=uExp/0.6;
        c=mat3(0.59719,0.07600,0.02840,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777)*c;
        vec3 a=c*(c+0.0245786)-0.000090537,b=c*(0.983729*c+0.4329510)+0.238081;c=a/b;
        c=mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602)*c;return clamp(c,0.0,1.0);}
      void main(){
        vec2 dc=vUv-0.5;float r2=dot(dc,dc);vec3 c;
        if(uRush>0.01){float k=uRush*0.045*smoothstep(0.03,0.42,r2);c=vec3(0.0);float j=h(vUv*917.0+uTime);
          for(int i=0;i<6;i++){c+=min(texture2D(tScene,vUv-dc*k*(float(i)+j)).rgb,vec3(20.0));}c/=6.0;}
        else c=texture2D(tScene,vUv).rgb;
        c+=texture2D(tBloom,vUv).rgb*uBloom;
        if(uRays>0.002)c+=texture2D(tRays,vUv).rgb*uRayCol*uRays;
        c=aces(max(c,0.0));
        c=mix(12.92*c,1.055*pow(max(c,vec3(1e-5)),vec3(0.41666))-0.055,step(0.0031308,c));
        float l=dot(c,vec3(0.299,0.587,0.114));
        c=mix(vec3(l),c,1.1-uDesat);
        c+=mix(vec3(-0.010,0.002,0.022),vec3(-0.014,0.0,0.034),uNight)*(1.0-l)+vec3(0.014,0.005,-0.012)*l*(1.0-uNight);
        c=(c-0.5)*1.05+0.5;
        c*=1.0-smoothstep(0.22,0.8,r2)*0.30;
        if(uFrost>0.01){vec2 q=dc*vec2(uAsp,1.0);float n=vn(q*9.0+uTime*0.4)*0.6+vn(q*23.0-uTime*0.7)*0.4;float e=smoothstep(0.62-uFrost*0.42,0.95,length(dc)*1.45+n*0.34);c=mix(c,vec3(0.90,0.95,1.0),e*min(1.0,uFrost*1.1));}
        c=mix(c,vec3(0.93,0.96,1.0),uWhite);
        c+=(h(vUv*vec2(1283.0,977.0)+fract(uTime)*37.0)-0.5)*uGrain;
        gl_FragColor=vec4(clamp(c,0.0,1.0),1.0);}`,
    { tScene: { value: null }, tBloom: { value: null }, tRays: { value: null }, uExp: { value: 1 }, uBloom: { value: 0.5 }, uRays: { value: 0 }, uRayCol: { value: new THREE.Color(1, 0.8, 0.5) }, uRush: { value: 0 }, uNight: { value: 0 },
      uGrain: { value: 0.018 }, uTime: { value: 0 }, uWhite: { value: 0 }, uFrost: { value: 0 }, uDesat: { value: 0 }, uAsp: { value: 1 } });
    this.u = this.mFinal.uniforms;
    this.scene = null; this.mips = [];
  }
  configure(w, h, pr, samples) { this.w = w; this.h = h; this.pr = pr; this.samples = samples; this.alloc(); }
  setScale(s) { s = Math.round(s * 20) / 20; if (Math.abs(s - this.scale) < 0.04) return; this.scale = s; this.alloc(); }
  alloc() {
    const W = Math.max(64, Math.round(this.w * this.pr * this.scale)), H = Math.max(64, Math.round(this.h * this.pr * this.scale));
    if (this.scene) this.scene.dispose();
    for (const m of this.mips) m.dispose();
    if (this.rays) this.rays.dispose();
    const opt = { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false };
    this.scene = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.samples, depthBuffer: true, stencilBuffer: false });
    this.mips = []; let w = W, h = H;
    for (let i = 0; i < 5; i++) { w = Math.max(4, w >> 1); h = Math.max(4, h >> 1); this.mips.push(new THREE.WebGLRenderTarget(w, h, opt)); }
    this.rays = new THREE.WebGLRenderTarget(Math.max(4, W >> 2), Math.max(4, H >> 2), opt);
    this.u.uAsp.value = this.mRays.uniforms.asp.value = W / H; this.W = W; this.H = H;
  }
  pass(m, target, clear = true) { const r = this.r; this.tri.material = m; r.autoClear = clear; r.setRenderTarget(target); r.render(this.fs, this.cam); r.autoClear = true; }
  render(scene, camera) {
    const r = this.r;
    r.setRenderTarget(this.scene); r.render(scene, camera);
    if (this.bloomOn) {
      this.mBright.uniforms.t.value = this.scene.texture; this.mBright.uniforms.px.value.set(1 / this.W, 1 / this.H); this.pass(this.mBright, this.mips[0]);
      for (let i = 1; i < this.mips.length; i++) { const s = this.mips[i - 1]; this.mDown.uniforms.t.value = s.texture; this.mDown.uniforms.px.value.set(1 / s.width, 1 / s.height); this.pass(this.mDown, this.mips[i]); }
      if (this.u.uRays.value > 0.002) { this.mRays.uniforms.t.value = this.mips[1].texture; this.pass(this.mRays, this.rays); }
      for (let i = this.mips.length - 1; i > 0; i--) { const s = this.mips[i]; this.mUp.uniforms.t.value = s.texture; this.mUp.uniforms.px.value.set(1 / s.width, 1 / s.height); this.mUp.uniforms.k.value = 0.85; this.pass(this.mUp, this.mips[i - 1], false); }
    }
    this.u.tScene.value = this.scene.texture; this.u.tBloom.value = this.mips[0].texture; this.u.tRays.value = this.rays.texture;
    this.pass(this.mFinal, null);
  }
}
