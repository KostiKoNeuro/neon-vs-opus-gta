/**
 * Solmara: Sun & Sirens — Master Game Orchestrator (Stage 5: Map & Language).
 * Connects PlayerSystem, PoliceSystem, MissionSystem, VFXSystem, GameAudio, GameUI,
 * Full-Screen Interactive WorldMap + Custom Waypoint GPS Routing (Story & Free Mode),
 * English/Russian Localization, New-Player Tutorial, Controls Screen, Free Mode Sandbox & Watch Mode.
 */

import * as THREE from 'three';
import { WorldPhysics } from './worldPhysics.js';
import { GameAudio } from './gameAudio.js';
import { VFXSystem } from './vfxSystem.js';
import { PlayerSystem } from './playerSystem.js';
import { PoliceSystem } from './policeSystem.js';
import { MissionSystem, MISSION_DEFS } from './missionSystem.js';
import { GameUI } from './gameUI.js';
import { WorldMap } from './worldMap.js';
import { TrailerDirector } from '../trailer/trailerDirector.js';
import {
  t,
  onLangChange,
  formatDistance,
  tDistrictName,
  tGarageName,
  tTeleportName,
  tMissionTitle,
} from '../i18n/i18n.js';

export const SANDBOX_VEHICLES = [
  { key: 'hyper',     name: 'Solmara V12 Proto',    tag: 'SUPERCAR',  color: '#00e5d8' },
  { key: 'conv',      name: 'Riviera Spider GT',    tag: 'SPORTS',    color: '#e63932' },
  { key: 'sedan',     name: 'Aurelia Saloon',       tag: 'COUPE',     color: '#2b6cb0' },
  { key: 'compact',   name: 'Coastal Urban SUV',    tag: 'SUV',       color: '#f0ece1' },
  { key: 'taxi',      name: 'Solmara Taxi',         tag: 'CAB',       color: '#f2b52c' },
  { key: 'police',    name: 'Policia Interceptor',  tag: 'PURSUIT',   color: '#4ea8ff' },
  { key: 'ambulance', name: 'Solmara Med-Response', tag: 'RESCUE',    color: '#ff645a' },
  { key: 'truck',     name: 'Porto Heavy Hauler',   tag: 'TRUCK',     color: '#e68422' },
  { key: 'firetruck', name: 'Solmara Fire Engine',  tag: 'HEAVY',     color: '#d92828' },
  { key: 'bus',       name: 'Solmara Transit Bus',  tag: 'TRANSIT',   color: '#2bb0a8' },
];

export const FREE_TELEPORT_SPOTS = [
  { id: 'plaza',   name: 'Avenida Aurelia',      x: 52.5,   z: 24.4,   yaw: Math.PI * 0.5 },
  { id: 'marina',  name: 'Marina Leap Ramp',     x: -145.0, z: 144.0,  yaw: Math.PI * 0.5 },
  { id: 'bridge',  name: 'Puente del Sol',       x: 135.0,  z: 141.0,  yaw: Math.PI * 0.5 },
  { id: 'cliff',   name: 'Cabo Helios Cliff',    x: -348.0, z: -135.0, yaw: -Math.PI * 0.15 },
  { id: 'harbor',  name: 'Porto Ferro Yard',     x: 312.0,  z: 52.0,   yaw: 0 },
  { id: 'hills',   name: 'Solvana Switchbacks',  x: -32.0,  z: -242.0, yaw: Math.PI * 0.72 },
];

