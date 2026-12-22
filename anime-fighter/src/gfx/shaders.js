// All GLSL. Colours are treated as gamma 2.0 in, linear in the HDR target, tone-mapped in the composite pass.
const LIGHT = `
uniform vec3 uKeyDir,uKeyCol,uAmb,uAmbLow,uRim,uFog;uniform vec2 uFogR;uniform vec3 uEye;uniform vec4 uPL[4];uniform vec3 uPLc[4];uniform float uDim;
vec3 fogged(vec3 c,vec3 w){float d=distance(w,uEye);float f=clamp((d-uFogR.x)/(uFogR.y-uFogR.x),0.,1.);f=f*f*(3.-2.*f);return mix(c,uFog,f);}
vec3 points(vec3 w,vec3 n,float soft){vec3 s=vec3(0.);for(int i=0;i<4;i++){if(uPL[i].w<=0.)continue;vec3 d=uPL[i].xyz-w;float l=length(d);float a=max(0.,1.-l/uPL[i].w);float k=dot(n,d/max(l,.001))*.5+.5;s+=uPLc[i]*a*a*mix(smoothstep(.45,.55,k),k,soft);}return s;}
`;
const SKIN = `uniform vec4 uBones[156];
mat4 bm(uint i){int o=int(i)*3;vec4 a=uBones[o],b=uBones[o+1],c=uBones[o+2];return mat4(a.x,b.x,c.x,0.,a.y,b.y,c.y,0.,a.z,b.z,c.z,0.,a.w,b.w,c.w,1.);}
mat4 skin(){return bm(aBone.x)*aWgt.x+bm(aBone.y)*aWgt.y+bm(aBone.z)*aWgt.z+bm(aBone.w)*aWgt.w;}
`;
export const FIGHTER_VS = `in vec3 aPos,aNrm;in vec4 aCol,aMat,aWgt;in uvec4 aBone;in vec2 aUV;uniform mat4 uVP,uWorld;
${SKIN}
out vec3 vW,vN;out vec4 vC,vM;out vec2 vU;out vec3 vL;
void main(){mat4 s=skin();vec4 p=uWorld*(s*vec4(aPos,1.));vW=p.xyz;vN=mat3(uWorld)*(mat3(s)*aNrm);vC=aCol;vM=aMat;vU=aUV;vL=aPos;gl_Position=uVP*p;}`;
export const FIGHTER_FS = `in vec3 vW,vN,vL;in vec4 vC,vM;in vec2 vU;out vec4 o;
${LIGHT}
uniform sampler2D uFace;uniform vec2 uCell;uniform float uFlash,uFade,uGlow,uTime,uClipY;uniform vec3 uFlashCol,uAura;uniform float uAuraK;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){
 if(uClipY>.5&&vW.y<0.)discard;
 if(uFade<1.){vec2 g=floor(gl_FragCoord.xy/2.);if(h21(g)>uFade)discard;}
 vec3 N=normalize(vN),V=normalize(uEye-vW),L=uKeyDir;
 vec3 base=vC.rgb*vC.rgb;
 if(vU.x>=0.){vec2 u=clamp(vU,.004,.996);vec4 t=texture(uFace,(uCell+vec2(u.x,1.-u.y))*vec2(.25,.5));base=base*(1.-t.a)+t.rgb*t.rgb/max(t.a,.02)*step(.004,t.a);}
 float d=dot(N,L)*.5+.5;if(vU.x>=0.)d=mix(d,.72,.42);float b=smoothstep(.47,.53,d),b2=smoothstep(.2,.27,d);
 vec3 sat=base*mix(vec3(1.),base/max(max(base.r,max(base.g,base.b)),.05),.35);
 vec3 amb=mix(uAmbLow,uAmb,N.y*.5+.5);
 vec3 lit=base*(uKeyCol+amb*.55),sh=sat*amb*mix(.72,1.,b2);
 float kind=vM.y;
 vec3 H=normalize(L+V);float nh=max(dot(N,H),0.);
 vec3 c;
 if(kind>.9){vec3 R=reflect(-V,N);float e=R.y*.5+.5+.12*sin(vL.y*9.);float env=.22+.5*smoothstep(.4,.46,e)+.75*smoothstep(.72,.76,e);c=base*env*(uKeyCol*mix(.55,1.,b)+amb*.6);c+=uKeyCol*vM.x*smoothstep(.93,.96,nh)*.9;}
 else{c=mix(sh,lit,b);
  if(kind>.4){float ring=dot(N,normalize(V+vec3(0.,.75,0.)));float w=.012*sin(vL.x*160.)+.01*sin(vL.z*190.);c+=(base*1.1+.05)*uKeyCol*vM.x*1.5*smoothstep(.945+w,.965+w,ring)*mix(.35,1.,b);}
  else{float sp=smoothstep(.985-.03*(1.-vM.x),.995-.02*(1.-vM.x),nh);c+=(base*.7+.06)*uKeyCol*vM.x*sp*b;}}
 float fr=1.-max(dot(N,V),0.);float rim=smoothstep(.6,.72,fr)*smoothstep(-.35,.35,dot(N,normalize(vec3(-L.x,.55,-.7))));
 c+=uRim*rim*(base*.8+.12);
 c+=(base*.45+.012)*points(vW,N,0.);
 c=mix(c,base*uGlow,vC.a);
 c*=mix(1.,.55,uDim*(1.-uAuraK));
 c+=uAura*uAuraK*pow(fr,2.6)*.8;
 c=mix(c,c*1.2+uFlashCol*.5,uFlash);
 o=vec4(fogged(c,vW),1.);}`;
