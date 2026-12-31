// 숨바꼭질 대결 동네의 지형 데이터 (그림 없이 규칙과 충돌만)
export const OX = 3000, OZ = 0, PITCH = 52, HS = 8, NB = 5, SIZE = PITCH * NB, LO = -HS, HI = SIZE + HS;
// B 건물 · A 십자 골목 · C 컨테이너 야적장 · P 기둥 주차장 · T 광장
export const PLAN = ['BACBA', 'CBAPB', 'APTAC', 'BAPBA', 'ACBAB'];
export const boxes = [], cells = [], nodes = [], items = [];
const add = (x, z, hx, hz, h, t) => boxes.push({ x: OX + x, z: OZ + z, hx, hz, h, t });
const BOXC = [[-13, -12, 0], [-3, -13, 1], [6, -12, 0], [14.5, -9, 1], [-13.5, -3, 1], [-5, -3, 0], [4.5, -2, 1], [12, 1, 0], [-12, 6, 0], [-2, 6, 1], [6.5, 8, 0], [15, 12, 1], [-7, 14.5, 0], [3, 15, 0]];
PLAN.forEach((row, j) => [...row].forEach((t, i) => {
  const cx = i * PITCH + 26, cz = j * PITCH + 26; cells.push({ t, x: cx, z: cz });
  if (t === 'B') add(cx, cz, 18, 18, 40, t);
  if (t === 'A') for (const a of [-1, 1]) for (const b of [-1, 1]) add(cx + a * 10.5, cz + b * 10.5, 7.5, 7.5, 30, t);
  if (t === 'P') for (const a of [-15, -5, 5, 15]) for (const b of [-15, -5, 5, 15]) add(cx + a, cz + b, .5, .5, 13, t);
  if (t === 'C') BOXC.forEach(([x, z, r], k) => add(cx + x, cz + z, r ? 1.25 : 3.05, r ? 3.05 : 1.25, k % 3 === 0 ? 5.2 : 2.6, t));
  if (t === 'T') { add(cx, cz, 4, 4, 30, t); for (const [x, z, a, b] of [[-11, -11, 4, .8], [11, -11, 4, .8], [-11, 11, 4, .8], [11, 11, 4, .8], [-13, 0, .8, 4], [13, 0, .8, 4]]) add(cx + x, cz + z, a, b, 1.1, t + 'b'); }
}));
// 길 찾기: 교차로, 길 한가운데, 지나갈 수 있는 구역의 중심
const key = new Map(), node = (x, z, k) => { const id = x + ',' + z; if (!key.has(id)) { key.set(id, nodes.length); nodes.push({ x: OX + x, z: OZ + z, k, to: [] }); } return key.get(id); }, link = (a, b) => { nodes[a].to.push(b); nodes[b].to.push(a); };
for (let i = 0; i <= NB; i++) for (let j = 0; j <= NB; j++) { const c = node(i * PITCH, j * PITCH, 'x'); if (i < NB) { const m = node(i * PITCH + 26, j * PITCH, 'm'); link(c, m); link(m, node((i + 1) * PITCH, j * PITCH, 'x')); } if (j < NB) { const m = node(i * PITCH, j * PITCH + 26, 'm'); link(c, m); link(m, node(i * PITCH, (j + 1) * PITCH, 'x')); } }
for (const c of cells) if ('AP'.includes(c.t)) { const n = node(c.x, c.z, 'c'); for (const [a, b] of [[26, 0], [-26, 0], [0, 26], [0, -26]]) link(n, node(c.x + a, c.z + b, 'm')); }
export function hit(x, z, r) { // 가장 깊이 파고든 벽 { nx, nz, d }
  let o = null; const put = (nx, nz, d) => { if (d > 0 && (!o || d > o.d)) o = { nx, nz, d }; }; put(1, 0, OX + LO + r - x); put(-1, 0, x - (OX + HI - r)); put(0, 1, OZ + LO + r - z); put(0, -1, z - (OZ + HI - r));
  for (const b of boxes) { const dx = x - b.x, dz = z - b.z, ax = Math.abs(dx) - b.hx, az = Math.abs(dz) - b.hz; if (ax > r || az > r) continue; if (ax <= 0 && az <= 0) { ax > az ? put(Math.sign(dx) || 1, 0, r - ax) : put(0, Math.sign(dz) || 1, r - az); continue; } const ex = Math.max(ax, 0), ez = Math.max(az, 0), l = Math.hypot(ex, ez); if (l < r) put(ex * Math.sign(dx) / l, ez * Math.sign(dz) / l, r - l); }
  return o;
}
export function clip(x0, z0, x1, z1, pad = 0, minH = 1.7) { // 선분이 처음 벽에 닿는 비율 (안 닿으면 1)
  let best = 1; const dx = x1 - x0 || 1e-6, dz = z1 - z0 || 1e-6; for (const [a, d, lo, hi] of [[x0, dx, OX + LO, OX + HI], [z0, dz, OZ + LO, OZ + HI]]) best = Math.min(best, Math.max(0, d > 0 ? (hi - pad - a) / d : (lo + pad - a) / d));
  for (const b of boxes) { if (b.h < minH) continue; const a = (b.x - b.hx - pad - x0) / dx, c = (b.x + b.hx + pad - x0) / dx, e = (b.z - b.hz - pad - z0) / dz, f = (b.z + b.hz + pad - z0) / dz, t0 = Math.max(Math.min(a, c), Math.min(e, f)), t1 = Math.min(Math.max(a, c), Math.max(e, f)); if (t0 <= t1 && t1 > 0 && t0 < best && t0 > 0) best = t0; } return best;
}
export const sees = (a, b) => clip(a.x, a.z, b.x, b.z) >= 1;
export const nearestNode = (x, z) => { let b = 0, d = 1e9; nodes.forEach((n, i) => { const k = (n.x - x) ** 2 + (n.z - z) ** 2; if (k < d) { d = k; b = i; } }); return b; };
export function lampAt(x, z) { let o = null, bd = 1e9; const u = (x - OX) / 26, v = (z - OZ) / 26; for (const i of [Math.floor(u), Math.ceil(u)]) for (const j of [Math.floor(v), Math.ceil(v)]) { if (i % 2 && j % 2) continue; const d = Math.hypot(u - i, v - j) * 26; if (d < bd) { bd = d; o = { x: OX + i * 26, z: OZ + j * 26, d }; } } return o; }
