// Point charges: lines of the field in space, with cones that show which way it pushes; behind them the potential,
// red where it is high and blue where it is low. A sphere that counts what leaves and what enters.
import * as THREE from 'three';
import { traceBoth } from '../../lib/viz/fieldlines.js';
import { createKit, KITCAMS, clamp, fmt } from '../../lib/viz/kit.js';
import { createKnob } from '../../lib/viz/knob.js';
import { si } from '../../lib/ui/format.js';
import { createArrow, createFlow, G as GOOD, B, E, R } from '../scene.js';
import { field, gaussFlux, EPS0, KC } from './model.js';

const BOX = 0.46, NC = 1e-9, K = 8, Z0 = 0.4, RG = 0.14;
const charge = (i) => ({ id: `q${i}`, label: `Charge ${i}`, unit: 'nC', k: 1e9, min: -5e-9, max: 5e-9, step: 1e-10, show: (s) => s.n >= i });

export default {
  id: 'point-charges', title: 'Point charges', size: 6, plain: true, cam: 'room', cameras: { ...KITCAMS, room: { pos: [3.5, -13, 3.5], target: [0, 0, 0.3] } }, duration: 4,
  defaults: { n: 2, q1: 2e-9, x1: -0.15, z1: 0, q2: -2e-9, x2: 0.15, z2: 0, q3: 1e-9, x3: 0, z3: 0.2, q4: -1e-9, x4: 0, z4: -0.2, back: true, gauss: false },
  cases: [
    { id: 'charges', label: 'Charges', idea: 'A charge pushes on everything around it. The lines show which way; where they are crowded the push is strong. Twice as far away, it is four times weaker.', set: { n: 1, q1: 2e-9, x1: 0, z1: 0 }, examples: [
      { id: 'neg', label: 'A negative charge', set: { q1: -2e-9 } },
      { id: 'big', label: 'More charge: more lines', set: { q1: 5e-9 } },
    ] },
    { id: 'pair', label: 'Two charges', idea: 'Lines start on positive charges and end on negative ones. At every point the two pushes simply add up, as arrows.', controls: ['q1', 'q2'], set: { n: 2, q1: 2e-9, x1: -0.15, z1: 0, q2: -2e-9, x2: 0.15, z2: 0 }, examples: [
      { id: 'like', label: 'Like charges: a null point', set: { q2: 2e-9 } },
      { id: 'unequal', label: 'Unequal: lines escape', set: { q1: 3e-9, q2: -1e-9 } },
      { id: 'close', label: 'Close together: a dipole', set: { x1: -0.04, x2: 0.04 } },
    ] },
    { id: 'many', label: 'Four charges', idea: 'Plus and minus in turn: from close by the field is rich, from far away the four almost cancel and there is hardly anything left.', controls: ['q1', 'q2', 'q3', 'q4'], set: { n: 4, q1: 2e-9, x1: -0.15, z1: -0.15, q2: -2e-9, x2: 0.15, z2: -0.15, q3: 2e-9, x3: 0.15, z3: 0.15, q4: -2e-9, x4: -0.15, z4: 0.15 }, examples: [
      { id: 'same', label: 'Four positive charges', set: { q2: 2e-9, q4: 2e-9 } },
    ] },
    { id: 'gauss', label: "Gauss's law", idea: 'Count the lines through a closed surface: green where they leave, red where they enter. A charge outside sends in as many as go out. Only the charge inside counts.', controls: ['q1', 'q2'], set: { n: 2, q1: 2e-9, x1: -0.08, z1: 0, q2: -1e-9, x2: 0.25, z2: 0, gauss: true }, examples: [
      { id: 'inside', label: 'Both inside', set: { x1: -0.05, x2: 0.05 } },
      { id: 'alone', label: 'Remove the outside charge', set: { n: 1 } },
    ] },
  ],
  controls: [{ title: 'Charges', items: [charge(1), charge(2), charge(3), charge(4), { id: 'back', label: 'Colour the potential', type: 'check' }] }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud } = ctx, k = createKit(ctx, { floor: -3.4 }), C = k.cases(), NP = 420, P = (x, z, y = 0) => [x * K, y, Z0 + z * K], cl = (v) => clamp(v, -0.4, 0.4);
    const probe = k.keep(createKnob(k.root, '--accent', 0.13)); let px = 0.12, pz = 0.22, key = '', Q = [], cross = [];
    let balls;
    C.on('charges pair many gauss', (g) => ({ balls: (balls = [1, 2, 3, 4].map(() => k.ball({ parent: g, r: 1, color: R, shadow: 0 }))), flow: createFlow(k, { parent: g, color: E, n: 900, gap: 1.05, opacity: 0.6 }), ev: createArrow(k, { parent: g, color: GOOD, id: 'E', r: 0.06 }), back: k.print({ parent: g, nx: NP, ny: NP }), sph: k.ball({ parent: g, r: 1, color: B, shadow: 0 }), dots: Array.from({ length: 60 }, () => k.ball({ parent: g, r: 0.075, color: GOOD, shadow: 0 })) }));
    const list = () => [1, 2, 3, 4].slice(0, state.n).map((i) => ({ q: state[`q${i}`], x: state[`x${i}`], y: 0, z: state[`z${i}`] }));
    const rebuild = (S) => {
      const qm = Math.max(2e-9, ...Q.map((c) => Math.abs(c.q))), f = (x, y, z, b) => { field(Q, x, y, z, b); for (const c of Q) if (Math.hypot(x - c.x, y - c.y, z - c.z) < 0.012) return 0; return Math.hypot(b[0], b[1], b[2]); }, inside = (x, y, z) => Math.abs(x) < BOX * 1.3 && Math.abs(y) < BOX * 0.8 && Math.abs(z) < BOX, L = [], pos = Q.filter((c) => c.q > 0), src = pos.length ? pos : Q.filter((c) => c.q < 0);
      for (const c of src) { const n = Math.max(4, Math.round(11 * Math.abs(c.q) / NC * Math.min(1, 5e-9 / qm))); for (let i = 0; i < n; i++) { const u = 1 - 2 * (i + 0.5) / n, w = Math.sqrt(1 - u * u), a = i * 2.39996 + 0.4; L.push(traceBoth(f, [c.x + 0.018 * w * Math.cos(a), 0.018 * w * Math.sin(a), c.z + 0.018 * u], { hMin: 1e-4, hMax: 0.01, tol: 1e-4, maxLen: 3, inside }).pts); } }
      const W = L.map((p) => { const o = []; for (let i = 0; i < p.length; i += 3) o.push(p[i] * K, p[i + 1] * K, Z0 + p[i + 2] * K); return o; }); S.flow.set(W); cross = [];
      if (state.gauss) { const c = P(Q[0].x, Q[0].z), R2 = RG * K, d = (l, i) => Math.hypot(l[i] - c[0], l[i + 1] - c[1], l[i + 2] - c[2]) - R2; for (const l of W) for (let i = 3; i < l.length; i += 3) { const a = d(l, i - 3), b = d(l, i); if (a * b < 0) cross.push([l[i], l[i + 1], l[i + 2], b > a]); } }
      const o = S.back.object; S.back.show(state.back); if (state.back) { o.rotation.x = Math.PI / 2; o.position.set(0, 0.03, Z0); o.scale.set(2 * BOX * K * 1.3, 2 * BOX * K, 1); const e = [0, 0, 0], V0 = KC * qm / 0.07, st = V0 / 7, rgb = (v) => new THREE.Color(k.css(v)).toArray(), hi = rgb(R), lo = rgb(B); S.back.paint((i, j, q) => { const x = (2 * (i + 0.5) / NP - 1) * BOX * 1.3, z = (2 * (j + 0.5) / NP - 1) * BOX, V = field(Q, x, 0, z, e), u = V / V0, c = u > 0 ? hi : lo, near = Math.abs(V / st - Math.round(V / st)) * st / (Math.hypot(...e) * 2 * BOX / NP + 1e-9), ring = Math.abs(V) < 3 * V0 ? 0.34 * clamp(1.7 - near) : 0; for (let a = 0; a < 3; a++) q[a] = c[a]; return clamp(0.42 * Math.min(1, Math.abs(u)) ** 0.7 + ring); }); }
    };
    const scene = (S, t) => {
      Q = list(); const id = JSON.stringify([Q, state.back, state.gauss, k.css(R)]); if (id !== key) { key = id; rebuild(S); } S.flow.run(t / 2, 1);
      S.balls.forEach((b, i) => { const c = Q[i]; b.show(!!c); k.say(`q${i}`, c ? `${c.q >= 0 ? '+' : '−'}${fmt(Math.abs(c.q / NC))}` : '', c ? c.x * K : 0, -0.4, c ? Z0 + c.z * K : 0, 'white'); if (!c) return; b.color(c.q >= 0 ? R : B).glow(0.25); b.mesh.scale.setScalar(0.2 + 0.07 * Math.sqrt(Math.abs(c.q) / NC)); b.set(...P(c.x, c.z)); });
      const e = [0, 0, 0], V = field(Q, px, 0, pz, e), m = Math.hypot(...e); probe.set(P(px, pz, -0.1)); S.ev.set(P(px, pz, -0.1), e, m > 1 ? clamp(0.35 + 0.45 * Math.log10(m / 30), 0.3, 2) : 0, `${fmt(m)} V/m`, 0.35);
      S.sph.show(state.gauss); S.dots.forEach((d, i) => { const c = state.gauss && cross[i]; d.show(!!c); if (c) d.color(c[3] ? GOOD : R).set(c[0], c[1], c[2]).glow(0.5); }); if (state.gauss) { S.sph.mesh.scale.setScalar(RG * K); S.sph.set(...P(Q[0].x, Q[0].z)); S.sph.fade(0.22); } return { e, V, m };
    };
    const say = (s) => `At the blue knob: E = ${fmt(s.m)} V/m, potential V = ${fmt(s.V)} V. Drag the knob or the charges. Rings on the coloured sheet: equal potential, red high, blue low.`;
    const draw = {
      charges(S, t) { const s = scene(S, t), r = Math.hypot(px - Q[0].x, pz - Q[0].z); hud.set('a', `${fmt(r * 100)} cm away: E = kq/r² = ${fmt(s.m)} V/m; twice as far it would be ${fmt(s.m / 4)}`, 'good'); hud.set('b', say(s)); },
      pair(S, t) { const s = scene(S, t), tot = (Q[0].q + Q[1].q) / NC; hud.set('a', state.q1 * state.q2 < 0 ? (Math.abs(tot) < 0.01 ? 'Every line that starts on the plus ends on the minus' : `The smaller charge takes some of the lines; seen from far away the pair is one charge of ${fmt(tot)} nC`) : 'Between them the two pushes are opposite: there is a point where E is zero', 'good'); hud.set('b', say(s)); },
      many(S, t) { const s = scene(S, t), tot = Q.reduce((a, c) => a + c.q, 0) / NC; hud.set('a', `Total charge ${fmt(tot)} nC: that is all one feels from far away`, 'good'); hud.set('b', say(s)); },
      gauss(S, t) { scene(S, t); const c = Q[0], fl = gaussFlux(Q, c.x, 0, c.z, RG, 60), inn = Q.filter((q) => Math.hypot(q.x - c.x, q.z - c.z) < RG).reduce((a, q) => a + q.q, 0); hud.set('a', `Charge inside: ${fmt(inn / NC)} nC. Flux × ε₀, added up over the sphere: ${fmt(fl * EPS0 / NC)} nC`, 'good'); hud.set('b', `Flux Φ = Q/ε₀ = ${fmt(inn / EPS0)} V·m. Lines out ${cross.filter((q) => q[3]).length}, in ${cross.filter((q) => !q[3]).length}. Drag the other charge through the sphere: the count jumps the moment it crosses.`); },
    };
    const run = C.run(draw, { charges: 4, pair: 4, many: 4, gauss: 4 });
    ctx.handles.add({ object: probe.group, axes: 'xz', hint: 'Drag to measure the field here', get: () => probe.get(), set: ([x, , z]) => { px = cl(x / K); pz = cl((z - Z0) / K); ctx.requestUpdate(); } });
    balls.forEach((b, j) => ctx.handles.add({ object: b.mesh, axes: 'xz', hint: `Drag charge ${j + 1}`, get: () => b.mesh.position.toArray(), set: ([x, , z]) => { state[`x${j + 1}`] = cl(x / K); state[`z${j + 1}`] = cl((z - Z0) / K); ctx.requestUpdate(); } }));
    return run;
  },
};
