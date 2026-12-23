// AC circuits: a wave as the height of a turning arrow (and two of them adding), the arrows of a series circuit drawing
// springs in time, impedance as arrows, series resonance as a lamp to tune, the parallel tank, power that goes and
// comes back, and RC filters between two screens. Charges swing to and fro, very much slowed down.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createCircuit, createScope } from '../../lib/viz/circuit.js';
import { createArrow, createColumns } from '../../physics/scene.js';
import { seriesZ, resonance, tankZ, acPower, rcFilter, cabs, carg } from './model.js';

const TAU = 2 * Math.PI, D = 8, W = TAU / 4; // the swing drawn on screen: once in 4 seconds
const ohm = (r) => (r >= 1e6 ? `${fmt(r / 1e6)} MΩ` : r >= 1000 ? `${fmt(r / 1000)} kΩ` : `${fmt(r)} Ω`), hz = (f) => (f >= 1e6 ? `${fmt(f / 1e6)} MHz` : f >= 1e3 ? `${fmt(f / 1e3)} kHz` : `${fmt(f)} Hz`), deg = (r) => `${fmt(r * 180 / Math.PI)}°`;
const dB = (x) => 20 * Math.log10(x), mid = (v) => clamp(0.5 + v / 2);

export default {
  id: 'ac', title: 'AC circuits', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { A1: 1, p1: 0, A2: 0.7, p2: 90, two: false, fr: 1, R: 10, Lm: 10, Cu: 1, Rp: 1000, phi: 40, RCk: 1, Cf: 100, f: 1000, high: false },
  cases: [
    { id: 'phasor', label: 'Phasors', idea: 'Every wave of one frequency is the height of a turning arrow. To add two waves, put the arrows tip to tail: they turn together, so their sum turns too.', plots: [], set: {}, examples: [
      { id: 'sum', label: 'Adding two sines = adding arrows', controls: ['two', 'p2'], set: { two: true } },
      { id: 'cancel', label: 'Opposite phase: they cancel', controls: ['p2'], set: { two: true, A2: 1, p2: 180 } },
    ] },
    { id: 'helix', label: 'Phasors in 3D', cam: 'helix', idea: 'Let the turning arrow leave a trail in time and it draws a spring. Look at its shadow on the floor and you see the wave. The current draws a second spring, a little ahead or behind.', plots: [], set: { R: 60, fr: 0.7 }, examples: [
      { id: 'res', label: 'At resonance: V and I in step', controls: ['fr'], set: { fr: 1 } },
      { id: 'low', label: 'Below resonance: current leads', controls: ['fr'], set: { fr: 0.5 } },
    ] },
    { id: 'impedance', label: 'Impedance', idea: 'Three parts hold back the current, each in its own direction: the resistor to the right, the coil up, the capacitor down. Put the arrows together, and the long yellow one is what the source feels.', plots: ['a'], set: { R: 60, fr: 0.63 }, examples: [
      { id: 'low', label: 'Low frequency: C dominates', controls: ['fr'], set: { fr: 0.3 } },
      { id: 'high', label: 'High frequency: L dominates', controls: ['fr'], set: { fr: 3 } },
    ] },
    { id: 'resonance', label: 'Series resonance', idea: 'Turn the frequency until the lamp shines brightest. There the coil and the capacitor pull equally hard in opposite directions, and nothing but the lamp holds the current back.', plots: ['a'], set: { fr: 0.8 }, examples: [
      { id: 'sharp', label: 'Small R: sharp, high Q', controls: ['fr', 'R'], set: { R: 2 } },
      { id: 'flat', label: 'Large R: broad', controls: ['fr', 'R'], set: { R: 60 } },
    ] },
    { id: 'tank', label: 'Parallel tank', idea: 'Side by side, coil and capacitor pass the same charge to and fro between them. At the right frequency they need nothing from the source, and almost no current comes down the line.', plots: ['a'], set: {}, examples: [
      { id: 'off', label: 'Off resonance', controls: ['fr'], set: { fr: 1.5 } },
    ] },
    { id: 'power', label: 'AC power', idea: 'When current and voltage are out of step, part of the energy goes to the load and comes straight back. The wires carry it both ways, but it does no work.', plots: ['a'], set: {}, examples: [
      { id: 'reactive', label: 'φ = 90°: no real power at all', controls: ['phi'], set: { phi: 90 } },
      { id: 'resistive', label: 'φ = 0: all real', controls: ['phi'], set: { phi: 0 } },
    ] },
    { id: 'filter', label: 'RC filter', idea: 'A capacitor needs time to fill. A slow wave leaves it time enough and passes; a fast one is over before the capacitor has noticed, and little of it comes out.', plots: ['a'], set: {}, examples: [
      { id: 'high', label: 'High-pass', controls: ['high'], set: { high: true } },
      { id: 'above', label: 'Ten times above f_c', controls: ['f'], set: { f: 16000 } },
    ] },
  ],
  controls: [
    { title: 'Phasors', show: (s) => s.case === 'phasor', items: [
      { id: 'A1', label: 'Amplitude 1', unit: '', min: 0.1, max: 1.5, step: 0.01 }, { id: 'p1', label: 'Phase 1', unit: '°', min: -180, max: 180, step: 1 }, { id: 'two', label: 'Add a second sine', type: 'check' },
      { id: 'A2', label: 'Amplitude 2', unit: '', min: 0.1, max: 1.5, step: 0.01, show: (s) => s.two }, { id: 'p2', label: 'Phase 2', unit: '°', min: -180, max: 180, step: 1, show: (s) => s.two },
    ] },
    { title: 'Series RLC', show: (s) => ['helix', 'impedance', 'resonance'].includes(s.case), items: [
      { id: 'fr', label: 'Frequency f / f₀', unit: '', min: 0.1, max: 10, log: true }, { id: 'R', label: 'R', unit: 'Ω', min: 1, max: 100, log: true }, { id: 'Lm', label: 'L', unit: 'mH', min: 1, max: 100, log: true }, { id: 'Cu', label: 'C', unit: 'µF', min: 0.1, max: 10, log: true },
    ] },
    { title: 'Tank', show: (s) => s.case === 'tank', items: [{ id: 'fr', label: 'Frequency f / f₀', unit: '', min: 0.1, max: 10, log: true }, { id: 'Rp', label: 'R', unit: 'Ω', min: 100, max: 10000, log: true }, { id: 'Lm', label: 'L', unit: 'mH', min: 1, max: 100, log: true }, { id: 'Cu', label: 'C', unit: 'µF', min: 0.1, max: 10, log: true }] },
    { title: 'Load', show: (s) => s.case === 'power', items: [{ id: 'phi', label: 'Phase of the current φ', unit: '°', min: -90, max: 90, step: 1 }] },
    { title: 'Filter', show: (s) => s.case === 'filter', items: [{ id: 'high', label: 'High-pass (output across R)', type: 'check' }, { id: 'f', label: 'Frequency', unit: 'Hz', min: 10, max: 100000, log: true }, { id: 'RCk', label: 'R', unit: 'kΩ', min: 0.1, max: 10, log: true }, { id: 'Cf', label: 'C', unit: 'nF', min: 1, max: 1000, log: true }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.6 }), C = k.cases(), lf = samples(-1, 1, 400);
    C.on('phasor', (g) => ({ wheel: k.wheel({ parent: g, knob: '--c-B' }), v2: k.vector('--c-I', 0.05, g), vs: k.vector('--c-v', 0.07, g), w1: k.curve({ parent: g, max: 400, width: 3 }), w2: k.curve({ parent: g, max: 400, width: 2, color: '--c-I' }), ws: k.curve({ parent: g, max: 400, width: 4, color: '--c-v' }), link: k.curve({ parent: g, max: 40, width: 1.6, color: '--ink-dim' }), dot: k.ball({ parent: g, r: 0.11, color: '--accent' }) }));
    C.on('helix', (g) => ({ hv: k.curve({ parent: g, max: 400, width: 4, color: '--c-B' }), hi: k.curve({ parent: g, max: 400, width: 4, color: '--c-I' }), sv: k.curve({ parent: g, max: 400, width: 2, color: '--c-B' }), si: k.curve({ parent: g, max: 400, width: 2, color: '--c-I' }), v: createArrow(k, { parent: g, color: '--c-B', id: 'hv', r: 0.06 }), i: createArrow(k, { parent: g, color: '--c-I', id: 'hi', r: 0.06 }), ring: k.curve({ parent: g, max: 80, width: 1.5, color: '--ink-dim' }), ax: k.rod({ parent: g, r: 0.02, color: '--c-ref' }), bv: k.ball({ parent: g, r: 0.12, color: '--c-B' }), bi: k.ball({ parent: g, r: 0.12, color: '--c-I' }) }));
    C.on('impedance resonance tank power filter', (g) => ({ c: createCircuit(k, { parent: g }), cols: createColumns(k, { parent: g }), ar: ['--c-ref', '--c-I', '--c-B', '--c-E', '--c-v'].map((color, i) => createArrow(k, { parent: g, color, id: `z${i}`, r: i === 3 ? 0.07 : 0.05 })), a: createScope(k, { parent: g, id: 'in' }), b: createScope(k, { parent: g, id: 'out' }) }));
    const tidy = (S) => { S.cols.show(false); S.ar.forEach((a) => a.set([0, 0, 0], [1, 0, 0], 0)); S.a.show(false); S.b.show(false); };
    const P = () => ({ R: state.R, L: state.Lm * 1e-3, C: state.Cu * 1e-6 }), X0 = -5, X1 = 0.2, Z = 1.7;
    // source, resistor or lamp, coil and capacitor in one loop; vr, vl, vc: voltages now over the largest of all; i: current now, −1 … 1
    const loop = (S, { src, R, L, Cc, v, i, vl, vc, glow, sh }) => {
      const c = S.c, u0 = mid(v), u2 = mid(vc), u1 = mid(vc + vl), xl = -2.9, xr = -1.7;
      c.source([X0, -0.6], [X0, 0.6], src, { ac: true, swing: v, u0: 0.5, u1: u0 }).wire([[X0, 0.6], [X0, Z], [-4.5, Z]], u0); if (glow != null) c.lamp([-4.5, Z], [xl, Z], R, { glow, u0, u1 }); else c.resistor([-4.5, Z], [xl, Z], R, { u0, u1 });
      if (L) c.inductor([xl, Z], [xr + 0.6, Z], L, { i, half: 0.55, r: 0.22, u0: u1, u1: u2 }); else c.wire([[xl, Z], [xr + 0.6, Z]], u1); c.wire([[xr + 0.6, Z], [X1, Z], [X1, 0.6]], u2); if (Cc) c.capacitor([X1, 0.6], [X1, -0.6], Cc, { q: vc, w: 0.6, gap: 0.2, u0: u2, u1: 0.5, side: -1 }); else c.wire([[X1, 0.6], [X1, -0.6]], u2); c.wire([[X1, -0.6], [X1, -Z], [X0, -Z], [X0, -0.6]], 0.5);
      c.flow([[X0, 0.4], [X0, Z], [-4.1, Z]], sh).flow([[-3.3, Z], [-2.6, Z]], sh).flow([[-1.4, Z], [X1, Z], [X1, Cc ? 0.25 : -0.6]], sh).flow([[X1, Cc ? -0.25 : -0.6], [X1, -Z], [X0, -Z], [X0, -0.4]], sh);
    };
    const draw = {
      phasor(S, t) {
        const th = W * t, r = Math.PI / 180, u = 0.95, O = [-3.6, 0.1], a = [state.A1 * Math.cos(th + state.p1 * r), state.A1 * Math.sin(th + state.p1 * r)], b = state.two ? [state.A2 * Math.cos(th + state.p2 * r), state.A2 * Math.sin(th + state.p2 * r)] : [0, 0], s = [a[0] + b[0], a[1] + b[1]], at = (p, y = -0.1) => [O[0] + u * p[0], y, O[1] + u * p[1]];
        S.wheel.set(O[0], 0, O[1], u * state.A1, th + state.p1 * r); S.v2.set(at(a), [b[0], 0, b[1]], state.two ? u * state.A2 : 0); S.vs.set(at([0, 0], -0.2), [s[0], 0, s[1]], state.two ? u * Math.hypot(...s) : 0);
        const x0 = -0.9, x1 = 5, xs = samples(0, 1, 240), wave = (A, p) => xs.flatMap((q) => [x0 + (x1 - x0) * q, 0, O[1] + u * A * Math.sin(th - q * 6 * W + p * r)]); S.w1.set(wave(state.A1, state.p1)); S.w1.color('--c-B'); S.w2.object.visible = S.ws.object.visible = state.two; if (state.two) { S.w2.set(wave(state.A2, state.p2)); S.ws.set(xs.flatMap((q) => [x0 + (x1 - x0) * q, -0.05, O[1] + u * (state.A1 * Math.sin(th - q * 6 * W + state.p1 * r) + state.A2 * Math.sin(th - q * 6 * W + state.p2 * r))])); }
        const h = at(s); S.dot.set(x0, -0.15, h[2]).glow(0.4); const n = 16, l = []; for (let i = 0; i < n; i++) if (i % 2 === 0) l.push(h[0] + (x0 - h[0]) * i / n, -0.1, h[2], h[0] + (x0 - h[0]) * (i + 1) / n, -0.1, h[2]); l.push(x0, 0.05, O[1], x1, 0.05, O[1]); S.link.segments(l); k.say('now', 'now', x0, 0, O[1] - 2.3); k.say('past', 'earlier →', x1 - 0.5, 0, O[1] - 2.3);
        const M = cabs([state.A1 * Math.cos(state.p1 * r) + (state.two ? state.A2 * Math.cos(state.p2 * r) : 0), state.A1 * Math.sin(state.p1 * r) + (state.two ? state.A2 * Math.sin(state.p2 * r) : 0)]);
        hud.set('a', state.two ? `Lengths ${fmt(state.A1)} and ${fmt(state.A2)} add up to ${fmt(M)}, not ${fmt(state.A1 + state.A2)}` : `Length ${fmt(state.A1)} = height of the wave; start angle ${fmt(state.p1)}° = its phase`, 'good'); hud.set('b', 'The arrow A·e^(jφ) is called a phasor. All waves in a circuit turn at the same speed, so one still picture of the arrows says everything.');
      },
      helix(S, t) {
        const p = P(), { f0 } = resonance(p), Q = seriesZ(p, state.fr * f0), phi = -carg(Q), Im = 1.25 * p.R / cabs(Q), th = W * t, V = 1.5, F = -2.1, xs = samples(0, 1, 300), x = (q) => -4 + 8 * q, hel = (A, ph) => xs.flatMap((q) => [x(q), A * Math.cos(th + ph - TAU * 2.5 * q), A * Math.sin(th + ph - TAU * 2.5 * q)]), sh = (A, ph) => xs.flatMap((q) => [x(q), A * Math.cos(th + ph - TAU * 2.5 * q), F]);
        S.hv.set(hel(V, 0)); S.hi.set(hel(Im, phi)); S.sv.set(sh(V, 0)); S.si.set(sh(Im, phi)); S.ax.between([-4, 0, 0], [4.3, 0, 0]); S.ring.set(samples(0, TAU, 73).flatMap((a) => [-4, V * Math.cos(a), V * Math.sin(a)]));
        const e = (A, a) => [0, Math.cos(a), Math.sin(a)].map((q) => q * A); S.v.set([-4, 0, 0], e(1, th), V, 'voltage'); S.i.set([-4, 0, 0], e(1, th + phi), Im, Im > 0.2 ? 'current' : ''); S.bv.set(-4, V * Math.cos(th), F); S.bi.set(-4, Im * Math.cos(th + phi), F); k.say('time', 'earlier →', 4.3, 0, 0.35); k.say('floor', 'the shadow: what a screen shows', 1.5, -2, F - 0.1);
        hud.set('a', Math.abs(phi) < 0.01 ? 'In step: at this frequency the circuit is like a plain resistor' : `The current is ${deg(Math.abs(phi))} ${phi > 0 ? 'ahead of' : 'behind'} the voltage`, 'good'); hud.set('b', `At ${hz(state.fr * f0)}, ${fmt(state.fr)} times f₀, the current is ${fmt(100 * p.R / cabs(Q))} % of the largest it can be.`);
      },
      impedance(S, t) {
        tidy(S); const p = P(), { f0 } = resonance(p), f = state.fr * f0, XL = TAU * f * p.L, XC = 1 / (TAU * f * p.C), Q = seriesZ(p, f), z = cabs(Q), phi = carg(Q), M = Math.max(XL, XC, z, 1), th = W * t, i = Math.sin(th - phi), g = p.R / z;
        S.c.begin(); loop(S, { src: hz(f), R: ohm(p.R), L: `${fmt(state.Lm)} mH`, Cc: `${fmt(state.Cu)} µF`, v: Math.sin(th) * z / M, i: i * g, vl: XL / M * Math.cos(th - phi), vc: -XC / M * Math.cos(th - phi), sh: -Math.cos(th - phi) * Math.min(1, 0.15 + g) }); S.c.end();
        const u = 2.2 / Math.max(XL, XC, p.R), O = [2.6, 0], y = [0, -0.05, -0.1, -0.15], at = (a, b, i) => [O[0] + u * a, y[i], O[1] + u * b]; S.ar[0].set(at(0, 0, 0), [1, 0, 0], u * p.R, ''); S.ar[1].set(at(p.R, 0, 1), [0, 0, 1], u * XL, ''); S.ar[2].set([at(p.R, XL, 2)[0] + 0.3, y[2], O[1] + u * XL], [0, 0, -1], u * XC, ''); S.ar[3].set(at(0, 0, 3), [Q[0], 0, Q[1]], u * z, '');
        const x = O[0] + u * p.R; k.say('r', `R ${ohm(p.R)}`, x - u * p.R / 2 - 0.2, 0, Q[1] > 0 ? -0.3 : 0.3); k.say('l', `coil ${ohm(XL)}`, x - 0.85, 0, Math.max(0.6, u * XL * 0.75), '--c-I'); k.say('cc', `capacitor ${ohm(XC)}`, x + 1.3, 0, u * (XL - XC / 2), '--c-B'); k.say('z', `Z ${ohm(z)}`, O[0] - 0.8, 0, u * Q[1] / 2 + (Math.abs(u * Q[1]) < 0.4 ? -0.6 : 0), '--c-E');
        plots.a.draw({ xlim: [-1, 1], cursor: Math.log10(state.fr), series: [{ x: lf, y: lf.map((l) => cabs(seriesZ(p, 10 ** l * f0))), color: '--c-E', label: 'impedance (Ω) vs log₁₀ of f/f₀' }] });
        hud.set('a', `|Z| = √(R² + (X_L − X_C)²) = ${ohm(z)}: 1 V drives ${fmt(1e3 / z)} mA`, 'good'); hud.set('b', XL > XC * 1.02 ? `The coil wins (2πf·L grows with f): the current lags by ${deg(phi)}.` : XC > XL * 1.02 ? `The capacitor wins (1/(2πf·C) is large at low f): the current leads by ${deg(-phi)}.` : 'Coil and capacitor cancel: only R is left, and the current is in step.');
      },
      resonance(S, t) {
        tidy(S); const p = P(), { f0, Q, bw } = resonance(p), f = state.fr * f0, XL = TAU * f * p.L, XC = 1 / (TAU * f * p.C), Zz = seriesZ(p, f), z = cabs(Zz), I = 1 / z, phi = carg(Zz), M = Math.max(I * XL, I * XC, 1), th = W * t, g = p.R * I;
        S.c.begin(); loop(S, { src: `1 V, ${hz(f)}`, R: `lamp ${ohm(p.R)}`, L: `${fmt(state.Lm)} mH`, Cc: `${fmt(state.Cu)} µF`, v: Math.sin(th) / M, i: Math.sin(th - phi) * g, vl: I * XL / M * Math.cos(th - phi), vc: -I * XC / M * Math.cos(th - phi), glow: g * g, sh: -Math.cos(th - phi) * 1.3 * g }); S.c.end();
        S.cols.set(1.6, -1.7, 3.3, M, [['source', 1, '--c-ref'], ['lamp', g, '--c-E'], ['coil', I * XL, '--c-I'], ['capacitor', I * XC, '--c-B']], 'V', 1.1);
        plots.a.draw({ xlim: [-1, 1], ylim: [0, 1.08], cursor: Math.log10(state.fr), series: [{ x: lf, y: lf.map((l) => p.R / cabs(seriesZ(p, 10 ** l * f0))), color: '--c-E', label: 'current (part of the largest) vs log₁₀ of f/f₀' }] });
        hud.set('a', `f₀ = 1/(2π√(LC)) = ${hz(f0)}. Here the current is ${fmt(100 * g)} % of the largest`, g > 0.7 ? 'good' : ''); hud.set('b', `Quality Q = √(L/C)/R = ${fmt(Q)}: at f₀ the coil and the capacitor each carry ${fmt(Q)} V from a 1 V source. The peak is f₀/Q = ${hz(bw)} wide.`);
      },
      tank(S, t) {
        tidy(S); const p = { R: state.Rp, L: state.Lm * 1e-3, C: state.Cu * 1e-6 }, { f0 } = resonance(p), f = state.fr * f0, IR = 1 / p.R, IL = 1 / (TAU * f * p.L), IC = TAU * f * p.C, I = 1 / cabs(tankZ(p, f)), M = Math.max(IL, IC), th = W * t, v = Math.sin(th), q = (a, ph) => -Math.cos(th + ph) * 1.1 * a / M, xs = [-3.3, -1.7, 0.2], c = S.c, u = mid(v), phi = Math.atan2(IC - IL, IR);
        c.begin().source([X0, -0.6], [X0, 0.6], `1 V, ${hz(f)}`, { ac: true, swing: v, u0: 0.5, u1: u }).wire([[X0, 0.6], [X0, Z], [xs[2], Z]], u).wire([[xs[2], -Z], [X0, -Z], [X0, -0.6]], 0.5);
        xs.forEach((x, i) => c.wire([[x, Z], [x, 0.7]], u).wire([[x, -0.7], [x, -Z]], 0.5).dot([x, Z], u).dot([x, -Z], 0.5) && (i === 0 ? c.lamp([x, 0.7], [x, -0.7], ohm(p.R), { glow: 0.35 * v * v, u0: u, u1: 0.5 }) : i === 1 ? c.inductor([x, 0.7], [x, -0.7], `${fmt(state.Lm)} mH`, { i: -Math.cos(th) * IL / M, half: 0.5, r: 0.2, u0: u, u1: 0.5 }) : c.capacitor([x, 0.7], [x, -0.7], `${fmt(state.Cu)} µF`, { q: v, w: 0.6, gap: 0.2, u0: u, u1: 0.5 })));
        const line = q(I, phi), r = q(IR, 0), l = q(IL, -Math.PI / 2), cc = q(IC, Math.PI / 2); c.flow([[X0, 0.4], [X0, Z], [xs[0], Z]], line).flow([[xs[0], -Z], [X0, -Z], [X0, -0.4]], line).flow([[xs[0], Z], [xs[0], 0.4]], r).flow([[xs[0], -0.4], [xs[0], -Z]], r).flow([[xs[0], Z], [xs[1], Z]], l + cc).flow([[xs[1], -Z], [xs[0], -Z]], l + cc).flow([[xs[1], Z], [xs[1], 0.6]], l).flow([[xs[1], -0.6], [xs[1], -Z]], l).flow([[xs[1], Z], [xs[2], Z], [xs[2], 0.25]], cc).flow([[xs[2], -0.25], [xs[2], -Z], [xs[1], -Z]], cc).end();
        S.cols.set(2.3, -1.7, 3.3, Math.max(M, I) * 1e3, [['in the coil', IL * 1e3, '--c-I'], ['in the capacitor', IC * 1e3, '--c-B'], ['from the source', I * 1e3, '--c-E']], 'mA', 1.35);
        plots.a.draw({ xlim: [-1, 1], cursor: Math.log10(state.fr), series: [{ x: lf, y: lf.map((x) => 1e3 / cabs(tankZ(p, 10 ** x * f0))), color: '--c-E', label: 'current from the source (mA) vs log₁₀ of f/f₀' }] });
        hud.set('a', `Source: ${fmt(I * 1e3)} mA. Between coil and capacitor: ${fmt(Math.min(IL, IC) * 1e3)} mA`, I < 0.3 * M ? 'good' : ''); hud.set('b', `Peak values. The tank looks like ${ohm(1 / I)} to the source; at f₀ = ${hz(f0)} it looks like the resistor alone, ${ohm(p.R)}.`);
      },
      power(S, t) {
        tidy(S); const phi = state.phi * Math.PI / 180, w = acPower(10, 2, phi), th = W * t, v = Math.cos(th), i = Math.cos(th - phi), pw = 20 * v * i, cos = Math.cos(phi), sin = Math.sin(phi), c = S.c;
        c.begin(); loop(S, { src: '10 V', R: 'lamp', L: phi > 0.01 ? 'coil' : '', Cc: phi < -0.01 ? 'capacitor' : '', v, i: i * sin, vl: phi > 0 ? -sin * Math.sin(th - phi) : 0, vc: phi < 0 ? -Math.sin(-phi) * -Math.sin(th - phi) : 0, glow: cos * i * i, sh: Math.sin(th - phi) * 0.9 }); c.end();
        const on = Math.abs(pw) > 0.4; S.ar[pw > 0 ? 4 : 3].set([pw > 0 ? -3.9 : -0.9, -0.3, 0], [Math.sign(pw), 0, 0], on ? 0.4 + Math.abs(pw) / 20 * 2.6 : 0, ''); S.ar[3].material.color.set(k.css('--c-north')); k.say('pw', on ? (pw > 0 ? `${fmt(pw, 2)} W to the load` : `${fmt(-pw, 2)} W back to the source`) : '', -2.4, 0, -0.45, pw > 0 ? '--c-v' : '--c-north');
        S.cols.set(2.2, -1.7, 3.3, w.S, [['works (P)', w.P, '--c-v'], ['swings (Q)', Math.abs(w.Q), '--c-north'], ['in the wires (S)', w.S, '--c-ref']], '', 1.4);
        const x = samples(0, D, 400), pt = (s) => 20 * Math.cos(W * s) * Math.cos(W * s - phi); plots.a.draw({ xlim: [0, D], ylim: [-21, 21], cursor: t, series: [{ x, y: x.map(pt), color: '--c-v', label: 'power (W) vs time (s): now' }, { x: [0, D], y: [w.P, w.P], color: '--c-ref', dash: [5, 4], label: 'average' }] });
        hud.set('a', `Average P = ½·V·I·cos φ = ½ × 10 × 2 × ${fmt(cos, 2)} = ${fmt(w.P)} W`, w.pf > 0.7 ? 'good' : 'bad'); hud.set('b', `The wires must carry S = ½·V·I = 10 VA whatever φ is. Q = ${fmt(w.Q)} var only goes and comes back. Power factor cos φ = ${fmt(cos, 2)}.`);
      },
      filter(S, t) {
        tidy(S); const R = state.RCk * 1e3, Cc = state.Cf * 1e-9, f = rcFilter(R, Cc, state.f, state.high), th = W * t, vi = Math.sin(th), vo = f.mag * Math.sin(th + f.ph), xs = samples(0, 1, 160), a = xs.map((q) => Math.sin(th - TAU * 2.5 * (1 - q))), b = xs.map((q) => f.mag * Math.sin(th + f.ph - TAU * 2.5 * (1 - q))), c = S.c, x0 = -1.9, x1 = 0.6, x2 = 2.0, Z2 = 1.5, vc = state.high ? vi - vo : vo, sw = Math.cos(th + (state.high ? f.ph : f.ph + Math.PI / 2)), im = state.high ? f.mag : f.mag * state.f / f.fc, sh = -sw * Math.min(1.1, 1.1 * im), u = mid(vi), o = mid(vo);
        c.begin().source([x0, -0.6], [x0, 0.6], hz(state.f), { ac: true, swing: vi, side: 1, u0: 0.5, u1: u }).wire([[x0, 0.6], [x0, Z2]], u); if (state.high) c.capacitor([x0, Z2], [x1, Z2], `${fmt(state.Cf)} nF`, { q: vc, w: 0.45, gap: 0.2, u0: u, u1: o }).resistor([x1, Z2], [x1, -Z2], ohm(R), { u0: o, u1: 0.5 }); else c.resistor([x0, Z2], [x1, Z2], ohm(R), { u0: u, u1: o }).capacitor([x1, Z2], [x1, -Z2], `${fmt(state.Cf)} nF`, { q: vc, w: 0.45, gap: 0.2, u0: o, u1: 0.5 });
        c.wire([[x1, Z2], [x2, Z2]], o).wire([[x2, -Z2], [x0, -Z2], [x0, -0.6]], 0.5).dot([x1, Z2], o).dot([x2, Z2], o).dot([x2, -Z2], 0.5); const gap = state.high ? 0.25 : 0.45, g2 = state.high ? 0.45 : 0.25, m = (x0 + x1) / 2; c.flow([[x0, 0.4], [x0, Z2], [m - gap, Z2]], sh).flow([[m + gap, Z2], [x1, Z2], [x1, g2]], sh).flow([[x1, -g2], [x1, -Z2], [x0, -Z2], [x0, -0.4]], sh).end();
        S.a.set(-3.9, 0, 2.7, 2.6, [[a, '--c-ref']], { title: 'in', now: 1 }); S.b.set(3.9, 0, 2.7, 2.6, [[b, '--c-v'], [a, '--c-ref']], { title: 'out (grey: in)', now: 1 });
        const l = samples(1, 5, 300); plots.a.draw({ xlim: [1, 5], ylim: [-50, 3], cursor: Math.log10(state.f), series: [{ x: l, y: l.map((x) => dB(rcFilter(R, Cc, 10 ** x, state.high).mag)), color: '--c-v', label: 'gain (dB) vs log₁₀ of the frequency (Hz)' }] });
        hud.set('a', `Out = ${fmt(f.mag)} × in (${fmt(dB(f.mag))} dB), ${deg(Math.abs(f.ph))} ${f.ph < 0 ? 'late' : 'early'}`, f.mag > 0.7 ? 'good' : 'bad'); hud.set('b', `The border is f_c = 1/(2πRC) = ${hz(f.fc)}: there 71 % comes out. ${state.high ? 'Taken across R instead, the slow waves are lost: a high-pass.' : 'Ten times above it, a tenth.'} Slowed down.`);
      },
    };
    return C.run(draw, { phasor: D, helix: D, impedance: D, resonance: D, tank: D, power: D, filter: D });
  },
};
