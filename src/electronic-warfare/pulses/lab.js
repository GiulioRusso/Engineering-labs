// Measuring a distance with a pulse. One radar, one aircraft: a pulse runs out and back beside a stopwatch.
// Then two aircraft close together (resolution), pulse after pulse on a moving target (the range–time picture
// printed on the ground below it), and pulses sent before the first is back (range ambiguity).
import * as THREE from 'three';
import { cmap } from '../../lib/viz/colormap.js';
import { createAir, CAMS, COL, RX, FLOOR, clamp, mod, fmt, samples } from '../kit/air.js';
import { C0, echoDelay, resolution, overlap, eclipsed, unambiguous, apparent, pulsesInFlight, rangeAt } from './model.js';

const km = 1e3, us = 1e-6, CU = C0 * us / km;           // km per µs
const Y0 = 1.7, YN = -2.9;                              // the range–time picture on the ground: first and last row
const OTHER = '--c-F';                                  // the second aircraft

export default {
  id: 'pulses', title: 'Pulses', size: 6, plain: true, cam: 'near', cameras: CAMS, duration: 6,
  defaults: { R: 30 * km, tau: 2 * us, pri: 400 * us, dR: 500, R0: 10 * km, v: 300, tau2: 0.1 * us, pri2: 5e-3, N: 100, prf: 5000, T1: 40 * km, two: false, T2: 25 * km },
  cases: [
    { id: 'echo', label: 'Echo and range', idea: 'A radar measures distance with a stopwatch: every microsecond between pulse and echo is 150 m.', examples: [
      { id: 'far', label: 'Half as far: half the time', controls: ['R'], set: { R: 15 * km } },
      { id: 'long', label: 'Longer pulse: longer echo', controls: ['tau'], set: { tau: 20 * us } },
      { id: 'blind', label: 'Too close: echo hidden by the pulse', controls: ['R', 'tau'], set: { R: 3 * km, tau: 30 * us, pri: 100 * us } },
      { id: 'duty', label: 'High duty cycle', controls: ['tau', 'pri'], set: { R: 15 * km, tau: 30 * us, pri: 150 * us } },
    ] },
    { id: 'resolution', label: 'Two targets', idea: 'Two aircraft look like one when the pulse is longer than twice the gap between them.', examples: [
      { id: 'merge', label: '200 m apart: one blob', controls: ['dR', 'tau'], set: { dR: 200 } },
      { id: 'edge', label: 'Exactly cτ/2 apart', controls: ['dR', 'tau'], set: { dR: 300 } },
      { id: 'short', label: 'Shorter pulse splits them', controls: ['dR', 'tau'], set: { dR: 200, tau: 0.5 * us } },
    ] },
    { id: 'train', label: 'Pulse train', idea: 'Each pulse prints one line at the distance it measured. A moving target leaves a slanted track, and the slant is its speed.', examples: [
      { id: 'still', label: 'A target at rest: a straight track', controls: ['v'], set: { v: 0 } },
      { id: 'closing', label: 'Closing fast: slants the other way', controls: ['v'], set: { v: -600 } },
      { id: 'coarse', label: 'Longer pulse: a fat track', controls: ['tau2'], set: { tau2: 1 * us } },
    ] },
    { id: 'measure', label: 'Too many pulses', idea: 'If the next pulse leaves before the echo is back, the radar times the wrong pulse and sees the target too close.', examples: [
      { id: 'honest', label: 'Fewer pulses: the right distance', controls: ['prf'], set: { prf: 1500 } },
      { id: 'folded', label: '58 km reported as 1.8 km', controls: ['prf'], set: { prf: 8000, T1: 58 * km } },
      { id: 'both', label: 'Two targets, both wrong', controls: ['prf', 'T2'], set: { prf: 8000, T1: 58 * km, two: true, T2: 30 * km } },
    ] },
  ],
  controls: [
    { title: 'Aircraft', items: [
      { id: 'R', label: 'Distance', unit: 'km', k: 1e-3, min: 2 * km, max: 40 * km, step: 500, show: (s) => s.case === 'echo' },
      { id: 'dR', label: 'Gap between the two', unit: 'm', min: 50, max: 900, step: 10, show: (s) => s.case === 'resolution' },
      { id: 'T1', label: 'Distance', unit: 'km', k: 1e-3, min: 5 * km, max: 80 * km, step: 1000, show: (s) => s.case === 'measure' },
      { id: 'two', label: 'A second aircraft', type: 'check', show: (s) => s.case === 'measure' },
      { id: 'T2', label: 'Its distance', unit: 'km', k: 1e-3, min: 15 * km, max: 80 * km, step: 1000, show: (s) => s.case === 'measure' && s.two },
      { id: 'v', label: 'Speed (+ moving away)', unit: 'm/s', min: -800, max: 800, step: 10, show: (s) => s.case === 'train' },
      { id: 'R0', label: 'Start distance', unit: 'km', k: 1e-3, min: 2 * km, max: 30 * km, step: 1000, show: (s) => s.case === 'train' },
    ] },
    { title: 'Radar', items: [
      { id: 'tau', label: 'Pulse length τ', unit: 'µs', k: 1e6, min: 0.2 * us, max: 40 * us, log: true, show: (s) => s.case === 'echo' },
      { id: 'tau', label: 'Pulse length τ', unit: 'µs', k: 1e6, min: 0.2 * us, max: 5 * us, log: true, show: (s) => s.case === 'resolution' },
      { id: 'pri', label: 'Time between pulses (PRI)', unit: 'µs', k: 1e6, min: 100 * us, max: 600 * us, step: 10 * us, show: (s) => s.case === 'echo' },
      { id: 'prf', label: 'Pulses per second (PRF)', unit: 'Hz', min: 500, max: 10000, step: 100, show: (s) => s.case === 'measure' },
      { id: 'tau2', label: 'Pulse length', unit: 'µs', k: 1e6, min: 0.05 * us, max: 2 * us, log: true, show: (s) => s.case === 'train' },
      { id: 'N', label: 'Pulses', unit: '', min: 20, max: 200, step: 10, show: (s) => s.case === 'train' },
    ] },
  ],
  plots: [{ id: 'scope', title: 'Receiver', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: 'stopwatch' }, { id: 'b', label: 'distance' }, { id: 'c', label: 'the radar' }, { id: 'scale', label: '' }],

  setup(ctx) {
    const { state, time, hud, plots } = ctx, air = createAir(ctx), far0 = { from: [-20, 0], size: [14, 9], center: [0.6, -1], width: 1.6 };
    const radar = air.radar(), jets = [air.jet(), air.jet({ color: OTHER })], ghosts = [air.jet({ color: COL.bad }), air.jet({ color: COL.bad })];
    const near = [air.wave(), air.wave({ colors: [COL.tx, OTHER] })], far = [air.wave(far0), air.wave({ ...far0, colors: [COL.tx, OTHER] }), air.wave(far0)];
    const sight = air.curve({ max: 2, width: 1.2, color: '--ink-dim', dashed: true }), dial = air.dial({ ticks: [0, 0.25, 0.5, 0.75] }), honest = air.strip();
    // the range–time picture: one texel per (range, pulse)
    const NX = 256, NR = 200, tex = new THREE.DataTexture(new Uint8Array(NX * NR * 4), NX, NR); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.LinearFilter;
    const print = new THREE.Mesh(new THREE.PlaneGeometry(12, Y0 - YN), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })); print.position.set(0, (Y0 + YN) / 2, FLOOR + 0.02); print.userData.noFit = true; air.root.add(print);
    // a line made of blocks [start, width, height], ending at x1 and written only up to `now`
    function blocks(list, x1, now = Infinity) {
      const p = [[0, 0]]; for (const [a, w, h] of list) p.push([a, 0], [a, h], [a + w, h], [a + w, 0]); p.push([x1, 0]);
      const x = [], y = []; for (const [a, h] of p) { if (a > now) { x.push(now); y.push(y[y.length - 1]); break; } x.push(a); y.push(h); } return { x, y };
    }
    const unit = () => (state.case === 'measure' ? 8 : state.R <= 8 * km ? 1 : 4);     // km per square of the ground

    function echo() {
      const U = unit(), rate = 12.5 * U, R = state.R / km, x = RX + R / U, T = state.pri / us, tau = state.tau / us, now = mod(time.t * rate, T), dt = 2 * R / CU, blind = eclipsed(state.R, state.tau), full = 100 * U;
      radar.set(RX, 0); jets[0].set(x, 0); sight.segments([RX, 0, 0, x, 0, 0]);
      near[0].set({ t: time.t + 4 * T / rate, P: [R / U, 0], C: CU * rate / U, T: T / rate, burst: Math.max(0.35, CU * tau / U) });
      dial.set({ hand: now / full, sweep: Math.min(now, dt) / full, text: now >= dt ? `${fmt(dt)} µs → ${fmt(R)} km` : `${Math.round(now)} µs`, at: ['0', `${full / 4}`, `${full / 2}`, `${full * 3 / 4} µs`] });
      air.say('sq', `one square = ${U} km`, 3.6, -2.2, FLOOR); air.say('out', 'pulse going out', RX + 1.8, 1.9); air.say('in', 'echo coming back', RX + 1.8, -1.9);
      const start = Math.max(dt, tau), len = dt + tau - start;
      plots.scope.draw({ xlim: [0, T], ylim: [0, 1.15], cursor: now, series: [{ ...blocks([[0, tau, 1]], T, now), color: COL.tx, width: 2.4, label: 'sending (the receiver is off) vs time since the pulse left (µs)' }, { ...blocks(len > 0 && dt < T ? [[start, len, 0.75]] : [], T, now), color: COL.echo, width: 2.4, label: 'echo received' }] });
      hud.set('a', `${fmt(dt)} µs`); hud.set('b', `${fmt(dt)} µs × 0.3 km/µs ÷ 2 = ${fmt(R)} km`, 'good');
      hud.set('c', blind ? `misses the start of the echo: it is still sending (blind closer than ${fmt(resolution(state.tau) / km)} km) ✗` : dt > T ? 'has already sent the next pulse, and times that one ✗' : `hears it: the pulse is ${fmt(CU * tau)} km long ✓`, blind || dt > T ? 'bad' : 'good');
      hud.set('scale', `Slowed down: one second here is ${fmt(rate)} µs. The aircraft is drawn much too big.`);
    }

    function pair() {
      const U = 150, dx = state.dR / U, x0 = -0.9, tau = state.tau / us, gap = 2 * state.dR / km / CU, merged = overlap(state.dR, state.tau), P = x0 + 20;
      jets[1].set(x0, 0, { size: 0.6 }); jets[0].set(x0 + dx, 0, { size: 0.6 }); sight.segments([-7, 0, 0, x0 + dx, 0, 0]);
      const h = { t: time.t + 70 + 13 / 3, C: 3, T: 7, burst: Math.max(0.25, CU * tau * km / U) };
      far[0].set({ ...h, P: [P + dx, 0], echo: 0 }); far[1].set({ ...h, P: [P, 0], sent: 0 }); far[2].set({ ...h, P: [P + dx, 0], sent: 0, lane: 1.5 });
      air.say('r', '← to the radar', -5.8, 0.5); air.say('l1', 'echo of the first', -5.4, -0.8, 0, OTHER); air.say('l2', 'echo of the second', -5.4, -3.3, 0, COL.echo); air.say('gap', `gap ${state.dR} m`, x0 + dx / 2, 0.95); air.say('p', `pulse ${fmt(CU * tau * km)} m long`, -4.6, 1.95);
      const W = Math.max(8, 1.3 * (gap + tau)), xs = samples(-0.1 * W, W, 500), on = (x, a) => (x >= a && x <= a + tau ? 1 : 0);
      plots.scope.draw({ xlim: [-0.1 * W, W], ylim: [0, 2.3], series: [{ x: xs, y: xs.map((x) => on(x, 0) + on(x, gap)), color: '--ink', width: 3, label: 'what the receiver hears vs time (µs)' }, { x: xs, y: xs.map((x) => on(x, 0)), color: OTHER, width: 1.6, label: 'first echo' }, { x: xs, y: xs.map((x) => on(x, gap)), color: COL.echo, width: 1.6, label: 'second echo' }] });
      hud.set('a', `echoes ${fmt(gap)} µs apart, each ${fmt(tau)} µs long`); hud.set('b', `the smallest gap it can see is ${fmt(resolution(state.tau))} m`); hud.set('c', merged ? 'sees one target: the echoes overlap ✗' : 'sees two targets ✓', merged ? 'bad' : 'good');
      hud.set('scale', 'One square = 150 m. Slowed down millions of times.');
    }

    let printed = '';
    function train() {
      const N = state.N, res = resolution(state.tau2), reach = state.v * N * state.pri2, W = Math.max(240, Math.abs(reach) * 1.5 + 4 * res), kf = clamp(time.t / 18) * N, k = Math.min(N - 1, Math.floor(kf)), Yj = Y0 + 0.75;
      const at = (j) => rangeAt(0, state.v, j, state.pri2) - reach / 2, x = 12 * at(kf) / W;
      jets[0].set(x, Yj, { heading: state.v > 0 ? 0 : Math.PI }); far[0].set({ t: time.t + 40, P: [20 + x, 0], C: 5, T: 1.5, burst: 0.7, fade: 0.9 });
      const key = `${N},${state.v},${state.tau2},${kf >= N ? N : k}`; if (key !== printed) {
        printed = key; const d = tex.image.data, rgb = [0, 0, 0]; d.fill(0);
        for (let r = 0; r < NR; r++) {
          const j = Math.floor((NR - 1 - r) / NR * N); if (j > k || (j === k && kf < N)) continue; const c = at(j);
          for (let i = 0; i < NX; i++) { const m = ((i + 0.5) / NX - 0.5) * W; cmap('magma', 0.12 + 0.8 * Math.max(0, 1 - Math.abs(m - c) / Math.max(res, 1.2 * W / NX)), rgb); d.set([rgb[0] * 255, rgb[1] * 255, rgb[2] * 255, 235], 4 * (r * NX + i)); }
        } tex.needsUpdate = true;
      }
      sight.segments([x, Yj, 0, x, Y0 + (YN - Y0) * (k + 0.5) / N, FLOOR + 0.03]); print.visible = true;
      air.say('r', '← to the radar', -5.4, Y0 + 1.5); air.say('p1', 'pulse 1', -6.7, Y0 - 0.1, FLOOR); air.say('pn', `pulse ${N}`, -5.7, YN + 0.1, FLOOR); air.say('w', `one square = ${fmt(W / 12, 2)} m`, 4.6, YN - 0.35, FLOOR);
      const js = samples(0, N, 60), R = (j) => (state.R0 + rangeAt(0, state.v, j, state.pri2)) / km;
      plots.scope.draw({ xlim: [0, N * state.pri2], ylim: [Math.min(R(0), R(N)) - 0.05, Math.max(R(0), R(N)) + 0.05], cursor: kf * state.pri2, series: [{ x: js.map((j) => j * state.pri2), y: js.map((j) => (j <= kf ? R(j) : NaN)), color: COL.echo, width: 2.6, label: 'distance measured (km) vs time (s)' }] });
      hud.set('a', `pulse ${k + 1} of ${N}, one every 5 ms`); hud.set('b', `${R(k).toFixed(3)} km`); hud.set('c', `${fmt(state.v * state.pri2)} m further each pulse: ÷ 5 ms = ${fmt(state.v)} m/s`, 'good');
      hud.set('scale', `Seen up close; the aircraft is drawn too big. The track is ${fmt(res)} m wide: the pulse is no sharper than that.`);
    }

    function folded() {
      const U = unit(), rate = 80, T = 1 / state.prf / us, Ru = unambiguous(1 / state.prf) / km, list = state.two ? [state.T1, state.T2] : [state.T1];
      const rep = (R) => apparent(R, 1 / state.prf) / km, late = (R) => pulsesInFlight(R, 1 / state.prf);
      radar.set(RX, 0); honest.set(RX, Math.min(7, RX + Ru / U), -0.55, 0.55); air.say('ru', `honest up to ${fmt(Ru)} km`, Math.min(4, RX + 1 + Ru / U / 2), -0.85, FLOOR, COL.vel); sight.segments([RX, 0, 0, RX + state.T1 / km / U, 0, 0]);
      list.forEach((R, i) => {
        const y = i ? 1.7 : 0, x = RX + Math.sqrt(Math.max(0.2, (R / km / U) ** 2 - y * y)), ang = Math.atan2(y, x - RX), g = Math.max(0.9, rep(R) / U), gx = RX + g * Math.cos(ang), gy = g * Math.sin(ang), side = i ? 0.8 : -0.95;
        jets[i].set(x, y); near[i].set({ t: time.t + 40 * T / rate, P: [x - RX, y], C: CU * rate / U, T: T / rate, burst: 0.4, sent: i ? 0 : 1 });
        if (late(R)) ghosts[i].set(gx, gy, { alpha: 0.5 }); else ghosts[i].hide();
        air.say(`g${i}`, late(R) ? `reported ${fmt(rep(R))} km` : '', gx, gy + side, 0.1, COL.bad); air.say(`t${i}`, `really ${fmt(R / km)} km`, x, y + side, 0.1, i ? OTHER : COL.target);
      });
      if (!state.two) { jets[1].hide(); ghosts[1].hide(); near[1].object.visible = false; air.say('g1', ''); air.say('t1', ''); }
      const n = clamp(late(state.T1) + 2, 3, 6), all = n * T, seq = (R, h) => { const out = []; for (let j = 0; j < n; j++) { const a = echoDelay(R) / us + j * T; if (a < all) out.push([a, 0.03 * T, h]); } return out; };
      plots.scope.draw({ xlim: [0, all], ylim: [0, 1.15], cursor: mod(time.t * rate, all), series: [{ ...blocks(seq(0, 1), all), color: COL.tx, width: 2, label: 'pulses sent vs time (µs)' }, { ...blocks(seq(state.T1, 0.75), all), color: COL.echo, width: 2.4, label: 'echoes' }, ...(state.two ? [{ ...blocks(seq(state.T2, 0.5), all), color: OTHER, width: 2.4, label: 'echoes of the second' }] : [])] });
      const R = state.T1, l = late(R);
      hud.set('a', `restarts with every pulse, each ${fmt(T)} µs`); hud.set('b', l ? `${fmt(R / km)} − ${l > 1 ? `${l} × ` : ''}${fmt(Ru)} = ${fmt(rep(R))} km ✗` : `${fmt(rep(R))} km ✓`, l ? 'bad' : 'good'); hud.set('c', l ? `gets the echo of a pulse sent ${l === 1 ? 'one' : l} earlier` : 'gets the echo before it sends again');
      hud.set('scale', `One square = ${U} km. Slowed down: one second here is ${rate} µs.`);
    }

    const views = { echo, resolution: pair, train, measure: folded };
    const clock = () => (state.case === 'echo' ? 2 * state.pri / us / (12.5 * unit()) : state.case === 'measure' ? 12 / state.prf / us / 80 : state.case === 'train' ? 20 : 7);
    return {
      changed(id) {
        if (id === '*') {
          air.clear(); for (const j of [...jets, ...ghosts]) j.hide(); radar.hide(); for (const w of [...near, ...far]) w.object.visible = false;
          dial.show(false); honest.show(false); print.visible = false; sight.segments([]); printed = '';
        }
        ctx.setClock(clock());
      },
      update() { views[state.case](); },
      theme() { air.theme(); },
    };
  },
};
