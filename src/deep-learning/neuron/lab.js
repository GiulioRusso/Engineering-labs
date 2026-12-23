// One neuron as a sheet over the plane, learning as a ball that rolls down the valley of the error, and a hidden layer:
// several lines, bent together until two moons come apart.
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { createSurface } from '../../lib/viz/surface.js';
import { blobs, moons, sigmoid, logLoss, descend, accuracy, trainMLP, mlpForward } from './model.js';
import { POS, NEG, SUB, keep, createPics } from '../scene.js';

const R = 3, W = 5, D = 12, SQ = [[-R, R], [-R, R]], BLOBS = blobs(), MOONS = moons(), CLS = [NEG, POS];

export default {
  id: 'neuron', title: 'Neurons and learning', size: 6, plain: true, cam: 'flat', cameras: { ...KITCAMS, sheet: { pos: [6, -10, 6.5], target: [0, 0, 0.6] } }, duration: D,
  defaults: { w1: 1, w2: 1, b: 0, lr: 0.5, data: 'blobs', H: 6, act: 'tanh' },
  cases: [
    { id: 'neuron', label: 'A neuron in 3D', idea: 'A neuron is a sheet over the plane of its inputs: high where it says yes, low where it says no. The weights tilt it, the bias slides it.', cam: 'sheet', plots: ['a'], set: {}, examples: [
      { id: 'steep', label: 'Large weights: a sharp step', controls: ['w1', 'w2'], set: { w1: 4, w2: 4 } },
      { id: 'flat', label: 'Small weights: unsure everywhere', controls: ['w1', 'w2'], set: { w1: 0.3, w2: 0.3 } },
      { id: 'bias', label: 'The bias slides the line', controls: ['b'], set: { b: 2 } },
      { id: 'wrong', label: 'Pointing the wrong way', controls: ['w1', 'w2'], set: { w1: -1, w2: 1.5 } },
    ] },
    { id: 'descent', label: 'Learning: gradient descent', idea: 'Every choice of weights is a place on this map, and the colour is the error there. Learning is a ball that rolls downhill.', plots: ['a'], set: {}, examples: [
      { id: 'slow', label: 'Tiny learning rate: crawls', controls: ['lr'], set: { lr: 0.05 } },
      { id: 'fast', label: 'Big learning rate: bold steps', controls: ['lr'], set: { lr: 3 } },
      { id: 'moons', label: 'Moons: no line can do it', controls: ['data'], set: { data: 'moons' } },
    ] },
    { id: 'hidden', label: 'A hidden layer', idea: 'One neuron draws one line. Several draw several lines, and a last neuron puts them together: now the border can bend.', plots: ['a'], set: {}, examples: [
      { id: 'two', label: 'Two hidden units: the hidden space', controls: ['H'], set: { H: 2 } },
      { id: 'relu', label: 'ReLU: folds made of straight pieces', controls: ['act'], set: { act: 'relu', H: 8 } },
      { id: 'wide', label: 'Sixteen units', controls: ['H'], set: { H: 16 } },
    ] },
  ],
  controls: [
    { title: 'Neuron', show: (s) => s.case === 'neuron', items: [
      { id: 'w1', label: 'Weight w₁', unit: '', min: -5, max: 5, step: 0.05 }, { id: 'w2', label: 'Weight w₂', unit: '', min: -5, max: 5, step: 0.05 }, { id: 'b', label: 'Bias b', unit: '', min: -5, max: 5, step: 0.05 },
    ] },
    { title: 'Training', show: (s) => s.case === 'descent', items: [
      { id: 'lr', label: 'Learning rate η', unit: '', min: 0.01, max: 5, log: true }, { id: 'data', label: 'Data', type: 'segmented', options: [['blobs', 'Two blobs'], ['moons', 'Two moons']] },
    ] },
    { title: 'Network', show: (s) => s.case === 'hidden', items: [
      { id: 'H', label: 'Hidden units', unit: '', min: 1, max: 16, step: 1 }, { id: 'act', label: 'Activation', type: 'segmented', options: [['tanh', 'tanh'], ['relu', 'ReLU']] },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots, scene } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(), surf = createSurface(scene, { nx: 70, ny: 70, x: [-R, R], y: [-R, R], opacity: 0.72 }); let sk = '';
    C.on('neuron', (g) => ({ c: createCircuit(k, { parent: g }), half: k.box({ parent: g, color: '--ink', opacity: 0.1 }) })); C.on('descent', (g) => ({ c: createCircuit(k, { parent: g }), p: createPlate(k, { parent: g, id: 'pa' }), q: createPlate(k, { parent: g, id: 'pb' }) }));
    C.on('hidden', (g) => ({ c: createCircuit(k, { parent: g }), p: createPlate(k, { parent: g, id: 'pa', nx: 60, ny: 60 }), q: createPlate(k, { parent: g, id: 'pb' }), pics: createPics(k, { parent: g, count: 16, n: 20, smooth: true }) }));
    const cut = (a, b, d) => (Math.abs(b) > Math.abs(a) ? [[-R, R], [-R, R].map((x) => -(d + a * x) / b)] : [[-R, R].map((y) => -(d + b * y) / a), [-R, R]]);
    const draw = {
      neuron(S) {
        const { w1, w2, b } = state, f = (x, y) => sigmoid(w1 * x + w2 * y + b), Hh = 2, c = S.c, key = `${w1},${w2},${b}`; if (key !== sk) { sk = key; surf.set(f, { zScale: Hh, color: (x, y, v) => v, map: 'viridis' }); } surf.mesh.position.z = -0.6; S.half.set(-R, R, -R, R, Hh / 2 - 0.606, Hh / 2 - 0.594); c.begin(); for (const [x, y, s] of BLOBS) if (Math.abs(x) < R && Math.abs(y) < R) { const h = f(x, y) * Hh - 0.6, e = s ? Hh - 0.6 : -0.6; c.tube([x, y, e], [x, y, h], 0.01, Math.abs(e - h) > 1 ? '--c-north' : '--c-ref'); c.ball([x, y, e], 0.085, CLS[s]); }
        if (Math.hypot(w1, w2) > 0.01) { const [xs, ys] = cut(w1, w2, b), inside = xs.map((x, i) => [x, ys[i]]); let p = null; for (const u of samples(0, 1, 60)) { const q = [0, 1].map((i) => inside[0][i] + u * (inside[1][i] - inside[0][i])); if (Math.abs(q[0]) <= R && Math.abs(q[1]) <= R) { if (p) c.tube([...p, Hh / 2 - 0.6], [...q, Hh / 2 - 0.6], 0.035, '--c-I'); p = q; } } } c.end(); k.say('ax1', 'x₁', R + 0.3, -R, -0.6); k.say('ax2', 'x₂', -R - 0.3, R, -0.6); k.say('axp', 'yes: 1', -R - 0.1, -R, Hh - 0.6, '', 1); k.say('axn', 'no: 0', -R - 0.1, -R, -0.6, '', 1);
        const z = samples(-6, 6, 200); plots.a.draw({ xlim: [-6, 6], series: [{ x: z, y: z.map(sigmoid), color: '--c-B', label: 'height of the sheet vs z = w₁x₁ + w₂x₂ + b' }] }); const ac = 100 * accuracy(BLOBS, f); hud.set('a', `${fmt(ac)} % of the points on the right side, error ${fmt(logLoss(BLOBS, w1, w2, b))}`, ac > 90 ? 'good' : 'bad'); hud.set('b', `p = σ(${fmt(w1)}·x₁ + ${fmt(w2)}·x₂ + ${fmt(b)}). The threads show how far each point is from the sheet; orange is the line where p = ½. Larger weights make a steeper step.`);
      },
      descent(S, t) {
        const P = state.data === 'moons' ? MOONS : BLOBS, G = once(`d${state.data},${state.lr}`, () => { const d = descend(P, [-1.5, 2.5, 0], state.lr, 300); return { d, L: d.map((q) => logLoss(P, ...q)) }; }), n = 300, i = Math.min(n, Math.floor((2 ** (8.23 * clamp(t / (D - 1.5))) - 1))), [a, b, d] = G.d[i], f = (x, y) => sigmoid(a * x + b * y + d), bF = G.d[n][2], c = S.c; S.p.set(-3.1, 0, 4.9, 4.9, ...SQ, { title: 'the neuron now', x: 'x₁', y: 'x₂' }).paint(`${state.data}${state.lr}${i}`, f, NEG, POS); const raw = once(`lo${state.data}`, () => { let lo = 1e9, hi = -1e9; for (const x of samples(-W, W, 30)) for (const y of samples(-W, W, 30)) { const v = logLoss(P, x, y, bF); lo = Math.min(lo, v); hi = Math.max(hi, v); } return [lo, hi]; });
        S.q.set(3, 0, 4.9, 4.9, [-W, W], [-W, W], { title: 'all weights, coloured by their error', x: 'w₁ across, w₂ up' }).paint(`l${state.data}`, (x, y) => Math.round(16 * Math.sqrt(clamp((logLoss(P, x, y, bF) - raw[0]) / (raw[1] - raw[0])))) / 16, '--c-v', '--c-north', 0.75); c.begin(); S.p.dots(c, P, (p) => CLS[p[2]], 0.07); S.p.line(c, ...cut(a, b, d), '--c-v', 0.045); const Y = G.d.slice(0, i + 1); S.q.line(c, Y.map((q) => q[0]), Y.map((q) => q[1]), '--ink', 0.028); if (S.q.inside(a, b)) c.ball([S.q.X(a), -0.15, S.q.Z(b)], 0.17, '--accent'); c.end();
        plots.a.draw({ xlim: [0, n], cursor: i, series: [{ x: G.L.map((_, j) => j), y: G.L, color: '--c-north', label: 'error vs steps' }] }); const ac = 100 * accuracy(P, f); hud.set('a', `Step ${i}: error ${fmt(G.L[i])}, ${fmt(ac)} % right`, state.data === 'moons' && i > 100 ? 'bad' : ac > 95 ? 'good' : ''); hud.set('b', `${state.data === 'moons' ? 'One neuron can only draw a straight line, and no line parts two moons.' : 'Each step: w ← w − η·slope of the error.'} η = ${fmt(state.lr)}. The first steps are shown slowly, the later ones faster.`);
      },
      hidden(S, t) {
        const P = MOONS, H = Math.round(state.H), T = once(`h${H}${state.act}`, () => trainMLP(P, { H, act: state.act, epochs: 1500 })), n = T.snaps.length - 1, i = Math.min(n, Math.floor(n * clamp(t / (D - 2)) ** 2)), p = T.snaps[i], ep = i * T.every, f = (x, y) => mlpForward(p, x, y).out, c = S.c, key = `${H}${state.act}${i}`; S.p.set(-3.1, 0, 4.9, 4.9, ...SQ, { title: 'the answer of the network' }).paint(key, f, NEG, POS); c.begin(); S.p.dots(c, P, (q) => CLS[q[2]], 0.06); p.W1.forEach((w, j) => S.p.line(c, ...cut(w[0], w[1], p.b1[j]), '--ink-dim', 0.02, 0.05));
        if (H === 2) { S.pics.hide(); const Q = P.map(([x, y, s]) => [...mlpForward(p, x, y).h, s]), m = state.act === 'relu' ? Math.max(1, ...Q.flatMap((q) => [q[0], q[1]])) : 1.1, lo = state.act === 'relu' ? -0.2 : -m; S.q.set(3, 0, 4.9, 4.9, [lo, m], [lo, m], { title: 'the same points after the bending', x: 'first hidden unit', y: '' }); S.q.dots(c, Q, (q) => CLS[q[2]], 0.06); if (p.W2[1]) S.q.line(c, [lo, m], [lo, m].map((x) => -(p.W2[0] * x + p.b2) / p.W2[1]), '--c-v', 0.045); }
        else { S.q.show(false); const cols = H < 5 ? 2 : H < 10 ? 3 : 4, s = 4.7 / cols; for (let j = 0; j < H; j++) { const r = Math.floor(j / cols); S.pics.set(j, 0.7 + s * ((j % cols) + 0.5), 2.45 - s * (r + 0.5), s * 0.9, `${key}${j}`, (a, b) => { const v = mlpForward(p, -R + 2 * R * (b + 0.5) / 20, R - 2 * R * (a + 0.5) / 20).h[j]; return state.act === 'relu' ? 0.5 + v / 6 : (v + 1) / 2; }, 'class'); } S.pics.hide(H); c.text('what each hidden unit says', 3.05, 2.75); } c.end();
        const ac = 100 * accuracy(P, f); plots.a.draw({ xlim: [0, 1500], ylim: [0, T.losses[0]], cursor: ep, series: [{ x: T.losses.map((_, j) => j), y: T.losses, color: '--c-north', label: 'error vs rounds of training' }] }); hud.set('a', `Round ${ep}: ${fmt(ac)} % right with ${H} hidden unit${H > 1 ? 's' : ''}`, ac > 97 ? 'good' : ''); hud.set('b', H === 2 ? 'Right: each point is placed by what the two hidden units say about it. There the last neuron needs only one straight line.' : 'Grey lines: where each hidden unit changes its mind. The last neuron weighs their answers and adds them up.');
      },
    };
    const run = C.run(draw, { neuron: 0, descent: D, hidden: D }), ch = run.changed, th = run.theme; run.changed = (id) => { surf.mesh.visible = state.case === 'neuron'; ch(id); }; run.theme = () => { sk = ''; th(); }; return run;
  },
};
