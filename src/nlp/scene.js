// Word tiles that can be clicked, rows of numbers shown as colours, and arcs of attention between words.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SENTENCE } from './model.js';

export const HUES = ['--c-ref', '--c-I', '--c-B', '--c-south', '--c-F', '--c-v', '--c-E'];
export const X = (i, step = 1.6) => (i - 3) * step;
export const WORDS = SENTENCE.map((w, i) => [String(i), w]);

// n tiles with a word on each: set(i, text, x, y, z, { w, color, glow, fade, size })
export function createTiles(ctx, k, { parent, n = 7, h = 0.56, onClick } = {}) {
  const T = Array.from({ length: n }, (_, i) => {
    const g = k.group(parent), b = k.solid(new RoundedBoxGeometry(1, 0.22, h, 4, 0.1), { parent: g, rough: 0.55 }), l = ctx.label('', 'tick blk'); l.position.set(0, -0.2, 0); l.element.style.fontWeight = '600'; l.element.style.textShadow = 'none'; l.element.style.color = '#fff'; g.add(l);
    if (onClick) ctx.handles.add({ object: g, axes: '', hint: 'click a word', get: () => g.position.toArray(), set() {}, onStart: () => onClick(i) });
    return { g, b, l };
  });
  return { T, hide(from = 0) { for (let i = from; i < n; i++) T[i].g.visible = false; },
    set(i, text, x, y, z, { w = 1.36, color = '--c-ref', glow = 0, fade = 0.5, size = 15 } = {}) { const { g, b, l } = T[i]; g.visible = true; g.position.set(x, y, z); b.mesh.scale.x = w; b.color(color).fade(fade).glow(glow); if (l.element.textContent !== text) l.element.textContent = text; l.element.style.fontSize = `${size}px`; } };
}

// numbers as colours: red above zero, blue below, grey at zero
export function heat(k, full = 2) { const a = new THREE.Color(), b = new THREE.Color(); return (v) => { a.set('#39424f'); return `#${a.lerp(b.set(k.css(v > 0 ? '--c-north' : '--c-B')), Math.min(1, Math.abs(v) / full) ** 0.75).getHexString()}`; }; }

// arcs from one word to the others, as thick as the attention, with beads that carry the meaning along them
export function createArcs(k, { parent, n = 7, beads = 3 } = {}) {
  const A = Array.from({ length: n }, () => ({ tube: k.solid(new THREE.BufferGeometry(), { parent, rough: 0.4 }), b: Array.from({ length: beads }, () => k.ball({ parent, r: 0.07, shadow: 0 })), key: '' }));
  // set(i, from x, to x, base z, weight 0–1, { up: 1 | −1, t, color })
  return { hide(i) { A[i].tube.show(false); A[i].b.forEach((q) => q.show(false)); }, set(i, x0, x1, z, w, { up = 1, t = 0, color = HUES[i], show = 1 } = {}) {
    const a = A[i]; if (w < 0.012) { this.hide(i); return; } const d = Math.abs(x1 - x0), H = d < 0.01 ? 0.75 : 0.5 + 0.19 * d, P = (u) => (d < 0.01 ? new THREE.Vector3(x0 + 0.34 * Math.sin(2 * Math.PI * u), 0.1, z + up * H * 0.5 * (1 - Math.cos(2 * Math.PI * u))) : new THREE.Vector3(x0 + (x1 - x0) * u, 0.1, z + up * H * 4 * u * (1 - u))), key = [x0, x1, z, w, up].map((v) => v.toFixed(2)).join();
    if (key !== a.key) { a.key = key; a.tube.mesh.geometry.dispose(); a.tube.mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, j) => P(j / 24))), 40, 0.012 + 0.13 * w, 10); }
    a.tube.mesh.visible = true; a.tube.color(color).fade((0.3 + 0.6 * w) * show); a.b.forEach((q, j) => { const u = 1 - ((t * 0.35 + j / beads + i * 0.13) % 1), p = P(u), on = w > 0.03; q.show(on); if (on) { q.mesh.scale.setScalar(0.6 + 1.6 * w); q.color(color).fade(show).glow(0.5).set(p.x, -0.1, p.z); } });
  } };
}
