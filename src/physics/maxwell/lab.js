// Maxwell's equations, the parts the other topics do not show: a magnet has no single pole (what leaves a closed
// surface comes back), the walk round a current (Ampère), and the growing field that takes the place of a current
// inside a capacitor.
import * as THREE from 'three';
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createKnob } from '../../lib/viz/knob.js';
import { si } from '../../lib/ui/format.js';
import { createArrow, createColumns, createFlow, createRail, G as GOOD, B, E, I, R, DIM } from '../scene.js';
import { magnet, magnetB, chargeE, sphereFlux, fieldLine, wiresB, loop, circulation, enclosed, capacitor } from './model.js';

const K = 1.28, X = 2.3, OX = -1.3, MAG = magnet(), WIRES = [[-0.7, 0.1], [0.8, 0.5], [0.1, -1.1]], U = 0.42, D = 8;
const lin = (a, b, n) => samples(a, b, n);

export default {
  id: 'maxwell', title: "Maxwell's equations", size: 6, plain: true, cam: 'flat', cameras: { ...KITCAMS, room: { pos: [7, -18, 7], target: [1, 0, 0] } }, duration: D,
  defaults: { src: 'magnet', cx: 0, cy: 0, R: 1.1, I1: 2, I2: 0, I3: 0, shape: 'circle', lx: 0, ly: 0, lr: 1.2, Ic: 1, a: 5, r: 3, where: 'wire', surface: 'flat' },
  cases: [
    { id: 'gauss-b', label: 'No magnetic charge', idea: 'Magnetic lines have no beginning and no end. Whatever closed surface you draw, even round one pole only, as much comes in (red) as goes out (green).', controls: ['cx', 'cy', 'R'], set: { src: 'magnet', cx: 0, cy: 0, R: 1.1 }, examples: [
      { id: 'cut', label: 'A sphere round one pole', set: { cx: 0.6, cy: 0, R: 0.5 } },
      { id: 'beside', label: 'Beside the magnet', set: { cx: 0, cy: 1, R: 0.6 } },
      { id: 'charge', label: 'Compare: a charge, flux = q/ε₀', set: { src: 'charge', cx: 0, cy: 0, R: 1.1 } },
      { id: 'charge-out', label: 'Charge outside: flux 0', set: { src: 'charge', cx: 1.3, cy: 0.6, R: 0.7 } },
    ] },
    { id: 'ampere', label: 'Ampère’s law', idea: 'Walk once round a current and add up how much the field goes along with you. Whatever path you take, the total is the current you walked round.', controls: ['I1', 'I2', 'I3', 'lx', 'lr'], set: { I1: 2, I2: 0, I3: 0, shape: 'circle', lx: -0.7, ly: 0.1, lr: 0.8 }, examples: [
      { id: 'off', label: 'Off-centre: same total', set: { lx: -0.4, ly: 0.1, lr: 0.9 } },
      { id: 'square', label: 'Any shape: a square', set: { shape: 'square', lx: -0.5, ly: 0, lr: 0.9 } },
      { id: 'two', label: 'Two opposite currents: 0', set: { I2: -2, lx: 0, ly: 0.3, lr: 1.3 } },
      { id: 'outside', label: 'Wire outside the loop', set: { I1: 2, I2: 3, lx: -0.7, ly: 0.1, lr: 0.6 } },
    ] },
    { id: 'displacement', label: 'Displacement current', cam: 'room', idea: 'No charge crosses the gap of a capacitor, yet the magnetic field goes round it as if the current went on. What crosses the gap is a growing electric field, and it counts as a current.', controls: ['r', 'where', 'surface'], set: { Ic: 1, a: 5, r: 3, where: 'wire', surface: 'flat' }, examples: [
      { id: 'bag', label: 'Same loop, bulging surface', set: { surface: 'bulge' } },
      { id: 'gap', label: 'A loop in the gap', set: { where: 'gap', r: 3 } },
      { id: 'wide', label: 'Gap loop wider than the plates', set: { where: 'gap', r: 8 } },
    ] },
  ],
  controls: [
    { title: 'Closed surface', show: (s) => s.case === 'gauss-b', items: [
      { id: 'cx', label: 'Sphere: left or right', unit: '', min: -1.5, max: 1.5, step: 0.05 },
      { id: 'cy', label: 'Sphere: up or down', unit: '', min: -1.5, max: 1.5, step: 0.05 },
      { id: 'R', label: 'Sphere radius', unit: '', min: 0.2, max: 1.5, step: 0.05 },
      { id: 'src', label: 'Source', type: 'segmented', options: [['magnet', 'Bar magnet'], ['charge', 'Charge']] },
    ] },
    { title: 'Path', show: (s) => s.case === 'ampere', items: [
      { id: 'lx', label: 'Path: left or right', unit: '', min: -1.5, max: 1.5, step: 0.05 },
      { id: 'ly', label: 'Path: up or down', unit: '', min: -1.5, max: 1.5, step: 0.05 },
      { id: 'lr', label: 'Path size', unit: '', min: 0.1, max: 1.6, step: 0.05 },
      { id: 'shape', label: 'Shape', type: 'segmented', options: [['circle', 'Circle'], ['square', 'Square']] },
    ] },
    { title: 'Wires (+ towards you)', show: (s) => s.case === 'ampere', items: [1, 2, 3].map((i) => ({ id: `I${i}`, label: `Wire ${i}`, unit: 'A', min: -5, max: 5, step: 0.5 })) },
    { title: 'Capacitor', show: (s) => s.case === 'displacement', items: [
      { id: 'where', label: 'Loop', type: 'segmented', options: [['wire', 'Round the wire'], ['gap', 'In the gap']] },
      { id: 'surface', label: 'Surface stretched on it', type: 'segmented', options: [['flat', 'Flat disc'], ['bulge', 'Bag into the gap']], show: (s) => s.where === 'wire' },
      { id: 'r', label: 'Loop radius r', unit: 'cm', min: 0.5, max: 9, step: 0.25 },
      { id: 'a', label: 'Plate radius', unit: 'cm', min: 2, max: 8, step: 0.5 },
      { id: 'Ic', label: 'Current I', unit: 'A', min: 0.1, max: 5, step: 0.1 },
    ] },
  ],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud } = ctx, k = createKit(ctx, { floor: -3.7 }), C = k.cases(), P = (x, z, y = 0) => [OX + x * K, y, z * K], knob = k.keep(createKnob(k.root, '--accent', 0.12)), memo = {}; let lineKey = '';
    C.on('gauss-b', (g) => ({ flow: createFlow(k, { parent: g, color: B, gap: 0.8, size: 0.06, n: 700 }), poles: [R, B].map((c) => k.block({ parent: g, size: [MAG.L * K / 2, 0.6, 2 * MAG.a * K], color: c })), q: k.ball({ parent: g, r: 0.2, color: R, shadow: 0 }), sph: k.disc({ parent: g, r: 1, h: 0.02, color: '--accent' }), ring: [GOOD, R].map((c) => k.curve({ parent: g, max: 260, width: 5, color: c })), arr: [GOOD, R].map((c) => k.curve({ parent: g, max: 300, width: 2.6, color: c })), col: createColumns(k, { parent: g }) }));
    C.on('ampere', (g) => ({ field: k.print({ parent: g, nx: 150, ny: 150 }), arrows: k.curve({ parent: g, max: 900, width: 1.7, color: B, opacity: 0.7 }), wires: WIRES.map(() => k.disc({ parent: g, r: 0.22, h: 0.5, color: '--copper', metal: 0.4 })), path: k.curve({ parent: g, max: 730, width: 2, color: '--ink', dashed: true }), done: [GOOD, R].map((c) => k.curve({ parent: g, max: 730, width: 5.5, color: c })), who: k.ball({ parent: g, r: 0.15, color: I, shadow: 0 }), bv: createArrow(k, { parent: g, color: B, id: 'b', r: 0.05 }), col: createColumns(k, { parent: g }) }));
    C.on('displacement', (g) => ({ wire: [0, 1].map(() => k.rod({ parent: g, r: 0.1, color: '--copper' })), plates: [0, 1].map(() => k.solid(new THREE.CylinderGeometry(1, 1, 0.09, 64).rotateZ(Math.PI / 2), { parent: g, color: DIM, metal: 0.4 })), q: Array.from({ length: 30 }, () => k.ball({ parent: g, r: 0.1, color: I, shadow: 0 })), stock: Array.from({ length: 44 }, () => k.ball({ parent: g, r: 0.075, color: R, shadow: 0 })), e: k.curve({ parent: g, max: 400, width: 2.6, color: E }), ring: createRail(k, { parent: g, r: 0.05, color: GOOD }), bf: createFlow(k, { parent: g, color: B, gap: 0.8, size: 0.09, width: 2.4 }), surf: k.solid(new THREE.BufferGeometry(), { parent: g, color: '--accent' }), col: createColumns(k, { parent: g }) }));
    const lines = (src) => (memo[src] ??= src === 'magnet'
      ? lin(-0.26, 0.26, 8).flatMap((y) => { const F = (a, b, c, o) => magnetB(MAG, a, b, c, o), f = fieldLine(F, 0, y, { box: X }); return f.length > 1 && Math.hypot(...f.at(-1).map((v, i) => v - [0, y][i])) < 0.05 ? [f] : [f, fieldLine(F, 0, y, { box: X, dir: -1 }).reverse()]; })
      : lin(0, 2 * Math.PI, 17).slice(0, 16).map((t) => lin(0.1, X * 1.25, 12).map((r) => [r * Math.cos(t), r * Math.sin(t)])).map((l) => l.filter(([, y]) => Math.abs(y) < X)));
    const flux = {}, cache = (key, f) => { if (flux.key !== key) { flux.key = key; flux.v = f(); } return flux.v; };
    ctx.handles.add({ object: knob.group, axes: 'xz', hint: 'Drag it', get: () => knob.get(), set: ([x, , z]) => { const [a, b] = state.case === 'ampere' ? ['lx', 'ly'] : ['cx', 'cy']; state[a] = clamp((x - OX) / K, -1.5, 1.5); state[b] = clamp(z / K, -1.5, 1.5); ctx.requestUpdate(); ctx.panelSync(); } });
    const draw = {
      'gauss-b'(S, t) {
        const isM = state.src === 'magnet', { cx, cy, R: r } = state, F = isM ? (x, y, z, b) => magnetB(MAG, x, y, z, b) : (x, y, z, b) => chargeE(1, 0, 0, x, y, z, b), b = [0, 0, 0]; if (lineKey !== state.src) { lineKey = state.src; S.flow.set(lines(state.src).map((l) => l.flatMap(([x, y]) => P(x, y, 0.4)))); S.flow.color(isM ? B : E); } S.flow.run(t / 4 % 1);
        S.poles.forEach((p, i) => { p.show(isM); if (isM) p.set(...P((i ? -1 : 1) * MAG.L / 4, 0, 0.6)); }); S.q.show(!isM); if (!isM) S.q.set(...P(0, 0)); k.say('N', isM ? 'N' : '+', ...P(isM ? MAG.L / 4 : 0, 0, -0.5), 'white'); k.say('S', isM ? 'S' : '', ...P(-MAG.L / 4, 0, -0.5), 'white');
        S.sph.mesh.scale.set(r * K, 1, r * K); S.sph.fade(0.14).set(...P(cx, cy, -0.1)); knob.group.visible = true; knob.set(P(cx, cy, -0.4)); const n = 160, seg = [[], []], ar = [[], []]; const th = (i) => 2 * Math.PI * i / n, bn = (a) => (F(cx + r * Math.cos(a), cy + r * Math.sin(a), 0, b), b[0] * Math.cos(a) + b[1] * Math.sin(a)); let top = 1e-9; const V = Array.from({ length: n }, (_, i) => { const v = bn(th(i)); top = Math.max(top, Math.abs(v)); return v; });
        for (let i = 0; i < n; i++) { const w = V[i] >= 0 ? 0 : 1, at = (a, q) => P(cx + (r + q) * Math.cos(a), cy + (r + q) * Math.sin(a), -0.2); seg[w].push(...at(th(i), 0), ...at(th(i + 1), 0)); if (i % 8 === 4 && Math.abs(V[i]) > 0.03 * top) { const L = 0.1 + 0.28 * Math.sqrt(Math.abs(V[i]) / top), a = th(i), [o, e] = w ? [L, 0.03] : [0.03, L], h = w ? 0.1 : -0.1; ar[w].push(...at(a, o), ...at(a, e), ...at(a, e), ...at(a + 0.05 / r, e + h), ...at(a, e), ...at(a - 0.05 / r, e + h)); } }
        [0, 1].forEach((w) => { S.ring[w].segments(seg[w]); S.arr[w].segments(ar[w]); }); const f = cache([isM, cx, cy, r].join(), () => sphereFlux(F, cx, cy, r, 60)), net = Math.abs(f.net) < 0.01 * Math.max(f.out, 1e-9) ? 0 : f.net; S.col.set(2.9, -2, 3.3, Math.max(f.out, f.in, 1e-6), [['goes out', f.out, GOOD], ['comes in', f.in, R], ['difference', Math.abs(net), I]], '', 1.05);
        hud.set('a', net ? `More goes out than comes in: ${fmt(net)}. There is a charge inside` : 'Out and in cancel: the difference is zero', net ? '' : 'good'); hud.set('b', isM ? '∮B·dA = 0 for every closed surface. Inside the magnet the lines run back from S to N, so a sphere round one pole is crossed there too. Drag the blue knob.' : '∮E·dA = q/ε₀: electric lines start on the charge. The flux (here in units of q/ε₀) depends only on whether the charge is inside.');
      },
      ampere(S, t) {
        const W = WIRES.map(([x, y], i) => ({ x, y, I: state[`I${i + 1}`] })), on = W.filter((w) => w.I), b = [0, 0, 0], N = 150, blue = new THREE.Color(k.css(B)).toArray(); const key = on.map((w) => `${w.x}${w.I}`).join() + k.css(B);
        if (S.key !== key) { S.key = key; const o = S.field.object; S.field.show(true); o.rotation.x = Math.PI / 2; o.position.set(OX, 0.7, 0); o.scale.set(2 * X * K, 2 * X * K, 1); S.field.paint((i, j, q) => { wiresB(on, -X + 2 * X * (i + 0.5) / N, -X + 2 * X * (j + 0.5) / N, b); q[0] = blue[0]; q[1] = blue[1]; q[2] = blue[2]; const rim = Math.min(1, Math.min(i, j, N - 1 - i, N - 1 - j) / 12); return rim * clamp((Math.log10(Math.hypot(b[0], b[1]) + 1e-9) + 1.4) / 2.6) * 0.6; }); const A = []; for (const x of lin(-2.1, 2.1, 13)) for (const y of lin(-2.1, 2.1, 13)) { wiresB(on, x, y, b); const m = Math.hypot(b[0], b[1]); if (!m || W.some((w) => w.I && Math.hypot(w.x - x, w.y - y) < 0.2)) continue; const c = b[0] / m, s = b[1] / m, L = 0.12, at = (p, q) => P(x + p * c - q * s, y + p * s + q * c, 0.4); A.push(...at(-L, 0), ...at(L, 0), ...at(L, 0), ...at(L - 0.08, 0.05), ...at(L, 0), ...at(L - 0.08, -0.05)); } S.arrows.segments(A); }
        S.wires.forEach((w, i) => { const v = W[i].I; w.show(!!v); if (v) w.set(...P(W[i].x, W[i].y, 0.1)); k.say(`w${i}`, v ? (v > 0 ? '•' : '×') : '', ...P(W[i].x, W[i].y, -0.3), 'white'); k.say(`v${i}`, v ? `${fmt(Math.abs(v))} A ${v > 0 ? 'towards you' : 'away'}` : '', ...P(W[i].x, W[i].y - 0.32, -0.3), I); });
        const pts = loop(state.shape, state.lx, state.ly, state.lr, 720), c = circulation(on, pts), Ie = enclosed(on, pts), u = clamp((t - 0.4) / 6.2), m = Math.min(719, Math.floor(u * 720)), seg = [[], []]; let sum = 0; for (let i = 0; i < m; i++) { sum += c.Bt[i] * c.len / 720; seg[c.Bt[i] >= 0 ? 0 : 1].push(...P(...pts[i], -0.2), ...P(...pts[(i + 1) % 720], -0.2)); } S.path.set([...pts, pts[0]].flatMap((p) => P(...p, -0.1))); S.done.forEach((q, i) => { q.object.visible = seg[i].length > 0; q.segments(seg[i]); });
        const p = pts[m]; S.who.set(...P(...p, -0.4)).glow(0.5); wiresB(on, ...p, b); const mag = Math.hypot(b[0], b[1]); S.bv.set(P(...p, -0.4), [b[0], 0, b[1]], mag ? clamp(0.4 + 0.8 * mag, 0.3, 1.2) : 0, 'B'); knob.group.visible = true; knob.set(P(state.lx, state.ly, -0.4));
        const full = Math.max(1, Math.abs(Ie), ...on.map((w) => Math.abs(w.I))); S.col.set(2.9, -2, 3, full, [['added so far', sum, sum >= 0 ? GOOD : R], ['current inside', Ie, I]], 'A', 1.5); hud.set('a', u >= 1 ? `Once round: ${fmt(Math.abs(c.sum) < 1e-3 ? 0 : c.sum)} A, and the current inside is ${fmt(Ie)} A` : `Added so far: ${fmt(sum)}`, u >= 1 ? 'good' : ''); hud.set('b', `∮B·dl = μ₀·I (columns show it divided by μ₀). Green stretches go with the field, red ones against it. ${on.some((w) => !enclosed([w], pts)) ? 'A wire outside helps on one side and hinders on the other: it adds nothing.' : 'Drag the blue knob to move the path.'}`);
      },
      displacement(S, t) {
        knob.group.visible = false; const { Ic: J, a, r, where, surface } = state, q = capacitor({ I: J, a: a / 100, r: r / 100, where, surface: where === 'gap' ? 'flat' : surface }), g = 0.6, A = a * U, r0 = r * U, xl = where === 'wire' ? -2.9 : 0, u = t / D, sp = Math.max(1, Math.round(2 + J * 1.5)); S.wire[0].between([-5, 0, 0], [-g, 0, 0]); S.wire[1].between([g, 0, 0], [5, 0, 0]); S.plates.forEach((p, i) => { p.mesh.scale.set(1, A, A); p.set((i ? 1 : -1) * g, 0, 0).fade(0.75); });
        for (let i = 0; i < 30; i++) { const s = ((i % 15) / 15 + u * sp / 3) % 1, x = i < 15 ? -5 + (5 - g) * s : g + (5 - g) * s; S.q[i].set(x, -0.14, 0).glow(0.4); } const n = Math.round(22 * u); for (let i = 0; i < 44; i++) { const side = i < 22 ? 0 : 1, j = i % 22, z = S.stock[i], show = j < n, rr = A * 0.9 * Math.sqrt((j + 0.5) / 22), an = j * 2.39996; z.show(show); if (show) z.color(side ? B : R).set((side ? 1 : -1) * (g - 0.12), rr * Math.cos(an), rr * Math.sin(an)); }
        const e = [], L = (2 * g - 0.4) * (0.1 + 0.9 * u); for (let j = 0; j < 22; j++) { const rr = A * 0.9 * Math.sqrt((j + 0.5) / 22), an = j * 2.39996, y = rr * Math.cos(an), z = rr * Math.sin(an), x0 = -L / 2, x1 = L / 2, h = Math.min(0.12, L * 0.4); e.push(x0, y, z, x1, y, z, x1, y, z, x1 - h, y, z + h * 0.6, x1, y, z, x1 - h, y, z - h * 0.6); } S.e.segments(e); k.say('E', 'E grows', 0, 0, A + 0.35, E); k.say('I', `I = ${fmt(J)} A`, -4.4, 0, 0.4, I);
        const ring = lin(0, 2 * Math.PI, 73).map((v) => [xl, r0 * Math.sin(v), r0 * Math.cos(v)]); S.ring.along(ring, [xl, r0].join()); if (S.rk !== `${xl},${r0}`) { S.rk = `${xl},${r0}`; S.bf.set([ring.map(([x, y, z]) => [x, y * 1.0, z]).reverse()]); } S.bf.run(u * 3 % 1); k.say('B', 'B', xl - 0.1, 0, r0 + 0.3, B);
        const bag = where === 'wire' && surface === 'bulge', prof = bag ? [[r0, xl], [Math.max(r0, A) + 0.5, -1.6], [Math.max(r0, A) + 0.5, -0.35], [Math.max(r0, A) + 0.2, 0], [0.001, 0]] : [[0.001, xl], [r0, xl]], sk = prof.join(); if (S.sk !== sk) { S.sk = sk; S.surf.mesh.geometry.dispose(); S.surf.mesh.geometry = new THREE.LatheGeometry(prof.map(([p, x]) => new THREE.Vector2(p, x)), 64).rotateZ(-Math.PI / 2); } S.surf.mesh.visible = true; S.surf.fade(0.28);
        S.col.set(5.7, -2.6, 3.4, J, [['charges', q.cond, I], ['growing E', q.disp, E], ['total', q.total, GOOD]], 'A', 1); hud.set('a', `Through the ${bag ? 'bag' : 'disc'}: ${fmt(q.cond)} A of charges + ${fmt(q.disp)} A of growing field. B on the loop: ${si(q.B, 'T')}`, 'good');
        hud.set('b', where === 'gap' ? `In the gap no charge flows, but ${fmt(100 * q.disp / J)} % of the growing field passes through the loop: ε₀·dΦ/dt = ${fmt(q.disp)} A.` : bag ? 'The loop is the same as before, and so is B. The bag is crossed by no wire: only the growing field can explain it. That was Maxwell’s idea.' : `B = μ₀I/(2πr) = ${si(q.B, 'T')}. Now choose the bag: same loop, but a surface that no charge crosses.`);
      },
    };
    return C.run(draw, { 'gauss-b': D, ampere: D, displacement: D }, { reset: () => { lineKey = ''; } });
  },
};
