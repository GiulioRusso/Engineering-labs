// Radar modes: one engagement seen by the radar in each of its modes. A frigate sits at the origin; a raid
// comes in from the north (two strike fighters, an anti-ship missile skimming the sea), a maritime patrol
// aircraft crosses, a friendly fighter flies combat air patrol. Pure, no DOM.
// Positions in m (x east, y north, z up), velocities in m/s, angles in rad, times in s.
import { C0 } from '../pulses/model.js';
import { pd, doppler, blindSpeed, unambiguousVelocity } from '../radar/model.js';
import { fold } from '../doppler/model.js';
import { fft, WINDOWS } from '../../lib/dsp.js';
import { beamGain } from '../beams/model.js';
import { rng, gauss } from '../../lib/random.js';

export { C0, doppler, blindSpeed, unambiguousVelocity, fold };
const TAU = 2 * Math.PI, deg = Math.PI / 180;
export const wrap = (a) => (((a + Math.PI) % TAU) + TAU) % TAU - Math.PI;      // into [−π, π)
const mod = (a, m) => ((a % m) + m) % m;

// ------------------------------------------------------------------ the scene
// a platform flies a straight line: p0 at t = 0, constant velocity v
export const at = (P, t) => [P.p0[0] + P.v[0] * t, P.p0[1] + P.v[1] * t, P.p0[2] + P.v[2] * t];
const toward = (p0, goal, speed) => { const d = [goal[0] - p0[0], goal[1] - p0[1], 0], n = Math.hypot(d[0], d[1]); return [speed * d[0] / n, speed * d[1] / n, 0]; };
export const SHIP = { name: 'Frigate', kind: 'ship', p0: [0, 0, 25], v: [0, 0, 0] };             // radar 25 m above the sea
export const CAP = { name: 'CAP fighter', kind: 'fighter', p0: [5e3, 15e3, 7000], v: [0, 230, 0] };
export const RAID = [
  { name: 'Strike fighter 1', short: 'F1', kind: 'fighter', rcs: 5, p0: [-34e3, 92e3, 6000], v: toward([-34e3, 92e3], [0, 0], 250) },
  { name: 'Strike fighter 2', short: 'F2', kind: 'fighter', rcs: 5, p0: [-28e3, 96e3, 6400], v: toward([-28e3, 96e3], [0, 0], 250) },
  { name: 'Patrol aircraft', short: 'MPA', kind: 'patrol', rcs: 40, p0: [62e3, -10e3, 3000], v: [0, 130, 0] },
  { name: 'Anti-ship missile', short: 'ASM', kind: 'missile', rcs: 0.1, p0: [-30e3, 42e3, 10], v: toward([-30e3, 42e3], [0, 0], 290) },
];
export const LOWFLYER = { name: 'Low-level attacker', short: 'F3', kind: 'fighter', rcs: 5, p0: [18e3, 95e3, 200], v: toward([18e3, 95e3], [0, 0], 270) };

// line of sight from a to b: range, azimuth (from north, clockwise), elevation, unit vector
export function los(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], R = Math.hypot(dx, dy, dz), g = Math.hypot(dx, dy);
  return { R, az: Math.atan2(dx, dy), el: Math.atan2(dz, g), u: [dx / R, dy / R, dz / R] };
}
// radar horizon over a 4/3 Earth: d ≈ 4.12 km (√h_radar + √h_target), heights in m
export const horizon = (hr, ht) => 4122 * (Math.sqrt(Math.max(0, hr)) + Math.sqrt(Math.max(0, ht)));
export const visible = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]) < horizon(a[2], b[2]);

