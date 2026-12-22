// 3D kit shared by the radar modes: the sea, platforms (frigate, fighters, patrol aircraft, missile) built
// from primitives, the beam cone, pulses and echoes drawn as spherical caps (pooled), the line of sight
// with azimuth/elevation arcs, range rings, scan limits and a highlight ring. All built once, updated in
// place every frame. World: 1 unit = 10 km, z up, y north. Platform symbols are not to scale.
import * as THREE from 'three';
import { createCurve } from '../../lib/viz/curve.js';
import { createVector } from '../../lib/viz/vector.js';
import { at, WORLD, SHIP, CAP } from './model.js';

export const S = 1e-4;                                   // world units per metre
export const w = (p) => [p[0] * S, p[1] * S, p[2] * S];
// the colour language of every mode
export const COL = { tx: '--c-I', echo: '--c-B', beam: '--c-F', target: '--c-E', own: '--ink-dim', vel: '--c-v', gate: '--c-x', track: '--ink', ref: '--c-ref' };
const deg = Math.PI / 180, G = 0.8;                     // symbol size (world units)

// world direction for azimuth (from north, clockwise) and elevation; local beam frame: x right, y along, z up
const dir = (az, el) => new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
function frame(az, el, m = new THREE.Matrix4()) {
  const f = dir(az, el), r = new THREE.Vector3(Math.cos(az), -Math.sin(az), 0), u = new THREE.Vector3().crossVectors(r, f);
  return m.makeBasis(r, f, u);
}
function tri(pts) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); g.computeVertexNormals(); return g; }
// a unit spherical cap spanning ±a in azimuth and ±e in elevation around +y
function capGeometry(a, e, nu = 14, nv = 8) {
  const pos = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const x = -a + 2 * a * i / nu, y = -e + 2 * e * j / nv; pos.push(Math.sin(x) * Math.cos(y), Math.cos(x) * Math.cos(y), Math.sin(y)); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i; idx.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

function std(colorVar, ctx, extra = {}) { const m = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide, ...extra }); m.userData.v = colorVar; m.color.set(ctx.cssVar(colorVar)); return m; }
function flat(colorVar, ctx, opacity) { const m = new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }); m.userData.v = colorVar; m.color.set(ctx.cssVar(colorVar)); return m; }

// ------------------------------------------------------------------ platforms
function shape(kind) {
  const g = new THREE.Group(), add = (geo, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo); m.position.set(x, y, z); g.add(m); return m; };
  if (kind === 'fighter') {
    add(new THREE.CylinderGeometry(0.045, 0.06, 0.9, 10)); add(new THREE.ConeGeometry(0.045, 0.28, 10), 0, 0.59);
    add(tri([[-0.42, -0.3, 0], [0.42, -0.3, 0], [0, 0.22, 0]])); add(tri([[0, -0.45, 0], [0, -0.2, 0], [0, -0.44, 0.24]]));
  } else if (kind === 'patrol') {
    add(new THREE.CylinderGeometry(0.06, 0.06, 1, 10)); add(new THREE.ConeGeometry(0.06, 0.16, 10), 0, 0.58);
    add(new THREE.BoxGeometry(1.4, 0.13, 0.015), 0, 0.08); add(new THREE.BoxGeometry(0.46, 0.09, 0.012), 0, -0.44); add(tri([[0, -0.5, 0], [0, -0.32, 0], [0, -0.5, 0.2]]));
  } else if (kind === 'missile') {
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 10)); add(new THREE.ConeGeometry(0.03, 0.16, 10), 0, 0.48);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); add(tri([[0, -0.4, 0], [0, -0.22, 0], [0.11 * c, -0.4, 0.11 * s]])); }
  } else if (kind === 'ship') {
    const hull = new THREE.Shape([[-0.09, -0.5], [0.09, -0.5], [0.1, 0.25], [0, 0.55], [-0.1, 0.25]].map(([x, y]) => new THREE.Vector2(x, y)));
    add(new THREE.ExtrudeGeometry(hull, { depth: 0.06, bevelEnabled: false }), 0, 0, -0.03);
    add(new THREE.BoxGeometry(0.13, 0.3, 0.09), 0, -0.05, 0.07); add(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 6).rotateX(Math.PI / 2), 0, 0.02, 0.22);
  }
  return g;
}
// kind: 'fighter' | 'patrol' | 'missile' | 'ship'. set(pos m, heading rad from north); ship: antenna(az)
export function createPlatform(ctx, kind, colorVar) {
  const g = shape(kind), mat = std(colorVar, ctx); g.traverse((o) => { if (o.isMesh) o.material = mat; });
  g.scale.setScalar(G); ctx.scene.add(g);
  let ant = null;
  if (kind === 'ship') { ant = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.025, 0.06), std('--ink', ctx)); ant.position.set(0, 0.02, 0.34); g.add(ant); }
  const drop = createCurve(ctx.stage, { max: 1, width: 1, color: '--ink-dim', dashed: true });
  return {
    group: g, drop,
    set(p, heading = 0, { dropLine = true } = {}) {
      const q = w(p); g.position.set(q[0], q[1], Math.max(q[2], kind === 'ship' ? 0.012 : q[2])); g.rotation.set(0, 0, -heading); g.visible = true;
      drop.object.visible = dropLine && q[2] > 0.02; if (drop.object.visible) drop.segments([q[0], q[1], q[2], q[0], q[1], 0.001]);
    },
    antenna(az) { if (ant) ant.rotation.z = -az - g.rotation.z; },          // az in the world frame
    hide() { g.visible = false; drop.object.visible = false; },
    colour(v) { mat.userData.v = v; mat.color.set(ctx.cssVar(v)); },
    theme() { mat.color.set(ctx.cssVar(mat.userData.v)); ant?.material.color.set(ctx.cssVar('--ink')); drop.theme(); },
  };
}

