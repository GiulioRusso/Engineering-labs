// Lit circuits: solid parts joined by wires, with charges running along them. A drawing in one plane, seen with the
// `flat` camera; points are [x, z]. Drawn again on every frame:
//   const c = createCircuit(k, { parent: g }); c.begin(); c.resistor([0, 1], [0, -1], 'R', { heat: 0.5 }).flow(path, shift); c.end();
// A wire can carry a voltage u from 0 (blue) to 1 (red): one colour all along a wire, a change of colour across a part.
import * as THREE from 'three';
import { clamp } from './kit.js';

const TAU = 2 * Math.PI, Y = new THREE.Vector3(0, 1, 0);

// a soft round glow, bright in the middle; it faces the viewer of the flat camera
let glowT; const glowTexture = () => {
  if (glowT) return glowT; const n = 64, a = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const r = Math.hypot(i - 31.5, j - 31.5) / 32, q = 4 * (j * n + i); a[q] = a[q + 1] = a[q + 2] = 255; a[q + 3] = 255 * Math.max(0, 1 - r) ** 2; }
  glowT = new THREE.DataTexture(a, n, n); glowT.magFilter = THREE.LinearFilter; glowT.needsUpdate = true; return glowT;
};

export function createCircuit(k, { parent, id = 'cc', tubes = 1600, balls = 700, blocks = 80, depth = 0.5 } = {}) {
  const g = k.group(parent), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), D = new THREE.Vector3(), I = new THREE.Quaternion(), cache = {};
  const col = (c) => (c.isColor ? c : (cache[c] ??= new THREE.Color(c.startsWith('--') ? k.css(c) : c))), blend = (a, b, u) => new THREE.Color().copy(col(a)).lerp(col(b), clamp(u));
  k.keep({ theme() { for (const c in cache) delete cache[c]; } });
  const pool = (geo, n, basic) => { const m = new THREE.InstancedMesh(geo, basic ? new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, opacity: 0.75, depthWrite: false }) : new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.15 }), n); m.frustumCulled = false; for (let i = 0; i < n; i++) m.setColorAt(i, col('#888')); m.count = 0; g.add(m); let i = 0;
    return { m, start() { i = 0; }, put(c) { if (i >= n) return; m.setMatrixAt(i, M); m.setColorAt(i++, col(c)); }, done() { m.count = i; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; } }; };
  const T = pool(new THREE.CylinderGeometry(1, 1, 1, 14), tubes), B = pool(new THREE.SphereGeometry(1, 18, 12), balls), X = pool(new THREE.BoxGeometry(1, 1, 1), blocks), K = pool(new THREE.CylinderGeometry(0, 1, 1, 28), 24), H = pool(new THREE.PlaneGeometry(2, 2).rotateX(Math.PI / 2), 40, true), pools = [T, B, X, K, H]; H.m.userData.noFit = true;
  const ink = k.curve({ parent: g, max: 900, width: 2.4, color: '--ink' }), field = k.curve({ parent: g, max: 1200, width: 1.8, color: '--c-B' }); field.object.userData.noFit = true; let lines = [], loops = [], nl = 0, was = 0;
  // solids from 3-D points
  const tube = (a, b, r, c, p = T) => { D.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = D.length(); if (L < 1e-5) return; Q.setFromUnitVectors(Y, D.normalize()); M.compose(P.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), Q, S.set(r, L, r)); p.put(c); };
  const ball = (p, r, c, q = B) => { M.compose(P.set(...p), I.identity(), S.setScalar(r)); q.put(c); }, block = (p, w, d, h, c, a = 0) => { M.compose(P.set(...p), Q.setFromAxisAngle(Y, -a), S.set(w, d, h)); X.put(c); };
  const at3 = ([x, z], y = 0) => [x, y, z], W = 0.045;
  // a frame along a → b: at(distance along, to the left)
  const frame = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1, ux = dx / len, uz = dz / len; return { len, ang: Math.atan2(uz, ux), upright: Math.abs(uz) > Math.abs(ux), at: (s, d = 0) => [a[0] + ux * s - uz * d, a[1] + uz * s + ux * d] }; };
  const volt = (u) => (u == null ? '--c-ref' : u < 0.5 ? blend('--c-B', '--c-ref', u * 2 * 0.75) : blend('--c-ref', '--c-north', 0.25 + (u - 0.5) * 1.5));
  const say = (t, x, z, c = '', ax = 0.5) => { if (t) k.say(`${id}${nl++}`, t, x, -depth, z, c, ax); };
  // the name of a part: above a lying one, beside an upright one (side 1: right, −1: left)
  const tag = (F, t, off, side = 1, c = '') => { if (!t) return; const m = F.at(F.len / 2); if (F.upright) say(t, m[0] + side * (off + 0.12), m[1], c, side > 0 ? 0 : 1); else say(t, m[0], m[1] + side * (off + 0.12), c); };
  const leads = (F, half, a, b, { u0, u1 } = {}) => { const m = F.len / 2; tube(at3(a), at3(F.at(m - half)), W, volt(u0)); tube(at3(F.at(m + half)), at3(b), W, volt(u1 ?? u0)); };
  const cyc = (c, r, y, n = 28) => { for (let i = 0; i < n; i++) for (const j of [i, i + 1]) lines.push(c[0] + r * Math.cos(TAU * j / n), y, c[1] + r * Math.sin(TAU * j / n)); }, stroke = (pts, y = -depth * 0.62) => { for (let i = 1; i < pts.length; i++) lines.push(pts[i - 1][0], y, pts[i - 1][1], pts[i][0], y, pts[i][1]); };
  const api = {
    group: g, tube, ball, block, blend, volt, say, halo: (p, r, c) => ball(p, r, c, H),
    begin() { pools.forEach((p) => p.start()); lines = []; loops = []; nl = 0; return api; },
    end() { pools.forEach((p) => p.done()); ink.segments(lines); field.segments(loops); for (let i = nl; i < was; i++) k.say(`${id}${i}`, ''); was = nl; return api; },
    show(on) { g.visible = on; if (!on) { for (let i = 0; i < was; i++) k.say(`${id}${i}`, ''); was = 0; } },
    stroke(...pts) { stroke(pts); return api; },
    wire(pts, u, r = W) { const c = typeof u === 'string' ? u : volt(u); pts.forEach((p, i) => { ball(at3(p), r, c); if (i) tube(at3(pts[i - 1]), at3(p), r, c); }); return api; },
    dot(p, u) { ball(at3(p), 0.1, volt(u)); return api; },
    text(t, x, z, c, ax) { say(t, x, z, c, ax); return api; },
    // heat: 0 cold … 1 glowing
    resistor(a, b, name = '', { heat = 0, side, color, u0, u1, r = 0.17, half = 0.42 } = {}) {
      const F = frame(a, b), m = F.len / 2, h = Math.min(half, m * 0.8), c = color ?? blend('--c-ref', heat > 0.5 ? '--c-north' : '--c-I', heat > 0.5 ? 1 : heat * 2); leads(F, h, a, b, { u0, u1 });
      tube(at3(F.at(m - h)), at3(F.at(m + h)), r, c); for (const s of [-1, 1]) tube(at3(F.at(m + s * (h - 0.1))), at3(F.at(m + s * h)), r * 1.22, c); for (const s of [-0.35, 0, 0.35]) tube(at3(F.at(m + s * h - 0.025)), at3(F.at(m + s * h + 0.025)), r * 1.03, '--c-south');
      if (heat > 0.03) for (const s of [-0.5, 0.5]) ball(at3(F.at(m + s * h), 0.25), r * 2 + 0.75 * heat, heat > 0.5 ? '--c-north' : '--c-I', H); tag(F, name, r * 1.25 + 0.06, side); return api;
    },
    lamp(a, b, name = '', { glow = 0, side, u0, u1, r = 0.34 } = {}) { const F = frame(a, b), m = F.len / 2, c = at3(F.at(m)); leads(F, r * 0.85, a, b, { u0, u1 }); ball(c, r, blend('--c-ref', '--c-E', 0.15 + glow)); if (glow > 0.02) { const q = at3(F.at(m), 0.4); ball(q, r * (1.6 + 2.6 * glow), '--c-E', H); ball(q, r * (1.4 + 1.2 * glow), '--c-E', H); } tag(F, name, r, side); return api; },
    // q: −1 … 1, the charge on the plate at a
    capacitor(a, b, name = '', { q = 0, side, u0, u1, w = 0.55, gap = 0.16, n = 7 } = {}) {
      const F = frame(a, b), m = F.len / 2; leads(F, gap, a, b, { u0, u1 }); for (const s of [-1, 1]) block(at3(F.at(m + s * gap)), 0.07, 0.75, 2 * w, s < 0 ? volt(u0) : volt(u1 ?? u0), F.ang);
      const N = Math.round(Math.abs(q) * n); for (let i = 0; i < N; i++) { const d = ((i + 0.5) / N - 0.5) * 2 * w * 0.92; for (const s of [-1, 1]) ball(at3(F.at(m + s * (gap - 0.065), d), -0.4), 0.055, s * q < 0 ? '--c-north' : '--c-B'); const [e, f] = [F.at(m - gap + 0.12, d), F.at(m + gap - 0.12, d)]; loops.push(e[0], -0.42, e[1], f[0], -0.42, f[1]); }
      tag(F, name, w, side); return api;
    },
    // i: −1 … 1, how strong its magnetic field is drawn
    inductor(a, b, name = '', { i = 0, side, u0, u1, turns = 6, r = 0.2, half = 0.5 } = {}) {
      const F = frame(a, b), m = F.len / 2, h = Math.min(half, m * 0.85), n = turns * 12; leads(F, h, a, b, { u0, u1 }); let q = null;
      for (let j = 0; j <= n; j++) { const t = TAU * turns * j / n, p = at3(F.at(m - h + 2 * h * j / n, r * Math.sin(t)), -r * Math.cos(t)); if (q) tube(q, p, 0.042, '--c-I'); q = p; }
      const g0 = Math.min(1, Math.abs(i)); if (g0 > 0.04) for (const s of [-1, 1]) for (const z of [0.55, 1]) { const A = h * (0.75 + 0.45 * z) * (0.4 + 0.6 * g0), C = 0.5 * z * g0, n2 = 26; for (let j = 0; j < n2; j++) for (const e of [j, j + 1]) { const f = F.at(m + A * Math.cos(TAU * e / n2), s * (0.12 + 0.6 * C * (1 + Math.sin(TAU * e / n2)))); loops.push(f[0], 0.3, f[1]); } }
      tag(F, name, r + 0.06 + 0.35 * g0, side); return api;
    },
    // a battery from − (a) to + (b), or an alternating source; swing −1 … 1 tells which end is + now
    source(a, b, name = '', { ac = false, swing, side = -1, u0, u1, r = 0.36 } = {}) {
      const F = frame(a, b), m = F.len / 2, c = F.at(m);
      if (ac) { leads(F, r, a, b, { u0, u1 }); tube([c[0], 0.2, c[1]], [c[0], -0.2, c[1]], r, swing == null ? '--c-B' : blend('--c-B', '--c-north', 0.5 + swing / 2)); cyc(c, r, -0.21); stroke(Array.from({ length: 17 }, (_, i) => [c[0] + r * 0.62 * (i / 8 - 1), c[1] + r * 0.36 * Math.sin(TAU * i / 16)]), -0.22); } else { const h = Math.min(0.5, m * 0.8); leads(F, h, a, b, { u0, u1 }); tube(at3(F.at(m - h)), at3(F.at(m + h * 0.3)), 0.26, '--c-south'); tube(at3(F.at(m + h * 0.3)), at3(F.at(m + h - 0.08)), 0.26, '--c-I'); tube(at3(F.at(m + h - 0.08)), at3(F.at(m + h)), 0.1, '--c-ref'); say('+', ...F.at(m + h * 0.6), 'white'); say('−', ...F.at(m - h * 0.5), 'white'); }
      tag(F, name, ac ? r : 0.26, side); return api;
    },
    // open: 0 blocks … 1 conducts
    diode(a, b, name = '', { open = 0, kind = 'diode', side, u0, u1, r = 0.27, color = '--c-v' } = {}) {
      const F = frame(a, b), m = F.len / 2, c = blend('--c-ref', color, open); leads(F, r * 0.9, a, b, { u0, u1 }); tube(at3(F.at(m - r)), at3(F.at(m + r * 0.8)), r, c, K); block(at3(F.at(m + r * 0.95)), 0.08, r * 1.7, 2 * r, c, F.ang);
      if (kind === 'zener') for (const s of [-1, 1]) block(at3(F.at(m + r * 0.95 + s * 0.07, s * r)), 0.18, r, 0.07, c, F.ang); if (open > 0.05 || kind === 'led') ball(at3(F.at(m), 0.3), r * (kind === 'led' ? 1.4 + 3 * open : 1 + 1.6 * open), color, H); tag(F, name, r, side); return api;
    },
    switch(a, b, closed, name = '', { u0, u1, side } = {}) { const F = frame(a, b), L = F.len, h = L * 0.3, m = L / 2; leads(F, h, a, b, { u0, u1 }); const p = at3(F.at(m - h)), e = at3(closed ? F.at(m + h) : F.at(m + h * 0.6, h * 1.3)); ball(p, 0.08, '--c-south'); ball(at3(F.at(m + h)), 0.08, '--c-south'); tube(p, e, 0.055, closed ? '--c-v' : '--c-north'); tag(F, name, 0.2, side); return api; },
    ground([x, z]) { tube([x, 0, z], [x, 0, z - 0.2], W, '--c-B'); [0.26, 0.17, 0.08].forEach((w, i) => tube([x - w, 0, z - 0.2 - 0.09 * i], [x + w, 0, z - 0.2 - 0.09 * i], 0.032, '--c-B')); return api; },
    supply([x, z], name = '', u = 1) { tube([x, 0, z], [x, 0, z + 0.22], W, volt(u)); tube([x - 0.24, 0, z + 0.22], [x + 0.24, 0, z + 0.22], 0.05, volt(u)); say(name, x, z + 0.44, '--c-north'); return api; },
    // transistors: a round body with its sign on it; on: 0 … 1. They return where their legs end
    npn([x, z], name = '', { on = 0, side = 1, r = 0.46 } = {}) { tube([x, 0.18, z], [x, -0.18, z], r, blend('--panel', '--c-v', 0.12 + 0.6 * on)); cyc([x, z], r, -0.19); const y = -0.2, s = r / 0.46; stroke([[x - r, z], [x - 0.14 * s, z]], y); stroke([[x - 0.14 * s, z - 0.24 * s], [x - 0.14 * s, z + 0.24 * s]], y); stroke([[x - 0.14 * s, z + 0.09 * s], [x + 0.16 * s, z + 0.27 * s], [x + 0.16 * s, z + r]], y); stroke([[x - 0.14 * s, z - 0.09 * s], [x + 0.16 * s, z - 0.27 * s], [x + 0.16 * s, z - r]], y); stroke([[x + 0.02 * s, z - 0.27 * s], [x + 0.16 * s, z - 0.27 * s], [x + 0.1 * s, z - 0.13 * s]], y); say(name, x + side * (r + 0.12), z, '', side > 0 ? 0 : 1); return { B: [x - r, z], C: [x + 0.16 * s, z + r], E: [x + 0.16 * s, z - r] }; },
    mos([x, z], name = '', { on = 0, p = false, side = 1, r = 0.46 } = {}) { tube([x, 0.18, z], [x, -0.18, z], r, blend('--panel', p ? '--c-F' : '--c-v', 0.12 + 0.6 * on)); cyc([x, z], r, -0.19); const y = -0.2, s = r / 0.46; if (p) cyc([x - 0.26 * s, z], 0.06 * s, y, 14); stroke([[x - r, z], [x - (p ? 0.32 : 0.2) * s, z]], y); stroke([[x - 0.2 * s, z - 0.22 * s], [x - 0.2 * s, z + 0.22 * s]], y); if (on > 0.5) stroke([[x - 0.09 * s, z - 0.25 * s], [x - 0.09 * s, z + 0.25 * s]], y); else for (const q of [-0.18, 0, 0.18]) stroke([[x - 0.09 * s, z + (q - 0.055) * s], [x - 0.09 * s, z + (q + 0.055) * s]], y); for (const q of [-1, 1]) stroke([[x - 0.09 * s, z + q * 0.18 * s], [x + 0.16 * s, z + q * 0.18 * s], [x + 0.16 * s, z + q * r]], y); say(name, x + side * (r + 0.12), z, '', side > 0 ? 0 : 1); return { G: [x - r, z], D: [x + 0.16 * s, z + (p ? -r : r)], S: [x + 0.16 * s, z + (p ? r : -r)] }; },
    // an op-amp: a wedge with its two inputs on the left
    opamp([x, z], s = 0.9, { flip = false } = {}) { for (let i = 0; i < 24; i++) { const u = (i + 0.5) / 24; block([x - s + 2 * s * u, 0, z], 2 * s / 24 + 0.004, 0.35, 2 * s * (1 - u), blend('--panel', '--c-B', 0.35)); } stroke([[x - s, z + s], [x - s, z - s], [x + s, z], [x - s, z + s]], -0.19); const q = flip ? -1 : 1; say('−', x - s + 0.2, z + q * s * 0.45, 'white'); say('+', x - s + 0.2, z - q * s * 0.45, 'white'); return { inN: [x - s, z + q * s * 0.45], inP: [x - s, z - q * s * 0.45], out: [x + s, z] }; },
    // a logic gate that turns 1 into 0: a cone with a ball at its tip, pointing right (dir 1) or left; u: colour of what comes out
    gate([x, z], dir = 1, u, s = 0.36) { tube([x - dir * s, 0, z], [x + dir * s, 0, z], s, volt(u), K); ball([x + dir * (s + 0.08), 0, z], 0.09, volt(u)); return { in: [x - dir * s, z], out: [x + dir * (s + 0.16), z] }; },
    box([x, z], w, h, name = '', color = '--c-B') { block([x, 0, z], w, 0.35, h, blend('--panel', color, 0.4)); stroke([[x - w / 2, z - h / 2], [x + w / 2, z - h / 2], [x + w / 2, z + h / 2], [x - w / 2, z + h / 2], [x - w / 2, z - h / 2]], -0.19); say(name, x, z, 'white'); return api; },
    // charges along a path, moved on by `shift`; size and colour as wanted. `lag` holes: none
    flow(pts, shift, { sp = 0.4, r = 0.085, color = '--c-E' } = {}) {
      const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const L = cum.at(-1); if (L < 0.05) return api; let j = 0;
      const n = Math.max(1, Math.round(L / sp)), st = L / n; for (let i = 0, d = ((shift % st) + st) % st; i < n; i++, d += st) { while (j < pts.length - 2 && cum[j + 1] < d) j++; const u = (d - cum[j]) / (cum[j + 1] - cum[j] || 1); ball([pts[j][0] + u * (pts[j + 1][0] - pts[j][0]), -0.1, pts[j][1] + u * (pts[j + 1][1] - pts[j][1])], r, color); } return api;
    },
  };
  return api;
}

