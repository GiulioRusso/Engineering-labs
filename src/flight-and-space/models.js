// Solid models for flight and space: aircraft, a globe with its continents, a rocket flame, a satellite, a capsule.
import * as THREE from 'three';
import { cssVar } from '../lib/ui/theme.js';
import { paint, plate, lathe, model } from '../lib/viz/models.js';

// nose along +x, about 2 long at size 1. set(x, y, z, { heading, pitch, bank, size, spin }), angles in radians
export function createAircraft(parent, kind = 'trainer', color = '--c-E') {
  const skin = paint(color), dark = paint('--c-south', { roughness: 0.2, metalness: 0.5 }), mirror = (p) => p.map(([x, y]) => [x, -y]).reverse(); let prop = null, gear = null;
  const both = (add, pts, d, z, x = 0) => { for (const p of [pts, mirror(pts)]) { const m = add(plate(p, d), skin); m.position.set(x, 0, z); } };
  const fin = (add, pts) => add(plate(pts, 0.03).rotateX(Math.PI / 2), skin);
  const api = model(parent, (add, body) => {
    body.rotation.order = 'ZYX';
    const pane = (x, z, sx, sy, sz) => { const c = add(new THREE.SphereGeometry(1, 24, 14), dark); c.scale.set(sx, sy, sz); c.position.set(x, 0, z); };
    if (kind === 'glider') {
      add(lathe([[0.95, 0], [0.85, 0.07], [0.6, 0.12], [0.2, 0.11], [-0.2, 0.045], [-1.05, 0.03]]), skin); both(add, [[0.3, 0], [0.24, 1.7], [0.1, 1.7], [0.02, 0]], 0.03, 0.08); both(add, [[-0.98, 0], [-1.02, 0.34], [-1.12, 0.34], [-1.14, 0]], 0.02, 0.36); fin(add, [[-0.9, 0.02], [-0.98, 0.38], [-1.14, 0.38], [-1.1, 0.02]]); pane(0.55, 0.06, 0.26, 0.09, 0.09);
    } else if (kind === 'airliner') {
      add(lathe([[1.1, 0], [1.05, 0.05], [0.92, 0.1], [0.75, 0.12], [-0.55, 0.12], [-0.85, 0.08], [-1.1, 0.025]]), skin); both(add, [[0.28, 0.08], [-0.3, 1.02], [-0.42, 1.02], [-0.12, 0.08]], 0.03, -0.05); both(add, [[-0.82, 0.03], [-1.04, 0.38], [-1.14, 0.38], [-1.04, 0.03]], 0.02, 0.04); fin(add, [[-0.72, 0.08], [-1.0, 0.46], [-1.16, 0.46], [-1.06, 0.06]]); pane(0.96, 0.05, 0.07, 0.07, 0.035);
      for (const s of [1, -1]) { const e = add(lathe([[0.17, 0.05], [0.14, 0.066], [-0.06, 0.062], [-0.17, 0.035]]), dark); e.position.set(0.14, 0.36 * s, -0.13); }
    } else {
      add(lathe([[0.92, 0.02], [0.88, 0.09], [0.7, 0.14], [0.3, 0.17], [-0.1, 0.16], [-0.6, 0.075], [-1.05, 0.035]]), skin); both(add, [[0.36, 0], [0.34, 1.36], [0.02, 1.36], [-0.04, 0]], 0.045, 0.2); both(add, [[-0.8, 0], [-0.86, 0.46], [-1.08, 0.46], [-1.1, 0]], 0.028, 0.05); fin(add, [[-0.62, 0.05], [-0.92, 0.44], [-1.1, 0.44], [-1.08, 0.02]]); pane(0.3, 0.12, 0.24, 0.13, 0.1);
      for (const s of [1, -1]) { const a = new THREE.Vector3(0.15, 0.12 * s, -0.08), b = new THREE.Vector3(0.17, 0.72 * s, 0.18), m = add(new THREE.CylinderGeometry(0.014, 0.014, a.distanceTo(b), 8), skin); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize()); }
      prop = new THREE.Group(); prop.position.x = 0.95; body.add(prop); for (const r of [0, Math.PI]) { const m = add(new THREE.BoxGeometry(0.02, 0.05, 0.3), dark, prop); m.position.set(0, 0.17 * Math.sin(r), 0.17 * Math.cos(r)); m.rotation.x = -r; } add(lathe([[0.09, 0], [0.03, 0.045], [-0.05, 0.05]], 16), dark, prop);
      gear = new THREE.Group(); body.add(gear); for (const [x, y] of [[0.62, 0], [0.02, 0.24], [0.02, -0.24]]) { const w = add(new THREE.CylinderGeometry(0.065, 0.065, 0.045, 20), dark, gear); w.position.set(x, y, -0.3); const l = add(new THREE.CylinderGeometry(0.014, 0.014, 0.2, 8).rotateX(Math.PI / 2), dark, gear); l.position.set(x, y * 0.8, -0.2); }
    }
  }, [skin, dark]);
  api.wheels = 0.365; // height of the centre above the ground it stands on, at size 1
  api.set = (x, y, z, { heading = 0, pitch = 0, bank = 0, size = 1, spin = 0 } = {}) => { api.group.visible = true; api.group.position.set(x, y, z); api.group.scale.setScalar(size); api.body.rotation.set(bank, -pitch, heading); if (prop) prop.rotation.x = spin; return api; };
  return api;
}

