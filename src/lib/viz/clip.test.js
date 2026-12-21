import { clip, clipPath } from './clip.js';
const eq = (a, b) => { if (JSON.stringify(a?.map?.((v) => +v.toFixed(6)) ?? a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); };
const U = [0, 1];
export const tests = {
  'inside, crossing, outside, undefined'() { eq(clip(0.2, 0.2, 0.8, 0.8, U, U), [0.2, 0.2, 0.8, 0.8]); eq(clip(-1, 0.5, 2, 0.5, U, U), [0, 0.5, 1, 0.5]); eq(clip(0.5, 0.5, 0.5, 9, U, U), [0.5, 0.5, 0.5, 1]); eq(clip(-1, 2, 2, 3, U, U), null); eq(clip(0, NaN, 1, 1, U, U), null); },
  'a path is cut into segments'() { eq(clipPath([[0.5, 0.5], [0.5, 2], [0.7, 2]], U, U), [0.5, 0.5, 0, 0.5, 1, 0]); },
};