// ------------------------------------------------------------------ beam cone
export function createBeam(ctx, colorVar = COL.beam) {
  const geo = new THREE.ConeGeometry(1, 1, 48, 1, true).rotateZ(Math.PI).translate(0, 0.5, 0), mat = flat(colorVar, ctx, 0.13);
  const cone = new THREE.Mesh(geo, mat); cone.renderOrder = 2; ctx.scene.add(cone);
  const edge = createCurve(ctx.stage, { max: 80, width: 1.4, color: colorVar }), m = new THREE.Matrix4(), v = new THREE.Vector3();
  return {
    // origin (m), axis az/el, full −3 dB widths bwAz, bwEl (rad), length L (m)
    set(o, az, el, bwAz, bwEl, L) {
      const p = w(o), l = L * S, ta = Math.tan(bwAz / 2), te = Math.tan(bwEl / 2); frame(az, el, m);
      cone.position.set(...p); cone.quaternion.setFromRotationMatrix(m); cone.scale.set(l * ta, l, l * te); cone.visible = true;
      const seg = [], at = (x, z) => v.set(x, l, z).applyMatrix4(m).add(cone.position), n = 36;
      for (let i = 0; i < n; i++) { const a = at(l * ta * Math.cos(2 * Math.PI * i / n), l * te * Math.sin(2 * Math.PI * i / n)).toArray(), b = at(l * ta * Math.cos(2 * Math.PI * (i + 1) / n), l * te * Math.sin(2 * Math.PI * (i + 1) / n)).toArray(); seg.push(...a, ...b); }
      for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) seg.push(...p, ...at(l * ta * x, l * te * z).toArray());
      edge.segments(seg); edge.object.visible = true;
    },
    hide() { cone.visible = false; edge.object.visible = false; },
    theme() { mat.color.set(ctx.cssVar(colorVar)); edge.theme(); },
  };
}

