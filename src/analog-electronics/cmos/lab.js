// CMOS: two switches that take turns, a chain of gates that cleans a dirty signal, a load that must be filled, the energy
// thrown away at every beat, and a memory that is a ball between two valleys.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createCircuit, createScope } from '../../lib/viz/circuit.js';
import { createColumns } from '../../physics/scene.js';
import { VTN, VTP, invOut, crowbar, threshold, margins, gateDelay, dynPower, latch } from './model.js';
import { TAU, createHill, hz, pace } from '../scene.js';

const D = 12, V0 = 3.3;

export default {
  id: 'cmos', title: 'CMOS logic', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { vin: 1, auto: true, r: 2, vdd: 3.3, noise: 400, W: 1, fan: 2, Cg: 2, Cw: 1, Cp: 100, fMHz: 100, alpha: 0.1, leak: 10, off: 1, Cn: 10 },
  cases: [
    { id: 'inverter', label: 'The inverter', idea: 'Two switches, one input. A high input opens the lower one and shuts the upper one, so the output is pulled down; a low input does the opposite. High in, low out.', plots: ['a', 'b'], set: {}, examples: [
      { id: 'mid', label: 'Input at V_DD/2: both on', controls: ['vin'], set: { auto: false, vin: 1.65 } },
      { id: 'skew', label: 'Equal-size PMOS: threshold drops', controls: ['r'], set: { r: 1 } },
    ] },
    { id: 'margins', label: 'Noise margins', idea: 'Every gate pushes its output hard to 0 or to the full voltage. So noise that comes in does not go out: after a few gates the signal is clean again.', plots: ['a'], set: {}, examples: [
      { id: 'loud', label: 'Big noise: still restored', controls: ['noise'], set: { noise: 900 } },
      { id: 'skew', label: 'Skewed gate: one margin shrinks', controls: ['r'], set: { r: 0.6 } },
    ] },
    { id: 'delay', label: 'Gate delay', idea: 'The next gates are small buckets of charge, and the driver must fill them all. More buckets, or a thinner pipe, and the signal arrives later.', plots: ['a'], set: {}, examples: [
      { id: 'fanout', label: 'Fan-out 8: 3.4× slower', controls: ['fan'], set: { fan: 8 } },
      { id: 'wide', label: 'Wider driver', controls: ['W'], set: { W: 4, fan: 8 } },
    ] },
    { id: 'power', label: 'Power', idea: 'At every beat the load is filled from the supply and then emptied to ground. That charge is lost as heat. Halve the voltage, and a quarter of the power is enough.', plots: ['a'], set: {}, examples: [
      { id: 'lowv', label: '1.2 V: power ÷ 7.6', controls: ['vdd'], set: { vdd: 1.2 } },
      { id: 'leaky', label: 'Leakage dominates when idle', controls: ['alpha'], set: { alpha: 0.001, leak: 200 } },
    ] },
    { id: 'latch', label: 'Memory: the latch', idea: 'Two inverters in a ring hold each other in place. It is like a ball between two valleys: the smallest push decides the side, and there it stays. That is one bit of memory.', plots: ['a'], set: {}, examples: [
      { id: 'tiny', label: '1 µV push: slow decision', controls: ['off'], set: { off: 0.001 } },
      { id: 'neg', label: 'Push the other way', controls: ['off'], set: { off: -1 } },
    ] },
  ],
  controls: [
    { title: 'Inverter', show: (s) => s.case === 'inverter', items: [{ id: 'auto', label: 'Sweep the input', type: 'check' }, { id: 'vin', label: 'Input', unit: 'V', min: 0, max: 3.3, step: 0.01, show: (s) => !s.auto }, { id: 'r', label: 'PMOS / NMOS width', unit: '', min: 0.5, max: 4, step: 0.05 }] },
    { title: 'Noise', show: (s) => s.case === 'margins', items: [{ id: 'noise', label: 'Noise on the input', unit: 'mV', min: 0, max: 1500, step: 10 }, { id: 'r', label: 'PMOS / NMOS width', unit: '', min: 0.5, max: 4, step: 0.05 }] },
    { title: 'Load', show: (s) => s.case === 'delay', items: [
      { id: 'fan', label: 'Fan-out (gates driven)', unit: '', min: 1, max: 12, step: 1 }, { id: 'W', label: 'Driver width', unit: '×', min: 0.5, max: 8, step: 0.1 }, { id: 'Cg', label: 'Gate capacitance', unit: 'fF', min: 0.5, max: 10, step: 0.1 }, { id: 'Cw', label: 'Wire capacitance', unit: 'fF', min: 0, max: 20, step: 0.1 }, { id: 'vdd', label: 'V_DD', unit: 'V', min: 1, max: 5, step: 0.05 },
    ] },
    { title: 'Chip', show: (s) => s.case === 'power', items: [
      { id: 'vdd', label: 'V_DD', unit: 'V', min: 0.8, max: 5, step: 0.05 }, { id: 'fMHz', label: 'Clock', unit: 'MHz', min: 1, max: 3000, log: true }, { id: 'Cp', label: 'Switched capacitance', unit: 'pF', min: 1, max: 1000, log: true }, { id: 'alpha', label: 'Activity α', unit: '', min: 0.001, max: 1, log: true }, { id: 'leak', label: 'Leakage', unit: 'µA', min: 0, max: 1000, step: 1 },
    ] },
    { title: 'Latch', show: (s) => s.case === 'latch', items: [{ id: 'off', label: 'Initial imbalance', unit: 'mV', min: -10, max: 10, step: 0.001 }, { id: 'Cn', label: 'Node capacitance', unit: 'fF', min: 1, max: 50, step: 0.5 }, { id: 'r', label: 'PMOS / NMOS width', unit: '', min: 0.5, max: 4, step: 0.05 }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), memo = {}, once = (id, key, f) => (memo[id]?.key === key ? memo[id] : (memo[id] = { key, ...f() }));
    C.on('inverter margins delay power latch', (g) => ({ c: createCircuit(k, { parent: g }), cols: createColumns(k, { parent: g }), s: [0, 1, 2, 3].map((i) => createScope(k, { parent: g, id: `cs${i}` })), hill: createHill(k, { parent: g }) }));
    const tidy = (S) => { S.cols.show(false); S.s.forEach((s) => s.show(false)); S.hill.show(false); };
    // the two transistors on top of each other, with the input on the left and the output on the right; returns the output
    const pair = (c, x, up, dn, ui, uo, name) => { const p = c.mos([x, 1], '', { p: true, on: up, r: 0.52 }), n = c.mos([x, -1], '', { on: dn, r: 0.52 }), X = p.D[0]; c.supply([X, 2.1], name).wire([[X, 2.1], p.S], 1).wire([p.D, n.D], uo).wire([n.S, [X, -2.1]], 0).ground([X, -2.1]).wire([p.G, [x - 1, 1], [x - 1, -1], n.G], ui).wire([[x - 1.8, 0], [x - 1, 0]], ui).dot([x - 1, 0], ui).dot([X, 0], uo); return X; };
    const draw = {
      inverter(S, t) {
        tidy(S); const r = state.r, v = state.auto ? V0 * (0.5 - 0.5 * Math.cos(TAU * t / D)) : state.vin, o = invOut(v, r), I = crowbar(v, r), up = clamp((V0 - v - VTP) / 1.2), dn = clamp((v - VTN) / 1.2), c = S.c; c.begin(); const X = pair(c, -0.6, up, dn, v / V0, o / V0, '3.3 V'); c.wire([[X, 0], [1.6, 0]], o / V0).text(up > 0 ? 'open' : 'shut', 0.15, 1, up > 0 ? '--c-v' : '--c-north', 0).text(dn > 0 ? 'open' : 'shut', 0.15, -1, dn > 0 ? '--c-v' : '--c-north', 0).text('in', -2.6, 0.3).text('out', 1.3, 0.3); const q = state.auto ? 2.2 * samples(0, clamp(t / D), 60).reduce((s, x) => s + crowbar(V0 * (0.5 - 0.5 * Math.cos(TAU * x)), r) / 1e-4, 0) * clamp(t / D) * D / 60 * 0.4 : pace(I, 3e-4) * t; if (I > 1e-7) c.flow([[X, 2.1], [X, -2.1]], q); c.end();
        S.cols.set(-4.6, -1.9, 3.8, V0, [['input', v, '--c-B']], 'V'); const x = samples(0, V0, 200); plots.a.draw({ xlim: [0, V0], ylim: [0, 3.5], cursor: v, series: [{ x, y: x.map((a) => invOut(a, r)), color: '--c-v', label: 'output (V) vs input (V)' }] }); plots.b.draw({ xlim: [0, V0], cursor: v, series: [{ x, y: x.map((a) => crowbar(a, r) * 1e6), color: '--c-E', label: 'current straight to ground (µA) vs input (V)' }] });
        S.s[0].set(3.9, 0, 3.4, 3.8, [[samples(0, 1, 120).map((a) => 0.95 * (2 * invOut(state.auto ? V0 * (0.5 - 0.5 * Math.cos(TAU * (t / D - 0.6 * (1 - a)))) : v, r) / V0 - 1)), '--c-v'], [samples(0, 1, 120).map((a) => 0.95 * (state.auto ? -Math.cos(TAU * (t / D - 0.6 * (1 - a))) : 2 * v / V0 - 1)), '--c-B']], { title: `output ${fmt(o, 2)} V`, now: 1 });
        const Vm = threshold(r); hud.set('a', I > 1e-6 ? `Both are open: ${fmt(I * 1e6)} µA run straight from supply to ground` : v < Vm ? 'Low in: only the upper switch is open, the output is high' : 'High in: only the lower switch is open, the output is low', I > 1e-6 ? 'bad' : 'good'); hud.set('b', `It tips over at ${fmt(Vm)} V. At rest one switch is always shut, so no current flows. A PMOS ${fmt(r)} times as wide makes up for its slower charges${r === 2 ? ': the middle' : ''}.`);
      },
      margins(S, t) {
        tidy(S); const r = state.r, N = state.noise * 1e-3, m = once('m', `${r}`, () => margins(r)), tab = once('tab', `${r}`, () => ({ y: samples(-2, 5.3, 700).map((v) => invOut(clamp(v, 0, V0), r)) })).y, inv = (v) => tab[Math.round(clamp((v + 2) / 7.3) * 699)], n = (x) => N * (0.55 * Math.sin(23 * x + 1) + 0.45 * Math.sin(41.3 * x)), s0 = (x) => (Math.sin(TAU * x / 4) > 0 ? V0 : 0) + n(x), T = 6, X = samples(0, 1, 260).map((u) => s0(t + 20 - T * (1 - u))), A = X.map(inv), B = A.map(inv), sc = (y) => y.map((v) => 0.62 * (2 * v / V0 - 1)), c = S.c, now = [X, A, B].map((y) => clamp(y.at(-1) / V0)); c.begin();
        c.wire([[-3.6, 0], [-2.6, 0]], now[0]).wire([[-1.6, 0], [-1.4, 0]], now[1]).wire([[1.4, 0], [1.7, 0]], now[1]); c.gate([-2.1, 0], 1, now[1], 0.42); c.gate([2.15, 0], 1, now[2], 0.42); c.wire([[2.75, 0], [3.1, 0]], now[2]).end();
        S.s[0].set(-4.9, 0, 2.9, 3.2, [[sc(X), '--c-north']], { title: 'dirty signal', now: 1 }); S.s[1].set(0, 0, 2.7, 3.2, [[sc(A), '--c-B']], { title: 'after one gate', now: 1 }); S.s[2].set(4.5, 0, 2.7, 3.2, [[sc(B), '--c-v']], { title: 'after two gates', now: 1 });
        const x = samples(0, V0, 200), ok = N <= Math.min(m.NML + m.VOL, V0 - m.VIH); plots.a.draw({ xlim: [0, V0], ylim: [0, 3.5], series: [{ x, y: x.map((v) => invOut(v, r)), color: '--c-v', label: 'output (V) vs input (V)' }], markers: [{ x: m.VIL, y: m.VOH, color: '--c-B', r: 5 }, { x: m.VIH, y: m.VOL, color: '--c-I', r: 5 }] });
        hud.set('a', ok ? `${fmt(state.noise)} mV of noise at the input, and none left after two gates` : `${fmt(state.noise)} mV of noise is more than the safe margin: watch the edges`, ok ? 'good' : 'bad'); hud.set('b', `Below ${fmt(m.VIL)} V counts as low, above ${fmt(m.VIH)} V as high (the two dots). Room for noise: ${fmt(m.NML)} V on a low, ${fmt(m.NMH)} V on a high.`);
      },
      delay(S, t) {
        tidy(S); const n = state.fan, CL = (n * state.Cg + state.Cw) * 1e-15, q = gateDelay(state.vdd, state.W, CL), tau = q.Ron * CL, ps = 80, half = D / 2, x = t % half, hi = t < half, T = x / half * ps * 1e-12, f = Math.exp(-T / tau), v = hi ? 1 - f : f, c = S.c, w = clamp(0.05 + 0.03 * state.W, 0.05, 0.24); c.begin();
        const ui = hi ? 0 : 1; c.wire([[-5.6, 0], [-4.7, 0]], ui); c.gate([-4, 0], 1, v, 0.45 + 0.06 * state.W); c.wire([[-3.2, 0], [-1.2, 0]], v, w).text(`driver × ${fmt(state.W)}`, -4, 1.2 + 0.05 * state.W); const H = 4.4, sp = Math.min(1.1, H / n), z = (i) => (i - (n - 1) / 2) * sp, L = clamp(0.35 + 0.12 * state.Cg, 0.4, 1.4), h = Math.min(0.4, sp * 0.4); if (n > 1) c.wire([[-1.2, z(0)], [-1.2, z(n - 1)]], v, 0.05);
        const sh = (hi ? 1 : -1) * 6 * (1 - f) * Math.min(3, CL / 5e-15); c.flow([[-3.2, 0], [-1.2, 0]], sh); for (let i = 0; i < n; i++) { c.wire([[-1.2, z(i)], [-0.4, z(i)]], v, 0.05).flow([[-1.2, z(i)], [-0.4, z(i)]], sh / n, { r: 0.06 }); c.block([-0.4 + L / 2, 0.1, z(i)], L, 0.3, 2 * h, '--c-ref'); if (v > 0.01) c.block([-0.4 + L * v / 2, -0.1, z(i)], L * v, 0.3, 1.7 * h, c.volt(v)); c.gate([0.4 + L, z(i)], 1, v > 0.5 ? 0 : 1, h * 0.8); } c.end();
        const Y = samples(0, 1, 200).map((u) => { const a = u * x / half * ps * 1e-12; return 0.9 * (2 * (hi ? 1 - Math.exp(-a / tau) : Math.exp(-a / tau)) - 1); }); S.s[0].set(4.6, 0, 3.2, 3.2, [[Y, '--c-v', 199 * half / Math.max(x, 0.05)], [[0, 0], '--c-ref', 1]], { title: `load ${fmt(100 * v, 2)} % full` });
        const l = samples(1, 12, 12); plots.a.draw({ xlim: [1, 12], cursor: n, series: [{ x: l, y: l.map((a) => gateDelay(state.vdd, state.W, (a * state.Cg + state.Cw) * 1e-15).tp * 1e12), color: '--c-E', label: 'delay (ps) vs gates driven' }] });
        hud.set('a', `${fmt(q.tp * 1e12)} ps until the load is half full and the next gates notice`, q.tp < 1.2e-11 ? 'good' : 'bad'); hud.set('b', `t = 0.69·R·C, with R = ${fmt(q.Ron / 1e3)} kΩ in the driver and C = ${n} × ${fmt(state.Cg)} + ${fmt(state.Cw)} = ${fmt(CL * 1e15)} fF. Slowed down 75 thousand million times.`);
      },
      power(S, t) {
        tidy(S); const { vdd, alpha, leak } = state, p = dynPower({ alpha, C: state.Cp * 1e-12, vdd, f: state.fMHz * 1e6, Ileak: leak * 1e-6 }), per = 3, x = (t % per) / per, up = x < 0.5, y = clamp((up ? x : x - 0.5) / 0.3), e = 1 - (1 - y) ** 3, v = up ? e : 1 - e, s = vdd / 5, c = S.c, tot = p.dyn + p.leak, heat = clamp((Math.log10(Math.max(tot, 1e-6)) + 4) / 4); c.begin(); const X = pair(c, -3.4, up ? 1 : 0, up ? 0 : 1, up ? 0 : 1, v, `${fmt(vdd)} V`), n = 1 + Math.round(9 * s);
        c.wire([[X, 0], [-0.8, 0], [-0.8, -0.5]], v).capacitor([-0.8, -0.5], [-0.8, -1.7], 'load', { q: v * clamp(0.2 + s), u0: v, u1: 0, n: 10, w: 0.6, gap: 0.2 }).ground([-0.8, -1.7]); for (let i = 0; i < n; i++) { const u = clamp((y * 1.25 - i / n * 0.25) / 1) ** 0.8, P = up ? [[X, 2.1], [X, 0], [-0.8, 0], [-0.8, -0.7]] : [[-0.8, -0.7], [-0.8, 0], [X, 0], [X, -2.1]], L = P.slice(1).map((b, j) => Math.hypot(b[0] - P[j][0], b[1] - P[j][1])), A = L.reduce((a, b) => a + b, 0); let d = clamp(u - i * 0.035) * A, j = 0; while (j < 2 && d > L[j]) d -= L[j++]; const f = Math.min(1, d / L[j]); if (y > 0 && y < 1) c.ball([P[j][0] + f * (P[j + 1][0] - P[j][0]), -0.15, P[j][1] + f * (P[j + 1][1] - P[j][1])], 0.095, '--c-E'); }
        c.halo([X, -0.3, up ? 1 : -1], 0.5 + 1.5 * heat * (1 - y), '--c-north'); c.text(up ? 'filling from the supply' : 'emptying to ground', -0.4, 0.55, up ? '--c-north' : '--c-B', 0).end(); const u = tot >= 1 ? ['W', 1] : tot >= 1e-3 ? ['mW', 1e3] : ['µW', 1e6]; S.cols.set(2.4, -1.9, 3.6, tot * u[1], [['switching', p.dyn * u[1], '--c-E'], ['leaking', p.leak * u[1], '--c-I'], ['total', tot * u[1], '--c-north']], u[0], 1.3);
        const l = samples(0.8, 5, 120); plots.a.draw({ xlim: [0.8, 5], cursor: vdd, series: [{ x: l, y: l.map((a) => 1e3 * dynPower({ alpha, C: state.Cp * 1e-12, vdd: a, f: state.fMHz * 1e6 }).dyn), color: '--c-E', label: 'power (mW) vs supply voltage (V): switching' }, { x: l, y: l.map((a) => a * leak * 1e-3), color: '--c-I', label: 'leaking' }] });
        hud.set('a', p.leak > p.dyn ? `${fmt(tot * u[1])} ${u[0]}, most of it leaking away while nothing happens` : `${fmt(tot * u[1])} ${u[0]}, almost all of it from switching`, p.leak > p.dyn ? 'bad' : 'good'); hud.set('b', `P = α·C·V²·f = ${fmt(alpha)} × ${fmt(state.Cp)} pF × (${fmt(vdd)} V)² × ${hz(state.fMHz * 1e6)} = ${fmt(p.dyn * u[1])} ${u[0]}, plus leakage ${fmt(leak)} µA × ${fmt(vdd)} V. One beat is shown very slowly.`);
      },
      latch(S, t) {
        tidy(S); const q = once('latch', `${state.off},${state.Cn},${state.r}`, () => { const a = { r: state.r, C: state.Cn * 1e-15 }; let l = latch(state.off * 1e-3, { ...a, dt: 2e-12 * state.Cn / 10, n: 3000 }); const res = l.res; if (Number.isFinite(res)) l = latch(state.off * 1e-3, { ...a, dt: res * 1.35 / 3000, n: 3000 }); return { l, res }; }), { l, res } = q, N = l.ta.length, i = Math.min(N - 1, Math.floor(clamp(t / (D - 1.5)) * N)), a = l.ta[i], b = l.tb[i], c = S.c, y = clamp((a - b) / V0, -1, 1), z = (x) => -2 + 2.1 * (1 - Math.min(1.35, Math.abs(x)) ** 2) ** 2; c.begin();
        const ua = a / V0, ub = b / V0, g1 = c.gate([-3.6, 0.9], 1, ub, 0.5), g2 = c.gate([-3.6, -0.9], -1, ua, 0.5); c.wire([g1.out, [-2, 0.9], [-2, -0.9], g2.in], ub).wire([g2.out, [-5.2, -0.9], [-5.2, 0.9], g1.in], ua).text(`A: ${fmt(a, 3)} V`, -5.2, 1.3).text(`B: ${fmt(b, 3)} V`, -2, 1.3).flow([g1.out, [-2, 0.9], [-2, -0.9], g2.in], 0.8 * t).flow([g2.out, [-5.2, -0.9], [-5.2, 0.9], g1.in], 0.8 * t);
        const cx = 2.8, w = 2.1; S.hill.set((x) => z((x - cx) / w), cx - w * 1.33, cx + w * 1.33, -2.6); c.ball([cx + w * y, -0.35, z(y) + 0.22], 0.22, '--accent'); c.text('A low: stores 0', cx - w, -2.85).text('A high: stores 1', cx + w, -2.85).text('undecided', cx, 0.75).end(); const st = 15, T = l.dt * 1e12, x = l.ta.filter((_, j) => j % st === 0).map((_, j) => j * st * T), cut = (s) => s.filter((_, j) => j % st === 0);
        plots.a.draw({ xlim: [0, x.at(-1)], ylim: [0, 3.5], cursor: i * T, series: [{ x, y: cut(l.ta), color: '--c-B', label: 'voltage (V) vs time (ps): A' }, { x, y: cut(l.tb), color: '--c-I', label: 'B' }] });
        hud.set('a', Number.isFinite(res) ? `Pushed by ${fmt(Math.abs(state.off) * 1e3)} µV: it takes ${fmt(res * 1e12)} ps to decide for ${state.off > 0 ? 1 : 0}` : 'No push at all: it stays on the hilltop, undecided', Number.isFinite(res) ? 'good' : 'bad'); hud.set('b', `The imbalance grows by the same factor in every picosecond. So a push 1000 times smaller does not take 1000 times longer, only a fixed time more. Both start at ${fmt(l.Vm)} V; time is slowed down.`);
      },
    };
    return C.run(draw, Object.fromEntries(['inverter', 'margins', 'delay', 'power', 'latch'].map((c) => [c, D])), { ambient: ['margins', 'power'] });
  },
};
