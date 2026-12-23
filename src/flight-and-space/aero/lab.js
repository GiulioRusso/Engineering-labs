// Aerodynamics: air parcels and pressure round an airfoil, the two drags of an aircraft in level flight, the runway it
// needs, and what a gust does to it.
import { createKit, KITCAMS, clamp, mix, smooth, fmt, samples } from '../../lib/viz/kit.js';
import { createSkin } from '../../lib/viz/skin.js';
import { createAircraft } from '../models.js';
import { airfoil, streamlines, joukowski, drag, polarSpeeds, groundRoll, SURF, longitudinal, gust, PLANE, isa } from './model.js';

const deg = Math.PI / 180, UP = '--c-B', DOWN = '--c-F', LOAD = '--c-I', GOOD = '--c-v', BAD = '--c-north', DIM = '--c-ref', DT = 0.02, LEFT = -5.6, RW = 1 / 34, SZ = 0.75;
const rot = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

export default {
  id: 'aero', title: 'Aerodynamics of the aeroplane', size: 6, plain: true, cam: 'flat', cameras: { ...KITCAMS, wing: { pos: [6, -14, 3.6], target: [0, 0, 0] }, runway: { pos: [3, -15, 5], target: [0, 0, 0] } }, duration: 10,
  defaults: { alpha: 5, camber: 0.06, thick: 0.1, AR: 7.5, CD0: 0.027, m: 1000, h: 0, V: 45, kind: 'takeoff', mt: 1000, ht: 0, wind: 0, surf: 'dry', cg: 0.25, VH: 0.5, de: 0 },
  cases: [
    { id: 'airfoil', label: 'Airfoil', idea: 'The wing makes the air above it run faster, and faster air presses less. The low pressure on top (blue) sucks the wing up: that is most of the lift.', plots: ['cp'], examples: [
      { id: 'sym', label: 'Symmetric at 0°: no lift', controls: ['alpha'], set: { camber: 0, alpha: 0 } },
      { id: 'camber', label: 'Camber alone lifts', controls: ['camber'], set: { camber: 0.1, alpha: 0 } },
      { id: 'high', label: '12°: a strong suction peak', controls: ['alpha'], set: { alpha: 12 } },
      { id: 'neg', label: 'Below the zero-lift angle', controls: ['alpha'], set: { alpha: -6 } },
    ] },
    { id: 'polar', label: 'Drag polar', cam: 'wing', idea: 'An aircraft pays twice: friction, which grows with speed, and the price of making lift, which grows when it is slow. In between there is a speed where drag is least.', plots: ['drag', 'power'], examples: [
      { id: 'glider', label: 'A long wing: aspect ratio 20', controls: ['AR', 'V'], set: { AR: 20 } },
      { id: 'heavy', label: '40 % heavier', controls: ['m', 'V'], set: { m: 1400 } },
      { id: 'high', label: 'At 4000 m', controls: ['h', 'V'], set: { h: 4000 } },
      { id: 'slow', label: 'Slow: the back side of the curve', controls: ['V'], set: { V: 28 } },
    ] },
    { id: 'takeoff', label: 'Take-off and landing', cam: 'runway', idea: 'On the runway the engine must first give the aircraft enough speed to fly. Anything that raises that speed, or slows the run, makes the runway longer.', plots: ['roll'], examples: [
      { id: 'hot', label: 'A high airfield: 2000 m', controls: ['ht'], set: { ht: 2000 } },
      { id: 'heavy', label: '20 % heavier', controls: ['mt'], set: { mt: 1200 } },
      { id: 'wind', label: '10 m/s headwind', controls: ['wind'], set: { wind: 10 } },
      { id: 'grass', label: 'From grass', controls: ['surf'], set: { surf: 'grass' } },
      { id: 'land', label: 'Landing on a wet runway', controls: ['surf'], set: { kind: 'landing', surf: 'wet' } },
    ] },
    { id: 'stability', label: 'Static stability', idea: 'A gust lifts the nose. If the weight acts in front of the neutral point, the extra lift pushes the nose down again, like the feathers of an arrow. Behind it, the nose keeps rising.', plots: ['gust', 'cm'], examples: [
      { id: 'fwd', label: 'Nose-heavy: very stable', controls: ['cg'], set: { cg: 0.1 } },
      { id: 'aft', label: 'CG near the neutral point', controls: ['cg'], set: { cg: 0.4, de: -3 } },
      { id: 'unstable', label: 'CG behind it: unstable', controls: ['cg'], set: { cg: 0.55 } },
      { id: 'tail', label: 'A smaller tail', controls: ['VH'], set: { VH: 0.25, cg: 0.3 } },
      { id: 'elev', label: 'Up elevator: trims slower', controls: ['de'], set: { de: 4 } },
    ] },
  ],
  controls: [
    { title: 'Airfoil', show: (s) => s.case === 'airfoil', items: [{ id: 'alpha', label: 'Angle of attack α', unit: '°', min: -10, max: 16, step: 0.1 }, { id: 'camber', label: 'Camber (how bent it is)', unit: '', min: 0, max: 0.2, step: 0.005 }] },
    { title: 'More: thickness', fold: true, show: (s) => s.case === 'airfoil', items: [{ id: 'thick', label: 'Thickness', unit: '', min: 0.02, max: 0.25, step: 0.005 }] },
    { title: 'Level flight', show: (s) => s.case === 'polar', items: [{ id: 'V', label: 'Airspeed', unit: 'm/s', min: 26, max: 90, step: 0.5 }] },
    { title: 'More: the aircraft', fold: true, show: (s) => s.case === 'polar', items: [
      { id: 'AR', label: 'Aspect ratio b²/S', unit: '', min: 4, max: 30, step: 0.5 }, { id: 'CD0', label: 'Friction drag C_D0', unit: '', min: 0.012, max: 0.05, step: 0.001 }, { id: 'm', label: 'Mass', unit: 'kg', min: 600, max: 1600, step: 10 }, { id: 'h', label: 'Altitude', unit: 'm', min: 0, max: 6000, step: 50 },
    ] },
    { title: 'Runway', show: (s) => s.case === 'takeoff', items: [{ id: 'kind', label: 'Phase', type: 'segmented', options: [['takeoff', 'Take-off'], ['landing', 'Landing']] }, { id: 'mt', label: 'Mass', unit: 'kg', min: 700, max: 1300, step: 10 }] },
    { title: 'More: airfield and wind', fold: true, show: (s) => s.case === 'takeoff', items: [
      { id: 'ht', label: 'Airfield altitude', unit: 'm', min: 0, max: 3000, step: 50 }, { id: 'wind', label: 'Headwind', unit: 'm/s', min: -5, max: 15, step: 0.5 }, { id: 'surf', label: 'Runway', type: 'select', options: Object.entries(SURF).map(([k, v]) => [k, v.label]) },
    ] },
    { title: 'Balance', show: (s) => s.case === 'stability', items: [{ id: 'cg', label: 'Centre of gravity', unit: '% of wing depth', k: 100, min: 0.05, max: 0.65, step: 0.005 }] },
    { title: 'More: the tail', fold: true, show: (s) => s.case === 'stability', items: [{ id: 'VH', label: 'Tail volume', unit: '', min: 0.15, max: 0.9, step: 0.01, hint: 'tail area × its distance ÷ (wing area × wing depth)' }, { id: 'de', label: 'Elevator (up +)', unit: '°', min: -8, max: 8, step: 0.1 }] },
  ],
  plots: ['cp', 'drag', 'power', 'roll', 'gust', 'cm'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.6 }), C = k.cases(), css = (v) => ctx.cssVar(v), memo = {}, once = (id, key, f) => (memo[id]?.key === key ? memo[id].v : (memo[id] = { key, v: f() }).v);
    const curves = (g, n, o) => Array.from({ length: n }, () => k.curve({ parent: g, max: 430, width: 1.2, ...o }));
    C.on('airfoil', (g) => ({ air: createSkin(k, { parent: g, nu: 26, nv: 120, rest: '--scene' }), wing: createSkin(k, { parent: g, nu: 90, nv: 1 }), rim: k.curve({ parent: g, max: 370, width: 2, color: '--ink' }), lines: curves(g, 15, { color: DIM, width: 1 }), dots: k.bars({ parent: g, n: 330, depth: 0.02 }), L: k.vector(GOOD, 0.07, g) }));
    C.on('polar', (g) => ({ ac: k.keep(createAircraft(g)), gl: k.keep(createAircraft(g, 'glider')), Df: k.vector(UP, 0.07, g), Di: k.vector(GOOD, 0.07, g), T: k.vector(LOAD, 0.07, g), air: curves(g, 16, { color: DIM, width: 1.4 }), tick: k.curve({ parent: g, max: 60, width: 1.2, color: DIM }), curl: curves(g, 2, { color: GOOD, width: 2 }) }));
    C.on('takeoff', (g) => ({ ac: k.keep(createAircraft(g)), road: k.block({ parent: g, size: [1, 1, 0.04], color: '--c-south' }), mark: k.bars({ parent: g, n: 24, depth: 0.05 }), pole: k.rod({ parent: g, r: 0.03, color: GOOD }), flag: k.block({ parent: g, size: [0.5, 0.03, 0.28], color: GOOD }), pole2: k.rod({ parent: g, r: 0.02, color: DIM }), T: k.vector(LOAD, 0.045, g), B: k.vector(BAD, 0.045, g), trail: k.curve({ parent: g, max: 200, width: 1.6, color: LOAD }) }));
    C.on('stability', (g) => ({ ac: k.keep(createAircraft(g)), cg: k.ball({ parent: g, r: 0.13, color: LOAD, shadow: 0 }), np: k.ball({ parent: g, r: 0.11, color: GOOD, shadow: 0 }), Lw: k.vector(UP, 0.06, g), Lt: k.vector(UP, 0.045, g), W: k.vector(DOWN, 0.06, g), wind: curves(g, 9, { color: DIM, width: 1.4 }), line: k.curve({ parent: g, max: 4, width: 1.2, color: DIM }) }));

    const draw = {
      airfoil(S, t) {
        const a = state.alpha * deg, u = 1.32, { A, L, grid } = once('foil', `${state.thick},${state.camber},${state.alpha}`, () => {
          const A = airfoil(state.thick, state.camber, a), L = streamlines(A, a), grid = []; for (let j = 0; j <= 120; j++) for (let i = 0; i <= 26; i++) { const th = -A.beta + 2 * Math.PI * j / 120 + 1e-3, R = A.R * mix(1.001, 2.15, (i / 26) ** 1.5), q = [A.mu[0] + R * Math.cos(th), A.mu[1] + R * Math.sin(th)], v = A.V(q); grid.push([...rot(joukowski(q), -a), clamp((1 - v[0] ** 2 - v[1] ** 2) / 1.5, -1, 1) * (1 - (i / 26) ** 3)]); } return { A, L, grid };
        }), P = (z, y = 0) => [z[0] * u, y, z[1] * u];
        S.air.mold((i, j) => { const [x, z, s] = grid[j * 27 + i]; return [x * u, 0.3, z * u, s]; }); S.air.fade(0.85); const n = A.surf.length - 1, le = A.le; S.wing.mold((i, j) => { const q = i / 90, f = j ? q * le : n - q * (n - le), i0 = Math.min(n - 1, Math.floor(f)), w = f - i0, p = [0, 1].map((c) => mix(A.surf[i0].z[c], A.surf[i0 + 1].z[c], w)); return [...P(rot(p, -a), 0), 0]; }); S.rim.set(A.surf.flatMap((p) => P(rot(p.z, -a), -0.05)));
        const inside = (p) => Math.abs(p[0]) < 5.7 && Math.abs(p[1]) < 3.1; let d = 0; const up = css(LOAD), lo = css('--c-E');
        S.lines.forEach((c, i) => { const l = L[i], q = l.pts.map((z) => rot(z, -a)).filter((z) => inside([z[0] * u, z[1] * u])); c.object.visible = q.length > 1; if (q.length > 1) c.set(q.flatMap((z) => P(z, 0.1))); for (let tau = (t * 0.55) % 1.5; tau < l.ts.at(-1); tau += 1.5) for (const lag of [0, 0.14]) { const v = tau + lag; let m = 1; while (m < l.ts.length && l.ts[m] < v) m++; if (m >= l.ts.length) break; const f = (v - l.ts[m - 1]) / (l.ts[m] - l.ts[m - 1] || 1), z = rot([0, 1].map((c) => mix(l.pts[m - 1][c], l.pts[m][c], f)), -a), p = P(z, -0.1); if (Math.abs(p[0]) < 5.7 && Math.abs(p[2]) < 3.1 && d < 330) S.dots.set(d++, p[0], p[1], 0.085, 0.085, z[1] > rot([0, 0], -a)[1] && i >= 7 ? up : lo, p[2] - 0.04); } }); S.dots.done(d);
        const lift = A.CL * 1.1; S.L.set([rot([A.xle + A.chord / 4, 0], -a)[0] * u, -0.3, 0], [0, 0, Math.sign(lift) || 1], Math.abs(lift) < 0.03 ? 0 : Math.min(2.7, Math.abs(lift) + 0.2)); k.say('L', Math.abs(A.CL) < 0.02 ? 'no lift' : 'lift', rot([A.xle + A.chord / 4, 0], -a)[0] * u + 0.5, 0, Math.sign(lift) * Math.min(2.7, Math.abs(lift) + 0.2) * 0.9 || 0.6, GOOD);
        const xc = (p) => (p.z[0] - A.xle) / A.chord, sf = [A.surf.slice(0, le + 1), A.surf.slice(le)]; plots.cp.draw({ xlim: [0, 1], ylim: [-1.2, 4], series: sf.map((s, i) => ({ x: s.map(xc), y: s.map((p) => clamp(-p.cp, -1.2, 4)), color: i ? '--c-E' : LOAD, label: i ? 'under the wing' : 'suction on top of the wing (−C_p) vs place along the wing, 0 = front' })) });
        const peak = Math.min(...A.surf.map((p) => p.cp)), fast = Math.max(...A.surf.map((p) => p.v)); hud.set('a', `Lift coefficient C_L = ${fmt(A.CL)}. The fastest air runs ${fmt(fast, 2)} times faster than the wind, so it presses less: C_p = 1 − ${fmt(fast, 2)}² = ${fmt(peak, 2)}`, A.CL > 0.02 ? 'good' : ''); hud.set('b', state.alpha > 13 ? 'This model has no friction. A real wing stalls near 15°.' : 'Parcels that part at the front do not meet again at the back: the upper ones arrive first. Blue: low pressure, red: high.');
      },
      polar(S, t) {
        const P = { ...PLANE, AR: state.AR, CD0: state.CD0, m: state.m }, V = state.V, d = drag(P, V, state.h), Q = polarSpeeds(P, state.h), long = P.AR > 14, ac = long ? S.gl : S.ac, other = long ? S.ac : S.gl, a = clamp((d.cl - 0.35) * 0.19, -0.05, 0.3), u = 2.2 / 1400; other.group.visible = false; ac.set(0, 0, 0.35 + 0.03 * Math.sin(1.5 * t), { pitch: a, size: 2, spin: 40 * t });
        const x0 = -2.3; S.Df.set([x0, 0, 0.75], [-1, 0, 0], d.Dp * u); S.Di.set([x0, 0, 0.2], [-1, 0, 0], d.Di * u); S.T.set([2.1, 0, 0.4], [1, 0, 0], d.D * u); k.say('f', `friction ${fmt(d.Dp)} N`, x0 - 0.7, 0, 1.12, UP); k.say('i', `price of lift ${fmt(d.Di)} N`, x0 - 0.7, 0, -0.18, GOOD); k.say('t', `engine pulls ${fmt(d.D)} N`, 2.6 + d.D * u / 2, 0, 0.85, LOAD);
        S.air.forEach((c, i) => { const x = 7 - ((t * V / 7 + i * 3.1) % 14), y = (i % 4 - 1.5) * 1.6, z = [1.7, -0.7, 2.3, -1.3][i >> 2]; c.set([x, y, z, x + V / 28, y, z]); }); const s = []; for (let i = 0; i < 12; i++) { const x = 9 - ((t * V / 9 + i * 1.6) % 19.2); s.push(x, -3.2, -2.58, x + 0.5, -3.2, -2.58, x, 3.4, -2.58, x + 0.5, 3.4, -2.58); } S.tick.segments(s);
        // the vortices that trail from the wing tips: the stronger the lift coefficient, the bigger
        const r = clamp(d.Di * u * 0.45, 0.02, 0.4), tip = long ? 3.4 : 2.7; S.curl.forEach((c, i) => { const sg = i ? -1 : 1; c.set(samples(0, 1, 160).flatMap((v) => { const q = 24 * v + 6 * t, w = r * Math.min(1, 4 * v); return [0.2 - 4.6 * v, sg * (tip - w + w * Math.cos(q)), 0.7 + w * Math.sin(q) * sg - 0.5 * v]; })); });
        const vs = samples(24, 90, 140), all = vs.map((v) => drag(P, v, state.h)), top = Math.max(1800, d.D * 1.15), Pav = 107 * Math.min(1, isa(state.h).rho / 1.225 * 1.1);
        plots.drag.draw({ xlim: [24, 90], ylim: [0, top], cursor: V, series: [{ x: vs, y: all.map((q) => q.D), color: LOAD, label: 'total drag (N) vs airspeed (m/s)' }, { x: vs, y: all.map((q) => q.Dp), color: UP, label: 'friction' }, { x: vs, y: all.map((q) => q.Di), color: GOOD, label: 'price of lift' }] });
        plots.power.draw({ xlim: [24, 90], ylim: [0, 150], cursor: V, series: [{ x: vs, y: all.map((q, i) => q.D * vs[i] / 1e3), color: LOAD, label: 'power needed (kW) vs airspeed (m/s)' }, { x: [24, 90], y: [Pav, Pav], color: DIM, dash: [5, 4], label: 'the engine gives' }] });
        const slow = V < Q.Vmd * 0.97, best = Math.abs(V / Q.Vmd - 1) < 0.03; hud.set('a', best ? `The best speed: the two drags are equal, ${fmt(d.D)} N in all` : slow ? `Too slow: slower still would need more pull, not less. Least drag is at ${fmt(Q.Vmd)} m/s` : `Drag ${fmt(d.D)} N. Least drag, ${fmt(P.m * 9.80665 / Q.LDmax)} N, is at ${fmt(Q.Vmd)} m/s`, slow ? 'bad' : 'good');
        hud.set('b', `Lift / drag = weight / drag = ${fmt(P.m * 9.80665)} / ${fmt(d.D)} = ${fmt(P.m * 9.80665 / d.D)}. The best this aircraft can do is ${fmt(Q.LDmax)}. Least power: ${fmt(Q.Vmp)} m/s.`);
      },
      takeoff(S, t) {
        const o = { m: state.mt, h: state.ht, wind: state.wind, surf: state.surf }, land = state.kind === 'landing', { R, ref } = once('roll', JSON.stringify([state.kind, o]), () => ({ R: groundRoll(state.kind, o), ref: groundRoll(state.kind, { m: 1000, h: 0, wind: 0, surf: 'dry' }) })), O = R.out, T = Math.min(R.t, 40), run = 7.2, lead = land ? 1.4 : 0.6, X = (x) => LEFT + x * RW, base = -2.52;
        const u = clamp((t - lead) / run), i = Math.min(O.length - 1, Math.round(u * T / DT)), c = O[i], after = Math.max(0, t - lead - run), before = Math.max(0, lead - t), vg = (c.V - state.wind) * T / run * RW; let x = X(c.x), z = base + 0.365 * SZ, pitch = 0;
        if (!land) { x += after * vg; z += R.fail ? 0 : 0.55 * after ** 2 * 0.6; pitch = R.fail ? 0 : 0.2 * smooth((t - lead - run + 0.5) / 0.7); } else { x -= before * vg; z += 0.42 * before ** 1.5; pitch = 0.12 * (1 - smooth((t - lead) / 1.2)); }
        S.ac.set(x, 0, z, { pitch, size: SZ, spin: land ? 9 * t : 40 * t }); S.road.mesh.scale.set(16, 1.7, 1); S.road.set(1.6, 0, base - 0.02); S.road.color(state.surf === 'grass' ? '--c-y' : '--c-south'); let n = 0; for (let m = 0; m <= 400; m += 25) S.mark.set(n++, X(m), 0, 0.3, 0.012, css('--ink-dim'), base, 0.05); S.mark.done(n);
        for (let m = 0; m <= 400; m += 100) k.say(`m${m}`, `${m} m`, X(m), -1.15, base); const end = X(R.x), r0 = X(ref.x); S.pole.between([end, 1, base], [end, 1, base + 1.5]); S.flag.set(end + 0.25, 1, base + 1.36); S.pole2.between([r0, 1, base], [r0, 1, base + 0.9]); k.say('e', R.fail ? 'never' : `${land ? 'stops' : 'lifts off'} after ${fmt(R.x)} m`, end + 0.1, 1, base + 1.85, GOOD); k.say('r', Math.abs(R.x - ref.x) > 8 ? 'sea level, 1000 kg, no wind' : '', r0, 1, base + 1.1);
        const on = u > 0.01 && u < 1, F = 0.9 / 2600; S.T.set([x + 0.8 * SZ, -0.1, z], [1, 0, 0], on && !land ? c.T * F : 0); S.B.set([x - 0.8 * SZ, -0.1, z], [-1, 0, 0], on ? (c.D + c.Fr) * F : 0); k.say('v', `${fmt(c.V, 2)} m/s`, x, -0.2, z + 0.75); S.trail.object.visible = false;
        plots.roll.draw({ xlim: [0, 400], ylim: [0, 45], cursor: Math.min(400, c.x), series: [{ x: O.map((p) => p.x), y: O.map((p) => p.V), color: LOAD, label: 'airspeed (m/s) vs distance along the runway (m)' }, { x: [0, 400], y: [land ? R.Vs : R.Vend, land ? R.Vs : R.Vend], color: GOOD, dash: [5, 4], label: land ? 'stall speed' : 'speed to fly' }] });
        hud.set('a', R.fail ? 'Drag and friction beat the engine: it never takes off' : `${land ? 'Stops' : 'Takes off'} after ${fmt(R.x)} m, in ${fmt(R.t)} s${Math.abs(R.x - ref.x) > 8 ? ` (${fmt(ref.x)} m at sea level, 1000 kg, dry, no wind)` : ''}`, R.x > ref.x * 1.1 || R.fail ? 'bad' : 'good'); hud.set('b', land ? `Pushed back by ${fmt((c.D + c.Fr) / 1e3)} kN: the brakes hold better as the wheels take up the weight. Arrows: pull orange, resistance red.` : `It needs ${fmt(R.Vend)} m/s, 10 % more than the slowest speed at which it can fly. Pull ${fmt(c.T / 1e3)} kN, resistance ${fmt((c.D + c.Fr) / 1e3)} kN. Speeded up ${fmt(T / run, 2)} times.`);
      },
      stability(S, t) {
        const L = longitudinal(state.cg, state.VH, state.de * deg), G = once('gust', String(L.Cma), () => gust(L.Cma)), t0 = 1.6, tg = (t - t0) * 0.9, i = clamp(Math.round(tg / 0.01), 0, G.length - 1), end = smooth((t - 9.3) / 0.7), big = 3, da = tg < 0 ? 0 : (tg < 0.15 ? tg / 0.15 : 1) * Math.min(0.42, G[i][1]) * (1 - end), sz = 3.1, zc = 0.1;
        // the wing of the model runs from x = −0.02 to 0.35 at size 1: that is its depth
        const chord = 0.38, lead = 0.36, xb = (h) => (lead - h * chord) * sz, xcg = xb(state.cg), th = da * big, P = (x, z) => { const c = Math.cos(th), s = Math.sin(th); return [(x - xcg) * c - z * s, 0, zc + (x - xcg) * s + z * c]; }, o = P(0, 0); S.ac.set(o[0], 0, o[2], { pitch: th, size: sz, spin: 40 * t });
        const wz = 0.2 * sz, cg = P(xcg, 0), np = P(xb(L.hn), wz), W = 1.5; S.cg.set(cg[0], -0.9, cg[2]).glow(0.3); S.np.set(np[0], -4.4, np[2]).glow(0.3); S.line.segments([cg[0], -0.95, cg[2] - 0.4, cg[0], -0.95, cg[2] + 1.5, np[0], -0.95, cg[2] - 0.4, np[0], -0.95, cg[2] + 1.5]); S.W.set([cg[0], -1, cg[2] - 0.2], [0, 0, -1], W);
        // extra lift of the gust acts at the neutral point; it is what turns the aircraft
        const extra = da / (3 * deg) * 0.8; S.Lw.set([np[0], -4.4, np[2] + 0.15], [0, 0, Math.sign(extra) || 1], Math.abs(extra) < 0.04 ? 0 : Math.min(1.7, Math.abs(extra))); S.Lt.set([0, 0, 0], [0, 0, 1], 0); k.say('cg', 'weight', cg[0] + (state.cg < L.hn ? 0.5 : -0.5), -1, cg[2] - 1.35, DOWN); k.say('np', 'neutral point', np[0] + (state.cg < L.hn ? -0.85 : 0.85), -4.5, np[2] + 0.55, GOOD); k.say('x', Math.abs(extra) > 0.15 ? 'extra lift of the gust' : '', np[0] + (state.cg < L.hn ? -1.1 : 1.1), -4.5, np[2] + 1.3, UP);
        const g0 = Math.exp(-(((t - t0) / 0.35) ** 2)); S.wind.forEach((c, i) => { const x = 6.5 - ((t * 5 + i * 1.7) % 13), z = (i % 3 - 1) * 1.9 + 0.3; c.set([x, 1.5, z, x + 1.1, 1.5, z - 0.9 * g0]); }); k.say('g', g0 > 0.2 ? 'a gust from below' : '', 3.6, 0, 2.6);
        plots.gust.draw({ xlim: [0, 6], ylim: [-3, 12], cursor: clamp(tg, 0, 6), series: [{ x: G.map((p) => p[0]), y: G.map((p) => p[1] / deg), color: L.Cma < 0 ? GOOD : BAD, label: 'how far the nose is from its place (°) vs time after the gust (s)' }] }); const as = samples(-4, 14, 40);
        plots.cm.draw({ xlim: [-4, 14], ylim: [-0.25, 0.25], cursor: Number.isFinite(L.aTrim) ? L.aTrim / deg : undefined, series: [{ x: as, y: as.map((v) => L.Cm(v * deg)), color: L.Cma < 0 ? GOOD : BAD, label: 'turning effect (nose up +) vs angle of attack (°)' }, { x: [-4, 14], y: [0, 0], color: DIM, dash: [5, 4], label: 'balance' }] });
        hud.set('a', L.margin > 0.05 ? `The weight acts ${fmt(100 * L.margin)} % of the wing depth in front of the neutral point: the nose comes back` : L.margin > 0 ? `Only ${fmt(100 * L.margin)} % in front of the neutral point: the nose comes back slowly` : `The weight acts ${fmt(-100 * L.margin)} % behind the neutral point: the nose keeps rising`, L.margin > 0.05 ? 'good' : 'bad');
        hud.set('b', `Neutral point ${fmt(100 * L.hn)} % − centre of gravity ${fmt(100 * state.cg)} % = ${fmt(100 * L.margin)} %.${Number.isFinite(L.aTrim) ? ` It flies by itself at ${fmt(L.aTrim / deg)}° above the angle of zero lift.` : ''} Angles drawn ${big} times bigger.`);
      },
    };
    return C.run(draw, { airfoil: 0, polar: 8, takeoff: 10, stability: 10 }, { ambient: ['airfoil'] });
  },
};
