// Searching the sky with one narrow beam. A turning antenna and the round screen it paints; an antenna that
// watches only a sector; a beam that climbs bar by bar, with an aircraft that slips between two bars.
import * as THREE from 'three';
import { rng } from '../../lib/random.js';
import { createAir, CAMS, COL, FLOOR, clamp, fmt } from '../kit/air.js';
import { beamWidth, turning, ageTurning, sweeping, ageSweeping, raster, barElevation, ageRaster } from './model.js';

const deg = Math.PI / 180, C = [-2.9, 0.6], RS = 3.6, RMAX = 100, SC = [3.7, -0.4, 0.35], RP = 2.2;       // radar, its range circle, the screen
const WX = 3.4, ELK = 0.19, WY = 3;                                                                        // the wall of the bar search: distance, height per degree, half width
// [range km, bearing rad clockwise from ahead, drift km/s ×, y]
const TRAFFIC = [{ R: 60, b: 0.35, v: [-0.5, -0.25] }, { R: 60, b: 0.41, v: [-0.5, -0.25] }, { R: 78, b: 2.4, v: [0.4, 0.5] }, { R: 45, b: 4.1, v: [0.5, 0.3] }, { R: 82, b: 5.3, v: [0.3, -0.6] }];
const JET = { R: 88, b: 3.3, v: [1.6, 3.4] };
const SKY = [{ el: 1.9, x: -0.55 }, { el: 6.9, x: 0.35 }, { el: 4.05, x: 0.72 }];

