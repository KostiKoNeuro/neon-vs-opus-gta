/**
 * Solmara: Sun & Sirens — 5 Hand-Crafted Open-World Crime Missions,
 * Armed Syndicate Enforcers, 12 Hidden Gold Stashes & District Progression.
 *
 * Missions showcase every landmark & district of Solmara:
 *   1. SUNLIT INTERCEPT    (Aurelia Core -> Puente del Sol -> Faro Solmara)
 *   2. CANALE CONTRABAND   (Canale Verde Quays -> Solvana Alta Hilltop)
 *   3. CRANE YARD HEIST    (Porto Ferro Gantry Cranes -> Museo Solmara)
 *   4. OBSERVATORY BLACKOUT(Observatorio Helios Cliff Drive -> La Ribera Pier)
 *   5. THE SOLMARA SCORE   (Torre Solmara Vault -> Citywide 4-Star Escape -> Marina)
 */

import * as THREE from 'three';
import { clamp } from '../city/config.js';
import { cloneSkinnedCharacter, extractNormalizedParts, mergeColoredParts } from '../assets/assetLoader.js';
import { CharacterRigAnimator } from './characterRig.js';

const _dummy = new THREE.Object3D();

export const MISSION_DEFS = [
  {
    id: 0,
    code: 'M1',
    title: 'SUNLIT INTERCEPT',
    district: 'Aurelia Core → Punta Faro',
    reward: 1500,
    startX: 84,
    startZ: 24.4,
    briefing: 'Elena: "A Directorate courier is speeding down Avenida del Sol in a gold sedan. Intercept him, grab the ledger, and drop it at Faro Solmara!"',
    summary: 'Chase down the gold courier sedan, seize the ledger, and deliver it across Puente del Sol to the lighthouse.',
  },
  {
    id: 1,
    code: 'M2',
    title: 'CANALE CONTRABAND',
    district: 'Canale Verde → Solvana Alta',
    reward: 2500,
    startX: -54,
    startZ: 64,
    briefing: 'Elena: "Three syndicate crates are hidden along the Canale Verde market quays. Watch out for armed enforcers — haul all three up to Solvana Alta!"',
    summary: 'Clear Syndicate enforcers, grab 3 contraband crates along the Grand Canal, and escape up to Solvana Piazza.',
  },
  {
    id: 2,
    code: 'M3',
    title: 'CRANE YARD HEIST',
    district: 'Porto Ferro → Museo Solmara',
    reward: 3500,
    startX: 315,
    startZ: 120,
    briefing: 'Elena: "A custom V12 prototype roadster just unloaded under the Porto Ferro gantry cranes. Steal it, punch through the cops, and deliver it to Museo Solmara!"',
    summary: 'Boost the turquoise V12 Prototype from Porto Ferro container yard and deliver it intact to Museo Solmara.',
  },
  {
    id: 3,
    code: 'M4',
    title: 'OBSERVATORY BLACKOUT',
    district: 'Cabo Helios → La Ribera Pier',
    reward: 5000,
    startX: 204,
    startZ: -265,
    briefing: 'Elena: "Three Directorate Signal Vans are transmitting from Observatorio Helios. Smash or shoot all three into wrecks, lose the chopper, and meet me at the Ferris Wheel pier!"',
    summary: 'Wreck 3 armored Signal Relay Vans on Cabo Helios cliff drive, evade the pursuit, and rendezvous at La Ribera.',
  },
  {
    id: 4,
    code: 'M5',
    title: 'THE SOLMARA SCORE',
    district: 'Torre Solmara → Citywide Escape',
    reward: 10000,
    startX: 120,
    startZ: -14,
    briefing: 'Elena: "This is the big one, Marco. Breach the Directorate Vault beneath Torre Solmara, survive the lockdown, blast through the escape route, and extract at La Ribera Marina!"',
    summary: 'Hold the Torre Solmara vault breach for 10 seconds, race through 3 escape checkpoints under 4-star heat, and extract.',
  },
];

// 12 Scenic Gold Stashes tucked across ALL 7 districts!
const STASH_COORDS = [
  { id: 'st_1',  name: 'Plaza del Sol Terrace',    x: 115,  z: 44 },
  { id: 'st_2',  name: 'Torre Solmara Colonnade',  x: 174,  z: -30 },
  { id: 'st_3',  name: 'Canale Market Quay',       x: -112, z: -18 },
  { id: 'st_4',  name: 'Grand Canal Basin',        x: -60,  z: -215 },
  { id: 'st_5',  name: 'Muelle del Sol Pier Tip',  x: -255, z: 274 },
  { id: 'st_6',  name: 'La Ribera Golden Cove',    x: -348, z: 162 },
  { id: 'st_7',  name: 'Solvana Fountain Piazza',  x: -235, z: -118 },
  { id: 'st_8',  name: 'Torre Campana Overlook',   x: -288, z: -195 },
  { id: 'st_9',  name: 'Museo Solmara Pergola',    x: 78,   z: -218 },
  { id: 'st_10', name: 'Observatorio Helios Rim',  x: 368,  z: -255 },
  { id: 'st_11', name: 'Porto Ferro Crane Quay',   x: 412,  z: 145 },
  { id: 'st_12', name: 'Faro Solmara Lighthouse',  x: 92,   z: 392 },
];

