// What a layer does: a wave squeezed by an activation, numbers walking through a table of weights, a small window sliding
// over a picture, and a picture that shrinks and multiplies on its way through a network.
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { outSize, conv2d, pool, dense, IMG, KERNELS, stack } from './model.js';
import { POS, NEG, SUB, num, cells, frame } from '../scene.js';

const KOPT = Object.entries(KERNELS).map(([k, v]) => [k, v.label]), D = 14;
const W8 = [[0.5, -1, 0.3, 2], [1, 0.2, -0.5, 0], [-0.7, 0.4, 1, -1]], X4 = [1, 2, -1, 0.5], B3 = [0.1, -0.3, 0.2];
const ACT = {
  sigmoid: { label: 'sigmoid', f: (z) => 1 / (1 + Math.exp(-z)) },
  tanh: { label: 'tanh', f: Math.tanh },
  relu: { label: 'ReLU', f: (z) => Math.max(0, z) },
  leaky: { label: 'leaky ReLU', f: (z) => (z > 0 ? z : 0.1 * z) },
  gelu: { label: 'GELU', f: (z) => 0.5 * z * (1 + Math.tanh(0.7978845608 * (z + 0.044715 * z ** 3))) },
};
const ACOL = { sigmoid: '--c-B', tanh: '--c-v', relu: '--c-I', leaky: '--c-F', gelu: '--c-E' }, slope = (f, z) => (f(z + 1e-4) - f(z - 1e-4)) / 2e-4;
const FM = [[1, 3, 2, 0, 1, 4], [0, 5, 1, 2, 2, 1], [2, 1, 0, 6, 3, 0], [1, 2, 4, 1, 0, 2], [3, 0, 1, 2, 5, 1], [0, 2, 1, 0, 1, 3]];

