// Earth orbits: falling round a turning globe, the track an orbit leaves on the ground, and the slow turn of its plane.
import * as THREE from 'three';
import { createKit, KITCAMS, fmt, samples } from '../../lib/viz/kit.js';
import { createGlobe, createSatellite } from '../models.js';
import { position, period, visViva, j2Rates, subPoint, RE, WE } from './model.js';

const deg = Math.PI / 180, km = 1e3, TAU = 2 * Math.PI, WAY = '--c-I', GOOD = '--c-v', GRAV = '--c-F', DIM = '--c-ref';

export default {
  id: 'orbits', title: 'Orbits and ground tracks', size: 6, plain: true, cam: 'space', cameras: { ...KITCAMS, space: { pos: [5, -13, 5.5], target: [0, 0, 0] } }, duration: 16,
  defaults: { alt: 420 * km, e: 0, i: 51.6 * deg, raan: 30 * deg, argp: 0, j2: true },
  cases: [
    { id: 'orbit', label: 'Orbit', idea: 'A satellite is falling all the time. It also moves sideways so fast that it keeps missing the Earth. The higher it is, the weaker the pull and the slower it goes.', plots: ['alt'], set: { i: 0, raan: 235 * deg, j2: false }, examples: [
      { id: 'high', label: 'Higher: slower', controls: ['alt'], set: { alt: 5000 * km } },
      { id: 'geo', label: 'Geostationary: one day', controls: ['alt'], set: { alt: 35786 * km } },
      { id: 'ellipse', label: 'Elliptical', controls: ['e'], set: { alt: 12000 * km, e: 0.4, i: 30 * deg } },
      { id: 'molniya', label: 'Molniya: apogee over the north', controls: ['e', 'i'], set: { alt: 20230 * km, e: 0.74, i: 63.4 * deg, argp: 270 * deg } },
    ] },
    { id: 'inclined', label: 'Inclination', idea: 'The orbit stays still in space while the Earth turns under it. So every lap crosses the ground a little further west, and the satellite draws waves on the map.', plots: ['track'], set: { j2: false }, examples: [
      { id: 'polar', label: 'Polar: every latitude', controls: ['i'], set: { alt: 700 * km, i: 90 * deg } },
      { id: 'retro', label: 'Retrograde: i > 90°', controls: ['i'], set: { i: 140 * deg } },
    ] },
    { id: 'j2', label: 'Bulge (J2)', idea: 'The Earth is a little fat at the equator. The extra mass tugs a tilted orbit sideways, and like a spinning top the whole orbit slowly turns instead of tipping over.', plots: ['drift'], set: { alt: 800 * km, i: 98.6 * deg }, examples: [
      { id: 'sso-off', label: 'Same, bulge off', controls: ['j2'], set: { j2: false } },
      { id: 'iss-j2', label: 'The ISS plane turns west', controls: ['i', 'alt'], set: { alt: 420 * km, i: 51.6 * deg } },
    ] },
  ],
  controls: [
    { title: 'Orbit', items: [
      { id: 'alt', label: 'Altitude', unit: 'km', k: 1e-3, min: 200 * km, max: 40000 * km, log: true, show: (s) => s.case !== 'j2' }, { id: 'i', label: 'Tilt to the equator', unit: '°', k: 1 / deg, min: 0, max: Math.PI, step: 0.1 * deg, show: (s) => s.case !== 'orbit' }, { id: 'j2', label: 'Earth’s bulge', type: 'check', show: (s) => s.case === 'j2' },
    ] },
    { title: 'More: shape and position', fold: true, items: [
      { id: 'e', label: 'Eccentricity', unit: '', min: 0, max: 0.8, step: 0.001, show: (s) => s.case === 'orbit' }, { id: 'i', label: 'Tilt to the equator', unit: '°', k: 1 / deg, min: 0, max: Math.PI, step: 0.1 * deg, show: (s) => s.case === 'orbit' }, { id: 'alt', label: 'Altitude', unit: 'km', k: 1e-3, min: 200 * km, max: 40000 * km, log: true, show: (s) => s.case === 'j2' },
      { id: 'raan', label: 'Where it crosses the equator Ω', unit: '°', k: 1 / deg, min: 0, max: TAU, step: deg }, { id: 'argp', label: 'Where the lowest point is ω', unit: '°', k: 1 / deg, min: 0, max: TAU, step: deg, show: (s) => s.case === 'orbit' },
    ] },
  ],
  plots: ['alt', 'track', 'drift'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { ground: false }), C = k.cases();
    const make = (g) => ({ earth: createGlobe(k, { parent: g }), way: k.curve({ parent: g, max: 260, width: 2.4, color: WAY }), old: k.curve({ parent: g, max: 260, width: 1.4, color: DIM }), sat: k.keep(createSatellite(g)), v: k.vector(GOOD, 0.045, g), w: k.vector(GRAV, 0.045, g), eq: k.curve({ parent: g, max: 130, width: 1.4, color: DIM }), pole: k.rod({ parent: g, r: 0.02, color: '--ink-dim' }), foot: k.curve({ parent: g, max: 1500, width: 2.6, color: '--c-E' }), beam: k.curve({ parent: g, max: 2, width: 1.4, color: '--c-E' }), plane: new THREE.Mesh(new THREE.CircleGeometry(1, 72), k.mat(WAY, 0.12)) });
    C.on('orbit inclined j2', (g) => { const S = make(g); g.add(S.plane); return S; });
    const els = () => { const a = RE + state.alt; return { a, e: Math.min(state.e, 0.95 * (1 - RE * 1.02 / a) + 1e-9), i: state.i, raan: state.raan, argp: state.argp }; };
    // the scene in units: the largest distance of the orbit fits; the globe keeps at least a readable size
    const base = (S, o, turn) => { const U = Math.min(2.05 / RE, 3.6 / (o.a * (1 + o.e))), R = RE * U; S.earth.set(0, 0, 0, R, turn); S.pole.between([0, 0, -R * 1.25], [0, 0, R * 1.25]); k.say('n', 'north', 0, 0, R * 1.25 + 0.2); S.eq.set(samples(0, TAU, 129).flatMap((a) => [1.006 * R * Math.cos(a), 1.006 * R * Math.sin(a), 0])); return U; };
    const ring = (o, U) => samples(0, period(o.a), 240).flatMap((t) => position(o, t).map((x) => x * U));
    const behind = (p, R) => { const c = ctx.stage.camera.position, d = c.clone().normalize(), P = new THREE.Vector3(...p), al = P.dot(d); return al < 0 && P.addScaledVector(d, -al).length() < R; };
    const draw = {
      orbit(S, t) {
        const o = els(), T = period(o.a), tau = T * t / 8, U = base(S, o, WE * tau), p = position(o, tau), q = position(o, tau + T * 1e-4), P = p.map((x) => x * U), r = Math.hypot(...p), v = visViva(r, o.a), d = q.map((x, i) => x - p[i]), dl = Math.hypot(...d), R = RE * U; S.way.set(ring(o, U)); S.old.object.visible = S.foot.object.visible = S.beam.object.visible = S.plane.visible = false; S.sat.set(...P, 0.3, Math.atan2(d[1], d[0])); const L = v / 7700 * 1.1, G = 1.1 * (RE / r) ** 2; S.v.set(P, d, L); S.w.set(P, P.map((x) => -x), Math.min(G, r * U - 0.1)); const hide = behind(P, R); k.say('v', hide ? '' : `${fmt(v / 1e3)} km/s`, ...P.map((x, i) => x + d[i] / dl * (L + 0.4)), GOOD); k.say('w', hide || G < 0.15 ? '' : 'pull', ...P.map((x) => x * (1 - (G * 0.6) / Math.hypot(...P))), GRAV);
        const ts = samples(0, 2 * T, 160), un = T > 2 * 3600 ? [3600, 'h'] : [60, 'min']; plots.alt.draw({ xlim: [0, 2 * T / un[0]], cursor: tau / un[0], ylim: [0, 8 * Math.ceil(visViva(o.a * (1 - o.e), o.a) / 8e3)], series: [{ x: ts.map((x) => x / un[0]), y: ts.map((x) => visViva(Math.hypot(...position(o, x)), o.a) / 1e3), color: GOOD, label: `speed (km/s) vs time (${un[1]})` }] });
        hud.set('a', Math.abs(T / 86164 - 1) < 0.01 && o.e < 0.01 && o.i < 0.05 ? 'One lap a day, like the Earth: it hangs over the same place for ever' : `One lap takes ${T > 7200 ? `${fmt(T / 3600)} hours` : `${fmt(T / 60)} minutes`}. Now ${fmt((r - RE) / 1e3)} km high at ${fmt(v / 1e3)} km/s`, 'good'); hud.set('b', o.e > 0.01 ? `Lowest ${fmt((o.a * (1 - o.e) - RE) / 1e3)} km, highest ${fmt((o.a * (1 + o.e) - RE) / 1e3)} km: fast when low, slow when high. Shown ${fmt(T / 8, 2)} times faster.` : `Speed = √(μ / r) = √(3.986 × 10¹⁴ / ${fmt(o.a)}) = ${fmt(v)} m/s. Pull there: ${fmt(9.82 * (RE / r) ** 2)} m/s². Shown ${fmt(T / 8, 2)} times faster.`);
      },
      inclined(S, t) {
        const o = els(), T = period(o.a), laps = 5, tau = laps * T * t / 20, turn = WE * tau, U = base(S, o, turn), p = position(o, tau), P = p.map((x) => x * U), R = RE * U; S.way.set(ring(o, U)); S.old.object.visible = S.plane.visible = false; S.foot.object.visible = S.beam.object.visible = true; S.sat.set(...P, 0.24); S.v.set(P, [0, 0, 1], 0); S.w.set(P, [0, 0, 1], 0); S.beam.set([...P, ...P.map((x) => x * R / Math.hypot(...P))]);
        const n = Math.max(2, Math.ceil(280 * laps * t / 20)), g = [], tr = { x: [], y: [] }; for (let i = 0; i <= n; i++) { const s = tau * i / n, b = subPoint(position(o, s), s), l = b.lon + turn, c = 1.008 * R * Math.cos(b.lat); g.push(c * Math.cos(l), c * Math.sin(l), 1.008 * R * Math.sin(b.lat)); if (tr.x.length && Math.abs(b.lon / deg - tr.x.at(-1)) > 180) { tr.x.push(NaN); tr.y.push(NaN); } tr.x.push(b.lon / deg); tr.y.push(b.lat / deg); } S.foot.set(g); const b = subPoint(p, tau), shift = WE * T / deg;
        plots.track.draw({ xlim: [-180, 180], ylim: [-90, 90], series: [{ x: tr.x, y: tr.y, color: '--c-E', label: 'latitude (°) vs longitude (°): the same track on a flat map' }], markers: [{ x: b.lon / deg, y: b.lat / deg, color: WAY, r: 5 }] });
        const top = Math.min(o.i, Math.PI - o.i) / deg; hud.set('a', `One lap takes ${fmt(T / 60)} minutes. Meanwhile the Earth turns ${fmt(shift)}°, so each lap passes ${fmt(shift)}° further west`, 'good'); hud.set('b', `It never goes beyond ${fmt(top)}° north or south: the tilt of its orbit${o.i > Math.PI / 2 ? ' (it runs against the Earth’s rotation)' : ''}. Lap ${Math.min(laps, Math.floor(laps * t / 20) + 1)} of ${laps}, ${fmt(T / 4, 2)} times faster.`);
      },
      j2(S, t) {
        const o = { ...els(), e: 0 }, rate = state.j2 ? j2Rates(o.a, 0, o.i).dOmega : 0, days = 90 * t / 14, oN = { ...o, raan: o.raan + rate * days * 86400 }, T = period(o.a), U = base(S, o, t * 0.8), R = RE * U; S.old.object.visible = S.plane.visible = true; S.foot.object.visible = S.beam.object.visible = false; S.old.set(ring(o, U)); S.way.set(ring(oN, U)); S.plane.scale.setScalar(o.a * U); S.plane.rotation.set(oN.i, 0, oN.raan, 'ZYX'); const p = position(oN, T * t / 3.5).map((x) => x * U); S.sat.set(...p, 0.24); S.v.set(p, [0, 0, 1], 0); S.w.set(p, [0, 0, 1], 0);
        // on the equator plane: how far the crossing point has moved
        const r = o.a * U * 1.18, a0 = o.raan, a1 = oN.raan; S.eq.set([...samples(0, TAU, 90).flatMap((a) => [1.006 * R * Math.cos(a), 1.006 * R * Math.sin(a), 0])]); k.say('d', `day ${Math.round(days)}`, r * Math.cos(a1), r * Math.sin(a1), 0.1, WAY); k.say('z', 'day 0', r * Math.cos(a0) * 1.02, r * Math.sin(a0) * 1.02, -0.3); if (Math.abs(a1 - a0) * r < 0.7) k.say('z', '');
        const per = (i) => j2Rates(o.a, 0, i).dOmega * 86400 / deg, is = samples(0, 180, 120); plots.drift.draw({ xlim: [0, 180], cursor: o.i / deg, series: [{ x: is, y: is.map((q) => per(q * deg)), color: WAY, label: 'turn of the orbit (° per day) vs tilt (°)' }, { x: [0, 180], y: [0.9856, 0.9856], color: GOOD, dash: [5, 4], label: 'keeps up with the Sun' }] });
        const w = rate * 86400 / deg, sso = Math.abs(w - 0.9856) < 0.03; hud.set('a', !state.j2 ? 'A perfectly round Earth: the orbit keeps its place for ever' : sso ? `It turns ${fmt(w)}° a day, exactly as the Earth goes round the Sun: it always passes at the same local hour` : `The orbit turns ${fmt(Math.abs(w))}° a day towards the ${w < 0 ? 'west' : 'east'}: a full circle in ${fmt(360 / Math.abs(w))} days`, 'good'); hud.set('b', 'The equator bulges by only 21 km out of 6378, but it never stops pulling. Grey: the orbit on day 0. The satellite is slowed down: it really does about 14 laps a day.');
      },
    };
    return C.run(draw, { orbit: 16, inclined: 20, j2: 14 });
  },
};
