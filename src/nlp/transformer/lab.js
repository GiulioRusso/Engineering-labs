// The transformer block as one flow, many blocks on top of each other, and writing text one word at a time.
import { createKit, KITCAMS, clamp, mix, smooth, fmt, samples } from '../../lib/viz/kit.js';
import { createTiles, createArcs, heat, HUES, X, WORDS } from '../scene.js';
import { SENTENCE, FEATS, HIDDEN, vec, block, layers, cosine, nextProbs, pick, random, generate } from '../model.js';

const V = SENTENCE.map(vec), N = 7, MAIN = '--c-I', GOOD = '--c-v', BAD = '--c-north', DIM = '--c-ref', KEY = '--c-B', F = block(V), DEEP = 5, R = { true: layers(V, DEEP), false: layers(V, DEEP, { skip: false }) };
const alike = (L) => { let s = 0, c = 0; for (let i = 0; i < N; i++) for (let j = 0; j < i; j++) { s += cosine(L[i], L[j]); c++; } return s / c; };
// the floors of a block, from the bottom: height, what the vectors are there, what happened
const FLOOR = [[-2.35, V, 'word vectors'], [-1.15, F.add1, 'attention, then add'], [-0.2, F.n1, 'normalise'], [1.05, F.add2, 'small network, then add'], [2, F.out, 'normalise']];
const START = ['The', 'cat', 'sat', 'because', 'it', 'was'], TRY = 8;

