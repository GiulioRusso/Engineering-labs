// What the flat robotics topics share: a lit robot arm with a gripper, seen square on, arrows, turning arrows at the
// joints, and a window that maps metres to the picture. Drawn with a circuit kit `c` (lib/viz/circuit.js) on every frame.
import { planar } from './kin/model.js';

export const DEG = Math.PI / 180, JOINT = ['--c-I', '--c-B', '--c-E'];
export const keep = () => { const m = {}; return (id, f) => (m[id] ??= f()); };
export const lin = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1 || 1));
// metres → picture: the base of the arm stands at (x0, z0), u units a metre
export const view = (x0, z0, u) => ({ X: (x) => x0 + u * x, Z: (y) => z0 + u * y, unX: (x) => (x - x0) / u, unY: (z) => (z - z0) / u, at: ([x, y]) => [x0 + u * x, z0 + u * y], u });

export function path(c, pts, color, r = 0.02, y = 0) { for (let i = 1; i < pts.length; i++) c.tube([pts[i - 1][0], y, pts[i - 1][1]], [pts[i][0], y, pts[i][1]], r, color); }
export const ring = (x, z, r, a = 0, b = 2 * Math.PI, n = 48) => lin(a, b, n + 1).map((t) => [x + r * Math.cos(t), z + r * Math.sin(t)]);
export function arrow(c, [x0, z0], [x1, z1], color, r = 0.04, y = -0.3) {
  const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.03) return; const h = Math.min(L, 5.5 * r), ux = (x1 - x0) / L, uz = (z1 - z0) / L, at = (s) => [x0 + ux * s, y, z0 + uz * s]; c.tube(at(0), at(L - h), r, color); for (let i = 0; i < 7; i++) c.tube(at(L - h + h * i / 7), at(L - h + h * (i + 1) / 7), 2.5 * r * (1 - i / 7), color);
}
// a turning arrow round a joint: s from −1 (clockwise) to 1, how strong
export function turn(c, [x, z], s, color, R = 0.42) {
  if (Math.abs(s) < 0.015) return; const a0 = Math.PI / 2 - Math.sign(s) * 0.2, a1 = a0 + Math.sign(s) * (0.35 + 4.2 * Math.min(1, Math.abs(s))), r = 0.022 + 0.03 * Math.min(1, Math.abs(s)), p = ring(x, z, R, a0, a1, 26); path(c, p.slice(0, -4), color, r, -0.42); arrow(c, p.at(-5), p.at(-1), color, r, -0.42);
}
// the arm itself. ghost: a pale shadow of it; grip: width of the open gripper (0: none)
export function arm(c, V, L, q, { ghost = false, r = 0.13, grip = 0.13, base = true, color = '--c-ref', y = 0 } = {}) {
  const { P, phi } = planar(L, q), p = P.map(V.at), n = L.length, dim = (v) => (ghost ? c.blend('--panel', v, 0.4) : v); if (ghost) { r *= 0.55; y += 0.3; }
  if (base && !ghost) { const [x, z] = p[0]; c.block([x, 0.25, z - 0.3], 0.75, 0.5, 0.5, '--c-south'); c.block([x, 0.25, z - 0.58], 1.1, 0.6, 0.1, '--c-south'); }
  for (let i = 0; i < n; i++) { const a = p[i], b = p[i + 1], k = r * (1 - 0.13 * i); c.tube([a[0], y, a[1]], [b[0], y, b[1]], k, dim(color)); }
  for (let i = 0; i < n; i++) { const [x, z] = p[i], k = r * (1.55 - 0.15 * i); c.tube([x, y + 0.16, z], [x, y - 0.2, z], k, dim(JOINT[i])); if (!ghost) c.tube([x, y - 0.2, z], [x, y - 0.23, z], k * 0.45, '--c-south'); }
  if (grip && !ghost) { const [x, z] = p[n], ux = Math.cos(phi), uz = Math.sin(phi), at = (s, d) => [x + ux * s - uz * d, y, z + uz * s + ux * d]; c.tube(at(-0.24, -grip), at(-0.24, grip), 0.05, '--c-south'); for (const s of [-1, 1]) c.tube(at(-0.24, s * grip), at(0.03, s * grip), 0.04, '--c-south'); }
  return { P, p, phi };
}
// values growing left or right from a middle line
export function signed(c, x, z, w, rows, unit = '', dz = 0.62) { const top = Math.max(1e-9, ...rows.map((q) => Math.abs(q[1]))); c.tube([x, 0.1, z + 0.35], [x, 0.1, z - dz * (rows.length - 1) - 0.35], 0.02, '--c-ref'); rows.forEach(([name, v, col], i) => { const zz = z - i * dz, l = v / (rows.top ?? top) * w; c.block([x + l / 2, 0, zz], Math.max(0.02, Math.abs(l)), 0.3, 0.26, col); c.text(name, x - w - 0.15, zz, col, 1).text(`${Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(3))} ${unit}`, x + Math.max(0, l) + 0.12, zz, '', 0); }); }
