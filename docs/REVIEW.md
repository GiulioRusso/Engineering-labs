# Visual overhaul: review and plan

Working file for the branch `viz-overhaul`. It is deleted when the work is finished.

## Status

| Work | State |
|---|---|
| Pilot: `electronic-warfare/velocity-mode` | approved |
| Review of every subject (this file) | approved |
| 1 Electronic warfare | done, except the scenes of group 8 (`jamming`, `noise-jamming`, `rgpo`, `sidelobe-canceller`): regrouped, drawing not reworked |
| 2 Signal theory | done |
| 3 Control systems | done |
| 4 Maths | done |
| 5 Modern physics | done |
| 6 Structural mechanics | done |
| 7 Flight and space | done |
| 8 NLP | done |
| 9 Physics | done |
| 9 Circuits | done (shared kit: `src/lib/viz/circuit.js`) |
| 9 Analog electronics | done |
| 9 Information theory | done |
| 9 Machine learning | done |
| 9 Deep learning | done |
| 9 Numerical methods | done |
| 9 Probability | done |
| 9 Robotics | done |
| 9 the others | next: design patterns, digital electronics, maths groups 1–3, then the 2-D check of EW |

To continue in a new session: read this file and `docs/GUIDE.md`, take the first subject that is not done, finish it with the checks below, then update the table.

Checks per subject: `npm test`, `npm run build`, `npm run smoke`, `npm run capture <subject>`, then look at every reworked case at several moments, in the dark and light themes.

## How every scene is built

Decided by the owner after the first pilot: **no guided steps, no "next", no story**.

- **One continuous animation per case.** It is already running when the case opens, it loops, and the controls work at any moment. The student changes a slider and sees the scene change; nothing waits for a click.
- **Graphs stay 2D.** Where the idea is a graph (a signal against time, a map of poles, a response), the scene is seen straight on with the kit's `flat` view (`map` from above): no perspective, no turning. 3D only for things that are spatial.
- **The case explains itself in one sentence** above the scene; the rest is in `?`.
- **Quality of the drawing** is part of the work, in both themes:
  - solid, lit objects that can be recognised (a jet, a dish, a beam, a flask) instead of dots and outlines, with a ground and shadows where height matters
  - waves and fields as smooth shaded surfaces, exact at every instant, instead of a few arcs that pop in and out
  - movements that ease (an aircraft banks into its turn) and loops without a visible jump
  - charts that run on the same clock as the scene, in the same colours
  - labels never on top of each other or of the object, also in a small window

## How to read the lists

- **Scene**: the topic opens on charts and gets a new main view. The line says what the student will see.
- **Tidy**: the scene is already right, but there is too much around it. Same scene, plus the idea in one sentence, at most two charts at first, one or two numbers, the other controls folded, and the drawing brought to the quality above. No new model.
- **Leave**: passes as it is. After the maths the owner asked for the new style on every topic and subject, so these get it too, without changing what they teach.

Judged on screenshots of every case of the 16 lab subjects, and of the first example of every topic of the 5 code-tracing subjects.

## Shared pieces, already built with the pilot

- `src/lib/viz/wavefield.js`: a wave and its echo from a moving target as glowing crests, steady or pulsed, computed by the GPU. For range, speed, angle, waveforms and jamming.
- `src/lib/viz/models.js`: lit jet, radar, trees and houses, ground with shadows. For electronic warfare and flight.
- `idea` on a case or example: the sentence always visible above the scene.
- `plots` on a case: which charts it opens with, or none.
- `src/lib/ui/moved.js`: `moved` in `catalog.json` now leads to a topic, case and example, also inside the same subject. `npm run smoke` opens every old link and checks where it lands.

---

## 1. Electronic warfare: proposed map

49 topics in 12 groups become 32 topics in 9 groups. Every old link redirects to the new topic and case.

