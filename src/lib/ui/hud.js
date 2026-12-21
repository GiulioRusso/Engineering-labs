// Live readouts. rows: [{ id, label }] or 'sep'. set(id, text, cls?) updates one value; ids without a row are ignored.
// A row without a label is a note: a sentence, set flush left in the reading font.
import { colourize } from './colourize.js';

export function createHud(el, rows) {
  const vals = {};
  el.setAttribute('aria-live', 'off');
  for (const r of rows) {
    if (r === 'sep') { el.insertAdjacentHTML('beforeend', '<div class="sep"></div>'); continue; }
    const row = document.createElement('div');
    row.className = r.label ? 'row' : 'row note';
    row.innerHTML = `${r.label ? `<span class="k">${r.label}</span>` : ''}<span class="v"></span>`;
    el.append(row);
    vals[r.id] = { v: row.lastChild, row, note: !r.label };
  }
  return {
    notes: Object.values(vals).some((o) => o.note),
    set(id, text, cls = '') {
      const o = vals[id]; if (!o) return;
      text = String(text ?? '');
      if (o.v.textContent !== text) { if (o.note) colourize(o.v, text); else o.v.textContent = text; o.row.classList.toggle('empty', !text); }
      const c = `v ${cls}`; if (o.v.className !== c) o.v.className = c;
    },
    show(id, on) { vals[id]?.row.classList.toggle('hidden', !on); },
  };
}
