// Lagrange points: the landscape of energy that turns with two bodies, its five flat places, and a small body set down near one.
import { createSurface } from '../../lib/viz/surface.js';
import { createKit, KITCAMS, clamp, fmt } from '../../lib/viz/kit.js';
import { createSatellite } from '../models.js';
import { omega, lagrangePoints, integrate, ROUTH, SYSTEMS } from './model.js';

const R = 1.6, ZS = 0.35, CAP = 2.2, SC = 1.95, WAY = '--c-I', GOOD = '--c-v', BAD = '--c-north', NAMES = ['L1', 'L2', 'L3', 'L4', 'L5'], TAU = 2 * Math.PI;

export default {
  id: 'lagrange-points', title: 'Lagrange points', size: 6, plain: true, cam: 'hill', cameras: { ...KITCAMS, hill: { pos: [3.5, -10.5, 8.5], target: [0, 0, 0] } }, duration: 24,
  defaults: { system: 'earth-moon', mu: 0.012150585, start: 'L4', dx: 0.01, dy: 0, surface: true, contours: true },
  cases: [
    { id: 'points', label: 'Points', idea: 'Turn together with the Earth and the Moon, and there are five places where the pulls and the turning cancel out. Set something down there and it stays, but only two of them forgive a small push.', examples: [
      { id: 'l5', label: 'L5: stable too', controls: ['start'], set: { start: 'L5' } },
      { id: 'trojans', label: 'Jupiter Trojans', controls: ['dx'], set: { system: 'sun-jupiter', mu: 9.5388e-4, dx: 0.02 } },
      { id: 'routh', label: 'Too heavy: μ = 0.06', controls: ['mu'], set: { system: 'custom', mu: 0.06, dx: 0.005 } },
      { id: 'l1', label: 'L1: a saddle, drifts away', controls: ['start', 'dx'], set: { start: 'L1', dx: 0.002 } },
      { id: 'l2', label: 'L2: where JWST is', controls: ['start', 'dx'], set: { start: 'L2', dx: 0.002 } },
      { id: 'l3', label: 'L3: behind the big body', controls: ['start', 'dx'], set: { start: 'L3', dx: 0.002 } },
    ] },
  ],
  controls: [
    { title: 'Small body', items: [{ id: 'start', label: 'Put it near', type: 'segmented', options: NAMES.map((q) => [q, q]) }, { id: 'dx', label: 'Push it away by', unit: '× distance', min: -0.05, max: 0.05, step: 0.0005 }] },
    { title: 'More: the two big bodies', fold: true, items: [{ id: 'system', label: 'Bodies', type: 'select', options: [...Object.entries(SYSTEMS).map(([q, v]) => [q, v.label]), ['custom', 'Custom mass ratio']] }, { id: 'mu', label: 'Small mass / total mass', unit: '', min: 1e-6, max: 0.5, log: true, show: (s) => s.system === 'custom' }, { id: 'dy', label: 'Push sideways', unit: '× distance', min: -0.05, max: 0.05, step: 0.0005 }, { id: 'surface', label: 'Energy landscape', type: 'check' }, { id: 'contours', label: 'Contours', type: 'check' }] },
  ],
  plots: [{ id: 'dist', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { ground: false }), C = k.cases(); let memo = {}, painted = '';
    C.on('points', (g) => { const s = k.group(g); s.scale.setScalar(SC); return { surf: createSurface(s, { nx: 150, ny: 150, x: [-R, R], y: [-R, R], opacity: 0.92 }), cont: k.curve({ parent: s, max: 12000, width: 1.1, color: '--ink' }), trail: k.curve({ parent: g, max: 9000, width: 3, color: WAY }), body: [0, 1].map((i) => k.ball({ parent: g, r: 1, color: i ? '--c-ref' : '--c-B', shadow: 0 })), sat: k.keep(createSatellite(g)), pts: NAMES.map(() => k.ball({ parent: g, r: 0.07, color: '--accent', shadow: 0 })) }; });
    const height = (mu, x, y) => (1.6 - Math.min(omega(mu, x, y).W, CAP)) * ZS;
    return C.run({
      points(S, t) {
        const mu = state.system === 'custom' ? state.mu : SYSTEMS[state.system].mu, key = [mu, state.start, state.dx, state.dy].join(); if (memo.key !== key) { const L = lagrangePoints(mu), p = L[state.start]; memo = { key, L, p, run: integrate(mu, [p[0] + state.dx, p[1] + state.dy, 0, 0], { tEnd: 12 * TAU }) }; }
        const { L, p, run } = memo, z = (x, y) => height(mu, x, y), at = (x, y, up = 0) => [x * SC, y * SC, (z(x, y) + up) * SC]; if (painted !== `${mu}`) { painted = `${mu}`; S.surf.set((x, y) => z(x, y), { map: 'viridis' }); S.cont.segments(S.surf.contours(Array.from({ length: 26 }, (_, i) => (1.6 - CAP + (CAP - 1.4) * i / 25) * ZS), { lift: 0.003 })); S.cont.object.material.transparent = true; S.cont.object.material.opacity = 0.4; }
        S.surf.mesh.visible = state.surface; S.cont.object.visible = state.contours && state.surface; const sys = SYSTEMS[state.system] || { names: ['big body', 'small body'] }, T = run.t.at(-1), secs = 23, i = Math.min(run.t.length - 1, Math.round(clamp(t / secs) * (run.t.length - 1))), hop = Math.max(2, Math.ceil(run.t.length / 8000)), s = run.s[i], tr = []; for (let j = 0; j <= i; j += hop) { const q = run.s[j]; if (Math.hypot(q[0], q[1]) < 1.7) tr.push(...at(q[0], q[1], 0.012)); } if (tr.length > 3) S.trail.set(tr); S.trail.object.visible = tr.length > 3; const inside = Math.hypot(s[0], s[1]) < 1.7; S.sat.group.visible = inside; if (inside) S.sat.set(...at(s[0], s[1], 0.05), 0.24);
        [[-mu, 0], [1 - mu, 0]].forEach(([x, y], n) => { const r = n ? 0.07 + 0.1 * Math.cbrt(mu) : 0.17; S.body[n].mesh.scale.setScalar(r); S.body[n].color(n ? '--c-ref' : sys.names[0] === 'Sun' ? '--c-E' : '--c-B').set(x * SC, y * SC, (1.6 - CAP) * ZS * SC + r * 0.7); k.say(`b${n}`, sys.names[n], x * SC, y * SC, (1.6 - CAP) * ZS * SC + r + 0.45); }); NAMES.forEach((n, j) => { const q = at(...L[n], 0.01), on = n === state.start; S.pts[j].color(on ? WAY : '--accent').set(...q); k.say(n, n, q[0], q[1], q[2] + 0.28, on ? WAY : ''); });
        const D = [], X = []; for (let j = 0; j < run.t.length; j += 20) { X.push(run.t[j] / TAU); D.push(Math.hypot(run.s[j][0] - p[0], run.s[j][1] - p[1])); } plots.dist.draw({ xlim: [0, X.at(-1) || 1], cursor: run.t[i] / TAU, series: [{ x: X, y: D, color: WAY, label: `distance from ${state.start} (in distances between the two bodies) vs time (turns)` }] });
        const tri = state.start === 'L4' || state.start === 'L5', far = Math.max(...D), ok = tri && mu < ROUTH; hud.set('a', ok ? `Pushed a little from ${state.start}, it wanders round but never leaves (at most ${fmt(far, 2)} away in 12 turns)` : tri ? `The small body weighs too much: above 3.85 % of the total, even ${state.start} lets go` : `${state.start} is a mountain pass: after a tiny push it slides away. A probe there needs a little fuel to stay`, ok ? 'good' : 'bad');
        hud.set('b', `${state.start} lies ${state.system === 'custom' ? `${fmt(Math.hypot(p[0] - 1 + mu, p[1]))} distances` : `${fmt(Math.hypot(p[0] - 1 + mu, p[1]) * sys.a / 1e9)} million km`} from ${state.system === 'custom' ? 'the small body' : sys.names[1]}. L4 and L5 are hilltops: what holds the body there is the turning, which bends its path into a loop. ${fmt(T / TAU, 2)} turns shown.`);
      },
    }, { points: 24 });
  },
};
