/**
 * Solmara: Sun & Sirens — High-Craft Rotating Live Radar & Road-GPS Minimap.
 * Pre-renders Solmara's real coastline, Grand Canal, beaches, parks, building footprints,
 * and full road network onto an offscreen canvas ONCE at startup (ultra-fast!),
 * then renders a crisp player-centered rotating radar with road-following GPS line,
 * police cruisers + vision cones, helicopter, mission beacons, garages & stashes.
 */

import { getTerrainHeight, isInCanal } from '../city/terrain.js';

export class Minimap {
  constructor(canvas, cityData) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cityData = cityData;

    // World bounds mapped onto 512x512 base map
    this.worldMinX = -460;
    this.worldMaxX = 480;
    this.worldMinZ = -380;
    this.worldMaxZ = 460;
    this.mapSize = 512;

    this.baseCanvas = document.createElement('canvas');
    this.baseCanvas.width = this.mapSize;
    this.baseCanvas.height = this.mapSize;
    this._bakeCityBaseMap();
  }

  _worldToMap(x, z) {
    const u = (x - this.worldMinX) / (this.worldMaxX - this.worldMinX);
    const v = (z - this.worldMinZ) / (this.worldMaxZ - this.worldMinZ);
    return { x: u * this.mapSize, y: v * this.mapSize };
  }

  _bakeCityBaseMap() {
    const ctx = this.baseCanvas.getContext('2d');
    const S = this.mapSize;
    const img = ctx.createImageData(S, S);
    const data = img.data;

    // 1. Sample analytical coastline, canal, beach, park & hillsides!
    for (let py = 0; py < S; py++) {
      const wz = this.worldMinZ + (py / S) * (this.worldMaxZ - this.worldMinZ);
      for (let px = 0; px < S; px++) {
        const wx = this.worldMinX + (px / S) * (this.worldMaxX - this.worldMinX);
        const idx = (py * S + px) * 4;
        const canal = isInCanal(wx, wz, -0.5);
        const h = getTerrainHeight(wx, wz);

        let r, g, b;
        if (canal || h < 0.05) {
          // Deep Mediterranean harbor blue
          r = 14; g = 46; b = 68;
        } else if (wx >= -420 && wx <= -135 && wz > 148 && wz < 208) {
          // Golden beach cove
          r = 86; g = 78; b = 58;
        } else if (wz < -195 && wx > -130 && wx < 250) {
          // Jardines botanical green
          r = 32; g = 66; b = 56;
        } else if (h > 10) {
          // Solvana / Helios coastal hills
          const lift = Math.min(24, (h - 10) * 1.1);
          r = 44 + lift * 0.7; g = 52 + lift * 0.6; b = 58 + lift * 0.4;
        } else {
          // Urban coastal limestone ground
          r = 34; g = 43; b = 54;
        }
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // 2. Draw all building footprints cleanly!
    ctx.fillStyle = 'rgba(72, 88, 106, 0.85)';
    for (const b of this.cityData.buildings) {
      const p0 = this._worldToMap(b.x - b.width * 0.5, b.z - b.depth * 0.5);
      const p1 = this._worldToMap(b.x + b.width * 0.5, b.z + b.depth * 0.5);
      ctx.fillRect(p0.x, p0.y, Math.max(2, p1.x - p0.x), Math.max(2, p1.y - p0.y));
    }

    // 3. Draw full Solmara Road Network & Bridges!
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const edge of this.cityData.roadGraph.edges) {
      ctx.beginPath();
      edge.points.forEach((pt, idx) => {
        const mp = this._worldToMap(pt.x, pt.z);
        if (idx === 0) ctx.moveTo(mp.x, mp.y);
        else ctx.lineTo(mp.x, mp.y);
      });
      if (edge.isHarborBridge) {
        ctx.strokeStyle = '#d95340';
        ctx.lineWidth = 5.5;
      } else if (edge.roadClass === 'boulevard' || edge.roadClass === 'avenue') {
        ctx.strokeStyle = '#9aa8b8';
        ctx.lineWidth = 4.6;
      } else {
        ctx.strokeStyle = '#738394';
        ctx.lineWidth = 3.0;
      }
      ctx.stroke();
    }

    // Roundabouts
    for (const n of this.cityData.roadGraph.nodes) {
      if (!n.isRoundabout) continue;
      const mp = this._worldToMap(n.x, n.z);
      ctx.beginPath();
      ctx.arc(mp.x, mp.y, n.roundaboutRadius * 0.55, 0, Math.PI * 2);
      ctx.strokeStyle = '#aebbc9';
      ctx.lineWidth = 3.2;
      ctx.stroke();
    }
  }

  render({ player, police, missions, vfx, elapsed }) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const cx = W * 0.5;
    const cy = H * 0.5;
    const r = Math.min(cx, cy) - 3;

    ctx.clearRect(0, 0, W, H);

    // Zoom out slightly when driving fast so upcoming turns are easy to read!
    const spd = player.vehicle ? player.vehicle.speed : 0;
    const pixelsPerMeter = spd > 22 ? 0.56 : 0.72;
    const mapPxPerMeter = this.mapSize / (this.worldMaxX - this.worldMinX);
    const scale = pixelsPerMeter / mapPxPerMeter;

    // Camera-aligned heading so UP on minimap matches forward view!
    const camYaw = player.camYaw;
    const rot = camYaw - Math.PI; // Forward direction (+sin yaw, +cos yaw) rotates cleanly to -Y (screen UP)!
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

    ctx.save();
    // Circular radar clip
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#0d2638';
    ctx.fillRect(0, 0, W, H);

    // 1. Draw pre-baked Solmara base map rotated around player!
    const pMap = this._worldToMap(player.position.x, player.position.z);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.drawImage(this.baseCanvas, -pMap.x, -pMap.y);
    ctx.restore();

    // 2. Draw Golden Road-Following GPS Line!
    if (missions.gpsPath && missions.gpsPath.length >= 2) {
      ctx.beginPath();
      missions.gpsPath.forEach((pt, idx) => {
        const rp = worldToRadar(pt.x, pt.z);
        if (idx === 0) ctx.moveTo(rp.x, rp.y);
        else ctx.lineTo(rp.x, rp.y);
      });
      ctx.strokeStyle = missions.gpsTarget?.color || '#ffd452';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = 0.88;
      ctx.stroke();
      ctx.globalAlpha = 1.0;
    }

    // 3. Draw Costa Auto Bay Garages (Cyan Squares)
    for (const g of vfx.garages) {
      const rp = worldToRadar(g.x, g.z);
      ctx.fillStyle = '#38f0e8';
      ctx.strokeStyle = '#0c1b28';
      ctx.lineWidth = 1.5;
      ctx.fillRect(rp.x - 4, rp.y - 4, 8, 8);
      ctx.strokeRect(rp.x - 4, rp.y - 4, 8, 8);
    }

    // 4. Draw Nearby Uncollected Gold Stashes (within 130m)
    for (const st of missions.stashes) {
      if (st.collected) continue;
      if (Math.hypot(st.x - player.position.x, st.z - player.position.z) > 135) continue;
      const rp = worldToRadar(st.x, st.z);
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe066';
      ctx.fill();
    }

    // 5. Draw Active Syndicate Enemies (Crimson Dots)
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

    // 6. Draw Pursuing Police Cruisers + Vision Cones + Foot Officers + Helicopter!
    const flashRed = Math.sin(elapsed * 14) > 0;
    for (const p of police.pursuers) {
      const v = p.vehicle;
      if (v.destroyed || v.hidden) continue;
      const rp = worldToRadar(v.position.x, v.position.z);

      // Police vision cone!
      const coneAng = Math.atan2(
        (Math.sin(v.heading) * sinR + Math.cos(v.heading) * cosR),
        (Math.sin(v.heading) * cosR - Math.cos(v.heading) * sinR)
      );
      ctx.beginPath();
      ctx.moveTo(rp.x, rp.y);
      ctx.arc(rp.x, rp.y, 38 * pixelsPerMeter, coneAng - 0.45, coneAng + 0.45);
      ctx.closePath();
      ctx.fillStyle = flashRed ? 'rgba(255, 62, 62, 0.22)' : 'rgba(54, 152, 255, 0.22)';
      ctx.fill();

      // Flashing police blip
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, 4.4, 0, Math.PI * 2);
      ctx.fillStyle = flashRed ? '#ff3838' : '#2ea0ff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.3;
      ctx.fill();
      ctx.stroke();
    }

    for (const o of police.officers) {
      if (!o.active) continue;
      const rp = worldToRadar(o.x, o.z);
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, 3.3, 0, Math.PI * 2);
      ctx.fillStyle = '#48a8ff';
      ctx.fill();
    }

    if (police.heliActive && police.livingWorld?.heli) {
      const hp = police.livingWorld.heli.group.position;
      const rp = worldToRadar(hp.x, hp.z);
      ctx.strokeStyle = '#ffdf66';
      ctx.lineWidth = 2;
      const a = elapsed * 8;
      ctx.beginPath();
      ctx.moveTo(rp.x - Math.cos(a) * 8, rp.y - Math.sin(a) * 8);
      ctx.lineTo(rp.x + Math.cos(a) * 8, rp.y + Math.sin(a) * 8);
      ctx.moveTo(rp.x + Math.sin(a) * 8, rp.y - Math.cos(a) * 8);
      ctx.lineTo(rp.x - Math.sin(a) * 8, rp.y + Math.cos(a) * 8);
      ctx.stroke();
    }

    // 7. Draw Active Mission Objective Marker (clamped cleanly to radar rim when far!)
    if (missions.gpsTarget) {
      const raw = worldToRadar(missions.gpsTarget.x, missions.gpsTarget.z);
      let mx = raw.x, my = raw.y;
      const dx = mx - cx, dy = my - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > r - 10) {
        mx = cx + (dx / dist) * (r - 10);
        my = cy + (dy / dist) * (r - 10);
      }
      const pulse = 5.2 + Math.sin(elapsed * 6) * 1.4;
      ctx.beginPath();
      ctx.arc(mx, my, pulse, 0, Math.PI * 2);
      ctx.fillStyle = missions.gpsTarget.color || '#ffd452';
      ctx.strokeStyle = '#111a26';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
    }

    // 8. Player Center Arrow (always crisp & unmistakable!)
    ctx.save();
    ctx.translate(cx, cy);
    const pRelYaw = player.heading - player.camYaw;
    ctx.rotate(-pRelYaw);
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5.8, 6.5);
    ctx.lineTo(0, 3.2);
    ctx.lineTo(-5.8, 6.5);
    ctx.closePath();
    ctx.fillStyle = '#fff9ec';
    ctx.strokeStyle = '#0e1924';
    ctx.lineWidth = 1.6;
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore(); // End circular clip

    // Outer metallic Riviera bezel + red/blue wanted rim flash + North compass badge!
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    if (police.stars > 0 && police.spotted) {
      ctx.strokeStyle = flashRed ? 'rgba(255, 62, 62, 0.92)' : 'rgba(52, 158, 255, 0.92)';
      ctx.lineWidth = 3.0;
    } else {
      ctx.strokeStyle = 'rgba(255, 224, 166, 0.42)';
      ctx.lineWidth = 2.0;
    }
    ctx.stroke();

    // North 'N' pill orbiting rim cleanly!
    const nX = cx + Math.sin(rot) * (r - 1);
    const nY = cy - Math.cos(rot) * (r - 1);
    ctx.beginPath();
    ctx.arc(nX, nY, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#101b29';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 217, 138, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#ffd98a';
    ctx.font = '700 10px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nX, nY + 0.5);
  }
}
