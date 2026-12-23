// Radar modes, in 3D, on one engagement: a frigate at the origin, a raid from the north (two strike fighters,
// a low-level attacker, a sea-skimming anti-ship missile), a patrol aircraft crossing, a friendly fighter
// on combat air patrol. Each case is one mode; the shared kit (scene.js) draws the world, the mode file
// draws its beam, waves, overlays and plots from the same clock. Velocity has its own lab (../velocity), which
// shows this raid as its last case.
import { WORLD } from './model.js';
import { createKit, COL } from './scene.js';
import { scanMode } from './scan.js';
import { rangeMode } from './ranging.js';
import { angleMode } from './angle.js';

const deg = Math.PI / 180;
const MODES = { circular: scanMode, sector: scanMode, raster: scanMode, ranging: rangeMode, seqlobe: angleMode, conscan: angleMode, monopulse: angleMode };

export default {
  id: 'modes', title: 'Radar modes', size: 6, plain: true, cam: 'iso',
  cameras: {
    front: { pos: [0, -13, 3], target: [0, 4, 0.5] }, side: { pos: [16, 4, 3], target: [0, 4, 0.5] },
    top: { pos: [0, 3.99, 19], target: [0, 4, 0] }, iso: { pos: [11, -7, 9], target: [0, 4, 0] },
    cap: { pos: [2, -5, 7.5], target: [0, 6.5, 0.5] }, fc: { pos: [5, -4.5, 5], target: [-1.6, 4.4, 0.3] },
  },
  defaults: {
    mode: 'circular',
    rot: 90 * deg, rate: 60 * deg, bwF: 1.5 * deg, fan: 25 * deg, elFan: 10 * deg, prf: 1000, snr0: -6, tau: 1e-6,
    az0: -20 * deg, half: 30 * deg,
    bwP: 3.5 * deg, prfA: 8000, snrA: -20, bars: 4, dEl: 3 * deg, el0: -3 * deg,
    prfB: 1000, trail: 300, snrB: 10, bwB: 2.5 * deg,
    sq: 0.6 * deg, bwD: 2.5 * deg, snrD: 10, fluct: 0, weave: 1500, wper: 8, loop: false, gainD: 0.3,
    hl: 0,
    beam: true, waves: true, gates: true, los: true, angles: true, rings: true, vel: true, limits: true, drop: true,
  },
  cases: [
    { id: 'scanraid', label: 'The whole raid', set: { mode: 'circular' }, plots: ['scope', 'dwell'], idea: 'The same search in a crowded sky: every aircraft is updated only when the beam comes round to it.', examples: [
      { id: 'slow', label: '5 rpm: more pulses, late news', controls: ['rot'], set: { rot: 30 * deg } },
      { id: 'fast', label: '30 rpm: fresh but thin', controls: ['rot'], set: { rot: 180 * deg } },
      { id: 'skimmer', label: 'The sea-skimmer pops up at 34 km', controls: ['hl', 'snr0'], set: { hl: 4 } },
      { id: 'lowprf', label: 'Lower PRF: fewer hits per dwell', controls: ['prf'], set: { prf: 300 } },
      { id: 'sector', label: 'Sector scan', controls: ['rate', 'az0', 'half'], set: { mode: 'sector' } },
      { id: 'narrow', label: 'Narrow sector: faster revisit', controls: ['half'], set: { mode: 'sector', half: 15 * deg } },
      { id: 'blind', label: 'Sector: the patrol aircraft is never seen', controls: ['az0', 'half'], set: { mode: 'sector', hl: 3 } },
      { id: 'missile', label: 'Sector on the missile axis', controls: ['az0', 'rate'], set: { mode: 'sector', az0: -35 * deg, half: 10 * deg, hl: 4 } },
      { id: 'raster', label: 'A fighter searching in bars', cam: 'cap', controls: ['rate', 'half', 'bars'], set: { mode: 'raster', half: 60 * deg } },
      { id: 'onebar', label: 'One bar: quick, but flat', cam: 'cap', controls: ['bars', 'el0'], set: { mode: 'raster', half: 60 * deg, bars: 1, el0: 0 } },
      { id: 'six', label: 'Six bars: covered, slow frame', cam: 'cap', controls: ['bars'], set: { mode: 'raster', half: 60 * deg, bars: 6 } },
      { id: 'lookdown', label: 'Look down for the low flyer', cam: 'cap', controls: ['el0', 'hl'], set: { mode: 'raster', half: 60 * deg, el0: -8 * deg, hl: 2 } },
    ] },
    { id: 'ranging', label: 'The whole raid', cam: 'fc', set: { mode: 'ranging' }, plots: ['scope', 'dwell'], idea: 'The same stopwatch in a real engagement: a narrow beam on one fighter of the raid and its wingman.', examples: [
      { id: 'pair', label: 'Wingman 100 m behind: one blob', controls: ['trail', 'tau'], set: { trail: 100 } },
      { id: 'short', label: '0.2 µs pulse splits the pair', controls: ['trail', 'tau'], set: { trail: 100, tau: 0.2e-6 } },
      { id: 'long', label: '10 µs pulse: strong but 1.5 km long', controls: ['tau', 'snrB'], set: { tau: 10e-6, snrB: -5 } },
      { id: 'folded', label: 'PRF 12 kHz: F1 reported 7 pulses late', controls: ['prfB'], set: { prfB: 12000 } },
    ] },
    { id: 'angleraid', label: 'The whole raid', cam: 'fc', set: { mode: 'seqlobe' }, plots: ['scope', 'dwell'], idea: 'The same tracking in the raid: a jinking fighter, followed with three different ways of comparing beams.', examples: [
      { id: 'scint', label: 'A fluctuating echo: noisy angles', controls: ['fluct'], set: { fluct: 0.8 } },
      { id: 'wide', label: 'Wider squint: steeper, weaker', controls: ['sq'], set: { sq: 1.2 * deg } },
      { id: 'loop', label: 'Close the loop: the antenna follows', controls: ['loop', 'gainD'], set: { loop: true } },
      { id: 'conscan', label: 'Conical scan', controls: ['sq', 'loop'], set: { mode: 'conscan' } },
      { id: 'cscint', label: 'Conical scan, fluctuating echo', controls: ['fluct'], set: { mode: 'conscan', fluct: 0.8 } },
      { id: 'cloop', label: 'Conical scan, loop closed', controls: ['loop', 'gainD'], set: { mode: 'conscan', loop: true } },
      { id: 'monopulse', label: 'Monopulse', controls: ['sq', 'loop'], set: { mode: 'monopulse' } },
      { id: 'mscint', label: 'Monopulse, same fluctuation: clean', controls: ['fluct'], set: { mode: 'monopulse', fluct: 0.8 } },
      { id: 'escape', label: 'A hard jink: out of the linear zone', controls: ['weave'], set: { mode: 'monopulse', weave: 4000 } },
      { id: 'lowsnr', label: 'Monopulse, weak echo: thermal noise', controls: ['snrD'], set: { mode: 'monopulse', snrD: -12 } },
      { id: 'mloop', label: 'Monopulse, loop closed', controls: ['loop', 'gainD'], set: { mode: 'monopulse', loop: true, fluct: 0.8 } },
    ] },
  ],
  controls: [
    { title: 'Mode', show: (s) => s.case !== 'ranging', items: [
      { id: 'mode', label: 'Scan', type: 'segmented', options: [['circular', 'Circular'], ['sector', 'Sector'], ['raster', 'Bars']], show: (s) => s.case === 'scanraid' },
      { id: 'mode', label: 'Comparison', type: 'segmented', options: [['seqlobe', 'Two lobes in turn'], ['conscan', 'Conical'], ['monopulse', 'Monopulse']], show: (s) => s.case === 'angleraid' },
    ] },
    { title: 'Antenna', show: (s) => s.mode === 'circular' || s.mode === 'sector', items: [
      { id: 'rot', label: 'Rotation', unit: 'rpm', k: 60 / (2 * Math.PI), min: 12 * deg, max: 360 * deg, step: 3 * deg, show: (s) => s.mode === 'circular' },
      { id: 'rate', label: 'Scan rate', unit: '°/s', k: 1 / deg, min: 10 * deg, max: 200 * deg, step: deg, show: (s) => s.mode === 'sector' },
      { id: 'az0', label: 'Sector centre', unit: '°', k: 1 / deg, min: -180 * deg, max: 180 * deg, step: deg, show: (s) => s.mode === 'sector' },
      { id: 'half', label: 'Sector half-width', unit: '°', k: 1 / deg, min: 5 * deg, max: 90 * deg, step: deg, show: (s) => s.mode === 'sector' },
      { id: 'bwF', label: 'Azimuth beam width', unit: '°', k: 1 / deg, min: 0.5 * deg, max: 6 * deg, step: 0.1 * deg, hint: 'θ ≈ λ/D: at 10 cm wavelength, 1.5° needs a 4 m antenna' },
      { id: 'fan', label: 'Fan beam height', unit: '°', k: 1 / deg, min: 5 * deg, max: 40 * deg, step: deg },
      { id: 'elFan', label: 'Fan beam tilt', unit: '°', k: 1 / deg, min: 0, max: 20 * deg, step: 0.5 * deg },
    ] },
    { title: 'Antenna', show: (s) => s.mode === 'raster', items: [
      { id: 'rate', label: 'Scan rate', unit: '°/s', k: 1 / deg, min: 20 * deg, max: 200 * deg, step: deg },
      { id: 'half', label: 'Scan half-width', unit: '°', k: 1 / deg, min: 10 * deg, max: 70 * deg, step: deg },
      { id: 'bars', label: 'Bars', unit: '', min: 1, max: 8, step: 1 },
      { id: 'dEl', label: 'Bar spacing', unit: '°', k: 1 / deg, min: 1 * deg, max: 6 * deg, step: 0.1 * deg },
      { id: 'el0', label: 'Lowest bar', unit: '°', k: 1 / deg, min: -10 * deg, max: 5 * deg, step: 0.5 * deg },
      { id: 'bwP', label: 'Pencil beam width', unit: '°', k: 1 / deg, min: 1.5 * deg, max: 8 * deg, step: 0.1 * deg },
    ] },
    { title: 'Fire-control radar', show: (s) => s.mode === 'ranging', items: [
      { id: 'tau', label: 'Pulse width τ', unit: 'µs', k: 1e6, min: 0.1e-6, max: 20e-6, log: true },
      { id: 'prfB', label: 'PRF', unit: 'Hz', min: 500, max: 20000, step: 50 },
      { id: 'snrB', label: 'SNR of 1 m² at 100 km, one pulse', unit: 'dB', min: -15, max: 20, step: 0.5 },
      { id: 'bwB', label: 'Pencil beam width', unit: '°', k: 1 / deg, min: 1 * deg, max: 6 * deg, step: 0.1 * deg },
      { id: 'trail', label: 'Wingman in trail', unit: 'm', min: 0, max: 2000, step: 10, hint: 'How far behind F1 its wingman flies' },
      { type: 'readout', label: 'Range cell cτ/2', value: (s) => `${(299792458 * s.tau / 2).toPrecision(3)} m` },
    ] },
    { title: 'Angle tracker', show: (s) => ['seqlobe', 'conscan', 'monopulse'].includes(s.mode), items: [
      { id: 'sq', label: 'Squint (lobe offset)', unit: '°', k: 1 / deg, min: 0.1 * deg, max: 2 * deg, step: 0.05 * deg },
      { id: 'bwD', label: 'Beam width', unit: '°', k: 1 / deg, min: 1 * deg, max: 6 * deg, step: 0.1 * deg },
      { id: 'snrD', label: 'SNR of 1 m² at 100 km, one pulse', unit: 'dB', min: -20, max: 20, step: 0.5 },
      { id: 'fluct', label: 'Echo fluctuation', unit: '', min: 0, max: 1, step: 0.05, hint: 'How much the echo strength changes from one dwell to the next (scintillation)' },
      { id: 'weave', label: 'F1 jink, across the line of sight', unit: 'm', min: 0, max: 6000, step: 50 },
      { id: 'wper', label: 'Jink period', unit: 's', min: 2, max: 20, step: 0.5 },
      { id: 'loop', label: 'Tracking loop steers the antenna', type: 'check' },
      { id: 'gainD', label: 'Loop gain', unit: '', min: 0.02, max: 1, step: 0.01, show: (s) => s.loop },
    ] },
    { title: 'Waveform', show: (s) => s.mode === 'circular' || s.mode === 'sector' || s.mode === 'raster', items: [
      { id: 'prf', label: 'PRF', unit: 'Hz', min: 200, max: 4000, step: 50, show: (s) => s.mode !== 'raster' },
      { id: 'prfA', label: 'PRF', unit: 'Hz', min: 1000, max: 20000, step: 100, show: (s) => s.mode === 'raster' },
      { id: 'snr0', label: 'SNR of 1 m² at 100 km, one pulse', unit: 'dB', min: -25, max: 10, step: 0.5, show: (s) => s.mode !== 'raster' },
      { id: 'snrA', label: 'SNR of 1 m² at 100 km, one pulse', unit: 'dB', min: -40, max: 0, step: 0.5, show: (s) => s.mode === 'raster' },
    ] },
    { title: 'Target', show: (s) => ['circular', 'sector', 'raster'].includes(s.mode), items: [
      { id: 'hl', label: 'Follow', type: 'select', options: WORLD.map((T, i) => [i, `${T.short} · ${T.name}`]), hint: 'Highlighted in 3D, ringed on the scope, used by the other plots' },
    ] },
  ],
  display: [{ title: 'Show', fold: true, items: [
    { id: 'beam', label: 'Beam', type: 'check', color: COL.beam }, { id: 'waves', label: 'Pulses and echoes', type: 'check', color: COL.tx },
    { id: 'los', label: 'Line of sight', type: 'check' }, { id: 'angles', label: 'Azimuth and elevation', type: 'check', color: '--accent' },
    { id: 'rings', label: 'Range rings', type: 'check' }, { id: 'gates', label: 'Range gate', type: 'check', color: COL.gate }, { id: 'vel', label: 'Velocity vectors', type: 'check', color: COL.vel },
    { id: 'limits', label: 'Scan limits and bars', type: 'check', color: COL.beam }, { id: 'drop', label: 'Altitude lines', type: 'check' },
  ] }],
  plots: [{ id: 'scope', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'dwell', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'third', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'scan', label: 'scan' }, { id: 'dwell', label: 'dwell' }, 'sep', { id: 'tgt', label: 'target' }, { id: 'pd', label: 'detection' }, { id: 'look', label: 'last look' }, 'sep', { id: 'waves', label: 'waves' }],

  setup(ctx) {
    const { state } = ctx;
    ctx.stage.renderer.domElement.style.touchAction = 'none'; // orbit and pinch on touch screens
    const { kit, parts } = createKit(ctx);
    let mode = null;
    return {
      changed(id) { const m = MODES[state.mode]; if (id === '*' || id === 'mode' || !mode || mode.kind !== m) { kit.reset(); mode = m(ctx, kit); mode.kind = m; mode.changed(); } },
      update() { mode.update(); },
      theme() { for (const p of parts) p.theme(); },
    };
  },
};
