// Special relativity: two light clocks side by side, twins who part and meet again, and lightning striking both ends of
// a moving train with its spacetime diagram above. c = 1: years and light-years.
import * as THREE from 'three';
import { createKit, KITCAMS, clamp, mix, fmt, samples } from '../../lib/viz/kit.js';
import { createBoard } from '../../maths/scene.js';
import { createBalls } from '../scene.js';
import { gamma, boost, twins } from './model.js';

const SIG = '--c-B', GOOD = '--c-v', BAD = '--c-north', LIGHT = '--c-E', HOT = '--c-I', DIM = '--c-ref', METAL = '--c-south';
const tri = (u) => { const f = ((u % 2) + 2) % 2; return f < 1 ? f : 2 - f; }; // height of the light: 0 → 1 → 0 every 2 units
const U = 1.15, TD = 10, S0 = 1.25; // clock case: 1 unit of length = S0 on screen

export default {
  id: 'relativity', title: 'Special relativity', size: 6, plain: true, cam: 'front', cameras: KITCAMS, duration: 12,
  defaults: { b: 0.6, dist: 8 },
  cases: [
    { id: 'clock', label: 'Light clock', idea: 'Light bounces between two mirrors: one tick each time it comes back down. In the moving clock the light has a longer way to go at the same speed, so its ticks come later.', plots: ['gamma'], examples: [
      { id: 'fast', label: 'At 0.99 c: γ = 7.1', controls: ['b'], set: { b: 0.99 } },
      { id: 'slow', label: 'At 0.1 c: hardly any effect', controls: ['b'], set: { b: 0.1 } },
    ] },
    { id: 'twins', label: 'Twins', idea: 'One twin stays on Earth, the other flies to a star and back. The moving clock ran slow all the way, so the traveller comes home younger.', plots: ['trip'], set: { b: 0.8, dist: 8 }, examples: [
      { id: 'half', label: 'At 0.5 c', controls: ['b', 'dist'], set: { b: 0.5 } },
    ] },
    { id: 'minkowski', label: 'Spacetime diagram', cam: 'flat', idea: 'Lightning strikes both ends of a train at the same moment for someone on the ground. The passenger in the middle meets the flash from the front first, and concludes that the front was struck first.', plots: [], examples: [
      { id: 'flip', label: 'Moving the other way: A first', controls: ['b'], set: { b: -0.6 } },
      { id: 'near-c', label: 'At 0.9 c: the axes close up', controls: ['b'], set: { b: 0.9 } },
    ] },
  ],
  controls: [{ title: 'Motion', items: [
    { id: 'b', label: 'Speed β = v/c', unit: '', min: -0.99, max: 0.99, step: 0.01 },
    { id: 'dist', label: 'Star distance', unit: 'ly', min: 1, max: 20, step: 0.5, show: (s) => s.case === 'twins' },
  ] }],
  plots: ['gamma', 'trip'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.4 }), C = k.cases(), bs = samples(0, 0.99, 160);
    const clock = (g) => ({ top: k.block({ size: [1.1, 0.8, 0.09], parent: g, color: DIM, metal: 0.8, rough: 0.2 }), bot: k.block({ size: [1.1, 0.8, 0.09], parent: g, color: DIM, metal: 0.8, rough: 0.2 }), post: [0, 1].map(() => k.rod({ r: 0.03, parent: g })), ph: k.ball({ r: 0.12, parent: g, color: LIGHT, shadow: 0 }), path: k.curve({ parent: g, max: 300, width: 2.4, color: LIGHT }) });
    const setClock = (o, x, z, h) => { o.top.set(x, 0, z + S0 + 0.05); o.bot.set(x, 0, z - 0.05); o.post.forEach((p, i) => p.between([x + (i ? 0.5 : -0.5), 0.3, z], [x + (i ? 0.5 : -0.5), 0.3, z + S0])); o.ph.set(x, 0, z + S0 * (0.09 + 0.82 * h)).glow(0.9); };
    const ship = (g, color) => { const q = k.group(g); k.solid(new THREE.CapsuleGeometry(0.2, 0.55, 8, 24).rotateZ(Math.PI / 2), { parent: q, color, metal: 0.4 }); k.solid(new THREE.ConeGeometry(0.17, 0.3, 24).rotateZ(-Math.PI / 2).translate(-0.5, 0, 0), { parent: q, color: METAL, metal: 0.5 }); return q; };

    C.on('clock', (g) => ({ rest: clock(g), move: clock(g), ship: k.block({ size: [1.9, 1.1, 0.16], parent: g, color: HOT }), wheels: [0, 1].map(() => k.disc({ r: 0.16, h: 1.2, parent: g, color: METAL })), ticks: createBalls(k, { n: 24, r: 0.12, parent: g }) }));
    C.on('twins', (g) => ({ earth: k.ball({ r: 0.55, parent: g, color: SIG, shadow: 0 }), star: k.ball({ r: 0.4, parent: g, color: LIGHT, shadow: 0 }), ship: ship(g, HOT), way: k.curve({ parent: g, max: 1, width: 1.4, color: '--ink-dim', dashed: true }), years: createBalls(k, { n: 160, r: 0.095, parent: g }), base: k.axis() }));
    C.on('minkowski', (g) => ({ bd: createBoard(k, { parent: g, id: 'st' }), light: k.curve({ parent: g, max: 700, width: 1.4, color: LIGHT }), grid: k.curve({ parent: g, max: 2400, width: 1, color: HOT }), axes: k.curve({ parent: g, max: 900, width: 3.2, color: HOT }), same: [BAD, GOOD].map((c) => k.curve({ parent: g, max: 420, width: 1.8, color: c, dashed: true })), ev: [BAD, GOOD].map((c) => k.ball({ r: 0.11, parent: g, color: c, shadow: 0 })), now: k.curve({ parent: g, max: 1, width: 2, color: '--accent' }),
      train: k.block({ size: [2 * U, 0.7, 0.5], parent: g, color: HOT }), wheels: Array.from({ length: 4 }, () => k.disc({ r: 0.12, h: 0.76, parent: g, color: METAL })), man: k.ball({ r: 0.14, parent: g, color: '--accent', shadow: 0 }), rail: k.curve({ parent: g, max: 1, width: 3, color: '--ink-dim' }), bolt: [BAD, GOOD].map((c) => k.curve({ parent: g, max: 6, width: 5, color: c })), ring: [BAD, GOOD].map((c) => k.curve({ parent: g, max: 80, width: 2.6, color: c })), meet: [BAD, GOOD].map((c) => k.ball({ r: 0.1, parent: g, color: c, shadow: 0 })) }));

    const draw = {
      clock(S, t) {
        const b = Math.abs(state.b), g = gamma(b), T = Math.min(t, TD), dir = state.b < 0 ? -1 : 1, x = dir * S0 * (-4 + b * T), zT = 0.75, zB = -1.95, h = (q) => 0.09 + 0.82 * tri(q);
        setClock(S.rest, -4 * S0, zT, tri(T)); setClock(S.move, x, zB, tri(T / g)); S.ship.set(x, 0, zB - 0.17); S.wheels.forEach((w, i) => w.set(x + (i ? 0.6 : -0.6), 0, zB - 0.3));
        S.rest.path.set([-4 * S0, 0, zT + S0 * 0.09, -4 * S0, 0, zT + S0 * h(T < 1 ? T : 1)]);
        S.move.path.set(samples(0, T, 260).flatMap((q) => [dir * S0 * (-4 + b * q), 0.02, zB + S0 * h(q / g)]));
        const n1 = Math.floor(T / 2 + 1e-9), n2 = Math.floor(T / (2 * g) + 1e-9); let i = 0; for (let j = 0; j < n1; j++) S.ticks.set(i++, -2.6 + 0.42 * j, 0, zT + 0.45, ctx.cssVar(SIG)); for (let j = 0; j < n2; j++) S.ticks.set(i++, -2.6 + 0.42 * j, 0, zT - 0.15, ctx.cssVar(HOT)); S.ticks.done(i);
        k.say('r', `standing clock: ${n1} tick${n1 === 1 ? '' : 's'}`, 1.2, 0, zT + 0.47, SIG); k.say('m', `moving clock: ${n2} tick${n2 === 1 ? '' : 's'}`, 1.2, 0, zT - 0.13, HOT);
        plots.gamma.draw({ xlim: [0, 1], ylim: [0, 8], cursor: b, series: [{ x: bs, y: bs.map(gamma), color: HOT, label: 'how many times slower, γ vs speed v/c' }], markers: [{ x: b, y: g, color: '--accent', r: 5 }] });
        hud.set('a', `At ${fmt(b)} c each tick of the moving clock takes ${fmt(g)} times longer`, 'good'); hud.set('b', `γ = 1/√(1 − ${fmt(b)}²) = ${fmt(g)}. Both spots of light move equally fast.`);
      },
      twins(S, t) {
        const b = Math.max(0.05, Math.abs(state.b)), g = gamma(b), T = twins(state.dist, b), u = clamp((t - 0.6) / 9.4), X0 = -4.4, X1 = -4.4 + 1.1 + 7.4 * state.dist / 20 + 1.2, away = u < 0.5, f = away ? 2 * u : 2 - 2 * u;
        S.earth.set(X0, 0.6, 1.5); S.star.set(X1, 0.6, 1.5).glow(0.7); S.way.set([X0 + 0.6, 0.6, 1.5, X1 - 0.4, 0.6, 1.5]); S.ship.position.set(mix(X0 + 0.9, X1 - 0.7, f), -0.1, 1.5); S.ship.rotation.z = away ? 0 : Math.PI;
        // one ball per year lived (or per 5, 10, … years when there are too many)
        const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((s) => T.earth / s <= 34), row = (n, z, c, i0) => { const m = Math.floor(n / step + 1e-6); for (let j = 0; j < m; j++) S.years.set(i0 + j, -4.4 + 0.27 * j, 0, z, ctx.cssVar(c)); return i0 + m; };
        const e = T.earth * u, q = e / g; S.years.done(row(q, -1.7, HOT, row(e, -0.55, SIG, 0)));
        k.say('e', `twin on Earth: ${fmt(e)} years older`, -3.2, 0, -0.1, SIG); k.say('q', `traveller: ${fmt(q)} years older`, -3.35, 0, -1.25, HOT); k.say('E', 'Earth', X0, 0.6, 2.35); k.say('s', `star, ${fmt(state.dist)} light-years away`, X1, 0.6, 2.2); k.say('n', step > 1 ? `one ball = ${step} years` : 'one ball = one year', 3.6, 0, -2.1);
        const v = samples(0.1, 0.99, 140); plots.trip.draw({ xlim: [0.1, 1], ylim: [0, Math.max(40, T.earth * 1.05)], cursor: b, series: [{ x: v, y: v.map((w) => twins(state.dist, w).earth), color: SIG, label: 'years on Earth vs speed v/c' }, { x: v, y: v.map((w) => twins(state.dist, w).traveller), color: HOT, label: 'years for the traveller' }] });
        hud.set('a', `Earth: 2 × ${fmt(state.dist)} / ${fmt(b)} = ${fmt(T.earth)} years. Traveller: ${fmt(T.earth)} / ${fmt(g)} = ${fmt(T.traveller)} years.`, 'good'); hud.set('b', 'Not the same for both: only the traveller turns round');
      },
      minkowski(S, t) {
        const b = state.b, T = mix(-1, 2.8, clamp(t / 11)), bd = S.bd.place({ x: [-3, 3], y: [-1.1, 2.9], at: [-3 * U, 3 * U, -0.75, -0.75 + 4 * U] }, { titles: ['x', 'time ct'] }), P = (tp, xp) => { const e = boost({ t: tp, x: xp }, -b); return [e.x, e.t]; };
        const seg = (a, c, f) => bd.path(samples(0, 1, 201).map((u) => [mix(a[0], c[0], u), mix(a[1], c[1], u)]), f), R = 9, gd = [];
        S.light.segments([...seg([-1, 0], [2, 3], 0.05), ...seg([1, 0], [-2, 3], 0.05)]);
        for (let j = -2; j <= 3; j++) if (j) gd.push(...seg(P(j, -R), P(j, R), 0.03), ...seg(P(-R, j), P(R, j), 0.03)); S.grid.segments(gd); S.axes.segments([...seg(P(0, -R), P(0, R), 0.04), ...seg(P(-R, 0), P(R, 0), 0.04)]);
        const A = { t: 0, x: -1 }, B = { t: 0, x: 1 }, ta = boost(A, b).t, tb = boost(B, b).t; [A, B].forEach((e, i) => { const tp = i ? tb : ta; S.same[i].segments(seg(P(tp, -R), P(tp, R), 0.06)); S.ev[i].set(...bd.at(e.x, 0, 0.12)).glow(0.4); });
        S.now.set([...bd.at(-3, T, 0.07), ...bd.at(3, T, 0.07)]);
        // the same x on the track below
        const z = -1.75, x = (v) => v * U; S.train.set(x(b * T), -0.6, z); S.wheels.forEach((w, i) => w.set(x(b * T) + [-0.85, -0.55, 0.55, 0.85][i] * U, -0.6, z - 0.33)); S.man.set(x(b * T), -0.95, z + 0.42).glow(0.3); S.rail.set([-3 * U, -0.6, z - 0.46, 3 * U, -0.6, z - 0.46]);
        const near = T > -0.02 && T < 0.28; S.bolt.forEach((c, i) => { const q = (i ? 1 : -1) * U; c.object.visible = near; if (near) c.set([q, -1, z + 1.0, q + 0.12, -1, z + 0.72, q - 0.08, -1, z + 0.62, q, -1, z + 0.25]); });
        // the light of each strike: a pulse along the track in both directions
        S.ring.forEach((c, i) => { c.object.visible = T > 0; if (T <= 0) return; const q = i ? 1 : -1, s = []; for (const d of [-1, 1]) { const p = q + d * T; if (Math.abs(p) < 3) s.push(x(p), -1, z - 0.4, x(p), -1, z + 0.62); } if (s.length) c.segments(s); else c.object.visible = false; });
        const tA = 1 / (1 - b), tB = 1 / (1 + b); [tA, tB].forEach((q, i) => { if (T >= q && q < 2.8) S.meet[i].set(...bd.at(b * q, q, 0.13)).glow(0.6); else S.meet[i].show(false); });
        const pa = bd.at(-1, 0), pb = bd.at(1, 0); k.say('A', 'A', pa[0] - 0.05, -0.2, pa[2] - 0.27, BAD); k.say('B', 'B', pb[0] + 0.05, -0.2, pb[2] - 0.27, GOOD); k.say('n', 'now', 3 * U + 0.3, -0.1, bd.at(0, T)[2], '--accent'); k.say('m', T > Math.min(tA, tB) && T < Math.min(tA, tB) + 0.6 ? `the passenger sees ${tB < tA ? 'B' : 'A'}` : '', x(b * T) + 1.45, -0.95, z + 0.45, '--accent');
        const r = 2.7; k.say('ax', 'train time', ...bd.at(b * r, r, 0.2), HOT);
        hud.set('a', `On the ground: A and B at the same time. On the train: ${Math.abs(b) < 0.005 ? 'at the same time too' : `${tb < ta ? 'B' : 'A'} comes first, by ${fmt(Math.abs(ta - tb))}`}`, 'good'); hud.set('b', `Difference = 2γβ = 2 × ${fmt(gamma(b))} × ${fmt(Math.abs(b))}. Orange: the train’s own lines of time and place.`);
      },
    };
    return C.run(draw, { clock: TD + 0.5, twins: 12, minkowski: 12 });
  },
};