export const OUTLINE_VS = `in vec3 aPos,aOut;in vec4 aCol,aMat,aWgt;in uvec4 aBone;uniform mat4 uVP,uWorld;uniform vec3 uEye;uniform float uW,uFocal;
${SKIN}
out vec3 vC;out float vY;
void main(){mat4 s=skin();vec4 p=uWorld*(s*vec4(aPos,1.));vec3 n=normalize(mat3(uWorld)*(mat3(s)*aOut));float d=distance(p.xyz,uEye);p.xyz+=n*uW*aMat.a*clamp(d*uFocal,.004,.03);vC=aCol.rgb*aCol.rgb;vY=p.y;gl_Position=uVP*p;gl_Position.z+=.00006*gl_Position.w;}`;
export const OUTLINE_FS = `in vec3 vC;in float vY;out vec4 o;uniform vec3 uTint;uniform float uFlash,uFade,uClipY;uniform vec3 uFlashCol;float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){if(uClipY>.5&&vY<0.)discard;if(uFade<1.&&h21(floor(gl_FragCoord.xy/2.))>uFade)discard;vec3 c=vC*vC*.22*uTint+.004;o=vec4(mix(c,uFlashCol*.6,uFlash*.7),1.);}`;
// planar shadow: the skinned mesh flattened along the key light
export const SHADOW_VS = `in vec3 aPos;in vec4 aWgt;in uvec4 aBone;uniform mat4 uVP,uWorld;uniform vec3 uKeyDir;
${SKIN}
out float vH;void main(){vec4 p=uWorld*(skin()*vec4(aPos,1.));float h=max(p.y,0.);vec3 L=normalize(uKeyDir+vec3(0.,.35,0.));p.xyz-=L*(h/max(L.y,.35));p.y=.012;vH=h;gl_Position=uVP*p;}`;
export const SHADOW_FS = `in float vH;out vec4 o;uniform float uA;uniform vec3 uCol;void main(){o=vec4(uCol,uA*mix(1.,.45,clamp(vH/2.4,0.,1.)));}`;

