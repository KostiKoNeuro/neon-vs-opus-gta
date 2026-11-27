// Traffic: lanes on the road graph, traffic lights, car-following, turning
// through junctions, rush-hour density, head/tail/brake lights at night.
//
// For later stages:
//   traffic.vehicles[]        every vehicle: {type, x, y, z, heading, speed, active, police, siren, ...}
//   traffic.lightState(node, axis) -> 'G' | 'Y' | 'R' for roads of that axis at that node
//   traffic.externals[]       extra obstacles AI must respect, e.g. the player's car:
//                             {x, z, hx, hz, len, wid, speed}
//   traffic.hash              spatial hash of vehicles + crossing pedestrians (+ externals)
//   vehicle.siren = true      turns on the light bar of a police car
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GeoBuilder } from './geo.js';
import { RNG } from './rng.js';
import { MODELS, carGeometry } from './game/models.js';

const G_TIME = 16, Y_TIME = 3, AR_TIME = 2, CYCLE = 2 * (G_TIME + Y_TIME + AR_TIME);
const DENSITY = [[0, 0.32], [3, 0.16], [5, 0.2], [7, 0.75], [8.3, 1.0], [10, 0.7], [13, 0.78], [16, 0.82], [18, 1.0], [19.5, 0.85], [22, 0.5], [24, 0.32]];
const curveAt = (c, h) => { for (let i = 0; i < c.length - 1; i++) if (h >= c[i][0] && h <= c[i + 1][0]) return c[i][1] + (c[i + 1][1] - c[i][1]) * (h - c[i][0]) / (c[i + 1][0] - c[i][0]); return c[0][1]; };

// ------------------------------------------------------------ spatial hash --
export class SpatialHash {
  constructor(cell = 12) { this.cell = cell; this.map = new Map(); this.used = []; }
  clear() { for (const a of this.used) a.length = 0; this.used.length = 0; }
  key(i, j) { return (i + 4096) * 8192 + (j + 4096); }
  insert(o) {
    const k = this.key(Math.floor(o.x / this.cell), Math.floor(o.z / this.cell));
    let a = this.map.get(k); if (!a) { a = []; this.map.set(k, a); }
    if (a.length === 0) this.used.push(a);
    a.push(o);
  }
  query(x, z, r, fn) {
    const c = this.cell, i0 = Math.floor((x - r) / c), i1 = Math.floor((x + r) / c), j0 = Math.floor((z - r) / c), j1 = Math.floor((z + r) / c);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const a = this.map.get(this.key(i, j)); if (a) for (let q = 0; q < a.length; q++) fn(a[q]); }
  }
}

