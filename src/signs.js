// 네온 간판 아틀라스 (한글)
import * as THREE from 'three';
const H = ['우주반점', '24시 해장국', '심야약국', '황금여관', '달빛다방', '탐정사무소', '전당포', '야간열차', '불야성', '철인체육관', '은하극장', '고독한 국수', '만화방', '오토바이 수리', '우주전파사', '별밤 라디오', '커브 조심', '우주 시티', '잠들지 않는 도시', '속도는 고독하다'];
const V = ['우주극장', '모텔 은하', '해장국', '당구장', '심야식당', '전당포', '달빛다방', '탐정', '노래방', '약국', '만화방', '무한질주', '여관', '국수집', '야광주점', '체육관'];
export const HUES = ['#ff2d55', '#22c8ff', '#ffb02e', '#b35cff', '#3dffb0', '#ff5a1f', '#ff4fd0', '#f4f1e0'];
const S = 2048, HW = 512, HH = 204.8, VW = 128, VH = 512;
export function makeAtlas() {
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, S, S); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  const glow = (t, px, py, col, size) => { x.font = `${size}px "Black Han Sans","Apple SD Gothic Neo",sans-serif`; x.shadowColor = col; x.shadowBlur = 26; x.strokeStyle = col; x.lineWidth = size * .09; x.strokeText(t, px, py); x.shadowBlur = 8; x.fillStyle = '#fff'; x.globalAlpha = .6; x.fillText(t, px, py); x.globalAlpha = 1; x.shadowBlur = 0; };
  H.forEach((t, i) => {
    const X = i % 4 * HW, Y = (i / 4 | 0) * HH, col = HUES[i * 3 % 8], solid = i % 5 === 1; x.save(); x.beginPath(); x.rect(X + 2, Y + 2, HW - 4, HH - 4); x.clip();
    x.fillStyle = solid ? col : '#07060c'; x.globalAlpha = solid ? .5 : 1; x.fillRect(X, Y, HW, HH); x.globalAlpha = 1; x.strokeStyle = HUES[(i * 3 + 2) % 8]; x.lineWidth = 6; x.shadowColor = x.strokeStyle; x.shadowBlur = 14; x.strokeRect(X + 16, Y + 16, HW - 32, HH - 32); x.shadowBlur = 0;
    glow(t, X + HW / 2, Y + HH / 2 + 4, solid ? '#1a0508' : col, Math.min(104, 440 / t.length * 1.12)); x.restore();
  });
  for (let i = 0; i < 32; i++) {
    const t = V[i % 16], X = i % 16 * VW, Y = 1024 + (i / 16 | 0) * VH, col = HUES[(i * 5 + (i / 16 | 0) * 3) % 8]; x.save(); x.beginPath(); x.rect(X + 2, Y + 2, VW - 4, VH - 4); x.clip();
    x.fillStyle = '#08070d'; x.fillRect(X, Y, VW, VH); x.strokeStyle = HUES[(i * 5 + 4) % 8]; x.lineWidth = 5; x.shadowColor = x.strokeStyle; x.shadowBlur = 12; x.strokeRect(X + 11, Y + 11, VW - 22, VH - 22); x.shadowBlur = 0;
    const ch = [...t.replace(' ', '')], st = Math.min(112, 440 / ch.length); ch.forEach((k, j) => glow(k, X + VW / 2, Y + VH / 2 + (j - (ch.length - 1) / 2) * st, col, Math.min(88, st * .86))); x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export const uvH = i => { const X = i % 4 * HW, Y = (i / 4 | 0) * HH; return [(X + 4) / S, 1 - (Y + HH - 4) / S, (X + HW - 4) / S, 1 - (Y + 4) / S]; };
export const uvV = i => { const X = i % 16 * VW, Y = 1024 + (i / 16 | 0) * VH; return [(X + 3) / S, 1 - (Y + VH - 3) / S, (X + VW - 3) / S, 1 - (Y + 3) / S]; };
