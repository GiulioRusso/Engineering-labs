// Finding where a curve crosses zero: a bracket that halves, a chord that slides down to the axis, and a ball walking
// between a curve and a line. Beside each, the right digits won at every step.
import { createKit, KITCAMS, clamp, fmt, mix, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { FUNCS, bisect, secant, relax, fixedPoint } from './model.js';
import { digitBars, digits, keep } from '../scene.js';

const FOPT = Object.entries(FUNCS).map(([k, v]) => [k, v.label]), N = 16, DUR = { bisect: 17, secant: 15, fixed: 17 };

export default {
  id: 'roots', title: 'Root finding', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: 17,
  defaults: { fn: 'cubic', a: 1, b: 3, x0: 1, x1: 3, lam: 0.2, g0: 0.5 },
  cases: [
    { id: 'bisect', label: 'Bisection', idea: 'The curve is below zero at one end and above at the other, so it crosses in between. Look in the middle, throw away the half without the crossing, repeat.', plots: ['a'], set: {}, examples: [
      { id: 'cos', label: 'cos x = x: same pace, any function', controls: ['fn', 'a', 'b'], set: { fn: 'cos', a: 0, b: 2 } },
      { id: 'nosign', label: 'No sign change: nothing to bisect', controls: ['a', 'b'], set: { a: 2.5, b: 3 } },
    ] },
    { id: 'secant', label: 'Secant method', idea: 'Pretend the curve is straight: draw a line through the last two points and slide down it to zero. The closer you are, the truer the lie.', plots: ['a'], set: {}, examples: [
      { id: 'close', label: 'Start close: digits double and more', controls: ['x0', 'x1'], set: { x0: 2, x1: 2.3 } },
      { id: 'far', label: 'Bad start: it wanders before it locks on', controls: ['x0', 'x1'], set: { x0: 0, x1: 0.6 } },
    ] },
    { id: 'fixed', label: 'Fixed-point iteration', idea: 'Feed the answer back in as the next question. If the curve is flatter than the diagonal where they meet, you are drawn into the crossing; if it is steeper, you are thrown out.', plots: ['a'], set: {}, examples: [
      { id: 'best', label: 'λ = 0.354: g′(√2) = 0, quadratic', controls: ['lam'], set: { lam: 0.354 } },
      { id: 'slow', label: 'λ = 0.05: slow staircase', controls: ['lam'], set: { lam: 0.05 } },
      { id: 'spiral', label: 'λ = 0.6: spirals in', controls: ['lam'], set: { lam: 0.6 } },
      { id: 'diverge', label: 'λ = 0.8: |g′| > 1, spirals out', controls: ['lam'], set: { lam: 0.8 } },
    ] },
  ],
  controls: [
    { title: 'Function', show: (s) => s.case !== 'fixed', items: [{ id: 'fn', label: 'f(x)', type: 'select', options: FOPT }] },
    { title: 'Bracket', show: (s) => s.case === 'bisect', items: [{ id: 'a', label: 'Left end a', unit: '', min: -0.5, max: 3.5, step: 0.05 }, { id: 'b', label: 'Right end b', unit: '', min: -0.5, max: 3.5, step: 0.05 }] },
    { title: 'Start', show: (s) => s.case === 'secant', items: [{ id: 'x0', label: 'x₀', unit: '', min: -0.5, max: 3.5, step: 0.05 }, { id: 'x1', label: 'x₁', unit: '', min: -0.5, max: 3.5, step: 0.05 }] },
    { title: 'Iteration x ← x − λ(x² − 2)', show: (s) => s.case === 'fixed', items: [{ id: 'lam', label: 'Relaxation λ', unit: '', min: 0.02, max: 0.9, step: 0.002 }, { id: 'g0', label: 'Start x₀', unit: '', min: 0.1, max: 2.5, step: 0.05 }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); C.on('bisect secant fixed', (g) => ({ c: createCircuit(k, { parent: g }), p: createPlate(k, { parent: g, id: 'pl' }) }));
    const ranges = (F) => once(`r${F.label}`, () => { const ys = samples(...F.view, 200).map(F.f), lo = Math.max(-12, Math.min(...ys)), hi = Math.min(12, Math.max(...ys)); return [lo - 0.08 * (hi - lo), hi + 0.08 * (hi - lo)]; });
    const curve = (S, F, name) => { S.p.set(-2.2, 0, 6.6, 4.8, F.view, ranges(F), { title: name }).paint('sign', (x, y) => (y > 0 ? 1 : 0), '--c-B', '--c-E', 0.1); const xs = samples(...F.view, 140); S.p.line(S.c, F.view, [0, 0], '--c-ref', 0.02, 0.2); S.p.line(S.c, xs, xs.map(F.f), '--c-B', 0.05); };
    const race = (F, a, b, x0, x1, i) => { const B = bisect(F.f, Math.min(a, b), Math.max(a, b), N + 1).map((q) => digits(q.m - F.root)), Q = secant(F.f, x0, x1, N), S = [x1, ...Q.map((q) => q.x2)].map((x) => digits(x - F.root)); plots.a.draw({ xlim: [0, N], ylim: [0, 16], cursor: i, series: [{ x: S.map((_, j) => j), y: S, color: '--c-I', label: 'right decimals vs step: chords' }, { x: B.map((_, j) => j), y: B, color: '--c-v', label: 'halving' }] }); };
    const draw = {
      bisect(S, t) {
        const F = FUNCS[state.fn], a = Math.min(state.a, state.b), b = Math.max(state.a, state.b), c = S.c, P = S.p; c.begin(); curve(S, F, `f(x) = ${F.label}`);
        if (F.f(a) * F.f(b) > 0 || a === b) { for (const x of [a, b]) { P.line(c, [x, x], [0, F.f(x)], '--c-north', 0.02, 0); P.dots(c, [[x, F.f(x)]], '--c-north', 0.13, -0.1); } P.line(c, [a, b], [0, 0], '--c-north', 0.09, 0); c.end(); plots.a.draw({ xlim: [0, N], ylim: [0, 16], series: [] }); hud.set('a', `f(${fmt(a)}) = ${fmt(F.f(a))} and f(${fmt(b)}) = ${fmt(F.f(b))}: same side of zero`, 'bad'); hud.set('b', 'Both ends lie on the same side, so nothing says the curve crosses zero between them. Move an end until the crossing is inside.'); return; }
        const q = bisect(F.f, a, b, N + 2), f = Math.min(N, t / DUR.bisect * (N + 1)), i = Math.floor(f), u = f - i, s = q[i], n = q[i + 1], e = smooth((u - 0.55) / 0.45), L = mix(s.a, n.a, e), R = mix(s.b, n.b, e);
        P.line(c, [L, R], [0, 0], '--c-I', 0.1, 0); for (const x of [L, R]) { P.line(c, [x, x], [0, F.f(x)], '--c-I', 0.018, 0); P.dots(c, [[x, F.f(x)]], '--c-I', 0.12, -0.1); } const y = s.fm * smooth(u / 0.35); P.line(c, [s.m, s.m], [0, y], '--c-v', 0.03, -0.05); P.dots(c, [[s.m, y]], '--c-v', 0.15, -0.15);
        digitBars(c, q.slice(0, N + 1).map((r) => r.m - F.root), i, 2, 2.1, { max: 8, width: 2.8, color: '--c-v' }); c.end(); race(F, a, b, state.x0, state.x1, i);
        hud.set('a', `Step ${i + 1}: the crossing is between ${fmt(s.a, 6)} and ${fmt(s.b, 6)}, a width of ${fmt(s.b - s.a)}`, 'good'); hud.set('b', `In the middle, f(${fmt(s.m, 6)}) = ${fmt(s.fm)}: keep the half where the sign still changes. Ten halvings make the bracket about 1000 times narrower: 3 more digits. Slow, but it cannot fail.`);
      },
      secant(S, t) {
        const F = FUNCS[state.fn], Q = secant(F.f, state.x0, state.x1, N), c = S.c, P = S.p; c.begin(); curve(S, F, `f(x) = ${F.label}`); if (!Q.length) { c.end(); hud.set('a', 'The two starting points have the same height: the line never reaches zero', 'bad'); hud.set('b', 'Choose two different points.'); return; }
        const f = Math.min(Q.length - 0.001, t / (DUR.secant - 1.5) * Q.length), i = Math.floor(f), u = f - i, s = Q[i], y2 = F.f(s.x2), xs = [s.x0, s.x1, s.x2]; P.line(c, [Math.min(...xs), Math.max(...xs)], [Math.min(...xs), Math.max(...xs)].map((x) => s.f1 + (s.f1 - s.f0) / (s.x1 - s.x0) * (x - s.x1)), '--c-I', 0.03, 0);
        P.dots(c, [[s.x0, s.f0], [s.x1, s.f1]], '--c-I', 0.12, -0.1); const e = smooth(u / 0.55), d = smooth((u - 0.6) / 0.35), w = e < 1 ? [mix(s.x1, s.x2, e), mix(s.f1, 0, e)] : [s.x2, y2 * d]; if (e >= 1) P.line(c, [s.x2, s.x2], [0, y2 * d], '--c-v', 0.025, 0); P.dots(c, [w], '--c-v', 0.16, -0.2); const E = [state.x1, ...Q.map((q) => q.x2)].map((x) => x - F.root), j = i + (e >= 1 ? 1 : 0); digitBars(c, E, j, 2, 2.1, { max: 15, width: 2.8 }); c.end(); race(F, state.a, state.b, state.x0, state.x1, j);
        hud.set('a', `Step ${i + 1}: the line through ${fmt(s.x0, 5)} and ${fmt(s.x1, 5)} reaches zero at ${fmt(s.x2, 9)}`); hud.set('b', 'x₂ = x₁ − f(x₁)·(x₁ − x₀)/(f(x₁) − f(x₀)). Close to the crossing each step has about 1.6 times as many right digits as the one before. Far away it may wander first.');
      },
      fixed(S, t) {
        const g = relax(state.lam), xs = fixedPoint(g, state.g0, N), r = Math.SQRT2, gp = 1 - 2 * r * state.lam, c = S.c, P = S.p, M = 2.6; P.set(-2.2, 0, 5, 5, [0, M], [0, M], { title: 'from x (across) to the next x (up)' }).paint('', null); c.begin(); const v = samples(0, M, 100); P.line(c, [0, M], [0, M], '--c-ref', 0.03); P.line(c, v, v.map(g), '--c-B', 0.05); P.dots(c, [[r, r]], '--c-v', 0.13, 0);
        const W = [[xs[0], 0]]; for (let i = 0; i + 1 < xs.length && Number.isFinite(xs[i + 1]); i++) W.push([xs[i], xs[i + 1]], [xs[i + 1], xs[i + 1]]); const f = Math.min(W.length - 1.001, t / (DUR.fixed - 1) * (2 * N)), i = Math.floor(f), u = smooth(f - i), w = [mix(W[i][0], W[i + 1][0], u), mix(W[i][1], W[i + 1][1], u)], T = [...W.slice(0, i + 1), w]; P.line(c, T.map((q) => q[0]), T.map((q) => q[1]), '--c-I', 0.025, 0); P.dots(c, [w], '--accent', 0.15, -0.15); c.text('next x = x', P.X(2.05), P.Z(2.38)).text('g', P.X(0.12), P.Z(clamp(g(0.12), 0, 2.4)) + 0.25, '--c-B');
        const n = Math.floor((i + 1) / 2); digitBars(c, xs.map((x) => x - r), n, 1.6, 2.1, { max: 15, width: 3 }); c.end(); const l = samples(0.02, 0.9, 200); plots.a.draw({ xlim: [0.02, 0.9], ylim: [0, 1.6], cursor: state.lam, series: [{ x: l, y: l.map((q) => Math.abs(1 - 2 * r * q)), color: '--c-I', label: 'part of the error that is left after a step vs λ' }, { x: [0.02, 0.9], y: [1, 1], color: '--c-north', dash: [5, 4], label: 'nothing gained' }] });
        hud.set('a', `Step ${n}: x = ${fmt(xs[n], 9)}, wanted √2 = 1.41421356`, Math.abs(gp) < 1 ? 'good' : 'bad'); hud.set('b', `The slope of g at the crossing is 1 − 2√2·λ = ${fmt(gp)}. ${Math.abs(gp) < 0.01 ? 'Almost flat: the digits double at every step.' : Math.abs(gp) < 1 ? `Each step leaves ${fmt(100 * Math.abs(gp), 2)} % of the error${gp < 0 ? ', and jumps to the other side' : ''}.` : 'Steeper than the diagonal: every step makes the error larger.'}`);
      },
    };
    return C.run(draw, { ...DUR, bisect: (s) => { const f = FUNCS[s.fn].f; return s.a !== s.b && f(s.a) * f(s.b) <= 0 ? DUR.bisect : 0; } });
  },
};
