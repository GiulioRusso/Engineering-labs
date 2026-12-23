// A number computed from a sample is itself random: many samples and their results, a model pushed under the data, and a bag
// of data drawn from again and again.
import { createKit, KITCAMS, clamp, fmt, mix, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { mean, sd, tQ } from '../core/model.js';
import { POPS, STATS, sampling, MLE, original, bootstrap, percentileCI } from './model.js';
import { normPdf } from '../core/model.js';
import { area, keep, lin, pct, pile, scale } from '../scene.js';

const D = 14, SNAME = { mean: 'mean', median: 'median', sd: 'standard deviation' }, SHOW = 600;

export default {
  id: 'estimation', title: 'Estimation', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { pop: 'expo', n: 10, stat: 'mean', model: 'coin', nm: 20, p: 0.5, mu: 4, lam: 0.6, nb: 20, bstat: 'mean' },
  cases: [
    { id: 'sampling', label: 'Sampling distribution', idea: 'Take a sample, work out one number from it, and let it fall. Do it again with a new sample: the number is different every time. The pile shows how much you can trust one sample.', plots: ['a'], set: {}, examples: [
      { id: 'big', label: 'n = 40: half the spread of n = 10', set: { n: 40 } },
      { id: 'median', label: 'The median has one too', set: { stat: 'median', pop: 'normal', n: 30 } },
      { id: 'sd', label: 'The sd is biased low for small n', set: { stat: 'sd', n: 4 } },
      { id: 'uniform', label: 'Uniform parent, n = 3: already bell-shaped', set: { pop: 'uniform', n: 3 } },
    ] },
    { id: 'mle', label: 'Maximum likelihood', idea: 'Push the model under the data. Where would these data be least surprising? That is the best guess for the unknown number.', plots: [], set: {}, examples: [
      { id: 'peak', label: 'Coin: at the peak, p = 0.7', set: { model: 'coin', p: 0.7 } },
      { id: 'more', label: 'Coin: 4 × the flips, sharper peak', set: { model: 'coin', nm: 80, p: 0.7 } },
      { id: 'gauss', label: 'Measurements: the MLE is the mean', set: { model: 'gauss', mu: 6 } },
      { id: 'expo', label: 'Waiting times: λ = 1 / mean wait', set: { model: 'expo', lam: 0.28 } },
    ] },
    { id: 'bootstrap', label: 'Bootstrap', idea: 'You have only one sample. Put it in a bag, draw from it with putting back, and work out the number again. The spread of the answers shows how sure you can be.', plots: ['a'], set: {}, examples: [
      { id: 'median', label: 'The median: no simple formula', set: { bstat: 'median' } },
      { id: 'bigger', label: '80 values: narrower', set: { nb: 80 } },
      { id: 'tiny', label: 'Only 6 values: be careful', set: { nb: 6 } },
    ] },
  ],
  controls: [
    { title: 'Repeated samples', show: (s) => s.case === 'sampling', items: [
      { id: 'pop', label: 'Population', type: 'select', options: Object.entries(POPS).map(([k, v]) => [k, v.label]) },
      { id: 'stat', label: 'Statistic', type: 'segmented', options: [['mean', 'Mean'], ['median', 'Median'], ['sd', 'Sd']] },
      { id: 'n', label: 'Sample size n', unit: '', min: 2, max: 200, log: true },
    ] },
    { title: 'Model and data', show: (s) => s.case === 'mle', items: [
      { id: 'model', label: 'Model', type: 'select', options: Object.entries(MLE).map(([k, v]) => [k, v.label]) },
      { id: 'nm', label: 'Data points', unit: '', min: 5, max: 200, log: true },
      { id: 'p', label: 'Try p', unit: '', min: 0.01, max: 0.99, step: 0.01, show: (s) => s.model === 'coin' },
      { id: 'mu', label: 'Try μ', unit: '', min: 0, max: 10, step: 0.05, show: (s) => s.model === 'gauss' },
      { id: 'lam', label: 'Try λ', unit: '/min', min: 0.02, max: 1.5, step: 0.01, show: (s) => s.model === 'expo' },
    ] },
    { title: 'One sample', show: (s) => s.case === 'bootstrap', items: [
      { id: 'nb', label: 'Values in the sample', unit: '', min: 4, max: 200, log: true },
      { id: 'bstat', label: 'Statistic', type: 'segmented', options: [['mean', 'Mean'], ['median', 'Median']] },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); C.on('sampling mle bootstrap', (g) => ({ c: createCircuit(k, { parent: g, balls: 1100, blocks: 300 }), p: createPlate(k, { parent: g, id: 'pl' }), q: createPlate(k, { parent: g, id: 'qu' }) }));
    // first five slow rounds, then all of them quickly
    const pace = (t, M) => { const slow = t < 7.5, f = slow ? t / 1.5 : 5 + (M - 5) * clamp((t - 7.5) / (D - 9.5)) ** 1.5; return { slow, f, i: Math.min(M - 1, Math.floor(f)), u: slow ? f % 1 : 1 }; };
    const falling = (c, V, a, b, { slow, f, i, u }) => pile(c, V, { x0: -5.5, x1: 5.5, z: -2.25, h: 2.4, range: [a, b], bins: 64, shown: slow ? i + clamp((u - 0.6) / 0.4) * 1.2 : f, fly: slow ? 1.2 : 12, from: 0.75 });
    const draw = {
      sampling(S, t) {
        S.p.show(false); S.q.show(false); const P = POPS[state.pop], n = Math.round(state.n), key = `${state.pop}${n}${state.stat}`, V = once(`s${key}`, () => sampling(state.pop, n, state.stat, SHOW).values), few = once(`f${key}`, () => Array.from({ length: 5 }, (_, j) => sampling(state.pop, n, state.stat, j + 1).last)), th = state.stat === 'mean' ? P.mu : state.stat === 'median' ? P.med : P.sigma, se = sd(V), c = S.c, hi = P.hi, p = pace(t, SHOW); c.begin();
        const X = scale(c, -5.5, 5.5, 1.1, [0, hi], { n: 6, dz: 0.24 }), xs = samples(0, hi, 100), top = Math.max(...xs.map(P.pdf)); for (let j = 1; j < 100; j++) c.tube([X(xs[j - 1]), 0.2, 1.1 + 1.25 * P.pdf(xs[j - 1]) / top], [X(xs[j]), 0.2, 1.1 + 1.25 * P.pdf(xs[j]) / top], 0.022, '--c-ref'); const d = few[Math.min(4, p.i)], e = smooth(clamp((p.u - 0.35) / 0.25)); if (p.slow) d.forEach((v, j) => { if (v < hi && v > 0) c.ball([state.stat === 'sd' ? X(v) : mix(X(v), X(V[p.i]), e), -0.1, 1.23], n > 30 ? 0.07 : 0.11, '--c-I'); });
        c.text(P.label.toLowerCase(), 5.5, 2.5, '', 1); const Y = scale(c, -5.5, 5.5, -2.25, [0, hi], { n: 6 }); falling(c, V, 0, hi, p); if (p.slow && p.u > 0.6) c.text(`${SNAME[state.stat]} ${fmt(V[p.i])}`, Y(V[p.i]) + 0.25, 0.45, '--c-B', 0); c.tube([Y(th), -0.2, -2.25], [Y(th), -0.2, 0.55], 0.03, '--c-v'); c.text('truth', Y(th), 0.72, '--c-v').end();
        const ns = [2, 3, 5, 8, 12, 20, 30, 50, 80, 130, 200], E = once(`e${state.pop}${state.stat}`, () => ns.map((m) => sd(sampling(state.pop, m, state.stat, 300, 77).values))); plots.a.draw({ xlim: [2, 200], ylim: [0, Math.max(...E) * 1.1], cursor: n, series: [{ x: ns, y: E, color: '--c-B', label: `spread of the ${SNAME[state.stat]} vs numbers in a sample` }] }); const m = mean(V), low = state.stat === 'sd' && m / P.sigma < 0.95; hud.set('a', `Samples of ${n}: the ${SNAME[state.stat]} is ${fmt(m)} ± ${fmt(se)}, the truth ${fmt(th)}`, low ? 'bad' : 'good'); hud.set('b', `This ± is the standard error. ${state.stat === 'mean' ? `For the mean it is σ/√n = ${fmt(P.sigma)}/√${n} = ${fmt(P.sigma / Math.sqrt(n))}: four times the data, half the spread.` : state.stat === 'sd' ? 'Small samples seldom contain the rare far values, so their standard deviation is on average too small.' : 'The median has one too. For bell-shaped data it is about 1.25 times that of the mean.'}`);
      },
      mle(S) {
        const A = MLE[state.model], n = Math.round(state.nm), Dt = once(`m${state.model}${n}`, () => A.data(n)), coinM = state.model === 'coin', gs = state.model === 'gauss', th = coinM ? state.p : gs ? state.mu : state.lam, hat = A.hat(Dt), se = A.se(Dt, hat), c = S.c, P = S.p, Q = S.q, ref = A.ll(Dt, hat), rel = Math.exp(A.ll(Dt, th) - ref), name = coinM ? 'p' : gs ? 'μ' : 'λ'; c.begin();
        if (coinM) { P.show(false); const s = Math.min(0.42, 6.2 / Math.min(n, 40)), row = Math.ceil(n / Math.ceil(n / 25)), w = Math.min(s, 6 / row); for (let i = 0; i < n; i++) c.ball([-5.6 + (i % row + 0.5) * w, 0, 1.9 - Math.floor(i / row) * w], w * 0.42, (i * 7) % 10 < 7 && i < n ? (i < Dt.h ? '--c-E' : '--c-B') : i < Dt.h ? '--c-E' : '--c-B'); c.text(`the data: ${Dt.h} heads, ${n - Dt.h} tails`, -5.6, 2.35, '', 0); const z = -2, H = 2.2; [['heads', Dt.h / n, th, '--c-E'], ['tails', 1 - Dt.h / n, 1 - th, '--c-B']].forEach(([m, a, b, col], i) => { const x = -4.8 + i * 2.8; c.block([x, 0, z + H * a / 2], 0.7, 0.4, Math.max(0.02, H * a), col); c.block([x + 0.85, 0, z + H * b / 2], 0.7, 0.4, Math.max(0.02, H * b), '--c-I'); c.text(m, x, z - 0.24, col).text('model', x + 0.85, z - 0.24, '--c-I'); }); } else { const hi = gs ? 12 : 15, f = gs ? (x) => normPdf(x, th, 2) : (x) => th * Math.exp(-th * x), top = gs ? 0.24 : Math.max(0.45, th * 1.08); P.set(-2.6, 0, 6.2, 4.4, [0, hi], [0, top], { title: 'data (blue) and model (orange)', x: gs ? 'measured value' : 'waiting time (min)' }).paint('', null); const xs = samples(0, hi, 120); P.line(c, xs, xs.map(f), '--c-I', 0.045); Dt.x.forEach((x) => { P.line(c, [x, x], [0, f(x)], '--c-v', 0.02, 0.05); P.dots(c, [[x, 0]], '--c-B', 0.085, -0.1); }); }
        const ts = samples(A.lo, A.hi, 200); Q.set(3.6, 0, 4.4, 4.4, [A.lo, A.hi], [0, 1.08], { title: 'how well the data fit the model (best = 1)', x: `value tried for ${name}` }).paint('', null); const L = (m) => { const B = once(`m${state.model}${m}`, () => A.data(m)), r = A.ll(B, A.hat(B)); return ts.map((v) => Math.exp(A.ll(B, v) - r)); }; Q.line(c, ts, L(4 * n), '--c-ref', 0.022, 0.1); Q.line(c, ts, L(n), '--c-v', 0.045); Q.line(c, [hat, hat], [0, 1], '--c-v', 0.014, 0.1); Q.dots(c, [[clamp(th, A.lo, A.hi), rel]], '--accent', 0.17, -0.15); c.text(`grey: with ${4 * n} data`, 5.7, -1.95, '', 1); c.end();
        const near = Math.abs(th - hat) < se / 4; hud.set('a', near ? `At the top: ${name} = ${fmt(th)} makes these data most likely` : `${name} = ${fmt(th)}: these data are ${rel > 0.01 ? `${fmt(1 / rel)} times less likely than with the best value` : 'far less likely than with the best value'}`, near ? 'good' : rel < 0.1 ? 'bad' : ''); hud.set('b', `Best value: ${fmt(hat)}, ${coinM ? 'simply the share of heads' : gs ? 'simply the average of the data' : 'one over the average wait'}. ${coinM ? 'The likelihood is pʰ·(1 − p)ᵗ.' : 'The likelihood is the product of the green heights.'} The hill is about ± ${fmt(se)} wide; four times the data make it half as wide.`);
      },
      bootstrap(S, t) {
        S.p.show(false); S.q.show(false); const n = Math.round(state.nb), x = once(`o${n}`, () => original(n)), B = once(`b${n}${state.bstat}`, () => bootstrap(x, state.bstat)), V = B.vals.slice(0, SHOW), est = STATS[state.bstat](x), ci = once(`c${n}${state.bstat}`, () => percentileCI(B.vals)), truth = state.bstat === 'mean' ? 10 : 10 * Math.LN2, hi = Math.max(30, Math.ceil(Math.max(...x) / 10) * 10), c = S.c, p = pace(t, SHOW); c.begin(); const X = scale(c, -5.5, 5.5, 1.55, [0, hi], { n: 6, dz: 0.24 }); x.forEach((v) => c.ball([X(v), 0, 1.68], n > 60 ? 0.07 : 0.11, '--c-B')); c.text('the one sample we have (waits in minutes)', 5.5, 2.15, '', 1);
        const ix = B.idx[p.slow ? Math.min(39, p.i) : Math.floor(t * 4) % 40], cnt = {}, e = smooth(clamp(p.u / 0.35)), z = 0.72; ix.forEach((q) => { const m = cnt[q] = (cnt[q] || 0) + 1; c.ball([X(x[q]), -0.1, mix(1.68, z + (m - 1) * 0.16, e)], n > 60 ? 0.05 : 0.08, m > 1 ? '--c-E' : '--c-I'); }); if (e >= 1) c.text('drawn from it; yellow: drawn more than once', 5.5, z - 0.42, '', 1); const Y = scale(c, -5.5, 5.5, -2.25, [0, hi], { n: 6 }); pile(c, V, { x0: -5.5, x1: 5.5, z: -2.25, h: 2, range: [0, hi], bins: 80, shown: p.slow ? p.i + clamp((p.u - 0.6) / 0.4) * 1.2 : p.f, fly: p.slow ? 1.2 : 12, from: 0.5, color: (v) => (v >= ci[0] && v <= ci[1] ? '--c-v' : '--c-ref') });
        c.tube([Y(ci[0]), -0.2, -2.7], [Y(ci[1]), -0.2, -2.7], 0.05, '--c-v'); c.text(`95 % between ${fmt(ci[0])} and ${fmt(ci[1])}`, 5.5, -2.75, '--c-v', 1); c.tube([Y(truth), -0.2, -2.25], [Y(truth), -0.2, -0.1], 0.025, '--accent'); c.text('truth', Y(truth), 0.05, '--accent').end(); const bs = once(`w${n}${state.bstat}`, () => lin(10, 1000, 80).map((m) => [m, percentileCI(B.vals.slice(0, Math.round(m)))])); plots.a.draw({ xlim: [10, 1000], ylim: [0, hi / 1.5], series: [0, 1].map((j) => ({ x: bs.map((q) => q[0]), y: bs.map((q) => q[1][j]), color: '--c-v', label: j ? 'upper end' : 'ends of the 95 % range (min) vs number of draws: lower end' })) });
        const s = sd(x), m = mean(x), T = tQ(0.975, n - 1) * s / Math.sqrt(n), ok = ci[0] <= truth && truth <= ci[1]; hud.set('a', `The ${SNAME[state.bstat]} of the sample is ${fmt(est)} min; the truth is probably between ${fmt(ci[0])} and ${fmt(ci[1])}`, ok ? 'good' : 'bad'); hud.set('b', `${state.bstat === 'mean' ? `For the mean there is a formula too, and it says ${fmt(m - T)} to ${fmt(m + T)}.` : 'For the median there is no simple formula, but the bag does not mind.'} ${n < 10 ? 'With so few values the bag knows too little of the world: the range is too narrow.' : 'The sample stands in for the world: drawing from it imitates repeating the experiment.'}`);
      },
    };
    return C.run(draw, { sampling: D, mle: 0, bootstrap: D });
  },
};
