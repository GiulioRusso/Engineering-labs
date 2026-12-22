import { stepAt, advance, resting, lastFrame } from './steps.js';
const ok = (c, m) => { if (!c) throw new Error(m); };
const S = [{ at: 0 }, { at: 5 }, { at: 9, loop: true }], D = 12;
export const tests = {
  'the clock stops at the end of a step and stays in it'() {
    const a = advance(S, D, 4.99, 0.1); ok(a.stop && stepAt(S, a.t) === 0 && resting(S, D, a.t), 'stops before step 2');
    ok(!advance(S, D, 1, 0.1).stop && !resting(S, D, 4), 'runs inside the step'); ok(stepAt(S, 5) === 1, 'a step starts at its time');
    ok(resting(S, D, lastFrame(S, 1, D)), 'last frame rests');
  },
  'a looping step runs over its own span'() {
    const a = advance(S, D, 11.95, 0.1); ok(!a.stop && Math.abs(a.t - 9.05) < 1e-9, `wraps to its start: ${a.t}`); ok(!resting(S, D, 11.9999999), 'never rests');
  },
};
