// Electronic attack and protection. Burn-through of a self-screening or stand-off noise jammer as a target
// closes; spot, barrage and swept noise against a fixed or frequency-agile radar; range- and velocity-gate
// pull-off by a repeater (DRFM) against a split-gate tracker, and the ECCM that defeats each; noise against
// coherent false targets on a range–Doppler map, where processing gain separates them; and an adaptive
// sidelobe canceller that steers a null onto a stand-off jammer. Illustrative numbers. Pure, no DOM.
import { rng, gauss } from '../../lib/random.js';
import { C0, KB, T0, db, lin, signalPower, jammerPower, burnThrough } from '../radar/model.js';
export { db, lin, burnThrough };

// ---------------------------------------------------------------- burn-through: S, J and N at the radar
export const RADAR = { Pt: 100e3, G: lin(35), lam: C0 / 10e9, rcs: 10, Br: 1e6, F: lin(3) };
// powers (W) at range R; self-screening (jammer on the target) or stand-off at range Rj entering a sidelobe
export function budget(p, R) {
  const S = signalPower({ ...p, R }), N = KB * T0 * p.Br * p.F;
  const J = jammerPower({ ...p, Rj: p.standoff ? p.Rj : R, sidelobe: p.standoff ? lin(p.sl) : 1 });
  return { S, J, N, sjn: S / (J + N), snr: S / N, js: J / S };
}
// the range where S/(J+N) first reaches the required ratio, searched on a log grid (works for both geometries)
export function burnRange(p, needDb, Rmin = 300, Rmax = 400e3) {
  let lo = Math.log(Rmin), hi = Math.log(Rmax);
  if (db(budget(p, Rmin).sjn) < needDb) return NaN; if (db(budget(p, Rmax).sjn) >= needDb) return Rmax;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (db(budget(p, Math.exp(m)).sjn) >= needDb) lo = m; else hi = m; }
  return Math.exp(lo);
}
// one A-scope sweep: power per range bin re receiver noise (dB), noise and jamming as exponential (Rayleigh
// amplitude) samples, the echo in its bin; a cell-averaging CFAR threshold `cfar` dB above the local mean
export function aScope(b, Rt, Rmax, nb, seed, cfar = 13) {
  const r = rng(seed), floor = (b.J + b.N) / b.N, k = Math.round(Rt / Rmax * (nb - 1)), y = new Float64Array(nb);
  for (let i = 0; i < nb; i++) { const u = Math.max(1e-12, r()); y[i] = -Math.log(u) * floor; }
  if (k >= 0 && k < nb) y[k] += b.S / b.N * (0.6 + 0.8 * r());
  const dB = Array.from(y, (v) => db(v)), thr = db(floor) + cfar;
  return { dB, thr, hit: k >= 0 && k < nb && dB[k] > thr, k };
}

// ---------------------------------------------------------------- noise jamming in frequency
// the radar's frequency: fixed, or hopping every `dwell` seconds over the band (a fixed pseudo-random sequence)
export const BAND = [8.6e9, 10.4e9];
export function radarFreq(t, agile, dwell = 0.5, f0 = 9.5e9) {
  if (!agile) return f0;
  const k = Math.floor(t / dwell), r = rng(9173 * k + 7); r(); return BAND[0] + 0.05e9 + (BAND[1] - BAND[0] - 0.1e9) * r();
}
// the jammer's power spectral density (W/Hz) at f and time t:
// spot: Bj wide, centred where it last measured the radar (a reaction delay behind); barrage: the whole Bj
// around the band centre; swept: a narrow band (Bs) sweeping back and forth across Bj with period T
// every technique is one rectangular band at a time: { fc, B } (Hz), density Pj / B
export function jamBand(t, p) {
  const c = (BAND[0] + BAND[1]) / 2;
  if (p.type === 'spot') return { fc: radarFreq(Math.max(0, t - p.delay), p.agile, p.dwell), B: p.Bspot };
  if (p.type === 'barrage') return { fc: c, B: p.Bj };
  const u = (t / p.T) % 1; return { fc: c - p.Bj / 2 + p.Bj * (u < 0.5 ? 2 * u : 2 - 2 * u), B: p.Bs };
}
export function jamPSD(f, t, p, band = jamBand(t, p)) { return Math.abs(f - band.fc) <= band.B / 2 ? p.Pj / band.B : 0; }
// jamming power inside the radar's receiver band at time t (W): density × overlap of the two bands
export function jamInBand(t, p) {
  const fr = radarFreq(t, p.agile, p.dwell), { fc, B } = jamBand(t, p), ov = Math.max(0, Math.min(fr + p.Br / 2, fc + B / 2) - Math.max(fr - p.Br / 2, fc - B / 2));
  return p.Pj / B * ov;
}

