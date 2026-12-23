// A radar wave and its echo drawn by the GPU as soft, glowing crests on the plane z = 0, exact at every
// pixel and every instant (no pooled arcs, no pops). The transmitter leaves the point `from`; the reflector
// moves on a straight line, so the echo at a point is found by solving for the moment it bounced
// (retarded time) and carries the squeeze or the stretch of the motion by itself.
// The sent wave fills the left side of the line of sight, the echo the right side, so both can be compared.
// Pure functions first (tested), then the mesh.
import * as THREE from 'three';
import { cssVar } from '../ui/theme.js';

// when the echo now at (x, y) left the reflector, which is at P now and moves at V (wave speed C): seconds ago
export function sinceBounce([x, y], P, V, C) {
  const dx = x - P[0], dy = y - P[1], a = C * C - V[0] ** 2 - V[1] ** 2, b = dx * V[0] + dy * V[1];
  return (b + Math.sqrt(b * b + a * (dx * dx + dy * dy))) / a;
}
// the time at which the echo now (t) at (x, y) was sent from the transmitter at the origin
export function sentAt(p, t, P, V, C) { const s = sinceBounce(p, P, V, C); return t - s - Math.hypot(P[0] - V[0] * s, P[1] - V[1] * s) / C; }

const vertex = 'varying vec2 q; void main() { vec4 w = modelMatrix * vec4(position, 1.0); q = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }';
const fragment = `
varying vec2 q; uniform vec2 O, P, V; uniform float t, C, T, burst, W, fade, uTx, uRx, lane; uniform vec3 tx, rx;
// brightness of a crest at the phase x (whole numbers are crests): a sharp line in a soft glow; for pulses,
// a packet as long as burst at the start of every period
float crest(float x) {
  float s = C * T;
  if (burst > 0.0) { float d = fract(x) * s; return smoothstep(0.0, 0.06, d) * (1.0 - smoothstep(burst - 0.1, burst, d)) * (0.35 + 0.65 * pow(0.5 + 0.5 * cos(17.0 * d), 2.0)); }
  float d = abs(fract(x + 0.5) - 0.5) * s; return 0.85 * exp(-pow(d / (0.055 * s), 2.0)) + 0.3 * exp(-pow(d / (0.2 * s), 2.0));
}
// across the line of sight: a beam that opens, then keeps its width, with feathered edges
float band(float along, float side) { float w = min(W, 0.45 * along); return along <= 0.0 ? 0.0 : smoothstep(0.02, 0.1, side) * (1.0 - smoothstep(0.55 * w, w, side)); }
void main() {
  vec2 r = q - O, L = P - O; float R = length(L); vec2 u = L / R, n = vec2(-u.y, u.x);
  float a = 0.0, b = 0.0, along = dot(r, u), side = dot(r, n), d = length(r);
  a = uTx * crest((t - d / C) / T) * band(along, side) * (along > R ? 0.3 * exp(-0.9 * (along - R)) : 1.0) * smoothstep(0.25, 0.6, d);
  vec2 e = q - P; float A = C * C - dot(V, V), B = dot(e, V), s = (B + sqrt(B * B + A * dot(e, e))) / A;
  float te = t - s - length(P - V * s - O) / C;
  b = uRx * crest(te / T) * band(R - along, -side - lane) * smoothstep(0.1, 0.5, along) * smoothstep(0.35, 0.8, R - along);
  float m = clamp(a + b, 0.0, 1.0) * fade; if (m < 0.004) discard;
  gl_FragColor = vec4((tx * a + rx * b) / max(a + b, 1e-4), m);
  #include <colorspace_fragment>
}`;

export function createWaveField(parent, { from = [0, 0], size = [14, 6], center = [0, 0], width = 1.5, colors = ['--c-I', '--c-B'] } = {}) {
  const v2 = () => new THREE.Vector2(), U = { O: { value: v2().set(...from) }, P: { value: v2() }, V: { value: v2() }, t: { value: 0 }, C: { value: 1 }, T: { value: 1 }, burst: { value: 0 }, W: { value: width }, fade: { value: 1 }, lane: { value: 0 }, uTx: { value: 1 }, uRx: { value: 1 }, tx: { value: new THREE.Color() }, rx: { value: new THREE.Color() } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.ShaderMaterial({ uniforms: U, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  mesh.position.set(...center, 0); mesh.userData.noFit = true; mesh.renderOrder = 2; parent.add(mesh);
  const api = {
    object: mesh,
    // t; target position (from the transmitter) and velocity now, world units; wave speed C, period T; burst: length of a pulse (0: steady wave); echo, sent: 0–1; lane: echo drawn this far to the side; at: another place for the transmitter
    set({ t, P, V = [0, 0], C, T, burst = 0, fade = 1, echo = 1, sent = 1, lane = 0, at = from }) { U.t.value = t; U.O.value.set(...at); U.P.value.set(at[0] + P[0], at[1] + P[1]); U.V.value.set(...V); U.C.value = C; U.T.value = T; U.burst.value = burst; U.fade.value = fade; U.uRx.value = echo; U.uTx.value = sent; U.lane.value = lane; mesh.visible = true; },
    theme() { U.tx.value.set(cssVar(colors[0])); U.rx.value.set(cssVar(colors[1])); },
  };
  api.theme(); return api;
}