// ------------------------------------------------------------------ pulses and echoes (pooled caps)
// Each transmitted pulse is a shell cτ thick inside the beam: two caps (leading and trailing edge, drawn at
// least `minT` apart so a 300 m pulse stays visible); each echo is a cap spreading from the target home.
export function createWaves(ctx, { max = 12, maxEcho = 16, minT = 0.025 } = {}) {
  const txMat = flat(COL.tx, ctx, 0.55), txBack = flat(COL.tx, ctx, 0.22), echoMat = flat(COL.echo, ctx, 0.6);
  let geo = capGeometry(0.01, 0.01), key = '';
  const echoGeo = capGeometry(9 * deg, 6 * deg), m = new THREE.Matrix4(), q = new THREE.Quaternion();
  const mk = (g, mat) => { const x = new THREE.Mesh(g, mat); x.visible = false; x.renderOrder = 3; ctx.scene.add(x); return x; };
  const front = Array.from({ length: max }, () => mk(geo, txMat)), back = Array.from({ length: max }, () => mk(geo, txBack)), echo = Array.from({ length: maxEcho }, () => mk(echoGeo, echoMat));
  const hide = (a, from = 0) => { for (let i = from; i < a.length; i++) a[i].visible = false; };
  return {
    // radii and the pulse length cτ in m; echoes: [{ from (target, m), az, el (toward the radar), d (m) }]
    set({ origin, az, el, bwAz, bwEl, radii, ctau, echoes = [] }) {
      const k = `${bwAz.toFixed(5)},${bwEl.toFixed(5)}`;
      if (k !== key) { key = k; geo.dispose(); geo = capGeometry(bwAz / 2, bwEl / 2); for (const x of [...front, ...back]) x.geometry = geo; }
      const p = w(origin); frame(az, el, m); q.setFromRotationMatrix(m);
      const n = Math.min(max, radii.length), th = Math.max(ctau * S, minT);
      for (let i = 0; i < n; i++) {
        const r = radii[i] * S; front[i].position.set(...p); front[i].quaternion.copy(q); front[i].scale.setScalar(r); front[i].visible = true;
        back[i].position.set(...p); back[i].quaternion.copy(q); back[i].scale.setScalar(Math.max(1e-4, r - th)); back[i].visible = r > th;
      }
      hide(front, n); hide(back, n);
      const ne = Math.min(maxEcho, echoes.length);
      for (let i = 0; i < ne; i++) { const e = echoes[i]; echo[i].position.set(...w(e.from)); echo[i].quaternion.setFromRotationMatrix(frame(e.az, e.el, m)); echo[i].scale.setScalar(Math.max(1e-4, e.d * S)); echo[i].visible = true; }
      hide(echo, ne);
    },
    hide() { hide(front); hide(back); hide(echo); },
    theme() { for (const [mat, v] of [[txMat, COL.tx], [txBack, COL.tx], [echoMat, COL.echo]]) mat.color.set(ctx.cssVar(v)); },
  };
}

