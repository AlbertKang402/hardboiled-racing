// 화면 그리기: 평면 반사 → HDR 장면 → 모션 블러 → 블룸 → 색보정. 분할 화면이면 앞의 셋을 화면마다 반복한다.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { U } from './mat.js';
const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
export function makeRenderer(canvas, scene, ru) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.info.autoReset = false;
  const HF = { type: THREE.HalfFloatType }, hdr = new THREE.WebGLRenderTarget(4, 4, { ...HF, samples: 4 }); hdr.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const mir = new THREE.WebGLRenderTarget(4, 4, { ...HF, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), mb = new THREE.WebGLRenderTarget(4, 4, { ...HF, depthBuffer: false });
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .42, .62, 1.6);
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), fs = new THREE.Scene(); quad.frustumCulled = false; fs.add(quad);
  const pass = (mat, target) => { quad.material = mat; r.setRenderTarget(target); r.render(fs, fsCam); };
  const mbMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tC: { value: hdr.texture }, tD: { value: hdr.depthTexture }, iVP: { value: new THREE.Matrix4() }, pVP: { value: new THREE.Matrix4() }, B: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -99, 0, 0)) }, D: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, amt: { value: 1 }, nf: { value: new THREE.Vector2(.1, 1000) } }, vertexShader: VS,
    fragmentShader: `varying vec2 vUv; uniform sampler2D tC,tD; uniform mat4 iVP,pVP; uniform vec4 B[4]; uniform vec3 D[4]; uniform float amt; uniform vec2 nf;
    float lin(float z){ return nf.x*nf.y/(nf.y-z*(nf.y-nf.x)); }
    // 지나치게 튄 값이 블룸으로 번지지 않게 막는다
    vec3 safe(vec3 c){ if(any(isnan(c))||any(isinf(c))) return vec3(4.); return clamp(c,vec3(0.),vec3(24.)); }
    void main(){ float z=texture2D(tD,vUv).r; vec4 w=iVP*vec4(vUv*2.-1.,z*2.-1.,1.); vec3 p=w.xyz/w.w; for(int i=0;i<4;i++){ float k=1.-smoothstep(B[i].w*.85,B[i].w,length(p-B[i].xyz)); k*=smoothstep(.03,.09,p.y); p-=D[i]*k; }
      vec4 q=pVP*vec4(p,1.); vec2 v=(vUv-(q.xy/q.w*.5+.5))*amt; if(q.w<=0.) v=vec2(0.); float l=length(v); v*=min(1.,.055/max(l,1e-5)); vec3 c0=safe(texture2D(tC,vUv).rgb); if(l<.0008){ gl_FragColor=vec4(c0,1.); return; }
      float me=lin(z), j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); vec3 s=c0; float n=1.;
      for(int i=0;i<12;i++){ vec2 u=vUv+v*((float(i)+j)/12.-.5); if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) continue; float d=lin(texture2D(tD,u).r); float k=(d<me-1.2&&d<10.)?0.:1.; s+=min(safe(texture2D(tC,u).rgb),vec3(14.))*k; n+=k; } gl_FragColor=vec4(s/n,1.); }` });
  const grade = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: mb.texture }, time: U.time, rect: { value: new THREE.Vector4(0, 0, 1, 1) }, sp: { value: 0 }, hurt: { value: 0 }, asp: { value: 1 }, noir: { value: 0 } }, vertexShader: VS,
    fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec4 rect; uniform float time,sp,hurt,asp,noir;
    vec3 aces(vec3 v){ mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777), b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); v=a*v; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.432951)+.238081); return clamp(b*v,0.,1.); }
    void main(){ vec2 c=vUv-.5; float r2=dot(c*vec2(min(asp,1.4),1.),c*vec2(min(asp,1.4),1.)); vec2 o=c*r2*(.006+.028*sp); vec3 k; k.r=texture2D(t,rect.xy+rect.zw*clamp(vUv+o,.001,.999)).r; k.g=texture2D(t,rect.xy+rect.zw*vUv).g; k.b=texture2D(t,rect.xy+rect.zw*clamp(vUv-o,.001,.999)).b;
      k*=1.45; k=aces(k); float l=dot(k,vec3(.2126,.7152,.0722));
      // 색보정: 그림자는 청록, 밝은 곳은 호박색
      k+=vec3(-.010,.010,.022)*(1.-smoothstep(0.,.35,l)); k*=mix(vec3(.93,1.0,1.08),vec3(1.07,1.0,.90),smoothstep(.15,.75,l)); k=mix(vec3(l),k,1.12); k=mix(k,vec3(l)*vec3(1.05,.98,.92),noir); k=mix(k,k*k*(3.-2.*k),.38);
      k*=1.-smoothstep(.12,.62,r2)*.72; k=mix(k,vec3(.75,.02,.03)*(.3+l),hurt*smoothstep(.04,.4,r2));
      float g=fract(sin(dot(gl_FragCoord.xy+fract(time)*61.,vec2(12.9898,78.233)))*43758.5453)-.5; k+=g*.020*(1.-l*.6);
      k=clamp(k,0.,1.); gl_FragColor=vec4(mix(k*12.92,1.055*pow(k,vec3(1./2.4))-.055,step(.0031308,k)),1.); }` });
  const vc = new THREE.PerspectiveCamera(), a = new THREE.Vector3(), b = new THREE.Vector3(), bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1), VP = new THREE.Matrix4();
  vc.layers.set(0); let W = 0, H = 0, n = 0, scale = 1, dirty = true;
  const api = {
    r, get scale() { return scale; }, set scale(v) { scale = v; dirty = true; }, info: () => ({ W, H, scale, calls: r.info.render.calls, tris: r.info.render.triangles }),
    size(views) { const w = innerWidth, h = innerHeight; const base = Math.min(devicePixelRatio, 2, Math.sqrt(2.6e6 / (w * h))); const pw = Math.max(64, Math.floor(w * base * scale / 4) * 4), /* 분할 화면에서 안 그려지는 자투리 줄이 없게 */ ph = Math.max(64, Math.round(h * base * scale)); if (!dirty && pw === W && ph === H && views === n) return; dirty = false; W = pw; H = ph; n = views; r.setPixelRatio(1); r.setSize(W, H, false); const vw = Math.max(2, Math.floor(W / n)); hdr.setSize(vw, H); mir.setSize(vw >> 1, H >> 1); mb.setSize(W, H); bloom.setSize(W, H); },
    // views: [{cam, prevVP, focus, before(), sp, hurt}]
    draw(views, blurB, blurD, blurAmt, dt) {
      api.size(views.length); r.info.reset(); const vw = Math.floor(W / n);
      views.forEach((v, i) => {
        const cam = v.cam; cam.aspect = vw / H; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); v.before?.();
        // 도로(y=0) 아래에서 올려다본 거울 카메라
        vc.position.set(cam.position.x, -cam.position.y, cam.position.z); cam.getWorldDirection(a); b.set(0, 1, 0).applyQuaternion(cam.quaternion); vc.up.set(-b.x, b.y, -b.z); a.y *= -1; vc.lookAt(a.add(vc.position)); vc.projectionMatrix.copy(cam.projectionMatrix); vc.projectionMatrixInverse.copy(cam.projectionMatrixInverse); vc.near = cam.near; vc.far = cam.far; vc.updateMatrixWorld();
        ru.uMirror.value.copy(bias).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse); ru.uRefl.value = null;
        r.shadowMap.autoUpdate = false; r.setRenderTarget(mir); r.render(scene, vc); r.shadowMap.autoUpdate = true;
        ru.uRefl.value = mir.texture; r.setRenderTarget(hdr); r.render(scene, cam);
        VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const u = mbMat.uniforms; u.iVP.value.copy(VP).invert(); u.pVP.value.copy(v.prevVP || VP); (v.prevVP ||= new THREE.Matrix4()).copy(VP); u.amt.value = v.cut ? 0 : blurAmt; v.cut = false; u.nf.value.set(cam.near, cam.far); u.B.value = blurB; u.D.value = blurD;
        mb.viewport.set(i * vw, 0, vw, H); mb.scissor.set(i * vw, 0, vw, H); mb.scissorTest = true; pass(mbMat, mb);
      });
      mb.viewport.set(0, 0, W, H); mb.scissorTest = false; bloom.render(r, null, mb, dt, false);
      r.setRenderTarget(null); r.autoClear = false; views.forEach((v, i) => { r.setViewport(i * vw, 0, vw, H); const u = grade.uniforms; u.rect.value.set(i * vw / W, 0, vw / W, 1); u.sp.value = v.sp || 0; u.hurt.value = v.hurt || 0; u.noir.value = v.noir || 0; u.asp.value = vw / H; pass(grade, null); }); r.autoClear = true; r.setViewport(0, 0, W, H);
    },
  };
  return api;
}
