// The catalogue page: one icon per area (Electronics, Control and robotics…); an area opens on its
// subjects, one card per subject listing its topics.
// Written by build.mjs to the repository's index.html.
import { existsSync } from 'node:fs';
import { join } from 'node:path';


const HUE = {
  'analog-electronics': 28, circuits: 45, 'computer-science': 200, 'control-systems': 160, 'digital-electronics': 260,
  'electronic-warfare': 0, 'machine-learning': 300, maths: 220, 'numerical-methods': 250, 'information-theory': 100, 'structural-mechanics': 15, probability: 330, physics: 190, 'signal-theory': 130,
  'modern-physics': 280, 'flight-and-space': 205, 'deep-learning': 340, robotics: 25, 'design-patterns': 115, coding: 175, 'langchain-agents': 145, nlp: 310,
};
// one simple line icon per subject (24×24, stroke = currentColor)
const ICON = {
  maths: '<path d="M18 5H7l6 7-6 7h11"/>',
  probability: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.3"/><circle cx="16" cy="8" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="8" cy="16" r="1.3"/><circle cx="16" cy="16" r="1.3"/>',
  physics: '<circle cx="12" cy="12" r="1.6"/><ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)"/>',
  'modern-physics': '<path d="M2 12c2 0 2-6 4-6s2 12 4 12 2-12 4-12 2 12 4 12 2-6 4-6"/><circle cx="12" cy="12" r="1.4"/>',
  'flight-and-space': '<ellipse cx="12" cy="12" rx="10" ry="5" transform="rotate(-25 12 12)"/><circle cx="12" cy="12" r="3"/><circle cx="20" cy="8.5" r="1.3"/>',
  robotics: '<path d="M4 20h8"/><path d="M8 20v-4"/><circle cx="8" cy="14" r="2"/><path d="M9.4 12.6l5-5"/><circle cx="15.5" cy="6.5" r="1.6"/><path d="M16.8 7.5l2.7 3M19.5 10.5l-1.6 1.8M19.5 10.5l1 2.2"/>',
  'design-patterns': '<rect x="3" y="3" width="7" height="5" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="8.5" y="16" width="7" height="5" rx="1"/><path d="M6.5 8v4h11V8M12 12v4"/>',
  'deep-learning': '<circle cx="4" cy="7" r="1.6"/><circle cx="4" cy="17" r="1.6"/><circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/><circle cx="20" cy="12" r="1.6"/><path d="M5.5 7.5l5-2M5.5 7.5l5 4M5.5 16.5l5-4M5.5 16.5l5 2M13.5 5.5l5 6M13.5 12h5M13.5 18.5l5-6"/>',
  nlp: '<path d="M4 5h16v11H11l-4 4v-4H4z"/><path d="M8 9h8M8 12h5"/>',
  'control-systems': '<rect x="9" y="3.5" width="6" height="5" rx="1"/><path d="M3 6h6M15 6h6v12H3V6"/><path d="M3 18l3-3m-3 3l3 3"/>',
  coding: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 8h18M7 12l2.5 2L7 16M12 16h4"/>',
  'langchain-agents': '<circle cx="12" cy="5" r="2.2"/><circle cx="5" cy="18" r="2.2"/><circle cx="19" cy="18" r="2.2"/><path d="M10.8 7l-4.6 9M13.2 7l4.6 9M7.2 18h9.6"/>',
  'computer-science': '<path d="M8 6l-5 6 5 6M16 6l5 6-5 6M14 4l-4 16"/>',
  'digital-electronics': '<rect x="6" y="6" width="12" height="12" rx="1.5"/><path d="M9 2v4M12 2v4M15 2v4M9 18v4M12 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  'analog-electronics': '<circle cx="13" cy="12" r="7"/><path d="M2 12h7M9 8v8M9 10l6-4M9 14l6 4M15 6v-4M15 18v4"/>',
  circuits: '<path d="M2 12h4l2-4 3 8 3-8 3 8 2-4h3"/>',
  'electronic-warfare': '<path d="M12 20a8 8 0 0 1-8-8M12 16a4 4 0 0 1-4-4"/><circle cx="12" cy="12" r="1.5"/><path d="M12 12l7-7M15 4a8 8 0 0 1 5 5"/>',
  'machine-learning': '<circle cx="5" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 7l3 4M7 17l3-4M14 11l3-4M14 13l3 4"/>',
  'signal-theory': '<path d="M2 12c2.5-8 5-8 7.5 0s5 8 7.5 0 3.5-5 5-3"/>',
  'numerical-methods': '<path d="M3 20h18M4 20V4"/><path d="M4 18l4-6 4 3 4-8 4 2"/><circle cx="8" cy="12" r="1.2"/><circle cx="12" cy="15" r="1.2"/><circle cx="16" cy="7" r="1.2"/>',
  'information-theory': '<path d="M3 12h3l2-5 3 10 2-5h3"/><path d="M18 8l3 4-3 4"/>',
  'structural-mechanics': '<path d="M2 9h20M2 15h20M4 9l4 6 4-6 4 6 4-6"/><path d="M4 15v5M20 15v5"/>',
};
// areas: groups of subjects on the home page. A subject in no area is shown under "More", so none is lost.
const AREAS = [
  { id: 'mathematics', name: 'Mathematics', hue: 220, icon: 'maths', blurb: 'Calculus and linear algebra, probability and statistics, numerical methods.', subjects: ['maths', 'probability', 'numerical-methods'] },
  { id: 'physics', name: 'Physics', hue: 190, icon: 'physics', blurb: 'Mechanics, waves, heat, electromagnetism and optics; relativity and quantum physics.', subjects: ['physics', 'modern-physics'] },
  { id: 'electronics', name: 'Electronics', hue: 40, icon: 'digital-electronics', blurb: 'Circuits and filters, transistors and op-amps, logic and timing.', subjects: ['circuits', 'analog-electronics', 'digital-electronics'] },
  { id: 'control-robotics', name: 'Control and robotics', hue: 160, icon: 'robotics', blurb: 'Feedback, stability and state space; kinematics, dynamics and control of manipulators.', subjects: ['control-systems', 'robotics'] },
  { id: 'signals-radar', name: 'Signals and radar', hue: 130, icon: 'electronic-warfare', blurb: 'Fourier, sampling and modulation, information and coding, radar and electronic warfare.', subjects: ['signal-theory', 'information-theory', 'electronic-warfare'] },
  { id: 'aerospace-structures', name: 'Aerospace and structures', hue: 205, icon: 'flight-and-space', blurb: 'Flight mechanics, orbits and launch; stress, beams and buckling.', subjects: ['flight-and-space', 'structural-mechanics'] },
  { id: 'ai', name: 'Artificial intelligence', hue: 320, icon: 'deep-learning', blurb: 'Classical machine learning, neural networks, language models, LLM agents.', subjects: ['machine-learning', 'deep-learning', 'nlp', 'langchain-agents'] },
  { id: 'computing', name: 'Computing', hue: 175, icon: 'computer-science', blurb: 'Programming from the basics, algorithms and data structures, design patterns.', subjects: ['coding', 'computer-science', 'design-patterns'] },
];
const icon = (k) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k] || '<circle cx="12" cy="12" r="8"/>'}</svg>`;
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

// labsRoot: absolute path of the repository; web: path from the page to web/; repo: path from the page to the repo root.
export function renderCatalogue({ catalog, labsRoot, web, repo }) {
  const isBuilt = built(labsRoot);
  const hasMedia = (f) => existsSync(join(labsRoot, 'web', 'media', f));
  const index = []; // search index: every built topic
  let nTopics = 0;

  const counts = {}; // built topics per subject
  const cards = catalog.map((S) => {
    const done = (S.topics || []).filter((t) => isBuilt(S.subject, t));
    const style = `--hue:${HUE[S.subject] ?? 210}`;
    if (!done.length) return `<div class="card soon" style="${style}"><span class="name">${icon(S.subject)}${esc(S.name)}</span><span class="sub">coming soon</span></div>`;
    nTopics += done.length; counts[S.subject] = done.length;
    for (const t of done) index.push({ s: S.name, t: t.title, w: t.what, g: t.group || '', h: `${web}${S.subject}.html?lab=${t.id}` });
    const th = S.thumb && done.some((t) => t.id === S.thumb) ? S.thumb : done[0].id;   // catalog "thumb": the topic whose picture represents the subject
    const img = hasMedia(`${th}.png`) ? `<img src="${web}media/${th}.png" alt="" loading="lazy">` : '';
    const groups = [];
    for (const t of done) { const g = t.group || ''; if (groups.at(-1)?.g !== g) groups.push({ g, ts: [] }); groups.at(-1).ts.push(t); }
    return `<div class="card big" style="${style}"><a class="head" href="${web}${S.subject}.html">${img}<span class="name">${icon(S.subject)}${esc(S.name)}</span><span class="sub">${done.length} topics</span></a>
      <details class="list"><summary>Topics</summary>${groups.map(({ g, ts }) => `${g ? `<div class="grp">${esc(g)}</div>` : ''}${ts.map((t) => `<a href="${web}${S.subject}.html?lab=${t.id}">${esc(t.title)}</a>`).join('')}`).join('')}</details></div>`;
  });

  return `<!doctype html>
