// GPU 인스턴싱 파티클 (불꽃·연기·물보라·폭발)과 꼬리등 빛줄기
import * as THREE from 'three';
import { U, FOGFN } from './mat.js';
const MAX = 2600, R = Math.random, rr = (a, b) => a + R() * (b - a);
export function makeFx(scene) {
  const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); const at = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
  const aP = at('aP', 4), aV = at('aV', 4), aC = at('aC', 4);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { n: U.noise, fogC: U.fogC, fogD: U.fogD }, vertexShader: `attribute vec4 aP,aV,aC; varying vec4 vC; varying vec2 vU; varying float vK,vR; void main(){ vU=position.xy*2.; vC=aC; vK=aV.w; vR=aP.x+aP.z; vec4 c=viewMatrix*vec4(aP.xyz,1.); vec2 d=(mat3(viewMatrix)*aV.xyz).xy; float l=length(d); vec2 ax=l>.001?d/l:vec2(0.,1.); vec2 p=vec2(position.x,position.y*(1.+l*max(aV.w,0.)/max(aP.w,.001)))*aP.w; c.xy+=vec2(ax.y,-ax.x)*p.x+ax*p.y; gl_Position=projectionMatrix*c; }`,
    fragmentShader: `varying vec4 vC; varying vec2 vU; varying float vK,vR; uniform sampler2D n; void main(){ float d=dot(vU,vU); if(d>1.) discard; float a=1.-d; a*=a; if(vK<=0.) a*=smoothstep(.15,.75,texture2D(n,vU*.11+vR*.13).r+a*.35); gl_FragColor=vec4(vC.rgb*a,vC.a*a); }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; scene.add(mesh); let P = [];
  // p: 위치, v: 속도, life, size, grow, col[r,g,b], a: 불투명도, st: 늘어남(0이면 연기), grav, drag
  const emit = (x, y, z, vx, vy, vz, life, size, grow, col, a, st, grav, drag) => { if (P.length >= MAX) P.shift(); P.push({ x, y, z, vx, vy, vz, life, max: life, size, grow, col, a, st, grav, drag }); };
  const fx = {
    sparks(x, y, z, n, vx = 0, vz = 0, pow = 7, col = [9, 4.6, 1.3]) { for (let i = 0; i < n; i++) { const a = R() * 6.28, s = rr(.2, 1) * pow; emit(x, y, z, vx + Math.cos(a) * s, rr(.5, 1) * pow * .8, vz + Math.sin(a) * s, rr(.25, .85), rr(.02, .05), 0, col, 0, .035, -20, .8); } },
    smoke(x, y, z, n, vx = 0, vz = 0, size = .5, dark = .05) { for (let i = 0; i < n; i++) emit(x + rr(-.2, .2), y, z + rr(-.2, .2), vx + rr(-1.5, 1.5), rr(.6, 2.2), vz + rr(-1.5, 1.5), rr(.7, 1.7), size * rr(.7, 1.3), 1.7, [dark, dark, dark * 1.15], .4, 0, .4, 1.3); },
    spray(x, z, vx, vz, k) { emit(x + rr(-.12, .12), .08, z + rr(-.12, .12), vx * .35 + rr(-1.4, 1.4), rr(1.5, 3.2) * k, vz * .35 + rr(-1.4, 1.4), rr(.25, .55), rr(.16, .34), 2.4, [.05, .055, .07], .10, 0, -7, 1); if (R() < .5) emit(x, .08, z, vx * .5 + rr(-1.6, 1.6), rr(1.5, 4) * k, vz * .5 + rr(-1.6, 1.6), rr(.2, .45), .022, 0, [.35, .4, .5], 0, .03, -16, .5); },
    flame(x, y, z, vx, vz, c) { emit(x + rr(-.03, .03), y + rr(-.03, .03), z + rr(-.03, .03), vx + rr(-1, 1), rr(-.4, .7), vz + rr(-1, 1), rr(.07, .17), rr(.12, .24), -.6, c, 0, .012, 0, 0); },
    boom(x, y, z, vx, vz) { fx.sparks(x, y, z, 70, vx * .5, vz * .5, 14); for (let i = 0; i < 26; i++) emit(x + rr(-.5, .5), y + rr(-.3, .6), z + rr(-.5, .5), vx * .4 + rr(-5, 5), rr(1, 7), vz * .4 + rr(-5, 5), rr(.25, .65), rr(.6, 1.3), 1.8, [rr(3, 7), rr(1, 2.4), .3], .2, 0, 1, 2.5); fx.smoke(x, y, z, 18, vx * .3, vz * .3, 1.1, .035); },
    ring(x, y, z, col, n = 22, pow = 6) { for (let i = 0; i < n; i++) { const a = i / n * 6.28; emit(x, y, z, Math.cos(a) * pow, rr(.2, 1.6), Math.sin(a) * pow, .4, .05, 0, col, 0, .06, 0, 2.5); } },
    clear() { P = []; },
    update(dt) { let n = 0; const o = []; for (const p of P) { p.life -= dt; if (p.life <= 0) continue; p.vy += p.grav * dt; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .02 && p.vy < 0) { p.y = .02; p.vy *= -.4; } p.size += p.grow * dt; if (p.size <= .001) continue; o.push(p); const k = p.life / p.max, f = p.st ? Math.min(1, k * 2) : k * Math.min(1, (1 - k) * 8 + .3), i = n * 4; aP.array[i] = p.x; aP.array[i + 1] = p.y; aP.array[i + 2] = p.z; aP.array[i + 3] = p.size; aV.array[i] = p.vx; aV.array[i + 1] = p.vy; aV.array[i + 2] = p.vz; aV.array[i + 3] = p.st; aC.array[i] = p.col[0] * f; aC.array[i + 1] = p.col[1] * f; aC.array[i + 2] = p.col[2] * f; aC.array[i + 3] = p.a * f; n++; } P = o; g.instanceCount = n; for (const a of [aP, aV, aC]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } },
    get count() { return P.length; },
  };
  return fx;
}
export function makeTrail(scene, color) { // 꼬리등 잔상 리본
  const N = 44, pos = new Float32Array(N * 6), al = new Float32Array(N * 2), idx = []; for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('al', new THREE.BufferAttribute(al, 1)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) } }, vertexShader: 'attribute float al; varying float a; void main(){ a=al; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform vec3 c; varying float a; void main(){ gl_FragColor=vec4(c*a*a*3.,1.); }' }); const o = new THREE.Mesh(g, m); o.frustumCulled = false; scene.add(o); const P = [];
  return { o, reset() { P.length = 0; }, push(x, y, z, s) { P.unshift([x, y, z, s]); if (P.length > N) P.pop(); for (let i = 0; i < N; i++) { const p = P[Math.min(i, P.length - 1)], k = p[3] * (1 - i / (N - 1)), j = i * 6; pos[j] = pos[j + 3] = p[0]; pos[j + 1] = p[1] - .03; pos[j + 4] = p[1] + .03; pos[j + 2] = pos[j + 5] = p[2]; al[i * 2] = al[i * 2 + 1] = i < P.length ? k : 0; } g.attributes.position.needsUpdate = g.attributes.al.needsUpdate = true; } };
}
