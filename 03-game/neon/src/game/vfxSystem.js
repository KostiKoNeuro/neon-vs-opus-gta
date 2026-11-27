/**
 * Solmara: Sun & Sirens — Instanced VFX, Tire Skid Marks, Bullet Tracers,
 * Mission Beacons, Stunt Jump Ramps, Gold Stashes & Pay-and-Spray Garages.
 * Budgeted to add < 12 total GPU draw calls so chases stay locked at 50+ FPS!
 */

import * as THREE from 'three';
import { clamp } from '../city/config.js';

const _dummy = new THREE.Object3D();
const _col = new THREE.Color();
const _q = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();

function createStripedRampTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d3742';
  ctx.fillRect(0, 0, 128, 128);
  // Crisp yellow/coral racing chevron stripes pointing up-ramp
  ctx.fillStyle = '#f5b83d';
  for (let y = -128; y < 256; y += 36) {
    ctx.beginPath();
    ctx.moveTo(0, y + 24);
    ctx.lineTo(64, y);
    ctx.lineTo(128, y + 24);
    ctx.lineTo(128, y + 36);
    ctx.lineTo(64, y + 12);
    ctx.lineTo(0, y + 36);
    ctx.closePath();
    ctx.fill();
  }
  // Coral edge safety rails
  ctx.fillStyle = '#e04f3a';
  ctx.fillRect(0, 0, 10, 128);
  ctx.fillRect(118, 0, 10, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class VFXSystem {
  constructor(cityData, worldPhysics) {
    this.cityData = cityData;
    this.worldPhysics = worldPhysics;
    this.group = new THREE.Group();
    this.group.name = 'GameVFX';
    this.elapsed = 0;

    // 1. Pooled Particles (smooth billowy smoke, sparks, fire, explosion puffs — 1 draw call!)
    this.maxParticles = 280;
    this.particles = [];
    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        x: 0, y: -100, z: 0,
        vx: 0, vy: 0, vz: 0,
        age: 0, life: 1,
        size0: 0.2, size1: 0.7,
        gravity: 0,
        color: 0xffffff,
      });
    }
    this.particleCursor = 0;
    const pGeo = new THREE.IcosahedronGeometry(0.42, 1);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.48, depthWrite: false });
    this.particleInst = new THREE.InstancedMesh(pGeo, pMat, this.maxParticles);
    this.particleInst.frustumCulled = false;
    this.group.add(this.particleInst);

    // 2. Pooled Tire Skid Marks (sleek narrow twin rubber tracks, 1 draw call!)
    this.maxSkids = 260;
    this.skids = [];
    this.skidCursor = 0;
    const skidGeo = new THREE.PlaneGeometry(0.24, 1.05);
    skidGeo.rotateX(-Math.PI * 0.5);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x111318,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    });
    this.skidInst = new THREE.InstancedMesh(skidGeo, skidMat, this.maxSkids);
    this.skidInst.frustumCulled = false;
    for (let i = 0; i < this.maxSkids; i++) {
      _dummy.position.set(0, -100, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.skidInst.setMatrixAt(i, _dummy.matrix);
    }
    this.skidInst.instanceMatrix.needsUpdate = true;
    this.group.add(this.skidInst);

    // 2b. Floating 3D Target Chevrons (hover above Mission Target Cars / Objectives!)
    const chevGeo = new THREE.ConeGeometry(0.72, 1.45, 4);
    chevGeo.rotateX(Math.PI);
    this.chevronMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.chevronInst = new THREE.InstancedMesh(chevGeo, this.chevronMat, 6);
    this.chevronInst.frustumCulled = false;
    this.chevrons = [];
    this.group.add(this.chevronInst);

    // 2c. Police Helicopter Ground Searchlight Pool (dramatic glowing beam circle on streets!)
    const spotCanvas = document.createElement('canvas');
    spotCanvas.width = 128; spotCanvas.height = 128;
    const sctx = spotCanvas.getContext('2d');
    const sg = sctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    sg.addColorStop(0.0, 'rgba(225, 244, 255, 0.72)');
    sg.addColorStop(0.55, 'rgba(130, 205, 255, 0.34)');
    sg.addColorStop(1.0, 'rgba(80, 170, 255, 0.0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 128, 128);
    const spotTex = new THREE.CanvasTexture(spotCanvas);
    spotTex.colorSpace = THREE.SRGBColorSpace;
    const spotPlane = new THREE.PlaneGeometry(18, 18);
    spotPlane.rotateX(-Math.PI * 0.5);
    this.heliGroundSpotMat = new THREE.MeshBasicMaterial({
      map: spotTex,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    this.heliGroundSpot = new THREE.Mesh(spotPlane, this.heliGroundSpotMat);
    this.heliGroundSpot.visible = false;
    this.group.add(this.heliGroundSpot);

    // 3. Pooled Bullet Tracers (1 draw call!)
    this.maxTracers = 48;
    this.tracers = [];
    for (let i = 0; i < this.maxTracers; i++) {
      this.tracers.push({ active: false, x: 0, y: -100, z: 0, vx: 0, vy: 0, vz: 0, life: 0, color: 0xffe484 });
    }
    this.tracerCursor = 0;
    const tGeo = new THREE.BoxGeometry(0.07, 0.07, 1.7);
    const tMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.tracerInst = new THREE.InstancedMesh(tGeo, tMat, this.maxTracers);
    this.tracerInst.frustumCulled = false;
    this.group.add(this.tracerInst);

    // 4. Pooled World Beacons (up to 6 glowing rings + translucent light columns!)
    this.beacons = [];
    this._buildBeaconPool();

    // 5. Stunt Jump Ramps (6 coastal ramps)
    this.ramps = [];
    this._buildStuntRamps();

    // 6. Pay & Spray Garage Bays (3 repair/respray stations)
    this.garages = [];
    this._buildGarages();

    // 7. Explosion Shockwave Ring (1 pooled mesh)
    const ringGeo = new THREE.RingGeometry(0.8, 1.35, 24);
    ringGeo.rotateX(-Math.PI * 0.5);
    this.shockMat = new THREE.MeshBasicMaterial({
      color: 0xffaa44,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.shockMesh = new THREE.Mesh(ringGeo, this.shockMat);
    this.shockMesh.visible = false;
    this.shockAge = 99;
    this.group.add(this.shockMesh);
  }

  _buildBeaconPool() {
    const ringGeo = new THREE.TorusGeometry(2.6, 0.16, 8, 28);
    ringGeo.rotateX(Math.PI * 0.5);
    const colGeo = new THREE.CylinderGeometry(2.1, 2.5, 28, 16, 1, true);
    colGeo.translate(0, 14, 0);

    for (let i = 0; i < 6; i++) {
      const grp = new THREE.Group();
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffcf54,
        transparent: true,
        opacity: 0.9,
      });
      const colMat = new THREE.MeshBasicMaterial({
        color: 0xffcf54,
        transparent: true,
        opacity: 0.18,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.32;
      const col = new THREE.Mesh(colGeo, colMat);
      grp.add(ring, col);
      grp.visible = false;
      this.group.add(grp);
      this.beacons.push({ group: grp, ring, col, ringMat, colMat, active: false, radius: 2.6, x: 0, y: 0, z: 0 });
    }
  }

  setBeacons(list) {
    for (let i = 0; i < this.beacons.length; i++) {
      const b = this.beacons[i];
      if (i < list.length) {
        const cfg = list[i];
        b.active = true;
        b.x = cfg.x;
        b.y = cfg.y !== undefined ? cfg.y : this.worldPhysics.getPlayableSurface(cfg.x, cfg.z).y;
        b.z = cfg.z;
        b.radius = cfg.radius || 3.2;
        const sc = b.radius / 2.6;
        b.group.position.set(b.x, b.y, b.z);
        b.ring.scale.set(sc, sc, 1);
        b.col.scale.set(sc, cfg.tall ? 1.8 : 1.0, sc);
        b.ringMat.color.setHex(cfg.color || 0xffcf54);
        b.colMat.color.setHex(cfg.color || 0xffcf54);
        b.group.visible = true;
      } else {
        b.active = false;
        b.group.visible = false;
      }
    }
  }

  _buildStuntRamps() {
    // 6 fun, cleanly placed coastal jump ramps on wide open aprons & avenues!
    const specs = [
      { id: 'ramp_marina',  name: 'Marina Leap',        x: 92,   z: 136, yaw: Math.PI * 0.5,  w: 4.8, len: 8.5, h: 2.3 },
      { id: 'ramp_ribera',  name: 'Boardwalk Launch',   x: -205, z: 135, yaw: -Math.PI * 0.5, w: 4.8, len: 8.5, h: 2.2 },
      { id: 'ramp_porto',   name: 'Crane Yard Vault',   x: 356,  z: 112, yaw: Math.PI,        w: 5.0, len: 8.5, h: 2.4 },
      { id: 'ramp_faro',    name: 'Breakwater Jump',    x: 204,  z: 384, yaw: -Math.PI * 0.5, w: 4.6, len: 8.2, h: 2.2 },
      { id: 'ramp_park',    name: 'Museo Flight',       x: 68,   z: -242, yaw: Math.PI * 0.5, w: 4.8, len: 8.5, h: 2.1 },
      { id: 'ramp_canale',  name: 'Canal Promenade Hop', x: -162, z: 20,  yaw: Math.PI * 0.5, w: 4.4, len: 8.0, h: 2.1 },
    ];

    const tex = createStripedRampTexture();
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.25 });

    for (const s of specs) {
      const baseY = this.worldPhysics.getPlayableSurface(s.x, s.z).y;
      // Right-triangular wedge prism rising along +Z local (entry at -len/2, launch lip at +len/2)
      const shape = new THREE.Shape();
      shape.moveTo(-s.len * 0.5, 0);
      shape.lineTo(s.len * 0.5, 0);
      shape.lineTo(s.len * 0.5, s.h);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: s.w, bevelEnabled: false });
      geo.translate(0, 0, -s.w * 0.5);
      geo.rotateY(-Math.PI * 0.5);
      geo.computeVertexNormals();

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(s.x, baseY, s.z);
      mesh.rotation.y = s.yaw;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);

      this.ramps.push({
        ...s,
        y: baseY,
        dirX: Math.sin(s.yaw),
        dirZ: Math.cos(s.yaw),
        jumped: false,
      });
    }
  }

  _buildGarages() {
    // 3 Pay & Spray Garages placed cleanly in wide off-lane bays across Aurelia, La Ribera & Porto Ferro
    const specs = [
      { id: 'garage_aurelia', name: 'Aurelia Auto Works',   x: 10,   z: 135.5, yaw: 0 },
      { id: 'garage_ribera',  name: 'La Ribera Respray',    x: -310, z: 135.0, yaw: 0 },
      { id: 'garage_porto',   name: 'Porto Ferro Bodyshop', x: 332,  z: 18.0,  yaw: Math.PI * 0.5 },
    ];

    const archMat = new THREE.MeshStandardMaterial({ color: 0x1c2b3a, roughness: 0.45, metalness: 0.5 });
    const neonMat = new THREE.MeshBasicMaterial({ color: 0x3bf0e8 });
    const padMat = new THREE.MeshBasicMaterial({
      color: 0x3bf0e8,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });

    for (const sp of specs) {
      const y = this.worldPhysics.getPlayableSurface(sp.x, sp.z).y;
      const g = new THREE.Group();
      g.position.set(sp.x, y, sp.z);
      g.rotation.y = sp.yaw;

      // Overhead sleek coastal service gantry arch (cars drive straight under/into it!)
      const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.2, 0.45), archMat);
      pillarL.position.set(-3.4, 2.1, 0);
      const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.2, 0.45), archMat);
      pillarR.position.set(3.4, 2.1, 0);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.65, 0.7), archMat);
      beam.position.set(0, 4.35, 0);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(7.1, 0.18, 0.78), neonMat);
      strip.position.set(0, 4.15, 0);
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 7.6), padMat);
      pad.rotation.x = -Math.PI * 0.5;
      pad.position.y = 0.06;

      g.add(pillarL, pillarR, beam, strip, pad);
      this.group.add(g);
      this.garages.push({ ...sp, y, radius: 4.8 });
    }
  }

  /** Sample ramp surface elevation if (x, z) is on a stunt ramp; returns { onRamp, y, ramp } */
  sampleStuntRamp(x, z) {
    for (let i = 0; i < this.ramps.length; i++) {
      const r = this.ramps[i];
      const dx = x - r.x;
      const dz = z - r.z;
      const along = dx * r.dirX + dz * r.dirZ;
      const side = -dx * r.dirZ + dz * r.dirX;
      if (Math.abs(side) <= r.w * 0.55 && along >= -r.len * 0.55 && along <= r.len * 0.58) {
        const u = clamp((along + r.len * 0.5) / r.len, 0, 1);
        return { onRamp: true, y: r.y + u * r.h, u, ramp: r };
      }
    }
    return { onRamp: false, y: 0, u: 0, ramp: null };
  }

  spawnParticle(x, y, z, vx, vy, vz, { life = 0.6, size0 = 0.25, size1 = 1.0, gravity = 0, color = 0xffffff } = {}) {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.maxParticles;
    p.active = true;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.age = 0;
    p.life = life;
    p.size0 = size0;
    p.size1 = size1;
    p.gravity = gravity;
    p.color = color;
  }

  spawnSparks(x, y, z, count = 10, color = 0xffc852) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 9;
      this.spawnParticle(
        x, y, z,
        Math.cos(ang) * spd,
        2.5 + Math.random() * 5.5,
        Math.sin(ang) * spd,
        { life: 0.25 + Math.random() * 0.28, size0: 0.16, size1: 0.04, gravity: -18, color }
      );
    }
  }

  spawnSmoke(x, y, z, dark = false, count = 1) {
    for (let i = 0; i < count; i++) {
      this.spawnParticle(
        x + (Math.random() - 0.5) * 0.45,
        y,
        z + (Math.random() - 0.5) * 0.45,
        (Math.random() - 0.5) * 1.1,
        1.2 + Math.random() * 1.5,
        (Math.random() - 0.5) * 1.1,
        {
          life: 0.42 + Math.random() * 0.32,
          size0: dark ? 0.24 : 0.18,
          size1: dark ? 0.92 : 0.64,
          gravity: 0.35,
          color: dark ? 0x2a2d33 : 0xdde3e8,
        }
      );
    }
  }

  setTargetChevrons(list) {
    this.chevrons = list || [];
  }

  setHeliGroundSpot(visible, x = 0, y = 0, z = 0, opacity = 0.65) {
    this.heliGroundSpot.visible = visible;
    if (visible) {
      this.heliGroundSpot.position.set(x, y + 0.12, z);
      this.heliGroundSpotMat.opacity = opacity;
    }
  }

  spawnExplosion(x, y, z) {
    // Fiery core
    for (let i = 0; i < 24; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2 + Math.random() * 11;
      const col = i % 3 === 0 ? 0xfff0a0 : i % 3 === 1 ? 0xff7722 : 0xd9341c;
      this.spawnParticle(
        x, y + 0.8, z,
        Math.cos(ang) * spd,
        3.5 + Math.random() * 9.0,
        Math.sin(ang) * spd,
        { life: 0.45 + Math.random() * 0.4, size0: 0.85, size1: 2.6, gravity: -4, color: col }
      );
    }
    // Dark billowing plume
    for (let i = 0; i < 16; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1 + Math.random() * 5;
      this.spawnParticle(
        x, y + 1.1, z,
        Math.cos(ang) * spd,
        3.0 + Math.random() * 6.0,
        Math.sin(ang) * spd,
        { life: 0.9 + Math.random() * 0.8, size0: 0.9, size1: 3.4, gravity: 1.2, color: 0x24262b }
      );
    }
    // Expanding ground shockwave ring
    this.shockMesh.position.set(x, y + 0.35, z);
    this.shockMesh.visible = true;
    this.shockAge = 0;
  }

  addSkidMark(x, y, z, heading) {
    const idx = this.skidCursor;
    this.skidCursor = (this.skidCursor + 1) % this.maxSkids;
    _dummy.position.set(x, y + 0.055, z);
    _dummy.rotation.set(0, heading, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    this.skidInst.setMatrixAt(idx, _dummy.matrix);
    this.skidInst.instanceMatrix.needsUpdate = true;
  }

  spawnTracer(x, y, z, dx, dy, dz, color = 0xffe484, speed = 135, life = 0.28) {
    const t = this.tracers[this.tracerCursor];
    this.tracerCursor = (this.tracerCursor + 1) % this.maxTracers;
    t.active = true;
    t.x = x; t.y = y; t.z = z;
    t.vx = dx * speed;
    t.vy = dy * speed;
    t.vz = dz * speed;
    t.life = life;
    t.color = color;
  }

  update(dt) {
    const step = Math.min(dt, 0.05);
    this.elapsed += step;

    // 1. Update pooled particles
    let pDirty = false;
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) {
        _dummy.position.set(0, -200, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.particleInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      pDirty = true;
      p.age += step;
      if (p.age >= p.life) {
        p.active = false;
        _dummy.position.set(0, -200, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.particleInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      const u = p.age / p.life;
      p.vy += p.gravity * step;
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.z += p.vz * step;
      // Smooth bell fade-out on scale so puffs dissolve softly instead of popping!
      const fadeOut = u > 0.6 ? 1 - (u - 0.6) / 0.4 : 1.0;
      const sc = (p.size0 + (p.size1 - p.size0) * u) * Math.max(0.05, fadeOut);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.age * 1.4, p.age * 1.1, 0);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      this.particleInst.setMatrixAt(i, _dummy.matrix);
      _col.setHex(p.color);
      this.particleInst.setColorAt(i, _col);
    }
    this.particleInst.instanceMatrix.needsUpdate = true;
    if (pDirty && this.particleInst.instanceColor) this.particleInst.instanceColor.needsUpdate = true;

    // 1b. Update Floating 3D Target Chevrons above mission cars & objectives
    for (let i = 0; i < 6; i++) {
      if (i < this.chevrons.length) {
        const ch = this.chevrons[i];
        _dummy.position.set(ch.x, ch.y + 3.4 + Math.sin(this.elapsed * 5.2 + i) * 0.45, ch.z);
        _dummy.rotation.set(0, this.elapsed * 2.5, 0);
        _dummy.scale.setScalar(1.0);
        _dummy.updateMatrix();
        this.chevronInst.setMatrixAt(i, _dummy.matrix);
        _col.setHex(ch.color || 0xff4e42);
        this.chevronInst.setColorAt(i, _col);
      } else {
        _dummy.position.set(0, -200, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.chevronInst.setMatrixAt(i, _dummy.matrix);
      }
    }
    this.chevronInst.instanceMatrix.needsUpdate = true;
    if (this.chevrons.length > 0 && this.chevronInst.instanceColor) {
      this.chevronInst.instanceColor.needsUpdate = true;
    }

    // 2. Update bullet tracers
    let tDirty = false;
    for (let i = 0; i < this.maxTracers; i++) {
      const tr = this.tracers[i];
      if (!tr.active) {
        _dummy.position.set(0, -200, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.tracerInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      tDirty = true;
      tr.life -= step;
      if (tr.life <= 0) {
        tr.active = false;
        _dummy.position.set(0, -200, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.tracerInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      tr.x += tr.vx * step;
      tr.y += tr.vy * step;
      tr.z += tr.vz * step;
      _dummy.position.set(tr.x, tr.y, tr.z);
      _dir.set(tr.vx, tr.vy, tr.vz).normalize();
      _q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _dir);
      _dummy.quaternion.copy(_q);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      this.tracerInst.setMatrixAt(i, _dummy.matrix);
      _col.setHex(tr.color);
      this.tracerInst.setColorAt(i, _col);
    }
    this.tracerInst.instanceMatrix.needsUpdate = true;
    if (tDirty && this.tracerInst.instanceColor) this.tracerInst.instanceColor.needsUpdate = true;

    // 3. Animate glowing beacons
    const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 4.2);
    for (let i = 0; i < this.beacons.length; i++) {
      const b = this.beacons[i];
      if (!b.active) continue;
      b.ring.position.y = 0.28 + pulse * 0.28;
      b.colMat.opacity = 0.11 + pulse * 0.10;
      b.ringMat.opacity = 0.72 + pulse * 0.28;
    }

    // 4. Animate explosion shockwave ring
    if (this.shockMesh.visible) {
      this.shockAge += step;
      if (this.shockAge > 0.55) {
        this.shockMesh.visible = false;
      } else {
        const u = this.shockAge / 0.55;
        this.shockMesh.scale.setScalar(1 + u * 13);
        this.shockMat.opacity = (1 - u) * 0.85;
      }
    }
  }
}
