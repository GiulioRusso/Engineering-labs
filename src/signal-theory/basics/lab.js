// The basic signals, each beside something that makes it: a turning wheel (sinusoid), a tap and a glass (step and
// ramp, rectangle and triangle), a glass that empties through a hole (exponential), ink that spreads in a tube
// (Gaussian), many cosines that add up (sinc). The signal comes out of the object like paper from a recorder.
import * as THREE from 'three';
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { level, ink, cosines, sinc } from './model.js';

const TAU = 2 * Math.PI, D = 12, XO = -3.6, X0 = -1.7, X1 = 5.6, SPAN = 8, S = (X1 - X0) / SPAN, C = { sig: '--c-B', two: '--c-I', water: '--c-B', knob: '--c-E' };
const GLASS = { r: 0.72, h: 2.6 };

export default {
  id: 'basics', title: 'Basic signals', size: 6, plain: true, cam: 'front', cameras: KITCAMS, duration: D,
  defaults: { A: 1, f: 0.25, ph: 0, q: 0.5, w: 2, kind: 'exp', tau: 2, Dk: 0.12, W: 1, N: 12 },
  cases: [
    { id: 'sine', label: 'Sinusoid', idea: 'A point goes round at constant speed. Its height, written on a paper that slides by, is a sinusoid.', examples: [
      { id: 'big', label: 'Bigger wheel: larger amplitude', controls: ['A'], set: { A: 1.5 } },
      { id: 'fast', label: 'Twice as fast: twice the frequency', controls: ['f'], set: { f: 0.5 } },
      { id: 'late', label: 'Start a quarter turn ahead', controls: ['ph'], set: { ph: 90 } },
    ] },
    { id: 'steps', label: 'Step and ramp', idea: 'Open a tap and leave it: the flow jumps from 0 to a value and stays, a step. The water it leaves in the glass grows steadily, a ramp.', examples: [
      { id: 'more', label: 'Open it more: a steeper ramp', controls: ['q'], set: { q: 0.8 } },
    ] },
    { id: 'pulses', label: 'Rectangle and triangle', idea: 'Open the tap for a while, then drain the glass at the same rate: the flow is made of rectangles, the water level is a triangle.', examples: [
      { id: 'short', label: 'Half the time: half the height', controls: ['w'], set: { w: 1 } },
      { id: 'same', label: 'Shorter but stronger: same water', controls: ['w', 'q'], set: { w: 1, q: 1 } },
    ] },
    { id: 'shapes', label: 'Exponential, Gaussian, sinc', idea: 'Three shapes that nature draws by itself: something that runs out, something that spreads, many waves that meet.', examples: [
      { id: 'exp', label: 'Exponential: a glass with a hole', controls: ['tau'], set: { kind: 'exp' } },
      { id: 'gauss', label: 'Gaussian: a drop of ink spreads', controls: ['Dk'], set: { kind: 'gauss' } },
      { id: 'sinc', label: 'Sinc: many cosines meet', controls: ['N', 'W'], set: { kind: 'sinc' } },
    ] },
  ],
  controls: [
    { title: 'Wheel', show: (s) => s.case === 'sine', items: [
      { id: 'A', label: 'Amplitude A (radius)', unit: '', min: 0.2, max: 1.6, step: 0.05 }, { id: 'f', label: 'Frequency f', unit: 'turns/s', min: 0.1, max: 1, step: 0.05 }, { id: 'ph', label: 'Starting angle φ', unit: '°', min: -180, max: 180, step: 5 },
    ] },
    { title: 'Tap', show: (s) => s.case === 'steps' || s.case === 'pulses', items: [
      { id: 'q', label: 'Flow', unit: 'litres/s', min: 0.1, max: 1, step: 0.05 }, { id: 'w', label: 'Open for', unit: 's', min: 0.5, max: 2.5, step: 0.1, show: (s) => s.case === 'pulses' },
    ] },
    { title: 'Shape', show: (s) => s.case === 'shapes', items: [
      { id: 'kind', label: 'Shape', type: 'segmented', options: [['exp', 'Exponential'], ['gauss', 'Gaussian'], ['sinc', 'Sinc']] },
      { id: 'tau', label: 'Time constant τ', unit: 's', min: 0.5, max: 4, step: 0.1, show: (s) => s.kind === 'exp' },
      { id: 'Dk', label: 'How fast the ink spreads', unit: 'cm²/s', min: 0.02, max: 0.4, step: 0.01, show: (s) => s.kind === 'gauss' },
      { id: 'N', label: 'How many cosines', unit: '', min: 1, max: 40, step: 1, show: (s) => s.kind === 'sinc' }, { id: 'W', label: 'Highest frequency W', unit: 'Hz', min: 0.3, max: 2, step: 0.1, show: (s) => s.kind === 'sinc' },
    ] },
  ],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: 'now' }],

  setup(ctx) {
    const { state, time, hud } = ctx, k = createKit(ctx, { floor: -2.1 });
    const wheel = k.wheel(), pin = k.curve({ max: 1, width: 1.4, color: '--c-E', dashed: true }), one = k.trace({ color: C.sig, y: 0, z: 0, width: 3, opacity: 0.2 }), two = k.trace({ color: C.two, y: 0, z: 0, width: 3, opacity: 0.2 }), axes = [k.axis(), k.axis()], dots = [k.ball({ r: 0.09, color: C.sig }), k.ball({ r: 0.09, color: C.two })], thin = Array.from({ length: 40 }, () => k.curve({ max: 260, width: 1, color: '--ink-dim' })), peak = k.curve({ max: 4, width: 1.6, color: '--ink', dashed: true });
    // the glass: a see-through cylinder with solid water, a tap with a stream, a drain below
    const g = k.group(), wall = new THREE.Mesh(new THREE.CylinderGeometry(GLASS.r, GLASS.r, GLASS.h, 48, 1, true).rotateX(Math.PI / 2), k.mat('--ink-dim', 0.16)), rims = [0, 1].map(() => k.solid(new THREE.TorusGeometry(GLASS.r, 0.028, 10, 60), { color: '--ink-dim', parent: g })), water = k.solid(new THREE.CylinderGeometry(GLASS.r * 0.96, GLASS.r * 0.96, 1, 48).rotateX(Math.PI / 2), { color: C.water, parent: g, rough: 0.2 }), pipe = k.rod({ r: 0.11, parent: g }), spout = k.rod({ r: 0.11, parent: g }), knob = k.block({ size: [0.36, 0.09, 0.09], color: C.knob, parent: g }), stream = k.solid(new THREE.CylinderGeometry(1, 1, 1, 20).rotateX(Math.PI / 2), { color: C.water, parent: g, rough: 0.2 }), out = k.solid(new THREE.CylinderGeometry(1, 1, 1, 20).rotateX(Math.PI / 2), { color: C.water, parent: g, rough: 0.2 }), tail = k.rod({ r: 0.09, parent: g });
    g.add(wall); wall.renderOrder = 2; water.fade(0.8); const ZB = -1.5; wall.position.set(XO, 0, ZB + GLASS.h / 2); rims[0].set(XO, 0, ZB); rims[1].set(XO, 0, ZB + GLASS.h); pipe.between([XO - 1.5, 0, ZB + GLASS.h + 0.75], [XO, 0, ZB + GLASS.h + 0.75]); spout.between([XO, 0, ZB + GLASS.h + 0.84], [XO, 0, ZB + GLASS.h + 0.45]); tail.between([XO, 0, ZB], [XO, 0, ZB - 0.18]);
    // the tube with ink
    const tube = k.group(), TW = 6.4, tg = new THREE.CylinderGeometry(0.36, 0.36, TW, 40, 1, true).rotateZ(Math.PI / 2), tw = new THREE.Mesh(tg, k.mat('--ink-dim', 0.13)), tex = new THREE.DataTexture(new Uint8Array(256 * 4), 256, 1), core = new THREE.Mesh(new THREE.PlaneGeometry(TW, 0.62).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide })); tex.magFilter = THREE.LinearFilter; tube.add(tw, core); tube.position.set(0, 0, -1.45);
    const ringL = k.solid(new THREE.TorusGeometry(0.36, 0.025, 10, 40).rotateY(Math.PI / 2), { color: '--ink-dim', parent: tube }), ringR = k.solid(new THREE.TorusGeometry(0.36, 0.025, 10, 40).rotateY(Math.PI / 2), { color: '--ink-dim', parent: tube }); ringL.set(-TW / 2, 0, 0); ringR.set(TW / 2, 0, 0);

    const tape = (tr, f, t, z, h, dot, i) => { const n = 400, xs = samples(X0, X1, n); tr.set(xs, xs.map((x) => { const q = t - (x - X0) / S; return q < 0 ? 0 : h * f(q); }), 0, z); dot.set(X0, 0, z + h * f(t)); axes[i].set(X0, X1, 0, z, [], ''); };
    const glass = (on, lvl = 0, inflow = 0, outflow = 0) => { g.visible = on; if (!on) return; const h = clamp(lvl, 0, 1.08) * GLASS.h * 0.9; water.mesh.visible = h > 0.004; water.mesh.scale.z = Math.max(0.002, h); water.mesh.position.set(XO, 0, ZB + h / 2 + 0.01);
      const top = ZB + GLASS.h + 0.45, L = top - ZB - h; stream.mesh.visible = inflow > 0; stream.mesh.scale.set(0.035 + 0.05 * inflow, 0.035 + 0.05 * inflow, L); stream.mesh.position.set(XO, 0, top - L / 2); out.mesh.visible = outflow > 0.01; out.mesh.scale.set(0.02 + 0.06 * outflow, 0.02 + 0.06 * outflow, 0.42); out.mesh.position.set(XO, 0, ZB - 0.38);
      knob.set(XO, -0.02, ZB + GLASS.h + 0.95); knob.mesh.rotation.z = inflow > 0 ? Math.PI / 2 : 0; };
    return {
      changed() { k.clear(); wheel.show(false); pin.segments([]); peak.segments([]); one.show(false); two.show(false); axes.forEach((a) => a.show(false)); dots.forEach((d) => d.show(false)); thin.forEach((c) => c.set([])); g.visible = tube.visible = false; ctx.setClock(state.case === 'sine' ? 1 / state.f * Math.max(2, Math.round(10 * state.f)) : D); },
      update() {
        const s = state, t = time.t;
        if (s.case === 'sine') {
          const a = (q) => TAU * s.f * q + s.ph * Math.PI / 180, p = wheel.set(XO, 0, 0, s.A * 1.05, a(t)), xs = samples(X0, X1, 400), h = (q) => 1.05 * s.A * Math.sin(a(q));
          one.set(xs, xs.map((x) => h(t - (x - X0) / S))); pin.segments([...p, X0, -0.1, p[2]]); dots[0].set(X0, 0, h(t)); axes[0].set(X0, X1 + 0.2, 0, 0, [], '');
          const T = 1 / s.f, q0 = X0 + S * ((t + s.ph / 360 * T - T / 4) % T), c0 = q0 < X0 + 0.05 ? q0 + S * T : q0; if (c0 + S * T < X1) { const z = 1.05 * s.A + 0.3; peak.segments([c0, 0, z, c0 + S * T, 0, z, c0, 0, z - 0.12, c0, 0, z + 0.12, c0 + S * T, 0, z - 0.12, c0 + S * T, 0, z + 0.12]); k.say('T', `one turn: T = ${fmt(T)} s`, c0 + S * T / 2, 0, z + 0.28); } else { peak.segments([]); k.say('T', ''); }
          k.say('A', `A = ${fmt(s.A)}`, XO - 1.05 * s.A - 0.75, 0, 0); k.say('past', 'older →', X1 - 0.5, 0, -0.35); hud.set('a', `x(t) = ${fmt(s.A)} · sin(2π · ${fmt(s.f)} · t${s.ph ? ` ${s.ph > 0 ? '+' : '−'} ${Math.abs(s.ph)}°` : ''})`); hud.set('b', `t = ${t.toFixed(1)} s, height ${fmt(s.A * Math.sin(a(t)), 2)}`);
        } else if (s.case === 'steps' || s.case === 'pulses') {
          const up = s.case === 'steps', G = { q: s.q, t0: 1, w: up ? 1 / s.q : s.w, drain: !up }, lv = (q) => up ? s.q * Math.max(0, q - 1) : level(q, G), fl = (q) => (q < 1 ? 0 : up ? s.q : q < 1 + s.w ? s.q : q < 1 + 2 * s.w ? -s.q : 0), end = up ? Math.min(D, 1 + 2.4 / s.q) : D, tt = Math.min(t, end), f = fl(tt), l = lv(tt), full = up ? 1 / 2.4 : 1 / Math.max(1, s.q * s.w);
          glass(true, l * full, Math.max(0, f), Math.max(0, -f)); tape(one, fl, tt, 0.75, 1.1, dots[0], 0); tape(two, lv, tt, -1.55, up ? 0.75 : 1.45 * full, dots[1], 1);
          k.say('f', up ? 'flow: a step' : 'flow: rectangles', X1 - 0.8, 0, 2.05, C.sig); k.say('l', up ? 'water in the glass: a ramp' : 'water in the glass: a triangle', X1 - 1, 0, up ? 0.45 : 0.25, C.two); k.say('past', 'older →', X1 - 0.4, 0, -1.8);
          hud.set('a', up ? `flow ${fmt(s.q)} litres/s from t = 1 s: the water grows by ${fmt(s.q)} litres every second` : `${fmt(s.q)} litres/s for ${fmt(s.w)} s = ${fmt(s.q * s.w)} litres at the top: the area of the rectangle is the height of the triangle`); hud.set('b', `t = ${tt.toFixed(1)} s: flow ${fmt(f)} litres/s, ${fmt(l, 2)} litres in the glass`);
        } else if (s.kind === 'exp') {
          const f = (q) => (q < 1 ? 1 : Math.exp(-(q - 1) / s.tau)), l = f(t); glass(true, l, 0, t < 1 ? 0 : l); tape(one, f, t, -1.5, GLASS.h * 0.9, dots[0], 0); two.show(false); dots[1].show(false); const x = X0 + S * (t - 1 - s.tau); if (x > X0 && x < X1) { peak.segments([x, 0, -1.5, x, 0, -1.5 + GLASS.h * 0.9 / Math.E]); k.say('T', 'after τ: 37 % left', x, 0, -1.2 + GLASS.h * 0.9 / Math.E); } else { peak.segments([]); k.say('T', ''); }
          k.say('past', 'older →', X1 - 0.4, 0, -1.78); hud.set('a', `x(t) = e^(−t/τ), τ = ${fmt(s.tau)} s: the less water is left, the slower it leaves`); hud.set('b', t < 1 ? 'the hole is still closed' : `${fmt(t - 1, 2)} s after opening: ${fmt(100 * l, 2)} % left`);
        } else if (s.kind === 'gauss') {
          tube.visible = true; const q = 0.35 + t * 0.9, sig = Math.sqrt(2 * s.Dk * q), xs = samples(-3.2, 3.2, 400), h = (x) => 0.62 * ink(x, q, s.Dk); one.set(xs, xs.map((x) => Math.min(2.7, h(x))), 0, -0.8); axes[0].set(-3.4, 3.5, 0, -0.8);
          const c = new THREE.Color(ctx.cssVar(C.sig)), d = tex.image.data, m = ink(0, 0.35, s.Dk); for (let i = 0; i < 256; i++) { const v = ink(-TW / 2 + TW * (i + 0.5) / 256, q, s.Dk) / m; d[4 * i] = 255 * c.r; d[4 * i + 1] = 255 * c.g; d[4 * i + 2] = 255 * c.b; d[4 * i + 3] = 255 * Math.min(1, 1.15 * Math.sqrt(v)); } tex.needsUpdate = true;
          peak.segments([-sig, 0, -0.8, -sig, 0, -0.8 + h(sig), sig, 0, -0.8, sig, 0, -0.8 + h(sig), -sig, 0, -0.8 + h(sig), sig, 0, -0.8 + h(sig)]); k.say('T', `2σ = ${fmt(2 * sig, 2)} cm`, 0, 0, -0.6 + h(sig)); k.say('tube', 'a drop of ink in a tube of still water', 0, 0, -2.05); k.say('c', 'how much ink is where', 2.2, 0, 0.9, C.sig); hud.set('a', 'x = e^(−x²/2σ²) / (σ√2π): lower and wider, always the same amount of ink'); hud.set('b', `${fmt(q, 2)} s after the drop: σ = ${fmt(sig, 2)} cm`);
        } else {
          const n = Math.round(s.N), xs = samples(-5.2, 5.2, 260), sc = 1.25, spread = 0.5 - 0.5 * Math.cos(TAU * t / D), show = Math.max(1, Math.round(1 + (n - 1) * Math.min(1, 1.25 * spread))), q = (x) => x / 1.3;
          thin.forEach((c, i) => (i < show ? c.set(xs.flatMap((x) => [x, 0.4 + 0.06 * i, 1.05 + 0.42 * Math.cos(TAU * s.W * (i + 0.5) / n * q(x))])) : c.set([])));
          one.set(xs, xs.map((x) => sc * cosines(q(x), s.W * show / n, show)), 0, -1.35); axes[0].set(-5.2, 5.5, 0, -1.35); const z1 = 1.3 / (2 * s.W); if (show === n && n > 6) peak.segments([z1, 0, -1.35, z1, 0, -0.95, -z1, 0, -1.35, -z1, 0, -0.95]); else peak.segments([]);
          k.say('T', show === n && n > 6 ? `first zero at 1/(2W) = ${fmt(1 / (2 * s.W))} s` : '', z1 + 1.3, 0, -0.8); k.say('c', `${show} cosine${show > 1 ? 's' : ''}, from 0 to ${fmt(s.W * show / n, 2)} Hz`, 0, 0, 1.85); k.say('tube', 'their average', -4.2, 0, -0.7, C.sig); hud.set('a', 'sinc(2Wt) = sin(2πWt) / (2πWt): at t = 0 all agree, elsewhere they cancel'); hud.set('b', `${show} of ${n} cosines${show === n && n < 9 ? ': so few that they soon agree again' : ''}`);
        }
        if (s.case !== 'shapes' || s.kind !== 'gauss') tube.visible = false; if (s.case === 'shapes' && s.kind !== 'exp') g.visible = false;
      },
      theme() { k.theme(); },
    };
  },
};