export default {
  id: 'scan', title: 'Scanning', size: 6, plain: true, cam: 'high', cameras: { ...CAMS, wall: { pos: [-6.5, -9.5, 4.6], target: [-0.5, 0, 0.1] } }, duration: 20,
  defaults: { rpm: 12, D: 2, persist: 4, rain: false, fast: false, az0: 0, half: 40 * deg, Tsec: 2.5, bars: 4, bel: 2, bw: 1.6, dwell: 1.2 },
  cases: [
    { id: 'circular', label: 'All round', idea: 'The radar sees only where the beam points. Each turn it repaints the aircraft on the screen, and in between they move unseen.', examples: [
      { id: 'jet', label: 'A fast jet: it jumps', controls: ['rpm', 'fast'], set: { fast: true, rpm: 6 } },
      { id: 'rain', label: 'Rain on the screen', controls: ['rain'], set: { rain: true } },
      { id: 'small', label: 'Small antenna: two aircraft melt into one', controls: ['D'], set: { D: 0.4 } },
      { id: 'slow', label: 'Slow turn: old news', controls: ['rpm'], set: { rpm: 4 } },
    ] },
    { id: 'sector', label: 'Only a sector', set: { Tsec: 2.5 }, idea: 'Watching only one side refreshes it more often, but whatever flies elsewhere is never seen.', examples: [
      { id: 'narrow', label: 'Narrow sector: fresher still', controls: ['half'], set: { half: 20 * deg } },
      { id: 'behind', label: 'Look the other way', controls: ['az0'], set: { az0: 140 * deg } },
    ] },
    { id: 'raster', label: 'Bar by bar', cam: 'wall', idea: 'A thin beam also has to climb: it sweeps one bar, steps up, sweeps the next. An aircraft between two bars is missed.', examples: [
      { id: 'gaps', label: 'Bars too far apart: gaps', controls: ['bel', 'bars'], set: { bel: 3 } },
      { id: 'more', label: 'Closer bars: covered, but slower', controls: ['bars', 'bel'], set: { bel: 1.3, bars: 7 } },
    ] },
  ],
  controls: [
    { title: 'Antenna', items: [
      { id: 'rpm', label: 'Turns per minute', unit: 'rpm', min: 3, max: 30, step: 1, show: (s) => s.case === 'circular' },
      { id: 'half', label: 'Half width of the sector', unit: '°', k: 1 / deg, min: 10 * deg, max: 80 * deg, step: deg, show: (s) => s.case === 'sector' },
      { id: 'az0', label: 'Middle of the sector', unit: '°', k: 1 / deg, min: -180 * deg, max: 180 * deg, step: deg, show: (s) => s.case === 'sector' },
      { id: 'D', label: 'Antenna width', unit: 'm', min: 0.3, max: 4, step: 0.1, show: (s) => s.case !== 'raster' },
      { id: 'bel', label: 'Step between bars', unit: '°', min: 1, max: 4, step: 0.1, show: (s) => s.case === 'raster' },
      { id: 'bars', label: 'Bars', unit: '', min: 1, max: 8, step: 1, show: (s) => s.case === 'raster' },
      { id: 'bw', label: 'Beam width', unit: '°', min: 0.8, max: 4, step: 0.1, show: (s) => s.case === 'raster' },
      { id: 'dwell', label: 'Time per bar', unit: 's', min: 0.5, max: 3, step: 0.1, show: (s) => s.case === 'raster' },
    ] },
    { title: 'Screen', show: (s) => s.case !== 'raster', items: [
      { id: 'persist', label: 'Glow lasts', unit: 's', min: 0.5, max: 10, step: 0.5 }, { id: 'rain', label: 'Rain', type: 'check' }, { id: 'fast', label: 'A fast jet', type: 'check' },
    ] },
  ],
  hud: [{ id: 'a', label: 'beam' }, { id: 'b', label: 'every aircraft' }, { id: 'c', label: 'the radar' }],

  setup(ctx) {
    const { state, time, hud, stage } = ctx, air = createAir(ctx, { center: [0, 0.3] }), radar = air.radar(), jets = [...TRAFFIC, JET].map(() => air.jet()), T3 = THREE;
    const fan = air.group(), fmat = air.mat(COL.beam, 0.3), sheet = new T3.Mesh(new T3.BufferGeometry(), fmat), wedge = new T3.Mesh(new T3.CircleGeometry(RS, 12, -0.5, 1), air.mat(COL.beam, 0.14)); fan.add(sheet, wedge);
    sheet.geometry.setAttribute('position', new T3.BufferAttribute(new Float32Array([0, 0, 0, RS, 0, FLOOR, RS, 0, 0.9]), 3)); sheet.userData.noFit = wedge.userData.noFit = true; wedge.position.z = FLOOR + 0.03;
    const circle = (c, r, n = 90) => { const s = []; for (let i = 0; i < n; i++) for (const j of [i, i + 1]) s.push(c[0] + r * Math.cos(2 * Math.PI * j / n), c[1] + r * Math.sin(2 * Math.PI * j / n), c[2]); return s; };
    const rings = air.curve({ max: 400, width: 1.1, color: '--ink-dim' }), limits = air.curve({ max: 2, width: 1.6, color: COL.beam, dashed: true });
    // the round screen, facing the viewer; the last echo of every target glows and fades
    const scope = air.group(); scope.position.set(...SC); scope.add(new T3.Mesh(new T3.CircleGeometry(RP + 0.12, 72), air.mat('--panel', 1)));
    const grat = air.curve({ parent: scope, max: 420, width: 1, color: COL.vel }), ray = air.curve({ parent: scope, max: 1, width: 3, color: COL.vel }), blips = new T3.InstancedMesh(new T3.PlaneGeometry(1, 1), new T3.MeshBasicMaterial({ transparent: true, blending: T3.NormalBlending }), 500); blips.frustumCulled = false; blips.userData.noFit = true; scope.add(blips);
    { const g = []; for (const r of [0.25, 0.5, 0.75, 1]) g.push(...circle([0, 0, 0.01], RP * r)); for (let i = 0; i < 6; i++) { const a = Math.PI * i / 6; g.push(-RP * Math.cos(a), -RP * Math.sin(a), 0.01, RP * Math.cos(a), RP * Math.sin(a), 0.01); } grat.segments(g); grat.material.transparent = true; grat.material.opacity = 0.35; }
    const M = new T3.Matrix4(), Q = new T3.Quaternion(), P = new T3.Vector3(), S = new T3.Vector3(), Z = new T3.Vector3(0, 0, 1), col = new T3.Color(), back = new T3.Color(), r0 = rng(21);
    const rain = Array.from({ length: 160 }, () => [35 + 28 * r0(), 0.9 + 0.8 * r0()]);
    // bar search: a wall in the sky with the path of the beam
    const wall = air.group(), pane = new T3.Mesh(new T3.PlaneGeometry(1, 1), air.mat(COL.beam, 0.07)), path = air.curve({ parent: wall, max: 40, width: 2, color: COL.beam }), cone = new T3.Mesh(new T3.ConeGeometry(1, 1, 36, 1, true).translate(0, -0.5, 0).rotateZ(Math.PI / 2), air.mat(COL.beam, 0.28)), seen = air.strip(), foot = air.curve({ parent: wall, max: 48, width: 2.4, color: COL.beam }), gap = [0, 1, 2, 3, 4, 5, 6].map(() => { const m = new T3.Mesh(new T3.PlaneGeometry(1, 1), air.mat(COL.bad, 0.2)); m.rotation.set(Math.PI / 2, Math.PI / 2, 0); m.userData.noFit = true; wall.add(m); return m; });
    pane.rotation.set(Math.PI / 2, Math.PI / 2, 0); pane.userData.noFit = cone.userData.noFit = true; wall.add(pane, cone); seen.show(false);
    const H = (el) => FLOOR + 0.25 + ELK * el * 2, RA = [-4.6, 0];

    function plan() {
      const t = time.t, sector = state.case === 'sector', T = sector ? state.Tsec * state.half / (40 * deg) : 60 / state.rpm, bw = beamWidth(state.D), az = sector ? sweeping(t, T, state.az0, state.half) : turning(t, T), age = (b) => (sector ? ageSweeping(t, T, state.az0, state.half, b) : ageTurning(t, T, b));
      radar.set(C[0], C[1], Math.PI / 2 - az, 0.62); fan.position.set(C[0], C[1], 0); fan.rotation.z = Math.PI / 2 - az; wedge.scale.y = 1; const w = Math.max(bw, 1.2 * deg); if (wedge.userData.w !== w) { wedge.userData.w = w; wedge.geometry.dispose(); wedge.geometry = new T3.CircleGeometry(RS, 12, -w / 2, w); }
      rings.segments([...circle([...C, FLOOR + 0.02], RS), ...circle([...C, FLOOR + 0.02], RS / 2)]); limits.segments(sector ? [1, -1].flatMap((q) => { const a = Math.PI / 2 - state.az0 + q * state.half; return [C[0], C[1], FLOOR + 0.03, C[0] + RS * Math.cos(a), C[1] + RS * Math.sin(a), FLOOR + 0.03]; }) : []);
      scope.quaternion.copy(stage.camera.quaternion); ray.segments([0, 0, 0.05, RP * Math.sin(az), RP * Math.cos(az), 0.05]); back.set(ctx.cssVar('--panel')); const glow = ctx.cssVar(COL.vel); let n = 0, unseen = 0;
      const blip = (x, y, a, s) => { const R = Math.hypot(x, y); if (R > RMAX || n >= 500 || !(a < 1e6)) return; const br = s * Math.exp(-a / state.persist); if (br < 0.03) return; const b = Math.atan2(x, y); Q.setFromAxisAngle(Z, -b); M.compose(P.set(x / RMAX * RP, y / RMAX * RP, 0.03), Q, S.set(Math.max(0.07, R / RMAX * RP * bw * 1.3), 0.08, 1)); blips.setMatrixAt(n, M); blips.setColorAt(n, col.set(glow).lerp(back, 1 - br)); n++; };
      if (state.rain) for (const [R, b] of rain) blip(R * Math.sin(b), R * Math.cos(b), age(b), 0.5);
      const list = state.fast ? [...TRAFFIC, JET] : TRAFFIC; jets.forEach((j, i) => { const q = list[i]; if (!q) return j.hide();
        const at = (s) => [q.R * Math.sin(q.b) + q.v[0] * s, q.R * Math.cos(q.b) + q.v[1] * s], [x, y] = at(t), a = age(Math.atan2(x, y)), hot = Math.exp(-3 * a), [xe, ye] = a < t ? at(t - a) : at(t);
        j.set(C[0] + x / RMAX * RS, C[1] + y / RMAX * RS, { heading: Math.atan2(q.v[1], q.v[0]), size: 0.3, alpha: a === Infinity ? 0.35 : 1 }); j.glow(hot); blip(xe, ye, a, 1); if (a === Infinity) unseen++; });
      blips.count = n; blips.instanceMatrix.needsUpdate = true; if (blips.instanceColor) blips.instanceColor.needsUpdate = true;
      air.say('s', 'the screen', SC[0], SC[1] - 1.4, SC[2] - 2.05); air.say('r', '100 km', C[0] + RS * 0.72, C[1] + RS * 0.72, FLOOR); const apart = 0.06 / bw;
      hud.set('a', `${fmt(bw / deg)}° wide: ${fmt(bw * 60)} km across at 60 km${apart < 1 ? ', wider than the gap between the two aircraft there: they show as one' : ''}`, apart < 1 ? 'bad' : ''); hud.set('b', sector ? `inside: refreshed about every ${fmt(T / 2)} s; outside: never` : `is refreshed every ${fmt(T)} s; an airliner moves ${fmt(0.25 * T, 2)} km in that time`); hud.set('c', unseen ? `never sees ${unseen} of the ${list.length} aircraft ✗` : 'sees all of them, a little late ✓', unseen ? 'bad' : 'good');
    }

    function climb() {
      const t = time.t, n = state.bars, { bar, x } = raster(t, n, state.dwell), el = barElevation(bar, n, state.bel), y = -x * WY, z = H(el), r = state.bw / 2 * ELK * 2, s = [];
      radar.set(RA[0], RA[1], Math.atan2(y, WX - RA[0]), 0.62);
      for (let k = 0; k < n; k++) { const zk = H(barElevation(k, n, state.bel)); s.push(WX, -WY, zk, WX, WY, zk); if (k + 1 < n) { const e = k % 2 ? WY : -WY; s.push(WX, e, zk, WX, e, H(barElevation(k + 1, n, state.bel))); } } path.segments(s);
      const top = H(n * state.bel), z0 = H(0); pane.position.set(WX + 0.02, 0, (top + z0) / 2); pane.scale.set(2 * WY, top - z0, 1); // the plane is turned into y–z
      gap.forEach((g, k) => { const free = (state.bel - state.bw) * ELK * 2; g.visible = k + 1 < n && free > 0.01; if (g.visible) { g.position.set(WX + 0.01, 0, H(barElevation(k, n, state.bel) + state.bel / 2)); g.scale.set(2 * WY, free, 1); } });
      const d = new T3.Vector3(WX - RA[0], y, z), L = d.length(); cone.position.set(RA[0], 0, 0); cone.scale.set(L, r, r); cone.quaternion.setFromUnitVectors(new T3.Vector3(1, 0, 0), d.normalize());
      const f = []; for (let i = 0; i < 32; i++) for (const j of [i, i + 1]) f.push(WX - 0.02, y + r * Math.cos(Math.PI * j / 16), z + r * Math.sin(Math.PI * j / 16)); foot.segments(f);
      let hit = 0; SKY.forEach((q, i) => { let a = Infinity; for (let k = 0; k < n; k++) if (Math.abs(barElevation(k, n, state.bel) - q.el) < state.bw / 2) a = Math.min(a, ageRaster(t, n, state.dwell, k, q.x)); const ok = a < Infinity; if (ok) hit++; jets[i].set(WX - 0.1, -q.x * WY, { z: H(q.el), heading: Math.PI, size: 0.42, alpha: ok ? 1 : 0.55, drop: false }); jets[i].glow(ok ? Math.exp(-2.5 * a) : 0); air.say(`j${i}`, ok ? (a > 100 ? '' : `seen ${a.toFixed(1)} s ago`) : 'missed', WX, -q.x * WY, H(q.el) - 0.34, ok ? COL.vel : COL.bad); });
      air.say('p', `bar ${bar + 1} of ${n}`, WX, WY + 0.75, z, COL.beam);
      hud.set('a', `${state.bw}° wide, steps of ${state.bel}°${state.bel > state.bw ? `: gaps of ${fmt(state.bel - state.bw, 2)}° between the bars` : ': the bars overlap'}`, state.bel > state.bw ? 'bad' : 'good'); hud.set('b', `is looked at every ${n} × ${state.dwell} = ${fmt(n * state.dwell)} s`); hud.set('c', `finds ${hit} of the 3 aircraft${hit < 3 ? ' ✗' : ' ✓'}; the sky above ${fmt(n * state.bel)}° is not searched`, hit < 3 ? 'bad' : 'good');
    }
    return {
      changed(id) {
        const w = state.case === 'raster'; if (id === '*') { air.clear(); for (const j of jets) j.hide(); fan.visible = scope.visible = rings.object.visible = !w; limits.object.visible = !w; wall.visible = w; }
        ctx.setClock(w ? 2 * state.bars * state.dwell : state.case === 'sector' ? 30 : Math.ceil(40 / (60 / state.rpm)) * 60 / state.rpm);
      },
      update() { if (state.case === 'raster') climb(); else plan(); },
      theme() { air.theme(); },
    };
  },
};