| New group | New topic (id) | Cases, simplest first |
|---|---|---|
| **1 · Finding a target** | Measuring range (`pulse-echo`) | `echo` · `train` · `folded` · `raid` |
| | The radar equation (`radar-equation`) | `budget` |
| | Detection in noise (`detection`) | `detect` |
| | Scanning the sky (`scan-modes`) | `circular` · `sector` · `raster` · `raid` |
| **2 · Speed** | Measuring speed (`velocity-mode`) | `measure` · `clutter` · `folding` · `blind` · `raid` |
| | Moving-target indication (`mti`) | `cancel` |
| | Range and speed together (`rd-map`) | `build` · `rdmap` |
| | The PRF dilemma (`ambiguity`) | `ambiguity` |
| **3 · Direction** | Measuring angle (`angle-modes`) | `lobing` · `sequential` · `monopulse` · `raid` |
| **4 · Waveforms** | Pulse length and resolution (`plain-pulse`) | `resolution` · `plain` · `formation` |
| | The chirp (`chirp`) | `chirp` · `refuel` |
| | Phase codes (`phase-codes`) | `barker` · `masking` |
| **5 · Antennas** | Beamforming (`beamforming`) | `array` |
| | Pointing a beam (`pointing`) | `pointing` |
| | Maxwell on a grid (`fdtd`) | `fdtd` |
| **6 · Radar in the air** | Airborne engagement (`engagement`) | `engage` |
| | Ground clutter (`ground-clutter`) | `clutter` |
| **7 · Inside the radar** | Pulsed radar (`pulsed-radar-arch`) | `pulsed` |
| | Receiver architectures (`receivers`) | `superhet` · `digitalif` · `homodyne` |
| | IQ demodulation (`iq-receiver`) | `iqdemod` |
| | Coherent radar (`coherent-radar-arch`) | `coherent` |
| | AESA (`aesa-arch`) | `aesa` |
| **8 · Electronic attack** | Hearing a radar: ESM (`esm-arch`) | `esm` |
| | Burn-through (`jamming`) | `burn` |
| | Noise jamming (`noise-jamming`) | `noise` |
| | Deception jamming (`rgpo`) | `rgpo` · `vgpo` · `false` · `drfm` |
| | Sidelobe canceller (`sidelobe-canceller`) | `eccm` |
| **9 · Advanced: emitter fingerprinting** | Same type, different radar (`sei-intro`) | `intro` · `map` |
| | Marks of the transmitter (`tx-fingerprint`) | `modulator` · `oscillator` · `amplifier` · `txfilter` |
| | Marks of the receiver (`rx-effects`) | `lo` · `rxbw` · `iqimb` · `adc` |
| | Channel and drift (`channel-drift`) | `channel` · `drift` |
| | Fingerprint workbench (`fingerprint-workbench`) | `workbench` |

`velocity-mode` has five cases, one more than the guideline: the brief asks for one difficulty per case and the full raid last.

### Old topic → new topic and case

Topics that keep their id and case are marked "same".

