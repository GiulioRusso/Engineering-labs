// Handwritten digits: a network learns to read them while you watch, shows which strokes convinced it, what its weights
// look like, and where it still goes wrong.
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { rng } from '../../lib/random.js';
import { forward, output, backward, update, zeros, evaluate, params } from '../net/model.js';
import { SIDE, PIX, digits, makeNet, OPT, train, predict, confusion } from './model.js';
import { POS, NEG, keep, createPics } from '../scene.js';

const D = 12, RATE = 3000, ink = (x) => (r, c) => x[r * SIDE + c];
const HOPT = [['0', 'none (softmax)'], ['16', '16'], ['32', '32'], ['64', '64']], TEN = samples(0, 9, 10);

export default {
  id: 'mnist', title: 'Handwritten digits', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D, loop: false,
  defaults: { H: '32', idx: 25 },
  cases: [
    { id: 'train', label: 'Training', idea: 'At first it guesses. After every handful of digits each weight moves a little, and the ticks appear one by one.', plots: ['a'], controls: ['H'], set: { H: '32' }, examples: [
      { id: 'linear', label: 'No hidden layer: softmax regression', set: { H: '0' } },
      { id: 'wide', label: '64 hidden units', set: { H: '64' } },
    ] },
    { id: 'inspect', label: 'One digit, up close', idea: 'The network never says "this is a 2". It gives each of the ten digits a chance, and you can see which strokes convinced it.', plots: ['a'], controls: ['idx', 'H'], set: { H: '32', idx: 25 }, examples: [
      { id: 'unsure', label: 'An unsure 2', set: { idx: 38 } },
      { id: 'wrong', label: 'A 7 read as a 9', set: { idx: 80 } },
    ] },
    { id: 'weights', label: 'Learned weights', idea: 'Every pixel has a weight, so the weights are a picture too: where ink speaks for an answer, and where against it.', plots: ['a'], controls: ['H'], set: { H: '0' }, examples: [
      { id: 'hidden', label: 'First layer of a 16-unit MLP', set: { H: '16' } },
    ] },
    { id: 'errors', label: 'Its mistakes', idea: 'Look at what it gets wrong. Some of these digits you would misread too; others show what a small network cannot see.', plots: ['a'], controls: ['H'], set: { H: '32' }, examples: [
      { id: 'errors-linear', label: 'Mistakes of softmax regression', set: { H: '0' } },
    ] },
  ],
  controls: [
    { title: 'Network: 196 pixels → H → 10 digits', items: [{ id: 'H', label: 'Hidden units (ReLU)', type: 'segmented', options: HOPT }] },
    { title: 'Digit', show: (s) => s.case === 'inspect', items: [{ id: 'idx', label: 'Test digit #', unit: '', min: 0, max: 999, step: 1 }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, time, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(), H = () => Number(state.H), ready = (h) => once(`n${h}`, () => train(h, 5));
    C.on('train errors weights', (g) => ({ c: createCircuit(k, { parent: g, blocks: 120 }), pics: createPics(k, { parent: g, count: 25, n: SIDE }) })); C.on('inspect', (g) => ({ c: createCircuit(k, { parent: g }), pics: createPics(k, { parent: g, count: 1, n: SIDE }), over: createPics(k, { parent: g, count: 1, n: 7, y: -0.1 }) }));
    let N, st, r, seen, pos, order, hist, M; const reset = () => { if (state.case !== 'train') return; N = makeNet(H()); st = {}; r = rng(1); seen = pos = 0; order = []; hist = [{ acc: 0.1, tr: 0.1 }]; M = confusion(N, digits().Xt, digits().Yt).C; };
    // true digit down, answer across: a bright diagonal is a good reader
    const table = (c, Q, x, z, s) => { Q.forEach((row, a) => row.forEach((n, b) => { if (n) c.block([x + (b + 0.5) * s, 0, z - (a + 0.5) * s], s * 0.9, 0.1 + 0.3 * n / 100, s * 0.9, c.blend('--panel', a === b ? '--c-v' : '--c-north', Math.min(1, 0.2 + (a === b ? n / 110 : n / 14)))); })); for (const d of TEN) c.text(String(d), x - 0.2, z - (d + 0.5) * s).text(String(d), x + (d + 0.5) * s, z - 10 * s - 0.2); c.text('it is … ↓   it says … →', x + 5 * s, z + 0.25); };
    const grid = (i, cols, size, x, z, gap = 0.28) => [x + (size + 0.12) * ((i % cols) + 0.5), z - (size + gap) * (Math.floor(i / cols) + 0.5)];
    const draw = {
      train(S) {
        const { X, Y, Xt, Yt } = digits(), goal = Math.min(D * RATE, Math.floor(time.t * RATE)), c = S.c; if (goal < seen) reset(); let budget = 12;
        while (seen < goal && budget-- > 0) { if (!pos) { order = Array.from(X, (_, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } } const B = order.slice(pos, pos + 32), G = zeros(N); for (const i of B) backward(N, forward(N, X[i]), Y[i], G); update(N, G, B.length, { ...OPT, state: st }); pos += 32; seen += B.length; if (pos >= X.length) { pos = 0; const q = confusion(N, Xt, Yt); M = q.C; hist.push({ acc: q.acc, tr: evaluate(N, X.slice(0, 600), Y.slice(0, 600)).acc }); } }
        c.begin(); let right = 0; for (let i = 0; i < 25; i++) { const [x, z] = grid(i, 5, 0.72, -5.9, 2.8, 0.36), p = predict(N, Xt[i]).k, ok = p === Yt[i]; right += ok; S.pics.set(i, x, z, 0.72, `d${i}`, ink(Xt[i])); c.text(`${p} ${ok ? '✓' : '✗'}`, x, z + 0.51, ok ? '--c-v' : '--c-north'); } table(c, M, 1, 2.15, 0.44); c.end(); const h = hist.at(-1), E = hist.map((_, i) => i);
        plots.a.draw({ xlim: [0, D * RATE / X.length], ylim: [0, 100], series: [{ x: E, y: hist.map((q) => 100 * q.acc), color: '--c-I', label: 'right answers (%) vs times through all the examples: new digits' }, { x: E, y: hist.map((q) => 100 * q.tr), color: '--c-ref', label: 'digits it learns from' }] }); hud.set('a', `${fmt(100 * h.acc)} % of 1000 new digits right; ${right} of the 25 shown`, h.acc > 0.85 ? 'good' : ''); hud.set('b', `196 pixels → ${H() ? `${H()} → ` : ''}10 answers: ${params(N).toLocaleString('en')} weights and biases, learnt from 3000 digits. Table: 100 of each digit; green is right, red a mistake.`);
      },
      inspect(S) {
        const n = ready(H()), { Xt, Yt } = digits(), i = Math.round(state.idx), x = Xt[i], P = predict(n, x), O = once(`o${i},${H()}`, () => { const o = []; for (let a = 0; a < 7; a++) for (let b = 0; b < 7; b++) { const z = Float32Array.from(x); for (const [r, c] of [[0, 0], [0, 1], [1, 0], [1, 1]]) z[(2 * a + r) * SIDE + 2 * b + c] = 0; o.push(Math.max(0, P.p[P.k] - output(n, z)[P.k])); } return o; }), om = Math.max(1e-6, ...O), c = S.c, ok = P.k === Yt[i]; S.pics.set(0, -3.1, 0, 4.8, `i${i}`, ink(x)); S.over.set(0, -3.1, 0, 4.8, `o${i},${H()}`, (r, q) => 0.75 * O[r * 7 + q] / om, 'heat'); c.begin();
        for (const d of TEN) { const z = 2.15 - d * 0.47, w = 3.9 * P.p[d]; c.text(String(d), 0.6, z).block([1 + Math.max(0.015, w) / 2, 0, z], Math.max(0.015, w), 0.3, 0.3, d === Yt[i] ? '--c-v' : d === P.k ? '--c-north' : NEG); if (P.p[d] > 0.005) c.text(`${fmt(100 * P.p[d], 2)} %`, 1.1 + w, z, '', 0); } c.end(); const h = Array.from(H() ? forward(n, x).a[1] : forward(n, x).z[1]); plots.a.draw({ xlim: [0, h.length - 1], series: [{ x: h.map((_, j) => j), y: h, color: POS, label: H() ? 'answer of each hidden unit vs unit' : 'score vs digit' }] });
        hud.set('a', `It says ${P.k} with ${fmt(100 * P.p[P.k])} %, and it is a ${Yt[i]}: ${ok ? 'right' : 'wrong'}`, ok ? 'good' : 'bad'); hud.set('b', 'Red: the places that convinced it. Rub out that ink, and the chance of this answer drops the most.');
      },
      weights(S) {
        const n = ready(H()), m = H() || 10, W = n.W[0], { Xt, Yt } = digits(), q = once(`c${H()}`, () => confusion(n, Xt, Yt)), cols = m > 16 ? 5 : m > 10 ? 4 : 4, size = m > 16 ? 0.95 : m > 10 ? 1.05 : 1.35, c = S.c; c.begin(); for (let j = 0; j < Math.min(25, m); j++) { const [x, z] = grid(j, cols, size, -5.9, 2.75, 0.24 - (m > 16 ? 0.2 : 0)), w = W.subarray(j * PIX, (j + 1) * PIX), mx = Math.max(...w.map(Math.abs)); S.pics.set(j, x, z - 0.08, size - (m > 16 ? 0.1 : 0), `w${H()},${j}`, (r, p) => w[r * SIDE + p] / mx, 'sign'); if (m <= 16) c.text(H() ? `unit ${j + 1}` : `for a ${j}`, x, z + size / 2 + 0.04); } S.pics.hide(Math.min(25, m)); table(c, q.C, 1.3, 2.15, 0.44); c.end();
        plots.a.draw({ xlim: [0, 9], ylim: [0, 100], series: [{ x: TEN, y: q.C.map((r, t) => r[t]), color: '--c-v', label: 'right answers (%) vs digit' }] }); hud.set('a', H() ? `The first ${Math.min(25, m)} hidden units: strokes and blobs, not whole digits` : 'One picture for each digit: yellow ink speaks for it, blue ink against it'); hud.set('b', `${params(n).toLocaleString('en')} weights and biases, ${fmt(100 * q.acc)} % of 1000 new digits right. ${H() ? 'The ten answers share these patterns.' : 'The score of a digit is the ink on yellow minus the ink on blue.'}`);
      },
      errors(S) {
        const n = ready(H()), { Xt, Yt } = digits(), q = once(`c${H()}`, () => confusion(n, Xt, Yt)), c = S.c, pr = []; q.C.forEach((row, a) => row.forEach((v, b) => { if (a !== b) pr.push([v, a, b]); })); pr.sort((a, b) => b[0] - a[0]); c.begin(); q.wrong.slice(0, 25).forEach((i, j) => { const [x, z] = grid(j, 5, 0.72, -5.9, 2.8, 0.36), P = predict(n, Xt[i]); S.pics.set(j, x, z, 0.72, `d${i}`, ink(Xt[i])); c.text(`${Yt[i]} → ${P.k}`, x, z + 0.51, P.p[P.k] > 0.8 ? '--c-north' : ''); }); S.pics.hide(Math.min(25, q.wrong.length)); table(c, q.C, 1, 2.15, 0.44); c.end();
        plots.a.draw({ xlim: [0, 9], series: [{ x: TEN, y: q.C.map((r, t) => 100 - r[t]), color: '--c-north', label: 'mistakes in 100 vs digit' }] }); hud.set('a', `${q.wrong.length} of 1000 wrong; the first 25 are shown as "true → answer"`); hud.set('b', `Most common: ${pr.slice(0, 3).map(([v, a, b]) => `${a} read as ${b} (${v} times)`).join(', ')}. Red labels: it was more than 80 % sure, and still wrong.`);
      },
    };
    return C.run(draw, { train: D, inspect: 0, weights: 0, errors: 0 }, { reset, redo: 'H' });
  },
};
