import { BASE, KNOBS, FEATURES, knob, pulseAt, compare, sensitivity, sweep, law } from './model.js';
import { near, ok } from '../../lib/testing.js';

const col = (id) => FEATURES.findIndex((F) => F.id === id), row = (id) => KNOBS.findIndex((k) => k.id === id);

export const tests = {
  'nominal pulse: 20 ns switch edge seen as ≈ 20 ns, flat top, no image, 1.5 MHz LO offset'() {
    const f = pulseAt(BASE).f;
    ok(f.rise > 17 && f.rise < 24, `rise ${f.rise}`); ok(f.droop < 0.2 && f.ripple < 0.3, 'flat top'); ok(f.image <= -60, `image ${f.image}`); near(f.cfo, 1500, 1e-3, 'offset = LO');
  },
  'each knob moves the part of the pulse it should, and the LO only the offset'() {
    const M = sensitivity(), big = (k, f) => Math.abs(M[row(k)][col(f)]) >= 3;
    for (const [k, f] of [['rise', 'rise'], ['fall', 'fall'], ['zeta', 'over'], ['taud', 'droop'], ['ripple', 'ripple'], ['ampm', 'kick'], ['lw', 'phrms'], ['drive', 'level'], ['txbw', 'rise'], ['rxbw', 'rise'], ['rxg', 'image'], ['lo', 'cfo']]) ok(big(k, f), `${k} → ${f}: ${M[row(k)][col(f)]}`);
    ok(M[row('lo')].every((v, i) => i === col('cfo') || Math.abs(v) < 1), 'an LO offset changes nothing but the offset');
    ok(M[row('txg')].every((v) => Math.abs(v) < 1), 'Tx IQ mismatch is invisible on a plain, constant-phase pulse');
  },
  'rules of thumb: rise from the filters within 20 %, image from IRR and level from Saleh within 0.3 dB, overshoot only below ζ = 1'() {
    for (const k of ['txbw', 'rxbw']) { const s = sweep(k, 'rise'); s.xs.forEach((x, i) => { if (s.ys[i] > 30) ok(Math.abs(s.ys[i] / law(k, 'rise', x, BASE) - 1) < 0.2, `${k} ${x}: ${s.ys[i]} vs ${law(k, 'rise', x, BASE)}`); }); }
    const g = sweep('rxg', 'image'); g.xs.forEach((x, i) => { if (x > 0) near(g.ys[i], law('rxg', 'image', x, BASE), 0.03, `image at ${x} dB`); });
    const d = sweep('drive', 'level'); d.xs.forEach((x, i) => ok(Math.abs(d.ys[i] - law('drive', 'level', x, BASE)) < 0.3, `level at ${x} dB`));
    const z = sweep('zeta', 'over'); z.xs.forEach((x, i) => ok(x < 0.8 ? z.ys[i] > 1 : z.ys[i] < 1, `overshoot at ζ ${x}: ${z.ys[i]}`));
  },
  'droop grows as the storage time constant shrinks'() { const s = sweep('taud', 'droop'); for (let i = 1; i < s.xs.length; i++) ok(s.ys[i] <= s.ys[i - 1] + 1e-6, 'monotone'); ok(compare(knob('taud').set(BASE, 8), pulseAt(BASE), 'rx').f.droop > 5, 'τ = 8 µs: several % over 1 µs'); },
};
