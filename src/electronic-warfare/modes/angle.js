// Mode D, angle: the frigate's fire-control radar holds F1 while F1 jinks (weaves in azimuth and height).
// Three ways to measure how far off boresight it is: sequential lobing (four squinted dwells in turn), conical
// scan (the beam circles the boresight) and monopulse (four horns at once: Σ and Δ from the same pulse).
// 3D: the lobes, the boresight, the true and the measured directions. Plots: Δ/Σ against angle, measured
// against true off-boresight angle in time, and the angle plane seen along the boresight.
import { C0, at, los, wrap, pulseRadii, echoDistances, snr1, lobePair, errorSlope, measureAngle, volt, SHIP, WORLD } from './model.js';
import { COL } from './scene.js';

const km = 1e3, deg = Math.PI / 180, fmt = (v, d = 3) => (Number.isFinite(v) ? String(Number(v.toPrecision(d))) : '—'), RB = 110 * km, D = 40;
const NP = 8, PRF = 2000, FCS = 40;                          // pulses per dwell, PRF, conical-scan rate (Hz)
const PERIOD = { seqlobe: 4 * NP / PRF, conscan: 1 / FCS, monopulse: NP / PRF };
const LOBES = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const NAME = { seqlobe: 'sequential lobing: 4 dwells', conscan: 'conical scan: one turn', monopulse: 'monopulse: one dwell, Σ and Δ together' };

