// Systems of equations: rows of numbers cleaned up one after the other, two walkers looking for the crossing of two lines,
// and two lines that tremble.
import { createKit, KITCAMS, clamp, fmt, mix, samples, smooth } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { createPlate } from '../../lib/viz/plate.js';
import { SYSTEMS, tinyA, eliminate, matvec, iterate, rhoJacobi, rhoGS, solve2, sv2, rowsAt } from './model.js';
import { digitBars, lin, keep, short } from '../scene.js';

const NIT = 16, DI = 15, lg = (v) => Math.log10(Math.max(Math.abs(v), 1e-17)), SUB = '₀₁₂₃₄';

export default {
  id: 'linalg', title: 'Linear systems', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: 14,
  defaults: { sys: 'basic', pivot: true, eps: 1e-14, d: 3, c: 1, x0: -1.5, y0: 2.5, method: 'both', theta: 40, noise: 0.02 },
  cases: [
    { id: 'gauss', label: 'Gaussian elimination', idea: 'Take away the right amount of one row from the next, and an unknown disappears. When a row has one unknown left, read it off and work back up.', plots: ['a'], set: {}, examples: [
      { id: 'zero', label: 'Zero pivot: swap rows', controls: ['pivot'], set: { sys: 'zero', pivot: true } },
      { id: 'nopivot', label: 'Zero pivot, no pivoting: stuck', controls: ['pivot'], set: { sys: 'zero', pivot: false } },
      { id: 'tiny', label: 'Tiny pivot without pivoting: wrong answer', controls: ['pivot', 'eps'], set: { sys: 'tiny', pivot: false, eps: 1e-15 } },
    ] },
    { id: 'iterative', label: 'Jacobi and Gauss–Seidel', idea: 'Solve the first equation as if the other unknown were known, then the second one. Repeat, and you walk to the crossing of the two lines.', plots: ['a'], set: {}, examples: [
      { id: 'dominant', label: 'Strong diagonal: fast', controls: ['d', 'c'], set: { d: 4, c: 1 } },
      { id: 'weak', label: 'Weak diagonal: slow', controls: ['d', 'c'], set: { d: 1.2, c: 1 } },
      { id: 'diverge', label: '|c| > |d|: they run away', controls: ['d', 'c'], set: { d: 1, c: 1.3 } },
    ] },
    { id: 'condition', label: 'Conditioning', idea: 'The numbers on the right-hand side are never exact, so the lines tremble a little. If they are nearly parallel, their crossing runs far.', plots: ['a'], set: {}, examples: [
      { id: 'square', label: 'At 90°: κ = 1', controls: ['theta', 'noise'], set: { theta: 90 } },
      { id: 'thin', label: 'At 3°: κ ≈ 38', controls: ['theta', 'noise'], set: { theta: 3 } },
    ] },
  ],
  controls: [
    { title: 'System', show: (s) => s.case === 'gauss', items: [
      { id: 'sys', label: 'Matrix', type: 'select', options: Object.entries(SYSTEMS).map(([k, v]) => [k, v.label]) },
      { id: 'pivot', label: 'Partial pivoting', type: 'check', hint: 'Before each column, swap in the row with the largest |entry|' },
      { id: 'eps', label: 'Pivot ε', unit: '', min: 1e-16, max: 1e-2, log: true, show: (s) => s.sys === 'tiny' },
    ] },
    { title: 'Matrix [[d, c], [c, d]], b = (1, 2)', show: (s) => s.case === 'iterative', items: [
      { id: 'd', label: 'Diagonal d', unit: '', min: 0.5, max: 5, step: 0.05 }, { id: 'c', label: 'Off-diagonal c', unit: '', min: -2, max: 2, step: 0.05 },
      { id: 'x0', label: 'Start x', unit: '', min: -3, max: 3, step: 0.1 }, { id: 'y0', label: 'Start y', unit: '', min: -3, max: 3, step: 0.1 },
      { id: 'method', label: 'Method', type: 'segmented', options: [['jacobi', 'Jacobi'], ['gs', 'Gauss–Seidel'], ['both', 'Both']] },
    ] },
    { title: 'Two lines', show: (s) => s.case === 'condition', items: [
      { id: 'theta', label: 'Angle between them', unit: '°', min: 1, max: 90, step: 0.5 }, { id: 'noise', label: 'Error in b (±)', unit: '', min: 0.001, max: 0.1, log: true },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); C.on('gauss', (g) => ({ c: createCircuit(k, { parent: g }) })); C.on('iterative condition', (g) => ({ c: createCircuit(k, { parent: g }), p: createPlate(k, { parent: g, id: 'pl' }) }));
    const sys = () => (state.sys === 'tiny' ? { A: tinyA(state.eps), b: SYSTEMS.tiny.b } : SYSTEMS[state.sys]), swap = (q) => q.op.match(/rows (\d) and (\d)/).slice(1).map((v) => v - 1);
    const draw = {
      gauss(S, t) {
        const { A, b } = sys(), R = eliminate(A, b, state.pivot), n = R.steps.length, f = Math.min(n - 0.001, t / 1.6), i = Math.floor(f), u = f - i, s = R.steps[i], was = R.steps[Math.max(0, i - 1)], e = smooth((u - 0.15) / 0.5), c = S.c, w = 1.12, h = 1.05, x0 = -5.7, z0 = 1.75, zr = (r) => z0 - (r + 0.5) * h; c.begin();
        const back = R.steps.slice(0, i + 1).filter((q) => q.kind === 'back').map((q) => q.row); s.M.forEach((row, r) => { let z = zr(r); if (s.kind === 'swap') { const [p, q] = swap(s); if (r === p) z = mix(zr(q), zr(p), e); if (r === q) z = mix(zr(p), zr(q), e); } row.forEach((v, j) => { const old = s.kind === 'elim' ? was.M[r][j] : v, now = e >= 1 ? v : mix(old, v, e), x = x0 + (j + 0.5) * w + (j === 3 ? 0.3 : 0), hot = r === s.row && s.kind !== 'start'; c.block([x, hot ? -0.1 : 0, z], w * 0.92, 0.25, h * 0.86, j === s.col && r === s.col && s.kind !== 'back' ? '--c-v' : hot ? c.blend('--panel', s.kind === 'fail' ? '--c-north' : '--c-I', 0.8) : c.blend('--panel', j === 3 ? '--c-B' : '--c-ref', now === 0 ? 0.12 : 0.55)); c.text(short(now), x, z, 'white'); }); });
        [0, 1, 2].forEach((j) => c.text(`x${SUB[j + 1]}`, x0 + (j + 0.5) * w, z0 + 0.25)); c.text('=', x0 + 3 * w + 0.13, z0 - 1.5 * h).text('right side', x0 + 3.5 * w + 0.3, z0 + 0.25);
        const l0 = -0.1, a = 0.92; c.text('taken away (L)', l0 + 1.5 * a, z0 + 0.25); s.L.forEach((row, r) => row.forEach((v, j) => { if (j < r) { const on = s.kind === 'elim' && r === s.row && j === s.col; c.block([l0 + (j + 0.5) * a, 0, z0 - (r + 0.5) * a], a * 0.9, 0.2, a * 0.9, on ? '--c-I' : c.blend('--panel', '--c-I', v ? 0.45 : 0.1)); if (v) c.text(short(v), l0 + (j + 0.5) * a, z0 - (r + 0.5) * a, 'white'); } })); [0, 1, 2].forEach((j) => { const on = back.includes(j); c.block([3.4 + 0.9, 0, zr(j)], 1.7, 0.25, h * 0.7, on ? '--c-v' : c.blend('--panel', '--c-ref', 0.15)); c.text(on ? `x${SUB[j + 1]} = ${fmt(R.x[j], 4)}` : `x${SUB[j + 1]} = ?`, 4.3, zr(j), on ? 'white' : ''); }); c.text(s.op.replace('start: the augmented matrix [A | b]', 'three equations, three unknowns').replace(/R(\d) ← R\d − \((.*)\)·R(\d)/, (_, p, m, q) => `row ${p}  −  (${short(Number(m)).replace('NaN', m)}) × row ${q}`).replace(/back substitution: x(\d)/, (_, q) => `read off: x${SUB[q]}`), x0 + 2.4, -1.95, s.kind === 'fail' ? '--c-north' : '--accent').end();
        const E = once('E', () => { const es = lin(-16, -2, 57), err = (p) => es.map((q) => { const T = tinyA(10 ** q), x = eliminate(T, SYSTEMS.tiny.b, p).x; return lg(Math.max(...matvec(T, x).map((v, j) => Math.abs(v - SYSTEMS.tiny.b[j])))); }); return { es, no: err(false), yes: err(true) }; }); plots.a.draw({ xlim: [-16, -2], ylim: [-18, 1], cursor: state.sys === 'tiny' ? Math.log10(state.eps) : undefined, series: [{ x: E.es, y: E.no, color: '--c-I', label: 'log₁₀ of the mistake vs log₁₀ of a tiny first pivot: without swapping' }, { x: E.es, y: E.yes, color: '--c-v', label: 'with swapping' }] });
        const r = Number.isFinite(R.x[0]) ? Math.max(...matvec(A, R.x).map((v, j) => Math.abs(v - b[j]))) : NaN, end = s.kind === 'back' || s.kind === 'fail'; hud.set('a', s.kind === 'fail' ? 'Zero in the corner: nothing to divide by. Without swapping rows the method is stuck' : end ? `Put the answer back in: it misses by ${fmt(r, 2)}` : `Green: the number we divide by. Orange: the row being ${s.kind === 'swap' ? 'swapped' : 'cleaned'}`, end ? (r < 1e-9 ? 'good' : 'bad') : ''); hud.set('b', 'Swapping the largest number into the green place keeps every amount below 1 in size, so rounding errors are never blown up. For n unknowns the work grows like ⅔n³.');
      },
      iterative(S, t) {
        const A = [[state.d, state.c], [state.c, state.d]], b = [1, 2], x = solve2(A, b), c = S.c, P = S.p, R = 3.2, f = Math.min(NIT - 0.001, t / (DI - 1) * NIT), i = Math.floor(f), u = f - i, J = iterate(A, b, [state.x0, state.y0], NIT, 'jacobi'), G = iterate(A, b, [state.x0, state.y0], NIT, 'gs'), on = (m) => state.method === 'both' || state.method === m; P.set(-2.7, 0, 5, 5, [-R, R], [-R, R], { x: 'x', y: 'y' }).paint('', null); c.begin();
        if (state.c) P.line(c, [-R, R], [-R, R].map((v) => (b[0] - state.d * v) / state.c), '--c-B', 0.04); else P.line(c, [b[0] / state.d, b[0] / state.d], [-R, R], '--c-B', 0.04); P.line(c, [-R, R], [-R, R].map((v) => (b[1] - state.c * v) / state.d), '--c-F', 0.04); if (x.every(Number.isFinite)) P.dots(c, [x], '--ink', 0.09, 0);
        const path = (T, col, y) => { P.line(c, T.map((q) => q[0]), T.map((q) => q[1]), col, 0.025, y); P.dots(c, T.slice(-1), col, 0.15, y - 0.1); }; if (on('jacobi')) { const e = smooth(u); path([...J.slice(0, i + 1), [0, 1].map((q) => mix(J[i][q], J[i + 1][q], e))], '--c-I', 0); } if (on('gs')) { const T = [G[0]]; for (let q = 1; q <= i; q++) T.push([G[q][0], G[q - 1][1]], G[q]); const e = smooth(u * 2), d = smooth(u * 2 - 1); T.push([mix(G[i][0], G[i + 1][0], e), G[i][1]]); if (d > 0) T.push([G[i + 1][0], mix(G[i][1], G[i + 1][1], d)]); path(T, '--c-v', -0.1); }
        const E = (Q) => Q.map((q) => Math.hypot(q[0] - x[0], q[1] - x[1])); if (on('jacobi')) digitBars(c, E(J).slice(0, NIT), i, 0.7, 2.1, { max: 12, width: 1.5, title: 'Jacobi' }); if (on('gs')) digitBars(c, E(G).slice(0, NIT), i, 3.6, 2.1, { max: 12, width: 1.5, color: '--c-v', title: 'Gauss–Seidel' }); c.text('right decimals after each step', 3.3, -2.5).end(); const rj = rhoJacobi(A), rg = rhoGS(A), q = samples(-1.5, 1.5, 151); plots.a.draw({ xlim: [-1.5, 1.5], ylim: [0, 1.6], cursor: clamp(state.c / state.d, -1.5, 1.5), series: [{ x: q, y: q.map(Math.abs), color: '--c-I', label: 'part of the error left after a step vs c/d: Jacobi' }, { x: q, y: q.map((v) => v * v), color: '--c-v', label: 'Gauss–Seidel' }, { x: [-1.5, 1.5], y: [1, 1], color: '--c-north', dash: [5, 4], label: 'nothing gained' }] });
        hud.set('a', rj < 1 ? `Each step leaves about ${fmt(100 * rj, 2)} % of the error with Jacobi, ${fmt(100 * rg, 2)} % with Gauss–Seidel` : rj === 1 ? 'Neither closer nor farther: they go round forever' : `They run away: each step multiplies the error by ${fmt(rj)} and ${fmt(rg)}`, rj < 1 ? 'good' : 'bad'); hud.set('b', `Jacobi changes both unknowns at once, using old values. Gauss–Seidel changes x, then uses the new x to find y. ${Math.abs(state.d) > Math.abs(state.c) ? 'd is larger than c, so both must arrive.' : 'd is not larger than c, so nothing guarantees that they arrive.'}`);
      },
      condition(S, t) {
        const th = state.theta * Math.PI / 180, A = rowsAt(th), b = [1, 1], x = solve2(A, b), { cond } = sv2(A), e = state.noise, c = S.c, P = S.p, H = 0.6, W = 2 * H, X = [x[0] - W, x[0] + W], Y = [x[1] - H, x[1] + H]; P.set(0, 0, 10, 5, X, Y).paint('', null); c.begin();
        const rnd = once('rnd', () => { let s = 7; return Array.from({ length: 600 }, () => { s = (s * 16807) % 2147483647; return 2 * s / 2147483647 - 1; }); }), n = 24 * t, m = Math.min(299, Math.floor(n)), cur = (j) => [b[0] + e * rnd[2 * j], b[1] + e * rnd[2 * j + 1]], T = 1.1, q = Math.floor(t / T), g = smooth(t / T - q), B = [0, 1].map((j) => mix(cur(q)[j], cur(q + 1)[j], g));
        const lines = (r, w, col, y) => { P.line(c, [r[0], r[0]], Y, col[0], w, y); const s = Math.max(1e-9, A[1][1]); P.line(c, X, X.map((v) => (r[1] - A[1][0] * v) / s), col[1], w, y); }; for (const s of [-1, 1]) lines([b[0] + s * e, b[1] + s * e], 0.012, ['--c-B', '--c-F'], 0.1); lines(B, 0.04, ['--c-B', '--c-F'], 0); P.dots(c, Array.from({ length: m }, (_, j) => solve2(A, cur(j))), '--c-v', 0.045, 0); P.dots(c, [solve2(A, B)], '--accent', 0.16, -0.15); c.end();
        const a = samples(1, 90, 150); plots.a.draw({ xlim: [0, 90], ylim: [0, 120], cursor: state.theta, series: [{ x: a, y: a.map((v) => sv2(rowsAt(v * Math.PI / 180)).cond), color: '--c-north', label: 'how much an error can grow (κ) vs angle between the lines (°)' }] }); hud.set('a', `At ${fmt(state.theta)}° an error in the numbers can grow up to ${fmt(cond)} times in the answer`, cond > 20 ? 'bad' : 'good'); hud.set('b', `Each line moves by at most ±${fmt(e)} (thin lines). The green dots are the crossings seen so far. κ, the condition number, belongs to the problem: no better method can remove it. κ = 1000 costs 3 digits.`);
      },
    };
    return C.run(draw, { gauss: 14, iterative: DI, condition: 13 }, { redo: 'sys pivot eps', reset() { if (state.case === 'gauss') { const { A, b } = sys(); ctx.setClock(eliminate(A, b, state.pivot).steps.length * 1.6 + 1.5); } } });
  },
};
