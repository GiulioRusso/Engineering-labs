import { near, ok } from '../../lib/testing.js';
import { beamWidth, turning, ageTurning, sweeping, ageSweeping, raster, ageRaster } from './model.js';

export const tests = {
  'age: the beam really pointed there that long ago'() {
    for (const t of [3.2, 7.9, 11.1]) for (const az of [0.4, 2.5, 5.9]) near(turning(t - ageTurning(t, 5, az), 5), az, 1e-9, 'turning');
    for (const t of [3.2, 7.9, 11.1]) for (const az of [-0.4, 0.1, 0.45]) near(sweeping(t - ageSweeping(t, 4, 0, 0.5, az), 4, 0, 0.5), az, 1e-9, 'sweeping');
    ok(ageSweeping(1, 4, 0, 0.5, 0.6) === Infinity, 'outside the sector');
  },
  'raster: same bar and same place that long ago'() { for (const [k, x] of [[0, 0.3], [2, -0.6], [3, 0.8]]) { const a = ageRaster(9.7, 4, 1.2, k, x), p = raster(9.7 - a, 4, 1.2); near(p.bar, k, 1e-9, 'bar'); near(p.x, x, 1e-9, 'x'); } },
  'beam: 2 m at 3 cm is 0.76°'() { near(beamWidth(2) * 180 / Math.PI, 0.7615, 1e-3, 'deg'); },
};
