// Using calculus as things that happen: two walkers near a hole in the road, a ball on hills, Newton's zig-zag to the
// ground, an area filled with strips, and a vase built from slices.
import * as THREE from 'three';
import { createKit, KITCAMS, clamp, mix, smooth, sway, fmt, samples } from '../../lib/viz/kit.js';
import { LIMITS, SKETCH, d1, d2, zeros, newton, simpson, volume, windowFor } from './model.js';

const F1 = '--c-B', F2 = '--c-I', GOOD = '--c-v', BAD = '--c-north', BALL = '--accent', DIM = '--c-ref';
const AREA = { lin: { label: 'x', f: (x) => x }, sq: { label: 'x²', f: (x) => x * x }, sqrt: { label: '√x', f: (x) => Math.sqrt(Math.max(0, x)) }, sin: { label: 'sin x', f: Math.sin }, cos: { label: 'cos x', f: Math.cos }, const: { label: '0.5', f: () => 0.5 } };
const REV = { lin: { label: 'r = x (cone)', f: (x) => x }, const: { label: 'r = 1 (cylinder)', f: () => 1 }, sqrt: { label: 'r = √x (paraboloid)', f: (x) => Math.sqrt(Math.max(0, x)) }, sphere: { label: 'r = √(1 − (x−1)²) (sphere)', f: (x) => Math.sqrt(Math.max(0, 1 - (x - 1) ** 2)) }, vase: { label: 'r = 0.6 + 0.3 sin 3x (vase)', f: (x) => 0.6 + 0.3 * Math.sin(3 * x) } };
const NF = { sqrt2: { f: (x) => x * x - 2, label: 'x² − 2' }, cosx: { f: (x) => Math.cos(x) - x, label: 'cos x − x' }, cycle: { f: (x) => x ** 3 - 2 * x + 2, label: 'x³ − 2x + 2' } };

