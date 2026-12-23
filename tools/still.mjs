// Finds play bars with nothing to play: opens every case and example, moves the clock and compares every object,
// colour and label of the scene. Fails when the bar is on screen and nothing changes.
// Usage: node tools/still.mjs [subject] [k/n]   (k/n: only part k of n of its topics)
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch } from './browser.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), only = process.argv[2], [part, parts] = (process.argv[3] || '1/1').split('/').map(Number);
const subjects = JSON.parse(readFileSync(join(root, 'catalog.json'), 'utf8')).map((S) => S.subject).filter((s) => (!only || s === only) && readdirSync(join(root, 'web')).includes(`${s}.html`));
const browser = await launch();
if (!browser) { console.log('chrome not found: skipping'); process.exit(0); }

// runs in the page
async function check() {
  const L = window.__lab, T = L.ctx.time, bad = [], bar = document.querySelector('.playbar'), frame = () => new Promise((r) => requestAnimationFrame(r)); let bars = 0;
  const look = () => {
    const v = [], num = (a) => { const step = Math.max(1, Math.floor(a.length / 3000)); for (let i = 0; i < a.length; i += step) v.push(a[i]); };
    (function walk(o) {
      if (!o.visible) return; num(o.matrixWorld.elements); if (o.element) v.push(o.element.textContent);
      if (o.instanceMatrix) { v.push(o.count); num(o.instanceMatrix.array); if (o.instanceColor) num(o.instanceColor.array); }
      const g = o.geometry; if (g) { v.push(g.drawRange.count, g.instanceCount ?? 0); for (const a of Object.values(g.attributes)) num(a.array || a.data.array); }
      for (const m of [o.material].flat()) if (m) { v.push(m.opacity); if (m.color) v.push(m.color.r, m.color.g, m.color.b); if (m.emissive) v.push(m.emissive.r, m.emissive.g, m.emissive.b); if (m.map) v.push(m.map.version); for (const u of Object.values(m.uniforms || {})) if (typeof u.value === 'number') v.push(u.value); else if (u.value?.isTexture) v.push(u.value.version); }
      o.children.forEach(walk);
    })(L.ctx.scene); return v;
  };
  const differs = (a, b) => a.length !== b.length || a.some((x, i) => (typeof x === 'number' && typeof b[i] === 'number' ? Math.abs(x - b[i]) > 2e-3 : x !== b[i]));
  for (const sc of L.scenarios) {
    L.load(sc); L.setPlaying(false); await frame(); if (bar.hidden || getComputedStyle(bar).display === 'none') continue; bars++;
    let first, moved = false; const D = T.D || 5; for (const u of [0.03, 0.17, 0.41, 0.66, 0.93]) { T.t = u * D; L.ctx.requestUpdate(); await frame(); await frame(); const now = look(); if (first && differs(first, now)) { moved = true; break; } first ??= now; }
    if (!moved) bad.push(sc);
  }
  return { n: L.scenarios.length, bars, bad };
}

let failed = 0, n = 0, bars = 0;
for (const s of subjects) {
  const page = await browser.newPage(); await page.setViewport({ width: 700, height: 450 }); page.on('pageerror', (e) => { failed++; console.log(`FAIL ${s}: ${e.message}`); });
  await page.goto(pathToFileURL(join(root, 'web', `${s}.html`)).href); await page.waitForFunction(() => window.__topic && window.__lab);
  for (const id of (await page.evaluate(() => window.__topic.labs)).filter((_, i) => i % parts === part - 1)) {
    await page.evaluate((x) => window.__topic.open(x), id); if (!await page.evaluate(() => !!window.__lab.ctx?.handles)) continue;   // code step by step: the clock walks through the program
    const r = await page.evaluate(check); n += r.n; bars += r.bars; for (const b of r.bad) { failed++; console.log(`FAIL ${s}/${id}/${b}: a play bar, but nothing moves`); }
  }
  await page.close();
}
await browser.close(); console.log(`still: ${n} cases and examples, ${bars} with a play bar, ${failed} failure(s)`); process.exit(failed ? 1 : 0);
