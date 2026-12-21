import { fitView } from './fit.js';

const frame = { w: 800, h: 400, tan: 0.364 }, K = 200 / 0.364;
const ok = (c, m) => { if (!c) throw new Error(m); };
// pixels from the centre of the free area
const px = (it, { p, q }) => { const s = K / Math.hypot(...q.map((v, i) => v - p[i])); return [(it[0] - q[0]) * s, (it[1] - q[1]) * s]; };
const top = { p: [0, -0.01, 12], q: [0, 0, 0] };

export const tests = {
  'flat content fills the free area, margins included'() {
    const it = [[-5, 0, 0, 64, 4, 4, 4], [3, 2, 0, 4, 26, 4, 4], [3, -1, 0, 4, 26, 4, 44]], v = fitView(it, top, frame, { ortho: true, flat: true, zoomIn: 3, zoomOut: 3 });
    const a = px(it[0], v), b = px(it[1], v), c = px(it[2], v);
    ok(a[0] - 64 >= -400 && b[0] + 26 <= 400 && c[1] - 44 >= -200 && b[1] + 4 <= 200, 'content leaves the frame');
    ok(Math.abs(b[0] + 26 - 386) < 2 || Math.abs(b[1] + 4 - 186) < 2, `not filled: ${b}`);
  },
  'content beyond the frame of the preset never zooms out'() {
    const v = fitView([[-900, 0, 0, 4, 4, 4, 4], [900, 0, 0, 4, 4, 4, 4]], { p: [8, -8, 5], q: [0, 0, 0] }, frame, {});
    ok(v.d <= Math.hypot(8, 8, 5) + 1e-9, `d ${v.d}`);
  },
  'points next to the eye do not throw the camera away'() {
    const it = []; for (let i = 0; i < 60; i++) it.push([Math.sin(i) * 9, Math.cos(2 * i) * 9, (i % 7) * 1.2, 4, 4, 4, 4]);
    const v = fitView(it, { p: [5, -4.5, 5], q: [-1.6, 4.4, 0.3] }, frame, {}); ok(Math.hypot(...v.q) < 15 && v.d > 7, JSON.stringify(v.q));
  },
  'an empty scene keeps the preset'() { const v = fitView([], top, frame); ok(Math.abs(v.p[2] - 12) < 1e-9, 'moved'); },
};