// coastlines as [longitude, latitude], simplified by hand
const LAND = ['-17,15 -16,21 -9,32 -5,36 10,37 11,33 20,31 32,31 35,28 43,12 51,12 48,4 40,-4 40,-15 35,-20 35,-24 28,-33 19,-35 12,-18 13,-6 9,1 9,4 -4,5 -8,4 -13,9',
  '-9,37 -9,43 -1,44 -4,48 2,51 8,54 10,58 5,59 6,62 14,68 25,71 40,67 44,68 60,69 70,73 80,73 100,78 113,74 140,73 160,70 180,69 178,64 163,60 162,56 156,51 155,59 142,59 135,54 141,52 135,43 129,41 129,35 126,35 125,39 118,39 122,37 119,35 122,30 117,23 108,21 109,12 105,9 101,13 104,2 101,3 98,9 98,16 94,16 90,22 86,20 80,15 80,10 77,8 73,17 72,21 67,25 57,26 50,30 48,30 51,25 56,25 59,22 52,16 43,13 35,28 34,31 36,36 27,37 26,40 23,40 23,36 20,40 13,45 18,40 16,38 10,44 3,42 0,39 -5,36',
  '-168,66 -156,71 -128,70 -95,69 -82,68 -94,60 -82,55 -79,52 -78,60 -70,61 -64,59 -56,52 -66,50 -60,46 -70,43 -74,40 -76,35 -81,31 -80,25 -83,30 -90,30 -97,27 -97,21 -90,21 -87,21 -88,16 -83,15 -83,10 -78,9 -85,10 -95,16 -105,20 -113,30 -110,23 -117,33 -124,40 -124,48 -135,58 -150,60 -160,55 -158,58 -165,61',
  '-55,60 -44,60 -22,70 -18,80 -35,83 -60,82 -70,77 -53,70', '-78,8 -72,12 -60,9 -50,1 -35,-6 -39,-17 -48,-27 -58,-36 -65,-42 -68,-52 -72,-53 -74,-45 -71,-30 -70,-18 -81,-5 -78,1',
  '114,-22 115,-34 124,-33 131,-31 138,-35 147,-38 153,-28 146,-19 142,-11 140,-17 136,-12 130,-13 122,-18', '-5,50 1,51 0,53 -3,56 -3,58 -6,57 -3,54 -5,52', '-10,52 -6,52 -6,55 -9,54', '-24,64 -18,63 -14,65 -17,66 -23,66', '131,31 136,34 140,35 142,40 145,44 141,45 140,41 136,36 131,34',
  '44,-25 47,-25 50,-15 44,-17', '173,-35 178,-38 175,-41 173,-39', '172,-41 174,-42 169,-47 167,-45', '95,5 104,-2 106,-6 102,-4', '109,1 117,7 119,1 116,-4 110,-3', '131,-1 141,-3 150,-10 143,-9 138,-8', '105,-6 114,-7 114,-8 106,-7', '120,18 122,17 126,7 122,7', '-85,22 -75,20 -77,19 -84,22', '-120,70 -100,73 -80,73 -65,63 -75,67 -90,70', '-180,-78 -60,-74 -57,-63 -62,-66 -20,-74 40,-69 110,-66 160,-70 180,-78 180,-90 -180,-90'];
