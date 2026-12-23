// Newton's laws on a slope: a block held or let go by friction, and the same block tied to a hanging mass.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createArrow, createCut, G as GOOD, B, E, I, R, F, DIM, DARK, deg } from '../scene.js';
import { solve, reposeAngle, G } from './model.js';

const S0 = 4, U = 1.45, H = 0.62, D = 3, FL = -2.4;

export default {
  id: 'incline', title: 'Newton’s laws on an incline', size: 6, plain: true, cam: 'front', cameras: KITCAMS, duration: D,
  defaults: { th: 35 * deg, m: 2, M: 0, mus: 0.5, muk: 0.4, pulley: false },
  cases: [
    { id: 'incline', label: 'Block on a slope', idea: 'Tilt the slope slowly. Friction holds the block with exactly the force that is needed, up to a limit. Past the limit it lets go, and the block slides.', plots: ['a'], set: { pulley: false, M: 0, th: 35 * deg, mus: 0.5, muk: 0.4 }, examples: [
      { id: 'below', label: 'At 20°: friction holds it', controls: ['th'], set: { th: 20 * deg } },
      { id: 'ice', label: 'On ice: μ ≈ 0.05', controls: ['th', 'mus', 'muk'], set: { th: 20 * deg, mus: 0.1, muk: 0.05 } },
      { id: 'steep', label: 'At 60°: hardly slowed', controls: ['th'], set: { th: 60 * deg } },
    ] },
    { id: 'pulley', label: 'Pulled by a hanging mass', idea: 'A rope ties the block to a hanging weight. They move together, with the same acceleration, and the rope pulls both with the same force.', plots: [], set: { pulley: true, th: 30 * deg, m: 2, M: 2, mus: 0.3, muk: 0.2 }, examples: [
      { id: 'balanced', label: 'Lighter weight: friction holds', controls: ['M'], set: { M: 1.5 } },
      { id: 'atwood', label: 'Vertical, no friction: Atwood', controls: ['m', 'M'], set: { th: 90 * deg, m: 1, M: 1.5, mus: 0, muk: 0 } },
    ] },
  ],
  controls: [
    { title: 'Slope', items: [
      { id: 'th', label: 'Angle θ', unit: '°', k: 1 / deg, min: 0, max: 90 * deg, step: deg },
      { id: 'M', label: 'Hanging mass', unit: 'kg', min: 0, max: 10, step: 0.1, show: (s) => s.pulley },
    ] },
    { title: 'Block and friction', fold: true, items: [
      { id: 'mus', label: 'Holding friction μs', unit: '', min: 0, max: 1, step: 0.01 },
      { id: 'muk', label: 'Sliding friction μk', unit: '', min: 0, max: 1, step: 0.01 },
      { id: 'm', label: 'Mass of the block', unit: 'kg', min: 0.5, max: 10, step: 0.1 },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: FL }), C = k.cases();
    C.on('incline pulley', (g) => ({ hill: createCut(k, { parent: g, d: 2, color: DARK }), skin: createCut(k, { parent: g, d: 2.02, color: DIM }), block: k.block({ parent: g, size: [H * 1.35, H * 1.35, H], color: B, metal: 0.2 }), wheel: k.wheel({ parent: g, color: DIM, knob: E }), rope: [0, 1].map(() => k.rod({ parent: g, r: 0.02, color: '--ink' })), load: k.block({ parent: g, color: I, metal: 0.3 }), W: createArrow(k, { parent: g, color: F, id: 'W' }), N: createArrow(k, { parent: g, color: B, id: 'N' }), f: createArrow(k, { parent: g, color: R, id: 'f' }), T: createArrow(k, { parent: g, color: I, id: 'T' }), T2: createArrow(k, { parent: g, color: I, id: 'T2' }), W2: createArrow(k, { parent: g, color: F, id: 'W2' }), arc: k.curve({ parent: g, max: 30, width: 2, color: '--ink' }) }));
    const slide = (S, t) => {
      const pul = state.case === 'pulley', p = { m: state.m, M: pul ? state.M : 0, th: state.th, mus: state.mus, muk: state.muk }, s = solve(p), c = Math.cos(state.th), n = Math.sin(state.th), L = S0 * U, x0 = -L * c / 2 - (pul ? 0.9 : 0), at = (q, h = 0) => [x0 + q * c - h * n, 0, FL + 0.04 + q * n + h * c], start = pul ? 1 : S0 - 0.55, end = pul && s.a > 0 ? S0 - 0.75 : 0.4, room = Math.abs(end - start), q = start + Math.sign(s.a) * Math.min(room, 0.5 * Math.abs(s.a) * Math.max(0, t - 0.6) ** 2), top = at(L), C0 = at(q * U, H / 2), y = -0.5;
      if (n > 0.02) { S.hill.cut([[x0, FL + 0.01], [top[0] + (c < 0.05 ? 0.5 : 0), FL + 0.01], [top[0] + (c < 0.05 ? 0.5 : 0), top[2] - 0.05]]); } else S.hill.show(false); S.skin.cut([at(0), at(L), at(L, -0.08), at(0, -0.08)].map((v) => [v[0], v[2]])); S.block.mesh.rotation.y = -state.th; S.block.set(...C0);
      S.wheel.show(pul); S.load.show(pul); S.rope.forEach((r) => r.show(pul)); const kf = 1.5 / s.W, u = [c, 0, n], v = [-n, 0, c], o = [C0[0], y, C0[2]]; S.W.set(o, [0, 0, -1], s.W * kf, `weight ${fmt(s.W)} N`); S.N.set(o, v, s.N * kf, s.N > 0.1 ? `surface ${fmt(s.N)} N` : ''); S.f.set(o, u.map((w) => w * Math.sign(s.f || 1)), Math.abs(s.f) * kf, Math.abs(s.f) > 0.05 ? `friction ${fmt(Math.abs(s.f))} N` : '');
      if (pul) { const R0 = 0.3, P = at(L + 0.1, H / 2 - R0), hx = P[0] + R0 * 1, hz = P[2] - 0.75 - (q - start) * U, a = 0.42 + 0.12 * Math.cbrt(state.M); S.wheel.set(P[0], 0, P[2], R0, -q * U / R0); S.rope[0].between(at(q * U + H * 0.67, H / 2), at(L + 0.1, H / 2)); S.rope[1].between([hx, 0, P[2]], [hx, 0, hz]); S.load.mesh.scale.set(a, a, a); S.load.set(hx, 0, hz - a / 2); const o2 = [hx, y, hz - a / 2]; S.T.set(o, u, s.T * kf, `rope ${fmt(s.T)} N`); S.T2.set([hx, y, hz], [0, 0, 1], s.T * kf * 0.6, ''); k.say('T2', `rope ${fmt(s.T)} N`, hx + 0.75, y, hz + 0.45, I); S.W2.set(o2, [0, 0, -1], state.M * G * kf, `weight ${fmt(state.M * G)} N`); } else { for (const w of [S.T, S.T2, S.W2]) w.set([0, 0, 0], [0, 0, 1], 0); }
      S.arc.set(n > 0.05 ? samples(0, state.th, 20).flatMap((w) => [x0 + 1.05 * Math.cos(w), -1.1, FL + 0.04 + 1.05 * Math.sin(w)]) : []); k.say('th', `θ = ${fmt(state.th / deg)}°`, x0 + 1.5 * Math.cos(state.th / 2), -1.15, FL + 0.04 + 1.5 * Math.sin(state.th / 2)); return s;
    };
    const draw = {
      incline(S, t) {
        const s = slide(S, t), ths = samples(0, 90, 181), P = { m: state.m, M: 0, mus: state.mus, muk: state.muk }; plots.a.draw({ xlim: [0, 90], ylim: [0, 10.5], cursor: state.th / deg, series: [{ x: ths, y: ths.map((q) => -solve({ ...P, th: q * deg }).a), color: GOOD, label: 'acceleration down the slope (m/s²) vs angle of the slope (°): with friction' }, { x: ths, y: ths.map((q) => G * Math.sin(q * deg)), color: DIM, dash: [5, 4], label: 'without' }], markers: [{ x: state.th / deg, y: -s.a, color: GOOD, r: 5 }] });
        hud.set('a', s.sticks ? `It holds: friction gives the ${fmt(Math.abs(s.f))} N it needs, and could give ${fmt(s.fmax)} N` : `It slides down, gaining ${fmt(-s.a)} m/s every second`, s.sticks ? 'good' : 'bad'); hud.set('b', `Along the slope the weight pulls with mg sin θ = ${fmt(s.W * Math.sin(state.th))} N${s.sticks ? '' : `, sliding friction holds back μk N = ${fmt(Math.abs(s.f))} N; the rest, divided by ${fmt(state.m)} kg, is the acceleration`}. The block lets go at ${fmt(reposeAngle(state.mus) / deg)}°, where tan θ = μs.`);
      },
      pulley(S, t) {
        const s = slide(S, t); hud.set('a', s.sticks ? 'Nothing moves: friction makes up the difference' : `Both ${s.a > 0 ? 'move, the block up and the weight down' : 'move, the block down and the weight up'}, gaining ${fmt(Math.abs(s.a))} m/s every second`, 'good'); hud.set('b', s.sticks ? `The weight pulls ${fmt(state.M * G)} N, the slope ${fmt(s.W * Math.sin(state.th))} N: friction gives the missing ${fmt(Math.abs(s.f))} N (limit ${fmt(s.fmax)} N).` : `What drives them: ${fmt(state.M * G)} − ${fmt(s.W * Math.sin(state.th))} − friction ${fmt(Math.abs(s.f))} N, shared by ${fmt(state.m + state.M)} kg. The rope pulls ${fmt(s.T)} N, ${s.a > 0 ? 'less' : 'more'} than the weight it holds, because the weight is accelerating.`);
      },
    };
    const dur = (s) => (solve({ m: s.m, M: s.case === 'pulley' ? s.M : 0, th: s.th, mus: s.mus, muk: s.muk }).sticks ? 0 : D + 0.8);
    return C.run(draw, { incline: dur, pulley: dur });
  },
};
