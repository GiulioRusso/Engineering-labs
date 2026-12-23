// A signal climbing through many layers and a correction coming back: what fades, what explodes, and why the size of the
// first random weights decides it.
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { INITS, probe } from './model.js';
import { POS, NEG, keep } from '../scene.js';

const D = 10, ROWS = 16;

export default {
  id: 'dynamics', title: 'Signals through deep networks', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { depth: 10, act: 'sigmoid', init: 'xavier' },
  cases: [
    { id: 'vanish', label: 'Vanishing gradients', idea: 'The signal climbs to the top and the correction comes back down. If every layer lets only a little through, the first layers never hear about the mistake.', plots: ['a'], controls: ['act', 'depth'], set: { act: 'sigmoid', init: 'xavier', depth: 10 }, examples: [
      { id: 'tanh', label: 'tanh: gradients get through', set: { act: 'tanh' } },
      { id: 'relu', label: 'ReLU with He weights', set: { act: 'relu', init: 'he' } },
      { id: 'deep', label: 'Sigmoid, 20 layers', set: { depth: 20 } },
    ] },
    { id: 'init', label: 'Weight initialisation', idea: 'Before any learning the weights are random numbers. Too small, and the signal dies on the way; too large, and every unit is stuck at its limit.', plots: ['a'], controls: ['init', 'act'], set: { act: 'tanh', init: 'xavier', depth: 10 }, examples: [
      { id: 'small', label: 'Too small: the signal dies', set: { init: 'small' } },
      { id: 'large', label: 'Too large: everything saturates', set: { init: 'large' } },
      { id: 'relu-xavier', label: 'ReLU with Xavier: halves each layer', set: { act: 'relu' } },
    ] },
  ],
  controls: [{ title: 'Network (64 units per layer)', items: [
    { id: 'depth', label: 'Layers', unit: '', min: 2, max: 20, step: 1 },
    { id: 'act', label: 'Activation', type: 'segmented', options: [['sigmoid', 'sigmoid'], ['tanh', 'tanh'], ['relu', 'ReLU'], ['linear', 'none']] },
    { id: 'init', label: 'Initial weights: std', type: 'select', options: Object.entries(INITS).map(([k, v]) => [k, v.label]) },
  ] }],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); C.on('vanish init', (g) => ({ c: createCircuit(k, { parent: g, blocks: 60 }) }));
    const look = (S, t, id) => {
      const n = Math.round(state.depth), P = once(`${n}${state.act}${state.init}`, () => probe({ depth: n, act: state.act, init: state.init })), c = S.c, back = id === 'vanish', x0 = -4.7, dx = 9.8 / Math.max(1, n - 1), X = (l) => x0 + l * dx, w = Math.min(0.26, dx * 0.33), top = 2.3, dz = (back ? 2.7 : 4.5) / (ROWS - 1), g = P.grad, gm = Math.max(...g), run = Math.floor(t / D * 2) % 2, u = (t % (D / 2)) / (D / 2), f = back ? clamp(u * 2.2) * (n + 0.5) : clamp(u * 1.3) * (n + 0.5), b = back ? n + 0.5 - clamp((u - 0.48) * 2.2) * (n + 0.5) : n + 1; c.begin();
      const mean = state.act === 'sigmoid' ? 0.5 : 0; for (let l = 0; l < n; l++) { const on = f > l ? 1 : 0.12, V = P.stats[l].values; for (let j = 0; j < ROWS; j++) { const v = on * (V[run * 64 + j] - mean) * (state.act === 'sigmoid' ? 2 : 1), z = top - j * dz; if (l) c.tube([X(l - 1) + w, 0.2, z], [X(l) - w, 0.2, z], 0.006, '--c-ref'); c.ball([X(l), 0, z], 0.022 + (w - 0.03) * Math.min(1, Math.abs(v)), Math.abs(v) < 0.02 ? '--c-ref' : v < 0 ? NEG : POS); } if (f > l && f < l + 1) c.block([X(l), 0.4, top - 7.5 * dz], w * 2.6, 0.05, 15 * dz + 0.5, c.blend('--panel', '--accent', 0.5)); c.text(`${l + 1}`, X(l), top + 0.35);
        if (back) { const h = 1.35 * g[l] / gm; if (b < l + 1) c.block([X(l), 0, -2.2 + Math.max(0.012, h) / 2], w * 2, 0.4, Math.max(0.012, h), '--c-north'); if (b > l && b < l + 1) c.ball([X(l), -0.3, -2.2 + h + 0.15], 0.13, '--accent'); } }
      c.text('layer', x0 - 0.5, top + 0.35, '', 1); if (back) { c.tube([x0 - 0.4, 0, -2.2], [X(n - 1) + 0.4, 0, -2.2], 0.012, '--c-ref'); c.text('signal →', x0 - 0.5, 0.9, '', 1).text('← correction', x0 - 0.5, -1.6, '--c-north', 1); } else c.text('signal →', x0 - 0.5, 0, '', 1); c.end(); const ls = samples(1, n, n), lg = (v) => Math.log10(Math.max(v, 1e-30));
      if (back) plots.a.draw({ xlim: [1, n], series: [{ x: ls, y: g.map((v) => lg(v / gm)), color: '--c-north', label: 'log₁₀ of the correction, compared with the largest vs layer' }] }); else plots.a.draw({ xlim: [1, n], ylim: [Math.min(-2, ...P.stats.map((q) => lg(q.std))), 1], series: [{ x: ls, y: P.stats.map((q) => lg(q.std)), color: POS, label: 'log₁₀ of the spread of the signal vs layer' }] });
      const r = g[0] / g[n - 1], sat = P.stats[n - 1].values.filter((v) => Math.abs(v) > 0.9).length / P.stats[n - 1].values.length, s1 = P.stats[0].std, sn = P.stats[n - 1].std;
      if (back) { hud.set('a', `The correction of layer 1 is ${r < 1e-2 ? `${Number((1 / r).toPrecision(2)).toLocaleString('en')} times smaller than` : `${fmt(r)} times`} that of layer ${n}${r < 1e-2 ? ': it hardly learns anything' : r > 100 ? ': its steps are far too large' : ': all layers can learn'}`, r < 1e-2 || r > 100 ? 'bad' : 'good'); hud.set('b', state.act === 'sigmoid' ? 'The slope of a sigmoid is never above ¼, so each layer passes on a quarter at most: 0.25¹⁰ ≈ 10⁻⁶.' : state.act === 'relu' ? 'The slope of a ReLU is 1 wherever it is on. With twice the variance in the weights (He), nothing is lost on the way.' : 'The slope is 1 around zero, so most of the correction gets through.'); }
      else { hud.set('a', state.act === 'tanh' && state.init === 'large' ? `Too large: ${fmt(100 * sat)} % of the units in the last layer are stuck near ±1` : `Spread ${fmt(s1)} in layer 1, ${fmt(sn)} in layer ${n}${sn < 0.05 ? ': the signal dies out' : sn > 20 ? ': the signal explodes' : ': the signal arrives'}`, sn < 0.05 || sn > 20 || (state.act === 'tanh' && sat > 0.4) ? 'bad' : 'good'); hud.set('b', `Weights drawn with a spread of ${INITS[state.init].label}, n = 64 units per layer. A sum of n terms grows like √n, so weights of about 1/√n keep the size as it was. ReLU throws half away and needs √2 more.`); }
    };
    return C.run({ vanish: look, init: look }, { vanish: D, init: D });
  },
};
