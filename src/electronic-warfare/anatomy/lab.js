// Pulse anatomy: move one knob of one block of the chain and see which part of the pulse changes. Top: the
// chain, with under every block a bar for how strongly it shapes the selected feature. Middle: the pulse
// amplitude with its front edge, plateau and back edge shaded and the 10 / 90 % points marked, against the
// nominal pulse; beside it every feature's change, coloured by the part of the pulse it belongs to. Bottom:
// the detrended phase, the IQ plane and the spectrum. The cause-and-effect map case shows the whole matrix.
// Below: the selected feature swept over the knob's range, with the rule of thumb where one applies.
import { createChart } from '../../lib/viz/chart.js';
import { createBlocks } from '../../lib/viz/blocks.js';
import { cmap } from '../../lib/viz/colormap.js';
import { spectrum } from '../fingerprint/model.js';
import { BASE, KNOBS, FEATURES, COMPONENTS, REGIONS, knob, pulseAt, compare, sensitivity, sweep, law, LAW_NAME, T0 } from './model.js';

const us = 1e-6, MHz = 1e6, deg = 180 / Math.PI;
const fmt = (v, d = 3) => (Number.isFinite(v) ? String(Number(v.toPrecision(d))) : '—');
const RC = { front: '--c-B', plateau: '--c-v', back: '--c-I', phase: '--c-F', iq: '--c-x', spec: '--c-E' };
const ORDER = ['mod', 'osc', 'pa', 'txf', null, 'lo', 'rxf', 'iq', 'adc'];          // schema slots (null: the channel)
const KN = { edges: ['txbw', 'rise', 'fall', 'zeta', 'txord', 'txrip', 'rxbw', 'fsadc', 'drive'], plateau: ['taud', 'ripple', 'drive', 'rxg', 'bits', 'txrip'],
  phase: ['ampm', 'drive', 'cfo', 'lw', 'lo', 'txbw', 'rxbw'], iq: ['rxg', 'txg', 'lo', 'bits', 'lw'], map: KNOBS.map((k) => k.id) };
const SHORT = { rise: 'rise', over: 'overshoot', kick: 'φ kick', level: 'level', droop: 'droop', ripple: 'ripple', fall: 'fall', cfo: 'offset', phrms: 'φ wander', image: 'image', b99: 'B 99 %' };
const TAG = { mod: 'MOD', osc: 'OSC', pa: 'PA', txf: 'TxF', lo: 'LO', rxf: 'RxF', iq: 'IQ', adc: 'ADC' };
const kOf = (s) => s[`k_${s.case}`] || 'txbw';
const optOf = (id) => { const k = knob(id); return [id, `${COMPONENTS[k.comp]} · ${k.label}`]; };

// a series keeps the colour and width it was created with: put the style in its key (every draw clears all series)
const styled = (c) => { const L = c.line, D = c.dots, S = c.stems, k = (key, o = {}) => `${key}|${o.color}|${o.width}|${o.dashed}|${o.size}`;
  c.line = (key, x, y, o) => L(k(key, o), x, y, o); c.dots = (key, x, y, o) => D(k(key, o), x, y, o); c.stems = (key, x, y, o) => S(k(key, o), x, y, o); c.hide = () => {}; return c; };

