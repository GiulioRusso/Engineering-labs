import { near, ok } from '../../lib/testing.js';
import { lobes } from '../beams/model.js';
import { angleOf, track } from './model.js';

const rms = (h) => Math.sqrt(h.reduce((s, p) => s + (p.meas - p.th) ** 2, 0) / h.length), P = { amp: 2, sq: 1.5, bw: 4, gain: 0.4 };
export const tests = {
  'Δ/Σ gives the angle back'() { for (const a of [-2, 0.3, 1.7]) near(angleOf(lobes(a, 0, 1.5, 4).err, 1.5, 4), a, 1e-9, `${a}°`); },
  'monopulse: a flickering echo does not matter'() { ok(rms(track({ ...P, mode: 'both', fluct: 0.6 })) < 1e-9, 'rms error'); },
  'beams in turn: the flicker becomes an angle error'() { const calm = rms(track({ ...P, mode: 'turn' })), wild = rms(track({ ...P, mode: 'turn', fluct: 0.6 })); ok(wild > 2 * calm, `${wild} vs ${calm}`); },
};
