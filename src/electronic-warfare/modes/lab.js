// Radar modes, in 3D, on one engagement: a frigate at the origin, a raid from the north (two strike fighters,
// a low-level attacker, a sea-skimming anti-ship missile), a patrol aircraft crossing, a friendly fighter
// on combat air patrol. Each case is one mode; the shared kit (scene.js) draws the world, the mode file
// draws its beam, waves, overlays and plots from the same clock.
import { at, WORLD, SHIP, CAP } from './model.js';
import { createPlatform, createBeam, createWaves, createAngles, createRings, createLines, createHalo, createVelocity, createSea, createGate, COL } from './scene.js';
import { scanMode } from './scan.js';
import { rangeMode } from './ranging.js';
import { velocityMode, FOLLOW_C } from './velocity.js';
import { angleMode } from './angle.js';

const deg = Math.PI / 180;
const MODES = { circular: scanMode, sector: scanMode, raster: scanMode, ranging: rangeMode, cw: velocityMode, pd: velocityMode, seqlobe: angleMode, conscan: angleMode, monopulse: angleMode };
const heading = (v) => Math.atan2(v[0], v[1]);

export default {
  id: 'modes', title: 'Radar modes', size: 6, plain: true, cam: 'iso',
  cameras: {
    front: { pos: [0, -13, 3], target: [0, 4, 0.5] }, side: { pos: [16, 4, 3], target: [0, 4, 0.5] },
    top: { pos: [0, 3.99, 19], target: [0, 4, 0] }, iso: { pos: [11, -7, 9], target: [0, 4, 0] },
    cap: { pos: [2, -5, 7.5], target: [0, 6.5, 0.5] }, fc: { pos: [5, -4.5, 5], target: [-1.6, 4.4, 0.3] },
  },
  defaults: {
    rot: 90 * deg, rate: 60 * deg, bwF: 1.5 * deg, fan: 25 * deg, elFan: 10 * deg, prf: 1000, snr0: -6, tau: 1e-6,
    az0: -20 * deg, half: 30 * deg,
    bwP: 3.5 * deg, prfA: 8000, snrA: -20, bars: 4, dEl: 3 * deg, el0: -3 * deg,
    prfB: 1000, trail: 300, snrB: 10, bwB: 2.5 * deg,
    aspect: 30 * deg, spd: 250, hlC: 0, prfC: 12000, Nc: 64, snrC: 0, cnr: 30, notch: 15,
    sq: 0.6 * deg, bwD: 2.5 * deg, snrD: 10, fluct: 0, weave: 1500, wper: 8, loop: false, gainD: 0.3,
    hl: 0,
    beam: true, waves: true, gates: true, los: true, angles: true, rings: true, vel: true, limits: true, drop: true,
  },
  cases: [
    { id: 'circular', label: 'Circular scan', set: {}, examples: [
      { id: 'slow', label: '5 rpm: more pulses, late news', controls: ['rot'], set: { rot: 30 * deg } },
      { id: 'fast', label: '30 rpm: fresh but thin', controls: ['rot'], set: { rot: 180 * deg } },
      { id: 'skimmer', label: 'The sea-skimmer pops up at 34 km', controls: ['hl', 'snr0'], set: { hl: 4 } },
      { id: 'lowprf', label: 'Lower PRF: fewer hits per dwell', controls: ['prf'], set: { prf: 300 } },
    ] },
    { id: 'sector', label: 'Sector scan', set: { half: 30 * deg }, examples: [
      { id: 'narrow', label: 'Narrow sector: faster revisit', controls: ['half'], set: { half: 15 * deg } },
      { id: 'blind', label: 'The patrol aircraft is never looked at', controls: ['az0', 'half'], set: { hl: 3 } },
      { id: 'missile', label: 'Sector on the missile axis', controls: ['az0', 'rate'], set: { az0: -35 * deg, half: 10 * deg, hl: 4 } },
    ] },
    { id: 'raster', label: 'Raster (bars)', cam: 'cap', set: { half: 60 * deg, rate: 60 * deg }, examples: [
      { id: 'onebar', label: 'One bar: quick, but flat', controls: ['bars', 'el0'], set: { bars: 1, el0: 0 } },
      { id: 'six', label: 'Six bars: covered, slow frame', controls: ['bars'], set: { bars: 6 } },
      { id: 'lookdown', label: 'Look down for the low flyer', controls: ['el0', 'hl'], set: { el0: -8 * deg, hl: 2 } },
    ] },
    { id: 'ranging', label: 'Pulsed ranging', cam: 'fc', set: {}, examples: [
      { id: 'pair', label: 'Wingman 100 m behind: one blob', controls: ['trail', 'tau'], set: { trail: 100 } },
      { id: 'short', label: '0.2 µs pulse splits the pair', controls: ['trail', 'tau'], set: { trail: 100, tau: 0.2e-6 } },
      { id: 'long', label: '10 µs pulse: strong but 1.5 km long', controls: ['tau', 'snrB'], set: { tau: 10e-6, snrB: -5 } },
      { id: 'folded', label: 'PRF 12 kHz: F1 reported 7 pulses late', controls: ['prfB'], set: { prfB: 12000 } },
    ] },
    { id: 'cw', label: 'CW Doppler', set: {}, examples: [
      { id: 'hot', label: 'Nose-on: full closing speed', controls: ['aspect'], set: { aspect: 0 } },
      { id: 'beam', label: 'F1 turns to beam: zero Doppler', controls: ['aspect', 'notch'], set: { aspect: 90 * deg } },
      { id: 'cold', label: 'Tail-on: opening, negative', controls: ['aspect'], set: { aspect: 180 * deg } },
      { id: 'missile', label: 'The sea-skimmer: 19 kHz', controls: ['hlC'], set: { hlC: 1 } },
      { id: 'crossing', label: 'The patrol aircraft crosses', controls: ['hlC'], set: { hlC: 2 } },
    ] },
    { id: 'pd', label: 'Pulse-Doppler', set: { hlC: 1 }, examples: [
      { id: 'honest', label: 'PRF 40 kHz: no folding', controls: ['prfC'], set: { prfC: 40000 } },
      { id: 'blind', label: 'PRF 19.3 kHz: the missile is blind', controls: ['prfC'], set: { prfC: 19330 } },
      { id: 'coarse', label: '16 pulses: coarse velocity', controls: ['Nc'], set: { Nc: 16 } },
      { id: 'beamPd', label: 'F1 beaming', controls: ['aspect', 'notch'], set: { hlC: 0, aspect: 88 * deg } },
    ] },
    { id: 'seqlobe', label: 'Sequential lobing', cam: 'fc', set: {}, examples: [
      { id: 'scint', label: 'A fluctuating echo: noisy angles', controls: ['fluct'], set: { fluct: 0.8 } },
      { id: 'wide', label: 'Wider squint: steeper, weaker', controls: ['sq'], set: { sq: 1.2 * deg } },
      { id: 'loop', label: 'Close the loop: the antenna follows', controls: ['loop', 'gainD'], set: { loop: true } },
    ] },
    { id: 'conscan', label: 'Conical scan', cam: 'fc', set: {}, examples: [
      { id: 'scint', label: 'A fluctuating echo: noisy angles', controls: ['fluct'], set: { fluct: 0.8 } },
      { id: 'loop', label: 'Close the loop', controls: ['loop', 'gainD'], set: { loop: true } },
    ] },
    { id: 'monopulse', label: 'Monopulse', cam: 'fc', set: {}, examples: [
      { id: 'scint', label: 'Same fluctuation: still clean', controls: ['fluct'], set: { fluct: 0.8 } },
      { id: 'escape', label: 'A hard jink: out of the linear zone', controls: ['weave'], set: { weave: 4000 } },
      { id: 'lowsnr', label: 'Weak echo: thermal noise', controls: ['snrD'], set: { snrD: -12 } },
      { id: 'loop', label: 'Close the loop', controls: ['loop', 'gainD'], set: { loop: true, fluct: 0.8 } },
    ] },
  ],
  controls: [
    { title: 'Antenna', show: (s) => s.case === 'circular' || s.case === 'sector', items: [
      { id: 'rot', label: 'Rotation', unit: 'rpm', k: 60 / (2 * Math.PI), min: 12 * deg, max: 360 * deg, step: 3 * deg, show: (s) => s.case === 'circular' },
      { id: 'rate', label: 'Scan rate', unit: '°/s', k: 1 / deg, min: 10 * deg, max: 200 * deg, step: deg, show: (s) => s.case === 'sector' },
      { id: 'az0', label: 'Sector centre', unit: '°', k: 1 / deg, min: -180 * deg, max: 180 * deg, step: deg, show: (s) => s.case === 'sector' },
      { id: 'half', label: 'Sector half-width', unit: '°', k: 1 / deg, min: 5 * deg, max: 90 * deg, step: deg, show: (s) => s.case === 'sector' },
      { id: 'bwF', label: 'Azimuth beam width', unit: '°', k: 1 / deg, min: 0.5 * deg, max: 6 * deg, step: 0.1 * deg, hint: 'θ ≈ λ/D: at 10 cm wavelength, 1.5° needs a 4 m antenna' },
      { id: 'fan', label: 'Fan beam height', unit: '°', k: 1 / deg, min: 5 * deg, max: 40 * deg, step: deg },
      { id: 'elFan', label: 'Fan beam tilt', unit: '°', k: 1 / deg, min: 0, max: 20 * deg, step: 0.5 * deg },
    ] },
    { title: 'Antenna', show: (s) => s.case === 'raster', items: [
      { id: 'rate', label: 'Scan rate', unit: '°/s', k: 1 / deg, min: 20 * deg, max: 200 * deg, step: deg },
      { id: 'half', label: 'Scan half-width', unit: '°', k: 1 / deg, min: 10 * deg, max: 70 * deg, step: deg },
      { id: 'bars', label: 'Bars', unit: '', min: 1, max: 8, step: 1 },
      { id: 'dEl', label: 'Bar spacing', unit: '°', k: 1 / deg, min: 1 * deg, max: 6 * deg, step: 0.1 * deg },
      { id: 'el0', label: 'Lowest bar', unit: '°', k: 1 / deg, min: -10 * deg, max: 5 * deg, step: 0.5 * deg },
      { id: 'bwP', label: 'Pencil beam width', unit: '°', k: 1 / deg, min: 1.5 * deg, max: 8 * deg, step: 0.1 * deg },
    ] },
    { title: 'Fire-control radar', show: (s) => s.case === 'ranging', items: [
      { id: 'tau', label: 'Pulse width τ', unit: 'µs', k: 1e6, min: 0.1e-6, max: 20e-6, log: true },
      { id: 'prfB', label: 'PRF', unit: 'Hz', min: 500, max: 20000, step: 50 },
      { id: 'snrB', label: 'SNR of 1 m² at 100 km, one pulse', unit: 'dB', min: -15, max: 20, step: 0.5 },
      { id: 'bwB', label: 'Pencil beam width', unit: '°', k: 1 / deg, min: 1 * deg, max: 6 * deg, step: 0.1 * deg },
      { id: 'trail', label: 'Wingman in trail', unit: 'm', min: 0, max: 2000, step: 10, hint: 'How far behind F1 its wingman flies' },
      { type: 'readout', label: 'Range cell cτ/2', value: (s) => `${(299792458 * s.tau / 2).toPrecision(3)} m` },
    ] },
    { title: 'Angle tracker', show: (s) => ['seqlobe', 'conscan', 'monopulse'].includes(s.case), items: [
      { id: 'sq', label: 'Squint (lobe offset)', unit: '°', k: 1 / deg, min: 0.1 * deg, max: 2 * deg, step: 0.05 * deg },
      { id: 'bwD', label: 'Beam width', unit: '°', k: 1 / deg, min: 1 * deg, max: 6 * deg, step: 0.1 * deg },
      { id: 'snrD', label: 'SNR of 1 m² at 100 km, one pulse', unit: 'dB', min: -20, max: 20, step: 0.5 },
      { id: 'fluct', label: 'Echo fluctuation', unit: '', min: 0, max: 1, step: 0.05, hint: 'How much the echo strength changes from one dwell to the next (scintillation)' },
      { id: 'weave', label: 'F1 jink, across the line of sight', unit: 'm', min: 0, max: 6000, step: 50 },
      { id: 'wper', label: 'Jink period', unit: 's', min: 2, max: 20, step: 0.5 },
      { id: 'loop', label: 'Tracking loop steers the antenna', type: 'check' },
      { id: 'gainD', label: 'Loop gain', unit: '', min: 0.02, max: 1, step: 0.01, show: (s) => s.loop },
    ] },
    { title: 'Doppler radar', show: (s) => s.case === 'cw' || s.case === 'pd', items: [
      { id: 'prfC', label: 'PRF', unit: 'kHz', k: 1e-3, min: 2000, max: 50000, step: 10, show: (s) => s.case === 'pd' },
      { id: 'Nc', label: 'Pulses per look', type: 'segmented', options: [[16, '16'], [32, '32'], [64, '64'], [128, '128']], show: (s) => s.case === 'pd' },
      { id: 'snrC', label: 'SNR of 1 m² at 100 km, one sample', unit: 'dB', min: -20, max: 20, step: 0.5 },
      { id: 'cnr', label: 'Sea clutter (at the horizon)', unit: 'dB', min: 0, max: 60, step: 1 },
      { id: 'notch', label: 'Clutter notch ±', unit: 'm/s', min: 0, max: 60, step: 1, hint: 'The clutter filter removes every return slower than this' },
      { id: 'bwB', label: 'Pencil beam width', unit: '°', k: 1 / deg, min: 1 * deg, max: 6 * deg, step: 0.1 * deg },
    ] },
    { title: 'Target', show: (s) => s.case === 'cw' || s.case === 'pd', items: [
      { id: 'hlC', label: 'Follow', type: 'select', options: FOLLOW_C.map((i, k) => [k, `${WORLD[i].short} · ${WORLD[i].name}`]) },
      { id: 'aspect', label: 'F1 aspect (0 = nose-on)', unit: '°', k: 1 / deg, min: 0, max: Math.PI, step: deg, show: (s) => s.hlC === 0 },
      { id: 'spd', label: 'F1 speed', unit: 'm/s', min: 50, max: 400, step: 5, show: (s) => s.hlC === 0 },
    ] },
    { title: 'Waveform', show: (s) => s.case === 'circular' || s.case === 'sector' || s.case === 'raster', items: [
      { id: 'prf', label: 'PRF', unit: 'Hz', min: 200, max: 4000, step: 50, show: (s) => s.case !== 'raster' },
      { id: 'prfA', label: 'PRF', unit: 'Hz', min: 1000, max: 20000, step: 100, show: (s) => s.case === 'raster' },
      { id: 'snr0', label: 'SNR of 1 m² at 100 km, one pulse', unit: 'dB', min: -25, max: 10, step: 0.5, show: (s) => s.case !== 'raster' },
      { id: 'snrA', label: 'SNR of 1 m² at 100 km, one pulse', unit: 'dB', min: -40, max: 0, step: 0.5, show: (s) => s.case === 'raster' },
    ] },
    { title: 'Target', show: (s) => ['circular', 'sector', 'raster'].includes(s.case), items: [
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
    const sea = createSea(ctx), ship = createPlatform(ctx, 'ship', COL.own), cap = createPlatform(ctx, 'fighter', COL.own);
    const tg = WORLD.map((T) => createPlatform(ctx, T.kind, COL.target)), vel = WORLD.map(() => createVelocity(ctx)), capVel = createVelocity(ctx);
    const kit = {
      ship, cap, tg, sea, beam: createBeam(ctx), waves: createWaves(ctx), angles: createAngles(ctx), rings: createRings(ctx),
      limits: createLines(ctx, COL.beam), halo: createHalo(ctx), gate: createGate(ctx), wing: createPlatform(ctx, 'fighter', COL.target), vr: createVelocity(ctx, '--accent'), vt: createVelocity(ctx, '--c-ref'),
      lobes: [0, 1, 2, 3].map(() => createBeam(ctx, '--c-y')), axis: createLines(ctx, '--ink'), meas: createLines(ctx, '--accent', { dashed: false, width: 2.2 }),
      // mode-specific objects start hidden; each mode shows what it uses
      reset() { kit.gate.hide(); kit.wing.hide(); kit.limits.hide(); kit.vr.hide(); kit.vt.hide(); for (const l of kit.lobes) l.hide(); kit.axis.hide(); kit.meas.hide(); },
      // every platform where it is at time t, with its velocity arrow
      place(t, over = {}) {
        ship.set(at(SHIP, t), 0); cap.set(at(CAP, t), heading(CAP.v), { dropLine: state.drop });
        WORLD.forEach((W, i) => { const T = over[i] || W, p = at(T, t); tg[i].set(p, heading(T.v), { dropLine: state.drop }); if (state.vel) vel[i].set(p, T.v); else vel[i].hide(); });
        if (state.vel) capVel.set(at(CAP, t), CAP.v); else capVel.hide();
      },
    };
    const parts = [sea, ship, cap, ...tg, ...vel, capVel, kit.beam, kit.waves, kit.angles, kit.rings, kit.limits, kit.halo, kit.gate, kit.wing, kit.vr, kit.vt, ...kit.lobes, kit.axis, kit.meas];
    let mode = null;
    return {
      changed(id) { const m = MODES[state.case]; if (id === '*' || !mode || mode.kind !== m) { kit.reset(); mode = m(ctx, kit); mode.kind = m; mode.changed(); } },
      update() { mode.update(); },
      theme() { for (const p of parts) p.theme(); },
    };
  },
};
