// What every radar scene of this subject is made of, seen from the side and a little above: a ground with a
// grid, lit radars and jets with shadows, waves, labels, and measured signals that stand on the ground in
// front of the objects they come from, so that a peak is right below its aircraft.
// x: distance from the radar, y: across, z: up. The line of sight lies on z = 0, the ground at FLOOR.
import * as THREE from 'three';
import { beamGain } from '../beams/model.js';
import { createCurve } from '../../lib/viz/curve.js';
import { createVector } from '../../lib/viz/vector.js';
import { createWaveField } from '../../lib/viz/wavefield.js';
import { createJet, createRadarSet, createScenery, createGround } from '../../lib/viz/models.js';

export const FLOOR = -1.15, RX = -5;
export const COL = { tx: '--c-I', echo: '--c-B', beam: '--c-F', target: '--c-E', vel: '--c-v', bad: '--c-north', ref: '--c-ref' };
export const CAMS = {
  near: { pos: [0, -9.5, 7.2], target: [0, 0, -0.2] }, low: { pos: [0, -10.5, 5], target: [0, 0, -0.4] }, high: { pos: [0, -7, 9.5], target: [0, 0, -0.4] },
  top: { pos: [0, -0.01, 12] }, front: { pos: [0, -12, 1.2], target: [0, 0, 0] }, side: { pos: [12, -3, 4], target: [0, 0, 0] }, iso: { pos: [7, -9, 6.5], target: [0, 0, -0.3] },
};
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mod = (a, m) => ((a % m) + m) % m;
export const smooth = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
export const fmt = (v, d = 3) => (Number.isFinite(v) ? String(Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(d))).replace('-', '−') : '∞');
export const samples = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));

