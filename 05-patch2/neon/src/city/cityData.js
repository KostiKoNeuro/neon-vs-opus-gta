/**
 * Solmara Master City Data Store.
 * Dense, authentic Mediterranean coastal urbanism: 230+ varied multi-part buildings,
 * exact rectangular parcel clearance, lush pocket parks, shipping yards, colliders,
 * curated viewpoints & cinematic aerial tour.
 */

import { CITY_META, DISTRICTS, createRNG, randRange, randInt, clamp, getDistrictAt } from './config.js';
import { getTerrainHeight, getMainlandCoastZ, isInCanal } from './terrain.js';
import { buildRoadGraph } from './roadGraph.js';

export const LANDMARKS = [
  {
    id: 'torre_solmara',
    name: 'Torre Solmara',
    district: 'aurelia',
    x: 155,
    z: -30,
    radius: 26,
    height: 124,
    description: '124m stepped limestone & aquamarine-glass neo-Art-Deco flagship tower',
  },
  {
    id: 'plaza_del_sol',
    name: 'Plaza del Sol',
    district: 'aurelia',
    x: 115,
    z: 20,
    radius: 25,
    height: 16,
    description: 'Grand civic roundabout plaza with gilded sunburst fountain',
  },
  {
    id: 'puente_del_sol',
    name: 'Puente del Sol',
    district: 'helios',
    x: 240,
    z: 252,
    radius: 24,
    height: 68,
    description: 'Twin-pylon vermilion-and-ivory suspension bridge spanning the harbor mouth',
  },
  {
    id: 'helios_observatory',
    name: 'Observatorio Helios',
    district: 'helios',
    x: 345,
    z: -245,
    radius: 34,
    height: 36,
    description: 'Cliffside limestone rotunda with oxidized-copper observatory dome',
  },
  {
    id: 'torre_campana',
    name: 'Torre Campana',
    district: 'solvana',
    x: -275,
    z: -180,
    radius: 21,
    height: 44,
    description: 'Historic hillside bell tower crowning Piazza Campana in Solvana Alta',
  },
  {
    id: 'museo_solmara',
    name: 'Museo Solmara',
    district: 'jardines',
    x: 115,
    z: -286,
    radius: 34,
    height: 22,
    description: 'Sculptural cantilevered white-shell contemporary art pavilion',
  },
  {
    id: 'rueda_del_mar',
    name: 'Muelle del Sol & Rueda del Mar',
    district: 'ribera',
    x: -255,
    z: 266,
    radius: 26,
    height: 44,
    description: 'Timber boardwalk pier and coastal observation Ferris wheel',
  },
  {
    id: 'faro_solmara',
    name: 'Faro Solmara',
    district: 'helios',
    x: 82,
    z: 384,
    radius: 20,
    height: 34,
    description: 'Crimson-and-white striped coastal lighthouse on Punta Faro',
  },
  {
    id: 'porto_ferro_berth',
    name: 'Porto Ferro Terminal',
    district: 'porto',
    x: 425,
    z: 95,
    radius: 30,
    height: 42,
    description: 'Deep-water gantry crane quay and moored freighter vessel',
  },
];

