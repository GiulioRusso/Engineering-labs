// Filters: a window that slides over a dirty signal and averages what it covers; a gate that lets only some
// frequencies through; the Gaussian, which has the same shape in time and in frequency; and a filter built tap by tap.
import { createKit, KITCAMS, clamp, mix, fmt, samples, smooth, sway } from '../../lib/viz/kit.js';
import { fft, gaussian } from '../../lib/dsp.js';
import { kernel, convSame, response, mask, applyMask, maskImpulse, fir } from './model.js';

const DIRTY = '--c-ref', OUT = '--c-B', FILT = '--c-I', STOP = '--c-north', PASS = '--c-v', FS = 512, N = 1024, ts = Array.from({ length: N }, (_, i) => i / FS), g0 = gaussian(4), NOISE = Array.from({ length: N }, () => g0());
const clean = ts.map((t) => (((t * 2) % 1) < 0.5 ? 1 : -1)), signal = (sn, hum) => ts.map((t, i) => clean[i] + hum * Math.sin(2 * Math.PI * 60 * t) + sn * NOISE[i]);
const spec = (x) => { const re = Float64Array.from(x, (v, i) => v * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1)))), im = new Float64Array(N); fft(re, im); return Array.from({ length: 300 }, (_, k) => 4 * Math.hypot(re[k], im[k]) / N); }, dB = (v) => Math.max(-80, 20 * Math.log10(v + 1e-9));
const D = 12, I0 = 200, W = 620, T0 = I0 / FS, xt = (i) => -5 + 10 * (i - I0) / W, idx = Array.from({ length: W + 1 }, (_, i) => I0 + i);

