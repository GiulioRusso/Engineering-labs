// Thick polylines / segment sets (LineSegments2) with a preallocated buffer updated in place, for
// trails, graphs and contours that change every frame. One draw call per curve.
// Dashes are sized in screen pixels whatever the scale of the scene; butt: square ends (bars that stop
// exactly at their value instead of overshooting by a round cap).
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { cssVar } from '../ui/theme.js';

const DASH = 7, GAP = 5; // px

export function createCurve(stage, { max = 2048, width = 2, color = '--c-B', opacity = 1, dashed = false, butt = false, parent } = {}) {
  const g = new LineSegmentsGeometry();
  g.setPositions(new Float32Array(max * 6));
  const mat = new LineMaterial({ linewidth: width, worldUnits: false, transparent: opacity < 1, opacity, dashed, dashSize: 0.01, gapSize: 0.008 });
  // a thick solid line is lit like a wire: bright along the top, darker at the edges
  if (width >= 3.5 && !dashed) mat.fragmentShader = mat.fragmentShader.replace('gl_FragColor = vec4( diffuseColor.rgb, alpha );', 'float e = clamp( vUv.x, - 1.0, 1.0 ); gl_FragColor = vec4( diffuseColor.rgb * ( 0.62 + 0.42 * sqrt( 1.0 - e * e ) ) + 0.22 * pow( max( 0.0, 1.0 - abs( e - 0.3 ) * 1.6 ), 2.0 ), alpha );');
  if (butt) mat.fragmentShader = mat.fragmentShader.replace('void main() {', 'void main() {\n\tif ( abs( vUv.y ) > 1.0 ) discard;');
  const obj = new LineSegments2(g, mat);
  obj.frustumCulled = false;
  (parent || stage.scene).add(obj);
  const sz = stage.renderer.getSize(new (stage.THREE.Vector2)());
  mat.resolution.set(sz.x, sz.y);
  stage.onResize.push((w, h) => mat.resolution.set(w, h));
  if (dashed) stage.onScale((ppu) => { mat.dashSize = DASH / ppu; mat.gapSize = GAP / ppu; });
  const buf = g.attributes.instanceStart.data, a = buf.array;
  g.instanceCount = 0;
  const api = {
    object: obj, material: mat, colorVar: color,
    // flat [x0,y0,z0, x1,y1,z1, …] polyline
    set(pts, closed = false) {
      const n = pts.length / 3;
      let k = 0;
      for (let i = 0; i + 1 < n && k < max; i++, k++) for (let c = 0; c < 6; c++) a[6 * k + c] = pts[3 * i + c];
      if (closed && n > 2 && k < max) { for (let c = 0; c < 3; c++) { a[6 * k + c] = pts[3 * (n - 1) + c]; a[6 * k + 3 + c] = pts[c]; } k++; }
      g.instanceCount = k; buf.needsUpdate = true;
      if (dashed) obj.computeLineDistances();
      return api;
    },
    // flat [ax,ay,az, bx,by,bz, …] independent segments
    segments(seg) {
      const k = Math.min(max, seg.length / 6);
      for (let i = 0; i < 6 * k; i++) a[i] = seg[i];
      g.instanceCount = k; buf.needsUpdate = true;
      if (dashed) obj.computeLineDistances();
      return api;
    },
    theme() { mat.color.set(cssVar(color)); },
    color(c) { color = c; api.theme(); return api; },
  };
  api.theme();
  return api;
}
