// The pieces of a lit scene: a ground with a grid and shadows, solid balls, blocks, rods, springs and wheels, signals
// that stand like walls, glass boxes, pictures lying on the ground, dials and labels. A lab takes what it needs:
//   const k = createKit(ctx), b = k.ball({ color: '--c-E' }); … b.set(x, y, z);   theme() { k.theme(); }
// x: to the right, y: away from the viewer, z: up. The ground is at `floor`; `front` cameras look along +y.
import * as THREE from 'three';
import { createCurve } from './curve.js';
import { createVector } from './vector.js';
import { createGround } from './models.js';

export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mod = (a, m) => ((a % m) + m) % m, mix = (a, b, u) => a + (b - a) * u;
export const smooth = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
// there and back within one loop of length 1: 0 for a while, up, 1 for a while, down
export const sway = (u, rest = 0.12, move = 0.28) => { u = mod(u, 1); return smooth((u - rest) / move) - smooth((u - (1 - move)) / move); };
export const fmt = (v, d = 3) => (Number.isFinite(v) ? String(Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(d))).replace('-', '−') : '∞');
export const samples = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
// the view only comes closer than these to frame what is shown, so they start far
export const KITCAMS = {
  // a drawing: graphs and what happens in one plane. No perspective, no turning; depth (y) only says what is in front
  flat: { pos: [0, -16, 0], target: [0, 0, 0], plane: true }, map: { pos: [0, -0.01, 17], plane: true },
  front: { pos: [0, -16, 3.6], target: [0, 0, 0] }, above: { pos: [0, -12.5, 10], target: [0, 0, -0.3] }, iso: { pos: [8.5, -13, 8], target: [0, 0, 0] }, field: { pos: [0, -11, 11.5], target: [0, 0.2, 0] }, helix: { pos: [6.5, -13.5, 6], target: [0, 0, 0] }, top: { pos: [0, -0.01, 17] }, side: { pos: [17, -3, 4], target: [0, 0, 0] },
};

