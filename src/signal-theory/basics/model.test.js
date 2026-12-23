import { level, ink, cosines, sinc, tri, rect } from './model.js';
import { near } from '../../lib/testing.js';
const area = (f, a, b, n = 20000) => { let s = 0; for (let i = 0; i < n; i++) s += f(a + (b - a) * (i + 0.5) / n); return s * (b - a) / n; };
export const tests = {
  'a tap open for w seconds at rate q leaves q·w in the glass; emptying brings it back to zero'() {
    const g = { q: 0.5, t0: 1, w: 2 }; near(level(9, g), 1, 1e-12); near(level(2, g), 0.5, 1e-12); near(level(9, { ...g, drain: true }), 0, 1e-12); near(level(4, { ...g, drain: true }), 0.5, 1e-12);
  },
  'spreading ink keeps its amount'() { for (const t of [0.5, 2, 8]) near(area((x) => ink(x, t, 0.1), -12, 12), 1, 1e-6); },
  'many cosines from 0 to W add up to sinc(2Wt)'() { for (const t of [0.3, 0.8, 1.7]) near(cosines(t, 1, 400), sinc(2 * t), 1e-4); },
  'rectangle of width w and triangle of half width w have area w'() { near(area((t) => rect(t, 2), -4, 4), 2, 1e-3); near(area((t) => tri(t, 2), -4, 4), 2, 1e-6); },
};
