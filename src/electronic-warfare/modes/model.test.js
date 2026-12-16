import { near, ok } from '../../lib/testing.js';
import { C0, wrap, at, los, horizon, visible, SHIP, RAID, pointing, crossings, sweepTime, frameTime, dwell, hits, dwellPulses, DWELL_SUM, gain2, lookPd, searchPlots, pulseRadii, echoDistances, cumulativePd, wingman, binWidth, unambiguousRange, apparentRange, lateBy, aScope, eclipsed, LAM_X, withAspect, velocitySplit, dopplerSpectrum, dopplerBin, velocityBin, doppler, blindSpeed, unambiguousVelocity, fold, volt, lobePair, errorSlope, angleFromError, conscanAmp, conscanError, measureAngle } from './model.js';

const deg = Math.PI / 180;
export const tests = {
  'line of sight: range, azimuth from north, elevation'() {
    const L = los([0, 0, 0], [3e3, 3e3, Math.hypot(3e3, 3e3)]);
    near(L.R, 6e3, 1e-12, 'R'); near(L.az, 45 * deg, 1e-12, 'az'); near(L.el, 45 * deg, 1e-12, 'el');
    near(los([0, 0, 0], [-1, 0, 0]).az, -90 * deg, 1e-12, 'west is −90°'); near(wrap(3 * Math.PI), -Math.PI, 1e-12, 'wrap');
  },
  'radar horizon 4.12(√h1 + √h2) km: the sea-skimmer pops up near 34 km'() {
    near(horizon(25, 10), 4122 * (5 + Math.sqrt(10)), 1e-12, 'formula'); near(horizon(25, 10) / 1e3, 33.6, 2e-3, '33.6 km');
    const asm = RAID[3], R0 = Math.hypot(asm.p0[0], asm.p0[1]);
    ok(!visible(SHIP.p0, at(asm, 0)) && visible(SHIP.p0, at(asm, (R0 - 30e3) / 290)), 'below the horizon, then visible');
  },
  'circular scan: the beam crosses a fixed bearing once per turn, 2π/ω apart'() {
    const s = { kind: 'circular', rate: 2 * Math.PI / 4, az0: 0, el0: 0 }, c = crossings(s, () => 1, 0, 20);
    ok(c.length === 5, `5 crossings in 20 s, got ${c.length}`); near(c[1].t - c[0].t, 4, 1e-12, 'one turn apart');
    near(pointing(s, c[2].t).az, 1, 1e-12, 'the beam points there');
  },
  'sector scan: back and forth, a bearing is crossed twice per out-and-back, never outside the sector'() {
    const s = { kind: 'sector', rate: 60 * deg, az0: 0, half: 30 * deg, el0: 0 };
    near(sweepTime(s), 1, 1e-12, 'sweep 60° at 60°/s'); near(frameTime(s), 1, 1e-12, 'frame = sweep');
    const c = crossings(s, () => 10 * deg, 0, 10); ok(c.length === 10, `one per sweep, got ${c.length}`);
    for (const x of c) near(wrap(pointing(s, x.t).az), 10 * deg, 1e-9, 'beam on the bearing');
    ok(crossings(s, () => 40 * deg, 0, 10).length === 0, 'outside the sector: never seen');
  },
  'raster: bars stack in elevation, frame = bars × sweep; a moving target is caught where it is'() {
    const s = { kind: 'raster', rate: 60 * deg, az0: 0, half: 60 * deg, el0: -2 * deg, dEl: 2.5 * deg, bars: 4 };
    near(frameTime(s), 8, 1e-12, '4 bars × 2 s'); near(pointing(s, 2.5).el, 0.5 * deg, 1e-12, 'bar 2'); ok(pointing(s, 8.1).bar === 0, 'back to the bottom');
    const phi = (t) => (-20 + 3 * t) * deg; for (const x of crossings(s, phi, 0, 16)) ok(Math.abs(pointing(s, x.t).az - phi(x.t)) < 1e-6, 'drift refined to < 1 µrad');
  },
  'dwell θ/ω and hits PRF·θ/ω; the summed two-way gain matches √(π/8ln2) per hit'() {
    near(dwell(1.5 * deg, 90 * deg), 1 / 60, 1e-12, '1.5° at 15 rpm'); near(hits(1.5 * deg, 90 * deg, 1000), 16.67, 1e-3, '≈ 17 pulses');
    near(gain2(0.75 * deg, 1.5 * deg), 0.25, 1e-3, 'half power one-way at θ/2 → quarter two-way');
    const { g } = dwellPulses(1.5 * deg, 90 * deg, 1000), s = g.reduce((a, b) => a + b, 0); near(s, hits(1.5 * deg, 90 * deg, 1000) * DWELL_SUM, 1e-3, 'sum of pulses');
  },
  'faster scan, fewer hits, lower Pd; looks add up'() {
    const p = (rate) => lookPd(80e3, 5, -15, hits(1.5 * deg, rate, 1000));
    ok(p(30 * deg) > p(90 * deg) && p(90 * deg) > p(180 * deg), 'monotone in scan rate'); near(cumulativePd(0.5, 3), 0.875, 1e-12, '1 − 0.5³');
  },
  'search plots are reproducible and sit near the truth'() {
    const scan = { kind: 'circular', rate: 90 * deg, az0: 0, el0: 10 * deg }, cfg = { scan, radar: SHIP, targets: RAID, bwAz: 1.5 * deg, bwEl: 25 * deg, prf: 1000, snr0: 10 };
    const a = searchPlots(cfg, 0, 60), b = searchPlots(cfg, 0, 60); ok(JSON.stringify(a) === JSON.stringify(b), 'same draws');
    const hitsF1 = a.filter((p) => p.i === 0 && p.hit); ok(hitsF1.length > 10, `F1 detected most turns (${hitsF1.length})`);
    for (const p of hitsF1) { const L = los(SHIP.p0, at(RAID[0], p.t)); ok(Math.abs(p.R - L.R) < 200 && Math.abs(wrap(p.az - L.az)) < 0.5 * deg, 'close to truth'); }
    ok(a.filter((p) => p.i === 3 && p.t < 20).every((p) => p.why === 'horizon'), 'missile hidden early');
  },
  'stroboscope: pulses c·PRI apart, echoes r − R back'() {
    const r = pulseRadii(1, 10e3, 100e3); for (let i = 1; i < r.length; i++) near(r[i] - r[i - 1], C0 / 10e3, 1e-9, 'spacing');
    ok(r.length === 4 || r.length === 3, 'a few in view'); ok(echoDistances([10e3, 30e3, 50e3], 20e3).join() === '10000', 'only pulses past the target and not home');
  },
};
Object.assign(tests, {
  'wingman d behind, along the track; the pair splits only beyond cτ/2'() {
    const W = wingman(RAID[0], 300), d = Math.hypot(...RAID[0].p0.map((x, k) => x - W.p0[k])); near(d, 300, 1e-9, 'distance');
    near(binWidth(1e-6), 149.896, 1e-5, 'cτ/2 at 1 µs');
    const xs = Array.from({ length: 4000 }, (_, i) => 99e3 + i), on = (dR, tau) => { const y = aScope(xs, [{ R: 1e5, snr: 1e4 }, { R: 1e5 + dR, snr: 1e4 }], tau, 1000); let runs = 0; for (let i = 1; i < y.length; i++) if (y[i] > 50 && y[i - 1] <= 50) runs++; return runs; };
    ok(on(100, 1e-6) === 1 && on(300, 1e-6) === 2 && on(100, 0.2e-6) === 2, 'one blob at 100 m with 1 µs, two at 300 m or with 0.2 µs');
  },
  'folding: R mod c/2PRF, k pulses late; blocks land at the apparent range'() {
    near(unambiguousRange(1000), 149896, 1e-5, '1 kHz'); near(apparentRange(98e3, 12e3), 98e3 - 7 * unambiguousRange(12e3), 1e-9, 'folded'); ok(lateBy(98e3, 12e3) === 7, '7 pulses late');
    const xs = [apparentRange(98e3, 12e3) + 10, apparentRange(98e3, 12e3) - 10], y = aScope(xs, [{ R: 98e3, snr: 1e6 }], 1e-6, 12e3); ok(y[0] > 500 && y[1] < 10, 'block at the folded range');
    ok(eclipsed(unambiguousRange(5e3) * 3 + 50, 1e-6, 5e3) && !eclipsed(500, 1e-6, 5e3), 'eclipse: lands under the transmit pulse');
  },
});
Object.assign(tests, {
  'aspect: nose-on closes at v cos(el), beam at zero, tail opens; radial ⟂ tangential'() {
    const F = RAID[0];
    for (const [asp, want] of [[0, 250], [Math.PI / 3, 125], [Math.PI / 2, 0], [Math.PI, -250]]) {
      const T = withAspect(F, SHIP, asp, 250), s = velocitySplit(SHIP.p0, SHIP.v, T.p0, T.v);
      const ce = Math.cos(los(SHIP.p0, F.p0).el); // level flight: only cos(el) of the speed lies along a sloping line of sight
      ok(Math.abs(s.closing - want * ce) < 1e-9, `closing at ${asp}: ${s.closing}`);
      const dot = s.radial.reduce((a, x, k) => a + x * s.tangential[k], 0); ok(Math.abs(dot) < 1e-6, 'orthogonal');
      near(Math.hypot(...s.radial.map((x, k) => x + s.tangential[k])), 250, 1e-12, 'sum = v');
    }
  },
  'Doppler 2v/λ: the sea-skimmer at 290 m/s is 19.3 kHz at X-band; folding and blind speeds'() {
    near(doppler(290, LAM_X), 19333.3, 1e-5, 'f_d'); near(unambiguousVelocity(10e3, LAM_X), 75, 1e-12, 'v_u = λPRF/4');
    near(fold(doppler(290, LAM_X), 10e3), -666.7, 1e-3, 'folded to −0.67 kHz');
    const prf = doppler(290, LAM_X); near(blindSpeed(1, prf, LAM_X), 290, 1e-12, 'blind at λ PRF/2'); ok(Math.abs(fold(doppler(290, LAM_X), prf)) < 1e-6, 'lands on zero');
  },
  'the spectrum peaks at the target Doppler; resolution 1/NT'() {
    const T = 1 / 20e3, N = 128, fd = 3210, s = dopplerSpectrum([{ f: fd, A: 3 }], { N, T }), k = s.db.indexOf(Math.max(...s.db));
    ok(Math.abs(s.f[k] - fd) <= dopplerBin(N, T) / 2 + 1e-9, `peak at ${s.f[k]}`); near(s.db[k], 10 * Math.log10(9 * N * 0.397 / 0.397), 0.2, 'coherent gain ≈ N·A² (dB, windowed)');
    near(velocityBin(N, T), 0.03 * 20e3 / 256, 1e-12, 'Δv = λ/(2NT)');
    const c = dopplerSpectrum([], { N, T, cnr: 40 }), z = c.f.indexOf(0); ok(c.db[z] > 25 && c.db[N - 1] < 15, 'clutter at zero Doppler');
  },
});
Object.assign(tests, {
  'Δ/Σ: zero on boresight, odd, slope 4ln2·sq/θ3², and it inverts exactly'() {
    const sq = 0.6 * deg, bw = 2.5 * deg;
    ok(lobePair(0, sq, bw).err === 0, 'boresight'); near(lobePair(0.3 * deg, sq, bw).err, -lobePair(-0.3 * deg, sq, bw).err, 1e-12, 'odd');
    const h = 1e-7; near((lobePair(h, sq, bw).err - lobePair(-h, sq, bw).err) / (2 * h), errorSlope(sq, bw), 1e-6, 'slope');
    for (const th of [0.1, 0.7, 1.5]) near(angleFromError(lobePair(th * deg, sq, bw).err, sq, bw), th * deg, 1e-9, `invert at ${th}°`);
    near(volt(bw / 2, bw) ** 2, 0.5, 1e-12, 'half power at θ3/2');
  },
  'conical scan: synchronous detection recovers a small offset and its direction'() {
    const sq = 0.8 * deg, bw = 2.5 * deg, phis = Array.from({ length: 64 }, (_, i) => 2 * Math.PI * i / 64);
    const e = conscanError(phis.map((p) => conscanAmp(0.1 * deg, -0.05 * deg, p, sq, bw)), phis, sq, bw);
    near(e.x, 0.1 * deg, 0.03, 'x'); near(e.y, -0.05 * deg, 0.03, 'y');
  },
  'scintillation spoils lobing and conical scan, not monopulse'() {
    const p = { sq: 0.6 * deg, bw: 2.5 * deg, snr: 1e8, fluct: 0.8 }, x = 0.4 * deg, y = -0.2 * deg, rms = (kind) => { let s = 0; for (let k = 1; k <= 200; k++) { const m = measureAngle(kind, x, y, { ...p, seed: k }); s += (m.x - x) ** 2 + (m.y - y) ** 2; } return Math.sqrt(s / 200) / deg; };
    const mono = rms('monopulse'), lobe = rms('seqlobe'), con = rms('conscan');
    ok(mono < 1e-3 && lobe > 0.05 && con > 0.02, `rms errors (°): monopulse ${mono}, lobing ${lobe}, conscan ${con}`);
    const steady = measureAngle('seqlobe', x, y, { ...p, fluct: 0, seed: 3 }); ok(Math.abs(steady.x - x) < 1e-4 * deg, 'steady target: lobing exact too');
  },
});
