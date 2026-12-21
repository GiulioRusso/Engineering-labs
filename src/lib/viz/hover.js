// Reading a chart in the scene: hover it and a guide line shows x and the value of every curve there
// (bars and stems snap to the nearest one). Drawn in the DOM above the canvas, so it costs no render.
import * as THREE from 'three';
import { cssVar } from '../ui/theme.js';

const num = (v) => (Number.isFinite(v) ? String(Number(v.toPrecision(3))) : '—');
// "time t (s)" → ["time t", "s"]
const split = (t) => { const m = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(t || ''); return m ? [m[1], m[2]] : [t || 'x', '']; };

// y of a curve at x, or null when the curve is not a function of x there
// (short segments of a few points are drawing, not data; a straight line across the chart is data)
function valueAt(c, x, span) {
  const { xs, ys } = c, n = xs.length;
  if (n < 2 || (n < 6 && Math.abs(xs[n - 1] - xs[0]) < 0.5 * span) || x < xs[0] || x > xs[n - 1]) return null;
  if (c.mono === undefined) { c.mono = true; for (let i = 1; i < n; i++) if (xs[i] < xs[i - 1]) { c.mono = false; break; } }
  if (!c.mono) return null;
  let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (xs[m] <= x) a = m; else b = m; }
  const d = xs[b] - xs[a]; return d > 0 ? ys[a] + (ys[b] - ys[a]) * (x - xs[a]) / d : ys[b];
}

function attach(ctx) {
  const list = [], { stage } = ctx, el = stage.renderer.domElement, host = el.parentElement;
  const guide = document.createElement('div'), tip = document.createElement('div');
  guide.className = 'ch-guide'; tip.className = 'ch-tip'; guide.hidden = tip.hidden = true; host.append(guide, tip);
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3(), v = new THREE.Vector3();
  let last = null, shown = '';
  const px = (x, y, r) => { v.set(x, y, 0).project(stage.camera); return [(v.x + 1) / 2 * r.width, (1 - v.y) / 2 * r.height]; };
  const hide = () => { if (!tip.hidden) { tip.hidden = guide.hidden = true; shown = ''; } };
  function refresh() {
    if (!last) return hide();
    const r = el.getBoundingClientRect(), mx = last[0] - r.left, my = last[1] - r.top;
    ndc.set(2 * mx / r.width - 1, 1 - 2 * my / r.height); ray.setFromCamera(ndc, stage.camera);
    if (!ray.ray.intersectPlane(plane, hit)) return hide();
    const c = list.find((q) => q.visible() && hit.x >= q.box[0] && hit.x <= q.box[0] + q.box[2] && hit.y >= q.box[1] && hit.y <= q.box[1] + q.box[3]);
    if (!c) return hide();
    const [xr, yr] = c.ranges(), [X0, Y0, W, H] = c.box, s = c.series();
    let x = xr[0] + (hit.x - X0) / W * (xr[1] - xr[0]); const rows = [];
    // a marker or a bar near the pointer wins: its own coordinates
    let best = null; const tol = 14;
    for (const q of s) if (q.kind !== 'line') for (let i = 0; i < q.xs.length; i++) {
      const p = px(c.mx(q.xs[i]), c.my(q.ys[i]), r), d = q.kind === 'bar' ? Math.abs(p[0] - mx) : Math.hypot(p[0] - mx, p[1] - my);
      if (d < tol && (!best || d < best.d)) best = { d, q, i };
    }
    if (best) { x = best.q.xs[best.i]; rows.push([best.q.color, best.q.ys[best.i]]); }
    for (const q of s) if (q.kind === 'line' && rows.length < 7) { const y = valueAt(q, x, xr[1] - xr[0]); if (y !== null && Number.isFinite(y)) rows.push([q.color, y]); }
    if (!rows.length && !c.image()) return hide();
    const [xn, xu] = split(c.xTitle()), y = yr[0] + (hit.y - Y0) / H * (yr[1] - yr[0]);
    const html = `<div>${xn} = <b></b>${xu ? ` ${xu}` : ''}</div>`, key = `${xn}|${num(x)}|${rows.map((q) => q[0] + num(q[1])).join()}|${rows.length ? '' : num(y)}`;
    if (key !== shown) {
      shown = key; tip.innerHTML = html; tip.querySelector('b').textContent = num(x);
      if (rows.length) for (const [col, val] of rows) { const d = document.createElement('div'), i = document.createElement('i'); i.style.background = cssVar(col); d.append(i, num(val)); tip.append(d); }
      else { const d = document.createElement('div'); d.textContent = `${split(c.yTitle())[0] || 'y'} = ${num(y)}`; tip.append(d); }
    }
    const top = px(X0, Y0 + H, r), bot = px(c.mx(x), Y0, r);
    guide.style.cssText = `left:${bot[0]}px;top:${top[1]}px;height:${bot[1] - top[1]}px`; guide.hidden = tip.hidden = false;
    const left = mx + 16 + tip.offsetWidth > r.width ? mx - 14 - tip.offsetWidth : mx + 16;
    tip.style.left = `${left}px`; tip.style.top = `${Math.max(4, Math.min(r.height - tip.offsetHeight - 4, my + 14))}px`;
  }
  el.addEventListener('pointermove', (e) => { last = e.buttons || e.pointerType === 'touch' || ctx.handles.busy ? null : [e.clientX, e.clientY]; refresh(); });
  el.addEventListener('pointerleave', () => { last = null; hide(); });
  stage.afterRender.push(() => { if (last) refresh(); });
  return list;
}

export function hoverable(ctx, chart) { (ctx.chartHover ??= attach(ctx)).push(chart); }
