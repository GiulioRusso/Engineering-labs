// Orbital transfers: a ship that changes orbit with two or three burns, its fuel, and the trip in real Kepler time.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createGlobe, createStars, createSatellite, createFlame } from '../models.js';
import { solveKepler, MU, RE } from '../orbits/model.js';
import { hohmann, bielliptic, propellant } from './model.js';

const km = 1e3, MAIN = '--c-I', BURN = '--c-north', GOOD = '--c-v', DIM = '--c-ref', FUEL = '--c-E', D = 14;
// position on an ellipse (nearest point rp along +x rotated by phase, farthest ra) at time tau since the nearest point
function onEllipse(rp, ra, tau, phase = 0) { const a = (rp + ra) / 2, e = (ra - rp) / (ra + rp), n = Math.sqrt(MU / a ** 3), E = solveKepler(((n * tau) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI), e), x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E), c = Math.cos(phase), s = Math.sin(phase); return [c * x - s * y, s * x + c * y]; }

export default {
  id: 'orbital-transfers', title: 'Orbital transfers', size: 6, plain: true, cam: 'map', cameras: KITCAMS, duration: D,
  defaults: { kind: 'hohmann', h1: 300 * km, r2: 42164 * km, rb: 3e8, isp: 320, dry: 1000 },
  cases: [
    { id: 'transfer', label: 'Transfer', idea: 'To climb to a higher orbit, push once: the circle becomes an ellipse that just touches the new orbit. When the ship arrives there it is too slow to stay, so it pushes again.', plots: ['fuel'], set: { kind: 'hohmann' }, examples: [
      { id: 'small', label: 'A small hop', controls: ['r2'], set: { r2: 10000 * km } },
      { id: 'moon', label: 'Out to the Moon’s distance', controls: ['r2'], set: { r2: 384400 * km } },
      { id: 'far', label: 'A far target: r₂/r₁ = 15', controls: ['r2'], set: { r2: 15 * (RE + 300 * km) } },
      { id: 'bi', label: 'Same target, bi-elliptic', controls: ['kind', 'rb'], set: { kind: 'bielliptic', r2: 15 * (RE + 300 * km), rb: 6e8 } },
      { id: 'bi-geo', label: 'Bi-elliptic to GEO: not worth it', controls: ['kind', 'rb'], set: { kind: 'bielliptic', rb: 1.2e8 } },
      { id: 'hydrogen', label: 'Hydrogen engine', controls: ['isp'], set: { isp: 450 } },
    ] },
  ],
  controls: [
    { title: 'Mission', items: [{ id: 'r2', label: 'Target radius', unit: 'km', k: 1e-3, min: 8000 * km, max: 400000 * km, log: true, hint: 'geostationary 42 164 km' }, { id: 'kind', label: 'Route', type: 'segmented', options: [['hohmann', 'Two burns'], ['bielliptic', 'Three burns']] }] },
    { title: 'More: orbit and rocket', fold: true, items: [{ id: 'h1', label: 'Start altitude', unit: 'km', k: 1e-3, min: 200 * km, max: 2000 * km, log: true }, { id: 'rb', label: 'Farthest point of the three-burn route', unit: 'km', k: 1e-3, min: 5e7, max: 1.5e9, log: true, show: (s) => s.kind === 'bielliptic' }, { id: 'isp', label: 'Engine: specific impulse', unit: 's', min: 200, max: 460, step: 1 }, { id: 'dry', label: 'Mass without fuel', unit: 'kg', min: 100, max: 20000, log: true }] },
  ],
  plots: [{ id: 'fuel', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { ground: false }), C = k.cases(); let memo = {};
    C.on('transfer', (g) => ({ stars: createStars(k, { parent: g }), earth: createGlobe(k, { parent: g }), o1: k.curve({ parent: g, max: 130, width: 1.6, color: DIM }), o2: k.curve({ parent: g, max: 130, width: 1.8, color: GOOD }), arcs: [0, 1].map(() => k.curve({ parent: g, max: 164, width: 1.4, color: MAIN })), trail: k.curve({ parent: g, max: 420, width: 3, color: MAIN }), ship: k.keep(createSatellite(g)), fl: createFlame(k, { parent: g }), burns: [0, 1, 2].map(() => k.vector(BURN, 0.055, g)), v: k.vector(GOOD, 0.045, g), tank: k.box({ parent: g, color: DIM, opacity: 0.06 }), fuel: k.block({ parent: g, color: FUEL }) }));
    function plan() {
      const r1 = RE + state.h1, r2 = Math.max(state.r2, r1 * 1.05), rb = Math.max(state.rb, r2 * 1.01), hoh = state.kind === 'hohmann', p = hoh ? hohmann(r1, r2) : bielliptic(r1, r2, rb), S = hoh ? 2.65 / r2 : 4.9 / (rb + r2), T1 = 2 * Math.PI * Math.sqrt(r1 ** 3 / MU), T2 = 2 * Math.PI * Math.sqrt(r2 ** 3 / MU), legs = [{ r: r1, from: -Math.PI / 2, dur: T1 / 4 }];
      p.arcs.forEach((a, i) => { const half = Math.PI * Math.sqrt(((a.rp + a.ra) / 2) ** 3 / MU); legs.push({ rp: a.rp, ra: a.ra, phase: 0, start: i ? half : 0, dur: half }); }); legs.push({ r: r2, from: hoh ? Math.PI : 0, dur: Math.min(T2 / 2, p.tof * 0.6) });
      const where = (l, u) => { if (l.r) { const a = l.from + Math.sqrt(MU / l.r ** 3) * u; return [l.r * Math.cos(a), l.r * Math.sin(a)]; } return onEllipse(l.rp, l.ra, l.start + u, l.phase); };
      // the first quarter turn is too quick to see at this scale: it gets its own second
      const w = legs.map((l, i) => (i ? l.dur : 0)), sum = w.reduce((a, b) => a + b, 0), secs = legs.map((l, i) => (i ? (D - 1.6) * l.dur / sum : 1.4)); return { r1, r2, rb, p, S, legs, where, secs, cx: hoh ? 0 : (rb - r2) / 2 * S };
    }
    return C.run({
      transfer(S, t) {
        const key = JSON.stringify([state.kind, state.h1, state.r2, state.rb]); if (memo.key !== key) memo = { key, P: plan() }; const { r1, r2, p, S: U, legs, where, secs, cx } = memo.P, at = (q, z = 0.2) => [q[0] * U + cx, q[1] * U, z], circ = (r) => samples(0, 2 * Math.PI, 128).flatMap((a) => at([r * Math.cos(a), r * Math.sin(a)], 0));
        S.earth.set(cx, 0, 0, Math.max(0.05, RE * U), t * 0.3); S.o1.set(circ(r1)); S.o2.set(circ(r2)); S.arcs.forEach((c, i) => { const l = legs[i + 1], on = i < p.arcs.length; c.object.visible = on; if (on) { c.set(samples(0, l.dur, 160).flatMap((u) => at(where(l, u), 0.05))); c.object.material.transparent = true; c.object.material.opacity = 0.5; } });
        let i = 0, u = t; while (i < legs.length - 1 && u > secs[i]) u -= secs[i++]; const f = clamp(u / secs[i]), l = legs[i], q = where(l, f * l.dur), h = where(l, f * l.dur + l.dur * 1e-3), c = at(q, 0.4), d = [h[0] - q[0], h[1] - q[1], 0], dl = Math.hypot(d[0], d[1]), r = Math.hypot(...q), a = l.r ? l.r : (l.rp + l.ra) / 2, v = Math.sqrt(MU * (2 / r - 1 / a)), dir = [d[0] / dl, d[1] / dl, 0];
        const tr = []; for (let j = 0; j <= i; j++) for (const w of samples(0, j < i ? 1 : f, 90)) tr.push(...at(where(legs[j], w * legs[j].dur), 0.1)); S.trail.set(tr); S.ship.set(...c, 0.26, Math.atan2(dir[1], dir[0])); const L = clamp(v / 7700 * 1.1, 0.2, 1.7); S.v.set(c, dir, L); k.say('v', `${fmt(v / 1e3)} km/s`, c[0] + dir[0] * (L + 0.35), c[1] + dir[1] * (L + 0.3), 0.6, GOOD);
        // the burns: where they happen, how much, and a flame while they last
        let hot = false, acc = 0; S.burns.forEach((b, n) => { const dv = p.dv[n]; if (dv === undefined || Math.abs(dv) < 1) { b.set([0, 0, 0], [1, 0, 0], 0); k.say(`b${n}`, ''); return; } acc += secs[n]; const e = where(legs[n], legs[n].dur), er = Math.hypot(...e), tg = [-e[1] / er * Math.sign(dv), e[0] / er * Math.sign(dv), 0], on = t >= acc - 0.05, w = at(e, 0.5), o = [w[0] + Math.sign(e[0]) * 0.28, w[1], 0.5]; if (Math.abs(t - acc) < 0.3) { hot = true; S.fl.set([c[0] - tg[0] * 0.12, c[1] - tg[1] * 0.12, 0.45], tg.map((x) => -x), 0.75, 0.12, t); } b.set(o, tg, on ? clamp(Math.abs(dv) / 2500, 0.25, 1.4) : 0); k.say(`b${n}`, on ? `burn ${n + 1}: ${fmt(Math.abs(dv) / 1e3)} km/s` : '', o[0] + Math.sign(e[0]) * (n && Math.abs(o[0]) > 4 ? -0.6 : 0.85), o[1] + tg[1] * 0.35, 0.6, BURN); }); S.fl.show(hot);
        const mp = propellant(p.total, state.isp, state.dry), used = p.dv.reduce((s, dv, n) => s + (t >= secs.slice(0, n + 1).reduce((x, y) => x + y, 0) ? Math.abs(dv) : 0), 0), left = propellant(p.total - used, state.isp, state.dry), x0 = 5.2, H = 3; S.tank.set(x0 - 0.22, x0 + 0.22, -1.5, -1.5 + H, 0, 0.3); const fh = Math.max(0.001, H * left / mp); S.fuel.mesh.scale.set(0.42, fh, 0.28); S.fuel.set(x0, -1.5 + fh / 2, 0.15); k.say('f', `fuel ${fmt(left, 2)} kg`, x0, -1.8, 0.4, FUEL); k.say('r', 'target orbit', cx, (r2 * U > 2.4 ? -r2 * U + 0.22 : -r2 * U - 0.2), 0.3, GOOD);
        const rs = samples(1.05, 60, 200), H1 = rs.map((x) => hohmann(r1, x * r1).total / 1e3); plots.fuel.draw({ xlim: [1, 60], ylim: [0, 6], cursor: r2 / r1, series: [{ x: rs, y: H1, color: MAIN, label: 'push needed in all (km/s) vs target radius / start radius: two burns' }, { x: rs, y: rs.map((x) => bielliptic(r1, x * r1, Math.max(state.rb, x * r1 * 1.01)).total / 1e3), color: GOOD, dash: [5, 4], label: 'three burns' }] });
        const time = p.tof > 2 * 86400 ? `${fmt(p.tof / 86400)} days` : `${fmt(p.tof / 3600)} hours`; hud.set('a', `${p.dv.map((x) => fmt(Math.abs(x) / 1e3)).join(' + ')} = ${fmt(p.total / 1e3)} km/s in all, ${time} on the way`, 'good'); hud.set('b', `Speeds: ${fmt(Math.sqrt(MU / r1) / 1e3)} km/s on the low circle, ${fmt(Math.sqrt(MU / r2) / 1e3)} on the high one: higher is slower. Fuel ${fmt(mp)} kg for ${fmt(state.dry)} kg of ship (${fmt(100 * mp / (mp + state.dry), 2)} % of the start mass).`);
      },
    }, { transfer: D });
  },
};
