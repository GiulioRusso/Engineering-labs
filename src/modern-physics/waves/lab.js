// Matter waves as experiments: electrons fired one by one at two slits, a packet that is let go and spreads, a packet
// that meets a wall it cannot climb, and an X-ray photon that bounces off an electron.
import * as THREE from 'three';
import { createKit, KITCAMS, clamp, mix, smooth, fmt, samples } from '../../lib/viz/kit.js';
import { createPhoton } from '../scene.js';
import { lambdaE, twoSlit, hits, spread, barrier, wavenumber, transmission, compton, LC, HBAR, ME, E as QE } from './model.js';

const SIG = '--c-B', GOOD = '--c-v', BAD = '--c-north', EL = '--c-E', HOT = '--c-I', DIM = '--c-ref', D = 14, NE = 3000, TM = 3.5e-3;
const SCREEN = 3.6, SLIT = -1, GUN = -5, WY = 2.6; // slits: along x; the screen spans ±WY in y

export default {
  id: 'waves', title: 'Matter waves', size: 6, plain: true, cam: 'front', cameras: { ...KITCAMS, gun: { pos: [-4.5, -10, 9.5], target: [0, 0, 0] } }, duration: D,
  defaults: { eV: 50, d: 200, a: 50, detector: false, sigma: 1, k0: 4, chirp: 0, E: 2, V0: 5, w: 0.2, theta: 90, lam: 10 },
  cases: [
    { id: 'slits', label: 'Electrons through two slits', cam: 'gun', idea: 'Electrons are fired one at a time. Each one makes a single dot, yet the dots pile up in stripes, as if a wave had gone through both slits.', plots: ['count'], examples: [
      { id: 'detector', label: 'Watch which slit: no stripes', controls: ['detector'], set: { detector: true } },
      { id: 'fast', label: 'Faster electrons: finer stripes', controls: ['eV'], set: { eV: 500 } },
    ] },
    { id: 'uncertainty', label: 'Uncertainty', cam: 'flat', idea: 'Squeeze an electron into a small place and its speed becomes uncertain. Let it go: the tighter it was held, the faster it spreads.', plots: [], examples: [
      { id: 'narrow', label: 'Squeeze harder: it bursts apart', controls: ['sigma'], set: { sigma: 0.4 } },
      { id: 'chirp', label: 'A chirp: more than the minimum', controls: ['chirp', 'sigma'], set: { chirp: 0.4 } },
    ] },
    { id: 'tunnel', label: 'Tunnelling', cam: 'flat', idea: 'The electron has less energy than the wall is high, so a ball would always bounce back. A wave leaks into the wall, and if the wall is thin a little comes out on the other side.', plots: ['thick'], examples: [
      { id: 'thick', label: 'Twice as thick: far less gets through', controls: ['w'], set: { w: 0.4 } },
      { id: 'above', label: 'Above the wall: still some reflection', controls: ['E'], set: { E: 6, w: 0.5 } },
    ] },
    { id: 'compton', label: 'Compton scattering', cam: 'flat', idea: 'A photon hits an electron like one billiard ball hits another. The electron takes some energy, so the photon leaves with a longer wavelength.', plots: ['shift'], examples: [
      { id: 'back', label: 'Straight back: the largest shift', controls: ['theta'], set: { theta: 180 } },
      { id: 'light', label: 'Visible light: no visible shift', controls: ['lam', 'theta'], set: { lam: 500000 } },
    ] },
  ],
  controls: [
    { title: 'Electrons and slits', show: (s) => s.case === 'slits', items: [
      { id: 'detector', label: 'Watch which slit each electron takes', type: 'check', color: BAD }, { id: 'eV', label: 'Electron energy', unit: 'eV', min: 10, max: 2000, log: true },
    ] },
    { title: 'More: the slits', fold: true, show: (s) => s.case === 'slits', items: [
      { id: 'd', label: 'Distance between the slits', unit: 'nm', min: 100, max: 500, log: true }, { id: 'a', label: 'Slit width', unit: 'nm', min: 10, max: 100, step: 1 },
    ] },
    { title: 'The packet', show: (s) => s.case === 'uncertainty', items: [
      { id: 'sigma', label: 'Width at the start Δx', unit: '', min: 0.3, max: 2, step: 0.02 },
    ] },
    { title: 'More: the wave inside', fold: true, show: (s) => s.case === 'uncertainty', items: [
      { id: 'chirp', label: 'Chirp c', unit: '', min: 0, max: 1, step: 0.01 }, { id: 'k0', label: 'Mean wavenumber k₀', unit: '', min: 0, max: 8, step: 0.1 },
    ] },
    { title: 'Electron and wall', show: (s) => s.case === 'tunnel', items: [
      { id: 'w', label: 'Wall thickness', unit: 'nm', min: 0.05, max: 1, step: 0.01 }, { id: 'E', label: 'Electron energy E', unit: 'eV', min: 0.5, max: 10, step: 0.05 }, { id: 'V0', label: 'Wall height V₀', unit: 'eV', min: 0.5, max: 10, step: 0.05 },
    ] },
    { title: 'Photon on an electron', show: (s) => s.case === 'compton', items: [
      { id: 'theta', label: 'Photon leaves at angle θ', unit: '°', min: 0, max: 180, step: 1 }, { id: 'lam', label: 'Incoming wavelength', unit: 'pm', min: 1, max: 1e6, log: true },
    ] },
  ],
  plots: ['count', 'thick', 'shift'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.4 }), C = k.cases(), memo = {};
    const once = (id, key, f) => (memo[id]?.key === key ? memo[id].v : (memo[id] = { key, v: f() }).v);

    C.on('slits', (g) => {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NE * 3), 3));
      const dots = new THREE.Points(geo, new THREE.PointsMaterial({ size: 3.2, sizeAttenuation: false })); dots.frustumCulled = false; dots.userData.noFit = true; g.add(dots); k.keep({ theme: () => dots.material.color.set(ctx.cssVar(GOOD)) }).theme();
      return { dots, gun: k.solid(new THREE.CylinderGeometry(0.3, 0.42, 1.1, 32).rotateZ(-Math.PI / 2), { parent: g, color: '--c-south', metal: 0.5 }), foot: k.rod({ r: 0.08, parent: g }),
        plate: [-1.34, 0, 1.34].map((y, i) => k.block({ size: [0.1, i === 1 ? 0.5 : 1.8, 2], parent: g, color: DIM, metal: 0.5 })), screen: k.block({ size: [0.08, 2 * WY + 0.3, 3.4], parent: g, color: '--panel' }),
        el: k.ball({ r: 0.13, parent: g, color: EL, shadow: 0 }), rip: [0, 1].map(() => k.curve({ parent: g, max: 260, width: 2, color: SIG })), hit: k.ball({ r: 0.1, parent: g, color: EL, shadow: 0 }), eye: [0, 1].map(() => k.ball({ r: 0.13, parent: g, color: BAD, shadow: 0 })) };
    });
    C.on('uncertainty', (g) => ({ x: k.trace({ parent: g, color: GOOD, opacity: 0.4 }), re: k.curve({ parent: g, max: 700, width: 1.8, color: SIG }), jaw: [0, 1].map(() => k.block({ size: [0.35, 1.3, 2.4], parent: g, color: '--c-south', metal: 0.5 })), v: k.trace({ parent: g, color: HOT, opacity: 0.4 }), wx: k.rod({ r: 0.06, parent: g, color: GOOD }), wv: k.rod({ r: 0.06, parent: g, color: HOT }) }));
    C.on('tunnel', (g) => ({ wall: k.block({ size: [1, 1.6, 1], parent: g, color: DIM }), p: k.trace({ parent: g, color: GOOD, opacity: 0.45, max: 260 }), far: k.trace({ parent: g, color: GOOD, opacity: 0.45, max: 260 }), re: k.curve({ parent: g, max: 260, width: 1.8, color: SIG }), re2: k.curve({ parent: g, max: 260, width: 1.8, color: SIG }), lev: k.curve({ parent: g, max: 1, width: 1.4, color: '--ink-dim', dashed: true }) }));
    C.on('compton', (g) => ({ in: createPhoton(k, { parent: g, width: 4, max: 160 }), out: createPhoton(k, { parent: g, width: 4, max: 160 }), e: k.ball({ r: 0.24, parent: g, color: GOOD }), path: k.curve({ parent: g, max: 1, width: 1.4, color: '--ink-dim', dashed: true }), arc: k.curve({ parent: g, max: 60, width: 2, color: '--accent' }), ray: k.curve({ parent: g, max: 2, width: 1.4, color: '--ink-dim', dashed: true }) }));

    const draw = {
      slits(S, t) {
        const lam = lambdaE(state.eV), d = state.d * 1e-9, a = state.a * 1e-9, det = state.detector;
        const H = once('hits', `${state.eV},${state.d},${state.a},${det}`, () => { const h = hits(NE, lam, d, a, det, TM); let s = 5; const z = h.map(() => { s = (s * 16807) % 2147483647; return 3 * (s / 2147483647 - 0.5); }); const p = S.dots.geometry.attributes.position; h.forEach((q, i) => p.setXYZ(i, SCREEN - 0.06, -q / TM * WY, z[i])); p.needsUpdate = true; return { h, z }; });
        const n = Math.max(1, Math.round(NE * clamp((t - 0.9) / (D - 3)) ** 2.4)); S.dots.geometry.setDrawRange(0, t > 0.9 ? n : 0);
        S.gun.set(GUN - 0.4, 0, 0); S.foot.between([GUN - 0.4, 0, -2.4], [GUN - 0.4, 0, -0.35]); S.plate.forEach((p, i) => p.set(SLIT, [-1.34, 0, 1.34][i], 0)); S.screen.set(SCREEN, 0, 0);
        // one flight a second is drawn: a ball to the slits, ripples behind them, a dot
        const i = Math.floor(t), u = t - i, th = H.h[i * 7 % NE], to = [SCREEN - 0.1, -th / TM * WY, H.z[i * 7 % NE] * 0.3], side = i * 7 % 2 ? 1 : -1, yS = 0.345;
        if (u < 0.42) S.el.set(mix(GUN + 0.2, SLIT, u / 0.42), 0, 0).glow(0.4); else S.el.show(false);
        [1, -1].forEach((s, j) => { const c = S.rip[j], on = u >= 0.42 && u < 0.92 && (!det || s === side), seg = []; c.object.visible = on; if (!on) return; const R = 0.3 + (SCREEN - SLIT) * (u - 0.42) / 0.5;
          for (const r of [R, R - 0.45, R - 0.9]) if (r > 0.15) for (let q = 0; q < 40; q++) for (const w of [q, q + 1]) { const b = -1.15 + 2.3 * w / 40; seg.push(SLIT + Math.min(SCREEN - SLIT - 0.06, r * Math.cos(b)), s * yS + r * Math.sin(b), 0); } c.segments(seg); });
        if (u > 0.9) S.hit.set(...to).glow(1); else if (u < 0.15 && i > 0) { const o = (i - 1) * 7 % NE; S.hit.set(SCREEN - 0.1, -H.h[o] / TM * WY, H.z[o] * 0.3).glow(1); } else S.hit.show(false);
        S.eye.forEach((e, j) => { if (!det) return e.show(false); e.set(SLIT + 0.25, [1, -1][j] * yS, 0.9).glow(u > 0.4 && u < 0.7 && [1, -1][j] === side ? 1 : 0); });
        k.say('g', 'electron gun', GUN - 0.4, 0, 0.75); k.say('s', det ? 'two slits, watched' : 'two slits', SLIT, 0, 1.3, det ? BAD : ''); k.say('n', t > 0.9 ? `${n} electron${n > 1 ? 's' : ''}` : 'screen', SCREEN, 0, 2.1);
        const nb = 70, cnt = new Array(nb).fill(0); for (let q = 0; q < n; q++) cnt[Math.min(nb - 1, Math.floor((H.h[q] + TM) / (2 * TM) * nb))]++;
        const xs = samples(-TM, TM, 400), I = xs.map((x) => twoSlit(x, lam, d, a, det)), area = I.reduce((s, v) => s + v, 0) / 400, sc = n / nb / area, bx = [], by = []; cnt.forEach((c, q) => { bx.push((-TM + 2 * TM * q / nb) * 1e3, (-TM + 2 * TM * (q + 1) / nb) * 1e3); by.push(c, c); });
        plots.count.draw({ xlim: [-TM * 1e3, TM * 1e3], series: [{ x: bx, y: by, color: GOOD, label: 'electrons counted vs angle on the screen (mrad)' }, { x: xs.map((x) => x * 1e3), y: I.map((v) => v * sc), color: HOT, dash: [5, 4], label: 'what a wave would give' }] });
        hud.set('a', det ? 'The slit of each electron is known: the stripes are gone' : `Wavelength of a ${fmt(state.eV)} eV electron: ${fmt(lam * 1e12)} pm. Stripes ${fmt(lam / d * 1e3)} mrad apart`, det ? 'bad' : 'good');
        hud.set('b', 'One flight per second is drawn; the dots come in faster and faster to save time');
      },
      uncertainty(S, t) {
        const s0 = state.sigma, c = state.chirp, u = t % 10, hold = 2.6, tau = u < hold ? 0 : 3.2 * clamp((u - hold) / 6.4), W = spread(s0, c, tau), dK = W.dK, sx = 0.75, X = -2.6, V = 4.2, R = 3.35, sv = 0.62;
        const xs = samples(-R, R, 420), z0 = -0.6, amp = (q) => Math.exp(-q * q / (4 * W.dX ** 2)) * Math.min(1.6, Math.sqrt(1 / W.dX)), px = xs.map((q) => X + q);
        S.x.set(px, xs.map((q) => 1.05 * amp(q / sx) ** 2), 0, z0);
        // the wave under the hump: wavelength set by the mean speed, stretched ahead and squeezed behind as the packet spreads
        S.re.set(xs.flatMap((q) => { const x = q / sx; return [X + q, -0.05, z0 - 0.9 + 0.55 * amp(x) * Math.cos(state.k0 * x + W.curve * x * x)]; }));
        const g = clamp((u - hold) / 0.5), back = smooth((u - 9.4) / 0.6), open = g * (1 - back), J = 2.3 * s0 * sx + 0.18 + 1.2 * open; S.jaw.forEach((j, i) => j.set(X + (i ? 1 : -1) * Math.min(J, R + 0.3), 0, -0.6 + 3.2 * open)); S.jaw.forEach((j) => j.fade(1 - 0.92 * open));
        const vs = samples(-2.1, 2.1, 200), pk = Math.min(2.6, 0.9 / dK); S.v.set(vs.map((q) => V + q), vs.map((q) => pk * Math.exp(-((q / sv) ** 2) / (2 * dK * dK))), 0, -1.5);
        S.wx.between([X - Math.min(R, W.dX * sx), -0.4, z0 - 1.7], [X + Math.min(R, W.dX * sx), -0.4, z0 - 1.7]); S.wv.between([V - Math.min(2.1, dK * sv), -0.4, -1.75], [V + Math.min(2.1, dK * sv), -0.4, -1.75]);
        k.say('x', u < hold ? 'held between two walls' : 'let go', X, 0, 1.95); k.say('v', 'speeds it may have', V, 0, Math.min(1.6, pk - 1.5) + 0.35, HOT); k.say('dx', `Δx = ${fmt(W.dX)}`, X, -0.4, z0 - 1.42, GOOD); k.say('dv', `Δk = ${fmt(dK)}`, V, -0.4, -2.1, HOT);
        hud.set('a', `At the start Δx · Δk = ${fmt(s0)} × ${fmt(dK)} = ${fmt(s0 * dK)}${c ? ', above the minimum of 0.5' : ', the smallest possible'}`, c ? '' : 'good');
        hud.set('b', 'k stands for the speed (momentum = ħk). Never both narrow: Δx · Δp is at least ħ/2');
      },
      tunnel(S, t) {
        const { E, V0, w } = state, SC = 1.6, a = w * 1e-9, x0 = -2.1e-9, s = 0.42e-9, kc = wavenumber(E, 0)[0], v = HBAR * kc / ME, NX = 240;
        // the packet is a sum of exact waves of slightly different energy, each matched at the two faces of the wall
        const P = once('pk', `${E},${V0},${w}`, () => {
          const n = 61, dk = 1 / (2 * s), ks = samples(Math.max(0.05 * kc, kc - 3.2 * dk), kc + 3.2 * dk, n), xs = [...samples(-3.6e-9, 0, NX), ...samples(a, 3.6e-9, NX)], re = new Float64Array(n * 2 * NX), im = new Float64Array(n * 2 * NX), om = [];
          ks.forEach((q, i) => { const e = (HBAR * q) ** 2 / (2 * ME) / QE, B = barrier(e, V0, a), g = Math.exp(-(((q - kc) / (2 * dk)) ** 2)), cr = g * Math.cos(-q * x0), ci = g * Math.sin(-q * x0); om.push(e * QE / HBAR); xs.forEach((x, j) => { const [r, m] = B.psi(x); re[i * 2 * NX + j] = r * cr - m * ci; im[i * 2 * NX + j] = r * ci + m * cr; }); });
          const at = (T) => { const R = new Float64Array(2 * NX), I = new Float64Array(2 * NX); for (let i = 0; i < n; i++) { const co = Math.cos(om[i] * T), si = -Math.sin(om[i] * T); for (let j = 0; j < 2 * NX; j++) { const p = i * 2 * NX + j; R[j] += re[p] * co - im[p] * si; I[j] += re[p] * si + im[p] * co; } } return { R, I }; };
          const q0 = at(0), nm = Math.max(...q0.R.map((r, j) => Math.hypot(r, q0.I[j]))), q1 = at(-1.95 * x0 / v); let far = 0; for (let j = NX; j < 2 * NX; j++) far = Math.max(far, (Math.hypot(q1.R[j], q1.I[j]) / nm) ** 2);
          return { xs, at, nm, gain: Math.max(1, 10 ** Math.ceil(Math.log10(0.12 / Math.max(far, 1e-30)))) };
        });
        const T = 2.0 * -x0 / v * (t % 10) / 9.4, { R, I } = P.at(T), ez = 0.36, Z = -2.4 + E * ez, h = V0 * ez, A = 1.25, q = (j) => (Math.hypot(R[j], I[j]) / P.nm) ** 2, X = (x) => x * 1e9 * SC, idx = samples(0, NX - 1, NX), near = idx.map((j) => X(P.xs[j])), fx = idx.map((j) => X(P.xs[NX + j]));
        S.wall.set(X(a) / 2, 0, -2.4 + h / 2); S.wall.mesh.scale.set(X(a), 1, h); S.lev.set([-3.6 * SC, 0, Z, 3.6 * SC, 0, Z]);
        S.p.set(near, idx.map((j) => A * q(j)), -0.85, Z); S.far.set(fx, idx.map((j) => Math.min(2.4, A * q(NX + j) * P.gain)), -0.85, Z);
        S.re.set(idx.flatMap((j) => [near[j], -0.9, Z + 0.55 * R[j] / P.nm])); S.re2.set(idx.flatMap((j) => [fx[j], -0.9, Z + 0.55 * R[NX + j] / P.nm * Math.sqrt(Math.min(P.gain, 1e12))]));
        const Tr = transmission(E, V0, a), pc = (x) => (x > 0.01 ? `${fmt(100 * x)} %` : `1 in ${fmt(1 / x, 2)}`);
        k.say('w', `wall: ${fmt(V0)} eV`, X(a) / 2, 0, -2.4 + h + 0.3); k.say('e', `electron: ${fmt(E)} eV`, -4.6, -0.9, Z - 0.35, GOOD); k.say('m', P.gain > 1 ? `drawn ${P.gain >= 1e6 ? `10^${Math.log10(P.gain)}` : fmt(P.gain, 6)} × taller` : '', 3.8, -0.9, Z - 0.35, GOOD);
        const ws = samples(0.05, 1, 120); plots.thick.draw({ xlim: [0.05, 1], cursor: w, series: [{ x: ws, y: ws.map((q2) => Math.log10(transmission(E, V0, q2 * 1e-9))), color: GOOD, label: 'log₁₀ of the part that gets through vs wall thickness (nm)' }] });
        hud.set('a', E < V0 ? `Through ${fmt(w)} nm of wall: ${pc(Tr)} gets through` : `Higher than the wall, yet ${pc(1 - Tr)} is turned back`, 'good');
        hud.set('b', `The height of the green hump is the chance to find the electron there. Slowed down: ${fmt(2.0 * -x0 / v * 1e15 * 10 / 9.4, 2)} fs in 10 s`);
      },
      compton(S, t) {
        const lam = state.lam * 1e-12, th = state.theta * Math.PI / 180, R = compton(lam, th), u = t % 6, T0 = 2.2, v = 2, wl = 0.3, wl2 = Math.min(1.6, wl * R.lam2 / lam), d = [Math.cos(th), Math.sin(th)], L = 1.8, Z = -0.1;
        const s1 = -v * (T0 - u); S.in.set([s1, 0, Z], [1, 0], wl, { len: L, amp: 0.3, to: -s1 }); S.in.rgb([1, 0.72, 0.1]); if (s1 > L / 2) S.in.show(false);
        const s2 = v * (u - T0), k2 = clamp((R.lam2 / lam - 1) * 3); if (s2 > -L / 2) { S.out.set([d[0] * s2, 0, Z + d[1] * s2], d, wl2, { len: L, amp: 0.3, from: -s2 }); S.out.rgb([1, mix(0.72, 0.2, k2), mix(0.1, 0.08, k2)]); } else S.out.show(false);
        const ve = Math.min(1.7, 0.35 * Math.sqrt(R.Ke / 1e3)), g = Math.max(0, u - T0), e = [Math.cos(-R.phi) * ve * g, Math.sin(-R.phi) * ve * g]; S.e.set(e[0], 0, Math.max(-2.1, Z + e[1])).glow(0.5 * Math.exp(-3 * g) * (u > T0 ? 1 : 0));
        S.path.set([-5.2, 0, Z, 3.4, 0, Z]); S.ray.set([0, 0, Z, 3 * d[0], 0, Z + 3 * d[1]]); S.arc.set(samples(0, th, 50).flatMap((q) => [0.8 * Math.cos(q), 0, Z + 0.8 * Math.sin(q)]));
        k.say('th', state.theta > 8 ? `θ = ${fmt(state.theta)}°` : '', 1.3 * Math.cos(th / 2) + 0.15, 0, Z + 1.15 * Math.sin(th / 2), '--accent'); k.say('in', u < T0 + 0.5 ? `in: ${fmt(state.lam, 4)} pm` : '', -4.1, 0, Z + 0.6, EL); k.say('out', u > T0 + 0.7 ? `out: ${fmt(R.lam2 * 1e12, R.lam2 > 1e-9 ? 7 : 4)} pm` : '', d[0] * 3 + (state.theta > 150 ? 0.4 : 1), 0, Z + 3 * d[1] + (state.theta > 150 ? 1 : 0.1), HOT); k.say('e', u > T0 + 0.4 && ve > 0.05 ? 'electron' : u < T0 ? 'electron at rest' : '', e[0] + 0.2, 0, Math.max(-2.1, Z + e[1]) - 0.45, GOOD);
        const ts = samples(0, 180, 121); plots.shift.draw({ xlim: [0, 180], ylim: [0, 5.2], cursor: state.theta, series: [{ x: ts, y: ts.map((q) => LC * (1 - Math.cos(q * Math.PI / 180)) * 1e12), color: HOT, label: 'wavelength gained (pm) vs angle θ (°)' }] });
        hud.set('a', `Wavelength grows by ${fmt(R.dl * 1e12)} pm: ${fmt(100 * R.dl / lam, 2)} % of ${fmt(state.lam, 4)} pm`, R.dl / lam > 0.01 ? 'good' : '');
        hud.set('b', `Photon ${fmt(R.E1 / 1e3)} → ${fmt(R.E2 / 1e3)} keV; the electron flies off with ${fmt(R.Ke / 1e3)} keV`);
      },
    };
    return C.run(draw, { slits: D, uncertainty: 10, tunnel: 10, compton: 6 });
  },
};
