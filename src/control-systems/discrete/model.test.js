import { first, second, overshoot2, ticksTo2, mode, jury, ring, loop, maxGain, errorLeft, closedPoles, criticalGain, motorLoop, smoother, gains, trolley } from './model.js';
import { near, ok } from '../../lib/testing.js';

export const tests = {
  'first order: the difference equation y[n+1] = a y[n] + (1 − a) K'() {
    for (const a of [0.6, 0, -0.5, 1.1]) { let y = 0; for (let n = 0; n < 9; n++) { near(first(a, 2, n), y, 1e-9, `a = ${a}, n = ${n}`); y = a * y + (1 - a) * 2; } }
  },
  'second order: starts at rest, obeys its recursion, overshoots by r^(π/θ)'() {
    const r = 0.8, th = Math.PI / 4, y = (n) => second(r, th, n); near(y(0), 0, 1e-12, 'start'); ok(Math.abs(y(1e-5)) < 1e-9, 'at rest');
    for (let n = 2; n < 12; n++) near(y(n) - 1, 2 * r * Math.cos(th) * (y(n - 1) - 1) - r * r * (y(n - 2) - 1), 1e-12, 'recursion');
    near(y(4) - 1, overshoot2(r, th), 1e-12, 'peak after half a swing, 4 ticks'); near(overshoot2(r, th), 0.4096, 1e-12, '0.8⁴'); near(r ** ticksTo2(r), 0.02, 1e-12, '2 %');
  },
  'a mode is the real part of zⁿ'() { let z = [1, 0]; const p = [0.5, 0.6]; for (let n = 0; n < 6; n++) { near(mode(p, n), z[0], 1e-12, `n = ${n}`); z = [z[0] * p[0] - z[1] * p[1], z[0] * p[1] + z[1] * p[0]]; } },
  'Jury: the triangle is exactly where both poles are inside the circle'() {
    for (let a1 = -2.45; a1 < 2.5; a1 += 0.31) for (let a2 = -1.45; a2 < 1.5; a2 += 0.2) { const J = jury(a1, a2); ok(J.stable === (Math.max(...J.poles.map((p) => Math.hypot(...p))) < 1), `${a1}, ${a2}`); }
    ok(Math.abs(ring(-1, 0.5, 40)[40]) < 1e-5, 'inside: dies out'); ok(Math.abs(ring(-1, 1.1, 60)[60]) > 5, 'outside: grows');
  },
  'steered once per tick: the errors left, and the gain at which the loop breaks'() {
    const one = () => 1, run = (y, K, T, r = one, e = 60) => loop(y, K, T, r, e);
    near(1 - run(0, 3, 0.5).y.at(-1), errorLeft(0, false, 3), 1e-6, 'spring, step'); near(1 - run(1, 3, 0.5).y.at(-1), 0, 1e-6, 'free, step');
    const R = run(1, 2, 0.5, (t) => t), n = R.t.length - 20; near(R.t[n] - R.y[n], errorLeft(1, true, 2), 1e-6, 'free, ramp, at a tick');
    for (const type of [0, 1]) for (const T of [0.3, 1]) { const K = maxGain(type, T), big = (g) => Math.max(...run(type, g * K, T, one, 200 * T).y.slice(-200).map((v) => Math.abs(v - g * K / (1 + g * K)))); ok(big(0.97) < 2 && big(1.05) > 20, `type ${type}, T = ${T}`); }
  },
  'root locus: the poles leave the circle at the critical gain; time and poles agree'() {
    for (const T of [0.2, 0.5, 1]) { const K = criticalGain(T), r = (g) => Math.max(...closedPoles(T, g * K).map((p) => Math.hypot(...p))); near(r(1), 1, 1e-9, 'on the circle'); ok(r(0.95) < 1 && r(1.05) > 1, 'inside, then outside'); }
    const T = 0.5, K = 2, Y = motorLoop(T, K, 20).y.filter((_, i) => i % 20 === 0), [p] = closedPoles(T, K), s = 2 * p[0], q = p[0] ** 2 + p[1] ** 2;
    for (let n = 3; n < 12; n++) near(Y[n] - 1, s * (Y[n - 1] - 1) - q * (Y[n - 2] - 1), 1e-9, `tick ${n}`);
  },
  'smoother: gain 1 at rest, least at half the tick rate, the same again one turn later'() {
    near(smoother(0.8, 0).mag, 1, 1e-12, 'dc'); near(smoother(0.8, Math.PI).mag, 0.2 / 1.8, 1e-12, 'Nyquist'); near(smoother(0.8, 1).mag, smoother(0.8, 2 * Math.PI - 1).mag, 1e-12, 'mirror'); near(smoother(0.8, 1).mag, smoother(0.8, 1 + 2 * Math.PI).mag, 1e-12, 'repeats');
    let y = 0, top = 0; const w = 0.7; for (let n = 0; n < 4000; n++) { y = 0.8 * y + 0.2 * Math.cos(w * n); if (n > 500) top = Math.max(top, y); } near(top, smoother(0.8, w).mag, 1e-3, 'run in time');
  },
  'both poles at zero: there after exactly two ticks, and at rest'() {
    const T = 0.5, R = trolley(0, T, 4); near(gains(0, T).k1, 4, 1e-12, 'k1'); near(gains(0, T).k2, 3, 1e-12, 'k2'); near(R.y[40], 1, 1e-12, 'place'); near(R.v[40], 0, 1e-12, 'speed'); near(R.y.at(-1), 1, 1e-12, 'stays'); near(R.u[0], 1 / T ** 2, 1e-12, 'push');
    const S = trolley(0.6, T, 30), e = (n) => 1 - S.y[20 * n]; for (let n = 2; n < 12; n++) near(e(n), 1.2 * e(n - 1) - 0.36 * e(n - 2), 1e-9, 'double pole at 0.6');
  },
};