| Old topic | New place | Work | What the student will see |
|---|---|---|---|
| `pulse-echo` | same, `echo` | scene | A pulse runs to the aircraft and back, over and over, beside a stopwatch: 200 µs is 30 km. Moving the aircraft changes both |
| `range-resolution` | `plain-pulse` / `resolution` | tidy | Two aircraft, one pulse: their echoes overlap until the pulse gets shorter than their gap |
| `pulse-train` | `pulse-echo` / `train` | tidy | Pulse after pulse the echo moves, and the trace draws the approach |
| `pulses-in-flight` | `pulse-echo` / `folded` | tidy | A second pulse leaves before the first is back, and the radar times the wrong one |
| `radar-equation` | same | scene | Power spreads over a growing sphere, the target catches a little, the rest spreads again: twice as far, one sixteenth |
| `detection` | same | scene | Range cells flicker with noise; the student moves the threshold and counts false alarms and misses |
| `ppi` | `scan-modes` / `circular` | merge | The turning beam and, beside it, the round screen it paints |
| `plain-pulse` | same, `plain` and `formation` | scene | The echo slides over a copy of the pulse, and the overlap area draws the peak |
| `chirp` | same | scene | A long pulse coloured by frequency goes through the filter and comes out short and tall |
| `phase-codes` | same | scene | A row of + and − chips slides over its copy: thirteen agree at once, at most one elsewhere |
| `doppler-effect` | `velocity-mode` / `measure`, example "Waves all round" | merge | The circles around a moving source, crowded ahead and stretched behind |
| `pulse-doppler` | `rd-map` / `build` | scene | Each pulse fills one row; reading down a column shows the beat, and that column becomes a speed |
| `rd-map` | same | tidy | The map beside the sky it describes, each spot tied to its aircraft |
| `ambiguity` | same | scene | One aircraft and one PRF slider: more pulses make its range fold, fewer make its speed fold |
| `mti` | same, `cancel` | scene | Two successive echoes are subtracted: hills cancel, the aircraft stays |
| `mti`, example "blind speed" | `velocity-mode` / `blind` | merge | Same idea shown once |
| `scan-modes` | same, 3 cases + `raid` | scene | One beam and one aircraft first; the old 3D scenes become examples of `raid` |
| `ranging-mode` | `pulse-echo` / `raid` | tidy | The old 3D scene, last, with one readout |
| `velocity-mode` | same | **done (pilot)** | One radar, one aircraft: 10 kHz of beat is 150 m/s |
| `angle-modes` | same, `sequential` · `monopulse` · `raid` | scene | Two beams side by side: equal echoes mean "straight ahead". Conical scan is an example of `sequential`, the old 3D scenes of `raid` |
| `beamforming` | same | tidy | Waves from the elements add up in one direction |
| `fdtd` | same | tidy | A wave spreads, meets a wall, passes through a slit |
| `pointing` | same | tidy | The beam drifts off the receiver and the link drops |
| `lobing` | `angle-modes` / `lobing` | merge | Why one beam cannot tell left from right, and two can |
| `search` | `scan-modes` / `raster` | merge | The beam climbs bar by bar, and an aircraft between two bars is missed |
| `engagement` | same | tidy | Two aircraft and a turning beam; the warning receiver blinks when hit |
| `ground-clutter` | same | tidy | The beam's footprint on the ground, coloured by speed |
| `pulsed-radar-arch` | same | tidy | The signal walks block by block |
| `coherent-radar-arch` | same | tidy | As above, with one clock feeding everything |
| `aesa-arch` | same | tidy | Many small modules, each with its own delay |
| `esm-arch` | same | tidy | Pulses of two radars are mixed, then sorted |
| `drfm-arch` | `rgpo` / `drfm` | merge | How the false echo is made: record, delay, send back |
| `receivers` | same | tidy | The pulse moves down in frequency stage by stage |
| `iq-receiver` | same | tidy | One echo split in two, giving a turning arrow |
| `pulse-edges` | `tx-fingerprint` / `modulator`, examples | merge | A slow switch rounds the corners of the pulse |
| `pulse-plateau` | `tx-fingerprint` / `modulator` (droop, ripple) and `amplifier`, examples | merge | The storage capacitor empties and the top sags |
| `pulse-phase` | `tx-fingerprint` / `oscillator` and `amplifier`, examples | merge | The arrow should stand still; a drifting oscillator turns it |
| `pulse-iq` | `rx-effects` / `iqimb`, examples | merge | A circle becomes an ellipse when I and Q are not equal |
| `cause-effect` | `sei-intro` / `map` | merge | Click a part of the chain: the mark it leaves on the pulse lights up |
| `jamming` | same | scene | The jammer hides the aircraft until it comes close enough: the burn-through ring |
| `noise-jamming` | same | scene | The jammer fills the radar screen with noise; spread over more band, it gets thinner |
| `rgpo` | same | scene | A false echo sits on the real one, grows, walks away; the gate follows it and is left with nothing |
| `vgpo` | `rgpo` / `vgpo` | scene | The same theft, on the speed axis |
| `false-targets` | `rgpo` / `false` | scene | One aircraft, a screen full of them |
| `sidelobe-canceller` | same | scene | A jammer enters from the side; a small second antenna hears it, and subtracting it clears the screen |
| `sei-intro` | same, `intro` | scene | Two radars of the same type send "equal" pulses; overlaid, they differ |
| `tx-fingerprint` | same | tidy | One part of the chain at a time and the mark it leaves |
| `rx-effects` | same | tidy | The receiver leaves marks too, and they must not be blamed on the radar |
| `channel-drift` | same | tidy | Path and temperature move the marks |
| `fingerprint-workbench` | same | tidy | The student matches an unknown pulse to a radar |

