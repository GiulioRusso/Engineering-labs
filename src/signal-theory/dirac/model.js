// The Dirac delta as the limit of a rectangle with area 1. Pure, no DOM.
export const height = (w) => 1 / w;
export const signal = (t) => 1 + 0.55 * Math.sin(1.1 * t) + 0.3 * Math.sin(2.7 * t + 1);
// ∫ x(t) · rect((t − t0)/w)/w dt: the average of x over the width w
export function pick(x, t0, w, n = 200) { let s = 0; for (let i = 0; i < n; i++) s += x(t0 - w / 2 + w * (i + 0.5) / n); return s / n; }
// a cart of mass 1 pushed with force 1/w from t = 0 to w: speed and position
export const speed = (t, w) => Math.min(1, Math.max(0, t / w));
export const place = (t, w) => (t <= 0 ? 0 : t < w ? t * t / (2 * w) : t - w / 2);
