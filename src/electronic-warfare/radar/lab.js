// How far a radar can see. The power spreads on the way out and again on the way back (radar equation), the
// weak echo has to stand out of the noise (detection), and out of the much stronger ground (moving-target
// indication: subtract one echo from the next).
import { rng } from '../../lib/random.js';
import { createAir, CAMS, COL, RX, FLOOR, clamp, smooth, mod, fmt, samples } from '../kit/air.js';
import { C0, db, lin, snr, pd, mtiGain, blindSpeed, ledger } from './model.js';

const km = 1e3, LAM = 0.03, CELLS = 48, NEED = 13;
const TOWN = [[-3.6, 0.5, 'tree', 1.2], [-2.7, -0.5, 'house', 1.3], [-1.9, 0.7, 'tree', 1.3], [-1.1, -0.3, 'house', 1.5], [-0.2, 0.6, 'tree', 1.1], [1.6, 0.6, 'tree', 1.3], [2.5, -0.4, 'house', 1.6], [3.5, 0.5, 'tree', 1.4], [4.4, -0.3, 'tree', 1.2], [5.2, 0.6, 'house', 1.4]];
const TX = 0.7, watt = (w) => { const e = Math.floor(Math.log10(w)); return e < -2 ? `${fmt(w / 10 ** e, 2)}·10${String(e).replace(/./g, (c) => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(c)])}` : fmt(w, 2); };

