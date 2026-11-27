/**
 * Solmara: Sun & Sirens — Player Controller (Marco Vega), Combat & Arcade-Sim Driving Physics.
 *
 * Features:
 *   - Stylized articulated 3rd-person hero (Marco Vega: ivory linen blazer, terracotta shirt,
 *     aviator shades, stride-matched walk/sprint/jump/aim/punch animations, visible sidearm/SMG).
 *   - Responsive 3rd-person follow camera (Pointer Lock + fallback drag/auto-align + wall-clip raycast
 *     + dynamic speed FOV + impact camera shake + over-the-shoulder aim zoom).
 *   - Quick, clear vehicle entry/exit (`F`/`E`) for EVERY car in the city (sedans, convertibles,
 *     taxis, trucks, buses, police cruisers, prototype roadster).
 *   - Weighty, responsive driving physics: local forward/lateral slip decomposition, handbrake drift
 *     with tire skid marks & smoke, rechargeable Nitro Turbo boost, stunt-ramp launches & landings,
 *     multi-class mass & momentum collisions, progressive vehicle damage/smoke/fire/explosions!
 */

import * as THREE from 'three';
import { clamp, lerp } from '../city/config.js';

export const VEHICLE_HANDLING = {
  conv:    { label: 'Riviera Roadster',  topSpeed: 39, accel: 21, brake: 28, turnRate: 2.55, grip: 8.2, driftGrip: 1.9, mass: 1.15 },
  hyper:   { label: 'Solmara V12 Proto', topSpeed: 46, accel: 27, brake: 34, turnRate: 2.70, grip: 9.0, driftGrip: 2.1, mass: 1.25 },
  police:  { label: 'Policia Cruiser',   topSpeed: 38, accel: 21, brake: 30, turnRate: 2.45, grip: 8.6, driftGrip: 2.0, mass: 1.55 },
  sedan:   { label: 'Aurelia Saloon',    topSpeed: 33, accel: 17, brake: 25, turnRate: 2.35, grip: 7.8, driftGrip: 1.9, mass: 1.35 },
  taxi:    { label: 'Solmara Taxi',      topSpeed: 32, accel: 17, brake: 25, turnRate: 2.40, grip: 7.8, driftGrip: 1.9, mass: 1.35 },
  compact: { label: 'Coastal Hatch',     topSpeed: 30, accel: 18, brake: 26, turnRate: 2.75, grip: 8.4, driftGrip: 2.1, mass: 1.00 },
  truck:   { label: 'Porto Cargo Truck', topSpeed: 24, accel: 11, brake: 19, turnRate: 1.85, grip: 6.4, driftGrip: 2.4, mass: 3.20 },
  bus:     { label: 'Solmara Transit',   topSpeed: 23, accel: 10, brake: 18, turnRate: 1.55, grip: 6.2, driftGrip: 2.6, mass: 4.40 },
};

export const WEAPONS = [
  { id: 'fists',  name: 'Melee',       slot: 1, rate: 0.42, damage: 34, range: 2.8,  spread: 0,     auto: false },
  { id: 'pistol', name: '9mm Sidearm', slot: 2, rate: 0.27, damage: 32, range: 85,   spread: 0.016, auto: false },
  { id: 'smg',    name: 'Micro-SMG',   slot: 3, rate: 0.10, damage: 17, range: 68,   spread: 0.042, auto: true  },
];

const RESPRAY_COLORS = [0xe63932, 0x22b5b8, 0xf2b52c, 0xf7f2e8, 0x2c568c, 0x3b8a6b, 0xe86c4a, 0x8b4a9c];

function buildHeroMesh() {
  const root = new THREE.Group();
  root.name = 'HeroMarcoVega';

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b593, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1917, roughness: 0.72 });
  const shadesMat = new THREE.MeshStandardMaterial({ color: 0x11161c, roughness: 0.12, metalness: 0.85 });
  const blazerMat = new THREE.MeshStandardMaterial({ color: 0xf4ece0, roughness: 0.62 }); // Crisp Mediterranean ivory linen blazer!
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xc94a34, roughness: 0.72 });  // Burnt terracotta shirt
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x222933, roughness: 0.78 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x3b2a20, roughness: 0.6 });
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.35, metalness: 0.75 });

  // Torso group (sculpted tapered Riviera linen blazer — crisp front V-neck, clean back!)
  const torso = new THREE.Group();
  torso.position.y = 1.12;
  const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.56, 8), blazerMat);
  jacket.scale.set(1.16, 1.0, 0.68);
  jacket.castShadow = true;
  torso.add(jacket);
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), blazerMat);
  shoulders.scale.set(1.45, 0.45, 0.78);
  shoulders.position.y = 0.25;
  torso.add(shoulders);
  // Front-only burnt-terracotta shirt V-front (cleanly recessed from back!)
  const vNeck = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.42, 0.08), shirtMat);
  vNeck.position.set(0, 0.03, 0.125);
  torso.add(vNeck);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 0.12, 8), blazerMat);
  collar.position.y = 0.30;
  torso.add(collar);
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.18, 0.22, 8), pantsMat);
  pelvis.scale.set(1.12, 1.0, 0.68);
  pelvis.position.y = -0.34;
  pelvis.castShadow = true;
  torso.add(pelvis);

  // Head + Hair + Aviators
  const headGrp = new THREE.Group();
  headGrp.position.y = 0.44;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), skinMat);
  head.scale.set(0.92, 1.08, 0.98);
  head.castShadow = true;
  headGrp.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hair.position.set(0, 0.03, -0.02);
  headGrp.add(hair);
  const shades = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.065, 0.07), shadesMat);
  shades.position.set(0, 0.02, 0.12);
  headGrp.add(shades);
  torso.add(headGrp);

  // Legs (hip pivot at y = 0.82)
  const makeLeg = (sx) => {
    const leg = new THREE.Group();
    leg.position.set(sx, 0.82, 0);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.062, 0.72, 7), pantsMat);
    cyl.position.y = -0.36;
    cyl.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.10, 0.24), shoeMat);
    shoe.position.set(0, -0.76, 0.05);
    leg.add(cyl, shoe);
    return leg;
  };
  const legL = makeLeg(-0.115);
  const legR = makeLeg(0.115);

  // Arms (shoulder pivot inside torso at y = 0.22)
  const makeArm = (sx) => {
    const arm = new THREE.Group();
    arm.position.set(sx, 0.22, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.054, 0.50, 7), blazerMat);
    sleeve.position.y = -0.25;
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 5), skinMat);
    hand.position.y = -0.52;
    arm.add(sleeve, hand);
    return arm;
  };
  const armL = makeArm(-0.28);
  const armR = makeArm(0.28);

  // Weapon model in right hand (pistol / SMG)
  const weaponGrp = new THREE.Group();
  weaponGrp.position.set(0, -0.52, 0.14);
  const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.34), gunMat);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.14, 0.08), gunMat);
  grip.position.set(0, -0.07, -0.08);
  const flashMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 6, 5),
    new THREE.MeshBasicMaterial({ color: 0xffe484 })
  );
  flashMesh.position.set(0, 0.02, 0.24);
  flashMesh.visible = false;
  weaponGrp.add(barrel, grip, flashMesh);
  armR.add(weaponGrp);

  torso.add(armL, armR);
  root.add(torso, legL, legR);

  return { root, torso, headGrp, legL, legR, armL, armR, weaponGrp, barrel, flashMesh };
}

