// Measuring a speed with a radar: the beat between the wave sent and its echo, and the same beat seen only
// once per pulse. Real numbers in SI; the picture has its own units, because in reality the squeeze of the
// echo (2v/c, one part in a million) could never be seen. Pure, no DOM.
import { fold } from '../doppler/model.js';

export { fold };
export const LAM = 0.03, F0 = 10e9;                              // X band: 10 GHz, 3 cm (c rounded to 3·10⁸ m/s)
export const radial = (v, chi) => v * Math.cos(chi);              // part of the velocity along the line of sight; > 0 closing
export const beat = (v, chi = 0) => 2 * radial(v, chi) / LAM;     // Hz; the path shortens by 2 v_r per second
export const speedOf = (fd) => fd * LAM / 2;
// pulsed: the beat is looked at once per pulse, so whole turns between two looks are invisible
export const turnsPerPulse = (v, prf) => beat(v) / prf;
export const reportedSpeed = (v, prf) => speedOf(fold(beat(v), prf));
export const speedLimit = (prf) => LAM * prf / 4;                 // ± this is read correctly
export const blindStep = (prf) => LAM * prf / 2;                  // blind at every multiple
export const blocked = (v, prf, notch) => Math.abs(reportedSpeed(v, prf)) < notch;

// ------------------------------------------------------------------ the picture
// Crests leave the radar (the origin) every T seconds of screen time and travel at C units/s. A target closing
// at v m/s is drawn so fast that its echo has 1 + K v crests for every crest sent: at 150 m/s, five for four.
export const C = 1.6, T = 0.5, K = 0.25 / 150;
export const EXAGGERATION = K * 3e8 / 2;                          // times the real squeeze 2v/c
export const drawnSpeed = (vr) => C * K * vr / (2 + K * vr);      // units/s along the line of sight
export const pathAt = (P, t) => [P.p[0] + P.v[0] * (t - P.t0), P.p[1] + P.v[1] * (t - P.t0)];
// when a crest sent at te meets a target on a straight path: |P(t)| = C (t − te), t > te
export function hitTime(P, te) {
  const x = P.p[0] + P.v[0] * (te - P.t0), y = P.p[1] + P.v[1] * (te - P.t0), a = C * C - P.v[0] ** 2 - P.v[1] ** 2, b = x * P.v[0] + y * P.v[1];
  return te + (b + Math.sqrt(b * b + a * (x * x + y * y))) / a;
}
export const arrival = (P, te) => { const th = hitTime(P, te); return th + Math.hypot(...pathAt(P, th)) / C; };
// every crest in the air at t: sent (radius from the radar) and echoes (centre where it bounced, radius)
export function crests(P, t, from = 0) {
  const out = [], back = [];
  for (let n = Math.max(Math.ceil(from / T), Math.floor((t - 16) / T)); n * T <= t; n++) {
    const te = n * T, th = hitTime(P, te); if (t < th) { out.push(C * (t - te)); continue; }
    const q = pathAt(P, th), r = C * (t - th); if (r < Math.hypot(...q)) back.push({ from: q, r });
  }
  return { out, back };
}
