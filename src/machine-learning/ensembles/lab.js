// Many weak voices make a strong one: trees that each saw a different draw of the points and then vote, and simple cuts
// added one by one, each looking after the mistakes of those before.
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { predict } from '../classic/model.js';
import { data, TEST, forest, vote, acc, adaboost, boostScore } from './model.js';
import { CLS, keep } from '../scene.js';

const D = 12, R = 3, SQ = [[-R, R], [-R, R]], TMAX = 60, MMAX = 80, P = data();

export default {
  id: 'ensembles', title: 'Ensembles', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { T: 20, depth: 10, M: 20 },
  cases: [
    { id: 'forest', label: 'Bagging trees', controls: ['T', 'depth'], idea: 'One deep tree is nervous: it learns every accident of the points it saw. Let many trees, each with a different draw, vote together, and the accidents cancel.', plots: ['a'], set: { T: 20, depth: 10 }, examples: [
      { id: 'one', label: 'One tree: jagged', set: { T: 1 } },
      { id: 'sixty', label: 'Sixty trees', set: { T: 60 } },
      { id: 'stumpy', label: 'Shallow trees (depth 2)', set: { depth: 2, T: 60 } },
    ] },
    { id: 'boosting', label: 'Boosting stumps', controls: ['M'], idea: 'One straight cut is a poor judge. Add another that cares most about the points the first got wrong, then another. Together they follow the curve.', plots: ['a'], set: { M: 20 }, examples: [
      { id: 'first', label: 'Round 1: one cut', set: { M: 1 } },
      { id: 'five', label: 'Five rounds', set: { M: 5 } },
      { id: 'eighty', label: 'Eighty rounds: memorising', set: { M: 80 } },
    ] },
  ],
  controls: [
    { title: 'Random forest (bagging)', show: (s) => s.case === 'forest', items: [
      { id: 'T', label: 'Trees', unit: '', min: 1, max: TMAX, step: 1 }, { id: 'depth', label: 'Depth of each tree', unit: '', min: 1, max: 12, step: 1 },
    ] },
    { title: 'AdaBoost', show: (s) => s.case === 'boosting', items: [{ id: 'M', label: 'Rounds (stumps)', unit: '', min: 1, max: MMAX, step: 1 }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep();
    C.on('forest boosting', (g) => ({ c: createCircuit(k, { parent: g }), p: createPlate(k, { parent: g, id: 'pa', nx: 60, ny: 60 }), q: createPlate(k, { parent: g, id: 'pb', nx: 60, ny: 60 }) })); const N = samples(1, TMAX, TMAX), Ms = samples(1, MMAX, MMAX);
    const draw = {
      forest(S, t) {
        const T = Math.round(state.T), d = Math.round(state.depth), { F, cv, one } = once(`f${d}`, () => { const F = forest(P, TMAX, d); return { F, cv: N.map((n) => 100 * acc(TEST, (x, y) => vote(F, x, y, n))), one: F.map((q) => 100 * acc(TEST, (x, y) => predict(q, x, y))) }; }), i = Math.floor(t / 1) % T, c = S.c; S.p.set(-3.2, 0, 4.9, 4.9, ...SQ, { title: `tree ${i + 1} alone: ${fmt(one[i])} %` }).paint(`${d},${i}`, (x, y) => predict(F[i], x, y)); S.q.set(3, 0, 4.9, 4.9, ...SQ, { title: `the vote of ${T}: ${fmt(cv[T - 1])} %` }).paint(`${d},${T}`, (x, y) => vote(F, x, y, T)); c.begin(); for (const q of [S.p, S.q]) q.dots(c, P, (p) => CLS[p[2]], 0.06); c.end();
        plots.a.draw({ xlim: [1, TMAX], ylim: [70, 100], cursor: T, series: [{ x: N, y: cv, color: '--c-v', label: 'new points right (%) vs trees: the vote' }, { x: N, y: one, color: '--c-ref', width: 1.2, label: 'each tree alone' }] }); const mean = one.slice(0, T).reduce((a, b) => a + b, 0) / T; hud.set('a', `Together ${fmt(cv[T - 1])} % of new points right; alone the trees reach ${fmt(mean)} % on average`, cv[T - 1] > mean ? 'good' : ''); hud.set('b', `Each tree grows on its own draw: 200 points taken from the 200, with repeats. The vote removes what differs from tree to tree. A mistake they all share stays${d < 4 ? ', as here: the trees are too simple' : ''}.`);
      },
      boosting(S, t) {
        const M = Math.round(state.M), Rr = once('b', () => adaboost(P, MMAX)), cv = once('bc', () => Ms.map((m) => [P, TEST].map((Q) => 100 * acc(Q, (x, y) => (boostScore(Rr, x, y, m) > 0 ? 1 : 0))))), m = Math.max(1, Math.min(M, Math.ceil(clamp(t / (D - 3)) * M))), now = Rr[m - 1], c = S.c, big = 1 / P.length, w = m > 1 ? Rr[m - 2].w : null; S.p.set(-3.2, 0, 4.9, 4.9, ...SQ, { title: `cut number ${m}` }).paint(`c${m}`, (x, y) => (now.s * ([x, y][now.f] >= now.thr ? 1 : -1) > 0 ? 1 : 0), ...CLS, 0.32); S.q.set(3, 0, 4.9, 4.9, ...SQ, { title: `all ${m} cuts together` }).paint(`b${m}`, (x, y) => 1 / (1 + Math.exp(-2 * boostScore(Rr, x, y, m)))); c.begin();
        P.forEach((p, i) => { if (!S.p.inside(p[0], p[1])) return; const g = w ? clamp(Math.sqrt(w[i] / big), 0.4, 2.6) : 1; c.ball([S.p.X(p[0]), 0, S.p.Z(p[1])], 0.065 * g, CLS[p[2]]); }); S.q.dots(c, P, (p) => CLS[p[2]], 0.06); S.p.line(c, ...(now.f === 0 ? [[now.thr, now.thr], [-R, R]] : [[-R, R], [now.thr, now.thr]]), '--c-north', 0.05, -0.1); c.end();
        plots.a.draw({ xlim: [1, MMAX], ylim: [75, 100], cursor: m, series: [{ x: Ms, y: cv.map((q) => q[1]), color: '--c-I', label: 'right answers (%) vs cuts: new points' }, { x: Ms, y: cv.map((q) => q[0]), color: '--c-ref', label: 'known points' }] }); hud.set('a', `${m} cut${m > 1 ? 's' : ''}: ${fmt(cv[m - 1][1])} % of new points right, ${fmt(cv[m - 1][0])} % of the known ones`, cv[m - 1][1] > 86 ? 'good' : ''); hud.set('b', `Large balls on the left are the points that were often wrong: they count more for this cut. Its weighted error is ε = ${fmt(now.eps)}, so its voice is α = ½·ln((1 − ε)/ε) = ${fmt(now.alpha)}.`);
      },
    };
    return C.run(draw, { forest: (s) => (Math.round(s.T) > 1 ? D : 0), boosting: (s) => (Math.round(s.M) > 1 ? D : 0) });
  },
};
