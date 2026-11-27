/**
 * Solmara: Sun & Sirens — High-Craft Rotating Live Radar & Road-GPS Minimap (Stage 5).
 * Uses the shared 1024×1024 cartographic base map (mapRenderer.js) at crisp HiDPI,
 * displays player position, surrounding road network, mission objectives + GPS line,
 * custom user waypoint marks + magenta road GPS line (in Story AND Free Mode),
 * patrolling & pursuing police + vision cones + roadblocks + helicopter, garages,
 * nearby stashes, medkits, enemies, and localized North compass badge ('N' / 'С').
 */

import { MAP_BOUNDS, getSharedCityBaseMap, worldToMap } from './mapRenderer.js';
import { t } from '../i18n/i18n.js';

export class Minimap {
  constructor(canvas, cityData) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cityData = cityData;
    this.logicalSize = 184;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.round(this.logicalSize * this.dpr);
    this.canvas.height = Math.round(this.logicalSize * this.dpr);

    this.baseCanvas = getSharedCityBaseMap(cityData);
  }

  render({ player, police, missions, vfx, vehicles, customWaypoint = null, customWaypointPath = null, freeMode = false, elapsed = 0 }) {
    const ctx = this.ctx;
    const W = this.logicalSize;
    const H = this.logicalSize;
    const cx = W * 0.5;
    const cy = H * 0.5;
    const r = Math.min(cx, cy) - 3;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // Zoom out smoothly when driving fast so upcoming turns & police are easy to read!
    const spd = player.vehicle ? player.vehicle.speed : 0;
    const pixelsPerMeter = spd > 22 ? 0.54 : 0.72;
    const mapPxPerMeter = MAP_BOUNDS.size / (MAP_BOUNDS.maxX - MAP_BOUNDS.minX);
    const scale = pixelsPerMeter / mapPxPerMeter;

    // Camera-aligned heading so UP on minimap matches forward view!
    const camYaw = player.camYaw;
    const rot = camYaw - Math.PI;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);

    const worldToRadar = (wx, wz) => {
      const dx = (wx - player.position.x) * pixelsPerMeter;
      const dz = (wz - player.position.z) * pixelsPerMeter;
      return {
        x: cx + dx * cosR - dz * sinR,
        y: cy + dx * sinR + dz * cosR,
      };
    };

    const drawGpsPolyline = (pts, color, width = 3.2, alpha = 0.9, dashed = false) => {
      if (!pts || pts.length < 2) return;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const rp = worldToRadar(pts[i].x, pts[i].z);
        if (i === 0) ctx.moveTo(rp.x, rp.y);
        else ctx.lineTo(rp.x, rp.y);
      }
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (dashed) ctx.setLineDash([5, 4]);
      // Crisp dark casing for contrast over light roads
      ctx.strokeStyle = 'rgba(8, 15, 24, 0.72)';
      ctx.lineWidth = width + 2.2;
      ctx.globalAlpha = alpha * 0.85;
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.globalAlpha = alpha;
      ctx.stroke();
      ctx.restore();
    };

    ctx.save();
    // Circular radar clip
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#0d2638';
    ctx.fillRect(0, 0, W, H);

    // 1. Draw shared pre-baked 1024×1024 Solmara base map rotated around player!
    const pMap = worldToMap(player.position.x, player.position.z);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.drawImage(this.baseCanvas, -pMap.x, -pMap.y);
    ctx.restore();

    // 2. Mission GPS Route (Story Mode)
    if (!freeMode && missions.gpsPath && missions.gpsPath.length >= 2) {
      const hasCustom = Boolean(customWaypoint && customWaypointPath && customWaypointPath.length >= 2);
      drawGpsPolyline(
        missions.gpsPath,
        missions.gpsTarget?.color || '#ffd452',
        hasCustom ? 2.4 : 3.4,
        hasCustom ? 0.55 : 0.92,
        hasCustom
      );
    }

    // 2b. Custom Player Waypoint GPS Route (Works in BOTH Story Mode AND Free Mode!)
    if (customWaypoint && customWaypointPath && customWaypointPath.length >= 2) {
      drawGpsPolyline(customWaypointPath, '#f255e8', 3.6, 0.95, false);
    }

    // 3. Costa Auto Bay Garages (Cyan Squares)
    for (const g of vfx.garages) {
      const rp = worldToRadar(g.x, g.z);
      ctx.fillStyle = '#38f0e8';
      ctx.strokeStyle = '#0c1b28';
      ctx.lineWidth = 1.5;
      ctx.fillRect(rp.x - 4, rp.y - 4, 8, 8);
      ctx.strokeRect(rp.x - 4, rp.y - 4, 8, 8);
    }

    // 4. Story-Mode World Items (Stashes, Medkits, Enemies)
    if (!freeMode) {
      // Nearby uncollected Gold Stashes
      for (const st of missions.stashes) {
        if (st.collected) continue;
        if (Math.hypot(st.x - player.position.x, st.z - player.position.z) > 135) continue;
        const rp = worldToRadar(st.x, st.z);
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, 3.0, 0, Math.PI * 2);
        ctx.fillStyle = '#ffe066';
        ctx.fill();
      }

      // Nearby available Medkits
      if (missions.medkits) {
        for (const mk of missions.medkits) {
          if (mk.cooldown > 0) continue;
          if (Math.hypot(mk.x - player.position.x, mk.z - player.position.z) > 145) continue;
          const rp = worldToRadar(mk.x, mk.z);
          ctx.fillStyle = '#3ce696';
          ctx.fillRect(rp.x - 3.5, rp.y - 1.3, 7, 2.6);
          ctx.fillRect(rp.x - 1.3, rp.y - 3.5, 2.6, 7);
        }
      }

      // Active Syndicate Enemies
      for (const e of missions.enemies) {
        if (!e.active) continue;
        const rp = worldToRadar(e.x, e.z);
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, 3.8, 0, Math.PI * 2);
        ctx.fillStyle = '#ff4a3d';
        ctx.strokeStyle = '#1b0a0a';
        ctx.lineWidth = 1.2;
        ctx.fill();
        ctx.stroke();
      }
    }

    // 5. Police Units (Story Mode ONLY: nearby patrols + pursuing cruisers + cones + roadblocks + officers + heli)
    const flashRed = Math.sin(elapsed * 14) > 0;
    if (!freeMode) {
      // 5a. Non-pursuing nearby patrol police cruisers (subtle crisp blue indicator so player sees patrols!)
      if (vehicles && vehicles.policeCars) {
        for (const pc of vehicles.policeCars) {
          if (pc.hidden || pc.destroyed || pc.policePursuit || pc.playerControlled) continue;
          const dist = Math.hypot(pc.position.x - player.position.x, pc.position.z - player.position.z);
          if (dist > 155) continue;
          const rp = worldToRadar(pc.position.x, pc.position.z);
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, 3.4, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(78, 178, 255, 0.85)';
          ctx.strokeStyle = '#0e1924';
          ctx.lineWidth = 1.2;
          ctx.fill();
          ctx.stroke();
        }
      }

      // 5b. Active police roadblocks
      if (police.barricades) {
        for (const b of police.barricades) {
          if (!b.active) continue;
          const rp = worldToRadar(b.x, b.z);
          ctx.fillStyle = '#ff8038';
          ctx.strokeStyle = '#190c06';
          ctx.lineWidth = 1.1;
          ctx.fillRect(rp.x - 4, rp.y - 2.2, 8, 4.4);
          ctx.strokeRect(rp.x - 4, rp.y - 2.2, 8, 4.4);
        }
      }

      // 5c. Active pursuing cruisers + forward vision cones
      for (const p of police.pursuers) {
        const v = p.vehicle;
        if (v.destroyed || v.hidden) continue;
        const rp = worldToRadar(v.position.x, v.position.z);

        // Vision cone matching actual police forward sight cone (~105° cone, scaled by star sightRange!)
        const coneAng = Math.atan2(
          (Math.sin(v.heading) * sinR + Math.cos(v.heading) * cosR),
          (Math.sin(v.heading) * cosR - Math.cos(v.heading) * sinR)
        );
        const coneLen = (48 + police.stars * 5) * pixelsPerMeter;
        ctx.beginPath();
        ctx.moveTo(rp.x, rp.y);
        ctx.arc(rp.x, rp.y, coneLen, coneAng - 0.62, coneAng + 0.62);
        ctx.closePath();
        ctx.fillStyle = flashRed ? 'rgba(255, 62, 62, 0.22)' : 'rgba(54, 152, 255, 0.22)';
        ctx.fill();

        // Flashing police blip
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = flashRed ? '#ff3838' : '#2ea0ff';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.fill();
        ctx.stroke();
      }

      // 5d. Foot officers
      for (const o of police.officers) {
        if (!o.active) continue;
        const rp = worldToRadar(o.x, o.z);
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = '#48a8ff';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.9;
        ctx.fill();
        ctx.stroke();
      }

      // 5e. Police Helicopter
      if (police.heliActive && police.livingWorld?.heli) {
        const hp = police.livingWorld.heli.group.position;
        const rp = worldToRadar(hp.x, hp.z);
        ctx.strokeStyle = '#ffdf66';
        ctx.lineWidth = 2.1;
        const a = elapsed * 8;
        ctx.beginPath();
        ctx.moveTo(rp.x - Math.cos(a) * 8, rp.y - Math.sin(a) * 8);
        ctx.lineTo(rp.x + Math.cos(a) * 8, rp.y + Math.sin(a) * 8);
        ctx.moveTo(rp.x + Math.sin(a) * 8, rp.y - Math.cos(a) * 8);
        ctx.lineTo(rp.x - Math.sin(a) * 8, rp.y + Math.cos(a) * 8);
        ctx.stroke();
      }
    }

    // 6. Active Mission Objective Marker (Story Mode, clamped to radar rim!)
    if (!freeMode && missions.gpsTarget) {
      const raw = worldToRadar(missions.gpsTarget.x, missions.gpsTarget.z);
      let mx = raw.x, my = raw.y;
      const dx = mx - cx, dy = my - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > r - 10) {
        mx = cx + (dx / dist) * (r - 10);
        my = cy + (dy / dist) * (r - 10);
      }
      const pulse = 5.0 + Math.sin(elapsed * 6) * 1.3;
      ctx.beginPath();
      ctx.arc(mx, my, pulse, 0, Math.PI * 2);
      ctx.fillStyle = missions.gpsTarget.color || '#ffd452';
      ctx.strokeStyle = '#111a26';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
    }

    // 7. Custom Player Waypoint Pin (Story Mode AND Free Mode, clamped cleanly to rim!)
    if (customWaypoint) {
      const raw = worldToRadar(customWaypoint.x, customWaypoint.z);
      let mx = raw.x, my = raw.y;
      const dx = mx - cx, dy = my - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > r - 11) {
        mx = cx + (dx / dist) * (r - 11);
        my = cy + (dy / dist) * (r - 11);
      }
      const s = 6.2 + Math.sin(elapsed * 5.5) * 1.1;
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(Math.PI * 0.25);
      ctx.fillStyle = '#f255e8';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.fillRect(-s * 0.65, -s * 0.65, s * 1.3, s * 1.3);
      ctx.strokeRect(-s * 0.65, -s * 0.65, s * 1.3, s * 1.3);
      ctx.restore();
    }

    // 8. Player Center Arrow (always crisp & unmistakable!)
    ctx.save();
    ctx.translate(cx, cy);
    const pRelYaw = player.heading - player.camYaw;
    ctx.rotate(-pRelYaw);
    ctx.beginPath();
    ctx.moveTo(0, -8.5);
    ctx.lineTo(6.0, 6.8);
    ctx.lineTo(0, 3.2);
    ctx.lineTo(-6.0, 6.8);
    ctx.closePath();
    ctx.fillStyle = '#fff9ec';
    ctx.strokeStyle = '#0e1924';
    ctx.lineWidth = 1.7;
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore(); // End circular clip

    // Outer metallic Riviera bezel + red/blue wanted rim flash!
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    if (!freeMode && police.stars > 0 && police.spotted) {
      ctx.strokeStyle = flashRed ? 'rgba(255, 62, 62, 0.94)' : 'rgba(52, 158, 255, 0.94)';
      ctx.lineWidth = 3.0;
    } else if (customWaypoint) {
      ctx.strokeStyle = 'rgba(242, 85, 232, 0.72)';
      ctx.lineWidth = 2.2;
    } else {
      ctx.strokeStyle = 'rgba(255, 224, 166, 0.45)';
      ctx.lineWidth = 2.0;
    }
    ctx.stroke();

    // Localized North ('N' / 'С') pill orbiting rim cleanly!
    const nX = cx + Math.sin(rot) * (r - 1);
    const nY = cy - Math.cos(rot) * (r - 1);
    ctx.beginPath();
    ctx.arc(nX, nY, 9.5, 0, Math.PI * 2);
    ctx.fillStyle = '#101b29';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 217, 138, 0.68)';
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.fillStyle = '#ffd98a';
    ctx.font = '800 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t('hud.north'), nX, nY + 0.5);
  }
}
