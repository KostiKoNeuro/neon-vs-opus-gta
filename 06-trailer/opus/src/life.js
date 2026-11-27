// Small things that make the sky and the bay alive: gull flocks over the
// harbour and the beach, an airliner crossing with blinking lights, and a
// fireworks show over Vesper Bay every night from 21:00 to 23:00.
import * as THREE from 'three';
import { RNG } from './rng.js';

const FW_COLORS = [[1, 0.45, 0.2], [1, 0.85, 0.35], [0.4, 0.8, 1], [1, 0.35, 0.65], [0.55, 1, 0.5], [1, 1, 1], [0.75, 0.5, 1]];

export class Life {
  constructor(city, scene, TX) {
    this.rng = new RNG(4711);
    this.group = new THREE.Group(); this.group.name = 'life';
    scene.add(this.group);
    this.buildGulls();
    this.buildPlane(TX);
    this.buildFireworks(TX);
    void city;
  }

  // ---------------------------------------------------------------- gulls --
  buildGulls() {
    const wing = new THREE.BufferGeometry();
    // one wing: triangle from the body out to the tip (local +x), flat in xz
    wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.25, 0, 0, -0.25, 0.95, 0, -0.1, 0, 0, 0.25, 0.95, 0, -0.1, 0, 0, -0.25], 3));
    wing.computeVertexNormals();
    const mat = new THREE.MeshLambertMaterial({ color: 0xf4f2ee, side: THREE.DoubleSide });
    const N = 54;
    this.wingL = new THREE.InstancedMesh(wing, mat, N); this.wingR = new THREE.InstancedMesh(wing, mat, N);
    const body = new THREE.InstancedMesh(new THREE.ConeGeometry(0.12, 0.7, 4).rotateX(Math.PI / 2), mat, N);
    for (const m of [this.wingL, this.wingR, body]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(m); }
    this.gullBody = body;
    const flocks = [
      { x: -760, z: 700, r: 70, y: 32, n: 18 },   // over the docks and the freighter
      { x: 300, z: 640, r: 90, y: 26, n: 20 },    // over the beach and the Sun Wheel pier
      { x: 700, z: 1150, r: 60, y: 48, n: 16 },   // around the lighthouse
    ];
    this.gulls = [];
    for (const f of flocks) for (let i = 0; i < f.n; i++) {
      this.gulls.push({ f, a: this.rng.next() * 6.28, r: f.r * this.rng.range(0.5, 1.3), y: f.y + this.rng.range(-8, 12), sp: this.rng.range(0.12, 0.22) * (this.rng.next() < 0.3 ? -1 : 1), ph: this.rng.next() * 6.28, wob: this.rng.range(0.3, 1.0), s: this.rng.range(0.9, 1.25) });
    }
  }

  // ---------------------------------------------------------------- plane --
  buildPlane(TX) {
    const g = new THREE.Group();
    const white = new THREE.MeshLambertMaterial({ color: 0xe8e8ea });
    const fus = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 36, 8).rotateX(Math.PI / 2), white);
    const wings = new THREE.Mesh(new THREE.BoxGeometry(34, 0.5, 5), white); wings.position.z = 1;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(12, 0.4, 3), white); tail.position.z = -15;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6, 4), white); fin.position.set(0, 3, -15);
    g.add(fus, wings, tail, fin);
    const mk = (c, s) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.set(s, s, s); g.add(sp); return sp; };
    this.navR = mk(0xff3020, 16); this.navR.position.set(-17, 0, 1);
    this.navG = mk(0x30ff60, 16); this.navG.position.set(17, 0, 1);
    this.strobe = mk(0xffffff, 26); this.strobe.position.set(0, -2, 0);
    this.plane = g; this.group.add(g);
    this.planeT = 30;
  }

  // ------------------------------------------------------------ fireworks --
  buildFireworks(TX) {
    const N = 4000;
    this.fwN = N;
    const geo = new THREE.BufferGeometry();
    this.fwPos = new Float32Array(N * 3); this.fwCol = new Float32Array(N * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.fwPos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.fwCol, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    this.fw = new THREE.Points(geo, new THREE.PointsMaterial({ map: TX.glow, size: 9, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.fw.frustumCulled = false; this.fw.renderOrder = 5;
    this.group.add(this.fw);
    this.parts = [];     // {x,y,z,vx,vy,vz,life,max,c,rocket}
    this.fwTimer = 0;
    this.flash = 0;
  }
  launch() {
    const r = this.rng;
    const x = r.range(-150, 750), z = r.range(820, 980);
    this.parts.push({ x, y: 0, z, vx: r.range(-4, 4), vy: r.range(62, 78), vz: r.range(-4, 4), life: 0, max: r.range(2.4, 3.1), c: [1, 0.8, 0.5], rocket: true, kind: r.int(0, 2) });
  }
  burst(p) {
    const r = this.rng, c = FW_COLORS[r.int(0, FW_COLORS.length - 1)], c2 = r.next() < 0.4 ? FW_COLORS[r.int(0, FW_COLORS.length - 1)] : c;
    const n = p.kind === 2 ? 90 : 170, sp = r.range(26, 38);
    for (let i = 0; i < n && this.parts.length < this.fwN - 10; i++) {
      // uniform directions on a sphere (ring for kind 1)
      let dx, dy, dz;
      if (p.kind === 1) { const a = i / n * Math.PI * 2; dx = Math.cos(a); dy = Math.sin(a) * 0.35 + 0.1; dz = Math.sin(a); }
      else { const u = r.next() * 2 - 1, a = r.next() * Math.PI * 2, s = Math.sqrt(1 - u * u); dx = s * Math.cos(a); dy = u; dz = s * Math.sin(a); }
      const v = sp * (p.kind === 2 ? r.range(0.3, 1) : r.range(0.85, 1.05));
      this.parts.push({ x: p.x, y: p.y, z: p.z, vx: dx * v, vy: dy * v, vz: dz * v, life: 0, max: r.range(2.0, 3.2), c: i % 2 ? c : c2, rocket: false, glitter: p.kind === 2 });
    }
    this.flash = 1;
  }

  update(dt, time, cam, tod) {
    dt = Math.min(dt, 0.05);
    const hour = tod ? tod.hour : 12, night = tod ? tod.night : 0;
    // gulls
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), e = new THREE.Euler(0, 0, 0, 'YXZ');
    this.gulls.forEach((g, i) => {
      g.a += g.sp * dt;
      const x = g.f.x + Math.cos(g.a) * g.r + Math.sin(time * 0.3 + g.ph) * 6, z = g.f.z + Math.sin(g.a) * g.r * 0.7;
      const y = g.y + Math.sin(time * 0.5 + g.ph) * 3 * g.wob;
      const head = Math.atan2(-Math.sin(g.a) * g.r * Math.sign(g.sp), Math.cos(g.a) * g.r * 0.7 * Math.sign(g.sp));
      const flap = Math.sin(time * 7 + g.ph) * 0.55 * (0.5 + 0.5 * Math.sin(time * 0.4 + g.ph * 3)) + 0.1;
      const roll = -0.25 * Math.sign(g.sp), sc = g.s * 1.4;
      p.set(x, y, z); s.setScalar(sc);
      e.set(0, head, roll); q.setFromEuler(e); m4.compose(p, q, s); this.gullBody.setMatrixAt(i, m4);
      e.set(0, head, roll + flap); q.setFromEuler(e); m4.compose(p, q, s); this.wingL.setMatrixAt(i, m4);
      e.set(0, head, roll - flap); q.setFromEuler(e); s.set(-sc, sc, sc); m4.compose(p, q, s); this.wingR.setMatrixAt(i, m4);
    });
    this.wingL.instanceMatrix.needsUpdate = this.wingR.instanceMatrix.needsUpdate = this.gullBody.instanceMatrix.needsUpdate = true;
    const gullsOn = hour > 5.5 && hour < 21.5;
    this.wingL.visible = this.wingR.visible = this.gullBody.visible = gullsOn;

    // airliner on approach across the whole map every couple of minutes
    this.planeT += dt;
    const T = 95, u = (this.planeT % 130) / T;
    this.plane.visible = u < 1;
    if (u < 1) {
      const x = -4200 + u * 8400, z = -900 + u * 1300, y = 820 - u * 260;
      this.plane.position.set(x, y, z);
      this.plane.lookAt(x + 8400, y - 260, z + 1300);
      const blink = (time % 1.2) < 0.08;
      this.strobe.material.opacity = blink ? 1 : 0;
      this.navR.material.opacity = this.navG.material.opacity = 0.35 + 0.65 * night;
    }

    // fireworks from 21:00 to 23:00 (and a few rockets until 23:20)
    const show = hour >= 21 && hour < 23.3;
    if (show) {
      this.fwTimer -= dt;
      if (this.fwTimer <= 0) {
        const finale = hour > 22.75 && hour < 23;
        this.fwTimer = finale ? this.rng.range(0.15, 0.45) : this.rng.range(0.6, 1.8);
        this.launch(); if (finale && this.rng.next() < 0.5) this.launch();
      }
    }
    const P = this.parts, pos = this.fwPos, col = this.fwCol;
    let n = 0;
    for (let i = P.length - 1; i >= 0; i--) {
      const a = P[i];
      a.life += dt;
      if (a.rocket) {
        a.vy -= 9.8 * dt * 0.6;
        if (a.life > a.max * 0.55 || a.vy < 8) { P.splice(i, 1); this.burst(a); continue; }
      } else {
        a.vx *= 1 - 1.1 * dt; a.vy *= 1 - 1.1 * dt; a.vz *= 1 - 1.1 * dt; a.vy -= 4.5 * dt;
        if (a.life > a.max) { P.splice(i, 1); continue; }
      }
      a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
    }
    for (const a of P) {
      if (n >= this.fwN) break;
      const k = a.rocket ? 0.9 : Math.pow(1 - a.life / a.max, 1.6) * (a.glitter ? (Math.sin(a.life * 40 + a.x) > 0 ? 1.4 : 0.2) : 1.15);
      pos[n * 3] = a.x; pos[n * 3 + 1] = a.y; pos[n * 3 + 2] = a.z;
      col[n * 3] = a.c[0] * k; col[n * 3 + 1] = a.c[1] * k; col[n * 3 + 2] = a.c[2] * k;
      n++;
    }
    this.fw.geometry.setDrawRange(0, n);
    this.fw.geometry.attributes.position.needsUpdate = true; this.fw.geometry.attributes.color.needsUpdate = true;
    this.flash = Math.max(0, this.flash - dt * 2.2);
  }
}
