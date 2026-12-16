// node tools/.shot.mjs <subject> <query> <out.png> [explain]
import { launch } from './browser.mjs';
import { pathToFileURL } from 'node:url';
const [subj, q, out, ex] = process.argv.slice(2);
const b = await launch(); const p = await b.newPage(); await p.setViewport({ width: 1440, height: 860 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await p.goto(pathToFileURL(process.cwd() + `/web/${subj}.html`).href + q);
await p.waitForFunction(() => window.__lab); await new Promise((r) => setTimeout(r, 2500));
if (ex) await p.evaluate(() => window.__lab.toggleExplain());
await new Promise((r) => setTimeout(r, 400));
await p.screenshot({ path: out }); console.log(errs.length ? errs : 'no errors'); await b.close();
