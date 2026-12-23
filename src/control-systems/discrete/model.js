// Discrete time: difference equations, one step per tick of a clock. Pure, no DOM.
// Polynomials in z, highest power first; complex numbers are [re, im].
import { roots, polyadd, polyscale, evalTF } from '../tf.js';

// first order: at every tick a share 1 − a of the distance that is left is covered
export const first = (a, K, n) => K * (1 - a ** n);
// a pair of poles r e^{±jθ}: the unit step response of the second-order system they come from, at tick n (n may be a fraction)
export function second(r, th, n) { const s = Math.log(r) / th; return 1 - r ** n * (Math.cos(th * n) - s * Math.sin(th * n)); }
export const overshoot2 = (r, th) => (r < 1 ? r ** (Math.PI / th) : 1);  // r multiplied by itself once per tick of half a swing
export const ticksTo2 = (r) => (r < 1 ? Math.log(0.02) / Math.log(r) : Infinity);
// what is left of a blow after n ticks, for a pair of poles and, if given, a real one
export const mode = ([x, y], n) => { const r = Math.hypot(x, y), th = Math.atan2(Math.abs(y), x); return r < 1e-9 ? (n < 1 ? 1 - n : 0) : r ** n * Math.cos(th * n); };

// z² + a1 z + a2: the three conditions of Jury's test and the poles
export function jury(a1, a2) { const c = [1 + a1 + a2, 1 - a1 + a2, 1 - a2]; return { c, stable: c.every((v) => v > 1e-12), poles: roots([1, a1, a2]) }; }
// a difference equation y[n] = −a1 y[n−1] − a2 y[n−2] left alone after y[0] = 1, y[−1] = 0
export function ring(a1, a2, N) { const y = [1]; let p = 0; for (let n = 1; n <= N; n++) { const v = -a1 * y[n - 1] - a2 * p; p = y[n - 1]; y.push(v); } return y; }

// A cart steered once per tick by a push proportional to the error, held in between. type 0: a cart held back by a spring,
// 1/(s + 1); type 1: a motor that runs at the speed it is told, 1/s. Exact between the ticks. ref(t): the mark
export function loop(type, K, T, ref, Tend, sub = 20) {
  const t = [], y = [], u = []; let x = 0;
  for (let n = 0; n * T < Tend - 1e-9; n++) {
    const h = K * (ref(n * T) - x);
    for (let i = 0; i < sub; i++) { const d = i * T / sub; t.push(n * T + d); y.push(type ? x + h * d : h + (x - h) * Math.exp(-d)); u.push(h); }
    x = type ? x + h * T : h + (x - h) * Math.exp(-T);
    if (Math.abs(x) > 1e4) break;
  }
  return { t, y, u };
}
export const maxGain = (type, T) => (type ? 2 / T : 1 / Math.tanh(T / 2));  // (1 + a)/(1 − a) with a = e^{−T}
export const errorLeft = (type, ramp, K) => (type ? (ramp ? 1 / K : 0) : ramp ? Infinity : 1 / (1 + K));

// the motor and cart 1/(s(s + 1)) seen once per tick, with the push held in between
export function plant(T) { const a = Math.exp(-T); return { num: [T - 1 + a, 1 - a - T * a], den: [1, -1 - a, a] }; }
export const closedPoles = (T, K) => { const G = plant(T); return roots(polyadd(G.den, polyscale(G.num, K))); };
export const criticalGain = (T) => { const a = Math.exp(-T); return (1 - a) / (1 - a - T * a); };   // the product of the poles reaches 1
// the same loop in time, exact between the ticks: position and speed of the cart
export function motorLoop(T, K, Tend, sub = 20) {
  const t = [], y = []; let p = 0, v = 0;
  for (let n = 0; n * T < Tend - 1e-9; n++) {
    const u = K * (1 - p), at = (d) => [p + u * d + (v - u) * (1 - Math.exp(-d)), u + (v - u) * Math.exp(-d)];
    for (let i = 0; i < sub; i++) { const d = i * T / sub; t.push(n * T + d); y.push(at(d)[0]); }
    [p, v] = at(T); if (Math.abs(p) > 1e4) break;
  }
  return { t, y };
}

// a smoother that keeps a share a of its old answer: y[n] = a y[n−1] + (1 − a) x[n], H(z) = (1 − a) z / (z − a)
export function smoother(a, w) { const [re, im] = evalTF({ num: [1 - a, 0], den: [1, -a] }, [Math.cos(w), Math.sin(w)]); return { mag: Math.hypot(re, im), ph: Math.atan2(im, re) }; }

// a trolley of 1 kg on ice, x'' = u, steered by u = −k1 (x − 1) − k2 v once per tick: gains that put both poles at p
export const gains = (p, T) => ({ k1: (1 - p) ** 2 / T ** 2, k2: (1 + (1 - p) ** 2 / 2 - p * p) / T });
export function trolley(p, T, Tend, sub = 20) {
  const { k1, k2 } = gains(p, T), t = [], y = [], u = [], v = []; let x = 0, s = 0;
  for (let n = 0; n * T < Tend - 1e-9; n++) {
    let f = k1 * (1 - x) - k2 * s; if (Math.abs(f) < 1e-9) f = 0;
    for (let i = 0; i < sub; i++) { const d = i * T / sub; t.push(n * T + d); y.push(x + s * d + f * d * d / 2); v.push(s + f * d); u.push(f); }
    x += s * T + f * T * T / 2; s += f * T;
  }
  return { t, y, v, u };
}
