// Measuring a speed with a radar. One radar, one aircraft: the wave sent and the echo squeezed by the approach
// (drawn by lib/viz/wavefield.js), with the beat between the two running live below. Then one difficulty per
// case: the ground (clutter and the notch), a pulsed radar that sees the beat once per pulse (folding), the
// speeds it cannot see at all (blind speeds), and last the whole raid (raid.js, scene shared with ../modes).
import * as THREE from 'three';
import { createCurve } from '../../lib/viz/curve.js';
import { createVector } from '../../lib/viz/vector.js';
import { createWaveField } from '../../lib/viz/wavefield.js';
import { createJet, createRadarSet, createScenery, createGround } from '../../lib/viz/models.js';
import { WORLD, dopplerSpectrum } from '../modes/model.js';
import { createKit, COL } from '../modes/scene.js';
import { raidMode, FOLLOW } from './raid.js';
import { LAM, radial, beat, speedOf, turnsPerPulse, reportedSpeed, speedLimit, blindStep, blocked, fold, C, T, K, EXAGGERATION, drawnSpeed, pathAt, echoSent } from './model.js';

const deg = Math.PI / 180, TAU = 2 * Math.PI, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
const fmt = (v, d = 3) => String(Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(d))).replace('-', '−').replace(/(\d)(\d{3})$/, (m, a, b, i, w) => (w.includes('.') ? m : `${a}\u202f${b}`));
const kHz = (f) => `${fmt(f / 1e3)} kHz`, ms = (v) => `${fmt(Math.abs(v) < 0.05 ? 0 : v)} m/s`;
const RX = -5, XM = 6.6, FLOOR = -1.15;                              // the radar; distance of the aircraft half way through; height of the ground
const D = 12, WIN = 6, MS = K * 150 / T / 10e3 * 1e3;                // one pass of the aircraft (s); receiver charts: 6 s of it; real ms per screen second
const TP = 1.5, PULSES = 12, XP = 9;                                 // pulsed cases: one pulse every 1.5 s of screen time, out to the aircraft and back
const GROUND = [[1.9, -0.45, 'tree', 0.9], [2.4, 0.3, 'house', 0.9], [3.2, -0.7, 'house', 1], [3.7, 0.5, 'tree', 1.1], [4.3, -0.25, 'tree', 0.9], [5.1, 0.9, 'house', 1.1], [5.5, -0.95, 'tree', 1.2], [6.4, 0.25, 'tree', 1], [7.4, -0.6, 'house', 1.1], [8, 1.1, 'tree', 1.2], [8.8, 0.1, 'tree', 1]].map(([r, y, k, s]) => [RX + r, y, k, s]);
const BEAM = 0.2, SPEC = { N: 128, T: 1 / 40e3 };

