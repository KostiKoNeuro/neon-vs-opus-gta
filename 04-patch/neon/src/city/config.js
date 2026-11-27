/**
 * Solmara City Configuration, Seeded PRNG, Palettes & District Definitions.
 * Designed as a clean, extensible data foundation for Stage 1 and Stages 2–4
 * (traffic, pedestrians, player vehicles, missions).
 */

export const CITY_META = {
  name: 'Solmara',
  subtitle: 'The Sun-Terraced Harbor City',
  version: '1.0.0',
  seed: 20261124,
  waterLevel: 0.0,
  quayElevation: 2.6,
  worldHalfSize: 640,
};

/** Deterministic Mulberry32 PRNG */
export function createRNG(seed = CITY_META.seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randRange(rng, min, max) {
  return min + rng() * (max - min);
}

export function randInt(rng, min, max) {
  return Math.floor(randRange(rng, min, max + 1));
}

export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Sun & golden-hour atmospheric settings */
export const LIGHTING = {
  sunAzimuthDeg: 236, // West-Southwest golden sun raking across bay & hillsides
  sunElevationDeg: 22,
  sunColor: 0xffd296,
  sunIntensity: 3.15,
  skyAmbientColor: 0x7cbcf2,
  groundAmbientColor: 0x8d6954,
  hemiIntensity: 0.95,
  fillColor: 0x89b4f8,
  fillIntensity: 0.36,
  fogColor: 0xecd0b6,
  fogDensity: 0.00054,
};

/** Grand Canal geometry constants */
export const CANAL = {
  centerX: -84,
  halfWidth: 16,
  minX: -100,
  maxX: -68,
  startZ: -215,
  endZ: 156,
  basinCenterX: -84,
  basinCenterZ: -242,
  basinRadius: 34,
};

/** Named districts with architectural themes & color palettes */
export const DISTRICTS = {
  aurelia: {
    id: 'aurelia',
    name: 'Aurelia Core',
    tagline: 'Art-Deco Financial Towers & Civic Plazas',
    bounds: { minX: -68, maxX: 280, minZ: -195, maxZ: 152 },
    wallPalette: [0xf1e6d2, 0xe8d9c0, 0xdfd3bf, 0xebe3d5, 0xd8cdb8, 0xe5d4bc],
    accentPalette: [0x2a6d7c, 0x3b8491, 0xc7954a, 0x456b7a, 0x9b6e44],
    glassPalette: [0x2b6e7d, 0x245d6e, 0x347c88, 0x1f4f61],
    roofPalette: [0x7c766e, 0x8a8278, 0x6c6862],
  },
  solvana: {
    id: 'solvana',
    name: 'Solvana Alta',
    tagline: 'Sun-Baked Terraced Old Quarter',
    bounds: { minX: -420, maxX: -100, minZ: -315, maxZ: 25 },
    wallPalette: [
      0xf2d5b2, 0xe9b48f, 0xf3e4cc, 0xdba582, 0xe8c99b,
      0xc7d1b6, 0xefd0a9, 0xe4a78a, 0xf5ebd8, 0xd8be9a,
    ],
    roofPalette: [0xb95638, 0xc96441, 0xa84b31, 0xc26e46, 0x9e442c],
    shutterPalette: [0x2d6b6d, 0x3d5c48, 0x7c4835, 0x35586c],
  },
  ribera: {
    id: 'ribera',
    name: 'La Ribera',
    tagline: 'Palm Boardwalk, Golden Cove & Marina',
    bounds: { minX: -420, maxX: -100, minZ: 25, maxZ: 285 },
    wallPalette: [0xfaf3e6, 0xf6e6d0, 0xf7dcd0, 0xe2f0ec, 0xfbf2dc, 0xf2e2cb],
    accentPalette: [0x2fa3a8, 0xe86e58, 0xf0b24a, 0x3d8ca6],
    roofPalette: [0xd4c8b8, 0xc96441, 0xdfd6c7],
  },
  canale: {
    id: 'canale',
    name: 'Canale Verde',
    tagline: 'Waterside Markets, Lofts & Arched Bridges',
    bounds: { minX: -125, maxX: -43, minZ: -215, maxZ: 152 },
    wallPalette: [0xead3b5, 0xdcb490, 0xe5c8a5, 0xcfa987, 0xf0dec4, 0xd6b08e],
    roofPalette: [0xb25135, 0x9c4932, 0x7d5846],
    awningPalette: [0xd9563e, 0x26828a, 0xe0a136, 0x35785c, 0xc24854],
  },
  porto: {
    id: 'porto',
    name: 'Porto Ferro',
    tagline: 'Deep-Water Container Terminal & Gantry Cranes',
    bounds: { minX: 275, maxX: 465, minZ: -115, maxZ: 245 },
    wallPalette: [0x9e8f81, 0xb29a84, 0x878d91, 0xa3755c, 0x7c8389],
    roofPalette: [0x6e6864, 0x7f6556, 0x5c6469],
    containerPalette: [0xc84434, 0x25688f, 0xd9962b, 0x2c7a62, 0xb85a32, 0x37597d],
  },
  jardines: {
    id: 'jardines',
    name: 'Jardines de Mirador',
    tagline: 'Terraced Botanical Park & Museo Solmara',
    bounds: { minX: -125, maxX: 255, minZ: -385, maxZ: -195 },
    wallPalette: [0xf4eee2, 0xebe3d3],
    accentPalette: [0x3d8b6f, 0xc89a56],
    roofPalette: [0xeae3d4, 0x5b8b7d],
  },
  helios: {
    id: 'helios',
    name: 'Cabo Helios & Punta Faro',
    tagline: 'Observatory Headland, Bay Bridge & Lighthouse Spit',
    bounds: { minX: 35, maxX: 455, minZ: -380, maxZ: 455 },
    wallPalette: [0xf5efe3, 0xe8dfd0],
    accentPalette: [0x4c9487, 0xd44b39, 0xc4954c],
    roofPalette: [0x519b8b, 0xd44b39],
  },
};

/** Determine which named district a world (x, z) point belongs to */
export function getDistrictAt(x, z) {
  if (z > 290 && x > 20 && x < 350) return DISTRICTS.helios;
  if (x > 210 && z > 152 && z <= 290 && x < 280) return DISTRICTS.helios; // Bridge span
  if (x >= 240 && z < -100) return DISTRICTS.helios;
  if (x >= 275 && z >= -115 && z <= 250) return DISTRICTS.porto;
  if (z < -190 && x >= -130 && x < 245) return DISTRICTS.jardines;
  if (x >= -124 && x <= -44 && z >= -220 && z <= 156) return DISTRICTS.canale;
  if (x < -100 && z >= 25) return DISTRICTS.ribera;
  if (x < -100 && z < 25) return DISTRICTS.solvana;
  if (z > 156) return DISTRICTS.ribera;
  return DISTRICTS.aurelia;
}
