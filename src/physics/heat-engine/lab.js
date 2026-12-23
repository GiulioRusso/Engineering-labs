// Heat engines: a gas in a cylinder pushes a piston. A hot plate, a cold plate or an insulating pad slides under it,
// and beside it a point runs round the same cycle on the p–V or the T–S diagram.
import { createKit, KITCAMS, clamp, fmt, smooth } from '../../lib/viz/kit.js';
import { createBalls } from '../../modern-physics/scene.js';
import { createArrow, createColumns, createCut, createFrame, heatColor, G as GOOD, B, E, R, DIM, DARK } from '../scene.js';
import { carnot, otto, totals } from './model.js';

const FL = -2.4, LEG = 3, D = 4 * LEG, NA = 46, X0 = -4.35, W = 0.95, BASE = -1.75, TOP = 3.1;
const NAME = { isothermal: 'temperature held', adiabatic: 'insulated', isochoric: 'volume held', isobaric: 'pressure held' };
const col = (l) => (l.Q > 1e-9 ? R : l.Q < -1e-9 ? B : DIM);

export default {
  id: 'heat-engine', title: 'Heat engines', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { cycle: 'carnot', Th: 600, Tc: 300, r: 8, T3: 2400, ts: false },
  cases: [
    { id: 'carnot', label: 'Carnot cycle', idea: 'The gas takes heat from the hot plate and pushes the piston. To start again it must give part of that heat to the cold plate. Only the difference becomes work.', plots: [], controls: ['Th', 'Tc'], set: { cycle: 'carnot', Th: 600, Tc: 300, ts: false }, examples: [
      { id: 'hotter', label: 'Hotter source: more efficient', set: { Th: 900 } },
      { id: 'close', label: 'Temperatures close: almost nothing', set: { Th: 330 } },
    ] },
    { id: 'otto', label: 'Otto cycle', idea: 'The petrol engine: squeeze the gas, heat it in an instant with a spark, let it push the piston, throw the leftover heat away. Squeezing harder wastes less.', plots: [], controls: ['r', 'T3'], set: { cycle: 'otto', r: 8, T3: 2400, ts: false }, examples: [
      { id: 'low', label: 'Compression ratio 4', set: { r: 4 } },
    ] },
    { id: 'ts', label: 'T–S diagram', idea: 'Draw temperature against entropy, and heat becomes an area. Under the red line: heat taken in. Under the blue line: heat given back. The area left inside is the work.', plots: ['aux'], controls: ['cycle', 'Th', 'Tc'], set: { cycle: 'carnot', Th: 600, Tc: 300, ts: true }, examples: [
      { id: 'otto-ts', label: 'Otto on the T–S diagram', set: { cycle: 'otto' } },
    ] },
  ],
  controls: [
    { title: 'Cycle', items: [
      { id: 'cycle', label: 'Cycle', type: 'segmented', options: [['carnot', 'Carnot'], ['otto', 'Otto']], show: (s) => s.ts },
      { id: 'Th', label: 'Hot source T_h', unit: 'K', min: 310, max: 1200, step: 5, show: (s) => s.cycle === 'carnot' },
      { id: 'Tc', label: 'Cold sink T_c', unit: 'K', min: 200, max: 500, step: 5, show: (s) => s.cycle === 'carnot' },
      { id: 'r', label: 'Compression ratio r', unit: '', min: 2, max: 12, step: 0.5, show: (s) => s.cycle === 'otto' },
      { id: 'T3', label: 'Peak temperature', unit: 'K', min: 1300, max: 3000, step: 50, show: (s) => s.cycle === 'otto' },
    ] },
  ],
  plots: [{ id: 'aux', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: FL }), C = k.cases(); let L = null, Tot = null, phi = null, Vmax = 1, Tmax = 1, Tmin = 0;
    C.on('carnot otto ts', (g) => ({
      walls: [-1, 1].map((s) => { const w = k.block({ parent: g, size: [0.09, 1.2, TOP - BASE], color: DIM }); w.set(X0 + s * (W + 0.05), 0.2, (TOP + BASE) / 2); return w; }), foot: k.block({ parent: g, size: [2 * W + 0.19, 1.2, 0.09], color: DIM }),
      gas: k.block({ parent: g, size: [2 * W, 0.1, 1], color: B }), balls: createBalls(k, { parent: g, n: NA, r: 0.06 }), lid: k.block({ parent: g, size: [2 * W, 1.1, 0.2], color: DARK, metal: 0.5 }), rod: k.rod({ parent: g, r: 0.09, color: DARK }),
      plate: k.block({ parent: g, size: [2.5, 1.2, 0.34], color: R }), heat: createArrow(k, { parent: g, color: R, id: 'q', r: 0.07 }), work: createArrow(k, { parent: g, color: GOOD, id: 'w', r: 0.07 }),
      frame: createFrame(k, { parent: g }), area: createCut(k, { parent: g, color: GOOD, d: 0.02, y: 0.6 }), under: createCut(k, { parent: g, color: R, d: 0.02, y: 0.8 }), legs: Array.from({ length: 4 }, () => k.curve({ parent: g, max: 210, width: 3.4 })), dot: k.ball({ parent: g, r: 0.13, color: '--accent', shadow: 0 }), cols: createColumns(k, { parent: g }),
    }));
    const configure = () => {
      L = state.cycle === 'carnot' ? carnot({ Th: state.Th, Tc: Math.min(state.Tc, state.Th - 5) }) : otto({ r: state.r, T3: Math.max(state.T3, 300 * state.r ** (2 / 3) + 50) }); Tot = totals(L);
      const T = L.flatMap((l) => l.T); Vmax = Math.max(...L.flatMap((l) => l.V)); Tmax = Math.max(...T); Tmin = Math.min(...T);
      phi = [0]; for (let i = 1; i < T.length; i++) phi.push(phi[i - 1] + Math.sqrt(T[i])); // how far an atom has flown: its speed goes as √T
    };
    const tri = (u) => { u = ((u % 2) + 2) % 2; return u < 1 ? u : 2 - u; };
    const engine = (S, t) => {
      if (!L) configure(); const i = Math.min(3, Math.floor(t / LEG)), l = L[i], n = l.V.length - 1, q = clamp((t - i * LEG) / LEG) * n, j = Math.min(n - 1, Math.floor(q)), at = (a) => a[j] + (a[j + 1] - a[j]) * (q - j), V = at(l.V), T = at(l.T), hot = clamp((T - Tmin) / (Tmax - Tmin)), H = 0.12 + 3.6 * V / Vmax, c = heatColor(k, hot);
      S.foot.set(X0, 0.2, BASE - 0.05); S.gas.mesh.scale.z = H; S.gas.set(X0, 0.3, BASE + H / 2); S.gas.mesh.material.color.set(c); S.gas.fade(0.32); const at0 = i * (n + 1) + q, p0 = Math.floor(at0), u = (phi[p0] + (phi[Math.min(phi.length - 1, p0 + 1)] - phi[p0]) * (at0 - p0)) / phi.at(-1);
      for (let a = 0; a < NA; a++) { const nx = 2 * (4 + (a * 7) % 6), nz = 2 * (3 + (a * 5) % 7); S.balls.set(a, X0 + (W - 0.08) * (2 * tri(a * 0.6180 * 2 + nx * u) - 1), -0.1, BASE + 0.07 + (H - 0.14) * tri(a * 0.7548 * 2 + nz * u), c); } S.balls.done(NA);
      S.lid.set(X0, 0.2, BASE + H + 0.1); S.rod.between([X0, 0.2, BASE + H + 0.2], [X0, 0.2, BASE + H + 1]);
      const w = (t - i * LEG) / LEG, slide = 2.2 * (1 - smooth(Math.min(w, 1 - w) / 0.1)), qc = col(l); S.plate.color(qc).glow(qc === DIM ? 0 : 0.35).set(X0 + (qc === DIM ? 0 : -slide * 0), 0.2, BASE - 0.3 - slide * 0.06);
      k.say('plate', qc === R ? 'HOT' : qc === B ? 'COLD' : 'INSULATED', X0, -0.6, BASE - 0.3 - slide * 0.06, 'white');
      const aq = clamp(4 * Math.min(w, 1 - w)); S.heat.set([X0 + W + 0.95, -0.3, BASE + (l.Q > 0 ? -0.35 : 0.65)], [0, 0, l.Q > 0 ? 1 : -1], qc === DIM ? 0 : aq, '', 0); S.heat.material.color.set(k.css(qc === DIM ? R : qc)); k.say('q', qc === DIM ? '' : `${fmt(Math.abs(l.Q))} J of heat ${l.Q > 0 ? 'in' : 'out'}`, X0 + W + 1.05, 0, BASE + 0.95, qc);
      S.work.set([X0 + W + 0.5, -0.3, l.W > 0 ? 1.6 : 2.5], [0, 0, l.W > 0 ? 1 : -1], Math.abs(l.W) > 1e-9 ? 0.9 * aq : 0, '', 0); k.say('w', Math.abs(l.W) > 1e-9 ? `${fmt(Math.abs(l.W))} J ${l.W > 0 ? 'of work done' : 'to squeeze it'}` : '', X0 + W + 1.05, 0, 1.3, GOOD);
      const ts = state.ts, xs = (m) => (ts ? m.S : m.V.map((v) => v * 1e3)), ys = (m) => (ts ? m.T : m.P.map((p) => p / 1e3)), ax = L.flatMap(xs), ay = L.flatMap(ys), a0 = Math.min(...ax), a1 = Math.max(...ax), b1 = Math.max(...ay), pad = (a1 - a0) * 0.1, F = S.frame;
      F.place(-0.9, 3.3, -1.6, 2.6, [ts ? a0 - pad : 0, a1 + pad], [0, b1 * 1.1], ts ? 'entropy S (J/K)' : 'volume V (litres)', ts ? 'temperature T (K)' : 'pressure p (kPa)', { xt: ts ? [] : [[a1, fmt(a1)], ...(a0 > 0.12 * a1 ? [[a0, fmt(a0)]] : [])], zt: [[b1, fmt(b1)], ...(ts ? [[Math.min(...ay), fmt(Math.min(...ay))]] : [])] });
      L.forEach((m, a) => { const X = xs(m), Y = ys(m); S.legs[a].color(col(m)); S.legs[a].set(X.flatMap((x, z) => [F.X(x), a === i ? -0.05 : 0.1, F.Z(Y[z])])); });
      const loop = L.flatMap((m) => { const X = xs(m), Y = ys(m); return X.filter((_, z) => z % 5 === 0).map((x, z) => [F.X(x), F.Z(Y[z * 5])]); }); S.area.cut(loop); S.area.fade(0.22); const ci = L.reduce((s, m) => s + F.X(m.b ? (ts ? m.S.at(-1) : m.b.V * 1e3) : 0), 0) / 4;
      if (ts) { const m = L.find((z) => (l.Q < -1e-9 ? z.Q < -1e-9 : z.Q > 1e-9)), X = xs(m), Y = ys(m), p = X.map((x, z) => [F.X(x), F.Z(Y[z])]); S.under.color(col(m)); S.under.cut([[p[0][0], -1.6], ...p, [p.at(-1)[0], -1.6]]); S.under.fade(0.2); } else S.under.show(false);
      if (ts) k.say('area', 'work', ci, -0.1, F.Z(Math.min(...ay) + 0.5 * (b1 - Math.min(...ay))), GOOD);
      S.dot.set(F.X(at(xs(l))), -0.3, F.Z(at(ys(l)))).glow(0.4); S.cols.set(4.35, -1.6, 3.2, Tot.Qin, [['heat in', Tot.Qin, R], ['work', Tot.W, GOOD], ['heat out', Tot.Qout, B]], 'J', 0.95); return { i, l, T };
    };
    const say = (s) => `Now: ${NAME[s.l.kind]}, ${fmt(s.T)} K. `;
    const draw = {
      carnot(S, t) { const s = engine(S, t); hud.set('a', `${fmt(100 * Tot.eta)} % of the heat becomes work: ${fmt(Tot.W)} J out of ${fmt(Tot.Qin)}`, 'good'); hud.set('b', `${say(s)}Efficiency η = 1 − T_c/T_h = 1 − ${fmt(Tmin)}/${fmt(Tmax)}: no engine between these two temperatures can do better.`); },
      otto(S, t) { const s = engine(S, t); hud.set('a', `${fmt(100 * Tot.eta)} % of the heat becomes work: ${fmt(Tot.W)} J out of ${fmt(Tot.Qin)}`, 'good'); hud.set('b', `${say(s)}η = 1 − 1/r^(γ−1), with r = ${fmt(state.r)} and γ = 5/3. A Carnot engine between ${fmt(Tmin)} and ${fmt(Tmax)} K would reach ${fmt(100 * (1 - Tmin / Tmax))} %.`); },
      ts(S, t) { const s = engine(S, t), P = L.flatMap((l) => l.P.map((p) => p / 1e3)), V = L.flatMap((l) => l.V.map((v) => v * 1e3)), j = Math.min(P.length - 1, Math.round(t / D * P.length)); plots.aux.draw({ xlim: [0, Vmax * 1.05e3], ylim: [0, Math.max(...P) * 1.1], series: [{ x: V, y: P, color: GOOD, label: 'the same cycle: pressure (kPa) vs volume (litres)' }], markers: [{ x: V[j], y: P[j], color: '--accent' }] }); hud.set('a', `Area inside = work = ${fmt(Tot.W)} J: ${fmt(100 * Tot.eta)} % of the heat taken in`, 'good'); hud.set('b', `${say(s)}Heat moves the point sideways: ΔS = Q/T. Insulated legs go straight up or down.${state.cycle === 'carnot' ? ' A rectangle fills all the room between the two temperatures.' : ' The corners missing from the rectangle are work a Carnot engine would have got.'}`); },
    };
    const run = C.run(draw, { carnot: D, otto: D, ts: D }), ch = run.changed; run.changed = (id) => { configure(); ch(id); }; return run;
  },
};