// ------------------------------------------------------------------ scan patterns
// scan = { kind: 'circular' | 'sector' | 'raster', rate (rad/s), az0 (rad), half (rad), el0 (rad), dEl (rad), bars }
// circular: the antenna turns for ever; sector: it sweeps az0 ± half back and forth; raster: each sweep
// is one elevation bar, bars stacked from el0 upwards, then back to the bottom.
export const sweepTime = (s) => (s.kind === 'circular' ? TAU / s.rate : 2 * s.half / s.rate);
// time for the beam to come back to the same spot (a full turn; one sweep; every bar once)
export const frameTime = (s) => (s.kind === 'circular' ? TAU / s.rate : s.kind === 'sector' ? sweepTime(s) : s.bars * sweepTime(s));
export function pointing(s, t) {
  if (s.kind === 'circular') return { az: wrap(s.az0 + s.rate * t), el: s.el0, bar: 0, sweep: Math.floor(t * s.rate / TAU) };
  const Ts = sweepTime(s), k = Math.floor(t / Ts), u = t / Ts - k, a = k % 2 ? s.az0 + s.half : s.az0 - s.half, b = k % 2 ? s.az0 - s.half : s.az0 + s.half;
  const bar = s.kind === 'raster' ? k % s.bars : 0;
  return { az: wrap(a + (b - a) * u), el: s.el0 + bar * (s.dEl || 0), bar, sweep: k };
}
// times in [t0, t1] when the beam axis crosses azimuth φ(t) (φ may drift: refined by iteration), with the bar then
export function crossings(s, phi, t0, t1) {
  const out = [], Ts = sweepTime(s);
  for (let k = Math.max(0, Math.floor(t0 / Ts) - 1); k <= Math.floor(t1 / Ts); k++) {
    let tc = NaN;
    for (let it = 0, f = phi(Math.max(0, k * Ts)); it < 6; it++) {
      if (s.kind === 'circular') tc = k * Ts + mod(f - s.az0, TAU) / s.rate;
      else { const a = k % 2 ? s.half : -s.half, u = (wrap(f - s.az0) - a) / (-2 * a); tc = u >= 0 && u <= 1 ? (k + u) * Ts : NaN; }
      if (!Number.isFinite(tc)) break; f = phi(tc);
    }
    if (tc >= t0 && tc <= t1) out.push({ t: tc, k, bar: s.kind === 'raster' ? k % s.bars : 0 });
  }
  return out;
}

// ------------------------------------------------------------------ dwell, hits, detection
// the beam stays on a point for θ/ω; at one pulse per PRI that is PRF·θ/ω pulses ("hits per dwell")
export const dwell = (bw, rate) => bw / rate;
export const hits = (bw, rate, prf) => prf * dwell(bw, rate);
// two-way power gain of a Gaussian beam ψ off axis (beamGain is one-way, −3 dB at ψ = θ/2)
export const gain2 = (psi, bw) => beamGain(psi / deg, bw / deg) ** 2;
// pulses that hit the target in one dwell: times from the crossing (s) and two-way gains
export function dwellPulses(bw, rate, prf, el = 1) {
  const n = Math.ceil(1.5 * hits(bw, rate, prf)), ts = [], g = [];
  for (let k = -n; k <= n; k++) { const t = k / prf; ts.push(t); g.push(gain2(rate * t, bw) * el); }
  return { ts, g };
}
// summed gain of a dwell ≈ hits · ∫exp(−2·4ln2·x²)dx = hits · √(π/(8 ln2)) (ideal coherent integration)
export const DWELL_SUM = Math.sqrt(Math.PI / (8 * Math.LN2));
// single-pulse SNR (linear) of a target of σ m² at range R, given the SNR of 1 m² at 100 km
export const snr1 = (R, rcs, snr0dB) => 10 ** (snr0dB / 10) * rcs * (1e5 / R) ** 4;
export const PFA = 1e-6;
// probability of detecting the target on one look of the beam
export const lookPd = (R, rcs, snr0dB, n, gEl = 1) => pd(snr1(R, rcs, snr0dB) * n * DWELL_SUM * gEl, PFA);
// after k independent looks
export const cumulativePd = (p, k) => 1 - (1 - p) ** k;
// one look, reproducible: the same scan k and target i always give the same draw (scrubbing is stable)
export function lookDraw(seed, k, i) { const r = rng(((seed * 1000003) ^ (k * 7919) ^ (i * 104729)) >>> 0); r(); return { u: r(), n1: gauss(r), n2: gauss(r) }; }
// angle accuracy of one look: θ3/(1.6 √(2 SNR))
export const angleSigma = (bw, snr) => bw / (1.6 * Math.sqrt(2 * Math.max(snr, 1e-9)));

