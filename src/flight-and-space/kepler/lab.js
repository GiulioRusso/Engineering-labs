// Kepler's laws: a planet that sweeps equal areas in equal times, planets that take longer the further out they are,
// and Newton's cannon, fired harder and harder.
import * as THREE from 'three';
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createGlobe, createStars, createSun } from '../models.js';
import { onOrbit, meanAnomaly, sectorAreas, periodYears, PLANETS, cannon, RE, MU } from './model.js';

const SIG = '--c-B', MAIN = '--c-I', GOOD = '--c-v', BAD = '--c-north', DIM = '--c-ref', PULLS = '--c-F', KMS = 4.7405, TAU = 2 * Math.PI; // 1 AU/yr in km/s
const LOOK = ['--c-south', '--c-E', '--c-B', '--c-north', '--copper', '--c-E', '--c-v', '--c-B'], SIZE = [0.07, 0.1, 0.1, 0.08, 0.2, 0.18, 0.14, 0.14];

// Newton's cannon integrated in time (RK4), so the ball moves at its real speed along the conic
function fly(r0, v) {
  const c = cannon(r0, v), tEnd = Math.min(Number.isFinite(c.T) ? c.T : 4 * 3600, 6 * 3600), n = 1200, P = [[r0, 0, 0]], h = tEnd / n / 4, f = (q) => { const r3 = Math.hypot(q[0], q[1]) ** 3; return [q[2], q[3], -MU * q[0] / r3, -MU * q[1] / r3]; }; let s = [r0, 0, 0, v];
  for (let i = 1; i <= n; i++) { for (let k = 0; k < 4; k++) { const k1 = f(s), k2 = f(s.map((x, j) => x + h / 2 * k1[j])), k3 = f(s.map((x, j) => x + h / 2 * k2[j])), k4 = f(s.map((x, j) => x + h * k3[j])); s = s.map((x, j) => x + h / 6 * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j])); } P.push([s[0], s[1], i * h * 4]); if (Math.hypot(s[0], s[1]) < RE) break; }
  return { c, P, tEnd: P.at(-1)[2] };
}

