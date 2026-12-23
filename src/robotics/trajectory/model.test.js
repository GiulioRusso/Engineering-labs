import { LAW, slosh, SPILL } from './model.js';
import { near, ok } from '../../lib/testing.js';

const DEG = Math.PI / 180, top = (law, vc) => Math.max(...slosh((t) => LAW[law](0, 90, vc, 2, t).a * DEG, 3.2).map(Math.abs));
export const tests = {
  'water in a glass: a steady push tips it by atan(a/g), a sudden one by almost twice that'() {
    const w = slosh(() => 2, 8), eq = Math.atan2(2, 9.81); near(w.at(-1), eq, 1e-3, 'at rest'); near(Math.max(...w) / eq, 1 + Math.exp(-Math.PI * 0.06 / Math.sqrt(1 - 0.06 ** 2)), 0.02, 'overshoot');
  },
  '0 to 90° in 2 s: trapezoid and cubic spill, the quintic does not'() {
    ok(top('trap', 60) > SPILL && top('cubic') > SPILL, 'jumps in acceleration spill'); ok(top('quintic') < 0.8 * SPILL, 'smooth start keeps the water in'); ok(top('trap', 46) > 1.5 * top('trap', 60), 'the shorter the jolt, the worse');
  },
};
