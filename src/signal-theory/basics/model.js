// The basic signals, as functions of time. Pure, no DOM.
export const step = (t) => (t >= 0 ? 1 : 0);
export const ramp = (t) => Math.max(0, t);
export const rect = (t, w) => (Math.abs(t) <= w / 2 ? 1 : 0);
export const tri = (t, w) => Math.max(0, 1 - Math.abs(t) / w);                 // half width w: base 2w
export const sinc = (x) => (Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));
export const gauss = (t, s) => Math.exp(-t * t / (2 * s * s));
// a glass filled at rate q for t in [t0, t0 + w], then emptied at the same rate if drain: the water level (unit area: rate × time)
export const level = (t, { q, t0, w, drain }) => q * (Math.min(Math.max(t - t0, 0), w) - (drain ? Math.min(Math.max(t - t0 - w, 0), w) : 0));
// ink spreading in a still tube from one point: concentration, with diffusion constant D (width √(2Dt))
export const ink = (x, t, D) => gauss(x, Math.sqrt(2 * D * t)) / Math.sqrt(4 * Math.PI * D * t);
// the average of n cosines from 0 to W: becomes sinc(2Wt) as n grows
export const cosines = (t, W, n) => { let s = 0; for (let k = 0; k < n; k++) s += Math.cos(2 * Math.PI * W * (k + 0.5) / n * t); return s / n; };
