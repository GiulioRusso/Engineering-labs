// The widest street between two crowds, held in place by the few points that touch it; and the kernel trick: lift the
// points onto a hill, and a flat cut separates what no line could.
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { createSurface } from '../../lib/viz/surface.js';
import { blobs, rings, linearSVM, score, margin, kernelSVM, kscore, accuracy } from './model.js';
import { CLS, keep } from '../scene.js';

const R = 2.8, CS = samples(-2, 2, 25), GS = samples(-2, 2, 17), TEST = rings({ seed: 9 }), U = 1.25, H = 0.75;

export default {
  id: 'svm', title: 'Support vector machines', size: 6, plain: true, cam: 'flat', cameras: { ...KITCAMS, hill: { pos: [4.5, -11.5, 7.5], target: [0, 0, 0] } }, duration: 0,
  defaults: { C: 100, outlier: false, gamma: 1, Ck: 10 },
  cases: [
    { id: 'margin', label: 'Maximum margin', controls: ['C', 'outlier'], idea: 'Many lines can part the two crowds. Take the one with the widest empty street. Only the few points at the kerb hold it in place; all the others could go home.', plots: ['a'], set: { C: 100, outlier: false }, examples: [
      { id: 'soft', label: 'Small C: a wider, softer street', set: { C: 0.05 } },
      { id: 'outlier', label: 'An outlier squeezes a hard margin', set: { outlier: true } },
      { id: 'outlier-soft', label: '… a soft margin ignores it', set: { outlier: true, C: 0.5 } },
    ] },
    { id: 'kernel', label: 'The kernel trick', controls: ['gamma', 'Ck'], idea: 'No straight line can cut a disc out of a ring. So lift every point by how close it is to the yellow ones: now a flat cut at height zero does it.', cam: 'hill', plots: ['a'], set: { gamma: 1, Ck: 10 }, examples: [
      { id: 'smooth', label: 'γ = 0.01: too smooth', set: { gamma: 0.01 } },
      { id: 'best', label: 'γ = 0.3: few support vectors', set: { gamma: 0.3 } },
      { id: 'islands', label: 'γ = 100: islands round every point', set: { gamma: 100 } },
    ] },
  ],
  controls: [
    { title: 'Linear SVM', show: (s) => s.case === 'margin', items: [
      { id: 'C', label: 'C (cost of violations)', unit: '', min: 0.01, max: 100, log: true }, { id: 'outlier', label: 'Add an outlier', type: 'check' },
    ] },
    { title: 'RBF kernel SVM', show: (s) => s.case === 'kernel', items: [
      { id: 'gamma', label: 'γ (1 / reach²)', unit: '', min: 0.01, max: 100, log: true }, { id: 'Ck', label: 'C', unit: '', min: 0.1, max: 100, log: true },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots, scene } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); let sk = '';
    const hill = createSurface(scene, { nx: 80, ny: 80, x: [-R * U, R * U], y: [-R * U, R * U], opacity: 0.8 });
    C.on('margin', (g) => ({ c: createCircuit(k, { parent: g }), p: createPlate(k, { parent: g, id: 'ps' }) })); C.on('kernel', (g) => ({ c: createCircuit(k, { parent: g }), cut: k.box({ parent: g, color: '--ink', opacity: 0.14 }) }));
    const draw = {
      margin(S) {
        const P = blobs({ outlier: state.outlier }), m = once(`m${state.outlier}${state.C}`, () => linearSVM(P, state.C)), c = S.c, W = margin(m), sv = m.alpha.map((a) => a > 1e-6), f = P.map(([x, y, s]) => s * score(m, x, y)), [a, b] = m.w; S.p.set(-1.2, 0, 5.4, 5.4, [-R, R], [-R, R]).paint(`${state.outlier}${state.C}`, (x, y) => 0.5 + 0.5 * clamp(score(m, x, y), -1, 1), CLS[0], CLS[1], 0.4); c.begin(); const at = (l) => (Math.abs(b) > Math.abs(a) ? [[-R, R], [-R, R].map((x) => (l - m.b - a * x) / b)] : [[-R, R].map((y) => (l - m.b - b * y) / a), [-R, R]]); S.p.line(c, ...at(0), '--c-v', 0.06, 0.05); for (const l of [-1, 1]) S.p.line(c, ...at(l), '--ink-dim', 0.022, 0.05);
        P.forEach((p, i) => { if (sv[i]) c.halo([S.p.X(p[0]), 0.2, S.p.Z(p[1])], 0.36, '--c-north'); c.ball([S.p.X(p[0]), 0, S.p.Z(p[1])], sv[i] ? 0.15 : 0.1, CLS[p[2] > 0 ? 1 : 0]); }); const n = Math.hypot(a, b), q = [-m.b * a / n / n, -m.b * b / n / n], e = [-1, 1].map((s) => [q[0] + s * a / n / n, q[1] + s * b / n / n]); S.p.line(c, e.map((v) => v[0]), e.map((v) => v[1]), '--accent', 0.04, -0.1); const inn = f.filter((v) => v < 1 - 1e-3).length, bad = f.filter((v) => v < 0).length;
        c.text(`street: ${fmt(W)} wide`, 2.1, 1.4, '--accent', 0).text(`${sv.filter(Boolean).length} points hold it (red glow)`, 2.1, 0.8, '--c-north', 0).text(`${inn} inside the street`, 2.1, 0.2, '', 0).text(`${bad} on the wrong side`, 2.1, -0.4, '', 0).end(); const cv = once(`cv${state.outlier}`, () => CS.map((l) => margin(linearSVM(P, 10 ** l, 3000)))); plots.a.draw({ xlim: [-2, 2], cursor: Math.log10(state.C), series: [{ x: CS, y: cv, color: '--accent', label: 'width of the street vs log₁₀ of C' }] });
        hud.set('a', bad ? `A street ${fmt(W)} wide, with ${bad} point${bad > 1 ? 's' : ''} given up` : `A street ${fmt(W)} wide, and every point on its own side`, W > 0.8 ? 'good' : 'bad'); hud.set('b', `Width = 2/|w|. C = ${fmt(state.C)} is the price of a point inside the street: ${state.C > 10 ? 'high, so none is allowed, whatever it costs in width' : 'low, so a wide street matters more than a few points'}.`);
      },
      kernel(S) {
        const P = rings(), g = state.gamma, m = once(`k${g},${state.Ck}`, () => kernelSVM(P, state.Ck, g)), c = S.c, F = (x, y) => clamp(kscore(m, x, y), -2.2, 2.2), key = `${g},${state.Ck}`; if (key !== sk) { sk = key; hill.set((x, y) => F(x / U, y / U), { zScale: H, color: (x, y, v) => 0.5 + v / 4.4 }); } S.cut.set(-R * U, R * U, -R * U, R * U, -0.006, 0.006); c.begin(); P.forEach(([x, y, s], i) => { const z = F(x, y) * H; if (Math.hypot(x, y) < 3) c.ball([x * U, y * U, z + 0.06], m.alpha[i] > 1e-6 ? 0.1 : 0.065, CLS[s > 0 ? 1 : 0]); }); c.end();
        k.say('cut', 'the cut: height 0', R * U + 0.1, -R * U, 0, '', 0); const cv = once(`gc${state.Ck}`, () => GS.map((l) => { const q = kernelSVM(P, state.Ck, 10 ** l, 80); return [P, TEST].map((T) => 100 * accuracy(T, (x, y) => kscore(q, x, y))); })); plots.a.draw({ xlim: [-2, 2], ylim: [60, 101], cursor: Math.log10(g), series: [{ x: GS, y: cv.map((q) => q[1]), color: '--c-I', label: 'right answers (%) vs log₁₀ of γ: new points' }, { x: GS, y: cv.map((q) => q[0]), color: '--c-ref', label: 'known points' }] });
        const tr = 100 * accuracy(P, (x, y) => kscore(m, x, y)), te = 100 * accuracy(TEST, (x, y) => kscore(m, x, y)), n = m.alpha.filter((a) => a > 1e-6).length; hud.set('a', `${fmt(te)} % of new points right, ${fmt(tr)} % of the known ones. ${n} of 120 points shape the hill (the larger balls)`, te > 97 ? 'good' : te < 90 ? 'bad' : ''); hud.set('b', `Height = Σ αᵢ·yᵢ·e^(−γ·distance²), plus a constant. γ = ${fmt(g)}: ${g < 0.02 ? 'each point reaches so far that the hill is almost flat' : g > 20 ? 'each point lifts only its own spot: a needle on every point, learnt by heart' : 'a smooth hill over the disc'}.`);
      },
    };
    const run = C.run(draw, { margin: 0, kernel: 0 }), ch = run.changed, th = run.theme; run.changed = (id) => { hill.mesh.visible = state.case === 'kernel'; ch(id); }; run.theme = () => { sk = ''; th(); }; return run;
  },
};
