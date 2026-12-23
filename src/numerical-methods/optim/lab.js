// Looking for the lowest point: a bracket that shrinks around it with one new look per step, and three walkers going down
// the same landscape in three ways.
import { createKit, KITCAMS, clamp, fmt, mix, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { F1, golden, PHI, quadratic, rosenbrock, descend } from './model.js';
import { digits, keep } from '../scene.js';

const NG = 14, ND = 40, D = 16, M = { gd: ['fixed step', '--c-I'], line: ['best step downhill', '--c-B'], newton: ['Newton', '--c-v'] };

export default {
  id: 'optim', title: 'Optimisation', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { f1: 'bowl', a: 0, b: 3, f2: 'bowl', kappa: 10, eta: 0.15, sx: 2.4, sy: 1.6, gd: true, line: true, newton: true },
  cases: [
    { id: 'golden', label: 'Golden section', idea: 'Look at two places inside. The lowest point cannot lie beyond the higher one, so cut that end off. One of the two looks can be used again.', plots: ['a'], set: {}, examples: [
      { id: 'kink', label: 'A kink: no derivative needed', controls: ['f1'], set: { f1: 'kink' } },
      { id: 'sine', label: '−sin x: the top of a hill', controls: ['f1'], set: { f1: 'sine' } },
    ] },
    { id: 'descent', label: 'Descent and Newton', idea: 'Three walkers go down into the same valley. Two only feel the slope under their feet; Newton also feels how the ground bends.', plots: ['a'], set: {}, examples: [
      { id: 'round', label: 'Round bowl (κ = 1): all easy', controls: ['kappa'], set: { f2: 'bowl', kappa: 1 } },
      { id: 'zigzag', label: 'κ = 50: line search zig-zags', controls: ['kappa'], set: { f2: 'bowl', kappa: 50, gd: false } },
      { id: 'big', label: 'Step too big: gradient descent diverges', controls: ['eta'], set: { f2: 'bowl', kappa: 10, eta: 0.21, line: false, newton: false } },
      { id: 'banana', label: 'Rosenbrock: Newton follows the valley', controls: ['sx', 'sy'], set: { f2: 'rosen', sx: -1.2, sy: 1, gd: false } },
    ] },
  ],
  controls: [
    { title: 'Minimise f(x)', show: (s) => s.case === 'golden', items: [
      { id: 'f1', label: 'f', type: 'select', options: Object.entries(F1).map(([k, v]) => [k, v.label]) },
      { id: 'a', label: 'Bracket from', unit: '', min: 0, max: 1.4, step: 0.05 }, { id: 'b', label: 'Bracket to', unit: '', min: 1.6, max: 3, step: 0.05 },
    ] },
    { title: 'Minimise f(x, y)', show: (s) => s.case === 'descent', items: [
      { id: 'f2', label: 'f', type: 'segmented', options: [['bowl', 'Elongated bowl'], ['rosen', 'Rosenbrock']] },
      { id: 'kappa', label: 'Bowl elongation κ', unit: '', min: 1, max: 100, log: true, show: (s) => s.f2 === 'bowl' },
      { id: 'eta', label: 'Fixed step η', unit: '', min: 0.0005, max: 0.5, log: true },
      { id: 'sx', label: 'Start x', unit: '', min: -2.5, max: 2.5, step: 0.05 }, { id: 'sy', label: 'Start y', unit: '', min: -1, max: 2.8, step: 0.05 },
      { id: 'gd', label: M.gd[0], type: 'check', color: M.gd[1] }, { id: 'line', label: M.line[0], type: 'check', color: M.line[1] }, { id: 'newton', label: M.newton[0], type: 'check', color: M.newton[1] },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); C.on('golden', (g) => ({ c: createCircuit(k, { parent: g }), p: createPlate(k, { parent: g, id: 'pl' }), q: createPlate(k, { parent: g, id: 'q' }) })); C.on('descent', (g) => ({ c: createCircuit(k, { parent: g }), p: createPlate(k, { parent: g, id: 'pl', nx: 150, ny: 120 }) }));
    const draw = {
      golden(S, t) {
        const F = F1[state.f1], Q = golden(F.f, state.a, state.b, NG + 1), f = Math.min(NG, t / (D - 1) * NG), i = Math.floor(f), u = f - i, s = Q[i], n = Q[i + 1], e = i < NG ? smooth((u - 0.45) / 0.45) : 0, c = S.c, xs = samples(0, 3, 160), ys = xs.map(F.f), lo = Math.min(...ys), hi = Math.max(...ys), p = 0.14 * (hi - lo), a = mix(s.a, n.a, e), b = mix(s.b, n.b, e);
        S.p.set(0, 1.05, 11, 2.9, [0, 3], [lo - p, hi + p / 2], { title: F.label }).paint('', null); S.q.set(0, -1.75, 11, 1.7, [0, 3], [-0.7, NG + 0.7], { x: 'every bracket so far, the newest at the bottom' }).paint('', null); c.begin(); S.p.line(c, xs, ys, '--c-B', 0.05); S.p.line(c, [a, b], [lo - p / 2, lo - p / 2], '--c-I', 0.09, 0); for (const x of [a, b]) S.p.line(c, [x, x], [lo - p, hi + p / 2], '--c-I', 0.015, 0.05);
        const drop = s.fc < s.fd; for (const [x, y, w] of [[s.c, s.fc, !drop], [s.d, s.fd, drop]]) { S.p.line(c, [x, x], [lo - p / 2, y], w ? '--c-north' : '--c-v', 0.02, 0); S.p.dots(c, [[x, y]], w ? '--c-north' : '--c-v', 0.15, -0.15); } for (let j = 0; j <= i; j++) S.q.line(c, [Q[j].a, Q[j].b], [NG - j, NG - j], j === i ? '--c-I' : '--c-B', j === i ? 0.05 : 0.035, 0); S.q.line(c, [F.min, F.min], [-0.7, NG + 0.7], '--c-v', 0.014, -0.1); c.end();
        const w = samples(0, NG, NG + 1); plots.a.draw({ xlim: [0, NG], cursor: i, series: [{ x: w, y: w.map((j) => Q[j].b - Q[j].a), color: '--c-I', label: 'width of the bracket vs step' }] }); hud.set('a', `Step ${i + 1}: the lowest point is between ${fmt(s.a, 5)} and ${fmt(s.b, 5)}`, 'good'); hud.set('b', `The red look is higher (${fmt(Math.max(s.fc, s.fd), 5)} against ${fmt(Math.min(s.fc, s.fd), 5)}), so everything beyond it goes. Each bracket is ${fmt(PHI)} of the one before: with this one ratio, the green look lands just where the next step needs it.`);
      },
      descent(S, t) {
        const F = state.f2 === 'bowl' ? quadratic(state.kappa) : rosenbrock, [X, Y] = F.view, key = `${state.f2},${state.f2 === 'bowl' ? state.kappa : 0}`, h = (x, y) => Math.log10(F.f([x, y]) + 1e-2), R = once(key, () => { let lo = 9, hi = -9; for (const x of samples(...X, 60)) for (const y of samples(...Y, 60)) { const v = h(x, y); lo = Math.min(lo, v); hi = Math.max(hi, v); } return [lo, hi]; }), c = S.c, w = 5 * (X[1] - X[0]) / (Y[1] - Y[0]);
        // a map with height lines: every second band a little darker
        S.p.set(-2, 0, Math.max(w, 5.6), 5, X, Y).paint(key, (x, y) => { const v = (h(x, y) - R[0]) / (R[1] - R[0]) * 14; return clamp(Math.floor(v) / 14 + (Math.floor(v) % 2 ? 0.03 : 0)); }, '--c-v', '--c-north', 0.55); const f = ND * Math.min(1, t / (D - 1)) ** 1.7, i = Math.floor(f), u = smooth(f - i), on = Object.keys(M).filter((m) => state[m]), P = Object.fromEntries(on.map((m) => [m, once(`${key},${state.sx},${state.sy},${m},${m === 'gd' ? state.eta : 0}`, () => descend(F, [state.sx, state.sy], ND, m, state.eta))])); c.begin();
        for (const [n, m] of on.entries()) { const q = P[m], a = q[Math.min(i, q.length - 1)], b = q[Math.min(i + 1, q.length - 1)], now = a.map((v, j) => mix(v, b[j], u)), T = [...q.slice(0, i + 1), now]; S.p.line(c, T.map((v) => v[0]), T.map((v) => v[1]), M[m][1], 0.03, -0.05 * n); if (T.length < 60) S.p.dots(c, T.slice(0, -1), M[m][1], 0.055, -0.05 * n); S.p.dots(c, [now], M[m][1], 0.16 - 0.02 * n, -0.2 - 0.1 * n); }
        S.p.dots(c, [F.min], '--ink', 0.08, 0.05); c.text('lowest point', S.p.X(F.min[0]), S.p.Z(F.min[1]) - 0.28); on.forEach((m, n) => { const q = P[m], at = q[Math.min(i, q.length - 1)], far = Math.hypot(at[0] - F.min[0], at[1] - F.min[1]), z = 1.7 - n * 1.3, L = Math.min(2.6, 2.6 * far / 3.2); c.text(M[m][0], 2.2, z + 0.34, M[m][1], 0); c.block([2.2 + Math.max(0.02, L) / 2, 0, z], Math.max(0.02, L), 0.3, 0.3, M[m][1]); c.text(far < 1e-6 ? 'arrived' : `${fmt(far, 2)} away`, 2.3 + L, z, M[m][1], 0); }); c.end();
        plots.a.draw({ xlim: [0, ND], ylim: [-12, 4], cursor: i, series: on.map((m, n) => { const e = P[m].map((v) => Math.max(-12, Math.log10(F.f(v) + 1e-30))); return { x: e.map((_, j) => j), y: e, color: M[m][1], label: n ? M[m][0] : `log₁₀ of the height vs step: ${M[m][0]}` }; }) });
        const wild = state.f2 === 'bowl' && state.gd && state.eta >= 2 / state.kappa; hud.set('a', wild ? `A step of ${fmt(state.eta)} is too long here: the walker jumps across the valley and lands higher each time` : `Step ${i}${state.f2 === 'bowl' ? `: the valley is ${fmt(state.kappa)} times steeper one way than the other` : ': a long, bent, narrow valley'}`, wild ? 'bad' : ''); hud.set('b', state.f2 === 'bowl' ? `A fixed step must stay below 2/${fmt(state.kappa)} = ${fmt(2 / state.kappa)}. Even the best step downhill zig-zags in a narrow valley. Newton assumes a bowl, and this is a bowl: one step.` : 'The slope points at the nearest wall, not along the valley, so walkers who only feel the slope bounce. Newton uses the bend of the ground and follows the valley.');
      },
    };
    return C.run(draw, { golden: D, descent: D });
  },
};
