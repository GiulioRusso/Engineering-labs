// Nuclear energy: two light nuclei that join, a heavy one that splits, and any nucleus beside the curve of binding energy
// per nucleon. Protons and neutrons are balls packed together.
import { createKit, KITCAMS, clamp, mix, smooth, sway, fmt, samples } from '../../lib/viz/kit.js';
import { createBoard } from '../../maths/scene.js';
import { createBalls } from '../scene.js';
import { terms, B, zStable, protons, perNucleon, MEASURED, fissionQ, dtQ } from './model.js';

const P = '--c-I', N = '--c-B', GOOD = '--c-v', BAD = '--c-north', DIM = '--c-ref', R = 0.2, U = 931.494;
const TERMS = [['volume', GOOD], ['surface', P], ['coulomb', BAD], ['asymmetry', N], ['pairing', '--c-E']];
const got = (name) => MEASURED.find((m) => m.name === name).B;

// the n places nearest to the centre of a close packing: a round heap of touching balls
const heap = (n) => { const p = [], s = R * Math.SQRT2; for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) for (let l = -7; l <= 7; l++) if ((i + j + l) % 2 === 0) p.push([(i + 0.13) * s, (j + 0.21) * s, (l + 0.34) * s]); return p.sort((a, b) => Math.hypot(...a) - Math.hypot(...b)).slice(0, n); };
// z of the n balls are protons, spread evenly
const isP = (i, n, z) => Math.floor((i + 1) * z / n) > Math.floor(i * z / n);

