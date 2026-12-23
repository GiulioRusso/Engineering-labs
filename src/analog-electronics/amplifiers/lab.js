// Amplifiers: a small wave in and a large one out, upside down (common emitter), a helper that carries the load (follower),
// two transistors that answer only to a difference, a capacitor that feels larger than it is (Miller), feedback that
// makes the gain steady, and stages in a row.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createCircuit, createScope } from '../../lib/viz/circuit.js';
import { createColumns } from '../../physics/scene.js';
import { VT } from '../transistors/model.js';
import { ceStage, ceOut, follower, pairI1, diffPair, miller, feedback, cascade } from './model.js';
import { TAU, ampere, dB, hz, ohm, pace, recent } from '../scene.js';

const D = 12, volts = (v) => (Math.abs(v) >= 1 ? `${fmt(v)} V` : Math.abs(v) >= 1e-3 ? `${fmt(v * 1e3)} mV` : `${fmt(v * 1e6)} µV`);

export default {
  id: 'amplifiers', title: 'Amplifiers', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { Ic: 1, Rc: 4700, Re: 0, amp: 5, Vcc: 12, fRe: 1000, RL: 1000, Rs: 10000, It: 1, vid: 10, vcm: 200, Rt: 50, gain: 100, Cmu: 5, Cpi: 20, Rsm: 1, A0: 100, bpct: 10, fp: 10, dA: -50, cIc: 1, buf: false, cRL: 1e6 },
  cases: [
    { id: 'ce', label: 'Common emitter', idea: 'A small wave at the base makes the current swell and shrink. The resistor above turns that into a large wave, upside down: more current, less voltage left.', plots: ['a'], set: {}, examples: [
      { id: 'clip', label: '20 mV: clipped and lopsided', controls: ['amp'], set: { amp: 20 } },
      { id: 'degen', label: 'R_E = 470 Ω: less gain, clean', controls: ['Re', 'amp'], set: { Re: 470, amp: 300 } },
    ] },
    { id: 'follower', label: 'Emitter follower', idea: 'A weak source cannot light the lamp by itself. A follower copies its voltage and lets the supply do the work: no gain in voltage, but plenty of strength.', plots: ['a'], set: {}, examples: [
      { id: 'heavy', label: '100 Ω load: the follower saves it', controls: ['RL'], set: { RL: 100 } },
      { id: 'weak', label: 'Weak source (100 kΩ)', controls: ['Rs'], set: { Rs: 100000 } },
    ] },
    { id: 'diff', label: 'Differential pair', idea: 'Two transistors share one current. A difference between the two inputs shifts the share; noise that lifts both inputs together changes nothing.', plots: ['a'], set: {}, examples: [
      { id: 'large', label: '100 mV: the pair saturates', controls: ['vid'], set: { vid: 100 } },
      { id: 'poortail', label: 'Weak tail: common mode leaks', controls: ['Rt'], set: { Rt: 2 } },
    ] },
    { id: 'miller', label: 'Miller effect', idea: 'One end of the small capacitor moves up by 1, the other goes down by 100. The source must move 101 times the charge, as if the capacitor were 101 times larger.', plots: ['a'], set: {}, examples: [
      { id: 'high', label: 'Gain 400: bandwidth collapses', controls: ['gain'], set: { gain: 400 } },
      { id: 'lowrs', label: 'Low source resistance', controls: ['Rsm'], set: { Rsm: 0.05 } },
    ] },
    { id: 'feedback', label: 'Negative feedback', idea: 'Send a small part of the output back and subtract it from the input. The amplifier then corrects itself: even if its own gain drops by half, the output hardly changes.', plots: ['a'], set: {}, examples: [
      { id: 'lowgain', label: 'Weak amplifier (40 dB)', controls: ['A0'], set: { A0: 40 } },
      { id: 'more', label: 'Gain 100 instead of 10', controls: ['bpct'], set: { bpct: 1 } },
    ] },
    { id: 'cascade', label: 'Cascading stages', idea: 'Put two amplifiers in a row and the gains multiply. But the second one loads the first, and part of the signal is lost at the joint.', plots: [], set: {}, examples: [
      { id: 'buffer', label: 'Add a follower between', controls: ['buf'], set: { buf: true } },
      { id: 'load', label: 'Driving a 1 kΩ load', controls: ['cRL', 'buf'], set: { cRL: 1000 } },
    ] },
  ],
  controls: [
    { title: 'Stage', show: (s) => s.case === 'ce', items: [
      { id: 'amp', label: 'Input amplitude', unit: 'mV', min: 0.5, max: 500, log: true }, { id: 'Ic', label: 'Bias current', unit: 'mA', min: 0.1, max: 2.4, step: 0.01 }, { id: 'Rc', label: 'R_C', unit: 'Ω', min: 1000, max: 10000, log: true }, { id: 'Re', label: 'R_E', unit: 'Ω', min: 0, max: 2000, step: 10 },
    ] },
    { title: 'Follower', show: (s) => s.case === 'follower', items: [
      { id: 'RL', label: 'Load', unit: 'Ω', min: 10, max: 100000, log: true }, { id: 'Rs', label: 'Source resistance', unit: 'Ω', min: 100, max: 200000, log: true }, { id: 'fRe', label: 'R_E', unit: 'Ω', min: 100, max: 10000, log: true },
    ] },
    { title: 'Pair', show: (s) => s.case === 'diff', items: [
      { id: 'vid', label: 'Differential input', unit: 'mV', min: 1, max: 200, log: true }, { id: 'vcm', label: 'Common-mode noise', unit: 'mV', min: 0, max: 1000, step: 10 }, { id: 'Rt', label: 'Tail resistance', unit: 'kΩ', min: 1, max: 1000, log: true }, { id: 'It', label: 'Tail current', unit: 'mA', min: 0.1, max: 4, step: 0.05 },
    ] },
    { title: 'Stage', show: (s) => s.case === 'miller', items: [
      { id: 'gain', label: 'Voltage gain |A|', unit: '', min: 1, max: 500, log: true }, { id: 'Cmu', label: 'C_μ (base–collector)', unit: 'pF', min: 0.5, max: 20, step: 0.1 }, { id: 'Cpi', label: 'C_π (base–emitter)', unit: 'pF', min: 1, max: 50, step: 0.5 }, { id: 'Rsm', label: 'Source resistance', unit: 'kΩ', min: 0.01, max: 50, log: true },
    ] },
    { title: 'Loop', show: (s) => s.case === 'feedback', items: [
      { id: 'A0', label: 'Open-loop gain', unit: 'dB', min: 20, max: 120, step: 1 }, { id: 'bpct', label: 'Feedback fraction β', unit: '%', min: 0.1, max: 100, log: true }, { id: 'fp', label: 'Open-loop pole', unit: 'Hz', min: 1, max: 10000, log: true }, { id: 'dA', label: 'Change of A', unit: '%', min: -90, max: 100, step: 1 },
    ] },
    { title: 'Chain', show: (s) => s.case === 'cascade', items: [
      { id: 'buf', label: 'Follower between the stages', type: 'check' }, { id: 'cRL', label: 'Final load', unit: 'Ω', min: 100, max: 1e6, log: true }, { id: 'cIc', label: 'Bias current', unit: 'mA', min: 0.1, max: 3, step: 0.05 },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases();
    C.on('ce follower diff miller feedback cascade', (g) => ({ c: createCircuit(k, { parent: g }), cols: createColumns(k, { parent: g }), s: Array.from({ length: 6 }, (_, i) => createScope(k, { parent: g, id: `as${i}`, n: 3 })) }));
    const tidy = (S) => { S.cols.show(false); S.s.forEach((s) => s.show(false)); };
    const draw = {
      ce(S, t) {
        tidy(S); const p = { Ic: state.Ic * 1e-3, Rc: state.Rc, Re: state.Re, Vcc: state.Vcc }, A = state.amp * 1e-3, th = TAU * t / 4, V = state.Vcc, q = ceStage(p), o = (a) => ceOut(A * Math.sin(a), p), v = o(th), i = (V - v) / p.Rc, i0 = p.Ic, c = S.c, u = clamp(0.5 + v / V / 2), rel = clamp((i / i0 - 1), -1, 1.5), d = pace(i0, 8e-3) * t - 0.45 * rel; c.begin();
        const n = c.npn([-0.4, -0.3], '', { on: clamp(i / i0 / 2), r: 0.65 }), X = n.C[0]; c.supply([X, 2.3], `${fmt(V)} V`).resistor([X, 2.3], [X, 0.9], ohm(p.Rc), { side: -1, u0: 1, u1: u, heat: clamp(i * i * p.Rc / 0.012) }).wire([[X, 0.9], n.C], u).wire([[X, 0.9], [1.6, 0.9]], u).dot([X, 0.9], u).wire([[-2.4, -0.3], n.B], 0.5 + 0.3 * Math.sin(th));
        if (p.Re > 0) c.resistor(n.E, [X, -2.1], ohm(p.Re), { u0: 0.58, u1: 0.5, half: 0.34 }); else c.wire([n.E, [X, -2.1]], 0.5); c.ground([X, -2.1]).flow([[X, 2.3], n.C], d).flow([n.C, [-0.35, -0.1], [-0.35, -0.5], n.E], d).flow([n.E, [X, -2.1]], d).end();
        S.s[0].set(-4.2, -0.3, 3.2, 1.1, [[recent((a) => 0.85 * Math.sin(a), th), '--c-B']], { title: `in: ± ${volts(A)}`, now: 1 }); S.s[1].set(3.6, 0.2, 3.6, 3.6, [[recent((a) => 2 * o(a) / V - 1, th), '--c-v']], { title: `out: 0 … ${fmt(V)} V`, now: 1 });
        const W = 2.2 * Math.max(A, 0.004 + p.Re * i0 * 0.4), x = samples(-W, W, 250); plots.a.draw({ xlim: [-W * 1e3, W * 1e3], ylim: [0, V], series: [{ x: x.map((a) => a * 1e3), y: x.map((a) => ceOut(a, p)), color: '--c-v', label: 'output (V) vs input (mV)' }], markers: [{ x: A * Math.sin(th) * 1e3, y: v, color: '--c-E', r: 5 }] });
        const hi = ceOut(-A, p), lo = ceOut(A, p), clip = lo <= 0.21 || hi >= V - 0.01, m = ceOut(0, p), odd = Math.abs((hi - m) - (m - lo)) / (hi - lo); hud.set('a', clip ? `Clipped: the output cannot leave 0 … ${fmt(V)} V` : `± ${volts(A)} in, ${volts(hi - lo)} from top to bottom out${odd > 0.1 ? ', but lopsided' : ''}`, clip || odd > 0.1 ? 'bad' : 'good'); hud.set('b', p.Re ? `Gain ≈ −R_C/(R_E + 1/g_m) = ${fmt(q.Av)}: set by two resistors, so it is steady and clean.` : `Gain = −g_m·R_C (with r_o in parallel) = ${fmt(q.Av)}, where g_m = I_C/V_T = ${fmt(q.gm * 1e3)} mA/V.`);
      },
      follower(S, t) {
        tidy(S); const { RL, Rs, fRe } = state, F = follower({ Ic: 1e-3, Re: fRe, RL, Rs }), a = RL / (RL + Rs), b = F.Rin / (F.Rin + Rs) * F.Av, th = TAU * t / 4, s = Math.sin(th), c = S.c, u = (v) => 0.5 + 0.45 * v; c.begin();
        const row = (z, name) => { c.source([-5.4, z - 1], [-5.4, z], '1 V', { ac: true, swing: s, u0: 0.5, u1: u(s), r: 0.32 }).ground([-5.4, z - 1]).resistor([-5.4, z], [-3.4, z], ohm(Rs), { u0: u(s) }).text(name, -4.3, z + 0.95); };
        row(1.5, ''); row(-1.3, ''); c.wire([[-3.4, 1.5], [0.6, 1.5], [0.6, 1.4]], u(a * s)).lamp([0.6, 1.4], [0.6, 0.5], ohm(RL), { glow: a * a * s * s, u0: u(a * s), u1: 0.5, r: 0.28 }).ground([0.6, 0.5]);
        const n = c.npn([-2.2, -1.3], '', { on: 0.4 + 0.3 * s, r: 0.45 }), X = n.E[0], vb = u(b / F.Av * s); c.wire([[-3.4, -1.3], n.B], vb).supply([X, -0.55], '').wire([[X, -0.55], n.C], 1).wire([n.E, [X, -1.95], [0.6, -1.95]], u(b * s)).lamp([0.6, -1.5], [0.6, -2.6], ohm(RL), { glow: b * b * s * s, u0: u(b * s), u1: 0.5, r: 0.28 }).ground([0.6, -2.6]).text('straight from the source', -1.3, 1.85).text('through the follower', -1.7, -0.7, '', 0).flow([[-3.4, 1.5], [0.6, 1.5], [0.6, 1.2]], -0.9 * a * Math.cos(th)).flow([[X, -0.55], n.C], pace(1e-3, 4e-3) * t).flow([n.E, [X, -1.95], [0.6, -1.95]], pace(1e-3, 4e-3) * t - 0.9 * b * Math.cos(th)); c.end();
        S.s[0].set(4, 1.3, 3, 1.9, [[recent((q) => 0.9 * a * Math.sin(q), th), '--c-north'], [recent((q) => 0.9 * Math.sin(q), th), '--c-ref']], { title: `lamp gets ${fmt(100 * a)} % (grey: source)`, now: 1 }); S.s[1].set(4, -1.5, 3, 1.9, [[recent((q) => 0.9 * b * Math.sin(q), th), '--c-v'], [recent((q) => 0.9 * Math.sin(q), th), '--c-ref']], { title: `lamp gets ${fmt(100 * b)} %`, now: 1 });
        const l = samples(1, 5, 150), f = (r) => { const q = follower({ Ic: 1e-3, Re: fRe, RL: r, Rs }); return 100 * q.Rin / (q.Rin + Rs) * q.Av; }; plots.a.draw({ xlim: [1, 5], ylim: [0, 105], cursor: Math.log10(RL), series: [{ x: l, y: l.map((q) => f(10 ** q)), color: '--c-v', label: 'share that arrives (%) vs log₁₀ of the load (Ω): through the follower' }, { x: l, y: l.map((q) => 100 * 10 ** q / (10 ** q + Rs)), color: '--c-north', label: 'straight' }] });
        hud.set('a', `Straight: ${fmt(100 * a)} % of the voltage arrives. Through the follower: ${fmt(100 * b)} %`, b > a ? 'good' : 'bad'); hud.set('b', `The source sees ${ohm(F.Rin)} instead of ${ohm(RL)}, and the load sees a source of only ${ohm(F.Rout)}. For small signals around a rest current of 1 mA.`);
      },
      diff(S, t) {
        tidy(S); const It = state.It * 1e-3, a = state.vid * 1e-3, n0 = state.vcm * 1e-3, q = diffPair({ Itail: It, Rc: 5000, Rtail: state.Rt * 1e3 }), th = TAU * t / 6, d = (p) => a * Math.sin(p), cm = (p) => n0 * Math.sin(5 * p + 1), I1 = pairI1(d(th), It), s1 = I1 / It, s2 = 1 - s1, c = S.c, P = pace(It, 4e-3), T = P * t; c.begin();
        const l = c.npn([-1.9, 0], '', { on: s1, r: 0.55 }), r0 = [0.9, 0], L = l.C[0], r = c.npn(r0, '', { on: s2, r: 0.55 }), Rr = r.C[0], m = (L + Rr) / 2, u = (s) => clamp(0.95 - 0.45 * s), w = Math.tanh(a / 2 / VT) * 6 / TAU * P * 0.5, k1 = 0.5 * T - w * Math.cos(th), k2 = 0.5 * T + w * Math.cos(th);
        c.supply([L, 2.2], '').supply([Rr, 2.2], '').resistor([L, 2.2], l.C, `${fmt(100 * s1)} %`, { side: 1, u0: 1, u1: u(s1), half: 0.4, heat: s1 * 0.8 }).resistor([Rr, 2.2], r.C, `${fmt(100 * s2)} %`, { side: 1, u0: 1, u1: u(s2), half: 0.4, heat: s2 * 0.8 }).wire([l.E, [L, -1.1], [Rr, -1.1], r.E], 0.5).wire([[-3.1, 0], l.B], 0.5 + 0.4 * Math.sin(th)).wire([[-0.3, 0], r.B], 0.5 - 0.4 * Math.sin(th)).dot([m, -1.1], 0.5).resistor([m, -1.1], [m, -2.3], `tail: ${ampere(It)}`, { u0: 0.5, half: 0.34 }).ground([m, -2.3]).text('input 1', -3, 0.3).text('input 2', -0.35, 0.3);
        c.flow([[L, 2.2], l.C], k1).flow([l.C, [-1.86, 0.15], [-1.86, -0.15], l.E], k1).flow([l.E, [L, -1.1], [m, -1.1]], k1).flow([[Rr, 2.2], r.C], k2).flow([r.C, [0.94, 0.15], [0.94, -0.15], r.E], k2).flow([r.E, [Rr, -1.1], [m, -1.1]], k2).flow([[m, -1.1], [m, -2.3]], T).end();
        const M = (n0 + a / 2) * 1.05 || 1, out = (p) => It * 5000 * Math.tanh(d(p) / 2 / VT) + q.Acm * cm(p), pk = It * 5000 * Math.tanh(a / 2 / VT) + q.Acm * n0; S.s[0].set(-5.2, 0, 3, 2.6, [[recent((p) => (cm(p) + d(p) / 2) / M, th, 1.2), '--c-B'], [recent((p) => (cm(p) - d(p) / 2) / M, th, 1.2), '--c-I']], { title: 'the two inputs, noise and all', now: 1 }); S.s[1].set(4.4, 0, 3, 2.6, [[recent((p) => 0.95 * out(p) / pk, th, 1.2), '--c-v']], { title: `output: ± ${volts(pk)}`, now: 1 });
        const x = samples(-200, 200, 200); plots.a.draw({ xlim: [-200, 200], ylim: [0, 105], cursor: d(th) * 1e3, series: [{ x, y: x.map((v) => 100 * pairI1(v * 1e-3, 1)), color: '--c-B', label: 'share of the current (%) vs input 1 − input 2 (mV): transistor 1' }, { x, y: x.map((v) => 100 - 100 * pairI1(v * 1e-3, 1)), color: '--c-I', label: 'transistor 2' }] });
        const bad = q.Acm * n0 > 0.1 * It * 5000 * Math.tanh(a / 2 / VT); hud.set('a', a > 0.06 ? 'The difference is too large: one transistor takes everything, the wave gets a flat top' : `${fmt(state.vid)} mV of difference is amplified ${fmt(q.Adm)} times, ${fmt(state.vcm)} mV of common noise only ${fmt(q.Acm)} times`, a > 0.06 || bad ? 'bad' : 'good'); hud.set('b', `Rejection of common noise: ${fmt(q.Adm)}/${fmt(q.Acm)} = ${fmt(q.cmrr)} dB. The stiffer the tail (${fmt(state.Rt)} kΩ), the better. Output taken at one collector for the noise.`);
      },
      miller(S, t) {
        tidy(S); const G = state.gain, Cm = state.Cmu, Cp = state.Cpi, q = miller({ Av: -G, Cmu: Cm * 1e-12, Cpi: Cp * 1e-12, Rs: state.Rsm * 1e3 }), th = TAU * t / 4, s = Math.sin(th), Ci = q.Cin * 1e12, c = S.c, w = 0.25 + 1.1 * clamp(Math.log10(Ci) / 4), d = -w * Math.cos(th), ui = 0.5 + 0.12 * s, uo = 0.5 - 0.48 * s; c.begin();
        c.source([-5.2, -1.3], [-5.2, 0], '', { ac: true, swing: s, u0: 0.5, u1: ui }).ground([-5.2, -1.3]).resistor([-5.2, 0], [-3.4, 0], `${fmt(state.Rsm)} kΩ`, { u0: ui }).wire([[-3.4, 0], [-1.6, 0]], ui).dot([-2.8, 0], ui).capacitor([-2.8, -0.4], [-2.8, -1.4], `${fmt(Cp)} pF`, { q: 0.3 * s, u0: ui, u1: 0.5, side: -1 }).wire([[-2.8, 0], [-2.8, -0.4]], ui).ground([-2.8, -1.4]).wire([[-2.8, 0], [-2.8, 1.6], [-1.6, 1.6]], ui).capacitor([-1.6, 1.6], [0, 1.6], `${fmt(Cm)} pF`, { q: s, u0: ui, u1: uo, n: 9, side: -1 }).wire([[0, 1.6], [1.2, 1.6], [1.2, 0]], uo).box([-0.8, 0], 1.6, 1, `× (−${fmt(G)})`, '--c-v').wire([[0, 0], [1.8, 0]], uo).dot([1.2, 0], uo);
        c.flow([[-5.2, 0], [-2.8, 0], [-2.8, 1.6], [-1.8, 1.6]], d).flow([[0.2, 1.6], [1.2, 1.6], [1.2, 0]], d);
        // how far each end of the capacitor moves
        c.tube([-1.6, -0.3, 2.35 + 0.05 * s], [0, -0.3, 2.35 - 0.42 * s], 0.05, '--accent'); c.ball([-1.6, -0.3, 2.35 + 0.05 * s], 0.09, c.volt(ui)); c.ball([0, -0.3, 2.35 - 0.42 * s], 0.09, c.volt(uo)); c.text('+1', -2, 2.35).text(`−${fmt(G)}`, 0.5, 2.35); c.end();
        S.cols.set(3, -1.9, 3.6, Math.max(Ci, 50), [['real', Cm + Cp, '--c-ref'], ['felt', Ci, '--c-north']], 'pF', 1.7);
        const l = samples(3, 9, 200); plots.a.draw({ xlim: [3, 9], cursor: Math.log10(q.f3), series: [{ x: l, y: l.map((v) => dB(q.mag(10 ** v))), color: '--c-v', label: 'gain (dB) vs log₁₀ of the frequency (Hz): real' }, { x: l, y: l.map((v) => dB(G / Math.hypot(1, 10 ** v * TAU * state.Rsm * 1e3 * (Cm + Cp) * 1e-12))), color: '--c-ref', dash: [5, 4], label: 'without the Miller effect' }] });
        hud.set('a', `${fmt(Cm)} pF feel like ${fmt(Cm * (1 + G))} pF: the gain drops above ${hz(q.f3)}`, q.f3 > 1e6 ? 'good' : 'bad'); hud.set('b', `C_in = C_μ·(1 + ${fmt(G)}) + C_π = ${fmt(Ci)} pF, f = 1/(2π·R_s·C_in). The tilting bar shows the two ends of C_μ, not to scale.`);
      },
      feedback(S, t) {
        tidy(S); const A0 = 10 ** (state.A0 / 20), b = state.bpct / 100, q = feedback({ A0, beta: b, fp: state.fp }), dr = (x) => 1 + state.dA / 100 * (0.5 - 0.5 * Math.cos(TAU * x / D)), x = dr(t), cl = (r) => A0 * r / (1 + A0 * r * b) / q.Acl, th = TAU * t / 1.5, s = Math.sin(th), v = cl(x), c = S.c, uo = 0.5 + 0.45 * s * Math.min(1, v), T = 0.9 * t; c.begin();
        c.wire([[-5.6, 0.8], [-4.2, 0.8]], '--c-B').wire([[-4.2, 0.8], [-3, 0.8]], '--c-E').box([-2.2, 0.8], 1.6, 1.1, `A = ${fmt(A0 * x)}`, x < 1 ? '--c-north' : '--c-v').wire([[-1.4, 0.8], [1, 0.8]], uo).wire([[0.2, 0.8], [0.2, -1], [-1.4, -1]], uo).box([-2.2, -1], 1.6, 0.9, `β = ${fmt(state.bpct)} %`, '--c-I').wire([[-3, -1], [-4.2, -1], [-4.2, 0.8]], '--c-I').ball([-4.2, 0, 0.8], 0.24, '--c-ref'); c.text('−', -4.2, 0.8, 'white').text('input', -5.3, 1.15).text('what is left', -3.6, 1.55, '--c-E').text('part sent back', -4.1, -1.45, '--c-I').text('output', 0.5, 1.15).dot([0.2, 0.8], uo);
        c.flow([[-5.6, 0.8], [-4.2, 0.8]], T).flow([[-4.2, 0.8], [-3, 0.8]], T, { r: 0.05 }).flow([[-1.4, 0.8], [1, 0.8]], T).flow([[0.2, 0.8], [0.2, -1], [-1.4, -1]], T, { r: 0.06 }).flow([[-3, -1], [-4.2, -1], [-4.2, 0.8]], T, { r: 0.06 }).end();
        const past = (f) => samples(0, 1, 240).map((u) => { const tt = t - 6 * (1 - u); return 0.7 * f(dr(Math.max(0, tt))) * Math.sin(TAU * tt / 1.5) / Math.max(1, 1 + state.dA / 100); }); S.s[0].set(3.8, 1.4, 4, 1.8, [[past((r) => r), '--c-north']], { title: 'output without feedback', now: 1 }); S.s[1].set(3.8, -1.2, 4, 1.8, [[past(cl), '--c-v']], { title: 'output with feedback', now: 1 });
        const l = samples(0, 8, 200); plots.a.draw({ xlim: [0, 8], ylim: [0, Math.max(40, state.A0 * 1.1)], cursor: Math.log10(q.f3), series: [{ x: l, y: l.map((u) => dB(q.open(10 ** u))), color: '--c-north', label: 'gain (dB) vs log₁₀ of the frequency (Hz): without feedback' }, { x: l, y: l.map((u) => dB(q.cl(10 ** u))), color: '--c-v', label: 'with feedback' }] });
        const e = 100 * (cl(1 + state.dA / 100) - 1); hud.set('a', `The gain of the amplifier changes by ${fmt(state.dA)} %, the output by ${fmt(e, 2)} %`, Math.abs(e) < 2 ? 'good' : 'bad'); hud.set('b', `Gain with feedback = A/(1 + A·β) = ${fmt(q.Acl)}, close to 1/β = ${fmt(1 / b)}. The price is gain; the reward is steadiness, and speed: good up to ${hz(q.f3)} instead of ${hz(state.fp)}.`);
      },
      cascade(S, t) {
        tidy(S); const q = cascade({ Ic: state.cIc * 1e-3, buffer: state.buf, RL: state.cRL }), th = TAU * t / 4, c = S.c, n = q.chain.length, w = 11.6 / n, v = [1e-5]; q.chain.forEach(([, g]) => v.push(v.at(-1) * g)); c.begin(); const X = (i) => -5.8 + w * i, lvl = (y) => clamp(Math.log10(Math.abs(y) / 1e-6) / 6.5, 0.05, 1);
        q.chain.forEach(([name, g], i) => { const m = X(i) + w / 2, loss = name === 'loading'; c.wire([[X(i), -1.3], [X(i + 1), -1.3]], 0.5 + 0.45 * Math.sign(v[i]) * Math.sin(th) * lvl(v[i])); if (loss) c.tube([m, 0, -1.3], [m, 0, -1.9], 0.045, '--c-north'), c.text(`joint × ${fmt(g)}`, m, -0.85, '--c-north').flow([[m, -1.3], [m, -1.9]], t, { sp: 0.25, r: 0.06 }).ground([m, -1.9]); else c.box([m, -1.3], w * 0.6, 0.9, `× ${fmt(g)}`, name === 'follower' ? '--c-I' : '--c-v').text(name, m, -2); }); c.end();
        const W = Math.min(1.75, 12 / (n + 1) * 0.86); v.forEach((y, i) => S.s[i].set(X(i) * 0.93, 1, W, 2.2, [[recent((p) => Math.sign(y) * lvl(y) * 0.95 * Math.sin(p), th, 1.5), i === n ? '--c-v' : '--c-B']], { title: volts(Math.abs(y)), now: 1 }));
        hud.set('a', `Total gain ${fmt(q.total)}: ${fmt(100 * q.total / q.ideal)} % of what the two stages could give`, q.total / q.ideal > 0.7 ? 'good' : 'bad'); hud.set('b', `Stage 1 gives through ${ohm(q.Rout1)}, stage 2 takes ${ohm(q.Rin2)}. ${state.buf ? 'The follower takes almost nothing and gives easily.' : 'What arrives: R_in/(R_out + R_in). Try a follower between them.'} The heights of the waves are logarithmic.`);
      },
    };
    return C.run(draw, Object.fromEntries(['ce', 'follower', 'diff', 'miller', 'feedback', 'cascade'].map((c) => [c, D])), { ambient: ['ce', 'follower', 'diff', 'miller', 'cascade'] });
  },
};
