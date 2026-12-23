// Pointing a beam at a receiver: a narrow beam reaches farther, because its gain is power taken from all the
// other directions, but the receiver leaves it sooner. An aircraft flies through the beam; the link lives only
// while enough power arrives.
import * as THREE from 'three';
import { gain0, beamGain, friis } from '../beams/model.js';
import { createAir, CAMS, COL, RX, FLOOR, clamp, fmt, samples } from '../kit/air.js';

const deg = Math.PI / 180, X = 5, FAR = 8.4, D = 12;                    // angles are drawn X times too big

export default {
  id: 'pointing', title: 'Pointing a beam', size: 6, plain: true, cam: 'high', cameras: { ...CAMS, high: { pos: [0, -8, 8.6], target: [0, 0, -0.5] } }, duration: D,
  defaults: { bw: 4, Pt: 10, Rk: 50, sens: -68, aim: 0 },
  cases: [{ id: 'pointing', label: 'Pointing a beam', plots: ['a', 'b'], idea: 'A narrow beam is stronger, because it takes power away from every other direction. But the receiver must stay inside it.', examples: [
    { id: 'narrow', label: 'Narrow beam: stronger, shorter', controls: ['bw'], set: { bw: 2 } },
    { id: 'miss', label: 'Aimed 4° off: −12 dB', controls: ['aim'], set: { aim: 4 } },
    { id: 'far', label: 'Twice as far: −6 dB', controls: ['Rk'], set: { Rk: 100 } },
  ] }],
  controls: [
    { title: 'Antenna', items: [{ id: 'bw', label: 'Beam width', unit: '°', min: 1.5, max: 12, step: 0.1 }, { id: 'aim', label: 'Pointing error', unit: '°', min: -8, max: 8, step: 0.1 }] },
    { title: 'More settings', fold: true, items: [{ id: 'Rk', label: 'Distance', unit: 'km', min: 5, max: 200, step: 1 }, { id: 'Pt', label: 'Transmit power', unit: 'W', min: 0.1, max: 100, log: true }, { id: 'sens', label: 'Power needed by the receiver', unit: 'dBm', min: -110, max: -40, step: 1 }] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: 'beam' }, { id: 'b', label: 'link' }, { id: 'scale', label: '' }],

  setup(ctx) {
    const { state, time, hud, plots } = ctx, air = createAir(ctx), radar = air.radar(), jet = air.jet(), beam = air.lobe(COL.beam, { len: 1, X }), aim = air.curve({ max: 1, width: 1.4, color: '--ink-dim', dashed: true }), ray = [air.curve({ max: 1, width: 3, color: COL.vel }), air.curve({ max: 1, width: 2, color: COL.bad, dashed: true })], track = [air.curve({ max: 80, width: 3, color: COL.vel }), air.curve({ max: 80, width: 1.6, color: '--ink-dim', dashed: true })], bar = air.bars({ n: 1, depth: 0.5 }), need = air.box({ color: COL.bad, opacity: 0.35 });
    const SPAN = 12, at = (t) => SPAN * (1 - 2 * t / D), xy = (a) => [RX + FAR * Math.cos(a * X * deg), FAR * Math.sin(a * X * deg)];   // direction of the aircraft (°) through one pass
    const power = (a) => 10 * Math.log10(friis(state.Pt, gain0(state.bw) * beamGain(a - state.aim, state.bw), 10, 0.03, state.Rk * 1e3) * 1e3);
    return {
      update() {
        const s = state, t = time.t, th = at(t), [x, y] = xy(th), P = power(th), ok = P >= s.sens, G = 10 * Math.log10(gain0(s.bw)), loss = -10 * Math.log10(beamGain(th - s.aim, s.bw)), len = Math.min(10.5, FAR * (4 / s.bw) ** 0.35);
        radar.set(RX, 0, s.aim * X * deg); beam.shape(s.bw); beam.g.scale.setScalar(len); beam.g.rotation.z = s.aim * X * deg; beam.light(1); jet.set(x, y, { heading: -Math.PI / 2 + th * X * deg }); jet.glow(ok ? 0.5 : 0);
        aim.segments([RX, 0, 0, ...xy(s.aim), 0]); ray[0].segments(ok ? [RX, 0, 0.02, x, y, 0.02] : []); ray[1].segments(ok ? [] : [RX, 0, 0.02, x, y, 0.02]);
        const seg = [[], []]; for (let i = 0; i < 80; i++) { const a = SPAN * (1 - i / 40), b = SPAN * (1 - (i + 1) / 40); seg[power((a + b) / 2) >= s.sens ? 0 : 1].push(...xy(a), 0, ...xy(b), 0); } track.forEach((c, i) => c.segments(seg[i]));
        const h = (p) => 0.022 * clamp(p + 100, 0, 110); bar.set(0, -2.4, -2.9, 0.5, h(P), ctx.cssVar(ok ? COL.vel : COL.bad)); bar.done(); need.set(-2.85, -1.95, -3.25, -2.55, FLOOR + h(s.sens), FLOOR + h(s.sens) + 0.015);
        air.say('p', 'power received', -2.4, -3.6, FLOOR); air.say('n', 'needed', -1.3, -2.9, FLOOR + h(s.sens), COL.bad); air.say('j', ok ? 'connected' : 'link lost', x + 1.1, y + 0.2, 0.3, ok ? COL.vel : COL.bad); if (Math.abs(s.aim) > 0.2) air.say('m', `aimed ${fmt(Math.abs(s.aim))}° off`, ...xy(s.aim), 0.3); else air.say('m', '');
        const ts = samples(0, D, 240), lo = s.sens - 40; plots.a.draw({ xlim: [0, D], ylim: [lo, Math.max(s.sens + 15, power(s.aim) + 6)], cursor: t, series: [{ x: ts, y: ts.map((q) => Math.max(lo, power(at(q)))), color: COL.beam, width: 2.4, label: 'power received (dBm) vs time (s)' }, { x: [0, D], y: [s.sens, s.sens], color: COL.bad, dash: [5, 4], label: 'needed' }] });
        const bs = samples(1.5, 12, 120); plots.b.draw({ xlim: [1.5, 12], cursor: s.bw, series: [{ x: bs, y: bs.map((b) => 10 * Math.log10(gain0(b))), color: COL.beam, width: 2.4, label: 'gain at the centre (dBi) vs beam width (°)' }] });
        const half = Math.sqrt(Math.max(0, (power(s.aim) - s.sens) / 10 * Math.LN10 / 2.773)) * s.bw;
        hud.set('a', `${fmt(s.bw)}° wide: ${fmt(gain0(s.bw), 2)} times stronger than no antenna (${fmt(G)} dBi)`); hud.set('b', `aircraft ${fmt(Math.abs(th - s.aim), 2)}° off the centre: ${loss < 0.05 ? 'full power' : `−${fmt(loss, 2)} dB`}, ${ok ? 'still connected ✓' : 'lost ✗'}`, ok ? 'good' : 'bad');
        hud.set('scale', `${half ? `Connected within ${fmt(half, 2)}° of the centre.` : 'Never enough power, even at the centre.'} Angles are drawn ${X} times too big; a stronger beam is drawn longer.`);
      },
      theme() { air.theme(); },
    };
  },
};
