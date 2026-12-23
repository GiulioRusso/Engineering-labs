// Where the famous distributions come from, a test given to a thousand people, averages that pile up into a bell, walkers
// who spread out along a street, and darts that find π.
import { createKit, KITCAMS, clamp, fmt, mix, samples, smooth, sway } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { rng, gauss } from '../../lib/random.js';
import { DIST, bayes, sampleMeans, walks, monteCarloPi } from './model.js';
import { createColumns } from '../../physics/scene.js';
import { area, keep, lin, pct, pile, scale, tick } from '../scene.js';

const D = 14, PIN = 1500;

export default {
  id: 'statistics', title: 'Statistics', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { dist: 'normal', p1: 0, p2: 1, lo: -1, hi: 1, prev: 0.01, se: 0.99, sp: 0.95, n: 4, steps: 100, nw: 30, pw: 0.5 },
  cases: [
    { id: 'dist', label: 'Distributions', idea: 'Every distribution has a story that produces it. Play the story many times, let each result fall on its place, and the shape appears.', plots: ['a'], set: {}, examples: [
      { id: 'two', label: 'Normal: 95 % within 2σ', controls: ['lo', 'hi'], set: { dist: 'normal', p1: 0, p2: 1, lo: -2, hi: 2 } },
      { id: 'exp', label: 'Exponential: waiting times', controls: ['p1', 'hi'], set: { dist: 'exponential', p1: 0.5, lo: 0, hi: 2 } },
      { id: 'poisson', label: 'Poisson λ = 4', controls: ['p1'], set: { dist: 'poisson', p1: 4, lo: 2, hi: 6 } },
      { id: 'binom', label: 'Binomial n = 20, p = 0.3', controls: ['p2'], set: { dist: 'binomial', p1: 20, p2: 0.3, lo: 4, hi: 8 } },
    ] },
    { id: 'bayes', label: "Bayes' theorem", idea: 'Test a thousand people for a rare illness and call out everyone with a positive result. Most of them are healthy.', plots: ['a'], set: {}, examples: [
      { id: 'common', label: 'Common disease: 20 %', controls: ['prev'], set: { prev: 0.2 } },
      { id: 'better', label: 'Better specificity: 99.9 %', controls: ['sp'], set: { sp: 0.999 } },
    ] },
    { id: 'clt', label: 'Sample means', idea: 'Take a few numbers, however oddly spread, and let only their average fall. The averages pile up into a bell, narrower the more numbers you take.', plots: ['a'], set: {}, examples: [
      { id: 'one', label: 'n = 1: the skewed parent', controls: ['n'], set: { n: 1 } },
      { id: 'big', label: 'n = 50: narrow and normal', controls: ['n'], set: { n: 50 } },
    ] },
    { id: 'walk', label: 'Random walk', idea: 'Thirty walkers toss a coin at every step: left or right. Four times as many steps carry them only twice as far.', plots: ['a'], set: {}, examples: [
      { id: 'long', label: '400 steps: twice as far, not four', controls: ['steps'], set: { steps: 400 } },
      { id: 'drift', label: 'Biased coin: drift', controls: ['pw'], set: { pw: 0.6 } },
    ] },
    { id: 'pi', label: 'Monte Carlo π', idea: 'Throw darts blindly at a square. The share that lands inside the quarter circle tells you π.', plots: ['a'], set: {}, examples: [] },
  ],
  controls: [
    { title: 'Distribution', show: (s) => s.case === 'dist', items: [
      { id: 'dist', label: 'Family', type: 'select', options: Object.entries(DIST).map(([k, v]) => [k, v.label]) },
      { id: 'p1', label: 'μ / a / λ / n', unit: '', min: -3, max: 30, step: 0.1 }, { id: 'p2', label: 'σ / b / p', unit: '', min: 0.05, max: 5, step: 0.01, show: (s) => ['normal', 'uniform', 'binomial'].includes(s.dist) },
      { id: 'lo', label: 'From', unit: '', min: -5, max: 30, step: 0.1 }, { id: 'hi', label: 'To', unit: '', min: -5, max: 30, step: 0.1 },
    ] },
    { title: 'Test', show: (s) => s.case === 'bayes', items: [
      { id: 'prev', label: 'Prevalence (who is ill)', unit: '', min: 0.001, max: 0.5, log: true },
      { id: 'se', label: 'Sensitivity P(+ | ill)', unit: '', min: 0.5, max: 0.999, step: 0.001 }, { id: 'sp', label: 'Specificity P(− | healthy)', unit: '', min: 0.5, max: 0.999, step: 0.001 },
    ] },
    { title: 'Sampling', show: (s) => s.case === 'clt', items: [{ id: 'n', label: 'Sample size n', unit: '', min: 1, max: 100, step: 1 }] },
    { title: 'Walk', show: (s) => s.case === 'walk', items: [{ id: 'steps', label: 'Steps', unit: '', min: 10, max: 400, step: 10 }, { id: 'pw', label: 'P(step right)', unit: '', min: 0.3, max: 0.7, step: 0.01 }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); C.on('dist bayes clt walk', (g) => ({ c: createCircuit(k, { parent: g, balls: 1700, blocks: 300 }), p: createPlate(k, { parent: g, id: 'pl' }) })); C.on('pi', (g) => ({ c: createCircuit(k, { parent: g, balls: 1700, blocks: 300 }), p: createPlate(k, { parent: g, id: 'pl' }), n: createColumns(k, { parent: g, id: 'nn', n: 2 }) }));
    const par = () => { const f = state.dist; return [f === 'binomial' ? Math.round(clamp(state.p1, 1, 30)) : f === 'normal' || f === 'uniform' ? state.p1 : Math.max(0.05, state.p1), f === 'binomial' ? clamp(state.p2) : f === 'uniform' ? Math.max(state.p1 + 0.1, state.p2) : state.p2]; };
    const draw = {
      dist(S, t) {
        const F = DIST[state.dist], [a, b] = par(), m = F.mean(a, b), s = F.sd(a, b), x0 = F.cont ? (state.dist === 'exponential' ? 0 : m - 3.6 * s) : -0.5, x1 = F.cont ? m + (state.dist === 'exponential' ? 5 : 3.6) * s : Math.ceil(Math.max(9, m + 4 * s)) + 0.5, lo = Math.min(state.lo, state.hi), hi = Math.max(state.lo, state.hi), M = 400, c = S.c, P = S.p, inR = (v) => v >= lo && v <= hi;
        const key = `${state.dist},${a},${b}`, V = once(key, () => { const r = rng(8); return Array.from({ length: M }, () => { const u = r(); if (F.cont) { let l = m - 9 * s, h = m + 30 * s; for (let i = 0; i < 50; i++) { const q = (l + h) / 2; if (F.cdf(q, a, b) < u) l = q; else h = q; } return (l + h) / 2; } let q = 0; while (F.cdf(q, a, b) < u && q < 200) q++; return q; }); }), f = 6 * Math.min(1, t / 6) + (t > 6 ? (M - 6) * clamp((t - 6) / (D - 8)) ** 1.5 : 0), now = Math.min(M - 1, Math.floor(f)), u = t < 6 ? f % 1 : 1, v = V[now], bins = F.cont ? 36 : Math.round(x1 - x0);
        const top = Math.max(...samples(x0, x1, 200).map((q) => F.pdf(F.cont ? q : Math.round(q), a, b))) * 1.12; P.set(0, -0.75, 11, 3, [x0, x1], [0, top]).paint('', null); c.begin(); const X = (q) => P.X(clamp(q, x0, x1));
        if (F.cont) { area(c, P, (q) => F.pdf(q, a, b), Math.max(x0, lo), Math.min(x1, hi), c.blend('--panel', '--c-v', 0.4), 80, 0.25); const xs = samples(x0, x1, 200); P.line(c, xs, xs.map((q) => F.pdf(q, a, b)), '--c-E', 0.035, 0.15); } else for (let q = 0; q < x1; q++) { const h = P.Z(F.pdf(q, a, b)) - P.Z(0), w = 11 / bins; c.block([P.X(q), 0.25, P.Z(0) + h / 2], w * 0.9, 0.15, Math.max(0.01, h), inR(q) ? c.blend('--panel', '--c-v', 0.4) : c.blend('--panel', '--c-ref', 0.35)); }
        // the balls together cover the same area as the curve
        pileTo(c, P, V, { bins, x0, x1, shown: f, h: 3 / top / ((x1 - x0) / bins) / M, inR }); scale(c, -5.5, 5.5, -2.27, [x0, x1], F.cont ? { n: 7, f: (v) => fmt(v, 2) } : { at: lin(0, Math.floor(x1), Math.min(12, Math.floor(x1) + 1)).map(Math.round) });
        story(c, state.dist, a, b, v, u, x0, x1, X, now); c.end(); const Pr = F.cont ? F.cdf(hi, a, b) - F.cdf(lo, a, b) : F.cdf(hi, a, b) - F.cdf(Math.ceil(lo) - 1, a, b), xs = samples(x0, x1, 300); plots.a.draw({ xlim: [x0, x1], ylim: [0, 1], series: [{ x: xs, y: xs.map((q) => F.cdf(q, a, b)), color: '--c-E', label: 'chance of a result up to here vs value' }], markers: [lo, hi].map((q) => ({ x: clamp(q, x0, x1), y: F.cdf(q, a, b), color: '--c-v', r: 5 })) });
        const got = V.slice(0, now + 1).filter(inR).length; hud.set('a', `Between ${fmt(lo)} and ${fmt(hi)}: chance ${pct(Pr)}. Here ${got} of ${now + 1} results`, 'good'); hud.set('b', `Average ${fmt(m)}, standard deviation ${fmt(s)}. ${{ normal: 'Many small independent pushes add up to a bell curve.', uniform: 'A pointer that stops anywhere: every place is equally likely.', exponential: 'The waiting time for something that can happen at any moment, like the next bus of a careless company.', poisson: `How many rare things happen in one hour, when ${fmt(a)} are usual.`, binomial: `How many of ${a} tries succeed, each with chance ${fmt(b)}.` }[state.dist]}`);
      },
      bayes(S, t) {
        S.p.show(false); const N = 1000, ill = Math.round(N * state.prev), tp = Math.round(ill * state.se), fp = Math.round((N - ill) * (1 - state.sp)), c = S.c, e = sway(t / D, 0.15, 0.2), s = 0.165, n = tp + fp, cols = Math.max(4, Math.ceil(Math.sqrt(n * 1.1))), q = Math.min(0.24, 3.9 / cols, 3.9 / Math.ceil(n / cols)); c.begin(); const perm = once('perm', () => { const r = rng(3), p = Array.from({ length: N }, (_, i) => i); for (let i = N - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p; });
        for (let i = 0; i < N; i++) { const g = i < tp ? 0 : i < ill ? 1 : i < ill + fp ? 2 : 3, at = perm[i], a = [-5.8 + (at % 40) * s, 2 - Math.floor(at / 40) * s]; let p = a; if (g === 0 || g === 2) { const j = g ? tp + i - ill : i, b = [1.9 + (j % cols) * q, 1.9 - Math.floor(j / cols) * q]; p = [mix(a[0], b[0], e), mix(a[1], b[1], e)]; } c.ball([p[0], g === 3 ? 0 : -0.2, p[1]], g === 3 ? 0.055 : mix(0.075, Math.min(0.1, q * 0.45), e), ['--c-north', '--c-I', '--c-E', '--c-ref'][g]); }
        c.text('everybody', -2.6, 2.35); c.text(e > 0.9 ? 'positive result' : '', 1.9, 2.35, '', 0); [['ill, found', tp, '--c-north'], ['ill, missed', ill - tp, '--c-I'], ['false alarm', fp, '--c-E'], ['healthy, clear', N - ill - fp, '--c-ref']].forEach(([m, v, col], i) => { const x = -5.6 + i * 2.9; c.ball([x, 0, -2.45], 0.1, col); c.text(`${m}: ${v}`, x + 0.2, -2.45, '', 0); }); c.end();
        const pp = bayes(state.prev, state.se, state.sp), l = samples(-3, -0.3, 120); plots.a.draw({ xlim: [-3, -0.3], ylim: [0, 1], cursor: Math.log10(state.prev), series: [{ x: l, y: l.map((v) => bayes(10 ** v, state.se, state.sp)), color: '--c-north', label: 'chance to be ill after a positive test vs log₁₀ of the share of ill people' }] }); hud.set('a', `${n} people test positive, only ${tp} of them are ill: ${pct(pp)}`, pp < 0.5 ? 'bad' : 'good'); hud.set('b', `The test finds ${pct(state.se)} of the ill and clears ${pct(state.sp, 4)} of the healthy. But ${N - ill} are healthy, so a small part of them outnumbers the ill. P(ill | +) = P(+ | ill)·P(ill)/P(+).`);
      },
      clt(S, t) {
        const n = Math.round(state.n), M = 500, V = once(`v${n}`, () => sampleMeans(n, M, 7)), c = S.c, P = S.p, s = 1 / Math.sqrt(n), slow = 5, f = t < 7 ? t / 7 * slow : slow + (M - slow) * clamp((t - 7) / (D - 9)) ** 1.5, i = Math.min(M - 1, Math.floor(f)), u = t < 7 ? f % 1 : 1, X0 = 0, X1 = 5, zoom = [0, 5]; P.set(0, -1.05, 11, 2.5, zoom, [0, 1], {}); P.show(false); c.begin();
        // the numbers of one sample, made again with the same generator as the averages
        const all = once(`d${n}`, () => { const r = rng(7); return Array.from({ length: 6 }, () => Array.from({ length: n }, () => -Math.log(1 - r()))); }), X = scale(c, -5.5, 5.5, 1.1, [X0, X1], { n: 6, dz: 0.24 }); const xs = samples(0, 5, 80); for (let j = 1; j < 80; j++) c.tube([X(xs[j - 1]), 0.2, 1.1 + 1.3 * Math.exp(-xs[j - 1])], [X(xs[j]), 0.2, 1.1 + 1.3 * Math.exp(-xs[j])], 0.025, '--c-ref'); c.text('one number: small ones are common, large ones rare', 1.4, 2.3); const d = all[Math.min(5, i)], e = smooth(clamp((u - 0.35) / 0.25)); if (t < 7) d.forEach((v) => { if (v < 5) c.ball([mix(X(v), X(V[i]), e), -0.1, 1.24], n > 20 ? 0.07 : 0.11, '--c-I'); });
        const Y = scale(c, -5.5, 5.5, -2.25, [X0, X1], { n: 6, name: '' }), bins = n > 20 ? 110 : 55, w = 11 / bins, bell = (x) => Math.exp(-((x - 1) ** 2) / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI)); const r = pile(c, V, { x0: -5.5, x1: 5.5, z: -2.25, h: 2.5, range: [X0, X1], bins, shown: t < 7 ? i + clamp((u - 0.6) / 0.4) * 1.2 : f, fly: t < 7 ? 1.2 : 12, from: 1.1 });
        if (t < 7 && u > 0.6) c.text(`average ${fmt(V[i])}`, X(V[i]) + 0.25, 0.55, '--c-B', 0); const per = Math.max(1, Math.round(w / 2 / r)), H = M * 5 / bins / per * 2 * r; for (let j = 1; j < 160; j++) { const a = (j - 1) / 32, b = j / 32; if (bell(a) * H < 3 && Math.max(bell(a), bell(b)) > 0.002) c.tube([Y(a), 0.2, -2.25 + H * bell(a)], [Y(b), 0.2, -2.25 + H * bell(b)], 0.022, '--c-E'); } c.text(`averages of ${n}`, 3.6, -0.6, '--c-B').end();
        const ns = samples(1, 100, 100); plots.a.draw({ xlim: [1, 100], cursor: n, series: [{ x: ns, y: ns.map((v) => 1 / Math.sqrt(v)), color: '--c-B', label: 'spread of the averages vs how many numbers in each' }] }); const mm = V.reduce((a, b) => a + b, 0) / M, sd = Math.sqrt(V.reduce((a, b) => a + (b - mm) ** 2, 0) / M); hud.set('a', `Averages of ${n}: centre ${fmt(mm)}, spread ${fmt(sd)}; expected σ/√n = 1/√${n} = ${fmt(s)}`, 'good'); hud.set('b', `Single numbers have average 1 and σ = 1, and look nothing like a bell (yellow curve: the bell). ${n < 5 ? 'With few numbers the pile still leans.' : 'The more numbers, the better the bell fits: this is the central limit theorem.'}`);
      },
      walk(S, t) {
        S.p.show(false); const N = state.steps, W = once(`w${N}${state.pw}`, () => walks(state.nw, N, state.pw, 5)), E = once(`e${N}${state.pw}`, () => walks(1000, N, state.pw, 11).map((w) => w[N])), d = 2 * state.pw - 1, f = Math.min(N - 0.001, clamp(t / (D - 3)) * N), i = Math.floor(f), c = S.c, R = Math.max(60, Math.abs(d) * N + 3 * Math.sqrt(N)), s = Math.sqrt(4 * state.pw * (1 - state.pw)); c.begin(); const X = scale(c, -5.6, 5.6, -0.05, [-R, R], { n: 9 }), z = (j) => 2.45 - j * 0.078; c.tube([0, 0.1, 2.5], [0, 0.1, 0], 0.014, '--c-ref');
        const l = X(d * f - 2 * s * Math.sqrt(f)), h = X(d * f + 2 * s * Math.sqrt(f)); c.block([(l + h) / 2, 0.3, 1.25], h - l, 0.05, 2.4, c.blend('--panel', '--c-v', 0.22)); W.forEach((w, j) => { const x = mix(w[i], w[i + 1], f - i), g = Math.max(0, i - 25); for (let q = g + 1; q <= i; q += 2) c.tube([X(w[q - 1]), 0.05, z(j)], [X(w[q]), 0.05, z(j)], 0.01, j % 2 ? '--c-B' : '--c-I'); c.ball([X(clamp(x, -R, R)), -0.05, z(j)], 0.085, j % 2 ? '--c-B' : '--c-I'); });
        const shown = 1000 * clamp((t - (D - 3)) / 2); pile(c, E, { x0: -5.6, x1: 5.6, z: -2.55, h: 2, range: [-R, R], bins: Math.round(Math.min(80, R)), shown, color: '--c-v', fly: 60, from: -0.3 }); c.tube([-5.6, 0, -2.56], [5.6, 0, -2.56], 0.02, '--c-ref'); if (shown > 0) c.text(`where 1000 walkers are after ${N} steps`, -5.6, -0.95, '--c-v', 0); c.end();
        const x = samples(0, 400, 100); plots.a.draw({ xlim: [0, 400], cursor: f, series: [{ x, y: x.map((v) => s * Math.sqrt(v)), color: '--c-v', label: 'typical distance from the middle of the crowd vs steps' }, { x, y: x.map((v) => Math.abs(d) * v), color: '--c-north', dash: [5, 4], label: 'how far the crowd has drifted' }] }); hud.set('a', `After ${i + 1} steps: typical distance ${fmt(s * Math.sqrt(i + 1))} steps${d ? `, and the whole crowd has moved by ${fmt(d * (i + 1))}` : ''}`, 'good'); hud.set('b', `Steps to the left cancel steps to the right, so the distance grows only like √steps. Green: the middle ± 2·√steps, where about 95 % of them are. Heat and smell spread in the same way.`);
      },
      pi(S, t) {
        const n = Math.max(1, Math.floor(PIN * clamp(t / (D - 1)) ** 1.6)), Q = once('pi', () => monteCarloPi(4000)), c = S.c, P = S.p, est = Q.est[n - 1], hit = Math.round(est * n / 4); P.set(-2.8, 0, 4.9, 4.9, [0, 1], [0, 1]).paint('in', (x, y) => (Math.hypot(x, y) < 1 ? 1 : 0), '--c-ref', '--c-v', 0.2); c.begin(); const a = samples(0, Math.PI / 2, 50); P.line(c, a.map(Math.cos), a.map(Math.sin), '--c-v', 0.04); Q.pts.slice(0, n).forEach(([x, y, h], i) => c.ball([P.X(x), i > n - 4 ? -0.3 : 0, P.Z(y)], i > n - 4 ? 0.09 : 0.04, h ? '--c-v' : '--c-ref')); c.end();
        S.n.set(1.7, -2.1, 3.6, n, [['inside', hit, '--c-v'], ['outside', n - hit, '--c-ref']], '', 1.5); const ns = samples(10, PIN, 250).map(Math.round); plots.a.draw({ xlim: [0, PIN], ylim: [2.6, 3.7], cursor: n, series: [{ x: ns, y: ns.map((v) => Q.est[v - 1]), color: '--c-v', label: 'estimate of π vs darts' }, { x: [0, PIN], y: [Math.PI, Math.PI], color: '--ink-dim', dash: [5, 4], label: 'π' }] }); hud.set('a', `${hit} of ${n} darts inside: π ≈ 4 · ${hit}/${n} = ${fmt(est, 4)}`, Math.abs(est - Math.PI) < 0.05 ? 'good' : ''); hud.set('b', 'The quarter circle covers π/4 of the square. The error shrinks like 1/√(darts): a hundred times more darts for one more digit.');
      },
    };
    // results falling onto the plate; `h`: height in the picture of one result in one column
    function pileTo(c, P, V, { bins, x0, x1, shown, h, inR }) { const w = 11 / bins, at = new Array(bins).fill(0), r = Math.min(0.085, w * 0.42, Math.max(0.03, Math.sqrt(h * w) * 0.5)), per = Math.max(1, Math.round(2 * r / h)), n = Math.min(per, Math.max(1, Math.floor(w * 0.92 / 2 / r))); for (let i = 0; i < V.length && i < shown; i++) { const j = Math.floor((V[i] - x0) / (x1 - x0) * bins); if (j < 0 || j >= bins) continue; const q = at[j]++, goal = P.Z(0) + h * (q + 0.5), u = clamp((shown - i) / (shown > 6 ? 10 : 0.9)); c.ball([P.X(x0) + w * (j + 0.5) + (n > 1 ? (q % n / (n - 1) - 0.5) * (w * 0.92 - 2 * r) : 0), 0, goal + (0.95 - goal) * (1 - u * u)], r, inR(V[i]) ? '--c-v' : '--c-B'); } }
    // one play of the story that produces the value v
    function story(c, d, a, b, v, u, x0, x1, X, i) {
      const z = 1.65; c.tube([-5.5, 0.1, z - 0.35], [5.5, 0.1, z - 0.35], 0.012, '--c-ref'); if (d === 'binomial') { const r = rng(100 + i), on = new Set(); while (on.size < v) on.add(Math.floor(r() * a)); const s = Math.min(0.5, 10 / a); for (let j = 0; j < a; j++) c.ball([(j - (a - 1) / 2) * s, 0, z], s * 0.38, j / a < u * 1.6 ? (on.has(j) ? '--c-E' : '--c-ref') : c.blend('--panel', '--c-ref', 0.35)); c.text(`${a} tries, ${v} succeed`, 0, z + 0.55, '--c-E'); return; }
      if (d === 'poisson') { const r = rng(100 + i); c.block([0, 0.1, z], 10, 0.05, 0.12, '--c-ref'); for (let j = 0; j < v; j++) { const p = r(); if (p < u * 1.6) c.ball([-5 + 10 * p, 0, z], 0.16, '--c-E'); } c.text(`one hour, ${v} events`, 0, z + 0.55, '--c-E'); return; }
      const e = smooth(u * 1.4), x = X(v); if (d === 'exponential') { const at = mix(X(0), x, e); c.block([(X(0) + at) / 2, 0, z], Math.max(0.01, at - X(0)), 0.3, 0.2, '--c-I'); c.ball([x, 0, z], 0.17, e >= 1 ? '--c-E' : c.blend('--panel', '--c-ref', 0.5)); c.text(`waited ${fmt(v)}`, clamp(x, -4, 4.5), z + 0.55, '--c-E'); return; }
      if (d === 'uniform') { const p = e < 1 ? mix(X(a), X(b), Math.abs(((u * 3.7 + 0.2) % 2) - 1)) : x; c.block([(X(a) + X(b)) / 2, 0.1, z], X(b) - X(a), 0.05, 0.12, '--c-ref'); c.tube([p, 0, z + 0.45], [p, 0, z + 0.05], 0.05, '--c-E'); c.text(e < 1 ? 'the pointer runs …' : `it stops at ${fmt(v)}`, 0, z + 0.8, '--c-E'); return; }
      const r = rng(50 + i), n = 12, g = Array.from({ length: n }, () => gauss(r)), sum = g.reduce((q, w) => q + w, 0); let p = X(a); const goal = x - X(a), path = g.map((w) => (w - sum / n) * 0.35 + goal / n), m = u * 1.3 * n; for (let j = 0; j < Math.min(n, m); j++) { const q = p + path[j] * clamp(m - j), zz = z + 0.75 - j * 0.09; c.tube([p, 0, zz], [q, 0, zz], 0.035, q > p ? '--c-E' : '--c-B'); p = q; } c.ball([p, -0.1, z - 0.35], 0.14, '--c-E'); c.text('twelve small pushes, left or right', 5.4, z + 0.6, '', 1);
    }
    return C.run(draw, { dist: D, bayes: D, clt: D, walk: D, pi: D });
  },
};
