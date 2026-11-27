/**
 * Solmara: Sun & Sirens — Real-Time Launch Trailer Director (Stage 6 · Director's Cut).
 *
 * Plays a deterministic, 66-second (33 bars @ 120 BPM) studio-grade in-engine launch trailer
 * with zero player input, directed cinema cameras (telephoto, ultra-low asphalt tracking,
 * helicopter swoops, crane rises, Dutch angles, slow-motion time-dilation), synchronized
 * procedural score & foley, localized EN/RU title cards, bespoke Art-Deco sunburst logo lockup,
 * and spotless state restoration back to the Title Screen!
 */

import * as THREE from 'three';
import { clamp, lerp, smoothstep, createRNG } from '../city/config.js';
import { getBridgeDeckY } from '../city/terrain.js';
import { t, onLangChange } from '../i18n/i18n.js';
import { TrailerAudio } from './trailerAudio.js';

export const TRAILER_DURATION = 66.0;

const _vPos = new THREE.Vector3();
const _vTgt = new THREE.Vector3();

function easeInOutCubic(u) {
  const x = clamp(u, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutQuart(u) {
  const x = clamp(u, 0, 1);
  return 1 - Math.pow(1 - x, 4);
}

function easeOutExpo(u) {
  const x = clamp(u, 0, 1);
  return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

function lerpVec3Arr(a, b, u, out) {
  out.set(
    a[0] + (b[0] - a[0]) * u,
    a[1] + (b[1] - a[1]) * u,
    a[2] + (b[2] - a[2]) * u
  );
  return out;
}

export class TrailerDirector {
  constructor(game) {
    this.game = game;
    this.scene = game.scene;
    this.camera = game.camera;
    this.lighting = game.lighting;
    this.dayNight = game.dayNight;
    this.vehicles = game.vehicles;
    this.pedestrians = game.pedestrians;
    this.livingWorld = game.livingWorld;
    this.player = game.player;
    this.police = game.police;
    this.missions = game.missions;
    this.vfx = game.vfx;
    this.worldPhysics = game.worldPhysics;

    this.audio = new TrailerAudio();

    this.active = false;
    this.time = 0;
    this.timeScale = 1.0;
    this.speedFxFactor = 0.0;
    this.impactFlash = 0.0;
    this.focusPoint = new THREE.Vector3(85, 16, 20);
    this.shakeAmp = 0;

    this.cast = {};
    this.castSet = new Set();
    this.suppressedAmbient = new Set();
    this.snapshot = null;
    this.firedCues = new Set();
    this.skidAccum = 0;
    this.flameAccum = 0;
    this.rng = createRNG(7772026);

    this.mouseIdleTimer = 0;
    this._onMouseMove = null;
    this.onFinished = null;

    this._buildDOM();
    onLangChange(() => this._refreshLocalizedStatic());
  }

  _buildDOM() {
    const el = document.createElement('div');
    el.id = 'trailer-overlay';
    el.className = 'hidden';
    el.innerHTML = `
      <div class="tr-letterbox tr-lb-top" id="tr-lb-top"></div>
      <div class="tr-letterbox tr-lb-bot" id="tr-lb-bot"></div>
      <div class="tr-vignette" id="tr-vignette"></div>
      <div class="tr-flash" id="tr-flash"></div>
      <div class="tr-matte" id="tr-matte"></div>

      <!-- Editorial Title Card Layer -->
      <div class="tr-card-wrap" id="tr-card-wrap">
        <div class="tr-card-kicker" id="tr-card-kicker"></div>
        <div class="tr-card-line1" id="tr-card-line1"></div>
        <div class="tr-card-rule" id="tr-card-rule"></div>
        <div class="tr-card-line2" id="tr-card-line2"></div>
      </div>

      <!-- Grand Finale Logo Lockup (56.0s – 66.0s) -->
      <div class="tr-logo-wrap" id="tr-logo-wrap">
        <div class="tr-logo-crest" aria-hidden="true">
          <svg viewBox="0 0 220 96" width="220" height="96" fill="none" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="trGoldGrad" x1="0" y1="0" x2="220" y2="96" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#ffe799"/>
                <stop offset="50%" stop-color="#f5b83d"/>
                <stop offset="100%" stop-color="#e86838"/>
              </linearGradient>
              <linearGradient id="trSirenGrad" x1="20" y1="68" x2="200" y2="68" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#ff3e3a"/>
                <stop offset="50%" stop-color="#ffd66b"/>
                <stop offset="100%" stop-color="#35e5dc"/>
              </linearGradient>
            </defs>
            <g stroke="url(#trGoldGrad)" stroke-width="2.2" stroke-linecap="round" opacity="0.95">
              <line x1="110" y1="6"  x2="110" y2="26"/>
              <line x1="110" y1="62" x2="110" y2="30" stroke-width="1.2" opacity="0.5"/>
              <line x1="80"  y1="14" x2="90"  y2="31"/>
              <line x1="140" y1="14" x2="130" y2="31"/>
              <line x1="56"  y1="30" x2="75"  y2="42"/>
              <line x1="164" y1="30" x2="145" y2="42"/>
              <line x1="40"  y1="52" x2="66"  y2="56"/>
              <line x1="180" y1="52" x2="154" y2="56"/>
            </g>
            <path d="M 74 64 A 36 36 0 0 1 146 64" stroke="url(#trGoldGrad)" stroke-width="3" fill="none"/>
            <path d="M 86 64 A 24 24 0 0 1 134 64" stroke="#fff3cf" stroke-width="1.6" fill="none" opacity="0.82"/>
            <circle cx="110" cy="54" r="9.5" fill="url(#trGoldGrad)"/>
            <line x1="18" y1="68" x2="202" y2="68" stroke="url(#trSirenGrad)" stroke-width="2.6" stroke-linecap="round"/>
            <path d="M 52 79 Q 72 72 92 79 T 132 79 T 168 79" stroke="#5aece4" stroke-width="2.1" stroke-linecap="round" fill="none" opacity="0.88"/>
            <path d="M 72 88 Q 91 82 110 88 T 148 88" stroke="#ffd98a" stroke-width="1.5" stroke-linecap="round" fill="none" opacity="0.65"/>
          </svg>
        </div>
        <div class="tr-logo-title" id="tr-logo-title"></div>
        <div class="tr-logo-sub-row">
          <span class="tr-logo-wing"></span>
          <span class="tr-logo-sub" id="tr-logo-sub"></span>
          <span class="tr-logo-wing"></span>
        </div>
        <div class="tr-logo-tagline" id="tr-logo-tagline"></div>
      </div>

      <div class="tr-fade" id="tr-fade"></div>
      <button id="tr-exit-btn" class="tr-exit-btn tr-exit-hidden" type="button"></button>
    `;
    document.body.appendChild(el);

    this.dom = {
      root: el,
      lbTop: el.querySelector('#tr-lb-top'),
      lbBot: el.querySelector('#tr-lb-bot'),
      flash: el.querySelector('#tr-flash'),
      matte: el.querySelector('#tr-matte'),
      fade: el.querySelector('#tr-fade'),
      cardWrap: el.querySelector('#tr-card-wrap'),
      cardKicker: el.querySelector('#tr-card-kicker'),
      cardLine1: el.querySelector('#tr-card-line1'),
      cardRule: el.querySelector('#tr-card-rule'),
      cardLine2: el.querySelector('#tr-card-line2'),
      logoWrap: el.querySelector('#tr-logo-wrap'),
      logoTitle: el.querySelector('#tr-logo-title'),
      logoSub: el.querySelector('#tr-logo-sub'),
      logoTagline: el.querySelector('#tr-logo-tagline'),
      exitBtn: el.querySelector('#tr-exit-btn'),
    };

    this.dom.exitBtn.addEventListener('click', () => this.stop(true));
    this._refreshLocalizedStatic();
  }

  _refreshLocalizedStatic() {
    this.dom.logoTitle.textContent = t('trailer.logo.title');
    this.dom.logoSub.textContent = t('trailer.logo.sub');
    this.dom.logoTagline.textContent = t('trailer.logo.tagline');
    this.dom.exitBtn.textContent = t('trailer.exit');
  }

  // ---- Clean World Snapshot & Restoration ----

  _captureSnapshot() {
    const vehiclesState = this.vehicles.vehicles.map((v) => ({
      v,
      hidden: v.hidden,
      destroyed: v.destroyed,
      isParked: v.isParked,
      aiControlled: v.aiControlled,
      playerControlled: v.playerControlled,
      policePursuit: v.policePursuit,
      sirenActive: v.sirenActive,
      occupied: v.occupied,
      color: v.color,
      hp: v.hp,
      burnFuse: v.burnFuse,
      position: v.position.clone(),
      heading: v.heading,
      pitch: v.pitch,
      roll: v.roll,
      speed: v.speed,
      braking: v.braking,
      knockTimer: v.knockTimer,
      velY: v.velY,
      airborne: v.airborne,
    }));

    return {
      hour: this.dayNight.hour,
      dayPaused: this.dayNight.paused,
      cameraFov: this.camera.fov,
      shadowRange: this.lighting.sunLight.shadow.camera.right,
      vehiclesState,
      heroVisible: this.player.hero.root.visible,
      heroPos: this.player.hero.root.position.clone(),
      heroRotY: this.player.hero.root.rotation.y,
      weaponIdx: this.player.weaponIdx,
    };
  }

  _restoreSnapshot() {
    if (!this.snapshot) return;
    const s = this.snapshot;

    this.suppressedAmbient.clear();
    for (const st of s.vehiclesState) {
      const v = st.v;
      v.hidden = st.hidden;
      v.destroyed = st.destroyed;
      v.isParked = st.isParked;
      v.aiControlled = st.aiControlled;
      v.playerControlled = st.playerControlled;
      v.policePursuit = st.policePursuit;
      v.sirenActive = st.sirenActive;
      v.occupied = st.occupied;
      v.hp = st.hp;
      v.burnFuse = st.burnFuse;
      v.position.copy(st.position);
      v.heading = st.heading;
      v.pitch = st.pitch;
      v.roll = st.roll;
      v.speed = st.speed;
      v.braking = st.braking;
      v.knockTimer = st.knockTimer;
      v.velY = st.velY;
      v.airborne = st.airborne;
      this.vehicles.setVehicleColor(v, st.color);
    }

    this.vfx.clearPortableRamps();
    this.vfx.setBeacons([]);
    this.vfx.setTargetChevrons([]);
    this.vfx.setHeliGroundSpot(false);
    for (const p of this.vfx.particles) p.active = false;
    for (const sp of this.vfx.sparks) sp.active = false;
    for (const d of this.vfx.debris) d.active = false;
    for (const tr of this.vfx.tracers) tr.active = false;
    this.vfx.shockMesh.visible = false;

    for (const b of this.police.barricades) b.active = false;
    this.police._syncBarricades();
    for (const o of this.police.officers) o.active = false;
    this.police._syncOfficers(0.016);
    this.police.sirenLightRed.intensity = 0;
    this.police.sirenLightBlue.intensity = 0;

    for (const en of this.missions.enemies) en.active = false;
    this.missions._syncEnemies(0.016);
    for (const pk of this.missions.pickups) {
      pk.active = false;
      pk.mesh.visible = false;
    }

    if (this.livingWorld?.heli) {
      this.livingWorld.heli.overrideActive = false;
      this.livingWorld.heli.overrideSpotStrength = 0;
    }

    this.player.headlightSpot.intensity = 0;
    this.player.brakeGlowLight.intensity = 0;
    this.player.hero.flashMesh.visible = false;
    this.player.hero.root.position.copy(s.heroPos);
    this.player.hero.root.rotation.set(0, s.heroRotY, 0);
    this.player.hero.root.visible = s.heroVisible;
    this.player.setWeapon(s.weaponIdx);
    if (this.pedestrians?.group) this.pedestrians.group.visible = true;

    this.camera.fov = s.cameraFov || 52;
    this.camera.rotation.z = 0;
    this.camera.updateProjectionMatrix();
    this.lighting.setShadowRange(s.shadowRange || 270);
    this.dayNight.setHour(s.hour, s.dayPaused);

    const ds = this.dayNight.getState();
    this.vehicles._syncInstances(ds.cityLightFactor);
    this.snapshot = null;
  }

  _prepareCast() {
    const getSandbox = (key, slot = 0) => this.vehicles.sandboxPool[key]?.[slot] || null;
    const cops = this.vehicles.policeCars.filter((c) => c.role === 'police').slice(0, 5);

    this.cast = {
      spider:     getSandbox('conv', 0) || this.vehicles.starterCar,
      v12:        getSandbox('hyper', 0) || this.vehicles.missionVehicles?.hyper,
      firetruck:  getSandbox('firetruck', 0),
      truck:      getSandbox('truck', 0),
      taxi:       getSandbox('taxi', 0),
      signalVan:  this.vehicles.missionVehicles?.van1 || getSandbox('truck', 1),
      courier:    this.vehicles.missionVehicles?.courier || getSandbox('sedan', 0),
      cops: [
        getSandbox('police', 0),
        getSandbox('police', 1),
        cops[0],
        cops[1],
        cops[2],
      ].filter(Boolean),
    };

    if (this.vehicles.starterCar && this.vehicles.starterCar !== this.cast.spider) {
      this.vehicles.starterCar.hidden = true;
    }

    const allCast = [
      this.cast.spider,
      this.cast.v12,
      this.cast.firetruck,
      this.cast.truck,
      this.cast.taxi,
      this.cast.signalVan,
      this.cast.courier,
      ...this.cast.cops,
    ].filter(Boolean);
    this.castSet = new Set(allCast);

    for (const v of allCast) {
      v.aiControlled = false;
      v.playerControlled = false;
      v.policePursuit = false;
      v.sirenActive = false;
      v.isParked = false;
      v.destroyed = false;
      v.hp = v.maxHp;
      v.burnFuse = 0;
      v.knockTimer = 0;
      v.hidden = true;
      v.position.set(0, -500, 0);
      v.pitch = 0;
      v.roll = 0;
      v.braking = 0;
      v.speed = 0;
    }

    if (this.cast.spider) this.vehicles.setVehicleColor(this.cast.spider, 0xd91e26);
    if (this.cast.v12) this.vehicles.setVehicleColor(this.cast.v12, 0x00e5d8);
    if (this.cast.truck) this.vehicles.setVehicleColor(this.cast.truck, 0xe68422);
    if (this.cast.signalVan) this.vehicles.setVehicleColor(this.cast.signalVan, 0x24313f);
  }

  // ---- Lifecycle ----

  start() {
    if (this.active) this.stop(false);
    this.snapshot = this._captureSnapshot();
    this._prepareCast();

    this.active = true;
    this.time = 0;
    this.timeScale = 1.0;
    this.speedFxFactor = 0.0;
    this.impactFlash = 0.0;
    this.shakeAmp = 0;
    this.firedCues.clear();
    this.suppressedAmbient.clear();
    this.skidAccum = 0;
    this.flameAccum = 0;
    this.rng = createRNG(7772026);

    this.vfx.setBeacons([]);
    this.vfx.setTargetChevrons([]);
    this.vfx.clearPortableRamps();

    this._refreshLocalizedStatic();
    this.dom.root.classList.remove('hidden');
    this.dom.exitBtn.classList.add('tr-exit-hidden');
    this.mouseIdleTimer = 0;

    this._onMouseMove = () => {
      if (!this.active) return;
      this.mouseIdleTimer = 2.2;
      this.dom.exitBtn.classList.remove('tr-exit-hidden');
    };
    window.addEventListener('mousemove', this._onMouseMove, { passive: true });

    this.audio.start();
    this.update(0.0001);
  }

  stop(notifyCallback = true) {
    if (!this.active) return;
    this.active = false;
    this.timeScale = 1.0;
    this.speedFxFactor = 0.0;
    this.impactFlash = 0.0;

    if (this._onMouseMove) {
      window.removeEventListener('mousemove', this._onMouseMove);
      this._onMouseMove = null;
    }

    this.audio.stop();
    this.dom.root.classList.add('hidden');
    this._restoreSnapshot();

    if (notifyCallback && this.onFinished) {
      this.onFinished();
    }
  }

  /** Jump cleanly to any timestamp (seconds) for deterministic inspection or seeking */
  seek(seconds) {
    if (!this.active) this.start();
    const target = clamp(seconds, 0, TRAILER_DURATION - 0.01);
    this.time = target;
    this.firedCues.clear();
    this.shakeAmp = 0;
    this.impactFlash = 0;
    this.vfx.clearPortableRamps();
    for (const p of this.vfx.particles) p.active = false;
    for (const s of this.vfx.sparks) s.active = false;
    for (const d of this.vfx.debris) d.active = false;
    for (const tr of this.vfx.tracers) tr.active = false;
    this.vfx.shockMesh.visible = false;

    const preStart = Math.max(0, target - 0.24);
    const steps = 8;
    const subDt = (target - preStart) / steps;
    for (let i = 1; i <= steps; i++) {
      this.time = preStart + subDt * i;
      this._evaluateScene(this.time, Math.max(0.016, subDt), true);
      const stepDs = this.dayNight.getState();
      this.vfx.update(Math.max(0.016, subDt * this.timeScale));
      this.livingWorld.update(Math.max(0.016, subDt * this.timeScale), stepDs);
    }
    this.time = target;
    this._updateOverlay(this.time);
    const ds = this.dayNight.getState();
    this.vehicles._syncInstances(ds.cityLightFactor);
    this.lighting.updateShadowFocus(this.focusPoint);
    this.lighting.updateLocalStreetLights(this.camera.position, this.dayNight.lampAnchors, ds.cityLightFactor);
    return ds;
  }

  // ---- Deterministic Helpers for Cast Actors ----

  _restoreSuppressedAmbient() {
    for (const v of this.suppressedAmbient) {
      if (!this.castSet.has(v)) v.hidden = false;
    }
    this.suppressedAmbient.clear();
  }

  /** Cleanly hide any ambient AI or parked vehicle inside the active stunt stage so nothing photobombs! */
  _suppressTrafficNear(cx, cz, radius = 42) {
    const r2 = radius * radius;
    for (let i = 0; i < this.vehicles.vehicles.length; i++) {
      const v = this.vehicles.vehicles[i];
      if (v.hidden || this.castSet.has(v)) continue;
      if (v.role === 'sandbox' || v.role === 'mission' || v.role === 'starter') continue;
      const dx = v.position.x - cx;
      const dz = v.position.z - cz;
      if (dx * dx + dz * dz < r2) {
        v.hidden = true;
        this.suppressedAmbient.add(v);
      }
    }
  }

  _suppressTrafficBox(minX, maxX, minZ, maxZ) {
    for (let i = 0; i < this.vehicles.vehicles.length; i++) {
      const v = this.vehicles.vehicles[i];
      if (v.hidden || this.castSet.has(v)) continue;
      if (v.role === 'sandbox' || v.role === 'mission' || v.role === 'starter') continue;
      if (v.position.x >= minX && v.position.x <= maxX && v.position.z >= minZ && v.position.z <= maxZ) {
        v.hidden = true;
        this.suppressedAmbient.add(v);
      }
    }
  }

  _hideAllCast() {
    this._restoreSuppressedAmbient();
    if (this.pedestrians?.group) this.pedestrians.group.visible = true;
    for (const v of this.castSet) {
      v.hidden = true;
      v.policePursuit = false;
      v.sirenActive = false;
      v.playerControlled = false;
      v.braking = 0;
      v.position.set(0, -500, 0);
    }
    this.player.hero.root.visible = false;
    this.player.hero.flashMesh.visible = false;
    this.player.headlightSpot.intensity = 0;
    this.player.brakeGlowLight.intensity = 0;
    this.police.sirenLightRed.intensity = 0;
    this.police.sirenLightBlue.intensity = 0;
    this.vfx.setHeliGroundSpot(false);
    if (this.livingWorld?.heli) {
      this.livingWorld.heli.overrideActive = false;
      this.livingWorld.heli.overrideSpotStrength = 0;
    }
    for (const b of this.police.barricades) b.active = false;
    for (const o of this.police.officers) o.active = false;
    for (const en of this.missions.enemies) en.active = false;
    for (const pk of this.missions.pickups) {
      pk.active = false;
      pk.mesh.visible = false;
    }
  }

  _placeCar(v, x, z, heading, opts = {}) {
    if (!v) return;
    const y = opts.y !== undefined ? opts.y : (this.worldPhysics.getPlayableSurface(x, z).y + 0.03);
    v.hidden = false;
    v.destroyed = Boolean(opts.destroyed);
    v.isParked = Boolean(opts.parked);
    v.playerControlled = Boolean(opts.heroLights);
    v.policePursuit = Boolean(opts.pursuit);
    v.sirenActive = Boolean(opts.siren);
    v.position.set(x, y, z);
    v.heading = heading;
    v.pitch = opts.pitch || 0;
    v.roll = opts.roll || 0;
    v.speed = opts.speed || 0;
    v.braking = opts.braking || 0;
    if (opts.color !== undefined) this.vehicles.setVehicleColor(v, opts.color);
  }

  _attachHeroLights(v, nightFactor) {
    if (!v || v.hidden || nightFactor < 0.05) {
      this.player.headlightSpot.intensity = 0;
      this.player.brakeGlowLight.intensity = 0;
      return;
    }
    const nFwdX = Math.sin(v.heading);
    const nFwdZ = Math.cos(v.heading);
    this.player.headlightSpot.position.set(
      v.position.x + nFwdX * (v.halfLength * 0.9),
      v.position.y + 0.88,
      v.position.z + nFwdZ * (v.halfLength * 0.9)
    );
    this.player.headlightTarget.position.set(
      v.position.x + nFwdX * 30.0,
      v.position.y + 0.08,
      v.position.z + nFwdZ * 30.0
    );
    this.player.headlightSpot.intensity = nightFactor * 34.0;

    this.player.brakeGlowLight.position.set(
      v.position.x - nFwdX * (v.halfLength + 0.5),
      v.position.y + 0.68,
      v.position.z - nFwdZ * (v.halfLength + 0.5)
    );
    this.player.brakeGlowLight.intensity = nightFactor * (2.6 + v.braking * 6.0);
  }

  _pulseSirenWash(x, y, z, strength = 1.0) {
    const flash = Math.sin(this.time * 22.0) > 0;
    this.police.sirenLightRed.position.set(x - 1.5, y + 2.8, z);
    this.police.sirenLightBlue.position.set(x + 1.5, y + 2.8, z);
    this.police.sirenLightRed.intensity = (flash ? 42 : 8) * strength;
    this.police.sirenLightBlue.intensity = (flash ? 8 : 44) * strength;
  }

  _emitDriftEffects(v, dt, intensity = 1.0) {
    if (!v || v.hidden) return;
    this.skidAccum += dt;
    if (this.skidAccum < 0.014) return;
    this.skidAccum = 0;
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    const rx = -fz, rz = fx;
    const rearX = v.position.x - fx * (v.halfLength * 0.65);
    const rearZ = v.position.z - fz * (v.halfLength * 0.65);
    const lx = rearX + rx * (v.halfWidth * 0.72), lz = rearZ + rz * (v.halfWidth * 0.72);
    const rrx = rearX - rx * (v.halfWidth * 0.72), rrz = rearZ - rz * (v.halfWidth * 0.72);
    this.vfx.addSkidMark(lx, v.position.y, lz, v.heading);
    this.vfx.addSkidMark(rrx, v.position.y, rrz, v.heading);
    if (intensity > 0.25) {
      this.vfx.spawnSmoke(lx, v.position.y + 0.16, lz, false, 2);
      this.vfx.spawnSmoke(rrx, v.position.y + 0.16, rrz, false, 2);
      if (intensity > 0.75 && this.rng() < 0.35) {
        this.vfx.spawnSparks(rearX, v.position.y + 0.14, rearZ, 2, 0xffd068);
      }
    }
  }

  _emitNitroFlames(v, dt, rich = false) {
    if (!v || v.hidden) return;
    this.flameAccum += dt;
    if (this.flameAccum < (rich ? 0.015 : 0.022)) return;
    this.flameAccum = 0;
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    const rx = -fz, rz = fx;
    const exX = v.position.x - fx * (v.halfLength + 0.22);
    const exZ = v.position.z - fz * (v.halfLength + 0.22);
    for (const s of [-0.42, 0.42]) {
      this.vfx.spawnParticle(
        exX + rx * s, v.position.y + 0.38, exZ + rz * s,
        -fx * (rich ? 11.0 : 7.5), 0.22, -fz * (rich ? 11.0 : 7.5),
        { life: rich ? 0.24 : 0.17, size0: rich ? 0.36 : 0.28, size1: 0.06, color: this.rng() < 0.58 ? 0x3ef0ff : 0xffaa38 }
      );
    }
  }

  _fireCueOnce(id, fn) {
    if (this.firedCues.has(id)) return;
    this.firedCues.add(id);
    fn();
  }

  _setCamera(pos, target, fov = 50, roll = 0) {
    // Hard terrain/quay clearance clamp so no shot EVER dips underneath the 2.6m concrete slab!
    const surf = this.worldPhysics.getPlayableSurface(pos.x, pos.z);
    const minY = surf.y > 0.5 ? surf.y + 0.85 : 1.5;
    this.camera.position.set(pos.x, Math.max(pos.y, minY), pos.z);
    this.focusPoint.copy(target);

    if (this.shakeAmp > 0.004) {
      const sx = Math.sin(this.time * 67.3) * this.shakeAmp * 0.48;
      const sy = Math.cos(this.time * 83.1) * this.shakeAmp * 0.36;
      this.camera.position.x += sx;
      this.camera.position.y = Math.max(minY, this.camera.position.y + sy);
    }

    this.camera.lookAt(target);
    if (Math.abs(roll) > 0.0005) {
      this.camera.rotateZ(roll);
    }
    if (Math.abs(this.camera.fov - fov) > 0.02) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  // ---- Per-Frame Update ----

  update(rawDt) {
    if (!this.active) return { simDt: rawDt, dayState: this.dayNight.getState() };

    const dt = Math.min(rawDt, 0.05);
    this.time += dt;

    if (this.mouseIdleTimer > 0) {
      this.mouseIdleTimer -= dt;
      if (this.mouseIdleTimer <= 0) {
        this.dom.exitBtn.classList.add('tr-exit-hidden');
      }
    }

    if (this.time >= TRAILER_DURATION) {
      this.stop(true);
      return { simDt: 0, dayState: this.dayNight.getState(), finished: true };
    }

    this.shakeAmp = Math.max(0, this.shakeAmp * Math.exp(-6.5 * dt));
    this.impactFlash = Math.max(0, this.impactFlash * Math.exp(-8.0 * dt));

    const continuousAudio = this._evaluateScene(this.time, dt, false);
    this._updateOverlay(this.time);
    this.audio.update(this.time, dt, continuousAudio);

    const dayState = this.dayNight.getState();
    this.lighting.updateShadowFocus(this.focusPoint);
    this.lighting.updateLocalStreetLights(this.camera.position, this.dayNight.lampAnchors, dayState.cityLightFactor);

    return {
      simDt: dt * this.timeScale,
      dayState,
      finished: false,
    };
  }

  // ---- Master 16-Shot Choreography (Director's Cut) ----

  _evaluateScene(T, dt, isSeek) {
    this._hideAllCast();
    this.timeScale = 1.0;
    this.speedFxFactor = 0.0;

    const cAudio = { engine: 0, enginePitch: 1.0, turbo: false, drift: 0, siren: 0, sirenDoppler: 1.0, rotor: 0, surf: 0 };
    const { spider, v12, firetruck, truck, taxi, signalVan, cops } = this.cast;

    // -------------------------------------------------------------------------
    // SHOT 1 (0.0s – 4.0s): GOLDEN HARBOR REVEAL
    // -------------------------------------------------------------------------
    if (T < 4.0) {
      const u = easeInOutCubic(T / 4.0);
      this.dayNight.setHour(lerp(17.45, 17.75, u), true);
      this.lighting.setShadowRange(260);
      lerpVec3Arr([-148, 22, 315], [-82, 72, 290], u, _vPos);
      lerpVec3Arr([95, 22, 15], [105, 32, -12], u, _vTgt);
      this._setCamera(_vPos, _vTgt, lerp(48, 52, u), 0);
      cAudio.surf = 0.9;
    }

    // -------------------------------------------------------------------------
    // SHOT 2 (4.0s – 8.0s): THE LIVING CITY — CANALE VERDE AT BRIGHT NOON
    // Clean gliding canal sweep above the water framing cafés, arched bridges & boats!
    // -------------------------------------------------------------------------
    else if (T < 8.0) {
      const eu = easeInOutCubic((T - 4.0) / 4.0);
      this.dayNight.setHour(12.6, true);
      this.lighting.setShadowRange(175);
      lerpVec3Arr([-72.5, 7.6, 92], [-76.5, 10.2, 36], eu, _vPos);
      lerpVec3Arr([-82.0, 5.4, -10], [-82.0, 7.2, -75], eu, _vTgt);
      this._setCamera(_vPos, _vTgt, 48, 0);
      cAudio.surf = 0.35;
    }

    // -------------------------------------------------------------------------
    // SHOT 3 (8.0s – 12.0s): MARCO VEGA & RIVIERA SPIDER GT (AVENIDA AURELIA)
    // Crisp above-asphalt hero telephoto dolly — Marco strides to red Spider & revs off!
    // -------------------------------------------------------------------------
    else if (T < 12.0) {
      const localT = T - 8.0;
      const u = localT / 4.0;
      this.dayNight.setHour(17.25, true);
      this.lighting.setShadowRange(95);

      const carBaseX = 59.5, carZ = 24.0;
      const gY = this.worldPhysics.getPlayableSurface(carBaseX, carZ).y;
      this._suppressTrafficNear(62, 22, 48);

      let carX = carBaseX;
      let braking = 0;
      if (localT >= 2.65) {
        braking = localT < 3.15 ? 1.0 : 0.0;
        if (localT >= 3.10) {
          const rollU = (localT - 3.10) / 0.90;
          carX = carBaseX + rollU * rollU * 14.0;
        }
      }
      this._placeCar(spider, carX, carZ, Math.PI * 0.5, {
        y: gY + 0.03,
        heroLights: localT >= 2.65,
        braking,
        speed: localT >= 3.10 ? 18 : 0,
        pitch: localT >= 3.10 ? -0.036 : 0,
        color: 0xd91e26,
      });
      if (localT >= 3.15 && localT < 3.65) {
        this._emitDriftEffects(spider, dt, 0.8);
      }

      const h = this.player.hero;
      if (localT < 2.62) {
        h.root.visible = true;
        this.player.setWeapon(0);
        if (localT < 1.80) {
          // Marco strides heroically along the NEAR (south) side of the cherry-red Spider GT so his full ivory suit is unobstructed!
          const wu = localT / 1.80;
          const px = lerp(54.2, 59.0, wu);
          const pz = lerp(27.0, 25.35, wu);
          const yaw = Math.atan2(59.0 - 54.2, 25.35 - 27.0);
          h.root.position.set(px, gY, pz);
          h.root.rotation.set(0, yaw, 0);
          h.rig?.applyPose({ state: 'walk', phase: localT * 7.2, time: T, speed: 3.6, armed: 0, dt: 0 });
        } else {
          const eu = clamp((localT - 1.80) / 0.82, 0, 1);
          const px = lerp(59.0, 59.5, eu * eu);
          const pz = lerp(25.35, 24.0, eu * eu);
          h.root.position.set(px, gY + eu * 0.14, pz);
          h.root.rotation.set(0, Math.PI * 0.5, 0);
          h.rig?.applyPose({ state: 'enter_car', transT: eu, time: T, armed: 0, dt: 0 });
        }
      }

      if (!isSeek) {
        if (localT >= 2.58) this._fireCueOnce('s3_door', () => this.audio.playCarDoor());
        if (localT >= 2.95) this._fireCueOnce('s3_rev', () => this.audio.playEngineRev(0.95));
      }

      // Clean above-road telephoto dolly showing full-body Marco, cherry-red Spider GT & golden Plaza sunburst ahead!
      const cu = easeInOutCubic(u);
      lerpVec3Arr([64.8, gY + 1.48, 28.6], [52.0, gY + 1.44, 26.8], cu, _vPos);
      lerpVec3Arr([57.8, gY + 1.15, 25.2], [carX + 6.5, gY + 1.25, 23.4], cu, _vTgt);
      this._setCamera(_vPos, _vTgt, lerp(40, 46, cu), 0);
      cAudio.engine = localT >= 2.7 ? 0.72 : 0.0;
      cAudio.enginePitch = localT >= 3.05 ? lerp(0.9, 1.85, (localT - 3.05) / 0.95) : 0.72;
    }

    // -------------------------------------------------------------------------
    // SHOT 4 (12.0s – 16.0s): TITLE CARD 1 -> SUNSET PLAZA DEL SOL POWER DRIFT
    // -------------------------------------------------------------------------
    else if (T < 16.0) {
      this.dayNight.setHour(19.15, true);
      this.lighting.setShadowRange(115);

      if (T < 13.8) {
        // Unobstructed golden-sunset aerial glide framing Torre Solmara cleanly behind Card 1!
        const u = (T - 12.0) / 1.8;
        lerpVec3Arr([52, 42, 162], [72, 46, 142], u, _vPos);
        lerpVec3Arr([152, 54, -26], [155, 58, -30], u, _vTgt);
        this._setCamera(_vPos, _vTgt, 46, 0);
        if (!isSeek) this._fireCueOnce('s4_card_whoosh', () => this.audio.playWhoosh(0.24, 0.36));
      } else {
        const u = (T - 13.8) / 2.2;
        const plazaY = this.worldPhysics.getPlayableSurface(130, 20).y;
        this._suppressTrafficNear(115, 20, 48);

        // Sweep across the NEAR south-east arc right in front of the elevated low-crane lens!
        const ang = lerp(1.95, 0.35, u);
        const r = 16.4;
        const cx = 115 + Math.cos(ang) * r;
        const cz = 20 + Math.sin(ang) * r;
        const tanYaw = Math.atan2(Math.sin(ang), -Math.cos(ang));
        const slip = 0.56 * Math.sin(clamp(u * 1.15, 0, 1) * Math.PI * 0.85);
        this._placeCar(spider, cx, cz, tanYaw - slip, {
          y: plazaY + 0.03,
          heroLights: true,
          speed: 28,
          roll: 0.095,
          pitch: -0.022,
          color: 0xd91e26,
        });
        this._emitDriftEffects(spider, dt, 1.0);
        this._attachHeroLights(spider, 0.55);

        // Elevated open-air crane angle from south-east clearing ALL curb lamps — frames large Spider GT + FULL golden Sunburst fountain!
        lerpVec3Arr([132.5, plazaY + 4.8, 41.5], [139.0, plazaY + 5.2, 28.5], u, _vPos);
        _vTgt.set(cx * 0.45 + 115 * 0.55, plazaY + 4.4, cz * 0.45 + 20 * 0.55);
        this._setCamera(_vPos, _vTgt, 50, -0.045);

        cAudio.engine = 0.90;
        cAudio.enginePitch = lerp(1.25, 1.90, u);
        cAudio.drift = 0.94;
      }
    }

    // -------------------------------------------------------------------------
    // SHOT 5 (16.0s – 20.0s): NIGHT BRIDGE SPRINT — PUENTE DEL SOL CHASE
    // -------------------------------------------------------------------------
    else if (T < 20.0) {
      const u = (T - 16.0) / 4.0;
      this.dayNight.setHour(22.25, true);
      this.lighting.setShadowRange(135);
      this._suppressTrafficBox(222, 258, 135, 375);

      const heroZ = lerp(168, 326, u);
      const heroX = 238.4 + Math.sin(u * Math.PI * 2.0) * 2.0;
      const deckY = getBridgeDeckY(heroZ);
      const nextY = getBridgeDeckY(heroZ + 3.0);
      const slopePitch = -Math.atan2(nextY - deckY, 3.0);
      const weaveYaw = Math.cos(u * Math.PI * 2.0) * 0.055;

      this._placeCar(v12, heroX, heroZ, weaveYaw, {
        y: deckY + 0.04,
        heroLights: true,
        speed: 46,
        pitch: slopePitch - 0.03,
        roll: -weaveYaw * 0.8,
        color: 0x00e5d8,
      });
      this._emitNitroFlames(v12, dt, true);
      this._attachHeroLights(v12, 1.0);

      const copSpecs = [
        { dz: -13.0, x: 242.6 },
        { dz: -22.5, x: 236.2 },
        { dz: -32.0, x: 241.8 },
      ];
      copSpecs.forEach((cs, idx) => {
        const cz = heroZ + cs.dz;
        const cy = getBridgeDeckY(cz);
        const cyN = getBridgeDeckY(cz + 3.0);
        this._placeCar(cops[idx], cs.x, cz, 0, {
          y: cy + 0.04,
          pursuit: true,
          siren: true,
          speed: 44,
          pitch: -Math.atan2(cyN - cy, 3.0),
        });
      });
      this._pulseSirenWash(240, deckY, heroZ - 14, 1.35);

      const camZ = heroZ + lerp(11.5, 16.5, u);
      const camX = lerp(244.6, 234.0, easeInOutCubic(u));
      const camY = getBridgeDeckY(camZ) + lerp(1.55, 4.9, easeInOutCubic(u));
      _vPos.set(camX, camY, camZ);
      _vTgt.set(heroX, deckY + 1.45, heroZ - 9.0);
      this._setCamera(_vPos, _vTgt, lerp(58, 65, u), lerp(0.03, -0.045, u));
      this.speedFxFactor = 0.68;

      cAudio.engine = 0.95;
      cAudio.enginePitch = lerp(1.45, 2.15, u);
      cAudio.turbo = true;
      cAudio.siren = 0.88;
      cAudio.sirenDoppler = lerp(1.06, 0.95, u);
    }

    // -------------------------------------------------------------------------
    // SHOT 6 (20.0s – 24.0s): NIGHT STREET HAIRPIN DRIFT & POLICE FLANKING
    // Red Spider GT drifts hard around Calle Marina onto glowing Avenida del Sol!
    // -------------------------------------------------------------------------
    else if (T < 24.0) {
      const u = (T - 20.0) / 4.0;
      this.dayNight.setHour(22.5, true);
      this.lighting.setShadowRange(115);

      const gY = this.worldPhysics.getPlayableSurface(45, 120).y;
      this._suppressTrafficBox(10, 125, 55, 145);

      const curvePts = [
        new THREE.Vector3(34.0, gY, 68),
        new THREE.Vector3(34.5, gY, 106),
        new THREE.Vector3(41.5, gY, 119.5),
        new THREE.Vector3(68.0, gY, 122.0),
        new THREE.Vector3(110.0, gY, 122.0),
      ];
      const curve = new THREE.CatmullRomCurve3(curvePts, false, 'centripetal');
      const p = curve.getPointAt(clamp(u, 0, 1));
      const tan = curve.getTangentAt(clamp(u, 0, 1));
      const baseYaw = Math.atan2(tan.x, tan.z);
      const driftBell = Math.sin(clamp((u - 0.18) / 0.58, 0, 1) * Math.PI);
      const slip = driftBell * 0.58;

      this._placeCar(spider, p.x, p.z, baseYaw + slip, {
        y: gY + 0.03,
        heroLights: true,
        speed: 30,
        braking: driftBell > 0.25 ? 1.0 : 0.0,
        roll: -driftBell * 0.095,
        color: 0xd91e26,
      });
      if (driftBell > 0.12) this._emitDriftEffects(spider, dt, driftBell);
      this._attachHeroLights(spider, 1.0);

      for (let i = 0; i < 2; i++) {
        const cu = clamp(u - 0.15 - i * 0.11, 0.01, 0.99);
        const cp = curve.getPointAt(cu);
        const ct = curve.getTangentAt(cu);
        const cYaw = Math.atan2(ct.x, ct.z);
        const cDrift = Math.sin(clamp((cu - 0.18) / 0.58, 0, 1) * Math.PI);
        this._placeCar(cops[i], cp.x + (i === 0 ? -1.4 : 1.8), cp.z + (i === 0 ? 1.2 : -1.5), cYaw + cDrift * 0.35, {
          y: gY + 0.03,
          pursuit: true,
          siren: true,
          speed: 29,
          roll: -cDrift * 0.07,
        });
      }
      this._pulseSirenWash(p.x - 7, gY + 0.5, p.z - 2, 1.4);

      // Clean above-road corner-apex whip tracking on the wide waterfront esplanade!
      lerpVec3Arr([28.0, gY + 1.75, 134.5], [76.0, gY + 2.95, 136.5], easeInOutCubic(u), _vPos);
      _vTgt.set(p.x + 1.5, gY + 1.25, p.z);
      this._setCamera(_vPos, _vTgt, 48, -0.065 * driftBell);
      this.speedFxFactor = 0.34 * (1 - driftBell * 0.5);

      cAudio.engine = 0.88;
      cAudio.enginePitch = lerp(1.3, 1.8, u);
      cAudio.drift = driftBell * 0.95;
      cAudio.siren = 0.92;
      cAudio.sirenDoppler = lerp(1.08, 0.90, u);
    }

    // -------------------------------------------------------------------------
    // SHOT 7 (24.0s – 26.0s): TITLE CARD 2 — "OWN THE STREETS. OUTRUN THE SIRENS."
    // -------------------------------------------------------------------------
    else if (T < 26.0) {
      const u = (T - 24.0) / 2.0;
      this.dayNight.setHour(22.4, true);
      this.lighting.setShadowRange(150);
      lerpVec3Arr([115, 26, 152], [135, 30, 134], u, _vPos);
      lerpVec3Arr([155, 52, -30], [155, 58, -30], u, _vTgt);
      this._setCamera(_vPos, _vTgt, 46, 0);
      this._pulseSirenWash(140, 10, 120, 0.9);
      if (!isSeek) this._fireCueOnce('s7_whoosh', () => this.audio.playWhoosh(0.28, 0.35));
      cAudio.siren = 0.45;
    }

    // -------------------------------------------------------------------------
    // SHOT 8 (26.0s – 30.0s): ROADBLOCK SMASH & SLOW-MOTION FIREBALL!
    // Unobstructed roadway shoulder camera (inside palm line!) framing V12 + huge twin fireball!
    // -------------------------------------------------------------------------
    else if (T < 30.0) {
      const localT = T - 26.0;
      this.dayNight.setHour(21.45, true);
      this.lighting.setShadowRange(120);
      const gY = this.worldPhysics.getPlayableSurface(152, 120).y;
      this._suppressTrafficBox(85, 225, 100, 145);

      const inSlowMo = localT >= 1.45 && localT <= 2.85;
      this.timeScale = inSlowMo ? 0.30 : 1.0;

      let travelU;
      if (localT < 1.45) {
        travelU = (localT / 1.45) * 0.56;
      } else if (localT <= 2.85) {
        travelU = 0.56 + ((localT - 1.45) / 1.40) * 0.16;
      } else {
        travelU = 0.72 + ((localT - 2.85) / 1.15) * 0.28;
      }

      const v12X = lerp(96, 204, travelU);
      const v12Z = 122.4 + Math.sin(travelU * Math.PI) * 0.7;
      const exploded = localT >= 1.45;

      this._placeCar(v12, v12X, v12Z, Math.PI * 0.5, {
        y: gY + 0.03,
        heroLights: true,
        speed: inSlowMo ? 18 : 48,
        pitch: -0.028,
        color: 0x00e5d8,
      });
      this._emitNitroFlames(v12, dt * this.timeScale, true);
      this._attachHeroLights(v12, 1.0);

      // Roadblock centered at X = 152 (zero roadside palms in foreground!)
      const knockOut = exploded ? easeOutQuart(clamp((localT - 1.45) / 1.25, 0, 1)) : 0;
      this._placeCar(cops[0], 151.5 + knockOut * 5.8, 117.2 - knockOut * 2.4, 0.36 - knockOut * 0.6, {
        y: gY + 0.03,
        pursuit: true,
        siren: true,
        roll: knockOut * 0.16,
      });
      this._placeCar(cops[1], 152.5 + knockOut * 5.6, 126.4 + knockOut * 2.0, Math.PI - 0.42 + knockOut * 0.55, {
        y: gY + 0.03,
        pursuit: true,
        siren: true,
        roll: -knockOut * 0.14,
      });
      this._placeCar(signalVan, 154.0 + knockOut * 6.8, 114.6 - knockOut * 2.6, -0.45 + knockOut * 0.9, {
        y: gY + 0.03,
        destroyed: exploded,
        color: exploded ? 0x222020 : 0x24313f,
        roll: knockOut * 0.24,
        pitch: Math.sin(knockOut * Math.PI) * -0.18,
      });

      if (!exploded) {
        const bCoords = [
          { x: 150.5, z: 119.8, yaw: Math.PI * 0.5 },
          { x: 150.5, z: 123.0, yaw: Math.PI * 0.5 },
        ];
        bCoords.forEach((bc, idx) => {
          const b = this.police.barricades[idx];
          if (!b) return;
          b.active = true;
          b.x = bc.x;
          b.y = gY;
          b.z = bc.z;
          b.yaw = bc.yaw;
        });
      }
      this.police._syncBarricades();
      this._pulseSirenWash(152, gY + 0.6, 120, 1.5);

      if (exploded) {
        this._fireCueOnce('s8_boom1', () => {
          this.vfx.spawnExplosion(153.5, gY, 117.2);
          this.vfx.spawnSparks(153.0, gY + 1.0, 120.5, 42, 0xffd058);
          this.vfx.spawnDebris(153.5, gY + 1.1, 119.0, 28, 0x3b4450);
          this.shakeAmp = 1.0;
          this.impactFlash = 0.62;
          if (!isSeek) this.audio.playCrashExplosion(true);
        });
      }
      if (localT >= 1.72) {
        this._fireCueOnce('s8_boom2', () => {
          this.vfx.spawnExplosion(155.5, gY + 0.5, 118.2);
          this.vfx.spawnSparks(154.8, gY + 1.3, 119.2, 26, 0xff9a38);
        });
      }

      // Camera sits cleanly INSIDE the asphalt shoulder (Z = 129.2, clear of south sidewalk palms!)
      const camU = easeInOutCubic(localT / 4.0);
      lerpVec3Arr([168.5, gY + 2.05, 129.2], [184.0, gY + 4.2, 129.5], camU, _vPos);
      _vTgt.set(lerp(150, Math.max(157, v12X - 2.5), camU), gY + 2.0, 120.0);
      this._setCamera(_vPos, _vTgt, lerp(52, 48, camU), lerp(-0.055, 0.04, camU));
      this.speedFxFactor = inSlowMo ? 0.16 : 0.72;

      cAudio.engine = inSlowMo ? 0.35 : 0.92;
      cAudio.enginePitch = inSlowMo ? 0.72 : 1.95;
      cAudio.turbo = !inSlowMo;
      cAudio.siren = 0.85;
    }

    // -------------------------------------------------------------------------
    // SHOT 9 (30.0s – 34.0s): PORTO FERRO NIGHT FIREFIGHT + HELICOPTER SEARCHLIGHT!
    // Unobstructed sky gap between gantry cranes: Marco firing SMG + tracers + hovering chopper & volumetric beam!
    // -------------------------------------------------------------------------
    else if (T < 34.0) {
      const localT = T - 30.0;
      const u = localT / 4.0;
      this.dayNight.setHour(22.8, true);
      this.lighting.setShadowRange(115);

      const qY = this.worldPhysics.getPlayableSurface(405, 108).y;
      this._suppressTrafficBox(380, 435, 55, 145);

      // Helicopter snaps deterministically into the OPEN SKY GAP between gantry cranes (Z=42 & Z=108) with spinning rotors & volumetric searchlight!
      if (this.livingWorld?.heli) {
        const heli = this.livingWorld.heli;
        heli.overrideActive = true;
        heli.overridePos.set(lerp(413.5, 408.5, u), qY + lerp(14.5, 13.0, u), lerp(76, 80, u));
        heli.overrideYaw = Math.atan2(404 - heli.overridePos.x, 102 - heli.overridePos.z);
        heli.overridePitch = 0.14;
        heli.overrideSpotStrength = 0.58;
        // Direct snap so helicopter is immediately on-mark from frame 1 (no slow 400m lerp!)
        heli.group.position.copy(heli.overridePos);
        heli.group.rotation.y = heli.overrideYaw;
        heli.group.rotation.x = heli.overridePitch;
        if (this.livingWorld.heliSpotMat) {
          this.livingWorld.heliSpotMat.uniforms.uStrength.value = 0.58;
        }
      }
      this.vfx.setHeliGroundSpot(false);

      // Marco Vega in crisp 3/4 side hero stance firing 3D Micro-SMG toward Syndicate dock ambush!
      const mx = lerp(402.8, 404.0, easeInOutCubic(u));
      const mz = lerp(107.0, 103.5, easeInOutCubic(u));
      const targetX = 411.5, targetZ = 86.5;
      const aimYaw = Math.atan2(targetX - mx, targetZ - mz);

      const h = this.player.hero;
      h.root.visible = true;
      this.player.setWeapon(2);
      h.root.position.set(mx, qY, mz);
      h.root.rotation.set(0, aimYaw, 0);
      const firingNow = (localT > 0.25 && localT < 1.45) || (localT > 1.85 && localT < 3.25);
      const recoilPulse = firingNow ? (Math.sin(localT * 58) > 0.2 ? 0.85 : 0.15) : 0;
      h.flashMesh.visible = firingNow && Math.sin(localT * 62) > 0.20;
      h.rig?.applyPose({
        state: 'aim',
        phase: localT * 6.0,
        time: T,
        speed: 1.6,
        armed: 2,
        recoil: recoilPulse,
        dt: 0,
      });

      // Dramatic siren / ambush fill light illuminating Marco's ivory suit + Syndicate dock shootout!
      this._pulseSirenWash(406, qY + 1.2, 98, 0.72);

      // Parked=true keeps the van's harsh white headlight trapezoid OFF the foreground asphalt!
      const vanExploded = localT >= 2.85;
      this._placeCar(signalVan, 411.5, 86.5, -2.35, {
        y: qY + 0.03,
        parked: true,
        destroyed: vanExploded,
        color: vanExploded ? 0x222020 : 0x24313f,
      });

      const cratePos = [[408.2, 91.5], [409.8, 92.6], [407.4, 90.0]];
      cratePos.forEach(([cx, cz], idx) => {
        const pk = this.missions.pickups[idx];
        if (!pk) return;
        pk.active = true;
        pk.mesh.visible = true;
        pk.mesh.position.set(cx, qY + 0.45, cz);
        pk.mesh.rotation.y = idx * 0.7;
      });

      const enSpecs = [
        { x: 407.8, z: 93.2, dead: localT > 1.5 },
        { x: 411.5, z: 94.5, dead: localT > 2.5 },
        { x: 407.2, z: 88.5, dead: vanExploded },
      ];
      enSpecs.forEach((es, idx) => {
        const en = this.missions.enemies[idx];
        if (!en) return;
        en.active = !es.dead;
        en.x = es.x;
        en.y = qY;
        en.z = es.z;
        en.heading = Math.atan2(mx - es.x, mz - es.z);
        en.recoil = Math.sin(localT * 24 + idx) > 0.6 ? 0.7 : 0;
      });
      this.missions._syncEnemies(dt);

      const burstTimes = [0.35, 0.80, 1.95, 2.35];
      burstTimes.forEach((bt, bi) => {
        if (localT >= bt) {
          this._fireCueOnce(`s9_burst_${bi}`, () => {
            for (let k = 0; k < 5; k++) {
              const dx = targetX - mx + (k - 2) * 0.8;
              const dz = targetZ - mz + (k - 2) * 0.5;
              const inv = 1 / (Math.hypot(dx, dz) || 1);
              this.vfx.spawnTracer(mx + dx * inv * 0.9, qY + 1.42, mz + dz * inv * 0.9, dx * inv, 0.015, dz * inv, 0xffe484, 125, 0.24);
            }
            this.vfx.spawnSparks(targetX - 1.5, qY + 1.1, targetZ + 2.2, 14, 0xffd05c);
            if (!isSeek) this.audio.playGunBurst(4, 0.085);
          });
        }
      });

      if (vanExploded) {
        this._fireCueOnce('s9_boom', () => {
          this.vfx.spawnExplosion(411.5, qY, 86.5);
          this.vfx.spawnSparks(411.5, qY + 1.0, 86.5, 34, 0xffb848);
          this.vfx.spawnDebris(411.5, qY + 1.0, 86.5, 22, 0x2c343e);
          this.shakeAmp = 0.85;
          this.impactFlash = 0.45;
          if (!isSeek) this.audio.playCrashExplosion(true);
        });
      }

      // 3/4 over-right-shoulder action framing: Marco's side SMG profile + muzzle flash + tracers + crates + hovering Policia helicopter + beam!
      const cu = easeInOutCubic(u);
      lerpVec3Arr([405.8, qY + 1.68, 110.0], [406.5, qY + 2.45, 111.2], cu, _vPos);
      lerpVec3Arr([408.5, qY + 4.8, 86.0], [409.5, qY + 6.8, 80.0], cu, _vTgt);
      this._setCamera(_vPos, _vTgt, lerp(54, 60, cu), 0);

      cAudio.rotor = 0.88;
      cAudio.siren = 0.35;
    }

    // -------------------------------------------------------------------------
    // SHOT 10 (34.0s – 36.0s): TITLE CARD 3 — "NO POLICE. NO LIMITS." (FREE MODE!)
    // -------------------------------------------------------------------------
    else if (T < 36.0) {
      const u = (T - 34.0) / 2.0;
      this.dayNight.setHour(13.2, true);
      this.lighting.setShadowRange(220);
      lerpVec3Arr([-210, 32, 225], [-185, 36, 205], u, _vPos);
      lerpVec3Arr([60, 18, 80], [80, 20, 60], u, _vTgt);
      this._setCamera(_vPos, _vTgt, 50, 0);
      if (!isSeek) this._fireCueOnce('s10_whoosh', () => this.audio.playWhoosh(0.28, 0.38));
    }

    // -------------------------------------------------------------------------
    // SHOT 11 (36.0s – 40.0s): FREE MODE RAPID-FIRE SANDBOX MONTAGE (4 x 1s CUTS!)
    // -------------------------------------------------------------------------
    else if (T < 40.0) {
      this.dayNight.setHour(13.4, true);
      this.lighting.setShadowRange(105);

      if (T < 37.0) {
        // 11a: Bright Red Solmara Fire Engine charging down palm-lined La Ribera boulevard (inside roadway — zero lamps!)
        const u = T - 36.0;
        const gY = this.worldPhysics.getPlayableSurface(-265, 122).y;
        const fx = lerp(-295, -248, u);
        this._suppressTrafficBox(-325, -215, 105, 145);
        this._placeCar(firetruck, fx, 122.0, Math.PI * 0.5, { y: gY + 0.03, siren: true, speed: 36, pitch: -0.02 });
        lerpVec3Arr([-239, gY + 1.75, 127.6], [-255, gY + 2.15, 128.2], u, _vPos);
        _vTgt.set(fx + 1.5, gY + 1.8, 121.8);
        this._setCamera(_vPos, _vTgt, 46, -0.045);
        cAudio.engine = 0.80;
        cAudio.enginePitch = 0.88;
        cAudio.siren = 0.75;
        if (!isSeek) this._fireCueOnce('s11a_cut', () => this.audio.playCutHit(0.24));
      } else if (T < 38.0) {
        // 11b: Porto Heavy Hauler smashing straight through dock crates with flying sparks at the front bumper!
        const u = T - 37.0;
        const gY = this.worldPhysics.getPlayableSurface(315, 92).y;
        const tz = lerp(112, 72, u);
        this._suppressTrafficBox(295, 345, 55, 135);
        this._placeCar(truck, 315.0, tz, Math.PI, { y: gY + 0.03, speed: 32, color: 0xe68422 });
        if (u < 0.36) {
          [[314.2, 92.5], [315.8, 92.0], [315.0, 91.2]].forEach(([cx, cz], idx) => {
            const pk = this.missions.pickups[idx];
            if (!pk) return;
            pk.active = true;
            pk.mesh.visible = true;
            pk.mesh.position.set(cx, gY + 0.45, cz);
          });
        } else {
          this._fireCueOnce('s11b_smash', () => {
            this.vfx.spawnSparks(315, gY + 1.1, tz - 2.6, 30, 0xffd05c);
            this.vfx.spawnDebris(315, gY + 1.1, tz - 2.2, 24, 0xc88438);
            this.shakeAmp = 0.56;
            if (!isSeek) this.audio.playCrashExplosion(false);
          });
        }
        lerpVec3Arr([324.5, gY + 2.1, 86], [323.5, gY + 3.0, 72], u, _vPos);
        _vTgt.set(315.0, gY + 1.9, tz - 1.5);
        this._setCamera(_vPos, _vTgt, 48, 0.045);
        cAudio.engine = 0.85;
        cAudio.enginePitch = 0.78;
      } else if (T < 39.0) {
        // 11c: Solmara Taxi tight low powerslide down Solvana Alta historic cobblestone hill!
        const u = T - 38.0;
        const tx = lerp(-258, -226, u);
        const tz = -80.0 + Math.sin(u * Math.PI) * 1.8;
        const ty = this.worldPhysics.getPlayableSurface(tx, tz).y;
        this._suppressTrafficNear(tx, tz, 38);
        this._placeCar(taxi, tx, tz, Math.PI * 0.5 + 0.45, { y: ty + 0.03, speed: 26, roll: -0.085 });
        this._emitDriftEffects(taxi, dt, 0.92);
        lerpVec3Arr([tx + 11.5, ty + 1.95, tz + 7.2], [tx + 8.5, ty + 2.35, tz + 6.4], u, _vPos);
        _vTgt.set(tx - 1.5, ty + 1.35, tz);
        this._setCamera(_vPos, _vTgt, 40, -0.04);
        cAudio.engine = 0.82;
        cAudio.enginePitch = 1.40;
        cAudio.drift = 0.85;
        if (!isSeek) this._fireCueOnce('s11c_cut', () => this.audio.playCutHit(0.24));
      } else {
        // 11d: Free Mode Toy Combo — Instant Metallic Respray + Hydraulics Stunt Hop cleanly down wide-open south lane (zero palm overlap!)
        const u = T - 39.0;
        const baseY = this.worldPhysics.getPlayableSurface(-162, 125).y;
        const hx = lerp(-174, -156, u);
        const hz = 125.2;
        const hopU = clamp((u - 0.30) / 0.68, 0, 1);
        const hopY = hopU > 0 ? Math.sin(hopU * Math.PI) * 4.2 : 0;
        const col = u < 0.26 ? 0xd91e26 : u < 0.52 ? 0xf2b524 : 0x00e5d8;

        this._suppressTrafficBox(-210, -120, 106, 148);
        this._placeCar(v12, hx, hz, Math.PI * 0.5, {
          y: baseY + 0.03 + hopY,
          heroLights: true,
          pitch: hopU > 0 ? -Math.cos(hopU * Math.PI) * 0.25 : 0,
          speed: 24,
          color: col,
        });

        if (u >= 0.26) {
          this._fireCueOnce('s11d_paint', () => {
            this.vfx.spawnSparks(hx, baseY + 1.1, hz, 26, 0xffdf5a);
            if (!isSeek) this.audio.playToyChime('paint');
          });
        }
        if (u >= 0.30) {
          this._fireCueOnce('s11d_hop', () => {
            this.vfx.spawnSparks(hx, baseY + 0.3, hz, 26, 0x3ef0ff);
            this.vfx.spawnSmoke(hx, baseY + 0.25, hz, false, 8);
            if (!isSeek) this.audio.playToyChime('hop');
          });
        }

        // Camera straight along south lane looking west-northwest into open bright coastal sky (ZERO median palms behind V12!)
        lerpVec3Arr([-146.5, baseY + 1.45, 126.2], [-142.5, baseY + 2.1, 125.8], u, _vPos);
        _vTgt.set(hx, baseY + 1.35 + hopY * 0.72, hz);
        this._setCamera(_vPos, _vTgt, 46, -0.03);
        cAudio.engine = 0.72;
        cAudio.enginePitch = 1.45;
      }
    }

    // -------------------------------------------------------------------------
    // SHOT 12 (40.0s – 45.0s): THE SIGNATURE MONEY SHOT!!
    // Portable Stunt Ramp drops -> Low-Gravity 0.28x Slow-Mo Mega Leap OVER THE GRAND CANAL!
    // -------------------------------------------------------------------------
    else if (T < 45.0) {
      const localT = T - 40.0;
      this.dayNight.setHour(18.45, true);
      this.lighting.setShadowRange(140);

      const rampX = -114.0, rampZ = 140.0;
      const quayY = this.worldPhysics.getPlayableSurface(-140, 140).y;
      this._suppressTrafficBox(-185, -5, 125, 155);

      if (localT >= 0.12) {
        this._fireCueOnce('s12_ramp', () => {
          this.vfx.clearPortableRamps();
          this.vfx.placePortableRamp(rampX, rampZ, Math.PI * 0.5);
          if (!isSeek) this.audio.playToyChime('ramp');
        });
      }

      const inSlowMo = localT >= 1.65 && localT <= 3.65;
      this.timeScale = inSlowMo ? 0.28 : 1.0;

      let carX, carY, carPitch, carRoll = 0, airborne = false;
      if (localT < 1.15) {
        const au = localT / 1.15;
        carX = lerp(-172, -118.5, au);
        carY = quayY + 0.03;
        carPitch = -0.035;
      } else if (localT < 1.38) {
        const ru = (localT - 1.15) / 0.23;
        carX = lerp(-118.5, -109.5, ru);
        carY = quayY + 0.03 + ru * 2.65;
        carPitch = -0.32;
      } else if (localT < 3.92) {
        airborne = true;
        let fu;
        if (localT < 1.65) {
          fu = ((localT - 1.38) / 0.27) * 0.24;
        } else if (localT <= 3.65) {
          fu = 0.24 + ((localT - 1.65) / 2.00) * 0.52;
        } else {
          fu = 0.76 + ((localT - 3.65) / 0.27) * 0.24;
        }
        carX = lerp(-109.5, -46.0, fu);
        const arc = 4 * fu * (1 - fu);
        carY = quayY + 2.65 * (1 - fu) + arc * 13.8;
        carPitch = lerp(-0.34, 0.26, fu);
        carRoll = Math.sin(fu * Math.PI) * 0.16;

        if (localT >= 1.40) {
          this._fireCueOnce('s12_launch', () => {
            this.vfx.spawnSparks(-109.5, quayY + 2.7, rampZ, 24, 0x3ef0ff);
            if (!isSeek) this.audio.playWhoosh(0.32, 0.55);
          });
        }
      } else {
        const lu = (localT - 3.92) / 1.08;
        carX = lerp(-46.0, -4.0, lu);
        carY = quayY + 0.03;
        carPitch = lu < 0.25 ? 0.08 * (1 - lu / 0.25) : -0.03;
        this._fireCueOnce('s12_land', () => {
          this.vfx.spawnSmoke(-46.0, quayY + 0.25, rampZ, false, 10);
          this.vfx.spawnSparks(-46.0, quayY + 0.25, rampZ, 26, 0xffd05c);
          this.shakeAmp = 0.75;
          if (!isSeek) this.audio.playCrashExplosion(false);
        });
      }

      this._placeCar(v12, carX, rampZ, Math.PI * 0.5, {
        y: carY,
        heroLights: true,
        pitch: carPitch,
        roll: carRoll,
        speed: inSlowMo ? 18 : 54,
        color: 0x00e5d8,
      });
      this._emitNitroFlames(v12, dt * this.timeScale, true);
      this._attachHeroLights(v12, 0.45);

      if (localT < 1.38) {
        const u0 = localT / 1.38;
        lerpVec3Arr([-134, quayY + 2.2, 146.5], [-104, quayY + 3.4, 152.0], u0, _vPos);
        _vTgt.set(carX + 6, carY + 1.1, rampZ);
        this._setCamera(_vPos, _vTgt, 54, -0.03);
      } else if (localT < 3.92) {
        // Heroic slow-mo orbit framing floating turquoise V12, BOTH banks of the Grand Canal, arched bridges & Torre Solmara!
        const u1 = easeInOutCubic((localT - 1.38) / 2.54);
        const orbAng = lerp(2.20, 1.45, u1);
        const orbR = lerp(12.2, 10.6, u1);
        _vPos.set(
          carX + Math.cos(orbAng) * orbR - 2.0,
          Math.max(5.2, carY - 1.6 + u1 * 2.8),
          rampZ + Math.sin(orbAng) * orbR + 2.5
        );
        _vTgt.set(carX + 1.5, carY - 1.0, rampZ - 4.5);
        this._setCamera(_vPos, _vTgt, lerp(48, 52, u1), lerp(-0.07, 0.04, u1));
      } else {
        const u2 = (localT - 3.92) / 1.08;
        lerpVec3Arr([-52, quayY + 2.4, 149.5], [-26, quayY + 2.8, 148.0], u2, _vPos);
        _vTgt.set(carX + 4, carY + 1.1, rampZ);
        this._setCamera(_vPos, _vTgt, 58, 0);
      }
      this.speedFxFactor = airborne && inSlowMo ? 0.14 : 0.78;

      cAudio.engine = inSlowMo ? 0.32 : 0.96;
      cAudio.enginePitch = inSlowMo ? 0.68 : 2.25;
      cAudio.turbo = !inSlowMo;
    }

    // -------------------------------------------------------------------------
    // SHOT 13 (45.0s – 48.0s): CABO HELIOS CLIFFSIDE TWIN-CAR SUNSET DRIFT!
    // Sweeping from North-West cliff rim looking South-West across BOTH supercars + ENTIRE golden-sunset Solmara skyline & bay!
    // -------------------------------------------------------------------------
    else if (T < 48.0) {
      const u = (T - 45.0) / 3.0;
      this.dayNight.setHour(19.15, true);
      this.lighting.setShadowRange(150);

      const obsX = 345, obsZ = -245, r = 18.4;
      this._suppressTrafficNear(obsX, obsZ, 60);

      // Twin supercars drift door-to-door along the WEST-SOUTH cliff bend facing the golden sunset skyline!
      const a1 = lerp(3.15, 1.95, u);
      const x1 = obsX + Math.cos(a1) * r;
      const z1 = obsZ + Math.sin(a1) * r;
      const yaw1 = Math.atan2(Math.sin(a1), -Math.cos(a1)) - 0.36;
      this._placeCar(spider, x1, z1, yaw1, { heroLights: true, speed: 34, roll: 0.09, color: 0xd91e26 });
      this._emitDriftEffects(spider, dt, 0.95);
      this._attachHeroLights(spider, 0.70);

      const a2 = a1 + 0.30;
      const x2 = obsX + Math.cos(a2) * (r + 1.9);
      const z2 = obsZ + Math.sin(a2) * (r + 1.9);
      const yaw2 = Math.atan2(Math.sin(a2), -Math.cos(a2)) - 0.32;
      this._placeCar(v12, x2, z2, yaw2, { heroLights: true, speed: 35, roll: 0.085, color: 0x00e5d8 });
      this._emitNitroFlames(v12, dt, true);

      const baseY = this.worldPhysics.getPlayableSurface(x1, z1).y;
      // Cleanly west of the observatory side-wing so 100% of the frame is cliffside twin-drift + golden sunset Solmara skyline & Puente del Sol!
      lerpVec3Arr([323, baseY + 4.6, -263.0], [308, baseY + 4.8, -252.0], u, _vPos);
      _vTgt.set(lerp(x1 - 10, x1 - 14, u), baseY + 1.2, lerp(z1 + 12, z1 + 16, u));
      this._setCamera(_vPos, _vTgt, 50, -0.04);
      this.speedFxFactor = 0.35;

      cAudio.engine = 0.90;
      cAudio.enginePitch = lerp(1.5, 1.95, u);
      cAudio.drift = 0.78;
    }

    // -------------------------------------------------------------------------
    // SHOT 14 (48.0s – 54.0s): FINAL CLIMAX RAPID-FIRE MONTAGE (5 BEAT-SYNCED CUTS!)
    // -------------------------------------------------------------------------
    else if (T < 54.0) {
      if (T < 49.2) {
        // 14a: Unobstructed Bayfront Day-to-Night Timelapse over Aurelia Core & Torre Solmara!
        const u = (T - 48.0) / 1.2;
        this.dayNight.setHour(lerp(17.1, 22.3, easeInOutCubic(u)), true);
        this.lighting.setShadowRange(250);
        lerpVec3Arr([-16, 56, 195], [22, 64, 172], u, _vPos);
        lerpVec3Arr([148, 46, -24], [155, 52, -30], u, _vTgt);
        this._setCamera(_vPos, _vTgt, 50, 0);
        if (!isSeek) this._fireCueOnce('s14a_whoosh', () => this.audio.playWhoosh(0.24, 0.30));
      } else if (T < 50.3) {
        // 14b: 4-Cruiser 5-Star Police Swarm roaring close-up down south lane (zero median palms blocking!)
        const u = (T - 49.2) / 1.1;
        this.dayNight.setHour(22.4, true);
        this.lighting.setShadowRange(115);
        const gY = this.worldPhysics.getPlayableSurface(95, 123).y;
        this._suppressTrafficBox(20, 155, 98, 142);

        const leadX = lerp(74, 114, u);
        const swarm = [
          { dx: 0,     z: 122.2 },
          { dx: -4.4,  z: 125.6 },
          { dx: -9.5,  z: 117.6 },
          { dx: -13.5, z: 123.5 },
        ];
        swarm.forEach((sw, i) => {
          this._placeCar(cops[i], leadX + sw.dx, sw.z, Math.PI * 0.5, {
            y: gY + 0.03,
            pursuit: true,
            siren: true,
            speed: 42,
          });
        });
        this._pulseSirenWash(leadX + 3, gY + 0.5, 123, 1.7);
        _vPos.set(lerp(118.5, 115.5, u), gY + 1.38, 123.6);
        _vTgt.set(leadX - 4, gY + 1.35, 122.4);
        this._setCamera(_vPos, _vTgt, 46, 0.055);
        cAudio.engine = 0.88;
        cAudio.enginePitch = 1.65;
        cAudio.siren = 1.0;
        cAudio.sirenDoppler = lerp(1.12, 0.92, u);
        if (!isSeek) this._fireCueOnce('s14b_hit', () => this.audio.playCutHit(0.28));
      } else if (T < 51.5) {
        // 14c: Faro Solmara Full Lighthouse Tower & Spinning Night Beam + Spider GT Spit Sprint (full lantern + clean horizon!)
        const u = (T - 50.3) / 1.2;
        this.dayNight.setHour(22.6, true);
        this.lighting.setShadowRange(150);
        this._suppressTrafficBox(75, 220, 360, 405);

        const sx = lerp(164, 108, u);
        this._placeCar(spider, sx, 385.5, -Math.PI * 0.5, { heroLights: true, speed: 44, color: 0xd91e26 });
        this._emitNitroFlames(spider, dt, true);
        this._attachHeroLights(spider, 1.0);

        lerpVec3Arr([118, 17.5, 432], [134, 20.5, 420], u, _vPos);
        _vTgt.set(84, 23.2, 376);
        this._setCamera(_vPos, _vTgt, 48, 0);
        cAudio.engine = 0.85;
        cAudio.enginePitch = 1.9;
        cAudio.turbo = true;
        if (!isSeek) this._fireCueOnce('s14c_hit', () => this.audio.playCutHit(0.26));
      } else if (T < 52.7) {
        // 14d: Explosive Plaza del Sol Finale Fireball Escape (elevated crane clearing ALL lamps — frames V12 + double fireball + FULL Sunburst!)
        const u = (T - 51.5) / 1.2;
        this.dayNight.setHour(22.4, true);
        this.lighting.setShadowRange(110);
        const plazaY = this.worldPhysics.getPlayableSurface(115, 20).y;
        this._suppressTrafficNear(115, 20, 50);

        const ang = lerp(1.75, 0.45, u);
        const vx = 115 + Math.cos(ang) * 16.5;
        const vz = 20 + Math.sin(ang) * 16.5;
        const vyaw = Math.atan2(Math.sin(ang), -Math.cos(ang)) - 0.50;
        this._placeCar(v12, vx, vz, vyaw, { y: plazaY + 0.03, heroLights: true, speed: 36, color: 0x00e5d8 });
        this._emitDriftEffects(v12, dt, 1.0);
        this._emitNitroFlames(v12, dt, true);
        this._attachHeroLights(v12, 1.0);

        this._placeCar(cops[0], 111.5, 35.5, 0.9, { y: plazaY + 0.03, destroyed: true, color: 0x222020, roll: 0.28 });
        this._fireCueOnce('s14d_boom', () => {
          this.vfx.spawnExplosion(111.5, plazaY, 35.0);
          this.vfx.spawnExplosion(114.5, plazaY + 0.6, 35.5);
          this.vfx.spawnSparks(112.5, plazaY + 1.1, 34.8, 44, 0xffcc48);
          this.vfx.spawnDebris(112.0, plazaY + 1.1, 35.0, 26, 0x303844);
          this.shakeAmp = 0.95;
          this.impactFlash = 0.54;
          if (!isSeek) this.audio.playCrashExplosion(true);
        });

        lerpVec3Arr([134.5, plazaY + 4.8, 43.0], [140.5, plazaY + 5.6, 29.0], u, _vPos);
        _vTgt.set(115, plazaY + 4.4, 24.0);
        this._setCamera(_vPos, _vTgt, 52, -0.05);
        cAudio.engine = 0.92;
        cAudio.enginePitch = 2.0;
        cAudio.drift = 0.75;
      } else {
        // 14e: Marco Vega Hero Portrait on Muelle del Sol Pier framing Marco + Spider GT + FULL CIRCULAR glowing Ferris Wheel!
        const u = (T - 52.7) / 1.3;
        this.dayNight.setHour(22.25, true);
        this.lighting.setShadowRange(115);
        if (this.pedestrians?.group) this.pedestrians.group.visible = false;

        const pierY = this.worldPhysics.getPlayableSurface(-249, 258).y;
        const h = this.player.hero;
        h.root.visible = true;
        this.player.setWeapon(1);
        h.root.position.set(-244.8, pierY, 259.5);
        // Face heroically 3/4 toward the east camera!
        h.root.rotation.set(0, lerp(1.38, 1.72, u), 0);
        h.rig?.applyPose({ state: 'idle', time: T, armed: 1, dt: 0 });

        // Parked squarely ON the wide pier head (Z=256..284) with headlights illuminating the timber planks!
        this._placeCar(spider, -249.2, 256.8, 0.58, { y: pierY + 0.03, heroLights: true, braking: 0.75, color: 0xd91e26 });
        this._attachHeroLights(spider, 1.0);

        // Camera slightly east & aimed cleanly at pier level + wheel hub so Marco, Spider GT AND giant circular Ferris Wheel ALL fit!
        lerpVec3Arr([-225.5, pierY + 2.1, 252.5], [-222.5, pierY + 3.4, 255.8], easeInOutCubic(u), _vPos);
        _vTgt.set(-250.5, pierY + 5.2 + u * 1.4, 261.0);
        this._setCamera(_vPos, _vTgt, 56, 0);
        cAudio.surf = 0.45;
        if (!isSeek) this._fireCueOnce('s14e_hit', () => this.audio.playCutHit(0.22));
      }
    }

    // -------------------------------------------------------------------------
    // SHOT 15 (54.0s – 56.0s): DRAMATIC SILENCE BREATH ("DRIVE. DRIFT. DEFY.")
    // -------------------------------------------------------------------------
    else if (T < 56.0) {
      const u = (T - 54.0) / 2.0;
      this.dayNight.setHour(20.6, true);
      this.lighting.setShadowRange(240);
      lerpVec3Arr([-100, 62, 305], [-108, 66, 315], u, _vPos);
      lerpVec3Arr([85, 24, 10], [85, 24, 10], u, _vTgt);
      this._setCamera(_vPos, _vTgt, 50, 0);
      cAudio.surf = 0.65;
      cAudio.siren = lerp(0.32, 0.05, u);
    }

    // -------------------------------------------------------------------------
    // SHOT 16 (56.0s – 66.0s): GRAND SOLMARA LOGO REVEAL OVER SUNSET BAY PANORAMA!
    // -------------------------------------------------------------------------
    else {
      const u = clamp((T - 56.0) / 10.0, 0, 1);
      const eu = easeOutQuart(u);
      this.dayNight.setHour(lerp(18.85, 19.35, u), true);
      this.lighting.setShadowRange(280);
      lerpVec3Arr([-88, 64, 306], [-138, 96, 378], eu, _vPos);
      lerpVec3Arr([82, 26, 12], [72, 22, 18], eu, _vTgt);
      this._setCamera(_vPos, _vTgt, lerp(50, 52, eu), 0);
      cAudio.surf = 0.72 * (1 - smoothstep(0.82, 1.0, u));
    }

    return cAudio;
  }

  // ---- Deterministic Cinema Overlay (Letterbox, Title Cards, Logo & Fades) ----

  _updateOverlay(T) {
    const d = this.dom;

    const barOpen = easeOutQuart(clamp(T / 0.65, 0, 1));
    const barH = (barOpen * 8.2).toFixed(2);
    d.lbTop.style.height = `${barH}vh`;
    d.lbBot.style.height = `${barH}vh`;

    let fadeAlpha = 0;
    if (T < 0.85) {
      fadeAlpha = 1 - smoothstep(0.0, 0.85, T);
    } else if (T > 64.4) {
      fadeAlpha = smoothstep(64.4, 65.85, T);
    }
    d.fade.style.opacity = fadeAlpha.toFixed(3);
    d.flash.style.opacity = (this.impactFlash * 0.34).toFixed(3);

    const cards = [
      { start: 1.05,  end: 3.75,  kicker: 'trailer.c1.kicker', l1: 'trailer.c1.line1', l2: 'trailer.c1.line2', matte: 0.22, style: 'lower' },
      { start: 12.00, end: 13.80, kicker: 'trailer.c2.kicker', l1: 'trailer.c2.line1', l2: 'trailer.c2.line2', matte: 0.62, style: 'center' },
      { start: 24.00, end: 25.95, kicker: 'trailer.c3.kicker', l1: 'trailer.c3.line1', l2: 'trailer.c3.line2', matte: 0.68, style: 'center' },
      { start: 34.00, end: 35.95, kicker: 'trailer.c4.kicker', l1: 'trailer.c4.line1', l2: 'trailer.c4.line2', matte: 0.60, style: 'freemode' },
      { start: 54.00, end: 55.92, kicker: '',                  l1: 'trailer.c5.line1', l2: 'trailer.c5.line2', matte: 0.86, style: 'breath' },
    ];

    let activeCard = null;
    for (const c of cards) {
      if (T >= c.start && T <= c.end) {
        activeCard = c;
        break;
      }
    }

    if (activeCard) {
      const dur = activeCard.end - activeCard.start;
      const lt = T - activeCard.start;
      const inA = smoothstep(0.0, 0.24, lt);
      const outA = 1 - smoothstep(dur - 0.22, dur, lt);
      const alpha = inA * outA;
      const zoom = lerp(0.94, 1.04, lt / dur);

      d.cardWrap.className = `tr-card-wrap tr-style-${activeCard.style}`;
      d.cardWrap.style.opacity = alpha.toFixed(3);
      d.cardWrap.style.transform = `translate(-50%, -50%) scale(${zoom.toFixed(4)})`;
      d.cardKicker.textContent = activeCard.kicker ? t(activeCard.kicker) : '';
      d.cardKicker.style.display = activeCard.kicker ? 'block' : 'none';
      d.cardLine1.textContent = t(activeCard.l1);
      d.cardLine2.textContent = activeCard.l2 ? t(activeCard.l2) : '';
      d.cardLine2.style.display = activeCard.l2 ? 'block' : 'none';
      d.cardRule.style.transform = `scaleX(${easeOutExpo(clamp(lt / 0.45, 0, 1)).toFixed(3)})`;
      d.matte.style.opacity = (activeCard.matte * alpha).toFixed(3);
    } else {
      d.cardWrap.style.opacity = '0';
      if (T >= 56.0) {
        const logoIn = smoothstep(56.0, 56.8, T);
        d.matte.style.opacity = (0.34 * logoIn).toFixed(3);
      } else {
        d.matte.style.opacity = '0';
      }
    }

    if (T >= 56.0) {
      const lt = T - 56.0;
      const inA = easeOutQuart(clamp(lt / 0.75, 0, 1));
      const scale = lerp(1.10, 1.0, easeOutExpo(clamp(lt / 1.4, 0, 1))) + (lt / 10.0) * 0.025;
      d.logoWrap.style.opacity = inA.toFixed(3);
      d.logoWrap.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(4)})`;
      d.logoTagline.style.opacity = smoothstep(1.3, 2.2, lt).toFixed(3);
    } else {
      d.logoWrap.style.opacity = '0';
    }
  }
}
