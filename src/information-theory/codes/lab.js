// Long messages and noisy ones: rows of coins that all look alike when they are long, what is left of a symbol behind a
// noisy window, a check by long division, and the cheapest path through a trellis.
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { rng } from '../../lib/random.js';
import { TINT, chance, tiles, stream } from '../scene.js';
import { Hb, typicalSet, channel, GENS, crc, remainder, flip, missedBursts, encode, viterbi } from './model.js';

const D = 12, MSG = { a: { label: '1101011011', bits: '1101011011' }, b: { label: '11010011101100 (textbook)', bits: '11010011101100' }, c: { label: '1000000001', bits: '1000000001' } };
const VMSG = [1, 0, 1, 1, 0, 0, 1, 0, 1, 1], ROWS = 11;

export default {
  id: 'codes', title: 'Codes and information', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { p: 0.2, ln: 2, delta: 0.05, n: 4, e: 0.1, skew: 0, msg: 'a', gen: 'c3', f1: 0, f2: 0, f3: 0, v1: 3, v2: 0, v3: 0 },
  cases: [
    { id: 'typical', label: 'Typical sequences', idea: 'Toss a coin a few times and anything can happen. Toss it thousands of times and all rows look alike: only these typical ones need a name, and that is why files can be compressed.', plots: ['a', 'b'], set: {}, examples: [
      { id: 'short', label: '10 flips: no concentration yet', controls: ['ln'], set: { ln: 1 } },
      { id: 'long', label: '2000 flips: almost all typical', controls: ['ln'], set: { ln: 3.3 } },
      { id: 'fair', label: 'Fair coin: every sequence typical', controls: ['p'], set: { p: 0.5 } },
    ] },
    { id: 'mutual', label: 'Mutual information', idea: 'Coloured symbols pass a noisy window and some change colour. The green part of the bars is what the two sides still share: that is what the output tells you about the input.', plots: ['a'], set: {}, examples: [
      { id: 'clean', label: 'e = 0: I = H(X)', controls: ['e'], set: { e: 0 } },
      { id: 'useless', label: 'e = ¾: nothing gets through', controls: ['e'], set: { e: 0.75 } },
      { id: 'skew', label: 'Skewed input: less than capacity', controls: ['skew'], set: { skew: 1 } },
    ] },
    { id: 'crc', label: 'CRC', idea: 'Divide the message by a secret number and send the remainder too. The receiver divides again: if anything is left over, something was damaged on the way.', plots: ['a'], set: { f1: 5 }, examples: [
      { id: 'one', label: 'One flipped bit: caught', controls: ['f1'], set: { f1: 5 } },
      { id: 'burst', label: 'A burst of 3: caught', controls: ['f1', 'f2', 'f3'], set: { f1: 6, f2: 7, f3: 8 } },
      { id: 'miss', label: 'Flips that look like the generator: missed', controls: ['f1', 'f2', 'f3'], set: { f1: 4, f2: 6, f3: 7 } },
    ] },
    { id: 'viterbi', label: 'Viterbi', idea: 'Every message is a path through this net. The decoder walks along and at each knot keeps only the cheapest path that arrives there: the one that needs the fewest errors to explain what was heard.', plots: ['a'], set: {}, examples: [
      { id: 'two', label: 'Two flips far apart: corrected', controls: ['v1', 'v2'], set: { v1: 3, v2: 16 } },
      { id: 'close', label: 'Three flips close together: fooled', controls: ['v1', 'v2', 'v3'], set: { v1: 5, v2: 6, v3: 8 } },
    ] },
  ],
  controls: [
    { title: 'Coin flips', show: (s) => s.case === 'typical', items: [
      { id: 'p', label: 'P(1)', unit: '', min: 0.02, max: 0.5, step: 0.01 }, { id: 'ln', label: 'log₁₀ n (flips)', unit: '', min: 1, max: 3.3, step: 0.05 },
      { id: 'delta', label: 'Typical band ±δ', unit: 'bit', min: 0.01, max: 0.2, step: 0.005 },
    ] },
    { title: 'Symmetric channel', show: (s) => s.case === 'mutual', items: [
      { id: 'n', label: 'Symbols', unit: '', min: 2, max: 6, step: 1 }, { id: 'e', label: 'Error probability e', unit: '', min: 0, max: 0.95, step: 0.01 },
      { id: 'skew', label: 'Input skew (0 = uniform)', unit: '', min: 0, max: 2, step: 0.02 },
    ] },
    { title: 'CRC', show: (s) => s.case === 'crc', items: [
      { id: 'msg', label: 'Message', type: 'select', options: Object.entries(MSG).map(([k, v]) => [k, v.label]) },
      { id: 'gen', label: 'Generator', type: 'select', options: Object.entries(GENS).map(([k, v]) => [k, v.label]) },
      { id: 'f1', label: 'Flip bit (0 = none)', unit: '', min: 0, max: 22, step: 1 }, { id: 'f2', label: 'Flip bit', unit: '', min: 0, max: 22, step: 1 }, { id: 'f3', label: 'Flip bit', unit: '', min: 0, max: 22, step: 1 },
    ] },
    { title: 'Received bits to flip (0 = none)', show: (s) => s.case === 'viterbi', items: [
      { id: 'v1', label: 'Flip', unit: '', min: 0, max: 24, step: 1 }, { id: 'v2', label: 'Flip', unit: '', min: 0, max: 24, step: 1 }, { id: 'v3', label: 'Flip', unit: '', min: 0, max: 24, step: 1 },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.9 }), C = k.cases(), memo = {}, once = (id, key, f) => (memo[id]?.key === key ? memo[id].v : (memo[id] = { key, v: f() }).v);
    C.on('typical mutual crc viterbi', (g) => ({ c: createCircuit(k, { parent: g, balls: 900, blocks: 260 }) }));
    const draw = {
      typical(S, t) {
        const n = Math.round(10 ** state.ln), p = state.p, d = state.delta, h = Hb(p), c = S.c, m = Math.min(n, 34), dx = 0.17, dz = 0.42, x0 = -5.7, a0 = 1.6, a1 = 6, smax = -Math.log2(Math.min(p, 1 - p)), X = (s) => a0 + (a1 - a0) * s / smax, every = D / ROWS, q0 = Math.floor(t / every), u = t / every - q0, row = (i) => once(`r${i % (2 * ROWS)}`, `${i},${n},${p}`, () => { const r = rng(300 + i), y = []; let w = 0; for (let j = 0; j < n; j++) { const b = r() < p ? 1 : 0; w += b; if (j < m) y.push(b); } return { y, s: -(w * Math.log2(p) + (n - w) * Math.log2(1 - p)) / n, w }; }); let ok = 0; c.begin();
        c.block([(X(Math.max(0, h - d)) + X(Math.min(smax, h + d))) / 2, 0.5, 0.05], X(Math.min(smax, h + d)) - X(Math.max(0, h - d)), 0.1, dz * ROWS + 0.2, c.blend('--panel', '--c-v', 0.35)); c.tube([X(h), 0.3, -2.3], [X(h), 0.3, 2.4], 0.02, '--c-v'); c.tube([a0, 0.3, -2.3], [a1, 0.3, -2.3], 0.02, '--c-ref');
        for (let j = 0; j <= ROWS; j++) { const i = q0 + ROWS - j, r = row(i), z = 2.05 - dz * (j - 1 + smooth(clamp(u * 2))), f = j === 0 ? smooth(clamp(u * 2)) : j === ROWS ? 1 - smooth(clamp(u * 2)) : 1; if (f < 0.05) continue; const inn = Math.abs(r.s - h) <= d; if (inn && j < ROWS) ok++; r.y.forEach((b, l) => c.ball([x0 + dx * l * (n < 34 ? 34 / n * 0.95 : 1), 0, z], 0.077 * f, b ? '--c-E' : '--c-ref')); c.ball([X(r.s), -0.1, z], 0.12 * f, inn ? '--c-v' : '--c-north'); }
        c.text(n > 34 ? `each row: the first 34 of ${n} tosses` : `each row: ${n} tosses`, x0 + 2.8, 2.65).text('surprise per toss (bits)', (a0 + a1) / 2, -2.85).text('0', a0, -2.55).text(fmt(smax, 2), a1, -2.55).text(`H = ${fmt(h)}`, X(h), 2.65, '--c-v').end();
        const S0 = typicalSet(n, p, d), G = once('g', `${p},${d}`, () => samples(1, 3.3, 40).map((l) => ({ l, ...typicalSet(Math.round(10 ** l), p, d) }))); plots.a.draw({ xlim: [1, 3.3], ylim: [0, 105], cursor: state.ln, series: [{ x: G.map((q) => q.l), y: G.map((q) => 100 * q.mass), color: '--c-v', label: 'chance that a row is typical (%) vs log₁₀ of the tosses' }] }); plots.b.draw({ xlim: [1, 3.3], ylim: [0, 1.1], cursor: state.ln, series: [{ x: G.map((q) => q.l), y: G.map((q) => q.rate), color: '--c-v', label: 'bits per toss to number them (bits) vs log₁₀ of the tosses: typical rows only' }, { x: [1, 3.3], y: [h, h], color: '--c-I', dash: [5, 4], label: 'H' }, { x: [1, 3.3], y: [1, 1], color: '--c-ref', label: 'all rows' }] });
        hud.set('a', `${fmt(100 * S0.mass)} % of all rows of ${n} tosses fall in the green band`, S0.mass > 0.9 ? 'good' : 'bad'); hud.set('b', `Surprise of a row = −log₂(its probability). The typical rows are about 2^${fmt(S0.rate * n, 4)} out of 2^${n}: ${fmt(S0.rate)} bits per toss are enough to number them, close to H = ${fmt(h)}.`);
      },
      mutual(S, t) {
        const n = Math.round(state.n), M = channel(n, state.e, state.skew), c = S.c, Z = (i) => 0.75 + ((n - 1) / 2 - i) * Math.min(0.75, 3 / n), x0 = -5, x1 = 0.2, cum = (p, u) => { let s = 0; for (let i = 0; i < n; i++) { s += p[i]; if (u < s) return i; } return n - 1; }, r = Math.min(0.26, 1.2 / n); c.begin();
        for (let i = 0; i < n; i++) { c.ball([x0 - 0.3, 0, Z(i)], 0.1 + r * Math.sqrt(M.px[i]) * 1.1, TINT[i]); c.ball([x1 + 0.3, 0, Z(i)], 0.1 + r * Math.sqrt(M.py[i]) * 1.1, TINT[i]); c.text(fmt(M.px[i], 2), x0 - 0.85, Z(i), '', 1).text(fmt(M.py[i], 2), x1 + 0.85, Z(i), '', 0); } const g = clamp(state.e); c.block([(x0 + x1) / 2, -0.4, 0.75], 0.5, 0.12, 3.5, c.blend('--panel', '--c-ref', 0.25 + 0.7 * g)); c.text('sent', x0 - 0.3, 2.75).text('noisy window', (x0 + x1) / 2, 2.75).text('arrives', x1 + 0.3, 2.75);
        stream(t + 3, { every: 0.2, trip: 2.6 }, (i, u) => { const a = cum(M.px, chance(i, 0)), f = chance(i, 1) < state.e, b = f ? (a + 1 + Math.floor(chance(i, 2) * (n - 1))) % n : a, s = smooth(clamp((u - 0.45) / 0.35)); c.ball([x0 + (x1 - x0) * u, 0, Z(a) + s * (Z(b) - Z(a))], 0.12, TINT[u < 0.5 ? a : b]); });
        // H(X) and H(Y) as bars that overlap by what they share
        const U = 5.2 / Math.max(0.5, 2 * Math.log2(n)), b0 = -5.2, bar = (a, b, z, col) => { if (b - a > 1e-3) c.block([b0 + U * (a + b) / 2, 0, z], U * (b - a), 0.35, 0.36, col); }, zx = -1.55, zy = -2.1; bar(0, M.hxgy, zx, '--c-B'); bar(M.hxgy, M.hx, zx, '--c-v'); bar(M.hxgy, M.hx, zy, '--c-v'); bar(M.hx, M.hxy, zy, '--c-I'); c.text(`sent: ${fmt(M.hx)} bits`, b0 + U * M.hxy + 0.2, zx, '', 0).text(`arrived: ${fmt(M.hy)} bits`, b0 + U * M.hxy + 0.2, zy, '', 0).text(`shared: ${fmt(M.I)} bits`, b0 + U * (M.hxgy + M.hx) / 2, -2.6, '--c-v');
        // the table of pairs: what was sent (rows), what arrived (columns)
        const mx = Math.max(...M.J.flat()), s = 2.9 / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = M.J[i][j]; c.block([3 + s * (j + 0.5), 0, 2.2 - s * (i + 0.5)], s * 0.9, 0.3, s * 0.9, c.blend('--panel', i === j ? '--c-v' : '--c-north', 0.08 + 0.9 * Math.sqrt(v / mx))); if (n < 6 && v / mx > 0.15) c.text(fmt(v, 2), 3 + s * (j + 0.5), 2.2 - s * (i + 0.5), 'white'); } c.text('how often each pair comes', 4.45, 2.5).text('arrived →', 4.45, -0.95).end();
        const x = samples(0, 0.95, 96); plots.a.draw({ xlim: [0, 0.95], cursor: state.e, series: [{ x, y: x.map((e) => channel(n, e, state.skew).I), color: '--c-v', label: 'shared (bits) vs chance of an error: this input' }, { x, y: x.map((e) => channel(n, e, 0).I), color: '--c-ref', dash: [5, 4], label: 'all symbols equally common' }] });
        hud.set('a', M.I < 0.005 ? 'Nothing gets through: whatever arrives, any symbol may have been sent' : `${fmt(M.I)} of ${fmt(M.hx)} bits get through`, M.I > 0.5 * M.hx ? 'good' : 'bad'); hud.set('b', `I(X; Y) = H(X) + H(Y) − H(X, Y) = ${fmt(M.hx)} + ${fmt(M.hy)} − ${fmt(M.hxy)} = ${fmt(M.I)} bits per symbol. Its largest value over all inputs is the capacity.`);
      },
      crc(S, t) {
        const data = MSG[state.msg].bits, g = GENS[state.gen].bits, r = g.length - 1, R = crc(data, g), N = data.length + r, pos = [...new Set([state.f1, state.f2, state.f3].filter((v) => v > 0 && v <= N).map((v) => v - 1))], rx = flip(R.code, pos), rem = remainder(rx, g), bad = !/^0+$/.test(rem), w = Math.min(0.62, 9.5 / N), x0 = -w * (N - 1) / 2 + 0.7, c = S.c, T = t % D; c.begin();
        // one long division, `u` from 0 to 1: the generator jumps from one leading 1 to the next and cancels it
        const divide = (z, bits, steps, u, name) => { const f = u * (steps.length + 0.6), i = Math.min(steps.length, Math.floor(f)), v = f - i, cur = i === 0 ? bits : steps[i - 1].after; tiles(c, x0, z, u >= 1 ? steps.at(-1)?.after ?? bits : cur, { w, tint: (j, d) => (j >= N - r && (u >= 1 || i === steps.length) ? (d === '1' ? '--c-E' : '--c-v') : d === '1' ? '--c-B' : '--c-ref') }); if (u > 0 && u < 1 && i < steps.length) { const at = steps[i].at, h = 0.95 * w + 0.35 * (1 - smooth(clamp(v * 2.2))); tiles(c, x0 + at * w, z - h, g, { w, tint: (j, d) => (d === '1' ? '--c-I' : '--c-south') }); } c.text(name, x0 - 0.75 * w, z, '', 1); };
        const st2 = (() => { const row = rx.split('').map(Number), G = g.split('').map(Number), s = []; for (let i = 0; i + r < N; i++) if (row[i]) { G.forEach((b, j) => { row[i + j] ^= b; }); s.push({ at: i, after: row.join('') }); } return s; })();
        divide(2.1, data + '0'.repeat(r), R.steps, clamp((T - 0.5) / 4.6), 'message, then zeros'); if (T > 5.2) { tiles(c, x0, 0.65, T > 6 ? rx : R.code, { w, tint: (j, d) => (T > 6 && pos.includes(j) ? '--c-north' : j >= N - r ? '--c-E' : d === '1' ? '--c-B' : '--c-ref') }); c.text(T > 6 ? 'arrives' : 'sent, with the remainder', x0 - 0.75 * w, 0.65, '', 1); if (T > 6) pos.forEach((j) => c.halo([x0 + j * w, 0.2, 0.65], w * 1.2, '--c-north')); }
        if (T > 6.6) divide(-0.8, rx, st2, clamp((T - 6.8) / 3.4), 'receiver divides again'); if (T > 10.2) c.text(bad ? `left over: ${rem} → damaged` : pos.length ? `left over: ${rem} → looks fine, but it is not` : `left over: ${rem} → fine`, 0.7, -2.2, bad || pos.length ? '--c-north' : '--c-v'); c.end();
        const B = once('b', `${R.code},${g}`, () => Array.from({ length: Math.min(12, N) }, (_, i) => 100 * missedBursts(R.code, g, i + 1).frac)); plots.a.draw({ xlim: [1, B.length], series: [{ x: B.map((_, i) => i + 1), y: B, color: '--c-I', label: 'damage that goes unnoticed (%) vs length of the damaged stretch (bits)' }] });
        hud.set('a', !pos.length ? 'No damage: the division leaves nothing' : bad ? `${pos.length} flipped bit${pos.length > 1 ? 's' : ''}: caught, the receiver has ${rem} left over` : 'Missed: the damage is itself a multiple of the generator', pos.length && !bad ? 'bad' : 'good'); hud.set('b', `Divided by ${g}, without carrying: 1 + 1 = 0. The remainder has ${r} bits (${R.rem}). It catches every single flip and every stretch up to ${r} bits. It notices damage but cannot repair it.`);
      },
      viterbi(S, t) {
        const s = encode(VMSG), L = s.length, flips = [...new Set([state.v1, state.v2, state.v3].filter((v) => v > 0 && v <= 2 * L).map((v) => v - 1))], rx = s.map((q) => [...q]); for (const f of flips) rx[Math.floor(f / 2)][f % 2] ^= 1; const V = viterbi(rx), c = S.c, f = clamp(t / (D - 3.2)) * L, K2 = Math.min(L, Math.floor(f)), done = f >= L, X = (j) => -4.9 + 0.92 * j, Z = (q) => 1.35 - 0.95 * q; c.begin();
        for (let j = 0; j < L; j++) for (let q = 0; q < 4; q++) if (V.M[j][q] < 1e9) for (const u of [0, 1]) { const m = (u << 1) | (q >> 1); if (j < L - 2 || !u) c.tube([X(j), 0.3, Z(q)], [X(j + 1), 0.3, Z(m)], 0.012, '--c-ref'); }
        for (let j = 0; j < Math.min(L, Math.ceil(f)); j++) for (let m = 0; m < 4; m++) { const [q] = V.prev[j][m]; if (q < 0) continue; const u = clamp(f - j); c.tube([X(j), 0.1, Z(q)], [X(j) + u * (X(j + 1) - X(j)), 0.1, Z(q) + u * (Z(m) - Z(q))], 0.035, '--c-B'); }
        if (done) { const g = clamp((t - D + 3.2) / 1.2) * L; V.states.forEach((q, j) => { if (j < L && j < g) { const m = V.states[j + 1], u = clamp(g - j); c.tube([X(j), -0.1, Z(q)], [X(j) + u * (X(j + 1) - X(j)), -0.1, Z(q) + u * (Z(m) - Z(q))], 0.09, '--c-v'); } }); }
        for (let j = 0; j <= K2; j++) for (let q = 0; q < 4; q++) if (V.M[j][q] < 1e9) { const on = done && V.states[j] === q; c.ball([X(j), -0.2, Z(q)], 0.2, on ? '--c-v' : '--c-south'); c.text(String(V.M[j][q]), X(j), Z(q), 'white'); }
        rx.forEach((q, j) => { const hit = flips.filter((v) => Math.floor(v / 2) === j); q.forEach((b, i) => { const x = X(j + 0.5) + (i - 0.5) * 0.36, h = hit.includes(2 * j + i); if (h) c.halo([x, 0.2, 2.3], 0.42, '--c-north'); c.block([x, 0, 2.3], 0.32, 0.3, 0.34, h ? '--c-north' : b ? '--c-B' : '--c-ref'); c.text(String(b), x, 2.3, 'white'); }); }); VMSG.forEach((b, j) => { c.text(String(b), X(j + 0.5), -2.2); if (done && t > D - 2) c.text(String(V.bits[j]), X(j + 0.5), -2.6, V.bits[j] === b ? '--c-v' : '--c-north'); });
        c.text('heard', X(0) - 0.35, 2.3, '', 1).text('was sent', X(0) - 0.35, -2.2, '', 1).text('decoded', X(0) - 0.35, -2.6, '', 1); ['00', '01', '10', '11'].forEach((v, q) => c.text(v, X(0) - 0.45, Z(q), '', 1)); c.end();
        const B = once('ber', '', () => { const ps = samples(0.005, 0.15, 12), r = rng(5); return { ps, cod: ps.map((p) => { let e = 0, n = 0; for (let q = 0; q < 120; q++) { const m = Array.from({ length: 40 }, () => (r() < 0.5 ? 1 : 0)), x = encode(m).map((v) => v.map((b) => (r() < p ? b ^ 1 : b))); viterbi(x).bits.forEach((b, i) => { e += b !== m[i]; n++; }); } return 100 * e / n; }) }; }); plots.a.draw({ xlim: [0, 0.15], series: [{ x: B.ps, y: B.ps.map((p) => 100 * p), color: '--c-ref', label: 'wrong bits (%) vs chance of a flip: without the code' }, { x: B.ps, y: B.cod, color: '--c-v', label: 'with it' }] });
        const wrong = V.bits.filter((b, i) => b !== VMSG[i]).length; hud.set('a', wrong ? `${flips.length} flips close together: a wrong path is as cheap, and ${wrong} bit${wrong > 1 ? 's' : ''} come out wrong` : `${flips.length} flip${flips.length === 1 ? '' : 's'}, and the message comes out right`, wrong ? 'bad' : 'good'); hud.set('b', `The number in each knot is the price: how many heard bits the best path up to there disagrees with. ${VMSG.length} bits are sent as ${2 * L}. Only four paths are kept at a time, instead of trying all 2^${VMSG.length} messages.`);
      },
    };
    return C.run(draw, { typical: D, mutual: D, crc: D, viterbi: D }, { ambient: ['mutual'] });
  },
};
