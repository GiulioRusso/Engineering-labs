// Theory drawer: sections pre-rendered to MathML at build time. show(case, example) keeps the untagged
// elements plus, for an example, its own section; with no example (Free), the sections of the case.
// Clicking a section with data-highlight calls onHighlight(key), or onHighlight(null) when clicked again or closed.
export function initExplain(drawer, onHighlight) {
  const set = (open) => {
    drawer.classList.toggle('open', open);
    drawer.inert = !open;
    if (!open) { drawer.querySelectorAll('section.active').forEach((s) => s.classList.remove('active')); onHighlight(null); }
  };
  drawer.querySelector('.close')?.addEventListener('click', () => set(false));
  for (const s of drawer.querySelectorAll('section[data-highlight]')) {
    s.tabIndex = 0;
    s.setAttribute('role', 'button');
    const pick = () => {
      const was = s.classList.contains('active');
      drawer.querySelectorAll('section.active').forEach((x) => x.classList.remove('active'));
      if (!was) s.classList.add('active');
      onHighlight(was ? null : s.dataset.highlight);
    };
    s.addEventListener('click', pick);
    s.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
  }
  // prediction exercises: <div class="predict"><h4>Predict</h4><p>question</p><ul class="choices"><li>…</li>
  // <li data-correct>…</li></ul><div class="answer">why</div></div>. The answer stays hidden until a choice is made.
  for (const pr of drawer.querySelectorAll('.predict')) {
    const ans = pr.querySelector('.answer'), items = [...pr.querySelectorAll('.choices > li')];
    if (ans) ans.hidden = true;
    pr.addEventListener('click', (e) => e.stopPropagation());
    for (const li of items) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'choice'; b.innerHTML = li.innerHTML; li.replaceChildren(b);
      b.addEventListener('click', () => {
        for (const x of items) x.classList.remove('picked');
        li.classList.add('picked'); pr.classList.add('done');
        for (const x of items) x.classList.toggle('right', 'correct' in x.dataset);
        const ok = 'correct' in li.dataset;
        pr.dataset.result = ok ? 'right' : 'wrong';
        if (ans) { ans.hidden = false; ans.querySelector('.verdict')?.remove(); ans.insertAdjacentHTML('afterbegin', `<b class="verdict">${ok ? '✓ Right.' : '✗ Not quite.'}</b> `); }
      });
    }
  }
  drawer.inert = true;
  let current = null;
  const reveal = () => { if (current && drawer.classList.contains('open')) current.scrollIntoView({ block: 'nearest' }); };
  return {
    toggle: () => { set(!drawer.classList.contains('open')); reveal(); return drawer.classList.contains('open'); },
    close: () => set(false),
    show(caseId, exId) {
      current = null;
      for (const el of drawer.querySelectorAll('[data-part]')) el.hidden = !el.dataset.part.split(' ').includes(caseId);
      for (const el of drawer.querySelectorAll('[data-case]')) {
        const ex = el.dataset.example, on = el.dataset.case.split(' ').includes(caseId) && (exId ? ex === exId : !ex);
        el.hidden = !on;
        if (on && ex) current = el;
      }
      reveal();
    },
  };
}
