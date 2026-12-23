// A square of the plane standing in front of the `flat` camera: a painted background, points and lines on it, all in its
// own units. Points and lines go through a lit drawing `c` (createCircuit).
//   const P = createPlate(k, { parent: g, id: 'p' }); P.set(-3, 0, 4.6, 4.6, [-3, 3], [-3, 3]); P.paint('key', (x, y) => 0 … 1);
//   P.dots(c, points, colour, radius); P.line(c, xs, ys, colour, radius);
import * as THREE from 'three';

export function createPlate(k, { parent, id = 'plate', nx = 90, ny = 90, opacity = 0.07 } = {}) {
  const g = k.group(parent), face = k.group(g), pic = k.print({ nx, ny, parent: face }), rim = k.box({ parent: g, color: '--ink-dim', opacity }); face.rotation.x = Math.PI / 2; face.position.y = -2.4;
  let b = [0, 0, 1, 1], R = [[0, 1], [0, 1]], last = '';
  const X = (v) => b[0] + b[2] * ((v - R[0][0]) / (R[0][1] - R[0][0]) - 0.5), Z = (v) => b[1] + b[3] * ((v - R[1][0]) / (R[1][1] - R[1][0]) - 0.5), inside = (x, y, e = 1e-9) => x >= R[0][0] - e && x <= R[0][1] + e && y >= R[1][0] - e && y <= R[1][1] + e;
  const api = {
    X, Z, inside, unX: (x) => R[0][0] + ((x - b[0]) / b[2] + 0.5) * (R[0][1] - R[0][0]), unY: (z) => R[1][0] + ((z - b[1]) / b[3] + 0.5) * (R[1][1] - R[1][0]),
    show(on) { g.visible = on; if (!on) for (const s of 'xyt') k.say(id + s, ''); },
    // middle, size, the units it covers, and the names: { title, x, y }
    set(x, z, w, h, rx, ry, { title = '', x: nameX = '', y: nameY = '' } = {}) { g.visible = true; b = [x, z, w, h]; R = [rx, ry]; pic.place(x - w / 2, x + w / 2, z - h / 2, z + h / 2); rim.set(x - w / 2, x + w / 2, 0.36, 0.38, z - h / 2, z + h / 2); k.say(`${id}t`, title, x, 0, z + h / 2 + 0.24); k.say(`${id}x`, nameX, x, 0, z - h / 2 - 0.24); k.say(`${id}y`, nameY, x - w / 2 - 0.15, 0, z, '', 1); return api; },
    // value 0 … 1 at each place, from colour a to colour b; computed once per key
    paint(key, f, a = '--c-B', c = '--c-E', alpha = 0.42) { const A = k.css(a), C = k.css(c), q = `${key}|${A}|${C}|${R.join()}|${b.join()}`; pic.show(!!f); if (!f || q === last) return api; last = q; const u = new THREE.Color(A).toArray(), v = new THREE.Color(C).toArray(); pic.paint((i, j, o) => { const s = Math.max(0, Math.min(1, f(R[0][0] + (i + 0.5) / nx * (R[0][1] - R[0][0]), R[1][0] + (j + 0.5) / ny * (R[1][1] - R[1][0])))); for (let n = 0; n < 3; n++) o[n] = u[n] + s * (v[n] - u[n]); return alpha * (0.35 + 0.65 * Math.abs(2 * s - 1)); }); return api; },
    dots(c, P, color, r = 0.08, y = 0) { for (const p of P) if (inside(p[0], p[1])) c.ball([X(p[0]), y, Z(p[1])], typeof r === 'function' ? r(p) : r, typeof color === 'function' ? color(p) : color); return api; },
    // pieces that leave the square are cut at its edge
    line(c, xs, ys, color, r = 0.035, y = 0.1) { let p = null; xs.forEach((x, i) => { const q = [x, ys[i]]; if (p && q.every(Number.isFinite) && p.every(Number.isFinite)) { let s = 0, e = 1; const d = [q[0] - p[0], q[1] - p[1]]; for (const n of [0, 1]) if (Math.abs(d[n]) < 1e-12) { if (p[n] < R[n][0] || p[n] > R[n][1]) e = -1; } else { const m = [(R[n][0] - p[n]) / d[n], (R[n][1] - p[n]) / d[n]].sort((u, v) => u - v); s = Math.max(s, m[0]); e = Math.min(e, m[1]); } if (s < e) c.tube([X(p[0] + s * d[0]), y, Z(p[1] + s * d[1])], [X(p[0] + e * d[0]), y, Z(p[1] + e * d[1])], r, color); } p = q; }); return api; },
  };
  return api;
}
