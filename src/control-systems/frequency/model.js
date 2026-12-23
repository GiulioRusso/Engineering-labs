// Corrective networks made of resistors and capacitors, and the loop they correct. Every factor in Bode form
// (1 + s/ω), so the gain is the gain at ω = 0. Pure, no DOM.
import { polymul, roots } from '../tf.js';

// R in ohm, C in farad. Lead: R1 ∥ C1 in series, R2 across the output. Lag: R1 in series, R2 + C2 across the output.
// Lead–lag: R1 ∥ C1 in series, R2 + C2 across the output. Returns num, den, the zeros and poles (rad/s) and the gain at ω = 0.
export function network(kind, { R1, R2, C1, C2 }) {
  if (kind === 'lead') { const a = R2 / (R1 + R2), t = R1 * C1; return { num: [a * t, a], den: [a * t, 1], z: [1 / t], p: [1 / (a * t)], dc: a }; }
  if (kind === 'lag') { const tz = R2 * C2, tp = (R1 + R2) * C2; return { num: [tz, 1], den: [tp, 1], z: [1 / tz], p: [1 / tp], dc: 1 }; }
  const t1 = R1 * C1, t2 = R2 * C2, den = [t1 * t2, t1 + t2 + R1 * C2, 1]; // both poles are real: the network is passive, RC only
  return { num: polymul([t1, 1], [t2, 1]), den, z: [1 / t2, 1 / t1].sort((a, b) => a - b), p: roots(den).map((r) => -r[0]).sort((a, b) => a - b), dc: 1 };
}
// the largest phase of one zero–pole pair (degrees, > 0 when the zero comes first) and where it is
export const bump = (z, p) => ({ phi: Math.asin((p - z) / (p + z)) * 180 / Math.PI, w: Math.sqrt(z * p) });

// L(s) = K · C(s) · G(s); s.comp chooses the network of the design: lead (cz, cp), lag (lz, lp), both, or none
export function loop(s, withComp = true) {
  let num = [s.K], den = [1];
  if (s.int) den = polymul(den, [1, 0]);
  den = polymul(den, [1 / s.w1, 1]);
  if (s.pole2) den = polymul(den, [1 / s.w2, 1]);
  if (s.zero) num = polymul(num, [1 / s.wz, 1]);
  if (withComp && ['lead', 'both'].includes(s.comp)) { num = polymul(num, [1 / s.cz, 1]); den = polymul(den, [1 / s.cp, 1]); }
  if (withComp && ['lag', 'both'].includes(s.comp)) { num = polymul(num, [1 / s.lz, 1]); den = polymul(den, [1 / s.lp, 1]); }
  return { num, den };
}
export const NYQ = { int: true, w1: 1, pole2: true, w2: 2, zero: false };