// the plots a search radar reports in [t0, t1]: one per look that detects; position at the look, with
// the measurement noise of that look. radar and targets are platforms; snr0 in dB.
export function searchPlots({ scan, radar, targets, bwAz, bwEl, prf, snr0, seed = 7, sigmaR = 30 }, t0, t1) {
  const out = [], n = hits(bwAz, scan.rate, prf);
  targets.forEach((T, i) => {
    const phi = (t) => los(at(radar, t), at(T, t)).az;
    for (const c of crossings(scan, phi, t0, t1)) {
      const a = at(radar, c.t), b = at(T, c.t), L = los(a, b), elB = scan.el0 + c.bar * (scan.dEl || 0), gEl = gain2(L.el - elB, bwEl);
      if (!visible(a, b)) { out.push({ i, t: c.t, hit: false, why: 'horizon', pd: 0 }); continue; }
      const snr = snr1(L.R, T.rcs, snr0) * n * DWELL_SUM * gEl, p = pd(snr, PFA), d = lookDraw(seed, c.k, i), hit = d.u < p;
      const R = L.R + sigmaR * d.n1, az = L.az + angleSigma(bwAz, snr) * d.n2;
      out.push({ i, t: c.t, k: c.k, bar: c.bar, hit, pd: p, snr, R, az, x: a[0] + R * Math.cos(L.el) * Math.sin(az), y: a[1] + R * Math.cos(L.el) * Math.cos(az) });
    }
  });
  return out.sort((p, q) => p.t - q.t);
}

// ------------------------------------------------------------------ waves on screen
// A stroboscope: the pulses are drawn where real pulses would be at some instant, but the fast-time phase
// advances K times slower than the clock. Pulses n = 0, 1, … are c·PRI apart and cτ thick.
export const WAVE_K = 2.2e-4;                                       // s of fast time per s of clock
export function pulseRadii(t, prf, Rmax, K = WAVE_K, max = 12) {
  const pri = 1 / prf, f = mod(t * K, pri), r = [];
  for (let n = 0; n < max; n++) { const x = C0 * (f + n * pri); if (x > Rmax) break; r.push(x); }
  return r;
}
// echoes from a target at range R: for each pulse that has passed it (R < r < 2R), the echo is r − R back
export const echoDistances = (radii, R) => radii.filter((r) => r > R && r < 2 * R).map((r) => r - R);
// everything in the air, in the order the panels list it
export const WORLD = [RAID[0], RAID[1], LOWFLYER, RAID[2], RAID[3]];

// ------------------------------------------------------------------ mode B: pulsed ranging
// a wingman in trail: d metres behind T along its track
export function wingman(T, d) { const s = Math.hypot(...T.v); return { ...T, name: `${T.name}, wingman`, short: `${T.short}b`, p0: T.p0.map((x, k) => x - d * T.v[k] / s) }; }
export const binWidth = (tau) => C0 * tau / 2;                         // one range gate (cell): cτ/2
export const unambiguousRange = (prf) => C0 / (2 * prf);
export const apparentRange = (R, prf) => mod(R, unambiguousRange(prf)); // the echo is credited to the latest pulse
export const lateBy = (R, prf) => Math.floor(R / unambiguousRange(prf)); // how many pulses late it arrives
// envelope-detected receiver output at apparent ranges xs (m) for echoes { R, snr }: each echo is a block
// cτ/2 long starting at its apparent range, voltage √SNR, added in phase; noise of unit rms (seeded)
export function aScope(xs, echoes, tau, prf, seed = 1) {
  const r = rng(seed >>> 0), L = binWidth(tau), Ru = unambiguousRange(prf);
  return xs.map((x) => {
    let s = 0; for (const e of echoes) { const d = mod(x - apparentRange(e.R, prf), Ru); if (d < L) s += Math.sqrt(e.snr); }
    const i = s + Math.SQRT1_2 * gauss(r), q = Math.SQRT1_2 * gauss(r); return Math.hypot(i, q);
  });
}
// the transmitter is on for τ: echoes landing in the first cτ/2 of the window are lost (eclipsed)
export const eclipsed = (R, tau, prf) => apparentRange(R, prf) < binWidth(tau);

