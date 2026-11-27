/**
 * Solmara: Sun & Sirens (Stage 4) — Player Controller (Marco Vega), Real Animated GLB Character,
 * Animated Car Entry/Exit, Arcade-Joy Driving & Drift Physics, Auto-Centering Chase/Drift Camera,
 * Real Headlight SpotLights & Free-Mode Toy Support.
 */

import * as THREE from 'three';
import { clamp, lerp } from '../city/config.js';
import { cloneSkinnedCharacter, extractNormalizedParts, mergeColoredParts } from '../assets/assetLoader.js';
import { CharacterRigAnimator } from './characterRig.js';
import { t, tVehicleName, tRampName } from '../i18n/i18n.js';

export const VEHICLE_HANDLING = {
  conv:      { label: 'Riviera Spider GT',    topSpeed: 46, accel: 26, brake: 34, turnRate: 2.90, grip: 9.2, driftGrip: 1.85, mass: 1.15 },
  hyper:     { label: 'Solmara V12 Proto',    topSpeed: 54, accel: 33, brake: 40, turnRate: 3.05, grip: 10.2, driftGrip: 2.05, mass: 1.25 },
  police:    { label: 'Policia Interceptor',  topSpeed: 44, accel: 26, brake: 34, turnRate: 2.78, grip: 9.4, driftGrip: 1.95, mass: 1.65 },
  sedan:     { label: 'Aurelia Saloon',       topSpeed: 39, accel: 22, brake: 30, turnRate: 2.68, grip: 8.6, driftGrip: 1.85, mass: 1.38 },
  taxi:      { label: 'Solmara Taxi',         topSpeed: 38, accel: 22, brake: 30, turnRate: 2.74, grip: 8.6, driftGrip: 1.85, mass: 1.38 },
  compact:   { label: 'Coastal Urban SUV',    topSpeed: 38, accel: 23, brake: 30, turnRate: 2.82, grip: 9.0, driftGrip: 2.00, mass: 1.48 },
  ambulance: { label: 'Solmara Med-Response', topSpeed: 39, accel: 21, brake: 28, turnRate: 2.38, grip: 7.8, driftGrip: 2.20, mass: 2.35 },
  truck:     { label: 'Porto Heavy Hauler',   topSpeed: 31, accel: 15, brake: 23, turnRate: 2.05, grip: 7.0, driftGrip: 2.40, mass: 3.60 },
  firetruck: { label: 'Solmara Fire Engine',  topSpeed: 32, accel: 15, brake: 24, turnRate: 1.90, grip: 6.8, driftGrip: 2.50, mass: 5.20 },
  bus:       { label: 'Solmara Transit Bus',  topSpeed: 29, accel: 13, brake: 22, turnRate: 1.75, grip: 6.6, driftGrip: 2.60, mass: 4.80 },
};

export const WEAPONS = [
  { id: 'fists',  name: 'Melee',       slot: 1, rate: 0.40, damage: 36, range: 2.9,  spread: 0,     auto: false },
  { id: 'pistol', name: '9mm Sidearm', slot: 2, rate: 0.25, damage: 34, range: 88,   spread: 0.015, auto: false },
  { id: 'smg',    name: 'Micro-SMG',   slot: 3, rate: 0.095, damage: 18, range: 72,  spread: 0.038, auto: true  },
];

export const RESPRAY_COLORS = [0xd91e26, 0x00c8c8, 0xf2b524, 0xf5f0e4, 0x1d4e89, 0x268a58, 0xe85a2a, 0x7a3eb1, 0x232830];

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Build Marco Vega from the rigged CC0 hero_suit.glb with Riviera ivory-linen styling & real 3D GLB weapons! */
function buildHeroCharacter(assets) {
  const heroGltf = assets?.models?.char_hero;
  if (heroGltf) {
    const ch = cloneSkinnedCharacter(heroGltf, { targetHeight: 1.80, cloneMaterials: true });
    ch.root.name = 'HeroMarcoVega';

    // Style Marco Vega's tailored suit in crisp Mediterranean Riviera Ivory Linen & burnt terracotta accent!
    ch.model.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.name === 'Suit') {
          m.color.setHex(0xf0e7d8); // Sunlit ivory linen blazer & trousers
          m.roughness = 0.65;
        } else if (m.name === 'White') {
          m.color.setHex(0xc84b34); // Burnt Riviera terracotta shirt
          m.roughness = 0.72;
        } else if (m.name === 'Tie') {
          m.color.setHex(0x1f2e42); // Deep Mediterranean navy tie
          m.roughness = 0.55;
        }
      }
    });

    const rig = new CharacterRigAnimator(ch.root);

    // Build real 3D GLB pistol & SMG meshes attached directly to Marco's right hand bone!
    const weaponGrp = new THREE.Group();
    // HandR bone sits in armature cm-scale (~0.01) so scale weapon accordingly!
    weaponGrp.scale.setScalar(0.01);
    weaponGrp.position.set(0, 0.0011, 0.0002);
    weaponGrp.rotation.set(Math.PI * 0.5, 0, Math.PI * 0.5);

    const makeWeaponMesh = (key, targetH, fallbackLen) => {
      const g = assets?.models?.[key];
      if (g) {
        const { parts } = extractNormalizedParts(g.scene, { targetHeight: targetH, rotY: -Math.PI * 0.5, centerXZ: true });
        const geo = mergeColoredParts(parts, { defaultHex: 0x262a30 });
        return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.36, metalness: 0.72 }));
      }
      return new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, fallbackLen), new THREE.MeshStandardMaterial({ color: 0x22262c, metalness: 0.7 }));
    };

    const pistolMesh = makeWeaponMesh('wpn_pistol', 0.18, 0.28);
    pistolMesh.position.set(0, -0.06, 0.10);
    const smgMesh = makeWeaponMesh('wpn_smg', 0.24, 0.44);
    smgMesh.position.set(0, -0.06, 0.16);
    smgMesh.visible = false;

    const flashMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xffe484, toneMapped: false })
    );
    flashMesh.position.set(0, 0.04, 0.34);
    flashMesh.visible = false;

    weaponGrp.add(pistolMesh, smgMesh, flashMesh);
    rig.attachToRightHand(weaponGrp);

    return { root: ch.root, rig, weaponGrp, pistolMesh, smgMesh, flashMesh, isSkinned: true };
  }

  // Fallback geometric hero if GLB unavailable
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.9, 6, 8), new THREE.MeshStandardMaterial({ color: 0xf0e7d8 }));
  body.position.y = 0.95;
  root.add(body);
  const flashMesh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffe484 }));
  flashMesh.visible = false;
  root.add(flashMesh);
  return { root, rig: null, weaponGrp: new THREE.Group(), pistolMesh: new THREE.Group(), smgMesh: new THREE.Group(), flashMesh, isSkinned: false };
}

