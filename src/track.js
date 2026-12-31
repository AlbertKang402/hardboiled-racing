// 트랙: 평평한 도심 순환 도로 (평면 반사를 위해 높이는 0, 점프대만 솟아 있음)
import * as THREE from 'three';
export const W = 9; // 도로 반폭
const P = [[0, -285], [130, -285], [260, -262], [345, -175], [335, -50], [235, 25], [110, 40], [75, 130], [150, 215], [285, 235], [345, 325], [270, 420], [100, 415], [-40, 340], [-85, 205], [-190, 135], [-320, 165], [-425, 90], [-420, -70], [-345, -190], [-230, -268], [-110, -285]];
const curve = new THREE.CatmullRomCurve3(P.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal'); curve.arcLengthDivisions = 6000;
export const N = 2000, LEN = curve.getLength(), DS = LEN / N;
const pts = curve.getSpacedPoints(N).slice(0, N);
export const X = new Float32Array(N), Z = new Float32Array(N), TX = new Float32Array(N), TZ = new Float32Array(N), K = new Float32Array(N);
const m = i => (i % N + N) % N;
for (let i = 0; i < N; i++) { X[i] = pts[i].x; Z[i] = pts[i].z; }
for (let i = 0; i < N; i++) { const a = m(i + 2), b = m(i - 2), dx = X[a] - X[b], dz = Z[a] - Z[b], l = Math.hypot(dx, dz); TX[i] = dx / l; TZ[i] = dz / l; }
for (let i = 0; i < N; i++) { const a = m(i + 6), b = m(i - 6); K[i] = (TX[b] * TZ[a] - TZ[b] * TX[a]) / (12 * DS); } // + 오른쪽 굽이
export const wrap = s => (s % LEN + LEN) % LEN;
export function at(s, lat = 0, out = {}) { // lat + = 진행 방향 오른쪽
  const f = wrap(s) / DS, i = Math.floor(f) % N, j = (i + 1) % N, k = f - Math.floor(f);
  let tx = TX[i] + (TX[j] - TX[i]) * k, tz = TZ[i] + (TZ[j] - TZ[i]) * k; const l = Math.hypot(tx, tz); tx /= l; tz /= l;
  out.x = X[i] + (X[j] - X[i]) * k - tz * lat; out.z = Z[i] + (Z[j] - Z[i]) * k + tx * lat; out.tx = tx; out.tz = tz; out.yaw = Math.atan2(tx, tz); out.k = K[i];
  return out;
}
export function project(x, z, hint, out = {}) {
  let bi = hint, bd = 1e9; const r = hint < 0 ? N / 2 : 30; if (hint < 0) hint = 0;
  for (let o = -r; o <= r; o++) { const i = m(hint + o), d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
  const dx = x - X[bi], dz = z - Z[bi], al = dx * TX[bi] + dz * TZ[bi]; out.i = bi; out.s = wrap(bi * DS + al);
  const f = at(out.s, 0); out.lat = (x - f.x) * -f.tz + (z - f.z) * f.tx; out.tx = f.tx; out.tz = f.tz; out.yaw = f.yaw; out.k = K[bi]; return out;
}
export function roadDist(x, z) { let b = 1e9; for (let i = 0; i < N; i += 3) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < b) b = d; } return Math.sqrt(b); }