// ------------------------------------------------------------------ mode C: velocity
export const LAM_X = 0.03;                                            // X-band fire-control radar, 10 GHz
// T flying at `speed` with aspect angle χ to the radar at t = 0: χ = 0 nose-on (hot), 90° beam, 180° tail (cold)
export function withAspect(T, radar, aspect, speed) {
  const L = los(T.p0, radar.p0), h = L.az + aspect;              // L.az: bearing from the target to the radar
  return { ...T, v: [speed * Math.sin(h), speed * Math.cos(h), 0] };
}
// split a target's velocity (relative to the radar) along the line of sight: closing speed, radial and
// tangential vectors. Only the radial part changes the range, so only it shifts the frequency.
export function velocitySplit(a, va, b, vb) {
  const L = los(a, b), rel = vb.map((x, k) => x - va[k]), along = rel[0] * L.u[0] + rel[1] * L.u[1] + rel[2] * L.u[2];
  const radial = L.u.map((x) => along * x), tangential = rel.map((x, k) => x - radial[k]);
  return { closing: -along, radial, tangential, aspect: Math.acos(Math.max(-1, Math.min(1, -along / (Math.hypot(...rel) || 1)))) };
}
// slow-time samples z[n] = Σ A e^{j(2π f n T + φ)} + sea clutter (a few lines near 0 Hz, spread σv) + unit
// noise; then a Hamming-windowed FFT, centred: { f (Hz), dB } with 0 dB = noise floor per bin
export function dopplerSpectrum(lines, { N, T, lam = LAM_X, cnr = 0, spread = 1, seed = 3 }) {
  const r = rng(seed >>> 0), re = new Float64Array(N), im = new Float64Array(N), cl = [];
  for (let k = 0; k < 12 && cnr > 0; k++) cl.push({ f: doppler(spread * gauss(r), lam), A: Math.sqrt(10 ** (cnr / 10) / 12), ph: 2 * Math.PI * r() });
  const all = [...lines.map((l) => ({ ...l, ph: l.ph ?? 2 * Math.PI * r() })), ...cl];
  let wsum = 0;
  for (let n = 0; n < N; n++) {
    const w = WINDOWS.hamming.w(n, N); wsum += w * w; let x = Math.SQRT1_2 * gauss(r), y = Math.SQRT1_2 * gauss(r);
    for (const l of all) { const a = 2 * Math.PI * l.f * n * T + l.ph; x += l.A * Math.cos(a); y += l.A * Math.sin(a); }
    re[n] = x * w; im[n] = y * w;
  }
  fft(re, im);
  const f = [], db = [];
  for (let i = 0; i < N; i++) { const k = (i + N / 2) % N; f.push((k < N / 2 ? k : k - N) / (N * T)); db.push(10 * Math.log10((re[k] ** 2 + im[k] ** 2) / wsum + 1e-12)); }
  return { f, db };
}
// Doppler resolution of N samples T apart, in Hz and m/s
export const dopplerBin = (N, T) => 1 / (N * T);
export const velocityBin = (N, T, lam = LAM_X) => lam / (2 * N * T);