export const STAGE_VS = `in vec3 aPos,aNrm;in vec4 aCol,aMat;uniform mat4 uVP,uWorld;uniform float uTime,uWind;out vec3 vW,vN,vP;out vec4 vC,vM;
void main(){vec4 p=uWorld*vec4(aPos,1.);float s=aMat.z;if(s>.01){float f=uTime*1.7+p.x*.7+p.z*.4;p.x+=sin(f)*s*.35*uWind;p.z+=cos(f*.8)*s*.2*uWind;p.y+=sin(f*1.3)*s*.08*uWind;}vP=aPos;vW=p.xyz;vN=mat3(uWorld)*aNrm;vC=aCol;vM=aMat;gl_Position=uVP*p;}`;
export const STAGE_FS = `in vec3 vW,vN,vP;in vec4 vC,vM;out vec4 o;
${LIGHT}
uniform float uGlow,uTime,uAlpha,uClipY;uniform vec3 uTintC;
void main(){if(uClipY>.5&&vW.y<.02)discard;vec3 N=normalize(vN),V=normalize(uEye-vW);if(dot(N,V)<0.)N=-N;vec3 base=vC.rgb*vC.rgb*uTintC;float d=dot(N,uKeyDir)*.5+.5;float b=smoothstep(.42,.58,d);
 vec3 amb=mix(uAmbLow,uAmb,N.y*.5+.5);vec3 c=mix(base*amb,base*(uKeyCol*.85+amb*.5),b);
 if(vM.y>.9){vec3 R=reflect(-V,N);float e=R.y*.5+.5;c=base*(.3+.5*smoothstep(.45,.5,e)+.6*smoothstep(.75,.8,e))*(uKeyCol*.8+amb);}
 float fr=1.-max(dot(N,V),0.);c+=uRim*smoothstep(.72,.86,fr)*.16*step(0.,N.y+.5);
 c+=(base+.015)*points(vW,N,1.);
 float fl=vM.x>.6?.82+.18*sin(uTime*7.+vP.x*3.+vP.y*5.)*sin(uTime*3.1+vP.z):1.;
 c=mix(c,base*uGlow*fl,vC.a);c*=mix(1.,.16,uDim);o=vec4(fogged(c,vW),uAlpha);}`;

