// Builds ONE self-contained HTML file per topic in web/<topic>.html, holding every animation of that
// topic (JS + CSS inlined, theory pre-rendered to MathML with KaTeX), plus the catalogue pages.
// npm is needed only here, never at runtime.   Usage: node build.mjs [topic]
import { build } from 'esbuild';
import katex from 'katex';
import { renderCatalogue, counts } from './tools/catalogue.mjs';
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = dirname(fileURLToPath(import.meta.url));
const only = process.argv[2];
// catalog.json is the map: subject → topics. A topic is built from src/<subject>/<from or id>/lab.js
// (`from` may name another subject: "maths/vector-fields"); `cases` keeps only some of that lab's cases,
// so one lab can serve several topics; `labels` renames them. A topic can also join several labs: `parts` is a
// list of { from, cases, labels }, shown as one row of cases.
const catalog = JSON.parse(readFileSync(join(root, 'catalog.json'), 'utf8'));
const srcOf = (subject, t) => { const f = t.from || t.id; return join(root, 'src', ...(f.includes('/') ? f.split('/') : [subject, f])); };
const partsOf = (t) => t.parts || [t];
const hasLab = (subject, t) => t.trace || partsOf(t).every((p) => existsSync(join(srcOf(subject, p), 'lab.js')));

// Trace subjects ("trace": "<dir in tracer/>"): every algorithm or circuit recorded by the C++ tracer
// is one topic, listed by that visualizer's web/catalog.js, chapters becoming groups.
const VIS = join(root, 'tracer');
function traceTopics(dir) {
  const box = { window: {} }; vm.runInNewContext(readFileSync(join(VIS, dir, 'views', 'catalog.js'), 'utf8'), box);
  return box.window.CATALOG.flatMap((g) => g.items.filter((it) => existsSync(join(VIS, dir, 'traces', `${it.id}.js`)))
    .map((it) => ({ id: it.id, title: it.name, group: g.chapter.replace(/^\d+\s*·\s*/, ''), what: it.what || `time ${it.time} · space ${it.space}`, trace: true })));
}
for (const S of catalog) if (S.trace) S.topics = traceTopics(S.trace);
// topic ids are global: they name the pictures in web/media, so two subjects must never share one
{ const seen = new Map(); for (const S of catalog) for (const t of S.topics || []) { if (seen.has(t.id)) throw new Error(`topic id "${t.id}" is used by both ${seen.get(t.id)} and ${S.subject}`); seen.set(t.id, S.subject); } }
const loadTrace = (dir, id) => { const box = { window: {} }; vm.runInNewContext(readFileSync(join(VIS, dir, 'traces', `${id}.js`), 'utf8'), box); return box.window.TRACES[id]; };
const escHtml = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
// the renderers' stylesheet (the superset in electronics-visualization), scoped under .trace
function rendererCss() {
  const css = readFileSync(join(VIS, 'electronics', 'views', 'style.css'), 'utf8'), body = css.slice(css.indexOf('/* ---', css.indexOf('#step-count')));
  const keys = body.match(/@keyframes[^{]*\{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g) || [];
  let rest = body; for (const k of keys) rest = rest.replace(k, '');
  return `${keys.join('\n')}\n.trace {\n${rest}\n}\n`;
}
// the coding programs with a board share one "what you are looking at" (<!--look--> in their explanation)
const LOOK = `<div class="look"><h4>What you are looking at</h4>Left: the program, with the line just executed highlighted; switch language with the buttons above it (your choice is remembered). Right, on top: the <b>board</b>, the data drawn large. Named pointers sit under the cells they point at and slide when they move; a dashed box marks the window or range in play; each cell is coloured by its role (the legend is under the board). Below it: the sentence explaining the step, the condition just tested (green true, red false), the call stack with every variable (yellow = just changed), the output, and the flowchart, with the block being executed lit up. Press play, or step forward and back with the play bar; the cases at the top right run the same code on other inputs.</div>`;
// the explanation drawer: a hand-written tracer/<dir>/explain/<id>.html if there is one; otherwise the comment
// block heading the C++ source, complexity, and one line per input
function traceExplain(T, code, dir) {
  const own = join(VIS, dir, 'explain', `${T.id}.html`);
  // <id>.more.html: steps, worked examples, pitfalls and predictions added under the generated text
  const extra = () => { const f = join(VIS, dir, 'explain', `${T.id}.more.html`); return existsSync(f) ? checkPredict(readFileSync(f, 'utf8'), f) : ''; };
  const inputs = () => T.inputs.map((inp, i) => `<section data-case="in${i}"><p><b>This input:</b> ${escHtml(inp.label)} — ${inp.steps.length} steps.</p></section>`).join('\n');
  // a hand-written explanation; the one-line sections per input are added unless it writes its own
  if (existsSync(own)) { const h = checkPredict(readFileSync(own, 'utf8'), own).replace('<!--look-->', LOOK); return h.includes('data-case="in') ? h : `${h}\n${inputs()}`; }
  const lines = []; for (const l of T.displaySource) { if (/^\s*\/\//.test(l)) lines.push(l.replace(/^\s*\/\/\s?/, '')); else if (lines.length) break; }
  const paras = lines.join('\n').split(/\n\s*\n/).map((p) => p.replace(/\n/g, ' ').trim()).filter(Boolean), [head, ...more] = paras;
  return `<section><h3>${escHtml(T.name)}</h3>${more.length ? '' : ''}${(more.length ? more : [head]).map((p) => `<p>${escHtml(p)}</p>`).join('')}
<div class="look"><h4>What you are looking at</h4>${code ? 'Left: the real C++ code, with the line being executed highlighted. Right: the data at this step, the variables that just changed, and a sentence explaining the step.' : 'The circuit (or its timing diagram) at this step: wires at logic 1 are highlighted, the gate just evaluated is marked; beside it the truth table or second view, the signal values, and a sentence explaining the step.'} Press play, or step forward and back with the play bar.</div>
<div class="eq">time ${escHtml(T.complexity.time)} · space ${escHtml(T.complexity.space)}</div>${extra()}</section>
${inputs()}`;
}

async function buildTraceSubject(S) {
  const t0 = performance.now(), dir = S.trace, topics = S.topics, traces = topics.map((t) => loadTrace(dir, t.id));
  writeFileSync(join(root, '.out-trace.css'), rendererCss());
  const entry = [
    "import '../lab.css';", "import './trace.css';", `import ${JSON.stringify(join(root, '.out-trace.css'))};`,
    "import { startTopic } from '../ui/topic.js';", "import { traceLab } from './trace-lab.js';",
    `startTopic({ name: ${JSON.stringify(S.name)}, moved: ${JSON.stringify(S.moved || {})}, labs: [${topics.map((t) => `traceLab(window.TRACES[${JSON.stringify(t.id)}], ${JSON.stringify({ id: t.id, title: t.title, group: t.group, code: S.code !== false })})`).join(', ')}] });`,
  ].join('\n');
  const res = await build({
    stdin: { contents: entry, resolveDir: join(root, 'src', 'lib', 'trace'), sourcefile: `${S.subject}-entry.js`, loader: 'js' },
    bundle: true, minify: true, format: 'esm', target: ['es2020', 'safari15'], write: false, outdir: join(root, '.out'), legalComments: 'none', logLevel: 'warning',
  });
  const js = res.outputFiles.find((f) => f.path.endsWith('.js')).text.replace(/<\/script/gi, '<\\/script');
  const css = res.outputFiles.find((f) => f.path.endsWith('.css'))?.text || '';
  const rdir = join(VIS, dir, 'views', 'renderers'), { readdirSync } = await import('node:fs');
  const classic = [...readdirSync(rdir).filter((f) => f.endsWith('.js')).sort().map((f) => readFileSync(join(rdir, f), 'utf8')), ...topics.map((t) => readFileSync(join(VIS, dir, 'traces', `${t.id}.js`), 'utf8'))].join('\n;\n').replace(/<\/script/gi, '<\\/script');
  const templates = topics.map((t, i) => `<template id="explain-${t.id}">${traceExplain(traces[i], S.code !== false, dir)}</template>`).join('\n') + `\n<script>${classic}</script>`;
  const html = readFileSync(join(root, 'src', 'lib', 'topic.html'), 'utf8')
    .replace(/<!-- source-only -->[\s\S]*?<!-- \/source-only -->\n?/, '')
    .replace('{{TITLE}}', `${S.name} · Engineering Labs`).replace('{{DESCRIPTION}}', `Interactive ${S.name.toLowerCase()}: ${topics.map((t) => t.title).join(', ')}.`)
    .replace('/*{{CSS}}*/', () => css).replace('<!--{{TEMPLATES}}-->', () => templates).replace('/*{{JS}}*/', () => js);
  const out = join(root, 'web', `${S.subject}.html`); writeFileSync(out, html);
  const kb = statSync(out).size / 1024;
  console.log(`${`${S.subject}.html`.padEnd(26)} ${String(topics.length).padStart(2)} topic(s) ${kb.toFixed(0).padStart(6)} KB  ${(performance.now() - t0).toFixed(0)} ms`);
  if (kb > 3072) throw new Error(`${S.subject}: ${kb.toFixed(0)} KB exceeds the 3 MB budget`);
}

// Symbols coloured like the objects they name: placeholder colours, swapped for CSS variables below.
const COLORS = { cB: ['#0000b1', '--c-B'], cE: ['#0000e1', '--c-E'], cI: ['#0000a1', '--c-I'], cF: ['#0000f1', '--c-F'], cv: ['#0000c1', '--c-v'] };
const macros = Object.fromEntries(Object.entries(COLORS).map(([k, [hex]]) => [`\\${k}`, `\\textcolor{#${hex}}{#1}`]));
// a prediction block needs exactly one correct choice and an answer, or the student is left guessing
function checkPredict(html, where) {
  for (const m of html.matchAll(/<div class="predict">([\s\S]*?)<div class="answer">/g)) {
    const n = (m[1].match(/<li data-correct/g) || []).length;
    if (n !== 1) throw new Error(`${where}: a predict block has ${n} correct choices (needs 1)`);
  }
  const a = (html.match(/<div class="predict">/g) || []).length, b = (html.match(/<div class="answer">/g) || []).length;
  if (a !== b) throw new Error(`${where}: ${a} predict blocks but ${b} answers`);
  return html;
}
function renderMath(html) {
  const tex = (s, displayMode) => {
    let out = katex.renderToString(s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'), { output: 'mathml', displayMode, macros, throwOnError: true });
    for (const [hex, v] of Object.values(COLORS)) out = out.replaceAll(`mathcolor="${hex}"`, `style="color:var(${v})"`);
    return out;
  };
  return html.replace(/\$\$([\s\S]+?)\$\$/g, (_, s) => tex(s, true)).replace(/\\\(([\s\S]+?)\\\)/g, (_, s) => tex(s, false));
}

async function buildSubject(S) {
  if (S.trace) return buildTraceSubject(S);
  const topics = (S.topics || []).filter((t) => hasLab(S.subject, t));
  if (!topics.length) return;
  const t0 = performance.now();
  const dirs = [...new Set(topics.flatMap((t) => partsOf(t).map((p) => srcOf(S.subject, p))))];
  const entry = [
    "import '../lib/lab.css';",
    "import { startTopic } from '../lib/ui/topic.js';",
    ...dirs.map((d, i) => `import L${i} from ${JSON.stringify(join(d, 'lab.js'))};`),
    'const sub = (L, t) => { const cases = (t.cases ? L.cases.filter((c) => t.cases.includes(c.id)) : L.cases).map((c) => (t.labels?.[c.id] ? { ...c, label: t.labels[c.id] } : c));',
    "  return { ...L, ...t, cases, gif: L.gif && cases.some((c) => c.id === L.gif.scenario.split('/')[0]) ? L.gif : undefined }; };",
    `startTopic({ name: ${JSON.stringify(S.name)}, moved: ${JSON.stringify(S.moved || {})}, labs: [${topics.map((t) => { const one = (p) => `sub(L${dirs.indexOf(srcOf(S.subject, p))}, ${JSON.stringify({ id: t.id, title: t.title, group: t.group, cases: p.cases, labels: p.labels })})`; return t.parts ? `{ id: ${JSON.stringify(t.id)}, title: ${JSON.stringify(t.title)}, group: ${JSON.stringify(t.group)}, parts: [${t.parts.map(one).join(', ')}] }` : one(t); }).join(', ')}] });`,
  ].join('\n');
  const res = await build({
    stdin: { contents: entry, resolveDir: join(root, 'src', S.subject), sourcefile: `${S.subject}-entry.js`, loader: 'js' },
    bundle: true, minify: true, format: 'esm', target: ['es2020', 'safari15'], write: false, outdir: join(root, '.out'),
    legalComments: 'none', logLevel: 'warning',
  });
  const js = res.outputFiles.find((f) => f.path.endsWith('.js')).text.replace(/<\/script/gi, '<\\/script');
  const css = res.outputFiles.find((f) => f.path.endsWith('.css'))?.text || '';
  const templates = topics.map((t) => {
    const text = (p) => { const f = join(srcOf(S.subject, p), 'explain.html'); return existsSync(f) ? renderMath(checkPredict(readFileSync(f, 'utf8'), f)) : ''; };
    return `<template id="explain-${t.id}">${t.parts ? t.parts.map((p) => `<div data-part="${p.cases.join(' ')}">${text(p)}</div>`).join('') : text(t)}</template>`;
  }).join('\n');
  const html = readFileSync(join(root, 'src', 'lib', 'topic.html'), 'utf8')
    .replace(/<!-- source-only -->[\s\S]*?<!-- \/source-only -->\n?/, '')
    .replace('{{TITLE}}', `${S.name} · Engineering Labs`)
    .replace('{{DESCRIPTION}}', `Interactive ${S.name.toLowerCase()}: ${topics.map((t) => t.title).join(', ')}.`)
    .replace('/*{{CSS}}*/', () => css).replace('<!--{{TEMPLATES}}-->', () => templates).replace('/*{{JS}}*/', () => js);
  const out = join(root, 'web', `${S.subject}.html`);
  writeFileSync(out, html);
  const kb = statSync(out).size / 1024;
  console.log(`${`${S.subject}.html`.padEnd(26)} ${String(topics.length).padStart(2)} topic(s) ${kb.toFixed(0).padStart(6)} KB  ${(performance.now() - t0).toFixed(0)} ms`);
  if (kb > 3072) throw new Error(`${S.subject}: ${kb.toFixed(0)} KB exceeds the 3 MB budget`);
}

for (const S of catalog) if (!only || only === S.subject) await buildSubject(S);

// catalogue: the repository's index.html
writeFileSync(join(root, 'index.html'), renderCatalogue({ catalog, labsRoot: root, web: 'web/', repo: '' }));
const c = counts(catalog, root);
console.log(`catalogue                  ${c.built} built, ${c.planned} planned`);

// TOPICS.md: the same map, readable on GitHub
writeFileSync(join(root, 'docs', 'TOPICS.md'), ['# Topic map', '',
  'Each subject is one file, `web/<subject>.html`. Generated from `catalog.json` by `build.mjs`: edit the JSON, not this file.', '',
  ...catalog.flatMap((S) => [`## ${S.name}`, '',
    ...(S.topics ? ['| Topic | What you do | Status |', '|---|---|---|',
      ...S.topics.map((t) => `| ${hasLab(S.subject, t) ? `[${t.title}](web/${S.subject}.html?lab=${t.id})` : t.title} | ${t.what} | ${hasLab(S.subject, t) ? 'done' : 'planned'} |`), ''] : [])]),
].join('\n'));
