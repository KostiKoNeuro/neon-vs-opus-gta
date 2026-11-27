/**
 * Solmara: Sun & Sirens — Title Screen, Open-World Action HUD, New-Player Tutorial,
 * Controls Screen Modal, Language Switcher (EN / RU), Free Mode Sandbox Bar & Spawner,
 * Pause/Mode Menu, Radio Subtitles, Arrest Warning, Toasts & Outcome Overlays (Stage 5).
 */

import * as THREE from 'three';
import { MISSION_DEFS } from './missionSystem.js';
import { Minimap } from './minimap.js';
import {
  t,
  getLang,
  setLang,
  onLangChange,
  formatDistance,
  formatCash,
  tDistrictName,
  tGarageName,
  tWeaponName,
  tVehicleName,
  tVehicleTag,
  tTeleportName,
  tMissionTitle,
  tMissionDistrict,
} from '../i18n/i18n.js';

const _projVec = new THREE.Vector3();

export class GameUI {
  constructor(cityData, { sandboxVehicles = [], teleportSpots = [] } = {}) {
    this.cityData = cityData;
    this.sandboxVehicles = sandboxVehicles;
    this.teleportSpots = teleportSpots;
    this.hudHidden = false;
    this.toastTimer = 0;
    this.radioTimer = 0;
    this.spawnerOpen = false;
    this.teleportOpen = false;
    this.controlsOpen = false;
    this.freeMode = false;
    this.soundEnabled = true;
    this.qualityMode = 'High';
    this.lastOutcomeType = null;
    this.lastOutcomePenalty = 0;
    this.lastPauseContext = null;
    this.tutorialStep = 0;

    // Callbacks wired by GameManager
    this.onStartGame = null;
    this.onReturnFromWatch = null;
    this.onStartFreeMode = null;
    this.onStartTrailer = null;
    this.onSwitchMode = null;
    this.onEnterWatchMode = null;
    this.onResumeGame = null;
    this.onSelectMission = null;
    this.onSetTime = null;
    this.onToggleAudio = null;
    this.onToggleQuality = null;
    this.onRespawnNow = null;
    this.onOpenWorldMap = null;
    this.onDismissTutorial = null;

    // Free Mode toy callbacks
    this.onSpawnVehicle = null;
    this.onDropRamp = null;
    this.onClearRamps = null;
    this.onHydraulicsHop = null;
    this.onResprayCurrent = null;
    this.onToggleInfNitro = null;
    this.onToggleLowGrav = null;
    this.onTeleportSpot = null;

    this._buildDOM();
    this.minimap = new Minimap(this.els.minimapCanvas, cityData);
    this.applyLanguage();
    onLangChange(() => this.applyLanguage());
  }

