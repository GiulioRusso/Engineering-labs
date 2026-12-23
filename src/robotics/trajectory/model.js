// The three laws of motion for one joint, and a glass of water carried along: the surface wants to stand square to the
// push it feels, and swings about that slope like a lightly damped pendulum. Pure, no DOM.
import { trapezoidal, cubic, quintic } from '../kin/model.js';

export const LAW = { trap: trapezoidal, cubic: (a, b, _v, tf, t) => cubic(a, b, tf, t), quintic: (a, b, _v, tf, t) => quintic(a, b, tf, t) };
export const W0 = 18, ZETA = 0.06, SPILL = 20 * Math.PI / 180; // sloshing of a glass (rad/s), its damping, the slope that reaches the rim
// slope of the water (rad) for an acceleration acc(t) in m/s² along the way; one value each dt
export function slosh(acc, T, dt = 0.002) {
  const out = []; let s = 0, v = 0; for (let t = 0; t <= T + 1e-9; t += dt) { out.push(s); const a = W0 * W0 * (Math.atan2(acc(t), 9.81) - s) - 2 * ZETA * W0 * v; v += a * dt; s += v * dt; } return out;
}
