import { network, bump, loop, NYQ } from './model.js';
import { evalTF, margins, cabs } from '../tf.js';
import { near, ok } from '../../lib/testing.js';

const par = (a, b) => { const n = [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], d = [a[0] + b[0], a[1] + b[1]], m = d[0] ** 2 + d[1] ** 2; return [(n[0] * d[0] + n[1] * d[1]) / m, (n[1] * d[0] - n[0] * d[1]) / m]; };
const cap = (C, w) => [0, -1 / (w * C)], R1 = 1e5, R2 = 25e3, C1 = 1e-5, C2 = 1e-4;

export const tests = {
  'the three networks agree with the voltage divider of their impedances'() {
    for (const w of [0.03, 0.4, 2, 30]) for (const [kind, Zs, Zp] of [['lead', par([R1, 0], cap(C1, w)), [R2, 0]], ['lag', [R1, 0], [R2, cap(C2, w)[1]]], ['leadlag', par([R1, 0], cap(C1, w)), [R2, cap(C2, w)[1]]]]) {
      const d = [Zs[0] + Zp[0], Zs[1] + Zp[1]], m = d[0] ** 2 + d[1] ** 2, want = [(Zp[0] * d[0] + Zp[1] * d[1]) / m, (Zp[1] * d[0] - Zp[0] * d[1]) / m], g = evalTF(network(kind, { R1, R2, C1, C2 }), [0, w]);
      near(g[0], want[0], 1e-9, `${kind} re`); near(g[1], want[1], 1e-9, `${kind} im`);
    }
  },
  'zeros and poles: the lead has its zero first, the lag its pole, the lead–lag both; the phase bump is arcsin'() {
    const a = network('lead', { R1, R2, C1, C2 }), b = network('lag', { R1, R2, C1, C2 }), c = network('leadlag', { R1, R2, C1, C2 });
    near(a.z[0], 1, 1e-12, 'z'); near(a.p[0], 5, 1e-12, 'p'); ok(b.p[0] < b.z[0], 'lag'); ok(c.p[0] < c.z[0] && c.z[1] < c.p[1], 'lead–lag'); near(c.p[0] * c.p[1], c.z[0] * c.z[1], 1e-9, 'gain 1 at both ends');
    const q = bump(1, 5), g = evalTF(a, [0, q.w]); near(Math.atan2(g[1], g[0]) * 180 / Math.PI, q.phi, 1e-9, 'phase');
  },
  'the design: lead lifts a phase margin of 5° above 40°, lag allows ten times the gain'() {
    const s = { ...NYQ, K: 2.5, cz: 1, cp: 20, lz: 0.05, lp: 0.005 }; near(margins(loop({ ...s, comp: 'none' })).pm, 5, 1, 'before'); ok(margins(loop({ ...s, comp: 'lead' })).pm > 40, 'lead');
    ok(margins(loop({ ...s, K: 10, comp: 'none' })).pm < 0, 'too much gain'); ok(margins(loop({ ...s, K: 10, comp: 'lag' })).pm > 28, 'lag'); near(cabs(evalTF(loop({ ...s, K: 10, comp: 'lag' }), [0, 1e-4])) * 1e-4, 10, 0.01, 'gain kept at low frequency');
  },
};