// ---------------------------------------------------------------- range / velocity gate pull-off
// A repeater (DRFM) answers each pulse with a stronger copy. Phases: off (the gate tracks the skin echo),
// capture (copy on top of the echo, the tracker's AGC sets on it), walk-off (the copy's delay or Doppler shift
// grows as ½ a t²), drop (the jammer stops: the gate is left on nothing). A split-gate tracker moves its gate
// toward the side with more energy. ECCM: leading-edge tracking (range) or a range-rate / Doppler check (velocity).
export const PHASES = [['off', 0, 2], ['capture', 2, 3.5], ['walk-off', 3.5, 9], ['drop', 9, 12]];
export const phaseAt = (t) => PHASES.find(([, a, b]) => t >= a && t < b)?.[0] || 'drop';
export function pullOff(p) {
  const dt = 0.02, n = Math.round(12 / dt) + 1, W = p.cell, A = Math.sqrt(lin(p.js)), out = { t: [], skin: [], fals: [], gate: [], lost: [], on: [], caught: [] };
  const offset = (t) => (t < 3.5 ? 0 : Math.min(p.maxOff, 0.5 * p.rate * (t - 3.5) ** 2));
  const shape = (x) => Math.max(0, 1 - Math.abs(x) / W);                        // matched-filter response: a triangle one cell wide
  let g = 0, lost = false, caught = false;
  for (let i = 0; i < n; i++) {
    const t = i * dt, on = t >= 2 && t < 9, f = offset(t);
    const y = (x) => shape(x) ** 2 + (on ? A * A * shape(x - f) ** 2 : 0);      // power, the copy assumed non-coherent with the echo
    let e = 0, l = 0; const m = 24; for (let k = 0; k < m; k++) { const u = (k + 0.5) / m * W; e += y(g - u); l += y(g + u); }
    const tot = (e + l) / m;
    if (p.eccm && p.kind === 'range') { // leading edge: the earliest point above threshold near the gate
      let lead = NaN; for (let x = g - 3 * W; x <= g + 3 * W; x += W / 40) if (y(x) > 0.25) { lead = x; break; }
      if (Number.isFinite(lead)) g += Math.min(1, p.bw * dt) * (lead + W / 2 - g);   // the edge crosses ¼ power half a cell before the peak
    } else if (tot > 0.05) g += p.bw * dt * W * (l - e) / (l + e);
    // velocity ECCM: the Doppler gate drifts away from the range-rate the range tracker measures → deception declared, gate reset
    if (p.eccm && p.kind === 'velocity' && Math.abs(g) > 1.5 * W) { g = 0; caught = true; }
    lost = tot <= 0.05;
    out.t.push(t); out.skin.push(0); out.fals.push(on ? f : NaN); out.gate.push(g); out.lost.push(lost); out.on.push(on); out.caught.push(caught);
  }
  return out;
}
// the matched-filter (or Doppler filter-bank) output around the gate at one instant: skin and copy
export function gateView(p, t, xs) {
  const W = p.cell, A = Math.sqrt(lin(p.js)), on = t >= 2 && t < 9, f = t < 3.5 ? 0 : Math.min(p.maxOff, 0.5 * p.rate * (t - 3.5) ** 2), sh = (x) => Math.max(0, 1 - Math.abs(x) / W);
  return { skin: xs.map((x) => sh(x)), fals: xs.map((x) => (on ? A * sh(x - f) : 0)), off: f, on };
}

// ---------------------------------------------------------------- noise against coherent false targets
// range–Doppler cells after processing gain Gp = (time-bandwidth) × (pulses): an echo and DRFM copies are coherent
// and gain Gp; noise jamming is not, and only raises the floor. Values: power re receiver noise per cell.
export function rdMap(p, nx = 96, ny = 64, seed = 5) {
  const r = rng(seed), Gp = p.BT * p.N, Jn = p.mode !== 'drfm' ? lin(p.jn) : 0, out = new Float64Array(nx * ny);
  const tgt = [{ x: p.Rt, v: p.vt, P: lin(p.snr) * Gp }];
  if (p.mode !== 'noise') for (let k = 0; k < p.nft; k++) tgt.push({ x: p.Rt + (k + 1) * p.spacing, v: p.vt - 18 * (k + 1) * (p.vshift ? 1 : 0), P: lin(p.jsFT + p.snr) * Gp });
  const dR = p.Rmax / nx, dV = 2 * p.Vmax / ny, s2 = (u) => (Math.abs(u) < 1e-9 ? 1 : (Math.sin(Math.PI * u) / (Math.PI * u)) ** 2);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = (i + 0.5) * dR, v = -p.Vmax + (j + 0.5) * dV; let s = 0;
    for (const T of tgt) s += T.P * s2((x - T.x) / dR) * s2((v - T.v) / dV);
    out[j * nx + i] = (1 + Jn) * -Math.log(Math.max(1e-12, r())) + s;
  }
  return { cells: out, nx, ny, dR, dV, Gp, targets: tgt };
}

