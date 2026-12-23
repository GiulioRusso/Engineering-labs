// Codes that repair errors: every bit sent several times and a vote, and the Hamming code as three circles that must each
// hold an even number of ones.
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { H2 } from '../entropy/model.js';
import { repBER, repSim, encode, decode, bits4, COVER, hamBlockErr, uncodedBlockErr } from './model.js';

const D = 12, K = 14, NAMES = ['p₁', 'p₂', 'd₁', 'p₄', 'd₂', 'd₃', 'd₄'], VC = [[-3.45, 0.6], [-1.35, 0.6], [-2.4, -1.1]], VR = 1.85;
const REG = { 1: [-4.35, 1.1], 2: [-0.45, 1.1], 4: [-2.4, -2.2], 3: [-2.4, 1.35], 5: [-3.45, -0.55], 6: [-1.35, -0.55], 7: [-2.4, 0.15] };

export default {
  id: 'coding', title: 'Error-correcting codes', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { n: 3, e: 0.1, msg: 11, f1: 0, f2: 0 },
  cases: [
    { id: 'repetition', label: 'Repetition code', idea: 'Say everything three times and let the listener take a vote. One copy may be wrong; two wrong copies at once are rare. The price is time: three times as much to send.', plots: ['a', 'b'], set: {}, examples: [
      { id: 'none', label: 'n = 1: no code, every flip is an error', controls: ['n', 'e'], set: { n: 1 } },
      { id: 'seven', label: 'n = 7: rare errors, rate 1/7', controls: ['n', 'e'], set: { n: 7 } },
    ] },
    { id: 'hamming', label: 'Hamming (7,4)', idea: 'Three circles, and each must hold an even number of ones. Flip one bit, and the circles that turn odd point to exactly that bit.', plots: ['a'], set: { f1: 5 }, examples: [
      { id: 'one', label: 'Flip d₂: two circles complain, one does not', controls: ['msg', 'f1'], set: { f1: 5 } },
      { id: 'parity', label: 'Flip p₄: only its own circle complains', controls: ['msg', 'f1'], set: { f1: 4 } },
      { id: 'two', label: 'Two flips: the decoder is fooled', controls: ['f1', 'f2'], set: { f1: 3, f2: 6 } },
    ] },
  ],
  controls: [
    { title: 'Channel', show: (s) => s.case === 'repetition', items: [{ id: 'n', label: 'Copies per bit n', unit: '', min: 1, max: 9, step: 2 }, { id: 'e', label: 'Flip probability e', unit: '', min: 0.01, max: 0.45, step: 0.01 }] },
    { title: 'Message and noise', show: (s) => s.case === 'hamming', items: [
      { id: 'msg', label: 'Data d₁d₂d₃d₄ (0–15)', unit: '', min: 0, max: 15, step: 1 },
      { id: 'f1', label: 'Flip position (0 = none)', unit: '', min: 0, max: 7, step: 1 }, { id: 'f2', label: 'Second flip (0 = none)', unit: '', min: 0, max: 7, step: 1 },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.9 }), C = k.cases(); let R = null, rk = '';
    C.on('repetition', (g) => ({ c: createCircuit(k, { parent: g }) }));
    C.on('hamming', (g) => ({ c: createCircuit(k, { parent: g }), rings: VC.map(() => k.curve({ parent: g, max: 130, width: 5, color: '--c-v' })) }));
    const bit = (c, x, z, b, bad, r) => { if (bad) c.halo([x, 0.2, z], r * 2.4, '--c-north'); c.ball([x, 0, z], r, bad ? '--c-north' : b ? '--c-B' : '--c-ref'); c.text(String(b), x, z, 'white'); };
    const draw = {
      repetition(S, t) {
        const n = Math.round(state.n), e = state.e, key = `${n},${e}`; if (key !== rk) { rk = key; R = repSim(K, n, e, 5); } const c = S.c, dx = 0.82, x0 = -3.9, r = Math.min(0.24, 1.6 / n), dz = Math.min(0.62, 3 / n), zT = 2.3, zM = 0.1, zB = -2.3; c.begin(); c.block([x0 + dx * (K - 1) / 2, 0.5, zM], dx * K + 0.3, 0.1, dz * n + 0.35, c.blend('--panel', '--c-ref', 0.3)); c.text('sent', x0 - 0.7, zT, '', 1).text(n > 1 ? `${n} copies arrive` : 'arrives', x0 - 0.7, zM, '', 1).text(n > 1 ? 'the vote' : 'taken as', x0 - 0.7, zB, '', 1); let flips = 0, bad = 0, seen = 0;
        for (let i = 0; i < K; i++) { const u = clamp((t - i * 0.62) / 1.6), x = x0 + dx * i; if (u <= 0) continue; seen++; bit(c, x, zT, R.msg[i], false, 0.24); const a = smooth(clamp(u / 0.55)), v = smooth(clamp((u - 0.62) / 0.3)); for (let j = 0; j < n; j++) { const z1 = zM + ((n - 1) / 2 - j) * dz, f = R.rx[i][j] !== R.msg[i], z = zT + a * (z1 - zT); if (a > 0.05) bit(c, x, z, a > 0.6 ? R.rx[i][j] : R.msg[i], f && a > 0.6, r); if (f && a > 0.6) flips++; } if (v > 0) { const w = R.dec[i] !== R.msg[i]; if (w) bad++; bit(c, x, zM - dz * n / 2 + v * (zB - zM + dz * n / 2), R.dec[i], w, 0.27); } }
        c.end(); const ns = [1, 3, 5, 7, 9], Cp = 1 - H2(e); plots.a.draw({ xlim: [1, 9], cursor: n, series: [{ x: ns, y: ns.map((m) => 100 * repBER(m, e)), color: '--c-I', label: 'wrong bits after the vote (%) vs copies' }] }); plots.b.draw({ xlim: [0, 1.05], ylim: [-8, 0], cursor: 1 / n, series: [{ x: ns.map((m) => 1 / m), y: ns.map((m) => Math.log10(repBER(m, e) + 1e-12)), color: '--c-I', label: 'log₁₀ of the share of wrong bits vs useful bits per bit sent: repetition' }, { x: [Cp, Cp], y: [-8, 0], color: '--c-v', dash: [5, 4], label: 'Shannon limit' }] });
        hud.set('a', `${seen} bits sent, ${flips} ${flips === 1 ? 'copy' : 'copies'} flipped, ${bad} wrong after the vote`, bad ? 'bad' : 'good'); hud.set('b', `The vote fails only if more than ${Math.floor(n / 2)} of ${n} copies flip: ${fmt(100 * repBER(n, e))} % instead of ${fmt(100 * e)} %, with 1/${n} of the speed. Shannon: better codes could keep ${fmt(Cp)} of the speed with almost no errors.`);
      },
      hamming(S, t) {
        const d = bits4(Math.round(state.msg)), s = encode(d), flips = [...new Set([state.f1, state.f2].map(Math.round).filter((f) => f > 0))], q = s.slice(), c = S.c, T = t % D, hit = T > 1.8, fix = T > 7.8; for (const f of flips) q[f - 1] ^= 1; const Dc = decode(q), shown = !hit ? s : fix ? Dc.fixed : q, ok = Dc.data.join('') === d.join(''), beat = 0.5 + 0.5 * Math.sin(5 * t); c.begin();
        COVER.forEach((set, j) => { const odd = set.reduce((a, i) => a ^ shown[i - 1], 0), a = samples(0, 2 * Math.PI, 90), r = VR * (1 + (odd ? 0.012 * beat : 0)); S.rings[j].color(odd ? '--c-north' : '--c-v'); S.rings[j].set(a.flatMap((v) => [VC[j][0] + r * Math.cos(v), 0.3, VC[j][1] + r * Math.sin(v)])); const o = set.filter((i) => shown[i - 1]).length; c.text(`${o} ones: ${odd ? 'odd' : 'even'}`, VC[j][0] + [-1.3, 1.3, 2.1][j], VC[j][1] + [1.75, 1.75, -1.3][j], odd ? '--c-north' : '--c-v', [1, 0, 0][j]); });
        for (let i = 1; i <= 7; i++) { const [x, z] = REG[i], f = flips.includes(i), wrong = shown[i - 1] !== s[i - 1], u = f ? clamp((T - 1.2) / 0.6) : 0; bit(c, x, z, shown[i - 1], wrong, 0.3); c.text(NAMES[i - 1], x, z - 0.47); if (f && u > 0 && u < 1) c.ball([x + 2 * (1 - u), -0.4, z + 2 * (1 - u)], 0.09, '--c-E'); if (fix && Dc.s === i) c.halo([x, 0.2, z], 0.5 + 0.5 * clamp(1 - (T - 7.8) / 1.5), '--c-v'); }
        const row = (z, name, b, ref) => { c.text(name, 1.7, z, '', 1); b.forEach((v, i) => bit(c, 2.2 + 0.62 * i, z, v, v !== ref[i], 0.23)); }; NAMES.forEach((v, i) => c.text(v, 2.2 + 0.62 * i, 2.1)); row(1.4, 'sent', s, s); if (hit) row(0.4, 'arrived', q, s); if (fix) row(-0.6, 'repaired', Dc.fixed, s); if (T > 4 && Dc.s) c.text(`odd circles → position ${Dc.s} (${NAMES[Dc.s - 1]})`, 4, -1.5, '--c-north'); c.end();
        const l = samples(-4, -0.5, 80); plots.a.draw({ xlim: [-4, -0.5], series: [{ x: l, y: l.map((v) => Math.log10(uncodedBlockErr(10 ** v))), color: '--c-ref', label: 'log₁₀ of the share of wrong messages vs log₁₀ of the chance of a flip: four bare bits' }, { x: l, y: l.map((v) => Math.log10(hamBlockErr(10 ** v))), color: '--c-v', label: 'with three extra bits' }] });
        hud.set('a', !flips.length ? 'No flip: all three circles are even' : ok ? `Bit ${flips[0]} was flipped, found and repaired` : 'Two flips look like one flip somewhere else: the decoder makes it worse', ok ? 'good' : 'bad'); hud.set('b', `Four data bits (d) and three check bits (p) chosen so that every circle is even. The odd circles have the values 1, 2 and 4: their sum is the position of the wrong bit${flips.length ? `, here ${Dc.s}` : ''}.`);
      },
    };
    return C.run(draw, { repetition: D, hamming: D });
  },
};