// ---------------------------------------------------------- vehicle models --
// local frame: +z forward, +x left side... (x = width), y up. aLamp: 0 paint,
// -1 fixed colour, 1 head, 2 tail, 3 cabin light, 4 taxi sign, 5/6 police bar
function part(build, lamp) {
  const G = new GeoBuilder(); build(G); const g = G.build();
  const n = g.attributes.position.count;
  g.setAttribute('aLamp', new THREE.Float32BufferAttribute(new Float32Array(n).fill(lamp), 1));
  return g;
}
const DARK = [0.06, 0.06, 0.07], GLASS = [0.1, 0.13, 0.16], TRIM = [0.22, 0.22, 0.23];
function wheels(G, W, L, r, inset) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (W / 2 - 0.22), z = sz * (L / 2 - inset);
    G.box(x - 0.2, 0, z - r, x + 0.2, r * 2, z + r, DARK, 1);
  }
}
function lights(W, L, yH, yT, headW = 0.36) {
  return [
    part(G => { for (const s of [-1, 1]) G.box(s * (W / 2 - 0.32) - headW / 2, yH, L / 2 - 0.02, s * (W / 2 - 0.32) + headW / 2, yH + 0.16, L / 2 + 0.04, [1, 0.98, 0.9], 1, true); }, 1),
    part(G => { for (const s of [-1, 1]) G.box(s * (W / 2 - 0.28) - 0.2, yT, -L / 2 - 0.04, s * (W / 2 - 0.28) + 0.2, yT + 0.16, -L / 2 + 0.02, [0.55, 0.06, 0.05], 1, true); }, 2),
  ];
}
function carGeo(L, W, H, opts = {}) {
  const belt = opts.belt || 0.95, hood = opts.hood || 1.05, trunk = opts.trunk || 0.75;
  const parts = [];
  parts.push(part(G => {
    G.box(-W / 2, 0.32, -L / 2, W / 2, belt, L / 2, [1, 1, 1], 1);
    G.box(-W / 2 + 0.16, H - 0.07, -L / 2 + trunk + 0.15, W / 2 - 0.16, H, L / 2 - hood - 0.2, [1, 1, 1], 1);
  }, 0));
  parts.push(part(G => {
    // glasshouse (slightly tapered by stacking two boxes)
    G.box(-W / 2 + 0.12, belt, -L / 2 + trunk, W / 2 - 0.12, belt + (H - belt) * 0.55, L / 2 - hood, GLASS, 1, false);
    G.box(-W / 2 + 0.17, belt + (H - belt) * 0.55, -L / 2 + trunk + 0.15, W / 2 - 0.17, H - 0.07, L / 2 - hood - 0.2, GLASS, 1, false);
    wheels(G, W, L, 0.34, 0.8);
    G.box(-W / 2 + 0.05, 0.25, L / 2 - 0.05, W / 2 - 0.05, 0.5, L / 2 + 0.08, TRIM, 1);
    G.box(-W / 2 + 0.05, 0.25, -L / 2 - 0.08, W / 2 - 0.05, 0.5, -L / 2 + 0.05, TRIM, 1);
    if (opts.taxi) G.box(-0.35, H, -0.3, 0.35, H + 0.02, 0.3, DARK, 1);
  }, -1));
  parts.push(...lights(W, L, belt - 0.24, belt - 0.2));
  if (opts.taxi) parts.push(part(G => G.box(-0.32, H, -0.12, 0.32, H + 0.28, 0.12, [1, 0.9, 0.5], 1), 4));
  if (opts.police) {
    parts.push(part(G => G.box(-W / 2 - 0.005, 0.5, -0.9, W / 2 + 0.005, belt - 0.05, 1.0, [0.08, 0.12, 0.3], 1, false), -1));
    parts.push(part(G => G.box(-0.6, H, -0.18, -0.02, H + 0.16, 0.18, [0.7, 0.1, 0.1], 1), 5));
    parts.push(part(G => G.box(0.02, H, -0.18, 0.6, H + 0.16, 0.18, [0.1, 0.2, 0.75], 1), 6));
  }
  return mergeGeometries(parts);
}
function boxyGeo(L, W, H, opts = {}) {
  const parts = [];
  const cab = opts.cab || 0;
  parts.push(part(G => {
    if (cab) {
      G.box(-W / 2, 0.45, L / 2 - cab, W / 2, H * 0.82, L / 2, [1, 1, 1], 1);
      G.box(-W / 2 + 0.05, 0.5, -L / 2, W / 2 - 0.05, H, L / 2 - cab - 0.25, opts.cargo || [0.92, 0.92, 0.9], 1);
    } else {
      G.box(-W / 2, 0.4, -L / 2, W / 2, H, L / 2, [1, 1, 1], 1);
    }
  }, cab ? 0 : 0));
  if (cab && opts.cargoFixed) {
    // nothing: cargo already inside paint part
  }
  parts.push(part(G => {
    wheels(G, W, L, opts.wr || 0.45, opts.wheelInset || 1.3);
    if (opts.bus) {
      // window band along both sides + windscreen
      G.box(-W / 2 - 0.02, 1.45, -L / 2 + 0.6, W / 2 + 0.02, H - 0.45, L / 2 - 0.6, GLASS, 1, false);
      G.box(-W / 2 + 0.1, 0.9, L / 2 - 0.05, W / 2 - 0.1, H - 0.4, L / 2 + 0.02, GLASS, 1, false);
      G.box(-W / 2 - 0.01, 0.42, -L / 2, W / 2 + 0.01, 0.62, L / 2, [0.85, 0.35, 0.2], 1, false);
    } else if (cab) {
      G.box(-W / 2 + 0.1, H * 0.48, L / 2 - 0.05, W / 2 - 0.1, H * 0.78, L / 2 + 0.02, GLASS, 1, false);
      for (const s of [-1, 1]) G.box(s * W / 2 - 0.02, H * 0.5, L / 2 - cab + 0.25, s * W / 2 + 0.02, H * 0.77, L / 2 - 0.3, GLASS, 1, false);
    } else {
      // van: windscreen + side windows at the front
      G.box(-W / 2 + 0.1, 1.2, L / 2 - 0.05, W / 2 - 0.1, H - 0.25, L / 2 + 0.02, GLASS, 1, false);
      for (const s of [-1, 1]) G.box(s * W / 2 - 0.02, 1.2, L / 2 - 1.6, s * W / 2 + 0.02, H - 0.3, L / 2 - 0.3, GLASS, 1, false);
    }
  }, -1));
  if (opts.bus) parts.push(part(G => { for (const s of [-1, 1]) G.box(s * W / 2 - 0.03, 1.5, -L / 2 + 0.7, s * W / 2 + 0.03, H - 0.5, L / 2 - 0.7, [0.35, 0.3, 0.25], 1, false); }, 3));
  parts.push(...lights(W, L, 0.75, 0.8, 0.3));
  return mergeGeometries(parts);
}

const PAINT = [0xf2f0ea, 0xc9ccd0, 0x3a3d42, 0x1f2f4a, 0x8c2323, 0x2b6e6a, 0xe6dcc4, 0x8fa58a, 0xb8613f, 0x6f9ec4, 0x18191b, 0xd8a33a, 0x5a3a5e, 0xa7b7b3];
const TYPES = {
  sedan:   { L: 4.6, W: 1.85, H: 1.45, n: 170, model: 'sedan', geo: () => carGeo(4.6, 1.85, 1.45), paint: PAINT },
  compact: { L: 4.0, W: 1.7, H: 1.5, n: 110, model: 'compact', geo: () => carGeo(3.8, 1.7, 1.5, { hood: 0.75, trunk: 0.35 }), paint: PAINT, small: true },
  sport:   { L: 4.5, W: 1.9, H: 1.2, n: 24, model: 'sport', geo: () => carGeo(4.4, 1.9, 1.2, { belt: 0.8, hood: 1.4, trunk: 0.9 }), paint: [0xc0392b, 0xe6b422, 0x1f5fa8, 0xf2f0ea, 0x2c8c5a, 0x18191b], fast: true },
  suv:     { L: 4.8, W: 2.0, H: 1.8, n: 50, model: 'suv', geo: () => carGeo(4.8, 2.0, 1.8), paint: PAINT },
  taxi:    { L: 4.7, W: 1.85, H: 1.5, n: 36, model: 'taxi', fixed: true, geo: () => carGeo(4.7, 1.85, 1.5, { taxi: true }), paint: [0xffffff] },
  police:  { L: 4.8, W: 1.9, H: 1.5, n: 20, model: 'police', fixed: true, geo: () => carGeo(4.8, 1.9, 1.5, { police: true }), paint: [0xffffff] },
  van:     { L: 5.2, W: 2.0, H: 2.3, n: 30, model: 'van', geo: () => boxyGeo(5.2, 2.0, 2.3, { wr: 0.38, wheelInset: 0.9 }), paint: [0xf2f0ea, 0xe8e4da, 0x6f9ec4, 0xc9ccd0, 0x8c2323], big: true },
  bus:     { L: 11.5, W: 2.5, H: 3.1, n: 16, geo: () => boxyGeo(11.5, 2.5, 3.1, { bus: true, wr: 0.5, wheelInset: 2.2 }), paint: [0x2b7a78, 0xe9e3d0], big: true, bus: true },
  truck:   { L: 7.2, W: 2.4, H: 3.3, n: 22, model: 'truck', geo: () => boxyGeo(8.4, 2.4, 3.3, { cab: 2.2, wr: 0.5, wheelInset: 1.4 }), paint: [0xb8402e, 0x2d6a8a, 0xd98a2b, 0x3f7f4e, 0xe6e2d8], big: true },
  luxury:  { L: 4.9, W: 2.0, H: 1.7, n: 4, model: 'luxury', special: true, geo: () => carGeo(4.9, 2.0, 1.7), paint: [0x18191b, 0xf2f0ea, 0x7a1f2b, 0x1f5fa8] },
  race:    { L: 4.6, W: 2.0, H: 1.1, n: 4, model: 'race', special: true, fast: true, geo: () => carGeo(4.6, 2.0, 1.1, { belt: 0.6, hood: 1.6, trunk: 1.0 }), paint: [0xe63b2e, 0x1f8a5a, 0xf2c14e, 0x2a62c9] },
};
export const VEHICLE_TYPES = TYPES;

