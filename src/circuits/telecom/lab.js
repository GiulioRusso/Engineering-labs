// Radio circuits: an LC ladder that lets one station through and stops its neighbour, a match that sends no power back,
// the diode that finds the voice on the peaks of a carrier, and the mixer that makes a slow wave out of two fast ones.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createCircuit, createScope } from '../../lib/viz/circuit.js';
import { createArrow, createColumns } from '../../physics/scene.js';
import { butterworth, ladder, ladderNodes, lMatch, matchedPower, mismatchPower, envelope, mixLines } from './model.js';

const TAU = 2 * Math.PI, D = 12, OUR = 0.5; // our station sits at half the corner frequency
const ohm = (r) => (r >= 1000 ? `${fmt(r / 1000)} kΩ` : `${fmt(r)} Ω`), dB = (x) => 20 * Math.log10(Math.max(x, 1e-9));
const si = (v, u) => { const p = [[1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']].find(([s]) => Math.abs(v) >= s) || [1e-12, 'p']; return `${fmt(v / p[0])} ${p[1]}${u}`; };

export default {
  id: 'telecom', title: 'Radio circuits', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { n: 3, fn: 2, R0: 50, Rs: 50, RLm: 200, fr: 1, m: 0.6, tau: 0.15, f1: 10, f2: 9 },
  cases: [
    { id: 'select', label: 'Selectivity', idea: 'Two stations arrive on one wire: ours (green) and a faster neighbour (red). Each coil and capacitor takes away a bit more of the fast one, until ours is alone.', plots: ['a'], set: {}, examples: [
      { id: 'n1', label: 'One pole: the neighbour gets through', controls: ['n'], set: { n: 1 } },
      { id: 'n7', label: 'Seven poles: a wall', controls: ['n'], set: { n: 7 } },
    ] },
    { id: 'ladder', label: 'LC ladder', idea: 'A coil resists fast waves, a capacitor lets them drop to the ground. Put them in a row like the rungs of a ladder: at every rung less of the fast wave (red) is left, while the slow one (green) walks through.', plots: ['a'], set: {}, examples: [
      { id: 'n5', label: 'Fifth order', controls: ['n'], set: { n: 5 } },
    ] },
    { id: 'match', label: 'Impedance matching', idea: 'A load that does not suit the source throws part of the power back. One coil and one capacitor make it look right to the source, and all the power goes in. They waste nothing themselves.', plots: ['a'], set: {}, examples: [
      { id: 'big', label: '50 Ω into 1 kΩ: high Q, narrow', controls: ['RLm'], set: { RLm: 1000 } },
      { id: 'off', label: 'Used at 1.5 f₀', controls: ['fr'], set: { fr: 1.5 } },
    ] },
    { id: 'envelope', label: 'Envelope detector', idea: 'The voice rides on the height of a fast wave. The diode fills the capacitor at every peak, the resistor lets it leak a little in between: its voltage follows the peaks, and that is the voice.', plots: [], set: {}, examples: [
      { id: 'slow', label: 'τ too long: it cannot follow', controls: ['tau'], set: { tau: 1.5 } },
      { id: 'fast', label: 'τ too short: carrier ripple', controls: ['tau'], set: { tau: 0.02 } },
    ] },
    { id: 'mixer', label: 'Mixer', idea: 'Multiply two fast waves and a slow one appears: it swings as often as the two get out of step. The filter keeps the slow one, so any station can be moved to one fixed low frequency.', plots: ['a'], set: {}, examples: [
      { id: 'if', label: '10 MHz with 10.7 MHz: IF 0.7 MHz', controls: ['f2'], set: { f2: 10.7 } },
    ] },
  ],
  controls: [
    { title: 'Filter', show: (s) => s.case === 'select' || s.case === 'ladder', items: [{ id: 'n', label: 'Order n (poles)', unit: '', min: 1, max: 9, step: 1 }, { id: 'fn', label: 'Neighbour channel', unit: '× f_c', min: 1.1, max: 5, step: 0.05, show: (s) => s.case === 'select' || s.case === 'ladder' }, { id: 'R0', label: 'System impedance', unit: 'Ω', min: 50, max: 600, step: 1, show: (s) => s.case === 'ladder' }] },
    { title: 'Match', show: (s) => s.case === 'match', items: [{ id: 'Rs', label: 'Source R', unit: 'Ω', min: 10, max: 1000, log: true }, { id: 'RLm', label: 'Load R', unit: 'Ω', min: 10, max: 1000, log: true }, { id: 'fr', label: 'Frequency f / f₀', unit: '', min: 0.3, max: 3, log: true }] },
    { title: 'Detector', show: (s) => s.case === 'envelope', items: [{ id: 'tau', label: 'RC time constant', unit: '× message period', min: 0.01, max: 2, log: true }, { id: 'm', label: 'Modulation depth m', unit: '', min: 0, max: 1, step: 0.01 }] },
    { title: 'Mixer', show: (s) => s.case === 'mixer', items: [{ id: 'f1', label: 'Signal', unit: 'MHz', min: 1, max: 20, step: 0.1 }, { id: 'f2', label: 'Local oscillator', unit: 'MHz', min: 1, max: 20, step: 0.1 }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.6 }), C = k.cases(); let env = null, key = '';
    const base = (g, n = 3) => ({ c: createCircuit(k, { parent: g }), s: Array.from({ length: n }, (_, i) => createScope(k, { parent: g, id: `sc${i}`, max: 1100, n: 3 })) });
    C.on('select ladder', (g) => ({ ...base(g, 2), bars: k.bars({ parent: g, n: 12, depth: 0.3 }) }));
    C.on('match', (g) => ({ ...base(g, 0), ar: [0, 1, 2, 3].map((i) => createArrow(k, { parent: g, id: `p${i}`, color: i % 2 ? '--c-north' : '--c-v', r: 0.08 })), cols: createColumns(k, { parent: g }) }));
    C.on('envelope mixer', (g) => base(g, 4));
    const filter = (S, t) => {
      const { n, fn, case: id } = state, lad = id === 'ladder', R0 = lad ? state.R0 : 50, parts = ladder(n, R0, 1e6), Hn = butterworth(fn, 1, n), Ho = butterworth(OUR, 1, n), c = S.c, zt = -0.6, zb = -2.2, nL = parts.filter((p) => p.kind === 'L').length, nC = n - nL, x0 = -3.1, x1 = 2.9, dx = (x1 - x0) / Math.max(1, nC - 1 || 1), th = TAU * t / 3;
      const X = (i) => (nC === 1 ? (x0 + x1) / 2 - (nL ? 1.6 : 0) : x0 + i * dx), N = [OUR, fn].map((f) => ladderNodes(n, R0, 1e6, f * 1e6)), u = 0.5;
      c.begin().source([-5, -1.9], [-5, -0.9], '', { ac: true, swing: Math.sin(th), u0: u, u1: u }).wire([[-5, -0.9], [-5, zt], [-4.7, zt]], u).resistor([-4.7, zt], [-3.6, zt], ohm(R0), { half: 0.35 }).wire([[-3.6, zt], [X(0), zt]], u).wire([[-5, -1.9], [-5, zb], [4.4, zb]], u); let iC = 0, iL = 0;
      parts.forEach((p) => { if (p.kind === 'C') { const x = X(iC); c.wire([[x, zt], [x, -1.15]], u).capacitor([x, -1.15], [x, -1.65], lad && n < 7 ? si(p.value, 'F') : '', { w: 0.34, gap: 0.12, q: Math.sin(th) * N[0].nodes[iC], n: 4, side: 1 }).wire([[x, -1.65], [x, zb]], u).dot([x, zt], u).dot([x, zb], u); iC++; } else { const a = X(iL), b = iL + 1 < nC ? X(iL + 1) : nC === 1 ? x1 : x1 + 0.8; c.inductor([a, zt], [b, zt], lad && n < 7 ? si(p.value, 'H') : '', { turns: 5, half: Math.min(0.45, (b - a) * 0.36), r: 0.16, i: 0 }); iL++; } });
      const xe = nC === iL ? (nC === 1 ? x1 : x1 + 0.8) : X(nC - 1); c.wire([[xe, zt], [4.4, zt], [4.4, -0.95]], u).resistor([4.4, -0.95], [4.4, -1.85], `load ${ohm(R0)}`, { half: 0.35 }).wire([[4.4, -1.85], [4.4, zb]], u); const sh = Math.sin(th) * 0.6; c.flow([[X(0), zb], [-5, zb], [-5, zt], [-3.6, zt]], sh).flow([[xe, zt], [4.4, zt], [4.4, zb], [xe, zb]], sh * Ho).end();
      const xs = samples(0, 1, 300), ph = TAU * t / 6, w = (f, q, a) => a * Math.sin(TAU * 4 * f * q - ph * f * 2 + 0.4), g = 0.5, mixd = (a, b) => xs.map((q) => w(OUR, q, g * a) + w(fn, q, g * b)); S.s[0].set(-3.4, 1.35, 3.4, 1.9, [[mixd(1, 1), '--c-ref']], { title: 'both stations come in' }); S.s[1].set(3.4, 1.35, 3.4, 1.9, [[mixd(Ho, Hn), '--c-ref'], [xs.map((q) => w(OUR, q, g * Ho)), '--c-v']], { title: 'what is left (green: ours alone)' });
      // height of each station along the ladder
      let b = 0; const H = 1.1, foot = -0.05; if (lad) [...N[0].nodes].forEach((v, i) => { const x = X(i); S.bars.set(b++, x - 0.15, 0, 0.22, H * Math.min(1.6, v), k.css('--c-v'), foot); S.bars.set(b++, x + 0.15, 0, 0.22, H * Math.min(1.6, N[1].nodes[i]), k.css('--c-north'), foot); }); S.bars.done(b); if (lad) { S.s[0].show(false); S.s[1].show(false); k.say('n', 'how much of each station is left at every rung', 0, 0, 2.05); }
      else k.say('n', `${fmt(100 * Hn)} % of the neighbour is left`, 0, 0, 0.45, Hn < 0.1 ? '--c-v' : '--c-north');
      const lf = samples(-1, 1, 300), nb = [Math.log10(fn), dB(Hn)]; plots.a.draw({ xlim: [-1, 1], ylim: [-80, 3], series: [{ x: lf, y: lf.map((l) => dB(butterworth(10 ** l, 1, n))), color: '--c-v', label: 'gain (dB) vs log₁₀ of f/f_c: this filter' }, { x: lf, y: lf.map((l) => dB(butterworth(10 ** l, 1, 1))), color: '--c-ref', width: 1.2, label: 'one part only' }, { x: [nb[0], nb[0]], y: [-80, 3], color: '--c-north', dash: [5, 4], label: 'neighbour' }], markers: [{ x: nb[0], y: nb[1], color: '--c-north', r: 5 }] });
      hud.set('a', `Neighbour ${fmt(-dB(Hn))} dB down with ${n} part${n > 1 ? 's' : ''}: 1/√(1 + ${fmt(fn)}^${2 * n}) = ${fmt(Hn)}`, Hn < 0.1 ? 'good' : 'bad');
      hud.set('b', lad ? `Table for n = ${n}: g = 2·sin((2k − 1)·π/2n). Then C = g/(2πf_c·R₀) and L = g·R₀/(2πf_c), with f_c = 1 MHz.` : `Our station is at half the corner f_c, the neighbour at ${fmt(fn)} f_c. Every part adds 20 dB per decade beyond f_c.`);
    };
    const draw = {
      select: filter, ladder: filter,
      match(S, t) {
        const { Rs, RLm: RL, fr } = state, f0 = 10e6, M = lMatch(Rs, RL, f0), P = matchedPower(Rs, RL, f0, fr * f0), Pd = mismatchPower(Rs, RL), th = TAU * t / 3, c = S.c, s = -Math.cos(th); c.begin();
        const row = (z, p, net) => { const a = -4.9, top = z + 1, bot = z - 1, sh = s * 0.8 * Math.sqrt(p); c.source([a, z - 0.5], [a, z + 0.5], '', { ac: true, swing: Math.sin(th) }).wire([[a, z + 0.5], [a, top], [-4.6, top]]).resistor([-4.6, top], [-3.5, top], ohm(Rs), { half: 0.35 }).wire([[-3.5, top], [-0.9, top]]); if (net) { const L = `${si(M.L, 'H')}`, Cc = si(M.C, 'F'), xc = M.shuntAtLoad ? 1.5 : -0.9; c.inductor([-0.9, top], [1.5, top], L, { i: 0.5 * Math.sin(th), half: 0.55, r: 0.2 }).capacitor([xc, top], [xc, bot], Cc, { q: Math.sin(th), w: 0.45, gap: 0.16, n: 5, side: -1 }).dot([xc, top]).dot([xc, bot]); } else c.wire([[-0.9, top], [1.5, top]]); c.wire([[1.5, top], [2.6, top], [2.6, z + 0.45]]).lamp([2.6, z + 0.45], [2.6, z - 0.45], `${ohm(RL)}: ${fmt(100 * p)} %`, { glow: p ** 2, r: 0.36 }).wire([[2.6, z - 0.45], [2.6, bot], [a, bot], [a, z - 0.5]]); c.flow([[a, z + 0.2], [a, top], [-4.4, top]], sh).flow([[-3.6, top], [net ? -0.7 : 2.6, top]], sh).flow([[1.5, top], [2.6, top], [2.6, z + 0.3]], sh).flow([[2.6, z - 0.3], [2.6, bot], [a, bot], [a, z - 0.2]], sh); };
        row(1.4, Pd, false); row(-1.4, P, true); c.text('straight to the load', -1, 2.72).text('through the match', -2.4, -0.08).end();
        const go = (i, z, p) => { S.ar[i].set([-3.7, -0.3, z + 0.3], [1, 0, 0], 0.4 + 1.6 * p, ''); S.ar[i + 1].set([-3.7 + 0.5 + 1.5 * (1 - p), -0.3, z - 0.35], [-1, 0, 0], p > 0.995 ? 0 : 0.35 + 1.6 * (1 - p), ''); k.say(`g${i}`, p > 0.995 ? '' : `${fmt(100 * (1 - p), 2)} % sent back`, -3, 0, z - 0.65, '--c-north'); }; go(0, 1.4, Pd); go(2, -1.4, P); S.cols.show(false);
        const lf = samples(-0.5, 0.5, 300); plots.a.draw({ xlim: [-0.5, 0.5], ylim: [0, 1.05], cursor: Math.log10(fr), series: [{ x: lf, y: lf.map((l) => matchedPower(Rs, RL, f0, 10 ** l * f0)), color: '--c-v', label: 'part of the power that arrives vs log₁₀ of f/f₀: matched' }, { x: [-0.5, 0.5], y: [Pd, Pd], color: '--c-ref', dash: [5, 4], label: 'straight' }] });
        hud.set('a', `Straight: 4·R_s·R_L/(R_s + R_L)² = ${fmt(100 * Pd)} %. Matched: ${fmt(100 * P)} %`, P > 0.95 ? 'good' : 'bad'); hud.set('b', M.Q < 0.05 ? 'Equal resistances need no match.' : `Q = √(R_high/R_low − 1) = ${fmt(M.Q)}: coil ${fmt(M.Xs)} Ω, capacitor ${fmt(M.Xp)} Ω at f₀ = 10 MHz. It works only near f₀, within about f₀/Q = ${fmt(10 / M.Q)} MHz.`);
      },
      envelope(S, t) {
        const id = `${state.m},${state.tau}`; if (id !== key) { key = id; env = envelope({ m: state.m, tau: state.tau, T: 3 }); }
        const n = env.t.length, i = Math.min(n - 1, Math.floor(t / D * n)), g = 1 / (1 + state.m), x = env.x[i] * g, y = env.y[i] * g, on = env.x[i] >= env.y[i] - 1e-9, thin = (a) => a.filter((_, j) => j % 3 === 0).map((v) => v * g), c = S.c, a = -1.6, b = 1.1, d = 2.6, top = -0.5, bot = -2.4, u = clamp(0.5 + x / 2), v = 0.5 + y / 2;
        c.begin().source([-4.6, -1.9], [-4.6, -1], 'radio wave', { ac: true, swing: x, side: 1, u0: 0.5, u1: u }).wire([[-4.6, -1], [-4.6, top], [a - 1.4, top]], u).diode([a - 1.4, top], [a, top], on ? 'open' : 'shut', { open: on ? 1 : 0, u0: u, u1: v }).wire([[a, top], [d, top]], v).capacitor([b - 1, top], [b - 1, bot], 'holds the peak', { q: y, w: 0.6, gap: 0.2, u0: v, u1: 0.5, side: 1 }).resistor([d, top], [d, bot], 'leaks', { u0: v, u1: 0.5, heat: y * y * 0.4 }).wire([[d, bot], [-4.6, bot], [-4.6, -1.9]], 0.5).dot([b - 1, top], v).dot([b - 1, bot], 0.5).dot([d, top], v);
        let q = 0; for (let j = 1; j <= i; j++) q += Math.max(0, env.y[j] - env.y[j - 1]); c.flow([[-4.6, -1], [-4.6, top], [-2.6, top]], q * 1.6).flow([[a - 0.3, top], [b - 1, top], [b - 1, -1.2]], q * 1.6).flow([[b - 1, top], [d, top], [d, -1.1]], t * 0.4 / Math.max(0.2, state.tau * 3)).end();
        S.s[0].set(-3.1, 1.35, 4.6, 2, [[thin(env.x), '--c-ref']], { title: 'in: a fast wave whose height is the voice', now: i / n }); S.s[1].set(3.1, 1.35, 4.6, 2, [[thin(env.y), '--c-v'], [thin(env.t.map((s) => 1 + state.m * Math.cos(TAU * s))), '--c-I']], { title: 'out: the capacitor (orange: the true voice)', now: i / n }); S.s[2].show(false); S.s[3].show(false);
        hud.set('a', state.tau > 0.3 ? 'Too slow: the capacitor cannot empty as fast as the voice falls' : state.tau < 0.05 ? 'Too fast: it empties between two peaks and the output is ragged' : 'Good: the output follows the voice', state.tau > 0.3 || state.tau < 0.05 ? 'bad' : 'good'); hud.set('b', `RC = ${fmt(state.tau)} of one swing of the voice. It must be long for the carrier (here 1/20 of that swing) and short for the voice.`);
      },
      mixer(S, t) {
        const { f1, f2 } = state, L = mixLines(f1, f2), T = 2, xs = samples(0, T, 1000), t0 = t * 0.06, c = S.c, w = (f, a = 0.9) => xs.map((x) => a * Math.cos(TAU * f * (x - t0))), pr = xs.map((x) => 0.9 * Math.cos(TAU * f1 * (x - t0)) * Math.cos(TAU * f2 * (x - t0))), slow = w(f1 - f2, 0.45);
        c.begin().wire([[-3.2, 1.3], [-1.9, 1.3], [-1.9, 0.33]], '--c-B').wire([[-3.2, -1.5], [-1.9, -1.5], [-1.9, -0.33]], '--c-I').wire([[-1.6, 0], [2.6, 0]], '--c-ref').wire([[2.6, 0], [3.4, 0]], '--c-v').tube([-1.9, 0.15, 0], [-1.9, -0.15, 0], 0.36, '--c-F'); c.text('×', -1.9, 0.02, 'white').box([2.6, 0], 1, 0.7, 'filter', '--c-v').flow([[-3.2, 1.3], [-1.9, 1.3], [-1.9, 0.4]], t).flow([[-3.2, -1.5], [-1.9, -1.5], [-1.9, -0.4]], t).flow([[-1.5, 0], [2.1, 0]], t).flow([[3.1, 0], [3.6, 0]], t).end();
        S.s[0].set(-4.4, 1.35, 2.5, 1.5, [[w(f1), '--c-B']], { title: `station ${fmt(f1)} MHz` }); S.s[1].set(-4.4, -1.45, 2.5, 1.5, [[w(f2), '--c-I']], { title: `our own oscillator ${fmt(f2)} MHz` }); S.s[2].set(0.35, 1.35, 3.2, 1.9, [[pr, '--c-ref'], [slow, '--c-v']], { title: 'multiplied: fast wiggles on a slow swing' }); S.s[3].set(5.1, 0, 2.6, 1.5, [[slow, '--c-v']], { title: `${fmt(L[0].f)} MHz` });
        const F = Math.max(f1 + f2, 1) * 1.15, spike = (f, a) => ({ x: [f, f], y: [0, a] }); plots.a.draw({ xlim: [0, F], ylim: [0, 1.1], series: [{ ...spike(f1, 1), color: '--c-B', width: 4, label: 'strength vs frequency (MHz): station' }, { ...spike(f2, 1), color: '--c-I', width: 4, label: 'oscillator' }, { ...spike(L[0].f, 0.5), color: '--c-v', width: 5, label: 'difference (kept)' }, { ...spike(L[1].f, 0.5), color: '--c-ref', width: 5, label: 'sum (stopped)' }] });
        hud.set('a', `Out: |${fmt(f1)} − ${fmt(f2)}| = ${fmt(L[0].f)} MHz and ${fmt(f1)} + ${fmt(f2)} = ${fmt(L[1].f)} MHz`, 'good'); hud.set('b', 'cos a · cos b = ½·cos(a − b) + ½·cos(a + b). To hear another station, move the oscillator and keep the filter. The screens show 2 µs.');
      },
    };
    return C.run(draw, { select: D, ladder: D, match: 9, envelope: D, mixer: D }, { ambient: ['mixer'] });
  },
};
