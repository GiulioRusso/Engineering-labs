// Sampling: a ball that bobs in the dark, seen only when a lamp flashes; the curve rebuilt from the flashes, one sinc
// for each; a fast ball and a slow one that no flash can tell apart; a filmed wheel; and the copies of a spectrum that
// slide into each other when the sampling rate drops.
import { createKit, KITCAMS, clamp, fmt, samples, smooth } from '../../lib/viz/kit.js';
import { sinc, aliasOf, signedAlias, reconstruct, gpulse, gspec, replicas } from './model.js';

const TAU = 2 * Math.PI, SIG = '--c-ref', DOT = '--c-E', COPY = '--c-I', GOOD = '--c-v', BAD = '--c-north', X0 = -4, X1 = 5, XB = -4.9, tx = (t) => X0 + (X1 - X0) * t;
const DUR = { tone: 12, rebuild: 12, alias: 12, wheel: 10, replicas: 0 };

export default {
  id: 'sampling', title: 'Sampling', size: 6, plain: true, cam: 'front', cameras: { ...KITCAMS, depth: { pos: [5, -14, 7], target: [0, 1, 0] } }, duration: 12,
  defaults: { f0: 4, fs: 22, fa: 7, fsa: 10, rps: 3, fps: 24, B: 3, fsb: 20 },
  cases: [
    { id: 'tone', label: 'Sample a tone', idea: 'A ball bobs in the dark and you see it only when a lamp flashes. Flash more than twice per bob and the flashes tell you the whole movement.', plots: ['a'], examples: [
      { id: 'ok', label: '5.5 flashes per bob: easy', controls: ['fs'], set: { fs: 22 } },
      { id: 'edge', label: '2.1 per bob: still enough', controls: ['fs'], set: { fs: 8.5 } },
      { id: 'alias', label: '1.5 per bob: fooled', controls: ['fs'], set: { fs: 6 } },
    ] },
    { id: 'rebuild', label: 'Sinc reconstruction', cam: 'depth', idea: 'Every sample raises one sinc, as tall as the sample. Add them all up and the curve between the samples comes back.', plots: ['b'], examples: [
      { id: 'fine', label: 'Many samples per cycle', controls: ['fs'], set: { fs: 20 } },
      { id: 'tight', label: '2.25 per cycle: still exact', controls: ['fs'], set: { fs: 9 } },
      { id: 'under', label: 'Too few: rebuilds the wrong tone', controls: ['fs'], set: { fs: 6 } },
    ] },
    { id: 'alias', label: 'Aliasing', idea: 'Two balls, one fast and one slow, are at the same height at every flash. From the flashes alone nobody can say which one was there.', plots: ['a'], examples: [
      { id: 'pair', label: '7 Hz at 10 flashes/s looks like 3 Hz', controls: ['fa'], set: { fa: 7 } },
      { id: 'near', label: 'Just below the flash rate: very slow', controls: ['fa'], set: { fa: 9.6 } },
      { id: 'multiple', label: 'Exactly twice: it stands still', controls: ['fa'], set: { fa: 20 } },
    ] },
    { id: 'wheel', label: 'Wagon wheel', idea: 'A film is a series of still pictures. If the wheel turns almost one spoke between two pictures, it seems to turn backwards.', plots: ['w'], examples: [
      { id: 'still', label: 'One spoke per picture: frozen', controls: ['rps'], set: { rps: 4, fps: 24 } },
      { id: 'back', label: 'A bit less: turns backwards', controls: ['rps'], set: { rps: 3.8, fps: 24 } },
    ] },
    { id: 'replicas', label: 'Spectral replicas', idea: 'Sampling makes copies of the spectrum, one every fs. Sample too slowly and the copies run into the original.', plots: ['r'], examples: [
      { id: 'apart', label: 'fs = 30 Hz: far apart', controls: ['fsb'], set: { fsb: 30 } },
      { id: 'touch', label: 'fs = 18 Hz: they just touch', controls: ['fsb'], set: { fsb: 18 } },
      { id: 'crash', label: 'fs = 6 Hz: they crash', controls: ['fsb'], set: { fsb: 6 } },
    ] },
  ],
  controls: [
    { title: 'Ball and lamp', show: (s) => s.case === 'tone' || s.case === 'rebuild', items: [{ id: 'fs', label: 'Samples per second fs', unit: 'Hz', min: 3, max: 40, step: 0.5 }, { id: 'f0', label: 'Tone f₀', unit: 'Hz', min: 1, max: 8, step: 0.5 }] },
    { title: 'Balls and lamp', show: (s) => s.case === 'alias', items: [{ id: 'fa', label: 'Fast ball', unit: 'Hz', min: 0.2, max: 25, step: 0.1 }, { id: 'fsa', label: 'Flashes per second fs', unit: 'Hz', min: 4, max: 30, step: 0.5 }] },
    { title: 'Wheel', show: (s) => s.case === 'wheel', items: [{ id: 'rps', label: 'Wheel speed', unit: 'turns/s', min: 0, max: 8, step: 0.05 }, { id: 'fps', label: 'Pictures per second', unit: '1/s', min: 6, max: 60, step: 1 }] },
    { title: 'Pulse', show: (s) => s.case === 'replicas', items: [{ id: 'fsb', label: 'Sampling rate fs', unit: 'Hz', min: 3, max: 40, step: 0.5 }, { id: 'B', label: 'Pulse bandwidth B', unit: 'Hz', min: 0.5, max: 6, step: 0.25 }] },
  ],
  plots: ['a', 'b', 'w', 'r'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, time, hud, plots } = ctx, k = createKit(ctx, { floor: -2.3 }), sets = {}, on = (id, make) => { const g = k.group(); sets[id] = { g, ...make(g) }; }, tr = (g, color, o = {}) => k.trace({ parent: g, color, max: 900, width: 3, opacity: 0.12, y: 0, z: 0, ...o });
    const post = (g, r = 0.075) => Array.from({ length: 46 }, () => ({ s: k.rod({ parent: g, r: 0.018, color: DOT }), b: k.ball({ parent: g, r, color: DOT, shadow: 0 }) }));
    const put = (P, i, x, z0, z, glow = 0) => { const p = P[i]; if (!p) return; p.s.between([x, 0, z0], [x, 0, z + 1e-4]); p.b.set(x, -0.02, z).glow(0.35 + glow); p.b.mesh.scale.setScalar(1 + glow); }, rest = (P, i) => { for (; i < P.length; i++) { P[i].s.show(false); P[i].b.show(false); } };
    const lamp = (g) => ({ head: k.ball({ r: 0.2, shadow: 0, parent: g, color: DOT }) });
    on('tone', (g) => ({ true: k.curve({ parent: g, max: 900, width: 1.6, color: SIG }), wave: tr(g, GOOD), ball: k.ball({ parent: g, r: 0.26, color: '--c-B' }), rail: k.rod({ parent: g, r: 0.03, color: SIG }), lamp: lamp(g), beam: k.curve({ parent: g, max: 2, width: 2.4, color: DOT }), P: post(g), link: k.curve({ parent: g, max: 1, width: 1.2, color: SIG, dashed: true }) }));
    on('rebuild', (g) => ({ ks: Array.from({ length: 41 }, () => tr(g, COPY, { width: 1.4, opacity: 0.1, max: 300 })), sum: tr(g, GOOD), goal: k.curve({ parent: g, max: 900, width: 1.6, color: SIG, dashed: true }), P: post(g) }));
    on('alias', (g) => ({ fast: k.curve({ parent: g, max: 1600, width: 1.6, color: SIG }), slow: tr(g, COPY), b1: k.ball({ parent: g, r: 0.24, color: SIG }), b2: k.ball({ parent: g, r: 0.24, color: COPY }), r1: k.rod({ parent: g, r: 0.03, color: SIG }), r2: k.rod({ parent: g, r: 0.03, color: SIG }), lamp: lamp(g), beam: k.curve({ parent: g, max: 2, width: 2.4, color: DOT }), P: post(g) }));
    const cart = (g) => ({ rim: k.wheel({ parent: g, knob: COPY }), sp: Array.from({ length: 6 }, () => k.rod({ parent: g, r: 0.07, color: '--c-B' })) });
    on('wheel', (g) => ({ a: cart(g), b: cart(g), frame: k.curve({ parent: g, max: 4, width: 3, color: '--ink-dim' }) }));
    on('replicas', (g) => ({ own: tr(g, '--c-B', { opacity: 0.3 }), copies: Array.from({ length: 16 }, () => tr(g, COPY, { opacity: 0.14, width: 1.8 })), over: tr(g, BAD, { opacity: 0.75, width: 0 }), win: k.curve({ parent: g, max: 6, width: 1.8, color: GOOD, dashed: true }), goal: k.curve({ parent: g, max: 700, width: 1.6, color: SIG, dashed: true }), got: tr(g, GOOD), P: post(g, 0.06) }));
    const axes = [k.axis(), k.axis()], roof = (f, fs, max) => { const x = samples(0, max, 301); plots.a.draw({ xlim: [0, max], ylim: [0, fs * 0.6], cursor: f, series: [{ x, y: x.map((v) => aliasOf(v, fs)), color: COPY, label: 'frequency you would guess (Hz) vs true frequency (Hz)' }], markers: [{ x: f, y: aliasOf(f, fs), color: f < fs / 2 ? GOOD : BAD }] }); };
    const flash = (S, u, fs, y, z, x) => { const g = Math.exp(-((u * fs) % 1) * 5); S.lamp.head.set(x, -0.2, 2.1).glow(1.6 * g); S.beam.segments(g > 0.08 ? [x, -0.2, 1.95, x - 0.3, 0, -2.2, x, -0.2, 1.95, x + 0.3, 0, -2.2] : []); return g; };

    const draw = {
      tone(S, t) {
        const { f0, fs } = state, u = clamp(t / 10.5), ok = fs > 2 * f0, H = 1.15, f = (q) => Math.sin(TAU * f0 * q), xs = samples(0, 1, 800), all = []; for (let n = -50; n <= fs + 50; n++) all.push([n / fs, f(n / fs)]); const upto = xs.filter((q) => q <= u + 1e-9);
        S.true.set(upto.flatMap((q) => [tx(q), 0.15, H * f(q)])); S.wave.set(upto.map(tx), upto.map((q) => H * reconstruct(all, 1 / fs, q)), 0, 0); S.wave.color(ok ? GOOD : BAD); const g = flash(S, u, fs, 0, 0, XB);
        S.rail.between([XB, 0.05, -1.5], [XB, 0.05, 1.5]); S.ball.set(XB, 0, H * f(u)).glow(0.9 * g).fade(0.35 + 0.65 * g); let i = 0; for (let n = 0; n / fs <= u + 1e-6; n++) put(S.P, i++, tx(n / fs), 0, H * f(n / fs), n === Math.floor(u * fs + 1e-6) ? 0.7 * g : 0); rest(S.P, i); S.link.segments([XB + 0.25, 0, H * f(u), tx(u), 0, H * f(u)]); axes[0].set(X0, X1 + 0.2, 0, 0, [], ''); axes[1].set(X0, X1 + 0.2, 0, -1.7, [0, 0.25, 0.5, 0.75, 1].map((q) => [tx(q), String(q)]), 't (s)');
        k.say('w', ok ? 'rebuilt from the flashes = the real movement' : `rebuilt from the flashes: a ${fmt(aliasOf(f0, fs))} Hz tone, wrong`, 1, 0, 1.75, ok ? GOOD : BAD); k.say('b', 'slowed down 10 times', 0.5, 0, -2.35);
        hud.set('a', `${fmt(fs)} flashes per second ÷ ${fmt(f0)} bobs per second = ${fmt(fs / f0)} flashes per bob`); hud.set('b', ok ? `fs > 2 f₀ = ${fmt(2 * f0)} Hz ✓` : `fs < 2 f₀ = ${fmt(2 * f0)} Hz: you would swear it bobs ${fmt(aliasOf(f0, fs))} times per second`, ok ? 'good' : 'bad'); roof(f0, fs, 20);
      },
      rebuild(S, t) {
        const { f0, fs } = state, H = 1.05, f = (q) => Math.sin(TAU * f0 * q), xs = samples(0, 1, 700), xk = samples(0, 1, 280), n0 = Math.floor(fs) + 1, u = clamp(t / 9), m = u * n0, ok = fs > 2 * f0, w = (n) => (n < 0 || n >= n0 ? 1 : smooth(m - n)), S1 = []; for (let n = -40; n <= fs + 40; n++) S1.push([n / fs, w(n) * f(n / fs)]);
        for (let n = 0; n < 41; n++) { if (n >= n0 || w(n) < 0.02) { S.ks[n].show(false); continue; } S.ks[n].set(xk.map((q) => X0 + 9 * q), xk.map((q) => H * w(n) * f(n / fs) * sinc((q - n / fs) * fs)), 0.6 + 2.6 * n / n0, 0); }
        S.sum.set(xs.map(tx), xs.map((q) => H * reconstruct(S1, 1 / fs, q)), 0, 0); S.sum.color(ok ? GOOD : BAD); S.goal.set(xs.flatMap((q) => [tx(q), 0.02, H * f(q)])); let i = 0; for (let n = 0; n < n0; n++) if (w(n) > 0.5) put(S.P, i++, tx(n / fs), 0, H * f(n / fs)); rest(S.P, i); axes[0].set(X0, X1 + 0.2, 0, 0, [], '');
        k.say('s', 'the sum', X0 - 0.55, 0, 0, ok ? GOOD : BAD); k.say('k', 'one sinc for each sample', 2.5, 3.2, 1.5, COPY); hud.set('a', `x(t) = Σ x[n] · sinc((t − nTs)/Ts), Ts = 1/fs = ${fmt(1000 / fs)} ms`); hud.set('b', ok ? 'the sum lands on the original (dashed) ✓' : `fs < 2 f₀: the sum is a perfect ${fmt(aliasOf(f0, fs))} Hz tone, the wrong one`, ok ? 'good' : 'bad');
        const q = samples(-5, 5, 301); plots.b.draw({ xlim: [-5, 5], ylim: [-0.35, 1.1], series: [{ x: q, y: q.map(sinc), color: COPY, label: 'one sinc: 1 at its own sample, 0 at all the others vs t/Ts' }], markers: [-4, -3, -2, -1, 1, 2, 3, 4].map((v) => ({ x: v, y: 0, color: DOT })).concat([{ x: 0, y: 1, color: DOT }]) });
      },
      alias(S, t) {
        const f = state.fa, fs = state.fsa, a = signedAlias(f, fs), u = clamp(t / 10.5), H = 1.15, c = (F, q) => Math.cos(TAU * F * q), xs = samples(0, 1, 1500), up = xs.filter((q) => q <= u + 1e-9), slow = samples(0, Math.max(u, 0.001), 700), same = Math.abs(Math.abs(a) - f) < 0.01;
        S.fast.set(up.flatMap((q) => [tx(q), 0.1, H * c(f, q)])); S.slow.set(slow.map(tx), slow.map((q) => H * c(a, q)), 0, 0); const g = flash(S, u, fs, 0, 0, XB - 0.05); S.r1.between([XB - 0.35, 0.05, -1.5], [XB - 0.35, 0.05, 1.5]); S.r2.between([XB + 0.25, 0.05, -1.5], [XB + 0.25, 0.05, 1.5]);
        S.b1.set(XB - 0.35, 0, H * c(f, u)).glow(0.8 * g); S.b2.set(XB + 0.25, 0, H * c(a, u)).glow(0.8 * g); let i = 0; for (let n = 0; n / fs <= u + 1e-6; n++) put(S.P, i++, tx(n / fs), 0, H * c(f, n / fs), n === Math.floor(u * fs + 1e-6) ? 0.7 * g : 0); rest(S.P, i); axes[0].set(X0, X1 + 0.2, 0, 0, [], ''); axes[1].set(X0, X1 + 0.2, 0, -1.7, [0, 0.25, 0.5, 0.75, 1].map((q) => [tx(q), String(q)]), 't (s)');
        k.say('f', `real: ${fmt(f)} Hz`, 0, 0.1, 1.7, SIG); k.say('a', `also fits: ${fmt(Math.abs(a))} Hz`, 2.6, 0, 1.7, COPY); k.say('b', 'slowed down 10 times', 0.5, 0, -2.35); hud.set('a', same ? `${fmt(f)} Hz is below fs/2 = ${fmt(fs / 2)} Hz: no confusion` : `|${fmt(f)} − ${Math.round(f / fs)} × ${fmt(fs)}| = ${fmt(Math.abs(a))} Hz: the slow tone through the same samples`, same ? 'good' : 'bad'); hud.set('b', 'after sampling it is too late: remove the fast tones with a filter before'); roof(f, fs, 25);
      },
      wheel(S, t) {
        const { rps, fps } = state, slow = 0.1, q = t * slow, fr = Math.floor(q * fps), R = 1.55, turn = (W, x, tm) => { const a = -TAU * rps * tm + Math.PI / 2; W.rim.set(x, 0, 0, R, a); W.sp.forEach((s, i) => { const b = a + i * Math.PI / 3; s.between([x, 0, 0], [x + 0.97 * R * Math.cos(b), 0, 0.97 * R * Math.sin(b)]); }); }; turn(S.a, -2.6, q); turn(S.b, 2.6, fr / fps);
        const app = signedAlias(6 * rps, fps) / 6, z = 2, x = 2.6, y = -0.3; S.frame.segments([x - 2, y, -z, x + 2, y, -z, x + 2, y, -z, x + 2, y, z, x + 2, y, z, x - 2, y, z, x - 2, y, z, x - 2, y, -z]); k.say('a', 'the real wheel', -2.6, 0, 2.2); k.say('b', `picture ${fr + 1}`, 2.6, 0, 2.2); k.say('c', 'slowed down 10 times', 0, 0, -2.35);
        const st = 360 * rps / fps, m = ((st + 30) % 60 + 60) % 60 - 30; hud.set('a', `between two pictures the wheel turns ${fmt(st)}°; the spokes are 60° apart`); hud.set('b', Math.abs(app) < 0.02 ? (rps ? 'each spoke lands where another one was: the wheel looks still' : 'the wheel is still') : app < 0 ? `each spoke seems to step ${fmt(-m)}° back: ${fmt(-app)} turns/s backwards` : `each spoke seems to step ${fmt(m)}° forward: ${fmt(app)} turns/s`, Math.abs(app - rps) < 0.01 ? 'good' : 'bad');
        const r = samples(0, 8, 500); plots.w.draw({ xlim: [0, 8], cursor: rps, series: [{ x: r, y: r.map((v) => signedAlias(6 * v, fps) / 6), color: '--c-B', label: 'speed you see (turns/s) vs true speed (turns/s)' }] });
      },
      replicas(S) {
        const B = state.B, fs = state.fsb, F = 32, px = (f) => f * 5.2 / F, fx = samples(-F, F, 800), X = (f) => gspec(f, B), Z = 0.2, H = 1.6, Zt = -1.9; S.own.set(fx.map(px), fx.map((f) => H * X(f)), 0, Z); S.copies.forEach((c, i) => { const n = i < 8 ? i - 8 : i - 7; if (Math.abs(n * fs) > F + 3 * B) return c.show(false); c.set(fx.map(px), fx.map((f) => H * X(f - n * fs)), 0.15, Z); });
        const band = samples(-Math.min(F, fs / 2), Math.min(F, fs / 2), 400), ov = band.map((f) => replicas(X, f, fs, 8) - X(f)); S.over.set(band.map(px), ov.map((v) => H * v), -0.05, Z); const h = px(Math.min(F, fs / 2)); S.win.segments([-h, -0.1, Z, -h, -0.1, Z + 1.95, -h, -0.1, Z + 1.95, h, -0.1, Z + 1.95, h, -0.1, Z + 1.95, h, -0.1, Z]);
        const ts = samples(-0.5, 0.5, 500), P = []; for (let n = -Math.ceil(fs); n <= fs; n++) P.push([n / fs, gpulse(n / fs, B)]); const rec = ts.map((v) => reconstruct(P, 1 / fs, v)), T = (v) => v * 10.4, err = Math.max(...ts.map((v, i) => Math.abs(rec[i] - gpulse(v, B)))); S.goal.set(ts.flatMap((v) => [T(v), 0.02, Zt + 1.2 * gpulse(v, B)])); S.got.set(ts.map(T), rec.map((v) => 1.2 * v), 0, Zt); S.got.color(err < 0.02 ? GOOD : BAD); let i = 0; for (const [q, v] of P) if (Math.abs(q) <= 0.5) put(S.P, i++, T(q), Zt, Zt + 1.2 * v); rest(S.P, i);
        axes[0].set(-5.3, 5.5, 0, Z, [-30, -20, -10, 0, 10, 20, 30].map((q) => [px(q), fmt(q)]), 'f (Hz)'); axes[1].set(-5.3, 5.5, 0, Zt, [-0.4, -0.2, 0, 0.2, 0.4].map((q) => [T(q), fmt(q)]), 't (s)'); k.say('o', 'original', 0, 0, Z + H + 0.13, '--c-B'); if (fs < F - 2) k.say('c', `copy, moved by fs = ${fmt(fs)} Hz`, Math.min(4, px(fs) + 0.3), 0, Z + H + 0.13, COPY); else k.say('c', ''); k.say('w', 'kept: ±fs/2', h > 3 ? 3.9 : h + 0.75, 0, Z + 2.05, GOOD); k.say('p', 'the pulse rebuilt from its samples', -3.4, 0, Zt + 0.95, err < 0.02 ? GOOD : BAD);
        const share = (q) => { let a = 0, b = 0; for (let j = 0; j <= 200; j++) { const f = -q / 2 + q * j / 200; a += replicas(X, f, q) - X(f); b += X(f); } return 100 * a / b; }; hud.set('a', `the spectrum ends at about 3B = ${fmt(3 * B)} Hz, so fs must be at least ${fmt(6 * B)} Hz`); hud.set('b', `${fmt(share(fs), 2)} % of what is kept came from the copies`, share(fs) < 1 ? 'good' : 'bad'); const q = samples(3, 40, 75); plots.r.draw({ xlim: [3, 40], cursor: fs, series: [{ x: q, y: q.map(share), color: BAD, label: 'intruders in the kept band (%) vs fs (Hz)' }] });
      },
    };
    return {
      changed(id) { if (id !== '*') return; k.clear(); axes.forEach((a) => a.show(false)); for (const [c, S] of Object.entries(sets)) S.g.visible = c === state.case; ctx.setClock(DUR[state.case]); },
      update() { draw[state.case](sets[state.case], time.t); },
      theme() { k.theme(); },
    };
  },
};
