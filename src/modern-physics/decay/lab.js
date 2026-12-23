// Radioactive decay: a tray of nuclei that go off one by one, by pure chance, beside a column of how many are left; and
// a chain in which the daughter decays too.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createBalls } from '../scene.js';
import { lambda, nuclei, census, exactA, exactB } from './model.js';

const NEW = '--c-E', MID = '--c-I', OLD = '--c-ref', HIT = '--c-north', NT = 241;

export default {
  id: 'decay', title: 'Radioactive decay', size: 6, plain: true, cam: 'tray', cameras: { ...KITCAMS, tray: { pos: [0, -11.5, 11], target: [0, 0, -0.5] } }, duration: 10,
  defaults: { N: 400, half: 2, halfB: 0, seed: 7 },
  cases: [
    { id: 'decay', label: 'Half-life', idea: 'No nucleus knows when its turn comes. Yet out of many, half are gone after one half-life, half of the rest after the next, and so on.', plots: ['n'], examples: [
      { id: 'small', label: 'Only 25 nuclei: chance shows', controls: ['N', 'seed'], set: { N: 25 } },
      { id: 'long', label: 'Longer half-life: slower, same shape', controls: ['half'], set: { half: 4 } },
    ] },
    { id: 'chain', label: 'Decay chain', idea: 'The yellow nuclei turn into orange ones, which decay too. The orange ones pile up only until they vanish as fast as they are made.', plots: ['n'], set: { half: 10, halfB: 1 }, examples: [
      { id: 'transient', label: 'Parent only a bit longer-lived', controls: ['half', 'halfB'], set: { half: 4, halfB: 1.5 } },
    ] },
  ],
  controls: [
    { title: 'Nuclei', items: [
      { id: 'half', label: 'Half-life', unit: 's', min: 0.5, max: 20, step: 0.1 },
      { id: 'halfB', label: 'Half-life of the daughter (0: stable)', unit: 's', min: 0, max: 10, step: 0.1, show: (s) => s.case === 'chain' },
      { id: 'N', label: 'How many at the start', unit: '', min: 4, max: 400, step: 1 },
    ] },
    { title: 'More', fold: true, items: [{ id: 'seed', label: 'Another random sample', unit: '', min: 1, max: 50, step: 1 }] },
  ],
  plots: [{ id: 'n', title: '', xLabel: 't', xUnit: 's', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, time, hud, plots } = ctx, k = createKit(ctx, { floor: -1 }), css = (v) => ctx.cssVar(v), S = { balls: createBalls(k, { n: 400, r: 0.13 }), out: createBalls(k, { n: 60, r: 0.07 }), tray: k.block({ size: [6.6, 6, 0.12], color: '--c-south', metal: 0.3 }) };
    S.tray.set(0, 0.2, -0.94);
    let P = null, D = 10, ts = null, CA = null, CB = null, chain = false, pos = [], size = 1;
    return {
      changed() {
        const N = Math.round(state.N); chain = state.case === 'chain' && state.halfB > 0; P = nuclei(N, state.half, chain ? state.halfB : 0, Math.round(state.seed)); D = chain ? 12 : Math.min(30, 5 * state.half);
        ts = samples(0, D, NT); const c = ts.map((t) => census(P, t)); CA = c.map((q) => q.a); CB = c.map((q) => q.b);
        const side = Math.ceil(Math.sqrt(N)), dx = 6.1 / side, dy = 5.5 / side; size = Math.min(2.6, dx / 0.3); pos = Array.from({ length: N }, (_, i) => [-3.05 + dx * (i % side + 0.5), 2.95 - dy * (Math.floor(i / side) + 0.5)]); ctx.setClock(D);
      },
      update() {
        const t = Math.min(time.t, D), N = P.tA.length, la = lambda(state.half), lb = chain ? lambda(state.halfB) : 0, i0 = Math.round(t / D * (NT - 1)), z0 = -0.87 + 0.13 * size; let fly = 0;
        for (let i = 0; i < N; i++) { const [x, y] = pos[i], a = P.tA[i], b = P.tB[i], last = t >= b ? b : t >= a ? a : -9, e = t - last, f = Math.max(0, 1 - e / 0.35), gone = t >= b || (!chain && t >= a);
          S.balls.set(i, x, y, z0, css(f > 0.3 ? HIT : gone ? OLD : t >= a ? MID : NEW), size * (gone ? 0.62 + 0.5 * f : 1 + 0.35 * f)); if (e < 0.7 && fly < 60) { const an = i * 2.4, q = 2.6 * e; S.out.set(fly++, x + q * Math.cos(an), y + q * Math.sin(an) * 0.8, z0 + 2.2 * e, css(HIT)); } }
        S.balls.done(N); S.out.done(fly); const a = CA[i0], b = CB[i0]; k.say('n', `${a} of ${N} left`, 0, 3.6, -0.4, NEW); k.say('m', chain ? `${b} daughters` : '', 2.4, 3.6, -0.4, MID);
        const halves = []; for (let h = state.half; h <= D + 1e-9 && !chain; h += state.half) halves.push(h);
        plots.n.draw({ xlim: [0, D], ylim: [0, N * 1.05], cursor: t, series: [{ x: ts.slice(0, i0 + 1), y: CA.slice(0, i0 + 1), color: NEW, label: 'nuclei left vs time (s)' }, { x: ts, y: ts.map((q) => exactA(N, la, q)), color: OLD, dash: [5, 4], label: 'N₀ · ½^(t/T)' }, ...(chain ? [{ x: ts.slice(0, i0 + 1), y: CB.slice(0, i0 + 1), color: MID, label: 'daughters' }, { x: ts, y: ts.map((q) => exactB(N, la, lb, q)), color: OLD, dash: [5, 4], label: '' }] : [])], markers: halves.map((h) => ({ x: h, y: exactA(N, la, h), color: '--accent' })) });
        if (chain) { hud.set('a', `Decays per second now: parent ${fmt(la * a)}, daughter ${fmt(lb * b)}`, t > 4 * state.halfB ? 'good' : ''); hud.set('b', lb > la ? `In the long run daughter / parent = λB / (λB − λA) = ${fmt(lb / (lb - la))}` : 'The daughter lives longer than the parent: no steady share'); }
        else { hud.set('a', `After ${fmt(t / state.half, 2)} half-lives: ${a} left, ${fmt(exactA(N, la, t))} expected`, Math.abs(a - exactA(N, la, t)) < 3 * Math.sqrt(N) / 2 ? 'good' : ''); hud.set('b', `Each one has a chance λ = 0.693 / ${fmt(state.half)} s = ${fmt(la)} per second, however old it is`); }
      },
      theme() { k.theme(); },
    };
  },
};
