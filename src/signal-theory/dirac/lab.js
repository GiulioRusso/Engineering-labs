// The Dirac delta: a push that gets shorter and stronger while its area stays 1, and always leaves the cart at
// the same speed; then the same narrow rectangle sliding along a signal and reading one value of it.
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { height, signal, pick, speed, place } from './model.js';

const D = 9, S = 1.15;

export default {
  id: 'dirac', title: 'The Dirac delta', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { w: 0.5, t0: 1, wp: 0.6, slide: true },
  cases: [
    { id: 'squeeze', label: 'Shorter and stronger', idea: 'Push a cart for less time but harder, keeping force × time = 1. It always ends at the same speed. Shrink the time to zero and you get the Dirac delta.', examples: [
      { id: 'long', label: 'A long gentle push', controls: ['w'], set: { w: 2 } },
      { id: 'kick', label: 'Almost a delta: a kick', controls: ['w'], set: { w: 0.05 } },
    ] },
    { id: 'pick', label: 'It reads one value', idea: 'Multiply a signal by a narrow rectangle of area 1 and add up: what comes out is the value of the signal at that instant.', examples: [
      { id: 'wide', label: 'Too wide: it averages', controls: ['wp'], set: { wp: 2.4 } },
      { id: 'thin', label: 'Very thin: the exact value', controls: ['wp', 't0'], set: { wp: 0.06, slide: false } },
    ] },
  ],
  controls: [
    { title: 'Push', show: (s) => s.case === 'squeeze', items: [{ id: 'w', label: 'How long it lasts, w', unit: 's', min: 0.05, max: 2, log: true }] },
    { title: 'Rectangle', show: (s) => s.case === 'pick', items: [{ id: 'wp', label: 'Width w', unit: 's', min: 0.05, max: 3, log: true }, { id: 'slide', label: 'Slide along the signal', type: 'check' }, { id: 't0', label: 'Where, t₀', unit: 's', min: -3.6, max: 3.6, step: 0.05, show: (s) => !s.slide }] },
  ],
  hud: [{ id: 'a', label: 'rectangle' }, { id: 'b', label: 'result' }],

  setup(ctx) {
    const { state, time, hud } = ctx, k = createKit(ctx, { floor: -1.9 }), sig = k.trace({ color: '--c-B', max: 700, width: 3, opacity: 0.1, y: 0 }), part = k.trace({ color: '--c-v', max: 200, width: 0, opacity: 0.6, y: -0.02 }), box = k.box({ color: '--c-I', opacity: 0.22 }), ax = [k.axis(), k.axis()], ball = k.ball({ r: 0.11, color: '--c-v' }), out = k.trace({ color: '--c-v', max: 700, width: 3, opacity: 0.12, y: 0 }), line = k.curve({ max: 2, width: 1.4, dashed: true, color: '--c-v' });
    const cart = k.group(), body = k.block({ size: [1.1, 0.6, 0.42], color: '--c-B', parent: cart }), wheels = [-0.35, 0.35].map((x) => { const d = k.disc({ r: 0.16, h: 0.66, color: '--c-south', parent: cart }); d.set(x, 0, -0.24); const m = k.block({ size: [0.05, 0.68, 0.24], color: '--c-ref', parent: cart }); m.set(x, 0, -0.24); return m; }), hand = k.vector('--c-I', 0.07), vel = k.vector('--c-v', 0.045), now = k.curve({ max: 1, width: 1.6, color: '--ink' });
    return {
      changed() { k.clear(); const q = state.case === 'squeeze'; cart.visible = q; hand.group.visible = vel.group.visible = false; now.segments([]); line.segments([]); part.show(false); out.show(false); ball.show(false); ax[1].show(false); if (q) hud.show('b', true); ctx.setClock(state.case === 'pick' && !state.slide ? 0 : D); },
      update() {
        const s = state, t = time.t;
        if (s.case === 'squeeze') {
          // the push starts at 1.5 s; on the graph 1 s is S units, and a height of 1 is 0.55 units, squeezed when it gets very tall
          const w = s.w, q = t - 1.5, H = height(w), z0 = -0.15, gx = -4.6, u = (h) => 2.5 * h / (h + 3), V = speed(q, w), X = -4.2 + 1.15 * place(q, w), on = q >= 0 && q < w, a = gx + 1.5 * S;
          box.set(a, a + Math.max(0.02, w * S), -0.02, 0.02, z0, z0 + u(H)); box.fade(0.35, 1); ax[0].set(gx, gx + 4.7, 0, z0, [[a, '0'], [a + S, '1 s'], [a + 2 * S, '2 s']]); now.segments([gx + S * Math.min(t, 4), 0, z0 - 0.1, gx + S * Math.min(t, 4), 0, z0 + 2.4]);
          k.say('h', `force ${fmt(H)} N`, a + w * S + 0.75, 0, z0 + u(H), '--c-I'); k.say('w', `${fmt(w, 2)} s`, a + w * S / 2, 0, z0 - 0.5, '--c-I'); k.say('area', `area ${fmt(H)} × ${fmt(w, 2)} = 1`, a + 2.7, 0, z0 + 1.1);
          cart.position.set(X, 0, -1.48); wheels.forEach((m) => { m.mesh.rotation.y = 1.15 * place(q, w) / 0.16; }); hand.set([X - 0.7 - 0.12 - Math.min(1.6, 0.35 + 0.2 * H), 0, -1.45], [1, 0, 0], on || (q >= 0 && q < 0.12) ? Math.min(1.6, 0.35 + 0.2 * H) : 0); vel.set([X + 0.6, 0, -1.45], [1, 0, 0], 1.1 * V); k.say('v', V > 0.02 ? `${fmt(V, 2)} m/s` : 'a cart of 1 kg at rest', X, 0, -0.95, '--c-v');
          // its speed on a second graph
          const xs = samples(1.1, 5.5, 300), g = (x) => speed((x - 1.1) / S - 1, w), tt = Math.min(t, 1.5 + 2.7) - 0.5; out.set(xs.filter((x) => (x - 1.1) / S < tt), xs.filter((x) => (x - 1.1) / S < tt).map((x) => 1.3 * g(x)), 0, z0); ax[1].set(1.1, 5.7, 0, z0, [], '');
          k.say('sp', 'speed of the cart', 4.6, 0, z0 + 1.62, '--c-v'); hud.set('a', `${fmt(w, 2)} s wide, ${fmt(H)} N tall: area 1`); hud.set('b', q < 0 ? 'waiting for the push' : V < 1 ? `the cart is gaining speed: ${fmt(V, 2)} m/s` : '1 m/s, whatever the width of the push ✓', V >= 1 ? 'good' : '');
        } else {
          const w = s.wp, u = t / D, t0 = s.slide ? -3.6 + 7.2 * (0.5 - 0.5 * Math.cos(2 * Math.PI * u)) : s.t0, Z = -1.4, sc = 1.15, X = (q) => q * 1.25, xs = samples(-4.1, 4.1, 600), v = pick(signal, t0, w), h = height(w), hb = Math.min(3.6, 0.5 * h + 0.6);
          sig.set(xs.map(X), xs.map((q) => sc * signal(q)), 0, Z); ax[0].set(X(-4.2), X(4.3), 0, Z, [], 't');
          box.set(X(t0 - w / 2), X(t0 + w / 2), -0.06, 0.06, Z, Z + hb); box.fade(0.16, 1); const ps = samples(t0 - w / 2, t0 + w / 2, 60); part.set(ps.map(X), ps.map((q) => sc * signal(q)), -0.02, Z);
          ball.set(X(t0), -0.1, Z + sc * v); line.segments([X(t0), -0.1, Z + sc * v, X(-4.2), -0.1, Z + sc * v]); k.say('v', `out: ${fmt(v, 3)}`, X(-4.2) - 0.1, -0.1, Z + sc * v + 0.22, '--c-v'); k.say('h', `${fmt(w, 2)} s × ${fmt(h)} = 1`, X(t0), 0, Z - 0.6, '--c-I'); k.say('x', 'signal x(t)', X(3.3), 0, Z + sc * signal(3.3) + 0.35, '--c-B'); k.say('t0', 't₀', X(t0), 0, Z - 0.28);
          const e = v - signal(t0); hud.set('a', `${fmt(w, 2)} s wide, ${fmt(h)} tall, centred on t₀ = ${fmt(t0, 2)} s`); hud.set('b', `product added up = ${fmt(v)}; true value x(t₀) = ${fmt(signal(t0))}${Math.abs(e) < 0.01 ? ' ✓' : `: off by ${fmt(Math.abs(e), 2)}, the rectangle averages its neighbours`}`, Math.abs(e) < 0.01 ? 'good' : Math.abs(e) > 0.1 ? 'bad' : '');
        }
        if (s.case === 'squeeze') { sig.show(false); part.show(false); ball.show(false); line.segments([]); }
      },
      theme() { k.theme(); },
    };
  },
};
