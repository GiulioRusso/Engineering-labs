// Bodies that show the stress inside them: red where the material is pulled, blue where it is squeezed, grey where it rests.
import * as THREE from 'three';
import { samples } from '../lib/viz/kit.js';
import { createSkin, tones } from '../lib/viz/skin.js';

export { PULL, PUSH } from '../lib/viz/skin.js';
export const GOOD = '--c-v';
// from a stress to a colour strength −1…1: the power makes small stresses visible
export const shade = (s, full) => Math.sign(s) * Math.min(1, (Math.abs(s) / full) ** 0.38);

export { createSkin };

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
