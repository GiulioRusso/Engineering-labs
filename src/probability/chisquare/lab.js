// Counts against expectations: a die rolled until it gives itself away, and patients who got better or not.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { chi2Pdf, chi2Q } from '../core/model.js';
import { rolls, counts, MENDEL, gof, ROWS, COLS, table, independence, phi2 } from './model.js';
import { chi2Cdf } from '../core/model.js';
import { area, die, keep, lin, pct, pEq } from '../scene.js';

const D = 13, NMAX = 1000, OUT = ['--c-v', '--c-ref', '--c-north'];

export default {
  id: 'chisquare', title: 'Chi-square tests', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { data: 'die', p6: 1 / 6, n: 120, a: 0.5, nt: 200 },
  cases: [
    { id: 'gof', label: 'Goodness of fit', idea: 'Count how often each face comes up and compare with a fair die. Small gaps are luck; when the gaps together get too large, the die is loaded.', plots: ['a'], set: {}, examples: [
      { id: 'loaded', label: 'Loaded die (six: 1 in 4), 60 rolls', set: { p6: 0.25, n: 60 } },
      { id: 'caught', label: 'Same die, 600 rolls: caught', set: { p6: 0.25, n: 600 } },
      { id: 'mendel', label: 'Mendel’s peas: 9 : 3 : 3 : 1', set: { data: 'mendel' } },
    ] },
    { id: 'independence', label: 'Independence', idea: 'If the treatment did nothing, both rows would be split in the same way. The outlined pieces show that; the coloured ones show what happened.', plots: ['a'], set: {}, examples: [
      { id: 'none', label: 'No association', set: { a: 0 } },
      { id: 'strong', label: 'Strong association', set: { a: 1 } },
      { id: 'tiny', label: 'Tiny effect, 2000 patients', set: { a: 0.15, nt: 2000 } },
    ] },
  ],
  controls: [
    { title: 'Categories', show: (s) => s.case === 'gof', items: [
      { id: 'data', label: 'Data', type: 'segmented', options: [['die', 'A die'], ['mendel', 'Mendel']] },
      { id: 'p6', label: 'Chance of a six', unit: '', min: 0.05, max: 0.5, step: 0.005, show: (s) => s.data === 'die', hint: 'fair: 0.167' },
      { id: 'n', label: 'Rolls', unit: '', min: 12, max: NMAX, log: true, show: (s) => s.data === 'die' },
    ] },
    { title: 'Trial', show: (s) => s.case === 'independence', items: [
      { id: 'a', label: 'Strength of the effect', unit: '', min: 0, max: 1, step: 0.01 },
      { id: 'nt', label: 'Patients', unit: '', min: 30, max: 3000, log: true },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); C.on('gof independence', (g) => ({ c: createCircuit(k, { parent: g, balls: 700, blocks: 260 }), p: createPlate(k, { parent: g, id: 'pl' }) }));
    const luck = (c, P, df, x2) => { const cr = chi2Q(0.95, df), hi = Math.max(chi2Q(0.999, df), 1.3 * cr), xs = samples(0.05, hi, 160), top = Math.min(0.55, Math.max(...xs.map((v) => chi2Pdf(v, df))) * 1.1), o = Math.min(x2, hi); P.set(3.4, 0.1, 4.6, 3.4, [0, hi], [0, top], { title: 'what luck alone would give', x: 'all gaps together: χ²' }).paint('', null); area(c, P, (v) => chi2Pdf(Math.max(0.05, v), df), o, hi, '--c-north', 50, 0.05); P.line(c, xs, xs.map((v) => chi2Pdf(v, df)), '--c-B', 0.035); P.line(c, [cr, cr], [0, top], '--c-ref', 0.018, 0.1); P.line(c, [o, o], [0, top], '--accent', 0.03, -0.1); P.dots(c, [[o, top * 0.06]], '--accent', 0.14, -0.2); return cr; };
    const draw = {
      gof(S, t) {
        const isDie = state.data === 'die', c = S.c, N = Math.round(state.n), F = once(`r${state.p6}`, () => rolls(state.p6, NMAX)), f = t < 4 ? t * 2 : 8 + (N - 8) * clamp((t - 4) / (D - 6)) ** 1.5, n = Math.max(1, Math.min(N, Math.floor(f))), obs = isDie ? counts(F, n) : MENDEL.obs, p = isDie ? Array(6).fill(1 / 6) : MENDEL.p, G = gof(obs, p), m = obs.length, full = isDie ? Math.max(8, ...counts(F, N), N / 6) * 1.12 : 350, H = 3.1, z = -1.75, w = 6.1 / m; c.begin();
        obs.forEach((o, i) => { const x = -5.8 + (i + 0.5) * w, h = H * o / full, e = H * G.E[i] / full, d = o - G.E[i]; c.block([x, 0, z + h / 2], w * 0.62, 0.4, Math.max(0.02, h), '--c-B'); c.block([x, -0.24, z + (h + e) / 2], w * 0.3, 0.06, Math.max(0.01, Math.abs(h - e)), d > 0 ? '--c-north' : '--c-I'); c.tube([x - w * 0.44, -0.25, z + e], [x + w * 0.44, -0.25, z + e], 0.03, '--c-E'); c.text(String(o), x, z + Math.max(h, e) + 0.22); if (isDie) die(c, x, z - 0.42, 0.42, i + 1, '--c-F'); else c.text(MENDEL.labels[i].split(' ')[0], x, z - 0.25).text(MENDEL.labels[i].split(' ')[1], x, z - 0.52); }); c.text(isDie ? `${n} rolls; yellow: expected from a fair die` : `${G.n} peas; yellow: expected 9 : 3 : 3 : 1`, -2.75, 2.45); if (isDie && t < 4) { const u = (t * 2) % 1; die(c, -2.75, 1.9 + 0.35 * Math.sin(Math.PI * clamp(u / 0.6)), 0.5, F[n - 1] + 1, '--c-I', u < 0.6 ? Math.PI * u / 0.6 * 1.5 : 0); }
        const cr = luck(c, S.p, G.df, G.x2); c.end(); if (isDie) { const ns = lin(12, N, 120).map(Math.round); plots.a.draw({ xlim: [12, N], cursor: n, series: [{ x: ns, y: ns.map((q) => gof(counts(F, q), p).x2), color: '--accent', label: 'χ² vs rolls' }, { x: [12, N], y: [cr, cr], color: '--ink-dim', dash: [5, 4], label: 'limit for 5 % false alarms' }] }); } else plots.a.draw({ xlim: [0.5, 4.5], ylim: [0, 0.4], series: [], markers: G.parts.map((v, i) => ({ x: i + 1, y: v, color: '--c-north', r: 6 })) });
        const odd = isDie && Math.abs(state.p6 - 1 / 6) > 0.01, cls = G.p < 0.05 ? 'bad' : 'good'; hud.set('a', `χ² = ${fmt(G.x2)}, ${pEq(G.p)}: ${G.p < 0.05 ? 'too far off to be luck' : 'luck can explain these gaps'}`, cls); hud.set('b', `Each gap is squared and divided by what was expected: χ² = Σ (seen − expected)²/expected. The limit is ${fmt(cr)} for ${G.df} free counts. ${odd ? `This die is really loaded (six in ${pct(state.p6)} of the rolls)${G.p >= 0.05 ? ', but so few rolls cannot show it' : ''}.` : isDie ? 'This die is fair; one test in twenty would still accuse it.' : 'Mendel’s peas fit very well, some say too well.'}`);
      },
      independence(S) {
        const n = Math.round(state.nt), T = once(`t${state.a}${n}`, () => table(state.a, n)), I = independence(T), c = S.c, x0 = -4.7, W = 5.3; c.begin(); T.forEach((r, i) => { const z = 1.15 - i * 1.75, tot = I.R[i]; let a = x0, b = x0; c.text(ROWS[i], x0 - 0.12, z, '', 1).text(`${tot} people`, x0 - 0.12, z - 0.27, '', 1); r.forEach((o, j) => { const w = W * o / tot, e = W * I.C[j] / I.n; c.block([a + w / 2, 0, z], Math.max(0.01, w * 0.985), 0.35, 1, OUT[j]); if (w > 0.4) c.text(`${o}`, a + w / 2, z, 'white'); a += w; const q = 0.68; for (const [p, s, u, v] of [[b, -q, b + e, -q], [b, q, b + e, q], [b, -q, b, q], [b + e, -q, b + e, q]]) c.tube([p, -0.25, z + s], [u, -0.25, z + v], 0.02, '--c-E'); c.text(`${fmt(I.E[i][j])}`, b + e / 2, z + 0.83, '--c-E'); b += e; }); });
        COLS.forEach((m, j) => { const x = x0 + 0.3 + j * 1.8; c.ball([x, 0, -2.1], 0.1, OUT[j]); c.text(m, x + 0.18, -2.1, '', 0); }); c.text('yellow: expected if the treatment did nothing', x0 + W / 2, 2.45, '--c-E'); const cr = luck(c, S.p, I.df, I.x2); c.end(); const ns = lin(30, 3000, 150), f2 = phi2(state.a); plots.a.draw({ xlim: [30, 3000], ylim: [0, 0.5], cursor: n, series: [{ x: ns, y: ns.map((m) => 1 - chi2Cdf(m * f2 + I.df, I.df)), color: '--c-north', label: 'typical p-value vs number of patients' }, { x: [30, 3000], y: [0.05, 0.05], color: '--ink-dim', dash: [5, 4], label: '5 %' }] });
        hud.set('a', `χ² = ${fmt(I.x2)} (limit ${fmt(cr)}), ${pEq(I.p)}: ${I.p < 0.05 ? 'the outcome depends on the treatment' : 'luck can explain the difference'}`, I.p < 0.05 ? 'good' : ''); hud.set('b', `Expected = row total · column total / ${n}. The strength of the link (Cramér's V, 0 to 1) is ${fmt(I.V, 2)}: ${I.V < 0.1 ? 'hardly any' : I.V < 0.3 ? 'modest' : 'strong'}.${I.p < 0.05 && I.V < 0.1 ? ' With thousands of patients even an unimportant difference passes the test.' : ''}`);
      },
    };
    return C.run(draw, { gof: (s) => (s.data === 'die' ? D : 0), independence: 0 });
  },
};
