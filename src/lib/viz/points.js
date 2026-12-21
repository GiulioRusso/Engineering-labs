// Round, antialiased markers for THREE.Points (the default point sprite is a square).
import * as THREE from 'three';

let tex = null;
export function discTexture() {
  if (tex) return tex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 30, 0, 2 * Math.PI); g.fill();
  tex = new THREE.CanvasTexture(c); return tex;
}
export const roundPoints = (o) => new THREE.PointsMaterial({ sizeAttenuation: false, map: discTexture(), transparent: true, alphaTest: 0.3, ...o });
