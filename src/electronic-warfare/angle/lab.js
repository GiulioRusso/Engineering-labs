// Which way is the target? One beam cannot tell left from right; two beams side by side can. Then the two
// ways of using them: one after the other (a flickering echo fools the radar) or both at once (monopulse).
import * as THREE from 'three';
import { beamGain, lobes } from '../beams/model.js';
import { createAir, CAMS, COL, RX, FLOOR, clamp, fmt, samples } from '../kit/air.js';
import { track, target } from './model.js';

const deg = Math.PI / 180, X = 8, LEN = 8.6, D = 12;                      // angles are drawn X times too big
const LEFT = '--c-B', RIGHT = '--c-F';

export default {
  id: 'angle', title: 'Angle', size: 6, plain: true, cam: 'high', cameras: { ...CAMS, high: { pos: [0, -8, 8.6], target: [0, 0, -0.5] } }, duration: D,
  defaults: { one: false, conical: false, amp: 2, sq: 1.5, bw: 4, gain: 0.4, fluct: 0.5 },
  cases: [
    { id: 'lobing', label: 'Two beams', set: { fluct: 0 }, idea: 'Two beams side by side: equal echoes mean straight ahead, a stronger one says which way to turn.', examples: [
      { id: 'one', label: 'One beam: left or right?', controls: ['one'], set: { one: true, gain: 0 } },
      { id: 'tight', label: 'Beams almost on top of each other', controls: ['sq'], set: { sq: 0.5 } },
      { id: 'agile', label: 'A target that swerves hard', controls: ['amp', 'gain'], set: { amp: 3.6 } },
      { id: 'lazy', label: 'A lazy antenna lags behind', controls: ['gain'], set: { gain: 0.06 } },
    ] },
    { id: 'sequential', label: 'One after the other', idea: 'One beam that jumps left and right: if the echo flickers between two jumps, the radar takes the flicker for a turn.', examples: [
      { id: 'steady', label: 'A steady echo: it works', controls: ['fluct'], set: { fluct: 0 } },
      { id: 'cone', label: 'Conical scan: the beam circles', controls: ['fluct'], set: { conical: true } },
    ] },
    { id: 'monopulse', label: 'Both at once', idea: 'Monopulse listens in both beams at the same instant: a flicker changes both by the same factor, and the comparison does not move.', examples: [
      { id: 'wild', label: 'An echo that flickers wildly', controls: ['fluct'], set: { fluct: 0.9 } },
    ] },
  ],
  controls: [
    { title: 'Aircraft', items: [
      { id: 'amp', label: 'Swerves by', unit: '°', min: 0, max: 4, step: 0.1 }, { id: 'fluct', label: 'Echo flickers', unit: '', min: 0, max: 1, step: 0.05, show: (s) => s.case !== 'lobing' },
    ] },
    { title: 'Radar', items: [
      { id: 'one', label: 'Use a single beam', type: 'check', show: (s) => s.case === 'lobing' }, { id: 'sq', label: 'Beams apart from the axis by', unit: '°', min: 0.3, max: 3, step: 0.1, show: (s) => !s.one },
      { id: 'bw', label: 'Beam width', unit: '°', min: 2, max: 8, step: 0.1 }, { id: 'gain', label: 'How fast the antenna corrects', unit: '', min: 0, max: 1, step: 0.02 },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: 'echo' }, { id: 'b', label: 'so the target is' }, { id: 'scale', label: '' }],

  setup(ctx) {
    const { state, time, hud, plots } = ctx, air = createAir(ctx), radar = air.radar(), jet = air.jet(), ghost = air.jet({ color: COL.bad }), axis = air.curve({ max: 1, width: 1.6, color: '--ink', dashed: true }), bars = air.bars({ n: 2, depth: 0.6 });
    // a beam: its pattern turned around its own axis, so it looks like a balloon
    const lobe = (color) => { const g = air.group(), m = new THREE.Mesh(new THREE.BufferGeometry(), air.mat(color, 0.24)), edge = air.curve({ parent: g, max: 160, width: 1.6, color }); m.userData.noFit = true; m.material.side = THREE.FrontSide; g.position.set(RX, 0, 0); g.add(m); let last = 0;
      return { g, m, edge, shape(bw) { if (bw === last) return; last = bw; const p = samples(0, 1, 50).map((u) => { const a = 2.1 * bw * u, r = LEN * Math.sqrt(beamGain(a, bw)); return [r * Math.cos(a * X * deg), r * Math.sin(a * X * deg)]; }).filter(([, y], i) => y >= 0 || !i); p.push([0, 0]); m.geometry.dispose(); m.geometry = new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(Math.max(0, y), x)), 40).rotateZ(-Math.PI / 2); edge.set([...p.flatMap(([x, y]) => [x, y, 0]), ...[...p].reverse().flatMap(([x, y]) => [x, -y, 0])]); }, light(o) { m.material.opacity = 0.05 + 0.24 * o; edge.material.transparent = true; edge.material.opacity = 0.3 + 0.7 * o; } }; };
    const A = lobe(LEFT), B = lobe(RIGHT); let key = '', H = [];
    return {
      changed(id) { if (id === '*') { air.clear(); jet.hide(); ghost.hide(); } ctx.setClock(D); },
      update() {
        const s = state, seq = s.case === 'sequential', one = s.case === 'lobing' && s.one, k2 = `${s.case}|${s.amp}|${s.sq}|${s.bw}|${s.gain}|${s.fluct}`, dt = seq ? 0.25 : 0.1;
        if (k2 !== key) { key = k2; H = track({ mode: seq ? 'turn' : 'both', amp: s.amp, sq: s.sq, bw: s.bw, gain: s.gain, fluct: s.case === 'lobing' ? 0 : s.fluct, D, dt }); }
        const t = time.t, i = clamp(Math.floor(t / dt), 0, H.length - 1), h = H[i], g = H[Math.min(H.length - 1, i + 1)], u = clamp(t / dt - i), b = one ? 0 : h.b + (g.b - h.b) * u, th = target(t, s.amp), y = (a) => LEN * 1.12 * Math.sin(a * X * deg), x = (a) => RX + LEN * 1.12 * Math.cos(a * X * deg);
        // + angles are drawn to the left as seen from the radar (up the screen)
        radar.set(RX, 0, b * X * deg); jet.set(x(th), y(th), { heading: Math.PI + 0.5 * Math.cos(2 * Math.PI * t / 6), bank: 0.5 * Math.sin(2 * Math.PI * t / 6) }); jet.glow(s.case === 'lobing' ? 0 : clamp(h.g - 0.6, 0, 1)); axis.segments([RX, 0, 0, x(b), y(b), 0]);
        A.shape(s.bw); B.shape(s.bw); const ph = Math.PI * i + Math.PI * u, tilt = s.conical && seq;
        if (one) { A.g.rotation.set(0, 0, 0); A.light(1); } else if (tilt) { A.g.rotation.set(0, -s.sq * X * deg * Math.sin(ph), (b - s.sq * Math.cos(ph)) * X * deg, 'ZYX'); A.light(1); } else { A.g.rotation.set(0, 0, (b - s.sq) * X * deg); B.g.rotation.set(0, 0, (b + s.sq) * X * deg); A.light(seq ? (h.left ? 1 : 0) : 1); B.light(seq ? (h.left ? 0 : 1) : 1); } B.g.visible = !one && !tilt;
        const L = lobes(th, 0, 0, s.bw), a = one ? L.A : h.A, c = h.B, up = (v) => 1.7 * v ** 2; bars.set(0, -3.4, -2.6, 0.55, up(c), ctx.cssVar(RIGHT)); bars.set(1, -2.6, -2.6, 0.55, up(a), ctx.cssVar(LEFT)); if (one) bars.set(0, -3.4, -2.6, 0.001, 0, ctx.cssVar(RIGHT)); bars.done();
        air.say('a', one ? 'echo' : 'right beam', -2.45, -3.3, FLOOR, LEFT); air.say('b', one ? '' : 'left beam', -3.75, -3.3, FLOOR, RIGHT); air.say('ax', one ? '' : 'antenna axis', x(b) - 2.2, y(b) * 0.74, 0.15);
        const mir = one && Math.abs(th) > 0.25; if (mir) { ghost.set(x(-th), y(-th), { alpha: 0.4 }); air.say('g', 'or here?', x(-th), y(-th) - 0.6, 0.2, COL.bad); } else { ghost.hide(); air.say('g', ''); }
        const as = samples(-2 * s.bw, 2 * s.bw, 200); // response of the comparison
        const off = th - b; if (one) plots.a.draw({ xlim: [-6, 6], ylim: [0, 1.1], series: [{ x: as, y: as.map((q) => lobes(q, 0, 0, s.bw).A ** 2), color: LEFT, width: 2.4, label: 'echo in one beam vs target off the axis (°): the same on both sides' }], markers: [{ x: th, y: L.A ** 2, color: COL.target, r: 6 }, { x: -th, y: L.A ** 2, color: COL.bad, r: 6, ring: true }] });
        else plots.a.draw({ xlim: [-6, 6], ylim: [-1.1, 1.1], series: [{ x: as, y: as.map((q) => lobes(q, 0, s.sq, s.bw).A ** 2), color: LEFT, width: 1.6, label: 'right beam vs target off the axis (°, + left)' }, { x: as, y: as.map((q) => lobes(q, 0, s.sq, s.bw).B ** 2), color: RIGHT, width: 1.6, label: 'left beam' }, { x: as, y: as.map((q) => lobes(q, 0, s.sq, s.bw).err), color: COL.vel, width: 2.6, label: 'difference ÷ sum' }], markers: [{ x: off, y: h.err, color: COL.target, r: 6 }] });
        const past = H.slice(0, i + 1), m = 1.4 * Math.max(2, s.amp); plots.b.draw({ xlim: [0, D], ylim: [-m, m], cursor: t, series: [...(one ? [] : [{ x: past.map((p) => p.t), y: past.map((p) => p.meas), color: COL.vel, width: 1.6, label: 'measured' }, { x: past.map((p) => p.t), y: past.map((p) => p.b), color: '--ink', width: 1.8, dash: [5, 3], label: 'antenna' }]), { x: samples(0, D, 200), y: samples(0, D, 200).map((q) => target(q, s.amp)), color: COL.target, width: 2.2, label: 'true direction (°) vs time (s)' }] });
        const e = Math.sqrt(past.reduce((q, p) => q + (p.meas - p.th) ** 2, 0) / past.length), side = one ? '' : Math.abs(h.err) < 0.06 ? 'straight ahead' : h.err > 0 ? 'to the left' : 'to the right';
        hud.set('a', one ? `${fmt(100 * L.A ** 2, 2)} % of the maximum` : `right ${fmt(100 * a ** 2, 2)}, left ${fmt(100 * c ** 2, 2)}: difference ÷ sum = ${fmt(h.err, 2)}`); hud.set('b', one ? `${fmt(Math.abs(th), 2)}° away from the axis, on one side or the other ✗` : `${side}, at ${h.meas.toFixed(1)}° (true ${h.th.toFixed(1)}°); typical error ${e.toFixed(2)}°`, one || e > 0.35 ? 'bad' : 'good');
        hud.set('scale', `Angles are drawn ${X} times too big.${seq ? ' The beam really jumps many times a second.' : ''}`);
      },
      theme() { air.theme(); },
    };
  },
};
