/**
 * Solmara Street Network & Directed Road Graph.
 * Built to be directly consumed by:
 *   - Stage 1: Road/bridge/sidewalk mesh generation & lot clearance
 *   - Stage 2: Autonomous lane-following traffic, traffic signals & crosswalk pedestrians
 *   - Stage 3–4: Minimap rendering, GPS navigation/pathfinding, player spawning
 */

import { CANAL, getDistrictAt, lerp } from './config.js';
import { getTerrainHeight, getBridgeDeckY } from './terrain.js';

/** Road class templates */
export const ROAD_CLASSES = {
  boulevard: {
    lanesForward: 2,
    lanesBackward: 2,
    laneWidth: 3.4,
    medianWidth: 2.2,
    sidewalkWidth: 3.4,
    speedLimit: 55,
    surface: 'asphalt',
  },
  avenue: {
    lanesForward: 2,
    lanesBackward: 2,
    laneWidth: 3.2,
    medianWidth: 0.0,
    sidewalkWidth: 3.0,
    speedLimit: 50,
    surface: 'asphalt',
  },
  street: {
    lanesForward: 1,
    lanesBackward: 1,
    laneWidth: 3.4,
    medianWidth: 0.0,
    sidewalkWidth: 2.6,
    speedLimit: 40,
    surface: 'asphalt',
  },
  cobble: {
    lanesForward: 1,
    lanesBackward: 1,
    laneWidth: 3.2,
    medianWidth: 0.0,
    sidewalkWidth: 2.4,
    speedLimit: 30,
    surface: 'cobble',
  },
  bridge: {
    lanesForward: 2,
    lanesBackward: 2,
    laneWidth: 3.3,
    medianWidth: 1.6,
    sidewalkWidth: 2.4,
    speedLimit: 65,
    surface: 'asphalt',
  },
  scenic: {
    lanesForward: 1,
    lanesBackward: 1,
    laneWidth: 3.3,
    medianWidth: 0.0,
    sidewalkWidth: 2.2,
    speedLimit: 40,
    surface: 'asphalt',
  },
  industrial: {
    lanesForward: 1,
    lanesBackward: 1,
    laneWidth: 4.0,
    medianWidth: 0.0,
    sidewalkWidth: 2.0,
    speedLimit: 40,
    surface: 'asphalt',
  },
};

export function getRoadHalfWidth(roadClass) {
  const cfg = ROAD_CLASSES[roadClass] || ROAD_CLASSES.street;
  return ((cfg.lanesForward + cfg.lanesBackward) * cfg.laneWidth + cfg.medianWidth) * 0.5;
}

export function getCorridorHalfWidth(roadClass) {
  const cfg = ROAD_CLASSES[roadClass] || ROAD_CLASSES.street;
  return getRoadHalfWidth(roadClass) + cfg.sidewalkWidth;
}

/**
 * Sample road elevation at (x, z), accounting for canal arch bridges and Puente del Sol.
 */
export function sampleRoadElevation(x, z, edgeMeta = null) {
  if (edgeMeta && edgeMeta.isHarborBridge) {
    return getBridgeDeckY(z);
  }
  const baseH = getTerrainHeight(x, z);
  // Canal crossing arch boost over X in [-102, -66]
  if (
    edgeMeta &&
    edgeMeta.isCanalBridge &&
    x >= CANAL.minX - 6 &&
    x <= CANAL.maxX + 6
  ) {
    const t = (x - (CANAL.minX - 6)) / (CANAL.maxX - CANAL.minX + 12);
    const arch = Math.sin(Math.max(0, Math.min(1, t)) * Math.PI);
    return 2.6 + 1.85 * Math.pow(arch, 1.15);
  }
  // Ensure roads on land stay at least at quay height
  return Math.max(baseH, 2.6);
}

/**
 * Build the complete Solmara Road Graph (nodes, edges, directed traffic lanes,
 * pedestrian sidewalk links, and spatial lookup methods).
 */
