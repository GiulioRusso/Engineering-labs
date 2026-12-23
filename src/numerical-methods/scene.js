// What the numerical-methods topics share: right digits drawn as bars and as tiles, a table of numbers, results kept.
export const keep = () => { const m = {}; return (id, f) => (m[id] ??= f()); };
export const digits = (e) => Math.max(0, Math.min(16, -Math.log10(Math.max(Math.abs(e), 1e-17))));
export const lin = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1 || 1));
// a number that fits on a tile
export const short = (v) => (!Number.isFinite(v) ? '?' : Math.abs(v) < 1e-12 ? '0' : Math.abs(v) >= 1e4 || Math.abs(v) < 1e-3 ? v.toExponential(0).replace('e+', 'e') : String(Number(v.toPrecision(3)))).replace('-', '−').replace('e-', 'e−');

// one bar per step, as long as the number of right decimals; (x, z) is the top left corner
export function digitBars(c, errors, k, x, z, { max = 12, width = 2.6, row = 0.27, color = '--c-I', title = 'right decimals after each step' } = {}) {
  c.text(title, x - 0.1, z + 0.32, '', 0); c.tube([x, 0, z + 0.1], [x, 0, z - row * errors.length], 0.018, '--c-ref');
  errors.forEach((e, i) => { if (i > k || !Number.isFinite(e)) return; const d = Math.min(max, digits(e)), w = Math.max(0.04, width * d / max), q = z - (i + 0.5) * row; c.block([x + w / 2, 0, q], w, 0.25, row * 0.72, i === k ? '--accent' : color); if (i === k) c.text(d >= max ? `${max} or more` : d.toFixed(1), x + w + 0.12, q, '--accent', 0); });
}
// a number written digit by digit, `good` of them right (green), the others wrong (red); (x, z) is the left end
export function digitTiles(c, v, good, x, z, { s = 0.42, n = 16 } = {}) {
  const [m, e] = v.toExponential(n - 1).split('e'), D = m.replace('-', '').replace('.', '').split('');
  D.forEach((d, i) => { const px = x + (i + 0.5) * s + (i ? 0.12 : 0); c.block([px, 0, z], s * 0.9, 0.2, s * 1.25, i < good ? '--c-v' : '--c-north'); c.text(d, px, z, 'white'); });
  c.text('.', x + s + 0.06, z - 0.12); const p = Number(e); c.text(v === 0 ? '' : p ? `× 10${String(p).replace(/./g, (q) => (q === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[q]))}` : '', x + n * s + 0.25, z, '', 0);
}
// 1.1·10⁻¹⁶: a very small or very large number in words a student reads
export const sci = (v, d = 2) => { if (v === 0 || (Math.abs(v) >= 1e-3 && Math.abs(v) < 1e4)) return String(Number(v.toPrecision(d))).replace('-', '−'); const [m, e] = v.toExponential(d - 1).split('e'); return `${m === '1' || m === '1.0' ? '' : `${m.replace('-', '−')}·`}10${String(Number(e)).replace(/./g, (q) => (q === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[q]))}`; };