// a lit globe of radius 1, the prime meridian towards +x, north up. set(x, y, z, radius, turn)
export function createGlobe(k, { parent, halo = true } = {}) {
  const cv = document.createElement('canvas'), W = cv.width = 1536, H = cv.height = 768, tex = new THREE.CanvasTexture(cv), g = k.group(parent); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 })); g.add(m);
  const air = halo ? new THREE.Mesh(new THREE.SphereGeometry(1.035, 64, 48), k.mat('--c-B', 0.13)) : null; if (air) g.add(air);
  k.keep({ theme() {
    const c = cv.getContext('2d'), sea = new THREE.Color(cssVar('--c-B')).lerp(new THREE.Color('#06203c'), 0.45), land = new THREE.Color(cssVar('--c-y')).lerp(new THREE.Color('#3b4a2f'), 0.4), X = (l) => (l + 180) / 360 * W, Y = (l) => (90 - l) / 180 * H; c.fillStyle = `#${sea.getHexString()}`; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(255,255,255,0.13)'; c.lineWidth = 1.5; for (let l = -150; l <= 180; l += 30) { c.beginPath(); c.moveTo(X(l), 0); c.lineTo(X(l), H); c.stroke(); } for (let l = -60; l <= 60; l += 30) { c.beginPath(); c.moveTo(0, Y(l)); c.lineTo(W, Y(l)); c.stroke(); }
    LAND.forEach((s, i) => { c.beginPath(); s.split(' ').forEach((q, j) => { const [a, b] = q.split(',').map(Number); c[j ? 'lineTo' : 'moveTo'](X(a), Y(b)); }); c.closePath(); c.fillStyle = i === 3 || i === LAND.length - 1 ? '#dfe7ee' : `#${land.getHexString()}`; c.strokeStyle = c.fillStyle; c.lineWidth = 5; c.lineJoin = 'round'; c.fill(); c.stroke(); }); tex.needsUpdate = true;
  } }).theme();
  return { group: g, mesh: m, show(on) { g.visible = on; }, set(x, y, z, r, turn = 0) { g.visible = true; g.position.set(x, y, z); g.scale.setScalar(r); m.rotation.z = turn; } };
}
// a point on the globe: longitude and latitude in degrees
export const onGlobe = (lon, lat, r = 1) => { const a = lon * Math.PI / 180, b = lat * Math.PI / 180; return [r * Math.cos(b) * Math.cos(a), r * Math.cos(b) * Math.sin(a), r * Math.sin(b)]; };