// floor patterns: 0 tiles 1 planks 2 stone 3 wet asphalt/platform 4 grass 5 deck 6 polished stage 7 glass sand 8 steel plate 9 scorched marble
export const FLOOR_VS = `in vec3 aPos;uniform mat4 uVP;out vec3 vW;void main(){vW=aPos;gl_Position=uVP*vec4(aPos,1.);}`;
export const FLOOR_FS = `in vec3 vW;out vec4 o;
${LIGHT}
uniform int uType;uniform vec3 uA,uB,uC;uniform float uTime,uGloss,uRefl;uniform sampler2D uReflT;uniform vec2 uRes;uniform float uCrack[8];
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return n(p)*.55+n(p*2.1)*.28+n(p*4.3)*.17;}
float line(float x,float w){float d=abs(fract(x)-.5);float a=fwidth(x);return smoothstep(.5-w-a,.5-w+a,d)*(1.-smoothstep(.15,.6,a));}
void main(){vec2 p=vW.xz;vec3 c=uA;float g=uGloss,em=0.;float N1=fbm(p*1.3);
 if(uType==0){vec2 q=p*vec2(1.1,.9);q.x+=step(1.,mod(q.y,2.))*.5;float k=h(floor(q));c=mix(uA,uB,k*.55+N1*.2);float l=max(line(q.x,.03),line(q.y,.03));c=mix(c,uC,l*.8);}
 else if(uType==1||uType==5){float row=floor(p.y*2.6);float x=p.x*.35+h(vec2(row,3.))*7.;float k=h(vec2(row,floor(x)));c=mix(uA,uB,k*.6);c*=.86+.2*n(vec2(p.x*2.,p.y*34.));float l=max(line(p.y*2.6,.04),line(x,.006));c=mix(c,uC,l*.85);if(uType==5)g*=smoothstep(.35,.62,fbm(p*.8+uTime*.02))*1.;}
 else if(uType==2){vec2 q=p*.9;vec2 i=floor(q),f=fract(q);float m=9.,m2=9.;vec2 id=vec2(0.);for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 b=vec2(x,y);vec2 r=b+vec2(h(i+b),h(i+b+7.3))*.8-f+.1;float d=dot(r,r);if(d<m){m2=m;m=d;id=i+b;}else if(d<m2)m2=d;}float e=smoothstep(.02,.1,sqrt(m2)-sqrt(m));c=mix(uC,mix(uA,uB,h(id)),e);c=mix(c,uC*1.1,smoothstep(.55,.75,N1)*.6);}
 else if(uType==3){c=mix(uA,uB,N1);float edge=smoothstep(1.75,1.78,p.y)*(1.-smoothstep(2.12,2.15,p.y));float dots=smoothstep(.32,.26,length(fract(vec2(p.x*6.,p.y*6.))-.5));c=mix(c,uC*(.7+.5*dots),edge);vec2 q=p*vec2(.7,.7);float l=max(line(q.x,.012),line(q.y,.012));c*=1.-.45*l*(1.-edge);g*=smoothstep(.3,.55,fbm(p*.9))*.75+.25;
  vec2 r=p*3.;vec2 ri=floor(r);float ph=fract(uTime*.9+h(ri));float dd=length(fract(r)-.5);c+=uC*.18*smoothstep(.06,.0,abs(dd-ph*.5))*(1.-ph);}
 else if(uType==4){float k=fbm(p*2.2);c=mix(uA,uB,k);c=mix(c,uC,smoothstep(.62,.7,fbm(p*.7+4.))*.8);c*=.8+.35*n(p*vec2(22.,30.));}
 else if(uType==6){float row=floor(p.y*3.2);float k=h(vec2(row,floor(p.x*.3+row*.37)));c=mix(uA,uB,k*.5);c*=.9+.14*n(vec2(p.x*2.,p.y*40.));c=mix(c,uC,line(p.y*3.2,.03)*.7);vec2 q=vec2(p.x,p.y*1.6);float r=length(q);em=smoothstep(.04,.0,abs(r-3.1))*.55;}
 else if(uType==7){float w=sin(p.x*2.+n(p*1.1)*5.+p.y*4.);c=mix(uA,uB,N1*.7+w*.12+.1);float gl=smoothstep(.5,.62,fbm(p*.55+9.));c=mix(c,uC,gl*.75);g=mix(g*.1,g,gl);float sp=step(.985,h(floor(p*26.)));c+=sp*uC*(.4+.6*sin(uTime*2.+h(floor(p*26.))*40.));}
 else if(uType==8){vec2 q=p*.5;c=mix(uA,uB,h(floor(q))*.5+N1*.3);float l=max(line(q.x,.012),line(q.y,.012));vec2 t=fract(p*5.)-.5;t=mod(floor(p.x*5.)+floor(p.y*5.),2.)<.5?t:t.yx;c*=1.+.16*smoothstep(.13,.08,length(t*vec2(1.,3.)));c=mix(c,uC*.4,l);float hz=step(2.05,p.y)*step(p.y,2.4);c=mix(c,mix(vec3(.02),vec3(.75,.48,.02),step(.5,fract(p.x*1.3+p.y*1.3))),hz);}
 else if(uType==10){float w=n(p*vec2(.5,1.4)+vec2(uTime*.5,uTime*.9))+.5*n(p*vec2(1.3,3.)-vec2(uTime*.8,0.));c=mix(uA,uB,smoothstep(.5,1.15,w));c=mix(c,uC,smoothstep(1.12,1.2,w));g*=.6;}
 else if(uType==11){float w=fbm(p*.11+vec2(uTime*.02,0.));float w2=fbm(p*.11+vec2(uTime*.02+.12,.18));c=mix(uA,uB,smoothstep(.38,.5,w));c=mix(c,uC,smoothstep(.5,.62,w2));}
 else{vec2 q=p*.55;vec2 cc=floor(q);c=mix(uA,uB,mod(cc.x+cc.y,2.)*.6+N1*.35);float l=max(line(q.x,.01),line(q.y,.01));c=mix(c,vec3(.01),l*.7);float v=abs(fbm(p*.75+3.)-.5);em=smoothstep(.028,.0,v)*(.55+.45*sin(uTime*1.4+p.x))*step(.3,n(p*.35));}
 vec3 base=c*c;vec3 col=base*(uKeyCol*max(uKeyDir.y,.25)+uAmb*.75);col+=base*points(vW,vec3(0,1,0),1.)*1.6;
 if(uType==6||uType==9)col+=uC*uC*em*2.2;
 vec3 V=normalize(uEye-vW);float fr=.06+.94*pow(1.-max(V.y,0.),4.);
 if(uRefl>.5){vec2 uv=gl_FragCoord.xy/uRes;uv.x+=(n(p*9.)-.5)*.012;uv.y+=(n(p*7.+3.)-.5)*.02;vec4 r=texture(uReflT,uv);col=mix(col,r.rgb*.9,clamp(g*(fr*.8+.18),0.,.8)*(r.a*.75+.25));}
 else col+=uRim*fr*g*.25;
 col*=mix(1.,.16,uDim);o=vec4(fogged(col,vW),1.);}`;