// ------------------------------------------------------------------ geometry overlays
// line of sight, its ground projection, azimuth arc from north and elevation arc, with labels
export function createAngles(ctx) {
  const losL = createCurve(ctx.stage, { max: 2, width: 1.6, color: '--ink', dashed: true }), arcs = createCurve(ctx.stage, { max: 200, width: 2, color: '--accent' });
  const north = createCurve(ctx.stage, { max: 1, width: 1, color: '--ink-dim', dashed: true });
  const la = ctx.label('', 'tick blk'), le = ctx.label('', 'tick blk'), ln = ctx.label('N', 'tick'); ctx.scene.add(la, le, ln);
  const parts = [losL, arcs, north];
  return {
    set(a, b, { R, az, el }, { angles = true, line = true } = {}) {
      const p = w(a), t = w(b), g = Math.hypot(t[0] - p[0], t[1] - p[1]);
      losL.object.visible = line; if (line) losL.set([...p, ...t, p[0], p[1], 0.002, t[0], t[1], 0.002]);
      for (const o of [arcs, north]) o.object.visible = angles; la.visible = le.visible = ln.visible = angles;
      if (!angles) return;
      const ra = Math.min(0.35 * g, 2.2), re = Math.min(0.45 * g, 2.8), seg = [], n = 40, h = [Math.sin(az), Math.cos(az)];
      for (let i = 0; i < n; i++) { const a0 = az * i / n, a1 = az * (i + 1) / n; seg.push(p[0] + ra * Math.sin(a0), p[1] + ra * Math.cos(a0), 0.003, p[0] + ra * Math.sin(a1), p[1] + ra * Math.cos(a1), 0.003); }
      for (let i = 0; i < n; i++) { const e0 = el * i / n, e1 = el * (i + 1) / n; seg.push(p[0] + re * Math.cos(e0) * h[0], p[1] + re * Math.cos(e0) * h[1], p[2] + re * Math.sin(e0), p[0] + re * Math.cos(e1) * h[0], p[1] + re * Math.cos(e1) * h[1], p[2] + re * Math.sin(e1)); }
      arcs.segments(seg); north.segments([p[0], p[1], 0.003, p[0], p[1] + ra * 1.25, 0.003]);
      la.element.textContent = `az ${(az / deg).toFixed(1)}°`; la.position.set(p[0] + ra * 1.12 * Math.sin(az / 2), p[1] + ra * 1.12 * Math.cos(az / 2), 0.01);
      le.element.textContent = `el ${(el / deg).toFixed(2)}°  R ${(R / 1e3).toFixed(1)} km`; le.position.set(p[0] + re * 1.05 * h[0], p[1] + re * 1.05 * h[1], p[2] + re * Math.sin(el / 2) + 0.15);
      ln.position.set(p[0], p[1] + ra * 1.35, 0.01);
    },
    hide() { for (const o of parts) o.object.visible = false; la.visible = le.visible = ln.visible = false; },
    theme() { for (const o of parts) o.theme(); },
  };
}
// range rings on the sea around a point, labelled
export function createRings(ctx) {
  const c = createCurve(ctx.stage, { max: 600, width: 1, color: '--c-ref', opacity: 0.6 }), labs = [];
  return {
    set(o, radii) {
      const p = w(o), seg = [], n = 120;
      radii.forEach((R, k) => { const r = R * S; for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n, b = 2 * Math.PI * (i + 1) / n; seg.push(p[0] + r * Math.sin(a), p[1] + r * Math.cos(a), 0.001, p[0] + r * Math.sin(b), p[1] + r * Math.cos(b), 0.001); }
        if (!labs[k]) { labs[k] = ctx.label('', 'tick'); ctx.scene.add(labs[k]); } labs[k].element.textContent = `${Number((R / 1e3).toPrecision(3))} km`; labs[k].position.set(p[0] + r * 0.71, p[1] - r * 0.71, 0.01); labs[k].visible = true; });
      for (let k = radii.length; k < labs.length; k++) labs[k].visible = false;
      c.segments(seg); c.object.visible = true;
    },
    hide() { c.object.visible = false; for (const l of labs) l.visible = false; },
    theme() { c.theme(); },
  };
}
// straight segments in metres (scan limits, bar outlines…): set([[a, b], …])
export function createLines(ctx, colorVar, { width = 1.2, dashed = true, max = 120 } = {}) {
  const c = createCurve(ctx.stage, { max, width, color: colorVar, dashed });
  return { set(pairs) { c.segments(pairs.flatMap(([a, b]) => [...w(a), ...w(b)])); c.object.visible = true; }, hide() { c.object.visible = false; }, theme() { c.theme(); } };
}
// highlight: a ring round the chosen target with its name
export function createHalo(ctx) {
  const c = createCurve(ctx.stage, { max: 48, width: 2.2, color: '--ink' }), lb = ctx.label('', 'tick blk'); ctx.scene.add(lb);
  return {
    set(p, text) { const q = w(p), r = G * 0.9, pts = []; for (let i = 0; i <= 48; i++) { const a = 2 * Math.PI * i / 48; pts.push(q[0] + r * Math.cos(a), q[1] + r * Math.sin(a), q[2]); } c.set(pts); c.object.visible = true; lb.element.textContent = text; lb.position.set(q[0], q[1], q[2] + G * 0.8); lb.visible = true; },
    hide() { c.object.visible = false; lb.visible = false; },
    theme() { c.theme(); },
  };
}
// velocity arrows: 1 world unit per 150 m/s
export function createVelocity(ctx, colorVar = COL.vel, text = '') {
  const v = createVector(ctx.scene, colorVar, text, { radius: 0.012 });
  return { set(p, vel) { v.set(w(p), vel, Math.hypot(...vel) / 150); }, hide() { v.group.visible = false; }, theme() { v.theme(); } };
}
// the sea: a disc, plus a north arrow label
export function createSea(ctx, { c = [0, 3e4], R = 1.4e5 } = {}) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, transparent: true, opacity: 0.45 }), m = new THREE.Mesh(new THREE.CircleGeometry(R * S, 96), mat);
  m.position.set(c[0] * S, c[1] * S, -0.002); m.renderOrder = -1; ctx.scene.add(m);
  return { mesh: m, theme() { mat.color.set(ctx.cssVar('--line')); } };
}
// a range gate: the slab of the beam between ranges r0 and r1 (m), drawn as two caps and their rim
export function createGate(ctx, colorVar = COL.gate, { minT = 0.02 } = {}) {
  const mat = flat(colorVar, ctx, 0.45), m = new THREE.Matrix4(), q = new THREE.Quaternion();
  let geo = capGeometry(0.01, 0.01), key = '';
  const caps = [0, 1].map(() => { const x = new THREE.Mesh(geo, mat); x.visible = false; x.renderOrder = 4; ctx.scene.add(x); return x; });
  const rim = createCurve(ctx.stage, { max: 80, width: 1.6, color: colorVar }), v = new THREE.Vector3();
  return {
    set(o, az, el, bwAz, bwEl, r0, r1) {
      const k = `${bwAz.toFixed(5)},${bwEl.toFixed(5)}`; if (k !== key) { key = k; geo.dispose(); geo = capGeometry(bwAz / 2, bwEl / 2); for (const c of caps) c.geometry = geo; }
      const p = w(o), a = r0 * S, b = Math.max(r1 * S, a + minT); frame(az, el, m); q.setFromRotationMatrix(m);
      caps.forEach((c, i) => { c.position.set(...p); c.quaternion.copy(q); c.scale.setScalar(i ? b : a); c.visible = true; });
      const seg = [], n = 24;
      for (const r of [a, b]) for (const e of [-bwEl / 2, bwEl / 2]) for (let i = 0; i < n; i++) { const x0 = -bwAz / 2 + bwAz * i / n, x1 = -bwAz / 2 + bwAz * (i + 1) / n, P = (x) => v.set(Math.sin(x) * Math.cos(e) * r, Math.cos(x) * Math.cos(e) * r, Math.sin(e) * r).applyMatrix4(m).toArray().map((u, j) => u + p[j]); seg.push(...P(x0), ...P(x1)); }
      rim.segments(seg); rim.object.visible = true;
    },
    hide() { for (const c of caps) c.visible = false; rim.object.visible = false; },
    theme() { mat.color.set(ctx.cssVar(colorVar)); rim.theme(); },
  };
}
// everything the raid scene is made of, for one lab: kit (what the modes draw with) and parts (for the theme)
const heading = (v) => Math.atan2(v[0], v[1]);
export function createKit(ctx) {
  const sea = createSea(ctx), ship = createPlatform(ctx, 'ship', COL.own), cap = createPlatform(ctx, 'fighter', COL.own);
  const tg = WORLD.map((T) => createPlatform(ctx, T.kind, COL.target)), vel = WORLD.map(() => createVelocity(ctx)), capVel = createVelocity(ctx);
  const kit = {
    ship, cap, tg, sea, beam: createBeam(ctx), waves: createWaves(ctx), angles: createAngles(ctx), rings: createRings(ctx),
    limits: createLines(ctx, COL.beam), halo: createHalo(ctx), gate: createGate(ctx), wing: createPlatform(ctx, 'fighter', COL.target), vr: createVelocity(ctx, '--accent'), vt: createVelocity(ctx, '--c-ref'),
    lobes: [0, 1, 2, 3].map(() => createBeam(ctx, '--c-y')), axis: createLines(ctx, '--ink'), meas: createLines(ctx, '--accent', { dashed: false, width: 2.2 }),
    // mode-specific objects start hidden; each mode shows what it uses
    reset() { kit.gate.hide(); kit.wing.hide(); kit.limits.hide(); kit.vr.hide(); kit.vt.hide(); for (const l of kit.lobes) l.hide(); kit.axis.hide(); kit.meas.hide(); },
    // every platform where it is at time t, with its velocity arrow
    place(t, over = {}) {
      ship.set(at(SHIP, t), 0); cap.set(at(CAP, t), heading(CAP.v), { dropLine: ctx.state.drop });
      WORLD.forEach((W, i) => { const T = over[i] || W, p = at(T, t); tg[i].set(p, heading(T.v), { dropLine: ctx.state.drop }); if (ctx.state.vel) vel[i].set(p, T.v); else vel[i].hide(); });
      if (ctx.state.vel) capVel.set(at(CAP, t), CAP.v); else capVel.hide();
    },
  };
  const parts = [sea, ship, cap, ...tg, ...vel, capVel, kit.beam, kit.waves, kit.angles, kit.rings, kit.limits, kit.halo, kit.gate, kit.wing, kit.vr, kit.vt, ...kit.lobes, kit.axis, kit.meas];
  return { kit, parts };
}
