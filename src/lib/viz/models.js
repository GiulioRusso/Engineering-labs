// Solid, lit models for scenes that show a real object: a jet, a ground radar, a tree, a house, and the
// ground they stand on. Built from primitives, z up, nose or dish along +x, about 2 units long at size 1.
import * as THREE from 'three';
import { cssVar } from '../ui/theme.js';

const Z = new THREE.Vector3(0, 0, 1);
export const paint = (v, o = {}) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.08, side: THREE.DoubleSide, transparent: true, ...o }); m.userData.v = v; return m; };
export const plate = (pts, depth = 0.035) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.012, bevelSegments: 2 }).translate(0, 0, -depth / 2);
export const lathe = (pts, n = 28) => new THREE.LatheGeometry(pts.map(([x, r]) => new THREE.Vector2(r, x)), n).rotateZ(-Math.PI / 2); // profile along +x
export function model(parent, parts, mats) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body); parent.add(g);
  const add = (geo, mat, to = body) => { const m = new THREE.Mesh(geo, mat); to.add(m); return m; }; parts(add, body);
  const api = { group: g, body, opacity(o) { for (const m of mats) { m.opacity = o * (m.userData.o ?? 1); m.depthWrite = o > 0.6; } }, theme() { for (const m of mats) { m.color.set(cssVar(m.userData.v)); if (m.userData.glow) m.emissive.set(cssVar(m.userData.v)).multiplyScalar(m.userData.glow); } } };
  api.theme(); return api;
}

export function createJet(parent, color = '--c-E') {
  const skin = paint(color), dark = paint('--c-south', { roughness: 0.15, metalness: 0.6 }), hot = paint('--c-I'); hot.userData.glow = 0.9;
  const mirror = (pts) => pts.map(([x, y]) => [x, -y]).reverse();
  const api = model(parent, (add, body) => {
    add(lathe([[1.05, 0], [0.98, 0.022], [0.8, 0.06], [0.5, 0.105], [0.1, 0.13], [-0.4, 0.135], [-0.75, 0.115], [-0.9, 0.095]]), skin).scale.z = 0.85;
    const wing = [[0.28, 0.08], [-0.3, 0.86], [-0.52, 0.86], [-0.5, 0.08]], tail = [[-0.62, 0.07], [-0.86, 0.42], [-1.0, 0.42], [-0.93, 0.07]], root = [[0.72, 0.04], [0.24, 0.16], [0.1, 0.1]];
    for (const p of [wing, tail, root]) { add(plate(p), skin); add(plate(mirror(p)), skin); }
    for (const s of [1, -1]) { const f = add(plate([[-0.5, 0.05], [-0.8, 0.42], [-0.96, 0.42], [-0.9, 0.05]], 0.025).rotateX(Math.PI / 2), skin); f.position.y = 0.09 * s; f.rotation.x = -0.35 * s; }
    const c = add(new THREE.SphereGeometry(1, 24, 14), dark); c.scale.set(0.2, 0.062, 0.075); c.position.set(0.5, 0, 0.085);
    add(new THREE.CylinderGeometry(0.075, 0.09, 0.1, 24, 1, true).rotateZ(Math.PI / 2), dark).position.x = -0.94; add(new THREE.CircleGeometry(0.07, 24).rotateY(-Math.PI / 2), hot).position.x = -0.95;
    body.rotation.order = 'ZYX';
  }, [skin, dark, hot]);
  // lit by a wave: 0–1
  api.glow = (u) => { skin.emissive.copy(skin.color).multiplyScalar(0.9 * u); };
  // heading (rad from +x, counter-clockwise) and bank (rad)
  api.set = (x, y, z, { heading = 0, bank = 0, size = 0.6 } = {}) => { api.group.position.set(x, y, z); api.body.rotation.set(bank, 0, heading); api.group.scale.setScalar(size); api.group.visible = true; };
  return api;
}

