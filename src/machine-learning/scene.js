// What the machine-learning topics share: two colours for two classes, results kept once computed, and a crowd sorted by score.
import { Phi } from './roc/model.js';

export const CLS = ['--c-B', '--c-E'], keep = () => { const m = {}; return (id, f) => (m[id] ??= f()); };
// n scores that follow a bell curve around `mean`, evenly spread so that the counts agree with the formulas
const once = keep(), bell = (n) => once(n, () => Array.from({ length: n }, (_, i) => { let a = -6, b = 6; const p = (i + 0.5) / n; for (let s = 0; s < 40; s++) { const m = (a + b) / 2; if (Phi(m) < p) a = m; else b = m; } return (a + b) / 2; }));
// people standing on a line by their score: the negatives above it, the positives hanging below; the threshold splits
// both. crowd(c, { x0, x1, z, range, neg, pos, sep, t })
export function crowd(c, { x0, x1, z, range, neg, pos, sep, t }) {
  const X = (s) => x0 + (x1 - x0) * (s - range[0]) / (range[1] - range[0]), r = 0.042, w = 0.27, per = 3, nb = Math.floor((x1 - x0) / w);
  c.tube([x0, 0.2, z], [x1, 0.2, z], 0.02, '--c-ref');
  for (const [n, m, s, cols] of [[neg, 0, 1, ['--c-B', '--c-north']], [pos, sep, -1, ['--c-E', '--c-v']]]) { const bin = new Array(nb).fill(0); for (const q of bell(n)) { const v = q + m, i = Math.floor((X(v) - x0) / w); if (i < 0 || i >= nb) continue; const j = bin[i]++; c.ball([x0 + w * (i + 0.5) + ((j % per) - 1) * r * 2, 0, z + s * (0.1 + Math.floor(j / per) * r * 2)], r, cols[v > t ? 1 : 0]); } }
  c.tube([X(t), -0.1, z - 1.6], [X(t), -0.1, z + 2.9], 0.03, '--accent'); return X;
}