export const GHOST_FS = `in vec3 vW,vN,vL;in vec4 vC,vM;in vec2 vU;out vec4 o;uniform vec3 uEye,uCol;uniform float uA;void main(){float f=1.-abs(dot(normalize(vN),normalize(uEye-vW)));float a=(.12+pow(f,1.6))*uA;o=vec4(uCol*a,a*.2);}`;
export const QUAD_VS = `out vec2 vU;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vU=p*.5+.5;gl_Position=vec4(p,1.,1.);}`;
// sky: gradient, sun or moon, stars, clouds, aurora, ember
export const SKY_FS = `in vec2 vU;out vec4 o;uniform mat4 uInv;uniform vec3 uTop,uMid,uLow,uSun,uSunCol,uCloud;uniform float uStars,uClouds,uSunR,uAurora,uTime,uDim;uniform int uMode;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=0.,w=.5;for(int i=0;i<4;i++){a+=n(p)*w;p=p*2.03+7.;w*=.5;}return a;}
void main(){vec4 q=uInv*vec4(vU*2.-1.,1.,1.);vec3 d=normalize(q.xyz/q.w);float y=d.y;vec3 c=y<.18?mix(uLow,uMid,smoothstep(-.06,.18,y)):mix(uMid,uTop,smoothstep(.18,.75,y));
 float sd=dot(d,uSun);float r=acos(clamp(sd,-1.,1.));c+=uSunCol*(exp(-r*5.)*.45+exp(-r*18.)*.5);float disc=smoothstep(uSunR+.004,uSunR-.002,r);
 if(uMode==1){vec2 m=d.xy*14.;disc*=.78+.22*smoothstep(.35,.6,fbm(m));}
 if(uMode==2){float a=atan(d.y-uSun.y,d.x-uSun.x);disc=smoothstep(uSunR+.004,uSunR-.002,r-.012*sin(a*9.+uTime)-.008*sin(a*17.-uTime*1.7));c+=uSunCol*smoothstep(.05,.0,abs(r-uSunR*1.35+.01*sin(a*7.+uTime*2.)))*.7;}
 c=mix(c,uSunCol*3.,disc);
 if(uStars>0.){vec2 s=vec2(atan(d.x,-d.z),d.y)*38.;vec2 i=floor(s);float k=h(i);vec2 f=fract(s)-.5-(vec2(h(i+3.),h(i+9.))-.5)*.7;float t=smoothstep(.09,.0,length(f))*step(.82,k)*(.6+.4*sin(uTime*2.+k*60.));c+=t*uStars*smoothstep(-.02,.25,y)*vec3(.9,.95,1.2);float mw=fbm(vec2(d.x*3.+d.y*2.,d.y*4.-d.x));c+=uMid*smoothstep(.45,.8,mw)*uStars*.5;}
 if(uAurora>0.){float a=fbm(vec2(d.x*3.+uTime*.05,uTime*.07));float b=smoothstep(.0,.05,y-.16-a*.25)*exp(-max(0.,y-.16-a*.25)*6.);c+=mix(vec3(.1,.9,.6),vec3(.5,.3,1.),clamp(y*2.,0.,1.))*b*uAurora*(.6+.4*sin(d.x*40.+uTime));}
 if(uClouds>0.&&y>-.02){vec2 p=d.xz/(y+.16)*.55;p.x+=uTime*.012;float f=fbm(p*1.2);float k=smoothstep(.5,.56,f)*smoothstep(0.,.12,y);float s=smoothstep(.5,.75,fbm(p*1.2+vec2(.12,.16)));vec3 cl=mix(uCloud*1.25,uCloud*.62,s);cl+=uSunCol*.35*pow(max(sd,0.),5.);c=mix(c,cl,k*uClouds);}
 c*=mix(1.,.12,uDim);o=vec4(c,1.);}`;

