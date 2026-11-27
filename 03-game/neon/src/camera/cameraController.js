/**
 * Solmara Multi-Mode Camera Controller.
 * Modes:
 *   1. 'tour'   - Automatic cinematic Catmull-Rom spline flight over all districts & landmarks
 *   2. 'orbit'  - Interactive smooth Orbit / Pan / Zoom (triggered automatically on mouse drag/wheel!)
 *   3. 'fly'    - Smooth 6-DOF Free Flight (WASD + Q/E + Shift + Mouse drag look)
 *   4. 'street' - Grounded 1.75m Street-Level Explorer with surface following & building collision
 */

import * as THREE from 'three';
import { clamp } from '../city/config.js';

export class CameraController {
  constructor(camera, domElement, cityData) {
    this.camera = camera;
    this.domElement = domElement;
    this.cityData = cityData;

    this.mode = 'tour'; // Starts immediately on cinematic aerial tour
    this.viewpointIndex = 0;

    // Cinematic spline tour state
    const kf = cityData.tourKeyframes;
    this.tourPosCurve = new THREE.CatmullRomCurve3(
      kf.map((k) => new THREE.Vector3(...k.pos)),
      true,
      'centripetal'
    );
    this.tourTargetCurve = new THREE.CatmullRomCurve3(
      kf.map((k) => new THREE.Vector3(...k.target)),
      true,
      'centripetal'
    );
    this.tourProgress = 0.0;
    this.tourDurationSec = 92; // Leisurely panoramic 92-second loop

    // Orbit spherical state
    this.target = new THREE.Vector3(85, 28, -25);
    this.spherical = new THREE.Spherical(260, 1.15, -0.45);
    this.desiredSpherical = this.spherical.clone();
    this.desiredTarget = this.target.clone();

    // Free-fly & street Euler look state
    this.yaw = 0;
    this.pitch = -0.15;
    this.flySpeed = 68;
    this.streetVelY = 0;
    this.onGround = true;

    // Input state
    this.inputEnabled = true;
    this.keys = new Set();
    this.dragging = false;
    this.dragButton = 0;
    this.lastMouse = { x: 0, y: 0 };

    // Callback when mode changes (so HUD updates)
    this.onModeChange = null;

    this._bindEvents();
    // Initialize camera to starting tour frame immediately
    this._applyTour(0);
  }

  setInputEnabled(flag) {
    this.inputEnabled = Boolean(flag);
    if (!this.inputEnabled) {
      this.keys.clear();
      this.dragging = false;
    }
  }