export class PlayerSystem {
  constructor({ scene, camera, domElement, cityData, worldPhysics, vehicles, pedestrians, vfx, audio }) {
    this.scene = scene;
    this.camera = camera;
    this.domElement = domElement;
    this.cityData = cityData;
    this.worldPhysics = worldPhysics;
    this.vehicles = vehicles;
    this.pedestrians = pedestrians;
    this.vfx = vfx;
    this.audio = audio;

    // Hero 3D mesh
    this.hero = buildHeroMesh();
    this.scene.add(this.hero.root);

    // Core Player State
    this.active = false; // Enabled when entering Game Mode
    this.position = new THREE.Vector3(55, 2.78, 28.4);
    this.velocity = new THREE.Vector3();
    this.heading = Math.PI * 0.5; // Facing East toward starter car & Plaza del Sol
    this.onGround = true;
    this.gaitPhase = 0;

    this.hp = 100;
    this.maxHp = 100;
    this.armor = 50;
    this.maxArmor = 100;
    this.stamina = 100;
    this.cash = 500;
    this.weaponIdx = 1; // Starts armed with 9mm Sidearm (slot 2) — instant action!
    this.fireCooldown = 0;
    this.muzzleFlashTimer = 0;
    this.meleeSwingTimer = 0;
    this.hurtFlash = 0;

    // Vehicle state
    this.vehicle = null;
    this.vehVelX = 0;
    this.vehVelZ = 0;
    this.vehYawRate = 0;
    this.steerAngle = 0;
    this.turbo = 100;
    this.turboActive = false;
    this.driftAmount = 0;
    this.driftHoldSec = 0;
    this.driftRewardAccum = 0;
    this.skidTimer = 0;
    this.smokeTimer = 0;
    this.nearMissCooldown = 0;
    this.airStartPos = null;
    this.airRampName = '';
    this.wasAirborne = false;
    this.nearbyVehicle = null;
    this.nearbyGarage = null;

    // 3rd-Person Camera State
    this.camYaw = Math.PI * 0.5; // Look direction in XZ (rad, 0 = +Z, PI/2 = +X)
    this.camPitch = 0.24;        // Elevation angle above horizon
    this.camZoomPreset = 1;      // 0 Close, 1 Standard, 2 Wide
    this.camCurrentPos = new THREE.Vector3(49, 6, 28.4);
    this.camCurrentTarget = new THREE.Vector3(56, 4, 28.4);
    this.camShake = 0;
    this.manualCamTimer = 0;
    this.aiming = false;
    this.pointerLocked = false;
    this.mouseDragging = false;
    this.lastMouse = { x: 0, y: 0 };

    // Telemetry stats for Pause Menu!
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

    this._bindInputs();
    this.spawnAt(55, 28.4, Math.PI * 0.5);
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
        // Right/unstick vehicle cleanly if wedged
        this.unstickVehicle();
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
        // Request pointer lock on canvas click for silky mouse-look (gracefully ignored if headless/denied)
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
      if (this.pointerLocked) {
        this.camYaw -= e.movementX * 0.0028;
        this.camPitch = clamp(this.camPitch + e.movementY * 0.0022, -0.18, 0.85);
        this.manualCamTimer = 1.6;
      } else if (this.mouseDragging) {
        const dx = e.clientX - this.lastMouse.x;
        const dy = e.clientY - this.lastMouse.y;
        this.lastMouse.x = e.clientX;
        this.lastMouse.y = e.clientY;
        this.camYaw -= dx * 0.0042;
        this.camPitch = clamp(this.camPitch + dy * 0.0032, -0.18, 0.85);
        this.manualCamTimer = 1.8;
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
    this.hero.root.visible = this.active && !this.vehicle;
    if (!this.active) {
      this.mouseButtons.left = false;
      this.mouseButtons.right = false;
      this.aiming = false;
      if (document.pointerLockElement === this.domElement) {
        document.exitPointerLock?.();
      }
    }
  }

  setWeapon(idx) {
    this.weaponIdx = clamp(idx, 0, WEAPONS.length - 1);
    const w = WEAPONS[this.weaponIdx];
    this.hero.weaponGrp.visible = w.id !== 'fists';
    this.hero.barrel.scale.set(1, 1, w.id === 'smg' ? 1.45 : 1.0);
  }

  getWeapon() {
    return WEAPONS[this.weaponIdx];
  }

  spawnAt(x, z, heading = Math.PI * 0.5) {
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
    this.camPitch = 0.22;
    this.onGround = true;
    this.hp = this.maxHp;
    this.armor = Math.max(this.armor, 40);
    this.stamina = 100;
    this.hurtFlash = 0;
    this.hero.root.visible = this.active;
    this.hero.root.position.copy(this.position);
    this.hero.root.rotation.y = this.heading;
    this.setWeapon(this.weaponIdx);

    // Snap camera immediately behind hero so there's zero swoop-through-walls
    this.camCurrentPos.set(
      this.position.x - Math.sin(this.camYaw) * 6.5,
      this.position.y + 3.2,
      this.position.z - Math.cos(this.camYaw) * 6.5
    );
    this.camCurrentTarget.set(this.position.x, this.position.y + 1.45, this.position.z);
  }

  addCash(amount, reason = '') {
    this.cash = Math.max(0, Math.round(this.cash + amount));
    this.onCashGain?.(amount, reason);
  }

  takeDamage(amount, sourceX = null, sourceZ = null) {
    if (this.hp <= 0 || !this.active) return;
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
    if (v.customName) return v.customName;
    if (v.missionTag === 'hyper') return 'Solmara V12 Prototype';
    return (VEHICLE_HANDLING[v.type] || VEHICLE_HANDLING.sedan).label;
  }

  getVehicleHandling(v) {
    if (v.missionTag === 'hyper') return VEHICLE_HANDLING.hyper;
    return VEHICLE_HANDLING[v.type] || VEHICLE_HANDLING.sedan;
  }

  /** Find closest enterable vehicle within range */
  findEnterableVehicle(maxDist = 5.4) {
    let best = null;
    let bestD = maxDist;
    const near = this.vehicles.queryNearbyVehicles(this.position.x, this.position.z, maxDist + 4.5, []);
    for (let i = 0; i < near.length; i++) {
      const v = near[i];
      if (v.hidden || v.destroyed) continue;
      if (v.speed > 14 && v.aiControlled) continue; // Can hijack stopped/slow traffic or any parked car!
      const d = Math.hypot(v.position.x - this.position.x, v.position.z - this.position.z) - v.halfWidth;
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  toggleVehicle() {
    if (this.vehicle) {
      this.exitVehicle();
      return true;
    }
    // Check if near Pay & Spray garage? (handled automatically on drive-in; F enters car on foot!)
    const target = this.findEnterableVehicle(5.6);
    if (target) {
      this.enterVehicle(target);
      return true;
    }
    return false;
  }

  enterVehicle(v) {
    if (!v || v.hidden || v.destroyed) return;
    const wasOccupied = v.occupied && !v.isParked;
    const wasPolice = v.isPolice;

    v.takeControl();
    this.vehicle = v;
    this.vehVelX = Math.sin(v.heading) * (v.speed || 0) * 0.4;
    this.vehVelZ = Math.cos(v.heading) * (v.speed || 0) * 0.4;
    this.vehYawRate = 0;
    this.steerAngle = 0;
    this.hero.root.visible = false;
    this.position.copy(v.position);
    this.heading = v.heading;
    this.camYaw = v.heading;
    this.manualCamTimer = 0;
    this.audio.playCarDoor();

    // If carjacking an occupied traffic car or stealing a police cruiser, trigger consequences!
    if (wasPolice) {
      v.sirenActive = true;
      this.onCrime?.('steal_police', v.position.x, v.position.z, 2);
      this.onToast?.('STOLEN POLICE CRUISER!', 'alert');
    } else if (wasOccupied) {
      this.onCrime?.('carjack', v.position.x, v.position.z, 1);
      // Scatter nearby pedestrians in alarm
      const peds = this.pedestrians.queryNearby(v.position.x, v.position.z, 18, []);
      for (let i = 0; i < peds.length; i++) peds[i].fleeFrom(v.position.x, v.position.z, 4.5);
    }
  }

  exitVehicle() {
    const v = this.vehicle;
    if (!v) return;

    const curSpeed = Math.hypot(this.vehVelX, this.vehVelZ);
    // Find clean non-colliding side to step out (driver left -> passenger right -> rear)
    const leftX = Math.cos(v.heading);
    const leftZ = -Math.sin(v.heading);
    const fwdX = Math.sin(v.heading);
    const fwdZ = Math.cos(v.heading);
    const sideDist = v.halfWidth + 1.05;

    const candidates = [
      { x: v.position.x + leftX * sideDist, z: v.position.z + leftZ * sideDist },
      { x: v.position.x - leftX * sideDist, z: v.position.z - leftZ * sideDist },
      { x: v.position.x - fwdX * (v.halfLength + 1.2), z: v.position.z - fwdZ * (v.halfLength + 1.2) },
    ];
    let ex = candidates[0].x, ez = candidates[0].z;
    for (const c of candidates) {
      if (!this.worldPhysics.isInsideBuilding(c.x, c.z, 0.5) && this.worldPhysics.isSolidGround(c.x, c.z, 0.2)) {
        ex = c.x; ez = c.z;
        break;
      }
    }

    // Let vehicle coast briefly via knockback if bailing out at speed!
    v.releaseControl();
    if (curSpeed > 4.0) {
      v.knockVx = this.vehVelX * 0.65;
      v.knockVz = this.vehVelZ * 0.65;
      v.knockTimer = 1.6;
    }

    const res = this.worldPhysics.resolveCircle(ex, ez, 0.55);
    const surf = this.worldPhysics.getPlayableSurface(res.x, res.z);
    this.position.set(res.x, Math.max(surf.y, 0.5), res.z);
    this.velocity.set(this.vehVelX * 0.3, curSpeed > 14 ? 3.2 : 0, this.vehVelZ * 0.3);
    this.heading = v.heading;
    this.vehicle = null;
    this.vehVelX = 0;
    this.vehVelZ = 0;
    this.driftAmount = 0;
    this.turboActive = false;
    this.hero.root.rotation.set(0, this.heading, 0);
    this.hero.armL.rotation.z = 0;
    this.hero.armR.rotation.z = 0;
    this.setWeapon(this.weaponIdx);
    this.hero.root.visible = this.active;
    this.audio.playCarDoor();

    // Small bail-out scrape damage if jumping out at extreme speed (> 22 m/s)
    if (curSpeed > 22) {
      this.takeDamage(12);
      this.onToast?.('TUCK & ROLL BAILOUT!', 'info');
    }
  }

  triggerHornOrSiren() {
    if (!this.vehicle) return;
    if (this.vehicle.isPolice) {
      this.vehicle.sirenActive = !this.vehicle.sirenActive;
      this.audio.playHorn(true);
    } else {
      this.audio.playHorn(false);
    }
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
    this.onToast?.('VEHICLE RESET TO ROAD', 'info');
  }

  tryFireOrMelee() {
    if (!this.active || this.hp <= 0 || this.fireCooldown > 0) return;
    const w = this.getWeapon();

    // Drive-by shooting always uses sidearm or SMG!
    const effWeapon = this.vehicle && w.id === 'fists' ? WEAPONS[1] : w;
    this.fireCooldown = effWeapon.rate;

    if (effWeapon.id === 'fists') {
      this.meleeSwingTimer = 0.24;
      this.audio.playMelee();
      const fx = Math.sin(this.heading);
      const fz = Math.cos(this.heading);
      const hitX = this.position.x + fx * 1.4;
      const hitZ = this.position.z + fz * 1.4;
      this.onShot?.({
        type: 'melee',
        origin: new THREE.Vector3(this.position.x, this.position.y + 1.2, this.position.z),
        dir: new THREE.Vector3(fx, 0, fz),
        damage: effWeapon.damage,
        range: effWeapon.range,
        hitX, hitZ,
      });
      return;
    }

    // Gunfire! Shoot toward camera forward direction (with clean horizon aim)
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    dir.x += (Math.random() - 0.5) * effWeapon.spread;
    dir.y += (Math.random() - 0.5) * effWeapon.spread;
    dir.z += (Math.random() - 0.5) * effWeapon.spread;
    dir.normalize();

    if (!this.vehicle) {
      // Snap hero facing toward camera aim direction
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
    this.camShake = Math.max(this.camShake, effWeapon.id === 'smg' ? 0.08 : 0.14);
    this.audio.playGunshot(effWeapon.id);
    this.vfx.spawnTracer(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, 0xffe484, 150, 0.28);

    // Scatter nearby pedestrians immediately on gunshot!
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

  /** Apply damage to any vehicle (player's or AI/mission), triggering smoke/fire/explosion! */
  damageVehicle(v, dmg, attackerIsPlayer = false) {
    if (!v || v.destroyed || v.hidden) return false;
    v.hp = Math.max(0, v.hp - dmg);
    if (v.hp <= 0 && v.burnFuse <= 0) {
      v.burnFuse = v.playerControlled ? 1.8 : 0.25;
      if (v.playerControlled) {
        this.onToast?.('ENGINE CRITICAL — BAIL OUT [F]!', 'alert');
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
    this.vehicles.setVehicleColor(v, 0x262424);
    this.vfx.spawnExplosion(v.position.x, v.position.y, v.position.z);
    this.audio.playExplosion();
    this.camShake = Math.max(this.camShake, 0.95);

    // Splash impulse to nearby cars & pedestrians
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

    // If player is still inside or right next to blast
    if (this.vehicle === v) {
      this.exitVehicle();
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
    const wantSprint = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && inputLen > 0.1 && !this.aiming && this.stamina > 2;
    if (wantSprint) this.stamina = Math.max(0, this.stamina - 24 * step);
    else this.stamina = Math.min(100, this.stamina + 18 * step);

    const targetSpd = inputLen > 0.05 ? (wantSprint ? 9.8 : this.aiming ? 3.8 : 5.4) : 0;
    const targetVx = inputLen > 0.05 ? (moveX / inputLen) * targetSpd : 0;
    const targetVz = inputLen > 0.05 ? (moveZ / inputLen) * targetSpd : 0;

    const accelRate = this.onGround ? 14.0 : 5.0;
    this.velocity.x += (targetVx - this.velocity.x) * Math.min(1, step * accelRate);
    this.velocity.z += (targetVz - this.velocity.z) * Math.min(1, step * accelRate);

    const candX = this.position.x + this.velocity.x * step;
    const candZ = this.position.z + this.velocity.z * step;

    // Prevent stepping off quays into deep bay water (keep cleanly on land/beach/bridges/pier!)
    if (this.worldPhysics.isSolidGround(candX, candZ, 0.35)) {
      const res = this.worldPhysics.resolveCircle(candX, candZ, 0.52);
      this.position.x = res.x;
      this.position.z = res.z;
    } else {
      // Slide parallel to shore if walking diagonally into water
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

    // Soft push-out from parked/stopped vehicles so Marco doesn't clip through cars
    const nearCars = this.vehicles.queryNearbyVehicles(this.position.x, this.position.z, 6.0, []);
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
        // Push out along shortest axis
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
        // Knock damage if hit by fast moving car!
        if (v.speed > 7.5) {
          this.takeDamage(Math.min(28, v.speed * 1.4));
          this.velocity.x += Math.sin(v.heading) * 6.5;
          this.velocity.z += Math.cos(v.heading) * 6.5;
        }
      }
    }

    // Vertical gravity & clean ground following
    const rampHit = this.vfx.sampleStuntRamp(this.position.x, this.position.z);
    const surf = this.worldPhysics.getPlayableSurface(this.position.x, this.position.z);
    const groundY = rampHit.onRamp ? Math.max(surf.y, rampHit.y) : Math.max(surf.y, 0.35);

    if (this.keys.has('Space') && this.onGround) {
      this.velocity.y = 7.4;
      this.onGround = false;
    }

    if (!this.onGround) {
      this.velocity.y -= 20.5 * step;
      this.position.y += this.velocity.y * step;
      if (this.position.y <= groundY) {
        this.position.y = groundY;
        this.velocity.y = 0;
        this.onGround = true;
      }
    } else {
      this.position.y += (groundY - this.position.y) * Math.min(1, step * 18);
    }

    // Rotate hero smoothly
    const horizSpd = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.aiming || this.muzzleFlashTimer > 0) {
      let dh = this.camYaw - this.heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      this.heading += dh * Math.min(1, step * 16);
    } else if (horizSpd > 0.4) {
      const targetH = Math.atan2(this.velocity.x, this.velocity.z);
      let dh = targetH - this.heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      this.heading += dh * Math.min(1, step * 12);
    }

    // Animate Marco Vega's articulated limbs!
    const h = this.hero;
    h.root.visible = this.active;
    h.root.position.copy(this.position);
    h.root.rotation.y = this.heading;

    const strideLen = wantSprint ? 0.95 : 0.68;
    if (horizSpd > 0.25 && this.onGround) {
      this.gaitPhase += (horizSpd / strideLen) * Math.PI * step;
    }
    const blend = clamp(horizSpd / 2.2, 0, 1);
    const swing = this.onGround ? Math.sin(this.gaitPhase) * (wantSprint ? 0.78 : 0.52) * blend : 0.35;
    h.legL.rotation.x = swing;
    h.legR.rotation.x = -swing;
    h.torso.position.y = 1.12 + (this.onGround ? Math.abs(Math.sin(this.gaitPhase)) * 0.055 * blend : 0.04);
    h.torso.rotation.x = wantSprint ? 0.14 : 0.03 * blend;

    const isArmed = this.getWeapon().id !== 'fists';
    if (this.meleeSwingTimer > 0) {
      this.meleeSwingTimer -= step;
      h.armR.rotation.x = -1.65;
      h.armL.rotation.x = -0.5;
    } else if (isArmed && (this.aiming || this.muzzleFlashTimer > 0 || this.mouseButtons.left)) {
      h.armR.rotation.x = -1.48;
      h.armL.rotation.x = -0.85;
    } else {
      h.armL.rotation.x = -swing * 0.85;
      h.armR.rotation.x = isArmed ? -0.35 : swing * 0.85;
    }
    h.flashMesh.visible = this.muzzleFlashTimer > 0;

    // Detect nearby enterable vehicle for HUD prompt
    this.nearbyVehicle = this.findEnterableVehicle(5.4);
    this.nearbyGarage = null;
    this.driftAmount = 0;
    this.turboActive = false;
  }

  _updateDriving(step, extraObstacles = null) {
    const v = this.vehicle;
    if (!v) return;
    const spec = this.getVehicleHandling(v);

    const accelIn = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0);
    const brakeIn = (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const steerIn = (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) - (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0);
    const handbrake = this.keys.has('Space');
    const wantTurbo = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && accelIn > 0 && this.turbo > 4;

    if (wantTurbo) {
      this.turbo = Math.max(0, this.turbo - 36 * step);
      this.turboActive = true;
    } else {
      this.turbo = Math.min(100, this.turbo + 9.5 * step);
      this.turboActive = false;
    }

    const fwdX = Math.sin(v.heading);
    const fwdZ = Math.cos(v.heading);
    const rightX = -fwdZ;
    const rightZ = fwdX;

    // Decompose velocity into forward & lateral local components
    let vFwd = this.vehVelX * fwdX + this.vehVelZ * fwdZ;
    let vLat = this.vehVelX * rightX + this.vehVelZ * rightZ;

    const topSpd = spec.topSpeed * (this.turboActive ? 1.24 : 1.0);
    const effAccel = spec.accel * (this.turboActive ? 1.55 : 1.0);

    // Longitudinal acceleration, braking & reverse
    let brakingVisual = 0;
    if (!v.airborne) {
      if (accelIn > 0) {
        if (vFwd < -1.0) {
          vFwd += spec.brake * step;
          brakingVisual = 1;
        } else {
          vFwd += effAccel * (1 - clamp(vFwd / topSpd, 0, 0.92) * 0.65) * step;
        }
      } else if (brakeIn > 0) {
        brakingVisual = 1;
        if (vFwd > 1.2) {
          vFwd = Math.max(0, vFwd - spec.brake * step);
        } else {
          vFwd = Math.max(-13.5, vFwd - spec.accel * 0.68 * step);
        }
      } else {
        // Natural rolling resistance
        vFwd *= Math.exp(-0.95 * step);
        if (Math.abs(vFwd) < 0.08) vFwd = 0;
      }

      if (handbrake) {
        brakingVisual = 1;
        vFwd *= Math.exp(-1.8 * step);
      }

      // Smooth speed-sensitive steering + handbrake oversteer drift!
      const absSpd = Math.abs(vFwd);
      const steerFactor = clamp(absSpd / 5.0, 0, 1) * (1 - clamp(absSpd / (topSpd * 1.35), 0, 0.42));
      const reverseSign = vFwd < -0.5 ? -1 : 1;
      const targetSteer = steerIn * steerFactor * reverseSign;
      this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, step * 11.5);

      const driftTurnBoost = handbrake ? 1.38 : 1.0;
      const targetYawRate = this.steerAngle * spec.turnRate * driftTurnBoost;
      this.vehYawRate += (targetYawRate - this.vehYawRate) * Math.min(1, step * 9.5);
      v.heading += this.vehYawRate * step;

      // Lateral tire grip (low grip on handbrake creates silky sweeping Riviera drifts!)
      const lateralGrip = handbrake ? spec.driftGrip : spec.grip;
      vLat *= Math.exp(-lateralGrip * step);
      if (handbrake && absSpd > 8 && Math.abs(steerIn) > 0.1) {
        // Kick tail out slightly for juicy arcade counter-steer drift feel!
        vLat += -steerIn * 5.2 * step;
      }
    }

    // Reconstruct world velocity
    const nFwdX = Math.sin(v.heading);
    const nFwdZ = Math.cos(v.heading);
    const nRightX = -nFwdZ;
    const nRightZ = nFwdX;
    this.vehVelX = nFwdX * vFwd + nRightX * vLat;
    this.vehVelZ = nFwdZ * vFwd + nRightZ * vLat;

    // Compute drift intensity for skid marks, smoke, tire screech & bonus cash!
    const slipSpeed = Math.abs(vLat);
    this.driftAmount = !v.airborne && Math.abs(vFwd) > 7 ? clamp((slipSpeed - 2.4) / 7.5 + (handbrake && Math.abs(steerIn) > 0.1 ? 0.35 : 0), 0, 1) : 0;

    if (this.driftAmount > 0.24) {
      this.driftHoldSec += step;
      this.turbo = Math.min(100, this.turbo + 14 * this.driftAmount * step);
      this.skidTimer += step;
      if (this.skidTimer >= 0.032) {
        this.skidTimer = 0;
        const rearX = v.position.x - nFwdX * (v.halfLength * 0.65);
        const rearZ = v.position.z - nFwdZ * (v.halfLength * 0.65);
        this.vfx.addSkidMark(rearX + nRightX * (v.halfWidth * 0.72), v.position.y, rearZ + nRightZ * (v.halfWidth * 0.72), v.heading);
        this.vfx.addSkidMark(rearX - nRightX * (v.halfWidth * 0.72), v.position.y, rearZ - nRightZ * (v.halfWidth * 0.72), v.heading);
        if (Math.random() < 0.7) {
          this.vfx.spawnSmoke(rearX, v.position.y + 0.14, rearZ, false, 1);
        }
      }
    } else {
      if (this.driftHoldSec > 1.1) {
        const bonus = Math.min(250, Math.round(this.driftHoldSec * 45));
        this.addCash(bonus, 'DRIFT BONUS');
        this.onToast?.(`DRIFT! +$${bonus}`, 'bonus');
      }
      this.driftHoldSec = 0;
    }

    // Turbo exhaust flame/spark puffs!
    if (this.turboActive && Math.random() < 0.65) {
      const exX = v.position.x - nFwdX * (v.halfLength + 0.2);
      const exZ = v.position.z - nFwdZ * (v.halfLength + 0.2);
      this.vfx.spawnParticle(exX, v.position.y + 0.42, exZ, -nFwdX * 4, 0.4, -nFwdZ * 4, {
        life: 0.18, size0: 0.24, size1: 0.08, color: 0x3ef0ff,
      });
    }

    // Advance vehicle position & resolve building/bridge/barricade collisions
    const candX = v.position.x + this.vehVelX * step;
    const candZ = v.position.z + this.vehVelZ * step;
    const colR = Math.max(v.halfWidth + 0.25, v.halfLength * 0.62);
    const res = this.worldPhysics.resolveCircle(candX, candZ, colR, { keepOnBridgeRails: true, extraObstacles });

    if (res.hit) {
      const vn = this.vehVelX * res.nx + this.vehVelZ * res.nz;
      if (vn < 0) {
        const impactSpd = -vn;
        // Clean elastic bounce + friction slide (zero stuck-in-walls!)
        this.vehVelX -= res.nx * vn * 1.28;
        this.vehVelZ -= res.nz * vn * 1.28;
        this.vehVelX *= 0.82;
        this.vehVelZ *= 0.82;
        if (impactSpd > 6.5) {
          const sev = clamp((impactSpd - 5) / 22, 0.15, 1.0);
          this.audio.playCrash(sev);
          this.camShake = Math.max(this.camShake, sev * 0.55);
          this.vfx.spawnSparks(res.x - res.nx * colR, v.position.y + 0.6, res.z - res.nz * colR, Math.round(6 + sev * 10));
          this.damageVehicle(v, sev * 18);
          if (impactSpd > 16) this.takeDamage(sev * 10);
        }
      }
    }

    // Check water hazard (if vehicle drives off a seawall into deep bay!)
    const surf = this.worldPhysics.getPlayableSurface(res.x, res.z);
    if (!surf.onBridge && !surf.onPier && surf.y < 0.05 && !v.airborne) {
      // Auto-eject Marco cleanly back to nearest solid quay & ditch drowned car!
      const safe = this.worldPhysics.findNearestSafePoint(res.x, res.z);
      this.onToast?.('CAR LOST IN THE BAY!', 'alert');
      this.audio.playCrash(0.6);
      this.exitVehicle();
      v.position.set(res.x, -4, res.z);
      v.hidden = true;
      this.position.set(safe.x, safe.y + 0.2, safe.z);
      return;
    }

    v.position.x = res.x;
    v.position.z = res.z;

    // Ground following + Stunt Jump Ramp physics (strictly clamped vertical velocity — NEVER rockets into sky!)
    const rampHit = this.vfx.sampleStuntRamp(v.position.x, v.position.z);
    const groundY = rampHit.onRamp ? Math.max(surf.y, rampHit.y) : Math.max(surf.y, 0.2);

    if (rampHit.onRamp && !v.airborne && vFwd > 14 && rampHit.u > 0.72) {
      // Launch cleanly off stunt ramp lip!
      const launchVy = clamp(vFwd * 0.34, 4.5, 11.5);
      v.velY = launchVy;
      v.airborne = true;
      this.airStartPos = { x: v.position.x, z: v.position.z };
      this.airRampName = rampHit.ramp.name;
      this.audio.playPickup(false);
    }

    if (v.airborne) {
      v.velY -= 19.5 * step;
      v.position.y += v.velY * step;
      if (v.position.y <= groundY + 0.04) {
        v.position.y = groundY + 0.02;
        v.velY = 0;
        v.airborne = false;
        this.camShake = Math.max(this.camShake, 0.35);
        this.vfx.spawnSmoke(v.position.x, v.position.y + 0.2, v.position.z, false, 4);
        if (this.airStartPos) {
          const jumpDist = Math.round(Math.hypot(v.position.x - this.airStartPos.x, v.position.z - this.airStartPos.z));
          if (jumpDist >= 14) {
            if (jumpDist > this.longestJumpM) this.longestJumpM = jumpDist;
            const reward = Math.min(750, jumpDist * 12);
            this.addCash(reward, 'STUNT JUMP');
            this.onToast?.(`STUNT JUMP! ${jumpDist}m (${this.airRampName}) +$${reward}`, 'bonus');
            this.audio.playPickup(true);
            this.turbo = 100;
          }
          this.airStartPos = null;
        }
      }
    } else {
      v.position.y += (groundY + 0.02 - v.position.y) * Math.min(1, step * 20);
    }

    // Vehicle-to-Vehicle collisions & High-Speed Near-Miss detection!
    const nearCars = this.vehicles.queryNearbyVehicles(v.position.x, v.position.z, 10.5, []);
    const curSpd = Math.hypot(this.vehVelX, this.vehVelZ);
    this.nearMissCooldown = Math.max(0, this.nearMissCooldown - step);

    for (let i = 0; i < nearCars.length; i++) {
      const o = nearCars[i];
      if (o === v || o.hidden) continue;
      const dx = v.position.x - o.position.x;
      const dz = v.position.z - o.position.z;
      const dist = Math.hypot(dx, dz);
      const minD = (v.halfWidth + o.halfWidth) * 0.92 + 0.65;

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

          // Knock AI / mission / police car convincingly sideways!
          const knockMag = clamp(impulse * oShare * 1.15, 2.5, 22);
          o.knockVx = -nx * knockMag;
          o.knockVz = -nz * knockMag;
          o.knockTimer = o.policePursuit ? 0.45 : 1.5;

          const hitSpd = -relN;
          if (hitSpd > 5.0) {
            const sev = clamp((hitSpd - 4) / 22, 0.2, 1.0);
            this.audio.playCrash(sev);
            this.camShake = Math.max(this.camShake, sev * 0.5);
            this.vfx.spawnSparks(o.position.x + nx * o.halfWidth, v.position.y + 0.7, o.position.z + nz * o.halfWidth, Math.round(7 + sev * 10));
            this.damageVehicle(v, sev * 14 * pShare);
            this.damageVehicle(o, sev * 32 * (spec.mass / 1.2), true);

            if (o.isPolice && hitSpd > 6.5) {
              this.onCrime?.('ram_police', v.position.x, v.position.z, 2);
            } else if (hitSpd > 11.5 && o.role !== 'mission') {
              this.onCrime?.('reckless_crash', v.position.x, v.position.z, 1);
            }
          }
        }
      } else if (curSpd > 22 && dist < minD + 1.8 && this.nearMissCooldown <= 0 && !o.isParked) {
        this.nearMissCooldown = 1.6;
        this.turbo = Math.min(100, this.turbo + 18);
        this.addCash(40, 'NEAR MISS');
        this.onToast?.('NEAR MISS! +$40', 'bonus');
      }
    }

    // Pedestrian safety & reckless hit-and-run reactions!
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
        this.onCrime?.('hit_pedestrian', v.position.x, v.position.z, 1);
      } else if (d < 9.5 && curSpd > 12) {
        p.fleeFrom(v.position.x, v.position.z, 3.6);
      }
    }

    // Pay & Spray Garage auto-service detection!
    this.nearbyGarage = null;
    for (let i = 0; i < this.vfx.garages.length; i++) {
      const g = this.vfx.garages[i];
      if (Math.hypot(v.position.x - g.x, v.position.z - g.z) < g.radius) {
        this.nearbyGarage = g;
        if (curSpd < 10 && (v.hp < v.maxHp || this.onGarageEnter)) {
          this.onGarageEnter?.(g, v);
        }
        break;
      }
    }

    // Visual vehicle pitch (road slope + accel squat / brake dive) & corner body roll
    const aheadSurf = this.worldPhysics.getPlayableSurface(v.position.x + nFwdX * 2.5, v.position.z + nFwdZ * 2.5);
    const slopePitch = v.airborne
      ? clamp(-v.velY * 0.032, -0.32, 0.28)
      : -Math.atan2(aheadSurf.y - surf.y, 2.5);
    const accelPitch = (brakingVisual * 0.045) - (accelIn * 0.025) - (this.turboActive ? 0.035 : 0);
    v.pitch += (clamp(slopePitch + accelPitch, -0.35, 0.35) - v.pitch) * Math.min(1, step * 10);
    const targetRoll = clamp(-this.vehYawRate * clamp(vFwd / 18, -1, 1) * 0.042, -0.095, 0.095);
    v.roll += (targetRoll - v.roll) * Math.min(1, step * 9);

    v.speed = Math.hypot(this.vehVelX, this.vehVelZ);
    const kmh = Math.round(v.speed * 3.6);
    if (kmh > this.topSpeedKmh) this.topSpeedKmh = kmh;
    v.velocity.set(this.vehVelX, v.velY, this.vehVelZ);
    v.braking += (brakingVisual - v.braking) * Math.min(1, step * 12);

    // Sync player world position to vehicle + show Marco seated snugly inside open-top convertibles!
    this.position.copy(v.position);
    this.heading = v.heading;
    this.nearbyVehicle = null;

    const isOpenTop = v.type === 'conv' || v.missionTag === 'hyper';
    this.hero.root.visible = this.active && isOpenTop;
    if (isOpenTop) {
      const seatOffX = Math.cos(v.heading) * 0.32 - Math.sin(v.heading) * 0.34;
      const seatOffZ = -Math.sin(v.heading) * 0.32 - Math.cos(v.heading) * 0.34;
      this.hero.root.position.set(v.position.x + seatOffX, v.position.y - 0.22, v.position.z + seatOffZ);
      this.hero.root.rotation.set(v.pitch, v.heading, v.roll);
      this.hero.legL.rotation.x = -1.38;
      this.hero.legR.rotation.x = -1.38;
      this.hero.armL.rotation.set(-0.95, 0, -0.22);
      this.hero.armR.rotation.set(-0.95, 0, 0.22);
      this.hero.torso.position.y = 1.04;
      this.hero.torso.rotation.x = -0.06;
      this.hero.weaponGrp.visible = false;
    }
  }

  /** Respray & repair the player's current vehicle at a Pay & Spray garage! */
  repairAndRespray(v) {
    if (!v) return;
    v.hp = v.maxHp;
    v.burnFuse = 0;
    v.destroyed = false;
    const newCol = RESPRAY_COLORS[Math.floor(Math.random() * RESPRAY_COLORS.length)];
    if (!v.isPolice) this.vehicles.setVehicleColor(v, newCol);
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

    // Auto-follow car heading gently while driving when player isn't actively orbiting mouse
    if (this.manualCamTimer > 0) this.manualCamTimer -= step;
    if (this.vehicle && this.manualCamTimer <= 0 && this.vehicle.speed > 2.5) {
      let dy = this.vehicle.heading - this.camYaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      this.camYaw += dy * Math.min(1, step * 4.4);
    }

    const zoomScales = [0.78, 1.0, 1.28];
    const zMul = zoomScales[this.camZoomPreset];

    let dist, heightOff, shoulderOff, targetY;
    if (this.vehicle) {
      const spdFrac = clamp(this.vehicle.speed / 38, 0, 1);
      dist = (8.8 + spdFrac * 2.4) * zMul;
      heightOff = (3.3 + spdFrac * 0.55) * zMul;
      shoulderOff = 0;
      targetY = this.position.y + 1.55;
    } else if (this.aiming) {
      dist = 3.1;
      heightOff = 1.92;
      shoulderOff = 0.68;
      targetY = this.position.y + 1.52;
    } else {
      dist = 5.8 * zMul;
      heightOff = 2.45 * zMul;
      shoulderOff = 0.42;
      targetY = this.position.y + 1.48;
    }

    const fwdX = Math.sin(this.camYaw);
    const fwdZ = Math.cos(this.camYaw);
    const rightX = -fwdZ;
    const rightZ = fwdX;

    const focusX = this.position.x + rightX * shoulderOff;
    const focusZ = this.position.z + rightZ * shoulderOff;
    const horizDist = dist * Math.cos(this.camPitch);
    const vertDist = heightOff + dist * Math.sin(this.camPitch) * 0.72;

    const idealX = focusX - fwdX * horizDist;
    const idealY = this.position.y + vertDist;
    const idealZ = focusZ - fwdZ * horizDist;

    // Wall & terrain clip protection so camera NEVER enters buildings or goes underground!
    const clipped = this.worldPhysics.clipCameraRay(focusX, targetY, focusZ, idealX, idealY, idealZ, 0.75);

    const smooth = 1 - Math.exp(-(this.vehicle ? 11.5 : 14.0) * step);
    this.camCurrentPos.x += (clipped.x - this.camCurrentPos.x) * smooth;
    this.camCurrentPos.y += (clipped.y - this.camCurrentPos.y) * smooth;
    this.camCurrentPos.z += (clipped.z - this.camCurrentPos.z) * smooth;

    const lookAhead = this.aiming ? 18 : this.vehicle ? 9 : 4;
    const tgtX = focusX + fwdX * lookAhead;
    const tgtY = targetY - Math.sin(this.camPitch) * (this.aiming ? 8 : 1.5);
    const tgtZ = focusZ + fwdZ * lookAhead;
    this.camCurrentTarget.x += (tgtX - this.camCurrentTarget.x) * Math.min(1, step * 16);
    this.camCurrentTarget.y += (tgtY - this.camCurrentTarget.y) * Math.min(1, step * 16);
    this.camCurrentTarget.z += (tgtZ - this.camCurrentTarget.z) * Math.min(1, step * 16);

    // Impact / gunfire / turbo camera shake
    let shakeX = 0, shakeY = 0;
    if (this.camShake > 0.005) {
      shakeX = (Math.random() - 0.5) * this.camShake * 0.55;
      shakeY = (Math.random() - 0.5) * this.camShake * 0.45;
      this.camShake *= Math.exp(-8.5 * step);
    }

    this.camera.position.set(this.camCurrentPos.x + shakeX, this.camCurrentPos.y + shakeY, this.camCurrentPos.z);
    this.camera.lookAt(this.camCurrentTarget);

    // Dynamic FOV punch for sprinting, driving fast, turbo & tactical aiming!
    let targetFov = 54;
    if (this.aiming && !this.vehicle) targetFov = 41;
    else if (this.vehicle) {
      targetFov = 55 + clamp(this.vehicle.speed / 42, 0, 1) * 14 + (this.turboActive ? 7 : 0);
    } else if ((this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && Math.hypot(this.velocity.x, this.velocity.z) > 6) {
      targetFov = 59;
    }
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = lerp(this.camera.fov, targetFov, Math.min(1, step * 8.5));
      this.camera.updateProjectionMatrix();
    }
  }

  update(dt, { extraObstacles = null } = {}) {
    const step = Math.min(dt, 0.05);
    if (this.fireCooldown > 0) this.fireCooldown -= step;
    if (this.muzzleFlashTimer > 0) this.muzzleFlashTimer -= step;
    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - step * 2.2);

    this._updateDamagedVehiclesVFX(step);

    if (!this.active) return;

    // Continuous auto-fire for SMG when holding Left Mouse
    if (this.mouseButtons.left && this.fireCooldown <= 0) {
      const w = this.getWeapon();
      if (w.auto || this.vehicle) this.tryFireOrMelee();
    }

    if (this.vehicle) {
      this._updateDriving(step, extraObstacles);
    } else {
      this._updateOnFoot(step);
    }

    this._updateCamera(step);
  }
}
