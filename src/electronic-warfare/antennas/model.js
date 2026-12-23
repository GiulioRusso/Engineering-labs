// Far-field patterns of common antennas. A direction is a unit vector [x, y, z]; beams point along +x, wires stand along z.
// Lengths in wavelengths. field(kind, params) gives the field strength in every direction (not normalised). Pure, no DOM.
import { F as wire } from '../../signal-theory/dipole/model.js';
import { yagi, yagiPattern } from '../../signal-theory/propagation/model.js';

const PI = Math.PI, clamp1 = (v) => Math.max(-1, Math.min(1, v)), sinc = (x) => (Math.abs(x) < 1e-9 ? 1 : Math.sin(x) / x);
// Bessel function from its integral, by the midpoint rule: exact to rounding while n + x stays well below 2 N
export const bessel = (n, x, N = 160) => { let s = 0; for (let i = 0; i < N; i++) { const t = PI * (i + 0.5) / N; s += Math.cos(n * t - x * Math.sin(t)); } return s / N; };
// round opening lit evenly (edge = 1) or fading to `edge` of the centre at the rim: c + (1 − c)(1 − ρ²)
const table = new Map(), STEP = 0.04;
function round(u, c) {
  let T = table.get(c); if (!T) { if (table.size > 40) table.clear(); table.set(c, T = []); } const f = (i) => (T[i] ??= i === 0 ? c / 2 + (1 - c) / 4 : c * bessel(1, i * STEP) / (i * STEP) + (1 - c) * 2 * bessel(2, i * STEP) / (i * STEP) ** 2);
  const i = Math.floor(u / STEP), s = u / STEP - i; return f(i) * (1 - s) + f(i + 1) * s;
}
const lean = (x) => (1 + x) / 2;                                              // an opening radiates forwards: 1 in front, 0 behind

export const KINDS = {
  dipole: ({ L }) => ([, , z]) => Math.abs(wire(L, Math.acos(clamp1(z)))),
  mono: () => ([, , z]) => (z < -1e-9 ? 0 : Math.abs(wire(0.5, Math.acos(clamp1(z))))),   // a quarter wave and its mirror image in the ground
  loop: () => ([, , z]) => Math.sqrt(Math.max(0, 1 - z * z)),
  yagi: ({ nd }) => { const E = yagi(nd, 0.25, 100); return ([x, , z]) => yagiPattern(E, Math.acos(clamp1(x))) * Math.abs(wire(0.5, Math.acos(clamp1(z)))); },
  // end-fire helix, one wavelength round and a quarter wavelength between turns (Kraus, with the Hansen–Woodyard phase)
  helix: ({ turns: N }) => ([x]) => { const p = 2 * PI * (0.25 * (1 - x) + 1 / (2 * N)), s = Math.sin(p / 2); return Math.abs(x * (Math.abs(s) < 1e-9 ? N : Math.sin(N * p / 2) / s)); },
  // two radiating edges half a wavelength apart (the wave slows down under the plate, so the plate itself is shorter)
  patch: ({ W }) => ([x, y, z]) => (x <= 0 ? 0 : Math.abs(Math.cos(PI * 0.35 * z) * sinc(PI * W * y)) * Math.sqrt(Math.max(0, 1 - y * y))),
  horn: ({ a, b }) => ([x, y, z]) => { const q = 2 * a * y, c = Math.abs(1 - q * q) < 1e-6 ? PI / 4 : Math.cos(PI * a * y) / (1 - q * q); return Math.abs(lean(x) * c * sinc(PI * b * z)); },
  dish: ({ D, edge }) => ([x, y, z]) => Math.abs(lean(x) * round(PI * D * Math.hypot(y, z), edge)),
  // N × N little antennas half a wavelength apart, each fed a little later than its neighbour
  panel: ({ N, st }) => { const s0 = Math.sin(st), af = (u) => { const d = Math.sin(u / 2); return Math.abs(d) < 1e-9 ? 1 : Math.sin(N * u / 2) / (N * d); }; return ([x, y, z]) => (x <= 0 ? 0 : Math.sqrt(x) * Math.abs(af(PI * (y - s0)) * af(PI * z))); },
};
export const field = (kind, p) => KINDS[kind](p);
// the direction the pattern is drawn around: the wire itself, or the beam
export const axisOf = (kind, p) => (['dipole', 'mono', 'loop'].includes(kind) ? [0, 0, 1] : kind === 'panel' ? [Math.cos(p.st), Math.sin(p.st), 0] : [1, 0, 0]);
// direction at angle th from the axis, turned by ph around it
export function around([ax, ay, az]) {
  const e1 = az > 0.9 ? [1, 0, 0] : [0, 0, 1], e2 = [ay * e1[2] - az * e1[1], az * e1[0] - ax * e1[2], ax * e1[1] - ay * e1[0]];
  return (th, ph) => { const c = Math.cos(th), s = Math.sin(th), a = s * Math.cos(ph), b = s * Math.sin(ph); return [ax * c + e1[0] * a + e2[0] * b, ay * c + e1[1] * a + e2[1] * b, az * c + e1[2] * a + e2[2] * b]; };
}
// a slice through the pattern, angle from +x: 'v' stands up (towards z), 'h' lies flat (towards y)
export const slice = { v: (a) => [Math.cos(a), 0, Math.sin(a)], h: (a) => [Math.cos(a), Math.sin(a), 0] };

// strongest field, and how many times stronger than an antenna that sends the same power everywhere: 4π max / ∫ F² dΩ
export function analyse(kind, p) {
  const f = field(kind, p), dir = around(axisOf(kind, p)), n = kind === 'dish' ? 900 : 360, m = 72; let s = 0, max = 0;
  for (let i = 0; i < n; i++) { const th = PI * (i + 0.5) / n, w = Math.sin(th); for (let j = 0; j < m; j++) { const v = f(dir(th, 2 * PI * j / m)); s += v * v * w; max = Math.max(max, v); } }
  for (const c of ['v', 'h']) for (let i = 0; i < 3600; i++) max = Math.max(max, f(slice[c](PI * i / 1800)));
  return { f: (d) => f(d) / max, D: 4 * PI * max * max / (s * (PI / n) * (2 * PI / m)) };
}
// along a slice: the strongest direction, the width where half the power is left, the strongest lobe elsewhere (dB)
export function beam(f, cut, n = 7200) {
  const v = Array.from({ length: n }, (_, i) => f(slice[cut](2 * PI * i / n))), at = (i) => v[((i % n) + n) % n]; let k = 0; for (let i = 0; i < n; i++) if (v[i] > v[k] * (1 + 1e-9)) k = i;
  const half = at(k) * Math.SQRT1_2, go = (d) => { let i = 0; while (i < n && at(k + d * i) >= half) i++; return i; }, l = go(-1), r = go(1);
  if (l >= n) return { at: 0, width: 360, side: -Infinity };
  const dip = (d) => { let i = 1; while (i < n / 2 && at(k + d * (i + 1)) <= at(k + d * i) + 1e-9) i++; return i; }, dl = dip(-1), dr = dip(1); let side = 0; for (let i = dr; i < n - dl; i++) side = Math.max(side, at(k + i));
  const deg = 360 * k / n; return { at: deg > 180 ? deg - 360 : deg, width: (l + r - 1) * 360 / n, side: side > 1e-6 ? 20 * Math.log10(side / at(k)) : -Infinity };
}
