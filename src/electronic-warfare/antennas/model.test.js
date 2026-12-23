import { analyse, beam, bessel, field, slice, around, axisOf } from './model.js';
import { patchE, patchH } from '../../signal-theory/propagation/model.js';
import { near, ok } from '../../lib/testing.js';

const dB = (x) => 10 * Math.log10(x), DEG = Math.PI / 180;
export const tests = {
  'Bessel functions: known values, also far out'() { near(bessel(1, 1), 0.4400505857, 1e-9, 'J1(1)'); near(bessel(2, 5), 0.0465651163, 1e-8, 'J2(5)'); near(bessel(1, 60), 0.0465983838, 1e-7, 'J1(60)'); },
  'half-wave dipole: 2.15 dBi, 78° wide, the same all round'() { const A = analyse('dipole', { L: 0.5 }); near(dB(A.D), 2.15, 0.005, 'gain'); near(beam(A.f, 'v').width, 78, 0.01, 'width'); near(beam(A.f, 'h').width, 360, 0, 'all round'); ok(A.f([0, 0, 1]) < 1e-9, 'nothing along the wire'); },
  'quarter wave over ground: 3 dB more, nothing below'() { const A = analyse('mono', {}); near(dB(A.D), 5.16, 0.01, 'gain'); near(A.f([0.6, 0, -0.8]), 0, 0, 'below'); },
  'small loop: 1.5 times, 90° wide'() { const A = analyse('loop', {}); near(A.D, 1.5, 1e-3, 'gain'); near(beam(A.f, 'v').width, 90, 0.005, 'width'); },
  'more rods, more turns: a stronger and narrower beam'() {
    const Y = [1, 4, 10].map((nd) => analyse('yagi', { nd })), H = [4, 10, 16].map((turns) => analyse('helix', { turns })); for (const S of [Y, H]) for (const i of [1, 2]) ok(S[i].D > S[i - 1].D && beam(S[i].f, 'h').width < beam(S[i - 1].f, 'h').width, `${i}`);
    for (const A of [...Y, ...H]) near(A.f([1, 0, 0]), 1, 1e-6, 'strongest in front'); near(beam(H[1].f, 'h').width, 52 / Math.sqrt(2.5), 0.12, 'Kraus: 52° / (C √(N S))');
  },
  'patch: sideways it is the H-plane of the patch in Propagation'() { const f = field('patch', { W: 0.5 }); for (const a of [0, 20, 50, 80]) { near(f(slice.h(a * DEG)), patchH(a * DEG, 0.5), 1e-9, `${a}°`); near(f(slice.v(a * DEG)), patchE(a * DEG, 0.35, 0), 1e-9, `${a}° up`); } ok(dB(analyse('patch', { W: 0.5 }).D) > 6, 'gain'); },
  'horn: 0.81 of 4π × area; the wide side makes the narrow beam'() { const A = analyse('horn', { a: 5, b: 4 }); near(A.D, 0.81 * 4 * Math.PI * 20, 0.03, 'gain'); const B = analyse('horn', { a: 6, b: 1.2 }); ok(beam(B.f, 'h').width < beam(B.f, 'v').width / 2.5, 'fan'); near(beam(A.f, 'v').width, 50.8 / 4, 0.02, '50.8° / b'); },
  'dish: (πD/λ)², 58.9°/D wide, sidelobes at −17.6 dB; a dark rim lowers them to −24.6'() {
    const A = analyse('dish', { D: 10, edge: 1 }), b = beam(A.f, 'v'); near(A.D, (10 * Math.PI) ** 2, 0.02, 'gain'); near(b.width, 5.89, 0.02, 'width'); near(b.side, -17.6, 0.02, 'sidelobe');
    const T = analyse('dish', { D: 10, edge: 0 }), t = beam(T.f, 'v'); near(t.side, -24.6, 0.02, 'tapered'); near(T.D / A.D, 0.75, 0.02, 'gain lost'); ok(t.width > b.width, 'wider');
  },
  'panel: about π N², steered where it is told, wider there'() { const A = analyse('panel', { N: 8, st: 0 }), S = analyse('panel', { N: 8, st: 40 * DEG }); near(A.D, Math.PI * 64, 0.06, 'gain'); near(beam(S.f, 'h').at, 40, 0.03, 'direction'); near(beam(S.f, 'h').width / beam(A.f, 'h').width, 1 / Math.cos(40 * DEG), 0.05, '1 / cos'); near(beam(A.f, 'h').side, -13, 0.05, 'sidelobe'); },
  'directions around the axis are unit vectors at the right angle'() { for (const ax of [axisOf('dipole'), axisOf('dish'), axisOf('panel', { st: 0.6 })]) { const d = around(ax)(0.7, 1.9); near(Math.hypot(...d), 1, 1e-12, 'unit'); near(d[0] * ax[0] + d[1] * ax[1] + d[2] * ax[2], Math.cos(0.7), 1e-12, 'angle'); } },
};
