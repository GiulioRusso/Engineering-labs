// Heat conduction in a bar: every slice has the colour of its temperature, and the graph above it is drawn slice by
// slice at the same place. Ten seconds of film cover the whole simulated time.
import { createKit, KITCAMS, clamp, fmt } from '../../lib/viz/kit.js';
import { createArrow, createFrame, heatColor, B, E, R, DIM } from '../scene.js';
import { MATERIALS, rod, step, fluxes, heat, steady, diffusivity } from './model.js';

const F = 300, SUB = 4, PLAY = 10, HOLD = 1.6, L = 0.2, XL = 4.3, FL = -2.4, Z = -1.7, H = 0.75;
const MOPT = Object.entries(MATERIALS).map(([k, v]) => [k, v.label]);
const dur = (s) => (s >= 7200 ? `${fmt(s / 3600)} h` : s >= 120 ? `${fmt(s / 60)} min` : `${fmt(s)} s`);

export default {
  id: 'heat-conduction', title: 'Heat conduction', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: PLAY + HOLD,
  defaults: { left: 'copper', right: 'copper', fixed: true, TL: 100, TR: 0, init: 'cold', tEnd: 600 },
  cases: [
    { id: 'rod', label: 'Hot end, cold end', idea: 'Heat walks from hot to cold, slice by slice. At first it is used to warm the bar; in the end as much comes out as goes in, and the temperature is a straight line.', plots: ['q'], controls: ['left', 'TL'], set: { left: 'copper', right: 'copper', fixed: true, TL: 100, TR: 0, init: 'cold', tEnd: 600 }, examples: [
      { id: 'steel', label: 'Steel: 9 times slower', set: { left: 'steel', right: 'steel', tEnd: 5400 } },
    ] },
    { id: 'pulse', label: 'A hot spot spreads', idea: 'A hot spot in an insulated bar loses no heat: it only spreads. It gets wider quickly at first, then slower and slower.', plots: [], controls: ['left', 'tEnd'], set: { left: 'steel', right: 'steel', fixed: false, init: 'pulse', tEnd: 40 }, examples: [
      { id: 'copper', label: 'In copper: 9 times faster', set: { left: 'copper', right: 'copper', tEnd: 5 } },
    ] },
    { id: 'composite', label: 'Two materials', idea: 'The same heat must cross both halves. The poor conductor needs a big drop in temperature to let it through, the good one almost none.', plots: [], controls: ['left', 'right'], set: { left: 'copper', right: 'wood', fixed: true, TL: 100, TR: 0, init: 'cold', tEnd: 2e5 }, examples: [
      { id: 'cu-steel', label: 'Copper and steel', set: { right: 'steel', tEnd: 3000 } },
    ] },
  ],
  controls: [
    { title: 'Bar (20 cm)', items: [
      { id: 'left', label: 'Material (left half)', type: 'select', options: MOPT },
      { id: 'right', label: 'Right half', type: 'select', options: MOPT, show: (s) => s.case === 'composite' },
      { id: 'TL', label: 'Left end', unit: '°C', min: 0, max: 100, step: 1, show: (s) => s.fixed },
      { id: 'TR', label: 'Right end', unit: '°C', min: 0, max: 100, step: 1, show: (s) => s.fixed },
      { id: 'tEnd', label: 'Real time shown', unit: 's', min: 10, max: 3e5, log: true },
    ] },
  ],
  plots: [{ id: 'q', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: FL }), C = k.cases(); let Q0 = null, frames = null, ts = null, Q = null, bc = null, right = 'copper';
    C.on('rod pulse composite', (g) => ({ bar: k.bars({ parent: g, n: 100, depth: 1 }), ends: [R, B].map((c) => k.block({ parent: g, size: [0.8, 1.6, 1.3], color: c })), frame: createFrame(k, { parent: g }), T: k.curve({ parent: g, max: 120, width: 4, color: R }), goal: k.curve({ parent: g, max: 4, width: 1.8, color: '--ink-dim', dashed: true }), join: k.curve({ parent: g, max: 2, width: 1.5, color: DIM, dashed: true }), drops: Array.from({ length: 11 }, () => k.curve({ parent: g, max: 2, width: 1, color: DIM, opacity: 0.5 })), flow: [0, 1].map((i) => createArrow(k, { parent: g, color: E, id: `f${i}`, r: 0.06 })) }));
    const configure = () => {
      right = state.case === 'composite' ? state.right : state.left; Q0 = rod({ left: state.left, right, L }); bc = { fixed: state.fixed, TL: state.TL, TR: state.TR };
      const T = state.init === 'pulse' ? Float64Array.from(Q0.x, (x) => 100 * Math.exp(-(((x - L / 2) / 0.01) ** 2) / 2)) : new Float64Array(Q0.n), dt = state.tEnd / (F * SUB);
      frames = [Float64Array.from(T)]; ts = [0]; Q = [fluxes(Q0, T, bc)]; for (let f = 1; f <= F; f++) { for (let s = 0; s < SUB; s++) step(Q0, T, dt, bc); frames.push(Float64Array.from(T)); ts.push(f * SUB * dt); Q.push(fluxes(Q0, T, bc)); }
    };
    const bar = (S, t) => {
      const f = Math.min(F, Math.round(t / PLAY * F)), T = frames[f], n = T.length, w = 2 * XL / n; for (let i = 0; i < n; i++) S.bar.set(i, -XL + (i + 0.5) * w, 0.5, w * 1.02, H, heatColor(k, T[i] / 100), Z); S.bar.done(n);
      S.ends.forEach((e, i) => { const on = state.fixed; e.show(on); if (!on) return; const v = i ? state.TR : state.TL; e.set((i ? 1 : -1) * (XL + 0.42), 0.5, Z + H / 2); e.mesh.material.color.set(heatColor(k, v / 100)); e.glow(0.3 * v / 100); }); [0, 1].forEach((i) => k.say(`e${i}`, state.fixed ? `${fmt(i ? state.TR : state.TL)} °C` : '', (i ? 1 : -1) * (XL + 0.42), -0.6, Z + H / 2, 'white'));
      const A = S.frame; A.place(-XL, XL + 0.2, -0.5, 2.7, [0, 20 * (2 * XL + 0.2) / (2 * XL)], [0, 108], '', 'temperature (°C)', { zt: [[0, '0'], [50, '50'], [100, '100']] });
      S.T.set(Array.from(T).flatMap((v, i) => [A.X(Q0.x[i] * 100), -0.1, A.Z(v)])); S.drops.forEach((d, i) => { const j = Math.min(n - 1, Math.round(i * n / 10)); d.set([A.X(Q0.x[j] * 100), 0.3, Z + H, A.X(Q0.x[j] * 100), 0.3, A.Z(T[j])]); });
      const st = state.fixed ? steady(state.left, right, L, state.TL, state.TR) : null; S.goal.object.visible = !!st; if (st) { S.goal.set([-XL, 0.1, A.Z(state.TL), 0, 0.1, A.Z(st.Ti), XL, 0.1, A.Z(state.TR)]); k.say('goal', 'dashed: where it ends', XL - 1.1, 0, A.Z(100) + 0.1); }
      const two = state.left !== right; S.join.object.visible = two; if (two) S.join.set([0, 0, Z - 0.1, 0, 0, 2.6]); k.say('m0', MATERIALS[state.left].label, two ? -XL / 2 : 0, -0.6, Z + H / 2, 'white'); k.say('m1', two ? MATERIALS[right].label : '', XL / 2, -0.6, Z + H / 2, 'white');
      S.flow.forEach((a, i) => { const q = st ? Q[f][i] / (Math.abs(st.q) || 1) : 0; a.set([i ? XL + 0.95 : -XL - 1.95, 0, Z + H / 2], [1, 0, 0], st ? clamp(q, 0, 1.6) * 0.62 : 0); }); return { f, T, st, two, tt: ts[f] };
    };
    const draw = {
      rod(S, t) { const s = bar(S, t), [qi, qo] = Q[s.f], top = 3 * Math.abs(s.st.q) / 1e3 + 0.1, a = diffusivity(state.left); plots.q.draw({ xlim: [0, ts.at(-1)], ylim: [0, top], cursor: s.tt, series: [{ x: ts, y: Q.map((q) => Math.min(top, q[0] / 1e3)), color: R, label: 'heat flow (kW per m²) vs time (s): going in' }, { x: ts, y: Q.map((q) => q[1] / 1e3), color: B, label: 'coming out' }] }); const done = Math.abs(qi - qo) < 0.02 * Math.abs(s.st.q) + 1e-9; hud.set('a', `After ${dur(s.tt)} the middle is at ${fmt(s.T[50])} °C${done ? ': as much heat out as in' : ''}`, done ? 'good' : ''); hud.set('b', `Final flow q = k·ΔT/L = ${fmt(MATERIALS[state.left].k)} × ${fmt(state.TL - state.TR)}/0.2 = ${fmt(s.st.q / 1e3)} kW per m². The time it takes goes as L²/α = ${dur(L * L / a)} for ${MATERIALS[state.left].label.toLowerCase()}.`); },
      pulse(S, t) { const s = bar(S, t), m = s.T.reduce((a, b) => a + b, 0), sd = Math.sqrt(s.T.reduce((a, v, i) => a + v * (Q0.x[i] - L / 2) ** 2, 0) / m) * 100, a = diffusivity(state.left); hud.set('a', `After ${dur(s.tt)}: peak ${fmt(Math.max(...s.T))} °C, half-width σ ${fmt(sd)} cm`); hud.set('b', `Heat in the bar: ${fmt(100 * heat(Q0, s.T) / heat(Q0, frames[0]))} % of the start. While the ends are far, σ = √(σ₀² + 2αt) = ${fmt(Math.sqrt(1e-4 + 2 * a * s.tt) * 100)} cm: twice as wide takes about four times as long.`); },
      composite(S, t) { const s = bar(S, t), r = (m) => L / 2 / MATERIALS[m].k, d = Math.abs(state.TL - state.TR) || 1; k.say('j', `joint: ${fmt((s.T[49] + s.T[50]) / 2)} °C`, 0.75, 0, 2.55, E); hud.set('a', `${MATERIALS[state.left].label} takes ${fmt(100 * Math.abs(state.TL - s.st.Ti) / d)} % of the final drop, ${MATERIALS[right].label.toLowerCase()} ${fmt(100 * Math.abs(s.st.Ti - state.TR) / d)} %`, 'good'); hud.set('b', `Resistance L/k: ${fmt(r(state.left))} and ${fmt(r(right))} m²K/W, in series. Flow q = ΔT/(sum) = ${fmt(s.st.q)} W per m². Time shown: ${dur(s.tt)}.`); },
    };
    const T = PLAY + HOLD, run = C.run(draw, { rod: T, pulse: T, composite: T }), ch = run.changed; run.changed = (id) => { configure(); ch(id); }; return run;
  },
};
