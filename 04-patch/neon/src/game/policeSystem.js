/**
 * Solmara: Sun & Sirens — Crime Witness, 5-Star Police Escalation, Roadblocks,
 * Armed Foot Officers, Pursuing Cruisers & Helicopter Searchlight System.
 */

import * as THREE from 'three';
import { clamp } from '../city/config.js';
import { cloneSkinnedCharacter, extractNormalizedParts, mergeColoredParts } from '../assets/assetLoader.js';
import { CharacterRigAnimator } from './characterRig.js';

const _dummy = new THREE.Object3D();
const _col = new THREE.Color();

export class PoliceSystem {
  constructor({ scene, cityData, worldPhysics, vehicles, pedestrians, livingWorld, vfx, audio, assets = null }) {
    this.scene = scene;
    this.cityData = cityData;
    this.worldPhysics = worldPhysics;
    this.vehicles = vehicles;
    this.pedestrians = pedestrians;
    this.livingWorld = livingWorld;
    this.vfx = vfx;
    this.audio = audio;
    this.assets = assets;

    this.group = new THREE.Group();
    this.group.name = 'PoliceGameplay';
    this.scene.add(this.group);

    // Free Mode disables police heat & pursuit completely!
    this.freeMode = false;

    // Wanted state
    this.stars = 0;
    this.heat = 0;
    this.spotted = false;
    this.evadeProgress = 0;
    this.arrestProgress = 0;
    this.lastKnownPos = new THREE.Vector3();
    this.elapsed = 0;
    this.sirenIntensity = 0;
    this.heliActive = false;
    this.heliFireTimer = 0;
    this.heliOrbitAngle = 0;

    // Active pursuing police cruisers
    this.pursuers = [];

    // Armed Foot Officers (real animated CC0 SWAT SkinnedMeshes!)
    this.maxOfficers = 8;
    this.officers = [];
    this._buildOfficerPool();

    // Tactical Roadblock Barricades (3+ stars, destructible CC0 GLB barriers!)
    this.barricades = [];
    this.roadblockCooldown = 0;
    this._buildBarricadePool();

    // 2 Dynamic Police Siren PointLights (zero shadows, washes asphalt & facades red/blue during chases!)
    this.sirenLightRed = new THREE.PointLight(0xff2424, 0, 32, 1.5);
    this.sirenLightBlue = new THREE.PointLight(0x2494ff, 0, 32, 1.5);
    this.group.add(this.sirenLightRed, this.sirenLightBlue);

    // Callbacks wired by GameManager
    this.onStarsChanged = null;
    this.onEscaped = null;
    this.onDetained = null;
    this.onToast = null;
  }

  _buildOfficerPool() {
    const policeGltf = this.assets?.models?.char_police;
    this.useSkinnedOfficers = Boolean(policeGltf);

    if (this.useSkinnedOfficers) {
      for (let i = 0; i < this.maxOfficers; i++) {
        const ch = cloneSkinnedCharacter(policeGltf, { targetHeight: 1.80 });
        ch.root.visible = false;
        this.group.add(ch.root);
        const rig = new CharacterRigAnimator(ch.root);
        this.officers.push({
          active: false,
          x: 0, y: -200, z: 0,
          heading: 0,
          hp: 55,
          fireCooldown: 1.0,
          recoil: 0,
          gaitPhase: i * 1.1,
          speed: 0,
          radius: 0.45,
          meshRoot: ch.root,
          rig,
        });
      }
      this._syncOfficers(0.016);
      return;
    }

    const bodyGeo = new THREE.CylinderGeometry(0.21, 0.17, 0.62, 8);
    bodyGeo.scale(1.15, 1.0, 0.68);
    bodyGeo.translate(0, 1.08, 0);
    const armL = new THREE.BoxGeometry(0.11, 0.48, 0.11);
    armL.translate(-0.27, 1.08, 0.08);
    const armR = new THREE.BoxGeometry(0.11, 0.12, 0.48);
    armR.translate(0.24, 1.24, 0.24);
    const legGeo = new THREE.CylinderGeometry(0.15, 0.13, 0.72, 7);
    legGeo.translate(0, 0.38, 0);
    const headGeo = new THREE.SphereGeometry(0.145, 7, 6);
    headGeo.translate(0, 1.56, 0);
    const capGeo = new THREE.CylinderGeometry(0.175, 0.155, 0.11, 8);
    capGeo.translate(0, 1.68, 0.02);

    const navyMat = new THREE.MeshStandardMaterial({ color: 0x183457, roughness: 0.70 });
    const darkPantMat = new THREE.MeshStandardMaterial({ color: 0x112033, roughness: 0.80 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe2b695, roughness: 0.72 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xf0f4f8, roughness: 0.45 });

    this.offBodyInst = new THREE.InstancedMesh(bodyGeo, navyMat, this.maxOfficers);
    this.offArmLInst = new THREE.InstancedMesh(armL, navyMat, this.maxOfficers);
    this.offArmRInst = new THREE.InstancedMesh(armR, navyMat, this.maxOfficers);
    this.offLegInst = new THREE.InstancedMesh(legGeo, darkPantMat, this.maxOfficers);
    this.offHeadInst = new THREE.InstancedMesh(headGeo, skinMat, this.maxOfficers);
    this.offCapInst = new THREE.InstancedMesh(capGeo, capMat, this.maxOfficers);
    for (const m of [this.offBodyInst, this.offArmLInst, this.offArmRInst, this.offLegInst, this.offHeadInst, this.offCapInst]) {
      m.frustumCulled = false;
      this.group.add(m);
    }

    for (let i = 0; i < this.maxOfficers; i++) {
      this.officers.push({
        active: false,
        x: 0, y: -200, z: 0,
        heading: 0,
        hp: 55,
        fireCooldown: 1.0,
        recoil: 0,
        gaitPhase: i * 1.1,
        speed: 0,
        radius: 0.45,
      });
    }
    this._syncOfficers(0.016);
  }