export class PlayerSystem {
  constructor({ scene, camera, domElement, cityData, worldPhysics, vehicles, pedestrians, vfx, audio, assets = null }) {
    this.scene = scene;
    this.camera = camera;
    this.domElement = domElement;
    this.cityData = cityData;
    this.worldPhysics = worldPhysics;
    this.vehicles = vehicles;
    this.pedestrians = pedestrians;
    this.vfx = vfx;
    this.audio = audio;
    this.assets = assets;

    // Real Animated CC0 Hero 3D Model
    this.hero = buildHeroCharacter(assets);
    this.scene.add(this.hero.root);

    // Real Dynamic Headlight SpotLight + Rear Brake PointLight for Marco's Active Vehicle!
    this.headlightSpot = new THREE.SpotLight(0xfff1d4, 0, 54, 0.46, 0.85, 1.72);
    this.headlightSpot.castShadow = false;
    this.headlightTarget = new THREE.Object3D();
    this.scene.add(this.headlightSpot, this.headlightTarget);
    this.headlightSpot.target = this.headlightTarget;

    this.brakeGlowLight = new THREE.PointLight(0xff281c, 0, 9.5, 2.0);
    this.brakeGlowLight.castShadow = false;
    this.scene.add(this.brakeGlowLight);

    // Core Player State
    this.active = false;
    this.freeMode = false;
    this.infiniteNitro = false;
    this.lowGravity = false;

    this.position = new THREE.Vector3(54.0, 2.78, 27.6);
    this.velocity = new THREE.Vector3();
    this.heading = Math.PI * 0.38;
    this.onGround = true;
    this.gaitPhase = 0;
    this.elapsed = 0;

    this.hp = 100;
    this.maxHp = 100;
    this.armor = 50;
    this.maxArmor = 100;
    this.stamina = 100;
    this.cash = 500;
    this.weaponIdx = 1; // 9mm Sidearm
    this.fireCooldown = 0;
    this.muzzleFlashTimer = 0;
    this.recoilAmount = 0;
    this.meleeSwingTimer = 0;
    this.hurtFlash = 0;

    // Animated Car Entry/Exit Transition State!
    this.carTransition = null; // null | { type: 'entering'|'exiting', vehicle, t, duration, startPos, endPos, startYaw, endYaw }

    // Vehicle Physics State
    this.vehicle = null;
    this.vehVelX = 0;
    this.vehVelZ = 0;
    this.vehYawRate = 0;
    this.steerAngle = 0;
    this.turbo = 100;
    this.turboActive = false;
    this.driftAmount = 0;
    this.driftHoldSec = 0;
    this.wasDrifting = false;
    this.prevGroundY = 2.6;
    this.skidTimer = 0;
    this.smokeTimer = 0;
    this.nearMissCooldown = 0;
    this.airStartPos = null;
    this.airRampName = '';
    this.nearbyVehicle = null;
    this.nearbyGarage = null;

    // Upgraded Auto-Following Chase & Drift Camera State!
    this.camYaw = Math.PI * 0.5;          // Active camera look yaw
    this.camPitch = 0.20;                 // Active camera elevation angle
    this.camBaseYaw = Math.PI * 0.5;      // Auto-follow chase yaw (blended car heading + velocity)
    this.camLookOffYaw = 0;               // Temporary mouse look-around offset (springs back to 0!)
    this.camLookOffPitch = 0;
    this.manualCamTimer = 0;              // Brief hold after mouse movement before auto-return kicks in
    this.camZoomPreset = 1;               // 0 Close, 1 Standard, 2 Wide
    this.camCurrentPos = new THREE.Vector3(48, 6, 27.6);
    this.camCurrentTarget = new THREE.Vector3(55, 4, 27.6);
    this.camCurDist = 6.2;                // Smoothly damped distance (instant pull-in on wall hit, gentle ease-out!)
    this.camShake = 0;
    this.aiming = false;
    this.pointerLocked = false;
    this.mouseDragging = false;
    this.lastMouse = { x: 0, y: 0 };

    // Telemetry stats
    this.topSpeedKmh = 0;
    this.longestJumpM = 0;
    this.pursuitsEscaped = 0;

    // Input State
    this.keys = new Set();
    this.mouseButtons = { left: false, right: false };

    // Callbacks wired by GameManager
    this.onCrime = null;
    this.onShot = null;
    this.onToast = null;
    this.onCashGain = null;
    this.onPlayerDied = null;
    this.onVehicleExploded = null;
    this.onGarageEnter = null;

    this._bindInputs();
    this.spawnAt(54.0, 27.6, Math.PI * 0.42);
  }