export function createKit(ctx, { floor: FLOOR = -1.6, center = [0, 0.5], radius = 11, ground: withGround = true } = {}) {
  const { stage } = ctx, root = new THREE.Group(); ctx.scene.add(root);
  const parts = [], keep = (x) => { parts.push(x); return x; }, labels = {}, shades = [];
  const ground = withGround ? keep(createGround(root, { z: FLOOR, center, radius })) : null;
  const mat = (color, opacity) => { const m = new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }); keep({ theme: () => m.color.set(ctx.cssVar(color)) }).theme(); return m; };
  const api = {
    root, ground, keep, mat, css: (v) => ctx.cssVar(v), group: (to = root) => { const g = new THREE.Group(); to.add(g); return g; },
    curve: (o = {}) => keep(createCurve(stage, { parent: root, max: 600, width: 2, ...o })),
    vector: (color, radius = 0.035, to = root) => keep(createVector(to, color, '', { radius })),
    // a solid, lit object from any geometry. set(x, y, z), color(css variable), fade(opacity), glow(0–1)
    solid(geo, { color = '--c-ref', parent = root, metal = 0.08, rough = 0.42, shadow = 0 } = {}) {
      const m = new THREE.MeshStandardMaterial({ roughness: rough, metalness: metal, side: THREE.DoubleSide, transparent: true }), mesh = new THREE.Mesh(geo, m), s = shadow && ground ? ground.shadow() : null; if (s) { s(0, 0, 0); shades.push(s); } let v = color; parent.add(mesh);
      const o = { mesh, theme() { m.color.set(ctx.cssVar(v)); }, color(c) { if (c !== v) { v = c; o.theme(); } return o; }, fade(a) { m.opacity = a; m.depthWrite = a > 0.6; return o; }, glow(u) { m.emissive.copy(m.color).multiplyScalar(u); return o; }, show(on) { mesh.visible = on; if (s && !on) s(0, 0, 0); return o; },
        set(x, y, z) { mesh.visible = true; mesh.position.set(x, y, z); if (s) s(x, y, shadow, shadow * 0.6); return o; } };
      o.theme(); return keep(o);
    },
    ball: ({ r = 0.16, ...o } = {}) => api.solid(new THREE.SphereGeometry(r, 32, 20), { shadow: r * 1.3, ...o }),
    block: ({ size: [w, d, h] = [1, 1, 1], ...o } = {}) => api.solid(new THREE.BoxGeometry(w, d, h), o),
    disc: ({ r = 0.5, h = 0.1, ...o } = {}) => api.solid(new THREE.CylinderGeometry(r, r, h, 48), o),                       // axis along y: seen from the front as a circle
    // a straight rod between two points
    rod({ r = 0.04, color = '--c-south', parent = root, metal = 0.4 } = {}) {
      const o = api.solid(new THREE.CylinderGeometry(1, 1, 1, 16), { color, parent, metal }), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
      return { ...o, between(a, b) { d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = Math.max(1e-6, d.length()); o.mesh.visible = true; o.mesh.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); o.mesh.scale.set(r, L, r); o.mesh.quaternion.setFromUnitVectors(up, d.normalize()); } };
    },
    // a coil spring between two points
    spring({ turns = 9, r = 0.16, color = '--ink-dim', width = 3, parent = root } = {}) {
      const n = turns * 18, c = api.curve({ max: n + 5, width, color, parent }), A = new THREE.Vector3(), B = new THREE.Vector3(), t = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();
      return { ...c, between(a, b) { A.set(...a); B.set(...b); t.subVectors(B, A).normalize(); u.set(Math.abs(t.z) > 0.9 ? 1 : 0, 0, Math.abs(t.z) > 0.9 ? 0 : 1).cross(t).normalize(); v.crossVectors(t, u); const L = A.distanceTo(B), p = [...a];
        for (let i = 0; i <= n; i++) { const s = L * (0.08 + 0.84 * i / n), q = 2 * Math.PI * turns * i / n; p.push(A.x + t.x * s + r * (u.x * Math.cos(q) + v.x * Math.sin(q)), A.y + t.y * s + r * (u.y * Math.cos(q) + v.y * Math.sin(q)), A.z + t.z * s + r * (u.z * Math.cos(q) + v.z * Math.sin(q))); } c.set([...p, ...b]); } };
    },
    // a wheel seen from the front, with a knob on its rim: set(x, y, z, radius, angle from +x, counter-clockwise)
    wheel({ color = '--c-ref', knob = '--c-E', parent = root } = {}) {
      const g = api.group(parent), rim = api.solid(new THREE.TorusGeometry(1, 0.035, 12, 72).rotateX(Math.PI / 2), { color, parent: g }), face = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(Math.PI / 2), mat(color, 0.14)), hub = api.disc({ r: 0.09, h: 0.16, color: '--c-south', parent: g }), arm = api.rod({ r: 0.035, color: '--c-south', parent: g }), k = api.solid(new THREE.SphereGeometry(0.12, 28, 18), { color: knob, parent: g });
      g.add(face); return { group: g, rim, hub, knob: k, show(on) { g.visible = on; }, set(x, y, z, R, a) { g.visible = true; g.position.set(x, y, z); rim.mesh.scale.set(R, 1, R); face.scale.set(R, 1, R); const c = R * Math.cos(a), s = R * Math.sin(a); arm.between([0, -0.05, 0], [c, -0.05, s]); k.mesh.position.set(c, -0.1, s); return [x + c, y - 0.1, z + s]; } };
    },
    // a time axis or any straight scale with an arrow and ticks: set(x0, x1, y, z, [[x, text], …], title)
    axis({ color = '--ink-dim', id = `axis${parts.length}` } = {}) {
      const c = api.curve({ max: 60, width: 1.6, color }); let n = 0;
      return { show(on) { c.object.visible = on; if (!on) { for (let i = 0; i < n; i++) api.say(`${id}${i}`, ''); api.say(`${id}t`, ''); } }, set(x0, x1, y, z, ticks = [], title = '') {
        c.object.visible = true; c.segments([x0, y, z, x1, y, z, x1, y, z, x1 - 0.14, y, z + 0.07, x1, y, z, x1 - 0.14, y, z - 0.07, ...ticks.flatMap(([x]) => [x, y, z - 0.06, x, y, z + 0.06])]);
        ticks.forEach(([x, t], i) => api.say(`${id}${i}`, t, x, y, z - 0.24)); for (let i = ticks.length; i < n; i++) api.say(`${id}${i}`, ''); n = ticks.length; api.say(`${id}t`, title, x1 + 0.12, y, z + 0.2);
      } };
    },
    // text at a point; the same id moves its label; an empty text hides it; colour 'white': written on a solid;
    // ax: which part of the text sits at the point (0 its left edge, 1 its right edge)
    say(id, text, x = 0, y = 0, z = 0, color = '', ax = 0.5) {
      const l = labels[id] || (labels[id] = (() => { const n = ctx.label('', 'tick blk'); root.add(n); return n; })());
      l.visible = !!text; if (!text) return;
      if (l.element.textContent !== text) l.element.textContent = text; l.element.style.color = color === 'white' ? '#fff' : color ? `var(${color})` : ''; l.element.style.textShadow = color === 'white' ? 'none' : ''; l.position.set(x, y, z); l.center.set(ax, 0.5);
    },
    clear() { for (const l of Object.values(labels)) l.visible = false; },
    // a measured signal standing on the ground along y = const: a filled curve. set(xs, heights, y, height of its zero)
    trace({ y = -1.9, color = '--c-B', max = 500, width = 2.2, opacity = 0.28, z = FLOOR, parent = root } = {}) {
      const g = new THREE.BufferGeometry(), a = new Float32Array(max * 6), idx = []; g.setAttribute('position', new THREE.BufferAttribute(a, 3));
      for (let i = 0; i + 1 < max; i++) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2); g.setIndex(idx);
      const m = new THREE.Mesh(g, mat(color, opacity)); m.frustumCulled = false; m.userData.noFit = true; m.renderOrder = 1; parent.add(m);
      const c = api.curve({ max, width, color, parent }), show = (on) => { m.visible = c.object.visible = on; };
      return { object: m, line: c, show, color(v) { m.material.color.set(ctx.cssVar(v)); c.color(v); }, set(xs, h, y0 = y, z0 = z) {
        const n = Math.min(max, xs.length), p = []; for (let i = 0; i < n; i++) { a.set([xs[i], y0, z0, xs[i], y0, z0 + h[i]], 6 * i); p.push(xs[i], y0, z0 + h[i]); }
        g.setDrawRange(0, 6 * (n - 1)); g.attributes.position.needsUpdate = true; c.set(p); show(true);
      } };
    },
    // a see-through box with bright edges: a gate, a filter window, a slab. set(x0, x1, y0, y1, z0, z1)
    box({ color = '--c-v', opacity = 0.16, parent = root } = {}) {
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
    strip({ color = '--c-v', opacity = 0.2, parent = root } = {}) {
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
    // a wave field on the ground. at(key, (x, y) => [re, im]) computes it once per key; wave(phase, gain) paints its sign
    // now, level((size, x, y) => 0–1) paints how strong it is
    field({ nx = 180, ny = 108, parent = root, plus = '--c-B', minus = '--c-I', edge = 14 } = {}) {
      const p = api.print({ nx, ny, parent }), re = new Float32Array(nx * ny), im = new Float32Array(nx * ny), col = new THREE.Color(), rgb = (v) => col.set(ctx.cssVar(v)).toArray(); let box = [-6, 6, -3.6, 3.6], last = '';
      const X = (i) => box[0] + (i + 0.5) / nx * (box[1] - box[0]), Y = (j) => box[2] + (j + 0.5) / ny * (box[3] - box[2]), rim = (i, j) => (edge ? Math.min(1, Math.min(i, nx - 1 - i, 1.4 * j, 1.4 * (ny - 1 - j)) / edge) : 1);
      return { show: p.show, place(...b) { if (b.join() !== box.join()) last = ''; box = b; p.place(...b); }, at(key, f) { if (key === last) return; last = key; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const [a, b] = f(X(i), Y(j)); re[j * nx + i] = a; im[j * nx + i] = b; } },
        wave(ph, gain = 1) { const c = Math.cos(ph), s = Math.sin(ph), A = rgb(plus), B = rgb(minus); p.paint((i, j, q) => { const n = j * nx + i, v = (re[n] * c - im[n] * s) * gain, k = v > 0 ? A : B; q[0] = k[0]; q[1] = k[1]; q[2] = k[2]; return Math.min(0.92, Math.abs(v)) * rim(i, j); }); },
        level(f, color = plus) { const A = rgb(color); p.paint((i, j, q) => { const n = j * nx + i, v = clamp(f(Math.hypot(re[n], im[n]), X(i), Y(j))), w = Math.max(0, v - 0.6) * 1.6; for (let c = 0; c < 3; c++) q[c] = A[c] + (1 - A[c]) * w; return v * rim(i, j); }); } };
    },
    // a lit, bendable surface of nu × nv cells: set((u, v) => [x, y, z]) with u, v from 0 to 1
    sheet({ nu = 60, nv = 40, color = '--c-B', opacity = 1, parent = root } = {}) {
      const g = new THREE.PlaneGeometry(1, 1, nu, nv), o = api.solid(g, { color, parent }); o.fade(opacity); o.mesh.frustumCulled = false;
      return Object.assign(o, { mold(f) { const a = g.attributes.position; for (let j = 0, n = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, n++) a.setXYZ(n, ...f(i / nu, j / nv)); a.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox(); o.mesh.visible = true; return o; } });
    },
    // n boxes standing on the ground, each with its own place, size and colour. set(i, x, y, width, height, color), then done(count)
    bars({ n = 40, depth = 0.5, parent = root } = {}) {
      const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.05 }), n);
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), c = new THREE.Color(); m.frustumCulled = false; m.userData.noFit = true; parent.add(m);
      for (let i = 0; i < n; i++) m.setColorAt(i, c);
      return { object: m, show(on) { m.visible = on; },
        set(i, x, y, w, h, color, z = FLOOR, d = depth) { M.compose(P.set(x, y, z), Q, S.set(w, d, Math.max(0.004, h))); m.setMatrixAt(i, M); m.setColorAt(i, c.set(color)); },
        done(k = n) { m.count = k; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.visible = true; } };
    },
    // a round dial that faces the viewer: one hand and the sector it has swept, in turns, clockwise from the top
    dial({ at = [0, -2.6, -1.4], r = 0.95, color = '--accent', ticks = [], parent = root } = {}) {
      const g = api.group(parent); g.position.set(...at); g.add(new THREE.Mesh(new THREE.CircleGeometry(r, 64), mat('--panel', 0.94)));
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
    // n little balls on thin rods, all along y = 0: set(i, x, foot, top, { y, glow, color }), then done(count)
    pins({ n = 40, color = '--c-E', r = 0.075, rod = 0.018, parent = root } = {}) {
      const P = Array.from({ length: n }, () => ({ s: api.rod({ parent, r: rod, color }), b: api.ball({ parent, r, color, shadow: 0 }) }));
      return { set(i, x, z0, z, { y = 0, glow = 0.25, color: c = color } = {}) { const p = P[i]; if (!p) return; p.s.color(c); p.b.color(c); p.s.between([x, y, z0], [x, y, z + 1e-4]); p.b.set(x, y - 0.02, z).glow(glow); }, done(m) { for (let i = m; i < n; i++) { P[i].s.show(false); P[i].b.show(false); } } };
    },
    // one group of objects per case: on(case, (group) => objects); run(draw, seconds, ambient) is what setup() returns.
    // reset() prepares what a case shows (trains a network, plans the steps): when it opens, and from the
    // start again when a control named in redo ('L act …') changes.
    // draw[case](objects, t, case) runs on every change and every frame; `always` cases may share a group: on('a b', …)
    cases() {
      const sets = [], axes = [], axis = (i) => (axes[i] ??= api.axis());
      return { axis, on(ids, make) { const g = api.group(); sets.push({ ids: ids.split(' '), g, o: make(g) }); }, run(draw, seconds = {}, { ambient = [], reset, redo = '' } = {}) {
        // seconds of a case: a number, or a rule (state) => number for a case that moves only sometimes; 0 hides the play bar
        const { state, time } = ctx; let D; const clock = (now) => { const q = seconds[state.case] || 0, d = typeof q === 'function' ? q(state) : q; if (now || (d !== D && !ctx.handles?.dragging)) { D = d; ctx.setClock(d, { ambient: ambient.includes(state.case) }); } };
        return { changed(id) { if (id !== '*') { if (redo.split(' ').includes(id)) { time.t = 0; reset?.(); } return; } api.clear(); axes.forEach((a) => a?.show(false)); for (const q of sets) q.g.visible = q.ids.includes(state.case); shades.forEach((q) => q(0, 0, 0)); reset?.(); clock(true); },
          update() { clock(); const q = sets.find((v) => v.ids.includes(state.case)); draw[state.case](q ? q.o : {}, time.t, state.case); }, theme() { api.theme(); } };
      } };
    },
    theme() { for (const p of parts) p.theme(); },
  };
  return api;
}
