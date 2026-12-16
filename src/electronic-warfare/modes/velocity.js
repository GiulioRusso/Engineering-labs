// Mode C, velocity: the frigate's X-band fire-control radar measures Doppler. F1 can be flown at any aspect
// (nose-on, beam, tail); the sea-skimmer comes straight in; the patrol aircraft crosses. 3D: the velocity
// split into its radial part (the only one that shifts the frequency) and its tangential part. Plots: the
// Doppler spectrum with sea clutter and the clutter notch, the echo's I and Q in slow time (sampled once per
// PRI in pulse-Doppler), and closing speed against aspect.
import { C0, at, los, wrap, visible, gain2, snr1, pulseRadii, echoDistances, withAspect, velocitySplit, dopplerSpectrum, dopplerBin, velocityBin, doppler, blindSpeed, unambiguousVelocity, fold, LAM_X, WAVE_K, SHIP, WORLD } from './model.js';
import { COL } from './scene.js';

const km = 1e3, deg = Math.PI / 180, fmt = (v, d = 3) => (Number.isFinite(v) ? String(Number(v.toPrecision(d))) : '—'), RB = 110 * km, D = 60, T0 = 70; // T0: the mode starts 70 s into the raid, the sea-skimmer just over the horizon
const FS_CW = 64e3, N_CW = 256, CW_SPACING = 10 * km;  // CW: the beat sampled at 64 kHz; crests drawn 10 km apart
export const FOLLOW_C = [0, 4, 3];                     // F1 (flown by the aspect slider), the missile, the patrol aircraft

// F1 holds the aspect set by the slider at the start of the mode (T0), then flies straight
function flown(T, aspect, speed) { const A = withAspect({ ...T, p0: at(T, T0) }, SHIP, aspect, speed); return { ...A, p0: A.p0.map((x, k) => x - A.v[k] * T0) }; }

