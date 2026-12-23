// 3D stage: renderer, z-up cameras (perspective / orthographic), damped orbit controls, labelled axes
// triad, ground grid, eased camera presets, render-on-demand and off-screen pausing.
// Overlays (readout strip, play bar) are declared with setInsets: the view is centred in what they leave
// free. Presets give the direction; the distance and the centre follow what the scene shows (fit.js).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { cssVar } from './theme.js';
import { collect, fitView } from './fit.js';

export function label(text, cls = '') {
  const d = document.createElement('div');
  d.className = `label3d ${cls}`;
  d.textContent = text;
  return new CSS2DObject(d);
}

export function createStage(container, { size = 0.5, presets }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  container.append(renderer.domElement);
  const labels = new CSS2DRenderer();
  labels.domElement.style.cssText = 'position:absolute;inset:0;pointer-events:none';
  container.append(labels.domElement);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(1, -1.5, 2);
  scene.add(sun);

  const persp = new THREE.PerspectiveCamera(40, 1, size / 100, size * 40);
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -size * 40, size * 40);
  for (const c of [persp, ortho]) c.up.set(0, 0, 1);
  let camera = persp;
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.minDistance = size * 0.15;
  controls.maxDistance = size * 8;

  // axes triad
  const axes = new THREE.Group();
  const axisMats = {};
  for (const [name, dir] of [['x', [1, 0, 0]], ['y', [0, 1, 0]], ['z', [0, 0, 1]]]) {
    const mat = new THREE.MeshBasicMaterial();
    axisMats[name] = mat;
    const L = size * 0.35, r = size * 0.004;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 8), mat);
    const head = new THREE.Mesh(new THREE.ConeGeometry(r * 3, r * 9, 12), mat);
    shaft.position.y = L / 2; head.position.y = L;
    const g = new THREE.Group(); g.add(shaft, head);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir));
    const lb = label(name, 'axis'); lb.position.set(0, L * 1.12, 0); g.add(lb);
    axes.add(g);
  }
  axes.userData.noFit = true;
  scene.add(axes);

  const grid = new THREE.GridHelper(size * 2, 20);
  grid.rotation.x = Math.PI / 2;
  grid.position.z = -size * 0.8;
  grid.userData.noFit = true;
  scene.add(grid);

  // ---------------------------------------------------------------- render on demand
  let dirty = true, animating = false, visible = true, raf = 0, tween = null, onFrame = () => {};
  const stats = { cpu: [], interval: [], last: 0 };
  const requestRender = () => { dirty = true; kick(); };
  function kick() { if (!raf && visible) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0;
    const t0 = performance.now();
    if (stats.last) stats.interval.push(now - stats.last);
    stats.last = now;
    const dt = Math.min(0.1, stats.interval.length ? stats.interval[stats.interval.length - 1] / 1000 : 1 / 60);
    if (tween) {
      const u = Math.min(1, (now - tween.t0) / tween.ms), e = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2;
      camera.position.lerpVectors(tween.p0, tween.p1, e);
      controls.target.lerpVectors(tween.q0, tween.q1, e);
      for (const k of ['top', 'bottom']) inset[k] = tween.i0[k] + (goal[k] - tween.i0[k]) * e;
      if (u >= 1) tween = null;
      lens();
      dirty = true;
    }
    const moved = controls.update();
    if (moved) dirty = true;
    if (animating) { onFrame(dt); dirty = true; }
    if (dirty) { paint(); if (fitted && !tween && (++since >= 20 || !animating)) { since = 0; grow(); } }
    stats.cpu.push(performance.now() - t0);
    if (stats.cpu.length > 240) { stats.cpu.shift(); stats.interval.shift(); }
    if (animating || tween || moved) kick();
    else { stats.last = 0; }
  }
  function paint() { scaled(); renderer.render(scene, camera); labels.render(scene, camera); dirty = false; for (const fn of api.afterRender) fn(); }
  controls.addEventListener('change', requestRender);
  controls.addEventListener('start', () => { dirty = true; kick(); });
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting && !document.hidden; if (visible) requestRender(); });
  io.observe(container);
  const onVis = () => { visible = !document.hidden; if (visible) requestRender(); };
  document.addEventListener('visibilitychange', onVis);
  let disposed = false;
  renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (!disposed) window.__labContextLost = true; });

  // the orthographic view frames what the perspective camera would see at the current distance
  // inset: what the overlays cover now; goal: what they will cover once the view has moved there
  const inset = { top: 0, bottom: 0 }, goal = { top: 0, bottom: 0 };
  const freeSize = (inset) => { const r = container.getBoundingClientRect(), w = Math.max(1, r.width), h = Math.max(1, r.height); return { w, h, hf: Math.max(h * 0.4, h - inset.top - inset.bottom) }; };
  function fitOrtho() {
    const { w, h, hf } = freeSize(inset), a = w / hf;
    const half = Math.tan(THREE.MathUtils.degToRad(persp.fov / 2)) * camera.position.distanceTo(controls.target);
    ortho.left = -half * a; ortho.right = half * a; ortho.top = half; ortho.bottom = -half;
    ortho.setViewOffset(w, hf, 0, -inset.top, w, h);
  }
  function lens() { const { w, h, hf } = freeSize(inset); persp.setViewOffset(w, hf, 0, -inset.top, w, h); fitOrtho(); }
  let size0 = '';
  function resize() {
    const { w, h } = freeSize(inset), sized = size0 !== (size0 = `${w},${h}`);
    if (sized) { renderer.setSize(w, h); labels.setSize(w, h); }
    if (!tween && !held) Object.assign(inset, goal);
    if (fitted && !tween && !held) { const f = aim(); camera.position.set(...f.p); controls.target.set(...f.q); controls.update(); }
    lens();
    for (const fn of api.onResize) fn(w, h);
    if (sized) paint(); // a new size empties the canvas: fill it before it is shown
    requestRender();
  }
  // pixels per world unit at the target, told to dashes, bars and captions when it changes
  let ppu = 0; const scaleFns = [];
  function scaled() {
    const p = freeSize(inset).hf / (2 * Math.tan(THREE.MathUtils.degToRad(persp.fov / 2)) * camera.position.distanceTo(controls.target));
    if (Math.abs(p / ppu - 1) < 0.01) return;
    ppu = p; for (const fn of scaleFns) fn(p);
  }
  const overhead = (p) => { const t = p.target || [0, 0, 0]; return Math.hypot(p.pos[0] - t[0], p.pos[1] - t[1]) < 0.02 * Math.abs(p.pos[2] - t[2]); };
  // the preset in use, fitted to the content seen since it was chosen: the view only widens as things
  // move or grow, never while something is being dragged, and stops following once the user moves it
  let fitted = null, seen = [], last = null, since = 0, held = false, cut = false;
  function aim() {
    scene.updateMatrixWorld();
    const { w, hf } = freeSize(goal), items = collect(scene, THREE).concat(seen), flat = api.flat;
    for (const b of api.fitBoxes) if (b.visible()) { const [x, y, W, H] = b.box; for (const [u, v] of [[x, y], [x + W, y + H]]) items.push([u, v, 0, b.y ? 64 : 24, 26, 40, b.x ? 44 : 24, true]); }
    last = fitView(items, fitted, { w, h: hf, tan: Math.tan(THREE.MathUtils.degToRad(persp.fov / 2)) }, { ortho: camera === ortho, flat, pad: flat ? 10 : 0.06 * Math.min(w, hf), zoomIn: flat ? 2.2 : 1.6, zoomOut: flat ? 1.8 : 1 });
    seen = last.ext; return last;
  }
  function grow() {
    if (held || api.hold()) return;
    const a = last, b = aim(), same = !cut && Math.abs(goal.top - inset.top) < 1 && Math.abs(goal.bottom - inset.bottom) < 1; cut = false;
    if (same && b.d < a.d * 1.03 && Math.hypot(...b.q.map((v, i) => v - a.q[i])) < 0.02 * a.d) { last = a; return; }
    if (reduced) resize(); else glide(b, 450);
  }
  const glide = (f, ms) => { tween = { t0: performance.now(), ms, i0: { ...inset }, p0: camera.position.clone(), p1: new THREE.Vector3(...f.p), q0: controls.target.clone(), q1: new THREE.Vector3(...f.q) }; requestRender(); };
  controls.addEventListener('start', () => { fitted = null; });
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  function setTheme() {
    const bg = new THREE.Color(cssVar('--scene'));
    renderer.setClearColor(bg);
    for (const k of ['x', 'y', 'z']) axisMats[k].color.set(cssVar(`--c-${k}`));
    const gc = new THREE.Color(cssVar('--line'));
    grid.material.color = gc; grid.material.vertexColors = false; grid.material.needsUpdate = true;
    requestRender();
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const api = {
    THREE, scene, renderer, controls, axes, grid, stats, onResize: [], afterRender: [], fitBoxes: [], flat: false, onPreset: null, hold: () => false, reducedMotion: reduced,
    get camera() { return camera; },
    requestRender,
    // fn(pixels per world unit), now and whenever the zoom changes
    onScale(fn) { scaleFns.push(fn); if (ppu) fn(ppu); },
    // the view glides to the new free area, once nothing is held
    setInsets(top, bottom) { if (Math.abs(top - goal.top) < 1 && Math.abs(bottom - goal.bottom) < 1) return; goal.top = top; goal.bottom = bottom; since = 99; requestRender(); },
    // something is being dragged: the view stays as it is until it is let go
    grab() { held = true; if (tween) { tween = null; cut = true; } controls.enableDamping = false; controls.update(); controls.enableDamping = true; },
    release() { held = false; requestRender(); },
    setAnimating(on) { animating = on; if (on) kick(); },
    setOnFrame(fn) { onFrame = fn; },
    setTheme,
    preset(name, { instant = false } = {}) {
      const p = presets[name];
      if (!p) return;
      // plane: a drawing seen straight on, without perspective and without turning; graphs stay 2D
      const turned = !!p.plane !== !!api.plane; if (turned) { api.plane = !!p.plane; controls.enableRotate = !api.plane; api.setOrtho(api.plane); }
      const flat = overhead(p), swap = flat !== api.flat; api.flat = flat; api.onPreset?.(flat);
      fitted = { p: p.pos, q: p.target || [0, 0, 0] }; seen = []; const f = aim();
      if (instant || reduced || turned || (swap && flat)) { // no tumbling from a 3D view into a plane one
        tween = null; camera.position.set(...f.p); controls.target.set(...f.q); controls.update(); resize(); return; }
      glide(f, 650);
    },
    // Stop everything and free the GPU context (used when the topic page switches animation).
    dispose() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0; animating = false; visible = false;
      ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', onVis);
      controls.dispose();
      scene.traverse((o) => { o.geometry?.dispose?.(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => { x.map?.dispose?.(); x.dispose?.(); }); });
      renderer.dispose();
      disposed = true; renderer.forceContextLoss(); // browsers cap live WebGL contexts (~16): free this one now
      renderer.domElement.remove(); labels.domElement.remove();
    },
    setOrtho(on) { if (on !== (camera === ortho)) api.toggleOrtho(); },
    toggleOrtho() {
      const next = camera === persp ? ortho : persp;
      next.position.copy(camera.position); next.quaternion.copy(camera.quaternion);
      camera = next; controls.object = next; resize();
      return camera === ortho;
    },
    frameStats() {
      const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(p * (s.length - 1))] || 0; };
      return { cpuMedian: q(stats.cpu, 0.5), cpuP95: q(stats.cpu, 0.95), intervalMedian: q(stats.interval, 0.5), n: stats.cpu.length };
    },
  };
  resize();
  return api;
}
