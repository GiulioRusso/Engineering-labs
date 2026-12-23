// Walking along a motion in steps: a ball on a spring that should go round a circle for ever, a cup that cools, and the same
// round trip made with steps half as long.
import { createKit, KITCAMS, clamp, fmt, mix, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { METHODS, integrate, energy, growth, decay, globalError } from './model.js';
import { createColumns } from '../../physics/scene.js';
import { keep, lin, sci } from '../scene.js';

const MOPT = Object.entries(METHODS).map(([k, v]) => [k, v.label]), T = 20, COL = { euler: '--c-north', semi: '--c-E', heun: '--c-v', rk4: '--c-I' }, ORD = Object.keys(COL), HS = lin(-3, -0.3, 28).map((l) => 10 ** l), D = 15, TAU = 2 * Math.PI, cut = (v, m) => clamp(v, -m, m);

export default {
  id: 'odes', title: 'Solving ODEs step by step', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { m: 'euler', h: 0.1, k: 10, hs: 0.15, ho: 0.1 },
  cases: [
    { id: 'euler', label: 'Methods compared', idea: 'A ball on a spring should go round the same circle for ever. The computer walks in short straight steps, and with a bad method the ball drifts away.', plots: ['a'], set: {}, examples: [
      { id: 'semi', label: 'Semi-implicit Euler: energy stays put', controls: ['m', 'h'], set: { m: 'semi' } },
      { id: 'rk4big', label: 'RK4 with h = 0.5: still on the circle', controls: ['m', 'h'], set: { m: 'rk4', h: 0.5 } },
    ] },
    { id: 'stability', label: 'Stability', idea: 'Three cups cool down. One follows nature, two follow a method with steps. If the steps are too long, one cup does not cool: it swings wildly.', plots: ['a'], set: {}, examples: [
      { id: 'edge', label: 'h = 2/|λ|: explicit Euler on the edge', controls: ['hs'], set: { hs: 0.2 } },
      { id: 'blow', label: 'h = 0.3: explicit blows up, implicit decays', controls: ['hs'], set: { hs: 0.3 } },
    ] },
    { id: 'order', label: 'Order of accuracy', idea: 'One full turn must end where it began. Halve the step: the gap shrinks twice with a simple method, sixteen times with a good one.', plots: ['a'], set: {}, examples: [{ id: 'cost', label: 'Equal work: RK4 wins anyway', controls: ['ho'], set: { ho: 0.4 } }] },
  ],
  controls: [
    { title: 'Oscillator x″ = −x', show: (s) => s.case === 'euler', items: [{ id: 'm', label: 'Method', type: 'select', options: MOPT }, { id: 'h', label: 'Step h', unit: '', min: 0.01, max: 1, log: true }] },
    { title: 'Decay y′ = λy', show: (s) => s.case === 'stability', items: [{ id: 'k', label: 'Rate |λ|', unit: '1/s', min: 1, max: 50, log: true }, { id: 'hs', label: 'Step h', unit: 's', min: 0.005, max: 1, log: true }] },
    { title: 'Step', show: (s) => s.case === 'order', items: [{ id: 'ho', label: 'Step h (marked)', unit: '', min: 0.001, max: 0.5, log: true }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(), circ = samples(0, TAU, 91);
    C.on('euler', (g) => ({ c: createCircuit(k, { parent: g }), p: createPlate(k, { parent: g, id: 'pl' }), s: k.spring({ parent: g, turns: 12, r: 0.13 }), e: createColumns(k, { parent: g, id: 'en', n: 2 }) })); C.on('stability', (g) => ({ c: createCircuit(k, { parent: g }), p: createPlate(k, { parent: g, id: 'pl' }) })); C.on('order', (g) => ({ c: createCircuit(k, { parent: g, tubes: 3000 }), p: ORD.map((m) => createPlate(k, { parent: g, id: `o${m}` })) }));
    const run = (m, h, t) => once(`${m},${h},${t}`, () => integrate(m, h, t)), ring = (P, c, w = 0.018) => P.line(c, circ.map(Math.cos), circ.map(Math.sin), '--c-ref', w, 0.15);
    const draw = {
      euler(S, t) {
        const R = run(state.m, state.h, T), c = S.c, P = S.p, M = 2.4, col = COL[state.m], f = Math.min(R.t.length - 1.001, t / (D - 1) * T / state.h), i = Math.floor(f), u = f - i, x = mix(R.x[i], R.x[i + 1], u), y = -mix(R.v[i], R.v[i + 1], u), now = T * Math.min(1, t / (D - 1)), E = energy(x, y), out = !P.inside(x, y) && Math.max(Math.abs(x), Math.abs(y)) > M; P.set(-1.9, 0, 5.2, 5.2, [-M, M], [-M, M], { title: '' }).paint('', null); c.begin(); ring(P, c, 0.025);
        const n = Math.max(0, i - Math.ceil(7 / state.h)), st = Math.max(1, Math.ceil((i - n) / 250)), px = [], py = []; for (let j = n; j <= i; j += st) { px.push(R.x[j]); py.push(-R.v[j]); } px.push(x); py.push(y); P.line(c, px, py, col, 0.03, 0); if (state.h >= 0.08) P.dots(c, px.slice(0, -1).map((v, j) => [v, py[j]]), col, 0.06, -0.05); P.dots(c, [[Math.cos(now), Math.sin(now)]], '--c-ref', 0.13, 0); P.dots(c, [[0, 0]], '--c-south', 0.1, 0); P.dots(c, [[x, y]], col, 0.18, -0.2); if (out) c.text('gone', P.X(0), P.Z(M - 0.4), '--c-north'); c.end();
        S.s.object ? (S.s.object.visible = !out) : 0; if (!out) S.s.between([P.X(0), 0, P.Z(0)], [P.X(x), -0.1, P.Z(y)]); S.e.set(2.3, -1.9, 3.6, Math.max(1, E), [['at the start', 0.5, '--c-ref'], ['now', E, col]], '', 1.5); k.say('ent', 'energy', 3.05, 0, 2.35); const es = R.x.map((v, j) => energy(v, R.v[j])), mx = Math.min(4, Math.max(1, ...es)); plots.a.draw({ xlim: [0, T], ylim: [0, mx], cursor: now, series: [{ x: R.t, y: es, color: col, label: 'energy vs time (s): this method' }, { x: [0, T], y: [0.5, 0.5], color: '--ink-dim', dash: [5, 4], label: 'nature' }] });
        const drift = 100 * (E / 0.5 - 1); hud.set('a', `${METHODS[state.m].label}, step ${fmt(state.h)}, after ${fmt(now / TAU, 2)} turns: energy ${drift < 0 ? '−' : '+'}${fmt(Math.abs(drift), 2)} %`, Math.abs(drift) < 3 ? 'good' : 'bad'); hud.set('b', { euler: 'Euler walks straight on in the direction of the start of the step. On a circle, straight on is always outwards: the energy grows by the factor 1 + h² at every step.', semi: 'First the new speed, then the new place with that new speed. The errors now cancel over a turn: the path is a little squashed, but it never drifts.', heun: 'Try a step, look at the direction there too, and take the average of the two directions. The drift is much slower.', rk4: 'Look at four directions along the step and mix them 1 : 2 : 2 : 1. Even with few steps per turn the ball stays on the circle.'.replace(/ : /g, '-') }[state.m]);
      },
      stability(S, t) {
        const lam = -state.k, h = state.hs, z = h * lam, n = 8, Tm = n * h, f = Math.min(n, t / (D - 2) * n), i = Math.floor(f), ex = decay('explicit', lam, h, Tm), im = decay('implicit', lam, h, Tm), c = S.c, P = S.p, M = 1.5, zero = -0.3, H = 1.45; c.begin(); const now = f * h, V = [['nature', Math.exp(lam * now), '--c-ref'], ['Euler', ex.y[i], '--c-north'], ['implicit Euler', im.y[i], '--c-v']];
        c.tube([-6, 0.3, zero], [-1.3, 0.3, zero], 0.025, '--c-ref'); c.text('room', -6.1, zero, '', 1); V.forEach(([name, v, col], j) => { const x = -5.3 + j * 1.65, w = cut(v, M); c.block([x, 0, zero + H * w / 2], 0.8, 0.5, Math.max(0.03, H * Math.abs(w)), col); c.text(name, x, 2.35, col); c.text(Math.abs(v) < 1e-3 ? '≈ 0' : fmt(v, 3), x, zero + H * w + (w < 0 ? -0.25 : 0.25), col); });
        P.set(2.6, 0, 6.4, 4.5, [0, Tm], [-M, M], { title: 'how much warmer than the room', x: `time, one dot every ${fmt(h)} s` }).paint('', null); const ts = samples(0, Tm, 160); P.line(c, [0, Tm], [0, 0], '--c-ref', 0.015, 0.2); P.line(c, ts, ts.map((v) => Math.exp(lam * v)), '--c-ref', 0.035, 0.1); for (const [q, col] of [[ex, '--c-north'], [im, '--c-v']]) { P.line(c, q.t.slice(0, i + 1), q.y.slice(0, i + 1), col, 0.03, 0); P.dots(c, q.t.slice(0, i + 1).map((v, j) => [v, q.y[j]]), col, 0.1, -0.1); } c.end();
        const zs = samples(-4, 0, 200), g = growth.explicit(z), ok = Math.abs(g) < 1 - 1e-9, edge = Math.abs(Math.abs(g) - 1) < 1e-9; plots.a.draw({ xlim: [-4, 0], ylim: [0, 3], cursor: Math.max(-4, z), series: [{ x: zs, y: zs.map((v) => Math.abs(growth.explicit(v))), color: '--c-north', label: 'size after one step vs h·λ: Euler' }, { x: zs, y: zs.map(growth.implicit), color: '--c-v', label: 'implicit Euler' }, { x: [-4, 0], y: [1, 1], color: '--ink-dim', dash: [5, 4], label: 'neither cools nor grows' }] });
        hud.set('a', `Each Euler step multiplies by 1 − ${fmt(-z)} = ${fmt(g)}: ${ok ? (g < 0 ? 'it jumps past room temperature, but calms down' : 'it cools') : edge ? 'it jumps back and forth for ever' : 'it swings wider and wider'}`, ok ? 'good' : 'bad'); hud.set('b', `Euler needs steps shorter than 2/|λ| = ${fmt(2 / state.k)} s. Implicit Euler uses the direction at the end of the step: it divides by 1 + ${fmt(-z)} and is calm for any step. Problems with fast and slow parts (stiff ones) need this.`);
      },
      order(S, t) {
        const c = S.c, h = state.ho, u = clamp((t % D) / (D - 4)), M = 1.75, w = 2.7; c.begin(); const gap = {}, rows = ORD.map((m, i) => { const P = S.p[i], a = run(m, h, TAU), b = run(m, h / 2, TAU), x = -4.5 + i * 3; P.set(x, 0.75, w, w, [-M, M], [-M, M], { title: METHODS[m].label }).paint('', null); ring(P, c); for (const [R, col, r] of [[a, COL[m], 0.03], [b, '--accent', 0.02]]) { const n = Math.max(1, Math.floor(u * (R.t.length - 1))), s = Math.max(1, Math.ceil(n / 160)), px = [], py = []; for (let j = 0; j <= n; j += s) { px.push(R.x[j]); py.push(-R.v[j]); } if ((px.length - 1) * s < n) { px.push(R.x[n]); py.push(-R.v[n]); } P.line(c, px, py, col, r, col === '--accent' ? -0.1 : 0); P.dots(c, [[px.at(-1), py.at(-1)]], col, 0.09, -0.15); } const e = [globalError(m, h), globalError(m, h / 2)]; gap[m] = e; return [x, e, m]; });
        rows.forEach(([x, e, m]) => { e.forEach((v, j) => { const L = 2.5 * clamp((Math.log10(v) + 12) / 13), z = -1.2 - j * 0.42; c.block([x - 1.3 + L / 2, 0, z], Math.max(0.03, L), 0.3, 0.26, j ? '--accent' : COL[m]); }); c.text(`${sci(e[0])} → ${sci(e[1])}`, x, -2.02).text(`÷ ${fmt(e[0] / e[1], 2)}`, x, -2.4, '--c-v'); }); c.end();
        const lh = HS.map(Math.log10), E = once('E', () => Object.fromEntries(ORD.map((m) => [m, HS.map((v) => Math.log10(globalError(m, v) + 1e-16))]))); plots.a.draw({ xlim: [-3, -0.3], ylim: [-14, 1], cursor: Math.log10(h), series: ORD.map((m, i) => ({ x: lh, y: E[m], color: COL[m], label: i ? METHODS[m].label : `log₁₀ of the gap vs log₁₀ of the step: ${METHODS[m].label}` })) });
        hud.set('a', `Step ${fmt(h)}, then ${fmt(h / 2)}: Euler gains ${fmt(gap.euler[0] / gap.euler[1], 2)} times, Runge–Kutta ${fmt(gap.rk4[0] / gap.rk4[1], 2)} times`); hud.set('b', `Gap ∝ hᵖ, with p the order of the method: 1, 1, 2 and 4. The second one looks better than it is, because its errors cancel over a full turn. Bars: log scale. Runge–Kutta needs 4 looks per step, and still wins by far.`);
      },
    };
    return C.run(draw, { euler: D, stability: D, order: D });
  },
};