export function angleMode(ctx, kit) {
  const { state, time, hud, plots } = ctx;
  let hist = [], key = '';
  // where F1 really is: its track plus the jink, a weave across the line of sight and in height
  const truth = (t) => {
    const n = at(WORLD[0], t), N = los(SHIP.p0, n), u = Math.sin(2 * Math.PI * t / state.wper), v = Math.sin(2 * Math.PI * t / (1.3 * state.wper));
    const p = [n[0] + state.weave * u * Math.cos(N.az), n[1] - state.weave * u * Math.sin(N.az), n[2] + 0.4 * state.weave * v], L = los(SHIP.p0, p);
    return { p, L, N, x: wrap(L.az - N.az) * Math.cos(N.el), y: L.el - N.el };
  };
  // the measurements, one per PERIOD, with the tracking loop (if on) moving the boresight after each
  function advance(t) {
    const k = `${state.mode}|${state.sq}|${state.bwD}|${state.snrD}|${state.fluct}|${state.weave}|${state.wper}|${state.loop}|${state.gainD}`;
    if (k !== key || (hist.length && t < hist[hist.length - 1].t - 1e-9)) { hist = []; key = k; }
    const dt = PERIOD[state.mode];
    while (hist.length * dt <= t + 1e-12) {
      const tk = hist.length * dt, T = truth(tk), b = hist.length ? hist[hist.length - 1].b1 : { x: 0, y: 0 }, x = T.x - b.x, y = T.y - b.y;
      const m = measureAngle(state.mode, x, y, { sq: state.sq, bw: state.bwD, snr: snr1(T.L.R, WORLD[0].rcs, state.snrD) * NP, fluct: state.fluct, seed: 7919 * hist.length + 13 });
      const b1 = state.loop ? { x: b.x + state.gainD * m.x, y: b.y + state.gainD * m.y } : b;
      hist.push({ t: tk, off: { x, y }, m, b, b1 });
    }
  }
  return {
    changed() {
      hist = []; key = ''; ctx.setClock(D);
      const mono = state.mode === 'monopulse';
      ctx.legend.set({ swatches: [{ color: COL.beam, label: mono ? 'Σ beam' : state.mode === 'conscan' ? 'beam, circling the boresight' : 'lobe in use' }, ...(mono ? [{ color: '--c-y', label: 'the four horns (Δ = their differences)' }] : []), { color: '--ink', label: 'boresight', dashed: true }, { color: '--accent', label: 'measured direction' }, { color: COL.target, label: 'F1, jinking' }, { color: COL.tx, label: 'pulses' }, { color: COL.echo, label: 'echoes' }] });
    },
    update() {
      const t = time.t, a = at(SHIP, t), T = truth(t), sq = state.sq, bw = state.bwD; advance(t);
      const last = hist[hist.length - 1], b = last.b1, N = T.N, ce = Math.cos(N.el);
      const dirOf = (x, y) => ({ az: N.az + x / ce, el: N.el + y }), bo = dirOf(b.x, b.y), far = (d, R) => [a[0] + R * Math.cos(d.el) * Math.sin(d.az), a[1] + R * Math.cos(d.el) * Math.cos(d.az), a[2] + R * Math.sin(d.el)];
      kit.place(t); kit.tg[0].set(T.p, Math.atan2(WORLD[0].v[0], WORLD[0].v[1]), { dropLine: state.drop }); kit.ship.antenna(bo.az);
      // the beams
      const kind = state.mode, lit = Math.floor(t / 0.4) % 4, phi = Math.PI * t;   // display rates: a lobe every 0.4 s, half a turn per second
      if (state.beam) {
        if (kind === 'seqlobe') { const [u, w] = LOBES[lit], d = dirOf(b.x + u * sq, b.y + w * sq); kit.beam.set(a, d.az, d.el, bw, bw, RB); }
        else if (kind === 'conscan') { const d = dirOf(b.x + sq * Math.cos(phi), b.y + sq * Math.sin(phi)); kit.beam.set(a, d.az, d.el, bw, bw, RB); }
        else { kit.beam.set(a, bo.az, bo.el, bw * 1.15, bw * 1.15, RB); LOBES.forEach(([u, w], i) => { const d = dirOf(b.x + u * sq, b.y + w * sq); kit.lobes[i].set(a, d.az, d.el, bw, bw, RB * 0.92); }); }
      } else kit.beam.hide();
      if (kind !== 'monopulse' || !state.beam) for (const l of kit.lobes) l.hide();
      // boresight, nutation circle, measured direction
      const segs = [[a, far(bo, RB)]];
      if (kind === 'conscan' && state.limits) { const n = 40; for (let i = 0; i < n; i++) { const p0 = 2 * Math.PI * i / n, p1 = 2 * Math.PI * (i + 1) / n; segs.push([far(dirOf(b.x + sq * Math.cos(p0), b.y + sq * Math.sin(p0)), T.L.R), far(dirOf(b.x + sq * Math.cos(p1), b.y + sq * Math.sin(p1)), T.L.R)]); } }
      kit.axis.set(segs);
      const me = dirOf(b.x + last.m.x, b.y + last.m.y); kit.meas.set([[a, far(me, T.L.R * 1.04)]]);
      const radii = pulseRadii(t, PRF, RB), echoes = echoDistances(radii, T.L.R).map((d) => ({ from: T.p, az: T.L.az + Math.PI, el: -T.L.el, d }));
      if (state.waves) kit.waves.set({ origin: a, az: bo.az, el: bo.el, bwAz: bw, bwEl: bw, radii, ctau: C0 * 1e-6, echoes }); else kit.waves.hide();
      kit.angles.set(a, T.p, T.L, { angles: state.angles, line: state.los }); kit.halo.set(T.p, 'F1');
      if (state.rings) kit.rings.set([a[0], a[1], 0], [20, 40, 60, 80, 100].map((r) => r * km)); else kit.rings.hide();

      // ---- plots (angles in degrees)
      const k = errorSlope(sq, bw), th = Array.from({ length: 241 }, (_, i) => (-2 + 4 * i / 240) * bw), recent = hist.slice(-40);
      const s1 = [{ x: th.map((v) => v / deg), y: th.map((v) => lobePair(v, sq, bw).err), color: COL.echo, width: 2, label: 'Δ/Σ vs off-boresight angle (°)' }];
      if (kind === 'monopulse') { const pk = lobePair(0, sq, bw).sum; s1.push({ x: th.map((v) => v / deg), y: th.map((v) => lobePair(v, sq, bw).sum / pk), color: COL.beam, label: 'Σ' }, { x: th.map((v) => v / deg), y: th.map((v) => lobePair(v, sq, bw).diff / pk), color: '--c-y', dash: [5, 3], label: 'Δ' }); }
      else s1.push({ x: th.map((v) => v / deg), y: th.map((v) => volt(v + sq, bw)), color: COL.beam, dash: [4, 3], width: 1.2, label: 'lobe A' }, { x: th.map((v) => v / deg), y: th.map((v) => volt(v - sq, bw)), color: COL.beam, width: 1.2, label: 'lobe B' });
      const mk1 = recent.map((h, i) => ({ x: h.off.x / deg, y: Math.tanh(k * h.m.x), color: COL.echo, r: 3, alpha: 0.2 + 0.8 * i / recent.length }));
      mk1.push({ x: last.off.x / deg, y: Math.tanh(k * last.m.x), color: '--ink', r: 7, ring: true });
      plots.scope.draw({ xlim: [-2 * bw / deg, 2 * bw / deg], ylim: [-1.15, 1.15], series: s1, markers: mk1 });
      const win = hist.filter((h) => h.t > t - 8), lim = Math.max(1.3 * state.weave / T.L.R, 0.5 * bw) / deg;
      plots.dwell.draw({ xlim: [Math.max(0, t - 8), Math.max(8, t)], ylim: [-lim, lim], series: [{ x: win.map((h) => h.t), y: win.map((h) => h.off.x / deg), color: COL.target, width: 2, label: 'az off boresight (°) vs time (s)' }],
        markers: win.filter((_, i) => i % Math.max(1, Math.round(win.length / 160)) === 0).map((h) => ({ x: h.t, y: h.m.x / deg, color: COL.echo, r: 2.6 })) });
      const circ = (cx, cy, r, color, extra = {}) => { const x = [], y = []; for (let i = 0; i <= 64; i++) { x.push((cx + r * Math.cos(2 * Math.PI * i / 64)) / deg); y.push((cy + r * Math.sin(2 * Math.PI * i / 64)) / deg); } return { x, y, color, width: 1.4, ...extra }; };
      const s3 = [{ x: [], y: [], color: COL.beam, label: 'beams at −3 dB, el (°) vs az (°) off boresight' }];
      if (kind === 'conscan') { s3.push(circ(0, 0, sq, '--ink-dim', { dash: [3, 3] })); s3.push(circ(sq * Math.cos(phi), sq * Math.sin(phi), bw / 2, COL.beam, { width: 2 })); }
      else LOBES.forEach(([u, w], i) => s3.push(circ(u * sq, w * sq, bw / 2, kind === 'monopulse' ? '--c-y' : COL.beam, { width: kind === 'seqlobe' && i === lit ? 2.6 : 1, dash: kind === 'seqlobe' && i !== lit ? [3, 3] : [] })));
      if (kind === 'monopulse') s3.push(circ(0, 0, bw * 0.575, COL.beam, { width: 2 }));
      plots.third.draw({ xlim: [-1.4 * bw / deg, 1.4 * bw / deg], ylim: [-1.4 * bw / deg, 1.4 * bw / deg], equal: true, series: s3,
        markers: [{ x: last.off.x / deg, y: last.off.y / deg, color: COL.target, r: 5 }, { x: last.m.x / deg, y: last.m.y / deg, color: '--accent', r: 7, ring: true }] });

      // ---- read-outs
      const err = Math.hypot(last.m.x - last.off.x, last.m.y - last.off.y), rmsS = Math.sqrt(win.reduce((s, h) => s + (h.m.x - h.off.x) ** 2, 0) / Math.max(1, win.length));
      hud.set('scan', `${NAME[kind]} → ${fmt(1 / PERIOD[kind])} measurements/s`);
      hud.set('dwell', `squint ±${fmt(sq / deg)}°, beam ${fmt(bw / deg)}° → slope ${fmt(k * deg, 2)} per degree`);
      hud.set('tgt', `F1 off boresight: az ${fmt(last.off.x / deg, 2)}°, el ${fmt(last.off.y / deg, 2)}° (${fmt(Math.hypot(last.off.x, last.off.y) * T.L.R)} m at ${fmt(T.L.R / km)} km)`);
      hud.set('pd', `measured az ${fmt(last.m.x / deg, 2)}°, el ${fmt(last.m.y / deg, 2)}° → error ${fmt(err * 1e3, 2)} mrad`, err < 0.05 * bw ? 'good' : err > 0.2 * bw ? 'bad' : '');
      hud.set('look', `rms error (last 8 s): ${fmt(rmsS * 1e3, 2)} mrad = ${fmt(rmsS * T.L.R)} m at the target${state.loop ? '; loop steering the antenna' : '; antenna on the predicted track'}`, rmsS < 0.05 * bw ? 'good' : rmsS > 0.15 * bw ? 'bad' : '');
      hud.set('waves', kind === 'seqlobe' ? 'lobes drawn switching every 0.4 s (really every 4 ms)' : kind === 'conscan' ? `beam drawn circling at 0.5 turn/s (really ${FCS} Hz)` : 'four horns receive every pulse at once');
    },
  };
}
