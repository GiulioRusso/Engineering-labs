// Fourier series and transform. Turning wheels build a wave; a coefficient is measured by multiplying and adding up
// the area; the corner of a square wave overshoots however many wheels there are; the lines of a pulse train close up
// into a continuous spectrum; a record bent into a ring shows the bad joint that leaks; a short note has a wide spectrum.
import { createKit, KITCAMS, clamp, mix, fmt, samples, smooth, sway } from '../../lib/viz/kit.js';
import { WAVES, bn, partialSum, WINDOWS } from './model.js';
import { fft } from '../../lib/dsp.js';

const TAU = 2 * Math.PI, WAVE = '--c-B', PROBE = '--c-I', FREQ = '--c-E', GOOD = '--c-v', BAD = '--c-north';
const sinc = (u) => (Math.abs(u) < 1e-12 ? 1 : Math.sin(Math.PI * u) / (Math.PI * u));
const odd = (N, v) => { let s = 0; for (let k = 1; k <= N; k++) s += 4 / (Math.PI * (2 * k - 1)) * Math.sin(TAU * (2 * k - 1) * v); return s; };
const DUR = { series: 8, project: 9, gibbs: 12, transform: 12, leakage: 16, uncert: 8 };

export default {
  id: 'fourier', title: 'Fourier', size: 6, plain: true, cam: 'front', cameras: { ...KITCAMS, depth: { pos: [6.5, -13.5, 6.5], target: [0.4, 1.2, -0.2] }, ring: { pos: [0, -13.5, 8], target: [0, 0, -0.2] } }, duration: 8,
  defaults: { kind: 'square', N: 5, n: 1, G: 25, tau: 1, T: 12, f1: 5.3, Ns: 64, win: 'rect', sig: 0.5, fc: 6 },
  cases: [
    { id: 'series', label: 'Fourier series', cam: 'flat', idea: 'Any repeating wave is a sum of sinusoids. Hang one turning wheel on the tip of another: the last tip draws the wave.', plots: ['a'], examples: [
      { id: 'one', label: 'One wheel: just a sine', controls: ['N'], set: { N: 1 } },
      { id: 'three', label: 'Three wheels: 1st, 3rd, 5th', controls: ['N'], set: { N: 5 } },
      { id: 'saw', label: 'Sawtooth: every harmonic', controls: ['kind', 'N'], set: { kind: 'saw', N: 8 } },
      { id: 'triangle', label: 'Triangle: two wheels are enough', controls: ['kind', 'N'], set: { kind: 'triangle', N: 3 } },
    ] },
    { id: 'project', label: 'Finding a coefficient', cam: 'flat', idea: 'How much of a sinusoid is in the wave? Multiply the two and add up the area: green counts for, red counts against.', plots: ['b'], examples: [
      { id: 'first', label: 'n = 1: mostly green', controls: ['n'], set: { n: 1 } },
      { id: 'even', label: 'n = 2: green and red cancel', controls: ['n'], set: { n: 2 } },
      { id: 'third', label: 'n = 3: a third as big', controls: ['n'], set: { n: 3 } },
    ] },
    { id: 'gibbs', label: 'Gibbs phenomenon', cam: 'flat', set: { kind: 'square' }, idea: 'Add more and more sinusoids: the wave follows the square better, but beside the jump it always shoots 9 % too high.', plots: ['a'], examples: [
      { id: 'few', label: '5 sinusoids', controls: ['G'], set: { G: 5 } },
      { id: 'many', label: '100 sinusoids: still 9 %', controls: ['G'], set: { G: 100 } },
    ] },
    { id: 'transform', label: 'Series → transform', idea: 'Move the pulses farther apart: their spectral lines crowd together under the same curve. One pulse alone has no lines left, only the curve.', plots: [], examples: [
      { id: 'dense', label: 'Very far apart', controls: ['T'], set: { T: 24 } },
      { id: 'tight', label: 'Close: a square wave, few lines', controls: ['T'], set: { T: 2 } },
      { id: 'narrow', label: 'Narrow pulse: wide curve', controls: ['tau'], set: { tau: 0.4 } },
    ] },
    { id: 'leakage', label: 'DFT leakage', cam: 'flat', idea: 'The DFT treats the record as if it were bent into a ring. If the two ends do not match, that jump shows up as frequencies that were never there.', plots: ['a'], examples: [
      { id: 'onbin', label: 'Exactly 5 cycles: the ends meet', controls: ['f1'], set: { f1: 5 } },
      { id: 'half', label: '5.5 cycles: the worst joint', controls: ['f1'], set: { f1: 5.5 } },
      { id: 'hann', label: 'Hann window: the joint is gone', controls: ['win', 'f1'], set: { win: 'hann' } },
      { id: 'blackman', label: 'Blackman: even cleaner, wider peak', controls: ['win', 'f1'], set: { win: 'blackman' } },
    ] },
    { id: 'uncert', label: 'Uncertainty', idea: 'A short beep has no exact pitch. To know the pitch well you must listen for longer.', plots: ['a'], examples: [
      { id: 'short', label: 'A click: every pitch at once', controls: ['sig'], set: { sig: 0.1 } },
      { id: 'long', label: 'A long note: a sharp pitch', controls: ['sig'], set: { sig: 2 } },
    ] },
  ],
  controls: [
    { title: 'Wave', show: (s) => s.case === 'series', items: [{ id: 'kind', label: 'Shape', type: 'segmented', options: [['square', 'Square'], ['saw', 'Sawtooth'], ['triangle', 'Triangle']] }, { id: 'N', label: 'Harmonics up to', unit: '', min: 1, max: 25, step: 1 }] },
    { title: 'Test sinusoid', show: (s) => s.case === 'project', items: [{ id: 'n', label: 'Harmonic n', unit: '', min: 1, max: 9, step: 1 }] },
    { title: 'Sum', show: (s) => s.case === 'gibbs', items: [{ id: 'G', label: 'Sinusoids, up to', unit: '', min: 1, max: 150, step: 1 }] },
    { title: 'Pulses', show: (s) => s.case === 'transform', items: [{ id: 'T', label: 'Farthest apart, T', unit: 's', min: 2, max: 30, step: 0.5 }, { id: 'tau', label: 'Pulse width τ', unit: 's', min: 0.3, max: 2, step: 0.05 }] },
    { title: 'Record', show: (s) => s.case === 'leakage', items: [
      { id: 'f1', label: 'Cycles in the record', unit: '', min: 2, max: 12, step: 0.05 }, { id: 'win', label: 'Window', type: 'segmented', options: Object.entries(WINDOWS).map(([k, v]) => [k, v.label]) },
    ] },
    { title: 'Beep', show: (s) => s.case === 'uncert', items: [{ id: 'sig', label: 'Length σt', unit: 's', min: 0.05, max: 2.5, step: 0.01 }, { id: 'fc', label: 'Pitch', unit: 'Hz', min: 2, max: 10, step: 0.5 }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, time, hud, plots } = ctx, k = createKit(ctx, { floor: -2.3 }), sets = {};
    const on = (id, make) => { const g = k.group(); return (sets[id] = { g, ...make(g) }); }, big = (g, color, o = {}) => k.trace({ parent: g, color, max: 1200, z: 0, width: 3, opacity: 0.2, ...o });
    on('series', (g) => ({ wheels: k.curve({ parent: g, max: 2200, width: 1.4, color: '--ink-dim' }), arms: k.curve({ parent: g, max: 40, width: 3, color: FREQ }), tip: k.ball({ parent: g, r: 0.1, color: FREQ, shadow: 0 }), link: k.curve({ parent: g, max: 1, width: 1.4, color: FREQ, dashed: true }), sum: big(g, WAVE), goal: k.curve({ parent: g, max: 700, width: 1.4, color: '--c-ref', dashed: true }), rows: Array.from({ length: 13 }, () => big(g, PROBE, { width: 1.8, opacity: 0.14, max: 320 })), bars: k.bars({ parent: g, n: 26, depth: 0.09 }) }));
    on('project', (g) => ({ x: big(g, WAVE, { opacity: 0.14 }), p: big(g, PROBE, { opacity: 0.1 }), pos: big(g, GOOD, { width: 0, opacity: 0.6 }), neg: big(g, BAD, { width: 0, opacity: 0.6 }), prod: k.curve({ parent: g, max: 700, width: 1.8, color: '--ink-dim' }), hand: k.curve({ parent: g, max: 2, width: 1.6, color: '--ink' }), tank: k.box({ parent: g, color: '--ink-dim', opacity: 0.05 }), fill: k.bars({ parent: g, n: 1, depth: 0.7 }) }));
    on('gibbs', (g) => ({ sum: big(g, WAVE, { opacity: 0.12 }), goal: k.curve({ parent: g, max: 12, width: 1.8, color: '--c-ref', dashed: true }), zoom: big(g, WAVE, { opacity: 0.12 }), over: k.box({ parent: g, color: BAD, opacity: 0.2 }), lens: k.curve({ parent: g, max: 6, width: 1.4, color: BAD }), goal2: k.curve({ parent: g, max: 6, width: 1.8, color: '--c-ref', dashed: true }) }));
    on('transform', (g) => ({ x: big(g, WAVE, { opacity: 0.3 }), env: big(g, FREQ, { opacity: 0.07, width: 1.8 }), bars: k.bars({ parent: g, n: 420, depth: 0.12 }) }));
    on('leakage', (g0) => { const g = k.group(g0); g.rotation.x = 0.42; return { ring: k.curve({ parent: g, max: 1300, width: 3, color: WAVE }), base: k.curve({ parent: g, max: 130, width: 1.4, color: '--ink-dim' }), win: k.curve({ parent: g, max: 300, width: 1.4, color: PROBE, dashed: true }), seam: k.curve({ parent: g, max: 1, width: 6, color: BAD }), ends: [k.ball({ parent: g, r: 0.1, color: BAD, shadow: 0 }), k.ball({ parent: g, r: 0.1, color: BAD, shadow: 0 })], bars: k.bars({ parent: g0, n: 40, depth: 0.2 }) }; });
    on('uncert', (g) => ({ x: big(g, WAVE, { opacity: 0.18, width: 2 }), f: big(g, FREQ, { opacity: 0.25 }), wt: k.curve({ parent: g, max: 6, width: 2, color: PROBE }), wf: k.curve({ parent: g, max: 6, width: 2, color: PROBE }) }));
    const axes = [k.axis(), k.axis()], span = (c, a, b, z) => c.segments([a, 0, z, b, 0, z, a, 0, z - 0.1, a, 0, z + 0.1, b, 0, z - 0.1, b, 0, z + 0.1]);

    const draw = {
      series(S, t) {
        const s = state, u = (t / 8) * 2 % 1, C = [-3.6, 0], R = 1.05, X0 = -1.3, X1 = 4.7, W = X1 - X0, seg = [], arm = [], Zs = 1.1; let x = C[0], z = Zs, used = 0;
        for (let n = 1; n <= s.N; n++) { const b = bn(s.kind, n); if (!b) continue; used++; const r = Math.abs(b) * R, a = TAU * n * u + (b < 0 ? Math.PI : 0), m = r > 0.12 ? 40 : 12; for (let q = 0; q < m; q++) for (const e of [q, q + 1]) seg.push(x + r * Math.cos(TAU * e / m), 0, z + r * Math.sin(TAU * e / m)); const nx = x + r * Math.cos(a), nz = z + r * Math.sin(a); arm.push(x, -0.02, z, nx, -0.02, nz); x = nx; z = nz; }
        S.wheels.segments(seg); S.arms.segments(arm); S.tip.set(x, -0.03, z); S.link.segments([x, 0, z, X0, 0, z]);
        const xs = samples(X0, X1, 600), f = (xx) => u - (xx - X0) / W * 1.5; S.sum.set(xs, xs.map((q) => R * partialSum(s.kind, s.N, f(q))), 0, Zs); S.goal.set(xs.flatMap((q) => [q, 0.01, Zs + R * WAVES[s.kind].f(f(q))]));
        // below the sum, one row for each sinusoid, with a bar as long as its amplitude
        const xr = samples(X0, X1, 300), rowsN = Array.from({ length: s.N }, (_, q) => bn(s.kind, q + 1)).filter(Boolean).slice(0, 13).length, gap = Math.min(0.75, 2.3 / rowsN), Hr = 0.42; let i = 0; for (let n = 1; n <= s.N && i < 13; n++) { const b = bn(s.kind, n); if (!b) continue; const zr = -0.75 - gap * i, h = xr.map((q) => Hr * b * Math.sin(TAU * n * f(q))); S.rows[i].set(xr, h, 0.2, zr); S.bars.set(i, X1 + 0.3 + 0.4 * Math.abs(b), 0, 0.8 * Math.abs(b), Math.min(0.16, 0.6 * gap), ctx.cssVar(FREQ), zr - 0.05); if (i < 4 && (gap > 0.24 || i % 2 === 0)) k.say(`n${i}`, `n = ${n}`, X0 - 0.45, 0, zr, PROBE); else if (i < 4) k.say(`n${i}`, ''); i++; }
        for (let j = i; j < 13; j++) S.rows[j].show(false); for (let j = i; j < 4; j++) k.say(`n${j}`, ''); S.bars.done(i); k.say('w', 'the sum', X1 + 0.55, 0, Zs, WAVE); k.say('r', 'one row for each sinusoid', -3.6, 0, -0.75, PROBE); k.say('b', 'its size', X1 + 0.75, 0, -0.25, FREQ);
        let e = 0; for (let q = 0; q < 400; q++) e += (partialSum(s.kind, s.N, q / 400) - WAVES[s.kind].f(q / 400)) ** 2; hud.set('a', `${used} wheel${used > 1 ? 's' : ''}: sizes ${s.kind === 'square' ? '4/πn, n odd: 1.27, 0.42, 0.25…' : s.kind === 'saw' ? '2/πn: 0.64, 0.32, 0.21…' : '8/π²n², n odd: 0.81, 0.09, 0.03…'}`); hud.set('b', `average distance from the ${WAVES[s.kind].label.toLowerCase()} wave: ${fmt(100 * Math.sqrt(e / 400), 2)} %`);
        const M = samples(1, 25, 25); plots.a.draw({ xlim: [1, 25], cursor: s.N, series: [{ x: M, y: M.map((q) => { let v = 0; for (let i2 = 0; i2 < 150; i2++) { const w = (i2 + 0.5) / 150; v += (partialSum(s.kind, q, w) - WAVES[s.kind].f(w)) ** 2; } return 100 * Math.sqrt(v / 150); }), color: WAVE, label: 'error (%) vs harmonics used' }] });
      },
      project(S, t) {
        const n = state.n, X0 = -4.9, X1 = 3.2, N = 600, xs = samples(X0, X1, N), v = xs.map((x) => (x - X0) / (X1 - X0)), sq = v.map((q) => (q < 0.5 ? 1 : -1)), pr = v.map((q) => Math.sin(TAU * n * q)), pd = sq.map((a, i) => a * pr[i]), u = smooth(t / 7), upto = Math.max(2, Math.round(N * u)), H = 0.7;
        S.x.set(xs, sq.map((q) => H * q), 0.4, 1.9); S.p.set(xs, pr.map((q) => H * q), 0.2, 0.2); const X = xs.slice(0, upto); S.pos.set(X, pd.slice(0, upto).map((q) => H * Math.max(0, q)), 0, -1.4); S.neg.set(X, pd.slice(0, upto).map((q) => H * Math.min(0, q)), 0, -1.4); S.prod.set(xs.flatMap((x, i) => [x, 0, -1.4 + H * pd[i]]));
        const xn = xs[upto - 1]; S.hand.segments([xn, 0, -2.2, xn, 0, 2.7]); let A = 0; for (let i = 0; i < upto; i++) A += pd[i] / N; const b = 2 * A, z0 = -1.4, h = 1.6 * b; S.tank.set(4.1, 4.9, -0.35, 0.35, -2.1, 1.0); S.fill.set(0, 4.5, 0, 0.62, Math.abs(h), ctx.cssVar(b >= 0 ? GOOD : BAD), b >= 0 ? z0 : z0 + h); S.fill.done();
        k.say('x', 'the wave', X0 - 0.75, 0.4, 1.9, WAVE); k.say('p', `sinusoid n = ${n}`, X0 - 0.95, 0.2, 0.2, PROBE); k.say('d', 'their product', X0 - 0.9, 0, -1.4); k.say('t', '2 × area so far', 4.5, 0, 1.25); k.say('v', fmt(Math.abs(b) < 0.004 ? 0 : b, 2), 4.5, -0.4, z0 + Math.max(0, h) + 0.2, b >= 0 ? GOOD : BAD);
        const T = bn('square', n); hud.set('a', `b${n} = 2 × area of (wave × sinusoid) over one period`); hud.set('b', u > 0.995 ? (n % 2 ? `b${n} = 4/(${n}π) = ${fmt(T)}: the wave contains this sinusoid ✓` : `b${n} = 0: green and red cancel exactly, it is not there`) : `so far ${fmt(b, 2)}`, u > 0.995 && n % 2 ? 'good' : '');
        const q = samples(1, 9, 9); plots.b.draw({ xlim: [0.5, 9.5], ylim: [0, 1.4], cursor: n, series: [{ x: q.flatMap((i) => [i, i, i]), y: q.flatMap((i) => [0, bn('square', i), 0]), color: FREQ, width: 3, label: 'coefficient bₙ vs harmonic n' }] });
      },
      gibbs(S, t) {
        // the number of sinusoids grows while the clock runs, then stays
        const N = Math.max(1, Math.round(1 + (state.G - 1) * clamp((t - 0.5) / 7) ** 2)), xs = samples(-5, 0.4, 1100), F = (x) => (x + 5) / 5.4 * 1.5 + 0.25, H = 1.15; S.sum.set(xs, xs.map((x) => H * odd(N, F(x))), 0, 0);
        const jump = (f) => (f - 0.25) / 1.5 * 5.4 - 5, p = [-5, jump(0.5), jump(1), jump(1.5), 0.4], g = [1, -1, 1, -1], q = []; for (let i = 0; i < 4; i++) q.push(p[i], 0.02, H * g[i], p[i + 1], 0.02, H * g[i]); S.goal.segments(q);
        const w = 1.6 / (2 * N), Z = -1.7, zx = samples(1.6, 5.4, 700), f2 = (x) => (x - 2.4) / 3 * w * 1.25, sc = 5.5, hh = (v) => Math.max(0, sc * (v - 0.55)); S.zoom.set(zx, zx.map((x) => hh(odd(N, f2(x)))), 0, Z); let pk = 0; for (let i = 1; i < 300; i++) pk = Math.max(pk, odd(N, i / 300 * w)); S.goal2.segments([2.4, 0.02, Z, 2.4, 0.02, Z + sc * 0.45, 2.4, 0.02, Z + sc * 0.45, 5.4, 0.02, Z + sc * 0.45]);
        S.over.set(2.4, 5.4, -0.02, 0.02, Z + sc * 0.45, Z + hh(pk)); S.lens.segments([jump(1), 0, H + 0.45, jump(1), 0, H + 0.1, jump(1), 0, H + 0.45, 1.5, 0, 1.6]); k.say('z', 'the corner, magnified', 3.7, 0, Z - 0.35); k.say('o', `${fmt(100 * (pk - 1) / 2, 2)} % of the jump too high`, 4.2, 0, Z + hh(pk) + 0.25, BAD); k.say('n', `${N} sinusoid${N > 1 ? 's' : ''}`, -2.3, 0, 1.75, WAVE);
        hud.set('a', `${N} sinusoids: the peak is ${fmt(pk, 4)} instead of 1`); hud.set('b', N > 4 ? 'the spike gets thinner, never lower' : 'too few to make a corner', N > 4 ? 'bad' : ''); const G = [1, 2, 3, 5, 8, 12, 20, 30, 50, 80, 120, 150]; plots.a.draw({ xlim: [1, 150], ylim: [0, 16], cursor: N, series: [{ x: G, y: G.map((n) => { let m = 0; for (let i = 1; i < 120; i++) m = Math.max(m, odd(n, i / 120 * 0.8 / n)); return 100 * (m - 1) / 2; }), color: BAD, label: 'too high by (% of the jump) vs number of sinusoids' }] });
      },
      transform(S, t) {
        const s = state, tau = s.tau, T = Math.max(tau * 1.02, mix(Math.min(2 * tau, s.T), s.T, sway(t / 12, 0.05, 0.35))), xs = samples(-5.2, 5.2, 1200), X = (x) => x * 10 / 5.2, top = 0.75, Z = -1.9;
        S.x.set(xs, xs.map((x) => { const q = X(x); return Math.abs(q - T * Math.round(q / T)) <= tau / 2 ? 1.2 : 0; }), 0, top); const F = 4.2, sc = 1.7 / tau, fx = samples(-5.2, 5.2, 500), G = (f) => tau * Math.abs(sinc(f * tau)); S.env.set(fx, fx.map((x) => sc * G(x * F / 5.2)), 0.1, Z);
        const m = Math.min(209, Math.floor(F * T)); let i = 0; for (let n = -m; n <= m; n++) S.bars.set(i++, n / T * 5.2 / F, 0, clamp(0.3 * 5.2 / F / T * 1.4, 0.02, 0.12), sc * G(n / T), ctx.cssVar(FREQ), Z); S.bars.done(i);
        axes[0].set(-5.3, 5.5, 0, top, [-10, -5, 0, 5].map((q) => [q * 0.52, String(q).replace('-', '−')]), 't (s)'); axes[1].set(-5.3, 5.5, 0, Z, [-4, -2, 0, 2, 4].map((q) => [q * 5.2 / F, String(q).replace('-', '−')]), 'f (Hz)'); k.say('x', `one pulse every T = ${fmt(T, 2)} s`, 0, 0, 2.3, WAVE); k.say('f', `one line every 1/T = ${fmt(1 / T, 2)} Hz`, 2.9, 0, -0.4, FREQ);
        hud.set('a', `lines ${fmt(1 / T, 2)} Hz apart, ${fmt(T / tau, 2)} of them before the curve reaches zero at 1/τ = ${fmt(1 / tau)} Hz`); hud.set('b', T / tau > 10 ? 'almost a continuous curve: X(f) = τ · sinc(fτ)' : 'separate lines: a Fourier series');
      },
      leakage(S, t) {
        const s = state, N = 64, w = (i) => WINDOWS[s.win].w(i, N), f = (q) => Math.sin(TAU * s.f1 * q) , n = 900, R = 2.35, C = [0, 1.1], a = TAU * t / 16, P = (q, h) => { const p = TAU * q - Math.PI / 2 + 0.7 * Math.sin(a); return [C[0] + R * Math.cos(p), C[1] + R * Math.sin(p), 0.75 + 0.6 * h]; };
        const pts = [], wn = [], W = (q) => w(q * (N - 1)); for (let i = 0; i <= n; i++) pts.push(...P(i / n, f(i / n) * W(i / n))); for (let i = 0; i <= 200; i++) wn.push(...P(i / 200, W(i / 200))); S.ring.set(pts); S.win.set(s.win === 'rect' ? [] : wn); S.base.set(samples(0, 1, 121).flatMap((q) => P(q, 0)));
        const e0 = P(0, f(0) * W(0)), e1 = P(1, f(1) * W(1)), gap = Math.abs(f(1) * W(1) - f(0) * W(0)), slope = Math.abs(Math.cos(TAU * s.f1) - 1) * W(0); S.seam.segments(gap > 0.01 ? [...e0, ...e1] : []); S.ends[0].set(...e0); S.ends[1].set(...e1);
        const re = Float64Array.from({ length: N }, (_, i) => f(i / N) * w(i)), im = new Float64Array(N); let g = 0; for (let i = 0; i < N; i++) g += w(i) / N; fft(re, im); let pk = 0; const A = []; for (let q = 0; q <= 24; q++) { const v = (q ? 2 : 1) * Math.hypot(re[q], im[q]) / (N * g); A.push(v); pk = Math.max(pk, v); const near = Math.abs(q - s.f1) < 1; S.bars.set(q, -4.8 + 0.4 * q, -2.1, 0.24, 1.5 * v, ctx.cssVar(near ? FREQ : BAD), -2.3); } S.bars.done(25);
        k.say('j', gap > 0.05 ? 'the ends do not meet' : slope > 0.05 ? 'they meet, but with a kink' : 'the ends meet', 0, C[1], 2.75, gap > 0.05 ? BAD : GOOD); k.say('f', 'cycles per record', 0, -2.1, -3.05); for (const q of [0, 5, 10, 15, 20]) k.say(`t${q}`, String(q), -4.8 + 0.4 * q, -2.1, -2.62);
        const on = Math.abs(s.f1 - Math.round(s.f1)) < 0.02, spill = 100 * (1 - A.reduce((q, v, i) => q + (Math.abs(i - s.f1) <= 2 ? v * v : 0), 0) / A.reduce((q, v) => q + v * v, 0)); hud.set('a', `${fmt(s.f1)} cycles, ${WINDOWS[s.win].label.toLowerCase()} window: tallest bar ${fmt(pk, 2)} (true amplitude 1)`); hud.set('b', on && s.win === 'rect' ? 'one bar, nothing leaks ✓' : `${fmt(spill, 2)} % of the energy lands more than two bars away`, spill < 1 ? 'good' : 'bad');
        const Pn = 2048, pr = new Float64Array(Pn), pi = new Float64Array(Pn); for (let i = 0; i < N; i++) pr[i] = f(i / N) * w(i); fft(pr, pi); const x = [], y = []; for (let i = 0; i <= 24 * Pn / N; i++) { x.push(i * N / Pn); y.push(Math.max(-80, 20 * Math.log10(2 * Math.hypot(pr[i], pi[i]) / (N * g) + 1e-9))); } plots.a.draw({ xlim: [0, 24], ylim: [-80, 5], cursor: s.f1, series: [{ x, y, color: FREQ, label: 'the same in dB, between the bars too vs cycles per record' }] });
      },
      uncert(S, t) {
        const s = state, sf = 1 / (4 * Math.PI * s.sig), xs = samples(-5.2, 5.2, 1200), T = (x) => x * 6 / 5.2, F = (x) => 6 + x * 7 / 5.2, Zt = 1.35, Zf = -2.1, env = (q) => Math.exp(-q * q / (4 * s.sig * s.sig)), h = Math.min(1.75, 1.75 * Math.sqrt(s.sig / 0.5)); S.x.set(xs, xs.map((x) => 0.95 * env(T(x)) * Math.cos(TAU * s.fc * T(x) - TAU * t / 4)), 0, Zt); S.f.set(xs, xs.map((x) => h * Math.exp(-((F(x) - s.fc) ** 2) / (4 * sf * sf))), 0, Zf);
        axes[0].set(-5.3, 5.5, 0, Zt - 1.15, [-4, -2, 0, 2, 4].map((q) => [q * 5.2 / 6, String(q).replace('-', '−')]), 't (s)'); axes[1].set(-5.3, 5.5, 0, Zf, [0, 2, 4, 6, 8, 10, 12].map((q) => [(q - 6) * 5.2 / 7, String(q)]), 'f (Hz)'); const a = s.sig * 5.2 / 6, b = sf * 5.2 / 7, c = (s.fc - 6) * 5.2 / 7; span(S.wt, -a, a, Zt + 1.15); span(S.wf, Math.max(-5.2, c - b), Math.min(5.2, c + b), Zf + h + 0.2);
        k.say('t', `lasts ± ${fmt(s.sig, 2)} s`, 0, 0, Zt + 1.42, PROBE); k.say('f', `pitch known to ± ${fmt(sf, 2)} Hz`, c > 1 ? c - Math.min(b, 2) - 1.5 : c + Math.min(b, 2) + 1.5, 0, Zf + h + 0.2, PROBE); hud.set('a', `σt · σf = ${fmt(s.sig, 2)} × ${fmt(sf, 2)} = 1/4π = 0.0796, always`); hud.set('b', `to tell two notes ${fmt(2 * sf, 2)} Hz apart, listen for about ${fmt(2 * s.sig, 2)} s`);
        const q = samples(0.05, 2.5, 200); plots.a.draw({ xlim: [0.05, 2.5], ylim: [0, 1.6], cursor: s.sig, series: [{ x: q, y: q.map((v) => 1 / (4 * Math.PI * v)), color: FREQ, label: 'spread in pitch σf (Hz) vs length σt (s)' }] });
      },
    };
    return {
      changed(id) { ctx.setClock(state.case === 'transform' && state.T <= 2 * state.tau ? 0 : DUR[state.case]); if (id !== '*') return; k.clear(); axes.forEach((a) => a.show(false)); for (const [c, S] of Object.entries(sets)) S.g.visible = c === state.case; },
      update() { draw[state.case](sets[state.case], time.t); },
      theme() { k.theme(); },
    };
  },
};
