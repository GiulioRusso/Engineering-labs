import { near, ok } from '../../lib/testing.js';
import { beat, speedOf, turnsPerPulse, reportedSpeed, speedLimit, blindStep, blocked, drawnSpeed, hitTime, arrival, pathAt, crests, C, T, K } from './model.js';
import { velocitySplit, withAspect, unambiguousVelocity, blindSpeed, LAM_X } from '../modes/model.js';

const deg = Math.PI / 180;
export const tests = {
  'the worked example: 150 m/s at 3 cm beats at 10 kHz, and back'() {
    near(beat(150), 10e3, 1e-12, 'f_d'); near(speedOf(10e3), 150, 1e-12, 'v'); near(beat(150, 60 * deg), 5e3, 1e-9, 'half at 60°'); ok(Math.abs(beat(150, 90 * deg)) < 1e-9, 'zero side-on'); near(beat(150, Math.PI), -10e3, 1e-12, 'away');
  },
  'cos χ agrees with the 3D line-of-sight split of the raid model'() {
    for (const a of [0, 40, 90, 150]) { const R = { p0: [0, 0, 0], v: [0, 0, 0] }, A = withAspect({ p0: [3e4, 4e4, 0] }, R, a * deg, 150), s = velocitySplit(R.p0, R.v, A.p0, A.v); ok(Math.abs(s.closing - 150 * Math.cos(a * deg)) < 1e-9, `${a}°`); }
  },
  'folding: 12 kHz sees 10 kHz as −2 kHz; blind when the beat is the PRF'() {
    near(turnsPerPulse(150, 12e3), 10 / 12, 1e-12, 'turns'); near(reportedSpeed(150, 12e3), -30, 1e-9, 'flies away at 30 m/s'); near(reportedSpeed(150, 40e3), 150, 1e-9, 'honest');
    near(speedLimit(12e3), unambiguousVelocity(12e3, LAM_X), 1e-12, 'λPRF/4'); near(blindStep(10e3), blindSpeed(1, 10e3, LAM_X), 1e-12, 'λPRF/2'); ok(blocked(150, 10e3, 15) && blocked(300, 10e3, 15) && !blocked(150, 12e3, 15), 'blind at multiples only');
  },
  'the drawn crests: hits lie on the path, echoes arrive 1 + Kv times as often'() {
    for (const vr of [150, 250, 0, -150]) {
      const P = { p: [9, 0], v: [-drawnSpeed(vr), 0], t0: 0 }, th = hitTime(P, 1); near(Math.hypot(...pathAt(P, th)), C * (th - 1), 1e-12, 'on the path');
      near(T / (arrival(P, 1 + T) - arrival(P, 1)), 1 + K * vr, 1e-9, `echo rate at ${vr} m/s`);
    }
    const P = { p: [4, 1], v: [0.1, 0.2], t0: 2 }, th = hitTime(P, 3); near(Math.hypot(...pathAt(P, th)), C * (th - 3), 1e-12, 'oblique path');
    const w = crests({ p: [9, 0], v: [-drawnSpeed(150), 0], t0: 0 }, 11); near(Math.abs((w.back[1].from[0] - w.back[1].r) - (w.back[0].from[0] - w.back[0].r)), C * T / 1.25, 1e-9, 'echo crests closer together'); ok(w.out.length > 5 && w.back.length > 5, 'both waves in the air');
  },
};