// a small screen that shows a signal: set(x, z of its middle, w, h, [[ys −1 … 1, colour], …], { title, now 0–1 })
export function createScope(k, { parent, id, n = 2, max = 500 } = {}) {
  const b = k.box({ parent, color: '--ink-dim', opacity: 0.1 }), zero = k.curve({ parent, max: 1, width: 1, color: '--ink-dim' }), L = Array.from({ length: n }, () => k.curve({ parent, max, width: 2.6 })), p = k.ball({ parent, r: 0.09, color: '--accent', shadow: 0 });
  return { show(on) { b.show(on); zero.object.visible = on; L.forEach((l) => { l.object.visible = on; }); p.show(on); if (!on) k.say(id, ''); }, set(x, z, w, h, sig, { title = '', now = null, y = 0 } = {}) {
    b.set(x - w / 2, x + w / 2, y + 0.05, y + 0.09, z - h / 2, z + h / 2); zero.segments([x - w / 2, y + 0.03, z, x + w / 2, y + 0.03, z]);
    L.forEach((l, i) => { const q = sig[i]; l.object.visible = !!q && q[0].length > 1; if (!l.object.visible) return; l.color(q[1]); const m = q[2] ?? q[0].length - 1; l.set(q[0].flatMap((v, j) => [x + w * (j / m - 0.5), y - 0.02 * i, z + h * 0.45 * clamp(v, -1.08, 1.08)])); });
    p.show(now != null); if (now != null) { const [q, , m = q.length - 1] = sig[0], j = clamp(now) * m, i = Math.min(q.length - 1, Math.floor(j)), v = q[i] + ((q[i + 1] ?? q[i]) - q[i]) * (j - i); p.set(x + w * (clamp(now) - 0.5), y - 0.1, z + h * 0.45 * clamp(v, -1.08, 1.08)).glow(0.4); } k.say(id, title, x, y, z + h / 2 + 0.2);
  } };
}
