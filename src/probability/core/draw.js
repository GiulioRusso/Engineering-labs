// Chart helpers shared by the statistics labs: filled histogram bars and a horizontal box plot.
import { quantile, median } from './model.js';

// bars over bin edges e[0..n] with heights h[0..n-1]: filled, with an outline
export function bars(ch, key, e, h, { color = '--c-B' } = {}) {
  const ox = [], oy = [], fx = [], fy = [];
  for (let i = 0; i < h.length; i++) { ox.push(e[i], e[i], e[i + 1], e[i + 1]); oy.push(0, h[i], h[i], 0); fx.push(e[i], e[i + 1]); fy.push(h[i], h[i]); }
  ch.area(`${key}f`, fx, fy, { color, opacity: 0.5 }); ch.line(`${key}o`, ox, oy, { color, width: 1.4 });
}
export const rect = (ch, key, ...a) => ch.rect(key, ...a);
export const hist = (v, lo, hi, n) => { const c = new Array(n).fill(0); for (const x of v) { const i = Math.floor((x - lo) / (hi - lo) * n); if (i >= 0 && i < n) c[i]++; } return c; };
export const edges = (lo, hi, n) => Array.from({ length: n + 1 }, (_, i) => lo + (hi - lo) * i / n);
// horizontal box plot at height y (half-height h): box Q1–Q3, median, whiskers to the last point within 1.5 IQR, outliers as dots
export function boxplot(ch, key, v, y, h, color = '--c-B') {
  const q1 = quantile(v, 0.25), q3 = quantile(v, 0.75), m = median(v), iqr = q3 - q1, lo = Math.min(...v.filter((x) => x >= q1 - 1.5 * iqr)), hi = Math.max(...v.filter((x) => x <= q3 + 1.5 * iqr));
  ch.line(`${key}b`, [q1, q3, q3, q1, q1], [y - h, y - h, y + h, y + h, y - h], { color, width: 2 });
  ch.line(`${key}m`, [m, m], [y - h, y + h], { color: '--accent', width: 3 });
  ch.line(`${key}w`, [lo, lo, lo, q1], [y - h / 2, y + h / 2, y, y], { color, width: 1.6 });
  ch.line(`${key}v`, [q3, hi, hi, hi], [y, y, y - h / 2, y + h / 2], { color, width: 1.6 });
  const out = v.filter((x) => x < lo || x > hi); ch.dots(`${key}o`, out, out.map(() => y), { color: '--c-north', size: 7 });
  return { q1, q3, m, lo, hi, iqr, out };
}
