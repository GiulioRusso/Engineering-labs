// A two-link arm with weight: left alone it swings, a spring at each joint lets it sag, and a model of its own weight and
// inertia lets it follow a fast move exactly.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createColumns } from '../../physics/scene.js';
import { thin } from '../../lib/ui/schema.js';
import { simulate, pdOffset, ARM2, dyn2 } from './model.js';
import { arm, arrow, DEG, JOINT, path, signed, turn, view } from '../scene.js';

const V = view(-2.6, 0.15, 1.3), D = 10, HANG = [-90, 0], L = ARM2.L, LOW = -65.727;

export default {
  id: 'control', title: 'Dynamics and control', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { a1: 0, a2: 0, damping: 0, t1: 30, t2: 60, Kp: 100, Kd: 20, gcomp: true, law: 'ct', err: 0 },
  cases: [
    { id: 'free', label: 'The free arm', controls: ['a1', 'a2', 'damping'], idea: 'Motors off: the arm falls and swings. The two links pull on each other, and each joint feels a different inertia depending on how the arm is folded.', set: { a1: 0, a2: 0, damping: 0 }, examples: [
      { id: 'hang', label: 'Hanging: equilibrium', set: { a1: -90, a2: 0 } },
      { id: 'small', label: 'A small swing', set: { a1: -75, a2: 10 } },
      { id: 'friction', label: 'With joint friction', set: { damping: 2 } },
    ] },
    { id: 'pd', label: 'PD + gravity compensation', controls: ['t1', 't2', 'Kp', 'Kd', 'gcomp'], idea: 'Each motor acts like a spring towards the target, with a brake. A spring alone sags under the weight; add a motor torque that just carries the weight, and the arm arrives.', set: { t1: 30, t2: 60, Kp: 100, Kd: 20, gcomp: true }, examples: [
      { id: 'nog', label: 'No gravity compensation: it sags', set: { gcomp: false } },
      { id: 'lowd', label: 'Little damping: it swings', set: { Kd: 3 } },
      { id: 'stiff', label: 'Stiffer: Kp = 400', set: { Kp: 400, Kd: 40 } },
    ] },
    { id: 'ct', label: 'Computed torque', controls: ['law', 'err', 't1', 't2'], idea: 'If the robot knows its own weight and inertia, it can work out in advance the torque that a fast move needs. Then the arm stays on the moving shadow.', set: { t1: 30, t2: 60, Kp: 100, Kd: 20, law: 'ct', err: 0 }, examples: [
      { id: 'pdt', label: 'PD + gravity on the same path', set: { law: 'pdt' } },
      { id: 'err', label: 'Model 30 % too light', set: { err: 0.3 } },
      { id: 'pdstiff', label: 'PD with 4× the gains', set: { law: 'pdt', Kp: 400, Kd: 40 } },
    ] },
  ],
  controls: [
    { title: 'Release from', show: (s) => s.case === 'free', items: [
      { id: 'a1', label: 'Shoulder q₁ (0 = horizontal)', unit: '°', min: -180, max: 180, step: 1 }, { id: 'a2', label: 'Elbow q₂', unit: '°', min: -180, max: 180, step: 1 },
      { id: 'damping', label: 'Joint friction', unit: 'N·m·s', min: 0, max: 5, step: 0.1 },
    ] },
    { title: 'Target (from hanging straight down)', show: (s) => s.case !== 'free', items: [
      { id: 't1', label: 'q₁ target', unit: '°', min: -90, max: 180, step: 1 }, { id: 't2', label: 'q₂ target', unit: '°', min: -150, max: 150, step: 1 },
    ] },
    { title: 'Controller', show: (s) => s.case !== 'free', items: [
      { id: 'law', label: 'Law', type: 'segmented', options: [['ct', 'Computed torque'], ['pdt', 'PD + gravity']], show: (s) => s.case === 'ct' },
      { id: 'Kp', label: 'K_P', unit: 'N·m/rad', min: 10, max: 600, step: 5 }, { id: 'Kd', label: 'K_D', unit: 'N·m·s/rad', min: 0, max: 80, step: 1 },
      { id: 'gcomp', label: 'Gravity compensation ĝ(q)', type: 'check', show: (s) => s.case === 'pd' },
      { id: 'err', label: 'Error in the model’s masses', unit: '%', k: 100, min: 0, max: 0.6, step: 0.01, show: (s) => s.case === 'ct' },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(); C.on('free pd ct', (g) => ({ c: createCircuit(k, { parent: g }), n: createColumns(k, { parent: g, id: 'en', n: 2 }) }));
    const sch = ctx.schema({ title: 'the control loop', gap: 54, items: [{ id: 'qd', kind: 'node', c: 0 }, { id: 'e', kind: 'sum', c: 1, signs: { l: '+', b: '−' } }, { id: 'pd', kind: 'box', t: 'Kp·e + Kd·ė', c: 2, label: 'PD' }, { id: 'u', kind: 'sum', c: 3, signs: { l: '+', b: '+' } }, { id: 'g', kind: 'box', t: 'g(q)', c: 3, r: 1, label: 'gravity model', h: 24 },
      { id: 'arm', kind: 'box', t: 'M q̈ + C q̇ + g = τ', c: 4, label: 'the arm (physics)' }, { id: 'q', kind: 'node', c: 5 }],
      wires: [['qd', 'e'], ['e', 'pd'], ['pd', 'u'], ['g', 'u', { v: true }], ['u', 'arm', { label: 'τ' }], ['arm', 'q'], ['q', 'e', { loop: true }]],
      tiles: [{ id: 'q', wire: 5, cap: 'q₁, q₂' }] });
    let cache = {};
    const run = (S, t) => {
      const cs = state.case, free = cs === 'free', T = free ? 6 : 4, tgt = [state.t1 * DEG, state.t2 * DEG], cfg = free ? { mode: 'free', q0: [state.a1 * DEG, state.a2 * DEG], damping: state.damping, T } : { mode: cs === 'pd' ? 'pd' : state.law, q0: HANG.map((x) => x * DEG), q1: tgt, Kp: state.Kp, Kd: state.Kd, gcomp: cs === 'pd' ? state.gcomp : true, err: cs === 'ct' ? state.err : 0, T }, key = JSON.stringify(cfg), ct = cs === 'ct' && state.law === 'ct';
      if (cache.k !== key) { const R = simulate(cfg); cache = { k: key, R }; sch.update({ lit: free ? ['arm'] : ct ? ['pd', 'u', 'g'] : cs === 'pd' && !state.gcomp ? ['pd'] : ['pd', 'g'], text: { pd: free ? 'τ = 0' : ct ? 'M̂(q)(q̈d + Kp e + Kd ė)' : 'Kp·e + Kd·ė', g: free ? 'off' : ct ? 'Ĉq̇ + ĝ(q)' : cs === 'pd' && !state.gcomp ? 'off' : 'g(q)', 'pd:label': free ? 'no control' : ct ? 'computed torque' : 'PD' }, tiles: { q: [{ y: thin(R.map((r) => r.q[0])), color: JOINT[0] }, { y: thin(R.map((r) => r.q[1])), color: JOINT[1] }] } }); }
      const R = cache.R, u = T * clamp(t / (D - 1.5)), i = Math.min(R.length - 1, Math.round(u / 0.01)), s = R[i], c = S.c, ts = R.map((r) => r.t); c.begin(); if (s.ref) arm(c, V, L, s.ref, { ghost: true }); const { P, p } = arm(c, V, L, s.q, { grip: free ? 0 : 0.11 }), trail = R.slice(Math.max(0, i - 220), i + 1).filter((_, j, a) => (a.length - 1 - j) % 6 === 0).map((r) => { const a = r.q[0], b = a + r.q[1]; return V.at([L[0] * Math.cos(a) + L[1] * Math.cos(b), L[0] * Math.sin(a) + L[1] * Math.sin(b)]); }); path(c, trail, '--accent', 0.022, 0.3); if (free) c.ball([p[2][0], 0, p[2][1]], 0.13, '--accent');
      const wt = 0.016; [0, 1].forEach((j) => { const m = [(p[j][0] + p[j + 1][0]) / 2, (p[j][1] + p[j + 1][1]) / 2], w = ARM2.m[j] * 9.81; arrow(c, m, [m[0], m[1] - w * wt], '--c-north', 0.03, -0.35); });
      if (free) {
        const all = R[0].E - LOW; S.n.set(1.7, -2, 3.6, Math.max(1, all), [['motion', s.K, '--c-I'], ['height', s.U - LOW, '--c-B']], 'J', 1.5); c.text(`total ${fmt(s.E - LOW)} J`, 3.1, 2.3, '--c-v'); c.end(); plots.a.draw({ xlim: [0, T], cursor: s.t, series: [['shoulder B₁₁', 0, 0, JOINT[0]], ['elbow B₂₂', 1, 1, JOINT[1]], ['coupling B₁₂', 0, 1, '--c-v']].map(([n, a, b, col], j) => ({ x: ts, y: R.map((r) => r.B[a][b]), color: col, label: j ? n : `inertia (kg·m²) vs time (s): ${n}` })) }); hud.set('a', `Motion ${fmt(s.K)} J + height ${fmt(s.U - LOW)} J = ${fmt(s.E - LOW)} J: ${state.damping ? 'friction drains it' : 'always the same total'}`, 'good'); hud.set('b', `B(q)·q̈ + C(q, q̇)·q̇ + g(q) = τ. The shoulder now feels ${fmt(s.B[0][0])} kg·m²; stretched it is ${fmt(dyn2(ARM2, [0, 0], [0, 0]).B[0][0])}, folded back only ${fmt(dyn2(ARM2, [0, Math.PI], [0, 0]).B[0][0])}. Red arrows: weights.`); return;
      }
      S.n.show(false); const lim = Math.max(20, ...R.slice(8).flatMap((r) => r.tau.map(Math.abs))), rows = s.tau.map((v, j) => [['shoulder', 'elbow'][j], v, JOINT[j]]); rows.top = lim; [0, 1].forEach((j) => turn(c, p[j], s.tau[j] / lim, JOINT[j], j ? 0.32 : 0.4)); c.text('torque of the motors', 3.6, 2.2); signed(c, 3.6, 1.55, 1.35, rows, 'N·m'); const er = s.e.map((v, j) => [['shoulder', 'elbow'][j], v / DEG, JOINT[j]]); er.top = Math.max(5, ...R.flatMap((r) => r.e.map((v) => Math.abs(v) / DEG))); c.text('still missing to the target', 3.6, -0.3); signed(c, 3.6, -0.95, 1.35, er, '°'); c.end();
      plots.a.draw({ xlim: [0, T], cursor: s.t, series: [0, 1].map((j) => ({ x: ts, y: R.map((r) => r.e[j] / DEG), color: JOINT[j], label: j ? 'elbow' : 'error (°) vs time (s): shoulder' })), ...(Math.max(...R.map((r) => Math.hypot(...r.e))) < 0.01 ? { ylim: [-1, 1] } : {}) }); const fin = Math.hypot(...R.at(-1).e) / DEG, peak = Math.max(...R.map((r) => Math.hypot(...r.e))) / DEG;
      if (cs === 'pd') { const g = dyn2(ARM2, tgt, [0, 0]).g, off = pdOffset(tgt, state.Kp); hud.set('a', `After ${T} s the arm is ${fmt(fin)}° from the target${state.gcomp ? '' : `: the springs hold the weight only by staying stretched, near (${fmt(off[0] / DEG)}°, ${fmt(off[1] / DEG)}°)`}`, fin < 0.5 ? 'good' : 'bad'); hud.set('b', `τ = K_P·(target − angle) − K_D·speed${state.gcomp ? ' + g(q)' : ''}. Holding the target pose takes ${fmt(g[0])} N·m at the shoulder and ${fmt(g[1])} N·m at the elbow, just for the weight. A small K_D lets the arm swing past, a large one makes it creep.`); } else { hud.set('a', `Largest distance from the moving shadow ${fmt(peak)}°, after ${T} s ${fmt(fin)}°`, peak < 1 ? 'good' : 'bad'); hud.set('b', state.law === 'ct' ? `τ = B̂·(planned acceleration + K_D·ė + K_P·e) + Ĉ·q̇ + ĝ. The model cancels weight and inertia, and each joint behaves like a simple mass on a spring.${state.err ? ` Here the model believes the arm is ${fmt(100 * state.err)} % lighter than it is, so the arm hangs low.` : ''}` : 'Springs react only after the arm has fallen behind: it lags the move and catches up when the move is over. The move takes 1.5 s.'); }
    };
    return C.run({ free: run, pd: run, ct: run }, { free: (s) => (Math.abs(Math.cos(s.a1 * DEG)) + Math.abs(Math.cos((s.a1 + s.a2) * DEG)) > 1e-9 ? D : 0), pd: D, ct: D });
  },
};