export default {
  id: 'kepler', title: 'Kepler’s laws', size: 6, plain: true, cam: 'map', cameras: KITCAMS, duration: 12,
  defaults: { e: 0.5, n: 8, a: 1.5, M: 1, v: 7669, h: 400e3 },
  cases: [
    { id: 'areas', label: 'Ellipses and equal areas', idea: 'A planet runs when it is close to the Sun and strolls when it is far. The line from the Sun to the planet sweeps the same area in the same time: every coloured slice is equal.', plots: ['speed'], examples: [
      { id: 'circle', label: 'A circle: steady speed', controls: ['e'], set: { e: 0 } },
      { id: 'earth', label: 'Earth: e = 0.017', controls: ['e'], set: { e: 0.0167 } },
      { id: 'mercury', label: 'Mercury: e = 0.21', controls: ['e'], set: { e: 0.2056 } },
      { id: 'comet', label: 'A comet: e = 0.9', controls: ['e'], set: { e: 0.9, n: 12 } },
    ] },
    { id: 'third', label: 'T² ∝ a³', idea: 'An outer planet has a longer way to go, and it also moves more slowly, because the Sun pulls it less. Four times as far takes eight times as long.', plots: ['law'], examples: [
      { id: 'jupiter', label: 'Jupiter’s distance: 11.9 years', controls: ['a'], set: { a: 5.2 } },
      { id: 'four', label: 'Four times as far: 8 times as long', controls: ['a'], set: { a: 4 } },
      { id: 'heavy', label: 'A star of 4 Suns: half the period', controls: ['M'], set: { a: 1, M: 4 } },
    ] },
    { id: 'cannon', label: 'Newton’s cannon', idea: 'Fire a ball sideways from a very high mountain. It always falls, but if it is fast enough the round Earth curves away under it just as quickly: it is in orbit.', plots: ['alt'], examples: [
      { id: 'slow', label: '6 km/s: falls back', controls: ['v'], set: { v: 6000 } },
      { id: 'ellipse', label: '9 km/s: an ellipse', controls: ['v'], set: { v: 9000 } },
      { id: 'escape', label: '10.85 km/s: escape', controls: ['v'], set: { v: 10845 } },
      { id: 'hyper', label: '12 km/s: a hyperbola', controls: ['v'], set: { v: 12000 } },
    ] },
  ],
  controls: [
    { title: 'Orbit (mean distance 1 AU)', show: (s) => s.case === 'areas', items: [{ id: 'e', label: 'How stretched: eccentricity e', unit: '', min: 0, max: 0.95, step: 0.005 }, { id: 'n', label: 'Equal time slices', unit: '', min: 4, max: 16, step: 2 }] },
    { title: 'Your planet', show: (s) => s.case === 'third', items: [{ id: 'a', label: 'Distance a', unit: 'AU', min: 0.3, max: 35, log: true }, { id: 'M', label: 'Star mass', unit: 'Suns', min: 0.25, max: 4, log: true }] },
    { title: 'Cannon', show: (s) => s.case === 'cannon', items: [{ id: 'v', label: 'Launch speed (horizontal)', unit: 'km/s', k: 1e-3, min: 3000, max: 13000, step: 5 }] },
    { title: 'More: the mountain', fold: true, show: (s) => s.case === 'cannon', items: [{ id: 'h', label: 'Mountain height', unit: 'km', k: 1e-3, min: 100e3, max: 3000e3, step: 10e3 }] },
  ],
  plots: ['speed', 'law', 'alt'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { ground: false }), C = k.cases(), memo = {}, once = (id, key, f) => (memo[id]?.key === key ? memo[id].v : (memo[id] = { key, v: f() }).v), rgb = (v) => new THREE.Color(ctx.cssVar(v)).convertLinearToSRGB().toArray(); let painted = '';
    C.on('areas', (g) => ({ stars: createStars(k, { parent: g }), pie: k.print({ nx: 440, ny: 300, parent: g }), sun: createSun(k, { parent: g, r: 0.17 }), pl: k.ball({ parent: g, r: 0.13, color: SIG, shadow: 0 }), rim: k.curve({ parent: g, max: 240, width: 1.8, color: DIM }), ray: k.curve({ parent: g, max: 2, width: 2.4, color: '--ink' }), v: k.vector(GOOD, 0.05, g) }));
    C.on('third', (g) => ({ stars: createStars(k, { parent: g }), sun: createSun(k, { parent: g, r: 0.16 }), P: PLANETS.map((_, i) => ({ b: k.ball({ parent: g, r: SIZE[i], color: LOOK[i], shadow: 0 }), o: k.curve({ parent: g, max: 124, width: 1.1, color: DIM }) })), you: k.ball({ parent: g, r: 0.15, color: MAIN, shadow: 0 }), yo: k.curve({ parent: g, max: 124, width: 2.2, color: MAIN }), v: k.vector(GOOD, 0.045, g), w: k.vector(PULLS, 0.045, g) }));
    C.on('cannon', (g) => ({ stars: createStars(k, { parent: g }), earth: createGlobe(k, { parent: g }), hill: k.solid(new THREE.ConeGeometry(0.17, 1, 6), { parent: g, color: '--c-south', rough: 0.9 }), gun: k.rod({ parent: g, r: 0.045, color: '--ink-dim' }), ghosts: Array.from({ length: 4 }, () => k.curve({ parent: g, max: 740, width: 1.1, color: DIM })), way: k.curve({ parent: g, max: 740, width: 1.6, color: MAIN }), trail: k.curve({ parent: g, max: 1210, width: 3, color: MAIN }), ball: k.ball({ parent: g, r: 0.1, color: '--c-E', shadow: 0 }), w: k.vector(PULLS, 0.045, g), v: k.vector(GOOD, 0.045, g) }));
    const ring = (r) => samples(0, TAU, 121).flatMap((q) => [r * Math.cos(q), r * Math.sin(q), 0]);
    k.keep({ theme() { painted = ''; } });
    const draw = {
      areas(S, t) {
        const { e } = state, N = Math.round(state.n / 2) * 2, b = Math.sqrt(1 - e * e), U = 2.75, P = (x, y, z = 0) => [(x + e) * U, y * U, z], key = `${e}|${N}`, T = t / 12, p = onOrbit(1, e, TAU * T), now = Math.floor(T * N) % N;
        if (painted !== `${key}|${now}`) { painted = `${key}|${now}`; const A = rgb(SIG), B = rgb(MAIN), W = 1.05, H = 1.02; S.pie.place(-W * U, W * U, -H * U, H * U); S.pie.paint((i, j, c) => { const x = -W + 2 * W * (i + 0.5) / 440, y = -H + 2 * H * (j + 0.5) / 300; if (x * x + (y / b) ** 2 > 1) return 0; const s = Math.floor(meanAnomaly(Math.atan2(y, x - e), e) / TAU * N) % N, q = s % 2 ? A : B; c[0] = q[0]; c[1] = q[1]; c[2] = q[2]; return s === now ? 0.8 : 0.3; }); }
        S.rim.set(samples(0, TAU, 220).flatMap((q) => P(Math.cos(q) - e, b * Math.sin(q)))); S.sun.set(...P(0, 0, 0.2)); const q = P(p.x, p.y, 0.3); S.pl.set(...q); S.ray.set([...P(0, 0, 0.1), ...P(p.x, p.y, 0.1)]); const n = onOrbit(1, e, TAU * T + 0.004), d = [n.x - p.x, n.y - p.y, 0], L = Math.min(2.4, p.v * KMS / 30 * 0.8); S.v.set(q, d, L); const dl = Math.hypot(d[0], d[1]) || 1; k.say('v', `${fmt(p.v * KMS)} km/s`, q[0] + d[0] / dl * (L + 0.35), q[1] + d[1] / dl * (L + 0.3), 0.5, GOOD); k.say('s', 'Sun', P(0, 0)[0], -0.42, 0.3);
        k.say('f', e > 0.05 ? 'near: fast' : '', P(1 - e, 0)[0] + 0.7, -0.35, 0.3); k.say('g', e > 0.05 ? 'far: slow' : '', P(-1 - e, 0)[0] - 0.65, -0.35, 0.3);
        const A = once('A', key, () => sectorAreas(1, e, N, 800)), ts = samples(0, 1, 200), vs = ts.map((u) => onOrbit(1, e, TAU * u).v * KMS); plots.speed.draw({ xlim: [0, 1], ylim: [0, Math.max(...vs) * 1.1], cursor: T, series: [{ x: ts, y: vs, color: GOOD, label: 'speed (km/s) vs time (years)' }] });
        hud.set('a', `Every slice lasts ${fmt(365.25 / N)} days and covers ${fmt(A[0])} AU²: this one, the next one, all ${N}`, 'good'); hud.set('b', `Nearest ${fmt(1 - e)} AU at ${fmt(onOrbit(1, e, 0).v * KMS)} km/s, farthest ${fmt(1 + e)} AU at ${fmt(onOrbit(1, e, Math.PI).v * KMS)} km/s: distance × speed is the same at both.`);
      },
      third(S, t) {
        const { a, M } = state, Tu = periodYears(a, M), U = 2.7 / Math.max(a, 1), yrs = 2 * Math.max(Tu, 1) * t / 12, vy = TAU * a / Tu * KMS, big = Math.max(Tu, 1);
        S.P.forEach(({ b, o }, i) => { const p = PLANETS[i], T = p.T / Math.sqrt(M), on = p.a * U < 5 && p.a * U > 0.3 && T > big / 14 && Math.abs(p.a / a - 1) > 0.04; b.show(on); o.object.visible = on; k.say(`n${i}`, ''); if (!on) return; const q = TAU * yrs / T + i; o.set(ring(p.a * U)); b.set(p.a * U * Math.cos(q), p.a * U * Math.sin(q), 0.1); k.say(`n${i}`, p.name, p.a * U * Math.cos(q), p.a * U * Math.sin(q) + SIZE[i] + 0.2, 0.3); });
        S.sun.mesh.scale.setScalar(Math.cbrt(M)); S.sun.set(0, 0, 0); const q = TAU * yrs / Tu + 1.2, c = [a * U * Math.cos(q), a * U * Math.sin(q), 0.2]; S.yo.set(ring(a * U)); S.you.set(...c); S.v.set(c, [-Math.sin(q), Math.cos(q), 0], clamp(vy / 30, 0.25, 1.6)); S.w.set(c, [-Math.cos(q), -Math.sin(q), 0], clamp(0.6 * M / (a * a), 0.12, 0.9)); k.say('y', `your planet: ${fmt(Math.floor(yrs / Tu * 10) / 10, 2)} laps`, c[0], c[1] - 0.42, 0.4, MAIN); k.say('t', `${fmt(yrs, 3)} years`, -4.6, 2.5, 0);
        const xm = Math.max(2, a * 1.4), as = samples(0.02, xm, 160); plots.law.draw({ xlim: [0, xm], cursor: a, series: [{ x: as, y: as.map((x) => periodYears(x, M)), color: MAIN, label: 'period (years) vs distance (AU)' }], markers: M === 1 ? PLANETS.filter((p) => p.a < xm).map((p) => ({ x: p.a, y: p.T, color: SIG, r: 4 })) : [] });
        hud.set('a', `${fmt(a)} AU from ${M === 1 ? 'the Sun' : `a star of ${fmt(M)} Suns`}: one lap takes ${fmt(Tu)} years${Tu < 1 ? ` (${fmt(Tu * 365.25)} days)` : ''}, at ${fmt(vy)} km/s`, 'good'); hud.set('b', `T = √(a³ / M) = √(${fmt(a)}³ / ${fmt(M)}) = ${fmt(Tu)} years (a in AU, M in Suns). Arrows: speed green, pull of the star purple. Sizes not to scale.`);
      },
      cannon(S, t) {
        const r0 = RE + state.h, F = once('F', `${state.v}|${state.h}`, () => fly(r0, state.v)), { c, P, tEnd } = F, U = 1.12 / RE, cy = 0.45, at = (x, y, z = 0.25) => [y * U, x * U + cy, z], show = (p) => Math.abs(p[1] * U) < 5.9 && Math.abs(p[0] * U + cy) < 3.4;
        S.earth.set(0, cy, 0, RE * U, 0.1 + t * 0.02); S.hill.mesh.scale.set(1, state.h * U + 0.14, 1); S.hill.set(0, cy + RE * U + (state.h * U) / 2 - 0.07, 0); const top = at(r0, 0); S.gun.between([-0.14, top[1], 0.25], [0.12, top[1], 0.25]);
        const G = once('G', `${state.h}`, () => [4500, 6500, Math.sqrt(MU / r0), 9000].map((v) => cannon(r0, v).path)); G.forEach((p, i) => { const s = p.filter(show); S.ghosts[i].set(s.flatMap(([x, y]) => at(x, y, 0.1))); S.ghosts[i].object.material.transparent = true; S.ghosts[i].object.material.opacity = 0.45; }); const w = c.path.filter(show); S.way.set(w.flatMap(([x, y]) => at(x, y, 0.15))); S.way.object.material.transparent = true; S.way.object.material.opacity = 0.5;
        const hit = c.kind === 'falls back', tt = clamp((t - 0.4) / (hit ? 6 : 11)) * tEnd, j = Math.min(P.length - 1, Math.max(1, P.findIndex((p) => p[2] >= tt) < 0 ? P.length - 1 : P.findIndex((p) => p[2] >= tt))), done = P.slice(0, j + 1).filter(show), p = P[j], q0 = P[j - 1], b = at(p[0], p[1], 0.35), inside = show(p); S.trail.set(done.flatMap(([x, y]) => at(x, y, 0.2))); S.ball.show(inside); const sp = Math.hypot(p[0] - q0[0], p[1] - q0[1]) / (p[2] - q0[2] || 1), r = Math.hypot(p[0], p[1]), stop = hit && j === P.length - 1;
        if (inside) { S.ball.set(...b); S.v.set(b, [p[1] - q0[1], p[0] - q0[0], 0], stop ? 0 : sp / 8000 * 0.8); S.w.set(b, [-p[1], -p[0], 0], 0.75 * (RE / r) ** 2); k.say('v', stop ? 'hits the ground' : `${fmt(sp / 1e3)} km/s`, b[0] + (b[0] > 0 ? 0.75 : -0.75), b[1] + 0.35, 0.5, stop ? BAD : GOOD); } else { S.v.set([0, 0, 0], [1, 0, 0], 0); S.w.set([0, 0, 0], [1, 0, 0], 0); k.say('v', ''); }
        k.say('o', `circle: ${fmt(c.vc / 1e3)} km/s`, 0, cy - r0 * U - 0.2, 0.3); plots.alt.draw({ xlim: [0, tEnd / 60], cursor: tt / 60, series: [{ x: P.map((q) => q[2] / 60), y: P.map((q) => (Math.hypot(q[0], q[1]) - RE) / 1e3), color: MAIN, label: 'height (km) vs time (min)' }] });
        hud.set('a', { 'falls back': `At ${fmt(state.v / 1e3)} km/s it falls back to the ground`, 'circular orbit': `At ${fmt(state.v / 1e3)} km/s it falls round and round: a circle, once every ${fmt(c.T / 60)} minutes`, ellipse: `At ${fmt(state.v / 1e3)} km/s it climbs to ${fmt((c.ra - RE) / 1e3)} km and comes back: an ellipse of ${fmt(c.T / 60)} minutes` }[c.kind] || `At ${fmt(state.v / 1e3)} km/s it never comes back`, hit ? 'bad' : 'good'); hud.set('b', `From ${fmt(state.h / 1e3)} km: circle √(μ/r) = ${fmt(c.vc / 1e3)} km/s, escape √2 times more = ${fmt(c.vesc / 1e3)} km/s. Eccentricity ${fmt(c.e, 2)}. No air. Purple: gravity.`);
      },
    };
    return C.run(draw, { areas: 12, third: 12, cannon: 12 });
  },
};
