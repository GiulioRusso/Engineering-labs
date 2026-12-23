// Feedback with a cart that must stand on a mark: the error that is left at the end, by type of plant and of input;
// and the root locus, where turning up the gain makes the cart faster, then nervous, then wild.
import { createKit, KITCAMS, clamp, fmt, mod } from '../../lib/viz/kit.js';
import { createCart, createFlag, createPlane, cpx as cx } from '../scene.js';
import { roots, polyscale, closedLoop, errorTF, simulate, step, stepInfo, polyadd } from '../tf.js';
import { TYPES, PLANTS, INPUT, ssError } from './model.js';

const cpx = cx(fmt), OUT = '--c-B', REF = '--c-v', ERR = '--c-north', FORCE = '--c-F', DT = 5e-3, TE = 12, TL = 24;
const thing = ['a cart held by a spring', 'a free cart', 'a free cart, with integral action'];

export default {
  id: 'feedback', title: 'Feedback', size: 6, plain: true, cam: 'front', cameras: KITCAMS, duration: 12,
  defaults: { type: 0, input: 'step', K: 5, plant: 'p3' },
  cases: [
    { id: 'error', label: 'Steady-state error', idea: 'The motor pushes in proportion to the error. If a spring pulls back, some error must stay, or nothing would push against the spring.', plots: ['y'], examples: [
      { id: 'gain', label: 'More gain: smaller error', controls: ['K'], set: { K: 20 } }, { id: 't1', label: 'No spring (type 1): no error', controls: ['K'], set: { type: 1 } }, { id: 'ramp1', label: 'The mark moves away: a steady lag', controls: ['K'], set: { type: 1, input: 'ramp' } }, { id: 'ramp0', label: 'Spring and moving mark: left behind', controls: ['K'], set: { input: 'ramp' } }, { id: 'para2', label: 'Type 2: even an accelerating mark', controls: ['K'], set: { type: 2, input: 'parabola' } },
    ] },
    { id: 'locus', label: 'Root locus', cam: 'flat', set: { K: 0.2 }, idea: 'Turn up the gain and the poles walk along fixed paths. The cart gets quicker, then it swings, and past the red line it runs wild.', plots: ['y'], examples: [
      { id: 'meet', label: 'K ≈ 0.63: the poles meet', controls: ['K'], set: { K: 0.631 } }, { id: 'under', label: 'K = 2: it swings', controls: ['K'], set: { K: 2 } }, { id: 'edge', label: 'K = 12: on the edge', controls: ['K'], set: { K: 12 } }, { id: 'unstable', label: 'K = 20: wild', controls: ['K'], set: { K: 20 } }, { id: 'zero', label: 'A zero pulls the paths to the left', controls: ['K'], set: { plant: 'zero', K: 10 } }, { id: 'two', label: 'Only two poles: never wild', controls: ['K'], set: { plant: 'p2', K: 50 } },
    ] },
  ],
  controls: [
    { title: 'Loop', items: [
      { id: 'K', label: 'Gain K', unit: '', min: 0.1, max: 50, log: true },
      { id: 'type', label: 'Cart', type: 'segmented', options: [[0, 'Spring'], [1, 'Free'], [2, 'Free + ∫']], show: (s) => s.case === 'error' }, { id: 'input', label: 'The mark', type: 'segmented', options: [['step', 'Jumps'], ['ramp', 'Moves'], ['parabola', 'Speeds up']], show: (s) => s.case === 'error' },
      { id: 'plant', label: 'Motor and cart G(s)', type: 'select', options: Object.entries(PLANTS).map(([q, v]) => [q, v.label]), show: (s) => s.case === 'locus' },
    ] },
  ],
  plots: [{ id: 'y', title: '', xLabel: 't', xUnit: 's', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, Z = -1.7, k = createKit(ctx, { floor: Z }), C = k.cases(), memo = {}, once = (id, key, f) => (memo[id]?.key === key ? memo[id].v : (memo[id] = { key, v: f() }).v);
    const track = (g) => [0, 1].map(() => k.rod({ parent: g, r: 0.035, color: '--c-ref', metal: 0.6 }));
    const rails = (r) => r.forEach((q, i) => q.between([-6.4, i ? 0.45 : -0.45, Z + 0.02], [6.4, i ? 0.45 : -0.45, Z + 0.02]));
    C.on('error', (g) => ({ rail: track(g), cart: createCart(k, { parent: g }), flag: createFlag(k, { parent: g, color: REF }), wall: k.block({ parent: g, size: [0.3, 1.6, 1.4], color: '--c-south' }), sp: k.spring({ parent: g, turns: 14, r: 0.17, color: '--ink' }), F: k.vector(FORCE, 0.06, g), gap: k.curve({ parent: g, max: 6, width: 3.4, color: ERR }), posts: Array.from({ length: 9 }, () => k.block({ parent: g, size: [0.09, 0.09, 0.7], color: '--c-ref' })) }));
    C.on('locus', (g) => ({ rail: track(g), cart: createCart(k, { parent: g }), flag: createFlag(k, { parent: g, color: REF }), stop: [0, 1].map(() => k.block({ parent: g, size: [0.22, 1.3, 0.7], color: '--c-south' })), pl: createPlane(k, { parent: g }), path: k.curve({ parent: g, max: 1600, width: 2, color: '--c-E' }) }));

    const draw = {
      error(S, t) {
        const G = TYPES[state.type], K = state.K, u = INPUT[state.input], R = once('e', `${state.type},${state.input},${K}`, () => { const L = { num: polyscale(G.num, K), den: G.den }; return { y: simulate(closedLoop(L), u, TE, DT).y, T: roots(closedLoop(L).den) }; }), y = R.y[clamp(Math.round(t / DT), 0, R.y.length - 1)] ?? 0, r = u(t), e = r - y, moving = state.input !== 'step', want = ssError(state.type, state.input, K), U = moving ? 1.5 : 3.6, home = moving ? 3 : -0.6 + U * r, xc = moving ? home - U * e : -0.6 + U * y, wx = moving ? Math.max(-7.5, home - U * r - 3.4) : -4.6, front = Z + 0.45; rails(S.rail); S.flag.set(home, 0.75, Z); const cx2 = Math.max(-6.2, xc); S.cart.set(cx2, 0, Z, moving ? U * y : cx2);
        S.wall.show(state.type === 0); S.sp.object.visible = state.type === 0; if (state.type === 0) { S.wall.set(wx, 0, Z + 0.7); S.sp.between([wx + 0.15, 0, front], [cx2 - 0.75, 0, front]); } const f = K * e, fl = clamp(Math.abs(f) * 0.3, 0, 2.2); S.F.set([cx2 + 0.75 * Math.sign(f || 1), -0.5, front], [Math.sign(f) || 1, 0, 0], fl); const zg = Z + 1.45; S.gap.segments(Math.abs(home - cx2) > 0.02 ? [cx2, -0.5, zg, home, -0.5, zg, cx2, -0.5, zg - 0.1, cx2, -0.5, zg + 0.1, home, -0.5, zg - 0.1, home, -0.5, zg + 0.1] : []);
        S.posts.forEach((p, i) => { p.show(moving); if (moving) p.set(-6.4 + mod(i * 1.6 - U * r, 14.4), 1.5, Z + 0.35); }); k.say('r', 'mark', home + 0.95, 0.75, Z + 1.35, REF); k.say('e', `error ${fmt(e, 2)} m`, (cx2 + home) / 2, -0.5, zg + 0.5, ERR); k.say('f', fl > 0.1 ? 'push = K · error' : '', cx2 + (0.75 + fl / 2) * Math.sign(f || 1), -0.5, front - 0.28, FORCE); k.say('m', moving ? 'we ride along with the mark; the posts stand still' : '', 0, 1.5, Z + 1.25 + 0.9);
        hud.set('a', `${thing[state.type]}: error left at the end ${Number.isFinite(want) ? `${fmt(want)} m` : 'grows without limit'}`, want === 0 ? 'good' : Number.isFinite(want) ? '' : 'bad'); hud.set('b', state.type === 0 && state.input === 'step' ? `1 / (1 + K) = 1 / ${fmt(1 + K)} = ${fmt(100 / (1 + K))} %` : want === 0 ? 'the push stops only when the error is zero' : Number.isFinite(want) ? (state.type === 1 ? `to keep moving it needs a steady push: error 1 / K = ${fmt(want)} m` : `error 2 / K = ${fmt(want)} m`) : 'it can never keep up'); const T = Array.from({ length: 300 }, (_, i) => TE * i / 299), top = moving ? u(TE) : 1.7; plots.y.draw({ xlim: [0, TE], ylim: [0, top], cursor: t, series: [{ x: T, y: T.map(u), color: REF, dash: [4, 3], label: 'mark (m) vs time (s)' }, { x: T, y: T.map((v) => clamp(R.y[Math.round(v / DT)] ?? 0, -99, 199)), color: OUT, label: 'cart (m)' }] });
      },
      locus(S, t) {
        const G = PLANTS[state.plant], K = state.K, R = once('l', `${state.plant},${K}`, () => { const T = closedLoop({ num: polyscale(G.num, K), den: G.den }); return { y: step(T, TL, DT).y, P: roots(T.den), info: stepInfo(step(T, 60, 0.01), 1) }; }), half = TL / 2, at = (v) => clamp(R.y[clamp(Math.round(v / DT), 0, R.y.length - 1)] ?? 0, -1e4, 1e4), raw = t < half ? at(t) : at(half) + (at(t) - at(half)) - at(t - half), un = R.P.some((p) => p[0] > 1e-6), edge = !un && R.P.some((p) => Math.abs(p[0]) < 1e-4), y = un && t > half ? at(t - half) : raw, U = 2.1, x0 = -4.7; rails(S.rail); S.rail.forEach((q, i) => q.between([-6.6, i ? 0.45 : -0.45, Z + 0.02], [-0.4, i ? 0.45 : -0.45, Z + 0.02])); const goal = t < half || un ? 1 : 0; S.flag.set(x0 + U * goal, 0.75, Z); S.cart.set(clamp(x0 + U * y, -5.6, -1.4), 0, Z); S.stop[0].set(-6.6, 0, Z + 0.35); S.stop[1].set(-0.42, 0, Z + 0.35);
        S.pl.place({ x: 4.4, y: 0.2, z: 0.75, u: 0.72, re: [-5, 1.5], im: [-3.4, 3.4] }); S.pl.poles(R.P, '--accent'); S.pl.ghosts(G.poles); S.pl.zeros(G.zeros); once('path', state.plant, () => { const n = 500, s = []; let old = null; for (let i = 0; i < n; i++) { let q = roots(polyadd(G.den, polyscale(G.num, 1e-3 * 1e6 ** (i / (n - 1))))); if (old) { const left = [...q]; q = old.map((o) => { let b = 0; left.forEach((v, j) => { if (Math.hypot(v[0] - o[0], v[1] - o[1]) < Math.hypot(left[b][0] - o[0], left[b][1] - o[1])) b = j; }); return left.splice(b, 1)[0]; }); q.forEach((v, j) => { if (S.pl.inside(v) && S.pl.inside(old[j])) s.push(...S.pl.at(...old[j], 0.02), ...S.pl.at(...v, 0.02)); }); } old = q; } S.path.segments(s); return 1; });
        k.say('m', 'mark', x0 + U * goal + 0.3, 0.75, Z + 1.75, REF); k.say('g', 'grey: poles with K = 0', S.pl.at(-3.4, 2.9)[0], 0, S.pl.at(0, 2.9)[2]); k.say('k', un && Math.abs(y) > 1.9 ? 'out of control' : '', -3.4, 0, Z + 2.2, ERR); const pair = R.P.filter((p) => p[1] > 1e-6).sort((a, b) => b[0] - a[0])[0]; hud.set('a', `closed-loop poles at ${R.P.filter((p) => p[1] >= 0).map(cpx).join(', ')}`); hud.set('b', edge ? 'exactly on the red line: it swings for ever' : un ? 'a pole is on the right: the swings grow' : pair ? `it goes ${fmt(R.info.overshoot, 2)} % too far, then settles` : 'no swing: all poles on the real axis', un || edge ? 'bad' : 'good'); const T = Array.from({ length: 300 }, (_, i) => half * i / 299), tt = t < half ? t : t - half; plots.y.draw({ xlim: [0, half], ylim: un ? [-3, 5] : [0, 2.05], cursor: un || t < half ? tt : null, series: [{ x: T, y: T.map((v) => clamp(at(v), -30, 30)), color: OUT, label: 'cart vs time (s)' }, { x: [0, half], y: [1, 1], color: REF, dash: [4, 3], label: 'mark' }] });
      },
    };
    return C.run(draw, { error: TE, locus: TL });
  },
};
