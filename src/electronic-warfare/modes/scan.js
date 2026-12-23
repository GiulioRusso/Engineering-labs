// Mode A, search: the frigate's air-search radar turning (circular), the same radar ordered onto the threat
// axis (sector), and the CAP fighter's radar nodding through elevation bars (raster). 3D: platforms, beam,
// pulses and echoes, the line of sight to the chosen target. Plots: the scope (what the radar reports), the
// pulses that hit the chosen target in its last dwell, and Pd against scan rate (or the bars seen side-on).
import { C0, at, los, wrap, visible, horizon, pointing, frameTime, sweepTime, hits, dwell, dwellPulses, gain2, snr1, lookPd, cumulativePd, searchPlots, pulseRadii, echoDistances, WAVE_K, SHIP, CAP, WORLD } from './model.js';
import { COL } from './scene.js';

const deg = Math.PI / 180, km = 1e3, fmt = (v, d = 3) => (Number.isFinite(v) ? String(Number(v.toPrecision(d))) : '—');
const RB = 110 * km, FRAMES = 3; // beam drawn 110 km long; the scope keeps the last three frames

export function scenario(s) {
  if (s.case === 'raster') return { radar: CAP, scan: { kind: 'raster', rate: s.rate, az0: 0, half: s.half, el0: s.el0, dEl: s.dEl, bars: s.bars }, bwAz: s.bwP, bwEl: s.bwP, prf: s.prfA, snr0: s.snrA };
  const scan = s.case === 'circular' ? { kind: 'circular', rate: s.rot, az0: 0, el0: s.elFan } : { kind: 'sector', rate: s.rate, az0: s.az0, half: s.half, el0: s.elFan };
  return { radar: SHIP, scan, bwAz: s.bwF, bwEl: s.fan, prf: s.prf, snr0: s.snr0 };
}

