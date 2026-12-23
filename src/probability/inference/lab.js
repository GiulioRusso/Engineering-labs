// Sixty repeated experiments that try to catch the truth, and two crowds of results with a line drawn between them.
import { createKit, KITCAMS, clamp, fmt, mix, samples } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { intervals, Phi, zOf, test } from './model.js';
import { normPdf } from '../core/model.js';
import { area, keep, lin, pct, pile, scale } from '../scene.js';

const D = 13, M = 60;

export default {
  id: 'inference', title: 'Statistical inference', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { n: 10, conf: 0.95, d: 0.4, nt: 25, alpha: 0.05, zobs: 1.2 },
  cases: [
    { id: 'ci', label: 'Confidence intervals', idea: 'Repeat the same experiment sixty times. Each time you get a slightly different answer, with a bar around it. The bars are made so that most of them, not all, catch the truth.', plots: ['a'], set: {}, examples: [
      { id: 'c80', label: '80% intervals: shorter, miss more', controls: ['conf'], set: { conf: 0.8 } },
      { id: 'n100', label: 'n = 100: narrower, same 95%', controls: ['n'], set: { n: 100 } },
    ] },
    { id: 'test', label: 'Hypothesis test', idea: 'Blue: results when there is no effect. Orange: results when there is one. Draw a line and call everything to its right a discovery: some will be false, and some real effects will be missed.', plots: ['a'], set: {}, examples: [
      { id: 'big', label: 'More data: more power', controls: ['nt'], set: { nt: 100 } },
      { id: 'strict', label: 'α = 0.01: fewer false alarms, less power', controls: ['alpha'], set: { alpha: 0.01 } },
    ] },
  ],
  controls: [
    { title: 'Experiment', show: (s) => s.case === 'ci', items: [{ id: 'n', label: 'Sample size n', unit: '', min: 2, max: 200, log: true }, { id: 'conf', label: 'Confidence level', unit: '', min: 0.5, max: 0.99, step: 0.01 }] },
    { title: 'Test', show: (s) => s.case === 'test', items: [{ id: 'd', label: 'True effect (in σ)', unit: '', min: 0, max: 1.5, step: 0.01 }, { id: 'nt', label: 'Sample size n', unit: '', min: 2, max: 200, log: true }, { id: 'alpha', label: 'Significance α', unit: '', min: 0.001, max: 0.2, log: true }, { id: 'zobs', label: 'Observed z', unit: '', min: -1, max: 5, step: 0.01 }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); C.on('ci test', (g) => ({ c: createCircuit(k, { parent: g, balls: 900, blocks: 400 }), p: createPlate(k, { parent: g, id: 'pl' }) }));
    const draw = {
      ci(S, t) {
        S.p.show(false); const n = Math.round(state.n), I = once(`${n},${state.conf}`, () => intervals(M, n, state.conf)), f = M * clamp(t / (D - 1.5)), i = Math.min(M, Math.ceil(f)), z = zOf(1 - (1 - state.conf) / 2), c = S.c, w = 4.2; c.begin(); const X = scale(c, -5.6, 5.6, -2.2, [10 - w, 10 + w], { at: [6, 7, 8, 9, 10, 11, 12, 13, 14] }), Z = (j) => 2.3 - j * 0.073; c.tube([X(10), 0.1, -2.2], [X(10), 0.1, 2.5], 0.035, '--c-v'); c.text('the truth', X(10), 2.65, '--c-v');
        I.slice(0, i).forEach((v, j) => { const u = clamp((f - j) * 1), a = mix(v.x, v.lo, u), b = mix(v.x, v.hi, u), col = v.hit ? '--c-B' : '--c-north'; c.tube([X(Math.max(10 - w, a)), 0, Z(j)], [X(Math.min(10 + w, b)), 0, Z(j)], j === i - 1 ? 0.045 : 0.024, col); c.ball([X(clamp(v.x, 10 - w, 10 + w)), -0.05, Z(j)], j === i - 1 ? 0.1 : 0.045, col); }); const hit = I.slice(0, i).filter((v) => v.hit).length; c.text(`caught it: ${hit}`, -5.6, 2.3, '--c-B', 0).text(`missed it: ${i - hit}`, -5.6, 1.95, '--c-north', 0).end();
        const cs = lin(0.5, 0.99, 60); plots.a.draw({ xlim: [50, 99], ylim: [0, 8], cursor: 100 * state.conf, series: [[n, '--c-B', 2.6], [4 * n, '--c-F', 1.4]].map(([m, col, wd], j) => ({ x: cs.map((v) => 100 * v), y: cs.map((v) => 4 * zOf(1 - (1 - v) / 2) / Math.sqrt(m)), color: col, width: wd, label: j ? `${m} measurements` : `width of the bar vs confidence (%): ${m} measurements` })) });
        hud.set('a', `${hit} of ${i || 1} bars catch the truth: ${pct(hit / (i || 1))}. In the long run it is ${pct(state.conf)}`, 'good'); hud.set('b', `Each bar is the average of ${n} measurements ± ${fmt(z)}·σ/√${n} = ± ${fmt(2 * z / Math.sqrt(n))}. The truth stands still, the bars jump. "${pct(state.conf)}" says how often this recipe works, not how sure one bar is. Four times the data halve the bars.`);
      },
      test(S) {
        const n = Math.round(state.nt), T = test(state.d, n, state.alpha), c = S.c, P = S.p, x0 = -3.6, x1 = Math.max(6, T.shift + 3.6), xs = samples(x0, x1, 200), f0 = (z) => normPdf(z), f1 = (z) => normPdf(z, T.shift), pv = 1 - Phi(state.zobs); P.set(0, 0.35, 11, 3.6, [x0, x1], [0, 0.46], { x: 'result of the experiment, in units of its own uncertainty (z)' }).paint('', null); c.begin(); area(c, P, f1, T.zc, x1, c.blend('--panel', '--c-v', 0.45), 90, 0.2); area(c, P, f1, x0, T.zc, c.blend('--panel', '--c-I', 0.4), 90, 0.2); area(c, P, f0, T.zc, x1, '--c-north', 60, 0.05); P.line(c, xs, xs.map(f0), '--c-B', 0.045, 0); P.line(c, xs, xs.map(f1), '--c-I', 0.045, 0); P.line(c, [T.zc, T.zc], [0, 0.46], '--ink', 0.03, -0.1);
        c.text('no effect', P.X(0), P.Z(0.425), '--c-B'); if (T.shift > 1.4) c.text('real effect', P.X(T.shift), P.Z(0.425), '--c-I'); c.text('call it a discovery →', P.X(T.zc) + 0.1, 2.35, '', 0); const zo = clamp(state.zobs, x0, x1); c.ball([P.X(zo), -0.3, P.Z(0) + 0.15], 0.15, '--accent'); c.text('your result', P.X(zo), P.Z(0) + 0.45, '--accent'); [['false alarms α', state.alpha, '--c-north'], ['found (power)', T.power, '--c-v'], ['missed β', T.beta, '--c-I']].forEach(([m, v, col], i) => { const x = -4.6 + i * 3.7; c.block([x + 1.2 * v, 0, -2.45], Math.max(0.02, 2.4 * v), 0.3, 0.2, col); c.text(`${m}: ${pct(v)}`, x, -2.13, col, 0); }); c.end();
        const ns = lin(2, 200, 100); plots.a.draw({ xlim: [2, 200], ylim: [0, 1], cursor: n, series: [{ x: ns, y: ns.map((m) => test(state.d, m, state.alpha).power), color: '--c-v', label: 'chance to find a real effect vs number of measurements' }] }); hud.set('a', `Your result z = ${fmt(state.zobs)}: with no effect, one this large or larger happens in ${pct(pv)} of the cases (the p-value) → ${pv < state.alpha ? 'a discovery' : 'not enough'}`, pv < state.alpha ? 'good' : ''); hud.set('b', `Move the line right: fewer false alarms, more misses. More data push the orange hill away from the blue one, and only that helps both. The p-value is not the chance that there is no effect.`);
      },
    };
    return C.run(draw, { ci: D, test: 0 });
  },
};
