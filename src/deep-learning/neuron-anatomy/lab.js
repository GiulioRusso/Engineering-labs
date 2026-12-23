// Inside one neuron: numbers travel along wires, are weighed, added up and bent; the same neuron as a logic gate, a line
// across a square; and a line that corrects itself after every mistake.
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { ACTS, neuron, GATES, INPUTS, perceptron } from './model.js';
import { POS, NEG, SUB, num, wire } from '../scene.js';

const STEPS = 64, RATE = 4, GOPT = Object.keys(GATES).map((k) => [k, k.toUpperCase()]), AOPT = Object.entries(ACTS).map(([k, v]) => [k, v.label]);

export default {
  id: 'neuron-anatomy', title: 'Inside a neuron', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: STEPS / RATE,
  defaults: { x1: 0.8, x2: -0.4, x3: 0.5, w1: 1.2, w2: 0.75, w3: -0.5, b: 0.1, act: 'sigmoid', gate: 'and', eta: 0.5 },
  cases: [
    { id: 'anatomy', label: 'One neuron', idea: 'A neuron weighs each input, adds everything up, and bends the result. That is all it does.', plots: ['a'], controls: ['x1', 'x2', 'x3', 'w1', 'w2', 'w3', 'b', 'act'], set: { x1: 0.8, x2: -0.4, x3: 0.5, w1: 1.2, w2: 0.75, w3: -0.5, b: 0.1, act: 'sigmoid' }, examples: [
      { id: 'cancel', label: 'Two inputs cancel out', set: { x1: 1, x2: 1, x3: 0, w1: 1.5, w2: -1.5, b: 0 } },
      { id: 'saturate', label: 'Saturated: the slope vanishes', set: { w1: 3, w2: -3, w3: 2, b: 2 } },
      { id: 'dead', label: 'ReLU below zero: silent', set: { act: 'relu', b: -2 } },
      { id: 'linear', label: 'No activation: just a weighted sum', set: { act: 'linear' } },
    ] },
    { id: 'gates', label: 'Logic gates', idea: 'With two inputs a neuron draws one straight line: on one side it fires, on the other it stays silent. That is enough for AND and OR.', plots: ['a'], controls: ['gate', 'w1', 'w2', 'b'], set: { gate: 'and', w1: 1, w2: 1, b: -1.5, act: 'step' }, examples: [
      { id: 'or', label: 'OR: lower the threshold', set: { gate: 'or', b: -0.5 } },
      { id: 'nand', label: 'NAND: flip every sign', set: { gate: 'nand', w1: -1, w2: -1, b: 1.5 } },
      { id: 'xor', label: 'XOR: no line works', set: { gate: 'xor', w1: 1, w2: 1, b: -0.5 } },
    ] },
    { id: 'learn', label: 'Perceptron learning', idea: 'Show the neuron an example. If it is wrong, push the line towards the right answer; if not, leave it alone. Again and again.', plots: ['a'], controls: ['gate', 'eta'], set: { gate: 'and', eta: 0.5, act: 'step' }, examples: [
      { id: 'or-learn', label: 'Learning OR', set: { gate: 'or' } },
      { id: 'xor-learn', label: 'XOR: it never settles', set: { gate: 'xor' } },
    ] },
  ],
  controls: [
    { title: 'Inputs', show: (s) => s.case === 'anatomy', items: [1, 2, 3].map((i) => ({ id: `x${i}`, label: `Input x${'₁₂₃'[i - 1]}`, unit: '', min: -2, max: 2, step: 0.05 })) },
    { title: 'Weights and bias', show: (s) => s.case !== 'learn', items: [
      ...[1, 2, 3].map((i) => ({ id: `w${i}`, label: `Weight w${'₁₂₃'[i - 1]}`, unit: '', min: -3, max: 3, step: 0.05, show: (s) => i < 3 || s.case === 'anatomy' })),
      { id: 'b', label: 'Bias b', unit: '', min: -3, max: 3, step: 0.05 },
      { id: 'act', label: 'Activation', type: 'select', options: AOPT, show: (s) => s.case === 'anatomy' },
    ] },
    { title: 'Gate', show: (s) => s.case !== 'anatomy', items: [
      { id: 'gate', label: 'Gate', type: 'segmented', options: GOPT },
      { id: 'eta', label: 'Learning rate η', unit: '', min: 0.05, max: 2, step: 0.05, show: (s) => s.case === 'learn' },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(); let H = null, hk = '';
    C.on('anatomy', (g) => ({ c: createCircuit(k, { parent: g }) })); C.on('gates learn', (g) => ({ c: createCircuit(k, { parent: g }), p: createPlate(k, { parent: g, id: 'pg', nx: 120, ny: 120 }) }));
    const plane = (S, w, b, now) => { const c = S.c, T = GATES[state.gate], out = INPUTS.map((x) => neuron(x, w, b, 'step')); S.p.set(-2.6, 0, 5, 5, [-0.6, 1.6], [-0.6, 1.6], { x: 'x₁', y: 'x₂' }).paint(`${w},${b}`, (x, y) => (w[0] * x + w[1] * y + b >= 0 ? 1 : 0), NEG, POS, 0.3); c.begin(); const [a, d] = w; if (a || d) { const at = Math.abs(d) > Math.abs(a) ? [[-0.6, 1.6], [-0.6, 1.6].map((x) => -(b + a * x) / d)] : [[-0.6, 1.6].map((y) => -(b + d * y) / a), [-0.6, 1.6]]; S.p.line(c, ...at, '--c-v', 0.05); }
      INPUTS.forEach((x, i) => { const p = [S.p.X(x[0]), 0, S.p.Z(x[1])], ok = out[i].y === T[i]; if (!ok) c.halo([p[0], 0.2, p[2]], 0.75, '--c-north'); c.ball(p, now === i ? 0.27 : 0.2, T[i] ? POS : NEG); });
      const X = [1.5, 2.3, 3.4, 4.6, 5.5]; ['x₁', 'x₂', 'wanted', 'z', 'fires'].forEach((t, i) => c.text(t, X[i], 1.9)); c.tube([1.1, 0, 1.6], [5.9, 0, 1.6], 0.012, '--c-ref'); INPUTS.forEach((x, i) => { const z = 1.1 - i * 0.75, ok = out[i].y === T[i]; if (now === i) c.block([3.5, 0.3, z], 4.9, 0.05, 0.62, c.blend('--panel', '--accent', 0.35)); [x[0], x[1], T[i]].forEach((v, j) => c.text(String(v), X[j], z)); c.text(num(out[i].z), X[3], z); c.ball([X[4], 0, z], 0.17, out[i].y ? POS : '--c-ref'); if (out[i].y) c.halo([X[4], 0.2, z], 0.42, POS); if (!ok) c.text('✗', X[4] + 0.4, z, '--c-north'); }); c.end(); return out.filter((o, i) => o.y !== T[i]).length; };
    const draw = {
      anatomy(S, t) {
        const x = [state.x1, state.x2, state.x3], w = [state.w1, state.w2, state.w3], A = ACTS[state.act], N = neuron(x, w, state.b, state.act), c = S.c, O = [-2.1, 0, 0], Z = [1.9, 0, -1.9], u = (t * 0.45) % 1; c.begin();
        x.forEach((v, i) => { const p = [-5.4, 0, Z[i]], q = [(p[0] + O[0]) / 2, Z[i] / 2]; wire(c, p, O, w[i]); c.ball(p, 0.16 + 0.17 * Math.min(1, Math.abs(v)), v < 0 ? NEG : POS); c.text(`x${SUB[i + 1]} = ${num(v)}`, p[0] - 0.45, Z[i], '', 1).text(`× ${num(w[i])}`, q[0], q[1] + (i === 2 ? -0.32 : 0.34), w[i] < 0 ? NEG : POS); for (const s of [0, 0.5]) { const e = (u + s) % 1, a = e < 0.5 ? v : N.parts[i]; if (Math.abs(a) > 0.01) c.ball(p.map((m, j) => m + e * (O[j] - m)).map((m, j) => (j === 1 ? -0.1 : m)), 0.05 + 0.1 * Math.min(1.4, Math.abs(a)), a < 0 ? NEG : POS); } });
        const top = [O[0], 0, 2.1]; c.tube(top, O, 0.03, state.b < 0 ? NEG : POS); c.ball(top, 0.13, state.b < 0 ? NEG : POS); c.text(`bias ${num(state.b)}`, O[0] + 0.3, 2.1, '', 0); c.ball(O, 0.5, '--c-ref'); c.text('Σ', O[0], 0, 'white').text(`z = ${num(N.z)}`, O[0], -0.8, '--c-v');
        // the bend: a window onto the activation, with z on it
        const bx = 0.6, bw = 1.9, big = state.act === 'relu' || state.act === 'linear', X = (q) => bx + bw * q / 12, Y = (q) => (big ? 0.12 * q : state.act === 'tanh' ? 0.6 * q : 1.2 * q - 0.6); c.tube([O[0] + 0.5, 0, 0], [bx - bw / 2, 0, 0], 0.03, '--c-ref'); c.block([bx, 0.3, 0], bw + 0.2, 0.05, 1.8, c.blend('--panel', '--c-F', 0.3)); const zs = samples(-6, 6, 61); for (let i = 1; i < 61; i++) c.tube([X(zs[i - 1]), 0, Y(A.f(zs[i - 1]))], [X(zs[i]), 0, Y(A.f(zs[i]))], 0.025, '--c-F'); const zc = clamp(N.z, -6, 6); c.ball([X(zc), -0.1, Y(A.f(zc))], 0.11, '--accent'); c.text(A.label, bx, 1.15, '--c-F');
        c.tube([bx + bw / 2 + 0.1, 0, 0], [2.6, 0, 0], 0.03, '--c-ref'); const s = clamp(Math.abs(N.y)); if (s > 0.02) c.halo([2.9, 0.3, 0], 0.4 + 0.6 * s, N.y < 0 ? NEG : POS); c.ball([2.9, 0, 0], 0.32, c.blend('--c-ref', N.y < 0 ? NEG : POS, s)); c.text(`y = ${fmt(N.y)}`, 2.9, -0.65, '--c-v');
        // the sum, built like a staircase
        const v = [...N.parts, state.b], cum = [0]; v.forEach((q) => cum.push(cum.at(-1) + q)); const hi = Math.max(...cum), lo = Math.min(...cum), f = 3 / Math.max(1, hi - lo), base = -1.6 - lo * f, x0 = 4.2; v.forEach((q, i) => { c.block([x0 + i * 0.5, 0, base + f * (cum[i] + q / 2)], 0.42, 0.4, Math.max(0.02, f * Math.abs(q)), q < 0 ? NEG : POS); c.text(['1', '2', '3', 'b'][i], x0 + i * 0.5, -2.05); }); c.block([x0 + 2.1, 0, base + f * N.z / 2], 0.42, 0.4, Math.max(0.02, f * Math.abs(N.z)), '--c-v'); c.text('z', x0 + 2.1, -2.05, '--c-v').tube([x0 - 0.3, 0, base], [x0 + 2.4, 0, base], 0.014, '--ink-dim'); c.end();
        const zz = samples(-6, 6, 241); plots.a.draw({ xlim: [-6, 6], cursor: zc, series: [{ x: zz, y: zz.map(A.f), color: '--c-F', label: 'output y vs sum z' }, { x: zz, y: zz.map(A.d), color: '--c-ref', dash: [5, 4], label: 'its slope' }] });
        hud.set('a', `z = ${N.parts.map((q) => num(q)).join(' + ').replaceAll('+ −', '− ')} ${state.b < 0 ? '−' : '+'} ${num(Math.abs(state.b))} = ${num(N.z)}, and y = ${A.label}(z) = ${fmt(N.y)}`); hud.set('b', state.act === 'step' ? 'Fires or not, nothing in between. There is no slope, so it cannot learn by small corrections.' : `Slope here ${fmt(N.slope)}: ${N.slope < 0.02 ? 'the output no longer reacts to small changes, so learning stalls' : 'if z grows a little, y grows this many times as much'}.`, N.slope < 0.02 && state.act !== 'step' ? 'bad' : '');
      },
      gates(S) {
        const w = [state.w1, state.w2], bad = plane(S, w, state.b), bs = samples(-3, 3, 241); plots.a.draw({ xlim: [-3, 3], ylim: [0, 4], cursor: state.b, series: [{ x: bs, y: bs.map((b) => INPUTS.filter((x, i) => neuron(x, w, b, 'step').y !== GATES[state.gate][i]).length), color: '--c-north', label: 'wrong corners vs bias b (same weights)' }] });
        hud.set('a', bad ? `${bad} corner${bad > 1 ? 's' : ''} on the wrong side (red glow)` : `All four right: this neuron is ${/^[aeiouAEIOU]/.test(state.gate) ? 'an' : 'a'} ${state.gate.toUpperCase()} gate`, bad ? 'bad' : 'good'); hud.set('b', state.gate === 'xor' ? 'The two yellow corners lie across from each other: no single straight line can keep them from the blue ones. It takes a second layer.' : 'It fires where w₁x₁ + w₂x₂ + b ≥ 0. The weights turn the line, the bias slides it.');
      },
      learn(S, t) {
        const key = `${state.gate},${state.eta}`; if (key !== hk) { hk = key; H = perceptron(state.gate, state.eta, STEPS); } const i = Math.min(STEPS - 1, Math.floor(t * RATE)), q = H[i], bad = plane(S, q.w, q.b, q.i), n = H.map((_, j) => j); plots.a.draw({ xlim: [0, STEPS - 1], ylim: [0, 4], cursor: i, series: [{ x: n, y: H.map((h) => h.errors), color: '--c-north', label: 'wrong corners vs examples seen' }] });
        hud.set('a', bad ? `Example ${i + 1}: ${q.wrong ? 'wrong, so the line moves' : 'this one is right, so nothing changes'}. ${bad} still wrong` : `Example ${i + 1}: all four right, and the line stays where it is`, bad ? '' : 'good'); hud.set('b', `w = (${num(q.w[0])}, ${num(q.w[1])}), b = ${num(q.b)}. After a mistake: w ← w + η·(wanted − given)·x. ${state.gate === 'xor' ? 'Mending one corner breaks another, for ever.' : 'If some line can do it, this rule finds one.'}`);
      },
    };
    return C.run(draw, { anatomy: 0, gates: 0, learn: STEPS / RATE }, { ambient: ['anatomy'] });
  },
};