export function scanMode(ctx, kit) {
  const { state, time, hud, plots } = ctx;
  return {
    changed() {
      ctx.setClock(state.mode === 'raster' ? 120 : 160);
      ctx.legend.set({ swatches: [{ color: COL.beam, label: 'beam (−3 dB)' }, { color: COL.tx, label: 'transmitted pulses' }, { color: COL.echo, label: 'echoes' }, { color: COL.target, label: 'targets' }, { color: COL.own, label: 'own ship, CAP fighter' }, { color: COL.vel, label: 'velocity' }, { color: '--ink', label: 'line of sight', dashed: true }] });
    },
    update() {
      const t = time.t, sc = scenario(state), { scan, bwAz, bwEl, prf } = sc, a = at(sc.radar, t), p = pointing(scan, t), air = state.mode !== 'raster';
      kit.place(t);
      kit.ship.antenna(air ? p.az : t * 0.6);
      // beam, pulses in flight (stroboscope) and the echoes of the targets inside the beam
      if (state.beam) kit.beam.set(a, p.az, p.el, bwAz, bwEl, RB); else kit.beam.hide();
      const radii = pulseRadii(t, prf, RB), echoes = [];
      WORLD.forEach((T) => {
        const b = at(T, t), L = los(a, b), g = gain2(wrap(L.az - p.az) * Math.cos(L.el), bwAz) * gain2(L.el - p.el, bwEl);
        if (g < 0.1 || !visible(a, b)) return;
        for (const d of echoDistances(radii, L.R)) echoes.push({ from: b, az: wrap(L.az + Math.PI), el: -L.el, d });
      });
      if (state.waves) kit.waves.set({ origin: a, az: p.az, el: p.el, bwAz, bwEl, radii, ctau: C0 * state.tau, echoes }); else kit.waves.hide();
      // the chosen target: line of sight, angles, halo
      const T = WORLD[state.hl], b = at(T, t), L = los(a, b);
      kit.angles.set(a, b, L, { angles: state.angles, line: state.los }); kit.halo.set(b, T.short);
      if (state.rings) kit.rings.set([a[0], a[1], 0], [20, 40, 60, 80, 100].map((r) => r * km)); else kit.rings.hide();
      // scan limits: the sector edges; in raster, the bars stacked along the beam azimuth
      const far = (az, el) => [a[0] + RB * Math.cos(el) * Math.sin(az), a[1] + RB * Math.cos(el) * Math.cos(az), a[2] + RB * Math.sin(el)];
      if (state.limits && scan.kind !== 'circular') {
        const L2 = [[a, far(scan.az0 - scan.half, air ? 0 : scan.el0)], [a, far(scan.az0 + scan.half, air ? 0 : scan.el0)]];
        if (!air) for (let k = 0; k < scan.bars; k++) for (const s of [-0.5, 0.5]) L2.push([a, far(p.az, scan.el0 + k * scan.dEl + s * bwEl)]);
        kit.limits.set(L2);
      } else kit.limits.hide();

      // ---- what the radar reports
      const F = frameTime(scan), looks = searchPlots({ ...sc, targets: WORLD }, Math.max(0, t - FRAMES * F), t), seen = looks.filter((q) => q.hit);
      const mine = looks.filter((q) => q.i === state.hl), last = mine[mine.length - 1];
      const latestHit = [...seen].reverse().find((q) => q.i === state.hl);
      if (air) {
        const ring = (r) => { const x = [], y = []; for (let i = 0; i <= 90; i++) { x.push(r * Math.sin(2 * Math.PI * i / 90)); y.push(r * Math.cos(2 * Math.PI * i / 90)); } return { x, y }; };
        const series = [20, 40, 60, 80, 100].map((r) => ({ ...ring(r), color: '--line', width: 1 }));
        const hz = ring(horizon(SHIP.p0[2], 10) / km); series.push({ ...hz, color: COL.target, dash: [4, 4], width: 1.2 });
        if (scan.kind === 'sector') for (const s of [-1, 1]) series.push({ x: [0, 110 * Math.sin(scan.az0 + s * scan.half)], y: [0, 110 * Math.cos(scan.az0 + s * scan.half)], color: COL.beam, dash: [3, 3], width: 1 });
        series.push({ x: [0, 110 * Math.sin(p.az)], y: [0, 110 * Math.cos(p.az)], color: COL.beam, width: 2 });
        series.unshift({ x: [], y: [], color: COL.echo, label: 'PPI north (km) vs east (km)' });
        plots.scope.draw({ xlim: [-80, 80], ylim: [-15, 105], equal: true, series, markers: scopeMarks(seen, t, F, (q) => [(q.x - a[0]) / km, (q.y - a[1]) / km], latestHit) });
      } else {
        const series = [{ x: [p.az / deg, p.az / deg], y: [0, 110], color: COL.beam, width: 2, label: 'B-scope range (km) vs azimuth off the nose (°)' }];
        for (const s of [-1, 1]) series.push({ x: [s * scan.half / deg, s * scan.half / deg], y: [0, 110], color: COL.beam, dash: [3, 3], width: 1 });
        plots.scope.draw({ xlim: [-70, 70], ylim: [0, 110], series, markers: scopeMarks(seen, t, F, (q) => [q.az / deg, q.R / km], latestHit) });
      }
      // ---- the last dwell on the chosen target: one stem per pulse, SNR per pulse
      // elevation gain in the bar that covers the target best (the fan beam is one bar)
      const gEl = Math.max(...Array.from({ length: scan.bars || 1 }, (_, k) => gain2(L.el - scan.el0 - k * (scan.dEl || 0), bwEl))), dp = dwellPulses(bwAz, scan.rate, prf, gEl), s1 = snr1(L.R, T.rcs, sc.snr0);
      const xs = [], ys = []; dp.ts.forEach((x, i) => { xs.push(x * 1e3, x * 1e3, NaN); ys.push(0, s1 * dp.g[i], NaN); });
      const Td = dwell(bwAz, scan.rate) * 1e3;
      plots.dwell.draw({ xlim: [-1.5 * Td, 1.5 * Td], shade: [-Td / 2, Td / 2], series: [{ x: xs, y: ys, color: COL.echo, width: 1.4, label: `${T.short} SNR per pulse vs time from beam centre (ms)` }] });
      // ---- Pd against scan rate (search), or the bars side-on (raster)
      const n = hits(bwAz, scan.rate, prf), pLook = visible(a, b) ? lookPd(L.R, T.rcs, sc.snr0, n, gEl) : 0;
      if (air) {
        const k = scan.kind === 'circular' ? 60 / (2 * Math.PI) : 1 / deg, rs = Array.from({ length: 120 }, (_, i) => (scan.kind === 'circular' ? 2 + i * 0.5 : 10 + i * 2) / k);
        const pdS = rs.map((r) => (visible(a, b) ? lookPd(L.R, T.rcs, sc.snr0, hits(bwAz, r, prf), gEl) : 0)), rev = rs.map((r) => frameTime({ ...scan, rate: r }));
        plots.third.draw({ xlim: [rs[0] * k, rs[rs.length - 1] * k], ylim: [0, 1.05], y2lim: [0, Math.min(30, Math.max(...rev))], cursor: scan.rate * k,
          series: [{ x: rs.map((r) => r * k), y: pdS, color: COL.target, label: `${T.short} Pd per look vs ${scan.kind === 'circular' ? 'rotation (rpm)' : 'scan rate (°/s)'}` }, { x: rs.map((r) => r * k), y: rev, axis: 1, color: COL.beam, dash: [5, 3], label: 'revisit (s)' }] });
      } else {
        const series = [], Rk = (r) => [0, r];
        for (let k = 0; k < scan.bars; k++) for (const s of [-0.5, 0.5]) { const e = scan.el0 + k * scan.dEl + s * bwEl; series.push({ x: Rk(110), y: [a[2] / km, (a[2] + 110 * km * Math.tan(e)) / km], color: k === p.bar ? COL.beam : '--ink-dim', width: k === p.bar ? 2 : 1, label: k === 0 && s < 0 ? 'bars, altitude (km) vs range (km)' : '' }); }
        const mk = WORLD.map((U, i) => { const q = los(a, at(U, t)); return { x: q.R * Math.cos(q.el) / km, y: at(U, t)[2] / km, color: i === state.hl ? '--ink' : COL.target, r: i === state.hl ? 5 : 3.5 }; }).filter((m) => m.x < 110);
        plots.third.draw({ xlim: [0, 110], ylim: [0, 14], series, markers: mk });
      }

      // ---- read-outs
      const Fs = frameTime(scan);
      hud.set('scan', scan.kind === 'circular' ? `${fmt(scan.rate * 60 / (2 * Math.PI))} rpm → revisit ${fmt(Fs)} s` : scan.kind === 'sector' ? `±${fmt(scan.half / deg)}° at ${fmt(scan.rate / deg)}°/s → revisit ${fmt(Fs)} s` : `${scan.bars} bars × ${fmt(sweepTime(scan))} s → frame ${fmt(Fs)} s (bar ${p.bar + 1})`);
      hud.set('dwell', `θ/ω = ${fmt(dwell(bwAz, scan.rate) * 1e3)} ms → ${fmt(n)} pulses at ${prf} Hz`);
      hud.set('tgt', `${T.name}: R ${fmt(L.R / km)} km, az ${fmt(L.az / deg)}°, el ${fmt(L.el / deg)}°`);
      const why = !visible(a, b) ? `below the horizon (${fmt(horizon(a[2], b[2]) / km)} km)` : scan.kind !== 'circular' && Math.abs(wrap(L.az - scan.az0)) > scan.half ? 'outside the scan sector: never looked at' : null;
      hud.set('pd', why || `Pd per look ${fmt(pLook, 2)}${air ? '' : ' (best bar)'} → ${fmt(cumulativePd(pLook, 3), 2)} after 3 looks`, why ? 'bad' : pLook > 0.8 ? 'good' : '');
      hud.set('look', last ? `last look ${fmt(t - last.t, 2)} s ago: ${last.hit ? `detected (SNR ${fmt(10 * Math.log10(last.snr), 2)} dB)` : last.why === 'horizon' ? 'nothing: below the horizon' : `missed (Pd was ${fmt(last.pd, 2)})`}` : 'not looked at yet', last?.hit ? 'good' : '');
      hud.set('waves', `pulses c/PRF = ${fmt(C0 / prf / km)} km apart, cτ = ${fmt(C0 * state.tau)} m; drawn ${fmt(1 / WAVE_K, 2)}× slower`);
    },
  };
}
// scope plots, fading with age; a ring on the chosen target's latest plot
function scopeMarks(seen, t, F, xy, latest) {
  const out = seen.map((q) => { const [x, y] = xy(q); return { x, y, color: COL.echo, r: 3, alpha: Math.max(0.15, 1 - (t - q.t) / (FRAMES * F)) }; });
  if (latest) { const [x, y] = xy(latest); out.push({ x, y, color: '--ink', r: 7, ring: true }); }
  return out;
}