  _bindInputs() {
    const el = this.domElement;

    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (!this.active) return;

      if (e.code === 'KeyF' || e.code === 'KeyE') {
        this.toggleVehicle();
      } else if (e.code === 'Digit1') {
        this.setWeapon(0);
      } else if (e.code === 'Digit2') {
        this.setWeapon(1);
      } else if (e.code === 'Digit3') {
        this.setWeapon(2);
      } else if (e.code === 'KeyQ') {
        this.setWeapon((this.weaponIdx + 1) % WEAPONS.length);
      } else if (e.code === 'KeyC') {
        this.camZoomPreset = (this.camZoomPreset + 1) % 3;
      } else if (e.code === 'KeyG') {
        this.triggerHornOrSiren();
      } else if (e.code === 'KeyR' && this.vehicle) {
        this.unstickVehicle();
      } else if (e.code === 'KeyX' && this.vehicle && this.freeMode) {
        this.triggerVehicleHop();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    el.addEventListener('mousedown', (e) => {
      if (!this.active) return;
      this.audio.unlock();
      if (e.button === 0) {
        this.mouseButtons.left = true;
        this.tryFireOrMelee();
        if (!this.pointerLocked && document.pointerLockElement !== el) {
          el.requestPointerLock?.()?.catch?.(() => {});
        }
      } else if (e.button === 2) {
        this.mouseButtons.right = true;
        this.aiming = true;
        this.mouseDragging = true;
        this.lastMouse.x = e.clientX;
        this.lastMouse.y = e.clientY;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseButtons.left = false;
      if (e.button === 2) {
        this.mouseButtons.right = false;
        this.aiming = false;
        this.mouseDragging = false;
      }
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === el;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.active) return;
      let dx = 0, dy = 0;
      if (this.pointerLocked) {
        dx = e.movementX * 0.0026;
        dy = e.movementY * 0.0020;
      } else if (this.mouseDragging) {
        dx = (e.clientX - this.lastMouse.x) * 0.0040;
        dy = (e.clientY - this.lastMouse.y) * 0.0030;
        this.lastMouse.x = e.clientX;
        this.lastMouse.y = e.clientY;
      } else {
        return;
      }

      if (Math.abs(dx) < 1e-5 && Math.abs(dy) < 1e-5) return;

      if (this.vehicle) {
        // In a car: mouse freely orbits AROUND the car via offset, then returns automatically!
        this.camLookOffYaw = wrapAngle(this.camLookOffYaw - dx);
        this.camLookOffPitch = clamp(this.camLookOffPitch + dy, -0.18, 0.55);
        this.manualCamTimer = 1.05;
      } else {
        // On foot: direct crisp 3rd-person orbit camera!
        this.camYaw = wrapAngle(this.camYaw - dx);
        this.camPitch = clamp(this.camPitch + dy, -0.22, 0.82);
        this.manualCamTimer = 1.2;
      }
    });

    el.addEventListener('wheel', (e) => {
      if (!this.active) return;
      if (!this.vehicle) {
        this.setWeapon((this.weaponIdx + (e.deltaY > 0 ? 1 : -1) + WEAPONS.length) % WEAPONS.length);
      } else {
        this.camZoomPreset = clamp(this.camZoomPreset + Math.sign(e.deltaY), 0, 2);
      }
    }, { passive: true });
  }

  setActive(flag) {
    this.active = Boolean(flag);
    this.hero.root.visible = this.active && (!this.vehicle || Boolean(this.carTransition));
    if (!this.active) {
      this.mouseButtons.left = false;
      this.mouseButtons.right = false;
      this.aiming = false;
      this.headlightSpot.intensity = 0;
      this.brakeGlowLight.intensity = 0;
      if (document.pointerLockElement === this.domElement) {
        document.exitPointerLock?.();
      }
    }
  }

  setWeapon(idx) {
    this.weaponIdx = clamp(idx, 0, WEAPONS.length - 1);
    const w = WEAPONS[this.weaponIdx];
    this.hero.weaponGrp.visible = w.id !== 'fists';
    if (this.hero.pistolMesh) this.hero.pistolMesh.visible = w.id === 'pistol';
    if (this.hero.smgMesh) this.hero.smgMesh.visible = w.id === 'smg';
  }

  getWeapon() {
    return WEAPONS[this.weaponIdx];
  }

  spawnAt(x, z, heading = Math.PI * 0.42) {
    this.carTransition = null;
    if (this.vehicle) {
      this.vehicle.releaseControl();
      this.vehicle = null;
    }
    const surf = this.worldPhysics.getPlayableSurface(x, z);
    const res = this.worldPhysics.resolveCircle(x, z, 0.55);
    this.position.set(res.x, Math.max(surf.y, 2.6), res.z);
    this.velocity.set(0, 0, 0);
    this.heading = heading;
    this.camYaw = heading;
    this.camBaseYaw = heading;
    this.camLookOffYaw = 0;
    this.camLookOffPitch = 0;
    this.camPitch = 0.19;
    this.onGround = true;
    this.hp = this.maxHp;
    this.armor = Math.max(this.armor, 50);
    this.stamina = 100;
    this.hurtFlash = 0;
    this.hero.root.visible = this.active;
    this.hero.root.position.copy(this.position);
    this.hero.root.rotation.set(0, this.heading, 0);
    this.setWeapon(this.weaponIdx);
    this.hero.rig?.applyPose({ state: 'idle', time: 0, armed: this.weaponIdx, dt: 0 });

    const idealDist = 5.4;
    this.camCurDist = idealDist;
    this.camCurrentPos.set(
      this.position.x - Math.sin(this.camYaw) * idealDist,
      this.position.y + 2.8,
      this.position.z - Math.cos(this.camYaw) * idealDist
    );
    this.camCurrentTarget.set(this.position.x, this.position.y + 1.48, this.position.z);
  }

  addCash(amount, reason = '') {
    this.cash = Math.max(0, Math.round(this.cash + amount));
    this.onCashGain?.(amount, reason);
  }

  takeDamage(amount, sourceX = null, sourceZ = null) {
    if (this.hp <= 0 || !this.active || this.freeMode) return;
    let dmg = amount;
    if (this.armor > 0) {
      const absorb = Math.min(this.armor, dmg * 0.6);
      this.armor -= absorb;
      dmg -= absorb;
    }
    this.hp = Math.max(0, this.hp - dmg);
    this.hurtFlash = Math.min(1.0, this.hurtFlash + 0.65);
    this.camShake = Math.max(this.camShake, 0.35);
    void sourceX; void sourceZ;

    if (this.hp <= 0) {
      this.onPlayerDied?.();
    }
  }

  getVehicleLabel(v) {
    if (!v) return '';
    return tVehicleName(v);
  }

  getVehicleHandling(v) {
    if (v.missionTag === 'hyper') return VEHICLE_HANDLING.hyper;
    return VEHICLE_HANDLING[v.type] || VEHICLE_HANDLING.sedan;
  }

  findEnterableVehicle(maxDist = 5.8) {
    let best = null;
    let bestD = maxDist;
    const near = this.vehicles.queryNearbyVehicles(this.position.x, this.position.z, maxDist + 4.8, []);
    for (let i = 0; i < near.length; i++) {
      const v = near[i];
      if (v.hidden || v.destroyed) continue;
      if (v.speed > 15 && v.aiControlled) continue;
      const d = Math.hypot(v.position.x - this.position.x, v.position.z - this.position.z) - v.halfWidth;
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  toggleVehicle() {
    if (this.carTransition) return false;
    if (this.vehicle) {
      this.exitVehicle();
      return true;
    }
    const target = this.findEnterableVehicle(6.0);
    if (target) {
      this.enterVehicle(target);
      return true;
    }
    return false;
  }

  /** Enter vehicle with snappy animated door-step & climb-in choreography! */
  enterVehicle(v, instant = false) {
    if (!v || v.hidden || v.destroyed) return;
    const wasOccupied = v.occupied && !v.isParked;
    const wasPolice = v.isPolice;

    v.takeControl();
    this.audio.playCarDoor();

    // Crime consequences only in normal mode (Free Mode = zero police!)
    if (!this.freeMode) {
      if (wasPolice) {
        v.sirenActive = true;
        this.onCrime?.('steal_police', v.position.x, v.position.z, 2);
        this.onToast?.(t('toast.stolenCop'), 'alert');
      } else if (wasOccupied) {
        this.onCrime?.('carjack', v.position.x, v.position.z, 1);
        const peds = this.pedestrians.queryNearby(v.position.x, v.position.z, 18, []);
        for (let i = 0; i < peds.length; i++) peds[i].fleeFrom(v.position.x, v.position.z, 4.5);
      }
    }

    if (instant) {
      this._finishEnterVehicle(v);
      return;
    }

    // Play crisp 0.38s animated boarding sequence!
    const doorPt = v.getEnterPoint();
    const seatPt = new THREE.Vector3(v.position.x, v.position.y + 0.15, v.position.z);
    this.carTransition = {
      type: 'entering',
      vehicle: v,
      t: 0,
      duration: 0.38,
      startPos: this.position.clone(),
      doorPos: doorPt,
      endPos: seatPt,
      startYaw: this.heading,
      endYaw: v.heading,
    };
    this.hero.weaponGrp.visible = false;
  }

  _finishEnterVehicle(v) {
    this.carTransition = null;
    this.vehicle = v;
    this.vehVelX = Math.sin(v.heading) * (v.speed || 0) * 0.45;
    this.vehVelZ = Math.cos(v.heading) * (v.speed || 0) * 0.45;
    this.vehYawRate = 0;
    this.steerAngle = 0;
    this.prevGroundY = v.position.y;
    this.position.copy(v.position);
    this.heading = v.heading;
    this.camBaseYaw = v.heading;
    this.camLookOffYaw = 0;
    this.camLookOffPitch = 0;
    this.manualCamTimer = 0;
    this.hero.root.visible = false;
  }

  exitVehicle(instant = false) {
    const v = this.vehicle;
    if (!v) return;

    const curSpeed = Math.hypot(this.vehVelX, this.vehVelZ);
    const leftX = Math.cos(v.heading);
    const leftZ = -Math.sin(v.heading);
    const fwdX = Math.sin(v.heading);
    const fwdZ = Math.cos(v.heading);
    const sideDist = v.halfWidth + 1.05;

    const candidates = [
      { x: v.position.x + leftX * sideDist, z: v.position.z + leftZ * sideDist },
      { x: v.position.x - leftX * sideDist, z: v.position.z - leftZ * sideDist },
      { x: v.position.x - fwdX * (v.halfLength + 1.25), z: v.position.z - fwdZ * (v.halfLength + 1.25) },
    ];
    let ex = candidates[0].x, ez = candidates[0].z;
    for (const c of candidates) {
      if (!this.worldPhysics.isInsideBuilding(c.x, c.z, 0.5) && this.worldPhysics.isSolidGround(c.x, c.z, 0.2)) {
        ex = c.x; ez = c.z;
        break;
      }
    }

    v.releaseControl();
    if (curSpeed > 4.0) {
      v.knockVx = this.vehVelX * 0.65;
      v.knockVz = this.vehVelZ * 0.65;
      v.knockTimer = 1.6;
    }

    const res = this.worldPhysics.resolveCircle(ex, ez, 0.55);
    const surf = this.worldPhysics.getPlayableSurface(res.x, res.z);
    const endPos = new THREE.Vector3(res.x, Math.max(surf.y, 0.5), res.z);

    this.vehicle = null;
    this.vehVelX = 0;
    this.vehVelZ = 0;
    this.driftAmount = 0;
    this.turboActive = false;
    this.headlightSpot.intensity = 0;
    this.brakeGlowLight.intensity = 0;
    this.audio.playCarDoor();

    // High-speed bailout skips exit animation and rolls cleanly onto asphalt!
    if (instant || curSpeed > 15) {
      this.position.copy(endPos);
      this.velocity.set(fwdX * Math.min(curSpeed * 0.35, 8), curSpeed > 15 ? 3.2 : 0, fwdZ * Math.min(curSpeed * 0.35, 8));
      this.heading = v.heading;
      this.camYaw = v.heading;
      this.setWeapon(this.weaponIdx);
      this.hero.root.visible = this.active;
      if (curSpeed > 22 && !this.freeMode) {
        this.takeDamage(12);
        this.onToast?.(t('toast.bailout'), 'info');
      }
      return;
    }

    // Play crisp 0.32s animated step-out transition!
    this.hero.root.visible = this.active;
    this.hero.weaponGrp.visible = false;
    this.carTransition = {
      type: 'exiting',
      vehicle: v,
      t: 0,
      duration: 0.32,
      startPos: new THREE.Vector3(v.position.x + leftX * (v.halfWidth * 0.45), v.position.y + 0.12, v.position.z + leftZ * (v.halfWidth * 0.45)),
      endPos,
      startYaw: v.heading,
      endYaw: v.heading,
    };
  }

  _updateCarTransition(step) {
    const tr = this.carTransition;
    if (!tr) return;
    tr.t += step / tr.duration;
    const u = clamp(tr.t, 0, 1);
    const ease = u * u * (3 - 2 * u);

    this.hero.root.visible = this.active;

    if (tr.type === 'entering') {
      // Phase 1 (0..0.42): stride smoothly to door; Phase 2 (0.42..1): duck & slide into seat!
      if (u < 0.42) {
        const p = u / 0.42;
        this.position.lerpVectors(tr.startPos, tr.doorPos, p);
        const faceDoor = Math.atan2(tr.vehicle.position.x - this.position.x, tr.vehicle.position.z - this.position.z);
        this.heading = tr.startYaw + wrapAngle(faceDoor - tr.startYaw) * p;
      } else {
        const p = (u - 0.42) / 0.58;
        this.position.lerpVectors(tr.doorPos, tr.endPos, p * p);
        this.heading = tr.endYaw;
      }
      this.hero.root.position.copy(this.position);
      this.hero.root.rotation.set(0, this.heading, 0);
      this.hero.rig?.applyPose({ state: 'enter_car', transT: ease, time: this.elapsed, dt: step });

      // Smoothly swing camera behind car during boarding!
      this.camBaseYaw = tr.vehicle.heading;
      this.camYaw = wrapAngle(this.camYaw + wrapAngle(tr.vehicle.heading - this.camYaw) * Math.min(1, step * 7.5));

      if (u >= 1) {
        this._finishEnterVehicle(tr.vehicle);
      }
    } else {
      // Exiting car smoothly!
      this.position.lerpVectors(tr.startPos, tr.endPos, ease);
      this.heading = tr.endYaw;
      this.hero.root.position.copy(this.position);
      this.hero.root.rotation.set(0, this.heading, 0);
      this.hero.rig?.applyPose({ state: 'exit_car', transT: ease, time: this.elapsed, dt: step });

      if (u >= 1) {
        this.carTransition = null;
        this.velocity.set(0, 0, 0);
        this.camYaw = this.heading;
        this.setWeapon(this.weaponIdx);
      }
    }
  }

  triggerHornOrSiren() {
    if (!this.vehicle) return;
    if (this.vehicle.isEmergency) {
      this.vehicle.sirenActive = !this.vehicle.sirenActive;
      this.audio.playHorn(true);
    } else {
      this.audio.playHorn(false);
    }
  }

  /** Free Mode fun toy: Hydraulics / Super Stunt Hop! */
  triggerVehicleHop() {
    const v = this.vehicle;
    if (!v || v.airborne) return;
    v.velY = this.lowGravity ? 13.5 : 10.5;
    v.airborne = true;
    this.airStartPos = { x: v.position.x, z: v.position.z };
    this.airRampName = 'hydraulics';
    this.vfx.spawnSmoke(v.position.x, v.position.y + 0.2, v.position.z, false, 6);
    this.vfx.spawnSparks(v.position.x, v.position.y + 0.15, v.position.z, 10, 0x3ef0ff);
    this.audio.playPickup(false);
  }

  unstickVehicle() {
    const v = this.vehicle;
    if (!v) return;
    const safe = this.worldPhysics.findNearestSafePoint(v.position.x, v.position.z);
    v.position.set(safe.x, safe.y + 0.05, safe.z);
    v.pitch = 0;
    v.roll = 0;
    v.velY = 0;
    v.airborne = false;
    this.vehVelX = 0;
    this.vehVelZ = 0;
    if (this.freeMode) {
      v.hp = v.maxHp;
      v.burnFuse = 0;
      v.destroyed = false;
      this.onToast?.(t('toast.vehFlipped'), 'bonus');
    } else {
      this.onToast?.(t('toast.vehReset'), 'info');
    }
  }

  tryFireOrMelee() {
    if (!this.active || this.hp <= 0 || this.fireCooldown > 0 || this.carTransition) return;
    const w = this.getWeapon();
    const effWeapon = this.vehicle && w.id === 'fists' ? WEAPONS[1] : w;
    this.fireCooldown = effWeapon.rate;

    if (effWeapon.id === 'fists') {
      this.meleeSwingTimer = 0.28;
      this.audio.playMelee();
      const fx = Math.sin(this.heading);
      const fz = Math.cos(this.heading);
      this.onShot?.({
        type: 'melee',
        origin: new THREE.Vector3(this.position.x, this.position.y + 1.2, this.position.z),
        dir: new THREE.Vector3(fx, 0, fz),
        damage: effWeapon.damage,
        range: effWeapon.range,
        hitX: this.position.x + fx * 1.4,
        hitZ: this.position.z + fz * 1.4,
      });
      return;
    }

    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    dir.x += (Math.random() - 0.5) * effWeapon.spread;
    dir.y += (Math.random() - 0.5) * effWeapon.spread;
    dir.z += (Math.random() - 0.5) * effWeapon.spread;
    dir.normalize();

    if (!this.vehicle) {
      this.heading = Math.atan2(dir.x, dir.z);
    }

    const origin = this.vehicle
      ? new THREE.Vector3(this.vehicle.position.x, this.vehicle.position.y + 1.25, this.vehicle.position.z)
      : new THREE.Vector3(
          this.position.x + Math.sin(this.heading) * 0.55 + Math.cos(this.heading) * 0.2,
          this.position.y + 1.38,
          this.position.z + Math.cos(this.heading) * 0.55 - Math.sin(this.heading) * 0.2
        );

    this.muzzleFlashTimer = 0.065;
    this.recoilAmount = 1.0;
    this.camShake = Math.max(this.camShake, effWeapon.id === 'smg' ? 0.09 : 0.16);
    this.audio.playGunshot(effWeapon.id);
    this.vfx.spawnTracer(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, 0xffe484, 155, 0.28);

    const peds = this.pedestrians.queryNearby(origin.x, origin.z, 26, []);
    for (let i = 0; i < peds.length; i++) peds[i].fleeFrom(origin.x, origin.z, 5.0);

    this.onShot?.({
      type: effWeapon.id,
      origin,
      dir,
      damage: effWeapon.damage,
      range: effWeapon.range,
    });
  }

  damageVehicle(v, dmg, attackerIsPlayer = false) {
    if (!v || v.destroyed || v.hidden) return false;
    if (this.freeMode && v.playerControlled) return false; // Indestructible fun driving in Free Mode!
    v.hp = Math.max(0, v.hp - dmg);
    if (v.hp <= 0 && v.burnFuse <= 0) {
      v.burnFuse = v.playerControlled ? 1.8 : 0.25;
      if (v.playerControlled) {
        this.onToast?.(t('toast.engineCrit'), 'alert');
      }
      return true;
    }
    void attackerIsPlayer;
    return false;
  }

  _explodeVehicle(v) {
    if (v.destroyed) return;
    v.destroyed = true;
    v.hp = 0;
    v.speed = 0;
    v.aiControlled = false;
    v.policePursuit = false;
    v.sirenActive = false;
    v.braking = 0;
    this.vehicles.setVehicleColor(v, 0x222020);
    this.vfx.spawnExplosion(v.position.x, v.position.y, v.position.z);
    this.vfx.spawnDebris?.(v.position.x, v.position.y + 0.8, v.position.z, 18, 0x2e3036);
    this.audio.playExplosion();
    this.camShake = Math.max(this.camShake, 1.05);

    const nearCars = this.vehicles.queryNearbyVehicles(v.position.x, v.position.z, 13, []);
    for (const o of nearCars) {
      if (o === v || o.hidden) continue;
      const dx = o.position.x - v.position.x;
      const dz = o.position.z - v.position.z;
      const d = Math.hypot(dx, dz) || 1;
      const push = (1 - d / 13) * 18;
      o.knockVx = (dx / d) * push;
      o.knockVz = (dz / d) * push;
      o.knockTimer = 1.4;
      this.damageVehicle(o, (1 - d / 13) * 45);
    }

    const nearPeds = this.pedestrians.queryNearby(v.position.x, v.position.z, 26, []);
    for (const p of nearPeds) {
      const dx = p.position.x - v.position.x;
      const dz = p.position.z - v.position.z;
      const d = Math.hypot(dx, dz) || 1;
      if (d < 9) p.knockDown((dx / d) * 10, (dz / d) * 10);
      else p.fleeFrom(v.position.x, v.position.z, 6.0);
    }

    if (this.vehicle === v) {
      this.exitVehicle(true);
      this.takeDamage(85);
    } else {
      const pd = Math.hypot(this.position.x - v.position.x, this.position.z - v.position.z);
      if (pd < 11) this.takeDamage((1 - pd / 11) * 60);
    }

    this.onVehicleExploded?.(v);
  }

  _updateOnFoot(step) {
    const fwdX = Math.sin(this.camYaw);
    const fwdZ = Math.cos(this.camYaw);
    const rightX = -fwdZ;
    const rightZ = fwdX;

    let moveX = 0, moveZ = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp'))    { moveX += fwdX; moveZ += fwdZ; }
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown'))  { moveX -= fwdX; moveZ -= fwdZ; }
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) { moveX += rightX; moveZ += rightZ; }
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft'))  { moveX -= rightX; moveZ -= rightZ; }

    const inputLen = Math.hypot(moveX, moveZ);
    const wantSprint = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && inputLen > 0.1 && !this.aiming && (this.stamina > 2 || this.freeMode);
    if (wantSprint && !this.freeMode) this.stamina = Math.max(0, this.stamina - 22 * step);
    else this.stamina = Math.min(100, this.stamina + 20 * step);

    const targetSpd = inputLen > 0.05 ? (wantSprint ? 10.2 : this.aiming ? 4.0 : 5.6) : 0;
    const targetVx = inputLen > 0.05 ? (moveX / inputLen) * targetSpd : 0;
    const targetVz = inputLen > 0.05 ? (moveZ / inputLen) * targetSpd : 0;

    const accelRate = this.onGround ? 15.0 : 5.5;
    this.velocity.x += (targetVx - this.velocity.x) * Math.min(1, step * accelRate);
    this.velocity.z += (targetVz - this.velocity.z) * Math.min(1, step * accelRate);

    const candX = this.position.x + this.velocity.x * step;
    const candZ = this.position.z + this.velocity.z * step;

    if (this.worldPhysics.isSolidGround(candX, candZ, 0.35)) {
      const res = this.worldPhysics.resolveCircle(candX, candZ, 0.52);
      this.position.x = res.x;
      this.position.z = res.z;
    } else {
      if (this.worldPhysics.isSolidGround(candX, this.position.z, 0.35)) {
        const res = this.worldPhysics.resolveCircle(candX, this.position.z, 0.52);
        this.position.x = res.x;
      } else if (this.worldPhysics.isSolidGround(this.position.x, candZ, 0.35)) {
        const res = this.worldPhysics.resolveCircle(this.position.x, candZ, 0.52);
        this.position.z = res.z;
      }
      this.velocity.x *= 0.2;
      this.velocity.z *= 0.2;
    }

    // Soft push-out from vehicles
    const nearCars = this.vehicles.queryNearbyVehicles(this.position.x, this.position.z, 6.2, []);
    for (let i = 0; i < nearCars.length; i++) {
      const v = nearCars[i];
      if (v.hidden) continue;
      const dx = this.position.x - v.position.x;
      const dz = this.position.z - v.position.z;
      const cf = Math.sin(v.heading), sf = Math.cos(v.heading);
      const localZ = dx * cf + dz * sf;
      const localX = -dx * sf + dz * cf;
      const padX = v.halfWidth + 0.45;
      const padZ = v.halfLength + 0.45;
      if (Math.abs(localX) < padX && Math.abs(localZ) < padZ) {
        const penX = padX - Math.abs(localX);
        const penZ = padZ - Math.abs(localZ);
        if (penX < penZ) {
          const s = localX >= 0 ? 1 : -1;
          this.position.x += -sf * s * penX;
          this.position.z += cf * s * penX;
        } else {
          const s = localZ >= 0 ? 1 : -1;
          this.position.x += cf * s * penZ;
          this.position.z += sf * s * penZ;
        }
        if (v.speed > 7.5) {
          this.takeDamage(Math.min(28, v.speed * 1.4));
          this.velocity.x += Math.sin(v.heading) * 6.5;
          this.velocity.z += Math.cos(v.heading) * 6.5;
        }
      }
    }

    // Gravity & ground following (with optional lowGravity fun in Free Mode!)
    const rampHit = this.vfx.sampleStuntRamp(this.position.x, this.position.z);
    const surf = this.worldPhysics.getPlayableSurface(this.position.x, this.position.z);
    const groundY = rampHit.onRamp ? Math.max(surf.y, rampHit.y) : Math.max(surf.y, 0.35);

    if (this.keys.has('Space') && this.onGround) {
      this.velocity.y = this.lowGravity ? 10.5 : 7.6;
      this.onGround = false;
    }

    if (!this.onGround) {
      this.velocity.y -= (this.lowGravity ? 9.5 : 20.5) * step;
      this.position.y += this.velocity.y * step;
      if (this.position.y <= groundY) {
        this.position.y = groundY;
        this.velocity.y = 0;
        this.onGround = true;
      }
    } else {
      this.position.y += (groundY - this.position.y) * Math.min(1, step * 18);
    }

    const horizSpd = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.aiming || this.muzzleFlashTimer > 0) {
      this.heading += wrapAngle(this.camYaw - this.heading) * Math.min(1, step * 18);
    } else if (horizSpd > 0.35) {
      const targetH = Math.atan2(this.velocity.x, this.velocity.z);
      this.heading += wrapAngle(targetH - this.heading) * Math.min(1, step * 13);
    }

    // Pose & Animate Real SkinnedMesh Marco Vega!
    const h = this.hero;
    h.root.visible = this.active;
    h.root.position.copy(this.position);
    h.root.rotation.set(0, this.heading, 0);

    const strideLen = wantSprint ? 0.92 : 0.65;
    if (horizSpd > 0.25 && this.onGround) {
      this.gaitPhase += (horizSpd / strideLen) * Math.PI * step;
    }

    const isArmed = this.getWeapon().id !== 'fists';
    let poseState = 'idle';
    let transT = 0;
    if (this.meleeSwingTimer > 0) {
      this.meleeSwingTimer -= step;
      poseState = 'punch';
      transT = 1 - Math.max(0, this.meleeSwingTimer / 0.28);
    } else if (!this.onGround) {
      poseState = 'jump';
    } else if (isArmed && (this.aiming || this.muzzleFlashTimer > 0 || this.mouseButtons.left)) {
      poseState = 'aim';
    } else if (horizSpd > 0.45) {
      poseState = wantSprint ? 'run' : 'walk';
    }

    h.rig?.applyPose({
      state: poseState,
      phase: this.gaitPhase,
      time: this.elapsed,
      speed: horizSpd,
      armed: this.weaponIdx,
      recoil: this.recoilAmount,
      transT,
      dt: step,
    });
    h.flashMesh.visible = this.muzzleFlashTimer > 0;

    this.nearbyVehicle = this.findEnterableVehicle(6.0);
    this.nearbyGarage = null;
    this.driftAmount = 0;
    this.turboActive = false;
  }

  _updateDriving(step, extraObstacles = null, nightFactor = 0) {
    const v = this.vehicle;
    if (!v) return;
    const spec = this.getVehicleHandling(v);

    const accelIn = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0);
    const brakeIn = (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const steerIn = (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) - (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0);
    const handbrake = this.keys.has('Space');
    const wantTurbo = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && accelIn > 0 && (this.turbo > 3 || this.infiniteNitro);

    if (wantTurbo) {
      if (!this.infiniteNitro) this.turbo = Math.max(0, this.turbo - 30 * step);
      else this.turbo = 100;
      this.turboActive = true;
    } else {
      this.turbo = Math.min(100, this.turbo + (this.freeMode ? 22 : 12.5) * step);
      this.turboActive = false;
    }

    const fwdX = Math.sin(v.heading);
    const fwdZ = Math.cos(v.heading);
    const rightX = -fwdZ;
    const rightZ = fwdX;

    let vFwd = this.vehVelX * fwdX + this.vehVelZ * fwdZ;
    let vLat = this.vehVelX * rightX + this.vehVelZ * rightZ;

    const topSpd = spec.topSpeed * (this.turboActive ? 1.28 : 1.0);
    // Punchy low-end launch torque so pulling away & escaping feels instant and thrilling!
    const launchBoost = 1.0 + clamp(1.0 - Math.abs(vFwd) / 14.0, 0, 1) * 0.45;
    const effAccel = spec.accel * launchBoost * (this.turboActive ? 1.62 : 1.0);

    let brakingVisual = 0;
    if (!v.airborne) {
      if (accelIn > 0) {
        if (vFwd < -1.0) {
          vFwd += spec.brake * 1.25 * step;
          brakingVisual = 1;
        } else {
          vFwd += effAccel * (1 - clamp(vFwd / topSpd, 0, 0.94) * 0.58) * step;
        }
      } else if (brakeIn > 0) {
        brakingVisual = 1;
        if (vFwd > 1.2) {
          vFwd = Math.max(0, vFwd - spec.brake * 1.15 * step);
        } else {
          vFwd = Math.max(-16.0, vFwd - spec.accel * 0.78 * step);
        }
      } else {
        vFwd *= Math.exp(-0.85 * step);
        if (Math.abs(vFwd) < 0.08) vFwd = 0;
      }

      // Handbrake scrubs only slight speed when accelerating so drifts stay fast, wide & flowing!
      if (handbrake) {
        brakingVisual = 1;
        vFwd *= Math.exp(-(accelIn > 0 ? 0.65 : 2.2) * step);
      }

      // Snappy arcade steering: instant tight turning at low speed, silky control at 180+ km/h!
      const absSpd = Math.abs(vFwd);
      const lowSpdEngage = clamp(absSpd / 2.2, 0, 1);
      const highSpdDamp = 1 - clamp((absSpd - 16) / (topSpd * 1.45), 0, 0.34);
      const reverseSign = vFwd < -0.5 ? -1 : 1;
      const targetSteer = steerIn * lowSpdEngage * highSpdDamp * reverseSign;
      this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, step * 15.0);

      // Controllable Handbrake Drift Physics (easy entry, self-stabilizing slip cap — NEVER spins out wildly!)
      const isDrifting = handbrake && absSpd > 7.5 && Math.abs(steerIn) > 0.05;
      const driftTurnBoost = isDrifting ? 1.32 : handbrake ? 1.18 : 1.0;
      const targetYawRate = this.steerAngle * spec.turnRate * driftTurnBoost;
      this.vehYawRate += (targetYawRate - this.vehYawRate) * Math.min(1, step * 12.0);
      v.heading = wrapAngle(v.heading + this.vehYawRate * step);

      const lateralGrip = handbrake ? spec.driftGrip : spec.grip;
      vLat *= Math.exp(-lateralGrip * step);

      if (isDrifting) {
        // Kick tail out smoothly & cap max slip so every drift feels heroic and effortless!
        const targetSlip = -steerIn * clamp(absSpd * 0.42, 4.5, 13.5);
        vLat += (targetSlip - vLat) * Math.min(1, step * 5.2);
      }

      // Mini Drift Exit Boost when snapping cleanly out of a sustained drift!
      if (this.wasDrifting && !handbrake && this.driftHoldSec > 0.85 && accelIn > 0) {
        vFwd = Math.min(topSpd * 1.12, vFwd + 4.8);
        this.vfx.spawnSparks(v.position.x - fwdX * v.halfLength, v.position.y + 0.3, v.position.z - fwdZ * v.halfLength, 8, 0x3ef0ff);
      }
      this.wasDrifting = isDrifting;
    } else {
      // Gentle mid-air steering pitch/yaw polish!
      v.heading = wrapAngle(v.heading + steerIn * 0.55 * step);
    }

    // Reconstruct world velocity
    const nFwdX = Math.sin(v.heading);
    const nFwdZ = Math.cos(v.heading);
    const nRightX = -nFwdZ;
    const nRightZ = nFwdX;
    this.vehVelX = nFwdX * vFwd + nRightX * vLat;
    this.vehVelZ = nFwdZ * vFwd + nRightZ * vLat;

    // Drift intensity for twin rubber skids, rich tire smoke, audio screech & drift bonus cash!
    const slipSpeed = Math.abs(vLat);
    this.driftAmount = !v.airborne && Math.abs(vFwd) > 6.5
      ? clamp((slipSpeed - 2.0) / 7.5 + (handbrake && Math.abs(steerIn) > 0.05 ? 0.38 : 0), 0, 1)
      : 0;

    if (this.driftAmount > 0.20) {
      this.driftHoldSec += step;
      this.turbo = Math.min(100, this.turbo + 18 * this.driftAmount * step);
      this.skidTimer += step;
      if (this.skidTimer >= 0.026) {
        this.skidTimer = 0;
        const rearX = v.position.x - nFwdX * (v.halfLength * 0.65);
        const rearZ = v.position.z - nFwdZ * (v.halfLength * 0.65);
        this.vfx.addSkidMark(rearX + nRightX * (v.halfWidth * 0.72), v.position.y, rearZ + nRightZ * (v.halfWidth * 0.72), v.heading);
        this.vfx.addSkidMark(rearX - nRightX * (v.halfWidth * 0.72), v.position.y, rearZ - nRightZ * (v.halfWidth * 0.72), v.heading);
        this.vfx.spawnSmoke(rearX + nRightX * (v.halfWidth * 0.65), v.position.y + 0.16, rearZ + nRightZ * (v.halfWidth * 0.65), false, 1);
        if (this.driftAmount > 0.45) {
          this.vfx.spawnSmoke(rearX - nRightX * (v.halfWidth * 0.65), v.position.y + 0.16, rearZ - nRightZ * (v.halfWidth * 0.65), false, 1);
        }
      }
    } else {
      if (this.driftHoldSec > 0.95) {
        const bonus = Math.min(350, Math.round(this.driftHoldSec * 55));
        this.addCash(bonus, 'DRIFT BONUS');
        this.onToast?.(t('toast.driftBonus', { bonus }), 'bonus');
      }
      this.driftHoldSec = 0;
    }

    // Twin Nitro Exhaust Flame Jets!
    if (this.turboActive && Math.random() < 0.85) {
      const exX = v.position.x - nFwdX * (v.halfLength + 0.15);
      const exZ = v.position.z - nFwdZ * (v.halfLength + 0.15);
      for (const s of [-0.42, 0.42]) {
        this.vfx.spawnParticle(
          exX + nRightX * s, v.position.y + 0.36, exZ + nRightZ * s,
          -nFwdX * 6, 0.3, -nFwdZ * 6,
          { life: 0.16, size0: 0.24, size1: 0.06, color: Math.random() < 0.5 ? 0x3ef0ff : 0xffaa44 }
        );
      }
    }

    // Advance vehicle & resolve building/guardrail collisions with silky wall-glance sliding!
    const candX = v.position.x + this.vehVelX * step;
    const candZ = v.position.z + this.vehVelZ * step;
    const colR = Math.max(v.halfWidth + 0.22, v.halfLength * 0.58);
    const res = this.worldPhysics.resolveCircle(candX, candZ, colR, { keepOnBridgeRails: true, extraObstacles });

    if (res.hit) {
      const vn = this.vehVelX * res.nx + this.vehVelZ * res.nz;
      if (vn < 0) {
        const impactSpd = -vn;
        // Shallow wall glance slides cleanly with minimal speed loss; hard head-on bounces with sparks & debris!
        const curSpdBefore = Math.hypot(this.vehVelX, this.vehVelZ) || 1;
        const glanceRatio = impactSpd / curSpdBefore;
        const bounce = glanceRatio < 0.45 ? 1.06 : 1.24;
        const friction = glanceRatio < 0.45 ? 0.94 : 0.78;
        this.vehVelX = (this.vehVelX - res.nx * vn * bounce) * friction;
        this.vehVelZ = (this.vehVelZ - res.nz * vn * bounce) * friction;

        if (impactSpd > 4.5) {
          const sev = clamp((impactSpd - 3.5) / 22, 0.16, 1.0);
          this.audio.playCrash(sev);
          this.camShake = Math.max(this.camShake, sev * 0.65);
          const hitX = res.x - res.nx * colR;
          const hitZ = res.z - res.nz * colR;
          this.vfx.spawnSparks(hitX, v.position.y + 0.6, hitZ, Math.round(9 + sev * 14));
          if (impactSpd > 9.5) {
            this.vfx.spawnDebris?.(hitX, v.position.y + 0.7, hitZ, Math.round(4 + sev * 8), v.color);
          }
          this.damageVehicle(v, sev * 16);
          if (impactSpd > 18) this.takeDamage(sev * 10);
        }
      }
    }

    // Water hazard check
    const surf = this.worldPhysics.getPlayableSurface(res.x, res.z);
    if (!surf.onBridge && !surf.onPier && surf.y < 0.05 && !v.airborne) {
      const safe = this.worldPhysics.findNearestSafePoint(res.x, res.z);
      this.onToast?.(t('toast.carLostBay'), 'alert');
      this.audio.playCrash(0.6);
      this.exitVehicle(true);
      v.position.set(res.x, -4, res.z);
      v.hidden = true;
      this.position.set(safe.x, safe.y + 0.2, safe.z);
      return;
    }

    v.position.x = res.x;
    v.position.z = res.z;

    // Ground Following + Stunt Ramps + Natural Hill-Crest Launches!
    const rampHit = this.vfx.sampleStuntRamp(v.position.x, v.position.z);
    const groundY = rampHit.onRamp ? Math.max(surf.y, rampHit.y) : Math.max(surf.y, 0.2);
    const gravity = this.lowGravity ? 9.5 : 21.0;

    if (rampHit.onRamp && !v.airborne && vFwd > 11 && rampHit.u > 0.66) {
      // Big exciting Stunt Ramp launch!
      const launchVy = clamp(vFwd * 0.42 + (this.turboActive ? 2.8 : 0), 6.2, 16.5);
      v.velY = launchVy;
      v.airborne = true;
      this.airStartPos = { x: v.position.x, z: v.position.z };
      this.airRampName = rampHit.ramp.id.startsWith('portable_') ? 'custom' : rampHit.ramp.id;
      this.audio.playPickup(false);
    } else if (!v.airborne && !rampHit.onRamp && vFwd > 19) {
      // Natural Hill-Crest Jump Detection (Solvana Alta / Cabo Helios slopes!)
      const dropRate = (this.prevGroundY - groundY) / Math.max(step, 0.008);
      if (dropRate > 5.5 && v.position.y > groundY + 0.14) {
        v.velY = clamp(vFwd * 0.18, 2.5, 7.5);
        v.airborne = true;
        this.airStartPos = { x: v.position.x, z: v.position.z };
        this.airRampName = 'hillCrest';
      }
    }
    this.prevGroundY = groundY;

    if (v.airborne) {
      v.velY -= gravity * step;
      v.position.y += v.velY * step;
      if (v.position.y <= groundY + 0.04) {
        const landImpact = Math.abs(v.velY);
        v.position.y = groundY + 0.02;
        v.velY = 0;
        v.airborne = false;
        this.camShake = Math.max(this.camShake, clamp(landImpact * 0.04, 0.2, 0.55));
        this.vfx.spawnSmoke(v.position.x, v.position.y + 0.2, v.position.z, false, 6);
        this.vfx.spawnSparks(v.position.x, v.position.y + 0.15, v.position.z, 8);
        if (this.airStartPos) {
          const jumpDist = Math.round(Math.hypot(v.position.x - this.airStartPos.x, v.position.z - this.airStartPos.z));
          if (jumpDist >= 12) {
            if (jumpDist > this.longestJumpM) this.longestJumpM = jumpDist;
            const reward = Math.min(900, jumpDist * 15);
            this.addCash(reward, 'STUNT JUMP');
            this.onToast?.(t('toast.airTime', { dist: jumpDist, ramp: tRampName(this.airRampName), reward }), 'bonus');
            this.audio.playPickup(true);
            this.turbo = 100;
          }
          this.airStartPos = null;
        }
      }
    } else {
      v.position.y += (groundY + 0.02 - v.position.y) * Math.min(1, step * 22);
    }

    // Vehicle-to-Vehicle Collisions + Sparks + Flying Crash Debris + Near-Miss Boosts!
    const nearCars = this.vehicles.queryNearbyVehicles(v.position.x, v.position.z, 10.5, []);
    const curSpd = Math.hypot(this.vehVelX, this.vehVelZ);
    this.nearMissCooldown = Math.max(0, this.nearMissCooldown - step);

    for (let i = 0; i < nearCars.length; i++) {
      const o = nearCars[i];
      if (o === v || o.hidden) continue;
      const dx = v.position.x - o.position.x;
      const dz = v.position.z - o.position.z;
      const dist = Math.hypot(dx, dz);
      const minD = (v.halfWidth + o.halfWidth) * 0.90 + 0.62;

      if (dist < minD && dist > 0.001) {
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minD - dist;
        const oSpec = this.getVehicleHandling(o);
        const totalM = spec.mass + oSpec.mass;
        const pShare = oSpec.mass / totalM;
        const oShare = spec.mass / totalM;

        v.position.x += nx * overlap * pShare;
        v.position.z += nz * overlap * pShare;
        o.position.x -= nx * overlap * oShare;
        o.position.z -= nz * overlap * oShare;

        const rvx = this.vehVelX - (o.velocity?.x || 0);
        const rvz = this.vehVelZ - (o.velocity?.z || 0);
        const relN = rvx * nx + rvz * nz;

        if (relN < 0) {
          const impulse = -relN * 1.25;
          this.vehVelX += nx * impulse * pShare;
          this.vehVelZ += nz * impulse * pShare;

          const knockMag = clamp(impulse * oShare * 1.28, 3.0, 26);
          o.knockVx = -nx * knockMag;
          o.knockVz = -nz * knockMag;
          o.knockTimer = o.policePursuit ? 0.78 : 1.6;

          const hitSpd = -relN;
          if (hitSpd > 4.5) {
            const sev = clamp((hitSpd - 3.5) / 22, 0.2, 1.0);
            this.audio.playCrash(sev);
            this.camShake = Math.max(this.camShake, sev * 0.62);
            const cx = o.position.x + nx * o.halfWidth;
            const cz = o.position.z + nz * o.halfWidth;
            this.vfx.spawnSparks(cx, v.position.y + 0.7, cz, Math.round(10 + sev * 14));
            this.vfx.spawnDebris?.(cx, v.position.y + 0.75, cz, Math.round(4 + sev * 9), o.color);
            this.damageVehicle(v, sev * 13 * pShare);
            this.damageVehicle(o, sev * 34 * (spec.mass / 1.2), true);

            if (!this.freeMode) {
              if (o.isPolice && hitSpd > 14.0) {
                this.onCrime?.('ram_police', v.position.x, v.position.z, 2);
              } else if (o.isPolice && hitSpd > 6.5) {
                this.onCrime?.('ram_police_light', v.position.x, v.position.z, 1);
              } else if (hitSpd > 15.0 && o.role !== 'mission') {
                this.onCrime?.('reckless_crash', v.position.x, v.position.z, 1);
              }
            }
          }
        }
      } else if (curSpd > 22 && dist < minD + 1.9 && this.nearMissCooldown <= 0 && !o.isParked) {
        this.nearMissCooldown = 1.5;
        this.turbo = Math.min(100, this.turbo + 20);
        this.addCash(40, 'NEAR MISS');
        this.onToast?.(t('toast.nearMiss'), 'bonus');
      }
    }

    // Pedestrians dive/flee safely out of speeding cars!
    const nearPeds = this.pedestrians.queryNearby(v.position.x, v.position.z, curSpd > 8 ? 11.0 : 4.0, []);
    for (let i = 0; i < nearPeds.length; i++) {
      const p = nearPeds[i];
      const dx = p.position.x - v.position.x;
      const dz = p.position.z - v.position.z;
      const d = Math.hypot(dx, dz);
      if (d < v.halfWidth + 0.9 && curSpd > 4.5) {
        const inv = d > 0.01 ? 1 / d : 1;
        p.knockDown((dx * inv) * clamp(curSpd * 0.55, 4, 12), (dz * inv) * clamp(curSpd * 0.55, 4, 12));
        this.audio.playCrash(0.32);
        if (!this.freeMode) this.onCrime?.('hit_pedestrian', v.position.x, v.position.z, 1);
      } else if (d < 9.5 && curSpd > 12) {
        p.fleeFrom(v.position.x, v.position.z, 3.6);
      }
    }

    // Costa Auto Bay Garage Auto-Service Detection!
    this.nearbyGarage = null;
    for (let i = 0; i < this.vfx.garages.length; i++) {
      const g = this.vfx.garages[i];
      if (Math.hypot(v.position.x - g.x, v.position.z - g.z) < g.radius) {
        this.nearbyGarage = g;
        if (curSpd < 11 && this.onGarageEnter) {
          this.onGarageEnter(g, v);
        }
        break;
      }
    }

    // Dynamic Suspension Pitch & Cornering Body Roll
    const aheadSurf = this.worldPhysics.getPlayableSurface(v.position.x + nFwdX * 2.5, v.position.z + nFwdZ * 2.5);
    const slopePitch = v.airborne
      ? clamp(-v.velY * 0.036, -0.38, 0.34)
      : -Math.atan2(aheadSurf.y - surf.y, 2.5);
    const accelPitch = (brakingVisual * 0.055) - (accelIn * 0.032) - (this.turboActive ? 0.042 : 0);
    v.pitch += (clamp(slopePitch + accelPitch, -0.38, 0.38) - v.pitch) * Math.min(1, step * 11);
    const targetRoll = clamp(-this.vehYawRate * clamp(vFwd / 16, -1, 1) * 0.048 - vLat * 0.004, -0.11, 0.11);
    v.roll += (targetRoll - v.roll) * Math.min(1, step * 9.5);

    v.speed = Math.hypot(this.vehVelX, this.vehVelZ);
    const kmh = Math.round(v.speed * 3.6);
    if (kmh > this.topSpeedKmh) this.topSpeedKmh = kmh;
    v.velocity.set(this.vehVelX, v.velY, this.vehVelZ);
    v.braking += (brakingVisual - v.braking) * Math.min(1, step * 13);

    // Real Dynamic Headlight SpotLight & Rear Brake PointLight at Dusk/Night!
    const hlStrength = clamp(nightFactor * 1.15, 0, 1);
    if (hlStrength > 0.04 && !v.destroyed) {
      this.headlightSpot.position.set(
        v.position.x + nFwdX * (v.halfLength * 0.88),
        v.position.y + 0.86,
        v.position.z + nFwdZ * (v.halfLength * 0.88)
      );
      this.headlightTarget.position.set(
        v.position.x + nFwdX * 26.0,
        v.position.y + 0.05,
        v.position.z + nFwdZ * 26.0
      );
      this.headlightSpot.intensity = hlStrength * 26.0;

      this.brakeGlowLight.position.set(
        v.position.x - nFwdX * (v.halfLength + 0.45),
        v.position.y + 0.68,
        v.position.z - nFwdZ * (v.halfLength + 0.45)
      );
      this.brakeGlowLight.intensity = hlStrength * (1.8 + v.braking * 5.2);
    } else {
      this.headlightSpot.intensity = 0;
      this.brakeGlowLight.intensity = 0;
    }

    this.position.copy(v.position);
    this.heading = v.heading;
    this.nearbyVehicle = null;
    this.hero.root.visible = false;
  }

