// Any curve from simple pieces: every hidden unit adds one ramp or one step, and the sum learns the shape.
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { rng } from '../../lib/random.js';
import { output } from '../net/model.js';
import { TARGETS, samples as points, makeNet, trainSteps, mse, piece, knee } from './model.js';
import { POS } from '../scene.js';

const D = 15, SPS = 200, EVERY = 20, XS = samples(-1, 1, 121);

export default {
  id: 'approximation', title: 'Universal approximation', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D, loop: false,
  defaults: { target: 'sine', H: 8, act: 'relu', lr: 0.02, pieces: true },
  cases: [
    { id: 'relu', label: 'ReLU pieces', idea: 'Each hidden unit gives one ramp with one corner. Add the ramps and you get a broken line that can follow any curve: more units, more corners.', plots: ['a'], controls: ['H', 'target'], set: { target: 'sine', H: 8, act: 'relu' }, examples: [
      { id: 'two', label: 'Two units: hopeless', set: { H: 2 } },
      { id: 'many', label: 'Thirty-two units: close', set: { H: 32 } },
      { id: 'abs', label: '|x| from three units: exact', set: { target: 'abs', H: 3 } },
      { id: 'bump', label: 'A bump from six units', set: { target: 'bump', H: 6 } },
    ] },
    { id: 'tanh', label: 'tanh pieces', idea: 'Each hidden unit gives one smooth step. A step up and a step down make a hill, and with hills you can build any curve.', plots: ['a'], controls: ['H', 'target'], set: { target: 'sine', H: 4, act: 'tanh' }, examples: [
      { id: 'step', label: 'A step: the S-curves get steep', set: { target: 'step', H: 8 } },
    ] },
  ],
  controls: [
    { title: 'Target', items: [{ id: 'target', label: 'Function to learn', type: 'segmented', options: Object.entries(TARGETS).map(([k, v]) => [k, v.label]) }] },
    { title: 'Network: 1 → H → 1', items: [
      { id: 'H', label: 'Hidden units H', unit: '', min: 1, max: 32, step: 1 },
      { id: 'act', label: 'Activation', type: 'segmented', options: [['relu', 'ReLU'], ['tanh', 'tanh']] },
      { id: 'lr', label: 'Learning rate (Adam)', unit: '', min: 0.001, max: 0.1, log: true },
    ] },
  ],
  display: [{ title: 'Show', items: [{ id: 'pieces', label: 'Each unit’s piece', type: 'check', color: '--c-B' }] }],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, time, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(); let N, X, Y, st, r, done = 0, curve = [];
    C.on('relu tanh', (g) => ({ c: createCircuit(k, { parent: g, tubes: 3000 }), p: createPlate(k, { parent: g, id: 'pf' }) })); const reset = () => { [X, Y] = points(state.target); N = makeNet(Math.round(state.H), state.act); st = {}; r = rng(1); done = 0; curve = [[0, mse(N, X, Y)]]; };
    const look = (S) => {
      const goal = Math.min(D * SPS, Math.floor(time.t * SPS)); if (goal < done) reset(); while (done < goal) { const n = Math.min(EVERY, goal - done); trainSteps(N, X, Y, n, { lr: state.lr, state: st, r }); done += n; curve.push([done, mse(N, X, Y)]); }
      const H = Math.round(state.H), f = TARGETS[state.target].f, e = mse(N, X, Y), c = S.c, K = Array.from({ length: H }, (_, j) => knee(N, j)), out = XS.map((x) => output(N, [x])[0]), n = K.filter((q) => Math.abs(q) <= 1).length; S.p.set(0, 0.1, 11.4, 4.8, [-1, 1], [-1.6, 1.6], { x: 'x' }); S.p.paint('', null); c.begin(); for (let i = 0; i < 120; i += 2) S.p.line(c, [XS[i], XS[i + 1]], [f(XS[i]), f(XS[i + 1])], '--c-ref', 0.03, 0.05);
      if (state.pieces) K.forEach((q, j) => { const x = state.act === 'relu' ? [-1, clamp(q, -1, 1), 1] : samples(-1, 1, 41); S.p.line(c, x, x.map((v) => piece(N, j, v)), '--c-B', 0.014, 0.15); }); S.p.line(c, XS, out, POS, 0.055, -0.05); K.forEach((q) => { if (Math.abs(q) <= 1) c.ball([S.p.X(q), 0, S.p.Z(-1.48)], 0.09, '--c-I'); }); c.end();
      plots.a.draw({ xlim: [0, D * SPS], ylim: [-6, 0.5], cursor: done, series: [{ x: curve.map((q) => q[0]), y: curve.map((q) => Math.log10(Math.max(q[1], 1e-6))), color: '--c-north', label: 'log₁₀ of the error vs training steps' }] });
      hud.set('a', `${H} unit${H > 1 ? 's' : ''}, ${done} steps: error ${fmt(e)}`, e < 5e-3 ? 'good' : done > 2000 && e > 0.05 ? 'bad' : ''); hud.set('b', `Dashed: the curve to learn. Blue: what each unit adds. Yellow: their sum. ${state.act === 'relu' ? `Orange dots mark the corners${n < H ? `; ${H - n} of them now lie outside the picture` : ''}` : 'Orange dots mark the middle of each step'}. With enough units, one layer gets as close as you like to any continuous curve.`);
    };
    return C.run({ relu: look, tanh: look }, { relu: D, tanh: D }, { reset, redo: 'target H act lr' });
  },
};
