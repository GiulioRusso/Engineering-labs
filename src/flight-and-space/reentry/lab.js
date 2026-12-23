// Atmospheric entry: a capsule meets the air, glows, slows down, burns if too steep and skips out if too shallow.
import { createKit, KITCAMS, clamp, fmt } from '../../lib/viz/kit.js';
import { createCapsule, createFlame, createAir } from '../models.js';
import { entry, H } from './model.js';

const PATH = '--c-I', HOT = '--c-north', BACK = '--c-F', GOOD = '--c-v', DIM = '--c-ref', X0 = -5.3, Z0 = -2.4, ZS = 5 / 125e3;

export default {
  id: 'reentry', title: 'Atmospheric entry', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: 11,
  defaults: { v0: 7800, gam0: -1.5, beta: 300, LD: 0 },
  cases: [
    { id: 'entry', label: 'Entry', idea: 'A capsule brakes on the air itself, and its speed turns into heat. Come in too steeply and it is crushed; too flat, and it bounces back into space.', plots: ['g', 'q'], examples: [
      { id: 'lifting', label: 'With lift (L/D = 0.3)', controls: ['LD'], set: { LD: 0.3 } },
      { id: 'steep', label: 'Steep: −20°', controls: ['gam0'], set: { gam0: -20 } },
      { id: 'lunar', label: 'Back from the Moon: 11 km/s', controls: ['gam0'], set: { v0: 11000, gam0: -6.5 } },
      { id: 'skip', label: 'Too shallow: skips out', controls: ['gam0'], set: { v0: 11000, gam0: -5 } },
      { id: 'apollo', label: 'Moon return with lift', controls: ['gam0', 'LD'], set: { v0: 11000, gam0: -7.5, LD: 0.3 } },
      { id: 'dense', label: 'Dense capsule: β = 3000', controls: ['beta'], set: { gam0: -6, beta: 3000 } },
    ] },
  ],
  controls: [
    { title: 'Entry at 120 km', items: [{ id: 'gam0', label: 'Angle to the horizon', unit: '°', min: -30, max: -0.5, step: 0.1 }, { id: 'v0', label: 'Speed', unit: 'km/s', k: 1e-3, min: 6000, max: 13000, step: 100 }] },
    { title: 'More: the capsule', fold: true, items: [{ id: 'beta', label: 'Mass per area β = m/(C_D A)', unit: 'kg/m²', min: 50, max: 5000, log: true }, { id: 'LD', label: 'Lift / drag (lift up)', unit: '', min: 0, max: 0.5, step: 0.01 }] },
  ],
  plots: ['g', 'q'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -3 }), C = k.cases(); let memo = {};
    C.on('entry', (g) => ({ air: createAir(k, { parent: g, H }), cap: k.keep(createCapsule(g)), glow: createFlame(k, { parent: g }), all: k.curve({ parent: g, max: 420, width: 1.4, color: DIM }), done: k.curve({ parent: g, max: 420, width: 3, color: PATH }), stop: k.vector(BACK, 0.06, g), rule: k.curve({ parent: g, max: 20, width: 1.4, color: DIM }) }));
    return C.run({
      entry(S, t) {
        const key = JSON.stringify([state.v0, state.gam0, state.beta, state.LD]); if (memo.key !== key) memo = { key, R: entry({ v0: state.v0, gam0: state.gam0, beta: state.beta, LD: state.LD }) };
        const { out, peakG, peakQ, Q, skipped, end } = memo.R, T = end.t, u = clamp((t - 0.4) / 9.4), i = Math.min(out.length - 1, Math.floor(u * (out.length - 1))), p = out[i], X = 9.6 / Math.max(300e3, end.s), at = (o) => [X0 + o.s * X, 0, Z0 + o.h * ZS], hop = Math.max(1, Math.floor(out.length / 400)), path = out.filter((_, j) => j % hop === 0);
        S.air.paint('entry', [-5.8, 5.8, -2.75, 2.95], (_, z) => (z - Z0) / ZS); S.all.set(path.flatMap(at)); S.done.set([...path.slice(0, Math.max(2, Math.floor(i / hop))).flatMap(at), ...at(p)]);
        const q = at(p), nx = out[Math.min(out.length - 1, i + 40)], pv = out[Math.max(0, i - 40)], a = Math.atan2((nx.h - pv.h) * ZS, (nx.s - pv.s) * X || 1e-9), heat = clamp(p.q / 1.2e6), dir = [Math.cos(a), 0, Math.sin(a)], low = p.v < 400 || i === out.length - 1; S.cap.set(q[0], -0.4, q[2], a, 0.62); S.cap.heat(heat); S.glow.set([q[0] + 0.12 * dir[0], -0.3, q[2] + 0.12 * dir[2]], [-dir[0], 0, -dir[2]], 2.4 * heat, 0.05 + 0.3 * heat, t);
        const L = Math.min(2.6, p.a * 0.2); S.stop.set([q[0], -0.8, q[2]], [-dir[0], 0, -dir[2]], L < 0.12 ? 0 : L); k.say('g', p.a > 0.6 && !low ? `braking ${fmt(p.a, 2)} g` : '', q[0] - dir[0] * L * 0.5 + 0.5, -0.8, q[2] - dir[2] * L * 0.5 + 0.55, BACK); k.say('v', low && !skipped ? `${fmt(p.v)} m/s: parachute` : `${fmt(p.v / 1e3)} km/s`, q[0] + (low ? 0.4 : 0), -0.8, q[2] + (low ? 0.6 : -0.55), PATH);
        const s = []; for (const h of [0, 40, 80, 120]) { const z = Z0 + h * 1e3 * ZS; s.push(-5.8, -0.2, z, -5.5, -0.2, z); k.say(`h${h}`, `${h} km`, -5.2, -0.2, z + (h ? 0 : 0.16)); } S.rule.segments(s); k.say('l', `${fmt(end.s / 1e3)} km`, Math.min(5, X0 + end.s * X), 0, Z0 - 0.2); k.say('top', 'the air begins to bite here', -3.9, 0, Z0 + 62e3 * ZS);
        const x = path.map((o) => o.t); plots.g.draw({ xlim: [0, T], ylim: [0, Math.max(12, peakG * 1.1)], cursor: p.t, series: [{ x, y: path.map((o) => o.a), color: BACK, label: 'braking (g) vs time (s)' }, { x: [0, T], y: [10, 10], color: HOT, dash: [5, 4], label: 'hard for people' }] }); plots.q.draw({ xlim: [0, T], cursor: p.t, series: [{ x, y: path.map((o) => o.q / 1e6), color: HOT, label: 'heating at the nose (MW/m²) vs time (s)' }] });
        hud.set('a', skipped ? `Too shallow: it bounces off the air and flies away at ${fmt(end.v / 1e3)} km/s` : peakG > 12 ? `Too steep: it brakes at up to ${fmt(peakG)} g, far more than people survive for long` : `Safe: at most ${fmt(peakG)} g, and ${fmt(peakQ / 1e6)} MW/m² on the heat shield`, skipped || peakG > 12 ? 'bad' : 'good');
        hud.set('b', `Now ${fmt(p.h / 1e3)} km high. The whole entry takes ${fmt(T)} s and leaves ${fmt(Q / 1e6)} MJ/m² of heat. Shown ${fmt(T / 9.4, 2)} times faster, heights drawn ${fmt(ZS / X, 2)} times bigger.`);
      },
    }, { entry: 11 });
  },
};