  /** Respray & repair vehicle at Costa Auto Bay or via Free Mode! */
  repairAndRespray(v, forcedColor = null) {
    if (!v) return;
    v.hp = v.maxHp;
    v.burnFuse = 0;
    v.destroyed = false;
    const newCol = forcedColor !== null ? forcedColor : RESPRAY_COLORS[Math.floor(Math.random() * RESPRAY_COLORS.length)];
    if (!v.isEmergency) this.vehicles.setVehicleColor(v, newCol);
    this.vfx.spawnSmoke(v.position.x, v.position.y + 1.0, v.position.z, false, 6);
    this.audio.playPickup(true);
  }

  _updateDamagedVehiclesVFX(step) {
    this.smokeTimer += step;
    const emitSmoke = this.smokeTimer >= 0.14;
    if (emitSmoke) this.smokeTimer = 0;

    for (let i = 0; i < this.vehicles.vehicles.length; i++) {
      const v = this.vehicles.vehicles[i];
      if (v.hidden) continue;

      if (v.burnFuse > 0 && !v.destroyed) {
        v.burnFuse -= step;
        if (emitSmoke) {
          const hoodX = v.position.x + Math.sin(v.heading) * (v.halfLength * 0.55);
          const hoodZ = v.position.z + Math.cos(v.heading) * (v.halfLength * 0.55);
          this.vfx.spawnParticle(hoodX, v.position.y + 1.0, hoodZ, 0, 3.2, 0, {
            life: 0.35, size0: 0.45, size1: 1.1, color: 0xff6b1a,
          });
          this.vfx.spawnSmoke(hoodX, v.position.y + 1.2, hoodZ, true, 1);
        }
        if (v.burnFuse <= 0) {
          this._explodeVehicle(v);
        }
      } else if (emitSmoke && !v.destroyed && v.hp < v.maxHp * 0.55) {
        const hoodX = v.position.x + Math.sin(v.heading) * (v.halfLength * 0.55);
        const hoodZ = v.position.z + Math.cos(v.heading) * (v.halfLength * 0.55);
        const dark = v.hp < v.maxHp * 0.28;
        this.vfx.spawnSmoke(hoodX, v.position.y + 0.95, hoodZ, dark, 1);
        if (dark && Math.random() < 0.45) {
          this.vfx.spawnParticle(hoodX, v.position.y + 1.0, hoodZ, 0, 2.4, 0, {
            life: 0.24, size0: 0.25, size1: 0.65, color: 0xff8c2b,
          });
        }
      }
    }
  }

