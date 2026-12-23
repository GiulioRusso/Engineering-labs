// A marble on a track: height turns into speed and back, a loop it may fall from, and friction that turns it all into heat.
import { createKit, KITCAMS, clamp, fmt } from '../../lib/viz/kit.js';
import { createRail, createColumns, G as GOOD, E, R, F, DIM, DARK, deg } from '../scene.js';
import { track, simulate, G } from './model.js';

const FL = -2.4;

export default {
  id: 'energy-track', title: 'Work and energy on a track', size: 6, plain: true, cam: 'front', cameras: KITCAMS, duration: 8,
  defaults: { kind: 'ramp', h: 3, ang: 30 * deg, R: 1, mu: 0, m: 1 },
  cases: [
    { id: 'ramp', label: 'Down a ramp', idea: 'Lifting the marble stores energy in it. On the way down that energy turns into motion: the yellow column empties into the green one, and nothing is lost.', plots: [], set: { kind: 'ramp', h: 3, ang: 30 * deg, mu: 0 }, examples: [
      { id: 'higher', label: 'Start higher: faster at the bottom', controls: ['h'], set: { h: 5 } },
      { id: 'steeper', label: 'Steeper, same height: same speed', controls: ['ang'], set: { ang: 60 * deg } },
    ] },
    { id: 'loop', label: 'Loop the loop', idea: 'At the top of the loop the marble must still be fast enough: too slow, and gravity bends its path more than the track does. It lets go and falls.', plots: ['N'], set: { kind: 'loop', h: 3, R: 1, ang: 40 * deg, mu: 0 }, examples: [
      { id: 'just', label: 'From 2.55 R: just makes it', controls: ['h'], set: { h: 2.55 } },
      { id: 'short', label: 'From 2.2 R: falls off', controls: ['h'], set: { h: 2.2 } },
    ] },
    { id: 'friction', label: 'Friction', idea: 'With friction the marble climbs a little less at every swing. The missing energy is not gone: it has become heat, the red column.', plots: ['e'], set: { kind: 'valley', h: 2, ang: 30 * deg, mu: 0.1 }, examples: [
      { id: 'none', label: 'No friction: it never stops', controls: ['h'], set: { mu: 0 } },
      { id: 'brake', label: 'Ramp with μ = 0.3: stops on the flat', controls: ['mu'], set: { kind: 'ramp', h: 3, mu: 0.3 } },
    ] },
  ],
  controls: [
    { title: 'Track', items: [
      { id: 'h', label: 'Start height h', unit: 'm', min: 0.5, max: 6, step: 0.05 },
      { id: 'mu', label: 'Friction μ', unit: '', min: 0, max: 0.5, step: 0.01, show: (s) => s.case === 'friction' },
      { id: 'R', label: 'Loop radius R', unit: 'm', min: 0.5, max: 1.5, step: 0.05, show: (s) => s.kind === 'loop' },
      { id: 'ang', label: 'Slope', unit: '°', k: 1 / deg, min: 10 * deg, max: 70 * deg, step: deg, show: (s) => s.case === 'ramp' },
      { id: 'm', label: 'Mass m', unit: 'kg', min: 0.2, max: 5, step: 0.1, show: (s) => s.case === 'ramp' },
    ] },
  ],
  plots: [{ id: 'N', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'e', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: FL }), C = k.cases(); let T = null, S0 = null, key = '';
    C.on('ramp loop friction', (g) => ({ rails: [-1, 1].map(() => createRail(k, { parent: g, r: 0.045 })), legs: Array.from({ length: 7 }, () => k.rod({ parent: g, r: 0.035, color: DARK })), ball: k.ball({ parent: g, r: 0.2, color: '--accent' }), col: createColumns(k, { parent: g }), lvl: k.curve({ parent: g, max: 2, width: 1.8, color: E, dashed: true }), air: k.curve({ parent: g, max: 400, width: 2.4, color: R }), trail: k.curve({ parent: g, max: 60, width: 5, color: R }) }));
    const configure = () => { const q = [state.kind, state.h, state.ang, state.R, state.mu].join(); if (q === key) return; key = q; T = track({ kind: state.kind, h: state.h, ang: state.ang, R: state.R }); S0 = simulate(T, { mu: state.mu, tMax: state.kind === 'valley' ? 15 : 10 }); };
    const roll = (S, t) => {
      configure(); const n = S0.t.length, i = clamp(Math.round((t - 0.5) / 0.01), 0, n - 1), y0 = Math.min(...T.y), xs = T.x, w = Math.max(...xs) - Math.min(...xs), hgt = Math.max(...T.y) - y0, u = Math.min(9 / w, 4.4 / hgt), X = (x) => -5.6 + (x - Math.min(...xs)) * u, Z = (z) => FL + 0.35 + (z - y0) * u, r = 0.2;
      const loop = T.kind === 'loop', turn = (j) => (loop ? 0.55 * clamp((xs.length ? (T.S[j] - loopStart()) / (2 * Math.PI * T.R) : 0)) : 0), pts = []; for (let j = 0; j < xs.length; j += Math.max(1, Math.floor(xs.length / 220))) pts.push(j); if (pts.at(-1) !== xs.length - 1) pts.push(xs.length - 1);
      S.rails.forEach((q, a) => q.along(pts.map((j) => [X(xs[j]), (a ? 0.13 : -0.13) + turn(j), Z(T.y[j])]), key + a)); S.legs.forEach((q, a) => { const j = pts[Math.round(a / 6 * (pts.length - 1))], on = !loop || T.S[j] < loopStart() || T.S[j] > loopStart() + 2 * Math.PI * T.R; q.show(on); if (on) q.between([X(xs[j]), turn(j), FL], [X(xs[j]), turn(j), Z(T.y[j]) - 0.03]); });
      const up = nearest(S0.x[i], S0.y[i]), th = T.th[up], air = S0.phase[i] === 'air' || S0.phase.slice(0, i).includes('air'), off = air ? [0, r] : [-Math.sin(th) * (r + 0.02), Math.cos(th) * (r + 0.02)], x = X(S0.x[i]) + off[0], z = Math.max(FL + r, Z(S0.y[i]) + off[1]); S.ball.set(x, turn(up), z); S.ball.glow(0.15 + 0.5 * clamp(S0.Q[i] / (S0.U[0] || 1)) * (state.mu ? 1 : 0));
      const lv = Z(y0 + (S0.K[i] + S0.U[i]) / G); S.lvl.set([-5.8, 0.3, lv, X(Math.max(...xs)), 0.3, lv]); k.say('lvl', 'height it could still reach', X(Math.max(...xs)) - 1, 0.3, lv + 0.2, E); const a0 = S0.phase.indexOf('air'); S.air.set(a0 > 0 && i > a0 ? Array.from({ length: i - a0 + 1 }, (_, j) => [X(S0.x[a0 + j]), 0.3, Z(S0.y[a0 + j]) + r]).flat() : []);
      const m = state.m, E0 = m * S0.U[0], K = m * S0.K[i], P = m * S0.U[i], Q = m * S0.Q[i], rows = [['height', P, E], ['motion', K, GOOD]]; if (state.mu) rows.push(['heat', Q, R]); S.col.set(4.6, FL, 3.2, E0, rows); return { i, n, K, P, Q, E0, v: S0.v[i], h: S0.y[i] - y0, ph: S0.phase[i], air };
    };
    const loopStart = () => T.S[T.k.findIndex((v, j) => j > 0 && Math.abs(v - 1 / T.R) < 1e-9 && T.S[j] > 1 && Math.abs(T.th[j]) < 0.02 && T.x[j] > T.centre[0] - 1e-3)] ?? 0;
    let last = 0; const nearest = (x, y) => { let b = 0, d = 1e9; for (let j = 0; j < T.x.length; j++) { const q = (T.x[j] - x) ** 2 + (T.y[j] - y) ** 2 + (Math.abs(j - last) > 300 && last ? 1e-4 : 0); if (q < d) { d = q; b = j; } } last = b; return b; };
    const draw = {
      ramp(S, t) { const s = roll(S, t); hud.set('a', `Speed ${fmt(s.v)} m/s at height ${fmt(s.h)} m`, 'good'); hud.set('b', `Height: mgh = ${fmt(s.P)} J. Motion: ½mv² = ${fmt(s.K)} J. Together always ${fmt(s.E0)} J. At the bottom v = √(2gh) = ${fmt(Math.sqrt(2 * G * state.h))} m/s, whatever the slope and the mass.`); },
      loop(S, t) { const s = roll(S, t), x = S0.t, N = S0.N.map((v, j) => (S0.phase[j] === 'track' ? v / G : NaN)); plots.N.draw({ xlim: [0, x.at(-1)], ylim: [0, 8], cursor: S0.t[s.i], series: [{ x, y: N, color: F, label: 'push of the track, in weights of the marble vs time (s)' }] }); const top = Math.sqrt(Math.max(0, 2 * G * (state.h - 2 * state.R))); hud.set('a', s.air ? 'Too slow: it has left the track and falls' : state.h >= 2.5 * state.R ? `It makes it: started from ${fmt(state.h / state.R)} R, and 2.5 R is enough` : `Started from ${fmt(state.h / state.R)} R: too low, 2.5 R is needed`, s.air || state.h < 2.5 * state.R ? 'bad' : 'good'); hud.set('b', `Speed now ${fmt(s.v)} m/s. At the top it ${state.h > 2 * state.R ? `would have ${fmt(top)} m/s` : 'never arrives'}; to stay on the track there it needs √(gR) = ${fmt(Math.sqrt(G * state.R))} m/s.`); },
      friction(S, t) { const s = roll(S, t), x = S0.t, m = state.m, q = (a) => a.map((v) => v * m); plots.e.draw({ xlim: [0, x.at(-1)], ylim: [0, s.E0 * 1.1], cursor: S0.t[s.i], series: [{ x, y: q(S0.U), color: E, label: 'energy (J) vs time (s): height' }, { x, y: q(S0.K), color: GOOD, label: 'motion' }, { x, y: q(S0.Q), color: R, label: 'heat' }] }); hud.set('a', state.mu ? `${fmt(100 * s.Q / s.E0)} % of the energy has become heat${s.ph === 'stuck' ? ': the marble has stopped' : ''}` : 'No friction: height and motion trade places for ever', state.mu ? '' : 'good'); hud.set('b', `Height ${fmt(s.P)} J + motion ${fmt(s.K)} J + heat ${fmt(s.Q)} J = ${fmt(s.P + s.K + s.Q)} J, always the same total.`); },
    };
    const run = C.run(draw, {}, { reset: () => { last = 0; } }), ch = run.changed; run.changed = (id) => { ch(id); configure(); last = 0; ctx.setClock(Math.min(12, S0.t.at(-1)) + 1.4); }; return run;
  },
};
