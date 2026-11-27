/**
 * Solmara Analytical Terrain & Coastal Geography.
 * Provides exact deterministic height, water masks, shoreline curves, and
 * surface classification shared by road building, architecture, flora,
 * camera collision, and future Stage 2–4 vehicle/pedestrian physics.
 */

import { CITY_META, CANAL, clamp, smoothstep, lerp } from './config.js';

const QUAY_Y = CITY_META.quayElevation;

/** Exact southern seawall / boardwalk Z coordinate along the mainland */
export function getMainlandCoastZ(x) {
  if (x < -410) {
    return 148 - smoothstep(-410, -510, x) * 180;
  }
  if (x < -140) {
    return 148;
  }
  if (x < 286) {
    return 152;
  }
  if (x < 304) {
    return lerp(152, 232, smoothstep(286, 304, x));
  }
  if (x <= 438) {
    return 232;
  }
  return 232 - smoothstep(438, 465, x) * 300;
}

/** Exact bridge deck elevation profile for Puente del Sol (X = 240, Z = 120..385) */
export function getBridgeDeckY(z) {
  if (z <= 120) return QUAY_Y;
  if (z >= 385) return 4.6;
  const t = (z - 120) / (385 - 120);
  const baseLine = lerp(QUAY_Y, 4.6, t);
  const arch = Math.sin(t * Math.PI);
  return baseLine + 15.2 * Math.pow(arch, 1.35);
}

/** Punta Faro breakwater island signed mask (> 0 inside land) */
export function getPuntaFaroMask(x, z) {
  const spineZ = 385 - 12 * smoothstep(90, 290, x) + 10 * Math.sin((x - 100) * 0.015);
  const dxWest = Math.max(0, 72 - x);
  const dxEast = Math.max(0, x - 302);
  const dz = z - spineZ;
  const dist = Math.hypot(dxWest + dxEast, dz * 1.05);
  return 38 - dist;
}

/** Check if (x, z) is inside the Grand Canal or its northern basin */
export function isInCanal(x, z, margin = 0) {
  const hw = CANAL.halfWidth + margin;
  if (z >= CANAL.startZ - margin && z <= CANAL.endZ + 12 && Math.abs(x - CANAL.centerX) <= hw) {
    return true;
  }
  const bd = Math.hypot(x - CANAL.basinCenterX, z - CANAL.basinCenterZ);
  if (bd <= CANAL.basinRadius + margin) return true;
  return false;
}

export function isWater(x, z) {
  if (isInCanal(x, z, -0.5)) return true;
  return getTerrainHeight(x, z) < 0.05;
}

/** Smooth organic coastal ridge height noise (no blocky cutoffs!) */
function ridgeNoise(x, z) {
  const a = Math.sin(x * 0.013 + z * 0.008) * 0.5 + 0.5;
  const b = Math.cos(x * 0.027 - z * 0.019 + 1.4) * 0.5 + 0.5;
  const c = Math.sin(x * 0.051 + z * 0.043 - 0.7) * 0.5 + 0.5;
  return a * 0.55 + b * 0.30 + c * 0.15;
}

/**
 * Analytical raw terrain height (in meters, water = 0.0).
 * Guaranteed smooth everywhere on land with organic rocky coastlines and zero stray dips!
 */
