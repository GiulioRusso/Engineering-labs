// Direct manipulation: drag scene objects with the pointer. Each handle names the axes it may move
// along; the drag plane faces the camera and the result keeps only the allowed components, so a
// drag never jumps when the view is edge-on. The view stays still while something is held (stage.grab),
// and the pointer is read once per frame, however fast the mouse reports.
//
// add({ object, axes: 'xz' | 'z' | …, get() -> [x, y, z], set([x, y, z]), hint, onStart?, onEnd?, eases? })
// eases: the object follows the pointer with a delay on purpose (tools/drag.mjs does not call that a jump)
import * as THREE from 'three';

export function createHandles(stage, hintEl) {
  const el = stage.renderer.domElement, ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const items = [], plane = new THREE.Plane(), hit = new THREE.Vector3(), offset = new THREE.Vector3();
  let drag = null, hover = null, move = null, raf = 0;
  const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; }; // also not in a hidden case

  const pick = (e) => {
    const r = el.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, stage.camera);
    let best = null;
    for (const it of items) {
      if (it.enabled === false || !shown(it.object)) continue;
      const h = ray.intersectObject(it.object, true)[0];
      if (!h) continue;
      const off = ray.ray.distanceToPoint(it.object.getWorldPosition(hit)); // of two that overlap, the one aimed at
      if (!best || off < best.off) best = { it, h, off };
    }
    return best;
  };
  const showHint = (e, text) => {
    if (!hintEl) return;
    const r = el.getBoundingClientRect();
    hintEl.style.display = text ? 'block' : 'none';
    if (text) { hintEl.textContent = text; hintEl.style.left = `${e.clientX - r.left + 14}px`; hintEl.style.top = `${e.clientY - r.top + 14}px`; }
  };

  // move what is held to where the pointer was last seen
  const follow = () => {
    raf = 0;
    if (!drag || !move) return;
    const e = move, r = el.getBoundingClientRect(); move = null;
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, stage.camera);
    if (!ray.ray.intersectPlane(plane, hit)) return;
    const next = [...drag.it.get()], q = hit.add(offset);
    for (const [i, a] of ['x', 'y', 'z'].entries()) if (drag.it.axes.includes(a)) next[i] = q.getComponent(i);
    drag.it.set(next);
    showHint(e, drag.it.hint);
  };

  el.addEventListener('pointerdown', (e) => {
    if (drag) { e.stopImmediatePropagation(); return; } // a second finger
    stage.camera.updateMatrixWorld();
    const b = pick(e);
    if (!b) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    el.setPointerCapture(e.pointerId);
    stage.grab();
    const p = new THREE.Vector3(...b.it.get());
    const n = new THREE.Vector3();
    stage.camera.getWorldDirection(n);
    plane.setFromNormalAndCoplanarPoint(n, b.h.point);
    offset.copy(p).sub(b.h.point);
    drag = { it: b.it, id: e.pointerId };
    stage.controls.enabled = false;
    b.it.onStart?.();
    showHint(e, b.it.hint);
  }, { capture: true });

  el.addEventListener('pointermove', (e) => {
    if (drag) { if (e.pointerId === drag.id) { move = e; raf ||= requestAnimationFrame(follow); } return; }
    if (e.pointerType === 'touch') return;
    const b = pick(e);
    const it = b ? b.it : null;
    if (it !== hover) { hover = it; el.style.cursor = it ? 'grab' : ''; }
    showHint(e, it ? it.hint : '');
  });

  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    follow();
    const it = drag.it;
    drag = null; move = null;
    stage.controls.enabled = true;
    stage.release();
    it.onEnd?.();
    showHint(e, '');
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('pointerleave', (e) => { if (drag) return; hover = null; el.style.cursor = ''; showHint(e, ''); stage.requestRender(); });

  return { items, add(it) { items.push(it); return it; }, get dragging() { return drag?.it || null; }, get busy() { return !!(drag || hover); } };
}
