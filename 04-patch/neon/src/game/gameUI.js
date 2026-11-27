/**
 * Solmara: Sun & Sirens — Title Screen, Open-World Action HUD, Free Mode Sandbox Bar
 * & Vehicle Spawner, Pause/Mode Menu, Radio Subtitles, Arrest Warning, Action Toasts
 * & Detained/Flatlined Overlays.
 */

import * as THREE from 'three';
import { MISSION_DEFS } from './missionSystem.js';
import { Minimap } from './minimap.js';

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

    // Callbacks wired by GameManager
    this.onStartGame = null;
    this.onStartFreeMode = null;
    this.onSwitchMode = null;
    this.onEnterWatchMode = null;
    this.onResumeGame = null;
    this.onSelectMission = null;
    this.onSetTime = null;
    this.onToggleAudio = null;
    this.onToggleQuality = null;
    this.onRespawnNow = null;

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
  }

  _buildDOM() {
    const vehicleCardsHtml = this.sandboxVehicles.map((v) => `
      <button class="spawner-car-btn" data-veh-key="${v.key}">
        <span class="spawner-swatch" style="background:${v.color}"></span>
        <span class="spawner-car-info">
          <b>${v.name}</b>
          <small>${v.tag}</small>
        </span>
      </button>
    `).join('');

    const teleportChipsHtml = this.teleportSpots.map((s) => `
      <button class="btn-chip tp-chip" data-spot="${s.id}">${s.name}</button>
    `).join('');

    const root = document.createElement('div');
    root.id = 'game-ui-root';
    root.innerHTML = `
      <!-- 1. DAMAGE / WANTED VIGNETTE -->
      <div id="hurt-vignette"></div>

      <!-- 2. TITLE SCREEN (Over Living Sunlit City Tour!) -->
      <div id="title-screen">
        <div class="title-card">
          <div class="title-kicker">OPEN-WORLD RIVIERA CRIME ACTION</div>
          <h1 class="title-main">SOLMARA</h1>
          <div class="title-sub">SUN &amp; SIRENS</div>
          <p class="title-pitch">
            Explore seven living coastal districts in Story Mode — five syndicate heists and 5-star Policia chases — or launch <b>Free Mode</b> with zero police, instant car spawning, stunt ramps, low gravity, and unlimited nitro.
          </p>
          <div class="title-actions">
            <button id="btn-play" class="btn-primary">PLAY STORY</button>
            <button id="btn-free-mode" class="btn-free">FREE MODE</button>
            <button id="btn-watch-tour" class="btn-secondary">Watch Tour</button>
            <button id="btn-watch-fly" class="btn-secondary">Free Flight</button>
          </div>
          <div class="title-start-hint">Click <b>PLAY STORY</b> (or press <b>Enter</b>) · Or jump into <b>FREE MODE</b> to drive any car with zero pressure</div>
          <div class="title-controls-grid">
            <div><span>WASD</span> Walk / Drive</div>
            <div><span>F / E</span> Enter &amp; Exit Any Car</div>
            <div><span>Mouse</span> Look &amp; Aim (Auto-Centers)</div>
            <div><span>Space</span> Jump / Handbrake Drift</div>
            <div><span>Shift</span> Sprint / Nitro Turbo</div>
            <div><span>1–3 / Q</span> Switch Weapon · <span>LMB</span> Fire</div>
            <div><span>V / B / X</span> Free Mode: Cars · Ramp · Hop</div>
            <div><span>Esc / T</span> Menu · Cycle Time of Day</div>
          </div>
        </div>
      </div>

      <!-- 3. ACTIVE GAMEPLAY HUD -->
      <div id="game-hud" class="hidden">
        <!-- Top-Left: Mission Objective & Progress -->
        <div class="hud-mission-box">
          <div class="hud-mission-header">
            <span class="hud-mission-tag" id="hud-mission-tag">FREE ROAM</span>
            <span class="hud-progress-pill" id="hud-progress-pill">Missions 0/5 · Stashes 0/12</span>
          </div>
          <div class="hud-mission-goal" id="hud-mission-goal">Drive to the Gold Beacon on Avenida Aurelia</div>
          <div class="hud-mission-sub" id="hud-mission-sub">Press [N] to start Mission 1 anytime</div>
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
          <div class="hud-freemode-badge hidden" id="hud-freemode-badge">FREE MODE · NO POLICE</div>
          <div class="hud-evade-wrap hidden" id="hud-evade-wrap">
            <span id="hud-evade-label">SPOTTED</span>
            <div class="hud-evade-track"><div class="hud-evade-fill" id="hud-evade-fill"></div></div>
          </div>
          <div class="hud-cash-row">
            <span class="hud-cash" id="hud-cash">$500</span>
            <span class="hud-cash-delta" id="hud-cash-delta"></span>
          </div>
          <div class="hud-weapon-row">
            <span class="hud-weapon-name" id="hud-weapon-name">2 · 9mm Sidearm</span>
            <span class="hud-meta-pill" id="hud-clock-fps">16:20 · 60 FPS</span>
          </div>
          <div class="hud-district-small" id="hud-game-district">Aurelia Core</div>
        </div>

        <!-- Bottom-Left: Rotating Minimap + Health & Armor/Boost -->
        <div class="hud-radar-dock">
          <div class="radar-frame">
            <canvas id="minimap-canvas" width="184" height="184"></canvas>
          </div>
          <div class="vitals-stack">
            <div class="vital-bar">
              <span class="vital-lbl">HP</span>
              <div class="vital-track"><div class="vital-fill hp" id="vital-hp"></div></div>
            </div>
            <div class="vital-bar">
              <span class="vital-lbl" id="vital-sec-lbl">AR</span>
              <div class="vital-track"><div class="vital-fill armor" id="vital-sec"></div></div>
            </div>
          </div>
        </div>

        <!-- Bottom-Center: Free Mode Sandbox Toy Bar (Visible ONLY in Free Mode!) -->
        <div id="freemode-bar" class="hidden">
          <button id="fm-btn-cars" class="fm-btn primary"><b>V</b> Spawn Car</button>
          <button id="fm-btn-ramp" class="fm-btn"><b>B</b> Drop Ramp</button>
          <button id="fm-btn-hop" class="fm-btn"><b>X</b> Hop</button>
          <button id="fm-btn-paint" class="fm-btn"><b>O</b> Respray</button>
          <button id="fm-btn-nitro" class="fm-btn active"><b>I</b> Inf. Nitro</button>
          <button id="fm-btn-grav" class="fm-btn"><b>L</b> Low Grav</button>
          <button id="fm-btn-tp" class="fm-btn">Teleport ▾</button>
          <button id="fm-btn-clear" class="fm-btn muted">Clear Ramps</button>
        </div>

        <!-- Free Mode Floating Vehicle Garage Spawner Drawer -->
        <div id="spawner-drawer" class="hidden">
          <div class="spawner-header">
            <div>
              <div class="spawner-kicker">SOLMARA GARAGE · FREE MODE</div>
              <h3>SPAWN ANY VEHICLE</h3>
            </div>
            <button id="spawner-close" class="btn-chip">Close [V]</button>
          </div>
          <div class="spawner-grid">${vehicleCardsHtml}</div>
        </div>

        <!-- Free Mode Floating Teleport Strip -->
        <div id="teleport-popover" class="hidden">
          <div class="tp-title">JUMP TO PLAYGROUND</div>
          <div class="tp-grid">${teleportChipsHtml}</div>
        </div>

        <!-- Bottom-Right: Speedometer & Vehicle Status (Visible When Driving) -->
        <div class="hud-speedo hidden" id="hud-speedo">
          <div class="speedo-car-name" id="speedo-car-name">Riviera Spider GT</div>
          <div class="speedo-num-row">
            <span class="speedo-val" id="speedo-val">0</span>
            <span class="speedo-unit">KM/H</span>
          </div>
          <div class="speedo-bars">
            <div class="speedo-bar-row"><span>CAR</span><div class="mini-track"><div class="mini-fill car-hp" id="speedo-hp"></div></div></div>
            <div class="speedo-bar-row"><span>NOS</span><div class="mini-track"><div class="mini-fill nitro" id="speedo-nos"></div></div></div>
          </div>
          <div class="speedo-hints" id="speedo-hints"><b>SPACE</b> Drift · <b>SHIFT</b> Nitro · <b>F</b> Exit · <b>G</b> Horn</div>
        </div>

        <!-- Center Reticle -->
        <div id="aim-reticle" class="hidden">
          <div class="ret-dot"></div>
          <div class="ret-ring"></div>
        </div>

        <!-- 3D Projected World Waypoint Marker -->
        <div id="world-waypoint" class="hidden">
          <div class="wp-diamond"></div>
          <div class="wp-dist" id="wp-dist">120m</div>
        </div>

        <!-- Nitro Boost Radial Edge Glow -->
        <div id="turbo-vignette"></div>

        <!-- Contextual Action Prompt ([F] Enter Car / Costa Auto Bay) -->
        <div id="context-prompt" class="hidden"></div>

        <!-- Arrest Warning Bar -->
        <div id="arrest-warning" class="hidden">
          <div class="arrest-title">POLICIA DETAINING — ESCAPE!</div>
          <div class="arrest-track"><div class="arrest-fill" id="arrest-fill"></div></div>
        </div>

        <!-- Top-Center Action Toast -->
        <div id="action-toast" class="hidden"></div>

        <!-- Bottom-Center Radio Dialogue Banner -->
        <div id="radio-banner" class="hidden"></div>

        <!-- Subtle Key Hints Strip (On Foot in Story Mode) -->
        <div id="onfoot-hints">
          <span><b>F</b> Enter Car</span>
          <span><b>LMB</b> Shoot</span>
          <span><b>RMB</b> Aim</span>
          <span><b>1–3</b> Weapons</span>
          <span><b>N</b> Mission</span>
          <span><b>Esc</b> Menu / Free Mode</span>
        </div>
      </div>

      <!-- 4. WATCH MODE TOP-RIGHT RETURN PILL -->
      <div id="watch-return-bar" class="hidden">
        <button id="btn-return-game" class="btn-primary small">Return to Game [Enter]</button>
      </div>

      <!-- 5. PAUSE / MISSIONS / MODE SWITCHER MENU (Esc) -->
      <div id="pause-menu" class="hidden">
        <div class="pause-panel">
          <div class="pause-header">
            <div>
              <div class="pause-kicker">SOLMARA: SUN &amp; SIRENS</div>
              <h2>GAME MENU</h2>
            </div>
            <button id="btn-resume" class="btn-primary small">Resume [Esc]</button>
          </div>

          <div class="pause-grid">
            <div class="pause-col">
              <h3>Story Missions</h3>
              <div id="pause-mission-list" class="mission-list"></div>
            </div>
            <div class="pause-col">
              <h3>Game Mode</h3>
              <div class="pause-btn-row">
                <button id="btn-mode-story" class="btn-secondary small">Story Mode</button>
                <button id="btn-mode-free" class="btn-free small">Free Mode</button>
              </div>
              <h3>Watch the Living City</h3>
              <div class="pause-btn-row">
                <button id="btn-menu-tour" class="btn-secondary small">Cinematic Tour</button>
                <button id="btn-menu-fly" class="btn-secondary small">Free Flight</button>
                <button id="btn-menu-orbit" class="btn-secondary small">Orbit View</button>
              </div>
              <h3>Time of Day</h3>
              <div class="pause-btn-row">
                <button class="btn-chip" data-hour="12.5">Noon</button>
                <button class="btn-chip" data-hour="17.6">Golden</button>
                <button class="btn-chip" data-hour="19.25">Sunset</button>
                <button class="btn-chip" data-hour="22.4">Night</button>
                <button class="btn-chip" data-hour="6.15">Dawn</button>
              </div>
              <h3>Options</h3>
              <div class="pause-btn-row">
                <button id="btn-toggle-audio" class="btn-secondary small">Sound: ON</button>
                <button id="btn-toggle-quality" class="btn-secondary small">Graphics: High</button>
              </div>
              <h3>Career Stats</h3>
              <div id="pause-stats" class="pause-stats"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- 6. DETAINED / FLATLINED OVERLAY -->
      <div id="outcome-overlay" class="hidden">
        <div class="outcome-card">
          <div class="outcome-title" id="outcome-title">DETAINED</div>
          <div class="outcome-detail" id="outcome-detail">Bail Paid: $150 · Released outside Aurelia Central Precinct</div>
          <button id="btn-continue-outcome" class="btn-primary">Continue [Space]</button>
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
      outcomeOverlay: root.querySelector('#outcome-overlay'),
      outcomeTitle: root.querySelector('#outcome-title'),
      outcomeDetail: root.querySelector('#outcome-detail'),

      minimapCanvas: root.querySelector('#minimap-canvas'),
      missionTag: root.querySelector('#hud-mission-tag'),
      progressPill: root.querySelector('#hud-progress-pill'),
      missionGoal: root.querySelector('#hud-mission-goal'),
      missionSub: root.querySelector('#hud-mission-sub'),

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

      vitalHp: root.querySelector('#vital-hp'),
      vitalSecLbl: root.querySelector('#vital-sec-lbl'),
      vitalSec: root.querySelector('#vital-sec'),

      freemodeBar: root.querySelector('#freemode-bar'),
      spawnerDrawer: root.querySelector('#spawner-drawer'),
      teleportPopover: root.querySelector('#teleport-popover'),
      fmBtnNitro: root.querySelector('#fm-btn-nitro'),
      fmBtnGrav: root.querySelector('#fm-btn-grav'),

      speedo: root.querySelector('#hud-speedo'),
      speedoCarName: root.querySelector('#speedo-car-name'),
      speedoVal: root.querySelector('#speedo-val'),
      speedoHp: root.querySelector('#speedo-hp'),
      speedoNos: root.querySelector('#speedo-nos'),
      speedoHints: root.querySelector('#speedo-hints'),

      reticle: root.querySelector('#aim-reticle'),
      worldWaypoint: root.querySelector('#world-waypoint'),
      wpDist: root.querySelector('#wp-dist'),
      turboVignette: root.querySelector('#turbo-vignette'),
      contextPrompt: root.querySelector('#context-prompt'),
      arrestWarning: root.querySelector('#arrest-warning'),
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
    };

    // Wire Title, Pause, Watch & Outcome buttons
    root.querySelector('#btn-play').addEventListener('click', () => this.onStartGame?.());
    root.querySelector('#btn-free-mode').addEventListener('click', () => this.onStartFreeMode?.());
    root.querySelector('#btn-watch-tour').addEventListener('click', () => this.onEnterWatchMode?.('tour'));
    root.querySelector('#btn-watch-fly').addEventListener('click', () => this.onEnterWatchMode?.('fly'));
    root.querySelector('#btn-return-game').addEventListener('click', () => this.onStartGame?.());
    root.querySelector('#btn-resume').addEventListener('click', () => this.onResumeGame?.());
    root.querySelector('#btn-mode-story').addEventListener('click', () => this.onSwitchMode?.(false));
    root.querySelector('#btn-mode-free').addEventListener('click', () => this.onSwitchMode?.(true));
    root.querySelector('#btn-menu-tour').addEventListener('click', () => this.onEnterWatchMode?.('tour'));
    root.querySelector('#btn-menu-fly').addEventListener('click', () => this.onEnterWatchMode?.('fly'));
    root.querySelector('#btn-menu-orbit').addEventListener('click', () => this.onEnterWatchMode?.('orbit'));
    root.querySelector('#btn-continue-outcome').addEventListener('click', () => this.onRespawnNow?.());

    // Wire Free Mode Sandbox Bar buttons
    root.querySelector('#fm-btn-cars').addEventListener('click', () => this.toggleSpawner());
    root.querySelector('#spawner-close').addEventListener('click', () => this.toggleSpawner(false));
    root.querySelector('#fm-btn-ramp').addEventListener('click', () => this.onDropRamp?.());
    root.querySelector('#fm-btn-hop').addEventListener('click', () => this.onHydraulicsHop?.());
    root.querySelector('#fm-btn-paint').addEventListener('click', () => this.onResprayCurrent?.());
    root.querySelector('#fm-btn-nitro').addEventListener('click', () => this.onToggleInfNitro?.());
    root.querySelector('#fm-btn-grav').addEventListener('click', () => this.onToggleLowGrav?.());
    root.querySelector('#fm-btn-clear').addEventListener('click', () => this.onClearRamps?.());
    root.querySelector('#fm-btn-tp').addEventListener('click', () => {
      this.teleportOpen = !this.teleportOpen;
      this.els.teleportPopover.classList.toggle('hidden', !this.teleportOpen);
      if (this.teleportOpen) this.toggleSpawner(false);
    });

    root.querySelectorAll('.spawner-car-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.onSpawnVehicle?.(btn.dataset.vehKey));
    });
    root.querySelectorAll('.tp-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.teleportOpen = false;
        this.els.teleportPopover.classList.add('hidden');
        this.onTeleportSpot?.(btn.dataset.spot);
      });
    });

    this.els.btnAudio.addEventListener('click', () => {
      const on = this.onToggleAudio?.();
      this.els.btnAudio.textContent = `Sound: ${on ? 'ON' : 'OFF'}`;
    });
    this.els.btnQuality.addEventListener('click', () => {
      const q = this.onToggleQuality?.();
      this.els.btnQuality.textContent = `Graphics: ${q}`;
    });
    root.querySelectorAll('.btn-chip[data-hour]').forEach((btn) => {
      btn.addEventListener('click', () => this.onSetTime?.(parseFloat(btn.dataset.hour)));
    });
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
    this.els.freemodeBar.classList.toggle('hidden', !isFree);
    this.els.wantedRow.classList.toggle('hidden', isFree);
    this.els.freemodeBadge.classList.toggle('hidden', !isFree);
    this.els.fmBtnNitro.classList.toggle('active', Boolean(infiniteNitro));
    this.els.fmBtnGrav.classList.toggle('active', Boolean(lowGravity));
    if (isFree) {
      this.radioTimer = 0;
      this.els.radio.classList.add('hidden');
    } else {
      this.toggleSpawner(false);
      this.teleportOpen = false;
      this.els.teleportPopover.classList.add('hidden');
    }
    this.els.speedoHints.innerHTML = isFree
      ? '<b>SPACE</b> Drift · <b>SHIFT</b> Nitro · <b>X</b> Hop · <b>B</b> Ramp · <b>V</b> Cars'
      : '<b>SPACE</b> Drift · <b>SHIFT</b> Nitro · <b>F</b> Exit · <b>G</b> Horn';
  }

  resetWantedVisuals() {
    for (const el of this.els.stars) {
      el.classList.remove('lit', 'spotted-red', 'spotted-blue', 'evading');
    }
    this.els.evadeWrap.classList.add('hidden');
    this.els.arrestWarning.classList.add('hidden');
  }

  refreshPauseMissionList(missions, player = null, freeMode = false) {
    const list = this.els.pauseMissionList;
    list.innerHTML = '';
    for (const def of MISSION_DEFS) {
      const done = missions.completedMissions.has(def.id);
      const active = missions.activeMission?.id === def.id;
      const btn = document.createElement('button');
      btn.className = `mission-item${done ? ' done' : ''}${active ? ' active' : ''}`;
      btn.innerHTML = `
        <div class="mi-top">
          <span><b>${def.code}</b> ${def.title}</span>
          <span class="mi-badge">${active ? 'ACTIVE' : done ? 'DONE' : `$${def.reward}`}</span>
        </div>
        <div class="mi-sub">${def.district}</div>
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
        <div><span>Mode</span><b>${freeMode ? 'Free Sandbox' : 'Story'}</b></div>
        <div><span>Cash</span><b>$${player.cash.toLocaleString()}</b></div>
        <div><span>Missions</span><b>${missions.completedMissions.size} / 5</b></div>
        <div><span>Gold Stashes</span><b>${st} / 12</b></div>
        <div><span>Top Speed</span><b>${player.topSpeedKmh} km/h</b></div>
        <div><span>Best Jump</span><b>${player.longestJumpM} m</b></div>
      `;
    }
  }

  setScreenState(state) {
    this.els.titleScreen.classList.toggle('hidden', state !== 'title');
    this.els.gameHud.classList.toggle('hidden', state !== 'playing' && state !== 'paused' && state !== 'outcome');
    this.els.pauseMenu.classList.toggle('hidden', state !== 'paused');
    this.els.watchReturnBar.classList.toggle('hidden', state !== 'watch');
    this.els.outcomeOverlay.classList.toggle('hidden', state !== 'outcome');
  }

  showOutcome(type, detail) {
    this.els.outcomeTitle.textContent = type;
    this.els.outcomeTitle.className = `outcome-title ${type === 'DETAINED' ? 'detained' : 'flatlined'}`;
    this.els.outcomeDetail.textContent = detail;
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

  update(dt, { player, police, missions, vfx, dayState, fps, elapsed, camera, freeMode = false }) {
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
      this.els.missionTag.textContent = 'FREE MODE';
      this.els.missionTag.classList.remove('active');
      this.els.missionTag.classList.add('freemode');
      this.els.progressPill.textContent = `Top ${player.topSpeedKmh} km/h · Jump ${player.longestJumpM}m`;
      this.els.missionGoal.textContent = 'Open City Sandbox — Zero Police, Zero Pressure';
      this.els.missionSub.textContent = '[V] Any Car · [B] Drop Ramp · [X] Stunt Hop · [O] Respray · [T] Time';
    } else {
      this.els.missionTag.classList.remove('freemode');
      this.els.progressPill.textContent = `Missions ${missions.completedMissions.size}/5 · Stashes ${stashesFound}/12`;
      if (missions.activeMission) {
        this.els.missionTag.textContent = `${missions.activeMission.def.code} · ${missions.activeMission.def.title}`;
        this.els.missionTag.classList.add('active');
      } else {
        this.els.missionTag.textContent = 'FREE ROAM';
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
        this.els.evadeLabel.textContent = police.spotted ? 'SPOTTED' : 'EVADING';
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
    this.els.cash.textContent = `$${player.cash.toLocaleString()}`;
    const w = player.getWeapon();
    this.els.weaponName.textContent = `${w.slot} · ${w.name}`;
    this.els.clockFps.textContent = `${dayState?.clock || '16:20'} · ${Math.round(fps)} FPS`;
    const distObj = this.cityData.getDistrictAt(player.position.x, player.position.z);
    if (distObj) this.els.district.textContent = distObj.name;

    // Vitals (HP + Armor/Stamina)
    this.els.vitalHp.style.width = `${Math.max(0, Math.round((player.hp / player.maxHp) * 100))}%`;
    this.els.vitalHp.style.background = player.hp > 50 ? '#3ce08c' : player.hp > 25 ? '#f5b83d' : '#ff4642';
    if (player.armor > 0) {
      this.els.vitalSecLbl.textContent = 'AR';
      this.els.vitalSec.style.width = `${Math.round((player.armor / player.maxArmor) * 100)}%`;
      this.els.vitalSec.style.background = '#4cc9ff';
    } else {
      this.els.vitalSecLbl.textContent = 'ST';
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

    // Projected 3D Screen-Space Objective Waypoint Marker (Story Mode)
    if (!freeMode && camera && missions.gpsTarget) {
      const gt = missions.gpsTarget;
      const distM = Math.round(Math.hypot(gt.x - player.position.x, gt.z - player.position.z));
      if (distM > 14) {
        const ty = vfx.worldPhysics.getPlayableSurface(gt.x, gt.z).y + 4.8;
        _projVec.set(gt.x, ty, gt.z).project(camera);
        if (_projVec.z < 1.0 && Math.abs(_projVec.x) < 0.94 && Math.abs(_projVec.y) < 0.88) {
          const sx = (_projVec.x * 0.5 + 0.5) * window.innerWidth;
          const sy = (-_projVec.y * 0.5 + 0.5) * window.innerHeight;
          this.els.worldWaypoint.style.left = `${sx.toFixed(1)}px`;
          this.els.worldWaypoint.style.top = `${sy.toFixed(1)}px`;
          this.els.worldWaypoint.style.setProperty('--wp-col', gt.color || '#ffd452');
          this.els.wpDist.textContent = `${distM}m`;
          this.els.worldWaypoint.classList.remove('hidden');
        } else {
          this.els.worldWaypoint.classList.add('hidden');
        }
      } else {
        this.els.worldWaypoint.classList.add('hidden');
      }
    } else {
      this.els.worldWaypoint.classList.add('hidden');
    }

    // Contextual [F] Vehicle / Costa Auto Bay Prompt
    if (!player.vehicle && !player.carTransition && player.nearbyVehicle) {
      const label = player.getVehicleLabel(player.nearbyVehicle);
      const action = player.nearbyVehicle.isPolice
        ? 'Take'
        : player.nearbyVehicle.occupied && !player.nearbyVehicle.isParked
          ? 'Hijack'
          : 'Drive';
      this.els.contextPrompt.innerHTML = `<b>[F]</b> ${action} ${label}`;
      this.els.contextPrompt.classList.remove('hidden');
    } else if (player.vehicle && player.nearbyGarage) {
      this.els.contextPrompt.innerHTML = `<b>${player.nearbyGarage.name}</b> · Respray &amp; Repair Ready`;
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
    this.minimap.render({ player, police, missions, vfx, elapsed });
  }
}
