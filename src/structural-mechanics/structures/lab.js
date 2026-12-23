// Structures: a truck on a bridge whose bars are pulled or squeezed; a shaft that twists, beside a solid one of the same
// weight; a plate with a hole shaken until it cracks; a beam with one support too many, lifted back into place by a jack.
import { createKit, KITCAMS, clamp, mix, smooth, fmt, samples } from '../../lib/viz/kit.js';
import { createKnob } from '../../lib/viz/knob.js';
import { createBar, createSkin, rectangle, round, shade, tint, zoom, PULL, PUSH, GOOD } from '../scene.js';
import { makeTruss, solveTruss, torsion, ellipseHole, ktEllipse, life, snCurve, SN, propped } from './model.js';

const MAT = { steel: { label: 'Steel (G = 80 GPa)', G: 80e9 }, alu: { label: 'Aluminium (G = 26 GPa)', G: 26e9 } };
const LOAD = '--c-I', MOM = '--c-F', DIM = '--c-ref', MPa = 1e6, HX = 4.7, HZ = 2.35, U = 1.25, SPAN = 8, ZB = -1.05;
const count = (n) => (n >= 1e6 ? `${fmt(n / 1e6, 2)} million` : n >= 1e3 ? `${fmt(n / 1e3, 2)} thousand` : fmt(Math.max(1, Math.round(n)), 2));

