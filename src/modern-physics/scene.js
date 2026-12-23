// Shared pieces of the modern physics scenes: crowds of small lit balls (nucleons, nuclei), photons drawn as short
// wave trains, and the colour of a wavelength.
import * as THREE from 'three';

// n lit balls in one draw call: set(i, x, y, z, css colour, size), then done(count)
export function createBalls(k, { n = 400, r = 0.12, parent } = {}) {
  const m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 20, 14), new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.05 }), n);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), c = new THREE.Color(); m.frustumCulled = false; m.userData.noFit = true; (parent || k.root).add(m);
  for (let i = 0; i < n; i++) m.setColorAt(i, c);
  return { object: m, set(i, x, y, z, color, s = 1) { M.compose(P.set(x, y, z), Q, S.setScalar(Math.max(1e-3, s))); m.setMatrixAt(i, M); m.setColorAt(i, c.set(color)); }, done(j) { m.count = j; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } };
}

// the colour of a wavelength in nm; dim violet and dim red stand for the invisible ultraviolet and infrared
export function spectral(l) {
  if (l < 380) return [0.5, 0.32, 0.72]; if (l > 750) return [0.6, 0.22, 0.2];
  if (l < 440) return [(440 - l) / 60 * 0.7 + 0.1, 0.15, 1]; if (l < 490) return [0, (l - 440) / 50, 1]; if (l < 510) return [0, 1, (510 - l) / 20];
  if (l < 580) return [(l - 510) / 70, 0.95, 0]; if (l < 645) return [1, (645 - l) / 65 * 0.95, 0]; return [1, 0.08, 0.05];
}

// a photon: a short wave train centred at p, moving along the unit vector d, of the given drawn wavelength
export function createPhoton(k, { parent, width = 3, max = 90 } = {}) {
  const c = k.curve({ parent, max, width, color: '--c-E' });
  return { ...c, show(on) { c.object.visible = on; }, rgb(q) { c.material.color.setRGB(...q); }, set([x, y, z], [dx, dz], wl = 0.3, { len = 1.1, amp = 0.16, from = -Infinity, to = Infinity } = {}) {
    c.object.visible = true; const p = [];
    for (let i = 0; i <= max - 2; i++) { const s = (i / (max - 2) - 0.5) * len; if (s < from || s > to) continue; const a = amp * Math.cos(Math.PI * s / len) ** 2 * Math.sin(2 * Math.PI * s / wl); p.push(x + dx * s - dz * a, y, z + dz * s + dx * a); }
    c.set(p);
  } };
}
