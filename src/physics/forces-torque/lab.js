// Forces and torque: a puck on ice pulled by three ropes, a door that is pushed, a block that floats.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createKnob } from '../../lib/viz/knob.js';
import { createArrow, G as GOOD, B, E, I, F, DIM, DARK, deg } from '../scene.js';
import { resultant, torque, barInertia, draft, pressure, bob, G } from './model.js';

const KF = 0.13, W = 4.6, COL = [B, I, F], FL = -2.4;

export default {
  id: 'forces-torque', title: 'Forces and torque', size: 6, plain: true, cam: 'map', cameras: { ...KITCAMS, table: { pos: [0, -0.01, 26], plane: true } }, duration: 6,
  defaults: { f1x: 12, f1y: 6, f2x: -4, f2y: 10, f3x: -6, f3y: -8, m: 2, F: 10, r: 0.6, alpha: Math.PI / 2, L: 1, M: 20, s: 0.4, rb: 600, rf: 1000 },
  cases: [
    { id: 'sum', label: 'Adding forces', cam: 'table', idea: 'Three ropes pull a puck on ice. Put the pulls one after the other, tip to tail: the arrow from start to end is the single force that would do the same. The puck goes that way.', plots: [], examples: [
      { id: 'line', label: 'Along one line', controls: ['m'], set: { f1x: 10, f1y: 0, f2x: -4, f2y: 0, f3x: 0, f3y: 0 } },
      { id: 'right', label: 'At right angles: 3-4-5', controls: ['m'], set: { f1x: 12, f1y: 0, f2x: 0, f2y: 9, f3x: 0, f3y: 0 } },
      { id: 'balance', label: 'Equilibrium: they cancel', controls: ['m'], set: { f1x: 12, f1y: 0, f2x: -6, f2y: 10.39, f3x: -6, f3y: -10.39 } },
    ] },
    { id: 'torque', label: 'Torque', cam: 'above', idea: 'Push a door near the hinge and it hardly moves; push at the handle and it swings. What turns it is the force times its distance from the hinge.', plots: ['p1'], examples: [
      { id: 'end', label: 'Push at the end', controls: ['F', 'r'], set: { r: 1 } },
      { id: 'near', label: 'Near the hinge', controls: ['F', 'r'], set: { r: 0.1 } },
      { id: 'along', label: 'Along the door: no torque', controls: ['alpha', 'F'], set: { alpha: 0 } },
      { id: 'd30', label: 'At 30°: half the torque', controls: ['alpha'], set: { alpha: Math.PI / 6 } },
    ] },
    { id: 'buoyancy', label: 'Buoyancy', cam: 'front', idea: 'A block sinks until the water it pushes aside weighs as much as the block. Then the push from below equals the weight, and it floats.', plots: [], set: { rb: 600 }, examples: [
      { id: 'ice', label: 'Ice in water', controls: ['rb'], set: { rb: 917 } },
      { id: 'sea', label: 'Ice in sea water', controls: ['rf'], set: { rb: 917, rf: 1025 } },
      { id: 'same', label: 'Same density as water', controls: ['rb'], set: { rb: 1000 } },
      { id: 'sink', label: 'Aluminium sinks', controls: ['rb'], set: { rb: 2700 } },
    ] },
  ],
  controls: [
    { title: 'Puck (drag the arrow tips)', show: (s) => s.case === 'sum', items: [{ id: 'm', label: 'Mass', unit: 'kg', min: 0.5, max: 10, step: 0.1 }] },
    { title: 'Push', show: (s) => s.case === 'torque', items: [
      { id: 'r', label: 'Distance from the hinge r', unit: 'm', min: 0, max: 1, step: 0.01 },
      { id: 'F', label: 'Force F', unit: 'N', min: 0, max: 30, step: 0.1 },
      { id: 'alpha', label: 'Angle α', unit: '°', k: 180 / Math.PI, min: 0, max: Math.PI, step: Math.PI / 180 },
    ] },
    { title: 'Door', fold: true, show: (s) => s.case === 'torque', items: [{ id: 'M', label: 'Mass', unit: 'kg', min: 2, max: 60, step: 1 }] },
    { title: 'Block and liquid', show: (s) => s.case === 'buoyancy', items: [
      { id: 'rb', label: 'Density of the block', unit: 'kg/m³', min: 100, max: 3000, step: 1 },
      { id: 'rf', label: 'Density of the liquid', unit: 'kg/m³', min: 700, max: 1500, step: 1 },
      { id: 's', label: 'Side of the block', unit: 'm', min: 0.2, max: 0.6, step: 0.01 },
    ] },
  ],
  plots: [{ id: 'p1', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: FL }), C = k.cases(), Fs = () => [[state.f1x, state.f1y], [state.f2x, state.f2y], [state.f3x, state.f3y]]; let at = [-2.4, 0], held = null, back = null; // held: where the puck waits while a pull is dragged
    C.on('sum', (g) => ({ puck: k.solid(k.disc({ parent: g, r: 0.42, h: 0.22, color: DARK }).show(false).mesh.geometry.clone().rotateX(Math.PI / 2), { parent: g, color: DARK, metal: 0.3 }), ring: k.disc({ parent: g, r: 0.18, h: 0.02, color: DIM }), pull: [0, 1, 2].map((i) => createArrow(k, { parent: g, color: COL[i], id: `f${i}`, r: 0.05 })), chain: [0, 1, 2].map((i) => createArrow(k, { parent: g, color: COL[i], id: `c${i}`, r: 0.05 })), net: createArrow(k, { parent: g, color: GOOD, id: 'n1', r: 0.07 }), sum: createArrow(k, { parent: g, color: GOOD, id: 'n2', r: 0.07 }), path: k.curve({ parent: g, max: 2, width: 2, color: GOOD, dashed: true }), start: k.ball({ parent: g, r: 0.1, color: '--ink', shadow: 0 }),
      knobs: [0, 1, 2].map((i) => { const q = createKnob(g, COL[i], 0.13); ctx.handles.add({ object: q.group, axes: 'xy', hint: 'drag the pull', get: () => q.get(), set: ([x, y]) => { state[`f${i + 1}x`] = clamp((x - at[0]) / KF, -20, 20); state[`f${i + 1}y`] = clamp((y - at[1]) / KF, -20, 20); ctx.requestUpdate(); ctx.panelSync(); }, onStart: () => { held = at; }, onEnd: () => { back = held; held = null; ctx.time.t = 0; ctx.requestUpdate(); } }); return q; }) }));
    C.on('torque', (g) => { const door = k.group(g); door.position.set(-2.2, -1.2, FL); k.block({ parent: door, size: [W, 0.16, 2.2], color: '--copper' }).set(W / 2, 0, 1.1); for (const s of [-1, 1]) { k.ball({ parent: door, r: 0.11, color: E, shadow: 0 }).set(W * 0.92, s * 0.2, 1.05); k.block({ parent: door, size: [W * 0.78, 0.02, 0.8], color: DIM }).set(W * 0.48, s * 0.085, s > 0 ? 1.6 : 1.6); }
      k.rod({ parent: g, r: 0.11, color: DARK }).between([-2.2, -1.2, FL], [-2.2, -1.2, FL + 2.5]); k.block({ parent: g, size: [2, 0.4, 2.5], color: DIM }).set(-3.35, -1.2, FL + 1.25);
      return { door, push: createArrow(k, { parent: g, color: I, id: 'push', r: 0.07 }), line: k.curve({ parent: g, max: 2, width: 1.8, color: I, dashed: true }), arm: k.curve({ parent: g, max: 2, width: 5, color: GOOD }), arc: k.curve({ parent: g, max: 60, width: 3, color: F }) }; });
    C.on('buoyancy', (g) => ({ water: k.box({ parent: g, color: B, opacity: 0.28 }), glass: k.box({ parent: g, color: DIM, opacity: 0.04 }), top: k.sheet({ parent: g, nu: 60, nv: 16, color: B, opacity: 0.45 }), block: k.block({ parent: g, color: '--copper' }), w: createArrow(k, { parent: g, color: F, id: 'w', r: 0.06 }), up: createArrow(k, { parent: g, color: GOOD, id: 'up', r: 0.06 }), lvl: k.curve({ parent: g, max: 2, width: 1.6, color: '--ink-dim', dashed: true }) }));
    let key = '', bobbing = null;
    const draw = {
      sum(S, t) {
        const f = Fs(), R = resultant(f), n = Math.hypot(...R), a = n / state.m, u = n > 0.05 ? [R[0] / n, R[1] / n] : [0, 0], go = Math.min(2.2, 0.5 * a * Math.max(0, t - 1) ** 2 * 0.12), out = held ? 0 : clamp((t - 5.4) / 0.6); if (t > 0.6) back = null; const s = back ? (1 - t / 0.6) ** 2 : 0, x = held ? held[0] : -2.4 + u[0] * go + (back ? (back[0] + 2.4) * s : 0), y = held ? held[1] : u[1] * go + (back ? back[1] * s : 0); at = [x, y];
        S.puck.set(x, y, 0).fade(1 - out); S.ring.mesh.rotation.x = Math.PI / 2; S.ring.set(x, y, 0.13).fade(1 - out); S.path.set([-2.4, 0, 0, x, y, 0]); f.forEach((v, i) => { const L = Math.hypot(...v) * KF; S.pull[i].set([x, y, 0.2], [...v, 0], L, L > 0.1 ? `${fmt(L / KF)} N` : ''); S.knobs[i].set([x + v[0] * KF, y + v[1] * KF, 0.25]); });
        const O = [3.1 - R[0] * KF / 2, -R[1] * KF / 2 - 0.3], P = [O]; f.forEach((v) => P.push([P.at(-1)[0] + v[0] * KF, P.at(-1)[1] + v[1] * KF])); const mid = P.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]), sh = [3.1 - mid[0], -mid[1]]; P.forEach((p) => { p[0] += sh[0]; p[1] += sh[1]; }); f.forEach((v, i) => S.chain[i].set([...P[i], 0.1], [...v, 0], Math.hypot(...v) * KF)); S.start.set(...P[0], 0.15); S.sum.set([...P[0], 0.3], [...R, 0], n * KF, n > 0.05 ? `${fmt(n)} N` : ''); S.net.set([x, y, 0.35], [...R, 0], n > 0.05 ? n * KF : 0); k.say('t1', 'the puck, from above', -2.4, 3.1, 0); k.say('t2', 'the same pulls, tip to tail', 3.1, 3.1, 0);
        hud.set('a', n < 0.05 ? 'The three pulls close a triangle: no net force, the puck stays where it is' : `Net force ${fmt(n)} N, so a = F/m = ${fmt(a)} m/s²`, 'good'); hud.set('b', `Add the parts to the right: ${f.map((v) => fmt(v[0])).join(' + ')} = ${fmt(R[0])} N, and the parts upwards: ${f.map((v) => fmt(v[1])).join(' + ')} = ${fmt(R[1])} N. Forces to scale; the motion is drawn smaller.`);
      },
      torque(S, t) {
        const T = torque(state.r, state.F, state.alpha), J = barInertia(state.M, state.L), acc = T / J, phi = clamp(0.5 * acc * Math.max(0, t - 0.8) ** 2, -1.35, 1.35), H = [-2.2, -1.2], z = FL + 1.05, d = [Math.cos(phi), Math.sin(phi)], P = [H[0] + state.r * W * d[0], H[1] + state.r * W * d[1]], q = phi + state.alpha, f = [Math.cos(q), Math.sin(q)], L = state.F * 0.12, n = [-f[1], f[0]], c = (P[0] - H[0]) * n[0] + (P[1] - H[1]) * n[1], foot = [H[0] + c * n[0], H[1] + c * n[1]];
        S.door.rotation.z = phi; S.push.set([P[0] - f[0] * (L + 0.1), P[1] - f[1] * (L + 0.1), z], [...f, 0], L); k.say('push', L > 0.05 ? `F = ${fmt(state.F)} N` : '', P[0] - f[0] * (L + 0.55), P[1] - f[1] * (L + 0.55), z, I); S.line.set([P[0] - f[0] * 3.2, P[1] - f[1] * 3.2, z, P[0] + f[0] * 2.2, P[1] + f[1] * 2.2, z]); S.arm.set([...H, FL + 2.3, ...foot, FL + 2.3]); k.say('arm', Math.abs(c) > 0.3 ? `lever arm ${fmt(Math.abs(c) / W)} m` : '', (H[0] + foot[0]) / 2, (H[1] + foot[1]) / 2, FL + 2.75, GOOD);
        S.arc.set(Math.abs(T) < 0.02 ? [] : samples(0, 1, 40).flatMap((u) => { const a = u * Math.min(1.4, 0.25 + Math.abs(T) / 8) * Math.sign(T); return [H[0] + 5 * Math.cos(a), H[1] + 5 * Math.sin(a), FL + 0.02]; }));
        plots.p1.draw({ xlim: [0, 180], cursor: state.alpha / deg, series: [{ x: samples(0, 180, 91), y: samples(0, 180, 91).map((v) => torque(state.r, state.F, v * deg)), color: GOOD, label: 'torque (N·m) vs angle between the push and the door (°)' }] });
        hud.set('a', Math.abs(T) < 0.02 ? 'No torque: the door does not move' : `Torque = F · r · sin α = ${fmt(state.F)} × ${fmt(state.r)} × ${fmt(Math.sin(state.alpha), 2)} = ${fmt(T)} N·m`, Math.abs(T) < 0.02 ? 'bad' : 'good'); hud.set('b', `The lever arm is the shortest distance from the hinge to the line of the push. A door of ${fmt(state.M)} kg and 1 m: I = ML²/3 = ${fmt(J)} kg·m², so it gains ${fmt(Math.abs(acc))} rad/s every second.`);
      },
      buoyancy(S, t) {
        const s = state.s, q = `${s},${state.rb},${state.rf}`; if (q !== key) { key = q; bobbing = bob({ s, rb: state.rb, rf: state.rf, tEnd: 8 }); } const U = 5, z = bobbing.z[Math.min(bobbing.z.length - 1, Math.round(Math.max(0, t - 0.6) / 2e-3))], d = draft(s, state.rb, state.rf), sinks = state.rb > state.rf * 1.0005, a = s * U, deep = Math.min(z * U, 3.2 + a * 0 + 0), wl = 0.6 + s * s * U * clamp(z / s) * 0.12, bot = Math.max(FL + 0.02, wl - deep), Wt = state.rb * s ** 3 * G, Fb = state.rf * s * s * clamp(z, 0, s) * G, kf = 1.3 / (Math.max(state.rf, 0.4 * state.rb) * s ** 3 * G), landed = bot <= FL + 0.03, v = (bobbing.z[Math.min(bobbing.z.length - 1, Math.round(Math.max(0, t - 0.55) / 2e-3))] - z) * 20;
        S.water.set(-3.4, 3.4, -1.3, 1.3, FL, wl); S.glass.set(-3.4, 3.4, -1.3, 1.3, FL, 1.7); S.top.mold((u, w) => { const x = -3.4 + 6.8 * u, y = -1.3 + 2.6 * w, r = Math.hypot(x, y); return [x, y, wl + clamp(v, -1, 1) * 0.12 * Math.cos(4 * r - 6 * t) * Math.exp(-0.5 * r)]; }); S.block.mesh.scale.set(a, a, a); S.block.set(0, 0, bot + a / 2); S.w.set([-0.18, -1.4, bot + a / 2], [0, 0, -1], Wt * kf, ''); S.up.set([0.18, -1.4, bot + a / 2], [0, 0, 1], Fb * kf, ''); k.say('w', `weight ${fmt(Wt)} N`, -a / 2 - 0.75, -1.4, bot + a / 2 - 0.3, F); k.say('up', `water pushes ${fmt(Fb)} N`, a / 2 + 0.95, -1.4, bot + a / 2 + 0.3, GOOD); S.lvl.set([-2.6, -1.35, wl - d * U, 2.6, -1.35, wl - d * U]); k.say('lv', sinks ? '' : 'the bottom comes to rest here', 2.1, -1.4, wl - d * U - 0.2);
        hud.set('a', sinks ? 'Heavier than the water it can push aside: it sinks' : `It floats with ${fmt(100 * d / s)} % under water`, sinks ? 'bad' : 'good'); hud.set('b', `Share under water = ${fmt(state.rb)}/${fmt(state.rf)}. Block of side ${fmt(100 * s)} cm: mass ${fmt(state.rb * s ** 3)} kg. ${landed ? 'On the bottom the floor carries the rest of the weight.' : `Pressure under the block: ${fmt(pressure(z, state.rf) / 1000, 4)} kPa, against 101.3 kPa on top: that difference is the push.`}`);
      },
    };
    return C.run(draw, { sum: () => (back || Math.hypot(...resultant(Fs())) > 0.05 ? 6 : 0), torque: (s) => (Math.abs(torque(s.r, s.F, s.alpha)) > 1e-6 ? 5 : 0), buoyancy: 8 });
  },
};