// ---------------------------------------------------------------- adaptive sidelobe cancellation
// uniform line array, half-wavelength spacing; steering vector a(θ); quiescent weights: a taper on a(0).
// With one jammer of power J (re element noise 1) the optimum (MVDR / Sherman–Morrison) weights are
// w = R⁻¹ w₀ with R = I + J a_j a_jᴴ  →  w = w₀ − a_j (a_jᴴ w₀) J / (1 + N J)
const steer = (N, th) => { const k = Math.PI * Math.sin(th * Math.PI / 180); return Array.from({ length: N }, (_, n) => [Math.cos(k * (n - (N - 1) / 2)), Math.sin(k * (n - (N - 1) / 2))]); };
// the real array: every channel has a small gain and phase error (p.err % rms) the weights do not know about;
// this, not the algorithm, limits how deep a null can be
const real = (p, th) => { const r = rng(4242), e = (p.err || 0) / 100; return steer(p.N, th).map(([a, b]) => { const g = 1 + e * gauss(r), d = e * gauss(r); return [g * (a * Math.cos(d) - b * Math.sin(d)), g * (a * Math.sin(d) + b * Math.cos(d))]; }); };
export function taper(N, kind) { return Array.from({ length: N }, (_, n) => (kind === 'uniform' ? 1 : 0.54 - 0.46 * Math.cos(2 * Math.PI * n / (N - 1)))); }
export function weights(p) {
  const N = p.N, tp = taper(N, p.taper), w0 = steer(N, 0).map(([a, b], n) => [a * tp[n], b * tp[n]]);
  if (!p.cancel) return w0;
  const aj = steer(N, p.thj), J = lin(p.jnr); let pr = 0, pi = 0;                     // a_jᴴ w₀
  for (let n = 0; n < N; n++) { pr += aj[n][0] * w0[n][0] + aj[n][1] * w0[n][1]; pi += aj[n][0] * w0[n][1] - aj[n][1] * w0[n][0]; }
  const g = J / (1 + N * J);
  return w0.map(([a, b], n) => [a - g * (aj[n][0] * pr - aj[n][1] * pi), b - g * (aj[n][1] * pr + aj[n][0] * pi)]);
}
// array gain toward θ: |wᴴ a(θ)|², normalised to the quiescent beam's peak (dB)
export function pattern(p, ths) {
  const w = weights(p), w0 = weights({ ...p, cancel: false }), N = p.N, g = (W, th) => { const a = real(p, th); let r = 0, i = 0; for (let n = 0; n < N; n++) { r += W[n][0] * a[n][0] + W[n][1] * a[n][1]; i += W[n][0] * a[n][1] - W[n][1] * a[n][0]; } return r * r + i * i; };
  const ref = g(w0, 0); return ths.map((th) => db(Math.max(1e-12, g(w, th) / ref)));
}
// output powers re element noise: jammer, noise, target (unit power per element at θ = 0)
export function canceller(p) {
  const w = weights(p), ref = weights({ ...p, cancel: false }), N = p.N, gain = (W, th) => { const a = real(p, th); let r = 0, i = 0; for (let n = 0; n < N; n++) { r += W[n][0] * a[n][0] + W[n][1] * a[n][1]; i += W[n][0] * a[n][1] - W[n][1] * a[n][0]; } return r * r + i * i; };
  const noise = (W) => W.reduce((s, [a, b]) => s + a * a + b * b, 0), J = lin(p.jnr), S = lin(p.snr);
  const out = (W) => ({ J: J * gain(W, p.thj), N: noise(W), S: S * gain(W, 0) });
  const o = out(w), q = out(ref);
  return { ...o, sinr: o.S / (o.J + o.N), q, qsinr: q.S / (q.J + q.N), cancel: db(q.J / Math.max(1e-30, o.J)) };
}
export { gauss };
