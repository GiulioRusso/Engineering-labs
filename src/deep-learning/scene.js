// What the deep-learning topics share: small pictures (digits, weights, answers over the plane), cells with numbers, and
// wires as thick as their weight.
import * as THREE from 'three';

export const POS = '--c-E', NEG = '--c-B', keep = () => { const m = {}; return (id, f) => (m[id] ??= f()); }, SUB = '₀₁₂₃₄₅₆₇₈₉';
export const num = (v, d = 2) => (Math.abs(v) < 5e-3 ? '0' : String(Number(v.toFixed(d))).replace('-', '−'));
export const wire = (c, a, b, w, full = 3, r = 0.075) => c.tube(a, b, 0.012 + r * Math.min(1, Math.abs(w) / full), w >= 0 ? POS : NEG);

// `count` square pictures of n × n texels, facing the viewer. set(i, x, z, size, key, f(row, column) → value, kind), row 0 on
// top; painted again only when the key changes. Kinds: 'ink' 0 … 1, 'sign' −1 … 1 (blue, yellow), 'class' 0 … 1 (blue to
// yellow), 'heat' 0 … 1 (red).
export function createPics(k, { parent, count, n, smooth = false, y = 0 } = {}) {
  const P = Array.from({ length: count }, () => { const f = k.group(parent), p = k.print({ nx: n, ny: n, parent: f, smooth }), b = k.box({ parent, color: '--ink-dim', opacity: 0.05 }); f.rotation.x = Math.PI / 2; f.position.y = -2.7 + y; f.visible = false; b.show(false); return { f, p, b, last: '' }; }), rgb = (v) => new THREE.Color(k.css(v)).convertLinearToSRGB().toArray();
  return { hide(from = 0) { for (let i = from; i < count; i++) { P[i].f.visible = false; P[i].b.show(false); } },
    set(i, x, z, s, key, f, kind = 'ink') {
      const q = P[i], ink = rgb('--ink'), a = rgb(NEG), b = rgb(kind === 'heat' ? '--c-north' : POS), K = `${key}|${kind}|${ink}|${a}`; q.f.visible = true; q.p.place(x - s / 2, x + s / 2, z - s / 2, z + s / 2); q.b.set(x - s / 2, x + s / 2, y + 0.02, y + 0.03, z - s / 2, z + s / 2); if (K === q.last) return; q.last = K;
      q.p.paint((c, r, o) => { const v = f(n - 1 - r, c), put = (h) => { o[0] = h[0]; o[1] = h[1]; o[2] = h[2]; }; if (kind === 'sign') { put(v < 0 ? a : b); return Math.min(1, Math.abs(v)); } if (kind === 'class') { for (let j = 0; j < 3; j++) o[j] = a[j] + Math.max(0, Math.min(1, v)) * (b[j] - a[j]); return 0.12 + 0.5 * Math.abs(2 * Math.max(0, Math.min(1, v)) - 1); } put(kind === 'heat' ? b : ink); return Math.max(0, Math.min(1, v)); });
    } };
}

// a table of numbers as tiles: cells(c, M, x, z, size, { full, nums, dim(r, k), y }) with (x, z) its top left corner
export function cells(c, M, x, z, s, { full = 1, nums = true, dim = () => false, y = 0, digits = 2 } = {}) {
  M.forEach((row, r) => row.forEach((v, i) => { const off = dim(r, i), px = x + (i + 0.5) * s, pz = z - (r + 0.5) * s; c.block([px, y, pz], s * 0.92, 0.16, s * 0.92, off ? c.blend('--panel', '--c-ref', 0.18) : c.blend('--c-ref', v < 0 ? NEG : POS, Math.min(1, Math.abs(v) / full))); if (nums && !off) c.text(num(v, digits), px, pz, 'white'); }));
}
// the edge of one tile, or of a block of w × h tiles
export function frame(c, x, z, s, r, i, color = '--accent', { w = 1, h = 1, y = -0.14, t = 0.028 } = {}) { const a = x + i * s, b = a + w * s, p = z - r * s, q = p - h * s, P = [[a, p], [b, p], [b, q], [a, q], [a, p]]; for (let j = 1; j < 5; j++) c.tube([P[j - 1][0], y, P[j - 1][1]], [P[j][0], y, P[j][1]], t, color); }