export function buildRoadGraph() {
  const nodesMap = new Map();
  const nodes = [];
  const edges = [];

  function addNode(id, x, z, opts = {}) {
    const explicitY = opts.y !== undefined ? opts.y : Math.max(getTerrainHeight(x, z), 2.6);
    const district = getDistrictAt(x, z).id;
    const node = {
      id,
      x,
      y: explicitY,
      z,
      type: opts.type || 'intersection',
      hasTrafficLight: Boolean(opts.hasTrafficLight),
      isRoundabout: Boolean(opts.isRoundabout),
      roundaboutRadius: opts.roundaboutRadius || 0,
      district,
      connectedEdges: [],
    };
    nodesMap.set(id, node);
    nodes.push(node);
    return node;
  }

  // ---- 1. Define Nodes by District ----

  // SOLVANA ALTA & LA RIBERA (West of Canal)
  // Subtle organic hillside bends in upper Solvana so it reads historic, not gridded
  const westCols = {
    w3: { z120: -355, z20: -355, zm80: -362, zm180: -350, zm270: -335 },
    w2: { z120: -275, z20: -275, zm80: -268, zm180: -275, zm270: -262 },
    w1: { z120: -195, z20: -195, zm80: -200, zm180: -192, zm270: -188 },
    wc: { z120: -122, z20: -122, zm80: -122, zm180: -122, zm270: -128 },
  };
  const zRows = [
    { key: 'z120', z: 120 },
    { key: 'z20', z: 20 },
    { key: 'zm80', z: -80 },
    { key: 'zm180', z: -180 },
    { key: 'zm270', z: -270 },
  ];

  for (const colKey of Object.keys(westCols)) {
    for (const row of zRows) {
      const x = westCols[colKey][row.key];
      const z = row.z;
      const isMain = row.key === 'z120' || row.key === 'z20';
      addNode(`${colKey}_${row.key}`, x, z, {
        hasTrafficLight: isMain && (colKey === 'wc' || colKey === 'w2'),
      });
    }
  }

  // AURELIA CORE (East of Canal)
  const eastCols = {
    ec: -46,
    e1: 35,
    e2: 115,
    e3: 195,
    eb: 240, // Bridge Approach column (Z=120..20)
  };
  for (const colKey of ['ec', 'e1', 'e2', 'e3']) {
    for (const row of zRows) {
      if (row.key === 'zm270' && colKey === 'e2') continue; // Museo Solmara terrace sits near (115, -280)
      const x = eastCols[colKey];
      const z = row.z;
      const isPlaza = colKey === 'e2' && row.key === 'z20';
      addNode(`${colKey}_${row.key}`, x, z, {
        hasTrafficLight: !isPlaza && (row.key === 'z120' || row.key === 'z20' || row.key === 'zm80'),
        isRoundabout: isPlaza,
        roundaboutRadius: isPlaza ? 22 : 0,
        type: isPlaza ? 'roundabout' : 'intersection',
      });
    }
  }

  // Bridge junction on Waterfront Boulevard
  addNode('eb_z120', 240, 120, { hasTrafficLight: true });
  addNode('eb_z20', 240, 20, { hasTrafficLight: true });

  // PORTO FERRO (Industrial East)
  addNode('p1_z205', 315, 205);
  addNode('p1_z120', 315, 120, { hasTrafficLight: true });
  addNode('p1_z20', 315, 20);
  addNode('p1_zm80', 315, -80);

  addNode('p2_z205', 395, 205);
  addNode('p2_z120', 395, 120);
  addNode('p2_z20', 395, 20);
  addNode('p2_zm80', 395, -80);

  // JARDINES DE MIRADOR (Northern Park Crescent around Canal Basin & Museo Solmara)
  addNode('pk_nw', -84, -300, { type: 'curve' });
  addNode('pk_n1', 35, -318, { type: 'curve' });
  addNode('pk_museo', 115, -242, { type: 'roundabout', isRoundabout: true, roundaboutRadius: 15 });
  addNode('pk_n2', 195, -310, { type: 'curve' });

  // CABO HELIOS (Scenic Observatory Cliff Drive)
  addNode('hl_west', 265, -255, { type: 'curve' });
  addNode('hl_top', 345, -245, { type: 'roundabout', isRoundabout: true, roundaboutRadius: 18 });
  addNode('hl_south', 358, -155, { type: 'curve' });

  // PUENTE DEL SOL & PUNTA FARO (Harbor Suspension Bridge + Lighthouse Spit)
  addNode('br_north', 240, 152, { y: getBridgeDeckY(152), type: 'bridge' });
  addNode('br_mid', 240, 252, { y: getBridgeDeckY(252), type: 'bridge' });
  addNode('br_south', 240, 355, { y: getBridgeDeckY(355), type: 'bridge' });
  addNode('pf_east', 240, 382, { y: 4.6, type: 'intersection' });
  addNode('pf_mid', 165, 386, { y: 4.6, type: 'curve' });
  addNode('pf_faro', 110, 385, { y: 5.0, type: 'roundabout', isRoundabout: true, roundaboutRadius: 13 });
  addNode('pf_spit', 288, 376, { y: 4.6, type: 'endpoint' });

  // ---- 2. Helper to Create Edges with Interpolated Waypoints ----
  let edgeSeq = 1;
  function addEdge(fromId, toId, roadClass, opts = {}) {
    const nA = nodesMap.get(fromId);
    const nB = nodesMap.get(toId);
    if (!nA || !nB) {
      throw new Error(`Missing road node: ${fromId} -> ${toId}`);
    }
    const cfg = ROAD_CLASSES[roadClass] || ROAD_CLASSES.street;
    const isCanalBridge = Boolean(opts.isCanalBridge);
    const isHarborBridge = Boolean(opts.isHarborBridge);

    const dx = nB.x - nA.x;
    const dz = nB.z - nA.z;
    const horizLen = Math.hypot(dx, dz);
    const subdivisions = Math.max(4, Math.ceil(horizLen / 10));

    // Optional lateral curve offset (quadratic Bezier midpoint shift)
    const ctrlX = opts.ctrlX !== undefined ? opts.ctrlX : (nA.x + nB.x) * 0.5;
    const ctrlZ = opts.ctrlZ !== undefined ? opts.ctrlZ : (nA.z + nB.z) * 0.5;

    const points = [];
    for (let i = 0; i <= subdivisions; i++) {
      const t = i / subdivisions;
      const omt = 1 - t;
      const px = omt * omt * nA.x + 2 * omt * t * ctrlX + t * t * nB.x;
      const pz = omt * omt * nA.z + 2 * omt * t * ctrlZ + t * t * nB.z;
      let py;
      if (isHarborBridge) {
        py = getBridgeDeckY(pz);
      } else if (isCanalBridge) {
        py = sampleRoadElevation(px, pz, { isCanalBridge: true });
      } else {
        // Blend smoothly between endpoint heights & terrain so roads hug hills without kinks
        const linearY = lerp(nA.y, nB.y, t);
        const terrY = Math.max(getTerrainHeight(px, pz), 2.6);
        const endBlend = Math.sin(t * Math.PI);
        py = lerp(linearY, terrY, endBlend * 0.65);
      }
      points.push({ x: px, y: py, z: pz });
    }

    // Compute exact arc length
    let length = 0;
    for (let i = 1; i < points.length; i++) {
      length += Math.hypot(
        points[i].x - points[i - 1].x,
        points[i].y - points[i - 1].y,
        points[i].z - points[i - 1].z
      );
    }

    const edge = {
      id: `road_${edgeSeq++}`,
      name: opts.name || '',
      from: fromId,
      to: toId,
      roadClass,
      surface: cfg.surface,
      lanesForward: cfg.lanesForward,
      lanesBackward: cfg.lanesBackward,
      laneWidth: cfg.laneWidth,
      medianWidth: cfg.medianWidth,
      sidewalkWidth: cfg.sidewalkWidth,
      halfWidth: getRoadHalfWidth(roadClass),
      corridorHalfWidth: getCorridorHalfWidth(roadClass),
      speedLimit: cfg.speedLimit,
      isCanalBridge,
      isHarborBridge,
      points,
      length,
      lanes: [], // Populated below for Stage 2 traffic
    };

    // Derive exact directed lane polylines (right-hand traffic)
    const addLane = (dir, laneIdx) => {
      const sideSign = dir === 1 ? 1 : -1;
      const offset = sideSign * (cfg.medianWidth * 0.5 + (laneIdx + 0.5) * cfg.laneWidth);
      const lanePts = [];
      const src = dir === 1 ? points : [...points].reverse();
      for (let i = 0; i < src.length; i++) {
        const pPrev = src[Math.max(0, i - 1)];
        const pNext = src[Math.min(src.length - 1, i + 1)];
        const tx = pNext.x - pPrev.x;
        const tz = pNext.z - pPrev.z;
        const tl = Math.hypot(tx, tz) || 1;
        // Right-hand perpendicular in XZ plane: ( -tz/tl, tx/tl ) when facing +dir?
        // Wait: in Three.js (+X east, +Z south, +Y up), forward=(tx, 0, tz), up=(0,1,0),
        // right = forward × up = (-tz, 0, tx)!
        const rx = -tz / tl;
        const rz = tx / tl;
        lanePts.push({
          x: src[i].x + rx * Math.abs(offset),
          y: src[i].y,
          z: src[i].z + rz * Math.abs(offset),
        });
      }
      edge.lanes.push({
        id: `${edge.id}_${dir > 0 ? 'fwd' : 'bwd'}_${laneIdx}`,
        direction: dir > 0 ? 'forward' : 'backward',
        fromNode: dir > 0 ? fromId : toId,
        toNode: dir > 0 ? toId : fromId,
        speedLimit: cfg.speedLimit,
        points: lanePts,
      });
    };
    for (let i = 0; i < cfg.lanesForward; i++) addLane(1, i);
    for (let i = 0; i < cfg.lanesBackward; i++) addLane(-1, i);

    edges.push(edge);
    nA.connectedEdges.push(edge.id);
    nB.connectedEdges.push(edge.id);
    return edge;
  }

  // ---- 3. Wire All Roads ----

  // East-West Waterfront Boulevard (Avenida del Sol, Z=120)
  addEdge('w3_z120', 'w2_z120', 'boulevard', { name: 'Avenida del Sol' });
  addEdge('w2_z120', 'w1_z120', 'boulevard', { name: 'Avenida del Sol' });
  addEdge('w1_z120', 'wc_z120', 'boulevard', { name: 'Avenida del Sol' });
  addEdge('wc_z120', 'ec_z120', 'avenue', { name: 'Puente Ribera', isCanalBridge: true });
  addEdge('ec_z120', 'e1_z120', 'boulevard', { name: 'Avenida del Sol' });
  addEdge('e1_z120', 'e2_z120', 'boulevard', { name: 'Avenida del Sol' });
  addEdge('e2_z120', 'e3_z120', 'boulevard', { name: 'Avenida del Sol' });
  addEdge('e3_z120', 'eb_z120', 'boulevard', { name: 'Avenida del Sol' });
  addEdge('eb_z120', 'p1_z120', 'avenue', { name: 'Via Porto Ferro' });
  addEdge('p1_z120', 'p2_z120', 'industrial', { name: 'Muelle Central' });

  // East-West Central Spine (Avenida Aurelia, Z=20)
  addEdge('w3_z20', 'w2_z20', 'avenue', { name: 'Avenida La Ribera' });
  addEdge('w2_z20', 'w1_z20', 'avenue', { name: 'Avenida La Ribera' });
  addEdge('w1_z20', 'wc_z20', 'avenue', { name: 'Avenida La Ribera' });
  addEdge('wc_z20', 'ec_z20', 'avenue', { name: 'Puente Central', isCanalBridge: true });
  addEdge('ec_z20', 'e1_z20', 'avenue', { name: 'Avenida Aurelia' });
  addEdge('e1_z20', 'e2_z20', 'avenue', { name: 'Avenida Aurelia' });
  addEdge('e2_z20', 'e3_z20', 'avenue', { name: 'Avenida Aurelia' });
  addEdge('e3_z20', 'eb_z20', 'avenue', { name: 'Avenida Aurelia' });
  addEdge('eb_z20', 'p1_z20', 'industrial', { name: 'Calle Carga' });
  addEdge('p1_z20', 'p2_z20', 'industrial', { name: 'Calle Carga' });

  // East-West Mid-North (Calle Solvana / Calle Mirador, Z=-80)
  addEdge('w3_zm80', 'w2_zm80', 'cobble', { name: 'Calle Solvana' });
  addEdge('w2_zm80', 'w1_zm80', 'cobble', { name: 'Calle Solvana' });
  addEdge('w1_zm80', 'wc_zm80', 'cobble', { name: 'Calle Solvana' });
  addEdge('wc_zm80', 'ec_zm80', 'street', { name: 'Puente del Mercado', isCanalBridge: true });
  addEdge('ec_zm80', 'e1_zm80', 'avenue', { name: 'Calle Mirador' });
  addEdge('e1_zm80', 'e2_zm80', 'avenue', { name: 'Calle Mirador' });
  addEdge('e2_zm80', 'e3_zm80', 'avenue', { name: 'Calle Mirador' });
  addEdge('e3_zm80', 'p1_zm80', 'avenue', { name: 'Calle Mirador' });
  addEdge('p1_zm80', 'p2_zm80', 'industrial', { name: 'Via Industrial Norte' });

  // East-West Upper Boulevard (Paseo Alto, Z=-180)
  addEdge('w3_zm180', 'w2_zm180', 'cobble', { name: 'Via Campana Alta' });
  addEdge('w2_zm180', 'w1_zm180', 'cobble', { name: 'Via Campana Alta' });
  addEdge('w1_zm180', 'wc_zm180', 'cobble', { name: 'Via Campana Alta' });
  addEdge('wc_zm180', 'ec_zm180', 'street', { name: 'Puente Norte', isCanalBridge: true });
  addEdge('ec_zm180', 'e1_zm180', 'avenue', { name: 'Paseo de los Jardines' });
  addEdge('e1_zm180', 'e2_zm180', 'avenue', { name: 'Paseo de los Jardines' });
  addEdge('e2_zm180', 'e3_zm180', 'avenue', { name: 'Paseo de los Jardines' });

  // Northern Rim & Park Crescent (Z=-270..-320)
  addEdge('w3_zm270', 'w2_zm270', 'cobble', { name: 'Camino del Mirador' });
  addEdge('w2_zm270', 'w1_zm270', 'cobble', { name: 'Camino del Mirador' });
  addEdge('w1_zm270', 'wc_zm270', 'cobble', { name: 'Camino del Mirador' });
  addEdge('wc_zm270', 'pk_nw', 'scenic', { name: 'Paseo del Lago', ctrlX: -118, ctrlZ: -296 });
  addEdge('pk_nw', 'pk_n1', 'scenic', { name: 'Paseo del Parque', ctrlX: -24, ctrlZ: -326 });
  addEdge('pk_n1', 'pk_n2', 'scenic', { name: 'Paseo del Museo', ctrlX: 115, ctrlZ: -338 });
  addEdge('pk_n2', 'e3_zm270', 'scenic', { name: 'Paseo del Parque' });
  addEdge('ec_zm270', 'e1_zm270', 'scenic', { name: 'Calle Botánica' });
  addEdge('e1_zm270', 'pk_museo', 'scenic', { name: 'Acceso Museo' });
  addEdge('pk_museo', 'e3_zm270', 'scenic', { name: 'Acceso Museo' });

  // North-South Streets — Solvana Alta & La Ribera
  const westColNames = {
    w3: 'Paseo Acantilado',
    w2: 'Via Campana',
    w1: 'Calle Terracota',
    wc: 'Ribera Oeste',
  };
  for (const colKey of Object.keys(westCols)) {
    const rClassUpper = colKey === 'wc' ? 'street' : 'cobble';
    addEdge(`${colKey}_z120`, `${colKey}_z20`, 'street', { name: westColNames[colKey] });
    addEdge(`${colKey}_z20`, `${colKey}_zm80`, rClassUpper, { name: westColNames[colKey] });
    addEdge(`${colKey}_zm80`, `${colKey}_zm180`, rClassUpper, { name: westColNames[colKey] });
    addEdge(`${colKey}_zm180`, `${colKey}_zm270`, rClassUpper, { name: westColNames[colKey] });
  }

  // North-South Streets — Aurelia Core
  const eastColNames = {
    ec: 'Ribera Este',
    e1: 'Calle Marina',
    e2: 'Avenida del Centro',
    e3: 'Avenida Torre',
  };
  for (const colKey of ['ec', 'e1', 'e2', 'e3']) {
    const cls = colKey === 'e2' ? 'boulevard' : 'avenue';
    addEdge(`${colKey}_z120`, `${colKey}_z20`, cls, { name: eastColNames[colKey] });
    addEdge(`${colKey}_z20`, `${colKey}_zm80`, cls, { name: eastColNames[colKey] });
    addEdge(`${colKey}_zm80`, `${colKey}_zm180`, cls, { name: eastColNames[colKey] });
    if (colKey === 'e2') {
      addEdge('e2_zm180', 'pk_museo', 'avenue', { name: 'Avenida del Museo' });
    } else {
      addEdge(`${colKey}_zm180`, `${colKey}_zm270`, 'street', { name: eastColNames[colKey] });
    }
  }
  addEdge('ec_zm270', 'pk_nw', 'scenic', { name: 'Paseo del Lago', ctrlX: -52, ctrlZ: -294 });
  addEdge('e1_zm270', 'pk_n1', 'scenic', { name: 'Calle Botánica' });

  // Bridge Approach Connector
  addEdge('eb_z120', 'eb_z20', 'avenue', { name: 'Acceso Puente del Sol' });

  // Porto Ferro Industrial Grid
  addEdge('p1_z205', 'p1_z120', 'industrial', { name: 'Avenida Contenedores' });
  addEdge('p1_z120', 'p1_z20', 'industrial', { name: 'Avenida Contenedores' });
  addEdge('p1_z20', 'p1_zm80', 'industrial', { name: 'Avenida Contenedores' });
  addEdge('p2_z205', 'p2_z120', 'industrial', { name: 'Muelle de Grúas' });
  addEdge('p2_z120', 'p2_z20', 'industrial', { name: 'Muelle de Grúas' });
  addEdge('p2_z20', 'p2_zm80', 'industrial', { name: 'Muelle de Grúas' });
  addEdge('p1_z205', 'p2_z205', 'industrial', { name: 'Muelle Sur' });

  // Cabo Helios Scenic Cliffside Loop
  addEdge('e3_zm270', 'hl_west', 'scenic', { name: 'Subida Helios', ctrlX: 232, ctrlZ: -272 });
  addEdge('hl_west', 'hl_top', 'scenic', { name: 'Paseo del Observatorio', ctrlX: 302, ctrlZ: -268 });
  addEdge('hl_top', 'hl_south', 'scenic', { name: 'Bajada Cabo Helios', ctrlX: 378, ctrlZ: -206 });
  addEdge('hl_south', 'p1_zm80', 'scenic', { name: 'Bajada Cabo Helios', ctrlX: 338, ctrlZ: -115 });

  // Puente del Sol (Grand Harbor Suspension Bridge) & Punta Faro Spit Road
  addEdge('eb_z120', 'br_north', 'bridge', { name: 'Puente del Sol', isHarborBridge: true });
  addEdge('br_north', 'br_mid', 'bridge', { name: 'Puente del Sol', isHarborBridge: true });
  addEdge('br_mid', 'br_south', 'bridge', { name: 'Puente del Sol', isHarborBridge: true });
  addEdge('br_south', 'pf_east', 'bridge', { name: 'Puente del Sol', isHarborBridge: true });
  addEdge('pf_east', 'pf_mid', 'scenic', { name: 'Camino del Faro' });
  addEdge('pf_mid', 'pf_faro', 'scenic', { name: 'Camino del Faro' });
  addEdge('pf_east', 'pf_spit', 'scenic', { name: 'Mirador del Rompeolas' });

  // ---- 4. Spatial Query Helpers (Used by Terrain, Lot Placement & Stage 2–4) ----

  /** Distance squared from point (x, z) to segment AB, returning { distSq, t, px, py, pz } */
  function projectToSegment(x, z, a, b) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lenSq = dx * dx + dz * dz;
    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / lenSq)) : 0;
    const px = a.x + dx * t;
    const py = a.y + (b.y - a.y) * t;
    const pz = a.z + dz * t;
    const ex = x - px;
    const ez = z - pz;
    return { distSq: ex * ex + ez * ez, t, px, py, pz };
  }

  // Precompute 2D bounding boxes per edge for fast spatial pruning
  for (const edge of edges) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of edge.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const pad = edge.corridorHalfWidth + 6;
    edge.bbox = { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad };
  }

  /** Find nearest point on the road network (excluding elevated bridges if requested) */
  function findNearestRoad(x, z, { includeBridges = true } = {}) {
    let bestDistSq = Infinity;
    let bestEdge = null;
    let bestProj = null;

    for (let eIdx = 0; eIdx < edges.length; eIdx++) {
      const edge = edges[eIdx];
      if (!includeBridges && (edge.isHarborBridge || edge.isCanalBridge)) continue;
      const bb = edge.bbox;
      if (x < bb.minX || x > bb.maxX || z < bb.minZ || z > bb.maxZ) continue;
      const pts = edge.points;
      for (let i = 0; i < pts.length - 1; i++) {
        const proj = projectToSegment(x, z, pts[i], pts[i + 1]);
        if (proj.distSq < bestDistSq) {
          bestDistSq = proj.distSq;
          bestEdge = edge;
          bestProj = proj;
        }
      }
    }

    if (!bestEdge) return null;
    return {
      edge: bestEdge,
      dist: Math.sqrt(bestDistSq),
      point: { x: bestProj.px, y: bestProj.py, z: bestProj.pz },
    };
  }

  /**
   * Check whether a world rectangle/footprint overlaps any road corridor or roundabout.
   */
  function overlapsRoad(x, z, radius = 0) {
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.isRoundabout) {
        const d = Math.hypot(x - n.x, z - n.z);
        if (d < n.roundaboutRadius + 6.5 + radius) return true;
      }
    }
    for (let eIdx = 0; eIdx < edges.length; eIdx++) {
      const edge = edges[eIdx];
      const bb = edge.bbox;
      if (
        x + radius < bb.minX ||
        x - radius > bb.maxX ||
        z + radius < bb.minZ ||
        z - radius > bb.maxZ
      ) {
        continue;
      }
      const limit = edge.corridorHalfWidth + radius;
      const limitSq = limit * limit;
      const pts = edge.points;
      for (let i = 0; i < pts.length - 1; i++) {
        const proj = projectToSegment(x, z, pts[i], pts[i + 1]);
        if (proj.distSq < limitSq) return true;
      }
    }
    return false;
  }

  /**
   * Exact road-aware surface elevation for terrain sculpting, props, and street-level camera!
   * Returns { y, onRoad, onSidewalk, onBridge, roadEdge }.
   */
  function getRoadAwareSurface(x, z) {
    // Check bridge span first if near X=240, Z in [120, 385]
    if (Math.abs(x - 240) < 12 && z >= 118 && z <= 387) {
      const deckY = getBridgeDeckY(z);
      const onRoad = Math.abs(x - 240) <= getRoadHalfWidth('bridge');
      return {
        y: onRoad ? deckY : deckY + 0.18,
        onRoad,
        onSidewalk: !onRoad,
        onBridge: true,
      };
    }

    const hit = findNearestRoad(x, z, { includeBridges: true });
    if (hit && hit.dist <= hit.edge.corridorHalfWidth) {
      const onRoad = hit.dist <= hit.edge.halfWidth;
      return {
        y: onRoad ? hit.point.y : hit.point.y + 0.18,
        onRoad,
        onSidewalk: !onRoad,
        onBridge: hit.edge.isCanalBridge || hit.edge.isHarborBridge,
        roadEdge: hit.edge,
      };
    }

    return {
      y: getTerrainHeight(x, z),
      onRoad: false,
      onSidewalk: false,
      onBridge: false,
      roadEdge: null,
    };
  }

  return {
    nodes,
    nodesMap,
    edges,
    findNearestRoad,
    overlapsRoad,
    getRoadAwareSurface,
  };
}
