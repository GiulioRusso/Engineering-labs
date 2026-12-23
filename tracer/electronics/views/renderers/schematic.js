// Renderer: schematic
//
// Gate boxes, right-angle wires, pins. Wire colour and pin colour
// follow the logic level (the same convention the source notebooks used:
// red = driven high, grey = driven low). Coordinates come straight from the
// C++ (Schematic::json in cpp/sim/circuit.hpp) — never computed here.
(function () {
  const SVGNS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, parent) => {
    const n = document.createElementNS(SVGNS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };

  window.RENDERERS = window.RENDERERS || {};

  const GRID = 60;            // px per schematic unit at full size
  const GW = 1.0, GH = 0.8;   // gate box footprint, in schematic units

  // The drawn symbol of a gate, in a box w × h: body path and whether a bubble (negation) sits on the output.
  function symbol(type, w, h) {
    const base = type.replace(/^N(AND|OR)$/, '$1').replace('XNOR', 'XOR'), neg = /^(NAND|NOR|XNOR|NOT)$/.test(type), W = neg ? w - 9 : w;
    if (base === 'AND') return { neg, W, d: `M0,0 H${W - h / 2} A${h / 2},${h / 2} 0 0 1 ${W - h / 2},${h} H0 Z` };
    if (base === 'OR' || base === 'XOR') { const s = base === 'XOR' ? 7 : 0; return { neg, W, d: `M${s},0 H${W * 0.35} Q${W * 0.8},0 ${W},${h / 2} Q${W * 0.8},${h} ${W * 0.35},${h} H${s} Q${s + w * 0.2},${h / 2} ${s},0 Z`, back: s && `M0,0 Q${w * 0.2},${h / 2} 0,${h}` }; }
    if (type === 'NOT' || type === 'TRI') return { neg, W, d: `M0,0 L${W},${h / 2} L0,${h} Z`, text: 0.33 };
    return null;
  }

  window.RENDERERS.schematic = function createSchematicRenderer() {
    let svg, gWires, gGates, gPins, compact, scale;

    const circuitOf = (step, opts) =>
      opts && opts.source ? (step.circuits || {})[opts.source] : step.circuit;

    // Port position in schematic units, relative to a gate's centre (x, y).
    function port(gate, name) {
      const hw = GW / 2, hh = GH / 2;
      if (name === 'out') return { x: gate.x + hw, y: gate.y };
      if (name === 'a')   return { x: gate.x - hw, y: gate.y - hh * 0.5 };
      if (name === 'b')   return { x: gate.x - hw, y: gate.y + hh * 0.5 };
      return { x: gate.x, y: gate.y };
    }

    // A wire endpoint is either a pin name or "<gateId>.<port>".
    function endpoint(C, ref) {
      const dot = ref.indexOf('.');
      if (dot === -1) {
        const p = (C.pins || []).find((p) => p.name === ref);
        if (p) return { x: p.x, y: p.y };
        // a bare gate id means that gate's output
        const g = (C.gates || []).find((g) => g.id === ref);
        return g ? port(g, 'out') : null;
      }
      const gid = ref.slice(0, dot), pname = ref.slice(dot + 1);
      const g = (C.gates || []).find((g) => g.id === gid);
      return g ? port(g, pname) : null;
    }

    function mount(container, trace, opts) {
      opts = opts || {};
      compact = !!opts.compact;
      scale = compact ? GRID * 0.62 : GRID;
      container.innerHTML = '';
      svg = el('svg', {}, container);
      const defs = el('defs', {}, svg), grad = (id, c) => { const g = el('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, defs); el('stop', { offset: 0, 'stop-color': `color-mix(in srgb, ${c} 78%, white)` }, g); el('stop', { offset: 1, 'stop-color': `color-mix(in srgb, ${c} 82%, black)` }, g); };
      grad('sg-gate', 'var(--c-neutral)'); grad('sg-on', 'var(--c-selected)');
      gWires = el('g', {}, svg);
      gGates = el('g', {}, svg);
      gPins = el('g', {}, svg);
    }

    // bit is 0, 1, or -1 for high impedance (a tri-state buffer's disabled output).
    const cls = (bit) => (bit === 1 ? 'hi' : bit === 0 ? 'lo' : 'z');

    function render(step, prevStep, opts) {
      const C = circuitOf(step, opts);
      gWires.innerHTML = '';
      gGates.innerHTML = '';
      gPins.innerHTML = '';
      if (!C) return;

      const xs = [], ys = [];
      (C.gates || []).forEach((g) => { xs.push(g.x - GW / 2, g.x + GW / 2); ys.push(g.y - GH / 2, g.y + GH / 2); });
      (C.pins || []).forEach((p) => { xs.push(p.x); ys.push(p.y); });
      if (!xs.length) return;
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      // Wide enough to fit a "NAME=-1" pin label without clipping. Not scaled
      // down for compact panels: the label is the same character count either
      // way, just a smaller font, so it needs relatively more margin room.
      const pad = 1.0;
      const width = (maxX - minX + pad * 2) * scale;
      const loops = (C.wires || []).some((w) => { const a = endpoint(C, w.from), b = endpoint(C, w.to); return a && b && b.x < a.x + 0.07; });
      const padY = 0.3, height = (maxY - minY + padY * 2 + (loops ? 0.45 : 0)) * scale;
      svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
      svg.setAttribute('width', width);
      svg.setAttribute('height', height);

      const px = (x) => (x - minX + pad) * scale;
      const py = (y) => (y - minY + padY) * scale;
      const sources = [...new Set((C.wires || []).map((w) => w.from))];
      // gates a horizontal or vertical piece of wire would run through
      const hits = (xa, ya, xb, yb) => (C.gates || []).filter((g) => Math.max(xa, xb) > g.x - GW / 2 + 0.02 && Math.min(xa, xb) < g.x + GW / 2 - 0.02 && Math.max(ya, yb) > g.y - GH / 2 - 0.02 && Math.min(ya, yb) < g.y + GH / 2 + 0.02).length;

      for (const w of C.wires || []) {
        const a = endpoint(C, w.from), b = endpoint(C, w.to);
        if (!a || !b) continue;
        // right-angle routing: out horizontally, turn halfway, in horizontally (backward runs loop round)
        const x1 = px(a.x), y1 = py(a.y), x2 = px(b.x), y2 = py(b.y);
        let d;
        if (x2 >= x1 + 4) { // turn where the wire crosses no gate; wires from different sources turn at different places
          const f0 = 0.35 + 0.3 * sources.indexOf(w.from) / Math.max(1, sources.length - 1); let best = f0, cost = Infinity;
          for (const f of [f0, f0 - 0.15, f0 + 0.15, 0.1 + 0.1 * f0, 0.95 - 0.1 * f0]) { const m = a.x + (b.x - a.x) * f, c = hits(a.x, a.y, m, a.y) + hits(m, a.y, m, b.y) + hits(m, b.y, b.x, b.y); if (c < cost) { cost = c; best = f; } }
          const xm = x1 + (x2 - x1) * best; d = `M${x1},${y1} H${xm} V${y2} H${x2}`; }
        else { const ym = Math.max(y1, y2) + scale * 0.55, o = scale * 0.25; d = `M${x1},${y1} H${x1 + o} V${ym} H${x2 - o} V${y2} H${x2}`; }
        el('path', { class: 'wire ' + cls(w.bit), d }, gWires);
        if (w.bit === 1) el('path', { class: 'wireflow', d }, gWires);
      }

      for (const g of C.gates || []) {
        const grp = el('g', { class: 'gatebox' + (g.state === 'active' ? ' active' : ''),
          transform: `translate(${px(g.x - GW / 2)},${py(g.y - GH / 2)})` }, gGates);
        const w = GW * scale, h = GH * scale, s = symbol(g.type, w, h), on = g.state === 'active', fill = `fill:url(#${on ? 'sg-on' : 'sg-gate'})`;
        if (s) {
          el('path', { class: 'gbody', d: s.d, style: fill }, grp); if (s.back) el('path', { class: 'gback', d: s.back }, grp);
          if (s.neg) el('circle', { class: 'gbody', cx: s.W + 4.5, cy: h / 2, r: 4.5, style: fill }, grp);
        } else el('rect', { class: 'gbody', width: w, height: h, rx: 6, style: fill }, grp);
        const t = el('text', { x: w * (s?.text ?? 0.5), y: GH * scale / 2 + 4, 'text-anchor': 'middle' }, grp);
        t.textContent = g.type;
      }

      for (const p of C.pins || []) {
        const grp = el('g', { class: 'pin' }, gPins);
        el('circle', { class: cls(p.bit), cx: px(p.x), cy: py(p.y), r: compact ? 3.5 : 5 }, grp);
        const t = el('text', { class: cls(p.bit), x: px(p.x) + (p.side === 'left' ? -8 : 8),
          y: py(p.y) + 4, 'text-anchor': p.side === 'left' ? 'end' : 'start' }, grp);
        t.textContent = p.name + '=' + p.bit;
      }
    }

    function legend() {
      return [
        { color: 'var(--c-hi)', label: 'high level (1)' },
        { color: 'var(--c-lo)', label: 'low level (0)' },
        { color: 'var(--c-selected)', label: 'gate evaluated this step' },
      ];
    }

    return { id: 'schematic', mount, render, legend };
  };
})();
