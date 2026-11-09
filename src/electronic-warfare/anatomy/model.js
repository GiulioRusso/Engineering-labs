// Pulse anatomy: which component of the transmit / receive chain shapes which part of the pulse. One knob at a
// time moves away from a nominal chain (the fingerprint model, no tolerance spread, no noise); eleven pulse
// features are measured on the front edge, the plateau, the back edge, the phase, the IQ plane and the
// spectrum, and compared with the nominal pulse. Rules of thumb (rise ≈ 0.35 / f₃dB, overshoot from ζ,
// droop from τ, offset from ppm, image from IQ mismatch, compression from the Saleh curve) are drawn next to
// the measured sweep. Illustrative coefficients. Pure, no DOM.
import { DEFAULTS, run, measure, salehA, irr, butter, filterC, FS, T0 } from '../fingerprint/model.js';
import { fft } from '../../lib/dsp.js';

const ns = 1e-9, us = 1e-6, MHz = 1e6, kHz = 1e3, deg = 180 / Math.PI, RSAT = 1 / Math.sqrt(1.1517);

// the PA output is normalised at the nominal drive (paRef), so that compression shows in the level
// the nominal chain: a clean 1 µs pulse, first-order (RC) switch edges, almost no droop, a 1.5 MHz LO
// offset in the receiver (so that the pulse turns in the IQ plane and IQ mismatch becomes visible)
export const BASE = { ...DEFAULTS, wf: 'pulse', pw: 1 * us, edge: 'rc', zeta: 1, rise: 20 * ns, fall: 30 * ns, taud: 1000 * us, ripple: 0, fr: 3 * MHz, spread: 0, snr: 60, lo: 1.5e6, drive: -12, paRef: -12, fsc: 3 };   // ADC full scale 3× the nominal top: room for a compressed but louder pulse