  _buildDOM() {
    const root = document.createElement('div');
    root.id = 'game-ui-root';
    root.innerHTML = `
      <!-- 1. DAMAGE / WANTED VIGNETTE -->
      <div id="hurt-vignette"></div>

      <!-- 2. TITLE SCREEN (Over Living Sunlit City Tour!) -->
      <div id="title-screen">
        <div class="title-card">
          <div class="title-top-row">
            <div class="title-kicker" id="title-kicker"></div>
            <div class="lang-switch" role="group" aria-label="Language">
              <button class="lang-btn" data-set-lang="en">EN</button>
              <button class="lang-btn" data-set-lang="ru">РУС</button>
            </div>
          </div>
          <h1 class="title-main" id="title-main"></h1>
          <div class="title-sub" id="title-sub"></div>
          <p class="title-pitch" id="title-pitch"></p>
          <div class="title-actions">
            <button id="btn-play" class="btn-primary"></button>
            <button id="btn-free-mode" class="btn-free"></button>
            <button id="btn-trailer" class="btn-trailer"><span class="btn-trailer-icon" aria-hidden="true">▶</span><span id="btn-trailer-label"></span></button>
            <button id="btn-watch-tour" class="btn-secondary"></button>
            <button id="btn-watch-fly" class="btn-secondary"></button>
          </div>
          <div class="title-sub-actions">
            <button id="btn-title-controls" class="btn-chip"></button>
            <div class="title-start-hint" id="title-start-hint"></div>
          </div>
          <div class="title-controls-grid" id="title-controls-grid"></div>
        </div>
      </div>

      <!-- 3. ACTIVE GAMEPLAY HUD -->
      <div id="game-hud" class="hidden">
        <!-- Top-Left: Mission Objective, Progress & New-Player Tutorial -->
        <div class="hud-topleft-stack">
          <div class="hud-mission-box">
            <div class="hud-mission-header">
              <span class="hud-mission-tag" id="hud-mission-tag"></span>
              <span class="hud-progress-pill" id="hud-progress-pill"></span>
            </div>
            <div class="hud-mission-goal" id="hud-mission-goal"></div>
            <div class="hud-mission-sub" id="hud-mission-sub"></div>
          </div>

          <!-- Contextual New-Player Onboarding Tutorial Card -->
          <div id="tutorial-card" class="hidden">
            <div class="tut-head">
              <span class="tut-kicker" id="tut-kicker"></span>
              <button id="tut-skip" class="tut-skip-btn"></button>
            </div>
            <div class="tut-title" id="tut-title"></div>
            <div class="tut-body" id="tut-body"></div>
          </div>
        </div>

        <!-- Top-Right: Wanted Stars (or Free Mode Badge), Cash, Weapon, Clock & FPS -->
        <div class="hud-status-cluster">
          <div class="hud-wanted-row" id="hud-wanted-row">
            <span class="star" data-star="1">★</span>
            <span class="star" data-star="2">★</span>
            <span class="star" data-star="3">★</span>
            <span class="star" data-star="4">★</span>
            <span class="star" data-star="5">★</span>
          </div>
          <div class="hud-freemode-badge hidden" id="hud-freemode-badge"></div>
          <div class="hud-evade-wrap hidden" id="hud-evade-wrap">
            <span id="hud-evade-label"></span>
            <div class="hud-evade-track"><div class="hud-evade-fill" id="hud-evade-fill"></div></div>
          </div>
          <div class="hud-cash-row">
            <span class="hud-cash" id="hud-cash">$500</span>
            <span class="hud-cash-delta" id="hud-cash-delta"></span>
          </div>
          <div class="hud-weapon-row">
            <span class="hud-weapon-name" id="hud-weapon-name"></span>
            <span class="hud-meta-pill" id="hud-clock-fps">16:20 · 60 FPS</span>
          </div>
          <div class="hud-district-small" id="hud-game-district"></div>
        </div>

        <!-- Bottom-Left: Rotating Clickable Minimap + Map Hint + Health & Armor/Stamina -->
        <div class="hud-radar-dock">
          <div class="radar-wrap">
            <button id="radar-open-btn" class="radar-frame" type="button">
              <canvas id="minimap-canvas" width="184" height="184"></canvas>
            </button>
            <div class="radar-pill-row">
              <button id="radar-map-pill" class="radar-map-pill" type="button"></button>
              <span id="radar-dist-pill" class="radar-dist-pill hidden"></span>
            </div>
          </div>
          <div class="vitals-stack">
            <div class="vital-bar">
              <span class="vital-lbl" id="vital-hp-lbl"></span>
              <div class="vital-track"><div class="vital-fill hp" id="vital-hp"></div></div>
            </div>
            <div class="vital-bar">
              <span class="vital-lbl" id="vital-sec-lbl"></span>
              <div class="vital-track"><div class="vital-fill armor" id="vital-sec"></div></div>
            </div>
          </div>
        </div>

        <!-- Bottom-Center: Free Mode Sandbox Toy Bar (Visible ONLY in Free Mode!) -->
        <div id="freemode-bar" class="hidden">
          <button id="fm-btn-cars" class="fm-btn primary"></button>
          <button id="fm-btn-ramp" class="fm-btn"></button>
          <button id="fm-btn-hop" class="fm-btn"></button>
          <button id="fm-btn-paint" class="fm-btn"></button>
          <button id="fm-btn-nitro" class="fm-btn active"></button>
          <button id="fm-btn-grav" class="fm-btn"></button>
          <button id="fm-btn-map" class="fm-btn"></button>
          <button id="fm-btn-tp" class="fm-btn"></button>
          <button id="fm-btn-clear" class="fm-btn muted"></button>
        </div>

        <!-- Free Mode Floating Vehicle Garage Spawner Drawer -->
        <div id="spawner-drawer" class="hidden">
          <div class="spawner-header">
            <div>
              <div class="spawner-kicker" id="spawner-kicker"></div>
              <h3 id="spawner-title"></h3>
            </div>
            <button id="spawner-close" class="btn-chip"></button>
          </div>
          <div class="spawner-grid" id="spawner-grid"></div>
        </div>

        <!-- Free Mode Floating Teleport Strip -->
        <div id="teleport-popover" class="hidden">
          <div class="tp-title" id="tp-title"></div>
          <div class="tp-grid" id="tp-grid"></div>
        </div>

        <!-- Bottom-Right: Speedometer & Vehicle Status (Visible When Driving) -->
        <div class="hud-speedo hidden" id="hud-speedo">
          <div class="speedo-car-name" id="speedo-car-name"></div>
          <div class="speedo-num-row">
            <span class="speedo-val" id="speedo-val">0</span>
            <span class="speedo-unit" id="speedo-unit"></span>
          </div>
          <div class="speedo-bars">
            <div class="speedo-bar-row"><span id="speedo-lbl-car"></span><div class="mini-track"><div class="mini-fill car-hp" id="speedo-hp"></div></div></div>
            <div class="speedo-bar-row"><span id="speedo-lbl-nos"></span><div class="mini-track"><div class="mini-fill nitro" id="speedo-nos"></div></div></div>
          </div>
          <div class="speedo-hints" id="speedo-hints"></div>
        </div>

        <!-- Center Reticle -->
        <div id="aim-reticle" class="hidden">
          <div class="ret-dot"></div>
          <div class="ret-ring"></div>
        </div>

        <!-- 3D Projected World Waypoint Marker (Story Objective OR Custom Mark in Story & Free Mode!) -->
        <div id="world-waypoint" class="hidden">
          <div class="wp-diamond"></div>
          <div class="wp-dist" id="wp-dist">120 m</div>
        </div>

        <!-- Nitro Boost Radial Edge Glow -->
        <div id="turbo-vignette"></div>

        <!-- Contextual Action Prompt ([F] Enter Car / Costa Auto Bay) -->
        <div id="context-prompt" class="hidden"></div>

        <!-- Arrest Warning Bar -->
        <div id="arrest-warning" class="hidden">
          <div class="arrest-title" id="arrest-title"></div>
          <div class="arrest-track"><div class="arrest-fill" id="arrest-fill"></div></div>
        </div>

        <!-- Top-Center Action Toast -->
        <div id="action-toast" class="hidden"></div>

        <!-- Bottom-Center Radio Dialogue Banner -->
        <div id="radio-banner" class="hidden"></div>

        <!-- Subtle Key Hints Strip (On Foot in Story Mode) -->
        <div id="onfoot-hints"></div>
      </div>

      <!-- 4. WATCH MODE TOP-RIGHT RETURN PILL -->
      <div id="watch-return-bar" class="hidden">
        <button id="btn-return-game" class="btn-primary small"></button>
      </div>

      <!-- 5. PAUSE / MISSIONS / MODE / LANGUAGE MENU (Esc) -->
      <div id="pause-menu" class="hidden">
        <div class="pause-panel">
          <div class="pause-header">
            <div>
              <div class="pause-kicker" id="pause-kicker"></div>
              <h2 id="pause-title"></h2>
            </div>
            <div class="pause-header-actions">
              <div class="lang-switch" role="group" aria-label="Language">
                <button class="lang-btn" data-set-lang="en">EN</button>
                <button class="lang-btn" data-set-lang="ru">РУС</button>
              </div>
              <button id="btn-menu-map" class="btn-secondary small"></button>
              <button id="btn-resume" class="btn-primary small"></button>
            </div>
          </div>

          <div class="pause-grid">
            <div class="pause-col">
              <h3 id="pause-sec-missions"></h3>
              <div id="pause-mission-list" class="mission-list"></div>
            </div>
            <div class="pause-col">
              <h3 id="pause-sec-mode"></h3>
              <div class="pause-btn-row">
                <button id="btn-mode-story" class="btn-secondary small"></button>
                <button id="btn-mode-free" class="btn-free small"></button>
              </div>
              <h3 id="pause-sec-watch"></h3>
              <div class="pause-btn-row">
                <button id="btn-menu-tour" class="btn-secondary small"></button>
                <button id="btn-menu-fly" class="btn-secondary small"></button>
                <button id="btn-menu-orbit" class="btn-secondary small"></button>
              </div>
              <h3 id="pause-sec-time"></h3>
              <div class="pause-btn-row">
                <button class="btn-chip" data-hour="12.5" id="btn-time-noon"></button>
                <button class="btn-chip" data-hour="17.6" id="btn-time-golden"></button>
                <button class="btn-chip" data-hour="19.25" id="btn-time-sunset"></button>
                <button class="btn-chip" data-hour="22.4" id="btn-time-night"></button>
                <button class="btn-chip" data-hour="6.15" id="btn-time-dawn"></button>
              </div>
              <h3 id="pause-sec-options"></h3>
              <div class="pause-btn-row">
                <button id="btn-toggle-audio" class="btn-secondary small"></button>
                <button id="btn-toggle-quality" class="btn-secondary small"></button>
                <button id="btn-menu-controls" class="btn-secondary small"></button>
              </div>
              <h3 id="pause-sec-stats"></h3>
              <div id="pause-stats" class="pause-stats"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- 6. DEDICATED CONTROLS REFERENCE MODAL -->
      <div id="controls-modal" class="hidden">
        <div class="controls-panel">
          <div class="pause-header">
            <div>
              <div class="pause-kicker" id="ctrl-kicker"></div>
              <h2 id="ctrl-title"></h2>
            </div>
            <button id="btn-controls-close" class="btn-primary small"></button>
          </div>
          <div class="controls-grid" id="controls-grid"></div>
        </div>
      </div>

      <!-- 7. DETAINED / FLATLINED OVERLAY -->
      <div id="outcome-overlay" class="hidden">
        <div class="outcome-card">
          <div class="outcome-title" id="outcome-title"></div>
          <div class="outcome-detail" id="outcome-detail"></div>
          <button id="btn-continue-outcome" class="btn-primary"></button>
        </div>
      </div>
    `;
    document.body.appendChild(root);

    this.root = root;
    this.els = {
      hurtVignette: root.querySelector('#hurt-vignette'),
      titleScreen: root.querySelector('#title-screen'),
      gameHud: root.querySelector('#game-hud'),
      watchReturnBar: root.querySelector('#watch-return-bar'),
      pauseMenu: root.querySelector('#pause-menu'),
      controlsModal: root.querySelector('#controls-modal'),
      outcomeOverlay: root.querySelector('#outcome-overlay'),
      outcomeTitle: root.querySelector('#outcome-title'),
      outcomeDetail: root.querySelector('#outcome-detail'),

      minimapCanvas: root.querySelector('#minimap-canvas'),
      radarMapPill: root.querySelector('#radar-map-pill'),
      radarDistPill: root.querySelector('#radar-dist-pill'),
      missionTag: root.querySelector('#hud-mission-tag'),
      progressPill: root.querySelector('#hud-progress-pill'),
      missionGoal: root.querySelector('#hud-mission-goal'),
      missionSub: root.querySelector('#hud-mission-sub'),

      tutorialCard: root.querySelector('#tutorial-card'),
      tutKicker: root.querySelector('#tut-kicker'),
      tutSkip: root.querySelector('#tut-skip'),
      tutTitle: root.querySelector('#tut-title'),
      tutBody: root.querySelector('#tut-body'),

      wantedRow: root.querySelector('#hud-wanted-row'),
      freemodeBadge: root.querySelector('#hud-freemode-badge'),
      stars: [...root.querySelectorAll('.star')],
      evadeWrap: root.querySelector('#hud-evade-wrap'),
      evadeLabel: root.querySelector('#hud-evade-label'),
      evadeFill: root.querySelector('#hud-evade-fill'),
      cash: root.querySelector('#hud-cash'),
      cashDelta: root.querySelector('#hud-cash-delta'),
      weaponName: root.querySelector('#hud-weapon-name'),
      clockFps: root.querySelector('#hud-clock-fps'),
      district: root.querySelector('#hud-game-district'),

      vitalHpLbl: root.querySelector('#vital-hp-lbl'),
      vitalHp: root.querySelector('#vital-hp'),
      vitalSecLbl: root.querySelector('#vital-sec-lbl'),
      vitalSec: root.querySelector('#vital-sec'),

      freemodeBar: root.querySelector('#freemode-bar'),
      spawnerDrawer: root.querySelector('#spawner-drawer'),
      spawnerGrid: root.querySelector('#spawner-grid'),
      teleportPopover: root.querySelector('#teleport-popover'),
      tpGrid: root.querySelector('#tp-grid'),
      fmBtnNitro: root.querySelector('#fm-btn-nitro'),
      fmBtnGrav: root.querySelector('#fm-btn-grav'),

      speedo: root.querySelector('#hud-speedo'),
      speedoCarName: root.querySelector('#speedo-car-name'),
      speedoVal: root.querySelector('#speedo-val'),
      speedoUnit: root.querySelector('#speedo-unit'),
      speedoLblCar: root.querySelector('#speedo-lbl-car'),
      speedoLblNos: root.querySelector('#speedo-lbl-nos'),
      speedoHp: root.querySelector('#speedo-hp'),
      speedoNos: root.querySelector('#speedo-nos'),
      speedoHints: root.querySelector('#speedo-hints'),

      reticle: root.querySelector('#aim-reticle'),
      worldWaypoint: root.querySelector('#world-waypoint'),
      wpDist: root.querySelector('#wp-dist'),
      turboVignette: root.querySelector('#turbo-vignette'),
      contextPrompt: root.querySelector('#context-prompt'),
      arrestWarning: root.querySelector('#arrest-warning'),
      arrestTitle: root.querySelector('#arrest-title'),
      arrestFill: root.querySelector('#arrest-fill'),
      toast: root.querySelector('#action-toast'),
      radio: root.querySelector('#radio-banner'),
      onfootHints: root.querySelector('#onfoot-hints'),

      pauseMissionList: root.querySelector('#pause-mission-list'),
      pauseStats: root.querySelector('#pause-stats'),
      btnAudio: root.querySelector('#btn-toggle-audio'),
      btnQuality: root.querySelector('#btn-toggle-quality'),
      btnModeStory: root.querySelector('#btn-mode-story'),
      btnModeFree: root.querySelector('#btn-mode-free'),
      controlsGrid: root.querySelector('#controls-grid'),
      langBtns: [...root.querySelectorAll('.lang-btn[data-set-lang]')],
    };

    // Language switch buttons (Title Screen + Pause Menu!)
    this.els.langBtns.forEach((btn) => {
      btn.addEventListener('click', () => setLang(btn.dataset.setLang));
    });

    // Wire Title, Pause, Controls, Watch & Outcome buttons
    root.querySelector('#btn-play').addEventListener('click', () => this.onStartGame?.());
    root.querySelector('#btn-free-mode').addEventListener('click', () => this.onStartFreeMode?.());
    root.querySelector('#btn-trailer').addEventListener('click', () => this.onStartTrailer?.());
    root.querySelector('#btn-watch-tour').addEventListener('click', () => this.onEnterWatchMode?.('tour'));
    root.querySelector('#btn-watch-fly').addEventListener('click', () => this.onEnterWatchMode?.('fly'));
    root.querySelector('#btn-title-controls').addEventListener('click', () => this.toggleControlsModal(true));
    root.querySelector('#btn-return-game').addEventListener('click', () => (this.onReturnFromWatch ? this.onReturnFromWatch() : this.onStartGame?.()));
    root.querySelector('#btn-resume').addEventListener('click', () => this.onResumeGame?.());
    root.querySelector('#btn-menu-map').addEventListener('click', () => this.onOpenWorldMap?.());
    root.querySelector('#btn-menu-controls').addEventListener('click', () => this.toggleControlsModal(true));
    root.querySelector('#btn-controls-close').addEventListener('click', () => this.toggleControlsModal(false));
    root.querySelector('#btn-mode-story').addEventListener('click', () => this.onSwitchMode?.(false));
    root.querySelector('#btn-mode-free').addEventListener('click', () => this.onSwitchMode?.(true));
    root.querySelector('#btn-menu-tour').addEventListener('click', () => this.onEnterWatchMode?.('tour'));
    root.querySelector('#btn-menu-fly').addEventListener('click', () => this.onEnterWatchMode?.('fly'));
    root.querySelector('#btn-menu-orbit').addEventListener('click', () => this.onEnterWatchMode?.('orbit'));
    root.querySelector('#btn-continue-outcome').addEventListener('click', () => this.onRespawnNow?.());
    root.querySelector('#radar-open-btn').addEventListener('click', () => this.onOpenWorldMap?.());
    root.querySelector('#radar-map-pill').addEventListener('click', () => this.onOpenWorldMap?.());
    root.querySelector('#tut-skip').addEventListener('click', () => this.onDismissTutorial?.());

    // Wire Free Mode Sandbox Bar buttons
    root.querySelector('#fm-btn-cars').addEventListener('click', () => this.toggleSpawner());
    root.querySelector('#spawner-close').addEventListener('click', () => this.toggleSpawner(false));
    root.querySelector('#fm-btn-ramp').addEventListener('click', () => this.onDropRamp?.());
    root.querySelector('#fm-btn-hop').addEventListener('click', () => this.onHydraulicsHop?.());
    root.querySelector('#fm-btn-paint').addEventListener('click', () => this.onResprayCurrent?.());
    root.querySelector('#fm-btn-nitro').addEventListener('click', () => this.onToggleInfNitro?.());
    root.querySelector('#fm-btn-grav').addEventListener('click', () => this.onToggleLowGrav?.());
    root.querySelector('#fm-btn-map').addEventListener('click', () => this.onOpenWorldMap?.());
    root.querySelector('#fm-btn-clear').addEventListener('click', () => this.onClearRamps?.());
    root.querySelector('#fm-btn-tp').addEventListener('click', () => {
      this.teleportOpen = !this.teleportOpen;
      this.els.teleportPopover.classList.toggle('hidden', !this.teleportOpen);
      if (this.teleportOpen) this.toggleSpawner(false);
    });

    this.els.btnAudio.addEventListener('click', () => {
      const on = this.onToggleAudio?.();
      this.setSoundEnabled(on);
    });
    this.els.btnQuality.addEventListener('click', () => {
      const q = this.onToggleQuality?.();
      this.setQualityMode(q);
    });
    root.querySelectorAll('.btn-chip[data-hour]').forEach((btn) => {
      btn.addEventListener('click', () => this.onSetTime?.(parseFloat(btn.dataset.hour)));
    });
  }