export function getTerrainHeight(x, z) {
  // 1. Grand Canal & Northern Basin carved cleanly down to riverbed (-3.2m)
  const canalWallDist = Math.abs(x - CANAL.centerX) - CANAL.halfWidth;
  if (z >= CANAL.startZ && z <= CANAL.endZ + 14 && canalWallDist < 1.5) {
    const t = smoothstep(-1.2, 1.2, canalWallDist);
    if (canalWallDist <= -1.2) return -3.2;
    return lerp(-3.2, QUAY_Y, t);
  }
  const basinDist = Math.hypot(x - CANAL.basinCenterX, z - CANAL.basinCenterZ);
  if (basinDist < CANAL.basinRadius + 2.0) {
    const t = smoothstep(CANAL.basinRadius - 1.5, CANAL.basinRadius + 1.8, basinDist);
    const rimH = getMainlandElevationUnmasked(x, z);
    return lerp(-2.8, rimH, t);
  }

  // 2. Punta Faro island across the harbor bay
  const pfMask = getPuntaFaroMask(x, z);
  if (z > 305 && pfMask > -22) {
    const landT = smoothstep(-16, 6, pfMask);
    const lighthouseKnoll = 6.2 * Math.exp(-((x - 82) ** 2 + (z - 384) ** 2) / (34 * 34));
    const bridgePad = smoothstep(200, 240, x) * smoothstep(295, 250, x);
    const islandH = lerp(4.6 + lighthouseKnoll, 4.6, bridgePad * 0.9);
    return lerp(-4.2, islandH, landT);
  }

  // 3. Mainland boundaries — continuous smooth coastline mask (ZERO hard cliff slices!)
  const coastZ = getMainlandCoastZ(x);

  // Eastern coast curves naturally around Porto Ferro (X=438) and Cabo Helios headland!
  let eastEdge = 438;
  if (z < -95) {
    // Organic rocky headland cape peaking around Z=-245, then tapering gently back inland to the NE
    const capeBulge = 34 * Math.exp(-((z + 240) ** 2) / (135 * 135));
    const northCoastCurve = smoothstep(-290, -540, z) * 160;
    const undul = Math.sin(z * 0.032) * 14 + Math.cos(z * 0.068) * 6;
    eastEdge = 432 + capeBulge - northCoastCurve + undul;
  }

  // Western coast curves naturally beyond Solvana cliffs
  const westEdge = -414 + Math.sin(z * 0.025) * 14 - smoothstep(-220, -480, z) * 55;

  const westT = smoothstep(westEdge - 58, westEdge + 6, x);
  const eastDropWidth = z < -105 ? 64 : 15; // Gentle organic rocky cliffs on Cabo Helios, crisp seawall at Porto Ferro
  const eastT = smoothstep(eastEdge + eastDropWidth * 0.65, eastEdge - eastDropWidth * 0.35, x);

  // Special case: La Ribera Golden Beach (X in [-410, -138], Z > 148)
  if (x >= -425 && x <= -135 && z > 146) {
    const beachMask = smoothstep(-425, -395, x) * smoothstep(-132, -148, x);
    if (beachMask > 0.01) {
      const beachDepth =
        z < 204
          ? lerp(QUAY_Y, -0.1, smoothstep(148, 204, z))
          : lerp(-0.1, -4.2, smoothstep(204, 295, z));
      const seawallH = z < coastZ ? QUAY_Y : lerp(QUAY_Y, -4.2, smoothstep(coastZ - 1, coastZ + 8, z));
      return lerp(seawallH, beachDepth, beachMask) * westT + -4.2 * (1 - westT);
    }
  }

  const southT = smoothstep(coastZ + 7, coastZ - 1.5, z);
  const landMask = westT * eastT * southT;

  if (landMask <= 0.001) {
    return -4.4;
  }

  const mainlandH = getMainlandElevationUnmasked(x, z);
  return lerp(-4.4, mainlandH, landMask);
}

/**
 * Inland elevation model:
 * - Flat 2.6m waterfront, downtown, marina & port
 * - Terraced Monte Solvana hillside (NW Old Quarter) rising to 21.5m
 * - Jardines de Mirador botanical plateau (North) rising to 11.8m
 * - Cabo Helios coastal headland (NE) rising to 26.5m
 * - Organic rolling coastal foothills behind the city (tapering gently into sea at East/West!)
 */
export function getMainlandElevationUnmasked(x, z) {
  let h = QUAY_Y;

  // 1. Monte Solvana (Old Quarter terraced hill, West of Grand Canal, North of Z = +15)
  const solvanaEastFade = smoothstep(-108, -168, x);
  const solvanaSouthFade = smoothstep(16, -215, z);
  const solvanaCrest =
    19.2 *
    solvanaEastFade *
    solvanaSouthFade *
    (0.92 + 0.08 * Math.cos((x + 275) * 0.014));
  const piazzaDist = Math.hypot(x + 275, z + 180);
  const piazzaFlatten = smoothstep(55, 22, piazzaDist);
  const solvanaH = lerp(solvanaCrest, 18.8, piazzaFlatten * 0.85);
  h += solvanaH;

  // 2. Jardines de Mirador (North civic park terrace, Z < -182)
  const parkNorth = smoothstep(-182, -315, z);
  const parkSpan = smoothstep(-155, -70, x) * smoothstep(265, 200, x);
  h = Math.max(h, QUAY_Y + 9.4 * parkNorth * parkSpan);

  // 3. Cabo Helios Headland (NE promontory centered at X = 345, Z = -245)
  const heliosDist = Math.hypot((x - 345) * 0.92, (z + 245) * 1.0);
  const heliosHill = 23.6 * smoothstep(145, 34, heliosDist);
  const obsFlat = smoothstep(46, 26, heliosDist);
  const heliosTarget = QUAY_Y + lerp(heliosHill, 23.4, obsFlat);
  const heliosRegion = smoothstep(-92, -142, z) * smoothstep(195, 252, x);
  h = lerp(h, Math.max(h, heliosTarget), heliosRegion);

  // 4. Gentle natural coastal foothills north of the city perimeter (tapered smoothly near east/west coasts!)
  if (z < -365) {
    const ridgeT = smoothstep(-365, -580, z);
    const coastFade = smoothstep(420, 210, x) * smoothstep(-470, -290, x);
    const rN = ridgeNoise(x, z);
    h += ridgeT * coastFade * (18 + rN * 38);
  }

  return h;
}

export function getSurfaceType(x, z) {
  if (isInCanal(x, z, 0)) return 'canal';
  const h = getTerrainHeight(x, z);
  if (h < 0.05) return 'water';
  if (x >= -420 && x <= -135 && z > 148 && z < 208) return 'beach';
  if (z > 305) return 'rock';
  if (x > 255 && z < -125 && Math.hypot(x - 345, z + 245) > 55) return 'cliff';
  if (z < -195 && x > -130 && x < 250) return 'park';
  if (x < -395 || z < -350) return 'hill';
  return 'urban';
}