// particles: one instanced quad, shapes drawn analytically by type
export const PART_VS = `layout(location=0) in vec4 aA;layout(location=1) in vec4 aB;layout(location=2) in vec4 aC;layout(location=3) in vec4 aD;uniform mat4 uVP;uniform vec3 uRight,uUp;out vec2 vU;out vec4 vC;flat out vec4 vD;
void main(){vec2 q=vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.:-1.,gl_VertexID>=2&&gl_VertexID!=3?1.:-1.);if(gl_VertexID==3)q=vec2(-1.,-1.);if(gl_VertexID==5)q=vec2(-1.,1.);
 vU=q;vC=aC;vD=aD;vec3 r=uRight,u=uUp;if(aD.z>.5){r=vec3(1,0,0);u=vec3(0,0,-1);}
 vec3 X,Y;if(aB.w>0.){vec2 v=vec2(dot(aB.xyz,r),dot(aB.xyz,u));float l=length(v);v=l>1e-4?v/l:vec2(1,0);X=r*v.x+u*v.y;Y=u*v.x-r*v.y;X*=1.+aB.w*l;}else{float a=aB.x;X=r*cos(a)+u*sin(a);Y=u*cos(a)-r*sin(a);if(aB.y<0.)Y*=-aB.y;else X*=max(aB.y,.08);vU.x*=aB.z<0.?-1.:1.;}
 gl_Position=uVP*vec4(aA.xyz+(X*q.x+Y*q.y)*aA.w,1.);}`;