export class MissionSystem {
  constructor({ scene, cityData, worldPhysics, vehicles, pedestrians, police, vfx, audio, assets = null }) {
    this.scene = scene;
    this.cityData = cityData;
    this.worldPhysics = worldPhysics;
    this.vehicles = vehicles;
    this.pedestrians = pedestrians;
    this.police = police;
    this.vfx = vfx;
    this.audio = audio;
    this.assets = assets;
    this.freeMode = false;

    this.group = new THREE.Group();
    this.group.name = 'MissionEntities';
    this.scene.add(this.group);

    this.elapsed = 0;
    this.activeMission = null; // null or { id, phase, ... }
    this.completedMissions = new Set();
    this.nextMissionId = 0;

    // Live GPS target for minimap & HUD
    this.objectiveText = 'Drive to the Gold Beacon on Avenida Aurelia to start Mission 1';
    this.objectiveSub = '';
    this.gpsTarget = { x: MISSION_DEFS[0].startX, z: MISSION_DEFS[0].startZ, label: 'SUNLIT INTERCEPT', color: '#ffd452' };
    this.gpsPath = [];
    this.gpsRepathTimer = 0;

    // Pooled Armed Syndicate Enforcers (real animated CC0 Punk SkinnedMeshes!)
    this.maxEnemies = 8;
    this.enemies = [];
    this._buildEnemyPool();

    // Collectible Mission Crates / Ledger Case (CC0 Crate GLB!)
    this.pickups = [];
    this._buildPickupPool();

    // 12 Open-World Gold Stashes (1 InstancedMesh draw call!)
    this.stashes = STASH_COORDS.map((s) => ({
      ...s,
      y: this.worldPhysics.getPlayableSurface(s.x, s.z).y,
      collected: false,
    }));
    this._buildStashInst();

    // 3 Open-World Tactical Medkit Stations (Hospital Plaza, La Ribera Pier, Solvana Piazza!)
    this.medkits = [
      { x: 38,   z: 42,   name: 'Aurelia Clinic Medkit', cooldown: 0 },
      { x: -246, z: 142,  name: 'La Ribera First Aid',   cooldown: 0 },
      { x: -232, z: -136, name: 'Solvana Piazza Medkit', cooldown: 0 },
    ].map((m) => ({ ...m, y: this.worldPhysics.getPlayableSurface(m.x, m.z).y }));
    this._buildMedkitInst();

    // Callbacks wired by GameManager
    this.onRadio = null;
    this.onToast = null;
    this.onMissionComplete = null;
    this.onMissionFailed = null;
  }