<html lang="en" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Engineering Labs</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3ClinearGradient id='g' x2='1' y2='1'%3E%3Cstop stop-color='%236aa8ff'/%3E%3Cstop offset='1' stop-color='%23a162ee'/%3E%3C/linearGradient%3E%3Crect width='64' height='64' rx='16' fill='url(%23g)'/%3E%3Cpath d='M12 15h40L32 52z M23.5 22L32 39.5 40.5 22z' fill='%23fff' fill-rule='evenodd'/%3E%3C/svg%3E">
<meta name="description" content="Interactive lessons in maths, physics and engineering by Giulio Russo. They run offline, straight from the file.">
<meta name="author" content="Giulio Russo">
<style>
:root { --bg:#0b0f15; --panel:#121821; --panel2:#18202b; --ink:#e8edf4; --dim:#97a3b3; --line:#232c38; --accent:#6aa8ff; color-scheme: dark; }
:root[data-theme="light"] { --bg:#f6f7f9; --panel:#ffffff; --panel2:#f0f3f7; --ink:#131820; --dim:#566070; --line:#dfe4ea; --accent:#1d4ed8; color-scheme: light; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; -webkit-font-smoothing: antialiased; }
a { color: inherit; text-decoration: none; }
.wrap { max-width: 1100px; margin: 0 auto; padding: 0 16px; }
.topbar { display: flex; align-items: flex-start; justify-content: space-between; padding-block: 28px 10px; }
.brand { display: flex; align-items: center; gap: 18px; }
.brand h1 { margin: 0; font-size: clamp(28px, 4vw, 40px); letter-spacing: -.02em; line-height: 1.05; }
.brand .tag { color: var(--dim); font-size: 15px; margin-top: 6px; }
.brand .logo { width: 76px; height: 76px; flex: none; border-radius: 20px; background: linear-gradient(135deg, var(--accent), hsl(265 80% 66%)); display: grid; place-items: center; color: #fff; font-weight: 800; font-size: 44px; box-shadow: 0 10px 30px color-mix(in srgb, var(--accent) 35%, transparent); }
.btn { border: 1px solid var(--line); background: var(--panel); color: var(--ink); border-radius: 8px; padding: 7px 12px; font: inherit; font-size: 13px; cursor: pointer; }
.btn:hover { border-color: var(--accent); }
.about { margin: 18px 0 20px; display: grid; gap: 6px; }
.about .lead { color: var(--ink); font-size: 16px; }
.about .by span { text-transform: uppercase; letter-spacing: .08em; font-size: 11.5px; font-weight: 700; color: var(--ink); margin-right: 6px; }
.about h3 { margin: 0 0 3px; font-size: 13px; text-transform: uppercase; letter-spacing: .08em; color: var(--ink); }
.about p { margin: 0; color: var(--dim); font-size: 13.5px; line-height: 1.45; }
.intro { color: var(--dim); font-size: 13px; margin: 0 0 14px; }
.intro b { color: var(--ink); font-weight: 600; } .intro a, .about a { color: var(--accent); }
.search { position: relative; margin-bottom: 18px; }
.search input { width: 100%; padding: 11px 14px 11px 38px; border-radius: 10px; border: 1px solid var(--line); background: var(--panel); color: var(--ink); font: inherit; }
.search input:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
.search::before { content: "⌕"; position: absolute; left: 13px; top: 8px; font-size: 19px; color: var(--dim); }
.results { display: grid; gap: 4px; padding-bottom: 60px; } .results[hidden], main[hidden] { display: none; }
.results a { display: grid; grid-template-columns: 1fr auto; gap: 2px 12px; padding: 9px 12px; border-radius: 9px; background: var(--panel); border: 1px solid var(--line); }
.results a:hover { border-color: var(--accent); }
.results .t { font-weight: 600; } .results .s { font-size: 12px; color: var(--dim); text-align: right; } .results .w { grid-column: 1 / -1; font-size: 13px; color: var(--dim); }
.results .none { color: var(--dim); padding: 8px 2px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; padding-bottom: 60px; }
.grid.big { grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; padding-bottom: 14px; align-items: start; }
.card { background: var(--panel); border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; display: grid; gap: 2px; align-content: start; }
a.card:hover, .card .head:hover img { border-color: hsl(var(--hue) 70% 58%); }
.card.big { padding: 10px; }
.card .head { display: grid; gap: 2px; padding: 0 4px 4px; }
.card img { width: calc(100% + 8px); margin: 0 -4px 8px; aspect-ratio: 16 / 10; object-fit: cover; border-radius: 8px; border: 1px solid var(--line); }
.name { font-weight: 650; display: flex; align-items: center; gap: 8px; }
.name .ic { width: 22px; height: 22px; flex: none; color: hsl(var(--hue) 70% 62%); }
:root[data-theme="light"] .name .ic { color: hsl(var(--hue) 70% 38%); }
.sub { font-size: 12.5px; color: var(--dim); padding-left: 30px; }
.soon { opacity: .55; }
.list { border-top: 1px solid var(--line); margin-top: 4px; }
.list summary { cursor: pointer; font-size: 13px; color: var(--dim); padding: 7px 4px 3px; list-style: none; }
.list summary::-webkit-details-marker { display: none; }
.list summary::after { content: " ▸"; } .list[open] summary::after { content: " ▾"; }
.list .grp { font-size: 10.5px; text-transform: uppercase; letter-spacing: .08em; color: var(--dim); font-weight: 700; padding: 8px 4px 2px; }
.list a { display: block; font-size: 13.5px; padding: 4px 4px; border-radius: 6px; }
.list a:hover { background: var(--panel2); color: var(--accent); }
/* areas: big clickable icons; an open area shows its subjects below */
.tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 12px; padding-bottom: 22px; }
.tile { position: relative; display: grid; gap: 6px; align-content: start; padding: 16px; border-radius: 14px; border: 1px solid var(--line); background: linear-gradient(160deg, hsl(var(--hue) 60% 50% / .16), var(--panel) 65%); transition: border-color .15s, transform .15s; }
.tile:hover, .tile:focus-visible { border-color: hsl(var(--hue) 70% 58%); transform: translateY(-2px); outline: none; }
.tile[aria-current="true"] { border-color: hsl(var(--hue) 70% 58%); box-shadow: 0 0 0 1px hsl(var(--hue) 70% 58%) inset; }
.tile .big-ic { width: 52px; height: 52px; border-radius: 14px; display: grid; place-items: center; background: hsl(var(--hue) 60% 50% / .18); color: hsl(var(--hue) 75% 66%); }
:root[data-theme="light"] .tile .big-ic { color: hsl(var(--hue) 70% 36%); }
.tile .big-ic svg { width: 32px; height: 32px; }
.tile .t { font-weight: 700; font-size: 16px; } .tile .s { font-size: 12.5px; color: var(--dim); } .tile .n { font-size: 11.5px; color: var(--dim); text-transform: uppercase; letter-spacing: .06em; }
.tiles.compact { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }
.tiles.compact .tile { grid-template-columns: auto 1fr; align-items: center; padding: 8px 10px; gap: 2px 10px; }
.tiles.compact .tile .big-ic { width: 34px; height: 34px; border-radius: 10px; grid-row: span 2; } .tiles.compact .tile .big-ic svg { width: 22px; height: 22px; }
.tiles.compact .tile .t { font-size: 13.5px; } .tiles.compact .tile .s { display: none; }
.area { padding-bottom: 30px; } .area[hidden] { display: none; }
.area h2 { display: flex; align-items: center; gap: 10px; margin: 6px 0 2px; font-size: 22px; } .area h2 svg { width: 26px; height: 26px; color: hsl(var(--hue) 70% 62%); }
.area .blurb { color: var(--dim); margin: 0 0 14px; font-size: 14px; }
@media (prefers-reduced-motion: reduce) { .tile { transition: none; } .tile:hover { transform: none; } }
footer { color: var(--dim); font-size: 12.5px; padding: 0 16px 40px; }
</style></head><body>
<div class="wrap topbar"><div class="brand"><span class="logo">∇</span><div><h1>Engineering Labs</h1><div class="tag">Interactive tutorials for engineering students</div></div></div><button class="btn" id="theme" title="Theme">☀</button></div>
<div class="wrap">
  <div class="about">
    <p class="lead">A collection of interactive tutorials for engineering subjects.</p>
    <p>Pick an area, then a subject and a topic. Try the examples one by one; press <b>?</b> for the explanation.</p>
    <p class="by"><span>Author</span> Giulio Russo · <a href="https://github.com/GiulioRusso">GitHub</a> · <a href="https://www.linkedin.com/in/russogiulio">LinkedIn</a></p>
  </div>
  <div class="search"><input id="q" type="search" placeholder="Search topics: pendulum, Bode, eigenvector…" aria-label="Search topics" autocomplete="off"></div>
  <div class="results" id="results" hidden></div>
</div>
<main class="wrap" id="cards">${areasHtml(catalog, cards, counts)}</main>
<script>
const INDEX = ${JSON.stringify(index).replace(/</g, '\\u003c')};
const b = document.getElementById('theme'), r = document.documentElement;
let t = 'dark'; try { t = localStorage.getItem('labs-theme') || t; } catch {}
const apply = () => { r.dataset.theme = t; b.textContent = t === 'light' ? '☾' : '☀'; };
b.onclick = () => { t = t === 'light' ? 'dark' : 'light'; try { localStorage.setItem('labs-theme', t); } catch {} apply(); };
apply();
const q = document.getElementById('q'), res = document.getElementById('results'), cards = document.getElementById('cards');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '');
q.addEventListener('input', () => {
  const words = norm(q.value).split(/\\s+/).filter(Boolean);
  res.hidden = !words.length; cards.hidden = !!words.length;
  if (!words.length) return;
  const hits = INDEX.filter((e) => { const h = norm(e.t + ' ' + e.w + ' ' + e.s + ' ' + (e.g || '')); return words.every((w) => h.includes(w)); });
  res.innerHTML = hits.length ? hits.map((e) => '<a href="' + e.h + '"><span class="t">' + esc(e.t) + '</span><span class="s">' + esc(e.s) + (e.g ? ' · ' + esc(e.g) : '') + '</span><span class="w">' + esc(e.w) + '</span></a>').join('') : '<div class="none">No topic matches.</div>';
});
// areas: #<area id> opens one, the tiles stay on top as the way back and across
const tiles = [...document.querySelectorAll('.tile')], areas = [...document.querySelectorAll('.area')];
function route() {
  const id = decodeURIComponent(location.hash.slice(1)), on = areas.some((a) => a.id === 'area-' + id);
  for (const a of areas) a.hidden = a.id !== 'area-' + id;
  for (const x of tiles) x.setAttribute('aria-current', String(on && x.dataset.area === id));
  document.querySelector('.tiles').classList.toggle('compact', on);
}
addEventListener('hashchange', () => { route(); const a = areas.find((x) => !x.hidden); if (a) a.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); });
route();
q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const a = res.querySelector('a'); if (a) location.href = a.href; } });
</script></body></html>
`;
}

function areasHtml(catalog, cards, counts) {
  const bySubject = Object.fromEntries(catalog.map((S, i) => [S.subject, { S, card: cards[i] }]));
  const placed = new Set(AREAS.flatMap((A) => A.subjects));
  const rest = catalog.filter((S) => !placed.has(S.subject)).map((S) => S.subject);
  const all = [...AREAS, ...(rest.length ? [{ id: 'more', name: 'More', hue: 210, icon: '', blurb: 'Other subjects.', subjects: rest }] : [])]
    .map((A) => ({ ...A, subjects: A.subjects.filter((s) => bySubject[s]) })).filter((A) => A.subjects.length);
  const tiles = all.map((A) => { const n = A.subjects.reduce((t, s) => t + (counts[s] || 0), 0);
    return `<a class="tile" href="#${A.id}" data-area="${A.id}" style="--hue:${A.hue}" aria-current="false"><span class="big-ic">${icon(A.icon)}</span><span class="t">${esc(A.name)}</span><span class="n">${A.subjects.length} subjects · ${n} topics</span><span class="s">${A.subjects.map((s) => esc(bySubject[s].S.name)).join(' · ')}</span></a>`; }).join('\n');
  const sections = all.map((A) => { const cs = A.subjects.map((s) => bySubject[s].card);
    return `<section class="area" id="area-${A.id}" style="--hue:${A.hue}" hidden aria-label="${esc(A.name)}"><h2>${icon(A.icon)}${esc(A.name)}</h2><p class="blurb">${esc(A.blurb)}</p>
<div class="grid big">${cs.filter((c) => c.includes('card big')).join('\n')}</div>${cs.some((c) => !c.includes('card big')) ? `<div class="grid">${cs.filter((c) => !c.includes('card big')).join('\n')}</div>` : ''}</section>`; }).join('\n');
  return `<nav class="tiles" aria-label="Areas">${tiles}</nav>\n${sections}`;
}

// built(labsRoot)(subject, topic): does src/<subject>/<from or id>/lab.js exist (see build.mjs)
export const built = (labsRoot) => (subject, t) => { if (t.trace) return true; const f = (t.parts?.[0] || t).from || t.id; return existsSync(join(labsRoot, 'src', ...(f.includes('/') ? f.split('/') : [subject, f]), 'lab.js')); };

export function counts(catalog, labsRoot) {
  const isBuilt = built(labsRoot);
  let done = 0, planned = 0;
  for (const S of catalog) for (const t of S.topics || []) isBuilt(S.subject, t) ? done++ : planned++;
  return { built: done, planned };
}
