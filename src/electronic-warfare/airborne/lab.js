// Airborne radar: a beam that sweeps over three aircraft and measures only how fast each distance closes, while
// one of them hears every pass; then the ground under a radar that looks down, coloured by the speed it seems to have.
import * as THREE from 'three';
import { createAir, CAMS, COL, FLOOR, clamp, fmt, mod, samples } from '../kit/air.js';
import { radialVelocity, bearing, clutterDoppler, footprint } from './model.js';

const km = 1e3, deg = Math.PI / 180, LAM = 0.03, FASTER = 3, D = 16;
// engagement, seen from above: x = the way we fly, y = to our left; 10 km per unit
const U = 1 / 10, OX = -5, TARGETS = [{ f: 62, l: 21, vf: -280, vl: 0 }, { f: 47, l: -17, vf: 0, vl: 250 }, { f: 88, l: 4, vf: 200, vl: -40 }];
const as = (p) => ({ x: -p.l * km, y: p.f * km, vx: -p.vl, vy: p.vf });                                   // to the model's axes: x east, y ahead
const INK = [COL.echo, COL.target, COL.beam], NAME = ['head-on', 'crossing', 'running away'];
// ground clutter: x along the track; kilometres to units, the same for height and distance
const S = 0.165, GX = -4.4, X0 = -5, X1 = 60, Y1 = 30, AHEAD = [1, 0.5, 0.2], BEHIND = [0.25, 0.55, 1], HOUSES = 170;

