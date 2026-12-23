// Beams: a phased array's instantaneous near field beside its far-field pattern, and Maxwell's equations
// solved on a grid (FDTD).
import { createChart } from '../../lib/viz/chart.js';
import { createPolar, dbToR } from '../../lib/viz/polar.js';
import { nearField, arrayFactor, patternMetrics, gratingFree, createFDTD } from './model.js';

const deg = Math.PI / 180, fmt = (v, d = 3) => (Number.isFinite(v) ? String(Number(v.toPrecision(d))) : '∞');
const NXF = 200, NYF = 130, PPW = 20;

export default {
  id: 'beams', title: 'Beams', size: 4.4, ortho: true, plain: true, cam: 'top', duration: 12,
  defaults: {
    N: 16, d: 0.5, steer: 0, taper: 'uniform',
    S: 0.5, obstacle: 'none',
  },
  cases: [
    { id: 'array', label: 'Phased array', idea: 'Many small antennas in a row, each a little later than the next: their waves add up in one direction only, and that is the beam.', examples: [
      { id: 'steer', label: 'Steer to 30°', controls: ['steer'], set: { steer: 30 * deg } },
      { id: 'taper', label: 'Hamming taper: low sidelobes', controls: ['taper'], set: { taper: 'hamming' } },
      { id: 'grating', label: 'Spacing λ: a second beam', controls: ['d', 'steer'], set: { d: 1, steer: 20 * deg } },
      { id: 'few', label: 'Four elements: a wide beam', controls: ['N'], set: { N: 4 } },
    ] },
    { id: 'fdtd', label: 'Maxwell on a grid', idea: 'Each cell only looks at its neighbours, and still a wave spreads, bounces and squeezes through slits.', examples: [
      { id: 'wall', label: 'A metal wall: standing waves', controls: ['obstacle'], set: { obstacle: 'wall' } },
      { id: 'slit', label: 'A slit: diffraction', controls: ['obstacle'], set: { obstacle: 'slit' } },
      { id: 'double', label: 'Two slits: interference', controls: ['obstacle'], set: { obstacle: 'double' } },
      { id: 'courant', label: 'Near the Courant limit', controls: ['S'], set: { S: 0.7 } },
    ] },
  ],
  controls: [
    { title: 'Array', show: (s) => s.case === 'array', items: [
      { id: 'N', label: 'Elements', unit: '', min: 2, max: 32, step: 1 },
      { id: 'd', label: 'Spacing', unit: 'λ', min: 0.2, max: 1.5, step: 0.01 },
      { id: 'steer', label: 'Steering angle', unit: '°', k: 1 / deg, min: -60 * deg, max: 60 * deg, step: deg },
      { id: 'taper', label: 'Taper', type: 'segmented', options: [['uniform', 'Uniform'], ['hamming', 'Hamming']] },
    ] },
    { title: 'Grid', show: (s) => s.case === 'fdtd', items: [
      { id: 'obstacle', label: 'Obstacle', type: 'segmented', options: [['none', 'None'], ['wall', 'Wall'], ['slit', 'Slit'], ['double', 'Two slits']] },
      { id: 'S', label: 'Courant number cΔt/Δx', unit: '', min: 0.1, max: 0.7, step: 0.01, hint: 'Above 1/√2 ≈ 0.707 the scheme explodes' },
    ] },
  ],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }, { id: 'c', label: '' }],

  setup(ctx) {
    const { state, time, hud, stage } = ctx;
    stage.controls.enableRotate = false;
    const nf = createChart(ctx, { box: [-4.3, -2.4, 4.7, 4.8], x: [-12, 12], y: [0, 24], xTitle: 'x (wavelengths)', yTitle: 'instantaneous field' });
    const pol = createPolar(ctx, { c: [2.55, -2.25], R: 2.05, rings: ['−30', '−20', '−10', '0 dB'] });
    const ez = createChart(ctx, { box: [-4.3, -2.4, 5.4, 4.8], x: [0, NXF / PPW], y: [0, NYF / PPW], xTitle: 'x (λ)', yTitle: 'E_z, instantaneous' });
    const hm = createChart(ctx, { box: [1.45, 0.35, 3.0, 2.0], x: [0, NXF / PPW], y: [0, NYF / PPW], xTitle: '', yTitle: '|H|: peaks where E_z crosses zero' }), cut = createChart(ctx, { box: [1.45, -2.35, 3.0, 2.1], x: [0, NXF / PPW], y: [-1, 1], xTitle: 'x along the dotted line (λ)', yTitle: 'E_z (blue), H_y (orange)' });
    const all = [nf, ez, hm, cut];
    let F = null;

    function obstacles() {
      F.pec.fill(0); const x = Math.round(NXF * 0.62);
      if (state.obstacle === 'none') return;
      for (let j = 0; j < NYF; j++) {
        const y = j / PPW, mid = NYF / PPW / 2, open = state.obstacle === 'slit' ? Math.abs(y - mid) < 0.6 : state.obstacle === 'double' ? Math.abs(Math.abs(y - mid) - 1.1) < 0.35 : false;
        if (!open) { F.pec[j * NXF + x] = 1; F.pec[j * NXF + x + 1] = 1; }
      }
    }
    return {
      changed() {
        for (const k of all) k.show(false); pol.show(false);
        const c = state.case;
        if (c === 'array') { nf.show(true); pol.show(true); }
        if (c === 'fdtd') { ez.show(true); hm.show(true); cut.show(true); F = createFDTD(NXF, NYF, { S: state.S, ppw: PPW }); obstacles(); }
        ctx.setClock(0, { ambient: true });
      },
      update() {
        const c = state.case, t = time.t;
        if (c === 'array') {
          const nx = 140, ny = 140, img = new Float32Array(nx * ny), wt = 2 * Math.PI * t * 0.7; let m = 1e-9;
          for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const v = nearField(-12 + 24 * (i + 0.5) / nx, 24 * (j + 0.5) / ny, wt, state); img[j * nx + i] = v; m = Math.max(m, Math.abs(v)); }
          nf.image('f', img, nx, ny, { map: 'field', norm: (v) => 0.5 + 0.5 * Math.max(-1, Math.min(1, v / (0.6 * m))) });
          const th = [], r = [], dbs = []; for (let i = 0; i <= 720; i++) { const a = -90 + 180 * i / 720, g = arrayFactor(a * deg, state), dB = 20 * Math.log10(Math.max(g, 1e-6)); th.push(a); dbs.push(dB); r.push(dbToR(dB)); }
          pol.line('p', th, r, { color: '--c-B' }); pol.ray('s', state.steer / deg, { color: '--c-I' });
          const M = patternMetrics(th, dbs), gf = gratingFree(state.d, state.steer);
          hud.set('a', `${state.N} elements, ${fmt(state.d)} λ apart, phase step ${fmt(-360 * state.d * Math.sin(state.steer))}° per element`);
          hud.set('b', `beam width ${fmt(M.bw)}°, peak sidelobe ${fmt(M.psl)} dB (${state.taper})`); hud.set('c', gf ? 'no grating lobe ✓' : 'grating lobe: a second beam at full strength ✗', gf ? 'good' : 'bad');
        } else if (c === 'fdtd') {
          if (F.S !== state.S) { F = createFDTD(NXF, NYF, { S: state.S, ppw: PPW }); obstacles(); }
          const period = PPW / state.S, sx = Math.round(NXF * 0.2), sy = Math.round(NYF / 2);
          F.run(4, (n, E) => { E[sy * NXF + sx] += 0.5 * Math.sin(2 * Math.PI * n / period) * Math.min(1, n / (3 * period)); });
          const hmag = new Float32Array(NXF * NYF); for (let k = 0; k < NXF * NYF; k++) hmag[k] = Math.hypot(F.Hx[k], F.Hy[k]);
          ez.image('ez', F.Ez, NXF, NYF, { map: 'field', norm: (v) => 0.5 + 0.5 * Math.max(-1, Math.min(1, v / 0.15)) }); hm.image('h', hmag, NXF, NYF, { map: 'magma', norm: (v) => Math.min(1, v / 0.12) });
          const row = sy, xs = Array.from({ length: NXF }, (_, i) => i / PPW);
          cut.line('e', xs, xs.map((_, i) => F.Ez[row * NXF + i] / 0.15), { color: '--c-B' }); cut.line('h', xs, xs.map((_, i) => F.Hy[row * NXF + i] / 0.15), { color: '--c-I', width: 1.6 });
          ez.line('row', [0, NXF / PPW], [row / PPW, row / PPW], { color: '--ink-dim', dashed: true, width: 1 });
          hud.set('a', `Yee grid ${NXF} × ${NYF}, ${PPW} cells per wavelength, step ${F.step}`); hud.set('b', `Courant number S = ${state.S} (limit 1/√2 = 0.707)`, state.S < 0.707 ? 'good' : 'bad');
          hud.set('c', state.obstacle === 'wall' ? 'reflection: E nodes where H has antinodes' : state.obstacle === 'none' ? 'a point source: cylindrical waves leaving the grid' : 'openings act as new sources (Huygens): diffraction');
        }
      },
      theme() { for (const k of all) k.theme(); pol.theme(); },
    };
  },
};