export default {
  id: 'calculus-apps', title: 'Using calculus', size: 6, plain: true, cam: 'front', cameras: KITCAMS, duration: 12,
  defaults: { lim: 'removable', eps: 0.5, sk: 'cubic', nx0: 1, nf: 'sqrt2', af: 'lin', ag: 'sq', aa: 0, ab: 1, strips: 20, rf: 'vase', ra: 0, rb: 3, slices: 12 },
  cases: [
    { id: 'limit', label: 'Limits', cam: 'flat', plots: [], idea: 'Two walkers go towards the hole from both sides. If they head for the same height, that height is the limit, even though there is no road at that point.', examples: [
      { id: 'jump', label: 'A jump: left ≠ right', controls: ['lim'], set: { lim: 'jump' } },
      { id: 'inf', label: 'Blows up: infinite limit', controls: ['lim'], set: { lim: 'infinite' } },
      { id: 'sinc', label: 'sin x / x → 1', controls: ['lim'], set: { lim: 'sinc' } },
      { id: 'wild', label: 'sin(1/x): no limit', controls: ['lim'], set: { lim: 'wild' } },
    ] },
    { id: 'sketch', label: 'Curve sketching', cam: 'flat', idea: 'Follow the ball along the curve. Where the slope is zero it is level: on a top, in a valley, or just on a flat step.', plots: ['d1', 'd2'], examples: [
      { id: 'quartic', label: 'x⁴ − 2x²: two minima', controls: ['sk'], set: { sk: 'quartic' } },
      { id: 'flat', label: 'x³: flat but not a turn', controls: ['sk'], set: { sk: 'flat' } },
      { id: 'bump', label: 'x e^(−x²)', controls: ['sk'], set: { sk: 'bump' } },
    ] },
    { id: 'newton', label: "Newton's method", cam: 'flat', plots: [], idea: 'Go up to the curve, slide down its tangent to the ground, and start again from there. Each landing is much closer to the root.', examples: [
      { id: 'far', label: 'Start far away', controls: ['nx0'], set: { nx0: 4 } },
      { id: 'cube', label: 'x³ − 2x + 2: it cycles', controls: ['nx0'], set: { nf: 'cycle', nx0: 0 } },
      { id: 'cos', label: 'cos x = x', controls: ['nx0'], set: { nf: 'cosx', nx0: 1 } },
    ] },
    { id: 'area', label: 'Area between curves', cam: 'flat', idea: 'Fill the space between the two curves with thin strips and add them up: the sum is the area.', plots: ['run'], examples: [
      { id: 'sincos', label: 'sin and cos over [0, π]', controls: ['aa', 'ab'], set: { af: 'sin', ag: 'cos', aa: 0, ab: 3.1416 } },
      { id: 'sqrt', label: '√x and x²', controls: ['af', 'ag'], set: { af: 'sqrt', ag: 'sq', aa: 0, ab: 1 } },
    ] },
    { id: 'revolve', label: 'Solids of revolution', cam: 'iso', plots: [], idea: 'Spin a line around an axis and it draws a solid. Cut the solid into thin discs, add their volumes, and you have its volume.', examples: [
      { id: 'cyl', label: 'Cylinder: πr²h', controls: ['rf'], set: { rf: 'const', ra: 0, rb: 3 } },
      { id: 'sphere', label: 'Sphere: 4/3 πr³', controls: ['rf'], set: { rf: 'sphere', ra: 0, rb: 2 } },
      { id: 'vase', label: 'A cone: ⅓ of the cylinder', controls: ['rf'], set: { rf: 'lin', ra: 0, rb: 2 } },
    ] },
  ],
  controls: [
    { title: 'Road', show: (s) => s.case === 'limit', items: [{ id: 'lim', label: 'Height of the road', type: 'select', options: Object.entries(LIMITS).map(([k, v]) => [k, v.label]) }, { id: 'eps', label: 'Band: height within ±ε', unit: '', min: 0.05, max: 1, step: 0.05, show: (s) => s.lim !== 'infinite' }] },
    { title: 'Hills', show: (s) => s.case === 'sketch', items: [{ id: 'sk', label: 'f(x)', type: 'select', options: Object.entries(SKETCH).map(([k, v]) => [k, v.label]) }] },
    { title: 'Newton', show: (s) => s.case === 'newton', items: [
      { id: 'nx0', label: 'Starting guess x₀', unit: '', min: -4, max: 4, step: 0.01 }, { id: 'nf', label: 'Solve', type: 'select', options: [['sqrt2', 'x² = 2'], ['cosx', 'cos x = x'], ['cycle', 'x³ − 2x + 2 = 0']] },
    ] },
    { title: 'Strips', show: (s) => s.case === 'area', items: [{ id: 'strips', label: 'How many', unit: '', min: 4, max: 80, step: 1 }] },
    { title: 'Curves', show: (s) => s.case === 'area', items: [
      { id: 'af', label: 'f', type: 'select', options: Object.entries(AREA).map(([k, v]) => [k, v.label]) }, { id: 'ag', label: 'g', type: 'select', options: Object.entries(AREA).map(([k, v]) => [k, v.label]) },
      { id: 'aa', label: 'From a', unit: '', min: -3, max: 3, step: 0.01 }, { id: 'ab', label: 'To b', unit: '', min: -3, max: 4, step: 0.01 },
    ] },
    { title: 'Solid', show: (s) => s.case === 'revolve', items: [
      { id: 'rf', label: 'Radius r(x)', type: 'select', options: Object.entries(REV).map(([k, v]) => [k, v.label]) }, { id: 'slices', label: 'Slices', unit: '', min: 3, max: 40, step: 1 }, { id: 'ra', label: 'From x', unit: '', min: 0, max: 2, step: 0.01 }, { id: 'rb', label: 'To x', unit: '', min: 0.5, max: 3, step: 0.01 },
    ] },
  ],
  plots: ['d1', 'd2', 'run'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots, cssVar } = ctx, Z = -2.4, k = createKit(ctx, { floor: Z }), C = k.cases(), memo = {}, once = (id, key, f) => (memo[id]?.key === key ? memo[id].v : (memo[id] = { key, v: f() }).v);
    const road = (g, color = F1) => k.sheet({ parent: g, nu: 300, nv: 1, color });
    C.on('limit', (g) => ({ L: road(g), R: road(g), band: k.box({ parent: g, color: GOOD, opacity: 0.12 }), win: k.box({ parent: g, color: BALL, opacity: 0.1 }), wl: k.ball({ parent: g, r: 0.17, color: F2, shadow: 0 }), wr: k.ball({ parent: g, r: 0.17, color: BALL, shadow: 0 }), pl: k.curve({ parent: g, max: 2, width: 1.6, color: DIM, dashed: true }), hl: k.curve({ parent: g, max: 1, width: 2, color: F2, dashed: true }), hr: k.curve({ parent: g, max: 1, width: 2, color: BALL, dashed: true }) }));
    C.on('sketch', (g) => ({ road: Array.from({ length: 6 }, () => road(g, GOOD)), ball: k.ball({ parent: g, r: 0.2, color: BALL, shadow: 0 }), plank: k.rod({ parent: g, r: 0.045, color: '--ink' }), marks: k.pins({ parent: g, n: 12, color: '--c-E', r: 0.1 }), cup: k.curve({ parent: g, max: 40, width: 3, color: F2 }) }));
    C.on('newton', (g) => ({ ground: k.block({ parent: g, size: [11.4, 0.9, 0.06], color: '--c-south' }), f: k.curve({ parent: g, max: 700, width: 4, color: F1 }), tan: k.curve({ parent: g, max: 1, width: 2.4, color: F2 }), up: k.curve({ parent: g, max: 1, width: 2, color: DIM, dashed: true }), me: k.ball({ parent: g, r: 0.2, color: BALL, shadow: 0 }), root: k.ball({ parent: g, r: 0.12, color: GOOD, shadow: 0 }), old: k.ball({ parent: g, r: 0.1, color: F2, shadow: 0 }) }));
    C.on('area', (g) => ({ f: k.curve({ parent: g, max: 700, width: 3.4, color: F1 }), g: k.curve({ parent: g, max: 700, width: 3.4, color: F2 }), bars: k.bars({ parent: g, n: 80, depth: 0.7 }) }));
    C.on('revolve', (g) => ({ skin: k.sheet({ parent: g, nu: 72, nv: 60, color: F1, opacity: 0.22 }), prof: k.curve({ parent: g, max: 130, width: 4, color: F2 }), ax: k.curve({ parent: g, max: 1, width: 1.6, color: '--ink-dim', dashed: true }), d: Array.from({ length: 40 }, () => k.solid(new THREE.CylinderGeometry(1, 1, 1, 56).rotateX(Math.PI / 2), { parent: g, color: F1 })), r: k.curve({ parent: g, max: 1, width: 3, color: BALL }) }));
    // a strip of road seen from the front: height H(x) for x in [a, b]
    // the curve as a thick band in the plane of the drawing
    const lay = (S, a, b, X, H, w = 0.09) => S.mold((u, v) => { const x = mix(a, b, u), e = (b - a) * 1e-4, dx = X(x + e) - X(x), dz = H(x + e) - H(x), L = Math.hypot(dx, dz) || 1, q = (v - 0.5) * w; return [X(x) - q * dz / L, 0, H(x) + q * dx / L]; });

    const draw = {
      limit(S, t) {
        const M = LIMITS[state.lim], a = M.a, tall = state.lim === 'removable' || state.lim === 'infinite', lo = tall ? -0.5 : -1.5, hi = tall ? 4.2 : 1.5, H = (v) => -1.9 + 4.5 * (clamp(v, lo, hi) - lo) / (hi - lo), X = (x) => 2.65 * (x - a), e = 1e-3, gap = state.lim === 'infinite' ? hi ** -0.5 : 0.012;
        lay(S.L, a - 2, a - gap, X, (x) => H(M.f(x))); lay(S.R, a + gap, a + 2, X, (x) => H(M.f(x))); const u = sway(t / 12, 0.05, 0.42), d = 1.7 * (e / 1.7) ** u, xl = a - d, xr = a + d, fl = M.f(xl), fr = M.f(xr);
        S.wl.set(X(xl), -0.1, H(fl) + 0.2); S.wr.set(X(xr), -0.1, H(fr) + 0.2); C.axis(0).set(-5.5, 5.5, -0.5, H(lo) - 0.12, [[X(a - 1), fmt(a - 1)], [0, `a = ${a}`], [X(a + 1), fmt(a + 1)]], 'x'); S.pl.segments([X(xl), -0.45, H(fl), X(xl), -0.45, H(lo) - 0.12, X(xr), -0.45, H(fr), X(xr), -0.45, H(lo) - 0.12]);
        S.hl.segments([X(xl), -0.45, H(fl), -5.5, -0.45, H(fl)]); S.hr.segments([X(xr), -0.45, H(fr), 5.5, -0.45, H(fr)]); k.say('hl', fmt(fl, 5), -5.9, -0.45, H(fl), F2); k.say('hr', fmt(fr, 5), 5.95, -0.45, H(fr), BALL);
        const inf = state.lim === 'infinite', L = M.L ?? (state.lim === 'jump' ? 1 : 0), w = inf ? null : windowFor(M.f, a, L, state.eps); S.band.show(!inf); S.win.show(!!w); if (!inf) { S.band.set(-5.3, 5.3, -0.45, 0.45, H(L - state.eps), H(L + state.eps)); k.say('e', `band ${fmt(L)} ± ${fmt(state.eps)}`, -4.6, -0.45, H(L + state.eps) + 0.2, GOOD); } else k.say('e', ''); if (w) { S.win.set(X(a - w), X(a + w), -0.5, 0.5, H(lo), H(hi)); k.say('d', `inside ±${fmt(w, 2)} the road stays in the band`, 0, -0.5, H(hi) + 0.22, BALL); } else k.say('d', inf ? 'the road goes up without end' : 'no window works: near a the road always leaves the band', 0, -0.5, H(hi) + (inf ? 0.75 : 0.4), BAD);
        hud.set('a', `${fmt(d, 2)} away from the hole: left ${fmt(fl, 5)}, right ${fmt(fr, 5)}`); hud.set('b', { removable: `both head for ${fmt(L)}: the limit is ${fmt(L)}`, jump: 'left heads for −1, right for +1: no limit', infinite: 'both grow without bound: the limit is +∞', oscillating: 'the height never settles: no limit' }[M.kind], M.kind === 'removable' ? 'good' : 'bad');
      },
      sketch(S, t) {
        const f = SKETCH[state.sk].f, D = once('s', state.sk, () => { const xs = samples(-2.2, 2.2, 441), y = xs.map(f), use = xs.filter((x, i) => Math.abs(y[i]) < 4), m = Math.max(...use.map((x) => Math.abs(f(x)))); return { xs, m, W: use.at(-1), crit: zeros((x) => d1(f, x), -2.2, 2.2), inf: zeros((x) => d2(f, x), -2.2, 2.2) }; }), sx = 5.2 / D.W, sz = 1.7 / D.m, X = (x) => sx * x, H = (v) => 0.1 + sz * v, u = smooth(1 - Math.abs(1 - 2 * ((t / 16) % 1)));
        const x = mix(-D.W, D.W, u), s = d1(f, x), c = d2(f, x); const ends = [-D.W, ...D.crit, D.W]; S.road.forEach((r, i) => { const on = i + 1 < ends.length; r.show(on); if (on) lay(r.color(d1(f, (ends[i] + ends[i + 1]) / 2) >= 0 ? GOOD : BAD), ends[i], ends[i + 1], X, (q) => H(f(q))); }); const nx = -s * sz, nz = sx, nl = Math.hypot(nx, nz), px = X(x) + 0.2 * nx / nl, pz = H(f(x)) + 0.2 * nz / nl; S.ball.set(px, -0.15, pz); const tx = sx / nl, tz = s * sz / nl; S.plank.between([X(x) - 1.1 * tx, -0.5, H(f(x)) - 1.1 * tz], [X(x) + 1.1 * tx, -0.5, H(f(x)) + 1.1 * tz]);
        const kind = (q) => { const r = Math.sign(d1(f, q + 0.05)), l = Math.sign(d1(f, q - 0.05)); return l === r ? 'flat step' : l > 0 ? 'top' : 'valley'; }; let n = 0; for (const q of D.crit) { S.marks.set(n, X(q), Z, H(f(q)), { y: -0.5 }); k.say(`m${n++}`, `${kind(q)} at ${fmt(q, 3)}`, X(q), -0.5, H(f(q)) + (kind(q) === 'valley' ? -0.45 : 0.62), '--c-E'); } D.inf.forEach((q) => { if (D.crit.some((r) => Math.abs(r - q) < 1e-2)) return; S.marks.set(n, X(q), Z, H(f(q)), { y: -0.5, color: F2 }); k.say(`m${n++}`, 'bend changes', X(q), -0.5, Z + 0.25, F2); }); S.marks.done(n); for (let i = n; i < 12; i++) k.say(`m${i}`, '');
        const b = clamp(c / (Math.abs(c) + 1), -1, 1) * 0.5; S.cup.set(samples(-1, 1, 30).flatMap((v) => [px + 0.6 * v, -0.2, 2.75 + b * (v * v - 0.5)])); const q = D.xs.filter((v) => Math.abs(v) <= D.W); plots.d1.draw({ xlim: [-D.W, D.W], cursor: x, series: [{ x: q, y: q.map((v) => d1(f, v)), color: GOOD, label: "slope f′ vs x" }, { x: [-D.W, D.W], y: [0, 0], color: DIM }], markers: [...D.crit.map((v) => ({ x: v, y: 0, color: '--c-E', r: 4 })), { x, y: s, color: BALL, r: 4 }] }); plots.d2.draw({ xlim: [-D.W, D.W], cursor: x, series: [{ x: q, y: q.map((v) => d2(f, v)), color: F2, label: "bend f″ vs x" }, { x: [-D.W, D.W], y: [0, 0], color: DIM }], markers: [{ x, y: c, color: BALL, r: 4 }] });
        hud.set('a', `at x = ${fmt(x, 2)}: slope f′ = ${fmt(s, 2)}, ${Math.abs(s) < 0.15 ? 'level' : s > 0 ? 'going up' : 'going down'}`, Math.abs(s) < 0.15 ? 'good' : ''); hud.set('b', `f″ = ${fmt(c, 2)}: it bends ${Math.abs(c) < 0.15 ? 'neither way' : c > 0 ? 'up, like a cup' : 'down, like a cap'}`);
      },
      newton(S, t) {
        const N = NF[state.nf], f = N.f, D = once('n', `${state.nf},${state.nx0}`, () => { const all = newton(f, state.nx0, 60), last = all.at(-1), ok = Math.abs(f(last)) < 1e-9 && all.length > 2; const xs = all.slice(0, 6), c = ok ? last : 0.5; let m = xs.length - 1; if (ok) while (m > 1 && Math.abs(xs[m - 1] - c) < 1e-6) m--; const V = Array.from({ length: Math.max(1, m) }, (_, i) => { const w = 1.25 * Math.max(Math.abs(xs[i] - c), Math.abs((xs[i + 1] ?? xs[i]) - c), 1e-9), y = Math.abs(f(xs[i])); return { w: ok ? w : Math.max(2, w), y: Math.max(y, 1e-12) }; }); return { xs, c, ok, V, m: Math.max(1, m) }; });
        const T = 18 / D.m, i = Math.min(D.m - 1, Math.floor((t % 18) / T)), u = ((t % 18) - i * T) / T, n = Math.min(i + 1, D.m - 1), z = smooth((u - 0.72) / 0.26), w = Math.exp(mix(Math.log(D.V[i].w), Math.log(D.V[n].w), z)), yy = Math.exp(mix(Math.log(D.V[i].y), Math.log(D.V[n].y), z)), Zg = -0.75, sx = 5 / w, sz = 2.6 / yy, X = (x) => sx * (x - D.c), H = (v) => Zg + sz * v, x0 = D.xs[i], x1 = D.xs[i + 1] ?? x0, y0 = f(x0); S.ground.set(0, 0, Zg - 0.04);
        const seg = []; let p = null; for (let j = 0; j <= 400; j++) { const x = D.c + w * 1.1 * (j / 200 - 1), q = [X(x), 0, H(f(x))]; if (p && Math.max(p[2], q[2]) < 3.1 && Math.min(p[2], q[2]) > Z - 0.1) seg.push(...p, ...q); p = q; } S.f.segments(seg); const up = smooth((u - 0.06) / 0.24), sl = smooth((u - 0.38) / 0.3), mx = mix(x0, x1, sl), my = u < 0.36 ? up * y0 : y0 * (1 - sl); S.me.set(X(mx), -0.2, H(my)); S.old.set(X(x0), -0.2, Zg).show(z < 0.6); S.up.segments([X(x0), -0.1, Zg, X(x0), -0.1, H(up * y0)]); S.tan.segments(u > 0.34 ? [X(x0), -0.1, H(y0), X(mix(x0, x1, sl)), -0.1, H(y0 * (1 - sl))] : []); if (D.ok) S.root.set(X(D.c), -0.45, Zg); else S.root.show(false);
        k.say('r', D.ok ? 'root' : '', 0, -0.45, Zg - 0.4, GOOD); k.say('me', u > 0.7 ? `x${'₀₁₂₃₄₅₆'[i + 1]} = ${fmt(x1, 7)}` : `x${'₀₁₂₃₄₅₆'[i]} = ${fmt(x0, 7)}`, X(u > 0.7 ? x1 : x0) + (y0 < 0 && u <= 0.7 ? -0.75 : 0), -0.2, u > 0.7 ? Zg + 0.5 : Zg - 0.4, BALL); k.say('w', `this view is ${fmt(2 * w, 2)} wide${w < D.V[0].w * 0.7 ? `: ${fmt(D.V[0].w / w, 2)} × closer` : ''}`, -3.6, 0, 3); k.say('t', u > 0.4 && u < 0.72 ? 'down the tangent' : '', X((x0 + mx) / 2) + 0.9, -0.1, H(y0 * (1 - sl / 2)) + 0.25, F2); k.say('f', N.label, 4.6, 0, Math.min(2.8, Math.max(Z + 0.3, H(f(D.c + w * 0.92)) + 0.3)), F1);
        hud.set('a', `next guess = x − f(x)/f′(x) = ${fmt(x0, 5)} − (${fmt(y0, 3)})/(${fmt(d1(f, x0), 3)}) = ${fmt(x1, 8)}`); hud.set('b', D.ok ? `${fmt(Math.abs(x1 - D.c), 2)} away from the root ${fmt(D.c, 9)}` : state.nf === 'cycle' ? 'it goes back and forth and never arrives: choose another start' : 'the tangent is flat here: no landing point', D.ok ? 'good' : 'bad');
      },
      area(S, t) {
        const f = AREA[state.af].f, g = AREA[state.ag].f, a = Math.min(state.aa, state.ab), b = Math.max(state.aa, state.ab, a + 0.05), pad = 0.25 * (b - a), x0 = a - pad, x1 = b + pad, vs = samples(x0, x1, 200).flatMap((x) => [f(x), g(x)]), lo = Math.min(0, ...vs), hi = Math.max(...vs, 0.1), sx = 10 / (x1 - x0), X = (x) => -5 + sx * (x - x0), H = (v) => -1.9 + 4.4 * (v - lo) / (hi - lo), xs = samples(x0, x1, 500), n = state.strips, w = (b - a) / n, at = clamp((t % 14) / 10) * n;
        S.f.set(xs.flatMap((x) => [X(x), -0.36, H(f(x))])); S.g.set(xs.flatMap((x) => [X(x), -0.36, H(g(x))])); C.axis(0).set(-5.2, 5.4, -0.36, H(0), [[X(a), `a = ${fmt(a)}`], [X(b), `b = ${fmt(b)}`]], 'x'); const G = cssVar(GOOD), B = cssVar(BAD); let s = 0, sg = 0, last = 0; for (let i = 0; i < n; i++) { const q = a + (i + 0.5) * w, h = f(q) - g(q), on = clamp(at - i), drop = (1 - smooth(on)) * 1.2; if (on > 0) { s += on * Math.abs(h) * w; sg += on * h * w; last = i; } S.bars.set(i, X(q), 0, w * sx * 0.86, on > 0 ? Math.abs(H(h) - H(0)) : 0, h >= 0 ? G : B, H(Math.min(f(q), g(q))) + drop); } S.bars.done(Math.min(n, Math.ceil(at)));
        const q = a + (last + 0.5) * w, cr = zeros((x) => f(x) - g(x), a + 1e-6, b - 1e-6); k.say('s', at < n ? `${fmt(Math.abs(f(q) - g(q)), 2)} high × ${fmt(w, 2)} wide` : '', X(q), -0.36, H(Math.max(f(q), g(q))) + 1.0); k.say('f', `f = ${AREA[state.af].label}`, 5.3, -0.36, H(f(x1)) + 0.1, F1); k.say('g', `g = ${AREA[state.ag].label}`, 5.3, -0.36, H(g(x1)) + (Math.abs(H(f(x1)) - H(g(x1))) < 0.35 ? 0.45 : 0.1), F2);
        const A = once('a', [state.af, state.ag, a, b].join(), () => simpson((x) => Math.abs(f(x) - g(x)), a, b, 2000)), net = simpson((x) => f(x) - g(x), a, b); hud.set('a', `strips so far: ${fmt(s, 4)}; exact area ∫|f − g| dx = ${fmt(A, 4)}`, at >= n ? 'good' : ''); hud.set('b', cr.length ? `they cross at ${cr.map((x) => fmt(x)).join(', ')}: red strips have g on top. Without splitting there you would get ${fmt(net)}` : 'no crossing inside: one integral, top minus bottom, is enough');
        const rx = samples(a, b, 200); let c = 0; plots.run.draw({ xlim: [a, b], cursor: a + at * w, series: [{ x: rx, y: rx.map((x) => (c += Math.abs(f(x) - g(x)) * (b - a) / 200)), color: GOOD, label: 'area so far vs x' }] });
      },
      revolve(S, t) {
        const R = REV[state.rf].f, a = Math.min(state.ra, state.rb), b = Math.max(state.ra, state.rb, a + 0.1), s = Math.min(4.2 / (b - a), 2.6 / Math.max(...samples(a, b, 60).map(R), 0.1)), H = (x) => Z + 0.02 + s * (x - a), u = (t % 16) / 16, turn = 2 * Math.PI * smooth(u / 0.32), n = state.slices, h = (b - a) / n, at = clamp((u - 0.38) / 0.45) * n;
        S.skin.fade(u < 0.34 ? 0.45 : 0.16).mold((p, q) => { const x = mix(a, b, q), an = -Math.PI / 2 + 1.0 + turn * p; return [s * R(x) * Math.cos(an), s * R(x) * Math.sin(an), H(x)]; }); const an = -Math.PI / 2 + 1.0 + turn; S.prof.set(samples(a, b, 120).flatMap((x) => [s * R(x) * Math.cos(an), s * R(x) * Math.sin(an), H(x)])); S.ax.segments([0, 0, Z, 0, 0, H(b) + 0.6]); let V = 0, r = 0, zt = Z;
        S.d.forEach((d, i) => { const on = i < n ? clamp(at - i) : 0; d.show(on > 0); if (on > 0) { const x = a + (i + 0.5) * h; r = R(x); V += Math.PI * r * r * h * on; zt = H(x); d.set(0, 0, zt + (1 - smooth(on)) * 1.2); d.mesh.scale.set(Math.max(1e-3, s * r), Math.max(1e-3, s * r), s * h * 0.94); d.color(on < 1 ? BALL : F1); } }); S.r.segments(at > 0 && at < n ? [0, 0, zt + s * h * 0.5 + 0.02, s * r * Math.cos(-1.2), s * r * Math.sin(-1.2), zt + s * h * 0.5 + 0.02] : []); k.say('r', at > 0 && at < n ? `disc: π · ${fmt(r, 2)}² · ${fmt(h, 2)}` : u < 0.34 ? `${REV[state.rf].label}, turning` : '', s * Math.max(r, 1) + 1.5, 0, at > 0 ? zt : 0.6, BALL); k.say('x', 'x', 0.2, 0, H(b) + 0.6);
        const ex = volume(R, a, b); hud.set('a', `discs so far: ${fmt(V, 4)}; exact volume π ∫ r² dx = ${fmt(ex, 4)}`, at >= n ? 'good' : ''); hud.set('b', at >= n ? `${n} discs miss it by ${fmt(100 * Math.abs(V - ex) / ex, 2)} %: with more, thinner discs the error disappears` : 'each disc: area π r², thickness dx');
      },
    };
    return C.run(draw, { limit: 12, sketch: 16, newton: 18, area: 14, revolve: 16 });
  },
};
