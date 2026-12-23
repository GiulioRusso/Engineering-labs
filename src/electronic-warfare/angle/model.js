// Finding the direction of a target by comparing the echo in two beams squinted by ±sq around the antenna
// axis. One after the other (sequential lobing, conical scan: the echo may change in between) or at the
// same instant (monopulse). Angles in degrees; pure, no DOM.
import { rng } from '../../lib/random.js';
import { lobes } from '../beams/model.js';

export const target = (t, amp) => amp * Math.sin(2 * Math.PI * t / 6);
// error ratio Δ/Σ → angle off the axis: for Gaussian beams Δ/Σ = tanh(θ·sq·2.773/bw²)
export const angleOf = (err, sq, bw) => Math.atanh(Math.max(-0.999, Math.min(0.999, err))) * bw * bw / (2.773 * sq);
// echo strength (amplitude) at look k: 1 on average, flickering by `fluct` (0–1)
export function flicker(k, fluct) { const r = rng(5003 + 97 * k); r(); return Math.max(0.12, 1 + fluct * (2 * r() - 1) * 1.3); }
// history of one run: a look every dt; mode 'both' compares two beams at the same instant, 'turn' uses the last look in each
export function track({ mode, amp, sq, bw, gain, fluct = 0, D = 12, dt = 0.1 }) {
  const out = []; let b = 0, A = 0, B = 0;
  for (let k = 0; k * dt <= D + 1e-9; k++) {
    const t = k * dt, th = target(t, amp), L = lobes(th, b, sq, bw), g = flicker(k, fluct), left = k % 2 === 0;
    if (mode === 'both') { A = g * L.A; B = g * L.B; } else if (k === 0) { A = L.A; B = L.B; } else if (left) A = g * L.A; else B = g * L.B;
    const err = (B - A) / (B + A || 1), off = angleOf(err, sq, bw); out.push({ t, th, b, A, B, left, err, meas: b + off, g });
    b += gain * Math.max(-bw, Math.min(bw, off));
  }
  return out;
}
