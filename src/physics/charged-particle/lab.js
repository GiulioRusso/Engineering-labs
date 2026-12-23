// A charged particle in a magnetic field: seen along the field it runs round a circle, from the side it is a helix;
// an electric field makes the circles slide sideways, or stretches the helix.
import { createKit, KITCAMS, fmt, samples } from '../../lib/viz/kit.js';
import { si } from '../../lib/ui/format.js';
import { createArrow, createFlow, G as GOOD, B, E, I, F, DIM } from '../scene.js';
import { boris, gyro, larmor, drift, SPECIES } from './model.js';

const SPT = 200, TURNS = { particle: 3, helix: 3, drift: 5, parallel: 2 }, SEC = 2.6, DEG = 180 / Math.PI;

export default {
  id: 'charged-particle', title: 'Charged particle in E and B', size: 6, plain: true, cam: 'map',
  cameras: { ...KITCAMS, along: { pos: [5, -13, 5], target: [0, 0, 0] } }, duration: 8,
  defaults: { species: 'proton', v: 1e4, pitch: Math.PI / 2, B: 1e-3, Ex: 0, Ez: 0, anti: false },
  cases: [
    { id: 'particle', label: 'Particle', idea: 'The magnetic force always pushes sideways, never forward. So the particle never gets faster: it only turns, all the time, and runs round a circle.', plots: [], controls: ['v', 'B', 'species'], set: {}, examples: [
      { id: 'strong-b', label: 'Stronger B: tighter, faster', set: { B: 3e-3 } },
      { id: 'speed', label: 'Faster particle: same period', set: { v: 3e4 } },
      { id: 'anti', label: 'Opposite charge: other way', set: { anti: true } },
      { id: 'electron', label: 'An electron', set: { species: 'electron', v: 3e6 } },
    ] },
    { id: 'helix', label: 'Helix', cam: 'along', idea: 'The field does nothing to the motion along it. The particle turns and moves on at the same time: a helix wound round a field line.', plots: [], controls: ['pitch', 'v', 'B'], set: { pitch: Math.PI / 3 }, examples: [
      { id: 'shallow', label: 'Almost along B', set: { pitch: 0.3 } },
    ] },
    { id: 'drift', label: 'E×B drift', idea: 'Add an electric field. On the way up the particle gets faster and turns wide; on the way down it gets slower and turns tight. The circle never closes, and the particle slides sideways.', plots: [], controls: ['Ex', 'B'], set: { Ex: 1, v: 4e3 }, examples: [
      { id: 'pair', label: 'Same drift for ±q', controls: ['Ex', 'anti'], set: { anti: true } },
      { id: 'strong-e', label: 'Stronger E: faster drift', set: { Ex: 3 } },
    ] },
    { id: 'parallel', label: 'E along B', cam: 'along', idea: 'An electric field along B simply pushes the particle down the line, faster and faster, while the turning goes on as before: the helix stretches.', plots: ['ke'], controls: ['Ez', 'pitch'], set: { Ez: 2 }, examples: [
      { id: 'brake', label: 'E against: slows, turns back', set: { Ez: -2, pitch: 1.2 } },
    ] },
  ],
  controls: [
    { title: 'Particle', items: [
      { id: 'v', label: 'Speed', unit: 'm/s', min: 1e3, max: 1e7, log: true },
      { id: 'pitch', label: 'Angle between v and B', unit: '°', k: DEG, min: 0.05, max: Math.PI / 2, step: Math.PI / 180, show: (s) => s.case === 'helix' || s.case === 'parallel' },
      { id: 'species', label: 'Particle', type: 'segmented', options: Object.entries(SPECIES).map(([k, v]) => [k, v.label]) },
      { id: 'anti', label: 'Opposite charge too', type: 'check', show: (s) => s.case !== 'parallel' && s.case !== 'helix' },
    ] },
    { title: 'Fields', items: [
      { id: 'B', label: 'Magnetic field B', unit: 'mT', k: 1e3, min: 1e-4, max: 1e-2, log: true },
      { id: 'Ex', label: 'Electric field E (across B)', unit: 'V/m', min: 0, max: 20, step: 0.1, show: (s) => s.case === 'drift' },
      { id: 'Ez', label: 'Electric field E (along B)', unit: 'V/m', min: -20, max: 20, step: 0.1, show: (s) => s.case === 'parallel' },
    ] },
  ],
  plots: [{ id: 'ke', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, time, hud, plots } = ctx, k = createKit(ctx, { floor: -2.2 }), C = k.cases(); let P = null, M = null, sp = null, dt = 1, T = 1, K = 1, at = [0, 0, 0];
    const parts = (g) => ({ path: [I, F].map((c) => k.curve({ parent: g, max: 1100, width: 3.4, color: c })), ball: [I, F].map((c) => k.ball({ parent: g, r: 0.2, color: c })), v: createArrow(k, { parent: g, color: GOOD, id: 'v', r: 0.055 }), f: createArrow(k, { parent: g, color: E, id: 'f', r: 0.055 }), bar: k.curve({ parent: g, max: 6, width: 2, color: '--ink' }) });
    C.on('particle drift', (g) => ({ ...parts(g), spots: Array.from({ length: 45 }, () => k.ball({ parent: g, r: 0.045, color: B, shadow: 0 })), rings: k.curve({ parent: g, max: 45 * 16, width: 1.5, color: B, opacity: 0.6 }), ef: createFlow(k, { parent: g, color: E, opacity: 0.35, gap: 1.6 }), slide: createArrow(k, { parent: g, color: DIM, id: 'd', r: 0.07 }) }));
    C.on('helix parallel', (g) => ({ ...parts(g), bf: createFlow(k, { parent: g, color: B, gap: 1.6 }), ef: createArrow(k, { parent: g, color: E, id: 'E', r: 0.08 }) }));
    const flat = () => state.case === 'particle' || state.case === 'drift';
    // where a place (m) is drawn: seen along B, or with B to the right
    const put = (p) => { const q = p.map((v, i) => (v - at[i]) * K); return flat() ? [-q[1], q[0], 0.2] : [q[2], q[0], q[1] + 0.2]; }, turn = (p) => (flat() ? [-p[1], p[0], 0] : [p[2], p[0], p[1]]);
    const configure = () => {
      sp = SPECIES[state.species]; const n = TURNS[state.case], ang = flat() ? Math.PI / 2 : state.pitch; T = 2 * Math.PI / gyro(sp.q, sp.m, state.B); dt = T / SPT;
      const run = (q) => boris({ q, m: sp.m, E: [state.case === 'drift' ? state.Ex : 0, 0, state.case === 'parallel' ? state.Ez : 0], B: [0, 0, state.B], v0: [0, state.v * Math.sin(ang), state.v * Math.cos(ang)], dt, steps: SPT * n });
      P = run(sp.q); M = state.anti && flat() ? run(-sp.q) : null; const all = [...P.x, ...(M ? M.x : [])], lo = [0, 1, 2].map((i) => Math.min(...all.map((p) => p[i]))), hi = [0, 1, 2].map((i) => Math.max(...all.map((p) => p[i]))); at = lo.map((v, i) => (v + hi[i]) / 2);
      const wide = Math.max(...hi.map((v, i) => v - lo[i])), high = flat() ? hi[0] - lo[0] : 0; K = { particle: 10.5, drift: 20, helix: 7.5, parallel: 4.5 }[state.case]; while (wide * K > (state.case === 'particle' ? 7 : 9.5) || high * K > 7) K /= 2; while (wide * K < 0.7) K *= 10; // the scale changes in jumps, so that a wider circle also looks wider
      time.scale = T / SEC; ctx.setClock(T * n);
    };
    const common = (S, t) => {
      const i = Math.min(P.x.length - 1, Math.floor(t / dt)), v = P.v[i], e = [state.case === 'drift' ? state.Ex : 0, 0, state.case === 'parallel' ? state.Ez : 0], f = [e[0] + v[1] * state.B, e[1] - v[0] * state.B, e[2]].map((x) => x * sp.q), vmax = Math.max(...P.v.map((q) => Math.hypot(...q))), p = put(P.x[i]);
      [P, M].forEach((r, j) => { const on = !!r; S.path[j].object.visible = on; S.ball[j].show(on); if (!on) return; const q = []; for (let a = 0; a <= i; a += 2) q.push(...put(r.x[a])); q.push(...put(r.x[i])); if (q.length > 3) S.path[j].set(q); S.ball[j].set(...put(r.x[i])).glow(0.35); });
      const sp0 = Math.hypot(...v); S.v.set(p, turn(v), 0.35 + 1 * sp0 / vmax, 'v'); S.f.set(p, turn(f), 1, 'force'); k.say('c0', M ? '+' : '', ...put(P.x[i]).map((x, a) => x + (a === 2 ? 0.3 : 0)), 'white'); if (M) k.say('c1', '−', ...put(M.x[i]).map((x, a) => x + (a === 2 ? 0.3 : 0)), 'white');
      let m = 10 ** Math.round(Math.log10(1.4 / K)); if (m * K > 2.6) m /= 2; const x0 = -5.6, y0 = flat() ? -3.1 : 0, z0 = flat() ? 0.1 : -2.1; S.bar.segments([x0, y0, z0, x0 + m * K, y0, z0, ...[x0, x0 + m * K].flatMap((x) => (flat() ? [x, y0 - 0.1, z0, x, y0 + 0.1, z0] : [x, y0, z0 - 0.1, x, y0, z0 + 0.1]))]); k.say('bar', si(m, 'm'), x0 + m * K / 2, y0 + (flat() ? 0.25 : 0), z0 + (flat() ? 0 : 0.25)); return { i, v, sp0 };
    };
    const board = (S) => { const q = []; for (let a = 0, n = 0; a < 9; a++) for (let b = 0; b < 5; b++, n++) { const x = -5.6 + 1.4 * a, y = -2.6 + 1.3 * b; S.spots[n].set(x, y, -0.6); for (let j = 0; j < 14; j++) for (const w of [j, j + 1]) q.push(x + 0.13 * Math.cos(w * Math.PI / 7), y + 0.13 * Math.sin(w * Math.PI / 7), -0.6); } S.rings.segments(q); k.say('B', 'B points at you', 4.9, 2.95, 0, B); };
    const draw = {
      particle(S, t) { board(S); S.ef.show(false); S.slide.set([0, 0, 0], [1, 0, 0], 0); const s = common(S, t), r = larmor(sp.m, state.v, sp.q, state.B); hud.set('a', `Circle of radius ${si(r, 'm')}, one turn in ${si(T, 's')}`, 'good'); hud.set('b', `r = mv/(qB), T = 2πm/(qB): twice the speed makes the circle twice as big, and the turn takes the same time. The speed stays ${si(s.sp0, 'm/s')}. Slowed down ${fmt(SEC / T, 2)} times.`); },
      drift(S, t) {
        board(S); S.ef.set(samples(-4.9, 4.9, 6).map((x) => samples(-3.2, 3.2, 12).flatMap((y) => [x, y, -0.4]))); S.ef.run(t / T * 0.5, 1); k.say('Ef', 'E', 5.2, -3, 0, E); const s = common(S, t), vd = Math.hypot(...drift([state.Ex, 0, 0], [0, 0, state.B])), i = s.i; S.slide.set([-1, -3.35, 0.1], [1, 0, 0], state.Ex ? 2 : 0, 'slides this way', 1.1);
        const m = i >= SPT ? Math.hypot(P.x[i][0] - P.x[i - SPT][0], P.x[i][1] - P.x[i - SPT][1]) / (SPT * dt) : NaN; hud.set('a', `Slides at E/B = ${fmt(state.Ex)}/${fmt(state.B)} = ${si(vd, 'm/s')}${Number.isFinite(m) ? `; measured over the last turn: ${si(m, 'm/s')}` : ''}`, 'good'); hud.set('b', `Neither the charge nor the mass is in E/B: positive and negative particles turn opposite ways and drift together. Speed now ${si(s.sp0, 'm/s')}.`);
      },
      helix(S, t) { lines(S, t); S.ef.set([0, 0, 0], [1, 0, 0], 0); common(S, t); const vz = state.v * Math.cos(state.pitch), vp = state.v * Math.sin(state.pitch); hud.set('a', `Each turn: a circle of radius ${si(larmor(sp.m, vp, sp.q, state.B), 'm')} and a step of ${si(vz * T, 'm')} forward`, 'good'); hud.set('b', `Across B: v·sin θ = ${si(vp, 'm/s')} makes the circle. Along B: v·cos θ = ${si(vz, 'm/s')}, for one turn of ${si(T, 's')}, makes the step.`); },
      parallel(S, t) {
        lines(S, t); S.ef.set([-1.5, 0, 2.4], [Math.sign(state.Ez) || 1, 0, 0], state.Ez ? 1.8 : 0, 'E'); const s = common(S, t), eV = 1.602176634e-19, x = [], y = []; for (let j = 0; j < P.v.length; j += 4) { x.push(j * dt * 1e6); y.push(0.5 * sp.m * P.v[j].reduce((a, q) => a + q * q, 0) / eV); } plots.ke.draw({ xlim: [0, x.at(-1)], cursor: t * 1e6, series: [{ x, y, color: E, label: 'kinetic energy (eV) vs time (µs)' }] });
        hud.set('a', `Along B: ${si(s.v[2], 'm/s')} now, ${state.Ez > 0 ? 'and rising' : state.Ez < 0 ? 'pushed backwards' : 'constant'}`, 'good'); hud.set('b', `Push along the line: a = qE/m = ${si(sp.q * state.Ez / sp.m, 'm/s²')}. The turning still takes ${si(T, 's')}. Only E can change the energy; B never does.`);
      },
    };
    const lines = (S, t) => { S.bf.set([[1.7, -1.4], [1.7, 1.6], [-1.7, -1.4], [-1.7, 1.6], [0, 0.2]].map(([y, z]) => samples(-5.4, 5.4, 20).flatMap((x) => [x, y, z]))); S.bf.run(t / T * 0.5); k.say('B', 'B', 5.7, 0, 0.2, B); };
    const run = C.run(draw), ch = run.changed; run.changed = (id) => { ch(id); configure(); }; return run;
  },
};
