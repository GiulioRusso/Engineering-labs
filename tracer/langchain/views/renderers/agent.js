// Renderer: agent
//
// A LangChain program as a debugger would show it, plus where the data is going:
//  - the stage: the actors (your code, the model, tools, graph nodes, sub-agents, a store, a human) with
//    their fixed links in grey, and the hop made at this step as a bright arrow labelled with what travels;
//  - the conversation: the list of messages the model will receive, one chip per message;
//  - the condition just tested, what the program printed, and the call stack with every variable as an
//    expandable object tree (Python repr; yellow = changed at this step; click a row to open or close it).
// Values: an object is { $: 'Class', ...fields }, a dict a plain object, a list an array. Steps refer to
// values by index into trace.pool.
(function () {
  window.RENDERERS = window.RENDERERS || {};
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const SVGNS = 'http://www.w3.org/2000/svg';
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
  const scalar = (v) => {
    if (v === null || v === undefined) return '<i class="pnull">None</i>';
    if (typeof v === 'boolean') return `<b class="pbool ${v}">${v ? 'True' : 'False'}</b>`;
    if (typeof v === 'string') return `<span class="ag-s">'${esc(cut(v, 110))}'</span>`;
    return `<span class="ag-n">${esc(v)}</span>`;
  };
  const typeName = (v) => (Array.isArray(v) ? 'list' : isObj(v) ? v.$ || 'dict' : v === null ? 'NoneType' : typeof v === 'string' ? 'str' : typeof v === 'boolean' ? 'bool' : Number.isInteger(v) ? 'int' : 'float');
  function preview(v) {
    if (Array.isArray(v)) return v.length ? esc(cut(`[${v.map((x) => (isObj(x) && x.$ ? x.$ : isObj(x) || Array.isArray(x) ? '…' : typeof x === 'string' ? `'${cut(x, 18)}'` : String(x))).join(', ')}]`, 80)) : '[]';
    const keys = Object.keys(v).filter((k) => k !== '$');
    if (!v.$) return `{${keys.slice(0, 3).map((k) => `'${esc(k)}'`).join(', ')}${keys.length > 3 ? ', …' : ''}}`;
    const parts = keys.slice(0, 2).map((k) => `${esc(k)}=${isObj(v[k]) ? '{…}' : Array.isArray(v[k]) ? `[${v[k].length}]` : scalar(v[k])}`);
    return `(${parts.join(', ')}${keys.length > 2 ? ', …' : ''})`;
  }
  const KIND = { HumanMessage: 'human', AIMessage: 'ai', AIMessageChunk: 'ai', ToolMessage: 'tool', SystemMessage: 'system', user: 'human', assistant: 'ai', tool: 'tool', system: 'system' };
  const LABEL = { human: 'Human', ai: 'AI', tool: 'Tool', system: 'System' };
  const textOf = (m) => (typeof m.content === 'string' ? m.content : Array.isArray(m.content) ? m.content.map((b) => b.text || '').join('') : '');
  const isMsg = (m) => isObj(m) && (KIND[m.$] || KIND[m.role]);

  window.RENDERERS.agent = function createAgentRenderer() {
    let root, svg, gHop, actors = {}, links = [], open = new Map(), pool = [];
    const R = (i) => pool[i];
    function node(name, v, pv, path, depth, isNew) {
      const ch = isNew || !same(v, pv), cls = ch ? ' changed' : '';
      if (!isObj(v) && !Array.isArray(v)) return `<div class="ag-row${cls}" style="--d:${depth}"><span class="pn">${esc(name)}</span><span class="pt">${typeName(v)}</span><span class="pval">${scalar(v)}</span></div>`;
      const want = open.has(path) ? open.get(path) : ch && (depth === 0 || (depth === 1 && !isNew));
      const entries = Array.isArray(v) ? v.map((x, i) => [`[${i}]`, x, pv?.[i], pv && i >= pv.length]) : Object.entries(v).filter(([k]) => k !== '$').map(([k, x]) => [k, x, pv?.[k], false]);
      const kids = want ? entries.map(([k, x, px, n]) => node(k, x, px, `${path}/${k}`, depth + 1, isNew || n)).join('') || `<div class="ag-row" style="--d:${depth + 1}"><span class="pnull">empty</span></div>` : '';
      return `<div class="ag-node${cls}${want ? ' open' : ''}"><div class="ag-row ag-head" data-p="${esc(path)}" style="--d:${depth}"><span class="pn"><i class="ag-tw">${want ? '▾' : '▸'}</i>${esc(name)}</span><span class="pt">${esc(typeName(v))}</span><span class="pval ag-pre">${preview(v)}</span></div>${kids}</div>`;
    }
    const el = (tag, a, p) => { const n = document.createElementNS(SVGNS, tag); for (const k in a) n.setAttribute(k, a[k]); if (p) p.appendChild(n); return n; };
    // where the segment from the centre of box b towards (tx, ty) leaves the box
    function exit(b, tx, ty) {
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2, dx = tx - cx, dy = ty - cy;
      const s = Math.min(Math.abs(dx) > 1e-9 ? b.w / 2 / Math.abs(dx) : Infinity, Math.abs(dy) > 1e-9 ? b.h / 2 / Math.abs(dy) : Infinity);
      return [cx + dx * s, cy + dy * s];
    }
    // path from a to b: straight (shifted sideways by off) or bent through a control point
    function geom(a, b, off, bend) {
      const ac = [a.x + a.w / 2, a.y + a.h / 2], bc = [b.x + b.w / 2, b.y + b.h / 2], L = Math.hypot(bc[0] - ac[0], bc[1] - ac[1]) || 1, nx = -(bc[1] - ac[1]) / L, ny = (bc[0] - ac[0]) / L;
      if (bend) {
        const c = [(ac[0] + bc[0]) / 2 + nx * bend, (ac[1] + bc[1]) / 2 + ny * bend], p1 = exit(a, ...c), p2 = exit(b, ...c);
        return { v: Math.abs(p2[1] - p1[1]) > Math.abs(p2[0] - p1[0]), d: `M${p1[0]} ${p1[1]} Q${c[0]} ${c[1]} ${p2[0]} ${p2[1]}`, mx: 0.25 * p1[0] + 0.5 * c[0] + 0.25 * p2[0], my: 0.25 * p1[1] + 0.5 * c[1] + 0.25 * p2[1] };
      }
      const p1 = exit(a, bc[0] + nx * off, bc[1] + ny * off), p2 = exit(b, ac[0] + nx * off, ac[1] + ny * off);
      const x1 = p1[0] + nx * off, y1 = p1[1] + ny * off, x2 = p2[0] + nx * off, y2 = p2[1] + ny * off;
      return { v: Math.abs(y2 - y1) > Math.abs(x2 - x1), d: `M${x1} ${y1} L${x2} ${y2}`, mx: (x1 + x2) / 2, my: (y1 + y2) / 2 };
    }

    function mount(container, trace) {
      pool = trace.pool || []; open = new Map(); actors = {};
      const S = trace.stage, A = S.actors;
      const W = Math.max(...A.map((a) => a.x + a.w)) + 10, H = Math.max(...A.map((a) => a.y + a.h)) + (S.caption ? 22 : 10);
      container.innerHTML = `<div class="prog ag"><svg class="ag-flow" viewBox="0 0 ${W} ${H}" style="width:${Math.round(W * 1.15)}px;max-width:100%"></svg><div class="ag-hoptxt"></div><div class="ag-conv"><h4></h4><div class="ag-chips"></div></div><div class="pcond"></div><div class="pout"><h4>Output</h4><pre></pre></div><div class="pmem"></div></div>`;
      root = container.firstChild; svg = root.querySelector('svg');
      const defs = el('defs', {}, svg);
      for (const [id, c] of [['ag-arr', 'var(--accent)'], ['ag-dim', 'var(--ink-dim)']]) { const m = el('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6.5, markerHeight: 6.5, orient: 'auto-start-reverse' }, defs); el('path', { d: 'M0 0L10 5L0 10z', fill: c }, m); }
      const gL = el('g', {}, svg), gA = el('g', {}, svg);
      for (const a of A) {
        const g = el('g', { class: `ag-actor k-${a.kind}` }, gA); el('rect', { x: a.x, y: a.y, width: a.w, height: a.h, rx: a.kind === 'term' ? a.h / 2 : 8 }, g);
        el('text', { x: a.x + a.w / 2, y: a.y + a.h / 2 + (a.sub ? -3 : 4.5) }, g).textContent = a.title;
        if (a.sub) el('text', { x: a.x + a.w / 2, y: a.y + a.h / 2 + 13, class: 'ag-sub' }, g).textContent = a.sub;
        actors[a.id] = { ...a, g };
      }
      links = S.links || [];
      for (const l of links) {
        const a = actors[l.from], b = actors[l.to]; if (!a || !b) continue;
        const G = geom(a, b, 0, l.bend); el('path', { d: G.d, class: `ag-link${l.dashed ? ' dashed' : ''}`, 'marker-end': 'url(#ag-dim)' }, gL);
        if (l.label) el('text', { x: G.mx, y: G.my - 4, class: 'ag-sub ag-ll' }, gL).textContent = l.label;
      }
      if (S.caption) el('text', { x: W - 10, y: H - 6, class: 'ag-sub ag-cap' }, svg).textContent = S.caption;
      gHop = el('g', {}, svg);
      root.querySelector('.pmem').addEventListener('click', (e) => { const r = e.target.closest('.ag-head'); if (!r) return; open.set(r.dataset.p, !r.parentElement.classList.contains('open')); root._redraw(); });
    }

    const varsOf = (fr) => Object.fromEntries(Object.entries(fr.vars).map(([k, i]) => [k, R(i)]));
    function render(step, prev) {
      root._redraw = () => render(step, prev);
      for (const a of Object.values(actors)) a.g.classList.remove('on');
      gHop.innerHTML = ''; const hop = root.querySelector('.ag-hoptxt');
      const f = step.flow, lit = [...(step.at || [])];
      if (f && actors[f.from] && actors[f.to]) {
        lit.push(f.from, f.to);
        const l = links.find((x) => x.from === f.from && x.to === f.to && x.bend), two = links.some((x) => x.from === f.to && x.to === f.from && !x.bend);
        const G = l ? geom(actors[f.from], actors[f.to], 0, l.bend) : geom(actors[f.from], actors[f.to], two || !links.some((x) => x.from === f.from && x.to === f.to) ? 7 : 0, 0);
        el('path', { d: G.d, class: 'ag-hop', 'marker-end': 'url(#ag-arr)' }, gHop);
        hop.innerHTML = `<b>${esc(actors[f.from].title)}</b> <i>→</i> <b>${esc(actors[f.to].title)}</b>${f.label ? ` <span>${esc(f.label)}</span>` : ''}`;
      } else hop.innerHTML = '&nbsp;';
      if (!lit.length && actors.code) lit.push('code');
      for (const id of lit) actors[id]?.g.classList.add('on');
      // the conversation: an explicit list, else the `messages` global
      const glob = varsOf(step.frames[0]), pglob = prev ? varsOf(prev.frames[0]) : {};
      const items = step.conv ? R(step.conv.items) : Array.isArray(glob.messages) && glob.messages.every(isMsg) ? glob.messages : null;
      const pitems = prev?.conv ? R(prev.conv.items) : Array.isArray(pglob.messages) ? pglob.messages : [];
      const conv = root.querySelector('.ag-conv'); conv.style.display = items ? '' : 'none';
      if (items) {
        conv.querySelector('h4').textContent = step.conv?.title || 'Conversation · what the model receives';
        conv.querySelector('.ag-chips').innerHTML = items.length ? items.map((m, i) => {
          const k = KIND[m.$] || KIND[m.role] || 'other', txt = textOf(m);
          const calls = (m.tool_calls || []).map((c) => `<code>${esc(c.name)}(${esc(Object.values(c.args).map((v) => (typeof v === 'string' ? `"${cut(v, 24)}"` : cut(JSON.stringify(v), 24))).join(', '))})</code>`).join(' ');
          const isNew = prev && (i >= pitems.length || !same(m, pitems[i]));
          return `<div class="ag-chip ${k}${isNew ? ' new' : ''}"><b>${LABEL[k] || esc(m.$ || m.role)}</b>${m.name && k === 'tool' ? `<i>${esc(m.name)}</i>` : m.name && k === 'ai' ? `<i>${esc(m.name)}</i>` : ''}${txt ? ` ${esc(cut(txt, 140))}` : ''}${calls ? ` → ${calls}` : ''}</div>`;
        }).join('') : '<i class="pnull">no messages yet</i>';
      }
      const c = step.cond, pc = root.querySelector('.pcond');
      pc.className = `pcond${c ? ` on ${c.value}` : ''}`; pc.innerHTML = c ? `<span class="pc-label">condition</span><code>${esc(c.text)}</code><b class="pbool ${c.value}">${c.value ? 'True' : 'False'}</b>` : '';
      const out = step.out || [], nb = prev ? (prev.out || []).length : 0;
      root.querySelector('.pout pre').innerHTML = out.length ? out.map((l, i) => `<div class="${i >= nb ? 'new' : ''}">${esc(l) || ' '}</div>`).join('') : '<i class="pnull">nothing printed yet</i>';
      // call stack, the current frame on top
      const pframes = prev?.frames || [], topI = step.frames.length - 1;
      const frames = step.frames.map((fr, i) => {
        const pv = pframes[i] && pframes[i].fn === fr.fn ? varsOf(pframes[i]) : {}, vs = varsOf(fr);
        const rows = Object.entries(vs).map(([k, v]) => node(k, v, pv[k], `${i}:${fr.fn}/${k}`, 0, !(k in pv))).join('');
        return `<div class="pframe${i === topI ? ' top' : ''}"><div class="ph">${esc(fr.fn === 'module' ? 'module (globals)' : fr.fn)}</div>${rows || '<div class="pempty">no variables yet</div>'}</div>`;
      }).reverse().join('');
      root.querySelector('.pmem').innerHTML = `<div class="pstack"><h4>Call stack · variables</h4>${frames}</div>`;
    }
    return { mount, render };
  };
})();
