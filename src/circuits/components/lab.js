// The components one at a time, as solid parts in a loop. Charges run along the wires: they speed up with the
// current, stop when it stops and turn round when it reverses. A wire is red where the voltage is high, blue where it is low.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createColumns } from '../../physics/scene.js';
import { rc, rl, sineDrive, lcTank } from './model.js';

const ohm = (r) => (r >= 1e6 ? `${fmt(r / 1e6)} MΩ` : r >= 1000 ? `${fmt(r / 1000)} kΩ` : `${fmt(r)} Ω`);
const X0 = -2.6, X1 = 2.6, Z = 1.7, D = 10; // the loop
const UP = [[X0, 0.6], [X0, Z], [X1, Z], [X1, 0.6]], DOWN = [[X1, -0.6], [X1, -Z], [X0, -Z], [X0, -0.6]], ALL = [[X0, 0], [X0, Z], [X1, Z], [X1, -Z], [X0, -Z], [X0, 0]];
const NAME = { R: 'resistor', C: 'capacitor', L: 'inductor' };

export default {
  id: 'components', title: 'Components', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { V: 5, R: 100, Rc: 1000, C: 10, Lm: 100, kind: 'C', f: 50, Rt: 0 },
  cases: [
    { id: 'resistor', label: 'Source and resistor', idea: 'The battery pushes charges round the loop, the resistor holds them back. Push twice as hard and twice as many pass. In the resistor their push turns into heat.', plots: ['a'], set: {}, examples: [
      { id: 'double', label: 'Double the voltage: double the current', controls: ['V'], set: { V: 10 } },
      { id: 'small', label: 'Small R: lots of heat', controls: ['R'], set: { R: 10 } },
    ] },
    { id: 'capacitor', label: 'Capacitor', idea: 'Two plates that do not touch. Charge piles up on one and leaves the other, so current flows only while the plates fill or empty. The fuller they are, the slower it goes.', plots: ['a', 'b'], set: {}, examples: [
      { id: 'big', label: 'Bigger C: slower', controls: ['C'], set: { C: 47 } },
      { id: 'smallr', label: 'Smaller R: faster, bigger current', controls: ['Rc'], set: { Rc: 220 } },
    ] },
    { id: 'inductor', label: 'Inductor', idea: 'A coil makes the current lazy. To start it the coil must first build its magnetic field, and to stop it the field must fade: the current can never jump.', plots: ['a', 'b'], set: {}, examples: [
      { id: 'bigl', label: 'Bigger L: current slower to change', controls: ['Lm'], set: { Lm: 470 } },
    ] },
    { id: 'sine', label: 'Under a sine', idea: 'Shake each part to and fro. In a resistor the current follows the push at once, in a capacitor it runs a quarter turn ahead, in a coil a quarter turn behind.', plots: ['a'], set: {}, examples: [
      { id: 'R', label: 'Resistor: in step', controls: ['kind'], set: { kind: 'R' } },
      { id: 'L', label: 'Inductor: current lags 90°', controls: ['kind'], set: { kind: 'L' } },
      { id: 'hf', label: 'Capacitor at high frequency', controls: ['f'], set: { kind: 'C', f: 500 } },
    ] },
    { id: 'lc', label: 'LC: energy back and forth', idea: 'A full capacitor empties through a coil. The coil keeps the current going, so the capacitor fills again the other way round. The energy swings between the two like a pendulum.', plots: ['a'], set: {}, examples: [
      { id: 'lossy', label: 'With resistance: it dies out', controls: ['Rt'], set: { Rt: 2 } },
    ] },
  ],
  controls: [
    { title: 'Circuit', show: (s) => s.case === 'resistor', items: [{ id: 'V', label: 'Voltage', unit: 'V', min: -10, max: 10, step: 0.1 }, { id: 'R', label: 'Resistance', unit: 'Ω', min: 1, max: 1000, log: true }] },
    { title: 'Circuit', show: (s) => s.case === 'capacitor', items: [{ id: 'C', label: 'Capacitance', unit: 'µF', min: 1, max: 100, log: true }, { id: 'Rc', label: 'Resistance', unit: 'Ω', min: 100, max: 10000, log: true }, { id: 'V', label: 'Source', unit: 'V', min: 1, max: 10, step: 0.1 }] },
    { title: 'Circuit', show: (s) => s.case === 'inductor', items: [{ id: 'Lm', label: 'Inductance', unit: 'mH', min: 10, max: 1000, log: true }, { id: 'R', label: 'Resistance', unit: 'Ω', min: 10, max: 1000, log: true }, { id: 'V', label: 'Source', unit: 'V', min: 1, max: 10, step: 0.1 }] },
    { title: 'Drive', show: (s) => s.case === 'sine', items: [{ id: 'kind', label: 'Part', type: 'segmented', options: [['R', 'R'], ['C', 'C'], ['L', 'L']] }, { id: 'f', label: 'Frequency', unit: 'Hz', min: 5, max: 1000, log: true }] },
    { title: 'Tank', show: (s) => s.case === 'lc', items: [{ id: 'Lm', label: 'Inductance', unit: 'mH', min: 10, max: 1000, log: true }, { id: 'C', label: 'Capacitance', unit: 'µF', min: 1, max: 100, log: true }, { id: 'Rt', label: 'Series resistance', unit: 'Ω', min: 0, max: 20, step: 0.1 }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.6 }), C = k.cases();
    C.on('resistor capacitor inductor sine lc', (g) => ({ c: createCircuit(k, { parent: g }), cols: createColumns(k, { parent: g }), v: k.vector('--c-north', 0.05, g), i: k.vector('--c-E', 0.05, g), ring: k.curve({ parent: g, max: 80, width: 1.4, color: '--ink-dim' }) }));
    const tidy = (S) => { S.cols.show(false); S.v.set([0, 0, 0], [1, 0, 0], 0); S.i.set([0, 0, 0], [1, 0, 0], 0); S.ring.object.visible = false; };
    let film = 1; // seconds of circuit time in the whole film
    const slow = () => (film < D ? `Slowed down ${fmt(D / film, 2)} times.` : film > D * 1.02 ? `${fmt(film / D, 2)} times faster than real.` : '');
    const store = (S, t) => {
      tidy(S); const cap = state.case === 'capacitor', R = cap ? state.Rc : state.R, L = state.Lm * 1e-3, Cf = state.C * 1e-6, V = state.V, tau = cap ? R * Cf : L / R, P = 12 * tau, T = P; film = T; const q = t / D * T;
      const at = (x) => (cap ? rc(x, { V, R, C: Cf, P }) : rl(x, { V, R, L, P })), s = at(q), Im = V / R, vp = cap ? s.vC : s.vL, c = S.c; let Q = 0; if (cap) Q = s.vC / V; else { const n = 160; for (let j = 0; j < n; j++) Q += at((j + 0.5) * q / n).i / Im * q / n / tau; } const sh = Q * (cap ? 5 : 1.6), u = (v) => clamp(0.5 + v / V / 2);
      c.begin().source([X0, -0.6], [X0, 0.6], `source: ${fmt(s.vs)} V`, { ac: false, u0: 0.5, u1: u(s.vs) }).wire([[X0, 0.6], [X0, Z], [-0.8, Z]], u(s.vs)).resistor([-0.8, Z], [0.8, Z], `R ${ohm(R)}`, { heat: clamp((s.i / Im) ** 2), u0: u(s.vs), u1: u(vp) }).wire([[0.8, Z], [X1, Z], [X1, 0.8]], u(vp)).wire([[X1, -0.8], [X1, -Z], [X0, -Z], [X0, -0.6]], 0.5);
      if (cap) c.capacitor([X1, 0.8], [X1, -0.8], `${fmt(state.C)} µF, now ${fmt(s.vC)} V`, { q: s.vC / V, u0: u(vp), u1: 0.5, w: 0.75, gap: 0.24, n: 9 }); else c.inductor([X1, 0.8], [X1, -0.8], `${fmt(state.Lm)} mH, now ${fmt(s.i * 1e3)} mA`, { i: s.i / Im, u0: u(vp), u1: 0.5, half: 0.7, r: 0.26 });
      c.flow([[X0, 0.6], [X0, Z], [-0.45, Z]], sh).flow([[0.45, Z], [X1, Z], [X1, cap ? 0.28 : 0.7]], sh).flow([[X1, cap ? -0.28 : -0.7], [X1, -Z], [X0, -Z], [X0, -0.6]], sh).end();
      const xs = samples(0, T, 400), x = xs.map((v) => v / tau), pre = (f) => xs.map((v) => (v <= q ? f(at(v)) : NaN)), full = (f) => xs.map((v) => f(at(v)));
      plots.a.draw({ xlim: [0, T / tau], ylim: [-1.1 * V * (cap ? 0.05 : 1), 1.1 * V], cursor: q / tau, series: [{ x, y: full((z) => z.vs), color: '--c-ref', width: 1.4, label: 'voltage (V) vs time ÷ τ: source' }, { x, y: full((z) => (cap ? z.vC : z.vL)), color: '--c-north', label: cap ? 'capacitor' : 'coil' }] });
      plots.b.draw({ xlim: [0, T / tau], ylim: [(cap ? -1.15 : -0.1) * Im * 1e3, 1.15 * Im * 1e3], cursor: q / tau, series: [{ x, y: full((z) => z.i * 1e3), color: '--c-E', label: 'current (mA) vs time ÷ τ' }] });
      const E = cap ? 0.5 * Cf * s.vC ** 2 : 0.5 * L * s.i ** 2; hud.set('a', cap ? `τ = R·C = ${ohm(R)} × ${fmt(state.C)} µF = ${fmt(tau * 1e3)} ms: 63 % full after one τ, 99 % after five` : `τ = L/R = ${fmt(state.Lm)} mH / ${ohm(R)} = ${fmt(tau * 1e3)} ms: 63 % of the way after one τ`, 'good');
      hud.set('b', `${cap ? 'i = C·dv/dt' : 'v = L·di/dt'}. Stored now: ${fmt(E * 1e3)} mJ. ${slow()}`);
    };
    const draw = {
      resistor(S, t) {
        tidy(S); const I = state.V / state.R, P = state.V * I, sp = Math.sign(I) * Math.min(3.2, 0.25 + 9 * Math.abs(I) ** 0.8) * (I ? 1 : 0), top = clamp(0.5 + state.V / 20), c = S.c;
        c.begin().source([X0, -0.6], [X0, 0.6], `${fmt(state.V)} V`, { u0: 0.5, u1: top }).wire(UP, top).resistor([X1, 0.6], [X1, -0.6], `${ohm(state.R)}`, { heat: clamp(Math.sqrt(P / 2.5)), half: 0.55, r: 0.24, u0: top, u1: 0.5 }).wire(DOWN, 0.5).flow(UP, sp * t).flow(DOWN, sp * t).text('current →', 0, Z + 0.34, '--c-E').end();
        const v = samples(-10, 10, 41); plots.a.draw({ xlim: [-10, 10], cursor: state.V, series: [{ x: v, y: v.map((x) => x / state.R * 1e3), color: '--c-E', label: 'current (mA) vs voltage (V)' }] });
        hud.set('a', `I = V/R = ${fmt(state.V)} V / ${ohm(state.R)} = ${fmt(I * 1e3)} mA`, 'good'); hud.set('b', `Heat: P = V·I = ${fmt(P)} W. The same current leaves the resistor as enters it.`);
      },
      capacitor: store, inductor: store,
      sine(S, t) {
        tidy(S); const s = sineDrive(state.kind, { V: 1, f: state.f, R: 100, C: 10e-6, L: 0.1 }), th = 2 * Math.PI * t / D * 2, v = Math.sin(th), i = Math.sin(th + s.phi), c = S.c, X = -1.2, top = 0.5 + v / 2; film = 2 / state.f;
        const L0 = -4.6, p = [[L0, 0.36], [L0, Z], [X, Z], [X, 0.7]], q = [[X, -0.7], [X, -Z], [L0, -Z], [L0, -0.36]], sh = -Math.cos(th + s.phi) * 0.9, o = { u0: top, u1: 0.5, heat: i * i, q: v, i, half: 0.55, w: 0.6 };
        c.begin().source([L0, -0.6], [L0, 0.6], '1 V', { ac: true, swing: v, u0: 0.5, u1: top }).wire(p, top).wire(q, 0.5)[NAME[state.kind]]([X, 0.7], [X, -0.7], { R: '100 Ω', C: '10 µF', L: '100 mH' }[state.kind], o).flow(p, sh).flow(q, sh).end();
        const O = [2.7, 0, 0.1], R = 1.6; S.ring.object.visible = true; S.ring.set(samples(0, 2 * Math.PI, 73).flatMap((a) => [O[0] + R * Math.cos(a), 0, O[2] + R * Math.sin(a)])); S.v.set(O, [Math.cos(th), 0, Math.sin(th)], R); S.i.set([O[0], -0.05, O[2]], [Math.cos(th + s.phi), 0, Math.sin(th + s.phi)], R * 0.8);
        k.say('v', 'voltage', O[0] + (R + 0.35) * Math.cos(th), 0, O[2] + (R + 0.22) * Math.sin(th), '--c-north'); k.say('i', 'current', O[0] + 1.62 * Math.cos(th + s.phi) * 0.72, -0.1, O[2] + 1.62 * Math.sin(th + s.phi) * 0.72 - 0.25, '--c-E');
        const x = samples(0, film * 1e3, 300), w = 2 * Math.PI * state.f / 1e3; plots.a.draw({ xlim: [0, film * 1e3], ylim: [-1.15, 1.15], cursor: t / D * film * 1e3, series: [{ x, y: x.map((z) => Math.sin(w * z)), color: '--c-north', label: 'part of the peak vs time (ms): voltage' }, { x, y: x.map((z) => Math.sin(w * z + s.phi)), color: '--c-E', label: 'current' }] });
        hud.set('a', { R: 'Resistor: voltage and current peak together', C: 'Capacitor: the current peaks a quarter turn (90°) before the voltage', L: 'Coil: the current peaks a quarter turn (90°) after the voltage' }[state.kind], 'good');
        hud.set('b', `${{ R: 'R', C: '1/(2πfC)', L: '2πf·L' }[state.kind]} = ${ohm(s.Z)}: peak current ${fmt(s.I * 1e3)} mA for 1 V. ${state.kind === 'C' ? 'Faster shaking, more current.' : state.kind === 'L' ? 'Faster shaking, less current.' : 'The same at any frequency.'} ${slow()}`);
      },
      lc(S, t) {
        tidy(S); const L = state.Lm * 1e-3, Cf = state.C * 1e-6, w0 = 1 / Math.sqrt(L * Cf), T = 3 * 2 * Math.PI / w0; film = T; const at = (x) => lcTank(x, { V0: 5, L, C: Cf, R: state.Rt }), q = t / D * T, s = at(q), E0 = 0.5 * Cf * 25, Im = 5 * Math.sqrt(Cf / L), a = -4.4, b = -0.6, u = 0.5 + s.vC / 10, c = S.c, sh = (1 - s.vC / 5) * 1.1;
        const p = [[a, 0.8], [a, Z], [b, Z], [b, 0.8]], r = [[b, -0.8], [b, -Z], [a, -Z], [a, -0.8]]; c.begin().wire(p, u);
        if (state.Rt > 0) c.wire([[b, -0.8], [b, -Z], [-1.8, -Z]], 0.5).resistor([-1.8, -Z], [-3.2, -Z], `${fmt(state.Rt)} Ω`, { heat: clamp((s.i / Im) ** 2), side: -1 }).wire([[-3.2, -Z], [a, -Z], [a, -0.8]], 0.5); else c.wire(r, 0.5);
        c.capacitor([a, 0.8], [a, -0.8], `${fmt(state.C)} µF`, { q: s.vC / 5, u0: u, u1: 0.5, w: 0.75, gap: 0.24, n: 9, side: 1 }).inductor([b, 0.8], [b, -0.8], `${fmt(state.Lm)} mH`, { i: s.i / Im, u0: u, u1: 0.5, half: 0.7, r: 0.26 });
        c.flow([[a, 0.3], ...p.slice(1, 3), [b, 0.7]], sh).flow([[b, -0.7], ...r.slice(1, 3), [a, -0.3]], sh).end();
        S.cols.set(2.0, -1.7, 3.2, E0 * 1e6, [['in the capacitor', s.EC * 1e6, '--c-north'], ['in the coil', s.EL * 1e6, '--c-B'], ['total', (s.EC + s.EL) * 1e6, '--c-v']], 'µJ', 1.35);
        const x = samples(0, T, 400), e = (f) => x.map((z) => f(at(z)) * 1e6); plots.a.draw({ xlim: [0, T * 1e3], ylim: [0, E0 * 1.08e6], cursor: q * 1e3, series: [{ x: x.map((z) => z * 1e3), y: e((z) => z.EC), color: '--c-north', label: 'energy (µJ) vs time (ms): capacitor' }, { x: x.map((z) => z * 1e3), y: e((z) => z.EL), color: '--c-B', label: 'coil' }] });
        hud.set('a', `It swings f₀ = 1/(2π√(LC)) = ${fmt(w0 / 2 / Math.PI)} times a second`, 'good'); hud.set('b', `${state.Rt > 0 ? `The resistance has turned ${fmt((1 - (s.EC + s.EL) / E0) * 100, 2)} % of the energy into heat.` : 'No resistance: the total never changes.'} ${slow()}`);
      },
    };
    return C.run(draw, { resistor: 12, capacitor: D, inductor: D, sine: D, lc: D }, { ambient: ['resistor'] });
  },
};
