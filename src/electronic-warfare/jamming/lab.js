// Electronic attack, animated. Burn-through: a target closes on the radar while a jammer screens it; the
// geometry, S and J against range, the power ledger and a live A-scope. Noise jamming: a spectrogram of the
// band with the radar's frequency (fixed or hopping) and a spot, barrage or swept jammer, the spectrum now and
// J/S in the radar's receiver over time. Gate pull-off: a repeater captures the range (or velocity) gate and
// walks it away; the matched-filter output with the early / late gates, the tracks over time, the phases.
// False targets: a range–Doppler map, where processing gain buries noise jamming but not coherent copies.
// Sidelobe canceller: the array pattern with an adaptive null on a stand-off jammer, and the A-scope before
// and after.
import { createChart } from '../../lib/viz/chart.js';
import { cmap } from '../../lib/viz/colormap.js';
import { RADAR, budget, burnRange, aScope, BAND, radarFreq, jamBand, jamPSD, jamInBand, PHASES, phaseAt, pullOff, gateView, rdMap, pattern, canceller, db, lin } from './model.js';

const km = 1e3, MHz = 1e6, GHz = 1e9;
const fmt = (v, d = 3) => (Number.isFinite(v) ? String(Number(v.toPrecision(d))) : '—');
const DUR = { burn: 14, noise: 12, rgpo: 12, vgpo: 12, false: 0, eccm: 0 };
const PH_COLOR = { off: '--c-ref', capture: '--c-E', 'walk-off': '--c-I', drop: '--c-north' };
const PH_TEXT = { off: 'the jammer is silent; the gate tracks the skin echo', capture: 'a stronger copy sits on the echo, the receiver gain sets on it', 'walk-off': 'the copy moves away slowly, the gate follows the stronger return', drop: 'the jammer stops; the gate is left on empty space' };

// a series keeps the colour and width it was created with: put the style in its key (every draw clears all series)
const styled = (c) => { const L = c.line, D = c.dots, S = c.stems, k = (key, o = {}) => `${key}|${o.color}|${o.width}|${o.dashed}|${o.size}`;
  c.line = (key, x, y, o) => L(k(key, o), x, y, o); c.dots = (key, x, y, o) => D(k(key, o), x, y, o); c.stems = (key, x, y, o) => S(k(key, o), x, y, o); c.hide = () => {}; return c; };

