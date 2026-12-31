// 절차적으로 만드는 비 오는 밤의 도시
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from './track.js';
import { rng, U, FOGFN, grimy } from './mat.js';
import { makeAtlas, uvH, uvV } from './signs.js';
import * as AR from './arena.js';
const R = rng(2049), rr = (a, b) => a + R() * (b - a), pick = a => a[R() * a.length | 0];
export const TUNNEL = [2370, 2610], LAMPN = Math.round(T.LEN / 36), LAMP = T.LEN / LAMPN;
export const RAMPS = [{ s: 95, lat: 0, w: 5.5, l: 13, h: 1.5 }, { s: 1505, lat: -3.6, w: 5, l: 13, h: 1.5 }, { s: 2045, lat: 3, w: 5, l: 12, h: 1.4 }];
export const PADS = [[215, -4], [215, 4], [660, 0], [1085, 4], [1410, -4], [1540, 4], [1745, 0], [2215, -4], [2440, 4], [2440, -4], [2760, 0]].map(([s, lat]) => ({ s, lat }));
export const groundY = (s, lat) => { for (const r of RAMPS) { const d = s - r.s; if (d >= 0 && d <= r.l && Math.abs(lat - r.lat) < r.w / 2 + .3) return r.h * d / r.l; } return 0; };
export const inTunnel = s => s > TUNNEL[0] && s < TUNNEL[1];
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E3 = new THREE.Euler(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3();
const mtx = (x, y, z, yaw, sx, sy, sz) => new THREE.Matrix4().compose(V1.set(x, y, z), Q.setFromEuler(E3.set(0, yaw, 0)), V2.set(sx, sy, sz));
const hdr = (c, i) => new THREE.Color(c).multiplyScalar(i);

function sweep(prof, s0, s1, step, close = false) { // 도로를 따라 단면을 밀어낸 면
  const pos = [], uv = [], f = {}, n = Math.ceil((s1 - s0) / step), rows = []; let acc = [0]; for (let i = 1; i < prof.length; i++) acc[i] = acc[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]);
  for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n; rows.push(prof.map(([l, y]) => { T.at(s, l, f); return [f.x, y, f.z]; })); }
  for (let i = 0; i < n; i++) for (let j = 0; j < prof.length - 1; j++) { const a = rows[i][j], b = rows[i][j + 1], c = rows[i + 1][j], d = rows[i + 1][j + 1], sa = s0 + (s1 - s0) * i / n, sb = s0 + (s1 - s0) * (i + 1) / n; for (const p of [a, c, b, b, c, d]) pos.push(...p); uv.push(sa, acc[j], sb, acc[j], sa, acc[j + 1], sa, acc[j + 1], sb, acc[j], sb, acc[j + 1]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
class Quads { // 간판 사각형 묶음
  constructor() { this.p = []; this.u = []; this.c = []; }
  add(o, right, up, uv, col, flick = 0) { const [a, b, c, d] = uv, P = (x, y) => [o.x + right.x * x + up.x * y, o.y + right.y * x + up.y * y, o.z + right.z * x + up.z * y]; const q = [[-.5, -.5, a, b], [.5, -.5, c, b], [.5, .5, c, d], [-.5, -.5, a, b], [.5, .5, c, d], [-.5, .5, a, d]]; for (const k of q) { this.p.push(...P(k[0], k[1])); this.u.push(k[2], k[3]); this.c.push(col.r, col.g, col.b, flick); } }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.c, 4)); return g; }
}
const signMat = map => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: map }, time: U.time, fogC: U.fogC, fogD: U.fogD }, vertexShader: `attribute vec4 aCol; varying vec4 vC; varying vec2 vU; varying float vD; uniform float time; void main(){ vU=uv; vC=aCol; vec4 m=modelViewMatrix*vec4(position,1.); vD=length(m.xyz); float f=aCol.a; if(f>0.){ float t=time*(5.+f*4.)+f*90.; vC.rgb*= (sin(t)*sin(t*2.7)>.55?.25:1.); } gl_Position=projectionMatrix*m; }`, fragmentShader: `${FOGFN} uniform sampler2D map; varying vec4 vC; varying vec2 vU; varying float vD; void main(){ vec3 c=texture2D(map,vU).rgb; gl_FragColor=vec4(foggy(c*c*vC.rgb+c*vC.rgb*.25,vD*.75),1.); }` });
const glowMat = (add = false) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: add, depthWrite: !add, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { col: { value: new THREE.Color() }, fogC: U.fogC, fogD: U.fogD }, vertexShader: `varying float vD; void main(){ vec4 p=vec4(position,1.);\n#ifdef USE_INSTANCING\np=instanceMatrix*p;\n#endif\n vec4 m=modelViewMatrix*p; vD=length(m.xyz); gl_Position=projectionMatrix*m; }`, fragmentShader: `${FOGFN} uniform vec3 col; varying float vD; void main(){ gl_FragColor=vec4(foggy(col,vD*.7),1.); }` });
const glow = c => { const m = glowMat(); m.uniforms.col.value = c; return m; };

function facadeMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#fff', roughness: .85, metalness: 0, envMapIntensity: .22 });
  m.onBeforeCompile = s => {
    s.uniforms.uNoise = U.noise; s.uniforms.uT = U.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aDim; attribute vec4 aSeed; varying vec3 vL,vN0,vR0; varying vec4 vS; varying vec3 vDm;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vL=position*aDim; vN0=normal; vS=aSeed; vDm=aDim; mat3 rotI=mat3(normalize(instanceMatrix[0].xyz),normalize(instanceMatrix[1].xyz),normalize(instanceMatrix[2].xyz)); vR0=transpose(rotI)*((instanceMatrix*vec4(position,1.)).xyz-cameraPosition);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vL,vN0,vR0; varying vec4 vS; varying vec3 vDm; uniform sampler2D uNoise; uniform float uT;
      float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      vec3 fEmit; float fWin; float fMet;
      // 창문 안쪽 방: 시선을 방 상자와 만나게 해서 깊이를 만든다
      vec3 room(vec2 p,vec2 c,vec3 r,float id,vec3 tint){ float D=4.2; r.xy+=vec2(1e-4)*(step(0.,r.xy)*2.-1.); vec3 t=vec3((r.x>0.?c.x-p.x:-p.x)/r.x,(r.y>0.?c.y-p.y:-p.y)/r.y,D/r.z); float k=min(t.x,min(t.y,t.z)); vec3 h=vec3(p,0.)+r*k; float l; if(k==t.z){ float f=step(h.y,c.y*(.25+.3*fract(id*7.3)))*step(abs(h.x/c.x-fract(id*3.7)),.22); l=.8-.6*f+.25*step(abs(h.x/c.x-fract(id*5.1)),.1)*step(.5,h.y/c.y); } else if(k==t.y) l=r.y>0.?1.5*(1.-h.z/D*.5):.28; else l=.5+.25*(1.-h.z/D); return tint*l*(1.15-.5*h.z/D); }
      vec3 shopIn(vec2 p,vec2 c,vec3 r,float id,vec3 tint){ float D=3.2; r.xy+=vec2(1e-4)*(step(0.,r.xy)*2.-1.); vec3 t=vec3((r.x>0.?c.x-p.x:-p.x)/r.x,(r.y>0.?c.y-p.y:-p.y)/r.y,D/r.z); float k=min(t.x,min(t.y,t.z)); vec3 h=vec3(p,0.)+r*k; vec3 o; if(k==t.y) o=r.y>0.?tint*(.35+3.2*step(abs(fract(h.x*.6)-.5),.07)*step(.4,h.z)):tint*.16; else { vec2 q=k==t.z?h.xy:h.zy; vec2 g=q/vec2(.34,.62),i=floor(g),f=fract(g); float a=h21(i+id*37.); vec3 it=.5+.5*cos(6.28*(vec3(0.,.33,.67)+a)); float hh=.35+.5*fract(a*7.); o=tint*.22; if(q.y<3.1&&q.y>.3){ o=mix(o,it*(.35+.5*a),step(.12,f.x)*step(f.x,.88)*step(.1,f.y)*step(f.y,hh+.1)*step(.18,a)); o=mix(o,tint*.75,step(f.y,.08)); } o*=.6+.5*h.y/c.y; } float px=c.x*fract(id*5.7), py=.55+.3*fract(id*9.); vec2 pr=p+r.xy*(1.2/r.z)-vec2(px,0.); float per=step(length((pr-vec2(0.,1.62))*vec2(1.,.85)),.13)+step(abs(pr.x),.24)*step(pr.y,1.48)*step(0.,pr.y); o*=1.-.93*min(1.,per)*step(.45,fract(id*13.)); return o; }`)
      .replace('#include <map_fragment>', `
      vec3 an=abs(vN0); fEmit=vec3(0.); fWin=0.; fMet=0.; float n1=texture2D(uNoise,vL.xz*.011+vL.yx*vec2(.013,.02)+vS.xx).r, n2=texture2D(uNoise,(vL.xy+vL.zz)*.16).g;
      vec3 wall=mix(vec3(.10,.095,.10),vec3(.20,.13,.10),step(.55,fract(vS.x*7.)))*(.55+.9*n1)*(.75+.5*n2);
      if(an.y<.5){
        vec2 uv=an.x>.5?vec2(vL.z+vDm.z*.5,vL.y):vec2(vL.x+vDm.x*.5,vL.y); float W0=an.x>.5?vDm.z:vDm.x; vec3 r=an.x>.5?vec3(vR0.z,vR0.y,-vR0.x*vN0.x):vec3(vR0.x,vR0.y,-vR0.z*vN0.z); r.z=max(r.z,.02);
        float st=floor(vS.z*4.); vec2 cs=st<1.?vec2(2.7,3.5):st<2.?vec2(5.2,3.4):st<3.?vec2(1.75,3.7):vec2(3.4,3.9); cs.x=W0/max(1.,floor(W0/cs.x));
        vec2 fr=st<1.?vec2(.22,.24):st<2.?vec2(.03,.27):st<3.?vec2(.06,.04):vec2(.16,.12); float shop=step(uv.y,4.6)*step(5.,vDm.y); if(shop>.5){ cs=vec2(W0/max(1.,floor(W0/5.)),4.6); fr=vec2(.07,.14); }
        vec2 q=uv/cs, id=floor(q), f=fract(q), w=fwidth(q)*.8+1e-4; vec2 e=smoothstep(fr-w,fr+w,f)*(1.-smoothstep(1.-fr-w,1.-fr+w,f)); float win=e.x*e.y; float far=clamp(max(w.x,w.y)*1.6-.25,0.,1.);
        win=mix(win,(1.-2.*fr.x)*(1.-2.*fr.y),far)*step(uv.y,vDm.y-.6); fWin=win;
        float a=h21(id+vS.x*91.+an.x*17.), fl=h21(vec2(id.y,vS.x*37.)); float on=step(1.-vS.y*(.55+.9*step(.7,fl)),a); if(shop>.5) on=step(.25,a);
        vec3 warm=mix(vec3(1.,.56,.22),vec3(1.,.8,.5),fract(a*13.)), cool=vec3(.45,.75,1.); vec3 tint=mix(warm,cool,step(.80,fract(a*29.+vS.w))); if(shop>.5) tint=mix(tint,.6+.6*cos(6.28*(vec3(0.,.33,.67)+fract(a*5.+vS.w))),.45)*1.8;
        vec3 inr=far<.95?(shop>.5?shopIn(f*cs,cs,r,a,tint):room(f*cs,cs,r,a,tint)):tint*(shop>.5?.32:.6); inr=mix(inr,tint*(shop>.5?.32:.55),far); float bl=step(1.-fract(a*17.)*.6,f.y)*step(.5,fract(a*41.)); inr*=1.-.6*bl*(1.-far);
        float mull=1.-(1.-far)*(1.-smoothstep(.0,.02+w.x,abs(f.x-.5)))*(st<2.?1.:0.); fEmit=inr*win*on*mull*(shop>.5?1.25:.95)*(.55+.9*fract(a*53.));
        wall*=1.-.45*smoothstep(1.,0.,uv.y/6.); float band=smoothstep(.93,.95,f.y)*(1.-far); wall*=1.-.35*band; if(st>1.5&&st<2.5) wall*=.45;
        wall=mix(wall,vec3(.012,.016,.022),win*mull);
        fEmit+=wall*vec3(1.,.5,.28)*1.6*exp(-uv.y*.10)*(.6+.8*n1); fEmit+=wall*.6*(.6+.6*cos(6.28*(vec3(0.,.35,.65)+vS.w+uv.y*.012)))*exp(-uv.y*.045);
      } else wall*=.35;
      diffuseColor.rgb=wall;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.72+.25*n2,.06,fWin);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=0.;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=fEmit;');
  };
  return m;
}