export default {
  id: 'layers', title: 'Inside a layer', size: 6, plain: true, cam: 'flat', cameras: { ...KITCAMS, slabs: { pos: [7.5, -13, 5.5], target: [0.4, 0, 0] }, row: { pos: [5, -15, 4.5], target: [0, 0, 0] } }, duration: D,
  defaults: { act: 'relu', z: 1, kern: 'vertical', stride: 1, pad: 0, dil: 1, pk: 'max', N: 28, F1: 8, F2: 16, ks: 3 },
  cases: [
    { id: 'activation', label: 'Activation functions', idea: 'A wave goes in on the left and comes out on the right, bent by the function in the middle. Where the function is flat, nothing of the wave gets through.', plots: ['a', 'b'], set: {}, examples: [
      { id: 'sig', label: 'Sigmoid: saturates at both ends', controls: ['act', 'z'], set: { act: 'sigmoid', z: 4 } },
      { id: 'dead', label: 'ReLU at z < 0: no gradient at all', controls: ['act', 'z'], set: { act: 'relu', z: -2 } },
    ] },
    { id: 'dense', label: 'Dense layer', idea: 'Every output looks at every input: multiply each input by its own weight, add everything up, add the bias. One row of weights for each output.', plots: [], set: {}, examples: [] },
    { id: 'conv', label: 'Convolution', idea: 'A small window slides over the picture and asks the same question everywhere: does this spot look like my pattern?', plots: [], set: {}, examples: [
      { id: 'stride', label: 'Stride 2: skip positions', controls: ['stride'], set: { stride: 2 } },
      { id: 'pad', label: 'Padding 1: keep the size', controls: ['pad'], set: { pad: 1 } },
      { id: 'dil', label: 'Dilation 2: spaced-out taps', controls: ['dil'], set: { dil: 2 } },
      { id: 'blur', label: 'A blur kernel', controls: ['kern'], set: { kern: 'blur' } },
    ] },
    { id: 'pool', label: 'Pooling', idea: 'Keep only one number out of every four. The picture gets smaller, and what was found is still there.', plots: [], set: {}, examples: [{ id: 'avg', label: 'Average instead of max', controls: ['pk'], set: { pk: 'avg' } }] },
    { id: 'channels', label: 'Channels (3D)', idea: 'A filter reaches through all the channels at once. However deep the block, it gives one single number for each place.', cam: 'slabs', plots: [], set: {}, examples: [] },
    { id: 'stack', label: 'A whole CNN', idea: 'Layer by layer the pictures get smaller and there are more of them: less about where, more about what.', cam: 'row', plots: ['b'], set: {}, examples: [{ id: 'wide', label: 'More filters', controls: ['F1', 'F2'], set: { F1: 32, F2: 64 } }] },
  ],
  controls: [
    { title: 'Activation', show: (s) => s.case === 'activation', items: [{ id: 'act', label: 'Function', type: 'select', options: Object.entries(ACT).map(([k, v]) => [k, v.label]) }, { id: 'z', label: 'Middle of the wave z', unit: '', min: -5, max: 5, step: 0.01 }] },
    { title: 'Convolution', show: (s) => s.case === 'conv', items: [
      { id: 'kern', label: 'Kernel', type: 'select', options: KOPT }, { id: 'stride', label: 'Stride', unit: '', min: 1, max: 3, step: 1 }, { id: 'pad', label: 'Padding', unit: '', min: 0, max: 2, step: 1 }, { id: 'dil', label: 'Dilation', unit: '', min: 1, max: 3, step: 1 },
    ] },
    { title: 'Pooling', show: (s) => s.case === 'pool', items: [{ id: 'pk', label: 'Kind', type: 'segmented', options: [['max', 'Max'], ['avg', 'Average']] }] },
    { title: 'Network', show: (s) => s.case === 'stack', items: [
      { id: 'N', label: 'Input size', unit: 'px', min: 8, max: 64, step: 4 }, { id: 'F1', label: 'Filters, layer 1', unit: '', min: 1, max: 64, step: 1 }, { id: 'F2', label: 'Filters, layer 2', unit: '', min: 1, max: 128, step: 1 }, { id: 'ks', label: 'Kernel size', unit: '', min: 1, max: 7, step: 2 },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases();
    C.on('activation', (g) => ({ c: createCircuit(k, { parent: g }), p: ['pi', 'pf', 'po'].map((id) => createPlate(k, { parent: g, id })) })); C.on('dense conv pool channels stack', (g) => ({ c: createCircuit(k, { parent: g, blocks: 700 }) }));
    const draw = {
      activation(S, t) {
        const A = ACT[state.act], c = S.c, [I, F, O] = S.p, L = 7, wave = (s) => state.z + 1.6 * Math.sin(2 * Math.PI * (s / 4)), n = samples(0, 4, 60); I.set(-4.1, 0, 3.6, 4.4, [0, 4], [-L, L], { title: 'what goes in: z' }); F.set(0, 0, 3.6, 4.4, [-L, L], [-L, L], { title: A.label, x: 'in', y: '' }); O.set(4.1, 0, 3.6, 4.4, [0, 4], [-L, L], { title: 'what comes out: f(z)' }); S.p.forEach((q) => q.paint('', null)); c.begin();
        const now = wave(t), z = samples(-L, L, 120), y = A.f(now); I.line(c, n, n.map((s) => wave(t - 4 + s)), '--c-B', 0.05); F.line(c, z, z.map(A.f), ACOL[state.act], 0.05); O.line(c, n, n.map((s) => A.f(wave(t - s))), ACOL[state.act], 0.05); for (const q of [I, F, O]) q.line(c, q === F ? [-L, L] : [0, 4], [0, 0], '--c-ref', 0.01, 0.15);
        c.ball([I.X(4), -0.1, I.Z(now)], 0.13, '--accent'); if (Math.abs(y) < L) { F.line(c, [now, now], [0, y], '--accent', 0.018, 0); F.line(c, [now, L], [y, y], '--accent', 0.018, 0); c.ball([F.X(now), -0.1, F.Z(y)], 0.13, '--accent'); c.ball([O.X(0), -0.1, O.Z(y)], 0.13, '--accent'); } c.end();
        const zz = samples(-5, 5, 301), s = slope(A.f, state.z), Lx = samples(1, 10, 10); plots.a.draw({ xlim: [-5, 5], ylim: [-0.2, 1.2], cursor: state.z, series: Object.entries(ACT).filter(([q]) => q === state.act).map(([q, B]) => ({ x: zz, y: zz.map((v) => slope(B.f, v)), color: ACOL[q], label: 'slope vs z' })) }); plots.b.draw({ xlim: [1, 10], ylim: [-12, 1], series: Object.entries(ACT).map(([q, B], i) => ({ x: Lx, y: Lx.map((m) => Math.max(-12, m * Math.log10(Math.abs(slope(B.f, state.z)) + 1e-12))), color: ACOL[q], width: q === state.act ? 3 : 1.2, label: i ? B.label : `log₁₀ of what is left of a correction vs layers crossed: ${B.label}` })) });
        hud.set('a', `At z = ${fmt(state.z)} the output is ${fmt(A.f(state.z))} and the slope ${fmt(s)}${Math.abs(s) < 0.03 ? ': the wave is flattened' : ''}`, Math.abs(s) < 0.03 ? 'bad' : ''); hud.set('b', `The slope is also the share of each correction that gets back through this layer while learning. Through 10 such layers: ${fmt(s)}¹⁰ = ${fmt(s ** 10)}. Without any bend, a pile of layers would be no better than one.`);
      },
      dense(S, t) {
        const c = S.c, y = dense(W8, X4, B3), q = Math.min(11, Math.floor(t / (D - 1) * 12)), j = Math.floor(q / 4), i = q % 4, s = 0.85, top = 1.7, xi = -5.6, xw = -3.6, xb = 0.7, xo = 2.7, u = (t / (D - 1) * 12) % 1; c.begin(); cells(c, X4.map((v) => [v]), xi, top, s, { full: 2 }); cells(c, W8, xw, top, s, { full: 2 }); cells(c, B3.map((v) => [v]), xb, top, s, { full: 2 }); const part = (r) => (r < j ? y[r] : r > j ? 0 : W8[r].slice(0, i + 1).reduce((a, w, n) => a + w * X4[n], 0) + (i === 3 ? B3[r] : 0)); cells(c, y.map((_, r) => [part(r)]), xo, top, s, { full: 3, dim: (r) => r > j });
        c.text('input x', xi + s / 2, top + 0.3).text('weights W', xw + 2 * s, top + 0.3).text('bias b', xb + s / 2, top + 0.3).text('output y', xo + s / 2, top + 0.3); frame(c, xw, top, s, j, 0, '--c-ref', { w: 4 }); frame(c, xw, top, s, j, i); frame(c, xi, top, s, i, 0); frame(c, xo, top, s, j, 0); const a = [xi + s / 2, -0.3, top - (i + 0.5) * s], w = [xw + (i + 0.5) * s, -0.3, top - (j + 0.5) * s], o = [xo + s / 2, -0.3, w[2]], e = smooth(u), P = e < 0.5 ? [a, w, e * 2] : [w, o, e * 2 - 1]; c.ball(P[0].map((v, n) => v + P[2] * (P[1][n] - v)), 0.13, '--accent');
        c.text(`y${SUB[j + 1]} = ${W8[j].slice(0, i + 1).map((v, n) => `${num(v)}·${num(X4[n])}`).join(' + ')}${i === 3 ? ` + ${num(B3[j])}` : ' + …'} = ${num(part(j))}`, -0.9, -2.4).end(); hud.set('a', `Output ${j + 1} = row ${j + 1} of the weights times the whole input`); hud.set('b', '4 inputs, 3 outputs: 3 × 4 weights + 3 biases = 15 numbers to learn. Every output has its own weights, and "near" means nothing here. For a picture of 28 × 28 that is wasteful.');
      },
      conv(S, t) {
        const c = S.c, o = { stride: state.stride, pad: state.pad, dil: state.dil }, K = KERNELS[state.kern].k, R = conv2d(IMG, K, o), Ho = R.out.length, n = Ho * Ho, q = Math.min(n - 1, Math.floor(t / (D - 1) * n)), m = Math.floor(q / Ho), v = q % Ho, P = o.pad, N = 7 + 2 * P, s = Math.min(0.62, 4.6 / N), z0 = N * s / 2, xi = -3.6 - N * s / 2, kx = -0.95, ks = 0.55, os = Math.min(0.62, 3.6 / Ho), xo = 4 - Ho * os / 2, zo = Ho * os / 2, X = Array.from({ length: N }, (_, r) => Array.from({ length: N }, (_, i) => IMG[r - P]?.[i - P] ?? 0)), out = R.out[m][v]; c.begin();
        cells(c, X, xi, z0, s, { dim: (r, i) => r < P || i < P || r >= 7 + P || i >= 7 + P }); cells(c, K, kx, 0.83, ks, {}); cells(c, R.out, xo, zo, os, { full: 3, dim: (r, i) => r * Ho + i > q }); for (const [r, i] of R.taps[m][v]) frame(c, xi, z0, s, r + P, i + P); frame(c, kx, 0.83, ks, 0, 0, '--accent', { w: 3, h: 3 }); frame(c, xo, zo, os, m, v);
        const T = R.taps[m][v], [r0, i0] = T[0], [r1, i1] = T.at(-1), span = 3 * ks, A = [[xi + (i1 + P + 1) * s, z0 - (r0 + P) * s], [xi + (i1 + P + 1) * s, z0 - (r1 + P + 1) * s]], B = [[kx, 0.83], [kx, 0.83 - span]]; A.forEach((p, i) => { c.tube([p[0], -0.1, p[1]], [B[i][0], -0.1, B[i][1]], 0.012, '--accent'); c.tube([kx + span, -0.1, B[i][1]], [xo + (v + 0) * os, -0.1, zo - (m + i) * os], 0.012, '--accent'); }); c.text(`picture 7 × 7${P ? `, edge of ${P}` : ''}`, xi + N * s / 2, z0 + 0.28).text(KERNELS[state.kern].label.toLowerCase(), kx + span / 2, 1.1).text(`result ${Ho} × ${Ho}`, 4, zo + 0.28);
        const pr = T.map(([r, i, a, b]) => (IMG[r]?.[i] && K[a][b] ? K[a][b] : 0)).filter(Boolean); c.text(pr.length ? `${pr.slice(0, 5).map((x) => num(x)).join(' + ').replaceAll('+ −', '− ')}${pr.length > 5 ? ' + …' : ''} = ${num(out)}` : 'no ink under the pattern: 0', 0, -2.55).end();
        hud.set('a', `This spot gives ${num(out)}: ${Math.abs(out) < 0.05 ? 'nothing to see here' : state.kern === 'blur' ? 'the average ink under the window' : out > 0 ? 'it looks like the pattern' : 'it looks like the opposite of the pattern'}`); hud.set('b', `Size of the result: (7 + 2·${P} − ${o.dil}·2 − 1)/${o.stride} + 1${Number.isInteger((7 + 2 * P - o.dil * 2 - 1) / o.stride) ? '' : ', rounded down'} = ${outSize(7, 3, o)}. The same 9 weights serve every spot. ${o.dil > 1 ? 'Dilation spreads the window: a wider view, still 9 weights.' : o.stride > 1 ? 'The stride skips places.' : P ? 'The empty edge keeps the size.' : ''}`);
      },
      pool(S, t) {
        const c = S.c, O = pool(FM, 2, state.pk), q = Math.min(8, Math.floor(t / (D - 1) * 9)), m = Math.floor(q / 3), v = q % 3, s = 0.75, z0 = 2.25, x0 = -5.3, o = 1.1, x1 = 1.7, z1 = 1.65; c.begin(); cells(c, FM, x0, z0, s, { full: 6, digits: 0 }); cells(c, O, x1, z1, o, { full: 6, dim: (r, i) => r * 3 + i > q }); frame(c, x0, z0, s, 2 * m, 2 * v, '--accent', { w: 2, h: 2, t: 0.04 }); frame(c, x1, z1, o, m, v, '--accent', { t: 0.04 }); for (const e of [0, 1]) c.tube([x0 + (2 * v + 2) * s, -0.1, z0 - (2 * m + 2 * e) * s], [x1 + v * o, -0.1, z1 - (m + e) * o], 0.014, '--accent');
        c.text('found patterns, 6 × 6', x0 + 3 * s, z0 + 0.28).text('kept, 3 × 3', x1 + 1.5 * o, z1 + 0.28).end(); const four = [0, 1, 2, 3].map((e) => FM[2 * m + (e >> 1)][2 * v + (e & 1)]); hud.set('a', state.pk === 'max' ? `The largest of ${four.join(', ')} is ${O[m][v]}` : `The average of ${four.join(', ')} is ${num(O[m][v])}`); hud.set('b', 'No weights to learn. A pattern that moves by one place often gives the same result, so the network no longer cares about its exact position.');
      },
      channels(S, t) {
        const c = S.c, K = KERNELS.vertical.k, X = [IMG, IMG.map((r) => r.map((v, i) => v * (i % 2))), IMG.map((r) => [...r].reverse())], Ks = [K, K.map((r) => r.map((v) => -v)), KERNELS.blur.k], R = conv2d(X, Ks, {}), q = Math.min(24, Math.floor(t / (D - 1) * 25)), m = Math.floor(q / 5), v = q % 5, s = 0.55, x0 = -4.8, z0 = 2.1, gap = 1.5, COL = ['--c-north', '--c-v', '--c-B'], xo = 2.6, zo = 1.4; c.begin(); let tot = 0;
        X.forEach((M, ch) => { const y = -1.6 + ch * gap; M.forEach((row, r) => row.forEach((a, i) => { const on = r >= m && r < m + 3 && i >= v && i < v + 3; c.block([x0 + (i + 0.5) * s, y, z0 - (r + 0.5) * s], s * 0.9, on ? 0.2 : 0.1, s * 0.9, a ? COL[ch] : c.blend('--panel', '--c-ref', on ? 0.75 : 0.3)); if (on) tot += a * Ks[ch][r - m][i - v]; })); frame(c, x0, z0, s, m, v, '--accent', { w: 3, h: 3, y: y - 0.14, t: 0.035 }); k.say(`ch${ch}`, `channel ${ch + 1}`, x0 - 0.2, y, z0 + 0.1, COL[ch], 1); });
        for (const [a, b] of [[0, 0], [3, 0], [0, 3], [3, 3]]) c.tube([x0 + (v + a) * s, -1.74, z0 - (m + b) * s], [x0 + (v + a) * s, -1.74 + 2 * gap, z0 - (m + b) * s], 0.025, '--accent'); R.out.forEach((row, r) => row.forEach((a, i) => c.block([xo + (i + 0.5) * s, 0, zo - (r + 0.5) * s], s * 0.9, 0.12, s * 0.9, r * 5 + i > q ? c.blend('--panel', '--c-ref', 0.3) : c.blend('--c-ref', a < 0 ? NEG : POS, clamp(Math.abs(a) / 3))))); frame(c, xo, zo, s, m, v, '--accent', { t: 0.035 }); c.tube([x0 + (v + 3) * s, -0.24, z0 - (m + 1.5) * s], [xo + v * s, -0.1, zo - (m + 0.5) * s], 0.03, '--accent'); c.end(); k.say('cho', 'one result per filter', xo + 2.5 * s, 0, zo + 0.35);
        hud.set('a', `27 products added up: ${num(R.out[m][v])}`); hud.set('b', 'This filter has 3 × 3 × 3 = 27 weights and 1 bias. Ten filters would give ten results: the number of filters is the number of channels of the next layer.');
      },
      stack(S, t) {
        const c = S.c, L = stack(state.N, 1, state.F1, state.F2, state.ks), x0 = -5.6, dx = 2.3, tot = L.reduce((a, l) => a + l.params, 0), pulse = (t / D) * (L.length + 0.6) - 0.3; c.begin(); L.forEach((l, i) => { const x = x0 + i * dx, on = clamp(1 - Math.abs(pulse - i)) ** 2, col = c.blend(['--c-ref', '--c-B', '--c-v', '--c-B', '--c-v', POS][i], '--ink', 0.55 * on); if (i === 5) for (let j = 0; j < 10; j++) c.ball([x, 0, 1.8 - j * 0.4], j === 7 ? 0.17 : 0.12, j === 7 ? col : '--c-ref'); else { const n = Math.min(12, Math.ceil(l.c ** 0.6)), h = 0.35 + 3 * l.h / Math.max(state.N, 28) ; for (let j = 0; j < n; j++) c.block([x + j * 0.05, (j - (n - 1) / 2) * 0.34, 0], 0.07, 0.24, h, col); }
          k.say(`sn${i}`, l.name, x + 0.1, -1.6, 2.5); k.say(`ss${i}`, i === 5 ? '10 scores' : `${l.c} of ${l.h}×${l.h}`, x + 0.1, -1.6, -2.3, i === 5 ? POS : ''); }); c.end();
        plots.b.draw({ xlim: [0, 5], series: [{ x: L.map((_, i) => i), y: L.map((l) => l.params), color: '--c-north', label: 'weights to learn vs layer (0 = picture, 5 = scores)' }] }); hud.set('a', `${tot.toLocaleString('en')} weights in all; the last layer alone has ${L[5].params.toLocaleString('en')}, ${fmt(100 * L[5].params / tot)} %`); hud.set('b', `Weights of the first filter layer: (${state.ks}·${state.ks}·1 + 1)·${state.F1} = ${L[1].params}, whatever the size of the picture. Not every sheet is drawn when there are many.`);
      },
    };
    return C.run(draw, { activation: 0, dense: D, conv: D, pool: D, channels: D, stack: D }, { ambient: ['activation'] });
  },
};
