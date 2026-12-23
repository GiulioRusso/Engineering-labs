// Three places and a crowd that hops between them by chance. Everybody hops at the same moment; the yellow ball is the one we
// follow. The crowd settles although nobody ever does.
import { createKit, KITCAMS, clamp, fmt, mix, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createColumns } from '../../physics/scene.js';
import { CHAINS, sticky, evolve, longRun, walk, tv } from './model.js';
import { keep } from '../scene.js';

const RATE = 1, T = 30, D = 30, M = 150, COL = ['--c-I', '--c-B', '--c-v'], NR = 0.62, CX = -2.6, CZ = -0.35, POS = [90, 210, 330].map((a) => [CX + 2.15 * Math.cos(a * Math.PI / 180), CZ + 1.75 * Math.sin(a * Math.PI / 180)]);
const pct = (v) => `${Math.round(100 * v)} %`;
// the way i → j: a bent curve between two discs, or a small ring outside the disc for staying put
function way(i, j) {
  if (i === j) { const [x, z] = POS[i], L = Math.hypot(x - CX, z - CZ), ux = (x - CX) / L, uz = (z - CZ) / L, a0 = Math.atan2(-uz, -ux), q = NR + 0.2; return (t) => [x + ux * q + 0.27 * Math.cos(a0 + 0.7 + t * (2 * Math.PI - 1.4)), z + uz * q + 0.27 * Math.sin(a0 + 0.7 + t * (2 * Math.PI - 1.4))]; }
  const [ax, az] = POS[i], [bx, bz] = POS[j], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, c = [(ax + bx) / 2 + uz * 0.75, (az + bz) / 2 - ux * 0.75]; return (t, r = NR) => [(1 - t) ** 2 * (ax + ux * r) + 2 * t * (1 - t) * c[0] + t * t * (bx - ux * r), (1 - t) ** 2 * (az + uz * r) + 2 * t * (1 - t) * c[1] + t * t * (bz - uz * r)];
}

