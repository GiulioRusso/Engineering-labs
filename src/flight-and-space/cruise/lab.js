// Cruise flight: a balloon that climbs through the standard atmosphere, a glide with the engine off, and two jets that
// leave with the same fuel.
import * as THREE from 'three';
import { createKit, KITCAMS, clamp, smooth, fmt, samples } from '../../lib/viz/kit.js';
import { createAircraft, createGlobe, onGlobe, createAir } from '../models.js';
import { isa, sound, CRAFT, glide, bestGlideV, minSinkV, speedToFly, breguet, endurance } from './model.js';

const HOT = '--c-north', AIR = '--c-B', MAIN = '--c-I', GOOD = '--c-v', DIM = '--c-ref', deg = Math.PI / 180, Z0 = -2.6, U = 5.4 / 20000, N = 900, RAD = 2.5, HOME = [12, 42];
const REF = { LD: 18, c: 0.55, ff: 0.35, Vc: 240 };
// a great circle from home, first towards the north-west
const A = new THREE.Vector3(...onGlobe(...HOME)), B = new THREE.Vector3(...onGlobe(-74, 41)); B.addScaledVector(A, -B.dot(A)).normalize();
const route = (km, r = 1) => { const a = km / 6371; return [0, 1, 2].map((i) => r * (A.getComponent(i) * Math.cos(a) + B.getComponent(i) * Math.sin(a))); };
const turned = ([x, y, z], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];

