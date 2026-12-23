// Attention: who looks at whom, how queries, keys and values decide it, two heads at once, and why words need positions.
import { createKit, KITCAMS, clamp, mix, smooth, sway, fmt, samples } from '../../lib/viz/kit.js';
import { createTiles, createArcs, heat, HUES, X, WORDS } from '../scene.js';
import { SENTENCE, vec, meaning, neighbour, position, RATES, ASKS, dot } from '../model.js';

const V = SENTENCE.map(vec), ASK = '--c-F', KEY = '--c-B', GOOD = '--c-v', H1 = '--c-I', H2 = '--c-B', DIM = '--c-ref', N = 7, MIXED = [3, 6, 1, 4, 0, 5, 2], pct = (v) => `${v < 0.095 ? fmt(100 * v, 1) : Math.round(100 * v)} %`;

export default {
  id: 'attention', title: 'Attention', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: 10,
  defaults: { word: '4', causal: false, pos: true },
  cases: [
    { id: 'look', label: 'Who looks at whom', idea: 'What does “it” mean? To find out, the word looks at the others and collects a little of the meaning of each, much from the useful ones. Click a word to see where it looks.', plots: [], examples: [
      { id: 'tired', label: '“tired”: who is tired?', controls: ['word'], set: { word: '6' } },
      { id: 'sat', label: '“sat”: who sat?', controls: ['word'], set: { word: '2' } },
      { id: 'back', label: 'Looking back only', controls: ['causal', 'word'], set: { word: '2', causal: true } },
    ] },
    { id: 'qkv', label: 'Query, key, value', idea: 'Each word asks a question (query) and wears a label (key). Where question and label agree, the score is high, and the word hands over its content (value).', plots: [], examples: [
      { id: 'tired', label: '“tired” asks', controls: ['word'], set: { word: '6' } },
      { id: 'the', label: '“The” asks', controls: ['word'], set: { word: '0' } },
    ] },
    { id: 'heads', label: 'Two heads', idea: 'One look is not enough. Several heads read the same sentence at the same time, each with its own question: one follows the meaning, another just looks at the word before.', plots: [], examples: [
      { id: 'tired', label: '“tired” in both heads', controls: ['word'], set: { word: '6' } },
      { id: 'cat', label: '“cat” in both heads', controls: ['word'], set: { word: '1' } },
    ] },
    { id: 'shuffle', label: 'Shuffled words', idea: 'Attention alone does not know the order of the words: shuffle them and it does not notice. Give each word a mark that says where it stands, and “the word before” makes sense.', plots: [], examples: [{ id: 'off', label: 'Without positions', controls: ['pos'], set: { pos: false } }] },
    { id: 'waves', label: 'The position code', idea: 'Every place in the sentence gets its own mix of waves, some quick and some slow, like the hands of a clock. No two places read the same numbers.', plots: [], examples: [{ id: 'far', label: 'The last word', controls: ['word'], set: { word: '6' } }] },
  ],
  controls: [
    { title: 'Word', show: (s) => s.case !== 'shuffle', items: [{ id: 'word', label: 'Which word (or click it)', type: 'select', options: WORDS }, { id: 'causal', label: 'Look back only', type: 'check', show: (s) => s.case === 'look' }] },
    { title: 'Words', show: (s) => s.case === 'shuffle', items: [{ id: 'pos', label: 'Words know their position', type: 'check' }] },
  ],
  plots: [], hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud } = ctx, k = createKit(ctx, { ground: false }), C = k.cases(), css = (v) => ctx.cssVar(v), choose = (i) => { state.word = String(i); ctx.requestUpdate(); ctx.panelSync(); }, me = () => Number(state.word), hot = heat(k, 3.2);
    C.on('look heads', (g) => ({ tiles: createTiles(ctx, k, { parent: g, onClick: choose }), up: createArcs(k, { parent: g }), down: createArcs(k, { parent: g }), mix: k.bars({ parent: g, n: 16, depth: 0.3 }) }));
    C.on('qkv', (g) => ({ tiles: createTiles(ctx, k, { parent: g, onClick: choose }), cells: k.bars({ parent: g, n: 80, depth: 0.12 }), box: k.box({ parent: g, color: ASK, opacity: 0.1 }) }));
    C.on('shuffle', (g) => ({ tiles: createTiles(ctx, k, { parent: g }), bars: k.bars({ parent: g, n: 7, depth: 0.4 }), marks: createTiles(ctx, k, { parent: g, h: 0.34 }), base: k.curve({ parent: g, max: 2, width: 1.6, color: DIM }) }));
    C.on('waves', (g) => ({ tiles: createTiles(ctx, k, { parent: g, onClick: choose }), w: RATES.map(() => k.curve({ parent: g, max: 220, width: 2.4, color: KEY })), z: RATES.map(() => k.curve({ parent: g, max: 2, width: 1, color: DIM })), dots: RATES.map(() => Array.from({ length: N }, () => k.ball({ parent: g, r: 0.08, color: KEY, shadow: 0 }))), line: k.curve({ parent: g, max: 2, width: 2, color: H1 }), cells: k.bars({ parent: g, n: 4, depth: 0.1 }) }));
    // the new meaning of a word: a bar cut into the words it was collected from
    const stack = (S, a, x, z, w, from = 0) => { let x0 = x - w / 2; a.forEach((v, j) => { S.mix.set(from + j, x0 + v * w / 2, 0, Math.max(0.001, v * w - 0.015), 0.34, css(HUES[j]), z, 0.3); x0 += v * w; }); };
    const rows = (S, i, z) => SENTENCE.forEach((w, j) => S.tiles.set(j, w, X(j), 0, z, { color: HUES[j], fade: 0.85, glow: j === i ? 0.45 : 0.05 }));
    const draw = {
      look(S, t) {
        const i = me(), { a } = meaning(V, { causal: state.causal }), r = a[i], best = r.indexOf(Math.max(...r)), z = -0.7; rows(S, i, z); r.forEach((v, j) => { S.up.set(j, X(i), X(j), z + 0.3, v, { t }); S.down.hide(j); k.say(`p${j}`, v > 0 ? pct(v) : 'not yet', X(j), 0, z - 0.48, v > 0.2 ? HUES[j] : ''); }); stack(S, r, 0, -2.45, 7); S.mix.done(7); k.say('m', `new “${SENTENCE[i]}” = itself plus a mix of what it saw:`, 0, 0, -1.85); k.say('d', '');
        hud.set('a', `“${SENTENCE[i]}” takes ${pct(r[best])} of its attention from “${SENTENCE[best]}”${i === 4 ? ': it means the cat' : ''}`, 'good'); hud.set('b', `The percentages of one word always add up to 100. The numbers behind this picture are made by hand to be readable, not trained.${state.causal ? ' Here a word may only look at itself and backwards, as in a model that writes text.' : ''}`);
      },
      qkv(S, t) {
        const i = me(), { Q, K, z, a } = meaning(V), q = Q[i], r = z[i], T = clamp((t - 0.8) / 5.2) * N, col = Math.min(N - 1, Math.floor(T)), xs = (j) => -2.75 + j * 1.35, top = 1.55, ch = 0.36, cz = (d) => top - 0.55 - d * (ch + 0.05), done = clamp((t - 6.2) / 0.9), shown = r.map((_, j) => T > j + 0.75); let n = 0;
        SENTENCE.forEach((w, j) => S.tiles.set(j, w, xs(j), 0, top + 0.35, { w: 1.22, color: HUES[j], fade: 0.85, glow: j === i ? 0.45 : 0.05, size: 14 })); ASKS.forEach((s, d) => { k.say(`l${d}`, s, -6.25, 0, cz(d) + ch / 2); S.cells.set(n++, -5.1, 0, 0.62, ch, hot(q[d]), cz(d)); k.say(`q${d}`, fmt(q[d], 2), -5.1, -0.4, cz(d) + ch / 2, 'white'); K.forEach((key, j) => { S.cells.set(n++, xs(j) + 0.22, 0, 0.5, ch, hot(key[d]), cz(d)); k.say(`k${d}${j}`, key[d] ? fmt(key[d], 2) : '0', xs(j) + 0.22, -0.4, cz(d) + ch / 2, 'white'); }); });
        // the query visits the words one after the other
        const f = T - col, home = T >= N ? 1 : 0, qx = home ? xs(N - 1) - 0.32 : mix(col ? xs(col - 1) - 0.32 : -5.1, xs(col) - 0.32, smooth(f / 0.5)), on = t > 0.8 && !home; q.forEach((v, d) => { S.cells.set(n++, on ? qx : -5.1, -0.2, on ? 0.46 : 0.001, on ? ch : 0.001, hot(v), cz(d)); }); S.box.show(on); if (on) S.box.set(qx - 0.27, qx + 0.27, -0.3, -0.2, cz(3) - 0.04, cz(0) + ch + 0.04);
        k.say('qt', `query of “${SENTENCE[i]}”`, -5.1, 0, cz(0) + ch + 0.22, ASK); k.say('kt', 'keys', -3.75, 0, cz(0) + ch + 0.12, KEY); k.say('st', 'score', -4.6, 0, -0.85); k.say('at', 'attention', -4.6, 0, -1.55); r.forEach((v, j) => { k.say(`s${j}`, shown[j] ? fmt(v, 2) : '', xs(j), 0, -0.85); const h = 1.15 * a[i][j] * smooth(done); S.cells.set(n++, xs(j), 0, 0.7, Math.max(0.004, h), css(HUES[j]), -2.65); k.say(`a${j}`, done >= 1 ? pct(a[i][j]) : '', xs(j), 0, -2.65 + h + 0.18, HUES[j]); }); S.cells.done(n);
        const j = home ? r.indexOf(Math.max(...r)) : col; hud.set('a', `Score with “${SENTENCE[j]}” = (${q.map((v, d) => `${fmt(v, 2)}×${fmt(K[j][d], 2)}`).join(' + ')}) / √4 = ${fmt(dot(q, K[j]) / 2)}`, 'good'); hud.set('b', 'Then softmax: raise e to each score and divide by the total, and the scores become percentages. The value each word hands over is its own vector. Queries and keys come from the word vectors through two hand-made tables of numbers.');
      },
      heads(S, t) {
        const i = me(), a = meaning(V).a[i], b = neighbour(N).a[i], z = 0.15, A = a.indexOf(Math.max(...a)), B = b.indexOf(Math.max(...b)); rows(S, i, z); a.forEach((v, j) => { S.up.set(j, X(i), X(j), z + 0.3, v, { t, color: H1 }); S.down.set(j, X(i), X(j), z - 0.3, b[j], { t, up: -1, color: H2 }); k.say(`p${j}`, ''); }); stack(S, a, -1.85, -2.6, 3.4); stack(S, b, 1.85, -2.6, 3.4, 7); S.mix.done(14); k.say('m', `head 1, meaning: ${pct(a[A])} on “${SENTENCE[A]}”`, -1.85, 0, -2.05, H1); k.say('d', `head 2, the word before: ${pct(b[B])} on “${SENTENCE[B]}”`, 1.85, 0, -2.05, H2);
        hud.set('a', `For “${SENTENCE[i]}”: one head finds “${SENTENCE[A]}”, the other “${SENTENCE[B]}”`, 'good'); hud.set('b', 'The two results are put side by side and mixed into one vector. Real models use from 8 to over 100 heads in each layer, and nobody tells them what to look for: they find it in training. These two are made by hand.');
      },
      shuffle(S, t) {
        const u = sway(t / 12, 0.22, 0.2), place = SENTENCE.map((_, w) => MIXED.indexOf(w)), order = u > 0.5 ? MIXED : SENTENCE.map((_, w) => w), now = SENTENCE.map((_, w) => X(mix(w, place[w], u))), at = order.indexOf(4), r = neighbour(N, { on: state.pos }).a[at], settled = Math.abs(u - 0.5) > 0.49, B = r.indexOf(Math.max(...r)); SENTENCE.forEach((w, j) => { const x = now[j], hop = Math.sin(Math.PI * u) * 0.5 * (j % 2 ? 1 : -0.6), p = order.indexOf(j), v = r[p]; S.tiles.set(j, w, x, 0, -0.9 + hop * 0.6, { color: HUES[j], fade: 0.85, glow: j === 4 ? 0.45 : 0.05 }); const h = settled ? Math.max(0.01, 2.4 * v) : 0.01; S.bars.set(j, x, 0, 0.8, h, css(HUES[j]), -0.3); k.say(`v${j}`, settled ? pct(v) : '', x, 0, -0.3 + h + 0.2, HUES[j]); S.marks.set(j, state.pos ? `place ${j + 1}` : 'no place', X(j), 0, -1.75, { color: state.pos ? GOOD : DIM, fade: 0.8, size: 12 }); }); S.bars.done(N); S.base.set([-5.5, 0, -0.31, 5.5, 0, -0.31]); k.say('h', 'how much “it” looks at each word, asking for the word before', 0, 0, 2.6);
        hud.set('a', state.pos ? `Now the word before “it” is “${SENTENCE[order[B]]}”, and “it” finds it` : 'Without positions every word looks the same to this head: shuffled or not, 14 % each', state.pos ? 'good' : 'bad'); hud.set('b', 'The mark is a list of numbers added to the word vector. The head that follows the meaning gives the same percentages in both orders: “it” still points at “cat” wherever the cat is.');
      },
      waves(S, t) {
        const i = me(), p = position(i), W = 1.45, x = (q) => -5 + q * W, zs = RATES.map((_, j) => 2 - j * 1.05); SENTENCE.forEach((w, j) => S.tiles.set(j, w, x(j), 0, -2.3, { w: 1.28, color: HUES[j], fade: 0.85, glow: j === i ? 0.45 : 0.05, size: 14 })); RATES.forEach((w, j) => { const lim = Math.min(6.3, 6.3 * clamp(t / 4)); S.w[j].set(samples(0, Math.max(0.05, lim), 200).flatMap((q) => [x(q), 0, zs[j] + 0.42 * Math.sin(w * q)])); S.z[j].set([x(0), 0.2, zs[j], x(6.3), 0.2, zs[j]]); S.dots[j].forEach((b, q) => { const v = Math.sin(w * q); b.show(q <= lim); if (q <= lim) b.color(q === i ? H1 : KEY).glow(q === i ? 0.5 : 0.1).set(x(q), -0.1, zs[j] + 0.42 * v); }); const v = p[2 * j]; S.cells.set(j, 5.25, 0, 0.95, 0.5, heat(k, 1)(v), zs[j] - 0.25); k.say(`c${j}`, fmt(v, 2), 5.25, -0.3, zs[j], 'white'); }); S.cells.done(4); S.line.set([x(i), 0.1, -2, x(i), 0.1, 2.6]); k.say('h', `code of place ${i + 1}`, 5.2, 0, 2.6, H1); k.say('f', 'quick wave', -5.85, 0, zs[0] + 0.15); k.say('s', 'slow wave', -5.85, 0, zs[3] + 0.15);
        hud.set('a', `Place ${i + 1} (“${SENTENCE[i]}”) reads [${RATES.map((_, j) => fmt(p[2 * j], 2)).join(', ')}]: no other place has the same list`, 'good'); hud.set('b', `Wave j at place p: sin(ω p), with ω = ${RATES.join(', ')}, each half the one before. Each sine has a cosine beside it (not drawn): with both, one step forward is the same small rotation everywhere, and a head can ask for “the word before”.`);
      },
    };
    return C.run(draw, { look: 10, qkv: 11, heads: 10, shuffle: 12, waves: 8 });
  },
};
