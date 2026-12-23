// Radiation patterns: the antenna, the solid shape of its pattern in 3D, and the two slices engineers draw, with a
// receiver you can walk round the antenna to read the strength in any direction.
import * as THREE from 'three';
import { createKit, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createKnob } from '../../lib/viz/knob.js';
import { cmap } from '../../lib/viz/colormap.js';
import { analyse, beam, slice, axisOf, around } from './model.js';

const TAU = 2 * Math.PI, DEG = Math.PI / 180, UP = '--c-E', SIDE = '--c-B', RX = '--c-I', METAL = '--c-ref', LIVE = '--c-north', FL = -2.7;
const C = [1.5, 0, 0.1], R = 2.55, RANGE = 30, AX = -4.6, NU = 72, NV = 240;                       // centre and size of the pattern, dB from centre to rim, place of the antenna
const KEY = { wire: 'wk', rod: 'rk', mouth: 'mk', big: 'bk' }, dB = (v) => 20 * Math.log10(Math.max(v, 1e-6)), reach = (v) => R * Math.max(0, 1 + dB(v) / RANGE);
const NAMES = { dipole: 'dipole', mono: 'monopole', loop: 'small loop', yagi: 'Yagi', helix: 'helix', patch: 'patch', horn: 'horn', dish: 'dish', panel: 'panel of small antennas' };
const pick = (id, label, options) => ({ id, label, type: 'segmented', options });