export class GameManager {
  constructor({ scene, camera, renderer, cityData, lighting, dayNight, vehicles, pedestrians, livingWorld, cameraController, stage2Hud, ambientAudio, assets = null, postFx = null }) {
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.cityData = cityData;
    this.lighting = lighting;
    this.dayNight = dayNight;
    this.vehicles = vehicles;
    this.pedestrians = pedestrians;
    this.livingWorld = livingWorld;
    this.cameraController = cameraController;
    this.stage2Hud = stage2Hud;
    this.ambientAudio = ambientAudio;
    this.assets = assets;
    this.postFx = postFx;

    // Modes: 'title' | 'playing' | 'paused' | 'map' | 'watch' | 'outcome' | 'trailer'
    this.state = 'title';
    this.freeMode = false;
    this.elapsed = 0;
    this.outcomeTimer = 0;
    this.garageCooldown = 0;
    this.qualityMode = 'High';
    this.lowFpsStreak = 0;

    // Custom Map Waypoint (Works in BOTH Story Mode AND Free Mode!)
    this.customWaypoint = null; // null | { x, z, districtId }
    this.customWaypointPath = [];
    this.wpRepathTimer = 0;

    // New-Player Onboarding Tutorial State (0 = off/done, 1..3 = active step)
    this.tutorialStep = 0;
    this.tutorialStep3Timer = 0;
    this.tutorialDismissed = false;

    // Build all gameplay modules wired with real CC0 3D GLB assets!
    this.worldPhysics = new WorldPhysics(cityData);
    this.audio = new GameAudio();
    this.vfx = new VFXSystem(cityData, this.worldPhysics);
    scene.add(this.vfx.group);

    this.player = new PlayerSystem({
      scene,
      camera,
      domElement: renderer.domElement,
      cityData,
      worldPhysics: this.worldPhysics,
      vehicles,
      pedestrians,
      vfx: this.vfx,
      audio: this.audio,
      assets,
    });

    this.police = new PoliceSystem({
      scene,
      cityData,
      worldPhysics: this.worldPhysics,
      vehicles,
      pedestrians,
      livingWorld,
      vfx: this.vfx,
      audio: this.audio,
      assets,
    });

    this.missions = new MissionSystem({
      scene,
      cityData,
      worldPhysics: this.worldPhysics,
      vehicles,
      pedestrians,
      police: this.police,
      vfx: this.vfx,
      audio: this.audio,
      assets,
    });

    this.ui = new GameUI(cityData, {
      sandboxVehicles: SANDBOX_VEHICLES,
      teleportSpots: FREE_TELEPORT_SPOTS,
    });

    this.worldMap = new WorldMap(cityData, this.worldPhysics);
    this.trailer = new TrailerDirector(this);
    this.trailer.onFinished = () => this.returnToTitleFromTrailer();

    this._wireCallbacks();
    this._bindGlobalKeys();

    // Refresh map & HUD immediately when player switches language!
    onLangChange(() => {
      this.worldMap.refreshStrings(this.freeMode);
      if (this.worldMap.isOpen) {
        this.worldMap.updateSnapshot(this._buildMapSnapshot());
      }
      if (this.state === 'paused') {
        this.ui.refreshPauseMissionList(this.missions, this.player, this.freeMode);
      }
    });

    // Open on Title Screen over living sunlit city tour!
    this.stage2Hud.setVisible(false);
    this.cameraController.setMode('tour');
    this.cameraController.setInputEnabled(false);
    this.player.setActive(false);
    this.ui.setScreenState('title');
  }

  _buildMapSnapshot() {
    return {
      player: this.player,
      police: this.police,
      missions: this.missions,
      vfx: this.vfx,
      vehicles: this.vehicles,
      customWaypoint: this.customWaypoint,
      customWaypointPath: this.customWaypointPath,
      freeMode: this.freeMode,
      elapsed: this.elapsed,
    };
  }

