// A robot that touches: the hand behaves like a mass on a spring, so pushing against a wall gives a force you can choose.
import { createKit, KITCAMS, clamp, fmt } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { thin } from '../../lib/ui/schema.js';
import { simulate, steadyForce, zeta, ARM, WALL } from './model.js';
import { arm, arrow, path, ring, view } from '../scene.js';

const V = view(-5.1, -0.9, 1.9), D = 10, T = 4;

export default {
  id: 'impedance', title: 'Impedance control', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { Md: 1, Kd: 40, Kp: 400, k: 2000, push: 0.05, tp: 2, wall: true },
  cases: [
    { id: 'impedance', label: 'Pushing on a wall', controls: ['Kp', 'Kd', 'Md', 'k', 'push', 'tp', 'wall'], idea: 'Do not tell the hand where to be, tell it how to give way. It is tied to the red point by a spring that exists only in the program. The wall is a spring too, and the two share the push.', set: { Md: 1, Kd: 40, Kp: 400, k: 2000, push: 0.05, tp: 2, wall: true }, examples: [
      { id: 'compliant', label: 'Compliant: K_P ≪ k', set: { Kp: 100, Kd: 20 } },
      { id: 'stiff', label: 'Stiff: K_P > k', set: { Kp: 5000, Kd: 150 } },
      { id: 'hard', label: 'A ten times harder wall', set: { k: 20000 } },
      { id: 'fast', label: 'A fast push: overshoot', set: { tp: 0.2 } },
      { id: 'free', label: 'No wall: plain tracking', set: { wall: false } },
    ] },
  ],
  controls: [
    { title: 'Target impedance', items: [
      { id: 'Kp', label: 'Stiffness K_P', unit: 'N/m', min: 10, max: 10000, log: true },
      { id: 'Kd', label: 'Damping K_D', unit: 'N·s/m', min: 1, max: 300, log: true },
      { id: 'Md', label: 'Virtual mass M_d', unit: 'kg', min: 0.2, max: 10, log: true },
    ] },
    { title: 'Wall and push', items: [
      { id: 'wall', label: 'Wall present', type: 'check' },
      { id: 'k', label: 'Wall stiffness k', unit: 'N/m', min: 100, max: 50000, log: true, show: (s) => s.wall },
      { id: 'push', label: 'Desired point pushed in by', unit: 'cm', k: 100, min: 0.01, max: 0.1, step: 0.005 },
      { id: 'tp', label: 'over', unit: 's', min: 0.1, max: 3, step: 0.1 },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(); C.on('impedance', (g) => ({ c: createCircuit(k, { parent: g }) }));
    const sch = ctx.schema({ title: 'impedance control against a wall', gap: 40, items: [{ id: 'xd', kind: 'node', c: 0 }, { id: 'e', kind: 'sum', c: 1, signs: { l: '+', b: '−' } }, { id: 'imp', kind: 'box', t: 'Md, Kd, Kp', c: 2, label: 'virtual spring–damper' }, { id: 'arm', kind: 'box', t: 'arm', c: 3, label: 'τ = Jᵀ F' },
      { id: 'x', kind: 'node', c: 4 }, { id: 'wall', kind: 'box', t: 'wall k', c: 4, r: 1, label: 'environment' }],
      wires: [['xd', 'e'], ['e', 'imp'], ['imp', 'arm', { label: 'F' }], ['arm', 'x'], ['x', 'wall', { v: true }], ['wall', 'arm', { up: true }], ['x', 'e', { loop: true, out: 22 }]], tiles: [{ id: 'x', wire: 3, cap: 'x(t)' }] });
    let cache = {};
    // a spring lying from x0 to x1
    const spring = (c, x0, x1, z, color, r = 0.17, n = 9) => { const N = n * 8, pts = Array.from({ length: N + 1 }, (_, i) => { const a = 2 * Math.PI * n * i / N; return [x0 + (x1 - x0) * i / N, -r * Math.cos(a), z + r * Math.sin(a)]; }); for (let i = 1; i <= N; i++) c.tube(pts[i - 1], pts[i], 0.022, color); };
    const draw = {
      impedance(S, t) {
        const cfg = { Md: state.Md, Kd: state.Kd, Kp: state.Kp, k: state.k, push: state.push, tp: state.tp, wall: state.wall, T }, key = JSON.stringify(cfg); if (cache.k !== key) { const R = simulate(cfg); cache = { k: key, R }; sch.update({ lit: state.wall ? ['wall'] : [], text: { imp: `Kp = ${fmt(state.Kp)}`, wall: state.wall ? `wall k = ${fmt(state.k)}` : 'no wall' }, tiles: { x: [{ y: thin(R.map((r) => r.x[0])), color: '--c-B' }, { y: thin(R.map((r) => r.xd[0])), color: '--c-north' }] } }); }
        const R = cache.R, u = T * clamp(t / (D - 1.5)), i = Math.min(R.length - 1, Math.round(u / (R[1].t - R[0].t))), s = R[i], c = S.c, mm = (r) => (r[0] - WALL) * 1000, x = mm(s.x), xd = mm(s.xd); c.begin(); arm(c, V, ARM.L, s.q, { grip: 0 }); const W = V.at([WALL, 0]), tip = V.at(s.x); c.ball([tip[0], -0.1, tip[1]], 0.12, '--accent'); if (state.wall) c.block([W[0] + 0.32, 0.1, W[1]], 0.4, 0.8, 2.2, '--c-v'); path(c, ring(W[0] + 0.05, W[1], 0.42), '--c-ref', 0.02, -0.6); c.text('seen from above', -5.7, 2.5, '', 0);
        // the point of contact, enlarged
        const X0 = 0.6, z = 0.35, span = Math.max(state.push * 1000 * 1.05, 5), u1 = 3 / span, X = (v) => X0 + u1 * v, end = 5.5; c.text(`the contact, ${Math.round(u1 * 1000 / V.u)} times larger`, 2.9, 2.5); if (state.wall) { const f = X(Math.max(0, x)) + 0.16; c.block([f + 0.06, 0.1, z], 0.12, 0.9, 2.2, '--c-v'); for (const q of [-0.75, 0.75]) spring(c, f + 0.12, end, z + q, '--c-v', 0.2, 10); c.block([end + 0.1, 0.1, z], 0.2, 0.9, 2.2, '--c-ref'); c.tube([X(0) + 0.16, 0.5, z - 1.4], [X(0) + 0.16, 0.5, z + 1.4], 0.015, '--c-ref'); c.text('wall', end - 0.4, z + 1.3, '--c-v'); }
        c.tube([X(x) - 1.6, 0, z], [X(x), 0, z], 0.11, '--c-ref'); c.ball([X(x), -0.1, z], 0.17, '--accent'); if (X(xd) - X(x) > 0.12) spring(c, X(x), X(xd), z, '--c-north', 0.13, 7); c.ball([X(xd), -0.35, z], 0.12, '--c-north'); c.text('hand', X(x) - 0.2, z + 0.4, '--accent', 1).text('red: where it is told to go', X(0), z - 1.45, '--c-north', 0); const fss = state.wall ? steadyForce(state.Kp, state.k, state.push) : 0, big = Math.max(20, ...R.map((r) => r.f)); if (s.f > 0.2) { const l = 1.7 * s.f / big; arrow(c, [X0 + 0.2, z - 2], [X0 + 0.2 + l, z - 2], '--c-E', 0.06); c.text(`push on the wall ${fmt(s.f)} N`, X0 + 0.4 + l, z - 2, '--c-E', 0); } c.end();
        const ts = R.map((r) => r.t); plots.a.draw({ xlim: [0, T], cursor: s.t, ...(state.wall ? {} : { ylim: [-1, 10] }), series: [{ x: ts, y: R.map((r) => r.f), color: '--c-E', label: 'force on the wall (N) vs time (s)' }, { x: [0, T], y: [fss, fss], color: '--c-v', dash: [5, 4], label: 'final value' }] }); const ze = zeta(state.Md, state.Kd, state.Kp, state.wall ? state.k : 0), pen = state.wall ? fss / state.k * 1000 : 0; hud.set('a', state.wall ? `In the end ${fmt(fss)} N: the wall gives way by ${fmt(pen)} mm, the hand stays ${fmt(state.push * 1000 - pen)} mm short of the red point` : `Nothing in the way: the hand stays within ${fmt(Math.max(...R.map((r) => Math.hypot(r.x[0] - r.xd[0], r.x[1] - r.xd[1]))) * 1000)} mm of the red point`, 'good'); hud.set('b', `${state.wall ? `Two springs in a row carry the same force: K_P·(gap) = k·(dent), so F = K_P·k/(K_P + k)·${fmt(state.push * 100)} cm. ${state.Kp < state.k ? 'The robot is the softer one, so K_P decides the force, not the wall.' : 'The wall is the softer one, so the wall decides the force.'}` : 'Impedance control is position control until something pushes back.'} Damping ζ = ${fmt(ze)}${ze < 0.3 ? ': it bounces' : ''}. Shown ${fmt((D - 1.5) / T)} times slower.`);
      },
    };
    return C.run(draw, { impedance: D });
  },
};