function vehicleMaterial(uTime) {
  // glossy clear-coated paint that reflects the sky environment
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.6 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aLamp; attribute vec3 aState; uniform float uTime; varying vec3 vLampE;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
#ifdef USE_INSTANCING_COLOR
  if (abs(aLamp) > 0.5) vColor.xyz = color.xyz;
#endif
  {
    float hl = aState.x, tl = aState.y, sp = aState.z;
    vec3 e = vec3(0.0);
    if (aLamp > 0.5 && aLamp < 1.5) e = vec3(1.0, 0.92, 0.75) * (0.15 + hl * 3.0);
    else if (aLamp > 1.5 && aLamp < 2.5) e = vec3(1.0, 0.06, 0.03) * tl;
    else if (aLamp > 2.5 && aLamp < 3.5) e = vec3(1.0, 0.82, 0.55) * hl * 0.9;
    else if (aLamp > 3.5 && aLamp < 4.5) e = vec3(1.0, 0.8, 0.35) * (0.15 + hl * 1.6);
    else if (aLamp > 4.5 && aLamp < 5.5) e = vec3(1.0, 0.05, 0.05) * sp * 4.0 * step(0.5, fract(uTime * 2.6));
    else if (aLamp > 5.5) e = vec3(0.1, 0.25, 1.0) * sp * 4.0 * step(fract(uTime * 2.6 + 0.1), 0.5);
    vLampE = e;
  }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLampE;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vLampE;');
  };
  return m;
}