// the knobs, grouped by component: nominal and a "stressed" value for the cause-and-effect map
export const COMPONENTS = { mod: 'Modulator', osc: 'Oscillator · IQ mod', pa: 'Power amplifier', txf: 'Tx filter', lo: 'Rx LO', rxf: 'Rx filter', iq: 'Rx IQ', adc: 'ADC' };
export const KNOBS = [
  { id: 'rise', comp: 'mod', label: 'rise time', unit: 'ns', min: 2, max: 150, log: true, nom: 20, stress: 80, set: (P, v) => ({ ...P, rise: v * ns }) },
  { id: 'fall', comp: 'mod', label: 'fall time', unit: 'ns', min: 2, max: 150, log: true, nom: 30, stress: 120, set: (P, v) => ({ ...P, fall: v * ns }) },
  { id: 'zeta', comp: 'mod', label: 'switch damping ζ', unit: '', min: 0.1, max: 1.5, nom: 1.5, stress: 0.25, set: (P, v) => ({ ...P, edge: '2nd', zeta: v }) },   // a resonant (2nd-order) switch
  { id: 'taud', comp: 'mod', label: 'droop time constant', unit: 'µs', min: 2, max: 1000, log: true, nom: 1000, stress: 8, set: (P, v) => ({ ...P, taud: v * us }) },
  { id: 'ripple', comp: 'mod', label: 'supply ripple', unit: '%', min: 0, max: 8, nom: 0, stress: 3, set: (P, v) => ({ ...P, ripple: v / 100 }) },
  { id: 'cfo', comp: 'osc', label: 'oscillator offset', unit: 'ppm', min: -30, max: 30, nom: 0, stress: 10, set: (P, v) => ({ ...P, cfo: v }) },
  { id: 'lw', comp: 'osc', label: 'phase-noise linewidth', unit: 'kHz', min: 0, max: 300, nom: 0, stress: 100, set: (P, v) => ({ ...P, lw: v * kHz }) },
  { id: 'txg', comp: 'osc', label: 'Tx IQ gain mismatch', unit: 'dB', min: 0, max: 2, nom: 0, stress: 1, set: (P, v) => ({ ...P, txg: v }) },
  { id: 'drive', comp: 'pa', label: 'PA drive re saturation', unit: 'dB', min: -20, max: 4, nom: -12, stress: 0, set: (P, v) => ({ ...P, drive: v }) },
  { id: 'ampm', comp: 'pa', label: 'PA AM/PM strength', unit: '×', min: 0, max: 3, nom: 1, stress: 2.5, set: (P, v) => ({ ...P, ampm: v }) },
  { id: 'txbw', comp: 'txf', label: 'Tx filter bandwidth', unit: 'MHz', min: 5, max: 300, log: true, nom: 60, stress: 15, set: (P, v) => ({ ...P, txbw: v * MHz }) },
  { id: 'txord', comp: 'txf', label: 'Tx filter order', unit: '', min: 1, max: 8, step: 1, nom: 3, stress: 7, set: (P, v) => ({ ...P, txord: Math.round(v) }) },
  { id: 'txrip', comp: 'txf', label: 'Tx passband ripple', unit: 'dB', min: 0, max: 3, nom: 0, stress: 1.5, set: (P, v) => ({ ...P, txrip: v }) },
  { id: 'lo', comp: 'lo', label: 'Rx LO offset', unit: 'kHz', min: -3000, max: 3000, nom: 1500, stress: 2500, set: (P, v) => ({ ...P, lo: v * kHz }) },
  { id: 'rxbw', comp: 'rxf', label: 'Rx filter bandwidth', unit: 'MHz', min: 3, max: 400, log: true, nom: 100, stress: 8, set: (P, v) => ({ ...P, rxbw: v * MHz }) },
  { id: 'rxg', comp: 'iq', label: 'Rx IQ gain mismatch', unit: 'dB', min: 0, max: 3, nom: 0, stress: 1.5, set: (P, v) => ({ ...P, rxg: v }) },
  { id: 'bits', comp: 'adc', label: 'ADC bits', unit: '', min: 5, max: 16, step: 1, nom: 12, stress: 6, set: (P, v) => ({ ...P, bits: Math.round(v) }) },
  { id: 'fsadc', comp: 'adc', label: 'ADC sample rate', unit: 'MS/s', min: 50, max: 1000, log: true, nom: 500, stress: 80, set: (P, v) => ({ ...P, fsadc: v * MHz }) },
];
export const knob = (id) => KNOBS.find((k) => k.id === id);

// the pulse features, by the part of the pulse they describe; `step` is a just-noticeable change
export const REGIONS = { front: 'front edge', plateau: 'plateau', back: 'back edge', phase: 'phase', iq: 'IQ plane', spec: 'spectrum' };
export const FEATURES = [
  { id: 'rise', label: 'rise time', unit: 'ns', region: 'front', step: 5 },
  { id: 'over', label: 'overshoot', unit: '%', region: 'front', step: 2 },
  { id: 'kick', label: 'edge phase kick', unit: '°', region: 'front', step: 2 },
  { id: 'level', label: 'plateau level', unit: 'dB', region: 'plateau', step: 0.3 },
  { id: 'droop', label: 'droop', unit: '%', region: 'plateau', step: 1 },
  { id: 'ripple', label: 'ripple', unit: '% p-p', region: 'plateau', step: 1 },
  { id: 'fall', label: 'fall time', unit: 'ns', region: 'back', step: 5 },
  { id: 'cfo', label: 'frequency offset', unit: 'kHz', region: 'phase', step: 50 },
  { id: 'phrms', label: 'phase wander', unit: '° rms', region: 'phase', step: 1 },
  { id: 'image', label: 'IQ image', unit: 'dBc', region: 'iq', step: 6 },
  { id: 'b99', label: '99 % bandwidth', unit: 'MHz', region: 'spec', step: 1.5 },
];

