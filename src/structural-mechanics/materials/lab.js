// Materials: a bar pulled until it breaks, in step with its curve; a small square turning inside a loaded plate beside
// Mohr's circle; three columns under the same growing weight, which give way one after the other.
import { createKit, KITCAMS, clamp, mix, smooth, sway, fmt, samples } from '../../lib/viz/kit.js';
import { createBoard } from '../../maths/scene.js';
import { createBar, createSkin, round, shade, PULL, PUSH, GOOD } from '../scene.js';
import { MATERIALS, stress, permanentSet, rotate, principal, ENDS, eulerLoad, mode, lambdaC, sigmaCr, amplification } from './model.js';

const MPa = 1e6, deg = Math.PI / 180, E = 200e9, SY = 250e6, LOAD = '--c-I', SHEAR = '--c-F', DIM = '--c-ref', MOPT = Object.entries(MATERIALS).map(([k, v]) => [k, v.label]);

// the test as a list of [time, strain, unloading?]: the elastic part is slowed down, then steady pulling to the break
function plan(m, es) {
  const ey = m.brittle ? m.ef : m.sy / m.E, un = es > ey && es < m.ef;
  if (m.brittle) return [[0, 0], [6, m.ef]];
  if (!un) return [[0, 0], [2, ey], [9, m.ef]];
  return [[0, 0], [1.6, ey], [3.6, es], [4.8, es - stress(m, es) / m.E, 1], [6, es, 1], [9.2, m.ef]];
}
function pull(m, es, t) {
  const p = plan(m, es), end = p.at(-1)[0]; if (t >= end) return { e: m.ef, s: 0, broke: true, end };
  const i = p.findIndex((q) => q[0] > t), [t0, e0] = p[i - 1], [t1, e1, el] = p[i], e = mix(e0, e1, (t - t0) / (t1 - t0));
  return { e, s: el ? Math.max(0, stress(m, es) - m.E * (es - e)) : stress(m, e), el: !!el, back: el && e1 < e0, end };
}