export default {
  id: 'markov', title: 'Markov chains', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { chain: 'weather', stay: 0, start: '0' },
  cases: [
    { id: 'markov', label: 'Markov chain', idea: 'Where you go next depends only on where you are now. Everybody starts in one place and hops by chance; soon the share of people in each place stops changing, although nobody stops.', plots: ['a'], set: {}, examples: [
      { id: 'sticky', label: 'Sticky states: slow to forget', set: { chain: 'sticky', stay: 0, start: '0' } },
      { id: 'cycle', label: 'A cycle never settles', set: { chain: 'cycle', stay: 0, start: '0' } },
      { id: 'absorb', label: 'Absorbing states: a game until ruin', set: { chain: 'absorb', stay: 0, start: '1' } },
      { id: 'stay', label: 'Weather that lingers', controls: ['stay'], set: { chain: 'weather', stay: 0.6, start: '2' } },
    ] },
  ],
  controls: [
    { title: 'Chain', items: [
      { id: 'chain', label: 'States and odds', type: 'select', options: Object.entries(CHAINS).map(([k, v]) => [k, v.label]) },
      { id: 'stay', label: 'Extra chance to stay put', unit: '', min: 0, max: 0.9, step: 0.01 },
      { id: 'start', label: 'Start in state', type: 'segmented', options: [['0', '1'], ['1', '2'], ['2', '3']] },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); C.on('markov', (g) => ({ c: createCircuit(k, { parent: g }), n: createColumns(k, { parent: g, id: 'nn', n: 6 }) }));
    const draw = {
      markov(S, t) {
        const ch = CHAINS[state.chain], s0 = Number(state.start), { P, W, ps, L } = once(`${state.chain},${state.stay},${s0}`, () => { const P = sticky(ch.P, state.stay); return { P, W: Array.from({ length: M }, (_, i) => walk(P, s0, T + 2, i ? 1000 + 77 * i : 7)), ps: evolve(P, s0, T), L: longRun(P, s0) }; }), f = Math.min(T, t * RATE), i = Math.floor(f), u = f - i, e = smooth(clamp((u - 0.25) / 0.6)), c = S.c; c.begin();
        for (let a = 0; a < 3; a++) { c.tube([POS[a][0], 0.35, POS[a][1]], [POS[a][0], 0.25, POS[a][1]], NR, c.blend('--panel', COL[a], 0.4)); for (let b = 0; b < 3; b++) { const p = P[a][b]; if (p < 0.005) continue; const w = way(a, b), r = 0.012 + 0.05 * p, col = a === b ? COL[a] : '--c-ref'; for (let j = 0; j < 16; j++) { const q = w(j / 16), s = w((j + 1) / 16); c.tube([q[0], 0.1, q[1]], [s[0], 0.1, s[1]], r, col); } const h = w(1), g = w(0.9), l = Math.hypot(h[0] - g[0], h[1] - g[1]), x = (h[0] - g[0]) / l, z = (h[1] - g[1]) / l; for (const m of [1, -1]) c.tube([h[0], 0.1, h[1]], [h[0] - 0.16 * x + m * 0.1 * z, 0.1, h[1] - 0.16 * z - m * 0.1 * x], r, col); const o = w(0.5), v = a === b ? POS[a] : [CX, CZ], d = Math.hypot(o[0] - v[0], o[1] - v[1]) || 1, far = a === b ? 0.22 : 0.2; c.text(pct(p), o[0] + (o[0] - v[0]) / d * far, o[1] + (o[1] - v[1]) / d * far, a === b ? COL[a] : '--ink'); } }
        const now = [0, 0, 0]; W.forEach((w, j) => { const a = w[i], b = w[i + 1], ang = 2.4 * j, r = j ? 0.52 * Math.sqrt(j / M) : 0, ox = r * Math.cos(ang), oz = r * Math.sin(ang); let x, z; if (a === b || e === 0 || e === 1) { const q = POS[e === 1 ? b : a]; x = q[0]; z = q[1]; } else { const q = way(a, b)(e, 0); x = q[0]; z = q[1]; } now[e > 0.5 ? b : a]++; const s = a === b ? 1 : 1 - 0.45 * Math.sin(Math.PI * e); c.ball([x + ox * s, j ? 0 : -0.25, z + oz * s], j ? 0.05 : 0.13, j ? '--ink-dim' : '--c-E'); }); ch.names.forEach((q, a) => { const [x, z] = POS[a]; c.text(q, x + (a ? 0 : -0.85), z + (a ? -NR - 0.2 : 0.35), COL[a], a ? 0.5 : 1); }); c.text(`hop ${i}`, CX, CZ, '--c-E').end();
        const seen = W[0].slice(0, i + 1), sh = [0, 1, 2].map((a) => seen.filter((v) => v === a).length / seen.length); S.n.set(1.9, -2, 3.2, 1, [0, 1, 2].flatMap((a) => [[a === 1 ? 'crowd now' : '', Math.round(100 * now[a] / M) / 100, COL[a]]]).concat([0, 1, 2].map((a) => [a === 1 ? 'long run' : '', Math.round(100 * L[a]) / 100, COL[a]])), '', 0.66); const ts = ps.map((_, q) => q); plots.a.draw({ xlim: [0, T], ylim: [0, 1], cursor: i + e, series: ch.names.map((q, a) => ({ x: ts, y: ps.map((v) => v[a]), color: COL[a], label: a ? q : `chance to be there vs hops: ${q}` })) });
        const m = ps.findIndex((_, q) => ps.slice(q).every((v) => tv(v, L) < 0.05)); hud.set('a', `Crowd now: ${ch.names.map((q, a) => `${q} ${pct(now[a] / M)}`).join(', ')}. Long run: ${L.map(pct).join(', ')}`, tv(now.map((v) => v / M), L) < 0.08 ? 'good' : ''); hud.set('b', state.chain === 'cycle' && !state.stay ? `The whole crowd goes round for ever and never settles, although the yellow one spends a third of the time in each place (so far ${sh.map(pct).join(', ')}).` : state.chain === 'absorb' ? 'Two places have no way out. Once there you stay, so in the end the game is over for everybody, and the start does matter.' : `${m >= 0 ? `After about ${m} hops the start is forgotten` : `After ${T} hops the start is still not forgotten`}: the long run is the one crowd that a hop does not change. The yellow one alone spends its time in the same shares, if you wait long enough (so far ${sh.map(pct).join(', ')}).`);
      },
    };
    return C.run(draw, { markov: D });
  },
};