export function velocityMode(ctx, kit) {
  const { state, time, hud, plots } = ctx;
  return {
    changed() {
      ctx.setClock(D);
      ctx.legend.set({ swatches: [{ color: COL.beam, label: 'fire-control beam' }, { color: COL.tx, label: state.case === 'cw' ? 'continuous wave (crests not to scale)' : 'pulses' }, { color: COL.echo, label: 'echoes' }, { color: COL.vel, label: 'velocity v' }, { color: '--accent', label: 'radial part: shifts the frequency' }, { color: '--c-ref', label: 'tangential part: no shift' }] });
    },
    update() {
      const t = time.t + T0, cw = state.case === 'cw', a = at(SHIP, t), over = { 0: flown(WORLD[0], state.aspect, state.spd) };
      const plat = (i) => over[i] || WORLD[i], fi = FOLLOW_C[state.hlC], T = plat(fi), b = at(T, t), L = los(a, b), bw = state.bwB;
      kit.place(t, over); kit.ship.antenna(L.az);
      if (state.beam) kit.beam.set(a, L.az, L.el, bw, bw, RB); else kit.beam.hide();
      // the velocity split at the followed target
      const sp = velocitySplit(a, SHIP.v, b, T.v);
      if (state.vel) { kit.vr.set(b, sp.radial); kit.vt.set(b, sp.tangential); } else { kit.vr.hide(); kit.vt.hide(); }
      kit.angles.set(a, b, L, { angles: state.angles, line: state.los }); kit.halo.set(b, `${T.short}  aspect ${fmt(sp.aspect / deg)}°`);
      if (state.rings) kit.rings.set([a[0], a[1], 0], [20, 40, 60, 80, 100].map((r) => r * km)); else kit.rings.hide();

      // everything inside the beam returns a Doppler line, weighted by the beam and the radar equation
      const prf = state.prfC, Ts = cw ? 1 / FS_CW : 1 / prf, N = cw ? N_CW : state.Nc, lines = [], echoes = [], radii = pulseRadii(t, cw ? C0 / CW_SPACING : prf, RB);
      WORLD.forEach((_, i) => {
        const U = plat(i), p = at(U, t), q = los(a, p), g = gain2(wrap(q.az - L.az) * Math.cos(q.el), bw) * gain2(q.el - L.el, bw);
        if (g < 0.02 || !visible(a, p)) return;
        lines.push({ i, f: doppler(velocitySplit(a, SHIP.v, p, U.v).closing, LAM_X), A: Math.sqrt(snr1(q.R, U.rcs, state.snrC) * g), ph: i });
        for (const d of echoDistances(radii, q.R)) echoes.push({ from: p, az: q.az + Math.PI, el: -q.el, d });
      });
      if (state.waves) kit.waves.set({ origin: a, az: L.az, el: L.el, bwAz: bw, bwEl: bw, radii, ctau: cw ? 0 : C0 * 1e-6, echoes }); else kit.waves.hide();
      // sea clutter enters through the beam's lower skirt; the notch then removes everything near 0 Hz
      const cnr = state.cnr + 10 * Math.log10(Math.max(1e-9, gain2(L.el, bw))), notchF = doppler(state.notch, LAM_X);
      const sp0 = dopplerSpectrum(lines, { N, T: Ts, cnr: cnr > -30 ? cnr : 0, spread: 1, seed: 11 + Math.floor(t * 2) });
      const inNotch = (f) => state.notch > 0 && Math.abs(fold(f, 1 / Ts)) < notchF, db = sp0.db.map((v, k) => (inNotch(sp0.f[k]) ? v - 40 : v));
      const me = lines.find((l) => l.i === fi), fd = doppler(sp.closing, LAM_X), fRep = fold(fd, 1 / Ts), half = 0.5 / Ts / km;
      plots.scope.draw({ xlim: [-half, half], ylim: [-15, Math.max(30, ...db) + 5], shade: state.notch > 0 ? [-notchF / km, notchF / km] : null,
        series: [{ x: sp0.f.map((f) => f / km), y: db, color: COL.echo, width: 1.4, label: `${cw ? 'CW' : 'PD'} spectrum (dB) vs Doppler (kHz)` }],
        markers: me ? [{ x: fRep / km, y: Math.max(...db.filter((_, k) => Math.abs(sp0.f[k] - fRep) <= dopplerBin(N, Ts))), color: '--ink', r: 7, ring: true }] : [] });
      // slow time: the echo's phase turns at f_d; pulse-Doppler only sees it once per PRI
      const span = cw ? 2 / Math.max(500, Math.abs(fd)) * 4 : 12 * Ts, ts = Array.from({ length: 600 }, (_, k) => span * k / 599), ph = (s) => 2 * Math.PI * fd * s;
      const series = [{ x: ts.map((s) => s * 1e3), y: ts.map((s) => Math.cos(ph(s))), color: cw ? COL.echo : '--c-ref', width: cw ? 1.8 : 1, label: `${T.short} echo ${cw ? 'I, Q' : 'I'} vs slow time (ms)` }, ...(cw ? [{ x: ts.map((s) => s * 1e3), y: ts.map((s) => Math.sin(ph(s))), color: COL.target, width: 1.8, dash: [4, 3] }] : [])];
      const mk = []; if (!cw) for (let n = 0; n * Ts <= span; n++) { mk.push({ x: n * Ts * 1e3, y: Math.cos(ph(n * Ts)), color: '--ink', r: 4.5 }); }
      if (!cw) { const n = Array.from({ length: 600 }, (_, k) => span * k / 599); series.push({ x: n.map((s) => s * 1e3), y: n.map((s) => Math.cos(2 * Math.PI * fRep * s)), color: '--accent', width: 1.6, label: 'what the samples say' }); }
      plots.dwell.draw({ xlim: [0, span * 1e3], ylim: [-1.3, 1.3], series, markers: mk });
      // closing speed against aspect, for the followed target's speed and elevation
      const sp1 = Math.hypot(...T.v), ce = Math.cos(L.el), as = Array.from({ length: 181 }, (_, k) => k), vc = as.map((x) => sp1 * ce * Math.cos(x * deg));
      const s3 = [{ x: as, y: vc, color: COL.vel, label: `${T.short} closing speed (m/s) vs aspect (°)` }];
      if (!cw) s3.push({ x: as, y: vc.map((v) => { const r = fold(doppler(v, LAM_X), prf) * LAM_X / 2; return r; }), color: COL.echo, dash: [5, 3], label: 'reported' });
      const nA = Math.acos(Math.min(1, state.notch / Math.max(1e-9, sp1 * ce))) / deg;
      plots.third.draw({ xlim: [0, 180], ylim: [-Math.max(300, sp1) * 1.1, Math.max(300, sp1) * 1.1], cursor: sp.aspect / deg, shade: state.notch > 0 ? [nA, 180 - nA] : null, series: s3 });

      // ---- read-outs
      const vu = unambiguousVelocity(prf, LAM_X), rejected = inNotch(fd), folded = !cw && Math.abs(fd) > prf / 2;
      hud.set('scan', cw ? `continuous wave, λ = 3 cm: ${N} samples at ${FS_CW / km} kHz → Δf = ${fmt(dopplerBin(N, Ts))} Hz, Δv = ${fmt(velocityBin(N, Ts))} m/s` : `PRF ${fmt(prf / km)} kHz → f_d unambiguous ±${fmt(prf / 2 / km)} kHz, v ±${fmt(vu)} m/s; ${N} pulses → Δv = ${fmt(velocityBin(N, Ts))} m/s`);
      hud.set('dwell', cw ? 'CW measures Doppler only: no pulses, no delay, no range' : `blind speeds k·λPRF/2 = ${[1, 2, 3].map((k) => fmt(blindSpeed(k, prf, LAM_X))).join(', ')} m/s`);
      hud.set('tgt', `${T.name}: ${fmt(sp1)} m/s at aspect ${fmt(sp.aspect / deg)}° → closing ${fmt(sp.closing)} m/s, tangential ${fmt(Math.hypot(...sp.tangential))} m/s`);
      hud.set('pd', folded ? `f_d = 2v_r/λ = ${fmt(fd / km)} kHz → reported ${fmt(fRep / km)} kHz = ${fmt(fRep * LAM_X / 2)} m/s ✗` : `f_d = 2v_r/λ = ${fmt(fd / km)} kHz → v_r = ${fmt(sp.closing)} m/s ✓`, folded ? 'bad' : 'good');
      hud.set('look', !me ? 'below the horizon or out of the beam: no echo' : rejected ? `inside the clutter notch (±${fmt(state.notch)} m/s): rejected with the sea ✗` : 'clear of the clutter notch ✓', !me || rejected ? 'bad' : 'good');
      hud.set('waves', cw ? `wave crests drawn ${CW_SPACING / km} km apart (really 3 cm), ${fmt(1 / WAVE_K, 2)}× slower` : `pulses ${fmt(C0 / prf / km)} km apart; drawn ${fmt(1 / WAVE_K, 2)}× slower`);
    },
  };
}
