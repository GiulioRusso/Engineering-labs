// Learning from points on a plane: ask the neighbours, ask questions one by one (tree), let centres settle (k-means), and
// turn a line until the points spread most along it (principal components).
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { createColumns } from '../../physics/scene.js';
import { createKnob } from '../../lib/viz/knob.js';
import { blobs, moons } from '../../deep-learning/neuron/model.js';
import { clusters, neighbours, knn, accuracy, growTree, predict, leaves, splits, kmeans, cloud, pca, along } from './model.js';
import { CLS, keep } from '../scene.js';

const D = 10, R = 3, SQ = [[-R, R], [-R, R]], DEG = Math.PI / 180, COL = ['--c-B', '--c-E', '--c-v', '--c-north', '--c-I', '--c-F', '--c-ref', '--c-x'], KS = samples(1, 51, 26), DEPTHS = samples(1, 10, 10);
const DATA = { blobs: [blobs(), blobs(80, { seed: 13 })], moons: [moons(200, { noise: 0.45 }), moons(400, { noise: 0.45, seed: 11 })] };

export default {
  id: 'classic', title: 'Classic machine learning', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { k: 5, data: 'moons', qx: 0.4, qy: 0.2, depth: 3, K: 4, set: 'four', start: 1, ang: 30, ratio: 0.3 },
  cases: [
    { id: 'knn', label: 'k-nearest neighbours', idea: 'Which class is a new point? Ask its nearest neighbours and take a vote. There is no training at all: the points themselves are the model.', plots: ['a'], set: {}, examples: [
      { id: 'one', label: 'k = 1: every point is its own island', controls: ['k'], set: { k: 1 } },
      { id: 'many', label: 'k = 41: a smooth, simple border', controls: ['k'], set: { k: 41 } },
      { id: 'edge', label: 'A query on the border: a close vote', controls: ['qx', 'qy'], set: { qx: 1.0, qy: -0.35 } },
    ] },
    { id: 'tree', label: 'Decision trees', idea: 'A tree asks one yes/no question after another, and each answer cuts the plane once more. Few questions are too crude; too many learn every accident by heart.', plots: ['a'], set: {}, examples: [
      { id: 'stump', label: 'Depth 1: a single question', controls: ['depth'], set: { depth: 1 } },
      { id: 'deep', label: 'Depth 10: memorizes the noise', controls: ['depth'], set: { depth: 10 } },
      { id: 'blobs', label: 'Blobs: diagonal border, staircase boxes', controls: ['data'], set: { data: 'blobs', depth: 4 } },
    ] },
    { id: 'kmeans', label: 'k-means clustering', idea: 'Give every point to its nearest centre, then move each centre to the middle of its points. Repeat, and the centres settle in the groups.', plots: ['a', 'b'], set: {}, examples: [
      { id: 'badstart', label: 'Unlucky start: two centres share a cluster', controls: ['start'], set: { start: 3 } },
      { id: 'uneven', label: 'One big, one small cluster', controls: ['set', 'K'], set: { set: 'uneven', K: 2 } },
      { id: 'moons', label: 'Moons: k-means only cuts straight', controls: ['set'], set: { set: 'moons', K: 2 } },
    ] },
    { id: 'pca', label: 'Principal components', idea: 'Turn a line and let the points drop onto it. Where their shadows spread the most, the line keeps the most of the picture: that is the first principal component.', plots: ['a'], set: {}, examples: [
      { id: 'thin', label: 'Almost a line: one number per point is enough', controls: ['ratio'], set: { ratio: 0.08 } },
      { id: 'round', label: 'Round cloud: no preferred direction', controls: ['ratio'], set: { ratio: 1 } },
    ] },
  ],
  controls: [
    { title: 'Neighbours', show: (s) => s.case === 'knn', items: [
      { id: 'k', label: 'Neighbours k', unit: '', min: 1, max: 51, step: 2 }, { id: 'qx', label: 'Query point x₁', unit: '', min: -3, max: 3, step: 0.05 }, { id: 'qy', label: 'Query point x₂', unit: '', min: -3, max: 3, step: 0.05 },
    ] },
    { title: 'Tree', show: (s) => s.case === 'tree', items: [{ id: 'depth', label: 'Maximum depth', unit: '', min: 1, max: 10, step: 1 }] },
    { title: 'Data', show: (s) => s.case === 'knn' || s.case === 'tree', items: [{ id: 'data', label: 'Data', type: 'segmented', options: [['moons', 'Two moons'], ['blobs', 'Two blobs']] }] },
    { title: 'Clustering', show: (s) => s.case === 'kmeans', items: [
      { id: 'K', label: 'Clusters k', unit: '', min: 1, max: 8, step: 1 }, { id: 'start', label: 'Random start (seed)', unit: '', min: 1, max: 20, step: 1 },
      { id: 'set', label: 'Data', type: 'segmented', options: [['four', 'Four groups'], ['uneven', 'Uneven'], ['moons', 'Moons']] },
    ] },
    { title: 'Cloud', show: (s) => s.case === 'pca', items: [
      { id: 'ang', label: 'Cloud direction', unit: '°', min: -90, max: 90, step: 1 }, { id: 'ratio', label: 'Width / length', unit: '', min: 0.05, max: 1, step: 0.01 },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); let knob = null, plate = null;
    C.on('knn', (g) => { const p = createPlate(k, { parent: g, id: 'pk', nx: 70, ny: 70 }); knob = createKnob(g, '--accent', 0.17); plate = p; return { c: createCircuit(k, { parent: g }), p, cols: createColumns(k, { parent: g }) }; });
    C.on('tree kmeans pca', (g) => ({ c: createCircuit(k, { parent: g }), p: createPlate(k, { parent: g, id: 'pt' }), cols: createColumns(k, { parent: g, id: 'ct' }) }));
    ctx.handles.add({ object: knob.group, axes: 'xz', hint: 'Drag the new point', get: () => knob.get(), set: ([x, , z]) => { state.qx = clamp(plate.unX(x), -3, 3); state.qy = clamp(plate.unY(z), -3, 3); ctx.requestUpdate(); ctx.panelSync(); } });
    const two = (S, P, r = 0.07) => S.p.dots(S.c, P, (p) => CLS[p[2]], r);
    const score = (q, best) => (q > best - 0.01 ? 'good' : 'bad');
    const draw = {
      knn(S, t) {
        const [P, Q] = DATA[state.data], n = Math.round(state.k), { qx, qy } = state, c = S.c, N = neighbours(P, qx, qy, n), u = (t % 5) / 5, grow = smooth(clamp(u * 2.2)), rad = N.at(-1).d * grow; S.p.set(-2.6, 0, 5, 5, ...SQ).paint(`${state.data}${n}`, (x, y) => knn(P, x, y, n)); c.begin(); two(S, P);
        const got = N.filter((q) => q.d <= rad + 1e-9), ones = got.filter(({ i }) => P[i][2]).length; for (const { i } of got) { c.tube([S.p.X(qx), 0.05, S.p.Z(qy)], [S.p.X(P[i][0]), 0.05, S.p.Z(P[i][1])], 0.018, CLS[P[i][2]]); c.ball([S.p.X(P[i][0]), -0.05, S.p.Z(P[i][1])], 0.11, CLS[P[i][2]]); }
        const a = samples(0, 2 * Math.PI, 60); S.p.line(c, a.map((v) => qx + rad * Math.cos(v)), a.map((v) => qy + rad * Math.sin(v)), '--accent', 0.022); c.end(); knob.set([S.p.X(qx), -0.1, S.p.Z(qy)]);
        S.cols.set(2, -2.1, 3.6, n, [['say blue', got.length - ones, CLS[0]], ['say yellow', ones, CLS[1]]], 'votes', 1.7);
        const acc = once(`k${state.data}`, () => [P, Q].map((T) => KS.map((q) => 100 * accuracy(T, (x, y) => knn(P, x, y, q))))), i = KS.indexOf(n); plots.a.draw({ xlim: [1, 51], ylim: [70, 101], cursor: n, series: [{ x: KS, y: acc[1], color: '--c-I', label: 'right answers (%) vs neighbours asked: new points' }, { x: KS, y: acc[0], color: '--c-ref', label: 'known points' }] });
        const p1 = N.filter((q) => P[q.i][2]).length; hud.set('a', `${p1} of ${n} neighbours are yellow: the new point is ${p1 * 2 > n ? 'yellow' : 'blue'}`); hud.set('b', `New points: ${fmt(acc[1][i])} % right. ${n === 1 ? 'Known points: 100 %, because each one is its own nearest neighbour. That proves nothing.' : `Share of yellow = ${p1}/${n} = ${fmt(p1 / n, 2)}.`} Drag the point.`);
      },
      tree(S, t) {
        const [P, Q] = DATA[state.data], dm = Math.round(state.depth), T = once(`t${state.data}${dm}`, () => growTree(P, dm)), c = S.c, f = Math.min(dm, 0.4 + (t / (D - 2.5)) * dm), lv = Math.min(dm, Math.floor(f) + 1), Tn = once(`t${state.data}${lv}`, () => growTree(P, lv)); S.p.set(-3, 0, 5, 5, ...SQ).paint(`${state.data}${lv}`, (x, y) => predict(Tn, x, y)); c.begin(); two(S, P); for (const [x0, y0, x1, y1] of splits(Tn, [-R, R, -R, R])) S.p.line(c, [x0, x1], [y0, y1], '--ink', 0.02, 0);
        const L = Math.min(dm, 4), bx = 0.2, w = 5.8, X = (d, i) => bx + w * (i + 0.5) / 2 ** d, Z = (d) => 1.9 - d * 3.6 / L; (function node(q, d, i) { const x = X(d, i), z = Z(d); if (!q.leaf && d < L && d < lv) { for (const [ch, j] of [[q.left, 2 * i], [q.right, 2 * i + 1]]) { c.tube([x, 0.1, z], [X(d + 1, j), 0.1, Z(d + 1)], 0.03, '--c-ref'); node(ch, d + 1, j); } c.ball([x, 0, z], 0.13, '--c-south'); if (d < 2) c.text(`${q.f ? 'x₂' : 'x₁'} < ${fmt(q.thr, 2)}?`, x, z + 0.3); } else c.ball([x, 0, z], Math.min(0.17, 0.4 * w / 2 ** d), q.p > 0.5 ? CLS[1] : CLS[0]); })(Tn, 0, 0); c.text(dm > 4 ? 'the first four levels (yes: left)' : 'yes: left, no: right', bx + w / 2, -2.35).end(); S.cols.show(false);
        const acc = once(`ta${state.data}`, () => DEPTHS.map((d) => { const q = growTree(P, d); return [P, Q].map((M) => 100 * accuracy(M, (x, y) => predict(q, x, y))); })), best = Math.max(...acc.map((q) => q[1])); plots.a.draw({ xlim: [1, 10], ylim: [70, 101], cursor: dm, series: [{ x: DEPTHS, y: acc.map((q) => q[1]), color: '--c-I', label: 'right answers (%) vs questions in a row: new points' }, { x: DEPTHS, y: acc.map((q) => q[0]), color: '--c-ref', label: 'known points' }] });
        hud.set('a', `${dm} question${dm > 1 ? 's' : ''} in a row, ${leaves(T)} boxes: ${fmt(acc[dm - 1][1])} % of new points right, ${fmt(acc[dm - 1][0])} % of the known ones`, score(acc[dm - 1][1], best)); hud.set('b', 'Each question is the cut that leaves the two halves purest: the lowest 2p(1 − p), where p is the share of yellow. Cuts can only be level or upright.');
      },
      kmeans(S, t) {
        const P = state.set === 'moons' ? DATA.moons[0] : clusters(state.set), K = Math.round(state.K), Hs = once(`km${state.set}${K}${state.start}`, () => kmeans(P, K, { seed: state.start, iters: 20 })), conv = Hs.findIndex((h, i) => i && h.A.every((a, n) => a === Hs[i - 1].A[n])), M = conv < 0 ? Hs.length - 1 : conv, step = Math.min(1, (D - 1.5) / M), f = Math.min(M, t / step), i = Math.min(M, Math.floor(f)), v = i < M ? smooth(clamp((f - i) * 2 - 1)) : 0, c = S.c, A = Hs[i], B = Hs[Math.min(M, i + 1)]; S.p.set(-2.9, 0, 5, 5, ...SQ); S.p.paint('', null); c.begin();
        P.forEach((p, n) => { if (S.p.inside(p[0], p[1])) c.ball([S.p.X(p[0]), 0, S.p.Z(p[1])], 0.07, COL[A.A[n]]); }); for (let j = 0; j < K; j++) { const q = [0, 1].map((d) => A.C[j][d] + v * (B.C[j][d] - A.C[j][d])); S.p.line(c, [...Hs.slice(0, i + 1).map((h) => h.C[j][0]), q[0]], [...Hs.slice(0, i + 1).map((h) => h.C[j][1]), q[1]], '--ink-dim', 0.022, 0.05); if (v === 0 && f - i < 0.5 && i < M) P.forEach((p, n) => { if (A.A[n] === j && n % 3 === 0) S.p.line(c, [q[0], p[0]], [q[1], p[1]], COL[j], 0.008, 0.1); }); c.ball([S.p.X(q[0]), -0.15, S.p.Z(q[1])], 0.21, COL[j]); c.ball([S.p.X(q[0]), -0.3, S.p.Z(q[1])], 0.1, '--ink'); }
        c.end(); const cnt = Array.from({ length: K }, (_, j) => A.A.filter((a) => a === j).length); S.cols.set(0.9, -2.1, 3.4, Math.max(...cnt), cnt.slice(0, 4).map((n, j) => [`group ${j + 1}`, n, COL[j]]), '', 1.3);
        const ks = samples(1, 8, 8), el = once(`el${state.set}${state.start}`, () => ks.map((q) => kmeans(P, q, { seed: state.start }).at(-1).inertia)); plots.a.draw({ xlim: [0, M], cursor: Math.min(M, f), series: [{ x: Hs.slice(0, M + 1).map((_, n) => n), y: Hs.slice(0, M + 1).map((h) => h.inertia), color: '--c-north', label: 'sum of squared distances to the own centre vs rounds' }] }); plots.b.draw({ xlim: [1, 8], ylim: [0, el[0]], cursor: K, series: [{ x: ks, y: el, color: '--c-v', label: 'the same at the end vs number of centres' }] });
        hud.set('a', i >= M ? `Settled after ${M} round${M === 1 ? '' : 's'}: nothing moves any more` : `Round ${i + 1}: ${v ? 'the centres move to the middle of their points' : 'every point joins its nearest centre'}`, i >= M ? 'good' : ''); hud.set('b', state.set === 'four' ? 'The result depends on the start. Try several starts and keep the one with the smallest sum. The best number of centres is at the bend of the second curve.' : 'Borders between groups are always straight and halfway between two centres: fine for round groups of equal size, wrong here.');
      },
      pca(S, t) {
        const P = once(`c${state.ang}${state.ratio}`, () => cloud(state.ang * DEG, 1.3, 1.3 * state.ratio)), Q = pca(P), th = Math.PI * t / D - Math.PI / 2, [mx, my] = Q.mean, c = S.c, a = Math.cos(th), b = Math.sin(th), now = along(P, th), tot = Q.l1 + Q.l2; S.p.set(-2.9, 0, 5, 5, ...SQ); S.p.paint('', null); c.begin(); S.p.dots(c, P, '--c-B', 0.07);
        S.p.line(c, [mx - 7 * a, mx + 7 * a], [my - 7 * b, my + 7 * b], '--ink-dim', 0.025); for (const [x, y] of P) { const s = (x - mx) * a + (y - my) * b, q = [mx + s * a, my + s * b]; S.p.line(c, [x, q[0]], [y, q[1]], '--c-ref', 0.008, 0.15); if (S.p.inside(...q)) c.ball([S.p.X(q[0]), -0.1, S.p.Z(q[1])], 0.055, '--c-I'); }
        for (const [l, v, col, name] of [[Q.l1, Q.v1, '--c-v', '1st'], [Q.l2, Q.v2, '--c-north', '2nd']]) { const L = 2 * Math.sqrt(Math.max(0, l)); S.p.line(c, [mx, mx + L * v[0]], [my, my + L * v[1]], col, 0.06, -0.15); const e = [mx + (L + 0.35) * v[0], my + (L + 0.35) * v[1]]; if (S.p.inside(...e)) c.text(name, S.p.X(e[0]), S.p.Z(e[1]), col); }
        // the shadows alone, seen as a row of stacked points
        const bins = new Map(), x0 = 3.6; for (const [x, y] of P) { const s = Math.round(((x - mx) * a + (y - my) * b) / 0.22), n = bins.get(s) ?? 0; bins.set(s, n + 1); if (Math.abs(s) < 15) c.ball([x0 + s * 0.17, 0, 0.35 + n * 0.12], 0.06, '--c-I'); } c.tube([1, 0.1, 0.26], [6.2, 0.1, 0.26], 0.02, '--c-ref'); c.text('the shadows on the line', x0, -0.02); const z = -1.7, U = 4.8 / tot; c.block([1.2 + U * now.variance / 2, 0, z], U * now.variance, 0.4, 0.42, '--c-I'); c.block([1.2 + U * (now.variance + now.residual / 2), 0, z], Math.max(1e-3, U * now.residual), 0.4, 0.42, '--c-ref'); c.text(`kept ${fmt(100 * now.variance / tot)} %`, 1.2, z + 0.45, '--c-I', 0).text(`lost ${fmt(100 * now.residual / tot)} %`, 6, z + 0.45, '', 1).end(); S.cols.show(false);
        const d = samples(-90, 90, 181); plots.a.draw({ xlim: [-90, 90], ylim: [0, 100], cursor: th / DEG, series: [{ x: d, y: d.map((q) => 100 * along(P, q * DEG).variance / tot), color: '--c-I', label: 'spread kept (%) vs direction of the line (°)' }] });
        hud.set('a', `Best line at ${fmt(Q.angle / DEG)}°: one number per point keeps ${fmt(100 * Q.l1 / tot)} % of the spread`, Q.l1 / tot > 0.9 ? 'good' : ''); hud.set('b', `Kept + lost is always the same, ${fmt(tot)}: the line with the widest shadows is also the one closest to the points. The two directions are the eigenvectors of the covariance matrix.`);
      },
    };
    return C.run(draw, { knn: D, tree: (s) => (Math.round(s.depth) > 1 ? D : 0), kmeans: D, pca: D }, { ambient: ['knn'] });
  },
};
