import { near } from '../testing.js';
import { sinceBounce, sentAt } from './wavefield.js';

export const tests = {
  'retarded time: the echo travelled from where the target was'() {
    const P = [5, 1], V = [-0.3, 0.2], C = 1.6, x = [1, -0.5], s = sinceBounce(x, P, V, C), b = [P[0] - V[0] * s, P[1] - V[1] * s];
    near(Math.hypot(x[0] - b[0], x[1] - b[1]), C * s, 1e-12, 'light path'); near(sentAt(x, 7, P, V, C), 7 - s - Math.hypot(...b) / C, 1e-12, 'sent');
  },
  'an approaching target squeezes the echo by (C + v)/(C − v)'() {
    const C = 1.6, v = 0.2, at = (t) => sentAt([0, 0], t, [6 - v * t, 0], [-v, 0], C); near(at(1) - at(0), (C + v) / (C - v), 1e-12, 'closing'); near(sentAt([0, 0], 3, [4, 0], [0, 0], C), 3 - 8 / C, 1e-12, 'at rest: 2R/c');
  },
};
