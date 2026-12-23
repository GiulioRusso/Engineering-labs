// A two-link arm: where the hand gets to, which angles bring it to a point, how fast it can move in each direction, and what
// a push at the hand costs in the joints.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { createKnob } from '../../lib/viz/knob.js';
import { ik2, manip, torques, jointSpeeds, planar } from './model.js';
import { arm, arrow, DEG, JOINT, lin, path, ring, signed, turn, view } from '../scene.js';

const V = view(-2.7, 0, 1.4), LEN = [1, 0.7], D = 8, wrap = (a) => ((a + 180) % 360 + 360) % 360 - 180;

export default {
  id: 'planar', title: 'Planar arm', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { L1: 1, L2: 0.7, q1: 30, q2: 60, x: 1.1, y: 0.6, elbow: 'up', qd1: 1, qd2: 0, Fx: 0, Fy: -10 },
  cases: [
    { id: 'fk', label: 'Forward kinematics', controls: ['q1', 'q2', 'L1', 'L2'], idea: 'Two angles decide where the hand is. The shoulder swings the whole arm round; only the elbow changes how far the hand reaches.', plots: ['a'], set: { q1: 30, q2: 60, L1: 1, L2: 0.7 }, examples: [
      { id: 'stretch', label: 'Stretched: the outer edge', set: { q2: 0 } },
      { id: 'fold', label: 'Folded: the inner edge', set: { q2: 180 } },
      { id: 'equal', label: 'Equal links: reach the base', set: { L2: 1, q2: 150 } },
    ] },
    { id: 'ik', label: 'Inverse kinematics', controls: ['x', 'y', 'elbow'], idea: 'Now the other way round: you choose the point, the arm must find the angles. Usually there are two answers, elbow up and elbow down.', plots: ['a'], set: { x: 1.1, y: 0.6, elbow: 'up' }, examples: [
      { id: 'down', label: 'Elbow down', set: { elbow: 'down' } },
      { id: 'edge', label: 'On the edge: one solution', set: { x: 1.7, y: 0 } },
      { id: 'out', label: 'Out of reach', set: { x: 1.6, y: 0.9 } },
    ] },
    { id: 'jac', label: 'Jacobian and singularities', controls: ['q1', 'q2', 'qd1', 'qd2'], idea: 'Turn the two joints in every possible mix, always equally hard. The hand does not move equally fast in every direction: its speeds trace an ellipse, and when the arm is straight the ellipse collapses to a line.', plots: ['a'], set: { q1: 30, q2: 60, qd1: 1, qd2: 0 }, examples: [
      { id: 'best', label: 'q₂ = 90°: roundest ellipse', set: { q2: 90 } },
      { id: 'near', label: 'Nearly stretched: q₂ = 5°', set: { q2: 5, qd1: 0, qd2: 1 } },
      { id: 'sing', label: 'Stretched: singular', set: { q2: 0 } },
    ] },
    { id: 'statics', label: 'Statics: τ = Jᵀ F', controls: ['q1', 'q2', 'Fx', 'Fy'], idea: 'The hand pushes. How hard must each joint twist? Force times the distance from the joint to the line of the push.', plots: ['a'], set: { q1: 30, q2: 60, Fx: 0, Fy: -10 }, examples: [
      { id: 'hold', label: 'Holding 1 kg at arm’s length', set: { q1: 0, q2: 0, Fx: 0, Fy: 9.81 } },
      { id: 'push', label: 'Pushing along a stretched arm', set: { q1: 0, q2: 0, Fx: 20, Fy: 0 } },
      { id: 'bent', label: 'Same push, elbow bent', set: { q1: -30, q2: 60, Fx: 20, Fy: 0 } },
    ] },
  ],
  controls: [
    { title: 'Joints', show: (s) => s.case !== 'ik', items: [
      { id: 'q1', label: 'Shoulder q₁', unit: '°', min: -180, max: 180, step: 1 }, { id: 'q2', label: 'Elbow q₂', unit: '°', min: -180, max: 180, step: 1 },
    ] },
    { title: 'Links', show: (s) => s.case === 'fk', items: [
      { id: 'L1', label: 'Link 1', unit: 'm', min: 0.3, max: 1.2, step: 0.05 }, { id: 'L2', label: 'Link 2', unit: 'm', min: 0.3, max: 1.2, step: 0.05 },
    ] },
    { title: 'Target', show: (s) => s.case === 'ik', items: [
      { id: 'x', label: 'Target x', unit: 'm', min: -1.9, max: 1.9, step: 0.01 }, { id: 'y', label: 'Target y', unit: 'm', min: -1.9, max: 1.9, step: 0.01 },
      { id: 'elbow', label: 'Solution', type: 'segmented', options: [['up', 'Elbow up'], ['down', 'Elbow down']] },
    ] },
    { title: 'Joint speeds', show: (s) => s.case === 'jac', items: [
      { id: 'qd1', label: 'q̇₁', unit: 'rad/s', min: -1.5, max: 1.5, step: 0.05 }, { id: 'qd2', label: 'q̇₂', unit: 'rad/s', min: -1.5, max: 1.5, step: 0.05 },
    ] },
    { title: 'Force applied by the tip', show: (s) => s.case === 'statics', items: [
      { id: 'Fx', label: 'F_x', unit: 'N', min: -30, max: 30, step: 0.5 }, { id: 'Fy', label: 'F_y', unit: 'N', min: -30, max: 30, step: 0.5 },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots, handles } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), lens = () => (state.case === 'fk' ? [state.L1, state.L2] : LEN);
    C.on('fk ik jac statics', (g) => {
      const n = createKnob(g, '--accent', 0.12), S = { c: createCircuit(k, { parent: g }), p: createPlate(k, { parent: g, id: 'pl', nx: 200, ny: 200 }), q: createPlate(k, { parent: g, id: 'qu' }), n };
      handles.add({ object: n.group, axes: 'xz', hint: state.case === 'statics' ? 'Drag the force' : 'Drag the hand', get: () => n.get(), set: ([px, , pz]) => {
        const s = state, x = V.unX(px), y = V.unY(pz), L = lens(); if (s.case === 'ik') { s.x = clamp(x, -1.9, 1.9); s.y = clamp(y, -1.9, 1.9); } else if (s.case === 'statics') { const T = planar(L, [s.q1 * DEG, s.q2 * DEG]).P[2]; s.Fx = clamp((x - T[0]) / 0.045, -30, 30); s.Fy = clamp((y - T[1]) / 0.045, -30, 30); } else { const r = Math.hypot(x, y), m = clamp(r, Math.abs(L[0] - L[1]) + 1e-6, L[0] + L[1] - 1e-6) / (r || 1), a = ik2(L, x * m, y * m).sols; if (!a.length) return; const b = s.q2 >= 0 ? a[0] : a[1]; s.q1 = wrap(b[0] / DEG); s.q2 = wrap(b[1] / DEG); }
        ctx.requestUpdate(); ctx.panelSync(); } }); return S;
    });
    const room = (P, L) => P.set(V.X(0), V.Z(0), 5.2, 5.2, [-1.857, 1.857], [-1.857, 1.857]).paint(L.join(), (x, y) => { const r = Math.hypot(x, y); return r <= L[0] + L[1] && r >= Math.abs(L[0] - L[1]) ? 1 : 0; }, '--panel', '--c-v', 0.22), reach = (L, d) => Math.sqrt(L[0] ** 2 + L[1] ** 2 + 2 * L[0] * L[1] * Math.cos(d * DEG)), deg = lin(-180, 180, 181);
    const draw = {
      fk(S) {
        const c = S.c, L = lens(), q = [state.q1 * DEG, state.q2 * DEG]; room(S.p, L); c.begin(); const { P, p, phi } = arm(c, V, L, q), T = P[2], r = Math.hypot(...T); path(c, ring(p[0][0], p[0][1], r * V.u), '--c-B', 0.012, 0.25); path(c, ring(p[0][0], p[0][1], 0.55, 0, q[0]), JOINT[0], 0.028, -0.3); path(c, ring(p[1][0], p[1][1], 0.45, q[0], phi), JOINT[1], 0.028, -0.3); c.tube([p[0][0] + 0.2, 0.1, p[0][1]], [p[0][0] + 0.9, 0.1, p[0][1]], 0.012, '--c-ref'); c.tube([p[1][0], 0.1, p[1][1]], [p[1][0] + 0.7 * Math.cos(q[0]), 0.1, p[1][1] + 0.7 * Math.sin(q[0])], 0.012, '--c-ref'); const tag = (o, a, R, t, col) => c.text(t, o[0] + R * Math.cos(a), o[1] + R * Math.sin(a), col); tag(p[0], q[0] / 2, 0.95, `${fmt(state.q1)}°`, JOINT[0]); tag(p[1], q[0] + q[1] / 2, 0.8, `${fmt(state.q2)}°`, JOINT[1]); S.n.set([p[2][0], -0.35, p[2][1]]);
        S.q.set(3.2, 0.35, 4, 4, [-180, 180], [-180, 180], { title: 'the same posture as one dot', x: 'shoulder angle (°)', y: '' }).paint(`js${L}`, (_, b) => (reach(L, b) - Math.abs(L[0] - L[1])) / (L[0] + L[1] - Math.abs(L[0] - L[1])), '--panel', '--c-v', 0.5); S.q.dots(c, [[state.q1, state.q2]], '--accent', 0.14, -0.1); S.q.line(c, [state.q1, state.q1], [-180, 180], JOINT[0], 0.014); S.q.line(c, [-180, 180], [state.q2, state.q2], JOINT[1], 0.014); c.text('up: elbow angle; brighter: reaches farther', 3.2, -2.35).end();
        plots.a.draw({ xlim: [-180, 180], cursor: state.q2, series: [{ x: deg, y: deg.map((d) => reach(L, d)), color: '--c-v', label: 'reach (m) vs elbow angle (°)' }] }); hud.set('a', `Hand at x = ${fmt(T[0])} m, y = ${fmt(T[1])} m, ${fmt(r)} m from the shoulder`, 'good'); hud.set('b', `x = l₁·cos q₁ + l₂·cos(q₁ + q₂), y the same with sin. The hand can get anywhere in the green ring, from ${fmt(Math.abs(L[0] - L[1]))} m to ${fmt(L[0] + L[1])} m. You can also drag the hand.`);
      },
      ik(S) {
        const c = S.c, L = LEN, { c2, sols } = ik2(L, state.x, state.y), i = state.elbow === 'up' ? 1 : 0, pick = sols[i], t = V.at([state.x, state.y]), far = Math.hypot(state.x, state.y); room(S.p, L); c.begin(); if (pick) { arm(c, V, L, pick); if (Math.abs(sols[0][1] - sols[1][1]) > 0.01) arm(c, V, L, sols[1 - i], { ghost: true }); } else { const a = Math.atan2(state.y, state.x), out = far > L[0] + L[1]; arm(c, V, L, out ? [a, 0] : [a, Math.PI]); } path(c, ring(t[0], t[1], 0.26), pick ? '--c-E' : '--c-north', 0.03, -0.3); S.n.set([t[0], -0.35, t[1]]);
        S.q.set(3.2, 0.35, 4, 4, [-180, 180], [-180, 180], { title: 'the two answers', x: 'shoulder angle (°)', y: '' }).paint('ik', () => 0, '--panel', '--panel', 0.2); S.q.line(c, [-180, 180], [0, 0], '--c-ref', 0.014); sols.forEach((s, j) => S.q.dots(c, [[wrap(s[0] / DEG), wrap(s[1] / DEG)]], j === i ? '--accent' : '--c-ref', j === i ? 0.15 : 0.11, -0.1)); c.text('up: elbow angle', 3.2, -2.35).end(); const xs = lin(-1.9, 1.9, 200);
        plots.a.draw({ xlim: [-1.9, 1.9], ylim: [-2, 2], cursor: state.x, series: [{ x: xs, y: xs.map((x) => ik2(L, x, state.y).c2), color: '--c-B', label: 'cos q₂ vs target x (m)' }, { x: [-1.9, 1.9], y: [1, 1], color: '--c-v', dash: [5, 4], label: 'a cosine must stay between −1 and 1' }, { x: [-1.9, 1.9], y: [-1, -1], color: '--c-v', dash: [5, 4] }] }); const w = (s) => `(${fmt(wrap(s[0] / DEG))}°, ${fmt(wrap(s[1] / DEG))}°)`; hud.set('a', pick ? `Elbow ${state.elbow}: (q₁, q₂) = ${w(pick)}. The other answer: ${w(sols[1 - i])}` : `Out of reach: the point is ${fmt(far)} m away, the arm covers 0.3 m to 1.7 m`, pick ? 'good' : 'bad'); hud.set('b', `Elbow first: cos q₂ = (x² + y² − l₁² − l₂²)/(2·l₁·l₂) = ${fmt(c2)}, and an angle and its opposite have the same cosine. Then the shoulder: q₁ = atan2(y, x) − atan2(l₂·sin q₂, l₁ + l₂·cos q₂). Drag the target.`);
      },
      jac(S, t) {
        const c = S.c, L = LEN, q = [state.q1 * DEG, state.q2 * DEG], m = manip(L, q), J = m.J, s = 0.55 * V.u, mul = (d) => [J[0][0] * d[0] + J[0][1] * d[1], J[1][0] * d[0] + J[1][1] * d[1]], u = 2 * Math.PI * t / D, now = [Math.cos(u), Math.sin(u)]; S.p.show(false); c.begin(); const { p } = arm(c, V, L, q), T = p[2], at = (v) => [T[0] + s * v[0], T[1] + s * v[1]]; path(c, lin(0, 2 * Math.PI, 61).map((a) => at(mul([Math.cos(a), Math.sin(a)]))), '--c-B', 0.03, -0.25); c.ball([at(mul(now))[0], -0.3, at(mul(now))[1]], 0.1, '--c-E'); const v = mul([state.qd1, state.qd2]); arrow(c, T, at(v), '--accent', 0.045); S.n.set([T[0], -0.35, T[1]]);
        const Q = S.q; Q.set(3.4, 0.2, 3.9, 3.9, [-1.6, 1.6], [-1.6, 1.6], { title: 'how the joints turn (rad/s)', x: 'shoulder' }).paint('j', () => 0, '--panel', '--panel', 0.2); Q.line(c, [-1.6, 1.6], [0, 0], '--c-ref', 0.012, 0.1); Q.line(c, [0, 0], [-1.6, 1.6], '--c-ref', 0.012, 0.1); const a = lin(0, 2 * Math.PI, 61); Q.line(c, a.map(Math.cos), a.map(Math.sin), '--c-B', 0.03); Q.dots(c, [now], '--c-E', 0.1, -0.1); arrow(c, [Q.X(0), Q.Z(0)], [Q.X(state.qd1), Q.Z(state.qd2)], '--accent', 0.04); c.text('up: elbow', 3.4, -2.35).text(`fastest ${fmt(m.vel.a)} m/s, slowest ${fmt(m.vel.b)} m/s`, -5.6, 2.5, '--c-B', 0).end();
        plots.a.draw({ xlim: [-180, 180], cursor: state.q2, series: [{ x: deg, y: deg.map((d) => L[0] * L[1] * Math.abs(Math.sin(d * DEG))), color: '--c-B', label: '|det J| = l₁·l₂·|sin q₂| vs elbow angle (°)' }] }); const need = jointSpeeds(J, [0, 0.5]), hard = !need || Math.hypot(...need) > 5; hud.set('a', `The hand moves at (${fmt(v[0])}, ${fmt(v[1])}) m/s. ${need ? `To lift it straight up at 0.5 m/s the joints must turn at (${fmt(need[0])}, ${fmt(need[1])}) rad/s` : 'Singular: no joint speeds can move it along the arm'}`, hard ? 'bad' : 'good'); hud.set('b', `The table J that turns joint speeds into hand speed: [${fmt(J[0][0])}, ${fmt(J[0][1])}; ${fmt(J[1][0])}, ${fmt(J[1][1])}], with |det J| = ${fmt(m.w)}. The yellow balls go round together: circle on the right, ellipse at the hand (1 m/s is drawn 0.55 m long).`);
      },
      statics(S) {
        const c = S.c, L = LEN, q = [state.q1 * DEG, state.q2 * DEG], m = manip(L, q), F = [state.Fx, state.Fy], f = Math.hypot(...F), tau = torques(m.J, F); S.p.show(false); S.q.show(false); c.begin(); const { P, p } = arm(c, V, L, q), T = P[2], tip = V.at([T[0] + 0.045 * F[0], T[1] + 0.045 * F[1]]), d = f ? [F[0] / f, F[1] / f] : [1, 0]; arrow(c, p[2], tip, '--c-north', 0.05); S.n.set([tip[0], -0.35, tip[1]]); if (f) { const s0 = [-1, 0].map((i) => (P[i + 1][0] - T[0]) * d[0] + (P[i + 1][1] - T[1]) * d[1]), a = Math.min(-0.3, ...s0) - 0.2, b = Math.max(0.3, ...s0) + 0.2; path(c, [V.at([T[0] + a * d[0], T[1] + a * d[1]]), V.at([T[0] + b * d[0], T[1] + b * d[1]])], '--c-north', 0.012, 0.1); [0, 1].forEach((i) => { const s = s0[i], foot = V.at([T[0] + s * d[0], T[1] + s * d[1]]), l = Math.abs(tau[i]) / f; if (l > 0.02) { path(c, [p[i], foot], JOINT[i], 0.028, -0.35); c.text(`${fmt(l)} m`, (p[i][0] + foot[0]) / 2, (p[i][1] + foot[1]) / 2 + (i ? 0.2 : -0.22), JOINT[i]); } }); }
        const top = Math.max(10, Math.abs(tau[0]), Math.abs(tau[1])); [0, 1].forEach((i) => turn(c, p[i], tau[i] / top, JOINT[i], i ? 0.36 : 0.45)); const rows = [['shoulder', tau[0], JOINT[0]], ['elbow', tau[1], JOINT[1]]]; rows.top = top; signed(c, 3.7, 1.2, 1.4, rows, 'N·m'); c.text('twist of each joint', 3.7, 1.9);
        // forces that a unit of twist can hold, in every direction
        const o = [3.7, -1.15], fe = lin(0, 2 * Math.PI, 61).map((a) => { const g = [Math.cos(a), Math.sin(a)], w = Math.hypot(...torques(m.J, g)), l = Math.min(1.15, 0.38 / Math.max(w, 1e-6)); return [o[0] + l * g[0], o[1] + l * g[1]]; }); path(c, fe, '--c-north', 0.025); c.ball([o[0], 0, o[1]], 0.06, '--c-ref'); if (f) arrow(c, o, [o[0] + 0.7 * d[0], o[1] + 0.7 * d[1]], '--c-north', 0.03); c.text('how strong the hand is in each direction', o[0], -2.5).end(); const an = lin(-180, 180, 181);
        plots.a.draw({ xlim: [-180, 180], cursor: Math.atan2(F[1], F[0]) / DEG, series: [{ x: an, y: an.map((a) => Math.hypot(...torques(m.J, [Math.cos(a * DEG), Math.sin(a * DEG)]))), color: '--c-north', label: 'twist for each newton (N·m) vs direction of the push (°)' }] }); hud.set('a', `Pushing with ${fmt(f)} N takes ${fmt(tau[0])} N·m at the shoulder and ${fmt(tau[1])} N·m at the elbow`, 'good'); hud.set('b', `${f && Math.abs(tau[1]) < 0.02 * f ? 'The line of the push passes through the elbow, so the elbow has nothing to do. ' : ''}τ = Jᵀ·F: the same table as for speeds, used the other way. Where the hand moves easily it pushes weakly, and the other way round. Drag the tip of the red arrow.`);
      },
    };
    return C.run(draw, { fk: 0, ik: 0, jac: D, statics: 0 });
  },
};
