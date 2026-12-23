// A linear time-invariant system you can hold: a weight on a spring in oil. The hand moves the top of the spring (the
// input), the weight follows (the output). Two inputs added, a push repeated later, a tap, an input cut into taps, the
// poles on their plane, a slow sweep of frequencies that draws the Bode plot, and a sine from the moment it starts.
import * as THREE from 'three';
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { rc, rcImpulse, second, poles, H2, H1, stepInfo } from './model.js';

const IN = '--c-I', OUT = '--c-B', SUM = '--c-v', PRED = '--c-ref', POLE = '--c-E', BAD = '--c-north', dt = 4e-3, T = 10, N = Math.round(T / dt) + 1, ts = Array.from({ length: N }, (_, i) => i * dt);
const X0 = -2, X1 = 5.2, tx = (t) => X0 + (X1 - X0) * t / T, at = (y, t) => y[Math.min(N - 1, Math.max(0, Math.round(t / dt)))], ALWAYS2 = ['poles', 'steady'];
const isRC = (s) => s.sys === 'rc' && !ALWAYS2.includes(s.case);

export default {
  id: 'lti', title: 'LTI systems', size: 6, plain: true, cam: 'front', cameras: { ...KITCAMS, depth: { pos: [5, -14, 7], target: [0, 1, 0] } }, duration: 12,
  defaults: { sys: 'second', zeta: 0.3, wn: 2, tau: 1, a: 1, b: 0.5, d: 3, w: 0.5, strips: 8, om: 1 },
  cases: [
    { id: 'linear', label: 'Linearity', idea: 'Move two springs, each with its own hand. A third one, moved with the sum of the two, answers with the sum of the two answers.', plots: [], examples: [
      { id: 'neg', label: 'With a minus sign too', controls: ['a', 'b'], set: { a: -1, b: 1.5 } },
      { id: 'rc', label: 'A light plate in thick oil', controls: ['sys', 'a', 'b'], set: { sys: 'rc' } },
    ] },
    { id: 'invariant', label: 'Time invariance', idea: 'Give the same push three seconds later and you get the same movement, three seconds later.', plots: [], examples: [
      { id: 'late', label: 'Five seconds later', controls: ['d'], set: { d: 5 } },
    ] },
    { id: 'impulse', label: 'Impulse response', idea: 'Tap it and watch. If the tap is short enough its shape no longer matters: what you see is the character of the system itself, h(t).', plots: ['a'], examples: [
      { id: 'wide', label: 'A long push: not h(t) yet', controls: ['w'], set: { w: 1.5 } },
      { id: 'narrow', label: 'A tap: h(t)', controls: ['w'], set: { w: 0.05 } },
    ] },
    { id: 'decompose', label: 'Input = sum of taps', cam: 'depth', idea: 'Cut any input into short taps. Each one starts its own small answer; add the answers and you have the output. This is convolution.', plots: [], examples: [
      { id: 'few', label: '4 taps: rough', controls: ['strips'], set: { strips: 4 } },
      { id: 'many', label: '40 taps: the true output', controls: ['strips'], set: { strips: 40 } },
    ] },
    { id: 'poles', label: 'Poles', idea: 'Two points on a map tell you how the system moves: farther left it calms down sooner, higher up it swings faster, on the right side it never stops growing.', plots: ['b'], examples: [
      { id: 'under', label: 'ζ = 0.1: swings for a long time', controls: ['zeta'], set: { zeta: 0.1 } },
      { id: 'crit', label: 'ζ = 1: as fast as possible, no swing', controls: ['zeta'], set: { zeta: 1 } },
      { id: 'over', label: 'ζ = 2: slow', controls: ['zeta'], set: { zeta: 2 } },
      { id: 'unstable', label: 'ζ < 0: it grows', controls: ['zeta'], set: { zeta: -0.1 } },
    ] },
    { id: 'bode', label: 'Bode plot', idea: 'Shake the hand slowly and the weight follows; near its own rhythm it exaggerates; faster, it can no longer keep up. The Bode plot writes this down.', plots: ['m', 'p'], examples: [
      { id: 'peak', label: 'Little oil: a big resonance', controls: ['zeta'], set: { zeta: 0.1 } },
      { id: 'rc', label: 'Thick oil: no resonance', controls: ['sys', 'tau'], set: { sys: 'rc' } },
    ] },
    { id: 'steady', label: 'Sinusoidal steady state', idea: 'Start shaking: at first the weight does what it likes, then it settles on your rhythm, with its own size and delay.', plots: ['r'], examples: [
      { id: 'resonance', label: 'At its own rhythm: large, late by a quarter', controls: ['om'], set: { om: 2, zeta: 0.15 } },
      { id: 'high', label: 'Too fast: it hardly moves', controls: ['om'], set: { om: 6 } },
    ] },
  ],
  controls: [
    { title: 'Input', show: (s) => !['poles', 'bode'].includes(s.case), items: [
      { id: 'a', label: 'How much of the step', unit: '×', min: -2, max: 2, step: 0.1, show: (s) => s.case === 'linear' }, { id: 'b', label: 'How much of the sine', unit: '×', min: -2, max: 2, step: 0.1, show: (s) => s.case === 'linear' },
      { id: 'd', label: 'Delay', unit: 's', min: 0, max: 6, step: 0.1, show: (s) => s.case === 'invariant' }, { id: 'w', label: 'Length of the push (area 1)', unit: 's', min: 0.02, max: 2, step: 0.01, show: (s) => s.case === 'impulse' },
      { id: 'strips', label: 'Number of taps', unit: '', min: 2, max: 40, step: 1, show: (s) => s.case === 'decompose' }, { id: 'om', label: 'Shaking frequency ω', unit: 'rad/s', min: 0.2, max: 8, step: 0.05, show: (s) => s.case === 'steady' },
    ] },
    { title: 'System', items: [
      { id: 'zeta', label: 'Damping ζ (the oil)', unit: '', min: -0.2, max: 2.5, step: 0.01, show: (s) => !isRC(s) }, { id: 'wn', label: 'Own rhythm ωn', unit: 'rad/s', min: 0.5, max: 6, step: 0.1, show: (s) => !isRC(s) }, { id: 'tau', label: 'Time constant τ', unit: 's', min: 0.1, max: 4, step: 0.05, show: isRC },
      { id: 'sys', label: 'Type', type: 'segmented', options: [['second', 'Weight on a spring'], ['rc', 'Light plate, thick oil']], show: (s) => !ALWAYS2.includes(s.case) },
    ] },
  ],
  plots: ['a', 'b', 'm', 'p', 'r'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, time, hud, plots } = ctx, k = createKit(ctx, { floor: -2.6 }), F = -2.6;
    // one spring with its hand, weight and oil pot; displacements in scene units
    const rig = () => { const g = k.group(), hand = k.block({ parent: g, size: [0.72, 0.4, 0.14], color: IN }), sp = k.spring({ parent: g, turns: 8, r: 0.17, color: '--c-south' }), m = k.block({ parent: g, size: [0.62, 0.5, 0.42], color: OUT }), rod = k.rod({ parent: g, r: 0.035 }), pot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.75, 32, 1, true).rotateX(Math.PI / 2), k.mat('--ink-dim', 0.2)), oil = k.solid(new THREE.CylinderGeometry(0.28, 0.28, 0.5, 32).rotateX(Math.PI / 2), { parent: g, color: POLE }); g.add(pot); pot.renderOrder = 2; oil.fade(0.35);
      return { g, show(on) { g.visible = on; }, set(x, u, y, light) { g.visible = true; const zu = 1.75 + clamp(u, -0.75, 0.75), zm = -0.45 + clamp(y, -0.85, 1.2); hand.set(x, 0, zu); sp.between([x, 0, zu - 0.07], [x, 0, zm + (light ? 0.06 : 0.21)]); m.mesh.scale.z = light ? 0.28 : 1; m.set(x, 0, zm); rod.between([x, 0, zm - 0.1], [x, 0, F + 0.3]); pot.position.set(x, 0, F + 0.38); oil.set(x, 0, F + 0.26); } }; };
    const rigs = [rig(), rig(), rig()], tr = (color, o = {}) => k.trace({ color, max: 900, width: 3, opacity: 0.14, y: 0, z: 0, ...o }), A = tr(IN), B = tr(OUT), C = tr(SUM), d1 = k.curve({ max: 900, width: 1.8, color: PRED, dashed: true }), d2 = k.curve({ max: 900, width: 1.6, color: PRED, dashed: true }), rows = Array.from({ length: 40 }, () => tr(POLE, { width: 1.5, opacity: 0.1, max: 300 })), slab = k.bars({ n: 40, depth: 0.25 }), axes = [k.axis(), k.axis()], pin = k.curve({ max: 2, width: 1.2, color: PRED, dashed: true });
    const map = k.group(), pl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2), k.mat(SUM, 0.13)), pr = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2), k.mat(BAD, 0.2)), cross = k.curve({ parent: map, max: 120, width: 1.6, color: '--ink-dim' }), arc = k.curve({ parent: map, max: 90, width: 1.4, color: '--ink-dim', dashed: true }), P = [0, 1].map(() => k.ball({ parent: map, r: 0.15, color: POLE, shadow: 0 })); map.add(pl, pr);
    const sim = (x) => (isRC(state) ? rc(x, dt, state.tau) : second(x, dt, state.zeta, state.wn));
    const hOf = (t) => { if (isRC(state)) return rcImpulse(t, state.tau); const z = state.zeta, w = state.wn; if (t < 0) return 0; if (Math.abs(z) < 1) { const q = w * Math.sqrt(1 - z * z); return w * w / q * Math.exp(-z * w * t) * Math.sin(q * t); } if (z === 1) return w * w * t * Math.exp(-w * t); const r = w * Math.sqrt(z * z - 1), a = -z * w + r, b = -z * w - r; return w * w / (a - b) * (Math.exp(a * t) - Math.exp(b * t)); };
    const S = 4, idx = Array.from({ length: Math.floor((N - 1) / S) + 1 }, (_, i) => i * S), xs = idx.map((i) => tx(ts[i])), upto = (t) => Math.max(2, Math.floor(t / dt / S) + 1), pick = (y, n, s) => idx.slice(0, n).map((i) => clamp(s * y[i], -1.6, 1.6)), max = (...a) => Math.max(1e-6, ...a.map((y) => y.reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
    const tick = [0, 2, 4, 6, 8, 10].map((q) => [tx(q), String(q)]), off = () => { k.clear(); rigs.forEach((r) => r.show(false)); [A, B, C, ...rows].forEach((q) => q.show(false)); d1.set([]); d2.set([]); pin.segments([]); slab.show(false); map.visible = false; axes.forEach((a) => a.show(false)); }, dash = (c, y, z, s, n = idx.length) => c.set(idx.slice(0, n).flatMap((i, q) => [xs[q], -0.03, z + clamp(s * y[i], -1.6, 1.6)]));
    let memo = {}; const run = (key, f) => (memo.key === key ? memo.v : ((memo = { key, v: f() }).v));
    const key = () => JSON.stringify([state.case, state.sys, state.zeta, state.wn, state.tau, state.a, state.b, state.d, state.w, state.strips, state.om]);

    const draw = {
      linear(t) {
        const { a, b } = state, R = run(key(), () => { const x1 = ts.map((q) => (q >= 1 ? a : 0)), x2 = ts.map((q) => b * Math.sin(2 * q)), x = x1.map((v, i) => v + x2[i]), y1 = sim(x1), y2 = sim(x2), y = sim(x); return { x1, x2, x, y1, y2, y, m: max(y1, y2, y), e: y.reduce((m, v, i) => Math.max(m, Math.abs(v - y1[i] - y2[i])), 0) }; }), s = 0.85 / R.m, n = upto(t), l = isRC(state); [[R.x1, R.y1, -5], [R.x2, R.y2, -4], [R.x, R.y, -3]].forEach(([u, y, x], i) => rigs[i].set(x, 0.6 * s * at(u, t), 0.8 * s * at(y, t), l));
        A.set(xs.slice(0, n), pick(R.y1, n, s), 0.2, 1.5); B.set(xs.slice(0, n), pick(R.y2, n, s), 0.2, 0); C.set(xs.slice(0, n), pick(R.y, n, s), 0, -1.6); dash(d1, R.y1.map((v, i) => v + R.y2[i]), -1.6, s, n); axes[0].set(X0, X1, 0, -1.6, tick, 't (s)');
        k.say('1', 'step', -5, 0, 2.65); k.say('2', 'sine', -4, 0, 2.65); k.say('3', 'both', -3, 0, 2.65); k.say('a', 'answer to the step', 4.4, 0, 2.15 + (a < 0 ? 0.3 : 0.25), IN); k.say('b', 'answer to the sine', 4.4, 0, 0.55, OUT); k.say('c', 'answer to both = sum of the two (dashed)', 3.2, 0, -2.75, SUM); hud.set('a', `${fmt(a)} × step ${b < 0 ? '−' : '+'} ${fmt(Math.abs(b))} × sine`); hud.set('b', `largest difference between answer and sum: ${R.e < 1e-9 ? '0' : fmt(R.e, 1)} ✓`, 'good');
      },
      invariant(t) {
        const d = state.d, R = run(key(), () => { const p = (o) => ts.map((q) => (q >= 0.5 + o && q < 1.1 + o ? 1 : 0)), x = p(0), z = p(d); return { x, z, y: sim(x), v: sim(z) }; }), s = 0.9 / max(R.y), n = upto(t), l = isRC(state); rigs[0].set(-4.7, 0.6 * at(R.x, t), at(R.y, t) * s, l); rigs[1].set(-3.2, 0.6 * at(R.z, t), at(R.v, t) * s, l); A.set(xs.slice(0, n), pick(R.y, n, s), 0, 0.9); B.set(xs.slice(0, n), pick(R.v, n, s), 0, -1.5); axes[0].set(X0, X1, 0, 0.9, [], ''); axes[1].set(X0, X1, 0, -1.5, tick, 't (s)');
        pin.segments([tx(0.5), 0, 0.9, tx(0.5), 0, 2.1, tx(0.5 + d), 0, -1.5, tx(0.5 + d), 0, -0.3]); k.say('a', 'pushed at 0.5 s', tx(0.5) + 0.9, 0, 2.2, IN); k.say('b', `pushed at ${fmt(0.5 + d)} s`, Math.min(4.6, tx(0.5 + d) + 0.9), 0, -0.2, OUT); hud.set('a', `x(t − ${fmt(d)}) → y(t − ${fmt(d)})`); hud.set('b', 'the system does not know what time it is', 'good');
      },
      impulse(t) {
        const w = state.w, R = run(key(), () => { const x = ts.map((q) => clamp((q + dt / 2 - 0.5) / dt) * clamp((0.5 + w - q + dt / 2) / dt) / w), y = sim(x), h = ts.map((q) => hOf(q - 0.5)); return { x, y, h, m: max(h), e: y.reduce((m, v, i) => Math.max(m, Math.abs(v - h[i])), 0) }; }), s = 0.95 / R.m, n = upto(t), H = Math.min(1.35, 0.42 * Math.sqrt(1 / w)); rigs[0].set(-4, at(R.x, t) * w * 0.65, 0.85 * s * at(R.y, t), isRC(state)); A.set(xs.slice(0, n), pick(R.x, n, w * H), 0, 1); B.set(xs.slice(0, n), pick(R.y, n, s), 0, -1.3); dash(d1, R.h, -1.3, s); axes[0].set(X0, X1, 0, 1, [], ''); axes[1].set(X0, X1, 0, -1.3, tick, 't (s)');
        k.say('a', `push: ${fmt(w)} s long, ${fmt(1 / w)} high (height not to scale), area 1`, 2, 0, 1.75, IN); k.say('b', 'the weight', 4.3, 0, -0.45, OUT); k.say('c', 'h(t), dashed', 4.3, 0, -0.1, PRED); hud.set('a', `farthest from h(t): ${fmt(100 * R.e / R.m, 2)} % of its peak`, R.e / R.m < 0.06 ? 'good' : ''); hud.set('b', isRC(state) ? `h(t) = e^(−t/τ)/τ, τ = ${fmt(state.tau)} s` : `h(t) swings at ω = ${fmt(state.wn * Math.sqrt(Math.max(0, 1 - state.zeta ** 2)))} rad/s and fades as e^(−${fmt(state.zeta * state.wn)}t)`);
        plots.a.draw({ xlim: [0, T], series: [{ x: idx.map((i) => ts[i]), y: idx.map((i) => 100 * Math.abs(R.y[i] - R.h[i]) / R.m), color: BAD, label: 'distance from h(t) (% of its peak) vs t (s)' }] });
      },
      decompose(t) {
        const K = state.strips, W = 4 / K, X = (q) => (q > 0 && q < 4 ? Math.sin(Math.PI * q / 4) ** 2 * (1 + 0.5 * Math.sin(3 * q)) : 0), R = run(key(), () => { const x = ts.map(X), y = sim(x), p = Array.from({ length: K }, (_, i) => { const c = (i + 0.5) * W, a = X(c) * W; return ts.map((q) => a * hOf(q - c)); }), sum = ts.map((_, i) => p.reduce((v, q) => v + q[i], 0)); return { x, y, p, sum, m: max(y), e: sum.reduce((m, v, i) => Math.max(m, Math.abs(v - y[i])), 0) }; }), s = 1 / R.m, n = upto(t); const j = idx.filter((_, i) => i % 3 === 0), xr = j.map((i) => tx(ts[i]));
        for (let i = 0; i < 40; i++) { const c = (i + 0.5) * W, on = i < K && c <= t; slab.set(i, tx(c), 0, 0.9 * W * (X1 - X0) / T, on ? 0.85 * X(c) : 0, ctx.cssVar(IN), 1); if (on) rows[i].set(xr, j.map((q) => Math.max(-1.6, 1.15 * s * R.p[i][q])), 0.5 + 3 * i / K, -1.1); else rows[i].show(false); } slab.done(K); d2.set(ts.flatMap((q, i) => (i % 4 || q > 4.05 ? [] : [tx(q), -0.15, 1 + 0.85 * X(q)]))); B.set(xs.slice(0, n), pick(R.sum, n, 1.15 * s), 0, -1.1); dash(d1, R.y, -1.1, 1.15 * s); axes[0].set(X0, X1, 0, 1, [], ''); axes[1].set(X0, X1, 0, -1.1, tick, 't (s)'); rigs[0].set(-4, 0.5 * (t < 4 ? X((Math.floor(t / W) + 0.5) * W) : 0), 0.85 * s * at(R.sum, t), isRC(state));
        k.say('a', `the input as ${K} taps`, 2.3, 0, 1.9, IN); k.say('b', 'one answer for each tap', 4.2, 3, 0.2, POLE); k.say('c', 'their sum', X0 - 0.45, 0, -0.75, OUT); hud.set('a', 'y(t) = Σ x(tₖ) Δt · h(t − tₖ) → ∫ x(τ) h(t − τ) dτ'); hud.set('b', `with ${K} taps the sum is within ${fmt(100 * R.e / R.m, 2)} % of the true output (dashed)`, R.e / R.m < 0.05 ? 'good' : '');
      },
      poles(t) {
        const { zeta: z, wn: w } = state, p = poles(z, w), L = Math.max(4, 1.5 * w, z > 1 ? 1.15 * w * (z + Math.sqrt(z * z - 1)) : 0), R = run(key(), () => { const y = second(ts.map((q) => (q >= 0.5 ? 1 : 0)), dt, z, w); return { y, f: Math.min(1, 1.75 / max(y)) }; }), cx = -0.55, sc = 3.0 / L, cz = 0.05, px = (re, im) => [cx + sc * re, 0, cz + sc * im]; map.visible = true; pl.position.set(cx - 1.5, 0.05, cz); pl.scale.set(3, 1, 4); pr.position.set(cx + 0.5, 0.05, cz); pr.scale.set(1, 1, 4);
        cross.segments([cx - 3, 0, cz, cx + 1, 0, cz, cx, 0, cz - 2, cx, 0, cz + 2]); arc.set(samples(Math.PI / 2, 1.5 * Math.PI, 60).flatMap((q) => (Math.abs(w * Math.sin(q)) * sc < 2 ? px(w * Math.cos(q), w * Math.sin(q)) : []))); P.forEach((b, i) => { const q = px(...p[i]); b.color(z < 0 ? BAD : POLE).set(q[0], -0.05, clamp(q[2], -2, 2)).glow(0.4); }); rigs[0].set(-4.7, (t >= 0.5 ? 0.42 : 0), 0.42 * clamp(at(R.y, t), -2, 2.8), false);
        const n = upto(t), x2 = (q) => 1 + 4.2 * q / T; B.set(idx.slice(0, n).map((i) => x2(ts[i])), pick(R.y, n, 0.9 * R.f), 0, -0.75); d1.segments([1, 0, -0.75 + 0.9 * R.f, 5.2, 0, -0.75 + 0.9 * R.f]); axes[0].set(1, 5.3, 0, -0.75, [0, 2, 4, 6, 8, 10].map((q) => [x2(q), String(q)]), 't (s)'); k.say('l', 'calms down', cx - 1.9, 0, cz + 1.75, SUM); k.say('r', 'grows', cx + 0.5, 0, cz + 1.75, BAD); k.say('re', 'Re s', cx - 2.75, 0, cz - 0.2); k.say('im', 'Im s', cx + 0.35, 0, cz - 2.2); k.say('y', 'where the weight is', 3.6, 0, 1.15, OUT);
        const o = stepInfo(z, w).os; hud.set('a', `poles at ${z < 1 ? `${fmt(-z * w, 2)} ± j${fmt(p[0][1], 3)}` : `${fmt(p[0][0], 2)} and ${fmt(p[1][0], 2)}`}`); hud.set('b', z < 0 ? 'on the right side: every swing is larger than the one before' : z < 1 ? `goes ${fmt(100 * o, 2)} % too far, then swings every ${fmt(2 * Math.PI / p[0][1], 2)} s` : 'both on the real axis: no swinging', z < 0 ? 'bad' : ''); const q = samples(0.01, 1, 100); plots.b.draw({ xlim: [0, 1], ylim: [0, 100], cursor: clamp(z), series: [{ x: q, y: q.map((v) => 100 * stepInfo(v, 1).os), color: POLE, label: 'how far it overshoots (%) vs damping ζ' }] });
      },
      bode(t) {
        const D = time.D, lw = -0.7 + 2 * clamp(t / (D - 0.5)), w = 10 ** lw, H = (q) => (isRC(state) ? H1(q, state.tau) : H2(q, Math.max(0.02, state.zeta), state.wn)), h = H(w), c = 2 * Math.LN10 / (D - 0.5), th = (q) => 3 * (10 ** (-0.7 + 2 * clamp(q / (D - 0.5)))) / c, a = 0.42, u = Math.sin(th(t)), y = h.mag * Math.sin(th(t) + h.ph); rigs[0].set(-4, a * u, a * Math.min(2.6, h.mag) * Math.sin(th(t) + h.ph), isRC(state));
        const q = samples(Math.max(0, t - 5), t, 700), px = (v) => 5.2 - (t - v) * 1.4, G = q.map((v) => H(10 ** (-0.7 + 2 * clamp(v / (D - 0.5))))); A.set(q.map(px), q.map((v) => a * Math.sin(th(v))), 0.1, 1.55); B.set(q.map(px), q.map((v, i) => clamp(a * G[i].mag * Math.sin(th(v) + G[i].ph), -1.6, 1.6)), 0, -0.6); axes[0].set(X0, 5.3, 0, 1.55, [], ''); axes[1].set(X0, 5.3, 0, -0.6, [], ''); k.say('a', 'the hand', -1.3, 0, 2.25, IN); k.say('b', 'the weight', -1.3, 0, 0.5, OUT); k.say('n', 'played 3 times faster', 3.9, 0, -2.4);
        hud.set('a', `shaking at ω = ${fmt(w, 2)} rad/s: the weight moves ${fmt(h.mag, 2)} times as much, ${fmt(-h.ph * 180 / Math.PI, 2)}° late`); hud.set('b', h.mag > 1.3 ? 'near its own rhythm: it exaggerates' : h.mag > 0.7 ? 'slow: it follows the hand' : 'too fast for it: it cannot keep up'); const x = samples(-0.7, 1.3, 240), W = x.map((v) => H(10 ** v)); plots.m.draw({ xlim: [-0.7, 1.3], cursor: lw, series: [{ x, y: W.map((v) => 20 * Math.log10(v.mag)), color: OUT, label: 'size |H| (dB) vs log₁₀ ω' }] }); plots.p.draw({ xlim: [-0.7, 1.3], ylim: [-190, 10], cursor: lw, series: [{ x, y: W.map((v) => v.ph * 180 / Math.PI), color: IN, label: 'delay ∠H (°) vs log₁₀ ω' }] });
      },
      steady(t) {
        const w = state.om, z = state.zeta, H = H2(w, z, state.wn), R = run(key(), () => { const x = ts.map((q) => Math.sin(w * q)), y = second(x, dt, z, state.wn), p = ts.map((q) => H.mag * Math.sin(w * q + H.ph)); return { x, y, p, m: max(x, y) }; }), s = 1 / R.m, n = upto(t); rigs[0].set(-4, 0.6 * s * at(R.x, t), 0.85 * s * at(R.y, t), false); A.set(xs.slice(0, n), pick(R.x, n, 0.7 * s), 0.1, 1.5); B.set(xs.slice(0, n), pick(R.y, n, s), 0, -0.9); dash(d1, R.p, -0.9, s); axes[0].set(X0, X1, 0, 1.5, [], ''); axes[1].set(X0, X1, 0, -0.9, [], ''); k.say('a', 'the hand', X0 + 0.6, 0, 2.45, IN); k.say('b', 'the weight', X0 + 0.6, 0, 0.35, OUT); k.say('c', 'what the Bode plot says (dashed)', 3.6, 0, 0.35, PRED);
        hud.set('a', `in the end: ${fmt(H.mag, 2)} times the hand, ${fmt(-H.ph * 180 / Math.PI, 2)}° late, same rhythm`); hud.set('b', z > 0 ? `its own swinging is gone after about 4/(ζωn) = ${fmt(4 / (z * state.wn), 2)} s` : 'with ζ ≤ 0 its own swinging never dies', z > 0 ? '' : 'bad'); plots.r.draw({ xlim: [0, T], cursor: t, series: [{ x: idx.map((i) => ts[i]), y: idx.map((i) => R.y[i] - R.p[i]), color: POLE, label: 'its own swinging, dying out vs t (s)' }] });
      },
    };
    return {
      changed(id) { if (id === '*') { off(); ctx.setClock(state.case === 'bode' ? 24 : 12); } },
      update() { draw[state.case](state.case === 'bode' ? time.t : Math.min(T, time.t)); },
      theme() { k.theme(); },
    };
  },
};