export const PART_FS = `in vec2 vU;in vec4 vC;flat in vec4 vD;out vec4 o;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){int t=int(vD.x+.5);vec2 p=vU;float r=length(p),a=0.;vec3 c=vC.rgb;float add=vD.y,s=vD.w;
 if(t==0){a=exp(-r*r*4.5)*(1.-smoothstep(.8,1.,r));c=mix(c,vec3(1.)*max(max(c.r,c.g),c.b),exp(-r*r*22.)*.7);}
 else if(t==1){float y=abs(p.y);float w=(1.-abs(p.x))*.2;a=smoothstep(w,w*.3,y)*(1.-smoothstep(.75,1.,abs(p.x)));c=mix(c,vec3(max(c.r,max(c.g,c.b))),smoothstep(w*.5,0.,y)*.8);}
 else if(t==2){float w=.03+.05*(1.-vC.a);a=smoothstep(w,0.,abs(r-.86));}
 else if(t==3){float k=r+(n(p*2.6+s*17.)-.5)*.5;a=smoothstep(.82,.76,k);float l=smoothstep(.1,.18,dot(p,vec2(-.5,.7))+n(p*3.+s*9.)*.4-.1);c*=mix(.62,1.12,l);}
 else if(t==4){vec2 q=vec2(p.x,p.y/(.62*(1.-.55*p.x)));a=smoothstep(1.,.9,length(q))*step(-1.,p.x);c*=.8+.3*smoothstep(.0,.08,abs(p.y));}
 else if(t==5){vec2 q=abs(p)-vec2(.62,.9);float e=max(q.x,q.y);a=smoothstep(.02,-.02,e);float dm=abs(p.x)*1.5+abs(p.y);c=mix(vec3(.95,.92,1.),c*.6,step(-.1,e)+smoothstep(.42,.38,dm));}
 else if(t==6){vec2 q=vec2(p.x,p.y>0.?p.y*1.35:p.y*.95);float e=abs(q.x)*1.45+abs(q.y);a=smoothstep(.97,.92,e);float x=min(abs(p.x),abs(p.y-.1));c=mix(c*(p.x>0.?1.1:.75),vec3(1.),smoothstep(.05,.02,x)*.7);}
 else if(t==7){float x=abs(p.x),y=abs(p.y);a=smoothstep(.06,0.,x*y*(1.+r*5.))*smoothstep(1.,.2,r)+exp(-r*r*30.);c=mix(c,vec3(max(c.r,max(c.g,c.b))),exp(-r*r*14.));}
 else if(t==8){vec2 q=p;float e=max(abs(q.x)*1.5+q.y*.7,-q.y*1.2);a=smoothstep(.72,.66,e);c*=q.x>0.1*sin(s*9.)?1.25:.65;}
 else if(t==9){float an=atan(p.y,p.x);float k=n(vec2(an*5.,s*31.))*.55+n(vec2(an*13.,s*13.))*.45;float R=.34+k*.72*(.55+.45*vC.a);a=smoothstep(R,R-.05,r)*smoothstep((1.-vC.a)*.8,(1.-vC.a)*.8+.1,r);c=mix(c,vec3(max(c.r,max(c.g,c.b)))*.8,smoothstep(R*.6,R*.3,r));}
 else if(t==10){a=smoothstep(1.,.0,abs(p.y)*3.+max(0.,abs(p.x)-.4))*.8;}
 else if(t==11){float w=mix(.012,.19,smoothstep(-1.,.35,p.x)*(1.-smoothstep(.35,1.,p.x)));float y=p.y+p.x*p.x*.75-.3;a=smoothstep(w,w*.55,abs(y));c=mix(c,vec3(max(c.r,max(c.g,c.b)))*1.1,smoothstep(w*.7,0.,abs(y)));}
 else if(t==12){float an=atan(p.y,p.x);float k=n(vec2(an*4.+s*20.,2.));float cr=smoothstep(.09,.0,abs(fract(an*1.6+k*.8+s)-.5)*r)*smoothstep(1.,.5,r+k*.4);a=cr;}
 else if(t==13){a=smoothstep(1.,.4,r);}
 else{float y=p.y*.5+.5;float w=(1.-y)*(.75+.35*n(vec2(p.y*3.-s*40.,s*7.)));float x=abs(p.x+.3*(n(vec2(p.y*2.5-s*30.,s*3.))-.5)*y);a=smoothstep(w,w*.5,x)*smoothstep(0.,.12,y);c=mix(c,c*vec3(1.6,1.9,2.2)+.1,smoothstep(w*.6,0.,x)*(1.-y));}
 a*=vC.a;c*=.62;if(t==9||t==3)a=min(1.,a*1.25);if(a<.004)discard;o=vec4(c*a,a*(1.-add));}`;
export const RIB_VS = `in vec3 aPos;in vec2 aUV;in vec4 aCol;uniform mat4 uVP;out vec2 vU;out vec4 vC;void main(){vU=aUV;vC=aCol;gl_Position=uVP*vec4(aPos,1.);}`;
export const RIB_FS = `in vec2 vU;in vec4 vC;out vec4 o;void main(){float e=abs(vU.y*2.-1.);float k=vC.a*vU.x;float a=smoothstep(1.,.55,e)*k;vec3 c=mix(vC.rgb*1.6,vec3(1.7),smoothstep(.4,.0,e)*k*.8);o=vec4(c*a*.6,a*.2);}`;

