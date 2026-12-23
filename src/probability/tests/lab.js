// Is a difference real, or only luck? Two groups on a scale, three hundred experiments with nothing in them, several groups
// at once, and values replaced by their places in a queue.
import { createKit, KITCAMS, clamp, fmt, mix, samples, sway } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { mean, sd, normPdf, tPdf, tQ, fPdf, fQ, normQ, fmtP } from '../core/model.js';
import { MU0, SIGMA, groups, test, tTwo, experiments, power, anovaData, anova, mannWhitney, twoGroups } from './model.js';
import { createColumns } from '../../physics/scene.js';
import { area, keep, lin, pct, pEq, pile, scale } from '../scene.js';

const D = 13, G2 = ['--c-B', '--c-I'], G5 = ['--c-B', '--c-I', '--c-F', '--c-E', '--c-v'], jit = (i) => ((i * 0.618) % 1) - 0.5;

export default {
  id: 'tests', title: 'Hypothesis tests', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { kind: 'two', d: 1, n: 10, pd: 0, pn: 15, alpha: 0.05, looks: 1, k: 3, an: 10, spread: 1, noise: 2, md: 1.5, out: 0 },
  cases: [
    { id: 'ttest', label: 'z and t tests', idea: 'Two averages always differ a little. Ask how large the difference is compared with how much it would jump about by luck alone: that number is t.', plots: ['a'], set: {}, examples: [
      { id: 'one', label: 'One sample against μ₀ = 10', set: { kind: 'one', d: 1, n: 10 } },
      { id: 'paired', label: 'Same data, paired: far stronger', set: { kind: 'paired', d: 1, n: 10 } },
      { id: 'tiny', label: 'n = 3: t has fat tails', set: { kind: 'one', d: 2, n: 3 } },
      { id: 'large', label: 'n = 60: t ≈ z', set: { kind: 'two', d: 1, n: 60 } },
    ] },
    { id: 'pvalues', label: 'p-values and power', idea: 'Three hundred experiments, each one drops its p-value. Even when there is nothing to find, some land left of the line and look like a discovery.', plots: ['a'], set: {}, examples: [
      { id: 'effect', label: 'A real effect: p piles up near 0', set: { pd: 1.5, pn: 15 } },
      { id: 'low', label: 'Low power: most effects missed', set: { pd: 1, pn: 8 } },
      { id: 'hack', label: 'Test 20 outcomes, report the best', set: { pd: 0, looks: 20 } },
      { id: 'strict', label: 'α = 0.005', set: { pd: 1.5, alpha: 0.005 } },
    ] },
    { id: 'anova', label: 'ANOVA', idea: 'Do the groups differ? Compare how far apart their averages are with how scattered the values are inside each group.', plots: ['a'], set: {}, examples: [
      { id: 'none', label: 'No differences: F ≈ 1', set: { spread: 0 } },
      { id: 'clear', label: 'Clear differences', set: { spread: 2.5 } },
      { id: 'noisy', label: 'Same means, more noise', set: { spread: 1, noise: 4 } },
      { id: 'five', label: 'Five groups', set: { k: 5, spread: 1.5 } },
    ] },
    { id: 'nonparam', label: 'Rank test', idea: 'Put everybody in a queue and keep only the places. A wild value is then just the last in the queue, however wild it is.', plots: ['a'], set: {}, examples: [
      { id: 'one', label: 'One wild value', set: { out: 25 } },
      { id: 'huge', label: 'A huge one: t gives up', set: { out: 60 } },
      { id: 'none', label: 'No shift', set: { md: 0, out: 0 } },
    ] },
  ],
  controls: [
    { title: 'Experiment', show: (s) => s.case === 'ttest', items: [
      { id: 'kind', label: 'Design', type: 'segmented', options: [['one', 'One'], ['two', 'Two'], ['paired', 'Paired']] },
      { id: 'd', label: 'True effect', unit: '', min: 0, max: 4, step: 0.05, hint: 'σ = 2' },
      { id: 'n', label: 'n per group', unit: '', min: 2, max: 100, log: true },
    ] },
    { title: 'Many experiments', show: (s) => s.case === 'pvalues', items: [
      { id: 'pd', label: 'True effect', unit: '', min: 0, max: 3, step: 0.05, hint: 'σ = 2' },
      { id: 'pn', label: 'n per group', unit: '', min: 3, max: 100, log: true },
      { id: 'alpha', label: 'Significance α', unit: '', min: 0.001, max: 0.2, log: true },
      { id: 'looks', label: 'Outcomes tested per experiment', unit: '', min: 1, max: 20, step: 1 },
    ] },
    { title: 'Groups', show: (s) => s.case === 'anova', items: [
      { id: 'k', label: 'Groups', unit: '', min: 2, max: 5, step: 1 },
      { id: 'an', label: 'n per group', unit: '', min: 3, max: 60, log: true },
      { id: 'spread', label: 'Spread of the true means', unit: '', min: 0, max: 4, step: 0.05 },
      { id: 'noise', label: 'Noise within groups σ', unit: '', min: 0.5, max: 6, step: 0.05 },
    ] },
    { title: 'Two groups of 12', show: (s) => s.case === 'nonparam', items: [
      { id: 'md', label: 'True shift', unit: '', min: 0, max: 4, step: 0.05 },
      { id: 'out', label: 'Add to one value of B', unit: '', min: 0, max: 80, step: 0.5 },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); C.on('ttest pvalues anova nonparam', (g) => ({ c: createCircuit(k, { parent: g, balls: 700, blocks: 260 }), p: createPlate(k, { parent: g, id: 'pl' }) }));
    const strip = (c, X, g, z, col, name, r = 0.09) => { c.tube([X(0), 0.15, z - 0.3], [X(22), 0.15, z - 0.3], 0.01, '--c-ref'); g.forEach((v, i) => { if (v > 0 && v < 22) c.ball([X(v), 0, z + 0.36 * jit(i)], r, col); }); const m = mean(g); c.tube([X(m), -0.12, z - 0.3], [X(m), -0.12, z + 0.32], 0.045, col); c.text(name, X(0) - 0.12, z, col, 1); return m; };
    // the curve of what luck alone does, with the observed value on it
    const luck = (c, P, f, x0, x1, top, obs, crit, two, title, x) => { P.set(0.4, -1.45, 10, 1.75, [x0, x1], [0, top], { title, x }).paint('', null); const xs = samples(x0, x1, 180), o = clamp(obs, x0, x1); area(c, P, f, two ? Math.abs(o) : o, x1, '--c-north', 50, 0.05); if (two) area(c, P, f, x0, -Math.abs(o), '--c-north', 50, 0.05); P.line(c, xs, xs.map(f), '--c-B', 0.035, 0); for (const q of two ? [-crit, crit] : [crit]) P.line(c, [q, q], [0, top], '--c-ref', 0.018, 0.1); P.line(c, [o, o], [0, top], '--accent', 0.03, -0.1); P.dots(c, [[o, top * 0.12]], '--accent', 0.14, -0.2); };
    const draw = {
      ttest(S) {
        const n = Math.round(state.n), kd = state.kind, Q = once(`t${kd}${state.d}${n}`, () => groups(kd, state.d, n)), R = test(kd, Q), c = S.c, X = (v) => -4.6 + 10 * v / 22, tc = tQ(0.975, R.df); c.begin(); if (kd === 'one') { const m = strip(c, X, Q.a, 1.3, '--c-B', 'sample'); c.tube([X(MU0), 0, 0.7], [X(MU0), 0, 1.9], 0.03, '--c-v'); c.text(`expected ${MU0}`, X(MU0), 2.1, '--c-v'); c.tube([X(MU0), -0.2, 0.75], [X(m), -0.2, 0.75], 0.05, '--accent'); } else { const names = kd === 'two' ? ['group A', 'group B'] : ['before', 'after']; if (kd === 'paired') Q.a.slice(0, 40).forEach((v, i) => c.tube([X(v), 0.1, 1.85 + 0.36 * jit(i)], [X(Q.b[i]), 0.1, 0.85 + 0.36 * jit(i)], 0.014, '--c-ref')); const a = strip(c, X, Q.a, 1.85, G2[0], names[0]), b = strip(c, X, Q.b, 0.85, G2[1], names[1]); c.tube([X(a), -0.2, 1.36], [X(b), -0.2, 1.36], 0.05, '--accent'); c.text(`difference ${fmt(R.diff)}`, X(Math.max(a, b)) + 0.2, 1.36, '--accent', 0); }
        luck(c, S.p, (v) => tPdf(v, R.df), -6, 6, 0.44, R.t, tc, true, 'what luck alone would give', 't = difference ÷ its uncertainty'); c.end(); const ns = lin(2, 100, 99), se = (m) => (kd === 'two' ? SIGMA * Math.sqrt(2 / m) : kd === 'one' ? SIGMA / Math.sqrt(m) : 0.5 * Math.SQRT2 / Math.sqrt(m)); plots.a.draw({ xlim: [2, 100], ylim: [0, 10], cursor: n, series: [{ x: ns, y: ns.map((m) => state.d / se(m)), color: '--c-I', label: 'typical t vs people in a group' }, { x: ns, y: ns.map((m) => tQ(0.975, kd === 'two' ? 2 * m - 2 : m - 1)), color: '--ink-dim', dash: [5, 4], label: 'needed' }] });
        hud.set('a', `t = ${fmt(R.diff)}/${fmt(R.se)} = ${fmt(R.t)}. Luck alone goes that far or farther in ${fmtP(R.p)} of the cases (p, the red area)`, R.p < 0.05 ? 'good' : 'bad'); hud.set('b', kd === 'paired' ? `The same people before and after: everyone is compared with themselves, so the differences between people drop out. Treated as two separate groups, p would be ${fmtP(tTwo(Q.a, Q.b).p)}.` : `To pass at 5 % t must lie beyond ± ${fmt(tc)} (thin lines). With few data the spread itself is uncertain, the curve has fatter tails than a bell, and more is needed than 1.96.`);
      },
      pvalues(S, t) {
        S.p.show(false); const n = Math.round(state.pn), m = Math.round(state.looks), V = once(`p${state.pd}${n}${m}`, () => experiments(state.pd, n, m)), M = V.length, slow = t < 4, f = slow ? t * 2 : 8 + (M - 8) * clamp((t - 4) / (D - 6)) ** 1.4, done = Math.min(M, Math.floor(f)), nul = state.pd === 0, sig = V.slice(0, done).filter((p) => p < state.alpha).length, hot = nul ? '--c-north' : '--c-v', c = S.c; c.begin(); const X = scale(c, -5.4, 5.4, -1.7, [0, 1], { at: lin(0, 1, 11), name: m > 1 ? `smallest of ${m} p-values` : 'p-value' }); pile(c, V, { x0: -5.4, x1: 5.4, z: -1.7, h: 3.2, range: [0, 1], bins: 60, shown: f, fly: slow ? 1.2 : 8, from: 2.4, color: (p) => (p < state.alpha ? hot : '--c-B') }); c.tube([X(state.alpha), -0.3, -1.75], [X(state.alpha), -0.3, 2.4], 0.035, '--accent'); c.text(`line at ${fmt(state.alpha)}`, X(state.alpha) + 0.15, 2.4, '--accent', 0).text(nul ? `${sig} false alarms` : `${sig} found`, 5.4, 2.4, hot, 1).text(nul ? `${done - sig} rightly quiet` : `${done - sig} missed`, 5.4, 2.05, '--c-B', 1).end();
        const j = lin(1, 20, 20), pw = power(state.pd, n, state.alpha, normQ), ds = lin(0, 3, 80); plots.a.draw(nul ? { xlim: [1, 20], ylim: [0, 1], cursor: m, series: [{ x: j, y: j.map((q) => 1 - (1 - state.alpha) ** q), color: '--c-north', label: 'chance of at least one false alarm vs things tested per experiment' }] } : { xlim: [0, 3], ylim: [0, 1], cursor: state.pd, series: [{ x: ds, y: ds.map((d) => power(d, n, state.alpha, normQ)), color: '--c-v', label: 'chance to find the effect vs size of the effect' }] });
        hud.set('a', `${sig} of ${done} experiments pass the line${done ? `: ${pct(sig / done)}` : ''}. ${nul ? `Expected from luck alone: ${pct(1 - (1 - state.alpha) ** m)}` : `Expected for this effect (the power): ${pct(pw)}`}`, nul ? 'bad' : pw > 0.8 ? 'good' : 'bad'); hud.set('b', nul ? (m > 1 ? `Test ${m} things and report the best one, and "discoveries" come for free. A cure (Bonferroni): demand ${fmt(state.alpha)}/${m} = ${fmt(state.alpha / m)} from each.` : 'With no effect every p-value is equally likely, so the pile is flat. The line decides how many false alarms you accept.') : 'A real effect pushes the pile to the left. More people per group push harder. A small p does not mean a large effect.');
      },
      anova(S) {
        const kk = Math.round(state.k), n = Math.round(state.an), G = once(`a${kk}${n}${state.spread}${state.noise}`, () => anovaData(kk, n, state.spread, state.noise)), R = anova(G), c = S.c, X = (v) => -4.6 + 6.6 * v / 22, dz = 2.6 / kk; c.begin(); G.forEach((g, j) => { const z = 2.35 - (j + 0.5) * dz, m = mean(g); c.tube([X(0), 0.15, z - dz * 0.42], [X(22), 0.15, z - dz * 0.42], 0.01, '--c-ref'); g.forEach((v, i) => { if (v > 0 && v < 22) c.ball([X(v), 0, z + dz * 0.6 * jit(i)], 0.075, G5[j]); }); c.tube([X(m), -0.12, z - dz * 0.4], [X(m), -0.12, z + dz * 0.4], 0.05, G5[j]); c.text(`group ${'ABCDE'[j]}`, X(0) - 0.12, z, G5[j], 1); c.tube([X(R.gm), 0.05, z - 0.1], [X(m), 0.05, z - 0.1], 0.03, '--accent'); }); c.tube([X(R.gm), 0.1, -0.3], [X(R.gm), 0.1, 2.4], 0.022, '--accent'); c.text('average of all', X(R.gm), 2.6, '--accent');
        const top = Math.max(R.msb, R.msw), H = 1.9; [['between', R.msb, '--accent'], ['inside', R.msw, '--c-ref']].forEach(([m, v, col], i) => { const x = 3.4 + i * 1.5; c.block([x, 0, 0.1 + H * v / top / 2], 0.8, 0.45, Math.max(0.02, H * v / top), col); c.text(m, x, -0.14, col === '--accent' ? col : '').text(fmt(v), x, 0.3 + H * v / top, col === '--accent' ? col : ''); }); const hi = Math.max(8, R.F * 1.15, fQ(0.99, R.df1, R.df2)), ft = Math.min(1.1, Math.max(...lin(0.1, hi, 200).map((v) => fPdf(v, R.df1, R.df2))) * 1.1); luck(c, S.p, (v) => fPdf(Math.max(0.02, v), R.df1, R.df2), 0, hi, ft, R.F, fQ(0.95, R.df1, R.df2), false, '', 'F = between ÷ inside; blue: what luck alone would give'); c.end();
        const ns = lin(3, 60, 58), v = once(`v${kk}`, () => { const m = [-1, 0.6, 1, -0.4, 0.1].slice(0, kk), a = mean(m); return m.reduce((q, w) => q + (w - a) ** 2, 0) / (kk - 1); }); plots.a.draw({ xlim: [3, 60], cursor: n, series: [{ x: ns, y: ns.map((m) => 1 + m * v * state.spread ** 2 / state.noise ** 2), color: '--accent', label: 'typical F vs values in a group' }] }); hud.set('a', `F = ${fmt(R.msb)}/${fmt(R.msw)} = ${fmt(R.F)}, ${pEq(R.p)}: ${R.p < 0.05 ? 'at least one group is different' : 'the averages differ no more than by luck'}`, R.p < 0.05 ? 'good' : ''); hud.set('b', `If all groups were the same, both columns would measure the same scatter and F would be about 1. One question for all ${kk} groups; ${kk * (kk - 1) / 2} separate comparison${kk > 2 ? 's' : ''} would give more false alarms.`);
      },
      nonparam(S, t) {
        S.p.show(false); const G = twoGroups(state.md, state.out), T = tTwo(G.a, G.b), W = mannWhitney(G.a, G.b), c = S.c, hi = Math.max(25, Math.ceil(Math.max(...G.b) / 10) * 10 + 2), e = sway(t / D, 0.18, 0.22); c.begin(); const X = scale(c, -4.8, 5.4, 0.35, [0, hi], { n: 6, name: 'value' }), Y = (r) => -4.8 + 10.2 * (r - 0.5) / 24; for (let i = 1; i <= 24; i++) c.text(`${i}`, Y(i), -2.05); c.tube([-4.8, 0, -1.85], [5.4, 0, -1.85], 0.02, '--c-ref'); c.text('place in the queue', 0.3, -2.4);
        [...G.a, ...G.b].forEach((v, i) => { const j = i < 12 ? 0 : 1, a = [X(Math.max(0, v)), 1.75 - j * 0.75 + 0.3 * jit(i)], b = [Y(W.R[i]), -1.62]; c.ball([a[0], 0.02, a[1]], 0.05, c.blend('--panel', G2[j], 0.5)); c.ball([mix(a[0], b[0], e), -0.15, mix(a[1], b[1], e)], 0.12, G2[j]); }); c.text('A', -5, 1.75, G2[0], 1).text('B', -5, 1, G2[1], 1); for (const [g, j] of [[G.a, 0], [G.b, 1]]) c.tube([X(mean(g)), 0, 1.5 - j * 0.75], [X(mean(g)), 0, 2 - j * 0.75], 0.045, G2[j]); c.text(`places of A add up to ${fmt(W.Ra, 4)}, of B to ${fmt(W.Rb, 4)}; without a difference 150 each`, 0.3, -1.1).end();
        const o = lin(0, 80, 81), F = once(`n${state.md}`, () => o.map((q) => { const g = twoGroups(state.md, q); return [tTwo(g.a, g.b).p, mannWhitney(g.a, g.b).p]; })); plots.a.draw({ xlim: [0, 80], ylim: [0, 0.6], cursor: state.out, series: [{ x: o, y: F.map((q) => q[0]), color: '--c-north', label: 'p-value vs what was added to one value: t test' }, { x: o, y: F.map((q) => q[1]), color: '--c-v', label: 'queue test' }, { x: [0, 80], y: [0.05, 0.05], color: '--ink-dim', dash: [5, 4], label: '5 %' }] }); hud.set('a', `t test: ${pEq(T.p)}. Queue test (Mann–Whitney): ${pEq(W.p)}`, W.p < 0.05 ? 'good' : ''); hud.set('b', `${state.out > 5 ? `One wild value moves the average of B, but it blows up the scatter even more (standard deviation ${fmt(sd(G.b))}), so t gets smaller. In the queue it is just number 24.` : 'Without wild values both tests agree. Add something to one value of B and watch them part.'}`);
      },
    };
    return C.run(draw, { ttest: 0, pvalues: D, anova: 0, nonparam: D });
  },
};
