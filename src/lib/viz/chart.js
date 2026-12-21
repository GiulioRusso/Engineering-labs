// A 2D chart drawn in the scene (crisp lines, tick labels): a box in world units mapping a data range.
// series are created on first use; curves are cut where they leave the range. Hovering reads the values.
import * as THREE from 'three';
import { createCurve } from './curve.js';
import { cssVar } from '../ui/theme.js';
import { colourize } from '../ui/colourize.js';
import { cmap } from './colormap.js';
import { niceStep } from './graph2d.js';
import { clip } from './clip.js';
import { roundPoints } from './points.js';
import { hoverable } from './hover.js';

const fmt = (v) => String(Number(v.toPrecision(3)));
const BAR = 5, PPU0 = 60; // stems at least BAR px wide are bars: square ends, and as wide as the zoom asks (PPU0 px per unit = nominal)

export function createChart(ctx, { box = [-4, -2.5, 8, 5], x = [0, 1], y = [-1, 1], xTitle = '', yTitle = '', z = 0, xTicks = true, yTicks = true, grid: showGrid = true, frame: showFrame = true } = {}) {
  const { stage, scene } = ctx, [X0, Y0, W, H] = box, curves = {}, labels = [], points = {}, images = {}, areas = {}, data = {};
  const frame = createCurve(stage, { max: 8, width: 1.4, color: '--ink-dim' }), grid = createCurve(stage, { max: 60, width: 1, color: '--line' });
  const zero = createCurve(stage, { max: 1, width: 1.2, color: '--ink-dim' });
  // a quiet card behind full charts sets them apart from the scene
  const card = showGrid && showFrame && xTicks ? new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ depthWrite: false })) : null;
  const paint = () => card?.material.color.set(cssVar('--scene')).lerp(new THREE.Color(cssVar('--panel')), 0.55);
  if (card) { card.position.set(X0 + W / 2, Y0 + H / 2, z - 0.01); card.renderOrder = -3; card.userData.noFit = true; paint(); scene.add(card); }
  // labels hang off the box by a side, so their gap to it is in pixels at any zoom
  const tx = ctx.label('', 'tick xt'), ty = ctx.label('', 'tick yt'), cap = ctx.label('', 'tick cap'); scene.add(tx, ty, cap);
  tx.center.set(0.5, 0); ty.center.set(1, 0.5); cap.center.set(0.5, 1);
  if (!xTicks) tx.element.style.paddingTop = '5px';
  let xName = '', yName = '', capText = '', yPad = -1, cats = null, boxes = false, catW = 60;
  const setY = (t) => { if (t === yName && ty.element.firstChild) return; yName = t; const sp = document.createElement('span'); sp.textContent = t; ty.element.replaceChildren(sp); };
  const setX = (t) => { if (t !== xName) { xName = t; tx.element.textContent = t; } };
  const setCats = (t) => { cats = / · /.test(t) && t.split(' · '); };
  setCats(xTitle); setX(xTitle); setY(yTitle);
  let xr = x, yr = y, drawn = '';
  const mx = (v) => X0 + W * (v - xr[0]) / (xr[1] - xr[0]), my = (v) => Y0 + H * (Math.max(yr[0], Math.min(yr[1], v)) - yr[0]) / (yr[1] - yr[0]);
  const catStyle = (l) => { l.element.style.maxWidth = l.element.className.includes('cat') ? `${Math.round(catW)}px` : ''; };
  const small = () => { cap.element.style.fontSize = capText.length * 6.6 > W * unit + 56 ? '11.5px' : ''; }; // a caption about to wrap shrinks first
  let unit = PPU0; stage.onScale((ppu) => { unit = ppu; cap.element.style.maxWidth = `${Math.round(W * ppu + 56)}px`; small(); catW = W * ppu / (xr[1] - xr[0]); labels.forEach(catStyle); });
  function axes() {
    const on = frame.object.visible, key = `${on}|${xr}|${yr}|${cats}|${boxes}`; if (key === drawn) return; drawn = key;
    frame.segments(showFrame ? [X0, Y0, z, X0 + W, Y0, z, X0, Y0, z, X0, Y0 + H, z] : []);
    for (const l of labels) l.visible = false;
    if (card) card.visible = on;
    let k = 0, wide = 0; const g = [], put = (t, px, py, side) => {
      if (!labels[k]) { labels[k] = ctx.label('', 'tick'); scene.add(labels[k]); }
      const l = labels[k]; l.element.textContent = t; l.element.className = `label3d tick ${side ? 'yn' : 'xn'}`; l.element.style.maxWidth = ''; l.center.set(side ? 1 : 0.5, side ? 0.5 : 0); l.position.set(px, py, z); l.visible = on; k++;
    };
    // 'a · b · c' as the x title names the bars 1, 2, 3 (or the slots of a range [0, n]) under the axis
    const first = xr[0] < 0 ? 0 : 1, named = cats && boxes && xTicks && Math.abs(xr[0]) < 1 && Math.abs(xr[1] - cats.length + 1 - first) < 0.95; catW = W * unit / (xr[1] - xr[0]);
    if (named) cats.forEach((t, i) => { const l0 = k; put(t, mx(i + (xr[0] === 0 && xr[1] === cats.length ? 0.5 : first)), Y0, 0); const l = labels[l0]; l.element.className += ' cat'; catStyle(l); });
    tx.element.style.visibility = named ? 'hidden' : '';
    const sx = niceStep(xr[1] - xr[0], 6), sy = niceStep(yr[1] - yr[0], 4);
    if (xTicks && !named && !(boxes && !xName)) for (let v = Math.ceil(xr[0] / sx - 1e-9) * sx; v <= xr[1] + 1e-9 * sx; v += sx) { const q = Math.abs(v) < 1e-9 * sx ? 0 : v; g.push(mx(q), Y0, z, mx(q), Y0 + H, z); put(fmt(q), mx(q), Y0, 0); }
    if (yTicks) for (let v = Math.ceil(yr[0] / sy - 1e-9) * sy; v <= yr[1] + 1e-9 * sy; v += sy) { const q = Math.abs(v) < 1e-9 * sy ? 0 : v; g.push(X0, my(q), z, X0 + W, my(q), z); const t = fmt(q); wide = Math.max(wide, t.length); put(t, X0, my(q), 1); }
    grid.segments(showGrid ? g : []);
    zero.object.visible = on && yr[0] < 0 && yr[1] > 0; if (zero.object.visible) zero.segments([X0, my(0), z, X0 + W, my(0), z]);
    const pad = (yTicks ? wide * 6.7 + 10 : 6); if (pad !== yPad) { yPad = pad; ty.element.style.paddingRight = `${pad}px`; }
    tx.position.set(X0 + W / 2, Y0, z); ty.position.set(X0, Y0 + H / 2, z); cap.position.set(X0 + W / 2, Y0 + H, z);
  }
  axes();
  if (z === 0) stage.fitBoxes.push({ box, x: xTicks, y: yTicks, visible: () => frame.object.visible });
  const curve = (key, o = {}) => {
    let c = curves[key]; if (c) return c;
    const bar = o.bar ? o.width : 0; c = curves[key] = createCurve(stage, { max: o.max || 2200, width: o.width || 2.4, color: o.color || '--c-B', dashed: o.dashed, butt: !!bar });
    c.bar = bar; if (bar) stage.onScale((ppu) => { c.material.linewidth = bar * Math.max(1, Math.min(2.5, ppu / PPU0)); });
    return c;
  };
  // the polyline cut at the edges of the box, as separate segments
  function clipped(xs, ys) {
    const p = [], z1 = z + 0.002;
    for (let i = 1; i < xs.length; i++) { const c = clip(xs[i - 1], ys[i - 1], xs[i], ys[i], xr, yr); if (c) p.push(mx(c[0]), my(c[1]), z1, mx(c[2]), my(c[3]), z1); }
    return p;
  }
  const api = {
    mx, my, box,
    range(nx, ny) { xr = nx || xr; yr = ny || yr; axes(); },
    // titles('x name (unit)', 'y name (unit): caption'): text after the first ': ' becomes the caption
    titles(a, b = '') { const i = b.indexOf(': '); let yn = i < 0 ? b : b.slice(0, i), c = i < 0 ? '' : b.slice(i + 2);
      // a description too long for the height of the axis becomes the caption above the chart
      if (yn.length > Math.max(12, Math.min(26, H * 11.5))) { c = c ? `${yn} — ${c}` : yn; yn = ''; } setCats(a); setX(a); setY(yn); axes(); if (c !== capText) { capText = c; small(); colourize(cap.element, c.replace(/[|–-]/g, '\u2060$&\u2060')); }
      const on = frame.object.visible; tx.visible = on && !!a; ty.visible = on && !!yn; cap.visible = on && !!c; },
    // two points joined by a very thick line are a bar
    line(key, xs, ys, o) { const bar = o?.width >= 8 && xs.length === 2 && (xs[0] === xs[1] || ys[0] === ys[1]), c = curve(key, bar ? { ...o, bar } : o); if (bar && !boxes && xs[0] === xs[1]) { boxes = true; axes(); } c.segments(clipped(xs, ys)); c.object.visible = true; data[key] = { kind: 'line', xs, ys, color: c.colorVar, on: c.object, guide: o?.dashed && xs.length < 6 }; return c; },
    stems(key, xs, ys, o = {}) {
      const w = o.width ?? 3, bar = w >= BAR, c = curve(key, { ...o, width: w, bar }), p = [], qx = [], qy = [], y0 = my(0);
      for (let i = 0; i < xs.length; i++) if (xs[i] >= xr[0] && xs[i] <= xr[1] && Number.isFinite(ys[i])) { p.push(mx(xs[i]), y0, z + 0.002, mx(xs[i]), my(ys[i]), z + 0.002); qx.push(xs[i]); qy.push(ys[i]); }
      if (bar && !boxes) { boxes = true; axes(); }
      c.segments(p); c.object.visible = true;
      if (!bar && w >= 1.5) api.dots(`${key}‿`, qx.length > 140 ? [] : qx, qy, { color: c.colorVar, size: 5 }); // samples: a stem with a head
      data[key] = { kind: 'bar', xs: qx, ys: qy, color: c.colorVar, on: c.object }; return c;
    },
    // the region between a curve and base (a number or another curve on the same xs), cut at the box
    area(key, xs, ys, { color = '--c-B', opacity = 0.35, base = 0 } = {}) {
      let A = areas[key];
      if (!A) { A = areas[key] = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide })); A.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(2400 * 18), 3)); A.frustumCulled = false; A.renderOrder = -1; A.userData.color = color; A.material.color.set(cssVar(color)); scene.add(A); }
      if (A.userData.color !== color) { A.userData.color = color; A.material.color.set(cssVar(color)); }
      const P = A.geometry.attributes.position, b = (i) => my(typeof base === 'number' ? base : base[i]), z1 = z + 0.001; let k = 0;
      for (let i = 1; i < xs.length && k < 2400 * 6; i++) {
        const u = xs[i - 1], v = xs[i]; if (!(u >= xr[0] - 1e-12 && v <= xr[1] + 1e-12 && Number.isFinite(ys[i - 1]) && Number.isFinite(ys[i]))) continue;
        const a = mx(u), c = mx(v), t0 = my(ys[i - 1]), t1 = my(ys[i]), b0 = b(i - 1), b1 = b(i);
        P.setXYZ(k++, a, b0, z1); P.setXYZ(k++, c, b1, z1); P.setXYZ(k++, c, t1, z1); P.setXYZ(k++, a, b0, z1); P.setXYZ(k++, c, t1, z1); P.setXYZ(k++, a, t0, z1);
      }
      P.needsUpdate = true; A.geometry.setDrawRange(0, k); A.visible = true;
    },
    // a solid bar from (x0, y0) to (x1, y1), for bars that do not start at 0 or are as wide as data
    rect(key, x0, x1, y0, y1, color = '--c-B', opacity = 0.85) { boxes = true; api.area(key, [x0, x1], [y1, y1], { color, opacity, base: y0 }); data[key] = { kind: 'bar', xs: [(x0 + x1) / 2], ys: [y0 === 0 || y1 === 0 ? y0 + y1 : y1], color, on: areas[key] }; axes(); },
    // heatmap filling the box: values[j * nx + i] (i along x, j along y) mapped by norm to [0, 1], then colormap
    image(key, values, nx, ny, { map = 'magma', norm = (v) => v, rgb = null, alpha = false } = {}) { // rgb(k, out): own colour per pixel (alpha: out[3] too)
      let I = images[key];
      if (!I || I.nx !== nx || I.ny !== ny) {
        if (I) { scene.remove(I.mesh); I.tex.dispose(); }
        const data = new Uint8Array(nx * ny * 4), tex = new THREE.DataTexture(data, nx, ny, THREE.RGBAFormat);
        tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex, depthWrite: false, transparent: alpha })); mesh.renderOrder = -2;
        mesh.position.set(X0 + W / 2, Y0 + H / 2, z - 0.004); scene.add(mesh);
        I = images[key] = { mesh, tex, data, nx, ny };
      }
      const out = [0, 0, 0, 1];
      for (let k = 0; k < nx * ny; k++) { if (rgb) rgb(k, out); else cmap(map, norm(values[k]), out); I.data[4 * k] = out[0] * 255; I.data[4 * k + 1] = out[1] * 255; I.data[4 * k + 2] = out[2] * 255; I.data[4 * k + 3] = alpha ? out[3] * 255 : 255; }
      I.tex.needsUpdate = true; I.mesh.visible = true;
    },
    // scatter: up to 4000 dots of one colour (square: true draws cells)
    dots(key, xs, ys, { color = '--c-B', size = 4, square = false } = {}) {
      let P = points[key];
      if (!P) { P = points[key] = new THREE.Points(new THREE.BufferGeometry(), square ? new THREE.PointsMaterial({ size, sizeAttenuation: false }) : roundPoints({ size: size + 1 })); P.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(4000 * 3), 3)); P.frustumCulled = false; P.renderOrder = 2; P.userData.color = color; P.material.color.set(cssVar(color)); scene.add(P); }
      const A = P.geometry.attributes.position, n = Math.min(4000, xs.length);
      for (let i = 0; i < n; i++) A.setXYZ(i, mx(xs[i]), my(ys[i]), z + 0.003);
      A.needsUpdate = true; P.geometry.setDrawRange(0, n); P.visible = true; data[`${key}·`] = { kind: 'dot', xs: Array.prototype.slice.call(xs, 0, n), ys, color, on: P };
    },
    hide(key) { for (const o of [curves[key]?.object, areas[key], points[`${key}‿`]]) if (o) o.visible = false; },
    clear() { for (const c of Object.values(curves)) c.object.visible = false; for (const o of [...Object.values(points), ...Object.values(areas)]) o.visible = false; for (const I of Object.values(images)) I.mesh.visible = false; },
    show(on) { for (const c of [frame, grid, zero]) c.object.visible = on; if (card) card.visible = on; if (!on) this.clear(); drawn = ''; axes(); tx.visible = on && !!xName; ty.visible = on && !!yName; cap.visible = on && !!capText; },
    theme() { for (const c of [frame, grid, zero, ...Object.values(curves)]) c.theme(); for (const o of [...Object.values(points), ...Object.values(areas)]) o.material.color.set(cssVar(o.userData.color)); paint(); },
  };
  hoverable(ctx, {
    box, mx, my, visible: () => frame.object.visible && (xTicks || yTicks), ranges: () => [xr, yr], xTitle: () => xName, yTitle: () => yName || capText,
    series: () => Object.values(data).filter((d) => d.on.visible && !d.guide), image: () => Object.values(images).some((I) => I.mesh.visible),
  });
  return api;
}