export default {
  id: 'transformer', title: 'The transformer', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: 12,
  defaults: { word: '4', skip: true, T: 1, k: 8, seed: 3 },
  cases: [
    { id: 'flow', label: 'One block', idea: 'A block does two things to every word. First the words talk to each other (attention), then each word thinks alone (a small network). Both times the result is added to what was already there.', plots: [], examples: [
      { id: 'cat', label: 'Follow “cat”', controls: ['word'], set: { word: '1' } },
      { id: 'tired', label: 'Follow “tired”', controls: ['word'], set: { word: '6' } },
    ] },
    { id: 'depth', label: 'Many blocks', idea: 'A real model stacks dozens of these blocks. The “add” is what keeps it working: without it, after a few floors all words become the same.', plots: ['alike'], examples: [{ id: 'noskip', label: 'Without the “add”', controls: ['skip'], set: { skip: false } }] },
    { id: 'next', label: 'The next word', idea: 'The model never writes a sentence, only a list of chances for the next word. Then a ball is thrown, and it falls more often on the wider pieces.', plots: [], examples: [
      { id: 'cold', label: 'Low temperature: always safe', controls: ['T'], set: { T: 0.2 } },
      { id: 'hot', label: 'High temperature: anything goes', controls: ['T'], set: { T: 3 } },
      { id: 'top3', label: 'Only the best 3', controls: ['k'], set: { k: 3, T: 1.5 } },
    ] },
    { id: 'write', label: 'Writing a text', set: { seed: 1 }, idea: 'Choose a word, put it at the end of the sentence, and ask again. A whole text is written like this, one word at a time.', plots: [], examples: [
      { id: 'greedy', label: 'Always the best word', controls: ['seed'], set: { k: 1 } },
      { id: 'wild', label: 'Temperature 3', controls: ['seed'], set: { T: 3 } },
    ] },
  ],
  controls: [
    { title: 'Word', show: (s) => s.case === 'flow', items: [{ id: 'word', label: 'Follow (or click it)', type: 'select', options: WORDS }] },
    { title: 'Blocks', show: (s) => s.case === 'depth', items: [{ id: 'skip', label: 'Add what was there before', type: 'check' }] },
    { title: 'Choice', show: (s) => s.case === 'next' || s.case === 'write', items: [{ id: 'T', label: 'Temperature', unit: '', min: 0.1, max: 3, step: 0.05 }, { id: 'k', label: 'Keep only the best (top-k)', unit: 'words', min: 1, max: 8, step: 1 }, { id: 'seed', label: 'Another try', unit: '', min: 1, max: 40, step: 1 }] },
  ],
  plots: [{ id: 'alike', title: '', xLabel: '', xUnit: '', yUnit: '' }], hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { ground: false }), C = k.cases(), css = (v) => ctx.cssVar(v), hot = heat(k, 1.9), choose = (i) => { state.word = String(i); ctx.requestUpdate(); ctx.panelSync(); };
    C.on('flow', (g) => ({ tiles: createTiles(ctx, k, { parent: g, onClick: choose, h: 0.4 }), cells: k.bars({ parent: g, n: 6 * N * 6, depth: 0.1 }), arcs: createArcs(k, { parent: g }), att: k.box({ parent: g, color: MAIN, opacity: 0.1 }), net: k.box({ parent: g, color: GOOD, opacity: 0.1 }), skip: [0, 1].map(() => k.curve({ parent: g, max: 40, width: 3, color: KEY })), bead: [0, 1].map(() => k.ball({ parent: g, r: 0.1, color: KEY, shadow: 0 })), hid: k.bars({ parent: g, n: 4 * N, depth: 0.08 }) }));
    C.on('depth', (g) => ({ tiles: createTiles(ctx, k, { parent: g, h: 0.4 }), cells: k.bars({ parent: g, n: 6 * N * (DEEP + 1), depth: 0.1 }) }));
    C.on('next', (g) => ({ bars: k.bars({ parent: g, n: 30, depth: 0.4 }), ball: k.ball({ parent: g, r: 0.13, color: '--ink-dim', shadow: 0 }), base: k.curve({ parent: g, max: 2, width: 1.6, color: DIM }) }));
    C.on('write', (g) => ({ tiles: createTiles(ctx, k, { parent: g, n: 20 }), bars: k.bars({ parent: g, n: 10, depth: 0.4 }), fly: createTiles(ctx, k, { parent: g, n: 1 }), base: k.curve({ parent: g, max: 2, width: 1.6, color: DIM }) }));
    const cw = 0.2, put = (S, n, x, z, v, dim = 1, h = 0.3) => { v.forEach((q, c) => S.cells.set(n + c, x + (c - 2.5) * cw, 0, cw - 0.02, h * dim, hot(q), z)); return n + 6; };
    const draw = {
      flow(S, t) {
        const i = Number(state.word), T = 11, u = clamp((t - 0.6) / T) * 4, f = Math.min(3, Math.floor(u)), w = smooth((u - f) / 0.92), z = mix(FLOOR[f][0], FLOOR[f + 1][0], w), late = f % 2 ? w : smooth((w - 0.55) / 0.3); let n = 0; SENTENCE.forEach((s, j) => S.tiles.set(j, s, X(j, 1.5) + 0.35, 0, -2.75, { w: 1.24, color: HUES[j], fade: 0.85, glow: j === i ? 0.45 : 0.05, size: 14 }));
        for (let j = 0; j < N; j++) { const x = X(j, 1.5) + 0.35; for (let l = 0; l <= 4; l++) n = u >= l ? put(S, n, x, FLOOR[l][0], FLOOR[l][1][j]) : (put(S, n, x, -9, [0, 0, 0, 0, 0, 0], 0.01), n + 6); n = put(S, n, x, z, FLOOR[f][1][j].map((v, c) => mix(v, FLOOR[f + 1][1][j][c], late))); } S.cells.done(n);
        const x0 = X(0, 1.5) - 0.45, x1 = X(6, 1.5) + 1.15; S.att.set(x0, x1, 0.2, 0.3, -1.95, -1.3); S.net.set(x0, x1, 0.2, 0.3, 0.2, 0.92); FLOOR.forEach(([h, , s], l) => k.say(`f${l}`, l === 1 || l === 3 ? '' : s, -5.75, 0, h + 0.15)); k.say('at', 'attention', -5.75, 0, -1.62, MAIN); k.say('ad', 'add', -5.75, 0, -1, KEY); k.say('ne', 'small network', -5.85, 0, 0.56, GOOD); k.say('ad2', 'add', -5.75, 0, 1.2, KEY);
        F.a[i].forEach((v, j) => { if (f === 0 && w > 0.02) S.arcs.set(j, X(i, 1.5) + 0.35, X(j, 1.5) + 0.35, -1.95, v, { t, show: 1 }); else S.arcs.hide(j); });
        // the way round: a copy of the vector skips the step and is added after it
        [[0, 1], [2, 3]].forEach(([a, b], s) => { const za = FLOOR[a][0] + 0.15, zb = FLOOR[b][0] + 0.15, P = (q) => [x1 - 0.18 + 0.42 * Math.sin(Math.PI * q) ** 0.6, 0, mix(za, zb, q)]; S.skip[s].set(samples(0, 1, 36).flatMap(P)); const on = f === a && w < 1; S.bead[s].show(on); if (on) S.bead[s].set(...P(w)); });
        let m = 0; F.h.forEach((h, j) => h.forEach((v, c) => { const on = f === 2 || u > 3; S.hid.set(m++, X(j, 1.5) + 0.35 + (c - 1.5) * 0.3, 0, 0.2, 0.2, css(on && v > 0 ? GOOD : '--c-south'), 0.45, 0.08); })); S.hid.done(m);
        const best = F.a[i].indexOf(Math.max(...F.a[i])), unit = F.h[i].indexOf(Math.max(...F.h[i])), any = Math.max(...F.h[i]) > 0, o = F.out[i], top = o.map((v, c) => [v, c]).sort((a, b) => b[0] - a[0]).slice(0, 2).map((q) => FEATS[q[1]]);
        hud.set('a', [`“${SENTENCE[i]}” collects mostly from “${SENTENCE[best]}”, and adds it to itself`, 'Normalise: every vector is brought back to the same size', any ? `Small network: a unit lights up, “${HIDDEN[unit].name}”` : 'Small network: no unit lights up for this word', `At the end “${SENTENCE[i]}” is strongest in: ${top.join(', ')}`][f], 'good'); hud.set('b', `Six numbers for each word: ${FEATS.join(', ')}. Red above zero, blue below. Here they have names and are made by hand; in a trained model there are thousands, without names.`);
      },
      depth(S, t) {
        const L = R[state.skip], front = clamp((t - 0.4) / 6.5) * DEEP; let n = 0; SENTENCE.forEach((s, j) => S.tiles.set(j, s, X(j, 1.5) + 0.35, 0, -2.75, { w: 1.24, color: HUES[j], fade: 0.85, size: 14 })); for (let l = 0; l <= DEEP; l++) { const z = -2.3 + l * 0.86; for (let j = 0; j < N; j++) n = put(S, n, X(j, 1.5) + 0.35, z, l <= front ? L[l][j] : [0, 0, 0, 0, 0, 0], l <= front ? 1 : 0.03, 0.42); k.say(`l${l}`, l ? `block ${l}` : 'word vectors', -5.6, 0, z + 0.2); } S.cells.done(n);
        const l = Math.floor(front), A = alike(L[l]), xs = samples(0, DEEP, DEEP + 1); plots.alike.draw({ xlim: [0, DEEP], ylim: [-0.3, 1.05], cursor: front, series: [{ x: xs, y: xs.map((q) => alike(R.true[q])), color: GOOD, label: 'how alike the words are (1 = identical) vs number of blocks: with the add' }, { x: xs, y: xs.map((q) => alike(R.false[q])), color: BAD, dash: [5, 4], label: 'without' }] });
        hud.set('a', state.skip ? `After ${l} block${l === 1 ? '' : 's'} every word still has its own pattern (likeness ${fmt(A, 2)})` : `After ${l} block${l === 1 ? '' : 's'} the likeness is ${fmt(A, 2)}${A > 0.95 ? ': seven times the same word, everything is lost' : ''}`, A > 0.95 ? 'bad' : 'good'); hud.set('b', 'Each block here uses the same hand-made weights; in a real model each has its own. The short cut also lets the training signal reach the lower floors, which is why deep networks became possible.');
      },
      next(S, t) {
        const P = nextProbs('was', { T: state.T, k: state.k }), c = P.length, x = (j) => -4.5 + j * 1.29, r = random(state.seed * 977), step = 1.15, now = Math.min(TRY - 1, Math.floor(t / step)), f = t - now * step, U = Array.from({ length: TRY }, () => r()), W = 10.4, count = Array(c).fill(0), sx = (u) => -W / 2 + u * W; let n = 0, last = 0;
        U.slice(0, now + 1).forEach((u, j) => { last = P.findIndex((q) => q.w === pick(P, u)); if (j < now || f > 0.6) count[last]++; }); P.forEach((q, j) => { const h = Math.max(0.01, 2.9 * q.p); S.bars.set(n++, x(j), 0, 0.8, h, css(q.p ? HUES[(j + 1) % 7] : '--c-south'), -0.75); k.say(`p${j}`, q.p ? `${fmt(100 * q.p, 2)} %` : 'cut', x(j), 0, -0.75 + h + 0.2); k.say(`w${j}`, q.w, x(j), 0, -1, q.p ? '' : DIM); k.say(`c${j}`, count[j] ? `${'●'.repeat(count[j])}` : '', x(j), 0, -1.27, HUES[(j + 1) % 7]); }); S.base.set([-5.2, 0, -0.76, 5.2, 0, -0.76]);
        let x0 = -W / 2; P.forEach((q, j) => { S.bars.set(n++, x0 + q.p * W / 2, 0, Math.max(0.001, q.p * W - 0.03), 0.4, css(HUES[(j + 1) % 7]), -2.5); k.say(`s${j}`, q.p * W > 0.75 ? q.w : '', x0 + q.p * W / 2, -0.3, -2.3, 'white'); x0 += q.p * W; }); S.bars.done(n); const b = Math.min(1, f / 0.6); S.ball.set(sx(U[now]), -0.4, -1.98 + 0.55 * (1 - b * b)); k.say('q', '“The cat sat because it was …”', 0, 0, 2.75); k.say('g', b === 1 ? P[last].w : '', sx(U[now]), -0.4, -1.65, GOOD);
        hud.set('a', state.T < 0.35 || state.k === 1 ? `Almost always “${P[0].w}”: safe, and boring` : state.T > 2 && state.k > 5 ? `Even “Tuesday” gets ${fmt(100 * P.at(-1).p, 2)} %: surprising, and often nonsense` : `“${P[0].w}” is likeliest (${fmt(100 * P[0].p, 2)} %), but other words win too`, state.T > 2 && state.k > 5 ? 'bad' : 'good'); hud.set('b', `Chance = e^(score / T), divided by the total of the ${state.k} words kept. Scores: ${P.slice(0, 4).map((q) => `${q.w} ${fmt(q.z, 2)}`).join(', ')}…, made by hand. T = ${fmt(state.T, 2)}: small T sharpens the bars, large T flattens them.`);
      },
      write(S, t) {
        const G = generate(START, { T: state.T, k: state.k, seed: state.seed * 31, max: 9 }), step = 2, i = Math.min(G.steps.length - 1, Math.floor(t / step)), f = (t - i * step) / step, st = G.steps[i], shown = START.length + i + (f >= 0.95 ? 1 : 0), P = st.P, best = P.findIndex((q) => q.w === st.w), x = (j) => -4.5 + j * 1.29, per = 8, at = (j) => [-5.05 + (j % per) * 1.44, 2.5 - Math.floor(j / per) * 0.75]; let n = 0;
        G.out.forEach((w, j) => { if (j >= shown) { S.tiles.T[j].g.visible = false; return; } const [a, b] = at(j); S.tiles.set(j, w, a, 0, b, { w: 1.34, color: j < START.length ? DIM : MAIN, fade: 0.85, glow: j === shown - 1 ? 0.3 : 0.05, size: 14 }); }); S.tiles.hide(G.out.length); P.forEach((q, j) => { const on = f > 0.4 && j === best, h = Math.max(0.01, 2.5 * q.p * smooth(f / 0.25)); S.bars.set(n++, x(j), 0, 0.8, h, css(on ? GOOD : q.p ? KEY : '--c-south'), -2.35); k.say(`w${j}`, q.w === '.' ? 'full stop' : q.w, x(j), 0, -2.6, on ? GOOD : ''); k.say(`p${j}`, q.p ? `${fmt(100 * q.p, 2)} %` : '', x(j), 0, -2.35 + h + 0.2); }); for (let j = P.length; j < 9; j++) { k.say(`w${j}`, ''); k.say(`p${j}`, ''); } S.bars.done(n); S.base.set([-5.2, 0, -2.36, 5.2, 0, -2.36]);
        const u = smooth((f - 0.5) / 0.42), go = f > 0.45 && f < 0.95, [a, b] = at(START.length + i); if (go) S.fly.set(0, st.w, mix(x(best), a, u), -0.4, mix(-1.7, b, u), { w: 1.34, color: GOOD, fade: 0.95, glow: 0.3, size: 14 }); else S.fly.hide(); k.say('q', `after “${G.out[START.length + i - 1]}”:`, 0, 0, 0.75);
        hud.set('a', G.out.slice(0, shown).join(' ').replace(' .', '.'), 'good'); hud.set('b', 'Each new word is read together with all the ones before it. In this toy the scores depend only on the last word and are made by hand; a transformer uses attention to weigh the whole text, which is why it remembers that the story is about a cat.');
      },
    };
    return C.run(draw, { flow: 13, depth: 9, next: 9.8, write: 18 });
  },
};
