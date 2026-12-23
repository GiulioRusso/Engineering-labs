// Gas in a piston: atoms bouncing in a box, pressure measured from their hits on the walls, squeezed slowly or heated.
import { createKit, clamp, fmt } from '../../lib/viz/kit.js';
import { createKnob } from '../../lib/viz/knob.js';
import { createBalls } from '../../modern-physics/scene.js';
import { createArrow, heatColor, B, E, R, DIM, DARK } from '../scene.js';
import { createGas, step, temperature, readPressure, idealPressure, rescaleTo, maxwell, M_AR, KB } from './model.js';

const A = 0.1, H0 = 0.1, N = 500, CYCLE = 0.05, FILM = 12, DT = 1e-6, K = 34, FL = -2.4, W = A * K; // box side (m), atoms, cycle (s), seconds of film, step (s), world units per m

export default {
  id: 'gas-piston', title: 'Gas in a piston', size: 6, plain: true, scrub: false, cam: 'front',
  cameras: { front: { pos: [5.5, -14, 4.6], target: [0, 0, -0.3] }, side: { pos: [15, -1, 2.5], target: [0, 0, -0.3] }, top: { pos: [0, -4, 15], target: [0, 0, -0.3] } },
  defaults: { mode: 'heating', T0: 300, squeeze: 0.5, moles: 0.01 },
  cases: [
    { id: 'gas', label: 'Gas', idea: 'Pressure is nothing but atoms hitting the walls. Heat makes them faster, so they hit harder and more often: the pressure rises with the temperature.', plots: ['hist'], controls: ['T0', 'moles'], set: { mode: 'heating' }, examples: [
      { id: 'more', label: 'Heat twice the gas', set: { moles: 0.02 } },
      { id: 'cold', label: 'Heat from 150 K', set: { T0: 150 } },
    ] },
    { id: 'isothermal', label: 'Isothermal', idea: 'Squeeze slowly while the walls keep the temperature: the atoms are as fast as before, only more crowded. Half the volume, twice the pressure.', plots: ['pv'], controls: ['squeeze', 'T0'], set: { mode: 'isothermal', squeeze: 0.5 }, examples: [
      { id: 'iso-quarter', label: 'Squeeze slowly to a quarter', set: { squeeze: 0.25 } },
    ] },
    { id: 'adiabatic', label: 'Insulated', idea: 'With insulated walls the work of the piston has nowhere to go: it stays in the atoms, which bounce back faster from the descending lid. The gas gets hot.', plots: ['pv'], controls: ['squeeze', 'T0'], set: { mode: 'adiabatic', squeeze: 0.5 }, examples: [
      { id: 'adi-quarter', label: 'Insulated, to a quarter: T × 2.52', set: { squeeze: 0.25 } },
      { id: 'hand', label: 'Push the piston yourself', set: { mode: 'manual' } },
    ] },
  ],
  controls: [
    { title: 'Gas', items: [
      { id: 'squeeze', label: 'Compress to', unit: '', min: 0.25, max: 0.9, step: 0.01, show: (s) => s.mode === 'adiabatic' || s.mode === 'isothermal' },
      { id: 'T0', label: 'Start temperature', unit: 'K', min: 100, max: 800, step: 1 },
      { id: 'moles', label: 'Argon', unit: 'mol', min: 0.002, max: 0.05, log: true },
    ] },
  ],
  plots: [{ id: 'pv', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'hist', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, time, hud, plots } = ctx, k = createKit(ctx, { floor: FL }), C = k.cases(), BASE = FL + 0.35;
    const knob = createKnob(k.root, '--accent', 0.16); k.keep(knob);
    C.on('gas isothermal adiabatic', (g) => ({ plate: k.block({ parent: g, size: [W + 0.5, W + 0.5, 0.3], color: DIM }), glass: k.box({ parent: g, color: DIM, opacity: 0.05 }), lid: k.block({ parent: g, size: [W - 0.04, W - 0.04, 0.16], color: DARK, metal: 0.4 }), rod: k.rod({ parent: g, r: 0.12, color: DARK }), atoms: createBalls(k, { parent: g, n: N, r: 0.055 }), push: createArrow(k, { parent: g, color: E, id: 'p', r: 0.07 }), vol: k.curve({ parent: g, max: 2, width: 1.6, color: '--ink-dim', dashed: true }) }));
    let G = null, simT = 0, h = H0, u = 0, hist = [], P = 0, start = null, lastRead = 0, hand = H0;
    ctx.handles.add({ object: knob.group, axes: 'z', eases: true, hint: 'Drag the piston', get: () => knob.get(), set: ([, , z]) => { if (state.mode !== 'manual') return; hand = clamp((z - BASE) / K, 0.25 * H0, 1.2 * H0); ctx.setPlaying(true); } });
    const reset = () => { G = createGas({ N, moles: state.moles, T: state.T0, a: A, h: H0 }); simT = 0; h = hand = H0; u = 0; hist = []; lastRead = 0; for (let i = 0; i < 300; i++) step(G, DT, H0, 0); P = readPressure(G); start = { T: temperature(G), V: A * A * H0, P: idealPressure(G) }; time.t = 0; };
    const lidAt = (t) => H0 * (1 - (1 - state.squeeze) * (1 - Math.cos(2 * Math.PI * t / CYCLE)) / 2);
    const gas = (S) => {
      const m = state.mode; if (!G || time.t < simT - 1e-12) reset(); let n = 0;
      while (simT < time.t && n++ < 600) {
        let hn = h, un = 0; if (m === 'adiabatic' || m === 'isothermal') { hn = lidAt(simT + DT); un = (hn - h) / DT; } else if (m === 'manual') { un = clamp((hand - h) / 2e-3, -30, 30); hn = h + un * DT; }
        step(G, DT, hn, un); h = hn; u = un; simT += DT; if (m === 'isothermal') rescaleTo(G, state.T0); if (m === 'heating') rescaleTo(G, state.T0 * (1 + 0.8 * (1 - Math.cos(2 * Math.PI * simT / CYCLE)) / 2));
        if (simT - lastRead > 5e-4) { P = readPressure(G); lastRead = simT; hist.push([A * A * h, P]); if (hist.length > 400) hist.shift(); }
      }
      const T = temperature(G), H = h * K, vr = Math.sqrt(3 * KB * Math.max(state.T0, 1) / M_AR), pal = Array.from({ length: 21 }, (_, i) => heatColor(k, i / 20));
      for (let i = 0; i < N; i++) S.atoms.set(i, G.x[3 * i] * K - W / 2, G.x[3 * i + 1] * K - W / 2, BASE + G.x[3 * i + 2] * K, pal[Math.round(20 * clamp(Math.hypot(G.v[3 * i], G.v[3 * i + 1], G.v[3 * i + 2]) / (2.2 * vr)))]); S.atoms.done(N);
      const heat = m === 'heating' ? clamp((T / state.T0 - 1) / 0.8) : 0; S.plate.color(m === 'heating' ? R : m === 'isothermal' ? B : DIM).glow(0.1 + 0.8 * heat).set(0, 0, BASE - 0.17); k.say('plate', m === 'heating' ? 'heater' : m === 'isothermal' ? `walls kept at ${fmt(state.T0)} K` : 'insulated', 0, -W / 2 - 0.4, BASE - 0.17, 'white');
      S.glass.set(-W / 2, W / 2, -W / 2, W / 2, BASE, BASE + 1.22 * H0 * K); S.lid.set(0, 0, BASE + H + 0.08); S.rod.between([0, 0, BASE + H + 0.16], [0, 0, BASE + H + 1.1]); knob.group.visible = m === 'manual'; knob.set([0, -W / 2 - 0.12, BASE + H + 0.08]);
      const Pi = idealPressure(G); S.push.set([W / 2 + 0.7, -W / 2, BASE + H - 0.9 * Math.min(2.4, Pi / start.P) - 0.1], [0, 0, 1], 0.9 * Math.min(2.4, Pi / start.P)); k.say('p', `${fmt(Pi / 1e3)} kPa`, W / 2 + 1.35, -W / 2, BASE + H - 0.3, E); k.say('T', `${fmt(T)} K`, -W / 2 - 0.75, -W / 2, BASE + H / 2, R); k.say('V', `${fmt(A * A * h * 1e3)} litres`, -W / 2 - 0.75, -W / 2, BASE + H / 2 - 0.35);
      const V0 = start.V, x = hist.map((r) => r[0] * 1e3), pv = () => { const v = Array.from({ length: 61 }, (_, i) => V0 * (0.22 + i / 60)); plots.pv.draw({ xlim: [V0 * 220, V0 * 1220], ylim: [0, start.P / 1e3 * Math.min(12, (m === 'manual' ? 0.4 : state.squeeze) ** (-5 / 3) * 1.25)], series: [{ x: v.map((q) => q * 1e3), y: v.map((q) => start.P * V0 / q / 1e3), color: B, dash: [5, 4], label: 'pressure (kPa) vs volume (litres): temperature held' }, { x: v.map((q) => q * 1e3), y: v.map((q) => start.P * (V0 / q) ** (5 / 3) / 1e3), color: R, dash: [5, 4], label: 'insulated' }, { x, y: hist.map((r) => r[1] / 1e3), color: E, label: 'measured from the hits' }], markers: [{ x: A * A * h * 1e3, y: Pi / 1e3, color: '--accent' }] }); };
      return { T, Pi, pv, V: A * A * h };
    };
    const draw = {
      gas(S) {
        const s = gas(S), bins = 30, vmax = 3 * Math.sqrt(3 * KB * 1.35 * state.T0 / M_AR), cnt = new Array(bins).fill(0), X = [], Y = [], v = Array.from({ length: 101 }, (_, i) => vmax * i / 100); for (let i = 0; i < N; i++) { const b = Math.floor(Math.hypot(G.v[3 * i], G.v[3 * i + 1], G.v[3 * i + 2]) / vmax * bins); if (b < bins) cnt[b]++; }
        cnt.forEach((c, b) => { X.push(vmax * b / bins, vmax * b / bins, vmax * (b + 1) / bins, vmax * (b + 1) / bins); Y.push(0, 100 * c / N, 100 * c / N, 0); }); plots.hist.draw({ xlim: [0, vmax], ylim: [0, 100 * vmax / bins * maxwell(Math.sqrt(2 * KB * state.T0 / M_AR), state.T0) * 1.4], series: [{ x: X, y: Y, color: B, label: 'atoms (%) vs speed (m/s)' }, { x: v, y: v.map((q) => 100 * vmax / bins * maxwell(q, s.T)), color: E, label: 'Maxwell–Boltzmann law' }] });
        hud.set('a', `${fmt(s.T)} K: ${fmt(s.Pi / 1e3)} kPa. Hotter by ${fmt(s.T / start.T)}×, pressure up by ${fmt(s.Pi / start.P)}×`, 'good'); hud.set('b', `Counted from the hits on the walls: ${fmt(P / 1e3)} kPa. The gas law pV = nRT gives ${fmt(s.Pi / 1e3)}. Slowed down ${fmt(FILM / CYCLE)} times; blue atoms are slow, red ones fast.`);
      },
      isothermal(S) { const s = gas(S); s.pv(); hud.set('a', `Volume ${fmt(s.V / start.V)}×, pressure ${fmt(s.Pi / start.P)}×: their product stays the same`, 'good'); hud.set('b', `pV = ${fmt(s.Pi * s.V)} J at every moment. The work done on the gas leaves through the walls as heat.`); },
      adiabatic(S) { const s = gas(S); s.pv(); hud.set('a', `Volume ${fmt(s.V / start.V)}×, temperature ${fmt(s.T / start.T)}×: ${fmt(s.T)} K`, 'good'); hud.set('b', `The rule is T·V^(2/3) = constant: ${fmt(s.T * s.V ** (2 / 3) / (start.T * start.V ** (2 / 3)))} of its first value. Pressure rises more than when the temperature is held: ${fmt(s.Pi / start.P)}×.${state.mode === 'manual' ? ' Drag the yellow knob to push the piston.' : ''}`); },
    };
    const run = C.run(draw), ch = run.changed; run.changed = (id) => { ch(id); const m = state.mode === 'manual'; time.live = m; time.scale = CYCLE / FILM; ctx.setClock(m ? 0 : CYCLE, { ambient: m }); reset(); }; return run;
  },
};
