// A graph as a real thing: a dark board that stands in the scene, with its grid, axes and numbers, and things that move on it.
import * as THREE from 'three';
import { fmt } from '../lib/viz/kit.js';
import { niceStep } from '../lib/viz/graph2d.js';

// place({ x: [a, b], y: [c, d], at: [X0, X1, Z0, Z1] }) puts the range on a rectangle of the scene; at(x, y, forward) is a point on it
export function createBoard(k, { parent, id = 'bd', back = true, depth = 0 } = {}) {
  const slab = back ? new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2), k.mat('--panel', 0.9)) : null, grid = k.curve({ parent, max: 120, width: 1, color: '--line' }), ax = k.curve({ parent, max: 4, width: 1.8, color: '--ink-dim' });
  if (slab) (parent || k.root).add(slab);
  let R = null, key = '', n = 0;
  const b = {
    sx: 1, sz: 1, inside: ([x, y]) => x >= R.x[0] - 1e-9 && x <= R.x[1] + 1e-9 && y >= R.y[0] - 1e-9 && y <= R.y[1] + 1e-9,
    at: (x, y, f = 0.06) => [R.at[0] + (x - R.x[0]) * b.sx, depth - f, R.at[2] + (y - R.y[0]) * b.sz],
    place(r, { numbers = true, titles = [] } = {}) {
      R = r; b.sx = (r.at[1] - r.at[0]) / (r.x[1] - r.x[0]); b.sz = (r.at[3] - r.at[2]) / (r.y[1] - r.y[0]); const q = JSON.stringify([r, numbers, titles]); if (q === key && n >= 0) { labels(numbers, titles); return b; } key = q;
      slab?.position.set((r.at[0] + r.at[1]) / 2, depth + 0.01, (r.at[2] + r.at[3]) / 2); slab?.scale.set(r.at[1] - r.at[0], 1, r.at[3] - r.at[2]);
      const s = [], tx = niceStep(r.x[1] - r.x[0], 8), ty = niceStep(r.y[1] - r.y[0], 5);
      for (let v = Math.ceil(r.x[0] / tx) * tx; v <= r.x[1] + 1e-9; v += tx) s.push(...b.at(v, r.y[0], 0.01), ...b.at(v, r.y[1], 0.01));
      for (let v = Math.ceil(r.y[0] / ty) * ty; v <= r.y[1] + 1e-9; v += ty) s.push(...b.at(r.x[0], v, 0.01), ...b.at(r.x[1], v, 0.01));
      grid.segments(s); const zx = Math.max(r.x[0], Math.min(r.x[1], 0)), zy = Math.max(r.y[0], Math.min(r.y[1], 0));
      ax.segments([...b.at(r.x[0], zy, 0.02), ...b.at(r.x[1], zy, 0.02), ...b.at(zx, r.y[0], 0.02), ...b.at(zx, r.y[1], 0.02)]); labels(numbers, titles); return b;
    },
    // cut a list of [x, y] at the edges of the board
    path(pts, f = 0.06) { const s = []; for (let i = 0; i + 1 < pts.length; i++) if (b.inside(pts[i]) && b.inside(pts[i + 1])) s.push(...b.at(...pts[i], f), ...b.at(...pts[i + 1], f)); return s; },
    line(m, q, f = 0.06) { return b.path(Array.from({ length: 401 }, (_, i) => { const x = R.x[0] + (R.x[1] - R.x[0]) * i / 400; return [x, m * x + q]; }), f); },
    fn(g, f = 0.06, steps = 400) { return b.path(Array.from({ length: steps + 1 }, (_, i) => { const x = R.x[0] + (R.x[1] - R.x[0]) * i / steps; return [x, g(x)]; }), f); },
  };
  function labels(numbers, [tx, ty] = []) {
    const st = niceStep(R.x[1] - R.x[0], 6), su = niceStep(R.y[1] - R.y[0], 4); let i = 0;
    if (numbers) { for (let v = Math.ceil(R.x[0] / st) * st; v <= R.x[1] + 1e-9; v += st) { const p = b.at(v, R.y[0]); k.say(`${id}${i++}`, fmt(v), p[0], p[1], p[2] - 0.2); } for (let v = Math.ceil(R.y[0] / su) * su; v <= R.y[1] + 1e-9; v += su) { const p = b.at(R.x[0], v); k.say(`${id}${i++}`, fmt(v), p[0] - 0.28, p[1], p[2]); } }
    for (let j = i; j < n; j++) k.say(`${id}${j}`, ''); n = i;
    const p = b.at(R.x[1], R.y[0]), q = b.at(R.x[0], R.y[1]); k.say(`${id}x`, tx || '', p[0] + 0.5, p[1], p[2] - 0.2); k.say(`${id}y`, ty || '', q[0], q[1], q[2] + 0.22);
  }
  return b;
}
