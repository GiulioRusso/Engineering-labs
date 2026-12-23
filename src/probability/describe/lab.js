// What a few numbers say about many: a balance point and a middle person, bars built from falling values, and a cloud of
// pairs in four quarters.
import { createKit, KITCAMS, clamp, fmt, mix, samples } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { mean, median, sd, quantile, pearson, spearman, linfit } from '../core/model.js';
import { commute, POP, sample, fdBins, pairs } from './model.js';
import { area, keep, lin, pile, scale } from '../scene.js';

export default {
  id: 'describe', title: 'Describing data', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: 9,
  defaults: { data: 'commute', extra: 30, pop: 'normal', n: 200, bins: 12, set: 'linear', rho: 0.7, np: 40 },
  cases: [
    { id: 'summary', label: 'Centre and spread', idea: 'The mean is the point where the ruler balances; one person far away tips it. The median is the person in the middle; that person hardly moves.', plots: ['a'], set: {}, examples: [
      { id: 'outlier', label: 'One very long commute', set: { extra: 150 } },
      { id: 'skew', label: 'Skewed data: mean > median', set: { data: 'skewed', extra: 15 } },
      { id: 'two', label: 'Two groups: the mean describes nobody', set: { data: 'bimodal', extra: 30 } },
    ] },
    { id: 'histogram', label: 'Histogram and box plot', idea: 'Let every value fall into its box and count. Boxes too wide hide the shape, boxes too narrow show only noise.', plots: [], set: {}, examples: [
      { id: 'few', label: 'Too few bins', set: { bins: 3 } },
      { id: 'many', label: 'Too many bins', set: { bins: 60 } },
      { id: 'skewed', label: 'Skewed: a long right tail', set: { pop: 'skewed', bins: 15 } },
      { id: 'twohumps', label: 'Two humps the box plot hides', set: { pop: 'bimodal', bins: 15 } },
      { id: 'small', label: 'Only 20 values', set: { n: 20, bins: 6 } },
    ] },
    { id: 'correlation', label: 'Correlation', idea: 'Cut the cloud at both averages. Dots in the yellow quarters say "up together", dots in the blue ones say "one up, one down". The correlation is who wins.', plots: ['a'], set: {}, examples: [
      { id: 'a2', label: 'Anscombe II: a curve', set: { set: 'a2' } },
      { id: 'a3', label: 'Anscombe III: one outlier', set: { set: 'a3' } },
      { id: 'a4', label: 'Anscombe IV: one point does it all', set: { set: 'a4' } },
      { id: 'parabola', label: 'r ≈ 0, yet y depends on x', set: { set: 'parabola' } },
      { id: 'weak', label: 'Weak: ρ = 0.3', set: { set: 'linear', rho: 0.3 } },
    ] },
  ],
  controls: [
    { title: 'Data', show: (s) => s.case === 'summary', items: [
      { id: 'data', label: 'Fifteen commutes', type: 'select', options: [['commute', 'Symmetric'], ['skewed', 'Skewed'], ['bimodal', 'Walkers and drivers']] },
      { id: 'extra', label: 'A sixteenth commute', unit: 'min', min: 0, max: 150, step: 1 },
    ] },
    { title: 'Sample', show: (s) => s.case === 'histogram', items: [
      { id: 'pop', label: 'Drawn from', type: 'select', options: Object.entries(POP).map(([k, v]) => [k, v.label]) },
      { id: 'n', label: 'Values', unit: '', min: 10, max: 1000, log: true },
      { id: 'bins', label: 'Bins', unit: '', min: 2, max: 80, step: 1 },
    ] },
    { title: 'Pairs', show: (s) => s.case === 'correlation', items: [
      { id: 'set', label: 'Data', type: 'select', options: [['linear', 'Cloud with correlation ρ'], ['a1', 'Anscombe I'], ['a2', 'Anscombe II'], ['a3', 'Anscombe III'], ['a4', 'Anscombe IV'], ['parabola', 'A parabola'], ['outlier', 'No relation + one outlier']] },
      { id: 'rho', label: 'True correlation ρ', unit: '', min: -1, max: 1, step: 0.01, show: (s) => s.set === 'linear' },
      { id: 'np', label: 'Points', unit: '', min: 5, max: 400, log: true, show: (s) => s.set === 'linear' },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); C.on('summary histogram correlation', (g) => ({ c: createCircuit(k, { parent: g, balls: 1300, blocks: 300 }), p: createPlate(k, { parent: g, id: 'pl' }) }));
    const box = (c, X, v, z, h, name = true) => { const q1 = quantile(v, 0.25), m = median(v), q3 = quantile(v, 0.75), i = q3 - q1, w = v.filter((x) => x >= q1 - 1.5 * i && x <= q3 + 1.5 * i), a = Math.min(...w), b = Math.max(...w); c.block([(X(q1) + X(q3)) / 2, 0.05, z], Math.max(0.02, X(q3) - X(q1)), 0.25, h, c.blend('--panel', '--c-B', 0.65)); c.tube([X(a), 0, z], [X(q1), 0, z], 0.03, '--c-B'); c.tube([X(q3), 0, z], [X(b), 0, z], 0.03, '--c-B'); for (const e of [a, b]) c.tube([X(e), 0, z - h / 3], [X(e), 0, z + h / 3], 0.03, '--c-B'); c.tube([X(m), -0.15, z - h / 2], [X(m), -0.15, z + h / 2], 0.05, '--c-v'); const out = v.filter((x) => !w.includes(x)); out.forEach((x) => c.ball([X(x), 0, z], 0.07, '--c-north')); return { q1, q3, m, out }; };
    const draw = {
      summary(S) {
        S.p.show(false); const base = commute(state.data), v = [...base, state.extra], m = mean(v), md = median(v), s = sd(v), c = S.c, x0 = -5.5, x1 = 5.5, X = (q) => x0 + (x1 - x0) * q / 150, z = 0.35, cnt = {}; c.begin(); c.tube([x0 - 0.1, 0, z], [x1 + 0.1, 0, z], 0.07, '--c-ref'); for (const e of [0, 30, 60, 90, 120, 150]) c.text(`${e}`, X(e), z - 0.28); const order = v.map((q, i) => [q, i]).sort((a, b) => a[0] - b[0]), mid = [order[7][1], order[8][1]]; v.forEach((q, i) => { const b = Math.round(q / 3.6), n = cnt[b] = (cnt[b] || 0) + 1; c.ball([X(b * 3.6), 0, z + 0.2 + (n - 1) * 0.25], 0.125, i === 15 ? '--c-north' : mid.includes(i) ? '--c-v' : '--c-B'); });
        for (let i = 0; i < 9; i++) c.block([X(m), 0, z - 0.5 - i * 0.07], 0.1 + i * 0.09, 0.4, 0.075, '--c-I'); c.tube([X(m), 0.1, z - 0.45], [X(m), 0.1, z], 0.03, '--c-I'); c.text(`mean ${fmt(m)} min`, X(m), z - 1.35, '--c-I'); c.tube([X(md), 0.1, z + 0.1], [X(md), 0.1, 2.25], 0.03, '--c-v'); c.text(`median ${fmt(md)} min`, X(md) + 0.1, 2.4, '--c-v', 0); const B = box(c, X, v, -1.55, 0.36); c.text('the middle half', X((B.q1 + B.q3) / 2), -1.95, '--c-B'); c.tube([X(Math.max(0, m - s)), 0, -2.35], [X(Math.min(150, m + s)), 0, -2.35], 0.045, '--c-I'); c.text('mean ± standard deviation', X(Math.min(150, m + s)) + 0.15, -2.35, '--c-I', 0).end();
        const e = lin(0, 150, 151); plots.a.draw({ xlim: [0, 150], ylim: [0, 60], cursor: state.extra, series: [{ x: e, y: e.map((q) => mean([...base, q])), color: '--c-I', label: 'minutes vs commute of the red person (min): mean' }, { x: e, y: e.map((q) => median([...base, q])), color: '--c-v', label: 'median' }, { x: e, y: e.map((q) => sd([...base, q])), color: '--c-F', dash: [5, 4], label: 'standard deviation' }] }); const far = Math.abs(m - md) > 0.15 * s + 1; hud.set('a', `Mean ${fmt(m)} min, median ${fmt(md)} min: ${far ? 'the long tail pulls the mean' : 'nearly the same, the data are even on both sides'}`, far ? 'bad' : 'good'); hud.set('b', `Move the red person away: the mean follows, by a sixteenth of the way each time; the median only counts who is left and right. Standard deviation ${fmt(s)} min, middle half ${fmt(B.q3 - B.q1)} min wide.${state.data === 'bimodal' ? ' With two groups, the mean describes nobody.' : ''}`);
      },
      histogram(S, t) {
        const n = Math.round(state.n), nb = Math.round(state.bins), v = once(`${state.pop}${n}`, () => sample(state.pop, n)), c = S.c, P = S.p, w = 120 / nb, cnt = new Array(nb).fill(0), f = n * clamp(t / 7), pdf = POP[state.pop].pdf, all = new Array(nb).fill(0); for (const q of v) { const i = Math.floor(q / w); if (i >= 0 && i < nb) all[i]++; } v.slice(0, Math.floor(f)).forEach((q) => { const i = Math.floor(q / w); if (i >= 0 && i < nb) cnt[i]++; }); const top = Math.max(0.045, ...all.map((q) => q / n / w)) * 1.1; P.set(0, 0.55, 11, 3.6, [0, 120], [0, top]).paint('', null); c.begin(); const X = P.X, dx = 11 / nb;
        cnt.forEach((q, i) => { if (q) { const h = P.Z(q / n / w) - P.Z(0); c.block([X((i + 0.5) * w), 0, P.Z(0) + h / 2], dx * 0.93, 0.35, h, '--c-B'); } }); const xs = samples(0, 120, 160); P.line(c, xs, xs.map(pdf), '--c-E', 0.03, -0.25); for (let i = Math.floor(f); i < Math.min(n, f + Math.max(6, n / 20)); i++) { const u = (i - f) / Math.max(6, n / 20); c.ball([X(v[i]), -0.3, mix(P.Z(0.2 * top), 2.35, u)], 0.07, '--c-I'); } v.slice(0, Math.floor(f)).forEach((q, i) => { if (q > 0 && q < 120) c.ball([X(q), 0, -1.55 - 0.16 * ((i * 0.618) % 1)], n > 400 ? 0.025 : 0.04, '--c-B'); }); scale(c, -5.5, 5.5, -1.36, [0, 120], { n: 7, dz: 0.55 });
        const B = box(c, X, v, -2.3, 0.3); c.text('box plot', -5.5, -2.3, '', 0); c.end(); const fd = fdBins(B.q3 - B.q1, n, Math.max(...v) - Math.min(...v)), good = Math.abs(Math.log(nb / fd)) < 0.7; hud.set('a', `${n} values in ${nb} boxes of width ${fmt(w)}: ${nb < 5 ? 'too few, the shape is lost' : nb > 3 * fd ? 'too many, noise looks like structure' : 'the shape can be seen'}`, good ? 'good' : nb < 5 || nb > 3 * fd ? 'bad' : ''); hud.set('b', `Yellow: what the values were drawn from. A usual rule (Freedman–Diaconis) suggests about ${fd} boxes for these data. The box plot keeps only five numbers: the middle half, the median (green), and how far the rest reaches${state.pop === 'bimodal' ? '. It cannot show the two humps' : ''}.`);
      },
      correlation(S, t) {
        const D = pairs(state.set, state.rho, Math.round(state.np)), r = pearson(D.x, D.y), rs = spearman(D.x, D.y), F = linfit(D.x, D.y), mx = mean(D.x), my = mean(D.y), c = S.c, P = S.p; P.set(-2.5, 0, 6.6, 4.9, [0, 20], [0, 14], { x: 'x', y: 'y' }).paint(`${mx},${my}`, (x, y) => ((x > mx) === (y > my) ? 1 : 0), '--c-B', '--c-E', 0.2); c.begin(); P.line(c, [mx, mx], [0, 14], '--c-ref', 0.02, 0.1); P.line(c, [0, 20], [my, my], '--c-ref', 0.02, 0.1); P.line(c, [0, 20], [F.a, F.a + 20 * F.b], '--c-I', 0.035, 0); let up = 0, dn = 0; const top = Math.max(...D.x.map((x, i) => Math.abs((x - mx) * (D.y[i] - my)))) || 1; D.x.forEach((x, i) => { const w = (x - mx) * (D.y[i] - my); if (w > 0) up += w; else dn -= w; P.dots(c, [[x, D.y[i]]], w > 0 ? '--c-E' : '--c-B', 0.055 + 0.1 * Math.sqrt(Math.abs(w) / top), -0.1); });
        const H = 3.4, z = -2, T = up + dn || 1; [['together', up, '--c-E'], ['against', dn, '--c-B']].forEach(([n, v, col], i) => { const h = Math.max(0.02, H * v / T), x = 2.2 + i * 1.2; c.block([x, 0, z + h / 2], 0.7, 0.45, h, col); c.text(n, x, z - 0.25, col); }); [['r', r, '--c-I'], ['ρ', rs, '--c-v']].forEach(([n, v, col], i) => { const x = 4.3 + i * 1.1, h = 1.7 * v; c.block([x, 0, -0.3 + h / 2], 0.45, 0.45, Math.max(0.02, Math.abs(h)), col); c.text(n, x, z - 0.25, col).text(fmt(v, 2), x, -0.3 + h + (h < 0 ? -0.22 : 0.22), col); }); c.tube([3.9, 0.2, -0.3], [5.8, 0.2, -0.3], 0.016, '--c-ref'); c.end();
        plots.a.draw({ xlim: [0, 20], ylim: [-5, 5], series: [{ x: [0, 20], y: [0, 0], color: '--c-I', label: 'distance from the orange line vs x' }], markers: D.x.slice(0, 200).map((x, i) => ({ x, y: F.res[i], color: '--c-north', r: 3 })) }); hud.set('a', `Correlation r = ${fmt(r, 2)}: the line explains ${fmt(100 * r * r, 2)} % of the differences in y`, state.set === 'linear' ? 'good' : ''); hud.set('b', state.set.startsWith('a') ? 'Four data sets by Anscombe have the same averages, the same line and the same r = 0.82, and look completely different. Always draw the data.' : state.set === 'parabola' ? 'r ≈ 0, although y depends on x almost exactly: r only sees straight lines.' : state.set === 'outlier' ? 'One far dot makes a correlation out of nothing. The rank correlation ρ is less impressed.' : 'Large dots, far from both averages, count most. A correlation does not say why: a third thing can move both.');
      },
    };
    return C.run(draw, { summary: 0, histogram: 9, correlation: 0 });
  },
};
