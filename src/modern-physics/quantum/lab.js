// Early quantum physics as experiments: light on a metal plate that lets electrons out, a wave held between two walls,
// and a hydrogen atom whose electron drops a level and sends a photon to the spectrum.
import * as THREE from 'three';
import { createKit, KITCAMS, clamp, mix, smooth, fmt, samples } from '../../lib/viz/kit.js';
import { createBalls, createPhoton, spectral } from '../scene.js';
import { METALS, photonEnergy, kmax, threshold, boxEnergy, psi, density, level, line, HC_EV_NM } from './model.js';

const SIG = '--c-B', GOOD = '--c-v', BAD = '--c-north', DIM = '--c-ref', EL = '--c-E';
const SERIES = { lyman: [1, 'Lyman, ultraviolet'], balmer: [2, 'Balmer, visible'], paschen: [3, 'Paschen, infrared'] }, PH = 24, R = (n) => 0.42 + 0.3 * (n - 1);
const FLY = 1.6, PLATE = -3.6, COL = 3.2;

export default {
  id: 'quantum', title: 'Quanta: photons, a box, hydrogen', size: 6, plain: true, cam: 'front', cameras: KITCAMS, duration: 12,
  defaults: { metal: 'na', lam: 400, bright: 4, L: 1, a: 3, b: 0, series: 'balmer', up: 3 },
  cases: [
    { id: 'photo', label: 'Photoelectric effect', idea: 'Light arrives in packets, the photons. One photon can free one electron, but only if it carries enough energy. The colour decides that, not the brightness.', plots: ['kmax'], examples: [
      { id: 'red', label: 'Red light on sodium: nothing', controls: ['bright', 'lam'], set: { lam: 650, bright: 8 } },
      { id: 'uv', label: 'Ultraviolet on zinc', controls: ['lam', 'bright'], set: { metal: 'zn', lam: 250 } },
    ] },
    { id: 'box', label: 'Particle in a box', cam: 'flat', idea: 'An electron shut between two walls is a wave that must be zero at both ends. Only a whole number of half-waves fits, so only certain energies are possible.', plots: [], examples: [
      { id: 'ground', label: 'Lowest state: one half-wave', controls: ['a', 'L'], set: { a: 1 } },
      { id: 'wide', label: 'Twice as wide: 4 × lower energies', controls: ['L', 'a'], set: { L: 2 } },
      { id: 'mix', label: 'Two states together: it sloshes', controls: ['a', 'b'], set: { a: 1, b: 2 } },
      { id: 'one-three', label: 'States 1 and 3: it pulses', controls: ['a', 'b'], set: { a: 1, b: 3 } },
    ] },
    { id: 'bohr', label: 'Hydrogen spectrum', cam: 'flat', idea: 'The electron can only sit on certain levels. When it drops to a lower one, the lost energy leaves as one photon, and each drop has its own colour.', plots: [], examples: [
      { id: 'lyman', label: 'Lyman: down to n = 1', controls: ['up', 'series'], set: { series: 'lyman', up: 2 } },
      { id: 'paschen', label: 'Paschen: down to n = 3', controls: ['up', 'series'], set: { series: 'paschen', up: 4 } },
    ] },
  ],
  controls: [
    { title: 'Light', show: (s) => s.case === 'photo', items: [
      { id: 'lam', label: 'Wavelength λ (the colour)', unit: 'nm', min: 150, max: 800, step: 1 },
      { id: 'bright', label: 'Brightness', unit: 'photons/s', min: 1, max: 10, step: 1 },
      { id: 'metal', label: 'Metal', type: 'select', options: Object.entries(METALS).map(([k, v]) => [k, `${v.label} (φ = ${v.phi} eV)`]) },
    ] },
    { title: 'Box', show: (s) => s.case === 'box', items: [
      { id: 'a', label: 'State n', unit: '', min: 1, max: 5, step: 1 },
      { id: 'L', label: 'Width L', unit: 'nm', min: 0.5, max: 2.5, step: 0.05 },
      { id: 'b', label: 'Mixed with state (0: none)', unit: '', min: 0, max: 5, step: 1 },
    ] },
    { title: 'Hydrogen', show: (s) => s.case === 'bohr', items: [
      { id: 'up', label: 'Drop from level n', unit: '', min: 2, max: 7, step: 1 },
      { id: 'series', label: 'Down to', type: 'segmented', options: [['lyman', 'n = 1'], ['balmer', 'n = 2'], ['paschen', 'n = 3']] },
    ] },
  ],
  plots: [{ id: 'kmax', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.4 }), C = k.cases(), css = (v) => ctx.cssVar(v);

    C.on('photo', (g) => ({
      plate: k.block({ size: [0.3, 1.8, 3.2], parent: g, color: DIM, metal: 0.6 }), col: k.block({ size: [0.12, 1.4, 2.6], parent: g, color: '--c-south', metal: 0.5 }), foot: k.rod({ r: 0.07, parent: g }), foot2: k.rod({ r: 0.07, parent: g }),
      lamp: k.solid(new THREE.ConeGeometry(0.42, 0.8, 32, 1, true), { parent: g, color: '--c-south', metal: 0.5 }), ph: Array.from({ length: PH }, () => createPhoton(k, { parent: g, max: 60 })), el: createBalls(k, { n: 40, r: 0.11, parent: g }), bars: k.bars({ parent: g, n: 4 }),
    }));
    C.on('box', (g) => ({
      l: k.block({ size: [0.3, 1.6, 3.6], parent: g, color: '--c-south', metal: 0.4 }), r: k.block({ size: [0.3, 1.6, 3.6], parent: g, color: '--c-south', metal: 0.4 }),
      wave: k.curve({ parent: g, width: 4, color: SIG }), prob: k.trace({ parent: g, color: GOOD, opacity: 0.4 }), zero: k.curve({ parent: g, width: 1.4, color: '--ink-dim', dashed: true }), rung: Array.from({ length: 5 }, () => k.rod({ r: 0.035, parent: g, color: DIM })), ball: [0, 1].map(() => k.ball({ r: 0.13, parent: g, color: EL, shadow: 0 })), size: k.axis(),
    }));
    C.on('bohr', (g) => ({
      nuc: k.ball({ r: 0.17, parent: g, color: BAD, shadow: 0 }), rings: Array.from({ length: 7 }, () => k.curve({ parent: g, max: 80, width: 1.6, color: '--ink-dim' })), el: k.ball({ r: 0.12, parent: g, color: EL, shadow: 0 }), ph: createPhoton(k, { parent: g, width: 4 }),
      screen: k.block({ size: [4.4, 0.1, 1.5], parent: g, color: '--panel' }), lines: Array.from({ length: 6 }, () => k.curve({ parent: g, max: 2, width: 3, color: EL })), scale: k.axis(),
    }));

    const draw = {
      photo(S, t) {
        const m = METALS[state.metal], E = photonEnergy(state.lam), K = kmax(state.lam, m.phi), rgb = spectral(state.lam), n = Math.round(state.bright), out = [];
        S.plate.set(PLATE, 0, 0.1); S.col.set(COL, 0, 0.1); S.foot.between([PLATE, 0, -2.4], [PLATE, 0, -1.4]); S.foot2.between([COL, 0, -2.4], [COL, 0, -1.2]);
        const src = [0.4, 2.75]; S.lamp.set(src[0], 0, src[1]); S.lamp.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(4, 0, 2.7).normalize());
        let hit = 0, live = 0;
        // one photon every 1/n s; each lands on its own spot, and 1.6 s of flight
        const N = 12 * n;
        for (let i = 0; i < N; i++) { const age = ((t - i / n) % 12 + 12) % 12, spot = 1.15 * Math.sin(i * 2.4) + 0.05, y = -0.35 * Math.cos(i * 1.7);
          if (age < FLY && live < PH) { const u = age / FLY, x1 = PLATE + 0.15, dx = x1 - src[0], dz = spot - src[1], L = Math.hypot(dx, dz), s = u * L; S.ph[live].set([src[0] + dx * u, y - 0.1, src[1] + dz * u], [dx / L, dz / L], mix(0.13, 0.42, clamp((state.lam - 150) / 650)), { len: 1, from: -s, to: L - s }); S.ph[live].rgb(rgb); live++; }
          const e = age - FLY; if (e > 0 && e < 0.35) hit = Math.max(hit, 1 - e / 0.35);
          if (e > 0 && K > 0) { const v = 1.5 * Math.sqrt(K / 0.74), x = PLATE + 0.2 + v * e; if (x < COL - 0.1 && out.length < 40) out.push([x, y - 0.1, spot + 0.12 * Math.sin(i * 5) * e]); } }
        for (let i = live; i < PH; i++) S.ph[i].show(false); S.plate.glow(0.35 * hit);
        out.forEach((p, i) => S.el.set(i, ...p, css(EL))); S.el.done(out.length);
        // energy budget: what the photon brings against the price of getting out
        const h = (v) => v * 0.42, z0 = -2.4; S.bars.set(0, 4.7, 0, 0.45, h(E), `rgb(${rgb.map((v) => Math.round(255 * v)).join()})`); S.bars.set(1, 5.4, 0, 0.45, h(m.phi), css(DIM)); S.bars.set(2, 5.4, 0, 0.45, h(K), css(GOOD), z0 + h(m.phi)); S.bars.done(K > 0 ? 3 : 2);
        k.say('b0', `photon ${fmt(E)} eV`, 4.55, 0, z0 + h(E) + 0.25); k.say('b1', `to get out ${m.phi}`, 6.95, 0, z0 + h(m.phi) * 0.45); k.say('b2', K > 0 ? `left over ${fmt(K)}` : '', 6.95, 0, z0 + h(m.phi + K / 2) + 0.12, GOOD);
        k.say('pl', m.label, PLATE, 0, 1.95); k.say('co', 'collector', COL, 0, 1.65); k.say('no', K > 0 ? '' : 'no electrons', -0.4, 0, 0.1, BAD);
        const ls = samples(150, 800, 200); plots.kmax.draw({ xlim: [150, 800], ylim: [0, 6.5], cursor: state.lam, series: [{ x: ls, y: ls.map((l) => kmax(l, m.phi)), color: GOOD, label: `fastest electrons (eV) vs wavelength (nm)` }], markers: [{ x: state.lam, y: K, color: '--accent', r: 5 }] });
        hud.set('a', K > 0 ? `Each electron leaves with up to ${fmt(E)} − ${m.phi} = ${fmt(K)} eV` : `A photon brings ${fmt(E)} eV; getting out of ${m.label.toLowerCase()} costs ${m.phi} eV. No electrons.`, K > 0 ? 'good' : 'bad');
        hud.set('b', `${m.label} needs a wavelength below ${fmt(threshold(m.phi))} nm`);
      },
      box(S, t) {
        const a = Math.round(state.a), b = Math.round(state.b) || a, L = state.L, w = 3 * L, cx = -1.6, x0 = cx - w / 2, z0 = 0.75, ph = 2 * Math.PI * t / 12, xs = samples(0, 1, 160), px = xs.map((u) => x0 + w * u);
        const m = L * 1e-9, one = (n, u) => psi(n, u * m, m) * Math.sqrt(m / 2);
        S.l.set(x0 - 0.15, 0, -0.6); S.r.set(x0 + w + 0.15, 0, -0.6); S.zero.set([x0, 0, z0 - 0.7, x0 + w, 0, z0 - 0.7]);
        const re = xs.map((u) => (a === b ? one(a, u) * Math.cos(a * a * ph) : (one(a, u) * Math.cos(a * a * ph) + one(b, u) * Math.cos(b * b * ph)) / Math.SQRT2));
        S.wave.set(px.flatMap((x, i) => [x, 0, z0 - 0.7 + 0.72 * re[i]]));
        // the slow clock turns state n by n² turns in 12 s, so the pattern beats b² − a² times
        const w12 = Math.abs(boxEnergy(b, m) - boxEnergy(a, m)), beat = a === b ? 0 : 4.135667696e-15 / w12 * Math.abs(b * b - a * a) * t / 12;
        S.prob.set(px, xs.map((u) => density(a, b, u * m, m, beat) * m * 0.36), -0.5, -2.38);
        k.say('w', 'the wave', x0 - 0.95, 0, z0 - 0.6, SIG); k.say('p', 'chance to find it', x0 - 1.2, -0.5, -1.9, GOOD);
        S.size.set(x0, x0 + w, -1.1, -2.4, [], ''); k.say('L', `L = ${fmt(L)} nm`, cx, -1.1, -2.72);
        // energy ladder on the right, in eV, scaled so that five rungs of a 1 nm box fill it
        const X0 = 4, top = 4.6 / boxEnergy(5, 1e-9), z = (e) => -2.2 + Math.min(4.75, e * top); let last = -9;
        for (let n = 1; n <= 5; n++) { const e = boxEnergy(n, m), on = n === a || n === b, q = z(e), off = e * top > 4.7; if (off) { S.rung[n - 1].show(false); k.say(`r${n}`, ''); continue; } S.rung[n - 1].color(on ? '--accent' : DIM); S.rung[n - 1].between([X0, 0, q], [X0 + 1.3, 0, q]); k.say(`r${n}`, on || q - last > 0.32 ? `n = ${n}: ${fmt(e)} eV` : '', X0 + 2.05, 0, q, on ? '--accent' : ''); if (on || q - last > 0.32) last = q; }
        [a, b].forEach((n, i) => { if (i && a === b || boxEnergy(n, m) * top > 4.7) S.ball[i].show(false); else S.ball[i].set(X0 + 0.65, 0, z(boxEnergy(n, m)) + 0.17); });
        const Ea = boxEnergy(a, m), Eb = boxEnergy(b, m);
        hud.set('a', a === b ? `${a} half-wave${a > 1 ? 's' : ''} in ${fmt(L)} nm: energy ${fmt(Ea)} eV` : `States ${a} and ${b} together: the chance moves back and forth every ${fmt(4.135667696 / Math.abs(Eb - Ea))} fs`, 'good');
        hud.set('b', a === b ? 'The wave swings, but the chance of finding the electron at each place stays the same' : `A drop between the two states would give a photon of ${fmt(Math.abs(Eb - Ea))} eV, ${fmt(HC_EV_NM / Math.abs(Eb - Ea))} nm`);
      },
      bohr(S, t) {
        const [n1, name] = SERIES[state.series], up = Math.max(n1 + 1, Math.round(state.up)), lam = line(n1, up), dE = level(up) - level(n1), u = t % 6, X = -3.3, Z = 0.15, col = spectral(lam);
        S.nuc.set(X, 0, Z).glow(0.3);
        for (let n = 1; n <= 7; n++) { const p = samples(0, 2 * Math.PI, 73).flatMap((q) => [X + R(n) * Math.cos(q), 0, Z + R(n) * Math.sin(q)]), on = n === n1 || n === up; S.rings[n - 1].color(on ? '--accent' : '--ink-dim').set(p); S.rings[n - 1].material.linewidth = on ? 2.6 : 1; k.say(`n${n}`, on ? `n = ${n}` : '', X, 0, Z + R(n) + 0.17, '--accent'); }
        // 0–1.6 s high level, drop, photon out; 5.2 s lifted back
        const down = smooth((u - 1.6) / 0.5) * (1 - smooth((u - 5.3) / 0.6)), r = mix(R(up), R(n1), down), ang = 2 * Math.PI * (t / 6) * 2;
        S.el.set(X + r * Math.cos(ang), -0.05, Z + r * Math.sin(ang)).glow(0.35);
        const all = Array.from({ length: 7 - n1 }, (_, i) => line(n1, n1 + 1 + i)), lo = all.at(-1) * 0.93, hi = all[0] * 1.05, sx = (l) => 1.3 + 4 * (l - lo) / (hi - lo), z1 = 0.6;
        S.screen.set(3.3, 0, z1); S.scale.set(1.1, 5.5, 0, z1 - 1, [lo, (lo + hi) / 2, hi].map((l) => [sx(l), fmt(Math.round(l), 4)]), 'nm');
        const fly = clamp((u - 1.9) / 1.6), hit = smooth((u - 3.3) / 0.3) * (1 - smooth((u - 5.2) / 0.6));
        for (let i = 0; i < 6; i++) { const n = n1 + 1 + i, c = S.lines[i]; if (n > 7) { c.object.visible = false; continue; } c.object.visible = true; const l = line(n1, n), x = sx(l), on = n === up; c.set([x, -0.08, z1 - 0.7, x, -0.08, z1 + 0.7]); c.material.linewidth = on ? 3 + 5 * hit : 2; const q = spectral(l), f = on ? 0.45 + 0.55 * hit : 0.4; c.material.color.setRGB(q[0] * f, q[1] * f, q[2] * f); }
        if (fly > 0 && fly < 1) { const a = [X + R(n1), Z], b = [sx(lam), z1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); S.ph.set([mix(a[0], b[0], fly), -0.3, mix(a[1], b[1], fly)], [(b[0] - a[0]) / L, (b[1] - a[1]) / L], mix(0.16, 0.42, clamp((lam - 100) / 900)), { len: 1.3, amp: 0.2, from: -fly * L, to: (1 - fly) * L }); S.ph.rgb(col); } else S.ph.show(false);
        k.say('sp', `spectrum of hydrogen (${name})`, 3.3, 0, z1 + 1.05); k.say('hf', fly > 0.05 && fly < 0.95 ? `${fmt(dE)} eV` : '', mix(X + R(n1), sx(lam), fly), -0.3, mix(Z, z1, fly) + 0.5);
        hud.set('a', `From ${up} to ${n1}: ${fmt(level(up))} − (${fmt(level(n1))}) = ${fmt(dE)} eV`, 'good');
        hud.set('b', `Photon: 1240 / ${fmt(dE)} = ${fmt(lam, 4)} nm${lam < 380 ? ', ultraviolet' : lam > 750 ? ', infrared' : ''}. Level sizes are not to scale.`);
      },
    };
    return C.run(draw, { photo: 12, box: 12, bohr: 6 });
  },
};
