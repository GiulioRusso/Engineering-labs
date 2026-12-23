// Radio: why a fast carrier is needed, and the three ways to write a message on it: in its size (AM), in its rhythm
// (FM) or in its phase (PM). The waves travel from a transmitter to a receiver; under them, the frequencies they use.
import * as THREE from 'three';
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { besselJ, message, slow, wave, sidebands } from './model.js';

const SIG = '--c-B', RF = '--c-v', FREQ = '--c-E', OUT = '--c-I', BAD = '--c-north', DIM = '--c-ref', XS = samples(-4.6, 4.6, 1100), PER = 2.6, len = (f) => 299792458 / f / 4;
const metres = (v) => (v >= 1000 ? `${fmt(v / 1000)} km` : v >= 1 ? `${fmt(v)} m` : `${fmt(v * 100)} cm`), hertz = (f) => (f >= 1e9 ? `${fmt(f / 1e9)} GHz` : f >= 1e6 ? `${fmt(f / 1e6)} MHz` : `${fmt(f / 1e3)} kHz`);

export default {
  id: 'modulation', title: 'Modulation', size: 6, plain: true, cam: 'front', cameras: KITCAMS, duration: 12,
  defaults: { fa: 1e8, fc: 100, fm: 8, mu: 0.8, dsb: false, df: 20, kp: 2.5, msg: 'sine' },
  cases: [
    { id: 'carrier', label: 'Why a carrier', idea: 'An antenna works when it is about a quarter of a wave long. For a voice that means a mast of 75 km; ride on a fast wave and 75 cm are enough.', plots: ['a'], examples: [
      { id: 'voice', label: 'The voice itself, 1 kHz', controls: ['fa'], set: { fa: 1e3 } }, { id: 'am', label: 'AM station, 1 MHz', controls: ['fa'], set: { fa: 1e6 } }, { id: 'wifi', label: 'Wi-Fi, 2.4 GHz', controls: ['fa'], set: { fa: 2.4e9 } },
    ] },
    { id: 'am', label: 'AM', idea: 'The message changes how tall the wave is. The receiver only has to follow the tops.', plots: [], examples: [
      { id: 'full', label: 'μ = 1: the wave just touches zero', controls: ['mu'], set: { mu: 1 } },
      { id: 'over', label: 'μ = 1.4: too much, it distorts', controls: ['mu'], set: { mu: 1.4 } },
      { id: 'dsb', label: 'No carrier (DSB-SC)', controls: ['dsb'], set: { dsb: true } },
      { id: 'square', label: 'Square message: many lines', controls: ['msg'], set: { msg: 'square' } },
      { id: 'slow', label: 'A carrier that is too slow', controls: ['fc'], set: { fc: 32 } },
    ] },
    { id: 'fm', label: 'FM', idea: 'The wave always has the same height. The message squeezes and stretches it: loud means faster, quiet means slower.', plots: ['b'], examples: [
      { id: 'narrow', label: 'Small swing: like AM', controls: ['df'], set: { df: 2 } },
      { id: 'null', label: 'β = 2.405: the carrier line vanishes', controls: ['df'], set: { df: 19.24 } },
      { id: 'wide', label: 'Big swing: many lines', controls: ['df'], set: { df: 48 } },
    ] },
    { id: 'pm', label: 'PM vs FM', idea: 'In FM the message sets how fast the wave runs. In PM it sets how far ahead it is: the speed changes only while the message is changing.', plots: ['c'], set: { msg: 'tri' }, examples: [
      { id: 'faster', label: 'Faster message: PM swings more', controls: ['fm'], set: { fm: 20 } },
      { id: 'square', label: 'Square message: PM jumps', controls: ['msg'], set: { msg: 'square' } },
    ] },
    { id: 'compare', label: 'AM · FM · PM', idea: 'One message, three ways to write it on the same wave: in its height, in its rhythm, in its phase.', plots: [], examples: [
      { id: 'tri', label: 'Triangle message', controls: ['msg'], set: { msg: 'tri' } }, { id: 'square', label: 'Square message', controls: ['msg'], set: { msg: 'square' } },
    ] },
  ],
  controls: [
    { title: 'Station', show: (s) => s.case === 'carrier', items: [{ id: 'fa', label: 'Frequency sent', unit: 'Hz', min: 1e3, max: 1e10, log: true }] },
    { title: 'Modulation', show: (s) => s.case !== 'carrier', items: [
      { id: 'mu', label: 'Depth μ', unit: '', min: 0, max: 1.5, step: 0.05, show: (s) => s.case === 'am' }, { id: 'dsb', label: 'Leave out the carrier', type: 'check', show: (s) => s.case === 'am' },
      { id: 'df', label: 'Frequency swing Δf', unit: 'Hz', min: 1, max: 60, step: 0.01, show: (s) => ['fm', 'pm'].includes(s.case) }, { id: 'kp', label: 'Phase swing kp', unit: 'rad', min: 0.1, max: 6, step: 0.1, show: (s) => s.case === 'pm' },
      { id: 'msg', label: 'Message', type: 'segmented', options: [['sine', 'Sine'], ['square', 'Square'], ['tri', 'Triangle']] },
    ] },
    { title: 'Frequencies', fold: true, show: (s) => s.case !== 'carrier', items: [{ id: 'fm', label: 'Message fm', unit: 'Hz', min: 4, max: 24, step: 1 }, { id: 'fc', label: 'Carrier fc', unit: 'Hz', min: 24, max: 160, step: 1 }] },
  ],
  plots: ['a', 'b', 'c'].map((id) => ({ id, title: '', xLabel: '', xUnit: '', yUnit: '' })),
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.5 }), C = k.cases(), ax = C.axis, curve = (g, color, o = {}) => k.curve({ parent: g, max: 1100, color, ...o });
    // a mast with a glowing tip at each end of the scene
    const masts = (g, z) => { for (const x of [-5, 5]) { k.rod({ parent: g, r: 0.05, color: '--c-ref' }).between([x, 0, -2.5], [x, 0, z]); k.ball({ parent: g, r: 0.11, color: x < 0 ? SIG : OUT }).set(x, 0, z + 0.05).glow(0.6); } };
    C.on('carrier', (g) => ({ mast: k.rod({ parent: g, r: 0.06, color: '--c-south' }), tip: k.ball({ parent: g, r: 0.14, color: FREQ }), w: k.trace({ parent: g, color: RF, max: 400, width: 2.6, opacity: 0.18 }), q: curve(g, FREQ, { max: 8 }), body: k.solid(new THREE.CapsuleGeometry(0.22, 0.36, 8, 20).rotateX(Math.PI / 2), { parent: g, color: SIG }), head: k.ball({ parent: g, r: 0.12, color: SIG, shadow: 0 }), house: k.block({ parent: g, color: OUT }), roof: k.solid(new THREE.ConeGeometry(0.8, 0.4, 4).rotateX(Math.PI / 2).rotateZ(Math.PI / 4), { parent: g, color: BAD }), tower: k.solid(new THREE.CylinderGeometry(0.03, 0.2, 1, 4).rotateX(Math.PI / 2), { parent: g, color: DIM }), mount: k.solid(new THREE.ConeGeometry(1.1, 1, 7).rotateX(Math.PI / 2), { parent: g, color: DIM }), card: k.block({ parent: g, color: OUT }) }));
    C.on('am fm', (g) => { masts(g, 0.45); return { m: curve(g, SIG, { width: 2.8 }), r: curve(g, OUT, { width: 2.2, dashed: true }), s: curve(g, RF), e: curve(g, SIG, { width: 1.8, dashed: true }), e2: curve(g, SIG, { width: 1.4, dashed: true }), bars: k.bars({ parent: g, n: 41, depth: 0.2 }), box: k.box({ parent: g, color: BAD, opacity: 0.07 }) }; });
    C.on('pm compare', (g) => ({ m: curve(g, SIG, { width: 2.8 }), w: [0, 1, 2].map((i) => curve(g, [SIG, OUT, RF][i])) }));
    const opt = () => ({ R: state.fc / state.fm, mu: state.mu, beta: state.df / state.fm, kp: state.kp, msg: state.msg, dsb: state.dsb }), line = (c, f, z, a = 1, y = 0) => c.set(XS.flatMap((x) => [x, y, z + a * f(x)]));

    const link = (S, t, kind) => {
      const o = opt(), sh = t / 3, P = (x) => sh - (x + 4.6) / PER, Zm = 2, Zs = 0.1, Zf = -2.05, am = kind === 'am', top = am ? Math.max(1, o.dsb ? 1 : 1 + o.mu) : 1, a = 0.95 / top, K = 20; line(S.m, (x) => message[o.msg](P(x)), Zm, 0.42); line(S.s, (x) => wave(kind, P(x), o), Zs, a); const env = (x) => slow('am', P(x), o)[0]; if (am) { line(S.e, (x) => Math.abs(env(x)), Zs, a, -0.02); line(S.e2, (x) => -Math.abs(env(x)), Zs, a, -0.02); line(S.r, (x) => (o.dsb ? 2 * Math.abs(env(x)) - 1 : o.mu ? (Math.abs(env(x)) - 1) / o.mu : 0), Zm, 0.42, -0.03); } else { S.e.set([]); S.e2.set([]); S.r.set([]); }
      const b = sidebands(kind, o, K), span = am ? 5.5 * state.fm : Math.max(1.6 * (state.df + state.fm), 24), px = (f) => (f - state.fc) / span * 4.4, B = am ? state.fm : state.df + state.fm; let i = 0; b.forEach((v, j) => { const f = state.fc + (j - K) * state.fm; if (Math.abs(px(f)) < 4.6 && v > 0.004) S.bars.set(i++, px(f), 0, 0.12, 1.05 * v, ctx.cssVar(j === K ? DIM : FREQ), Zf); }); S.bars.done(i); S.box.set(px(state.fc - B) - 0.12, px(state.fc + B) + 0.12, -0.2, 0.2, Zf, Zf + 1.12);
      ax(0).set(-4.7, 4.9, 0, Zf, [-span * 0.8, -span * 0.4, 0, span * 0.4, span * 0.8].map((f) => [px(state.fc + f), fmt(state.fc + f)]), 'f (Hz)'); k.say('m', 'message sent', -3.9, 0, Zm + 0.62, SIG); k.say('r', am ? 'what the receiver hears (dashed)' : '', 3.2, 0, Zm + 0.62, OUT); k.say('s', am ? 'the wave in the air' : 'the wave in the air: always the same height', am ? -3.9 : -3.2, 0, Zs + 1.12, RF); k.say('n', 'slow motion', 4.3, 0, Zs + 1.12); return { b, B, K };
    };
    const draw = {
      carrier(S, t) {
        const L = len(state.fa), H = 1.5, Z = -2.5, u = H / L, X = -3.2, lam = 4 * H; S.mast.between([X, 0, Z], [X, 0, Z + H]); S.tip.set(X, 0, Z + H).glow(0.5 + 0.5 * Math.cos(2 * Math.PI * t / 3)); const xs = samples(X, 5, 400); S.w.set(xs, xs.map((x) => 0.75 * Math.cos(2 * Math.PI * ((x - X) / lam - t / 3))), 0.6, 1.35); S.q.segments([X - 0.5, 0, Z, X - 0.5, 0, Z + H, X - 0.62, 0, Z, X - 0.38, 0, Z, X - 0.62, 0, Z + H, X - 0.38, 0, Z + H]);
        const it = [['card', 0.054, 0.4, 'a bank card, 5 cm'], ['person', 1.8, -1.2, 'a person, 1.8 m'], ['house', 9, 0.9, 'a house, 9 m'], ['tower', 330, 2.7, 'the Eiffel Tower, 330 m'], ['mount', 8849, 2.4, 'Mount Everest, 8.8 km']]; for (const [id, h, x, name] of it) { const z = h * u, on = z > 0.05 && z < 3.9; for (const q of id === 'person' ? [S.body, S.head] : id === 'house' ? [S.house, S.roof] : [S[id]]) q.show(on); k.say(id, on ? name : '', x + 0.2, -0.4, Z - 0.3); if (!on) continue;
          if (id === 'person') { S.body.mesh.scale.setScalar(z / 1.02); S.body.set(x, 0, Z + 0.39 * z); S.head.mesh.scale.setScalar(z / 1.02); S.head.set(x, 0, Z + 0.89 * z); } else if (id === 'house') { S.house.mesh.scale.set(1.2 * z, z, 0.65 * z); S.house.set(x, 0.3, Z + 0.325 * z); S.roof.mesh.scale.set(1.25 * z, 1.1 * z, 0.875 * z); S.roof.set(x, 0.3, Z + 0.825 * z); } else if (id === 'card') { S.card.mesh.scale.set(1.58 * z, 0.05, z); S.card.set(x, 0, Z + z / 2); } else { S[id].mesh.scale.set(id === 'mount' ? z : 1.1 * z, id === 'mount' ? z : 1.1 * z, z); S[id].set(x, 0.6, Z + z / 2); } }
        k.say('L', `antenna ${metres(L)}`, X - 0.6, 0, Z + H + 0.42, FREQ); k.say('w', `one whole wave: ${metres(4 * L)}, four times the antenna`, 0.2, 0.6, 2.4, RF); hud.set('a', `${hertz(state.fa)}: quarter wave = c / 4f = ${metres(L)}`); hud.set('b', L > 400 ? 'taller than any mast: you cannot send it like this' : L > 20 ? 'a large mast in a field' : L > 0.2 ? 'fits on a roof or a car' : 'fits in a pocket', L > 400 ? 'bad' : 'good'); const q = samples(3, 10, 60); plots.a.draw({ xlim: [3, 10], cursor: Math.log10(state.fa), series: [{ x: q, y: q.map((v) => Math.log10(len(10 ** v))), color: FREQ, label: 'log₁₀ of the antenna length (m) vs log₁₀ of the frequency (Hz)' }] });
      },
      am(S, t) { const { b, K } = link(S, t, 'am'), o = opt(), over = !o.dsb && o.mu > 1, tot = b.reduce((a, v) => a + v * v, 0), eff = 1 - b[K] ** 2 / tot, slowC = o.R < 6; hud.set('a', `the message sits in the yellow lines, ${fmt(state.fc - state.fm)} and ${fmt(state.fc + state.fm)} Hz: ${fmt(100 * eff, 2)} % of the power`); hud.set('b', slowC ? 'too few waves per message: the tops no longer draw its shape' : o.dsb ? 'no power wasted, but following the tops gives the wrong message' : over ? 'the wave is crushed to zero: the message comes out bent' : 'the receiver hears exactly the message ✓', slowC || o.dsb || over ? 'bad' : 'good'); },
      fm(S, t) { const { B } = link(S, t, 'fm'), beta = state.df / state.fm; hud.set('a', `the wave runs between ${fmt(state.fc - state.df)} and ${fmt(state.fc + state.df)} Hz; β = Δf / fm = ${fmt(beta)}`); hud.set('b', `red box, Carson: 2(Δf + fm) = ${fmt(2 * B)} Hz hold nearly all the power`); const q = samples(0, 8, 160); plots.b.draw({ xlim: [0, 8], ylim: [0, 1.05], cursor: beta, series: [0, 1, 2, 3].map((n) => ({ x: q, y: q.map((v) => Math.abs(besselJ(n, v))), color: [DIM, FREQ, OUT, RF][n], label: n ? `pair ${n}` : 'height of the carrier line vs β' })) }); },
      pm(S, t) {
        const o = opt(), sh = t / 3, P = (x) => sh - (x + 4.6) / PER; line(S.m, (x) => message[o.msg](P(x)), 1.95, 0.45); line(S.w[1], (x) => wave('fm', P(x), o), 0.3, 0.6); line(S.w[2], (x) => wave('pm', P(x), o), -1.45, 0.6); S.w[0].set([]); k.say('m', 'message', -4.1, 0, 2.6, SIG); k.say('f', 'FM: high message = fast wave', -3, 0, 1.12, OUT); k.say('p', 'PM: rising message = fast wave', -3, 0, -0.63, RF); k.say('n', 'slow motion', 4.3, 0, 2.6);
        const f = { sine: 1, tri: 2 / Math.PI, square: NaN }[o.msg]; hud.set('a', `FM swings by Δf = ${fmt(state.df)} Hz, however fast the message is`); hud.set('b', state.msg === 'square' ? 'PM jumps ahead at every edge and runs at normal speed in between' : `PM swings by ${fmt(state.kp * state.fm * f)} Hz, and more for a faster message`); const q = samples(0, 2, 400), h = 1e-3; plots.c.draw({ xlim: [0, 2], ylim: [state.fc - 80, state.fc + 80], cursor: 1.999 - ((1 - (sh % 1)) % 1), series: [{ x: q, y: q.map((p) => state.fc + state.df * message[o.msg](p)), color: OUT, label: 'speed of the FM wave (Hz) vs time (message periods)' }, { x: q, y: q.map((p) => clamp(state.fc + state.kp * state.fm * (message[o.msg](p + h) - message[o.msg](p - h)) / (4 * Math.PI * h), state.fc - 80, state.fc + 80)), color: RF, label: 'PM wave' }] });
      },
      compare(S, t) { const o = opt(), sh = t / 3, P = (x) => sh - (x + 4.6) / PER; line(S.m, (x) => message[o.msg](P(x)), 2.15, 0.36); ['am', 'fm', 'pm'].forEach((kd, i) => { line(S.w[i], (x) => wave(kd, P(x), o), 0.85 - 1.4 * i, i ? 0.46 : 0.3); k.say(kd, ['AM: height', 'FM: rhythm', 'PM: phase'][i], -5.3, 0, 0.85 - 1.4 * i, [SIG, OUT, RF][i]); }); k.say('m', 'message', -5.3, 0, 2.15, SIG); k.say('n', 'slow motion', 4.3, 0, 2.75); hud.set('a', `room needed: AM ${fmt(2 * state.fm)} Hz, FM about ${fmt(2 * (state.df + state.fm))} Hz, PM about ${fmt(2 * (state.kp + 1) * state.fm)} Hz`); hud.set('b', 'AM is the simplest to receive; FM and PM ignore noise that changes the height'); },
    };
    return C.run(draw, { carrier: 12, am: 12, fm: 12, pm: 12, compare: 12 });
  },
};
