// Street props and toys (stage 4): traffic cones and crates that fly when you
// hit them, car debris that breaks off in crashes, stop signs at quiet
// junctions, and stunt ramps. All instanced: one draw call per kind.
import * as THREE from 'three';
import { MODELS, propGeometry } from './models.js';
import { T } from '../citydata.js';

const KINDS = {
  cone: { size: 0.75, n: 420, r: 0.35, mass: 0.15 },
  box: { size: 1.1, n: 160, r: 0.6, mass: 0.5 },
  tire: { size: 0.7, n: 40, debris: true },
  bumper: { size: 1.7, n: 30, debris: true },
  door: { size: 1.2, n: 30, debris: true },
  plate: { size: 0.9, n: 40, debris: true },
  plateS: { size: 0.6, n: 40, debris: true },
  spoiler: { size: 1.3, n: 20, debris: true },
  stop: { size: 2.6, n: 260, sign: true },
  noparking: { size: 2.6, n: 120, sign: true },
};
const DEBRIS = ['tire', 'bumper', 'door', 'plate', 'plateS', 'spoiler'];

export class Props {
  constructor(game) {
    this.g = game; this.items = []; this.meshes = {};
    this.ok = MODELS.ready;
    this.group = new THREE.Group(); this.group.name = 'props'; game.scene.add(this.group);
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(1, 1, 1);
    if (this.ok) {
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1 });
      for (const [k, K] of Object.entries(KINDS)) {
        const geo = propGeometry(k, K.size); if (!geo) continue;
        const im = new THREE.InstancedMesh(geo, mat, K.n);
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; im.frustumCulled = false;
        im.castShadow = !K.sign; im.receiveShadow = true;
        this.group.add(im);
        this.meshes[k] = { im, K, list: [] };
      }
    }
    this.rampMeshes = [];
    this.rampMat = new THREE.MeshStandardMaterial({ map: rampTexture(), roughness: 0.6, metalness: 0.2 });
    this.place();
  }
  add(kind, x, z, h = 0, dyn = false) {
    const M = this.meshes[kind]; if (!M || M.list.length >= M.K.n) return null;
    const y = this.g.world.surface(x, z, 0);
    const it = { kind, x, y: y > 1e5 ? 0 : y, z, h, rx: 0, rz: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, dyn, life: -1, M, rest: !dyn };
    M.list.push(it); this.items.push(it); this.dirty = true;
    return it;
  }
  remove(it) { const L = it.M.list; L.splice(L.indexOf(it), 1); this.items.splice(this.items.indexOf(it), 1); this.dirty = true; }

  // stop signs on quiet corners, cone rows at road works, crates on the docks
  place() {
    if (!this.ok) return;
    const c = this.g.city, W = this.g.world;
    let k = 0;
    for (const n of c.nodes) {
      if (!n.junction || n.signal || n.degree < 3) continue;
      if ((k++ % 2) !== 0) continue;
      for (const [sx, sz] of [[1, 1], [-1, -1]]) {
        const x = n.x + sx * (n.hx + 1.0), z = n.z + sz * (n.hz + 1.0);
        if (c.cellAt(x, z) !== T.SIDEWALK) continue;
        const it = this.add(Math.random() < 0.7 ? 'stop' : 'noparking', x, z, Math.atan2(sx, sz) + Math.PI);
        if (it) W.addObstacle(x, z, 0.12);
      }
    }
    // road works: short cone rows along the kerb of some streets
    let rows = 0;
    for (const e of c.edges) {
      if (rows > 45 || e.type === 'alley' || e.bridge || e.length < 60) continue;
      if (((e.id * 7919) % 11) !== 0) continue;
      rows++;
      const off = e.width / 2 - 1.2, t0 = 0.35;
      for (let i = 0; i < 6; i++) {
        const t = t0 + i * 0.04;
        const x = e.axis === 'x' ? e.x0 + off : e.x0 + (e.x1 - e.x0) * t, z = e.axis === 'x' ? e.z0 + (e.z1 - e.z0) * t : e.z0 + off;
        if (c.cellAt(x, z) === T.ROAD) this.add('cone', x, z, Math.random() * 6);
      }
    }
    // crates on the docks and in lots
    for (let i = 0; i < 400 && this.meshes.box.list.length < 70; i++) {
      const x = -1150 + Math.random() * 900, z = 380 + Math.random() * 240;
      if (c.cellAt(x, z) !== T.DOCK) continue;
      const it = this.add('box', x, z, Math.random() * 6); if (!it) break;
      if (Math.random() < 0.4) { const b = this.add('box', x, z, it.h + 0.3); if (b) b.y += 1.1; }
    }
  }
  addRamp(x, z, h, len = 11, wid = 5.5, ht = 2.6) {
    const r = this.g.world.addRamp({ x, z, h, len, wid, ht });
    const geo = wedge(len, wid, ht);
    const m = new THREE.Mesh(geo, this.rampMat);
    m.position.set(x, r.base, z); m.rotation.y = h; m.castShadow = true; m.receiveShadow = true;
    this.group.add(m); this.rampMeshes.push(m);
    return r;
  }
  kickNear(car) {
    // cones and crates in the way of a car fly off
    const sp = car.speed; if (sp < 2) return 0;
    let hits = 0;
    for (const it of this.items) {
      if (it.M.K.sign || it.M.K.debris) continue;
      const dx = it.x - car.x, dz = it.z - car.z; if (Math.abs(dx) > 5 || Math.abs(dz) > 5) continue;
      const s = Math.sin(car.heading), c = Math.cos(car.heading), lz = dx * s + dz * c, lx = dx * c - dz * s;
      if (Math.abs(lz) < car.len / 2 + it.M.K.r && Math.abs(lx) < car.wid / 2 + it.M.K.r && it.y < car.y + 1.5) {
        it.dyn = true; it.rest = false; it.life = 25;
        const k = 1.15 + Math.random() * 0.3;
        it.vx = car.vx * k + (Math.random() - 0.5) * 3 + lx * 1.5; it.vz = car.vz * k + (Math.random() - 0.5) * 3; it.vy = 2.5 + sp * 0.18 * Math.random() + 1.5;
        it.wx = (Math.random() - 0.5) * 14; it.wy = (Math.random() - 0.5) * 8; it.wz = (Math.random() - 0.5) * 14;
        it.x += it.vx * 0.03; it.z += it.vz * 0.03;
        hits++;
        car.vx *= 1 - it.M.K.mass * 0.05; car.vz *= 1 - it.M.K.mass * 0.05;
      }
    }
    return hits;
  }
  debris(x, y, z, vx, vz, n) {
    for (let i = 0; i < n; i++) {
      const kind = DEBRIS[(Math.random() * DEBRIS.length) | 0];
      const M = this.meshes[kind]; if (!M) continue;
      if (M.list.length >= M.K.n) { const old = M.list.find(o => o.life >= 0); if (old) this.remove(old); else continue; }
      const it = this.add(kind, x + (Math.random() - 0.5) * 1.5, z + (Math.random() - 0.5) * 1.5, Math.random() * 6, true);
      if (!it) continue;
      it.y = y + 0.6; it.rest = false; it.life = 9;
      it.vx = vx * 0.6 + (Math.random() - 0.5) * 8; it.vz = vz * 0.6 + (Math.random() - 0.5) * 8; it.vy = 3 + Math.random() * 5;
      it.wx = (Math.random() - 0.5) * 16; it.wy = (Math.random() - 0.5) * 10; it.wz = (Math.random() - 0.5) * 16;
    }
  }
  clearToys() {
    for (const it of this.items.slice()) if (it.toy) this.remove(it);
  }
  update(dt, cars) {
    if (!this.ok) return;
    for (const car of cars) if (car.active && car.speed > 2) this.kickNear(car);
    const W = this.g.world;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (it.life >= 0) { it.life -= dt; if (it.life <= 0) { this.remove(it); continue; } }
      if (it.rest) continue;
      it.vy -= 20 * dt;
      const nx = it.x + it.vx * dt, nz = it.z + it.vz * dt;
      const g = W.surface(nx, nz, it.y);
      if (g > it.y + 0.6) { it.vx *= -0.4; it.vz *= -0.4; } else { it.x = nx; it.z = nz; }
      it.y += it.vy * dt;
      const g2 = W.surface(it.x, it.z, it.y);
      it.h += it.wy * dt; it.rx += it.wx * dt; it.rz += it.wz * dt;
      if (g2 < 1e5 && it.y <= g2) {
        it.y = g2;
        if (it.vy < -2) { it.vy = -it.vy * 0.3; it.vx *= 0.6; it.vz *= 0.6; it.wx *= 0.5; it.wz *= 0.5; }
        else {
          it.vy = 0; it.vx *= Math.exp(-dt * 5); it.vz *= Math.exp(-dt * 5);
          // settle upright-ish or on a side
          const tip = (a) => { const q = Math.round(a / (Math.PI / 2)) * (Math.PI / 2); return a + (q - a) * Math.min(1, dt * 8); };
          it.rx = tip(it.rx); it.rz = tip(it.rz); it.wx *= 0.8; it.wz *= 0.8; it.wy *= 0.9;
          if (Math.hypot(it.vx, it.vz) < 0.1) { it.rest = true; it.vx = it.vz = 0; }
        }
      }
      this.dirty = true;
    }
    // only props near the camera are drawn (re-culled twice a second)
    this.cullT = (this.cullT || 0) - dt;
    if (!this.dirty && this.cullT > 0) return;
    this.dirty = false; if (this.cullT <= 0) this.cullT = 0.5;
    const m4 = this.m4, q = this.q, e = this.e, p = this.p, s = this.s;
    const cam = this.g.camera.position, R2 = 170 * 170;
    for (const k in this.meshes) {
      const M = this.meshes[k];
      let n = 0;
      for (const it of M.list) {
        const dx = it.x - cam.x, dz = it.z - cam.z; if (dx * dx + dz * dz > R2) continue;
        e.set(it.rx, it.h, it.rz, 'YXZ'); q.setFromEuler(e); p.set(it.x, it.y, it.z); m4.compose(p, q, s); M.im.setMatrixAt(n++, m4);
      }
      M.im.count = n; M.im.instanceMatrix.needsUpdate = true;
    }
  }
}

