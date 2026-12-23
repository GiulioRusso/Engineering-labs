// Bodies that show the stress inside them: red where the material is pulled, blue where it is squeezed, grey where it rests.
import * as THREE from 'three';
import { samples } from '../lib/viz/kit.js';

export const PULL = '--c-north', PUSH = '--c-B', GOOD = '--c-v';
// from a stress to a colour strength −1…1: the power makes small stresses visible
export const shade = (s, full) => Math.sign(s) * Math.min(1, (Math.abs(s) / full) ** 0.38);

// grey, red and blue for bodies; on a light page the dark tones are lifted, so that the stress stays readable
const WHITE = new THREE.Color('#fff'), tones = (k) => { const p = new THREE.Color(k.css('--panel')), light = p.r + p.g + p.b > 1.5; return [['--c-ref', 0.5], [PULL, 0.12], [PUSH, 0.12]].map(([v, u]) => new THREE.Color(k.css(v)).lerp(WHITE, light ? u : 0)); };

// a lit skin of (nu + 1) × (nv + 1) points: mold((i, j) => [x, y, z, strength −1…1]). Points that coincide make a sharp edge
export function createSkin(k, { nu, nv, parent }) {
  const g = new THREE.PlaneGeometry(1, 1, nu, nv), o = k.solid(g, { parent, metal: 0.05, rough: 0.5 }), col = new Float32Array(3 * (nu + 1) * (nv + 1)); let f = null;
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); o.mesh.material.vertexColors = true; o.mesh.frustumCulled = false; o.fade(1);
  const skin = { ...o, mold(fn) {
    f = fn; const a = g.attributes.position; const c = tones(k);
    for (let j = 0, n = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, n++) { const [x, y, z, s = 0] = fn(i, j), q = s > 0 ? c[1] : c[2], u = Math.min(1, Math.abs(s)); a.setXYZ(n, x, y, z); col[3 * n] = c[0].r + (q.r - c[0].r) * u; col[3 * n + 1] = c[0].g + (q.g - c[0].g) * u; col[3 * n + 2] = c[0].b + (q.b - c[0].b) * u; }
    a.needsUpdate = g.attributes.color.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox(); o.mesh.visible = true; return skin;
  } };
  k.keep({ theme() { o.mesh.material.color.set('#fff'); if (f && o.mesh.visible) skin.mold(f); } }).theme(); return skin;
}

// outlines of a cross section as [across, up] points, corners doubled so that they stay sharp
const sides = (P, n) => P.flatMap((p, i) => { const q = P[(i + 1) % P.length]; return samples(0, 1, n).map((u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]); });
export const rectangle = (b, h, n = 9) => sides([[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, h / 2], [-b / 2, h / 2]], n);
export const ibeam = (b, h, tf, tw, n = 9) => sides([[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, tf - h / 2], [tw / 2, tf - h / 2], [tw / 2, h / 2 - tf], [b / 2, h / 2 - tf], [b / 2, h / 2], [-b / 2, h / 2], [-b / 2, h / 2 - tf], [-tw / 2, h / 2 - tf], [-tw / 2, tf - h / 2], [-b / 2, tf - h / 2]], n);
export const round = (r, n = 49) => samples(0, 2 * Math.PI, n).map((a) => [r * Math.cos(a), r * Math.sin(a)]);

// a bar: an outline carried along s = 0…1. set(outline, (s, a, b) => [x, y, z], (s, a, b) => strength, inner outline of a tube)
export function createBar(k, { parent, n = 60, points, tube = false }) {
  const body = createSkin(k, { parent, nu: n, nv: points - 1 }), caps = [0, 1].map(() => createSkin(k, { parent, nu: 6, nv: points - 1 })), bore = tube ? createSkin(k, { parent, nu: n, nv: points - 1 }) : null;
  return { show(on) { [body, ...caps, bore].forEach((q) => q?.show(on)); }, fade(a) { [body, ...caps, bore].forEach((q) => q?.fade(a)); }, set(out, at, stress = () => 0, inner = null) {
    body.mold((i, j) => { const [a, b] = out[j]; return [...at(i / n, a, b), stress(i / n, a, b)]; });
    // an end face runs from the outline to the bore, or to the middle line, which also fills an I
    caps.forEach((c, s) => c.mold((i, j) => { const u = i / 6, [p, q] = out[j], [c0, c1] = inner ? inner[j] : [0, q], a = p + (c0 - p) * u, b = q + (c1 - q) * u; return [...at(s, a, b), stress(s, a, b)]; }));
    if (bore) { if (inner) bore.mold((i, j) => { const [a, b] = inner[j]; return [...at(i / n, a, b), stress(i / n, a, b)]; }); else bore.show(false); }
  } };
}
// how many times too big to draw something of true size v so that it is about `want`: a round number
export const zoom = (v, want) => { const r = want / Math.max(v, 1e-12), p = 10 ** Math.floor(Math.log10(r)); return Math.max(1, (r / p >= 5 ? 5 : r / p >= 2 ? 2 : 1) * p); };
// the same colours for a whole part, such as a bar of a bridge
export const tint = (k, u) => { const [grey, red, blue] = tones(k); return grey.lerp(u > 0 ? red : blue, Math.min(1, Math.abs(u))); };
