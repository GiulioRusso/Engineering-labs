// Calculus with a lift and a tank: the slope of its height curve is what the speedometer reads, the area under a flow
// curve is the water in the tank, and a Taylor polynomial is a wire bent to copy a curve near one point.
import { createKit, KITCAMS, clamp, smooth, fmt, samples } from '../../lib/viz/kit.js';
import { createKnob } from '../../lib/viz/knob.js';
import { createBoard } from '../scene.js';
import { FUNCS, f, df, integral, riemann, taylor } from './model.js';

const FN = '--c-B', TAN = '--c-F', SEC = '--c-E', GOOD = '--c-v', BAD = '--c-north', WATER = '--c-B', X = [-5, 5], Y = [-3, 3.5];
const cl = (v) => clamp(v, -4.5, 4.5);

export default {
  id: 'calculus', title: 'Derivative, integral, Taylor', size: 6, plain: true, cam: 'front', cameras: KITCAMS, duration: 12,
  defaults: { fn: 'sq', x0: 1, h: 2, a: 0, b: 3, n: 6, rule: 'left', N: 5 },
  cases: [
    { id: 'derivative', label: 'Derivative', idea: 'A lift moves up and down; the curve is its height as time passes. Compare its height at two moments: the closer they are, the better you know its speed right now. That speed is the slope.', plots: ['df'], examples: [
      { id: 'limit', label: 'h → 0: the tangent', controls: ['h'], set: { h: 0.02 } },
      { id: 'flat', label: 'At the bottom: slope 0', controls: ['x0'], set: { x0: 0, h: 1 } },
      { id: 'sin', label: 'sin′ = cos', controls: ['x0'], set: { fn: 'sin', x0: 0, h: 1.5 } },
      { id: 'peak', label: 'Top of sin: slope 0', controls: ['x0'], set: { fn: 'sin', x0: 1.5708, h: 1.5 } },
      { id: 'exp', label: 'Exponential: the higher, the faster', controls: ['x0'], set: { fn: 'exp', x0: 1, h: 1 } },
    ] },
    { id: 'integral', label: 'Integral', idea: 'The curve is how fast water runs in. In a short time it adds flow × time, one thin strip. All the strips together, the area, are the water in the tank.', plots: ['err'], examples: [
      { id: 'many', label: 'More strips: n = 50', controls: ['n'], set: { n: 50 } },
      { id: 'mid', label: 'Midpoint rule', controls: ['n', 'rule'], set: { rule: 'mid' } },
      { id: 'trap', label: 'Trapezoids', controls: ['n', 'rule'], set: { rule: 'trap' } },
      { id: 'signed', label: 'sin over a full turn: 0', controls: ['b'], set: { fn: 'sin', a: -1.5708, b: 4.7124, n: 24, rule: 'mid' } },
    ] },
    { id: 'taylor', label: 'Taylor', idea: 'Bend a wire to copy the curve at one point: first its height, then its slope, then its bend. Every term makes the copy good a little further away.', plots: [], examples: [
      { id: 'n3', label: 'Order 3', controls: ['N'], set: { fn: 'sin', x0: 0, N: 3 } },
      { id: 'n9', label: 'Order 9: a wide fit', controls: ['N'], set: { fn: 'sin', x0: 0, N: 9 } },
      { id: 'exp', label: 'Exponential', controls: ['N'], set: { fn: 'exp', x0: 0, N: 4 } },
      { id: 'fail', label: 'Far from x₀ it fails', controls: ['N'], set: { fn: 'gauss', x0: 0, N: 8 } },
    ], set: { fn: 'sin', x0: 0 } },
  ],
  controls: [
    { title: 'Moment', show: (s) => s.case === 'derivative', items: [
      { id: 'h', label: 'Time between the two looks, h', unit: '', min: 0.02, max: 3, log: true }, { id: 'x0', label: 'Moment x₀', unit: '', min: -4.5, max: 4.5, step: 0.01 },
    ] },
    { title: 'Strips', show: (s) => s.case === 'integral', items: [
      { id: 'n', label: 'Strips n', unit: '', min: 1, max: 100, step: 1, log: true }, { id: 'rule', label: 'Height of each strip', type: 'segmented', options: [['left', 'Left'], ['mid', 'Middle'], ['right', 'Right'], ['trap', 'Slanted']] },
      { id: 'a', label: 'From a', unit: '', min: -4.5, max: 4.5, step: 0.01 }, { id: 'b', label: 'To b', unit: '', min: -4.5, max: 4.8, step: 0.01 },
    ] },
    { title: 'Copy', show: (s) => s.case === 'taylor', items: [
      { id: 'N', label: 'Highest order N', unit: '', min: 0, max: 15, step: 1 }, { id: 'x0', label: 'Where to copy, x₀', unit: '', min: -4.5, max: 4.5, step: 0.01 },
    ] },
    { title: 'Curve', items: [{ id: 'fn', label: 'f(x)', type: 'select', options: Object.entries(FUNCS).map(([k, v]) => [k, v.label]) }] },
  ],
  plots: ['df', 'err'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots, scene } = ctx, k = createKit(ctx, { floor: -2.9 }), C = k.cases(), BOARD = [-5.6, 2.4, -2.3, 2.5], WIDE = [-5.2, 5.2, -2.3, 2.7];
    const base = (g) => ({ bd: createBoard(k, { parent: g }), f: k.curve({ parent: g, max: 450, width: 3.6, color: FN }) });
    C.on('derivative', (g) => ({ ...base(g), tan: k.curve({ parent: g, max: 420, width: 2, color: TAN, dashed: true }), sec: k.curve({ parent: g, max: 420, width: 3, color: SEC }), tri: k.curve({ parent: g, max: 2, width: 2.2, color: SEC, dashed: true }), q: k.ball({ parent: g, r: 0.1, color: SEC, shadow: 0 }), rail: [0, 1].map(() => k.rod({ parent: g, r: 0.04, color: '--c-ref', metal: 0.6 })), lift: k.block({ parent: g, size: [0.95, 0.7, 0.5], color: FN }), ghost: k.block({ parent: g, size: [0.95, 0.7, 0.5], color: SEC }), level: k.curve({ parent: g, max: 2, width: 1.4, color: '--c-ref', dashed: true }), dial: k.dial({ parent: g, at: [4.9, -0.3, 0.7], r: 0.85, ticks: [0, 0.25, 0.75] }) }));
    C.on('integral', (g) => ({ ...base(g), bars: k.bars({ parent: g, n: 100, depth: 0.12 }), slant: k.curve({ parent: g, max: 400, width: 1.6, color: SEC }), tank: k.box({ parent: g, color: '--c-ref', opacity: 0.08 }), water: k.block({ parent: g, size: [1.7, 1.1, 1], color: WATER }), mark: k.curve({ parent: g, max: 1, width: 2.4, color: GOOD }), jet: k.rod({ parent: g, color: WATER }), pipe: k.block({ parent: g, size: [0.5, 0.4, 0.3], color: '--c-south', metal: 0.5 }), now: k.curve({ parent: g, max: 1, width: 1.6, color: '--ink' }) }));
    C.on('taylor', (g) => ({ ...base(g), ok: k.box({ parent: g, color: GOOD, opacity: 0.12 }), wire: k.curve({ parent: g, max: 820, width: 3.6, color: TAN }), old: k.curve({ parent: g, max: 820, width: 1.3, color: '--c-ref' }) }));
    const knob = createKnob(scene, '--accent', 0.13); k.keep(knob);
    ctx.handles.add({ object: knob.group, axes: 'x', hint: 'Drag along the curve', get: () => knob.get(), set: ([x]) => { const w = state.case === 'taylor' ? WIDE : BOARD; state.x0 = cl(X[0] + (x - w[0]) * 10 / (w[1] - w[0])); ctx.requestUpdate(); ctx.panelSync(); } });
    const xs = samples(...X, 300);

    const draw = {
      derivative(S, t) {
        const K = state.fn, F = (x) => f(K, x), x0 = state.x0, u = (t % 10) / 10, h = state.h * (0.01 + 0.99 * (1 - smooth((u - 0.12) / 0.5)) + 0.99 * smooth((u - 0.88) / 0.12)), x1 = x0 + h, y0 = F(x0), y1 = F(x1), s = df(K, x0), q = (y1 - y0) / h, B = S.bd.place({ x: X, y: Y, at: BOARD }, { titles: ['time x', 'height f(x)'] }); S.f.segments(B.fn(F));
        S.tan.segments(B.line(s, y0 - s * x0, 0.05)); S.sec.segments(B.line(q, y0 - q * x0, 0.08)); S.tri.segments(B.inside([x1, y1]) ? [...B.at(x0, y0, 0.09), ...B.at(x1, y0, 0.09), ...B.at(x1, y0, 0.09), ...B.at(x1, y1, 0.09)] : []); const p = B.at(x0, y0, 0.12), z = clamp(y0, ...Y), z1 = clamp(y1, ...Y); knob.group.visible = true; knob.set(p); S.q.show(B.inside([x1, y1])); if (B.inside([x1, y1])) S.q.set(...B.at(x1, y1, 0.12)); const wide = h > 0.45 && B.inside([x1, y1]); k.say('h', wide ? `h = ${fmt(h, 2)}` : '', ...B.at((x0 + x1) / 2, y0 - 0.25, 0.1), SEC); k.say('dy', wide && Math.abs(y1 - y0) > 0.3 ? `Δf = ${fmt(y1 - y0, 2)}` : '', ...B.at(x1 + 0.65, (y0 + y1) / 2, 0.1), SEC);
        const lx = 3.4, H = (v) => B.at(0, v)[2]; S.rail.forEach((r, i) => r.between([lx + (i ? 0.6 : -0.6), 0.2, -2.9], [lx + (i ? 0.6 : -0.6), 0.2, 2.8])); S.lift.set(lx, 0, H(z)); S.ghost.set(lx, 0.05, H(z1)).fade(0.35); S.level.segments([...p, lx - 0.5, -0.1, H(z)]); k.say('now', 'now', lx, -0.4, H(z)); k.say('then', wide && Math.abs(z1 - z) > 0.4 ? 'after h' : '', lx, -0.4, H(z1), SEC);
        S.dial.set({ hand: 0.5 * Math.atan(q) / Math.PI * 1.0, at: ['0', '', ''], text: `speed ${fmt(q, 3)}` }); hud.set('a', `Δf / h = ${fmt(y1 - y0, 4)} / ${fmt(h, 3)} = ${fmt(q, 5)}`); hud.set('b', `true speed now, the slope f′(${fmt(x0)}) = ${fmt(s, 5)}`, Math.abs(q - s) < 0.02 ? 'good' : ''); plots.df.draw({ xlim: X, cursor: x0, series: [{ x: xs, y: xs.map((x) => df(K, x)), color: TAN, label: 'slope f′(x) at every moment vs x' }], markers: [{ x: x0, y: s, color: TAN, r: 4 }, { x: x0, y: q, color: SEC, r: 4 }] });
      },
      integral(S, t) {
        const K = state.fn, F = (x) => f(K, x), a = Math.min(state.a, state.b), b = Math.max(state.a, state.b, a + 0.05), n = state.n, w = (b - a) / n, R = state.rule, B = S.bd.place({ x: X, y: Y, at: BOARD }, { titles: ['time x', 'flow f(x)'] }), u = clamp((t % 14 - 0.5) / 10), x = a + (b - a) * u; S.f.segments(B.fn(F)); const G = ctx.cssVar(SEC), N = ctx.cssVar(BAD), hs = (i) => { const p = a + i * w; return R === 'left' ? [F(p), F(p)] : R === 'right' ? [F(p + w), F(p + w)] : R === 'mid' ? [F(p + w / 2), F(p + w / 2)] : [F(p), F(p + w)]; }; let sum = 0, flow = 0; const sl = [];
        for (let i = 0; i < n; i++) { const [p, q] = hs(i), m = (p + q) / 2, on = clamp((x - a - i * w) / w); sum += (p + (q - p) * on / 2) * on * w; if (x >= a + i * w && x < a + (i + 1) * w) flow = p + (q - p) * on; const v = clamp(m, ...Y), z0 = B.at(0, Math.min(0, v))[2], z1 = B.at(0, Math.max(0, v))[2]; S.bars.set(i, B.at(a + (i + on / 2) * w, 0)[0], -0.1, Math.max(1e-4, on * w * B.sx * (n > 40 ? 1 : 0.93)), z1 - z0, m < 0 ? N : G, z0); if (R === 'trap' && on > 0) sl.push(...B.at(a + i * w, clamp(p, ...Y), 0.2), ...B.at(a + (i + on) * w, clamp(p + (q - p) * on, ...Y), 0.2)); } S.bars.done(Math.min(n, Math.ceil(u * n))); S.slant.segments(sl); S.now.segments([...B.at(x, Y[0], 0.2), ...B.at(x, Y[1], 0.2)]);
        const ex = Number(integral(K, a, b, 2000).toFixed(4)), run = samples(0, 1, 60).map((v) => integral(K, a, Math.max(a + 1e-6, a + v * (b - a)), 100)), lo = Math.min(0, ...run, sum), hi = Math.max(...run, sum, 0.2) * 1.15, H = (v) => -2.7 + 3.6 * (v - lo + 0.12 * (hi - lo)) / (1.12 * (hi - lo)), tx = 4.3; S.tank.set(tx - 0.9, tx + 0.9, -0.6, 0.6, -2.85, 1.0); const zs = H(sum); S.water.set(tx, 0, (zs - 2.83) / 2).fade(0.8); S.water.mesh.scale.z = Math.max(0.01, zs + 2.83); const zm = H(ex); S.mark.segments([tx - 0.95, -0.66, zm, tx + 0.95, -0.66, zm]); k.say('m', `exact ${fmt(ex)}`, tx + 0.2, -0.66, zm + 0.2, GOOD); const run1 = u > 0 && u < 1; S.pipe.set(tx, 0, flow < 0 ? -2.72 : 1.75); if (run1 && Math.abs(flow) > 0.01) { const r = 0.03 + 0.05 * Math.sqrt(Math.abs(flow)); S.jet.mesh.visible = true; if (flow > 0) S.jet.between([tx, 0, 1.6], [tx, 0, zs]); else S.jet.between([tx, -0.75, -2.72], [tx + 0.9, -0.75, -2.88]); S.jet.mesh.scale.x = S.jet.mesh.scale.z = r; } else S.jet.show(false);
        k.say('q', run1 ? (flow < 0 ? 'flows out' : 'flows in') : '', tx + 0.9, 0, flow < 0 ? -3.1 : 1.75, flow < 0 ? BAD : WATER); const total = riemann(K, a, b, n, R); hud.set('a', `water added so far: ${fmt(sum, 4)}; all ${n} strips: ${fmt(total, 5)}`); hud.set('b', `exact ∫ f dx = ${fmt(ex, 5)}: the strips miss it by ${fmt(Math.abs(total - ex), 2)}`, Math.abs(total - ex) < 0.02 * Math.max(1, Math.abs(ex)) ? 'good' : ''); const ns = samples(1, 60, 60); plots.err.draw({ xlim: [1, 60], cursor: Math.min(60, n), series: [['left', SEC, 'error of left strips'], ['mid', TAN, 'middle strips'], ['trap', GOOD, 'slanted strips vs number of strips']].map(([r, c, l]) => ({ x: ns, y: ns.map((m) => Math.abs(riemann(K, a, b, m, r) - ex)), color: c, label: l })) });
      },
      taylor(S, t) {
        const K = state.fn, F = (x) => f(K, x), x0 = state.x0, N = state.N, T = 2 + 1.4 * (N + 1), at = clamp(((t / 16) * (T + 2) - 0.6) / 1.4, 0, N), i = Math.min(N, Math.floor(at)), v = smooth((at - i) * 1.6), P = taylor(K, x0, i), Q = taylor(K, x0, Math.min(N, i + 1)), G = (x) => P(x) + v * (Q(x) - P(x)), B = S.bd.place({ x: X, y: Y, at: WIDE }); S.f.segments(B.fn(F)); S.wire.segments(B.fn(G, 0.14, 800)); S.old.segments(i > 0 ? B.fn(taylor(K, x0, i - 1), 0.08, 800) : []); knob.group.visible = true; knob.set(B.at(x0, clamp(F(x0), ...Y), 0.18));
        let r = x0, l = x0; while (r < X[1] && Math.abs(G(r) - F(r)) < 0.1) r += 0.02; while (l > X[0] && Math.abs(G(l) - F(l)) < 0.1) l -= 0.02; r = Math.min(r, X[1]); l = Math.max(l, X[0]); S.ok.set(B.at(l, 0)[0], B.at(r, 0)[0], -0.25, 0.02, WIDE[2], WIDE[3]); const n = v > 0.5 ? Math.min(N, i + 1) : i; k.say('ok', 'good to within 0.1 here', B.at((l + r) / 2, 0)[0], -0.3, WIDE[2] + 0.25, GOOD); k.say('n', `order ${n}: ${['same height', 'same slope too', 'same bend too'][n] || `${n} derivatives match`}`, -3.6, -0.2, 3.0, TAN); k.say('f', FUNCS[K].label, 4.6, -0.2, 3.0, FN);
        hud.set('a', `the copy of order ${n} is good from x = ${fmt(l, 2)} to ${fmt(r, 2)}`, 'good'); hud.set('b', `error 1 away from x₀: ${fmt(Math.abs(Q(x0 + 1) - F(x0 + 1)), 2)}; 3 away: ${fmt(Math.abs(Q(x0 + 3) - F(x0 + 3)), 2)}`);
      },
    };
    return C.run(draw, { derivative: 10, integral: 14, taylor: 16 }, { reset: () => { knob.group.visible = false; } });
  },
};
