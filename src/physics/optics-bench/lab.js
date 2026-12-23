// The optics bench: a beam bending at a surface, lenses and mirrors that gather light again into an image, and waves
// from two slits. Little lights run along the rays, slower inside glass.
import { createKit, KITCAMS, clamp, fmt, samples } from '../../lib/viz/kit.js';
import { createKnob } from '../../lib/viz/knob.js';
import { createCut, G as GOOD, B, E, I, F, DARK, DIM } from '../scene.js';
import { image, snell, twoSlit, fringe } from './model.js';

const K = 11, XM = 0.45, YM = 0.2, D = 4, W2D = 180 / Math.PI;
const thin = (s) => s.kind === 'lens' || s.kind === 'mirror';

export default {
  id: 'optics-bench', title: 'Optics bench', size: 6, plain: true, cam: 'flat', cameras: KITCAMS, duration: D,
  defaults: { kind: 'snell', f: 0.1, dobj: 0.25, ho: 0.04, conv: true, n1: 1, n2: 1.5, th1: 0.6, lam: 0.012, d: 0.05, L: 0.42 },
  cases: [
    { id: 'snell', label: 'Refraction', idea: 'Light is slower in glass, so its crests are closer together there. To stay joined at the surface they must turn: that is why the beam bends.', plots: [], controls: ['th1', 'n1', 'n2'], set: { kind: 'snell', n1: 1, n2: 1.5, th1: 0.7 }, examples: [
      { id: 'normal', label: 'Straight in: no bending', set: { th1: 0 } },
      { id: 'water', label: 'Into water', set: { n2: 1.33 } },
      { id: 'out', label: 'Glass to air', set: { n1: 1.5, n2: 1, th1: 0.6 } },
      { id: 'tir', label: 'Total internal reflection', set: { n1: 1.5, n2: 1, th1: 0.85 } },
      { id: 'diamond', label: 'Diamond: critical angle 24°', set: { n1: 2.42, n2: 1, th1: 0.5 } },
    ] },
    { id: 'lens', label: 'Lens', idea: 'All the light that leaves one point of the object and passes the lens meets again in one point. Put a sheet of paper there and you see the image.', plots: ['p'], controls: ['dobj', 'f'], set: { kind: 'lens', dobj: 0.25 }, examples: [
      { id: 'f2', label: 'At 2F: same size', set: { dobj: 0.2 } },
      { id: 'nearf', label: 'Just beyond F: large', set: { dobj: 0.12 } },
      { id: 'magnifier', label: 'Inside F: magnifier', set: { dobj: 0.06 } },
      { id: 'diverging', label: 'Diverging lens', set: { conv: false, dobj: 0.2 } },
    ] },
    { id: 'mirror', label: 'Mirror', idea: 'A curved mirror does what a lens does, but sends the light back: the image forms in front of it. Come closer than F and it moves behind the glass, as in a shaving mirror.', plots: ['p'], controls: ['dobj', 'f'], set: { kind: 'mirror', f: 0.12, dobj: 0.3 }, examples: [
      { id: 'f2', label: 'At 2F: same size', set: { dobj: 0.24 } },
      { id: 'inside', label: 'Inside F: virtual', set: { dobj: 0.08 } },
    ] },
    { id: 'slits', label: 'Double slit', cam: 'map', idea: 'Two slits send out equal waves. Where crest meets crest the screen is bright; where crest meets trough the two cancel and it stays dark.', plots: [], controls: ['d', 'lam'], set: { kind: 'slits' }, examples: [
      { id: 'close', label: 'Slits closer: fringes spread', set: { d: 0.025 } },
      { id: 'apart', label: 'Slits apart: fringes crowd', set: { d: 0.1 } },
      { id: 'red', label: 'Longer wavelength', set: { lam: 0.02 } },
    ] },
  ],
  controls: [
    { title: 'Lens or mirror', show: thin, items: [
      { id: 'dobj', label: 'Object distance', unit: 'cm', k: 100, min: 0.02, max: 0.42, step: 0.001 },
      { id: 'f', label: 'Focal length f', unit: 'cm', k: 100, min: 0.03, max: 0.2, step: 0.001 },
      { id: 'ho', label: 'Object height', unit: 'cm', k: 100, min: 0.01, max: 0.08, step: 0.001 },
      { id: 'conv', label: 'Converging', type: 'check', show: (s) => s.kind === 'lens' },
    ] },
    { title: 'Refraction', show: (s) => s.kind === 'snell', items: [
      { id: 'th1', label: 'Angle θ₁', unit: '°', k: W2D, min: 0, max: 1.5, step: Math.PI / 360 },
      { id: 'n1', label: 'n₁ (top)', unit: '', min: 1, max: 2.5, step: 0.01, hint: 'Air 1, water 1.33, glass 1.5' },
      { id: 'n2', label: 'n₂ (bottom)', unit: '', min: 1, max: 2.5, step: 0.01 },
    ] },
    { title: 'Double slit', show: (s) => s.kind === 'slits', items: [
      { id: 'd', label: 'Slit gap d', unit: 'cm', k: 100, min: 0.01, max: 0.15, step: 0.001 },
      { id: 'lam', label: 'Wavelength λ', unit: 'cm', k: 100, min: 0.004, max: 0.03, step: 0.0005 },
      { id: 'L', label: 'Distance to the screen L', unit: 'cm', k: 100, min: 0.15, max: 0.44, step: 0.005 },
    ] },
  ],
  plots: [{ id: 'p', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }],

  setup(ctx) {
    const { state, hud, plots } = ctx, k = createKit(ctx, { floor: -2.6 }), C = k.cases(), knob = k.keep(createKnob(k.root, E, 0.13)), src = k.keep(createKnob(k.root, E, 0.14)), z0 = 0.1;
    ctx.handles.add({ object: knob.group, axes: 'xz', hint: 'Drag the object', get: () => knob.get(), set: ([x, , z]) => { state.dobj = clamp(-x / K, 0.02, 0.42); state.ho = clamp((z - z0) / K, 0.01, 0.08); ctx.requestUpdate(); ctx.panelSync(); } });
    ctx.handles.add({ object: src.group, axes: 'xz', hint: 'Drag the light', get: () => src.get(), set: ([x, , z]) => { state.th1 = clamp(Math.atan2(-x, Math.max(1e-6, z)), 0, 1.5); ctx.requestUpdate(); ctx.panelSync(); } });
    C.on('snell', (g) => ({ top: createCut(k, { parent: g, color: B, d: 0.3, y: 0.6 }), low: createCut(k, { parent: g, color: B, d: 0.3, y: 0.6 }), line: k.curve({ parent: g, max: 2, width: 2.4, color: B }), normal: k.curve({ parent: g, max: 2, width: 1.4, color: '--ink-dim', dashed: true }), rays: [E, E, E].map((c) => k.curve({ parent: g, max: 2, width: 2, color: c })), crests: [E, E, I].map((c) => k.curve({ parent: g, max: 200, width: 3.2, color: c })), arc: [0, 1].map(() => k.curve({ parent: g, max: 40, width: 2, color: GOOD })) }));
    C.on('lens mirror', (g) => ({ axis: k.curve({ parent: g, max: 2, width: 1.6, color: '--ink-dim' }), glass: createCut(k, { parent: g, color: B, d: 0.5 }), obj: k.vector(E, 0.06, g), img: k.vector(F, 0.06, g), rays: [E, GOOD, I].map((c) => k.curve({ parent: g, max: 6, width: 2.4, color: c })), virt: [E, GOOD, I].map((c) => k.curve({ parent: g, max: 2, width: 1.5, color: c, dashed: true })), dots: Array.from({ length: 12 }, (_, i) => k.ball({ parent: g, r: 0.075, color: [E, GOOD, I][i % 3], shadow: 0 })), foci: Array.from({ length: 2 }, () => k.ball({ parent: g, r: 0.07, color: '--ink', shadow: 0 })) }));
    C.on('slits', (g) => ({ field: k.field({ parent: g, nx: 260, ny: 200, edge: 6 }), wall: Array.from({ length: 3 }, () => k.block({ parent: g, size: [0.14, 1, 0.5], color: DARK })), scr: k.block({ parent: g, size: [0.12, 2 * YM * K * 1.06, 0.5], color: DIM }), glow: k.bars({ parent: g, n: 200, depth: 0.05 }), curve: k.curve({ parent: g, max: 420, width: 3, color: F }), base: k.curve({ parent: g, max: 2, width: 1.4, color: '--ink-dim' }), path: [0, 1].map(() => k.curve({ parent: g, max: 2, width: 1.8, color: E, dashed: true })) }));
    const P = (x, z, y = 0) => [x * K, y, z0 + z * K];
    const clip = (a, b) => { let u = 1; const d = [b[0] - a[0], b[1] - a[1]]; if (Math.abs(b[0]) > XM) u = Math.min(u, (Math.sign(b[0]) * XM - a[0]) / d[0]); if (Math.abs(b[1]) > YM) u = Math.min(u, (Math.sign(b[1]) * YM - a[1]) / d[1]); return [a[0] + d[0] * u, a[1] + d[1] * u]; };
    const thinCase = (S, t) => {
      const mir = state.kind === 'mirror', f = mir ? state.f : (state.conv ? 1 : -1) * state.f, d = state.dobj, h = state.ho, { di, m, real } = image(f, d), hi = m * h, side = mir ? -1 : 1, near = Math.abs(di) < 3, hg = 0.13, o = []; S.axis.set([...P(-XM, 0, 0.3), ...P(XM, 0, 0.3)]);
      if (mir) { const R = 2 * f, ys = samples(-hg, hg, 40), X = (y) => -R + Math.sqrt(R * R - y * y); o.push(...ys.map((y) => [X(y), y]), ...ys.reverse().map((y) => [X(y) + 0.012, y])); } else { const w = (y) => (f > 0 ? 0.003 + 0.02 * Math.min(1.6, 0.1 / f) * (1 - (y / hg) ** 2) : 0.004 + 0.018 * Math.min(1.6, 0.1 / -f) * (y / hg) ** 2), ys = samples(-hg, hg, 40); o.push(...ys.map((y) => [-w(y), y]), ...ys.reverse().map((y) => [w(y), y])); }
      S.glass.cut(o.map(([x, y]) => [x * K, z0 + y * K])); S.glass.color(mir ? DIM : B); S.glass.fade(mir ? 1 : 0.45); S.obj.set(P(-d, 0, -0.1), [0, 0, 1], h * K); knob.set(P(-d, h, -0.15)); k.say('o', 'object', ...P(-d, -0.022));
      const on = near && Math.abs(di) < XM && Math.abs(hi) < YM * 1.15; S.img.set(P(side * di, 0, -0.1), [0, 0, Math.sign(hi) || 1], on ? Math.abs(hi) * K : 0); S.img.material.transparent = true; S.img.material.opacity = real ? 1 : 0.55; k.say('i', on ? (real ? 'image' : 'image (only seems there)') : '', ...P(side * di, hi > 0 ? (real ? -0.022 : hi + 0.025) : 0.022), F);
      const far = XM * 1.2, y3 = -h * f / (d - f || 1e-9), ends = mir ? [[-far, h - far * h / f], [-far, -h / d * far], [-far, y3]] : [[far, h - far * h / f], [far, -h / d * far], [far, y3]], mids = [[0, h], [0, 0], [0, y3]], hitOK = Math.abs(y3) < hg;
      S.rays.forEach((r, i) => { const ok = i !== 2 || hitOK, a = [-d, h], b = mids[i], e = clip(b, ends[i]), v = S.virt[i]; r.object.visible = ok; if (ok) r.set([...P(...a), ...P(...b), ...P(...e)]); v.object.visible = ok && !real && near; if (v.object.visible) { const q = clip(b, [side * di, hi]); v.set([...P(...b, 0.1), ...P(...q, 0.1)]); }
        const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(e[0] - b[0], e[1] - b[1]); for (let j = 0; j < 4; j++) { const s = ((t / D + j / 4) % 1) * (l1 + l2), q = s < l1 ? [a[0] + (b[0] - a[0]) * s / l1, a[1] + (b[1] - a[1]) * s / l1] : [b[0] + (e[0] - b[0]) * (s - l1) / l2, b[1] + (e[1] - b[1]) * (s - l1) / l2], w = S.dots[3 * j + i]; w.show(ok); if (ok) w.set(...P(...q, -0.2)).glow(0.6); } });
      S.foci.forEach((q, i) => { const x = mir ? (i ? -2 * f : -f) : (i ? f : -f); q.show(Math.abs(x) < XM); if (Math.abs(x) < XM) q.set(...P(x, 0, -0.1)); k.say(`f${i}`, Math.abs(x) < XM ? (mir ? (i ? 'C = 2F' : 'F') : 'F') : '', ...P(x, 0.018)); });
      const q = samples(0.5, 42, 200), y = q.map((v) => { const z = image(f, v / 100).di * 100; return Math.abs(z) < 150 ? z : NaN; }); plots.p.draw({ xlim: [0, 42], ylim: [-60, 60], cursor: d * 100, markers: [{ x: d * 100, y: di * 100, color: '--accent' }], series: [{ x: q, y, color: F, label: 'image distance (cm) vs object distance (cm)' }] });
      const size = `${fmt(Math.abs(m))}× ${Math.abs(m) > 1 ? 'larger' : 'the size'}, ${m < 0 ? 'upside down' : 'upright'}`; hud.set('a', !near ? 'Object at F: the light leaves in parallel beams and never meets' : real ? `Real image at ${fmt(di * 100)} cm: ${size}${on ? '' : ' (outside the picture)'}` : `The light spreads: it only seems to come from ${fmt(-di * 100)} cm ${mir ? 'behind the mirror' : 'on the object’s side'}. ${size[0].toUpperCase()}${size.slice(1)}`, real ? 'good' : ''); hud.set('b', `1/dᵢ = 1/f − 1/dₒ = 1/${fmt(f * 100)} − 1/${fmt(d * 100)}. Size: −dᵢ/dₒ. Drag the yellow knob to move the object.`);
    };
    const draw = {
      snell(S, t) {
        const { n1, n2, th1 } = state, s = snell(n1, n2, th1), R = 3.1, wd = 0.42, L0 = 0.62, z = 0, X = 5.2; S.top.cut([[-X, 0], [X, 0], [X, 2.9], [-X, 2.9]]); S.top.fade(clamp((n1 - 1) * 0.35, 0, 0.6)); S.low.cut([[-X, -2.6], [X, -2.6], [X, 0], [-X, 0]]); S.low.fade(clamp((n2 - 1) * 0.35, 0, 0.6)); S.top.show(n1 > 1.001); S.low.show(n2 > 1.001); S.line.set([-X, 0.2, 0, X, 0.2, 0]); S.normal.set([0, 0.1, -2.5, 0, 0.1, 2.7]);
        const dirs = [[Math.sin(th1), -Math.cos(th1)], s.tir ? null : [Math.sin(s.th2), -Math.cos(s.th2)], [Math.sin(th1), Math.cos(th1)]], n = [n1, n2, n1], up = [1, -1, 1], w2 = s.tir ? 0 : wd * Math.cos(s.th2) / Math.cos(th1), wds = [wd, w2, wd], gain = [1, 1, 0.12 + 0.88 * s.R]; src.set([-R * dirs[0][0], -0.1, -R * dirs[0][1]]);
        dirs.forEach((d, i) => { const on = !!d; S.rays[i].object.visible = S.crests[i].object.visible = on; if (!on) return; const sg = i ? 1 : -1; S.rays[i].set([0, 0, 0, sg * d[0] * R, 0, sg * d[1] * R]); const lam = L0 / n[i], p = [], q = [-d[1], d[0]], fr = (t * 1.5) % 1; for (let m = -20; m < 20; m++) { const c = (m + fr) * lam; if (i ? c < -wd * 2 : c > wd * 2 || c < -R) continue; if (c > R) break; const seg = []; let lo = -wds[i], hi = wds[i]; // clip the crest to its own side of the surface
          const zc = c * d[1], zq = q[1]; if (Math.abs(zq) < 1e-9) { if (zc * up[i] < 0) continue; } else { const v = -zc / zq; if (zq * up[i] > 0) lo = Math.max(lo, v); else hi = Math.min(hi, v); } if (hi - lo < 0.02) continue; seg.push(c * d[0] + lo * q[0], -0.1, zc + lo * zq, c * d[0] + hi * q[0], -0.1, zc + hi * zq); p.push(...seg); } S.crests[i].segments(p); S.crests[i].material.transparent = S.rays[i].material.transparent = true; S.crests[i].material.opacity = gain[i]; S.rays[i].material.opacity = 0.5 * gain[i]; });
        const arc = (c, a0, a1, r) => { c.object.visible = Math.abs(a1 - a0) > 0.03; c.set(samples(a0, a1, 24).flatMap((a) => [r * Math.sin(a), -0.15, r * Math.cos(a)])); }; arc(S.arc[0], 0, -th1, 1.15); if (s.tir) S.arc[1].object.visible = false; else arc(S.arc[1], Math.PI, Math.PI - s.th2, 1.15); k.say('t1', th1 > 0.03 ? `${fmt(th1 * W2D)}°` : '', -1.55 * Math.sin(th1 / 2) - 0.1, 0, 1.55 * Math.cos(th1 / 2), GOOD); k.say('t2', !s.tir && s.th2 > 0.03 ? `${fmt(s.th2 * W2D)}°` : '', 1.6 * Math.sin((s.th2 || 0) / 2) + 0.12, 0, -1.55 * Math.cos((s.th2 || 0) / 2), GOOD);
        const nm = (v) => (v < 1.02 ? 'air' : Math.abs(v - 1.33) < 0.02 ? 'water' : Math.abs(v - 1.5) < 0.05 ? 'glass' : Math.abs(v - 2.42) < 0.03 ? 'diamond' : 'material'); k.say('m1', `${nm(n1)}, n = ${fmt(n1)}`, 4.1, 0, 0.35); k.say('m2', `${nm(n2)}, n = ${fmt(n2)}`, 4.1, 0, -0.35);
        hud.set('a', s.tir ? `Nothing gets out: beyond ${fmt(s.crit * W2D)}° all the light is reflected` : th1 < 0.01 ? 'Straight in: slower, but not bent' : `In at ${fmt(th1 * W2D)}°, on at ${fmt(s.th2 * W2D)}°; ${fmt(100 * s.R)} % is reflected`, s.tir ? 'bad' : 'good'); hud.set('b', s.tir ? `sin θ₂ would have to be ${fmt(n1)} × sin ${fmt(th1 * W2D)}° / ${fmt(n2)} = ${fmt(n1 * Math.sin(th1) / n2)}, more than 1: impossible.` : `n₁ sin θ₁ = n₂ sin θ₂ = ${fmt(n1 * Math.sin(th1))}. In a material of index n light is n times slower and its crests n times closer.${s.crit ? ` From ${fmt(s.crit * W2D)}° on nothing gets out.` : ''}`);
      },
      lens: thinCase, mirror: thinCase,
      slits(S, t) {
        const { lam, d, L } = state, kw = 2 * Math.PI / lam, x0 = -4.6, X = (x) => x0 + x * K * 1.35, U = 1.35 * K, H = YM * K; S.field.place(x0 - 1.6, X(L), -H * 1.06, H * 1.06); S.field.at([lam, d, L].join(), (x, y) => { const q = (x - x0) / U, v = y / K; if (q < 0) return [0.55 * Math.cos(kw * q), 0.55 * Math.sin(kw * q)]; const r1 = Math.hypot(q, v - d / 2), r2 = Math.hypot(q, v + d / 2), a1 = 0.75 / Math.sqrt(r1 / lam * 0.35 + 1), a2 = 0.75 / Math.sqrt(r2 / lam * 0.35 + 1); return [a1 * Math.cos(kw * r1) + a2 * Math.cos(kw * r2), a1 * Math.sin(kw * r1) + a2 * Math.sin(kw * r2)]; }); S.field.wave(-2 * Math.PI * t, 1);
        const gap = 0.012 * K / 2, a = d / 2 * K, HH = H * 1.06, seg = [[a + gap, HH], [-a + gap, a - gap], [-HH, -a - gap]]; S.wall.forEach((b, i) => { const [p, q] = seg[i]; b.show(q > p); if (q > p) { b.mesh.scale.y = q - p; b.set(x0, (p + q) / 2, 0); } }); S.scr.set(X(L) + 0.06, 0, 0);
        const Y = samples(-YM, YM, 401), In = Y.map((y) => twoSlit(lam, d, L, y) / 4), xs = X(L) + 0.35; S.curve.set(Y.flatMap((y, i) => [xs + In[i] * 0.95, y * K, 0.1])); S.base.set([xs, -H, 0.1, xs, H, 0.1]); for (let i = 0; i < 200; i++) { const v = In[2 * i]; S.glow.set(i, X(L) + 0.06, (Y[2 * i] + YM / 200) * K, 0.14, 0.3, `rgb(${[255, 220, 120].map((c) => Math.round(20 + (c - 20) * v)).join()})`, 0.26, 2 * H / 200 * 1.05); } S.glow.done(200);
        const dy = fringe(lam, d, L), y1 = L * Math.tan(Math.asin(Math.min(0.99, lam / d))); S.path.forEach((c, i) => { c.object.visible = y1 < YM; c.set([x0, (i ? -1 : 1) * a, 0.3, X(L), y1 * K, 0.3]); }); k.say('one', y1 < YM ? 'one wave more' : '', (x0 + X(L)) / 2 - 0.4, (y1 * K - a) / 2 - 0.35, 0.3, E); k.say('br', 'brightness', xs + 0.5, H + 0.35, 0.1, F);
        hud.set('a', `Bright bands about ${fmt(dy * 100)} cm apart`, 'good'); hud.set('b', `Spacing ≈ λL/d = ${fmt(lam * 100)} × ${fmt(L * 100)} / ${fmt(d * 100)} cm. The dashed ways to the first band beside the middle differ by exactly one wave. This is a tank of water; light does the same on a scale thousands of times smaller.`);
      },
    };
    const run = C.run(draw, { snell: D, lens: D, mirror: D, slits: D }), up = run.update; run.update = () => { knob.group.visible = thin(state); src.group.visible = state.kind === 'snell'; up(); }; return run;
  },
};