// a flame behind an engine: set([x, y, z], direction it blows, length, width)
export function createFlame(k, { parent } = {}) {
  const geo = new THREE.ConeGeometry(1, 1, 24, 1, true).translate(0, 0.5, 0).rotateZ(Math.PI).translate(0, 1, 0), g = k.group(parent), a = new THREE.Mesh(geo, k.mat('--c-I', 0.6)), b = new THREE.Mesh(geo, k.mat('--c-E', 0.95)), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(); g.add(a, b);
  return { show(on) { g.visible = on; }, set(p, dir, len, w, t = 0) { g.visible = len > 0.01; if (!g.visible) return; g.position.set(...p); g.quaternion.setFromUnitVectors(up, d.set(...dir).normalize()); const f = 1 + 0.07 * Math.sin(47 * t) + 0.05 * Math.sin(83 * t); a.scale.set(w, len * f, w); b.scale.set(w * 0.55, len * 0.6 * f, w * 0.55); } };
}
// a small spacecraft with two solar panels, panels along y. set(x, y, z, size)
export function createSatellite(parent, color = '--c-I') {
  const box = paint(color), panel = paint('--c-B', { metalness: 0.4 }), arm = paint('--c-south');
  const api = model(parent, (add) => { add(new THREE.BoxGeometry(0.5, 0.42, 0.42), box); add(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 8), arm); for (const s of [1, -1]) add(new THREE.BoxGeometry(0.4, 0.8, 0.03), panel).position.y = 0.75 * s; add(lathe([[0.36, 0.16], [0.27, 0.05], [0.25, 0]], 20), arm); }, [box, panel, arm]);
  api.set = (x, y, z, size = 0.2, turn = 0) => { api.group.visible = true; api.group.position.set(x, y, z); api.group.scale.setScalar(size); api.group.rotation.z = turn; }; return api;
}
// a slim rocket, nose along +x and 2 long at size 1. set(x, y, z, { pitch, size })
export function createRocket(parent, color = '--ink-dim') {
  const skin = paint(color), dark = paint('--c-south', { metalness: 0.5 }), tip = paint('--c-north');
  const api = model(parent, (add) => { add(lathe([[0.62, 0.13], [-0.85, 0.13], [-0.88, 0]]), skin); add(lathe([[1, 0], [0.9, 0.05], [0.75, 0.1], [0.62, 0.13]]), tip); add(lathe([[-0.85, 0.06], [-1, 0.11]]), dark); for (let i = 0; i < 4; i++) add(plate([[-0.5, 0.12], [-0.85, 0.34], [-0.95, 0.34], [-0.85, 0.12]], 0.02).rotateX(Math.PI / 4 + i * Math.PI / 2), tip); }, [skin, dark, tip]);
  api.set = (x, y, z, { pitch = 0, size = 0.5 } = {}) => { api.group.visible = true; api.group.position.set(x, y, z); api.group.scale.setScalar(size); api.body.rotation.y = -pitch; }; return api;
}
// a blunt capsule, heat shield towards +x, 1 wide at size 1. set(x, y, z, pitch, size), heat(0–1)
export function createCapsule(parent) {
  const skin = paint('--ink-dim', { metalness: 0.3 }), shield = paint('--copper');
  const api = model(parent, (add) => { add(lathe([[0.18, 0.5], [0.1, 0.5], [-0.5, 0.14], [-0.55, 0]]), skin); add(lathe([[0.3, 0], [0.28, 0.22], [0.18, 0.5]]), shield); }, [skin, shield]);
  api.set = (x, y, z, pitch = 0, size = 0.5) => { api.group.visible = true; api.group.position.set(x, y, z); api.group.scale.setScalar(size); api.body.rotation.y = -pitch; }; api.heat = (u) => { shield.emissive.set(cssVar('--c-north')).multiplyScalar(1.6 * u); skin.emissive.set(cssVar('--c-I')).multiplyScalar(0.5 * u); }; return api;
}
// the air as a picture in the front plane: blue where it is dense, the ground below. paint(key, [x0, x1, z0, z1], (x, z) => altitude in m)
export function createAir(k, { parent, nx = 160, ny = 110, y = 1.5, H = 8000 } = {}) {
  const p = k.print({ nx, ny, parent }), col = new THREE.Color(), rgb = (v) => col.set(k.css(v)).convertLinearToSRGB().toArray(); let last = '', args = null; p.object.rotation.x = Math.PI / 2; p.object.renderOrder = -3;
  const api = { show: p.show, paint(key, [x0, x1, z0, z1], alt) { args = [key, [x0, x1, z0, z1], alt]; p.object.visible = true; if (key === last) return; last = key; p.object.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); p.object.scale.set(x1 - x0, z1 - z0, 1); const sky = rgb('--c-B'), land = rgb('--c-y');
    p.paint((i, j, c) => { const h = alt(x0 + (i + 0.5) / nx * (x1 - x0), z0 + (j + 0.5) / ny * (z1 - z0)), g = h < 0, q = g ? land : sky; c[0] = q[0]; c[1] = q[1]; c[2] = q[2]; return g ? 0.42 : 0.42 * Math.exp(-h / (2.2 * H)); }); } };
  k.keep({ theme() { last = ''; if (args && p.object.visible) api.paint(...args); } }); return api;
}
// faint stars behind a drawing seen from above (plane: 'map') or from the front ('flat')
export function createStars(k, { parent, plane = 'map', n = 130, w = 13, h = 7.4 } = {}) {
  const b = k.bars({ parent, n, depth: 0.02 }), put = () => { const c = k.css('--ink-dim'); for (let i = 0; i < n; i++) { const x = (((i * 0.754877) % 1) - 0.5) * w, y = (((i * 0.569840) % 1) - 0.5) * h, s = 0.012 + 0.018 * ((i * 0.37) % 1); if (plane === 'map') b.set(i, x, y, s, 0.01, c, -4, s); else b.set(i, x, 6, s, s, c, y, 0.01); } b.done(n); };
  put(); k.keep({ theme: put }); return b;
}
// the Sun: a ball that shines
export function createSun(k, { parent, r = 0.3 } = {}) {
  const b = k.ball({ parent, r, color: '--c-E', shadow: 0 }), halo = [1.5, 2.1].map((q) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r * q, 32, 20), k.mat('--c-E', q < 2 ? 0.16 : 0.08)); b.mesh.add(m); return m; });
  k.keep({ theme() { b.glow(0.9); } }).theme(); return { ...b, halo };
}
