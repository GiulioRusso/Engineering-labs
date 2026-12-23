// Flight: a light aircraft and the forces that hold it up: level flight, a banked turn on its real circle, and the stall.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createAircraft } from '../models.js';
import { PLANE, CL, forces, trimAlpha, stallSpeed, stallAlpha, isa, G } from './model.js';

const deg = Math.PI / 180, UP = '--c-B', DOWN = '--c-F', BACK = '--c-I', PULL = '--c-v', BAD = '--c-north', DIM = '--c-ref';

export default {
  id: 'flight-envelope', title: 'Flight: lift, drag, envelope', size: 6, plain: true, cam: 'wing', cameras: { ...KITCAMS, wing: { pos: [7, -13.5, 4.5], target: [0, 0, 0] }, circle: { pos: [0, -14, 9], target: [0, 0.6, 0] } }, duration: 8,
  defaults: { V: 55, h: 1000, alpha: 4 * deg, bank: 30 * deg },
  cases: [
    { id: 'flight', label: 'Flight', idea: 'The wings push air down, and the air pushes the aircraft up. Slower air pushes less, so a slow aircraft must raise its nose to make the same lift.', plots: ['cl'], examples: [
      { id: 'slow', label: 'Slow: big angle of attack', controls: ['V'], set: { V: 30 } },
      { id: 'fast', label: 'Fast: small angle', controls: ['V'], set: { V: 80 } },
      { id: 'high', label: 'Thin air at 4000 m', controls: ['h'], set: { h: 4000 } },
    ] },
    { id: 'turn', label: 'Turn', cam: 'circle', idea: 'To turn, an aircraft leans over: part of its lift now pulls it sideways, round the circle. The rest must still carry the weight, so the wings have to work harder.', plots: ['vn'], examples: [
      { id: 'b60', label: 'Turn, 60° bank: n = 2', controls: ['bank'], set: { V: 50, bank: 60 * deg } },
      { id: 'slowturn', label: 'Too slow for that bank', controls: ['V'], set: { V: 34, bank: 60 * deg } },
    ] },
    { id: 'stall', label: 'Stall', idea: 'Raise the nose and lift grows, but only up to about 15°. Beyond that the air no longer follows the top of the wing: it breaks into eddies and the lift collapses.', plots: ['cl'], set: { V: 30, alpha: 22 * deg }, examples: [
      { id: 'before', label: 'Just below the stall', controls: ['alpha'], set: { alpha: 15 * deg } },
      { id: 'neg', label: 'Negative angle: pushes down', controls: ['alpha'], set: { alpha: -3 * deg } },
    ] },
  ],
  controls: [
    { title: 'Aircraft', items: [
      { id: 'alpha', label: 'Angle of attack', unit: '°', k: 1 / deg, min: -5 * deg, max: 22 * deg, step: 0.1 * deg, show: (s) => s.case === 'stall' }, { id: 'bank', label: 'Bank', unit: '°', k: 1 / deg, min: 5 * deg, max: 70 * deg, step: deg, show: (s) => s.case === 'turn' },
      { id: 'V', label: 'Airspeed', unit: 'm/s', min: 20, max: 82, step: 0.5 }, { id: 'h', label: 'Altitude', unit: 'm', min: 0, max: 6000, step: 50, show: (s) => s.case === 'flight' },
    ] },
  ],
  plots: ['cl', 'vn'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -3 }), C = k.cases(), N = 21;
    const make = (g) => ({ ac: k.keep(createAircraft(g)), L: k.vector(UP, 0.07, g), W: k.vector(DOWN, 0.07, g), D: k.vector(BACK, 0.055, g), T: k.vector(PULL, 0.055, g), S: k.vector(PULL, 0.05, g), air: Array.from({ length: N }, () => k.curve({ parent: g, max: 40, width: 1.6, color: '--c-B' })), tick: k.curve({ parent: g, max: 60, width: 1.2, color: DIM }), ring: k.curve({ parent: g, max: 124, width: 2, color: DIM }) });
    C.on('flight stall', make); C.on('turn', make);
    const lift = (a) => { const as = samples(-6, 24, 200); plots.cl.draw({ xlim: [-6, 24], ylim: [-0.6, 1.7], cursor: a / deg, series: [{ x: as, y: as.map((v) => CL(PLANE, v * deg)), color: UP, label: 'lift coefficient vs angle of attack (°)' }, { x: [stallAlpha(PLANE) / deg, stallAlpha(PLANE) / deg], y: [-0.6, 1.7], color: BAD, dash: [5, 4], label: 'stall' }] }); };
    // wind past the aircraft, moving with V; behind a stalled wing it curls up
    const wind = (S, t, a, stalled) => S.air.forEach((c, i) => { const y = (i % 7 - 3) * 0.95, row = Math.floor(i / 7), near = Math.abs(y) < 2.6, z0 = [0.75, 0.42, -1.5][row], len = 5.5, x0 = 6 - ((t * state.V / 8 + i * 2.37) % 13); c.object.visible = true;
      c.set(samples(0, 1, 34).flatMap((u) => { const x = x0 - (len * 0.35) * (1 - u) + 1, s = near && row < 2 ? 1 / (1 + Math.exp(2.4 * (x - 0.3))) : 0, q = Math.max(0, 0.5 - x), curl = stalled && s > 0.3 ? 0.32 * Math.min(1, q) * Math.sin(5 * x + 9 * t + i) : 0; return [x, y + curl * 0.5, z0 + (row < 2 ? 0.16 * Math.exp(-((x - 0.5) ** 2)) : 0) - s * Math.sin(Math.max(a, -0.1)) * 0.8 * Math.min(2.4, q) * (stalled ? 0.15 : 0.55) + curl]; })); });
    const ground = (S, t) => { const s = [], v = state.V / 14; for (let i = 0; i < 12; i++) { const x = 9 - ((t * v + i * 1.6) % 19.2); s.push(x, -3.4, -2.98, x + 0.5, -3.4, -2.98, x, 3.6, -2.98, x + 0.5, 3.6, -2.98); } S.tick.segments(s); };
    function level(S, t) {
      const st = state.case === 'stall', ta = trimAlpha(PLANE, state.V, state.h), slow = !st && ta === null, a = st ? state.alpha : ta ?? stallAlpha(PLANE) + 2 * deg, f = forces(PLANE, state.V, st ? 1000 : state.h, a), u = 2.3 / f.W, shake = f.stalled ? 0.05 * Math.sin(23 * t) : 0.02 * Math.sin(1.6 * t);
      S.ac.set(0, 0, shake, { pitch: a, bank: f.stalled ? 0.1 * Math.sin(5 * t) : 0, size: 2.1, spin: 38 * t }); const big = 4;
      S.L.set([0.4, 0, 0.55], [0, 0, Math.sign(f.L) || 1], Math.abs(f.L) * u); S.W.set([0.2, 0, -0.3], [0, 0, -1], 2.3); S.D.set([-2.2, 0, 0.1], [-1, 0, 0], f.D * u * big); S.T.set([2.2, 0, 0], [1, 0, 0], f.D * u * big); S.S.set([0, 0, 0], [0, 0, 1], 0); wind(S, t, a, f.stalled); ground(S, t); S.ring.object.visible = false;
      k.say('L', `lift ${fmt(f.L / 1e3)} kN`, 0.4, 0, 0.55 + Math.max(0.2, f.L * u) + 0.25, UP); k.say('W', `weight ${fmt(f.W / 1e3)} kN`, 0.2, 0, -2.9, DOWN); k.say('D', `drag ${fmt(f.D / 1e3)} kN (arrow × ${big})`, -3 - f.D * u * big, 0, 0.55, BACK); k.say('T', 'propeller', 2.6 + f.D * u * big, 0, 0.4, PULL); k.say('a', `nose ${fmt(a / deg, 2)}° up from the wind`.replace('−', ''), 2.9, 0, 1.4 , f.stalled ? BAD : '');
      if (a < 0) k.say('a', `nose ${fmt(-a / deg, 2)}° down`, 2.9, 0, 1.4); lift(a);
      hud.set('a', slow ? `At ${fmt(state.V)} m/s even the largest lift is less than the weight: it cannot stay up` : f.stalled ? `Stalled at ${fmt(a / deg)}°: lift is only ${fmt(100 * f.L / f.W, 2)} % of the weight` : st ? `Lift ${fmt(f.L / 1e3)} kN at ${fmt(a / deg)}°, weight ${fmt(f.W / 1e3)} kN${f.L < f.W * 0.98 ? ': it sinks' : f.L > f.W * 1.02 ? ': it climbs' : ''}` : `Lift = weight = ${fmt(f.W / 1e3)} kN, with the nose ${fmt(a / deg, 2)}° up`, slow || f.stalled ? 'bad' : 'good');
      hud.set('b', `L = ½ ρ V² S C_L = ½ × ${fmt(f.rho)} × ${fmt(state.V)}² × ${PLANE.S} × ${fmt(f.cl, 2)} = ${fmt(f.L / 1e3)} kN. Slowest speed for level flight here: ${fmt(stallSpeed(PLANE, st ? 1000 : state.h))} m/s.`);
    }
    const draw = {
      flight: level, stall: level,
      turn(S, t) {
        const { V, bank } = state, n = 1 / Math.cos(bank), h = 1000, ta = trimAlpha(PLANE, V, h, n), ok = ta !== null, R = V * V / (G * Math.tan(bank)), U = 3.6 / clamp(R, 180, 900), r = Math.min(4.3, R * U), T = 2 * Math.PI * R / V, w = 2 * Math.PI / 8, a = w * t - Math.PI / 2, z = -0.9, x = r * Math.cos(a), y = r * Math.sin(a) + 0.4, W = PLANE.m * G, u = 1.55 / W, b = bank;
        S.air.forEach((c) => { c.object.visible = false; }); S.tick.object.visible = false; S.ac.set(x, y, z, { heading: a + Math.PI / 2, bank: -b, pitch: (ta ?? stallAlpha(PLANE)), size: 0.95, spin: 38 * t }); S.ring.object.visible = true; S.ring.set(samples(0, 2 * Math.PI, 120).flatMap((q) => [r * Math.cos(q), r * Math.sin(q) + 0.4, -2.98]));
        const inn = [-Math.cos(a), -Math.sin(a)], L = (ok ? n : 0.5 * isa(h).rho * V * V * PLANE.S * PLANE.CLmax / W) * W, dir = [inn[0] * Math.sin(b), inn[1] * Math.sin(b), Math.cos(b)], o = [x, y, z + 0.15]; S.L.set(o, dir, L * u); S.W.set([x, y, z - 0.15], [0, 0, -1], 1.55); S.S.set(o, [inn[0], inn[1], 0], L * u * Math.sin(b)); S.D.set([0, 0, 0], [0, 0, 1], 0); S.T.set([0, 0, 0], [0, 0, 1], 0);
        const tip = o.map((v, i) => v + dir[i] * (L * u + 0.25)); k.say('L', `lift ${fmt(L / 1e3)} kN`, ...tip, UP); k.say('W', `weight ${fmt(W / 1e3)} kN`, x, y, z - 1.95, DOWN); k.say('S', 'the part that turns it', x + inn[0] * (L * u * Math.sin(b) + 0.4), y + inn[1] * (L * u * Math.sin(b) + 0.4), z - 0.12, PULL); k.say('R', `radius ${fmt(R)} m`, 0, 0.4, -2.95);
        const vs = samples(0, 90, 120), q = (v) => 0.5 * isa(h).rho * v * v * PLANE.S / W; plots.vn.draw({ xlim: [0, 90], ylim: [0, 4.5], cursor: V, series: [{ x: vs, y: vs.map((v) => Math.min(PLANE.nMax, q(v) * PLANE.CLmax)), color: UP, label: 'the most the wings can carry (× weight) vs airspeed (m/s)' }, { x: [0, 90], y: [n, n], color: PULL, dash: [5, 4], label: 'needed for this bank' }], markers: [{ x: V, y: n, color: ok ? PULL : BAD, r: 5 }] });
        const strong = n <= PLANE.nMax; hud.set('a', !ok ? `Too slow: this bank needs ${fmt(n)} times the weight, and the wings can give ${fmt(L / W, 2)}. It stalls` : !strong ? `${fmt(n)} times the weight: more than the structure is built for (${PLANE.nMax})` : `Everything weighs ${fmt(n)} times more: 1 / cos ${fmt(bank / deg)}° = ${fmt(n)}`, ok && strong ? 'good' : 'bad');
        hud.set('b', `Radius = V² / (g tan φ) = ${fmt(V)}² / (9.81 × ${fmt(Math.tan(bank))}) = ${fmt(R)} m, one turn in ${fmt(T)} s. Stall speed rises to ${fmt(stallSpeed(PLANE, h, n))} m/s.`);
      },
    };
    return C.run(draw, { flight: 8, turn: 8, stall: 8 });
  },
};