  _wireCallbacks() {
    // Player -> Police / Mission / UI
    this.player.onCrime = (type, x, z, minStars) => {
      if (this.freeMode) return;
      this.police.reportCrime(type, x, z, minStars);
    };
    this.player.onShot = (shot) => {
      if (this.freeMode) return;
      this.missions.handlePlayerShot(shot, this.player);
    };
    this.player.onToast = (txt, kind) => this.ui.showToast(txt, kind);
    this.player.onCashGain = (amt) => this.ui.showCashPopup(amt);
    this.player.onPlayerDied = () => {
      if (this.freeMode) {
        this.player.hp = this.player.maxHp;
        this.player.armor = this.player.maxArmor;
        this.ui.showToast(t('toast.freeModeRestored'), 'bonus');
        return;
      }
      this.triggerOutcome('FLATLINED');
    };
    this.player.onVehicleExploded = (v) => {
      if (!this.freeMode && v.isPolice) {
        this.police.reportCrime('destroy_police', this.player.position.x, this.player.position.z, Math.max(3, this.police.stars + 1));
        this.ui.showToast(t('toast.copWrecked'), 'alert');
      }
    };
    this.player.onGarageEnter = (garage, v) => {
      if (this.garageCooldown > 0) return;
      const needsRepair = v.hp < v.maxHp;
      const needsHeat = !this.freeMode && this.police.stars > 0 && !this.police.spotted;
      if (!needsRepair && !needsHeat && !this.freeMode) return;
      if (!this.freeMode && this.player.cash < 250 && needsRepair) {
        this.ui.showToast(t('toast.needGarageCash'), 'info');
        this.garageCooldown = 3.0;
        return;
      }
      this.garageCooldown = 4.5;
      if (!this.freeMode) {
        const cost = Math.min(this.player.cash, 250);
        if (cost > 0) this.player.addCash(-cost, 'COSTA AUTO BAY');
      }
      this.player.repairAndRespray(v);
      const gName = tGarageName(garage.id).toUpperCase();
      if (needsHeat) {
        this.police.clearWanted(true);
        this.ui.showToast(t('toast.garageHeatCleared', { name: gName }), 'bonus');
      } else {
        this.ui.showToast(t('toast.garageRepaired', { name: gName }), 'bonus');
      }
    };

    // Police -> UI / Outcome
    this.police.onStarsChanged = (stars, prev) => {
      if (stars === 0) {
        this.ui.resetWantedVisuals();
      } else if (stars > prev) {
        this.ui.showToast(`${'★'.repeat(stars)} ${t(`toast.wanted.${stars}`)}`, 'alert');
      }
    };
    this.police.onEscaped = (oldStars, bonus) => {
      this.player.pursuitsEscaped++;
      this.ui.showToast(t('toast.escaped', { stars: oldStars, bonus }), 'mission');
    };
    this.police.onDetained = () => this.triggerOutcome('DETAINED');
    this.police.onToast = (txt, kind) => this.ui.showToast(txt, kind);

    // Missions -> UI
    this.missions.onRadio = (txt) => this.ui.showRadio(txt);
    this.missions.onToast = (txt, kind) => this.ui.showToast(txt, kind);

    // UI Buttons — Story, Free Mode, Trailer, Watch Mode, Map, Pause & Sandbox Toys!
    this.ui.onStartGame = () => this.startGame({ freeMode: false });
    this.ui.onReturnFromWatch = () => this.startGame({ freeMode: this.freeMode });
    this.ui.onStartFreeMode = () => this.startFreeMode();
    this.ui.onStartTrailer = () => this.startTrailer();
    this.ui.onSwitchMode = (isFree) => this.switchMode(isFree);
    this.ui.onEnterWatchMode = (mode) => this.enterWatchMode(mode);
    this.ui.onResumeGame = () => this.resumeGame();
    this.ui.onOpenWorldMap = () => this.openWorldMap();
    this.ui.onDismissTutorial = () => {
      this.tutorialDismissed = true;
      this.tutorialStep = 0;
      this.ui.setTutorialStep(0);
    };
    this.ui.onSelectMission = (id) => {
      if (this.freeMode) this.switchMode(false);
      this.resumeGame();
      const def = MISSION_DEFS[id];
      if (def) {
        const d = Math.hypot(this.player.position.x - def.startX, this.player.position.z - def.startZ);
        if (d > 280) {
          this.player.spawnAt(def.startX - 10, def.startZ + 4, 0);
        }
        this.missions.startMission(id, this.player);
      }
    };
    this.ui.onSetTime = (hour) => this.dayNight.setHour(hour, false);
    this.ui.onToggleAudio = () => this.audio.toggle();
    this.ui.onToggleQuality = () => this.toggleQuality();
    this.ui.onRespawnNow = () => this.respawnAfterOutcome();

    // Full-Screen Map callbacks
    this.worldMap.onClose = () => this.closeWorldMap();
    this.worldMap.onOpenMenu = () => {
      this.worldMap.close();
      this.pauseGame();
    };
    this.worldMap.onSetWaypoint = (x, z, snapped) => this.setCustomWaypoint(x, z, snapped);
    this.worldMap.onClearWaypoint = () => this.clearCustomWaypoint(true);
    this.worldMap.onTeleportToWaypoint = () => this.teleportToCustomWaypoint();

    // Free Mode Sandbox Toy Callbacks
    this.ui.onSpawnVehicle = (key) => this.spawnFreeVehicle(key, true);
    this.ui.onDropRamp = () => this.dropPortableRamp();
    this.ui.onClearRamps = () => {
      this.vfx.clearPortableRamps();
      this.ui.showToast(t('toast.rampsCleared'), 'info');
    };
    this.ui.onHydraulicsHop = () => this.triggerStuntHop();
    this.ui.onResprayCurrent = () => this.resprayCurrentVehicle();
    this.ui.onToggleInfNitro = () => this.toggleInfiniteNitro();
    this.ui.onToggleLowGrav = () => this.toggleLowGravity();
    this.ui.onTeleportSpot = (spotId) => this.teleportToSpot(spotId);
  }

