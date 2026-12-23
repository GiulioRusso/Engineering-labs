// Replacing a hard curve by an easy one: a bending strip through a few pins, slabs whose area can be counted, and a slope
// read from two points that come closer and closer.
import { createKit, KITCAMS, clamp, fmt, mix, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { runge, nodes, interp, maxErr, INTEGRANDS, trapz, simpson, forward, central } from './model.js';
import { createColumns } from '../../physics/scene.js';
import { digitTiles, digits, keep, lin, sci } from '../scene.js';

const IOPT = Object.entries(INTEGRANDS).map(([k, v]) => [k, v.label]), NS = [2, 4, 8, 16, 32, 64, 128, 256], X0 = 1, D = 10, lg = (e) => Math.log10(Math.max(Math.abs(e), 1e-17)), NF = 150;

export default {
  id: 'approx', title: 'Approximation', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { n: 11, kind: 'equi', fq: 'exp', np: 4, rule: 'trap', lh: -4, scheme: 'forward' },
  cases: [
    { id: 'runge', label: 'Interpolation', idea: 'Bend one smooth strip through all the pins. With pins at equal distances, more pins make the ends of the strip whip about. Crowd the pins towards the ends, and it calms down.', plots: ['a'], set: {}, examples: [
      { id: 'wild', label: '15 equispaced nodes: wild edges', controls: ['n', 'kind'], set: { n: 15 } },
      { id: 'cheb', label: '15 Chebyshev nodes: tamed', controls: ['n', 'kind'], set: { n: 15, kind: 'cheb' } },
    ] },
    { id: 'quad', label: 'Quadrature', idea: 'The area under a curve is hard, the area of a slab is easy. Cut into slabs and add them up; red is what you counted wrong.', plots: ['a'], set: {}, examples: [
      { id: 'simpson', label: 'Simpson: parabolas, error ÷ 16 per doubling', controls: ['np', 'rule'], set: { rule: 'simp' } },
      { id: 'bump', label: 'A narrow bump needs more panels', controls: ['np', 'rule', 'fq'], set: { fq: 'bump', np: 8 } },
    ] },
    { id: 'fdiff', label: 'Finite differences', idea: 'To find a slope, take two points and bring them together. Too far apart, and the curve bends in between; too close, and the computer can no longer tell them apart.', plots: ['a'], set: {}, examples: [
      { id: 'tiny', label: 'h = 10⁻¹³: round-off takes over', controls: ['lh', 'scheme'], set: { lh: -13 } },
      { id: 'central', label: 'Central difference: best near h = 10⁻⁵', controls: ['lh', 'scheme'], set: { scheme: 'central', lh: -5 } },
    ] },
  ],
  controls: [
    { title: 'Nodes', show: (s) => s.case === 'runge', items: [{ id: 'n', label: 'Number of nodes', unit: '', min: 2, max: 25, step: 1 }, { id: 'kind', label: 'Placement', type: 'segmented', options: [['equi', 'Equispaced'], ['cheb', 'Chebyshev']] }] },
    { title: 'Integral', show: (s) => s.case === 'quad', items: [{ id: 'fq', label: 'Integrand', type: 'select', options: IOPT }, { id: 'np', label: 'Panels n', unit: '', min: 2, max: 64, step: 2 }, { id: 'rule', label: 'Rule', type: 'segmented', options: [['trap', 'Trapezoid'], ['simp', 'Simpson']] }] },
    { title: 'Derivative of sin at x = 1', show: (s) => s.case === 'fdiff', items: [{ id: 'lh', label: 'log₁₀ step h', unit: '', min: -15, max: 0, step: 0.1 }, { id: 'scheme', label: 'Scheme', type: 'segmented', options: [['forward', 'Forward'], ['central', 'Central']] }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); C.on('runge fdiff', (g) => ({ c: createCircuit(k, { parent: g, blocks: 3 * NF + 40 }), p: createPlate(k, { parent: g, id: 'pl' }) })); C.on('quad', (g) => ({ c: createCircuit(k, { parent: g, blocks: 3 * NF + 40 }), p: createPlate(k, { parent: g, id: 'pl' }), q: createPlate(k, { parent: g, id: 'er' }) }));
    const draw = {
      runge(S, t) {
        const n = Math.round(state.n), X = nodes(n, state.kind), Y = X.map(runge), p = once(`p${n}${state.kind}`, () => interp(X, Y)), xs = samples(-1, 1, 221), c = S.c, P = S.p; P.set(0, 0, 11, 4.9, [-1, 1], [-0.7, 1.7], { title: 'blue: the curve to follow   ·   orange: the strip through the pins' }).paint('', null); c.begin(); P.line(c, [-1, 1], [0, 0], '--c-ref', 0.012, 0.25); P.line(c, xs, xs.map(runge), '--c-B', 0.045, 0.1); P.line(c, xs, xs.map(p), '--c-I', 0.04, 0); X.forEach((x, i) => { P.line(c, [x, x], [-0.7, Y[i]], '--c-ref', 0.014, 0.05); }); P.dots(c, X.map((x, i) => [x, Y[i]]), '--c-E', 0.12, -0.1);
        const x = -Math.cos(Math.PI * t / D * 2), a = runge(x), b = p(x), vis = cutY(b); P.line(c, [x, x], [a, vis], '--c-north', 0.04, -0.15); P.dots(c, [[x, a]], '--c-B', 0.1, -0.2); P.dots(c, [[x, vis]], '--c-I', 0.1, -0.2); c.end(); const E = once(`e${n}${state.kind}`, () => maxErr(runge, p)), Q = once('Q', () => { const ns = lin(2, 25, 24), f = (kind) => ns.map((m) => lg(maxErr(runge, interp(nodes(m, kind), nodes(m, kind).map(runge))))); return { ns, e: f('equi'), c: f('cheb') }; });
        plots.a.draw({ xlim: [2, 25], ylim: [-3, 3], cursor: n, series: [{ x: Q.ns, y: Q.e, color: '--c-north', label: 'log₁₀ of the largest miss vs number of pins: equal distances' }, { x: Q.ns, y: Q.c, color: '--c-v', label: 'crowded at the ends' }] }); hud.set('a', `${n} pins: the strip misses by up to ${fmt(E)}`, E < 0.15 ? 'good' : 'bad'); hud.set('b', `Through ${n} points goes exactly one polynomial of degree ${n - 1}. Between two pins its error grows with the product of the distances to all pins, which is largest near the ends. ${state.kind === 'cheb' ? 'Chebyshev pins are the shadows of points spaced evenly on a half circle.' : ''}`);
        function cutY(v) { return clamp(v, -0.69, 1.69); }
      },
      quad(S) {
        const I = INTEGRANDS[state.fq], n = Math.round(state.np), simp = state.rule === 'simp', h = (I.b - I.a) / n, X = lin(I.a, I.b, n + 1), Y = X.map(I.f), xs = samples(I.a, I.b, 200), top = Math.max(...xs.map(I.f)) * 1.12, c = S.c, P = S.p; P.set(0, 0.8, 11, 3.5, [I.a, I.b], [0, top], { title: I.label }).paint('', null); c.begin();
        const q0 = S.q, g = (x) => { const s = simp ? 2 : 1, i = Math.min(n - s, Math.floor((x - I.a) / h / s + 1e-9) * s), u = (x - X[i]) / h; return simp ? Y[i] * (u - 1) * (u - 2) / 2 - Y[i + 1] * u * (u - 2) + Y[i + 2] * u * (u - 1) / 2 : Y[i] + u * (Y[i + 1] - Y[i]); }, dx = 11 / NF, W = Array.from({ length: NF }, (_, i) => { const x = I.a + (i + 0.5) / NF * (I.b - I.a); return g(x) - I.f(x); }), most = Math.max(...W.map(Math.abs)), big = Math.max(1, 0.42 * 1.1 / (most * 3.5 / top)); q0.set(0, -1.95, 11, 1.1, [I.a, I.b], [-1, 1], { x: `the red part, enlarged ${sci(big)} times: above the middle counted too much, below too little` }).paint('', null); W.forEach((e, i) => { const H = e * 3.5 / top * big; if (Math.abs(H) > 0.004) c.block([q0.X(I.a + (i + 0.5) / NF * (I.b - I.a)), 0, q0.Z(0) + H / 2], dx * 1.02, 0.3, Math.abs(H), '--c-north'); }); for (let i = 0; i < NF; i++) { const x = I.a + (i + 0.5) / NF * (I.b - I.a), a = I.f(x), b = Math.max(0, g(x)), z = P.Z(0), lo = P.Z(Math.min(a, b)), hi = P.Z(Math.max(a, b)), q = Math.floor((x - I.a) / h / (simp ? 2 : 1) + 1e-9) % 2; if (lo > z) c.block([P.X(x), 0.1, (z + lo) / 2], dx * 1.02, 0.3, lo - z, c.blend('--panel', '--c-E', q ? 0.75 : 0.5)); if (hi - lo > 0.004) c.block([P.X(x), 0.08, (lo + hi) / 2], dx * 1.02, 0.34, hi - lo, '--c-north'); }
        P.line(c, xs, xs.map(I.f), '--c-B', 0.045, -0.15); X.forEach((x, i) => { if (n <= 32) P.line(c, [x, x], [0, Y[i]], '--c-I', 0.016, -0.12); }); if (n <= 32) P.dots(c, X.map((x, i) => [x, Y[i]]), '--c-I', 0.09, -0.2); c.end(); const f = simp ? simpson : trapz, v = f(I.f, I.a, I.b, n), e = v - I.exact, e2 = f(I.f, I.a, I.b, 2 * n) - I.exact, ln = NS.map(Math.log10), E = once(`q${state.fq}`, () => [trapz, simpson].map((r) => NS.map((m) => lg(r(I.f, I.a, I.b, m) - I.exact))));
        plots.a.draw({ xlim: [0.3, 2.41], ylim: [-13, 0], cursor: Math.log10(n), series: [{ x: ln, y: E[0], color: '--c-north', label: 'log₁₀ of the error vs log₁₀ of the number of slabs: straight tops' }, { x: ln, y: E[1], color: '--c-v', label: 'curved tops (Simpson)' }] }); hud.set('a', `Counted ${fmt(v, 7)}, true area ${fmt(I.exact, 7)}: off by ${sci(e)}`, Math.abs(e / I.exact) < 0.01 ? 'good' : 'bad'); hud.set('b', `Twice as many slabs: off by ${sci(e2)}, ${fmt(Math.abs(e / e2), 3)} times less. ${simp ? 'Simpson bends a parabola over each pair of slabs; the error shrinks like h⁴, 16 times for each doubling.' : 'Straight tops: the error shrinks like h², 4 times for each doubling. It is largest where the curve bends most.'}`);
      },
      fdiff(S, t) {
        const top = state.lh, h = 10 ** top, cen = state.scheme === 'central', dq = (cen ? central : forward)(Math.sin, X0, h), exact = Math.cos(X0), c = S.c, P = S.p, M = 1.6, s0 = Math.sin(X0); P.set(0, 0.55, 9.5, 3.8, [-M, M], [-M * 0.62, M * 0.62], { title: `sin x around x = 1, enlarged ${sci(1 / h)} times` }).paint('', null); c.begin(); const us = samples(-M, M, 241), y = us.map((u) => (Math.sin(X0 + u * h) - s0) / h);
        P.line(c, us, y, '--c-B', 0.045, 0.1); P.line(c, [-M, M], [-M * exact, M * exact], '--c-v', 0.02, 0.05); const A = cen ? -1 : 0, at = (u) => [u, (Math.sin(X0 + u * h) - s0) / h], a = at(A), b = at(1); P.line(c, [-M, M], [-M, M].map((u) => a[1] + (b[1] - a[1]) / (1 - A) * (u - A)), '--c-I', 0.035, -0.05); P.dots(c, [a, b], '--c-I', 0.14, -0.15); const good = Math.min(16, Math.floor(digits((dq - exact) / exact)));
        c.text('slope found', -5.7, -1.75, '--c-I', 0); digitTiles(c, dq, good, -3.1, -1.75, { s: 0.4 }); c.text('true slope', -5.7, -2.35, '--c-v', 0); digitTiles(c, exact, 16, -3.1, -2.35, { s: 0.4 }); c.end(); const E = once('E', () => { const hs = lin(-15, 0, 301), f = (r) => hs.map((v) => digits((r(Math.sin, X0, 10 ** v) - exact) / exact)); return { hs, f: f(forward), c: f(central) }; });
        plots.a.draw({ xlim: [-15, 0], ylim: [0, 13], cursor: top, series: [{ x: E.hs, y: E.f, color: '--c-I', width: cen ? 1.2 : 2.6, label: 'right digits vs log₁₀ of the step h: one side' }, { x: E.hs, y: E.c, color: '--c-F', width: cen ? 2.6 : 1.2, label: 'both sides' }] }); const best = cen ? -5 : -8; hud.set('a', `${good} right digits. ${top < best - 0.7 ? 'Too close: rounding eats the digits' : top > best + 0.7 ? 'Too far apart: the curve bends in between' : 'About the best this method can do'}`, Math.abs(top - best) <= 0.7 ? 'good' : top < best - 2 ? 'bad' : ''); hud.set('b', `Bending costs about ${cen ? 'h²/11' : '0.4·h'}, rounding about 10⁻¹⁶/h. The best step balances them: h ≈ ${cen ? '10⁻⁵, some 11 digits' : '10⁻⁸, some 8 digits'}.${top < -14 ? ' At this scale the sine is a staircase: no numbers exist in between.' : ''}`);
      },
    };
    return C.run(draw, { runge: D, quad: 0, fdiff: 0 });
  },
};
