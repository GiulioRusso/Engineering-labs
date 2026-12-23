// Four balls race down the same landscape: plain descent, one with momentum, and two that change their stride on each axis.
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createCurve } from '../../lib/viz/curve.js';
import { createSurface } from '../../lib/viz/surface.js';
import { SURFACES, OPTS, run } from './model.js';

const COL = { gd: '--ink', momentum: '--c-B', rmsprop: '--c-v', adam: '--c-I' }, NAME = { gd: 'plain', momentum: 'momentum', rmsprop: 'RMSProp', adam: 'Adam' }, H = 2.2, N = 200, D = 12, Z0 = -0.9;

export default {
  id: 'optimizers', title: 'Optimizers on a loss surface', size: 5, plain: true, cam: 'hill', duration: D,
  cameras: { hill: { pos: [6.5, -8.5, 7], target: [0, 0, -0.2] }, top: { pos: [0, -0.01, 11] } },
  defaults: { surf: 'ravine', lr: 0.03, beta: 0.9, noise: 0, gd: true, momentum: true, rmsprop: true, adam: true },
  cases: [
    { id: 'ravine', label: 'Ravine', idea: 'Steep walls, a gentle floor. The plain ball bounces between the walls; the others find a way to run along the valley.', plots: ['a'], set: { surf: 'ravine', lr: 0.03 }, examples: [
      { id: 'zig', label: 'Larger step: GD zig-zags across', controls: ['lr'], set: { lr: 0.15 } },
      { id: 'blow', label: 'Too large: GD diverges', controls: ['lr'], set: { lr: 0.18 } },
    ] },
    { id: 'rosen', label: 'Banana valley', idea: 'The valley bends like a banana. Finding the floor is easy; walking along it to the lowest point takes patience.', plots: ['a'], set: { surf: 'rosen', lr: 0.01 }, examples: [
      { id: 'adam', label: 'Adam with a bigger step', controls: ['lr'], set: { lr: 0.05, gd: false, momentum: false, rmsprop: false } },
    ] },
    { id: 'saddle', label: 'Saddle point', idea: 'On a saddle the ground is flat, yet it is no valley: one way goes up, the other down. The slowest balls wait there longest.', plots: ['a'], set: { surf: 'saddle', lr: 0.05 }, examples: [
      { id: 'noise', label: 'Noisy gradients knock it off', controls: ['noise'], set: { noise: 0.5 } },
    ] },
    { id: 'wells', label: 'Two valleys', idea: 'Two valleys, one deeper than the other. Where a ball ends depends on its start, its stride and its speed.', plots: ['a'], set: { surf: 'wells', lr: 0.1 }, examples: [
      { id: 'mom', label: 'Momentum rolls over the ridge', controls: ['beta'], set: { beta: 0.95 } },
      { id: 'sgd', label: 'Noise: different runs, different valleys', controls: ['noise'], set: { noise: 1 } },
    ] },
  ],
  controls: [
    { title: 'Optimizers', items: [
      { id: 'lr', label: 'Learning rate η', unit: '', min: 0.001, max: 0.5, log: true }, { id: 'beta', label: 'Momentum β', unit: '', min: 0, max: 0.99, step: 0.01 }, { id: 'noise', label: 'Gradient noise', unit: '', min: 0, max: 2, step: 0.05 },
      { id: 'gd', label: 'Plain descent (white or black)', type: 'check' }, { id: 'momentum', label: 'Momentum (blue)', type: 'check' }, { id: 'rmsprop', label: 'RMSProp (green)', type: 'check' }, { id: 'adam', label: 'Adam (orange)', type: 'check' },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots, stage, scene } = ctx, k = createKit(ctx, { floor: Z0 - 0.4 }), C = k.cases(), surf = createSurface(scene, { nx: 90, ny: 90, x: [-3, 3], y: [-3, 3], opacity: 0.88 }), cont = createCurve(stage, { max: 20000, width: 1, color: '--ink-dim' }); let key = '', R = {}, map = null; surf.mesh.position.z = cont.object.position.z = Z0;
    C.on('ravine rosen saddle wells', (g) => ({ c: createCircuit(k, { parent: g, tubes: 900 }) }));
    const look = (S, t) => {
      const F = SURFACES[state.surf], q = `${state.surf},${state.lr},${state.beta},${state.noise}`, s = 3 / F.box, c = S.c; if (q !== key) { key = q; let lo = Infinity, hi = -Infinity; for (const x of samples(-F.box, F.box, 61)) for (const y of samples(-F.box, F.box, 61)) { const v = F.f(x, y); lo = Math.min(lo, v); hi = Math.max(hi, v); } const h = (v) => H * Math.log1p(Math.max(0, v - lo)) / Math.log1p(hi - lo); map = { h, lo }; surf.set((x, y) => h(F.f(x / s, y / s)), { map: 'viridis' }); cont.segments(surf.contours(samples(0.5, 13.5, 14).map((i) => H * i / 14), { lift: 0.012 })); R = Object.fromEntries(OPTS.map((o) => [o, run(F, o, { lr: state.lr, beta: state.beta, noise: state.noise, n: N })])); }
      const e = (N + 1) ** clamp(t / (D - 1.5)) - 1, i = Math.min(N, Math.floor(e)), ok = (p) => p && Number.isFinite(p[0]) && Math.abs(p[0]) <= F.box && Math.abs(p[1]) <= F.box, at = (p, l) => [p[0] * s, p[1] * s, Z0 + map.h(F.f(p[0], p[1])) + l]; c.begin(); const say = [];
      for (const o of OPTS) { if (!state[o]) { k.say(`o${o}`, ''); continue; } const P = R[o], gone = P.findIndex((p) => !ok(p)), end = Math.min(i, (gone < 0 ? P.length : gone) - 1); for (let j = 1; j <= end; j++) c.tube(at(P[j - 1], 0.03), at(P[j], 0.03), 0.022, COL[o]); const out = gone >= 0 && i >= gone; if (!out) { const p = P[end], n = P[end + 1], u = ok(n) ? e - i : 0, b = at(ok(n) ? [p[0] + u * (n[0] - p[0]), p[1] + u * (n[1] - p[1])] : p, 0.13); c.ball(b, 0.14, COL[o]); } say.push(`${NAME[o]} ${out ? 'flew out' : fmt(F.f(...P[end]) - map.lo)}`); } c.end();
      plots.a.draw({ xlim: [0, N], ylim: [-5, 2], cursor: i, series: OPTS.filter((o) => state[o]).map((o, j) => ({ x: R[o].map((_, n) => n), y: R[o].map((p) => (Number.isFinite(p[0]) ? Math.log10(Math.max(1e-6, F.f(...p) - map.lo + 1e-6)) : NaN)), color: COL[o], label: j ? NAME[o] : `log₁₀ of the height above the bottom vs steps: ${NAME[o]}` })) });
      hud.set('a', `Step ${i}, height above the bottom: ${say.join(', ')}`); hud.set('b', `Plain: step = −η·slope. Momentum: keep ${fmt(100 * state.beta)} % of the last step. RMSProp and Adam: divide by the usual size of the slope on each axis. η = ${fmt(state.lr)}. Heights are squeezed, so that steep and flat parts both show; the first steps are shown slowly.`);
    };
    const run0 = C.run({ ravine: look, rosen: look, saddle: look, wells: look }, { ravine: D, rosen: D, saddle: D, wells: D }), th = run0.theme; run0.theme = () => { cont.theme(); key = ''; th(); }; return run0;
  },
};