const LAB = {
  id: 'anatomy', title: 'Pulse anatomy', size: 4.4, ortho: true, plain: true, cam: 'top', duration: 0, loop: false,
  defaults: { ...Object.fromEntries(Object.entries(KN).map(([c, l]) => [`k_${c}`, l[0]])), ...Object.fromEntries(KNOBS.map((k) => [`v_${k.id}`, k.nom])), feat: 'rise', at: 'rx', zoom: 'all' },
  cases: [
    { id: 'edges', label: 'Edges', idea: 'Move one knob of one block and see how the start and the end of the pulse change.', set: { feat: 'rise', zoom: 'rise' }, examples: [
      { id: 'narrow', label: 'Narrow Tx filter: slow front', controls: ['v_txbw'], set: { k_edges: 'txbw', v_txbw: 15, feat: 'rise' } },
      { id: 'resonant', label: 'Resonant switch: overshoot', controls: ['v_zeta'], set: { k_edges: 'zeta', v_zeta: 0.25, feat: 'over' } },
      { id: 'rxslow', label: 'Slow receiver hides the edge', controls: ['v_rxbw'], set: { k_edges: 'rxbw', v_rxbw: 8, feat: 'rise' } },
      { id: 'back', label: 'Slow switch-off: long back edge', controls: ['v_fall'], set: { k_edges: 'fall', v_fall: 120, feat: 'fall', zoom: 'fall' } },
      { id: 'spectrum', label: 'Fast edge, wide spectrum', controls: ['v_rise'], set: { k_edges: 'rise', v_rise: 3, feat: 'b99', zoom: 'all' } },
    ] },
    { id: 'plateau', label: 'Plateau', idea: 'Move one knob and see what happens to the flat top of the pulse.', set: { feat: 'droop', zoom: 'all' }, examples: [
      { id: 'droop', label: 'Small storage capacitor: droop', controls: ['v_taud'], set: { k_plateau: 'taud', v_taud: 8, feat: 'droop' } },
      { id: 'ripple', label: 'Supply ripple on the top', controls: ['v_ripple'], set: { k_plateau: 'ripple', v_ripple: 3, feat: 'ripple' } },
      { id: 'compress', label: 'PA into compression', controls: ['v_drive'], set: { k_plateau: 'drive', v_drive: 0, feat: 'level' } },
      { id: 'bits', label: 'Few ADC bits: grainy top', controls: ['v_bits'], set: { k_plateau: 'bits', v_bits: 6, feat: 'ripple' } },
    ] },
    { id: 'phase', label: 'Phase', idea: 'Move one knob and see what happens to the phase, which the height of the pulse does not show.', set: { feat: 'kick', zoom: 'all' }, examples: [
      { id: 'ampm', label: 'AM/PM: a phase kick on the edges', controls: ['v_ampm'], set: { k_phase: 'ampm', v_ampm: 3, feat: 'kick', zoom: 'rise' } },
      { id: 'cfo', label: 'Oscillator offset: a phase ramp', controls: ['v_cfo'], set: { k_phase: 'cfo', v_cfo: 10, feat: 'cfo' } },
      { id: 'noise', label: 'Phase noise: the phase wanders', controls: ['v_lw'], set: { k_phase: 'lw', v_lw: 100, feat: 'phrms' } },
      { id: 'lo', label: 'The receiver LO adds its own offset', controls: ['v_lo'], set: { k_phase: 'lo', v_lo: 2500, feat: 'cfo' } },
    ] },
    { id: 'iq', label: 'IQ plane', idea: 'Seen as an arrow that turns, a perfect pulse draws a circle. Defects squeeze it or make it grainy.', set: { feat: 'image', zoom: 'all' }, examples: [
      { id: 'rxg', label: 'Rx gain mismatch: an ellipse', controls: ['v_rxg'], set: { k_iq: 'rxg', v_rxg: 1.5 } },
      { id: 'txg', label: 'Tx IQ mismatch on a plain pulse', controls: ['v_txg'], set: { k_iq: 'txg', v_txg: 1 } },
      { id: 'bits', label: 'Few bits: a grainy circle', controls: ['v_bits'], set: { k_iq: 'bits', v_bits: 6 } },
    ] },
    { id: 'map', label: 'Cause and effect', idea: 'Which block leaves which mark? Bright cell: this knob clearly changes that part of the pulse.', set: { feat: 'rise' }, examples: [
      { id: 'front', label: 'Who shapes the front edge?', controls: ['feat'], set: { feat: 'rise', k_map: 'txbw' } },
      { id: 'phase', label: 'Who shapes the phase?', controls: ['feat'], set: { feat: 'phrms', k_map: 'lw' } },
      { id: 'tx', label: 'At the transmitter output', controls: ['at'], set: { at: 'tx' } },
    ] },
  ],
  controls: [
    { title: 'Cause: one knob of one block', items: [
      ...Object.entries(KN).map(([c, l]) => ({ id: `k_${c}`, label: 'Knob', type: 'select', options: l.map(optOf), show: (s) => s.case === c, hint: 'Every other knob stays at its nominal value' })),
      ...KNOBS.map((k) => ({ id: `v_${k.id}`, label: k.label, unit: k.unit, min: k.min, max: k.max, ...(k.log ? { log: true } : { step: k.step || Number(((k.max - k.min) / 200).toPrecision(2)) }), show: (s) => kOf(s) === k.id, hint: `${COMPONENTS[k.comp]}. Nominal ${k.nom} ${k.unit}` })),
    ] },
    { title: 'Effect', items: [
      { id: 'feat', label: 'Pulse feature', type: 'select', options: FEATURES.map((F) => [F.id, `${REGIONS[F.region]} · ${F.label}`]), hint: 'Swept below; on the map, the highlighted column' },
      { id: 'at', label: 'Measured at', type: 'segmented', options: [['rx', 'Receiver (ADC)'], ['tx', 'Transmitter output']], hint: 'What the emitter radiates, or what an interceptor records' },
      { id: 'zoom', label: 'Time axis', type: 'segmented', options: [['all', 'Whole pulse'], ['rise', 'Front edge'], ['fall', 'Back edge']], show: (s) => s.case !== 'map' },
    ] },
  ],
  plots: [{ id: 'aux', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }, { id: 'c', label: '' }],

  setup(ctx) {
    const { state, hud, plots, stage: st, cssVar, scene } = ctx;
    st.controls.enableRotate = false;
    const comp = styled(createChart(ctx, { box: [-4.2, 1.0, 8.4, 0.55], x: [-0.5, 8.5], y: [0, 1], xTicks: false, yTicks: false, grid: false }));
    const amp = styled(createChart(ctx, { box: [-3.75, -3.4, 4.9, 3.9] })), bars = styled(createChart(ctx, { box: [1.75, -2.9, 2.5, 3.4], x: [-0.6, 10.6], xTicks: false }));
    const ph = createChart(ctx, { box: [-3.75, -3.4, 4.9, 3.9] }), pl = createChart(ctx, { box: [-3.75, -3.4, 4.9, 3.9] }), sp = createChart(ctx, { box: [-3.75, -3.4, 4.9, 3.9] });
    const heat = styled(createChart(ctx, { box: [-1.55, -3.6, 5.8, 4.05], x: [-0.5, 10.5], y: [-0.5, KNOBS.length - 0.5], xTicks: false, yTicks: false, grid: false }));
    const bd = createBlocks(ctx, { labels: 24 });
    const mk = (cls = 'tick') => { const l = ctx.label('', cls); scene.add(l); return l; };
    const compL = mk(), barL = FEATURES.map(() => mk()), rowL = KNOBS.map(() => mk()), colL = FEATURES.map(() => mk()), cellL = [];
    const hex = (v) => { const c = cssVar(v).trim(), h = c.startsWith('#') ? c.slice(1) : 'cccccc', x = h.length === 3 ? h.replace(/./g, '$&$&') : h; return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16) / 255); };
    const put = (l, text, x, y, { align = 'c', rot = 0, color = '', on = false } = {}) => {
      l.element.innerHTML = ''; const s = document.createElement('span'); s.textContent = text;
      s.style.cssText = `display:inline-block;${align === 'r' ? 'transform:translateX(-50%)' : ''}${rot ? `transform:rotate(${rot}deg);transform-origin:center` : ''};${color ? `color:var(${color})` : ''};${on ? 'font-weight:700' : ''}`;
      l.element.append(s); l.position.set(x, y, 0); l.visible = true;
    };
    const C = {};
    const xr = (c) => { const m = c.nom.f.m; return state.zoom === 'rise' ? [m.r10 / us - 0.05, m.r10 / us + 0.16] : state.zoom === 'fall' ? [m.f90 / us - 0.06, m.f90 / us + 0.2] : [T0 / us - 0.12, (T0 + BASE.pw) / us + 0.25]; };
    const cached = (key, f) => (C[key] ??= f());
    const tOf = (s) => s.t || Array.from({ length: s.z.re.length }, (_, i) => i / s.fs);
    const mag = (z) => Array.from(z.re, (v, i) => Math.hypot(v, z.im[i]));

    function compute() {
      const kid = kOf(state), k = knob(kid), v = state[`v_${kid}`], at = state.at, P = k.set(BASE, v);
      const nom = cached(`nom:${at}`, () => pulseAt(BASE, at)), cur = cached(`cur:${at}:${kid}:${v}`, () => compare(P, nom, at));
      const M = cached(`map:${at}`, () => sensitivity(at)), sw = cached(`sw:${at}:${kid}:${state.feat}`, () => sweep(kid, state.feat, at));
      for (const key of Object.keys(C)) if (key.startsWith('cur:') && key !== `cur:${at}:${kid}:${v}`) delete C[key];
      return { kid, k, v, at, P, nom, cur, M, sw, F: FEATURES.find((f) => f.id === state.feat) };
    }

    // ---- the chain, the knob's block lit; under each block, how much it shapes the selected feature ----
    function schema(c) {
      const y = 2.2, fi = FEATURES.indexOf(c.F), hit = Object.fromEntries(Object.keys(COMPONENTS).map((p) => [p, Math.max(0, ...KNOBS.map((k, i) => (k.comp === p ? Math.min(6, Math.abs(c.M[i][fi])) : 0)))]));
      const x = (i) => comp.mx(i), on = (p) => p === c.k.comp;
      bd.begin();
      bd.frame([(x(0) + x(3)) / 2, y + 0.05], x(3) - x(0) + 0.8, 0.95, { dashed: true }); bd.frame([(x(5) + x(8)) / 2, y + 0.05], x(8) - x(5) + 0.8, 0.95, { dashed: true });
      bd.text('TRANSMITTER', [x(0) - 0.05, y + 0.62]).text('RECEIVER', [x(8) - 0.1, y + 0.62]);
      const b = [bd.block('box', [x(0), y], { t: 'MOD', w: 0.55, on: on('mod'), label: 'modulator' }), bd.block('mixer', [x(1), y], { on: on('osc'), label: 'osc · IQ mod', w: 0.34, h: 0.34 }),
        bd.block('amp', [x(2), y], { on: on('pa'), label: 'PA' }), bd.block('filter', [x(3), y], { type: 'bp', on: on('txf'), label: 'Tx filter' })];
      const ta = bd.block('antenna', [x(4) - 0.3, y + 0.08], { w: 0.26, h: 0.34 }), ra = bd.block('antenna', [x(4) + 0.3, y + 0.08], { w: 0.26, h: 0.34 });
      const r = [bd.block('mixer', [x(5), y], { on: on('lo'), label: 'Rx LO', w: 0.34, h: 0.34 }), bd.block('filter', [x(6), y], { type: 'lp', on: on('rxf'), label: 'Rx filter' }),
        bd.block('box', [x(7), y], { t: 'I/Q', w: 0.5, on: on('iq'), label: 'IQ' }), bd.block('adc', [x(8), y], { on: on('adc'), label: 'ADC', w: 0.56 })];
      for (let i = 0; i < 3; i++) bd.wire(b[i].r, b[i + 1].l); bd.wire(b[3].r, [ta.b[0], y], ta.b); bd.wire([ta.c[0] + 0.1, y + 0.18], [ra.c[0] - 0.1, y + 0.18], { dashed: true }); bd.text('channel', [x(4), y - 0.3]);
      bd.wire(ra.b, [ra.b[0], y], r[0].l); for (let i = 0; i < 3; i++) bd.wire(r[i].r, r[i + 1].l);
      bd.end();
      comp.clear(); comp.range(null, [0, 6.5]); comp.titles('', ''); put(compL, `shapes the ${c.F.label}:`, comp.mx(-0.5) + 0.02, 1.62, { color: RC[c.F.region] });
      ORDER.forEach((p, i) => { if (!p) return; const h = hit[p]; comp.line(`b${i}`, [i, i], [0, Math.max(0.12, h)], { color: p === c.k.comp ? '--accent' : h >= 1 ? RC[c.F.region] : '--c-ref', width: 16 }); });
    }

    // ---- the pulse: amplitude with its parts shaded and the measurement points ----
    function anatomy(c) {
      const s = c.cur.s, ts = c.cur.ts.map((v) => v / us), n = c.nom, m = c.cur.f.m, L = c.cur.f.L, ln = n.f.L;
      const X = xr(c), a = mag(s.z), top = Math.max(1.25, ...a, ...mag(n.s.z)) * 1.06;
      amp.range(X, [0, top]); amp.titles('time (µs)', `|z|: amplitude at the ${c.at === 'rx' ? 'ADC' : 'transmitter output'}; grey = nominal chain`);
      const bg = hex('--scene'), tint = [hex(RC.front), hex(RC.plateau), hex(RC.back)], [b0, b1, b2, b3] = [m.r10, m.r90, m.f90, m.f10].map((v) => v / us), nx = 260;
      amp.image('bands', new Array(nx), nx, 1, { rgb: (i, out) => { const t = X[0] + (X[1] - X[0]) * (i + 0.5) / nx, j = t >= b0 && t < b1 ? 0 : t >= b1 && t < b2 ? 1 : t >= b2 && t < b3 ? 2 : -1; for (let q = 0; q < 3; q++) out[q] = j < 0 ? bg[q] : bg[q] * 0.82 + tint[j][q] * 0.18; } });
      amp.line('n', n.ts.map((v) => v / us), mag(n.s.z), { color: '--c-ref', width: 1.3, max: 9000, dashed: true }); amp.line('a', ts, a, { color: '--c-B', width: 2.2, max: 9000 });
      const pts = [[m.r10, 0.1 * L], [m.r90, 0.9 * L], [m.f90, 0.9 * L], [m.f10, 0.1 * L]].filter(([t]) => Number.isFinite(t)); amp.dots('p', pts.map(([t]) => t / us), pts.map(([, v]) => v), { color: '--ink', size: 7 });
      amp.line('lv', [b1, b2], [L, L], { color: RC.plateau, width: 1.2, dashed: true }); if (Math.abs(L - ln) > 0.004) amp.line('ln', [b1, b2], [ln, ln], { color: '--c-ref', width: 1, dashed: true });
      const ip = a.indexOf(Math.max(...a)); if (c.cur.f.over > 0.5) amp.dots('o', [ts[ip]], [a[ip]], { color: RC.front, size: 9 }); else amp.hide('o');
    }
    // ---- every feature's change, in just-noticeable steps, by part of the pulse ----
    function featureBars(c) {
      bars.range(null, [-6.5, 6.5]); bars.titles('', 'change, in noticeable steps');
      FEATURES.forEach((F, i) => { const d = F.id === 'level' ? c.cur.f.level : c.cur.f[F.id] - c.nom.f[F.id], u = Math.max(-6, Math.min(6, d / F.step)), sel = F === c.F;
        bars.line(`f${i}`, [i, i], [0, Number.isFinite(u) ? (Math.abs(u) < 0.05 ? 0.05 * Math.sign(u || 1) : u) : 0], { color: RC[F.region], width: sel ? 13 : 8 });
        put(barL[i], SHORT[F.id], bars.mx(i), -3.12, { rot: -40, color: RC[F.region], on: sel }); });
    }
    function phase(c) {
      const sel = (p) => { const m = p.f.m, L = p.f.L; return Array.from(m.det, (v, i) => (m.mag[i] > 0.25 * L ? v * deg : NaN)); }, ya = sel(c.cur), yn = sel(c.nom), ts = c.cur.ts.map((v) => v / us), tn = c.nom.ts.map((v) => v / us);
      const X = xr(c);
      const vis = [...ya, ...yn].filter(Number.isFinite), M = Math.max(2, ...vis.map(Math.abs)) * 1.15;
      ph.range(X, [-M, M]); ph.titles('time (µs)', 'phase (°): detrended phase');
      ph.line('n', tn, yn, { color: '--c-ref', width: 1.2, max: 9000, dashed: true }); ph.line('a', ts, ya, { color: RC.phase, width: 1.8, max: 9000 });
    }
    function plane(c) {
      const R = Math.max(1.1, ...mag(c.cur.s.z)) * 1.12, ar = 4.9 / 3.9; pl.range([-R * ar, R * ar], [-R, R]); pl.titles('I', 'Q: IQ plane');
      pl.line('n', Array.from(c.nom.s.z.re), Array.from(c.nom.s.z.im), { color: '--c-ref', width: 1, max: 9000, dashed: true }); pl.line('a', Array.from(c.cur.s.z.re), Array.from(c.cur.s.z.im), { color: RC.iq, width: 1.5, max: 9000 });
    }
    function spec(c) {
      const ref = spectrum(c.nom.s.z, c.nom.s.fs).peak, a = spectrum(c.cur.s.z, c.cur.s.fs, ref), b = spectrum(c.nom.s.z, c.nom.s.fs, ref), span = 40;
      sp.range([-span, span], [-70, 5]); sp.titles('frequency (MHz)', 'dB: spectrum');
      sp.line('n', b.f.map((v) => v / MHz), b.dB, { color: '--c-ref', width: 1, max: 9000, dashed: true }); sp.line('a', a.f.map((v) => v / MHz), a.dB, { color: RC.spec, width: 1.4, max: 9000 });
      const h = c.cur.f.b99 / 2 + (c.cur.f.cfo / 1e3); sp.line('w0', [h - c.cur.f.b99, h - c.cur.f.b99], [-70, 5], { color: RC.spec, width: 1, dashed: true }); sp.line('w1', [h, h], [-70, 5], { color: RC.spec, width: 1, dashed: true });
    }
    // ---- the cause-and-effect map ----
    function map(c) {
      const nx = FEATURES.length, ny = KNOBS.length, ki = KNOBS.indexOf(c.k), fi = FEATURES.indexOf(c.F), vals = new Array(nx * ny);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) vals[(ny - 1 - j) * nx + i] = c.M[j][i];
      heat.range([-0.5, nx - 0.5], [-0.5, ny - 0.5]); heat.titles('', '');
      const U = 8, gx = nx * U, gy = ny * U;   // each cell drawn as a U×U block: sharp edges under linear filtering
      heat.image('m', new Array(gx * gy), gx, gy, { rgb: (k, out) => { const i = Math.floor((k % gx) / U), j = Math.floor(Math.floor(k / gx) / U), v = vals[j * nx + i], e = (k % gx) % U === 0 || Math.floor(k / gx) % U === 0; cmap('magma', Number.isFinite(v) ? Math.min(1, Math.log1p(Math.abs(v)) / Math.log1p(8)) * 0.92 : 0, out); if (e) for (let q = 0; q < 3; q++) out[q] *= 0.55; } });
      const yr = (j) => ny - 1 - j, box = (key, i0, i1, j0, j1, color) => heat.line(key, [i0, i1, i1, i0, i0], [j0, j0, j1, j1, j0], { color, width: 2.2 });
      box('row', -0.5, nx - 0.5, yr(ki) - 0.5, yr(ki) + 0.5, '--accent'); box('col', fi - 0.5, fi + 0.5, -0.5, ny - 0.5, RC[c.F.region]);
      KNOBS.forEach((k, j) => put(rowL[j], `${TAG[k.comp]} · ${k.label} → ${k.stress} ${k.unit}`, -1.62, heat.my(yr(j)), { align: 'r', on: j === ki, color: j === ki ? '--accent' : '' }));
      FEATURES.forEach((F, i) => put(colL[i], SHORT[F.id], heat.mx(i), 0.72, { rot: -35, color: RC[F.region], on: i === fi }));
      let n = 0; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const v = c.M[j][i]; if (Math.abs(v) < 1) continue; if (!cellL[n]) cellL[n] = mk(); put(cellL[n], Math.abs(v) >= 10 ? '≫' : fmt(Math.abs(v), 1), heat.mx(i), heat.my(yr(j)), { color: Math.abs(v) > 3 ? '--scene' : '' }); n++; }
      for (let q = n; q < cellL.length; q++) cellL[q].visible = false;
    }
    function aux(c) {
      const lawY = c.sw.xs.map((x) => law(c.kid, c.F.id, x, BASE)), has = lawY.some((v) => v !== null);
      plots.aux.draw({ xlim: [c.k.min, c.k.max], cursor: c.v, xlabel: `${COMPONENTS[c.k.comp]} · ${c.k.label}${c.k.unit ? ` (${c.k.unit})` : ''}`,
        series: [{ x: c.sw.xs, y: c.sw.ys, color: RC[c.F.region], label: `measured ${c.F.label} (${c.F.unit}) at the ${c.at === 'rx' ? 'ADC' : 'Tx output'}` }, ...(has ? [{ x: c.sw.xs, y: lawY, color: '--c-ref', label: `rule of thumb: ${LAW_NAME[c.F.id]}`, dash: [4, 3] }] : [])] });
    }

    function draw() {
      const c = compute(), isMap = state.case === 'map', main = state.case === 'phase' ? ph : state.case === 'iq' ? pl : c.F.id === 'b99' ? sp : amp;   // one picture at a time: the one the feature lives in
      for (const ch of [amp, bars, ph, pl, sp]) { ch.clear(); ch.show(!isMap && (ch === bars || ch === main)); } heat.clear(); heat.show(isMap);
      for (const l of [compL, ...barL, ...rowL, ...colL, ...cellL]) l.visible = false;
      schema(c);
      if (isMap) map(c); else { featureBars(c); (main === ph ? phase : main === pl ? plane : main === sp ? spec : anatomy)(c); }
      aux(c);
      const ch = FEATURES.map((F) => ({ F, d: F.id === 'level' ? c.cur.f.level : c.cur.f[F.id] - c.nom.f[F.id] })).map((x) => ({ ...x, u: x.d / x.F.step })).filter((x) => Number.isFinite(x.u) && Math.abs(x.u) >= 1).sort((a, b) => Math.abs(b.u) - Math.abs(a.u));
      hud.set('a', `cause: ${COMPONENTS[c.k.comp]} · ${c.k.label} = ${fmt(c.v)} ${c.k.unit} (nominal ${c.k.nom} ${c.k.unit})`);
      const atNom = Math.abs(c.v - c.k.nom) < 1e-9;
      hud.set('b', atNom ? 'effect: none yet, the knob is at its nominal value; move it (or pick an example)' : ch.length ? `effect: ${ch.slice(0, 4).map((x) => `${x.F.label} ${x.d > 0 ? '+' : '−'}${fmt(Math.abs(x.d), 2)} ${x.F.unit} (${REGIONS[x.F.region]})`).join(' · ')}` : 'effect: nothing beyond a just-noticeable step: this knob does not shape the pulse here', ch.length || atNom ? '' : 'bad');
      const L = law(c.kid, c.F.id, c.v, BASE), meas = c.F.id === 'level' ? c.cur.f.level : c.cur.f[c.F.id];
      hud.set('c', L !== null ? `${c.F.label}: measured ${fmt(meas)} ${c.F.unit}, rule of thumb ${fmt(L)} ${c.F.unit} (${LAW_NAME[c.F.id]})` : `${c.F.label}: ${fmt(meas)} ${c.F.unit} (nominal ${fmt(c.F.id === 'level' ? 0 : c.nom.f[c.F.id])})`);
    }
    return {
      changed() { hud.show('c', false); draw(); ctx.setClock(0); },
      update() { draw(); },
      theme() { for (const k of [comp, amp, bars, ph, pl, sp, heat]) k.theme(); bd.theme(); draw(); },
    };
  },
};
export default LAB;
