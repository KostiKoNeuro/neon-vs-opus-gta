/**
 * Solmara: Sun & Sirens — Shared High-Resolution Cartographic Base Map (Stage 5).
 * Pre-renders a crisp 1024×1024 base map of Solmara ONCE at startup and shares it
 * between the HUD Rotating Minimap and the Full-Screen Interactive City Map.
 * Includes coastal depth shading, golden coves, Grand Canal, botanical gardens,
 * hillside elevation contours, building footprints, road hierarchy, bridges & piers.
 */

import { getTerrainHeight, isInCanal } from '../city/terrain.js';

export const MAP_BOUNDS = {
  minX: -460,
  maxX: 480,
  minZ: -380,
  maxZ: 460,
  size: 1024,
};

export const MAP_DISTRICT_CENTERS = [
  { id: 'aurelia',  x: 112,  z: -48 },
  { id: 'solvana',  x: -265, z: -155 },
  { id: 'ribera',   x: -255, z: 105 },
  { id: 'canale',   x: -84,  z: -28 },
  { id: 'porto',    x: 365,  z: 78 },
  { id: 'jardines', x: 82,   z: -262 },
  { id: 'helios',   x: 328,  z: -220, labelKey: 'dist.helios_short' },
  { id: 'faro',     x: 162,  z: 362,  labelKey: 'dist.faro_short' },
];

export function worldToMap(x, z, size = MAP_BOUNDS.size) {
  const u = (x - MAP_BOUNDS.minX) / (MAP_BOUNDS.maxX - MAP_BOUNDS.minX);
  const v = (z - MAP_BOUNDS.minZ) / (MAP_BOUNDS.maxZ - MAP_BOUNDS.minZ);
  return { x: u * size, y: v * size };
}

export function mapToWorld(mx, my, size = MAP_BOUNDS.size) {
  const x = MAP_BOUNDS.minX + (mx / size) * (MAP_BOUNDS.maxX - MAP_BOUNDS.minX);
  const z = MAP_BOUNDS.minZ + (my / size) * (MAP_BOUNDS.maxZ - MAP_BOUNDS.minZ);
  return { x, z };
}

let _cachedBaseCanvas = null;

/**
 * Bake or return cached 1024×1024 cartographic base canvas of Solmara.
 * Terrain raster runs at 512×512 (ultra-fast ~12ms) and upscales smoothly onto 1024×1024,
 * then crisp vector buildings, piers, roads, bridges, and roundabouts are drawn at full 1024×1024!
 */
