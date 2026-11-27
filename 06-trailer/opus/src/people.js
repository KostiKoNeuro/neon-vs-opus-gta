// Pedestrians: walk the sidewalks around every block, wait at the kerb and
// cross on the walk phase, stroll the promenade and the piazza, sit on benches,
// chat in small groups and sunbathe on the beach. Legs and arms are animated in
// the vertex shader, so a thousand people cost one draw call.
//
// For later stages: people.list[] = {x, y, z, heading, speed, mode, ...}
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GeoBuilder } from './geo.js';
import { RNG } from './rng.js';
import { T, PLATE_TOP } from './citydata.js';

const SHIRTS = [0xe8553e, 0xf2c14e, 0x2f9c95, 0xf4f1e8, 0x3b6fb6, 0xe98aa1, 0x7cc36a, 0x2b2d33, 0xd9d4c7, 0x8c2f39, 0x5b7fa6, 0xf08a4b, 0x6b4e9b, 0xffffff, 0x9bb7c9, 0x46644c];
const PANTS = [0x2b3445, 0x3b3b40, 0xcdbfa3, 0x24324f, 0x6b5a48, 0x1d1d22, 0x8a8f94, 0x4a5a3a, 0xe8e2d2];
const SKIN = [0xf1c8a8, 0xe0ac86, 0xc68a62, 0x9c6644, 0x6e4630, 0xf5d5bd];
const DENS = [[0, 0.22], [3, 0.08], [5.5, 0.12], [7, 0.55], [8.5, 0.95], [11, 0.75], [13, 0.9], [16, 0.8], [18, 1.0], [20.5, 0.85], [22.5, 0.5], [24, 0.22]];
const curveAt = (c, h) => { for (let i = 0; i < c.length - 1; i++) if (h >= c[i][0] && h <= c[i + 1][0]) return c[i][1] + (c[i + 1][1] - c[i][1]) * (h - c[i][0]) / (c[i + 1][0] - c[i][0]); return c[0][1]; };

function personGeometry() {
  const parts = [];
  // aPart: 0 body, 1 left leg, 2 right leg, 3 left arm, 4 right arm. aSlot: 0 skin 1 shirt 2 pants 3 hair 4 shoes
  const add = (pt, slot, x0, y0, z0, x1, y1, z1) => {
    const G = new GeoBuilder(); G.box(x0, y0, z0, x1, y1, z1, [1, 1, 1], 1, true, true);
    const g = G.build(), n = g.attributes.position.count;
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(n).fill(pt), 1));
    g.setAttribute('aSlot', new THREE.Float32BufferAttribute(new Float32Array(n).fill(slot), 1));
    parts.push(g);
  };
  for (const [s, pt] of [[1, 1], [-1, 2]]) {
    add(pt, 2, s * 0.03, 0.08, -0.08, s * 0.17, 0.9, 0.08);
    add(pt, 4, s * 0.03, 0.0, -0.09, s * 0.17, 0.09, 0.13);
  }
  add(0, 2, -0.19, 0.86, -0.1, 0.19, 0.98, 0.1);       // hips
  add(0, 1, -0.2, 0.97, -0.11, 0.2, 1.45, 0.11);       // torso
  add(0, 0, -0.05, 1.45, -0.05, 0.05, 1.52, 0.05);      // neck
  add(0, 0, -0.1, 1.51, -0.11, 0.1, 1.74, 0.11);       // head
  add(0, 3, -0.11, 1.66, -0.13, 0.11, 1.78, 0.09);     // hair
  for (const [s, pt] of [[1, 3], [-1, 4]]) {
    add(pt, 1, s * 0.2, 1.12, -0.06, s * 0.29, 1.44, 0.06);
    add(pt, 0, s * 0.205, 0.86, -0.05, s * 0.285, 1.12, 0.05);
  }
  const g = mergeGeometries(parts);
  const n = g.attributes.position.count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  return g;
}

function personMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aPart; attribute float aSlot;
attribute vec3 iShirt; attribute vec3 iPants; attribute vec3 iSkin; attribute vec4 iAnim;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    float ph = iAnim.x, amp = iAnim.y;
    float ang = 0.0, piv = 0.0;
    bool sit = amp < -0.5;
    if (aPart > 0.5 && aPart < 2.5) { piv = 0.9; ang = sit ? -1.45 : sin(ph + (aPart > 1.5 ? 3.14159 : 0.0)) * amp * 0.6; }
    else if (aPart > 2.5) { piv = 1.42; ang = sit ? -0.35 : -sin(ph + (aPart > 3.5 ? 3.14159 : 0.0)) * amp * 0.5 + (amp < 0.05 ? 0.06 * sin(ph * 0.7 + aPart) : 0.0); }
    float yy = transformed.y - piv, zz = transformed.z;
    float c = cos(ang), s = sin(ang);
    transformed.y = yy * c - zz * s + piv;
    transformed.z = yy * s + zz * c;
    if (sit) transformed.y -= 0.43;
    else transformed.y += abs(sin(ph)) * 0.035 * amp;
    transformed.y *= iAnim.z;
  }`)
      .replace('#include <color_vertex>', `#include <color_vertex>
  {
    vec3 hair = vec3(0.16, 0.11, 0.07) * (0.5 + iAnim.w * 1.6);
    vec3 col = aSlot < 0.5 ? iSkin : aSlot < 1.5 ? iShirt : aSlot < 2.5 ? iPants : aSlot < 3.5 ? hair : vec3(0.08);
    vColor.xyz = col;
  }`);
  };
  return m;
}

export class People {
  constructor(city, scene, traffic, TX) {
    this.city = city; this.traffic = traffic;
    this.rng = new RNG(777);
    this.max = 1600;
    this.list = [];
    this.crossing = [];
    this.buildGraph();
    this.buildMesh(scene);
    this.buildAmbient();
    this.spawnInitial();
    this.frustum = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.sphere = new THREE.Sphere(new THREE.Vector3(), 2);
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0);
    this.rotX = new THREE.Quaternion();
    void TX;
  }

  // --------------------------------------------------------- sidewalk graph --
  buildGraph() {
    const { nodes, edges } = this.city;
    this.walkEdges = edges.filter(e => e.bridge !== 'suspension');
    for (const n of nodes) {
      n.arm = { n: null, s: null, w: null, e: null };
      for (const id of n.edges) {
        const e = edges[id]; if (e.bridge === 'suspension') continue;
        const o = nodes[e.a === n.id ? e.b : e.a];
        if (e.axis === 'x') n.arm[o.z > n.z ? 's' : 'n'] = e; else n.arm[o.x > n.x ? 'e' : 'w'] = e;
      }
    }
  }
  // kerb offset of a walker on edge e (distance from the road centreline)
  edgeOff(e, w) { const s = e.sidewalk; const lo = Math.min(1.05, s * 0.38), hi = Math.max(lo + 0.15, s - (e.type === 'alley' ? 0.6 : 1.75)); return e.width / 2 + lo + (hi - lo) * w.lat; }
  cornerPos(n, sx, sz, w) {
    const ox = n.hx + (n.sx ? Math.min(1.05, n.sx * 0.38) + 0.6 + w.lat * Math.max(0.15, n.sx - 2.4) : 0);
    const oz = n.hz + (n.sz ? Math.min(1.05, n.sz * 0.38) + 0.6 + w.lat * Math.max(0.15, n.sz - 2.4) : 0);
    return [n.x + sx * ox, n.z + sz * oz];
  }
  // plan the next leg from corner (sx, sz) of node n
  planFrom(w) {
    const n = this.city.nodes[w.node], sx = w.sx, sz = w.sz, r = this.rng;
    const opts = [];
    const ax = sx > 0 ? n.arm.e : n.arm.w, az = sz > 0 ? n.arm.s : n.arm.n;
    if (ax) opts.push({ k: 'alongX', e: ax, w: 3 });
    if (az) opts.push({ k: 'alongZ', e: az, w: 3 });
    // crossing the N-S arm on our side (walk in x), or the E-W arm (walk in z)
    const armNS = sz > 0 ? n.arm.s : n.arm.n, armEW = sx > 0 ? n.arm.e : n.arm.w;
    if (n.junction || !armNS) opts.push({ k: 'crossX', arm: armNS, w: armNS ? 1.2 : 0.6 });
    if (n.junction || !armEW) opts.push({ k: 'crossZ', arm: armEW, w: armEW ? 1.2 : 0.6 });
    // don't go straight back where we came from
    const f = opts.filter(o => !(o.k === w.lastK && o.e && o.e === w.lastE));
    const list = f.length ? f : opts;
    const tot = list.reduce((a, o) => a + o.w, 0);
    let x = r.next() * tot;
    for (const o of list) { x -= o.w; if (x <= 0) return o; }
    return list[0];
  }
  startLeg(w) {
    const { nodes } = this.city, n = nodes[w.node];
    const o = this.planFrom(w);
    w.lastK = o.k; w.lastE = o.e || null;
    const [cx, cz] = this.cornerPos(n, w.sx, w.sz, w);
    w.pts = [];
    if (o.k === 'alongX' || o.k === 'alongZ') {
      const e = o.e, m = nodes[e.a === n.id ? e.b : e.a];
      const nsx = o.k === 'alongX' ? -w.sx : w.sx, nsz = o.k === 'alongZ' ? -w.sz : w.sz;
      // keep to the right-hand half of the sidewalk
      const off = this.edgeOff(e, w);
      if (e.axis === 'x') {   // N-S road: sidewalk at x = c + sx*off
        const x = e.x0 + w.sx * off, z0 = n.z + w.sz * (n.hz + 1.2), z1 = m.z - w.sz * (m.hz + 1.2);
        w.pts.push([x, z0], [x, z1]);
      } else {
        const z = e.z0 + w.sz * off, x0 = n.x + w.sx * (n.hx + 1.2), x1 = m.x - w.sx * (m.hx + 1.2);
        w.pts.push([x0, z], [x1, z]);
      }
      const nn = { node: m.id, sx: nsx, sz: nsz };
      w.pts.push(this.cornerPos(m, nsx, nsz, w));
      w.after = nn; w.cross = null;
    } else {
      const nsx = o.k === 'crossX' ? -w.sx : w.sx, nsz = o.k === 'crossZ' ? -w.sz : w.sz;
      const target = this.cornerPos(n, nsx, nsz, w);
      // cross straight: keep the coordinate along the road
      if (o.k === 'crossX') target[1] = cz; else target[0] = cx;
      w.pts.push(target);
      w.after = { node: n.id, sx: nsx, sz: nsz, fixX: o.k === 'crossZ', fixZ: o.k === 'crossX' };
      w.cross = o.arm ? { node: n, roadAxis: o.k === 'crossX' ? 'x' : 'z', x: (cx + target[0]) / 2, z: (cz + target[1]) / 2 } : null;
    }
    w.pi = 0;
    w.mode = w.cross ? 'wait' : 'walk';
    w.waitT = 0;
  }
  canCross(w) {
    const c = w.cross, n = c.node, tr = this.traffic;
    if (n.signal) {
      const other = c.roadAxis === 'x' ? 'z' : 'x';
      return tr.lightState(n, c.roadAxis) === 'R' && tr.lightState(n, other) === 'G' && tr.greenLeft(n, other) > 7;
    }
    // unsignalled: look for cars
    let ok = true;
    tr.hash.query(c.x, c.z, 22, (o) => { if (o.kind === 'car' && o.speed > 0.5 && Math.hypot(o.x - c.x, o.z - c.z) < 20) ok = false; if (o.kind === 'car' && Math.hypot(o.x - c.x, o.z - c.z) < 7) ok = false; });
    return ok;
  }

  // ------------------------------------------------------------------ mesh --
  buildMesh(scene) {
    const geo = personGeometry();
    const N = this.max;
    const mk = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * n), n); return a; };
    this.aShirt = mk(3); this.aPants = mk(3); this.aSkin = mk(3); this.aAnim = mk(4);
    this.aAnim.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iShirt', this.aShirt); geo.setAttribute('iPants', this.aPants); geo.setAttribute('iSkin', this.aSkin); geo.setAttribute('iAnim', this.aAnim);
    this.mesh = new THREE.InstancedMesh(geo, personMaterial(), N);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.count = 0; this.mesh.name = 'people';
    scene.add(this.mesh);
    // contact shadows
    const c2 = document.createElement('canvas'); c2.width = c2.height = 32; const m = c2.getContext('2d');
    const g = m.createRadialGradient(16, 16, 2, 16, 16, 16); g.addColorStop(0, 'rgba(0,0,0,0.7)'); g.addColorStop(1, 'rgba(0,0,0,0)'); m.fillStyle = g; m.fillRect(0, 0, 32, 32);
    const tex = new THREE.CanvasTexture(c2);
    this.blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.5 }), N);
    this.blobs.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.blobs.frustumCulled = false; this.blobs.count = 0; this.blobs.renderOrder = 1;
    scene.add(this.blobs);
  }

  // --------------------------------------------- ambient life: plazas, beach --
  buildAmbient() {
    const c = this.city, L = c.landmarks, r = this.rng;
    this.zones = [];
    const ok = (x, z) => { const v = c.cellAt(x, z); return v === T.PLAZA || v === T.PROMENADE || v === T.PIER || v === T.SIDEWALK || v === T.PARK || v === T.DOCK; };
    // stroll zones: rectangles where people wander between random points
    this.zones.push({ name: 'piazza', x0: L.oldPlaza.x0 + 4, x1: L.oldPlaza.x1 - 4, z0: L.oldPlaza.z0 + 4, z1: L.oldPlaza.z1 - 4, n: 70, ok, night: 1.0 });
    this.zones.push({ name: 'spire', x0: L.spirePlaza.x0 + 3, x1: L.spirePlaza.x1 - 3, z0: L.spirePlaza.z0 + 3, z1: L.spirePlaza.z1 - 3, n: 40, ok, night: 0.6 });
    this.zones.push({ name: 'promenade', x0: -150, x1: 1440, z0: 563, z1: 582, n: 220, ok, night: 1.0, alongX: true });
    this.zones.push({ name: 'park', x0: L.park.x0 + 4, x1: L.park.x1 - 4, z0: L.park.z0 + 4, z1: L.park.z1 - 4, n: 60, ok: (x, z) => { const v = c.cellAt(x, z); return v === T.PLAZA || v === T.PARK; }, night: 0.25 });
    this.zones.push({ name: 'pier', x0: L.wheelPier.x0 + 3, x1: L.wheelPier.x1 - 3, z0: L.wheelPier.z0 + 4, z1: L.wheelPier.z1 - 40, n: 26, ok: (x, z) => c.cellAt(x, z) === T.PIER, night: 0.9, y: 0.6 });
    this.zones.push({ name: 'quay', x0: -1190, x1: -280, z0: 618, z1: 636, n: 30, ok, night: 0.3 });
    // beach: standing, walking to the water and lying in the sun (daytime)
    this.zones.push({ name: 'beach', x0: -120, x1: 1420, z0: 596, z1: 640, n: 150, ok: (x, z) => { const h = c.terrainHeight(x, z); return c.cellAt(x, z) === T.VOID && h > -1.2 && h < 1.5 && z < c.shoreZ(x) - 6 && Math.abs(x - 700) > 25 && Math.abs(x - 200) > 16; }, night: 0.05, beach: true });
    // benches (same spots as the stage-1 furniture)
    this.benches = [];
    for (let x = -140; x < 1450; x += 17) if (Math.abs(x - 700) > 20 && Math.abs(x - 200) > 16) this.benches.push([x + 8.5, 582, 0]);
    const P = L.oldPlaza;
    for (let x = P.x0 + 14; x < P.x1 - 10; x += 12) for (const z of [P.z0 + 12, P.z1 - 12]) if (c.cellAt(x, z) === T.PLAZA) this.benches.push([x, z, z < (P.z0 + P.z1) / 2 ? Math.PI : 0]);
    void r;
  }

  spawnInitial() {
    const r = this.rng;
    // sitters on benches (two per bench sometimes)
    for (const b of this.benches) {
      if (r.next() < 0.45) continue;
      const n = r.next() < 0.4 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const off = n === 2 ? (k ? 0.45 : -0.45) : r.range(-0.4, 0.4);
        const ca = Math.cos(b[2]), sa = Math.sin(b[2]);
        // bench seat faces +z rotated by b[2]; people face away from the backrest
        this.add({ kind: 'ped', mode: 'sit', x: b[0] + ca * off, z: b[1] - sa * off + Math.cos(b[2]) * 0.05, y: PLATE_TOP, heading: b[2], speed: 0, zone: null, night: 0.6 });
      }
    }
    // chatting groups in the piazza and on the promenade
    const groups = [[this.zones[0], 9], [this.zones[2], 12], [this.zones[1], 4], [this.zones[3], 4]];
    for (const [z, n] of groups) for (let g = 0; g < n; g++) {
      const c = this.randomIn(z); if (!c) continue;
      const m = r.int(2, 4);
      for (let k = 0; k < m; k++) {
        const a = k / m * Math.PI * 2 + r.next();
        const x = c[0] + Math.cos(a) * 0.75, zz = c[1] + Math.sin(a) * 0.75;
        this.add({ kind: 'ped', mode: 'idle', x, z: zz, y: z.y || PLATE_TOP, heading: Math.atan2(c[0] - x, c[1] - zz), speed: 0, zone: z, night: z.night, chat: true });
      }
    }
    // wanderers in zones
    for (const z of this.zones) for (let i = 0; i < z.n; i++) {
      const p = this.randomIn(z); if (!p) continue;
      const w = this.add({ kind: 'ped', mode: 'stroll', x: p[0], z: p[1], y: z.y || PLATE_TOP, heading: r.next() * 6.28, speed: 0, zone: z, night: z.night });
      if (z.beach && r.next() < 0.4) { w.mode = 'lie'; w.heading = r.next() * 6.28; }
      else this.pickStrollTarget(w);
    }
    // sidewalk walkers fill the rest
    this.walkerStart = this.list.length;
    while (this.list.length < this.max) {
      const w = this.add({ kind: 'ped', mode: 'walk', x: 0, z: 0, y: PLATE_TOP, heading: 0, speed: 0, zone: null, night: 0.5 });
      this.placeWalker(w, null);
    }
  }
  add(w) {
    const r = this.rng;
    w.i = this.list.length; w.active = true;
    w.pace = r.range(1.05, 1.55); w.lat = r.next(); w.phase = r.next() * 6.28;
    w.scale = r.range(0.9, 1.08) * (r.next() < 0.08 ? 0.72 : 1);   // a few children
    if (w.scale < 0.8) w.pace *= 0.85;
    w.hairShade = r.next(); w.seed = r.next();
    const col = new THREE.Color(), cs = [];
    col.setHex(SHIRTS[(r.next() * SHIRTS.length) | 0]); cs.push(col.r, col.g, col.b);
    col.setHex(PANTS[(r.next() * PANTS.length) | 0]); cs.push(col.r, col.g, col.b);
    col.setHex(SKIN[(r.next() * SKIN.length) | 0]); cs.push(col.r, col.g, col.b);
    w.cs = cs;
    w.wid = 0.6; w.len = 0.6;
    this.list.push(w);
    return w;
  }
  randomIn(z) {
    for (let k = 0; k < 20; k++) {
      const x = this.rng.range(z.x0, z.x1), zz = this.rng.range(z.z0, z.z1);
      if (z.ok(x, zz)) return [x, zz];
    }
    return null;
  }
  pickStrollTarget(w) {
    const z = w.zone, r = this.rng;
    let t = null;
    for (let k = 0; k < 6 && !t; k++) {
      let c;
      if (z.alongX) c = [w.x + r.range(-60, 60), r.range(z.z0, z.z1)];
      else if (z.beach) c = [w.x + r.range(-25, 25), r.range(z.z0, z.z1)];
      else c = [r.range(z.x0, z.x1), r.range(z.z0, z.z1)];
      c[0] = Math.min(z.x1, Math.max(z.x0, c[0]));
      // straight path must stay on walkable ground
      let fine = z.ok(c[0], c[1]);
      const d = Math.hypot(c[0] - w.x, c[1] - w.z);
      for (let s = 1; fine && s < d; s += 1.5) if (!z.ok(w.x + (c[0] - w.x) * s / d, w.z + (c[1] - w.z) * s / d)) fine = false;
      if (fine) t = c;
    }
    if (!t) { w.mode = 'idle'; w.idleT = r.range(2, 6); return; }
    w.pts = [t]; w.pi = 0; w.mode = 'stroll';
  }
  placeWalker(w, cam) {
    const { nodes } = this.city, r = this.rng;
    for (let k = 0; k < 8; k++) {
      const e = this.near && this.near.length ? this.near[(r.next() * this.near.length) | 0] : this.walkEdges[(r.next() * this.walkEdges.length) | 0];
      const side = r.next() < 0.5 ? 1 : -1, dir = r.next() < 0.5 ? 1 : -1;
      const n = nodes[dir > 0 ? e.a : e.b];
      // corner of n on that side, heading towards the other node
      let sx, sz;
      if (e.axis === 'x') { sx = side; sz = dir; } else { sx = dir; sz = side; }
      w.node = n.id; w.sx = sx; w.sz = sz; w.lastK = null; w.lastE = null;
      // force an along-edge leg on e
      w.pts = [];
      const m = nodes[dir > 0 ? e.b : e.a];
      const off = this.edgeOff(e, w);
      const t = r.range(0.1, 0.9);
      let px, pz, ex, ez;
      if (e.axis === 'x') { px = e.x0 + sx * off; ex = px; pz = n.z + (m.z - n.z) * t; ez = m.z - sz * (m.hz + 1.2); }
      else { pz = e.z0 + sz * off; ez = pz; px = n.x + (m.x - n.x) * t; ex = m.x - sx * (m.hx + 1.2); }
      if (cam) {
        const d = Math.hypot(px - cam.position.x, pz - cam.position.z);
        if (d > this.radius || d < 30 || (this.visible(px, pz) && d < Math.max(110, this.radius * 0.7))) continue;
      }
      w.x = px; w.z = pz; w.y = PLATE_TOP;
      const nsx = e.axis === 'z' ? -sx : sx, nsz = e.axis === 'x' ? -sz : sz;
      w.pts = [[ex, ez], this.cornerPos(m, nsx, nsz, w)];
      w.after = { node: m.id, sx: nsx, sz: nsz }; w.cross = null; w.pi = 0; w.mode = 'walk';
      w.lastK = e.axis === 'x' ? 'alongZ' : 'alongX'; w.lastE = e;
      w.active = true;
      return true;
    }
    w.active = false;
    return false;
  }
  visible(x, z) { this.sphere.center.set(x, 1, z); this.sphere.radius = 2; return this.frustum.intersectsSphere(this.sphere); }

  // ---------------------------------------------------------------- update --
  update(dt, cam, tod) {
    dt = Math.min(dt, 0.05);
    this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.pm);
    const hour = tod ? tod.hour : 12, dens = curveAt(DENS, hour) * (this.densK ?? 1);
    const dayLight = tod ? 1 - tod.night : 1;
    this.crossing.length = 0;
    const r = this.rng;
    const cpx = cam.position.x, cpz = cam.position.z;
    let respawns = 10;
    this.time = (this.time || 0) + dt;
    if (!this.near || this.time - this.nearT > 0.5) {
      this.nearT = this.time;
      this.radius = Math.min(800, Math.max(170, 120 + Math.max(0, cam.position.y) * 2.2));
      const R = this.radius;
      this.near = this.walkEdges.filter(e => { const x = Math.min(Math.max(cpx, Math.min(e.x0, e.x1)), Math.max(e.x0, e.x1)), z = Math.min(Math.max(cpz, Math.min(e.z0, e.z1)), Math.max(e.z0, e.z1)); return Math.hypot(x - cpx, z - cpz) < R; });
    }
    for (const w of this.list) {
      // who is out at this hour? (decided per person, changes only off-screen)
      const want = w.seed < dens * (w.zone && w.zone.beach ? dayLight * dayLight : 1) * (w.zone ? (0.4 + 0.6 * (1 - (tod ? tod.night : 0)) + (tod ? tod.night : 0) * w.night) : 1);
      if (want !== w.active && w.mode !== 'knock' && w.mode !== 'down' && w.mode !== 'flee') {
        const d = Math.abs(w.x - cpx) + Math.abs(w.z - cpz);
        if (d > 160 || !this.visible(w.x, w.z)) {
          if (want && w.mode === 'walk' && w.zone === null && respawns-- > 0) { w.active = this.placeWalker(w, cam); }
          else if (!want) w.active = false;
          else if (w.zone || w.mode === 'sit') w.active = true;
        }
      }
      if (w.active && w.zone === null && w.mode !== 'sit' && respawns > 0) {
        const d = Math.hypot(w.x - cpx, w.z - cpz);
        if (d > this.radius * 1.3 && (d > this.radius * 2 || !this.visible(w.x, w.z))) { respawns--; this.placeWalker(w, cam); }
      }
      if (!w.active) continue;
      this.stepPerson(w, dt, r);
      if (w.onRoad) this.crossing.push(w);
    }
    this.camPos = cam.position;
    this.render(tod);
  }

  // game hooks: knock a person over / make them run away from a point
  knock(w, vx, vz, vy) { w.mode = 'knock'; w.vx = vx; w.vz = vz; w.vy = vy; w.y = w.y || PLATE_TOP; w.downT = 0; w.speed = 0; w.heading = Math.atan2(vx, vz) + Math.PI; }
  scare(x, z, r, dur = 6) {
    for (const w of this.list) {
      if (!w.active || w.mode === 'knock' || w.mode === 'down') continue;
      const dx = w.x - x, dz = w.z - z, d2 = dx * dx + dz * dz;
      if (d2 > r * r) continue;
      if (w.mode === 'lie' || w.mode === 'sit') { w.y = PLATE_TOP; }
      w.mode = 'flee'; w.fleeT = dur * (0.7 + 0.6 * this.rng.next()); w.heading = Math.atan2(dx, dz) + (this.rng.next() - 0.5) * 0.8;
    }
  }
  walkOk(x, z) { const v = this.city.cellAt(x, z); return v !== T.BUILDING && v !== T.WATER && v !== T.POOL && !(v === T.VOID && this.city.terrainHeight(x, z) < -1); }
  stepPerson(w, dt, r) {
    w.onRoad = false;
    if (w.mode === 'knock') {
      w.vy -= 22 * dt; w.x += w.vx * dt; w.z += w.vz * dt; w.y += w.vy * dt;
      const g = this.city.groundHeight(w.x, w.z);
      if (!this.walkOk(w.x, w.z)) { w.x -= w.vx * dt; w.z -= w.vz * dt; w.vx *= -0.3; w.vz *= -0.3; }
      if (w.y <= g && w.vy < 0) { w.y = g; w.vy = 0; w.vx *= 0.5; w.vz *= 0.5; if (Math.hypot(w.vx, w.vz) < 1) w.mode = 'down'; }
      w.phase += dt * 10; return;
    }
    if (w.mode === 'down') {
      w.downT += dt;
      if (w.downT > 30 && !this.visible(w.x, w.z)) { w.y = PLATE_TOP; if (w.zone) { w.mode = 'idle'; w.idleT = 1; w.chat = false; } else { w.active = false; w.mode = 'walk'; } }
      return;
    }
    if (w.mode === 'flee') {
      w.fleeT -= dt;
      const sp = 5.2 * w.scale, nx = w.x + Math.sin(w.heading) * sp * dt, nz = w.z + Math.cos(w.heading) * sp * dt;
      if (this.walkOk(nx, nz)) { w.x = nx; w.z = nz; } else w.heading += 1.6 + r.next();
      w.speed = sp; w.phase += sp * dt / (0.68 * w.scale) * Math.PI;
      w.onRoad = this.city.cellAt(w.x, w.z) === T.ROAD;
      if (w.fleeT <= 0) {
        if (w.zone) { w.y = w.zone.y || PLATE_TOP; this.pickStrollTarget(w); }
        else if (!this.visible(w.x, w.z)) { w.active = false; w.mode = 'walk'; }
        else w.fleeT = 1.5;
      }
      return;
    }
    if (w.mode === 'sit' || w.mode === 'lie') { w.speed = 0; w.phase += dt * 0.5; return; }
    if (w.mode === 'idle') {
      w.speed = 0; w.phase += dt * (w.chat ? 2.2 : 0.8);
      if (!w.chat) { w.idleT -= dt; if (w.idleT <= 0) { if (w.zone) this.pickStrollTarget(w); else w.mode = 'walk'; } }
      return;
    }
    if (w.mode === 'wait') {
      w.speed = 0; w.phase += dt * 0.6; w.waitT += dt;
      if (this.canCross(w) || (w.waitT > 70 && !w.cross.node.signal)) w.mode = 'walk';
      return;
    }
    const tgt = w.pts && w.pts[w.pi];
    if (!tgt) { if (w.zone) this.pickStrollTarget(w); else w.active = false; return; }
    const dx = tgt[0] - w.x, dz = tgt[1] - w.z, d = Math.hypot(dx, dz);
    let sp = w.pace * (w.mode === 'stroll' ? 0.72 : 1);
    if (w.cross) { w.onRoad = true; sp *= 1.3; }
    // gentle turning
    if (d > 0.05) {
      const th = Math.atan2(dx, dz);
      let da = th - w.heading; da = Math.atan2(Math.sin(da), Math.cos(da));
      w.heading += da * Math.min(1, dt * 8);
    }
    const step = Math.min(d, sp * dt);
    if (d > 1e-4) { w.x += dx / d * step; w.z += dz / d * step; }
    w.speed = sp;
    w.phase += step / (0.68 * w.scale) * Math.PI;
    if (d < 0.08) {
      w.pi++;
      if (w.pi >= w.pts.length) {
        if (w.mode === 'stroll') {
          if (r.next() < 0.35) { w.mode = 'idle'; w.idleT = r.range(2, 9); } else this.pickStrollTarget(w);
        } else {
          const a = w.after; w.node = a.node; w.sx = a.sx; w.sz = a.sz;
          this.startLeg(w);
        }
      }
    }
  }

  render(tod) {
    const m4 = this.m4, q = this.q, p = this.p, s = this.s, up = this.up;
    const A = this.aAnim.array;
    let n = 0;
    const cR2 = this.cullR ? this.cullR * this.cullR : 0, cpos = this.camPos;
    for (const w of this.list) {
      if (!w.active) continue;
      if (cR2 && cpos) { const dx = w.x - cpos.x, dz = w.z - cpos.z; if (dx * dx + dz * dz > cR2) continue; }
      if (w.mode === 'lie' || w.mode === 'down' || w.mode === 'knock') {
        q.setFromAxisAngle(up, w.heading); this.rotX.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2); q.multiply(this.rotX);
        p.set(w.x, (w.mode === 'lie' ? (w.y || PLATE_TOP) : w.y) + 0.12, w.z);
      } else { q.setFromAxisAngle(up, w.heading); p.set(w.x, w.y || PLATE_TOP, w.z); }
      if (w.hi) s.set(0, 0, 0); else s.set(w.scale, w.scale, w.scale);
      m4.compose(p, q, s);
      this.mesh.setMatrixAt(n, m4);
      // copy per-person colours into slot n (people keep their look while active)
      const cs = w.cs, SA = this.aShirt.array, PA = this.aPants.array, KA = this.aSkin.array, o3 = n * 3;
      SA[o3] = cs[0]; SA[o3 + 1] = cs[1]; SA[o3 + 2] = cs[2]; PA[o3] = cs[3]; PA[o3 + 1] = cs[4]; PA[o3 + 2] = cs[5]; KA[o3] = cs[6]; KA[o3 + 1] = cs[7]; KA[o3 + 2] = cs[8];
      const amp = w.mode === 'sit' ? -1 : w.mode === 'knock' || w.mode === 'down' ? 0.25 : w.speed > 0.1 ? Math.min(1, w.speed / 1.3) : 0;
      A[n * 4] = w.phase; A[n * 4 + 1] = amp; A[n * 4 + 2] = 1; A[n * 4 + 3] = w.hairShade;
      p.y = (w.y || PLATE_TOP) + 0.02; s.set(w.mode === 'lie' || w.mode === 'down' ? 1.2 : 1, 1, w.mode === 'lie' ? 2.2 : 1);
      m4.compose(p, q.setFromAxisAngle(up, w.heading), s); this.blobs.setMatrixAt(n, m4);
      n++;
    }
    this.mesh.count = n; this.blobs.count = n;
    this.mesh.instanceMatrix.needsUpdate = true; this.blobs.instanceMatrix.needsUpdate = true;
    this.aAnim.needsUpdate = true; this.aShirt.needsUpdate = true; this.aPants.needsUpdate = true; this.aSkin.needsUpdate = true;
    this.blobs.material.opacity = 0.5 - 0.25 * (tod ? tod.night : 0);
    this.activeCount = n;
  }
}