---

## 2. Signal theory

New group **1 · Signals**, in time only, not tied to radar:

| Topic | Cases | What the student will see |
|---|---|---|
| Basic signals (`pulses`) | sinusoid · step and ramp · rectangle and triangle · exponential, Gaussian and sinc | Each signal beside something that makes it: a turning wheel, a switch, a tap filling a glass, a cooling cup |
| The Dirac delta (new id `dirac`) | `squeeze` · `pick` | A rectangle gets narrower and taller with area 1; then it slides along a signal and picks out one value |
| Operations on signals (new id `operations`) | shift · scale · flip · sum | The student drags the signal; the old one stays as a shadow |

`dirac` and `operations` are the only new topics here; both are listed in the brief.

**Moved:** the spectra of the five pulses go to `fourier-transform`; `time-bandwidth` goes to group 2, after `fourier-transform`; `chirp-signal` goes to group 7, after the spectrum is known.

**Scene**
- `fourier-transform`: the signal is wound around a circle, and its centre of mass draws the spectrum
- `gibbs`: more circles make a square wave, and the corner still overshoots by 9 %
- `leakage`: the record is repeated end to end, and the bad join is what leaks
- `dft-correlation`: a test wave slides under the signal, and agreement fills a bar
- `dft-vs-transform`: samples of the signal give samples of its spectrum
- `sampling`: a lamp flashes on a moving point, and the student redraws the path from the flashes
- `replicas`: copies of the spectrum approach as the flashes slow down, until they touch
- `convolution-theorem`: a photo-like signal blurred in time beside the same blur as a product
- `lti-properties`, `impulse-response`: a mass on a spring is tapped; many taps add up to any push
- `lti-poles`: the same mass, whose friction and spring move the two poles
- `frequency-response`: the mass is shaken slowly, then fast, and draws its own Bode plot
- `filtering`, `fir-design`: a noisy trace goes in, a clean one comes out, and the weights slide over it
- `fft-bins`, `resampling`, `iq-phase`, `crlb`, `plateaus`: from four or five charts to the signal and one chart each
- `why-carrier`: the antenna needed for a voice (100 km) beside the one for a carrier (centimetres)
- `am`, `fm`, `am-fm-pm`: the message moves a slider on the transmitter, and the wave changes as it leaves
- `psk`, `qam`: the arrow jumps between positions, noise shakes it, and a wrong cell is a wrong bit
- `ber`, `shannon`: the same cloud of points beside the curve that counts its errors
- `eye-diagram`: the stream is folded on itself, trace over trace, until the eye appears
- `iq-demodulation`, `residual-df`: the arrow seen from a platform turning at the wrong speed
- `link-budget`: two masts, the power spreading between them, and the ray from the ground
- `dipole-impedance`: the standing wave on the wire beside its impedance at the feed

**Tidy**: `fourier-series`, `aliasing` (wheel first), `convolution`, `dft-winding`, `fft`, `yagi-patch`, `vivaldi` (six cases become four), `dipole-current`, `dipole-pattern`, `near-far-field`, `array-steering`, `array-lobes`, `array-weights`, `polarization`, `jones-stokes`, `transmission-lines`, `waveguides`, `optical-guide`.

