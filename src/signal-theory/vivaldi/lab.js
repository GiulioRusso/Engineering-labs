// The Vivaldi antenna: a slot that opens like a trumpet. The wave runs along it and lets go where the slot is about
// half a wavelength wide, so many frequencies find their own place to leave.
import * as THREE from 'three';
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { halfWidth, envelope, patternE, patternH, hpbw, gainDb, s11 } from './model.js';

const TAU = 2 * Math.PI, deg = Math.PI / 180, SIG = '--c-B', RF = '--c-v', FREQ = '--c-E', OUT = '--c-I', BAD = '--c-north', DIM = '--c-ref';

export default {
  id: 'vivaldi', title: 'Vivaldi antenna', size: 6, plain: true, cam: 'field', cameras: { ...KITCAMS, stack: { pos: [-6.5, -11, 9], target: [0, 0, -0.6] } }, duration: 12,
  defaults: { L: 4, Wa: 1.5, Wt: 0.05, R: 0.5, fr: 1, N: 4, de: 0.5, scan: 0 },
  cases: [
    { id: 'geometry', label: 'The flare', idea: 'A slot that opens like a trumpet. Every wave runs along it until the slot is half its own length wide, and leaves there.', plots: [], examples: [
      { id: 'steep', label: 'Opens late and suddenly', controls: ['R'], set: { R: 1.5 } }, { id: 'gentle', label: 'Opens evenly', controls: ['R'], set: { R: 0.1 } },
    ] },
    { id: 'field', label: 'The travelling wave', idea: 'The wave starts squeezed in a thin gap, spreads as the gap opens, and peels off forwards. Almost nothing comes back.', plots: ['g'], examples: [
      { id: 'high', label: 'Twice the frequency: shorter waves', controls: ['fr'], set: { fr: 2 } }, { id: 'steep', label: 'Sudden opening', controls: ['R'], set: { R: 1.5 } },
    ] },
    { id: 'pattern', label: 'Beam and bandwidth', idea: 'It fires forwards over a very wide band of frequencies; the higher the frequency, the narrower the beam.', plots: ['s'], examples: [
      { id: 'low', label: 'Half the frequency: wide beam', controls: ['fr'], set: { fr: 0.5 } }, { id: 'high', label: '2.5 times: narrow beam', controls: ['fr'], set: { fr: 2.5 } }, { id: 'short', label: 'Short antenna: more comes back', controls: ['L'], set: { L: 1.5 } }, { id: 'narrow', label: 'Small mouth: low notes cannot leave', controls: ['Wa', 'fr'], set: { Wa: 0.6, fr: 0.6 } },
    ] },
    { id: 'array', label: 'Vivaldi array', cam: 'stack', idea: 'The boards are thin, so many can stand close together and steer one wideband beam.', plots: [], examples: [
      { id: 'scan', label: 'Turn the beam to 40°', controls: ['scan'], set: { scan: 40 } }, { id: 'grating', label: 'High frequency: a second beam', controls: ['fr', 'scan'], set: { fr: 2.2, scan: 30 } },
    ] },
  ],
  controls: [
    { title: 'Wave', show: (s) => s.case !== 'geometry', items: [{ id: 'fr', label: 'Frequency f / f₀', unit: '', min: 0.3, max: 3, step: 0.01 }, { id: 'scan', label: 'Beam direction', unit: '°', min: -60, max: 60, step: 1, show: (s) => s.case === 'array' }] },
    { title: 'Shape', items: [{ id: 'R', label: 'How suddenly it opens R', unit: '1/λ₀', min: 0.05, max: 2, step: 0.05, show: (s) => s.case !== 'array' }, { id: 'Wa', label: 'Mouth', unit: 'λ₀', min: 0.3, max: 2.5, step: 0.05 }, { id: 'L', label: 'Length', unit: 'λ₀', min: 1, max: 6, step: 0.1 }, { id: 'N', label: 'Boards', unit: '', min: 1, max: 10, step: 1, show: (s) => s.case === 'array' }, { id: 'de', label: 'Distance between boards', unit: 'λ₀', min: 0.3, max: 1.2, step: 0.01, show: (s) => s.case === 'array' }] },
  ],
  plots: ['g', 's'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, Z = -2.2, k = createKit(ctx, { floor: Z, radius: 12 }), C = k.cases(), Yc = 0.2, X0 = -5.2;
    const flare = (g, o) => k.solid(new THREE.BufferGeometry(), { parent: g, color: OUT, metal: 0.5, ...o });
    C.on('geometry field pattern', (g) => ({ f: k.field({ parent: g, nx: 200, ny: 120 }), up: flare(g), dn: flare(g), feed: k.ball({ parent: g, r: 0.13, color: BAD, shadow: 0 }), pat: k.curve({ parent: g, max: 400, width: 3, color: FREQ }), mark: [0, 1, 2].map((i) => k.curve({ parent: g, max: 6, width: 2.6, color: [SIG, FREQ, RF][i] })), pk: [0, 1, 2].map((i) => k.curve({ parent: g, max: 260, width: 2.6, color: [SIG, FREQ, RF][i] })) }));
    C.on('array', (g) => ({ f: k.field({ parent: g }), boards: Array.from({ length: 10 }, () => [flare(g), flare(g)]), pat: k.curve({ parent: g, max: 740, width: 3, color: FREQ }), one: k.curve({ parent: g, max: 740, width: 1.8, color: DIM }), aim: k.curve({ parent: g, max: 2, width: 2, color: RF, dashed: true }) }));
    let shape = '';
    // one metal half: the area between the slot edge and the outer edge, as an extruded plate
    const plate = (P, U, side, out) => { const s = new THREE.Shape(), xs = samples(0, P.L, 60); s.moveTo(0, side * out * U); xs.forEach((x) => s.lineTo(x * U, side * U * halfWidth(x, P))); s.lineTo(P.L * U, side * out * U); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }); };
    const build = (S, U, xs) => { const P = { L: state.L, Wa: state.Wa, Wt: state.Wt, R: state.R }, key = [state.case, P.L, P.Wa, P.R, U, state.N, state.de].join(); if (key !== shape) { shape = key; if (xs) S.boards.forEach((b, i) => b.forEach((m, j) => { m.show(i < xs.length); if (i >= xs.length) return; m.mesh.geometry.dispose(); m.mesh.geometry = plate(P, U, j ? 1 : -1, P.Wa * 0.62).rotateX(Math.PI / 2); m.set(X0, xs[i] + 0.03, Z + 0.1 + P.Wa * 0.62 * U); })); else [S.up, S.dn].forEach((m, j) => { m.mesh.geometry.dispose(); m.mesh.geometry = plate(P, U, j ? -1 : 1, P.Wa * 0.62); m.set(X0, Yc, Z + 0.05); }); } return P; };
    const leak = (P) => { const E = envelope(P, 41), o = []; for (let i = 0; i < 40; i++) o.push([(E.xs[i] + E.xs[i + 1]) / 2, Math.sqrt(Math.max(0, E.env[i] ** 2 - E.env[i + 1] ** 2))]); o.push([P.L, E.env[40] * 0.8]); return { o, E }; };
    const single = (S, t, fr, gain = 1) => {
      const U = Math.min(1.15, 6 / state.L, 3.4 / state.Wa / 0.75), P = build(S, U), { o, E } = leak(P); S.f.place(-6, 6, Yc - 3.6, Yc + 3.6); S.f.at([P.L, P.Wa, P.R, fr].join(), (x, y) => { const X = (x - X0) / U, Y = (y - Yc) / U; let a = 0, b = 0; if (X > 0 && X < P.L) { const h = halfWidth(X, P); if (Math.abs(Y) < h) { const e = E.env[Math.round(X / P.L * 40)] * Math.min(1.9, 0.5 / Math.sqrt(h + 0.05)), p = -TAU * fr * X; return [e * Math.cos(p), e * Math.sin(p)]; } return [0, 0]; } if (X <= 0) return [0, 0]; for (const [q, w] of o) { const r = Math.hypot(X - q, Y) + 0.05, p = -TAU * fr * (q + r), v = w / Math.sqrt(r + 0.3); a += v * Math.cos(p); b += v * Math.sin(p); } return [a * 0.55, b * 0.55]; }); S.f.wave(TAU * t / 2, gain); S.feed.set(X0, Yc, Z + 0.15).glow(0.5); return { U, P, E };
    };
    const draw = {
      geometry(S, t) {
        const U = Math.min(1.75, 10 / state.L, 3.4 / state.Wa / 0.62), P = build(S, U); S.f.show(false); S.pat.set([]); S.feed.set(X0, Yc, Z + 0.15).glow(0.5); k.say('f', 'the wave enters here', X0 + 0.2, Yc - 0.65, Z + 0.1, BAD); [1, 2, 3].forEach((fr, i) => { const xs = samples(0, P.L, 400), at = xs.find((x) => 2 * halfWidth(x, P) >= 0.5 / fr), on = at !== undefined, h = 0.25 / fr; S.mark[i].segments(on ? [X0 + at * U, Yc - h * U, Z + 0.14, X0 + at * U, Yc + h * U, Z + 0.14] : []); if (on) k.say(`m${i}`, `${fr === 1 ? '' : fr} f₀ leaves here`, X0 + at * U, Yc - (i % 2 ? -1 : 1) * (h * U + 0.85 + 0.3 * (i === 2)), Z + 0.16, [SIG, FREQ, RF][i]); else k.say(`m${i}`, ''); const u = ((t / 4 + i / 3) % 1), end = on ? at : P.L, x0 = u * (end + 2.2 / fr * 1.5), W = 1.4 / fr, q = samples(x0 - W, x0 + W, 200).filter((x) => x > 0); if (q.length < 3) { S.pk[i].set([]); return; } S.pk[i].set(q.flatMap((x) => { const w = x < end ? halfWidth(Math.min(x, P.L), P) : 0.25 / fr; return [X0 + x * U, Yc + 0.9 * w * U * Math.sin(TAU * fr * x) * Math.exp(-(((x - x0) / W * 1.7) ** 2)), Z + 0.2 + (x > end ? 0.75 * (x - end) : 0)]; })); });
        hud.set('a', `mouth ${fmt(P.Wa)} λ₀: the lowest frequency that can leave is ${fmt(0.5 / P.Wa, 2)} f₀, where the mouth is λ/2`); hud.set('b', `with f₀ = 3 GHz (λ₀ = 10 cm) this board is ${fmt(10 * P.L)} cm long`);
      },
      field(S, t) { const { P, E } = single(S, t, state.fr); S.pat.set([]); S.mark.forEach((m) => m.segments([])); S.pk.forEach((m) => m.set([])); k.say('m', 'metal', X0 + 1.2, Yc + 1.0, Z + 0.3); k.say('w', 'free wave', 4.2, Yc + 1.6, Z + 0.1); hud.set('a', `${fmt(100 * (1 - E.env[40] ** 2), 2)} % of the power has left before the mouth`); hud.set('b', 'there is no resonance: the wave passes once and goes'); plots.g.draw({ xlim: [0, P.L], ylim: [0, 1.05], series: [{ x: E.xs, y: E.env, color: OUT, label: 'wave still in the slot vs position (λ₀)' }] }); },
      pattern(S, t) {
        const { P } = single(S, t, state.fr, 0.8), fr = state.fr; S.mark.forEach((m) => m.segments([])); S.pk.forEach((m) => m.set([])); const xa = X0 + P.L * Math.min(1.15, 6 / state.L, 3.4 / state.Wa / 0.75) * 0.55, R = 5; S.pat.set(samples(-180, 180, 361).flatMap((a) => { const v = patternE(a * deg, P, fr), r = R * Math.max(0, 1 + 20 * Math.log10(v + 1e-5) / 30); return [xa + r * Math.cos(a * deg), Yc + r * Math.sin(a * deg), Z + 0.18]; })); const E = hpbw((q) => patternE(q, P, fr)), H = hpbw((q) => patternH(q, P, fr)), s = s11(P, fr); k.say('p', 'strength in each direction (dB)', xa + 2.2, Yc - 2.6, Z + 0.1, FREQ);
        hud.set('a', `beam ${fmt(E)}° by ${fmt(H)}°, gain about ${fmt(gainDb(P, fr), 2)} dBi`); hud.set('b', s < -10 ? `${s < -20 ? 'less than 1' : fmt(100 * 10 ** (s / 10), 2)} % of the power comes back: good` : `${fmt(100 * 10 ** (s / 10), 2)} % of the power comes back: too much`, s < -10 ? 'good' : 'bad'); const q = samples(0.2, 3, 200); plots.s.draw({ xlim: [0.2, 3], ylim: [-40, 20], cursor: fr, series: [{ x: q, y: q.map((f) => clamp(s11(P, f), -40, 0)), color: BAD, label: 'power coming back (dB) vs f / f₀' }, { x: q.filter((_, i) => i % 8 === 0), y: q.filter((_, i) => i % 8 === 0).map((f) => gainDb(P, f)), color: FREQ, label: 'gain (dBi)' }, { x: [0.2, 3], y: [-10, -10], color: DIM, dash: [4, 3], label: 'good below' }] });
      },
      array(S, t) {
        const N = state.N, U = Math.min(0.9, 3.4 / state.L), xs = Array.from({ length: N }, (_, i) => (i - (N - 1) / 2) * state.de * U * 1.6), P = build(S, U, xs.map((v) => v + Yc)), th = state.scan * deg, fr = state.fr, V = U * 1.6, xe = X0 + state.L * U; S.f.place(-6, 6, Yc - 3.6, Yc + 3.6); S.f.at([N, state.de, th, fr, state.L].join(), (x, y) => { if (x < xe) return [0, 0]; let a = 0, b = 0; for (const q of xs) { const dx = (x - xe) / V, dy = (y - Yc - q) / V, r = Math.hypot(dx, dy) + 0.05, p = -TAU * fr * r - TAU * fr * q / V * Math.sin(th), g = patternH(Math.atan2(dy, dx + 0.01), P, 0.3) / Math.sqrt(r); a += g * Math.cos(p); b += g * Math.sin(p); } return [a, b]; }); S.f.wave(TAU * t / 2, 2.2 / Math.max(2, N)); const AF = (a) => { const p = Math.PI * fr * state.de * (Math.sin(a) - Math.sin(th)); return Math.abs(Math.sin(p)) < 1e-9 ? 1 : Math.abs(Math.sin(N * p) / (N * Math.sin(p))); }, el = (a) => patternH(a, P, fr * 0.3), R = 5.4, line = (F) => samples(-89, 89, 713).flatMap((a) => { const r = R * Math.max(0, 1 + 20 * Math.log10(F(a * deg) + 1e-5) / 30); return [xe + r * Math.cos(a * deg), Yc + r * Math.sin(a * deg), Z + 0.08]; }); S.pat.set(line((a) => AF(a) * el(a))); S.one.set(line(el)); S.aim.set([xe, Yc, Z + 0.09, xe + 5.8 * Math.cos(th), Yc + 5.8 * Math.sin(th), Z + 0.09]);
        const d = state.de * fr, lim = 1 / (1 + Math.abs(Math.sin(th))); k.say('o', 'grey: one board alone', xe + 0.6, Yc - 3.9, Z, DIM); k.say('a', `${state.scan}°`, xe + 6.1 * Math.cos(th), Yc + 6.1 * Math.sin(th), Z + 0.1, RF); hud.set('a', `boards ${fmt(d)} λ apart at this frequency; one beam only if less than λ / (1 + sin θ) = ${fmt(lim)} λ`); hud.set('b', d < lim ? 'one beam ✓' : 'too far apart for this frequency: a second beam appears', d < lim ? 'good' : 'bad');
      },
    };
    return C.run(draw, { geometry: 12, field: 12, pattern: 12, array: 12 });
  },
};
