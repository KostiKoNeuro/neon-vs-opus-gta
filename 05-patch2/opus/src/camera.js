// Camera modes: cinematic tour, mouse orbit, free flight, street-level walk.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { T } from './citydata.js';

// [position], [look target], street-level weight, hour of the day
const TOUR = [
  [[1250, 150, 1650], [450, 40, 300], 0, 16.6],
  [[860, 70, 1080], [700, 45, 720], 0, 17.1],
  [[620, 6, 593], [300, 3, 577], 1, 17.6],          // along the promenade
  [[380, 5, 595], [200, 12, 700], 1, 18.0],
  [[235, 45, 655], [200, 38, 740], 0, 18.5],        // the Sun Wheel
  [[284, 70, 170], [280, 10, -100], 0, 18.9],
  [[284, 6, 40], [280, 3, -180], 1, 19.3],          // down Sunspire Avenue as the lights come on
  [[284, 10, -150], [225, 120, -120], 1, 19.7],
  [[330, 250, -40], [225, 250, -120], 0, 20.3],
  [[260, 230, -330], [-150, 40, -200], 0, 21.0],
  [[-530, 7, -312], [-605, 25, -265], 1, 21.8],     // the piazza at night
  [[-680, 6, -312], [-560, 5, -240], 1, 22.5],
  [[-700, 80, -400], [-590, 35, -260], 0, 23.6],
  [[-860, 140, 40], [-800, 10, 520], 0, 29.4],      // dawn over the docks
  [[-720, 70, 520], [-860, 15, 660], 0, 30.2],
  [[-300, 40, 330], [0, 5, 290], 0, 31.4],
  [[-60, 7, 290], [260, 3, 292], 1, 32.4],          // morning rush on Marina Avenue
  [[-380, 240, 1050], [100, 60, 100], 0, 36.5],
  [[400, 220, 1500], [300, 40, 200], 0, 39.8],
];
const TOUR_SECONDS = 200;

export class CameraController {
  constructor(camera, dom, city) {
    this.camera = camera; this.dom = dom; this.city = city;
    this.mode = 'tour';
    this.tourT = 0;
    const P = TOUR.map(k => new THREE.Vector3(...k[0])), Tg = TOUR.map(k => new THREE.Vector3(...k[1]));
    this.pCurve = new THREE.CatmullRomCurve3(P, true, 'centripetal');
    this.tCurve = new THREE.CatmullRomCurve3(Tg, true, 'centripetal');
    this.lCurve = new THREE.CatmullRomCurve3(TOUR.map((k, i) => new THREE.Vector3(k[2], 0, i * 10)), true, 'catmullrom');
    this.orbit = new OrbitControls(camera, dom);
    this.orbit.enableDamping = true; this.orbit.dampingFactor = 0.08;
    this.orbit.maxPolarAngle = Math.PI * 0.495; this.orbit.minDistance = 15; this.orbit.maxDistance = 3500;
    this.orbit.enabled = false;
    this.yaw = 0; this.pitch = 0;
    this.keys = new Set();
    this.vel = new THREE.Vector3();
    this.buildHeightMap();
    this.lookTarget = new THREE.Vector3();
    this.listeners();
    this.onMode = () => {};
  }