  /** Re-populate every localized label across the entire UI immediately! */
  applyLanguage() {
    const lang = getLang();
    const r = this.root;

    // Clear stale transient banners from previous language cleanly
    if (this.toastTimer > 0) {
      this.toastTimer = 0;
      this.els.toast.classList.add('hidden');
    }
    if (this.radioTimer > 0) {
      this.radioTimer = 0;
      this.els.radio.classList.add('hidden');
    }

    this.els.langBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.setLang === lang);
    });

    // Title Screen
    r.querySelector('#title-kicker').textContent = t('title.kicker');
    r.querySelector('#title-main').textContent = t('title.main');
    r.querySelector('#title-sub').textContent = t('title.sub');
    r.querySelector('#title-pitch').innerHTML = t('title.pitch');
    r.querySelector('#btn-play').textContent = t('title.btn.story');
    r.querySelector('#btn-free-mode').textContent = t('title.btn.free');
    r.querySelector('#btn-trailer-label').textContent = t('title.btn.trailer');
    r.querySelector('#btn-watch-tour').textContent = t('title.btn.tour');
    r.querySelector('#btn-watch-fly').textContent = t('title.btn.fly');
    r.querySelector('#btn-title-controls').textContent = t('title.btn.controls');
    r.querySelector('#title-start-hint').innerHTML = t('title.hint');
    r.querySelector('#title-controls-grid').innerHTML = [
      'title.ctrl.move',
      'title.ctrl.car',
      'title.ctrl.map',
      'title.ctrl.drift',
      'title.ctrl.boost',
      'title.ctrl.weapons',
      'title.ctrl.free',
      'title.ctrl.menu',
    ].map((k) => `<div>${t(k)}</div>`).join('');

    // HUD static labels
    this.els.freemodeBadge.textContent = t('hud.freeModeBadge');
    this.els.vitalHpLbl.textContent = t('hud.vital.hp');
    this.els.radarMapPill.textContent = t('hud.minimapHint');
    this.els.speedoUnit.textContent = t('hud.speedo.unit');
    this.els.speedoLblCar.textContent = t('hud.speedo.car');
    this.els.speedoLblNos.textContent = t('hud.speedo.nos');
    this.els.speedoHints.innerHTML = this.freeMode ? t('hud.speedo.hintsFree') : t('hud.speedo.hintsStory');
    this.els.arrestTitle.textContent = t('hud.arrestTitle');
    this.els.onfootHints.innerHTML = [
      'hud.onfoot.car',
      'hud.onfoot.shoot',
      'hud.onfoot.aim',
      'hud.onfoot.weapons',
      'hud.onfoot.map',
      'hud.onfoot.mission',
      'hud.onfoot.menu',
    ].map((k) => `<span>${t(k)}</span>`).join('');

    // Tutorial strings
    this.els.tutKicker.textContent = t('tut.kicker');
    this.els.tutSkip.textContent = t('tut.skip');
    this.setTutorialStep(this.tutorialStep);

    // Free Mode Sandbox bar & drawers
    r.querySelector('#fm-btn-cars').innerHTML = t('fm.cars');
    r.querySelector('#fm-btn-ramp').innerHTML = t('fm.ramp');
    r.querySelector('#fm-btn-hop').innerHTML = t('fm.hop');
    r.querySelector('#fm-btn-paint').innerHTML = t('fm.paint');
    r.querySelector('#fm-btn-nitro').innerHTML = t('fm.nitro');
    r.querySelector('#fm-btn-grav').innerHTML = t('fm.grav');
    r.querySelector('#fm-btn-map').innerHTML = t('fm.map');
    r.querySelector('#fm-btn-tp').textContent = t('fm.tp');
    r.querySelector('#fm-btn-clear').textContent = t('fm.clear');
    r.querySelector('#spawner-kicker').textContent = t('spawner.kicker');
    r.querySelector('#spawner-title').textContent = t('spawner.title');
    r.querySelector('#spawner-close').textContent = t('spawner.close');
    r.querySelector('#tp-title').textContent = t('tp.title');

    this.els.spawnerGrid.innerHTML = this.sandboxVehicles.map((v) => `
      <button class="spawner-car-btn" data-veh-key="${v.key}">
        <span class="spawner-swatch" style="background:${v.color}"></span>
        <span class="spawner-car-info">
          <b>${tVehicleName(v.key)}</b>
          <small>${tVehicleTag(v.tag)}</small>
        </span>
      </button>
    `).join('');
    this.els.spawnerGrid.querySelectorAll('.spawner-car-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.onSpawnVehicle?.(btn.dataset.vehKey));
    });

    this.els.tpGrid.innerHTML = this.teleportSpots.map((s) => `
      <button class="btn-chip tp-chip" data-spot="${s.id}">${tTeleportName(s.id)}</button>
    `).join('');
    this.els.tpGrid.querySelectorAll('.tp-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.teleportOpen = false;
        this.els.teleportPopover.classList.add('hidden');
        this.onTeleportSpot?.(btn.dataset.spot);
      });
    });

    // Watch Return Bar
    r.querySelector('#btn-return-game').textContent = t('watch.return');

    // Pause Menu
    r.querySelector('#pause-kicker').textContent = t('pause.kicker');
    r.querySelector('#pause-title').textContent = t('pause.title');
    r.querySelector('#btn-menu-map').textContent = t('pause.btn.map');
    r.querySelector('#btn-resume').textContent = t('pause.resume');
    r.querySelector('#pause-sec-missions').textContent = t('pause.sec.missions');
    r.querySelector('#pause-sec-mode').textContent = t('pause.sec.mode');
    r.querySelector('#pause-sec-watch').textContent = t('pause.sec.watch');
    r.querySelector('#pause-sec-time').textContent = t('pause.sec.time');
    r.querySelector('#pause-sec-options').textContent = t('pause.sec.options');
    r.querySelector('#pause-sec-stats').textContent = t('pause.sec.stats');
    r.querySelector('#btn-mode-story').textContent = t('pause.btn.story');
    r.querySelector('#btn-mode-free').textContent = t('pause.btn.free');
    r.querySelector('#btn-menu-tour').textContent = t('pause.btn.tour');
    r.querySelector('#btn-menu-fly').textContent = t('pause.btn.fly');
    r.querySelector('#btn-menu-orbit').textContent = t('pause.btn.orbit');
    r.querySelector('#btn-time-noon').textContent = t('pause.time.noon');
    r.querySelector('#btn-time-golden').textContent = t('pause.time.golden');
    r.querySelector('#btn-time-sunset').textContent = t('pause.time.sunset');
    r.querySelector('#btn-time-night').textContent = t('pause.time.night');
    r.querySelector('#btn-time-dawn').textContent = t('pause.time.dawn');
    r.querySelector('#btn-menu-controls').textContent = t('pause.btn.controls');
    this.setSoundEnabled(this.soundEnabled);
    this.setQualityMode(this.qualityMode);

    if (this.lastPauseContext) {
      this.refreshPauseMissionList(
        this.lastPauseContext.missions,
        this.lastPauseContext.player,
        this.lastPauseContext.freeMode
      );
    }

    // Controls Screen Modal
    r.querySelector('#ctrl-kicker').textContent = t('controls.kicker');
    r.querySelector('#ctrl-title').textContent = t('controls.title');
    r.querySelector('#btn-controls-close').textContent = t('controls.close');
    this._renderControlsModal();

    // Outcome overlay (if visible)
    r.querySelector('#btn-continue-outcome').textContent = t('outcome.continue');
    if (this.lastOutcomeType) {
      this.els.outcomeTitle.textContent = this.lastOutcomeType === 'DETAINED' ? t('outcome.detained') : t('outcome.flatlined');
      this.els.outcomeDetail.textContent = this.lastOutcomeType === 'DETAINED'
        ? t('outcome.detainedDetail', { penalty: this.lastOutcomePenalty })
        : t('outcome.flatlinedDetail', { penalty: this.lastOutcomePenalty });
    }
  }

  _renderControlsModal() {
    const sections = [
      {
        title: t('controls.sec.foot'),
        rows: [
          ['W A S D', t('controls.foot.move')],
          [t('controls.key.mouse'), t('controls.foot.look')],
          ['Shift', t('controls.foot.sprint')],
          [t('controls.key.space'), t('controls.foot.jump')],
          ['F / E', t('controls.foot.enter')],
          [t('controls.key.lmb'), t('controls.foot.fire')],
          [t('controls.key.rmb'), t('controls.foot.aim')],
          ['1–3 / Q', t('controls.foot.weapons')],
        ],
      },
      {
        title: t('controls.sec.drive'),
        rows: [
          ['W / S', t('controls.drive.accel')],
          ['A / D', t('controls.drive.steer')],
          [t('controls.key.space'), t('controls.drive.drift')],
          ['Shift', t('controls.drive.nitro')],
          [t('controls.key.mouse'), t('controls.drive.look')],
          ['F / E', t('controls.drive.exit')],
          [t('controls.key.lmb'), t('controls.drive.shoot')],
          ['G', t('controls.drive.horn')],
          [`C / ${t('controls.key.scroll')}`, t('controls.drive.cam')],
          ['R', t('controls.drive.reset')],
        ],
      },
      {
        title: t('controls.sec.map'),
        rows: [
          ['M', t('controls.map.open')],
          [t('controls.key.mapclick'), t('controls.map.mark')],
          ['Esc / Tab', t('controls.map.menu')],
          ['N', t('controls.map.mission')],
          ['T · - / =', t('controls.map.time')],
          ['U', t('controls.map.mute')],
          ['H', t('controls.map.hud')],
        ],
      },
      {
        title: t('controls.sec.free'),
        rows: [
          ['V', t('controls.free.cars')],
          ['B', t('controls.free.ramp')],
          ['X', t('controls.free.hop')],
          ['O', t('controls.free.paint')],
          ['I', t('controls.free.nitro')],
          ['L', t('controls.free.grav')],
        ],
      },
    ];

    this.els.controlsGrid.innerHTML = sections.map((sec) => `
      <div class="ctrl-sec">
        <h3>${sec.title}</h3>
        <div class="ctrl-list">
          ${sec.rows.map(([k, desc]) => `
            <div class="ctrl-row">
              <span class="ctrl-key">${k}</span>
              <span class="ctrl-desc">${desc}</span>
            </div>
          `).join('')}
        </div>
      </div>
    `).join('');
  }

  setSoundEnabled(on) {
    this.soundEnabled = Boolean(on);
    this.els.btnAudio.textContent = this.soundEnabled ? t('pause.opt.soundOn') : t('pause.opt.soundOff');
  }

  setQualityMode(q) {
    this.qualityMode = q === 'Performance' ? 'Performance' : 'High';
    this.els.btnQuality.textContent = this.qualityMode === 'Performance' ? t('pause.opt.gfxPerf') : t('pause.opt.gfxHigh');
  }

  setTutorialStep(step) {
    this.tutorialStep = step || 0;
    if (!this.tutorialStep || this.freeMode) {
      this.els.tutorialCard.classList.add('hidden');
      return;
    }
    this.els.tutTitle.textContent = t(`tut.step${this.tutorialStep}.title`);
    this.els.tutBody.innerHTML = t(`tut.step${this.tutorialStep}.body`);
    this.els.tutorialCard.classList.remove('hidden');
  }

  isControlsOpen() {
    return this.controlsOpen;
  }

  toggleControlsModal(force = null) {
    this.controlsOpen = force !== null ? Boolean(force) : !this.controlsOpen;
    this.els.controlsModal.classList.toggle('hidden', !this.controlsOpen);
  }

  isSpawnerOpen() {
    return this.spawnerOpen;
  }

  toggleSpawner(force = null) {
    this.spawnerOpen = force !== null ? Boolean(force) : !this.spawnerOpen;
    this.els.spawnerDrawer.classList.toggle('hidden', !this.spawnerOpen);
    if (this.spawnerOpen) {
      this.teleportOpen = false;
      this.els.teleportPopover.classList.add('hidden');
    }
  }

  setFreeModeUI(isFree, { infiniteNitro = true, lowGravity = false } = {}) {
    this.freeMode = Boolean(isFree);
    this.els.freemodeBar.classList.toggle('hidden', !this.freeMode);
    this.els.wantedRow.classList.toggle('hidden', this.freeMode);
    this.els.freemodeBadge.classList.toggle('hidden', !this.freeMode);
    this.els.fmBtnNitro.classList.toggle('active', Boolean(infiniteNitro));
    this.els.fmBtnGrav.classList.toggle('active', Boolean(lowGravity));
    if (this.freeMode) {
      this.radioTimer = 0;
      this.els.radio.classList.add('hidden');
      this.els.tutorialCard.classList.add('hidden');
    } else {
      this.toggleSpawner(false);
      this.teleportOpen = false;
      this.els.teleportPopover.classList.add('hidden');
      this.setTutorialStep(this.tutorialStep);
    }
    this.els.speedoHints.innerHTML = this.freeMode ? t('hud.speedo.hintsFree') : t('hud.speedo.hintsStory');
  }

  resetWantedVisuals() {
    for (const el of this.els.stars) {
      el.classList.remove('lit', 'spotted-red', 'spotted-blue', 'evading');
    }
    this.els.evadeWrap.classList.add('hidden');
    this.els.arrestWarning.classList.add('hidden');
  }

  refreshPauseMissionList(missions, player = null, freeMode = false) {
    this.lastPauseContext = { missions, player, freeMode };
    const list = this.els.pauseMissionList;
    list.innerHTML = '';
    for (const def of MISSION_DEFS) {
      const done = missions.completedMissions.has(def.id);
      const active = missions.activeMission?.id === def.id;
      const btn = document.createElement('button');
      btn.className = `mission-item${done ? ' done' : ''}${active ? ' active' : ''}`;
      btn.innerHTML = `
        <div class="mi-top">
          <span><b>${def.code}</b> ${tMissionTitle(def.id)}</span>
          <span class="mi-badge">${active ? t('pause.badge.active') : done ? t('pause.badge.done') : `$${def.reward}`}</span>
        </div>
        <div class="mi-sub">${tMissionDistrict(def.id)}</div>
      `;
      btn.addEventListener('click', () => this.onSelectMission?.(def.id));
      list.appendChild(btn);
    }
    if (this.els.btnModeStory && this.els.btnModeFree) {
      this.els.btnModeStory.style.outline = !freeMode ? '2px solid #ffd98a' : 'none';
      this.els.btnModeFree.style.outline = freeMode ? '2px solid #6cf7ed' : 'none';
    }
    if (player && this.els.pauseStats) {
      const st = missions.stashes.filter((s) => s.collected).length;
      this.els.pauseStats.innerHTML = `
        <div><span>${t('pause.stat.mode')}</span><b>${freeMode ? t('pause.stat.modeFree') : t('pause.stat.modeStory')}</b></div>
        <div><span>${t('pause.stat.cash')}</span><b>${formatCash(player.cash)}</b></div>
        <div><span>${t('pause.stat.missions')}</span><b>${missions.completedMissions.size} / 5</b></div>
        <div><span>${t('pause.stat.stashes')}</span><b>${st} / 12</b></div>
        <div><span>${t('pause.stat.topSpeed')}</span><b>${t('pause.unit.kmh', { n: player.topSpeedKmh })}</b></div>
        <div><span>${t('pause.stat.bestJump')}</span><b>${t('pause.unit.m', { n: player.longestJumpM })}</b></div>
      `;
    }
  }

  setScreenState(state) {
    this.els.titleScreen.classList.toggle('hidden', state !== 'title');
    this.els.gameHud.classList.toggle('hidden', state !== 'playing' && state !== 'paused' && state !== 'outcome' && state !== 'map');
    this.els.pauseMenu.classList.toggle('hidden', state !== 'paused');
    this.els.watchReturnBar.classList.toggle('hidden', state !== 'watch');
    this.els.outcomeOverlay.classList.toggle('hidden', state !== 'outcome');
    if (state !== 'title' && state !== 'paused') {
      this.toggleControlsModal(false);
    }
  }

  showOutcome(type, penalty = 150) {
    this.lastOutcomeType = type;
    this.lastOutcomePenalty = penalty;
    this.els.outcomeTitle.textContent = type === 'DETAINED' ? t('outcome.detained') : t('outcome.flatlined');
    this.els.outcomeTitle.className = `outcome-title ${type === 'DETAINED' ? 'detained' : 'flatlined'}`;
    this.els.outcomeDetail.textContent = type === 'DETAINED'
      ? t('outcome.detainedDetail', { penalty })
      : t('outcome.flatlinedDetail', { penalty });
    this.setScreenState('outcome');
  }

  showToast(text, kind = 'info') {
    this.els.toast.textContent = text;
    this.els.toast.className = `toast-${kind}`;
    this.els.toast.classList.remove('hidden');
    this.toastTimer = kind === 'mission' ? 4.2 : 2.9;
  }

  showRadio(text) {
    this.els.radio.textContent = text;
    this.els.radio.classList.remove('hidden');
    this.radioTimer = 6.5;
  }

  showCashPopup(amount) {
    if (!amount) return;
    this.els.cashDelta.textContent = `${amount > 0 ? '+' : '-'}$${Math.abs(amount)}`;
    this.els.cashDelta.classList.remove('pop');
    void this.els.cashDelta.offsetWidth;
    this.els.cashDelta.classList.add('pop');
  }

  toggleHudVisibility() {
    this.hudHidden = !this.hudHidden;
    this.els.gameHud.style.opacity = this.hudHidden ? '0' : '1';
  }

  update(dt, { player, police, missions, vfx, vehicles, customWaypoint = null, customWaypointPath = null, dayState, fps, elapsed, camera, freeMode = false }) {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.els.toast.classList.add('hidden');
    }
    if (this.radioTimer > 0) {
      this.radioTimer -= dt;
      if (this.radioTimer <= 0) this.els.radio.classList.add('hidden');
    }

    // Hurt vignette flash
    const hurtAlpha = Math.max(player.hurtFlash * 0.55, player.hp < 25 ? 0.25 + 0.12 * Math.sin(elapsed * 7) : 0);
    this.els.hurtVignette.style.opacity = String(hurtAlpha.toFixed(2));

    // Top-Left Mission / Free Mode Box
    const stashesFound = missions.stashes.filter((s) => s.collected).length;
    if (freeMode) {
      this.els.missionTag.textContent = t('hud.freeMode');
      this.els.missionTag.classList.remove('active');
      this.els.missionTag.classList.add('freemode');
      this.els.progressPill.textContent = t('hud.freeProgress', { speed: player.topSpeedKmh, jump: player.longestJumpM });
      if (customWaypoint) {
        const d = Math.hypot(customWaypoint.x - player.position.x, customWaypoint.z - player.position.z);
        this.els.missionGoal.textContent = t('hud.freeGoalWp');
        this.els.missionSub.textContent = t('hud.freeSubWp', { dist: formatDistance(d) });
      } else {
        this.els.missionGoal.textContent = t('hud.freeGoal');
        this.els.missionSub.textContent = t('hud.freeSub');
      }
    } else {
      this.els.missionTag.classList.remove('freemode');
      this.els.progressPill.textContent = t('hud.progress', { done: missions.completedMissions.size, stashes: stashesFound });
      if (missions.activeMission) {
        const def = missions.activeMission.def;
        this.els.missionTag.textContent = `${def.code} · ${tMissionTitle(def.id)}`;
        this.els.missionTag.classList.add('active');
      } else {
        this.els.missionTag.textContent = t('hud.freeRoam');
        this.els.missionTag.classList.remove('active');
      }
      this.els.missionGoal.textContent = missions.objectiveText;
      this.els.missionSub.textContent = missions.objectiveSub;
    }

    // Top-Right Wanted Stars + Evade Meter (Story Mode only)
    if (!freeMode) {
      const flashRed = Math.sin(elapsed * 12) > 0;
      for (let i = 0; i < 5; i++) {
        const el = this.els.stars[i];
        const lit = i < police.stars;
        el.classList.toggle('lit', lit);
        el.classList.toggle('spotted-red', lit && police.spotted && flashRed);
        el.classList.toggle('spotted-blue', lit && police.spotted && !flashRed);
        el.classList.toggle('evading', lit && !police.spotted);
      }

      if (police.stars > 0) {
        this.els.evadeWrap.classList.remove('hidden');
        this.els.evadeLabel.textContent = police.spotted ? t('hud.spotted') : t('hud.evading');
        this.els.evadeLabel.style.color = police.spotted ? '#ff6a62' : '#7ae7ff';
        this.els.evadeFill.style.width = `${Math.round(police.evadeProgress * 100)}%`;
        this.els.evadeFill.style.background = police.spotted ? '#ff4642' : '#4ce6ff';
      } else {
        this.els.evadeWrap.classList.add('hidden');
      }
    } else {
      this.els.evadeWrap.classList.add('hidden');
    }

    // Cash, Weapon, Clock & District
    this.els.cash.textContent = formatCash(player.cash);
    const w = player.getWeapon();
    this.els.weaponName.textContent = `${w.slot} · ${tWeaponName(w.id)}`;
    this.els.clockFps.textContent = `${dayState?.clock || '16:20'} · ${Math.round(fps)} ${t('hud.fpsUnit')}`;
    const distObj = this.cityData.getDistrictAt(player.position.x, player.position.z);
    if (distObj) this.els.district.textContent = tDistrictName(distObj.id);

    // Vitals (HP + Armor/Stamina)
    this.els.vitalHp.style.width = `${Math.max(0, Math.round((player.hp / player.maxHp) * 100))}%`;
    this.els.vitalHp.style.background = player.hp > 50 ? '#3ce08c' : player.hp > 25 ? '#f5b83d' : '#ff4642';
    if (player.armor > 0) {
      this.els.vitalSecLbl.textContent = t('hud.vital.ar');
      this.els.vitalSec.style.width = `${Math.round((player.armor / player.maxArmor) * 100)}%`;
      this.els.vitalSec.style.background = '#4cc9ff';
    } else {
      this.els.vitalSecLbl.textContent = t('hud.vital.st');
      this.els.vitalSec.style.width = `${Math.round(player.stamina)}%`;
      this.els.vitalSec.style.background = '#ffd452';
    }

    // Driving Speedometer vs On-Foot Hints
    if (player.vehicle) {
      this.els.speedo.classList.remove('hidden');
      this.els.onfootHints.classList.add('hidden');
      this.els.speedoCarName.textContent = player.getVehicleLabel(player.vehicle);
      this.els.speedoVal.textContent = String(Math.round(player.vehicle.speed * 3.6));
      const chp = Math.max(0, Math.round((player.vehicle.hp / player.vehicle.maxHp) * 100));
      this.els.speedoHp.style.width = `${chp}%`;
      this.els.speedoHp.style.background = chp > 50 ? '#3ce08c' : chp > 25 ? '#f5b83d' : '#ff4642';
      this.els.speedoNos.style.width = `${Math.round(player.turbo)}%`;
    } else {
      this.els.speedo.classList.add('hidden');
      this.els.onfootHints.classList.toggle('hidden', freeMode);
    }

    // Reticle
    const activeFire = player.aiming || player.muzzleFlashTimer > 0 || player.mouseButtons.left;
    const showReticle = player.active && !this.spawnerOpen && ((!player.vehicle && w.id !== 'fists') || activeFire);
    this.els.reticle.classList.toggle('hidden', !showReticle);
    this.els.reticle.classList.toggle('tight', activeFire);
    this.els.reticle.style.opacity = activeFire ? '0.95' : '0.42';

    // Turbo speed-rush edge glow when boosting or >120 km/h!
    const speedKmh = player.vehicle ? player.vehicle.speed * 3.6 : 0;
    const rushAlpha = player.turboActive ? 0.55 : speedKmh > 115 ? Math.min(0.35, (speedKmh - 115) / 80) : 0;
    this.els.turboVignette.style.opacity = String(rushAlpha.toFixed(2));

    // Active Navigation Target for Radar Distance Pill & 3D Screen-Space Diamond
    // Custom Waypoint takes guidance priority in BOTH Story Mode AND Free Mode!
    const activeNavTarget = customWaypoint
      ? { x: customWaypoint.x, z: customWaypoint.z, color: '#f255e8' }
      : (!freeMode && missions.gpsTarget ? missions.gpsTarget : null);

    if (activeNavTarget) {
      const distM = Math.round(Math.hypot(activeNavTarget.x - player.position.x, activeNavTarget.z - player.position.z));
      this.els.radarDistPill.textContent = formatDistance(distM);
      this.els.radarDistPill.style.color = activeNavTarget.color || '#ffd452';
      this.els.radarDistPill.style.borderColor = activeNavTarget.color === '#f255e8' ? 'rgba(242,85,232,0.55)' : 'rgba(255,212,82,0.45)';
      this.els.radarDistPill.classList.remove('hidden');

      if (camera && distM > 14) {
        const ty = vfx.worldPhysics.getPlayableSurface(activeNavTarget.x, activeNavTarget.z).y + 4.8;
        _projVec.set(activeNavTarget.x, ty, activeNavTarget.z).project(camera);
        if (_projVec.z < 1.0 && Math.abs(_projVec.x) < 0.94 && Math.abs(_projVec.y) < 0.88) {
          const sx = (_projVec.x * 0.5 + 0.5) * window.innerWidth;
          const sy = (-_projVec.y * 0.5 + 0.5) * window.innerHeight;
          this.els.worldWaypoint.style.left = `${sx.toFixed(1)}px`;
          this.els.worldWaypoint.style.top = `${sy.toFixed(1)}px`;
          this.els.worldWaypoint.style.setProperty('--wp-col', activeNavTarget.color || '#ffd452');
          this.els.wpDist.textContent = formatDistance(distM);
          this.els.worldWaypoint.classList.remove('hidden');
        } else {
          this.els.worldWaypoint.classList.add('hidden');
        }
      } else {
        this.els.worldWaypoint.classList.add('hidden');
      }
    } else {
      this.els.radarDistPill.classList.add('hidden');
      this.els.worldWaypoint.classList.add('hidden');
    }

    // Contextual [F] Vehicle / Costa Auto Bay Prompt
    if (!player.vehicle && !player.carTransition && player.nearbyVehicle) {
      const label = player.getVehicleLabel(player.nearbyVehicle);
      const actionKey = player.nearbyVehicle.isPolice
        ? 'hud.ctx.take'
        : player.nearbyVehicle.occupied && !player.nearbyVehicle.isParked
          ? 'hud.ctx.hijack'
          : 'hud.ctx.drive';
      this.els.contextPrompt.innerHTML = t('hud.ctx.vehicle', { action: t(actionKey), label });
      this.els.contextPrompt.classList.remove('hidden');
    } else if (player.vehicle && player.nearbyGarage) {
      this.els.contextPrompt.innerHTML = t('hud.ctx.garage', { name: tGarageName(player.nearbyGarage.id) });
      this.els.contextPrompt.classList.remove('hidden');
    } else {
      this.els.contextPrompt.classList.add('hidden');
    }

    // Arrest Progress Bar
    if (!freeMode && police.arrestProgress > 0.03) {
      this.els.arrestWarning.classList.remove('hidden');
      this.els.arrestFill.style.width = `${Math.min(100, Math.round(police.arrestProgress * 100))}%`;
    } else {
      this.els.arrestWarning.classList.add('hidden');
    }

    // Live Rotating Radar Minimap!
    this.minimap.render({
      player,
      police,
      missions,
      vfx,
      vehicles,
      customWaypoint,
      customWaypointPath,
      freeMode,
      elapsed,
    });
  }
}