export default {
  id: 'materials', title: 'Strength of materials', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: 12,
  defaults: { mat: 'steel', es: 0, sx: 80, sy: -20, txy: 30, th: 30, L: 3, d: 0.05 },
  cases: [
    { id: 'tensile', label: 'Tensile test', idea: 'Pull a bar until it breaks. First it springs back like rubber, then it gives way and keeps the stretch, then it gets a thin neck and snaps there.', plots: ['start'], examples: [
      { id: 'alu', label: 'Aluminium: stronger at first, breaks sooner', controls: ['mat'], set: { mat: 'aluminium' } },
      { id: 'brittle', label: 'Cast iron: brittle, no warning', controls: ['mat'], set: { mat: 'iron' } },
      { id: 'unload', label: 'Unload at 5 %: a permanent stretch', controls: ['es'], set: { es: 0.05 } },
    ] },
    { id: 'mohr', label: 'Mohr’s circle', idea: 'The same loaded plate, looked at through a small square that turns. The forces on its sides change with the angle: its point runs round a circle, twice as fast as the square turns.', plots: ['turn'], examples: [
      { id: 'principal', label: 'Principal angle: no shear', controls: ['th'], set: { th: 15.5 } },
      { id: 'maxshear', label: '45° further: maximum shear', controls: ['th'], set: { th: 60.5 } },
      { id: 'pure', label: 'Pure shear = tension and compression at 45°', controls: ['th'], set: { sx: 0, sy: 0, txy: 50, th: 45 } },
    ] },
    { id: 'buckling', label: 'Buckling', cam: 'front', idea: 'A slender column is not crushed: at a certain weight it suddenly bows sideways. The same bar carries sixteen times more when both ends are clamped than when its top is free.', plots: ['len'], examples: [
      { id: 'long', label: 'Twice as long: a quarter of the load', controls: ['L'], set: { L: 6 } },
      { id: 'stocky', label: 'Short and stocky: it yields first', controls: ['L'], set: { L: 0.9 } },
    ] },
  ],
  controls: [
    { title: 'Specimen', show: (s) => s.case === 'tensile', items: [{ id: 'mat', label: 'Material', type: 'select', options: MOPT }, { id: 'es', label: 'Unload at strain (0 = never)', unit: '%', k: 100, min: 0, max: 0.3, step: 0.005 }] },
    { title: 'Square', show: (s) => s.case === 'mohr', items: [{ id: 'th', label: 'Turn the square to θ', unit: '°', min: 0, max: 180, step: 0.5 }] },
    { title: 'Stress in the plate', show: (s) => s.case === 'mohr', items: [{ id: 'sx', label: 'σx', unit: 'MPa', min: -100, max: 100, step: 1 }, { id: 'sy', label: 'σy', unit: 'MPa', min: -100, max: 100, step: 1 }, { id: 'txy', label: 'τxy', unit: 'MPa', min: -60, max: 60, step: 1 }] },
    { title: 'Steel columns, solid round bar', show: (s) => s.case === 'buckling', items: [{ id: 'L', label: 'Length L', unit: 'm', min: 0.5, max: 6, step: 0.05 }, { id: 'd', label: 'Diameter d', unit: 'mm', k: 1e3, min: 0.02, max: 0.1, step: 0.001 }] },
  ],
  plots: ['start', 'turn', 'len'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.4 }), C = k.cases(), curve = (g, color, width = 3, max = 420) => k.curve({ parent: g, max, width, color }), ball = (g, color, r = 0.1) => k.ball({ parent: g, r, color, shadow: 0 });
    C.on('tensile', (g) => ({ half: [0, 1].map(() => createBar(k, { parent: g, n: 60, points: 41 })), grip: [0, 1].map(() => k.block({ parent: g, size: [1.5, 1, 0.55], color: '--c-south', metal: 0.4 })), post: [0, 1].map(() => k.rod({ parent: g, r: 0.07, color: '--c-south' })), base: k.block({ parent: g, size: [3.4, 1.2, 0.2], color: '--c-south' }), F: k.vector(LOAD, 0.06, g), was: curve(g, DIM, 1.4, 4), bd: createBoard(k, { parent: g, id: 'st' }), others: [0, 1, 2].map(() => curve(g, DIM, 1.2, 800)), line: curve(g, LOAD, 3.4, 800), now: ball(g, '--accent') }));
    C.on('mohr', (g) => ({ plate: createSkin(k, { parent: g, nu: 1, nv: 1 }), sq: k.solid(new ctx.THREE.BoxGeometry(1, 0.2, 1), { parent: g, color: '--ink-dim' }), out: Array.from({ length: 8 }, () => k.vector(DIM, 0.03, g)), n: Array.from({ length: 4 }, () => k.vector(PULL, 0.045, g)), s: Array.from({ length: 4 }, () => k.vector(SHEAR, 0.035, g)), bd: createBoard(k, { parent: g, id: 'mo' }), ring: curve(g, DIM, 3, 162), dia: curve(g, LOAD, 2, 4), start: curve(g, DIM, 1.4, 4), arc: curve(g, '--accent', 2, 80), arc2: curve(g, '--accent', 2, 80), p: [ball(g, '--accent', 0.13), ball(g, LOAD, 0.1), ball(g, GOOD, 0.09), ball(g, GOOD, 0.09)] }));
    C.on('buckling', (g) => ({ col: Object.keys(ENDS).map(() => ({ bar: createBar(k, { parent: g, n: 60, points: 25 }), wt: k.block({ parent: g, color: LOAD, metal: 0.3 }), foot: k.block({ parent: g, size: [0.9, 0.9, 0.22], color: '--c-south' }), hinge: [0, 1].map(() => ball(g, '--c-south', 0.13)), cap: k.block({ parent: g, size: [0.8, 0.8, 0.16], color: '--c-south' }), rail: [0, 1].map(() => k.rod({ parent: g, r: 0.03, color: DIM })), bow: curve(g, DIM, 1.2, 4) })) }));

    const draw = {
      tensile(S, t) {
        const m = MATERIALS[state.mat], P = pull(m, state.es, t), { e, s, broke } = P, X = -3.9, L0 = 2.6, z0 = -1.55, len = L0 * (1 + e), neck = e > m.eu ? (e - m.eu) / (m.ef - m.eu) : 0, ey = m.sy / m.E, jump = broke ? 0.22 : 0;
        // thick shoulders, a thinner middle; volume is kept, so a longer bar is a thinner bar
        const rad = (u) => { const q = Math.abs(u - 0.5) * 2, sh = smooth((q - 0.72) / 0.18), thin = 0.24 / Math.sqrt(1 + e) * (1 - 0.42 * neck * Math.exp(-(((u - 0.5) / 0.075) ** 2))); return mix(thin, 0.42, sh); };
        [0, 1].forEach((i) => S.half[i].set(round(1, 41), (v, a, b) => { const u = (i + v) / 2, r = rad(u), rough = broke && (i ? v === 0 : v === 1) ? 0.05 * a : 0; return [X + r * a, r * b, z0 + u * len + rough + i * jump]; }, (v) => { const r = rad((i + v) / 2); return broke ? 0 : clamp(s / m.su * Math.min(1.6, (0.24 / r) ** 2)) ** 0.8; }));
        S.base.set(X, 0, -2.3); S.grip[0].set(X, 0, z0 - 0.27); S.grip[1].set(X, 0, z0 + len + jump + 0.27); [-1, 1].forEach((d, i) => S.post[i].between([X + d * 1.15, 0.4, -2.3], [X + d * 1.15, 0.4, 3])); S.was.segments([X - 1.05, -0.6, z0 + L0, X + 1.05, -0.6, z0 + L0]); const top = z0 + len + jump + 0.55; S.F.set([X, 0, top], [0, 0, 1], broke ? 0 : 0.15 + 0.85 * s / 420e6);
        k.say('l0', 'first length', X - 1.75, 0, z0 + L0, ''); const text = broke ? 'it snaps' : P.back ? 'let go: it shrinks a little' : P.el ? 'pulled again: a spring again' : e <= ey ? 'like a spring' : e <= m.eu ? 'it gives way: the stretch stays' : 'a neck forms'; k.say('st', text, X, 0, top + 1.25, broke ? PULL : '');
        // the curve, drawn in step
        S.bd.place({ x: [0, 0.46], y: [0, 450], at: [-1, 5.8, -1.9, 2.6] }, { titles: ['strain', 'stress (MPa)'] }); let j = 0; for (const [id, M] of Object.entries(MATERIALS)) if (id !== state.mat) S.others[j++].segments(S.bd.path(samples(0, M.ef, 200).map((v) => [v, stress(M, v) / MPa]), 0.03));
        const n = Math.round(clamp(t / P.end) * 360), pts = []; for (let i = 0; i <= n; i++) { const q = pull(m, state.es, Math.min(P.end - 1e-6, t) * i / Math.max(1, n)); pts.push([q.e, q.s / MPa]); } S.line.segments(S.bd.path(pts, 0.08)); const last = pts.at(-1); S.now.set(...S.bd.at(...last, 0.2)).glow(0.3); S.now.color(broke ? PULL : '--accent');
        Object.entries(MATERIALS).forEach(([id, M]) => { const p = S.bd.at(M.ef, (Number.isFinite(stress(M, M.ef)) ? stress(M, M.ef) : M.su) / MPa, 0.1); k.say(`m${id}`, M.label.split(' ').at(id === 'aluminium' ? 0 : -1).replace(/^./, (c) => c.toUpperCase()), p[0] + (id === 'iron' ? 0.5 : 0.1), p[1], p[2] + (id === 'iron' ? -0.3 : 0.24), id === state.mat ? LOAD : ''); });
        const ez = 4 * m.sy / m.E, zs = samples(0, Math.min(ez, m.ef), 80); plots.start.draw({ xlim: [0, ez * 100], ylim: [0, m.su / MPa * 1.1], cursor: Math.min(e, ez) * 100, series: [{ x: zs.map((v) => v * 100), y: zs.map((v) => stress(m, v) / MPa), color: LOAD, label: 'the very start of the test: stress (MPa) vs strain (%)' }, ...(m.brittle ? [] : [{ x: [0.2, 0.2 + m.su / m.E * 100], y: [0, m.su / MPa], color: DIM, dash: [5, 4], label: 'a permanent stretch of 0.2 %: the yield point' }])] });
        const set = state.es > ey && state.es < m.ef ? permanentSet(m, state.es) : 0; hud.set('a', broke ? `Broken after stretching ${fmt(100 * m.ef)} %. ${m.brittle ? 'No warning at all' : `It gave plenty of warning`}` : `Stretch ${fmt(100 * e)} %, stress ${fmt(s / MPa)} MPa`, broke ? 'bad' : e <= ey || P.el ? 'good' : '');
        hud.set('b', set ? `Let go at ${fmt(100 * state.es)} %: ${fmt(100 * (state.es - set), 2)} % springs back, ${fmt(100 * set)} % stays for ever` : m.brittle ? `It breaks at ${fmt(stress(m, m.ef) / MPa)} MPa without giving way first. Stretch too small to see.` : `It gives way at ${fmt(m.sy / MPa)} MPa, after a stretch of ${fmt(m.sy / MPa)} / ${fmt(m.E / MPa, 6)} = ${fmt(100 * ey)} %: too small to see. This part is slowed down.`);
      },
      mohr(S, t) {
        const { sx, sy, txy } = state, th = state.th * deg * sway(t / 12, 0.05, 0.3), r = rotate(sx, sy, txy, th), Q = principal(sx, sy, txy), lim = Math.max(20, Math.abs(Q.c) + Q.R) * 1.15, X = -3.6, Z = 0.3, W = 1.75, h = 0.62, sc = 0.75 / Math.max(20, Q.R + Math.abs(Q.c)), big = 1.05 / Math.max(20, Q.R + Math.abs(Q.c));
        S.plate.mold((i, j) => [X + (i ? W : -W), 0.3, Z + (j ? W : -W), 0]); S.plate.fade(0.35); S.sq.set(X, 0, Z); S.sq.mesh.scale.set(2 * h, 1, 2 * h); S.sq.mesh.rotation.y = -th;
        // forces on the sides of the plate (grey) and on the sides of the square (coloured)
        const force = (vn, vs, w, a, sN, sS, scale, y) => [[1, 0, sN[0]], [0, 1, sN[1]], [-1, 0, sN[0]], [0, -1, sN[1]]].forEach(([nx, nz, q], i) => {
          const c = Math.cos(a), s = Math.sin(a), R = (x, z) => [X + x * c - z * s, y, Z + x * s + z * c], D = (x, z) => [x * c - z * s, 0, x * s + z * c], L = Math.abs(q) * scale, g = 0.06;
          const f = q >= 0 ? w + g : w + g + L; vn[i].set(R(nx * f, nz * f), q >= 0 ? D(nx, nz) : D(-nx, -nz), L > 0.02 ? L : 0); if (y < 0) vn[i].material.color.set(k.css(q >= 0 ? PULL : PUSH));
          const tl = Math.abs(sS) * scale, sg = Math.sign(sS) || 1, tx = Math.abs(nz) * Math.sign(nz) * sg, tz = Math.abs(nx) * Math.sign(nx) * sg; vs[i].set(R(nx * (w + g / 2) - tx * tl / 2, nz * (w + g / 2) - tz * tl / 2), D(tx, tz), tl > 0.02 ? tl : 0);
        });
        force(S.out.slice(0, 4), S.out.slice(4), W, 0, [sx, sy], txy, sc, 0.2); force(S.n, S.s, h, th, [r.sx, r.sy], r.txy, big, -0.2);
        k.say('ox', `${fmt(sx)} MPa`, X - W - 0.65, 0, Z + 0.32); k.say('oy', `${fmt(sy)} MPa`, X + 0.75, 0, Z + W + 0.35);
        S.arc.set(samples(0, th, 40).flatMap((a) => [X + 1.55 * Math.cos(a), -0.3, Z + 1.55 * Math.sin(a)])); S.arc.object.visible = th > 0.02; k.say('th', `θ = ${fmt(th / deg)}°`, X + 1.3 * Math.cos(th / 2) + 0.05, 0, Z + 1.95 * Math.sin(th / 2) - 0.2, '--accent');
        S.bd.place({ x: [-lim, lim], y: [-lim, lim], at: [0.3, 5.1, -2.1, 2.7] }, { titles: ['pull σ', '−τ (MPa)'] }); const at = (a, b, f) => S.bd.at(a, b, f); S.ring.set(samples(0, 2 * Math.PI, 121).flatMap((a) => at(Q.c + Q.R * Math.cos(a), Q.R * Math.sin(a), 0.05)));
        // shear is drawn downwards positive on the circle, so that the point turns the same way as the square
        const pt = (q, f) => at(q.sx, -q.txy, f), q0 = rotate(sx, sy, txy, 0); S.dia.segments([...pt(r, 0.1), ...at(r.sy, r.txy, 0.1)]); S.start.segments([...pt(q0, 0.06), ...at(q0.sy, q0.txy, 0.06)]); S.p[0].set(...pt(r, 0.2)).glow(0.3); S.p[1].set(...at(r.sy, r.txy, 0.2)); S.p[2].set(...at(Q.s1, 0, 0.18)); S.p[3].set(...at(Q.s2, 0, 0.18));
        const a0 = Math.atan2(-q0.txy, q0.sx - Q.c); S.arc2.set(samples(0, 2 * th, 60).flatMap((a) => at(Q.c + 0.45 * Q.R * Math.cos(a0 + a), 0.45 * Q.R * Math.sin(a0 + a), 0.12))); S.arc2.object.visible = th > 0.02 && Q.R > 1; const mid = at(Q.c + 0.62 * Q.R * Math.cos(a0 + th), 0.62 * Q.R * Math.sin(a0 + th), 0.2); k.say('2th', th > 0.1 ? '2θ' : '', ...mid, '--accent');
        const p = pt(r, 0.2), s1 = at(Q.s1, 0, 0.2), s2 = at(Q.s2, 0, 0.2); k.say('px', 'right side', p[0], p[1], p[2] + (p[2] > Z - 0.05 ? 0.3 : -0.3), '--accent'); k.say('s1', `${fmt(Q.s1)}`, s1[0] + 0.32, s1[1], s1[2] - 0.22, GOOD); k.say('s2', `${fmt(Q.s2)}`, s2[0] - 0.36, s2[1], s2[2] - 0.22, GOOD);
        const ts = samples(0, 180, 181), all = ts.map((v) => rotate(sx, sy, txy, v * deg)); plots.turn.draw({ xlim: [0, 180], ylim: [-lim, lim], cursor: th / deg, series: [{ x: ts, y: all.map((q) => q.sx), color: PULL, label: 'pull on the right side (MPa) vs angle θ (°)' }, { x: ts, y: all.map((q) => q.txy), color: SHEAR, label: 'shear along it' }] });
        const f = rotate(sx, sy, txy, state.th * deg); hud.set('a', `At θ = ${fmt(state.th)}°: pull ${fmt(f.sx)} MPa, shear ${fmt(Math.abs(f.txy) < 0.5 ? 0 : f.txy)} MPa${Math.abs(f.txy) < 0.5 ? ': only pull and push, nothing slides' : Math.abs(Math.abs(f.txy) - Q.R) < 0.5 ? ': the most it can slide' : ''}`, Math.abs(f.txy) < 0.5 ? 'good' : ''); hud.set('b', `Largest pull = centre + radius = ${fmt(Q.c)} + ${fmt(Q.R)} = ${fmt(Q.s1)} MPa, at θ = ${fmt((Q.thp / deg + 180) % 180)}°. Red: pull, blue: push, purple: shear.`);
      },
      buckling(S, t) {
        const L = state.L, d = state.d, I = Math.PI * d ** 4 / 64, A = Math.PI * d * d / 4, rg = d / 4, crit = ['free', 'pinned', 'fixed'].map((id) => { const { K } = ENDS[id], lam = K * L / rg; return { id, lam, P: sigmaCr(E, SY, lam) * A, euler: eulerLoad(E, I, L, K) }; }), max = crit[2].P * 1.06, T = 10, u = clamp(t / T), load = max * u * u, end = smooth((t - 11.4) / 0.6), H = 3.9 * Math.sqrt(L / 3), Hs = Math.min(4.6, Math.max(2.2, H)), z0 = -2.15, rr = clamp(d / L * Hs * 1.9, 0.05, 0.3);
        crit.forEach((q, i) => {
          const o = S.col[i], X = (i - 1) * 3.6, r = load / q.P, gone = r >= 0.985, tc = T * Math.sqrt(0.985 * q.P / max), fall = gone ? smooth((t - tc) / 0.35) : 0, grow = Math.min(0.02 * amplification(Math.min(r, 0.97)), 0.6) * 0.32, bow = Hs * mix(grow, 0.26, fall) * (1 - end), drop = Hs * mix(0, 0.13, fall) * (1 - end), HH = Hs - drop, shape = (s) => mode(q.id, s), dx = 1e-3, curv = (s) => (shape(Math.min(1, s + dx)) - 2 * shape(clamp(s, dx, 1 - dx)) + shape(Math.max(0, s - dx))) / dx ** 2;
          const cmax = Math.max(...samples(0.01, 0.99, 30).map((s) => Math.abs(curv(s)))), ax = load / A / SY; o.bar.set(round(rr, 25), (s, a, b) => [X + bow * shape(s) + a, b, z0 + s * HH], (s, a) => { const c = clamp(s, 0.01, 0.99), bend = curv(c) / cmax * (a / rr) * bow / Hs * 4; return clamp(-bend - ax * 0.4, -1, 1); });
          const top = X + bow * shape(1), w = 0.25 + 0.75 * Math.cbrt(load / crit[1].P / 4) * 0.9; o.foot.set(X, 0, z0 - 0.13); o.cap.set(top, 0, z0 + HH + 0.12); o.wt.mesh.scale.set(w, w, w); o.wt.set(top, 0, z0 + HH + 0.2 + w / 2);
          o.hinge.forEach((h, j) => (q.id === 'pinned' ? h.set(X, 0, z0 + j * HH) : h.show(false))); o.rail.forEach((h, j) => (q.id === 'free' ? h.show(false) : h.between([X + (j ? 0.55 : -0.55), 0.35, z0 - 0.1], [X + (j ? 0.55 : -0.55), 0.35, z0 + Hs + 0.2]))); o.bow.segments([X, 0.3, z0, X, 0.3, z0 + Hs]);
          k.say(`n${i}`, ['bottom clamped, top free', 'both ends on hinges', 'both ends clamped'][i], X, 0, z0 - 0.62); k.say(`p${i}`, gone ? `gave way at ${fmt(q.P / 1e3)} kN` : `${fmt(load / 1e3)} kN`, top, 0, z0 + HH + w + 0.5, gone ? PULL : LOAD);
        });
        const Ls = samples(0.5, 6, 120), P = (K, l) => sigmaCr(E, SY, K * l / rg) * A / 1e3; plots.len.draw({ xlim: [0.5, 6], cursor: L, ylim: [0, Math.min(SY * A / 1e3, 3 * crit[2].P / 1e3) * 1.05], series: [['free', LOAD, 'largest load (kN), top free vs length L (m)'], ['pinned', PUSH, 'hinges'], ['fixed', GOOD, 'both clamped']].map(([id, color, label]) => ({ x: Ls, y: Ls.map((l) => P(ENDS[id].K, l)), color, label })).concat([{ x: [0.5, 6], y: [load / 1e3, load / 1e3], color: DIM, dash: [5, 4], label: 'load now' }]) });
        const lc = lambdaC(E, SY), q = crit[1], sl = q.lam >= lc; hud.set('a', sl ? `On hinges: P = π² E I / L² = ${fmt(q.P / 1e3)} kN. That is only ${fmt(q.P / A / MPa)} MPa: the steel itself could take ${fmt(SY / MPa)}` : `On hinges: ${fmt(q.P / 1e3)} kN, or ${fmt(q.P / A / MPa)} MPa: so short that the steel gives way before Euler’s ${fmt(q.euler / 1e3)} kN`, sl ? '' : 'bad'); hud.set('b', 'All three carry the same growing weight. The first small bow, 1 part in 500, is drawn bigger.');
      },
    };
    return C.run(draw, { tensile: 12, mohr: 12, buckling: 12 });
  },
};
