// Convolution as something you can watch: turn one signal over, slide it across the other, and write down the shared
// area at every position. With numbers: a small tray of weights sliding over a row of blocks. And the theorem: the
// same result by multiplying the two spectra.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { fft } from '../../lib/dsp.js';
import { SIGS, grid, convAt, conv } from './model.js';

const FIX = '--c-B', SLIDE = '--c-I', AREA = '--c-v', OUT = '--c-E', OPTS = Object.entries(SIGS).map(([k, v]) => [k, v.label]), D = 12;
const SEQ = { x: [1, 2, 3, 2, 1, 0, -1, -2, -1], h3: [1, 1, 1], diff: [1, -1], echo: [1, 0, 0, 0.5] }, cache = {};
const outOf = (h, g) => (cache[h + g] ??= (() => { const tau = grid(6, 0.01), ts = grid(5, 0.02); return { ts, ys: ts.map((t) => convAt(SIGS[h].f, SIGS[g].f, t, tau)) }; })());

export default {
  id: 'convolution', title: 'Convolution', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { auto: true, t: -0.7, h: 'rect', g: 'gauss', k: 'h3', n: 4, wr: 1, wh: 1 },
  cases: [
    { id: 'steps', label: 'Two rectangles', set: { h: 'rect', g: 'rect' }, idea: 'Slide one rectangle across the other and write down, at every position, how much they overlap. That curve is their convolution.', examples: [
      { id: 'enter', label: 't = −0.7 s: 0.3 of overlap', controls: ['t'], set: { auto: false, t: -0.7 } },
      { id: 'full', label: 't = 0: one covers the other', controls: ['t'], set: { auto: false, t: 0 } },
      { id: 'wide', label: 'Different widths: a trapezoid', controls: ['wr', 'wh'], set: { wr: 1, wh: 2 } },
    ] },
    { id: 'pairs', label: 'Any pair', set: { h: 'rect', g: 'gauss' }, idea: 'It works with any two shapes: turn one over, slide it, multiply, take the area. The result is a blurred version of both.', examples: [
      { id: 'blur', label: 'Rectangle and Gaussian: soft edges', controls: ['h', 'g'], set: { h: 'rect', g: 'gauss' } },
      { id: 'gg', label: 'Two Gaussians: a wider one', controls: ['h', 'g'], set: { h: 'gauss', g: 'gauss' } },
      { id: 'charge', label: 'With an exponential: charging', controls: ['h', 'g'], set: { h: 'rect', g: 'exp' } },
      { id: 'flip', label: 'Ramp: see that it is turned over', controls: ['h', 'g'], set: { h: 'rect', g: 'ramp' } },
    ] },
    { id: 'discrete', label: 'With numbers', idea: 'With samples there is no integral: put the turned-over weights under the samples, multiply each pair, add up. Then move one place on.', examples: [
      { id: 'avg', label: 'Weights 1 1 1: smoothing', controls: ['n'], set: { k: 'h3', auto: false, n: 3 } },
      { id: 'diff', label: 'Weights 1 −1: only changes', controls: ['n'], set: { k: 'diff', auto: false, n: 4 } },
      { id: 'echo', label: 'Weights 1 0 0 ½: an echo', controls: ['n'], set: { k: 'echo', auto: false, n: 5 } },
    ] },
    { id: 'theorem', label: 'Convolution theorem', set: { h: 'rect', g: 'rect' }, idea: 'Sliding and adding in time is the same as simply multiplying the two spectra.', examples: [
      { id: 'rr', label: 'Two rectangles', controls: ['h', 'g'], set: { h: 'rect', g: 'rect' } },
      { id: 'rg', label: 'With a Gaussian: no ripples left', controls: ['h', 'g'], set: { h: 'rect', g: 'gauss' } },
    ] },
  ],
  controls: [
    { title: 'Signals', show: (s) => s.case === 'pairs' || s.case === 'theorem', items: [{ id: 'h', label: 'Fixed, h', type: 'select', options: OPTS }, { id: 'g', label: 'Sliding, g', type: 'select', options: OPTS }] },
    { title: 'Widths', show: (s) => s.case === 'steps', items: [{ id: 'wr', label: 'Fixed one', unit: 's', min: 0.3, max: 3, step: 0.1 }, { id: 'wh', label: 'Sliding one', unit: 's', min: 0.3, max: 3, step: 0.1 }] },
    { title: 'Weights', show: (s) => s.case === 'discrete', items: [{ id: 'k', label: 'h', type: 'segmented', options: [['h3', '1 1 1'], ['diff', '1 −1'], ['echo', '1 0 0 ½']] }] },
    { title: 'Sliding', show: (s) => s.case !== 'theorem', items: [
      { id: 'auto', label: 'Slide by itself', type: 'check' }, { id: 't', label: 'Position t', unit: 's', min: -4, max: 4, step: 0.05, show: (s) => !s.auto && s.case !== 'discrete' }, { id: 'n', label: 'Position n', unit: '', min: 0, max: 11, step: 1, show: (s) => !s.auto && s.case === 'discrete' },
    ] },
  ],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, time, hud } = ctx, k = createKit(ctx, { floor: -2.4 }), sets = {}, on = (id, make) => { const g = k.group(); sets[id] = { g, ...make(g) }; }, tr = (g, color, o = {}) => k.trace({ parent: g, color, max: 700, width: 3, opacity: 0.16, y: 0, z: 0, ...o });
    on('slide', (g) => ({ h: tr(g, FIX), s: tr(g, SLIDE), p: tr(g, AREA, { width: 0, opacity: 0.8 }), y: tr(g, OUT, { opacity: 0.25 }), ghost: k.curve({ parent: g, max: 520, width: 1.4, color: '--ink-dim', dashed: true }), dot: k.ball({ parent: g, r: 0.12, color: OUT, shadow: 0 }), pin: k.curve({ parent: g, max: 1, width: 1.4, color: '--ink-dim', dashed: true }) }));
    on('discrete', (g) => ({ x: k.bars({ parent: g, n: 12, depth: 0.34 }), w: Array.from({ length: 4 }, () => k.block({ parent: g, size: [0.56, 0.34, 0.42], color: SLIDE })), y: k.bars({ parent: g, n: 12, depth: 0.34 }), tray: k.box({ parent: g, color: SLIDE, opacity: 0.08 }) }));
    on('theorem', (g) => ({ t: [FIX, SLIDE, OUT].map((c) => tr(g, c, { opacity: 0.25 })), f: [FIX, SLIDE, OUT].map((c) => tr(g, c, { opacity: 0.25 })), chk: k.curve({ parent: g, max: 420, width: 1.8, color: '--ink', dashed: true }) }));
    const axes = Array.from({ length: 6 }, () => k.axis()), tau = samples(-4, 4, 641), X = (t) => 1.25 * t, tk = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((q) => [X(q), fmt(q)]);

    function slide(S, hf, gf, ts, ys, t, note) {
      const hv = tau.map(hf), gv = tau.map((u) => gf(t - u)), top = Math.max(1, ...hv), Z = 0.45, H = 1.55 / top, Zo = -1.85, m = Math.max(...ys), Ho = 1.35 / m, xs = tau.map(X), pr = hv.map((v, i) => v * gv[i]), A = convAt(hf, gf, t, tau);
      S.h.set(xs, hv.map((v) => H * v), 0.25, Z); S.s.set(xs, gv.map((v) => H * v), 0, Z); S.p.set(xs, pr.map((v) => H * v), 0.12, Z); const i = ts.filter((v) => v <= t && Math.abs(v) <= 4), j0 = ts.findIndex((v) => v >= -4); S.y.set(i.length > 1 ? i.map(X) : [X(-4), X(-4)], i.length > 1 ? i.map((_, q) => Ho * ys[j0 + q]) : [0, 0], 0, Zo);
      S.ghost.set(ts.flatMap((v, q) => (Math.abs(v) <= 4 ? [X(v), 0.02, Zo + Ho * ys[q]] : []))); S.dot.set(X(t), -0.05, Zo + Ho * A).glow(0.6); S.pin.segments([X(t), 0, Z, X(t), 0, Zo + Ho * A]); axes[0].set(X(-4.1), X(4.2), 0, Z, [], ''); axes[1].set(X(-4.1), X(4.2), 0, Zo, tk, 't (s)');
      k.say('h', 'fixed: h', -4.3, 0.25, Z + 1.75, FIX); k.say('g', 'turned over and sliding: g', clamp(X(t), -3.5, 3.6), 0, Z + 1.85 - (Math.abs(X(t) + 4.3) < 2 ? -0.3 : 0), SLIDE); k.say('o', 'shared area at every position', 3.7, 0, Zo + 1.5, OUT); hud.set('a', `at t = ${fmt(t, 2)} s the shared area is ${fmt(A, 2)}`); hud.set('b', note);
    }
    const draw = {
      steps(t0) { const a = state.wr, b = state.wh, ts = grid(5, 0.02), t = state.auto ? -3.6 + 7.2 * clamp(t0 / (D - 1)) : state.t, d = Math.abs(t); slide(sets.slide, (u) => (Math.abs(u) <= a / 2 ? 1 : 0), (u) => (Math.abs(u) <= b / 2 ? 1 : 0), ts, ts.map((q) => Math.max(0, Math.min(a, b, (a + b) / 2 - Math.abs(q)))), t, d > (a + b) / 2 ? 'they do not touch: 0' : d <= Math.abs(a - b) / 2 + 1e-9 ? 'one inside the other: the most they can share' : `${t < 0 ? 'entering' : 'leaving'}: shared width (${fmt(a)} + ${fmt(b)})/2 − ${fmt(d, 2)} = ${fmt((a + b) / 2 - d, 2)}, height 1`); },
      pairs(t0) { const { h, g } = state, { ts, ys } = outOf(h, g), t = state.auto ? -3.6 + 7.2 * clamp(t0 / (D - 1)) : state.t; slide(sets.slide, SIGS[h].f, SIGS[g].f, ts, ys, t, { 'gauss+gauss': 'the squares of the widths add: √(0.3² + 0.3²) = 0.42 s', 'rect+exp': 'a capacitor that charges while the pulse lasts, then discharges', 'rect+gauss': 'the straight sides of the rectangle become slopes', 'rect+ramp': 'turned over, its low end enters first and its tall end last: slow rise, sudden drop' }[`${h}+${g}`] || 'the result is longer and smoother than either'); },
      discrete(t0) {
        const S = sets.discrete, x = SEQ.x, h = SEQ[state.k], y = conv(x, h), L = y.length, u = clamp(t0 / (D - 0.8)) * (L - 0.01), n = state.auto ? Math.floor(u) : Math.min(state.n, L - 1), px = (i) => -4.1 + 0.78 * i, Zx = 1.75, Zy = -1.9, c = (v) => ctx.cssVar(v), terms = []; const s = 0.3;
        for (let i = 0; i < 12; i++) { const v = x[i]; S.x.set(i, px(i), 0, 0.5, s * Math.abs(v || 0), c(FIX), v < 0 ? Zx + s * v : Zx); k.say(`x${i}`, v === undefined ? '' : fmt(v), px(i), 0, Zx + (v < 0 ? 0.2 : s * v + 0.2), FIX); } S.x.done(12);
        S.w.forEach((b, j) => { const i = n - j, v = h[j], in_ = v !== undefined; if (!in_) { b.show(false); k.say(`w${j}`, ''); k.say(`p${j}`, ''); return; } b.set(px(i), 0, 0.7).glow(v ? 0.25 : 0); b.fade(v ? 1 : 0.35); k.say(`w${j}`, `× ${fmt(v)}`, px(i), -0.4, 0.7); const xv = x[i]; if (xv !== undefined) { terms.push(`${v < 0 ? '(−1)' : fmt(v)}·${xv < 0 ? `(${fmt(xv)})` : fmt(xv)}`); k.say(`p${j}`, `= ${fmt(v * xv)}`, px(i), 0, 0.22, AREA); } else k.say(`p${j}`, ''); });
        S.tray.set(px(n - h.length + 1) - 0.36, px(n) + 0.36, -0.26, 0.26, 0.43, 0.97); const sy = state.k === 'h3' ? 0.16 : 0.24; for (let i = 0; i < 12; i++) { const v = i <= n ? y[i] : 0; S.y.set(i, px(i), 0, 0.5, sy * Math.abs(v || 0), c(i === n ? AREA : OUT), v < 0 ? Zy + sy * v : Zy); k.say(`y${i}`, i <= n && v !== undefined ? fmt(v) : '', px(i), 0, Zy + (v < 0 ? 0.2 : sy * v + 0.2), i === n ? AREA : OUT); } S.y.done(12); axes[0].set(px(-0.8), px(11.6), 0, Zx, [], ''); axes[1].set(px(-0.8), px(11.6), 0, Zy, [], ''); k.say('lx', 'x', -5.1, 0, Zx + 0.1, FIX); k.say('lw', 'weights h', -5.4, 0, 0.7, SLIDE); k.say('ly', 'y', -5.1, 0, Zy + 0.1, OUT);
        hud.set('a', `y[${n}] = ${terms.join(' + ')} = ${fmt(y[n])}`); hud.set('b', { h3: 'three neighbours added: bumps are smoothed', diff: 'each sample minus the one before: where nothing changes, zero', echo: 'the sample itself plus half of the one three places before' }[state.k]);
      },
      theorem() {
        const S = sets.theorem, { h, g } = state, N = 1024, d = 0.02, ts = Array.from({ length: N }, (_, i) => (i - N / 2) * d), { ys } = outOf(h, g), yt = ts.map((t) => { const i = Math.round((t + 5) / 0.02); return i >= 0 && i < ys.length ? ys[i] : 0; }), sig = [ts.map(SIGS[h].f), ts.map(SIGS[g].f), yt], sp = sig.map((v) => { const re = Float64Array.from(v), im = new Float64Array(N); fft(re, im); return Array.from({ length: N }, (_, i) => { const q = (i + N / 2) % N; return Math.hypot(re[q], im[q]) * d; }); }), C = [-3.8, 0, 3.8], W = 1.35, prod = sp[0].map((v, i) => v * sp[1][i]), it = ts.map((_, i) => i).filter((i) => Math.abs(ts[i]) <= 2.5), fr = (i) => (i - N / 2) / (N * d), jf = ts.map((_, i) => i).filter((i) => Math.abs(fr(i)) <= 4);
        for (let q = 0; q < 3; q++) { const m = Math.max(...sig[q]), M = Math.max(...sp[q]); S.t[q].set(it.map((i) => C[q] + ts[i] / 2.5 * W), it.map((i) => 1.35 * sig[q][i] / m), 0, 0.7); const v = q < 2 ? sp[q] : prod, n = Math.max(...v); S.f[q].set(jf.map((i) => C[q] + fr(i) / 4 * W), jf.map((i) => 1.35 * v[i] / n), 0, -1.7); axes[q].set(C[q] - W - 0.1, C[q] + W + 0.2, 0, 0.7, [], q === 2 ? 't' : ''); axes[3 + q].set(C[q] - W - 0.1, C[q] + W + 0.2, 0, -1.7, [], q === 2 ? 'f' : ''); if (q === 2) S.chk.set(jf.flatMap((i) => [C[2] + fr(i) / 4 * W, -0.03, -1.7 + 1.35 * sp[2][i] / M])); }
        k.say('a', 'slide over', -1.9, 0, 1.3); k.say('b', '=', 1.9, 0, 1.3); k.say('c', '×', -1.9, 0, -1.05); k.say('d', '=', 1.9, 0, -1.05); k.say('h', 'h(t)', C[0] - 1.1, 0, 2.1, FIX); k.say('g', 'g(t)', C[1] - 1.1, 0, 2.1, SLIDE); k.say('y', 'convolution', C[2] - 1, 0, 2.25, OUT); k.say('H', '|H(f)|', C[0] - 1.1, 0, -0.35, FIX); k.say('G', '|G(f)|', C[1] - 1.1, 0, -0.35, SLIDE); k.say('Y', '|H| · |G|', C[2] - 1.1, 0, -0.35, OUT);
        const e = Math.max(...jf.map((i) => Math.abs(prod[i] - sp[2][i]))) / Math.max(...prod); hud.set('a', `h ∗ g ↔ H · G: the product and the spectrum of the convolution (dashed) agree within ${fmt(100 * e, 1)} %`, 'good'); hud.set('b', g === 'gauss' ? 'the Gaussian is zero where the ripples of the other one are: they disappear' : 'where one of the two is zero the product is zero: a filter can only take away');
      },
    };
    return {
      changed(id) { ctx.setClock(state.case === 'theorem' || !state.auto ? 0 : D); if (id !== '*') return; const c = state.case; k.clear(); axes.forEach((a) => a.show(false)); sets.slide.g.visible = c === 'steps' || c === 'pairs'; sets.discrete.g.visible = c === 'discrete'; sets.theorem.g.visible = c === 'theorem'; },
      update() { draw[state.case](time.t); },
      theme() { k.theme(); },
    };
  },
};