function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const m = c.getContext('2d');
  const g = m.createRadialGradient(32, 32, 4, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(0.55, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  m.fillStyle = g; m.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ----------------------------------------------------------------- traffic --
export class Traffic {
  constructor(city, scene, TX, signalLamps) {
    this.city = city; this.scene = scene;
    this.rng = new RNG(31337);
    this.hash = new SpatialHash(12);
    this.externals = [];
    this.pedSource = null;
    this.uTime = { value: 0 };
    this.group = new THREE.Group(); this.group.name = 'traffic';
    scene.add(this.group);
    this.signalLamps = signalLamps;
    this.setupNodes();
    this.buildMeshes(TX);
    this.vehicles = [];
    this.spawnAll();
    this.frustum = new THREE.Frustum(); this.pm = new THREE.Matrix4();
    this.sphere = new THREE.Sphere(new THREE.Vector3(), 6);
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(1, 1, 1);
    this.e = new THREE.Euler(0, 0, 0, 'YXZ');
    this.time = 0;
  }

  setupNodes() {
    const { nodes, edges } = this.city;
    const signalNodes = new Set((this.city.signals || []).map(s => s.node));
    for (const n of nodes) {
      n.signal = signalNodes.has(n.id);
      n.sigOffset = ((n.x * 0.031 + n.z * 0.017) % CYCLE + CYCLE) % CYCLE;   // loose green wave
      n.occ = 0; n.occAxis = null;
    }
    // drivable edges (lanes exist on all but the narrowest)
    for (const e of edges) e.drive = true;
  }
  lightState(node, axis) {
    if (!node.signal) return 'G';
    const t = ((this.time + node.sigOffset) % CYCLE + CYCLE) % CYCLE;
    const first = axis === 'x';
    const ph = first ? t : (t + CYCLE / 2) % CYCLE;
    if (ph < G_TIME) return 'G';
    if (ph < G_TIME + Y_TIME) return 'Y';
    return 'R';
  }
  // time left of the current state (for pedestrians deciding to cross)
  greenLeft(node, axis) {
    const t = ((this.time + node.sigOffset) % CYCLE + CYCLE) % CYCLE;
    const ph = axis === 'x' ? t : (t + CYCLE / 2) % CYCLE;
    return ph < G_TIME ? G_TIME - ph : 0;
  }

  buildMeshes(TX) {
    this.mat = vehicleMaterial(this.uTime);
    this.meshes = {};
    for (const [k, T] of Object.entries(TYPES)) {
      let geo = null;
      if (MODELS.ready && T.model) {
        const r = carGeometry(T.model, T.L, { police: k === 'police', taxi: k === 'taxi', paint: !T.fixed, W: T.W * 1.06, H: T.H * 1.12 });
        if (r) { geo = r.geo; T.H = r.H; }
      }
      // LOD: the detailed model up close, the simple built-in shape further away
      const mk = (g, name) => {
        const state = new THREE.InstancedBufferAttribute(new Float32Array(T.n * 3), 3); state.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('aState', state);
        const im = new THREE.InstancedMesh(g, this.mat, T.n);
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        im.frustumCulled = false; im.receiveShadow = true; im.castShadow = false;
        im.count = 0; im.name = name;
        im.setColorAt(0, new THREE.Color(1, 1, 1)); im.instanceColor.setUsage(THREE.DynamicDrawUsage);
        this.group.add(im);
        return { im, state };
      };
      const hi = geo ? mk(geo, 'veh-' + k) : null;
      const lo = mk(T.geo(), 'veh-lo-' + k);
      this.meshes[k] = { im: (hi || lo).im, hi: hi || lo, lo, T, n: 0 };
    }
    const total = Object.values(TYPES).reduce((a, t) => a + t.n, 0);
    this.total = total;
    // contact shadows
    const blob = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });
    this.blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blob, total);
    this.blobs.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.blobs.frustumCulled = false; this.blobs.renderOrder = 1;
    this.group.add(this.blobs);
    // headlight pools on the road
    const poolMat = new THREE.MeshBasicMaterial({ map: TX.glow, color: 0xfff0d8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    this.pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), poolMat, total);
    this.pools.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.pools.frustumCulled = false; this.pools.renderOrder = 3;
    this.group.add(this.pools);
    // glow sprites for head and tail lights
    const mkPts = (color, size) => {
      const g = new THREE.BufferGeometry();
      const a = new THREE.BufferAttribute(new Float32Array(total * 2 * 3), 3); a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('position', a); g.setDrawRange(0, 0);
      const pts = new THREE.Points(g, new THREE.PointsMaterial({ map: TX.glow, color, size, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      pts.frustumCulled = false; pts.renderOrder = 4; this.group.add(pts);
      return pts;
    };
    this.headGlow = mkPts(0xfff2d8, 2.1);
    this.tailGlow = mkPts(0xff2a14, 1.15);
  }

  // --------------------------------------------------------------- routing --
  edgeHeading(e, dir) { return e.axis === 'x' ? [0, dir] : [dir, 0]; }
  trimAt(e, node) {
    const base = node.id === e.a ? e.trimA : e.trimB;
    if (!node.junction) return node.degree === 1 ? 2 : 7;
    return base;
  }
  cwAt(e, node) { return node.id === e.a ? e.cwA : e.cwB; }
  laneOffset(e, lane) { const lw = e.width / 2 / e.lanesPerDir; return (lane + 0.5) * lw; }
  yOn(e, x, z) {
    if (e.bridge === 'suspension') return this.city.bridgeDeck(Math.min(1, Math.max(0, (z - e.z0) / (e.z1 - e.z0))));
    return 0;
  }
  allowed(v, e) {
    if (e.type === 'alley') return v.T.small ? 0.12 : 0;
    if (v.T.bus) return e.type === 'avenue' ? 1 : 0.25;
    if (v.T.big && e.bridge === 'suspension') return 0.2;
    return 1;
  }
  // choose the edge after arriving at `node` with heading h0 from edge e
  chooseNext(v, e, node, h0) {
    const { edges } = this.city;
    if (node.degree === 1) return { e, dir: node.id === e.a ? 1 : -1, turn: 'u' };
    const opts = [];
    let hasStraight = false;
    for (const id of node.edges) {
      if (id === e.id) continue;
      const e2 = edges[id], dir = node.id === e2.a ? 1 : -1, h1 = this.edgeHeading(e2, dir);
      const dot = h0[0] * h1[0] + h0[1] * h1[1], cross = h0[0] * h1[1] - h0[1] * h1[0];
      const turn = dot > 0.5 ? 's' : cross > 0 ? 'r' : 'l';
      if (turn === 's') hasStraight = true;
      opts.push({ e: e2, dir, turn, w: this.allowed(v, e2) * (turn === 's' ? 1.6 : 1) });
    }
    let list = opts.filter(o => o.turn !== 'l' || !hasStraight);   // no left turns across oncoming traffic
    if (!list.some(o => o.w > 0)) list = opts.map(o => ({ ...o, w: 1 }));
    const tot = list.reduce((a, o) => a + o.w, 0);
    let r = this.rng.next() * tot;
    for (const o of list) { r -= o.w; if (r <= 0) return o; }
    return list[list.length - 1];
  }
  laneFor(e, turn, v) {
    if (e.lanesPerDir < 2) return 0;
    if (turn === 'r') return 1;
    if (turn === 'l') return 0;
    return v.T.big ? 1 : v.prefLane;
  }
  // set up an edge segment for vehicle v
  enterEdge(v, e, dir, lane, s) {
    const { nodes } = this.city;
    const start = nodes[dir > 0 ? e.a : e.b], end = nodes[dir > 0 ? e.b : e.a];
    const h = this.edgeHeading(e, dir);
    v.seg = 'edge'; v.e = e; v.dir = dir; v.lane = lane;
    v.hx = h[0]; v.hz = h[1];
    v.sx = start.x; v.sz = start.z;
    v.off = this.laneOffset(e, lane);
    v.sIn = this.trimAt(e, start); v.sOut = e.length - this.trimAt(e, end);
    v.endNode = end; v.startNode = start;
    v.stopS = v.sOut - (end.junction ? this.cwAt(e, end) : 0) - 0.8;
    v.s = s === undefined ? v.sIn : s;
    v.vmax = e.speed / 3.6 * v.drive;
    v.next = this.chooseNext(v, e, end, h);
    v.wantLane = this.laneFor(e, v.next.turn, v);
  }
  posOnEdge(v, s, out) {
    const rx = -v.hz, rz = v.hx;
    out.x = v.sx + v.hx * s + rx * v.off; out.z = v.sz + v.hz * s + rz * v.off;
    return out;
  }
  // build the junction curve from the end of the current edge to the next edge
  enterCurve(v) {
    const n = v.next, e2 = n.e, dir2 = n.dir;
    const node = v.endNode;
    // plan the turn after e2 now so we can pick the right lane on it
    const P0 = this.posOnEdge(v, v.sOut, { x: 0, z: 0 });
    const y0 = this.yOn(v.e, P0.x, P0.z);
    const fake = { T: v.T, prefLane: v.prefLane, drive: v.drive };
    const h1 = this.edgeHeading(e2, dir2);
    const tmp = {};
    Object.assign(tmp, fake);
    this.enterEdge(tmp, e2, dir2, 0);
    const lane2 = this.laneFor(e2, tmp.next.turn, v);
    tmp.off = this.laneOffset(e2, lane2); tmp.lane = lane2;
    const P1 = this.posOnEdge(tmp, tmp.sIn, { x: 0, z: 0 });
    const y1 = this.yOn(e2, P1.x, P1.z);
    const h0 = [v.hx, v.hz];
    const dot = h0[0] * h1[0] + h0[1] * h1[1];
    const dx = P1.x - P0.x, dz = P1.z - P0.z, D = Math.hypot(dx, dz);
    let k0, k1;
    if (dot > 0.9) { k0 = k1 = D / 3; }
    else if (dot < -0.9) { k0 = k1 = 9; }
    else { k0 = 0.56 * Math.abs(dx * h0[0] + dz * h0[1]); k1 = 0.56 * Math.abs(dx * h1[0] + dz * h1[1]); }
    const c = [P0.x, P0.z, P0.x + h0[0] * k0, P0.z + h0[1] * k0, P1.x - h1[0] * k1, P1.z - h1[1] * k1, P1.x, P1.z];
    // arc-length table
    const N = 10, tab = [0]; let px = c[0], pz = c[1], L = 0;
    for (let i = 1; i <= N; i++) { const t = i / N, q = bez(c, t); L += Math.hypot(q[0] - px, q[1] - pz); tab.push(L); px = q[0]; pz = q[1]; }
    v.seg = 'curve'; v.c = c; v.tab = tab; v.clen = Math.max(L, 0.01); v.s = 0; v.y0 = y0; v.y1 = y1;
    v.node = node; v.pending = tmp; v.pendingLane = lane2;
    v.vmaxCurve = dot > 0.9 ? v.vmax : dot < -0.9 ? 3.5 : 5.5 + 0.06 * Math.min(k0, k1) * 10;
    node.occ++; v.occAxis = v.e.axis;
    node.occAxisCount = node.occAxisCount || { x: 0, z: 0 };
    node.occAxisCount[v.e.axis]++;
  }
  leaveCurve(v) {
    const node = v.node; node.occ--; node.occAxisCount[v.occAxis]--;
    const t = v.pending;
    this.enterEdge(v, t.e, t.dir, v.pendingLane, t.sIn);
    v.next = t.next;
    v.pending = null;
  }

  // ---------------------------------------------------------------- spawn --
  newVehicle(type) {
    const M = this.meshes[type], T = M.T;
    const idx = M.n < T.n ? M.n++ : -1;
    if (idx < 0) return null;
    const v = { type, T, idx, active: false, speed: 0, x: 0, y: 0, z: 0, heading: 0, prefLane: this.rng.next() < 0.5 ? 0 : 1,
      drive: T.fast ? 1.08 : T.big ? 0.82 : 0.86 + this.rng.next() * 0.16, brake: 0, stuck: 0, police: type === 'police', siren: false, len: T.L, wid: T.W, kind: 'car' };
    const col = new THREE.Color(T.paint[(this.rng.next() * T.paint.length) | 0]);
    v.color = col.clone(); v.tintK = 1;
    return v;
  }
  spawnAll() {
    const pool = [];
    for (const k of Object.keys(TYPES)) for (let i = 0; i < TYPES[k].n; i++) { const v = this.newVehicle(k); if (v) { if (TYPES[k].special) v.reserved = true; pool.push(v); } }
    // shuffle so every type is spread over the whole pool
    for (let i = pool.length - 1; i > 0; i--) { const j = (this.rng.next() * (i + 1)) | 0; [pool[i], pool[j]] = [pool[j], pool[i]]; }
    this.vehicles = pool;
    this.driveEdges = this.city.edges.filter(e => e.type !== 'alley');
    this.edgeWeights = this.driveEdges.map(e => e.length * (e.type === 'avenue' ? 2.2 : 1) * (e.district === 'meridian' ? 1.5 : e.district === 'jacaranda' ? 0.7 : 1));
    this.edgeWT = this.edgeWeights.reduce((a, b) => a + b, 0);
    this.hash.clear();
    const target = Math.round(this.vehicles.length * 0.9);
    for (let i = 0; i < target; i++) if (!this.vehicles[i].reserved) this.trySpawn(this.vehicles[i], null, 30);
  }
  randomEdge() {
    const L = this.near && this.near.length ? this.near : null;
    if (L) {
      let r = this.rng.next() * this.nearWT;
      for (let i = 0; i < L.length; i++) { r -= L[i][1]; if (r <= 0) return L[i][0]; }
      return L[0][0];
    }
    let r = this.rng.next() * this.edgeWT;
    for (let i = 0; i < this.driveEdges.length; i++) { r -= this.edgeWeights[i]; if (r <= 0) return this.driveEdges[i]; }
    return this.driveEdges[0];
  }
  // traffic is streamed around the camera: the radius grows with altitude
  updateNear(cam) {
    const alt = Math.max(0, cam.position.y);
    this.radius = Math.min(1500, Math.max(260, 200 + alt * 3.2));
    const R = this.radius, cx = cam.position.x, cz = cam.position.z;
    this.near = [];
    this.nearWT = 0;
    this.driveEdges.forEach((e, i) => {
      const x = Math.min(Math.max(cx, Math.min(e.x0, e.x1)), Math.max(e.x0, e.x1)), z = Math.min(Math.max(cz, Math.min(e.z0, e.z1)), Math.max(e.z0, e.z1));
      if (Math.hypot(x - cx, z - cz) < R) { const w = this.edgeWeights[i]; this.near.push([e, w]); this.nearWT += w; }
    });
  }
  trySpawn(v, cam, tries = 6) {
    for (let k = 0; k < tries; k++) {
      const e = this.randomEdge();
      if (this.allowed(v, e) <= 0.15) continue;
      const dir = this.rng.next() < 0.5 ? 1 : -1;
      const lane = this.rng.int(0, e.lanesPerDir - 1);
      this.enterEdge(v, e, dir, lane);
      const span = v.stopS - 14 - v.sIn;
      if (span < 6) continue;
      v.s = v.sIn + 4 + this.rng.next() * span;
      const p = this.posOnEdge(v, v.s, {});
      if (cam) {
        const dx = p.x - cam.position.x, dz = p.z - cam.position.z;
        const d = Math.hypot(dx, dz);
        if (d > this.radius) continue;
        if (this.isVisible(p.x, 1, p.z, 8) && d < Math.max(160, this.radius * 0.75)) continue;
        if (d < 45) continue;
      }
      let blocked = false;
      this.hash.query(p.x, p.z, 14, (o) => { if (Math.hypot(o.x - p.x, o.z - p.z) < 9 + (o.len || 0) / 2 + v.len / 2) blocked = true; });
      if (blocked) continue;
      v.x = p.x; v.z = p.z; v.y = this.yOn(e, p.x, p.z); v.heading = Math.atan2(v.hx, v.hz);
      v.active = true; v.speed = v.vmax * 0.6; v.stuck = 0; v.ghost = 0;
      this.hash.insert(v);
      return true;
    }
    v.active = false;
    return false;
  }
  deactivate(v) {
    v.active = false;
    if (v.seg === 'curve' && v.node) { v.node.occ--; v.node.occAxisCount[v.occAxis]--; v.seg = 'edge'; }
  }
  // hand a vehicle over to game code (player, police, knocked-about cars)
  claim(v, ctrl) {
    if (v.seg === 'curve' && v.node) { v.node.occ--; v.node.occAxisCount[v.occAxis]--; v.seg = 'edge'; v.node = null; }
    v.ctrl = ctrl; v.active = true; v.brake = 0;
  }
  release(v) {
    v.ctrl = null; v.active = false; v.siren = false; v.hp = null; v.reserved = !!v.T.special; v.invuln = false; v.everPlayer = false; v.roll = 0; v.pitch = 0; v.wreck = false; v.burn = 0;
    v.tintK = 1;
  }
  tint(v, k) {
    v.tintK = k;
  }
  isVisible(x, y, z, r) { this.sphere.center.set(x, y, z); this.sphere.radius = r; return this.frustum.intersectsSphere(this.sphere); }

  // ------------------------------------------------------------ simulation --
  update(dt, cam, tod) {
    dt = Math.min(dt, 0.05);
    this.time += dt; this.uTime.value = this.time;
    this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.pm);
    const H = this.hash;
    H.clear();
    for (const v of this.vehicles) if (v.active) H.insert(v);
    for (const o of this.externals) { o.kind = o.kind || 'ext'; H.insert(o); }
    if (this.pedSource) for (const p of this.pedSource()) H.insert(p);

    if (!this.nearT || this.time - this.nearT > 0.5 || !this.near) { this.nearT = this.time; this.updateNear(cam); }
    // stream out vehicles far outside the radius when nobody can see them
    for (const v of this.vehicles) {
      if (!v.active || v.ctrl) continue;
      const d = Math.hypot(v.x - cam.position.x, v.z - cam.position.z);
      if (d > this.radius * 1.25 && (d > this.radius * 1.8 || !this.isVisible(v.x, 1, v.z, 8))) this.deactivate(v);
    }
    // density follows the hour (rush hour, quiet small hours)
    const want = Math.round(this.vehicles.length * curveAt(DENSITY, tod ? tod.hour : 12) * (this.densK ?? 1));
    let active = 0; for (const v of this.vehicles) if (v.active) active++;
    this.activeCount = active;
    let spawnBudget = 8;
    if (active < want) for (const v of this.vehicles) { if (!v.active && !v.reserved && spawnBudget-- > 0) this.trySpawn(v, cam, 4); if (spawnBudget <= 0) break; }
    this.surplus = active - want;

    for (const v of this.vehicles) if (v.active && !v.ctrl) this.step(v, dt, cam);
    this.render(tod, cam);
    this.updateSignals();
  }

  step(v, dt, cam) {
    const H = this.hash;
    // ---- obstacles ahead
    let gap = 1e9, leadV = 0;
    const look = 8 + v.speed * 2.6;
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    const cx = v.x + fx * look * 0.5, cz = v.z + fz * look * 0.5;
    const half = v.len / 2;
    H.query(cx, cz, look * 0.5 + 6, (o) => {
      if (o === v) return;
      const rx = o.x - v.x, rz = o.z - v.z;
      const fwd = rx * fx + rz * fz;
      if (fwd <= 0 || fwd > look + 6) return;
      const lat = Math.abs(rx * fz - rz * fx);
      if (o.kind === 'ped') {
        if (lat > v.wid / 2 + 1.0 || fwd > 16) return;
        const g = fwd - half - 0.6;
        if (g < gap) { gap = g; leadV = 0; }
        return;
      }
      const ofx = Math.sin(o.heading || 0), ofz = Math.cos(o.heading || 0);
      if (o.kind === 'car' && ofx * fx + ofz * fz < -0.6) return;   // oncoming: ignore
      if (lat > (v.wid + (o.wid || 2)) / 2 + 0.25) return;
      if (v.ghost > 0 && o.kind === 'car') return;
      const g = fwd - half - (o.len || 4) / 2;
      if (g < gap) { gap = g; leadV = Math.max(0, (o.speed || 0) * (ofx * fx + ofz * fz)); }
    });
    let vmax = v.vmax;
    let redStop = false;
    if (v.seg === 'edge') {
      const end = v.endNode;
      const dStop = v.stopS - v.s;
      if (dStop < 60 && end.junction && end.degree >= 3) {
        let stop = false;
        if (end.signal) {
          const st = this.lightState(end, v.e.axis);
          if (st === 'R') stop = true;
          else if (st === 'Y' && dStop > v.speed * v.speed / (2 * 3.5) + 1) stop = true;
          redStop = stop;
        } else if (dStop < 10) {
          const other = v.e.axis === 'x' ? 'z' : 'x';
          if (end.occAxisCount && end.occAxisCount[other] > 0) stop = true;
        }
        // don't block the box: is there room after the junction?
        if (!stop && dStop < 14 && v.next) {
          const h1 = this.edgeHeading(v.next.e, v.next.dir);
          const ex = end.x + h1[0] * (this.trimAt(v.next.e, end) + 6), ez = end.z + h1[1] * (this.trimAt(v.next.e, end) + 6);
          let jam = 0;
          H.query(ex, ez, 8, (o) => { if (o.kind === 'car' && o !== v && o.speed < 1.5 && Math.hypot(o.x - ex, o.z - ez) < 8 && Math.sin(o.heading) * h1[0] + Math.cos(o.heading) * h1[1] > 0.7) jam++; });
          if (jam >= 2) stop = true;
        }
        if (stop && dStop > -0.5) { if (dStop < gap) { gap = Math.max(0, dStop); leadV = 0; } }
      }
      // slow down for turns
      if (v.next && v.next.turn !== 's') {
        const dEnd = v.sOut - v.s, vt = v.next.turn === 'u' ? 3.5 : 6;
        if (dEnd < 40) vmax = Math.min(vmax, vt + dEnd * 0.35);
      }
    } else {
      vmax = Math.min(vmax, v.vmaxCurve);
    }
    // ---- intelligent-driver model
    const s0 = 2.2, Th = 1.1, a = v.T.big ? 1.3 : 2.2, b = 3.2;
    const dv = v.speed - leadV;
    const sStar = s0 + Math.max(0, v.speed * Th + v.speed * dv / (2 * Math.sqrt(a * b)));
    let acc = a * (1 - Math.pow(v.speed / Math.max(vmax, 0.1), 4));
    if (gap < 1e8) acc -= a * Math.pow(sStar / Math.max(gap, 0.05), 2);
    acc = Math.max(acc, -9);
    v.speed = Math.max(0, v.speed + acc * dt);
    if (gap < 0.3) v.speed = Math.min(v.speed, 0.5);
    v.brake = acc < -0.8 || (v.speed < 0.3 && gap < 6) ? 1 : 0;
    // ---- jam breaker (rare deadlocks): ghost through after a long wait when not at a red light
    if (v.speed < 0.2 && !redStop) v.stuck += dt; else v.stuck = Math.max(0, v.stuck - dt * 2);
    if (v.ghost > 0) v.ghost -= dt;
    if (v.stuck > 14) {
      const d = Math.hypot(v.x - cam.position.x, v.z - cam.position.z);
      if (d > 150 || !this.isVisible(v.x, 1, v.z, 6)) { this.deactivate(v); return; }
      if (v.stuck > 24) { v.ghost = 2.5; v.stuck = 0; }
    }
    // ---- move
    let ds = v.speed * dt;
    if (v.seg === 'edge') {
      v.s += ds;
      if (v.s >= v.sOut) {
        const over = v.s - v.sOut;
        // despawn quietly when there are too many cars and nobody is looking
        if (this.surplus > 0) {
          const d = Math.hypot(v.x - cam.position.x, v.z - cam.position.z);
          if (d > 140 && !this.isVisible(v.x, 1, v.z, 8)) { this.deactivate(v); this.surplus--; return; }
        }
        this.enterCurve(v); v.s = over;
      }
    } else {
      v.s += ds;
      if (v.s >= v.clen) { const over = v.s - v.clen; this.leaveCurve(v); v.s += over; }
    }
    // ---- pose
    if (v.seg === 'edge') {
      const p = this.posOnEdge(v, v.s, v);
      v.y = this.yOn(v.e, p.x, p.z);
      v.heading = Math.atan2(v.hx, v.hz);
      v.pitch = v.e.bridge === 'suspension' ? -Math.atan2(this.yOn(v.e, p.x + v.hx * 2, p.z + v.hz * 2) - v.y, 2) : 0;
    } else {
      const tab = v.tab, N = tab.length - 1;
      let i = 0; while (i < N - 1 && tab[i + 1] < v.s) i++;
      const t = (i + Math.min(1, Math.max(0, (v.s - tab[i]) / Math.max(1e-4, tab[i + 1] - tab[i])))) / N;
      const q = bez(v.c, t), d = bezD(v.c, t);
      v.x = q[0]; v.z = q[1]; v.y = v.y0 + (v.y1 - v.y0) * t;
      v.heading = Math.atan2(d[0], d[1]); v.pitch = 0;
    }
  }

  render(tod, cam) {
    const night = tod ? tod.lamps01 : 0;
    const m4 = this.m4, q = this.q, p = this.p, s = this.s, e = this.e;
    const hp = this.headGlow.geometry.attributes.position.array, tp = this.tailGlow.geometry.attributes.position.array;
    let nb = 0, ng = 0, nt = 0;
    const cpx = cam.position.x, cpz = cam.position.z;
    const LOD2 = (this.lodDist || 90) ** 2;
    const col = this.tmpC || (this.tmpC = new THREE.Color());
    for (const k in this.meshes) { const M = this.meshes[k]; M.hiN = 0; M.loN = 0; }
    for (const v of this.vehicles) {
      if (!v.active) continue;
      const d2 = (v.x - cpx) * (v.x - cpx) + (v.z - cpz) * (v.z - cpz);
      // only cars in view are drawn (the player's car always)
      if (d2 > 400 && !this.isVisible(v.x, v.y + 1, v.z, v.len * 0.6 + 1.5)) continue;
      const M = this.meshes[v.type];
      const L = d2 < LOD2 ? M.hi : M.lo;
      const n = L === M.hi && M.hi !== M.lo ? M.hiN++ : M.loN++;
      e.set(v.pitch || 0, v.heading, v.roll || 0); q.setFromEuler(e);
      p.set(v.x, v.y, v.z); s.set(1, 1, 1);
      m4.compose(p, q, s); L.im.setMatrixAt(n, m4);
      col.copy(v.color).multiplyScalar(v.tintK ?? 1); L.im.setColorAt(n, col);
      const st = L.state.array, o = n * 3;
      st[o] = night; st[o + 1] = (0.3 + night * 0.8) + v.brake * 1.6; st[o + 2] = v.siren ? 1 : 0;
      // contact shadow
      p.y = v.y + 0.03; s.set(v.wid + 0.5, 1, v.len + 0.6); m4.compose(p, q, s); this.blobs.setMatrixAt(nb, m4);
      // headlight pool
      if (night > 0.02) {
        const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
        p.set(v.x + fx * (v.len / 2 + 6), v.y + 0.05, v.z + fz * (v.len / 2 + 6)); s.set(6.5, 1, 12); m4.compose(p, q, s); this.pools.setMatrixAt(nb, m4);
        if (d2 < 900 * 900) {
          const rx = Math.cos(v.heading), rz = -Math.sin(v.heading), hw = v.wid / 2 - 0.3, hy = v.y + (v.T.big ? 0.85 : 0.72), fl = v.len / 2 + 0.15;
          hp[ng * 3] = v.x + fx * fl + rx * hw; hp[ng * 3 + 1] = hy; hp[ng * 3 + 2] = v.z + fz * fl + rz * hw; ng++;
          hp[ng * 3] = v.x + fx * fl - rx * hw; hp[ng * 3 + 1] = hy; hp[ng * 3 + 2] = v.z + fz * fl - rz * hw; ng++;
          tp[nt * 3] = v.x - fx * fl + rx * hw; tp[nt * 3 + 1] = hy + 0.05; tp[nt * 3 + 2] = v.z - fz * fl + rz * hw; nt++;
          tp[nt * 3] = v.x - fx * fl - rx * hw; tp[nt * 3 + 1] = hy + 0.05; tp[nt * 3 + 2] = v.z - fz * fl - rz * hw; nt++;
        }
      }
      nb++;
    }
    for (const k in this.meshes) {
      const M = this.meshes[k];
      for (const [L, c] of [[M.hi, M.hiN], [M.lo, M.loN]]) {
        if (L === M.lo && M.hi === M.lo && c === M.loN) { /* single mesh */ }
        L.im.count = L === M.hi && M.hi === M.lo ? M.loN : c;
        L.im.instanceMatrix.needsUpdate = true; L.state.needsUpdate = true; if (L.im.instanceColor) L.im.instanceColor.needsUpdate = true;
      }
    }
    this.blobs.count = nb; this.blobs.instanceMatrix.needsUpdate = true;
    this.blobs.material.opacity = 0.6 - 0.3 * (tod ? tod.night : 0);
    this.pools.count = night > 0.02 ? nb : 0; this.pools.instanceMatrix.needsUpdate = true;
    this.pools.material.opacity = 0.22 * night;
    this.headGlow.geometry.setDrawRange(0, ng); this.headGlow.geometry.attributes.position.needsUpdate = true;
    this.tailGlow.geometry.setDrawRange(0, nt); this.tailGlow.geometry.attributes.position.needsUpdate = true;
    this.headGlow.material.opacity = 0.6 * night; this.tailGlow.material.opacity = 0.45 * night;
  }

  updateSignals() {
    const sig = this.city.signals, lm = this.signalLamps;
    if (!sig || !lm) return;
    if (!this.sigCache) { this.sigCache = new Array(sig.length).fill(''); this.sigQ = sig.map(s => { const ang = s.axis === 'x' ? (s.sz > 0 ? 0 : Math.PI) : (s.sx > 0 ? Math.PI / 2 : -Math.PI / 2); return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ang); }); }
    const nodes = this.city.nodes, m4 = this.m4, c = new THREE.Color(), lp = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3();
    let changed = false;
    for (let i = 0; i < sig.length; i++) {
      const s = sig[i], st = this.lightState(nodes[s.node], s.axis);
      if (st === this.sigCache[i]) continue;
      this.sigCache[i] = st; changed = true;
      const dy = st === 'R' ? 0.38 : st === 'Y' ? 0 : -0.38;
      lp.set(0, dy, 0); pos.set(s.x, 0.15, s.z).add(lp);
      m4.compose(pos, this.sigQ[i], one); lm.setMatrixAt(i, m4);
      lm.setColorAt(i, st === 'R' ? c.setRGB(2.6, 0.2, 0.12) : st === 'Y' ? c.setRGB(2.6, 1.4, 0.1) : c.setRGB(0.25, 2.4, 0.9));
    }
    if (changed) { lm.instanceMatrix.needsUpdate = true; if (lm.instanceColor) lm.instanceColor.needsUpdate = true; }
  }
}

function bez(c, t) {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t;
  return [a * c[0] + b * c[2] + d * c[4] + e * c[6], a * c[1] + b * c[3] + d * c[5] + e * c[7]];
}
function bezD(c, t) {
  const u = 1 - t;
  const x = 3 * u * u * (c[2] - c[0]) + 6 * u * t * (c[4] - c[2]) + 3 * t * t * (c[6] - c[4]);
  const z = 3 * u * u * (c[3] - c[1]) + 6 * u * t * (c[5] - c[3]) + 3 * t * t * (c[7] - c[5]);
  if (Math.abs(x) + Math.abs(z) < 1e-6) return [c[6] - c[0], c[7] - c[1]];
  return [x, z];
}