  _buildBarricadePool() {
    const barrierGltf = this.assets?.models?.prop_barrier;
    let barGeo, barMat;
    if (barrierGltf) {
      const { parts } = extractNormalizedParts(barrierGltf.scene, { targetHeight: 1.15, centerXZ: true });
      barGeo = mergeColoredParts(parts, { defaultHex: 0xd9382c });
      barMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.48, metalness: 0.42 });
    } else {
      barGeo = new THREE.BoxGeometry(3.2, 1.05, 0.55);
      barGeo.translate(0, 0.52, 0);
      barMat = new THREE.MeshStandardMaterial({ color: 0xd9352b, roughness: 0.55 });
    }

    this.barricadeInst = new THREE.InstancedMesh(barGeo, barMat, 6);
    this.barricadeInst.frustumCulled = false;
    this.group.add(this.barricadeInst);

    const lampGeo = new THREE.SphereGeometry(0.18, 6, 5);
    this.barLampMat = new THREE.MeshBasicMaterial({ color: 0xffaa1d, toneMapped: false });
    this.barLampInst = new THREE.InstancedMesh(lampGeo, this.barLampMat, 6);
    this.barLampInst.frustumCulled = false;
    this.group.add(this.barLampInst);

    for (let i = 0; i < 6; i++) {
      this.barricades.push({ active: false, x: 0, y: -200, z: 0, yaw: 0, radius: 1.55 });
    }
    this._syncBarricades();
  }

  _syncOfficers(step = 0.016) {
    if (this.useSkinnedOfficers) {
      for (let i = 0; i < this.maxOfficers; i++) {
        const o = this.officers[i];
        if (!o.active) {
          o.meshRoot.visible = false;
          continue;
        }
        o.meshRoot.visible = true;
        o.meshRoot.position.set(o.x, o.y, o.z);
        o.meshRoot.rotation.set(0, o.heading, 0);
        o.recoil = Math.max(0, (o.recoil || 0) - step * 4.5);
        const state = o.speed > 3.0 ? 'run' : o.speed > 0.3 ? 'walk' : 'aim';
        o.rig.applyPose({
          state,
          phase: o.gaitPhase,
          time: this.elapsed + i,
          speed: o.speed,
          armed: 1,
          recoil: o.recoil,
          dt: step,
        });
      }
      return;
    }

    for (let i = 0; i < this.maxOfficers; i++) {
      const o = this.officers[i];
      if (!o.active) {
        _dummy.position.set(0, -200, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.offBodyInst.setMatrixAt(i, _dummy.matrix);
        this.offArmLInst.setMatrixAt(i, _dummy.matrix);
        this.offArmRInst.setMatrixAt(i, _dummy.matrix);
        this.offLegInst.setMatrixAt(i, _dummy.matrix);
        this.offHeadInst.setMatrixAt(i, _dummy.matrix);
        this.offCapInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      const bob = Math.abs(Math.sin(o.gaitPhase)) * (o.speed > 0.5 ? 0.06 : 0);
      _dummy.position.set(o.x, o.y + bob, o.z);
      _dummy.rotation.set(0, o.heading, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      this.offBodyInst.setMatrixAt(i, _dummy.matrix);
      this.offArmLInst.setMatrixAt(i, _dummy.matrix);
      this.offArmRInst.setMatrixAt(i, _dummy.matrix);
      this.offLegInst.setMatrixAt(i, _dummy.matrix);
      this.offHeadInst.setMatrixAt(i, _dummy.matrix);
      this.offCapInst.setMatrixAt(i, _dummy.matrix);
    }
    this.offBodyInst.instanceMatrix.needsUpdate = true;
    this.offArmLInst.instanceMatrix.needsUpdate = true;
    this.offArmRInst.instanceMatrix.needsUpdate = true;
    this.offLegInst.instanceMatrix.needsUpdate = true;
    this.offHeadInst.instanceMatrix.needsUpdate = true;
    this.offCapInst.instanceMatrix.needsUpdate = true;
  }

  _syncBarricades() {
    const blink = Math.sin(this.elapsed * 12) > 0 ? 1.15 : 0.45;
    for (let i = 0; i < this.barricades.length; i++) {
      const b = this.barricades[i];
      if (!b.active) {
        _dummy.position.set(0, -200, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.barricadeInst.setMatrixAt(i, _dummy.matrix);
        this.barLampInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      _dummy.position.set(b.x, b.y, b.z);
      _dummy.rotation.set(0, b.yaw, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      this.barricadeInst.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(b.x, b.y + 1.18, b.z);
      _dummy.scale.setScalar(blink);
      _dummy.updateMatrix();
      this.barLampInst.setMatrixAt(i, _dummy.matrix);
    }
    this.barricadeInst.instanceMatrix.needsUpdate = true;
    this.barLampInst.instanceMatrix.needsUpdate = true;
  }

  /** Report a crime committed at (x, z) — handles witness checks & 1..5 star escalation! */
  reportCrime(type, x, z, minStars = 1) {
    if (this.freeMode) return;
    const heatTable = {
      carjack: 34,
      steal_police: 85,
      reckless_crash: 28,
      hit_pedestrian: 46,
      gunfire: 24,
      ram_police: 70,
      shoot_police: 85,
      destroy_police: 115,
      heist: 95,
    };

    // Minor crimes (gunfire / crash) require a nearby citizen or police cruiser to witness!
    if (type === 'gunfire' || type === 'reckless_crash') {
      const witnesses = this.pedestrians.queryNearby(x, z, 38, []);
      let copNear = false;
      for (const pc of this.vehicles.policeCars) {
        if (!pc.hidden && !pc.destroyed && Math.hypot(pc.position.x - x, pc.position.z - z) < 95) {
          copNear = true;
          break;
        }
      }
      if (witnesses.length === 0 && !copNear && this.stars === 0) return;
    }

    const add = heatTable[type] || 30;
    this.heat = Math.min(520, this.heat + add);
    this.lastKnownPos.set(x, this.worldPhysics.getPlayableSurface(x, z).y, z);
    this.spotted = true;
    this.evadeProgress = 0;

    // Map heat thresholds to 1..5 Stars
    let nextStars = this.stars;
    if (this.heat >= 380) nextStars = Math.max(nextStars, 5);
    else if (this.heat >= 260) nextStars = Math.max(nextStars, 4);
    else if (this.heat >= 155) nextStars = Math.max(nextStars, 3);
    else if (this.heat >= 75) nextStars = Math.max(nextStars, 2);
    else if (this.heat >= 22) nextStars = Math.max(nextStars, 1);
    nextStars = Math.max(nextStars, minStars);

    this.setWantedLevel(nextStars, true);
  }

  setWantedLevel(stars, playSound = true) {
    const clamped = clamp(Math.round(stars), 0, 5);
    const prev = this.stars;
    this.stars = clamped;
    if (clamped === 0) {
      this.heat = 0;
      this.spotted = false;
      this.evadeProgress = 0;
      this.arrestProgress = 0;
      this._releaseAllUnits();
    } else {
      const floors = [0, 26, 80, 160, 265, 385];
      this.heat = Math.max(this.heat, floors[clamped]);
      this.spotted = true;
      this.evadeProgress = 0;
      if (clamped > prev && playSound) {
        this.audio.playWantedSting();
      }
    }
    if (clamped !== prev) {
      this.onStarsChanged?.(clamped, prev);
    }
  }

  clearWanted(silent = false) {
    const prev = this.stars;
    this.setWantedLevel(0, false);
    if (!silent && prev > 0) {
      this.onToast?.('HEAT CLEARED!', 'bonus');
    }
  }

  _releaseAllUnits() {
    for (const p of this.pursuers) {
      const v = p.vehicle;
      v.policePursuit = false;
      v.sirenActive = false;
      if (!v.playerControlled && !v.destroyed) {
        // Re-attach smoothly to nearest traffic lane so cruiser resumes peaceful coastal patrol!
        this._returnCruiserToPatrol(v);
      }
    }
    this.pursuers.length = 0;

    for (const o of this.officers) o.active = false;
    for (const b of this.barricades) b.active = false;
    this._syncOfficers();
    this._syncBarricades();

    if (this.livingWorld?.heli) {
      this.livingWorld.heli.overrideActive = false;
      this.livingWorld.heli.overrideSpotStrength = 0;
    }
    this.vfx.setHeliGroundSpot(false);
    this.sirenLightRed.intensity = 0;
    this.sirenLightBlue.intensity = 0;
    this.heliActive = false;
    this.sirenIntensity = 0;
  }

  _returnCruiserToPatrol(v) {
    let bestLane = null;
    let bestD2 = Infinity;
    for (let i = 0; i < this.vehicles.lanes.length; i++) {
      const l = this.vehicles.lanes[i];
      if (l.points.length < 2) continue;
      const p0 = l.points[0];
      const d2 = (p0.x - v.position.x) ** 2 + (p0.z - v.position.z) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestLane = l;
      }
    }
    if (bestLane) {
      v.lane = bestLane;
      v.nextLane = this.vehicles._pickNextLane(bestLane, v);
      v.mode = 'lane';
      v.connector = null;
      v.dist = 2;
      v.aiControlled = true;
      v.isParked = false;
      v.speed = 6;
    }
  }

  /** Pick a road node ~105..155m away from player for out-of-sight cruiser dispatch */
  _findSpawnRoadNode(px, pz, minD = 90, maxD = 165) {
    const nodes = this.cityData.roadGraph.nodes;
    const cands = [];
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.type === 'endpoint' || n.type === 'bridge' || n.id === 'w2_zm180') continue;
      const d = Math.hypot(n.x - px, n.z - pz);
      if (d >= minD && d <= maxD) cands.push(n);
    }
    if (cands.length > 0) return cands[Math.floor(Math.random() * cands.length)];
    return this.worldPhysics.findNearestNode(px + 95, pz);
  }

  _ensurePursuerCount(px, pz) {
    const desired = this.stars === 0 ? 0 : Math.min(6, this.stars + 1);

    // Prune destroyed or player-stolen cruisers
    for (let i = this.pursuers.length - 1; i >= 0; i--) {
      const v = this.pursuers[i].vehicle;
      if (v.destroyed || v.playerControlled || v.hidden) {
        v.policePursuit = false;
        this.pursuers.splice(i, 1);
      }
    }

    // Recruit available police cruisers from the living city!
    while (this.pursuers.length < desired) {
      let bestCar = null;
      let bestDist = Infinity;
      for (const pc of this.vehicles.policeCars) {
        if (pc.hidden || pc.destroyed || pc.playerControlled || pc.policePursuit) continue;
        const d = Math.hypot(pc.position.x - px, pc.position.z - pz);
        if (d < bestDist) {
          bestDist = d;
          bestCar = pc;
        }
      }
      if (!bestCar) break;

      bestCar.policePursuit = true;
      bestCar.aiControlled = false;
      bestCar.isParked = false;
      bestCar.sirenActive = true;
      bestCar.hp = bestCar.maxHp;

      // If recruited cruiser is way across the map (>195m), dispatch it cleanly from a nearby perimeter avenue!
      if (bestDist > 195) {
        const sp = this._findSpawnRoadNode(px, pz, 95, 145);
        if (sp) {
          bestCar.position.set(sp.x, sp.y + 0.02, sp.z);
          bestCar.heading = Math.atan2(px - sp.x, pz - sp.z);
          bestCar.speed = 14;
        }
      }

      this.pursuers.push({
        vehicle: bestCar,
        path: [],
        pathIdx: 0,
        repathTimer: 0,
        flankSign: this.pursuers.length % 2 === 0 ? 1 : -1,
        stuckTimer: 0,
        deployCooldown: 2.0,
      });
    }
  }

  _spawnOfficerNear(x, z, px, pz) {
    const slot = this.officers.find((o) => !o.active);
    if (!slot) return null;
    const res = this.worldPhysics.resolveCircle(x, z, 0.5);
    const surf = this.worldPhysics.getPlayableSurface(res.x, res.z);
    if (surf.y < 0.5) return null;
    slot.active = true;
    slot.x = res.x;
    slot.y = surf.y;
    slot.z = res.z;
    slot.heading = Math.atan2(px - res.x, pz - res.z);
    slot.hp = 55;
    slot.fireCooldown = 1.0 + Math.random() * 0.6;
    slot.speed = 0;
    return slot;
  }

  _deployRoadblockAhead(player) {
    // Place 2 destructible barricades across a major road node ~95-130m ahead of player's heading!
    const fwdX = Math.sin(player.heading);
    const fwdZ = Math.cos(player.heading);
    const lookX = player.position.x + fwdX * 112;
    const lookZ = player.position.z + fwdZ * 112;
    const node = this.worldPhysics.findNearestNode(lookX, lookZ);
    if (!node || node.isRoundabout || node.type === 'bridge') return;
    if (Math.hypot(node.x - player.position.x, node.z - player.position.z) < 62) return;

    const toNodeX = node.x - player.position.x;
    const toNodeZ = node.z - player.position.z;
    const yaw = Math.atan2(toNodeX, toNodeZ);
    const rx = -Math.cos(yaw);
    const rz = Math.sin(yaw);

    const b0 = this.barricades[0];
    const b1 = this.barricades[1];
    b0.active = true;
    b0.x = node.x + rx * 2.2;
    b0.z = node.z + rz * 2.2;
    b0.y = this.worldPhysics.getPlayableSurface(b0.x, b0.z).y;
    b0.yaw = yaw + 0.14;

    b1.active = true;
    b1.x = node.x - rx * 2.2;
    b1.z = node.z - rz * 2.2;
    b1.y = this.worldPhysics.getPlayableSurface(b1.x, b1.z).y;
    b1.yaw = yaw - 0.14;

    // Station an armed officer behind the roadblock
    this._spawnOfficerNear(node.x + Math.sin(yaw) * 3.5, node.z + Math.cos(yaw) * 3.5, player.position.x, player.position.z);
    this.roadblockCooldown = 18.0;
    this.onToast?.('POLICE ROADBLOCK AHEAD!', 'alert');
  }

  /** Hit test against active police officers (called by GameManager on player shot/melee) */
  damageOfficer(officer, dmg, player) {
    if (!officer.active) return false;
    officer.hp -= dmg;
    this.vfx.spawnSparks(officer.x, officer.y + 1.1, officer.z, 6, 0xff5a45);
    this.reportCrime('shoot_police', player.position.x, player.position.z, Math.max(2, this.stars));
    if (officer.hp <= 0) {
      officer.active = false;
      this.vfx.spawnSmoke(officer.x, officer.y + 0.8, officer.z, false, 3);
      player.addCash(100, 'OFFICER DOWN');
      return true;
    }
    return false;
  }

  update(dt, player) {
    const step = Math.min(dt, 0.05);
    this.elapsed += step;

    if (this.stars <= 0 || !player.active || player.hp <= 0) {
      this.sirenIntensity = 0;
      this.arrestProgress = Math.max(0, this.arrestProgress - step * 2);
      return;
    }

    const px = player.position.x;
    const pz = player.position.z;
    const pSpd = player.vehicle ? player.vehicle.speed : Math.hypot(player.velocity.x, player.velocity.z);

    this._ensurePursuerCount(px, pz);

    // Roadblock deployment at 3+ stars
    if (this.stars >= 3) {
      this.roadblockCooldown -= step;
      if (this.roadblockCooldown <= 0 && pSpd > 10) {
        this._deployRoadblockAhead(player);
      }
    }

    // Check if player smashed straight through a police barricade!
    if (player.vehicle && pSpd > 8) {
      for (let i = 0; i < this.barricades.length; i++) {
        const b = this.barricades[i];
        if (!b.active) continue;
        if (Math.hypot(px - b.x, pz - b.z) < 3.4) {
          b.active = false;
          this.vfx.spawnSparks(b.x, b.y + 0.8, b.z, 14, 0xff6432);
          this.vfx.spawnSmoke(b.x, b.y + 0.6, b.z, false, 4);
          this.audio.playCrash(0.65);
          player.camShake = Math.max(player.camShake, 0.45);
          player.addCash(100, 'ROADBLOCK SMASH');
          this.onToast?.('ROADBLOCK SMASHED! +$100', 'bonus');
        }
      }
    }

    let anySight = false;
    let nearestCopDist = Infinity;

    // 1. Update Pursuing Police Cruisers!
    const topCopSpeed = 23 + this.stars * 3.2; // Escalates smoothly from 26m/s (1★) to 39m/s (5★)
    for (let i = 0; i < this.pursuers.length; i++) {
      const p = this.pursuers[i];
      const v = p.vehicle;
      if (v.destroyed) continue;

      const distToPlayer = Math.hypot(px - v.position.x, pz - v.position.z);
      if (distToPlayer < nearestCopDist) nearestCopDist = distToPlayer;

      // Recycle cruiser if way too far behind (>230m) so chases never go empty
      if (distToPlayer > 235 && this.spotted) {
        const sp = this._findSpawnRoadNode(px, pz, 100, 150);
        if (sp) {
          v.position.set(sp.x, sp.y + 0.02, sp.z);
          v.heading = Math.atan2(px - sp.x, pz - sp.z);
          v.speed = 16;
          p.path = [];
        }
      }

      // Vision cone & Line-of-Sight check!
      const sightRange = 78 + this.stars * 7;
      if (distToPlayer < sightRange && this.worldPhysics.hasLineOfSight(v.position.x, v.position.z, px, pz, sightRange)) {
        anySight = true;
        this.lastKnownPos.set(px, player.position.y, pz);
      }

      // Target coordinate: live player if spotted, else lastKnownPos!
      const tgtX = this.spotted ? px : this.lastKnownPos.x;
      const tgtZ = this.spotted ? pz : this.lastKnownPos.z;
      const distToTgt = Math.hypot(tgtX - v.position.x, tgtZ - v.position.z);

      // Recompute road-graph path periodically when navigating streets
      p.repathTimer -= step;
      if (distToTgt > 42 && p.repathTimer <= 0) {
        p.repathTimer = 1.0 + i * 0.25;
        p.path = this.worldPhysics.findRoadPath(v.position.x, v.position.z, tgtX, tgtZ);
        p.pathIdx = 1;
      }

      let steerTgtX = tgtX;
      let steerTgtZ = tgtZ;
      if (distToTgt > 38 && p.path && p.path.length > 1) {
        while (p.pathIdx < p.path.length - 1 && Math.hypot(p.path[p.pathIdx].x - v.position.x, p.path[p.pathIdx].z - v.position.z) < 16) {
          p.pathIdx++;
        }
        steerTgtX = p.path[p.pathIdx].x;
        steerTgtZ = p.path[p.pathIdx].z;
      } else if (distToPlayer < 35 && distToPlayer > 7 && player.vehicle) {
        // Flanking PIT maneuver offset!
        const lead = clamp(distToPlayer * 0.25, 2, 10);
        steerTgtX = px + Math.sin(player.heading) * lead - Math.cos(player.heading) * p.flankSign * 2.4;
        steerTgtZ = pz + Math.cos(player.heading) * lead + Math.sin(player.heading) * p.flankSign * 2.4;
      }

      // Knockback handling if player just rammed this cruiser
      if (v.knockTimer > 0) {
        v.knockTimer -= step;
        const kx = v.position.x + v.knockVx * step;
        const kz = v.position.z + v.knockVz * step;
        const kr = this.worldPhysics.resolveCircle(kx, kz, 1.85);
        const ks = this.worldPhysics.getPlayableSurface(kr.x, kr.z);
        if (ks.y > 0.6 || ks.onBridge) v.position.set(kr.x, ks.y + 0.02, kr.z);
        v.knockVx *= Math.exp(-4.5 * step);
        v.knockVz *= Math.exp(-4.5 * step);
        continue;
      }

      const desiredYaw = Math.atan2(steerTgtX - v.position.x, steerTgtZ - v.position.z);
      let dyaw = desiredYaw - v.heading;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;

      const maxTurn = 2.85 * step;
      v.heading += clamp(dyaw, -maxTurn, maxTurn);

      // Slow down cleanly to surround player when very close & player on foot/stopped
      let targetSpd = topCopSpeed;
      if (Math.abs(dyaw) > 0.85) targetSpd *= 0.48;
      if (!player.vehicle && distToPlayer < 14) targetSpd = Math.min(targetSpd, 4.5);
      if (distToPlayer < 6.2 && pSpd < 3.0) targetSpd = 0;

      if (v.speed < targetSpd) v.speed = Math.min(targetSpd, v.speed + 15.5 * step);
      else v.speed = Math.max(targetSpd, v.speed - 22.0 * step);
      v.braking = targetSpd < v.speed - 1.5 ? 1 : 0;

      const nx = v.position.x + Math.sin(v.heading) * v.speed * step;
      const nz = v.position.z + Math.cos(v.heading) * v.speed * step;

      // Avoid driving off piers/into open water
      if (this.worldPhysics.isSolidGround(nx, nz, 0.45)) {
        const res = this.worldPhysics.resolveCircle(nx, nz, 1.75);
        const surf = this.worldPhysics.getPlayableSurface(res.x, res.z);
        v.position.set(res.x, surf.y + 0.02, res.z);
        if (res.hit) {
          v.speed *= 0.45;
          // Slide steering tangent away from wall so police NEVER get wedged on buildings!
          v.heading += (p.flankSign) * 1.15 * step;
          p.stuckTimer += step;
        } else {
          p.stuckTimer = Math.max(0, p.stuckTimer - step);
        }
      } else {
        v.heading += Math.PI * 0.6 * step;
        v.speed *= 0.4;
      }

      // Separate from other pursuing cruisers so they fan out cleanly
      for (let j = i + 1; j < this.pursuers.length; j++) {
        const ov = this.pursuers[j].vehicle;
        const dx = v.position.x - ov.position.x;
        const dz = v.position.z - ov.position.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.01 && d < 4.5) {
          const push = (4.5 - d) * 0.5;
          v.position.x += (dx / d) * push;
          v.position.z += (dz / d) * push;
          ov.position.x -= (dx / d) * push;
          ov.position.z -= (dz / d) * push;
        }
      }

      // Deploy armed foot officer when cruiser closes in on a slow / on-foot player!
      p.deployCooldown -= step;
      if (p.deployCooldown <= 0 && distToPlayer < 24 && pSpd < 9.0) {
        const activeCount = this.officers.filter((o) => o.active).length;
        if (activeCount < Math.min(this.maxOfficers, this.stars * 2)) {
          const sx = v.position.x + Math.cos(v.heading) * 2.3;
          const sz = v.position.z - Math.sin(v.heading) * 2.3;
          this._spawnOfficerNear(sx, sz, px, pz);
          p.deployCooldown = 7.5;
        }
      }

      v.velocity.set(Math.sin(v.heading) * v.speed, 0, Math.cos(v.heading) * v.speed);
    }

    // 2. Update Armed Foot Officers!
    for (let i = 0; i < this.maxOfficers; i++) {
      const o = this.officers[i];
      if (!o.active) continue;
      const dx = px - o.x;
      const dz = pz - o.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 140) {
        o.active = false;
        continue;
      }
      if (dist < nearestCopDist) nearestCopDist = dist;

      const hasLos = dist < 56 && this.worldPhysics.hasLineOfSight(o.x, o.z, px, pz, 58);
      if (hasLos) {
        anySight = true;
        this.lastKnownPos.set(px, player.position.y, pz);
      }

      o.heading = Math.atan2(dx, dz);
      // Move in to arrest (1 star) or close to combat range (~13m at 2+ stars)
      const holdDist = this.stars >= 2 ? 12.5 : 2.6;
      if (dist > holdDist || !hasLos) {
        const spd = 5.1;
        const candX = o.x + (dx / (dist || 1)) * spd * step;
        const candZ = o.z + (dz / (dist || 1)) * spd * step;
        if (this.worldPhysics.isSolidGround(candX, candZ, 0.35)) {
          const res = this.worldPhysics.resolveCircle(candX, candZ, 0.45);
          o.x = res.x;
          o.z = res.z;
          o.y = this.worldPhysics.getPlayableSurface(o.x, o.z).y;
        }
        o.speed = spd;
        o.gaitPhase += step * 11;
      } else {
        o.speed = 0;
      }

      // Hit by player car!
      if (player.vehicle && dist < player.vehicle.halfWidth + 1.0 && pSpd > 6.5) {
        this.damageOfficer(o, 65, player);
        this.audio.playCrash(0.35);
        continue;
      }

      // Fire weapon at 2+ stars when LOS clear!
      if (this.stars >= 2 && hasLos && dist < 44) {
        o.fireCooldown -= step;
        if (o.fireCooldown <= 0) {
          o.fireCooldown = clamp(1.35 - this.stars * 0.14, 0.6, 1.3) + Math.random() * 0.4;
          o.recoil = 1.0;
          const aimX = dx / (dist || 1) + (Math.random() - 0.5) * 0.12;
          const aimZ = dz / (dist || 1) + (Math.random() - 0.5) * 0.12;
          const aimY = ((player.position.y + 1.0) - (o.y + 1.35)) / (dist || 1);
          const len = Math.hypot(aimX, aimY, aimZ) || 1;
          this.vfx.spawnTracer(o.x, o.y + 1.35, o.z, aimX / len, aimY / len, aimZ / len, 0x7ac8ff, 115, 0.32);
          this.audio.playGunshot('enemy');

          // Fair hit chance scaled by distance & player speed (rewards moving & taking cover!)
          const hitProb = clamp((1 - dist / 46) * (pSpd > 14 ? 0.22 : 0.44), 0.08, 0.48);
          if (Math.random() < hitProb) {
            if (player.vehicle) {
              player.damageVehicle(player.vehicle, 4.5);
              player.takeDamage(2.5);
            } else {
              player.takeDamage(6.5);
            }
          }
        }
      }
    }

    // 3. Police Helicopter Pursuit Takeover (3+ Stars!)
    if (this.stars >= 3 && this.livingWorld?.heli) {
      this.heliActive = true;
      const h = this.livingWorld.heli;
      h.overrideActive = true;
      this.heliOrbitAngle += step * 0.42;
      const orbitR = 32;
      const tx = (this.spotted ? px : this.lastKnownPos.x) + Math.cos(this.heliOrbitAngle) * orbitR;
      const tz = (this.spotted ? pz : this.lastKnownPos.z) + Math.sin(this.heliOrbitAngle) * orbitR;
      const ty = Math.max(player.position.y + 44, 48);
      h.overridePos.set(tx, ty, tz);
      h.overrideYaw = Math.atan2(px - h.group.position.x, pz - h.group.position.z);
      h.overridePitch = 0.14;
      h.overrideSpotStrength = 0.42;

      const hDist = Math.hypot(px - h.group.position.x, pz - h.group.position.z);
      if (hDist < 62) {
        anySight = true;
        this.lastKnownPos.set(px, player.position.y, pz);
      }
      // Project volumetric searchlight circle onto the street around player (softer in daylight, vivid at night!)
      const spotX = this.spotted ? px : this.lastKnownPos.x;
      const spotZ = this.spotted ? pz : this.lastKnownPos.z;
      const spotY = this.worldPhysics.getPlayableSurface(spotX, spotZ).y;
      const nightGlow = this.livingWorld?.heliSpotMat?.uniforms?.uStrength?.value || 0;
      const spotOp = (this.spotted ? 0.22 : 0.12) + nightGlow * 0.52;
      this.vfx.setHeliGroundSpot(true, spotX, spotY, spotZ, spotOp);

      // At 4+ stars helicopter fires periodic suppressive bursts!
      if (this.stars >= 4 && hDist < 72 && this.spotted) {
        this.heliFireTimer -= step;
        if (this.heliFireTimer <= 0) {
          this.heliFireTimer = 1.9 + Math.random() * 0.7;
          const hx = h.group.position.x, hy = h.group.position.y - 1.5, hz = h.group.position.z;
          const ddx = px - hx, ddy = (player.position.y + 0.8) - hy, ddz = pz - hz;
          const l = Math.hypot(ddx, ddy, ddz) || 1;
          this.vfx.spawnTracer(hx, hy, hz, ddx / l, ddy / l, ddz / l, 0xffaa44, 130, 0.45);
          this.audio.playGunshot('enemy');
          if (Math.random() < (pSpd > 18 ? 0.18 : 0.35)) {
            if (player.vehicle) player.damageVehicle(player.vehicle, 6);
            else player.takeDamage(7);
          }
        }
      }
    } else if (this.heliActive && this.livingWorld?.heli) {
      this.livingWorld.heli.overrideActive = false;
      this.livingWorld.heli.overrideSpotStrength = 0;
      this.vfx.setHeliGroundSpot(false);
      this.heliActive = false;
    }

    // 3b. Dynamic Red/Blue Police Siren Wash Light on closest pursuing cruiser (or player stolen cruiser!)
    let sirenHost = (player.vehicle?.isPolice && player.vehicle?.sirenActive) ? player.vehicle : null;
    if (!sirenHost) {
      let bestD = 90;
      for (const p of this.pursuers) {
        if (p.vehicle.destroyed) continue;
        const d = Math.hypot(p.vehicle.position.x - px, p.vehicle.position.z - pz);
        if (d < bestD) { bestD = d; sirenHost = p.vehicle; }
      }
    }
    if (sirenHost) {
      const flash = Math.sin(this.elapsed * 18) > 0;
      this.sirenLightRed.position.set(sirenHost.position.x, sirenHost.position.y + 2.3, sirenHost.position.z);
      this.sirenLightBlue.position.set(sirenHost.position.x, sirenHost.position.y + 2.3, sirenHost.position.z);
      this.sirenLightRed.intensity = flash ? 22 : 1;
      this.sirenLightBlue.intensity = flash ? 1 : 22;
    } else {
      this.sirenLightRed.intensity = 0;
      this.sirenLightBlue.intensity = 0;
    }

    // 4. Spotted vs Evading Cooldown Logic
    this.spotted = anySight;
    if (this.spotted) {
      this.evadeProgress = Math.max(0, this.evadeProgress - step * 0.35);
    } else {
      const evadeDuration = 9.0 + this.stars * 2.4;
      this.evadeProgress += step / evadeDuration;
      if (this.evadeProgress >= 1.0) {
        const bonus = this.stars * 300;
        const oldStars = this.stars;
        this.clearWanted(true);
        player.addCash(bonus, 'POLICE ESCAPE');
        this.audio.playMissionComplete();
        this.onEscaped?.(oldStars, bonus);
        return;
      }
    }

    // 5. DETAINED (Arrest) Mechanics — tense 2.6s capture window when pinned!
    const pinned = !player.vehicle || pSpd < 2.8;
    if (pinned && nearestCopDist < 6.8) {
      this.arrestProgress += step * 0.38;
      if (this.arrestProgress >= 1.0) {
        this.arrestProgress = 1.0;
        this.onDetained?.();
        return;
      }
    } else {
      this.arrestProgress = Math.max(0, this.arrestProgress - step * 0.85);
    }

    // 6. Siren proximity audio factor (plus player's own stolen police siren!)
    const copProx = clamp(1 - nearestCopDist / 135, 0, 1);
    const playerSiren = player.vehicle?.isPolice && player.vehicle?.sirenActive ? 0.72 : 0;
    this.sirenIntensity = Math.max(copProx * (this.spotted ? 1.0 : 0.55), playerSiren);

    this._syncOfficers(step);
    this._syncBarricades();
  }
}