  _bindGlobalKeys() {
    window.addEventListener('keydown', (e) => {
      if (this.ui.isControlsOpen()) {
        if (e.code === 'Escape' || e.code === 'F1') {
          e.preventDefault();
          this.ui.toggleControlsModal(false);
        }
        return;
      }

      if (e.code === 'F1' && (this.state === 'title' || this.state === 'paused' || this.state === 'playing')) {
        e.preventDefault();
        if (this.state === 'playing') this.pauseGame();
        this.ui.toggleControlsModal(true);
        return;
      }

      if (this.state === 'trailer') {
        if (e.code === 'Escape') {
          e.preventDefault();
          this.stopTrailer();
        }
        return;
      }

      if (this.state === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          this.startGame({ freeMode: false });
        }
        return;
      }

      if (this.state === 'outcome') {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          this.respawnAfterOutcome();
        }
        return;
      }

      if (this.state === 'watch') {
        if (e.code === 'Escape' || e.code === 'Enter') {
          e.preventDefault();
          this.startGame({ freeMode: this.freeMode });
        }
        return;
      }

      // Full-Screen Map toggle via [M] (works in playing, paused, and map states!)
      if (e.code === 'KeyM' && (this.state === 'playing' || this.state === 'paused' || this.state === 'map')) {
        e.preventDefault();
        this.toggleWorldMap();
        return;
      }

      if (this.state === 'map') {
        if (e.code === 'Escape' || e.code === 'Tab') {
          e.preventDefault();
          this.closeWorldMap();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'Tab') {
        e.preventDefault();
        if (this.ui.isSpawnerOpen()) {
          this.ui.toggleSpawner(false);
          return;
        }
        if (this.state === 'playing') this.pauseGame();
        else if (this.state === 'paused') this.resumeGame();
        return;
      }

      if (this.state === 'playing') {
        if (e.code === 'KeyN' && !this.freeMode) {
          if (!this.missions.activeMission) {
            this.missions.startMission(this.missions.nextMissionId, this.player);
          } else {
            this.ui.showToast(t('toast.activeMission', { title: tMissionTitle(this.missions.activeMission.id) }), 'info');
          }
        } else if (e.code === 'KeyU') {
          const on = this.audio.toggle();
          this.ui.setSoundEnabled(on);
          this.ui.showToast(on ? t('toast.audioOn') : t('toast.audioMuted'), 'info');
        } else if (e.code === 'KeyH') {
          this.ui.toggleHudVisibility();
        } else if (e.code === 'KeyR' && !this.freeMode && !this.player.vehicle && this.missions.activeMission) {
          this.missions.startMission(this.missions.activeMission.id, this.player);
        } else if (this.freeMode) {
          if (e.code === 'KeyV') {
            e.preventDefault();
            this.ui.toggleSpawner();
          } else if (e.code === 'KeyB') {
            e.preventDefault();
            this.dropPortableRamp();
          } else if (e.code === 'KeyX') {
            e.preventDefault();
            this.triggerStuntHop();
          } else if (e.code === 'KeyO') {
            e.preventDefault();
            this.resprayCurrentVehicle();
          } else if (e.code === 'KeyI') {
            e.preventDefault();
            this.toggleInfiniteNitro();
          } else if (e.code === 'KeyL') {
            e.preventDefault();
            this.toggleLowGravity();
          }
        }
      }
    });
  }

  // ---- Full-Screen Map & Custom Waypoint Guidance ----

  openWorldMap() {
    if (this.state !== 'playing' && this.state !== 'paused') return;
    this.state = 'map';
    this.player.setActive(false);
    this.ui.toggleSpawner(false);
    this.ui.setScreenState('map');
    if (this.tutorialStep === 2) {
      this._advanceTutorial(3);
    }
    this.worldMap.open(this._buildMapSnapshot());
  }

  closeWorldMap() {
    if (this.state !== 'map') return;
    this.worldMap.close();
    this.resumeGame();
  }

  toggleWorldMap() {
    if (this.state === 'map') this.closeWorldMap();
    else this.openWorldMap();
  }

  setCustomWaypoint(x, z, snapped = false) {
    const distObj = this.cityData.getDistrictAt(x, z);
    const districtId = distObj ? distObj.id : 'aurelia';
    this.customWaypoint = { x, z, districtId };
    this.customWaypointPath = this.worldPhysics.findRoadPath(this.player.position.x, this.player.position.z, x, z);
    this.wpRepathTimer = 0.4;
    this.audio.playPickup(false);

    let routeMeters = Math.hypot(x - this.player.position.x, z - this.player.position.z);
    if (this.customWaypointPath && this.customWaypointPath.length >= 2) {
      routeMeters = 0;
      for (let i = 1; i < this.customWaypointPath.length; i++) {
        routeMeters += Math.hypot(
          this.customWaypointPath[i].x - this.customWaypointPath[i - 1].x,
          this.customWaypointPath[i].z - this.customWaypointPath[i - 1].z
        );
      }
    }
    const distStr = formatDistance(routeMeters);
    const distName = tDistrictName(districtId);
    this.ui.showToast(
      snapped
        ? t('map.toast.markSnapped', { district: distName })
        : t('map.toast.markSet', { district: distName, dist: distStr }),
      'bonus'
    );
    if (this.worldMap.isOpen) {
      this.worldMap.updateSnapshot(this._buildMapSnapshot());
    }
  }

  clearCustomWaypoint(showToast = false) {
    if (!this.customWaypoint) return;
    this.customWaypoint = null;
    this.customWaypointPath = [];
    if (showToast) this.ui.showToast(t('map.toast.markCleared'), 'info');
    if (this.worldMap.isOpen) {
      this.worldMap.updateSnapshot(this._buildMapSnapshot());
    }
  }

  teleportToCustomWaypoint() {
    if (!this.freeMode || !this.customWaypoint) return;
    const { x, z, districtId } = this.customWaypoint;
    const surf = this.worldPhysics.getPlayableSurface(x, z);
    const p = this.player;
    const yaw = p.vehicle ? p.vehicle.heading : p.heading;
    if (p.vehicle) {
      const v = p.vehicle;
      v.position.set(x, surf.y + 0.08, z);
      v.speed = 0;
      v.velY = 0;
      v.airborne = false;
      p.vehVelX = 0;
      p.vehVelZ = 0;
      p.position.copy(v.position);
      p.camCurrentPos.set(x - Math.sin(yaw) * 8, surf.y + 3.2, z - Math.cos(yaw) * 8);
    } else {
      p.spawnAt(x, z, yaw);
    }
    this.vfx.spawnSparks(x, surf.y + 1.2, z, 16, 0xf255e8);
    this.audio.playPickup(true);
    this.clearCustomWaypoint(false);
    this.closeWorldMap();
    this.ui.showToast(t('toast.teleported', { name: tDistrictName(districtId).toUpperCase() }), 'bonus');
  }

  _advanceTutorial(nextStep) {
    if (this.tutorialDismissed || this.freeMode) return;
    this.tutorialStep = nextStep;
    if (nextStep === 3) this.tutorialStep3Timer = 11.0;
    this.ui.setTutorialStep(this.tutorialStep);
  }

  _applyModeFlags(freeMode) {
    this.freeMode = Boolean(freeMode);
    this.player.freeMode = this.freeMode;
    this.police.freeMode = this.freeMode;
    this.missions.freeMode = this.freeMode;

    if (this.freeMode) {
      this.police.clearWanted(true);
      if (this.missions.activeMission) this.missions.cancelMission('');
      this.ui.resetWantedVisuals();
      this.player.hp = this.player.maxHp;
      this.player.armor = this.player.maxArmor;
      this.player.turbo = 100;
      this.player.infiniteNitro = true;
      this.player.cash = Math.max(this.player.cash, 25000);
    } else {
      this.player.infiniteNitro = false;
      this.player.lowGravity = false;
      this.vfx.clearPortableRamps();
      this.ui.toggleSpawner(false);
    }
    this.ui.setFreeModeUI(this.freeMode, {
      infiniteNitro: this.player.infiniteNitro,
      lowGravity: this.player.lowGravity,
    });
    this.worldMap.refreshStrings(this.freeMode);
  }

  startGame({ freeMode = false } = {}) {
    this.audio.unlock();
    const firstLaunch = this.state === 'title';
    this._applyModeFlags(freeMode);
    this.state = 'playing';
    this.worldMap.close();
    this.stage2Hud.setVisible(false);
    this.cameraController.setInputEnabled(false);
    this.player.setActive(true);
    this.ui.setScreenState('playing');
    this.lighting.setShadowRange(115);

    if (firstLaunch) {
      // Fresh spawn on open sunlit Avenida Aurelia right beside the red Riviera Spider GT!
      this.dayNight.setHour(16.6, false);
      this.player.spawnAt(54.8, 27.4, Math.PI * 0.5);
      const sc = this.vehicles.starterCar;
      if (sc) {
        const y = this.worldPhysics.getPlayableSurface(59.5, 24.4).y + 0.02;
        sc.hidden = false;
        sc.destroyed = false;
        sc.hp = sc.maxHp;
        sc.position.set(59.5, y, 24.4);
        sc.heading = Math.PI * 0.5;
        sc.isParked = true;
        sc.aiControlled = false;
      }
      if (this.freeMode) {
        this.ui.showToast(t('toast.freeStart'), 'bonus');
      } else {
        this._advanceTutorial(1);
        this.ui.showRadio(t('toast.storyRadioStart'));
        this.ui.showToast(t('toast.storyStart'), 'mission');
      }
    }
  }

  startFreeMode() {
    if (this.state === 'title') {
      this.startGame({ freeMode: true });
    } else {
      this.switchMode(true);
      this.resumeGame();
    }
  }

  switchMode(isFree) {
    this._applyModeFlags(isFree);
    if (this.state === 'paused') {
      this.resumeGame();
    }
    if (isFree) {
      this.ui.showToast(t('toast.modeFree'), 'bonus');
    } else {
      this.ui.showToast(t('toast.modeStory'), 'mission');
    }
  }

  // ---- Free Mode Sandbox Toys ----

  spawnFreeVehicle(key, autoBoard = true) {
    if (!this.freeMode) return null;
    const p = this.player;
    const oldVeh = p.vehicle;
    const heading = oldVeh ? oldVeh.heading : p.heading;
    const fwdX = Math.sin(heading);
    const fwdZ = Math.cos(heading);

    let spawnX = p.position.x + fwdX * 7.2;
    let spawnZ = p.position.z + fwdZ * 7.2;

    if (oldVeh && autoBoard) {
      spawnX = oldVeh.position.x;
      spawnZ = oldVeh.position.z;
      oldVeh.releaseControl();
      if (oldVeh.role === 'sandbox') {
        oldVeh.hidden = true;
        oldVeh.position.set(0, -500, 0);
      } else {
        oldVeh.position.x -= fwdX * 6.0;
        oldVeh.position.z -= fwdZ * 6.0;
      }
      p.vehicle = null;
    }

    const surf = this.worldPhysics.getPlayableSurface(spawnX, spawnZ);
    const v = this.vehicles.spawnSandboxVehicle(key, spawnX, surf.y, spawnZ, heading);
    if (!v) return null;

    this.vfx.spawnSparks(spawnX, surf.y + 1.0, spawnZ, 18, 0x4be3db);
    this.audio.playPickup(true);
    this.ui.toggleSpawner(false);

    if (autoBoard) {
      p.carTransition = null;
      p.vehicle = v;
      v.takeControl();
      p.hero.root.visible = false;
      p.position.copy(v.position);
      p.heading = v.heading;
      p.vehVelX = 0;
      p.vehVelZ = 0;
      p.turbo = 100;
      p.camBaseYaw = v.heading;
      p.camLookOffYaw = 0;
      p.camLookOffPitch = 0;
    }

    const label = p.getVehicleLabel(v);
    this.ui.showToast(t('toast.spawned', { label: label.toUpperCase() }), 'bonus');
    return v;
  }

  dropPortableRamp() {
    if (!this.freeMode) return null;
    const p = this.player;
    const heading = p.vehicle ? p.vehicle.heading : p.heading;
    const dist = p.vehicle ? 22.0 : 14.0;
    const rx = p.position.x + Math.sin(heading) * dist;
    const rz = p.position.z + Math.cos(heading) * dist;
    const ramp = this.vfx.placePortableRamp(rx, rz, heading);
    this.audio.playRampDrop();
    this.ui.showToast(t('toast.rampDropped'), 'bonus');
    return ramp;
  }

  triggerStuntHop() {
    if (!this.freeMode) return false;
    if (this.player.vehicle) {
      if (this.player.triggerVehicleHop()) {
        this.audio.playHydraulicsHop();
        this.ui.showToast(t('toast.stuntHop'), 'bonus');
        return true;
      }
      return false;
    }
    if (this.player.onGround) {
      this.player.velocity.y = this.player.lowGravity ? 15.0 : 11.2;
      this.player.onGround = false;
      this.audio.playHydraulicsHop();
      return true;
    }
    return false;
  }

  resprayCurrentVehicle() {
    const v = this.player.vehicle || this.player.nearbyVehicle;
    if (!v) {
      this.ui.showToast(t('toast.needCarRespray'), 'info');
      return;
    }
    this.player.repairAndRespray(v);
    this.ui.showToast(t('toast.resprayed', { label: this.player.getVehicleLabel(v).toUpperCase() }), 'bonus');
  }

  toggleInfiniteNitro() {
    this.player.infiniteNitro = !this.player.infiniteNitro;
    if (this.player.infiniteNitro) this.player.turbo = 100;
    this.ui.setFreeModeUI(this.freeMode, {
      infiniteNitro: this.player.infiniteNitro,
      lowGravity: this.player.lowGravity,
    });
    this.ui.showToast(this.player.infiniteNitro ? t('toast.infNitroOn') : t('toast.infNitroOff'), 'bonus');
    return this.player.infiniteNitro;
  }

  toggleLowGravity() {
    this.player.lowGravity = !this.player.lowGravity;
    this.ui.setFreeModeUI(this.freeMode, {
      infiniteNitro: this.player.infiniteNitro,
      lowGravity: this.player.lowGravity,
    });
    this.ui.showToast(this.player.lowGravity ? t('toast.lowGravOn') : t('toast.lowGravOff'), 'bonus');
    return this.player.lowGravity;
  }

  teleportToSpot(spotId) {
    const spot = FREE_TELEPORT_SPOTS.find((s) => s.id === spotId);
    if (!spot) return;
    const surf = this.worldPhysics.getPlayableSurface(spot.x, spot.z);
    const p = this.player;
    if (p.vehicle) {
      const v = p.vehicle;
      v.position.set(spot.x, surf.y + 0.08, spot.z);
      v.heading = spot.yaw;
      v.speed = 0;
      v.velY = 0;
      v.airborne = false;
      v.pitch = 0;
      v.roll = 0;
      p.vehVelX = 0;
      p.vehVelZ = 0;
      p.position.copy(v.position);
      p.heading = spot.yaw;
      p.camBaseYaw = spot.yaw;
      p.camYaw = spot.yaw;
      p.camLookOffYaw = 0;
      p.camLookOffPitch = 0;
      p.camCurrentPos.set(spot.x - Math.sin(spot.yaw) * 8, surf.y + 3.2, spot.z - Math.cos(spot.yaw) * 8);
    } else {
      p.spawnAt(spot.x, spot.z, spot.yaw);
    }
    this.vfx.spawnSparks(spot.x, surf.y + 1.2, spot.z, 16, 0xffd452);
    this.audio.playPickup(false);
    this.ui.showToast(t('toast.teleported', { name: tTeleportName(spot.id).toUpperCase() }), 'bonus');
  }

  pauseGame() {
    this.state = 'paused';
    this.worldMap.close();
    this.player.setActive(false);
    this.ui.toggleSpawner(false);
    this.ui.refreshPauseMissionList(this.missions, this.player, this.freeMode);
    this.ui.setScreenState('paused');
  }

  resumeGame() {
    this.state = 'playing';
    this.worldMap.close();
    this.player.setActive(true);
    this.ui.setScreenState('playing');
  }

  enterWatchMode(camMode = 'tour') {
    this.state = 'watch';
    this.worldMap.close();
    this.player.setActive(false);
    this.police.clearWanted(true);
    this.dayNight.paused = false;
    this.cameraController.setInputEnabled(true);
    this.cameraController.setMode(camMode);
    this.lighting.setShadowRange(270);
    this.stage2Hud.setVisible(true);
    this.ui.setScreenState('watch');
  }

  startTrailer() {
    if (this.state === 'trailer') return;
    this.worldMap.close();
    this.ui.toggleControlsModal(false);
    this.ui.toggleSpawner(false);
    this.player.setActive(false);
    this.police.clearWanted(true);
    this.stage2Hud.setVisible(false);
    this.cameraController.setInputEnabled(false);
    this.audio.update(0.016, { paused: true });

    this.state = 'trailer';
    this.ui.setScreenState('trailer');
    this.trailer.start();
  }

  stopTrailer() {
    if (this.state !== 'trailer') return;
    this.trailer.stop(true);
  }

  returnToTitleFromTrailer() {
    this.state = 'title';
    this.stage2Hud.setVisible(false);
    this.cameraController.setInputEnabled(false);
    this.cameraController.setMode('tour');
    this.player.setActive(false);
    this.ui.setScreenState('title');
  }

  triggerOutcome(type) {
    if (this.state === 'outcome') return;
    this.state = 'outcome';
    this.worldMap.close();
    this.outcomeTimer = 3.2;
    this.player.setActive(false);
    this.audio.playOutcomeSting();

    const penalty = Math.min(this.player.cash, 150);
    this.player.cash = Math.max(0, this.player.cash - penalty);

    if (this.missions.activeMission) {
      this.missions.cancelMission('');
    }
    this.police.clearWanted(true);
    this.ui.showOutcome(type, penalty);
  }

  respawnAfterOutcome() {
    if (this.state !== 'outcome') return;
    this.state = 'playing';
    this.player.setActive(true);
    this.player.spawnAt(54.8, 27.4, Math.PI * 0.5);
    this.player.hp = this.player.maxHp;
    this.player.armor = 50;
    this.police.clearWanted(true);
    this.ui.resetWantedVisuals();

    const sc = this.vehicles.starterCar;
    if (sc) {
      const y = this.worldPhysics.getPlayableSurface(59.5, 24.4).y + 0.02;
      sc.hidden = false;
      sc.destroyed = false;
      sc.hp = sc.maxHp;
      sc.burnFuse = 0;
      sc.position.set(59.5, y, 24.4);
      sc.heading = Math.PI * 0.5;
      sc.isParked = true;
      sc.aiControlled = false;
      sc.playerControlled = false;
      this.vehicles.setVehicleColor(sc, 0xe63932);
    }

    this.ui.setScreenState('playing');
    this.ui.showToast(t('toast.backOnStreets'), 'info');
  }

  toggleQuality() {
    if (this.qualityMode === 'High') {
      this.qualityMode = 'Performance';
      this.renderer.setPixelRatio(1.0);
      this.lighting.sunLight.castShadow = false;
      if (this.postFx) this.postFx.setEnabled(false);
    } else {
      this.qualityMode = 'High';
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.lighting.sunLight.castShadow = true;
      if (this.postFx) {
        this.postFx.setEnabled(true);
        this.postFx.setSize(window.innerWidth, window.innerHeight);
      }
    }
    return this.qualityMode;
  }

  /** Called every frame by main.js */
  update(dt, dayState, fps) {
    const step = Math.min(dt, 0.05);
    this.elapsed += step;
    if (this.garageCooldown > 0) this.garageCooldown -= step;

    if (this.state === 'outcome') {
      this.outcomeTimer -= step;
      this.camera.position.y += step * 2.2;
      this.camera.lookAt(this.player.position);
      this.vfx.update(step);
      this.audio.update(step, { paused: true });
      if (this.outcomeTimer <= 0) this.respawnAfterOutcome();
      return;
    }

    if (this.state === 'playing') {
      const activeBarricades = this.police.barricades;
      const nightFactor = dayState?.cityLightFactor || 0;
      this.player.update(step, { extraObstacles: activeBarricades, nightFactor });
      this.police.update(step, this.player);
      this.missions.update(step, this.player, this.customWaypoint);
      this.vfx.update(step);

      // Update Custom Waypoint GPS Road Path & Arrival Detection (Story & Free Mode!)
      if (this.customWaypoint) {
        const dWp = Math.hypot(
          this.customWaypoint.x - this.player.position.x,
          this.customWaypoint.z - this.player.position.z
        );
        if (dWp < 15.0) {
          this.clearCustomWaypoint(false);
          this.audio.playPickup(true);
          this.ui.showToast(t('map.toast.markReached'), 'bonus');
        } else {
          this.wpRepathTimer -= step;
          if (this.wpRepathTimer <= 0) {
            this.wpRepathTimer = 0.42;
            this.customWaypointPath = this.worldPhysics.findRoadPath(
              this.player.position.x,
              this.player.position.z,
              this.customWaypoint.x,
              this.customWaypoint.z
            );
          }
        }
      }

      // Advance Contextual New-Player Tutorial smoothly!
      if (!this.freeMode && !this.tutorialDismissed && this.tutorialStep > 0) {
        if (this.tutorialStep === 1 && (this.player.vehicle || this.missions.activeMission)) {
          this._advanceTutorial(2);
        } else if (this.tutorialStep === 2 && this.missions.activeMission) {
          this._advanceTutorial(3);
        } else if (this.tutorialStep === 3) {
          this.tutorialStep3Timer -= step;
          if (this.tutorialStep3Timer <= 0) {
            this.tutorialDismissed = true;
            this.tutorialStep = 0;
            this.ui.setTutorialStep(0);
          }
        }
      }

      // Update continuous engine, drift screech, sirens & chase bass!
      const v = this.player.vehicle;
      const accelIn = (this.player.keys.has('KeyW') || this.player.keys.has('ArrowUp')) ? 1 : 0;
      this.audio.update(step, {
        inVehicle: Boolean(v),
        speed: v ? v.speed : 0,
        maxSpeed: v ? this.player.getVehicleHandling(v).topSpeed : 35,
        throttle: accelIn,
        driftAmount: this.player.driftAmount,
        vehicleType: v ? (v.missionTag === 'hyper' ? 'hyper' : v.type) : 'sedan',
        turboActive: this.player.turboActive,
        sirenIntensity: this.freeMode ? 0 : this.police.sirenIntensity,
        chaseIntensity: (!this.freeMode && this.police.stars >= 2 && this.police.spotted) ? Math.min(1, (this.police.stars - 1) / 3) : 0,
        paused: false,
      });

      this.ui.update(step, {
        player: this.player,
        police: this.police,
        missions: this.missions,
        vfx: this.vfx,
        vehicles: this.vehicles,
        customWaypoint: this.customWaypoint,
        customWaypointPath: this.customWaypointPath,
        dayState,
        fps,
        elapsed: this.elapsed,
        camera: this.camera,
        freeMode: this.freeMode,
      });

      // Keep sun shadow frustum tightly centered on Marco / player car!
      this.lighting.updateShadowFocus(this.player.position);
    } else if (this.state === 'trailer') {
      this.vfx.update(step);
      this.audio.update(step, { paused: true });
    } else if (this.state === 'paused' || this.state === 'map') {
      this.audio.update(step, { paused: true });
      if (this.state === 'map') {
        this.worldMap.updateSnapshot(this._buildMapSnapshot());
      }
    } else {
      this.vfx.update(step);
      this.audio.update(step, { paused: true });
    }
  }

  getFocusPoint() {
    if (this.state === 'trailer') {
      return this.trailer.focusPoint;
    }
    if (this.state === 'playing' || this.state === 'paused' || this.state === 'map' || this.state === 'outcome') {
      return this.player.position;
    }
    return this.cameraController.target;
  }

  isGameCameraActive() {
    return this.state === 'playing' || this.state === 'paused' || this.state === 'map' || this.state === 'outcome' || this.state === 'trailer';
  }
}
