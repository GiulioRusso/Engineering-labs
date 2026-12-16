// Mode B, pulsed ranging: the frigate's fire-control radar, cued by the search radar, points a pencil beam
// at strike fighter F1 and its wingman flying in trail. 3D: the pulse slab cτ thick, both echoes, the range
// gate holding F1, rings at multiples of the unambiguous range. Plots: the A-scope around the pair, the whole
// receive window of one PRI (with the receiver's "now" as a cursor), and range against time.
import { C0, at, los, visible, pulseRadii, echoDistances, snr1, wingman, binWidth, unambiguousRange, apparentRange, lateBy, aScope, eclipsed, WAVE_K, SHIP, WORLD } from './model.js';
import { COL } from './scene.js';

const km = 1e3, us = 1e-6, fmt = (v, d = 3) => (Number.isFinite(v) ? String(Number(v.toPrecision(d))) : '—'), RB = 110 * km, D = 160;
const mod = (a, m) => ((a % m) + m) % m;

export function rangeMode(ctx, kit) {
  const { state, time, hud, plots } = ctx;
  return {
    changed() {
      ctx.setClock(D);
      ctx.legend.set({ swatches: [{ color: COL.beam, label: 'fire-control beam' }, { color: COL.tx, label: 'pulse (cτ thick)' }, { color: COL.echo, label: 'echoes' }, { color: COL.gate, label: 'range gate on F1' }, { color: COL.target, label: 'F1 and its wingman' }, { color: '--c-ref', label: 'rings: multiples of R_u' }] });
    },
    update() {
      const t = time.t, a = at(SHIP, t), F1 = WORLD[0], W = wingman(F1, state.trail), b = [at(F1, t), at(W, t)], L = b.map((p) => los(a, p));
      const tau = state.tau, prf = state.prfB, bw = state.bwB, Ru = unambiguousRange(prf), cell = binWidth(tau);
      kit.place(t); kit.wing.set(b[1], Math.atan2(F1.v[0], F1.v[1]), { dropLine: state.drop }); kit.ship.antenna(L[0].az);
      if (state.beam) kit.beam.set(a, L[0].az, L[0].el, bw, bw, RB); else kit.beam.hide();
      // pulses and echoes, from the same stroboscope as the search modes
      const radii = pulseRadii(t, prf, RB), echoes = [];
      b.forEach((p, i) => { for (const d of echoDistances(radii, L[i].R)) echoes.push({ from: p, az: L[i].az + Math.PI, el: -L[i].el, d }); });
      if (state.waves) kit.waves.set({ origin: a, az: L[0].az, el: L[0].el, bwAz: bw, bwEl: bw, radii, ctau: C0 * tau, echoes }); else kit.waves.hide();
      // the gate that holds F1's echo (true range cell; the receiver numbers it within one PRI)
      const g0 = Math.floor(L[0].R / cell) * cell;
      if (state.gates) kit.gate.set(a, L[0].az, L[0].el, bw, bw, g0, g0 + cell); else kit.gate.hide();
      kit.angles.set(a, b[0], L[0], { angles: state.angles, line: state.los }); kit.halo.set(b[0], 'F1');
      if (state.rings) { const rr = Ru < 115 * km ? Array.from({ length: Math.floor(115 * km / Ru) }, (_, k) => (k + 1) * Ru) : [20, 40, 60, 80, 100].map((r) => r * km); kit.rings.set([a[0], a[1], 0], rr.slice(0, 12)); } else kit.rings.hide();

      // ---- receiver: what the A-scope shows for this PRI, written up to the receiver's "now"
      const ft = mod(t * WAVE_K, 1 / prf), now = C0 * ft / 2;                       // range the receiver is listening at
      const ech = L.map((l, i) => ({ R: l.R, snr: visible(a, b[i]) ? snr1(l.R, F1.rcs, state.snrB) : 0 })), seed = Math.floor(t * WAVE_K * prf) + 1;
      const n = 900, xs = Array.from({ length: n }, (_, i) => Ru * i / (n - 1)), ys = aScope(xs, ech, tau, prf, seed).map((y, i) => (xs[i] <= now ? y : NaN));
      const tx = xs.map((x) => (x < cell ? Math.sqrt(ech[0].snr) * 1.3 + 3 : NaN));
      plots.dwell.draw({ xlim: [0, Ru / km], cursor: now / km, series: [{ x: xs.map((x) => x / km), y: ys, color: COL.echo, width: 1.2, label: 'one PRI, receiver output vs apparent range (km)' }, { x: xs.map((x) => x / km), y: tx, color: '--c-ref', width: 3 }] });
      // zoom on the pair: a few cells either side, with the gate grid
      const Ra = apparentRange(L[0].R, prf), half = Math.max(1.5 * km, 3 * (state.trail + cell)), x0 = Math.max(0, Ra - half / 3), x1 = Math.min(Ru, x0 + half);
      const nz = 700, zx = Array.from({ length: nz }, (_, i) => x0 + (x1 - x0) * i / (nz - 1)), zy = aScope(zx, ech, tau, prf, seed + 77), series = [{ x: zx.map((x) => x / km), y: zy, color: COL.echo, width: 1.6, label: 'A-scope, voltage (×noise) vs apparent range (km)' }];
      const gates = Math.round((x1 - x0) / cell);
      if (gates < 60) for (let k = Math.ceil(x0 / cell); k * cell <= x1; k++) series.push({ x: [k * cell / km, k * cell / km], y: [0, 0.6], color: '--ink-dim', width: 1 });
      const ga = apparentRange(g0, prf); series.push({ x: [ga / km, ga / km, (ga + cell) / km, (ga + cell) / km], y: [0, 1.8, 1.8, 0], color: COL.gate, width: 2 });
      plots.scope.draw({ xlim: [x0 / km, x1 / km], ylim: [0, Math.max(4, 2.3 * Math.sqrt(ech[0].snr) + 2)], cursor: now >= x0 && now <= x1 ? now / km : null, series });
      // range against time: truth (solid) and what the radar reports (dashed: folds when R > R_u)
      const ts = Array.from({ length: 241 }, (_, i) => D * i / 240), Rt = ts.map((s) => los(at(SHIP, s), at(F1, s)).R / km), Rr = ts.map((s) => apparentRange(los(at(SHIP, s), at(F1, s)).R, prf) / km);
      plots.third.draw({ xlim: [0, D], ylim: [0, 110], cursor: t, series: [{ x: ts, y: Rt, color: COL.target, label: 'F1 true range (km) vs time (s)' }, { x: ts, y: Rr.map((r, i) => (i && Math.abs(r - Rr[i - 1]) > Ru / km / 2 ? NaN : r)), color: COL.echo, dash: [5, 3], label: 'reported' }] });

      // ---- read-outs
      const dt = 2 * L[0].R / C0, merged = state.trail < cell, late = lateBy(L[0].R, prf), ecl = eclipsed(L[0].R, tau, prf);
      hud.set('scan', `τ = ${fmt(tau / us)} µs → cell cτ/2 = ${fmt(cell)} m; PRF ${prf} Hz → R_u = ${fmt(Ru / km)} km`);
      hud.set('dwell', `listening now at ${fmt(now / km)} km (fast time ${fmt(ft / us)} µs)`);
      hud.set('tgt', `F1: delay 2R/c = ${fmt(dt / us)} µs → R = ${fmt(L[0].R / km, 4)} km, gate ${Math.floor(L[0].R / cell)}`);
      hud.set('pd', merged ? `wingman ${state.trail} m behind < cτ/2: one blob, one target ✗` : `wingman ${state.trail} m behind > cτ/2: two echoes ✓`, merged ? 'bad' : 'good');
      hud.set('look', ecl ? 'echo lands under the next transmit pulse: eclipsed ✗' : late ? `reported at ${fmt(apparentRange(L[0].R, prf) / km)} km: ${late} pulse${late > 1 ? 's' : ''} late ✗` : 'unambiguous: reported at its true range ✓', ecl || late ? 'bad' : 'good');
      hud.set('waves', `pulses ${fmt(C0 / prf / km)} km apart, ${fmt(C0 * tau)} m thick${C0 * tau < 250 ? ' (drawn thicker)' : ''}; drawn ${fmt(1 / WAVE_K, 2)}× slower`);
    },
  };
}