  // coarse max-roof-height field so the camera never flies through buildings
  buildHeightMap() {
    const c = this.city, S = 8;
    this.hm = { x0: -1600, z0: -1500, S, W: Math.ceil(3400 / S), H: Math.ceil(2300 / S) };
    const a = new Float32Array(this.hm.W * this.hm.H);
    for (const b of c.buildings) {
      const top = (b.y || 0) + b.h + (b.crown ? 30 : 4);
      const i0 = Math.floor((b.x0 - this.hm.x0) / S), i1 = Math.floor((b.x1 - this.hm.x0) / S);
      const j0 = Math.floor((b.z0 - this.hm.z0) / S), j1 = Math.floor((b.z1 - this.hm.z0) / S);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (i >= 0 && j >= 0 && i < this.hm.W && j < this.hm.H) a[j * this.hm.W + i] = Math.max(a[j * this.hm.W + i], top);
    }
    const s = c.landmarks.sunspire;
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const ii = Math.floor((s.x - this.hm.x0) / S) + i, jj = Math.floor((s.z - this.hm.z0) / S) + j; a[jj * this.hm.W + ii] = 300; }
    this.hm.a = a;
  }
  clearance(x, z) {
    const h = this.hm, i = Math.floor((x - h.x0) / h.S), j = Math.floor((z - h.z0) / h.S);
    let m = Math.max(this.city.terrainHeight(x, z), 0);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = i + di, jj = j + dj;
      if (ii >= 0 && jj >= 0 && ii < h.W && jj < h.H) m = Math.max(m, h.a[jj * h.W + ii]);
    }
    return m;
  }

  clearanceCell(x, z) {
    const h = this.hm, i = Math.floor((x - h.x0) / h.S), j = Math.floor((z - h.z0) / h.S);
    let m = Math.max(this.city.terrainHeight(x, z), 0);
    if (i >= 0 && j >= 0 && i < h.W && j < h.H) m = Math.max(m, h.a[j * h.W + i]);
    return m;
  }
  // hour of the day along the tour (the tour is a time-lapse of a whole day)
  tourHour() {
    const N = TOUR.length, f = (this.tourT / TOUR_SECONDS) * N, i = Math.floor(f) % N, k = f - Math.floor(f);
    const h0 = TOUR[i][3], h1 = i + 1 < N ? TOUR[i + 1][3] : TOUR[0][3] + 24;
    return (h0 + (h1 - h0) * k) % 24;
  }

  listeners() {
    window.addEventListener('keydown', (e) => {
      if (e.target && e.target.tagName === 'INPUT') return;
      if (this.locked) return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (k === '1' || k === 't') this.setMode('tour');
      if (k === '2' || k === 'o') this.setMode('orbit');
      if (k === '3' || k === 'f') this.setMode('fly');
      if (k === '4' || k === 'g') this.setMode('walk');
      if ([' ', 'arrowup', 'arrowdown'].includes(k)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
    this.dragging = false;
    this.dom.addEventListener('pointerdown', (e) => {
      if (this.locked) return;
      if (this.mode === 'tour') { this.setMode('orbit'); }
      if (this.mode === 'fly' || this.mode === 'walk') {
        this.dragging = true; this.lx = e.clientX; this.ly = e.clientY;
        if (this.dom.requestPointerLock && e.button === 0) { try { const p = this.dom.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (_) { /* ignore */ } }
      }
    });
    window.addEventListener('pointerup', () => { this.dragging = false; });
    window.addEventListener('pointermove', (e) => {
      if (this.locked || (this.mode !== 'fly' && this.mode !== 'walk')) return;
      const locked = document.pointerLockElement === this.dom;
      if (!locked && !this.dragging) return;
      const dx = locked ? e.movementX : e.clientX - this.lx, dy = locked ? e.movementY : e.clientY - this.ly;
      this.lx = e.clientX; this.ly = e.clientY;
      this.yaw -= dx * 0.0025; this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0025, -1.45, 1.45);
    });
    this.dom.addEventListener('wheel', (e) => {
      if (this.locked) return;
      if (this.mode === 'tour') this.setMode('orbit');
      if (this.mode === 'fly') { this.flySpeed = THREE.MathUtils.clamp((this.flySpeed || 70) * (e.deltaY > 0 ? 0.85 : 1.18), 8, 600); }
    }, { passive: true });
  }

  setMode(m) {
    if (m === this.mode) return;
    const cam = this.camera;
    if (document.pointerLockElement && m !== 'fly' && m !== 'walk') document.exitPointerLock();
    this.orbit.enabled = m === 'orbit';
    if (m === 'orbit') {
      const dir = new THREE.Vector3(); cam.getWorldDirection(dir);
      const dist = THREE.MathUtils.clamp(cam.position.y / Math.max(0.2, -dir.y), 60, 900);
      this.orbit.target.copy(cam.position).addScaledVector(dir, Math.min(dist, 600));
      this.orbit.target.y = Math.max(0, Math.min(this.orbit.target.y, 120));
      this.orbit.update();
    }
    if (m === 'fly' || m === 'walk') {
      const e = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ');
      this.yaw = e.y; this.pitch = e.x;
    }
    if (m === 'walk') {
      // drop to the nearest street around the point we are looking at
      const dir = new THREE.Vector3(); cam.getWorldDirection(dir);
      const t = dir.y < -0.05 ? cam.position.clone().addScaledVector(dir, Math.min(cam.position.y / -dir.y, 1500)) : cam.position.clone();
      const p = this.findStreet(t.x, t.z);
      cam.position.set(p.x, this.city.groundHeight(p.x, p.z) + 1.7, p.z);
      this.pitch = 0.02;
      if (p.axis) this.yaw = p.axis === 'x' ? 0 : Math.PI / 2;
    }
    if (m === 'tour') {
      // continue the tour from the closest point
      let best = 0, bd = Infinity;
      for (let i = 0; i < 300; i++) { const d = this.pCurve.getPoint(i / 300).distanceTo(cam.position); if (d < bd) { bd = d; best = i / 300; } }
      this.tourT = best * TOUR_SECONDS;
      this.blend = 0;
      this.blendFrom = { p: cam.position.clone(), q: cam.quaternion.clone() };
    }
    this.mode = m;
    this.onMode(m);
  }

  findStreet(x, z) {
    let best = null, bd = Infinity;
    for (const e of this.city.edges) {
      if (e.bridge === 'suspension') continue;
      let px, pz;
      if (e.axis === 'x') { px = e.x0 + e.width / 2 + e.sidewalk / 2; pz = THREE.MathUtils.clamp(z, e.z0 + 6, e.z1 - 6); }
      else { pz = e.z0 + e.width / 2 + e.sidewalk / 2; px = THREE.MathUtils.clamp(x, e.x0 + 6, e.x1 - 6); }
      const d = Math.hypot(px - x, pz - z);
      if (d < bd) { bd = d; best = { x: px, z: pz, axis: e.axis }; }
    }
    return best || { x: 0, z: 300 };
  }

  walkable(x, z) {
    const v = this.city.cellAt(x, z);
    if (v === T.BUILDING || v === T.WATER || v === T.POOL) return false;
    if (v === T.VOID) { const h = this.city.terrainHeight(x, z); return h > -1.0 && h < 40; }
    return true;
  }

  update(dt) {
    const cam = this.camera;
    if (this.mode === 'game') return;
    dt = Math.min(dt, 0.1);
    if (this.mode === 'tour') {
      this.tourT = (this.tourT + dt) % TOUR_SECONDS;
      const u = this.tourT / TOUR_SECONDS;
      const p = this.pCurve.getPoint(u), t = this.tCurve.getPoint(u);
      const low = THREE.MathUtils.smoothstep(this.lCurve.getPoint(u).x, 0.05, 0.4);
      const minY = THREE.MathUtils.lerp(this.clearance(p.x, p.z) + 10, this.clearanceCell(p.x, p.z) + 2.5, low);
      if (p.y < minY) p.y = minY;
      this.smoothY = this.smoothY === undefined ? p.y : Math.max(p.y, this.smoothY + (p.y - this.smoothY) * Math.min(1, dt * 1.5));
      p.y = this.smoothY;
      cam.position.copy(p); cam.lookAt(t);
      if (this.blendFrom && this.blend < 1) {
        this.blend = Math.min(1, this.blend + dt / 2.5);
        const k = this.blend * this.blend * (3 - 2 * this.blend);
        const q = cam.quaternion.clone();
        cam.position.lerpVectors(this.blendFrom.p, p, k);
        cam.quaternion.slerpQuaternions(this.blendFrom.q, q, k);
      }
      this.lookTarget.copy(t);
    } else if (this.mode === 'orbit') {
      this.orbit.update();
      const minY = Math.max(this.city.terrainHeight(cam.position.x, cam.position.z), 0) + 3;
      if (cam.position.y < minY) cam.position.y = minY;
      this.lookTarget.copy(this.orbit.target);
    } else {
      const k = this.keys, fwd = new THREE.Vector3(), right = new THREE.Vector3();
      cam.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
      let ax = 0, az = 0, ay = 0;
      if (k.has('w') || k.has('arrowup')) az += 1;
      if (k.has('s') || k.has('arrowdown')) az -= 1;
      if (k.has('a') || k.has('arrowleft')) ax -= 1;
      if (k.has('d') || k.has('arrowright')) ax += 1;
      if (k.has('e') || k.has(' ')) ay += 1;
      if (k.has('q') || k.has('c')) ay -= 1;
      const fast = k.has('shift');
      if (this.mode === 'fly') {
        cam.getWorldDirection(fwd); right.crossVectors(fwd, cam.up).normalize();
        const sp = (this.flySpeed || 70) * (fast ? 3 : 1);
        const target = new THREE.Vector3().addScaledVector(fwd, az * sp).addScaledVector(right, ax * sp); target.y += ay * sp;
        this.vel.lerp(target, Math.min(1, dt * 4));
        cam.position.addScaledVector(this.vel, dt);
        const minY = this.clearance(cam.position.x, cam.position.z) + 2;
        if (cam.position.y < minY) cam.position.y += (minY - cam.position.y) * Math.min(1, dt * 6);
        cam.position.y = Math.min(cam.position.y, 2500);
      } else {
        fwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); right.set(-fwd.z, 0, fwd.x);
        const sp = fast ? 14 : 5;
        const mv = new THREE.Vector3().addScaledVector(fwd, az).addScaledVector(right, ax);
        if (mv.lengthSq() > 0) mv.normalize().multiplyScalar(sp * dt);
        const nx = cam.position.x + mv.x, nz = cam.position.z + mv.z;
        if (this.walkable(nx, nz)) { cam.position.x = nx; cam.position.z = nz; }
        else if (this.walkable(nx, cam.position.z)) cam.position.x = nx;
        else if (this.walkable(cam.position.x, nz)) cam.position.z = nz;
        const gy = this.city.groundHeight(cam.position.x, cam.position.z) + 1.7;
        cam.position.y += (gy - cam.position.y) * Math.min(1, dt * 10);
      }
      cam.getWorldDirection(fwd);
      this.lookTarget.copy(cam.position).addScaledVector(fwd, 60);
    }
    // adaptive near plane for depth precision
    const alt = cam.position.y - Math.max(0, this.city.terrainHeight(cam.position.x, cam.position.z));
    const near = THREE.MathUtils.clamp(alt * 0.04, 0.25, 6);
    if (Math.abs(near - cam.near) > 0.05) { cam.near = near; cam.updateProjectionMatrix(); }
  }
}
