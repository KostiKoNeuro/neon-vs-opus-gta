/**
 * Solmara: Sun & Sirens — Master Game Orchestrator.
 * Connects PlayerSystem, PoliceSystem, MissionSystem, VFXSystem, GameAudio, GameUI,
 * Watch Mode (Stage 1–2 Tour / Free Flight / Orbit), Busted/Wasted respawn flow,
 * Adaptive Performance Guard, and Clean Runtime Telemetry (`window.__SOLMARA__.game`).
 */

import * as THREE from 'three';
import { WorldPhysics } from './worldPhysics.js';
import { GameAudio } from './gameAudio.js';
import { VFXSystem } from './vfxSystem.js';
import { PlayerSystem } from './playerSystem.js';
import { PoliceSystem } from './policeSystem.js';
import { MissionSystem, MISSION_DEFS } from './missionSystem.js';
import { GameUI } from './gameUI.js';

export class GameManager {
  constructor({ scene, camera, renderer, cityData, lighting, dayNight, vehicles, pedestrians, livingWorld, cameraController, stage2Hud, ambientAudio }) {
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

    // Modes: 'title' | 'playing' | 'paused' | 'watch' | 'outcome'
    this.state = 'title';
    this.elapsed = 0;
    this.outcomeTimer = 0;
    this.garageCooldown = 0;
    this.qualityMode = 'High';
    this.lowFpsStreak = 0;

    // Build all Stage 3 gameplay modules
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
    });

    this.ui = new GameUI(cityData);

    this._wireCallbacks();
    this._bindGlobalKeys();

    // Open on Title Screen over living sunlit city tour!
    this.stage2Hud.setVisible(false);
    this.cameraController.setMode('tour');
    this.cameraController.setInputEnabled(false);
    this.player.setActive(false);
    this.ui.setScreenState('title');
  }

  _wireCallbacks() {
    // Player -> Police / Mission / UI
    this.player.onCrime = (type, x, z, minStars) => this.police.reportCrime(type, x, z, minStars);
    this.player.onShot = (shot) => this.missions.handlePlayerShot(shot, this.player);
    this.player.onToast = (txt, kind) => this.ui.showToast(txt, kind);
    this.player.onCashGain = (amt) => this.ui.showCashPopup(amt);
    this.player.onPlayerDied = () => this.triggerOutcome('WASTED');
    this.player.onVehicleExploded = (v) => {
      if (v.isPolice) {
        this.police.reportCrime('destroy_police', this.player.position.x, this.player.position.z, Math.max(3, this.police.stars + 1));
        this.ui.showToast('POLICE CRUISER WRECKED!', 'alert');
      }
    };
    this.player.onGarageEnter = (garage, v) => {
      if (this.garageCooldown > 0) return;
      const needsRepair = v.hp < v.maxHp;
      const needsHeat = this.police.stars > 0 && !this.police.spotted;
      if (!needsRepair && !needsHeat) return;
      if (this.player.cash < 250 && needsRepair) {
        this.ui.showToast('NEED $250 FOR PAY & SPRAY', 'info');
        this.garageCooldown = 3.0;
        return;
      }
      this.garageCooldown = 5.0;
      const cost = Math.min(this.player.cash, 250);
      if (cost > 0) this.player.addCash(-cost, 'PAY & SPRAY');
      this.player.repairAndRespray(v);
      if (needsHeat) {
        this.police.clearWanted(true);
        this.ui.showToast(`${garage.name.toUpperCase()} — REPAIRED & HEAT CLEARED!`, 'bonus');
      } else {
        this.ui.showToast(`${garage.name.toUpperCase()} — REPAIRED & RESPRAYED!`, 'bonus');
      }
    };

    // Police -> UI / Outcome
    this.police.onStarsChanged = (stars, prev) => {
      if (stars === 0) {
        this.ui.resetWantedVisuals();
      } else if (stars > prev) {
        const labels = ['', 'PATROL ALERT', 'ACTIVE PURSUIT', 'ROADBLOCKS & CHOPPER', 'HARBOR LOCKDOWN', 'CITYWIDE SIEGE'];
        this.ui.showToast(`★`.repeat(stars) + ` ${labels[stars]}`, 'alert');
      }
    };
    this.police.onEscaped = (oldStars, bonus) => {
      this.player.pursuitsEscaped++;
      this.ui.showToast(`ESCAPED ${oldStars}★ PURSUIT! +$${bonus}`, 'mission');
    };
    this.police.onBusted = () => this.triggerOutcome('BUSTED');
    this.police.onToast = (txt, kind) => this.ui.showToast(txt, kind);

    // Missions -> UI
    this.missions.onRadio = (txt) => this.ui.showRadio(txt);
    this.missions.onToast = (txt, kind) => this.ui.showToast(txt, kind);

    // UI Buttons
    this.ui.onStartGame = () => this.startGame();
    this.ui.onEnterWatchMode = (mode) => this.enterWatchMode(mode);
    this.ui.onResumeGame = () => this.resumeGame();
    this.ui.onSelectMission = (id) => {
      this.resumeGame();
      // Teleport starter car or player cleanly near mission start if desired? Keep player where they are, or teleport gently if far!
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
  }

  _bindGlobalKeys() {
    window.addEventListener('keydown', (e) => {
      if (this.state === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          this.startGame();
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
          this.startGame();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'Tab') {
        e.preventDefault();
        if (this.state === 'playing') this.pauseGame();
        else if (this.state === 'paused') this.resumeGame();
        return;
      }

      if (this.state === 'playing') {
        if (e.code === 'KeyN') {
          if (!this.missions.activeMission) {
            this.missions.startMission(this.missions.nextMissionId, this.player);
          } else {
            this.ui.showToast(`ACTIVE: ${this.missions.activeMission.def.title}`, 'info');
          }
        } else if (e.code === 'KeyM') {
          const on = this.audio.toggle();
          this.ui.els.btnAudio.textContent = `Sound: ${on ? 'ON' : 'OFF'}`;
          this.ui.showToast(on ? 'AUDIO ON' : 'AUDIO MUTED', 'info');
        } else if (e.code === 'KeyH') {
          this.ui.toggleHudVisibility();
        } else if (e.code === 'KeyR' && !this.player.vehicle && this.missions.activeMission) {
          this.missions.startMission(this.missions.activeMission.id, this.player);
        }
      }
    });
  }

  startGame() {
    this.audio.unlock();
    const firstLaunch = this.state === 'title';
    this.state = 'playing';
    this.stage2Hud.setVisible(false);
    this.cameraController.setInputEnabled(false);
    this.player.setActive(true);
    this.ui.setScreenState('playing');
    this.lighting.setShadowRange(115); // Crisp, high-FPS local gameplay shadows!

    if (firstLaunch) {
      // Fresh spawn right on open sunlit Avenida Aurelia completely clear of lamp poles & bus shelters!
      this.dayNight.setHour(16.6, false);
      this.player.spawnAt(52.5, 28.1, Math.PI * 0.5);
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
      this.ui.showRadio('Elena: "Marco — grab the red Riviera Roadster right ahead [F] and roll into the Gold Beacon. A Directorate courier is moving dirty cash across the bay!"');
      this.ui.showToast('SOLMARA: SUN & SIRENS — GRAB THE ROADSTER [F]!', 'mission');
    }
  }

  pauseGame() {
    this.state = 'paused';
    this.player.setActive(false);
    this.ui.refreshPauseMissionList(this.missions, this.player);
    this.ui.setScreenState('paused');
  }

  resumeGame() {
    this.state = 'playing';
    this.player.setActive(true);
    this.ui.setScreenState('playing');
  }

  enterWatchMode(camMode = 'tour') {
    this.state = 'watch';
    this.player.setActive(false);
    this.police.clearWanted(true);
    this.dayNight.paused = false;
    this.cameraController.setInputEnabled(true);
    this.cameraController.setMode(camMode);
    this.lighting.setShadowRange(270);
    this.stage2Hud.setVisible(true);
    this.ui.setScreenState('watch');
  }

  triggerOutcome(type) {
    if (this.state === 'outcome') return;
    this.state = 'outcome';
    this.outcomeTimer = 3.2;
    this.player.setActive(false);
    this.audio.playBustedOrWasted();

    const penalty = Math.min(this.player.cash, 150);
    this.player.cash = Math.max(0, this.player.cash - penalty);
    const detail = type === 'BUSTED'
      ? `Fine Paid: $${penalty} · Released outside Aurelia Central Precinct`
      : `Clinic Fee: $${penalty} · Discharged at Hospital Solmara Plaza`;

    if (this.missions.activeMission) {
      this.missions.cancelMission('');
    }
    this.police.clearWanted(true);
    this.ui.showOutcome(type, detail);
  }

  respawnAfterOutcome() {
    if (this.state !== 'outcome') return;
    // Respawn cleanly near Avenida Aurelia & Plaza del Sol with a fresh Riviera Roadster nearby!
    this.state = 'playing';
    this.player.setActive(true);
    this.player.spawnAt(52.5, 28.1, Math.PI * 0.5);
    this.player.hp = this.player.maxHp;
    this.player.armor = 50;
    this.police.clearWanted(true);
    this.ui.resetWantedVisuals();

    // Refresh starter roadster right at curb so player can immediately jump back into action!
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
    this.ui.showToast('BACK ON THE STREETS OF SOLMARA', 'info');
  }

  toggleQuality() {
    if (this.qualityMode === 'High') {
      this.qualityMode = 'Performance';
      this.renderer.setPixelRatio(1.0);
      this.lighting.sunLight.castShadow = false;
    } else {
      this.qualityMode = 'High';
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.lighting.sunLight.castShadow = true;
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
      // Slow dramatic orbit pull-back around Marco during Busted/Wasted!
      this.camera.position.y += step * 2.2;
      this.camera.lookAt(this.player.position);
      this.vfx.update(step);
      this.audio.update(step, { paused: true });
      if (this.outcomeTimer <= 0) this.respawnAfterOutcome();
      return;
    }

    if (this.state === 'playing') {
      const activeBarricades = this.police.barricades;
      this.player.update(step, { extraObstacles: activeBarricades });
      this.police.update(step, this.player);
      this.missions.update(step, this.player);
      this.vfx.update(step);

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
        sirenIntensity: this.police.sirenIntensity,
        chaseIntensity: this.police.stars >= 2 && this.police.spotted ? Math.min(1, (this.police.stars - 1) / 3) : 0,
        paused: false,
      });

      this.ui.update(step, {
        player: this.player,
        police: this.police,
        missions: this.missions,
        vfx: this.vfx,
        dayState,
        fps,
        elapsed: this.elapsed,
        camera: this.camera,
      });

      // Keep sun shadow frustum tightly centered on Marco / player car!
      this.lighting.updateShadowFocus(this.player.position);
    } else if (this.state === 'paused') {
      this.audio.update(step, { paused: true });
    } else {
      // 'title' or 'watch' -> Stage 1/2 living camera tour or free flight!
      this.vfx.update(step);
      this.audio.update(step, { paused: true });
    }
  }

  getFocusPoint() {
    if (this.state === 'playing' || this.state === 'paused' || this.state === 'outcome') {
      return this.player.position;
    }
    return this.cameraController.target;
  }

  isGameCameraActive() {
    return this.state === 'playing' || this.state === 'paused' || this.state === 'outcome';
  }
}
