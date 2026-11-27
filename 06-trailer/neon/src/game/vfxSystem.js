/**
 * Solmara: Sun & Sirens — Instanced VFX, HDR Sparks, Flying Crash Debris, Tire Skid Marks,
 * Bullet Tracers, Mission Beacons, Stunt Jump Ramps (including Free Mode Portable Ramps!),
 * Gold Stashes & Costa Auto Bay Garages.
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

    // 1. Pooled Billowy Smoke & Fire Particles (1 draw call!)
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
    const pGeo = new THREE.IcosahedronGeometry(0.46, 1);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.36, depthWrite: false });
    this.particleInst = new THREE.InstancedMesh(pGeo, pMat, this.maxParticles);
    this.particleInst.frustumCulled = false;
    this.group.add(this.particleInst);

    // 1b. Pooled HDR Emissive Crash Sparks (elongated glowing streaks that bounce & bloom! — 1 draw call!)
    this.maxSparks = 140;
    this.sparks = [];
    for (let i = 0; i < this.maxSparks; i++) {
      this.sparks.push({ active: false, x: 0, y: -100, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0.4, color: 0xffd066 });
    }
    this.sparkCursor = 0;
    const sparkGeo = new THREE.BoxGeometry(0.036, 0.036, 0.40);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    this.sparkInst = new THREE.InstancedMesh(sparkGeo, sparkMat, this.maxSparks);
    this.sparkInst.frustumCulled = false;
    this.group.add(this.sparkInst);

    // 1c. Pooled Tumbling 3D Crash Debris Chunks (sleek metallic shards bouncing off asphalt! — 1 draw call!)
    this.maxDebris = 90;
    this.debris = [];
    for (let i = 0; i < this.maxDebris; i++) {
      this.debris.push({ active: false, x: 0, y: -100, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, avx: 0, avy: 0, age: 0, life: 1.8, scale: 0.25, color: 0x333840 });
    }
    this.debrisCursor = 0;
    const debGeo = new THREE.BoxGeometry(0.20, 0.055, 0.16);
    const debMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.36, metalness: 0.72 });
    this.debrisInst = new THREE.InstancedMesh(debGeo, debMat, this.maxDebris);
    this.debrisInst.frustumCulled = false;
    this.group.add(this.debrisInst);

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

    // 5. Stunt Jump Ramps (6 coastal ramps + up to 4 Free Mode Portable Ramps!)
    this.ramps = [];
    this.portableRamps = [];
    this.portableRampCursor = 0;
    this._buildStuntRamps();

    // 6. Costa Auto Bay Garages (3 repair/respray stations)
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
    const deckMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.52, metalness: 0.28 });
    const sideMat = new THREE.MeshStandardMaterial({ color: 0x2a333e, roughness: 0.65, metalness: 0.45 });
    this._rampMat = deckMat;

    const buildRampMesh = (w, len, h) => {
      const grp = new THREE.Group();
      const shape = new THREE.Shape();
      shape.moveTo(-len * 0.5, 0);
      shape.lineTo(len * 0.5, 0);
      shape.lineTo(len * 0.5, h);
      shape.closePath();
      const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
      bodyGeo.translate(0, 0, -w * 0.5);
      bodyGeo.rotateY(-Math.PI * 0.5);
      bodyGeo.computeVertexNormals();
      const body = new THREE.Mesh(bodyGeo, sideMat);
      body.castShadow = true;
      body.receiveShadow = true;

      // Crisp UV-normalized top launch deck (shows full steel & yellow racing chevrons!)
      const slopeLen = Math.hypot(len, h);
      const slopeAng = Math.atan2(h, len);
      const deckGeo = new THREE.PlaneGeometry(w - 0.04, slopeLen);
      deckGeo.rotateX(-Math.PI * 0.5 - slopeAng);
      const deck = new THREE.Mesh(deckGeo, deckMat);
      deck.position.set(0, h * 0.5 + 0.03, 0);
      deck.receiveShadow = true;
      grp.add(body, deck);
      return grp;
    };

    for (const s of specs) {
      const baseY = this.worldPhysics.getPlayableSurface(s.x, s.z).y;
      const mesh = buildRampMesh(s.w, s.len, s.h);
      mesh.position.set(s.x, baseY, s.z);
      mesh.rotation.y = s.yaw;
      this.group.add(mesh);

      this.ramps.push({
        ...s,
        y: baseY,
        dirX: Math.sin(s.yaw),
        dirZ: Math.cos(s.yaw),
        jumped: false,
      });
    }

    // Pre-allocate 4 Portable Free-Mode Stunt Ramps!
    const pLen = 9.0, pW = 5.4, pH = 2.6;
    for (let i = 0; i < 4; i++) {
      const mesh = buildRampMesh(pW, pLen, pH);
      mesh.visible = false;
      this.group.add(mesh);
      const entry = {
        id: `portable_ramp_${i}`,
        name: 'Custom Stunt Ramp',
        x: 0, y: -500, z: 0, yaw: 0,
        w: pW, len: pLen, h: pH,
        dirX: 0, dirZ: 1,
        active: false,
        mesh,
      };
      this.portableRamps.push(entry);
      this.ramps.push(entry);
    }
  }

  /** Drop a portable Stunt Ramp right ahead of the player in Free Mode! */
  placePortableRamp(x, z, yaw) {
    const r = this.portableRamps[this.portableRampCursor];
    this.portableRampCursor = (this.portableRampCursor + 1) % this.portableRamps.length;
    const baseY = this.worldPhysics.getPlayableSurface(x, z).y;
    r.x = x;
    r.y = baseY;
    r.z = z;
    r.yaw = yaw;
    r.dirX = Math.sin(yaw);
    r.dirZ = Math.cos(yaw);
    r.active = true;
    r.mesh.position.set(x, baseY, z);
    r.mesh.rotation.y = yaw;
    r.mesh.visible = true;
    this.spawnSparks(x, baseY + 0.5, z, 12, 0xffcf54);
    return r;
  }

  clearPortableRamps() {
    for (const r of this.portableRamps) {
      r.active = false;
      r.y = -500;
      r.mesh.visible = false;
    }
  }

  _buildGarages() {
    // 3 Costa Auto Bay Garages placed cleanly in wide off-lane bays across Aurelia, La Ribera & Porto Ferro
    const specs = [
      { id: 'garage_aurelia', name: 'Aurelia Auto Bay',     x: 10,   z: 135.5, yaw: 0 },
      { id: 'garage_ribera',  name: 'La Ribera Paintworks', x: -310, z: 135.0, yaw: 0 },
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
      if (r.active === false) continue;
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

  spawnSparks(x, y, z, count = 12, color = 0xffcf5c) {
    for (let i = 0; i < count; i++) {
      const s = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.maxSparks;
      const ang = Math.random() * Math.PI * 2;
      const spd = 4.5 + Math.random() * 12.0;
      s.active = true;
      s.x = x; s.y = y; s.z = z;
      s.vx = Math.cos(ang) * spd;
      s.vy = 2.6 + Math.random() * 6.5;
      s.vz = Math.sin(ang) * spd;
      s.age = 0;
      s.life = 0.26 + Math.random() * 0.34;
      s.color = color;
    }
  }

  spawnDebris(x, y, z, count = 8, color = 0x3a404a) {
    for (let i = 0; i < count; i++) {
      const d = this.debris[this.debrisCursor];
      this.debrisCursor = (this.debrisCursor + 1) % this.maxDebris;
      const ang = Math.random() * Math.PI * 2;
      const spd = 3.2 + Math.random() * 10.5;
      d.active = true;
      d.x = x + (Math.random() - 0.5) * 0.5;
      d.y = y + Math.random() * 0.4;
      d.z = z + (Math.random() - 0.5) * 0.5;
      d.vx = Math.cos(ang) * spd;
      d.vy = 3.5 + Math.random() * 6.5;
      d.vz = Math.sin(ang) * spd;
      d.rx = Math.random() * Math.PI;
      d.ry = Math.random() * Math.PI;
      d.rz = Math.random() * Math.PI;
      d.avx = (Math.random() - 0.5) * 14;
      d.avy = (Math.random() - 0.5) * 14;
      d.age = 0;
      d.life = 1.4 + Math.random() * 1.1;
      d.scale = 0.55 + Math.random() * 0.75;
      d.color = i % 3 === 0 ? 0x262a30 : color;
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
          life: 0.48 + Math.random() * 0.36,
          size0: dark ? 0.34 : 0.28,
          size1: dark ? 1.25 : 1.05,
          gravity: 0.42,
          color: dark ? 0x2a2d33 : 0xe4eaef,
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

    // 1a. Update HDR Bouncing Sparks
    let sDirty = false;
    for (let i = 0; i < this.maxSparks; i++) {
      const s = this.sparks[i];
      if (!s.active) {
        _dummy.position.set(0, -200, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.sparkInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      sDirty = true;
      s.age += step;
      if (s.age >= s.life) {
        s.active = false;
        _dummy.position.set(0, -200, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.sparkInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      s.vy -= 19.5 * step;
      s.x += s.vx * step;
      s.y += s.vy * step;
      s.z += s.vz * step;
      const gY = this.worldPhysics.getPlayableSurface(s.x, s.z).y + 0.05;
      if (s.y < gY && s.vy < 0) {
        s.y = gY;
        s.vy = -s.vy * 0.42;
        s.vx *= 0.72;
        s.vz *= 0.72;
      }
      const u = s.age / s.life;
      _dummy.position.set(s.x, s.y, s.z);
      _dir.set(s.vx, s.vy, s.vz);
      const spd = _dir.length();
      if (spd > 0.1) {
        _dir.divideScalar(spd);
        _q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _dir);
        _dummy.quaternion.copy(_q);
      }
      _dummy.scale.set(1 - u * 0.5, 1 - u * 0.5, clamp(spd * 0.12, 0.35, 1.8) * (1 - u * 0.4));
      _dummy.updateMatrix();
      this.sparkInst.setMatrixAt(i, _dummy.matrix);
      _col.setHex(s.color).multiplyScalar(2.6 * (1 - u * 0.5)); // HDR bloom spark!
      this.sparkInst.setColorAt(i, _col);
    }
    this.sparkInst.instanceMatrix.needsUpdate = true;
    if (sDirty && this.sparkInst.instanceColor) this.sparkInst.instanceColor.needsUpdate = true;

    // 1a2. Update Tumbling 3D Crash Debris!
    let dDirty = false;
    for (let i = 0; i < this.maxDebris; i++) {
      const d = this.debris[i];
      if (!d.active) {
        _dummy.position.set(0, -200, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.debrisInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      dDirty = true;
      d.age += step;
      if (d.age >= d.life) {
        d.active = false;
        _dummy.position.set(0, -200, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.debrisInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      d.vy -= 20.5 * step;
      d.x += d.vx * step;
      d.y += d.vy * step;
      d.z += d.vz * step;
      d.rx += d.avx * step;
      d.ry += d.avy * step;
      const gY = this.worldPhysics.getPlayableSurface(d.x, d.z).y + 0.08;
      if (d.y < gY) {
        d.y = gY;
        if (d.vy < -1.2) {
          d.vy = -d.vy * 0.38;
          d.vx *= 0.65;
          d.vz *= 0.65;
          d.avx *= 0.6;
          d.avy *= 0.6;
        } else {
          d.vy = 0;
          d.vx *= 0.82;
          d.vz *= 0.82;
          d.avx *= 0.7;
          d.avy *= 0.7;
        }
      }
      const fade = d.age > d.life * 0.75 ? 1 - (d.age - d.life * 0.75) / (d.life * 0.25) : 1;
      _dummy.position.set(d.x, d.y, d.z);
      _dummy.rotation.set(d.rx, d.ry, d.rz);
      _dummy.scale.setScalar(d.scale * Math.max(0.05, fade));
      _dummy.updateMatrix();
      this.debrisInst.setMatrixAt(i, _dummy.matrix);
      _col.setHex(d.color);
      this.debrisInst.setColorAt(i, _col);
    }
    this.debrisInst.instanceMatrix.needsUpdate = true;
    if (dDirty && this.debrisInst.instanceColor) this.debrisInst.instanceColor.needsUpdate = true;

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
