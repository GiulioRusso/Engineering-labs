// Answers from random points: darts under a curve, two hundred estimates in a pile, needles on a ruled floor, and points
// aimed where they matter.
import { createKit, KITCAMS, clamp, fmt, mix, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { createColumns } from '../../physics/scene.js';
import { rng, gauss } from '../../lib/random.js';
import { CURVES, hitMiss, spread, buffon, importance, peak, peakExact } from './model.js';
import { area, keep, pct, pile, scale } from '../scene.js';

const D = 14, COPT = Object.entries(CURVES).map(([k, v]) => [k, v.label]);

export default {
  id: 'montecarlo', title: 'Monte Carlo', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { curve: 'circle', N: 2000, n: 100, l: 0.8, m: 0.75, s: 0.1 },
  cases: [
    { id: 'hitmiss', label: 'Areas with random points', idea: 'Throw darts blindly at the square. The share that lands under the curve is the area under the curve.', plots: ['a'], set: {}, examples: [
      { id: 'bell', label: 'An integral with no formula: e^(−x²)', controls: ['curve'], set: { curve: 'bell' } },
    ] },
    { id: 'error', label: 'How fast it converges', idea: 'Measure the heights of a curve at a few random places and average them: that is one estimate of the area. Two hundred estimates show how good one is.', plots: ['a'], set: {}, examples: [
      { id: 'small', label: 'n = 10: wide spread', controls: ['n'], set: { n: 10 } },
      { id: 'big', label: 'n = 1000: ten times narrower than n = 10', controls: ['n'], set: { n: 1000 } },
    ] },
    { id: 'buffon', label: 'Buffon’s needle', idea: 'Drop needles on a floor with lines. How often a needle touches a line depends on how it has turned, and turning brings in π.', plots: ['a'], set: {}, examples: [{ id: 'short', label: 'Shorter needles', controls: ['l'], set: { l: 0.4 } }] },
    { id: 'importance', label: 'Importance sampling', idea: 'Blind points almost never hit a narrow peak. Aim them where the peak is, and correct for having aimed: the same work gives a much better answer.', plots: ['a'], set: {}, examples: [
      { id: 'off', label: 'Proposal in the wrong place', controls: ['m'], set: { m: 0.4 } },
      { id: 'narrow', label: 'Proposal too narrow', controls: ['s'], set: { s: 0.015 } },
    ] },
  ],
  controls: [
    { title: 'Area', show: (s) => s.case === 'hitmiss', items: [{ id: 'curve', label: 'Region', type: 'select', options: COPT }, { id: 'N', label: 'Points', unit: '', min: 100, max: 5000, step: 100 }] },
    { title: 'Estimates', show: (s) => s.case === 'error', items: [{ id: 'curve', label: 'Integrand', type: 'select', options: COPT }, { id: 'n', label: 'Points per estimate', unit: '', min: 10, max: 2000, log: true }] },
    { title: 'Needles', show: (s) => s.case === 'buffon', items: [{ id: 'l', label: 'Needle length (line spacing 1)', unit: '', min: 0.1, max: 1, step: 0.01 }] },
    { title: 'Proposal', show: (s) => s.case === 'importance', items: [{ id: 'm', label: 'Centre', unit: '', min: 0, max: 1, step: 0.01 }, { id: 's', label: 'Width', unit: '', min: 0.01, max: 0.4, step: 0.005 }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); C.on('hitmiss buffon', (g) => ({ c: createCircuit(k, { parent: g, balls: 5200, blocks: 40 }), p: createPlate(k, { parent: g, id: 'pl' }), n: createColumns(k, { parent: g, id: 'nn', n: 2 }) })); C.on('error importance', (g) => ({ c: createCircuit(k, { parent: g, balls: 900, blocks: 200 }), p: createPlate(k, { parent: g, id: 'pl' }) }));
    const pace = (t, M) => { const slow = t < 7.5, f = slow ? t / 1.5 : 5 + (M - 5) * clamp((t - 7.5) / (D - 9.5)) ** 1.5; return { slow, f, i: Math.min(M - 1, Math.floor(f)), u: slow ? f % 1 : 1 }; }, some = (N) => [...new Set(samples(10, N, 250).map(Math.round))];
    const draw = {
      hitmiss(S, t) {
        const A = CURVES[state.curve], N = Math.round(state.N), H = once(`h${state.curve}${N}`, () => hitMiss(A.f, N)), n = Math.max(1, Math.floor(N * clamp(t / (D - 1)) ** 1.8)), hit = Math.round(H.est[n - 1] * n), ci = state.curve === 'circle', m = ci ? 4 : 1, est = H.est[n - 1] * m, c = S.c, P = S.p, xs = samples(0, 1, 100); P.set(-2.8, 0, 4.9, 4.9, [0, 1], [0, 1]).paint(state.curve, (x, y) => (y < A.f(x) ? 1 : 0), '--c-ref', '--c-v', 0.2); c.begin(); P.line(c, xs, xs.map(A.f), '--c-v', 0.04); H.pts.slice(0, n).forEach(([x, y, h], i) => c.ball([P.X(x), i > n - 4 ? -0.3 : 0, P.Z(y)], i > n - 4 ? 0.09 : 0.035, h ? '--c-v' : '--c-ref')); c.end(); S.n.set(1.7, -2.1, 3.6, n, [['under', hit, '--c-v'], ['above', n - hit, '--c-ref']], '', 1.5);
        const ns = some(N), q = (v) => 2 * m * Math.sqrt(A.exact * (1 - A.exact) / v); plots.a.draw({ xlim: [0, N], ylim: [A.exact * m * 0.8, A.exact * m * 1.2], cursor: n, series: [{ x: ns, y: ns.map((v) => H.est[v - 1] * m), color: '--c-v', label: `${ci ? 'estimate of π' : 'area'} vs darts` }, { x: ns, y: ns.map((v) => A.exact * m + q(v)), color: '--c-E', dash: [5, 4], label: 'usual error' }, { x: ns, y: ns.map((v) => A.exact * m - q(v)), color: '--c-E', dash: [5, 4] }, { x: [0, N], y: [A.exact * m, A.exact * m], color: '--ink-dim', label: 'exact' }] }); hud.set('a', `${hit} of ${n} darts under the curve: ${ci ? `π ≈ 4 · ${hit}/${n}` : `area ≈ ${hit}/${n}`} = ${fmt(est, 4)} (exact ${fmt(A.exact * m, 4)})`, Math.abs(est / A.exact / m - 1) < 0.02 ? 'good' : ''); hud.set('b', `You need no formula for the area, only a way to tell under from above. Usual error with ${n} darts: ± ${fmt(q(n), 2)}. Four times the darts halve it.`);
      },
      error(S, t) {
        const A = CURVES[state.curve], n = Math.round(state.n), V = once(`e${state.curve}${n}`, () => spread(A.f, n)), pts = once(`x${n}`, () => Array.from({ length: 5 }, (_, j) => { const r = rng(50 + j); return Array.from({ length: Math.min(n, 150) }, () => r()); })), p = pace(t, 200), c = S.c, P = S.p, xs = samples(0, 1, 80), j = Math.min(4, p.i), e = smooth(clamp((p.u - 0.35) / 0.25)), lo = A.exact - 0.25, hi = A.exact + 0.25, X = (v) => -5.5 + 11 * (v - lo) / 0.5; P.set(-2.9, 1.45, 5.2, 2.1, [0, 1], [0, 1.02]).paint('', null); c.begin(); area(c, P, A.f, 0, 1, c.blend('--panel', '--c-v', 0.35), 50, 0.2); P.line(c, xs, xs.map(A.f), '--c-v', 0.035, 0.05); const v = V.e[p.i]; pts[j].forEach((x, i) => { if (i / pts[j].length < p.u * 3.5) { P.line(c, [x, x], [0, A.f(x)], '--c-I', 0.012, 0); P.dots(c, [[x, A.f(x)]], '--c-I', 0.055, -0.05); } }); if (p.u > 0.3) P.line(c, [0, 1], [v, v], '--c-B', 0.035, -0.15);
        c.text(`${n} random heights`, 0.1, 2.2, '--c-I', 0).text(`their average: ${fmt(v)}`, 0.1, 1.8, '--c-B', 0).text(`exact area: ${fmt(A.exact)}`, 0.1, 1.4, '--c-v', 0); scale(c, -5.5, 5.5, -2.25, [lo, hi], { n: 6, f: (q) => fmt(q, 2) }); pile(c, V.e, { x0: -5.5, x1: 5.5, z: -2.25, h: 2, range: [lo, hi], bins: 60, shown: p.slow ? p.i + clamp((p.u - 0.6) / 0.4) * 1.2 : p.f, fly: p.slow ? 1.2 : 6, from: 0.1 }); c.tube([X(A.exact), 0.1, -2.25], [X(A.exact), 0.1, 0.1], 0.03, '--c-v'); c.end();
        const ns = samples(10, 2000, 150), sf = once(`s${state.curve}`, () => { const q = spread(A.f, 100, 200).sd * 10; return q; }); plots.a.draw({ xlim: [10, 2000], ylim: [0, sf / Math.sqrt(10) * 1.1], cursor: n, series: [{ x: ns, y: ns.map((q) => sf / Math.sqrt(q)), color: '--c-B', label: 'spread of the estimates vs points in each' }] }); hud.set('a', `With ${n} points an estimate is off by about ± ${fmt(V.sd)}`, V.sd < 0.02 ? 'good' : ''); hud.set('b', 'The error falls like 1/√n: a hundred times the points for ten times the precision. That is slow, but it stays just as fast in ten dimensions, where covering space with a grid is hopeless.');
      },
      buffon(S, t) {
        const l = state.l, B = once(`b${l}`, () => { let q = 0; return buffon(3000, l).map((n) => ({ ...n, c: (q += n.cross) })); }), f = 3000 * clamp(t / (D - 1)) ** 2.2, n = Math.max(1, Math.floor(f)), c = S.c, s = 1.18, at = (x, y) => [-2.15 + x * s, -2.36 + y * s], hit = B[n - 1].c, est = B[n - 1].est; S.p.show(false); c.begin(); c.block([-2.15, 0.35, 0], 6.4 * s, 0.05, 4 * s, c.blend('--panel', '--c-ref', 0.18)); for (let y = 0; y <= 4; y++) c.tube([-2.15 - 3.2 * s, 0.15, at(0, y)[1]], [-2.15 + 3.2 * s, 0.15, at(0, y)[1]], 0.03, '--c-v'); B.slice(Math.max(0, n - 300), n).forEach((q, i, w) => { const new_ = clamp((f - (n - (w.length - 1 - i)) + 1) / clamp(n / 25, 1, 15)), g = 1 + 1.2 * (1 - new_), mx = (q.x1 + q.x2) / 2, my = (q.y1 + q.y2) / 2, a = (1 - new_) * 4, dx = (q.x2 - q.x1) / 2 * g, dy = (q.y2 - q.y1) / 2 * g, ex = dx * Math.cos(a) - dy * Math.sin(a), ey = dx * Math.sin(a) + dy * Math.cos(a), u = at(mx - ex, my - ey), v = at(mx + ex, my + ey), y = -0.4 * (1 - new_); c.tube([u[0], y, u[1]], [v[0], y, v[1]], 0.028, new_ < 1 ? '--c-B' : q.cross ? '--c-I' : '--c-ref'); }); c.end(); S.n.set(2.6, -2.1, 3, n, [['touch', hit, '--c-I'], ['free', n - hit, '--c-ref']], '', 1.4);
        const ns = some(3000); plots.a.draw({ xlim: [0, 3000], ylim: [2.6, 3.7], cursor: n, series: [{ x: ns, y: ns.map((v) => B[v - 1].est), color: '--c-I', label: 'estimate of π vs needles' }, { x: [0, 3000], y: [Math.PI, Math.PI], color: '--ink-dim', dash: [5, 4], label: 'π' }] }); hud.set('a', `${hit} of ${n} needles touch a line${hit ? `: π ≈ 2 · ${fmt(l)} · ${n}/${hit} = ${fmt(est, 4)}` : ''}`, Math.abs(est - Math.PI) < 0.05 ? 'good' : ''); hud.set('b', `A needle of length ${fmt(l)} on lines 1 apart touches with chance 2·${fmt(l)}/π = ${pct(2 * l / Math.PI)}. Lying along the lines it hardly ever touches, standing across them it touches with chance ${fmt(l)}; π comes from averaging over all directions.`);
      },
      importance(S, t) {
        const { m, s } = state, I = once(`i${m},${s}`, () => importance(100, m, s, 200)), ex = peakExact(), q = (x) => Math.exp(-((x - m) ** 2) / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI)), rounds = once(`p${m},${s}`, () => Array.from({ length: 5 }, (_, j) => { const r = rng(9 + j), U = [], G = []; for (let i = 0; i < 100; i++) { U.push(r()); G.push(m + s * gauss(r)); } return [U, G]; })), p = pace(t, 200), c = S.c, P = S.p, xs = samples(0, 1, 200), [U, G] = rounds[Math.min(4, p.i)], in_ = clamp(p.u / 0.35); P.set(0, 1.5, 11, 2, [0, 1], [0, 1.08]).paint('', null); c.begin(); area(c, P, peak, 0.68, 0.92, c.blend('--panel', '--c-B', 0.6), 60, 0.2); P.line(c, xs, xs.map((x) => peak(x)), '--c-B', 0.04, 0.05); P.line(c, xs, xs.map((x) => q(x) / q(m)), '--c-v', 0.022, 0.1);
        [[U, 0.22, '--c-ref'], [G, -0.08, '--c-v']].forEach(([w, z, col]) => w.forEach((x, i) => { if (x >= 0 && x <= 1 && i < 100 * in_) { const on = peak(x) > 0.02; c.ball([P.X(x), 0, z], on ? 0.075 : 0.05, on ? '--c-I' : col); } })); c.text('blind', -5.65, 0.22, '', 1).text('aimed', -5.65, -0.08, '--c-v', 1); const hi = 3 * ex, sh = p.slow ? p.i + clamp((p.u - 0.6) / 0.4) * 1.2 : p.f; [[I.U, -5.5, '--c-ref', '200 blind answers'], [I.I, 0.5, '--c-v', '200 aimed answers']].forEach(([V, x0, col, name]) => { const X = scale(c, x0, x0 + 5, -2.3, [0, hi], { at: [0, ex, 2 * ex, hi], f: (v) => fmt(v, 2) }); pile(c, V, { x0, x1: x0 + 5, z: -2.3, h: 1.4, range: [0, hi], bins: 40, shown: sh, fly: p.slow ? 1.2 : 6, from: -0.6, color: col }); c.tube([X(ex), 0.1, -2.3], [X(ex), 0.1, -0.75], 0.03, '--c-B'); c.text(name, x0 + 5, -0.75, col === '--c-ref' ? '' : col, 1); }); c.end();
        const ratio = (I.sdU / I.sdI) ** 2, ms = once(`c${s}`, () => samples(0.4, 1, 41).map((v) => [v, importance(100, v, s, 60).sdI])); plots.a.draw({ xlim: [0.4, 1], ylim: [0, 3 * I.sdU], cursor: clamp(m, 0.4, 1), series: [{ x: ms.map((v) => v[0]), y: ms.map((v) => v[1]), color: '--c-v', label: 'error of one answer vs where you aim' }, { x: [0.4, 1], y: [I.sdU, I.sdU], color: '--c-ref', dash: [5, 4], label: 'blind' }] }); hud.set('a', `Error of one answer: blind ± ${fmt(I.sdU, 2)}, aimed ± ${fmt(I.sdI, 2)} (true value ${fmt(ex)}). ${ratio > 1.2 ? `Aiming is worth ${fmt(ratio, 2)} times the points` : 'This aim is no help'}`, ratio > 2 ? 'good' : 'bad'); hud.set('b', s < 0.03 ? 'Aimed too narrowly: the sides of the peak are almost never seen, and when one is, it counts enormously. Most answers are too small and a few are wild.' : 'Each aimed point is divided by how likely it was to be chosen, so places visited often count less. The average stays right; only the scatter shrinks. Orange: points that hit the peak.');
      },
    };
    return C.run(draw, { hitmiss: D, error: D, buffon: D, importance: D });
  },
};
