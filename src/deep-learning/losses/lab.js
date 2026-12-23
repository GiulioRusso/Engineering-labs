// How much a miss costs: the bill of a line that misses an outlier, two balls rolling down different valleys, raw scores
// shared out as a total of 100, and five ways to punish a wrong side.
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { sigmoid } from '../neuron/model.js';
import { lineData, LOSS, fitLine, gradMSE, gradCE, trainZ, softmax, MARGIN } from './model.js';
import { num, keep } from '../scene.js';

const COL = { mse: '--c-north', mae: '--c-B', huber: '--c-v' }, MC = { zeroone: '--ink-dim', hinge: '--c-B', logistic: '--c-I', exp: '--c-F', square: '--c-v' }, C4 = ['--c-B', '--c-v', '--c-E', '--c-F'], D = 10;

export default {
  id: 'losses', title: 'Loss functions', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { out: 8, loss: 'mse', k: 1, z1: 2, z2: 1, z3: 0.5, z4: -1, T: 1, truth: 1, m: 0.5 },
  cases: [
    { id: 'regress', label: 'Squared, absolute, Huber', idea: 'Every miss has a price. Square it, and one big miss costs more than all the small ones together, so the line runs after it.', plots: ['a'], set: {}, examples: [
      { id: 'abs', label: 'Absolute error: ignores the outlier', controls: ['loss'], set: { loss: 'mae' } },
      { id: 'huber', label: 'Huber: squared near, absolute far', controls: ['loss', 'k'], set: { loss: 'huber' } },
      { id: 'none', label: 'No outlier: they agree', controls: ['out'], set: { out: 0 } },
    ] },
    { id: 'trap', label: 'The sigmoid trap', idea: 'Two balls start equally wrong. On one hill the ground is flat just where the ball is most wrong, and it hardly moves. On the other it is steepest there.', plots: ['a'], set: {}, examples: [] },
    { id: 'softmax', label: 'Softmax and temperature', idea: 'A network gives raw scores of any size. Softmax shares out 100 balls among them: the higher the score, the larger the share.', plots: ['a'], set: {}, examples: [
      { id: 'cold', label: 'T = 0.2: winner takes all', controls: ['T'], set: { T: 0.2 } },
      { id: 'hot', label: 'T = 5: nearly uniform', controls: ['T'], set: { T: 5 } },
      { id: 'wrong', label: 'The true class scores low', controls: ['truth'], set: { truth: 4 } },
    ] },
    { id: 'margin', label: 'One picture: the margin', idea: 'Right of the middle the answer is correct, left of it wrong. The five curves are five opinions on how much each place should cost.', plots: [], set: {}, examples: [
      { id: 'wrongside', label: 'Wrong side (m = −1)', controls: ['m'], set: { m: -1 } },
    ] },
  ],
  controls: [
    { title: 'Fit', show: (s) => s.case === 'regress', items: [{ id: 'loss', label: 'Loss', type: 'segmented', options: [['mse', 'Squared'], ['mae', 'Absolute'], ['huber', 'Huber']] }, { id: 'out', label: 'Outlier offset', unit: '', min: -10, max: 10, step: 0.1 }, { id: 'k', label: 'Huber threshold δ', unit: '', min: 0.1, max: 4, step: 0.05, show: (s) => s.loss === 'huber' }] },
    { title: 'Scores', show: (s) => s.case === 'softmax', items: [
      { id: 'z1', label: 'Score z₁', unit: '', min: -4, max: 4, step: 0.05 }, { id: 'z2', label: 'Score z₂', unit: '', min: -4, max: 4, step: 0.05 }, { id: 'z3', label: 'Score z₃', unit: '', min: -4, max: 4, step: 0.05 }, { id: 'z4', label: 'Score z₄', unit: '', min: -4, max: 4, step: 0.05 },
      { id: 'T', label: 'Temperature T', unit: '', min: 0.1, max: 10, log: true }, { id: 'truth', label: 'True class', unit: '', min: 1, max: 4, step: 1 },
    ] },
    { title: 'Margin', show: (s) => s.case === 'margin', items: [{ id: 'm', label: 'Margin m = y·f(x)', unit: '', min: -2.5, max: 2.5, step: 0.01 }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); C.on('regress trap softmax margin', (g) => ({ c: createCircuit(k, { parent: g }), p: createPlate(k, { parent: g, id: 'pl' }), sq: Array.from({ length: 12 }, () => k.box({ parent: g, color: '--c-north', opacity: 0.22 })) }));
    const fit = (o, q, d) => once(`${o},${q},${q === 'huber' ? d : 0}`, () => fitLine(lineData(o), q, d));
    const draw = {
      regress(S) {
        const P = lineData(state.out), q = state.loss, [a, b] = fit(state.out, q, state.k), c = S.c, u = 6.4 / 16; S.p.set(-2.5, 0, 0.7 * 10 * 0.9, 4.8, [0, 10], [-4, 14]); S.p.paint('', null); const uz = 4.8 / 18; c.begin(); for (const o of Object.keys(LOSS)) { const [e, f] = fit(state.out, o, state.k); S.p.line(c, [0, 10], [f, 10 * e + f], COL[o], o === q ? 0.05 : 0.014, o === q ? 0 : 0.15); }
        const R = P.map(([x, y]) => y - a * x - b); P.forEach(([x, y], i) => { const X = S.p.X(x), z0 = S.p.Z(y - R[i]), z1 = S.p.Z(y), h = Math.abs(z1 - z0), w = q === 'mae' ? 0.05 : q === 'huber' && Math.abs(R[i]) > state.k ? h * state.k / Math.abs(R[i]) : h; S.sq[i].set(X - w, X, 0.05, 0.07, Math.min(z0, z1), Math.max(z0, z1)); c.tube([X, 0, z0], [X, 0, z1], 0.025, COL[q]); c.ball([X, 0, z1], i === 10 ? 0.16 : 0.11, i === 10 ? '--c-north' : '--c-E'); });
        const cost = R.map((r) => LOSS[q].f(r, state.k)), tot = cost.reduce((s, v) => s + v, 0), o = cost[10] / tot, x = 3.6, H = 3.9, z = -2; c.block([x, 0, z + H * (1 - o) / 2], 1, 0.4, Math.max(0.01, H * (1 - o)), '--c-E'); c.block([x, 0, z + H * (1 - o / 2)], 1, 0.4, Math.max(0.01, H * o), '--c-north'); c.text('the bill', x, z + H + 0.3).text(`the outlier: ${fmt(100 * o)} %`, x + 0.7, z + H * (1 - o / 2), '--c-north', 0).text(`the other 11: ${fmt(100 * (1 - o))} %`, x + 0.7, z + H * (1 - o) / 2, '--c-E', 0).end();
        const r = samples(-9, 9, 241); plots.a.draw({ xlim: [-9, 9], ylim: [0, 40], series: Object.entries(LOSS).map(([n, L], i) => ({ x: r, y: r.map((v) => L.f(v, state.k)), color: COL[n], width: n === q ? 3 : 1.3, label: i ? L.label : `price vs miss: ${L.label}` })), markers: [{ x: R[10], y: Math.min(40, cost[10]), color: '--c-north', r: 5 }] });
        hud.set('a', `The line rises ${fmt(a)} per step; without the outlier it would rise about 0.5`, Math.abs(a - 0.5) < 0.08 ? 'good' : 'bad'); hud.set('b', `The outlier is missed by ${fmt(R[10])} and costs ${fmt(cost[10])}. ${{ mse: 'Squared: the line settles where the misses average out to zero.', mae: 'Absolute: every point pulls equally hard, near or far, so one point cannot win.', huber: `Huber: a square up to ${fmt(state.k)}, a straight price beyond it. Smooth near the line, calm far away.` }[q]}`);
      },
      trap(S, t) {
        S.sq.forEach((b) => b.show(false)); const n = 60, f = n * clamp(t / (D - 1.5)), i = Math.min(n, Math.floor(f)), A = once('A', () => trainZ(gradMSE, -6, 1, n)), B = once('B', () => trainZ(gradCE, -6, 1, n)), z = samples(-8, 6, 160), sqr = (v) => 4 * (1 - sigmoid(v)) ** 2, ce = (v) => -Math.log(sigmoid(v)), c = S.c; S.p.set(0, 0.1, 11, 4.8, [-8, 6], [-0.6, 8], { x: 'score z of the neuron →  (the true answer is yes, so higher is better)' }); S.p.paint('', null); c.begin(); S.p.line(c, z, z.map(ce), '--c-I', 0.05); S.p.line(c, z, z.map(sqr), '--c-B', 0.05);
        for (const [Z, g, h, col, name] of [[A[i], gradMSE, sqr, '--c-B', 'squared error (× 4)'], [B[i], gradCE, ce, '--c-I', 'cross-entropy']]) { const p = [S.p.X(Z), -0.1, S.p.Z(h(Z)) + 0.2], L = 2.2 * Math.abs(g(Z)); c.ball(p, 0.2, col); if (L > 0.02) c.tube(p, [p[0] + L, -0.1, p[2]], 0.05, '--accent'); c.text(name, S.p.X(-7.6), S.p.Z(h(-7.6)) + (h === ce ? 0.45 : -0.35), col, 0); } c.end(); const s = A.map((_, j) => j); plots.a.draw({ xlim: [0, n], ylim: [0, 1], cursor: i, series: [{ x: s, y: B.map(sigmoid), color: '--c-I', label: 'chance given to the true answer vs steps: cross-entropy' }, { x: s, y: A.map(sigmoid), color: '--c-B', label: 'squared error' }] });
        hud.set('a', `After ${i} step${i === 1 ? '' : 's'}: cross-entropy gives the true answer ${fmt(100 * sigmoid(B[i]))} %, squared error ${fmt(100 * sigmoid(A[i]))} %`); hud.set('b', 'The bars show the push on each ball. Squared: 2(1 − p)·p(1 − p), almost zero when p ≈ 0. Cross-entropy: 1 − p, almost 1 when p ≈ 0.');
      },
      softmax(S, t) {
        S.sq.forEach((b) => b.show(false)); S.p.show(false); const z = [state.z1, state.z2, state.z3, state.z4], p = softmax(z, state.T), y = Math.round(state.truth) - 1, c = S.c, u = 0.45, zb = 0; c.begin(); c.text('raw scores', -4, 2.55).text('100 balls shared out', 2.6, 2.55); c.tube([-5.8, 0, zb], [-2.2, 0, zb], 0.016, '--c-ref'); z.forEach((v, i) => { const x = -5.35 + i * 0.9; c.block([x, 0, zb + u * v / 2], 0.6, 0.4, Math.max(0.01, u * Math.abs(v)), C4[i]); c.text(num(v), x, zb + u * v + (v < 0 ? -0.25 : 0.25), C4[i]); });
        // largest remainders, so the counts add up to 100
        const q = p.map((v) => 100 * v), N = q.map(Math.floor); q.map((v, i) => [v - N[i], i]).sort((a, b) => b[0] - a[0]).slice(0, 100 - N.reduce((a, b) => a + b, 0)).forEach(([, i]) => N[i]++); const drop = clamp((t % D) / 3); N.forEach((m, i) => { const x = -0.1 + i * 1.8; for (let j = 0; j < m; j++) { const r = Math.floor(j / 5), z1 = -1.75 + r * 0.21, e = clamp(drop * (N[i] + 14) - j, 0, 14) / 14; if (e > 0) c.ball([x + (j % 5 - 2) * 0.21, 0, z1 + (1 - smooth(e)) * 1.5], 0.095, C4[i]); } c.text(`${fmt(100 * p[i])} %`, x, -2.1, C4[i]); if (i === y) c.text('true', x, -2.45); }); c.end();
        const l = samples(-1, 1, 100); plots.a.draw({ xlim: [-1, 1], ylim: [0, 1], cursor: Math.log10(state.T), series: C4.map((col, i) => ({ x: l, y: l.map((v) => softmax(z, 10 ** v)[i]), color: col, label: i ? `class ${i + 1}` : 'share vs log₁₀ of the temperature T: class 1' })) });
        hud.set('a', `The true class gets ${fmt(100 * p[y])} %, so the punishment is −ln ${fmt(p[y])} = ${fmt(-Math.log(p[y]))}`, p[y] > 0.5 ? 'good' : 'bad'); hud.set('b', `Share = e^(score/T) divided by the sum of all four. ${state.T < 0.5 ? 'Cold: the best score takes nearly everything.' : state.T > 3 ? 'Hot: the scores hardly matter.' : 'Only the differences between scores count: add 1 to all four and nothing changes.'}`);
      },
      margin(S) {
        S.sq.forEach((b) => b.show(false)); const c = S.c, m = state.m, x = samples(-2.5, 2.5, 200); S.p.set(-1.9, 0.1, 7.4, 4.8, [-2.5, 2.5], [-0.3, 5], { x: 'wrong  ←  margin m  →  right' }).paint('side', (v) => (v < 0 ? 1 : 0), '--c-v', '--c-north', 0.13); c.begin(); for (const [q, L] of Object.entries(MARGIN)) { S.p.line(c, x, x.map(L.f), MC[q], 0.035); const y = L.f(m); if (y < 5) c.ball([S.p.X(m), -0.05, S.p.Z(y)], 0.12, MC[q]); } S.p.line(c, [m, m], [-0.3, 5], '--accent', 0.014, 0);
        const E = Object.entries(MARGIN), top = Math.max(2, ...E.map(([, L]) => L.f(m))); E.forEach(([q, L], i) => { const v = L.f(m), w = 2.3 * v / top, z = 1.9 - i * 0.95; c.block([2.4 + w / 2, 0, z - 0.12], Math.max(0.01, w), 0.4, 0.3, MC[q]); c.text(`${L.label.split(' (')[0]}: ${fmt(v)}`, 2.4, z + 0.24, q === 'zeroone' ? '' : MC[q], 0); }); c.end();
        hud.set('a', m > 0 ? (m > 1 ? 'Right, with room to spare: only the squared loss still complains' : 'Right, but close to the edge: most of them still ask for more') : 'Wrong: the further out, the more it costs, and the exponential explodes', m > 0 ? 'good' : 'bad'); hud.set('b', 'm = y·f(x) with y = ±1. What we really want is the 0–1 loss: count the mistakes. But it is flat, so it gives no hint which way to go. The others are slopes that lead there.');
      },
    };
    return C.run(draw, { regress: 0, trap: D, softmax: D, margin: 0 });
  },
};
