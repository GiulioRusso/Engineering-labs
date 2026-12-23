// Diodes: the hill the charges must climb and the voltage that lowers it, rectifiers that take turns to make a steady
// voltage out of an alternating one, and the Zener diode as an overflow.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { VT, diodeI, qpoint, rectifier, zener } from './model.js';
import { ampere, createHill, ohm, pace } from '../scene.js';

const D = 12;

export default {
  id: 'diodes', title: 'Diodes', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { VS: 5, R: 1000, T: 300, Vp: 10, C: 100, RL: 1000, full: false, Vz: 5.1, Vs: 12, Rs: 220, RLz: 1000 },
  cases: [
    { id: 'iv', label: 'I–V curve', idea: 'Inside a diode the charges face a hill. A push the right way lowers the hill, and at about 0.7 V they pour over it. A push the wrong way makes it higher, and nothing passes.', plots: ['a'], set: {}, examples: [
      { id: 'small', label: 'Small R: more current, V barely moves', controls: ['R'], set: { R: 100 } },
      { id: 'hot', label: 'Hotter: same current at lower V', controls: ['T'], set: { T: 350 } },
      { id: 'reverse', label: 'Reverse: almost nothing flows', controls: ['VS'], set: { VS: -5 } },
    ] },
    { id: 'rectifier', label: 'Rectifier', idea: 'The source pushes to and fro, but a diode lets charge pass one way only. The capacitor fills at every push and keeps the lamp going in between.', plots: ['a'], set: {}, examples: [
      { id: 'raw', label: 'No capacitor: bumps', controls: ['C'], set: { C: 0 } },
      { id: 'big', label: 'Big capacitor: small ripple', controls: ['C'], set: { C: 1000 } },
      { id: 'bridge', label: 'Full-wave bridge', controls: ['full'], set: { full: true } },
    ] },
    { id: 'zener', label: 'Zener regulator', idea: 'A Zener diode is an overflow. As soon as the voltage reaches its mark, it lets the extra current run off, and the voltage cannot rise any further.', plots: ['a'], set: {}, examples: [
      { id: 'heavy', label: 'Too heavy a load: drops out', controls: ['RLz'], set: { RLz: 150 } },
      { id: 'low', label: 'Supply too low', controls: ['Vs'], set: { Vs: 6 } },
    ] },
  ],
  controls: [
    { title: 'Circuit', show: (s) => s.case === 'iv', items: [
      { id: 'VS', label: 'Supply V_S', unit: 'V', min: -5, max: 10, step: 0.1 }, { id: 'R', label: 'Resistor R', unit: 'Ω', min: 10, max: 10000, log: true }, { id: 'T', label: 'Temperature', unit: 'K', min: 250, max: 400, step: 1 },
    ] },
    { title: 'Rectifier', show: (s) => s.case === 'rectifier', items: [
      { id: 'Vp', label: 'AC peak', unit: 'V', min: 2, max: 20, step: 0.5 }, { id: 'C', label: 'Capacitor', unit: 'µF', min: 0, max: 2000, step: 10 }, { id: 'RL', label: 'Load', unit: 'Ω', min: 100, max: 10000, log: true }, { id: 'full', label: 'Full wave (bridge)', type: 'check' },
    ] },
    { title: 'Regulator', show: (s) => s.case === 'zener', items: [
      { id: 'Vs', label: 'Supply', unit: 'V', min: 0, max: 20, step: 0.1 }, { id: 'Rs', label: 'Series R', unit: 'Ω', min: 47, max: 1000, log: true }, { id: 'RLz', label: 'Load', unit: 'Ω', min: 50, max: 10000, log: true }, { id: 'Vz', label: 'Zener voltage', unit: 'V', min: 2.7, max: 12, step: 0.1 },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(); let R = null, Q = null, key = '';
    C.on('iv', (g) => ({ c: createCircuit(k, { parent: g }), hill: createHill(k, { parent: g }) }));
    C.on('rectifier zener', (g) => ({ c: createCircuit(k, { parent: g }) }));
    const draw = {
      iv(S, t) {
        const p = { T: state.T }, on = state.VS > 0, q = on ? qpoint(state.VS, state.R, p) : { V: state.VS, I: diodeI(state.VS, p) }, a = -5, b = -1.2, z = 1.7, c = S.c, sh = on ? pace(q.I, 0.05) * t : 0, top = clamp(0.5 + state.VS / 20), m = clamp(0.5 + q.V / 20), open = on ? clamp((Math.log10(Math.max(q.I, 1e-12)) + 6) / 4) : 0;
        c.begin().source(on ? [a, -0.6] : [a, 0.6], on ? [a, 0.6] : [a, -0.6], `${fmt(Math.abs(state.VS))} V`, { side: on ? -1 : 1, u0: on ? 0.5 : top, u1: on ? top : 0.5 }).wire([[a, 0.6], [a, z], [-4, z]], top).resistor([-4, z], [-2.2, z], ohm(state.R), { u0: top, u1: m, heat: clamp(q.I ** 2 * state.R / 0.6) }).wire([[-2.2, z], [b, z], [b, 0.7]], m).diode([b, 0.7], [b, -0.7], `${fmt(q.V)} V`, { open, u0: m, u1: 0.5, r: 0.34 }).wire([[b, -0.7], [b, -z], [a, -z], [a, -0.6]], 0.5);
        c.flow([[a, 0.6], [a, z], [-3.5, z]], sh).flow([[-2.7, z], [b, z], [b, 0.4]], sh).flow([[b, -0.4], [b, -z], [a, -z], [a, -0.6]], sh);
        // the hill, for the charges that cross: 0.75 V high at rest, lower by the voltage on the diode
        const H = clamp(0.75 - q.V, 0.02, 1.5) * 1.9, x0 = 1, x1 = 5.6, F = -1.6, s = (u) => { u = clamp(u); return u * u * (3 - 2 * u); }, f = (x) => F + H * s((x - 2.6) / 1.4), rate = open; S.hill.set(f, x0, x1, -2.5);
        for (let i = 0; i < 16; i++) { const w = 0.6 + 0.37 * (i % 5), x = x0 + 0.15 + (i % 8) * 0.19 + 0.05 * Math.sin(w * 3 * t + i), h = Math.abs(Math.sin(2.2 * w * t + 1.7 * i)) * (0.12 + 0.1 * (i % 4)); c.ball([x, -0.3, f(x) + 0.09 + h], 0.085, '--c-E'); }
        const n = Math.round(9 * rate); for (let i = 0; i < n; i++) { const u = ((t * (0.18 + 0.3 * rate) + i / n) % 1), x = x0 + 1.4 + u * (x1 - x0 - 1.4); c.ball([x, -0.35, f(x) + 0.1 + 0.18 * Math.abs(Math.sin(9 * u + i))], 0.085, '--c-E'); }
        c.text(`hill for the charges: ${fmt(Math.max(0, 0.75 - q.V))} V`, 3.3, F + H + 0.55).text('inside the diode', 3.3, -2.25, 'white').end();
        const Im = Math.max(1e-3, 1.4 * Math.abs(state.VS) / state.R) * 1e3, v = samples(-1, 0.85, 300); plots.a.draw({ xlim: [-1, 0.85], ylim: [-0.05 * Im, Im], series: [{ x: v, y: v.map((x) => Math.min(Im * 1.2, diodeI(x, p) * 1e3)), color: '--c-v', label: 'current (mA) vs voltage on the diode (V): diode' }, ...(on ? [{ x: [-1, 0.85], y: [(state.VS + 1) / state.R * 1e3, (state.VS - 0.85) / state.R * 1e3], color: '--c-ref', dash: [5, 4], label: 'what battery and resistor allow' }] : [])], markers: on ? [{ x: q.V, y: q.I * 1e3, color: '--c-E', r: 5 }] : [] });
        hud.set('a', on ? `The diode keeps ${fmt(q.V)} V, the resistor gets the rest: I = (${fmt(state.VS)} − ${fmt(q.V)}) / ${ohm(state.R)} = ${ampere(q.I)}` : 'Pushed the wrong way: the hill is higher, no current', on ? 'good' : 'bad'); hud.set('b', `Every ${fmt(VT(state.T) * Math.LN10 * 1e3)} mV more lets ten times the current pass: I = I_s·(e^(V/V_T) − 1), V_T = ${fmt(VT(state.T) * 1e3)} mV at ${fmt(state.T)} K.`);
      },
      rectifier(S, t) {
        const T = 0.08, id = `${state.Vp},${state.RL},${state.C},${state.full}`; if (id !== key) { key = id; R = rectifier({ Vp: state.Vp, f: 50, R: state.RL, C: state.C * 1e-6, full: state.full, T }); Q = [0]; for (let i = 1; i < R.t.length; i++) Q.push(Q[i - 1] + (R.vout[i] > R.vout[i - 1] || (state.C === 0 && R.vout[i] > 0) ? 1 : 0)); }
        const N = R.t.length, i = Math.min(N - 1, Math.floor(t / D * N)), vi = R.vin[i], vo = R.vout[i], V = state.Vp, c = S.c, src = state.full ? Math.abs(vi) - 1.4 : vi - 0.7, on = src > 0 && (state.C ? R.vout[i] >= R.vout[Math.max(0, i - 1)] && vo >= src - 1e-6 : true), pos = vi > 0, g = vo / V, u = (v) => clamp(0.5 + v / V / 2), q = Q[i] / N * 26, ql = t * 1.1 * Math.sqrt(1000 / state.RL) ** 0.7, xc = 1.9, xl = 4.2, zt = 1.9, zb = -1.7; c.begin();
        const o = u(vo), up = u(vi);
        if (state.full) {
          const L = [-3.3, 0.2], Tt = [-2, 1.3], Rr = [-0.7, 0.2], B = [-2, -0.9], a = -5; c.source([a, -1.6], [a, -0.6], '', { ac: true, swing: vi / V, u0: 0.5, u1: up }).wire([[a, -0.6], [a, 0.2], L], up).wire([[a, -1.6], [a, -2.4], [-0.3, -2.4], [-0.3, 0.2], Rr], 0.5).wire([Tt, [-2, zt], [xl, zt], [xl, 0.6]], o).wire([B, [-2, zb], [xl, zb], [xl, -0.6]], 0.5);
          c.diode(L, Tt, '', { open: on && pos ? 1 : 0, r: 0.24 }).diode(B, Rr, '', { open: on && pos ? 1 : 0, r: 0.24 }).diode(Rr, Tt, '', { open: on && !pos ? 1 : 0, r: 0.24 }).diode(B, L, '', { open: on && !pos ? 1 : 0, r: 0.24 });
          if (on) { const w = pos ? 1 : -1; c.flow([[a, -0.6], [a, 0.2], L], w * q).flow([[a, -1.6], [a, -2.4], [-0.3, -2.4], [-0.3, 0.2], Rr], -w * q); if (pos) c.flow([L, Tt], q).flow([B, Rr], q); else c.flow([Rr, Tt], q).flow([B, L], q); c.flow([Tt, [-2, zt], [xc, zt], [xc, 0.3]], q).flow([[xc, -0.3], [xc, zb], [-2, zb], B], q); }
        } else { const a = -4.8; c.source([a, -0.6], [a, 0.6], '', { ac: true, swing: vi / V, u0: 0.5, u1: up }).wire([[a, 0.6], [a, zt], [-2.4, zt]], up).diode([-2.4, zt], [-0.8, zt], on ? 'open' : 'shut', { open: on ? 1 : 0, u0: up, u1: o, r: 0.36 }).wire([[-0.8, zt], [xl, zt], [xl, 0.6]], o).wire([[a, -0.6], [a, zb], [xl, zb], [xl, -0.6]], 0.5); if (on) c.flow([[a, 0.6], [a, zt], [-2, zt]], q).flow([[-1.2, zt], [xc, zt], [xc, 0.3]], q).flow([[xc, -0.3], [xc, zb], [a, zb], [a, -0.6]], q); }
        if (state.C) c.wire([[xc, zt], [xc, 0.6]], o).wire([[xc, -0.6], [xc, zb]], 0.5).capacitor([xc, 0.6], [xc, -0.6], `${fmt(state.C)} µF`, { q: g, u0: o, u1: 0.5, w: 0.7, gap: 0.22, n: 10, side: -1 }).dot([xc, zt], o).dot([xc, zb], 0.5);
        c.lamp([xl, 0.6], [xl, -0.6], `${ohm(state.RL)}: ${fmt(vo, 2)} V`, { glow: g * g, u0: o, u1: 0.5 }); if (vo > 0.05 * V) c.flow([[xc, zt], [xl, zt], [xl, 0.4]], ql).flow([[xl, -0.4], [xl, zb], [xc, zb]], ql); c.end();
        const st = 8, x = R.t.filter((_, j) => j % st === 0).map((v) => v * 1e3), y = (a) => a.filter((_, j) => j % st === 0); plots.a.draw({ xlim: [0, 80], ylim: [-V * 1.08, V * 1.08], cursor: R.t[i] * 1e3, series: [{ x, y: y(R.vin), color: '--c-ref', width: 1.4, label: 'voltage (V) vs time (ms): source' }, { x, y: y(R.vout), color: '--c-E', label: 'lamp' }] });
        const last = R.vout.slice(-800), rip = Math.max(...last) - Math.min(...last), avg = last.reduce((a, b) => a + b, 0) / last.length; hud.set('a', `The lamp gets ${fmt(avg)} V on average, rising and falling by ${fmt(rip)} V`, rip < 0.2 * avg ? 'good' : 'bad'); hud.set('b', `${state.C ? `Ripple ≈ V/(f·R·C): ${state.full ? 'the bridge uses both halves, so the capacitor is refilled 100 times a second' : 'the capacitor is refilled 50 times a second'}.` : 'No capacitor: only bumps.'} Each open diode takes 0.7 V${state.full ? ', and two are in the way' : ''}. Slowed down ${fmt(D / T)} times.`);
      },
      zener(S, t) {
        const p = { Rs: state.Rs, Vz: state.Vz, RL: state.RLz }, q = zener({ ...p, Vs: state.Vs }), c = S.c, a = -4.6, z = 1.8, x1 = 0.4, x2 = 3.4, u = clamp(0.5 + state.Vs / 40), o = clamp(0.5 + q.Vout / 40), P = (i) => pace(i, 0.06) * t, open = clamp(q.Iz / 0.02) ** 0.5;
        c.begin().source([a, -0.6], [a, 0.6], `${fmt(state.Vs)} V`, { u0: 0.5, u1: u }).wire([[a, 0.6], [a, z], [-3, z]], u).resistor([-3, z], [-1.2, z], ohm(state.Rs), { heat: clamp(q.Is ** 2 * state.Rs / 0.6), u0: u, u1: o }).wire([[-1.2, z], [x2, z], [x2, 0.7]], o).wire([[x1, z], [x1, 0.6]], o).diode([x1, -0.6], [x1, 0.6], q.regulating ? `overflow ${ampere(q.Iz)}` : 'shut', { kind: 'zener', open, u0: 0.5, u1: o, r: 0.34, side: 1 }).lamp([x2, 0.7], [x2, -0.7], `${ohm(state.RLz)}: ${ampere(q.IL)}`, { glow: clamp(q.IL * q.Vout / 0.1) ** 0.5, u0: o, u1: 0.5 }).wire([[x1, -0.6], [x1, -z]], 0.5).wire([[x2, -0.7], [x2, -z], [a, -z], [a, -0.6]], 0.5).dot([x1, z], o).dot([x1, -z], 0.5).text(`${fmt(q.Vout)} V`, x1, z + 0.35, q.regulating ? '--c-v' : '--c-north');
        c.flow([[a, 0.6], [a, z], [-2.5, z]], P(q.Is)).flow([[-1.7, z], [x1, z]], P(q.Is)).flow([[x1, -z], [a, -z], [a, -0.6]], P(q.Is)).flow([[x1, z], [x2, z], [x2, 0.5]], P(q.IL)).flow([[x2, -0.5], [x2, -z], [x1, -z]], P(q.IL)); if (q.Iz > 0) c.flow([[x1, z], [x1, 0.4]], P(q.Iz)).flow([[x1, -0.4], [x1, -z]], P(q.Iz)); c.end();
        const x = samples(0, 20, 200); plots.a.draw({ xlim: [0, 20], cursor: state.Vs, series: [{ x, y: x.map((v) => zener({ ...p, Vs: v }).Vout), color: '--c-v', label: 'output (V) vs supply (V): with the Zener' }, { x, y: x.map((v) => v * state.RLz / (state.Rs + state.RLz)), color: '--c-ref', dash: [5, 4], label: 'without' }] });
        hud.set('a', q.regulating ? `Held at ${fmt(q.Vout)} V: ${ampere(q.Is)} arrive, the load takes ${ampere(q.IL)}, ${ampere(q.Iz)} run off` : `Below its mark of ${fmt(state.Vz)} V the Zener is shut and holds nothing`, q.regulating ? 'good' : 'bad'); hud.set('b', `R_s can bring at most (${fmt(state.Vs)} − ${fmt(state.Vz)}) V / ${ohm(state.Rs)} = ${ampere(Math.max(0, (state.Vs - state.Vz) / state.Rs))} at ${fmt(state.Vz)} V. A load that wants more pulls the voltage down.`);
      },
    };
    return C.run(draw, { iv: D, rectifier: D, zener: D }, { ambient: ['iv', 'zener'] });
  },
};
