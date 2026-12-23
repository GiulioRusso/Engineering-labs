// Fitting a line: drag its two ends; every miss is drawn as a real square, and the best line has the least total area. The
// map on the right shows the total area for every possible line, and a ball that rolls down to the lowest point.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { createKnob } from '../../lib/viz/knob.js';
import { mean } from '../core/model.js';
import { points, sse, descent, linfit } from './model.js';
import { keep } from '../scene.js';

const XR = [0, 10], YR = [-1, 13], AR = [-4, 8], BRG = [-0.4, 1.6], X1 = 1, X2 = 9, D = 9;
const end = (k, kind) => { const P = points(kind), F = linfit(P.x, P.y); return F.a + F.b * k; };

export default {
  id: 'fit', title: 'Least squares', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: 0, loop: false,
  defaults: { data: 'clean', yl: 6, yr: 4, gd: false },
  cases: [
    { id: 'lsq', label: 'Least squares', idea: 'Drag the ends of the line. Each miss is drawn as a square. The best line is the one that leaves the least orange area in total.', plots: ['a'], set: {}, examples: [
      { id: 'best', label: 'The best line', set: { data: 'clean', yl: end(X1, 'clean'), yr: end(X2, 'clean'), gd: false } },
      { id: 'descent', label: 'Gradient descent finds it', set: { data: 'clean', yl: 7, yr: 4, gd: true } },
      { id: 'outlier', label: 'One outlier pulls the line', set: { data: 'outlier', yl: end(X1, 'outlier'), yr: end(X2, 'outlier'), gd: false } },
      { id: 'curve', label: 'Curved data: residuals tell', set: { data: 'curve', yl: end(X1, 'curve'), yr: end(X2, 'curve'), gd: false } },
    ] },
  ],
  controls: [
    { title: 'Data', items: [{ id: 'data', label: 'Points', type: 'segmented', options: [['clean', 'A line + noise'], ['outlier', 'One outlier'], ['curve', 'A curve']] }] },
    { title: 'Your line (or drag its two ends)', items: [
      { id: 'yl', label: `Height at x = ${X1}`, unit: '', min: -1, max: 13, step: 0.05 }, { id: 'yr', label: `Height at x = ${X2}`, unit: '', min: -1, max: 13, step: 0.05 },
      { id: 'gd', label: 'Let gradient descent move it', type: 'check', color: '--c-v' },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots, handles } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); C.on('lsq', (g) => ({ c: createCircuit(k, { parent: g }), p: createPlate(k, { parent: g, id: 'pl' }), q: createPlate(k, { parent: g, id: 'qu' }), n: [0, 1].map((i) => { const kn = createKnob(g, '--accent', 0.17); handles.add({ object: kn.group, axes: 'xz', hint: 'Drag the line', get: () => kn.get(), set: ([, , z]) => { state[i ? 'yr' : 'yl'] = clamp(-1 + (z + 2.3) / 4.8 * 14, ...YR); state.gd = false; ctx.setClock(0); ctx.requestUpdate(); ctx.panelSync(); } }); return kn; }) }));
    const draw = {
      lsq(S, t) {
        const { P, F, lo, hi } = once(state.data, () => { const P = points(state.data), F = linfit(P.x, P.y), all = samples(...AR, 30).flatMap((a) => samples(...BRG, 30).map((b) => Math.log(sse(P, a, b)))); return { P, F, lo: Math.log(sse(P, F.a, F.b)), hi: Math.max(...all) }; }), c = S.c, L = S.p, Q = S.q; let b = (state.yr - state.yl) / (X2 - X1), a = state.yl - b * X1, path = null; if (state.gd) { path = descent(P, a, b); const i = Math.round((path.length - 1) * clamp(t / (D - 1)) ** 2); path = path.slice(0, i + 1); [a, b] = path[i]; }
        const E = sse(P, a, b), Eb = sse(P, F.a, F.b), u = 4.8 / 14; L.set(-2.55, 0.1, 6.6, 4.8, XR, YR, { x: 'x', y: 'y' }).paint('', null); c.begin(); P.x.forEach((x, i) => { const z0 = L.Z(a + b * x), z1 = L.Z(P.y[i]), s = Math.abs(z1 - z0), left = L.X(x) + s > 0.75, m = L.X(x) + (left ? -s / 2 : s / 2); if (s > 0.01) c.block([m, 0.2, (z0 + z1) / 2], s, 0.05, s, c.blend('--panel', '--c-I', 0.6)); c.tube([L.X(x), -0.05, z0], [L.X(x), -0.05, z1], 0.03, '--c-north'); }); L.dots(c, P.x.map((x, i) => [x, P.y[i]]), '--c-B', 0.11, -0.1); L.line(c, XR, XR.map((x) => F.a + F.b * x), '--c-v', 0.025, 0); L.line(c, XR, XR.map((x) => a + b * x), '--accent', 0.045, -0.12);
        S.n.forEach((kn, i) => { const x = i ? X2 : X1; kn.set([L.X(x), -0.3, L.Z(clamp(a + b * x, ...YR))]); }); const cx = 3.4, w = 3.9; Q.set(cx, 0.75, w, 3.4, BRG, AR, { title: 'total area for every line', x: '→ slope,  ↑ height at x = 0' }).paint(state.data, (s, h) => clamp((Math.log(sse(P, h, s)) - lo) / (hi - lo)), '--c-v', '--panel', 0.8); if (path) Q.line(c, path.map((q) => q[1]), path.map((q) => q[0]), '--c-E', 0.03, -0.05); Q.dots(c, [[F.b, F.a]], '--c-v', 0.1, -0.1); c.ball([Q.X(clamp(b, ...BRG)), -0.25, Q.Z(clamp(a, ...AR))], 0.15, '--accent');
        const full = 3.7, k1 = Math.min(1, full * Eb / E), k2 = Math.min(full, full * 1); c.block([cx - w / 2 + k2 / 2, 0, -1.72], k2, 0.3, 0.26, '--c-I'); c.block([cx - w / 2 + full * Eb / E / 2, -0.1, -1.72], full * Eb / E, 0.32, 0.27, '--c-v'); c.text(`area left ${fmt(E)}; least possible ${fmt(Eb)}`, cx, -2.05).end();
        const bs = samples(...BRG, 120), mx = mean(P.x), my = mean(P.y); plots.a.draw({ xlim: BRG, cursor: clamp(b, ...BRG), series: [{ x: bs, y: bs.map((s) => sse(P, my - s * mx, s)), color: '--c-I', label: 'least total area vs slope' }] }); const sg = (v) => `${v < 0 ? '−' : '+'} ${fmt(Math.abs(v))}`, big = Math.max(...F.res.map((r) => r * r)); hud.set('a', `Your line y = ${fmt(a)} ${sg(b)}·x leaves an area of ${fmt(E)}, ${E / Eb < 1.005 ? 'the least possible' : `${fmt(E / Eb)} times the least possible`}`, E / Eb < 1.02 ? 'good' : ''); hud.set('b', state.data === 'outlier' ? `One far point owns ${fmt(100 * big / Eb, 2)} % of the area at the best line. Squares punish big misses, so this one point drags the line towards itself.` : state.data === 'curve' ? 'The best straight line still misses in a pattern: too low, too high, too low. These points want a curve.' : `Best line: y = ${fmt(F.a)} ${sg(F.b)}·x. Slope = Σ(x − x̄)(y − ȳ)/Σ(x − x̄)². It passes through the average point, and its misses add up to zero.`);
      },
    };
    return C.run(draw, { lsq: 0 }, { redo: 'gd', reset: () => queueMicrotask(() => { if (state.case === 'lsq') ctx.setClock(state.gd ? D : 0); }) });
  },
};
