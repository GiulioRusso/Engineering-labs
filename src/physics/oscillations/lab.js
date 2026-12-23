// Oscillations: a block on a spring, the same with friction, the same pushed in rhythm, and a pendulum.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createArrow, createColumns, G as GOOD, B, E, I, F, R, DIM, DARK } from '../scene.js';
import { simulate, energy, period, omega0, steadyAmplitude, phaseLag, G } from './model.js';

const FL = -2.4, U = 3.6, RG = 180 / Math.PI;

export default {
  id: 'oscillations', title: 'Oscillations', size: 6, plain: true, cam: 'front', cameras: KITCAMS, duration: 8,
  defaults: { kind: 'spring', m: 1, k: 10, x0: 0.3, L: 1, th0: 0.4, gamma: 0, F0: 0, wd: 2 },
  cases: [
    { id: 'spring', label: 'Spring', idea: 'The further you pull the block, the harder the spring pulls back. It rushes to the middle, is too fast to stop there, and goes on to the other side. The time of one swing does not depend on how far you pulled.', plots: ['x'], set: {}, examples: [
      { id: 'heavy', label: '4× the mass: 2× the period', controls: ['m'], set: { m: 4 } },
      { id: 'stiff', label: '4× stiffer: half the period', controls: ['k'], set: { k: 40 } },
      { id: 'wide', label: 'Bigger swing: same period', controls: ['x0'], set: { x0: 0.6 } },
    ] },
    { id: 'damped', label: 'Damped', idea: 'Friction takes a little energy at every swing, so the swings shrink. With much friction the block does not swing at all: it creeps back.', plots: ['x'], set: { gamma: 0.4 }, examples: [
      { id: 'critical', label: 'Critical damping', controls: ['gamma'], set: { gamma: Math.sqrt(10) } },
      { id: 'over', label: 'Overdamped: creeps back', controls: ['gamma'], set: { gamma: 8 } },
    ] },
    { id: 'driven', label: 'Driven', idea: 'Push the block a little, again and again. If your rhythm is its own rhythm, every push adds to the last one and the swing becomes huge. Out of rhythm, almost nothing happens.', plots: ['amp'], set: { x0: 0, gamma: 0.2, F0: 1, wd: Math.sqrt(10) }, examples: [
      { id: 'below', label: 'Driven slowly: in phase', controls: ['wd'], set: { wd: 1 } },
      { id: 'above', label: 'Driven far above: out of phase', controls: ['wd'], set: { wd: 7 } },
      { id: 'sharp', label: 'Less damping: sharper peak', controls: ['gamma', 'wd'], set: { gamma: 0.1 } },
    ] },
    { id: 'pendulum', label: 'Pendulum', idea: 'A pendulum keeps time: only its length sets the rhythm. The weight of the ball does not matter, and the size of the swing hardly does, as long as it is small.', plots: ['x'], set: { kind: 'pendulum' }, examples: [
      { id: 'long', label: '4× longer: 2× the period', controls: ['L'], set: { L: 4 } },
      { id: 'heavy', label: 'Heavier bob: same period', controls: ['m'], set: { m: 5 } },
      { id: 'big', label: 'Big swing: slower', controls: ['th0'], set: { th0: 2 } },
      { id: 'top', label: 'Almost over the top', controls: ['th0'], set: { th0: 3 } },
      { id: 'damped', label: 'With air friction', controls: ['gamma'], set: { th0: 0.8, gamma: 0.15 } },
      { id: 'pushed', label: 'Pushed in rhythm: resonance', controls: ['F0', 'wd'], set: { th0: 0, gamma: 0.1, F0: 0.3, wd: 3.13 } },
    ] },
  ],
  controls: [
    { title: 'Body', show: (s) => s.case === 'spring' || s.case === 'pendulum', items: [
      { id: 'L', label: 'Length L', unit: 'm', min: 0.1, max: 5, log: true, show: (s) => s.kind === 'pendulum' },
      { id: 'th0', label: 'Released at', unit: '°', k: RG, min: 0, max: 3.1, step: Math.PI / 180, show: (s) => s.kind === 'pendulum' },
      { id: 'm', label: 'Mass m', unit: 'kg', min: 0.1, max: 10, log: true },
      { id: 'k', label: 'Spring constant k', unit: 'N/m', min: 1, max: 100, log: true, show: (s) => s.kind === 'spring' },
      { id: 'x0', label: 'Pulled out by', unit: 'cm', k: 100, min: 0.02, max: 0.6, step: 0.005, show: (s) => s.case === 'spring' },
    ] },
    { title: 'Push', show: (s) => s.case === 'driven' || s.example === 'pushed', items: [
      { id: 'wd', label: 'Rhythm of the push ω_d', unit: 'rad/s', min: 0.2, max: 10, step: 0.01 },
      { id: 'F0', label: 'Strength F₀', unit: 'N', min: 0, max: 2, step: 0.05 },
    ] },
    { title: 'Friction', show: (s) => s.case !== 'spring', items: [{ id: 'gamma', label: 'Damping γ', unit: '1/s', min: 0, max: 10, step: 0.01 }] },
  ],
  plots: [{ id: 'x', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'amp', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: FL }), C = k.cases(); let S0 = null, D = 8;
    C.on('spring damped driven', (g) => { k.block({ parent: g, size: [0.3, 1.6, 1.9], color: DARK }).set(-5.35, 0, FL + 0.95); k.block({ parent: g, size: [9.4, 1.6, 0.1], color: DARK }).set(-0.7, 0, FL + 0.05);
      return { block: k.block({ parent: g, color: B, metal: 0.2 }), coil: k.spring({ parent: g, turns: 12, r: 0.24, color: '--copper', width: 4 }), rest: k.curve({ parent: g, max: 2, width: 1.8, color: '--ink-dim', dashed: true }), env: k.curve({ parent: g, max: 4, width: 2, color: R, dashed: true }), F: createArrow(k, { parent: g, color: F, id: 'F', r: 0.055 }), v: createArrow(k, { parent: g, color: GOOD, id: 'v', r: 0.055 }), P: createArrow(k, { parent: g, color: I, id: 'P', r: 0.075 }), col: createColumns(k, { parent: g }) }; });
    C.on('pendulum', (g) => { const top = [0, 0.9, 1.3]; k.rod({ parent: g, r: 0.07, color: DARK }).between([0, 0.9, FL], top); k.rod({ parent: g, r: 0.07, color: DARK }).between(top, [0, 0, 1.3]);
      return { bob: k.ball({ parent: g, r: 1, color: B, metal: 0.3 }), rod: k.rod({ parent: g, r: 0.03, color: DIM }), arc: k.curve({ parent: g, max: 130, width: 1.6, color: DIM, dashed: true }), rest: k.curve({ parent: g, max: 2, width: 1.4, color: '--ink-dim', dashed: true }), F: createArrow(k, { parent: g, color: F, id: 'F', r: 0.05 }), v: createArrow(k, { parent: g, color: GOOD, id: 'v', r: 0.05 }), P: createArrow(k, { parent: g, color: I, id: 'P', r: 0.06 }), col: createColumns(k, { parent: g }) }; });
    const now = (t) => { const i = Math.min(S0.t.length - 1, Math.round(t / 2e-3)); return [S0.q[i], S0.v[i]]; };
    const history = (f, unit) => { const X = [], Y = [], up = [], lo = [], a0 = (state.kind === 'pendulum' ? state.th0 : state.x0) * f; for (let j = 0; j < S0.t.length; j += 15) { X.push(S0.t[j]); Y.push(S0.q[j] * f); const a = a0 * Math.exp(-state.gamma * S0.t[j]); up.push(a); lo.push(-a); } const s = [{ x: X, y: Y, color: B, label: `${unit} vs time (s)` }]; if (state.gamma && !state.F0 && state.gamma < omega0(state)) s.push({ x: X, y: up, color: R, dash: [4, 3], label: 'what friction leaves, e^(−γt)' }, { x: X, y: lo, color: R, dash: [4, 3] }); plots.x.draw({ xlim: [0, D], cursor: ctx.time.t, series: s }); };
    const block = (S, t) => {
      const [q, v] = now(t), a = 0.62 + 0.24 * Math.cbrt(state.m), x = q * U, z = FL + 0.1 + a / 2, w = omega0(state), A = Math.max(state.x0, 0.12); S.block.mesh.scale.set(a, a, a); S.block.set(x, 0, z); S.coil.between([-5.2, 0, z], [x - a / 2, 0, z]); S.rest.set([0, -0.85, FL + 0.1, 0, -0.85, FL + 2.3]); k.say('rest', 'rest', 0, -0.85, FL + 2.5); const Fs = -state.k * q, o = [x, -0.7, z + a / 2 + 0.25]; S.F.set(o, [Math.sign(Fs) || 1, 0, 0], Math.min(2.4, 1.3 * Math.abs(q) / A), `spring ${fmt(Math.abs(Fs))} N`, 0.5); S.v.set([x, -0.7, z - 0.02], [Math.sign(v) || 1, 0, 0], Math.min(2.4, 1.2 * Math.abs(v) / (w * A)), `${fmt(Math.abs(v))} m/s`, 0.4);
      const en = energy(state, q, v), E0 = Math.max(energy(state, state.x0, 0).U, 0.5 * state.k * (state.F0 ? steadyAmplitude(w, state.gamma, state.F0 / state.m, state.wd) : 0) ** 2, 0.02); if (state.case !== 'driven') S.col.set(4.6, FL, 2.8, E0, [['in the spring', en.U, E], ['in the motion', en.K, GOOD]], 'J', 1.25); else S.col.show(false); S.P.set([0, 0, 0], [1, 0, 0], 0); S.env.object.visible = false; return { q, v, w, en, E0, z, a, x };
    };
    const draw = {
      spring(S, t) { const s = block(S, t), T = period(state); history(100, 'distance from the middle (cm)'); hud.set('a', `One swing takes ${fmt(T)} s = 2π √(m/k)`, 'good'); hud.set('b', `Distance ${fmt(100 * s.q)} cm, spring force k·x = ${fmt(state.k * Math.abs(s.q))} N towards the middle, speed ${fmt(Math.abs(s.v))} m/s. Fastest in the middle, where the spring does not pull at all: ${fmt(s.w * state.x0)} m/s.`); },
      damped(S, t) { const s = block(S, t), a = state.x0 * Math.exp(-state.gamma * t), under = state.gamma < s.w * 0.999; history(100, 'distance from the middle (cm)'); if (under) { S.env.object.visible = true; S.env.segments([a * U, -0.86, FL + 0.1, a * U, -0.86, FL + 1.9, -a * U, -0.86, FL + 0.1, -a * U, -0.86, FL + 1.9]); } hud.set('a', under ? `After ${fmt(t, 2)} s the swings reach only ${fmt(100 * a)} cm` : Math.abs(state.gamma - s.w) < 0.02 ? 'Critical damping: back to rest as fast as possible, without passing the middle' : 'Too much friction to swing: it creeps back', under ? '' : 'good'); hud.set('b', `Friction pushes against the motion, in proportion to the speed. Swinging stops when γ reaches ω₀ = √(k/m) = ${fmt(s.w)} per second; now γ = ${fmt(state.gamma)}. Energy left: ${fmt(100 * (s.en.K + s.en.U) / s.E0)} %.`); },
      driven(S, t) { const s = block(S, t), f = state.F0 * Math.cos(state.wd * t), A = steadyAmplitude(s.w, state.gamma, state.F0 / state.m, state.wd), W = samples(0.2, 10, 300); S.P.set([s.x + (f > 0 ? -s.a / 2 - 1.1 * Math.abs(f) : s.a / 2 + 1.1 * Math.abs(f)), -0.75, s.z], [Math.sign(f) || 1, 0, 0], 1.1 * Math.abs(f)); k.say('P', Math.abs(f) > 0.15 ? 'push' : '', s.x + (f > 0 ? -1 : 1) * (s.a / 2 + 1.1 * Math.abs(f) + 0.3), -0.75, s.z, I); S.v.set([0, 0, 0], [1, 0, 0], 0); k.say('v', '');
        plots.amp.draw({ xlim: [0.2, 10], cursor: state.wd, series: [{ x: W, y: W.map((q) => 100 * steadyAmplitude(s.w, state.gamma, state.F0 / state.m, q)), color: I, label: 'size of the swing (cm) vs rhythm of the push (rad/s)' }], markers: [{ x: state.wd, y: 100 * A, color: I, r: 5 }] }); const lag = phaseLag(s.w, state.gamma, state.wd) * RG; hud.set('a', `The swing settles at ${fmt(100 * A)} cm; a steady push of ${fmt(state.F0)} N would give only ${fmt(100 * state.F0 / state.k)} cm`, 'good'); hud.set('b', `Its own rhythm is √(k/m) = ${fmt(s.w)} rad/s, the push comes at ${fmt(state.wd)}. The block lags ${fmt(lag, 2)}° behind the push: ${lag < 30 ? 'they move together' : lag > 150 ? 'they move opposite to each other' : 'the push always acts along the speed, so it always adds energy'}.`); },
      pendulum(S, t) {
        const [q, v] = now(t), Lw = 2.1 * Math.min(1.45, Math.sqrt(state.L)), P = [0, 0, 1.3], p = [Lw * Math.sin(q), 0, 1.3 - Lw * Math.cos(q)], T = [Math.cos(q), 0, Math.sin(q)], w = omega0(state), A = Math.max(state.th0, 0.15), r = 0.19 + 0.1 * Math.cbrt(state.m), am = Math.max(Math.abs(state.th0), 0.1), en = energy(state, q, v), E0 = Math.max(energy(state, state.th0, 0).U, state.F0 ? 0.6 * state.m : 0.01); S.bob.mesh.scale.setScalar(r); S.bob.set(...p); S.rod.between(P, p); S.arc.set(samples(-am, am, 120).flatMap((a) => [Lw * Math.sin(a), 0.1, 1.3 - Lw * Math.cos(a)])); S.rest.set([...P, 0, 0, 1.3 - Lw - 0.35]);
        const Fw = -Math.sin(q); S.F.set([p[0], -0.4, p[2]], T.map((c) => c * (Math.sign(Fw) || 1)), 1.5 * Math.abs(Fw), Math.abs(Fw) > 0.1 ? `${fmt(state.m * G * Math.abs(Fw))} N` : ''); S.v.set([p[0], -0.45, p[2]], T.map((c) => c * (Math.sign(v) || 1)), Math.min(1.8, 1.1 * Math.abs(v) / (w * A)), ''); const f = state.F0 * Math.cos(state.wd * t); S.P.set([p[0], -0.5, p[2] - 0.35], T.map((c) => c * (Math.sign(f) || 1)), 2.4 * Math.abs(f), Math.abs(f) > 0.08 ? 'push' : ''); S.col.set(4.3, FL, 2.8, Math.max(E0, en.K + en.U), [['in the height', en.U, E], ['in the motion', en.K, GOOD]], 'J', 1.25); history(RG, 'angle (°)');
        const T0 = 2 * Math.PI * Math.sqrt(state.L / G), Tr = state.F0 ? T0 : period(state); hud.set('a', state.F0 ? `Small pushes in its own rhythm: the swing has grown to ${fmt(Math.max(...S0.q.slice(0, Math.max(1, Math.round(t / 2e-3)))) * RG, 2)}°` : `One swing takes ${fmt(Tr)} s${Math.abs(Tr / T0 - 1) > 0.03 ? `, ${fmt(100 * (Tr / T0 - 1), 2)} % more than a small one` : ''}`, 'good'); hud.set('b', `For small swings T = 2π √(L/g) = ${fmt(T0)} s with L = ${fmt(state.L)} m${Lw < 2.1 * Math.sqrt(state.L) - 0.01 ? ' (drawn shorter than it is)' : ''}. The pull along the arc is mg sin θ: twice the mass, twice the pull, but also twice the mass to move.`);
      },
    };
    const run = C.run(draw), ch = run.changed; run.changed = (id) => { ch(id); const T = period(state), still = !state.gamma && !state.F0; D = still ? T * Math.max(1, Math.round(8 / T)) : state.F0 ? 24 : 12; S0 = simulate(state, D, 2e-3); ctx.setClock(D); }; return run;
  },
};
