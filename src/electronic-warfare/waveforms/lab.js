// Radar waveforms: what each one is for. First how a pulse is recognised: the echo slides over a copy of what was
// sent, and where the two agree their product adds up to a peak (plain pulse, chirp, Barker code). Then the
// situation each one wins or fails, with the measured signal on the ground right below the aircraft: two aircraft
// at the same distance (speed), a fighter behind its tanker (chirp), a drone beside a tanker (sidelobes).
import * as THREE from 'three';
import { rng } from '../../lib/random.js';
import { createAir, CAMS, COL, RX, FLOOR, clamp, fmt, samples } from '../kit/air.js';
import { KITCAMS } from '../../lib/viz/kit.js';
import { C0, BARKER13, waveform, echo, compress, metrics, spectrum, coupling, dopplerSpectrum } from './model.js';

const us = 1e-6, MHz = 1e6, LAM = 0.03, SLIDE = ['plain', 'chirp', 'barker'];
const W = 3.4, X0 = 0.6, M = 260;                                       // width of the drawn pulse, place of the copy, thin bars per pulse
const dB = (y) => { const m = Math.max(...y); return Array.from(y, (v) => Math.max(-60, 20 * Math.log10(Math.max(v / m, 1e-6)))); };
const range = (y, delay, fs) => Array.from(y, (_, i) => (i - delay) / fs * C0 / 2);

