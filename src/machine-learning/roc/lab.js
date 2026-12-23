// A thousand cases sorted by score, one threshold, and the curve that shows every threshold at once.
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { createKnob } from '../../lib/viz/knob.js';
import { tpr, fpr, auc, at } from './model.js';
import { crowd } from '../scene.js';

export default {
  id: 'roc', title: 'ROC curves', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: 0,
  defaults: { d: 2, t: 1, prev: 0.3 },
  cases: [
    { id: 'roc', label: 'Threshold and ROC', idea: 'A classifier gives each case a score; you choose where "positive" begins. Catch more, and you raise more false alarms. The curve shows every choice at once.', plots: ['a'], controls: ['t', 'd', 'prev'], set: { d: 2, t: 1, prev: 0.3 }, examples: [
      { id: 'strict', label: 'A strict threshold', set: { t: 2.5 } },
      { id: 'perfect', label: 'Well separated: AUC ≈ 1', set: { d: 4, t: 2 } },
      { id: 'useless', label: 'No signal: the diagonal', set: { d: 0, t: 0 } },
      { id: 'rare', label: 'Rare positives: precision collapses', set: { prev: 0.01 } },
    ] },
  ],
  controls: [{ title: 'Classifier scores', items: [
    { id: 't', label: 'Threshold t: "positive" above', unit: '', min: -3, max: 6, step: 0.05 },
    { id: 'd', label: 'Separation d (signal)', unit: '', min: 0, max: 4, step: 0.05 },
    { id: 'prev', label: 'Share of positives', unit: '%', k: 100, min: 0.01, max: 0.5, log: true },
  ] }],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), x0 = -6, x1 = 1.4, r = [-3.6, 7]; let knob = null;
    C.on('roc', (g) => { knob = createKnob(g, '--accent', 0.17); return { c: createCircuit(k, { parent: g, balls: 1300 }), p: createPlate(k, { parent: g, id: 'pr' }) }; });
    ctx.handles.add({ object: knob.group, axes: 'x', hint: 'Drag the threshold', get: () => knob.get(), set: ([x]) => { state.t = clamp(r[0] + (x - x0) / (x1 - x0) * (r[1] - r[0]), -3, 6); ctx.requestUpdate(); ctx.panelSync(); } });
    const draw = {
      roc(S) {
        const { d, t, prev } = state, A = at(t, d, prev), pos = Math.round(1000 * prev), c = S.c, n = Math.round, s = samples(-4, 8, 90).reverse(); c.begin(); const X = crowd(c, { x0, x1, z: -0.5, range: r, neg: 1000 - pos, pos, sep: d, t }); knob.set([X(t), -0.2, 2.4]);
        c.text(`${1000 - pos} negatives`, x0, 2.1, '--c-B', 0).text(`${pos} positives`, x0, -1.7, '--c-E', 0).text(`${n(A.FP)} false alarms`, x1, 1.3, '--c-north', 1).text(`${n(A.TP)} caught`, x1, -2.1, '--c-v', 1).text('called positive →', X(t) + 0.15, 2.75, '--accent', 0).text('score →', x1, -2.6, '', 1); S.p.set(4.3, 0, 4, 4, [0, 1], [0, 1], { title: 'share of positives caught ↑', x: 'share of negatives flagged →' }); S.p.paint(`${d}`, (x, y) => { let a = -8, b = 12; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (fpr(m) > x) a = m; else b = m; } return y < tpr(a, d) ? 1 : 0.5; }, '--c-ref', '--c-v', 0.3);
        S.p.line(c, [0, 1], [0, 1], '--c-ref', 0.012); S.p.line(c, s.map(fpr), s.map((q) => tpr(q, d)), '--c-v', 0.045); S.p.line(c, [A.F, A.F], [0, A.T], '--c-north', 0.018); S.p.line(c, [0, A.F], [A.T, A.T], '--c-v', 0.018); c.ball([S.p.X(A.F), -0.1, S.p.Z(A.T)], 0.14, '--accent'); c.end();
        const x = samples(-3, 6, 181); plots.a.draw({ xlim: [-3, 6], ylim: [0, 105], cursor: t, series: [{ x, y: x.map((q) => 100 * at(q, d, prev).precision), color: '--c-B', label: 'share (%) vs threshold: alarms that are true (precision)' }, { x, y: x.map((q) => 100 * tpr(q, d)), color: '--c-v', label: 'positives caught (recall)' }] });
        hud.set('a', `${fmt(100 * A.T)} % of the positives caught, ${fmt(100 * A.F)} % of the negatives flagged; ${fmt(100 * A.precision)} % of the alarms are true`, A.precision < 0.3 || A.T < 0.5 ? 'bad' : 'good'); hud.set('b', `Moving the threshold runs the ball along the curve. The green area under it, AUC = ${fmt(auc(d))}, is the chance that a random positive scores higher than a random negative: ½ is a coin toss, 1 is perfect.`);
      },
    };
    return C.run(draw, { roc: 0 });
  },
};
