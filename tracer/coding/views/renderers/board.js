// The board of the coding programs (drawn by the "program" renderer above the memory): the data the
// algorithm works on, large, with named pointers under the cells, windows and ranges boxed, and every
// cell coloured by its role. Pieces come from t.show(id, piece) in the program's JavaScript twin:
//   array     values, ptrs { name: index }, marks { index: state }, ranges [{ from, to, state, label }], cw, index
//   grid      values (rows), marks { "r,c": state }, ptrs { name: [r, c] }, rows / cols (headers), box [r0, c0, r1, c1]
//   list      nodes [{ id, v, next }], ptrs { name: id }, marks { id: state }   (a node's next is an id)
//   stack     values (bottom first), marks { index: state }
//   tree      nodes { id: { v, kids: [ids], end, note } }, root, binary, wide (boxes sized to the text), dx, marks, emarks, ptrs
//   graph     nodes [{ id, x, y }] (0..100), edges [{ a, b, w }], directed, marks, emarks { "a-b": state }, side { id: text }
//   map       entries [[key, value]], marks { key: state }
//   intervals items [[start, end]], marks { index: state }, lo, hi
// States: cur (looked at now), win (in the window), done, found, visited, sel, skip, bad, swap.
// A piece with beside: true sits to the right of the previous one. Pointers slide from step to step.
(function () {
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const CW = 46, CH = 42, GAP = 4, PT = 20;          // array cell, pointer row
  const PCOL = ['--c-frontier', '--c-swap', '--c-selected', '--c-compare', '--c-visited'];
  const show = (v) => (v === null || v === undefined ? '' : v === true ? 'T' : v === false ? 'F' : v);
  const txt = (x, y, t, cls = '') => `<text x="${x}" y="${y}" class="${cls}">${esc(t)}</text>`;
  const pcol = (k) => `var(${PCOL[k % PCOL.length]})`;
  // pointers grouped by position, stacked under (or over) it
  function pointers(ptrs, at, y0, down, prefix) {
    const by = new Map(); Object.entries(ptrs || {}).forEach(([name, pos], k) => { if (pos === null || pos === undefined) return; const p = at(pos); if (!p) return; const key = `${Math.round(p[0])}`; if (!by.has(key)) by.set(key, []); by.get(key).push([name, k, p]); });
    let o = '', h = 0;
    for (const list of by.values()) list.forEach(([name, k, [x]], j) => {
      const y = down ? y0 + 4 + j * PT : y0 - 4 - j * PT, w = Math.max(22, name.length * 7.4 + 10);
      o += `<g class="bptr" data-k="${prefix}:${esc(name)}" style="transform:translate(${x}px,${y}px);color:${pcol(k)}">${j === 0 ? `<path d="M0 ${down ? 0 : 0}l-5 ${down ? 7 : -7}h10z"/>` : ''}<rect x="${-w / 2}" y="${down ? 7 : -7 - 15}" width="${w}" height="15" rx="4"/>${txt(0, down ? 18.5 : -10.5, name)}</g>`;
      h = Math.max(h, 7 + 15 + j * PT);
    });
    return { o, h };
  }

  function array(P, prev) {
    const cw = P.cw || CW;
    const n = P.values.length, W = Math.max(n * (cw + GAP) - GAP, 40), hasR = (P.ranges || []).some((r) => r.label);
    const top = 18 + (hasR ? 16 : 0), x = (i) => i * (cw + GAP), old = prev && prev.kind === 'array' ? prev.values : null;
    let o = '';
    for (const r of P.ranges || []) if (r.to >= r.from) o += `<g class="brange s-${r.state || 'win'}" data-k="${P.id}:range:${esc(r.label || '')}"><rect x="${x(r.from) - 3}" y="${top - 3}" width="${x(r.to) - x(r.from) + cw + 6}" height="${CH + 6}" rx="7"/>${r.label ? txt(x(r.from) - 1, top - 7, r.label, 'brl') : ''}</g>`;
    P.values.forEach((v, i) => {
      const st = (P.marks || {})[i], ch = old && String(old[i]) !== String(v);
      o += `<g class="bcell${st ? ` s-${st}` : ''}${ch ? ' chg' : ''}"><rect x="${x(i)}" y="${top}" width="${cw}" height="${CH}" rx="5"/>${txt(x(i) + cw / 2, top + CH / 2 + 5, show(v), 'bv')}${P.noindex ? '' : txt(x(i) + cw / 2, top + CH + 13, (P.index || [])[i] ?? i, 'bi')}</g>`;
    });
    if (!n) o += txt(20, top + CH / 2 + 5, 'empty', 'bempty');
    const pr = pointers(P.ptrs, (i) => (i >= -1 && i <= n ? [x(i) + cw / 2] : null), top + CH + (P.noindex ? 2 : 16), true, P.id);
    return { w: W, h: top + CH + (P.noindex ? 2 : 16) + pr.h + 4, o: o + pr.o };
  }

  function grid(P, prev) {
    const R = P.values.length, C = R ? P.values[0].length : 0, cw = P.cw || 40, ch = 34, hx = P.rows ? Math.max(36, ...P.rows.map((r) => String(r).length * 7.2 + 14)) : 0, hy = P.cols ? 18 : 0, top = 18 + hy;
    const old = prev && prev.kind === 'grid' ? prev.values : null; let o = '';
    if (P.box && P.box[0] <= P.box[2] && P.box[1] <= P.box[3]) { const [r0, c0, r1, c1] = P.box; o += `<g class="brange s-${P.boxState || 'win'}"><rect x="${hx + c0 * cw - 2}" y="${top + r0 * ch - 2}" width="${(c1 - c0 + 1) * cw + 4}" height="${(r1 - r0 + 1) * ch + 4}" rx="7"/></g>`; }
    if (P.cols) P.cols.forEach((c, j) => { o += txt(hx + j * cw + cw / 2, top - 6, c, 'bi'); });
    P.values.forEach((row, i) => {
      if (P.rows) o += txt(hx - 8, top + i * ch + ch / 2 + 4, P.rows[i], 'bi te');
      row.forEach((v, j) => {
        const st = (P.marks || {})[`${i},${j}`], chg = old && old[i] && String(old[i][j]) !== String(v);
        o += `<g class="bcell${st ? ` s-${st}` : ''}${chg ? ' chg' : ''}"><rect x="${hx + j * cw + 1}" y="${top + i * ch + 1}" width="${cw - 2}" height="${ch - 2}" rx="4"/>${txt(hx + j * cw + cw / 2, top + i * ch + ch / 2 + 5, show(v), 'bv')}</g>`;
      });
    });
    Object.entries(P.ptrs || {}).forEach(([name, rc], k) => { if (!rc) return; const [i, j] = rc;
      o += `<g class="bgptr" data-k="${P.id}:${esc(name)}" style="transform:translate(${hx + j * cw}px,${top + i * ch}px);color:${pcol(k)}"><rect x="0" y="0" width="${cw}" height="${ch}" rx="5"/></g>`; });
    return { w: hx + C * cw, h: top + R * ch + 6, o };
  }

  function list(P) {
    const NW = 62, NH = 36, SP = 92, top = 44, pos = new Map(P.nodes.map((n, i) => [n.id, i])), x = (i) => i * SP;
    let o = '', up = 0;
    P.nodes.forEach((n, i) => {
      const st = (P.marks || {})[n.id];
      o += `<g class="bnode${st ? ` s-${st}` : ''}"><rect x="${x(i)}" y="${top}" width="${NW}" height="${NH}" rx="6"/><line x1="${x(i) + 42}" y1="${top}" x2="${x(i) + 42}" y2="${top + NH}"/>${txt(x(i) + 21, top + NH / 2 + 5, show(n.v), 'bv')}${n.next === null || n.next === undefined ? txt(x(i) + 52, top + NH / 2 + 4, '∅', 'bnull') : ''}</g>`;
      if (n.next === null || n.next === undefined) return;
      const j = pos.get(n.next); if (j === undefined) return;
      if (j === i + 1) o += `<path class="bedge" d="M${x(i) + 52} ${top + NH / 2}H${x(j) - 2}" marker-end="url(#bah)"/>`;
      else if (j === i - 1) o += `<path class="bedge back" d="M${x(i) + 8} ${top + NH - 6}C${x(i) - 8} ${top + NH + 16} ${x(j) + NW} ${top + NH + 16} ${x(j) + NW - 4} ${top + NH + 1}" marker-end="url(#bah)"/>`;
      else { const lift = 18 + 8 * Math.min(4, Math.abs(j - i)); up = Math.max(up, lift); o += `<path class="bedge arc" d="M${x(i) + 52} ${top}C${x(i) + 52} ${top - lift} ${x(j) + NW / 2} ${top - lift} ${x(j) + NW / 2} ${top - 2}" marker-end="url(#bah)"/>`; }
    });
    const pr = pointers(P.ptrs, (id) => (pos.has(id) ? [x(pos.get(id)) + 21] : null), top + NH + 18, true, P.id);
    return { w: Math.max(P.nodes.length * SP - SP + NW, 60), h: top + NH + 18 + pr.h + 4, o: o + pr.o };
  }

  function stack(P) {
    const n = P.values.length, w = 76, ch = 30, top = 20, H = Math.max(n, P.min || 4) * ch;
    let o = `<path class="bwell" d="M0 ${top}V${top + H + 3}H${w}V${top}"/>`;
    P.values.forEach((v, i) => { const st = (P.marks || {})[i], y = top + H - (i + 1) * ch;
      o += `<g class="bcell${st ? ` s-${st}` : ''}"><rect x="4" y="${y + 1}" width="${w - 8}" height="${ch - 3}" rx="4"/>${txt(w / 2, y + ch / 2 + 4, show(v), 'bv')}</g>`; });
    if (n) o += txt(w + 6, top + H - n * ch + ch / 2 + 4, '← top', 'btop');
    else o += txt(w / 2, top + H - 8, 'empty', 'bempty');
    return { w: w + 46, h: top + H + 8, o };
  }

  function tree(P) {
    const N = P.nodes, pos = {}, R = 17, DX = P.dx || 44, DY = 58; let slot = 0, depth = 0;
    const kids = (id) => (N[id].kids || []);
    function place(id, d) {
      if (id === null || id === undefined || !N[id]) return; depth = Math.max(depth, d);
      if (P.binary) { const [l, r] = kids(id); place(l, d + 1); pos[id] = [slot++, d]; place(r, d + 1); return; }
      const ks = kids(id).filter((k) => k !== null && N[k]);
      if (!ks.length) { pos[id] = [slot++, d]; return; }
      ks.forEach((k) => place(k, d + 1)); pos[id] = [(pos[ks[0]][0] + pos[ks[ks.length - 1]][0]) / 2, d];
    }
    place(P.root, 0);
    const NW = (id) => (P.wide ? Math.max(36, String(show(N[id].v)).length * 8.6 + 14) : 2 * R), pad = P.wide ? Math.max(...Object.keys(pos).map(NW)) / 2 : R;
    const X = (id) => pos[id][0] * DX + pad + 2, Y = (id) => 24 + pos[id][1] * DY + R;
    let e = '', o = '';
    for (const id in pos) for (const k of kids(id)) if (k !== null && pos[k] !== undefined) e += `<line class="bedge t${(P.emarks || {})[`${id}-${k}`] ? ` s-${P.emarks[`${id}-${k}`]}` : ''}" x1="${X(id)}" y1="${Y(id)}" x2="${X(k)}" y2="${Y(k)}"/>`;
    for (const id in pos) { const st = (P.marks || {})[id], nd = N[id];
      o += `<g class="bnode round${st ? ` s-${st}` : ''}${nd.end ? ' end' : ''}">${P.wide ? `<rect x="${X(id) - NW(id) / 2}" y="${Y(id) - R}" width="${NW(id)}" height="${2 * R}" rx="8"/>` : `<circle cx="${X(id)}" cy="${Y(id)}" r="${R}"/>`}${nd.end ? `<circle class="ring" cx="${X(id)}" cy="${Y(id)}" r="${R - 4}"/>` : ''}${txt(X(id), Y(id) + 5, show(nd.v), 'bv')}${nd.note !== undefined ? txt(X(id), Y(id) + R + 13, nd.note, 'bside') : ''}</g>`; }
    Object.entries(P.ptrs || {}).forEach(([name, id], k) => { if (pos[id] === undefined) return; const w = Math.max(22, name.length * 7.4 + 10);
      o += `<g class="bptr" data-k="${P.id}:${esc(name)}" style="transform:translate(${X(id) + NW(id) / 2 + 4 + w / 2}px,${Y(id) - R - 2 - k * 0}px);color:${pcol(k)}"><rect x="${-w / 2}" y="-7" width="${w}" height="15" rx="4"/>${txt(0, 4.5, name)}</g>`; });
    const w = Math.max(slot, 1) * DX - DX + 2 * pad + 4 + 60;
    return { w, h: 24 + depth * DY + 2 * R + 20, o: e + o, empty: !slot };
  }

  function graph(P) {
    const S = P.scale || 3.2, R = 18, X = (n) => n.x * S + R + 2, Y = (n) => n.y * S + R + 22, by = Object.fromEntries(P.nodes.map((n) => [n.id, n]));
    let e = '', o = '';
    for (const ed of P.edges) { const a = by[ed.a], b = by[ed.b], st = (P.emarks || {})[`${ed.a}-${ed.b}`] || (!P.directed && (P.emarks || {})[`${ed.b}-${ed.a}`]);
      const dx = X(b) - X(a), dy = Y(b) - Y(a), L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
      e += `<line class="bedge g${st ? ` s-${st}` : ''}" x1="${X(a) + ux * R}" y1="${Y(a) + uy * R}" x2="${X(b) - ux * (R + 2)}" y2="${Y(b) - uy * (R + 2)}"${P.directed ? ' marker-end="url(#bah)"' : ''}/>`;
      if (ed.w !== undefined) e += txt((X(a) + X(b)) / 2 - uy * 9, (Y(a) + Y(b)) / 2 + ux * 9 + 4, ed.w, 'bw'); }
    for (const n of P.nodes) { const st = (P.marks || {})[n.id];
      o += `<g class="bnode round${st ? ` s-${st}` : ''}"><circle cx="${X(n)}" cy="${Y(n)}" r="${R}"/>${txt(X(n), Y(n) + 5, n.label ?? n.id, 'bv')}${(P.side || {})[n.id] !== undefined ? txt(X(n), Y(n) + R + 14, P.side[n.id], 'bside') : ''}</g>`; }
    const mx = Math.max(...P.nodes.map(X)), my = Math.max(...P.nodes.map(Y));
    return { w: mx + R + 30, h: my + R + 24, o: e + o };
  }

  function map(P) {
    const rows = P.entries, kw = Math.max(48, ...rows.map(([k]) => String(show(k)).length * 8 + 18)), vw = Math.max(48, ...rows.map(([, v]) => String(show(v)).length * 8 + 18)), rh = 28, top = 18;
    let o = txt(kw / 2, top + 11, P.k || 'key', 'bi') + txt(kw + 22 + vw / 2, top + 11, P.v || 'value', 'bi');
    rows.forEach(([k, v], i) => { const st = (P.marks || {})[k], y = top + 18 + i * rh;
      o += `<g class="bcell${st ? ` s-${st}` : ''}"><rect x="0" y="${y}" width="${kw}" height="${rh - 4}" rx="4"/>${txt(kw / 2, y + 16, show(k), 'bv')}<rect x="${kw + 22}" y="${y}" width="${vw}" height="${rh - 4}" rx="4"/>${txt(kw + 22 + vw / 2, y + 16, show(v), 'bv')}</g><path class="bedge" d="M${kw + 3} ${y + 12}H${kw + 19}" marker-end="url(#bah)"/>`; });
    if (!rows.length) o += txt(kw / 2, top + 34, 'empty', 'bempty');
    return { w: kw + 22 + vw, h: top + 18 + Math.max(1, rows.length) * rh + 4, o };
  }

  function intervals(P) {
    const lo = P.lo ?? Math.min(...P.items.map((x) => x[0])), hi = P.hi ?? Math.max(...P.items.map((x) => x[1])), U = P.unit || 26, top = 20, rh = 22, X = (v) => (v - lo) * U + 10;
    let o = '';
    P.items.forEach(([a, b], i) => { const st = (P.marks || {})[i], y = top + i * rh;
      o += `<g class="bbar${st ? ` s-${st}` : ''}"><rect x="${X(a)}" y="${y}" width="${Math.max(4, X(b) - X(a))}" height="${rh - 6}" rx="4"/>${txt((X(a) + X(b)) / 2, y + 12, `[${a}, ${b}]`, 'bbl')}</g>`; });
    const ay = top + P.items.length * rh + 4; o += `<line class="baxis" x1="${X(lo)}" y1="${ay}" x2="${X(hi)}" y2="${ay}"/>`;
    for (let v = lo; v <= hi; v++) o += `<line class="baxis" x1="${X(v)}" y1="${ay}" x2="${X(v)}" y2="${ay + 4}"/>${(v - lo) % (P.tick || 1) ? '' : txt(X(v), ay + 15, v, 'bi')}`;
    return { w: X(hi) + 10, h: ay + 20, o };
  }

  const KIND = { array, grid, list, stack, tree, graph, map, intervals };
  function draw(board, prevBoard) {
    let y = 0, W = 0, row = null, o = '';
    const rows = [];
    for (const [id, P0] of Object.entries(board)) { const P = { ...P0, id }, f = KIND[P.kind]; if (!f) continue;
      const r = f(P, (prevBoard || {})[id]); r.label = P.label ?? id; r.note = P.note;
      if (P.beside && row && row.reduce((w, q) => w + q.w + 40, 0) + r.w <= 760) row.push(r); else rows.push(row = [r]); }
    for (const rw of rows) {
      let x = 0, h = 0;
      for (const r of rw) { const lw = String(r.label).length * 8.2 + 8; r.w = Math.max(r.w, lw + (r.note ? String(r.note).length * 7.4 + 8 : 0));
        o += `<g transform="translate(${x},${y})">${txt(0, 11, r.label, 'blabel')}${r.note ? txt(lw, 11, r.note, 'bnote') : ''}${r.o}</g>`; x += r.w + 40; h = Math.max(h, r.h); }
      W = Math.max(W, x - 40); y += h + 14;
    }
    return `<svg class="bsvg" viewBox="-14 -4 ${W + 28} ${y + 4}" width="${W + 28}"><defs><marker id="bah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z"/></marker></defs>${o}</svg>`;
  }

  window.CODEBOARD = {
    // draws the board into box; pointers that existed before slide to their new place
    render(box, board, prevBoard) {
      const old = new Map([...box.querySelectorAll('[data-k]')].map((g) => [g.dataset.k, g.style.transform]));
      box.innerHTML = draw(board, prevBoard);
      for (const g of box.querySelectorAll('[data-k]')) { const t0 = old.get(g.dataset.k), t1 = g.style.transform; if (!t0 || t0 === t1) continue;
        g.style.transition = 'none'; g.style.transform = t0; g.getBoundingClientRect(); g.style.transition = ''; g.style.transform = t1; }
    },
  };
})();
