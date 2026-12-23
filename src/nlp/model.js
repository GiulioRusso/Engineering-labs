// A toy language model whose every number can be read: byte-pair encoding learned from a tiny text, word vectors with
// named entries, attention with hand-made matrices, sinusoidal positions, one transformer block, and next-word scores.
// The arithmetic is the real one; the weights are made by hand, not trained. Pure, no DOM.
export const SENTENCE = ['The', 'cat', 'sat', 'because', 'it', 'was', 'tired'];

export const softmax = (z, T = 1) => { const m = Math.max(...z), e = z.map((v) => Math.exp((v - m) / T)), s = e.reduce((a, b) => a + b, 0); return e.map((v) => v / s); };
export const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
export const matVec = (M, x) => M.map((r) => dot(r, x));
export const cosine = (a, b) => dot(a, b) / (Math.hypot(...a) * Math.hypot(...b) || 1);

// ---- byte-pair encoding: count neighbouring pieces, join the commonest pair, repeat
export const CORPUS = { the: 9, cat: 6, sat: 5, it: 6, was: 5, because: 4, tired: 4, a: 4, mat: 2, rat: 2, tire: 2, red: 2, be: 3, cause: 2, us: 2, ness: 2, nap: 2, un: 2 };
export function learnBpe(words, n) {
  const W = Object.entries(words).map(([w, c]) => ({ p: [...w], c })), merges = [];
  while (merges.length < n) {
    const cnt = new Map(); for (const { p, c } of W) for (let i = 0; i + 1 < p.length; i++) { const k = `${p[i]} ${p[i + 1]}`; cnt.set(k, (cnt.get(k) || 0) + c); }
    let best = null, top = 1; for (const [k, c] of cnt) if (c > top) { top = c; best = k; } if (!best) break; // ties: the pair met first
    const [a, b] = best.split(' '); merges.push({ a, b, count: top }); for (const w of W) w.p = join(w.p, a, b);
  }
  return merges;
}
const join = (p, a, b) => { const o = []; for (let i = 0; i < p.length; i++) if (p[i] === a && p[i + 1] === b) { o.push(a + b); i++; } else o.push(p[i]); return o; };
export const encode = (word, merges) => merges.reduce((p, { a, b }) => join(p, a, b), [...word.toLowerCase()]);
// the vocabulary: single letters first, then every joined piece in the order it was learned
export const vocabulary = (merges) => [...'abcdefghijklmnopqrstuvwxyz', ...merges.map((m) => m.a + m.b)];

// ---- word vectors in three dimensions: how alive, how much a doing, how much about time or rest
export const SPACE = { // [living being, action, state]
  cat: [0.95, 0.05, 0.1], dog: [0.9, 0.12, 0.02], kitten: [0.85, 0.02, 0.42], puppy: [0.8, 0.09, 0.34], lion: [0.8, 0.28, 0.06],
  sat: [0.12, 0.72, 0.3], ran: [0.15, 0.98, 0.0], jumped: [0.1, 0.92, 0.1], slept: [0.2, 0.62, 0.52],
  tired: [0.2, 0.12, 0.95], sleepy: [0.24, 0.16, 0.86], happy: [0.3, 0.05, 0.78], it: [0.5, 0.02, 0.2], he: [0.66, 0.04, 0.2],
  the: [0.02, 0.02, 0.06], because: [0.0, 0.16, 0.08], was: [0.02, 0.4, 0.4], tuesday: [0.0, 0.0, 0.3], chair: [0.22, 0.02, 0.02],
};
export const nearest = (w, n = 3, skip = [w], v = SPACE[w]) => Object.keys(SPACE).filter((q) => !skip.includes(q)).map((q) => ({ w: q, d: Math.hypot(...SPACE[q].map((x, i) => x - v[i])) })).sort((a, b) => a.d - b.d).slice(0, n);
export const analogy = (a, b, c) => { const v = SPACE[b].map((x, i) => x - SPACE[a][i] + SPACE[c][i]); return { v, best: nearest('', 1, [a, b, c], v)[0] }; };

// ---- the vectors the transformer works on: six entries with a name
export const FEATS = ['thing', 'living', 'stands for', 'action', 'state', 'link'];
export const VEC = { the: [0.1, 0, 0, 0, 0, 1], cat: [1, 1, 0, 0, 0, 0], sat: [0, 0.2, 0, 1, 0.1, 0], because: [0, 0, 0, 0.1, 0.1, 1], it: [0.3, 0.2, 1, 0, 0, 0], was: [0, 0, 0, 0.6, 0.4, 0.2], tired: [0, 0.4, 0, 0, 1, 0] };
export const vec = (w) => VEC[w.toLowerCase()];

// ---- head 1, meaning. A query says what a word is looking for, a key what it has to offer:
// [a thing to be about, an action, a state, a link]
export const ASKS = ['a thing', 'an action', 'a state', 'a link'];
export const WQ = [[0.4, 0.4, 2.7, 1.3, 2.3, 1.2], [1.0, 0.8, 0, 0.2, 0, 1.0], [0.4, 0.4, 1.2, 0.5, 0.6, 0.4], [0, 0, 0, 0, 0, 0.2]];
export const WK = [[1.6, 1.0, 0.3, 0, 0, 0], [0, 0, 0, 1.6, 0, 0], [0, 0, 0, 0, 1.6, 0], [0, 0, 0, 0, 0, 1.2]];
// scores q·k / √d, softmax over the words; `causal`: a word may only look at itself and backwards
export function attend(Q, K, { causal = false } = {}) { const s = Math.sqrt(Q[0].length); return Q.map((q, i) => { const z = K.map((k, j) => (causal && j > i ? -Infinity : dot(q, k) / s)); return { z, a: softmax(z) }; }); }
export function meaning(X, opt) { const Q = X.map((x) => matVec(WQ, x)), K = X.map((x) => matVec(WK, x)), A = attend(Q, K, opt); return { Q, K, z: A.map((r) => r.z), a: A.map((r) => r.a) }; }