  _bindEvents() {
    const el = this.domElement;

    el.addEventListener('contextmenu', (e) => e.preventDefault());

    el.addEventListener('pointerdown', (e) => {
      if (!this.inputEnabled) return;
      this.dragging = true;
      this.dragButton = e.button;
      this.lastMouse.x = e.clientX;
      this.lastMouse.y = e.clientY;
      el.setPointerCapture?.(e.pointerId);
      if (this.mode === 'tour') {
        this._enterOrbitFromCurrentPose();
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.inputEnabled || !this.dragging) return;
      const dx = e.clientX - this.lastMouse.x;
      const dy = e.clientY - this.lastMouse.y;
      this.lastMouse.x = e.clientX;
      this.lastMouse.y = e.clientY;

      if (this.mode === 'orbit') {
        if (this.dragButton === 2 || e.shiftKey) {
          // Right-drag or Shift+drag: Pan target parallel to ground
          const panScale = this.desiredSpherical.radius * 0.0014;
          const forward = new THREE.Vector3();
          this.camera.getWorldDirection(forward);
          forward.y = 0;
          forward.normalize();
          const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
          this.desiredTarget.addScaledVector(right, -dx * panScale);
          this.desiredTarget.addScaledVector(forward, dy * panScale);
          this.desiredTarget.x = clamp(this.desiredTarget.x, -460, 460);
          this.desiredTarget.z = clamp(this.desiredTarget.z, -400, 440);
        } else {
          // Left-drag: Orbit smoothly
          this.desiredSpherical.theta -= dx * 0.0055;
          this.desiredSpherical.phi = clamp(this.desiredSpherical.phi - dy * 0.0048, 0.14, Math.PI * 0.485);
        }
      } else if (this.mode === 'fly' || this.mode === 'street') {
        this.yaw -= dx * 0.0038;
        this.pitch = clamp(this.pitch - dy * 0.0034, -1.35, 1.35);
      }
    });

    window.addEventListener('pointerup', () => {
      this.dragging = false;
    });

    el.addEventListener(
      'wheel',
      (e) => {
        if (!this.inputEnabled) return;
        e.preventDefault();
        if (this.mode === 'tour') {
          this._enterOrbitFromCurrentPose();
        }
        if (this.mode === 'orbit') {
          const factor = 1 + Math.sign(e.deltaY) * 0.12;
          this.desiredSpherical.radius = clamp(this.desiredSpherical.radius * factor, 16, 680);
        } else if (this.mode === 'fly') {
          this.flySpeed = clamp(this.flySpeed * (1 - Math.sign(e.deltaY) * 0.14), 14, 240);
        }
      },
      { passive: false }
    );

    window.addEventListener('keydown', (e) => {
      if (!this.inputEnabled) return;
      const code = e.code;
      this.keys.add(code);

      if (code === 'Digit1') {
        this.setMode('tour');
      } else if (code === 'Digit2') {
        this.setMode('fly');
      } else if (code === 'Digit3') {
        this.setMode('street');
      } else if (code === 'KeyV' || code === 'BracketRight') {
        this.cycleViewpoint(1);
      } else if (code === 'BracketLeft') {
        this.cycleViewpoint(-1);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
  }

  _enterOrbitFromCurrentPose() {
    this.mode = 'orbit';
    const offset = this.camera.position.clone().sub(this.target);
    if (offset.length() < 12) offset.set(0, 60, 120);
    this.spherical.setFromVector3(offset);
    this.spherical.phi = clamp(this.spherical.phi, 0.14, Math.PI * 0.485);
    this.desiredSpherical.copy(this.spherical);
    this.desiredTarget.copy(this.target);
    this.onModeChange?.(this.mode);
  }

  _syncEulerFromCamera() {
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    this.yaw = Math.atan2(-dir.x, -dir.z);
    this.pitch = Math.asin(clamp(dir.y, -0.99, 0.99));
  }

  setMode(newMode) {
    this.mode = newMode;
    if (newMode === 'fly') {
      this._syncEulerFromCamera();
    } else if (newMode === 'street') {
      // Drop smoothly onto nearest walkable street/plaza if currently high up or over water
      let sx = clamp(this.camera.position.x, -370, 410);
      let sz = clamp(this.camera.position.z, -300, 385);
      const surf = this.cityData.getSurfaceAt(sx, sz);
      if (surf.y < 1.8) {
        // Default drop onto Avenida Aurelia facing Torre Solmara & Plaza del Sol!
        sx = 52;
        sz = 22;
        this.yaw = -1.35;
        this.pitch = 0.08;
      } else {
        this._syncEulerFromCamera();
        this.pitch = clamp(this.pitch, -0.3, 0.35);
      }
      const groundY = Math.max(this.cityData.getSurfaceAt(sx, sz).y, 2.6);
      this.camera.position.set(sx, groundY + 1.75, sz);
      this.streetVelY = 0;
    } else if (newMode === 'orbit') {
      this._enterOrbitFromCurrentPose();
      return;
    }
    this.onModeChange?.(this.mode);
  }

  cycleViewpoint(dir = 1) {
    const vps = this.cityData.viewpoints;
    this.viewpointIndex = (this.viewpointIndex + dir + vps.length) % vps.length;
    const vp = vps[this.viewpointIndex];
    this.setPose(vp.pos, vp.target, vp.mode);
  }

  /** Instant pose setter (used by viewpoint cycling and automated screenshot inspection) */
  setPose(posArr, targetArr, mode = 'orbit') {
    this.camera.position.set(posArr[0], posArr[1], posArr[2]);
    this.target.set(targetArr[0], targetArr[1], targetArr[2]);
    this.camera.lookAt(this.target);
    this.mode = mode;
    if (mode === 'orbit') {
      const offset = this.camera.position.clone().sub(this.target);
      this.spherical.setFromVector3(offset);
      this.desiredSpherical.copy(this.spherical);
      this.desiredTarget.copy(this.target);
    } else {
      this._syncEulerFromCamera();
    }
    this.onModeChange?.(this.mode);
  }

  _applyTour(t) {
    const pos = this.tourPosCurve.getPointAt(t % 1);
    const tgt = this.tourTargetCurve.getPointAt(t % 1);
    this.camera.position.copy(pos);
    this.target.copy(tgt);
    this.camera.lookAt(this.target);
  }

  /** Resolve horizontal movement against building AABBs for clean street-level exploration */
  _slideAgainstColliders(x, z, radius = 0.85) {
    let nx = x, nz = z;
    const cols = this.cityData.colliders;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (nx > c.minX - radius && nx < c.maxX + radius && nz > c.minZ - radius && nz < c.maxZ + radius) {
        const dLeft = Math.abs(nx - (c.minX - radius));
        const dRight = Math.abs(c.maxX + radius - nx);
        const dTop = Math.abs(nz - (c.minZ - radius));
        const dBot = Math.abs(c.maxZ + radius - nz);
        const m = Math.min(dLeft, dRight, dTop, dBot);
        if (m === dLeft) nx = c.minX - radius;
        else if (m === dRight) nx = c.maxX + radius;
        else if (m === dTop) nz = c.minZ - radius;
        else nz = c.maxZ + radius;
      }
    }
    return { x: nx, z: nz };
  }

  update(dt) {
    const step = Math.min(dt, 0.05);

    if (this.mode === 'tour') {
      this.tourProgress = (this.tourProgress + step / this.tourDurationSec) % 1;
      this._applyTour(this.tourProgress);
    } else if (this.mode === 'orbit') {
      // Allow WASD pan in orbit mode too for super intuitive exploration
      const panSpeed = this.desiredSpherical.radius * 0.55 * step;
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      forward.y = 0;
      if (forward.lengthSq() > 0.001) forward.normalize();
      const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) this.desiredTarget.addScaledVector(forward, panSpeed);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) this.desiredTarget.addScaledVector(forward, -panSpeed);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) this.desiredTarget.addScaledVector(right, panSpeed);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) this.desiredTarget.addScaledVector(right, -panSpeed);

