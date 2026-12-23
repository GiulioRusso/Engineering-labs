// Tiny Canvas 2D plotting kit: line series on one or two y axes, SI-prefixed ticks, a cursor, and a
// reading of every series under the pointer.
// Colours are CSS variable names, resolved at draw time so the theme toggle just redraws.
import { cssVar } from './theme.js';
import { prefixFor } from './format.js';

function niceTicks(lo, hi, n = 4) {
  const span = hi - lo || 1, raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}

function range(series, axis, xlim) {
  let lo = Infinity, hi = -Infinity;
  for (const s of series) {
    if ((s.axis || 0) !== axis) continue;
    for (let i = 0; i < s.x.length; i++) {
      if (s.x[i] < xlim[0] || s.x[i] > xlim[1]) continue;
      const v = s.y[i];
      if (Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    }
  }
  if (!(hi >= lo)) return [-1, 1];
  const top = Math.max(Math.abs(hi), Math.abs(lo));
  if (top < 1e-30) return [-1e-12, 1e-12];
  // constant up to round-off or a change below the tick resolution: draw it flat, not as magnified noise
  if (hi - lo < 2e-3 * top) { const c = (hi + lo) / 2; return c > 0 ? [0, 1.6 * c] : [1.6 * c, 0]; }
  const pad = (hi - lo) * 0.08;
  return [lo - pad, hi + pad];
}
const num = (v) => (Number.isFinite(v) ? String(Number(v.toPrecision(3))) : '—');
const FONT = '11.5px system-ui, -apple-system, "Segoe UI", sans-serif', MONO = '11px ui-monospace, SFMono-Regular, Menlo, monospace';

// index of the sample nearest to x (the samples need not be sorted: closed curves, loops)
function nearest(xs, x) { let k = 0, d = Infinity; for (let i = 0; i < xs.length; i++) { const e = Math.abs(xs[i] - x); if (e < d) { d = e; k = i; } } return k; }
const sorted = (xs) => { for (let i = 1; i < xs.length; i++) if (xs[i] < xs[i - 1]) return false; return true; };

export function createPlot(container, opts) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', opts.title);
  container.append(canvas);
  const ctx = canvas.getContext('2d');
  let last = null, w = 0, h = 0, px = null; // px: pointer x in the canvas
  new ResizeObserver(() => {
    const r = container.getBoundingClientRect(), dpr = Math.min(devicePixelRatio, 2);
    w = r.width; h = r.height;
    canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (last) draw(last);
  }).observe(container);
  canvas.addEventListener('pointermove', (e) => { px = e.offsetX; if (last) draw(last); });
  canvas.addEventListener('pointerleave', () => { px = null; if (last) draw(last); });

  function draw(d) {
    last = d;
    if (!w || !h) return;
    const ink = cssVar('--ink'), dim = cssVar('--ink-dim'), line = cssVar('--line');
    const two = d.series.some((s) => s.axis === 1);
    ctx.clearRect(0, 0, w, h);
    if (d.polar) return polar(d, { ink, dim, line });
    if (!d.series.some((s) => s.x.length) && !d.markers?.length) return; // nothing to plot in this case
    // x axis name: d.xlabel, or taken from a series label written as 'what (unit) vs x name (unit): note'
    let xName = d.xlabel; const legend = d.series.map((s) => { const l = s.label || '', k = l.indexOf(' vs '); if (k < 0) return l; const rest = l.slice(k + 4), c = rest.indexOf(': '); xName ??= c < 0 ? rest : rest.slice(0, c); return l.slice(0, k) + (c < 0 ? '' : ` — ${rest.slice(c + 2)}`); });
    const m = { l: 50, r: two ? 50 : 14, t: 24, b: 36 };
    const pw = w - m.l - m.r, ph = h - m.t - m.b;
    ctx.font = MONO;

    let xl = d.xlim; const X = (x) => m.l + (x - xl[0]) / (xl[1] - xl[0]) * pw;
    const yr = [d.ylim || range(d.series, 0, xl), two ? d.y2lim || range(d.series, 1, xl) : null];
    // equal: one unit is as long on both axes (a plan view stays round); the tighter axis is widened
    if (d.equal) {
      const sx = (xl[1] - xl[0]) / pw, sy = (yr[0][1] - yr[0][0]) / ph, grow = (r, h) => [(r[0] + r[1]) / 2 - h, (r[0] + r[1]) / 2 + h];
      if (sx < sy) xl = grow(xl, sy * pw / 2); else yr[0] = grow(yr[0], sx * ph / 2);
    }
    const Y = (v, a) => m.t + (1 - (v - yr[a][0]) / (yr[a][1] - yr[a][0])) * ph;

    if (d.shade) {
      ctx.fillStyle = cssVar('--panel-2');
      ctx.fillRect(X(d.shade[0]), m.t, X(d.shade[1]) - X(d.shade[0]), ph);
    }
    // grid + ticks
    ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.fillStyle = dim;
    const [xf, xp] = opts.xUnit ? prefixFor(Math.max(Math.abs(xl[0]), Math.abs(xl[1])) * (opts.xScale || 1)) : [1, ''];
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (const t of niceTicks(xl[0], xl[1], Math.max(2, Math.floor(pw / 70)))) {
      const x = X(t), s = String(Number((t * (opts.xScale || 1) / xf).toPrecision(3))), half = ctx.measureText(s).width / 2;
      ctx.beginPath(); ctx.moveTo(x, m.t); ctx.lineTo(x, m.t + ph); ctx.stroke();
      ctx.fillText(s, Math.min(x, w - half - 1), m.t + ph + 5);
    }
    xName ??= `${opts.xLabel}${xp || opts.xUnit ? ` (${xp}${opts.xUnit})` : ''}`; ctx.fillStyle = dim; ctx.font = FONT; ctx.fillText(xName, m.l + pw / 2, m.t + ph + 20); ctx.font = MONO;
    const axisLabels = [], scale = [];
    for (let a = 0; a < (two ? 2 : 1); a++) {
      // unitless axes are not prefix-scaled (a bare 'm' would read as a unit)
      const [f, p] = (a ? opts.y2Unit : opts.yUnit) ? prefixFor(Math.max(Math.abs(yr[a][0]), Math.abs(yr[a][1]))) : [1, ''];
      ctx.textAlign = a ? 'left' : 'right'; ctx.textBaseline = 'middle';
      for (const t of niceTicks(yr[a][0], yr[a][1], Math.max(2, Math.floor(ph / 32)))) {
        const y = Y(t, a);
        if (!a) { ctx.beginPath(); ctx.moveTo(m.l, y); ctx.lineTo(m.l + pw, y); ctx.stroke(); }
        ctx.fillText(String(Number((t / f).toPrecision(3))), a ? m.l + pw + 5 : m.l - 6, y);
      }
      const unit = (a ? opts.y2Unit : opts.yUnit) || '';
      axisLabels.push(unit ? `${p}${unit}` : ''); scale.push(f);
    }
    // zero line
    if (yr[0][0] < 0 && yr[0][1] > 0) {
      ctx.strokeStyle = dim; ctx.beginPath(); ctx.moveTo(m.l, Y(0, 0)); ctx.lineTo(m.l + pw, Y(0, 0)); ctx.stroke();
    }
    // series
    ctx.save();
    ctx.beginPath(); ctx.rect(m.l, m.t, pw, ph); ctx.clip();
    for (const s of d.series) {
      const a = s.axis || 0;
      ctx.strokeStyle = cssVar(s.color); ctx.lineWidth = s.width || 2; ctx.lineJoin = 'round'; ctx.setLineDash(s.dash || []);
      ctx.beginPath();
      let pen = false;
      for (let i = 0; i < s.x.length; i++) {
        const v = s.y[i];
        if (!Number.isFinite(v)) { pen = false; continue; }
        const x = X(s.x[i]), y = Y(v, a);
        pen ? ctx.lineTo(x, y) : ctx.moveTo(x, y); pen = true;
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
    if (d.cursor != null) {
      ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.globalAlpha = 0.7;
      ctx.beginPath(); ctx.moveTo(X(d.cursor), m.t); ctx.lineTo(X(d.cursor), m.t + ph); ctx.stroke();
      ctx.globalAlpha = 1;
      // where each curve is now
      for (const s of d.series) if (!s.dash && s.x.length > 8 && sorted(s.x) && d.cursor >= s.x[0] && d.cursor <= s.x[s.x.length - 1]) {
        const v = s.y[nearest(s.x, d.cursor)]; if (!Number.isFinite(v)) continue;
        ctx.fillStyle = cssVar(s.color); ctx.beginPath(); ctx.arc(X(d.cursor), Y(v, s.axis || 0), 3.2, 0, 2 * Math.PI); ctx.fill();
      }
    }
    for (const mk of d.markers || []) {
      // { x, y, color, r?, alpha?, ring? }: ring = hollow circle (a highlighted object)
      ctx.fillStyle = ctx.strokeStyle = cssVar(mk.color); ctx.globalAlpha = mk.alpha ?? 1; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(X(mk.x), Y(mk.y, mk.axis || 0), mk.r || 3.5, 0, 2 * Math.PI); mk.ring ? ctx.stroke() : ctx.fill(); ctx.globalAlpha = 1;
    }
    ctx.restore();
    // key: title, then a line sample and the name of each series
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    let x = 6;
    if (opts.title) { ctx.fillStyle = ink; ctx.font = '600 12px system-ui, sans-serif'; ctx.fillText(opts.title, x, 4); x += ctx.measureText(opts.title).width + 14; }
    ctx.font = FONT;
    d.series.forEach((s, i) => { if (s.label) s._leg = legend[i]; });
    for (const s of d.series) {
      if (!s.label) continue;
      const u = axisLabels[s.axis || 0]; let lab = u ? `${s._leg} (${u})` : s._leg;
      if (x + 60 > w) break;
      while (lab.length > 4 && x + 22 + ctx.measureText(lab).width > w - 4) lab = `${lab.slice(0, -2).trimEnd()}…`;
      ctx.strokeStyle = cssVar(s.color); ctx.lineWidth = 2.4; ctx.setLineDash(s.dash ? [4, 3] : []); ctx.beginPath(); ctx.moveTo(x, 10.5); ctx.lineTo(x + 16, 10.5); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = ink; ctx.fillText(lab, x + 21, 4); x += ctx.measureText(lab).width + 35;
    }
    // reading under the pointer
    if (px !== null && px >= m.l && px <= m.l + pw) {
      const at = xl[0] + (px - m.l) / pw * (xl[1] - xl[0]), rows = [];
      ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(px, m.t); ctx.lineTo(px, m.t + ph); ctx.stroke(); ctx.globalAlpha = 1;
      for (const s of d.series) if (rows.length < 5 && s.x.length > 1 && sorted(s.x) && at >= s.x[0] && at <= s.x[s.x.length - 1]) {
        const v = s.y[nearest(s.x, at)], a = s.axis || 0; if (!Number.isFinite(v)) continue;
        rows.push([cssVar(s.color), `${num(v / scale[a])}${axisLabels[a] ? ` ${axisLabels[a]}` : ''}`]);
        if (v >= yr[a][0] && v <= yr[a][1]) { ctx.fillStyle = cssVar(s.color); ctx.beginPath(); ctx.arc(px, Y(v, a), 3.4, 0, 2 * Math.PI); ctx.fill(); }
      }
      if (rows.length) {
        ctx.font = MONO; const head = `${num(at * (opts.xScale || 1) / xf)}`, bw = Math.max(ctx.measureText(head).width, ...rows.map((r) => ctx.measureText(r[1]).width + 13)) + 12, bh = 15 * (rows.length + 1) + 6, bx = px + 10 + bw > w ? px - 10 - bw : px + 10, by = m.t + 2;
        ctx.fillStyle = cssVar('--panel'); ctx.strokeStyle = line; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = dim; ctx.fillText(head, bx + 6, by + 5);
        rows.forEach(([c, t], i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(bx + 10, by + 26 + 15 * i, 3.4, 0, 2 * Math.PI); ctx.fill(); ctx.fillStyle = ink; ctx.fillText(t, bx + 19, by + 20 + 15 * i); });
      }
    }
  }
  // polar: { polar: dB from the centre to the rim, series: [{ x: degrees, y: dB }], markers, ticks: names at 0, 90, 180, 270° }
  // 0° points right, angles grow anticlockwise, as in the scene
  function polar(d, { ink, dim, line }) {
    const R = Math.max(10, Math.min(w / 2 - 34, (h - 24 - 34) / 2)), cx = w / 2, cy = 24 + 16 + R, at = (a, v) => { const r = R * Math.max(0, 1 + v / d.polar), q = a * Math.PI / 180; return [cx + r * Math.cos(q), cy - r * Math.sin(q)]; };
    ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.setLineDash([]); ctx.beginPath();
    for (let v = 0; v > -d.polar; v -= 10) { const r = R * (1 + v / d.polar); ctx.moveTo(cx + r, cy); ctx.arc(cx, cy, r, 0, 2 * Math.PI); }
    for (let a = 0; a < 180; a += 30) { ctx.moveTo(...at(a, 0)); ctx.lineTo(...at(a + 180, 0)); } ctx.stroke();
    for (const s of d.series) { ctx.strokeStyle = ctx.fillStyle = cssVar(s.color); ctx.lineWidth = 2; ctx.beginPath(); s.x.forEach((a, i) => ctx.lineTo(...at(a, s.y[i]))); ctx.closePath(); ctx.globalAlpha = 0.16; ctx.fill(); ctx.globalAlpha = 1; ctx.stroke(); }
    ctx.font = MONO; ctx.fillStyle = dim; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; for (let v = 0; v > -d.polar; v -= 10) if (R / d.polar * 10 > 17) ctx.fillText(num(v), ...at(75, v - 1.5));
    const n = d.ticks || ['0°', '90°', '180°', '270°']; ctx.fillText(n[0], cx + R + 5, cy); ctx.textAlign = 'right'; ctx.fillText(n[2], cx - R - 5, cy); ctx.textAlign = 'center'; ctx.fillText(n[1], cx, cy - R - 8); ctx.fillText(n[3], cx, cy + R + 9);
    for (const mk of d.markers || []) { ctx.fillStyle = cssVar(mk.color); ctx.beginPath(); ctx.arc(...at(mk.x, mk.y), mk.r || 4, 0, 2 * Math.PI); ctx.fill(); }
    ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.font = FONT; let x = 6;
    for (const s of d.series) if (s.label) { ctx.fillStyle = cssVar(s.color); ctx.fillRect(x, 9, 16, 2.4); ctx.fillStyle = ink; ctx.fillText(s.label, x + 21, 4); x += ctx.measureText(s.label).width + 35; }
  }
  return { draw, redraw: () => last && draw(last) };
}
