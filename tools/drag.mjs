// Drags every handle of every case, with the animation running: a wide sweep, then the pointer held still.
// Then moves every visible slider of the case from end to end.
// Fails when the view moves during a drag, when the dragged object jumps under a still pointer, when the
// handle cannot be grabbed where it is drawn, or on a page error.
// Usage: node tools/drag.mjs [subject] [k/n] [examples]   (k/n: only part k of n of its topics; examples: those too)
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch } from './browser.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), only = process.argv[2], [part, parts] = (process.argv[3] || '1/1').split('/').map(Number), examples = process.argv[4] === 'examples';
const subjects = JSON.parse(readFileSync(join(root, 'catalog.json'), 'utf8')).map((S) => S.subject)
  .filter((s) => (!only || s === only) && readdirSync(join(root, 'web')).includes(`${s}.html`));
const browser = await launch();
if (!browser) { console.log('chrome not found: skipping drag test'); process.exit(0); }

// runs in the page, on the case already loaded
async function dragAll(scenario) {
  const L = window.__lab, S = L.stage, el = S.renderer.domElement, H = L.ctx.handles, out = [];
  el.setPointerCapture = () => {}; // the events below are synthetic
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  const send = (type, x, y) => el.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0, bubbles: true, cancelable: true }));
  const at = (it) => { const v = new S.THREE.Vector3(); S.scene.updateMatrixWorld(); it.object.getWorldPosition(v).project(S.camera); const r = el.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; };
  const view = () => { const c = S.camera, v = c.view || {}; return [...c.position.toArray(), ...S.controls.target.toArray(), v.offsetY, v.fullHeight]; };
  const n = H.items.length;
  for (let i = 0; i < n; i++) {
    L.load(scenario); L.ctx.time.t = 0.5 * (L.ctx.time.D || 0); L.setPlaying(true); // well into the motion
    for (const t0 = performance.now(); performance.now() - t0 < 750;) await frame(); // the view has settled
    const it = H.items[i]; if (!it || !it.axes || it.enabled === false || !shown(it.object)) continue;
    const name = `${scenario} "${typeof it.hint === 'string' ? it.hint : i}" #${i}`, r = el.getBoundingClientRect(), [x0, y0] = at(it);
    if (x0 < r.left || x0 > r.right || y0 < r.top || y0 > r.bottom) { out.push(`${name}: outside the view`); continue; }
    send('pointermove', x0, y0); send('pointerdown', x0, y0);
    if (H.dragging && H.dragging !== it && Math.hypot(...at(H.dragging).map((v, k) => v - [x0, y0][k])) < 2) { send('pointerup', x0, y0); continue; } // two equal arrows (i · i): one lies on the other
    if (H.dragging !== it) { out.push(`${name}: another object is grabbed in its place (${H.dragging ? H.dragging.hint : 'none'})`); send('pointerup', x0, y0); continue; }
    const v0 = view(); let cam = 0, jump = 0, x = x0, y = y0;
    const look = () => { cam = Math.max(cam, ...view().map((v, k) => Math.abs((v ?? 0) - (v0[k] ?? 0)))); };
    const R = Math.min(r.width, r.height) * 0.4, mx = r.left + r.width / 2, my = r.top + r.height / 2;
    for (let k = 0; k <= 32; k++) {
      const a = k / 32 * 2 * Math.PI, u = Math.min(1, k / 8);
      x = x0 + (mx + R * Math.cos(a) - x0) * u; y = y0 + (my + R * Math.sin(a) - y0) * u;
      send('pointermove', x, y); await frame(); look();
      if (k % 8 === 7) { let p = null; for (let j = 0; j < 6; j++) { send('pointermove', x, y); await frame(); look(); const q = at(it); if (p && j > 1 && !it.eases) jump = Math.max(jump, Math.hypot(q[0] - p[0], q[1] - p[1])); p = q; } }
    }
    send('pointerup', x, y); send('pointerleave', x, y);
    if (H.busy) out.push(`${name}: still held after the pointer left`);
    if (cam > 1e-6) out.push(`${name}: the view moves during the drag (${cam.toPrecision(2)})`);
    if (jump > 3) out.push(`${name}: jumps ${jump.toFixed(0)} px under a still pointer`);
    out.push('ok');
  }
  return out;
}

// runs in the page: every slider from end to end, a stop at each eighth
async function slideAll(scenario) {
  const L = window.__lab, sliders = () => [...document.querySelectorAll('.panel input[type=range]')].filter((e) => e.offsetParent);
  L.load(scenario); L.setPlaying(true); let n = 0;
  for (const r of sliders()) {
    const v0 = r.value; n++;
    for (const v of [0, 125, 250, 375, 500, 625, 750, 875, 1000, v0]) { r.value = v; r.dispatchEvent(new Event('input')); await new Promise((q) => setTimeout(q, 17)); }
  }
  return n;
}

let bad = 0, done = 0, slid = 0;
for (const s of subjects) {
  const p = await browser.newPage(); await p.setViewport({ width: 1280, height: 760 });
  const err = []; p.on('pageerror', (e) => err.push(`${now}: ${e}`)); let now = '';
  await p.goto(pathToFileURL(join(root, 'web', `${s}.html`)).href, { waitUntil: 'load' }); await p.waitForFunction(() => window.__topic && window.__lab);
  for (const id of await p.evaluate((k, n) => window.__topic.labs.filter((_, i) => i % n === k - 1), part, parts)) {
    await p.evaluate((x) => window.__topic.open(x), id);
    const cases = await p.evaluate((ex) => (window.__lab.ctx?.handles ? window.__lab.scenarios.filter((x) => ex || !x.includes('/')) : []), examples);
    for (const c of cases) {
      now = `${id}/${c}`;
      for (const m of await p.evaluate(dragAll, c)) if (m === 'ok') done++; else { bad++; console.log(`  FAIL ${s}/${id}/${m}`); }
      slid += await p.evaluate(slideAll, c);
    }
  }
  for (const e of new Set(err)) { bad++; console.log(`  FAIL ${s}: ${e}`); }
  await p.close();
}
await browser.close();
console.log(`drag: ${done} handle(s) dragged, ${slid} slider(s) moved, ${bad} failure(s)`);
process.exit(bad ? 1 : 0);