export default {
  id: 'filtering', title: 'Filtering', size: 6, plain: true, cam: 'front', cameras: KITCAMS, duration: D,
  defaults: { kern: 'gauss', M: 31, mk: 'brick', fc: 20, order: 2, sig: 4, sn: 0.15, hum: 0.5, ftype: 'lowpass', ffc: 20, ffc2: 80, taps: 101 },
  cases: [
    { id: 'kernel', label: 'Smoothing in time', idea: 'Slide a window along a dirty signal and write down the average of what it covers. Fast wiggles cancel out; the price is that sharp edges become slopes.', plots: ['h'], examples: [
      { id: 'rect', label: 'All samples count the same', controls: ['kern', 'M'], set: { kern: 'rect' } },
      { id: 'long', label: 'A long window: clean but blurred', controls: ['M'], set: { M: 101 } },
      { id: 'short', label: 'A short window: the hum gets through', controls: ['M'], set: { M: 5 } },
    ] },
    { id: 'mask', label: 'Masking the spectrum', idea: 'Let the low frequencies through a gate and stop the others. If the gate closes too sharply, the edges of the signal start to ring.', plots: ['m'], examples: [
      { id: 'brick', label: 'A vertical gate: it rings', controls: ['mk', 'fc'], set: { mk: 'brick', fc: 10 } },
      { id: 'butter', label: 'A gentle slope: almost no ringing', controls: ['mk', 'order'], set: { mk: 'butter', order: 2 } },
      { id: 'steep', label: 'A steep slope: it rings again', controls: ['mk', 'order'], set: { mk: 'butter', order: 10 } },
    ] },
    { id: 'gauss', label: 'Gaussian', idea: 'The Gaussian is the same bell in time and in frequency: when one gets narrower the other gets wider. No ripples anywhere.', plots: [], examples: [
      { id: 'narrow', label: 'Narrow in time, wide in frequency', controls: ['sig'], set: { sig: 2 } },
      { id: 'wide', label: 'Wide in time, narrow in frequency', controls: ['sig'], set: { sig: 15 } },
    ] },
    { id: 'fir', label: 'FIR design', idea: 'A digital filter is a row of weights. The more weights you allow, the sharper the border between what passes and what stops.', plots: ['o'], examples: [
      { id: 'hp', label: 'High-pass: keep the hum', controls: ['ftype', 'ffc'], set: { ftype: 'highpass', ffc: 40 } },
      { id: 'bp', label: 'Band-pass around the hum', controls: ['ftype', 'ffc', 'ffc2'], set: { ftype: 'bandpass', ffc: 45, ffc2: 75 } },
      { id: 'few', label: 'Only 15 weights: a vague border', controls: ['taps'], set: { taps: 15 } },
    ] },
  ],
  controls: [
    { title: 'Window', show: (s) => s.case === 'kernel', items: [{ id: 'M', label: 'Length', unit: 'samples', min: 3, max: 151, step: 2 }, { id: 'kern', label: 'Weights', type: 'segmented', options: [['rect', 'All equal'], ['gauss', 'Gaussian']] }] },
    { title: 'Gate', show: (s) => s.case === 'mask', items: [{ id: 'fc', label: 'Closes at', unit: 'Hz', min: 2, max: 100, step: 1 }, { id: 'mk', label: 'Shape', type: 'segmented', options: [['brick', 'Vertical'], ['butter', 'Butterworth']] }, { id: 'order', label: 'Steepness (order n)', unit: '', min: 1, max: 12, step: 1, show: (s) => s.mk === 'butter' }] },
    { title: 'Bell', show: (s) => s.case === 'gauss', items: [{ id: 'sig', label: 'Width in time σt', unit: 'ms', min: 1, max: 30, step: 0.5 }] },
    { title: 'Filter', show: (s) => s.case === 'fir', items: [
      { id: 'taps', label: 'Weights (taps)', unit: '', min: 5, max: 201, step: 2 }, { id: 'ffc', label: 'Border', unit: 'Hz', min: 2, max: 140, step: 1 }, { id: 'ffc2', label: 'Upper border', unit: 'Hz', min: 5, max: 145, step: 1, show: (s) => s.ftype === 'bandpass' },
      { id: 'ftype', label: 'Lets through', type: 'segmented', options: [['lowpass', 'Low'], ['highpass', 'High'], ['bandpass', 'A band']] },
    ] },
    { title: 'Dirt in the signal', fold: true, items: [{ id: 'sn', label: 'Noise σ', unit: '', min: 0, max: 1, step: 0.01 }, { id: 'hum', label: '60 Hz hum', unit: '', min: 0, max: 1, step: 0.01 }] },
  ],
  plots: ['h', 'm', 'o'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, time, hud, plots } = ctx, k = createKit(ctx, { floor: -2.4 }), sets = {}, on = (id, make) => { const g = k.group(); sets[id] = { g, ...make(g) }; }, tr = (g, color, o = {}) => k.trace({ parent: g, color, max: 700, width: 2.6, opacity: 0.12, y: 0, z: 0, ...o });
    on('kernel', (g) => ({ x: tr(g, DIRTY, { width: 1.8 }), y: tr(g, OUT, { width: 3 }), ideal: k.curve({ parent: g, max: 700, width: 1.4, color: '--ink-dim', dashed: true }), h: tr(g, FILT, { opacity: 0.45, width: 2.4 }), win: k.box({ parent: g, color: FILT, opacity: 0.07 }), dot: k.ball({ parent: g, r: 0.11, color: FILT, shadow: 0 }), pin: k.curve({ parent: g, max: 1, width: 1.4, color: FILT, dashed: true }) }));
    on('mask', (g) => ({ bars: k.bars({ parent: g, n: 120, depth: 0.3 }), gate: tr(g, PASS, { opacity: 0.16 }), y: tr(g, OUT, { width: 3 }), ideal: k.curve({ parent: g, max: 700, width: 1.4, color: '--ink-dim', dashed: true }) }));
    on('gauss', (g) => ({ h: tr(g, FILT, { opacity: 0.35 }), H: tr(g, PASS, { opacity: 0.35 }), y: tr(g, OUT, { width: 3 }), x: k.curve({ parent: g, max: 700, width: 1.2, color: DIRTY }), wt: k.curve({ parent: g, max: 3, width: 2, color: '--ink' }), wf: k.curve({ parent: g, max: 3, width: 2, color: '--ink' }), hum: k.curve({ parent: g, max: 1, width: 1.8, color: STOP, dashed: true }) }));
    on('fir', (g) => ({ bars: k.bars({ parent: g, n: 201, depth: 0.25 }), H: tr(g, PASS, { opacity: 0.2, width: 3 }), lines: k.bars({ parent: g, n: 120, depth: 0.25 }) }));
    const axes = [k.axis(), k.axis(), k.axis()], tk = [0.5, 0.75, 1, 1.25, 1.5].map((q) => [xt(q * FS), fmt(q)]), memo = {}, once = (id, key, f) => (memo[id]?.key === key ? memo[id].v : ((memo[id] = { key, v: f() }).v)), dirty = () => once('x', `${state.sn},${state.hum}`, () => { const x = signal(state.sn, state.hum); return { x, S: spec(x) }; });
    const span = (c, a, b, z) => c.segments([a, 0, z, b, 0, z, a, 0, z - 0.09, a, 0, z + 0.09, b, 0, z - 0.09, b, 0, z + 0.09]), px = idx.map(xt), pf = (f) => -5 + f / 15, fx = samples(0, 150, 400), F = 0.55;

    const draw = {
      kernel(S, t) {
        const { x } = dirty(), h = once('h', `${state.kern},${state.M}`, () => kernel(state.kern, state.M)), y = once('y', `${state.kern},${state.M},${state.sn},${state.hum}`, () => convSame(x, h)), Zx = 1.05, Zy = -1.35, u = clamp(t / (D - 0.8)), c = Math.round(I0 + W * u), m = (h.length - 1) / 2, hm = Math.max(...h);
        S.x.set(px, idx.map((i) => F * x[i]), 0.15, Zx); const q = idx.filter((i) => i <= Math.max(c, I0 + 1)); S.y.set(q.map(xt), q.map((i) => 0.75 * y[i]), 0, Zy); S.ideal.set(idx.flatMap((i) => [xt(i), 0.02, Zy + 0.75 * clean[i]])); S.h.set(h.map((_, i) => xt(c + i - m)), h.map((v) => 0.75 * v / hm), -0.25, Zx - 1.25); S.win.set(xt(c - m), xt(c + m), -0.25, 0.15, Zx - 1.25, Zx + 1.25); S.dot.set(xt(c), -0.05, Zy + 0.75 * y[c]).glow(0.6); S.pin.segments([xt(c), -0.05, Zx - 1.25, xt(c), -0.05, Zy + 0.75 * y[c]]); axes[0].set(-5.1, 5.2, 0, Zy, tk, 't (s)');
        k.say('x', 'dirty signal', -5.6, 0.15, Zx + 0.9, DIRTY); k.say('w', `window: ${fmt(1000 * state.M / FS, 2)} ms`, clamp(xt(c), -4, 4), 0, Zx + 1.45, FILT); k.say('y', 'average', -5.55, 0, Zy + 0.95, OUT); const a = -20 * Math.log10(response(h, 60 / FS) + 1e-9), e = 1000 * (state.kern === 'rect' ? state.M : state.M / 3) / FS; hud.set('a', `the 60 Hz hum comes out ${fmt(10 ** (a / 20), 2)} times smaller`, a > 26 ? 'good' : a < 10 ? 'bad' : ''); hud.set('b', `every edge now takes about ${fmt(e, 2)} ms`);
        plots.h.draw({ xlim: [0, 150], ylim: [-80, 3], cursor: 60, series: [{ x: fx, y: fx.map((f) => dB(response(h, f / FS))), color: FILT, label: 'what the window lets through (dB) vs frequency (Hz); the line marks the hum' }] });
      },
      mask(S, t) {
        const { x, S: X } = dirty(), fc = mix(110, state.fc, sway(t / D, 0.06, 0.3)), M = mask(state.mk, fc, state.order), y = applyMask(x, FS, M), Zf = 0.55, Zt = -1.3, sc = 1.35; let n = 0; for (let j = 1; j < 300 && n < 120; j += 2.5) { const a = Math.max(X[Math.floor(j)] || 0, X[Math.floor(j) + 1] || 0, X[Math.ceil(j) + 1] || 0), f = j * FS / N, g = M(f); S.bars.set(n++, pf(f), 0, 0.055, sc * Math.sqrt(Math.min(1.3, a)), ctx.cssVar(g > 0.5 ? OUT : STOP), Zf); } S.bars.done(n);
        S.gate.set(fx.map(pf), fx.map((f) => 1.75 * M(f)), -0.25, Zf); S.y.set(px, idx.map((i) => 0.72 * y[i]), 0, Zt); S.ideal.set(idx.flatMap((i) => [xt(i), 0.02, Zt + 0.72 * clean[i]])); axes[0].set(-5.1, 5.3, 0, Zf, [0, 20, 40, 60, 80, 100, 120, 140].map((q) => [pf(q), String(q)]), 'f (Hz)'); axes[1].set(-5.1, 5.3, 0, Zt - 1, tk, 't (s)');
        k.say('g', `gate at ${fmt(fc, 2)} Hz`, Math.min(3.5, pf(fc) + 0.9), -0.25, Zf + 1.95, PASS); k.say('h', 'hum', pf(60), 0, Zf + 1.15, fc > 60 ? OUT : STOP); k.say('y', 'what comes out', 4.2, 0, Zt + 1.05, OUT); const c = applyMask(clean, FS, M), i0 = FS, ov = Math.max(...c.slice(i0, i0 + 128)); hud.set('a', state.mk === 'brick' ? `everything below ${fmt(state.fc)} Hz passes, nothing above` : `passes 1/√(1 + (f/${fmt(state.fc)})^${2 * state.order})`); hud.set('b', `next to an edge a clean signal would reach ${fmt(ov, 3)} instead of 1`, ov > 1.1 ? 'bad' : 'good');
        const m = maskImpulse(FS, N, mask(state.mk, state.fc, state.order)), R = Math.min(400, 3000 / state.fc), j = m.map((_, i) => i).filter((i) => Math.abs((i - N / 2) / FS * 1000) <= R); plots.m.draw({ xlim: [-R, R], series: [{ x: j.map((i) => (i - N / 2) / FS * 1000), y: j.map((i) => m[i]), color: FILT, label: 'the same gate seen in time: how it spreads one tap vs time (ms)' }] });
      },
      gauss(S, t) {
        const s0 = state.sig, s = s0 * 2 ** (0.9 * Math.sin(2 * Math.PI * t / D)), sf = 1000 / (2 * Math.PI * s), Zt = 0.6, H = 1.4, xs = samples(-2.3, 2.3, 240), a = (v) => v / 2.3 * 60, b = (v) => (v + 2.3) / 4.6 * 150; S.h.set(xs.map((v) => v - 2.9), xs.map((v) => H * Math.exp(-(a(v) ** 2) / (2 * s * s))), 0, Zt); S.H.set(xs.map((v) => v + 2.9), xs.map((v) => H * Math.exp(-(b(v) ** 2) / (2 * sf * sf))), 0, Zt); const ws = s / 60 * 2.3, wf = Math.min(4.6, sf / 150 * 4.6); span(S.wt, -2.9 - ws, -2.9 + ws, Zt + H + 0.18); span(S.wf, 0.6, 0.6 + wf, Zt + H + 0.18); const fh = 0.6 + 60 / 150 * 4.6; S.hum.segments([fh, -0.05, Zt, fh, -0.05, Zt + H]);
        axes[0].set(-5.3, -0.5, 0, Zt, [-40, 0, 40].map((q) => [-2.9 + q / 60 * 2.3, fmt(q)]), 'ms'); axes[1].set(0.5, 5.3, 0, Zt, [0, 50, 100, 150].map((q) => [0.6 + q / 150 * 4.6, String(q)]), 'Hz'); axes[2].set(-5.1, 5.2, 0, -2.2, tk, 't (s)'); const { x } = dirty(), L = 2 * Math.ceil(4 * s / 1000 * FS) + 1, m = (L - 1) / 2, h = Array.from({ length: L }, (_, i) => Math.exp(-(((i - m) / FS * 1000) ** 2) / (2 * s * s))), q = h.reduce((v, w) => v + w, 0), y = convSame(x, h.map((v) => v / q)); S.x.set(idx.flatMap((i) => [xt(i), 0.05, -1.3 + 0.55 * x[i]])); S.y.set(px, idx.map((i) => 0.55 * y[i]), 0, -1.3);
        k.say('t', `in time: σt = ${fmt(s, 2)} ms`, -2.9, 0, Zt + H + 0.42, FILT); k.say('f', `in frequency: σf = ${fmt(sf, 2)} Hz`, 2.9, 0, Zt + H + 0.42, PASS); k.say('h', 'hum', fh + 0.3, 0, Zt + H - 0.25, STOP); hud.set('a', `σt · σf = ${fmt(s / 1000, 2)} s × ${fmt(sf, 2)} Hz = 1/2π, always`); const p = Math.exp(-(60 ** 2) / (2 * sf * sf)); hud.set('b', `${fmt(100 * p, 2)} % of the hum gets through`, p < 0.05 ? 'good' : p > 0.5 ? 'bad' : '');
      },
      fir(S, t) {
        const { ftype, ffc, ffc2, taps } = state, M = 2 * Math.round((mix(5, taps, smooth(t / 6)) - 1) / 2) + 1, h = fir(ftype, ffc, ffc2, FS, M), m = (M - 1) / 2, hm = Math.max(...h.map(Math.abs)), Zh = 1.35, Zf = -1.75, step = Math.min(0.12, 10 / taps), H = fx.map((f) => response(h, f / FS)), { x, S: X } = dirty(); h.forEach((v, i) => S.bars.set(i, (i - m) * step, 0, 0.7 * step, 1.05 * Math.abs(v) / hm, ctx.cssVar(v >= 0 ? FILT : STOP), v >= 0 ? Zh : Zh - 1.05 * Math.abs(v) / hm)); S.bars.done(M);
        S.H.set(fx.map(pf), H.map((v) => 1.7 * Math.min(1.1, v)), -0.2, Zf); let n = 0; for (let j = 1; j < 300 && n < 120; j += 2.5) { const a = Math.max(X[Math.floor(j)] || 0, X[Math.floor(j) + 1] || 0, X[Math.ceil(j) + 1] || 0), f = j * FS / N, g = response(h, f / FS); S.lines.set(n++, pf(f), 0, 0.055, 1.35 * Math.sqrt(Math.min(1.3, a)), ctx.cssVar(g > 0.5 ? OUT : STOP), Zf); } S.lines.done(n); axes[0].set(-5.1, 5.3, 0, Zf, [0, 20, 40, 60, 80, 100, 120, 140].map((q) => [pf(q), String(q)]), 'f (Hz)');
        k.say('h', `${M} weights`, -4.6, 0, Zh + 0.9, FILT); k.say('H', 'what passes', 4.5, 0, Zf + 1.95, PASS); hud.set('a', `border about 3.3 · ${FS}/${M} = ${fmt(3.3 * FS / M, 2)} Hz wide`); const p = response(h, 60 / FS); hud.set('b', `${fmt(100 * p, 2)} % of the 60 Hz hum gets through`); const y = convSame(x, h), q = idx.map((i) => i / FS); plots.o.draw({ xlim: [q[0], q[q.length - 1]], ylim: [-2, 2], series: [{ x: q, y: idx.map((i) => x[i]), color: DIRTY, label: 'in' }, { x: q, y: idx.map((i) => y[i]), color: OUT, label: 'out vs t (s)' }] });
      },
    };
    return {
      changed(id) { if (id !== '*') return; k.clear(); axes.forEach((a) => a.show(false)); for (const [c, S] of Object.entries(sets)) S.g.visible = c === state.case; ctx.setClock(D); },
      update() { draw[state.case](sets[state.case], time.t); },
      theme() { k.theme(); },
    };
  },
};
