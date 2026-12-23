// What the control topics share: a cart on wheels, a dashpot, a flag to reach, and a standing panel that holds a
// complex plane (or any pair of numbers) with its poles and zeros. Built on the kit; the viewer looks along +y.
const TAU = 2 * Math.PI;
export const cpx = (fmt) => ([x, y]) => (Math.abs(y) < 1e-6 ? fmt(x) : `${fmt(x)} ± ${fmt(Math.abs(y))}j`);

// set(x, y, z of the ground): the wheels roll with x
export function createCart(k, { parent, color = '--c-B', w = 1.5, h = 0.55, d = 0.9, r = 0.2, ghost = 1 } = {}) {
  const g = k.group(parent), body = k.block({ parent: g, size: [w, d, h], color, metal: 0.25 }), deck = k.block({ parent: g, size: [w * 0.55, d * 0.7, h * 0.35], color: '--c-ref', metal: 0.3 }), wheels = [-1, 1].flatMap((a) => [-1, 1].map((b) => ({ a, b, m: k.disc({ parent: g, r, h: 0.1, color: '--c-south', metal: 0.5 }), dot: k.ball({ parent: g, r: r * 0.24, color: '--c-ref', shadow: 0 }) })));
  body.set(0, 0, r + h / 2); deck.set(-w * 0.08, 0, r + h * 1.17); if (ghost < 1) for (const o of [body, deck, ...wheels.map((v) => v.m), ...wheels.map((v) => v.dot)]) o.fade(ghost);
  return { group: g, body, top: r + h, show(on) { g.visible = on; }, set(x, y, z, roll = x) { g.visible = true; g.position.set(x, y, z); for (const { a, b, m, dot } of wheels) { const q = -roll / r, cx = a * w * 0.32, cy = b * (d / 2 + 0.03); m.set(cx, cy, r); dot.set(cx + 0.62 * r * Math.cos(q), cy + b * 0.055, r + 0.62 * r * Math.sin(q)); } } };
}

// a cylinder with its piston, between two points on one line
export function createDamper(k, { parent, r = 0.13 } = {}) {
  const tube = k.rod({ parent, r, color: '--c-ref', metal: 0.4 }), rod = k.rod({ parent, r: r * 0.36, color: '--c-south', metal: 0.6 });
  return { set(a, b) { const m = a.map((v, i) => v + (b[i] - v) * 0.5); tube.between(a, m); rod.between(a, b); } };
}

export function createFlag(k, { parent, color = '--c-v', h = 1.5 } = {}) {
  const pole = k.rod({ parent, r: 0.03, color: '--c-south' }), cloth = k.block({ parent, size: [0.5, 0.03, 0.32], color });
  return { show(on) { pole.show(on); cloth.show(on); }, set(x, y, z) { pole.between([x, y, z], [x, y, z + h]); cloth.set(x + 0.26, y, z + h - 0.17); } };
}

// a plane standing at y: place({ x, z: where its origin is, u: size of one unit, re: [a, b], im: [a, b] }).
// `half` tints the unstable half plane, `disc` the inside of the unit circle
export function createPlane(k, { parent, id = 'pl', half = true, disc = false } = {}) {
  const back = k.box({ parent, color: '--ink-dim', opacity: 0.05 }), bad = k.box({ parent, color: '--c-north', opacity: 0.13 }), grid = k.curve({ parent, max: 80, width: 1, color: '--line' }), axes = k.curve({ parent, max: 2, width: 1.6, color: '--ink-dim' }), circle = k.curve({ parent, max: 100, width: 1.8, color: '--ink-dim' });
  const X = Array.from({ length: 6 }, () => k.curve({ parent, max: 2, width: 4, color: '--c-I' })), old = k.curve({ parent, max: 24, width: 2, color: '--c-ref' }), O = k.curve({ parent, max: 80, width: 2.6, color: '--c-v' });
  let c = { x: 0, y: 0, z: 0, u: 1, re: [-5, 1], im: [-3, 3] }; const at = (re, im, dy = 0) => [c.x + c.u * re, c.y - dy, c.z + c.u * im], inside = ([a, b]) => a > c.re[0] && a < c.re[1] && b > c.im[0] && b < c.im[1];
  const cross = ([a, b], s = 0.11) => { const [x, y, z] = at(a, b, 0.03); return [x - s, y, z - s, x + s, y, z + s, x - s, y, z + s, x + s, y, z - s]; };
  return { at, inside, place(o, { step = 1, title = ['σ', 'jω'] } = {}) {
    c = { ...c, ...o }; const [a, b] = c.re, [p, q] = c.im, g = []; for (let v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) g.push(...at(v, p), ...at(v, q)); for (let v = Math.ceil(p / step) * step; v <= q + 1e-9; v += step) g.push(...at(a, v), ...at(b, v)); grid.segments(g);
    axes.segments([...at(a, 0, 0.01), ...at(b, 0, 0.01), ...at(0, p, 0.01), ...at(0, q, 0.01)]); back.set(c.x + c.u * a, c.x + c.u * b, c.y + 0.02, c.y + 0.05, c.z + c.u * p, c.z + c.u * q); if (half && b > 0) bad.set(c.x, c.x + c.u * b, c.y + 0.005, c.y + 0.015, c.z + c.u * p, c.z + c.u * q); else bad.show(false);
    circle.set(disc ? Array.from({ length: 97 }, (_, i) => at(Math.cos(TAU * i / 96), Math.sin(TAU * i / 96), 0.015)).flat() : []); k.say(`${id}x`, title[0], ...at(b, 0).map((v, i) => v + [0.22, 0, 0][i])); k.say(`${id}y`, title[1], ...at(0, q).map((v, i) => v + [0, 0, 0.22][i]));
    if (half) { k.say(`${id}s`, 'dies out', ...at(a / 2, p).map((v, i) => v + [0, 0, -0.22][i])); k.say(`${id}u`, 'grows', ...at(b / 2, p).map((v, i) => v + [0.1, 0, -0.22][i]), '--c-north'); }
  }, poles(P, col = '--c-I') { X.forEach((x, i) => { x.segments(P[i] && inside(P[i]) ? cross(P[i]) : []); x.color(col); }); }, ghosts(P) { old.segments(P.filter(inside).flatMap((p) => cross(p, 0.08))); }, zeros(P) { O.segments(P.filter(inside).flatMap(([a, b]) => { const [x, y, z] = at(a, b, 0.03), s = []; for (let i = 0; i < 20; i++) for (const j of [i, i + 1]) s.push(x + 0.12 * Math.cos(TAU * j / 20), y, z + 0.12 * Math.sin(TAU * j / 20)); return s; })); } };
}
