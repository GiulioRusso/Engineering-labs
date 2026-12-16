// Regenerates traces/<id>.js and views/catalog.js for the LangChain agents subject. Each program is real
// Python (LangChain / LangGraph) source with "@@N" line markers, plus a JavaScript twin that replays one
// recorded run: the objects a debugger would show, the hop between actors, and a sentence per step.
// The model's replies are scripted per input, so every run is deterministic and needs no API key.
// Usage: node tracer/langchain/build.mjs (then npm run build).
import { writeFileSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSource } from '../coding/tracer.mjs';
import foundations from './programs-1-foundations.mjs';
import agents from './programs-2-agents.mjs';
import memory from './programs-3-memory.mjs';
import graphs from './programs-4-langgraph.mjs';
import multi from './programs-5-multi.mjs';
import production from './programs-6-production.mjs';
import { PREDICT } from './predict.mjs';

export const PROGRAMS = [...foundations, ...agents, ...memory, ...graphs, ...multi, ...production];
const clone = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));

// Values follow Python: an object is { $: 'ClassName', ...fields }, a dict a plain object, a list an array.
export function tracer(args) {
  const frames = [{ fn: 'module', vars: {} }], out = [], steps = [];
  let cond = null, flow = null, at = [], conv = null, changed = new Set(), open = false;
  const top = () => frames[frames.length - 1];
  return {
    args, steps,
    set(name, v) { top().vars[name] = clone(v); changed.add(name); return v; },
    del(name) { delete top().vars[name]; },
    // a module-level variable changed from inside a call (a store, a saver)
    global(name, v) { frames[0].vars[name] = clone(v); changed.add(name); return v; },
    cond(text, value) { cond = { text, value: !!value }; return !!value; },
    // a hop between two actors of the program's stage, with what travels on it
    flow(from, to, label) { flow = { from, to, label }; },
    // actors lit at this step without an arrow (the graph node running)
    at(...ids) { at = ids; },
    // the conversation strip: a list of messages (stays until replaced)
    conv(items, title) { conv = { title: title || null, items: clone(items) }; },
    // print(text) ends the line; write(text) is print(text, end="") and keeps it open
    print(text = '') { if (open) out[out.length - 1] += String(text); else out.push(String(text)); open = false; },
    write(text) { if (open) out[out.length - 1] += String(text); else out.push(String(text)); open = true; },
    call(fn) { frames.push({ fn, vars: {} }); },
    ret() { frames.pop(); },
    step(line, note) {
      steps.push({ line, function: null, frames: clone(frames), out: clone(out), cond, flow, at, conv, changed: [...changed], note });
      cond = null; flow = null; at = []; changed = new Set();
    },
  };
}

// Every value is stored once in a pool and referenced by index: a run repeats the same objects step after step.
function intern(inputs) {
  const pool = [], index = new Map();
  const ref = (v) => { const k = JSON.stringify(v); if (!index.has(k)) { index.set(k, pool.length); pool.push(v); } return index.get(k); };
  for (const inp of inputs) for (const s of inp.steps) {
    s.frames = s.frames.map((f) => ({ fn: f.fn, vars: Object.fromEntries(Object.entries(f.vars).map(([k, v]) => [k, ref(v)])) }));
    if (s.conv) s.conv = { title: s.conv.title, items: ref(s.conv.items) };
  }
  return pool;
}

export function traceOf(P) {
  const python = parseSource(P.src);
  const inputs = P.inputs.map((inp) => { const t = tracer(inp.args); P.run(t); return { label: inp.label, args: inp.args, steps: t.steps }; });
  for (const inp of inputs) inp.args = Object.fromEntries(Object.entries(inp.args).filter(([, v]) => typeof v !== 'object'));   // only placeholders reach the page
  return { id: P.id, name: P.name, chapter: P.chapter, complexity: { time: '?', space: '?' }, view: 'agent', panels: [], stage: P.stage, displaySource: python.lines, lineMap: python.map, sources: { python }, pool: intern(inputs), inputs };
}

// The explanation drawer, from the program's doc: { intro, steps, worked, pitfall, try, look? }
const LOOK = 'Left: the real Python program, with the line being executed highlighted. Right, from the top: the sentence explaining the step; the stage, every actor of the program (your code, the chat model behind its API, tools, graph nodes) with a bright arrow for what travels at this step; the conversation, the messages the model will receive (blue human, purple AI, green tool results, grey system; yellow = new); the condition just tested; the output; and the call stack with every variable as an expandable object, like a debugger (click a row to open it; yellow = changed at this step). The cases at the top right replay the same code on other inputs. The model\'s replies are recorded, so no API key is needed here.';
const predictOf = (id) => { const q = PREDICT[id]; if (!q) return ''; const [t, ch, k, a] = q;
  return `  <div class="predict"><h4>Predict first</h4><p>${t}</p><ul class="choices">${ch.map((c, j) => `<li${j === k ? ' data-correct' : ''}>${c}</li>`).join('')}</ul><div class="answer">${a}</div></div>\n`; };
export function explainOf(P) {
  const d = P.doc;
  return `<section>\n  <h3>${P.name}</h3>\n  <div class="look"><h4>What you are looking at</h4>${d.look || LOOK}</div>\n  ${d.intro}\n  <ol class="steps">${d.steps.map((x) => `<li>${x}</li>`).join('')}</ol>\n  <div class="worked"><h4>Worked example</h4>${d.worked}</div>\n  <div class="pitfall"><h4>Common mistakes</h4>${d.pitfall}</div>\n${predictOf(P.id)}  <div class="try"><h4>Try it</h4>${d.try}</div>\n</section>\n${P.inputs.map((inp, i) => `<section data-case="in${i}"><p><b>${inp.label[0].toUpperCase() + inp.label.slice(1)}:</b> ${inp.about}</p></section>`).join('\n')}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = dirname(fileURLToPath(import.meta.url)), tdir = join(dir, 'traces');
  mkdirSync(tdir, { recursive: true });
  for (const f of readdirSync(tdir)) unlinkSync(join(tdir, f));
  for (const P of PROGRAMS) writeFileSync(join(tdir, `${P.id}.js`), `// Generated by build.mjs from programs-*.mjs - do not edit by hand.\nwindow.TRACES = window.TRACES || {};\nwindow.TRACES[${JSON.stringify(P.id)}] = ${JSON.stringify(traceOf(P))};\n`);
  const edir = join(dir, 'explain'); mkdirSync(edir, { recursive: true }); for (const f of readdirSync(edir)) unlinkSync(join(edir, f));
  for (const P of PROGRAMS) writeFileSync(join(edir, `${P.id}.html`), `<!-- Generated by build.mjs from the doc of programs-*.mjs - do not edit by hand. -->\n${explainOf(P)}`);
  const chapters = [...new Set(PROGRAMS.map((p) => p.chapter))];
  writeFileSync(join(dir, 'views', 'catalog.js'), `// Generated by build.mjs - one entry per program (chapters become the sidebar groups).\nwindow.CATALOG = ${JSON.stringify(chapters.map((c) => ({ chapter: c, items: PROGRAMS.filter((p) => p.chapter === c).map((p) => ({ id: p.id, name: p.name, what: p.what })) })), null, 1)};\n`);
  console.log(`built ${PROGRAMS.length} program(s)`);
}