export default {
  id: 'structures', title: 'Structures', size: 6, plain: true, cam: 'front', cameras: { ...KITCAMS, shaft: { pos: [9.5, -11.5, 6], target: [0, 0, 0] } }, duration: 10,
  defaults: { tt: 'pratt', np: 4, lj: 2, P: 10, T: 500, ro: 20, rr: 0, Lsh: 1, mat: 'steel', sig: 100, ab: 1, ltype: 'w', w: 10, Pb: 20, ab2: 2 },
  cases: [
    { id: 'truss', label: 'Trusses', idea: 'A truck drives onto a bridge of straight bars. Each bar is only stretched (red) or squeezed (blue), never bent, and at every joint the forces balance.', plots: ['inf'], examples: [
      { id: 'howe', label: 'Howe: the diagonals swap sign', controls: ['tt'], set: { tt: 'howe' } },
      { id: 'edge', label: 'Load near a support', controls: ['lj'], set: { lj: 1 } },
      { id: 'warren', label: 'Warren: no verticals', controls: ['tt'], set: { tt: 'warren' } },
    ] },
    { id: 'torsion', label: 'Torsion', cam: 'shaft', idea: 'Twist a shaft, and the straight lines drawn on it become spirals. The outside works hardest (red), the centre hardly at all: so a tube does the job with less.', plots: ['tube'], examples: [
      { id: 'hollow', label: 'Hollow tube, same mass', controls: ['rr'], set: { rr: 0.7, ro: 28 } },
      { id: 'alu', label: 'Aluminium: three times the twist', controls: ['mat'], set: { mat: 'alu' } },
    ] },
    { id: 'hole', label: 'Holes and fatigue', cam: 'flat', idea: 'The pull runs through the plate along lines. They must squeeze past the hole, so beside it the stress is three times larger. Shaken long enough, the plate cracks exactly there.', plots: ['sn'], examples: [
      { id: 'crack', label: 'A slit across the load: Kt = 11', controls: ['ab'], set: { ab: 5 } },
      { id: 'safe', label: 'Low stress: below the endurance limit even with the hole', controls: ['sig'], set: { sig: 70 } },
    ] },
    { id: 'propped', label: 'Propped cantilever', cam: 'flat', idea: 'The wall alone could hold this beam, but its tip droops. A jack lifts the tip back to its place: the push it needs is the force no balance of forces could tell us.', plots: ['mom'], examples: [
      { id: 'point', label: 'A point load at midspan: R = 5P/16', controls: ['ab2'], set: { ltype: 'P', ab2: 2 } },
    ] },
  ],
  controls: [
    { title: 'Bridge (span 8 m, height 2 m)', show: (s) => s.case === 'truss', items: [
      { id: 'lj', label: 'The truck stops at joint', unit: '', min: 1, max: 7, step: 1 }, { id: 'tt', label: 'Type', type: 'segmented', options: [['pratt', 'Pratt'], ['howe', 'Howe'], ['warren', 'Warren']] },
    ] },
    { title: 'More: load and panels', fold: true, show: (s) => s.case === 'truss', items: [{ id: 'P', label: 'Load on each side', unit: 'kN', min: 1, max: 50, step: 1 }, { id: 'np', label: 'Panels', unit: '', min: 2, max: 8, step: 2 }] },
    { title: 'Shaft', show: (s) => s.case === 'torsion', items: [{ id: 'T', label: 'Torque', unit: 'N·m', min: 50, max: 3000, log: true }, { id: 'rr', label: 'Inner ÷ outer radius', unit: '', min: 0, max: 0.95, step: 0.01 }] },
    { title: 'More: size and material', fold: true, show: (s) => s.case === 'torsion', items: [
      { id: 'ro', label: 'Outer radius', unit: 'mm', min: 10, max: 50, step: 0.5 }, { id: 'Lsh', label: 'Length', unit: 'm', min: 0.2, max: 3, step: 0.05 }, { id: 'mat', label: 'Material', type: 'select', options: Object.entries(MAT).map(([k, v]) => [k, v.label]) },
    ] },
    { title: 'Plate with a hole', show: (s) => s.case === 'hole', items: [
      { id: 'ab', label: 'Hole: width across ÷ length along the load', unit: '', min: 0.2, max: 10, log: true, hint: '1 is a circle; large values are a slit across the load' }, { id: 'sig', label: 'Pull and push, far from the hole', unit: 'MPa', min: 10, max: 400, step: 1 },
    ] },
    { title: 'Beam (4 m, wall on the left, support on the right)', show: (s) => s.case === 'propped', items: [
      { id: 'ltype', label: 'Load', type: 'segmented', options: [['w', 'Uniform'], ['P', 'Point']] },
      { id: 'w', label: 'Uniform load', unit: 'kN/m', min: 1, max: 50, step: 0.5, show: (s) => s.ltype === 'w' }, { id: 'Pb', label: 'Point load', unit: 'kN', min: 1, max: 100, step: 1, show: (s) => s.ltype === 'P' },
      { id: 'ab2', label: 'Point load position', unit: 'm', min: 0.1, max: 3.9, step: 0.05, show: (s) => s.ltype === 'P' },
    ] },
  ],
  plots: ['inf', 'tube', 'sn', 'mom'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.4 }), C = k.cases(), css = (v) => ctx.cssVar(v), memo = {}, once = (id, key, f) => (memo[id]?.key === key ? memo[id].v : (memo[id] = { key, v: f() }).v);
    const knob = createKnob(k.root, LOAD, 0.13), panels = () => Math.round(state.np), joint = () => clamp(Math.round(state.lj), 1, panels() - 1), dark = (g, size) => k.block({ parent: g, size, color: '--c-south', metal: 0.3 }), curve = (g, color, width = 2, max = 60) => k.curve({ parent: g, max, width, color }); k.keep(knob);
    ctx.handles.add({ object: knob.group, axes: 'x', hint: 'Drag the load', get: () => knob.get(), set: ([x]) => { if (state.case === 'truss') state.lj = clamp(Math.round((x / U + SPAN / 2) / SPAN * panels()), 1, panels() - 1); else state.ab2 = Math.round(clamp(x / 1.9 + 2, 0.1, 3.9) * 20) / 20; ctx.requestUpdate(); ctx.panelSync(); } });
    C.on('truss', (g) => ({ bars: Array.from({ length: 66 }, () => k.rod({ parent: g, r: 1, metal: 0.15 })), pins: Array.from({ length: 34 }, () => k.ball({ parent: g, r: 0.1, color: '--c-south', shadow: 0 })), deck: dark(g, [SPAN * U + 1.6, 1.7, 0.08]), pier: [0, 1].map(() => dark(g, [0.7, 2.4, 1.1])), body: k.block({ parent: g, size: [1, 0.8, 0.6], color: LOAD }), cab: k.block({ parent: g, size: [0.4, 0.8, 0.42], color: '--c-E' }), wh: [0, 1, 2, 3].map(() => k.disc({ parent: g, r: 0.14, h: 0.12, color: '--ink-dim' })), R: [0, 1].map(() => k.vector(GOOD, 0.05, g)), P: k.vector(LOAD, 0.05, g) }));
    C.on('torsion', (g) => ({ sh: [0, 1].map(() => ({ bar: createBar(k, { parent: g, n: 50, points: 49, tube: true }), lines: Array.from({ length: 8 }, () => curve(g, '--ink', 1.8)), ghost: curve(g, '--c-E', 2, 4), arm: [0, 1].map(() => k.rod({ parent: g, r: 0.06 })), F: [0, 1].map(() => k.vector(LOAD, 0.05, g)) })), wall: dark(g, [0.4, 8, 3.6]) }));
    C.on('hole', (g) => ({ skin: createSkin(k, { parent: g, nu: 34, nv: 96 }), rim: curve(g, '--ink', 2, 100), lines: Array.from({ length: 16 }, () => curve(g, '--ink', 1.6, 124)), crack: [0, 1].map(() => curve(g, '--ink', 5, 20)), jaw: [0, 1].map(() => dark(g, [0.35, 0.4, 2 * HZ + 0.3])), F: [0, 1, 2, 3].map(() => k.vector(LOAD, 0.06, g)) }));
    C.on('propped', (g) => ({ bar: createBar(k, { parent: g, n: 90, points: 36 }), wall: dark(g, [0.7, 1, 2.1]), rest: curve(g, DIM, 1.2, 4), sand: k.bars({ parent: g, n: 24, depth: 0.5 }), wt: k.block({ parent: g, color: LOAD, metal: 0.3 }), foot: dark(g, [0.9, 0.8, 0.2]), screw: k.rod({ parent: g, r: 0.09, color: '--ink-dim' }), head: k.block({ parent: g, size: [0.5, 0.5, 0.14], color: GOOD }), R: k.vector(GOOD, 0.05, g), mo: k.trace({ parent: g, color: MOM, max: 401 }) }));

    const draw = {
      truss(S, t) {
        const n = panels(), T = once('truss', `${state.tt}${n}`, () => { const T = makeTruss(state.tt, n, SPAN, 2); return { ...T, unit: Array.from({ length: n + 1 }, (_, j) => (j % n ? solveTruss(T, { [j]: [0, -1] }) : { f: T.M.map(() => 0), Ay: j ? 0 : 1, By: j ? 1 : 0 })) }; }), X = (x) => (x - SPAN / 2) * U, Z = (z) => ZB + z * U, stop = joint() * SPAN / n;
        // it drives in, stops at the joint, drives on
        const x = t < 2.5 ? mix(-1.4, stop, 1 - (1 - t / 2.5) ** 2) : t < 7.5 ? stop : mix(stop, SPAN + 1.4, ((t - 7.5) / 2.5) ** 2), on = clamp(Math.min(x + 0.4, SPAN + 0.4 - x) / 0.4), q = clamp(x / SPAN) * n, j = Math.min(n - 1, Math.floor(q)), u = q - j, P = state.P * on, mixd = (g) => P * mix(g(T.unit[j]), g(T.unit[j + 1]), u), f = T.M.map((_, i) => mixd((s) => s.f[i])), rest = Math.abs(x - stop) < 0.02;
        S.bars.forEach((b, i) => { const m = i % 33, M = T.M[m]; if (!M) { b.show(false); return; } const y = i < 33 ? -0.95 : 0.95, [a, c] = [T.J[M[0]], T.J[M[1]]], r = 0.035 + 0.03 * Math.sqrt(Math.abs(f[m]) / 5); b.between([X(a[0]), y, Z(a[1])], [X(c[0]), y, Z(c[1])]); b.mesh.scale.x = b.mesh.scale.z = r; b.mesh.material.color.copy(tint(k, shade(f[m], 60))); });
        S.pins.forEach((p, i) => { const J = T.J[i % 17]; if (J) p.set(X(J[0]), i < 17 ? -0.95 : 0.95, Z(J[1])); else p.show(false); }); S.deck.set(0, 0, Z(0) - 0.06); S.pier.forEach((p, i) => p.set(X(i * SPAN) + (i ? 0.1 : -0.1), 0, Z(0) - 0.72));
        const tx = X(x), sz = 0.75 + 0.25 * Math.cbrt(state.P / 10), zt = Z(0); S.body.mesh.scale.setScalar(sz); S.cab.mesh.scale.setScalar(sz); S.body.set(tx - 0.15 * sz, 0, zt + 0.26 + 0.3 * sz); S.cab.set(tx + 0.6 * sz, 0, zt + 0.26 + 0.21 * sz); S.wh.forEach((w, i) => w.set(tx + (i % 2 ? 0.55 : -0.45) * sz, i < 2 ? -0.42 * sz : 0.42 * sz, zt + 0.14)); knob.group.visible = t >= 2.5 && t < 7.5; knob.set([tx - 0.15 * sz, -1.1, zt + 0.26 + 0.3 * sz]);
        const Ay = mixd((s) => s.Ay), By = mixd((s) => s.By), len = (v) => (Math.abs(v) < 0.05 ? 0 : 0.25 + 0.3 * Math.sqrt(v / 5)); [Ay, By].forEach((v, i) => { const xx = X(i * SPAN) + (i ? 0.85 : -0.85); S.R[i].set([xx, -0.95, zt - 0.9], [0, 0, 1], len(v)); k.say(`r${i}`, v > 0.05 ? `${fmt(v)} kN` : '', xx, -0.95, zt - 1.12, GOOD); }); S.P.set([tx, -1, zt - 0.15], [0, 0, -1], len(P) * 0.8); k.say('P', `${fmt(state.P)} kN on this side`, tx, -0.95, zt - 0.35 - len(P) * 0.8, LOAD);
        const top = [...f.keys()].sort((a, b) => Math.abs(f[b]) - Math.abs(f[a])).slice(0, 4); for (let i = 0; i < 33; i++) { const M = T.M[i], yes = rest && M && (n <= 4 || top.includes(i)); if (!yes) { k.say(`f${i}`, ''); continue; } const [a, c] = [T.J[M[0]], T.J[M[1]]], flat = a[1] === c[1], v = Math.abs(f[i]) < 0.01 ? 0 : f[i]; k.say(`f${i}`, v ? fmt(v) : '0', X((a[0] + c[0]) / 2) + (flat ? 0 : 0.26), -1.1, Z((a[1] + c[1]) / 2) + (flat ? (a[1] ? 0.26 : -0.02) : 0), v > 0 ? PULL : v < 0 ? PUSH : ''); }
        const mid = T.M.findIndex(([p, q]) => p === Math.floor(n / 2) - 1 && q === Math.floor(n / 2)), dg = T.M.findIndex(([p, q]) => Math.abs(T.J[p][0] - T.J[q][0]) > 0.1 && T.J[p][1] !== T.J[q][1] && Math.min(T.J[p][0], T.J[q][0]) > 0.1), xs = T.unit.map((_, i) => i * SPAN / n);
        plots.inf.draw({ xlim: [0, SPAN], cursor: clamp(x, 0, SPAN), series: [{ x: xs, y: T.unit.map((s) => s.f[mid] * state.P), color: PULL, label: 'force in the middle bottom bar (kN) vs where the truck is (m)' }, ...(dg < 0 ? [] : [{ x: xs, y: T.unit.map((s) => s.f[dg] * state.P), color: PUSH, label: 'in the second diagonal' }]), { x: [0, SPAN], y: [0, 0], color: DIM, dash: [5, 4], label: 'zero' }] });
        const F = T.unit[joint()], fs = F.f.map((v) => v * state.P); hud.set('a', `Most stretched bar: ${fmt(Math.max(...fs))} kN. Most squeezed: ${fmt(-Math.min(...fs))} kN`, 'good'); hud.set('b', `The supports push up ${fmt(F.Ay * state.P)} + ${fmt(F.By * state.P)} = ${state.P} kN. ${T.M.length} bars + 3 supports = 2 × ${T.J.length} joints: the balance of forces is enough to find them all.`);
      },
      torsion(S, t) {
        const G = MAT[state.mat].G, ro = state.ro / 1e3, ri = ro * state.rr, q = torsion(state.T, ro, ri, state.Lsh, G), rs = Math.sqrt(ro * ro - ri * ri), solid = torsion(state.T, rs, 0, state.Lsh, G), g = smooth((t - 0.6) / 2) - smooth((t - 8) / 1.6), K = 34, len = clamp(5 * Math.sqrt(state.Lsh), 2.5, 7.5), x0 = -len / 2 - 0.3, two = ri > 0, big = zoom(Math.max(q.phi, two ? solid.phi : 0), 1.5), y1 = two ? -0.9 - ro * K * 0.5 : 0, y2 = y1 + (ro + rs) * K + 1.5;
        S.wall.set(x0 - 0.2, two ? (y1 + y2) / 2 : 0, 0);
        [[q, ro, ri, y1], [solid, rs, 0, y2]].forEach(([w, R, r, y], i) => {
          const o = S.sh[i]; if (i && !two) { o.bar.show(false); [...o.lines, o.ghost].forEach((c) => { c.object.visible = false; }); o.arm.forEach((a) => a.show(false)); o.F.forEach((a) => a.set([0, 0, 0], [0, 0, 1], 0)); k.say('l1', ''); return; }
          const tw = w.phi * big * g, st = Math.min(1, (w.tauMax / 120 / MPa) ** 0.38) * g, at = (s, a, b) => { const c = Math.cos(tw * s), d = Math.sin(tw * s); return [x0 + s * len, y + (a * c - b * d) * K, (a * d + b * c) * K]; };
          o.bar.set(round(R), at, (s, a, b) => st * Math.hypot(a, b) / R, r ? round(r) : null); o.lines.forEach((c, j) => { const a = 2 * Math.PI * j / 8 + 0.2; c.object.visible = true; c.set(samples(0, 1, 50).flatMap((s) => at(s, 1.012 * R * Math.cos(a), 1.012 * R * Math.sin(a)))); }); o.ghost.object.visible = true; o.ghost.segments([x0 + len + 0.02, y, 0, x0 + len + 0.02, y, R * K]);
          const Rk = R * K, arm = 0.75; o.arm.forEach((a, j) => { const sg = j ? -1 : 1, an = tw + Math.PI / 2, d = [0, Math.cos(an) * sg, Math.sin(an) * sg], p = (l) => [x0 + len - 0.12, y + d[1] * l, d[2] * l]; a.between(p(Rk * 0.98), p(Rk + arm)); o.F[j].set(p(Rk + arm), [0, -d[2], d[1]], g > 0.05 ? (0.3 + 0.35 * Math.cbrt(state.T / 500)) * g : 0); });
          k.say(`l${i}`, `${two ? (i ? 'solid, same weight: ' : 'tube: ') : ''}${fmt(w.tauMax / MPa)} MPa, ${fmt(w.phi * 180 / Math.PI, 2)}°`, x0 + len / 2, y, i || !two ? Rk + 0.45 : -Rk - 0.5, i ? '' : GOOD);
        });
        const ks = samples(0, 0.95, 60), same = (v) => { const o = Math.sqrt(q.area / (Math.PI * (1 - v * v))); return torsion(state.T, o, o * v, state.Lsh, G); };
        plots.tube.draw({ xlim: [0, 0.95], ylim: [0, 1.05], cursor: state.rr, series: [{ x: ks, y: ks.map((v) => same(v).tauMax / solid.tauMax), color: PULL, label: 'largest stress, solid shaft = 1 vs inner ÷ outer radius, same weight' }, { x: ks, y: ks.map((v) => same(v).phi / solid.phi), color: PUSH, label: 'twist' }] });
        hud.set('a', two ? `Same weight as a solid shaft, but ${fmt(solid.tauMax / q.tauMax, 2)} times less stress and ${fmt(solid.phi / q.phi, 2)} times less twist` : `Largest stress ${fmt(q.tauMax / MPa)} MPa, at the surface; zero at the centre`, 'good'); hud.set('b', `Twist = T L / (G J) = ${fmt(state.T)} × ${fmt(state.Lsh)} / (${fmt(G / 1e9)}·10⁹ × ${fmt(q.J * 1e8)}·10⁻⁸) = ${fmt(q.phi)} rad = ${fmt(q.phi * 180 / Math.PI)}°, drawn ${fmt(big, 1)} times bigger`);
      },
      hole(S, t) {
        const ab = state.ab, sc = 0.85 / Math.max(1, ab), a = ab * sc, b = sc, kt = ktEllipse(ab), s0 = state.sig, W = once('hole', ab.toFixed(3), () => {
          const H = ellipseHole(a, b), edge = (x) => (Math.abs(x) < b ? a * Math.sqrt(1 - (x / b) ** 2) : 0), grid = [];
          for (let j = 0; j <= 96; j++) { const v = 2 * Math.PI * j / 96, c = Math.cos(v), s = Math.sin(v), n = 1 / Math.max(Math.abs(c) / HX, Math.abs(s) / HZ); for (let i = 0; i <= 34; i++) { const u = (i / 34) ** 2, x = mix(b * c * 1.0005, n * c, u), y = mix(a * s * 1.0005, n * s, u); grid.push([x, y, H.at(x, y).sxx]); } }
          // force lines: everywhere the same pull between two neighbours
          const xs = samples(-HX, HX, 121), lines = Array.from({ length: 8 }, () => []); for (const x of xs) { const y0 = edge(x) + 1e-4; let y = y0, F = 0, m = 0; for (let i = 1; i <= 160 && m < 8; i++) { const y1 = y0 + (HZ - y0) * i / 160, F1 = H.at(x, y1).force; while (m < 8 && F1 >= (m + 0.5) * HZ / 8) { lines[m].push([x, mix(y, y1, clamp(((m + 0.5) * HZ / 8 - F) / (F1 - F)))]); m++; } y = y1; F = F1; } }
          return { grid, lines };
        });
        const Nh = life(kt * s0 * MPa), Nn = life(s0 * MPa), N = 10 ** (8 * t / 11), dies = Nh < 1e8, tc = dies ? Math.max(0.7, 11 * Math.log10(Math.max(1, Nh)) / 8) : 99, cr = clamp((t - tc) / 1.1), gone = cr >= 1, beat = Math.sin(2 * Math.PI * t / 2) * (gone ? 0 : 1 - 0.5 * cr), px = (x) => x * (1 + 0.022 * beat) + Math.sign(x) * (gone ? 0.06 : 0);
        S.skin.mold((i, j) => { const [x, y, q] = W.grid[j * 35 + i]; return [px(x), 0, y, clamp(q * s0 * beat / 330, -1, 1)]; }); S.rim.set(samples(0, 2 * Math.PI, 97).flatMap((v) => [px(b * Math.cos(v)), -0.03, a * Math.sin(v)])); S.lines.forEach((l, i) => { const L = W.lines[i >> 1], sg = i % 2 ? -1 : 1; l.set(L.flatMap(([x, y]) => [px(x), -0.05, sg * y])); l.object.material.transparent = true; l.object.material.opacity = 0.15 + 0.5 * Math.abs(beat); });
        S.crack.forEach((c, i) => { c.object.visible = cr > 0; const l = cr * (HZ - a); c.set(samples(0, 1, 18).flatMap((u, n) => [0.05 * (n % 2 ? 1 : -1) * (n ? 1 : 0), -0.08, (i ? -1 : 1) * (a + u * l)])); }); S.jaw.forEach((q, i) => q.set((i ? 1 : -1) * (Math.abs(px(HX)) + 0.17), 0, 0)); S.F.forEach((f, i) => { const sd = i < 2 ? -1 : 1, z = i % 2 ? 1 : -1, l = Math.abs(beat) * 0.9, x = sd * (Math.abs(px(HX)) + 0.42); f.set(beat > 0 ? [x, 0, z] : [x + sd * l, 0, z], [beat > 0 ? sd : -sd, 0, 0], l > 0.06 ? l : 0); });
        k.say('far', `${fmt(s0)} MPa here`, -3.3, -0.2, HZ + 0.28); k.say('pk', `${fmt(kt * s0)} MPa here`, 0, -0.2, HZ + 0.28, PULL); k.say('N', gone ? `broken after ${Nh < 1 ? 'the first pull' : `about ${count(Nh)} pulls`}` : `${count(N)} pulls`, 0, -0.2, -HZ - 0.35, gone ? PULL : '');
        const lN = samples(2, 8, 120), lc = (n) => (Number.isFinite(n) ? clamp(Math.log10(Math.max(1, n)), 2, 8) : 8); plots.sn.draw({ xlim: [2, 8], ylim: [0, 700], cursor: clamp(Math.log10(N), 2, 8), series: [{ x: lN, y: lN.map((l) => snCurve(10 ** l) / MPa), color: PUSH, label: 'stress that breaks it (MPa) vs log₁₀ of the number of pulls' }, { x: [2, 8], y: [s0, s0], color: GOOD, label: 'far from the hole' }, { x: [2, 8], y: [kt * s0, kt * s0].map((v) => Math.min(v, 690)), color: PULL, label: 'beside the hole' }], markers: [{ x: lc(Nh), y: Math.min(690, kt * s0), color: PULL, r: 5 }] });
        hud.set('a', `Beside the hole: (1 + 2 × ${fmt(ab)}) × ${fmt(s0)} = ${fmt(kt)} × ${fmt(s0)} = ${fmt(kt * s0)} MPa. ${Number.isFinite(Nh) ? `It breaks after ${Nh < 1 ? 'one pull' : `about ${count(Nh)} pulls`}` : 'It lasts for ever'}`, Number.isFinite(Nh) ? 'bad' : 'good'); hud.set('b', `Without the hole ${Number.isFinite(Nn) ? `it would last ${count(Nn)} pulls` : 'it would last for ever'}: this steel takes any number of pulls up to ${fmt(SN.Se / MPa)} MPa. Counted faster and faster; stretch drawn bigger.`);
      },
      propped(S, t) {
        const L = 4, EI = 2e7, uni = state.ltype === 'w', a = state.ab2, B = once('prop', JSON.stringify([state.ltype, state.w, state.Pb, a]), () => propped(L, uni ? { w: state.w * 1e3 } : { P: state.Pb * 1e3, a }, EI)), V = 1.9, Z = 0.95, H = 0.46, X = (x) => (x - L / 2) * V, N = B.x.length - 1, tip = -B.free.y.at(-1), big = zoom(tip * V, 1.1), g = smooth((t - 0.3) / 1.4) - smooth((t - 9.3) / 0.6), r = g * (smooth((t - 3) / 2.6)), W = uni ? state.w * L : state.Pb;
        const get = (free, all) => (s) => { const q = clamp(s) * N, i = Math.min(N - 1, Math.floor(q)), f = q - i, A = mix(free[i], free[i + 1], f), D = mix(all[i], all[i + 1], f); return A * (g - r) + D * r; }, y = get(B.free.y, B.y), M = get(B.free.M, B.M), zAt = (x) => Z + y(x / L) * big * V, R = B.R / 1e3 * r;
        S.bar.set(rectangle(0.5, H), (s, p, z) => { const h = 0.004, th = Math.atan((y(s + h) - y(s - h)) / ((clamp(s + h) - clamp(s - h)) * L) * big); return [X(s * L) - z * Math.sin(th), p, Z + y(s) * big * V + z * Math.cos(th)]; }, (s, p, z) => shade(-M(s) * z / H * 2 * 1200, 250e6)); S.wall.set(X(0) - 0.35, 0, Z); S.rest.segments([X(0), 0.4, Z, X(L), 0.4, Z]);
        const lift = 0.4 * (1 - g); knob.group.visible = !uni; S.sand.show(uni); S.wt.show(!uni); if (uni) { const h = 0.18 + 0.3 * Math.cbrt(state.w / 10); for (let i = 0; i < 24; i++) { const x = (i + 0.5) / 24 * L; S.sand.set(i, X(x), 0, V * L / 24 * 0.94, h, css(LOAD), zAt(x) + H / 2 + lift); } S.sand.done(24); k.say('P', `${fmt(state.w)} kN on every metre`, X(L / 2), 0, zAt(L / 2) + H / 2 + lift + h + 0.28, LOAD); } else { const q = 0.34 + 0.24 * Math.cbrt(state.Pb / 10), z = zAt(a) + H / 2 + lift; S.wt.mesh.scale.set(q, 0.5, q); S.wt.set(X(a), 0, z + q / 2); knob.set([X(a), -0.5, z + q / 2]); k.say('P', `${fmt(state.Pb)} kN`, X(a), 0, z + q + 0.28, LOAD); }
        // the jack waits under the beam's place and pushes once it touches
        const touch = zAt(L) - H / 2, foot = Z - H / 2 - 1.95, head = Math.min(touch, Z - H / 2) - 0.07; S.foot.set(X(L) - 0.12, 0, foot); S.screw.between([X(L) - 0.12, 0, foot], [X(L) - 0.12, 0, head]); S.head.set(X(L) - 0.12, 0, head); S.R.set([X(L) + 0.75, -0.2, Z - 1.1], [0, 0, 1], r > 0.01 ? 0.15 + 0.9 * r : 0); k.say('R', r > 0.01 ? `the jack pushes ${fmt(R)} kN` : g > 0.9 ? 'no push yet: the tip droops' : '', X(L) + 1.75, 0, Z - 0.75, r > 0.01 ? GOOD : PULL); k.say('w', `wall: ${fmt(W * g - R)} kN`, X(0) - 0.35, 0, Z + 1.3, GOOD);
        const hM = 1.35 / Math.max(...B.free.M.map(Math.abs)), z0 = -1.55; S.mo.set(B.x.map(X), B.x.map((x) => M(x / L) * hM), -0.1, z0 + 0.35); k.say('M', `at the wall: ${fmt(M(0) / 1e3)} kN·m`, X(0) + 1.3, 0, z0 - 1.15 * Math.abs(M(0)) * hM + 0.05, MOM); k.say('m', 'bending moment', X(L / 2), 0, z0 + 0.98, MOM);
        const top = (q) => Math.max(...q.map(Math.abs)); plots.mom.draw({ xlim: [0, L], series: [{ x: B.x, y: B.M.map((v) => v / 1e3), color: GOOD, label: 'bending moment with wall and support (kN·m) vs x (m)' }, { x: B.x, y: B.simply.M.map((v) => v / 1e3), color: PUSH, label: 'on two simple supports' }, { x: [0, L], y: [0, 0], color: DIM, dash: [5, 4], label: 'zero' }] });
        hud.set('a', uni ? `The support must carry 3/8 of the load: 3/8 × ${fmt(W)} = ${fmt(B.R / 1e3)} kN` : `The support must carry ${fmt(B.R / 1e3)} of ${fmt(W)} kN${Math.abs(a - 2) < 0.01 ? ': 5/16 of the load' : ''}`, 'good'); hud.set('b', `Without it the tip would droop ${fmt(tip * 1e3)} mm; with it the beam moves ${fmt(top(B.y) * 1e3)} mm at most (${fmt(top(B.simply.y) * 1e3)} mm on two simple supports). Drawn ${fmt(big, 1)} times bigger.`);
      },
    };
    return C.run(draw, { truss: 10, torsion: 10, hole: 12, propped: 10 }, { reset: () => { knob.group.visible = false; } });
  },
};
