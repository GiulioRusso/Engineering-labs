// A small network learning live: its answer over the plane, and beside it every unit as a little picture of what it says.
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { rng } from '../../lib/random.js';
import { createNet, forward, output, epoch, evaluate, params } from '../net/model.js';
import { DATASETS, dataset, split } from './model.js';
import { POS, NEG, SUB, wire, createPics } from '../scene.js';

const D = 20, EPS = 8, R = 1.5, g = 20, DOPT = Object.entries(DATASETS), CLS = [NEG, POS];

export default {
  id: 'playground', title: 'Network playground', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D, loop: false,
  defaults: { data: 'xor', L: 1, U: 4, act: 'tanh', lr: 0.03, l2: 0, seed: 3 },
  cases: [
    { id: 'xor', label: 'XOR', idea: 'No line can part these four corners. Let a few hidden units each draw their own line, and watch the network find out how to join them.', plots: ['a'], controls: ['U', 'L', 'act'], set: { data: 'xor', L: 1, U: 4, act: 'tanh', lr: 0.03, l2: 0 }, examples: [
      { id: 'no-hidden', label: 'No hidden layer: a single line', set: { L: 0 } },
      { id: 'two', label: 'Two hidden units: barely', set: { U: 2 } },
    ] },
    { id: 'circles', label: 'Circles', idea: 'To fence in a disc you need at least three straight fences. Count the hidden units and you know how many sides the border can have.', plots: ['a'], controls: ['U', 'act'], set: { data: 'circles', L: 1, U: 4, act: 'tanh', lr: 0.03, l2: 0 }, examples: [
      { id: 'one', label: 'One hidden unit: still a line', set: { U: 1 } },
      { id: 'relu', label: 'ReLU: a polygon', set: { act: 'relu' } },
    ] },
    { id: 'spiral', label: 'Two spirals', idea: 'Two arms wound around each other need many bends. A second layer bends what the first has already bent.', plots: ['a'], controls: ['L', 'U', 'lr', 'l2'], set: { data: 'spiral', L: 2, U: 8, act: 'relu', lr: 0.01, l2: 0 }, examples: [
      { id: 'shallow', label: 'One layer of 8: not enough', set: { L: 1 } },
      { id: 'lr-high', label: 'Learning rate too high', set: { lr: 0.3 } },
      { id: 'l2', label: 'Weight decay: smoother edges', set: { l2: 0.003 } },
    ] },
  ],
  controls: [
    { title: 'Data', items: [{ id: 'data', label: 'Dataset', type: 'select', options: DOPT }] },
    { title: 'Network', items: [
      { id: 'L', label: 'Hidden layers', unit: '', min: 0, max: 3, step: 1 },
      { id: 'U', label: 'Units per layer', unit: '', min: 1, max: 8, step: 1, show: (s) => s.L > 0 },
      { id: 'act', label: 'Activation', type: 'segmented', options: [['tanh', 'tanh'], ['relu', 'ReLU'], ['sigmoid', 'sigmoid']] },
    ] },
    { title: 'Training (Adam, batches of 16)', items: [
      { id: 'lr', label: 'Learning rate', unit: '', min: 0.001, max: 0.5, log: true },
      { id: 'l2', label: 'Weight decay (L2)', unit: '', min: 0, max: 0.02, step: 0.0005 },
      { id: 'seed', label: 'Initial weights (seed)', unit: '', min: 1, max: 20, step: 1 },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, time, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(); let N, X, Y, Xt, Yt, P, Q, hist, r, st, F = null, made = 0;
    C.on('xor circles spiral', (q) => ({ c: createCircuit(k, { parent: q, balls: 900 }), p: createPlate(k, { parent: q, id: 'pn', nx: 56, ny: 56 }), pics: createPics(k, { parent: q, count: 25, n: g, smooth: true }) }));
    const sizes = () => [2, ...Array(Math.round(state.L)).fill(Math.round(state.U)), 1], reset = () => { P = dataset(state.data, 240, 1); Q = dataset(state.data, 240, 2); [X, Y] = split(P); [Xt, Yt] = split(Q); N = createNet(sizes(), { act: state.act, seed: Math.round(state.seed) }); r = rng(Math.round(state.seed)); st = {}; hist = [{ tr: evaluate(N, X, Y), te: evaluate(N, Xt, Yt) }]; F = null; made++; };
    const look = (S) => {
      const goal = Math.min(D * EPS, Math.floor(time.t * EPS)); if (goal < hist.length - 1) reset(); while (hist.length - 1 < goal) { epoch(N, X, Y, { lr: state.lr, l2: state.l2, opt: 'adam', state: st, r }); hist.push({ tr: evaluate(N, X, Y), te: evaluate(N, Xt, Yt) }); F = null; } const ep = hist.length - 1, key = `${made}.${ep}`, c = S.c, sz = sizes(), at = (i) => -R + 2 * R * (i + 0.5) / g; F ??= Array.from({ length: g }, (_, a) => Array.from({ length: g }, (_, b) => forward(N, [at(b), -at(a)]).a));
      S.p.set(-3.2, 0, 4.9, 4.9, [-R, R], [-R, R], { title: 'the answer of the network' }).paint(key, (x, y) => output(N, [x, y])[0], NEG, POS, 0.55); c.begin(); S.p.dots(c, P, (p) => CLS[p[2]], 0.06); S.p.dots(c, Q, (p) => CLS[p[2]], 0.03);
      const x0 = 0.4, x1 = 5.7, cell = Math.min(0.95, 5.2 / Math.max(...sz.slice(1)) - 0.1), pos = sz.map((n, l) => Array.from({ length: n }, (_, j) => [x0 + (x1 - x0) * l / (sz.length - 1), ((n - 1) / 2 - j) * (l ? cell + 0.1 : 2)])), wm = Math.max(1e-9, ...N.W.flatMap((w) => Array.from(w, Math.abs))); let m = 0;
      N.W.forEach((w, l) => pos[l + 1].forEach(([x, z], j) => pos[l].forEach(([a, b], i) => { const v = w[j * sz[l] + i] / wm; if (Math.abs(v) > 0.06) wire(c, [a + (l ? cell / 2 : 0.1), 0.1, b], [x - (l + 1 < sz.length ? cell / 2 : 0), 0.1, z], v, 1, 0.06); })));
      pos.slice(1).forEach((L, l) => L.forEach(([x, z], u) => { const kind = l === pos.length - 2 ? 'sigmoid' : state.act; S.pics.set(m++, x, z, cell, `${key}.${l}.${u}`, (a, b) => { const v = F[a][b][l + 1][u]; return kind === 'tanh' ? (v + 1) / 2 : kind === 'relu' ? 0.5 + v / 4 : v; }, 'class'); })); S.pics.hide(m); pos[0].forEach(([x, z], i) => { c.ball([x, 0, z], 0.13, '--c-ref'); c.text(`x${SUB[i + 1]}`, x, z + 0.32); }); c.text('answer', x1, cell / 2 + 0.25).end();
      const h = hist[ep], x = hist.map((_, i) => i); plots.a.draw({ xlim: [0, D * EPS], ylim: [40, 101], cursor: ep, series: [{ x, y: hist.map((q) => 100 * q.te.acc), color: '--c-I', label: 'right answers (%) vs rounds of training: new points' }, { x, y: hist.map((q) => 100 * q.tr.acc), color: '--c-ref', label: 'known points' }] });
      hud.set('a', `Round ${ep}: ${fmt(100 * h.te.acc)} % of new points right, ${fmt(100 * h.tr.acc)} % of the known ones`, h.te.acc > 0.95 ? 'good' : ep > 100 && h.te.acc < 0.8 ? 'bad' : ''); hud.set('b', `${sz.join(' → ')}: ${params(N)} numbers to learn. Each small square shows what one unit says over the whole plane. Wires: yellow adds, blue subtracts, thick counts more. Small balls are new points.`);
    };
    return C.run({ xor: look, circles: look, spiral: look }, { xor: D, circles: D, spiral: D }, { reset, redo: 'data L U act lr l2 seed' });
  },
};
