// Coupled oscillators: two carts that hand their energy to each other through a spring, and a chain of beads with its modes.
import { createKit, KITCAMS, fmt, samples } from '../../lib/viz/kit.js';
import { createCart } from '../../control-systems/scene.js';
import { createColumns, G as GOOD, B, E, I, R, DIM, DARK } from '../scene.js';
import { modes, motion, velocity, modeEnergy } from './model.js';

const A = 0.3, FL = -2.4;

export default {
  id: 'coupled', title: 'Coupled oscillators and normal modes', size: 6, plain: true, cam: 'front', cameras: KITCAMS, duration: 20,
  defaults: { N: 2, k: 10, kc: 2, m: 1, init: 'one', p: 1 },
  cases: [
    { id: 'two', label: 'Two masses', idea: 'Pull only the first cart. The weak spring in the middle passes its motion on, swing by swing, until the first stands still and the second has everything. Then it all comes back.', plots: ['x'], set: { N: 2, k: 10, kc: 2, init: 'one', p: 1 }, examples: [
      { id: 'mode1', label: 'Mode 1: together', controls: ['kc'], set: { init: 'mode', p: 1 } },
      { id: 'mode2', label: 'Mode 2: opposite', controls: ['kc'], set: { init: 'mode', p: 2 } },
      { id: 'weak', label: 'Weak coupling: slow swaps', controls: ['kc'], set: { kc: 0.5 } },
    ] },
    { id: 'chain', label: 'A chain of beads', idea: 'A row of beads has a few favourite patterns, its modes. Started in one of them, it keeps that shape for ever and only breathes up and down. Any other motion is a mix of modes.', plots: ['e'], set: { N: 8, k: 10, kc: 10, init: 'mode', p: 1 }, examples: [
      { id: 'n3', label: 'Third mode', controls: ['p'], set: { p: 3 } },
      { id: 'pluck', label: 'Pull one bead: all modes', controls: ['N'], set: { init: 'one' } },
    ] },
  ],
  controls: [
    { title: 'Coupling', show: (s) => s.case === 'two', items: [{ id: 'kc', label: 'Middle spring κ', unit: 'N/m', min: 0.1, max: 30, step: 0.1 }] },
    { title: 'Pattern', items: [
      { id: 'init', label: 'Start from', type: 'segmented', options: [['one', 'One pulled'], ['mode', 'A mode']] },
      { id: 'p', label: 'Mode number', unit: '', min: 1, max: 12, step: 1, show: (s) => s.init === 'mode' },
    ] },
    { title: 'Chain and springs', fold: true, items: [
      { id: 'N', label: 'Beads N', unit: '', min: 2, max: 12, step: 1, show: (s) => s.case === 'chain' },
      { id: 'k', label: 'Wall springs k', unit: 'N/m', min: 1, max: 30, step: 0.5 },
    ] },
  ],
  plots: [{ id: 'x', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'e', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: FL }), C = k.cases(); let M = null, x0 = null, D = 20, Em = null, P = 1;
    C.on('two', (g) => { for (const x of [-5.1, 5.1]) k.block({ parent: g, size: [0.3, 1.8, 1.8], color: DARK }).set(x, 0, FL + 0.9); k.block({ parent: g, size: [9.9, 1.5, 0.06], color: DARK }).set(0, 0, FL + 0.03); return { carts: [B, I].map((c) => createCart(k, { parent: g, color: c })), s: ['--copper', GOOD, '--copper'].map((c) => k.spring({ parent: g, turns: 9, r: 0.17, color: c, width: 3.4 })), rest: k.curve({ parent: g, max: 4, width: 1.6, color: '--ink-dim', dashed: true }), col: [0, 1].map((i) => createColumns(k, { parent: g, id: `c${i}` })) }; });
    C.on('chain', (g) => { for (const x of [-5.4, 5.4]) k.block({ parent: g, size: [0.25, 1, 3.6], color: DARK }).set(x, 0, FL + 1.8); return { beads: Array.from({ length: 12 }, () => k.ball({ parent: g, r: 0.25, color: B })), s: Array.from({ length: 13 }, () => k.spring({ parent: g, turns: 6, r: 0.08, color: '--copper', width: 2.4 })), rest: k.curve({ parent: g, max: 2, width: 1.4, color: '--ink-dim', dashed: true }), path: k.curve({ parent: g, max: 200, width: 1.6, color: E, dashed: true }) }; });
    const draw = {
      two(S, t) {
        const x = motion(M, x0, t), v = velocity(M, x0, t), c = [-1.75 + 3.4 * x[0], 1.75 + 3.4 * x[1]], z = FL + 0.5; S.carts.forEach((q, i) => q.set(c[i], 0, FL + 0.06)); S.s[0].between([-4.95, 0, z], [c[0] - 0.75, 0, z]); S.s[1].between([c[0] + 0.75, 0, z], [c[1] - 0.75, 0, z]); S.s[2].between([c[1] + 0.75, 0, z], [4.95, 0, z]); S.rest.segments([-1.75, -0.8, FL + 0.06, -1.75, -0.8, FL + 1.8, 1.75, -0.8, FL + 0.06, 1.75, -0.8, FL + 1.8]);
        const en = [0, 1].map((i) => 0.5 * state.m * v[i] ** 2 + 0.5 * state.k * x[i] ** 2), full = Math.max(...Em.map((_, i) => 0), 0.5 * (state.k + state.kc) * A * A); S.col.forEach((q, i) => q.set(i ? 2.3 : -2.3, FL + 2.6, 1.6, full, [['', en[i], i ? I : B]])); k.say('en', 'energy of each cart', 0, 0, FL + 4.2);
        const T = samples(0, D, 900), X = T.map((q) => Array.from(motion(M, x0, q))); plots.x.draw({ xlim: [0, D], cursor: t, series: [{ x: T, y: X.map((q) => 100 * q[0]), color: B, label: 'position (cm) vs time (s): first cart' }, { x: T, y: X.map((q) => 100 * q[1]), color: I, label: 'second cart' }] });
        hud.set('a', state.init === 'one' ? `All the energy has changed carts after π/(ω₂ − ω₁) = ${fmt(Math.PI / (M.w[1] - M.w[0]))} s` : P === 1 ? 'Together: the middle spring never stretches, the pattern stays for ever' : 'Mirror images: the middle spring helps both back, so they swing faster', 'good'); hud.set('b', `Two patterns never change: both together (ω₁ = √(k/m) = ${fmt(M.w[0])} rad/s) and opposite (ω₂ = √((k + 2κ)/m) = ${fmt(M.w[1])}). Pulling one cart starts both patterns; they drift out of step, and that is the swap.`);
      },
      chain(S, t) {
        const N = x0.length, x = motion(M, x0, t), X = (i) => -5.27 + 10.54 * i / (N + 1), z0 = FL + 2, Z = (v) => z0 + 4.4 * v; S.beads.forEach((b, i) => { b.show(i < N); if (i < N) b.set(X(i + 1), 0, Z(x[i])); }); S.s.forEach((s, i) => { s.object.visible = i <= N; if (i <= N) s.between([X(i), 0, Z(i ? x[i - 1] : 0)], [X(i + 1), 0, Z(i < N ? x[i] : 0)]); }); S.rest.set([X(0), 0.2, z0, X(N + 1), 0.2, z0]); S.path.object.visible = state.init === 'mode'; if (state.init === 'mode') S.path.set([-1, 1].flatMap((s) => [0, ...x0, 0].flatMap((v, i, a) => { const j = s < 0 ? i : a.length - 1 - i; return [X(j), 0.15, Z(s * a[j])]; })));
        const Et = Em.reduce((a, b) => a + b, 0), xs = [], ys = []; M.w.forEach((w, i) => { xs.push(w, w, NaN); ys.push(0, 100 * Em[i] / Et, NaN); }); plots.e.draw({ xlim: [0, Math.max(...M.w) * 1.1], ylim: [0, 105], series: [{ x: xs, y: ys, color: GOOD, width: 8, label: 'share of the energy (%) vs frequency of each mode (rad/s)' }], markers: M.w.map((w) => ({ x: w, y: 0, color: DIM, r: 3 })) });
        hud.set('a', state.init === 'mode' ? `Mode ${P}: ${P} hump${P > 1 ? 's' : ''}, ${P - 1} still point${P === 2 ? '' : 's'} between, one breath in ${fmt(2 * Math.PI / M.w[P - 1])} s` : 'One bead pulled: every mode at once, each at its own speed, so the shape keeps changing', 'good'); hud.set('b', `Every mode keeps its share of the energy for ever. Frequencies: ${M.w.slice(0, 6).map((w) => fmt(w)).join(', ')}${N > 6 ? '…' : ''} rad/s. The more humps, the more the springs are bent, and the faster it moves. Heights drawn larger than the gaps.`);
      },
    };
    const run = C.run(draw), ch = run.changed; run.changed = (id) => { ch(id); const N = Math.round(state.N), one = state.init === 'one'; P = Math.min(N, Math.max(1, Math.round(state.p))); M = modes(N, state.k, state.kc, state.m); x0 = one ? Array.from({ length: N }, (_, i) => (i ? 0 : A)) : M.shape[P - 1].map((c) => A * c / Math.max(...M.shape[P - 1].map(Math.abs))); D = !one ? 2 * Math.PI / M.w[P - 1] * Math.max(1, Math.round(6 * M.w[P - 1] / 6.28)) : N === 2 ? Math.min(60, 2 * Math.PI / (M.w[1] - M.w[0])) : 20; Em = modeEnergy(M, x0, state.m); ctx.setClock(D); }; return run;
  },
};
