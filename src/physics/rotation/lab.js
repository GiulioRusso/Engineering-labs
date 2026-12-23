// Rotation: four round bodies race down a slope, a weight unwinds a spool, a skater pulls in the arms.
import * as THREE from 'three';
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createCut, createColumns, createArrow, createPerson, G as GOOD, B, E, I, R, F, DIM, DARK, deg } from '../scene.js';
import { SHAPES, inertia, rollAccel, rollTime, spoolAccel, skaterI, armRadius, G } from './model.js';

const L = 4, U = 1.6, RD = 0.36, KEYS = Object.keys(SHAPES), COL = { sphere: GOOD, disc: B, shell: E, hoop: R }, FL = -2.4, SLOW = 2;

export default {
  id: 'rotation', title: 'Rotation and rolling', size: 6, plain: true, cam: 'front', cameras: { ...KITCAMS, race: { pos: [9, -11, 8], target: [0, 0, -0.8] } }, duration: 4,
  defaults: { th: 20 * deg, M: 1, m: 0.5, Ms: 2, R: 0.2, I0: 1, mp: 2, r1: 0.8, r2: 0.25, w0: 2 },
  cases: [
    { id: 'rolling', label: 'Rolling race', cam: 'race', idea: 'Same slope, same weight, yet they do not arrive together. The more of its mass sits at the rim, the more energy a body spends on turning, and the less is left to go forward.', plots: [], set: { th: 20 * deg, M: 1 }, examples: [
      { id: 'mass', label: 'Five times heavier: same race', controls: ['M'], set: { M: 5 } },
      { id: 'steep', label: 'Steeper slope: same order', controls: ['th'], set: { th: 40 * deg } },
    ] },
    { id: 'spool', label: 'Falling mass and spool', idea: 'The falling weight has to spin the spool as well. It falls more slowly than a free one, and the missing speed is in the turning spool.', plots: [], set: { m: 0.5, Ms: 2, R: 0.2 }, examples: [
      { id: 'heavy', label: 'Heavy spool: slow fall', controls: ['Ms'], set: { Ms: 8 } },
      { id: 'light', label: 'Light spool: almost free fall', controls: ['Ms'], set: { Ms: 0.1 } },
    ] },
    { id: 'spin', label: 'Spinning skater', cam: 'iso', idea: 'Nobody pushes the skater, yet pulling the arms in makes the spin faster. Mass times distance squared goes down, so the turning speed goes up: their product stays the same.', plots: ['w'], set: { I0: 1, mp: 2, r1: 0.8, r2: 0.25, w0: 2 }, examples: [
      { id: 'out', label: 'Arms out: slows down', controls: ['r2'], set: { r1: 0.25, r2: 0.8, w0: 5.7 } },
      { id: 'empty', label: 'No weights in the hands', controls: ['mp'], set: { mp: 0.2 } },
    ] },
  ],
  controls: [
    { title: 'Slope', show: (s) => s.case === 'rolling', items: [
      { id: 'th', label: 'Angle θ', unit: '°', k: 1 / deg, min: 5 * deg, max: 50 * deg, step: deg },
      { id: 'M', label: 'Mass of each', unit: 'kg', min: 0.2, max: 10, step: 0.1 },
    ] },
    { title: 'Spool', show: (s) => s.case === 'spool', items: [
      { id: 'Ms', label: 'Spool mass', unit: 'kg', min: 0.1, max: 10, step: 0.1 },
      { id: 'm', label: 'Falling mass m', unit: 'kg', min: 0.1, max: 5, step: 0.05 },
    ] },
    { title: 'Skater', show: (s) => s.case === 'spin', items: [
      { id: 'r2', label: 'Arms pulled in to', unit: 'm', min: 0.25, max: 0.9, step: 0.01 },
      { id: 'mp', label: 'Weight in each hand', unit: 'kg', min: 0.1, max: 5, step: 0.1 },
    ] },
    { title: 'Start of the spin', fold: true, show: (s) => s.case === 'spin', items: [
      { id: 'r1', label: 'Arms at first', unit: 'm', min: 0.25, max: 0.9, step: 0.01 },
      { id: 'w0', label: 'Spin at first', unit: 'rad/s', min: 0.5, max: 8, step: 0.1 },
    ] },
  ],
  plots: [{ id: 'w', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: FL }), C = k.cases();
    C.on('rolling', (g) => ({ hill: createCut(k, { parent: g, d: 4.6, color: DARK }), lanes: k.curve({ parent: g, max: 12, width: 1.6, color: DIM }), finish: k.curve({ parent: g, max: 4, width: 4, color: '--ink' }), body: KEYS.map((q) => { const o = k.group(g), c = COL[q], r = RD; const main = q === 'hoop' ? k.solid(new THREE.TorusGeometry(r - 0.05, 0.06, 16, 48).rotateX(Math.PI / 2), { parent: o, color: c, metal: 0.4 }) : q === 'disc' ? k.disc({ parent: o, r, h: 0.24, color: c, metal: 0.2 }) : k.solid(new THREE.SphereGeometry(r, 32, 20), { parent: o, color: c }); if (q === 'shell') main.fade(0.38); if (q !== 'hoop') for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.ball({ parent: o, r: 0.05, color: '--ink', shadow: 0 }).set(0.6 * r * Math.cos(i * 2.1), s * (q === 'disc' ? 0.13 : 0.78 * r), 0.6 * r * Math.sin(i * 2.1)); else k.ball({ parent: o, r: 0.07, color: '--ink', shadow: 0 }).set(r - 0.05, 0, 0); return o; }) }));
    C.on('spool', (g) => ({ wheel: k.wheel({ parent: g, color: B, knob: '--ink' }), drum: k.disc({ parent: g, r: 1, h: 0.5, color: B, metal: 0.2 }), post: [0, 1].map(() => k.rod({ parent: g, r: 0.06, color: DARK })), rope: k.rod({ parent: g, r: 0.022, color: '--ink' }), m: k.block({ parent: g, color: I, metal: 0.3 }), free: k.block({ parent: g, color: DIM }).fade(0.5), col: createColumns(k, { parent: g }), T: createArrow(k, { parent: g, color: I, id: 'T' }), W: createArrow(k, { parent: g, color: F, id: 'W' }), marks: k.curve({ parent: g, max: 6, width: 1.4, color: '--ink-dim', dashed: true }) }));
    C.on('spin', (g) => ({ man: createPerson(k, { parent: g, h: 3.6 }), ice: k.disc({ parent: g, r: 2.7, h: 0.03, color: B }), ring: k.curve({ parent: g, max: 90, width: 2, color: DIM, dashed: true }), v: k.vector(GOOD, 0.05, g), col: createColumns(k, { parent: g, id: 'k' }) })); let phi = null, pk = '';
    const draw = {
      rolling(S, t) {
        const th = state.th, c = Math.cos(th), n = Math.sin(th), x0 = -L * U * c / 2, zt = FL + 0.05 + L * U * n; S.hill.cut([[x0, FL + 0.01], [x0, zt], [x0 + L * U * c, FL + 0.05], [x0 + L * U * c, FL + 0.01]]); const y = (j) => -1.7 + j * 1.13; S.lanes.segments([0, 1, 2, 3, 4].flatMap((j) => { const q = -2.28 + j * 1.13; return [x0, q, zt + 0.015, x0 + L * U * c, q, FL + 0.065]; })); S.finish.segments([x0 + L * U * c - 0.02, -2.28, FL + 0.08, x0 + L * U * c - 0.02, 2.28, FL + 0.08]);
        KEYS.forEach((q, j) => { const T = rollTime(q, th, L), tt = Math.max(0, t - 0.5), s = Math.min(L, 0.5 * rollAccel(q, th) * tt * tt), d = s * U, o = S.body[j]; o.position.set(x0 + d * c + RD * n, y(j), zt - d * n + RD * c + 0.02); o.rotation.y = d / RD; const done = tt >= T; k.say(`n${j}`, done ? `${fmt(T)} s` : SHAPES[q].label, o.position.x + (done ? 0.7 : 0), y(j), o.position.z + (done ? 0 : 0.62), COL[q]); });
        hud.set('a', `Always in this order: sphere, disc, hollow sphere, hoop (${KEYS.map((q) => fmt(rollTime(q, th, L))).join(', ')} s for 4 m)`, 'good'); hud.set('b', `a = g sin θ / (1 + c), where c is 0.4, 0.5, 0.67 and 1: the share of mass far from the centre. Mass (${fmt(state.M)} kg) and size cancel out. The hoop spends half its energy on turning, the sphere only 29 %.`);
      },
      spool(S, t) {
        const a = spoolAccel(state.m, state.Ms, state.R), H = 1.6, tt = Math.max(0, t - 0.6) / SLOW, y = Math.min(H, 0.5 * a * tt * tt), v = a * Math.min(tt, Math.sqrt(2 * H / a)), Rw = 0.45 + 0.28 * Math.sqrt(state.Ms / 10), zc = 1.5, u = 1.65, x = -1.6, yb = zc - 0.95, side = 0.34 + 0.14 * Math.cbrt(state.m), yf = Math.min(H, 0.5 * G * tt * tt);
        S.wheel.set(x, -0.3, zc, Rw, -y * u / Rw); S.drum.mesh.scale.set(Rw * 0.98, 1, Rw * 0.98); S.drum.set(x, 0, zc); S.post.forEach((p, i) => p.between([x + (i ? 0.5 : -0.5), 0.5, FL], [x, 0.5, zc])); const z = yb - y * u; S.rope.between([x + Rw, 0, zc], [x + Rw, 0, z]); S.m.mesh.scale.set(side, side, side); S.m.set(x + Rw, 0, z - side / 2); S.free.mesh.scale.set(side, side, side); S.free.set(x + Rw + 1.5, 0, yb - yf * u - side / 2); k.say('fr', 'falling free', x + Rw + 1.5, 0, yb - yf * u + 0.25); k.say('sp', `spool ${fmt(state.Ms)} kg`, x - Rw - 0.75, 0, zc); S.marks.segments([x + Rw - 0.6, 0.1, yb - side, x + Rw + 2, 0.1, yb - side, x + Rw - 0.6, 0.1, yb - H * u - side, x + Rw + 2, 0.1, yb - H * u - side]);
        const kf = 1 / (state.m * G); S.W.set([x + Rw, -0.4, z - side / 2], [0, 0, -1], 1, `${fmt(state.m * G)} N`); S.T.set([x + Rw, -0.4, z], [0, 0, 1], state.m * (G - a) * kf, ''); k.say('T', `rope ${fmt(state.m * (G - a))} N`, x + Rw - 0.72, -0.4, z + 0.35, I); const J = inertia('disc', state.Ms, state.R), E0 = state.m * G * H; S.col.set(2.9, FL, 3, E0, [['height lost', state.m * G * y, E], ['falling', 0.5 * state.m * v * v, I], ['turning', 0.5 * J * (v / state.R) ** 2, B]], 'J', 1.05);
        hud.set('a', `It gains ${fmt(a)} m/s every second, instead of ${fmt(G)}`, 'good'); hud.set('b', `a = mg / (m + I/R²), and for a disc I/R² = M/2 = ${fmt(state.Ms / 2)} kg: the spool counts like that much extra mass that must be moved but does not pull. Time slowed ${SLOW} times.`);
      },
      spin(S, t) {
        const out = t > 5, r = out ? armRadius(t - 4.3, state.r2, state.r1) : armRadius(t, state.r1, state.r2), J = (q) => skaterI(state.I0, state.mp, q), Lm = J(state.r1) * state.w0, at = (q) => (q > 5 ? armRadius(q - 4.3, state.r2, state.r1) : armRadius(q, state.r1, state.r2)), w = Lm / J(r), key = [state.r1, state.r2, state.mp, state.w0].join(); if (key !== pk) { pk = key; phi = [0]; for (let i = 1; i <= 800; i++) phi.push(phi[i - 1] + Lm / J(at(i / 100)) / 100); }
        const a = phi[Math.min(800, Math.round(t * 100))], u = 2.3, sz = 0.13 + 0.1 * Math.cbrt(state.mp), zz = FL + 0.03 + 1.32 * 1.8; S.ice.mesh.rotation.x = Math.PI / 2; S.ice.set(0, 0, FL + 0.01).fade(0.25); S.man.set(0, 0, FL + 0.03, a, r * u, sz); S.ring.set(samples(0, 2 * Math.PI, 80).flatMap((q) => [r * u * Math.cos(q), r * u * Math.sin(q), zz])); S.v.set([r * u * Math.cos(a), r * u * Math.sin(a), zz], [-Math.sin(a), Math.cos(a), 0], 0.28 * w * r * 1.2); k.say('w', `${fmt(w / (2 * Math.PI), 2)} turns per second`, 0, 0, FL + 4, GOOD);
        const T = samples(0, 8, 200); plots.w.draw({ xlim: [0, 8], cursor: t, series: [{ x: T, y: T.map((q) => Lm / J(at(q))), color: GOOD, label: 'spin ω (rad/s) vs time (s)' }, { x: T, y: T.map((q) => J(at(q))), color: F, dash: [5, 4], label: 'moment of inertia I (kg·m²)' }] }); S.col.show(false);
        hud.set('a', `${fmt(J(r))} kg·m² × ${fmt(w)} rad/s = ${fmt(Lm)}: the product I·ω never changes`, 'good'); hud.set('b', `I = body + 2 m r² = ${fmt(state.I0)} + 2 × ${fmt(state.mp)} × ${fmt(r, 2)}² . Energy of the spin: ${fmt(Lm * Lm / (2 * J(r)))} J. It grows when the arms come in, because the muscles do work against the pull outwards.`);
      },
    };
    const run = C.run(draw, { spin: 8 }), ch = run.changed; run.changed = (id) => { ch(id); if (state.case === 'rolling') ctx.setClock(rollTime('hoop', state.th, L) + 2); if (state.case === 'spool') ctx.setClock(SLOW * Math.sqrt(3.2 / spoolAccel(state.m, state.Ms, state.R)) + 1.8); }; return run;
  },
};
