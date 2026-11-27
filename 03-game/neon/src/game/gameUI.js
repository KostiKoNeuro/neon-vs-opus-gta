/**
 * Solmara: Sun & Sirens — Title Screen, Open-World Action HUD, Pause/Mode Menu,
 * Radio Subtitles, Arrest Warning, Action Toasts & Busted/Wasted Overlays.
 */

import * as THREE from 'three';
import { MISSION_DEFS } from './missionSystem.js';
import { WEAPONS } from './playerSystem.js';
import { Minimap } from './minimap.js';

const _projVec = new THREE.Vector3();

export class GameUI {
  constructor(cityData) {
    this.cityData = cityData;
    this.hudHidden = false;
    this.toastTimer = 0;
    this.radioTimer = 0;

    // Callbacks wired by GameManager
    this.onStartGame = null;
    this.onEnterWatchMode = null;
    this.onResumeGame = null;
    this.onSelectMission = null;
    this.onSetTime = null;
    this.onToggleAudio = null;
    this.onToggleQuality = null;
    this.onRespawnNow = null;

    this._buildDOM();
    this.minimap = new Minimap(this.els.minimapCanvas, cityData);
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
          <div class="title-kicker">OPEN-WORLD RIVIERA CRIME ACTION</div>
          <h1 class="title-main">SOLMARA</h1>
          <div class="title-sub">SUN &amp; SIRENS</div>
          <p class="title-pitch">
            Walk the sun-drenched harbor streets, steal any car on the coast, tear through 5 high-stakes syndicate heists, and outrun the Policia across seven living districts.
          </p>
          <div class="title-actions">
            <button id="btn-play" class="btn-primary">PLAY GAME</button>
            <button id="btn-watch-tour" class="btn-secondary">Watch City Tour</button>
            <button id="btn-watch-fly" class="btn-secondary">Free Flight</button>
          </div>
          <div class="title-start-hint">Click <b>PLAY GAME</b> or press <b>Enter</b> / <b>Space</b> to drop straight into Avenida Aurelia</div>
          <div class="title-controls-grid">
            <div><span>WASD</span> Walk / Drive</div>
            <div><span>F / E</span> Enter &amp; Exit Any Car</div>
            <div><span>Mouse</span> Look &amp; Aim · <span>LMB</span> Shoot / Melee</div>
            <div><span>Space</span> Jump / Handbrake Drift</div>
            <div><span>Shift</span> Sprint / Nitro Turbo</div>
            <div><span>1–3 / Q</span> Switch Weapon</div>
            <div><span>Esc</span> Pause, Missions &amp; City Tour</div>
            <div><span>N / T / M</span> Next Mission · Time · Sound</div>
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

        <!-- Top-Right: Wanted Stars, Cash, Weapon, Clock & FPS -->
        <div class="hud-status-cluster">
          <div class="hud-wanted-row" id="hud-wanted-row">
            <span class="star" data-star="1">★</span>
            <span class="star" data-star="2">★</span>
            <span class="star" data-star="3">★</span>
            <span class="star" data-star="4">★</span>
            <span class="star" data-star="5">★</span>
          </div>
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
          <div class="speedo-hints"><b>SPACE</b> Drift · <b>SHIFT</b> Nitro · <b>F</b> Exit · <b>G</b> Horn</div>
        </div>

        <!-- Center Reticle -->
        <div id="aim-reticle" class="hidden">
          <div class="ret-dot"></div>
          <div class="ret-ring"></div>
        </div>

        <!-- 3D Projected World Waypoint Marker (Instant Distance + Direction!) -->
        <div id="world-waypoint" class="hidden">
          <div class="wp-diamond"></div>
          <div class="wp-dist" id="wp-dist">120m</div>
        </div>

        <!-- Nitro Boost Radial Edge Glow -->
        <div id="turbo-vignette"></div>

        <!-- Contextual Action Prompt ([F] Enter Car / Garage) -->
        <div id="context-prompt" class="hidden"></div>

        <!-- Arrest Warning Bar -->
        <div id="arrest-warning" class="hidden">
          <div class="arrest-title">POLICIA ARRESTING — ESCAPE!</div>
          <div class="arrest-track"><div class="arrest-fill" id="arrest-fill"></div></div>
        </div>

        <!-- Top-Center Action Toast -->
        <div id="action-toast" class="hidden"></div>

        <!-- Bottom-Center Radio Dialogue Banner -->
        <div id="radio-banner" class="hidden"></div>

        <!-- Subtle Key Hints Strip (On Foot) -->
        <div id="onfoot-hints">
          <span><b>F</b> Enter Car</span>
          <span><b>LMB</b> Shoot</span>
          <span><b>RMB</b> Aim</span>
          <span><b>1–3</b> Weapons</span>
          <span><b>N</b> Mission</span>
          <span><b>Esc</b> Menu / City Tour</span>
        </div>
      </div>

      <!-- 4. WATCH MODE TOP-RIGHT RETURN PILL -->
      <div id="watch-return-bar" class="hidden">
        <button id="btn-return-game" class="btn-primary small">Return to Game [Enter]</button>
      </div>

      <!-- 5. PAUSE / MISSIONS / WATCH MODE MENU (Esc) -->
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

      <!-- 6. BUSTED / WASTED OVERLAY -->
      <div id="outcome-overlay" class="hidden">
        <div class="outcome-card">
          <div class="outcome-title" id="outcome-title">BUSTED</div>
          <div class="outcome-detail" id="outcome-detail">Confiscated $150 · Released at Aurelia Precinct</div>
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

      speedo: root.querySelector('#hud-speedo'),
      speedoCarName: root.querySelector('#speedo-car-name'),
      speedoVal: root.querySelector('#speedo-val'),
      speedoHp: root.querySelector('#speedo-hp'),
      speedoNos: root.querySelector('#speedo-nos'),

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
    };