export default {
  id: 'antennas', title: 'Radiation patterns', size: 6, plain: true, cam: 'view', dock: 270, timeless: true,
  cameras: { view: { pos: [5.2, -13.2, 5.6], target: [-0.5, 0, 0] }, front: { pos: [0, -15, 0.6], target: [-0.5, 0, 0] }, top: { pos: [-0.5, -0.01, 15], target: [-0.5, 0, 0] } },
  defaults: { wk: 'dipole', rk: 'yagi', mk: 'patch', bk: 'dish', L: 0.5, nd: 4, turns: 10, W: 0.5, a: 3, b: 2.2, D: 8, edge: 1, N: 8, st: 0, cut: 'v', ang: 40 * DEG, thru: false },
  cases: [
    { id: 'wire', label: 'Wires', idea: 'A wire sends nothing along itself and the same all round it. So the shape of its strength is a doughnut, with the wire through the hole.', examples: [
      { id: 'long', label: '1.25 λ long: flatter, with small lobes', controls: ['L'], set: { L: 1.25 } }, { id: 'two', label: '2 λ long: nothing to the side', controls: ['L'], set: { L: 2 }, idea: 'In a wire two wavelengths long the two halves cancel to the side. The doughnut splits in two: one above, one below.' }, { id: 'mono', label: 'Quarter wave on metal ground: half a doughnut', controls: ['ang'], set: { wk: 'mono' } }, { id: 'loop', label: 'Small loop: the same doughnut', controls: ['ang'], set: { wk: 'loop' } },
    ] },
    { id: 'rod', label: 'Yagi and helix', idea: 'Many rods or turns in a row, each a little later than the one before: their waves add up forwards and cancel backwards. The longer the row, the narrower the beam.', examples: [
      { id: 'alone', label: 'No directors: hardly a beam', controls: ['nd'], set: { nd: 0 } }, { id: 'ten', label: '10 directors: twice the gain', controls: ['nd'], set: { nd: 10 } }, { id: 'helix', label: 'Helix, 10 turns: a round beam', controls: ['turns'], set: { rk: 'helix' } }, { id: 'short', label: 'Helix, 4 turns', controls: ['turns'], set: { rk: 'helix', turns: 4 } },
    ] },
    { id: 'mouth', label: 'Patch and horn', idea: 'These send through an opening. A small opening spreads the wave wide, a large one keeps it together: wide opening, narrow beam.', examples: [
      { id: 'horn', label: 'Horn, 3 × 2.2 λ', controls: ['a', 'b'], set: { mk: 'horn' } }, { id: 'fan', label: 'Wide flat horn: a standing fan', controls: ['a', 'b'], set: { mk: 'horn', a: 6, b: 1 } }, { id: 'tall', label: 'Tall horn: a lying fan', controls: ['a', 'b'], set: { mk: 'horn', a: 1, b: 6 } }, { id: 'wide', label: 'Wider patch: narrower that way', controls: ['W'], set: { W: 1 } },
    ] },
    { id: 'big', label: 'Dish and panel', idea: 'An opening many wavelengths wide makes a pencil beam, with a ring of weak side beams round it. Twice as wide: half the beam width, four times the gain.', examples: [
      { id: 'small', label: 'Dish of 4 λ', controls: ['D'], set: { D: 4 } }, { id: 'large', label: 'Dish of 16 λ', controls: ['D'], set: { D: 16 } }, { id: 'taper', label: 'Dark rim: weaker side beams', controls: ['edge', 'D'], set: { edge: 0 } }, { id: 'panel', label: 'Flat panel of 64 small antennas', controls: ['st', 'N'], set: { bk: 'panel' } }, { id: 'steer', label: 'The panel steered by 40°, nothing turns', controls: ['st', 'N'], set: { bk: 'panel', st: 40 * DEG, cut: 'h' } },
    ] },
  ],
  controls: [
    { title: 'Antenna', items: [
      { ...pick('wk', 'Kind', [['dipole', 'Dipole'], ['mono', 'Monopole'], ['loop', 'Loop']]), show: (s) => s.case === 'wire' }, { id: 'L', label: 'Length', unit: 'λ', min: 0.1, max: 2.5, step: 0.01, show: (s) => s.case === 'wire' && s.wk === 'dipole' },
      { ...pick('rk', 'Kind', [['yagi', 'Yagi'], ['helix', 'Helix']]), show: (s) => s.case === 'rod' }, { id: 'nd', label: 'Directors', unit: '', min: 0, max: 12, step: 1, show: (s) => s.case === 'rod' && s.rk === 'yagi' }, { id: 'turns', label: 'Turns', unit: '', min: 3, max: 16, step: 1, show: (s) => s.case === 'rod' && s.rk === 'helix' },
      { ...pick('mk', 'Kind', [['patch', 'Patch'], ['horn', 'Horn']]), show: (s) => s.case === 'mouth' }, { id: 'W', label: 'Width', unit: 'λ', min: 0.2, max: 1.5, step: 0.01, show: (s) => s.case === 'mouth' && s.mk === 'patch' }, { id: 'a', label: 'Opening, width', unit: 'λ', min: 0.7, max: 8, step: 0.1, show: (s) => s.case === 'mouth' && s.mk === 'horn' }, { id: 'b', label: 'Opening, height', unit: 'λ', min: 0.5, max: 8, step: 0.1, show: (s) => s.case === 'mouth' && s.mk === 'horn' },
      { ...pick('bk', 'Kind', [['dish', 'Dish'], ['panel', 'Panel']]), show: (s) => s.case === 'big' }, { id: 'D', label: 'Diameter', unit: 'λ', min: 2, max: 20, step: 0.5, show: (s) => s.case === 'big' && s.bk === 'dish' }, { id: 'edge', label: 'Field at the rim (centre = 1)', unit: '', min: 0, max: 1, step: 0.05, show: (s) => s.case === 'big' && s.bk === 'dish' }, { id: 'st', label: 'Steering', unit: '°', k: 1 / DEG, min: -60 * DEG, max: 60 * DEG, step: DEG, show: (s) => s.case === 'big' && s.bk === 'panel' }, { id: 'N', label: 'Antennas per side', unit: '', min: 2, max: 16, step: 1, show: (s) => s.case === 'big' && s.bk === 'panel' },
    ] },
    { title: 'Receiver', items: [pick('cut', 'It walks', [['v', 'Up and over'], ['h', 'Round the side']]), { id: 'ang', label: 'Direction', unit: '°', k: 1 / DEG, min: -180 * DEG, max: 180 * DEG, step: DEG }] },
  ],
  display: [{ title: 'Show', items: [{ id: 'thru', label: 'See through the shape', type: 'check' }] }],
  plots: ['v', 'h', 'g'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots, handles } = ctx, k = createKit(ctx, { floor: FL }), S = k.cases();
    const shape = k.sheet({ nu: NU, nv: NV, color: 'white' }), geo = shape.mesh.geometry, tint = new Float32Array(geo.attributes.position.count * 3), col = new THREE.Color(); geo.setAttribute('color', new THREE.BufferAttribute(tint, 3)); shape.mesh.material.vertexColors = true; shape.mesh.material.needsUpdate = true;
    const cv = k.curve({ max: 1500, width: 3.4, color: UP }), ch = k.curve({ max: 1500, width: 3.4, color: SIDE }), walk = k.curve({ max: 160, width: 1.4, color: '--ink-dim', dashed: true }), ray = k.curve({ max: 1, width: 2.2, color: RX }), knob = k.keep(createKnob(ctx.scene, RX, 0.15)), hit = k.ball({ r: 0.09, color: RX, shadow: 0 });
    // the antennas, all standing at the left: each builds its own parts
    const G = {}, add = (id, make) => { const g = k.group(); g.position.set(AX, 0, C[2]); G[id] = { g, ...make(g) }; }, rod = (g, color = METAL, r = 0.05) => k.rod({ parent: g, r, color, metal: 0.6 });
    add('dipole', (g) => ({ a: rod(g), b: rod(g), f: k.ball({ parent: g, r: 0.09, color: LIVE, shadow: 0 }) }));
    add('mono', (g) => ({ a: rod(g), f: k.ball({ parent: g, r: 0.09, color: LIVE, shadow: 0 }), d: k.solid(new THREE.CylinderGeometry(1.35, 1.35, 0.06, 56).rotateX(Math.PI / 2), { parent: g, color: METAL, metal: 0.5 }) }));
    add('loop', (g) => ({ o: k.solid(new THREE.TorusGeometry(0.5, 0.05, 14, 60), { parent: g, color: METAL, metal: 0.6 }), f: k.ball({ parent: g, r: 0.1, color: LIVE, shadow: 0 }) }));
    add('yagi', (g) => ({ boom: rod(g, '--c-south', 0.035), rods: Array.from({ length: 14 }, (_, i) => rod(g, i === 1 ? LIVE : METAL)) }));
    add('helix', (g) => ({ coil: k.curve({ parent: g, max: 900, width: 5, color: LIVE }), boom: rod(g, '--c-south', 0.03), d: k.solid(new THREE.CylinderGeometry(0.75, 0.75, 0.06, 48).rotateZ(Math.PI / 2), { parent: g, color: METAL, metal: 0.5 }) }));
    add('patch', (g) => ({ gnd: k.block({ parent: g, size: [0.06, 2.2, 2], color: METAL, metal: 0.5 }), sub: k.block({ parent: g, size: [0.14, 2, 1.8], color: SIDE }), p: k.block({ parent: g, size: [0.05, 1, 1], color: LIVE, metal: 0.5 }) }));
    const horn = new THREE.BufferGeometry(); horn.setAttribute('position', new THREE.BufferAttribute(new Float32Array(8 * 9 * 2), 3)); add('horn', (g) => ({ m: k.solid(horn, { parent: g, color: METAL, metal: 0.5 }), pipe: k.block({ parent: g, size: [0.8, 0.5, 0.26], color: LIVE }) }));
    const bowl = samples(0, 1, 24).map((r) => new THREE.Vector2(Math.max(r, 1e-3), 0.42 * r * r)); add('dish', (g) => ({ m: k.solid(new THREE.LatheGeometry(bowl, 56).rotateZ(-Math.PI / 2), { parent: g, color: METAL, metal: 0.4 }), legs: [0, 1, 2].map(() => rod(g, '--c-south', 0.02)), f: k.ball({ parent: g, r: 0.11, color: LIVE, shadow: 0 }) }));
    add('panel', (g) => ({ p: k.block({ parent: g, size: [0.12, 1, 1], color: METAL }), els: k.keep((() => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.6, 0.6), new THREE.MeshStandardMaterial({ roughness: 0.4 }), 256); g.add(m); return { m, theme: () => m.material.color.set(ctx.cssVar(LIVE)) }; })()) })); G.panel.els.theme();
    const build = {
      dipole(o, s) { const h = clamp(s.L * 1.1, 0.1, 2.3) / 1; o.a.between([0, 0, 0.05], [0, 0, h]); o.b.between([0, 0, -0.05], [0, 0, -h]); o.f.set(0, 0, 0); return h; },
      mono(o) { o.a.between([0, 0, 0], [0, 0, 1.1]); o.f.set(0, 0, 0.05); o.d.set(0, 0, -0.03); return 1.1; },
      loop(o) { o.o.set(0, 0, 0); o.f.set(0, -0.5, 0); return 0.5; },
      yagi(o, s) { const n = s.nd + 2, d = Math.min(0.42, 3 / n), x0 = -d * (n - 1) / 2; o.boom.between([x0 - 0.1, 0, 0], [-x0 + 0.1, 0, 0]); o.rods.forEach((r, i) => { r.show(i < n); if (i < n) { const h = i ? (i === 1 ? 0.84 : 0.76) : 0.92; r.between([x0 + i * d, 0, -h], [x0 + i * d, 0, h]); } }); return 0.92; },
      helix(o, s) { const n = s.turns, d = Math.min(0.3, 3 / n), r = 0.42, x0 = -n * d / 2; o.d.set(x0 - 0.05, 0, 0); o.boom.between([x0, 0, 0], [-x0, 0, 0]); o.coil.set(samples(0, n, Math.min(880, n * 40)).flatMap((t) => [x0 + d * t, r * Math.sin(TAU * t), r * Math.cos(TAU * t)])); return 0.75; },
      patch(o, s) { o.gnd.set(-0.1, 0, 0); o.sub.set(0, 0, 0); o.p.set(0.1, 0, 0); o.p.mesh.scale.set(1, clamp(s.W * 1.3, 0.2, 1.95), 0.85); return 1; },
      horn(o, s) { const u = Math.min(0.55, 3 / Math.max(s.a, s.b)), A = s.a * u / 2, B = s.b * u / 2, x = 0.8, t = -0.5, q = [[t, -0.25, -0.13], [t, 0.25, -0.13], [t, 0.25, 0.13], [t, -0.25, 0.13]], w = [[x, -A, -B], [x, A, -B], [x, A, B], [x, -A, B]], P = horn.attributes.position; let i = 0; for (let j = 0; j < 4; j++) { const n = (j + 1) % 4; for (const v of [q[j], q[n], w[n], q[j], w[n], w[j]]) P.setXYZ(i++, ...v); } horn.setDrawRange(0, i); P.needsUpdate = true; horn.computeVertexNormals(); horn.computeBoundingSphere(); o.pipe.set(-0.9, 0, 0); return Math.max(B, 0.3); },
      dish(o, s) { const r = clamp(0.45 + s.D * 0.09, 0.5, 2.1); o.m.mesh.scale.setScalar(r); o.m.set(-0.4, 0, 0); const f = [-0.4 + r * 0.62, 0, 0]; o.f.set(...f); o.legs.forEach((l, i) => { const q = TAU * i / 3 + 0.5; l.between([-0.4 + 0.42 * r, r * Math.cos(q), r * Math.sin(q)], f); }); return r; },
      panel(o, s) { const n = s.N, d = Math.min(0.32, 3 / n), W = n * d + 0.12, M = new THREE.Matrix4(); o.p.set(0, 0, 0); o.p.mesh.scale.set(1, W, W); let i = 0; for (let y = 0; y < n; y++) for (let z = 0; z < n; z++) o.els.m.setMatrixAt(i++, M.makeScale(1, d, d).setPosition(0.08, (y - (n - 1) / 2) * d, (z - (n - 1) / 2) * d)); o.els.m.count = i; o.els.m.instanceMatrix.needsUpdate = true; o.els.m.computeBoundingSphere(); return W / 2; },
    };
    let old = '', A, bv, bh, cuts;
    const angles = samples(-180, 180, 1441), kindOf = () => state[KEY[state.case]], put = (d, r) => [C[0] + r * d[0], C[1] + r * d[1], C[2] + r * d[2]], WALK = R + 0.3;
    const shapeUp = (kind) => {
      const key = [kind, ...['L', 'nd', 'turns', 'W', 'a', 'b', 'D', 'edge', 'N', 'st'].map((q) => state[q])].join(); if (key === old) return; old = key;
      A = analyse(kind, state); bv = beam(A.f, 'v'); bh = beam(A.f, 'h'); const dir = around(axisOf(kind, state)), pw = kind === 'dish' || kind === 'panel' ? 1.7 : 1; let n = 0;
      shape.mold((u, v) => { const d = dir(1e-4 + (Math.PI - 2e-4) * v ** pw, TAU * u), f = A.f(d), q = cmap('viridis', 0.12 + 0.88 * clamp(1 + dB(f) / RANGE)); col.setRGB(q[0], q[1], q[2], THREE.SRGBColorSpace).toArray(tint, 3 * n++); return put(d, reach(f)); }); geo.attributes.color.needsUpdate = true;
      cuts = {}; for (const [c, o] of [['v', cv], ['h', ch]]) { cuts[c] = angles.map((a) => A.f(slice[c](a * DEG))); o.set(angles.flatMap((a, i) => put(slice[c](a * DEG), reach(cuts[c][i]) + 0.012))); }
    };
    const grip = { object: knob.group, hint: 'Walk the receiver round the antenna', axes: 'xz', get: () => knob.get(), set: ([x, y, z]) => { state.ang = Math.atan2(state.cut === 'v' ? z - C[2] : y - C[1], x - C[0]); ctx.requestUpdate(); ctx.panelSync(); } }; handles.add(grip);
    const draw = () => {
      const kind = kindOf(); shapeUp(kind); for (const [id, o] of Object.entries(G)) o.g.visible = id === kind; const h = build[kind](G[kind], state); shape.fade(state.thru ? 0.35 : 0.96); k.say('n', NAMES[kind], AX, 0, C[2] + h + 0.45);
      const v = state.cut === 'v', d = slice[state.cut](state.ang), f = A.f(d), g = 10 * Math.log10(A.D), here = dB(f), big = f > 0.0316; grip.axes = v ? 'xz' : 'xy'; knob.set(put(d, WALK)); walk.set(samples(0, TAU, 120).flatMap((a) => put(slice[state.cut](a), WALK))); ray.segments([...put([0, 0, 0], 0), ...put(d, WALK)]); hit.set(...put(d, reach(f)));
      k.say('r', big ? `receiver: ${fmt(here, 2)} dB` : 'receiver: almost nothing', ...put(d, WALK + 0.55), RX); k.say('s', 'distance from the centre = strength that way', C[0], 0, C[2] - R - 0.45);
      const round = (b) => (b.width >= 359.9 ? 'the same all round' : `${fmt(b.width, 2)}°`), wire = state.case === 'wire', top = Math.abs(bv.at) > 1 && wire ? `${fmt(Math.abs(bv.at), 2)}° above and below the side` : wire ? 'straight to the side' : Math.abs(bh.at) > 1 ? `${fmt(Math.abs(bh.at), 2)}° to the side` : 'straight ahead', side = Math.max(bv.side, bh.side);
      hud.set('a', `Strongest ${top}: ${fmt(A.D)} times an antenna that sends the same everywhere = ${fmt(g)} dBi`); hud.set('b', `Half-power width: ${round(bv)} up and down, ${round(bh)}${bh.width >= 359.9 ? '' : ' sideways'}${wire ? '' : side > -60 ? `. Strongest other beam ${fmt(side)} dB` : '. No other beams'}`);
      const at = state.ang / DEG, pol = (id, c, s, label, ticks) => plots[id].draw({ polar: RANGE, ticks, series: [{ x: angles, y: s.map(dB), color: c, label }], markers: state.cut === id ? [{ x: at, y: Math.max(-RANGE, here), color: RX, r: 5 }] : [] });
      pol('v', UP, cuts.v, 'cut standing up (dB)', ['0°', '90° up', '180°', 'down']); pol('h', SIDE, cuts.h, 'cut lying flat, from above (dB)', ['0°', '90° left', '180°', 'right']);
      plots.g.draw({ xlim: [-180, 180], ylim: [Math.floor((g - 42) / 10) * 10, g + 4], cursor: at, series: [{ x: angles, y: cuts.v.map((q) => Math.max(-99, g + dB(q))), color: UP, label: 'gain (dBi) vs angle (°): standing up' }, { x: angles, y: cuts.h.map((q) => Math.max(-99, g + dB(q))), color: SIDE, label: 'lying flat' }, { x: [-180, 180], y: [0, 0], color: '--ink-dim', dash: [4, 3], label: 'same everywhere' }] });
    };
    return S.run({ wire: draw, rod: draw, mouth: draw, big: draw }, {});
  },
};
