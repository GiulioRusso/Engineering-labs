// Transistors: a small push that steers a large flow (bipolar), a gate that draws a channel of electrons under itself
// (MOSFET, cut open, and as a surface), how hard each reacts to a nudge, the point of rest and how warmth moves it,
// small signals against the true curve, and a mirror that copies a current.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createCircuit, createScope } from '../../lib/viz/circuit.js';
import { createSurface } from '../../lib/viz/surface.js';
import { createColumns, createCut } from '../../physics/scene.js';
import { VT, KN, VTH, VA, bjtIc, mosId, mosRegion, gmBjt, gmMos, solveBias, smallSignal, mirror } from './model.js';
import { TAU, ampere, ohm, pace, recent } from '../scene.js';

const D = 12, SX = (v) => -3 + 6 * v / 5, SY = (v) => -2.4 + 4.8 * v / 4, SZ = 0.25, F0 = -1.6; // the surface: V_DS along x, V_GS along y, current up

export default {
  id: 'transistors', title: 'Transistors', size: 6, plain: true, cam: 'flat', cameras: { ...KITCAMS, surf: { pos: [9, -13, 8.5], target: [0, 0, 0] } }, duration: D,
  defaults: { vbe: 0.66, vce: 5, vgs: 2.5, vds: 3, vth: 1, I: 1, Vcc: 12, Rc: 4700, Re: 1000, Vb: 2, dT: 0, Ic0: 1, amp: 5, dev: 'bjt', Vm: 2.5, dv: 0, beta: 150 },
  cases: [
    { id: 'bjt', label: 'BJT: exponential control', idea: 'A trickle into the base opens the way for a flood from the collector. The base voltage decides: 60 mV more, and ten times the current flows.', plots: ['a', 'b'], set: {}, examples: [
      { id: 'decade', label: '+60 mV: ten times the current', controls: ['vbe'], set: { vbe: 0.72 } },
      { id: 'sat', label: 'Saturation: V_CE too small', controls: ['vce'], set: { vce: 0.1 } },
    ] },
    { id: 'mosfet', label: 'MOSFET: three regions', idea: 'Cut a MOSFET open. A voltage on the gate pulls electrons up under it, and they form a channel from source to drain. No gate voltage, no channel, no current.', plots: ['a'], set: {}, examples: [
      { id: 'cutoff', label: 'Below threshold: off', controls: ['vgs'], set: { vgs: 0.8 } },
      { id: 'triode', label: 'Small V_DS: a resistor', controls: ['vds'], set: { vds: 0.4 } },
      { id: 'sat', label: 'Large V_DS: a current source', controls: ['vds'], set: { vds: 4 } },
    ] },
    { id: 'surface', label: 'MOSFET in 3D', idea: 'Both voltages at once: the gate voltage along one side, the drain voltage along the other, and the height is the current. Up a slope first, then a flat roof: there the drain voltage no longer matters.', cam: 'surf', plots: [], set: {}, examples: [
      { id: 'edge', label: 'On the region boundary', controls: ['vds'], set: { vgs: 3, vds: 2 } },
    ] },
    { id: 'gm', label: 'Transconductance', idea: 'Give both transistors the same tiny nudge at the input. The one whose current jumps more is the better amplifier: at the same current that is always the bipolar one.', plots: ['a'], set: {}, examples: [
      { id: 'low', label: '10 µA: the two are close', controls: ['I'], set: { I: 0.01 } },
      { id: 'high', label: '20 mA: the BJT wins by far', controls: ['I'], set: { I: 20 } },
    ] },
    { id: 'bias', label: 'Bias point', idea: 'An amplifier needs a point of rest in the middle, so that it can move both ways. Warmth pushes the current up; the resistor under the transistor pushes it back.', plots: ['a'], set: {}, examples: [
      { id: 'hot', label: '+50 K: stable thanks to R_E', controls: ['dT'], set: { dT: 50 } },
      { id: 'nore', label: 'No R_E: runaway', controls: ['dT'], set: { Re: 0, Vb: 0.62, dT: 20 } },
      { id: 'sat', label: 'Too much R_C: saturated', controls: ['Rc'], set: { Rc: 12000 } },
    ] },
    { id: 'small', label: 'Small signal', idea: 'Wiggle the input only a little and the curve looks straight: the output is a faithful, larger copy. Wiggle too much and the curve bends the copy.', plots: ['a'], set: {}, examples: [
      { id: 'tiny', label: '1 mV: perfectly linear', controls: ['amp'], set: { amp: 1 } },
      { id: 'big', label: '40 mV: badly distorted', controls: ['amp'], set: { amp: 40 } },
      { id: 'mos', label: 'MOSFET: linear for longer', controls: ['amp'], set: { dev: 'mos', amp: 200 } },
    ] },
    { id: 'mirror', label: 'Current mirror', idea: 'The left transistor finds the base voltage that fits its current. The right one gets the same voltage, so it carries the same current: a copy, without touching the original.', plots: ['a'], set: {}, examples: [
      { id: 'mismatch', label: '5 mV mismatch: 20% error', controls: ['dv'], set: { dv: 5 } },
      { id: 'lowbeta', label: 'Low β: base currents steal', controls: ['beta'], set: { beta: 20 } },
    ] },
  ],
  controls: [
    { title: 'BJT', show: (s) => s.case === 'bjt', items: [
      { id: 'vbe', label: 'V_BE', unit: 'V', min: 0.5, max: 0.78, step: 0.002 }, { id: 'vce', label: 'V_CE', unit: 'V', min: 0, max: 12, step: 0.05 },
    ] },
    { title: 'MOSFET', show: (s) => s.case === 'mosfet' || s.case === 'surface', items: [
      { id: 'vgs', label: 'V_GS', unit: 'V', min: 0, max: 4, step: 0.02 }, { id: 'vds', label: 'V_DS', unit: 'V', min: 0, max: 5, step: 0.02 }, { id: 'vth', label: 'Threshold V_th', unit: 'V', min: 0.3, max: 2, step: 0.05 },
    ] },
    { title: 'Bias current', show: (s) => s.case === 'gm', items: [{ id: 'I', label: 'Current', unit: 'mA', min: 0.001, max: 40, log: true }] },
    { title: 'Circuit', show: (s) => s.case === 'bias', items: [
      { id: 'Vb', label: 'Base voltage', unit: 'V', min: 0.5, max: 5, step: 0.01 }, { id: 'Rc', label: 'R_C', unit: 'Ω', min: 500, max: 20000, log: true }, { id: 'Re', label: 'R_E', unit: 'Ω', min: 0, max: 3000, step: 50 }, { id: 'Vcc', label: 'V_CC', unit: 'V', min: 5, max: 20, step: 0.5 }, { id: 'dT', label: 'Warming', unit: 'K', min: -40, max: 100, step: 1 },
    ] },
    { title: 'Signal', show: (s) => s.case === 'small', items: [
      { id: 'dev', label: 'Device', type: 'segmented', options: [['bjt', 'BJT'], ['mos', 'MOSFET']] }, { id: 'Ic0', label: 'Bias current', unit: 'mA', min: 0.1, max: 5, step: 0.05 }, { id: 'amp', label: 'Input amplitude', unit: 'mV', min: 0.5, max: 400, log: true },
    ] },
    { title: 'Mirror', show: (s) => s.case === 'mirror', items: [
      { id: 'Vm', label: 'Output voltage', unit: 'V', min: 0, max: 5, step: 0.02 }, { id: 'dv', label: 'V_BE mismatch', unit: 'mV', min: -20, max: 20, step: 0.1 }, { id: 'beta', label: 'β', unit: '', min: 10, max: 400, step: 1 },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots, scene } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(); let sk = '';
    const surf = createSurface(scene, { nx: 90, ny: 90, x: [-3, 3], y: [-2.4, 2.4], opacity: 0.92 }); surf.mesh.position.z = F0;
    C.on('bjt gm bias small mirror', (g) => ({ c: createCircuit(k, { parent: g }), cols: createColumns(k, { parent: g }), s: [0, 1].map((i) => createScope(k, { parent: g, id: `ts${i}` })) }));
    C.on('mosfet', (g) => ({ c: createCircuit(k, { parent: g }), body: createCut(k, { parent: g, color: '--c-F', d: 0.8, y: 0.2 }), n1: createCut(k, { parent: g, color: '--c-B', d: 0.7, y: 0.05 }), n2: createCut(k, { parent: g, color: '--c-B', d: 0.7, y: 0.05 }), ch: createCut(k, { parent: g, color: '--c-B', d: 0.6, y: -0.05 }), ox: createCut(k, { parent: g, color: '--c-ref', d: 0.7, y: 0.1 }), gate: createCut(k, { parent: g, color: '--c-I', d: 0.8, y: 0.05, metal: 0.5 }) }));
    C.on('surface', (g) => ({ edge: k.curve({ parent: g, max: 200, width: 4, color: '--c-I' }), dot: k.ball({ parent: g, r: 0.15, color: '--accent' }), pole: k.rod({ parent: g, r: 0.025, color: '--ink-dim' }), path: k.curve({ parent: g, max: 200, width: 4, color: '--ink' }) }));
    const tidy = (S) => { S.cols.show(false); S.s.forEach((s) => s.show(false)); };
    const draw = {
      bjt(S, t) {
        tidy(S); const { vbe, vce } = state, I = bjtIc(vbe, vce), Ib = I / 150 * (vce < 0.2 ? 5 : 1), c = S.c, x = -1.2, r = 0.85, a = -4.4, b = 2.2, z = 1.9, P = pace(I, 8e-3), sm = { r: 0.05, sp: 0.55 }; c.begin(); const q = c.npn([x, 0], '', { on: clamp(P / 2.6), r }), ub = 0.55, uc = clamp(0.5 + vce / 24);
        c.wire([[a, 0.5], [a, 0.9], [-3, 0.9], [-3, 0], q.B], ub).source([a, -0.7], [a, 0.5], `${fmt(vbe)} V`, { u0: 0.5, u1: ub }).wire([[a, -0.7], [a, -z], [b, -z], [b, -0.6]], 0.5).wire([q.E, [q.E[0], -z]], 0.5).wire([q.C, [q.C[0], z], [b, z], [b, 0.6]], uc).source([b, -0.6], [b, 0.6], `${fmt(vce)} V`, { side: 1, u0: 0.5, u1: uc }).dot([q.E[0], -z], 0.5);
        c.flow([[b, 0.6], [b, z], [q.C[0], z], q.C], P * t).flow([q.E, [q.E[0], -z], [b, -z], [b, -0.6]], P * t).flow([q.C, [x - 0.1, 0.25], [x - 0.1, -0.25], q.E], P * t, { sp: 0.36 }).flow([[a, 0.5], [a, 0.9], [-3, 0.9], [-3, 0], q.B, [x - 0.26, 0]], P * 0.3 * t, sm).text('base', q.B[0] - 0.45, 0.28).text('collector', q.C[0] + 0.15, 1.35, '', 0).text('emitter', q.E[0] + 0.15, -1.35, '', 0).text(`${ampere(I)} →`, 1, z + 0.35, '--c-E').text(`${ampere(Ib)}`, -3.6, 1.25, '--c-E').end();
        const v = samples(0.5, 0.78, 250), top = Math.min(20, Math.max(1, bjtIc(0.78, vce) * 1e3)); plots.a.draw({ xlim: [0.5, 0.78], ylim: [0, top], cursor: vbe, series: [{ x: v, y: v.map((x) => Math.min(top * 1.1, bjtIc(x, vce) * 1e3)), color: '--c-E', label: 'collector current (mA) vs base voltage (V)' }] });
        const w = samples(0, 12, 200); plots.b.draw({ xlim: [0, 12], cursor: vce, series: [{ x: w, y: w.map((x) => bjtIc(vbe, x) * 1e3), color: '--c-E', label: 'collector current (mA) vs collector voltage (V)' }] });
        hud.set('a', vce < 0.2 ? `Collector voltage too low (${fmt(vce)} V): saturated, the flood dries up` : `Base ${fmt(vbe)} V: ${ampere(I)} flow, for ${ampere(Ib)} into the base`, vce < 0.2 ? 'bad' : 'good'); hud.set('b', `I_C = I_S·e^(V_BE/V_T): each ${fmt(VT * Math.LN10 * 1e3)} mV more multiplies it by ten. The collector voltage hardly matters once it is above 0.2 V.`);
      },
      mosfet(S, t) {
        const { vgs, vds, vth } = state, p = { vth }, I = mosId(vgs, vds, p), reg = mosRegion(vgs, vds, vth), ov = vgs - vth, c = S.c, x0 = -1.7, x1 = 1.7, top = 0, L = x1 - x0, h = 0.34, sat = vds >= ov, vd = Math.min(vds, Math.max(ov, 0)), Lx = sat && ov > 0 ? L * (0.97 - 0.12 * clamp((vds - ov) / 4)) : L;
        S.body.cut([[-4.2, -2.3], [4.2, -2.3], [4.2, top], [-4.2, top]]); S.body.fade(0.55); const well = (a, b) => [[a, top], [b, top], [b, -0.65], [b - 0.2, -0.9], [a + 0.2, -0.9], [a, -0.65]]; S.n1.cut(well(-3.7, x0 + 0.05)); S.n2.cut(well(x1 - 0.05, 3.7)); S.ox.cut([[x0 - 0.1, 0.02], [x1 + 0.1, 0.02], [x1 + 0.1, 0.17], [x0 - 0.1, 0.17]]); S.gate.cut([[x0 - 0.05, 0.18], [x1 + 0.05, 0.18], [x1 + 0.05, 0.55], [x0 - 0.05, 0.55]]);
        // depth of the channel: what is left of the gate voltage at each place, along a square-root profile
        const k2 = ov > 0 && vd > 0 ? (2 * ov * vd - vd * vd) / Lx : 0, dep = (x) => (ov <= 0 ? 0 : h * Math.sqrt(Math.max(0, ov * ov - k2 * Math.min(Lx, x))) / 2); if (ov > 0) { const X = samples(0, Lx, 40); S.ch.cut([...X.map((x) => [x0 + x, 0]), ...X.reverse().map((x) => [x0 + x, -0.03 - dep(x)])]); } else S.ch.show(false);
        c.begin(); const nG = Math.round(clamp(ov / 3) * 26); for (let i = 0; i < nG; i++) { const x = (i + 0.5) / nG * Lx, d = dep(x); c.ball([x0 + x, -0.4, -0.05 - d * (0.25 + 0.6 * ((i * 7) % 5) / 5)], 0.055, '--c-E'); }
        for (let i = 0; i < Math.round(clamp(vgs / 4) * 14); i++) c.text('+', x0 + 0.1 + i * 0.245, 0.36, 'white'); for (let i = 0; i < 14; i++) for (const s of [-1, 1]) c.ball([s * 2.7 + ((i % 7) - 3) * 0.25, -0.4, -0.28 - 0.3 * Math.floor(i / 7)], 0.055, '--c-E');
        const v = pace(I, 8e-3) * t, wire = [[-2.7, 0.05], [-2.7, 1.5]], w2 = [[2.7, 1.5], [2.7, 0.05]], u = clamp(0.5 + vds / 10); c.wire(wire, 0.5).wire(w2, u).wire([[0, 0.55], [0, 1.5]], clamp(0.5 + vgs / 10)); if (I > 0) c.flow([[-2.7, 1.5], [-2.7, -0.15], [x0 + 0.1, -0.09], [x0 + Lx, -0.06], [2.7, -0.15], [2.7, 1.5]], v, { sp: 0.42, r: 0.075 });
        c.text('source, 0 V', -2.7, 1.75).text(`gate, ${fmt(vgs)} V`, 0, 1.75, '--c-I').text(`drain, ${fmt(vds)} V`, 2.7, 1.75, '--c-north').text('p silicon: no free electrons', 0, -1.7, 'white').text('n', -3.3, -0.75, 'white').text('n', 3.3, -0.75, 'white'); if (I > 0) c.text('electrons →', 0, -0.75, '--c-E'); c.end();
        const x = samples(0, 5, 200), M = 1.05e3 * mosId(4, 5, p); plots.a.draw({ xlim: [0, 5], ylim: [0, M], cursor: vds, series: [{ x, y: x.map((q) => mosId(vgs, q, p) * 1e3), color: '--c-E', label: 'current (mA) vs drain voltage (V): this gate voltage' }, { x, y: x.map((q) => mosId(Math.min(4, vgs + 0.5), q, p) * 1e3), color: '--c-ref', width: 1.3, label: '0.5 V more' }] });
        hud.set('a', reg === 'cutoff' ? `Gate below ${fmt(vth)} V: no channel, no current` : reg === 'triode' ? `The channel reaches the drain: it works like a resistor, ${ampere(I)}` : `The channel ends just before the drain: ${ampere(I)}, whatever the drain voltage`, reg === 'cutoff' ? 'bad' : 'good'); hud.set('b', reg === 'saturation' ? `I = ½·k·(V_GS − V_th)² = ½ × 2 mA/V² × ${fmt(ov)}² = ${fmt(1e3 * KN * ov * ov / 2)} mA, plus a little for the shorter channel. No current enters the gate.` : reg === 'triode' ? `V_DS = ${fmt(vds)} V is less than V_GS − V_th = ${fmt(ov)} V. No current enters the gate. Not to scale.` : 'The threshold V_th is the gate voltage where the first electrons gather. Not to scale.');
      },
      surface(S) {
        const p = { vth: state.vth }, H = (g, d) => F0 + 1e3 * mosId(g, d, p) * SZ, key = `${state.vth}`;
        if (key !== sk) { sk = key; surf.set((x, y) => 1e3 * mosId((y + 2.4) / 4.8 * 4, (x + 3) / 6 * 5, p), { zScale: SZ, color: (x, y) => ({ cutoff: 0.05, triode: 0.45, saturation: 0.85 })[mosRegion((y + 2.4) / 4.8 * 4, (x + 3) / 6 * 5, state.vth)] }); }
        const g = samples(state.vth, 4, 60); S.edge.set(g.flatMap((v) => [SX(v - state.vth), SY(v), H(v, v - state.vth) + 0.03])); const x = SX(state.vds), y = SY(state.vgs), z = H(state.vgs, state.vds); S.dot.set(x, y, z + 0.1).glow(0.4); S.pole.between([x, y, F0], [x, y, z]);
        S.path.set(samples(0, 5, 80).flatMap((v) => [SX(v), y, H(state.vgs, v) + 0.03])); k.say('d', 'drain voltage 0 … 5 V →', 0, -2.9, F0); k.say('g', 'gate voltage 0 … 4 V →', 3.7, 0.4, F0, '', 0); k.say('i', `${ampere(mosId(state.vgs, state.vds, p))}`, x, y, z + 0.5, '--accent');
        const reg = mosRegion(state.vgs, state.vds, state.vth); hud.set('a', `${{ cutoff: 'Off: the flat floor', triode: 'On the slope: like a resistor', saturation: 'On the roof: a steady current' }[reg]}, ${ampere(mosId(state.vgs, state.vds, p))}`, reg === 'cutoff' ? 'bad' : 'good'); hud.set('b', 'The orange line is the border V_DS = V_GS − V_th between slope and roof. The black or white line is the curve for the gate voltage of now.');
      },
      gm(S, t) {
        tidy(S); const I = state.I * 1e-3, gb = gmBjt(I), gm = gmMos(I), c = S.c, th = TAU * t / 3, sh = pace(I, 0.04), u = 0.65; c.begin();
        const one = (z, kind, g, name) => { const x = -2.4, i = g / gb, q = kind === 'b' ? c.npn([x, z], '', { on: 0.6, r: 0.6 }) : c.mos([x, z], '', { on: 0.9, r: 0.6 }), A = kind === 'b' ? [q.B, q.C, q.E] : [q.G, q.D, q.S]; c.wire([[-4.6, z], A[0]], 0.55).wire([A[1], [A[1][0], z + 1.05]], u).wire([A[2], [A[2][0], z - 1.05]], 0.5); const d = sh * t - i * 0.55 * Math.cos(th); c.flow([[A[1][0], z + 1.05], A[1]], d).flow([A[2], [A[2][0], z - 1.05]], d).text(name, x + 0.75, z + 0.3, '', 0).text(`${fmt(g)} mA per mV`, x + 0.75, z - 0.05, '--c-v', 0).text('1 mV', -4.2, z + 0.62); return i; };
        const a = one(1.4, 'b', gb, 'bipolar'), b = one(-1.4, 'm', gm, 'MOSFET'); c.end(); S.s[0].set(3.2, 1.4, 3.6, 1.9, [[recent((q) => 0.95 * a * Math.sin(q), th), '--c-v']], { title: 'how its current wiggles', now: 1 }); S.s[1].set(3.2, -1.4, 3.6, 1.9, [[recent((q) => 0.95 * b * Math.sin(q), th), '--c-v']], { title: 'same scale', now: 1 });
        const l = samples(-3, 1.6, 150); plots.a.draw({ xlim: [-3, 1.6], cursor: Math.log10(state.I), series: [{ x: l, y: l.map((q) => Math.log10(gmBjt(10 ** q * 1e-3) * 1e3)), color: '--c-B', label: 'log₁₀ of g_m (mA/V) vs log₁₀ of the current (mA): bipolar' }, { x: l, y: l.map((q) => Math.log10(gmMos(10 ** q * 1e-3) * 1e3)), color: '--c-I', label: 'MOSFET' }] });
        hud.set('a', `At ${ampere(I)} the bipolar one reacts ${fmt(gb / gm)} times as strongly`, 'good'); hud.set('b', `g_m = change of current / change of input. Bipolar: I/V_T = ${fmt(gb * 1e3)} mA/V. MOSFET: √(2·k·I) = ${fmt(gm * 1e3)} mA/V: four times the current gives only twice as much.`);
      },
      bias(S, t) {
        tidy(S); const { Vcc, Rc, Re, Vb, dT } = state, B = solveBias({ Vcc, Rc, Re, Vb, dT }), c = S.c, x = -2.6, I = B.sat ? Math.min(B.Ic, Vcc / (Rc + Re)) : B.Ic, vRc = Math.min(Vcc, I * Rc), vRe = I * Re, vce = Math.max(0.05, Vcc - vRc - vRe), P = pace(I, 8e-3) * t, u = (v) => clamp(0.5 + v / Vcc / 2); c.begin(); const q = c.npn([x, 0], '', { on: clamp(I / 3e-3), r: 0.6 }), X = q.C[0];
        if (dT > 2) c.halo([x, 0.3, 0], 0.7 + dT / 70, '--c-north'); c.supply([X, 2.4], `${fmt(Vcc)} V`).resistor([X, 2.4], q.C, ohm(Rc), { u0: 1, u1: u(vRe + vce), half: 0.42, heat: clamp(I * vRc * 20) }); if (Re > 0) c.resistor(q.E, [X, -2.2], ohm(Re), { u0: u(vRe), u1: 0.5, half: 0.4 }); else c.wire([q.E, [X, -2.2]], 0.5); c.ground([X, -2.2]).wire([[-4.6, 0], q.B], u(Vb)).source([-4.6, -1.3], [-4.6, 0], `${fmt(Vb)} V`, { u0: 0.5, u1: u(Vb), side: -1 }).wire([[-4.6, -1.3], [-4.6, -2.2]], 0.5).ground([-4.6, -2.2]).flow([[X, 2.4], q.C], P).flow([q.C, [x, 0.2], [x, -0.2], q.E], P).flow([q.E, [X, -2.2]], P).end();
        S.cols.set(0.6, -2.1, 3.9, Vcc, [['R_C', vRc, '--c-B'], ['transistor', vce, B.sat ? '--c-north' : '--c-v'], ['R_E', vRe, '--c-I'], ['supply', Vcc, '--c-ref']], 'V', 1.15);
        const v = samples(0, Vcc, 200), Im = 1.25e3 * Vcc / (Rc + Re), sc = B.Ic / (1 + Math.max(vce, 0.05) / VA); plots.a.draw({ xlim: [0, Vcc], ylim: [0, Im], series: [{ x: v, y: v.map((q2) => Math.min(Im * 1.1, sc * 1e3 * (1 + q2 / VA) * (1 - Math.exp(-q2 / 0.06)))), color: '--c-v', label: 'current (mA) vs voltage on the transistor (V): transistor' }, { x: [0, Vcc], y: [1e3 * Vcc / (Rc + Re), 0], color: '--c-ref', dash: [5, 4], label: 'what the resistors leave' }], markers: [{ x: vce, y: I * 1e3, color: '--c-E', r: 5 }] });
        const cold = solveBias({ Vcc, Rc, Re, Vb }); hud.set('a', B.sat ? 'Saturated: almost no voltage is left on the transistor, it cannot move' : `${ampere(I)}, and ${fmt(vce)} V on the transistor: room to move both ways`, B.sat ? 'bad' : 'good'); hud.set('b', Re > 0 ? `R_E holds the current: I ≈ (V_B − 0.7 V)/R_E = ${ampere(Math.max(0, (Vb - 0.7) / Re))}.${dT ? ` ${fmt(Math.abs(dT))} K ${dT > 0 ? 'warmer' : 'colder'}: only ×${fmt(B.Ic / cold.Ic, 3)}.` : ''}` : `No R_E: ${fmt(dT)} K warmer multiplies the current by ${fmt(B.Ic / cold.Ic)}. More current, more heat, more current.`);
      },
      small(S, t) {
        tidy(S); const bj = state.dev === 'bjt', I0 = state.Ic0 * 1e-3, A = state.amp * 1e-3, th = TAU * t / 3, f = (v) => smallSignal(state.dev, I0, v), v = A * Math.sin(th), s = f(v), gm = s.gm, c = S.c, M = Math.max(Math.abs(f(A).exact), gm * A) * 1.02, V0 = bj ? VT * Math.log(I0 / 1e-15) : VTH + Math.sqrt(2 * I0 / KN); c.begin(); const q = bj ? c.npn([0, 0], '', { on: 0.5, r: 0.75 }) : c.mos([0, 0], '', { on: 0.9, r: 0.75 }), a = bj ? [q.B, q.C, q.E] : [q.G, q.D, q.S], d = pace(I0, 0.01) * t - 0.4 * Math.cos(th) * clamp(gm * A / I0);
        c.wire([[-2, 0], a[0]], 0.5 + 0.4 * Math.sin(th)).wire([a[1], [a[1][0], 2], [2, 2]], 0.7).wire([a[2], [a[2][0], -2]], 0.5).ground([a[2][0], -2]).flow([[2, 2], [a[1][0], 2], a[1]], d).flow([a[1], [0.05, 0.2], [0.05, -0.2], a[2]], d).flow([a[2], [a[2][0], -2]], d).end();
        S.s[0].set(-3.8, 0, 3, 2.4, [[recent((p) => 0.9 * Math.sin(p), th), '--c-B']], { title: `in: ± ${fmt(state.amp)} mV`, now: 1 }); S.s[1].set(3.9, 0, 3.2, 3.2, [[recent((p) => f(A * Math.sin(p)).exact / M, th), '--c-v'], [recent((p) => gm * A * Math.sin(p) / M, th), '--c-ref']], { title: 'current (grey: a perfect copy)', now: 1 });
        const W = 4 * Math.max(A, bj ? 0.004 : 0.05), x = samples(-W, W, 250); plots.a.draw({ xlim: [-W * 1e3, W * 1e3], ylim: [0, Math.min((I0 + f(W).exact) * 1e3, state.Ic0 * 6)], series: [{ x: x.map((q2) => q2 * 1e3), y: x.map((q2) => (I0 + f(q2).exact) * 1e3), color: '--c-v', label: 'current (mA) vs input around the point of rest (mV): transistor' }, { x: [-W * 1e3, W * 1e3], y: [(I0 - gm * W) * 1e3, (I0 + gm * W) * 1e3], color: '--c-ref', dash: [5, 4], label: 'straight line' }], markers: [{ x: v * 1e3, y: (I0 + s.exact) * 1e3, color: '--c-E', r: 5 }] });
        const up = f(A).exact, dn = -f(-A).exact, as = Math.abs(up - dn) / (up + dn) * 100; hud.set('a', `Up ${ampere(up)}, down ${ampere(dn)}: ${fmt(as, 2)} % lopsided`, as < 5 ? 'good' : 'bad'); hud.set('b', `Slope g_m = ${fmt(gm * 1e3)} mA/V at rest (${fmt(V0)} V, ${ampere(I0)}). The straight line is good while the wiggle is far below ${bj ? 'V_T = 26 mV' : `2·(V_GS − V_th) = ${fmt(2e3 * Math.sqrt(2 * I0 / KN))} mV`}.`);
      },
      mirror(S, t) {
        tidy(S); const m = mirror({ Vout: state.Vm, dvbe: state.dv * 1e-3, beta: state.beta }), c = S.c, x1 = -3.4, x2 = -0.6, r = 0.6; c.begin(); const a = c.npn([x1, -0.5], '', { on: 0.6, r }), b = c.npn([x2, -0.5], '', { on: clamp(0.6 * m.iout / m.iref), r }), n = [a.C[0], 0.75], P = pace(m.iref, 6e-3) * t, Q = pace(m.iout, 6e-3) * t, ub = 0.58, L = 1.6, uo = clamp(0.5 + state.Vm / 10);
        c.supply([n[0], 2.3], '5 V').resistor([n[0], 2.3], n, '4.3 kΩ', { u0: 1, u1: ub, half: 0.4 }).wire([n, a.C], ub).wire([n, [-4.4, 0.75], [-4.4, -0.5], a.B], ub).wire([[-4.4, -0.5], [-4.4, 1.05], [-1.9, 1.05], [-1.9, -0.5], b.B], ub).dot(n, ub).wire([a.E, [a.E[0], -2.1]], 0.5).wire([b.E, [b.E[0], -2.1]], 0.5).wire([[a.E[0], -2.1], [L, -2.1], [L, -0.6]], 0.5).ground([-2, -2.1]).wire([b.C, [b.C[0], 1.8], [L, 1.8], [L, 0.6]], uo).source([L, -0.6], [L, 0.6], `${fmt(state.Vm)} V`, { side: 1, u0: 0.5, u1: uo });
        c.flow([[n[0], 2.3], n, a.C], P).flow([a.C, [x1, -0.3], [x1, -0.7], a.E], P).flow([a.E, [a.E[0], -2.1]], P).flow([[L, 0.6], [L, 1.8], [b.C[0], 1.8], b.C], Q).flow([b.C, [x2, -0.3], [x2, -0.7], b.E], Q).flow([b.E, [b.E[0], -2.1], [L, -2.1], [L, -0.6]], Q).end(); S.cols.set(3.6, -2.1, 3.4, 1.3e3 * Math.max(m.iref, m.iout) / 1.3, [['original', m.iref * 1e3, '--c-B'], ['copy', m.iout * 1e3, '--c-v']], 'mA', 1.2);
        const v = samples(0, 5, 200); plots.a.draw({ xlim: [0, 5], ylim: [0, m.iref * 1.6e3], cursor: state.Vm, series: [{ x: v, y: v.map((q) => mirror({ Vout: q, dvbe: state.dv * 1e-3, beta: state.beta }).iout * 1e3), color: '--c-v', label: 'current (mA) vs output voltage (V): copy' }, { x: [0, 5], y: [m.iref * 1e3, m.iref * 1e3], color: '--c-B', dash: [5, 4], label: 'original' }] });
        const e = m.iout / m.iref; hud.set('a', `Copy / original = ${fmt(m.iout * 1e3)} / ${fmt(m.iref * 1e3)} = ${fmt(e)}`, Math.abs(e - 1) < 0.07 ? 'good' : 'bad'); hud.set('b', `What spoils it: ${state.dv ? `a mismatch of ${fmt(state.dv)} mV gives ×${fmt(Math.exp(state.dv * 1e-3 / VT))}; ` : ''}the base currents take 2/β = ${fmt(200 / state.beta)} %; the output voltage adds about 2 % per volt.`);
      },
    };
    const run = C.run(draw, Object.fromEntries(['bjt', 'mosfet', 'surface', 'gm', 'bias', 'small', 'mirror'].map((c) => [c, D]).concat([['surface', 0], ['mosfet', (s) => (mosId(s.vgs, s.vds, { vth: s.vth }) > 0 ? D : 0)]])), { ambient: ['bjt', 'mosfet', 'surface', 'bias', 'mirror', 'gm', 'small'] }), ch = run.changed, th = run.theme;
    run.changed = (id) => { surf.mesh.visible = state.case === 'surface'; ch(id); }; run.theme = () => { sk = ''; th(); }; return run;
  },
};