export default {
  id: 'radar', title: 'Radar', size: 6, plain: true, cam: 'near', cameras: { ...CAMS, along: { pos: [-9.5, -7.5, 4.2], target: [0.2, 0, -0.2] } }, duration: 8,
  defaults: { Pt: 100, G: 35, f0: 10, rcs: 1, R: 40 * km, Bw: 1, F: 3, mode: 'radar', T: 3, n: 1, order: 1, mprf: 1000, vt: 22, clut: 30 },
  cases: [
    { id: 'budget', label: 'Link budget', cam: 'along', idea: 'The power spreads out on the way there, and what bounces spreads again on the way back: twice as far means sixteen times less echo.', examples: [
      { id: 'double', label: 'Twice as far: one sixteenth', controls: ['R'], set: { R: 80 * km } },
      { id: 'link', label: 'One-way link: only one quarter', controls: ['mode', 'R'], set: { mode: 'link', R: 80 * km } },
      { id: 'power', label: '16× the power: only 2× the range', controls: ['Pt', 'R'], set: { Pt: 1600, R: 80 * km } },
      { id: 'antenna', label: 'Bigger antenna: counts twice', controls: ['G'], set: { G: 38 } },
    ] },
    { id: 'detect', label: 'Detection', plots: ['a'], idea: 'The receiver is never silent. A bar above the threshold counts as a target: too low a threshold cries wolf, too high misses the aircraft.', examples: [
      { id: 'far', label: 'Twice as far: lost in the noise', controls: ['R', 'T'], set: { R: 80 * km } },
      { id: 'integrate', label: 'Add up 16 pulses: found again', controls: ['n', 'R'], set: { R: 80 * km, n: 16 } },
      { id: 'pfa', label: 'High threshold: no false alarms', controls: ['T'], set: { T: 5 } },
      { id: 'stealth', label: 'Small target: 0.01 m²', controls: ['rcs', 'R'], set: { rcs: 0.01 } },
    ] },
    { id: 'mti', label: 'Subtract two echoes', plots: ['a'], idea: 'Take the last echo away from the new one: what stands still cancels, what moves stays.', examples: [
      { id: 'two', label: 'Three pulses: cancels better', controls: ['order'], set: { order: 2 } },
      { id: 'blind', label: 'A blind speed', controls: ['vt'], set: { vt: 30 } },
      { id: 'prf', label: 'Change the PRF: it is back', controls: ['mprf'], set: { vt: 30, mprf: 1300 } },
    ] },
  ],
  controls: [
    { title: 'Aircraft', items: [
      { id: 'R', label: 'Distance', unit: 'km', k: 1e-3, min: 10 * km, max: 100 * km, step: km, show: (s) => s.case !== 'mti' },
      { id: 'rcs', label: 'Size seen by the radar (RCS)', unit: 'm²', min: 0.001, max: 100, log: true, show: (s) => s.case === 'detect' || (s.case === 'budget' && s.mode === 'radar') },
      { id: 'vt', label: 'Speed towards the radar', unit: 'm/s', min: 0, max: 60, step: 0.5, show: (s) => s.case === 'mti' },
    ] },
    { title: 'Radar', items: [
      { id: 'T', label: 'Threshold (× the noise)', unit: '', min: 1, max: 6.5, step: 0.1, show: (s) => s.case === 'detect' },
      { id: 'n', label: 'Pulses added up', unit: '', min: 1, max: 64, step: 1, show: (s) => s.case === 'detect' },
      { id: 'mprf', label: 'Pulses per second (PRF)', unit: 'Hz', min: 500, max: 3000, step: 10, show: (s) => s.case === 'mti' },
      { id: 'order', label: 'Subtract', type: 'segmented', options: [[1, '2 pulses'], [2, '3 pulses'], [3, '4 pulses']], show: (s) => s.case === 'mti' },
    ] },
    { title: 'More radar settings', fold: true, show: (s) => s.case !== 'mti', items: [
      { id: 'mode', label: 'Path', type: 'segmented', options: [['radar', 'There and back'], ['link', 'One way']], show: (s) => s.case === 'budget' },
      { id: 'Pt', label: 'Peak power', unit: 'kW', min: 1, max: 2000, log: true },
      { id: 'G', label: 'Antenna gain', unit: 'dBi', min: 20, max: 45, step: 0.5 },
      { id: 'f0', label: 'Frequency', unit: 'GHz', min: 1, max: 35, step: 0.5, show: (s) => s.case === 'budget' },
      { id: 'Bw', label: 'Receiver bandwidth', unit: 'MHz', min: 0.1, max: 50, log: true },
      { id: 'F', label: 'Noise figure', unit: 'dB', min: 0, max: 15, step: 0.5 },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: 'echo' }, { id: 'b', label: 'result' }, { id: 'scale', label: '' }],

  setup(ctx) {
    const { state, time, hud, plots } = ctx, air = createAir(ctx), radar = air.radar(), jet = air.jet(), sight = air.curve({ max: 2, width: 1.2, color: '--ink-dim', dashed: true });
    // power: a square front that grows with distance; its tiles keep the size of the aircraft
    const cone = [air.curve({ max: 4, width: 1, color: COL.tx }), air.curve({ max: 4, width: 1, color: COL.echo })], front = [air.box({ color: COL.tx, opacity: 1 }), air.box({ color: COL.echo, opacity: 1 })], net = [air.curve({ max: 80, width: 1, color: COL.tx }), air.curve({ max: 80, width: 1, color: COL.echo })], hit = air.box({ color: COL.target, opacity: 0.8 });
    const half = (r) => 0.02 + 0.13 * r, TILE = 0.42;
    function wavefront(i, r, x, dir) {                                    // r: distance from the source; dir: +1 going out, −1 coming back
      const h = half(r), k = clamp((half(4) / h) ** 2, 0, 1), g = [], n = Math.floor(h / TILE); front[i].set(x - 0.015, x + 0.015, -h, h, -h, h);
      for (let j = -n; j <= n; j++) g.push(x, j * TILE + 1e-3, -h, x, j * TILE + 1e-3, h, x, -h, j * TILE, x, h, j * TILE); net[i].segments(g); return k;
    }
    // detection: one bar per range cell and the threshold as a sheet of glass
    const bars = air.bars({ n: CELLS, depth: 0.55 }), glass = air.box({ color: COL.bad, opacity: 0.18 }), HS = 0.27;
    // subtraction: the last two echoes, and their difference
    const wave = air.wave(), town = air.group(), scenery = air.scenery(TOWN, town), last = air.trace({ y: -1.7, color: '--c-F', opacity: 0.12, z: FLOOR + 0.55 }), now = air.trace({ y: -1.7, color: COL.echo, opacity: 0.2, z: FLOOR + 0.55 }), diff = air.trace({ y: -3.1, color: COL.vel, opacity: 0.35, z: FLOOR + 0.3 });
    const only = (...on) => { for (const x of [cone[0].object, cone[1].object, net[0].object, net[1].object, sight.object, town]) x.visible = on.includes(x); for (const x of [front[0], front[1], hit, bars, glass, last, now, diff]) x.show(on.includes(x)); wave.object.visible = on.includes(wave); };

    function budget() {
      const p = (R) => ledger({ PtW: state.Pt * 1e3, Gdb: state.G, lam: C0 / (state.f0 * 1e9), rcs: state.rcs, R, B: state.Bw * 1e6, Fdb: state.F, mode: state.mode }), L = p(state.R), two = state.mode === 'radar', d = state.R / km / 10, x = RX + d;
      radar.set(RX, 0); jet.set(x, 0, { size: 0.45 + 0.09 * clamp(Math.log10(state.rcs) + 3, 0, 5), heading: Math.PI });
      const t = mod(time.t, 8), V = 3, r = Math.min(t * V, d + 1.5), back = t * V - d, u1 = smooth((t * V) / 0.6) * smooth((d + 1.5 - t * V) / 1.4), u2 = two ? smooth(back / 0.6) * smooth((d + 0.6 - back) / 0.6) : 0;
      const k1 = wavefront(0, r, RX + r, 1), k2 = wavefront(1, Math.max(0, Math.min(back, d)), x - clamp(back, 0, d), -1);
      front[0].fade(0.55 * k1 * u1, u1); net[0].material.transparent = true; net[0].material.opacity = 0.6 * u1; front[1].fade(0.55 * k2 * u2, u2); net[1].material.transparent = true; net[1].material.opacity = 0.6 * u2;
      const h = half(d), c = (a, xb) => [1, -1].flatMap((i) => [1, -1].flatMap((j) => [a, 0, 0, xb, i * h, j * h])); cone[0].segments(c(RX, x)); cone[1].segments(two ? c(x, RX) : []);
      const near = Math.exp(-3 * Math.abs(t * V - d)); hit.set(x - 0.04, x + 0.04, -TILE / 2, TILE / 2, -TILE / 2, TILE / 2); hit.fade(0.25 + 0.6 * near, 1);
      const dens = state.Pt * 1e3 * lin(state.G) / (4 * Math.PI * state.R ** 2);
      air.say('d', `${fmt(state.R / km)} km`, (RX + x) / 2, -1.5, FLOOR); air.say('t', `reaches it: ${watt(dens)} W/m²`, x, 0, 1.35, COL.tx); air.say('s', `${two ? 'comes back' : 'received'}: ${watt(10 ** (L.S / 10))} W`, two ? RX + 0.6 : x, two ? 0 : -1.2, two ? 1.35 : 0, COL.echo); air.say('e', `${fmt((h / half(d / 2)) ** 2)}× the area of half way`, x, 0, -h - 0.25);
      const Rs = samples(10, 160, 200), sn = Rs.map((q) => p(q * km).snr), max = Rs.filter((_, i) => sn[i] >= NEED).pop();
      plots.a.draw({ xlim: [10, 160], series: [{ x: Rs, y: sn, color: COL.echo, width: 2.4, label: 'signal over noise (dB) vs distance (km)' }, { x: [10, 160], y: [NEED, NEED], color: COL.bad, dash: [5, 4], label: '13 dB needed to detect it' }], markers: [{ x: state.R / km, y: L.snr, color: L.snr > NEED ? COL.vel : COL.bad, r: 6 }] });
      let run = 0; const up = { x: [], y: [] }, dn = { x: [], y: [] }; L.terms.forEach(([, v], i) => { const q = v >= 0 ? up : dn; q.x.push(i + 1, i + 1, NaN); q.y.push(run, run + v, NaN); run += v; });
      const n = L.terms.length; plots.b.draw({ xlim: [0.4, n + 2.6], xlabel: `${L.terms.map(([a]) => a.replace('transmit ', '').replace('receive ', '').replace('target ', '')).join(' · ')} · echo · noise`, series: [{ ...up, color: COL.vel, width: 13, label: 'the same in dB: gains' }, { ...dn, color: COL.bad, width: 13, label: 'losses' }, { x: [n + 1, n + 1], y: [L.N - 20, L.S], color: COL.echo, width: 13 }, { x: [n + 2, n + 2], y: [L.N - 20, L.N], color: COL.ref, width: 13 }] });
      const ref = p(40 * km).S - L.S; hud.set('a', `${two ? '¼ there × ¼ back' : '¼'} for every doubling of the distance${state.R === 40 * km ? '' : `; now ${ref > 0 ? `${fmt(10 ** (ref / 10))}× weaker` : `${fmt(10 ** (-ref / 10))}× stronger`} than at 40 km`}`);
      hud.set('b', L.snr > NEED ? `${fmt(lin(L.snr), 2)} times the noise: seen, up to ${fmt(max)} km ✓` : `only ${fmt(lin(L.snr), 2)} times the noise: not seen${max ? ` beyond ${fmt(max)} km` : ''} ✗`, L.snr > NEED ? 'good' : 'bad'); hud.set('scale', 'One square = 10 km. The beam is drawn wider than it is; brightness follows the power per square metre.');
    }

    const cache = {}; // one look: noise in every cell, the aircraft in its own
    function look(k, a, cell) { const key = `${k},${a.toFixed(3)},${cell}`, m = cache[k]; if (m?.key === key) return m.v; const r = rng(101 + k), v = Array.from({ length: CELLS }, (_, i) => { const g = Math.sqrt(-2 * Math.log(1 - r())), ph = 2 * Math.PI * r(); return Math.hypot((i === cell ? a : 0) + g * Math.cos(ph), g * Math.sin(ph)); }); cache[k] = { key, v }; return v; }
    function detect() {
      const S = snr({ Pt: state.Pt * 1e3, G: lin(state.G), lam: LAM, rcs: state.rcs, R: state.R, B: state.Bw * 1e6, F: lin(state.F), n: state.n }), T = state.T, pfa = Math.exp(-T * T / 2), dx = 10 / CELLS, cell = clamp(Math.round(state.R / km / 100 * CELLS), 3, CELLS - 1), x = RX + 0.7 + dx * (cell + 0.5), a = Math.sqrt(2 * S);
      radar.set(RX, 0.9); jet.set(x, 0.9, { size: 0.35 + 0.1 * clamp(Math.log10(state.rcs) + 3, 0, 4) }); sight.segments([RX, 0.9, 0, x, 0.9, 0]);
      const f = 2 * time.t, k = Math.floor(f), u = smooth((f - k) * 2.5), A = look(mod(k - 1, 40), a, cell), B = look(mod(k, 40), a, cell), hot = ctx.cssVar(COL.bad), ok = ctx.cssVar(COL.vel), cold = ctx.cssVar(COL.ref); let fa = 0, hits = 0, now = 0;
      for (let q = 0; q <= k; q++) { const v = look(q, a, cell); v.forEach((h, i) => { if (h > T) { if (i === cell) hits++; else { fa++; if (q === k) now++; } } }); }
      for (let i = 0; i < CELLS; i++) { const h = A[i] * (1 - u) + B[i] * u; bars.set(i, RX + 0.7 + dx * (i + 0.5), -1.7, 0.72 * dx, clamp(h * HS, 0, 3.4), h > T ? (i === cell ? ok : hot) : cold); } bars.done();
      glass.set(RX + 0.6, RX + 10.8, -2.1, -1.3, FLOOR + T * HS, FLOOR + T * HS + 0.02); air.say('T', `threshold: ${fmt(T, 2)} × the noise`, RX + 9.6, -0.95, FLOOR + T * HS + 0.15, COL.bad); air.say('c', 'the aircraft\'s bar', x, -2.6, FLOOR, COL.vel); air.say('n', 'noise', RX + 1.2, -2.6, FLOOR);
      const ds = samples(5, 160, 200), P = pd(S, pfa); plots.a.draw({ xlim: [0, 160], ylim: [0, 105], series: [{ x: ds, y: ds.map((q) => 100 * pd(S * (state.R / km / q) ** 4, pfa)), color: COL.echo, width: 2.4, label: 'chance of seeing the aircraft (%) vs distance (km)' }], markers: [{ x: state.R / km, y: 100 * P, color: P > 0.5 ? COL.vel : COL.bad, r: 6 }] });
      hud.set('a', `${fmt(S, 2)} times the noise power${state.n > 1 ? `, ${state.n} pulses added up` : ''}`); hud.set('b', `in ${k + 1} looks: aircraft seen ${hits} times, ${fa} false alarms${now ? ` (${now} now)` : ''}`, hits > 0.8 * (k + 1) && fa < 0.3 * (k + 1) ? 'good' : 'bad'); hud.set('scale', `Each bar is the echo from one stretch of 2 km. With this threshold one bar in ${fmt(1 / pfa, 2)} is a false alarm, and the aircraft is seen in ${fmt(100 * P, 2)} % of the looks.`);
    }

    function mti() {
      const T = 1 / state.mprf, fd = 2 * state.vt / LAM, dphi = fd * T, f = time.t / 0.8, k = Math.floor(f), u = smooth((f - k) * 2), o = state.order, xs = samples(-4.2, 6.2, 420), amp = 0.35;
      const clut = xs.map((x) => TOWN.reduce((s, [q, , kind, m]) => s + (kind === 'house' ? 1.1 : 0.75) * m * 0.75 * Math.exp(-(((x - q) / 0.17) ** 2)), 0) * clamp(0.3 + state.clut / 45, 0, 1)), bump = xs.map((x) => Math.exp(-(((x - TX) / 0.17) ** 2)));
      const e = (n) => Math.cos(2 * Math.PI * dphi * n + 0.6), C = [1, -1], coef = o === 1 ? C : o === 2 ? [1, -2, 1] : [1, -3, 3, -1], d = (n) => coef.reduce((s, c, i) => s + c * e(n - i), 0) / 2 ** o, mix = (g) => g(k - 1) * (1 - u) + g(k) * u;
      radar.set(RX, 0); jet.set(TX, 0, { z: 0.35 }); sight.segments([RX, 0, 0, TX, 0, 0.35]); wave.set({ t: time.t + 8, P: [TX - RX, 0], C: 9, T: 0.8, burst: 0.5 });
      last.set(xs, clut.map((c, i) => c + amp * bump[i] * mix((n) => e(n - 1)))); now.set(xs, clut.map((c, i) => c + amp * bump[i] * mix(e))); diff.set(xs, bump.map((b) => 2.2 * amp * b * mix(d)));
      TOWN.forEach(([x], i) => scenery.glow(i, 0.5 * Math.exp(-4 * mod(f - (x - RX) / 9 / 0.8, 1)))); air.say('n', 'new echo and last echo', -5.4, -2.3, FLOOR, COL.echo); air.say('d', 'new − last', -5.2, -3.1, FLOOR + 0.3, COL.vel); air.say('h', 'trees and houses: always the same', -2.2, -2.45, FLOOR); air.say('j', 'aircraft', TX, 0, 1.15, COL.target);
      const top = 1.5 * state.mprf * LAM, vs = samples(0, Math.max(60, top), 500), H = (v) => 100 * mtiGain(2 * v / LAM, state.mprf, o) / 2 ** o, g = H(state.vt), vb = blindSpeed(1, state.mprf, LAM);
      plots.a.draw({ xlim: [0, vs[499]], ylim: [0, 108], series: [{ x: vs, y: vs.map(H), color: COL.echo, width: 2.4, label: 'how much of the echo is left (%) vs speed (m/s)' }], markers: [{ x: state.vt, y: g, color: g > 20 ? COL.vel : COL.bad, r: 6 }] });
      hud.set('a', `the aircraft moves ${fmt(state.vt * T * 1e3)} mm between two pulses: its echo turns by ${fmt(dphi)} of a wave`); hud.set('b', g > 20 ? `ground gone, ${fmt(g, 2)} % of the aircraft's echo left ✓` : state.vt < 2 ? 'the aircraft hardly moves: it cancels like the ground ✗' : 'a whole number of waves: the aircraft cancels like the ground ✗', g > 20 ? 'good' : 'bad');
      hud.set('scale', `Blind at every multiple of λ·PRF/2 = ${fmt(vb)} m/s. Pulses are slowed down ${fmt(0.8 * state.mprf, 2)} times.`);
    }
    const views = { budget, detect, mti }, show = { budget: () => [cone[0].object, cone[1].object, net[0].object, net[1].object, front[0], front[1], hit], detect: () => [bars, glass, sight.object], mti: () => [town, wave, last, now, diff, sight.object] };
    return {
      changed(id) { if (id === '*') { air.clear(); only(...show[state.case]()); ctx.setClock({ budget: 8, detect: 20, mti: 16 }[state.case]); } },
      update() { views[state.case](); },
      theme() { air.theme(); },
    };
  },
};
