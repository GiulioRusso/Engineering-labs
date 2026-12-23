// A coil: current in it makes a magnetic field; a magnet that moves through it drives a current; and an alternating
// current in one coil drives a current in a ring beside it. Scene around model/coil.js.
import * as THREE from 'three';
import { traceBoth } from '../../lib/viz/fieldlines.js';
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createKnob } from '../../lib/viz/knob.js';
import { createBalls } from '../../modern-physics/scene.js';
import { sampleStack, addStackField } from '../../lib/physics/axisym.js';
import { si } from '../../lib/ui/format.js';
import { createArrow, createFlow, createMagnet, G as GOOD, B, E, F, I, R, DIM, DARK } from '../scene.js';
import { createModel, scripted, simulateDrop, DEFAULTS, G } from './model/coil.js';

const FL = -3.6, NQ = 70, SOL = { mode: 'probe', N: 150, R: 0.025, L: 0.6, I0: 2, f: 0 }, DROP = { motion: 'drop', N: 200, R: 0.02, L: 0.2, Rc: 0.1, mass: 0.05, z: 0.28, rm: 0.014, lm: 0.05 }, LOW = -0.27;

export default {
  id: 'coil-induction', title: 'Coil: magnetic field and induction', size: 6, plain: true, cam: 'room', cameras: { ...KITCAMS, room: { pos: [4, -13, 5], target: [0, 0, -0.3] } }, duration: 8, gif: { scenario: 'magnet' },
  defaults: { ...DEFAULTS, open: false, pushT: 0.15, x: 0, z: 0, motion: 'still' },
  cases: [
    { id: 'field', label: 'Field', idea: 'Every bit of the wire makes a field that circles round it. Inside the loop all those circles point the same way and add up: the coil is a magnet.', plots: ['axis'], controls: ['I0', 'R', 'N', 'L'], set: { mode: 'probe', N: 1, R: 0.05, L: 0.002, I0: 5, f: 0, a: 0.02 }, examples: [
      { id: 'double', label: 'Double the current', set: { I0: 10 } },
      { id: 'wide', label: 'Wider loop: weaker centre', set: { R: 0.08 } },
      { id: 'solenoid', label: 'Many loops: a solenoid', controls: ['N', 'L'], set: SOL },
      { id: 'turns', label: 'More turns per metre', controls: ['N', 'L'], set: { ...SOL, N: 200, L: 0.4 } },
      { id: 'radius', label: 'Wider solenoid, same n', controls: ['R'], set: { ...SOL, R: 0.05 } },
      { id: 'short', label: 'Short and wide: fringing', controls: ['N', 'R', 'L'], set: { ...SOL, N: 12, R: 0.06, L: 0.03, I0: 4 } },
    ] },
    { id: 'magnet', label: 'Moving magnet', idea: 'The bulb lights only while the magnet moves. The current it drives always fights the motion: it pushes the magnet away on the way in, and holds it back on the way out.', plots: ['flux', 'emf'], controls: ['pushT', 'N', 'open'], set: { mode: 'magnet', motion: 'push', N: 40, R: 0.04, L: 0.16, Rc: 0.5, pushT: 0.15, pol: 1, x: 0, z: 0.22, rm: 0.018, lm: 0.06 }, examples: [
      { id: 'slow', label: 'Ten times slower', set: { pushT: 1.5 } },
      { id: 'flip', label: 'Flip the magnet', set: { pol: -1 } },
      { id: 'turns', label: 'More turns: more EMF', set: { N: 160 } },
      { id: 'open', label: 'Open circuit', set: { open: true } },
      { id: 'still', label: 'Held still inside: no EMF', controls: ['z'], set: { motion: 'still', z: 0 } },
      { id: 'hand', label: 'Move it yourself', controls: ['N', 'open'], set: { motion: 'live', z: 0.2 } },
      { id: 'drop', label: 'Drop it: magnetic braking', controls: ['Rc', 'mass'], set: DROP },
      { id: 'drop-open', label: 'Drop, open circuit: free fall', controls: ['open'], set: { ...DROP, open: true } },
      { id: 'brake', label: 'Drop, low resistance: strong braking', controls: ['Rc'], set: { ...DROP, Rc: 0.01 } },
    ] },
    { id: 'ac', label: 'AC coil', idea: 'Nothing moves here but the current. As it swings, its field grows and shrinks through the ring above, and that alone drives a current in the ring. This is a transformer.', plots: ['drive', 'emf'], controls: ['f', 'I0', 'z'], set: { mode: 'probe', N: 60, R: 0.03, L: 0.12, I0: 3, f: 50, a: 0.03, Rp: 0.05, x: 0, z: 0.12, motion: 'still' }, examples: [
      { id: 'f100', label: 'Double frequency: double EMF', set: { f: 100 } },
      { id: 'dc', label: 'Direct current: nothing', set: { f: 0 } },
      { id: 'far', label: 'Ring further away', set: { z: 0.2 } },
    ] },
  ],
  controls: [
    { title: 'Coil', items: [
      { id: 'pushT', label: 'Time to push it in', unit: 's', min: 0.05, max: 3, log: true, show: (s) => s.motion === 'push' && s.mode === 'magnet' },
      { id: 'I0', label: 'Current I', unit: 'A', min: 0, max: 10, step: 0.1, show: (s) => s.mode === 'probe' },
      { id: 'f', label: 'Frequency f', unit: 'Hz', min: 0, max: 100, step: 1, show: (s) => s.case === 'ac', hint: '0 = direct current' },
      { id: 'N', label: 'Turns N', unit: '', min: 1, max: 200, step: 1 },
      { id: 'R', label: 'Radius R', unit: 'cm', k: 100, min: 0.015, max: 0.08, step: 0.0005 },
      { id: 'L', label: 'Length L', unit: 'cm', k: 100, min: 0.002, max: 0.7, step: 0.001, log: true },
      { id: 'open', label: 'Open the circuit', type: 'check', show: (s) => s.mode === 'magnet' },
      { id: 'Rc', label: 'Resistance', unit: 'Ω', min: 0.01, max: 100, log: true, show: (s) => s.mode === 'magnet' },
      { id: 'z', label: 'Height of the ring', unit: 'cm', k: 100, min: 0.08, max: 0.22, step: 0.001, show: (s) => s.case === 'ac' },
      { id: 'z', label: 'Height of the magnet', unit: 'cm', k: 100, min: -0.22, max: 0.22, step: 0.001, show: (s) => s.mode === 'magnet' && s.motion === 'still' },
      { id: 'mass', label: 'Mass of the magnet', unit: 'kg', min: 0.01, max: 0.5, log: true, show: (s) => s.motion === 'drop' },
      { id: 'Br', label: 'Strength of the magnet', unit: 'T', min: 0.1, max: 1.4, step: 0.01, show: (s) => s.mode === 'magnet' },
    ] },
  ],
  plots: ['axis', 'flux', 'drive', 'emf'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, time, plots, hud } = ctx, k = createKit(ctx, { floor: FL }), C = k.cases(), M = createModel(), knob = k.keep(createKnob(k.root, '--accent', 0.12));
    let K = 16, D = 1, TL = null, drop = null, film = 8, probe = [0.13, 0.12], live = null, coilKey = '', lineKey = '', mag;
    const helix = (n, r, L) => new (class extends THREE.Curve { getPoint(u, o = new THREE.Vector3()) { const a = 2 * Math.PI * n * u - Math.PI / 2; return o.set(r * Math.cos(a), r * Math.sin(a), n < 2 ? 0 : -L / 2 + L * u); } })();
    C.on('field magnet ac', (g) => ({
      coil: k.solid(new THREE.BufferGeometry(), { parent: g, color: '--copper', metal: 0.45, rough: 0.35 }), q: createBalls(k, { parent: g, n: NQ, r: 0.075 }), flow: createFlow(k, { parent: g, color: B, gap: 0.9, size: 0.055, opacity: 0.55, fade: true }), mag: (mag = createMagnet(k, { parent: g })),
      ring: k.solid(new THREE.TorusGeometry(1, 0.05, 14, 80), { parent: g, color: '--copper', metal: 0.45 }), rq: createBalls(k, { parent: g, n: 14, r: 0.075 }), bulb: k.ball({ parent: g, r: 0.26, color: E }), cap: k.block({ parent: g, size: [0.24, 0.24, 0.22], color: DARK }), wires: [0, 1].map(() => k.curve({ parent: g, max: 12, width: 3, color: '--copper' })), key: k.rod({ parent: g, r: 0.045, color: DARK }),
      bv: createArrow(k, { parent: g, color: GOOD, id: 'Bp', r: 0.055 }), v: createArrow(k, { parent: g, color: GOOD, id: 'v', r: 0.055 }), f: createArrow(k, { parent: g, color: F, id: 'F', r: 0.055 }),
    }));
    // equal steps of flux through the middle plane, so that crowded lines mean a strong field
    const seeds = (T, rad) => { const tmp = { Br: 0, Bz: 0, A: 0 }, phi = (r) => (sampleStack(T, r, 0, tmp), 2 * Math.PI * r * tmp.A); let rm = rad, best = 0; for (let r = rad * 0.02; r < rad * 2; r += rad * 0.01) { const p = phi(r); if (p > best) { best = p; rm = r; } } const out = []; for (const fr of [0.1, 0.4, 0.72]) { let lo = 0, hi = rm; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; phi(m) < fr * best ? (lo = m) : (hi = m); } for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; out.push([lo * Math.cos(a), lo * Math.sin(a), 0]); } } return out; };
    const kin = (t) => {
      const s = state; if (s.mode === 'probe') return { pos: [0, 0, s.case === 'ac' ? s.z : 0.1], vel: [0, 0, 0] };
      if (s.motion === 'push') { const T = s.pushT, a = scripted({ z0: s.z, z1: 0, t0: 0.12 * T, T }), b = scripted({ z0: 0, z1: s.z, t0: 1.7 * T, T }); return t < 1.4 * T ? a(t) : b(t); }
      if (s.motion === 'drop' && drop) { const i = clamp(Math.floor(t / drop.dt), 0, drop.t.length - 2), u = clamp((t - drop.t[i]) / drop.dt); return { pos: [0, 0, drop.z[i] + u * (drop.z[i + 1] - drop.z[i])], vel: [0, 0, drop.v[i] + u * (drop.v[i + 1] - drop.v[i])] }; }
      if (s.motion === 'live' && live) return { pos: [0, 0, live.z], vel: [0, 0, live.v] }; return { pos: [0, 0, s.z], vel: [0, 0, 0] };
    };
    const configure = (id) => {
      const s = state; if (s.mode === 'probe') s.motion = 'still'; M.configure({ ...Object.fromEntries(Object.keys(DEFAULTS).map((q) => [q, s[q]])), Rc: s.open ? Infinity : s.Rc }); K = s.case === 'field' ? (s.L > 0.3 ? 8.5 : 17) : s.motion === 'drop' ? 11.5 : 15; time.live = s.motion === 'live'; if (!time.live) live = null; else if (id === '*' || !live) live = { z: s.z, v: 0, prev: s.z, hist: [], q: 0 };
      drop = s.motion === 'drop' ? simulateDrop(M, { x: 0, z0: s.z, tEnd: 1.6 }) : null; if (drop) { const n = drop.z.findIndex((z) => z < LOW); if (n > 0) for (const a of ['t', 'z', 'v']) drop[a] = drop[a].slice(0, n + 1); }
      D = s.case === 'field' ? 6 : s.mode === 'probe' ? 3 / (s.f || 50) : s.motion === 'push' ? 2.9 * s.pushT : drop ? drop.t.at(-1) : 1; film = s.case === 'field' ? 6 : s.mode === 'probe' ? (s.f ? 9 * 50 / s.f : 6) : s.motion === 'push' ? 9 : 7; time.scale = time.live ? 1 : D / film; ctx.setClock(time.live ? 0 : D, { ambient: time.live }); if (time.live) { TL = null; return; }
      const n = 300, t = samples(0, D, n), e = t.map((x) => M.evaluate({ t: x, ...kin(x) })), Iw = e.map((x) => (s.case === 'field' ? s.I0 : s.mode === 'probe' ? x.iProbe : x.iCoil)), q = [0]; for (let i = 1; i < n; i++) q.push(q[i - 1] + (Iw[i] + Iw[i - 1]) / 2 * (t[i] - t[i - 1])); TL = { t, phi: e.map((x) => x.phi), emf: e.map((x) => x.emf), i: Iw, q, v: t.map((x) => kin(x).vel[2]), F: e.map((x) => x.F[2]) }; TL.im = Math.max(1e-9, ...Iw.map(Math.abs)); TL.qm = Math.max(1e-15, ...q.map(Math.abs)); TL.fm = Math.max(1e-9, ...TL.F.map(Math.abs)); TL.vm = Math.max(1e-6, ...TL.v.map(Math.abs)); TL.em = Math.max(1e-12, ...TL.emf.map(Math.abs));
    };
    // the coil, its moving charges (drawn at the back of the wire's thickness), its circuit and the field lines
    const set = (S, t) => {
      const s = state, n = Math.min(s.N, 60), r = s.R * K, L = Math.max(0, s.L * K), tr = n < 2 ? 0.07 : Math.min(0.06, 0.36 * L / n), ck = [n, r, L].join(); if (ck !== coilKey) { coilKey = ck; S.coil.mesh.geometry.dispose(); S.coil.mesh.geometry = new THREE.TubeGeometry(helix(n, r, L), Math.max(100, n * 40), tr, 8, false); } S.coil.mesh.visible = true; const see = s.mode === 'magnet'; S.coil.fade(see ? 0.5 : 0.95);
      const lk = [s.mode, s.N, s.R, s.L, s.pol, s.Br, K].join(); if (lk !== lineKey) { lineKey = lk; const T = see ? M.magnet : M.coil, i0 = see ? M.magnetRingCurrent() : 1, f = (x, y, z, b) => { b[0] = b[1] = b[2] = 0; addStackField(T, i0, 0, 0, 0, x, y, z, b); return Math.hypot(...b); }, lim = 3.6 / K, inside = (x, y, z) => Math.hypot(x, y) < lim * 1.2 && Math.abs(z) < lim * 1.15; S.flow.set(seeds(T, see ? M.p.rm : s.R).map((q) => { const p = traceBoth(f, q, { hMin: 2e-4, hMax: 0.01, tol: 2e-4, maxLen: 3, inside }).pts, o = []; for (let i = 0; i < p.length; i++) o.push(p[i] * K); return o; })); }
      const c = kin(t), e = M.evaluate({ t, ...c }), d = M.drive(t); S.flow.group.position.set(0, 0, see ? c.pos[2] * K : 0); S.flow.run((t / D * (s.case === 'ac' ? 0 : film / 2.5)) % 1, s.mode === 'probe' && s.f ? d.I / (s.I0 || 1) : 1);
      const zc = s.case === 'ac' && s.mode === 'probe'; S.mag.show(see); if (see) S.mag.set(0, 0, c.pos[2] * K, M.p.rm * K, M.p.lm * K, s.pol > 0); else { k.say('magN', ''); k.say('magS', ''); }
      S.ring.show(zc); if (zc) { S.ring.mesh.scale.set(s.a * K, s.a * K, 1); S.ring.set(0, 0, s.z * K); } return { c, e, d };
    };
    const beads = (S, u) => { const s = state, n = Math.min(s.N, 60), h = helix(n, s.R * K + 0.1, s.L * K), v = new THREE.Vector3(), m = n < 2 ? 14 : NQ; for (let i = 0; i < m; i++) { h.getPoint((((i / m + u) % 1) + 1) % 1, v); S.q.set(i, v.x, v.y, v.z, k.css(I)); } S.q.done(m); };
    // the bulb hangs beside the coil or the ring; its two wires leave from the ends
    const bulb = (S, on, glow, a, b, at, open) => { S.bulb.show(on); S.cap.show(on); S.wires.forEach((w) => { w.object.visible = on; }); S.key.show(on && open); if (!on) { k.say('open', ''); return; } k.say('open', open ? 'open' : '', at[0] - 0.75, 0, at[2] - 0.9, R); const [x, y, z] = at; S.cap.set(x, y, z - 0.3); S.bulb.set(x, y, z).color(E).glow(0.08 + 1.5 * glow); S.wires[0].set([...a, a[0] + 0.3, a[1], a[2], x + 0.08, y, a[2], x + 0.08, y, z - 0.35]); if (open) { S.wires[1].segments([...b, x - 0.6, y, b[2], x - 0.25, y, b[2], x - 0.08, y, b[2], x - 0.08, y, b[2], x - 0.08, y, z - 0.35]); S.key.between([x - 0.6, y, b[2]], [x - 0.35, y, b[2] + 0.35]); } else S.wires[1].set([...b, x - 0.08, y, b[2], x - 0.08, y, z - 0.35]); };
    const nothing = (S) => { S.v.set([0, 0, 0], [0, 0, 1], 0); S.f.set([0, 0, 0], [0, 0, 1], 0); S.bv.set([0, 0, 0], [0, 0, 1], 0); S.rq.done(0); };
    const near = (x, a) => { const i = clamp(x / D * (TL.t.length - 1), 0, TL.t.length - 1), j = Math.floor(i), n = Math.min(TL.t.length - 1, j + 1); return a[j] + (a[n] - a[j]) * (i - j); }, ms = (a) => a.map((x) => x * 1e3);
    const draw = {
      field(S, t) {
        nothing(S); bulb(S, false); set(S, t); const s = state; beads(S, s.I0 ? t / D * (s.N < 2 ? 1 : 2) * Math.max(1, Math.round(s.I0 / 2.5)) / Math.min(s.N, 60) * (s.N < 2 ? 1 : 2) : 0); knob.group.visible = true; const b = [0, 0, 0], p = [probe[0] * 17 / K, probe[1] * 17 / K]; addStackField(M.coil, s.I0, 0, 0, 0, p[0], 0, p[1], b); const m = Math.hypot(...b); knob.set([p[0] * K, -0.05, p[1] * K]); S.bv.set([p[0] * K, -0.05, p[1] * K], b, m > 1e-12 ? 0.9 : 0, si(m, 'T'), 0.35);
        const zs = samples(-0.4, 0.4, 220).map((z) => z * 8.5 / K), ax = (z) => { b[0] = b[1] = b[2] = 0; addStackField(M.coil, s.I0, 0, 0, 0, 0, 0, z, b); return b[2]; }, B0 = ax(0); plots.axis.draw({ xlim: [zs[0] * 100, zs.at(-1) * 100], shade: [-s.L * 50, s.L * 50], series: [{ x: zs.map((z) => z * 100), y: zs.map((z) => ax(z) * 1e6), color: B, label: 'field on the axis (µT) vs height (cm)' }, { x: zs.map((z) => z * 100), y: zs.map((z) => M.solenoidAxis(z, s.I0) * 1e6), color: '--ink-dim', dash: [5, 4], label: 'formula' }] });
        hud.set('a', `At the centre: ${si(B0, 'T')}${s.N < 2 ? `, about ${fmt(B0 / 5e-5, 2)} times the field of the Earth` : ''}`, 'good'); hud.set('b', s.N < 2 ? `One loop: B = μ₀I/(2R) = 4π·10⁻⁷ × ${fmt(s.I0)} / ${fmt(2 * s.R)}. Drag the blue knob to measure anywhere.` : `Long coil: B = μ₀nI with n = N/L = ${fmt(s.N / s.L)} turns per metre: ${si(4e-7 * Math.PI * s.N / s.L * s.I0, 'T')}. The radius is not in it.${s.N > 60 ? ' Only 60 turns are drawn.' : ''}`);
      },
      magnet(S, t) {
        nothing(S); knob.group.visible = false; const { c, e } = set(S, t), s = state, L = s.L * K, r = s.R * K, z = c.pos[2] * K, lv = live, im = lv ? Math.max(0.05, ...lv.hist.map((h) => Math.abs(h[3]))) : TL.im, i = e.iInd; beads(S, (lv ? lv.q * 0.6 : near(t, TL.q) / TL.qm * (s.open ? 0 : 1) * 1.5) / Math.min(s.N, 60) * 3); bulb(S, true, Number.isFinite(i) ? Math.min(1, (Math.abs(i) / im)) * (im > 1e-6 ? 1 : 0) : 0, [0, -r, -L / 2], [0, -r, L / 2], [r + 1.7, 0, 0.2], s.open);
        const vm = lv ? 2 : TL.vm, fm = lv ? Math.max(0.02, ...lv.hist.map((h) => Math.abs(h[4]))) : TL.fm, v = c.vel[2]; S.v.set([-0.55, -0.2, z], [0, 0, Math.sign(v) || 1], Math.abs(v) > 0.02 * vm ? 0.35 + 1.1 * Math.min(1, Math.abs(v) / vm) : 0, 'moves'); const f = e.F[2]; S.f.set([0.55, -0.2, z], [0, 0, Math.sign(f) || 1], !s.open && Math.abs(f) > 0.03 * fm ? 0.35 + 1.1 * Math.min(1, Math.abs(f) / fm) : 0, 'force of the coil');
        const T = lv ? lv.hist.map((h) => h[0]) : TL.t, col = (n, a) => (lv ? lv.hist.map((h) => h[n]) : a), sc = lv ? 1 : 1e3, un = lv ? 's' : 'ms', xl = lv ? [Math.max(0, time.t - 4), Math.max(4, time.t)] : [0, D * 1e3], x = T.map((q) => q * sc), cur = time.t * sc;
        if (drop) plots.flux.draw({ xlim: xl, cursor: cur, series: [{ x, y: TL.v.map((q) => -q), color: GOOD, label: 'speed of the fall (m/s) vs time (ms)' }, { x, y: TL.t.map((q) => G * q), color: '--ink-dim', dash: [5, 4], label: 'free fall' }] }); else plots.flux.draw({ xlim: xl, cursor: cur, series: [{ x, y: ms(col(1, TL?.phi)), color: B, label: `flux through the coil (mWb) vs time (${un})` }] });
        plots.emf.draw({ xlim: xl, cursor: cur, series: [{ x, y: ms(col(2, TL?.emf)), color: E, label: `voltage of the coil (mV) vs time (${un})` }] });
        const still = Math.abs(v) < 1e-4; hud.set('a', drop ? (s.open ? `Free fall: ${fmt(-v)} m/s` : `Falls at ${fmt(-v)} m/s; without the coil it would be ${fmt(G * t)}`) : still ? 'Not moving: plenty of flux may pass, but no voltage' : `The flux changes: ${fmt(Math.abs(e.emf) * 1e3)} mV${s.open ? ', but no current can flow' : `, ${fmt(Math.abs(i))} A`}`, still ? '' : 'good');
        hud.set('b', lv ? 'Drag the magnet up and down through the coil. Fast moves give large voltages; the sign says whether the flux grows or shrinks.' : `EMF = −dΦ/dt, summed over the ${s.N} turns.${s.open ? ' With the circuit open there is no current, so no force either.' : drop ? ' The energy the magnet does not get as speed warms the wire.' : ' Purple: the force on the magnet, always against its motion.'} Slowed down ${fmt(film / D, 2)} times.`);
      },
      ac(S, t) {
        nothing(S); knob.group.visible = false; const { e, d } = set(S, t), s = state, w = 2 * Math.PI * s.f; beads(S, s.f ? 0.012 * (1 - Math.cos(w * t)) * s.I0 / 3 : t / D * 4 / Math.min(s.N, 60)); const a = s.a * K, z = s.z * K, u = TL.qm > 1e-14 ? 0.12 * near(t, TL.q) / TL.qm : 0; for (let i = 0; i < 14; i++) { const q = 2 * Math.PI * (i / 14 + u); S.rq.set(i, (a + 0.08) * Math.cos(q), (a + 0.08) * Math.sin(q), z, k.css(I)); } S.rq.done(14);
        const on = s.f ? Math.abs(e.emf) / 1.2e-4 : 0; bulb(S, true, Math.min(1, on), [a, 0, z - 0.02], [a * 0.98, 0.1, z + 0.02], [a + 1.7, 0, z + 0.9], false); k.say('c1', 'coil: driven', -s.R * K - 0.8, 0, 0, '--copper'); k.say('c2', 'ring: no contact', -a - 1, 0, z, '--copper');
        const x = TL.t.map((q) => q * 1e3), xl = [0, D * 1e3]; plots.drive.draw({ xlim: xl, ylim: [-1.15 * (s.I0 || 1), 1.15 * (s.I0 || 1)], cursor: t * 1e3, series: [{ x, y: TL.t.map((q) => M.drive(q).I), color: I, label: 'current in the coil (A) vs time (ms)' }] }); const top = Math.max(60, TL.em * 1.15e6); plots.emf.draw({ xlim: xl, ylim: [-top, top], cursor: t * 1e3, series: [{ x, y: TL.emf.map((q) => q * 1e6), color: E, label: 'voltage in the ring (µV) vs time (ms)' }] });
        hud.set('a', s.f ? `Ring: up to ${fmt(TL.em * 1e6)} µV. Largest when the coil current crosses zero, because there it changes fastest` : 'A steady current: strong field, nothing in the ring', s.f ? 'good' : ''); hud.set('b', s.f ? `EMF = −M·dI/dt: twice the frequency, twice the voltage. Current now ${fmt(d.I)} A. Slowed down ${fmt(film / D, 2)} times.` : 'Only a change in the field drives a current. That is why transformers need alternating current.');
      },
    };
    const clampZ = (z) => clamp(z, -0.24, 0.24);
    ctx.handles.add({ object: mag.group, axes: 'z', hint: 'Drag the magnet: the voltage follows your speed', get: () => mag.group.position.toArray(), set: ([, , z]) => { if (live) live.z = clampZ(z / K); }, onStart: () => { if (state.motion !== 'live') { const z = kin(time.t).pos[2]; state.motion = 'live'; state.z = clampZ(z); time.t = 0; live = null; configure(''); ctx.panelSync(); } ctx.setPlaying(true); } });
    ctx.handles.add({ object: knob.group, axes: 'xz', hint: 'Drag to measure the field', get: () => knob.get(), set: ([x, , z]) => { probe = [clamp(x, -3.8, 3.8) / 17, clamp(z, -3, 3.2) / 17]; ctx.requestUpdate(); } });
    const run = C.run(draw), ch = run.changed, up = run.update; run.changed = (id) => { ch(id); configure(id); };
    run.update = (dt) => { if (live && dt > 0) { const a = 1 - Math.exp(-dt / 0.06); live.v += a * ((live.z - live.prev) / Math.max(dt, 1e-3) - live.v); live.prev = live.z; const e = M.evaluate({ t: 0, pos: [0, 0, live.z], vel: [0, 0, live.v] }); live.q += e.iInd * dt; live.hist.push([time.t, e.phi, e.emf, e.iInd, e.F[2]]); while (live.hist.length && live.hist[0][0] < time.t - 4) live.hist.shift(); } up(dt); }; return run;
  },
};
