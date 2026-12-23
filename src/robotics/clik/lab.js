// The hand follows a path while a loop turns the error into joint speeds; a lens shows the error, thousands of times larger.
// With a joint to spare, the arm can also look after itself.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { thin } from '../../lib/ui/schema.js';
import { clik, planar, ARM3, STARTS } from './model.js';
import { arm, arrow, DEG, JOINT, path, ring, view } from '../scene.js';

const V = view(-5.0, -1.05, 1.75), D = 14, MID = [0, 90, 90];

export default {
  id: 'clik', title: 'CLIK', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { path: 'square', start: 'comfortable', alg: 'pinv', K: 50, lambda: 0.1, task: 'pos', nul: 'none', k0: 5 },
  cases: [
    { id: 'clik', label: 'CLIK tracking', controls: ['path', 'alg', 'K', 'lambda', 'task', 'start'], idea: 'The loop looks at how far the hand is from the point it should follow, and turns that gap into joint speeds. The lens shows the gap, greatly enlarged.', set: { path: 'square', start: 'comfortable', alg: 'pinv', K: 50, task: 'pos', nul: 'none' }, examples: [
      { id: 'transpose', label: 'Transpose: simpler, lags', set: { alg: 'transpose', K: 20 } },
      { id: 'lowgain', label: 'Low gain K = 5', set: { K: 5 } },
      { id: 'pose', label: 'Hold the orientation too', set: { task: 'pose' } },
      { id: 'circle', label: 'A circle', set: { path: 'circle' } },
      { id: 'singular', label: 'Out of reach: J⁺ blows up', set: { start: 'stretched' } },
      { id: 'dls', label: 'Same, damped least squares', set: { start: 'stretched', alg: 'dls', lambda: 0.3 } },
    ] },
    { id: 'redundancy', label: 'Redundancy', controls: ['nul', 'k0', 'path'], idea: 'Three joints, but the hand needs only two numbers. The arm can fold itself in a better way while the hand goes on drawing, undisturbed.', set: { path: 'square', start: 'comfortable', alg: 'pinv', K: 50, task: 'pos', nul: 'center', k0: 5 }, examples: [
      { id: 'none', label: 'No second goal', set: { nul: 'none' } },
      { id: 'manip', label: 'Maximise manipulability', set: { nul: 'manip' } },
      { id: 'self', label: 'Tip still, arm moves', set: { path: 'still', nul: 'center', k0: 2 } },
    ] },
  ],
  controls: [
    { title: 'Task', items: [
      { id: 'path', label: 'Tip path', type: 'segmented', options: [['square', 'Square'], ['circle', 'Circle'], ['still', 'Stay still']] },
      { id: 'task', label: 'Controlled', type: 'segmented', options: [['pos', 'Position (x, y)'], ['pose', 'Position and angle']], show: (s) => s.case === 'clik' },
      { id: 'start', label: 'Start', type: 'segmented', options: [['comfortable', 'Comfortable'], ['stretched', 'Nearly stretched']], show: (s) => s.case === 'clik' },
    ] },
    { title: 'CLIK law', show: (s) => s.case === 'clik', items: [
      { id: 'alg', label: 'Inverse', type: 'segmented', options: [['pinv', 'J⁺'], ['transpose', 'Jᵀ'], ['dls', 'Damped']] },
      { id: 'K', label: 'Gain K', unit: '1/s', min: 1, max: 90, step: 1 },
      { id: 'lambda', label: 'Damping λ', unit: '', min: 0.01, max: 0.5, step: 0.01, show: (s) => s.alg === 'dls' },
    ] },
    { title: 'Second goal (null space)', show: (s) => s.case === 'redundancy', items: [
      { id: 'nul', label: 'Goal', type: 'segmented', options: [['none', 'None'], ['center', 'Centre the joints'], ['manip', 'Manipulability']] },
      { id: 'k0', label: 'Gain k₀', unit: '', min: 0, max: 10, step: 0.5 },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(); C.on('clik redundancy', (g) => ({ c: createCircuit(k, { parent: g, tubes: 2200 }) }));
    const sch = ctx.schema({ title: 'closed-loop inverse kinematics', gap: 38, items: [{ id: 'xd', kind: 'node', c: 0 }, { id: 'e', kind: 'sum', c: 1, signs: { l: '+', b: '−' } }, { id: 'K', kind: 'box', t: 'K', c: 2 }, { id: 'ff', kind: 'sum', c: 3, signs: { l: '+', t: '+' } },
      { id: 'J', kind: 'box', t: 'J†(q)', c: 4, label: 'inverse Jacobian' }, { id: 'int', kind: 'int', c: 5, label: 'integrate' }, { id: 'q', kind: 'node', c: 6 }, { id: 'k', kind: 'box', t: 'k(q)', c: 6, r: 1, label: 'forward kinematics' }],
      wires: [['xd', 'e', { label: 'x_d' }], ['e', 'K', { label: 'e' }], ['K', 'ff'], ['ff', 'J'], ['J', 'int', { label: 'q̇' }], ['int', 'q'], ['q', 'k', { v: true }], ['k', 'e', { up: true }]], tiles: [] });
    let cache = {};
    const run = (S, t) => {
      const red = state.case === 'redundancy', cfg = { q0: STARTS[red ? 'comfortable' : state.start], path: state.path, alg: red ? 'pinv' : state.alg, K: state.K, lambda: state.lambda, task: red ? 'pos' : state.task, nul: red ? state.nul : 'none', k0: state.k0 }, key = JSON.stringify(cfg);
      if (cache.k !== key) { cache = { k: key, R: clik(cfg) }; sch.update({ text: { K: `K = ${state.K}`, J: cfg.alg === 'pinv' ? 'J†(q)' : cfg.alg === 'transpose' ? 'Jᵀ(q)' : 'J*(q) damped', 'J:label': red && state.nul !== 'none' ? 'J† + own motion' : 'inverse Jacobian' } }); }
      const { out, total } = cache.R, ts = out.map((o) => o.t), i = Math.min(out.length - 1, Math.round(total * clamp(t / (D - 1)) / 0.01)), o = out[i], c = S.c, em = Math.max(...out.map((q) => q.e)) * 1000, wild = em > 1e3; c.begin(); const step = 12, dot = (q) => V.at(q);
      path(c, out.filter((_, j) => j % step === 0).map((q) => dot(q.pd)), '--c-ref', 0.018, 0.2); for (const u of [0, 0.33, 0.66]) { const g = out[Math.round(u * (out.length - 1))]; if (g.t < o.t - 0.8 && !wild) arm(c, V, ARM3, g.q, { ghost: true }); } arm(c, V, ARM3, o.q, { grip: 0.1 }); path(c, out.slice(0, i + 1).filter((_, j) => j % step === 0 || j === i).map((q) => dot(q.pe)).filter((p) => Math.hypot(...p) < 12), '--accent', 0.035, -0.3); const T = dot(o.pd); c.ball([T[0], -0.35, T[1]], 0.07, '--c-north');
      const X = 3.6, Z = 0.55;
      if (!red) { // the lens
        const R = 1.45, want = Math.max(1, 1.2 / Math.max(em / 1000, 1e-7) / V.u), ten = 10 ** Math.floor(Math.log10(want)), mag = ten * [5, 2, 1].find((q) => q * ten <= want * 1.0001), s = V.u * mag, dx = (o.pe[0] - o.pd[0]) * s, dz = (o.pe[1] - o.pd[1]) * s, l = Math.hypot(dx, dz), f = l > R - 0.2 ? (R - 0.2) / l : 1, e = [X + dx * f, Z + dz * f]; c.tube([X, 0.4, Z], [X, 0.3, Z], R, c.blend('--panel', '--c-ref', 0.3)); path(c, ring(X, Z, R), '--c-ref', 0.06); c.tube([X - 0.72 * R, 0, Z - 0.72 * R], [X - 1.15 * R, 0, Z - 1.15 * R], 0.08, '--c-ref'); path(c, ring(T[0], T[1], 0.2), '--c-ref', 0.018, -0.3); c.ball([X, -0.1, Z], 0.13, '--c-north'); c.ball([e[0], -0.2, e[1]], 0.13, '--accent'); arrow(c, e, [X, Z], '--c-E', 0.03, -0.3); c.text(mag > 1 ? `enlarged ${mag.toLocaleString('en')} times` : 'not enlarged', X, Z + R + 0.3).text('red: where it should be', X, Z - R - 0.3, '--c-north').text('blue: where the hand is', X, Z - R - 0.62, '--accent');
      } else { // three joints, each with the middle of its range
        c.text('each joint and the middle of its range', X, 2.4); o.q.forEach((q, j) => { const a = q / DEG - MID[j], z = 1.45 - j * 1.1, w = 2, x = X + clamp(a / 60, -1, 1) * w; c.tube([X - w, 0, z], [X + w, 0, z], 0.03, '--c-ref'); c.block([X, 0, z], 0.05, 0.3, 0.45, '--c-v'); c.ball([x, -0.15, z], 0.17, JOINT[j]); c.text(`joint ${j + 1}: ${fmt(q / DEG)}°, middle ${MID[j]}°`, X, z - 0.42, JOINT[j]); }); }
      c.end(); const qmax = Math.max(...out.map((q) => q.qdn)), rms = Math.sqrt(out.reduce((s, q) => s + q.e * q.e, 0) / out.length) * 1000, th = out.filter((_, j) => j % 3 === 0), tt = th.map((q) => q.t);
      plots.a.draw({ xlim: [0, total], cursor: o.t, series: red ? [{ x: tt, y: th.map((q) => q.dist), color: '--c-v', label: 'value vs time (s): distance of the joints from their middles (rad)' }, { x: tt, y: th.map((q) => q.w), color: '--c-B', label: 'freedom of the hand √det(J·Jᵀ)' }] : [{ x: tt, y: th.map((q) => q.e * 1000), color: '--c-E', label: 'gap (mm) vs time (s)' }] });
      if (red) { hud.set('a', `Largest gap at the hand ${fmt(em)} mm, whatever the arm does with its spare joint`, 'good'); hud.set('b', state.nul === 'none' ? 'No second goal: the joints take the shortest way at every moment, and the posture drifts wherever that leads.' : `q̇ = J⁺·(hand) + (I − J⁺J)·(own goal): the second part only contains motions that the hand does not feel. The goal is to ${state.nul === 'center' ? 'keep the joints near the middle of their ranges' : 'stay away from stretched postures'}; distance from the middles ${fmt(o.dist)} rad, freedom ${fmt(o.w)}.`); } else { hud.set('a', `Gap now ${fmt(o.e * 1000)} mm, largest ${fmt(em)} mm, usual ${fmt(rms)} mm. Fastest joint speed ${fmt(qmax)} rad/s${qmax > 10 ? ': near the stretched arm the inverse explodes' : ''}`, em > 5 || qmax > 10 ? 'bad' : 'good'); hud.set('b', state.alg === 'transpose' ? 'Joint speeds = Jᵀ·K·gap. Nothing to invert and nothing that explodes, but the hand only moves because it is behind: it always lags.' : `Joint speeds = J${state.alg === 'dls' ? '*' : '⁺'}·(speed of the point + K·gap). The first part does the work, the second removes what is left, like e^(−${fmt(state.K)}·t).${state.alg === 'dls' ? ' The damping λ gives up a little accuracy where the arm is nearly straight, and keeps the speeds sane.' : ''}${state.task === 'pose' ? ` The angle of the hand is held too: off by ${fmt(o.eo / DEG)}°.` : ''}`); }
    };
    return C.run({ clik: run, redundancy: run }, { clik: D, redundancy: D });
  },
};