## 3. Control systems

- `lead-lag` → Corrective networks, four cases, each with its RC circuit, zero and pole: `lead`, `lag`, `leadlag`, `design`. In `design` the loop with a poor margin and the corrected one run side by side: the student chooses the network and drags zero and pole, and Bode plot, margins and response change at once. A cart that must stop at a mark visibly overshoots before and settles after.

**Scene**
- `time-response`: a tank filling (first order) and a car on its suspension (second order), each drawing its curve
- `poles`: the suspension bounces, creeps or runs away as the poles move
- `steady-state-error`: a car on a hill holds a speed a little too low, until the integral action
- `root-locus`: turning up the gain moves the poles and the cart starts to swing
- `bode`: the shaken mass beside the curve, with a dot at the present frequency
- `nyquist`: the signal goes round the loop and comes back larger or smaller than it left
- `state-space`, `pole-placement`: the cart and pendulum beside its state as a moving point
- `observers`: the real cart and its ghost, which catches up with it
- `z-plane`: a sampled spiral, seen once per tick
- `digital-controller`: the cart steered by commands that change only at each tick

**Leave**: `pid`.

## 4. Maths

Groups 1–3 are left alone.

**Scene**
- `limits`: walking towards a hole in the road from both sides; the student narrows the band and the window follows
- `calculus`: the slope as a car's speedometer, the area as the distance it covers
- `curve-sketching`: a ball rolls along the curve; tops, valleys and bends are where it stops or the curve turns
- `newton`: slide down the tangent to the ground, stand up, repeat
- `integral-applications`: thin strips fill the area; slices stack up into a vase
- `sequences`: half a square, then a quarter, then an eighth, filling it without spilling; the harmonic tower that never stops growing
- `differential-equations`: a leaf carried by the field of slopes; a cooling cup and a population beside it
- `least-squares`: springs pull the line until they balance
- `lagrange`: walking along a fence on a hill; at the highest point the fence runs level with the contour
- `line-integrals`: a boat crossing a current, with the work adding up along the path

**Tidy**: `vectors`, `matrices` (six cases become four, sliders folded), `linear-systems`, `determinant`, `eigenvectors`, `surfaces`, `vector-calculus`, `double-integrals`.

## 5. Modern physics

**Scene**
- `time-dilation`: two light clocks side by side, one moving, ticking together and then not
- `spacetime`: the train and the lightning strikes above the diagram that records them
- `photoelectric`: light falls on a metal plate; red never frees an electron, blue does at once
- `compton`: an X-ray photon hits an electron, both fly off, and the photon comes out redder
- `matter-waves`: electrons land one by one, and the stripes appear
- `uncertainty`: squeeze the packet in space and its speeds spread out
- `particle-in-a-box`: the wave between two walls, and only whole half-waves fit
- `tunnelling`: a wave packet meets a barrier; most bounces, a little comes out behind
- `atomic-spectra`: an electron drops a level, a photon leaves, and one line lights up on the spectrum
- `binding-energy`: two light nuclei join, a heavy one splits, and each time the missing mass becomes energy

**Tidy**: `radioactive-decay`.

## 6. Structural mechanics

**Scene**, all with the load dragged by the student and the stress as colour on the body
- `tensile-test`: the specimen stretches, necks and breaks in step with the curve
- `mohr-circle`: a small square turns in the material while a point goes round the circle at twice the angle
- `stress-concentration`: force lines crowd around the hole, which glows at three times the stress
- `simply-supported`, `cantilever`, `propped-cantilever`: the beam bends, red where it is pulled and blue where it is squeezed
- `cross-section`: the same material as a plank, on edge, and as an I-beam, under the same load
- `torsion`: a shaft in 3D twists, and a straight line drawn on it becomes a helix
- `buckling`: a ruler pressed from above stays straight, then suddenly bows