  _buildEnemyPool() {
    const enemyGltf = this.assets?.models?.char_enemy;
    this.useSkinnedEnemies = Boolean(enemyGltf);

    if (this.useSkinnedEnemies) {
      for (let i = 0; i < this.maxEnemies; i++) {
        const ch = cloneSkinnedCharacter(enemyGltf, { targetHeight: 1.80 });
        ch.root.visible = false;
        this.group.add(ch.root);
        const rig = new CharacterRigAnimator(ch.root);
        this.enemies.push({
          active: false,
          x: 0, y: -200, z: 0,
          homeX: 0, homeZ: 0,
          heading: 0,
          hp: 65,
          fireCooldown: 1.0,
          recoil: 0,
          gaitPhase: i * 1.4,
          radius: 0.5,
          meshRoot: ch.root,
          rig,
        });
      }
      this._syncEnemies(0.016);
      return;
    }

    const bodyGeo = new THREE.CylinderGeometry(0.22, 0.18, 0.64, 8);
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

    const coatMat = new THREE.MeshStandardMaterial({ color: 0xd93c2e, roughness: 0.62 });
    const pantMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.8 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xdeb08c, roughness: 0.7 });

    this.enBodyInst = new THREE.InstancedMesh(bodyGeo, coatMat, this.maxEnemies);
    this.enArmLInst = new THREE.InstancedMesh(armL, coatMat, this.maxEnemies);
    this.enArmRInst = new THREE.InstancedMesh(armR, coatMat, this.maxEnemies);
    this.enLegInst = new THREE.InstancedMesh(legGeo, pantMat, this.maxEnemies);
    this.enHeadInst = new THREE.InstancedMesh(headGeo, skinMat, this.maxEnemies);
    for (const m of [this.enBodyInst, this.enArmLInst, this.enArmRInst, this.enLegInst, this.enHeadInst]) {
      m.frustumCulled = false;
      this.group.add(m);
    }

    for (let i = 0; i < this.maxEnemies; i++) {
      this.enemies.push({
        active: false,
        x: 0, y: -200, z: 0,
        homeX: 0, homeZ: 0,
        heading: 0,
        hp: 65,
        fireCooldown: 1.0,
        recoil: 0,
        gaitPhase: i * 1.4,
        radius: 0.5,
      });
    }
    this._syncEnemies(0.016);
  }

  _buildPickupPool() {
    const crateGltf = this.assets?.models?.prop_crate;
    let boxGeo;
    if (crateGltf) {
      const { parts } = extractNormalizedParts(crateGltf.scene, { targetHeight: 0.88, centerXZ: true });
      boxGeo = mergeColoredParts(parts, { defaultHex: 0xffcf48 });
    } else {
      boxGeo = new THREE.BoxGeometry(0.95, 0.65, 0.95);
    }
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffcf48,
      emissive: 0xffa820,
      emissiveIntensity: 0.95,
      roughness: 0.25,
      metalness: 0.6,
    });
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(boxGeo, mat);
      m.visible = false;
      this.group.add(m);
      this.pickups.push({ mesh: m, active: false, x: 0, y: 0, z: 0, label: '' });
    }
  }

  _buildStashInst() {
    const geo = new THREE.BoxGeometry(0.72, 0.48, 0.24);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffd75e,
      emissive: 0xffaa22,
      emissiveIntensity: 0.95,
      roughness: 0.22,
      metalness: 0.82,
    });
    this.stashInst = new THREE.InstancedMesh(geo, mat, this.stashes.length);
    this.stashInst.frustumCulled = false;
    this.group.add(this.stashInst);
    this._syncStashes();
  }

  _buildMedkitInst() {
    const boxGeo = new THREE.BoxGeometry(0.68, 0.44, 0.44);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x42f09a,
      emissive: 0x20c874,
      emissiveIntensity: 0.9,
      roughness: 0.28,
    });
    this.medkitInst = new THREE.InstancedMesh(boxGeo, mat, this.medkits.length);
    this.medkitInst.frustumCulled = false;
    for (let i = 0; i < this.medkits.length; i++) {
      const mk = this.medkits[i];
      _dummy.position.set(mk.x, mk.y + 0.8, mk.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      this.medkitInst.setMatrixAt(i, _dummy.matrix);
    }
    this.medkitInst.instanceMatrix.needsUpdate = true;
    this.group.add(this.medkitInst);
  }

  _syncEnemies(step = 0.016) {
    if (this.useSkinnedEnemies) {
      for (let i = 0; i < this.maxEnemies; i++) {
        const e = this.enemies[i];
        if (!e.active) {
          e.meshRoot.visible = false;
          continue;
        }
        e.meshRoot.visible = true;
        e.meshRoot.position.set(e.x, e.y, e.z);
        e.meshRoot.rotation.set(0, e.heading, 0);
        e.recoil = Math.max(0, (e.recoil || 0) - step * 4.5);
        e.rig.applyPose({
          state: 'aim',
          phase: e.gaitPhase,
          time: this.elapsed + i,
          speed: 0.6,
          armed: 2,
          recoil: e.recoil,
          dt: step,
        });
      }
      return;
    }

    for (let i = 0; i < this.maxEnemies; i++) {
      const e = this.enemies[i];
      if (!e.active) {
        _dummy.position.set(0, -200, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.enBodyInst.setMatrixAt(i, _dummy.matrix);
        this.enArmLInst.setMatrixAt(i, _dummy.matrix);
        this.enArmRInst.setMatrixAt(i, _dummy.matrix);
        this.enLegInst.setMatrixAt(i, _dummy.matrix);
        this.enHeadInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      _dummy.position.set(e.x, e.y, e.z);
      _dummy.rotation.set(0, e.heading, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      this.enBodyInst.setMatrixAt(i, _dummy.matrix);
      this.enArmLInst.setMatrixAt(i, _dummy.matrix);
      this.enArmRInst.setMatrixAt(i, _dummy.matrix);
      this.enLegInst.setMatrixAt(i, _dummy.matrix);
      this.enHeadInst.setMatrixAt(i, _dummy.matrix);
    }
    this.enBodyInst.instanceMatrix.needsUpdate = true;
    this.enArmLInst.instanceMatrix.needsUpdate = true;
    this.enArmRInst.instanceMatrix.needsUpdate = true;
    this.enLegInst.instanceMatrix.needsUpdate = true;
    this.enHeadInst.instanceMatrix.needsUpdate = true;
  }

  _syncStashes() {
    const t = this.elapsed;
    for (let i = 0; i < this.stashes.length; i++) {
      const s = this.stashes[i];
      if (s.collected) {
        _dummy.position.set(0, -200, 0);
        _dummy.scale.setScalar(0.001);
      } else {
        _dummy.position.set(s.x, s.y + 0.85 + Math.sin(t * 2.8 + i) * 0.22, s.z);
        _dummy.rotation.set(0, t * 1.9 + i, 0.15);
        _dummy.scale.setScalar(1.1);
      }
      _dummy.updateMatrix();
      this.stashInst.setMatrixAt(i, _dummy.matrix);
    }
    this.stashInst.instanceMatrix.needsUpdate = true;
  }

  _clearMissionEntities() {
    for (const e of this.enemies) e.active = false;
    for (const p of this.pickups) {
      p.active = false;
      p.mesh.visible = false;
    }
    Object.values(this.vehicles.missionVehicles).forEach((mv) => {
      if (!mv.playerControlled) {
        mv.hidden = true;
        mv.position.set(0, -500, 0);
        mv.destroyed = false;
        mv.hp = mv.maxHp;
        mv.burnFuse = 0;
        mv.speed = 0;
      }
    });
    this._syncEnemies();
  }

  _spawnEnemy(idx, x, z) {
    if (idx >= this.maxEnemies) return;
    const e = this.enemies[idx];
    const res = this.worldPhysics.resolveCircle(x, z, 0.55);
    const surf = this.worldPhysics.getPlayableSurface(res.x, res.z);
    e.active = true;
    e.x = res.x;
    e.y = surf.y;
    e.z = res.z;
    e.homeX = res.x;
    e.homeZ = res.z;
    e.hp = 60;
    e.fireCooldown = 1.0 + Math.random() * 0.6;
  }

  _placePickup(idx, x, z, label = '') {
    const p = this.pickups[idx];
    if (!p) return;
    const surf = this.worldPhysics.getPlayableSurface(x, z);
    p.active = true;
    p.x = x;
    p.y = surf.y;
    p.z = z;
    p.label = label;
    p.mesh.position.set(x, surf.y + 0.8, z);
    p.mesh.visible = true;
  }

  _placeMissionCar(mv, x, z, heading, colorHex, maxHp = 130) {
    const surf = this.worldPhysics.getPlayableSurface(x, z);
    mv.hidden = false;
    mv.destroyed = false;
    mv.burnFuse = 0;
    mv.maxHp = maxHp;
    mv.hp = maxHp;
    mv.isParked = false;
    mv.aiControlled = false;
    mv.playerControlled = false;
    mv.position.set(x, surf.y + 0.02, z);
    mv.heading = heading;
    mv.pitch = 0;
    mv.roll = 0;
    mv.speed = 0;
    this.vehicles.setVehicleColor(mv, colorHex);
  }

  /** Start a specific mission (0..4) cleanly! */
  startMission(missionId, player) {
    const def = MISSION_DEFS[missionId];
    if (!def) return;
    this._clearMissionEntities();

    this.activeMission = {
      id: missionId,
      def,
      phase: 'stage1',
      timer: 0,
      collected: 0,
      total: 1,
      checkpoints: [],
      cpIdx: 0,
      targetCars: [],
    };

    this.onRadio?.(def.briefing);
    this.onToast?.(`MISSION STARTED: ${def.title}`, 'mission');
    this.audio.playPickup(true);

    if (missionId === 0) {
      // M1: SUNLIT INTERCEPT — Gold Courier Sedan speeding east down Avenida del Sol toward Puente del Sol!
      const courier = this.vehicles.missionVehicles.courier;
      this._placeMissionCar(courier, 118, 122, Math.PI * 0.5, 0xf4c430, 115);
      const route = [
        { x: 195, z: 122 }, { x: 240, z: 122 }, { x: 240, z: 252 },
        { x: 240, z: 382 }, { x: 165, z: 386 }, { x: 112, z: 385 },
        { x: 165, z: 386 }, { x: 240, z: 382 }, { x: 240, z: 122 },
        { x: 115, z: 122 }, { x: 35, z: 122 }, { x: 35, z: 20 }, { x: 115, z: 20 },
      ];
      this.activeMission.courier = { vehicle: courier, route, idx: 0, speed: 15.5 };
      this.activeMission.targetCars = [courier];
      this.objectiveText = 'Intercept & disable the Gold Courier Sedan (ram or shoot!)';
      this.objectiveSub = 'Courier HP: 100%';
    } else if (missionId === 1) {
      // M2: CANALE CONTRABAND — 3 Crates along Canale Verde + 5 Syndicate guards -> Deliver to Solvana Alta!
      const cratePts = [
        { x: -112, z: 54 },
        { x: -56,  z: -10 },
        { x: -112, z: -108 },
      ];
      cratePts.forEach((pt, i) => this._placePickup(i, pt.x, pt.z, `Crate ${i + 1}`));
      this._spawnEnemy(0, -112, 46);
      this._spawnEnemy(1, -56, -2);
      this._spawnEnemy(2, -56, -18);
      this._spawnEnemy(3, -112, -100);
      this._spawnEnemy(4, -112, -118);
      this.activeMission.total = 3;
      this.objectiveText = 'Collect all 3 Syndicate Crates along Canale Verde';
      this.objectiveSub = 'Crates: 0 / 3';
    } else if (missionId === 2) {
      // M3: CRANE YARD HEIST — Steal Turquoise V12 Prototype under Porto Ferro cranes -> Deliver to Museo Solmara!
      const hyper = this.vehicles.missionVehicles.hyper;
      this._placeMissionCar(hyper, 382, 86, Math.PI, 0x1ee8d6, 150);
      hyper.isParked = true;
      this._spawnEnemy(0, 376, 82);
      this._spawnEnemy(1, 388, 92);
      this._spawnEnemy(2, 376, 95);
      this._spawnEnemy(3, 392, 78);
      this.activeMission.hyperCar = hyper;
      this.objectiveText = 'Steal the Turquoise V12 Prototype at Porto Ferro Cranes [F]';
      this.objectiveSub = 'Guarded by Port Syndicate';
    } else if (missionId === 3) {
      // M4: OBSERVATORY BLACKOUT — Destroy 3 Signal Relay Vans around Cabo Helios -> Rendezvous at La Ribera Pier!
      const v1 = this.vehicles.missionVehicles.van1;
      const v2 = this.vehicles.missionVehicles.van2;
      const v3 = this.vehicles.missionVehicles.van3;
      this._placeMissionCar(v1, 295, -264, 1.3, 0x222c38, 95);
      this._placeMissionCar(v2, 362, -238, 2.8, 0x222c38, 95);
      this._placeMissionCar(v3, 345, -142, 0.2, 0x222c38, 95);
      const cliffLoop = [
        { x: 265, z: -255 }, { x: 328, z: -260 }, { x: 363, z: -245 },
        { x: 358, z: -155 }, { x: 315, z: -80 }, { x: 195, z: -80 },
        { x: 195, z: -270 },
      ];
      this.activeMission.vans = [
        { vehicle: v1, route: cliffLoop, idx: 1, speed: 12.5 },
        { vehicle: v2, route: cliffLoop, idx: 3, speed: 13.5 },
        { vehicle: v3, route: cliffLoop, idx: 4, speed: 12.0 },
      ];
      this.activeMission.targetCars = [v1, v2, v3];
      this.activeMission.total = 3;
      this.objectiveText = 'Destroy all 3 Directorate Signal Vans near Observatorio Helios';
      this.objectiveSub = 'Signal Vans Remaining: 3';
      this.police.setWantedLevel(Math.max(this.police.stars, 2), true);
    } else if (missionId === 4) {
      // M5: THE SOLMARA SCORE — Breach Torre Solmara Plaza Vault (10s hold) -> 3 Escape Checkpoints -> La Ribera Marina!
      this.activeMission.vaultX = 120;
      this.activeMission.vaultZ = -14;
      this.activeMission.holdSec = 0;
      this.activeMission.holdTarget = 10.0;
      this.activeMission.checkpoints = [
        { x: -84, z: 20,  name: 'Puente Central (Grand Canal)' },
        { x: 35,  z: 120, name: 'Avenida del Sol Boulevard' },
        { x: 240, z: 252, name: 'Puente del Sol Mid-Span' },
      ];
      this._spawnEnemy(0, 128, -4);
      this._spawnEnemy(1, 112, -24);
      this._spawnEnemy(2, 130, -24);
      this.police.setWantedLevel(3, true);
      this.objectiveText = 'Hold inside the Torre Solmara Vault Breach Zone!';
      this.objectiveSub = 'Breach Progress: 0%';
    }

    this.gpsRepathTimer = 0;
    void player;
  }

  cancelMission(reason = '') {
    if (!this.activeMission) return;
    this._clearMissionEntities();
    this.activeMission = null;
    if (reason) this.onToast?.(reason, 'alert');
  }

  _completeActiveMission(player) {
    const m = this.activeMission;
    if (!m) return;
    const def = m.def;
    this.completedMissions.add(def.id);
    player.addCash(def.reward, def.title);
    this.audio.playMissionComplete();
    this._clearMissionEntities();
    this.activeMission = null;

    // Advance next available mission pointer
    this.nextMissionId = (def.id + 1) % MISSION_DEFS.length;
    for (let i = 0; i < MISSION_DEFS.length; i++) {
      if (!this.completedMissions.has(i)) {
        this.nextMissionId = i;
        break;
      }
    }

    const allDone = this.completedMissions.size >= MISSION_DEFS.length;
    this.onToast?.(
      allDone
        ? `KING OF SOLMARA! ALL 5 MISSIONS COMPLETE (+$${def.reward})`
        : `MISSION COMPLETE: ${def.title} (+$${def.reward})`,
      'mission'
    );
    this.onRadio?.(
      allDone
        ? 'Elena: "Unbelievable, Marco — the Directorate is finished and Solmara is yours! Enjoy the coast."'
        : `Elena: "Clean work on ${def.title}! $${def.reward} wired. Head to the next gold beacon whenever you're ready."`
    );
    this.onMissionComplete?.(def, allDone);
  }

  _driveRouteCar(entry, step, speedBoost = 1.0) {
    const v = entry.vehicle;
    if (v.hidden || v.destroyed || v.playerControlled) return;
    if (v.knockTimer > 0) return;

    const pt = entry.route[entry.idx];
    const dx = pt.x - v.position.x;
    const dz = pt.z - v.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 14) {
      entry.idx = (entry.idx + 1) % entry.route.length;
    }
    const desiredYaw = Math.atan2(dx, dz);
    let dy = desiredYaw - v.heading;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    v.heading += clamp(dy, -2.5 * step, 2.5 * step);

    const tgtSpd = entry.speed * speedBoost * (Math.abs(dy) > 0.7 ? 0.6 : 1.0);
    v.speed += (tgtSpd - v.speed) * Math.min(1, step * 4.5);

    const nx = v.position.x + Math.sin(v.heading) * v.speed * step;
    const nz = v.position.z + Math.cos(v.heading) * v.speed * step;
    const res = this.worldPhysics.resolveCircle(nx, nz, 1.8);
    const surf = this.worldPhysics.getPlayableSurface(res.x, res.z);
    if (surf.y > 0.6 || surf.onBridge) {
      v.position.set(res.x, surf.y + 0.02, res.z);
    }
    v.velocity.set(Math.sin(v.heading) * v.speed, 0, Math.cos(v.heading) * v.speed);
  }

  damageEnemy(enemy, dmg, player) {
    if (!enemy.active) return false;
    enemy.hp -= dmg;
    this.vfx.spawnSparks(enemy.x, enemy.y + 1.1, enemy.z, 6, 0xff5a45);
    if (enemy.hp <= 0) {
      enemy.active = false;
      this.vfx.spawnSmoke(enemy.x, enemy.y + 0.8, enemy.z, false, 3);
      player.addCash(150, 'ENFORCER DOWN');
      player.hp = Math.min(player.maxHp, player.hp + 15);
      this.onToast?.('SYNDICATE ENFORCER DOWN +$150', 'bonus');
      return true;
    }
    return false;
  }

  /** Complete ray/melee combat hit resolver against Enemies, Police, Vehicles & Pedestrians! */
  handlePlayerShot(shot, player) {
    const { origin, dir, damage, range, type } = shot;
    let hitSomething = false;

    const testSphere = (cx, cy, cz, rad) => {
      const ocX = cx - origin.x, ocY = cy - origin.y, ocZ = cz - origin.z;
      const proj = ocX * dir.x + ocY * dir.y + ocZ * dir.z;
      if (proj < 0 || proj > range) return -1;
      const perpSq = (ocX * ocX + ocY * ocY + ocZ * ocZ) - proj * proj;
      return perpSq <= rad * rad ? proj : -1;
    };

    // 1. Check Syndicate Enforcers
    for (const e of this.enemies) {
      if (!e.active) continue;
      const d = testSphere(e.x, e.y + 1.0, e.z, type === 'melee' ? 1.4 : 0.95);
      if (d > 0) {
        this.damageEnemy(e, damage, player);
        hitSomething = true;
        break;
      }
    }

    // 2. Check Armed Police Officers
    if (!hitSomething) {
      for (const o of this.police.officers) {
        if (!o.active) continue;
        const d = testSphere(o.x, o.y + 1.0, o.z, type === 'melee' ? 1.4 : 0.95);
        if (d > 0) {
          this.police.damageOfficer(o, damage, player);
          hitSomething = true;
          break;
        }
      }
    }

    // 3. Check Vehicles (especially Mission Target Cars & Police Cruisers!)
    if (!hitSomething) {
      let bestCar = null, bestD = range;
      for (const v of this.vehicles.vehicles) {
        if (v.hidden || v.destroyed || v === player.vehicle) continue;
        const d = testSphere(v.position.x, v.position.y + 0.95, v.position.z, Math.max(v.halfWidth, v.halfLength * 0.72) + 0.45);
        if (d > 0 && d < bestD) {
          bestD = d;
          bestCar = v;
        }
      }
      if (bestCar) {
        hitSomething = true;
        this.vfx.spawnSparks(bestCar.position.x, bestCar.position.y + 0.9, bestCar.position.z, 8, 0xffd066);
        player.damageVehicle(bestCar, damage * 0.85, true);
        if (bestCar.isPolice) {
          this.police.reportCrime('shoot_police', player.position.x, player.position.z, Math.max(2, this.police.stars));
        } else if (bestCar.role !== 'mission') {
          this.police.reportCrime('gunfire', player.position.x, player.position.z, 1);
        }
      }
    }

    // 4. Check Civilians (melee/gunfire consequences!)
    if (!hitSomething) {
      const nearPeds = this.pedestrians.queryNearby(origin.x + dir.x * 6, origin.z + dir.z * 6, 12, []);
      for (const p of nearPeds) {
        const d = testSphere(p.position.x, p.position.y + 0.95, p.position.z, type === 'melee' ? 1.25 : 0.7);
        if (d > 0) {
          p.knockDown(dir.x * 7, dir.z * 7);
          this.police.reportCrime('hit_pedestrian', player.position.x, player.position.z, 1);
          hitSomething = true;
          break;
        }
      }
    }

    if (!hitSomething && type !== 'melee') {
      this.police.reportCrime('gunfire', player.position.x, player.position.z, 1);
    }
  }

  update(dt, player) {
    const step = Math.min(dt, 0.05);
    this.elapsed += step;

    if (!player.active || player.hp <= 0) return;

    const px = player.position.x;
    const pz = player.position.z;

    // 1. Check 12 Open-World Gold Stashes!
    for (let i = 0; i < this.stashes.length; i++) {
      const s = this.stashes[i];
      if (s.collected) continue;
      if (Math.hypot(px - s.x, pz - s.z) < (player.vehicle ? 3.8 : 2.3)) {
        s.collected = true;
        player.addCash(500, s.name);
        player.armor = Math.min(player.maxArmor, player.armor + 25);
        this.audio.playPickup(true);
        const found = this.stashes.filter((x) => x.collected).length;
        this.onToast?.(`GOLD STASH (${found}/12): ${s.name} +$500`, 'bonus');
      }
    }
    this._syncStashes();

    // 1b. Update Tactical Medkit Stations (+50 HP, +35 Armor!)
    for (let i = 0; i < this.medkits.length; i++) {
      const mk = this.medkits[i];
      if (mk.cooldown > 0) {
        mk.cooldown -= step;
        _dummy.position.set(0, -200, 0);
        _dummy.scale.setScalar(0.001);
      } else {
        _dummy.position.set(mk.x, mk.y + 0.8 + Math.sin(this.elapsed * 3.0 + i) * 0.16, mk.z);
        _dummy.rotation.set(0, this.elapsed * 1.8 + i, 0);
        _dummy.scale.setScalar(1.0);
        if ((player.hp < player.maxHp || player.armor < player.maxArmor) && Math.hypot(px - mk.x, pz - mk.z) < 3.0) {
          mk.cooldown = 30.0;
          player.hp = Math.min(player.maxHp, player.hp + 55);
          player.armor = Math.min(player.maxArmor, player.armor + 35);
          this.audio.playPickup(false);
          this.onToast?.('MEDKIT COLLECTED · +55 HP / +35 ARMOR', 'bonus');
        }
      }
      _dummy.updateMatrix();
      this.medkitInst.setMatrixAt(i, _dummy.matrix);
    }
    this.medkitInst.instanceMatrix.needsUpdate = true;

    // 2. Update Active Syndicate Enforcers (AI aim & combat!)
    for (let i = 0; i < this.maxEnemies; i++) {
      const e = this.enemies[i];
      if (!e.active) continue;
      const dx = px - e.x;
      const dz = pz - e.z;
      const dist = Math.hypot(dx, dz);
      e.heading = Math.atan2(dx, dz);

      // Run over by player car!
      if (player.vehicle && dist < player.vehicle.halfWidth + 1.05 && player.vehicle.speed > 5.5) {
        this.damageEnemy(e, 80, player);
        this.audio.playCrash(0.35);
        continue;
      }

      if (dist < 42 && this.worldPhysics.hasLineOfSight(e.x, e.z, px, pz, 45)) {
        e.fireCooldown -= step;
        if (e.fireCooldown <= 0) {
          e.fireCooldown = 1.15 + Math.random() * 0.5;
          e.recoil = 1.0;
          const aimX = dx / (dist || 1) + (Math.random() - 0.5) * 0.14;
          const aimZ = dz / (dist || 1) + (Math.random() - 0.5) * 0.14;
          const aimY = ((player.position.y + 1.0) - (e.y + 1.35)) / (dist || 1);
          const l = Math.hypot(aimX, aimY, aimZ) || 1;
          this.vfx.spawnTracer(e.x, e.y + 1.35, e.z, aimX / l, aimY / l, aimZ / l, 0xff6b52, 110, 0.3);
          this.audio.playGunshot('enemy');
          if (Math.random() < clamp((1 - dist / 44) * 0.36, 0.08, 0.38)) {
            if (player.vehicle) player.damageVehicle(player.vehicle, 4);
            else player.takeDamage(6.5);
          }
        }
      }
    }
    this._syncEnemies(step);

    // Rotate active mission pickups
    for (const p of this.pickups) {
      if (!p.active) continue;
      p.mesh.rotation.y = this.elapsed * 2.4;
      p.mesh.position.y = p.y + 0.85 + Math.sin(this.elapsed * 3.5) * 0.18;
    }

    // 3. Free Mode vs Story Free Roam vs Active Mission Logic
    const beacons = [];
    const chevrons = [];

    if (this.freeMode) {
      this.gpsTarget = null;
      this.gpsPath = [];
      this.objectiveText = 'FREE MODE — No Police, No Missions, Total Freedom!';
      this.objectiveSub = 'Press [V] Spawn Any Car · [B] Drop Stunt Ramp · [X] Hydraulics Hop · [Esc] Switch Mode';
    } else if (!this.activeMission) {
      if (this.completedMissions.size >= MISSION_DEFS.length) {
        const nextStash = this.stashes.find((s) => !s.collected);
        if (nextStash) {
          this.gpsTarget = { x: nextStash.x, z: nextStash.z, label: nextStash.name, color: '#ffe066' };
          this.objectiveText = `KING OF SOLMARA — Hunt remaining Gold Stashes (${this.stashes.filter((s) => s.collected).length}/12)`;
          this.objectiveSub = `Nearest Stash: ${nextStash.name} · Replay any mission via [Esc]`;
        } else {
          this.gpsTarget = null;
          this.objectiveText = '100% SOLMARA LEGEND — All Missions & Gold Stashes Completed!';
          this.objectiveSub = 'Press [Esc] to replay any heist or explore the coast';
        }
      } else {
        const nextDef = MISSION_DEFS[this.nextMissionId];
        if (nextDef) {
          const by = this.worldPhysics.getPlayableSurface(nextDef.startX, nextDef.startZ).y;
          beacons.push({ x: nextDef.startX, y: by, z: nextDef.startZ, radius: 4.2, color: 0xffd24a, tall: true });
          chevrons.push({ x: nextDef.startX, y: by, z: nextDef.startZ, color: 0xffd24a });
          this.gpsTarget = { x: nextDef.startX, z: nextDef.startZ, label: nextDef.title, color: '#ffd452' };
          this.objectiveText = `Drive into the Gold Beacon: ${nextDef.title} (${nextDef.district})`;
          this.objectiveSub = 'Press [N] anytime to quick-start or roll into the gold ring ahead';

          if (Math.hypot(px - nextDef.startX, pz - nextDef.startZ) < 8.5) {
            this.startMission(nextDef.id, player);
          }
        }
      }
    } else {
      const m = this.activeMission;

      // ---- MISSION 1: SUNLIT INTERCEPT ----
      if (m.id === 0) {
        if (m.phase === 'stage1') {
          const c = m.courier;
          this._driveRouteCar(c, step, 1.0);
          const cv = c.vehicle;
          beacons.push({ x: cv.position.x, y: cv.position.y, z: cv.position.z, radius: 3.4, color: 0xff4e42, tall: false });
          this.gpsTarget = { x: cv.position.x, z: cv.position.z, label: 'Gold Courier', color: '#ff5247' };
          const pct = Math.max(0, Math.round((cv.hp / cv.maxHp) * 100));
          this.objectiveText = 'Ram or shoot the Gold Courier Sedan until disabled!';
          this.objectiveSub = `Courier Condition: ${pct}%`;

          if (cv.destroyed || cv.hp <= 20) {
            cv.speed = 0;
            cv.hp = 0;
            m.phase = 'stage2';
            this._placePickup(0, cv.position.x + 2.8, cv.position.z + 1.5, 'Gold Ledger');
            this.police.setWantedLevel(Math.max(this.police.stars, 2), true);
            this.onToast?.('COURIER DISABLED — GRAB THE GOLD LEDGER!', 'mission');
            this.audio.playPickup(false);
          }
        } else if (m.phase === 'stage2') {
          const pk = this.pickups[0];
          beacons.push({ x: pk.x, y: pk.y, z: pk.z, radius: 2.8, color: 0xffd24a, tall: true });
          this.gpsTarget = { x: pk.x, z: pk.z, label: 'Gold Ledger', color: '#ffd452' };
          this.objectiveText = 'Pick up the dropped Gold Ledger Case!';
          this.objectiveSub = 'Watch out for responding Policia!';
          if (Math.hypot(px - pk.x, pz - pk.z) < (player.vehicle ? 4.4 : 2.5)) {
            pk.active = false;
            pk.mesh.visible = false;
            m.phase = 'stage3';
            this.audio.playPickup(true);
            this.onToast?.('LEDGER SECURED — DELIVER TO FARO SOLMARA!', 'mission');
          }
        } else if (m.phase === 'stage3') {
          const dx = 110, dz = 385;
          beacons.push({ x: dx, z: dz, radius: 4.8, color: 0x38e89e, tall: true });
          this.gpsTarget = { x: dx, z: dz, label: 'Faro Solmara Drop', color: '#38e89e' };
          this.objectiveText = 'Cross Puente del Sol & deliver the ledger to Faro Solmara!';
          this.objectiveSub = this.police.stars > 0 ? 'Outrun the police across the harbor bridge!' : 'Approach the green beacon at the lighthouse';
          if (Math.hypot(px - dx, pz - dz) < 7.5) {
            this.police.clearWanted(true);
            this._completeActiveMission(player);
          }
        }
      }

      // ---- MISSION 2: CANALE CONTRABAND ----
      else if (m.id === 1) {
        if (m.phase === 'stage1') {
          let nextPk = null;
          let rem = 0;
          for (let i = 0; i < 3; i++) {
            const pk = this.pickups[i];
            if (!pk.active) continue;
            rem++;
            if (!nextPk) nextPk = pk;
            beacons.push({ x: pk.x, y: pk.y, z: pk.z, radius: 2.6, color: 0xffd24a, tall: true });
            if (Math.hypot(px - pk.x, pz - pk.z) < (player.vehicle ? 4.2 : 2.5)) {
              pk.active = false;
              pk.mesh.visible = false;
              m.collected++;
              this.audio.playPickup(true);
              this.onToast?.(`CONTRABAND CRATE ${m.collected}/3 SECURED!`, 'bonus');
              if (m.collected === 2) this.police.setWantedLevel(Math.max(this.police.stars, 2), true);
            }
          }
          if (nextPk) {
            this.gpsTarget = { x: nextPk.x, z: nextPk.z, label: 'Contraband Crate', color: '#ffd452' };
            this.objectiveText = 'Collect all 3 Syndicate Crates along Canale Verde';
            this.objectiveSub = `Crates Collected: ${m.collected} / 3`;
          } else {
            m.phase = 'stage2';
            this.police.setWantedLevel(Math.max(this.police.stars, 2), true);
            this.onToast?.('ALL CRATES STASHED — ESCAPE TO SOLVANA ALTA!', 'mission');
          }
        } else if (m.phase === 'stage2') {
          const dx = -238, dz = -142;
          beacons.push({ x: dx, z: dz, radius: 5.0, color: 0x38e89e, tall: true });
          this.gpsTarget = { x: dx, z: dz, label: 'Solvana Piazza Drop', color: '#38e89e' };
          this.objectiveText = 'Climb Solvana Alta & drop the haul at Piazza Campana!';
          this.objectiveSub = 'Take the terracotta hillside switchbacks';
          if (Math.hypot(px - dx, pz - dz) < 7.5) {
            this.police.clearWanted(true);
            this._completeActiveMission(player);
          }
        }
      }

      // ---- MISSION 3: CRANE YARD HEIST ----
      else if (m.id === 2) {
        const hyper = m.hyperCar;
        if (hyper.destroyed) {
          this.cancelMission('PROTOTYPE DESTROYED — MISSION FAILED ([R] to Retry)');
          return;
        }
        if (m.phase === 'stage1') {
          beacons.push({ x: hyper.position.x, y: hyper.position.y, z: hyper.position.z, radius: 3.4, color: 0x26f0e0, tall: true });
          this.gpsTarget = { x: hyper.position.x, z: hyper.position.z, label: 'V12 Prototype', color: '#26f0e0' };
          this.objectiveText = 'Infiltrate Porto Ferro & steal the Turquoise V12 Prototype [F]';
          this.objectiveSub = 'Eliminate or slip past the dock guards';
          if (player.vehicle === hyper) {
            m.phase = 'stage2';
            this.police.setWantedLevel(3, true);
            this.onToast?.('PROTOTYPE BOOSTED — DELIVER TO MUSEO SOLMARA!', 'mission');
            this.onRadio?.('Elena: "Alarms are tripping across the port! 3-star lockdown — punch it to Museo Solmara!"');
          }
        } else if (m.phase === 'stage2') {
          const dx = 115, dz = -242;
          beacons.push({ x: dx, z: dz, radius: 5.5, color: 0x38e89e, tall: true });
          this.gpsTarget = { x: dx, z: dz, label: 'Museo Solmara Buyer', color: '#38e89e' };
          const hpPct = Math.round((hyper.hp / hyper.maxHp) * 100);
          if (player.vehicle !== hyper) {
            this.objectiveText = 'Get back inside the Turquoise V12 Prototype!';
            this.gpsTarget = { x: hyper.position.x, z: hyper.position.z, label: 'V12 Prototype', color: '#26f0e0' };
          } else {
            this.objectiveText = 'Deliver the V12 Prototype intact to Museo Solmara!';
          }
          this.objectiveSub = `Prototype Integrity: ${hpPct}%`;
          if (player.vehicle === hyper && Math.hypot(px - dx, pz - dz) < 9.5) {
            this.police.clearWanted(true);
            this._completeActiveMission(player);
          }
        }
      }

      // ---- MISSION 4: OBSERVATORY BLACKOUT ----
      else if (m.id === 3) {
        if (m.phase === 'stage1') {
          let alive = 0;
          let nearestVan = null, nearestD = Infinity;
          for (const entry of m.vans) {
            const v = entry.vehicle;
            if (v.destroyed) continue;
            alive++;
            this._driveRouteCar(entry, step, 1.0);
            beacons.push({ x: v.position.x, y: v.position.y, z: v.position.z, radius: 3.4, color: 0xff4e42, tall: false });
            const d = Math.hypot(px - v.position.x, pz - v.position.z);
            if (d < nearestD) { nearestD = d; nearestVan = v; }
          }
          if (nearestVan) {
            this.gpsTarget = { x: nearestVan.position.x, z: nearestVan.position.z, label: 'Signal Relay Van', color: '#ff5247' };
            this.objectiveText = 'Destroy all 3 Directorate Signal Relay Vans (shoot or ram!)';
            this.objectiveSub = `Signal Vans Remaining: ${alive} / 3`;
          } else {
            m.phase = 'stage2';
            this.police.setWantedLevel(Math.max(this.police.stars, 3), true);
            this.onToast?.('ALL RELAYS DESTROYED — RENDEZVOUS AT LA RIBERA PIER!', 'mission');
            this.onRadio?.('Elena: "Signals are dead! Police chopper is airborne — get down to the Ferris Wheel pier!"');
          }
        } else if (m.phase === 'stage2') {
          const dx = -255, dz = 138;
          beacons.push({ x: dx, z: dz, radius: 5.5, color: 0x38e89e, tall: true });
          this.gpsTarget = { x: dx, z: dz, label: 'La Ribera Pier Rendezvous', color: '#38e89e' };
          this.objectiveText = 'Rendezvous with Elena at Muelle del Sol Ferris Wheel Pier!';
          this.objectiveSub = 'Head west down Avenida del Sol to La Ribera';
          if (Math.hypot(px - dx, pz - dz) < 8.5) {
            this.police.clearWanted(true);
            this._completeActiveMission(player);
          }
        }
      }

      // ---- MISSION 5: THE SOLMARA SCORE (FINALE) ----
      else if (m.id === 4) {
        if (m.phase === 'stage1') {
          const vx = m.vaultX, vz = m.vaultZ;
          beacons.push({ x: vx, z: vz, radius: 9.0, color: 0xffcf48, tall: true });
          this.gpsTarget = { x: vx, z: vz, label: 'Torre Solmara Vault', color: '#ffd452' };
          const inside = Math.hypot(px - vx, pz - vz) < 15.0;
          if (inside) {
            m.holdSec += step;
          }
          const pct = Math.min(100, Math.round((m.holdSec / m.holdTarget) * 100));
          this.objectiveText = inside ? 'HOLD THE VAULT PERIMETER — CRACKING LOCKS!' : 'Return to the Torre Solmara Vault Zone!';
          this.objectiveSub = `Vault Breach: ${pct}% (${Math.max(0, Math.ceil(m.holdTarget - m.holdSec))}s)`;

          if (m.holdSec >= m.holdTarget) {
            m.phase = 'stage2';
            this.police.setWantedLevel(4, true);
            this.audio.playPickup(true);
            this.onToast?.('VAULT CRACKED — 4-STAR LOCKDOWN! HIT THE ESCAPE ROUTE!', 'mission');
            this.onRadio?.('Elena: "We have the gold! Full harbor lockdown — tear through the 3 escape checkpoints to the Marina!"');
          }
        } else if (m.phase === 'stage2') {
          const cp = m.checkpoints[m.cpIdx];
          beacons.push({ x: cp.x, z: cp.z, radius: 6.5, color: 0xffd24a, tall: true });
          this.gpsTarget = { x: cp.x, z: cp.z, label: cp.name, color: '#ffd452' };
          this.objectiveText = `Hit Escape Checkpoint ${m.cpIdx + 1}/3: ${cp.name}`;
          this.objectiveSub = 'Full 4-Star Pursuit — Keep Moving!';
          if (Math.hypot(px - cp.x, pz - cp.z) < 11.0) {
            this.audio.playPickup(false);
            m.cpIdx++;
            if (m.cpIdx >= m.checkpoints.length) {
              m.phase = 'stage3';
              this.onToast?.('FINAL DASH — EXTRACT AT LA RIBERA MARINA!', 'mission');
            } else {
              this.onToast?.(`CHECKPOINT ${m.cpIdx}/3 CLEARED!`, 'bonus');
            }
          }
        } else if (m.phase === 'stage3') {
          const ex = -148, ez = 138;
          beacons.push({ x: ex, z: ez, radius: 6.5, color: 0x38e89e, tall: true });
          this.gpsTarget = { x: ex, z: ez, label: 'Marina Extraction', color: '#38e89e' };
          this.objectiveText = 'Reach the La Ribera Marina Extraction Slip!';
          this.objectiveSub = 'Final getaway — bring the Solmara Score home!';
          if (Math.hypot(px - ex, pz - ez) < 9.5) {
            this.police.clearWanted(true);
            this._completeActiveMission(player);
          }
        }
      }
    }

    this.vfx.setBeacons(beacons);
    // Automatically add floating 3D target chevrons above every active beacon!
    for (let i = 0; i < beacons.length && chevrons.length < 6; i++) {
      const b = beacons[i];
      if (chevrons.some((c) => Math.abs(c.x - b.x) < 1 && Math.abs(c.z - b.z) < 1)) continue;
      chevrons.push({
        x: b.x,
        y: b.y !== undefined ? b.y : this.worldPhysics.getPlayableSurface(b.x, b.z).y,
        z: b.z,
        color: b.color || 0xffd24a,
      });
    }
    this.vfx.setTargetChevrons(chevrons);

    // 4. Refresh Road-Graph GPS Navigation Path every 0.45s
    this.gpsRepathTimer -= step;
    if (this.gpsTarget && this.gpsRepathTimer <= 0) {
      this.gpsRepathTimer = 0.45;
      this.gpsPath = this.worldPhysics.findRoadPath(px, pz, this.gpsTarget.x, this.gpsTarget.z);
    }
  }
}
