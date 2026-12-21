// Frames a scene on what it shows: collect() lists the visible content as points with pixel margins,
// fitView() moves the preset's camera sideways and along its axis so that they fill the free area.
// Content beyond the preset's own frame (grounds, long rays) counts only up to its edge.
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const n = Math.hypot(...a) || 1; return a.map((v) => v / n); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// items: [x, y, z, left, right, top, bottom, keep?] (margins in px; keep: never cut at the frame).
// p, q: camera and target; w, h: free area in px; tan: of half the field of view.
export function fitView(items, { p, q }, { w, h, tan }, { ortho = false, flat = false, pad = 14, zoomIn = 1.6, zoomOut = 1 } = {}) {
  const f0 = q.map((v, i) => v - p[i]), d0 = Math.hypot(...f0), f = unit(f0), r = unit(cross(f, [0, 0, 1])), u = cross(r, f), K = h / 2 / tan;
  const X = flat ? Math.max(w, 1.3 * h) / 2 : w / 2, Y = h / 2, S = [];
  for (const it of items) {
    const v = [it[0] - q[0], it[1] - q[1], it[2] - q[2]], c = dot(v, f), z = ortho ? d0 : d0 + c; if (!(z > 0.45 * d0)) continue; // what is close to the eye cannot be framed
    const s = K / z, cut = (a, m) => (it[7] ? a : Math.max(-m, Math.min(m, a * s)) / s);
    S.push([cut(dot(v, r), X), cut(dot(v, u), Y), c, it]);
  }
  let ox = 0, oy = 0, d = d0, ext = [];
  if (S.length) for (let n = 0; n < 8; n++) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; ext = [];
    for (const [a, b, c, it] of S) {
      const s = K / Math.max(0.25 * d0, ortho ? d : d + c), x = (a - ox) * s, y = (b - oy) * s;
      if (x - it[3] < x0) { x0 = x - it[3]; ext[0] = it; } if (x + it[4] > x1) { x1 = x + it[4]; ext[1] = it; }
      if (y - it[6] < y0) { y0 = y - it[6]; ext[2] = it; } if (y + it[5] > y1) { y1 = y + it[5]; ext[3] = it; }
    }
    const hold = (v, m) => Math.max(-m * d0 / K, Math.min(m * d0 / K, v));
    ox = hold(ox + (x0 + x1) / 2 * d / K, X); oy = hold(oy + (y0 + y1) / 2 * d / K, Y);
    d = Math.max(d0 / zoomIn, Math.min(d0 * zoomOut, d * Math.max((x1 - x0) / (w - 2 * pad), (y1 - y0) / (h - 2 * pad))));
  }
  const Q = q.map((v, i) => v + ox * r[i] + oy * u[i]);
  return { q: Q, p: Q.map((v, i) => v - d * f[i]), d, ext };
}

const LAID = /\b(xt|yt|cap|xn|yn)\b/; // chart lettering: covered by the margins of its box
export function collect(scene, THREE) {
  const out = [], v = new THREE.Vector3(), M = new THREE.Matrix4(), add = (x, y, z, m, l = 4, r = l, t = l, b = l) => { v.set(x, y, z).applyMatrix4(m); if (Number.isFinite(v.x + v.y + v.z)) out.push([v.x, v.y, v.z, l, r, t, b]); };
  (function walk(o) {
    if (!o.visible || o.userData.noFit) return;
    const g = o.geometry, W = o.matrixWorld;
    if (o.isCSS2DObject) {
      const e = o.element, n = e.textContent.length; if (n && !LAID.test(e.className) && e.style.display !== 'none') { const w = n * 7 + 8, h = 18; add(0, 0, 0, W, w * o.center.x, w * (1 - o.center.x), h * o.center.y, h * (1 - o.center.y)); }
    } else if (o.isLineSegments2) {
      const a = g.attributes.instanceStart.data.array, n = Math.min(g.instanceCount, a.length / 6), s = Math.ceil(n / 250) || 1;
      for (let i = 0; i < n; i += s) { add(a[6 * i], a[6 * i + 1], a[6 * i + 2], W); add(a[6 * i + 3], a[6 * i + 4], a[6 * i + 5], W); }
    } else if (o.isInstancedMesh) {
      if (!g.boundingBox) g.computeBoundingBox(); const { min, max } = g.boundingBox, s = Math.ceil(o.count / 200) || 1;
      for (let i = 0; i < o.count; i += s) { o.getMatrixAt(i, M); if (Math.abs(M.determinant()) < 1e-18) continue; M.premultiply(W); add(min.x, min.y, min.z, M); add(max.x, max.y, max.z, M); }
    } else if (g?.attributes.position && o.material?.opacity !== 0) {
      const P = g.attributes.position, I = g.index, a = g.drawRange.start, n = Math.min(I ? I.count : P.count, a + g.drawRange.count), s = Math.ceil((n - a) / 200) || 1;
      for (let i = a; i < n; i += s) { const k = I ? I.getX(i) : i; add(P.getX(k), P.getY(k), P.getZ(k), W); }
    }
    for (const c of o.children) walk(c);
  })(scene);
  return out;
}
