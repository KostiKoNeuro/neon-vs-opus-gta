/**
 * Solmara: Sun & Sirens — Full-Screen Interactive City Map (Stage 5).
 * Opens anytime via [M], clicking the HUD minimap, or from the Pause Menu.
 * Works seamlessly in BOTH Story Mode and Free Mode:
 *   - High-DPI pan & cursor-centered zoom over the 1024×1024 Solmara cartographic base
 *   - 7 localized district labels, landmarks, garages, ramps, stashes, medkits, missions & live police
 *   - Left-click anywhere to set a custom GPS waypoint mark (snaps shoreline if clicking deep water)
 *   - Right-click or button to clear mark; instant road-graph GPS routing synced to HUD & 3D beacon
 *   - Interactive hover tooltips with localized names & distances
 *   - Clean localized Legend + GPS Status side panel (and optional Free Mode fast-travel to mark!)
 */

import { MAP_BOUNDS, MAP_DISTRICT_CENTERS, getSharedCityBaseMap, worldToMap } from './mapRenderer.js';
import { MISSION_DEFS } from './missionSystem.js';
import { clamp } from '../city/config.js';
import {
  t,
  formatDistance,
  tDistrictName,
  tLandmarkName,
  tGarageName,
  tRampName,
  tStashName,
  tMissionTitle,
} from '../i18n/i18n.js';

export class WorldMap {
  constructor(cityData, worldPhysics) {
    this.cityData = cityData;
    this.worldPhysics = worldPhysics;
    this.baseCanvas = getSharedCityBaseMap(cityData);

    this.isOpen = false;
    this.zoom = 1.05;
    this.panX = 10; // World center X
    this.panZ = 25; // World center Z
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Drag & Hover state
    this.dragging = false;
    this.dragMoved = false;
    this.dragStart = { x: 0, y: 0, panX: 0, panZ: 0 };
    this.hoverItem = null;
    this.mousePos = { x: -1, y: -1 };
    this.hitTargets = [];
    this.lastSnapshot = null;

    // Callbacks wired by GameManager
    this.onClose = null;
    this.onOpenMenu = null;
    this.onSetWaypoint = null;
    this.onClearWaypoint = null;
    this.onTeleportToWaypoint = null;

    this._buildDOM();
    this._bindEvents();
  }