    // Wire buttons
    root.querySelector('#btn-play').addEventListener('click', () => this.onStartGame?.());
    root.querySelector('#btn-watch-tour').addEventListener('click', () => this.onEnterWatchMode?.('tour'));
    root.querySelector('#btn-watch-fly').addEventListener('click', () => this.onEnterWatchMode?.('fly'));
    root.querySelector('#btn-return-game').addEventListener('click', () => this.onStartGame?.());
    root.querySelector('#btn-resume').addEventListener('click', () => this.onResumeGame?.());
    root.querySelector('#btn-menu-tour').addEventListener('click', () => this.onEnterWatchMode?.('tour'));
    root.querySelector('#btn-menu-fly').addEventListener('click', () => this.onEnterWatchMode?.('fly'));
    root.querySelector('#btn-menu-orbit').addEventListener('click', () => this.onEnterWatchMode?.('orbit'));
    root.querySelector('#btn-continue-outcome').addEventListener('click', () => this.onRespawnNow?.());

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

  resetWantedVisuals() {
    for (const el of this.els.stars) {
      el.classList.remove('lit', 'spotted-red', 'spotted-blue', 'evading');
    }
    this.els.evadeWrap.classList.add('hidden');
    this.els.arrestWarning.classList.add('hidden');
  }

  refreshPauseMissionList(missions, player = null) {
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
    if (player && this.els.pauseStats) {
      const st = missions.stashes.filter((s) => s.collected).length;
      this.els.pauseStats.innerHTML = `
        <div><span>Cash</span><b>$${player.cash.toLocaleString()}</b></div>
        <div><span>Missions</span><b>${missions.completedMissions.size} / 5</b></div>
        <div><span>Gold Stashes</span><b>${st} / 12</b></div>
        <div><span>Top Speed</span><b>${player.topSpeedKmh} km/h</b></div>
        <div><span>Best Jump</span><b>${player.longestJumpM} m</b></div>
        <div><span>Escapes</span><b>${player.pursuitsEscaped}</b></div>
      `;
    }
  }

  setScreenState(state) {
    // state: 'title' | 'playing' | 'paused' | 'watch' | 'outcome'
    this.els.titleScreen.classList.toggle('hidden', state !== 'title');
    this.els.gameHud.classList.toggle('hidden', state !== 'playing' && state !== 'paused' && state !== 'outcome');
    this.els.pauseMenu.classList.toggle('hidden', state !== 'paused');
    this.els.watchReturnBar.classList.toggle('hidden', state !== 'watch');
    this.els.outcomeOverlay.classList.toggle('hidden', state !== 'outcome');
  }

  showOutcome(type, detail) {
    this.els.outcomeTitle.textContent = type;
    this.els.outcomeTitle.className = `outcome-title ${type === 'BUSTED' ? 'busted' : 'wasted'}`;
    this.els.outcomeDetail.textContent = detail;
    this.setScreenState('outcome');
  }

  showToast(text, kind = 'info') {
    this.els.toast.textContent = text;
    this.els.toast.className = `toast-${kind}`;
    this.els.toast.classList.remove('hidden');
    this.toastTimer = kind === 'mission' ? 4.2 : 2.8;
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

  update(dt, { player, police, missions, vfx, dayState, fps, elapsed, camera }) {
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

    // Top-Left Mission Objective & Progress
    const stashesFound = missions.stashes.filter((s) => s.collected).length;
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

    // Top-Right Wanted Stars + Evade Meter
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
      this.els.onfootHints.classList.remove('hidden');
    }

    // Reticle (subtle dot when carrying weapon, full crisp ring when aiming or firing!)
    const activeFire = player.aiming || player.muzzleFlashTimer > 0 || player.mouseButtons.left;
    const showReticle = player.active && ((!player.vehicle && w.id !== 'fists') || activeFire);
    this.els.reticle.classList.toggle('hidden', !showReticle);
    this.els.reticle.classList.toggle('tight', activeFire);
    this.els.reticle.style.opacity = activeFire ? '0.95' : '0.42';

    // Turbo speed-rush edge glow when boosting or >120 km/h!
    const speedKmh = player.vehicle ? player.vehicle.speed * 3.6 : 0;
    const rushAlpha = player.turboActive ? 0.55 : speedKmh > 115 ? Math.min(0.35, (speedKmh - 115) / 80) : 0;
    this.els.turboVignette.style.opacity = String(rushAlpha.toFixed(2));

    // Projected 3D Screen-Space Objective Waypoint Marker!
    if (camera && missions.gpsTarget) {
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

    // Contextual [F] Vehicle / Garage Prompt
    if (!player.vehicle && player.nearbyVehicle) {
      const label = player.getVehicleLabel(player.nearbyVehicle);
      const action = player.nearbyVehicle.isPolice
        ? 'Steal'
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
    if (police.arrestProgress > 0.03) {
      this.els.arrestWarning.classList.remove('hidden');
      this.els.arrestFill.style.width = `${Math.min(100, Math.round(police.arrestProgress * 100))}%`;
    } else {
      this.els.arrestWarning.classList.add('hidden');
    }

    // Live Rotating Radar Minimap!
    this.minimap.render({ player, police, missions, vfx, elapsed });
  }
}
