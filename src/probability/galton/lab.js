// Balls falling through rows of pegs pile up into a bell, and so do the sums of a few dice.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { binomialPmf, normalPdf, galton, dicePmf, diceSums, rng } from './model.js';
import { die, keep, pct, pile, scale } from '../scene.js';

const D = 17, MAXB = 1000, ZB = -2.25;

export default {
  id: 'probability', title: 'Probability', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { kind: 'galton', n: 10, p: 0.5, M: 500, k: 2, normal: true },
  cases: [
    { id: 'galton', label: 'Galton board', idea: 'At every peg a ball goes left or right by chance. Many different paths lead to the middle and only one to each edge, so the balls pile up into a bell.', plots: ['a'], set: {}, examples: [
      { id: 'few', label: '4 rows: a coarse binomial', set: { n: 4 } },
      { id: 'biased', label: 'Biased pegs: p = 0.7', set: { p: 0.7 } },
      { id: 'many', label: '24 rows: the normal curve', set: { n: 24, M: 1000 } },
      { id: 'fewballs', label: 'Only 50 balls: noisy', set: { M: 50 } },
    ] },
    { id: 'dice', label: 'Sum of dice', idea: 'Throw some dice and let their sum fall onto its place. One die: every number equally often. Several dice: the middle wins, because it can be made in more ways.', plots: ['a'], set: { kind: 'dice', M: 1000 }, examples: [
      { id: 'one', label: 'One die: flat', set: { k: 1 } },
      { id: 'three', label: 'Three dice: already a bell', set: { k: 3 } },
      { id: 'ten', label: 'Ten dice: normal', set: { k: 10 } },
    ] },
  ],
  controls: [
    { title: 'Experiment', items: [
      { id: 'n', label: 'Rows of pegs', unit: '', min: 1, max: 30, step: 1, show: (s) => s.kind === 'galton' },
      { id: 'p', label: 'P(bounce right)', unit: '', min: 0.05, max: 0.95, step: 0.01, show: (s) => s.kind === 'galton' },
      { id: 'k', label: 'Dice', unit: '', min: 1, max: 12, step: 1, show: (s) => s.kind === 'dice' },
      { id: 'M', label: 'Trials', unit: '', min: 10, max: MAXB, step: 1, log: true },
    ] },
  ],
  display: [{ title: 'Show', items: [{ id: 'normal', label: 'Normal curve', type: 'check', color: '--c-E' }] }],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); C.on('galton dice', (g) => ({ c: createCircuit(k, { parent: g, balls: 2600 }) }));
    // the first four one by one, then all the others faster and faster; `at` is the moment ball i starts
    const count = (t, M) => (t <= 0 ? 0 : t < 4 ? Math.min(M, t) : Math.min(M, 4 + (M - 4) * clamp((t - 4) / 8) ** 1.5)), at = (i, M) => (i < 4 ? i : 4 + 8 * ((i - 4) / (M - 4)) ** (2 / 3));
    // the pile with the exact chances and the bell curve on the same scale
    const result = (c, K, Pm, lo, shown, fly, h, from, mu, sd) => {
      const n = Pm.length, W = Math.min(11, 0.75 * n), x0 = -W / 2, w = W / n, every = Math.ceil(n / 14), M = K.length; const X = scale(c, x0, -x0, ZB, [lo - 0.5, lo + n - 0.5], { at: Pm.map((_, j) => lo + j).filter((_, j) => j % every === 0) }), r = pile(c, K, { x0, x1: -x0, z: ZB, h, range: [lo - 0.5, lo + n - 0.5], bins: n, shown, fly, from }), per = Math.max(1, Math.round(w / 2 / r)), H = M / per * 2 * r;
      Pm.forEach((p, j) => { const z = ZB + p * H; if (p * M > 0.3) c.tube([X(lo + j) - w * 0.45, -0.12, z], [X(lo + j) + w * 0.45, -0.12, z], 0.022, '--c-E'); }); if (state.normal) { const q = samples(lo - 0.5, lo + n - 0.5, 120), y = q.map((v) => ZB + H * normalPdf(v, mu, sd)); for (let j = 1; j < 120; j++) if (y[j] - ZB > 0.004) c.tube([X(q[j - 1]), -0.18, y[j - 1]], [X(q[j]), -0.18, y[j]], 0.018, '--c-v'); }
      const got = Pm.map(() => 0), m = Math.floor(shown); let s = 0, s2 = 0; for (let i = 0; i < m; i++) { got[K[i] - lo]++; s += K[i]; s2 += K[i] ** 2; } const xs = Pm.map((_, j) => lo + j); plots.a.draw({ xlim: [lo - 0.5, lo + n - 0.5], series: [{ x: xs, y: got.map((v) => 100 * v / (m || 1)), color: '--c-B', label: 'share of all trials (%) vs result: so far' }, { x: xs, y: Pm.map((p) => 100 * p), color: '--c-E', dash: [5, 4], label: 'exact' }] }); return { m, mean: s / (m || 1), sd: Math.sqrt(Math.max(0, s2 / (m || 1) - (s / (m || 1)) ** 2)), w };
    };
    const draw = {
      galton(S, t) {
        const n = Math.round(state.n), p = state.p, M = Math.round(state.M), B = once(`g${n},${p},${M}`, () => { const b = galton(n, p, M); return { b, K: b.map((q) => q.reduce((a, v) => a + v, 0)), P: binomialPmf(n, p) }; }), c = S.c, w = Math.min(11, 0.75 * (n + 1)) / (n + 1), top = 2.4, dz = Math.min(0.36, 2.35 / n), end = top - n * dz, RT = Math.min(0.2, 3 / n), out = count(t, M), down = count(t - n * RT, M), r = Math.min(0.1, w * 0.24, dz * 0.4), mu = n * p, sd = Math.sqrt(n * p * (1 - p)); c.begin();
        for (let j = 0; j < n; j++) for (let i = 0; i <= j; i++) c.ball([(i - j / 2) * w, 0, top - j * dz], Math.min(0.06, w * 0.14), '--c-ref'); const T = result(c, B.K, B.P, 0, down, Math.max(0.35, (out - down) * 0.25), Math.min(2, end - ZB - 0.35), end, mu, sd);
        for (let i = Math.floor(down); i < out && i < M; i++) { const f = (t - at(i, M)) / RT; if (f < 0 || f >= n) continue; const j = Math.floor(f), u = f - j; let a = 0; for (let q = 0; q < j; q++) a += B.b[i][q]; c.ball([(a - j / 2 + (B.b[i][j] - 0.5) * u) * w, -0.15, top - j * dz + r + 0.05 - dz * u + 0.25 * dz * Math.sin(Math.PI * u)], r, '--c-I'); } c.text(`right with chance ${pct(p)}`, 5.5, 2.4, '', 1).text('yellow: exact chances', 5.5, 2.05, '--c-E', 1).end();
        const best = Math.max(...B.P), jb = B.P.indexOf(best); hud.set('a', `${T.m} of ${M} balls down. Average place ${fmt(T.mean)} (expected ${fmt(mu)}), spread ${fmt(T.sd)} (expected ${fmt(sd)})`, T.m > 50 && Math.abs(T.mean - mu) < 3 * sd / Math.sqrt(T.m) ? 'good' : ''); hud.set('b', `Place ${jb} gets ${pct(best)} of the balls: ${p === 0.5 ? `${Math.round(best * 2 ** n).toLocaleString('en')} of the ${(2 ** n).toLocaleString('en')} paths end there` : `C(${n}, ${jb})·p^${jb}·(1 − p)^${n - jb}`}. Average n·p, spread √(n·p·(1 − p)). Green: the normal curve.`);
      },
      dice(S, t) {
        const m = Math.round(state.k), M = Math.round(state.M), B = once(`d${m},${M}`, () => ({ K: diceSums(m, M), P: dicePmf(m) })), f = count(t, M), i = Math.min(M - 1, Math.floor(f)), u = t < 4 ? f % 1 : 1, c = S.c, mu = 3.5 * m, sd = Math.sqrt(m * 35 / 12), faces = once(`f${m}`, () => { const r = rng(2); return Array.from({ length: 5 * m }, () => 1 + Math.floor(r() * 6)); }); c.begin(); const T = result(c, B.K, B.P, m, t < 4 ? i + clamp((u - 0.55) / 0.45) : f, t < 4 ? 1 : Math.max(2, f * 0.08), 2.9, 1.15, mu, sd), s = Math.min(0.62, 9 / m / 1.25);
        const j = Math.min(4, i), roll = u < 0.4; for (let q = 0; q < m; q++) die(c, (q - (m - 1) / 2) * s * 1.25, 1.75 + (roll ? 0.35 * Math.sin(Math.PI * u / 0.4) : 0), s, faces[j * m + q], '--c-F', roll ? (q % 2 ? 1 : -1) * Math.PI * 1.5 * u / 0.4 : 0); if (!roll && t < 4.9) c.text(`sum ${B.K[j]}`, 0, 2.4, '--c-B'); c.text('yellow: exact chances', 5.5, 2.4, '--c-E', 1).end();
        const best = Math.max(...B.P), jb = B.P.indexOf(best) + m; hud.set('a', `${T.m} of ${M} throws. Average ${fmt(T.mean)} (expected ${fmt(mu)}), spread ${fmt(T.sd)} (expected ${fmt(sd)})`, T.m > 50 && Math.abs(T.mean - mu) < 3 * sd / Math.sqrt(T.m) ? 'good' : ''); hud.set('b', m === 1 ? 'With one die nothing favours the middle: the pile is flat, and the green normal curve does not fit.' : m < 5 ? `A sum of ${jb} can be made in ${Math.round(best * 6 ** m)} of ${6 ** m} ways, a sum of ${m} in only one. Green: the normal curve.` : `A sum of ${jb} is the most common, a sum of ${m} needs all ones: 1 in ${(6 ** m).toLocaleString('en')}. The green normal curve already fits well.`);
      },
    };
    return C.run(draw, { galton: D, dice: D });
  },
};
