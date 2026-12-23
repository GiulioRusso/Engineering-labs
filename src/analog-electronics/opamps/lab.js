// Op-amps: a lever held at one point (virtual short), the small gap a real gain needs, an output that cannot run faster
// than its limit, an output that is not zero at zero input, a loop that rings, and a filter that lets slow waves pass.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createCircuit, createScope } from '../../lib/viz/circuit.js';
import { createColumns } from '../../physics/scene.js';
import { RAIL, idealGain, finiteGain, speed, dcError, loop, stepResponse, sallenKey } from './model.js';
import { TAU, dB, hz, ohm, pace, recent } from '../scene.js';

const D = 12, NODE = [-3, 0.4];

export default {
  id: 'opamps', title: 'Op-amps', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { cfg: 'inv', R1: 10000, R2: 100000, vin: 0.5, A: 60, G: 11, Gsp: 10, Gdc: 101, GBW: 1, SR: 0.5, Vp: 0.1, f: 10, Vos: 2, Ib: 100, comp: false, f2: 2, Gs: 1, R: 10000, C: 10, K: 1.586 },
  cases: [
    { id: 'ideal', label: 'Virtual short', idea: 'The op-amp moves its output until its two inputs are equal. So one point is held still and the two resistors work like the two arms of a lever around it.', plots: ['a'], set: {}, examples: [
      { id: 'non', label: 'Non-inverting: 1 + R2/R1', controls: ['cfg', 'vin'], set: { cfg: 'non' } },
      { id: 'fol', label: 'Follower: gain 1', controls: ['cfg'], set: { cfg: 'fol' } },
      { id: 'clip', label: 'Too much input: rails', controls: ['vin'], set: { vin: 2 } },
    ] },
    { id: 'finite', label: 'Finite gain', idea: 'A real op-amp needs a small gap between its inputs to make any output at all. The larger its own gain, the smaller the gap, and the closer the result is to what you asked for.', plots: ['a'], set: {}, examples: [
      { id: 'weak', label: 'A = 40 dB: 9% error', controls: ['A'], set: { A: 40 } },
      { id: 'strong', label: 'A = 100 dB: 0.01%', controls: ['A'], set: { A: 100 } },
    ] },
    { id: 'speed', label: 'Bandwidth and slew', idea: 'The output runs after the wave it should make, but it has a top speed. A wave that is too large and too quick comes out as a triangle.', plots: ['a'], set: {}, examples: [
      { id: 'bw', label: 'Too fast for the bandwidth', controls: ['f'], set: { f: 200, Vp: 0.01 } },
      { id: 'slew', label: 'Big and fast: slew-limited', controls: ['Vp'], set: { Vp: 1, f: 30 } },
    ] },
    { id: 'dc', label: 'Offset and bias', idea: 'Nothing goes in, yet something comes out. The two inputs are never perfectly alike, and that small difference is amplified like any other signal.', plots: ['a'], set: {}, examples: [
      { id: 'comp', label: 'Bias-current compensation', controls: ['comp'], set: { comp: true } },
      { id: 'g1000', label: 'Gain 1000: millivolts become volts', controls: ['Gdc'], set: { Gdc: 1000 } },
    ] },
    { id: 'stability', label: 'Stability', idea: 'The correction comes back round the loop a little late. If it is too late, the output overshoots, comes back too far, and rings before it settles.', plots: ['a', 'b'], set: {}, examples: [
      { id: 'ring', label: 'Low phase margin: ringing', controls: ['f2'], set: { f2: 0.3 } },
      { id: 'gain10', label: 'Gain 10: stable again', controls: ['Gs'], set: { f2: 0.3, Gs: 10 } },
    ] },
    { id: 'sallen', label: 'Sallen-Key filter', idea: 'Two resistors and two capacitors, with an op-amp to help. Slow waves pass; fast ones do not have time to fill the capacitors, and die out.', plots: ['a'], set: {}, examples: [
      { id: 'bessel', label: 'K = 1: gentle (Q = 0.5)', controls: ['K'], set: { K: 1 } },
      { id: 'peak', label: 'K = 2.5: peaked (Q = 2)', controls: ['K'], set: { K: 2.5 } },
    ] },
  ],
  controls: [
    { title: 'Circuit', show: (s) => s.case === 'ideal', items: [
      { id: 'cfg', label: 'Configuration', type: 'segmented', options: [['inv', 'Inverting'], ['non', 'Non-inv.'], ['fol', 'Follower']] }, { id: 'R1', label: 'R1', unit: 'Ω', min: 1000, max: 100000, log: true, show: (s) => s.cfg !== 'fol' }, { id: 'R2', label: 'R2', unit: 'Ω', min: 1000, max: 1e6, log: true, show: (s) => s.cfg !== 'fol' }, { id: 'vin', label: 'Input amplitude', unit: 'V', min: 0.01, max: 5, log: true },
    ] },
    { title: 'Op-amp', show: (s) => s.case === 'finite', items: [{ id: 'A', label: 'Open-loop gain', unit: 'dB', min: 20, max: 120, step: 1 }, { id: 'G', label: 'Ideal gain 1 + R2/R1', unit: '', min: 1, max: 1000, log: true }] },
    { title: 'Speed', show: (s) => s.case === 'speed', items: [
      { id: 'Gsp', label: 'Closed-loop gain', unit: '', min: 1, max: 1000, log: true }, { id: 'GBW', label: 'Gain–bandwidth', unit: 'MHz', min: 0.1, max: 100, log: true }, { id: 'SR', label: 'Slew rate', unit: 'V/µs', min: 0.1, max: 50, log: true }, { id: 'Vp', label: 'Input amplitude', unit: 'V', min: 0.001, max: 1, log: true }, { id: 'f', label: 'Frequency', unit: 'kHz', min: 0.1, max: 1000, log: true },
    ] },
    { title: 'Errors', show: (s) => s.case === 'dc', items: [
      { id: 'Gdc', label: 'Noise gain 1 + R2/R1', unit: '', min: 1, max: 1000, log: true }, { id: 'Vos', label: 'Offset V_os', unit: 'mV', min: 0, max: 10, step: 0.1 }, { id: 'Ib', label: 'Bias current', unit: 'nA', min: 0, max: 1000, step: 1 }, { id: 'comp', label: 'Compensating resistor', type: 'check' },
    ] },
    { title: 'Loop', show: (s) => s.case === 'stability', items: [{ id: 'f2', label: 'Second pole', unit: 'MHz', min: 0.05, max: 20, log: true }, { id: 'Gs', label: 'Closed-loop gain', unit: '', min: 1, max: 100, log: true }] },
    { title: 'Filter', show: (s) => s.case === 'sallen', items: [{ id: 'K', label: 'Gain K', unit: '', min: 1, max: 2.95, step: 0.005 }, { id: 'R', label: 'R', unit: 'Ω', min: 1000, max: 100000, log: true }, { id: 'C', label: 'C', unit: 'nF', min: 1, max: 100, log: true }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), memo = {}, once = (id, key, f) => (memo[id]?.key === key ? memo[id] : (memo[id] = { key, ...f() }));
    C.on('ideal finite speed dc stability sallen', (g) => ({ c: createCircuit(k, { parent: g }), cols: createColumns(k, { parent: g }), s: [0, 1].map((i) => createScope(k, { parent: g, id: `os${i}`, max: 700 })) }));
    const tidy = (S) => { S.cols.show(false); S.s.forEach((s) => s.show(false)); };
    // an op-amp with R2 from the output back to its − input and R1 from there to `left`
    const amp = (c, { cfg = 'non', R1, R2, ui = 0.5, un = 0.5, uo = 0.5, plus = true }) => {
      const p = c.opamp([-1.6, 0], 0.9), O = [-0.2, 0]; c.wire([p.out, [0.5, 0]], uo).dot(O, uo).wire([p.inN, NODE], un);
      if (cfg === 'fol') c.wire([NODE, [-3, 1.7], [-0.2, 1.7], O], uo); else c.wire([NODE, [-3, 1.7]], un).resistor([-3, 1.7], [-0.2, 1.7], R2, { u0: un, u1: uo }).wire([[-0.2, 1.7], O], uo).dot(NODE, un).resistor([-5.2, 0.4], NODE, R1, { u0: cfg === 'inv' ? ui : 0.5, u1: un });
      if (cfg === 'inv') c.wire([p.inP, [-2.9, -0.4], [-2.9, -1]], 0.5).ground([-2.9, -1]); else { if (cfg !== 'fol') c.wire([[-5.2, 0.4], [-5.2, 0]], 0.5).ground([-5.2, 0]); if (plus) c.wire([p.inP, [-4, -0.4]], ui); } return p;
    };
    const draw = {
      ideal(S, t) {
        tidy(S); const { cfg, R1, R2, vin } = state, g = idealGain(cfg, R1, R2), th = TAU * t / 6, v = vin * Math.sin(th), o = clamp(g * v, -RAIL, RAIL), f = R1 / (R1 + R2), n = cfg === 'inv' ? v + (o - v) * f : cfg === 'non' ? o * f : o, tgt = cfg === 'inv' ? 0 : v, held = Math.abs(n - tgt) < 1e-6, c = S.c, u = (q) => 0.5 + q / RAIL / 2, w = cfg === 'fol' ? 0 : pace(vin / R1, 2e-4) * 0.8, d = (cfg === 'inv' ? -1 : 1) * w * Math.cos(th);
        c.begin(); amp(c, { cfg, R1: ohm(R1), R2: ohm(R2), ui: u(v), un: u(n), uo: u(o) }); if (cfg === 'inv') c.source([-5.2, -1], [-5.2, 0.4], '', { ac: true, swing: Math.sin(th), u0: 0.5, u1: u(v) }).ground([-5.2, -1]); else c.source([-4, -1.8], [-4, -0.4], '', { ac: true, swing: Math.sin(th), u0: 0.5, u1: u(v) }).ground([-4, -1.8]); if (cfg !== 'fol') c.flow([[-5.2, 0.4], NODE, [-3, 1.7], [-0.2, 1.7], [-0.2, 0]], d);
        // the lever: places along it are resistances, heights are voltages
        const x0 = 1.6, x1 = 6.2, H = 2 / RAIL, p = cfg === 'fol' ? x0 : x0 + (x1 - x0) * f, za = cfg === 'inv' ? v : cfg === 'non' ? 0 : o, col = held ? '--accent' : '--c-north'; c.tube([x0, 0.3, 0], [x1, 0.3, 0], 0.018, '--c-ref'); c.tube([x0, 0, za * H], [x1, 0, o * H], 0.07, col); c.ball([x0, -0.05, za * H], 0.13, c.volt(u(za))); c.ball([x1, -0.05, o * H], 0.16, c.volt(u(o))); c.tube([p, 0.1, tgt * H - 0.55], [p, 0.1, tgt * H - 0.1], 0.13, '--c-v'); c.ball([p, -0.1, n * H], 0.11, held ? '--c-v' : '--c-north');
        for (const s of [-1, 1]) c.tube([x0, 0.3, s * 2], [x1, 0.3, s * 2], 0.018, '--c-north'); c.text('stop: 12 V', x0, 2.2, '', 0).text('stop: −12 V', x0, -2.2, '', 0).text(`out ${fmt(o, 2)} V`, x1 + 0.25, o * H, '', 0).text(cfg === 'inv' ? 'in' : cfg === 'non' ? '0 V' : 'in', x0 - 0.2, za * H, '', 1).text(held ? (cfg === 'inv' ? 'held at 0 V' : 'held at the input') : 'lost its grip', Math.max(p, x0 + 0.9), tgt * H - 0.8, held ? '--c-v' : '--c-north').end();
        const x = samples(-2.5, 2.5, 200).map((q) => q * Math.max(vin, RAIL / Math.abs(g) / 1.7)); plots.a.draw({ xlim: [x[0], x.at(-1)], ylim: [-13, 13], series: [{ x, y: x.map((q) => clamp(g * q, -RAIL, RAIL)), color: '--c-v', label: 'output (V) vs input (V)' }], markers: [{ x: v, y: o, color: '--c-E', r: 5 }] });
        const clip = Math.abs(g * vin) > RAIL; hud.set('a', clip ? `The output would need ${fmt(Math.abs(g * vin))} V but has only ${RAIL} V: the lever hits the stop` : `± ${fmt(vin)} V in, ± ${fmt(Math.abs(g * vin))} V out${g < 0 ? ', upside down' : ''}`, clip ? 'bad' : 'good'); hud.set('b', cfg === 'inv' ? `Gain = −R2/R1 = ${fmt(g)}. No current enters the op-amp, so R1 and R2 carry the same current.` : cfg === 'non' ? `Gain = 1 + R2/R1 = ${fmt(g)}. No current enters the op-amp, so R1 and R2 carry the same current.` : 'Gain = 1: the output is tied to the input it must match.');
      },
      finite(S, t) {
        tidy(S); const A = 10 ** (state.A / 20), G = state.G, got = finiteGain(A, 1 / G), th = TAU * t / 6, V = 10, gap = V / A, e = 100 * (1 - got / G), s = Math.sin(th), c = S.c; c.begin(); amp(c, { R1: '1', R2: fmt(G - 1), ui: 0.5 + 0.1 * s, un: 0.5 + 0.1 * s, uo: 0.5 + 0.45 * s }); c.source([-4, -1.8], [-4, -0.4], '', { ac: true, swing: s, u0: 0.5, u1: 0.5 + 0.1 * s }).ground([-4, -1.8]);
        c.end(); S.s[0].set(-1.4, -1.85, 2.6, 1, [[recent((q) => 0.9 * Math.sin(q), th), '--c-north']], { title: `gap between the inputs: ± ${gap >= 1e-3 ? `${fmt(gap * 1e3)} mV` : `${fmt(gap * 1e6)} µV`}`, now: 1 });
        S.cols.set(2, -1.9, 3.6, G, [['asked for', G, '--c-ref'], ['got', got, e < 1.5 ? '--c-v' : '--c-north']], '', 1.2); const l = samples(20, 120, 200); plots.a.draw({ xlim: [20, 120], cursor: state.A, series: [{ x: l, y: l.map((q) => Math.log10(100 * (1 - finiteGain(10 ** (q / 20), 1 / G) / G))), color: '--c-north', label: 'log₁₀ of the error (%) vs own gain of the op-amp (dB)' }] });
        hud.set('a', `Asked for ${fmt(G, 4)}, got ${fmt(got, 5)}: ${fmt(e, 2)} % too little`, e < 1.5 ? 'good' : 'bad'); hud.set('b', `For 10 V out the inputs must differ by 10 V / ${fmt(A)}. Error ≈ G/A = ${fmt(G)}/${fmt(A)}. The red wave is enlarged to be seen.`);
      },
      speed(S, t) {
        tidy(S); const p = { G: state.Gsp, GBW: state.GBW * 1e6, SR: state.SR * 1e6, Vp: state.Vp, f: state.f * 1e3 }, q = once('speed', JSON.stringify(p), () => speed(p)), M = Math.min(RAIL, p.G * p.Vp), N = q.t.length, i = Math.min(N - 1, Math.floor(t / D * N)), st = 6, cut = (a) => { const y = []; for (let j = 0; j <= i; j += st) y.push(a[j] / M * 0.95); y.push(a[i] / M * 0.95); return y; }, m = N / st, need = TAU * p.f * M / 1e6, pk = Math.max(...q.y.slice(N / 3 | 0)), slew = need > state.SR, ok = pk / M > 0.95, c = S.c;
        const z = (v) => 2.05 * v / M * 0.95; c.begin(); for (const x of [-5, -3.6]) c.tube([x, 0.2, -2.1], [x, 0.2, 2.1], 0.035, '--c-ref'); c.ball([-5, 0, z(q.x[i])], 0.24, '--c-ref'); c.ball([-3.6, 0, z(q.y[i])], 0.24, ok ? '--c-v' : '--c-north'); c.text('should be', -5, 2.45).text('is', -3.6, 2.45, ok ? '--c-v' : '--c-north').end();
        S.s[0].set(1.8, 0, 8, 4.3, [[cut(q.y), ok ? '--c-v' : '--c-north', m], [cut(q.x), '--c-ref', m]], { title: `± ${fmt(M)} V` }); const l = samples(2, 7.5, 200); plots.a.draw({ xlim: [2, 7.5], cursor: Math.log10(p.f), series: [{ x: l, y: l.map((v) => dB(p.G / Math.hypot(1, 10 ** v / q.f3))), color: '--c-v', label: 'gain for small waves (dB) vs log₁₀ of the frequency (Hz)' }] });
        hud.set('a', slew ? `The wave asks for ${fmt(need)} V/µs, the output can do ${fmt(state.SR)} V/µs: it cannot keep up` : ok ? `The output keeps up: it needs ${fmt(need)} V/µs of its ${fmt(state.SR)} V/µs` : `Not a matter of speed limit: above ${hz(q.f3)} the gain itself is falling`, ok && !slew ? 'good' : 'bad'); hud.set('b', `Steepest slope = 2π·f·V. Bandwidth = ${fmt(state.GBW)} MHz / gain ${fmt(p.G)} = ${hz(q.f3)}. Slowed down: these are ${fmt(3e6 / p.f)} µs.`);
      },
      dc(S, t) {
        tidy(S); const R1 = 1e3, R2 = Math.max(0, (state.Gdc - 1) * 1e3), q = dcError({ Vos: state.Vos * 1e-3, Ib: state.Ib * 1e-9, R1, R2, comp: state.comp }), tot = q.total * 1e3, c = S.c, uo = clamp(0.5 + q.total / 2); c.begin(); const p = amp(c, { R1: ohm(R1), R2: ohm(R2), uo, plus: false }); c.wire([p.inP, [-2.9, -0.4]], 0.5).source([-2.9, -0.4], [-4.1, -0.4], '', { u0: 0.52, u1: 0.5 }).text(`${fmt(state.Vos)} mV`, -3.5, -0.85); if (state.comp) c.wire([[-4.1, -0.4], [-4.1, -0.8]], 0.5).resistor([-4.1, -0.8], [-4.1, -2], 'R1 ∥ R2', { half: 0.34 }).ground([-4.1, -2]); else c.wire([[-4.1, -0.4], [-4.1, -1.5]], 0.5).ground([-4.1, -1.5]);
        c.flow([[-0.2, 0], [-0.2, 1.7], [-3, 1.7], NODE, [-2.5, 0.4]], t * (state.Ib ? pace(state.Ib, 500, 1.2) : 0), { r: 0.06 }).lamp([0.5, 0], [0.5, -1.4], `${fmt(tot)} mV`, { glow: clamp(q.total) ** 0.7, u0: uo, u1: 0.5, side: 1 }).ground([0.5, -1.4]).text('no signal: both inputs at 0 V', -3.4, 2.35).end();
        S.cols.set(3.1, -1.9, 3.6, Math.max(tot, 50), [['from the offset', q.eV * 1e3, '--c-I'], ['from the bias', q.eI * 1e3, '--c-E'], ['output', tot, '--c-north']], 'mV', 1.45); const l = samples(0, 3, 100); plots.a.draw({ xlim: [0, 3], cursor: Math.log10(state.Gdc), series: [{ x: l, y: l.map((g) => 1e3 * dcError({ Vos: state.Vos * 1e-3, Ib: state.Ib * 1e-9, R1, R2: (10 ** g - 1) * 1e3, comp: state.comp }).total), color: '--c-north', label: 'output at rest (mV) vs log₁₀ of the gain' }] });
        hud.set('a', `${fmt(tot)} mV at the output with nothing at the input`, tot < 250 ? 'good' : 'bad'); hud.set('b', `Offset: ${fmt(state.Vos)} mV × ${fmt(state.Gdc)} = ${fmt(q.eV * 1e3)} mV. Bias current ${state.comp ? '(only the 10 nA by which the two inputs differ, thanks to the extra resistor)' : `${fmt(state.Ib)} nA`} × R2 = ${fmt(q.eI * 1e3)} mV.`);
      },
      stability(S, t) {
        tidy(S); const p = { A0: 1e5, f1: 10, f2: state.f2 * 1e6, beta: 1 / state.Gs }, q = once('stab', JSON.stringify(p), () => { const l = loop(p), T = 25 / (TAU * l.fc); return { l, T, ...stepResponse({ ...p, T }) }; }), N = q.y.length, i = Math.min(N - 1, Math.floor(clamp((t - 0.8) / (D - 2)) * N)), on = t > 0.8, st = 5, y = []; for (let j = 0; j <= i; j += st) y.push(q.y[j] - 1); const v = on ? q.y[i] : 0, pk = Math.max(...q.y), over = 100 * (pk - 1), good = q.l.pm > 50, c = S.c, z = (a) => -1.7 + 1.9 * a, col = good ? '--c-v' : '--c-north';
        c.begin(); c.tube([-3.4, 0.2, -2.1], [-3.4, 0.2, 2.2], 0.035, '--c-ref'); c.tube([-4.3, 0.1, z(on ? 1 : 0)], [-2.5, 0.1, z(on ? 1 : 0)], 0.05, '--c-E'); c.ball([-3.4, -0.1, z(v)], 0.27, col); c.text('goal', -4.5, z(on ? 1 : 0), '--c-E', 1).text('output', -3.1, z(v) - 0.4, col, 0).end(); S.s[0].set(2.2, 0.2, 7, 3.8 / 0.9, [[on ? y : [-1], col, N / st], [[0, 0], '--c-E', 1]], { title: `the goal jumps, the output follows: ${fmt(q.T * 1e6)} µs` });
        const l = samples(3, 8, 200), P = [plots.a, plots.b]; P[0].draw({ xlim: [3, 8], cursor: Math.log10(q.l.fc), series: [{ x: l, y: l.map((f) => dB(q.l.mag(10 ** f))), color: '--c-v', label: 'gain once round the loop (dB) vs log₁₀ of the frequency (Hz)' }] }); P[1].draw({ xlim: [3, 8], ylim: [-190, -80], cursor: Math.log10(q.l.fc), series: [{ x: l, y: l.map((f) => q.l.ph(10 ** f)), color: '--c-B', label: 'lag round the loop (°) vs log₁₀ of the frequency (Hz): loop' }, { x: [3, 8], y: [-180, -180], color: '--c-north', dash: [5, 4], label: 'too late' }] });
        hud.set('a', `Phase margin ${fmt(q.l.pm)}°: ${over < 1 ? 'no overshoot' : `overshoots by ${fmt(over, 2)} %`}`, good ? 'good' : 'bad'); hud.set('b', `Where the loop gain is 1 (0 dB, at ${hz(q.l.fc)}) the lag is ${fmt(180 - q.l.pm)}°. At 180° the correction would push the wrong way. A closed-loop gain of ${fmt(state.Gs)} feeds back 1/${fmt(state.Gs)}.`);
      },
      sallen(S, t) {
        tidy(S); const p = { R: state.R, C: state.C * 1e-9, K: state.K }, q = sallenKey(p), lf = 1.2 * -Math.cos(TAU * t / D), f = q.f0 * 10 ** lf, w = TAU * f, H = q.H(f), ph = -Math.atan2(q.w0 / q.Q * w, q.w0 ** 2 - w * w), cyc = 1.2 * 10 ** (0.55 * (lf + 1.2)), th = TAU * t / 2, M = Math.max(state.K * Math.max(1, q.Q), 1), a = H / M, s = Math.sin(th), so = Math.sin(th + ph), c = S.c, ui = 0.5 + 0.3 * s, uo = 0.5 + 0.45 * a * so, um = 0.5 + 0.25 * Math.sin(th + ph / 2) * Math.min(1, a + 0.3), z0 = 0.2; c.begin();
        c.resistor([-3.7, z0], [-2, z0], ohm(p.R), { u0: ui, u1: um }).dot([-2, z0], um).resistor([-2, z0], [-0.3, z0], ohm(p.R), { u0: um, u1: 0.5 + (uo - 0.5) / state.K }).dot([-0.3, z0], 0.5).wire([[-0.3, z0], [0.4, z0]], 0.5 + (uo - 0.5) / state.K).box([1, z0], 1.2, 0.9, `× ${fmt(state.K)}`, '--c-v').wire([[1.6, z0], [2.9, z0]], uo).dot([2.2, z0], uo).wire([[-2, z0], [-2, 1.9], [-0.7, 1.9]], um).capacitor([-0.7, 1.9], [0.9, 1.9], `${fmt(state.C)} nF`, { q: a * so * 0.8, u0: um, u1: uo, side: 1 }).wire([[0.9, 1.9], [2.2, 1.9], [2.2, z0]], uo).wire([[-0.3, z0], [-0.3, -0.5]], 0.5 + (uo - 0.5) / state.K).capacitor([-0.3, -0.5], [-0.3, -1.6], `${fmt(state.C)} nF`, { q: a * so, u0: 0.5 + (uo - 0.5) / state.K, u1: 0.5 }).ground([-0.3, -1.6]).flow([[-3.7, z0], [-2, z0], [-0.3, z0], [-0.3, -0.6]], -0.45 * Math.cos(th + ph / 2) * Math.min(1, 10 ** -lf)).end();
        S.s[0].set(-5.2, z0, 2.8, 2.6, [[recent((x) => 0.6 * Math.sin(x), th, cyc), '--c-B']], { title: `in: ${hz(f)}`, now: 1 }); S.s[1].set(4.5, z0, 2.8, 2.6, [[recent((x) => 0.95 * a * Math.sin(x + ph), th, cyc), '--c-v']], { title: `out: × ${fmt(H, 2)}`, now: 1 });
        const l = samples(-2, 2, 250), L0 = Math.log10(q.f0); plots.a.draw({ xlim: [L0 - 2, L0 + 2], cursor: L0 + lf, series: [{ x: l.map((x) => x + L0), y: l.map((x) => dB(q.H(q.f0 * 10 ** x))), color: '--c-v', label: 'gain (dB) vs log₁₀ of the frequency (Hz)' }] });
        hud.set('a', q.Q > 1 ? `Peaks near ${hz(q.f0)}: there the output is ${fmt(q.Q)} times what slow waves get` : `Passes below ${hz(q.f0)}, and above it falls 100 times for every 10 times in frequency`, q.Q > 1 ? 'bad' : 'good'); hud.set('b', `f₀ = 1/(2π·R·C) = ${hz(q.f0)}, Q = 1/(3 − K) = ${fmt(q.Q)}. Q = 0.707 is the flattest; at K = 3 it would oscillate by itself. The frequency sweeps up and down.`);
      },
    };
    return C.run(draw, Object.fromEntries(['ideal', 'finite', 'speed', 'dc', 'stability', 'sallen'].map((c) => [c, D])), { ambient: ['ideal', 'finite', 'dc', 'sallen'] });
  },
};