**Tidy**: `trusses`.

## 7. Flight and space

**Scene**
- `standard-atmosphere`: a balloon climbs and swells while the air around it thins
- `drag-polar`: the aircraft with its two drags as arrows, and the speed where they are equal
- `gliding`: engine off, height traded for distance: 1 km down, 15 km along
- `takeoff-landing`: the runway, the aircraft and the mark where it lifts off
- `range-endurance`: two aircraft with equal fuel, one flying farther and one staying up longer
- `static-stability`: a gust lifts the nose; it comes back, or it does not
- `kepler-third`: planets on their orbits, the outer ones taking longer
- `hohmann-vs-bielliptic`: two ships race to the same orbit, each with its fuel gauge
- `plane-change`: the velocity arrow is turned in 3D; far out it is short and cheap to turn
- `rendezvous`: to catch the station ahead, slow down
- `escape-and-c3`: thrown harder and harder, the stone falls back, stops at infinity, or keeps some speed
- `rocket-equation`: a rocket throws mass backwards and the tank empties
- `staging`: the empty stage drops off and the rocket leaps ahead of its twin without stages
- `gravity-turn`: the rocket tips a little and gravity bends the rest of the path
- `reentry`: the capsule glows; too steep burns, too shallow skips

**Tidy**: `airfoil-lift`, `newtons-cannon`, `gravity-assist`.
**Leave**: `flight`, `stall`, `turns`, `gravity-field`, `orbits`, `kepler-laws`, `ground-tracks`, `orbit-perturbations`, `orbital-transfers`, `lagrange-points`.

## 8. NLP (new subject)

One sentence throughout: **"The cat sat because it was tired"**. The question that drives it: what does "it" refer to? Weights are hand-made, and the page says so.

| Topic | What the student will see |
|---|---|
| Tokenisation | The sentence is cut into pieces, each with a number; a rare word breaks into several |
| Word embeddings | Words as points: cat near dog, far from Tuesday |
| Self-attention | Click "it": lines go to the other words, thickest to "cat". Query, key and value are drawn on the same words, for the one clicked |
| Multi-head attention | Two heads read the same sentence: one links "it" to "cat", the other to its neighbours |
| Positional encoding | Shuffle the words: without positions nothing changes, with them it does |
| The transformer block | The sentence goes through attention, addition, normalisation and a small network, as one continuous flow |
| Generating text | The next word is drawn from bars; temperature flattens them, top-k cuts them |

## 9. All the other subjects

**Physics**
- Scene: `heat-engines` (a piston between a hot and a cold plate, the cycle drawn beside it), `entropy-ts` (merged into `heat-engines`), `diffraction` and `grating` (light through the slit onto a screen), `angular-momentum` (a skater, not two dots)
- Tidy: `newtons-laws`, `work-energy`, `friction-energy`, `momentum`, `rolling`, `coupled-oscillators`, `normal-modes`, `heat-conduction`, `gauss-magnetism`, `ampere-law`, `displacement-current`, `magnetic-field`, `induction`, `ac-induction`, `damping`, `resonance`, `pendulum`
- Leave: the other 22

**Circuits**: the circuit with moving charges is a good scene, but it is small beside three charts.
- Scene: `impedance`, `series-resonance`, `parallel-tank` (the current swings, and the slider finds the frequency where it is largest), `selectivity` and `lc-ladder` (two stations go in, one comes out), `mixer`, `envelope-detector` (the signal drawn on the wires, stage by stage), `matching` (how much of the wave is thrown back)
- Tidy: the others. Leave: `circuit-landscape`

**Analog electronics**: every topic is a schematic beside three charts.
- Scene: `diode-iv` (a valve that opens at 0.7 V, with the charges at the junction), `bjt` and `mosfet` (a small current or a voltage opening a large flow), `rectifiers` (the four diodes taking turns, the capacitor filling the gaps), `common-emitter` (small wave in, large wave upside down out), `virtual-short` (the op-amp as a lever around a fixed point), `cmos-inverter`, `gate-delay` and `cmos-power` (charge poured into and out of the load), `latch` (a ball between two valleys)
- Tidy: the others

