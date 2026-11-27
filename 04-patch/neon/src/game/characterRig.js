/**
 * Solmara Real Skeletal Character Rig Animator for Quaternius CC0 SkinnedMesh Characters.
 *
 * Drives the actual 49-bone humanoid Skeleton (Hips, Abdomen, Torso, Chest, Neck, Head,
 * ShoulderL/R, UpperArmL/R, LowerArmL/R, HandL/R, UpperLegL/R, LowerLegL/R, FootL/R)
 * in clean character-root coordinates regardless of Blender bind-pose bone roll!
 *
 * Supported states:
 *   - 'idle'      : relaxed breathing, natural arms-down stance, subtle weight shift & head scan
 *   - 'walk'      : stride-matched leg swing, knee bend, ankle follow, pelvis twist, arm swing
 *   - 'run'       : athletic forward lean, high knee drive, pumping bent elbows
 *   - 'flee'      : panicked fast sprint with raised flailing arms
 *   - 'jump'      : airborne knee tuck & athletic arms
 *   - 'aim'       : tactical two-handed or one-handed weapon stance with recoil
 *   - 'punch'     : explosive right-hook melee swing
 *   - 'sit'       : seated driving posture with knees bent & hands gripping steering wheel
 *   - 'enter_car' : stepping up, reaching for door handle, ducking head into cabin
 *   - 'exit_car'  : stepping out of cabin and straightening up onto the asphalt
 *   - 'knocked'   : knocked flat recovery
 *   - 'chat'      : expressive conversational gesturing
 */

import * as THREE from 'three';

const _qParentInv = new THREE.Quaternion();
const _qDelta = new THREE.Quaternion();
const _qTmp = new THREE.Quaternion();
const _eTmp = new THREE.Euler(0, 0, 0, 'XYZ');

const TRACKED_BONES = [
  'Hips', 'Abdomen', 'Torso', 'Chest', 'Neck', 'Head',
  'ShoulderL', 'UpperArmL', 'LowerArmL', 'HandL',
  'ShoulderR', 'UpperArmR', 'LowerArmR', 'HandR',
  'UpperLegL', 'LowerLegL', 'FootL',
  'UpperLegR', 'LowerLegR', 'FootR',
];

export class CharacterRigAnimator {
  constructor(wrapperRoot) {
    this.root = wrapperRoot;
    this.bones = {};
    this.restLocal = {};
    this.restParentWorldInv = {};
    this.restParentWorld = {};
    this.hipsRestPos = new THREE.Vector3();

    wrapperRoot.updateMatrixWorld(true);
    const rootWorldInv = new THREE.Quaternion();
    wrapperRoot.getWorldQuaternion(rootWorldInv).invert();

    const boneSet = new Set(TRACKED_BONES);
    wrapperRoot.traverse((obj) => {
      if (obj.isBone && boneSet.has(obj.name)) {
        this.bones[obj.name] = obj;
        this.restLocal[obj.name] = obj.quaternion.clone();
        const pq = new THREE.Quaternion();
        if (obj.parent) obj.parent.getWorldQuaternion(pq);
        // Convert parent world quaternion into wrapperRoot local space!
        pq.premultiply(rootWorldInv);
        this.restParentWorld[obj.name] = pq.clone();
        this.restParentWorldInv[obj.name] = pq.clone().invert();
        if (obj.name === 'Hips') {
          this.hipsRestPos.copy(obj.position);
        }
      }
    });

    // Reusable per-bone target Euler angles in character space (+X right/left pitch, +Y yaw, +Z roll)
    this.curAngles = {};
    for (const name of TRACKED_BONES) {
      this.curAngles[name] = { x: 0, y: 0, z: 0 };
    }
    this.hipsDrop = 0;
  }

  /** Attach a 3D weapon group directly to the right hand bone! */
  attachToRightHand(obj) {
    const hand = this.bones.HandR;
    if (!hand) return false;
    hand.add(obj);
    return true;
  }