const LAB = {
  id: 'jamming', title: 'Electronic attack', size: 4.4, ortho: true, plain: true, cam: 'top', duration: 14, loop: true,
  defaults: {
    Pt: 100, rcs: 10, Pj: 1, Gj: 0, Bj: 10, need: 13, standoff: false, Rj: 120, sl: -30,
    type: 'spot', agile: false, dwell: 0.5, delay: 0.3, PjN: 10, Bbar: 1500, Bspot: 20, Bsw: 30, Tsw: 2, sneed: 3,
    js: 10, rate: 80, vrate: 4, bw: 4, eccm: false,
    mode: 'noise', jn: 20, nft: 4, spacing: 2, vshift: false, Np: 32, BT: 20, snr: -5, jsFT: 3,
    N: 16, taper: 'hamming', thj: 25, jnr: 40, cancel: true, err: 0.2,
  },
  cases: [
    { id: 'burn', label: 'Burn-through', set: {}, examples: [
      { id: 'power', label: 'Ten times the jammer power', controls: ['Pj'], set: { Pj: 10 } },
      { id: 'spot', label: 'All the noise in the radar\'s band', controls: ['Bj'], set: { Bj: 1 } },
      { id: 'standoff', label: 'Stand-off jammer in the sidelobes', controls: ['Rj', 'sl', 'Pj'], set: { standoff: true, Pj: 100, Gj: 10 } },
      { id: 'lowsl', label: 'Lower sidelobes: −45 dB', controls: ['sl'], set: { standoff: true, Pj: 100, Gj: 10, sl: -45 } },
    ] },
    { id: 'noise', label: 'Noise jamming', set: {}, examples: [
      { id: 'barrage', label: 'Barrage: everywhere, but thin', controls: ['Bbar', 'PjN'], set: { type: 'barrage' } },
      { id: 'swept', label: 'Swept spot: bursts of jamming', controls: ['Tsw', 'Bsw'], set: { type: 'swept' } },
      { id: 'agile', label: 'Frequency agility against a spot', controls: ['dwell', 'delay'], set: { agile: true } },
      { id: 'fast', label: 'A faster jammer catches up', controls: ['delay'], set: { agile: true, delay: 0.05 } },
    ] },
    { id: 'rgpo', label: 'Range-gate pull-off', set: {}, examples: [
      { id: 'weak', label: 'A weak copy cannot capture', controls: ['js'], set: { js: -3 } },
      { id: 'fast', label: 'Pulled too fast: the gate stays', controls: ['rate'], set: { rate: 3000 } },
      { id: 'leading', label: 'ECCM: leading-edge tracking', controls: ['eccm'], set: { eccm: true } },
    ] },
    { id: 'vgpo', label: 'Velocity-gate pull-off', set: {}, examples: [
      { id: 'fast', label: 'Pulled too fast: the gate stays', controls: ['vrate'], set: { vrate: 80 } },
      { id: 'check', label: 'ECCM: range-rate vs Doppler check', controls: ['eccm'], set: { eccm: true } },
    ] },
    { id: 'false', label: 'False targets', set: {}, examples: [
      { id: 'drfm', label: 'DRFM copies: coherent, crisp', controls: ['nft', 'jsFT'], set: { mode: 'drfm' } },
      { id: 'both', label: 'Noise and copies together', controls: ['jn', 'nft'], set: { mode: 'both' } },
      { id: 'gain', label: 'More gain: noise loses, copies do not', controls: ['Np', 'BT'], set: { Np: 256, BT: 40, mode: 'both' } },
    ] },
    { id: 'eccm', label: 'Sidelobe canceller', set: {}, examples: [
      { id: 'off', label: 'Canceller off', controls: ['cancel'], set: { cancel: false } },
      { id: 'uniform', label: 'Uniform taper: high sidelobes', controls: ['taper', 'cancel'], set: { taper: 'uniform', cancel: false } },
      { id: 'mainlobe', label: 'A jammer in the main lobe', controls: ['thj'], set: { thj: 3 } },
      { id: 'errors', label: 'Channel errors limit the null', controls: ['err'], set: { err: 2 } },
    ] },
  ],
  controls: [
    { title: 'Radar and target', show: (s) => s.case === 'burn', items: [
      { id: 'Pt', label: 'Radar peak power', unit: 'kW', min: 1, max: 1000, log: true }, { id: 'rcs', label: 'Target RCS', unit: 'm²', min: 0.01, max: 100, log: true },
      { id: 'need', label: 'Required S/(J+N)', unit: 'dB', min: 0, max: 20, step: 0.5 },
    ] },
    { title: 'Jammer', show: (s) => s.case === 'burn', items: [
      { id: 'Pj', label: 'Jammer power', unit: 'W', min: 0.1, max: 1000, log: true }, { id: 'Gj', label: 'Jammer antenna gain', unit: 'dBi', min: 0, max: 20, step: 0.5 },
      { id: 'Bj', label: 'Jamming bandwidth', unit: 'MHz', min: 1, max: 500, log: true, hint: 'The radar receiver is 1 MHz wide: noise outside it is wasted' },
      { id: 'standoff', label: 'Stand-off (not on the target)', type: 'check' },
      { id: 'Rj', label: 'Stand-off range', unit: 'km', min: 30, max: 200, step: 1, show: (s) => s.standoff }, { id: 'sl', label: 'Radar sidelobe level', unit: 'dB', min: -55, max: -10, step: 1, show: (s) => s.standoff },
    ] },
    { title: 'Noise jammer', show: (s) => s.case === 'noise', items: [
      { id: 'type', label: 'Technique', type: 'segmented', options: [['spot', 'Spot'], ['barrage', 'Barrage'], ['swept', 'Swept spot']] },
      { id: 'PjN', label: 'Jammer power', unit: 'W', min: 1, max: 100, log: true },
      { id: 'Bspot', label: 'Spot bandwidth', unit: 'MHz', min: 2, max: 100, log: true, show: (s) => s.type === 'spot' },
      { id: 'delay', label: 'Reaction time (look-through)', unit: 's', min: 0, max: 1, step: 0.01, show: (s) => s.type === 'spot', hint: 'How long the jammer needs to find the radar\'s new frequency' },
      { id: 'Bbar', label: 'Barrage bandwidth', unit: 'MHz', min: 100, max: 1800, step: 10, show: (s) => s.type === 'barrage' },
      { id: 'Bsw', label: 'Swept spot width', unit: 'MHz', min: 5, max: 200, log: true, show: (s) => s.type === 'swept' }, { id: 'Tsw', label: 'Sweep period', unit: 's', min: 0.3, max: 6, step: 0.1, show: (s) => s.type === 'swept' },
      { id: 'sneed', label: 'Radar needs S/J of', unit: 'dB', min: -10, max: 20, step: 0.5 },
    ] },
    { title: 'Radar (ECCM)', show: (s) => s.case === 'noise', items: [
      { id: 'agile', label: 'Frequency agility', type: 'check', hint: 'Hop to a new frequency every dwell' }, { id: 'dwell', label: 'Dwell per frequency', unit: 's', min: 0.1, max: 2, step: 0.05, show: (s) => s.agile },
    ] },
    { title: 'Repeater (DRFM)', show: (s) => s.case === 'rgpo' || s.case === 'vgpo', items: [
      { id: 'js', label: 'Copy power J/S', unit: 'dB', min: -10, max: 25, step: 0.5, hint: 'The copy must be stronger than the echo to capture the gate' },
      { id: 'rate', label: 'Walk-off acceleration', unit: 'm/s²', min: 10, max: 4000, log: true, show: (s) => s.case === 'rgpo' }, { id: 'vrate', label: 'Doppler walk-off', unit: 'm/s²', min: 0.5, max: 120, log: true, show: (s) => s.case === 'vgpo' },
      { id: 'bw', label: 'Tracker bandwidth', unit: '1/s', min: 0.5, max: 20, log: true, hint: 'How fast the gate follows: a fast tracker follows the copy too' },
      { id: 'eccm', label: 'ECCM on', type: 'check', hint: 'Range: track the leading edge. Velocity: compare Doppler with the range rate' },
    ] },
    { title: 'Jamming', show: (s) => s.case === 'false', items: [
      { id: 'mode', label: 'Technique', type: 'segmented', options: [['noise', 'Noise'], ['drfm', 'DRFM copies'], ['both', 'Both']] },
      { id: 'jn', label: 'Noise J/N per pulse', unit: 'dB', min: 0, max: 50, step: 0.5, show: (s) => s.mode !== 'drfm' },
      { id: 'nft', label: 'False targets', unit: '', min: 1, max: 8, step: 1, show: (s) => s.mode !== 'noise' }, { id: 'spacing', label: 'Spacing', unit: 'km', min: 0.5, max: 4, step: 0.1, show: (s) => s.mode !== 'noise' },
      { id: 'jsFT', label: 'Copy power re echo', unit: 'dB', min: -10, max: 20, step: 0.5, show: (s) => s.mode !== 'noise' }, { id: 'vshift', label: 'Copies at other speeds', type: 'check', show: (s) => s.mode !== 'noise' },
    ] },
    { title: 'Radar processing', show: (s) => s.case === 'false', items: [
      { id: 'Np', label: 'Pulses integrated', unit: '', min: 1, max: 256, log: true }, { id: 'BT', label: 'Pulse compression (BT)', unit: '', min: 1, max: 500, log: true }, { id: 'snr', label: 'Echo S/N per pulse', unit: 'dB', min: -25, max: 15, step: 0.5 },
    ] },
    { title: 'Array', show: (s) => s.case === 'eccm', items: [
      { id: 'N', label: 'Elements', unit: '', min: 4, max: 48, step: 1 }, { id: 'taper', label: 'Taper', type: 'segmented', options: [['uniform', 'Uniform'], ['hamming', 'Hamming']] },
      { id: 'cancel', label: 'Adaptive canceller', type: 'check' }, { id: 'err', label: 'Channel errors (rms)', unit: '%', min: 0, max: 5, step: 0.05, hint: 'Gain and phase errors the weights do not know about' },
    ] },
    { title: 'Jammer', show: (s) => s.case === 'eccm', items: [
      { id: 'thj', label: 'Jammer direction', unit: '°', min: -70, max: 70, step: 0.5 }, { id: 'jnr', label: 'Jammer J/N per element', unit: 'dB', min: 0, max: 70, step: 0.5 },
    ] },
  ],
  plots: [{ id: 'aux', title: '', xLabel: '', xUnit: '', yUnit: '' }],
  hud: [{ id: 'a', label: '' }, { id: 'b', label: '' }, { id: 'c', label: '' }],

  setup(ctx) {
    const { state, time, hud, plots, stage: st, scene, cssVar } = ctx;
    st.controls.enableRotate = false;
    const ch = (box, o = {}) => styled(createChart(ctx, { box, ...o }));
    const V = {
      burn: { geo: ch([-3.8, 1.75, 8.1, 0.62], { yTicks: false, grid: false }), sj: ch([-3.8, -0.8, 4.5, 1.9]), led: ch([1.45, -0.8, 2.85, 1.9], { x: [-0.6, 2.6], xTicks: false }), sc: ch([-3.8, -2.95, 8.1, 1.3]) },
      noise: { spg: ch([-3.8, 0.2, 8.1, 2.2]), psd: ch([-3.8, -2.95, 4.4, 2.15]), js: ch([1.2, -2.95, 3.1, 2.15]) },
      gate: { gv: ch([-3.8, -0.8, 4.6, 3.0]), tr: ch([1.35, -0.8, 2.95, 3.0]), ph: ch([-3.8, -2.8, 8.1, 0.8], { yTicks: false, grid: false }) },
      false: { rd: ch([-3.8, -3.6, 4.7, 5.95], { grid: false }), cut: ch([1.35, -0.45, 2.95, 2.3]), bars: ch([1.35, -3.6, 2.95, 2.25], { x: [-0.6, 5.6], xTicks: false }) },
      eccm: { pat: ch([-3.8, -0.4, 4.9, 2.75]), pol: ch([1.6, -0.4, 2.7, 2.75], { xTicks: false, yTicks: false, grid: false }), sc: ch([-3.8, -3.6, 8.1, 1.85]) },
    };
    const all = Object.values(V).flatMap((g) => Object.values(g));
    const pool = []; let used = 0;
    const put = (text, x, y, { color = '', bold = false, rot = 0, align = 'c' } = {}) => {
      const l = pool[used] || (pool[used] = (() => { const q = ctx.label('', 'tick'); scene.add(q); return q; })()); used++;
      l.element.innerHTML = ''; const s = document.createElement('span'); s.textContent = text;
      s.style.cssText = `display:inline-block;${align === 'r' ? 'transform:translateX(-50%);' : align === 'l' ? 'transform:translateX(50%);' : ''}${rot ? `transform:rotate(${rot}deg);` : ''}${color ? `color:var(${color});` : ''}${bold ? 'font-weight:700;' : ''}`;
      l.element.append(s); l.position.set(x, y, 0); l.visible = true;
    };
    const hex = (v) => { const c = cssVar(v).trim(), h = c.startsWith('#') ? c.slice(1) : 'cccccc', x = h.length === 3 ? h.replace(/./g, '$&$&') : h; return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16) / 255); };
    const grid = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
    let cache = {};
    const memo = (key, f) => (cache.key === key ? cache.v : ((cache = { key, v: f() }), cache.v));

    // ------------------------------------------------------------ burn-through
    const P = () => ({ ...RADAR, Pt: state.Pt * 1e3, rcs: state.rcs, Pj: state.Pj, Gj: lin(state.Gj), Bj: state.Bj * MHz, standoff: state.standoff, Rj: state.Rj * km, sl: state.sl });
    const R0 = 150 * km, R1 = 2 * km, Rat = (t) => R0 * (R1 / R0) ** Math.min(1, t / DUR.burn);
    function burn(t) {
      const p = P(), R = Rat(t), b = budget(p, R), Rb = burnRange(p, state.need), { geo, sj, led, sc } = V.burn;
      // geometry
      geo.range([0, 160], [0, 1]); geo.titles('', 'the scene — range in km; the target closes from 150 km');
      geo.line('path', [0, R / km], [0.45, 0.45], { color: '--c-B', width: 1.2, dashed: true });
      geo.dots('radar', [0], [0.45], { color: '--ink', size: 12 }); put('radar', geo.mx(0), geo.my(0) - 0.02);
      geo.dots('tgt', [R / km], [0.45], { color: '--c-B', size: 11 }); put(state.standoff ? 'target' : 'target + jammer', geo.mx(R / km) + 0.15, geo.my(1) + 0.02, { color: '--c-B' });
      if (state.standoff) { geo.line('jpath', [0, state.Rj], [0.45, 0.15], { color: '--c-north', width: 1.2, dashed: true }); geo.dots('soj', [state.Rj], [0.15], { color: '--c-north', size: 11 }); put('stand-off jammer', geo.mx(state.Rj), geo.my(0.15) - 0.17, { color: '--c-north' }); } else { geo.hide('jpath'); geo.hide('soj'); }
      if (Number.isFinite(Rb)) { geo.line('bt', [Rb / km, Rb / km], [0, 1], { color: '--c-v', width: 2, dashed: true }); put(`burn-through ${fmt(Rb / km)} km`, geo.mx(Rb / km) + 0.75, geo.my(0.45), { color: '--c-v', bold: true }); } else geo.hide('bt');
      // S and J against range
      const rs = grid(3, 5.25, 160), pw = rs.map((lr) => budget(p, 10 ** lr)), dBm = (w) => db(w) + 30;
      const S = pw.map((x) => dBm(x.S)), J = pw.map((x) => dBm(x.J)), N = pw.map((x) => dBm(x.N)), lo = Math.min(...S, ...N) - 5, hi = Math.max(...S.filter((_, i) => rs[i] > 3.3), ...J) + 8;
      sj.range([3, 5.25], [lo, hi]); sj.titles('log₁₀ range (m)', 'dBm at the radar: echo S blue, jamming J red, noise grey');
      const bg = hex('--scene'), gr = hex('--c-v'), nx = 200;
      sj.image('ok', new Array(nx), nx, 1, { rgb: (i, o) => { const lr = 3 + 2.25 * (i + 0.5) / nx, ok = db(budget(p, 10 ** lr).sjn) >= state.need; for (let q = 0; q < 3; q++) o[q] = ok ? bg[q] * 0.85 + gr[q] * 0.15 : bg[q]; } });
      sj.line('N', rs, N, { color: '--c-ref', width: 1.2, dashed: true }); sj.line('J', rs, J, { color: '--c-north', width: 2.2 }); sj.line('S', rs, S, { color: '--c-B', width: 2.4 });
      sj.line('cur', [Math.log10(R), Math.log10(R)], [lo, hi], { color: '--ink', width: 1.2 }); sj.dots('cs', [Math.log10(R), Math.log10(R)], [dBm(b.S), dBm(b.J)], { color: '--ink', size: 8 });
      // ledger at the current range, in dB re receiver noise
      const bars = [['S/N', db(b.S / b.N), '--c-B'], ['J/N', db(b.J / b.N), '--c-north'], ['S/(J+N)', db(b.sjn), db(b.sjn) >= state.need ? '--c-v' : '--c-north']];
      const top = Math.max(20, ...bars.map(([, v]) => v)) + 8, bot = Math.min(-10, ...bars.map(([, v]) => v)) - 5;
      led.range([-0.6, 2.6], [bot, top]); led.titles('', `at ${fmt(R / km)} km (dB re noise)`);
      bars.forEach(([n, v, c], i) => { led.line(`b${i}`, [i, i], [0, v], { color: c, width: 18 }); put(`${n} ${fmt(v, 3)}`, led.mx(i), led.my(v) + (v >= 0 ? 0.16 : -0.16), { color: c }); });
      led.line('need', [-0.6, 2.6], [state.need, state.need], { color: '--c-v', width: 1.2, dashed: true }); put(`needed ${state.need} dB`, led.mx(1), led.my(state.need) + 0.12, { color: '--c-v' });
      // A-scope
      const A = aScope(b, R, 160 * km, 480, Math.floor(t * 8) + 11);
      sc.range([0, 160], [-5, Math.max(35, db(b.S / b.N) + 8)]); sc.titles('range (km)', 'A-scope: power per range cell (dB re noise), CFAR threshold dashed');
      sc.line('y', grid(0, 160, 480), A.dB, { color: '--c-ref', width: 1.1, max: 600 }); sc.line('thr', [0, 160], [A.thr, A.thr], { color: '--c-E', width: 1.2, dashed: true });
      sc.dots('t', [R / km], [A.dB[A.k] ?? 0], { color: A.hit ? '--c-v' : '--c-north', size: 10 }); put(A.hit ? 'detected' : 'buried', sc.mx(R / km), sc.my(A.dB[A.k] ?? 0) + 0.2, { color: A.hit ? '--c-v' : '--c-north', bold: true });
      const curve = grid(R1, R0, 120); plots.aux.draw({ xlim: [0, 150], cursor: R / km, xlabel: 'range (km)', series: [{ x: curve.map((r) => r / km), y: curve.map((r) => db(budget(p, r).sjn)), color: '--c-v', label: 'S/(J+N) at the radar (dB)' }, { x: [0, 150], y: [state.need, state.need], color: '--c-ref', label: 'required', dash: [4, 3] }] });
      hud.set('a', `range ${fmt(R / km)} km · S/N ${fmt(db(b.snr))} dB · J/N ${fmt(db(b.J / b.N))} dB · S/(J+N) ${fmt(db(b.sjn))} dB`);
      hud.set('b', state.standoff ? `stand-off jammer at ${state.Rj} km in ${state.sl} dB sidelobes: J is constant while S grows as 1/R⁴` : 'self-screening: S ∝ 1/R⁴, J ∝ 1/R², so S/J ∝ 1/R² and the radar wins close in');
      hud.set('c', A.hit ? `detected: burned through (burn-through range ${fmt(Rb / km)} km)` : `masked by the jamming${Number.isFinite(Rb) ? `: burn-through at ${fmt(Rb / km)} km` : ''}`, A.hit ? 'good' : 'bad');
    }

    // ------------------------------------------------------------ noise jamming in frequency
    const NP = () => ({ type: state.type, agile: state.agile, dwell: state.dwell, delay: state.delay, Pj: state.PjN, Bspot: state.Bspot * MHz, Bj: state.Bbar * MHz, Bs: state.Bsw * MHz, T: state.Tsw, Br: 1 * MHz });
    const Sref = 10 * (1 * MHz) / (20 * MHz) / lin(10);           // the echo in the radar's band: a 10 W, 20 MHz spot gives J/S = +10 dB
    function noise(t) {
      const p = NP(), { spg, psd, js } = V.noise, nx = 300, ny = 140, H = 6, f0 = BAND[0] - 0.1 * GHz, f1 = BAND[1] + 0.1 * GHz, fr = radarFreq(t, p.agile, p.dwell);
      spg.range([f0 / GHz, f1 / GHz], [-H, 0]); spg.titles('', 'spectrogram, newest on top — jamming bright, radar frequency green');
      const vals = new Float64Array(nx * ny);
      for (let j = 0; j < ny; j++) { const tj = t - H * (ny - 1 - j) / (ny - 1); if (tj < 0) continue; const { fc, B } = jamBand(tj, p), w = (f1 - f0) / nx;
        for (let i = 0; i < nx; i++) { const a = f0 + w * i, ov = Math.max(0, Math.min(a + w, fc + B / 2) - Math.max(a, fc - B / 2)); vals[j * nx + i] = p.Pj / B * ov / w; } }   // band-averaged density per pixel
      spg.image('s', vals, nx, ny, { rgb: (k, o) => { const v = vals[k] * 1 * MHz / Sref; cmap('magma', v > 0 ? Math.max(0.12, Math.min(1, (db(v) + 25) / 45)) : 0.02, o); } });
      const hist = grid(Math.max(0, t - H), t, 160); spg.line('fr', hist.map((x) => radarFreq(x, p.agile, p.dwell) / GHz), hist.map((x) => x - t), { color: '--c-v', width: 2.2, max: 400 });
      // the spectrum now, re the echo in the radar's band
      const bnow = jamBand(t, p), fs = grid(f0, f1, 900), ps = fs.map((f) => { const v = jamPSD(f, t, p, bnow) * 1 * MHz / Sref; return v > 0 ? db(v) : -60; });
      psd.range([f0 / GHz, f1 / GHz], [-40, 25]); psd.titles('frequency (GHz)', 'dB re echo: now, jamming red, echo green');
      psd.line('j', fs.map((f) => f / GHz), ps, { color: '--c-north', width: 1.8, max: 1000 }); psd.stems('e', [fr / GHz], [0], { color: '--c-v', width: 4 }); psd.line('need', [f0 / GHz, f1 / GHz], [-state.sneed, -state.sneed], { color: '--c-E', width: 1, dashed: true });
      // J/S in the radar's 1 MHz receiver over the last seconds
      const ts = grid(Math.max(0, t - H), t, 240), jsv = ts.map((x) => { const J = jamInBand(x, p); return J > 0 ? db(J / Sref) : -40; }), jam = jsv.map((v) => v > -state.sneed);
      js.range([-H, 0], [-42, 25]); js.titles('seconds ago', 'J/S (dB): in the receiver, red = blind');
      const okI = ts.map((_, i) => i).filter((i) => !jam[i]), badI = ts.map((_, i) => i).filter((i) => jam[i]);   // dots: a line would join across the gaps
      js.dots('ok', okI.map((i) => ts[i] - t), okI.map((i) => jsv[i]), { color: '--c-v', size: 4 }); js.dots('bad', badI.map((i) => ts[i] - t), badI.map((i) => jsv[i]), { color: '--c-north', size: 5 });
      js.line('need', [-H, 0], [-state.sneed, -state.sneed], { color: '--c-E', width: 1.2, dashed: true });
      const whole = grid(0, DUR.noise, 600), frac = whole.filter((x) => { const J = jamInBand(x, p); return J > 0 && db(J / Sref) > -state.sneed; }).length / whole.length;
      plots.aux.draw({ xlim: [0, DUR.noise], cursor: t, xlabel: 'time (s)', series: [{ x: whole, y: whole.map((x) => { const J = jamInBand(x, p); return J > 0 ? db(J / Sref) : -40; }), color: '--c-north', label: 'J/S in the radar receiver over the whole run (dB)' }, { x: [0, DUR.noise], y: [-state.sneed, -state.sneed], color: '--c-E', label: 'blind above', dash: [4, 3] }] });
      const Jnow = jamInBand(t, p), jsn = Jnow > 0 ? db(Jnow / Sref) : -Infinity;
      hud.set('a', `${{ spot: 'spot', barrage: 'barrage', swept: 'swept spot' }[p.type]} jammer, ${p.Pj} W over ${fmt((p.type === 'spot' ? p.Bspot : p.type === 'barrage' ? p.Bj : p.Bs) / MHz)} MHz = ${fmt(db(p.Pj / ((p.type === 'spot' ? p.Bspot : p.type === 'barrage' ? p.Bj : p.Bs) / MHz)))} dBW per MHz; the radar listens to 1 MHz`);
      hud.set('b', `radar at ${fmt(fr / GHz, 4)} GHz${p.agile ? `, hopping every ${p.dwell} s; the jammer needs ${p.delay} s to follow` : ', fixed'}`);
      hud.set('c', `now J/S ${Number.isFinite(jsn) ? `${fmt(jsn)} dB` : 'none'}: ${jsn > -state.sneed ? 'blind' : 'sees the target'} · blind ${fmt(100 * frac, 2)} % of the time`, jsn > -state.sneed ? 'bad' : 'good');
    }

    // ------------------------------------------------------------ gate pull-off (range or velocity)
    function gate(t, kind) {
      const R = kind === 'range', p = { kind, js: state.js, rate: R ? state.rate : state.vrate, cell: R ? 150 : 5, maxOff: R ? 1500 : 150, bw: state.bw, eccm: state.eccm };
      const sim = memo(JSON.stringify(p), () => pullOff(p)), i = Math.min(sim.t.length - 1, Math.round(t / 0.02)), g = sim.gate[i], W = p.cell, u = R ? 'm' : 'm/s', { gv, tr, ph } = V.gate;
      const X = [-4 * W, p.maxOff + 3 * W], xs = grid(X[0], X[1], 500), v = gateView(p, t, xs), top = Math.max(1.3, Math.sqrt(lin(p.js)) * 1.15);
      gv.range(X, [0, top]); gv.titles(R ? 'range re the true target (m)' : 'velocity re the true target (m/s)', `${R ? 'matched-filter output' : 'Doppler filter bank'}: echo blue, copy red; early (blue) and late (orange) gates`);
      const bg = hex('--scene'), ce = hex('--c-B'), cl = hex('--c-I'), nx = 320;
      gv.image('g', new Array(nx), nx, 1, { rgb: (k, o) => { const x = X[0] + (X[1] - X[0]) * (k + 0.5) / nx, e = x >= g - W && x < g, l = x >= g && x < g + W, c = e ? ce : l ? cl : null; for (let q = 0; q < 3; q++) o[q] = c ? bg[q] * 0.75 + c[q] * 0.25 : bg[q]; } });
      gv.line('s', xs, v.skin, { color: '--c-B', width: 2.4 }); gv.line('f', xs, v.fals, { color: '--c-north', width: 2.2 }); gv.line('gc', [g, g], [0, top], { color: '--c-v', width: 2 }); put('gate', gv.mx(g), gv.my(top) - 0.12, { color: '--c-v', bold: true });
      const T = sim.t; tr.range([0, 12], [-0.1 * p.maxOff, 1.08 * p.maxOff]); tr.titles('time (s)', `${R ? 'range' : 'velocity'} re true (${u}): target blue, copy red, gate green`);
      tr.line('s', T, sim.skin, { color: '--c-B', width: 2 }); tr.line('f', T, sim.fals, { color: '--c-north', width: 2, dashed: true }); tr.line('g', T.slice(0, i + 1), sim.gate.slice(0, i + 1), { color: '--c-v', width: 2.4 }); tr.line('cur', [t, t], [-0.1 * p.maxOff, 1.08 * p.maxOff], { color: '--ink', width: 1 });
      // the phases of the attack
      ph.range([0, 12], [0, 1]); ph.titles('time (s)', '');
      PHASES.forEach(([n, a, b], k) => { ph.line(`p${k}`, [a + 0.04, b - 0.04], [0.5, 0.5], { color: PH_COLOR[n], width: 16 }); put(n, ph.mx((a + b) / 2), ph.my(0.5) + 0.25, { color: PH_COLOR[n], bold: phaseAt(t) === n }); });
      ph.line('cur', [t, t], [0, 1], { color: '--ink', width: 2 });
      const lostAt = sim.lost.findIndex((x) => x), caughtAt = sim.caught.findIndex((x) => x);
      plots.aux.draw({ xlim: [0, 12], cursor: t, xlabel: 'time (s)', series: [{ x: T, y: sim.gate, color: '--c-v', label: `gate error: how far the gate is from the target (${u})` }, { x: [0, 12], y: [W, W], color: '--c-ref', label: 'one resolution cell: beyond it the target is outside the gate', dash: [4, 3] }] });
      const ph0 = phaseAt(t);
      hud.set('a', `${ph0}: ${PH_TEXT[ph0]}`);
      hud.set('b', `copy ${p.js > 0 ? `${p.js} dB stronger than` : `${-p.js} dB weaker than`} the echo · walk-off ${p.rate} ${R ? 'm/s²' : 'm/s²'} · tracker ${p.bw}/s${p.eccm ? (R ? ' · leading-edge tracking' : ' · range-rate check') : ''}`);
      const off = Math.abs(g) > W;
      hud.set('c', sim.caught[i] ? `deception detected at ${fmt(sim.t[caughtAt])} s: the Doppler disagrees with the range rate, the gate is reset on the echo` : sim.lost[i] ? `break-lock: the gate is ${fmt(Math.abs(g))} ${u} from the target, on nothing (since ${fmt(sim.t[lostAt])} s)` : off ? `gate pulled ${fmt(g)} ${u} off the target, following the copy` : 'gate on the target', sim.caught[i] || !off ? 'good' : 'bad');
    }

    // ------------------------------------------------------------ false targets on the range–Doppler map
    function falseT() {
      const p = { mode: state.mode, jn: state.jn, nft: state.nft, spacing: state.spacing * km, vshift: state.vshift, N: state.Np, BT: state.BT, snr: state.snr, jsFT: state.jsFT, Rt: 12 * km, vt: 150, Rmax: 30 * km, Vmax: 300 };
      const M = memo(JSON.stringify(p), () => rdMap(p)), { rd, cut, bars } = V.false, dB = Array.from(M.cells, (v) => db(v)), mx = Math.max(...dB);
      rd.range([0, 30], [-300, 300]); rd.titles('range (km)', 'velocity (m/s): range–Doppler map, colour = dB above the floor');
      rd.line('row', [0, 30], [150, 150], { color: '--c-B', width: 1, dashed: true });
      const fl = db(1 + (p.mode !== 'drfm' ? lin(p.jn) : 0)), Uu = 4, gx = M.nx * Uu, gy = M.ny * Uu;   // colour = dB above the (jammed) floor; cells drawn sharp
      rd.image('m', new Array(gx * gy), gx, gy, { rgb: (k, o) => { const i = Math.floor((k % gx) / Uu), j = Math.floor(Math.floor(k / gx) / Uu); cmap('magma', Math.max(0, Math.min(1, (dB[j * M.nx + i] - fl + 3) / 30)), o); } });
      const T = M.targets; rd.dots('t', [T[0].x / km], [T[0].v], { color: '--c-v', size: 14 }); put('target', rd.mx(T[0].x / km), rd.my(T[0].v) + 0.22, { color: '--c-v', bold: true });
      if (T.length > 1) rd.dots('f', T.slice(1).map((x) => x.x / km), T.slice(1).map((x) => x.v), { color: '--c-north', size: 11 }); else rd.hide('f');
      const j = Math.max(0, Math.min(M.ny - 1, Math.floor((p.vt + p.Vmax) / M.dV))), row = dB.slice(j * M.nx, (j + 1) * M.nx), xs = row.map((_, i) => (i + 0.5) * M.dR / km), floor = db(1 + (p.mode !== 'drfm' ? lin(p.jn) : 0)), thr = floor + 13;
      cut.range([0, 30], [-5, Math.max(40, mx + 5)]); cut.titles('range (km)', `dB: cut at ${p.vt} m/s, CFAR threshold dashed`);
      cut.line('r', xs, row, { color: '--c-B', width: 1.6 }); cut.line('thr', [0, 30], [thr, thr], { color: '--c-E', width: 1.2, dashed: true });
      const G = db(M.Gp), S1 = p.snr, J1 = p.mode !== 'drfm' ? p.jn : NaN, F1 = p.mode !== 'noise' ? p.snr + p.jsFT : NaN;
      const B = [['echo', S1, '--c-v'], ['echo', S1 + G, '--c-v'], ['noise jam', J1, '--c-north'], ['noise jam', J1, '--c-north'], ['DRFM copy', F1, '--c-I'], ['DRFM copy', F1 + G, '--c-I']];
      bars.range([-0.6, 5.6], [-30, 60]); bars.titles('', `before / after ${fmt(G)} dB of processing gain (dB re noise per cell)`);
      B.forEach(([n, v, c], i) => { if (!Number.isFinite(v)) { bars.hide(`b${i}`); return; } bars.line(`b${i}`, [i, i], [0, v], { color: c, width: i % 2 ? 16 : 9 }); if (i % 2) put(n, bars.mx(i - 0.5), bars.my(-30) - 0.18, { color: c }); });
      const det = T.map((x) => db(x.P) > thr), Gs = grid(0, 40, 41);
      plots.aux.draw({ xlim: [0, 40], cursor: G, xlabel: 'processing gain (dB) = time-bandwidth × pulses', series: [{ x: Gs, y: Gs.map((g) => S1 + g - floor), color: '--c-v', label: 'echo above the jammed floor (dB)' }, ...(p.mode !== 'noise' ? [{ x: Gs, y: Gs.map((g) => F1 + g - floor), color: '--c-I', label: 'a DRFM copy above the floor (dB)' }] : []), { x: [0, 40], y: [13, 13], color: '--c-ref', label: 'CFAR threshold', dash: [4, 3] }] });
      hud.set('a', `processing gain ${fmt(G)} dB (${p.BT} × ${p.N}); noise jamming ${p.mode !== 'drfm' ? `raises the floor by ${fmt(floor)} dB` : 'off'}`);
      hud.set('b', `target ${det[0] ? 'detected' : 'buried'} at ${fmt(db(T[0].P))} dB${T.length > 1 ? ` · ${det.slice(1).filter(Boolean).length} of ${T.length - 1} false targets detected as real` : ''}`, det[0] ? 'good' : 'bad');
      hud.set('c', p.mode === 'noise' ? 'noise is not coherent: integration lifts the echo out of it' : 'the copies are coherent: they gain exactly as much as the echo and look like targets');
    }

    // ------------------------------------------------------------ adaptive sidelobe canceller
    function eccm() {
      const p = { N: state.N, taper: state.taper, thj: state.thj, jnr: state.jnr, snr: 0, cancel: state.cancel, err: state.err }, { pat, pol, sc } = V.eccm;
      const th = grid(-90, 90, 721), g = pattern(p, th), g0 = pattern({ ...p, cancel: false }, th), clip = (v) => Math.max(-70, v);
      pat.range([-90, 90], [-70, 5]); pat.titles('angle (°)', `array gain (dB): quiescent dashed, ${p.cancel ? 'adapted' : 'canceller off'} solid`);
      pat.line('q', th, g0.map(clip), { color: '--c-ref', width: 1.2, dashed: true, max: 2000 }); pat.line('a', th, g.map(clip), { color: '--c-B', width: 2, max: 2000 });
      pat.line('j', [p.thj, p.thj], [-70, 5], { color: '--c-north', width: 1.6 }); put('jammer', pat.mx(p.thj) + 0.32, pat.my(-8), { color: '--c-north', bold: true });
      pat.line('t', [0, 0], [-70, 5], { color: '--c-v', width: 1.2, dashed: true }); put('target', pat.mx(0), pat.my(-64), { color: '--c-v' });
      // polar view: radius = gain from −50 to 0 dB
      pol.range([-1.15, 1.15], [-0.15, 1.15]); pol.titles('', 'the beam seen from above');
      const rr = (v) => Math.max(0, (v + 50) / 50), P2 = (arr) => [th.map((a, i) => rr(arr[i]) * Math.sin(a * Math.PI / 180)), th.map((a, i) => rr(arr[i]) * Math.cos(a * Math.PI / 180))];
      const [qx, qy] = P2(g0), [ax, ay] = P2(g); pol.line('q', qx, qy, { color: '--c-ref', width: 1, dashed: true, max: 2000 }); pol.line('a', ax, ay, { color: '--c-B', width: 1.8, max: 2000 });
      const s = Math.sin(p.thj * Math.PI / 180), c = Math.cos(p.thj * Math.PI / 180); pol.line('j', [0, 1.1 * s], [0, 1.1 * c], { color: '--c-north', width: 2 }); pol.line('t', [0, 0], [0, 1.1], { color: '--c-v', width: 1.4, dashed: true });
      const o = canceller(p), q = o.q, nb = 400, seed = 77;
      const scope = (J, Nn, S) => { const b = { S, J, N: Nn }; return aScope(b, 60 * km, 100 * km, nb, seed); };
      const before = scope(q.J, q.N, q.S * lin(10)), after = scope(o.J, o.N, o.S * lin(10)), off = db(o.N / q.N), off0 = 0;   // both re the quiescent noise
      sc.range([0, 100], [-5, Math.max(30, db(q.J / q.N) + 15)]); sc.titles('range (km)', 'A-scope: before (grey) and after (blue) the canceller, dB re the quiescent noise');
      sc.line('b', grid(0, 100, nb), before.dB.map((v) => v + off0), { color: '--c-ref', width: 1 }); sc.line('a', grid(0, 100, nb), after.dB.map((v) => v + off), { color: '--c-B', width: 1.3 });
      const ths = grid(-70, 70, 141), cs = ths.map((x) => canceller({ ...p, cancel: true, thj: x }).cancel);
      plots.aux.draw({ xlim: [-70, 70], cursor: p.thj, xlabel: 'jammer direction (°)', series: [{ x: ths, y: cs, color: '--c-B', label: 'jamming removed by the canceller (dB)' }, { x: ths, y: ths.map((x) => db(canceller({ ...p, cancel: true, thj: x }).S / canceller({ ...p, cancel: true, thj: x }).q.S)), color: '--c-v', label: 'target gain lost (dB)' }] });
      hud.set('a', `jammer at ${p.thj}°, J/N ${p.jnr} dB per element · quiescent gain toward it ${fmt(pattern({ ...p, cancel: false }, [p.thj])[0])} dB`);
      hud.set('b', p.cancel ? `canceller: −${fmt(o.cancel)} dB of jamming; target gain ${fmt(db(o.S / q.S))} dB` : 'canceller off: the jammer comes in through the sidelobe');
      hud.set('c', `S/(J+N) out: ${fmt(db(o.sinr))} dB (canceller off: ${fmt(db(o.qsinr))} dB)${Math.abs(p.thj) < 6 ? ' · a main-lobe jammer cannot be nulled without nulling the target' : ''}`, db(o.sinr) > 0 ? 'good' : 'bad');
    }

    function draw() {
      const c = state.case, t = Math.min(time.t, DUR[c] || 0);
      used = 0; for (const k of all) { k.clear(); k.show(false); }
      const show = (g) => { for (const k of Object.values(g)) k.show(true); };
      if (c === 'burn') { show(V.burn); burn(t); } else if (c === 'noise') { show(V.noise); noise(t); } else if (c === 'rgpo' || c === 'vgpo') { show(V.gate); gate(t, c === 'rgpo' ? 'range' : 'velocity'); }
      else if (c === 'false') { show(V.false); falseT(); } else { show(V.eccm); eccm(); }
      for (let i = used; i < pool.length; i++) pool[i].visible = false;
    }
    return {
      changed() { ctx.setClock(DUR[state.case] || 0); draw(); },
      update() { draw(); },
      theme() { for (const k of all) k.theme(); draw(); },
    };
  },
};
export default LAB;