function wedge(len, wid, ht) {
  const L = len / 2, Wd = wid / 2;
  // a ramp facing +z: low at -z, high at +z
  const P = [
    [-Wd, 0, -L], [Wd, 0, -L], [Wd, ht, L], [-Wd, ht, L],   // slope
    [-Wd, 0, L], [Wd, 0, L],                                   // back bottom
  ];
  const tri = [];
  const quad = (a, b, c, d, u) => { tri.push([a, b, c, u[0], u[1], u[2]], [a, c, d, u[0], u[2], u[3]]); };
  const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
  quad(0, 1, 2, 3, UV);
  quad(5, 4, 3, 2, [[0, 0], [1, 0], [1, 0.3], [0, 0.3]]);
  tri.push([1, 5, 2, [0, 0], [1, 0], [1, 0.3]], [0, 3, 4, [0, 0], [1, 0.3], [1, 0]]);
  const pos = [], uv = [];
  for (const t of tri) { for (let i = 0; i < 3; i++) { pos.push(...P[t[i]]); uv.push(...t[3 + i]); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
function rampTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#3a3f46'; x.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#f2c230' : '#1d1f22'; x.fillRect(0, i * 32, 128, 16); }
  x.fillStyle = '#f2c230'; x.fillRect(0, 0, 10, 256); x.fillRect(118, 0, 10, 256);
  x.fillStyle = 'rgba(255,255,255,0.08)'; for (let i = 0; i < 300; i++) x.fillRect(Math.random() * 128, Math.random() * 256, 2, 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
