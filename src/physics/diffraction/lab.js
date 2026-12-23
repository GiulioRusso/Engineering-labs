// Diffraction: light comes from the viewer, passes one slit or many, and paints its pattern on a screen at the back.
// Angles are true, the waves on the floor are drawn far too long. The phasor case adds up the light of the slit.
import * as THREE from 'three';
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { spectral } from '../../modern-physics/scene.js';
import { createFrame, B, E, F, DARK, DIM, deg } from '../scene.js';
import { single, grating, phasors } from './model.js';

const um = 1e-6, nm = 1e-9, FL = -2, YS = -2.4, YB = 3.6, DIST = YB - YS, WX = 5.2, NX = 1400, NF = [220, 150], Y0 = -4.4, LAM = 0.42;
const sinc = (x) => (Math.abs(x) < 1e-9 ? 1 : Math.sin(x) / x);

export default {
  id: 'diffraction', title: 'Diffraction and gratings', size: 6, plain: true, cam: 'room',
  cameras: { ...KITCAMS, room: { pos: [0, -13, 7], target: [0, 0.6, -0.3] } }, duration: 4,
  defaults: { N: 1, a: 5 * um, d: 5 * um, lam: 550 * nm, lam2: 0, th: 3 * deg },
  cases: [
    { id: 'single', label: 'Single slit', idea: 'Squeeze light through a narrow slit and it spreads out. The narrower the slit, the wider the bright band on the screen.', plots: [], controls: ['a', 'lam'], set: { N: 1, a: 5 * um, lam: 550 * nm, lam2: 0, th: 3 * deg }, examples: [
      { id: 'wide', label: 'Wider slit: narrower pattern', set: { a: 10 * um } },
      { id: 'narrow', label: 'Narrow slit: wide spread', set: { a: 2.5 * um } },
      { id: 'red', label: 'Red light spreads more', set: { lam: 650 * nm } },
    ] },
    { id: 'phasor', label: 'Phasors', cam: 'flat', idea: 'Every point of the slit sends its own little arrow of light. Straight ahead they all line up. At an angle each is a bit later than the last, the chain curls, and the sum gets short.', plots: ['i'], controls: ['th', 'a'], set: { N: 1, a: 5 * um, lam: 550 * nm, lam2: 0, th: 3 * deg }, examples: [
      { id: 'first-zero', label: 'First zero: the chain closes', set: { th: Math.asin(0.11) } },
      { id: 'side', label: 'First side maximum: 4.7 %', set: { th: Math.asin(1.4303 * 0.11) } },
    ] },
    { id: 'grating', label: 'Grating', idea: 'With many slits the light agrees only in a few directions. More slits make those lines sharper, until two close colours can be told apart.', plots: ['i'], controls: ['N', 'd', 'lam'], set: { N: 5, a: 1 * um, d: 5 * um, lam: 550 * nm, lam2: 0, th: 3 * deg }, examples: [
      { id: 'n2', label: 'Two slits', set: { N: 2 } },
      { id: 'n20', label: 'Twenty slits: sharp lines', set: { N: 20 } },
      { id: 'blur', label: '550 and 570 nm, 10 slits: blurred', controls: ['N', 'lam2'], set: { N: 10, lam2: 570 * nm } },
      { id: 'sharp', label: 'Same, 40 slits: resolved', controls: ['N', 'lam2'], set: { N: 40, lam2: 570 * nm } },
    ] },
  ],
  controls: [
    { title: 'Slits', items: [
      { id: 'N', label: 'Number of slits N', unit: '', min: 1, max: 40, step: 1, show: (s) => s.case === 'grating' },
      { id: 'th', label: 'Direction θ', unit: '°', k: 1 / deg, min: 0, max: 30 * deg, step: 0.05 * deg, show: (s) => s.case === 'phasor' },
      { id: 'a', label: 'Slit width a', unit: 'µm', k: 1e6, min: 0.5 * um, max: 20 * um, step: 0.1 * um },
      { id: 'd', label: 'Slit spacing d', unit: 'µm', k: 1e6, min: 1 * um, max: 20 * um, step: 0.1 * um, show: (s) => s.case === 'grating' },
    ] },
    { title: 'Light', items: [
      { id: 'lam', label: 'Wavelength λ', unit: 'nm', k: 1e9, min: 400 * nm, max: 700 * nm, step: nm },
      { id: 'lam2', label: 'Second colour (0: off)', unit: 'nm', k: 1e9, min: 0, max: 700 * nm, step: nm, show: (s) => s.case === 'grating' },
    ] },
  ],
  plots: [{ id: 'i', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: FL }), C = k.cases(), re = new Float32Array(NF[0] * NF[1]), im = new Float32Array(NF[0] * NF[1]); let key = '';
    C.on('single grating', (g) => {
      const floor = k.print({ parent: g, nx: NF[0], ny: NF[1] }), scr = k.print({ parent: g, nx: NX, ny: 2 }), o = { floor, scr, back: k.block({ parent: g, size: [2 * WX + 0.3, 0.1, 1.9], color: DARK }), wall: Array.from({ length: 2 }, () => k.block({ parent: g, size: [1, 0.12, 1.5], color: DARK })), slits: k.bars({ parent: g, n: 41, depth: 0.12 }), curve: k.trace({ parent: g, max: 1400, width: 2.4, color: E }), z: k.curve({ parent: g, max: 20, width: 1.6, color: '--ink-dim', dashed: true }) };
      floor.place(-WX, WX, Y0, YB - 0.1); scr.object.material.depthWrite = true; scr.object.material.toneMapped = false; return o;
    });
    C.on('phasor', (g) => ({ slit: [0, 1].map(() => k.block({ parent: g, size: [0.16, 0.6, 1.2], color: DARK })), dots: Array.from({ length: 13 }, () => k.ball({ parent: g, r: 0.085, color: B, shadow: 0 })), rays: Array.from({ length: 13 }, () => k.curve({ parent: g, max: 2, width: 1.4, color: B })), run: Array.from({ length: 13 }, () => k.ball({ parent: g, r: 0.07, color: E, shadow: 0 })), late: k.curve({ parent: g, max: 2, width: 4, color: E }), front: k.curve({ parent: g, max: 2, width: 1.6, color: '--ink-dim', dashed: true }), chain: Array.from({ length: 13 }, (_, i) => k.vector(i % 2 ? '--c-B' : '--c-v', 0.045, g)), sum: k.vector(E, 0.07, g), ref: k.curve({ parent: g, max: 2, width: 1.5, color: '--ink-dim', dashed: true }) }));
    const amp = (th, a, lam, N, d) => { const p = Math.PI * d * Math.sin(th) / lam, s = Math.sin(p); return sinc(Math.PI * a * Math.sin(th) / lam) * (N < 2 ? 1 : Math.abs(s) < 1e-9 ? 1 : Math.sin(N * p) / (N * s)); };
    const room = (S, t) => {
      const g = state.case === 'grating', N = g ? Math.round(state.N) : 1, a = state.a, d = Math.max(state.d, a), l1 = state.lam, l2 = g && state.lam2 > 0 ? state.lam2 : 0, I = (th, l) => (g ? grating(th, N, a, d, l) : single(th, a, l)), c1 = spectral(l1 / nm), c2 = l2 ? spectral(l2 / nm) : [0, 0, 0], X = (j) => -WX + 2 * WX * (j + 0.5) / NX, th = (x) => Math.atan(x / DIST);
      const id = [N, a, d, l1, l2].join(); if (id !== key) {
        key = id; for (let j = 0; j < NF[1]; j++) for (let i = 0; i < NF[0]; i++) { const x = -WX + 2 * WX * (i + 0.5) / NF[0], y = Y0 + (YB - 0.1 - Y0) * (j + 0.5) / NF[1] - YS, n = j * NF[0] + i; let A, r; if (y < 0) { A = 0.45 * clamp((2.4 - Math.abs(x)) / 0.5); r = y; } else { r = Math.hypot(x, y); A = amp(Math.atan2(x, y), a, l1, N, d) * 1.5 / Math.sqrt(1 + 0.35 * r) * clamp(r / 0.3); } const p = 2 * Math.PI * r / LAM; re[n] = A * Math.cos(p); im[n] = A * Math.sin(p); }
        S.scr.paint((i, j, q) => { const x = X(i), v = Math.sqrt(I(th(x), l1)), w = l2 ? Math.sqrt(I(th(x), l2)) : 0; for (let c = 0; c < 3; c++) q[c] = clamp(0.02 + c1[c] * v + c2[c] * w); return 1; });
      }
      const w = 2 * Math.PI * t, c = Math.cos(w), s = Math.sin(w), m = l2 ? c1.map((v, i) => (v + c2[i]) / 2) : c1; S.floor.paint((i, j, q) => { const n = j * NF[0] + i, v = re[n] * c + im[n] * s; q[0] = m[0]; q[1] = m[1]; q[2] = m[2]; return clamp(v) * 0.9; });
      const o = S.scr.object; o.rotation.x = Math.PI / 2; o.position.set(0, YB - 0.07, FL + 0.95); o.scale.set(2 * WX, 1.7, 1); S.back.set(0, YB, FL + 0.95);
      const px = g ? Math.min(0.2, 2.2 / N) : 0, wa = g ? px * clamp(a / d, 0.15, 0.85) : clamp(0.07 * a / um, 0.06, 1.2), half = g ? N * px / 2 : wa / 2; S.wall.forEach((b, i) => { const L = WX - half; b.mesh.scale.x = L; b.set((i ? 1 : -1) * (half + L / 2), YS, FL + 0.75); });
      if (g) { for (let i = 0; i <= N; i++) { const x0 = i ? -half + (i - 1) * px + (px + wa) / 2 : -half, x1 = i < N ? -half + i * px + (px - wa) / 2 : half; S.slits.set(i, (x0 + x1) / 2, YS, x1 - x0, 1.5, k.css(DARK), FL); } S.slits.done(N + 1); } else S.slits.show(false);
      const xs = samples(-WX, WX, 1300); S.curve.color(E); S.curve.set(xs, xs.map((x) => (I(th(x), l1) + (l2 ? I(th(x), l2) : 0)) * (l2 ? 0.75 : 1.25)), YB, FL + 2); k.say('scr', 'brightness', -WX + 0.7, YB, FL + 2.3, E); k.say('slit', g ? `${N} slits, ${fmt(d / um)} µm apart` : `slit ${fmt(a / um)} µm`, 0, YS - 0.1, FL + 1.85);
      const sz = l1 / (g ? d : a); if (sz < 0.75) { const x = DIST * Math.tan(Math.asin(sz)), on = x < WX; S.z.object.visible = on; if (on) S.z.segments([0, YS, FL + 0.05, x, YB - 0.1, FL + 0.05, x, YB - 0.1, FL, x, YB - 0.1, FL + 3.3, 0, YS, FL + 0.05, 0, YB - 0.1, FL + 0.05]); k.say('ang', on ? `${fmt(Math.asin(sz) / deg)}°: ${g ? 'first line' : 'first dark'}` : '', x + 0.2, YB, FL + 3.5); } else { S.z.object.visible = false; k.say('ang', ''); }
      return { g, N, a, d, l1, l2, I, sz };
    };
    const draw = {
      single(S, t) { const s = room(S, t), z = Math.asin(Math.min(1, s.sz)) / deg; hud.set('a', s.sz < 1 ? `Bright band ${fmt(2 * z)}° wide, from a slit ${fmt(s.a / um)} µm wide` : 'The slit is narrower than the wave: light goes everywhere', 'good'); hud.set('b', `Dark where sin θ = λ/a = ${fmt(s.l1 / um)}/${fmt(s.a / um)} = ${fmt(s.sz)}. Angles are true; the waves on the floor are drawn very long and slow so that you can see them.`); },
      grating(S, t) {
        const s = room(S, t), m1 = Math.asin(Math.min(0.99, s.l1 / s.d)) / deg, xs = samples(m1 - 0.7, m1 + 0.9, 800), top = s.l2 ? 1.6 : 1.1; plots.i.draw({ xlim: [xs[0], xs.at(-1)], ylim: [0, top], series: [{ x: xs, y: xs.map((q) => s.I(q * deg, s.l1)), color: E, label: `brightness of the first line vs angle (°): ${fmt(s.l1 / nm)} nm` }, ...(s.l2 ? [{ x: xs, y: xs.map((q) => s.I(q * deg, s.l2)), color: F, label: `${fmt(s.l2 / nm)} nm` }] : [])] });
        const need = s.l1 / Math.abs(s.l2 - s.l1 || 1e-12); hud.set('a', s.l2 ? `${s.N >= need ? 'Two lines: the colours are told apart' : 'One blur: too few slits to tell the colours apart'}` : `First line at ${fmt(m1)}°, about ${fmt(2 * s.l1 / (s.N * s.d * Math.cos(m1 * deg)) / deg)}° wide`, s.l2 ? (s.N >= need ? 'good' : 'bad') : 'good');
        hud.set('b', s.l2 ? `To separate ${fmt(s.l1 / nm)} and ${fmt(s.l2 / nm)} nm in the first line you need λ/Δλ = ${fmt(need)} slits; here there are ${s.N}.` : `Lines where neighbouring slits differ by whole waves: d·sin θ = mλ. Their width goes as 1/N. Angles are true, the waves on the floor are not to scale.`);
      },
      phasor(S, t) {
        const { th, a, lam } = state, n = 13, HS = 2.6, x0 = -5, zc = 0.2, dir = [Math.cos(th), Math.sin(th)], P = phasors(th, a, lam, 60), late = a * Math.sin(th) / lam; S.slit[0].set(x0, 0, zc + HS / 2 + 0.7); S.slit[1].set(x0, 0, zc - HS / 2 - 0.7);
        for (let i = 0; i < n; i++) { const z = zc - HS / 2 + HS * (i + 0.5) / n, L = 3.1; S.dots[i].set(x0, -0.1, z); S.rays[i].set([x0, 0, z, x0 + dir[0] * L, 0, z + dir[1] * L]); const u = (t / 4 * 2 + 0) % 1; S.run[i].set(x0 + dir[0] * L * u, -0.2, z + dir[1] * L * u).glow(0.5); }
        const lo = [x0, zc - HS / 2], s = HS * Math.sin(th), foot = [lo[0] + dir[0] * s, lo[1] + dir[1] * s]; S.late.set([lo[0], -0.3, lo[1], foot[0], -0.3, foot[1]]); S.front.set([foot[0], -0.3, foot[1], x0, -0.3, zc + HS / 2]); k.say('late', th > 0.005 ? `extra way: ${fmt(late)} waves` : 'no extra way', x0 + 1.4, 0, zc - HS / 2 - 0.45, E);
        const G = 4.6, u = G / 60, bx = -0.6, bz = -1.2; let q = [0, 0]; const cy = Math.min(...P.pts.map((p) => p[1])); for (let i = 0; i < n; i++) { const e = P.pts[Math.round((i + 1) * 60 / n)], dx = (e[0] - q[0]) * u, dz = (e[1] - q[1]) * u; S.chain[i].set([bx + q[0] * u, 0, bz + (q[1] - cy) * u], [dx, 0, dz], Math.hypot(dx, dz)); q = e; }
        const R = Math.hypot(...q) * u; S.sum.set([bx, -0.4, bz - cy * u], [q[0], 0, q[1]], R > 0.1 ? R : 0); S.ref.set([bx, 0.3, bz - 0.55, bx + G, 0.3, bz - 0.55]); k.say('ref', 'length if all agreed (straight ahead)', bx + G / 2, 0, bz - 0.8); k.say('sum', R > 0.35 ? 'sum' : 'sum: zero', bx + q[0] * u / 2 + 0.1, -0.4, bz + (q[1] / 2 - cy) * u + 0.28, E);
        const smax = Math.min(0.95, 3.2 * lam / a), xs = samples(0, Math.asin(smax) / deg, 500), i0 = single(th, a, lam); plots.i.draw({ xlim: [0, xs.at(-1)], ylim: [0, 1.05], cursor: th / deg, series: [{ x: xs, y: xs.map((v) => single(v * deg, a, lam)), color: E, label: 'brightness (1 = straight ahead) vs direction θ (°)' }], markers: [{ x: th / deg, y: i0, color: '--accent' }] });
        hud.set('a', `At ${fmt(th / deg)}° the sum is ${fmt(100 * Math.sqrt(i0))} % as long, so the light is ${fmt(100 * i0)} % as bright`, i0 < 0.002 ? 'bad' : 'good'); hud.set('b', `From one edge of the slit to the other the way differs by a·sin θ = ${fmt(late)} waves, so the chain turns by ${fmt(late * 360)}°. After exactly one wave it closes into a ring: darkness.`);
      },
    };
    return C.run(draw, { single: 4, grating: 4, phasor: 4 }, { reset: () => { key = ''; } });
  },
};