export default {
  id: 'waveforms', title: 'Radar waveforms', size: 6, plain: true, cam: 'near', cameras: { ...CAMS, flat: KITCAMS.flat }, duration: 14,
  defaults: { tau: 10 * us, B: 10 * MHz, weight: 'none', snr: 10, spec: false, Tms: 5, dv: 5, sep: 30, vt: 0, gap: 150, level: -25, wf: 'barker' },
  cases: [
    { id: 'plain', label: 'Plain pulse', cam: 'flat', plots: ['a', 'b'], idea: 'The radar slides the echo over a copy of its pulse. The more they overlap, the higher the output: a triangle as wide as the pulse.', examples: [
      { id: 'short', label: 'Short pulse: wide spectrum', controls: ['tau'], set: { tau: 1 * us, spec: true } },
      { id: 'long', label: 'Long pulse: narrow spectrum, fat triangle', controls: ['tau'], set: { tau: 20 * us, spec: true } },
      { id: 'noisy', label: 'Weak echo: compression lifts it', controls: ['snr'], set: { snr: -5 } },
    ] },
    { id: 'chirp', label: 'The chirp', cam: 'flat', set: { tau: 20 * us }, plots: ['a', 'b'], idea: 'A chirp changes its frequency along the pulse, so it matches its copy at one place only: long pulse in, short spike out.', examples: [
      { id: 'wide', label: 'More bandwidth: sharper spike', controls: ['B'], set: { B: 20 * MHz } },
      { id: 'hamming', label: 'Hamming weighting: low sidelobes', controls: ['weight'], set: { weight: 'hamming' } },
      { id: 'noisy', label: 'Buried in noise, compressed out', controls: ['snr'], set: { snr: -10 } },
    ] },
    { id: 'barker', label: 'Barker code', cam: 'flat', set: { tau: 13 * us }, plots: ['a', 'b'], idea: 'Thirteen chips, plus or minus. Lined up with their copy they all agree and add to 13; one step aside they cancel to 0 or 1.', examples: [
      { id: 'short', label: 'Shorter chips: finer range', controls: ['tau'], set: { tau: 3.25 * us } },
      { id: 'noisy', label: 'Noisy echo', controls: ['snr'], set: { snr: -5 } },
    ] },
    { id: 'formation', label: 'Split by speed', plots: ['a'], idea: 'Two aircraft side by side, at the same distance. Their echoes beat: wait for one full beat and you know there are two.', examples: [
      { id: 'merge', label: '1 m/s apart: too short a look', controls: ['dv', 'Tms'], set: { dv: 1 } },
      { id: 'longer', label: 'Look longer: they split', controls: ['dv', 'Tms'], set: { dv: 1, Tms: 25 } },
    ] },
    { id: 'refuel', label: 'Fighter and tanker', plots: [], idea: 'Same long pulse, same energy: without the chirp the pair is one long blob, with the chirp two spikes.', examples: [
      { id: 'narrow', label: 'Less bandwidth: they merge again', controls: ['B'], set: { B: 3 * MHz } },
      { id: 'coupling', label: 'Closing at 300 m/s: 6 m error', controls: ['vt'], set: { vt: 300 }, plots: ['a'] },
    ] },
    { id: 'masking', label: 'Drone beside a tanker', plots: [], idea: 'A strong echo leaves small false peaks around it, the sidelobes. A weak target next to it drowns in them.', examples: [
      { id: 'visible', label: 'Drone at −18 dB: visible', controls: ['level'], set: { level: -18 } },
      { id: 'chirp', label: 'Unweighted chirp: worse', controls: ['wf'], set: { wf: 'chirp' } },
      { id: 'hamming', label: 'Hamming chirp: drone reappears', controls: ['wf'], set: { wf: 'chirpH' } },
    ] },
  ],
  controls: [
    { title: 'Pulse', show: (s) => SLIDE.includes(s.case), items: [
      { id: 'tau', label: 'Length τ', unit: 'µs', k: 1e6, min: 0.5 * us, max: 40 * us, log: true },
      { id: 'B', label: 'Bandwidth B', unit: 'MHz', k: 1e-6, min: 1 * MHz, max: 30 * MHz, step: 0.5 * MHz, show: (s) => s.case === 'chirp' },
      { id: 'snr', label: 'Echo over noise', unit: 'dB', min: -15, max: 30, step: 1 },
      { id: 'weight', label: 'Filter weighting', type: 'segmented', options: [['none', 'None'], ['hamming', 'Hamming']], show: (s) => s.case === 'chirp' },
      { id: 'spec', label: 'Show the spectrum', type: 'check' },
    ] },
    { title: 'The pair', show: (s) => s.case === 'formation', items: [
      { id: 'dv', label: 'Speed difference', unit: 'm/s', min: 0.2, max: 15, step: 0.1 }, { id: 'Tms', label: 'Length of the look T', unit: 'ms', min: 1, max: 40, step: 0.5 },
    ] },
    { title: 'The pair', show: (s) => s.case === 'refuel', items: [
      { id: 'sep', label: 'Gap', unit: 'm', min: 5, max: 200, step: 1 }, { id: 'B', label: 'Chirp bandwidth', unit: 'MHz', k: 1e-6, min: 1 * MHz, max: 30 * MHz, step: 0.5 * MHz }, { id: 'vt', label: 'Closing speed', unit: 'm/s', min: 0, max: 600, step: 10 },
    ] },
    { title: 'Drone and tanker', show: (s) => s.case === 'masking', items: [
      { id: 'wf', label: 'Waveform', type: 'segmented', options: [['barker', 'Barker-13'], ['chirp', 'Chirp'], ['chirpH', 'Chirp + Hamming']] }, { id: 'level', label: 'Drone below tanker', unit: 'dB', min: -50, max: -5, step: 1 }, { id: 'gap', label: 'Gap', unit: 'm', min: 30, max: 600, step: 5 },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: 'pulse' }, { id: 'b', label: 'result' }, { id: 'scale', label: '' }],

  setup(ctx) {
    const { state, time, hud, plots } = ctx, air = createAir(ctx), memo = {}, once = (id, key, f) => { if (memo[id]?.key !== key) memo[id] = { key, v: f() }; return memo[id].v; };
    const rows = [0, 1, 2].map(() => air.bars({ n: M, depth: 0.42 })), out = air.trace({ y: -3, color: COL.vel, z: FLOOR + 0.05, opacity: 0.35 }), zero = air.curve({ max: 8, width: 1, color: '--ink-dim' }), tip = air.curve({ max: 1, width: 1.6, color: COL.vel, dashed: true }), at = [1.75, 0.6, -0.55], BASE = -2.45, TALL = 1.2; // heights of the three rows, and where the output stands
    const radar = air.radar(), jets = [air.jet(), air.jet({ color: '--c-F' })], waves = [air.wave(), air.wave()], look = air.strip({ color: COL.vel, opacity: 0.22 }), beat = air.trace({ y: -2.6, color: COL.echo }), back = air.trace({ y: -1.3, color: COL.ref, opacity: 0.16 }), sharp = air.trace({ y: -2.8, color: COL.echo }), drops = [0, 1].map(() => air.curve({ max: 1, width: 1.4, color: COL.target, dashed: true })), vec = [0, 1].map(() => air.vector(COL.vel)), floor = air.box({ color: COL.bad, opacity: 0.16 });

    // a pulse as M bars: complex value and colour of each
    const colour = new THREE.Color(), ink = (kind, i, v) => (kind === 'chirp' ? colour.setHSL(0.66 * (1 - i / (M - 1)), 0.85, 0.55) : colour.set(ctx.cssVar(kind === 'barker' && v < 0 ? COL.echo : COL.tx)));
    const drawnBT = () => clamp(state.B * state.tau / 10, 2, 40);          // sweeps drawn, fewer than the real ones
    const shape = (kind, i) => { const u = (i + 0.5) / M - 0.5; if (kind === 'plain') return [1, 0]; if (kind === 'barker') return [BARKER13[Math.floor((u + 0.5) * 13)], 0]; const ph = Math.PI * drawnBT() * u * u; return [Math.cos(ph), Math.sin(ph)]; };

    function slide() {
      const kind = state.case, pulse = once('p', `${kind},${kind === 'chirp' ? drawnBT() : 0}`, () => Array.from({ length: M }, (_, i) => shape(kind, i))), H = 0.42, wt = (i) => (kind === 'chirp' && state.weight === 'hamming' ? 0.54 - 0.46 * Math.cos(2 * Math.PI * i / (M - 1)) : 1);
      const lagAt = (t) => 1.25 - 2.5 * clamp((t - 0.5) / 11.5), lag = lagAt(time.t), n = Math.round(lag * M), dx = W / M;                // lag in pulse lengths: the echo comes from the right and leaves to the left
      const corr = once('c', `${kind},${kind === 'chirp' ? drawnBT() : 0},${state.weight}`, () => { let top = 0; const xs = [], ys = []; for (let k = -Math.round(1.25 * M); k <= 1.25 * M; k += 2) { let a = 0, b = 0; for (let i = Math.max(0, k); i < Math.min(M, M + k); i++) { const [p, q] = pulse[i], [r, s] = pulse[i - k], w = wt(i); a += w * (p * r + q * s); b += w * (q * r - p * s); } const m = Math.hypot(a, b); xs.push(k / M); ys.push(m); top = Math.max(top, m); } return { xs, ys: ys.map((v) => v / top) }; });
      const bar = (row, i, x, v, col, h = H) => { const z = at[row]; rows[row].set(i, x, 0, dx * 1.02, Math.abs(v) * h, col, v >= 0 ? z : z - Math.abs(v) * h); };
      let k = 0;
      for (let i = 0; i < M; i++) { const [v] = pulse[i], x = X0 + (i - M / 2 + 0.5) * dx, c = ink(kind, i, v); bar(0, i, x + lag * W, v, c); bar(1, i, x, v, c); }
      for (let i = Math.max(0, n); i < Math.min(M, M + n); i++) { const [p, q] = pulse[i], [r, s] = pulse[i - n], g = wt(i) * (p * r + q * s); bar(2, k++, X0 + (i - M / 2 + 0.5) * dx, g, colour.set(ctx.cssVar(g >= 0 ? COL.vel : COL.bad))); }
      rows[0].done(); rows[1].done(); rows[2].done(k); zero.segments([...at, BASE].flatMap((z) => [-3.2, 0.3, z, 5.8, 0.3, z]));
      const px = (l) => X0 + l * W, seen = corr.xs.map((l, i) => [px(l), l >= lag ? TALL * corr.ys[i] : 0]); out.set(seen.map((p) => p[0]), seen.map((p) => p[1]), 0, BASE);
      const j = clamp(Math.round((lag + 1.25) / 2.5 * (corr.xs.length - 1)), 0, corr.xs.length - 1), y = corr.ys[j]; tip.segments([px(lag), -0.3, at[2] - H, px(lag), -0.3, BASE + TALL * y]);
      air.say('e', 'the echo, sliding through ←', -4.7, 0, at[0], COL.tx); air.say('c', 'the copy of the pulse', -4.7, 0, at[1]); air.say('m', 'echo × copy: green agrees', -4.7, 0, at[2], COL.vel); air.say('o', 'all added up: the output', -4.7, 0, BASE + 0.28, COL.vel); air.say('v', `${Math.round(100 * y)} %`, px(lag) + 0.3, 0, BASE + 0.2 + TALL * y, COL.vel);
      // the real numbers, in the charts
      const Bw = kind === 'chirp' ? state.B : kind === 'barker' ? 13 / state.tau : 1 / state.tau, fs = Math.min(600 / state.tau, Math.max(8 * Bw, 40 / state.tau));
      const R = once('r', [kind, state.tau, state.B, state.snr, state.weight].join(), () => {
        const p = waveform(kind, { tau: state.tau, B: kind === 'chirp' ? state.B : 0 }, fs), L = 3 * p.n, w = kind === 'chirp' ? state.weight : 'none', clean = echo(p, [{ delay: p.n, amp: 10 ** (state.snr / 20) }], L, fs), solo = compress(clean, p, w), rn = rng(5), g = () => Math.sqrt(-2 * Math.log(1 - rn())) * Math.cos(2 * Math.PI * rn()) / Math.SQRT2, x = { re: clean.re.map((v) => v + g()), im: clean.im.map((v) => v + g()) };
        return { t: samples(0, L / fs / us, L), x: Array.from(x.re), y: dB(compress(x, p, w)), solo: dB(solo), r: range(solo, p.n, fs), m: metrics(solo), S: spectrum(p, fs, 512) };
      });
      if (state.spec) { const span = Math.min(fs / 2, 3 * Bw) / MHz; plots.a.draw({ xlim: [-span, span], ylim: [-50, 3], series: [{ x: R.S.f.map((f) => f / MHz), y: R.S.dB, color: COL.beam, width: 2.2, label: `spectrum of the pulse (dB): about ${fmt(Bw / MHz)} MHz wide vs frequency (MHz)` }] }); }
      else plots.a.draw({ xlim: [0, R.t[R.t.length - 1]], series: [{ x: R.t, y: R.x, color: COL.ref, width: 1.2, label: `received, with noise ${state.snr >= 0 ? 'below' : 'above'} the echo vs time (µs)` }] });
      const win = Math.min(R.r[R.r.length - 1], Math.max(4 * C0 / Bw, 200)); plots.b.draw({ xlim: [-win, win], ylim: [-50, 3], series: [{ x: R.r, y: R.y, color: COL.vel, width: 1.8, label: 'output (dB) vs distance from the target (m)' }, { x: R.r, y: R.solo, color: '--ink', width: 1.2, dash: [4, 3], label: 'without noise' }] });
      hud.set('a', `${fmt(state.tau / us)} µs long, ${fmt(Bw / MHz)} MHz wide: resolution c/2B = ${fmt(C0 / 2 / Bw)} m`);
      hud.set('b', `${Bw * state.tau > 1.5 ? `${fmt(Bw * state.tau)} times shorter after the filter` : 'no shorter after the filter'}${kind === 'plain' ? '' : `; sidelobes ${fmt(R.m.psl)} dB`}`, kind === 'plain' ? '' : 'good');
      hud.set('scale', kind === 'chirp' ? `Colour is frequency. Drawn with ${fmt(drawnBT() / 2, 2)} waves at most; the real pulse sweeps ${fmt(state.B * state.tau)} of them.` : kind === 'barker' ? 'Orange is +, blue is −: the wave turned upside down.' : 'Only the outline of the pulse is drawn, not the thousands of waves in it.');
    }

    function formation() {
      const f = 2 * state.dv / LAM / 1e3, T = 40, now = (time.t / 12 % 1) * T, Tb = 1 / f, amp = (t) => Math.abs(Math.cos(Math.PI * f * t)), X = (t) => RX + t / T * 11, split = state.Tms >= Tb, xj = 3;
      radar.set(RX, 1); [[0.5, 40], [1.9, 40 + state.dv]].forEach(([y, v], i) => { const jx = RX + Math.sqrt(64 - (y - 1) ** 2); jets[i].set(jx, y, { size: 0.6, drop: false }); waves[i].object.visible = true; waves[i].set({ t: time.t, at: [RX, 1], P: [jx - RX, y - 1], C: 2, T: 0.5, V: [-0.05 * (i ? 1 + state.dv / 12 : 1), 0], sent: i ? 0 : 1, echo: 0.8 }); vec[i].set([jx, y, 0.05], [-1, 0, 0], v / 40); air.say(`j${i}`, `${fmt(v)} m/s`, jx + 0.2, y + (i ? 0.7 : -0.55), 0.2, i ? '--c-F' : COL.target); });
      const ts = samples(0, now, 300); beat.set(ts.map(X), ts.map((t) => 1.25 * amp(t))); look.set(RX, X(state.Tms), -3.1, -1.9); air.say('l', `the look: ${fmt(state.Tms)} ms`, RX + 1.2, -3.5, FLOOR, COL.vel); air.say('b', `one beat: ${fmt(Tb)} ms`, clamp(X(Tb), RX + 1, 5), -1.55, FLOOR + 1.45, COL.echo); air.say('s', 'strength of the two echoes together', 3.6, -3.5, FLOOR, COL.echo); if (Tb < T) drops[0].segments([X(Tb), -1.9, FLOOR + 0.03, X(Tb), -3.1, FLOOR + 0.03]); else drops[0].segments([]);
      const prf = 10e3, N = Math.round(state.Tms * 1e-3 * prf), D = once('d', `${N},${state.dv}`, () => dopplerSpectrum([80 / LAM, 2 * (40 + state.dv) / LAM], N, prf, 1024)); plots.a.draw({ xlim: [15, 65 + state.dv], ylim: [0, 1.15], series: [{ x: D.f.map((q) => q * LAM / 2), y: D.A, color: COL.echo, width: 2.4, label: 'the echo sorted by speed vs speed (m/s)' }], markers: [40, 40 + state.dv].map((x) => ({ x, y: 1.07, color: COL.target, r: 4 })) });
      hud.set('a', `beat ${fmt(1000 * f)} Hz = 2 × ${fmt(state.dv)} m/s ÷ 3 cm`); hud.set('b', split ? 'one beat fits in the look: two aircraft ✓' : `the look is shorter than one beat (${fmt(Tb)} ms): one aircraft ✗`, split ? 'good' : 'bad'); hud.set('scale', `A look of ${fmt(state.Tms)} ms splits speeds ${fmt(LAM / 2 / state.Tms * 1e3)} m/s apart: λ/2T. Slowed down 300 times.`);
    }

    // a pair in range: the aircraft above, what the receiver gives below, on the same scale (m per unit)
    function refuel() {
      const tau = 20 * us, fs = Math.max(4 * state.B, 40e6), fd = 2 * state.vt / LAM, res = C0 / 2 / state.B, S = Math.max(8, 1.6 * state.sep / 4), X = (m) => -1.2 + m / S, err = coupling(fd, tau, state.B);
      const D = once('f', `${state.B},${state.sep},${state.vt}`, () => {
        const go = (kind, d) => { const p = waveform(kind, { tau, B: state.B }, fs), L = Math.round(1.6 * p.n), o = Math.round(0.3 * p.n), y = compress(echo(p, [{ delay: o, amp: 1, fd: d }, { delay: o + Math.round(2 * state.sep / C0 * fs), amp: 0.8, fd: d }], L, fs), p), m = Math.max(...y), r = range(y, o, fs), a = [], b = []; r.forEach((q, i) => { if (Math.abs(X(q)) < 6.3) { a.push(X(q)); b.push(y[i] / m); } }); return [a, b]; };
        return { chirp: go('chirp', fd), plain: go('plain', 0) };
      });
      const e = 0.9 + 0.1 * Math.sin(5 * time.t); jets[0].set(X(0), 0.6, { size: 0.55 }); jets[1].set(X(state.sep), 0.6, { size: 0.85 }); waves[0].object.visible = true; waves[0].set({ t: time.t + 30, at: [RX, 0.6], P: [14, 0], C: 3, T: 5, burst: 2.6, echo: 0 });
      back.set(D.plain[0], D.plain[1].map((v) => 0.75 * v * e)); sharp.set(D.chirp[0], D.chirp[1].map((v) => 1.3 * v * e)); [0, state.sep].forEach((m, i) => drops[i].segments([X(m), 0.6, FLOOR + 0.02, X(m), -2.8, FLOOR + 0.02]));
      air.say('j0', 'fighter', X(0), 0.6, 0.6, COL.target); air.say('j1', `tanker, ${state.sep} m behind`, X(state.sep) + 0.5, 0.6, 0.85, '--c-F'); air.say('p', 'plain pulse: one blob, 3 km long', -3.4, -1.3, FLOOR + 1.1); air.say('q', `${fmt(state.B / MHz)} MHz chirp`, -3.6, -2.8, FLOOR - 0.25, COL.echo); air.say('u', `one square = ${fmt(S)} m`, 3.4, -3.4, FLOOR);
      const vs = samples(0, 600, 61); plots.a.draw({ xlim: [0, 600], cursor: state.vt, series: [{ x: vs, y: vs.map((v) => -coupling(2 * v / LAM, tau, state.B)), color: COL.tx, width: 2.2, label: 'how much too close the chirp reads (m) vs closing speed (m/s)' }] });
      const ok = state.sep > res; hud.set('a', `20 µs in both; the chirp resolves c/2B = ${fmt(res)} m`); hud.set('b', `${ok ? `${state.sep} m apart: two spikes ✓` : `${state.sep} m apart is less than that: one spike ✗`}${state.vt ? `, read ${fmt(-err)} m too close` : ''}`, ok && !state.vt ? 'good' : 'bad'); hud.set('scale', state.vt ? 'Dashed: where the aircraft really are. The Doppler shift looks like a small extra delay.' : 'Dashed: where the aircraft really are.');
    }

    function masking() {
      const kind = state.wf === 'barker' ? 'barker' : 'chirp', tau = (kind === 'barker' ? 1.3 : 13) * us, S = Math.max(50, state.gap / 4), X = (m) => -1.8 + m / S;
      const D = once('m', `${state.wf},${state.gap},${state.level}`, () => { const fs = 40 * MHz, p = waveform(kind, { tau, B: 10 * MHz }, fs), d = Math.round(2 * state.gap / C0 * fs), o = Math.round(1.05 * p.n), L = 2 * p.n + d + 200, w = state.wf === 'chirpH' ? 'hamming' : 'none', y = compress(echo(p, [{ delay: o, amp: 1 }, { delay: o + d, amp: 10 ** (state.level / 20) }], L, fs), p, w), m = metrics(compress(echo(p, [{ delay: o, amp: 1 }], L, fs), p, w)), r = range(y, o, fs), v = dB(y), a = [], b = []; r.forEach((q, i) => { if (Math.abs(X(q)) < 6.3) { a.push(X(q)); b.push(v[i]); } }); return { a, b, psl: m.psl }; });
      const h = (v) => 2.3 * clamp((v + 55) / 55), vis = state.level > D.psl + 1, e = 0.03 * Math.sin(5 * time.t); jets[1].set(X(0), 0.8, { size: 0.95 }); jets[0].set(X(state.gap), 0.8, { size: 0.26, alpha: vis ? 1 : 0.3 }); waves[0].object.visible = true; waves[0].set({ t: time.t + 30, at: [RX, 0.8], P: [14, 0], C: 3, T: 5, burst: 1.6, echo: 0 });
      sharp.set(D.a, D.b.map((v) => h(v) * (1 + e))); floor.set(-6.4, 6.4, -3.1, -2.5, FLOOR + h(D.psl), FLOOR + h(D.psl) + 0.01); drops[0].segments([X(0), 0.8, FLOOR + 0.02, X(0), -2.8, FLOOR + 0.02]); drops[1].segments([X(state.gap), 0.8, FLOOR + 0.02, X(state.gap), -2.8, FLOOR + 0.02]);
      air.say('j1', 'tanker', X(0), 0.8, 0.9, '--c-F'); air.say('j0', `drone, ${state.gap} m behind`, X(state.gap), 0.8, 0.45, vis ? COL.target : COL.bad); air.say('fl', `sidelobes reach ${fmt(D.psl)} dB`, 3.3, -2.5, FLOOR + h(D.psl) + 0.25, COL.bad); air.say('d', `drone ${state.level} dB`, X(state.gap) + 0.2, -2.8, FLOOR + h(Math.max(state.level, D.psl)) + 0.3, vis ? COL.vel : COL.bad); air.say('u', `one square = ${fmt(S)} m`, 3.4, -3.6, FLOOR);
      hud.set('a', state.wf === 'barker' ? 'Barker-13: sidelobes fixed at 1/13' : state.wf === 'chirp' ? 'plain chirp: high sidelobes, −13 dB' : 'chirp with a Hamming filter: low sidelobes, spike 1.5 times wider'); hud.set('b', vis ? 'the drone stands above the sidelobes: seen ✓' : 'the drone is hidden among the sidelobes ✗', vis ? 'good' : 'bad'); hud.set('scale', 'Height is in dB: every 20 dB down is ten times less voltage.');
    }

    const views = { plain: slide, chirp: slide, barker: slide, formation, refuel, masking };
    return {
      changed(id) {
        if (id !== '*') return; const c = state.case; air.clear(); radar.hide(); for (const j of jets) j.hide(); for (const o of [...rows, out, look, beat, back, sharp, floor]) o.show(false); for (const l of [zero, tip, ...drops]) l.segments([]); for (const w of waves) w.object.visible = false; for (const v of vec) v.group.visible = c === 'formation';
        ctx.setClock(SLIDE.includes(c) ? 14 : c === 'formation' ? 12 : 10);
      },
      update() { views[state.case](); },
      theme() { air.theme(); },
    };
  },
};