export function createRadarSet(parent, color = '--c-v') {
  const base = paint('--c-south', { metalness: 0.4 }), dish = paint(color); let head;
  const api = model(parent, (add, body) => {
    const box = (w, d, h, x, z, to) => { const m = add(new THREE.BoxGeometry(w, d, h), base, to); m.position.set(x, 0, z); return m; };
    box(1.1, 0.7, 0.3, -0.1, 0.17); box(0.45, 0.45, 0.12, 0, 0.38); add(new THREE.CylinderGeometry(0.08, 0.11, 0.55, 18).rotateX(Math.PI / 2), base).position.z = 0.68;
    head = new THREE.Group(); head.position.z = 1.15; body.add(head);
    const N = 14, prof = Array.from({ length: N + 1 }, (_, i) => { const r = 0.62 * i / N; return [0.55 * r * r - 0.12, r]; });
    add(lathe(prof, 40), dish, head); add(new THREE.TorusGeometry(0.62, 0.018, 8, 48).rotateY(Math.PI / 2), dish, head).position.x = 0.55 * 0.62 * 0.62 - 0.12;
    add(lathe([[0.52, 0.02], [0.5, 0.05], [0.4, 0.045]], 16), base, head); box(0.2, 0.24, 0.24, -0.22, 0, head);
    for (let k = 0; k < 3; k++) { const a = k * 2 * Math.PI / 3 + Math.PI / 6, p = new THREE.Vector3(0.09, 0.6 * Math.cos(a), 0.6 * Math.sin(a)), d = new THREE.Vector3(0.45, 0, 0).sub(p), m = add(new THREE.CylinderGeometry(0.009, 0.009, d.length(), 6), base, head); m.position.copy(p).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); }
  }, [base, dish]);
  // (x, y, z): the centre of the dish; az: where it looks
  api.set = (x, y, z, az = 0, size = 0.6) => { api.group.position.set(x, y, z - 1.15 * size); api.group.scale.setScalar(size); head.rotation.z = az; api.group.visible = true; };
  return api;
}

// a stand of trees and houses: items [x, y, kind, scale]; lit by glow(i, 0–1) when the wave reaches them
export function createScenery(parent, items, z) {
  const leaf = paint('--c-y', { roughness: 0.9, metalness: 0 }), trunk = paint('--copper', { roughness: 0.9, metalness: 0 }), wall = paint('--c-ref', { roughness: 0.8, metalness: 0 }), roof = paint('--c-north', { roughness: 0.8, metalness: 0 }), tops = [];
  const api = model(parent, (add, body) => items.forEach(([x, y, kind, s]) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); g.rotation.z = x * 7; body.add(g); const top = (kind === 'tree' ? leaf : roof).clone(); top.userData.v = kind === 'tree' ? '--c-y' : '--c-north'; tops.push(top);
    if (kind === 'tree') { add(new THREE.CylinderGeometry(0.03, 0.045, 0.2, 8).rotateX(Math.PI / 2), trunk, g).position.z = 0.1; add(new THREE.ConeGeometry(0.2, 0.42, 14).rotateX(Math.PI / 2), top, g).position.z = 0.36; add(new THREE.ConeGeometry(0.15, 0.32, 14).rotateX(Math.PI / 2), top, g).position.z = 0.55; }
    else { add(new THREE.BoxGeometry(0.42, 0.32, 0.24), wall, g).position.z = 0.12; add(new THREE.ConeGeometry(0.33, 0.2, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2), top, g).position.z = 0.34; }
  }), [leaf, trunk, wall, roof]);
  const own = api.theme, c = new THREE.Color(); api.theme = () => { own(); for (const m of tops) m.color.set(cssVar(m.userData.v)); c.set(cssVar('--c-B')); };
  api.glow = (i, u) => { tops[i].emissive.copy(c).multiplyScalar(u); }; api.theme(); return api;
}

// the ground: a faint grid that fades with distance, and round shadows to give height to what flies
export function createGround(parent, { z = -1, center = [0, 0], radius = 11, cell = 1 } = {}) {
  const U = { ink: { value: new THREE.Color() }, c: { value: new THREE.Vector2(...center) }, R: { value: radius }, cell: { value: cell } };
  const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 64), new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 q; void main() { vec4 w = modelMatrix * vec4(position, 1.0); q = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec2 q; uniform vec2 c; uniform vec3 ink; uniform float R, cell;
      void main() { vec2 g = abs(fract(q / cell - 0.5) - 0.5) / fwidth(q / cell); float l = 1.0 - min(min(g.x, g.y), 1.0), f = 1.0 - smoothstep(0.25 * R, R, length(q - c)); gl_FragColor = vec4(ink, f * (0.1 + 0.55 * l));
      #include <colorspace_fragment>
      }` }));
  m.position.set(...center, z); m.userData.noFit = true; m.renderOrder = -2; parent.add(m);
  const shade = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { o: { value: 0.5 } }, vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 p; uniform float o; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, o * (1.0 - smoothstep(0.1, 1.0, length(p)))); }' });
  const api = {
    shadow() { const s = new THREE.Mesh(new THREE.CircleGeometry(1, 40), shade); s.userData.noFit = true; s.renderOrder = -1; parent.add(s); return (x, y, a, b = a, turn = 0) => { s.position.set(x, y, z + 0.004); s.scale.set(a, b, 1); s.quaternion.setFromAxisAngle(Z, turn); }; },
    theme() { U.ink.value.set(cssVar('--line')); },
  };
  api.theme(); return api;
}