export default {
  id: 'binding', title: 'Binding energy', size: 6, plain: true, cam: 'front', cameras: KITCAMS, duration: 10,
  defaults: { A: 56 },
  cases: [
    { id: 'fusion', label: 'Fusion', idea: 'Two light nuclei touch and join. The new pieces weigh a little less than the old ones: the missing mass has become energy of motion.', plots: [], examples: [] },
    { id: 'fission', label: 'Fission', idea: 'A heavy nucleus swallows a neutron, wobbles and splits. Its protons push the two halves apart: that push is the energy we use.', plots: ['q'], set: { A: 236 }, examples: [
      { id: 'middle', label: 'Split a middle-sized one: it costs', controls: ['A'], set: { A: 60 } },
    ] },
    { id: 'binding', label: 'Every nucleus', cam: 'flat', idea: 'How much work does it take to pull a nucleus apart, for each particle in it? Most near iron. Join light ones or split heavy ones: both climb towards iron and give energy.', plots: ['terms'], examples: [
      { id: 'iron', label: 'Iron and nickel: the top', controls: ['A'], set: { A: 62 } },
      { id: 'light', label: 'Helium: tight for its size', controls: ['A'], set: { A: 4 } },
      { id: 'heavy', label: 'Uranium: past the top', controls: ['A'], set: { A: 238 } },
    ] },
  ],
  controls: [{ title: 'Nucleus', show: (s) => s.case !== 'fusion', items: [{ id: 'A', label: 'Protons and neutrons, A', unit: '', min: 2, max: 250, step: 1 }, { type: 'readout', label: 'of which protons, Z', value: (s) => String(protons(Math.round(s.A))) }] }],
  plots: ['q', 'terms'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.4 }), C = k.cases(), memo = {}, css = (v) => ctx.cssVar(v);
    const once = (id, key, f) => (memo[id]?.key === key ? memo[id].v : (memo[id] = { key, v: f() }).v);
    const base = (g) => ({ balls: createBalls(k, { parent: g, n: 260, r: R }), flash: k.ball({ parent: g, r: 1, color: '--c-E', shadow: 0 }), frame: k.curve({ parent: g, max: 1, width: 1, color: '--line' }) });
    C.on('fusion', (g) => ({ ...base(g), v: [0, 1].map(() => k.vector(GOOD, 0.05, g)) }));
    C.on('fission', (g) => ({ ...base(g), v: [0, 1].map(() => k.vector(GOOD, 0.06, g)) }));
    C.on('binding', (g) => ({ ...base(g), bd: createBoard(k, { parent: g, id: 'ba' }), f: k.curve({ parent: g, max: 400, width: 3, color: N }), m: createBalls(k, { parent: g, n: 20, r: 0.065 }), now: k.ball({ parent: g, r: 0.12, color: '--accent', shadow: 0 }), arr: [0, 1].map(() => k.vector(GOOD, 0.035, g)) }));
    const boom = (S, x, u) => { if (u > 0 && u < 1) { S.flash.set(x, 0, 0).glow(1).fade(0.5 * (1 - u)); S.flash.mesh.scale.setScalar(0.3 + 1.5 * u); } else S.flash.show(false); };

    const draw = {
      fusion(S, t) {
        const T = 4, big = 1.7, u = t - T, col = (p) => css(p ? P : N), put = (i, c, q, p) => S.balls.set(i, c[0] + big * q[0], c[1] + big * q[1], c[2] + big * q[2], col(p), big); S.frame.set([-5.6, 0, 0, 5.6, 0, 0]);
        const D = heap(2), Tr = heap(3), He = heap(4), Q = dtQ();
        // the heavy piece gets a fifth of the energy, the neutron four fifths: their speeds are as 1 to 4
        if (u < 0) { const x = mix(4.4, 0.6, (t / T) ** 2); D.forEach((q, i) => put(i, [-x * 1.2, 0, 0], q, i === 0)); Tr.forEach((q, i) => put(2 + i, [x * 0.8, 0, 0], q, i === 0)); }
        else { const v = 0.32 * u, m = smooth(u / 0.4); He.forEach((q, i) => put(i, [-v - 0.1 * m, 0, 0], q, i < 2)); put(4, [Math.min(7, 4 * v + 0.5), 0, 0], [0, 0, 0], false); }
        S.balls.done(5); boom(S, 0, u / 0.9); S.v.forEach((a, i) => { a.set(i ? [Math.min(7, 1.28 * u + 1), 0, 0] : [-0.32 * u - 0.95, 0, 0], [i ? 1 : -1, 0, 0], u > 0.3 && u < 4.6 ? (i ? 1.4 : 0.35) : 0); });
        const x = mix(4.4, 0.6, clamp(t / T) ** 2); k.say('d', u < 0 ? 'deuterium: 1 proton, 1 neutron' : '', -x * 1.2 - 0.2, 0, 1); k.say('t', u < 0 ? 'tritium: 1 proton, 2 neutrons' : '', x * 0.8 + 0.3, 0, -1.05); k.say('h', u > 0.4 ? 'helium-4: 3.5 MeV' : '', -0.32 * u - 0.4, 0, 1); k.say('n', u > 0.4 && u < 4.4 ? 'neutron: 14.1 MeV' : '', 1.28 * u + 0.6, 0, 0.55, N);
        k.say('m', u < 0 ? 'before: 5.0302 u' : 'after: 5.0113 u, 0.4 % lighter', 0, 0, -1.7, u < 0 ? '' : GOOD); k.say('p', 'proton', -5.2, 0, 2.2, P); k.say('q', 'neutron', -4.2, 0, 2.2, N);
        hud.set('a', `Binding energy: ${fmt(got('⁴He'), 4)} after − (${fmt(got('²H'))} + ${fmt(got('³H'))}) before = ${fmt(Q)} MeV set free`, 'good'); hud.set('b', `Missing mass × c²: 0.0189 u × ${fmt(U, 4)} MeV/u = ${fmt(Q)} MeV. Very much slowed down.`);
      },
      fission(S, t) {
        const A = Math.max(20, Math.round(state.A)), Z = protons(A), Q = fissionQ(A), h1 = Math.floor(A / 2), pays = Q > 0;
        // each ball knows its place in the whole nucleus and in one of the halves (left ones go left)
        const G = once('fis', String(A), () => { const w = heap(A), left = [...w.keys()].sort((a, b) => w[a][0] - w[b][0]), a = heap(h1), b = heap(A - h1), h = new Array(A); left.forEach((id, i) => { const L = i < h1; h[id] = [L ? -1 : 1, L ? a[i] : b[i - h1]]; }); return { w, h, r: Math.max(...w.map((q) => Math.hypot(...q))) }; });
        const hit = 1.8, u = t - hit, s = smooth((u - 1.0) / 1.8), sep = pays ? (u > 2.4 ? 0.9 * (u - 2.4) : 0) : 0, back = pays ? 0 : smooth((u - 3) / 2), m = s * (1 - back), osc = u > 0 && u < 2.6 ? 0.12 * Math.sin(6 * u) * (1 - s) : 0; S.frame.set([-5.6, 0, 0, 5.6, 0, 0]);
        const d = 0.72 * G.r * m + (sep < 3.2 ? sep : 3.2); for (let i = 0; i < A; i++) { const [sd, q] = G.h[i], w = G.w[i]; S.balls.set(i, mix(w[0] * (1 + osc), q[0] + sd * d, m), mix(w[1], q[1], m), mix(w[2] * (1 - osc / 2), q[2], m), css(isP(i, A, Z) ? P : N)); }
        S.balls.set(A, u < 0 ? mix(-6, -G.r - 0.1, t / hit) : 0, 0, 0, css(N), u < 0 ? 1 : 0.001); S.balls.done(A + 1); boom(S, 0, pays ? (u - 2.3) / 0.9 : -1); const on = pays && u > 2.6 && u < 6; S.v.forEach((a, i) => a.set([(i ? 1 : -1) * (d + G.r * 0.8 + 0.1), 0, 0], [i ? 1 : -1, 0, 0], on ? 1.1 : 0));
        k.say('n', u < 0 ? 'neutron' : '', mix(-6, -G.r - 0.1, clamp(t / hit)), 0, 0.5, N); k.say('w', `${A} particles, ${Z} of them protons`, 0, 0, G.r + 0.75); k.say('e', pays && u > 2.6 ? `${fmt(Q)} MeV of motion` : !pays && m > 0.4 ? `it would cost ${fmt(-Q)} MeV: it goes back` : '', 0, 0, -G.r - 0.6, pays ? GOOD : BAD); k.say('p', 'proton', -5.2, 0, 2.3, P); k.say('q', 'neutron', -4.2, 0, 2.3, N);
        const as = samples(20, 250, 231).map(Math.round); plots.q.draw({ xlim: [20, 250], cursor: A, series: [{ x: as, y: as.map((v) => (fissionQ(v & ~1))), color: GOOD, label: 'energy set free by splitting in two (MeV) vs number of particles A' }, { x: [20, 250], y: [0, 0], color: DIM, dash: [5, 4], label: 'zero' }] });
        hud.set('a', pays ? `Splitting ${A} into two halves sets free ${fmt(Q)} MeV` : `Splitting ${A} in two costs ${fmt(-Q)} MeV: it does not happen`, pays ? 'good' : 'bad'); hud.set('b', A > 200 ? 'About 50 million times one carbon atom burning (4 eV). By the formula; measured: about 200 MeV. Very much slowed down.' : 'Only big nuclei have enough protons pushing outwards');
      },
      binding(S, t) {
        const A = Math.round(state.A), Z = protons(A), known = MEASURED.find((m) => m.A === A), b = known ? known.B : Math.max(0, B(A, Z)), per = b / A, u = sway(t / 10, 0.25, 0.25), w = once('heap', String(A), () => heap(A)), X = -3.9, r = Math.max(...w.map((q) => Math.hypot(...q)));
        S.flash.show(false); const sc = Math.min(1, 1.15 / r); w.forEach((q, i) => { const f = (1 + 0.9 * u) * sc; S.balls.set(i, X + q[0] * f, 1 + q[1] * f, 0.2 + q[2] * f, css(isP(i, A, Z) ? P : N), sc); }); S.balls.done(A); S.frame.set([X - 2.1, 0, -1, X + 1.7, 0, -1]); S.frame.object.visible = false;
        S.bd.place({ x: [0, 250], y: [0, 10], at: [-0.9, 5.7, -1.8, 2.3] }, { titles: ['A', 'MeV for each particle'] }); const as = samples(6, 250, 245).map(Math.round); S.f.segments(S.bd.path(as.map((a) => [a, perNucleon(a)]), 0.05));
        MEASURED.forEach((m, i) => S.m.set(i, ...S.bd.at(m.A, m.B / m.A, 0.1), css(P))); S.m.done(MEASURED.length); S.now.set(...S.bd.at(A, per, 0.2)).glow(0.3); for (const [n, dx, dz] of [['⁴He', 0.32, 0], ['²H', 0.32, 0], ['⁵⁶Fe', 0, 0.3], ['²³⁵U', 0, 0.32]]) { const m = MEASURED.find((q) => q.name === n), p = S.bd.at(m.A, m.B / m.A, 0.2); k.say(`e${n}`, n, p[0] + dx, p[1], p[2] + dz, P); }
        const a0 = S.bd.at(16, 4.2, 0.1), a1 = S.bd.at(225, 6.6, 0.1); S.arr[0].set(a0, [0.55, 0, 0.83], 0.8); S.arr[1].set(a1, [-0.97, 0, 0.24], 1.1); k.say('fu', 'joining', a0[0] + 0.85, a0[1], a0[2] + 0.1, GOOD); k.say('fi', 'splitting', a1[0] - 0.4, a1[1], a1[2] - 0.25, GOOD);
        k.say('w', u > 0.5 ? `to pull it apart: ${fmt(b, 4)} MeV` : `${Z} proton${Z > 1 ? 's' : ''}, ${A - Z} neutron${A - Z > 1 ? 's' : ''}`, X, 0, 2.85); const at = samples(4, 250, 120).map(Math.round); plots.terms.draw({ xlim: [4, 250], ylim: [-20, 18], cursor: A, series: TERMS.map(([n, c]) => ({ x: at, y: at.map((a) => terms(a, zStable(a))[n] / a), color: c, label: `${n}${n === 'volume' ? ' (MeV for each particle) vs A' : ''}` })) });
        hud.set('a', `${fmt(b, 4)} MeV / ${A} = ${fmt(per)} MeV for each particle`, per > 8.6 ? 'good' : ''); hud.set('b', `It weighs ${fmt(b / U)} u less than its pieces. Orange dots: measured; blue: the formula${known ? '' : ', used here'}.`);
      },
    };
    return C.run(draw, { fusion: 9, fission: 9, binding: 10 });
  },
};
