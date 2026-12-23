// Lines that learn: squares on every miss, a ball rolling down the valley of the error, and an S-curve that turns a
// number into a probability.
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { createColumns } from '../../physics/scene.js';
import { lineData, lsq, sse, r2, gd, sig, logData, logLoss, newton } from './model.js';
import { CLS, keep } from '../scene.js';

const D = 10, STEPS = 200, LBEST = newton(logData());

export default {
  id: 'linear', title: 'Linear models', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { m: 0.3, c: 3, fit: false, outlier: false, lr: 0.01, scaled: false, w: 0.8, b: -4, lfit: false, separable: false },
  cases: [
    { id: 'least-squares', label: 'Least squares', controls: ['m', 'c', 'fit'], idea: 'Every point pulls on the line, and its miss counts as a square. The best line is the one with the smallest total red area.', plots: ['a'], set: { m: 0.3, c: 3, fit: false, outlier: false }, examples: [
      { id: 'best', label: 'The least-squares line', set: { fit: true } },
      { id: 'flat', label: 'A flat line at the mean: R² = 0', set: { m: 0, c: 4.11 } },
      { id: 'outlier', label: 'One outlier pulls it', set: { fit: true, outlier: true } },
    ] },
    { id: 'gradient', label: 'Gradient descent', controls: ['lr', 'scaled'], idea: 'Every line is a point on this map, and the colour is its error. Learning is rolling downhill: feel the slope, take a step, repeat.', plots: ['a'], set: { lr: 0.01, scaled: false, outlier: false }, examples: [
      { id: 'unstable', label: 'Step too large: it blows up', set: { lr: 0.032 } },
      { id: 'scaled', label: 'Scale the feature: six steps', set: { scaled: true, lr: 0.3 } },
    ] },
    { id: 'logistic', label: 'Logistic regression', controls: ['w', 'b', 'lfit'], idea: 'Some answers are only yes or no. The S-curve gives the chance of a yes, and a point is punished hard when the curve was sure and wrong.', plots: ['a'], set: { w: 0.8, b: -4, lfit: false, separable: false }, examples: [
      { id: 'lfit', label: 'Maximum likelihood fit', set: { lfit: true } },
      { id: 'separable', label: 'Perfectly separable data', set: { separable: true, w: 3, b: -15 } },
    ] },
  ],
  controls: [
    { title: 'Line y = m·x + c', show: (s) => s.case === 'least-squares', items: [
      { id: 'm', label: 'Slope m', unit: '', min: -1, max: 2, step: 0.01 }, { id: 'c', label: 'Intercept c', unit: '', min: -4, max: 8, step: 0.05 },
      { id: 'fit', label: 'Use the least-squares line', type: 'check' }, { id: 'outlier', label: 'Add an outlier', type: 'check' },
    ] },
    { title: 'Gradient descent', show: (s) => s.case === 'gradient', items: [
      { id: 'lr', label: 'Step size η', unit: '', min: 0.001, max: 1, log: true }, { id: 'scaled', label: 'Standardise x first', type: 'check' },
    ] },
    { title: 'p(y = 1) = σ(w·x + b)', show: (s) => s.case === 'logistic', items: [
      { id: 'w', label: 'Weight w', unit: '', min: -1, max: 5, step: 0.01 }, { id: 'b', label: 'Bias b', unit: '', min: -25, max: 5, step: 0.05 },
      { id: 'lfit', label: 'Use the best fit', type: 'check' }, { id: 'separable', label: 'Separable data', type: 'check' },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); let path = null, pk = '';
    C.on('least-squares gradient logistic', (g) => ({ c: createCircuit(k, { parent: g }), p: createPlate(k, { parent: g, id: 'pl' }), q: createPlate(k, { parent: g, id: 'pq' }), cols: createColumns(k, { parent: g }), sq: Array.from({ length: 25 }, () => k.box({ parent: g, color: '--c-north', opacity: 0.2 })) }));
    const tidy = (S) => { S.cols.show(false); S.q.show(false); S.sq.forEach((b) => b.show(false)); };
    const draw = {
      'least-squares'(S) {
        tidy(S); const P = lineData({ outlier: state.outlier }), L = lsq(P), [m, b] = state.fit ? [L.m, L.c] : [state.m, state.c], E = sse(P, m, b), best = sse(P, L.m, L.c), c = S.c, w = 5.6, u = w / 12; S.p.set(-2.6, 0, w, w, [-1, 11], [-4, 8]); S.p.paint('', null); c.begin();
        P.forEach(([x, y], i) => { const r = y - m * x - b, s = Math.abs(r), X0 = S.p.X(x), Zs = [S.p.Z(y), S.p.Z(y - r)].sort((q, v) => q - v), s0 = r > 0 ? -1 : 1, side = Math.abs(X0 + s0 * s * u + 2.6) > w / 2 ? -s0 : s0, X1 = X0 + side * s * u; S.sq[i].set(Math.min(X0, X1), Math.max(X0, X1), 0.1, 0.12, ...Zs); c.tube([X0, 0, S.p.Z(y)], [X0, 0, S.p.Z(y - r)], 0.02, '--c-north'); }); S.p.dots(c, P, '--c-B', 0.11); S.p.line(c, [-1, 11], [b - m, b + 11 * m], '--c-E', 0.055, 0);
        // all the squares poured into one
        const A = 3 / Math.sqrt(Math.max(86, E)), a = A * Math.sqrt(E), o = A * Math.sqrt(best), x0 = 1.8, z0 = -1.7; c.block([x0 + a / 2, 0.1, z0 + a / 2], a, 0.2, a, '--c-north'); c.block([x0 + o / 2, -0.1, z0 + o / 2], o, 0.2, o, '--c-v'); c.text(`all red squares together: ${fmt(E)}`, x0, z0 + a + 0.3, '--c-north', 0).text(`the best line: ${fmt(best)}`, x0, z0 - 0.3, '--c-v', 0).end();
        const x = samples(-1, 2, 151), mx = P.reduce((s, p) => s + p[0], 0) / P.length, my = P.reduce((s, p) => s + p[1], 0) / P.length; plots.a.draw({ xlim: [-1, 2], series: [{ x, y: x.map((q) => sse(P, q, my - q * mx)), color: '--c-north', label: 'red area vs slope of the line (at the best height)' }], markers: [{ x: m, y: E, color: '--c-E', r: 5 }] });
        hud.set('a', `y = ${fmt(m)}·x ${b < 0 ? '−' : '+'} ${fmt(Math.abs(b))}: red area ${fmt(E)}${E < best * 1.001 ? ', the smallest possible' : `, the best line has ${fmt(best)}`}`, E < best * 1.02 ? 'good' : 'bad'); hud.set('b', `R² = 1 − ${fmt(E)}/${fmt(E / (1 - r2(P, m, b)))} = ${fmt(r2(P, m, b))}: the share of the ups and downs that the line explains. Best slope = Σ(x − x̄)(y − ȳ)/Σ(x − x̄)² = ${fmt(L.m)}.`);
      },
      gradient(S, t) {
        tidy(S); const key = `${state.lr},${state.scaled}`, P = lineData(), L = lsq(P), n = P.length; if (key !== pk) { pk = key; path = gd(P, state.lr, STEPS, { scaled: state.scaled }); } const f = 40 ** (t / D) - 1, stp = clamp(f / 39) * (path.length - 1), i = Math.min(path.length - 1, Math.floor(stp)), [m, b, E] = path[i], c = S.c, best = sse(P, L.m, L.c) / n; S.p.set(-3.1, 0, 4.9, 4.9, [-1, 11], [-4, 8], { title: 'the line now' }); S.p.paint('', null); S.q.set(3, 0, 4.9, 4.9, [-1, 2], [-4, 8], { title: 'all lines, coloured by their error', x: 'slope across, height up' });
        const lo = Math.log10(best), hi = Math.log10(sse(P, 2, 8) / n); S.q.paint('loss', (x, y) => Math.round(14 * (Math.log10(sse(P, x, y) / n) - lo) / (hi - lo)) / 14, '--c-v', '--c-north', 0.75); c.begin(); S.p.dots(c, P, '--c-B', 0.1); S.p.line(c, [-1, 11], [b - m, b + 11 * m], '--c-E', 0.055); const gone = path.findIndex((q) => !S.q.inside(q[0], q[1])), Y = path.slice(0, Math.min(i, gone < 0 ? i : gone) + 1); S.q.line(c, Y.map((q) => q[0]), Y.map((q) => q[1]), '--ink', 0.028, 0); if (S.q.inside(m, b)) c.ball([S.q.X(m), -0.15, S.q.Z(b)], 0.17, '--accent'); c.ball([S.q.X(L.m), 0, S.q.Z(L.c)], 0.09, '--c-E'); c.text('best', S.q.X(L.m) + 0.2, S.q.Z(L.c) - 0.05, '', 0).end();
        const ys = path.map((q) => Math.log10(Math.max(q[2], 1e-9))); plots.a.draw({ xlim: [0, path.length - 1], ylim: [-0.5, Math.min(6, Math.max(2, ...ys))], cursor: i, series: [{ x: path.map((_, q) => q), y: ys, color: '--c-north', label: 'log₁₀ of the error vs steps' }] });
        hud.set('a', E > 1e3 ? `Step ${i}: every step jumps farther across the valley, and the error explodes` : `Step ${i}: slope ${fmt(m)} (best ${fmt(L.m)}), error ${fmt(E)} (best ${fmt(best)})`, E < best * 1.05 ? 'good' : E > 100 ? 'bad' : ''); hud.set('b', state.scaled ? 'x was shifted and scaled first: the valley is round for the learner, so the slope points straight at the best line.' : `The valley is narrow and long. A step larger than ${fmt(1 / (P.reduce((s, p) => s + p[0] ** 2 + 1, 0) / n), 2)} jumps out of it; a safe one crawls along its floor.`);
      },
      logistic(S) {
        tidy(S); const P = logData({ separable: state.separable }), { w, b } = state.lfit && !state.separable ? newton(P) : state, c = S.c, xb = -b / w; S.p.set(-1.6, 0, 8.4, 4.4, [-0.5, 10.5], [-0.15, 1.15], { x: 'x' }); S.p.paint(`${w},${b}`, (x) => sig(w * x + b), CLS[0], CLS[1], 0.3); c.begin(); const x = samples(-0.5, 10.5, 120); S.p.line(c, x, x.map((q) => sig(w * q + b)), '--c-v', 0.055, 0.05); const loss = P.map(([q, y]) => -Math.log(Math.max(1e-12, y ? sig(w * q + b) : 1 - sig(w * q + b))));
        P.forEach(([q, y], i) => { S.p.line(c, [q, q], [y, sig(w * q + b)], loss[i] > 0.7 ? '--c-north' : '--c-ref', 0.012 + 0.02 * Math.min(2, loss[i]), 0.1); c.ball([S.p.X(q), 0, S.p.Z(y)], 0.12, CLS[y]); }); if (Math.abs(w) > 1e-6 && xb > -0.4 && xb < 10.4) { S.p.line(c, [xb, xb], [-0.15, 1.15], '--ink-dim', 0.02); c.text('50 : 50', S.p.X(xb), 2.45); } c.text('yes', -6, S.p.Z(1), CLS[1], 1).text('no', -6, S.p.Z(0), CLS[0], 1).end(); const Lo = logLoss(P, w, b), Lb = state.separable ? 0 : logLoss(P, LBEST.w, LBEST.b); S.cols.set(3.9, -2, 3.4, Math.max(1, Lo), [['punishment', Lo, '--c-north'], ['best', Lb, '--c-v']], '', 1.3);
        const ws = samples(-1, 5, 151); plots.a.draw({ xlim: [-1, 5], ylim: [0, 3], series: [{ x: ws, y: ws.map((q) => Math.min(3.2, logLoss(P, q, -q * (Math.abs(w) > 1e-6 ? xb : 5)))), color: '--c-north', label: 'average punishment vs steepness w (same middle)' }], markers: [{ x: w, y: Math.min(3, Lo), color: '--c-E', r: 5 }] });
        const acc = P.filter(([q, y]) => (sig(w * q + b) > 0.5) === !!y).length / P.length; hud.set('a', `${fmt(100 * acc)} % on the right side, average punishment ${fmt(Lo)}${state.separable ? '' : ` (best possible ${fmt(Lb)})`}`, !state.separable && Lo < Lb * 1.03 ? 'good' : ''); hud.set('b', `Chance of yes = σ(${fmt(w)}·x ${b < 0 ? '−' : '+'} ${fmt(Math.abs(b))}), with σ(z) = 1/(1 + e^(−z)). Punishment = −ln(chance given to the true answer). ${state.separable ? 'The two groups do not mix, so a steeper curve is always better: it never stops growing.' : ''}`);
      },
    };
    return C.run(draw, { 'least-squares': 0, gradient: D, logistic: 0 });
  },
};