export function roadUniforms() { return { uMirror: { value: new THREE.Matrix4() }, uRefl: { value: null }, uHeadP: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uHeadD: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0, 0, 1)) }, uWet: { value: 1 } }; }
function roadMaterial(ru, arena = false) {
  const m = new THREE.MeshStandardMaterial({ color: '#fff', roughness: .8, metalness: 0, envMapIntensity: 0 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, ru, { uNoise: U.noise, uT: U.time });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRd; varying vec3 vW; varying vec4 vRf; uniform mat4 uMirror;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRd=uv; vW=(modelMatrix*vec4(position,1.)).xyz; vRf=uMirror*vec4(vW,1.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vRd; varying vec3 vW; varying vec4 vRf; uniform sampler2D uNoise,uRefl; uniform float uT,uWet; uniform vec4 uHeadP[4]; uniform vec3 uHeadD[4]; float pud,rn; vec2 bump; vec3 alb;
      float ln(float x,float w){ float a=fwidth(x); return 1.-smoothstep(w-a,w+a,abs(x)); }
      vec2 ripple(vec2 p,float t){ vec2 g=floor(p),f=fract(p)-.5,o=vec2(0.); float h=fract(sin(dot(g,vec2(41.3,289.1)))*43758.5); float k=fract(t+h); f+=vec2(h-.5,fract(h*7.)-.5)*.5; float d=length(f); float w=sin((d-k*.45)*60.)*smoothstep(.09,.0,abs(d-k*.45))*(1.-k); return f/(d+.001)*w; }`)
      .replace('#include <map_fragment>', `
      vec4 nA=texture2D(uNoise,vW.xz*.021), nB=texture2D(uNoise,vW.xz*.23), nC=texture2D(uNoise,vW.xz*1.3); ${arena ? 'vec2 aq=vW.xz-vec2(3000.,0.), sg=(fract(aq/52.+.5)-.5)*52., sd=abs(sg); bool vx=sd.x<sd.y; float s0=vx?aq.y:aq.x, la=vx?sg.x:sg.y, al=min(sd.x,sd.y), ft=max(sd.x,sd.y);' : 'float s0=vRd.x, la=vRd.y, al=abs(la);'} float tun=step(${TUNNEL[0]}.,s0)*step(s0,${TUNNEL[1]}.); float wet=uWet*(1.-.75*tun);
      pud=smoothstep(.52,.70,nA.r+.10*(nB.r-.5)+.10*smoothstep(5.,9.,al))*wet; float walk=step(${arena ? '7.7' : '9.6'},al);
      alb=vec3(.030,.031,.036)*(.55+.9*nC.g)*(.7+.6*nB.r); float patchy=step(.6,texture2D(uNoise,vec2(la*.02,s0*.004)).r); alb*=1.-.3*patchy; alb*=1.-.28*(1.-smoothstep(.3,.9,abs(abs(mod(la+6.,6.)-3.)-1.1)));
      float wear=smoothstep(.25,.5,nB.r*.6+nC.g*.5); ${arena ? 'float mk=(ln(la,.08)*step(fract(s0/7.),.5)+ln(al-7.3,.07))*step(12.,ft)+step(8.6,ft)*step(ft,11.4)*step(al,7.)*step(.5,fract(la/1.5)); vec3 mc=vec3(.55);' : `float mk=ln(al-8.45,.09)+ln(la,.07)*step(fract(s0/12.),.5)*0.+(ln(al-3.,.075))*step(fract(s0/10.),.45); vec3 mc=vec3(.55); 
      float cw=0.; for(int i=0;i<4;i++){ float c0=float(i)*${(T.LEN / 4).toFixed(2)}+38.; cw+=step(abs(s0-c0),2.)*step(al,8.2)*step(.5,fract(la/1.6)); } mk=max(mk,cw);`}
      if(${arena ? 'false' : 's0<4.&&al<8.8'}){ float ck=mod(floor(s0)+floor(la+40.),2.); alb=mix(alb,vec3(.6),ck*wear); }
      alb=mix(alb,mc,clamp(mk,0.,1.)*wear*.75); if(walk>.5){ vec2 tl=fract(vW.xz*.6); alb=vec3(.05)*(.5+nB.r)*(1.-.5*step(.95,max(tl.x,tl.y))); }
      alb*=mix(1.,.45,pud); diffuseColor.rgb=alb;
      vec2 rp=(ripple(vW.xz*1.7,uT*1.5)+ripple(vW.xz*2.6+9.,uT*1.9+.4))*(1.-tun); float dc=length(cameraPosition-vW); bump=(nC.ba-.5)*mix(.55,.02,pud)+(nB.ba-.5)*mix(.25,.05,pud)+rp*.10*pud*smoothstep(26.,6.,dc); bump*=1./(1.+dc*.05);`)
      .replace('#include <roughnessmap_fragment>', 'rn=mix(mix(.62,.34,wet)+.2*(nB.g-.5),.05,pud); float roughnessFactor=rn;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(normalize(vec3(bump.x,1.,bump.y)),0.)).xyz);')
      .replace('#include <opaque_fragment>', `
      vec3 Vw=normalize(cameraPosition-vW); float cosV=clamp(Vw.y,0.,1.); vec2 ru2=vRf.xy/vRf.w+bump*vec2(.16,.22)*(1.-.4*pud); float lod=clamp(rn*7.,0.,4.5); vec3 rf=vec3(0.); float ws=0.;
      for(int i=-3;i<=3;i++){ float fi=float(i); float w0=exp(-fi*fi*.18); rf+=clamp(textureLod(uRefl,ru2+vec2(0.,fi*.028*rn),lod).rgb,vec3(0.),vec3(9.))*w0; ws+=w0; } rf/=ws;
      float F=mix(.10,.05,pud)+(mix(.55,.95,pud))*pow(1.-cosV,mix(3.2,2.3,pud)); outgoingLight+=rf*F*(1.-.6*walk)*mix(.35,1.,wet);
      ${arena ? 'vec3 pool=vec3(0.); vec2 lg=floor((vW.xz-vec2(3000.,0.))/26.); for(int i=0;i<2;i++) for(int j=0;j<2;j++){ vec2 g=lg+vec2(float(i),float(j)); if(mod(g.x,2.)+mod(g.y,2.)<1.5){ vec2 d=vW.xz-vec2(3000.,0.)-g*26.; float q=dot(d,d); pool+=vec3(1.,.62,.30)*(3.*exp(-q/48.)+.8*exp(-q/200.)); } }' : `vec3 pool=vec3(0.); float k0=floor(s0/${LAMP.toFixed(4)}); for(int i=-1;i<=2;i++){ float k=k0+float(i); float sd=mod(k,2.)<.5?1.:-1.; vec2 d=vec2(s0-(k+.0)*${LAMP.toFixed(4)},la-sd*6.6); float q=dot(d*vec2(1.,1.15),d*vec2(1.,1.15)); pool+=vec3(1.,.62,.30)*(3.4*exp(-q/60.)+1.1*exp(-q/260.)); } `} pool*=1.-tun; pool+=tun*vec3(1.,.72,.42)*2.6;
      float hu=${arena ? 'texture2D(uNoise,(vW.xz-vec2(3000.,0.))*.0037).r*4.' : 'texture2D(uNoise,vec2(s0*.0023,.3+sign(la)*.2)).r*3.'}; vec3 wash=(.5+.5*cos(6.28*(vec3(0.,.33,.62)+hu)))*(.5+smoothstep(2.,10.,al)*1.3)*(1.-tun); 
      vec3 hd=vec3(0.); for(int i=0;i<4;i++){ vec3 d=vW-uHeadP[i].xyz; float l=length(d.xz)+.01; float c=dot(d.xz/l,uHeadD[i].xz); hd+=uHeadP[i].w*vec3(1.,.93,.8)*smoothstep(.93,.995,c)*smoothstep(.5,5.,l)*22./(18.+l*l*.09); }
      outgoingLight+=alb*(pool*2.5+wash*1.7+hd*2.6);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'road' + arena; return m;
}

function roadGeo(half) {
  const n = 1450, g = new THREE.BufferGeometry(), pos = [], uv = [], nor = [], idx = [], L = [-half, -9.4, -4.5, 0, 4.5, 9.4, half], f = {};
  for (let i = 0; i <= n; i++) { const s = T.LEN * i / n; for (const l of L) { T.at(s, l, f); pos.push(f.x, 0, f.z); uv.push(s, l); nor.push(0, 1, 0); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < 6; j++) { const a = i * 7 + j, b = a + 1, c = a + 7, d = c + 1; idx.push(a, b, c, b, d, c); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}

const coneMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { fogD: U.fogD }, vertexShader: 'varying float vY,vD; varying vec3 vNv,vP; void main(){ vY=position.y/8.8; vec4 m=modelViewMatrix*instanceMatrix*vec4(position,1.); vP=m.xyz; vD=length(m.xyz); vNv=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normal); gl_Position=projectionMatrix*m; }', fragmentShader: 'varying float vY,vD; varying vec3 vNv,vP; uniform float fogD; void main(){ float e=abs(dot(normalize(vP),normalize(vNv))); gl_FragColor=vec4(vec3(1.,.62,.32)*.10*e*e*vY*vY*exp(-vD*vD*fogD*fogD)*smoothstep(2.,9.,vD),1.); }' });
let ATLAS; const atlasOf = () => ATLAS ||= makeAtlas();
const unit = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), cyl = (r1, r2, h, y, seg = 20) => new THREE.CylinderGeometry(r1, r2, h, seg).translate(0, y, 0);
function makeBlocks(clear, add) {
  // --- 건물 ---
  const placed = [], bodies = [], trims = [], units = [], tanks = [], ants = [], fires = [], Qd = new Quads(), boxes = [];
  const sat = (a, b) => { for (const o of [a, b]) for (const ax of [[Math.cos(o.yaw), -Math.sin(o.yaw)], [Math.sin(o.yaw), Math.cos(o.yaw)]]) { const pr = k => k.hx * Math.abs(Math.cos(k.yaw) * ax[0] - Math.sin(k.yaw) * ax[1]) + k.hz * Math.abs(Math.sin(k.yaw) * ax[0] + Math.cos(k.yaw) * ax[1]); if (Math.abs((a.x - b.x) * ax[0] + (a.z - b.z) * ax[1]) > pr(a) + pr(b)) return false; } return true; };
  function place(x, z, yaw, w, d, h, front) {
    const o = { x, z, yaw, hx: w / 2 + .4, hz: d / 2 + .4 }, c = Math.cos(yaw), sn = Math.sin(yaw); const L = (lx, lz) => [x + lx * c + lz * sn, z - lx * sn + lz * c];
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1], [1, 0], [-1, 0], [.5, 1], [-.5, 1]]) { const p = L(a * w / 2, b * d / 2); if (!clear(p[0], p[1])) return false; }
    if (placed.some(p => sat(p, o))) return false; placed.push(o);
    const seed = [R(), rr(.12, .5), R(), R()]; let y = 0, bw = w, bd = d, left = h; const tiers = h > 55 ? 2 + (R() * 2 | 0) : 1;
    for (let k = 0; k < tiers; k++) {
      const bh = k === tiers - 1 ? left : left * rr(.4, .65); bodies.push({ m: mtx(x, y, z, yaw, bw, bh, bd), dim: [bw, bh, bd], seed });
      const box = (lx, ly, lz, sx, sy, sz, arr = trims) => { const p = L(lx, lz); arr.push(mtx(p[0], ly, p[1], yaw, sx, sy, sz)); };
      box(0, y + bh, 0, bw + .5, .7, bd + .5); box(0, y + bh - 1.4, 0, bw + .25, .25, bd + .25); if (k === 0) box(0, 4.6, 0, bw + .7, .45, bd + .9);
      if (seed[2] < .5 || seed[2] > .75) for (let q = 0; q <= Math.round(bw / 6); q++) box(-bw / 2 + bw * q / Math.round(bw / 6), y + 4.6 * (k === 0), bd / 2, .45, bh - 4.6 * (k === 0), .5);
      if (seed[2] < .25) for (let fy = y + 14; fy < y + bh - 5; fy += 14) box(0, fy, 0, bw + .35, .35, bd + .35);
      y += bh; left -= bh; bw *= rr(.62, .85); bd *= rr(.62, .85);
    }
    for (let k = 0; k < 4; k++) { const p = L(rr(-.32, .32) * bw, rr(-.32, .32) * bd); units.push(mtx(p[0], y + .6, p[1], yaw, rr(1, 3), rr(.8, 2.2), rr(1, 3))); }
    if (R() < .4) { const p = L(rr(-.2, .2) * bw, rr(-.2, .2) * bd); tanks.push(mtx(p[0], y + .7, p[1], yaw, 1, 1, 1)); }
    if (h > 60 || R() < .25) { const p = L(0, 0); ants.push(mtx(p[0], y, p[1], yaw, 1, h > 60 ? 1.5 : .6, 1)); }
    if (front) {
      const fw = new THREE.Vector3(sn, 0, c), rt = new THREE.Vector3(c, 0, -sn), up = new THREE.Vector3(0, 1, 0), P = (lx, ly, lz) => { const p = L(lx, lz); return new THREE.Vector3(p[0], ly, p[1]); };
      if (R() < .85) { const hh = rr(5.5, 9.5), ww = hh / 4, e = pick([-1, 1]) * (w / 2 - rr(.8, 3)), cy = Math.min(h - 1, rr(6, 9) + hh / 2), o = d / 2 + ww / 2 + .5, uv = uvV(R() * 32 | 0), I = rr(1.7, 2.8), fl = R() < .14 ? R() : 0; const col = new THREE.Color(I, I, I);
        Qd.add(P(e + .16, cy, o), fw.clone().multiplyScalar(-ww), up.clone().multiplyScalar(hh), uv, col, fl); Qd.add(P(e - .16, cy, o), fw.clone().multiplyScalar(ww), up.clone().multiplyScalar(hh), uv, col, fl); const p = L(e, o); boxes.push(mtx(p[0], cy - hh / 2 - .1, p[1], yaw, .3, hh + .2, ww + .15)); }
      if (R() < .8) { const ww = Math.min(w * .75, rr(6, 11)), hh = ww * .4, i = R() * 16 | 0, I = rr(1.4, 2.4), p = P(rr(-.1, .1) * w, 5.6 + hh / 2, d / 2 + .42); Qd.add(p, rt.clone().multiplyScalar(ww), up.clone().multiplyScalar(hh), uvH(i), new THREE.Color(I, I, I), R() < .1 ? R() : 0); const b = L(0, 0); boxes.push(mtx(p.x - fw.x * .2, 5.5, p.z - fw.z * .2, yaw, ww + .2, hh + .2, .3)); }
      if (h > 24 && R() < .32) { const p = L(rr(-.25, .25) * w, d / 2); fires.push(mtx(p[0], 8.4, p[1], yaw, 1, 1, 1)); }
      if (h > 45 && R() < .3) { const ww = w * .8, hh = ww * .4, I = 1.7; Qd.add(P(0, Math.min(h * .45, 34), d / 2 + .5), rt.clone().multiplyScalar(ww), up.clone().multiplyScalar(hh), uvH(R() * 20 | 0), new THREE.Color(I, I, I), 0); }
    }
    return true;
  }
  function flush() {
  const inst = (g, m, arr) => { const o = new THREE.InstancedMesh(g, m, arr.length); arr.forEach((k, i) => o.setMatrixAt(i, k)); o.frustumCulled = false; return add(o); };
  const bg = unit.clone(); bg.setAttribute('aDim', new THREE.InstancedBufferAttribute(new Float32Array(bodies.flatMap(b => b.dim)), 3)); bg.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(bodies.flatMap(b => b.seed)), 4)); inst(bg, facadeMaterial(), bodies.map(b => b.m));
  const conc = grimy(new THREE.MeshStandardMaterial({ color: '#3a3638', roughness: .85, envMapIntensity: .5 }), .12, .3), steel = grimy(new THREE.MeshStandardMaterial({ color: '#4a4c55', roughness: .45, metalness: .9 }), .4, .4), dark = grimy(new THREE.MeshStandardMaterial({ color: '#101016', roughness: .5, metalness: .7 }), .6, .3);
  inst(unit, conc, trims); inst(unit, steel, units); inst(unit, dark, boxes);
  inst(mergeGeometries([cyl(1.5, 1.5, 3, 4.2, 28), new THREE.ConeGeometry(1.75, 1.2, 28).translate(0, 6.3, 0), ...[2.9, 3.6, 4.4, 5.2].map(y => cyl(1.55, 1.55, .09, y, 28)), ...[[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([a, b]) => new THREE.CylinderGeometry(.08, .08, 2.8, 8).translate(a, 1.4, b)), cyl(1.6, 1.6, .12, 2.7, 28)]), grimy(new THREE.MeshStandardMaterial({ color: '#4c2f20', roughness: .8 }), .5, .5), tanks);
  inst(mergeGeometries([cyl(.06, .14, 12, 6, 10), ...[3, 5, 7, 9].map((y, i) => new THREE.BoxGeometry(2.4 - i * .4, .06, .06).translate(0, y, 0)), ...[4, 8].map(y => new THREE.CylinderGeometry(.5, .5, .15, 18).rotateX(1.3).translate(.5, y, 0))]), steel, ants);
  const redTop = inst(new THREE.SphereGeometry(.45, 10, 8).translate(0, 12.2, 0), glow(hdr('#ff1020', 7)), ants);
  { // 비상계단
    const b = [], bar = (w, h, d, x, y, z, rx = 0) => b.push(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z)); for (let k = 0; k < 4; k++) { const y = k * 3.5; bar(4, .08, 1.2, 0, y, .7); for (let q = 0; q <= 12; q++) bar(.04, 1, .04, -2 + q / 3, y + .5, 1.28); bar(4, .05, .05, 0, y + 1, 1.28); if (k < 3) for (let q = 0; q < 12; q++) bar(.28, .04, .5, (k % 2 ? 1 : -1) * (1.6 - q * .28), y + .29 * (q + 1), .75); } inst(mergeGeometries(b), dark, fires);
  }
    return { conc, steel, dark, inst, redTop };
  }
  return { place, placed, Qd, bodies, trims, flush };
}

