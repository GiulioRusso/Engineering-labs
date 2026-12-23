// A tiny network that learns one example: numbers run forward, the blame runs back, and every wire changes a little. And a
// walk downhill guided by a handful of points at a time.
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { createColumns } from '../../physics/scene.js';
import { blobs, logLoss, sigmoid } from '../neuron/model.js';
import { train, sgd } from './model.js';
import { POS, NEG, SUB, num, wire, keep } from '../scene.js';

const CYCLE = 5, STEPS = 4, BLOBS = blobs(), W = 4, NX = [[-5, 1.8], [-5, -1.6]], NH = [[-1.9, 1.8], [-1.9, -1.6]], NO = [1.2, 0], E0 = -1.4;

export default {
  id: 'backprop', title: 'Backpropagation', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: CYCLE * STEPS,
  defaults: { x1: 1, x2: -0.5, y: 1, lr: 0.5, B: 8, lrb: 0.5 },
  cases: [
    { id: 'backprop', label: 'Forward and backward', idea: 'Numbers run forward and give an answer. The mistake runs back along the same wires, and each wire learns how much of it was its own fault.', plots: ['a'], set: {}, examples: [
      { id: 'leap', label: 'η = 2.5: one big leap per step', controls: ['lr'], set: { lr: 2.5 } },
      { id: 'zero', label: 'x₁ = 0: its weights get no gradient', controls: ['x1'], set: { x1: 0 } },
      { id: 'target0', label: 'Target 0: everything reverses', controls: ['y'], set: { y: 0 } },
    ] },
    { id: 'minibatch', label: 'Mini-batches', idea: 'You need not look at all the points before each step. A few of them already say roughly which way is down: the path wobbles, but each step is cheap.', plots: ['a'], set: {}, examples: [
      { id: 'one', label: 'B = 1: pure SGD, a wobbly walk', controls: ['B'], set: { B: 1 } },
      { id: 'all', label: 'B = 80: the full gradient', controls: ['B'], set: { B: 80 } },
    ] },
  ],
  controls: [
    { title: 'Example', show: (s) => s.case === 'backprop', items: [
      { id: 'x1', label: 'Input x₁', unit: '', min: -2, max: 2, step: 0.05 }, { id: 'x2', label: 'Input x₂', unit: '', min: -2, max: 2, step: 0.05 },
      { id: 'y', label: 'Target y', type: 'segmented', options: [[1, '1'], [0, '0']] }, { id: 'lr', label: 'Learning rate η', unit: '', min: 0.05, max: 3, log: true },
    ] },
    { title: 'Mini-batches', show: (s) => s.case === 'minibatch', items: [
      { id: 'B', label: 'Batch size B', unit: 'points', min: 1, max: 80, log: true }, { id: 'lrb', label: 'Learning rate η', unit: '', min: 0.05, max: 2, log: true },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep();
    C.on('backprop', (g) => ({ c: createCircuit(k, { parent: g }), cols: createColumns(k, { parent: g }) })); C.on('minibatch', (g) => ({ c: createCircuit(k, { parent: g }), p: createPlate(k, { parent: g, id: 'pd' }), q: createPlate(k, { parent: g, id: 'pw' }) }));
    const draw = {
      backprop(S, t) {
        const x = [state.x1, state.x2], y = Number(state.y), T = once(`${x},${y},${state.lr}`, () => train(x, y, state.lr, 40)), i = Math.min(STEPS - 1, Math.floor(t / CYCLE)), ph = t - i * CYCLE, s = T[i], nx = T[i + 1], g = smooth(clamp((ph - 4) / 0.7)), c = S.c, fwd = ph < 2, back = ph >= 2 && ph < 4, gm = Math.max(0.05, ...s.gW.flat().map(Math.abs), ...s.gv.map(Math.abs)); c.begin();
        const E = []; NX.forEach((a, n) => NH.forEach((b, j) => E.push({ a, b, w: s.p.W[j][n] + g * (nx.p.W[j][n] - s.p.W[j][n]), g: s.gW[j][n], v: x[n], L: 0, at: 0.24 }))); NH.forEach((a, j) => E.push({ a, b: NO, w: s.p.v[j] + g * (nx.p.v[j] - s.p.v[j]), g: s.gv[j], v: s.h[j], L: 1, at: 0.5 }));
        for (const e of E) { const P = (u) => [e.a[0] + u * (e.b[0] - e.a[0]), -0.12, e.a[1] + u * (e.b[1] - e.a[1])], q = P(e.at); wire(c, [e.a[0], 0, e.a[1]], [e.b[0], 0, e.b[1]], e.w, 1.2, 0.07); if (fwd) { const u = clamp(ph - e.L); if (u > 0 && u < 1) c.ball(P(smooth(u)), 0.07 + 0.13 * Math.min(1, Math.abs(e.v)), '--accent'); } if (back) { const u = clamp(ph - 2 - (1 - e.L)); if (u > 0 && u < 1) c.ball(P(1 - smooth(u)), 0.05 + 0.17 * Math.abs(e.g) / gm, '--c-north'); } const shown = back && ph - 2 > 1.6 - e.L || ph >= 4; c.text(shown ? num(e.g) : `w ${num(e.w)}`, q[0], q[2] + 0.26, shown ? '--c-north' : e.w < 0 ? NEG : POS); }
        NX.forEach((p, n) => { c.ball([p[0], 0, p[1]], 0.3, '--c-ref'); c.text(`x${SUB[n + 1]} = ${num(x[n])}`, p[0], p[1] - 0.52); }); NH.forEach((p, j) => { const on = ph > 1 || i; c.ball([p[0], 0, p[1]], 0.36, c.blend('--c-ref', s.h[j] < 0 ? NEG : POS, on ? Math.min(1, Math.abs(s.h[j])) : 0)); c.text(on ? `h${SUB[j + 1]} = ${num(s.h[j])}` : `h${SUB[j + 1]}`, p[0], p[1] - 0.58); }); const o = ph > 2 || i ? s.o : 0; c.ball([NO[0], 0, NO[1]], 0.42, c.blend('--c-ref', POS, o)); if (o > 0.4) c.halo([NO[0], 0.3, NO[1]], 0.5 + 0.5 * o, POS); c.text(ph > 2 || i ? `p = ${fmt(s.o)}` : 'p', NO[0], -0.68, '--c-v'); if (back) c.text(`off by ${num(s.dOut)}`, NO[0], 0.72, '--c-north'); c.end();
        S.cols.set(3.6, -1.9, 3.6, 1, [['answer p', s.o + g * (nx.o - s.o), POS], ['wanted', y, '--c-v']], '', 1.5); const n = T.map((_, j) => j); plots.a.draw({ xlim: [0, 40], cursor: i + g, series: [{ x: n, y: T.map((q) => q.L), color: '--c-north', label: 'error vs times the example was shown' }] });
        hud.set('a', `Round ${i + 1}: ${fwd ? 'the numbers run forward' : back ? 'the mistake runs back; red numbers are the blame of each wire' : 'every weight moves a little'}`); hud.set('b', `Blame of the wire x₁ → h₁ = (p − y)·v₁·(1 − h₁²)·x₁ = ${num(s.dOut)} · ${num(s.p.v[0])} · ${num(1 - s.h[0] ** 2)} · ${num(x[0])} = ${fmt(s.gW[0][0])}. Then w ← w − η·blame, with η = ${fmt(state.lr)}.`);
      },
      minibatch(S, t) {
        const B = Math.max(1, Math.round(state.B)), n = 150, M = once(`${B},${state.lrb}`, () => sgd(BLOBS, B, state.lrb, n)), F = once(`f${state.lrb}`, () => sgd(BLOBS, BLOBS.length, state.lrb, n)), D = 12, i = Math.min(n, Math.floor(151 ** clamp(t / (D - 1)) - 1 + 1e-6)), c = S.c, now = M[i], used = new Set(M[Math.min(n, i + 1)][3]); S.p.set(-3.1, 0, 4.9, 4.9, [-3, 3], [-3, 3], { title: `the ${B === 1 ? 'point' : `${B} points`} of this step` }).paint(`${B},${state.lrb},${i}`, (x, y) => sigmoid(now[0] * x + now[1] * y), NEG, POS, 0.35); const r = once('r', () => { let lo = 9e9, hi = 0; for (const a of samples(-W, W, 30)) for (const b of samples(-W, W, 30)) { const v = logLoss(BLOBS, a, b, 0); lo = Math.min(lo, v); hi = Math.max(hi, v); } return [lo, hi]; });
        S.q.set(3, 0, 4.9, 4.9, [-W, W], [-W, W], { title: 'all weights, coloured by their error', x: 'w₁ across, w₂ up' }).paint('L', (x, y) => Math.round(16 * Math.sqrt(clamp((logLoss(BLOBS, x, y, 0) - r[0]) / (r[1] - r[0])))) / 16, '--c-v', '--c-north', 0.75); c.begin(); for (const p of BLOBS) if (S.p.inside(p[0], p[1])) { const on = used.has(p); c.ball([S.p.X(p[0]), 0, S.p.Z(p[1])], on ? 0.12 : 0.05, p[2] ? POS : NEG); if (on && B < 30) c.halo([S.p.X(p[0]), 0.2, S.p.Z(p[1])], 0.3, '--accent'); }
        for (const [Q, col] of [[F, '--c-v'], [M, '--c-I']]) { const Y = Q.slice(0, i + 1); S.q.line(c, Y.map((q) => q[0]), Y.map((q) => q[1]), col, 0.03, 0.05); if (S.q.inside(Q[i][0], Q[i][1])) c.ball([S.q.X(Q[i][0]), -0.1, S.q.Z(Q[i][1])], 0.15, col); } c.end(); const s = M.map((_, j) => j); plots.a.draw({ xlim: [0, n], cursor: i, series: [{ x: s, y: M.map((q) => q[2]), color: '--c-I', label: `error on all points vs steps: ${B} at a time` }, { x: s, y: F.map((q) => q[2]), color: '--c-v', label: 'all 80 at a time' }] });
        hud.set('a', `Step ${i}: error ${fmt(now[2])} with ${B} point${B > 1 ? 's' : ''} per step, ${fmt(F[i][2])} with all 80`); hud.set('b', `Orange: ${B} at random. Green: all of them. One green step costs as much as ${fmt(80 / B)} orange ones. The wobble shrinks like 1/√B.`);
      },
    };
    return C.run(draw, { backprop: CYCLE * STEPS, minibatch: 12 });
  },
};
