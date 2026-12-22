// Measuring a speed with a radar. One radar, one aircraft, seen from above: the wave sent, the echo squeezed
// by the approach, the beat between the two, and what the beat says. Then one difficulty per case: the ground
// (clutter and the notch), a pulsed radar that sees the beat once per pulse (folding), the speeds it cannot
// see at all (blind speeds), and last the whole raid in 3D (raid.js, scene shared with ../modes).
import * as THREE from 'three';
import { createChart } from '../../lib/viz/chart.js';
import { createCurve } from '../../lib/viz/curve.js';
import { createVector } from '../../lib/viz/vector.js';
import { createAircraft, createRadar } from '../../lib/viz/glyphs.js';
import { WORLD, dopplerSpectrum } from '../modes/model.js';
import { createKit, COL } from '../modes/scene.js';
import { raidMode, FOLLOW } from './raid.js';
import { LAM, radial, beat, speedOf, turnsPerPulse, reportedSpeed, speedLimit, blindStep, blocked, fold, C, T, K, EXAGGERATION, drawnSpeed, pathAt, crests, arrival } from './model.js';

const deg = Math.PI / 180, TAU = 2 * Math.PI, fmt = (v, d = 3) => String(Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(d))).replace('-', '−').replace(/(\d)(\d{3})$/, (m, a, b, i, w) => (w.includes('.') ? m : `${a}\u202f${b}`)), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
const kHz = (f) => `${fmt(f / 1e3)} kHz`, ms = (v) => `${fmt(Math.abs(v) < 0.05 ? 0 : v)} m/s`;
const RX = -5, YA = 1.75, X0 = 9.4;                                  // the radar on screen, the line of sight, the first distance
const LISTEN = 12, SPAN = 8, MS = K * 150 / T / 10e3 * 1e3;          // receiver charts: 8 s of screen time; MS: real ms per screen second
const TURN = 25, END = 33, SWEEP = 5;                                // the last step: the aircraft turns by itself, then the student has the slider
const TP = 1.5, PULSES = 12;                                         // pulsed cases: one pulse every 1.5 s of screen time
const GROUND = [[2.1, 0.1], [2.6, -0.12], [3.3, 0.07], [3.9, -0.09], [4.4, 0.13], [5, -0.03], [5.6, 0.1], [6.2, -0.12], [7.3, 0.08], [7.9, -0.08], [8.5, 0.04]]; // distance, bearing
const SPEC = { N: 128, T: 1 / 40e3 };
const seen = (s) => !(s.notch > 0 && Math.abs(radial(s.v, s.chi)) < s.notch);