// 99 % occupied bandwidth of z (Hz)
export function occupied(z, fs, frac = 0.99) {
  const n = 2 ** Math.ceil(Math.log2(z.re.length)), re = new Float64Array(n), im = new Float64Array(n); re.set(z.re); im.set(z.im); fft(re, im);
  const p = [], f = []; for (let i = 0; i < n; i++) { const k = (i + n / 2) % n; f.push((k < n / 2 ? k : k - n) * fs / n); p.push(re[k] ** 2 + im[k] ** 2); }
  const tot = p.reduce((a, b) => a + b, 0), lo = (1 - frac) / 2 * tot; let c = 0, a = 0, b = n - 1;
  for (let i = 0; i < n; i++) { c += p[i]; if (c >= lo) { a = i; break; } }
  c = 0; for (let i = n - 1; i >= 0; i--) { c += p[i]; if (c >= lo) { b = i; break; } }
  return f[b] - f[a];
}
// IQ image: least-squares fit z ≈ a e^{jθ} + b e^{−jθ} on the plateau, θ = 2π·cfo·t; returns 20 log |b/a|
export function imageLevel(z, ts, idx, cfo) {
  let uu = 0, uvr = 0, uvi = 0, zur = 0, zui = 0, zvr = 0, zvi = 0; const n = idx.length;
  for (const i of idx) { const th = 2 * Math.PI * cfo * ts[i], c = Math.cos(th), s = Math.sin(th), x = z.re[i], y = z.im[i];
    zur += x * c + y * s; zui += y * c - x * s; zvr += x * c - y * s; zvi += y * c + x * s; uvr += Math.cos(2 * th); uvi += -Math.sin(2 * th); uu += 1; }
  // [uu  g][a]   [zu]      g = Σ e^{−2jθ} = ⟨u, v⟩ (u = e^{jθ}, v = e^{−jθ})
  // [g* uu][b] = [zv]
  const det = uu * uu - (uvr * uvr + uvi * uvi); if (!n || det < 1e-9 * uu * uu) return -80;
  const ar = (uu * zur - (uvr * zvr - uvi * zvi)) / det, ai = (uu * zui - (uvr * zvi + uvi * zvr)) / det;
  const br = (uu * zvr - (uvr * zur + uvi * zui)) / det, bi = (uu * zvi - (uvr * zui - uvi * zur)) / det;
  return Math.max(-80, 20 * Math.log10(Math.hypot(br, bi) / Math.max(1e-12, Math.hypot(ar, ai))));
}
// every feature of the pulse at one stage (z sampled at times ts)
export function features(z, ts, P) {
  const m = measure(z, ts, P), L = m.L || 1, over = Math.max(0, (Math.max(...m.mag) / L - 1) * 100);
  let kick = 0; for (let i = 0; i < ts.length; i++) if (ts[i] >= m.r10 && ts[i] <= m.r90 + 25 * ns && m.mag[i] > 0.3 * L) kick = Math.max(kick, Math.abs(m.det[i]) * deg);
  const fs = 1 / (ts[1] - ts[0]);
  return { m, rise: m.rise / ns, over, kick, L, level: 0, droop: 100 * m.droop, ripple: 100 * m.ripple, fall: m.fall / ns, cfo: m.cfo / kHz, phrms: m.phRms * deg, image: imageLevel(z, ts, m.idx, m.cfo), b99: occupied(z, fs) / MHz };
}
// where to measure: what the transmitter radiates (after its filter) or what the receiver records (ADC)
export const AT = { tx: 4, rx: 9 };
export function pulseAt(P, at = 'rx') {
  const R = run(P, 1, { noise: false, ideal: true }), s = R.stages[AT[at]], ts = s.t || Array.from({ length: s.z.re.length }, (_, i) => i / s.fs);
  return { R, s, ts, f: features(s.z, ts, P) };
}
// features of P relative to the nominal pulse: the plateau level in dB re nominal
export function compare(P, nom, at) { const p = pulseAt(P, at); p.f.level = 20 * Math.log10(p.f.L / nom.f.L); return p; }
// the cause-and-effect map: for every knob, the change of every feature (in just-noticeable steps) when that
// knob alone goes from nominal to its stressed value
export function sensitivity(at = 'rx', base = BASE) {
  const nom = pulseAt(base, at);
  return KNOBS.map((k) => { const p = compare(k.set(base, k.stress), nom, at); return FEATURES.map((F) => (p.f[F.id] - (F.id === 'level' ? 0 : nom.f[F.id])) / F.step); });
}
// one feature against one knob
export function sweep(kid, fid, at = 'rx', base = BASE, n = 13) {
  const k = knob(kid), nom = pulseAt(base, at), xs = Array.from({ length: n }, (_, i) => { const u = i / (n - 1); return k.log ? k.min * (k.max / k.min) ** u : k.min + (k.max - k.min) * u; }).map((v) => (k.step ? Math.round(v) : v));
  return { xs, ys: xs.map((v) => compare(k.set(base, v), nom, at).f[fid]) };
}

