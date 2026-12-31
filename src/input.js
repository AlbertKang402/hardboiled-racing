// 키보드: 1P WASD + Q 공격 / E 부스트, 2P IJKL + U 공격 / O 부스트. 조이스틱 1번 = 1P (2번이 있으면 2P)
export const KEYS = [{ up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', atk: 'KeyQ', boost: 'KeyE' }, { up: 'KeyI', down: 'KeyK', left: 'KeyJ', right: 'KeyL', atk: 'KeyU', boost: 'KeyO' }];
const down = new Set(), hits = new Set(), slots = new Map(), prev = [new Set(), new Set()], act = [0, 0];
addEventListener('keydown', e => { if (!e.isTrusted) return; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (!e.repeat) hits.add(e.code); down.add(e.code); });
addEventListener('keyup', e => { if (e.isTrusted) down.delete(e.code); }); addEventListener('blur', () => down.clear());
const dz = v => { const a = Math.abs(v || 0); return a < .12 ? 0 : Math.sign(v) * ((a - .12) / .88) ** 1.35; };
export function pad(i) {
  const l = [...(navigator.getGamepads?.() || [])].filter(p => p && p.connected && p.buttons.length > 1); for (const k of [...slots.keys()]) if (!l.some(p => p.index === k)) slots.delete(k);
  for (const p of l) if (!slots.has(p.index)) { let s = 0; while ([...slots.values()].includes(s)) s++; slots.set(p.index, s); } return l.find(p => slots.get(p.index) === i) || null;
}
export function read(i) {
  const k = KEYS[i], d = c => down.has(c) ? 1 : 0, o = { steer: d(k.right) - d(k.left), thr: d(k.up), brake: d(k.down), atk: hits.has(k.atk) || (i === 0 && hits.has('Space')), boost: !!d(k.boost) }; const p = pad(i);
  if (p) { const b = n => p.buttons[n] ? Math.max(p.buttons[n].value, p.buttons[n].pressed ? 1 : 0) : 0, now = new Set([2, 5].filter(n => b(n) > .5)); const st = dz(p.axes[0]) + (b(15) > .5) - (b(14) > .5); if (st) o.steer = Math.max(-1, Math.min(1, st)); o.thr = Math.max(o.thr, b(0), b(7)); o.brake = Math.max(o.brake, b(1), b(6)); o.atk ||= [...now].some(n => !prev[i].has(n)); o.boost ||= b(3) > .5 || b(4) > .5; prev[i] = now; }
  return o;
}
export const flush = () => hits.clear();
export const rumble = (i, s, ms) => { try { pad(i)?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, s), weakMagnitude: Math.min(1, s * .7) })?.catch?.(() => {}); } catch { } };
