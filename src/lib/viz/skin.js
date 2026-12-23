// A lit surface with a value at every point as colour: red above zero, blue below, grey at zero.
import * as THREE from 'three';

export const PULL = '--c-north', PUSH = '--c-B';
// grey, red and blue for bodies; on a light page the dark tones are lifted, so that the colours stay readable
const WHITE = new THREE.Color('#fff');
export const tones = (k) => { const p = new THREE.Color(k.css('--panel')), light = p.r + p.g + p.b > 1.5; return [['--c-ref', 0.5], [PULL, 0.12], [PUSH, 0.12]].map(([v, u]) => new THREE.Color(k.css(v)).lerp(WHITE, light ? u : 0)); };

// rest: the css variable of the colour at zero, if not grey; such a picture is not shaded
// a lit skin of (nu + 1) × (nv + 1) points: mold((i, j) => [x, y, z, strength −1…1]). Points that coincide make a sharp edge
export function createSkin(k, { nu, nv, parent, rest }) {
  const g = new THREE.PlaneGeometry(1, 1, nu, nv), o = k.solid(g, { parent, metal: 0.05, rough: 0.5 }), col = new Float32Array(3 * (nu + 1) * (nv + 1)); let f = null;
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); o.mesh.material.vertexColors = true; o.mesh.frustumCulled = false; o.fade(1); if (rest) o.mesh.material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const skin = { ...o, mold(fn) {
    f = fn; const a = g.attributes.position; const c = tones(k); if (rest) c[0].set(k.css(rest));
    for (let j = 0, n = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, n++) { const [x, y, z, s = 0] = fn(i, j), q = s > 0 ? c[1] : c[2], u = Math.min(1, Math.abs(s)); a.setXYZ(n, x, y, z); col[3 * n] = c[0].r + (q.r - c[0].r) * u; col[3 * n + 1] = c[0].g + (q.g - c[0].g) * u; col[3 * n + 2] = c[0].b + (q.b - c[0].b) * u; }
    a.needsUpdate = g.attributes.color.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox(); o.mesh.visible = true; return skin;
  } };
  k.keep({ theme() { o.mesh.material.color.set('#fff'); if (f && o.mesh.visible) skin.mold(f); } }).theme(); return skin;
}
