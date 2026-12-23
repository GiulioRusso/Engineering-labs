// From text to numbers: a sentence cut into pieces, how the pieces are learned, words as points, and directions that mean something.
import { createKit, KITCAMS, clamp, mix, smooth, fmt } from '../../lib/viz/kit.js';
import { createTiles, HUES } from '../scene.js';
import { SENTENCE, CORPUS, learnBpe, encode, vocabulary, SPACE, nearest, analogy } from '../model.js';

const M = learnBpe(CORPUS, 99), VOC = vocabulary(M), MAIN = '--c-I', GOOD = '--c-v', DIM = '--c-ref', SIG = '--c-B';
const TEXTS = { main: 'The cat sat because it was tired', rare: 'The catnap was tiredness', odd: 'It resat on Tuesday' };
const WIDE = (s) => 0.42 + 0.17 * s.length, P3 = (v) => [(v[0] - 0.48) * 8.6, (v[1] - 0.45) * 5.4, -2.2 + v[2] * 4.3], NAMES = Object.keys(SPACE);
// a row of pieces centred on x = 0: [{ s, x, w }], with a wider gap between words
function row(words, gap = 0.3) { const o = []; let x = 0; words.forEach((ps, i) => { ps.forEach((s) => { const w = WIDE(s); o.push({ s, w, x: x + w / 2, word: i }); x += w + 0.07; }); x += gap; }); const L = x - gap; o.forEach((q) => { q.x -= L / 2; }); return { o, L }; }