  _updateCamera(step) {
    if (!this.active) return;

    if (this.manualCamTimer > 0) this.manualCamTimer = Math.max(0, this.manualCamTimer - step);

    const zoomScales = [0.80, 1.0, 1.26];
    const zMul = zoomScales[this.camZoomPreset];

    let dist, heightOff, shoulderOff, targetY, desiredPitch;

    if (this.vehicle) {
      const v = this.vehicle;
      const spd = Math.hypot(this.vehVelX, this.vehVelZ);
      const fwdX = Math.sin(v.heading), fwdZ = Math.cos(v.heading);
      const vFwd = this.vehVelX * fwdX + this.vehVelZ * fwdZ;

      // 1. Velocity + Heading Chase Blending (Swings gracefully into turns AND drifts!)
      let followYaw = v.heading;
      if (vFwd > 2.2 && spd > 2.5) {
        const velYaw = Math.atan2(this.vehVelX, this.vehVelZ);
        const slipDiff = wrapAngle(velYaw - v.heading);
        // Blend 68% velocity direction + 32% car nose so drifts show a cinematic quarter-side sweep while aiming downroad!
        followYaw = wrapAngle(v.heading + slipDiff * 0.68);
      }

      const alignSpeed = spd > 4.0 ? (5.8 + clamp(spd / 16, 0, 3.2)) : 3.4;
      this.camBaseYaw = wrapAngle(this.camBaseYaw + wrapAngle(followYaw - this.camBaseYaw) * (1 - Math.exp(-alignSpeed * step)));

      // 2. Smooth Automatic Re-Centering after Mouse Look-Around!
      if (this.manualCamTimer <= 0 && !this.mouseDragging) {
        const returnRate = spd > 2.5 ? 4.8 : 2.2;
        const k = Math.exp(-returnRate * step);
        this.camLookOffYaw *= k;
        this.camLookOffPitch *= k;
        if (Math.abs(this.camLookOffYaw) < 0.002) this.camLookOffYaw = 0;
        if (Math.abs(this.camLookOffPitch) < 0.002) this.camLookOffPitch = 0;
      }

      this.camYaw = wrapAngle(this.camBaseYaw + this.camLookOffYaw);
      desiredPitch = clamp(0.18 + this.camLookOffPitch + (v.airborne ? 0.06 : 0), -0.05, 0.72);
      this.camPitch = lerp(this.camPitch, desiredPitch, Math.min(1, step * 10));

      const spdFrac = clamp(spd / 44, 0, 1);
      const sizePad = Math.max(0, (v.halfLength - 2.1) * 1.15);
      dist = (7.8 + sizePad + spdFrac * 2.1 + this.driftAmount * 0.85) * zMul;
      heightOff = (2.65 + (v.height - 1.25) * 0.75 + spdFrac * 0.35) * zMul;
      shoulderOff = 0;
      targetY = this.position.y + 1.22 + (v.height - 1.25) * 0.35;
    } else if (this.aiming) {
      dist = 2.95;
      heightOff = 1.72;
      shoulderOff = 0.64;
      targetY = this.position.y + 1.50;
    } else {
      dist = 5.1 * zMul;
      heightOff = 2.15 * zMul;
      shoulderOff = 0.38;
      targetY = this.position.y + 1.46;
    }

    const fwdX = Math.sin(this.camYaw);
    const fwdZ = Math.cos(this.camYaw);
    const rightX = -fwdZ;
    const rightZ = fwdX;

    const focusX = this.position.x + rightX * shoulderOff;
    const focusZ = this.position.z + rightZ * shoulderOff;
    const horizDist = dist * Math.cos(this.camPitch);
    const vertDist = heightOff + dist * Math.sin(this.camPitch) * 0.65;

    const idealX = focusX - fwdX * horizDist;
    const idealY = this.position.y + vertDist;
    const idealZ = focusZ - fwdZ * horizDist;

    // Multi-probe wall & terrain collision so camera NEVER clips into buildings or gets stuck in walls!
    const clipC = this.worldPhysics.clipCameraRay(focusX, targetY, focusZ, idealX, idealY, idealZ, 0.82);
    const clipL = this.worldPhysics.clipCameraRay(focusX, targetY, focusZ, idealX - rightX * 0.55, idealY, idealZ - rightZ * 0.55, 0.72);
    const clipR = this.worldPhysics.clipCameraRay(focusX, targetY, focusZ, idealX + rightX * 0.55, idealY, idealZ + rightZ * 0.55, 0.72);

    const distC = Math.hypot(clipC.x - focusX, clipC.y - targetY, clipC.z - focusZ);
    const distL = Math.hypot(clipL.x - focusX, clipL.y - targetY, clipL.z - focusZ);
    const distR = Math.hypot(clipR.x - focusX, clipR.y - targetY, clipR.z - focusZ);
    const safeDist = Math.min(distC, distL, distR);

    // Instant snap-in if wall approaches, smooth graceful ease-out once clear!
    if (safeDist < this.camCurDist) {
      this.camCurDist = lerp(this.camCurDist, safeDist, Math.min(1, step * 24));
    } else {
      this.camCurDist = lerp(this.camCurDist, safeDist, Math.min(1, step * 7.5));
    }

    const fullDist = Math.hypot(idealX - focusX, idealY - targetY, idealZ - focusZ) || 1;
    const frac = clamp(this.camCurDist / fullDist, 0.18, 1.0);
    const finalX = focusX + (idealX - focusX) * frac;
    const finalZ = focusZ + (idealZ - focusZ) * frac;
    const gSurf = this.worldPhysics.getPlayableSurface(finalX, finalZ).y;
    const finalY = Math.max(targetY + (idealY - targetY) * frac, Math.max(gSurf, 0.4) + 0.65);

    const posSmooth = 1 - Math.exp(-(this.vehicle ? 14.5 : 16.5) * step);
    this.camCurrentPos.x += (finalX - this.camCurrentPos.x) * posSmooth;
    this.camCurrentPos.y += (finalY - this.camCurrentPos.y) * posSmooth;
    this.camCurrentPos.z += (finalZ - this.camCurrentPos.z) * posSmooth;

    const lookAhead = this.aiming ? 20 : this.vehicle ? 11.5 : 4.2;
    const tgtX = focusX + fwdX * lookAhead;
    const tgtY = targetY - Math.sin(this.camPitch) * (this.aiming ? 8.5 : 1.1);
    const tgtZ = focusZ + fwdZ * lookAhead;
    const tgtSmooth = 1 - Math.exp(-18.0 * step);
    this.camCurrentTarget.x += (tgtX - this.camCurrentTarget.x) * tgtSmooth;
    this.camCurrentTarget.y += (tgtY - this.camCurrentTarget.y) * tgtSmooth;
    this.camCurrentTarget.z += (tgtZ - this.camCurrentTarget.z) * tgtSmooth;

    // Punchy impact / nitro / explosion camera shake!
    let shakeX = 0, shakeY = 0;
    const nitroRumble = this.turboActive ? 0.08 : 0;
    const shakeAmp = this.camShake + nitroRumble;
    if (shakeAmp > 0.005) {
      shakeX = (Math.random() - 0.5) * shakeAmp * 0.62;
      shakeY = (Math.random() - 0.5) * shakeAmp * 0.48;
      this.camShake *= Math.exp(-8.5 * step);
    }

    this.camera.position.set(this.camCurrentPos.x + shakeX, this.camCurrentPos.y + shakeY, this.camCurrentPos.z);
    this.camera.lookAt(this.camCurrentTarget);

    // Dynamic Speed & Nitro FOV (sells real high-speed adrenaline!)
    let targetFov = 54;
    if (this.aiming && !this.vehicle) targetFov = 41;
    else if (this.vehicle) {
      targetFov = 55 + clamp(this.vehicle.speed / 44, 0, 1) * 18 + (this.turboActive ? 8.5 : 0) + this.driftAmount * 3.0;
    } else if ((this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && Math.hypot(this.velocity.x, this.velocity.z) > 6) {
      targetFov = 59;
    }
    if (Math.abs(this.camera.fov - targetFov) > 0.04) {
      this.camera.fov = lerp(this.camera.fov, targetFov, Math.min(1, step * 8.5));
      this.camera.updateProjectionMatrix();
    }
  }

  update(dt, { extraObstacles = null, nightFactor = 0 } = {}) {
    const step = Math.min(dt, 0.05);
    this.elapsed += step;
    if (this.fireCooldown > 0) this.fireCooldown -= step;
    if (this.muzzleFlashTimer > 0) this.muzzleFlashTimer -= step;
    if (this.recoilAmount > 0) this.recoilAmount = Math.max(0, this.recoilAmount - step * 6.5);
    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - step * 2.2);

    this._updateDamagedVehiclesVFX(step);

    if (!this.active) return;

    if (this.mouseButtons.left && this.fireCooldown <= 0 && !this.carTransition) {
      const w = this.getWeapon();
      if (w.auto || this.vehicle) this.tryFireOrMelee();
    }

    if (this.carTransition) {
      this._updateCarTransition(step);
    } else if (this.vehicle) {
      this._updateDriving(step, extraObstacles, nightFactor);
    } else {
      this._updateOnFoot(step);
    }

    this._updateCamera(step);
  }
}
