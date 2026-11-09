import { RADAR, budget, burnRange, burnThrough, radarFreq, jamInBand, pullOff, rdMap, canceller, pattern, db, lin } from './model.js';
import { near, ok } from '../../lib/testing.js';

const P = { ...RADAR, Pj: 1, Gj: 1, Bj: 10e6, standoff: false, Rj: 120e3, sl: -30 };
const at = (o, t) => Math.round(t / 0.02);

export const tests = {
  'burn-through: the search agrees with the closed form; ×10 power pulls it in by √10; stand-off depends on sidelobes'() {
    const R = burnRange(P, 13); near(R, burnThrough(P, 13), 0.02, 'search vs formula');
    near(burnRange({ ...P, Pj: 10 }, 13), R / Math.sqrt(10), 0.02, '√10'); near(burnRange({ ...P, Bj: 1e6 }, 13), R / Math.sqrt(10), 0.02, 'spot = ×10 power');
    const so = { ...P, standoff: true, Pj: 100, Gj: 10 }; ok(burnRange({ ...so, sl: -45 }, 13) > burnRange(so, 13), 'lower sidelobes: burn-through farther');
    const a = budget(P, 100e3), b = budget(P, 10e3); near(db(b.S / a.S), 40, 1e-9, 'echo: 40 dB per decade'); near(db(b.J / a.J), 20, 1e-9, 'self-screening jammer: 20 dB per decade');
  },
  'noise: spot on a fixed radar always blinds; barrage is diluted by its width; agility leaves gaps the reaction time cannot fill'() {
    const N = { type: 'spot', agile: false, dwell: 0.5, delay: 0.3, Pj: 10, Bspot: 20e6, Bj: 1.5e9, Bs: 30e6, T: 2, Br: 1e6 }, S = 10 / 20 / 10, ts = Array.from({ length: 1200 }, (_, i) => i * 0.01);
    for (const t of ts) near(db(jamInBand(t, N) / S), 10, 1e-9, `spot +10 dB at ${t}`); near(db(jamInBand(3, { ...N, type: 'barrage' }) / S), 10 - db(75), 1e-9, 'barrage 75× thinner');
    const blind = (o) => ts.filter((t) => jamInBand(t, o) / S > lin(-3)).length / ts.length;
    const ag = blind({ ...N, agile: true }); ok(ag > 0.3 && ag < 0.5, `agile: blind ${ag}`); ok(blind({ ...N, agile: true, delay: 0.05 }) > 0.85, 'a fast jammer follows');
    ok(radarFreq(1.2, true) !== radarFreq(0.2, true) && radarFreq(1.2, false) === radarFreq(0.2, false), 'hops only when agile');
  },
  'gate pull-off: a strong slow copy drags the gate and breaks lock; a weak or fast one does not; ECCM keeps the gate'() {
    const RG = { kind: 'range', js: 10, rate: 80, cell: 150, maxOff: 1500, bw: 4, eccm: false }, o = pullOff(RG);
    ok(o.gate[at(o, 8.9)] > 6 * 150 && !o.lost[at(o, 8.9)], 'follows the copy'); ok(o.lost[at(o, 10)], 'break-lock after the drop');
    for (const q of [{ ...RG, js: -3 }, { ...RG, rate: 3000 }, { ...RG, eccm: true }]) { const r = pullOff(q); ok(Math.abs(r.gate[at(r, 11)]) < 150 && !r.lost[at(r, 11)], `gate kept: ${JSON.stringify(q)}`); }
    const v = pullOff({ kind: 'velocity', js: 10, rate: 4, cell: 5, maxOff: 150, bw: 4, eccm: true }); ok(v.caught.some(Boolean) && Math.abs(v.gate.at(-1)) < 5, 'range-rate check resets the Doppler gate');
  },
  'processing gain lifts the echo out of noise but lifts coherent copies with it'() {
    const base = { mode: 'both', jn: 20, nft: 3, spacing: 2000, vshift: false, BT: 20, snr: -5, jsFT: 3, Rt: 12e3, vt: 150, Rmax: 30e3, Vmax: 300 };
    for (const N of [32, 512]) { const m = rdMap({ ...base, N }); near(m.targets[1].P / m.targets[0].P, lin(3), 1e-9, 'copy stays 3 dB above the echo'); near(m.Gp, 20 * N, 0, 'Gp = BT·N'); }
  },
  'sidelobe canceller: deep null with perfect channels, limited by channel errors, target kept unless the jammer is in the main lobe'() {
    const E = { N: 16, taper: 'hamming', thj: 25, jnr: 40, snr: 0, cancel: true };
    ok(canceller({ ...E, err: 0 }).cancel > 80, 'ideal'); const c = canceller({ ...E, err: 0.2 }), d = canceller({ ...E, err: 2 }); ok(c.cancel > 20 && d.cancel < c.cancel, `errors limit: ${c.cancel} > ${d.cancel}`);
    ok(Math.abs(db(c.S / c.q.S)) < 0.1, 'target kept'); ok(db(canceller({ ...E, err: 0.2, thj: 3 }).S / canceller({ ...E, err: 0.2, thj: 3 }).q.S) < -6, 'main-lobe jammer: the target goes too');
    near(pattern({ ...E, err: 0, cancel: false }, [0])[0], 0, 1e-9, 'pattern normalised to the beam peak');
  },
};