export function createAir(ctx, { center = [0, 0.5], radius = 11 } = {}) {
  const { stage } = ctx, root = new THREE.Group(); ctx.scene.add(root);
  const parts = [], keep = (x) => { parts.push(x); return x; }, labels = {};
  const ground = keep(createGround(root, { z: FLOOR, center, radius }));
  const mat = (color, opacity) => { const m = new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }); keep({ theme: () => m.color.set(ctx.cssVar(color)) }).theme(); return m; };
  const api = {
    root, ground, keep, mat, group: (to = root) => { const g = new THREE.Group(); to.add(g); return g; },
    curve: (o = {}) => keep(createCurve(stage, { parent: root, max: 600, width: 2, ...o })),
    vector: (color, radius = 0.035, to = root) => keep(createVector(to, color, '', { radius })),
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
    // text at a point; the same id moves its label; an empty text hides it
    say(id, text, x = 0, y = 0, z = 0, color = '') {
      const l = labels[id] || (labels[id] = (() => { const n = ctx.label('', 'tick blk'); root.add(n); return n; })());
      l.visible = !!text; if (!text) return;
      if (l.element.textContent !== text) l.element.textContent = text; l.element.style.color = color ? `var(${color})` : ''; l.position.set(x, y, z);
    },
    clear() { for (const l of Object.values(labels)) l.visible = false; },
    // a measured signal standing on the ground along y = const: a filled curve. set(xs, heights)
    trace({ y = -1.9, color = COL.echo, max = 500, width = 2.2, opacity = 0.28, z = FLOOR, parent = root } = {}) {
      const g = new THREE.BufferGeometry(), a = new Float32Array(max * 6), idx = []; g.setAttribute('position', new THREE.BufferAttribute(a, 3));
      for (let i = 0; i + 1 < max; i++) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2); g.setIndex(idx);
      const m = new THREE.Mesh(g, mat(color, opacity)); m.frustumCulled = false; m.userData.noFit = true; m.renderOrder = 1; parent.add(m);
      const c = api.curve({ max, width, color, parent }), show = (on) => { m.visible = c.object.visible = on; };
      return { object: m, line: c, show, set(xs, h, y0 = y) {
        const n = Math.min(max, xs.length), p = []; for (let i = 0; i < n; i++) { a.set([xs[i], y0, z, xs[i], y0, z + h[i]], 6 * i); p.push(xs[i], y0, z + h[i]); }
        g.setDrawRange(0, 6 * (n - 1)); g.attributes.position.needsUpdate = true; c.set(p); show(true);
      } };
    },
    // a see-through box with bright edges: a gate, a filter window, a slab. set(x0, x1, y0, y1, z0, z1)
    box({ color = COL.vel, opacity = 0.16, parent = root } = {}) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat(color, opacity)), e = api.curve({ max: 12, width: 1.8, color, parent }), show = (on) => { m.visible = e.object.visible = on; };
      m.userData.noFit = true; m.renderOrder = 3; parent.add(m);
      // fade(face, edges): opacities
      return { show, fade(o, q) { m.material.opacity = o; e.material.transparent = true; e.material.opacity = q; }, set(x0, x1, y0, y1, z0, z1) {
        m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.scale.set(Math.max(1e-4, x1 - x0), Math.max(1e-4, y1 - y0), Math.max(1e-4, z1 - z0)); show(true);
        const s = [];
        for (const p of [y0, y1]) for (const r of [z0, z1]) s.push(x0, p, r, x1, p, r);
        for (const p of [x0, x1]) for (const r of [z0, z1]) s.push(p, y0, r, p, y1, r);
        for (const p of [x0, x1]) for (const r of [y0, y1]) s.push(p, r, z0, p, r, z1);
        e.segments(s);
      } };
    },
    // a flat coloured patch on the ground. set(x0, x1, y0, y1)
    strip({ color = COL.vel, opacity = 0.2, parent = root } = {}) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat(color, opacity)); m.userData.noFit = true; parent.add(m);
      return { show(on) { m.visible = on; }, set(x0, x1, y0, y1) { m.visible = true; m.position.set((x0 + x1) / 2, (y0 + y1) / 2, FLOOR + 0.012); m.scale.set(Math.max(1e-4, x1 - x0), Math.max(1e-4, y1 - y0), 1); } };
    },
    // a picture lying on the ground, nx × ny texels: place(x0, x1, y0, y1), then paint((i, j, rgb) => alpha 0–1), j from the front
    print({ nx = 256, ny = 128, parent = root, smooth = true } = {}) {
      const tex = new THREE.DataTexture(new Uint8Array(nx * ny * 4), nx, ny); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = smooth ? THREE.LinearFilter : THREE.NearestFilter;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })), rgb = [0, 0, 0]; m.userData.noFit = true; parent.add(m);
      return { object: m, show(on) { m.visible = on; },
        place(x0, x1, y0, y1) { m.visible = true; m.position.set((x0 + x1) / 2, (y0 + y1) / 2, FLOOR + 0.02); m.scale.set(x1 - x0, y1 - y0, 1); },
        paint(f) { const d = tex.image.data; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = f(i, j, rgb), k = 4 * (j * nx + i); d[k] = 255 * rgb[0]; d[k + 1] = 255 * rgb[1]; d[k + 2] = 255 * rgb[2]; d[k + 3] = 255 * a; } tex.needsUpdate = true; } };
    },
    // n boxes standing on the ground, each with its own place, size and colour. set(i, x, y, width, height, color), then done(count)
    bars({ n = 40, depth = 0.5, parent = root } = {}) {
      const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.05 }), n);
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), c = new THREE.Color(); m.frustumCulled = false; m.userData.noFit = true; parent.add(m);
      for (let i = 0; i < n; i++) m.setColorAt(i, c);
      return { object: m, show(on) { m.visible = on; },
        set(i, x, y, w, h, color, z = FLOOR) { M.compose(P.set(x, y, z), Q, S.set(w, depth, Math.max(0.004, h))); m.setMatrixAt(i, M); m.setColorAt(i, c.set(color)); },
        done(k = n) { m.count = k; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.visible = true; } };
    },
    // a round dial that faces the viewer: one hand and the sector it has swept, in turns, clockwise from the top
    dial({ at = [0, -2.6, -1.4], r = 0.95, color = '--accent', ticks = [] } = {}) {
      const g = api.group(); g.position.set(...at); g.add(new THREE.Mesh(new THREE.CircleGeometry(r, 64), mat('--panel', 0.94)));
      const pie = new THREE.Mesh(new THREE.BufferGeometry(), mat(color, 0.35)); pie.userData.noFit = true; pie.position.z = 0.015; g.add(pie);
      const rim = api.curve({ parent: g, max: 140, width: 1.6, color: '--ink-dim' }), hand = api.curve({ parent: g, max: 1, width: 4, color: '--ink' }), A = (x) => Math.PI / 2 - 2 * Math.PI * x, s = [];
      for (let i = 0; i < 64; i++) for (const j of [i, i + 1]) s.push(r * Math.cos(2 * Math.PI * j / 64), r * Math.sin(2 * Math.PI * j / 64), 0.01);
      for (let i = 0; i < 40; i++) for (const q of [i % 10 ? 0.93 : 0.84, 1]) s.push(q * r * Math.cos(A(i / 40)), q * r * Math.sin(A(i / 40)), 0.01);
      rim.segments(s);
      const names = ticks.map((u) => { const l = ctx.label('', 'tick blk'); l.position.set((r + 0.25) * Math.cos(A(u)), (r + 0.17) * Math.sin(A(u)), 0); g.add(l); return l; });
      const under = ctx.label('', 'tick blk'); under.position.set(0, -r - 0.42, 0); g.add(under); let last = '';
      const write = (l, t) => { if (l.element.textContent !== t) l.element.textContent = t; };
      return { group: g, show(on) { g.visible = on; }, set({ hand: h, from = 0, sweep = 0, text = '', at: names2 = [] }) {
        g.visible = true; g.quaternion.copy(stage.camera.quaternion); hand.segments([0, 0, 0.03, 0.9 * r * Math.cos(A(h)), 0.9 * r * Math.sin(A(h)), 0.03]);
        const key = `${from.toFixed(3)},${sweep.toFixed(3)}`; if (key !== last) { last = key; pie.geometry.dispose(); pie.geometry = new THREE.CircleGeometry(0.8 * r, 48, A(from + sweep), 2 * Math.PI * Math.min(1, sweep)); }
        write(under, text); names2.forEach((t, i) => write(names[i], t));
      } };
    },
    theme() { for (const p of parts) p.theme(); },
  };
  return api;
}