export default {
  id: 'velocity', title: 'Velocity measurement', size: 6, plain: true, cam: 'top', duration: END,
  cameras: { top: { pos: [0, -0.01, 11.5] }, front: { pos: [0, -13, 3], target: [0, 4, 0.5] }, side: { pos: [16, 4, 3], target: [0, 4, 0.5] }, iso: { pos: [11, -7, 9], target: [0, 4, 0] } },
  defaults: {
    v: 150, chi: 0, prf: 12e3, notch: 15,
    wf: 'cw', aspect: 30 * deg, spd: 250, hlC: 0, prfC: 12000, Nc: 64, snrC: 0, cnr: 30, bwB: 2.5 * deg,
    beam: true, waves: true, los: true, angles: false, rings: true, vel: true, drop: true, curve: false,
  },
  cases: [
    { id: 'measure', label: 'Measure a speed', plots: [], idea: 'An approaching aircraft squeezes the echo; the beat between echo and transmitted wave gives its speed.',
      steps: [
        { at: 0, text: 'The radar sends a steady wave: 10 GHz, ten thousand million crests a second, 3 cm apart.' },
        { at: 5.5, text: (s) => (s.v > 0 ? `The aircraft flies towards the radar at ${s.v} m/s and meets each crest a little early: the echo comes back with its crests closer together.` : 'The aircraft is not moving: the echo comes back with the same spacing.') },
        { at: LISTEN, text: (s) => (s.v > 0 ? `The radar lays the echo over the wave it is sending. They drift in and out of step: that is the beat, ${fmt(beat(s.v) / 1e3)} thousand times a second.` : 'Echo and transmitted wave stay in step for ever: no beat.') },
        { at: 20, text: (s) => (s.v > 0 ? `One beat = the aircraft is half a wavelength closer, 1.5 cm. ${fmt(beat(s.v))} beats a second × 1.5 cm = ${s.v} m/s.` : 'No beat, no speed: 0 × 1.5 cm = 0 m/s.') },
        { at: TURN, loop: true, text: 'Turn the aircraft with the slider: only the part of its velocity along the line to the radar counts. Side-on, the radar measures zero.' },
      ],
      examples: [
        { id: 'oblique', label: 'At 60°: only half counts', controls: ['chi'], step: 4, set: { chi: 60 * deg } },
        { id: 'side', label: 'Side-on: zero', controls: ['chi'], step: 4, set: { chi: 90 * deg } },
        { id: 'away', label: 'Flying away: the echo is stretched', controls: ['chi'], step: 4, set: { chi: 180 * deg } },
      ] },
    { id: 'clutter', label: 'Clutter and the notch', plots: [], idea: 'The ground echoes a thousand times louder than the aircraft, but it does not move: a filter at zero speed removes it.',
      steps: [
        { at: 0, text: 'The beam also hits trees, houses and hills. Together their echo is 1000 times stronger than the aircraft’s.' },
        { at: 6, text: 'Sort the echoes by their beat, that is by speed: the ground stands still, so all of it lands at 0 m/s, away from the aircraft.' },
        { at: 12, text: (s) => `A filter throws away everything slower than ${fmt(s.notch)} m/s. This is the notch: the ground is gone, the aircraft stays.` },
        { at: 18, loop: true, text: 'The price: turn the aircraft side-on. Its speed along the line of sight falls to zero, and the notch removes it with the ground.' },
      ],
      examples: [
        { id: 'beaming', label: 'Side-on: lost with the ground', controls: ['chi', 'notch'], step: 3, set: { chi: 90 * deg } },
        { id: 'narrow', label: 'A 5 m/s notch: harder to hide', controls: ['chi', 'notch'], step: 3, set: { chi: 86 * deg, notch: 5 } },
        { id: 'open', label: 'No notch: the ground wins', controls: ['notch'], step: 3, set: { notch: 0 } },
      ] },
    { id: 'folding', label: 'Folding', plots: [], idea: 'A pulsed radar sees the beat only once per pulse, as under a strobe light: a fast target can seem slow, or backwards.',
      examples: [
        { id: 'slow', label: '60 m/s: read correctly', controls: ['v'], set: { v: 60 } },
        { id: 'honest', label: '40 kHz: more flashes, right again', controls: ['prf'], set: { prf: 40e3 } },
        { id: 'edge', label: '90 m/s: half a turn, which way?', controls: ['v'], set: { v: 90 } },
      ] },
    { id: 'blind', label: 'Blind speeds', plots: [], set: { prf: 10e3 }, idea: 'If the beat makes exactly one full turn between two pulses, a flying aircraft looks as still as the ground, and the notch removes it.',
      examples: [
        { id: 'second', label: '300 m/s: two full turns', controls: ['v'], set: { v: 300 } },
        { id: 'change', label: 'Change the PRF: it is back', controls: ['prf'], set: { prf: 12e3 } },
      ] },
    { id: 'raid', label: 'The whole raid', cam: 'iso', plots: (s) => (s.curve ? ['scope', 'dwell', 'third'] : ['scope', 'dwell']), idea: 'The same measurement in a crowded sky: whatever is in the beam shows up at its own speed along the line of sight, and the sea at zero.',
      examples: [
        { id: 'missile', label: 'The sea-skimmer: 19 kHz', controls: ['hlC'], set: { hlC: 1 } },
        { id: 'beam', label: 'F1 turns side-on: into the notch', controls: ['aspect', 'notch'], set: { aspect: 90 * deg } },
        { id: 'crossing', label: 'The patrol aircraft crosses', controls: ['hlC'], set: { hlC: 2 } },
        { id: 'honest', label: 'Pulsed, PRF 40 kHz: no folding', controls: ['prfC'], set: { wf: 'pd', hlC: 1, prfC: 40000 } },
        { id: 'blind', label: 'Pulsed, PRF 19.3 kHz: missile unseen', controls: ['prfC'], set: { wf: 'pd', hlC: 1, prfC: 19330 } },
        { id: 'coarse', label: 'Pulsed, 16 pulses: blurred speeds', controls: ['Nc'], set: { wf: 'pd', hlC: 1, Nc: 16 } },
      ] },
  ],
  controls: [
    { title: 'Aircraft', show: (s) => s.case !== 'raid', items: [
      { id: 'chi', label: 'Direction of flight (0 = at the radar)', unit: '°', k: 1 / deg, min: 0, max: Math.PI, step: deg, show: (s) => (s.case === 'measure' && s.step >= 4) || (s.case === 'clutter' && s.step >= 3) },
      { id: 'v', label: 'Speed', unit: 'm/s', min: 0, max: 400, step: 5, show: (s) => s.case === 'folding' || s.case === 'blind' },
      { id: 'v', label: 'Speed', unit: 'm/s', min: 0, max: 250, step: 5, show: (s) => s.case === 'measure' },
    ] },
    { title: 'Radar', show: (s) => s.case !== 'raid' && s.case !== 'measure', items: [
      { id: 'prf', label: 'Pulses per second (PRF)', unit: 'kHz', k: 1e-3, min: 5e3, max: 40e3, step: 500, show: (s) => s.case === 'folding' || s.case === 'blind' },
      { id: 'notch', label: 'Notch: ignore slower than', unit: 'm/s', min: 0, max: 60, step: 1, show: (s) => s.case === 'clutter' && s.step >= 2 },
    ] },
    { title: 'Raid', show: (s) => s.case === 'raid', items: [
      { id: 'hlC', label: 'Follow', type: 'select', options: FOLLOW.map((i, k) => [k, `${WORLD[i].short} · ${WORLD[i].name}`]) },
      { id: 'aspect', label: 'F1 direction (0 = at the radar)', unit: '°', k: 1 / deg, min: 0, max: Math.PI, step: deg, show: (s) => s.hlC === 0 },
      { id: 'wf', label: 'Radar sends', type: 'segmented', options: [['cw', 'A steady wave'], ['pd', 'Pulses']] },
      { id: 'prfC', label: 'PRF', unit: 'kHz', k: 1e-3, min: 2000, max: 50000, step: 10, show: (s) => s.wf === 'pd' },
    ] },
    { title: 'More radar settings', fold: true, show: (s) => s.case === 'raid', items: [
      { id: 'notch', label: 'Notch ±', unit: 'm/s', min: 0, max: 60, step: 1, hint: 'The clutter filter removes every return slower than this' },
      { id: 'Nc', label: 'Pulses per look', type: 'segmented', options: [[16, '16'], [32, '32'], [64, '64'], [128, '128']], show: (s) => s.wf === 'pd' },
      { id: 'spd', label: 'F1 speed', unit: 'm/s', min: 50, max: 400, step: 5, show: (s) => s.hlC === 0 },
      { id: 'snrC', label: 'SNR of 1 m² at 100 km, one sample', unit: 'dB', min: -20, max: 20, step: 0.5 },
      { id: 'cnr', label: 'Sea clutter (at the horizon)', unit: 'dB', min: 0, max: 60, step: 1 },
      { id: 'bwB', label: 'Pencil beam width', unit: '°', k: 1 / deg, min: 1 * deg, max: 6 * deg, step: 0.1 * deg },
      { type: 'readout', label: 'Read correctly up to', value: (s) => (s.wf === 'pd' ? `±${fmt(speedLimit(s.prfC))} m/s` : 'any speed') },
      { type: 'readout', label: 'Blind at multiples of', value: (s) => (s.wf === 'pd' ? `${fmt(blindStep(s.prfC))} m/s` : 'none') },
      { type: 'readout', label: 'Speed resolution', value: (s) => `${fmt(s.wf === 'pd' ? LAM * s.prfC / (2 * s.Nc) : 3.75)} m/s` },
    ] },
  ],
  display: [{ title: 'Show', items: [
    { id: 'beam', label: 'Beam', type: 'check', color: COL.beam }, { id: 'waves', label: 'Waves and echoes', type: 'check', color: COL.tx }, { id: 'los', label: 'Line of sight', type: 'check' },
    { id: 'angles', label: 'Azimuth and elevation', type: 'check', color: '--accent' }, { id: 'rings', label: 'Range rings', type: 'check' }, { id: 'vel', label: 'Velocity vectors', type: 'check', color: COL.vel }, { id: 'drop', label: 'Altitude lines', type: 'check' },
    { id: 'curve', label: 'Chart: closing speed against direction', type: 'check' },
  ].map((i) => ({ ...i, show: (s) => s.case === 'raid' })) }],
  plots: [{ id: 'scope', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'dwell', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'third', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: 'beat' }, { id: 'b', label: 'measured speed' }, { id: 'c', label: 'the radar' }, { id: 'scale', label: '' }],

  setup(ctx) {
    const { state, time, hud, stage } = ctx;
    const flat = new THREE.Group(); ctx.scene.add(flat);
    const curve = (o) => createCurve(stage, { ...o, parent: flat }), text = (cls = 'tick blk') => { const l = ctx.label('', cls); flat.add(l); return l; };
    const put = (l, x, y, t) => { l.visible = !!t; if (t) { l.element.textContent = t; l.position.set(x, y, 0.02); } };
    const out = curve({ max: 1600, width: 2, color: COL.tx }), back = curve({ max: 1600, width: 2, color: COL.echo }), sight = curve({ max: 2, width: 1.2, color: '--ink-dim', dashed: true });
    const dims = curve({ max: 60, width: 1.6, color: '--ink' }), trees = curve({ max: 120, width: 1.6, color: '--c-ref' }), ripples = curve({ max: 800, width: 1.2, color: '--c-ref' }), edge = curve({ max: 2, width: 1.2, color: COL.beam });
    const radar = createRadar(stage), plane = createAircraft(stage, COL.target, 2.4), lost = createAircraft(stage, '--c-ref', 1.6);
    const vel = createVector(flat, COL.vel, '', { radius: 0.03 }), vr = createVector(flat, '--accent', '', { radius: 0.045 });
    const L = { sent: text(), echo: text(), v: text(), vr: text(), d1: text(), d2: text(), ground: text(), dial1: text(), dial2: text(), verdict: text() }, beats = [0, 1, 2, 3, 4, 5, 6].map(() => text()), nums = Array.from({ length: 5 }, () => text());
    const sig = createChart(ctx, { box: [-4.7, -1.8, 9.6, 1.15], y: [-1.25, 1.25], yTicks: false, xTicks: false });
    const bt = createChart(ctx, { box: [-4.7, -3.75, 9.6, 1.15], y: [-1.25, 2.5], yTicks: false });
    const spec = createChart(ctx, { box: [-4.4, -3.3, 9.2, 2.6], x: [-300, 300], y: [-10, 60] });
    const line = createChart(ctx, { box: [-4.6, -3.75, 9.6, 0.75], x: [-400, 400], y: [0, 1], yTicks: false, grid: false, xTitle: 'speed (m/s)' });
    const ring = curve({ max: 300, width: 1.4, color: '--ink-dim' }), hand1 = curve({ max: 1, width: 3, color: '--ink' }), hand2 = curve({ max: 1, width: 3, color: '--accent' }), arc1 = curve({ max: 80, width: 5, color: '--c-ref' }), arc2 = curve({ max: 80, width: 5, color: '--accent' });
    const dots = curve({ max: 200, width: 3.4, color: COL.echo });
    const charts = [sig, bt, spec, line], curves = [out, back, sight, dims, trees, ripples, edge, ring, hand1, hand2, arc1, arc2, dots], labels = [...Object.values(L), ...beats, ...nums];
    // the raid is built the first time it is opened, in its own group
    const world = new THREE.Group(); ctx.scene.add(world); let raid = null, raidParts = [];
    const openRaid = () => { if (raid) return; const c = { ...ctx, scene: world, stage: Object.create(stage, { scene: { value: world } }) }, k = createKit(c); raidParts = k.parts; k.kit.reset(); raid = raidMode(ctx, k.kit); for (const x of raidParts) x.theme(); };

    let touched = false; // the student has taken the direction slider: stop turning the aircraft for them
    const arcs = (seg, cx, cy, r, a, da) => { const n = 14; for (let i = 0; i < n; i++) for (const u of [i / n, (i + 1) / n]) seg.push(cx + r * Math.cos(a + da * u), cy + r * Math.sin(a + da * u), 0.004); };
    const spread = (r) => Math.min(0.3, 1.1 / Math.max(r, 0.1));
    const circle = (seg, cx, cy, r, n = 48) => { for (let i = 0; i < n; i++) for (const u of [i, i + 1]) seg.push(cx + r * Math.cos(TAU * u / n), cy + r * Math.sin(TAU * u / n), 0.004); };
    const dimension = (seg, x0, x1, y) => { const h = 0.09; seg.push(x0, y, 0.01, x1, y, 0.01, x0, y - h, 0.01, x0, y + h, 0.01, x1, y - h, 0.01, x1, y + h, 0.01); };

    // the aircraft's track on screen: it closes at the exaggerated speed; when it turns, the same point is passed with a new heading
    function track(chi, tm) {
      const u = drawnSpeed(state.v), x = X0 - u * tm;
      return { p: [Math.max(4, x), 0], v: [-drawnSpeed(state.v * Math.cos(chi)), C * K * state.v * Math.sin(chi) / 2], t0: tm };
    }
    function aircraft(P, chi, on = true) { const [x, y] = [RX + P[0], YA + P[1]], g = on ? plane : lost; plane.object.visible = lost.object.visible = false; g.set(x, y, Math.PI - chi, 0.42); return [x, y]; }
    // sent crests above the line of sight, echoes below it
    function waves(P, t, from = 0) {
      const w = crests(P, t, from), q = pathAt(P, t), base = Math.atan2(q[1], q[0]), so = [], sb = [];
      for (const r of w.out) if (r > 0.15) arcs(so, RX, YA, r, base + 0.02, spread(r));
      for (const b of w.back) if (b.r > 0.1) arcs(sb, RX + b.from[0], YA + b.from[1], b.r, Math.atan2(-b.from[1], -b.from[0]) + 0.02, spread(b.r));
      out.segments(so); back.segments(sb); return { ...w, q };
    }
    // velocity arrow, and the part along the line of sight once the aircraft can turn
    function arrows([x, y], chi, split) {
      const s = 1.5 / 150, l = Math.max(0, state.v * s), a = Math.PI - chi, rv = radial(state.v, chi), q = [x - RX, y - YA], los = Math.atan2(-q[1], -q[0]);
      vel.set([x, y, 0.03], [Math.cos(a), Math.sin(a), 0], l); put(L.v, x + (l + 0.35) * Math.cos(a), y + (l + 0.25) * Math.sin(a) + (chi < 0.3 || chi > 2.8 ? 0.28 : 0), l ? `${state.v} m/s` : 'at rest');
      const n = Math.abs(rv) * s; if (split) vr.set([x, y, 0.05], rv > 0 ? [Math.cos(los), Math.sin(los), 0] : [-Math.cos(los), -Math.sin(los), 0], n); else vr.group.visible = false;
      put(L.vr, x + Math.sign(rv) * Math.cos(los) * n / 2, y - 0.72, split && chi > 0.3 && chi < 2.8 ? `counts: ${fmt(Math.abs(rv))} m/s` : '');
    }

    function measure() {
      const st = state.step, last = st >= 4, t = time.t, chi = last ? state.chi : 0, tm = TURN + (END - TURN) / 2, P = track(chi, last ? tm : 0); if (!last) P.p[0] = X0;
      const w = waves(P, t), at = aircraft(w.q, chi), rv = radial(state.v, chi), fd = beat(state.v, chi);
      arrows(at, chi, last); radar.set(RX, YA, 0, 0.42); sight.object.visible = last; if (last) sight.segments([RX, YA, 0, ...at, 0]);
      put(L.sent, RX + 2.2, YA + 1.45, st < 1 || !w.back.length ? 'sent: a crest every 3 cm' : 'sent'); put(L.echo, RX + 2.2, YA - 1.4, w.back.length ? `echo: crests ${rv > 1 ? 'closer together' : rv < -1 ? 'further apart' : 'spaced as sent'}` : '');
      // paused: measure the two spacings
      const seg = [], X = (b) => b.from[0] - b.r; let d1 = '', d2 = '';
      if (!time.playing && st === 1 && w.back.length > 3) {
        const o = w.out.filter((r) => r > 3), b = w.back.filter((e) => X(e) > 2.4); if (o.length > 1) { const i = o.length - 2; dimension(seg, RX + o[i], RX + o[i + 1], YA + 1.22); d1 = '3 cm'; put(L.d1, RX + (o[i] + o[i + 1]) / 2, YA + 1.42, d1); }
        if (b.length > 1) { dimension(seg, RX + X(b[0]), RX + X(b[1]), YA - 1.22); d2 = state.v > 0 ? 'less than 3 cm' : '3 cm'; put(L.d2, RX + (X(b[0]) + X(b[1])) / 2 , YA - 1.42, d2); put(L.echo, 0, 0, ''); }
      }
      if (!d1) put(L.d1, 0, 0, ''); if (!d2) put(L.d2, 0, 0, ''); dims.segments(seg);
      // the receiver: the two waves at the antenna, and their beat
      const on = st >= 2; if (sigOn !== on) { sigOn = on; sig.show(on); bt.show(on); }
      if (on) {
        const f0 = 1 / T, g = K * rv / T, now = st === 2 ? t - LISTEN : SPAN, n = 700, xs = []; for (let i = 0; i <= n; i++) { const x = SPAN * i / n; if (x <= now) xs.push(x); } const tm1 = xs.map((x) => x * MS);
        const ph = last ? 0 : (LISTEN - arrival(P, 0)) * f0 * (1 + g * T); // the echo's phase when listening starts, as in the scene
        const beatPh = (x) => TAU * (g * x + ph);
        sig.range([0, SPAN * MS]); bt.range([0, SPAN * MS]); sig.titles('', 'at the antenna: wave sent (orange) and echo (blue)'); bt.titles('time (ms); in one beat there are really a million crests', 'high when they are in step, low when they are opposite: the beat (green)');
        sig.line('tx', tm1, xs.map((x) => Math.cos(TAU * f0 * x)), { color: COL.tx, width: 3.6 }); sig.line('rx', tm1, xs.map((x) => Math.cos(TAU * f0 * x + beatPh(x))), { color: COL.echo, width: 1.8 });
        bt.line('b', tm1, xs.map((x) => Math.cos(beatPh(x))), { color: COL.vel, width: 3 });
        // step 4: every beat is 1.5 cm of approach
        const seg2 = seg, f = Math.abs(g), k0 = f > 1e-6 ? Math.ceil((g > 0 ? ph : -ph) - 1e-9) : 0; let k = 0;
        if (st === 3 && f > 1e-6) for (; k < beats.length; k++) { const a = (k0 + k - (g > 0 ? ph : -ph)) / f, b = a + 1 / f; if (b > SPAN + 1e-6 || t < 20.3 + 0.7 * k) break; dimension(seg2, bt.mx(a * MS), bt.mx(b * MS), bt.my(1.4)); put(beats[k], bt.mx((a + b) / 2 * MS), bt.my(1.95), '1.5 cm'); }
        for (; k < beats.length; k++) put(beats[k], 0, 0, ''); dims.segments(seg2);
      } else for (const l of beats) l.visible = false;
      hud.show('a', on); hud.show('b', st >= 3); hud.show('c', false); hud.set('a', kHz(fd)); hud.set('b', `${fmt(fd)} × 1.5 cm = ${ms(speedOf(fd))}${last && rv > 1 && chi > 0.02 ? ` of ${state.v}` : ''}`, 'good');
      hud.set('scale', `Not to scale: the wave is slowed down and the squeeze is drawn ${fmt(EXAGGERATION / 1e3)} thousand times too big; really it is one part in ${state.v ? fmt(3e8 / (2 * state.v) / 1e6) : '∞'} million.`);
    }

    function clutter() {
      const st = state.step, last = st >= 3, t = time.t, chi = last ? state.chi : 0, notch = st >= 2 ? state.notch : 0, P = { p: [6.8, 0], v: [0, 0], t0: 0 }, vis = !last || seen(state);
      const w = waves(P, t), at = aircraft(w.q, chi, vis), rv = radial(state.v, chi); arrows(at, chi, last); radar.set(RX, YA, 0, 0.42); sight.object.visible = false;
      edge.segments([RX, YA, 0, RX + 9.4 * Math.cos(0.17), YA + 9.4 * Math.sin(0.17), 0, RX, YA, 0, RX + 9.4 * Math.cos(0.17), YA - 9.4 * Math.sin(0.17), 0]);
      const tr = [], rp = []; for (const [r, a] of GROUND) { const x = RX + r * Math.cos(a), y = YA + r * Math.sin(a) * 1.0; tr.push(x - 0.09, y - 0.07, 0.01, x, y + 0.11, 0.01, x, y + 0.11, 0.01, x + 0.09, y - 0.07, 0.01, x + 0.09, y - 0.07, 0.01, x - 0.09, y - 0.07, 0.01);
        const ph = ((t - r / C) % T + T) % T; if (t > r / C) arcs(rp, x, y, 0.12 + 0.55 * ph / T, Math.PI - 0.7, 1.4); }
      trees.segments(tr); ripples.segments(rp);
      put(L.ground, RX + 4.6, YA - 1.25, 'ground: 0 m/s'); put(L.sent, 0, 0, ''); put(L.echo, 0, 0, ''); put(L.verdict, at[0] + 1.15, at[1] - 0.3, last ? (state.notch === 0 ? 'drowned by the ground' : vis ? 'seen' : 'lost') : '');
      L.verdict.element.style.color = vis && state.notch > 0 ? 'var(--c-v)' : 'var(--c-north)';
      const on = st >= 1; if (specOn !== on) { specOn = on; spec.show(on); }
      if (on) {
        const S = dopplerSpectrum([{ f: beat(state.v, chi), A: 1, ph: 0 }], { ...SPEC, cnr: 30, spread: 1, seed: 11 + Math.floor(t * 2) }), xs = S.f.map(speedOf), ys = S.db.map((d, i) => Math.max(-10, Math.abs(xs[i]) < notch ? d - 60 : d));
        spec.titles('speed along the line of sight (m/s)', `echo (dB): what the radar hears, sorted by speed${notch ? '; red = the notch' : ''}`);
        spec.line('s', xs, ys, { color: COL.echo, width: 2 }); if (notch) spec.rect('n', -notch, notch, -10, 60, '--c-north', 0.3); else spec.hide('n');
        const y = Math.max(...ys.filter((_, i) => Math.abs(xs[i] - rv) < 8)); put(L.d1, spec.mx(rv), spec.my(Math.min(56, y + 6)), Math.abs(rv) > 25 ? 'aircraft' : ''); put(L.d2, spec.mx(0), spec.my(54) , notch ? '' : 'ground');
      } else { put(L.d1, 0, 0, ''); put(L.d2, 0, 0, ''); }
      hud.show('a', false); hud.show('b', on); hud.show('c', last); hud.set('b', ms(rv)); hud.set('c', state.notch === 0 ? 'the ground is stronger: it hides the aircraft ✗' : vis ? 'sees the aircraft ✓' : `sees nothing: slower than ${state.notch} m/s along the line of sight ✗`, vis && state.notch > 0 ? 'good' : 'bad');
      hud.set('scale', 'Not to scale: the wave is slowed down and its crests are really 3 cm apart.');
    }

    // pulsed: the phase of the beat as a clock hand, lit by one flash per pulse
    function pulsed() {
      const blind = state.case === 'blind', t = time.t, k = Math.floor(t / TP), u = t / TP - k, X = 6.8, turns = turnsPerPulse(state.v, state.prf), rep = reportedSpeed(state.v, state.prf), back1 = fold(turns, 1), gone = blind && blocked(state.v, state.prf, state.notch);
      const so = [], sb = [], r = 2 * X * u; for (const d of [0, 0.07, 0.14]) { if (r < X && r > d) arcs(so, RX, 2.35, r - d, -0.5 * spread(r), spread(r)); else if (r >= X && r - X > d) arcs(sb, RX + X, 2.35, r - X - d, Math.PI - 0.5 * spread(r - X), spread(r - X)); }
      out.segments(so); back.segments(sb); radar.set(RX, 2.35, 0, 0.42); plane.object.visible = lost.object.visible = false; (gone ? lost : plane).set(RX + X, 2.35, Math.PI, 0.42);
      const l = state.v * 0.008; vel.set([RX + X, 2.35, 0.03], [-1, 0, 0], l); put(L.v, RX + X - l / 2, 2.72, `${state.v} m/s`); vr.group.visible = false;
      const flash = Math.exp(-6 * u), c = [[-2.6, -0.55], [2.7, -0.55]], R = 1.0, rg = []; for (const [x, y] of c) { circle(rg, x, y, R); circle(rg, x, y, 0.05, 12); } ring.segments(rg);
      const A = (x) => Math.PI / 2 - TAU * x, tip = ([x, y], a, q) => [x + q * Math.cos(a), y + q * Math.sin(a), 0.01], hand = (o, h, a) => h.segments([o[0], o[1], 0.01, ...tip(o, a, 0.86 * R)]);
      const a1 = turns * (k + u), a2 = turns * k + back1 * u; hand(c[0], hand1, A(a1)); hand(c[1], hand2, A(a2));
      const sweep = (cv, o, from, d) => { const s = [], n = 60; for (let i = 0; i < n; i++) s.push(...tip(o, A(from + d * i / n), 0.6 * R), ...tip(o, A(from + d * (i + 1) / n), 0.6 * R)); cv.segments(s); };
      sweep(arc1, c[0], turns * k, Math.min(turns * u, 1)); sweep(arc2, c[1], turns * k, back1 * u);
      // what the flashes caught: the same positions on both clocks, numbered
      const ds = []; nums.forEach((lb, i) => { const j = k - i; if (j < 0) return put(lb, 0, 0, ''); const a = A(turns * j); for (const o of c) { const [x, y] = tip(o, a, R); circle(ds, x, y, 0.06 + (i ? 0 : 0.1 * flash), 14); } const same = Math.abs(back1) < 1e-6; const [x, y] = tip(c[1], a, R + 0.24); put(lb, x, y, same && i ? '' : `${j + 1}`); }); dots.segments(ds);
      hand1.object.material.linewidth = 3 + 3 * flash;
      put(L.dial1, c[0][0], c[0][1] + 1.58, `the beat, really: ${fmt(turns)} turn${turns === 1 ? '' : 's'} per pulse`); put(L.dial2, c[1][0], c[1][1] + 1.58, 'what the flashes show');
      put(L.d1, 0.05, -0.4, u < 0.25 ? 'flash!' : ''); put(L.d2, c[1][0], c[1][1] - 1.42, blind ? (gone ? 'the hand never moves: same as the ground' : 'the hand moves: it is a target') : `the shortest way round: ${fmt(back1)} turn`);
      const lim = speedLimit(state.prf); line.range(blind ? [0, 400] : [-400, 400]);
      if (blind) { const st = blindStep(state.prf), n = 9; for (let i = 0; i < n; i++) { const m = i * st; if (m - state.notch < 400) line.rect(`r${i}`, Math.max(0, m - state.notch), Math.min(400, m + state.notch), 0, 1, '--c-north', 0.45); else line.hide(`r${i}`); } line.hide('g'); line.hide('rep'); line.titles('speed (m/s)', `red = invisible, every ${fmt(st)} m/s; the aircraft (gold)`); }
      else { line.rect('g', -Math.min(400, lim), Math.min(400, lim), 0, 1, '--c-v', 0.3); line.line('rep', [rep, rep], [0, 1], { color: COL.echo, width: 5 }); line.titles('speed (m/s)', `read correctly only inside the green band, ±${fmt(lim)} m/s: true (gold), reported (blue)`); }
      line.line('true', [state.v, state.v], [0, 1], { color: COL.target, width: 5 });
      const okv = Math.abs(rep - state.v) < 0.5;
      hud.show('a', true); hud.show('b', !blind); hud.show('c', blind); hud.set('a', `${kHz(beat(state.v))}, ${fmt(state.prf / 1e3)} thousand looks a second`); hud.set('b', `${ms(rep)}${okv ? ' ✓' : `, really ${state.v} m/s ✗`}`, okv ? 'good' : 'bad');
      hud.set('c', gone ? (state.v < state.notch ? 'too slow: removed with the ground ✗' : 'removed with the ground ✗') : 'sees the aircraft ✓', gone ? 'bad' : 'good');
      hud.set('scale', `Slowed down: the real pulses are ${fmt(1e6 / state.prf)} µs apart.`);
    }

    let sigOn = null, specOn = null;
    const isRaid = () => state.case === 'raid';
    return {
      changed(id) {
        if (id === 'chi') touched = true;
        if (id !== '*') { if (isRaid()) raid.changed(); return; }
        touched = !!state.example || state.chi !== 0; sigOn = specOn = null;
        for (const c of charts) c.show(false); for (const l of labels) l.visible = false; for (const c of curves) c.segments([]); for (const a of [radar, plane, lost]) a.object.visible = false; vel.group.visible = vr.group.visible = false;
        const c = state.case, r = isRaid(); flat.visible = !r; world.visible = r; stage.setOrtho(!r); stage.controls.enableRotate = r; ctx.legend.set({});
        for (const k of ['a', 'b', 'c']) hud.show(k, true);
        if (r) { openRaid(); raid.changed(); return; }
        if (c === 'folding' || c === 'blind') line.show(true);
        ctx.setClock(c === 'measure' ? END : c === 'clutter' ? 26 : TP * PULSES);
      },
      update() {
        const c = state.case; if (c === 'raid') return raid.update();
        // the first time through the last step the aircraft turns side-on by itself
        const t0 = c === 'measure' ? TURN : 18; if (!touched && (c === 'measure' || c === 'clutter')) { const chi = time.t < t0 ? 0 : Math.round(90 * smooth((time.t - t0) / SWEEP)) * deg; if (chi !== state.chi) { state.chi = chi; ctx.panelSync(); } if (time.t >= t0 + SWEEP) touched = true; }
        if (c === 'measure') measure(); else if (c === 'clutter') clutter(); else pulsed();
      },
      theme() { for (const x of [...charts, ...curves, radar, plane, lost, vel, vr, ...raidParts]) x.theme(); },
    };
  },
};
