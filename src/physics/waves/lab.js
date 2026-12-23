// Waves: a string whose beads only move up and down, two waves that pass through each other, a string held at both ends,
// and a moving source of sound.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createCart } from '../../control-systems/scene.js';
import { createArrow, createPerson, G as GOOD, B, E, I, F, R, DIM, DARK } from '../scene.js';
import { travelling, mode, emissionTime, dopplerAhead, dopplerBehind } from './model.js';

const XL = 4, L = 8, U = 1.35, FL = -2.4, C0 = 1.5, OBS = 4.2, X0 = -3.5, PROBE = 0.5, NB = 41;
const dopD = (s) => (s.vs > 0 ? Math.min(12, 7.5 / (s.vs * C0) + 1.5) : 10 / s.f);

export default {
  id: 'waves', title: 'Waves', size: 6, plain: true, cam: 'front', cameras: KITCAMS, duration: 12,
  defaults: { kind: 'travel', shape: 'sine', A: 0.6, lam: 2, v: 1.5, A2: 1, lam2: 2, dir2: -1, n: 1, vstr: 4, mix: false, vs: 0.5, f: 1.2 },
  cases: [
    { id: 'travel', label: 'Travelling', idea: 'Follow the orange bead: it only goes up and down. What travels along the string is the shape, handed on from each bead to the next.', plots: ['sig'], set: {}, examples: [
      { id: 'short', label: 'Half the wavelength: double f', controls: ['lam'], set: { lam: 1 } },
      { id: 'fast', label: 'Faster wave: same λ, higher f', controls: ['v'], set: { v: 3 } },
      { id: 'pulse', label: 'A single pulse', controls: ['v'], set: { shape: 'pulse' } },
    ] },
    { id: 'super', label: 'Superposition', idea: 'Where two waves meet, their heights simply add. Then each goes on as if nothing had happened.', plots: ['sig'], set: { kind: 'super', shape: 'pulse' }, examples: [
      { id: 'cancel', label: 'Opposite pulses cancel', controls: ['A2'], set: { A2: -1 } },
      { id: 'standing', label: 'Two opposite sines: standing', controls: ['A2'], set: { shape: 'sine' } },
      { id: 'beats', label: 'Close wavelengths: beats', controls: ['lam2'], set: { shape: 'sine', dir2: 1, lam: 1, lam2: 1.12, A: 0.35 } },
    ] },
    { id: 'standing', label: 'String modes', idea: 'A string held at both ends can only swing in whole humps: one, two, three. Each has its own note, and that is why a guitar string sounds clean.', plots: [], set: { kind: 'standing' }, examples: [
      { id: 'n2', label: 'Second harmonic', controls: ['n'], set: { n: 2 } },
      { id: 'n3', label: 'Third harmonic', controls: ['n'], set: { n: 3 } },
      { id: 'mix', label: 'Modes 1 and 3 together', controls: ['mix'], set: { mix: true } },
    ] },
    { id: 'doppler', label: 'Doppler', cam: 'field', idea: 'The siren runs after its own waves. In front they are squeezed together, and the listener there hears a higher note; behind they are stretched, and the note is lower.', plots: ['sig'], set: { kind: 'doppler' }, examples: [
      { id: 'rest', label: 'Source at rest', controls: ['f'], set: { vs: 0 } },
      { id: 'barrier', label: 'At the wave speed', controls: ['vs'], set: { vs: 1 } },
      { id: 'mach', label: 'Faster than the waves: a cone', controls: ['vs'], set: { vs: 1.6 } },
    ] },
  ],
  controls: [
    { title: 'Wave', show: (s) => s.kind === 'travel' || s.kind === 'super', items: [
      { id: 'lam', label: 'Wavelength λ', unit: 'm', min: 0.5, max: 6, step: 0.05 },
      { id: 'v', label: 'Speed v', unit: 'm/s', min: 0.3, max: 4, step: 0.05 },
      { id: 'shape', label: 'Shape', type: 'segmented', options: [['sine', 'Sine'], ['pulse', 'Pulse']] },
      { id: 'A', label: 'Height', unit: 'm', min: 0.05, max: 1, step: 0.01, show: (s) => s.kind === 'travel' },
    ] },
    { title: 'Second wave', show: (s) => s.kind === 'super', items: [
      { id: 'A2', label: 'Height (× first)', unit: '', min: -1, max: 1, step: 0.05 },
      { id: 'lam2', label: 'Wavelength', unit: 'm', min: 0.5, max: 6, step: 0.01 },
      { id: 'dir2', label: 'Moving', type: 'segmented', options: [[-1, 'Left'], [1, 'Right']] },
    ] },
    { title: 'String', show: (s) => s.kind === 'standing', items: [
      { id: 'n', label: 'Humps n', unit: '', min: 1, max: 8, step: 1 },
      { id: 'vstr', label: 'Wave speed', unit: 'm/s', min: 1, max: 12, step: 0.1 },
      { id: 'mix', label: 'Add mode 3n', type: 'check' },
    ] },
    { title: 'Siren', show: (s) => s.kind === 'doppler', items: [
      { id: 'vs', label: 'Its speed / wave speed', unit: '', min: 0, max: 2, step: 0.01 },
      { id: 'f', label: 'Its note', unit: 'Hz', min: 0.5, max: 3, step: 0.05 },
    ] },
  ],
  plots: [{ id: 'sig', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: FL }), C = k.cases();
    C.on('travel super standing', (g) => ({ rope: k.curve({ parent: g, max: 600, width: 5, color: B }), beads: Array.from({ length: NB }, () => k.ball({ parent: g, r: 0.115, color: B })), a: k.curve({ parent: g, max: 600, width: 2, color: E, dashed: true }), b: k.curve({ parent: g, max: 600, width: 2, color: F, dashed: true }), rest: k.curve({ parent: g, max: 2, width: 1.4, color: '--ink-dim', dashed: true }), track: k.curve({ parent: g, max: 2, width: 2, color: I, dashed: true }), ends: [-1, 1].map((s) => k.block({ parent: g, size: [0.25, 1, 2.8], color: DARK })), lam: createArrow(k, { parent: g, color: '--ink', id: 'lam', r: 0.02 }), lam2: k.vector('--ink', 0.02, g), crest: k.ball({ parent: g, r: 0.09, color: GOOD, shadow: 0 }), go: createArrow(k, { parent: g, color: GOOD, id: 'go', r: 0.04 }), nodes: Array.from({ length: 9 }, () => k.ball({ parent: g, r: 0.13, color: R, shadow: 0 })) }));
    C.on('doppler', (g) => ({ field: k.field({ nx: 210, ny: 110, parent: g }), car: createCart(k, { parent: g, color: E, w: 0.9, h: 0.35, d: 0.55, r: 0.13 }), lamp: k.ball({ parent: g, r: 0.12, color: R, shadow: 0 }), who: [I, GOOD].map((c) => createPerson(k, { parent: g, color: c, h: 1 })), road: k.curve({ parent: g, max: 2, width: 1.6, color: '--ink-dim', dashed: true }) }));
    const waves = () => { const pulse = state.shape === 'pulse', w1 = travelling({ A: state.A, lam: state.lam, v: state.v, dir: 1, kind: state.shape, phase: pulse ? 2 * Math.PI * 2.4 / state.lam : 0 }); return state.kind !== 'super' ? [w1] : [w1, travelling({ A: state.A * state.A2, lam: state.lam2, v: state.v, dir: state.dir2, kind: state.shape, phase: pulse ? 2 * Math.PI * 2.4 / state.lam2 * state.dir2 : 0 })]; };
    const z0 = -0.1, wire = (c, f) => { c.object.visible = true; c.set(samples(-XL, XL, 360).flatMap((x) => [x * U, 0.12, z0 + f(x) * U])); };
    const string = (S, f, hot = PROBE) => { S.rope.set(samples(-XL, XL, 400).flatMap((x) => [x * U, 0, z0 + f(x) * U])); const j0 = Math.round((hot + XL) / L * (NB - 1)); S.beads.forEach((b, i) => { const x = -XL + L * i / (NB - 1); b.color(i === j0 ? I : B).glow(i === j0 ? 0.6 : 0.05).set(x * U, -0.02, z0 + f(x) * U); b.mesh.scale.setScalar(i === j0 ? 1.5 : 1); }); S.rest.set([-XL * U, 0.15, z0, XL * U, 0.15, z0]); return -XL + L * j0 / (NB - 1); };
    const listen = (f, D, label) => { const T = samples(0, D, 300); plots.sig.draw({ xlim: [0, D], cursor: ctx.time.t, series: [{ x: T, y: T.map(f), color: I, label }] }); };
    const off = (S) => { S.a.object.visible = S.b.object.visible = false; S.ends.forEach((e) => e.show(false)); S.nodes.forEach((e) => e.show(false)); S.lam.set([0, 0, 0], [1, 0, 0], 0); S.lam2.set([0, 0, 0], [1, 0, 0], 0); S.go.set([0, 0, 0], [1, 0, 0], 0); S.crest.show(false); S.track.object.visible = true; };
    const draw = {
      travel(S, t) {
        off(S); const [w] = waves(), sine = state.shape === 'sine', fr = state.v / state.lam, xp = string(S, (x) => w(x, t)), A = state.A; S.track.set([xp * U, -0.1, z0 - A * U, xp * U, -0.1, z0 + A * U]);
        const c = sine ? state.lam * (0.25 + Math.ceil((-XL + 0.2 - state.v * t) / state.lam - 0.25)) + state.v * t : -2.4 + state.v * t; if (sine && c + state.lam <= XL) { const m = (c + state.lam / 2) * U, h = state.lam * U / 2; S.lam.set([m, 0, z0 + A * U + 0.35], [1, 0, 0], h); S.lam2.set([m, 0, z0 + A * U + 0.35], [-1, 0, 0], h); k.say('lam', `λ = ${fmt(state.lam)} m`, m, 0, z0 + A * U + 0.62); } if (c < XL) S.go.set([c * U, -0.1, z0 + A * U + 0.12], [1, 0, 0], 0.3 + 0.35 * state.v, sine ? '' : `${fmt(state.v)} m/s`);
        listen((q) => w(xp, q), ctx.time.D, 'height of the orange bead (m) vs time (s)'); hud.set('a', sine ? `The bead goes up and down ${fmt(fr)} times a second: f = v/λ = ${fmt(state.v)}/${fmt(state.lam)}` : `The pulse runs at ${fmt(state.v)} m/s and keeps its shape`, 'good'); hud.set('b', `In one full swing of a bead (${fmt(1 / fr)} s) the shape moves exactly one wavelength, ${fmt(state.lam)} m. The string sets the speed; whoever shakes it sets the frequency.`);
      },
      super(S, t) {
        off(S); const [w1, w2] = waves(), xp = string(S, (x) => w1(x, t) + w2(x, t), state.shape === 'pulse' ? 0 : PROBE); wire(S.a, (x) => w1(x, t)); wire(S.b, (x) => w2(x, t)); S.track.object.visible = false; listen((q) => w1(xp, q) + w2(xp, q), ctx.time.D, 'height of the orange bead (m) vs time (s)'); const f1 = state.v / state.lam, f2 = state.v / state.lam2, sine = state.shape === 'sine', beats = sine && +state.dir2 === 1 && Math.abs(f1 - f2) > 1e-6;
        hud.set('a', beats ? `Loud, quiet, loud: ${fmt(Math.abs(f1 - f2))} beats a second, the difference of the two frequencies` : sine ? 'Equal waves, opposite ways: some beads never move, others swing twice as high' : `Orange bead: ${fmt(w1(xp, t), 2)} + ${fmt(w2(xp, t), 2)} = ${fmt(w1(xp, t) + w2(xp, t), 2)} m`, 'good'); hud.set('b', `Dashed: the two waves alone, yellow and purple. The string is their sum, point by point.${beats ? ` Here ${fmt(f1)} and ${fmt(f2)} Hz.` : ''}`);
      },
      standing(S, t) {
        off(S); S.track.object.visible = false; const slow = Math.max(1, Math.round(state.n * state.vstr / 8)), m1 = mode(state.n, L, state.vstr, 0.8), m3 = mode(3 * state.n, L, state.vstr, 0.35), tt = t / slow, f = (x) => m1.y(x + XL, tt) + (state.mix ? m3.y(x + XL, tt) : 0); string(S, f, -XL + XL / state.n); S.ends.forEach((e, i) => e.set((i ? 1 : -1) * (XL * U + 0.12), 0, FL + 1.6)); if (state.mix) { wire(S.a, (x) => m1.y(x + XL, tt)); wire(S.b, (x) => m3.y(x + XL, tt)); } else { wire(S.a, (x) => 0.8 * Math.sin(state.n * Math.PI * (x + XL) / L)); wire(S.b, (x) => -0.8 * Math.sin(state.n * Math.PI * (x + XL) / L)); S.a.color?.(DIM); } S.nodes.forEach((b, i) => { const on = i > 0 && i < state.n && !state.mix; if (on) b.set((-XL + L * i / state.n) * U, -0.14, z0); else b.show(false); });
        hud.set('a', `${state.n} hump${state.n > 1 ? 's' : ''}: ${fmt(m1.f)} swings a second, ${state.n} time${state.n > 1 ? 's' : ''} the lowest note`, 'good'); hud.set('b', `Half a wave must fit ${state.n} time${state.n > 1 ? 's' : ''} in ${L} m: λ = ${fmt(2 * L / state.n)} m, f = v/λ = ${fmt(state.vstr)}/${fmt(2 * L / state.n)}.${state.n > 1 && !state.mix ? ' The red points never move.' : ''}${state.mix ? ` Yellow: this mode. Purple: the one with three times as many humps, ${fmt(m3.f)} Hz.` : ''}${slow > 1 ? ` Slowed ${slow} times.` : ''}`);
      },
      doppler(S, t) {
        const vs = state.vs * C0, U2 = 1.3, xs = X0 * (vs ? 1 : 0) + vs * t, w = 2 * Math.PI * state.f, a = C0 * C0 - vs * vs; S.field.place(-6.9, 6.9, -3.6, 3.6); S.field.at(`${t.toFixed(3)},${vs},${state.f}`, (X, Y) => {
          // when was the sound that is here now sent? distance to where the source was = speed × age
          const x = X / U2 - xs, y = Y / U2, r2 = x * x + y * y, b = x * vs, q = b * b + a * r2; let s = 0; if (q >= 0) { const r = Math.sqrt(q), ages = Math.abs(a) < 1e-6 ? (b < 0 ? [-r2 / (2 * b)] : []) : [(b + r) / a, (b - r) / a]; for (const g of ages) if (g > 0 && g < t + 6 * (vs ? 0 : 1) + (vs ? 0 : 0)) s += Math.sin(w * (t - g)) * Math.min(1, 1.1 / Math.sqrt(0.4 + C0 * g)); } return [s, 0]; });
        S.field.wave(0, 1); S.car.show(xs < 5.2); if (xs < 5.2) S.car.set(xs * U2, 0, FL + 0.02); S.lamp.set(xs * U2, 0, FL + 0.72); S.lamp.show(xs < 5.2).glow(0.4 + 0.6 * Math.max(0, Math.sin(w * t))); S.who[0].set(OBS * U2, 0.9, FL); S.who[1].set(-OBS * U2, 0.9, FL); S.road.set([-6.9, 0, FL + 0.03, 6.9, 0, FL + 0.03]);
        const fa = vs < C0 * 0.999 ? dopplerAhead(state.f, C0, vs) : Infinity, fb = dopplerBehind(state.f, C0, vs), D = ctx.time.D, T = samples(0, D, 500), P = { x0: vs ? X0 : 0, vs, c: C0, t0: 0 }, sig = (px, q) => { const e = emissionTime(q, px, 0, P); return e == null ? NaN : Math.sin(w * e); }; k.say('l0', Number.isFinite(fa) ? `hears ${fmt(fa)} Hz` : 'hears nothing, then a bang', OBS * U2, 0.9, FL + 1.35, I); k.say('l1', `hears ${fmt(fb)} Hz`, -OBS * U2, 0.9, FL + 1.35, GOOD); plots.sig.draw({ xlim: [0, D], ylim: [-3.7, 1.2], cursor: t, series: [{ x: T, y: T.map((q) => sig(OBS, q)), color: I, label: 'what they hear vs time (s): in front' }, { x: T, y: T.map((q) => sig(-OBS, q) - 2.5), color: GOOD, label: 'behind' }] });
        hud.set('a', !vs ? 'The siren stands still: both hear the same note' : Number.isFinite(fa) ? `The siren sings ${fmt(state.f)} Hz; in front they hear ${fmt(fa)}, behind ${fmt(fb)}` : state.vs < 1.02 ? 'As fast as its sound: all the crests pile up in front of it' : `Faster than its sound: the waves stay inside a cone of ${fmt(Math.asin(1 / state.vs) * 180 / Math.PI)}° on each side`, 'good'); hud.set('b', `In front f / (1 − v/c)${Number.isFinite(fa) ? ` = ${fmt(state.f)} / ${fmt(1 - state.vs)}` : ': no longer valid'}, behind f / (1 + v/c) = ${fmt(state.f)} / ${fmt(1 + state.vs)}. Sound drawn very slow, ${C0} m/s.`);
      },
    };
    const run = C.run(draw), ch = run.changed; run.changed = (id) => { ch(id); const s = state, m = s.kind === 'standing'; ctx.setClock(s.kind === 'doppler' ? dopD(s) : m ? 2 * L / (s.n * s.vstr) * Math.max(1, Math.round(s.n * s.vstr / 8)) * 2 : s.shape === 'pulse' ? (s.kind === 'super' ? 4.8 : 6.4) / s.v + 0.4 : s.kind === 'travel' ? s.lam / s.v * Math.max(1, Math.round(8 * s.v / s.lam)) : 12); }; return run;
  },
};
