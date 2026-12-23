// Searching with a beam: where it points, when it last passed over a target, and what a round screen shows.
// Angles in rad unless named; pure, no DOM.
const TAU = 2 * Math.PI, wrap = (a) => ((a % TAU) + TAU) % TAU;
export const beamWidth = (D, lam = 0.03) => 0.886 * lam / D;                      // a uniform antenna D metres wide
// pointing direction of a turning antenna (clockwise, one turn every T) or one that sweeps ±half around az0
export const turning = (t, T) => wrap(TAU * t / T);
export const sweeping = (t, T, az0, half) => { const u = ((t / T) % 1 + 1) % 1; return az0 + half * (u < 0.5 ? 4 * u - 1 : 3 - 4 * u); };
// time since the beam last crossed the direction az (Infinity: never looks there)
export const ageTurning = (t, T, az) => wrap(TAU * t / T - az) / TAU * T;
export function ageSweeping(t, T, az0, half, az) {
  const x = (Math.atan2(Math.sin(az - az0), Math.cos(az - az0)) / half + 1) / 2; if (x < 0 || x > 1) return Infinity;
  const u = ((t / T) % 1 + 1) % 1, a = (((u - x / 2) % 1) + 1) % 1, b = (((u - 1 + x / 2) % 1) + 1) % 1; return Math.min(a, b) * T;
}
// raster: bar k of n is swept in `dwell` seconds, alternately right and left. x in −1…1 across the sector
export function raster(t, n, dwell) { const f = ((t / dwell) % n + n) % n, k = Math.min(n - 1, Math.floor(f)), u = f - k; return { bar: k, x: k % 2 ? 1 - 2 * u : 2 * u - 1 }; }
export const barElevation = (k, n, step) => step * (k + 0.5);
export function ageRaster(t, n, dwell, k, x) { const f = ((t / dwell) % n + n) % n, h = k + (k % 2 ? (1 - x) / 2 : (1 + x) / 2); return (((f - h) % n) + n) % n * dwell; }