export default {
  id: 'words', title: 'Words as numbers', size: 6, plain: true, cam: 'flat', cameras: { ...KITCAMS, cloud: { pos: [6, -14, 6.5], target: [0, 0, 0] } }, duration: 9,
  defaults: { text: 'main', n: 6, word: 'cat', pair: 'cat' },
  cases: [
    { id: 'pieces', label: 'Tokens', idea: 'A computer cannot read words, only numbers. So the text is cut into known pieces, and every piece has a number. A word that is not in the list is built from smaller pieces.', plots: [], examples: [
      { id: 'rare', label: 'Rare words: in pieces', controls: ['text'], set: { text: 'rare' } },
      { id: 'odd', label: 'A word it never saw', controls: ['text'], set: { text: 'odd' } },
    ] },
    { id: 'merges', label: 'Learning the pieces', idea: 'Nobody writes the list of pieces. Start from single letters, find the two neighbours that appear together most often, glue them, and repeat.', plots: ['len'], examples: [
      { id: 'letters', label: 'Only letters', controls: ['n'], set: { n: 0 } },
      { id: 'done', label: 'After 23 joins: whole words', controls: ['n'], set: { n: 23 } },
    ] },
    { id: 'space', label: 'Words as points', cam: 'cloud', idea: 'A number like 27 says nothing about cats. So each word becomes a point in space, and words with a similar meaning end up close together.', plots: [], examples: [
      { id: 'tired', label: 'Near “tired”', controls: ['word'], set: { word: 'tired' } },
      { id: 'sat', label: 'Near “sat”', controls: ['word'], set: { word: 'sat' } },
      { id: 'it', label: '“it”: near “he”, far from “cat”', controls: ['word'], set: { word: 'it' } },
    ] },
    { id: 'direction', label: 'Directions', cam: 'cloud', idea: 'Not only the places carry meaning, but the steps between them. The step from kitten to cat means “grown up”. Take the same step from puppy.', plots: [], examples: [{ id: 'young', label: 'The other way: getting younger', controls: ['pair'], set: { pair: 'kitten' } }] },
  ],
  controls: [
    { title: 'Text', show: (s) => s.case === 'pieces', items: [{ id: 'text', label: 'Sentence', type: 'select', options: Object.entries(TEXTS) }] },
    { title: 'Learning', show: (s) => s.case === 'merges', items: [{ id: 'n', label: 'Joins learned', unit: '', min: 0, max: M.length, step: 1 }] },
    { title: 'Word', show: (s) => s.case === 'space', items: [{ id: 'word', label: 'Look around', type: 'select', options: NAMES.map((w) => [w, w]) }] },
    { title: 'Step', show: (s) => s.case === 'direction', items: [{ id: 'pair', label: 'Learn the step', type: 'segmented', options: [['cat', 'kitten → cat'], ['kitten', 'cat → kitten']] }] },
  ],
  plots: [{ id: 'len', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.2 }), C = k.cases();
    C.on('pieces merges', (g) => ({ tiles: createTiles(ctx, k, { parent: g, n: 34 }), words: createTiles(ctx, k, { parent: g, n: 8 }), links: k.curve({ parent: g, max: 40, width: 1.6, color: DIM }) }));
    C.on('space direction', (g) => ({ pins: k.pins({ parent: g, n: NAMES.length, r: 0.12 }), rays: Array.from({ length: 3 }, () => k.curve({ parent: g, max: 2, width: 2.6, color: GOOD })), v: [0, 1].map(() => k.vector(MAIN, 0.05, g)), step: k.vector(GOOD, 0.05, g), halo: k.ball({ parent: g, r: 0.28, color: MAIN, shadow: 0 }), ax: k.curve({ parent: g, max: 6, width: 1.6, color: DIM }) }));
    const cloud = (S, on) => { NAMES.forEach((w, i) => { const p = P3(SPACE[w]), hot = on(w); S.pins.set(i, p[0], -2.2, p[2], { y: p[1], glow: hot ? 0.7 : 0.1, color: hot || (SPACE[w][0] > 0.6 ? '--c-ref' : SPACE[w][1] > 0.55 ? '--c-ref' : '--c-south') }); k.say(w, w, p[0], p[1], p[2] + 0.28, hot || ''); }); S.pins.done(NAMES.length); const o = [-4.5, -2.7, -2.19]; S.ax.segments([...o, 4.6, -2.7, -2.19, ...o, -4.5, 3.2, -2.19, ...o, -4.5, -2.7, 2.2]); k.say('ax', 'more alive →', 3.6, -3.1, -2.2); k.say('ay', 'more of an action →', -4.6, 2.2, -2.45); k.say('az', 'more of a state', -4.5, -2.7, 2.45); };
    const draw = {
      pieces(S, t) {
        const words = TEXTS[state.text].split(' '), cut = words.map((w) => { let i = 0; return encode(w, M).map((p) => { const s = w.slice(i, i + p.length); i += p.length; return s; }); }), A = row(words.map((w) => [w])), B = row(cut), U = Math.min(1, 11.4 / B.L), seg = []; let n = 0;
        words.forEach((w, i) => { const q = A.o[i]; S.words.set(i, w, q.x * U, 0, 1.7, { w: q.w * U, color: HUES[i % 7], fade: 0.55 }); }); S.words.hide(words.length);
        B.o.forEach((q, j) => { const at = 0.8 + q.word * 0.55, u = smooth((t - at) / 1.1), a = A.o[q.word], first = B.o.findIndex((r) => r.word === q.word), inside = a.x + (j - first) * 0.2, x = mix(inside, q.x, u) * U, z = mix(1.7, -0.3, u); if (u <= 0) { S.tiles.T[j].g.visible = false; k.say(`i${j}`, ''); return; } S.tiles.set(n = j, q.s, x, -0.3, z, { w: q.w * U, color: HUES[q.word % 7], fade: 0.9, glow: 0.12 }); seg.push(a.x * U, 0.2, 1.4, x, 0.2, z + 0.28); const id = VOC.indexOf(q.s.toLowerCase()) + 1; k.say(`i${j}`, u > 0.95 ? `${id}` : '', x, -0.3, -1.05, MAIN); });
        S.tiles.hide(B.o.length); for (let j = B.o.length; j < 34; j++) k.say(`i${j}`, ''); S.links.object.visible = seg.length > 0; if (seg.length) S.links.segments(seg); k.say('h1', 'the text', -5.3, 0, 2.35); k.say('h2', 'the pieces (tokens)', -5, 0, 0.35); k.say('h3', 'their numbers', -5.2, 0, -1.45, MAIN);
        const split = cut.filter((c) => c.length > 1); hud.set('a', `${words.length} words become ${B.o.length} tokens${split.length ? `: ${split.map((c) => c.join(' · ')).join(', ')}` : ', one for each word: they are all common'}`, 'good'); hud.set('b', `What the model receives: ${B.o.map((q) => VOC.indexOf(q.s.toLowerCase()) + 1).join(', ')}. This toy list has ${VOC.length} pieces, learned from a text of a few lines; real ones have about 100 000. Capitals are ignored here.`);
      },
      merges(S, t) {
        const n = Math.round(state.n), base = M.slice(0, n), nxt = M[n], cut = SENTENCE.map((w) => encode(w, base)), B = row(cut, 0.26), U = Math.min(1, 11.6 / B.L), u = nxt ? smooth((t - 1.6) / 1.4) * (1 - smooth((t - 6.6) / 1)) : 0; S.words.hide(); S.links.object.visible = false; let hits = 0;
        B.o.forEach((q, j) => { const r = B.o[j + 1], l = B.o[j - 1], left = nxt && q.s === nxt.a && r && r.word === q.word && r.s === nxt.b, right = nxt && l && l.word === q.word && l.s === nxt.a && q.s === nxt.b; if (left) hits++; S.tiles.set(j, q.s, (q.x + (left ? 0.045 : right ? -0.045 : 0) * u) * U, 0, 0.7 + (left || right ? 0.35 * u : 0), { w: (q.w + (left || right ? 0.02 * u : 0)) * U, color: left || right ? MAIN : HUES[q.word], fade: 0.85, glow: left || right ? 0.2 + 0.4 * u : 0.05, size: 14 }); }); S.tiles.hide(B.o.length);
        k.say('nx', nxt ? `next: glue “${nxt.a}” and “${nxt.b}”, seen together ${nxt.count} times in the text` : 'no pair appears more than once: finished', 0, 0, 2, MAIN); k.say('vv', `pieces learned so far: ${base.length ? base.slice(-9).map((m) => m.a + m.b).join('   ') : 'none, only the 26 letters'}`, 0, 0, -0.5);
        const L = M.map((_, i) => i).concat(M.length), cnt = L.map((i) => SENTENCE.reduce((s, w) => s + encode(w, M.slice(0, i)).length, 0)); plots.len.draw({ xlim: [0, M.length], ylim: [0, 30], cursor: n, series: [{ x: L, y: cnt, color: MAIN, label: 'pieces needed for the sentence vs joins learned' }] });
        hud.set('a', `After ${n} joins the sentence takes ${B.o.length} pieces${B.o.length === 7 ? ': one for each word' : ''}`, B.o.length === 7 ? 'good' : ''); hud.set('b', `${nxt ? `The next join appears ${hits ? `${hits} time${hits > 1 ? 's' : ''}` : 'not at all'} in this sentence. ` : ''}Common words end up whole, rare ones stay in pieces. The method is called byte-pair encoding.`);
      },
      space(S, t) {
        const w = state.word, N = nearest(w), p = P3(SPACE[w]), u = clamp((t % 4.5) / 1.4); S.v.forEach((v) => v.set([0, 0, 0], [0, 0, 1], 0)); S.step.set([0, 0, 0], [0, 0, 1], 0); cloud(S, (q) => (q === w ? MAIN : N.some((r) => r.w === q) ? GOOD : '')); S.halo.set(...p).fade(0.25 + 0.12 * Math.sin(4 * t)); S.rays.forEach((c, i) => { c.object.visible = true; const q = P3(SPACE[N[i].w]); c.set([...p, ...p.map((v, j) => mix(v, q[j], u))]); });
        hud.set('a', `Closest to “${w}”: ${N.map((q) => `${q.w} (${fmt(q.d, 2)})`).join(', ')}`, 'good'); hud.set('b', `“${w}” = [${SPACE[w].join(', ')}]: how alive, how much an action, how much a state. Placed by hand to be readable; a real model learns hundreds of directions by itself, and they have no names.`);
      },
      direction(S, t) {
        const [a, b, c] = state.pair === 'cat' ? ['kitten', 'cat', 'puppy'] : ['cat', 'kitten', 'dog'], { v, best } = analogy(a, b, c), A = P3(SPACE[a]), B = P3(SPACE[b]), D = P3(SPACE[c]), V = P3(v), d = B.map((q, i) => q - A[i]), L = Math.hypot(...d), u = smooth((t - 1.6) / 2.6), o = A.map((q, i) => mix(q, D[i], u)); S.rays.forEach((r) => { r.object.visible = false; }); cloud(S, (q) => (q === a || q === b || q === c ? MAIN : q === best.w && u > 0.98 ? GOOD : '')); S.v[0].set(A, d, L); S.v[1].set([0, 0, 0], [0, 0, 1], 0); S.step.set(o, d, L); S.halo.show(u > 0.98); if (u > 0.98) S.halo.set(...V).fade(0.3); k.say('an', u > 0.98 ? `${c} + (${b} − ${a}) ≈ ${best.w}` : 'the same step…', o[0] + d[0] / 2 + 0.2, o[1] + d[1] / 2, 2.5, GOOD);
        hud.set('a', `${c} + (${b} − ${a}) lands next to “${best.w}”`, 'good'); hud.set('b', `[${SPACE[c].join(', ')}] + [${SPACE[b].map((q, i) => fmt(q - SPACE[a][i], 2)).join(', ')}] = [${v.map((q) => fmt(q, 2)).join(', ')}], and ${best.w} = [${SPACE[best.w].join(', ')}]. Hand-placed points; trained models show the same effect, less neatly.`);
      },
    };
    return C.run(draw, { pieces: 10, merges: (s) => { const n = Math.round(s.n); return SENTENCE.some((w) => encode(w, M.slice(0, n)).length !== encode(w, M.slice(0, n + 1)).length) ? 8 : 0; }, space: 9, direction: 8 });
  },
};