export function buildCity(scene) {
  const ru = roadUniforms(), root = new THREE.Group(); scene.add(root); const noMirror = o => { o.layers.set(1); return o; }, add = o => { root.add(o); return o; };
  const share = o => { scene.add(o); return o; };
  const road = add(noMirror(new THREE.Mesh(roadGeo(15.5), roadMaterial(ru)))); road.material.side = THREE.DoubleSide; road.receiveShadow = true; road.frustumCulled = false;
  const ground = add(noMirror(new THREE.Mesh(new THREE.CircleGeometry(1500, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#0b0b10', roughness: .5, envMapIntensity: .3 })))); ground.position.y = -.06;
  const { place, placed, Qd, bodies, trims, flush } = makeBlocks((x, z) => T.roadDist(x, z) >= 13.3, add), RAILS = [{ x: 0, z: 88, yaw: 0, hx: 760, hz: 5 }, { x: -262, z: 0, yaw: Math.PI / 2, hx: 760, hz: 5 }]; placed.push(...RAILS);
  const f = {};
  for (const [off, hA, hB, wA, wB, st] of [[14, 16, 52, 13, 24, 1], [40, 40, 105, 18, 32, 2], [78, 70, 170, 24, 38, 3]]) for (const side of [-1, 1]) for (let s = 0; s < T.LEN - 10;) { const w = rr(wA, wB), d = rr(14, 22); T.at(s + w / 2, side * (off + d / 2), f); const yaw = Math.atan2(-side * -f.tz, -side * f.tx); s += place(f.x, f.z, yaw, w, d, rr(hA, hB) * (R() < .15 ? 1.5 : 1), st === 1) ? w + rr(.5, st * 5) : 5; }
  for (let gx = -760; gx <= 700; gx += 52) for (let gz = -620; gz <= 760; gz += 52) place(gx + rr(-8, 8), gz + rr(-8, 8), pick([0, Math.PI / 2]), rr(24, 40), rr(24, 40), rr(50, 190) * (Math.hypot(gx, gz) > 480 ? 1.3 : 1), false);
  const { conc, steel, dark, inst, redTop } = flush();
  // 간판
  const atlas = atlasOf(), up = new THREE.Vector3(0, 1, 0);
  const gantry = [], truss = []; [[330, 17], [820, 16], [1180, 16], [1620, 19], [2150, 18], [2720, 17]].forEach(([s, i]) => { T.at(s, 0, f); const o = new THREE.Vector3(f.x - f.tx * .5, 8.6, f.z - f.tz * .5), rt = new THREE.Vector3(-f.tz, 0, f.tx); Qd.add(o, rt.clone().multiplyScalar(9), up.clone().multiplyScalar(3.6), uvH(i), new THREE.Color(2, 2, 2), 0); gantry.push(mtx(f.x, 0, f.z, f.yaw, 1, 1, 1)); });
  { const b = [], bx = (w, h, d, x, y, z, r = 0) => b.push(new THREE.BoxGeometry(w, h, d).rotateZ(r).translate(x, y, z)); for (const x of [-10.6, 10.6]) { bx(.4, 11, .4, x, 5.5, 0); bx(1, .5, 1, x, .25, 0); } for (const y of [6.4, 10.8]) for (const z of [0, .7]) bx(21.4, .16, .16, 0, y, z); for (let k = 0; k < 14; k++) bx(4.6, .09, .09, -9.9 + k * 1.52, 8.6, .35, k % 2 ? 1.25 : -1.25); inst(mergeGeometries(b), steel, gantry); }
  add(new THREE.Mesh(Qd.geo(), signMat(atlas))).frustumCulled = false;
  // 출발 아치
  { T.at(1, 0, f); const g = new THREE.Group(); g.position.set(f.x, 0, f.z); g.rotation.y = f.yaw; const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#0a0306'; x.fillRect(0, 0, 1024, 128); for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) { x.fillStyle = '#bbb'; x.fillRect(i * 32 - 0, j * 32, 32, 32); x.fillRect(768 + i * 32, j * 32, 32, 32); } x.font = '96px "Black Han Sans",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ff3b30'; x.fillText('하드보일드', 512, 70);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(3, 3, 3) }); const p = new THREE.Mesh(new THREE.PlaneGeometry(20, 2.5), m); p.rotation.y = Math.PI; p.position.set(0, 7.4, -.45); g.add(p); const b = mergeGeometries([-10.3, 10.3].map(x => new THREE.BoxGeometry(.9, 9, .9).translate(x, 4.5, 0)).concat(new THREE.BoxGeometry(21.5, 3, .8).translate(0, 7.4, 0))); g.add(new THREE.Mesh(b, dark)); for (const x of [-9.8, 9.8]) { const n = new THREE.Mesh(new THREE.BoxGeometry(.12, 8, .12), glow(hdr('#ff2a2a', 6))); n.position.set(x, 4, -.5); g.add(n); } add(g); }
  // --- 도로 시설 ---
  const L2 = T.LEN; for (const sd of [-1, 1]) { const q = [[9.35, 0], [9.42, .32], [9.62, .5], [9.7, 1.0], [9.95, 1.0], [10.05, .5], [10.3, 0]].map(([l, y]) => [l * sd, y]); const g = sweep(q, 0, L2, 2.5); add(new THREE.Mesh(g, grimy(new THREE.MeshStandardMaterial({ color: '#5a5450', roughness: .6, side: THREE.DoubleSide }), .3, .5))).frustumCulled = false;
    add(new THREE.Mesh(sweep([[9.6 * sd, 1.0], [9.6 * sd, 1.1], [9.75 * sd, 1.1]], 0, L2, 2.5), glow(hdr(sd > 0 ? '#ff2348' : '#18a8ff', 3.6)))).frustumCulled = false; }
  { const arr = [], heads = [], cones = []; for (let k = 0; k < LAMPN; k++) { const s = k * LAMP; if (s > TUNNEL[0] - 8 && s < TUNNEL[1] + 8) continue; const sd = k % 2 ? -1 : 1; T.at(s, sd * 11, f); const m = mtx(f.x, 0, f.z, Math.atan2(-sd * -f.tz, -sd * f.tx), 1, 1, 1); arr.push(m); }
    const pole = mergeGeometries([cyl(.09, .15, 8.2, 4.1, 16), cyl(.26, .32, .6, .3, 16), new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 8, 0], [0, 8.8, .5], [0, 9.05, 1.8], [0, 8.95, 4.2]].map(p => new THREE.Vector3(...p))), 24, .075, 10), new THREE.BoxGeometry(.42, .16, 1.2).translate(0, 8.95, 4.4)].map(g => g.index ? g.toNonIndexed() : g)); inst(pole, dark, arr); inst(new THREE.BoxGeometry(.32, .05, 1).translate(0, 8.85, 4.4), glow(hdr('#ffb060', 11)), arr);
    const cm = coneMat(); noMirror(inst(new THREE.ConeGeometry(4.6, 8.8, 28, 1, true).translate(0, 4.4, 4.4), cm, arr)); }
  // 터널
  { const arc = (r, n = 26) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * i / n; return [Math.cos(a) * r, Math.sin(a) * r * .72 + .6]; }); const tm = grimy(new THREE.MeshStandardMaterial({ color: '#6b5b4a', roughness: .35, side: THREE.DoubleSide, emissive: '#3a200c', emissiveIntensity: 1.1 }), .15, .5); add(new THREE.Mesh(sweep(arc(10.9), TUNNEL[0], TUNNEL[1], 4), tm)).frustumCulled = false;
    const ribs = []; for (let s = TUNNEL[0]; s <= TUNNEL[1]; s += 12) { T.at(s, 0, f); ribs.push(mtx(f.x, 0, f.z, f.yaw, 1, 1, 1)); } const rib = new THREE.TorusGeometry(10.8, .28, 10, 40, Math.PI).scale(1, .72, 1).translate(0, .6, 0); inst(rib, steel, ribs); inst(new THREE.TorusGeometry(11.2, .9, 12, 48, Math.PI).scale(1, .74, 1).translate(0, .6, 0), conc, [ribs[0], ribs.at(-1)]); inst(new THREE.TorusGeometry(10.1, .08, 8, 48, Math.PI).scale(1, .74, 1).translate(0, .6, -.7), glow(hdr('#ff7a1a', 6)), [ribs[0], ribs[Math.floor(ribs.length / 2)], ribs.at(-1)]);
    for (const [l, y, c] of [[5.4, 7.35, '#ffc070'], [-5.4, 7.35, '#ffc070']]) { const p = []; for (let s = TUNNEL[0] + 3; s < TUNNEL[1]; s += 8) { T.at(s, l, f); p.push(mtx(f.x, y, f.z, f.yaw, .35, .08, 4.4)); } inst(unit, glow(hdr(c, 8)), p); } }
  // 고가 철도와 야간열차
  const trains = []; for (const r of RAILS) { const g = new THREE.Group(); g.position.set(r.x, 0, r.z); g.rotation.y = r.yaw; const b = [new THREE.BoxGeometry(1500, 1.2, 7).translate(0, 16, 0), new THREE.BoxGeometry(1500, .9, .3).translate(0, 17, 3.4), new THREE.BoxGeometry(1500, .9, .3).translate(0, 17, -3.4)]; for (let x = -740; x < 740; x += 30) { const wx = r.x + x * Math.cos(r.yaw), wz = r.z - x * Math.sin(r.yaw); if (T.roadDist(wx, wz) > 15) b.push(new THREE.BoxGeometry(1.8, 15.6, 2.4).translate(x, 7.8, 0), new THREE.BoxGeometry(2.2, 1.4, 6.4).translate(x, 14.8, 0)); } g.add(new THREE.Mesh(mergeGeometries(b), conc)); for (const z of [-3.6, 3.6]) { const n = new THREE.Mesh(new THREE.BoxGeometry(1500, .1, .08).translate(0, 15.6, z), glow(hdr('#a04bff', 2.6))); g.add(n); }
    const tr = new THREE.Group(), cars = [], win = []; for (let c = 0; c < 7; c++) { cars.push(new THREE.BoxGeometry(19, 3.4, 3).translate(c * 20, 18.6, 0)); for (let q = 0; q < 8; q++) win.push(new THREE.BoxGeometry(1.7, 1.1, 3.06).translate(c * 20 - 8 + q * 2.3, 19, 0)); } tr.add(new THREE.Mesh(mergeGeometries(cars), steel), new THREE.Mesh(mergeGeometries(win), glow(hdr('#ffd08a', 3)))); g.add(tr); trains.push(tr); add(g); }
  // 점프대와 부스트 발판
  const arrow = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d'); x.strokeStyle = '#fff'; x.lineWidth = 22; x.lineJoin = 'miter'; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(12, 68 + i * 64); x.lineTo(64, 20 + i * 64); x.lineTo(116, 68 + i * 64); x.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping; return t; })();
  const padMat = c => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, blending: THREE.AdditiveBlending, uniforms: { map: { value: arrow }, time: U.time, col: { value: c } }, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform sampler2D map; uniform float time; uniform vec3 col; varying vec2 vU; void main(){ float a=texture2D(map,vec2(vU.x,vU.y-time*1.6)).a; float e=step(.94,abs(vU.x*2.-1.)); gl_FragColor=vec4(col*(a+e+.06),1.); }' });
  const pm = padMat(hdr('#28e0ff', 1.5)), rm = padMat(hdr('#ff9a1a', 1.5)); for (const p of PADS) { T.at(p.s, p.lat, f); const m = noMirror(new THREE.Mesh(new THREE.PlaneGeometry(3.6, 9).rotateX(-Math.PI / 2).rotateY(Math.PI), pm)); m.position.set(f.x, .03, f.z); m.rotation.y = f.yaw; add(m); }
  for (const r of RAMPS) { T.at(r.s, r.lat, f); const g = new THREE.Group(); g.position.set(f.x, 0, f.z); g.rotation.y = f.yaw; const sh = new THREE.Shape([[0, 0], [r.l, 0], [r.l, r.h]].map(p => new THREE.Vector2(...p))); const b = new THREE.ExtrudeGeometry(sh, { depth: r.w, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(r.w / 2, 0, 0); g.add(new THREE.Mesh(b, steel)); const a = Math.atan2(r.h, r.l), pl = new THREE.Mesh(new THREE.PlaneGeometry(r.w - .3, r.l).rotateX(-Math.PI / 2).rotateY(Math.PI).rotateX(-a), rm); pl.position.set(0, r.h / 2 + .04, r.l / 2); g.add(pl); add(g); }
  // 하늘
  const sky = share(new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: U.time, n: U.noise }, vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }', fragmentShader: `varying vec3 d; uniform float t; uniform sampler2D n; void main(){ vec3 v=normalize(d); float h=max(v.y,0.); vec3 c=mix(vec3(.050,.038,.075),vec3(.006,.008,.022),pow(h,.45)); c+=vec3(.16,.045,.05)*exp(-h*7.)+vec3(.02,.05,.09)*exp(-h*4.)*(.5+.5*v.x);
    vec2 p=v.xz/(h+.18); float k=texture2D(n,p*.09+t*.0025).r*.65+texture2D(n,p*.21-t*.004).r*.35; k=smoothstep(.42,.75,k); vec3 M=normalize(vec3(.72,.34,-.2)); float md=dot(v,M); float moon=smoothstep(.9972,.9977,md); vec3 mc=vec3(1.,.86,.66)*(.75+.5*texture2D(n,(v.xy-M.xy)*6.).r); c+=mc*moon*2.6*(1.-k*.75); c+=vec3(.30,.20,.14)*pow(max(md,0.),90.)*1.2; c=mix(c,c*.4+vec3(.045,.028,.05)*(1.-h)+vec3(.10,.07,.05)*pow(max(md,0.),20.),k*.8); gl_FragColor=vec4(c,1.); }` }))); sky.renderOrder = -10; sky.frustumCulled = false;
  // 비
  const RN = 5200, rp = new Float32Array(RN * 6), re = new Float32Array(RN * 2); for (let i = 0; i < RN; i++) { const a = [Math.random(), Math.random(), Math.random()]; rp.set(a, i * 6); rp.set(a, i * 6 + 3); re[i * 2 + 1] = 1; }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('e', new THREE.BufferAttribute(re, 1));
  const rain = share(noMirror(new THREE.LineSegments(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: U.time, vel: { value: new THREE.Vector3() }, amt: { value: 1 } }, vertexShader: 'attribute float e; uniform float time; uniform vec3 vel; varying float a; void main(){ vec3 B=vec3(44.,20.,44.); vec3 rv=vec3(1.5,-24.,.8); vec3 p=mod(position*B+rv*time-cameraPosition,B)-B*.5; float d=length(p); p+=cameraPosition+e*(rv-vel*.55)*.026; a=(1.-e)*smoothstep(22.,8.,d)*smoothstep(1.,3.5,d); if(p.y<0.) a=0.; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }', fragmentShader: 'uniform float amt; varying float a; void main(){ gl_FragColor=vec4(vec3(.55,.62,.75)*a*.42*amt,1.); }' })))); rain.frustumCulled = false;
  return { root, ru, rain, sky, trains, stats: { buildings: bodies.length, trims: trims.length }, update(t) { trains.forEach((k, i) => { k.position.x = ((t * (i ? 38 : -44)) % 1300 + 1300) % 1300 - 700; }); redTop.visible = t % 1.6 < .9; } };
}
export const lampPos = (k, out = {}) => { const s = ((k % LAMPN) + LAMPN) % LAMPN * LAMP, sd = ((k % LAMPN + LAMPN) % LAMPN) % 2 ? -1 : 1; T.at(s, sd * 6.6, out); out.s = s; return out; };

// 숨바꼭질 대결 동네
export function buildArena(scene, ru) {
  const root = new THREE.Group(); root.visible = false; scene.add(root); const add = o => { root.add(o); return o; }, noMirror = o => { o.layers.set(1); return o; }, X = AR.OX, Z = AR.OZ, C = AR.SIZE / 2;
  const g = add(noMirror(new THREE.Mesh(new THREE.PlaneGeometry(330, 330).rotateX(-Math.PI / 2), roadMaterial(ru, true)))); g.position.set(X + C, 0, Z + C); g.receiveShadow = true; const far = add(noMirror(new THREE.Mesh(new THREE.CircleGeometry(1000, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#0b0b10', roughness: .5, envMapIntensity: .3 })))); far.position.set(X + C, -.06, Z + C);
  const B = makeBlocks(() => true, add), PI = Math.PI, H = PI / 2;
  for (const c of AR.cells) { const x = X + c.x, z = Z + c.z; if (c.t === 'B') for (const [a, b, y] of [[1, 1, 0], [1, -1, H], [-1, -1, PI], [-1, 1, -H]]) B.place(x + a * 9, z + b * 9, y, 17, 17, rr(20, 62), true); if (c.t === 'A') for (const [a, b, y] of [[1, 1, 0], [1, -1, H], [-1, -1, PI], [-1, 1, -H]]) B.place(x + a * 10.5, z + b * 10.5, y, 14.7, 14.7, rr(14, 40), true); }
  const S = AR.SIZE, ring = (d, off, hA, hB, wA, wB, front) => { for (const [ax, az, dx, dz, nx, nz, yaw] of [[0, AR.LO, 1, 0, 0, -1, 0], [0, AR.HI, 1, 0, 0, 1, PI], [AR.LO, 0, 0, 1, -1, 0, H], [AR.HI, 0, 0, 1, 1, 0, -H]]) for (let s = -8 - off; s < S + 8 + off;) { const w = rr(wA, wB), k = off + d / 2 + .7; s += B.place(X + ax + dx * (s + w / 2) + nx * k, Z + az + dz * (s + w / 2) + nz * k, yaw, w, d, rr(hA, hB), front) ? w + 1 : 6; } };
  ring(16, 0, 18, 58, 13, 22, true); ring(24, 26, 50, 110, 20, 32, false); ring(30, 62, 80, 190, 26, 40, false);
  const { conc, steel, dark, inst, redTop } = B.flush(); const M = (x, y, z, sx, sy, sz, yaw = 0) => mtx(X + x, y, Z + z, yaw, sx, sy, sz);
  // 주차장: 기둥 위로 층층이 쌓인 바닥
  const slab = [], pil = [], tube = []; for (const c of AR.cells) if (c.t === 'P') { for (const y of [4.7, 8.6, 12.5]) { slab.push(M(c.x, y, c.z, 35, .5, 35)); for (const [a, b, w, d] of [[0, 17.3, 35, .3], [0, -17.3, 35, .3], [17.3, 0, .3, 35], [-17.3, 0, .3, 35]]) slab.push(M(c.x + a, y + .5, c.z + b, w, .8, d)); } for (const a of [-15, -5, 5, 15]) for (const b of [-15, -5, 5, 15]) pil.push(M(c.x + a, 0, c.z + b, 1, 12.6, 1)); for (const a of [-10, 0, 10]) for (const b of [-10, 0, 10]) tube.push(M(c.x + a, 4.6, c.z + b, .14, .06, 3)); B.Qd.add(new THREE.Vector3(X + c.x, 7, Z + c.z + 17.7), new THREE.Vector3(7, 0, 0), new THREE.Vector3(0, 2.6, 0), uvH(13), new THREE.Color(2, 2, 2)); B.Qd.add(new THREE.Vector3(X + c.x, 7, Z + c.z - 17.7), new THREE.Vector3(-7, 0, 0), new THREE.Vector3(0, 2.6, 0), uvH(7), new THREE.Color(2, 2, 2)); }
  inst(unit, conc, slab); inst(unit, conc, pil); inst(unit, glow(hdr('#7fe0ff', 3)), tube); inst(unit, glow(hdr('#ffc400', 1.1)), pil.map(m => m.clone().multiply(new THREE.Matrix4().makeScale(1.04, .03, 1.04).setPosition(0, .075, 0))));
  // 컨테이너
  const cg = (() => { const b = [new THREE.BoxGeometry(6, 2.5, 2.4).translate(0, 1.3, 0)]; for (let i = 0; i < 24; i++) for (const s of [-1, 1]) b.push(new THREE.BoxGeometry(.12, 2.3, .06).translate(-2.88 + i * .25, 1.3, s * 1.22)); for (const x of [-3, 3]) for (const z of [-1.2, 1.2]) b.push(new THREE.BoxGeometry(.14, 2.6, .14).translate(x, 1.3, z)); for (const z of [-1.2, 1.2]) for (const y of [.08, 2.52]) b.push(new THREE.BoxGeometry(6.1, .14, .14).translate(0, y, z)); for (const y of [.5, 1.1, 1.7, 2.2]) b.push(new THREE.BoxGeometry(.05, .05, 2.1).translate(3.03, y, 0)); return mergeGeometries(b); })();
  const cs = AR.boxes.filter(b => b.t === 'C'), hue = ['#7a1f1a', '#1d4a6b', '#7d5a16', '#24543a', '#5b5f66']; hue.forEach((h, i) => { const l = []; cs.forEach((b, k) => { for (let y = 0; y < b.h - 1; y += 2.6) if ((k + (y ? 2 : 0)) % 5 === i) l.push(mtx(b.x, y, b.z, b.hx > b.hz ? 0 : H, 1, 1, 1)); }); if (l.length) inst(cg, grimy(new THREE.MeshStandardMaterial({ color: h, roughness: .55, metalness: .5 }), .5, .6), l); });
  // 광장의 네온 탑
  { const c = AR.cells.find(k => k.t === 'T'), t = []; inst(unit, dark, [M(c.x, 0, c.z, 8, 1.6, 8), M(c.x, 1.6, c.z, 5, 26, 5)]); for (let i = 0; i < 12; i++) t.push(M(c.x, 3 + i * 2, c.z, 5.3, .12, 5.3)); inst(unit, glow(hdr('#ff2a50', 3)), t); [0, 1, 2, 3].forEach(k => { const a = k * H, n = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)); B.Qd.add(new THREE.Vector3(X + c.x, 14, Z + c.z).addScaledVector(n, 2.95), new THREE.Vector3(n.z, 0, -n.x).multiplyScalar(4.6), new THREE.Vector3(0, 17, 0), uvV([0, 11, 1, 11][k]), new THREE.Color(2.2, 2.2, 2.2)); }); inst(unit, conc, AR.boxes.filter(b => b.t === 'Tb').map(b => mtx(b.x, 0, b.z, 0, b.hx * 2, 1.1, b.hz * 2))); inst(unit, glow(hdr('#30d0ff', 2.4)), AR.boxes.filter(b => b.t === 'Tb').map(b => mtx(b.x, .12, b.z, 0, b.hx * 2 + .06, .07, b.hz * 2 + .06))); }
  // 골목 벽의 네온 줄
  AR.cells.filter(c => c.t === 'A').forEach((c, i) => { const l = []; for (const a of [-1, 1]) for (const b of [-1, 1]) l.push(M(c.x + a * 3.05, 3, c.z + b * 10.5, .08, .1, 13)); inst(unit, glow(hdr(['#ff2a80', '#28c8ff', '#9a4bff', '#ff8a1a'][i % 4], 1.9)), l); });
  add(new THREE.Mesh(B.Qd.geo(), signMat(atlasOf()))).frustumCulled = false;
  // 길 위에 매달린 전등
  const lp = [], wire = [], cones = []; for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) { if (i % 2 && j % 2) continue; const x = i * 26, z = j * 26; lp.push(M(x, 8.9, z, .9, .1, .9)); cones.push(M(x, 0, z, 1, 1, 1)); if (i % 2 === 0) wire.push(M(x, 9.3, z, 16.6, .04, .04)); if (j % 2 === 0) wire.push(M(x, 9.32, z, .04, .04, 16.6)); }
  inst(unit, glow(hdr('#ffb060', 9)), lp); inst(unit, dark, lp.map(m => m.clone().multiply(new THREE.Matrix4().makeScale(1.3, 3, 1.3).setPosition(0, 1, 0)))); inst(unit, dark, wire); noMirror(inst(new THREE.ConeGeometry(4.4, 8.8, 28, 1, true).translate(0, 4.4, 0), coneMat(), cones));
  return { root, update(t) { redTop.visible = t % 1.6 < .9; } };
}
