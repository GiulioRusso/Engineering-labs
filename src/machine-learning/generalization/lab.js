// Learning the curve and not the accidents: a bendable line through noisy points, forty learners with forty draws, a
// penalty (or a timely stop) that keeps the line calm, a test made from the known points; and why "92 % right" can be useless.
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { createColumns } from '../../physics/scene.js';
import { createKnob } from '../../lib/viz/knob.js';
import { truth, sample, TEST, fit, predict, mse, biasVariance, gdPath, cvError, confusion } from './model.js';
import { crowd, keep } from '../scene.js';

const D = 12, XS = samples(-1, 1, 160), DS = samples(0, 15, 16), D13 = DS.slice(0, 13), BOX = [[-1, 1], [-2.2, 2.2]], lg = (v) => Math.log10(Math.max(v, 1e-6)), Y = (w) => XS.map((x) => predict(w, x));

export default {
  id: 'generalization', title: 'Generalization', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { d: 3, n: 20, noise: 0.3, lam: -3, k: 5, th: 1, sep: 2, how: 'penalty' },
  cases: [
    { id: 'capacity', label: 'Capacity', idea: 'A stiff line misses the shape. A very bendable one passes through every point, accidents included, and is wrong everywhere else. The best is in between.', plots: ['a'], set: {}, examples: [
      { id: 'under', label: 'Degree 1: underfits', controls: ['d'], set: { d: 1 } },
      { id: 'over', label: 'Degree 12: memorises the noise', controls: ['d'], set: { d: 12 } },
      { id: 'more', label: 'Degree 12 with 60 points', controls: ['n'], set: { d: 12, n: 60 } },
    ] },
    { id: 'biasvar', label: 'Bias and variance', idea: 'Forty learners, each with its own thirty points. Stiff ones all agree and are all wrong; bendable ones are right on average, but each one alone is wild.', plots: ['a'], set: {}, examples: [
      { id: 'rigid', label: 'Degree 1: all wrong the same way', controls: ['d'], set: { d: 1 } },
      { id: 'wild', label: 'Degree 10: right on average, each one wild', controls: ['d'], set: { d: 10 } },
    ] },
    { id: 'ridge', label: 'Ridge regularization', idea: 'Keep the bendable line, but make bending cost something. It then follows the shape and leaves the accidents alone.', plots: ['a'], set: { d: 12 }, examples: [
      { id: 'none', label: 'λ ≈ 0: wiggles', controls: ['lam'], set: { lam: -6 } },
      { id: 'strong', label: 'λ = 10: too stiff', controls: ['lam'], set: { lam: 1 } },
      { id: 'early', label: 'Stop the training early instead', controls: ['how'], set: { how: 'early' } },
    ] },
    { id: 'cv', label: 'Cross-validation', idea: 'No new points to test on? Hide a few of your own, learn from the rest, and test on the hidden ones. Then hide the next few.', plots: ['a'], set: {}, examples: [
      { id: 'loo', label: 'k = 10', controls: ['k'], set: { k: 10 } },
    ] },
    { id: 'imbalance', label: 'Accuracy lies', idea: 'Only 80 people in 1000 are ill. Tell everyone they are healthy and you are right 92 times in 100, and you have helped nobody.', plots: ['a'], set: {}, examples: [
      { id: 'never', label: 'Always say “negative”', controls: ['th'], set: { th: 6 } },
      { id: 'low', label: 'Low threshold: catch them all', controls: ['th'], set: { th: 0.5 } },
    ] },
  ],
  controls: [
    { title: 'Model', show: (s) => ['capacity', 'biasvar', 'cv'].includes(s.case), items: [{ id: 'd', label: 'Polynomial degree', unit: '', min: 0, max: 15, step: 1 }] },
    { title: 'Data', show: (s) => s.case === 'capacity', items: [{ id: 'n', label: 'Training points', unit: '', min: 8, max: 80, step: 1 }, { id: 'noise', label: 'Noise σ', unit: '', min: 0, max: 0.8, step: 0.01 }] },
    { title: 'Ridge', show: (s) => s.case === 'ridge', items: [{ id: 'how', label: 'Kept calm by', type: 'segmented', options: [['penalty', 'A penalty'], ['early', 'Stopping early']] }, { id: 'lam', show: (s) => s.how !== 'early', label: 'log₁₀ λ', unit: '', min: -7, max: 2, step: 0.05 }] },
    { title: 'Folds', show: (s) => s.case === 'cv', items: [{ id: 'k', label: 'Folds k', unit: '', min: 2, max: 10, step: 1 }] },
    { title: 'Classifier', show: (s) => s.case === 'imbalance', items: [{ id: 'th', label: 'Decision threshold', unit: '', min: -2, max: 6, step: 0.01 }, { id: 'sep', label: 'Class separation', unit: 'σ', min: 0.5, max: 4, step: 0.05 }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); let knob = null, X = null;
    C.on('capacity biasvar ridge cv', (g) => ({ c: createCircuit(k, { parent: g, tubes: 9000, balls: 900 }), p: createPlate(k, { parent: g, id: 'pg' }), cols: createColumns(k, { parent: g }) }));
    C.on('imbalance', (g) => { knob = createKnob(g, '--accent', 0.17); return { c: createCircuit(k, { parent: g, balls: 1300 }), cols: createColumns(k, { parent: g, id: 'ci' }) }; });
    ctx.handles.add({ object: knob.group, axes: 'x', hint: 'Drag the threshold', get: () => knob.get(), set: ([x]) => { state.th = clamp(X.inv(x), -2, 6); ctx.requestUpdate(); ctx.panelSync(); } });
    const stage = (S) => { S.p.set(-1.6, 0, 7.6, 4.9, ...BOX); S.p.paint('', null); S.c.begin(); return S.c; }, real = (S) => S.p.line(S.c, XS, XS.map(truth), '--c-v', 0.022, 0.2);
    const miss = (S, w, P) => { for (const [x, y] of P) S.p.line(S.c, [x, x], [y, predict(w, x)], '--c-north', 0.018, 0.1); }, errs = (S, a, b, names = ['known points', 'new points']) => S.cols.set(3.4, -2, 3.6, Math.max(0.6, Math.min(3, Math.max(a, b))), [[names[0], Math.min(a, 3), '--c-E'], [names[1], Math.min(b, 3), '--c-north']], '', 1.6);
    const draw = {
      capacity(S) {
        const P = sample(state.n, { noise: state.noise }), w = fit(P, state.d), { tr, te } = once(`c${state.n},${state.noise}`, () => { const W = DS.map((d) => fit(P, d)); return { tr: W.map((v) => mse(v, P)), te: W.map((v) => mse(v, TEST)) }; }), best = te.indexOf(Math.min(...te)), c = stage(S); S.p.dots(c, TEST.slice(0, 150), '--c-ref', 0.035, 0.2); real(S); miss(S, w, P); S.p.line(c, XS, Y(w), '--c-B', 0.05); S.p.dots(c, P, '--c-E', 0.1, -0.05); c.end(); errs(S, tr[state.d], te[state.d]);
        plots.a.draw({ xlim: [0, 15], ylim: [-3, 1], cursor: state.d, series: [{ x: DS, y: te.map(lg), color: '--c-north', label: 'log₁₀ of the error vs bendiness (degree): new points' }, { x: DS, y: tr.map(lg), color: '--c-E', label: 'known points' }] }); hud.set('a', `Degree ${state.d}: error ${fmt(tr[state.d])} on the known points, ${fmt(te[state.d])} on new ones`, te[state.d] < 1.15 * te[best] ? 'good' : 'bad'); hud.set('b', `Green is the true curve, blue the learnt one. More bend always lowers the error on the known points; on new points it is lowest at degree ${best}. Error = mean squared miss.`);
      },
      biasvar(S, t) {
        const B = once(`b${state.d}`, () => biasVariance(state.d)), all = once('all', () => D13.map((d) => biasVariance(d, { runs: 25 }))), c = stage(S), n = B.preds.length, f = clamp(t / (D - 3)) * n, m = Math.max(1, Math.min(n, Math.ceil(f))), pick = (a) => a.filter((_, i) => i % 2 === 0), xs = pick(B.xs); for (let i = 0; i < m; i++) S.p.line(c, xs, pick(B.preds[i]), i === m - 1 && f < n ? '--accent' : '--c-ref', i === m - 1 && f < n ? 0.035 : 0.012, i === m - 1 ? 0 : 0.2); if (f < n) S.p.dots(c, sample(30, { seed: 99 + m }), '--c-E', 0.06, -0.1); const mean = xs.map((_, j) => { let s = 0; for (let i = 0; i < m; i++) s += B.preds[i][2 * j]; return s / m; }); S.p.line(c, xs, mean, '--c-B', 0.055, -0.05); real(S); c.end();
        S.cols.set(3.2, -2, 3.6, Math.max(0.3, Math.min(3, B.bias2), Math.min(3, B.variance)), [['bias²', Math.min(3, B.bias2), '--c-B'], ['variance', Math.min(3, B.variance), '--c-ref'], ['noise', B.noise2, '--c-E']], '', 1.25); plots.a.draw({ xlim: [0, 12], ylim: [-4, 1], cursor: Math.min(12, state.d), series: [{ x: D13, y: all.map((a) => lg(a.bias2)), color: '--c-B', label: 'log₁₀ of the error vs bendiness (degree): average off (bias²)' }, { x: D13, y: all.map((a) => lg(a.variance)), color: '--c-ref', label: 'they differ (variance)' }, { x: D13, y: all.map((a) => lg(a.bias2 + a.variance + a.noise2)), color: '--c-north', label: 'total' }] });
        hud.set('a', `Off on average ${fmt(B.bias2)} + differing ${fmt(B.variance)} + noise ${fmt(B.noise2)} = expected error ${fmt(B.bias2 + B.variance + B.noise2)}`, B.bias2 + B.variance < 0.1 ? 'good' : 'bad'); hud.set('b', 'Blue is the average of all the learners, green the true curve. Bias is the distance between the two; variance is how far the single grey lines stray from blue.');
      },
      ridge(S, t) {
        const P = sample(20), early = state.how === 'early', c = stage(S); let w, cur, lam = 10 ** state.lam;
        if (early) { const G = once('gd', () => { const g = gdPath(P, 12, { steps: 6000, every: 60, lr: 0.03 }); return { g, tr: g.map((v) => mse(v, P)), te: g.map((v) => mse(v, TEST)) }; }), n = G.g.length, i = Math.min(n - 1, Math.floor(clamp(t / (D - 1.5)) * n)), best = G.te.indexOf(Math.min(...G.te)), x = G.g.map((_, j) => 60 * j); w = G.g[i]; cur = [G.tr[i], G.te[i]]; plots.a.draw({ xlim: [0, x.at(-1)], ylim: [-2.5, 0.5], cursor: 60 * i, series: [{ x, y: G.te.map(lg), color: '--c-north', label: 'log₁₀ of the error vs training steps: new points' }, { x, y: G.tr.map(lg), color: '--c-E', label: 'known points' }], markers: [{ x: 60 * best, y: lg(G.te[best]), color: '--c-v', r: 5 }] });
          hud.set('a', `Step ${60 * i}: error on new points ${fmt(cur[1])}${i > best ? `; it was lowest, ${fmt(G.te[best])}, at step ${60 * best}` : ''}`, Math.abs(i - best) < 8 ? 'good' : ''); hud.set('b', 'Training starts from a flat line and learns the broad shape first, the wiggles last. Stopping at the green dot is as good as a penalty.'); } else { const L = once('l', () => { const x = samples(-7, 2, 60), W = x.map((l) => fit(P, 12, 10 ** l)); return { x, tr: W.map((v) => lg(mse(v, P))), te: W.map((v) => lg(mse(v, TEST))) }; }); w = fit(P, 12, lam); cur = [mse(w, P), mse(w, TEST)]; plots.a.draw({ xlim: [-7, 2], ylim: [-3, 1], cursor: state.lam, series: [{ x: L.x, y: L.te, color: '--c-north', label: 'log₁₀ of the error vs log₁₀ of the price λ: new points' }, { x: L.x, y: L.tr, color: '--c-E', label: 'known points' }] });
          hud.set('a', `λ = ${fmt(lam)}: ${state.lam < -4 ? 'bending is almost free, and the wiggles are back' : state.lam > 0 ? 'bending is so dear that the line goes flat' : 'calm, and close to the true curve'} (error on new points ${fmt(cur[1])})`, cur[1] < 0.2 ? 'good' : 'bad'); hud.set('b', `Smallest value of: squared misses + λ·|w|². Same 20 points and degree 12 as before. Size of the coefficients: |w| = ${fmt(Math.hypot(...w))}.`); }
        real(S); miss(S, w, P); S.p.line(c, XS, Y(w), '--c-B', 0.05); S.p.dots(c, P, '--c-E', 0.1, -0.05); c.end(); errs(S, ...cur);
      },
      cv(S, t) {
        const P = sample(30), K = Math.round(state.k), f = Math.floor(t / D * K) % K, inn = P.filter((_, i) => i % K !== f), out = P.filter((_, i) => i % K === f), w = fit(inn, state.d), c = stage(S), E = once(`e${state.d},${K}`, () => samples(0, K - 1, K).map((q) => mse(fit(P.filter((_, i) => i % K !== q), state.d), P.filter((_, i) => i % K === q)))); S.p.line(c, XS, Y(w), '--c-B', 0.05); S.p.dots(c, inn, '--c-E', 0.1, -0.05); miss(S, w, out); for (const p of out) { if (S.p.inside(p[0], p[1])) c.halo([S.p.X(p[0]), 0.2, S.p.Z(p[1])], 0.35, '--c-north'); } S.p.dots(c, out, '--c-north', 0.12, -0.05);
        const x0 = 2.8, w0 = 3 / K, top = Math.max(0.4, Math.min(2, Math.max(...E))); E.forEach((e, i) => { if (i <= f) { const h = 2.8 * Math.min(1, e / top); c.block([x0 + w0 * (i + 0.5), 0, -1.9 + h / 2], w0 * 0.8, 0.4, h, i === f ? '--c-north' : '--c-ref'); } }); const mean = E.reduce((a, b) => a + b, 0) / K; c.tube([x0, -0.3, -1.9 + 2.8 * Math.min(1, mean / top)], [x0 + 3, -0.3, -1.9 + 2.8 * Math.min(1, mean / top)], 0.025, '--c-v'); c.text(`average ${fmt(mean)}`, x0 + 1.5, 1.3, '--c-v').text(`error on hidden part 1 … ${K}`, x0 + 1.5, -2.2).end(); S.cols.show(false);
        const V = once(`cv${K}`, () => ({ cv: D13.map((d) => cvError(P, d, K)), te: D13.map((d) => mse(fit(P, d), TEST)) })), best = V.cv.indexOf(Math.min(...V.cv)); plots.a.draw({ xlim: [0, 12], ylim: [-2.5, 1], cursor: Math.min(12, state.d), series: [{ x: D13, y: V.cv.map(lg), color: '--c-v', label: 'log₁₀ of the error vs bendiness (degree): from hidden points' }, { x: D13, y: V.te.map(lg), color: '--c-north', label: 'really new points' }] });
        hud.set('a', `The hidden points choose degree ${best}; really new points would choose ${V.te.indexOf(Math.min(...V.te))}`, 'good'); hud.set('b', `${P.length} points in ${K} parts. Red ones are hidden now: the line has not seen them. Every part is hidden once, and the average of the ${K} errors is the verdict.`);
      },
      imbalance(S) {
        const { th, sep } = state, M = confusion(th, { sep }), c = S.c, x0 = -5.8, x1 = 2.4, r = [-4, 7]; c.begin(); const F = crowd(c, { x0, x1, z: -0.7, range: r, neg: 920, pos: 80, sep, t: th }); X = { inv: (x) => r[0] + (x - x0) / (x1 - x0) * (r[1] - r[0]) }; knob.set([F(th), -0.2, 2.2]); const n = Math.round; c.text('920 healthy', x0, 1.9, '--c-B', 0).text('80 ill', x0, -1.6, '--c-E', 0).text(`${n(M.FP)} false alarms`, x1, 0.9, '--c-north', 1).text(`${n(M.TP)} found`, x1, -1.9, '--c-v', 1).text(`${n(M.FN)} missed`, F(th) - 0.2, -2.05, '--c-E', 1).text('test score →', x1, -2.6, '', 1).text('called ill →', F(th) + 0.15, 2.55, '--accent', 0).end();
        S.cols.set(3.3, -2, 3.8, 100, [['all right', 100 * M.acc, '--c-ref'], ['ill found', 100 * M.rec, '--c-v'], ['alarms true', 100 * M.prec, '--c-B']], '%', 1.25); const x = samples(-2, 6, 120), V = x.map((v) => confusion(v, { sep })); plots.a.draw({ xlim: [-2, 6], ylim: [0, 105], cursor: th, series: [{ x, y: V.map((v) => 100 * v.acc), color: '--c-ref', label: 'share (%) vs threshold: all answers right (accuracy)' }, { x, y: V.map((v) => 100 * v.rec), color: '--c-v', label: 'ill people found (recall)' }, { x, y: V.map((v) => 100 * v.prec), color: '--c-B', label: 'alarms that are true (precision)' }] });
        hud.set('a', M.rec < 0.05 ? `${fmt(100 * M.acc)} % of the answers are right, and almost no ill person is found` : `${n(M.TP)} of 80 ill people found, with ${n(M.FP)} false alarms`, M.rec < 0.5 ? 'bad' : 'good'); hud.set('b', `Accuracy = (${n(M.TP)} + ${n(M.TN)})/1000 = ${fmt(100 * M.acc)} %. Recall = ${n(M.TP)}/80 = ${fmt(100 * M.rec)} %. Precision = ${n(M.TP)}/(${n(M.TP)} + ${n(M.FP)}) = ${fmt(100 * M.prec)} %. Drag the threshold.`);
      },
    };
    return C.run(draw, { capacity: 0, biasvar: D, ridge: (s) => (s.how === 'early' ? D : 0), cv: D, imbalance: 0 }, { ambient: ['cv'] });
  },
};