  /** Apply character-space Euler (rx, ry, rz) on top of bone's bind-pose quaternion */
  _setBoneCharEuler(name, rx, ry, rz, blend = 1.0) {
    const bone = this.bones[name];
    if (!bone) return;
    const cur = this.curAngles[name];
    cur.x += (rx - cur.x) * blend;
    cur.y += (ry - cur.y) * blend;
    cur.z += (rz - cur.z) * blend;

    _eTmp.set(cur.x, cur.y, cur.z, 'XYZ');
    _qDelta.setFromEuler(_eTmp);

    // qLocal = qParentRestInv * qDeltaWorld * qParentRest * qLocalRest
    _qTmp.copy(this.restParentWorldInv[name])
      .multiply(_qDelta)
      .multiply(this.restParentWorld[name])
      .multiply(this.restLocal[name]);
    bone.quaternion.copy(_qTmp);
  }

  /**
   * Update skeletal pose cleanly!
   * @param {Object} p
   * @param {string} p.state   - 'idle'|'walk'|'run'|'flee'|'jump'|'aim'|'punch'|'sit'|'enter_car'|'exit_car'|'knocked'|'chat'
   * @param {number} p.phase   - gait phase (radians)
   * @param {number} p.time    - elapsed seconds
   * @param {number} p.speed   - movement speed (m/s)
   * @param {number} p.armed   - 0 (fists) | 1 (pistol) | 2 (smg)
   * @param {number} p.recoil  - 0..1 weapon firing kick
   * @param {number} p.steer   - -1..1 steering wheel angle when seated
   * @param {number} p.transT  - 0..1 progress for enter_car / exit_car / punch
   * @param {number} p.dt      - delta time (seconds) for smooth pose crossfade
   */
  applyPose({
    state = 'idle',
    phase = 0,
    time = 0,
    speed = 0,
    armed = 0,
    recoil = 0,
    steer = 0,
    transT = 0,
    dt = 0.016,
  } = {}) {
    const blend = dt <= 0 ? 1.0 : Math.min(1.0, dt * 16.0);

    // Base T-pose -> Natural Arms-Down posture in character space (+Z forward, +X character's left, +Y up):
    // In T-pose: UpperArmL points along +X -> rotate around +Z by -1.28 rad drops it to the side!
    //            UpperArmR points along -X -> rotate around +Z by +1.28 rad drops it to the side!
    let hipsY = 0, hipsRotX = 0, hipsRotY = 0, hipsRotZ = 0;
    let torsoX = 0.04, torsoY = 0, torsoZ = 0;
    let headX = 0, headY = 0;

    let armLX = 0.04, armLY = 0, armLZ = -1.34;
    let foreLX = 0, foreLY = -0.18, foreLZ = 0;
    let armRX = 0.04, armRY = 0, armRZ = 1.34;
    let foreRX = 0, foreRY = 0.18, foreRZ = 0;

    let legLX = 0, legLZ = 0.04, kneeLX = 0.04, footLX = 0;
    let legRX = 0, legRZ = -0.04, kneeRX = 0.04, footRX = 0;

    if (state === 'idle') {
      const breath = Math.sin(time * 2.1);
      torsoX = 0.03 + breath * 0.018;
      armLZ = -1.36 - breath * 0.02;
      armRZ = 1.36 + breath * 0.02;
      foreLY = -0.20;
      foreRY = armed ? 0.55 : 0.20;
      armRX = armed ? -0.22 : 0.04;
      headY = Math.sin(time * 0.75) * 0.14;
      hipsRotZ = Math.sin(time * 0.9) * 0.025;
    } else if (state === 'chat') {
      const g1 = Math.sin(time * 2.4);
      const g2 = Math.cos(time * 1.9);
      torsoX = 0.04;
      headY = g1 * 0.18;
      headX = g2 * 0.06;
      armLZ = -1.24; armLX = -0.35 + g1 * 0.22; foreLY = -0.82 + g2 * 0.2;
      armRZ = 1.24;  armRX = -0.28 - g2 * 0.22; foreRY = 0.72 - g1 * 0.2;
    } else if (state === 'walk' || state === 'run' || state === 'flee') {
      const isRun = state === 'run' || state === 'flee';
      const isFlee = state === 'flee';
      const s = Math.sin(phase);
      const c = Math.cos(phase);
      const legAmp = isRun ? 0.85 : 0.52;
      const armAmp = isRun ? 0.92 : 0.45;

      hipsY = Math.abs(s) * (isRun ? 0.00055 : 0.00028);
      hipsRotY = -s * (isRun ? 0.16 : 0.09);
      torsoY = s * (isRun ? 0.20 : 0.11);
      torsoX = isRun ? 0.22 : 0.07;

      legLX = -s * legAmp;
      legRX = s * legAmp;

      kneeLX = Math.max(0.05, (c > 0 ? c : 0) * (isRun ? 1.28 : 0.68) + (s < 0 ? -s * 0.22 : 0.06));
      kneeRX = Math.max(0.05, (c < 0 ? -c : 0) * (isRun ? 1.28 : 0.68) + (s > 0 ? s * 0.22 : 0.06));
      footLX = -kneeLX * 0.35;
      footRX = -kneeRX * 0.35;

      if (isFlee) {
        armLZ = -0.55 + s * 0.22;
        armRZ = 0.55 - s * 0.22;
        armLX = -1.42 + s * 0.42;
        armRX = -1.42 - s * 0.42;
        foreLY = -0.85;
        foreRY = 0.85;
      } else {
        armLX = s * armAmp;
        armRX = armed && !isRun ? -0.45 + s * 0.14 : -s * armAmp;
        armLZ = -1.32;
        armRZ = 1.32;
        foreLY = isRun ? -1.12 - Math.max(0, -s) * 0.32 : -0.24 - Math.max(0, -s) * 0.32;
        foreRY = armed && !isRun ? 0.68 : (isRun ? 1.12 + Math.max(0, s) * 0.32 : 0.24 + Math.max(0, s) * 0.32);
      }
    } else if (state === 'jump') {
      torsoX = 0.16;
      legLX = -0.58; kneeLX = 0.92;
      legRX = -0.22; kneeRX = 0.55;
      armLZ = -0.88; armLX = -0.55; foreLY = -0.65;
      armRZ = 0.88;  armRX = -0.45; foreRY = 0.65;
    } else if (state === 'aim') {
      const s = speed > 0.4 ? Math.sin(phase) : 0;
      hipsRotY = -0.26;
      torsoY = 0.26;
      torsoX = 0.08;
      headY = 0.04;
      legLX = -s * 0.36 - 0.12; kneeLX = 0.24 + Math.max(0, s) * 0.3;
      legRX = s * 0.36 + 0.14;  kneeRX = 0.22 + Math.max(0, -s) * 0.3;
      // Right arm aimed straight ahead (+Z) with recoil kick
      armRZ = 1.46;
      armRX = -1.46 - recoil * 0.28;
      armRY = 0.16;
      foreRY = 0.18 + recoil * 0.12;
      // Left support arm reaching across to steady weapon!
      armLZ = -1.22;
      armLX = -1.20 - recoil * 0.14;
      armLY = -0.42;
      foreLY = -0.62;
    } else if (state === 'punch') {
      const swing = Math.sin(Math.min(1, transT) * Math.PI);
      hipsRotY = -0.35 + swing * 0.85;
      torsoY = -0.25 + swing * 0.72;
      torsoX = 0.12 + swing * 0.14;
      armRZ = 1.32 - swing * 0.25;
      armRX = -0.55 - swing * 1.12;
      foreRY = 1.15 - swing * 0.92;
      armLZ = -1.18;
      armLX = -0.75;
      foreLY = -1.15;
    } else if (state === 'sit') {
      hipsY = -0.0028;
      torsoX = -0.08;
      legLX = -1.42; kneeLX = 1.32; footLX = 0.18;
      legRX = -1.42; kneeRX = 1.32; footRX = 0.18;
      armLZ = -1.24; armLX = -0.96 + steer * 0.16; armLY = -0.22; foreLY = -0.48;
      armRZ = 1.24;  armRX = -0.96 - steer * 0.16; armRY = 0.22;  foreRY = 0.48;
      headY = -steer * 0.25;
    } else if (state === 'enter_car') {
      const t = Math.max(0, Math.min(1, transT));
      if (t < 0.4) {
        const u = t / 0.4;
        torsoX = 0.18 * u;
        armLZ = -1.24; armLX = -0.95 * u; foreLY = -0.45 * u;
        armRZ = 1.28;  armRX = -0.35 * u; foreRY = 0.35 * u;
        legLX = -0.48 * u; kneeLX = 0.72 * u;
      } else {
        const u = (t - 0.4) / 0.6;
        hipsY = -0.0028 * u;
        torsoX = 0.28 * (1 - u) - 0.08 * u;
        legLX = -0.48 - 0.94 * u; kneeLX = 0.72 + 0.60 * u;
        legRX = -1.42 * u;        kneeRX = 1.32 * u;
        armLZ = -1.24; armLX = -0.96; armLY = -0.22; foreLY = -0.48;
        armRZ = 1.24;  armRX = -0.96; armRY = 0.22;  foreRY = 0.48;
      }
    } else if (state === 'exit_car') {
      const t = Math.max(0, Math.min(1, transT));
      const inv = 1 - t;
      hipsY = -0.0028 * inv;
      torsoX = 0.22 * Math.sin(t * Math.PI);
      legLX = -1.42 * inv; kneeLX = 1.32 * inv;
      legRX = -1.25 * inv; kneeRX = 1.15 * inv;
      armLZ = -1.32; armLX = -0.82 * inv; foreLY = -0.42 * inv;
      armRZ = 1.32;  armRX = -0.82 * inv; foreRY = 0.42 * inv;
    } else if (state === 'knocked') {
      hipsY = -0.007;
      hipsRotX = -1.48;
      legLX = 0.15; kneeLX = 0.25;
      legRX = -0.1; kneeRX = 0.35;
      armLZ = -0.55; armLX = -0.3; foreLY = -0.4;
      armRZ = 0.55;  armRX = -0.2; foreRY = 0.4;
    }

    // Apply smoothed bone rotations
    if (this.bones.Hips) {
      this.hipsDrop += (hipsY - this.hipsDrop) * blend;
      this.bones.Hips.position.set(
        this.hipsRestPos.x,
        this.hipsRestPos.y + this.hipsDrop,
        this.hipsRestPos.z
      );
    }

    this._setBoneCharEuler('Hips', hipsRotX, hipsRotY, hipsRotZ, blend);
    this._setBoneCharEuler('Torso', torsoX * 0.55, torsoY * 0.5, torsoZ, blend);
    this._setBoneCharEuler('Chest', torsoX * 0.45, torsoY * 0.5, 0, blend);
    this._setBoneCharEuler('Head', headX, headY, 0, blend);

    this._setBoneCharEuler('UpperArmL', armLX, armLY, armLZ, blend);
    this._setBoneCharEuler('LowerArmL', foreLX, foreLY, foreLZ, blend);
    this._setBoneCharEuler('UpperArmR', armRX, armRY, armRZ, blend);
    this._setBoneCharEuler('LowerArmR', foreRX, foreRY, foreRZ, blend);

    this._setBoneCharEuler('UpperLegL', legLX, 0, legLZ, blend);
    this._setBoneCharEuler('LowerLegL', kneeLX, 0, 0, blend);
    this._setBoneCharEuler('FootL', footLX, 0, 0, blend);

    this._setBoneCharEuler('UpperLegR', legRX, 0, legRZ, blend);
    this._setBoneCharEuler('LowerLegR', kneeRX, 0, 0, blend);
    this._setBoneCharEuler('FootR', footRX, 0, 0, blend);
  }
}