export default {
  id: 'cruise', title: 'Cruise flight', size: 6, plain: true, cam: 'flat', cameras: { ...KITCAMS, coast: { pos: [0, -16, 3.2], target: [0, 0, 0] }, globe: { pos: [0, -14, 4.5], target: [0, 0, 0] } }, duration: 10,
  defaults: { h: 11000, craft: 'trainer', V: 37, hg: 1500, wind: 0, ...REF },
  cases: [
    { id: 'atmosphere', label: 'Standard atmosphere', idea: 'Air is pressed together by the weight of the air above it. Climb, and there is less air above: it presses less, it is thinner, and a closed balloon swells.', plots: ['air'], examples: [
      { id: 'everest', label: 'Top of Everest', controls: ['h'], set: { h: 8849 } },
      { id: 'airliner', label: 'Airliner cruise: 11 km', controls: ['h'], set: { h: 11000 } },
      { id: 'concorde', label: 'Concorde: 18 km', controls: ['h'], set: { h: 18000 } },
    ] },
    { id: 'glide', label: 'Gliding', cam: 'coast', idea: 'With the engine off, an aircraft pays for its drag with height. At one speed it goes furthest; slower or faster, it lands sooner.', plots: ['ratio'], examples: [
      { id: 'sailplane', label: 'A sailplane: 1 in 38', controls: ['V'], set: { craft: 'glider', V: 28 } },
      { id: 'slow', label: 'Slower: minimum sink', controls: ['V'], set: { V: 28.3 } },
      { id: 'fast', label: 'Too fast', controls: ['V'], set: { V: 60 } },
      { id: 'wind', label: 'Into a 10 m/s headwind', controls: ['wind', 'V'], set: { wind: 10, V: 37 } },
      { id: 'stf', label: 'Headwind: fly faster', controls: ['wind', 'V'], set: { wind: 10, V: 40.4 } },
    ] },
    { id: 'range', label: 'Range (Breguet)', cam: 'globe', idea: 'How far a jet goes depends on its speed, its wings, its engine and its fuel. As the tanks empty it gets lighter, so every tonne of fuel carries it further than the one before.', plots: ['range'], examples: [
      { id: 'fuel', label: 'Half the take-off weight in fuel', controls: ['ff'], set: { ff: 0.5 } },
      { id: 'fighter', label: 'A fighter: L/D 8', controls: ['LD'], set: { LD: 8, c: 0.8, Vc: 250, ff: 0.3 } },
      { id: 'clean', label: 'A cleaner wing: L/D 25', controls: ['LD'], set: { LD: 25 } },
    ] },
  ],
  controls: [
    { title: 'Balloon', show: (s) => s.case === 'atmosphere', items: [{ id: 'h', label: 'Climb to', unit: 'km', k: 1e-3, min: 500, max: 20000, step: 50 }] },
    { title: 'Glide, engine off', show: (s) => s.case === 'glide', items: [{ id: 'V', label: 'Airspeed', unit: 'm/s', min: 18, max: 70, step: 0.1 }, { id: 'craft', label: 'Aircraft', type: 'select', options: Object.entries(CRAFT).map(([k, v]) => [k, v.label]) }] },
    { title: 'More: height and wind', fold: true, show: (s) => s.case === 'glide', items: [{ id: 'hg', label: 'Starting height', unit: 'm', min: 200, max: 3000, step: 50 }, { id: 'wind', label: 'Headwind', unit: 'm/s', min: -10, max: 15, step: 0.5 }] },
    { title: 'Jet', show: (s) => s.case === 'range', items: [{ id: 'ff', label: 'Fuel share of take-off weight', unit: '%', k: 100, min: 0.05, max: 0.55, step: 0.005 }, { id: 'LD', label: 'Lift / drag', unit: '', min: 5, max: 30, step: 0.5 }] },
    { title: 'More: engine and speed', fold: true, show: (s) => s.case === 'range', items: [{ id: 'c', label: 'Fuel use per thrust (TSFC)', unit: '/h', min: 0.3, max: 1, step: 0.01 }, { id: 'Vc', label: 'Cruise speed', unit: 'km/h', k: 3.6, min: 120, max: 300, step: 1 }] },
  ],
  plots: ['air', 'ratio', 'range'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: Z0 }), C = k.cases(), css = (v) => ctx.cssVar(v);
    // one dot per equal amount of air: their heights follow the pressure
    const dots = (() => { const top = isa(20000).p, p0 = isa(0).p, out = []; let h = 0; for (let i = 0; i < N; i++) { const p = p0 - (p0 - top) * (i + 0.5) / N; while (isa(h).p > p) h += 5; out.push([((i * 0.754877) % 1) * 11.2 - 5.6, h, i]); } return out; })();
    const snows = [], snowy = (...a) => { const q = k.solid(...a); q.mesh.material.color.set('#eef4fa'); snows.push(q); return q; };
    C.on('atmosphere', (g) => ({ sky: createAir(k, { parent: g }), air: k.bars({ parent: g, n: N, depth: 0.02 }), mount: k.solid(new THREE.ConeGeometry(1.5, 1, 7).rotateX(Math.PI / 2).translate(0, 0, 0.5), { parent: g, color: '--c-south', rough: 0.9 }), snow: snowy(new THREE.ConeGeometry(0.45, 0.3, 7).rotateX(Math.PI / 2).translate(0, 0, 0.86), { parent: g, color: '--ink', rough: 0.9 }), jet: k.keep(createAircraft(g, 'airliner', DIM)), bal: k.solid(new THREE.SphereGeometry(1, 40, 28), { parent: g, color: MAIN }), cord: k.curve({ parent: g, max: 2, width: 1.6, color: '--ink-dim' }), load: k.block({ parent: g, size: [0.2, 0.2, 0.18], color: '--c-south' }), ruler: k.curve({ parent: g, max: 40, width: 1.6, color: DIM }), trop: k.curve({ parent: g, max: 2, width: 1.4, color: GOOD }) }));
    C.on('glide', (g) => ({ trainer: k.keep(createAircraft(g)), glider: k.keep(createAircraft(g, 'glider')), gt: k.keep(createAircraft(g, 'trainer', GOOD)), gg: k.keep(createAircraft(g, 'glider', GOOD)), path: k.curve({ parent: g, max: 4, width: 2.6, color: MAIN }), done: k.curve({ parent: g, max: 4, width: 3.4, color: MAIN }), best: k.curve({ parent: g, max: 4, width: 2, color: GOOD }), tick: k.curve({ parent: g, max: 80, width: 1.6, color: DIM }), p1: k.rod({ parent: g, r: 0.03, color: MAIN }), p2: k.rod({ parent: g, r: 0.03, color: GOOD }), hgt: k.curve({ parent: g, max: 4, width: 1.6, color: DIM }) }));
    C.on('range', (g) => ({ globe: createGlobe(k, { parent: g }), jet: k.keep(createAircraft(g, 'airliner')), way: k.curve({ parent: g, max: 300, width: 3.4, color: MAIN }), ref: k.curve({ parent: g, max: 300, width: 1.8, color: DIM }), end: k.ball({ parent: g, r: 0.09, color: DIM, shadow: 0 }), home: k.ball({ parent: g, r: 0.08, color: GOOD, shadow: 0 }), tank: k.box({ parent: g, color: DIM, opacity: 0.05 }), dry: k.block({ parent: g, color: DIM }), fuel: k.block({ parent: g, color: MAIN }) }));
    k.keep({ theme() { snows.forEach((q) => q.mesh.material.color.set('#eef4fa')); } });
    const draw = {
      atmosphere(S, t) {
        const h = state.h * smooth(t / 5), Q = isa(h), Q0 = isa(0), z = (q) => Z0 + q * U, a = 0.026, r = 0.27 * Math.cbrt((Q0.p / Q.p) * (Q.T / Q0.T)), x = 0.4 + 0.08 * Math.sin(t), cz = z(h) + 0.45 + r;
        S.sky.paint('atm', [-5.8, 5.8, Z0 - 0.35, Z0 + 20900 * U], (_, q) => (q - Z0) / U); const c0 = css(AIR), hot = css(MAIN);
        dots.forEach(([dx, dh, i]) => { let px = dx + 0.07 * Math.sin(3.1 * t + i * 2.4), pz = z(dh) + 0.07 * Math.sin(3.7 * t + i * 1.7); const ex = px - x, ez = pz - cz, d = Math.hypot(ex, ez) || 1; if (d < r + 0.05) { px = x + ex / d * (r + 0.05); pz = cz + ez / d * (r + 0.05); } S.air.set(i, px, 0.4, a * 2, a * 2, c0, Math.max(Z0, pz), 0.02); }); S.air.done(N);
        S.mount.mesh.scale.set(1, 0.4, 8849 * U); S.mount.set(-4, 0.3, Z0); S.snow.mesh.scale.set(1, 0.42, 8849 * U * 0.96); S.snow.set(-4, 0.2, Z0 + 0.06); S.jet.set(3.9, -0.5, z(11000), { size: 0.42 }); k.say('ev', 'Everest 8.8 km', -4, 0, z(8849) + 0.22); k.say('jet', 'airliners 11 km', 3.9, 0, z(11000) + 0.35);
        S.bal.mesh.scale.setScalar(r); S.bal.set(x, -1, cz); S.load.set(x, -1, z(h) + 0.09); S.cord.set([x, -1, cz - r, x, -1, z(h) + 0.18]); k.say('b', `${fmt(h / 1000)} km`, x + r + 0.45, -1, cz, MAIN);
        const s = []; for (let q = 0; q <= 20000; q += 1000) s.push(-5.8, 0, z(q), -5.8 + (q % 5000 ? 0.1 : 0.22), 0, z(q)); S.ruler.segments([-5.8, 0, Z0, -5.8, 0, z(20000), ...s]); for (const q of [0, 5, 10, 15, 20]) k.say(`r${q}`, `${q} km`, -6.15, 0, z(q * 1000)); S.trop.segments([-5.8, 0, z(11000), 5.8, 0, z(11000)]); k.say('tr', 'above here it gets no colder', -1.6, 0, z(11000) + 0.18, GOOD);
        const hs = samples(0, 20000, 120), P = (f) => hs.map((q) => 100 * f(isa(q))); plots.air.draw({ xlim: [0, 20], ylim: [0, 105], cursor: h / 1000, series: [{ x: hs.map((q) => q / 1e3), y: P((q) => q.p / Q0.p), color: AIR, label: 'pressure (% of sea level) vs altitude (km)' }, { x: hs.map((q) => q / 1e3), y: P((q) => q.rho / Q0.rho), color: GOOD, label: 'density' }, { x: hs.map((q) => q / 1e3), y: P((q) => q.T / Q0.T), color: HOT, label: 'temperature (kelvin)' }] });
        hud.set('a', `At ${fmt(h / 1000)} km: ${fmt(Q.T - 273.15)} °C, pressure ${fmt(Q.p / 100)} hPa (${fmt(100 * Q.p / Q0.p)} % of sea level). The balloon is ${fmt((Q0.p / Q.p) * (Q.T / Q0.T))} times bigger`, 'good'); hud.set('b', `Air density ${fmt(Q.rho)} kg/m³: at the same speed a wing makes ${fmt(100 * Q.rho / Q0.rho)} % of its sea-level lift. Speed of sound ${fmt(sound(h))} m/s. Each dot is the same amount of air.`);
      },
      glide(S, t) {
        const P = CRAFT[state.craft], { V, hg, wind } = state, g = glide(P, V, 0, wind), s2f = speedToFly(P, wind), dist = Math.max(0, hg * g.ground), db = hg * s2f.ratio, base = Z0 + 0.06, step = [1, 2, 5, 10, 20].find((q) => Math.max(dist, db) / 1e3 / q < 9), X = 9.6 / Math.max(dist, db), H = (1.2 + 2.4 * hg / 3000) / hg, x0 = -4.9, near = Math.abs(V - s2f.V) < 1, T = Math.max(hg / g.sink, near ? 0 : hg / glide(P, s2f.V).sink), tau = T * clamp(t / 8.6);
        const at = (v, sink, gr) => { const s = Math.min(1, tau * sink / hg); return [x0 + s * hg * gr * X, base + hg * H * (1 - s)]; }, p = at(V, g.sink, g.ground), q = at(s2f.V, glide(P, s2f.V).sink, s2f.ratio), sail = state.craft === 'glider', sz = 0.5, pt = (pz) => ({ size: sz, spin: 0, pitch: pz > base + 0.02 ? -Math.atan(H / X / Math.max(4, g.ground)) * 0.6 : 0 });
        const mine = sail ? S.glider : S.trainer, ghost = sail ? S.gg : S.gt; (sail ? S.trainer : S.glider).group.visible = false; (sail ? S.gt : S.gg).group.visible = false; mine.set(p[0], 0, p[1] + 0.16, pt(p[1])); ghost.group.visible = !near; if (!near) { ghost.set(q[0], 0.9, q[1] + 0.16, pt(q[1])); ghost.opacity(0.5); }
        S.path.set([x0, 0, base + hg * H, x0 + dist * X, 0, base]); S.path.object.material.transparent = true; S.path.object.material.opacity = 0.35; S.done.set([x0, 0, base + hg * H, p[0], 0, p[1]]); S.best.object.visible = !near; S.best.set([x0, 0.9, base + hg * H, x0 + db * X, 0.9, base]); const s = []; for (let d = 0; d * 1e3 * X < 10.6; d += step) { s.push(x0 + d * 1e3 * X, -0.9, Z0 + 0.01, x0 + d * 1e3 * X, -0.4, Z0 + 0.01); k.say(`k${d / step}`, `${d} km`, x0 + d * 1e3 * X, -1.4, Z0); } for (let i = s.length / 6; i < 12; i++) k.say(`k${i}`, ''); S.tick.segments([x0, -0.9, Z0 + 0.01, x0 + 10.6, -0.9, Z0 + 0.01, ...s]);
        S.p1.between([x0 + dist * X, 0, Z0], [x0 + dist * X, 0, Z0 + 0.8]); S.p2.show(!near); if (!near) S.p2.between([x0 + db * X, 0.9, Z0], [x0 + db * X, 0.9, Z0 + 1.2]); k.say('d', `${fmt(dist / 1e3)} km`, x0 + dist * X, 0, Z0 + 1, MAIN); k.say('g', near ? '' : `${fmt(db / 1e3)} km at ${fmt(s2f.V)} m/s`, x0 + db * X, 0.9, Z0 + 1.42, GOOD); S.hgt.segments([x0 - 0.35, 0, base, x0 - 0.35, 0, base + hg * H]); k.say('h', `${fmt(hg)} m`, x0 - 0.75, 0, base + hg * H * 0.55);
        const vs = samples(18, 70, 260).filter((v) => !glide(P, v).stalled); plots.ratio.draw({ xlim: [18, 70], cursor: V, series: [{ x: vs, y: vs.map((v) => glide(P, v, 0, wind).ground), color: MAIN, label: 'metres forward for each metre down vs airspeed (m/s)' }], markers: [{ x: s2f.V, y: s2f.ratio, color: GOOD, r: 5 }] });
        hud.set('a', g.stalled ? `${fmt(V)} m/s is below the stall speed: the wing cannot carry the weight` : near ? `The best speed: ${fmt(g.ground)} m forward for each metre down, ${fmt(dist / 1e3)} km from ${fmt(hg)} m` : `${fmt(g.ground)} m forward for each metre down: ${fmt(dist / 1e3)} km. The best speed gives ${fmt(db / 1e3)} km`, g.stalled ? 'bad' : near ? 'good' : '');
        hud.set('b', `Sinks ${fmt(g.sink)} m/s for ${fmt(hg / g.sink / 60)} minutes. ${wind ? `With ${fmt(Math.abs(wind))} m/s of ${wind > 0 ? 'headwind' : 'tailwind'} the best speed moves from ${fmt(bestGlideV(P))} to ${fmt(s2f.V)} m/s.` : `Slowest sink is at ${fmt(minSinkV(P))} m/s: longest in the air, not furthest.`} Heights drawn ${fmt(H / X, 2)} times bigger.`);
      },
      range(S, t) {
        const { LD, c, ff, Vc } = state, R = breguet(Vc, LD, c, ff) / 1e3, E = endurance(LD, c, ff), R0 = breguet(REF.Vc, REF.LD, REF.c, REF.ff) / 1e3, same = Math.abs(R - R0) < 50, u = clamp(t / 8.4), km = R * u, m = Math.exp(-km * 1e3 * (c / 3600) / (Vc * LD)), cx = -1.5;
        const p0 = route(km), lon = Math.atan2(p0[1], p0[0]), turn = -Math.PI / 2 - lon + 0.12, put = (p, r = 1) => { const q = turned(p, turn); return [cx + q[0] * RAD * r, q[1] * RAD * r, q[2] * RAD * r]; }; S.globe.set(cx, 0, 0, RAD, turn);
        const line = (km1, r) => samples(0, km1, 200).flatMap((q) => put(route(q), r)); S.way.set(line(Math.max(1, km), 1.02)); S.ref.object.visible = S.end.mesh.visible = !same; if (!same) { S.ref.set(line(R0, 1.012)); const e = put(route(R0), 1.02); S.end.set(...e); k.say('ref', e[1] < 0 ? `reference jet: ${fmt(R0)} km` : '', e[0], e[1], e[2] - 0.25); } const o = put(route(0), 1.01); S.home.set(...o); k.say('home', o[1] < 0 ? 'Rome' : '', o[0], o[1], o[2] - 0.2, GOOD);
        const a = put(route(km), 1.05), b = put(route(km + 60), 1.05), n = put(route(km), 1.3); S.jet.set(...a, { size: 0.24 }); const X = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), Z = new THREE.Vector3(n[0] - a[0], n[1] - a[1], n[2] - a[2]).normalize(), Y = new THREE.Vector3().crossVectors(Z, X); S.jet.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); k.say('km', `${fmt(km)} km`, n[0], n[1], n[2] + 0.1, MAIN);
        // the weight as a column: what stays, and the fuel on top
        const x = 3.9, H = 4.2, base = -2.1, w = 0.45, dry = 1 - ff, f = Math.max(0.001, m - dry); S.tank.set(x - w, x + w, -w, w, base, base + H); S.dry.mesh.scale.set(2 * w - 0.02, 2 * w - 0.02, dry * H); S.dry.set(x, 0, base + dry * H / 2); S.fuel.mesh.scale.set(2 * w - 0.02, 2 * w - 0.02, f * H); S.fuel.set(x, 0, base + (dry + f / 2) * H); k.say('w', `weight now ${fmt(100 * m, 2)} %`, x, 0, base + H + 0.3); k.say('f', f * H > 0.2 ? 'fuel' : '', x + 0.85, 0, base + (dry + f / 2) * H, MAIN); k.say('dr', 'aircraft and load', x + 1.25, 0, base + dry * H / 2);
        const fs = samples(0.01, 0.6, 100); plots.range.draw({ xlim: [0, 60], ylim: [0, Math.max(20000, R * 1.2)], cursor: 100 * ff, series: [{ x: fs.map((q) => 100 * q), y: fs.map((q) => breguet(Vc, LD, c, q) / 1e3), color: MAIN, label: 'range (km) vs fuel share of take-off weight (%)' }, { x: fs.map((q) => 100 * q), y: fs.map((q) => Vc / (c / 3600) * LD * q / 1e3), color: DIM, dash: [5, 4], label: 'if it did not get lighter' }], markers: [{ x: 100 * ff, y: R, color: MAIN, r: 5 }] });
        hud.set('a', `It lands after ${fmt(R)} km and ${fmt(E)} hours${same ? '' : `: ${fmt(Math.abs(100 * (R / R0 - 1)), 2)} % ${R > R0 ? 'further' : 'less far'} than the reference jet`}`, R > R0 - 50 ? 'good' : 'bad'); hud.set('b', `Range = V / c × L/D × ln(W₀ / W₁) = ${fmt(Vc * 3.6)} km/h ÷ ${fmt(c)} per hour × ${fmt(LD)} × ln(1 / ${fmt(1 - ff)}) = ${fmt(R)} km.`);
      },
    };
    return C.run(draw, { atmosphere: 10, glide: 10, range: 10 });
  },
};
