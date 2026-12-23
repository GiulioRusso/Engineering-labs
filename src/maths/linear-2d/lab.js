// Linear algebra in the plane: a 2×2 system as two lines meeting, the determinant as the area of the
// parallelogram the columns span, eigenvectors as the directions a matrix only stretches, and fitting a
// line to points by least squares.
import { createKit, KITCAMS, clamp, mix, smooth, fmt } from '../../lib/viz/kit.js';
import { createBoard } from '../scene.js';
import { createKnob } from '../../lib/viz/knob.js';
import { det, solve2, eig2, fit } from './model.js';

const ONE = '--c-B', TWO = '--c-I', GOOD = '--c-v', BAD = '--c-north', DIM = '--c-ref';
const term = (c, v, first) => `${c < 0 ? (first ? '−' : ' − ') : first ? '' : ' + '}${Math.abs(c) === 1 ? '' : fmt(Math.abs(c))}${v}`;

export default {
  id: 'linear-2d', title: 'Linear algebra in the plane', size: 6, plain: true, cam: 'front', cameras: KITCAMS, duration: 12,
  defaults: { a: 1, b: 1, e: 3, c: 1, d: -1, f: 1, m11: 2, m12: 1, m21: 1, m22: 2, px1: -4, py1: -2.5, px2: -2, py2: -1, px3: 0, py3: 0.5, px4: 2, py4: 0.8, px5: 4, py5: 3 },
  cases: [
    { id: 'system', label: 'Two equations', idea: 'Every point of the blue line is right for equation 1, every point of the orange line for equation 2. The solution is where both are right: the crossing.', examples: [
      { id: 'parallel', label: 'Parallel: no solution', controls: ['c', 'd', 'f'], set: { c: 2, d: 2, f: 2 } },
      { id: 'same', label: 'Same line: infinitely many', controls: ['c', 'd', 'f'], set: { c: 2, d: 2, f: 6 } },
      { id: 'steep', label: 'Nearly parallel: sensitive', controls: ['d'], set: { c: 1, d: 0.9, f: 3.2 } },
    ] },
    { id: 'det', label: 'Determinant', idea: 'A matrix moves the two edges of a unit tile to its two columns. The determinant tells how many times larger the tile has become.', examples: [
      { id: 'shear', label: 'Shear: same area', controls: ['m12'], set: { m11: 1, m12: 1.5, m21: 0, m22: 1 } },
      { id: 'flip', label: 'Columns swapped: det < 0', controls: ['m11', 'm21'], set: { m11: 1, m12: 2, m21: 2, m22: 1 } },
      { id: 'zero', label: 'Columns in line: det = 0', controls: ['m12', 'm22'], set: { m11: 1, m12: 2, m21: 1, m22: 2 } },
    ] },
    { id: 'eigen', label: 'Eigenvectors', idea: 'A matrix turns almost every arrow. The few that keep their direction and are only stretched are its eigenvectors.', examples: [
      { id: 'diag', label: 'Diagonal: the axes', controls: ['m11', 'm22'], set: { m11: 2, m12: 0, m21: 0, m22: 0.5 } },
      { id: 'rot', label: 'Rotation: none real', controls: ['m12', 'm21'], set: { m11: 0, m12: -1, m21: 1, m22: 0 } },
      { id: 'shear', label: 'Shear: only one', controls: ['m12'], set: { m11: 1, m12: 1, m21: 0, m22: 1 } },
    ] },
    { id: 'fit', label: 'Least squares', idea: 'Hang a rod on springs, one for each point. Where it comes to rest is the best line: no other makes the sum of the squares smaller.', examples: [
      { id: 'outlier', label: 'One outlier pulls the line', controls: ['py5'], set: { py5: -2.8 } },
      { id: 'perfect', label: 'On a line: no residuals', controls: ['py1'], set: { py1: -3, py2: -1.5, py3: 0, py4: 1.5, py5: 3 } },
    ] },
  ],
  controls: [
    { title: 'Equations', show: (s) => s.case === 'system', items: [
      { type: 'readout', label: 'Line 1', value: (s) => `${term(s.a, 'x', true)}${term(s.b, 'y')} = ${fmt(s.e)}` },
      { id: 'a', label: 'a', unit: '', min: -3, max: 3, step: 0.1 }, { id: 'b', label: 'b', unit: '', min: -3, max: 3, step: 0.1 }, { id: 'e', label: 'right side', unit: '', min: -6, max: 6, step: 0.1 },
      { type: 'readout', label: 'Line 2', value: (s) => `${term(s.c, 'x', true)}${term(s.d, 'y')} = ${fmt(s.f)}` },
      { id: 'c', label: 'c', unit: '', min: -3, max: 3, step: 0.1 }, { id: 'd', label: 'd', unit: '', min: -3, max: 3, step: 0.1 }, { id: 'f', label: 'right side', unit: '', min: -6, max: 6, step: 0.1 },
    ] },
    { title: 'Matrix', show: (s) => s.case === 'det' || s.case === 'eigen', items: [
      { id: 'm11', label: 'a₁₁', unit: '', min: -3, max: 3, step: 0.05 }, { id: 'm12', label: 'a₁₂', unit: '', min: -3, max: 3, step: 0.05 },
      { id: 'm21', label: 'a₂₁', unit: '', min: -3, max: 3, step: 0.05 }, { id: 'm22', label: 'a₂₂', unit: '', min: -3, max: 3, step: 0.05 },
    ] },
  ],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { scene, state, hud, handles } = ctx, k = createKit(ctx, { floor: -3 }), C = k.cases(), AT = [-5, 5, -2.6, 2.6], R = { x: [-6, 6], y: [-3.12, 3.12], at: AT }, bd = (g, back = true) => createBoard(k, { parent: g, back });
    C.on('system', (g) => ({ bd: bd(g), a: k.sheet({ parent: g, nu: 1, nv: 1, color: ONE }), b: k.sheet({ parent: g, nu: 1, nv: 1, color: TWO }), pt: k.ball({ parent: g, r: 0.15, color: GOOD, shadow: 0 }), walk: [ONE, TWO].map((c) => k.ball({ parent: g, r: 0.12, color: c, shadow: 0 })), drop: k.curve({ parent: g, max: 2, width: 1.6, color: GOOD, dashed: true }) }));
    C.on('det', (g) => ({ bd: bd(g), old: k.curve({ parent: g, max: 4, width: 1.8, color: DIM, dashed: true }), tile: k.sheet({ parent: g, nu: 1, nv: 1, color: ONE, opacity: 0.75 }), lines: k.curve({ parent: g, max: 60, width: 1.2, color: '--ink' }), u: k.vector(TWO, 0.05, g), v: k.vector(GOOD, 0.05, g) }));
    C.on('eigen', (g) => ({ bd: bd(g), lines: k.curve({ parent: g, max: 4, width: 2, color: '--c-E', dashed: true }), ring: k.curve({ parent: g, max: 130, width: 1.6, color: DIM }), ell: k.curve({ parent: g, max: 130, width: 1.6, color: ONE }), v: k.vector(TWO, 0.05, g), w: k.vector(ONE, 0.05, g), turn: k.curve({ parent: g, max: 60, width: 2, color: DIM }) }));
    C.on('fit', (g) => ({ bd: bd(g), rod: k.rod({ parent: g, r: 0.07, color: ONE }), sp: [0, 1, 2, 3, 4].map(() => k.spring({ parent: g, turns: 7, r: 0.09, color: BAD, width: 2.4 })), sq: [0, 1, 2, 3, 4].map(() => k.sheet({ parent: g, nu: 1, nv: 1, color: BAD, opacity: 0.18 })) }));
    const k1 = createKnob(scene, '--accent', 0.12), k2 = createKnob(scene, '--accent', 0.12), pk = Array.from({ length: 5 }, () => createKnob(scene, '--c-E', 0.14)), knobs = [k1, k2, ...pk]; knobs.forEach(k.keep);
    const inv = ([x, , z]) => [R.x[0] + (x - AT[0]) * 12 / 10, R.y[0] + (z - AT[2]) * 6.24 / 5.2], col = (kn, p, q, hint) => handles.add({ object: kn.group, axes: 'xz', hint, get: () => kn.get(), set: (v) => { const [x, y] = inv(v); state[p] = clamp(x, -3, 3); state[q] = clamp(y, -3, 3); ctx.requestUpdate(); ctx.panelSync(); } });
    col(k1, 'm11', 'm21', 'Drag the first arrow'); col(k2, 'm12', 'm22', 'Drag the second arrow'); pk.forEach((kn, i) => handles.add({ object: kn.group, axes: 'xz', hint: 'Drag the pin', get: () => kn.get(), set: (v) => { const [x, y] = inv(v); state[`px${i + 1}`] = clamp(x, -5.6, 5.6); state[`py${i + 1}`] = clamp(y, -2.9, 2.9); ctx.requestUpdate(); } }));
    const arrow = (V, B, x, y, f) => { const o = B.at(0, 0, f), L = Math.hypot(x, y) * B.sx; V.set(o, L > 1e-6 ? [x, 0, y] : [1, 0, 0], L); };

    const draw = {
      system(S, t) {
        const { a, b, c, d, e, f } = state, B = S.bd.place(R, { titles: ['x', 'y'] }), s = solve2(a, b, c, d, e, f), D = det(a, b, c, d), u = 1 - Math.abs(1 - 2 * ((t % 12) / 12));
        const wall = (sh, p, q, r, dp) => { const n = Math.hypot(p, q); sh.show(n > 1e-9); if (n < 1e-9) return null; const o = [p * r / n / n, q * r / n / n], dir = [-q / n, p / n], T = [[R.x, 0], [R.y, 1]].map(([w, i]) => (Math.abs(dir[i]) < 1e-9 ? [-99, 99] : [(w[0] - o[i]) / dir[i], (w[1] - o[i]) / dir[i]].sort((m, l) => m - l))), lo = Math.max(T[0][0], T[1][0]), hi = Math.min(T[0][1], T[1][1]); if (hi <= lo) { sh.show(false); return null; } const at = (v) => [o[0] + v * dir[0], o[1] + v * dir[1]], w = 0.05 / B.sx; sh.mold((h, g) => { const m = at(lo + (hi - lo) * h); return B.at(m[0] + (g - 0.5) * 2 * w * dir[1], m[1] - (g - 0.5) * 2 * w * dir[0], dp); }); return (h) => at(lo + (hi - lo) * h); };
        [[a, b, e, S.a, 0.06, ONE], [c, d, f, S.b, 0.09, TWO]].forEach(([p, q, r, sh, dp, cl], i) => { const P = wall(sh, p, q, r, dp), w = S.walk[i]; w.show(!!P); if (!P) { k.say(`w${i}`, ''); return; } const m = P(0.06 + 0.88 * smooth(u)); w.set(...B.at(...m, 0.16)); const v = [c * m[0] + d * m[1] - f, a * m[0] + b * m[1] - e][i]; k.say(`w${i}`, Math.abs(v) < 0.12 ? 'fits both!' : `(${fmt(m[0], 2)}, ${fmt(m[1], 2)}): fits equation ${i + 1}, misses ${2 - i} by ${fmt(Math.abs(v), 2)}`, i ? 2.6 : -2.6, -0.1, AT[3] + 0.3, cl); });
        const vis = s && B.inside(s); S.pt.show(!!vis); S.drop.segments(vis ? [...B.at(...s, 0.1), ...B.at(s[0], R.y[0], 0.1), ...B.at(...s, 0.1), ...B.at(R.x[0], s[1], 0.1)] : []); if (vis) S.pt.set(...B.at(...s, 0.14)).glow(0.3 + 0.2 * Math.sin(3 * t)); const same = !s && Math.abs(det(a, e, c, f)) < 1e-9 && Math.abs(det(b, e, d, f)) < 1e-9;
        hud.set('a', s ? `they cross at x = ${fmt(s[0])}, y = ${fmt(s[1])}: the one pair that is right for both` : same ? 'both equations say the same: every point of the line is a solution' : 'the lines never meet: no pair is right for both', s ? 'good' : 'bad'); hud.set('b', `determinant ad − bc = ${fmt(D)}${!s ? ': zero means parallel' : Math.abs(D) < 0.3 ? ': nearly parallel, a small change moves the crossing a lot' : ''}`);
      },
      det(S, t) {
        const { m11: a, m12: b, m21: c, m22: d } = state, B = S.bd.place(R), u = smooth(clamp((t % 10 - 1) / 3)) * (1 - smooth(clamp((t % 10 - 9) / 1))), M = [mix(1, a, u), mix(0, b, u), mix(0, c, u), mix(1, d, u)], D = det(a, b, c, d), now = det(...M), P = (x, y, f = 0.08) => B.at(M[0] * x + M[1] * y, M[2] * x + M[3] * y, f);
        S.old.segments([[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]].flatMap(([p, q, r, s]) => [...B.at(p, q), ...B.at(r, s)])); S.tile.color(now < 0 ? BAD : ONE).mold((x, y) => P(x, y)); const l = []; for (let i = 0; i <= 4; i++) l.push(...P(i / 4, 0, 0.1), ...P(i / 4, 1, 0.1), ...P(0, i / 4, 0.1), ...P(1, i / 4, 0.1)); S.lines.segments(l); arrow(S.u, B, M[0], M[2], 0.13); arrow(S.v, B, M[1], M[3], 0.13); for (const q of [k1, k2]) q.group.visible = u > 0.99; k1.set(B.at(a, c, 0.18)); k2.set(B.at(b, d, 0.18));
        const m = P(0.5, 0.5, 0.2); k.say('A', `area ${fmt(Math.abs(now), 2)}`, ...m); k.say('u', `(${fmt(a)}, ${fmt(c)})`, ...B.at(M[0] * 1.12 + 0.35, M[2] * 1.12, 0.15), TWO); k.say('v', `(${fmt(b)}, ${fmt(d)})`, ...B.at(M[1] * 1.12, M[3] * 1.12 + 0.3, 0.15), GOOD); k.say('o', '1', ...B.at(-0.2, 0.5, 0.1));
        hud.set('a', `det = ${fmt(a)} · ${fmt(d)} − ${fmt(b)} · ${fmt(c)} = ${fmt(D)}: every area becomes ${fmt(Math.abs(D))} times as large`); hud.set('b', Math.abs(D) < 1e-6 ? 'zero: the tile is squashed onto a line, and nothing can bring it back' : D < 0 ? 'negative: the tile was turned over, you see its back (red)' : 'positive: the tile was not turned over', Math.abs(D) < 1e-6 ? 'bad' : '');
      },
      eigen(S, t) {
        const { m11: a, m12: b, m21: c, m22: d } = state, B = S.bd.place(R), E = eig2(a, b, c, d), r = 1, th = 2 * Math.PI * (t % 16) / 16, v = [Math.cos(th), Math.sin(th)], w = [a * v[0] + b * v[1], c * v[0] + d * v[1]], ring = Array.from({ length: 121 }, (_, i) => 2 * Math.PI * i / 120), off = Math.abs(Math.atan2(v[0] * w[1] - v[1] * w[0], v[0] * w[0] + v[1] * w[1])), al = Math.min(off, Math.PI - off), hit = al < 0.06 && Math.hypot(...w) > 1e-3;
        S.ring.set(ring.flatMap((q) => B.at(r * Math.cos(q), r * Math.sin(q)))); S.ell.set(ring.flatMap((q) => B.at(a * Math.cos(q) + b * Math.sin(q), c * Math.cos(q) + d * Math.sin(q)))); S.lines.segments(E.complex ? [] : E.vectors.flatMap(([x, y]) => { const s = Math.min(5.6 / Math.max(1e-9, Math.abs(x)), 2.9 / Math.max(1e-9, Math.abs(y))); return [...B.at(-s * x, -s * y, 0.04), ...B.at(s * x, s * y, 0.04)]; })); arrow(S.w, B, ...w, 0.1); arrow(S.v, B, ...v, 0.16); const q0 = Math.atan2(v[1], v[0]), dq = Math.atan2(v[0] * w[1] - v[1] * w[0], v[0] * w[0] + v[1] * w[1]); S.turn.set(Array.from({ length: 30 }, (_, i) => B.at(0.55 * Math.cos(q0 + dq * i / 29), 0.55 * Math.sin(q0 + dq * i / 29), 0.12)).flat());
        k.say('v', 'v', ...B.at(v[0] * 1.25, v[1] * 1.25, 0.2), TWO); const wl = Math.hypot(...w) || 1; k.say('w', hit ? `A v = ${fmt(dq > 1.6 || dq < -1.6 ? -wl : wl, 2)} · v` : 'A v', ...B.at(w[0] * (1 + 0.45 / wl), w[1] * (1 + 0.45 / wl), 0.2), hit ? GOOD : ONE); if (!E.complex) E.vectors.forEach(([x, y], i) => { const s = Math.min(4.6 / Math.max(1e-9, Math.abs(x)), 2.5 / Math.max(1e-9, Math.abs(y))); k.say(`l${i}`, i && Math.abs(E.values[0] - E.values[1]) < 1e-9 ? '' : `stretched × ${fmt(E.values[i])}`, ...B.at(s * x + 0.8, s * y - 0.2, 0.1), '--c-E'); }); else { k.say('l0', ''); k.say('l1', ''); }
        hud.set('a', E.complex ? `no direction is kept: the eigenvalues are complex, ${fmt(E.re)} ± ${fmt(E.im)}j` : `eigenvalues ${fmt(E.values[0])} and ${fmt(E.values[1])}: sum ${fmt(a + d)} = a₁₁ + a₂₂, product ${fmt(det(a, b, c, d))} = determinant`); hud.set('b', hit ? 'now A v lies along v: this is an eigenvector' : `the matrix turns this v by ${fmt(Math.abs(dq) * 180 / Math.PI, 2)}°`, hit ? 'good' : '');
      },
      fit(S, t) {
        const B = S.bd.place(R), P = [1, 2, 3, 4, 5].map((i) => [state[`px${i}`], state[`py${i}`]]), F = fit(P), u = t % 10, z = Math.exp(-0.9 * u), m = F.m + (0 - F.m - 0.35) * z * Math.cos(3.1 * u), q = F.q + (1.6 - F.q) * z * Math.cos(4.3 * u), y = (x) => m * x + q; S.rod.between(B.at(-5.8, clamp(y(-5.8), ...R.y), 0.15), B.at(5.8, clamp(y(5.8), ...R.y), 0.15)); let s = 0;
        P.forEach(([x, py], i) => { const e = py - y(x), h = clamp(y(x), ...R.y), side = Math.min(Math.abs(e), 6); s += e * e; const p = B.at(x, py, 0.15), g = B.at(x, h, 0.15); pk[i].group.visible = true; pk[i].set(p); S.sp[i].object.visible = Math.abs(p[2] - g[2]) > 0.05; if (Math.abs(p[2] - g[2]) > 0.05) S.sp[i].between(p, g); S.sq[i].mold((a, b) => B.at(x + a * side * (x > 3 ? -1 : 1), h + b * (py - h), 0.04)); });
        hud.set('a', `best line: y = ${fmt(F.m)} x ${F.q < 0 ? '−' : '+'} ${fmt(Math.abs(F.q))}, where the springs balance`); hud.set('b', `the red squares add up to ${fmt(s)} now; the least possible is ${fmt(F.sse)}. The line explains ${fmt(100 * F.r2, 3)} % of the spread (R²)`, s < F.sse * 1.02 + 0.01 ? 'good' : '');
      },
    };
    return C.run(draw, { system: 12, det: 10, eigen: 16, fit: 10 }, { reset: () => knobs.forEach((q) => { q.group.visible = false; }) });
  },
};
