// Two radars of the same model send the "same" pulse. The two pulses fly out, slide over each other in front, and
// what does not match lights up: that difference is the fingerprint. The pulses come from the full chain model.
import { DEFAULTS, run, integrate, measure } from '../fingerprint/model.js';
import { KITCAMS } from '../../lib/viz/kit.js';
import { createAir, COL, smooth, fmt, samples } from '../kit/air.js';

const D = 12, ns = 1e-9, us = 1e-6, PW = 0.25 * us, N = 260, H = 1.35, LANE = [1.75, 0], FRONT = -0.75, ZOOM = 4, INK = [COL.echo, COL.tx];

export default {
  id: 'twins', title: 'Two radars, one model', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { seedA: 1, seedB: 2, spread: 1.5, snr: 50 },
  cases: [{ id: 'twins', label: 'Two radars', plots: ['a'], idea: 'Two radars of the same model are built to send the same pulse. Lay one pulse on the other: they never match completely.', examples: [
    { id: 'same', label: 'The same radar twice: a match', controls: ['seedB'], set: { seedB: 1 } },
    { id: 'perfect', label: 'A perfect factory: no mark at all', controls: ['spread'], set: { spread: 0 } },
    { id: 'noise', label: 'Far away: noise hides the mark', controls: ['snr'], set: { snr: 16 } },
  ] }],
  controls: [
    { title: 'The two radars', items: [{ id: 'seedB', label: 'Serial number of the second', unit: '', min: 1, max: 30, step: 1 }, { id: 'spread', label: 'How much the parts vary', unit: '×', min: 0, max: 3, step: 0.1 }] },
    { title: 'More settings', fold: true, items: [{ id: 'seedA', label: 'Serial number of the first', unit: '', min: 1, max: 30, step: 1 }, { id: 'snr', label: 'Signal over noise', unit: 'dB', min: 5, max: 60, step: 1 }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: 'first radar' }, { id: 'b', label: 'second radar' }, { id: 'c', label: 'verdict' }, { id: 'scale', label: '' }],

  setup(ctx) {
    const { state, time, hud, plots } = ctx, air = createAir(ctx), radars = INK.map((color) => air.radar({ color })), pulse = INK.map((color) => air.trace({ color, max: N, opacity: 0.3, width: 2.6 })), diff = air.trace({ color: COL.bad, max: N, opacity: 0.5, width: 2 }); let key = '', W = null;
    const T1 = 0.3 * us, X0 = T1 - 0.05 * us, X1 = T1 + PW + 0.09 * us, ts = samples(X0, X1, N);                     // the piece of time that is drawn
    function wave(seed) {
      const P = { ...DEFAULTS, pw: PW, spread: state.spread, snr: state.snr, rise: 24 * ns, fall: 34 * ns, taud: 3 * us, fsadc: 1e9 }, z = integrate(P, seed, 1), clean = run(P, seed, { noise: false }).stages[9], s = z.stages[9], t = s.t || Array.from({ length: s.z.re.length }, (_, i) => i / s.fs), m = Array.from(s.z.re, (v, i) => Math.hypot(v, s.z.im[i]));
      const at = ts.map((q) => { let i = Math.min(t.length - 2, Math.max(0, Math.floor((q - t[0]) / (t[1] - t[0])))); const u = Math.min(1, Math.max(0, (q - t[i]) / (t[i + 1] - t[i]))); return m[i] + (m[i + 1] - m[i]) * u; });
      return { y: at, f: measure(clean.z, clean.t || t, P) };
    }
    return {
      update() {
        const s = state, k = JSON.stringify([s.seedA, s.seedB, s.spread, s.snr]); if (k !== key) { key = k; W = [wave(s.seedA), wave(s.seedB)]; }
        // 0–3 s fly out, 3–5 s slide to the front and grow, 5–11 s compare, then fade back to the start
        const t = time.t, fly = smooth(t / 3), join = smooth((t - 3) / 2), out = smooth((t - 11.2) / 0.8), w0 = 2.6, w1 = 9.2, show = smooth((t - 5) / 1.2) * (1 - out);
        radars.forEach((r, i) => { r.set(-5, 0, 0); r.group.position.z = LANE[i] - 0.1; const w = w0 + (w1 - w0) * join, cx = (-3.6 + 4.9 * fly) * (1 - join) + 0.1 * join, z = LANE[i] - 0.6 + (FRONT - LANE[i] + 0.6) * join, grow = smooth(t / 0.6) * (1 - out);
          pulse[i].set(ts.map((q) => cx + w * ((q - X0) / (X1 - X0) - 0.5)), W[i].y.map((v) => H * v * grow), -0.01 * i, z);
          air.say(`r${i}`, i ? `second, no. ${s.seedB}` : `first, no. ${s.seedA}`, -5, 0, LANE[i] - 0.4, INK[i]); });
        const d = W[0].y.map((v, i) => Math.abs(v - W[1].y[i])), w = w1; diff.set(ts.map((q) => 0.1 + w * ((q - X0) / (X1 - X0) - 0.5)), d.map((v) => Math.max(0.002, H * ZOOM * v * show)), 0, -2.3); diff.show(show > 0.02);
        air.say('d', show > 0.3 ? `the difference, ${ZOOM} times larger` : '', 0.1, 0, -2.55, COL.bad);
        const f = W.map((q) => q.f), say = (q) => `rises in ${fmt(q.rise / ns)} ns, falls in ${fmt(q.fall / ns)} ns, top sinks by ${fmt(100 * q.droop, 2)} %`, inPulse = d.filter((_, i) => ts[i] > T1 && ts[i] < T1 + PW + 0.05 * us), rms = Math.sqrt(inPulse.reduce((a, v) => a + v * v, 0) / inPulse.length), noise = 10 ** (-s.snr / 20), same = s.seedA === s.seedB || !s.spread;
        hud.set('a', say(f[0])); hud.set('b', say(f[1])); hud.set('c', same ? (s.spread ? 'the same radar: only noise is left' : 'identical parts: nothing to recognise') : rms > 1.6 * noise ? `they differ by ${fmt(100 * rms, 2)} %, more than the noise: two radars ✓` : 'the noise is as large as the difference: cannot tell from one pulse ✗', same ? '' : rms > 1.6 * noise ? 'good' : 'bad');
        hud.set('scale', 'Simulated pulses, 0.25 µs long; the spread between units is an illustrative value.');
        const x = ts.map((q) => (q - T1) / ns); plots.a.draw({ xlim: [x[0], x[N - 1]], ylim: [0, 1.2], series: [{ x, y: W[0].y, color: INK[0], width: 2.2, label: 'first pulse vs time (ns)' }, { x, y: W[1].y, color: INK[1], width: 2.2, label: 'second pulse' }] });
      },
      theme() { air.theme(); },
    };
  },
};
