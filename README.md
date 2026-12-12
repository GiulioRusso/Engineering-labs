<p align="center">
  <img src="docs/logo.png" width="96" alt="Engineering Labs logo">
</p>

<h1 align="center">Engineering Labs</h1>

**Interactive tutorials for engineering subjects.** Every topic is a visual experiment: drag magnets, step through C++ code, or tune filters—with deep explanations one click away.

<p align="center">
  <img src="web/media/induction.png" width="85%" alt="Interactive Induction Lab">
</p>

**▶ Try it online: [giuliorusso.github.io/Engineering-labs](https://giuliorusso.github.io/Engineering-labs/)**

**Author:** Giulio Russo · [GitHub](https://github.com/GiulioRusso) · [LinkedIn](https://www.linkedin.com/in/russogiulio)

## 🚀 Quick Start

```bash
git clone https://github.com/GiulioRusso/Engineering-labs.git
cd Engineering-labs
```

Open **`index.html`** in any browser. Catalogue self-contained, runs offline.

## 📚 Subjects

| Subject | Entry | Key Topics |
|---|---|---|
| **Maths** | [`web/maths.html`](web/maths.html) | Calculus, Linear Algebra, Differential Equations, Complex Analysis |
| **Probability & Stats** | [`web/probability.html`](web/probability.html) | Events, Counting, Bayes, Distributions, Normal Curve and z-Scores, Joint Distributions, CLT, Descriptive Statistics, Least Squares, Sampling, Confidence Intervals, Bootstrap, MLE, t/χ²/ANOVA/Rank Tests, Regression, Bayesian Updating, Markov Chains, Monte Carlo |
| **Physics** | [`web/physics.html`](web/physics.html) | Mechanics, Oscillations and Waves, Heat, Electromagnetism (all four Maxwell equations), Optics |
| **Modern Physics** | [`web/modern-physics.html`](web/modern-physics.html) | Special Relativity, Photoelectric Effect, Compton Scattering, Matter Waves, Uncertainty, Particle in a Box, Tunnelling, Hydrogen Spectrum, Binding Energy, Decay |
| **Flight and Space** | [`web/flight-and-space.html`](web/flight-and-space.html) | Lift and Drag, Standard Atmosphere, Gliding, Breguet Range, Airfoils (Joukowski), Drag Polar, Take-off and Landing, Static Stability, Kepler's Laws, Newton's Cannon, Hohmann vs Bi-elliptic, Plane Changes, Rendezvous (Clohessy–Wiltshire), Patched Conics, Gravity Assist, Rocket Equation, Staging, Gravity Turn, Re-entry |
| **Robotics** | [`web/robotics.html`](web/robotics.html) | Rotations and Quaternions, DH and the Kinova Jaco2, Jacobian, CLIK, Redundancy, Trajectories, Dynamics, Computed Torque, Impedance Control |
| **Circuits** | [`web/circuits.html`](web/circuits.html) | RLC, Phasors, Impedance, AC Power, Filter Design |
| **Analog Electronics** | [`web/analog-electronics.html`](web/analog-electronics.html) | BJTs, MOSFETs, Op-Amps, Feedback, CMOS |
| **Digital Electronics** | [`web/digital-electronics.html`](web/digital-electronics.html) | Logic Gates, FSMs, Counters, Timing Analysis |
| **Coding** | [`web/coding.html`](web/coding.html) | Basics (sequence, types, selection, loops, arrays, strings, maps, functions, recursion, classes), then the algorithm patterns: Big-O, hashing, two pointers, sliding window, prefix sums, Kadane, binary search, cyclic sort, bits, matrix, linked lists, stacks and queues, backtracking, divide and conquer, trees, BST, trie, heaps, intervals, greedy, graphs (flood fill, BFS, topological order, union–find, Dijkstra), dynamic programming, math — each program in Python, C++, JavaScript and Java, with its data drawn large |
| **Agents with LangChain** | [`web/langchain-agents.html`](web/langchain-agents.html) | Messages, Prompt chains, Runnables, Structured output, Tools, the Tool loop, create_agent, Streaming, Tool errors, Typed answers, Runtime context, Threads, Trimming, Long-term store, RAG, Agentic RAG, LangGraph state/routing/agent graph, Human in the loop, Map-reduce, Supervisor, Plan-and-execute, Reflection, Middleware, Cost, Evaluation — real Python stepped like a debugger |
| **Computer Science** | [`web/computer-science.html`](web/computer-science.html) | Algorithms, Data Structures, CPU Scheduling (Real C++) |
| **Design Patterns** | [`web/design-patterns.html`](web/design-patterns.html) | Creational, Structural and Behavioural Patterns as Running C++ with Object Diagrams |
| **Signal Theory** | [`web/signal-theory.html`](web/signal-theory.html) | Fourier, Sampling, LTI Systems, Modulation, IQ |
| **Control Systems** | [`web/control-systems.html`](web/control-systems.html) | PID, Root Locus, Bode/Nyquist, Stability, State Space, Pole Placement, Observers and Kalman, the z-Plane, Digital Control |
| **Electronic Warfare** | [`web/electronic-warfare.html`](web/electronic-warfare.html) | System architectures (pulsed, coherent, AESA, ESM, DRFM), IQ receiver schema, Pulse anatomy (which block shapes the edges, plateau, phase and IQ: cause-and-effect map with rules of thumb), Electronic attack (burn-through, spot/barrage/swept noise and agility, RGPO, VGPO, DRFM false targets, sidelobe canceller), Emitter fingerprinting (SEI: Tx, channel and Rx effects, workbench), Pulse Compression, Radar Eq, Doppler |
| **Machine Learning** | [`web/machine-learning.html`](web/machine-learning.html) | k-NN, Trees, Clustering, Linear and Logistic Regression, SVMs, Ensembles, ROC |
| **Deep Learning** | [`web/deep-learning.html`](web/deep-learning.html) | Neurons, Network Playground, Layers, Backprop, Initialisation, MNIST MLP and CNN |
| **Numerical Methods** | [`web/numerical-methods.html`](web/numerical-methods.html) | Round-off, Root Finding, Gaussian Elimination and LU, Iterative Solvers, Conditioning, Golden Section, Gradient Descent and Newton, ODE Solvers, Interpolation, Quadrature |
| **Information Theory** | [`web/information-theory.html`](web/information-theory.html) | Entropy, Typical Sequences, Huffman Coding, Mutual Information, Channel Capacity, Hamming Codes, CRC, Convolutional Codes and Viterbi |
| **Structural Mechanics** | [`web/structural-mechanics.html`](web/structural-mechanics.html) | Tensile Test, Mohr's Circle, Stress Concentration and Fatigue, Beams, Indeterminate Beams, Torsion, Trusses, Buckling |

Full list: [`docs/TOPICS.md`](docs/TOPICS.md).

## ⚙️ How it Works

- **Interactive Cases:** Switch between guided examples and a "Free" mode for full control.
- **Contextual Help:** Click **?** for formulas, plain-language theory, and common pitfalls.
- **Precision:** Every axis is labeled with units. Play-bars appear only for time-evolving systems.
- **Shareable:** The URL reflects the exact state of the lab.

## 🛠 Development

Built pages are committed. To rebuild:

```bash
npm install
npm test          # Model verification
npm run build     # Source → web/
npm run smoke     # Headless validation of all cases
```

For C++ traces (CS/Digital/Design patterns), edit `tracer/`, run local `./build.sh`, then `npm run build`.

Guide: [`docs/GUIDE.md`](docs/GUIDE.md).

## 📂 Structure

```
index.html    Catalogue entry point
web/          Built pages & media
src/          Source (Models, Labs, Explanations)
tracer/       C++ trace recording & rendering
tools/        Testing & build utilities
docs/         Technical guide & topic registry
```
