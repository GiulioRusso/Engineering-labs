// The part of a segment inside the window [xa, xb] × [ya, yb] (Liang–Barsky), or null.
export function clip(x0, y0, x1, y1, [xa, xb], [ya, yb]) {
  const dx = x1 - x0, dy = y1 - y0, e = 1e-12; let a = 0, b = 1;
  if (!Number.isFinite(dx + dy + x0 + y0)) return null;
  for (const [d, q] of [[-dx, x0 - xa + e], [dx, xb - x0 + e], [-dy, y0 - ya + e], [dy, yb - y0 + e]]) {
    if (d === 0) { if (q < 0) return null; } else if (d < 0) a = Math.max(a, q / d); else b = Math.min(b, q / d);
  }
  return a <= b ? [x0 + a * dx, y0 + a * dy, x0 + b * dx, y0 + b * dy] : null;
}
// a path of [x, y] points as flat segments [x, y, z, …] cut at the window
export const clipPath = (pts, X, Y, z = 0) => pts.slice(1).flatMap((p, i) => { const c = clip(...pts[i], ...p, X, Y); return c ? [c[0], c[1], z, c[2], c[3], z] : []; });
