// A line fitted again and again to new data, and a belief about a coin that moves with every toss.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { createColumns } from '../../physics/scene.js';
import { betaPdf } from '../core/model.js';
import { TRUE, lineData, regress, PRIORS, flips, posterior, wald } from './model.js';
import { area, coin, keep, lin, pct, pEq } from '../scene.js';

const D = 14, MORE = 24;

export default {
  id: 'models', title: 'Statistical models', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { kind: 'linear', n: 25, sigma: 1.5, prior: 'flat', p: 0.7, N: 100 },
  cases: [
    { id: 'regression', label: 'Regression inference', idea: 'Measure again and you get another line. The lines of many repetitions fill the green band: that is how well you know the line. Single points scatter much more: the pale band.', plots: ['a'], set: {}, examples: [
      { id: 'more', label: '200 points: the mean band shrinks, the prediction band does not', set: { n: 200 } },
      { id: 'curved', label: 'A curve fitted with a line', set: { kind: 'curved' } },
      { id: 'funnel', label: 'Noise growing with x', set: { kind: 'funnel', n: 80 } },
      { id: 'few', label: 'Five points', set: { n: 5 } },
    ] },
    { id: 'bayes', label: 'Bayesian update', idea: 'Your belief about a coin is a hill: high where you think the truth is. Every toss pushes it a little, heads to the right, tails to the left, and makes it narrower.', plots: ['a'], set: {}, examples: [
      { id: 'fair', label: 'Prior: probably fair', set: { prior: 'fair' } },
      { id: 'wrong', label: 'A confident, wrong prior', set: { prior: 'wrong' } },
      { id: 'few', label: 'Only 10 flips', set: { N: 10 } },
      { id: 'many', label: '1000 flips: the prior stops mattering', set: { prior: 'wrong', N: 1000 } },
    ] },
  ],
  controls: [
    { title: 'Data', show: (s) => s.case === 'regression', items: [
      { id: 'kind', label: 'Truth', type: 'select', options: [['linear', 'A line + noise'], ['curved', 'A curve + noise'], ['funnel', 'A line, noise growing with x']] },
      { id: 'n', label: 'Points', unit: '', min: 4, max: 300, log: true },
      { id: 'sigma', label: 'Noise σ', unit: '', min: 0.2, max: 5, step: 0.05 },
    ] },
    { title: 'Coin', show: (s) => s.case === 'bayes', items: [
      { id: 'prior', label: 'Prior belief', type: 'select', options: Object.entries(PRIORS).map(([k, v]) => [k, v.label]) },
      { id: 'p', label: 'True chance of heads', unit: '', min: 0.02, max: 0.98, step: 0.01 },
      { id: 'N', label: 'Flips', unit: '', min: 5, max: 1000, log: true },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); C.on('regression bayes', (g) => ({ c: createCircuit(k, { parent: g, blocks: 260 }), p: createPlate(k, { parent: g, id: 'pl' }), q: createPlate(k, { parent: g, id: 'qu' }), n: createColumns(k, { parent: g, id: 'nn', n: 2 }) }));
    const draw = {
      regression(S, t) {
        const n = Math.round(state.n), key = `${state.kind}${n},${state.sigma}`, Dt = once(`l${key}`, () => lineData(state.kind, n, state.sigma)), R = once(`r${key}`, () => regress(Dt.x, Dt.y)), more = once(`m${key}`, () => Array.from({ length: MORE }, (_, i) => { const q = lineData(state.kind, n, state.sigma, 200 + 7 * i); return { q, F: regress(q.x, q.y) }; })), c = S.c, P = S.p, Q = S.q; S.n.show(false); P.set(-2.5, 0, 6.6, 4.8, [0, 10], [-4, 16], { x: 'x', y: 'y' }).paint(key, (x, y) => { const d = Math.abs(y - R.fit(x)); return d < R.band(x, false) ? 1 : d < R.band(x, true) ? 0.5 : 0; }, '--panel', '--c-v', 0.45); c.begin(); const f = clamp((t - 1) / (D - 3)) * MORE, i = Math.min(MORE - 1, Math.floor(f)), on = f > 0 && f < MORE; more.slice(0, Math.floor(f) + (on ? 1 : 0)).forEach((m) => P.line(c, [0, 10], [m.F.fit(0), m.F.fit(10)], '--c-B', 0.013, 0.05)); if (on) P.dots(c, more[i].q.x.map((x, j) => [x, more[i].q.y[j]]).slice(0, 150), c.blend('--panel', '--c-B', 0.6), 0.05, 0); P.dots(c, Dt.x.map((x, j) => [x, Dt.y[j]]), '--c-I', n > 150 ? 0.05 : 0.085, -0.1); P.line(c, [0, 10], [R.fit(0), R.fit(10)], '--c-I', 0.045, -0.15);
        const rm = Math.max(3, ...R.res.map(Math.abs)) * 1.1; Q.set(3.6, 0.9, 4.3, 3, [0, 10], [-rm, rm], { title: 'how far each point is from the line', x: 'x' }).paint('', null); Q.line(c, [0, 10], [0, 0], '--c-I', 0.025); Dt.x.forEach((x, j) => { if (n < 100) Q.line(c, [x, x], [0, R.res[j]], '--c-north', 0.014); }); Q.dots(c, Dt.x.map((x, j) => [x, R.res[j]]), '--c-north', n > 150 ? 0.045 : 0.075, -0.1); c.text('orange: your data and your line', 1.45, -1.3, '--c-I', 0).text('blue: new data, new line, again and again', 1.45, -1.75, '--c-B', 0).text('green: 95 % for the line; pale: for one new point', 1.45, -2.2, '--c-v', 0).end();
        const ks = [...new Set(lin(4, n, Math.min(60, n - 3)).map(Math.round))], fs = once(`k${key}`, () => ks.map((m) => regress(Dt.x.slice(0, m), Dt.y.slice(0, m)))); plots.a.draw({ xlim: [4, Math.max(5, n)], ylim: [-1, 2.5], series: [{ x: ks, y: fs.map((q) => q.b), color: '--c-I', label: 'slope vs points used: best guess' }, { x: ks, y: fs.map((q) => q.ci[0]), color: '--c-v', label: '95 % range' }, { x: ks, y: fs.map((q) => q.ci[1]), color: '--c-v' }, { x: [4, Math.max(5, n)], y: [0, 0], color: '--c-north', dash: [5, 4], label: 'no relation' }] });
        const zero = R.ci[0] < 0 && R.ci[1] > 0; hud.set('a', state.kind === 'curved' ? `Slope ${fmt(R.b)}, and still the wrong model: the red dots form a valley` : `Slope ${fmt(R.b)}, probably between ${fmt(R.ci[0])} and ${fmt(R.ci[1])}${zero ? ': it could even be zero' : ` (truth ${TRUE.b})`}`, state.kind !== 'linear' || zero ? 'bad' : 'good'); hud.set('b', state.kind === 'funnel' ? 'The scatter grows with x, but the bands assume it is the same everywhere: too wide on the left, too narrow on the right.' : state.kind === 'curved' ? `R² = ${fmt(R.r2)} looks fine. Only the leftovers on the right betray that a line is not enough.` : `At x = 5 the line is known to ± ${fmt(R.band(5, false))}, a single new point only to ± ${fmt(R.band(5, true))}. More data narrow the first, not the second. Is there a slope at all? t = ${fmt(R.t)}, ${pEq(R.p)}.`);
      },
      bayes(S, t) {
        const P0 = PRIORS[state.prior], N = Math.round(state.N), F = once(`f${state.p}`, () => flips(state.p, 1000)), slow = Math.min(8, N), f = t < 7 ? Math.max(0, (t - 0.6) * slow / 6.4) : slow + (N - slow) * clamp((t - 7) / (D - 9)) ** 1.6, n = Math.min(N, Math.floor(f)), u = t < 7 && n < slow ? f % 1 : 1, h = F.slice(0, n).reduce((s, v) => s + v, 0), Q = posterior(P0, h, n), c = S.c, P = S.p, ps = samples(0.002, 0.998, 240), post = ps.map((p) => betaPdf(p, Q.a, Q.b)), pri = ps.map((p) => betaPdf(p, P0.a, P0.b)), top = Math.max(4, ...post, ...pri) * 1.12; S.q.show(false); P.set(1.5, 0.3, 8, 4.2, [0, 1], [0, top], { x: 'chance of heads' }).paint('', null); c.begin(); area(c, P, (p) => betaPdf(p, Q.a, Q.b), Q.ci[0], Q.ci[1], c.blend('--panel', '--c-I', 0.55), 70); P.line(c, ps, pri, '--c-B', 0.025, 0.05); P.line(c, ps, post, '--c-I', 0.05); P.line(c, [state.p, state.p], [0, top], '--c-v', 0.025, -0.05); P.dots(c, [[Q.mean, top * 0.03]], '--c-I', 0.13, -0.15);
        const next = n < N && u < 0.6 && t < 7 ? n : Math.max(0, n - 1); coin(c, -4.35, 1.35, 0.55, !!F[next], n < slow && t > 0.6 && u < 0.6 ? u / 0.6 : 0); c.text('truth', P.X(state.p) + (state.p > 0.9 ? -0.1 : 0.1), 2.2, '--c-v', state.p > 0.9 ? 1 : 0).text('blue: before the first toss', 5.4, 2.6, '--c-B', 1).end(); S.n.set(-5.1, -2, 1.5, Math.max(1, n), [['heads', h, '--c-E'], ['tails', n - h, '--c-B']], '', 1.1);
        const ks = [...new Set(lin(1, N, Math.min(N, 150)).map(Math.round))], run = once(`b${state.prior}${state.p}${N}`, () => { let a = 0, j = 0; return ks.map((m) => { while (j < m) a += F[j++]; return posterior(P0, a, m); }); }); plots.a.draw({ xlim: [1, N], ylim: [0, 1], cursor: Math.max(1, n), series: [{ x: ks, y: run.map((q) => q.mean), color: '--c-I', label: 'chance of heads vs tosses: best guess' }, { x: ks, y: run.map((q) => q.ci[0]), color: '--c-E', width: 1.2, label: '95 % belief' }, { x: ks, y: run.map((q) => q.ci[1]), color: '--c-E', width: 1.2 }, { x: [1, N], y: [state.p, state.p], color: '--c-v', dash: [5, 4], label: 'truth' }] });
        const ok = Q.ci[0] <= state.p && state.p <= Q.ci[1], w = n ? wald(h, n) : null; hud.set('a', `After ${n} toss${n === 1 ? '' : 'es'}: best guess ${fmt(Q.mean)}; with 95 % belief between ${fmt(Q.ci[0])} and ${fmt(Q.ci[1])}`, ok ? 'good' : 'bad'); hud.set('b', `Best guess = ${fmt(Q.w, 2)} · data + ${fmt(1 - Q.w, 2)} · first belief, which counts like ${P0.a + P0.b} tosses made beforehand. Beta(${P0.a}, ${P0.b}) becomes Beta(${Q.a}, ${Q.b}): add the heads to one number, the tails to the other.${w && n > 4 ? ` Without a first belief the usual interval is ${fmt(w[0])} to ${fmt(w[1])}.` : ''}`);
      },
    };
    return C.run(draw, { regression: D, bayes: D });
  },
};
