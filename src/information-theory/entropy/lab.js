// Information in bits: symbols on a belt, each as tall as its surprise, with the entropy as their average height; the
// Huffman tree built from the rarest symbols up; and a channel where some balls cross over to the wrong side.
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createColumns } from '../../physics/scene.js';
import { rng } from '../../lib/random.js';
import { TINT, chance, stream } from '../scene.js';
import { log2, normalize, entropy, H2, huffman, avgLength, mutualInfo, capacity, pY1 } from './model.js';

const D = 12, SYM = 'ABCDE', NS = 400, W = ['w1', 'w2', 'w3', 'w4', 'w5'], pick = (p, u) => { let s = 0; for (let i = 0; i < p.length; i++) { s += p[i]; if (u < s) return i; } return p.length - 1; };

export default {
  id: 'entropy', title: 'Entropy and coding', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { src: 'five', w1: 4, w2: 2, w3: 2, w4: 1, w5: 1, pc: 0.5, e: 0.1, q: 0.5 },
  cases: [
    { id: 'entropy', label: 'Entropy', idea: 'The rarer a symbol, the more it tells you when it comes: that is its height, in yes/no questions. Entropy is the average height.', plots: ['a'], set: {}, controls: ['src', 'pc', ...W], examples: [
      { id: 'uniform', label: 'All equal: log₂ 5 = 2.32 bits, the most', set: { w1: 1, w2: 1, w3: 1, w4: 1, w5: 1 } },
      { id: 'certain', label: 'Almost certain: almost no information', set: { w1: 10, w2: 0.1, w3: 0.1, w4: 0.1, w5: 0.1 } },
      { id: 'coin', label: 'A biased coin', controls: ['pc'], set: { src: 'coin', pc: 0.1 } },
    ] },
    { id: 'huffman', label: 'Huffman code', idea: 'Give short names to common symbols and long names to rare ones. Join the two rarest again and again, and the tree that grows is the best possible code.', plots: [], set: {}, controls: W, examples: [
      { id: 'dyadic', label: 'Powers of ½: the code hits the entropy', set: { w1: 8, w2: 4, w3: 2, w4: 1, w5: 1 } },
      { id: 'flat', label: 'Nearly uniform: no gain over 3-bit words', set: { w1: 1.2, w2: 1, w3: 1, w4: 1, w5: 1 } },
    ] },
    { id: 'channel', label: 'Channel capacity', idea: 'Bits fall into a noisy channel, and some come out on the wrong side. What still gets through is less than one bit per ball, and at half and half it is nothing.', plots: ['a', 'b'], set: {}, examples: [
      { id: 'half', label: 'e = ½: the output says nothing', controls: ['e'], set: { e: 0.5 } },
      { id: 'skew', label: 'Unequal inputs waste capacity', controls: ['q'], set: { q: 0.15 } },
    ] },
  ],
  controls: [
    { title: 'Source', show: (s) => s.case === 'entropy', items: [{ id: 'src', label: 'Symbols from', type: 'segmented', options: [['five', 'Five letters'], ['coin', 'A coin']] }] },
    { title: 'How common each letter is', show: (s) => s.case === 'huffman' || (s.case === 'entropy' && s.src !== 'coin'), items: W.map((id, i) => ({ id, label: `Symbol ${SYM[i]}`, unit: '', min: 0.1, max: 10, step: 0.1 })) },
    { title: 'Coin', show: (s) => s.case === 'entropy' && s.src === 'coin', items: [{ id: 'pc', label: 'P(heads)', unit: '', min: 0, max: 1, step: 0.01 }] },
    { title: 'Binary symmetric channel', show: (s) => s.case === 'channel', items: [{ id: 'e', label: 'Flip probability e', unit: '', min: 0, max: 0.5, step: 0.005 }, { id: 'q', label: 'Input P(X = 1)', unit: '', min: 0, max: 1, step: 0.01 }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases();
    C.on('entropy huffman channel', (g) => ({ c: createCircuit(k, { parent: g }), cols: createColumns(k, { parent: g, n: 5 }) }));
    const draws = (p, seed = 7) => { const r = rng(seed); return Array.from({ length: NS }, () => pick(p, r())); };
    const draw = {
      entropy(S, t) {
        const coin = state.src === 'coin', names = coin ? 'HT' : SYM, p = coin ? [state.pc, 1 - state.pc] : normalize(W.map((w) => state[w])), Hs = coin ? H2(state.pc) : entropy(p), s = p.map((q) => (q > 0 ? -log2(q) : 0)), xs = draws(p), c = S.c, z0 = -1.7, U = 3.6 / Math.max(3.4, ...s.filter((v, i) => p[i] > 0)), every = 0.8, x0 = -0.6, x1 = 5.6, trip = 5; c.begin();
        S.cols.set(-5.4, z0, 2.6, Math.max(...p), p.map((q, i) => [names[i], q, TINT[i]]), '', 0.8); c.text('how often each one comes', -5.4 + 0.4 * (p.length - 1), z0 - 0.65); c.block([(x0 + x1) / 2, 0.2, z0 - 0.07], x1 - x0 + 0.8, 0.8, 0.12, '--c-ref'); for (let i = 0; i < 9; i++) c.ball([x0 + ((i * 0.8 - t * (x1 - x0) / trip) % (x1 - x0) + (x1 - x0)) % (x1 - x0), -0.3, z0 - 0.07], 0.035, '--c-south');
        stream(t + trip, { every, trip }, (i, u) => { const q = xs[i % NS], h = Math.max(0.04, s[q] * U), f = smooth(clamp(u * 8)) * smooth(clamp((1 - u) * 8)), x = x1 - u * (x1 - x0); c.block([x, 0, z0 + h * f / 2], 0.62, 0.5, h * f, TINT[q]); c.text(names[q], x, z0 + h * f + 0.2, TINT[q]); });
        c.tube([x0 - 0.5, -0.35, z0 + Hs * U], [x1 + 0.5, -0.35, z0 + Hs * U], 0.03, '--accent'); c.text(`average: ${fmt(Hs)}`, x1 + 0.6, z0 + Hs * U + 0.05, '--accent', 0).end();
        if (coin) { const x = samples(0, 1, 200); plots.a.draw({ xlim: [0, 1], cursor: state.pc, series: [{ x, y: x.map(H2), color: '--c-v', label: 'entropy of a coin (bits) vs chance of heads' }] }); } else { let a = 0; const y = xs.map((q, i) => (a += s[q]) / (i + 1)); plots.a.draw({ xlim: [0, NS], series: [{ x: xs.map((_, i) => i + 1), y, color: '--c-I', label: 'average height so far (bits) vs symbols drawn: this message' }, { x: [0, NS], y: [Hs, Hs], color: '--accent', dash: [5, 4], label: 'entropy' }] }); }
        hud.set('a', `Entropy ${fmt(Hs)} bits per symbol; the most possible with ${p.length} symbols is ${fmt(log2(p.length))}`, 'good'); hud.set('b', coin ? `H = Σ p·log₂(1/p). Heads: log₂(1/${fmt(state.pc)}) = ${state.pc ? fmt(s[0]) : '∞'} bits, tails: ${state.pc < 1 ? fmt(s[1]) : '∞'} bits.` : `Height = log₂(1/p): A comes with p = ${fmt(p[0])}, so it is worth ${fmt(s[0])} bits; E with p = ${fmt(p[4])} is worth ${fmt(s[4])} bits. H = Σ p·log₂(1/p).`);
      },
      huffman(S, t) {
        const p = normalize(W.map((w) => state[w])), n = 5, { codes, nodes } = huffman(p), c = S.c, L = avgLength(p, codes), Hs = entropy(p), M = 1.1, shown = Math.min(4, t / M), xs = draws(p); let slot = 0; const pos = [], dep = (i) => (nodes[i].l === undefined ? 0 : 1 + Math.max(dep(nodes[i].l), dep(nodes[i].r))), Dp = dep(nodes.length - 1), zs = 3.3 / Dp, place = (i) => { const q = nodes[i]; if (q.l === undefined) { pos[i] = [-5.2 + 1.45 * slot++, -1.6]; return; } place(q.l); place(q.r); pos[i] = [(pos[q.l][0] + pos[q.r][0]) / 2, -1.6 + zs * dep(i)]; }; place(nodes.length - 1);
        c.begin(); const P = (i, y = 0) => [pos[i][0], y, pos[i][1]]; for (let i = n; i < 2 * n - 1; i++) { const u = smooth(clamp(shown - (i - n))); if (u <= 0) continue; for (const [ch, b] of [[nodes[i].l, 0], [nodes[i].r, 1]]) { const a = P(ch), e = P(i), q = a.map((v, j) => v + u * (e[j] - v)); c.tube(a, q, 0.055, TINT[b]); if (u > 0.95) c.text(String(b), (a[0] + e[0]) / 2 + (b ? 0.22 : -0.22), (a[2] + e[2]) / 2 + 0.05, TINT[b]); } if (u > 0.95) { c.ball(P(i), 0.13, '--c-ref'); c.text(fmt(nodes[i].p, 2), pos[i][0], pos[i][1] + 0.32); } }
        for (let i = 0; i < n; i++) { c.ball(P(i), 0.28, TINT[2]); c.text(SYM[i], pos[i][0], pos[i][1], 'white').text(fmt(p[i], 2), pos[i][0], pos[i][1] - 0.45); if (shown >= 4) c.text(codes[i], pos[i][0], pos[i][1] - 0.75, '--accent'); }
        const q = t - 4 * M - 0.4; if (q > 0) { const each = 1.4, j = Math.floor(q / each), s = xs[j], u = q / each - j, path = [2 * n - 2]; for (const b of codes[s]) path.push(b === '0' ? nodes[path.at(-1)].l : nodes[path.at(-1)].r); const f = clamp(u * 1.25) * (path.length - 1), a = Math.min(path.length - 2, Math.floor(f)), g = smooth(f - a), A = P(path[a], -0.3), B = P(path[a + 1], -0.3); c.ball(A.map((v, i) => v + g * (B[i] - v)), 0.16, '--accent'); c.text(`${xs.slice(0, j + 1).map((v, i) => (i < j ? codes[v] : codes[v].slice(0, Math.ceil(f)))).join(' ')}  →  ${xs.slice(0, u > 0.8 ? j + 1 : j).map((v) => SYM[v]).join('')}`, -2.3, -2.95, '--accent'); }
        c.end(); S.cols.set(3.2, -1.6, 3.2, 3, [['entropy', Hs, '--c-B'], ['this code', L, '--c-v'], ['fixed length', 3, '--c-ref']], 'bit', 1.35);
        hud.set('a', `On average ${fmt(L, 4)} bits per symbol; no code can go below the entropy, ${fmt(Hs, 4)}`, L - Hs < 0.1 ? 'good' : ''); hud.set('b', `${codes.map((s, i) => `${SYM[i]} = ${s}`).join(',  ')}. No name is the beginning of another, so no gaps are needed between them.`);
      },
      channel(S, t) {
        const { e, q } = state, c = S.c, x0 = -4.6, x1 = 1.2, Z = (b) => (b ? 1.1 : -1.1), Cp = capacity(e), I = mutualInfo(q, e); S.cols.show(false); c.begin(); for (const b of [0, 1]) { c.tube([x0, 0.3, Z(b)], [x1, 0.3, Z(b)], 0.02 + 0.09 * (1 - e), '--c-v'); if (e > 0) c.tube([x0, 0.3, Z(b)], [x1, 0.3, Z(1 - b)], 0.02 + 0.09 * e, '--c-north'); c.block([x0 - 0.4, 0, Z(b)], 0.8, 0.5, 0.8, TINT[b]); c.block([x1 + 0.4, 0, Z(b)], 0.8, 0.5, 0.8, TINT[b]); c.text(`send ${b}`, x0 - 0.4, Z(b) + 0.62).text(`arrives ${b}`, x1 + 0.4, Z(b) + 0.62).text(String(b), x0 - 0.4, Z(b), 'white').text(String(b), x1 + 0.4, Z(b), 'white'); }
        const at = (i) => { const b = chance(i, 0) < q ? 1 : 0; return [b, chance(i, 1) < e ? 1 : 0]; }; stream(t + 3, { every: 0.22, trip: 2.4 }, (i, u) => { const [b, f] = at(i), g = smooth(clamp((u - 0.25) / 0.5)); c.ball([x0 + (x1 - x0) * u, -0.25, Z(b) + (f ? g * (Z(1 - b) - Z(b)) : 0)], 0.14, TINT[b]); if (f && u > 0.45) c.halo([x0 + (x1 - x0) * u, -0.1, Z(b) + g * (Z(1 - b) - Z(b))], 0.35, '--c-north'); });
        // the bit that is left: a full one is a full column
        const h = 3.2; c.block([4.4, 0.1, -1.6 + h / 2], 1, 0.3, h, '--c-ref'); if (I > 0.002) c.block([4.4, -0.15, -1.6 + h * I / 2], 0.9, 0.3, h * I, '--c-v'); c.text(`${fmt(I)} bit gets through`, 4.4, -1.95, '--c-v').text('1 bit sent', 4.4, 1.85).end();
        const x = samples(0, 1, 150); plots.a.draw({ xlim: [0, 0.5], cursor: e, series: [{ x: x.map((v) => v / 2), y: x.map((v) => capacity(v / 2)), color: '--c-v', label: 'capacity (bits per use) vs chance of a flip' }] }); plots.b.draw({ xlim: [0, 1], ylim: [0, 1.05], cursor: q, series: [{ x, y: x.map((v) => mutualInfo(v, e)), color: '--c-B', label: 'gets through (bits per use) vs share of ones sent' }] });
        hud.set('a', e === 0.5 ? 'Half of the balls cross over: the output is a coin toss, it says nothing' : `${fmt(100 * e)} % flipped: ${fmt(I)} bit per use gets through${I < 0.95 * Cp ? `, and ${fmt(Cp)} would be possible` : ''}`, I > 0.95 * Cp && Cp > 0.3 ? 'good' : 'bad'); hud.set('b', `I = H(Y) − H(Y|X) = ${fmt(H2(pY1(q, e)))} − ${fmt(H2(e))} bits. The best over all inputs is the capacity C = 1 − H₂(e) = ${fmt(Cp)}: below it, a good code can make errors as rare as you like.`);
      },
    };
    return C.run(draw, { entropy: D, huffman: D, channel: D }, { ambient: ['entropy', 'channel'] });
  },
};
