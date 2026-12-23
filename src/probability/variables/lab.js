// A score measured in standard deviations, and a cloud of pairs with a slice cut out of it.
import { createKit, KITCAMS, clamp, fmt, mix, samples, smooth, sway } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { normPdf } from '../core/model.js';
import { normCdf, zScore, cloud, conditional, sumSd } from './model.js';
import { area, keep, pct, pile, scale } from '../scene.js';

export default {
  id: 'variables', title: 'Random variables', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: 12,
  defaults: { mu: 70, sg: 8, x: 82, two: false, mu2: 60, sg2: 5, x2: 75, rho: 0.7, sy: 1.5, x0: 1 },
  cases: [
    { id: 'normal', label: 'The normal curve', idea: 'How good is a score? Measure its distance from the average in standard deviations. Then every bell curve is the same curve, and you can read how many people you beat.', plots: ['a'], set: {}, examples: [
      { id: 'compare', label: 'Two exams: who did better?', controls: ['x', 'x2'], set: { two: true, mu: 70, sg: 8, x: 82, mu2: 60, sg2: 5, x2: 75 } },
      { id: 'iq', label: 'IQ 130 (μ 100, σ 15)', controls: ['x'], set: { two: false, mu: 100, sg: 15, x: 130 } },
      { id: 'one', label: 'One σ above: the 84th percentile', controls: ['sg'], set: { two: false, mu: 70, sg: 8, x: 78 } },
    ] },
    { id: 'joint', label: 'Two variables', idea: 'Each dot is a pair. Cut out the dots with one value of X: if their Y looks different from everybody\'s, then X tells you something about Y.', plots: ['a'], set: {}, examples: [
      { id: 'indep', label: 'Independent: the slice looks like the whole', controls: ['x0'], set: { rho: 0, sy: 1.5, x0: 1.5 } },
      { id: 'strong', label: 'ρ = 0.95: X almost tells you Y', controls: ['x0'], set: { rho: 0.95, sy: 1.5, x0: 1 } },
      { id: 'hedge', label: 'ρ = −0.8: the sum barely moves', controls: ['rho'], set: { rho: -0.8, sy: 1, x0: 1 } },
    ] },
  ],
  controls: [
    { title: 'Exam A', show: (s) => s.case === 'normal', items: [
      { id: 'mu', label: 'Class mean μ', unit: '', min: 0, max: 150, step: 1 }, { id: 'sg', label: 'Standard deviation σ', unit: '', min: 1, max: 30, step: 0.5 },
      { id: 'x', label: 'Your score x', unit: '', min: 0, max: 200, step: 1 },
    ] },
    { title: 'Exam B', show: (s) => s.case === 'normal', items: [
      { id: 'two', label: 'Compare with a second exam', type: 'check', color: '--c-E' },
      { id: 'mu2', label: 'Class mean μ', unit: '', min: 0, max: 150, step: 1, show: (s) => s.two }, { id: 'sg2', label: 'Standard deviation σ', unit: '', min: 1, max: 30, step: 0.5, show: (s) => s.two },
      { id: 'x2', label: 'Your score x', unit: '', min: 0, max: 200, step: 1, show: (s) => s.two },
    ] },
    { title: 'Pairs (X, Y), σx = 1', show: (s) => s.case === 'joint', items: [
      { id: 'rho', label: 'Correlation ρ', unit: '', min: -0.99, max: 0.99, step: 0.01 }, { id: 'sy', label: 'Spread of Y, σy', unit: '', min: 0.3, max: 2, step: 0.05 },
      { id: 'x0', label: 'Slice at X =', unit: '', min: -2.5, max: 2.5, step: 0.05 },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); C.on('normal joint', (g) => ({ c: createCircuit(k, { parent: g, balls: 2200, blocks: 400 }), p: createPlate(k, { parent: g, id: 'pl' }), q: createPlate(k, { parent: g, id: 'qu' }) }));
    const draw = {
      normal(S, t) {
        const ex = [[state.mu, state.sg, state.x, '--c-I', 'A'], ...(state.two ? [[state.mu2, state.sg2, state.x2, '--c-E', 'B']] : [])], lo = Math.min(...ex.map((e) => Math.min(e[0] - 3.6 * e[1], e[2] - e[1]))), hi = Math.max(...ex.map((e) => Math.max(e[0] + 3.6 * e[1], e[2] + e[1]))), peak = Math.max(...ex.map((e) => normPdf(0, 0, e[1]))), c = S.c, xs = samples(lo, hi, 140), zs = samples(-4, 4, 120), P = S.p, Q = S.q; P.set(0, 1.35, 11, 2.3, [lo, hi], [0, peak * 1.12], { title: 'scores, as they are' }).paint('', null); Q.set(0, -1.4, 11, 2, [-4, 4], [0, 0.45], { x: 'distance from the average, in standard deviations' }).paint('', null); c.begin();
        ex.forEach(([m, s, x, col, n], i) => { P.line(c, xs, xs.map((v) => normPdf(v, m, s)), col, 0.045, -0.05 * i); area(c, P, (v) => normPdf(v, m, s), lo, Math.min(x, hi), c.blend('--panel', col, 0.6), 70, 0.1 + 0.05 * i); for (const e of [-2, -1, 0, 1, 2]) P.line(c, [m + e * s, m + e * s], [0, normPdf(e * s, 0, s)], '--c-ref', 0.013, -0.05); c.text(fmt(m), P.X(m), P.Z(0) - 0.17, col); });
        Q.line(c, zs, zs.map((v) => normPdf(v)), '--ink', 0.035); [[-3, -2, 0.18], [-2, -1, 0.35], [-1, 0, 0.6], [0, 1, 0.6], [1, 2, 0.35], [2, 3, 0.18]].forEach(([a, b, d]) => { area(c, Q, (v) => normPdf(v), a, b, c.blend('--panel', '--c-B', d), 14); c.text(pct(normCdf(b) - normCdf(a), 2), Q.X((a + b) / 2), Q.Z(0) + (d > 0.2 ? 0.2 : 0.34), 'white'); });
        const u = sway(t / 12, 0.1, 0.25); ex.forEach(([m, s, x, col, n], i) => { const z = zScore(x, m, s), a = [P.X(x), P.Z(0)], b = [Q.X(clamp(z, -4, 4)), Q.Z(0)]; c.tube([a[0], -0.2, a[1]], [a[0], -0.2, P.Z(peak)], 0.03, col); c.tube([b[0], -0.2, b[1]], [b[0], -0.2, Q.Z(0.42)], 0.03, col); c.ball([mix(a[0], b[0], u), -0.35, mix(a[1], b[1], u)], 0.17, col); c.text(`${n}: ${fmt(x)}`, a[0] + 0.12, P.Z(peak) - 0.08, col, 0).text(`${n}: ${fmt(z)}`, b[0] + 0.12, Q.Z(0.42) - 0.05 - 0.25 * i, col, 0); }); c.end();
        const z = zScore(state.x, state.mu, state.sg), z2 = zScore(state.x2, state.mu2, state.sg2); plots.a.draw({ xlim: [-4, 4], ylim: [0, 1], cursor: clamp(z, -4, 4), series: [{ x: zs, y: zs.map(normCdf), color: '--c-I', label: 'share of people below vs standard deviations from the average' }] }); hud.set('a', state.two ? `A beats ${pct(normCdf(z))} of the class, B beats ${pct(normCdf(z2))}: ${Math.abs(z - z2) < 1e-9 ? 'equally good' : z2 > z ? 'B is the better result' : 'A is the better result'}` : `z = (${fmt(state.x)} − ${fmt(state.mu)})/${fmt(state.sg)} = ${fmt(z)}: better than ${pct(normCdf(z))} of the class`, 'good'); hud.set('b', 'About 68 % of all results lie within 1 standard deviation of the average, 95 % within 2, and 99.7 % within 3.');
      },
      joint(S) {
        const { rho, sy, x0 } = state, K = once(`c${rho},${sy}`, () => cloud(1200, rho, sy)), c = S.c, R = 3.4, RY = 3.4 * 2, P = S.p, Q = S.q, cut = K.y.filter((_, i) => Math.abs(K.x[i] - x0) < 0.2), G = conditional(x0, rho, sy), s = sumSd(rho, sy), s0 = Math.hypot(1, sy); P.set(-3.1, 0, 5, 5, [-R, R], [-RY, RY], { x: 'X', y: 'Y' }).paint('', null); c.begin(); K.x.forEach((v, i) => { const y = K.y[i], on = Math.abs(v - x0) < 0.2; if (P.inside(v, y)) c.ball([P.X(v), on ? -0.15 : 0, P.Z(y)], on ? 0.065 : 0.04, on ? '--c-I' : '--c-B'); });
        for (const e of [-0.2, 0.2]) P.line(c, [x0 + e, x0 + e], [-RY, RY], '--c-I', 0.02, -0.05); P.line(c, [-R, R], [-R * rho * sy, R * rho * sy], '--c-v', 0.03, -0.1); P.dots(c, [[x0, G.m]], '--c-v', 0.13, -0.25);
        // the slice, laid down as a pile beside everybody's curve
        const pk = Math.max(normPdf(0, 0, G.s), normPdf(0, 0, sy)); Q.set(3.2, 1.35, 5.4, 2.1, [-RY, RY], [0, pk * 1.1], { title: `Y: everybody (blue), only the slice (orange)` }).paint('', null); const ys = samples(-RY, RY, 160); area(c, Q, (v) => normPdf(v, G.m, G.s), Math.max(-RY, G.m - 4 * G.s), Math.min(RY, G.m + 4 * G.s), c.blend('--panel', '--c-I', 0.65), 60); Q.line(c, ys, ys.map((v) => normPdf(v, 0, sy)), '--c-B', 0.04); Q.line(c, ys, ys.map((v) => normPdf(v, G.m, G.s)), '--c-I', 0.04);
        const u = 0.8; [['X alone', 1, '--c-B'], ['Y alone', sy, '--c-B'], ['X + Y', s, '--c-v'], ['X + Y if unrelated', s0, '--c-ref']].forEach(([n, v, col], i) => { const z = -0.55 - i * 0.55; c.text(n, 2.6, z, col, 1); c.block([2.75 + u * v / 2, 0, z], u * v, 0.3, 0.32, col); c.text(fmt(v), 2.85 + u * v, z, col, 0); }); c.text('how widely each one spreads (standard deviation)', 3.2, -0.1).end();
        const r = samples(-0.99, 0.99, 100); plots.a.draw({ xlim: [-1, 1], cursor: rho, series: [{ x: r, y: r.map((v) => sumSd(v, sy)), color: '--c-v', label: 'spread of X + Y vs correlation ρ' }] }); hud.set('a', `Everybody: Y is 0 ± ${fmt(sy)}. In the slice at X = ${fmt(x0)} (${cut.length} dots): Y is ${fmt(G.m)} ± ${fmt(G.s)}`, Math.abs(rho) > 0.5 ? 'good' : ''); hud.set('b', `${Math.abs(rho) < 0.02 ? 'The slice looks like everybody: X says nothing about Y.' : `The correlation ρ = ${fmt(rho)} moves the slice and makes it narrower, by √(1 − ρ²).`} Var(X + Y) = 1 + ${fmt(sy * sy)} ${rho < 0 ? '−' : '+'} 2·${fmt(Math.abs(rho * sy))} = ${fmt(s * s)}${rho < -0.02 ? ': opposite movements cancel out' : ''}.`);
      },
    };
    return C.run(draw, { normal: 12, joint: 0 });
  },
};