export default {
  id: 'velocity', title: 'Velocity measurement', size: 6, plain: true, cam: 'near', duration: D,
  cameras: { near: { pos: [0, -9.5, 7.2], target: [0, 0, -0.2] }, dials: { pos: [0, -9.5, 6], target: [0, 0, -1.2] }, top: { pos: [0, -0.01, 11.5] }, front: { pos: [0, -13, 3], target: [0, 4, 0.5] }, side: { pos: [16, 4, 3], target: [0, 4, 0.5] }, iso: { pos: [11, -7, 9], target: [0, 4, 0] } },
  defaults: {
    v: 150, chi: 0, prf: 12e3, notch: 15,
    wf: 'cw', aspect: 30 * deg, spd: 250, hlC: 0, prfC: 12000, Nc: 64, snrC: 0, cnr: 30, bwB: 2.5 * deg,
    beam: true, waves: true, los: true, angles: false, rings: true, vel: true, drop: true, curve: false,
  },
  cases: [
    { id: 'measure', label: 'Measure a speed', plots: ['scope', 'dwell'], idea: 'An approaching aircraft squeezes the echo; the beat between echo and transmitted wave gives its speed.',
      examples: [
        { id: 'oblique', label: 'At 60°: only half counts', controls: ['chi'], set: { chi: 60 * deg } },
        { id: 'side', label: 'Side-on: zero', controls: ['chi'], set: { chi: 90 * deg } },
        { id: 'away', label: 'Flying away: the echo is stretched', controls: ['chi'], set: { chi: 180 * deg } },
      ] },
    { id: 'clutter', label: 'Clutter and the notch', plots: ['scope'], idea: 'The ground echoes a thousand times louder than the aircraft, but it does not move: a filter at zero speed removes it.',
      examples: [
        { id: 'beaming', label: 'Side-on: lost with the ground', controls: ['chi', 'notch'], set: { chi: 90 * deg } },
        { id: 'narrow', label: 'A 5 m/s notch: harder to hide', controls: ['chi', 'notch'], set: { chi: 86 * deg, notch: 5 } },
        { id: 'open', label: 'No notch: the ground wins', controls: ['notch'], set: { notch: 0 } },
      ] },
    { id: 'folding', label: 'Folding', cam: 'dials', plots: ['scope'], idea: 'A pulsed radar sees the beat only once per pulse, as under a strobe light: a fast target can seem slow, or backwards.',
      examples: [
        { id: 'slow', label: '60 m/s: read correctly', controls: ['v'], set: { v: 60 } },
        { id: 'honest', label: '40 kHz: more flashes, right again', controls: ['prf'], set: { prf: 40e3 } },
        { id: 'edge', label: '90 m/s: half a turn, which way?', controls: ['v'], set: { v: 90 } },
      ] },
    { id: 'blind', label: 'Blind speeds', cam: 'dials', plots: ['scope'], set: { prf: 10e3 }, idea: 'If the beat makes exactly one full turn between two pulses, a flying aircraft looks as still as the ground, and the notch removes it.',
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
      { id: 'chi', label: 'Direction of flight (0 = at the radar)', unit: '°', k: 1 / deg, min: 0, max: Math.PI, step: deg, show: (s) => s.case === 'measure' || s.case === 'clutter' },
      { id: 'v', label: 'Speed', unit: 'm/s', min: 0, max: 400, step: 5, show: (s) => s.case === 'folding' || s.case === 'blind' },
      { id: 'v', label: 'Speed', unit: 'm/s', min: 0, max: 250, step: 5, show: (s) => s.case === 'measure' },
    ] },
    { title: 'Radar', show: (s) => s.case !== 'raid' && s.case !== 'measure', items: [
      { id: 'prf', label: 'Pulses per second (PRF)', unit: 'kHz', k: 1e-3, min: 5e3, max: 40e3, step: 500, show: (s) => s.case === 'folding' || s.case === 'blind' },
      { id: 'notch', label: 'Notch: ignore slower than', unit: 'm/s', min: 0, max: 60, step: 1, show: (s) => s.case === 'clutter' },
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
    const { state, time, hud, stage, plots } = ctx;
    const flat = new THREE.Group(); ctx.scene.add(flat);
    const curve = (o) => createCurve(stage, { parent: flat, ...o }), text = (to = flat) => { const l = ctx.label('', 'tick blk'); to.add(l); return l; };
    const put = (l, x, y, t, z = 0.02) => { l.visible = !!t; if (t) { if (l.element.textContent !== t) l.element.textContent = t; l.position.set(x, y, z); } };
    const ground = createGround(flat, { z: FLOOR, center: [0, 0.5] }), wave = createWaveField(flat, { from: [RX, 0], size: [13, 6], center: [0.6, 0], width: 1.9, colors: [COL.tx, COL.echo] });
    const radar = createRadarSet(flat), jet = createJet(flat, COL.target), under = ground.shadow(), base = ground.shadow();
    const sight = curve({ max: 2, width: 1.2, color: '--ink-dim', dashed: true }), across = curve({ max: 2, width: 1.4, color: '--c-ref', dashed: true }), drop = curve({ max: 1, width: 1, color: '--ink-dim', dashed: true });
    const vel = createVector(flat, COL.vel, '', { radius: 0.035 }), vr = createVector(flat, '--accent', '', { radius: 0.05 });
    const L = { sent: text(), echo: text(), v: text(), vr: text(), ground: text() };
    // clutter: what stands on the ground, the beam that reaches it, a ring of echo from each
    const town = new THREE.Group(); flat.add(town); const scenery = createScenery(town, GROUND, FLOOR);
    const wedge = new THREE.Mesh(new THREE.CircleGeometry(10.4, 24, -BEAM, 2 * BEAM), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide })); wedge.position.set(RX, 0, -0.03); wedge.userData.noFit = true; town.add(wedge);
    const ringGeo = new THREE.RingGeometry(0.93, 1, 48), rings = GROUND.map(([x, y]) => { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.position.set(x, y, FLOOR + 0.02); m.userData.noFit = true; town.add(m); return m; });
    // the phase of the beat as two clock hands, on a board that always faces the viewer
    const board = new THREE.Group(); board.position.set(0, -2.6, -1.55); flat.add(board); const on = { parent: board }, R = 1.05, SEAT = [[-2.5, 0], [2.5, 0]];
    const face = SEAT.map(([x, y]) => { const m = new THREE.Mesh(new THREE.CircleGeometry(R, 64), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.94 })); m.position.set(x, y, 0); board.add(m); return m; });
    const rim = curve({ ...on, max: 260, width: 1.6, color: '--ink-dim' }), hand1 = curve({ ...on, max: 1, width: 4, color: '--ink' }), hand2 = curve({ ...on, max: 1, width: 4, color: '--accent' }), arc1 = curve({ ...on, max: 80, width: 6, color: '--c-ref' }), arc2 = curve({ ...on, max: 80, width: 6, color: '--accent' }), dots = curve({ ...on, max: 200, width: 4, color: COL.echo });
    const dial = [text(board), text(board), text(board)], nums = Array.from({ length: 5 }, () => text(board));
    const curves = [sight, across, drop, rim, hand1, hand2, arc1, arc2, dots], parts = [ground, wave, radar, jet, vel, vr, scenery, ...curves];
    // the raid is built the first time it is opened, in its own group
    const world = new THREE.Group(); ctx.scene.add(world); let raid = null, raidParts = [];
    const openRaid = () => { if (raid) return; const c = { ...ctx, scene: world, stage: Object.create(stage, { scene: { value: world } }) }, k = createKit(c); raidParts = k.parts; k.kit.reset(); raid = raidMode(ctx, k.kit); for (const x of raidParts) x.theme(); };

    let chi = 0, bank = 0, ghost = 1; // what is drawn eases towards the controls: the aircraft banks into its turn
    function steer(dt) {
      const to = state.chi, d = to - chi; if (!dt || Math.abs(d) < 0.003) { chi = to; bank += (0 - bank) * (dt ? 1 - Math.exp(-5 * dt) : 1); return; }
      const w = clamp(3 * d, -1.6, 1.6); chi += w * dt; bank += (clamp(-0.6 * w, -0.9, 0.9) - bank) * (1 - Math.exp(-6 * dt));
    }
    // the aircraft crosses the same point half way through every pass, closing at the exaggerated speed
    const track = () => ({ p: [XM, 0], v: [-drawnSpeed(state.v * Math.cos(chi)), C * K * state.v * Math.sin(chi) / 2], t0: D / 2 });
    const edges = (t) => smooth(t / 0.5) * smooth((D - t) / 0.5);
    function place(x, y, fade, seen = 1) {
      jet.set(x, y, 0, { heading: Math.atan2(-y, RX - x) - chi, bank: -bank, size: 0.72 }); jet.opacity(fade * seen); under(x, y, 0.62 * fade, 0.4 * fade, Math.PI - chi); base(RX, 0, 0.75, 0.6);
      drop.segments([x, y, -0.12, x, y, FLOOR]); radar.set(RX, 0, 0, Math.atan2(y, x - RX), 0.72);
    }
    // the velocity, and the part of it along the line of sight
    function arrows(x, y, split) {
      const s = 1.55 / 150, l = state.v * s, los = Math.atan2(-y, RX - x), a = los - chi, u = [Math.cos(los), Math.sin(los)], tip = [x + l * Math.cos(a), y + l * Math.sin(a)], rv = state.v * Math.cos(chi), n = l * (u[0] * Math.cos(a) + u[1] * Math.sin(a)), far = Math.abs(Math.sin(chi)) > 0.2;
      vel.set([x, y, 0.05], [Math.cos(a), Math.sin(a), 0], l); put(L.v, tip[0] + 0.3 * Math.cos(a), tip[1] + 0.3 * Math.sin(a) + 0.4, state.v ? `${state.v} m/s` : 'at rest', 0.3);
      vr.set([x, y, 0.09], [Math.sign(n) * u[0], Math.sign(n) * u[1], 0], split && far ? Math.abs(n) : 0); if (Math.abs(n) < 0.15) vr.group.visible = false; across.segments(split && far ? [...tip, 0.05, x + n * u[0], y + n * u[1], 0.05] : []);
      put(L.vr, x + (Math.abs(n) > 0.5 ? n * u[0] / 2 : 0.2), y - 0.95, split && far ? `counts: ${ms(Math.abs(rv))}` : ''); sight.segments([RX, 0, 0, x, y, 0]);
    }

    function measure() {
      const t = time.t, P = track(), q = pathAt(P, t), f = edges(t), rv = radial(state.v, chi), fd = beat(state.v, chi);
      wave.set({ t, P: q, V: P.v, C, T, echo: f }); place(RX + q[0], q[1], f); arrows(RX + q[0], q[1], true);
      put(L.sent, RX + 2.6, 2.05, 'sent: 3 cm between crests'); put(L.echo, RX + 2.6, -2.05, `echo: ${(3 * (1 - 2 * rv / 3e8)).toFixed(6)} cm`);
      // what the antenna hears, now at the right: both waves, and how well they agree
      // (kilometres away, moving sideways does not change the distance: only the closing speed enters)
      const S = { ...P, v: [P.v[0], 0] }, n = 420, x = [], tx = [], rx = [], b = []; for (let i = 0; i <= n; i++) { const w = -WIN * (1 - i / n), a = TAU * (t + w) / T, e = TAU * echoSent(S, t + w) / T; x.push(w * MS); tx.push(Math.cos(a)); rx.push(Math.cos(e)); b.push(Math.cos(e - a)); }
      const xlim = [-WIN * MS, 0.012], ylim = [-1.25, 1.25], dot = (ys, color) => ({ x: 0, y: ys[n], color, r: 4.5 });
      plots.scope.draw({ xlim, ylim, series: [{ x, y: tx, color: COL.tx, width: 2.6, label: 'wave sent vs time (ms), now at the right' }, { x, y: rx, color: COL.echo, width: 1.8, label: 'echo' }], markers: [dot(tx, COL.tx), dot(rx, COL.echo)] });
      plots.dwell.draw({ xlim, ylim, series: [{ x, y: b, color: COL.vel, width: 2.8, label: `beat: up when they agree${Math.abs(rv) > 1 ? '; one beat = 1.5 cm' : ''} vs time (ms), now at the right` }], markers: [dot(b, COL.vel)] });
      hud.set('a', kHz(fd)); hud.set('b', `${fmt(fd)} × 1.5 cm = ${ms(speedOf(fd))}${Math.abs(rv - state.v) > 0.5 ? ` of ${state.v}` : ''}`, 'good');
      hud.set('scale', `Not to scale: the wave is slowed down and the squeeze is drawn ${fmt(EXAGGERATION / 1e3)} thousand times too big. In one beat there are really a million crests.`);
    }

    // the noise changes smoothly from one look to the next
    const look = { k: null, a: null, b: null }, spectrum = (k, f) => dopplerSpectrum([{ f, A: 1, ph: 0 }], { ...SPEC, cnr: 30, spread: 1, seed: 11 + k });
    function clutter(dt) {
      const t = time.t, P = track(), q = pathAt(P, t), f = edges(t), rv = radial(state.v, chi), notch = state.notch, open = notch === 0, lost = !open && Math.abs(rv) < notch;
      ghost += ((lost || open ? 0.28 : 1) - ghost) * (dt ? 1 - Math.exp(-6 * dt) : 1);
      wave.set({ t, P: q, V: P.v, C, T, echo: f * ghost }); place(RX + q[0], q[1], f, ghost); arrows(RX + q[0], q[1], true); put(L.sent, 0, 0, ''); put(L.echo, 0, 0, '');
      GROUND.forEach(([x, y], i) => { const u = (((t - Math.hypot(x - RX, y) / C) / T) % 1 + 1) % 1, m = rings[i]; m.scale.setScalar(0.2 + 0.55 * u); m.material.opacity = 0.85 * (1 - u); scenery.glow(i, 0.5 * (1 - u) ** 3); });
      put(L.ground, RX + 4.6, -2, 'ground: 0 m/s', FLOOR);
      const k = Math.floor(3 * t), u = 3 * t - k, fd = beat(state.v, chi), key = `${k},${fd.toFixed(1)}`; if (look.k !== key) { look.k = key; look.a = spectrum(k, fd); look.b = spectrum(k + 1, fd); }
      const xs = look.a.f.map(speedOf), raw = xs.map((x, i) => Math.max(-10, look.a.db[i] * (1 - u) + look.b.db[i] * u)), ys = raw.map((y, i) => (Math.abs(xs[i]) < notch ? -10 : y)), peak = Math.max(...ys.filter((_, i) => Math.abs(xs[i] - rv) < 8));
      plots.scope.draw({ xlim: [-300, 300], ylim: [-10, 60], shade: notch ? [-notch, notch] : null, series: [...(notch ? [{ x: xs, y: raw, color: '--c-ref', width: 1.4, dash: [4, 3], label: 'before the filter: the ground at 0 vs speed along the line of sight (m/s)' }] : []), { x: xs, y: ys, color: COL.echo, width: 2.2, label: notch ? 'after it' : 'all echoes (dB): the ground at 0 vs speed along the line of sight (m/s)' }, ...(notch ? [-notch, notch].map((x, i) => ({ x: [x, x], y: [-10, 60], color: '--c-north', width: 1.6, label: i ? '' : 'the notch' })) : [])], markers: [{ x: rv, y: peak, color: lost || open ? '--c-north' : COL.target, r: 8, ring: true }] });
      hud.set('b', ms(rv)); hud.set('c', open ? 'the ground is stronger: it hides the aircraft ✗' : lost ? `sees nothing: slower than ${notch} m/s along the line of sight ✗` : 'sees the aircraft ✓', open || lost ? 'bad' : 'good');
      hud.set('scale', 'Not to scale: the wave is slowed down and its crests are really 3 cm apart.');
    }

    // pulsed: the phase of the beat as a clock hand, lit by one flash per pulse
    const tip = ([x, y], a, q) => [x + q * Math.cos(a), y + q * Math.sin(a), 0.02], A = (x) => Math.PI / 2 - TAU * x, circle = (seg, x, y, r, n = 48) => { for (let i = 0; i < n; i++) for (const j of [i, i + 1]) seg.push(x + r * Math.cos(TAU * j / n), y + r * Math.sin(TAU * j / n), 0.015); };
    const sweep = (cv, o, from, d) => { const s = [], n = 60; for (let i = 0; i < n; i++) s.push(...tip(o, A(from + d * i / n), 0.55 * R), ...tip(o, A(from + d * (i + 1) / n), 0.55 * R)); cv.segments(s); };
    function pulsed(dt) {
      const blind = state.case === 'blind', t = time.t, k = Math.floor(t / TP), u = t / TP - k, turns = turnsPerPulse(state.v, state.prf), rep = reportedSpeed(state.v, state.prf), step = fold(turns, 1), gone = blind && blocked(state.v, state.prf, state.notch), flash = Math.exp(-5 * u);
      ghost += ((gone ? 0.28 : 1) - ghost) * (dt ? 1 - Math.exp(-6 * dt) : 1); chi = 0; bank = 0;
      wave.set({ t, P: [XP, 0], C: 2 * XP / TP, T: TP, burst: 1.1 }); place(RX + XP, 0, 1, ghost); arrows(RX + XP, 0, false);
      board.quaternion.copy(stage.camera.quaternion);
      const rg = [], ds = []; for (const [x, y] of SEAT) { circle(rg, x, y, R, 64); circle(rg, x, y, 0.05, 12); } rim.segments(rg);
      const a1 = A(turns * (k + u)), a2 = A(turns * k + step * u); hand1.segments([...SEAT[0], 0.03, ...tip(SEAT[0], a1, 0.88 * R)]); hand2.segments([...SEAT[1], 0.03, ...tip(SEAT[1], a2, 0.88 * R)]);
      sweep(arc1, SEAT[0], turns * k, Math.min(turns * u, 1)); sweep(arc2, SEAT[1], turns * k, step * u);
      nums.forEach((l, i) => { const j = k - i; if (j < 0) return put(l, 0, 0, ''); const a = A(turns * j); for (const o of SEAT) { const [x, y] = tip(o, a, R); circle(ds, x, y, 0.05 + (i ? 0 : 0.1 * flash), 14); } const [x, y] = tip(SEAT[1], a, R + 0.24); put(l, x, y, Math.abs(step) < 1e-6 && i ? '' : `${j + 1}`); }); dots.segments(ds);
      face.forEach((m) => m.material.color.set(ctx.cssVar('--panel')).lerp(tint, 0.35 * flash));
      put(dial[0], SEAT[0][0], -R - 0.5, `the beat, really: ${fmt(turns)} turn${turns === 1 ? '' : 's'} per pulse`); put(dial[1], SEAT[1][0], -R - 0.5, blind ? (gone ? 'at each flash: never moves, like the ground' : 'at each flash: moves, so it is a target') : `at each flash: seems ${fmt(step)} turn`); dial[2].visible = false;
      const lim = speedLimit(state.prf), xs = Array.from({ length: 401 }, (_, i) => i), ys = xs.map((v) => reportedSpeed(v, state.prf)).map((y, i, a) => (i && Math.abs(y - a[i - 1]) > lim ? NaN : y)), ok = Math.abs(rep - state.v) < 0.5;
      if (blind) plots.scope.draw({ xlim: [0, 400], ylim: [0, 1.1 * Math.min(lim, 400)], series: [{ x: xs, y: xs.map((v) => Math.abs(reportedSpeed(v, state.prf))), color: COL.echo, width: 2.2, label: 'speed it seems to have (m/s) vs true speed (m/s)' }, { x: [0, 400], y: [state.notch, state.notch], color: '--c-north', dash: [6, 4], label: 'below this line: removed by the notch' }], markers: [{ x: state.v, y: Math.abs(rep), color: gone ? '--c-north' : COL.target, r: 6 }] });
      else plots.scope.draw({ xlim: [0, 400], ylim: [-1.1 * Math.min(lim, 400), 1.1 * Math.max(Math.min(lim, 400), 200)], series: [{ x: xs, y: ys, color: COL.echo, width: 2.2, label: 'speed reported (m/s) vs true speed (m/s)' }, { x: [0, 400], y: [0, 400], color: '--c-ref', dash: [6, 4], label: 'the truth' }], markers: [{ x: state.v, y: rep, color: ok ? COL.vel : '--c-north', r: 6 }] });
      hud.set('a', `${kHz(beat(state.v))}, ${fmt(state.prf / 1e3)} thousand looks a second`); hud.set('b', `${ms(rep)}${ok ? ' ✓' : `, really ${state.v} m/s ✗`}`, ok ? 'good' : 'bad');
      hud.set('c', gone ? 'removes it with the ground ✗' : 'sees the aircraft ✓', gone ? 'bad' : 'good'); hud.set('scale', `Slowed down: the real pulses are ${fmt(1e6 / state.prf)} µs apart.`);
    }

    const tint = new THREE.Color(), theme = () => { for (const x of [...parts, ...raidParts]) x.theme(); tint.set(ctx.cssVar(COL.echo)); wedge.material.color.set(ctx.cssVar(COL.beam)); for (const m of rings) m.material.color.set(ctx.cssVar(COL.echo)); };
    const isRaid = () => state.case === 'raid'; theme();
    return {
      changed(id) {
        if (id !== '*') { if (isRaid()) raid.changed(); return; }
        const c = state.case, r = isRaid(), p = c === 'folding' || c === 'blind'; flat.visible = !r; world.visible = r; town.visible = c === 'clutter'; board.visible = p; chi = state.chi; bank = 0; ghost = 1; look.k = null;
        for (const l of [...Object.values(L), ...dial, ...nums]) l.visible = false; for (const l of [sight, across, drop]) l.segments([]); vel.group.visible = vr.group.visible = false; ctx.legend.set({});
        hud.show('a', c !== 'clutter'); hud.show('b', c !== 'blind'); hud.show('c', c !== 'measure' && c !== 'folding');
        if (r) { openRaid(); raid.changed(); return; }
        ctx.setClock(p ? TP * PULSES : D);
      },
      update(dt = 0) {
        const c = state.case; if (c === 'raid') return raid.update();
        if (c === 'measure') { steer(dt); measure(); } else if (c === 'clutter') { steer(dt); clutter(dt); } else pulsed(dt);
      },
      theme,
    };
  },
};