export function getSharedCityBaseMap(cityData) {
  if (_cachedBaseCanvas) return _cachedBaseCanvas;

  const S = MAP_BOUNDS.size;
  const R = 512;

  // 1. Analytical terrain / bathymetry / contour raster at 512×512
  const terrainCanvas = document.createElement('canvas');
  terrainCanvas.width = R;
  terrainCanvas.height = R;
  const tctx = terrainCanvas.getContext('2d');
  const img = tctx.createImageData(R, R);
  const data = img.data;

  const spanX = MAP_BOUNDS.maxX - MAP_BOUNDS.minX;
  const spanZ = MAP_BOUNDS.maxZ - MAP_BOUNDS.minZ;

  for (let py = 0; py < R; py++) {
    const wz = MAP_BOUNDS.minZ + (py / R) * spanZ;
    for (let px = 0; px < R; px++) {
      const wx = MAP_BOUNDS.minX + (px / R) * spanX;
      const idx = (py * R + px) * 4;
      const canal = isInCanal(wx, wz, -0.5);
      const h = getTerrainHeight(wx, wz);

      let r, g, b;
      if (canal || h < 0.05) {
        // Layered Mediterranean bathymetric water depth shading
        const shallow = Math.max(0, Math.min(1, (h + 2.6) / 2.65));
        r = Math.round(11 + shallow * 12);
        g = Math.round(38 + shallow * 24);
        b = Math.round(60 + shallow * 28);
        // Subtle water shoreline ring
        if (!canal && h > -0.35) {
          r += 14; g += 22; b += 22;
        }
      } else if (wx >= -420 && wx <= -135 && wz > 148 && wz < 208) {
        // La Ribera golden sand beach cove
        r = 104; g = 93; b = 68;
      } else if (wz < -195 && wx > -130 && wx < 250) {
        // Jardines de Mirador botanical park
        r = 34; g = 74; b = 60;
      } else if (h > 9.5) {
        // Solvana Alta & Cabo Helios coastal hills with subtle contour lines!
        const lift = Math.min(28, (h - 9.5) * 1.15);
        r = 44 + lift * 0.78;
        g = 53 + lift * 0.68;
        b = 60 + lift * 0.45;
        const frac = (h * 0.25) % 1;
        if (frac < 0.07) {
          r += 10; g += 10; b += 8;
        }
      } else {
        // Urban Riviera coastal limestone
        r = 35; g = 45; b = 58;
      }

      data[idx] = Math.min(255, Math.round(r));
      data[idx + 1] = Math.min(255, Math.round(g));
      data[idx + 2] = Math.min(255, Math.round(b));
      data[idx + 3] = 255;
    }
  }
  tctx.putImageData(img, 0, 0);

  // 2. Full 1024×1024 composite canvas with crisp vector urbanism
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(terrainCanvas, 0, 0, S, S);

  // 2b. Subtle nautical coordinate grid lines over water/city
  ctx.strokeStyle = 'rgba(140, 195, 225, 0.06)';
  ctx.lineWidth = 1;
  for (let wx = -400; wx <= 400; wx += 100) {
    const p = worldToMap(wx, 0, S);
    ctx.beginPath();
    ctx.moveTo(p.x, 0);
    ctx.lineTo(p.x, S);
    ctx.stroke();
  }
  for (let wz = -300; wz <= 400; wz += 100) {
    const p = worldToMap(0, wz, S);
    ctx.beginPath();
    ctx.moveTo(0, p.y);
    ctx.lineTo(S, p.y);
    ctx.stroke();
  }

  // 3. Muelle del Sol wooden pier & Marina fingers
  const pierTL = worldToMap(-263, 140, S);
  const pierBR = worldToMap(-247, 284, S);
  ctx.fillStyle = '#8d7356';
  ctx.fillRect(pierTL.x, pierTL.y, pierBR.x - pierTL.x, pierBR.y - pierTL.y);
  ctx.strokeStyle = 'rgba(255, 226, 178, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(pierTL.x, pierTL.y, pierBR.x - pierTL.x, pierBR.y - pierTL.y);

  // 4. Port container stacks (subtle industrial detail in Porto Ferro)
  if (cityData.portStacks) {
    ctx.fillStyle = 'rgba(130, 88, 66, 0.68)';
    for (const st of cityData.portStacks) {
      const p0 = worldToMap(st.x - st.width * 0.5, st.z - st.depth * 0.5, S);
      const p1 = worldToMap(st.x + st.width * 0.5, st.z + st.depth * 0.5, S);
      ctx.fillRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
    }
  }

  // 5. Building footprints (subtle height-shaded limestone blocks with crisp edges!)
  for (const b of cityData.buildings) {
    const p0 = worldToMap(b.x - b.width * 0.5, b.z - b.depth * 0.5, S);
    const p1 = worldToMap(b.x + b.width * 0.5, b.z + b.depth * 0.5, S);
    const w = Math.max(3, p1.x - p0.x);
    const h = Math.max(3, p1.y - p0.y);

    // Subtle drop shadow
    ctx.fillStyle = 'rgba(8, 15, 24, 0.36)';
    ctx.fillRect(p0.x + 1.5, p0.y + 1.5, w, h);

    // Height-tinted rooftop fill
    const tall = Math.min(1, (b.height || 14) / 60);
    const r = Math.round(68 + tall * 38);
    const g = Math.round(84 + tall * 38);
    const bl = Math.round(102 + tall * 34);
    ctx.fillStyle = `rgb(${r},${g},${bl})`;
    ctx.fillRect(p0.x, p0.y, w, h);
    ctx.strokeStyle = 'rgba(215, 232, 248, 0.14)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(p0.x, p0.y, w, h);
  }

  // 6. Road Network (drawn in 2 passes: dark shoulder casing + crisp road surface!)
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawRoads = (casingPass) => {
    for (const edge of cityData.roadGraph.edges) {
      ctx.beginPath();
      edge.points.forEach((pt, idx) => {
        const mp = worldToMap(pt.x, pt.z, S);
        if (idx === 0) ctx.moveTo(mp.x, mp.y);
        else ctx.lineTo(mp.x, mp.y);
      });
      const isMajor = edge.roadClass === 'boulevard' || edge.roadClass === 'avenue';
      if (casingPass) {
        ctx.strokeStyle = edge.isHarborBridge ? '#4a1812' : '#16202c';
        ctx.lineWidth = edge.isHarborBridge ? 14.5 : isMajor ? 11.8 : 8.2;
      } else if (edge.isHarborBridge) {
        ctx.strokeStyle = '#e05844';
        ctx.lineWidth = 10.8;
      } else if (edge.isCanalBridge) {
        ctx.strokeStyle = '#d4b88c';
        ctx.lineWidth = isMajor ? 9.2 : 6.6;
      } else if (isMajor) {
        ctx.strokeStyle = '#b4c2d1';
        ctx.lineWidth = 8.6;
      } else if (edge.roadClass === 'cobble') {
        ctx.strokeStyle = '#9b968d';
        ctx.lineWidth = 5.4;
      } else {
        ctx.strokeStyle = '#8494a6';
        ctx.lineWidth = 5.8;
      }
      ctx.stroke();
    }
  };
  drawRoads(true);
  drawRoads(false);

  // 7. Roundabouts (Plaza del Sol, Observatorio Helios, etc.)
  for (const n of cityData.roadGraph.nodes) {
    if (!n.isRoundabout) continue;
    const mp = worldToMap(n.x, n.z, S);
    const rad = Math.max(7, n.roundaboutRadius * (S / spanX));
    ctx.beginPath();
    ctx.arc(mp.x, mp.y, rad, 0, Math.PI * 2);
    ctx.strokeStyle = '#16202c';
    ctx.lineWidth = 10.0;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(mp.x, mp.y, rad, 0, Math.PI * 2);
    ctx.strokeStyle = '#c4d1df';
    ctx.lineWidth = 6.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(mp.x, mp.y, Math.max(3, rad - 4.5), 0, Math.PI * 2);
    ctx.fillStyle = '#3c5a52';
    ctx.fill();
  }

  _cachedBaseCanvas = canvas;
  return canvas;
}