      const damp = 1 - Math.exp(-8.5 * step);
      this.spherical.radius += (this.desiredSpherical.radius - this.spherical.radius) * damp;
      this.spherical.phi += (this.desiredSpherical.phi - this.spherical.phi) * damp;
      this.spherical.theta += (this.desiredSpherical.theta - this.spherical.theta) * damp;
      this.target.lerp(this.desiredTarget, damp);

      const offset = new THREE.Vector3().setFromSpherical(this.spherical);
      this.camera.position.copy(this.target).add(offset);
      const minGround = Math.max(this.cityData.getSurfaceAt(this.camera.position.x, this.camera.position.z).y, 0.8) + 2.2;
      if (this.camera.position.y < minGround) this.camera.position.y = minGround;
      this.camera.lookAt(this.target);
    } else if (this.mode === 'fly') {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
      this.camera.quaternion.copy(q);

      const spd = this.flySpeed * (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 2.4 : 1.0) * step;
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);

      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) this.camera.position.addScaledVector(fwd, spd);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) this.camera.position.addScaledVector(fwd, -spd);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) this.camera.position.addScaledVector(right, spd);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) this.camera.position.addScaledVector(right, -spd);
      if (this.keys.has('KeyE') || this.keys.has('Space')) this.camera.position.y += spd * 0.75;
      if (this.keys.has('KeyQ') || this.keys.has('ControlLeft') || this.keys.has('KeyC')) this.camera.position.y -= spd * 0.75;

      const minY = Math.max(this.cityData.getSurfaceAt(this.camera.position.x, this.camera.position.z).y, 0.5) + 1.8;
      this.camera.position.y = clamp(this.camera.position.y, minY, 440);
      this.camera.position.x = clamp(this.camera.position.x, -760, 760);
      this.camera.position.z = clamp(this.camera.position.z, -760, 760);

      // Update shadow focus target ahead of fly camera
      this.target.copy(this.camera.position).addScaledVector(fwd, 90);
    } else if (this.mode === 'street') {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
      this.camera.quaternion.copy(q);

      const spd = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 16.5 : 7.8) * step;
      const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

      let moveX = 0, moveZ = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) { moveX += fwd.x; moveZ += fwd.z; }
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) { moveX -= fwd.x; moveZ -= fwd.z; }
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) { moveX += right.x; moveZ += right.z; }
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) { moveX -= right.x; moveZ -= right.z; }

      const mLen = Math.hypot(moveX, moveZ);
      if (mLen > 0.001) {
        const candX = clamp(this.camera.position.x + (moveX / mLen) * spd, -430, 445);
        const candZ = clamp(this.camera.position.z + (moveZ / mLen) * spd, -355, 420);
        // Prevent walking into deep open water
        const candSurf = this.cityData.getSurfaceAt(candX, candZ);
        if (candSurf.y > 0.35 || candSurf.onBridge) {
          const resolved = this._slideAgainstColliders(candX, candZ, 0.9);
          this.camera.position.x = resolved.x;
          this.camera.position.z = resolved.z;
        }
      }

      const surf = this.cityData.getSurfaceAt(this.camera.position.x, this.camera.position.z);
      const targetEyeY = Math.max(surf.y, 0.5) + 1.75;

      if (this.keys.has('Space') && this.onGround) {
        this.streetVelY = 6.2;
        this.onGround = false;
      }
      if (!this.onGround) {
        this.streetVelY -= 17.5 * step;
        this.camera.position.y += this.streetVelY * step;
        if (this.camera.position.y <= targetEyeY) {
          this.camera.position.y = targetEyeY;
          this.streetVelY = 0;
          this.onGround = true;
        }
      } else {
        this.camera.position.y += (targetEyeY - this.camera.position.y) * Math.min(1, step * 14);
      }

      this.target.copy(this.camera.position).addScaledVector(fwd, 50);
    }
  }
}
