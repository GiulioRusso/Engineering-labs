// The transform as something you can do by hand: multiply by a test wave and add up; wind the signal around a pin and
// see where its weight falls; do it for every whole number of turns; compare with the true curve; and the network
// through which the FFT sends each sample only a few times.
import { createKit, KITCAMS, clamp, mod, mix, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { twoTones, wind, dftDirect, butterflies, bitReverse, ops } from './model.js';
import { fft } from '../../lib/dsp.js';

const TAU = 2 * Math.PI, WAVE = '--c-B', PROBE = '--c-I', FREQ = '--c-E', GOOD = '--c-v', BAD = '--c-north', MASS = '--c-I';
const sinc = (u) => (Math.abs(u) < 1e-12 ? 1 : Math.sin(Math.PI * u) / (Math.PI * u)), sig = (t) => Math.cos(TAU * 4 * t) + 0.6 * Math.cos(TAU * 9 * t + 0.6);
const DUR = { correlate: 16, wind: 20, bins: 24, bridge: 0, fft: 9 };
let TIMES = null; // measured once: DFT and FFT wall clock in this browser
function measure() {
  const Ns = [16, 32, 64, 128, 256, 512, 1024, 2048], d = [], f = [];
  for (const N of Ns) {
    const x = twoTones(N, 3, 7), reps = Math.max(1, Math.round(20000 / (N * N)));
    let t0 = performance.now(); for (let r = 0; r < reps; r++) dftDirect(x); d.push((performance.now() - t0) / reps);
    const fr = Math.max(5, Math.round(200000 / (N * Math.log2(N)))); t0 = performance.now(); for (let r = 0; r < fr; r++) { const re = Float64Array.from(x), im = new Float64Array(N); fft(re, im); } f.push((performance.now() - t0) / fr);
  }
  return { Ns, d, f };
}

export default {
  id: 'dft', title: 'DFT and FFT', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: 16,
  defaults: { f: 4, auto: true, fw: 5, kmax: 47, pw: 0.5, Nb: 64, stage: 0 },
  cases: [
    { id: 'correlate', label: 'Correlation', idea: 'Is there a 4 Hz tone in this signal? Multiply it by a 4 Hz wave and add up. If it is there the sum is large, if not it cancels.', plots: ['a'], examples: [
      { id: 'match', label: 'Test wave on a tone: mostly green', controls: ['f'], set: { auto: false, f: 4 } },
      { id: 'miss', label: 'Between two tones: it cancels', controls: ['f'], set: { auto: false, f: 6.5 } },
    ] },
    { id: 'wind', label: 'Winding', idea: 'Wind the signal around a pin. When you turn as fast as a tone inside it, all its crests fall on the same side and the weight moves off the pin.', plots: ['a'], examples: [
      { id: 'on', label: '5 turns: the weight is off centre', controls: ['fw'], set: { auto: false, fw: 5 } },
      { id: 'off', label: '8.5 turns: balanced', controls: ['fw'], set: { auto: false, fw: 8.5 } },
      { id: 'zero', label: 'No turns: the average', controls: ['fw'], set: { auto: false, fw: 0 } },
    ] },
    { id: 'bins', label: 'Bin by bin', idea: 'The DFT winds the samples by 0, 1, 2, 3… whole turns and writes down each time how far the weight has moved. That row of numbers is the spectrum.', plots: [], examples: [
      { id: 'tone', label: 'Stop at 6 turns', controls: ['kmax'], set: { auto: false, kmax: 6 } },
      { id: 'mirror', label: 'Past the half: the mirror', controls: ['kmax'], set: { auto: false, kmax: 42 } },
    ] },
    { id: 'bridge', label: 'DFT vs transform', idea: 'The DFT values are points on the true curve. A longer record puts them closer together; faster sampling makes them reach farther.', plots: [], examples: [
      { id: 'narrow', label: 'Narrower pulse: wider curve', controls: ['pw'], set: { pw: 0.25 } },
      { id: 'more', label: 'More samples: they reach farther', controls: ['Nb'], set: { Nb: 128 } },
    ] },
    { id: 'fft', label: 'Why the FFT is fast', idea: 'The FFT reuses its work: each small sum serves two results. Eight numbers need 3 rounds of 4 products instead of 64.', plots: ['b'], examples: [
      { id: 'first', label: 'Round 1: neighbours meet', controls: ['stage'], set: { stage: 1 } },
      { id: 'last', label: 'Round 3: the two halves meet', controls: ['stage'], set: { stage: 3 } },
    ] },
  ],
  controls: [
    { title: 'Test wave', show: (s) => s.case === 'correlate', items: [{ id: 'auto', label: 'Sweep all frequencies', type: 'check' }, { id: 'f', label: 'Frequency f', unit: 'Hz', min: 0, max: 15, step: 0.05, show: (s) => !s.auto }] },
    { title: 'Winding', show: (s) => s.case === 'wind', items: [{ id: 'auto', label: 'Sweep by itself', type: 'check' }, { id: 'fw', label: 'Turns per record', unit: '', min: 0, max: 20, step: 0.05, show: (s) => !s.auto }] },
    { title: 'Bins', show: (s) => s.case === 'bins', items: [{ id: 'auto', label: 'Go through all of them', type: 'check' }, { id: 'kmax', label: 'Turns k', unit: '', min: 0, max: 47, step: 1, show: (s) => !s.auto }] },
    { title: 'Pulse', show: (s) => s.case === 'bridge', items: [{ id: 'Nb', label: 'Samples in 4 s', type: 'segmented', options: [[16, '16'], [32, '32'], [64, '64'], [128, '128']] }, { id: 'pw', label: 'Pulse width', unit: 's', min: 0.2, max: 1.5, step: 0.05 }] },
    { title: 'Network', show: (s) => s.case === 'fft', items: [{ id: 'stage', label: 'Highlight', type: 'segmented', options: [[0, 'All'], [1, 'Round 1'], [2, '2'], [3, '3']] }] },
  ],
  plots: ['a', 'b'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, time, hud, plots } = ctx, k = createKit(ctx, { floor: -2.3 }), sets = {}, on = (id, make) => { const g = k.group(); sets[id] = { g, ...make(g) }; }, tr = (g, color, o = {}) => k.trace({ parent: g, color, max: 800, width: 2.6, opacity: 0.14, y: 0, z: 0, ...o });
    const rods = (g, n, color, r = 0.02) => Array.from({ length: n }, () => ({ s: k.rod({ parent: g, r, color }), b: k.ball({ parent: g, r: 0.07, color, shadow: 0 }) })), put = (p, x, z0, z) => { p.s.between([x, 0, z0], [x, 0, z + 1e-4]); p.b.set(x, -0.02, z).glow(0.25); }, rest = (P, i) => { for (; i < P.length; i++) { P[i].s.show(false); P[i].b.show(false); } };
    on('correlate', (g) => ({ x: tr(g, WAVE), p: tr(g, PROBE), pos: tr(g, GOOD, { width: 0, opacity: 0.6 }), neg: tr(g, BAD, { width: 0, opacity: 0.6 }), prod: k.curve({ parent: g, max: 800, width: 1.6, color: '--ink-dim' }), tank: k.box({ parent: g, color: '--ink-dim', opacity: 0.05 }), fill: k.bars({ parent: g, n: 1, depth: 0.7 }) }));
    const reel = (g) => ({ x: rods(g, 48, WAVE), disc: k.wheel({ parent: g }), path: k.curve({ parent: g, max: 48, width: 1.2, color: '--c-ref' }), pts: Array.from({ length: 48 }, () => k.ball({ parent: g, r: 0.085, color: WAVE, shadow: 0 })), com: k.ball({ parent: g, r: 0.17, color: MASS, shadow: 0 }), arm: k.rod({ parent: g, r: 0.05, color: MASS }), hand: k.curve({ parent: g, max: 1, width: 1.6, color: '--ink' }) });
    on('wind', reel); on('bins', (g) => ({ ...reel(g), bars: k.bars({ parent: g, n: 48, depth: 0.2 }) }));
    on('bridge', (g) => ({ x: rods(g, 128, WAVE, 0.016), line: tr(g, '--c-ref', { width: 2 }), dots: rods(g, 128, FREQ, 0.016) }));
    on('fft', (g) => ({ wires: k.curve({ parent: g, max: 60, width: 1.4, color: '--ink-dim' }), hot: k.curve({ parent: g, max: 60, width: 3, color: FREQ }), nodes: Array.from({ length: 32 }, (_, i) => k.ball({ parent: g, r: 0.14, color: i < 8 ? WAVE : i > 23 ? FREQ : '--c-ref', shadow: 0 })), run: Array.from({ length: 16 }, () => k.ball({ parent: g, r: 0.08, color: MASS, shadow: 0 })) }));
    const axes = [k.axis(), k.axis()], x48 = twoTones(48, 5, 12), xb = twoTones(48, 6, 17), D = dftDirect(xb), sweep = samples(0, 15, 301), mag = sweep.map((f) => { let a = 0, b = 0; for (let i = 0; i < 400; i++) { const v = i / 200; a += sig(v) * Math.cos(TAU * f * v) / 200; b += sig(v) * Math.sin(TAU * f * v) / 200; } return Math.hypot(a, b); }), turns = samples(0, 20, 401), wm = turns.map((f) => Math.hypot(...wind(x48, f).com));
    const spool = (S, x, f, zx, u) => { const C = [2.7, 0, zx], R = 1.05, W = wind(x, f), n = x.length, P = (p) => [C[0] + R * p[0], 0, C[2] + R * p[1]]; S.x.forEach((p, i) => { put(p, -5 + 4.7 * i / (n - 1), zx, zx + 0.62 * x[i]); p.b.glow(Math.abs(i / n - u) < 0.03 ? 1.4 : 0.2); }); S.disc.set(C[0], 0.12, C[2], 1.6 * R, 0); S.disc.knob.show(false); S.path.set(W.pts.flatMap(P)); W.pts.forEach((p, i) => { const q = P(p); S.pts[i].set(q[0], -0.05, q[2]).glow(Math.abs(i / n - u) < 0.03 ? 1.4 : 0.2); }); const c = P(W.com); S.arm.between([C[0], -0.1, C[2]], [c[0], -0.1, c[2] + 1e-4]); S.com.set(c[0], -0.15, c[2]).glow(0.5); const a = -TAU * f * u; S.hand.segments([C[0], -0.06, C[2], C[0] + 1.6 * R * Math.cos(a), -0.06, C[2] + 1.6 * R * Math.sin(a)]); axes[0].set(-5.1, 0, 0, zx, [], ''); return Math.hypot(...W.com); };

    const draw = {
      correlate(S, t) {
        const f = state.auto ? 15 * clamp(t / 15) : state.f, xs = samples(0, 2, 760), X = (v) => -4.7 + 3.9 * v, x = xs.map(sig), p = xs.map((v) => Math.cos(TAU * f * v)), pd = x.map((v, i) => v * p[i]), H = 0.45, px = xs.map(X); S.x.set(px, x.map((v) => H * v), 0.4, 1.8); S.p.set(px, p.map((v) => H * v), 0.2, 0.3); S.pos.set(px, pd.map((v) => H * Math.max(0, v)), 0, -1.3); S.neg.set(px, pd.map((v) => H * Math.min(0, v)), 0, -1.3); S.prod.set(xs.flatMap((v, i) => [X(v), 0, -1.3 + H * pd[i]]));
        const A = pd.reduce((a, v) => a + v, 0) / pd.length * 2, h = 1.3 * A, near = Math.abs(f - 4) < 0.15 || Math.abs(f - 9) < 0.15; S.tank.set(4.1, 4.9, -0.35, 0.35, -2, 0.6); S.fill.set(0, 4.5, 0, 0.62, Math.abs(h), ctx.cssVar(A >= 0 ? GOOD : BAD), A >= 0 ? -1.3 : -1.3 + h); S.fill.done();
        k.say('x', 'signal: 4 Hz + 9 Hz', -4, 0.4, 2.65, WAVE); k.say('p', `test wave: ${fmt(f)} Hz`, -4, 0.2, 0.9, PROBE); k.say('d', 'their product', -4.1, 0, -2.1); k.say('t', 'sum', 4.5, 0, 0.85); hud.set('a', `test wave ${fmt(f)} Hz: sum = ${fmt(Math.abs(A) < 0.005 ? 0 : A, 2)}`); hud.set('b', near ? 'the two rise and fall together: this tone is in the signal ✓' : 'green and red cancel: nothing at this frequency', near ? 'good' : ''); plots.a.draw({ xlim: [0, 15], ylim: [0, 1.15], cursor: f, series: [{ x: sweep, y: mag, color: FREQ, label: 'spectrum |X(f)| vs frequency (Hz)' }] });
      },
      wind(S, t) {
        const f = state.auto ? 20 * clamp(t / 19) : state.fw, m = spool(S, x48, f, 0.2, mod(t / 5, 1)); k.say('x', '48 samples', -2.6, 0, 1.55, WAVE); k.say('w', `wound ${fmt(f)} turns`, 2.7, 0, 2.2); k.say('c', 'centre of the weight', 2.7, 0, -1.85, MASS); const on1 = Math.abs(f - 5) < 0.35 || Math.abs(f - 12) < 0.35;
        hud.set('a', `centre of the weight ${fmt(m, 2)} from the pin → |X| = 48 × ${fmt(m, 2)} = ${fmt(48 * m, 2)}`); hud.set('b', f < 0.05 ? 'no turning: the centre is the plain average of the signal' : on1 ? 'a tone: the crests gather on one side ✓' : 'balanced: the points go all round', on1 ? 'good' : ''); plots.a.draw({ xlim: [0, 20], ylim: [0, 27], cursor: f, series: [{ x: turns, y: wm.map((v) => 48 * v), color: FREQ, label: '|X| vs turns per record' }] });
      },
      bins(S, t) {
        const K = state.auto ? Math.min(47, Math.floor(48 * clamp(t / 22))) : state.kmax, m = spool(S, xb, K, 0.95, mod(t / 3, 1)), z = -2.1; for (let i = 0; i < 48; i++) S.bars.set(i, -4.9 + 0.208 * i, 0, 0.14, i <= K ? 1.05 * Math.hypot(D.re[i], D.im[i]) / 24 : 0, ctx.cssVar(i === K ? MASS : i > 24 ? '--c-ref' : FREQ), z); S.bars.done(48); axes[1].set(-5.1, 5.3, 0, z, [0, 6, 12, 17, 24, 31, 42].map((q) => [-4.9 + 0.208 * q, String(q)]), 'k');
        k.say('w', `k = ${K} turns`, 2.7, 0, 2.35); if (K > 24) k.say('m', 'mirror of the first half', 2.4, 0, -2.75, '--c-ref'); else k.say('m', ''); const v = Math.hypot(D.re[K], D.im[K]); hud.set('a', `|X[${K}]| = 48 × ${fmt(m, 2)} = ${fmt(v, 2)}`); hud.set('b', K > 24 ? `${K} turns forwards look like ${48 - K} turns backwards: same number as bin ${48 - K}` : v > 1 ? `a tone with ${K} cycles in the record ✓` : 'whole turns: every other tone balances out exactly', v > 1 ? 'good' : '');
      },
      bridge(S) {
        const N = state.Nb, T = 4, dt = T / N, W = state.pw, Zt = 0.7, Zf = -1.6, X = (v) => v * 2.55, F = 8, pf = (f) => f * 5.1 / F, ts = Array.from({ length: N }, (_, i) => -T / 2 + i * dt), x = ts.map((v) => (Math.abs(v) < W / 2 - 1e-9 ? 1 : Math.abs(Math.abs(v) - W / 2) < 1e-9 ? 0.5 : 0)); ts.forEach((v, i) => put(S.x[i], X(v), Zt, Zt + 1.2 * x[i])); rest(S.x, N);
        const re = Float64Array.from(x), im = new Float64Array(N); fft(re, im); let i = 0; const sc = 1.5 / W, w = x.reduce((a, v) => a + v, 0) * dt; for (let q = -N / 2; q < N / 2; q++) { const f = q / T; if (Math.abs(f) > F) continue; const a = mod(q, N), ph = TAU * f * T / 2; put(S.dots[i++], pf(f), Zf, Zf + sc * (re[a] * Math.cos(ph) - im[a] * Math.sin(ph)) * dt); } rest(S.dots, i); const fx = samples(-F, F, 700); S.line.set(fx.map(pf), fx.map((f) => sc * w * sinc(f * w)), 0.05, Zf);
        axes[0].set(-5.2, 5.5, 0, Zt, [-2, -1, 0, 1, 2].map((q) => [X(q), fmt(q)]), 't (s)'); axes[1].set(-5.2, 5.5, 0, Zf, [-8, -4, 0, 4, 8].map((q) => [pf(q), fmt(q)]), 'f (Hz)'); k.say('x', `${N} samples in 4 s`, -3.5, 0, Zt + 1.3, WAVE); k.say('d', 'DFT × Δt', 2.2, 0, Zf + 1.45, FREQ); k.say('l', 'true transform', 2.2, 0, Zf + 1.1, '--c-ref'); hud.set('a', `one dot every 1/T = 1/4 s = 0.25 Hz`); hud.set('b', `the dots reach fs/2 = ${fmt(N / 8)} Hz${N / 8 > F ? ', beyond the picture' : ''}; the curve is zero at 1/${fmt(W)} s = ${fmt(1 / W)} Hz`);
      },
      fft(S, t) {
        const st = butterflies(8), X = (s) => -3.9 + 2.6 * s, Y = (i) => 2.05 - 0.56 * i, wires = [], hot = [], u = t / 9 * 3.4, now = Math.min(2, Math.floor(u)), sel = state.stage ? state.stage - 1 : now, v = state.stage ? smooth(mod(t / 3, 1) * 1.25) : smooth((u - now) * 1.15); let j = 0;
        st.forEach((pairs, s) => { for (const [a, b] of pairs) for (const [p, q] of [[a, a], [b, b], [a, b], [b, a]]) { (s === sel ? hot : wires).push(X(s), 0, Y(p), X(s + 1), 0, Y(q)); if (s === sel) S.run[j++].set(mix(X(s), X(s + 1), v), -0.05, mix(Y(p), Y(q), v)).glow(0.8); } }); S.wires.segments(wires); S.hot.segments(hot); S.nodes.forEach((n, i) => { const s = i >> 3; n.set(X(s), 0, Y(i & 7)).glow(s === sel + 1 && v > 0.9 ? 0.9 : 0.1); });
        for (let i = 0; i < 8; i++) { k.say(`i${i}`, `x[${bitReverse(i, 3)}]`, X(0) - 0.55, 0, Y(i), WAVE); k.say(`o${i}`, `X[${i}]`, X(3) + 0.6, 0, Y(i), FREQ); } for (let s = 0; s < 3; s++) k.say(`r${s}`, `round ${s + 1}`, X(s) + 1.3, 0, 2.5, s === sel ? FREQ : ''); TIMES ??= measure(); const sp = TIMES.d[6] / TIMES.f[6];
        hud.set('a', `round ${sel + 1}: ${['pairs of samples', 'the pairs join in fours', 'the two fours join: all eight outputs ready'][sel]}`); hud.set('b', `1024 samples: ${fmt(ops(1024).dft, 7)} products directly, ${ops(1024).fft} with the FFT; measured here ${fmt(sp, 2)} times faster`, 'good'); const L = (a) => a.map((q) => Math.log10(q)); plots.b.draw({ xlim: [1.2, 3.35], series: [{ x: L(TIMES.Ns), y: L(TIMES.d), color: BAD, label: 'direct DFT: log₁₀ of time in ms (measured here) vs log₁₀ N' }, { x: L(TIMES.Ns), y: L(TIMES.f), color: WAVE, label: 'FFT' }] });
      },
    };
    return {
      changed(id) { ctx.setClock(state.case === 'correlate' && !state.auto ? 0 : DUR[state.case]); if (id !== '*') return; k.clear(); axes.forEach((a) => a.show(false)); for (const [c, S] of Object.entries(sets)) S.g.visible = c === state.case; },
      update() { draw[state.case](sets[state.case], time.t); },
      theme() { k.theme(); },
    };
  },
};
