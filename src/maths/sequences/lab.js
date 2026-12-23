// Sequences and series as things you can pile up: a board cut into ever smaller pieces, a tower with or without a
// ceiling, a jumper that steps left and right, and money that grows with interest paid more and more often.
import { createKit, KITCAMS, clamp, smooth, fmt } from '../../lib/viz/kit.js';
import { sequence, settleIndex } from './model.js';

const A = '--c-B', B = '--c-I', LIM = '--c-v', NOW = '--accent', BAD = '--c-north', D = 16;
const COL = ['--c-B', '--c-I', '--c-v', '--c-E', '--c-F'];

export default {
  id: 'sequences', title: 'Sequences and series', size: 6, plain: true, cam: 'front', cameras: KITCAMS, duration: D,
  defaults: { kind: 'geometric', a: 1, r: 0.5, p: 2, N: 12, eps: 0.05 },
  cases: [
    { id: 'geometric', label: 'Geometric', cam: 'flat', set: { kind: 'geometric' }, idea: 'Add a half, then a quarter, then an eighth… Each piece takes the same share of the room that is left, so there is always room for the next one, and the sum never passes the whole.', examples: [
      { id: 'neg', label: 'r = −½: back and forth', controls: ['r'], set: { r: -0.5 } },
      { id: 'slow', label: 'r = 0.9: slow', controls: ['r', 'N'], set: { r: 0.9, N: 40 } },
      { id: 'one', label: 'r = 1: grows for ever', controls: ['r'], set: { r: 1 } },
      { id: 'diverge', label: 'r = 1.1: explodes', controls: ['r'], set: { r: 1.1, N: 30 } },
    ] },
    { id: 'pseries', label: '1/nᵖ', cam: 'flat', set: { kind: 'pseries', N: 60 }, idea: 'Pile up blocks of height 1, 1/2ᵖ, 1/3ᵖ… With p = 2 the tower never touches the ceiling. With p = 1 the blocks also shrink to nothing, but the tower breaks through every ceiling.', examples: [
      { id: 'harmonic', label: 'p = 1: no ceiling', controls: ['p'], set: { p: 1, N: 200 } },
      { id: 'p4', label: 'p = 4: almost all in the first block', controls: ['p'], set: { p: 4 } },
      { id: 'half', label: 'p = ½: grows faster', controls: ['p'], set: { p: 0.5 } },
    ] },
    { id: 'alternating', label: 'Alternating', cam: 'flat', set: { kind: 'alternating', N: 40 }, idea: 'One jump to the right, a shorter one back, a shorter one again to the right… The landing places close in on one point from both sides.', examples: [
      { id: 'leibniz', label: 'Leibniz: π from odd numbers', controls: ['N'], set: { kind: 'leibniz', N: 60 } },
      { id: 'tight', label: 'Smaller ε: more jumps', controls: ['eps'], set: { eps: 0.01, N: 120 } },
    ] },
    { id: 'limit', label: 'Limit of a sequence', cam: 'flat', set: { kind: 'euler', N: 60 }, idea: '1 € at 100 % a year. Paid once it becomes 2 €; paid in n small shares it becomes a little more. More shares help less and less: the columns get as close as you like to one height, e.', examples: [
      { id: 'eps', label: 'Shrink ε: N grows', controls: ['eps'], set: { eps: 0.02, N: 120 } },
    ] },
  ],
  controls: [{ title: 'Terms', items: [
    { id: 'r', label: 'Ratio r', unit: '', min: -1.2, max: 1.2, step: 0.01, show: (s) => s.kind === 'geometric' }, { id: 'a', label: 'First term a', unit: '', min: 0.2, max: 3, step: 0.05, show: (s) => s.kind === 'geometric' },
    { id: 'p', label: 'Power p', unit: '', min: 0.3, max: 4, step: 0.05, show: (s) => s.kind === 'pseries' }, { id: 'eps', label: 'Tolerance ε', unit: '', min: 0.005, max: 0.5, log: true, show: (s) => s.case === 'alternating' || s.case === 'limit' },
    { id: 'N', label: 'Number of terms', unit: '', min: 4, max: 400, step: 1, log: true },
  ] }],
  plots: [{ id: 'S', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots, cssVar } = ctx, Z = -2.4, k = createKit(ctx, { floor: Z }), C = k.cases();
    C.on('geometric', (g) => ({ rim: k.box({ parent: g, color: LIM, opacity: 0.08 }), p: Array.from({ length: 60 }, (_, i) => k.block({ parent: g, color: COL[i % 5] })), line: k.bars({ parent: g, n: 400, depth: 0.5 }), wall: k.block({ parent: g, size: [0.1, 1.1, 1.1], color: LIM }), who: k.ball({ parent: g, r: 0.17, color: NOW }) }));
    C.on('pseries', (g) => ({ tower: k.bars({ parent: g, n: 400, depth: 1.4 }), row: k.bars({ parent: g, n: 400, depth: 0.5 }), roof: k.box({ parent: g, color: LIM, opacity: 0.25 }), post: [0, 1, 2, 3].map(() => k.rod({ parent: g, r: 0.03, color: LIM })) }));
    C.on('alternating', (g) => ({ band: k.box({ parent: g, color: '--c-E', opacity: 0.16 }), lim: k.block({ parent: g, size: [0.05, 1.3, 1.2], color: LIM }), who: k.ball({ parent: g, r: 0.17, color: NOW }), rt: k.curve({ parent: g, max: 6000, width: 2, color: A }), lf: k.curve({ parent: g, max: 6000, width: 2, color: B }) }));
    C.on('limit', (g) => ({ bars: k.bars({ parent: g, n: 400, depth: 0.6 }), band: k.box({ parent: g, color: '--c-E', opacity: 0.16 }), lim: k.curve({ parent: g, max: 1, width: 2.6, color: LIM }), post: k.curve({ parent: g, max: 1, width: 1.8, color: '--c-E', dashed: true }) }));
    // the first terms come slowly, the later ones faster: how many are there at time t
    const count = (t) => { const u = clamp((t % D - 0.4) / (D - 3.5)), q = Math.log(state.N / 3) / Math.log(4), e = Math.max(1, Math.min(4, 1 + q)); return state.N * u ** e; };
    // the terms so far, with the last one still growing
    const run = (Q, at) => { const n = Math.min(state.N, Math.floor(at)), u = smooth(clamp((at - n) * 1.25)), S = (i) => (i ? Q.S[i - 1] : 0); return { n, u, S, now: n < state.N ? S(n) + u * (S(n + 1) - S(n)) : S(n) }; };
    const chart = (Q, n, label) => { const xs = Q.S.map((_, i) => i + 1); plots.S.draw({ xlim: [0, state.N + 1], cursor: Math.max(1, n), series: [{ x: xs, y: Q.S, color: A, label }, ...(Q.limit == null ? [] : [{ x: [0, state.N + 1], y: [Q.limit, Q.limit], color: LIM, dash: [5, 4], label: 'limit' }])], markers: state.N <= 60 ? xs.map((x) => ({ x, y: Q.S[x - 1], color: x <= n ? NOW : A, r: 3 })) : [] }); };
    const arc = (a, b, X, y, z, u = 1, h = Math.min(1.1, 0.12 + 0.35 * Math.abs(X(b) - X(a)))) => { const s = []; for (let i = 0; i < 14; i++) for (const j of [i, i + 1]) { const v = u * j / 14, x = X(a) + v * (X(b) - X(a)); s.push(x, y, z + 4 * h * v * (1 - v)); } return s; };
    const line = (Q) => { const lo = Math.min(0, ...Q.S), hi = Math.max(0, ...Q.S, Q.limit ?? 0), w = hi - lo || 1; return (v) => -5 + 10 * (v - lo + 0.03 * w) / (1.06 * w); };

    const draw = {
      geometric(S, t) {
        const Q = sequence(state, state.N), L = Q.limit, at = count(t), R = run(Q, at), X = line(Q), nice = state.r > 0.02 && state.r < 1, y = nice ? -1.6 : 0, z = Z, h = nice ? 0.35 : state.r < 0 ? 1.76 : 0.9;
        S.rim.show(nice); let x0 = -2.6, z0 = -1.35, w = 5.2, d = 3.9; if (nice) S.rim.set(x0, x0 + w, 0.3, 0.6, z0, z0 + d);
        S.p.forEach((b, i) => { const on = nice && i < state.N && i <= R.n && w * d > 1e-5; b.show(on); if (!on) return; const vert = w >= d, q = 1 - state.r, g = i < R.n ? 1 : R.u, W = vert ? w * q : w, H = vert ? d : d * q; b.set(x0 + W / 2, 0.45 - (1 - g) * 2.2, z0 + H / 2).fade(g).mesh.scale.set(Math.max(1e-3, W * 0.985), 0.3, Math.max(1e-3, H * 0.985)); k.say(`p${i}`, g > 0.9 && Math.min(W, H) > 0.42 && i < 8 ? fmt(Q.a[i]) : '', x0 + W / 2, 0.2, z0 + H / 2); if (vert) { x0 += W; w -= W; } else { z0 += H; d -= H; } }); if (!nice) for (let i = 0; i < 8; i++) k.say(`p${i}`, ''); else for (let i = R.n + 1; i < 8; i++) k.say(`p${i}`, '');
        for (let i = 0; i < R.n; i++) { const a = X(R.S(i)), b = X(R.S(i + 1)); S.line.set(i, (a + b) / 2, y, Math.abs(b - a) * 0.97, state.r < 0 ? 0.2 : h, cssVar(COL[i % 5]), state.r < 0 ? z + 0.22 * Math.max(0, 7 - i) : z); } C.axis(0).set(-5.3, 5.3, y - 0.4, z + 0.02, [[X(0), '0']], ''); S.line.done(R.n); const j = R.n < state.N ? 4 * 0.5 * R.u * (1 - R.u) : 0; S.who.set(X(R.now), y, z + h + 0.18 + j); S.wall.show(L != null); if (L != null) S.wall.set(X(L) + 0.05, y, z + 0.55); k.say('w', L != null ? `limit ${fmt(L, 4)}` : 'no limit', L != null ? X(L) : 4.6, y, z + 1.45, L != null ? LIM : BAD); k.say('s', `sum ${fmt(R.now, 4)}`, X(R.now) - (nice ? 0.9 : 0), y, z + h + (nice ? 0.2 : 1.1), NOW);
        chart(Q, R.n, 'sum of the first n terms vs n'); hud.set('a', `${R.n} terms: sum = ${fmt(R.S(R.n), 6)}`); hud.set('b', L != null ? `sum of all of them = a/(1 − r) = ${fmt(state.a, 3)}/${fmt(1 - state.r, 3)} = ${fmt(L, 5)}` : 'the terms do not shrink: the sum runs away', L != null ? 'good' : 'bad');
      },
      pseries(S, t) {
        const Q = sequence(state, state.N), L = Q.limit, at = count(t), R = run(Q, at), top = Math.max(L ?? 0, R.now, 1.7), s = 4.5 / top, x = -3.6; for (let i = 0; i <= Math.min(R.n, state.N - 1); i++) { const g = i < R.n ? 1 : R.u, a = Q.a[i] * g; S.tower.set(i, x, 0, 1.5, Math.max(0.002, a * s * 0.97), cssVar(COL[i % 5]), Z + R.S(i) * s); } S.tower.done(Math.min(R.n + 1, state.N)); S.roof.show(L != null); S.post.forEach((p, i) => { if (L != null) p.between([x + (i % 2 ? 1.2 : -1.2), i < 2 ? -1 : 1, Z], [x + (i % 2 ? 1.2 : -1.2), i < 2 ? -1 : 1, Z + L * s]); else p.show(false); }); if (L != null) S.roof.set(x - 1.3, x + 1.3, -1.1, 1.1, Z + L * s, Z + L * s + 0.08);
        const m = Math.min(state.N, 60), dx = 6.6 / m; for (let i = 0; i < m; i++) S.row.set(i, -1.1 + (i + 0.5) * dx, 0, dx * 0.85, Q.a[i] * 2.2, cssVar(COL[i % 5]), Z); S.row.done(m); C.axis(0).set(-1.2, 5.7, -0.4, Z + 0.02, [], ''); const hot = Math.min(m - 1, R.n); k.say('n', R.n < m ? `block ${hot + 1}: 1/${hot + 1}${state.p === 1 ? '' : `^${fmt(state.p)}`} = ${fmt(Q.a[hot])}` : '', -1.1 + (hot + 0.5) * dx + 1.0, 0, Z + Q.a[hot] * 2.2 + 0.3, NOW); k.say('h', `height ${fmt(R.now, 4)}`, x + 1.7, -0.6, Z + R.now * s - 0.1, NOW); k.say('c', L != null ? `ceiling ${fmt(L, 4)}` : 'no ceiling: the picture shrinks to make room', L != null ? x : x + 1.4, 0, Z + (L ?? top) * s + 0.4, L != null ? LIM : BAD);
        chart(Q, R.n, 'height of the tower vs number of blocks'); hud.set('a', `${R.n} blocks: height ${fmt(R.S(R.n), 5)}`); hud.set('b', L != null ? `p > 1: it stays below ${fmt(L, 5)} for ever` : state.p === 1 ? `p = 1: ${fmt(Math.exp(10 - 0.5772), 2)} blocks to reach height 10, about 1.5 · 10⁴³ to reach 100; but it gets there` : 'p ≤ 1: it passes every height', L != null ? 'good' : 'bad');
      },
      alternating(S, t) {
        const Q = sequence(state, state.N), L = Q.limit, at = count(t), R = run(Q, at), X = line(Q), z = Z + 1.1, Ne = settleIndex(Q.S, L, state.eps), done = R.n >= state.N; const l = [], r = []; for (let i = 0; i <= Math.min(R.n, state.N - 1); i++) (Q.a[i] > 0 ? r : l).push(...arc(R.S(i), R.S(i + 1), X, -0.2, z, i < R.n ? 1 : R.u).map((v, q) => (Q.a[i] < 0 && q % 3 === 2 ? 2 * z - v : v)));
        S.rt.segments(r); S.lf.segments(l); C.axis(0).set(-5.4, 5.4, 0, z, [0, 0.25, 0.5, 0.75, 1].map((v) => { const q = Number((v * Math.max(...Q.S)).toPrecision(3)); return [X(q), fmt(q)]; }), ''); S.lim.set(X(L), 0.1, z); S.band.set(X(L - state.eps), X(L + state.eps), -0.5, 0.5, z - 0.75, z + 0.75); const i = Math.min(R.n, state.N - 1), a = R.S(i), b = R.S(i + 1), H = Math.min(1.1, 0.12 + 0.35 * Math.abs(X(b) - X(a))); S.who.set(X(R.now), -0.2, z + (done ? 0 : Math.sign(Q.a[i]) * 4 * H * R.u * (1 - R.u)));
        k.say('L', `limit ${fmt(L, 5)}`, X(L), 0, z + 1.6, LIM); k.say('e', '± ε', X(L + state.eps) + 0.35, 0, z - 0.95, '--c-E'); k.say('j', done ? '' : `jump ${i + 1}: ${Q.a[i] > 0 ? '+' : '−'}${fmt(Math.abs(Q.a[i]))}`, X(R.now), -0.2, Q.a[i] > 0 ? z + H + 0.35 : z - H - 0.4, NOW); chart(Q, R.n, 'where it stands vs number of jumps'); hud.set('a', `after ${R.n} jumps: ${fmt(R.S(R.n), 5)}, off by ${fmt(Math.abs(R.S(R.n) - L), 2)}; the next jump is ${fmt(Math.abs(Q.a[i]), 2)}, always longer than that`); hud.set('b', Ne ? `inside ±${fmt(state.eps)} for good from jump ${Ne}` : `not yet inside ±${fmt(state.eps)} after ${state.N} jumps`, Ne && R.n >= Ne ? 'good' : '');
      },
      limit(S, t) {
        const Q = sequence(state, state.N), L = Q.limit, at = count(t), n = Math.min(state.N, Math.ceil(at)), dx = 10 / state.N, s = 1.45, H = (v) => Z + s * v, Ne = settleIndex(Q.S, L, state.eps); for (let i = 0; i < n; i++) { const g = i < n - 1 ? 1 : smooth(at - i), v = Q.a[i], inn = Ne && i + 1 >= Ne; S.bars.set(i, -5 + (i + 0.5) * dx, 0, dx * 0.82, s * v * g, cssVar(inn ? LIM : A), Z); } S.bars.done(n); S.band.set(-5.1, 5.1, -0.45, 0.45, H(L - state.eps), H(L + state.eps)); S.lim.segments([-5.3, -0.5, H(L), 5.3, -0.5, H(L)]); k.say('e', `e = ${fmt(L, 6)}`, 5.4, -0.5, H(L) + 0.45, LIM); const w = Math.max(1, n); k.say('n', `n = ${w}: ${fmt(Q.a[w - 1], 5)} €`, clamp(-5 + (w - 0.5) * dx, -4.2, 4), -0.6, Z - 0.25, NOW); S.post.segments(Ne ? [-5 + (Ne - 1) * dx, -0.5, Z, -5 + (Ne - 1) * dx, -0.5, H(L) + 0.5] : []); k.say('N', Ne ? `from n = ${Ne} on, always in the band` : `not in the band within ${state.N}`, Ne ? clamp(-5 + (Ne - 1) * dx + 1.4, -3.5, 3.4) : 0, -0.5, H(L) + 0.85, '--c-E');
        const xs = Q.a.map((_, i) => i + 1); plots.S.draw({ xlim: [0, state.N + 1], cursor: w, series: [{ x: xs, y: Q.a.map((v) => L - v), color: A, label: 'distance from e vs n' }, { x: [0, state.N + 1], y: [state.eps, state.eps], color: '--c-E', dash: [5, 4], label: 'ε' }] }); hud.set('a', `(1 + 1/${w})^${w} = ${fmt(Q.a[w - 1], 6)}, ${fmt(L - Q.a[w - 1], 2)} below e`); hud.set('b', Ne ? `a band of ±${fmt(state.eps)} needs N = ${Ne}: a thinner one needs a larger N, but there always is one` : 'use more terms, or a wider band', Ne ? 'good' : '');
      },
    };
    return C.run(draw, { geometric: D, pseries: D, alternating: D, limit: D });
  },
};