  _buildDOM() {
    const el = document.createElement('div');
    el.id = 'world-map-overlay';
    el.className = 'hidden';
    el.innerHTML = `
      <div class="wmap-shell">
        <div class="wmap-header">
          <div class="wmap-title-group">
            <span class="wmap-kicker" id="wmap-kicker"></span>
            <h2 id="wmap-title"></h2>
          </div>
          <div class="wmap-toolbar">
            <button id="wmap-zoom-in" class="btn-chip" title="+">+</button>
            <button id="wmap-zoom-out" class="btn-chip" title="−">−</button>
            <button id="wmap-center" class="btn-chip"></button>
            <button id="wmap-reset" class="btn-chip"></button>
            <button id="wmap-menu" class="btn-secondary small"></button>
            <button id="wmap-close" class="btn-primary small"></button>
          </div>
        </div>

        <div class="wmap-body">
          <div class="wmap-stage" id="wmap-stage">
            <canvas id="wmap-canvas"></canvas>
            <div id="wmap-tooltip" class="hidden"></div>
          </div>

          <aside class="wmap-sidebar">
            <div class="wmap-card">
              <div class="wmap-card-title" id="wmap-status-title"></div>
              <div class="wmap-meta-row">
                <span id="wmap-lbl-dist"></span>
                <b id="wmap-val-dist">—</b>
              </div>
              <div class="wmap-meta-row">
                <span id="wmap-lbl-mode"></span>
                <b id="wmap-val-mode">—</b>
              </div>
              <div class="wmap-wp-box" id="wmap-wp-box">
                <div class="wmap-wp-title" id="wmap-wp-title"></div>
                <div class="wmap-wp-sub" id="wmap-wp-sub"></div>
                <div class="wmap-wp-actions">
                  <button id="wmap-btn-clear" class="btn-secondary small hidden"></button>
                  <button id="wmap-btn-tp" class="btn-free small hidden"></button>
                </div>
              </div>
            </div>

            <div class="wmap-card wmap-legend-card">
              <div class="wmap-card-title" id="wmap-legend-title"></div>
              <div class="wmap-legend-list" id="wmap-legend-list"></div>
            </div>
          </aside>
        </div>

        <div class="wmap-footer" id="wmap-footer"></div>
      </div>
    `;
    document.body.appendChild(el);

    this.root = el;
    this.stage = el.querySelector('#wmap-stage');
    this.canvas = el.querySelector('#wmap-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.tooltip = el.querySelector('#wmap-tooltip');

    this.els = {
      kicker: el.querySelector('#wmap-kicker'),
      title: el.querySelector('#wmap-title'),
      btnCenter: el.querySelector('#wmap-center'),
      btnReset: el.querySelector('#wmap-reset'),
      btnMenu: el.querySelector('#wmap-menu'),
      btnClose: el.querySelector('#wmap-close'),
      statusTitle: el.querySelector('#wmap-status-title'),
      lblDist: el.querySelector('#wmap-lbl-dist'),
      valDist: el.querySelector('#wmap-val-dist'),
      lblMode: el.querySelector('#wmap-lbl-mode'),
      valMode: el.querySelector('#wmap-val-mode'),
      wpTitle: el.querySelector('#wmap-wp-title'),
      wpSub: el.querySelector('#wmap-wp-sub'),
      btnClear: el.querySelector('#wmap-btn-clear'),
      btnTp: el.querySelector('#wmap-btn-tp'),
      legendTitle: el.querySelector('#wmap-legend-title'),
      legendList: el.querySelector('#wmap-legend-list'),
      footer: el.querySelector('#wmap-footer'),
    };

    this.refreshStrings(false);
  }

  _bindEvents() {
    this.root.querySelector('#wmap-close').addEventListener('click', () => this.onClose?.());
    this.root.querySelector('#wmap-menu').addEventListener('click', () => this.onOpenMenu?.());
    this.root.querySelector('#wmap-zoom-in').addEventListener('click', () => this._zoomBy(1.28));
    this.root.querySelector('#wmap-zoom-out').addEventListener('click', () => this._zoomBy(1 / 1.28));
    this.root.querySelector('#wmap-center').addEventListener('click', () => this.centerOnPlayer());
    this.root.querySelector('#wmap-reset').addEventListener('click', () => this.resetView());
    this.els.btnClear.addEventListener('click', () => this.onClearWaypoint?.());
    this.els.btnTp.addEventListener('click', () => this.onTeleportToWaypoint?.());

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (!this.isOpen) return;
      this.onClearWaypoint?.();
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.isOpen || e.button !== 0) return;
      this.dragging = true;
      this.dragMoved = false;
      this.dragStart = {
        x: e.clientX,
        y: e.clientY,
        panX: this.panX,
        panZ: this.panZ,
      };
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isOpen) return;
      const rect = this.canvas.getBoundingClientRect();
      this.mousePos.x = e.clientX - rect.left;
      this.mousePos.y = e.clientY - rect.top;

