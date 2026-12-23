// A 3 × 3 window sliding over a real digit, and a small network that finds out by itself which windows are useful.
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { rng } from '../../lib/random.js';
import { digits, makeNet, OPT, confusion } from '../mnist/model.js';
import { epoch } from '../net/model.js';
import { S as SIDE, F, C as CS, KERNELS, conv3, createCNN, cnnForward, cnnBackward, zerosCNN, cnnUpdate, cnnPredict, cnnParams } from './model.js';
import { POS, NEG, num, keep, cells, frame, createPics } from '../scene.js';

const D = 16, RATE = 1500, LR = 0.005, once = keep(), at = (x, n) => (r, c) => x[r * n + c];
const mlpCurve = () => once('mlp', () => { const { X, Y, Xt, Yt } = digits(), n = makeNet(32), st = {}, r = rng(1), A = [0.1]; for (let e = 1; e <= D * RATE / 3000; e++) { epoch(n, X, Y, { ...OPT, state: st, r }); A.push(confusion(n, Xt, Yt).acc); } return A; });

export default {
  id: 'cnn', title: 'Convolution on digits', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D, loop: false,
  defaults: { kernel: 'vertical', idx: 0, K: '6' },
  cases: [
    { id: 'kernels', label: 'A kernel sliding over a digit', idea: 'Nine weights slide over the digit. Where the ink under them fits their pattern, the result lights up.', plots: [], controls: ['kernel', 'idx'], set: { kernel: 'vertical', idx: 0 }, examples: [
      { id: 'horizontal', label: 'Horizontal edges', set: { kernel: 'horizontal' } },
      { id: 'blur', label: 'Blur: averaging neighbours', set: { kernel: 'blur' } },
      { id: 'sharpen', label: 'Sharpen', set: { kernel: 'sharpen' } },
    ] },
    { id: 'learned', label: 'A CNN learns its own filters', idea: 'Start with random filters and let the mistakes shape them. They turn into detectors for the strokes that tell digits apart.', plots: ['a'], controls: ['K', 'idx'], set: { K: '6', idx: 0 }, examples: [
      { id: 'two', label: 'Only two filters', set: { K: '2' } },
    ] },
  ],
  controls: [
    { title: 'Kernel (3×3)', show: (s) => s.case === 'kernels', items: [{ id: 'kernel', label: 'Kernel', type: 'select', options: Object.entries(KERNELS).map(([k, v]) => [k, v.label]) }] },
    { title: 'CNN: 5×5 filters → ReLU → max-pool → dense → 10', show: (s) => s.case === 'learned', items: [{ id: 'K', label: 'Filters', type: 'segmented', options: [['2', '2'], ['6', '6']] }] },
    { title: 'Digit', items: [{ id: 'idx', label: 'Test digit #', unit: '', min: 0, max: 999, step: 1 }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, time, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases();
    C.on('kernels', (g) => ({ c: createCircuit(k, { parent: g }), pics: createPics(k, { parent: g, count: 2, n: SIDE }) })); C.on('learned', (g) => ({ c: createCircuit(k, { parent: g }), pic: createPics(k, { parent: g, count: 1, n: SIDE }), fil: createPics(k, { parent: g, count: 6, n: F }), map: createPics(k, { parent: g, count: 6, n: CS }) }));
    let N, st, r, seen, pos, order, hist, ver = 0; const reset = () => { if (state.case !== 'learned') return; N = createCNN(Number(state.K), 1); st = {}; r = rng(1); seen = pos = 0; order = []; hist = [0.1]; ver++; mlpCurve(); };
    const draw = {
      kernels(S, t) {
        const { Xt } = digits(), i = Math.round(state.idx), x = Xt[i], K = KERNELS[state.kernel], y = conv3(x, K.k), m = Math.max(1e-9, ...y.map(Math.abs)), q = Math.min(195, Math.floor(clamp(t / 12) * 196)), r0 = Math.floor(q / SIDE), c0 = q % SIDE, c = S.c, s = 4.4, u = s / SIDE, xa = -6, xb = 1.6, z0 = 2.2; S.pics.set(0, xa + s / 2, 0, s, `i${i}`, at(x, SIDE)); S.pics.set(1, xb + s / 2, 0, s, `${state.kernel},${i},${q}`, (a, b) => (a * SIDE + b <= q ? y[a * SIDE + b] / m : 0), 'sign'); c.begin();
        const ks = 0.62, kx = -1.6 + 0.67, kz = 0.93; cells(c, [0, 1, 2].map((a) => [...K.k.slice(3 * a, 3 * a + 3)]), kx, kz, ks, { full: Math.max(...K.k.map(Math.abs)) }); frame(c, xa, z0, u, r0 - 1, c0 - 1, '--accent', { w: 3, h: 3, y: -0.2, t: 0.035 }); frame(c, xb, z0, u, r0, c0, '--accent', { y: -0.2, t: 0.035 }); frame(c, kx, kz, ks, 0, 0, '--accent', { w: 3, h: 3, t: 0.03 }); c.tube([xa + (c0 + 2) * u, -0.1, z0 - (r0 + 0.5) * u], [kx, -0.1, 0], 0.014, '--accent'); c.tube([kx + 3 * ks, -0.1, 0], [xb + c0 * u, -0.1, z0 - (r0 + 0.5) * u], 0.014, '--accent'); c.text('the digit', xa + s / 2, 2.5).text(K.label.toLowerCase(), kx + 1.5 * ks, kz + 0.28).text('what the window finds', xb + s / 2, 2.5).text(`here: ${num(y[q])}`, kx + 1.5 * ks, -1.35, y[q] < -0.005 ? NEG : y[q] > 0.005 ? POS : '').end();
        hud.set('a', { vertical: 'Yellow where ink begins from left to right, blue where it ends', horizontal: 'Yellow where ink begins from top to bottom, blue where it ends', diagonal: 'It lights up along strokes that lean one way', blur: 'Each place becomes the average of its neighbourhood', sharpen: 'Each place is compared with its neighbours: edges stand out', identity: 'Only the middle counts: the digit comes out as it went in' }[state.kernel]); hud.set('b', 'Nine weights times the nine pixels under the window, added up, at each of 196 places. A dense layer of this size would need 196 × 196 = 38 416 weights; here 9 do.');
      },
      learned(S) {
        const { X, Y, Xt, Yt } = digits(), i = Math.round(state.idx), x = Xt[i], goal = Math.min(D * RATE, Math.floor(time.t * RATE)); if (goal < seen) reset(); let budget = 3;
        while (seen < goal && budget-- > 0) { if (!pos) { order = Array.from(X, (_, j) => j); for (let j = order.length - 1; j > 0; j--) { const q = Math.floor(r() * (j + 1)); [order[j], order[q]] = [order[q], order[j]]; } } const B = order.slice(pos, pos + 32), G = zerosCNN(N); for (const j of B) cnnBackward(N, X[j], Y[j], G); cnnUpdate(N, G, B.length, LR, st); pos += 32; seen += B.length; ver++; if (pos >= X.length) { pos = 0; let hit = 0; Xt.forEach((q, j) => { hit += cnnPredict(N, q).k === Yt[j]; }); hist.push(hit / Xt.length); } }
        const f = cnnForward(N, x), P = cnnPredict(N, x), K = N.K, c = S.c, s = Math.min(1.3, 4.9 / K - 0.12); S.pic.set(0, -4.9, 0, 2.2, `i${i}`, at(x, SIDE)); c.begin(); c.text('the digit', -4.9, 1.4).text('filters it learnt', -1.5, 2.75).text('what each one finds', 1.3, 2.75).text('chances', 4.4, 2.75);
        for (let j = 0; j < K; j++) { const z = 2.4 - (j + 0.5) * 4.9 / K, w = N.w.subarray(j * 25, j * 25 + 25), a = f.z.subarray(j * CS * CS, (j + 1) * CS * CS), wm = Math.max(...w.map(Math.abs)), am = Math.max(1e-9, ...a), hot = Math.min(1, am / 2); S.fil.set(j, -1.5, z, s, `${ver},${j}`, (q, p) => w[q * F + p] / wm, 'sign'); S.map.set(j, 1.3, z, s, `${ver},${i},${j}`, (q, p) => a[q * CS + p] / Math.max(1, am)); c.tube([-3.8, 0, z * 0.35], [-1.5 - s / 2, 0, z], 0.014, '--c-ref'); c.tube([-1.5 + s / 2, 0, z], [1.3 - s / 2, 0, z], 0.014 + 0.03 * hot, '--c-ref'); c.tube([1.3 + s / 2, 0, z], [3.1, 0, z * 0.35], 0.014 + 0.03 * hot, '--c-ref'); } S.fil.hide(K); S.map.hide(K);
        for (let d = 0; d < 10; d++) { const z = 2.15 - d * 0.47, w = 2 * P.p[d]; c.text(String(d), 3.4, z).block([3.65 + Math.max(0.015, w) / 2, 0, z], Math.max(0.015, w), 0.3, 0.3, d === Yt[i] ? '--c-v' : d === P.k ? '--c-north' : NEG); } c.end(); const ref = mlpCurve(), h = hist.at(-1), e = hist.length - 1; plots.a.draw({ xlim: [0, D * RATE / X.length], ylim: [0, 100], series: [{ x: hist.map((_, j) => j), y: hist.map((q) => 100 * q), color: '--c-I', label: `new digits right (%) vs times through all the examples: this network, ${cnnParams(N)} weights` }, { x: ref.map((_, j) => j), y: ref.map((q) => 100 * q), color: '--c-ref', dash: [5, 4], label: 'dense network, 6634 weights' }] });
        hud.set('a', `${fmt(100 * h)} % of 1000 new digits right; the dense network has ${fmt(100 * ref[Math.min(ref.length - 1, e)])} % at this point`, h > 0.85 ? 'good' : ''); hud.set('b', `Nobody chose these filters: they start as random numbers. ${K} filters of 26 numbers, then ${K * 25} × 10 + 10 to decide: ${cnnParams(N)} in all. For this digit it says ${P.k}.`);
      },
    };
    return C.run(draw, { kernels: D, learned: D }, { reset, redo: 'K' });
  },
};