export const VIEWPOINTS = [
  {
    id: 'harbor_panorama',
    label: 'Bay Panorama',
    mode: 'orbit',
    pos: [-110, 128, 345],
    target: [55, 22, -30],
  },
  {
    id: 'aurelia_avenue',
    label: 'Avenida Aurelia (Street)',
    mode: 'street',
    pos: [46, 4.45, 24],
    target: [148, 26, -18],
  },
  {
    id: 'canale_verde',
    label: 'Canale Verde (Street)',
    mode: 'street',
    pos: [-57.5, 4.45, 74],
    target: [-86, 8, -35],
  },
  {
    id: 'solvana_hill',
    label: 'Solvana Alta (Hilltop)',
    mode: 'street',
    pos: [-226, 17.5, -124],
    target: [-275, 29, -180],
  },
  {
    id: 'la_ribera_boardwalk',
    label: 'La Ribera Beach & Pier',
    mode: 'street',
    pos: [-205, 4.5, 144],
    target: [-255, 18, 260],
  },
  {
    id: 'puente_del_sol',
    label: 'Puente del Sol Bridge',
    mode: 'street',
    pos: [240, 19.6, 245],
    target: [155, 36, -20],
  },
  {
    id: 'porto_ferro',
    label: 'Porto Ferro Cranes',
    mode: 'orbit',
    pos: [545, 76, 260],
    target: [375, 20, 75],
  },
  {
    id: 'helios_overlook',
    label: 'Observatorio Helios',
    mode: 'orbit',
    pos: [445, 86, -125],
    target: [225, 24, -265],
  },
  {
    id: 'faro_solmara',
    label: 'Faro Solmara Lighthouse',
    mode: 'orbit',
    pos: [28, 34, 435],
    target: [140, 22, 160],
  },
  {
    id: 'aurelia_intersection',
    label: 'Avenida del Sol Crossing (Street)',
    mode: 'street',
    pos: [21, 5.2, 102],
    target: [38, 3.8, 122],
  },
  {
    id: 'plaza_roundabout',
    label: 'Plaza del Sol Roundabout',
    mode: 'orbit',
    pos: [86, 21, 52],
    target: [115, 5, 20],
  },
];

export const TOUR_KEYFRAMES = [
  { pos: [-75, 106, 345], target: [85, 24, -10] },
  { pos: [175, 58, 285], target: [165, 24, 20] },
  { pos: [470, 74, 175], target: [365, 18, 60] },
  { pos: [435, 76, -170], target: [305, 26, -240] },
  { pos: [148, 66, -350], target: [68, 16, -165] },
  { pos: [76, 36, -38], target: [115, 8, 20] },
  { pos: [-76, 22, -135], target: [-84, 6, 45] },
  { pos: [-355, 72, -210], target: [-240, 22, -135] },
  { pos: [-340, 44, 265], target: [-240, 16, 205] },
  { pos: [-145, 70, 375], target: [70, 20, 120] },
];