// ---- positions: pairs of sine and cosine, each pair slower than the one before
export const RATES = [1.1, 0.55, 0.275, 0.1375];
export const position = (p) => RATES.flatMap((w) => [Math.sin(w * p), Math.cos(w * p)]);
// a matrix that turns the position vector of p into that of p + d, the same for every p
export const shift = (d) => RATES.flatMap((w, i) => { const c = Math.cos(w * d), s = Math.sin(w * d), r = [Array(8).fill(0), Array(8).fill(0)]; r[0][2 * i] = c; r[0][2 * i + 1] = s; r[1][2 * i] = -s; r[1][2 * i + 1] = c; return r; });
// head 2, the word just before: it asks for the position p − 1. Without positions every word looks the same to it
export function neighbour(n, { on = true, gain = 9, d = -1 } = {}) { const S = shift(d), P = Array.from({ length: n }, (_, p) => (on ? position(p) : Array(8).fill(0))), Q = P.map((x) => matVec(S, x).map((v) => v * gain)), A = attend(Q, P); return { z: A.map((r) => r.z), a: A.map((r) => r.a) }; }

// ---- one transformer block: attention, add, normalise, a small network, add, normalise
export const norm = (x) => { const m = x.reduce((a, b) => a + b, 0) / x.length, s = Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / x.length) || 1; return x.map((v) => (v - m) / s); };
// the small network: each hidden unit fires for one combination, then writes into the vector
export const HIDDEN = [{ name: 'a word that stands for something alive', w: [0, 1, 1, 0, 0, 0], b: -0.9, out: [0.5, 0.5, 0, 0, 0, 0] }, { name: 'something alive with a state', w: [0, 1, 0, 0, 1, 0], b: -0.9, out: [0, 0.3, 0, 0, 0.4, 0] }, { name: 'something that acts', w: [1, 0, 0, 1, 0, 0], b: -0.9, out: [0, 0, 0, 0.4, 0, 0] }, { name: 'only a link', w: [-0.5, -0.5, 0, 0, 0, 1], b: -0.6, out: [0, 0, 0, 0, 0, 0.3] }];
export function feedForward(x) { const h = HIDDEN.map((u) => Math.max(0, dot(u.w, x) + u.b)); return { h, y: x.map((_, i) => HIDDEN.reduce((s, u, j) => s + h[j] * u.out[i], 0)) }; }
const OUT = 0.4; // how much of what was collected is added to a word
export function block(X, { skip = true } = {}) {
  const { a } = meaning(X), mixed = a.map((r) => X[0].map((_, i) => OUT * r.reduce((s, w, j) => s + w * X[j][i], 0))), add1 = mixed.map((m, i) => m.map((v, k) => v + (skip ? X[i][k] : 0))), n1 = add1.map(norm), ff = n1.map(feedForward), add2 = ff.map((f, i) => f.y.map((v, k) => v + (skip ? n1[i][k] : 0))), out = add2.map(norm);
  return { a, mixed, add1, n1, h: ff.map((f) => f.h), ff: ff.map((f) => f.y), add2, out };
}
export function layers(X, n, opt) { const R = [X.map(norm)]; for (let i = 0; i < n; i++) R.push(block(R[i], opt).out); return R; }

// ---- the next word: scores that depend on the last word, made by hand
const FEEL = { tired: 3.0, hungry: 2.4, sleepy: 2.0, warm: 1.7, happy: 1.4, cold: 1.0, raining: 0, Tuesday: -1.5 }, AFTER = { '.': 2.6, and: 2.1, but: 1.2, again: 0.7, the: -1.2, Tuesday: -2 }, DO = { slept: 2.4, purred: 2.1, ate: 1.6, ran: 0.9, was: 0.6, sang: -0.4 };
const NEXT = { was: FEEL, and: { ...DO, it: 1.4 }, but: { it: 2.8, slept: 0.8, happy: 0.6, purred: 0.3 }, it: { was: 2.4, ...DO }, again: { '.': 3, and: 1.4 } };
for (const w of Object.keys(FEEL)) NEXT[w] = AFTER; for (const w of ['slept', 'purred', 'ate', 'ran', 'sang']) NEXT[w] = { '.': 2.8, and: 1.6, again: 1.2, but: 0.7, Tuesday: -1.8 };
NEXT.was = FEEL;
export const nextScores = (last) => Object.entries(NEXT[last] || AFTER).sort((a, b) => b[1] - a[1]).map(([w, z]) => ({ w, z }));
// temperature divides the scores, top-k keeps only the k best
export function nextProbs(last, { T = 1, k = 8 } = {}) { const S = nextScores(last), p = softmax(S.slice(0, k).map((s) => s.z), T); return S.map((s, i) => ({ ...s, p: i < k ? p[i] : 0 })); }
export const pick = (P, r) => { let s = 0; for (const q of P) { s += q.p; if (r < s) return q.w; } return P.filter((q) => q.p > 0).at(-1).w; };
export const random = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export function generate(prompt, { T = 1, k = 8, seed = 1, max = 12 } = {}) { const r = random(seed), out = [...prompt], steps = []; while (steps.length < max) { const P = nextProbs(out.at(-1), { T, k }), u = r(), w = pick(P, u); steps.push({ P, u, w }); out.push(w); if (w === '.') break; } return { out, steps }; }
