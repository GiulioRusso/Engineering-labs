import { pick, signal, speed, place, height } from './model.js';
import { near } from '../../lib/testing.js';
export const tests = {
  'the narrower the rectangle, the closer it reads the value of the signal'() { near(pick(signal, 0.7, 1e-3), signal(0.7), 1e-6); const e = (w) => Math.abs(pick(signal, 0.7, w) - signal(0.7)); near(e(0.4) / e(0.2), 4, 0.05, 'error falls with w²'); },
  'any push of area 1 leaves a 1 kg cart at 1 m/s'() { for (const w of [2, 0.5, 0.01]) { near(speed(3, w), 1, 1e-12); near(place(3, w), 3 - w / 2, 1e-12); near(height(w) * w, 1, 1e-12); } },
};
