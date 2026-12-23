// Differential equations: a rule that says, at every place, in which direction to go. A leaf follows the arrows, a walker
// takes straight steps, and beside them stands the thing that changes: a jar of bacteria, a thermometer, a block on a spring.
import { createKit, KITCAMS, clamp, fmt } from '../../lib/viz/kit.js';
import { createKnob } from '../../lib/viz/knob.js';
import { createBoard } from '../scene.js';
import { KINDS, euler, rk4 } from './model.js';

const SOL = '--c-B', EU = '--c-F', ARR = '--ink-dim', HOT = '--c-north', GOOD = '--c-v', X = [0, 8], Y = [0, 3], W = 14;

export default {
  id: 'differential-equations', title: 'Differential equations', size: 6, plain: true, cam: 'front', cameras: KITCAMS, duration: W,
  defaults: { kind: 'growth', k: 0.5, r: 1, K: 2, gamma: 0, x0: 0, y0: 0.4, h: 1, walk: true },
  cases: [
    { id: 'growth', label: 'Growth and decay', set: { kind: 'growth' }, idea: 'The rule says: the more there is, the faster it grows. It gives an arrow at every point; the solution is the path of a leaf that follows the arrows.', examples: [
      { id: 'decay', label: 'k < 0: it dies out', controls: ['k'], set: { k: -0.8, y0: 2.5, h: 0.5 } },
      { id: 'small', label: 'Small steps: close to the leaf', controls: ['h'], set: { h: 0.2 } },
      { id: 'big', label: 'Big steps: the walker lags', controls: ['h'], set: { h: 1.6 } },
      { id: 'unstable', label: 'Steps far too big: nonsense', controls: ['h'], set: { k: -1.5, y0: 1.2, h: 1.42 } },
    ] },
    { id: 'logistic', label: 'Limited growth', set: { kind: 'logistic', y0: 0.1, h: 0.8 }, idea: 'The jar has food for only K. With few bacteria they multiply freely; near K the arrows lie flat and the growth stops.', examples: [
      { id: 'above', label: 'Start above K: it falls back', controls: ['y0'], set: { y0: 2.8 } },
      { id: 'eq', label: 'Start at K: nothing changes', controls: ['y0'], set: { y0: 2 } },
      { id: 'fast', label: 'Faster growth rate', controls: ['r'], set: { r: 2.2 } },
    ] },
    { id: 'forced', label: 'Driven', set: { kind: 'forced', y0: 2.5, h: 0.4 }, idea: 'A thermometer chases an air temperature that goes up and down. Wherever it starts, it soon does the same thing: smaller swings, always late.', examples: [
      { id: 'low', label: 'Start below: same fate', controls: ['y0'], set: { y0: -2.5 } },
      { id: 'on', label: 'Start on the steady curve', controls: ['y0'], set: { y0: 0.5 } },
    ] },
    { id: 'oscillator', label: 'Phase plane', set: { kind: 'oscillator', x0: 2, y0: 0, h: 0.1 }, idea: 'For a block on a spring the rule needs two numbers: where it is and how fast it goes. Together they are one point, and the motion is a path round the middle.', examples: [
      { id: 'damped', label: 'Friction: spiral in', controls: ['gamma'], set: { gamma: 0.15 } },
      { id: 'euler', label: 'Big straight steps spiral out', controls: ['h'], set: { h: 0.25 } },
      { id: 'over', label: 'Strong friction: no turn', controls: ['gamma'], set: { gamma: 1.5, x0: 2.5, y0: 1 } },
    ] },
  ],
  controls: [
    { title: 'Rule', items: [
      { id: 'k', label: 'Rate k', unit: '', min: -2, max: 1.2, step: 0.05, show: (s) => s.kind === 'growth' },
      { id: 'r', label: 'Growth rate r', unit: '', min: 0.1, max: 3, step: 0.05, show: (s) => s.kind === 'logistic' }, { id: 'K', label: 'Room in the jar K', unit: '', min: 0.5, max: 2.8, step: 0.05, show: (s) => s.kind === 'logistic' },
      { id: 'gamma', label: 'Friction γ', unit: '', min: 0, max: 2, step: 0.01, show: (s) => s.kind === 'oscillator' },
      { id: 'y0', label: 'Start', unit: '', min: 0, max: 2.9, step: 0.05, show: (s) => s.kind === 'growth' || s.kind === 'logistic' }, { id: 'y0', label: 'Start', unit: '', min: -2.9, max: 2.9, step: 0.05, show: (s) => s.kind === 'forced' },
    ] },
    { title: 'Walker: straight steps (Euler)', fold: true, items: [{ id: 'h', label: 'Step h', unit: '', min: 0.05, max: 2, log: true }, { id: 'walk', label: 'Show the walker', type: 'check' }] },
  ],
  plots: [{ id: 'err', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots, scene } = ctx, Z = -2.8, k = createKit(ctx, { floor: Z }), C = k.cases(), at0 = [-3.0, 5.4, -2.2, 2.6];
    const base = (g) => ({ bd: createBoard(k, { parent: g }), arr: k.curve({ parent: g, max: 2600, width: 1.4, color: ARR }), sol: k.curve({ parent: g, max: 1700, width: 1.4, color: SOL }), path: k.curve({ parent: g, max: 1700, width: 3.4, color: SOL }), eu: k.curve({ parent: g, max: 400, width: 2, color: EU }), leaf: k.ball({ parent: g, r: 0.13, color: SOL, shadow: 0 }), man: k.ball({ parent: g, r: 0.12, color: EU, shadow: 0 }), feet: Array.from({ length: 60 }, () => k.ball({ parent: g, r: 0.055, color: EU, shadow: 0 })), lev: k.curve({ parent: g, max: 1, width: 1.4, color: SOL, dashed: true }) });
    const jar = (g) => ({ glass: k.box({ parent: g, color: '--c-ref', opacity: 0.08 }), germ: Array.from({ length: 150 }, () => k.ball({ parent: g, r: 0.085, color: SOL, shadow: 0 })), cap: k.curve({ parent: g, max: 1, width: 2.4, color: GOOD, dashed: true }) });
    C.on('growth logistic', (g) => ({ ...base(g), ...jar(g) }));
    C.on('forced', (g) => ({ ...base(g), air: k.curve({ parent: g, max: 700, width: 2, color: HOT, dashed: true }), tube: k.box({ parent: g, color: '--c-ref', opacity: 0.1 }), red: k.rod({ parent: g, r: 0.17, color: SOL }), bulb: k.ball({ parent: g, r: 0.36, color: SOL, shadow: 0 }), sun: k.block({ parent: g, size: [0.7, 0.12, 0.12], color: HOT }) }));
    C.on('oscillator', (g) => ({ ...base(g), rail: k.block({ parent: g, size: [8.4, 0.9, 0.08], color: '--c-south' }), wall: k.block({ parent: g, size: [0.2, 0.9, 0.9], color: '--c-south' }), sp: k.spring({ parent: g, turns: 12, r: 0.14, color: '--ink' }), m: k.block({ parent: g, size: [0.9, 0.7, 0.6], color: SOL }), v: k.vector('--c-I', 0.045, g) }));
    const knob = createKnob(scene, '--accent', 0.12); k.keep(knob);
    ctx.handles.add({ object: knob.group, axes: 'xz', hint: 'Drag the start', get: () => knob.get(), set: ([x, , z]) => { const s = state, b = range(s); if (s.kind === 'oscillator') s.x0 = clamp(b.x[0] + (x - b.at[0]) / (b.at[1] - b.at[0]) * 6, -2.8, 2.8); s.y0 = clamp(b.y[0] + (z - b.at[2]) / (b.at[3] - b.at[2]) * (b.y[1] - b.y[0]), b.y[0], b.y[1] - 0.1); ctx.requestUpdate(); ctx.panelSync(); } });
    const range = (s) => (s.kind === 'oscillator' ? { x: [-3, 3], y: [-3, 3], at: [-3.8, 3.8, -2.4, 1.6] } : { x: X, y: s.kind === 'forced' || (s.kind === 'growth' && s.k * s.h < -1) ? [-3, 3] : Y, at: at0 });
    // a fixed place in the jar for each germ, filled from the bottom
    const spot = Array.from({ length: 150 }, (_, i) => { const l = Math.floor(i / 15), j = i % 15, q = (n) => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); }; return [-0.62 + (j % 5) * 0.31 + 0.12 * (q(i) - 0.5), -0.35 + Math.floor(j / 5) * 0.35, 0.14 + l * 0.3 + 0.12 * q(i + 300), q(i + 900) * 6.28]; });

    const draw = (S, t) => {
      const s = state, sys = s.kind === 'oscillator', M = KINDS[s.kind], F = M.F(s), p0 = [sys ? s.x0 : 0, s.y0], q = { ...s, x0: 0 }, bd = range(s), B = S.bd.place(bd, { titles: sys ? ['position x', 'speed v'] : ['time', { growth: 'amount y', logistic: 'amount y', forced: 'temperature' }[s.kind]] }), T = sys ? 12.566 : 8, now = clamp((t % W) / (W - 2)) * T, sx = B.sx, sz = B.sz;
      const seg = [], nx = 17, ny = sys ? 13 : 10; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = bd.x[0] + (bd.x[1] - bd.x[0]) * (i + 0.5) / nx, y = bd.y[0] + (bd.y[1] - bd.y[0]) * (j + 0.5) / ny, [a, b] = F(x, y), dx = a * sx, dz = b * sz, L = Math.hypot(dx, dz); if (L < 1e-3) continue; const u = 0.17 * dx / L, w = 0.17 * dz / L, [cx, cy, cz] = B.at(x, y, 0.03), ex = cx + u, ez = cz + w; seg.push(cx - u, cy, cz - w, ex, cy, ez, ex, cy, ez, ex - 0.6 * u + 0.35 * w, cy, ez - 0.6 * w - 0.35 * u, ex, cy, ez, ex - 0.6 * u - 0.35 * w, cy, ez - 0.6 * w + 0.35 * u); } S.arr.segments(seg);
      const all = rk4(F, p0, 0.01, Math.ceil(T / 0.01)), n = Math.min(all.length - 1, Math.round(now / 0.01)), p = all[n], out = !B.inside(p); S.sol.segments(B.path(all, 0.05)); S.path.segments(B.path(all.slice(0, n + 1), 0.07)); S.leaf.show(!out); if (!out) S.leaf.set(...B.at(...p, 0.12)).glow(0.5);
      const E = euler(F, p0, s.h, Math.ceil(T / s.h)), e = Math.min(E.length - 1, Math.floor(now / s.h)), f = Math.min(1, now / s.h - e), en = E[Math.min(E.length - 1, e + 1)], m = [E[e][0] + f * (en[0] - E[e][0]), E[e][1] + f * (en[1] - E[e][1])], walk = [...E.slice(0, e + 1), m]; S.eu.object.visible = s.walk; if (s.walk) S.eu.segments(B.path(walk, 0.1)); S.man.show(s.walk && B.inside(m)); if (s.walk && B.inside(m)) S.man.set(...B.at(...m, 0.14)); S.feet.forEach((b, i) => { const on = s.walk && i <= e && i < E.length && E.length <= 60 && B.inside(E[i]); b.show(on); if (on) b.set(...B.at(...E[i], 0.11)); }); knob.group.visible = true; knob.set(B.at(...p0, 0.18));
      const y = clamp(p[1], ...bd.y), H = (v) => B.at(0, v)[2];
      if (s.kind === 'growth' || s.kind === 'logistic') { const c = Math.round(clamp(y / 3) * 150), jx = -5.1; S.glass.set(jx - 0.9, jx + 0.9, -0.6, 0.6, H(0), H(3)); S.germ.forEach((b, i) => { const on = i < c; b.show(on); if (on) { const [a, d, h, ph] = spot[i]; b.set(jx + a + 0.04 * Math.sin(3 * t + ph), d, H(0) + h * (H(3) - H(0)) / 3.1 + 0.03 * Math.cos(2.3 * t + ph)); } }); S.lev.segments(out ? [] : [jx + 0.9, -0.1, H(y), ...B.at(p[0], y, 0.1)]); if (s.kind === 'logistic') { S.cap.segments([jx - 1, -0.62, H(s.K), 5.4, -0.12, H(s.K)]); k.say('K', `room for K = ${fmt(s.K)}`, 4.4, -0.12, H(s.K) + 0.2, GOOD); } else { S.cap.segments([]); k.say('K', ''); } k.say('j', out ? 'too many: out of the picture' : `y = ${fmt(p[1])}`, jx, -0.6, H(0) - 0.25, SOL); }
      if (s.kind === 'forced') { S.air.segments(B.fn(Math.cos, 0.04)); const jx = -5.0, a = Math.cos(now); S.tube.set(jx - 0.24, jx + 0.24, -0.24, 0.24, H(-3), H(3)); S.bulb.set(jx, 0, H(-3) - 0.2); S.red.between([jx, 0, H(-3)], [jx, 0, H(y)]); S.sun.set(jx + 0.62, -0.1, H(a)); S.lev.segments([jx + 0.24, -0.1, H(y), ...B.at(p[0], y, 0.1)]); k.say('j', 'thermometer', jx - 0.2, 0, H(3) + 0.25, SOL); k.say('K', 'air', jx + 1.2, -0.1, H(a) + 0.22, HOT); }
      if (sys) { const zr = 2.35, xb = B.at(p[0], 0)[0]; S.rail.set(0, 0, zr - 0.35); S.wall.set(-4.9, 0, zr + 0.1); S.rail.mesh.scale.x = 1.18; S.m.set(xb, 0, zr); S.sp.between([-4.8, 0, zr], [xb - 0.45, 0, zr]); S.lev.segments([xb, -0.36, zr - 0.3, ...B.at(...p, 0.12)]); S.v.set([xb, -0.2, zr + 0.5], [Math.sign(p[1]) || 1, 0, 0], Math.min(2, Math.abs(p[1]) * 0.6)); k.say('j', Math.abs(p[1]) > 0.2 ? 'speed' : '', xb + Math.sign(p[1]) * 0.5, -0.2, zr + 0.78, '--c-I'); k.say('K', ''); }
      const rate = F(...p)[1]; hud.set('a', { growth: `y′ = ${fmt(s.k)} · y = ${fmt(s.k)} · ${fmt(p[1])} = ${fmt(rate)}`, logistic: `y′ = r · y · (1 − y/K) = ${fmt(s.r)} · ${fmt(p[1])} · ${fmt(1 - p[1] / s.K)} = ${fmt(rate)}`, forced: `y′ = air − thermometer = ${fmt(Math.cos(now))} − (${fmt(p[1])}) = ${fmt(rate)}`, oscillator: `x′ = v = ${fmt(p[1])};  v′ = −x${s.gamma ? ' − 2γv' : ''} = ${fmt(rate)}` }[s.kind]);
      if (sys) { const en0 = (v) => v[0] ** 2 + v[1] ** 2, a = en0(E.at(-1)) / en0(p0), b = en0(all.at(-1)) / en0(p0); hud.set('b', s.walk ? `energy after two turns: ×${fmt(b, 2)} for the leaf, ×${fmt(a, 2)} for the walker in steps of ${fmt(s.h)}` : '', a > 1.5 * b + 0.1 ? 'bad' : ''); plots.err.draw({ xlim: [0, T], cursor: now, series: [{ x: all.map((_, i) => i * 0.01), y: all.map((v) => v[0]), color: SOL, label: 'position (time)' }, { x: all.map((_, i) => i * 0.01), y: all.map((v) => v[1]), color: '--c-I', label: 'speed vs time' }] }); }
      else { const ex = M.exact(q), i = Math.min(E.length - 1, Math.max(1, Math.floor(4 / s.h))), [xe, ye] = E[i], d = Math.abs(ye - ex(xe)); hud.set('b', s.walk ? `at time ${fmt(xe)}: leaf ${fmt(ex(xe))}, walker ${fmt(ye)}, off by ${fmt(d, 2)}` : '', d < 0.05 ? 'good' : d > 0.5 ? 'bad' : ''); const P = E.filter(([x]) => x <= 8.001); plots.err.draw({ xlim: [0, 8], cursor: now, series: [{ x: P.map((v) => v[0]), y: P.map(([x, v]) => v - ex(x)), color: EU, label: 'walker minus leaf vs time' }, { x: [0, 8], y: [0, 0], color: '--c-ref' }] }); }
    };
    return C.run({ growth: draw, logistic: draw, forced: draw, oscillator: draw }, { growth: W, logistic: W, forced: W, oscillator: W });
  },
};
