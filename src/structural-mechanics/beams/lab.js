// Beams: a simply supported beam and a cantilever that bend under a weight, with the stress as colour on the body and the
// bending moment drawn right under them; then the same steel shaped in three ways under the same weight.
import { createKit, KITCAMS, clamp, mix, smooth, fmt, samples } from '../../lib/viz/kit.js';
import { createKnob } from '../../lib/viz/knob.js';
import { createBar, rectangle, ibeam, shade, zoom, PULL, PUSH, GOOD } from '../scene.js';
import { diagrams, section } from './model.js';

const E = 200e9, BEAM = section('rect', { b: 0.1, h: 0.2 }), EI = E * BEAM.I, SY = 250e6, SPAN = 4, LOAD = '--c-I', MOM = '--c-F', DIM = '--c-ref', U = 1.5, Z = 0.95, F = -1.35, H = 0.46;
// pressed down, held for most of the loop, released
const press = (u) => smooth((u - 0.05) / 0.2) - smooth((u - 0.86) / 0.12);

export default {
  id: 'beams', title: 'Beams in bending', size: 6, plain: true, cam: 'flat', cameras: { ...KITCAMS, cut: { pos: [4.5, -15, 6.5], target: [0, 0, 0] } }, duration: 8,
  defaults: { L: 4, load: 'point', P: 10e3, a: 2, w: 5e3, b: 0.1, h: 0.2, tf: 0.012, tw: 0.008, M: 20e3 },
  cases: [
    { id: 'simply', label: 'Simply supported', idea: 'A weight bends the beam: the bottom is stretched (red), the top is squeezed (blue). It suffers most where the bending moment, drawn below it, is largest.', plots: ['V'], examples: [
      { id: 'off', label: 'Load off centre: unequal reactions', controls: ['a'], set: { a: 1 } },
      { id: 'udl', label: 'Uniform load: parabolic moment', controls: ['w', 'L'], set: { load: 'udl' } },
      { id: 'long', label: 'Twice the span: 8× the sag', controls: ['L'], set: { L: 8, a: 4 } },
    ] },
    { id: 'cantilever', label: 'Cantilever', idea: 'Held only by the wall, the beam droops. Everything is carried back to the wall: there the moment is largest, with the top stretched and the bottom squeezed.', plots: ['V'], set: { a: 4 }, examples: [
      { id: 'mid', label: 'Load halfway out: the tip still moves', controls: ['a'], set: { a: 2 } },
      { id: 'udl', label: 'Uniform load: δ = wL⁴/8EI', controls: ['w', 'L'], set: { load: 'udl' } },
    ] },
    { id: 'section', label: 'Cross section', cam: 'cut', idea: 'Three beams with the same amount of steel under the same weight, cut open in the middle. Steel far from the middle line works; steel near it hardly does. That is why beams look like an I.', plots: ['depth'], examples: [
      { id: 'deep', label: 'Twice as deep: 5× stiffer for 1.4× the steel', controls: ['h', 'M'], set: { h: 0.4 } },
    ] },
  ],
  controls: [
    { title: 'Beam (steel, 100 × 200 mm)', show: (s) => s.case !== 'section', items: [
      { id: 'load', label: 'Load', type: 'segmented', options: [['point', 'Point load'], ['udl', 'Uniform']] },
      { id: 'P', label: 'Point load P', unit: 'kN', k: 1e-3, min: 1e3, max: 50e3, step: 500, show: (s) => s.load === 'point' }, { id: 'a', label: 'Position a', unit: 'm', min: 0, max: 10, step: 0.05, show: (s) => s.load === 'point' },
      { id: 'w', label: 'Uniform load w', unit: 'kN/m', k: 1e-3, min: 0.5e3, max: 20e3, step: 250, show: (s) => s.load === 'udl' }, { id: 'L', label: 'Span L', unit: 'm', min: 1, max: 10, step: 0.1 },
    ] },
    { title: 'I-beam', show: (s) => s.case === 'section', items: [{ id: 'h', label: 'Depth h', unit: 'mm', k: 1e3, min: 0.1, max: 0.4, step: 0.005 }, { id: 'M', label: 'Bending moment M', unit: 'kN·m', k: 1e-3, min: 1e3, max: 100e3, step: 1e3 }] },
    { title: 'More: flanges and web', fold: true, show: (s) => s.case === 'section', items: [
      { id: 'b', label: 'Flange width b', unit: 'mm', k: 1e3, min: 0.05, max: 0.16, step: 0.005 }, { id: 'tf', label: 'Flange thickness', unit: 'mm', k: 1e3, min: 0.004, max: 0.03, step: 0.001 }, { id: 'tw', label: 'Web thickness', unit: 'mm', k: 1e3, min: 0.003, max: 0.03, step: 0.001 },
    ] },
  ],
  plots: ['V', 'depth'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.4 }), C = k.cases(), css = (v) => ctx.cssVar(v), knob = createKnob(k.root, LOAD, 0.14); k.keep(knob);
    ctx.handles.add({ object: knob.group, axes: 'x', hint: 'Drag the weight along the beam', get: () => knob.get(), set: ([x]) => { state.a = Math.round(clamp(x / U + state.L / 2, 0, state.L) * 20) / 20; ctx.requestUpdate(); ctx.panelSync(); } });
    const prop = (g) => ({ bar: createBar(k, { parent: g, n: 90, points: 36 }), rest: k.curve({ parent: g, max: 4, width: 1.2, color: DIM }), axis: k.curve({ parent: g, max: 200, width: 1.4, color: '--ink' }), wt: k.block({ parent: g, color: LOAD, metal: 0.3 }), sand: k.bars({ parent: g, n: 24, depth: 0.5 }), arr: Array.from({ length: 9 }, () => k.vector(LOAD, 0.03, g)), R: [0, 1].map(() => k.vector(GOOD, 0.045, g)), mo: k.trace({ parent: g, color: MOM, max: 401 }), pk: k.ball({ parent: g, r: 0.08, color: '--accent', shadow: 0 }), drop: k.curve({ parent: g, max: 4, width: 1.2, color: MOM }) });
    C.on('simply', (g) => ({ ...prop(g), pin: k.solid(new ctx.THREE.CylinderGeometry(0.001, 0.26, 0.42, 4).rotateY(Math.PI / 4), { parent: g, color: '--c-south', metal: 0.4 }), rol: k.disc({ parent: g, r: 0.2, h: 0.5, color: '--c-south', metal: 0.4 }), foot: [0, 1].map(() => k.block({ parent: g, size: [0.9, 0.8, 0.12], color: '--c-south' })) }));
    C.on('cantilever', (g) => ({ ...prop(g), wall: k.block({ parent: g, size: [0.7, 1, 2.1], color: '--c-south' }), turn: k.curve({ parent: g, max: 40, width: 3, color: GOOD }) }));
    C.on('section', (g) => ({ S: [0, 1, 2].map(() => ({ bar: createBar(k, { parent: g, n: 40, points: 108 }), wt: k.block({ parent: g, color: LOAD, metal: 0.3 }), mid: k.curve({ parent: g, max: 2, width: 1.6, color: '--ink' }) })) }));

    function beam(S, t) {
      const c = state.case, L = state.L, pt = state.load === 'point', a = Math.min(state.a, L), D = diagrams(c, L, pt ? { P: state.P, a } : { w: state.w }, EI), g = press(t / 8), X = (x) => (x - L / 2) * U, N = D.x.length - 1;
      const sag = Math.max(...D.y.map(Math.abs)), big = zoom(sag * U, 0.75), Mx = Math.max(...D.M.map(Math.abs)), iM = D.M.findIndex((v) => Math.abs(v) === Mx), sm = Mx * BEAM.h / 2 / BEAM.I, at = (s) => { const q = s * N, i = Math.min(N - 1, Math.floor(q)), f = q - i; return [mix(D.y[i], D.y[i + 1], f), mix(D.slope[i], D.slope[i + 1], f), mix(D.M[i], D.M[i + 1], f)]; };
      const zAt = (x) => Z + at(clamp(x / L))[0] * big * U * g;
      S.bar.set(rectangle(0.5, H), (s, y, z) => { const [d, th] = at(s), q = Math.atan(th * big * g); return [X(s * L) - z * Math.sin(q), y, Z + d * big * U * g + z * Math.cos(q)]; }, (s, y, z) => shade(-at(s)[2] * g * z / H * BEAM.h / BEAM.I, SY));
      S.rest.segments([X(0), 0.4, Z, X(L), 0.4, Z]); S.axis.set(samples(0, 1, 90).flatMap((s) => [X(s * L), -0.3, zAt(s * L)]));
      // the load
      const q = 0.34 + 0.24 * Math.cbrt(state.P / 10e3), lift = 0.5 * (1 - smooth(t / 0.4)) * (1 - g) + 0.35 * (1 - g); knob.group.visible = pt; S.wt.show(pt); S.sand.show(!pt); S.arr.forEach((v) => v.set([0, 0, 0], [0, 0, -1], 0));
      if (pt) { const z = zAt(a) + H / 2 + lift; S.wt.mesh.scale.set(q, 0.5, q); S.wt.set(X(a), 0, z + q / 2); knob.set([X(a), -0.5, z + q / 2]); k.say('P', `${fmt(state.P / 1e3)} kN (${fmt(state.P / 9810, 2)} t)`, X(a), 0, z + q + 0.28, LOAD); }
      else { const h = 0.18 + 0.3 * Math.cbrt(state.w / 5e3); for (let i = 0; i < 24; i++) { const x = (i + 0.5) / 24 * L; S.sand.set(i, X(x), 0, U * L / 24 * 0.94, h, css(LOAD), zAt(x) + H / 2 + lift); } S.sand.done(24); k.say('P', `${fmt(state.w / 1e3)} kN on every metre`, X(L / 2), 0, zAt(L / 2) + H / 2 + lift + h + 0.28, LOAD); }
      // what holds it
      const len = (R) => (R < 1 ? 0 : 0.35 + 0.45 * Math.cbrt(R / 10e3)) * g;
      if (c === 'simply') {
        S.pin.set(X(0), 0, Z - H / 2 - 0.21); S.rol.set(X(L), 0, Z - H / 2 - 0.2); S.foot.forEach((f, i) => f.set(X(i * L), 0, Z - H / 2 - 0.47)); [D.R1, D.R2].forEach((R, i) => { const x = X(i * L) + (i ? 0.62 : -0.62), l = len(R); S.R[i].set([x, -0.2, Z - H / 2 - 0.3], [0, 0, 1], l); k.say(`R${i}`, `${fmt(R / 1e3 * g)} kN`, x + (i ? 0.45 : -0.45), 0, Z - 0.1, GOOD); });
      } else {
        S.wall.set(X(0) - 0.35, 0, Z); S.R[1].set([0, 0, 0], [0, 0, 1], 0); S.R[0].set([X(0) - 0.35, -0.7, Z - 0.75], [0, 0, 1], len(D.R1) * 0.8); const arc = samples(0.6, 0.6 + 1.9 * g, 30).flatMap((v) => [X(0) - 0.35 + 0.55 * Math.cos(v + 1), -0.7, Z + 0.55 * Math.sin(v + 1)]); S.turn.set(arc); S.turn.object.visible = g > 0.05;
        k.say('R0', `wall pushes ${fmt(D.R1 / 1e3 * g)} kN`, X(0) - 0.4, 0, Z + 1.55, GOOD); k.say('R1', `and turns ${fmt(Mx / 1e3 * g)} kN·m`, X(0) - 0.4, 0, Z + 1.28, GOOD);
      }
      // the moment under the beam, point below point
      const hM = 1.35 / Math.max(Mx, 1), z0 = c === 'simply' ? F - 0.75 : F + 0.55; S.mo.set(D.x.map(X), D.M.map((v) => v * hM * g), -0.1, z0); S.pk.set(X(D.x[iM]), -0.2, z0 + D.M[iM] * hM * g).glow(0.3); S.drop.segments([X(D.x[iM]), 0.3, z0, X(D.x[iM]), 0.3, Z - H / 2]); S.drop.object.material.transparent = true; S.drop.object.material.opacity = 0.35;
      k.say('M', `bending moment: ${fmt(D.M[iM] / 1e3 * g)} kN·m`, X(D.x[iM]) + (c === 'simply' ? 0 : 1.6), 0, z0 + D.M[iM] * hM * g + (c === 'simply' ? 0.25 : 0.12), MOM); k.say('m0', 'moment 0', X(L) + 0.6, 0, z0, MOM);
      plots.V.draw({ xlim: [0, L], series: [{ x: D.x, y: D.V.map((v) => v / 1e3), color: LOAD, label: 'shear force (kN): the slope of the moment vs x (m)' }, { x: [0, L], y: [0, 0], color: DIM, dash: [5, 4], label: 'zero' }] });
      const how = pt ? (c === 'simply' ? (Math.abs(a - L / 2) < 0.03 ? `P L / 4 = ${fmt(state.P / 1e3)} × ${fmt(L)} / 4` : `R₁ × a = ${fmt(D.R1 / 1e3)} × ${fmt(a)}`) : `P × a = ${fmt(state.P / 1e3)} × ${fmt(a)}`) : `w L² / ${c === 'simply' ? 8 : 2} = ${fmt(state.w / 1e3)} × ${fmt(L)}² / ${c === 'simply' ? 8 : 2}`;
      hud.set('a', `Largest moment = ${how} = ${fmt(Mx / 1e3)} kN·m. Stress there: ${fmt(sm / 1e6)} MPa${sm < SY ? ' (steel gives way at 250)' : ', more than the 250 MPa steel can take'}`, sm < SY ? 'good' : 'bad'); hud.set('b', `It ${c === 'simply' ? 'sags' : 'droops'} ${fmt(sag * 1e3)} mm; drawn ${fmt(big, 1)} times bigger`);
    }

    const draw = {
      simply: beam, cantilever: beam,
      section(S, t) {
        knob.group.visible = false; const h = state.h, tf = Math.min(state.tf, h / 2.5), tw = Math.min(state.tw, state.b), I = section('ibeam', { b: state.b, h, tf, tw }), A = I.A, g = press(t / 8), P = 4 * state.M / SPAN, K = 9, FAR = 3.4, Y0 = -1.6, top = 0.5, k0 = 20;
        // the same area as a plank lying flat (200 mm wide), as a plank on edge, and as the I
        const V = [['lying flat', section('rect', { b: 0.2, h: A / 0.2 }), rectangle(0.2 * K, A / 0.2 * K, 27)], ['on its edge', section('rect', { b: A / h, h }), rectangle(A / h * K, h * K, 27)], ['as an I', I, ibeam(state.b * K, h * K, tf * K, tw * K, 9)]];
        V.forEach(([name, q, out], i) => {
          const o = S.S[i], x0 = (i - 1) * 3.3, sag = P * SPAN ** 3 / (48 * E * q.I), d = Math.min(1.9, sag * k0) * g, s = state.M * q.h / 2 / q.I, z0 = top - q.h * K / 2;
          // half a beam: cut at midspan (u = 0, towards the viewer), resting at the far end (u = 1)
          const y = (u) => { const v = (1 - u) / 2; return 3 * v - 4 * v ** 3; };
          o.bar.set(out, (u, a, b) => [x0 + a, Y0 + u * FAR, z0 + b - d * y(u)], (u, a, b) => shade(-state.M * g * (1 - u) * (b / K) / q.I, SY)); const w = 0.3 + 0.35 * Math.cbrt(P / 20e3); o.wt.mesh.scale.set(w * 1.3, w, w); o.wt.set(x0, Y0 + w / 2 + 0.05, z0 + q.h * K / 2 - d + w / 2 + 0.3 * (1 - g));
          o.mid.set([x0 - 1.15, Y0 - 0.03, z0 - d, x0 + 1.15, Y0 - 0.03, z0 - d]); k.say(`n${i}`, name, x0, Y0, top + w + 0.55); k.say(`s${i}`, `${fmt(s * g / 1e6)} MPa${s > SY ? ': it gives way' : ''}`, x0, Y0, Math.min(z0 - d - q.h * K / 2, -0.4) - 0.35, s > SY ? PULL : GOOD);
        });
        k.say('mid', 'middle line: no stress', 5.2, Y0, top - h * K / 2 - Math.min(1.9, P * SPAN ** 3 / (48 * E * I.I) * k0) * g, ''); const e = V[1][1], r = I.I / e.I, ys = samples(-1, 1, 41).map((v) => v * h / 2);
        plots.depth.draw({ xlim: [-h * 500, h * 500], series: [[I, GOOD, 'stress in the I (MPa)'], [e, LOAD, 'plank on edge']].map(([q, color, label], i) => ({ x: ys.map((v) => v * 1e3), y: ys.map((v) => -state.M * v / q.I / 1e6), color, label: `${label}${i ? '' : ' vs height above the middle line (mm)'}` })).concat([{ x: [-h * 500, h * 500], y: [0, 0], color: DIM, dash: [5, 4], label: 'zero' }]) });
        const s = state.M * h / 2 / I.I; hud.set('a', `Same steel (${fmt(A * 1e4)} cm²): the I is ${fmt(r, 2)} times stiffer than the plank on edge and ${fmt(I.I / V[0][1].I, 2)} times stiffer than the plank lying flat`, 'good'); hud.set('b', `In the I: σ = M y / I = ${fmt(state.M / 1e3)} kN·m × ${fmt(h * 500)} mm / ${fmt(I.I * 1e8)} cm⁴ = ${fmt(s / 1e6)} MPa. Sag drawn ${k0} times bigger, length shortened.`);
      },
    };
    return C.run(draw, { simply: 8, cantilever: 8, section: 8 });
  },
};
