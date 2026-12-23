// One joint carries a glass of water from one angle to another. How the speed is planned decides whether the water stays in.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createCircuit } from '../../lib/viz/circuit.js';
import { trapezoidal } from '../kin/model.js';
import { LAW, slosh, SPILL } from './model.js';
import { arm, arrow, DEG, keep, lin, path, ring, view } from '../scene.js';

const V = view(-2.9, 0.05, 2.15), D = 9, REST = 1.2, DT = 0.002, NAME = { trap: 'trapezoid', cubic: 'cubic', quintic: 'quintic' }, COL = { trap: '--c-I', cubic: '--c-B', quintic: '--c-v' };

export default {
  id: 'trajectory', title: 'Trajectories', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { qi: 0, qf: 90, tf: 2, vc: 60, law: 'trap' },
  cases: [
    { id: 'trap', label: 'Trapezoidal profile', controls: ['qi', 'qf', 'tf', 'vc'], idea: 'The simplest plan: speed up, cruise, brake. The glass on the hand feels every sudden change of push, and that is what spills the water.', set: { qi: 0, qf: 90, tf: 2, vc: 60, law: 'trap' }, examples: [
      { id: 'triangle', label: 'Fastest cruise: a triangle', set: { vc: 90 } },
      { id: 'slowcruise', label: 'Barely fast enough: a jolt', set: { vc: 46 } },
      { id: 'bad', label: 'Too slow to arrive in time', set: { vc: 40 } },
    ] },
    { id: 'poly', label: 'Polynomials', controls: ['law', 'qi', 'qf', 'tf'], idea: 'Let one smooth curve plan the whole move. The cubic still starts with a jolt; the quintic lets the push grow from nothing, and the water stays in.', set: { qi: 0, qf: 90, tf: 2, law: 'cubic' }, examples: [
      { id: 'quintic', label: 'Quintic: smooth acceleration', set: { law: 'quintic' } },
      { id: 'trapcmp', label: 'Trapezoid with the same time', set: { law: 'trap', vc: 67.5 } },
    ] },
  ],
  controls: [
    { title: 'Move one joint', items: [
      { id: 'qi', label: 'From q_i', unit: '°', min: -90, max: 90, step: 1 }, { id: 'qf', label: 'To q_f', unit: '°', min: -90, max: 180, step: 1 },
      { id: 'tf', label: 'In time t_f', unit: 's', min: 0.5, max: 5, step: 0.1 },
      { id: 'vc', label: 'Cruise speed q̇_c', unit: '°/s', min: 5, max: 400, step: 1, show: (s) => s.law === 'trap' },
      { id: 'law', label: 'Law', type: 'segmented', options: [['trap', 'Trapezoid'], ['cubic', 'Cubic'], ['quintic', 'Quintic']], show: (s) => s.case === 'poly' },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.7 }), C = k.cases(), once = keep(); C.on('trap poly', (g) => ({ c: createCircuit(k, { parent: g, blocks: 160 }) }));
    const run = (S, t) => {
      const { qi, qf, tf, vc } = state, law = state.case === 'trap' ? 'trap' : state.law, d = qf - qi, sg = Math.sign(d) || 1, T = tf + REST, now = T * t / D, ok = law !== 'trap' || trapezoidal(qi, qf, vc, tf, 0).ok, f = (x) => (ok ? LAW[law](qi, qf, vc, tf, x) : { q: qi, v: 0, a: 0 }), key = `${law},${qi},${qf},${tf},${vc}`, W = once(key, () => { const w = slosh((x) => f(x).a * DEG, T, DT), big = Math.max(...w.map(Math.abs)); return { w, big, drops: w.map((v, i) => [i * DT, v]).filter(([, v], i) => Math.abs(v) > SPILL && i % 12 === 0) }; }), s = f(now), i = Math.min(W.w.length - 1, Math.round(now / DT)), tilt = W.w[i], c = S.c; c.begin();
      // from above: the arm, its track coloured by what the motor does, and the glass
      const [bx, bz] = V.at([0, 0]), R = V.u; if (ok && d) lin(0, tf, 61).slice(1).forEach((x) => { const p = f(x - tf / 60), a = f(x - tf / 120).a * sg, col = a > 1 ? '--c-v' : a < -1 ? '--c-north' : '--c-B'; path(c, ring(bx, bz, R + 0.32, p.q * DEG, f(x).q * DEG, 1), col, 0.045, 0.2); }); else path(c, ring(bx, bz, R + 0.32, qi * DEG, qf * DEG), '--c-ref', 0.03, 0.2); for (const q of [qi, qf]) path(c, [ring(bx, bz, 0.3, q * DEG, q * DEG, 1)[0], ring(bx, bz, R + 0.5, q * DEG, q * DEG, 1)[0]], '--c-ref', 0.012, 0.3); arm(c, V, [1], [s.q * DEG], { base: false, grip: 0.25 }); const g = V.at([Math.cos(s.q * DEG), Math.sin(s.q * DEG)]); c.tube([g[0], 0.1, g[1]], [g[0], -0.35, g[1]], 0.2, '--c-ref'); c.tube([g[0], -0.35, g[1]], [g[0], -0.37, g[1]], 0.165, '--c-B'); c.text('seen from above', -5.7, 2.6, '', 0); if (Math.abs(s.a) > 0.5) { const n = [-Math.sin(s.q * DEG), Math.cos(s.q * DEG)], l = clamp(s.a / 150, -1, 1) * 0.9; arrow(c, g, [g[0] + n[0] * l, g[1] + n[1] * l], s.a * sg > 0 ? '--c-v' : '--c-north', 0.04, -0.5); }
      // from the side: the glass moves to the right; the water stands square to what it feels
      const X = 3.6, Z = -1.5, w = 1.5, h = 2.5, lv = 1.62, sl = Math.tan(clamp(-tilt * sg, -1.1, 1.1)), n = 44; for (let j = 0; j < n; j++) { const x = (j + 0.5) / n * w - w / 2, top = clamp(lv + x * sl, 0.03, h); c.block([X + x, 0, Z + top / 2], w / n * 1.05, 0.5, top, '--c-B'); } const wall = '--c-ref'; c.tube([X - w / 2 - 0.05, 0, Z], [X - w / 2 - 0.05, 0, Z + h], 0.045, wall); c.tube([X + w / 2 + 0.05, 0, Z], [X + w / 2 + 0.05, 0, Z + h], 0.045, wall); c.tube([X - w / 2 - 0.05, 0, Z], [X + w / 2 + 0.05, 0, Z], 0.06, wall); c.block([X, 0, Z - 0.15], 2.3, 0.6, 0.16, '--c-south');
      let lost = 0; for (const [t0, v] of W.drops) { const u = (now - t0) * 1.6; if (u < 0) continue; lost++; const e = -Math.sign(v) * sg, r = (t0 * 977) % 1, x = X + e * (w / 2 + 0.1 + (0.5 + 0.8 * r) * u), z = Z + h + (0.7 + 0.8 * r) * u - 3.2 * u * u; if (z > Z - 0.2) c.ball([x, -0.2 + 0.3 * r, z], 0.05 + 0.04 * r, '--c-B'); else if (lost < 60) c.ball([X + e * (w / 2 + 0.35 + 0.7 * r), 0.3 * r, Z - 0.24], 0.05, '--c-B'); }
      c.text('the glass from the side, moving to the right', X, 2.6).text(lost ? 'spilled' : '', X, 1.4, '--c-north'); if (Math.abs(s.a) > 0.5) { const l = clamp(s.a * sg / 150, -1, 1) * 1.1; arrow(c, [X, Z - 0.5], [X + l, Z - 0.5], l > 0 ? '--c-v' : '--c-north', 0.045, 0); c.text(l > 0 ? 'speeding up' : 'braking', X, Z - 0.82, l > 0 ? '--c-v' : '--c-north'); } c.end();
      const ts = lin(0, T, 400), Q = ts.map(f), av = Math.abs(d) / tf; plots.a.draw({ xlim: [0, T], ylim: d < 0 ? [-2.2 * av - 1, 5] : [-5, 2.2 * av + 1], cursor: now, series: [{ x: ts, y: Q.map((q) => q.v), color: COL[law], label: 'speed (°/s) vs time (s)' }, ...(law === 'trap' ? [1, 2].map((m) => ({ x: [0, T], y: [m * av * sg, m * av * sg], color: '--ink-dim', dash: [5, 4], label: m > 1 ? '' : 'slowest and fastest cruise' })) : [])] }); plots.b.draw({ xlim: [0, T], cursor: now, series: [{ x: ts, y: Q.map((q) => q.a), color: '--c-E', label: 'push, or acceleration (°/s²) vs time (s)' }], ...(ok ? {} : { ylim: [-1, 1] }) });
      const spill = W.big > SPILL, deg = fmt(W.big / DEG); if (!ok) { hud.set('a', `${fmt(vc)} °/s is ${vc <= av ? `too slow: even without speeding up and braking it covers only ${fmt(vc * tf)}° in ${fmt(tf)} s` : 'too fast: there is no time left to reach it and brake'}`, 'bad'); hud.set('b', `The cruise speed must be more than Δq/t = ${fmt(av)} °/s, and at most twice that, ${fmt(2 * av)} °/s.`); return; }
      const pk = Math.max(...Q.map((q) => Math.abs(q.v))), pa = Math.max(...Q.map((q) => Math.abs(q.a))), tc = tf - Math.abs(d) / vc; hud.set('a', `The water tips by up to ${deg}°; it reaches the rim at 20°: ${spill ? 'it spills' : 'it stays in'}`, spill ? 'bad' : 'good'); hud.set('b', law === 'trap' ? `Speed up for t = ${fmt(tf)} − ${fmt(Math.abs(d))}/${fmt(vc)} = ${fmt(tc)} s at ${fmt(vc / tc)} °/s², cruise at ${fmt(vc)} °/s, brake the same way. The push changes at once, and the water swings to twice its new slope. Shown ${fmt(D / T, 2)} times slower.` : `${law === 'cubic' ? 'q = Δq·(3s² − 2s³), with s = t/t_f: the push starts at its full' : 'q = Δq·(10s³ − 15s⁴ + 6s⁵): the push starts from zero and never jumps. It reaches'} ${fmt(pa)} °/s²; top speed ${fmt(pk)} °/s. Shown ${fmt(D / T, 2)} times slower.`);
    };
    return C.run({ trap: run, poly: run }, { trap: (s) => (s.qi !== s.qf && trapezoidal(s.qi, s.qf, s.vc, s.tf, 0).ok ? D : 0), poly: (s) => (s.qi !== s.qf ? D : 0) });
  },
};
