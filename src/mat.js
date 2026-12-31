// 공용 재질 도구: 노이즈 텍스처, 안개, 난수, 환경맵
import * as THREE from 'three';
export function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const FOG = { color: new THREE.Color(0.030, 0.026, 0.052), d: 0.0042 };
export const U = { time: { value: 0 }, noise: { value: null }, fogC: { value: FOG.color }, fogD: { value: FOG.d } };
export const FOGFN = `uniform vec3 fogC; uniform float fogD; vec3 foggy(vec3 c,float d){ return mix(fogC,c,exp(-d*d*fogD*fogD)); }`;
// 이어 붙일 수 있는 노이즈: R=큰 무늬 G=잔 무늬 B,A=법선 기울기
export function makeNoise(S = 512) {
  const r = rng(7), oct = (cells) => { const g = Float32Array.from({ length: cells * cells }, r); return (x, y) => { const fx = x / S * cells, fy = y / S * cells, ix = fx | 0, iy = fy | 0; let u = fx - ix, v = fy - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const G = (a, b) => g[(b % cells) * cells + a % cells]; return (G(ix, iy) * (1 - u) + G(ix + 1, iy) * u) * (1 - v) + (G(ix, iy + 1) * (1 - u) + G(ix + 1, iy + 1) * u) * v; }; };
  const A = [4, 8, 16, 32, 64].map(oct), B = [64, 128, 256].map(oct), big = new Float32Array(S * S), fine = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0, a = .5; for (const o of A) { v += o(x, y) * a; a *= .5; } big[y * S + x] = v / .97; fine[y * S + x] = B[0](x, y) * .4 + B[1](x, y) * .35 + B[2](x, y) * .25; }
  const d = new Uint8Array(S * S * 4), at = (x, y) => fine[((y + S) % S) * S + (x + S) % S];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; d[i] = Math.min(255, Math.max(0, (big[i / 4] - .5) * 1.7 + .5) * 255); d[i + 1] = fine[i / 4] * 255; d[i + 2] = 127.5 + (at(x + 1, y) - at(x - 1, y)) * 400; d[i + 3] = 127.5 + (at(x, y + 1) - at(x, y - 1)) * 400; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; U.noise.value = t; return t;
}
// 거친 정도에 얼룩을 넣은 PBR 재질
export function grimy(m, scale = 1, amt = .35) {
  m.onBeforeCompile = s => {
    s.uniforms.uNoise = U.noise; s.uniforms.uGr = { value: new THREE.Vector2(scale, amt) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOb;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOb=position;\n#ifdef USE_INSTANCING\nvOb*=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOb; uniform sampler2D uNoise; uniform vec2 uGr;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat gr=texture2D(uNoise,(vOb.xy+vOb.zz*.7)*uGr.x).r; roughnessFactor=clamp(roughnessFactor+(gr-.5)*uGr.y,.03,1.); diffuseColor.rgb*=mix(1.,.55+.9*gr,uGr.y);');
  };
  m.customProgramCacheKey = () => 'grimy'; return m;
}
// 네온 거리 느낌의 반사용 환경맵
export function makeEnv(renderer) {
  const s = new THREE.Scene(); s.background = new THREE.Color(.012, .012, .03); const g = new THREE.BoxGeometry(1, 1, 1);
  const lamp = (x, y, z, w, h, d, c, i) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.position.set(x, y, z); m.scale.set(w, h, d); s.add(m); };
  lamp(0, -6, 0, 60, .5, 60, '#0c0d16', 1); lamp(0, 9, 0, 1.6, .3, 16, '#ffd9a8', 14); lamp(-10, 4, -6, .4, 7, 3, '#ff2050', 9); lamp(10, 4, 5, .4, 6, 5, '#19b8ff', 8); lamp(8, 2, -10, 6, 1.4, .4, '#ff8a20', 7); lamp(-8, 3, 10, 7, 1.6, .4, '#8a3cff', 7);
  lamp(-11, 1, 6, .4, 1, 8, '#ffe2b0', 3); lamp(11, 1, -6, .4, 1.2, 7, '#ffc080', 3); lamp(0, 5, -13, 9, .5, .4, '#5cf0ff', 5); lamp(0, 3, 13, 5, 3, .4, '#ff4030', 3);
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, .015).texture; p.dispose(); return t;
}
