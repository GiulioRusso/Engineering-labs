// What the analog topics share: numbers with units, a wave as a screen shows it, and a landscape for balls to roll on.
import { createCut } from '../physics/scene.js';
import { fmt, samples } from '../lib/viz/kit.js';

export const TAU = 2 * Math.PI, dB = (x) => 20 * Math.log10(Math.abs(x));
export const ohm = (r) => (r >= 1e6 ? `${fmt(r / 1e6)} MΩ` : r >= 1000 ? `${fmt(r / 1000)} kΩ` : `${fmt(r)} Ω`);
export const hz = (f) => (f >= 1e6 ? `${fmt(f / 1e6)} MHz` : f >= 1e3 ? `${fmt(f / 1e3)} kHz` : `${fmt(f)} Hz`);
export const ampere = (i) => { const a = Math.abs(i); return a >= 1 ? `${fmt(i)} A` : a >= 1e-3 ? `${fmt(i * 1e3)} mA` : a >= 1e-6 ? `${fmt(i * 1e6)} µA` : a >= 1e-9 ? `${fmt(i * 1e9)} nA` : a > 0 ? '≈ 0' : '0'; };
// the last `cycles` of f(phase), newest at the right edge
export const recent = (f, th, cycles = 2.5, n = 160) => samples(0, 1, n).map((q) => f(th - TAU * cycles * (1 - q)));
// how fast charges are drawn: small currents must still be seen to move
export const pace = (i, full, top = 2.6) => Math.sign(i) * top * Math.min(1, Math.abs(i) / full) ** 0.45;
// ground with a profile: set(f, x0, x1, bottom) with f(x) the height
export function createHill(k, { parent, color = '--c-ref', d = 0.8, n = 90 } = {}) {
  const c = createCut(k, { parent, color, d, y: 0.2 }); return { ...c, set(f, x0, x1, z0) { const x = samples(x0, x1, n); c.cut([[x0, z0], ...x.map((v) => [v, f(v)]), [x1, z0]]); } };
}
