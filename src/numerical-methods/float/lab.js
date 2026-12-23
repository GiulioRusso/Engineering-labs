// A computer measures with a ruler that has only so many marks: a small difference falls between two marks and is lost, and
// a sum stops growing when what is added is smaller than half a mark.
import { createKit, KITCAMS, clamp, fmt, mix, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { EPS32, EPS64, EXPR, relErr, sums, ulp } from './model.js';
import { digitTiles, digits, keep, lin, sci } from '../scene.js';

const D = 8, f32 = Math.fround, count = (n) => (n < 1e4 ? String(Math.round(n)) : sci(n));
// a − b for each formula: the two numbers, the true difference, and the distance between two marks there
const DIFF = {
  cos: (x) => ({ a: 'cos x', b: '1', got: 1 - Math.cos(x), d: 2 * Math.sin(x / 2) ** 2, gap: EPS64 / 2 }),
  sqrt: (x) => ({ a: '√(x² + 1)', b: 'x', got: Math.sqrt(x * x + 1) - x, d: 1 / (Math.sqrt(x * x + 1) + x), gap: ulp(x) }),
  quad: (b) => { const r = Math.sqrt(b * b - 4); return { a: '√(b² − 4)', b: 'b', got: b - r, d: 4 / (b + r), gap: ulp(r) }; },
};

export default {
  id: 'float', title: 'Floating point', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { expr: 'cos', lx: -6, ln: 5 },
  cases: [
    { id: 'cancel', label: 'Cancellation', idea: 'A computer keeps about 16 digits, like a ruler with marks. Subtract two numbers that are almost equal, and all that is left is a few marks, or none.', plots: ['a'], set: {}, examples: [
      { id: 'tiny', label: 'x = 10⁻⁸: the naive answer is 0', controls: ['lx'], set: { expr: 'cos', lx: -8 } },
      { id: 'sqrt', label: '√(x² + 1) − x at x = 10⁸', controls: ['lx'], set: { expr: 'sqrt', lx: 8 } },
      { id: 'quad', label: 'The quadratic formula fails', controls: ['lx'], set: { expr: 'quad', lx: 6 } },
    ] },
    { id: 'sum', label: 'Summation order', idea: 'Add ever smaller pieces to a big sum. Once a piece is shorter than half the distance between two marks, the sum does not move any more.', plots: ['a'], set: {}, examples: [
      { id: 'small', label: '1000 terms: all agree', controls: ['ln'], set: { ln: 3 } },
      { id: 'big', label: '10⁶ terms: forward has stalled', controls: ['ln'], set: { ln: 6 } },
    ] },
  ],
  controls: [
    { title: 'Formula', show: (s) => s.case === 'cancel', items: [
      { id: 'expr', label: 'Compute', type: 'select', options: Object.entries(EXPR).map(([k, v]) => [k, v.label]) },
      { id: 'lx', label: 'log₁₀ of the input', unit: '', min: -9, max: 9, step: 0.05 },
    ] },
    { title: 'Σ 1/k² in float32', show: (s) => s.case === 'sum', items: [{ id: 'ln', label: 'log₁₀ of the number of terms', unit: '', min: 1, max: 7, step: 0.05 }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); C.on('cancel sum', (g) => ({ c: createCircuit(k, { parent: g, blocks: 120 }) }));
    const run = once('run', () => { let s = f32(0); const at = new Float32Array(1e7 / 10 + 1); for (let q = 1; q < at.length; q++) { s = f32(s + f32(1 / (q * q))); at[q] = s; } return at; });
    const draw = {
      cancel(S, t) {
        const E = EXPR[state.expr], [l0, l1] = E.range, lx = clamp(state.lx, l0, l1), x = 10 ** lx, q = DIFF[state.expr](x), c = S.c, m = q.d / q.gap, z = 1.35, few = m < 9, span = few ? Math.max(2, Math.ceil(m) + 1) : 1, x0 = -4.4, W = 8.8, X = (v) => x0 + W * v / span; c.begin();
        const u = (t % D) / D, e = smooth((u - 0.2) / 0.2), full = few ? m : 0.8, land = few ? q.got / q.gap : 0.8; c.tube([x0, 0, z], [x0 + W, 0, z], 0.03, '--c-ref'); const n = few ? span : 160; for (let i = 0; i <= n; i++) { const px = x0 + W * i / n; c.tube([px, 0, z - (few ? 0.3 : 0.16)], [px, 0, z + (few ? 0.3 : 0.16)], few ? 0.028 : 0.012, '--c-ref'); }
        c.text(q.b, x0 - 0.3, z, '--c-B', 1).text(`true place of ${q.a}`, X(full), z + 1.05, '--c-v'); c.ball([x0, -0.1, z], 0.16, '--c-B'); c.tube([X(full), -0.1, z + 0.75], [X(full), -0.1, z + 0.05], 0.022, '--c-v'); c.ball([X(mix(full, land, e)), -0.2, z + 0.42 * (1 - e)], 0.16, '--c-I'); if (e >= 1) c.text(few ? `rounded: ${Math.round(land)} mark${Math.round(land) === 1 ? '' : 's'} away` : `rounded: about ${count(m)} marks away`, X(land), z - 0.55, '--c-I');
        c.text(few ? `one mark = ${sci(q.gap)}; the true distance is ${fmt(m, 2)} of a mark` : 'the marks are far too close together to be drawn', 0, z - 0.95); const dn = Math.floor(digits(relErr(E, x))), a = E.naive(x), b = E.stable(x); c.text('formula as written', -5.7, -0.35, '--c-I', 0); digitTiles(c, a, Math.min(16, dn), -5.7, -0.85); c.text('same thing without the subtraction', -5.7, -1.6, '--c-v', 0); digitTiles(c, b, 16, -5.7, -2.1); c.end();
        const ls = samples(l0, l1, 400); plots.a.draw({ xlim: [l0, l1], ylim: [0, 17], cursor: lx, series: [{ x: ls, y: ls.map((v) => digits(relErr(E, 10 ** v))), color: '--c-I', label: `right digits vs log₁₀ ${E.x}` }] }); hud.set('a', `${E.label.split(' near')[0].split(' for')[0]} at ${E.x} = ${sci(x)}: ${dn >= 16 ? 'all' : dn} of 16 digits ${dn === 1 ? 'is' : 'are'} right`, dn < 8 ? 'bad' : 'good'); hud.set('b', `${q.a} and ${q.b} agree in their first digits; the subtraction throws those away and keeps the rounding. The cure is algebra: ${{ cos: '1 − cos x = 2·sin²(x/2)', sqrt: '√(x² + 1) − x = 1/(√(x² + 1) + x)', quad: 'small root = −2/(b + √(b² − 4))' }[state.expr]}.`);
      },
      sum(S, t) {
        const n = Math.round(10 ** state.ln), c = S.c, z = 1.2, l = clamp(t / (D - 1.5)) * Math.log10(n), q = Math.max(1, Math.round(10 ** l)), r = Math.floor(q), at = run[Math.min(r, run.length - 1)] || 0, g = 2 ** (Math.floor(Math.log2(at || 1)) - 23), piece = 1 / (r * r) / g, x0 = -4.8, W = 9.6, M = 8, X = (v) => x0 + W * (v + 1) / (M + 2), hop = smooth(((t * 1.6) % 1) / 0.6), jump = Math.round(piece); c.begin(); c.tube([x0, 0, z], [x0 + W, 0, z], 0.03, '--c-ref'); for (let i = 0; i <= M + 2; i++) c.tube([X(i - 1), 0, z - 0.28], [X(i - 1), 0, z + 0.28], 0.028, '--c-ref');
        const L = Math.min(M, piece); c.tube([X(0), -0.1, z + 0.6], [X(L), -0.1, z + 0.6], 0.06, piece < 0.5 ? '--c-north' : '--c-v'); c.text(`piece number ${count(r)}: ${piece > M ? `${count(piece)} marks long, off the picture` : `${sci(piece)} of a mark`}`, X(0), z + 0.95, piece < 0.5 ? '--c-north' : '--c-v', 0); c.ball([X(Math.min(M + 0.9, jump) * hop), -0.2, z + (jump ? 0.35 * Math.sin(Math.PI * hop) : 0)], 0.18, '--c-I'); c.text(piece < 0.5 ? 'the sum stays where it is' : 'the sum so far', X(0), z - 0.55, piece < 0.5 ? '--c-north' : '--c-I').text(`one mark = ${sci(g)}`, x0 + W, z - 0.55, '', 1);
        const s = once(`s${n}`, () => sums(n)), right = (v) => Math.min(9, Math.floor(digits(Math.abs(v - s.exact) / s.exact))); [['large pieces first', s.forward, '--c-I'], ['small pieces first', s.backward, '--c-B'], ['remember what was lost (Kahan)', s.kahan, '--c-v']].forEach(([name, v, col], i) => { const Z = -0.45 - i * 0.78; c.text(name, -0.4, Z, col, 1); digitTiles(c, v, right(v), 0, Z, { n: 9 }); }); c.end();
        const A = once('A', () => { const ls = lin(1, 7, 49); return { ls, S: ls.map((v) => sums(Math.round(10 ** v))) }; }), E = (w) => A.S.map((v) => Math.min(9, digits(Math.abs(v[w] - v.exact) / v.exact))); plots.a.draw({ xlim: [1, 7], ylim: [0, 9.5], cursor: state.ln, series: [['forward', '--c-I', 'right digits vs log₁₀ of the number of pieces: large first'], ['backward', '--c-B', 'small first'], ['kahan', '--c-v', 'Kahan']].map(([w, col, label]) => ({ x: A.ls, y: E(w), color: col, label })) });
        const stall = 4096; hud.set('a', `1 + 1/4 + 1/9 + … with ${count(n)} pieces: ${n > stall ? `after piece ${stall} nothing counts any more` : 'every piece still counts'}`, n > stall ? 'bad' : 'good'); hud.set('b', `These are 32-bit numbers, with about 7 digits: near 1.64 the marks are ${sci(EPS32)} apart. Start with the small pieces and they can grow together before they meet the big ones.`);
      },
    };
    return C.run(draw, { cancel: D, sum: D });
  },
};
