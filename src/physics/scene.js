// What the mechanics topics share: solids cut from an outline, columns that show where the energy is, and arrows with a name.
import * as THREE from 'three';
import { fmt } from '../lib/viz/kit.js';

export const G = '--c-v', B = '--c-B', E = '--c-E', I = '--c-I', R = '--c-north', F = '--c-F', DIM = '--c-ref', DARK = '--c-south', deg = Math.PI / 180;

// a solid whose front outline is a list of [x, z] points; it is `d` deep around y
export function createCut(k, { parent, color = DIM, d = 1.2, y = 0, metal = 0.1 } = {}) {
  const o = k.solid(new THREE.BufferGeometry(), { parent, color, metal }); let key = '';
  return { ...o, cut(pts, depth = d, y0 = y) {
    const q = pts.flat().map((v) => v.toFixed(3)).join() + depth; o.mesh.visible = true; o.mesh.position.y = y0 + depth / 2; if (q === key) return; key = q; o.mesh.geometry.dispose();
    o.mesh.geometry = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z))), { depth, bevelEnabled: false, curveSegments: 1 }).rotateX(Math.PI / 2);
  } };
}
// a rail through points [x, y, z]
export function createRail(k, { parent, color = DIM, r = 0.06 } = {}) {
  const o = k.solid(new THREE.BufferGeometry(), { parent, color, metal: 0.5 }); let key = '';
  return { ...o, along(pts, id) { o.mesh.visible = true; if (id === key) return; key = id; o.mesh.geometry.dispose(); o.mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), Math.min(700, pts.length * 3), r, 10); } };
}
// standing columns with a name and a value: set(x, z of the foot, full height, value of a full column, [[name, value, colour]], unit)
export function createColumns(k, { parent, id = 'col', n = 4 } = {}) {
  const b = k.bars({ parent, n, depth: 0.45 }); let m = 0; b.object.userData.noFit = false;
  return { show(on) { b.show(on); if (!on) for (let i = 0; i < m; i++) { k.say(`${id}n${i}`, ''); k.say(`${id}v${i}`, ''); } }, set(x, z, H, full, rows, unit = 'J', gap = 0.85) {
    m = rows.length; rows.forEach(([name, v, c], i) => { const h = Math.max(0.01, H * v / full); b.set(i, x + i * gap, 0, 0.5, h, k.css(c), z); k.say(`${id}n${i}`, name, x + i * gap, 0, z - 0.24); k.say(`${id}v${i}`, `${fmt(v)}${unit ? ` ${unit}` : ''}`, x + i * gap, 0, z + h + 0.2, c); }); b.done(m);
  } };
}
// an arrow with its text at the tip: set(from, direction [x, y, z], length, text)
export function createArrow(k, { parent, color, id, r = 0.045 } = {}) {
  const v = k.vector(color, r, parent);
  return { ...v, set(p, d, L, text = '', off = 0.28) { v.set(p, d, L); const m = Math.hypot(...d) || 1; k.say(id, L > 0.05 ? text : '', ...p.map((q, i) => q + d[i] / m * (L + off)), color); } };
}
// a little figure: body, head and two arms that can hold something. set(x, y, z of the feet, turn, arm length)
export function createPerson(k, { parent, color = B, h = 2 } = {}) {
  const g = k.group(parent), s = h / 2, prof = [[0, 0.17], [0.05, 0.19], [0.75, 0.2], [1.1, 0.27], [1.38, 0.24], [1.5, 0.09]], body = k.solid(new THREE.LatheGeometry(prof.map(([z, r]) => new THREE.Vector2(r * s, z * s)), 32).rotateX(Math.PI / 2), { parent: g, color }), head = k.ball({ parent: g, r: 0.2 * s, color: '--c-I', shadow: 0 }), arms = [1, -1].map(() => k.rod({ parent: g, r: 0.06 * s, color })), hands = [1, -1].map(() => k.ball({ parent: g, r: 1, color: DARK, shadow: 0 }));
  body.set(0, 0, 0); head.set(0, 0, 1.72 * s); arms.concat(hands).forEach((a) => a.show(false));
  return { group: g, show(on) { g.visible = on; }, set(x, y, z, turn = 0, arm = 0, load = 0.1) { g.visible = true; g.position.set(x, y, z); g.rotation.z = turn; if (arm) arms.forEach((a, i) => { const e = (i ? -1 : 1) * arm, zz = 1.32 * s; a.between([(i ? -1 : 1) * 0.2 * s, 0, zz], [e, 0, zz]); hands[i].mesh.scale.setScalar(load); hands[i].set(e, 0, zz); }); } };
}
// the colour of a temperature, u from 0 (cold, blue) to 1 (hot, red), as a css colour
export function heatColor(k, u) {
  u = Math.max(0, Math.min(1, u)); const a = new THREE.Color(k.css(B)), b = new THREE.Color(k.css(I)), c = new THREE.Color(k.css(R));
  return (u < 0.6 ? a.lerp(b, u / 0.6) : b.lerp(c, (u - 0.6) / 0.4)).getStyle();
}
// a two-axis frame for a graph that lies in the picture plane: place(x0, x1, z0, z1, [a, b], [c, d], title x, title z); X and Z map values to places
export function createFrame(k, { parent, id = 'fr', y = 0.2 } = {}) {
  const c = k.curve({ parent, max: 80, width: 1.6, color: '--ink-dim' }), o = { show(on) { c.object.visible = on; }, place(x0, x1, z0, z1, [a, b], [p, q], tx = '', tz = '', { xt = [], zt = [] } = {}) {
    o.X = (v) => x0 + (v - a) / (b - a) * (x1 - x0); o.Z = (v) => z0 + (v - p) / (q - p) * (z1 - z0); c.object.visible = true;
    c.segments([x0, y, z0, x1, y, z0, x1, y, z0, x1 - 0.13, y, z0 + 0.07, x1, y, z0, x1 - 0.13, y, z0 - 0.07, x0, y, z0, x0, y, z1, x0, y, z1, x0 + 0.07, y, z1 - 0.13, x0, y, z1, x0 - 0.07, y, z1 - 0.13, ...xt.flatMap(([v]) => [o.X(v), y, z0 - 0.06, o.X(v), y, z0 + 0.06]), ...zt.flatMap(([v]) => [x0 - 0.06, y, o.Z(v), x0 + 0.06, y, o.Z(v)])]);
    k.say(`${id}x`, tx, (x0 + x1) / 2, y, z0 - (xt.length ? 0.5 : 0.26)); k.say(`${id}z`, tz, x0 + 0.1, y, z1 + 0.22); for (let i = 0; i < 6; i++) { k.say(`${id}x${i}`, xt[i]?.[1] ?? '', xt[i] ? o.X(xt[i][0]) : 0, y, z0 - 0.24); k.say(`${id}z${i}`, zt[i]?.[1] ?? '', x0 - 0.36, y, zt[i] ? o.Z(zt[i][0]) : 0); }
  } }; return o;
}
// lines of a field with little cones that drift along them: set([[x, y, z, …] flat or [[x, y, z], …], …]), run(phase 0–1, gain −1…1)
export function createFlow(k, { parent, color = B, width = 1.8, n = 500, gap = 0.95, size = 0.075, opacity = 0.55, fade } = {}) {
  const g = k.group(parent), c = k.curve({ parent: g, max: 14000, width, color, opacity }), mat = new THREE.MeshStandardMaterial({ roughness: 0.45, transparent: true }), m = new THREE.InstancedMesh(new THREE.ConeGeometry(size, size * 2.6, 12), mat, n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(); let L = [], col = color;
  m.frustumCulled = false; m.userData.noFit = true; c.object.userData.noFit = true; g.add(m); k.keep({ theme: () => mat.color.set(k.css(col)) }).theme(); c.material.transparent = true;
  return { group: g, show(on) { m.visible = c.object.visible = on; }, color(v) { col = v; mat.color.set(k.css(v)); c.color(v); }, set(lines) {
    L = lines.map((l) => { const p = Array.isArray(l[0]) ? l.flat() : Array.from(l), s = [0]; for (let i = 3; i < p.length; i += 3) s.push(s.at(-1) + Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2], p[i + 2] - p[i - 1])); return { p, s, len: s.at(-1) }; }).filter((l) => l.len > 0.05);
    const q = []; for (const { p } of L) for (let i = 3; i < p.length && q.length < 6 * 14000; i += 3) q.push(p[i - 3], p[i - 2], p[i - 1], p[i], p[i + 1], p[i + 2]); c.segments(q); m.visible = c.object.visible = true;
  }, run(u, gain = 1) {
    let a = 0; const dir = Math.sign(gain) || 1, size2 = Math.min(1, Math.abs(gain)); mat.opacity = size2 < 0.02 ? 0 : 1; if (fade) c.material.opacity = opacity * (0.15 + 0.85 * size2);
    for (const { p, s, len } of L) { const N = Math.max(1, Math.round(len / gap)), st = len / N; let i = 1; for (let j = 0; j < N && a < n; j++) { const at = (j + (((dir > 0 ? u : 1 - u) % 1) + 1) % 1) * st; while (i < s.length - 1 && s[i] < at) i++; const w = (at - s[i - 1]) / (s[i] - s[i - 1] || 1), o = 3 * i; d.set(p[o] - p[o - 3], p[o + 1] - p[o - 2], p[o + 2] - p[o - 1]).multiplyScalar(dir); if (d.lengthSq() < 1e-12) continue; Q.setFromUnitVectors(up, d.normalize()); M.compose(P.set(p[o - 3] + (p[o] - p[o - 3]) * w, p[o - 2] + (p[o + 1] - p[o - 2]) * w, p[o - 1] + (p[o + 2] - p[o - 1]) * w), Q, S.setScalar(0.4 + 0.6 * size2)); m.setMatrixAt(a++, M); } }
    m.count = a; m.instanceMatrix.needsUpdate = true;
  } };
}
// a round bar magnet standing upright, red N and dark S: set(x, y, z, r, length, north up?)
export function createMagnet(k, { parent } = {}) {
  const g = k.group(parent), h = [R, B].map((c) => k.solid(new THREE.CylinderGeometry(1, 1, 1, 40).rotateX(Math.PI / 2), { parent: g, color: c, metal: 0.25 }));
  return { group: g, show(on) { g.visible = on; }, set(x, y, z, r, L, up = true, id = 'mag') { g.visible = true; g.position.set(x, y, z); h.forEach((q, i) => { q.mesh.scale.set(r, r, L / 2); q.set(0, 0, ((i === 0) === up ? 1 : -1) * L / 4); }); k.say(`${id}N`, 'N', x, y - r - 0.02, z + (up ? 1 : -1) * L / 4, 'white'); k.say(`${id}S`, 'S', x, y - r - 0.02, z - (up ? 1 : -1) * L / 4, 'white'); } };
}
