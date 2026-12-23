// Motion: a ball that is thrown, a ball on a string, two carts that collide.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createKnob } from '../../lib/viz/knob.js';
import { niceStep } from '../../lib/viz/graph2d.js';
import { createCart } from '../../control-systems/scene.js';
import { createArrow, createColumns, G as GOOD, B, E, I, F, R, DIM, DARK } from '../scene.js';
import { projectile, range, apex, circular, collide, G } from './model.js';

const FL = -2.4, W = 0.8;

export default {
  id: 'motion-energy', title: 'Motion, momentum and energy', size: 6, plain: true, cam: 'front', cameras: KITCAMS, duration: 4,
  defaults: { v0: 15, angle: Math.PI / 4, h0: 0, m: 1, drag: false, cd: 0.02, r: 2, w: 1.5, m1: 2, m2: 1, u1: 2, u2: -1, e: 1 },
  cases: [
    { id: 'projectile', label: 'Projectile', idea: 'A thrown ball does two things at once: it goes sideways at a steady pace, and it falls like any dropped stone. Look at the shadows on the ground: always the same distance apart.', plots: [], examples: [
      { id: 'd45', label: '45°: the longest range', controls: ['angle'], set: { angle: Math.PI / 4 } },
      { id: 'd30', label: '30°…', controls: ['angle'], set: { angle: Math.PI / 6 } },
      { id: 'd60', label: '…and 60°: same range', controls: ['angle'], set: { angle: Math.PI / 3 } },
      { id: 'up', label: 'Straight up', controls: ['v0'], set: { angle: Math.PI / 2 } },
      { id: 'cliff', label: 'Thrown level from a cliff', controls: ['v0', 'h0'], set: { angle: 0, h0: 15 } },
      { id: 'drag', label: 'With air drag', controls: ['cd', 'v0'], set: { v0: 30, drag: true, cd: 0.01 } },
    ] },
    { id: 'circular', label: 'Circular', cam: 'above', idea: 'The ball never changes speed, but it changes direction all the time. That needs a pull towards the centre: cut the string, and it flies off straight along the dashed line.', plots: [], examples: [
      { id: 'fast', label: 'Double ω: 4× acceleration', controls: ['w'], set: { w: 3 } },
      { id: 'big', label: 'Bigger circle, same ω', controls: ['r'], set: { r: 4 } },
    ] },
    { id: 'collision', label: 'Collision', idea: 'Two carts hit each other. Whatever one gains in mass times speed, the other loses, so the total is the same before and after. The energy of motion may shrink.', plots: ['p'], set: { m1: 1, m2: 1, u1: 2, u2: 0, e: 1 }, examples: [
      { id: 'heavy', label: 'Heavy hits light', controls: ['m1'], set: { m1: 5 } },
      { id: 'light', label: 'Light hits heavy: bounces back', controls: ['m2'], set: { m2: 5 } },
      { id: 'head', label: 'Head-on, equal and opposite', controls: ['u1', 'u2'], set: { u1: 2, u2: -2 } },
      { id: 'half', label: 'Half bouncy: e = 0.5', controls: ['e'], set: { e: 0.5 } },
      { id: 'stick', label: 'They stick: e = 0', controls: ['e'], set: { e: 0 } },
    ] },
  ],
  controls: [
    { title: 'Throw (or drag the arrow)', show: (s) => s.case === 'projectile', items: [
      { id: 'angle', label: 'Angle θ', unit: '°', k: 180 / Math.PI, min: 0, max: Math.PI / 2, step: Math.PI / 360 },
      { id: 'v0', label: 'Speed v₀', unit: 'm/s', min: 1, max: 40, step: 0.1 },
    ] },
    { title: 'Height and air', fold: true, show: (s) => s.case === 'projectile', items: [
      { id: 'h0', label: 'Height h₀', unit: 'm', min: 0, max: 20, step: 0.1 },
      { id: 'drag', label: 'Air drag', type: 'check' },
      { id: 'cd', label: 'Drag c = ½ρC_dA/m', unit: '1/m', min: 0.001, max: 0.1, log: true, show: (s) => s.drag },
    ] },
    { title: 'Circle', show: (s) => s.case === 'circular', items: [
      { id: 'w', label: 'Angular speed ω', unit: 'rad/s', min: 0.2, max: 6, step: 0.05 },
      { id: 'r', label: 'Radius r', unit: 'm', min: 0.5, max: 5, step: 0.05 },
      { id: 'm', label: 'Mass m', unit: 'kg', min: 0.1, max: 10, log: true },
    ] },
    { title: 'Carts', show: (s) => s.case === 'collision', items: [
      { id: 'm1', label: 'Mass 1', unit: 'kg', min: 0.2, max: 10, log: true },
      { id: 'e', label: 'Bounciness e', unit: '', min: 0, max: 1, step: 0.01, hint: '1 elastic, 0 sticky' },
    ] },
    { title: 'More', fold: true, show: (s) => s.case === 'collision', items: [
      { id: 'm2', label: 'Mass 2', unit: 'kg', min: 0.2, max: 10, log: true },
      { id: 'u1', label: 'Speed 1', unit: 'm/s', min: -3, max: 4, step: 0.05 },
      { id: 'u2', label: 'Speed 2', unit: 'm/s', min: -4, max: 3, step: 0.05 },
    ] },
  ],
  plots: [{ id: 'p', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: FL }), C = k.cases(); let P = null, u = 1, D = 2, KV = 0.1, H0 = FL;
    C.on('projectile', (g) => { const knob = createKnob(g, GOOD, 0.13); ctx.handles.add({ object: knob.group, axes: 'xz', hint: 'drag to aim', get: () => knob.get(), set: ([x, , z]) => { const a = x + 5, b = z - H0; state.v0 = clamp(Math.hypot(a, b) / KV, 1, 40); state.angle = clamp(Math.atan2(b, a), 0, Math.PI / 2); ctx.requestUpdate(); ctx.panelSync(); } });
      return { knob, ball: k.ball({ parent: g, r: 0.19, color: B }), ghosts: Array.from({ length: 24 }, () => k.ball({ parent: g, r: 0.1, color: B, shadow: 0 }).fade(0.45)), feet: k.curve({ parent: g, max: 24, width: 1.3, color: DIM, dashed: true }), spots: Array.from({ length: 24 }, () => k.solid(k.disc({ parent: g, r: 0.09, h: 0.02 }).show(false).mesh.geometry.clone().rotateX(Math.PI / 2), { parent: g, color: E })), path: k.curve({ parent: g, max: 500, width: 1.6, color: DIM, dashed: true }), vac: k.curve({ parent: g, max: 500, width: 1.4, color: E, dashed: true }), aim: createArrow(k, { parent: g, color: GOOD, id: 'aim' }), vx: createArrow(k, { parent: g, color: E, id: 'vx' }), vy: createArrow(k, { parent: g, color: F, id: 'vy' }), cliff: k.block({ parent: g, color: DARK }) }; });
    C.on('circular', (g) => ({ post: k.rod({ parent: g, r: 0.07, color: DARK }), str: k.rod({ parent: g, r: 0.02, color: '--ink' }), ball: k.ball({ parent: g, r: 0.24, color: B }), ring: k.curve({ parent: g, max: 120, width: 1.8, color: DIM, dashed: true }), tail: k.curve({ parent: g, max: 60, width: 4, color: B }), tan: k.curve({ parent: g, max: 2, width: 2, color: R, dashed: true }), v: createArrow(k, { parent: g, color: GOOD, id: 'v', r: 0.06 }), a: createArrow(k, { parent: g, color: F, id: 'a', r: 0.06 }) }));
    C.on('collision', (g) => ({ rail: k.block({ parent: g, size: [13.6, 1.5, 0.08], color: DARK }), carts: [B, I].map((c) => createCart(k, { parent: g, color: c, w: W, d: 0.9 })), spring: k.spring({ parent: g, turns: 4, r: 0.12, color: GOOD }), v: [B, I].map((c, i) => createArrow(k, { parent: g, color: c, id: `v${i}`, r: 0.055 })), flash: k.ball({ parent: g, r: 0.4, color: E, shadow: 0 }), col: createColumns(k, { parent: g }) }));
    const cartsAt = (t) => { const { m1, m2, u1, u2, e } = state, x1 = -2.4, x2 = 1.2, gap = x2 - x1 - W, tc = u1 > u2 ? gap / (u1 - u2) : Infinity, [v1, v2] = collide(m1, m2, u1, u2, e); if (t < tc) return { x: [x1 + u1 * t, x2 + u2 * t], v: [u1, u2], tc }; const c = x1 + u1 * tc; return { x: [c + v1 * (t - tc), c + W + v2 * (t - tc)], v: [v1, v2], tc }; };
    const configure = () => {
      if (state.case === 'projectile') { P = projectile({ v0: state.v0, th: state.angle, h0: state.h0, c: state.drag ? state.cd : 0 }); const Rx = Math.max(...P.x, state.drag ? range(state.v0, state.angle, state.h0) : 0), H = Math.max(...P.y); u = Math.min(10 / Math.max(Rx, 5), 4.8 / Math.max(H, 2)); D = P.t.at(-1); KV = 2.4 / 20; ctx.setClock(D + 1); }
      else if (state.case === 'circular') ctx.setClock(2 * Math.PI / state.w); else { const { tc } = cartsAt(0); ctx.setClock(Number.isFinite(tc) ? Math.min(9, tc + 2.6) : 4); }
    };
    const draw = {
      projectile(S, t) {
        const X = (x) => -5 + x * u, Z = (y) => FL + 0.12 + y * u, i = clamp(Math.round((t - 0.3) / 1e-3), 0, P.t.length - 1), x = P.x[i], y = P.y[i], vx = P.vx[i], vy = P.vy[i], pts = []; H0 = Z(state.h0); for (let j = 0; j < P.t.length; j += Math.max(1, Math.floor(P.t.length / 300))) pts.push(X(P.x[j]), 0, Z(P.y[j])); S.path.set(pts); S.vac.object.visible = state.drag; if (state.drag) { const Q = projectile({ v0: state.v0, th: state.angle, h0: state.h0 }); S.vac.set(samples(0, Q.t.length - 1, 200).flatMap((j) => { j = Math.floor(j); return [X(Q.x[j]), 0.1, Z(Q.y[j])]; })); }
        const st = niceStep(D, 9), seg = []; S.ghosts.forEach((b, n) => { const j = Math.round(n * st / 1e-3), on = j <= i && j < P.t.length; b.show(on); S.spots[n].show(on); if (on) { b.set(X(P.x[j]), 0.05, Z(P.y[j])); S.spots[n].set(X(P.x[j]), 0.05, FL + 0.02); seg.push(X(P.x[j]), 0.05, FL, X(P.x[j]), 0.05, Z(P.y[j])); } }); S.feet.segments(seg); S.ball.set(X(x), 0, Z(y));
        S.cliff.show(state.h0 > 0.2); if (state.h0 > 0.2) { S.cliff.mesh.scale.set(1.6, 1.6, state.h0 * u); S.cliff.set(-5.75, 0, FL + state.h0 * u / 2); } const o = [X(x), -0.25, Z(y)], kv = 0.075; S.vx.set(o, [Math.sign(vx) || 1, 0, 0], Math.abs(vx) * kv, `${fmt(vx)} m/s`); S.vy.set(o, [0, 0, Math.sign(vy) || 1], Math.abs(vy) * kv, `${fmt(vy)} m/s`); const q = [Math.cos(state.angle), 0, Math.sin(state.angle)], L = state.v0 * KV; S.aim.set([-5, -0.3, H0], q, L * (t < 0.3 ? 1 : 0.999)); S.aim.material.transparent = true; S.aim.material.opacity = 0.5; S.knob.set([-5 + q[0] * L, -0.35, H0 + q[2] * L]);
        const R0 = P.x.at(-1); k.say('R', `${fmt(R0)} m`, X(R0), 0, FL - 0.25, '--ink'); hud.set('a', `It lands ${fmt(R0)} m away after ${fmt(D)} s; highest point ${fmt(Math.max(...P.y))} m`, 'good'); hud.set('b', state.drag ? `Without air (yellow) it would reach ${fmt(range(state.v0, state.angle, state.h0))} m. The air pushes back harder the faster it goes, so the fall is steeper than the climb.` : `Sideways ${fmt(vx)} m/s, always the same. Upwards ${fmt(state.v0 * Math.sin(state.angle))} m/s at the start, less ${fmt(G)} every second. Balls and shadows are ${fmt(st)} s apart.`);
      },
      circular(S, t) {
        const q = 3.4 / Math.max(3.4, state.r), p = circular(state.r, state.w, t), z = FL + 0.9, v = state.r * state.w, a = v * state.w, at = [p.p[0] * q, p.p[1] * q, z], ph = state.w * t; S.post.between([0, 0, FL], [0, 0, z + 0.1]); S.str.between([0, 0, z], at); S.ball.set(...at); S.ring.set(samples(0, 2 * Math.PI, 100).flatMap((w) => [state.r * q * Math.cos(w), state.r * q * Math.sin(w), z])); S.tail.set(samples(ph - 1, ph, 40).flatMap((w) => [state.r * q * Math.cos(w), state.r * q * Math.sin(w), z])); const T = [-Math.sin(ph), Math.cos(ph), 0]; S.tan.set([...at, at[0] + T[0] * 3.4, at[1] + T[1] * 3.4, z]);
        S.v.set(at, T, clamp(v * 0.35, 0.3, 2.6), `v = ${fmt(v)} m/s`); S.a.set(at, [-Math.cos(ph), -Math.sin(ph), 0], clamp(a * 0.22, 0.25, state.r * q * 0.92), `a = ${fmt(a)} m/s²`, 0.15); hud.set('a', `Speed v = ωr = ${fmt(v)} m/s, pull towards the centre a = v²/r = ${fmt(a)} m/s²`, 'good'); hud.set('b', `One turn takes 2π/ω = ${fmt(2 * Math.PI / state.w)} s. The string must pull with m·a = ${fmt(state.m * a)} N on ${fmt(state.m)} kg.`);
      },
      collision(S, t) {
        const c = cartsAt(t), { m1, m2 } = state, u0 = 1.55, off = -0.6, ms = [m1, m2], ke = (v) => 0.5 * m1 * v[0] ** 2 + 0.5 * m2 * v[1] ** 2, z0 = FL + 0.08; S.rail.set(0, 0, FL + 0.03); S.carts.forEach((q, i) => { const s = 0.78 + 0.34 * Math.cbrt(ms[i]), x = (c.x[i] + (i ? W / 2 : -W / 2)) * u0 + off + (i ? 0 : 0); q.show(Math.abs(x) < 6.6); if (Math.abs(x) < 6.6) { q.group.scale.set(u0 * 0.98, 1, s); q.set(x, 0, z0); } S.v[i].set([x, -0.6, z0 + s * 1.1 + 0.25], [Math.sign(c.v[i]) || 1, 0, 0], Math.abs(x) < 6.6 ? Math.abs(c.v[i]) * 0.55 : 0, `${fmt(c.v[i])} m/s`); k.say(`m${i}`, Math.abs(x) < 6.6 ? `${fmt(ms[i])} kg` : '', x, -0.6, z0 + 0.45, 'white'); });
        S.spring.object.visible = false; const f = Math.abs(t - c.tc) < 0.25 ? 1 - Math.abs(t - c.tc) / 0.25 : 0; S.flash.show(f > 0); if (f) S.flash.set((c.x[0] + 0) * u0 + off, -0.3, z0 + 0.6).fade(0.6 * f).glow(1); const after = t >= c.tc, K0 = ke([state.u1, state.u2]), K1 = ke(c.v), pp = ms.map((m, i) => m * c.v[i]), p = pp[0] + pp[1]; S.col.show(false);
        const Dp = ctx.time.D || 6, T = samples(0, Dp, 300), at = T.map(cartsAt); plots.p.draw({ xlim: [0, Dp], cursor: t, series: [{ x: T, y: at.map((q) => m1 * q.v[0]), color: B, label: 'mass × speed (kg·m/s) vs time (s): cart 1' }, { x: T, y: at.map((q) => m2 * q.v[1]), color: I, label: 'cart 2' }, { x: T, y: at.map((q) => m1 * q.v[0] + m2 * q.v[1]), color: '--ink', dash: [5, 4], label: 'total' }] });
        hud.set('a', Number.isFinite(c.tc) ? `Total mass × speed: ${fmt(pp[0])} ${pp[1] < 0 ? '−' : '+'} ${fmt(Math.abs(pp[1]))} = ${fmt(p)} kg·m/s, before and after` : 'They never meet: the second cart is not slower', 'good'); hud.set('b', `Energy of motion now ${fmt(K1)} J${after ? ` of the ${fmt(K0)} J at the start: ${Math.abs(1 - K1 / K0) < 1e-6 ? 'nothing lost' : `${fmt(100 * (1 - K1 / K0))} % became heat, noise and dents`}` : ''}. They part at ${fmt(state.e)} times the speed at which they met.`);
      },
    };
    const run = C.run(draw), ch = run.changed; run.changed = (id) => { ch(id); configure(); }; return run;
  },
};
