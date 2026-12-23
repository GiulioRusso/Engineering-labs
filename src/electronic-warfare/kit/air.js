// What every radar scene of this subject is made of, seen from the side and a little above: a ground with a
// grid, lit radars and jets with shadows, waves, labels, and measured signals that stand on the ground in
// front of the objects they come from, so that a peak is right below its aircraft.
// x: distance from the radar, y: across, z: up. The line of sight lies on z = 0, the ground at FLOOR.
import * as THREE from 'three';
import { beamGain } from '../beams/model.js';
import { createKit, clamp, mod, smooth, fmt, samples } from '../../lib/viz/kit.js';
import { createWaveField } from '../../lib/viz/wavefield.js';
import { createJet, createRadarSet, createScenery } from '../../lib/viz/models.js';

export const FLOOR = -1.15, RX = -5;
export const COL = { tx: '--c-I', echo: '--c-B', beam: '--c-F', target: '--c-E', vel: '--c-v', bad: '--c-north', ref: '--c-ref' };
export const CAMS = {
  near: { pos: [0, -9.5, 7.2], target: [0, 0, -0.2] }, low: { pos: [0, -10.5, 5], target: [0, 0, -0.4] }, high: { pos: [0, -7, 9.5], target: [0, 0, -0.4] },
  top: { pos: [0, -0.01, 12] }, front: { pos: [0, -12, 1.2], target: [0, 0, 0] }, side: { pos: [12, -3, 4], target: [0, 0, 0] }, iso: { pos: [7, -9, 6.5], target: [0, 0, -0.3] },
};
export { clamp, mod, smooth, fmt, samples };

export function createAir(ctx, { center = [0, 0.5], radius = 11 } = {}) {
  const api = createKit(ctx, { floor: FLOOR, center, radius }), { root, ground, keep } = api;
  return Object.assign(api, {
    wave: (o = {}) => keep(createWaveField(root, { from: [RX, 0], size: [13, 6], center: [0.6, 0], width: 1.9, colors: [COL.tx, COL.echo], ...o })),
    scenery: (items, to = root) => keep(createScenery(to, items, FLOOR)),
    radar(o = {}) {
      const r = keep(createRadarSet(o.parent || root, o.color)), s = ground.shadow();
      return { ...r, hide() { r.group.visible = false; s(0, 0, 0); }, set(x, y, az = 0, size = 0.72) { r.set(x, y, 0, az, size); s(x, y, 1.05 * size, 0.85 * size); } };
    },
    // a jet with its shadow; heading: rad from +x; alpha < 1 for a ghost (something the radar believes in)
    jet(o = {}) {
      const j = keep(createJet(o.parent || root, o.color || COL.target)), s = ground.shadow(), line = api.curve({ max: 1, width: 1, color: '--ink-dim', dashed: true, parent: o.parent || root });
      return {
        ...j, hide() { j.group.visible = line.object.visible = false; s(0, 0, 0); },
        set(x, y, { z = 0, heading = Math.PI, bank = 0, size = 0.72, alpha = 1, drop = true } = {}) {
          j.set(x, y, z, { heading, bank, size }); j.opacity(alpha); s(x, y, 0.85 * size * alpha, 0.55 * size * alpha, heading);
          line.object.visible = drop && alpha > 0.05; if (drop) line.segments([x, y, z - 0.12, x, y, FLOOR]);
        },
      };
    },
    // a beam from the radar: its pattern turned around its own axis, so it looks like a balloon. shape(width in °), light(0–1);
    // angles are drawn X times too big
    lobe(color, { len = 8.6, X = 8 } = {}) { const g = api.group(), m = new THREE.Mesh(new THREE.BufferGeometry(), api.mat(color, 0.24)), edge = api.curve({ parent: g, max: 160, width: 1.6, color }); m.userData.noFit = true; m.material.side = THREE.FrontSide; g.position.set(RX, 0, 0); g.add(m); let last = 0;
      return { g, m, edge, shape(bw) { if (bw === last) return; last = bw; const p = samples(0, 1, 50).map((u) => { const a = 2.1 * bw * u, r = len * Math.sqrt(beamGain(a, bw)); return [r * Math.cos(a * X * Math.PI / 180), r * Math.sin(a * X * Math.PI / 180)]; }).filter(([, y], i) => y >= 0 || !i); p.push([0, 0]); m.geometry.dispose(); m.geometry = new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(Math.max(0, y), x)), 40).rotateZ(-Math.PI / 2); edge.set([...p.flatMap(([x, y]) => [x, y, 0]), ...[...p].reverse().flatMap(([x, y]) => [x, -y, 0])]); }, light(o) { m.material.opacity = 0.05 + 0.24 * o; edge.material.transparent = true; edge.material.opacity = 0.3 + 0.7 * o; } }; },
  });
}