export function generateCityData() {
  const rng = createRNG(CITY_META.seed);
  const roadGraph = buildRoadGraph();

  const buildings = [];
  const plazas = [];
  const portStacks = [];

  /** Accurate rectangular 9-point footprint validator (maximizes urban density with ZERO overlaps!) */
  function isFootprintValid(cx, cz, w, d, margin = 1.1) {
    const hw = w * 0.5 + margin;
    const hd = d * 0.5 + margin;
    const samples = [
      [cx, cz],
      [cx - hw, cz - hd], [cx + hw, cz - hd],
      [cx - hw, cz + hd], [cx + hw, cz + hd],
      [cx, cz - hd], [cx, cz + hd],
      [cx - hw, cz], [cx + hw, cz],
    ];

    for (const [sx, sz] of samples) {
      if (isInCanal(sx, sz, 2.5)) return false;
      if (sz > getMainlandCoastZ(sx) - 4.0) return false;
      if (sx < -412 || sx > 432 || sz < -350) return false;
      if (getTerrainHeight(sx, sz) < 2.15) return false;
      if (roadGraph.overlapsRoad(sx, sz, 0.45)) return false;
    }

    // Reserve hero landmark footprints cleanly
    const diagR = Math.hypot(hw, hd) * 0.65;
    for (const lm of LANDMARKS) {
      if (Math.hypot(cx - lm.x, cz - lm.z) < lm.radius + diagR * 0.65) {
        return false;
      }
    }

    // Keep clear of already placed buildings
    for (const b of buildings) {
      const dx = Math.abs(cx - b.x);
      const dz = Math.abs(cz - b.z);
      if (dx < (w + b.width) * 0.5 + 1.2 && dz < (d + b.depth) * 0.5 + 1.2) {
        return false;
      }
    }
    return true;
  }

  let bldId = 1;
  function addBuilding(spec) {
    const hw = spec.width * 0.5;
    const hd = spec.depth * 0.5;
    const h0 = getTerrainHeight(spec.x - hw, spec.z - hd);
    const h1 = getTerrainHeight(spec.x + hw, spec.z - hd);
    const h2 = getTerrainHeight(spec.x - hw, spec.z + hd);
    const h3 = getTerrainHeight(spec.x + hw, spec.z + hd);
    const hc = getTerrainHeight(spec.x, spec.z);
    const maxY = Math.max(h0, h1, h2, h3, hc, 2.6);
    const minY = Math.min(h0, h1, h2, h3, hc, 2.6);
    const foundationDepth = Math.max(2.6, maxY - minY + 2.6);

    const bld = {
      id: `bld_${bldId++}`,
      district: spec.district,
      archetype: spec.archetype,
      x: spec.x,
      y: maxY,
      z: spec.z,
      foundationDepth,
      width: spec.width,
      depth: spec.depth,
      height: spec.height,
      rotation: spec.rotation || 0,
      floors: Math.max(1, Math.round(spec.height / (spec.floorHeight || 3.6))),
      wallColor: spec.wallColor,
      accentColor: spec.accentColor,
      roofColor: spec.roofColor,
      glassColor: spec.glassColor,
      hasAwning: Boolean(spec.hasAwning),
      awningColor: spec.awningColor || 0xd9563e,
      roofType: spec.roofType || 'flat',
      hasBalconies: Boolean(spec.hasBalconies),
      hasPodium: Boolean(spec.hasPodium),
      setbacks: spec.setbacks || 0,
      hasSpire: Boolean(spec.hasSpire),
      hasHelipad: Boolean(spec.hasHelipad),
      hasWing: Boolean(spec.hasWing),
      wingSide: spec.wingSide || 0,
      collider: {
        minX: spec.x - hw,
        maxX: spec.x + hw,
        minY: minY - 1.0,
        maxY: maxY + spec.height,
        minZ: spec.z - hd,
        maxZ: spec.z + hd,
      },
    };
    buildings.push(bld);
    return bld;
  }

  /** Subdivide a block into tight, lively, varied parcels! */
  function populateBlock(minX, maxX, minZ, maxZ, districtId) {
    const bw = maxX - minX;
    const bd = maxZ - minZ;
    if (bw < 13 || bd < 13) return;

    const district = DISTRICTS[districtId];
    const centerX = (minX + maxX) * 0.5;
    const centerZ = (minZ + maxZ) * 0.5;

    if (districtId === 'jardines') {
      plazas.push({ x: centerX, z: centerZ, width: bw, depth: bd, type: 'park' });
      return;
    }

    // Reserve ONE sculptural terraced piazza in Solvana Alta so the hilltop reads breathable & authentic
    if (districtId === 'solvana' && Math.abs(centerX + 235) < 28 && Math.abs(centerZ + 130) < 28) {
      plazas.push({ x: centerX, z: centerZ, width: bw * 0.78, depth: bd * 0.78, type: 'plaza' });
      return;
    }

    let cols, rows;
    if (districtId === 'aurelia') {
      cols = bw > 48 ? 2 : 1;
      rows = bd > 46 ? 3 : bd > 30 ? 2 : 1;
    } else if (districtId === 'solvana') {
      cols = Math.max(2, Math.floor(bw / 18));
      rows = Math.max(3, Math.floor(bd / 20));
    } else if (districtId === 'ribera') {
      cols = Math.max(2, Math.floor(bw / 24));
      rows = Math.max(2, Math.floor(bd / 26));
    } else if (districtId === 'canale') {
      cols = 1;
      rows = Math.max(3, Math.floor(bd / 21));
    } else if (districtId === 'porto') {
      cols = bw > 48 ? 2 : 1;
      rows = Math.max(2, Math.floor(bd / 34));
    } else {
      cols = 2;
      rows = 2;
    }

    const cellW = bw / cols;
    const cellD = bd / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lotCX = minX + (c + 0.5) * cellW + randRange(rng, -0.9, 0.9);
        const lotCZ = minZ + (r + 0.5) * cellD + randRange(rng, -0.9, 0.9);

        let w, d, height, archetype, roofType, hasAwning, hasBalconies, hasPodium, setbacks, hasSpire, hasHelipad;
        let wallColor, accentColor, roofColor, glassColor, awningColor;
        let hasWing = false, wingSide = 0;

        if (districtId === 'aurelia') {
          const distCore = Math.hypot(lotCX - 140, lotCZ + 25);
          const skylineBoost = Math.max(0, 1 - distCore / 210);
          w = clamp(cellW * randRange(rng, 0.74, 0.85), 12.5, 25);
          d = clamp(cellD * randRange(rng, 0.74, 0.84), 12.5, 22);

          // Step down gracefully along the waterfront (Z > 65) so towers frame the bay without walling it off!
          const waterfrontStep = lotCZ > 65 ? 0.65 : 1.0;
          const isTower = (skylineBoost > 0.22 || rng() < 0.34) && (lotCZ < 80 || rng() < 0.45);
          height = isTower
            ? (randRange(rng, 30, 52) + skylineBoost * randRange(rng, 20, 44)) * waterfrontStep
            : randRange(rng, 14, 28) + skylineBoost * 10;

          archetype = isTower
            ? rng() < 0.56 ? 'artdeco_tower' : 'glass_tower'
            : 'midtown_block';
          roofType = archetype === 'artdeco_tower' ? 'stepped' : 'flat_parapet';
          setbacks = archetype === 'artdeco_tower' ? randInt(rng, 1, 2) : isTower ? 1 : 0;
          hasPodium = height > 22;
          hasSpire = archetype === 'artdeco_tower' && height > 58 && rng() < 0.5;
          hasHelipad = archetype === 'glass_tower' && height > 48 && !hasSpire && rng() < 0.35;
          hasAwning = lotCZ > 35 || lotCX < 25 || archetype === 'midtown_block';
          hasBalconies = archetype === 'midtown_block';
          wallColor = district.wallPalette[Math.floor(rng() * district.wallPalette.length)];
          accentColor = district.accentPalette[Math.floor(rng() * district.accentPalette.length)];
          roofColor = district.roofPalette[Math.floor(rng() * district.roofPalette.length)];
          glassColor = district.glassPalette[Math.floor(rng() * district.glassPalette.length)];
          awningColor = DISTRICTS.canale.awningPalette[Math.floor(rng() * DISTRICTS.canale.awningPalette.length)];
        } else if (districtId === 'solvana') {
          w = clamp(cellW * randRange(rng, 0.74, 0.90), 9.5, 17.5);
          d = clamp(cellD * randRange(rng, 0.72, 0.88), 9.5, 18.0);
          // Rich authentic height variation from intimate 2-story cottages (7.5m) to 4-story palazzos (18.5m)!
          height = randRange(rng, 7.5, 18.2);
          archetype = 'med_villa';
          roofType = rng() < 0.6 ? 'hip_terracotta' : 'gable_terracotta';
          setbacks = 0;
          hasPodium = false;
          hasSpire = false;
          hasHelipad = false;
          hasAwning = rng() < 0.55;
          hasBalconies = rng() < 0.78;
          hasWing = rng() < 0.42;
          wingSide = Math.floor(rng() * 4);
          wallColor = district.wallPalette[Math.floor(rng() * district.wallPalette.length)];
          accentColor = district.shutterPalette[Math.floor(rng() * district.shutterPalette.length)];
          roofColor = district.roofPalette[Math.floor(rng() * district.roofPalette.length)];
          glassColor = 0x2f5363;
          awningColor = DISTRICTS.canale.awningPalette[Math.floor(rng() * DISTRICTS.canale.awningPalette.length)];
        } else if (districtId === 'ribera') {
          w = clamp(cellW * randRange(rng, 0.76, 0.88), 12, 23);
          d = clamp(cellD * randRange(rng, 0.74, 0.88), 12, 22);
          const nearBeach = lotCZ > 65;
          height = nearBeach ? randRange(rng, 12, 24) : randRange(rng, 15, 29);
          archetype = rng() < 0.78 ? 'coastal_hotel' : 'med_villa';
          roofType = archetype === 'med_villa' ? 'hip_terracotta' : 'flat_parapet';
          setbacks = height > 20 ? 1 : 0;
          hasPodium = true;
          hasSpire = false;
          hasHelipad = false;
          hasAwning = true;
          hasBalconies = true;
          wallColor = district.wallPalette[Math.floor(rng() * district.wallPalette.length)];
          accentColor = district.accentPalette[Math.floor(rng() * district.accentPalette.length)];
          roofColor = district.roofPalette[Math.floor(rng() * district.roofPalette.length)];
          glassColor = 0x3b91a1;
          awningColor = accentColor;
        } else if (districtId === 'canale') {
          w = clamp(cellW * randRange(rng, 0.76, 0.88), 10.5, 17.5);
          d = clamp(cellD * randRange(rng, 0.76, 0.88), 11, 19);
          height = randRange(rng, 11.0, 21.0);
          archetype = 'canal_loft';
          roofType = rng() < 0.62 ? 'hip_terracotta' : 'flat_parapet';
          setbacks = 0;
          hasPodium = true;
          hasSpire = false;
          hasHelipad = false;
          hasAwning = true;
          hasBalconies = true;
          wallColor = district.wallPalette[Math.floor(rng() * district.wallPalette.length)];
          accentColor = district.awningPalette[Math.floor(rng() * district.awningPalette.length)];
          roofColor = district.roofPalette[Math.floor(rng() * district.roofPalette.length)];
          glassColor = 0x3b6c7a;
          awningColor = accentColor;
        } else if (districtId === 'porto') {
          if (lotCZ > 35 && lotCX > 325) {
            portStacks.push({ x: lotCX, z: lotCZ, width: cellW * 0.84, depth: cellD * 0.84 });
            continue;
          }
          w = clamp(cellW * randRange(rng, 0.76, 0.88), 16, 34);
          d = clamp(cellD * randRange(rng, 0.74, 0.86), 15, 30);
          height = randRange(rng, 10.5, 17.5);
          archetype = rng() < 0.38 ? 'silo_complex' : 'warehouse';
          roofType = archetype === 'warehouse' ? 'sawtooth' : 'flat_parapet';
          setbacks = 0;
          hasPodium = false;
          hasSpire = false;
          hasHelipad = false;
          hasAwning = false;
          hasBalconies = false;
          wallColor = district.wallPalette[Math.floor(rng() * district.wallPalette.length)];
          accentColor = district.containerPalette[Math.floor(rng() * district.containerPalette.length)];
          roofColor = district.roofPalette[Math.floor(rng() * district.roofPalette.length)];
          glassColor = 0x45606b;
          awningColor = 0xc84434;
        } else {
          continue;
        }

        if (!isFootprintValid(lotCX, lotCZ, w, d, 0.9)) continue;

        addBuilding({
          district: districtId,
          archetype,
          x: lotCX,
          z: lotCZ,
          width: w,
          depth: d,
          height,
          wallColor,
          accentColor,
          roofColor,
          glassColor,
          hasAwning,
          awningColor,
          roofType,
          hasBalconies,
          hasPodium,
          setbacks,
          hasSpire,
          hasHelipad,
          hasWing,
          wingSide,
        });
      }
    }
  }

  // ---- Populate All City Blocks ----

  // 1. Solvana Alta & La Ribera blocks (West of Canal)
  // Exact inner margins respect Avenida del Sol boulevard width (corridorHW = 11.3m at Z=120)
  const westXSpans = [
    [-404, -366],
    [-344, -286],
    [-264, -206],
    [-184, -133],
  ];
  const westZSpans = [
    [31, 107],
    [-69, 9],
    [-169, -91],
    [-259, -191],
    [-316, -280],
  ];
  for (const [x0, x1] of westXSpans) {
    for (const [z0, z1] of westZSpans) {
      const distId = z0 >= 25 ? 'ribera' : 'solvana';
      populateBlock(x0, x1, z0, z1, distId);
    }
  }

  // 2. Canale Verde waterside market lofts hugging the east canal quay
  for (const [z0, z1] of [[31, 107], [-69, 9], [-169, -91]]) {
    populateBlock(-36, -12, z0, z1, 'canale');
  }

  // 3. Aurelia Core dense downtown & waterfront blocks
  const eastXSpans = [
    [-11, 24],
    [46, 102],
    [128, 184],
    [206, 229], // Waterfront frontage west of Puente del Sol approach (X=240)
  ];
  const eastZSpans = [
    [31, 107],
    [-69, 9],
    [-169, -91],
  ];
  for (const [x0, x1] of eastXSpans) {
    for (const [z0, z1] of eastZSpans) {
      populateBlock(x0, x1, z0, z1, 'aurelia');
    }
  }
  // Northern Aurelia blocks east of X=195 (north of bridge approach road, Z < 10)
  populateBlock(206, 268, -69, 9, 'aurelia');
  populateBlock(206, 268, -169, -91, 'aurelia');

  // Midtown northern transitional row + Jardines de Mirador parks
  populateBlock(-36, 24, -256, -192, 'aurelia');
  populateBlock(46, 98, -256, -192, 'jardines');
  populateBlock(132, 184, -256, -192, 'jardines');
  populateBlock(206, 265, -250, -192, 'jardines');

  // 4. Porto Ferro industrial blocks (Warehouses, Silos & Container Terminal)
  populateBlock(255, 304, -70, 10, 'porto');
  populateBlock(255, 304, 30, 110, 'porto');
  populateBlock(326, 384, -70, 10, 'porto');
  populateBlock(326, 384, 30, 110, 'porto');
  populateBlock(326, 384, 132, 194, 'porto');

  // Rich container yards across the entire Porto Ferro terminal (including South-West apron!)
  portStacks.push(
    { x: 355, z: 68, width: 48, depth: 58 },
    { x: 355, z: 162, width: 48, depth: 48 },
    { x: 355, z: -26, width: 44, depth: 44 },
    { x: 356, z: 218, width: 44, depth: 18 },
    { x: 408, z: 165, width: 16, depth: 44 }
  );

  // Additional industrial port control warehouse & fuel tanks on SW Porto Ferro pier!
  if (isFootprintValid(330, 165, 22, 28, 1.0)) {
    addBuilding({
      district: 'porto',
      archetype: 'warehouse',
      x: 330,
      z: 165,
      width: 22,
      depth: 28,
      height: 13.5,
      wallColor: 0x9e8f81,
      accentColor: 0xc84434,
      roofColor: 0x6e6864,
      glassColor: 0x45606b,
      roofType: 'sawtooth',
    });
  }

  // Colliders for Stage 1 street walking & Stage 3–4 gameplay
  const colliders = buildings.map((b) => ({ id: b.id, ...b.collider }));
  const tightLandmarkHalf = {
    helios_observatory: 11.2, // Fits cleanly inside the 18m roundabout loop
    rueda_del_mar: 6.2,       // Ferris wheel A-frame base so pier head stays walkable
    porto_ferro_berth: 5.5,   // Crane rail edge so concrete quay stays walkable
  };
  for (const lm of LANDMARKS) {
    if (lm.id === 'puente_del_sol' || lm.id === 'plaza_del_sol') continue;
    const baseY = getTerrainHeight(lm.x, lm.z);
    const half = tightLandmarkHalf[lm.id] || lm.radius * 0.55;
    colliders.push({
      id: lm.id,
      minX: lm.x - half,
      maxX: lm.x + half,
      minY: baseY - 2,
      maxY: baseY + lm.height,
      minZ: lm.z - half,
      maxZ: lm.z + half,
    });
  }

  const cityData = {
    meta: CITY_META,
    districts: DISTRICTS,
    landmarks: LANDMARKS,
    viewpoints: VIEWPOINTS,
    tourKeyframes: TOUR_KEYFRAMES,
    roadGraph,
    buildings,
    plazas,
    portStacks,
    colliders,
    getDistrictAt,
    getTerrainHeight,
    getSurfaceAt: (x, z) => roadGraph.getRoadAwareSurface(x, z),
  };

  if (typeof window !== 'undefined') {
    window.SOLMARA_CITY = cityData;
  }

  return cityData;
}