      if (this.dragging) {
        const dx = e.clientX - this.dragStart.x;
        const dy = e.clientY - this.dragStart.y;
        if (Math.hypot(dx, dy) > 6) this.dragMoved = true;
        if (this.dragMoved) {
          const ppm = this._getPixelsPerMeter();
          this.panX = clamp(this.dragStart.panX - dx / ppm, MAP_BOUNDS.minX + 60, MAP_BOUNDS.maxX - 60);
          this.panZ = clamp(this.dragStart.panZ - dy / ppm, MAP_BOUNDS.minZ + 60, MAP_BOUNDS.maxZ - 60);
          this._renderNow();
        }
      } else {
        this._updateHoverTooltip();
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (!this.isOpen || !this.dragging) return;
      const wasDrag = this.dragMoved;
      this.dragging = false;
      this.dragMoved = false;
      if (e.button !== 0 || wasDrag) return;

      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      if (sx < 0 || sy < 0 || sx > rect.width || sy > rect.height) return;

      this._handleMapClick(sx, sy);
    });

    this.canvas.addEventListener('wheel', (e) => {
      if (!this.isOpen) return;
      e.preventDefault();
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      this._zoomBy(factor, sx, sy);
    }, { passive: false });

    window.addEventListener('resize', () => {
      if (this.isOpen) {
        this._resizeCanvas();
        this._renderNow();
      }
    });
  }

  _resizeCanvas() {
    const rect = this.stage.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(240, Math.floor(rect.height));
    this.logicalW = w;
    this.logicalH = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
  }

  _getPixelsPerMeter() {
    const spanX = MAP_BOUNDS.maxX - MAP_BOUNDS.minX;
    const spanZ = MAP_BOUNDS.maxZ - MAP_BOUNDS.minZ;
    const base = Math.min((this.logicalW || 800) / spanX, (this.logicalH || 600) / spanZ) * 0.94;
    return base * this.zoom;
  }

  _worldToScreen(wx, wz) {
    const ppm = this._getPixelsPerMeter();
    return {
      x: (this.logicalW || 800) * 0.5 + (wx - this.panX) * ppm,
      y: (this.logicalH || 600) * 0.5 + (wz - this.panZ) * ppm,
    };
  }

  _screenToWorld(sx, sy) {
    const ppm = this._getPixelsPerMeter();
    return {
      x: this.panX + (sx - (this.logicalW || 800) * 0.5) / ppm,
      z: this.panZ + (sy - (this.logicalH || 600) * 0.5) / ppm,
    };
  }

  _zoomBy(factor, pivotSx = null, pivotSy = null) {
    const px = pivotSx !== null ? pivotSx : (this.logicalW || 800) * 0.5;
    const py = pivotSy !== null ? pivotSy : (this.logicalH || 600) * 0.5;
    const before = this._screenToWorld(px, py);
    this.zoom = clamp(this.zoom * factor, 0.95, 3.6);
    const after = this._screenToWorld(px, py);
    this.panX = clamp(this.panX + (before.x - after.x), MAP_BOUNDS.minX + 60, MAP_BOUNDS.maxX - 60);
    this.panZ = clamp(this.panZ + (before.z - after.z), MAP_BOUNDS.minZ + 60, MAP_BOUNDS.maxZ - 60);
    this._renderNow();
  }

  centerOnPlayer() {
    if (!this.lastSnapshot?.player) return;
    this.panX = this.lastSnapshot.player.position.x;
    this.panZ = this.lastSnapshot.player.position.z;
    this.zoom = Math.max(this.zoom, 1.55);
    this._renderNow();
  }

  resetView() {
    this.panX = 10;
    this.panZ = 25;
    this.zoom = 1.02;
    this._renderNow();
  }

  _handleMapClick(sx, sy) {
    const snap = this.lastSnapshot;
    // If clicking right on the existing custom waypoint, clear it cleanly!
    if (snap?.customWaypoint) {
      const wpS = this._worldToScreen(snap.customWaypoint.x, snap.customWaypoint.z);
      if (Math.hypot(sx - wpS.x, sy - wpS.y) < 15) {
        this.onClearWaypoint?.();
        return;
      }
    }

    const worldPt = this._screenToWorld(sx, sy);
    let tx = clamp(worldPt.x, -420, 438);
    let tz = clamp(worldPt.z, -352, 410);
    let snapped = false;

    if (!this.worldPhysics.isSolidGround(tx, tz, 0.25)) {
      const safe = this.worldPhysics.findNearestSafePoint(tx, tz);
      tx = safe.x;
      tz = safe.z;
      snapped = true;
    }

    this.onSetWaypoint?.(tx, tz, snapped);
  }

  _updateHoverTooltip() {
    if (!this.isOpen || this.hitTargets.length === 0) {
      this.tooltip.classList.add('hidden');
      return;
    }
    const mx = this.mousePos.x;
    const my = this.mousePos.y;
    let best = null;
    let bestD = 16;
    for (let i = 0; i < this.hitTargets.length; i++) {
      const item = this.hitTargets[i];
      const d = Math.hypot(mx - item.sx, my - item.sy);
      if (d < bestD) {
        bestD = d;
        best = item;
      }
    }

    if (!best) {
      this.tooltip.classList.add('hidden');
      this.canvas.style.cursor = 'crosshair';
      return;
    }

    this.canvas.style.cursor = 'pointer';
    this.tooltip.innerHTML = best.sub
      ? `<b>${best.label}</b><span>${best.sub}</span>`
      : `<b>${best.label}</b>`;
    this.tooltip.classList.remove('hidden');

    const pad = 14;
    const tipW = this.tooltip.offsetWidth || 160;
    const tipH = this.tooltip.offsetHeight || 36;
    const left = Math.min(this.logicalW - tipW - 10, Math.max(10, mx + pad));
    const top = Math.min(this.logicalH - tipH - 10, Math.max(10, my - tipH - 6));
    this.tooltip.style.left = `${left}px`;
    this.tooltip.style.top = `${top}px`;
  }

  refreshStrings(freeMode = false) {
    this.els.kicker.textContent = t('map.kicker');
    this.els.title.textContent = t('map.title');
    this.els.btnCenter.textContent = t('map.center');
    this.els.btnReset.textContent = t('map.reset');
    this.els.btnMenu.textContent = t('map.backMenu');
    this.els.btnClose.textContent = t('map.close');
    this.els.statusTitle.textContent = t('map.statusTitle');
    this.els.lblDist.textContent = t('map.curDistrict');
    this.els.lblMode.textContent = t('map.curMode');
    this.els.btnClear.textContent = t('map.clearMark');
    this.els.btnTp.textContent = t('map.teleportMark');
    this.els.legendTitle.textContent = t('map.legendTitle');
    this.els.footer.innerHTML = t('map.footerHint');

    const legendItems = [
      { icon: 'player',   label: t('map.legend.player'),       show: true },
      { icon: 'waypoint', label: t('map.legend.waypoint'),     show: true },
      { icon: 'mission',  label: t('map.legend.mission'),      show: !freeMode },
      { icon: 'mstart',   label: t('map.legend.missionStart'), show: !freeMode },
      { icon: 'police',   label: t('map.legend.police'),       show: !freeMode },
      { icon: 'heli',     label: t('map.legend.heli'),         show: !freeMode },
      { icon: 'garage',   label: freeMode ? t('map.legend.garageFree') : t('map.legend.garage'), show: true },
      { icon: 'ramp',     label: t('map.legend.ramp'),         show: true },
      { icon: 'stash',    label: t('map.legend.stash'),        show: !freeMode },
      { icon: 'medkit',   label: t('map.legend.medkit'),       show: !freeMode },
      { icon: 'landmark', label: t('map.legend.landmark'),     show: true },
    ];

    this.els.legendList.innerHTML = legendItems
      .filter((it) => it.show)
      .map((it) => `
        <div class="wmap-legend-item">
          <span class="wmap-sym sym-${it.icon}"></span>
          <span>${it.label}</span>
        </div>
      `).join('');
  }

  open(snapshot) {
    this.isOpen = true;
    this.lastSnapshot = snapshot;
    this.root.classList.remove('hidden');
    this.refreshStrings(Boolean(snapshot?.freeMode));
    this._resizeCanvas();
    this.resetView();
    this.updateSidebar(snapshot);
    this._renderNow();
  }

  close() {
    this.isOpen = false;
    this.dragging = false;
    this.tooltip.classList.add('hidden');
    this.root.classList.add('hidden');
  }

  updateSnapshot(snapshot) {
    this.lastSnapshot = snapshot;
    if (!this.isOpen) return;
    this.updateSidebar(snapshot);
    this._renderNow();
  }

  updateSidebar(snap) {
    if (!snap) return;
    const { player, customWaypoint, customWaypointPath, freeMode } = snap;
    const curDist = this.cityData.getDistrictAt(player.position.x, player.position.z);
    this.els.valDist.textContent = curDist ? tDistrictName(curDist.id) : '—';
    this.els.valMode.textContent = freeMode ? t('pause.stat.modeFree') : t('pause.stat.modeStory');

    if (customWaypoint) {
      const wpDist = this.cityData.getDistrictAt(customWaypoint.x, customWaypoint.z);
      const distName = wpDist ? tDistrictName(wpDist.id) : '';
      let routeMeters = Math.hypot(customWaypoint.x - player.position.x, customWaypoint.z - player.position.z);
      if (customWaypointPath && customWaypointPath.length >= 2) {
        routeMeters = 0;
        for (let i = 1; i < customWaypointPath.length; i++) {
          routeMeters += Math.hypot(
            customWaypointPath[i].x - customWaypointPath[i - 1].x,
            customWaypointPath[i].z - customWaypointPath[i - 1].z
          );
        }
      }
      this.els.wpTitle.textContent = t('map.waypointActive', { district: distName });
      this.els.wpSub.textContent = t('map.waypointDist', { dist: formatDistance(routeMeters) });
      this.els.btnClear.classList.remove('hidden');
      this.els.btnTp.classList.toggle('hidden', !freeMode);
    } else {
      this.els.wpTitle.textContent = t('map.waypointNone');
      this.els.wpSub.textContent = t('map.waypointNoneHint');
      this.els.btnClear.classList.add('hidden');
      this.els.btnTp.classList.add('hidden');
    }
  }

  _renderNow() {
    if (!this.isOpen || !this.lastSnapshot) return;
    const snap = this.lastSnapshot;
    const { player, police, missions, vfx, vehicles, customWaypoint, customWaypointPath, freeMode, elapsed = 0 } = snap;

    const ctx = this.ctx;
    const W = this.logicalW || 800;
    const H = this.logicalH || 600;
    this.hitTargets = [];

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // Deep Mediterranean Sea backdrop (exact match to base map ocean pixel rgb(11,38,60) -> zero edge seam!)
    ctx.fillStyle = '#0b263c';
    ctx.fillRect(0, 0, W, H);

    // 1. Draw high-res 1024×1024 Solmara base map at current pan & zoom + sleek chart frame
    const tl = this._worldToScreen(MAP_BOUNDS.minX, MAP_BOUNDS.minZ);
    const br = this._worldToScreen(MAP_BOUNDS.maxX, MAP_BOUNDS.maxZ);
    ctx.drawImage(this.baseCanvas, tl.x, tl.y, br.x - tl.x, br.y - tl.y);
    ctx.strokeStyle = 'rgba(255, 224, 168, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);

    // Helper: draw road-following GPS route line
    const drawRoute = (pts, color, width, alpha, dashed = false) => {
      if (!pts || pts.length < 2) return;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const sp = this._worldToScreen(pts[i].x, pts[i].z);
        if (i === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      }
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (dashed) ctx.setLineDash([7, 5]);
      ctx.strokeStyle = 'rgba(10, 16, 26, 0.78)';
      ctx.lineWidth = width + 3.0;
      ctx.globalAlpha = alpha * 0.85;
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.globalAlpha = alpha;
      ctx.stroke();
      ctx.restore();
    };

    const distStrFromPlayer = (wx, wz) => formatDistance(Math.hypot(wx - player.position.x, wz - player.position.z));

    // 2. District Labels (subtle refined cartographic typography)
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontSize = clamp(Math.round(11 + this.zoom * 1.4), 11, 15);
    ctx.font = `800 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    for (const d of MAP_DISTRICT_CENTERS) {
      const sp = this._worldToScreen(d.x, d.z);
      const label = (d.labelKey ? t(d.labelKey) : tDistrictName(d.id)).toUpperCase();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(8, 16, 26, 0.82)';
      ctx.strokeText(label, sp.x, sp.y);
      ctx.fillStyle = 'rgba(255, 238, 206, 0.80)';
      ctx.fillText(label, sp.x, sp.y);
    }
    ctx.restore();

    // 3. GPS Routes (Mission route + Custom Waypoint route!)
    if (!freeMode && missions.gpsPath && missions.gpsPath.length >= 2) {
      const hasCustom = Boolean(customWaypoint && customWaypointPath && customWaypointPath.length >= 2);
      drawRoute(
        missions.gpsPath,
        missions.gpsTarget?.color || '#ffd452',
        hasCustom ? 3.0 : 4.2,
        hasCustom ? 0.55 : 0.92,
        hasCustom
      );
    }
    if (customWaypoint && customWaypointPath && customWaypointPath.length >= 2) {
      drawRoute(customWaypointPath, '#f255e8', 4.6, 0.96, false);
    }

    // 4. Landmarks (subtle ivory diamonds, show names cleanly when zoomed >= 1.45)
    for (const lm of this.cityData.landmarks) {
      const sp = this._worldToScreen(lm.x, lm.z);
      const lmName = tLandmarkName(lm.id);
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(Math.PI * 0.25);
      ctx.fillStyle = '#f5ecd9';
      ctx.strokeStyle = '#122030';
      ctx.lineWidth = 1.4;
      ctx.fillRect(-3.6, -3.6, 7.2, 7.2);
      ctx.strokeRect(-3.6, -3.6, 7.2, 7.2);
      ctx.restore();

      if (this.zoom >= 1.45) {
        ctx.font = '600 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(8, 16, 26, 0.85)';
        ctx.lineWidth = 3;
        ctx.strokeText(lmName, sp.x, sp.y - 11);
        ctx.fillStyle = '#f5ecd9';
        ctx.fillText(lmName, sp.x, sp.y - 11);
      }
      this.hitTargets.push({ sx: sp.x, sy: sp.y, label: lmName, sub: distStrFromPlayer(lm.x, lm.z) });
    }

    // 5. Stunt Jump Ramps (fixed + active portable ramps — amber triangles)
    for (const rm of vfx.ramps) {
      if (rm.active === false) continue;
      const sp = this._worldToScreen(rm.x, rm.z);
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y - 5.5);
      ctx.lineTo(sp.x + 5.2, sp.y + 4.5);
      ctx.lineTo(sp.x - 5.2, sp.y + 4.5);
      ctx.closePath();
      ctx.fillStyle = '#ffa63b';
      ctx.strokeStyle = '#141c26';
      ctx.lineWidth = 1.3;
      ctx.fill();
      ctx.stroke();

      const rName = rm.id.startsWith('portable_') ? tRampName('custom') : tRampName(rm.id);
      this.hitTargets.push({ sx: sp.x, sy: sp.y, label: rName, sub: distStrFromPlayer(rm.x, rm.z) });
    }

    // 6. Costa Auto Bay Garages (Cyan Square Badges with wrench dot)
    for (const g of vfx.garages) {
      const sp = this._worldToScreen(g.x, g.z);
      ctx.fillStyle = '#35eee6';
      ctx.strokeStyle = '#0b1824';
      ctx.lineWidth = 1.8;
      ctx.fillRect(sp.x - 5.5, sp.y - 5.5, 11, 11);
      ctx.strokeRect(sp.x - 5.5, sp.y - 5.5, 11, 11);
      ctx.fillStyle = '#0b1824';
      ctx.fillRect(sp.x - 2, sp.y - 2, 4, 4);
      this.hitTargets.push({ sx: sp.x, sy: sp.y, label: tGarageName(g.id), sub: distStrFromPlayer(g.x, g.z) });
    }

    // 7. Story-Mode Only Layers: Gold Stashes, Medkits, Mission Starts, Mission Goal & Police!
    if (!freeMode) {
      // 7a. Uncollected Gold Stashes
      for (const st of missions.stashes) {
        if (st.collected) continue;
        const sp = this._worldToScreen(st.x, st.z);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = '#ffe066';
        ctx.strokeStyle = '#161c24';
        ctx.lineWidth = 1.2;
        ctx.fill();
        ctx.stroke();
        this.hitTargets.push({
          sx: sp.x,
          sy: sp.y,
          label: t('map.hover.stash', { name: tStashName(st.id) }),
          sub: distStrFromPlayer(st.x, st.z),
        });
      }

      // 7b. Medkit Stations
      if (missions.medkits) {
        for (const mk of missions.medkits) {
          if (mk.cooldown > 0) continue;
          const sp = this._worldToScreen(mk.x, mk.z);
          ctx.fillStyle = '#10241d';
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 6.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#3ce696';
          ctx.fillRect(sp.x - 4.2, sp.y - 1.5, 8.4, 3.0);
          ctx.fillRect(sp.x - 1.5, sp.y - 4.2, 3.0, 8.4);
          this.hitTargets.push({ sx: sp.x, sy: sp.y, label: t('map.hover.medkit'), sub: distStrFromPlayer(mk.x, mk.z) });
        }
      }

      // 7c. Available Story Mission Start Badges (when no mission active)
      if (!missions.activeMission) {
        for (const def of MISSION_DEFS) {
          if (missions.completedMissions.has(def.id)) continue;
          const sp = this._worldToScreen(def.startX, def.startZ);
          const isNext = def.id === missions.nextMissionId;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, isNext ? 9.5 : 7.5, 0, Math.PI * 2);
          ctx.fillStyle = isNext ? '#ffd452' : 'rgba(255, 212, 82, 0.72)';
          ctx.strokeStyle = '#101824';
          ctx.lineWidth = 2;
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#101824';
          ctx.font = '900 9px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(def.code, sp.x, sp.y + 0.5);

          this.hitTargets.push({
            sx: sp.x,
            sy: sp.y,
            label: t('map.hover.missionStart', { code: def.code, title: tMissionTitle(def.id), reward: def.reward }),
            sub: distStrFromPlayer(def.startX, def.startZ),
          });
        }
      }

      // 7d. Police Patrols, Pursuers + Vision Cones, Roadblocks & Helicopter!
      const ppm = this._getPixelsPerMeter();
      if (vehicles && vehicles.policeCars) {
        for (const pc of vehicles.policeCars) {
          if (pc.hidden || pc.destroyed || pc.policePursuit || pc.playerControlled) continue;
          const sp = this._worldToScreen(pc.position.x, pc.position.z);
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 4.2, 0, Math.PI * 2);
          ctx.fillStyle = '#48a8ff';
          ctx.strokeStyle = '#0b1622';
          ctx.lineWidth = 1.4;
          ctx.fill();
          ctx.stroke();
          this.hitTargets.push({
            sx: sp.x,
            sy: sp.y,
            label: t('map.hover.police'),
            sub: distStrFromPlayer(pc.position.x, pc.position.z),
          });
        }
      }

      for (const b of police.barricades) {
        if (!b.active) continue;
        const sp = this._worldToScreen(b.x, b.z);
        ctx.fillStyle = '#ff7838';
        ctx.strokeStyle = '#160a04';
        ctx.lineWidth = 1.4;
        ctx.fillRect(sp.x - 5.5, sp.y - 3, 11, 6);
        ctx.strokeRect(sp.x - 5.5, sp.y - 3, 11, 6);
        this.hitTargets.push({ sx: sp.x, sy: sp.y, label: t('map.hover.roadblock'), sub: distStrFromPlayer(b.x, b.z) });
      }

      const flashRed = Math.sin(elapsed * 12) > 0;
      for (const p of police.pursuers) {
        const v = p.vehicle;
        if (v.hidden || v.destroyed) continue;
        const sp = this._worldToScreen(v.position.x, v.position.z);

        // Vision cone in North-up map coordinates (world +X = right, +Z = down, heading 0 = +Z!)
        const coneAng = Math.atan2(Math.cos(v.heading), Math.sin(v.heading));
        const coneR = (48 + police.stars * 5) * ppm;
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y);
        ctx.arc(sp.x, sp.y, coneR, coneAng - 0.62, coneAng + 0.62);
        ctx.closePath();
        ctx.fillStyle = flashRed ? 'rgba(255, 62, 62, 0.20)' : 'rgba(54, 152, 255, 0.20)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 5.8, 0, Math.PI * 2);
        ctx.fillStyle = flashRed ? '#ff3838' : '#2ea0ff';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.fill();
        ctx.stroke();

        this.hitTargets.push({
          sx: sp.x,
          sy: sp.y,
          label: t('map.hover.policePursuit'),
          sub: distStrFromPlayer(v.position.x, v.position.z),
        });
      }

      if (police.heliActive && police.livingWorld?.heli) {
        const hp = police.livingWorld.heli.group.position;
        const sp = this._worldToScreen(hp.x, hp.z);
        ctx.strokeStyle = '#ffdf66';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(sp.x - 9, sp.y - 9);
        ctx.lineTo(sp.x + 9, sp.y + 9);
        ctx.moveTo(sp.x + 9, sp.y - 9);
        ctx.lineTo(sp.x - 9, sp.y + 9);
        ctx.stroke();
        this.hitTargets.push({ sx: sp.x, sy: sp.y, label: t('map.hover.heli'), sub: distStrFromPlayer(hp.x, hp.z) });
      }

      // 7e. Active Mission Target Pulse
      if (missions.gpsTarget && missions.activeMission) {
        const gt = missions.gpsTarget;
        const sp = this._worldToScreen(gt.x, gt.z);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 13, 0, Math.PI * 2);
        ctx.strokeStyle = gt.color || '#ffd452';
        ctx.lineWidth = 2.2;
        ctx.globalAlpha = 0.65;
        ctx.stroke();
        ctx.globalAlpha = 1.0;

        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 7.2, 0, Math.PI * 2);
        ctx.fillStyle = gt.color || '#ffd452';
        ctx.strokeStyle = '#101824';
        ctx.lineWidth = 2.2;
        ctx.fill();
        ctx.stroke();

        this.hitTargets.push({
          sx: sp.x,
          sy: sp.y,
          label: t('map.hover.missionGoal', { label: gt.label }),
          sub: distStrFromPlayer(gt.x, gt.z),
        });
      }
    }

    // 8. Custom Player Waypoint Mark (Works in BOTH Story Mode AND Free Mode!)
    if (customWaypoint) {
      const sp = this._worldToScreen(customWaypoint.x, customWaypoint.z);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 15, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(242, 85, 232, 0.72)';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(Math.PI * 0.25);
      ctx.fillStyle = '#f255e8';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.fillRect(-6.5, -6.5, 13, 13);
      ctx.strokeRect(-6.5, -6.5, 13, 13);
      ctx.restore();

      const wpDist = this.cityData.getDistrictAt(customWaypoint.x, customWaypoint.z);
      this.hitTargets.push({
        sx: sp.x,
        sy: sp.y,
        label: t('map.hover.waypoint'),
        sub: `${wpDist ? tDistrictName(wpDist.id) + ' · ' : ''}${distStrFromPlayer(customWaypoint.x, customWaypoint.z)}`,
      });
    }

    // 9. Player Arrow (Marco Vega) — always on top, crisp & unmistakable!
    {
      const sp = this._worldToScreen(player.position.x, player.position.z);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 14, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 248, 232, 0.16)';
      ctx.fill();

      ctx.save();
      ctx.translate(sp.x, sp.y);
      // In North-up map coords (+X right, +Z down): heading 0 is +Z (down), heading PI is -Z (up)
      // Draw arrow pointing down (+Y) at rotation 0, rotate by -heading!
      ctx.rotate(-player.heading);
      ctx.beginPath();
      ctx.moveTo(0, 10.5);
      ctx.lineTo(-7.2, -7.5);
      ctx.lineTo(0, -3.5);
      ctx.lineTo(7.2, -7.5);
      ctx.closePath();
      ctx.fillStyle = '#fff9ec';
      ctx.strokeStyle = '#0b1622';
      ctx.lineWidth = 2.2;
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      this.hitTargets.push({ sx: sp.x, sy: sp.y, label: t('map.hover.player'), sub: '' });
    }

    // 10. Crisp Compass Rose (top-left of canvas — well-spaced arrow & letter!)
    ctx.save();
    const rx = 34, ry = 34;
    ctx.beginPath();
    ctx.arc(rx, ry, 19, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10, 19, 31, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 217, 138, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(rx, ry - 15);
    ctx.lineTo(rx - 4, ry - 8);
    ctx.lineTo(rx + 4, ry - 8);
    ctx.closePath();
    ctx.fillStyle = '#ff6b4a';
    ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.font = '800 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t('hud.north'), rx, ry + 4);
    ctx.restore();
  }
}
