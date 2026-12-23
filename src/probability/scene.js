// What the probability topics share: values that fall and pile up, coins and dice, an axis with numbers, areas under a curve.
import { clamp, fmt, smooth } from '../lib/viz/kit.js';
import { fmtP } from './core/model.js';

export const keep = () => { const m = {}; return (id, f) => (m[id] ??= f()); };
export const pEq = (p) => { const s = fmtP(p); return s.startsWith('<') ? `p ${s}` : `p = ${s}`; };
export const pct = (p, d = 3) => `${fmt(100 * p, d)} %`;
export const lin = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1 || 1));

// a straight scale with numbers under it; returns x of a value
export function scale(c, x0, x1, z, [a, b], { n = 5, name = '', at, dz = 0.28, f = (v) => fmt(v) } = {}) {
  const X = (v) => x0 + (x1 - x0) * (v - a) / (b - a); c.tube([x0, 0, z], [x1, 0, z], 0.022, '--c-ref');
  for (const v of at ?? lin(a, b, n)) { c.tube([X(v), 0, z], [X(v), 0, z - 0.1], 0.014, '--c-ref'); c.text(f(v), X(v), z - dz); } if (name) c.text(name, (x0 + x1) / 2, z - dz - 0.3); return X;
}
// values falling one after the other onto their place on a scale. `shown` (not whole) says how many have come so far;
// the balls get as large as the room allows, and the size stays the same while the pile grows.
export function pile(c, v, { x0, x1, z, h, range: [a, b], bins = 40, shown = v.length, color = '--c-B', from, fly } = {}) {
  const w = (x1 - x0) / bins, bin = (q) => Math.floor((q - a) / (b - a) * bins), n = new Array(bins).fill(0); for (const q of v) { const i = bin(q); if (i >= 0 && i < bins) n[i]++; } const most = Math.max(1, ...n);
  let per = 1; while (per < 12 && Math.ceil(most / per) * w / per > h) per++; const r = Math.min(w / 2 / per, 0.13), at = new Array(bins).fill(0), L = fly ?? Math.max(1.2, v.length * 0.02), top = from ?? z + h + 0.3;
  for (let i = 0; i < v.length && i < shown; i++) { const j = bin(v[i]); if (j < 0 || j >= bins) continue; const q = at[j]++, u = clamp((shown - i) / L), goal = z + r * (1 + 2 * Math.floor(q / per)); c.ball([x0 + w * (j + 0.5) + (q % per - (Math.min(per, n[j]) - 1) / 2) * 2 * r, 0, goal + (top - goal) * (1 - u * u)], r * 0.96, typeof color === 'function' ? color(v[i], i) : color); }
  return r;
}
// the area between a curve of a plate and zero, from a to b
export function area(c, P, f, a, b, color, n = 70, y = 0.12) { if (b <= a) return; const w = Math.abs(P.X(b) - P.X(a)) / n; for (let i = 0; i < n; i++) { const x = a + (b - a) * (i + 0.5) / n, z0 = P.Z(0), z1 = P.Z(f(x)); if (P.inside(x, f(x), 1) && z1 - z0 > 0.004) c.block([P.X(x), y, (z0 + z1) / 2], w * 1.03, 0.2, z1 - z0, color); } }
// a coin seen from the front; turn 0 … 1: in the air it gets thin and wide again
export function coin(c, x, z, r, heads, turn = 0) { const s = Math.abs(Math.cos(Math.PI * 3 * turn)), up = 0.9 * Math.sin(Math.PI * turn); if (turn > 0 && s < 0.98) c.block([x, 0, z + up], 2 * r, 0.12, Math.max(0.05, 2 * r * s), '--c-E'); else c.tube([x, 0.05, z + up], [x, -0.08, z + up], r, heads ? '--c-E' : '--c-B'); if (!turn) c.text(heads ? 'H' : 'T', x, z, 'white'); }
const PIPS = { 1: [[0, 0]], 2: [[-1, 1], [1, -1]], 3: [[-1, 1], [0, 0], [1, -1]], 4: [[-1, 1], [1, 1], [-1, -1], [1, -1]], 5: [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]], 6: [[-1, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [1, -1]] };
export function die(c, x, z, s, face, color = '--c-I', a = 0) { c.block([x, 0, z], s, s * 0.6, s, color, a); if (a % (Math.PI / 2)) return; for (const [i, j] of PIPS[face]) c.ball([x + i * s * 0.27, -s * 0.3, z + j * s * 0.27], s * 0.085, '--panel'); }
// one thing of a row of n in a time D: which one it is now, and how far (0 … 1)
export const tick = (t, D, n) => { const f = clamp(t / D, 0, 0.99999) * n; return [Math.floor(f), f % 1]; };
export { smooth };
