// Range and speed together. Pulse after pulse fills a table on the ground below the aircraft: across it is the
// distance, down a column runs the beat, which gives the speed. Then the finished map, with each spot under its
// aircraft, and the price of the pulse rate: distance and speed cannot both be read honestly.
import { cmap } from '../../lib/viz/colormap.js';
import { rng } from '../../lib/random.js';
import { dopplerSpectrum } from '../waveforms/model.js';
import { createAir, CAMS, COL, RX, FLOOR, clamp, mod, fmt, samples } from '../kit/air.js';
import { C0, dopplerShift, vUnamb, rUnamb, apparentVelocity, apparentRange, dv } from './model.js';

const km = 1e3, us = 1e-6, sinc2 = (x) => (Math.abs(x) < 1e-9 ? 1 : (Math.sin(Math.PI * x) / (Math.PI * x)) ** 2);
const Y1 = 0.35, Y0 = -3.1;                                            // the table and the map on the ground, back and front
const NAMES = ['A', 'B', 'C'], INK = [COL.target, '--c-F', COL.vel], LANE = [2.3, 1.4, 3.2];
const signed = (v) => `${v > 0 ? '+' : ''}${fmt(v)}`;

export default {
  id: 'doppler', title: 'Range and speed', size: 6, plain: true, cam: 'high', cameras: { ...CAMS, high: { pos: [0, -9.6, 8.2], target: [0, 0, -0.6] } }, duration: 16,
  defaults: { v: 20, f0: 10, R: 7 * km, prf: 10e3, N: 64, tau: 1 * us, R1: 8 * km, v1: 40, R2: 12 * km, v2: -20, R3: 5 * km, v3: 0, trueR: 20 * km, trueV: 100 },
  cases: [
    { id: 'dashboard', label: 'Build the table', plots: ['a', 'b'], idea: 'Each pulse fills one row. Across a row, the bright column is the distance; down the column, the stripes are the beat, and the beat is the speed.', examples: [
      { id: 'more', label: 'More pulses: a sharper speed', controls: ['N'], set: { N: 256 } },
      { id: 'fold', label: 'Too fast: the speed is wrong', controls: ['v', 'prf'], set: { v: 120 } },
      { id: 'band', label: '3 GHz: a slower beat', controls: ['f0'], set: { f0: 3 } },
    ] },
    { id: 'rdmap', label: 'The finished map', plots: [], idea: 'Every aircraft becomes a spot: its place across is the distance, its place in depth is the speed. The spots sharpen as pulses add up.', examples: [
      { id: 'close', label: 'Same distance, split by speed', controls: ['R2', 'v2'], set: { R2: 8 * km, v2: 25 } },
      { id: 'far', label: 'C too far: its spot is misplaced', controls: ['R3', 'prf'], set: { R3: 21 * km } },
      { id: 'lowprf', label: 'Fewer pulses per second: A too fast', controls: ['prf'], set: { prf: 3e3 } },
    ] },
    { id: 'ambiguity', label: 'The dilemma', plots: ['a'], idea: 'More pulses per second make the honest range shorter and the honest speed wider. One slider, two limits, opposite ways.', examples: [
      { id: 'inside', label: 'Inside both limits', set: { trueR: 10 * km, trueV: 40 } },
      { id: 'raise', label: 'More pulses: the distance is wrong', controls: ['prf'], set: { prf: 20e3 } },
      { id: 'lower', label: 'Fewer pulses: the speed is wrong', controls: ['prf'], set: { prf: 4e3, trueR: 10 * km } },
    ] },
  ],
  controls: [
    { title: 'Aircraft', show: (s) => s.case === 'dashboard', items: [
      { id: 'v', label: 'Closing speed', unit: 'm/s', min: -200, max: 200, step: 1 }, { id: 'R', label: 'Distance', unit: 'km', k: 1e-3, min: 1 * km, max: 11 * km, step: 100 },
    ] },
    { title: 'Aircraft', show: (s) => s.case === 'ambiguity', items: [
      { id: 'trueR', label: 'True distance', unit: 'km', k: 1e-3, min: 2 * km, max: 58 * km, step: 500 }, { id: 'trueV', label: 'True closing speed', unit: 'm/s', min: -280, max: 280, step: 5 },
    ] },
    { title: 'Radar', items: [
      { id: 'prf', label: 'Pulses per second (PRF)', unit: 'kHz', k: 1e-3, min: 2.5e3, max: 40e3, step: 100 },
      { id: 'N', label: 'Pulses in one look', unit: '', min: 8, max: 256, step: 8, show: (s) => s.case !== 'ambiguity' },
    ] },
    { title: 'The three aircraft', fold: true, show: (s) => s.case === 'rdmap', items: NAMES.flatMap((n, i) => [
      { id: `R${i + 1}`, label: `${n}: distance`, unit: 'km', k: 1e-3, min: 1 * km, max: 22 * km, step: 100 }, { id: `v${i + 1}`, label: `${n}: closing speed`, unit: 'm/s', min: -200, max: 200, step: 1 }]) },
    { title: 'More radar settings', fold: true, items: [
      { id: 'f0', label: 'Carrier frequency', unit: 'GHz', min: 1, max: 35, step: 0.5 }, { id: 'tau', label: 'Pulse length', unit: 'µs', k: 1e6, min: 0.3 * us, max: 5 * us, log: true, show: (s) => s.case !== 'ambiguity' },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: 'distance' }, { id: 'b', label: 'speed' }, { id: 'c', label: 'the radar' }, { id: 'scale', label: '' }],

  setup(ctx) {
    const { state, time, hud, plots } = ctx, air = createAir(ctx), radar = air.radar(), jets = INK.map((color) => air.jet({ color })), ghost = air.jet({ color: COL.bad }), wave = air.wave({ from: [RX, 1.4] });
    const table = air.print({ nx: 240, ny: 256, smooth: false }), map = air.print({ nx: 240, ny: 128 }), frame = air.curve({ max: 40, width: 1.4, color: '--ink-dim' }), pick = air.box({ color: COL.vel, opacity: 0.05 });
    const tie = INK.map((color) => air.curve({ max: 2, width: 1.6, color, dashed: true })), vec = INK.map(() => air.vector(COL.vel)), gvec = air.vector(COL.bad), rule = air.curve({ max: 80, width: 1.4, color: '--ink-dim' });
    const honest = [air.strip(), air.strip()], mark = [air.box({ color: COL.target, opacity: 0.9 }), air.box({ color: COL.bad, opacity: 0.9 }), air.box({ color: COL.target, opacity: 0.9 }), air.box({ color: COL.bad, opacity: 0.9 })];
    const ring = (x0, x1, y0, y1, extra = []) => frame.segments([[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0], ...extra].flatMap(([a, b, c, d]) => [a, b, FLOOR + 0.03, c, d, FLOOR + 0.03]));
    // closing speeds point at the radar (left)
    const arrow = (vc, x, y, v, size) => vc.set([x, y, 0.02], [v > 0 ? -1 : 1, 0, 0], Math.abs(v) * size); let painted = '';

    function build() {
      const f0 = state.f0 * 1e9, lam = C0 / f0, N = state.N, kf = clamp(time.t / 13) * N, k = Math.floor(kf), fd = dopplerShift(state.v, f0), turn = fd / state.prf, dR = C0 * state.tau / 2 / km, x = RX + state.R / km, vu = vUnamb(state.prf, f0), va = apparentVelocity(state.v, state.prf, f0), X1 = RX + 12;
      radar.set(RX, 1.4); jets[0].set(x, 1.4, { heading: state.v >= 0 ? Math.PI : 0 }); arrow(vec[0], x, 1.4, state.v, 0.02); wave.set({ t: time.t + 9, P: [x - RX, 0], C: 9, T: 1.4, burst: 0.7 });
      const key = [N, k, turn, dR, state.R].join(); if (key !== painted) {
        painted = key; const r = rng(7), noise = Array.from({ length: 1024 }, () => r() - 0.5);
        table.paint((i, j, rgb) => { const p = Math.floor((255 - j) / 256 * N); if (p >= k) return 0; const d = Math.abs((i + 0.5) / 20 - state.R / km), a = Math.max(0, 1 - d / Math.max(dR, 0.1)) * Math.cos(2 * Math.PI * turn * p) + 0.16 * noise[(i * 37 + p * 101) % 1024]; cmap('field', 0.5 + 0.48 * a, rgb); return 0.95; });
      }
      table.place(RX, X1, Y0, Y1); ring(RX, X1, Y0, Y1); const w = Math.max(dR, 0.1), yk = Y1 + (Y0 - Y1) * kf / N; pick.set(x - w, x + w, Y0, Y1, FLOOR, FLOOR + 0.12); tie[0].segments([x, 1.4, 0, x, yk, FLOOR + 0.03]);
      air.say('r', 'across: distance →', RX + 1.5, Y0 - 0.4, FLOOR); air.say('p1', 'pulse 1', RX - 0.8, Y1, FLOOR); air.say('pn', `pulse ${N}`, RX - 0.8, Y0 + 0.1, FLOOR); air.say('c', 'down the column: the beat', x + (x > 3 ? -2.3 : 2.3), Y0 - 0.4, FLOOR, COL.vel); air.say('v', `${signed(state.v)} m/s`, x, 1.4, 0.75, COL.vel);
      const ps = samples(0, N - 1, N), T = 1e3 / state.prf; plots.a.draw({ xlim: [0, N * T], ylim: [-1.2, 1.2], series: [{ x: ps.map((p) => p * T), y: ps.map((p) => (p < k ? Math.cos(2 * Math.PI * turn * p) : NaN)), color: COL.vel, width: 2, label: 'the column, pulse by pulse vs time (ms)' }] });
      const seen = Math.max(4, k), D = dopplerSpectrum([fd], seen, state.prf, 300); plots.b.draw({ xlim: [-vu, vu], ylim: [0, 1.15], series: [{ x: D.f.map((f) => f * lam / 2), y: D.A, color: COL.echo, width: 2.4, label: `its frequency, read as speed (m/s) after ${seen} pulses vs closing speed (m/s)` }], markers: [{ x: va, y: 1, color: Math.abs(state.v) > vu ? COL.bad : COL.vel, r: 6 }] });
      hud.set('a', `bright column at ${fmt(state.R / km)} km, ${fmt(dR * km)} m wide`); hud.set('b', Math.abs(state.v) > vu ? `reads ${signed(va)} m/s, really ${signed(state.v)}: beyond ±${fmt(vu)} m/s ✗` : `${signed(va)} m/s, known to ${fmt(dv(state.prf, seen, f0), 2)} m/s after ${seen} pulses ✓`, Math.abs(state.v) > vu ? 'bad' : 'good');
      hud.set('scale', `One square = 1 km. The ${N} pulses really take ${fmt(N * T)} ms.`);
    }

    function finished() {
      const f0 = state.f0 * 1e9, Ru = rUnamb(state.prf), vu = vUnamb(state.prf, f0), dR = C0 * state.tau / 2, U = 2 * km, N = state.N, k = Math.max(2, Math.round(clamp(time.t / 10) * N)), dV = dv(state.prf, k, f0), x1 = RX + Math.min(12, Ru / U), span = (x1 - RX) * U, yOf = (v) => (Y0 + Y1) / 2 + (Y1 - Y0) / 2 * v / vu;
      const tg = [[state.R1, state.v1], [state.R2, state.v2], [state.R3, state.v3]], ap = tg.map(([R, v]) => [apparentRange(R, state.prf), apparentVelocity(v, state.prf, f0)]);
      const key = ['m', N, k, state.prf, f0, state.tau, ...tg.flat()].join(); if (key !== painted) {
        painted = key; const r = rng(k + 3), noise = Array.from({ length: 2048 }, () => -Math.log(1 - r())), w = Math.max(dR, span / 240), pv = Array.from({ length: 128 }, (_, j) => ap.map(([, v]) => sinc2((-vu + 2 * vu * (j + 0.5) / 128 - v) / Math.max(dV, vu / 50)))), pr = Array.from({ length: 240 }, (_, i) => ap.map(([a]) => sinc2((span * (i + 0.5) / 240 - a) / w)));
        map.paint((i, j, rgb) => { let p = 2e-3 * N / k * noise[(i * 61 + j * 113) % 2048]; for (let q = 0; q < 3; q++) p += pr[i][q] * pv[j][q]; cmap('magma', clamp((10 * Math.log10(p) + 26) / 26), rgb); return 0.95; });
      }
      map.place(RX, x1, Y0, Y1); ring(RX, x1, Y0, Y1, [[RX, yOf(0), x1, yOf(0)]]); radar.set(RX, 2.3); wave.set({ t: time.t + 9, at: [RX, 2.3], P: [9.5, 0], C: 9, T: 1.4, burst: 0.7, echo: 0 });
      tg.forEach(([R, v], i) => {
        const x = RX + R / U, [a, w] = ap[i], X = RX + a / U, ok = R <= Ru && Math.abs(v) <= vu;
        jets[i].set(x, LANE[i], { size: 0.55, heading: v >= 0 ? Math.PI : 0, drop: false }); arrow(vec[i], x, LANE[i], v, 0.025); tie[i].segments([x, LANE[i], 0, X, yOf(w), FLOOR + 0.05]);
        air.say(`n${i}`, `${NAMES[i]}: ${signed(v)} m/s`, x, LANE[i], 0.62, INK[i]); air.say(`s${i}`, `${NAMES[i]}${ok ? '' : ' ✗'}`, X + 0.3, yOf(w) + 0.05, FLOOR + 0.05, ok ? INK[i] : COL.bad);
      });
      air.say('r', 'across: distance →', RX + 1.5, Y0 - 0.45, FLOOR); air.say('up', `${signed(vu)} m/s`, RX - 0.8, Y1, FLOOR); air.say('z', '0', RX - 0.5, yOf(0), FLOOR); air.say('dn', `${signed(-vu)} m/s`, RX - 0.8, Y0 + 0.1, FLOOR);
      hud.set('a', `honest up to ${fmt(Ru / km)} km`, tg.some(([R]) => R > Ru) ? 'bad' : 'good'); hud.set('b', `honest up to ±${fmt(vu)} m/s`, tg.some(([, v]) => Math.abs(v) > vu) ? 'bad' : 'good');
      hud.set('c', ap.map(([a, w], i) => `${NAMES[i]} at ${fmt(a / km)} km, ${signed(w)} m/s${tg[i][0] > Ru || Math.abs(tg[i][1]) > vu ? ' ✗' : ''}`).join(' · ')); hud.set('scale', `One square = ${U / km} km. ${k} of ${N} pulses: a spot is ${fmt(dR)} m by ${fmt(dV, 2)} m/s.`);
    }

    function dilemma() {
      const f0 = state.f0 * 1e9, Ru = rUnamb(state.prf) / km, vu = vUnamb(state.prf, f0), R = state.trueR / km, v = state.trueV, a = apparentRange(state.trueR, state.prf) / km, w = apparentVelocity(v, state.prf, f0), U = 5, x = RX + R / U, gx = RX + Math.max(0.7, a / U), badR = R > Ru, badV = Math.abs(v) > vu, X = (q) => 1 + q / 50, yr = -0.35, yv = -2.35, T = 1e6 / state.prf, rate = 80;
      radar.set(RX, 1.4); jets[0].set(x, 1.4, { heading: v >= 0 ? Math.PI : 0 }); arrow(vec[0], x, 1.4, v, 0.011); wave.set({ t: time.t + 40 * T / rate, P: [x - RX, 0], C: 0.2998 * rate / U, T: T / rate, burst: 0.4 });
      if (badR || badV) ghost.set(gx, 1.4, { heading: w >= 0 ? Math.PI : 0, alpha: 0.5 }); else ghost.hide(); arrow(gvec, gx, 1.4, badR || badV ? w : 0, 0.011); gvec.group.visible = badR || badV;
      honest[0].set(RX, Math.min(7, RX + Ru / U), yr - 0.32, yr + 0.32); honest[1].set(X(Math.max(-300, -vu)), X(Math.min(300, vu)), yv - 0.32, yv + 0.32);
      const s = [RX, yr, FLOOR + 0.03, 7, yr, FLOOR + 0.03, RX, yv, FLOOR + 0.03, 7, yv, FLOOR + 0.03]; for (let i = 0; i <= 12; i++) for (const y of [yr, yv]) s.push(RX + i, y - 0.12, FLOOR + 0.03, RX + i, y + 0.12, FLOOR + 0.03); rule.segments(s);
      const pin = (m, px, y, on = true) => { if (on) m.set(px - 0.05, px + 0.05, y - 0.3, y + 0.3, FLOOR, FLOOR + 0.35); else m.show(false); };
      pin(mark[0], x, yr); pin(mark[1], RX + a / U, yr, badR); pin(mark[2], X(v), yv); pin(mark[3], X(w), yv, badV);
      air.say('t', `really ${fmt(R)} km, ${signed(v)} m/s`, x, 1.4, 0.85, COL.target); air.say('g', badR || badV ? `radar says ${fmt(a)} km, ${signed(w)} m/s` : '', gx, 1.4, 1.25, COL.bad);
      air.say('l1', `distance: honest up to ${fmt(Ru)} km`, RX + 1.7, yr - 0.75, FLOOR, COL.vel); air.say('l2', `speed: honest up to ±${fmt(vu)} m/s`, 1, yv - 0.75, FLOOR, COL.vel); air.say('e1', '60 km', 7.1, yr + 0.55, FLOOR); air.say('e2', '−300', RX, yv + 0.6, FLOOR); air.say('e3', '+300 m/s', 7.1, yv + 0.6, FLOOR);
      const ps = samples(2.5, 40, 120); plots.a.draw({ xlim: [2.5, 40], ylim: [0, 160], cursor: state.prf / km, series: [{ x: ps, y: ps.map((p) => rUnamb(p * km) / km), color: COL.echo, width: 2.4, label: 'honest distance (km) vs pulses per second (thousands)' }, { x: ps, y: ps.map((p) => vUnamb(p * km, f0)), color: COL.beam, width: 2.4, label: 'honest speed (± m/s)' }] });
      hud.set('a', badR ? `${fmt(R)} km read as ${fmt(a)} km ✗` : `${fmt(R)} km ✓`, badR ? 'bad' : 'good'); hud.set('b', badV ? `${signed(v)} m/s read as ${signed(w)} m/s ✗` : `${signed(v)} m/s ✓`, badV ? 'bad' : 'good');
      hud.set('scale', `Honest distance × honest speed = cλ/8 = ${fmt(Ru * vu)} km·m/s, whatever the pulse rate.`);
    }

    const views = { dashboard: build, rdmap: finished, ambiguity: dilemma };
    return {
      changed(id) {
        if (id !== '*') return; const c = state.case; painted = ''; air.clear(); for (const j of [...jets, ghost]) j.hide(); for (const o of [table, map, pick, ...honest, ...mark]) o.show(false); for (const l of [frame, rule, ...tie]) l.segments([]); for (const q of [...vec, gvec]) q.group.visible = false;
        for (const q of c === 'rdmap' ? vec : [vec[0]]) q.group.visible = true; hud.show('c', c === 'rdmap'); ctx.setClock(c === 'dashboard' ? 16 : c === 'rdmap' ? 14 : 20);
      },
      update() { views[state.case](); },
      theme() { air.theme(); },
    };
  },
};
