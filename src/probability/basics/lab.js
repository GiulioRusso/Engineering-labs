// First steps in chance: two dice and their 36 outcomes, groups picked from a circle of people, a square cut into areas, a
// coin tossed many times, and a game balanced on a point.
import { createKit, KITCAMS, clamp, fmt, mix, samples, smooth, sway } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { rng } from '../../lib/random.js';
import { OUTCOMES, EVENTS, prob, both, choose, birthday, conditional, frequencies, GAMES, moments, plays } from './model.js';
import { createColumns } from '../../physics/scene.js';
import { coin, die, keep, lin, pct, scale, tick } from '../scene.js';

const EOPT = Object.entries(EVENTS).map(([k, v]) => [k, v.label]), GOPT = Object.entries(GAMES).map(([k, v]) => [k, v.label]), frac = (p) => `${Math.round(p * 36)}/36`, D = 14;

export default {
  id: 'basics', title: 'Probability basics', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { eA: 'sum', kA: 7, eB: 'doubles', kB: 8, n: 6, k: 2, g: 23, pA: 0.3, pBA: 0.8, pBnA: 0.1, p: 0.5, game: 'die' },
  cases: [
    { id: 'space', label: 'Outcomes and events', idea: 'Two dice can fall in 36 ways, all equally likely. The chance of an event is the number of tiles it covers, out of 36.', plots: ['a'], set: {}, examples: [
      { id: 'seven', label: 'Sum 7: the most likely sum', controls: ['kA'], set: { eA: 'sum', kA: 7, eB: 'six' } },
      { id: 'six', label: 'At least one 6: count the cells', controls: ['eA'], set: { eA: 'six', eB: 'doubles' } },
      { id: 'disjoint', label: 'Disjoint events', controls: ['kA'], set: { eA: 'sum', kA: 7, eB: 'doubles' } },
    ] },
    { id: 'counting', label: 'Counting', idea: 'How many different groups can you pick? Light them up one by one and count. In a room with many people there are so many pairs that two birthdays soon meet.', plots: ['a'], set: {}, examples: [
      { id: 'pascal', label: 'C(10, 5) = 252', controls: ['n', 'k'], set: { n: 10, k: 5 } },
      { id: 'bday', label: '23 people: better than even odds', controls: ['g'], set: { g: 23 } },
    ] },
    { id: 'conditional', label: 'Conditional probability', idea: 'The square is everybody. Once you know that B happened, only the B pieces are left; push them together and look again at how much of them is A.', plots: ['a'], set: {}, examples: [
      { id: 'indep', label: 'Independent: P(B|A) = P(B|not A)', controls: ['pBA', 'pBnA'], set: { pBA: 0.4, pBnA: 0.4 } },
      { id: 'rare', label: 'Rare A, reliable B', controls: ['pA'], set: { pA: 0.02, pBA: 0.95, pBnA: 0.05 } },
    ] },
    { id: 'lln', label: 'Law of large numbers', idea: 'Toss a coin again and again. At first the share of successes jumps about; later each toss hardly moves it, and it settles on the true chance.', plots: ['a'], set: {}, examples: [
      { id: 'rare', label: 'p = 0.05: slower to settle', controls: ['p'], set: { p: 0.05 } },
    ] },
    { id: 'expect', label: 'Expected value', idea: 'Put each prize on a beam, as heavy as it is likely. The point where the beam balances is what you win on average.', plots: ['a'], set: {}, examples: [
      { id: 'roulette', label: 'Roulette: the house edge', controls: ['game'], set: { game: 'roulette' } },
      { id: 'lottery', label: 'Lottery: rare big prizes', controls: ['game'], set: { game: 'lottery' } },
    ] },
  ],
  controls: [
    { title: 'Events', show: (s) => s.case === 'space', items: [
      { id: 'eA', label: 'Event A (blue)', type: 'select', options: EOPT }, { id: 'kA', label: 'k for A', unit: '', min: 2, max: 12, step: 1, show: (s) => s.eA.startsWith('sum') },
      { id: 'eB', label: 'Event B (orange)', type: 'select', options: EOPT }, { id: 'kB', label: 'k for B', unit: '', min: 2, max: 12, step: 1, show: (s) => s.eB.startsWith('sum') },
    ] },
    { title: 'Counting', show: (s) => s.case === 'counting', items: [{ id: 'n', label: 'n (objects)', unit: '', min: 0, max: 12, step: 1 }, { id: 'k', label: 'k (chosen)', unit: '', min: 0, max: 12, step: 1 }, { id: 'g', label: 'People in the room', unit: '', min: 2, max: 70, step: 1 }] },
    { title: 'Probabilities', show: (s) => s.case === 'conditional', items: [{ id: 'pA', label: 'P(A)', unit: '', min: 0.01, max: 0.99, step: 0.01 }, { id: 'pBA', label: 'P(B | A)', unit: '', min: 0, max: 1, step: 0.01 }, { id: 'pBnA', label: 'P(B | not A)', unit: '', min: 0, max: 1, step: 0.01 }] },
    { title: 'Coin', show: (s) => s.case === 'lln', items: [{ id: 'p', label: 'P(success)', unit: '', min: 0.01, max: 0.99, step: 0.01 }] },
    { title: 'Game', show: (s) => s.case === 'expect', items: [{ id: 'game', label: 'Game', type: 'select', options: GOPT }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); C.on('space counting conditional expect', (g) => ({ c: createCircuit(k, { parent: g, blocks: 500, balls: 900 }) })); C.on('lln', (g) => ({ c: createCircuit(k, { parent: g, tubes: 2600 }), p: createPlate(k, { parent: g, id: 'pl' }), n: createColumns(k, { parent: g, id: 'ht', n: 2 }) }));
    const rolls = once('rolls', () => { const r = rng(12); return Array.from({ length: 12 }, () => OUTCOMES[Math.floor(r() * 36)]); });
    const draw = {
      space(S, t) {
        const c = S.c, [i, u] = tick(t, D, 12), [a, b] = rolls[i], s = 0.74, x0 = -5, z0 = -2, on = (e, q) => EVENTS[state[`e${e}`]].f(q, state[`k${e}`]); c.begin(); OUTCOMES.forEach((q) => { const A = on('A', q), B = on('B', q), hit = u > 0.45 && q[0] === a && q[1] === b, p = [x0 + q[0] * s, hit ? -0.15 : 0, z0 + (q[1] - 1) * s + s / 2]; c.block(p, s * 0.9, 0.25, s * 0.9, A && B ? '--c-v' : A ? '--c-B' : B ? '--c-I' : c.blend('--panel', '--c-ref', 0.35)); c.text(`${q[0]}·${q[1]}`, p[0], p[2], 'white'); if (hit) for (const [m, n, o, r] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) c.tube([p[0] + m * s / 2, -0.3, p[2] + n * s / 2], [p[0] + o * s / 2, -0.3, p[2] + r * s / 2], 0.04, '--accent'); });
        c.text('first die →', x0 + 3.5 * s, z0 - 0.25).text('second die ↑', x0 + 0.3, z0 + 3 * s, '', 1); const turn = u < 0.45 ? u / 0.45 : 0, hop = 0.7 * Math.sin(Math.PI * turn); die(c, 2, 1.5 + hop, 0.95, turn ? 1 + Math.floor(turn * 23) % 6 : a, '--c-F', turn * Math.PI * 1.5); die(c, 3.4, 1.5 + hop * 0.8, 0.95, turn ? 1 + Math.floor(turn * 29) % 6 : b, '--c-F', -turn * Math.PI * 1.5);
        const pA = prob(state.eA, state.kA), pB = prob(state.eB, state.kB), AB = both(state.eA, state.kA, state.eB, state.kB), or = pA + pB - AB; [['A', pA, '--c-B'], ['B', pB, '--c-I'], ['A and B', AB, '--c-v'], ['A or B', or, '--c-E']].forEach(([n, p, col], j) => { const z = 0.1 - j * 0.6, w = 3 * p; c.text(n, 1.7, z, col, 1); c.block([1.85 + Math.max(0.02, w) / 2, 0, z], Math.max(0.02, w), 0.3, 0.36, col); c.text(frac(p), 1.95 + w, z, col, 0); }); c.end();
        const ss = lin(2, 12, 11), steps = ss.flatMap((v) => [v - 0.5, v - 0.5, v + 0.5, v + 0.5]); plots.a.draw({ xlim: [1.5, 12.5], ylim: [0, 0.2], series: [{ x: steps, y: ss.flatMap((v) => [0, prob('sum', v), prob('sum', v), 0]), color: '--c-B', label: 'chance vs sum of the two dice' }] }); hud.set('a', `This roll: ${a} and ${b}. ${on('A', rolls[i]) ? (on('B', rolls[i]) ? 'A and B both happened' : 'A happened') : on('B', rolls[i]) ? 'B happened' : 'Neither A nor B'}`, u < 0.45 ? '' : on('A', rolls[i]) ? 'good' : ''); hud.set('b', `P(A) = ${frac(pA)} = ${pct(pA)}. P(A or B) = P(A) + P(B) − P(A and B) = ${frac(or)}: the tiles in both must not be counted twice.${AB ? '' : ' Here no tile is in both: the events exclude each other.'}`);
      },
      counting(S, t) {
        const c = S.c, n = state.n, m = Math.min(state.k, n), T = choose(n, m), sets = once(`s${n},${m}`, () => { const out = [], go = (a, i) => { if (a.length === m) { out.push(a); return; } for (let j = i; j < n; j++) go([...a, j], j + 1); }; go([], 0); return out; }), [i, u] = tick(t, D - 1, T), now = sets[i], R = 1.75, x = -3.4, at = (j) => [x + R * Math.sin(2 * Math.PI * j / n), 0, 0.15 + R * Math.cos(2 * Math.PI * j / n)]; c.begin();
        if (m === 2) for (const q of sets.slice(0, i)) c.tube(at(q[0]), at(q[1]), 0.016, '--c-ref'); for (let a = 0; a < now.length; a++) for (let b = a + 1; b < now.length; b++) c.tube(at(now[a]), at(now[b]), 0.045, '--accent'); for (let j = 0; j < n; j++) c.ball(at(j), now.includes(j) ? 0.24 : 0.19, now.includes(j) ? '--c-E' : '--c-B'); c.text(`group ${i + 1} of ${T}`, x, -2.25, '--accent');
        const g = state.g, rooms = once(`g${g}`, () => { const r = rng(5 + g); return Array.from({ length: 4 }, () => Array.from({ length: g }, () => Math.floor(r() * 365))); }), [q, v] = tick(t, D, 4), days = rooms[q].slice(0, Math.ceil(g * clamp(v / 0.6))), seen = {}; days.forEach((d) => { seen[d] = (seen[d] || 0) + 1; }); const s = 0.205, x0 = 0.4; for (let d = 0; d < 365; d++) { const p = [x0 + (d % 25) * s, 0, 1.75 - Math.floor(d / 25) * s], e = seen[d] || 0; c.block(p, s * 0.82, 0.12, s * 0.82, e > 1 ? '--c-north' : e ? '--c-E' : c.blend('--panel', '--c-ref', 0.4)); if (e > 1) c.ball([p[0], -0.2, p[2]], 0.17, '--c-north'); } const pairs = Object.values(seen).filter((e) => e > 1).length; c.text(`a year of 365 days, room ${q + 1} with ${g} people`, x0 + 12 * s, 2.15).text(pairs ? 'two people share a day' : v > 0.6 ? 'all different' : '', x0 + 12 * s, -1.75, pairs ? '--c-north' : ''); c.end();
        const gs = lin(2, 70, 69), P = birthday(g); plots.a.draw({ xlim: [2, 70], ylim: [0, 1], cursor: g, series: [{ x: gs, y: gs.map(birthday), color: '--c-I', label: 'chance that two share a birthday vs people in the room' }, { x: [2, 70], y: [0.5, 0.5], color: '--ink-dim', dash: [5, 4], label: 'even odds' }] }); hud.set('a', `${m} out of ${n}: C(${n}, ${m}) = ${n}!/(${m}!·${n - m}!) = ${T} groups. With ${g} people there are ${choose(g, 2)} pairs, and two share a birthday with a chance of ${pct(P)}`, P > 0.5 ? 'good' : ''); hud.set('b', `The order in a group does not count. For birthdays it is easier to find the chance that all are different, 365/365 · 364/365 · 363/365 …, and take it away from 1.`);
      },
      conditional(S, t) {
        const { pA, pBA, pBnA } = state, Q = conditional(pA, pBA, pBnA), c = S.c, s = 4.2, x0 = -5.6, z0 = -2.1, e = sway(t / D, 0.18, 0.2), W = [pA * pBA, (1 - pA) * pBnA]; c.begin(); const piece = (x, z, w, h, col, y = 0) => { if (w > 0.004 && h > 0.004) c.block([x + w / 2, y, z + h / 2], w * 0.99, 0.25, h * 0.99, col); };
        piece(x0, z0 + s * pBA, s * pA, s * (1 - pBA), c.blend('--panel', '--c-B', 0.35)); piece(x0 + s * pA, z0 + s * pBnA, s * (1 - pA), s * (1 - pBnA), c.blend('--panel', '--c-ref', 0.35)); // B leaves: both pieces keep their area and become slices of one column
        const cw = 1.6, H = s * s * Q.pB / cw, k1 = Math.min(1, 4.2 / H), h1 = s * s * W[0] / cw * k1, h2 = s * s * W[1] / cw * k1; piece(mix(x0, 1.3, e), mix(z0, z0, e), mix(s * pA, cw, e), mix(s * pBA, h1, e), '--c-v', -0.3); piece(mix(x0 + s * pA, 1.3, e), mix(z0, z0 + h1, e), mix(s * (1 - pA), cw, e), mix(s * pBnA, h2, e), '--c-I', -0.3);
        c.text(`A: ${pct(pA)}`, x0 + s * pA / 2, z0 + s + 0.25, '--c-B').text(`not A: ${pct(1 - pA)}`, x0 + s * (1 + pA) / 2, z0 + s + 0.25); if (e > 0.98) { c.text(`A: ${pct(Q.pAB)} of B`, 3.05, z0 + h1 / 2, '--c-v', 0).text(`not A: ${pct(1 - Q.pAB)}`, 3.05, z0 + h1 + h2 / 2, '--c-I', 0).text('only B is left', 2.1, z0 + h1 + h2 + 0.3); } else if (e < 0.02) c.text('B', x0 - 0.2, z0 + s * pBA / 2, '--c-v', 1).text('B', x0 + s + 0.15, z0 + s * pBnA / 2, '--c-I', 0); c.end();
        const a = samples(0.001, 1, 120), same = Math.abs(pBA - pBnA) < 0.005; plots.a.draw({ xlim: [0, 1], ylim: [0, 1], cursor: pA, series: [{ x: a, y: a.map((v) => conditional(v, pBA, pBnA).pAB), color: '--c-v', label: 'chance of A once B is known vs chance of A before' }, { x: [0, 1], y: [0, 1], color: '--ink-dim', dash: [5, 4], label: 'nothing learnt' }] }); hud.set('a', same ? `Before: ${pct(pA)}. After B: still ${pct(Q.pAB)}. A and B are independent` : `Before, A had a chance of ${pct(pA)}. Knowing that B happened, it has ${pct(Q.pAB)}`, 'good'); hud.set('b', `P(B) = ${fmt(pA)}·${fmt(pBA)} + ${fmt(1 - pA)}·${fmt(pBnA)} = ${fmt(Q.pB)}, the coloured area. P(A | B) = ${fmt(W[0])}/${fmt(Q.pB)} = ${fmt(Q.pAB)}: Bayes' rule is only a share of an area.`);
      },
      lln(S, t) {
        const N = 3000, F = once(`f${state.p}`, () => frequencies(state.p, N, 5)), l = clamp(t / (D - 1)) * Math.log10(N), n = Math.max(1, Math.floor(10 ** l)), f = F[0], c = S.c, P = S.p, s = Math.sqrt(state.p * (1 - state.p)), heads = Math.round(f[n - 1] * n), ok = n < 2 ? heads === 1 : Math.round(f[n - 1] * n) > Math.round(f[n - 2] * (n - 1)); P.set(1.7, 0.1, 8, 4.4, [0, Math.log10(N)], [0, 1], { title: 'share of successes', x: 'number of tosses: 1, 10, 100, 1000 at equal distances' }).paint('', null); c.begin(); const ln = samples(0, Math.log10(N), 80), lo = ln.map((v) => state.p - 2 * s / Math.sqrt(10 ** v)), hi = ln.map((v) => state.p + 2 * s / Math.sqrt(10 ** v));
        P.line(c, ln, hi, '--c-v', 0.018, 0.15); P.line(c, ln, lo, '--c-v', 0.018, 0.15); P.line(c, [0, Math.log10(N)], [state.p, state.p], '--c-ref', 0.02, 0.15); F.forEach((r, i) => { const at = once('idx', () => [...new Set(samples(0, Math.log10(N), 260).map((v) => Math.round(10 ** v)))]).filter((q) => q <= n); P.line(c, at.map((q) => Math.log10(q)), at.map((q) => r[q - 1]), i ? '--c-B' : '--c-E', i ? 0.016 : 0.045, i ? 0.08 : 0); }); P.dots(c, [[Math.log10(n), f[n - 1]]], '--c-E', 0.14, -0.1); const u = (t * 2) % 1; coin(c, -4.6, 1.15, 0.55, ok, n < 40 && u < 0.6 ? u / 0.6 : 0); c.end();
        S.n.set(-5.2, -2.1, 1.8, n, [['success', heads, '--c-E'], ['failure', n - heads, '--c-B']], '', 1.25); plots.a.draw({ xlim: [0, Math.log10(N)], cursor: Math.log10(n), series: [{ x: ln, y: ln.map((v) => 100 * s / Math.sqrt(10 ** v)), color: '--c-north', label: 'typical distance from the truth (%) vs log₁₀ of the number of tosses' }] }); hud.set('a', `${heads} successes in ${n} tosses: ${pct(f[n - 1])}. The true chance is ${pct(state.p)}`, Math.abs(f[n - 1] - state.p) < 0.03 ? 'good' : ''); hud.set('b', `Yellow: this coin. Blue: four more like it. Green: ±2·√(p(1 − p)/n), where most of them stay. Half the error needs four times the tosses. The coin remembers nothing: early luck is not paid back, only diluted.`);
      },
      expect(S, t) {
        const G = GAMES[state.game], { mean, sd } = moments(G.X), N = 2000, L = once(`p${state.game}`, () => plays(G.X, N)), n = Math.max(1, Math.floor(N ** clamp(t / (D - 1)))), avg = L[n - 1], c = S.c, v = G.X.map((q) => q[0]), lo = Math.min(...v), hi = Math.max(...v), X = (q) => -4.6 + 9.2 * (q - lo) / (hi - lo), z = -0.75, tilt = Math.max(-0.12, Math.min(0.12, -0.5 * (avg - mean) / sd)), Z = (x) => z + (x - X(mean)) * tilt; c.begin();
        c.tube([-5.3, 0, Z(-5.3)], [5.3, 0, Z(5.3)], 0.09, '--c-ref'); G.X.forEach(([q, p], i) => { const h = Math.max(0.05, 2.6 * p / Math.max(...G.X.map((e) => e[1]))), x = X(q); c.block([x, 0, Z(x) + 0.09 + h / 2], 0.62, 0.45, h, '--c-B'); if (i && x - X(v[i - 1]) < 0.6) c.text(`${fmt(q)} (${pct(p)})`, x + 0.4, Z(x) + 0.35, '--c-B', 0); else c.text(`${fmt(q)}`, x, Z(x) - 0.3).text(pct(p), x, Z(x) + h + 0.32, '--c-B'); }); const m = X(mean); for (let i = 0; i < 12; i++) c.block([m, 0, z - 0.16 - i * 0.07], 0.12 + i * 0.09, 0.4, 0.075, '--c-v'); c.text(`balance point ${fmt(mean)}`, m, z - 1.3, '--c-v'); const a = Math.max(-5.3, Math.min(5.3, X(avg))); c.ball([a, -0.35, Z(a) + 0.02], 0.15, '--c-E'); c.text(`average so far ${fmt(avg)}`, 0, -2.5, '--c-E').end();
        const ns = once('ns', () => [...new Set(samples(0, Math.log10(N), 300).map((q) => Math.round(10 ** q)))]); plots.a.draw({ xlim: [0, Math.log10(N)], ylim: [mean - 2 * sd, mean + 2 * sd], cursor: Math.log10(n), series: [{ x: ns.map(Math.log10), y: ns.map((q) => L[q - 1]), color: '--c-E', label: 'average win vs log₁₀ of the number of games' }, { x: [0, Math.log10(N)], y: [mean, mean], color: '--c-v', dash: [5, 4], label: 'expected value' }] });
        hud.set('a', `Expected value: ${G.X.length < 4 ? G.X.map(([q, p]) => `${fmt(q)}·${fmt(p)}`).join(' + ').replaceAll('+ −', '− ') : '(1 + 2 + 3 + 4 + 5 + 6)/6'} = ${fmt(mean)} per game`, mean < 0 ? 'bad' : 'good'); hud.set('b', `After ${n} game${n > 1 ? 's' : ''} the average is ${fmt(avg)}. ${{ die: 'It is 3.5, a number no die can show.', roulette: 'The zero makes red lose 19 times out of 37: 2.7 cents gone per euro, for ever.', lottery: 'A rare big prize hardly moves the balance point, but it makes single results jump (standard deviation ' + fmt(sd) + ').', insurance: 'The insurer earns a little on average; you pay it to be rid of a large risk.' }[state.game]}`);
      },
    };
    return C.run(draw, { space: D, counting: D, conditional: D, lln: D, expect: D });
  },
};
