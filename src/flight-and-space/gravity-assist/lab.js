// Gravity assist: a craft swings past a moving planet. Its speed is the planet's speed plus its own speed round the
// planet: the flyby only turns the second one.
import { createKit, KITCAMS, fmt, samples } from '../../lib/viz/kit.js';
import { createStars, createSatellite } from '../models.js';
import { PLANETS, flyby, hyperPos, sideFor, timeTo } from './model.js';

const MAIN = '--c-I', REL = '--c-B', PLAN = '--c-F', GOOD = '--c-v', DIM = '--c-ref', D = 12, LOOK = { jupiter: '--copper', venus: '--c-E', earth: '--c-B' };

export default {
  id: 'gravity-assist', title: 'Gravity assist', size: 6, plain: true, cam: 'map', cameras: KITCAMS, duration: D,
  defaults: { planet: 'jupiter', vinf: 6000, rp: 5, th: 100, pass: 'behind', frame: 'planet' },
  cases: [
    { id: 'assist', label: 'Flyby', idea: 'The planet only turns the craft: seen from the planet it leaves as fast as it came. But the planet itself is moving, and seen from the Sun the craft steals some of that motion.', plots: ['speed'], examples: [
      { id: 'sun', label: 'Seen from the Sun: faster', controls: ['frame'], set: { frame: 'sun' } },
      { id: 'front', label: 'Pass in front: slower', controls: ['pass', 'frame'], set: { pass: 'front' } },
      { id: 'close', label: 'Skim the cloud tops', controls: ['rp'], set: { rp: 1.1 } },
      { id: 'far', label: 'Far pass: small turn', controls: ['rp'], set: { rp: 30 } },
      { id: 'earth', label: 'An Earth flyby', controls: ['vinf'], set: { planet: 'earth', vinf: 9000, rp: 1.1 } },
      { id: 'venus', label: 'Braking at Venus', controls: ['vinf'], set: { planet: 'venus', vinf: 5000, rp: 1.1, pass: 'front' } },
    ] },
  ],
  controls: [
    { title: 'Flyby', items: [{ id: 'frame', label: 'Seen from', type: 'segmented', options: [['planet', 'The planet'], ['sun', 'The Sun']] }, { id: 'pass', label: 'Pass', type: 'segmented', options: [['behind', 'Behind the planet'], ['front', 'In front']] }, { id: 'rp', label: 'Closest approach', unit: 'planet radii', min: 1.05, max: 40, log: true }] },
    { title: 'More: planet and approach', fold: true, items: [{ id: 'planet', label: 'Planet', type: 'select', options: Object.entries(PLANETS).map(([k, v]) => [k, v.label]) }, { id: 'vinf', label: 'Approach speed, seen from the planet', unit: 'km/s', k: 1e-3, min: 1000, max: 20000, step: 100 }, { id: 'th', label: 'Arrival direction (0° = along the planet’s motion)', unit: '°', min: 10, max: 170, step: 1 }] },
  ],
  plots: [{ id: 'speed', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { ground: false }), C = k.cases();
    C.on('assist', (g) => ({ stars: createStars(k, { parent: g }), pl: k.ball({ parent: g, r: 1, shadow: 0 }), sat: k.keep(createSatellite(g)), all: k.curve({ parent: g, max: 404, width: 1.4, color: DIM }), done: k.curve({ parent: g, max: 404, width: 3, color: MAIN }), track: k.curve({ parent: g, max: 2, width: 1.4, color: PLAN }), V: k.vector(PLAN, 0.05, g), r: k.vector(REL, 0.05, g), s: k.vector(MAIN, 0.06, g), Vp: k.vector(PLAN, 0.05, g) }));
    return C.run({
      assist(S, t) {
        const P = PLANETS[state.planet], th = state.th * Math.PI / 180, s = sideFor(state.pass), rp = state.rp * P.R, f = flyby(P, state.vinf, rp, th, s), L = 6 * rp + 10 * P.R, tw = timeTo(P, f, L), ts = samples(-tw, tw, 400), q = -tw + 2 * tw * t / D, sun = state.frame === 'sun', V = sun ? P.V : 0;
        const pos = (u) => { const p = hyperPos(P, f, th, s, u); return [p.x + V * u, p.y]; }, path = ts.map(pos), X = [...path.map((p) => p[0]), -V * tw, V * tw], Y = [...path.map((p) => p[1]), 0], cx = (Math.min(...X) + Math.max(...X)) / 2, cy = (Math.min(...Y) + Math.max(...Y)) / 2, U = Math.min(9.6 / (Math.max(...X) - Math.min(...X)), 4.7 / (Math.max(...Y) - Math.min(...Y))), at = (p, z = 0.1) => [(p[0] - cx) * U, (p[1] - cy) * U, z];
        S.all.set(path.flatMap((p) => at(p))); const now = path.filter((_, i) => ts[i] <= q); S.done.set([...(now.length ? now : [path[0]]), pos(q)].flatMap((p) => at(p, 0.15))); const c = at(pos(q), 0.4), pl = at([V * q, 0]), R = Math.max(0.24, P.R * U); S.pl.mesh.scale.setScalar(R); S.pl.set(...pl).color(LOOK[state.planet]); k.say('p', P.label, pl[0], pl[1] - R - 0.22, 0.4); S.track.object.visible = sun; if (sun) S.track.set([...at([-V * tw, 0], 0), ...at([V * tw, 0], 0)]);
        const h = hyperPos(P, f, th, s, q), u = 1.7 / Math.max(P.V + state.vinf, f.vp) * (state.planet === 'jupiter' ? 1.15 : 1.5), vr = Math.hypot(h.vx, h.vy), tot = [h.vx + P.V, h.vy], vt = Math.hypot(...tot); S.sat.set(c[0], c[1], 0.3, 0.3, Math.atan2(sun ? tot[1] : h.vy, sun ? tot[0] : h.vx)); S.Vp.set([pl[0], pl[1], 0.6], [1, 0, 0], sun ? P.V * u : 0);
        // tip to tail: the planet's velocity, then the craft's own; together, the speed seen from the Sun
        if (sun) { S.V.set(c, [1, 0, 0], P.V * u); S.r.set([c[0] + P.V * u, c[1], c[2]], [h.vx, h.vy, 0], vr * u); S.s.set([c[0], c[1], c[2] + 0.1], [...tot, 0], vt * u); k.say('v', `${fmt(vt / 1e3)} km/s`, c[0] + tot[0] * u + 0.35, c[1] + tot[1] * u + (tot[1] < 0 ? -0.25 : 0.25), 0.6, MAIN); } else { S.V.set(c, [1, 0, 0], 0); S.s.set(c, [1, 0, 0], 0); S.r.set(c, [h.vx, h.vy, 0], vr * u * 1.4); k.say('v', `${fmt(vr / 1e3)} km/s`, c[0] + h.vx * u * 1.4 + 0.5, c[1] + h.vy * u * 1.4 + 0.2, 0.6, REL); }
        const day = 86400, sp = ts.map((w) => { const p = hyperPos(P, f, th, s, w); return [Math.hypot(p.vx, p.vy) / 1e3, Math.hypot(p.vx + P.V, p.vy) / 1e3]; }), hi = Math.hypot(...f.hin) / 1e3, ho = Math.hypot(...f.hout) / 1e3; plots.speed.draw({ xlim: [-tw / day, tw / day], cursor: q / day, series: [{ x: ts.map((w) => w / day), y: sp.map((w) => w[1]), color: MAIN, label: 'speed seen from the Sun (km/s) vs days from the closest point' }, { x: ts.map((w) => w / day), y: sp.map((w) => w[0]), color: REL, label: 'speed seen from the planet' }] });
        hud.set('a', `Seen from the Sun: ${fmt(hi)} km/s before, ${fmt(ho)} km/s after: ${f.gain >= 0 ? 'faster by' : 'slower by'} ${fmt(Math.abs(f.gain) / 1e3)} km/s, with no fuel`, f.gain >= 0 ? 'good' : 'bad'); hud.set('b', `Seen from ${P.label}: ${fmt(state.vinf / 1e3)} km/s before and after (far away), only turned by ${fmt(f.d * 180 / Math.PI)}°.${sun ? ' Arrows: planet purple + craft round the planet blue = craft round the Sun orange.' : ` ${P.label} itself moves right at ${fmt(P.V / 1e3)} km/s.`}`);
      },
    }, { assist: D });
  },
};