// ------------------------------------------------------------------ mode D: angle
// Gaussian voltage pattern, −3 dB (power) at ±θ3/2: v(x) = exp(−2 ln2 x²/θ3²); angles in rad
export const volt = (x, bw) => Math.exp(-2 * Math.LN2 * (x / bw) ** 2);
// two beams squinted ±sq: A (at −sq), B (at +sq); Σ = A + B, Δ = B − A, Δ/Σ = tanh(4 ln2 θ sq/θ3²)
export function lobePair(theta, sq, bw) { const A = volt(theta + sq, bw), B = volt(theta - sq, bw); return { A, B, sum: A + B, diff: B - A, err: (B - A) / (B + A) }; }
export const errorSlope = (sq, bw) => 4 * Math.LN2 * sq / bw ** 2;          // d(Δ/Σ)/dθ at boresight, per rad
export const angleFromError = (err, sq, bw) => Math.atanh(Math.max(-0.999999, Math.min(0.999999, err))) / errorSlope(sq, bw);
// conical scan: the beam axis circles the boresight at squint sq; a target off by (x, y) is seen with an
// amplitude modulated at the scan rate, depth ∝ offset, phase = direction. Synchronous detection recovers it.
export const conscanAmp = (x, y, phi, sq, bw) => volt(Math.hypot(x - sq * Math.cos(phi), y - sq * Math.sin(phi)), bw);
export function conscanError(amps, phis, sq, bw) {
  let s = 0, c = 0, n = 0; amps.forEach((a, i) => { s += a; c += a * Math.cos(phis[i]); n += a * Math.sin(phis[i]); });
  const k = errorSlope(sq, bw); return { x: 2 * c / s / k, y: 2 * n / s / k, depth: 2 * Math.hypot(c, n) / s };
}
// target scintillation: an amplitude factor that changes from one dwell to the next (depth 0 = steady)
const scint = (r, depth) => Math.hypot(1 + depth * Math.SQRT1_2 * gauss(r), depth * Math.SQRT1_2 * gauss(r));
// one angle measurement of a target off boresight by (x, y) rad. Lobing: four dwells, each with its own
// fluctuation and noise; conical scan: 16 samples per turn, the fluctuation changing every quarter turn;
// monopulse: Σ, Δaz, Δel from the same pulses, so the fluctuation cancels in the ratio.
export function measureAngle(kind, x, y, { sq, bw, snr, fluct = 0, seed = 1 }) {
  const r = rng(seed >>> 0), a0 = Math.sqrt(snr), n = () => Math.SQRT1_2 * gauss(r), mag = (v) => Math.hypot(v + n(), n());
  if (kind === 'monopulse') {
    // four horns, separable patterns: Σ = (A+B)ₓ(A+B)ᵧ, Δaz = (B−A)ₓ(A+B)ᵧ, Δel = (A+B)ₓ(B−A)ᵧ, all from the same pulse
    const g = a0 * scint(r, fluct), ax = lobePair(x, sq, bw), ay = lobePair(y, sq, bw);
    const S = g * ax.sum * ay.sum, Dx = g * ax.diff * ay.sum, Dy = g * ax.sum * ay.diff;
    const Sr = S + n(), Si = n(), ex = ((Dx + n()) * Sr + n() * Si) / (Sr * Sr + Si * Si), ey = ((Dy + n()) * Sr + n() * Si) / (Sr * Sr + Si * Si);
    return { x: angleFromError(ex, sq, bw), y: angleFromError(ey, sq, bw) };
  }
  if (kind === 'seqlobe') {
    const d = [[-sq, 0], [sq, 0], [0, -sq], [0, sq]].map(([u, w]) => mag(a0 * scint(r, fluct) * volt(x - u, bw) * volt(y - w, bw)));
    return { x: angleFromError((d[1] - d[0]) / (d[1] + d[0]), sq, bw), y: angleFromError((d[3] - d[2]) / (d[3] + d[2]), sq, bw) };
  }
  const phis = Array.from({ length: 16 }, (_, i) => 2 * Math.PI * i / 16), q = [0, 1, 2, 3].map(() => scint(r, fluct));
  const amps = phis.map((p, i) => mag(a0 * q[i >> 2] * conscanAmp(x, y, p, sq, bw)));
  return conscanError(amps, phis, sq, bw);
}