// rules of thumb, where one applies: the feature predicted from the knob value v (and the rest of the chain)
// 10–90 % rise time × −3 dB frequency of a Butterworth low-pass of order n: 0.35 for n = 1, larger for steeper
// filters (measured once from the filter's own step response)
const KN = {};
export function riseFactor(n) {
  if (KN[n]) return KN[n];
  const N = 8192, fc = 10 * MHz, z = { re: Float64Array.from({ length: N }, (_, i) => (i >= 500 && i < 4500 ? 1 : 0)), im: new Float64Array(N) }, ts = Array.from({ length: N }, (_, i) => i / FS);
  return (KN[n] = measure(filterC(z, FS, (f) => butter(f, fc, n)), ts, { ...BASE, pw: 4 * us }).rise * fc);
}
export function law(kid, fid, v, P) {
  const tr = (f, n) => riseFactor(n) / f / ns;                     // rise of one filter (ns); the Tx filter's baseband cutoff is half its RF band
  const edge = (t0, txbw = P.txbw, rxbw = P.rxbw) => Math.sqrt(t0 ** 2 + tr(txbw / 2, P.txord) ** 2 + tr(rxbw, P.rxord) ** 2);   // edges in series add in quadrature
  if (fid === 'rise' && kid === 'rise') return edge(v);
  if (fid === 'fall' && kid === 'fall') return edge(v);
  if (fid === 'rise' && kid === 'txbw') return edge(P.rise / ns, v * MHz);
  if (fid === 'rise' && kid === 'rxbw') return edge(P.rise / ns, P.txbw, v * MHz);
  if (fid === 'over' && kid === 'zeta') return v < 1 ? 100 * Math.exp(-Math.PI * v / Math.sqrt(1 - v * v)) : 0;
  if (fid === 'droop' && kid === 'taud') return 100 * (1 - Math.exp(-0.8 * (P.pw - 0.05 * us) / (v * us)));
  if (fid === 'cfo' && kid === 'cfo') return (v * 1e-6 * P.fc + P.lo) / kHz;
  if (fid === 'cfo' && kid === 'lo') return (P.cfo * 1e-6 * P.fc + v * kHz) / kHz;
  if (fid === 'image' && kid === 'rxg') return v ? -10 * Math.log10(irr(v, 0)) : -80;
  if (fid === 'level' && kid === 'drive') return 20 * Math.log10(salehA(RSAT * 10 ** (v / 20)) / salehA(RSAT * 10 ** (BASE.paRef / 20)));
  return null;
}
export const LAW_NAME = { rise: '√(t_switch² + t_Tx² + t_Rx²), each filter t = k_n / f₃dB (k₁ = 0.35)', fall: 'same rule for the back edge', over: 'overshoot = e^(−πζ/√(1−ζ²))', droop: 'droop = 1 − e^(−t/τ)', cfo: 'offset = ppm · f_c + LO', image: 'image = 1 / IRR(gain mismatch)', level: 'Saleh AM/AM curve' };
export { T0, FS };
