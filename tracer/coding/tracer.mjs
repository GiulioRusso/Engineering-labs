// A tiny tracer for the coding programs: each program's logic is written once in JavaScript and records
// steps against logical line ids; every language's source marks the same ids with "@@N" at the line end.
// A field that differs between languages (a note, a printed line, a type) is an object { python, cpp,
// javascript, java } or { '*': default, <lang>: override }.
export const LANGS = ['python', 'cpp', 'javascript', 'java'];
export const L = (python, cpp, javascript, java) => ({ python, cpp, javascript, java });

const key = (n) => (typeof n === 'string' ? n : `@${JSON.stringify(n)}`);
// joins two printed pieces, either of which may differ by language
const cat = (a, b) => { const o = (v) => v && typeof v === 'object', ks = new Set([...(o(a) ? Object.keys(a) : []), ...(o(b) ? Object.keys(b) : [])]);
  if (!ks.size) return a + b; const at = (v, k) => (o(v) ? (k in v ? v[k] : v['*']) : v); return Object.fromEntries([...ks].map((k) => [k, at(a, k) + at(b, k)])); };
const clone = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));

export function tracer(args) {
  const frames = [{ fn: L('global', 'main()', 'global', 'main()'), vars: {} }], heap = {}, out = [], steps = [], board = {};
  let cond = null, focus = null, changed = new Set(), fresh = 0, open = false;
  const top = () => frames[frames.length - 1];
  const t = {
    args,
    // a variable in the current frame; type overrides the type inferred from the value
    // name may differ by language (self / this): a map becomes the key "@{json}"
    set(name, v, type) { const k = key(name); top().vars[k] = { v: clone(v), ...(type ? { type } : {}) }; changed.add(k); return v; },
    // a module-level variable (global / static), changed from inside a function
    global(name, v, type) { const k = key(name); frames[0].vars[k] = { v: clone(v), ...(type ? { type } : {}) }; changed.add(k); return v; },
    // a value that differs by language ({ '*': 6, python: 5 }); null = the variable does not exist there
    setL(name, map, type) { const k = key(name); top().vars[k] = { v: clone(map), perLang: true, ...(type ? { type } : {}) }; changed.add(k); },
    // an object or list on the heap, reached through references { ref: id }
    obj(id, cls, value) { heap[id] = { cls, value: clone(value) }; changed.add(`#${id}`); return { ref: id }; },
    field(id, key, v) { if (Array.isArray(heap[id].value)) heap[id].value[key] = clone(v); else heap[id].value[key] = clone(v); changed.add(`#${id}.${key}`); },
    push(id, v) { heap[id].value.push(clone(v)); changed.add(`#${id}`); },
    cond(text, value) { cond = { text, value: !!value }; return !!value; },
    focus(name, index) { focus = { name, index }; },
    // print ends the line; write leaves it open, like print(x, end=" ") / std::cout << x without "\n"
    print(text) { if (open) out[out.length - 1] = cat(out[out.length - 1], text); else out.push(text); open = false; fresh = out.length; },
    write(text) { if (open) out[out.length - 1] = cat(out[out.length - 1], text); else out.push(text); open = true; fresh = out.length; },
    // the board: a piece of data drawn large (see views/renderers/board.js); fields given replace the old ones
    show(id, piece) { board[id] = { ...(board[id] || {}), ...clone(piece) }; },
    hide(id) { delete board[id]; },
    call(fn) { frames.push({ fn, vars: {} }); },
    ret() { frames.pop(); },
    step(line, note) {
      steps.push({ line, function: null, frames: clone(frames), heap: clone(heap), out: clone(out), board: clone(board), fresh, cond, focus, changed: [...changed], note });
      cond = null; focus = null; changed = new Set(); fresh = 0;
    },
    steps,
  };
  return t;
}

// "@@N" markers → { lines, map: { N: row } }
export function parseSource(text) {
  const lines = [], map = {};
  text.replace(/^\n/, '').replace(/\s+$/, '').split('\n').forEach((raw, row) => {
    const m = raw.match(/\s*@@(\d+)\s*$/);
    if (m) { map[m[1]] = row; lines.push(raw.slice(0, m.index)); } else lines.push(raw);
  });
  return { lines, map };
}

// The header of a counting loop, "for name in range(start, end)" / "for (name = start; name < end; name++)":
// sets the counter (Python keeps the last value when the range runs out; it never exists if the loop never ran),
// records the test and returns whether the body runs. endText is how the end is written (n, len(nums), …).
export function forRange(t, name, i, start, end, endText = String(end)) {
  const go = i < end, test = `${name} < ${endText}  →  ${i} < ${end}`;
  t.setL(name, go ? { '*': i } : { '*': i, python: i > start ? end - 1 : null });
  t.cond(go ? test : L('range finished', test, test, test), go);
  return go;
}
// "2, 7, 11" → [2, 7, 11]
export const nums = (s) => s.split(',').map((x) => Number(x.trim()));
// a list printed on one line, separated by spaces, in C++ and Java (Python and JavaScript use join)
export const JOIN_CPP = (v) => `for (size_t p = 0; p < ${v}.size(); p++) std::cout << (p ? " " : "") << ${v}[p];`;
export const JOIN_JAVA = (v, get = (x) => `${v}[${x}]`, len = `${v}.length`) => `StringBuilder sb = new StringBuilder();\n        for (int p = 0; p < ${len}; p++) sb.append(p > 0 ? " " : "").append(${get('p')});`;