**Information theory**
- Scene: `entropy` (guess the symbol with yes/no questions, and count them), `typical-sequences` (coins in rows, almost all with the same share of heads), `mutual-information` (what arrives through a noisy window), `channel-capacity` (balls falling through a channel, some crossing over)
- Tidy: `huffman`, `repetition-code`, `hamming-code`, `crc`, `viterbi`

**Machine learning**
- Scene: `metrics` and `roc-curves` (a thousand people, a threshold the student moves, and who ends up on the wrong side)
- Tidy: the others; `overfitting` goes from five cases to four, with early stopping as an example of regularisation

**Deep learning**
- Scene: `activations` (what each function does to a signal passing through), `loss-functions` (the archer: how much each miss costs), `vanishing-gradients` and `weight-initialization` (a signal fading or exploding from layer to layer), `cnn-stack` (a digit shrinking and multiplying through the layers), `softmax` (raw scores poured into a total of 1)
- Tidy: `neuron-anatomy`, `backpropagation`, `universal-approximation`, `mnist-digits`, `mnist-weights`, `mnist-cnn`, `network-playground`, `depth-width`
- Leave: `logic-gates`, `neuron`, `hidden-layer`, `dense-layer`, `conv-layer`, `pooling`, `optimizers`, `convolution-filters`

**Numerical methods**
- Scene: `round-off` (a ruler with too few marks), `ode-methods` (a planet that spirals away because of the method), `ode-stability` (the same spring, with a step too long), `ode-order` (halving the step beside the shrinking gap)
- Tidy: the others; `bisection`, `secant-method`, `fixed-point`, `gaussian-elimination` and `golden-section` run as continuous loops

**Probability and statistics**
- Scene: `counting` (people at a table, handshakes drawn one by one), `law-large-numbers` (a coin really tossed), `distributions` (what produces each one: arrivals, waiting times, coins), `central-limit` (dice averaged and stacked), `mle` (slide the model under the data until it fits best), `hypothesis-tests` and `p-values-power` (the experiment repeated a hundred times in a world with no effect), `bayesian-update` (belief moving toss by toss), `importance-sampling` (darts aimed where they matter)
- Tidy: the others. Leave: `galton`, `markov-chains`

**Robotics**
- Scene: `trapezoidal-profile` and `polynomial-trajectories` (the arm carries a glass of water; jerk spills it)
- Tidy: `homogeneous-transforms`, `jaco2-arm`, `inverse-kinematics`, `robot-jacobian`, `statics-duality`, `clik`, `redundancy`, `robot-dynamics`, `pd-gravity`, `computed-torque`, `impedance-control`
- Leave: `rotation-matrices`, `composing-rotations`, `euler-angles`, `quaternions`, `planar-arm`, `dh-convention`

**Coding, Computer science, Agents with LangChain**: leave. Code, state and picture move together, with a caption at every step.

**Design patterns**: leave the traces; enlarge the object diagram, whose text is too small to read.

**Digital electronics**: leave the traces; fix the layout where waveforms fall below the screen (`full_adder`, `comparator_1bit`, `parity_tree`, `d_latch`, `ripple_counter`) and where labels overlap (`moore_vs_mealy`, `seq_detector_101`).

## Points to decide

1. The EW map above, in particular `range-resolution` moving into `plain-pulse` and the "Pulse anatomy" group dissolving into the fingerprinting topics.
2. `velocity-mode` with five cases instead of four.
3. The "Tidy" level: enough for topics whose scene already works, or do you want new scenes there too? It now includes better drawing, not only less clutter.

## Limits to watch

`computer-science.html` is at 2936 KB of the 3072 KB allowed.