export default {
  id: 'airborne', title: 'Airborne radar', size: 6, plain: true, cam: 'high', cameras: { ...CAMS, high: { pos: [0, -8, 8.6], target: [0.2, 0.2, -0.5] }, chase: { pos: [-9.5, -5, 4.2], target: [0.5, 0, -0.8] } }, duration: D,
  defaults: { vown: 250, scan: 30, sector: 60, bwA: 6, h: 8, vg: 200, dep: 20, az: 25, bwC: 6 },
  cases: [
    { id: 'engage', label: 'Engagement', plots: ['a', 'b'], idea: 'The beam lights one aircraft at a time and measures only how fast its distance shrinks. The aircraft hears every pass.', examples: [
      { id: 'still', label: 'We stand still', controls: ['vown'], set: { vown: 0 } },
      { id: 'fast', label: 'Fast scan: more hits, shorter', controls: ['scan'], set: { scan: 90 } },
      { id: 'narrow', label: 'Narrow beam: short blips', controls: ['bwA'], set: { bwA: 2 } },
    ] },
    { id: 'clutter', label: 'Ground clutter', plots: ['a', 'b'], idea: 'Seen from a moving aircraft the ground moves too: fast towards you ahead, not at all to the side.', examples: [
      { id: 'steep', label: 'Looking down steeply: a small patch', controls: ['dep'], set: { dep: 60 } },
      { id: 'shallow', label: 'Near the horizon: a huge patch', controls: ['dep'], set: { dep: 9 } },
      { id: 'side', label: 'Looking sideways: the ground stands still', controls: ['az'], set: { az: 80 } },
    ] },
  ],
  controls: [
    { title: 'Radar', show: (s) => s.case === 'engage', items: [
      { id: 'scan', label: 'Beam turns by', unit: '°/s', min: 10, max: 120, step: 5 },
      { id: 'bwA', label: 'Beam width', unit: '°', min: 1, max: 12, step: 0.5 },
    ] },
    { title: 'More settings', fold: true, show: (s) => s.case === 'engage', items: [
      { id: 'vown', label: 'Our speed', unit: 'm/s', min: 0, max: 400, step: 5 },
      { id: 'sector', label: 'Sector ±', unit: '°', min: 20, max: 80, step: 1 },
    ] },
    { title: 'Where the radar looks', show: (s) => s.case === 'clutter', items: [
      { id: 'dep', label: 'Down by', unit: '°', min: 5, max: 80, step: 0.5 },
      { id: 'az', label: 'Sideways by', unit: '°', min: -90, max: 90, step: 1 },
    ] },
    { title: 'More settings', fold: true, show: (s) => s.case === 'clutter', items: [
      { id: 'h', label: 'Altitude', unit: 'km', min: 1, max: 15, step: 0.1 },
      { id: 'vg', label: 'Speed', unit: 'm/s', min: 50, max: 400, step: 5 },
      { id: 'bwC', label: 'Beam width', unit: '°', min: 1, max: 10, step: 0.1 },
    ] },
  ],
  plots: [{ id: 'a', title: '', xLabel: '', xUnit: '', yUnit: '' }, { id: 'b', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: 'measured' }, { id: 'b', label: 'warning receiver' }, { id: 'c', label: 'ground' }, { id: 'scale', label: '' }],

  setup(ctx) {
    const { state, time, hud, plots } = ctx, air = createAir(ctx);
    const own = air.jet({ color: COL.vel }), jets = INK.map((color) => air.jet({ color })), true_ = INK.map(() => air.vector('--ink-dim', 0.025)), closing = INK.map(() => air.vector(COL.vel, 0.045));
    // the beam as a flat fan with soft light, turned towards az
    const fan = air.group(), fanMesh = new THREE.Mesh(new THREE.BufferGeometry(), air.mat(COL.vel, 0.22)), edge = air.curve({ parent: fan, max: 4, width: 1.6, color: COL.vel }); fanMesh.userData.noFit = true; fan.add(fanMesh);
    const ring = air.curve({ max: 64, width: 2.4, color: COL.bad }); let fanBw = 0;
    // the ground: coloured by its apparent speed, with houses that stream past
    const NX = 640, NY = 600, print = air.print({ nx: NX, ny: NY }), houses = air.bars({ n: HOUSES, depth: 0.09 }), cone = new THREE.Mesh(new THREE.BufferGeometry(), air.mat(COL.vel, 0.16)), foot = air.curve({ max: 200, width: 2.6, color: COL.vel }), rays = air.curve({ max: 8, width: 1.2, color: COL.vel });
    cone.userData.noFit = true; cone.frustumCulled = false; air.root.add(cone); let painted = '';
    const place = samples(0, HOUSES - 1, HOUSES).map((i) => [mod(i * 23.71, X1 - X0), -Y1 + mod(i * 37.33, 2 * Y1), 0.06 + 0.012 * (i % 7)]), gx = (x) => GX + S * x, gy = (y) => S * y;
    const beamAz = (t) => { const w = state.sector, p = (state.scan * t) % (4 * w); return p < 2 * w ? w - p : p - 3 * w; };           // ° to the left
    const at = (t) => { const o = { x: 0, y: state.vown * t, vx: 0, vy: state.vown }; return { o, p: TARGETS.map((q) => { const a = as(q); return { ...a, x: a.x + a.vx * t, y: a.y + a.vy * t }; }) }; };
    const off = (o, p, t) => { const b = -bearing(o, p) / deg; return Math.abs(b - beamAz(t)); }, hit = (o, p, t) => Math.exp(-2.773 * (off(o, p, t) / state.bwA) ** 2);

    function engage(t) {
      const { o, p } = at(t), az = beamAz(t), X = (q) => OX + U * q.y / km, Y = (q) => -U * q.x / km, ox = X(o), oy = 0;
      own.set(ox, oy, { heading: 0, size: 0.78 });
      if (fanBw !== state.bwA) { fanBw = state.bwA; const h = fanBw * deg / 2, L = 11; fanMesh.geometry.dispose(); fanMesh.geometry = new THREE.CircleGeometry(L, 24, -h, 2 * h); edge.segments([0, 0, 0, L * Math.cos(h), L * Math.sin(h), 0, 0, 0, 0, L * Math.cos(h), -L * Math.sin(h), 0]); }
      fan.visible = true; fan.position.set(ox, oy, 0); fan.rotation.z = az * deg;
      const vr = p.map((q) => radialVelocity(o, q)), heard = p.map((q) => hit(o, q, t));
      p.forEach((q, i) => {
        const x = X(q), y = Y(q), k = 0.0042, ux = (ox - x) / Math.hypot(ox - x, oy - y), uy = (oy - y) / Math.hypot(ox - x, oy - y);
        jets[i].set(x, y, { heading: Math.atan2(-q.vx, q.vy) }); jets[i].glow(heard[i]); true_[i].set([x, y, 0.02], [q.vy - o.vy, -q.vx, 0], k * Math.hypot(q.vy - o.vy, q.vx)); closing[i].set([x, y, 0.06], [Math.sign(vr[i]) * ux, Math.sign(vr[i]) * uy, 0], k * Math.abs(vr[i]));
        air.say(`t${i}`, `${NAME[i]}: ${vr[i] > 0 ? '+' : ''}${fmt(vr[i])} m/s`, x + 0.4, y + (i === 1 ? -0.75 : 0.75), 0.3, INK[i]);
      });
      const q = p[0], u = heard[0]; if (u > 0.2) { const s = []; for (let i = 0; i < 48; i++) for (const j of [i, i + 1]) s.push(X(q) + (0.6 + 0.35 * u) * Math.cos(j * Math.PI / 24), Y(q) + (0.6 + 0.35 * u) * Math.sin(j * Math.PI / 24), 0); ring.segments(s); } else ring.segments([]);
      air.say('own', 'us', ox - 0.7, -0.45, 0, COL.vel);
      // what the radar wrote down at its last passes, and what the first aircraft hears
      const n = 700, ts = samples(0, D * FASTER, n), now = Math.floor(t / (D * FASTER) * (n - 1)), seen = [[], [], []], ear = ts.map((q2) => { const w = at(q2); return hit(w.o, w.p[0], q2); });
      for (let i = 0; i <= now; i += 1) { const w = at(ts[i]); w.p.forEach((q2, k) => { if (off(w.o, q2, ts[i]) < state.bwA / 2) seen[k].push({ x: Math.hypot(q2.x - w.o.x, q2.y - w.o.y) / km, y: radialVelocity(w.o, q2), color: INK[k], r: 3.5 }); }); }
      plots.a.draw({ xlim: [0, 110], ylim: [-300, 600], series: [{ x: [0, 110], y: [0, 0], color: '--ink-dim', width: 1, label: 'closing speed seen by the radar (m/s) vs distance (km)' }], markers: seen.flat() });
      plots.b.draw({ xlim: [0, D * FASTER], ylim: [0, 1.1], cursor: t, series: [{ x: ts.slice(0, now + 1), y: ear.slice(0, now + 1), color: INK[0], width: 2.2, label: 'what the head-on aircraft hears vs time (s)' }] });
      const T = 4 * state.sector / state.scan;
      hud.set('a', `crossing aircraft flies at 250 m/s, but the radar reads ${fmt(vr[1])} m/s`); hud.set('b', `one full sweep every ${fmt(T)} s, ${fmt(state.bwA / state.scan, 2)} s of beam each time`, u > 0.2 ? 'bad' : ''); hud.set('scale', `Grey arrow: speed relative to us. Green: the part the radar can measure. Time runs ${FASTER} times faster.`);
    }

    function clutter(t) {
      const h = state.h * km, v = state.vg, dep = state.dep * deg, bw = state.bwC * deg, z = FLOOR + S * state.h, key = `${state.h}`;
      if (key !== painted) { painted = key; print.place(gx(X0), gx(X1), gy(-Y1), gy(Y1)); print.paint((i, j, rgb) => {
        const x = X0 + (X1 - X0) * (i + 0.5) / NX, y = -Y1 + 2 * Y1 * (j + 0.5) / NY, c = clutterDoppler(x * km, y * km, h, 1, 2), a = Math.abs(c), src = c > 0 ? AHEAD : BEHIND;           // 1 m/s and λ = 2 m: c is the cosine
        const dx = (X1 - X0) / NX, c2 = clutterDoppler((x + dx) * km, y * km, h, 1, 2), line = Math.floor(c * 5) !== Math.floor(c2 * 5); for (let k = 0; k < 3; k++) rgb[k] = line ? 0.55 + 0.45 * src[k] : src[k];
        return line ? 0.75 : 0.06 + 0.62 * a * a;
      }); }
      print.show(true); own.set(gx(0), 0, { z, heading: 0, size: 0.78 });
      const F = footprint(h, dep, bw), far = Math.min(F.far, X1 * km), near = Math.min(F.near, far), az = state.az * deg, pts = [], arc = (r, a0, a1) => { for (let k = 0; k <= 30; k++) { const a = a0 + (a1 - a0) * k / 30; pts.push([gx(r * Math.cos(a) / km), gy(r * Math.sin(a) / km)]); } }, wide = bw / Math.cos(dep) / 2;
      arc(near, az - wide, az + wide); arc(far, az + wide, az - wide); foot.set(pts.flatMap(([x, y]) => [x, y, FLOOR + 0.04]), true);
      const V = []; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; V.push(gx(0), 0, z, p[0], p[1], FLOOR + 0.03, q[0], q[1], FLOOR + 0.03); }); cone.geometry.dispose(); cone.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); cone.visible = true;
      rays.segments([0, 30, 31, 61].flatMap((i) => [gx(0), 0, z, ...pts[i], FLOOR + 0.03]));
      const lit = ctx.cssVar(COL.vel), dim = ctx.cssVar('--c-ref'); place.forEach(([x, y, s], i) => { const q = X0 + mod(x - v * t * 20 / km, X1 - X0), r = Math.hypot(q, y) * km, a = Math.abs(Math.atan2(y, q) - az), inside = r > near && r < far && a < wide, e = clamp(Math.min(q - X0, X1 - q) / 3); houses.set(i, gx(q), gy(y), s * (0.4 + 0.6 * e), s * 1.6 * e * (inside ? 1.8 : 1), inside ? lit : dim); }); houses.done();
      // the lit patch sorted by apparent speed
      const B = 120, bins = new Float64Array(B); for (let i = 0; i < 60; i++) for (let j = 0; j < 60; j++) { const r = near + (far - near) * (i + 0.5) / 60, a = az + wide * (2 * (j + 0.5) / 60 - 1), c = clutterDoppler(r * Math.cos(a), r * Math.sin(a), h, v, LAM) * LAM / 2; bins[clamp(Math.floor((c / v + 1) * B / 2), 0, B - 1)] += 1 / r; }
      const m = Math.max(...bins), xs = samples(0, B - 1, B).map((i) => v * (2 * (i + 0.5) / B - 1)), c0 = v * Math.cos(az) * Math.cos(dep), P = clutterDoppler(F.centre * Math.cos(az), F.centre * Math.sin(az), h, v, LAM);
      plots.a.draw({ xlim: [-v, v], ylim: [0, 1.15], cursor: c0, series: [{ x: xs, y: Array.from(bins, (b) => b / m), color: COL.vel, width: 2.4, label: 'echo of the green patch, sorted by speed vs closing speed (m/s)' }, { x: [0, 0], y: [0, 1], color: COL.bad, width: 2, label: 'ground right below' }] });
      const ds = samples(5, 80, 150); plots.b.draw({ xlim: [5, 80], ylim: [0, 60], cursor: state.dep, series: [{ x: ds, y: ds.map((q) => Math.min(60, footprint(h, q * deg, bw).length / km)), color: COL.vel, width: 2.4, label: 'length of the patch (km) vs looking down by (°)' }] });
      air.say('ah', 'ahead: comes at you', gx(48), gy(-26), FLOOR); air.say('side', 'to the side: 0 m/s', gx(3), gy(-26), FLOOR); air.say('h', `${fmt(state.h)} km`, gx(0) - 0.55, 0, (z + FLOOR) / 2);
      hud.set('a', `the middle of the patch seems to come at ${fmt(c0)} m/s: a Doppler shift of ${fmt(P / 1e3)} kHz`); hud.set('c', F.far === Infinity ? 'the beam reaches the horizon' : `${fmt(F.length / km)} km of ground in one beam`); hud.set('scale', 'Each line on the ground joins points with the same apparent speed. Height is to scale; the ground passes 20 times faster.');
    }
    return {
      changed(id) {
        if (id !== '*') return; const e = state.case === 'engage'; air.clear(); for (const j of [own, ...jets]) j.hide(); for (const v of [...true_, ...closing]) v.group.visible = false; fan.visible = false; ring.segments([]); print.show(false); houses.show(false); cone.visible = false; foot.set([]); rays.segments([]); painted = '';
        hud.show('b', e); hud.show('c', !e); ctx.setClock(e ? D : 0, { ambient: true });
      },
      update() { if (state.case === 'engage') engage(time.t * FASTER); else clutter(time.t); },
      theme() { air.theme(); },
    };
  },
};
