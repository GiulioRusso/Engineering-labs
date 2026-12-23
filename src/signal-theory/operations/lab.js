// Four things you can do to a signal: shift it, stretch it, flip it, add another one. The original stays behind as a
// shadow; the new signal moves from there to its new place and back.
import { createKit, KITCAMS, fmt, samples, sway } from '../../lib/viz/kit.js';

const D = 8, N = 500, U = 0.95, FL = 1.7, xs = samples(-6, 6, N);
// a shape with a clear front and back: it rises fast and falls slowly, from t = 0 to 3 s
export const shape = (t) => (t < 0 || t > 3 ? 0 : t < 0.6 ? t / 0.6 : (3 - t) / 2.4);
export const other = (t) => 0.55 * Math.sin(2 * Math.PI * 0.9 * t) * Math.exp(-(((t - 1) / 2.2) ** 2));

export default {
  id: 'operations', title: 'Operations on signals', size: 6, plain: true, cam: 'front', cameras: KITCAMS, duration: D,
  defaults: { t0: 2, a: 2, b: 0, g: 1 },
  cases: [
    { id: 'shift', label: 'Shift', idea: 'x(t − 2) is the same signal, two seconds later: it moves to the right.', examples: [{ id: 'early', label: 'x(t + 2): earlier, to the left', controls: ['t0'], set: { t0: -2 } }] },
    { id: 'scale', label: 'Scale', idea: 'x(2t) runs twice as fast: everything happens in half the time. The signal gets narrower, not wider.', examples: [{ id: 'slow', label: 'x(t/2): slow motion', controls: ['a'], set: { a: 0.5 } }] },
    { id: 'flip', label: 'Flip', idea: 'x(−t) is the film played backwards: what came last now comes first.', examples: [{ id: 'both', label: 'Flip, then shift: x(2 − t)', controls: ['b'], set: { b: 2 } }] },
    { id: 'sum', label: 'Sum', idea: 'To add two signals, stack them: at every instant one height on top of the other.', examples: [{ id: 'minus', label: 'Subtract: the heights go down', controls: ['g'], set: { g: -1 } }] },
  ],
  controls: [
    { title: 'Operation', items: [
      { id: 't0', label: 'Delay t₀', unit: 's', min: -3, max: 3, step: 0.1, show: (s) => s.case === 'shift' }, { id: 'a', label: 'Speed a', unit: '×', min: 0.4, max: 3, step: 0.05, show: (s) => s.case === 'scale' },
      { id: 'b', label: 'Then shift by', unit: 's', min: -3, max: 3, step: 0.1, show: (s) => s.case === 'flip' }, { id: 'g', label: 'How much of the second', unit: '×', min: -2, max: 2, step: 0.1, show: (s) => s.case === 'sum' },
    ] },
  ],
  hud: [{ id: 'a', label: 'formula' }, { id: 'b', label: 'check' }],

  setup(ctx) {
    const { state, time, hud } = ctx, k = createKit(ctx, { floor: -FL }), old = k.trace({ color: '--c-ref', max: N, width: 2, opacity: 0.16, y: 0.5 }), neu = k.trace({ color: '--c-B', max: N, width: 3.4, opacity: 0.3, y: 0 }), add = k.trace({ color: '--c-I', max: N, width: 2, opacity: 0.3, y: 0.25 }), ax = k.axis(), arrow = k.vector('--c-E', 0.04), peak = [k.ball({ r: 0.1, color: '--c-ref' }), k.ball({ r: 0.1, color: '--c-E' })], post = k.curve({ max: 40, width: 1.6, color: '--c-I' });
    return {
      changed() { k.clear(); add.show(false); post.segments([]); arrow.group.visible = false; ctx.setClock(D); },
      update() {
        const s = state, u = sway(time.t / D), Z = -0.9, H = 1.9, c = s.case, X = (t) => U * t; let f, label, map;
        if (c === 'shift') { const d = s.t0 * u; f = (t) => shape(t - d); map = (t) => t + d; label = `y(t) = x(t ${s.t0 >= 0 ? '−' : '+'} ${fmt(Math.abs(s.t0))})`; }
        else if (c === 'scale') { const a = s.a ** u; f = (t) => shape(a * t); map = (t) => t / a; label = `y(t) = x(${fmt(s.a)} · t)`; }
        else if (c === 'flip') { const m = Math.cos(Math.PI * Math.min(1, 1.6 * u)), d = s.b * Math.max(0, 2.67 * u - 1.67); f = (t) => (Math.abs(m) < 0.02 ? 0 : shape((t - d) / m)); map = (t) => t * m + d; label = s.b ? `y(t) = x(${fmt(s.b)} − t)` : 'y(t) = x(−t)'; }
        else { f = (t) => shape(t) + s.g * u * other(t); map = (t) => t; label = `y(t) = x(t) ${s.g < 0 ? '−' : '+'} ${Math.abs(s.g) === 1 ? '' : `${fmt(Math.abs(s.g))} · `}z(t)`; }
        const px = xs.map(X), put = (tr, h, y, z = Z) => tr.set(px, h, y, z);
        put(old, xs.map((t) => H * shape(t)), 0.5); put(neu, xs.map((t) => H * f(t)), 0); ax.set(X(-6), X(6) + 0.2, 0, Z, [-4, -2, 0, 2, 4].map((t) => [X(t), t ? `${fmt(t)}` : '0']), 't (s)');
        const p0 = 0.6, p1 = map(p0), top = Z + H + 0.35; peak[0].set(X(p0), 0.5, Z + H * shape(p0)); peak[1].set(X(p1), 0, Z + H * f(p1)); const L = X(p1) - X(p0); arrow.set([X(p0), 0, top], [Math.sign(L) || 1, 0, 0], c === 'sum' ? 0 : Math.abs(L));
        k.say('old', 'before', X(p0) + (L > 0.5 ? -0.55 : 0.6), 0.5, Z + H + (c === 'sum' ? 0.25 : 0.05), '--c-ref');
        if (c === 'sum') { // the second signal carried on top of the first, with posts between
          put(add, xs.map((t) => H * s.g * other(t)), 0.25, Z + 2.75); post.segments(samples(0.15, 2.85, 12).flatMap((t) => { const b = H * shape(t); return [X(t), -0.05, Z + b, X(t), -0.05, Z + b + H * s.g * u * other(t)]; })); k.say('z', 'the second, z(t)', X(4), 0.25, Z + 3.1, '--c-I');
        }
        hud.set('a', label); const tc = c === 'shift' ? 0.6 + s.t0 : c === 'scale' ? 0.6 / s.a : c === 'flip' ? s.b - 0.6 : 0.6;
        hud.set('b', c === 'sum' ? `at t = 0.6 s: ${fmt(shape(0.6))} ${s.g < 0 ? '−' : '+'} ${fmt(Math.abs(s.g * other(0.6)), 2)} = ${fmt(shape(0.6) + s.g * other(0.6), 2)}` : `the peak was at 0.6 s, now at ${fmt(tc, 2)} s: put t = ${fmt(tc, 2)} in the formula and you get x(0.6)`);
      },
      theme() { k.theme(); },
    };
  },
};
