// What the information topics share: a colour for each symbol, tiles with a digit, and a running clock for repeating draws.
import { rng } from '../lib/random.js';

export const TINT = ['--c-B', '--c-I', '--c-v', '--c-E', '--c-F', '--c-north'];
// a row of tiles with digits on a lit drawing `c`: tiles(c, x of the first, z, 'digits', { w, tint: (i, digit) => colour, lift: (i) => height })
export function tiles(c, x, z, digits, { w = 0.5, tint = (i, d) => (d === '1' ? '--c-B' : '--c-ref'), lift } = {}) {
  [...digits].forEach((d, i) => { if (d === ' ') return; const X = x + i * w, Z = z + (lift ? lift(i) : 0); c.block([X, 0, Z], w * 0.86, 0.3, w * 0.86, tint(i, d)); c.text(d, X, Z, 'white'); });
}
// numbers between 0 and 1 that stay the same for ball i: chance(i, which draw)
const LUCK = (() => { const r = rng(17); return Array.from({ length: 2400 }, () => r()); })();
export const chance = (i, j) => LUCK[(3 * i + j) % 2400];
// flowing balls: calls draw(number of the ball, 0 … 1 on its way) for each one on the road at time t
export function stream(t, { every = 0.5, trip = 3 }, draw) { const n = Math.floor(t / every); for (let i = Math.max(0, n - Math.ceil(trip / every)); i <= n; i++) { const u = (t - i * every) / trip; if (u >= 0 && u <= 1) draw(i, u); } }
