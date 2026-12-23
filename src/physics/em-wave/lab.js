// An electromagnetic wave: E up and down, B across, both running along together. Then glass in its way, then a mirror.
import { createArrows } from '../../lib/viz/arrows.js';
import { createKit, KITCAMS, fmt, samples } from '../../lib/viz/kit.js';
import { si } from '../../lib/ui/format.js';
import { createArrow, createColumns, G as GOOD, B, E, R, DIM } from '../scene.js';
import { fields, fresnel, C0, ETA0 } from './model.js';

const U = 3.3, HALF = 1.5; // world units per wavelength; half the picture, in wavelengths

export default {
  id: 'em-wave', title: 'Electromagnetic waves', size: 6, plain: true, cam: 'wave', cameras: { ...KITCAMS, wave: { pos: [6.3, -18, 7.6], target: [1, 0, 0] } }, duration: 8,
  defaults: { mode: 'travel', f: 1e9, E0: 10, n2: 1.5 },
  cases: [
    { id: 'wave', label: 'Wave', idea: 'A changing electric field makes a magnetic one, and a changing magnetic field makes an electric one. Together they run through empty space at the speed of light.', plots: [], controls: ['E0', 'f'], set: { mode: 'travel' }, examples: [
      { id: 'high', label: 'Ten times the frequency', set: { f: 1e10 } },
      { id: 'strong', label: 'Double the amplitude', set: { E0: 20 } },
    ] },
    { id: 'glass', label: 'Into a material', idea: 'Inside glass the wave is slower, so it gets shorter. At the surface the two sides must agree, and to manage that a little of the wave is sent back.', plots: [], controls: ['n2'], set: { mode: 'interface', n2: 1.5 }, examples: [
      { id: 'matched', label: 'n = 1: no reflection', set: { n2: 1 } },
      { id: 'dense', label: 'n = 4: strong reflection', set: { n2: 4 } },
    ] },
    { id: 'mirror', label: 'A mirror', idea: 'A metal mirror sends the whole wave back. Going and coming waves add up to one that no longer travels: it swings in place, and at the red points E is always zero.', plots: [], controls: ['E0', 'f'], set: { mode: 'conductor' } },
  ],
  controls: [
    { title: 'Wave', items: [
      { id: 'n2', label: 'Index n of the material', unit: '', min: 1, max: 5, step: 0.01, show: (s) => s.mode === 'interface' },
      { id: 'E0', label: 'Amplitude of E', unit: 'V/m', min: 1, max: 25, step: 1 },
      { id: 'f', label: 'Frequency f', unit: 'GHz', k: 1e-9, min: 1e8, max: 1e11, log: true },
    ] },
  ],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, time, hud, stage } = ctx, k = createKit(ctx, { floor: -2.4 }), C = k.cases();
    C.on('wave glass mirror', (g) => {
      const side = k.group(g); side.rotation.x = Math.PI / 2; const o = { e: k.trace({ parent: g, color: E, width: 3.2, opacity: 0.2, max: 420 }), b: k.trace({ parent: side, color: B, width: 3.2, opacity: 0.2, max: 420 }), ea: createArrows(stage, 80), ba: createArrows(stage, 80), axis: k.curve({ parent: g, max: 2, width: 1.6, color: '--ink-dim' }), slab: k.box({ parent: g, color: B, opacity: 0.14 }), mir: k.block({ parent: g, size: [0.14, 3.4, 3.4], color: DIM, metal: 0.6 }), go: createArrow(k, { parent: g, color: GOOD, id: 'go', r: 0.06 }), back: createArrow(k, { parent: g, color: R, id: 'back', r: 0.06 }), lam: k.curve({ parent: g, max: 6, width: 1.8, color: '--ink' }), nodes: Array.from({ length: 3 }, () => k.ball({ parent: g, r: 0.11, color: R, shadow: 0 })), env: [1, -1].map(() => k.curve({ parent: g, max: 160, width: 1.5, color: E, dashed: true })), cols: createColumns(k, { parent: g }) };
      for (const a of [o.ea, o.ba]) g.add(a.mesh); return o;
    });
    const wave = (S, t) => {
      const lam = C0 / state.f, s = 0.1, m = state.mode, xs = samples(-HALF, m === 'conductor' ? 0 : HALF, 400), f = xs.map((u) => fields(state, u * lam, t)), X = xs.map((u) => u * U); S.axis.set([-HALF * U, 0, 0, m === 'conductor' ? 0 : HALF * U, 0, 0]); S.e.set(X, f.map((v) => v[0] * s), 0, 0); S.b.set(X, f.map((v) => -v[1] * C0 * s), 0, 0);
      const ge = [], gb = []; samples(-HALF, HALF, 46).forEach((u) => { if (m === 'conductor' && u > 0) return; const [e, b] = fields(state, u * lam, t), y = b * C0 * s; ge.push({ p: [u * U, 0, e * s / 2], v: [0, 0, e] }); gb.push({ p: [u * U, y / 2, 0], v: [0, b, 0] }); }); S.ea.set(ge, { len: (q) => q * s, width: 0.07, color: k.css(E) }); S.ba.set(gb, { len: (q) => q * C0 * s, width: 0.07, color: k.css(B) });
      S.slab.show(m === 'interface' && state.n2 > 1.001); if (m === 'interface' && state.n2 > 1.001) S.slab.set(0, HALF * U, -1.7, 1.7, -1.7, 1.7); S.mir.show(m === 'conductor'); if (m === 'conductor') S.mir.set(0.07, 0, 0); k.say('m', m === 'conductor' ? 'metal mirror' : m === 'interface' ? `n = ${fmt(state.n2)}` : '', m === 'conductor' ? 0.1 : HALF * U * 0.75, 0, 2, m === 'conductor' ? '' : B);
      const top = 0.45 + Math.min(2.6, state.E0 * s * (m === 'conductor' ? 2 : 1)); k.say('E', 'E', -HALF * U - 0.3, 0, 0.35, E); k.say('B', 'B', -HALF * U - 0.3, -0.7, 0, B); S.lam.segments([-1.2 * U, 0, top, -0.2 * U, 0, top, ...[-1.2, -0.2].flatMap((u) => [u * U, 0, top - 0.12, u * U, 0, top + 0.12])]); k.say('lam', `λ = ${si(lam, 'm')}`, -0.7 * U, 0, top + 0.25);
      S.go.set([-HALF * U, 0, -1.9], [1, 0, 0], 1.6, ''); k.say('go', 'comes in', -HALF * U + 0.8, 0, -1.62, GOOD); return lam;
    };
    const plain = (S) => { S.back.set([0, 0, 0], [1, 0, 0], 0); S.nodes.forEach((n) => n.show(false)); S.env.forEach((e) => { e.object.visible = false; }); S.cols.show(false); };
    const slow = () => `Slowed down ${fmt(2 * state.f / 1e9, 2)} billion times.`;
    const draw = {
      wave(S, t) { plain(S); const lam = wave(S, t), B0 = state.E0 / C0; hud.set('a', `E up to ${fmt(state.E0)} V/m, B up to ${si(B0, 'T')}: they peak together, and E/B = c`, 'good'); hud.set('b', `λ = c/f = 3·10⁸ / ${si(state.f, 'Hz')} = ${si(lam, 'm')} (the picture always shows three waves). Power carried: E₀²/(2·377 Ω) = ${si(state.E0 ** 2 / (2 * ETA0), 'W')} per m². ${slow()}`); },
      glass(S, t) { plain(S); const lam = wave(S, t), F = fresnel(1, state.n2); S.back.set([-0.7, 0, -1.9], [-1, 0, 0], F.R > 1e-6 ? 0.35 + 1.4 * Math.sqrt(F.R) : 0, ''); k.say('back', F.R > 1e-6 ? 'sent back' : '', -1, 0, -1.62, R); S.cols.set(HALF * U + 0.9, -1.9, 2.6, 100, [['comes in', 100, GOOD], ['back', 100 * F.R, R], ['through', 100 * F.T, B]], '%', 0.95); hud.set('a', `${fmt(100 * F.R)} % of the power comes back, ${fmt(100 * F.T)} % goes on`, 'good'); hud.set('b', `Sent back: ((n − 1)/(n + 1))² = ${fmt(F.R)}. Inside, the wave is ${fmt(state.n2)} times slower and shorter: ${si(lam / state.n2, 'm')}. ${slow()}`); },
      mirror(S, t) { plain(S); const lam = wave(S, t); S.back.set([-0.7, 0, -1.9], [-1, 0, 0], 1.6, ''); k.say('back', 'sent back', -1.4, 0, -1.62, R); S.nodes.forEach((n, i) => n.set(-0.5 * U * (i + (i ? 0 : 0)), 0, 0).glow(0.4)); S.env.forEach((e, i) => { e.object.visible = true; e.set(samples(-HALF, 0, 140).flatMap((u) => [u * U, 0, (i ? -1 : 1) * 0.2 * state.E0 * Math.abs(Math.sin(2 * Math.PI * u))])); }); hud.set('a', `Red points half a wave apart: ${si(lam / 2, 'm')}. Halfway between them E swings up to ${fmt(2 * state.E0)} V/m`, 'good'); hud.set('b', `At the metal E must be zero, so the wave that comes back is the same one turned upside down. B is largest exactly where E is always zero. ${slow()}`); },
    };
    const run = C.run(draw), ch = run.changed; run.changed = (id) => { ch(id); time.scale = 1 / state.f / 2; ctx.setClock(4 / state.f); }; return run;
  },
};