// post
export const BRIGHT_FS = `in vec2 vU;out vec4 o;uniform sampler2D uT;uniform vec2 uPx;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 k=vec2(i%2==0?-1.:1.,i<2?-1.:1.);c+=min(texture(uT,vU+k*uPx).rgb,vec3(12.));}c*=.25;float l=max(c.r,max(c.g,c.b));o=vec4(c*smoothstep(.95,1.9,l),1.);}`;
export const DOWN_FS = `in vec2 vU;out vec4 o;uniform sampler2D uT;uniform vec2 uPx;void main(){vec3 c=texture(uT,vU).rgb*4.;for(int i=0;i<4;i++){vec2 k=vec2(i%2==0?-1.:1.,i<2?-1.:1.);c+=texture(uT,vU+k*uPx*1.2).rgb;}o=vec4(c/8.,1.);}`;
export const UP_FS = `in vec2 vU;out vec4 o;uniform sampler2D uT;uniform vec2 uPx;uniform float uK;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 k=vec2(i%2==0?-1.:1.,i<2?-1.:1.);c+=texture(uT,vU+k*uPx).rgb*2.;}c+=texture(uT,vU+vec2(uPx.x*2.,0.)).rgb+texture(uT,vU-vec2(uPx.x*2.,0.)).rgb+texture(uT,vU+vec2(0.,uPx.y*2.)).rgb+texture(uT,vU-vec2(0.,uPx.y*2.)).rgb;o=vec4(c/12.*uK,1.);}`;
export const FINAL_FS = `in vec2 vU;out vec4 o;uniform sampler2D uT,uB;uniform vec2 uPx;uniform float uBloom,uVig,uCA,uRad,uSat,uTime,uImpact,uFxaa,uLines,uExp,uGrain;uniform vec2 uCen;uniform vec3 uLift,uGain,uFlashC,uLineC;uniform float uFlashK;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 S(vec2 u){return texture(uT,u).rgb;}
float L(vec3 c){c=c/(1.+c);return dot(c,vec3(.3,.6,.1));}
vec3 aa(vec2 u){vec3 m=S(u);if(uFxaa<.5)return m;float a=L(S(u+vec2(-1,-1)*uPx)),b=L(S(u+vec2(1,-1)*uPx)),c=L(S(u+vec2(-1,1)*uPx)),d=L(S(u+vec2(1,1)*uPx)),e=L(m);float mn=min(e,min(min(a,b),min(c,d))),mx=max(e,max(max(a,b),max(c,d)));if(mx-mn<.04)return m;vec2 g=vec2(-((a+b)-(c+d)),(a+c)-(b+d));float r=max((a+b+c+d)*.03,.008);g=clamp(g/(min(abs(g.x),abs(g.y))+r),-6.,6.)*uPx;vec3 A=.5*(S(u+g*(-.1667))+S(u+g*.1667));vec3 B=A*.5+.25*(S(u-g*.5)+S(u+g*.5));float l=L(B);return(l<mn||l>mx)?A:B;}
vec3 tm(vec3 x){x*=uExp;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 u=vU,d=u-uCen;vec3 c;
 if(uRad>.001){c=vec3(0.);float j=h(gl_FragCoord.xy)*.12;for(int i=0;i<8;i++){c+=S(u-d*uRad*(float(i)+j*8.)/8.);}c/=8.;}
 else if(uCA>.0003){vec2 k=d*uCA;c=vec3(S(u+k).r,S(u).g,S(u-k).b);}
 else c=aa(u);
 c+=texture(uB,u).rgb*uBloom;
 if(uLines>.001){float an=atan(d.y,d.x*1.6);float r=length(d*vec2(1.5,1.));float k=h(vec2(floor(an*42.),floor(uTime*18.)));float ln=smoothstep(.62,.9,k)*smoothstep(.34,.85,r+k*.12);c=mix(c,uLineC*1.6,ln*uLines);}
 c=tm(c);c=sqrt(c);
 c=c*uGain+uLift*(1.-c);float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,uSat);
 float v=length((vU-.5)*vec2(1.05,1.));c*=1.-uVig*smoothstep(.35,.95,v);
 if(uImpact>.5){float k=smoothstep(.36,.4,l+.04*h(vU*300.));c=uImpact>1.5?vec3(1.-k)*uFlashC:vec3(k)*mix(vec3(1.),uFlashC,.12);}
 c=mix(c,uFlashC,uFlashK);c+=(h(vU*733.+fract(uTime))-.5)*uGrain;o=vec4(c,1.);}`;
