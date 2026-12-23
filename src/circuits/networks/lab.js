// Networks: series and parallel, Kirchhoff's current law, Thévenin, superposition, the circuit as a landscape of
// voltage (wires level, resistors as ramps, charges rolling down), and the step response of R, L and C.
// Charges run along every branch at a speed proportional to its current; a wire has the colour of its voltage.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createColumns } from '../../physics/scene.js';
import { solve, parallel, thevenin, rlcStep, damping } from './model.js';

const ohm = (r) => (r >= 1e6 ? `${fmt(r / 1e6)} MΩ` : r >= 1000 ? `${fmt(r / 1000)} kΩ` : `${fmt(r)} Ω`), ma = (i) => `${fmt(i * 1e3)} mA`;
const K = 26, D = 10, RA = 100, RB = 200, RC3 = 300; // K: units a second per ampere
const COL = ['--c-B', '--c-I', '--c-v'];

export default {
  id: 'networks', title: 'Networks', size: 6, plain: true, cam: 'flat', cameras: { ...KITCAMS, land: { pos: [8, -13, 8.5], target: [0, 0, 0] } }, duration: D,
  defaults: { V: 10, R1: 100, R2: 200, R3: 300, R4: 150, par: false, on3: true, RL: 470, V2: 5, Rs: 40, Lm: 10, Cu: 1 },
  cases: [
    { id: 'sp', label: 'Series and parallel', idea: 'One after the other, the same charges pass both lamps and share the push of the battery. Side by side, each lamp gets the full push, and the charges divide between them.', plots: [], set: {}, examples: [
      { id: 'par', label: 'Parallel: same voltage, currents split', controls: ['par', 'R2'], set: { par: true } },
      { id: 'big', label: 'Series with a big R2: it takes most of V', controls: ['R2'], set: { R2: 900 } },
    ] },
    { id: 'kcl', label: 'Kirchhoff: currents at a node', idea: 'Charge never piles up where wires meet: as much flows out of the junction as flows in. Open a branch and only its own share disappears.', plots: [], set: {}, examples: [
      { id: 'open', label: 'Open one branch', controls: ['on3'], set: { on3: false } },
    ] },
    { id: 'thevenin', label: 'Thévenin equivalent', idea: 'Hide any net of batteries and resistors in a box. From outside nobody can tell it from one battery with one resistor: every load gets the same current from both.', plots: ['a'], set: {}, examples: [
      { id: 'match', label: 'Load = R_th: maximum power', controls: ['RL'], set: { RL: 66.7 } },
    ] },
    { id: 'super', label: 'Superposition', idea: 'Two batteries at once look hard. Take one at a time, with a plain wire in place of the other, and add the two results: that is exactly what both together do.', plots: [], set: {}, examples: [
      { id: 'one', label: 'Only V1 (V2 replaced by a wire)', controls: ['V'], set: { V2: 0 } },
      { id: 'two', label: 'Only V2', controls: ['V2'], set: { V: 0 } },
    ] },
    { id: 'landscape', label: 'Potential landscape (3D)', cam: 'land', idea: 'Lift every wire to the height of its voltage. The battery is a lift, each resistor a ramp, and the charges roll down. Whatever way they take, they come down exactly as much as they went up.', plots: [], set: {}, examples: [
      { id: 'steep', label: 'Big R1: a long steep drop', controls: ['R1'], set: { R1: 600 } },
    ] },
    { id: 'rlc', label: 'RLC step response', idea: 'Switch on a battery, and the coil does not let the current stop when the capacitor is full: it fills too much, swings back, and swings again. The resistor calms it down.', plots: ['a'], set: {}, examples: [
      { id: 'under', label: 'Small R: rings', controls: ['Rs'], set: { Rs: 20 } },
      { id: 'crit', label: 'Critically damped', controls: ['Rs'], set: { Rs: 200 } },
      { id: 'over', label: 'Large R: sluggish', controls: ['Rs'], set: { Rs: 800 } },
    ] },
  ],
  controls: [
    { title: 'Circuit', show: (s) => s.case === 'sp', items: [{ id: 'par', label: 'Side by side (parallel)', type: 'check' }, { id: 'R2', label: 'R2', unit: 'Ω', min: 10, max: 1000, log: true }, { id: 'R1', label: 'R1', unit: 'Ω', min: 10, max: 1000, log: true }, { id: 'V', label: 'Battery', unit: 'V', min: 1, max: 20, step: 0.1 }] },
    { title: 'Branches', show: (s) => s.case === 'kcl', items: [{ id: 'on3', label: 'Branch 3 connected', type: 'check' }, { id: 'R3', label: 'R3', unit: 'Ω', min: 30, max: 1000, log: true }, { id: 'R1', label: 'R1', unit: 'Ω', min: 30, max: 1000, log: true }, { id: 'R2', label: 'R2', unit: 'Ω', min: 30, max: 1000, log: true }] },
    { title: 'Load', show: (s) => s.case === 'thevenin', items: [{ id: 'RL', label: 'Load', unit: 'Ω', min: 10, max: 10000, log: true }] },
    { title: 'Inside the box', fold: true, show: (s) => s.case === 'thevenin', items: [{ id: 'V', label: 'Battery', unit: 'V', min: 1, max: 20, step: 0.1 }, { id: 'R1', label: 'R1', unit: 'Ω', min: 10, max: 1000, log: true }, { id: 'R2', label: 'R2', unit: 'Ω', min: 10, max: 1000, log: true }] },
    { title: 'Batteries', show: (s) => s.case === 'super', items: [{ id: 'V', label: 'V1', unit: 'V', min: 0, max: 20, step: 0.1 }, { id: 'V2', label: 'V2', unit: 'V', min: -20, max: 20, step: 0.1 }] },
    { title: 'Circuit', show: (s) => s.case === 'landscape', items: [{ id: 'R1', label: 'R1', unit: 'Ω', min: 10, max: 1000, log: true }, { id: 'R2', label: 'R2', unit: 'Ω', min: 10, max: 1000, log: true }, { id: 'R3', label: 'R3', unit: 'Ω', min: 10, max: 1000, log: true }, { id: 'R4', label: 'R4', unit: 'Ω', min: 10, max: 1000, log: true }, { id: 'V', label: 'Battery', unit: 'V', min: 1, max: 20, step: 0.1 }] },
    { title: 'Circuit', show: (s) => s.case === 'rlc', items: [{ id: 'Rs', label: 'R', unit: 'Ω', min: 1, max: 1000, log: true }, { id: 'Lm', label: 'L', unit: 'mH', min: 1, max: 100, log: true }, { id: 'Cu', label: 'C', unit: 'µF', min: 0.1, max: 10, log: true }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases();
    C.on('sp kcl thevenin super rlc', (g) => ({ c: createCircuit(k, { parent: g }), cols: createColumns(k, { parent: g, n: 6 }), box: k.box({ parent: g, color: '--c-F', opacity: 0.08 }), box2: k.box({ parent: g, color: '--c-F', opacity: 0.08 }) }));
    C.on('landscape', (g) => ({ c: createCircuit(k, { parent: g, id: 'ld', balls: 900 }), ramps: Array.from({ length: 4 }, () => k.sheet({ nu: 1, nv: 1, color: '--c-I', opacity: 0.85, parent: g })), rails: Array.from({ length: 4 }, () => k.rod({ parent: g, r: 0.03, color: '--c-I' })) }));
    const lamp = (R, P) => clamp(Math.sqrt(P / 0.6)); // brightness of a lamp of power P
    const draw = {
      sp(S, t) {
        const { V, R1, R2, par } = state, c = S.c, a = -4.6, z = 1.8; S.box.show(false); S.box2.show(false); c.begin();
        if (!par) {
          const I = V / (R1 + R2), V1 = I * R1, V2 = I * R2, sh = K * I * t * 1.6, m = V2 / V, b = -0.4;
          const p1 = [[a, 0.6], [a, z], [-3.2, z]], p2 = [[-1.8, z], [b, z], [b, 0.7]], p3 = [[b, -0.7], [b, -z], [a, -z], [a, -0.6]]; c.source([a, -0.6], [a, 0.6], `${fmt(V)} V`, { u0: 0, u1: 1 }).wire(p1, 1).lamp([-3.2, z], [-1.8, z], `R1 = ${ohm(R1)}`, { glow: lamp(R1, V1 * I), u0: 1, u1: m }).wire(p2, m).lamp([b, 0.7], [b, -0.7], `R2 = ${ohm(R2)}`, { glow: lamp(R2, V2 * I), u0: m, u1: 0 }).wire(p3, 0).flow(p1, sh).flow(p2, sh).flow(p3, sh);
          S.cols.set(2.6, -1.8, 3.4, V, [['over R1', V1, '--c-B'], ['over R2', V2, '--c-I'], ['battery', V, '--c-north']], 'V', 1.1);
          hud.set('a', `One current for both: I = V/(R1 + R2) = ${fmt(V)}/${fmt(R1 + R2)} = ${ma(I)}`, 'good'); hud.set('b', `The voltage is shared: ${fmt(V1)} V + ${fmt(V2)} V = ${fmt(V)} V. The bigger resistance takes the bigger share.`);
        } else {
          const I1 = V / R1, I2 = V / R2, I = I1 + I2, x = -2.4, b = -0.4, s = (i) => K * i * t * 0.8;
          const A = [[a, 0.6], [a, z], [x, z]], B = [[x, -z], [a, -z], [a, -0.6]]; c.source([a, -0.6], [a, 0.6], `${fmt(V)} V`, { u0: 0, u1: 1 }).wire(A, 1).wire([[x, z], [b, z], [b, 0.7]], 1).wire([[x, z], [x, 0.7]], 1).wire([[b, -0.7], [b, -z], [x, -z], [x, -0.7]], 0).wire(B, 0).dot([x, z], 1).dot([x, -z], 0);
          c.lamp([x, 0.7], [x, -0.7], `R1 = ${ohm(R1)}`, { glow: lamp(R1, V * I1), u0: 1, u1: 0, side: -1 }).lamp([b, 0.7], [b, -0.7], `R2 = ${ohm(R2)}`, { glow: lamp(R2, V * I2), u0: 1, u1: 0 });
          c.flow(A, s(I)).flow([[x, z], [x, 0.7]], s(I1)).flow([[x, -0.7], [x, -z]], s(I1)).flow([[x, z], [b, z], [b, 0.7]], s(I2)).flow([[b, -0.7], [b, -z], [x, -z]], s(I2)).flow(B, s(I));
          S.cols.set(2.6, -1.8, 3.4, I * 1e3, [['in R1', I1 * 1e3, '--c-B'], ['in R2', I2 * 1e3, '--c-I'], ['battery', I * 1e3, '--c-E']], 'mA', 1.1);
          hud.set('a', `The currents add: ${fmt(I1 * 1e3)} + ${fmt(I2 * 1e3)} = ${ma(I)}`, 'good'); hud.set('b', `Both get the full ${fmt(V)} V. Together they are R1·R2/(R1 + R2) = ${ohm(parallel(R1, R2))}, less than either alone.`);
        } c.end();
      },
      kcl(S, t) {
        const R = [state.R1, state.R2, state.R3], on = [true, true, state.on3], I = R.map((r, i) => (on[i] ? state.V / r : 0)), T = I.reduce((a, b) => a + b, 0), xs = [-2.6, -1.1, 0.4], a = -5, z = 1.9, c = S.c, s = (i) => K * 0.8 * i * t; S.box.show(false); S.box2.show(false);
        c.begin().source([a, -0.6], [a, 0.6], `${fmt(state.V)} V`, { u0: 0, u1: 1 }).wire([[a, 0.6], [a, z], [xs[2], z]], 1).wire([[xs[2], -z], [a, -z], [a, -0.6]], 0);
        xs.forEach((x, i) => { if (i === 2) c.switch([x, z], [x, 0.7], on[2], '', { u0: 1, u1: on[2] ? 1 : 0 }); else c.wire([[x, z], [x, 0.7]], 1); c.resistor([x, 0.7], [x, -0.7], ohm(R[i]), { color: COL[i], half: 0.45, u0: on[i] ? 1 : 0, u1: 0 }).wire([[x, -0.7], [x, -z]], 0).dot([x, z], 1).dot([x, -z], 0); if (on[i]) c.flow([[x, z], [x, 0.6]], s(I[i]), { color: COL[i] }).flow([[x, -0.6], [x, -z]], s(I[i]), { color: COL[i] }); });
        const r1 = I[1] + I[2]; c.flow([[a, 0.6], [a, z], [xs[0], z]], s(T)).flow([[xs[0], z], [xs[1], z]], s(r1)).flow([[xs[1], z], [xs[2], z]], s(I[2]), { color: COL[2] }).flow([[xs[1], -z], [xs[0], -z]], s(r1)).flow([[xs[2], -z], [xs[1], -z]], s(I[2]), { color: COL[2] }).flow([[xs[0], -z], [a, -z], [a, -0.6]], s(T)).text('junctions', xs[1], z + 0.35).end();
        // what goes in, and what comes out stacked on itself
        S.cols.set(2.4, -1.8, 3.4, T * 1e3, [['in', T * 1e3, '--c-E'], ...I.map((v, i) => [`out ${i + 1}`, v * 1e3, COL[i]])], 'mA', 0.95);
        hud.set('a', `In: ${ma(T)}. Out: ${I.map((v) => fmt(v * 1e3)).join(' + ')} = ${ma(T)}`, 'good'); hud.set('b', `Each branch takes V/R by itself: the others do not notice when one is opened.`);
      },
      thevenin(S, t) {
        const { V, R1, R2, RL } = state, T = thevenin(V, R1, R2), I = T.Vth / (T.Rth + RL), VL = I * RL, P = VL * I, c = S.c, g = clamp(P / (T.Vth ** 2 / 4 / T.Rth)), s = K * 1.3 * I * t, I2 = VL / R2, I1 = I + I2, w = (x) => x / V; S.cols.show(false);
        const one = (z, inside, src, end, a) => { const top = z + 1, bot = z - 1; c.source([-4.8, z - 0.5], [-4.8, z + 0.5], src, { side: 1, u0: 0, u1: w(inside ? V : T.Vth) }).wire([[-4.8, z + 0.5], [-4.8, top], [-4.1, top]], w(inside ? V : T.Vth)).resistor([-4.1, top], [-2.9, top], inside ? `R1 ${ohm(R1)}` : `R_th ${ohm(T.Rth)}`, { side: -1, u0: w(inside ? V : T.Vth), u1: w(VL) }).wire([[-2.9, top], [2.6, top], [2.6, z + 0.5]], w(VL)).wire([[2.6, z - 0.5], [2.6, bot], [-4.8, bot], [-4.8, z - 0.5]], 0).lamp([2.6, z + 0.5], [2.6, z - 0.5], `load: ${fmt(VL)} V, ${ma(I)}`, { glow: g, u0: w(VL), u1: 0 }); };
        c.begin(); one(1.45, true, `${fmt(V)} V`); one(-1.45, false, `${fmt(T.Vth)} V`); c.resistor([-1.6, 2.45], [-1.6, 0.45], `R2 ${ohm(R2)}`, { u0: w(VL), u1: 0, half: 0.4 }).dot([-1.6, 2.45], w(VL)).dot([-1.6, 0.45], 0);
        c.flow([[-4.8, 1.95], [-4.8, 2.45], [-4.1, 2.45]], K * 1.3 * I1 * t).flow([[-2.9, 2.45], [-1.6, 2.45]], K * 1.3 * I1 * t).flow([[-1.6, 2.45], [2.6, 2.45], [2.6, 1.95]], s).flow([[2.6, 0.95], [2.6, 0.45], [-1.6, 0.45]], s).flow([[-1.6, 0.45], [-4.8, 0.45], [-4.8, 0.95]], K * 1.3 * I1 * t).flow([[-4.8, -0.95], [-4.8, -0.45], [-4.1, -0.45]], s).flow([[-2.9, -0.45], [2.6, -0.45], [2.6, -0.95]], s).flow([[2.6, -1.95], [2.6, -2.45], [-4.8, -2.45], [-4.8, -1.95]], s);
        S.box.set(-5.4, -0.2, 0.4, 0.5, 0.2, 2.75); S.box2.set(-5.4, -0.2, 0.4, 0.5, -2.7, -0.15); c.text('the real net', 0.8, 2.75).text('its double', 0.8, -0.15).end();
        const lr = samples(1, 4, 200), p = (r) => (T.Vth / (T.Rth + r)) ** 2 * r * 1e3; plots.a.draw({ xlim: [1, 4], cursor: Math.log10(RL), series: [{ x: lr, y: lr.map((l) => p(10 ** l)), color: '--c-E', label: 'power in the load (mW) vs log₁₀ of the load (Ω)' }] });
        hud.set('a', `V_th = V·R2/(R1 + R2) = ${fmt(T.Vth)} V, R_th = R1 and R2 in parallel = ${ohm(T.Rth)}`, 'good'); hud.set('b', Math.abs(RL / T.Rth - 1) < 0.1 ? `Load = R_th: the most power it can get, ${fmt(P * 1e3)} mW. As much again is lost inside.` : `The load gets ${fmt(P * 1e3)} mW, the most it could get is ${fmt(p(T.Rth))} mW, at ${ohm(T.Rth)}.`);
      },
      super(S, t) {
        const vm = (a, b) => solve(3, [[2, 1, RA], [3, 1, RB], [1, 0, RC3]], { 2: a, 3: b }).v[1], { V, V2 } = state, top = Math.max(1, V, Math.abs(V2)), u = (v) => clamp(0.5 + v / top / 2), c = S.c; S.cols.show(false); S.box.show(false); S.box2.show(false);
        c.begin(); const one = (x, A, B, na, nb) => {
          const m = vm(A, B), l = x - 1.35, r = x + 1.35, z = 1.3, i1 = (A - m) / RA, i2 = (B - m) / RB, i3 = m / RC3, s = (i) => K * 1.2 * i * t;
          if (na) c.source([l, -0.6], [l, 0.6], `${fmt(A)} V`, { side: -1, u0: 0.5, u1: u(A) }); else c.wire([[l, -0.6], [l, 0.6]], 0.5); if (nb) c.source(B < 0 ? [r, 0.6] : [r, -0.6], B < 0 ? [r, -0.6] : [r, 0.6], `${fmt(B)} V`, { side: B < 0 ? -1 : 1, u0: B < 0 ? u(B) : 0.5, u1: B < 0 ? 0.5 : u(B) }); else c.wire([[r, -0.6], [r, 0.6]], 0.5);
          c.wire([[l, 0.6], [l, z], [l + 0.25, z]], u(A)).resistor([l + 0.25, z], [x - 0.15, z], `${RA}`, { half: 0.3, u0: u(A), u1: u(m) }).wire([[x - 0.15, z], [x + 0.15, z]], u(m)).resistor([x + 0.15, z], [r - 0.25, z], `${RB}`, { half: 0.3, u0: u(m), u1: u(B) }).wire([[r - 0.25, z], [r, z], [r, 0.6]], u(B)).resistor([x, z], [x, -z], `${RC3} Ω`, { half: 0.4, u0: u(m), u1: 0.5, heat: clamp(Math.abs(m) / 10) }).wire([[l, -0.6], [l, -z], [r, -z], [r, -0.6]], 0.5).dot([x, z], u(m));
          c.flow([[l, 0.6], [l, z], [x, z]], s(i1), { sp: 0.36 }).flow([[r, 0.6], [r, z], [x, z]], s(i2), { sp: 0.36 }).flow([[x, z], [x, 0.4]], s(i3)).flow([[x, -0.4], [x, -z]], s(i3)).flow([[x, -z], [l, -z], [l, -0.6]], s(i1)).flow([[x, -z], [r, -z], [r, -0.6]], s(i2)); c.text(`middle: ${fmt(m)} V`, x, z + 0.75, '--c-v'); return m; };
        const a = one(-4.7, V, 0, true, false), b = one(0, 0, V2, false, true), ab = one(4.7, V, V2, true, true); c.text('+', -2.3, 0).text('=', 2.3, 0).text('V1 alone', -4.7, -1.75).text('V2 alone', 0, -1.75).text('both', 4.7, -1.75).end();
        hud.set('a', `${fmt(a)} V + ${fmt(b)} V = ${fmt(ab)} V`, 'good'); hud.set('b', 'It works for voltages and currents, because each grows in proportion to its cause. It does not work for heat, which grows with the square.');
      },
      landscape(S, t) {
        const { V, R1, R2, R3, R4 } = state, s = solve(3, [[1, 2, R1], [2, 0, R2], [2, 3, R3], [3, 0, R4]], { 1: V }), v = s.v, F = -1.9, z = (x) => F + 3.4 * x / V, [I1, I2, I3] = s.I, c = S.c, y1 = 1.7, y0 = -1.7, X = [-3.6, 0, 3.6], w = (x) => x / V;
        const wire = (p, u) => { p.forEach((q, i) => { c.ball(q, 0.06, c.volt(u)); if (i) c.tube(p[i - 1], q, 0.06, c.volt(u)); }); }, run = (p, sh) => { const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(...p[i].map((q, j) => q - p[i - 1][j]))); const n = Math.max(1, Math.round(L.at(-1) / 0.5)), st = L.at(-1) / n; let j = 0; for (let i = 0, d = ((sh % st) + st) % st; i < n; i++, d += st) { while (j < p.length - 2 && L[j + 1] < d) j++; const q = (d - L[j]) / (L[j + 1] - L[j] || 1); c.ball(p[j].map((e, m) => e + q * (p[j + 1][m] - e) + (m === 2 ? 0.13 : 0)), 0.1, '--c-E'); } };
        c.begin(); const h = [z(v[1]), z(v[2]), z(v[3])], a = 0.5;
        wire([[X[0], y1, h[0]], [X[0] + a, y1, h[0]]], 1); wire([[X[1] - a, y1, h[1]], [X[1] + a, y1, h[1]]], w(v[2])); wire([[X[1], y1, h[1]], [X[1], y1 - a, h[1]]], w(v[2])); wire([[X[2] - a, y1, h[2]], [X[2], y1, h[2]], [X[2], y1 - a, h[2]]], w(v[3])); wire([[X[0], y0, F], [X[2], y0, F]], 0); for (const x of [X[1], X[2]]) wire([[x, y0 + a, F], [x, y0, F]], 0);
        c.tube([X[0], y0, F], [X[0], y1, h[0]], 0.13, '--c-south'); X.forEach((x, i) => c.tube([x, y1, F], [x, y1, h[i]], 0.022, '--ink-dim'));
        [[[X[0] + a, y1, h[0]], [X[1] - a, y1, h[1]]], [[X[1], y1 - a, h[1]], [X[1], y0 + a, F]], [[X[1] + a, y1, h[1]], [X[2] - a, y1, h[2]]], [[X[2], y1 - a, h[2]], [X[2], y0 + a, F]]].forEach(([p, q], i) => { const alongX = p[1] === q[1], W = 0.26; S.ramps[i].mold((u, e) => [p[0] + (q[0] - p[0]) * u + (alongX ? 0 : (e - 0.5) * 2 * W), p[1] + (q[1] - p[1]) * u + (alongX ? (e - 0.5) * 2 * W : 0), p[2] + (q[2] - p[2]) * u - 0.02]); S.rails[i].between(p, q); });
        const sp = K * 0.9 * t; run([[X[1], y0, F], [X[0], y0, F], [X[0], y1, h[0]], [X[0] + a, y1, h[0]], [X[1] - a, y1, h[1]], [X[1], y1, h[1]]], I1 * sp); run([[X[1], y1, h[1]], [X[1], y1 - a, h[1]], [X[1], y0 + a, F], [X[1], y0, F]], I2 * sp); run([[X[1], y1, h[1]], [X[1] + a, y1, h[1]], [X[2] - a, y1, h[2]], [X[2], y1, h[2]], [X[2], y1 - a, h[2]], [X[2], y0 + a, F], [X[2], y0, F], [X[1], y0, F]], I3 * sp); c.end();
        k.say('l0', `${fmt(V)} V`, X[0], y1, h[0] + 0.45, '--c-north'); k.say('l1', `${fmt(v[2])} V`, X[1], y1, h[1] + 0.5); k.say('l2', `${fmt(v[3])} V`, X[2], y1, h[2] + 0.5); k.say('l3', 'ground, 0 V', X[0], y0, F - 0.35, '--c-B'); k.say('l4', 'battery', X[0] - 0.75, 0, (F + h[0]) / 2);
        [['R1', X[0] / 2, y1 + 0.5, (h[0] + h[1]) / 2 + 0.3, R1], ['R2', X[1] + 0.8, 0, (h[1] + F) / 2 + 0.2, R2], ['R3', X[2] / 2, y1 + 0.5, (h[1] + h[2]) / 2 + 0.3, R3], ['R4', X[2] + 0.8, 0, (h[2] + F) / 2 + 0.2, R4]].forEach(([n, x, y, q, r]) => k.say(n, `${n} ${ohm(r)}`, x, y, q, '--c-I'));
        hud.set('a', `Up ${fmt(V)} V; down ${fmt(V - v[2])} V in R1 and ${fmt(v[2])} V in R2: the same`, 'good'); hud.set('b', `A ramp is as high as I·R. Through R3 and R4 the way down is ${fmt(v[2] - v[3])} + ${fmt(v[3])} = ${fmt(v[2])} V too. This is Kirchhoff's voltage law.`);
      },
      rlc(S, t) {
        const R = state.Rs, L = state.Lm * 1e-3, Cf = state.Cu * 1e-6, d = damping({ R, L, C: Cf }), T = 40 / d.w0, q = Math.max(0, t - 0.6) / (D - 0.6) * T, f = (x) => rlcStep(Math.max(0, x), { R, L, C: Cf }), v = f(q), e = 1e-3 / d.w0, i = (f(q + e) - f(q)) / e * Cf, Im = Math.sqrt(Cf / L), c = S.c, a = -4, b = 3.4, z = 1.8, on = t > 0.6, u = (x) => clamp(0.5 + x / 4), vr = on ? 1 - i * R : 0; S.cols.show(false); S.box.show(false); S.box2.show(false);
        const sh = v * 3;
        c.begin().source([a, -0.6], [a, 0.6], '1 V', { u0: 0.5, u1: u(1) }).wire([[a, 0.6], [a, z]], u(1)).switch([a, z], [-2.6, z], on, on ? '' : 'switch', { u0: u(1), u1: on ? u(1) : 0.5 }).resistor([-2.6, z], [-0.9, z], `R ${ohm(R)}`, { heat: clamp((i / Im) ** 2 * R / 60), u0: on ? u(1) : 0.5, u1: u(vr) }).inductor([-0.9, z], [1.3, z], `L ${fmt(state.Lm)} mH`, { i: i / Im, half: 0.7, r: 0.26, u0: u(vr), u1: u(v) }).wire([[1.3, z], [b, z], [b, 0.8]], u(v)).capacitor([b, 0.8], [b, -0.8], `${fmt(state.Cu)} µF: ${fmt(v, 2)} V`, { q: v / 2, u0: u(v), u1: 0.5, w: 0.8, gap: 0.24, n: 14 }).wire([[b, -0.8], [b, -z], [a, -z], [a, -0.6]], 0.5);
        c.flow([[a, 0.6], [a, z]], sh).flow([[-2.6, z], [-2.2, z]], sh).flow([[-1.3, z], [-0.9, z]], sh).flow([[1.2, z], [b, z], [b, 0.3]], sh).flow([[b, -0.3], [b, -z], [a, -z], [a, -0.6]], sh).end();
        const x = samples(0, 40, 400); plots.a.draw({ xlim: [0, 40], ylim: [0, 2.05], cursor: q * d.w0, series: [{ x: [0, 40], y: [1, 1], color: '--c-ref', width: 1.4, label: 'voltage (V) vs ω₀t: battery' }, { x, y: x.map((w) => f(w / d.w0)), color: '--c-north', label: 'capacitor' }] });
        hud.set('a', `Damping ζ = (R/2)·√(C/L) = ${fmt(d.z)}: ${d.z < 0.98 ? 'it overshoots and rings' : d.z < 1.02 ? 'the fastest without overshoot' : 'slow, no overshoot'}`, d.z < 0.3 ? 'bad' : 'good'); hud.set('b', `Its own rhythm: f₀ = 1/(2π√(LC)) = ${fmt(d.w0 / 2 / Math.PI)} Hz. Slowed down ${fmt((D - 0.6) / T, 2)} times.`);
      },
    };
    return C.run(draw, { sp: D, kcl: D, thevenin: D, super: D, landscape: D, rlc: D }, { ambient: ['sp', 'kcl', 'thevenin', 'super', 'landscape'] });
  },
};
