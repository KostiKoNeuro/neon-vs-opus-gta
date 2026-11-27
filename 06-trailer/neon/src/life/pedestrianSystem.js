/**
 * Solmara Articulated Pedestrian & District Street-Life System.
 *
 * Features:
 *   - True 7-part articulated human figures (Head, Hair/Hat, Torso, Left/Right Legs pivoted
 *     at hips, Left/Right Arms pivoted at shoulders) rendered in only 7 GPU draw calls!
 *   - Stride-matched procedural walk/jog cycles (zero foot skating/sliding!), idle weight shift,
 *     crosswalk waiting look-around, seated café diners, beachgoers & conversing plaza pairs.
 *   - Dedicated Sidewalk & Zebra Crosswalk Graph built directly from `roadGraph` + coastal
 *     promenade loops (Canale Verde quays, Muelle del Sol pier, Waterfront esplanade, Plaza del Sol,
 *     Solvana Piazza, Jardines de Mirador).
 *   - Legal crosswalk obedience via `TrafficSignalSystem` + vehicle look-before-crossing safety
 *     + building AABB collision rejection + soft pedestrian personal-space weaving.
 *   - District-specific wardrobes (Aurelia business attire, La Ribera resortwear/joggers,
 *     Canale Verde marketgoers, Porto Ferro safety vests & hardhats, Solvana locals).
 *   - Stage-3-ready public `pedestrians` array with `spatialGrid`, `queryNearby()`, and `fleeFrom()`.
 */

import * as THREE from 'three';
import { createRNG, randRange, pick, clamp } from '../city/config.js';
import { cloneSkinnedCharacter } from '../assets/assetLoader.js';
import { CharacterRigAnimator } from '../game/characterRig.js';

const _dummy = new THREE.Object3D();
const _col = new THREE.Color();
const _qRoot = new THREE.Quaternion();
const _qPart = new THREE.Quaternion();
const _vOff = new THREE.Vector3();
const _eTmp = new THREE.Euler(0, 0, 0, 'YXZ');

function computeCumLen(pts) {
  const cum = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].z - pts[i - 1].z);
    cum.push(total);
  }
  return { cum, total };
}

function samplePolyline(pts, cum, d) {
  const last = pts.length - 1;
  const dc = clamp(d, 0, cum[last]);
  let idx = 0;
  while (idx < last - 1 && cum[idx + 1] < dc) idx++;
  const seg = Math.max(1e-5, cum[idx + 1] - cum[idx]);
  const t = clamp((dc - cum[idx]) / seg, 0, 1);
  const a = pts[idx], b = pts[idx + 1];
  const dx = b.x - a.x, dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  return {
    x: a.x + dx * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + dz * t,
    tx: dx / len,
    tz: dz / len,
  };
}

function mergeSimple(parts) {
  const positions = [], normals = [], indices = [];
  let off = 0;
  for (const g of parts) {
    const p = g.attributes.position, n = g.attributes.normal, idx = g.index;
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n.getX(i), n.getY(i), n.getZ(i));
    }
    if (idx) {
      for (let i = 0; i < idx.count; i++) indices.push(idx.getX(i) + off);
    } else {
      for (let i = 0; i < p.count; i++) indices.push(i + off);
    }
    off += p.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  out.setIndex(indices);
  return out;
}

/** Build smooth stylized modern-game human part geometries (total height ~1.72m, low-poly GPU friendly!) */
function createHumanPartGeos() {
  // Head centered at (0,0,0), mounted at y = 1.56
  const headGeo = new THREE.SphereGeometry(0.138, 7, 6);
  headGeo.scale(0.92, 1.08, 0.98);

  // Hair / cap / helmet mounted atop head
  const hairGeo = new THREE.SphereGeometry(0.148, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.60);
  hairGeo.translate(0, 0.025, -0.015);

  // Tapered sculpted torso + rounded shoulders + continuous pelvis/hip skirt (zero waist gap!)
  const chest = new THREE.CylinderGeometry(0.17, 0.145, 0.44, 7);
  chest.scale(1.18, 1.0, 0.68);
  chest.translate(0, 0.06, 0);
  const pelvis = new THREE.CylinderGeometry(0.148, 0.158, 0.22, 7);
  pelvis.scale(1.16, 1.0, 0.70);
  pelvis.translate(0, -0.22, 0);
  const shoulderCap = new THREE.SphereGeometry(0.15, 7, 5);
  shoulderCap.scale(1.38, 0.46, 0.74);
  shoulderCap.translate(0, 0.27, 0);
  const neck = new THREE.CylinderGeometry(0.055, 0.068, 0.14, 6);
  neck.translate(0, 0.34, 0);
  const torsoGeo = mergeSimple([chest, pelvis, shoulderCap, neck]);

  // Smooth tapered capsule leg pivoted at HIP (0, 0, 0) extending DOWN to -0.82m
  const hipBall = new THREE.SphereGeometry(0.082, 6, 5);
  const legCyl = new THREE.CylinderGeometry(0.080, 0.056, 0.74, 6);
  legCyl.translate(0, -0.37, 0);
  const shoe = new THREE.BoxGeometry(0.12, 0.095, 0.22);
  shoe.translate(0, -0.77, 0.045);
  const legGeo = mergeSimple([hipBall, legCyl, shoe]);

  // Smooth tapered capsule arm pivoted at SHOULDER (0, 0, 0) extending DOWN to -0.56m
  const shBall = new THREE.SphereGeometry(0.064, 6, 5);
  const armCyl = new THREE.CylinderGeometry(0.058, 0.044, 0.50, 6);
  armCyl.translate(0, -0.25, 0);
  const hand = new THREE.SphereGeometry(0.046, 5, 4);
  hand.translate(0, -0.52, 0);
  const armGeo = mergeSimple([shBall, armCyl, hand]);

  return { headGeo, hairGeo, torsoGeo, legGeo, armGeo };
}

export class PedestrianSystem {
  constructor(cityData, materials, trafficSignals, propsData, assets = null) {
    this.cityData = cityData;
    this.materials = materials;
    this.signals = trafficSignals;
    this.propsData = propsData || {};
    this.assets = assets;
    this.group = new THREE.Group();
    this.group.name = 'Pedestrians';

    this.rng = createRNG(20260303);
    this.walkNodes = [];
    this.walkEdges = [];
    this.pedestrians = []; // Public Stage-3-ready array of all citizens!
    this.spatialGrid = new Map();
    this.cellSize = 8;
    this.elapsed = 0;

    // Pool of real skeletally-animated CC0 SkinnedMesh citizens dynamically assigned to closest pedestrians around camera!
    this.skinnedPool = [];
    this.cameraFocusPos = new THREE.Vector3(55, 2.8, 28);

    this._buildSidewalkGraph();
    this._spawnCitizens();
    this._buildInstancedMeshes();
    this._buildSkinnedPool();
    this._syncInstances();
  }

  _buildSkinnedPool() {
    const models = this.assets?.models;
    if (!models) return;

    const archetypeKeys = [
      'char_man_casual',
      'char_man_casual2',
      'char_man_beach',
      'char_man_worker',
      'char_woman_casual',
      'char_woman_formal',
      'char_woman_suit',
    ].filter((k) => Boolean(models[k]));

    if (archetypeKeys.length === 0) return;

    // Assign each pedestrian a district-appropriate CC0 character archetype!
    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];
      if (p.district === 'porto' && models.char_man_worker && i % 3 !== 0) {
        p.charKey = 'char_man_worker';
      } else if (p.district === 'ribera' && i % 3 === 0 && models.char_man_beach) {
        p.charKey = 'char_man_beach';
      } else if (p.district === 'aurelia' && i % 3 === 0 && models.char_woman_suit) {
        p.charKey = 'char_woman_suit';
      } else {
        p.charKey = archetypeKeys[i % archetypeKeys.length];
      }
      p._skinnedSlot = null;
    }

    // Create 24 real animated SkinnedMesh citizen slots (4 per primary archetype) — blazing fast & every nearby ped is a real 3D animated human!
    const poolSpec = [
      'char_man_casual', 'char_man_casual', 'char_man_casual', 'char_man_casual',
      'char_man_casual2', 'char_man_casual2', 'char_man_casual2', 'char_man_casual2',
      'char_woman_casual', 'char_woman_casual', 'char_woman_casual', 'char_woman_casual',
      'char_woman_formal', 'char_woman_formal', 'char_woman_formal',
      'char_woman_suit', 'char_woman_suit', 'char_woman_suit',
      'char_man_beach', 'char_man_beach', 'char_man_beach',
      'char_man_worker', 'char_man_worker', 'char_man_worker',
    ];

    for (const key of poolSpec) {
      const gltf = models[key];
      if (!gltf) continue;
      const ch = cloneSkinnedCharacter(gltf, { targetHeight: 1.76, cloneMaterials: false });
      ch.root.visible = false;
      this.group.add(ch.root);
      const rig = new CharacterRigAnimator(ch.root);
      this.skinnedPool.push({
        key,
        root: ch.root,
        rig,
        assignedPed: null,
      });
    }
  }

  _insideBuilding(x, z, pad = 0.75) {
    const cols = this.cityData.colliders;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (x >= c.minX - pad && x <= c.maxX + pad && z >= c.minZ - pad && z <= c.maxZ + pad) {
        return true;
      }
    }
    return false;
  }

  _buildSidewalkGraph() {
    const { roadGraph } = this.cityData;
    const nodeMaxHW = new Map();
    for (const n of roadGraph.nodes) nodeMaxHW.set(n.id, 4.0);
    for (const e of roadGraph.edges) {
      nodeMaxHW.set(e.from, Math.max(nodeMaxHW.get(e.from), e.halfWidth));
      nodeMaxHW.set(e.to, Math.max(nodeMaxHW.get(e.to), e.halfWidth));
    }

    const addWalkNode = (x, y, z, meta = {}) => {
      const n = {
        id: this.walkNodes.length,
        x, y, z,
        roadNodeId: meta.roadNodeId || null,
        edges: [],
        district: this.cityData.getDistrictAt(x, z).id,
      };
      this.walkNodes.push(n);
      return n;
    };

    const addWalkEdge = (a, b, pts, opts = {}) => {
      const fullPts = pts && pts.length >= 2 ? pts : [
        { x: a.x, y: a.y, z: a.z },
        { x: b.x, y: b.y, z: b.z },
      ];
      const { cum, total } = computeCumLen(fullPts);
      if (total < 0.8) return null;
      const edge = {
        id: this.walkEdges.length,
        a: a.id,
        b: b.id,
        points: fullPts,
        cum,
        length: total,
        kind: opts.kind || 'sidewalk', // 'sidewalk' | 'crosswalk' | 'promenade'
        roadNodeId: opts.roadNodeId || null,
        walkAxis: opts.walkAxis || null, // 'NS' | 'EW'
        hasTrafficLight: Boolean(opts.hasTrafficLight),
        district: opts.district || a.district,
      };
      this.walkEdges.push(edge);
      a.edges.push({ edge, forward: true, to: b.id });
      b.edges.push({ edge, forward: false, to: a.id });
      return edge;
    };

    // Map each roadNode -> list of sidewalk endpoint walkNodes arriving at it
    const endpointsAtRoadNode = new Map();
    const recordEndpoint = (roadNodeId, wNode, roadEdgeId, side, ux, uz) => {
      if (!endpointsAtRoadNode.has(roadNodeId)) endpointsAtRoadNode.set(roadNodeId, []);
      endpointsAtRoadNode.get(roadNodeId).push({ wNode, roadEdgeId, side, ux, uz });
    };

    // 1. Build Both Sidewalks Along Every Walkable Road Edge (including Arched Canal Bridges!)
    for (const edge of roadGraph.edges) {
      if (edge.isHarborBridge) continue; // Keep highway suspension bridge for cars & buses
      const nFrom = roadGraph.nodesMap.get(edge.from);
      const nTo = roadGraph.nodesMap.get(edge.to);
      if (!nFrom || !nTo) continue;

      const { cum, total } = computeCumLen(edge.points);
      if (total < 14) continue;

      const trimStart = nFrom.isRoundabout
        ? nFrom.roundaboutRadius + 3.4
        : nFrom.type === 'curve'
          ? 2.0
          : nodeMaxHW.get(edge.from) + 3.2;
      const trimEnd = nTo.isRoundabout
        ? nTo.roundaboutRadius + 3.4
        : nTo.type === 'curve'
          ? 2.0
          : nodeMaxHW.get(edge.to) + 3.2;

      if (trimStart + trimEnd > total - 4.0) continue;

      const swOffset = edge.halfWidth + Math.min(edge.sidewalkWidth * 0.54, 1.55);

      const pairAtStart = {};
      const pairAtEnd = {};

      for (const side of [-1, 1]) {
        const swPts = [];
        const numSamples = Math.max(3, Math.ceil((total - trimStart - trimEnd) / 10));
        for (let i = 0; i <= numSamples; i++) {
          const d = trimStart + ((total - trimStart - trimEnd) * i) / numSamples;
          const s = samplePolyline(edge.points, cum, d);
          const rx = -s.tz;
          const rz = s.tx;
          const px = s.x + rx * side * swOffset;
          const pz = s.z + rz * side * swOffset;
          const py = s.y + 0.18;
          swPts.push({ x: px, y: py, z: pz });
        }

        // Skip if sidewalk endpoint collides with a building
        const pFirst = swPts[0];
        const pLast = swPts[swPts.length - 1];
        if (this._insideBuilding(pFirst.x, pFirst.z, 0.35) || this._insideBuilding(pLast.x, pLast.z, 0.35)) {
          continue;
        }

        const wA = addWalkNode(pFirst.x, pFirst.y, pFirst.z, { roadNodeId: nFrom.id });
        const wB = addWalkNode(pLast.x, pLast.y, pLast.z, { roadNodeId: nTo.id });
        addWalkEdge(wA, wB, swPts, { kind: 'sidewalk', district: nFrom.district });

        const sStart = samplePolyline(edge.points, cum, trimStart);
        const sEnd = samplePolyline(edge.points, cum, total - trimEnd);
        recordEndpoint(nFrom.id, wA, edge.id, side, sStart.tx, sStart.tz);
        recordEndpoint(nTo.id, wB, edge.id, side, -sEnd.tx, -sEnd.tz);

        pairAtStart[side] = { node: wA, tx: sStart.tx, tz: sStart.tz };
        pairAtEnd[side] = { node: wB, tx: sEnd.tx, tz: sEnd.tz };
      }

      // Connect Opposite Sidewalks Across the Zebra Crosswalk at Each End!
      if (pairAtStart[-1] && pairAtStart[1] && !edge.isCanalBridge) {
        const a = pairAtStart[-1].node;
        const b = pairAtStart[1].node;
        const walkAxis = Math.abs(b.z - a.z) >= Math.abs(b.x - a.x) ? 'NS' : 'EW';
        addWalkEdge(a, b, null, {
          kind: 'crosswalk',
          roadNodeId: nFrom.id,
          walkAxis,
          hasTrafficLight: nFrom.hasTrafficLight,
          district: nFrom.district,
        });
      }
      if (pairAtEnd[-1] && pairAtEnd[1] && !edge.isCanalBridge) {
        const a = pairAtEnd[-1].node;
        const b = pairAtEnd[1].node;
        const walkAxis = Math.abs(b.z - a.z) >= Math.abs(b.x - a.x) ? 'NS' : 'EW';
        addWalkEdge(a, b, null, {
          kind: 'crosswalk',
          roadNodeId: nTo.id,
          walkAxis,
          hasTrafficLight: nTo.hasTrafficLight,
          district: nTo.district,
        });
      }
    }

    // 2. Connect Adjacent Corner Sidewalks Around Every Intersection & Roundabout Collar!
    for (const [roadNodeId, list] of endpointsAtRoadNode.entries()) {
      const roadNode = roadGraph.nodesMap.get(roadNodeId);
      if (!roadNode) continue;

      if (roadNode.isRoundabout) {
        // Connect outer sidewalk collar smoothly around the roundabout!
        const rCollar = roadNode.roundaboutRadius + 2.6;
        const sorted = [...list].sort(
          (p, q) => Math.atan2(p.wNode.z - roadNode.z, p.wNode.x - roadNode.x) - Math.atan2(q.wNode.z - roadNode.z, q.wNode.x - roadNode.x)
        );
        for (let i = 0; i < sorted.length; i++) {
          const cur = sorted[i].wNode;
          const nxt = sorted[(i + 1) % sorted.length].wNode;
          if (sorted[i].roadEdgeId === sorted[(i + 1) % sorted.length].roadEdgeId) continue; // Crosswalk already links these
          const a0 = Math.atan2(cur.z - roadNode.z, cur.x - roadNode.x);
          let a1 = Math.atan2(nxt.z - roadNode.z, nxt.x - roadNode.x);
          if (a1 < a0) a1 += Math.PI * 2;
          if (a1 - a0 > Math.PI * 1.1) continue;
          const pts = [{ x: cur.x, y: cur.y, z: cur.z }];
          const segs = Math.max(2, Math.ceil(((a1 - a0) * rCollar) / 5));
          for (let s = 1; s < segs; s++) {
            const a = a0 + ((a1 - a0) * s) / segs;
            pts.push({
              x: roadNode.x + Math.cos(a) * rCollar,
              y: roadNode.y + 0.18,
              z: roadNode.z + Math.sin(a) * rCollar,
            });
          }
          pts.push({ x: nxt.x, y: nxt.y, z: nxt.z });
          addWalkEdge(cur, nxt, pts, { kind: 'sidewalk', district: roadNode.district });
        }
      } else {
        // Connect each sidewalk endpoint to its nearest corner neighbor on a DIFFERENT road edge (same quadrant!)
        for (let i = 0; i < list.length; i++) {
          for (let j = i + 1; j < list.length; j++) {
            if (list[i].roadEdgeId === list[j].roadEdgeId) continue;
            const a = list[i].wNode;
            const b = list[j].wNode;
            const d = Math.hypot(b.x - a.x, b.z - a.z);
            // Adjacent corner distance across a street corner is typically 3m..11m,
            // while diagonal across the intersection is > 15m!
            const midX = (a.x + b.x) * 0.5;
            const midZ = (a.z + b.z) * 0.5;
            const distMidToCenter = Math.hypot(midX - roadNode.x, midZ - roadNode.z);
            if (d < 12.5 && distMidToCenter > nodeMaxHW.get(roadNodeId) * 0.85) {
              if (!this._insideBuilding(midX, midZ, 0.35)) {
                addWalkEdge(a, b, null, { kind: 'sidewalk', district: roadNode.district });
              }
            }
          }
        }
      }
    }

    // 3. Dedicated Living Coastal Promenades, Pier, Canal Quays & Botanical Park Loops!
    const addPromenadeLoop = (coords, closed = true, district = 'ribera') => {
      const nodes = [];
      for (const [x, z, explicitY] of coords) {
        const y = explicitY !== undefined ? explicitY : Math.max(this.cityData.getTerrainHeight(x, z), 2.66) + 0.04;
        nodes.push(addWalkNode(x, y, z));
      }
      for (let i = 0; i < nodes.length - 1; i++) {
        addWalkEdge(nodes[i], nodes[i + 1], null, { kind: 'promenade', district });
      }
      if (closed && nodes.length > 2) {
        addWalkEdge(nodes[nodes.length - 1], nodes[0], null, { kind: 'promenade', district });
      }
      return nodes;
    };

    // A. La Ribera Palm Boardwalk + Muelle del Sol Ferris Wheel Pier Promenade!
    addPromenadeLoop(
      [
        [-385, 141.5, 2.74], [-320, 141.5, 2.74], [-260, 141.5, 2.74],
        [-258.5, 172, 3.09], [-258.5, 220, 3.09], [-258.5, 256, 3.09],
        [-251.5, 256, 3.09], [-251.5, 220, 3.09], [-251.5, 172, 3.09],
        [-248, 141.5, 2.74], [-195, 141.5, 2.74], [-152, 141.5, 2.74],
        [-152, 144.8, 2.74], [-248, 144.8, 2.74], [-262, 144.8, 2.74],
        [-320, 144.8, 2.74], [-385, 144.8, 2.74],
      ],
      true,
      'ribera'
    );

    // B. Aurelia Waterfront Marina Esplanade Loop!
    addPromenadeLoop(
      [
        [-52, 143.2, 2.68], [10, 143.2, 2.68], [85, 143.2, 2.68], [160, 143.2, 2.68], [218, 143.2, 2.68],
        [218, 148.0, 2.68], [160, 148.0, 2.68], [85, 148.0, 2.68], [10, 148.0, 2.68], [-52, 148.0, 2.68],
      ],
      true,
      'aurelia'
    );

    // C. Canale Verde Market Promenade Quays (clean open marble corridors clear of tables, planters & stalls!)
    addPromenadeLoop(
      [
        [-113.0, 102, 2.68], [-113.0, 40, 2.68], [-113.0, -55, 2.68], [-113.0, -145, 2.68],
        [-111.4, -145, 2.68], [-111.4, -55, 2.68], [-111.4, 40, 2.68], [-111.4, 102, 2.68],
      ],
      true,
      'canale'
    );
    addPromenadeLoop(
      [
        [-56.4, 102, 2.68], [-56.4, 40, 2.68], [-56.4, -55, 2.68], [-56.4, -145, 2.68],
        [-54.6, -145, 2.68], [-54.6, -55, 2.68], [-54.6, 40, 2.68], [-54.6, 102, 2.68],
      ],
      true,
      'canale'
    );

    // D. Solvana Alta Terraced Fountain Piazza Stroll Loop (elevated cleanly on flat marble slab!)
    const solPiazzaY = this.cityData.getTerrainHeight(-235, -130) + 0.24;
    addPromenadeLoop(
      [
        [-248, -142, solPiazzaY], [-222, -142, solPiazzaY], [-222, -118, solPiazzaY], [-248, -118, solPiazzaY],
      ],
      true,
      'solvana'
    );

    // E. Jardines de Mirador Botanical Park Path (Pergola & Museo Solmara Terrace)
    addPromenadeLoop(
      [
        [52, -212], [96, -212], [96, -238], [142, -238], [142, -256], [88, -256], [52, -238],
      ],
      true,
      'jardines'
    );

    // F. Porto Ferro Quay Worker Patrol Walk
    addPromenadeLoop(
      [
        [414, 175, 2.68], [414, 105, 2.68], [414, 35, 2.68], [414, -20, 2.68],
        [410, -20, 2.68], [410, 35, 2.68], [410, 105, 2.68], [410, 175, 2.68],
      ],
      true,
      'porto'
    );
  }

  _pickDistrictWardrobe(district) {
    const rng = this.rng;
    const skins = [0xf2cfb6, 0xe6b99a, 0xd49d7a, 0xb87e5c, 0x8f5b3e, 0xf6dac4];
    const hairs = [0x241c18, 0x453022, 0x6b472b, 0x9e7442, 0xc7a35a, 0x8a8784, 0x1c1a1d];

    let shirtCols, pantCols, hatColor = null;
    if (district === 'aurelia') {
      shirtCols = [0xf7f5f0, 0x2b455e, 0x3b5875, 0x485460, 0xdbe6ed, 0x7a3843, 0x2e666b, 0xe8d9c0];
      pantCols  = [0x262c34, 0x333e4d, 0x4c4842, 0x2c3844, 0x6b6052];
    } else if (district === 'ribera') {
      shirtCols = [0xfaf6ee, 0x2fa3a8, 0xf0785a, 0xf5c44c, 0x49a6d6, 0xff8a7a, 0x6cc299, 0xf4a261];
      pantCols  = [0xe8d9be, 0x447594, 0xf5efe2, 0x2f687a, 0xd9a87c];
      if (rng() < 0.25) hatColor = 0xe8d4a2; // Straw sunhat!
    } else if (district === 'porto') {
      shirtCols = [0xf29f24, 0xd9e838, 0x2e5b78, 0x3a4854, 0xe8642c]; // High-vis dock vests & work jackets!
      pantCols  = [0x2c3642, 0x3b444f, 0x4b463d];
      hatColor  = rng() < 0.65 ? (rng() < 0.5 ? 0xf5c527 : 0xf2f2ec) : null; // Safety hardhats!
    } else if (district === 'canale') {
      shirtCols = [0xe8644a, 0xf7f0e2, 0x2a8890, 0xe3a83b, 0x5c8566, 0xc95b6b, 0x42688a];
      pantCols  = [0x3d4854, 0x665848, 0x2e3b47, 0x87745e];
    } else {
      // Solvana Alta, Jardines, Helios
      shirtCols = [0xf6efe2, 0xdc7654, 0x4e8569, 0x3a7ca5, 0xe8b954, 0x9b6db5, 0xc95e6a];
      pantCols  = [0x454e59, 0x736352, 0x2f3b47, 0x998670];
    }

    return {
      skin: pick(rng, skins),
      hair: hatColor !== null ? hatColor : pick(rng, hairs),
      shirt: pick(rng, shirtCols),
      pants: pick(rng, pantCols),
    };
  }

  _spawnCitizens() {
    const rng = this.rng;
    let pSeq = 1;

    const makePed = (opts) => {
      const w = this._pickDistrictWardrobe(opts.district);
      return {
        id: `ped_${pSeq++}`,
        district: opts.district,
        activity: opts.activity || 'walk', // 'walk' | 'jog' | 'seated' | 'chat' | 'look'
        state: opts.activity || 'walk',    // live state: 'walk' | 'jog' | 'wait_signal' | 'yield_car' | 'seated' | 'chat' | 'flee'
        position: new THREE.Vector3(opts.x, opts.y, opts.z),
        heading: opts.heading || 0,
        speed: 0,
        baseSpeed: opts.baseSpeed || randRange(rng, 1.18, 1.58),
        scale: randRange(rng, 0.91, 1.07),
        radius: 0.42,
        gaitPhase: randRange(rng, 0, Math.PI * 2),
        gaitBlend: 0,
        idlePhase: randRange(rng, 0, Math.PI * 2),
        skinColor: w.skin,
        hairColor: w.hair,
        shirtColor: w.shirt,
        pantsColor: w.pants,

        // Walk graph navigation
        edge: opts.edge || null,
        forward: opts.forward !== undefined ? opts.forward : true,
        dist: opts.dist || 0,
        latOffset: randRange(rng, -0.55, 0.55),
        fleeTimer: 0,
        fleeDirX: 0,
        fleeDirZ: 0,
        knockedTimer: 0,
        knockVx: 0,
        knockVz: 0,

        // Stage 3 Gameplay Hook: scatter cleanly away from speeding cars / chases / gunfire!
        fleeFrom(threatX, threatZ, duration = 4.2) {
          const dx = this.position.x - threatX;
          const dz = this.position.z - threatZ;
          const len = Math.hypot(dx, dz) || 1;
          this.fleeDirX = dx / len;
          this.fleeDirZ = dz / len;
          this.fleeTimer = Math.max(this.fleeTimer, duration);
          this.state = 'flee';
        },
        knockDown(impX, impZ) {
          this.knockedTimer = 2.4;
          this.knockVx = impX;
          this.knockVz = impZ;
          this.fleeTimer = 5.0;
          const len = Math.hypot(impX, impZ) || 1;
          this.fleeDirX = impX / len;
          this.fleeDirZ = impZ / len;
          this.state = 'knocked';
        },
      };
    };

    // 1. Spawn 215 Walking & Jogging Pedestrians distributed cleanly across sidewalks & promenades!
    const sidewalkEdges = this.walkEdges.filter((e) => e.kind !== 'crosswalk' && e.length > 6);
    const promenadeEdges = this.walkEdges.filter((e) => e.kind === 'promenade');

    // Prioritize extra density on lively districts & promenades!
    const totalWalkers = 215;
    for (let i = 0; i < totalWalkers; i++) {
      let edge;
      if (i < 68 && promenadeEdges.length > 0) {
        edge = promenadeEdges[i % promenadeEdges.length];
      } else {
        edge = pick(rng, sidewalkEdges);
      }
      const dist = randRange(rng, 1.5, Math.max(2.0, edge.length - 1.5));
      const fwd = rng() < 0.5;
      const s = samplePolyline(edge.points, edge.cum, dist);
      const isJogger = (edge.district === 'ribera' || edge.district === 'aurelia') && edge.kind === 'promenade' && rng() < 0.24;

      const ped = makePed({
        district: edge.district,
        activity: isJogger ? 'jog' : 'walk',
        x: s.x,
        y: s.y,
        z: s.z,
        heading: Math.atan2(fwd ? s.tx : -s.tx, fwd ? s.tz : -s.tz),
        baseSpeed: isJogger ? randRange(rng, 2.7, 3.25) : randRange(rng, 1.15, 1.62),
        edge,
        forward: fwd,
        dist,
      });
      this.pedestrians.push(ped);
    }

    // 2. Seated Café Patrons at Canale Verde Bistro Tables (aligned EXACTLY to chair meshes in props.js!)
    const tables = this.propsData.cafeTables || [];
    const chairLocalAngles = [0, 2.1, 4.2];
    for (let i = 0; i < tables.length && i < 28; i++) {
      const t = tables[i];
      if (rng() > 0.72) continue;
      const tblRot = i * 0.9;
      const cosR = Math.cos(tblRot);
      const sinR = Math.sin(tblRot);
      const seatCount = rng() < 0.65 ? 2 : 1;
      for (let s = 0; s < seatCount; s++) {
        const ang = chairLocalAngles[s];
        const lx = Math.cos(ang) * 1.10;
        const lz = Math.sin(ang) * 1.10;
        // Exact Three.js Y-rotation matching cafeMesh.setMatrixAt in props.js!
        const sx = t.x + lx * cosR + lz * sinR;
        const sz = t.z - lx * sinR + lz * cosR;
        const faceTable = Math.atan2(t.x - sx, t.z - sz);
        this.pedestrians.push(
          makePed({
            district: 'canale',
            activity: 'seated',
            x: sx,
            y: t.y,
            z: sz,
            heading: faceTable,
            baseSpeed: 0,
          })
        );
      }
    }

    // 3. Conversing Pairs & Sightseers at Key Landmarks (Plaza del Sol, Pier, Solvana Fountain, Beach)!
    const solPiazzaY = this.cityData.getTerrainHeight(-235, -130) + 0.24;
    const vignettePairs = [
      // Muelle del Sol pier head admiring the Ferris wheel & bay
      { x: -265.5, z: 268, y: 3.10, d: 'ribera', yaw: Math.PI * 0.5 },
      { x: -244.5, z: 274, y: 3.10, d: 'ribera', yaw: -Math.PI * 0.5 },
      { x: -252.0, z: 282, y: 3.10, d: 'ribera', yaw: 0.2 },
      // Solvana Alta Fountain Piazza chatting locals (cleanly on top of the flat limestone terrace!)
      { x: -243.5, z: -136.5, y: solPiazzaY, d: 'solvana', yaw: 0.8 },
      { x: -226.5, z: -123.5, y: solPiazzaY, d: 'solvana', yaw: -2.2 },
      // Aurelia Waterfront Marina admirers
      { x: 14, z: 149.2, y: 2.68, d: 'aurelia', yaw: 0.0 },
      { x: 52, z: 149.2, y: 2.68, d: 'aurelia', yaw: 0.0 },
      { x: 142, z: 149.2, y: 2.68, d: 'aurelia', yaw: 0.0 },
      // La Ribera beachgoers standing & chatting by parasols
      { x: -214, z: 168, y: null, d: 'ribera', yaw: 0.4 },
      { x: -294, z: 171, y: null, d: 'ribera', yaw: -0.6 },
      { x: -348, z: 169, y: null, d: 'ribera', yaw: 0.2 },
      // Porto Ferro dock supervisors inspecting cranes
      { x: 416.5, z: 46, y: 2.68, d: 'porto', yaw: Math.PI * 0.5 },
      { x: 416.5, z: 112, y: 2.68, d: 'porto', yaw: Math.PI * 0.5 },
      // Jardines de Mirador Pergola & Museo terrace visitors
      { x: 74, z: -217, y: null, d: 'jardines', yaw: Math.PI },
      { x: 115, z: -265, y: null, d: 'jardines', yaw: Math.PI },
    ];

    for (const vp of vignettePairs) {
      const py = vp.y !== null ? vp.y : Math.max(this.cityData.getTerrainHeight(vp.x, vp.z), 0.7);
      // Person A
      this.pedestrians.push(
        makePed({
          district: vp.d,
          activity: 'chat',
          x: vp.x - 0.55,
          y: py,
          z: vp.z,
          heading: vp.yaw + 0.6,
          baseSpeed: 0,
        })
      );
      // Person B facing Person A
      this.pedestrians.push(
        makePed({
          district: vp.d,
          activity: 'chat',
          x: vp.x + 0.55,
          y: py,
          z: vp.z + 0.15,
          heading: vp.yaw - 2.4,
          baseSpeed: 0,
        })
      );
    }
  }

  _buildInstancedMeshes() {
    const count = this.pedestrians.length;
    const { headGeo, hairGeo, torsoGeo, legGeo, armGeo } = createHumanPartGeos();

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.04,
    });

    this.headInst  = new THREE.InstancedMesh(headGeo, mat, count);
    this.hairInst  = new THREE.InstancedMesh(hairGeo, mat, count);
    this.torsoInst = new THREE.InstancedMesh(torsoGeo, mat, count);
    this.legLInst  = new THREE.InstancedMesh(legGeo, mat, count);
    this.legRInst  = new THREE.InstancedMesh(legGeo, mat, count);
    this.armLInst  = new THREE.InstancedMesh(armGeo, mat, count);
    this.armRInst  = new THREE.InstancedMesh(armGeo, mat, count);

    const all = [this.headInst, this.hairInst, this.torsoInst, this.legLInst, this.legRInst, this.armLInst, this.armRInst];
    for (const m of all) {
      m.castShadow = false; // Saves ~65k shadow-pass tris for 60 FPS chases; hero & cars cast crisp shadows!
      m.receiveShadow = true;
      m.frustumCulled = false;
    }

    for (let i = 0; i < count; i++) {
      const p = this.pedestrians[i];
      _col.setHex(p.skinColor);
      this.headInst.setColorAt(i, _col);
      _col.setHex(p.hairColor);
      this.hairInst.setColorAt(i, _col);
      _col.setHex(p.shirtColor);
      this.torsoInst.setColorAt(i, _col);
      this.armLInst.setColorAt(i, _col);
      this.armRInst.setColorAt(i, _col);
      _col.setHex(p.pantsColor);
      this.legLInst.setColorAt(i, _col);
      this.legRInst.setColorAt(i, _col);
    }
    for (const m of all) {
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      this.group.add(m);
    }
  }

  _rebuildSpatialGrid() {
    this.spatialGrid.clear();
    const cs = this.cellSize;
    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];
      const cx = Math.floor(p.position.x / cs);
      const cz = Math.floor(p.position.z / cs);
      const key = (cx + 1024) * 2048 + (cz + 1024);
      let cell = this.spatialGrid.get(key);
      if (!cell) {
        cell = [];
        this.spatialGrid.set(key, cell);
      }
      cell.push(p);
    }
  }

  queryNearby(x, z, radius, outList = []) {
    outList.length = 0;
    const cs = this.cellSize;
    const minX = Math.floor((x - radius) / cs);
    const maxX = Math.floor((x + radius) / cs);
    const minZ = Math.floor((z - radius) / cs);
    const maxZ = Math.floor((z + radius) / cs);
    const rSq = radius * radius;
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
        const cell = this.spatialGrid.get((cx + 1024) * 2048 + (cz + 1024));
        if (!cell) continue;
        for (let i = 0; i < cell.length; i++) {
          const p = cell[i];
          const dx = p.position.x - x;
          const dz = p.position.z - z;
          if (dx * dx + dz * dz <= rSq) outList.push(p);
        }
      }
    }
    return outList;
  }

  _pickNextWalkEdge(ped, currentNodeId) {
    const node = this.walkNodes[currentNodeId];
    if (!node || node.edges.length === 0) return null;

    // Prefer continuing forward (avoiding immediate backtrack)
    let candidates = node.edges.filter((link) => link.edge !== ped.edge);
    if (candidates.length === 0) candidates = node.edges;

    // Weight crosswalks slightly lower than straight sidewalk walks so crowds stay evenly distributed
    let sumW = 0;
    const weights = candidates.map((link) => {
      const w = link.edge.kind === 'crosswalk' ? 0.65 : 1.45;
      sumW += w;
      return w;
    });
    let r = this.rng() * sumW;
    for (let i = 0; i < candidates.length; i++) {
      r -= weights[i];
      if (r <= 0) return candidates[i];
    }
    return candidates[candidates.length - 1];
  }

  update(dt, dayState, vehicleSystem = null, focusPos = null) {
    const step = Math.min(dt, 0.05);
    this.elapsed += step;
    if (focusPos) this.cameraFocusPos.copy(focusPos);
    this._rebuildSpatialGrid();

    const nearCars = [];
    const nearPeds = [];

    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];

      // Stage 3 knockdown tumble & slide recovery!
      if (p.knockedTimer > 0) {
        p.knockedTimer -= step;
        if (Math.hypot(p.knockVx, p.knockVz) > 0.2) {
          const nx = p.position.x + p.knockVx * step;
          const nz = p.position.z + p.knockVz * step;
          if (!this._insideBuilding(nx, nz, 0.5)) {
            const surf = this.cityData.getSurfaceAt(nx, nz);
            if (surf.y > 0.5) p.position.set(nx, surf.y, nz);
          }
          const damp = Math.exp(-5.5 * step);
          p.knockVx *= damp;
          p.knockVz *= damp;
        }
        p.speed = 0;
        p.gaitBlend = 0;
        p.state = 'knocked';
        continue;
      }

      // Stage 3 flee hook (overrides even seated/chatting citizens during nearby chaos!)
      if (p.fleeTimer > 0) {
        p.fleeTimer -= step;
        const fleeSpd = 4.2;
        const nx = p.position.x + p.fleeDirX * fleeSpd * step;
        const nz = p.position.z + p.fleeDirZ * fleeSpd * step;
        if (!this._insideBuilding(nx, nz, 0.6)) {
          const surf = this.cityData.getSurfaceAt(nx, nz);
          if (surf.y > 0.6) {
            p.position.set(nx, surf.y, nz);
          }
        } else {
          // Turn perpendicular along wall so fleeing peds never stall on walls
          const tmp = p.fleeDirX;
          p.fleeDirX = -p.fleeDirZ;
          p.fleeDirZ = tmp;
        }
        p.speed = fleeSpd;
        p.heading = Math.atan2(p.fleeDirX, p.fleeDirZ);
        p.gaitPhase += (p.speed / 0.62) * Math.PI * step;
        p.gaitBlend = 1.0;
        p.state = 'flee';
        continue;
      }

      if (p.activity === 'seated' || p.activity === 'chat') {
        p.speed = 0;
        p.gaitBlend = 0;
        continue;
      }

      if (!p.edge) continue;

      let targetSpeed = p.baseSpeed;
      p.state = p.activity;

      // Crosswalk legal signal & vehicle safety checks!
      if (p.edge.kind === 'crosswalk') {
        const progress = p.forward ? p.dist / p.edge.length : (p.edge.length - p.dist) / p.edge.length;

        if (progress < 0.14) {
          // Still at curb edge — decide if safe & legal to step into roadway!
          if (p.edge.hasTrafficLight && p.edge.roadNodeId) {
            const sig = this.signals.getPedestrianSignal(p.edge.roadNodeId, p.edge.walkAxis);
            if (sig !== 'walk') {
              targetSpeed = 0;
              p.state = 'wait_signal';
            }
          }
          // Check nearby vehicles before stepping off the curb (even at unsignalized crossings!)
          if (targetSpeed > 0 && vehicleSystem) {
            const midPt = p.edge.points[0];
            vehicleSystem.queryNearbyVehicles(p.position.x, p.position.z, 13.5, nearCars);
            for (let c = 0; c < nearCars.length; c++) {
              const car = nearCars[c];
              if (car.isParked || car.speed < 0.8) continue;
              // Is car approaching the crosswalk?
              const toPedX = p.position.x - car.position.x;
              const toPedZ = p.position.z - car.position.z;
              const carFwdX = Math.sin(car.heading);
              const carFwdZ = Math.cos(car.heading);
              const ahead = toPedX * carFwdX + toPedZ * carFwdZ;
              const sideDist = Math.abs(-toPedX * carFwdZ + toPedZ * carFwdX);
              if (ahead > -2.0 && ahead < 13.0 && sideDist < 6.0) {
                targetSpeed = 0;
                p.state = 'yield_car';
                break;
              }
            }
            void midPt;
          }
        } else {
          // Already crossing the street: if signal flips to flash/stop, hurry briskly to the far curb!
          if (p.edge.hasTrafficLight && p.edge.roadNodeId) {
            const sig = this.signals.getPedestrianSignal(p.edge.roadNodeId, p.edge.walkAxis);
            if (sig !== 'walk') {
              targetSpeed = Math.max(targetSpeed, 2.35);
            }
          }
        }
      }

      // Smooth speed acceleration/deceleration
      p.speed += (targetSpeed - p.speed) * Math.min(1, step * 8.0);
      if (targetSpeed === 0 && p.speed < 0.06) p.speed = 0;

      // Advance along current sidewalk / crosswalk edge
      const dirSign = p.forward ? 1 : -1;
      p.dist += dirSign * p.speed * step;

      if (p.dist >= p.edge.length || p.dist <= 0) {
        const arrivedNodeId = p.dist >= p.edge.length ? p.edge.b : p.edge.a;
        const nextLink = this._pickNextWalkEdge(p, arrivedNodeId);
        if (nextLink) {
          p.edge = nextLink.edge;
          p.forward = nextLink.forward;
          p.dist = p.forward ? 0.05 : p.edge.length - 0.05;
        } else {
          p.forward = !p.forward;
          p.dist = clamp(p.dist, 0.05, p.edge.length - 0.05);
        }
      }

      const s = samplePolyline(p.edge.points, p.edge.cum, p.dist);
      const rx = -s.tz;
      const rz = s.tx;

      // Soft personal-space lateral weaving on sidewalks so people pass around each other
      let pushLat = 0;
      if (p.edge.kind !== 'crosswalk' && p.speed > 0.2) {
        this.queryNearby(p.position.x, p.position.z, 1.35, nearPeds);
        for (let j = 0; j < nearPeds.length; j++) {
          const o = nearPeds[j];
          if (o === p) continue;
          const dx = p.position.x - o.position.x;
          const dz = p.position.z - o.position.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.01 && d < 1.15) {
            const proj = (dx * rx + dz * rz) / d;
            pushLat += proj * (1.15 - d) * 0.65;
          }
        }
      }
      const targetLat = clamp(p.latOffset + pushLat, -0.78, 0.78);
      // Keep crosswalk & canal promenade walkers neatly inside their clear corridor
      const effectiveLat =
        p.edge.kind === 'crosswalk'
          ? p.latOffset * 0.55
          : p.edge.kind === 'promenade' && p.edge.district === 'canale'
            ? clamp(targetLat, -0.35, 0.35)
            : targetLat;

      const candX = s.x + rx * effectiveLat;
      const candZ = s.z + rz * effectiveLat;
      if (!this._insideBuilding(candX, candZ, 0.48)) {
        p.position.set(candX, s.y, candZ);
      } else {
        p.position.set(s.x, s.y, s.z);
      }

      // Smooth heading alignment
      const targetH = Math.atan2(p.forward ? s.tx : -s.tx, p.forward ? s.tz : -s.tz);
      let dh = targetH - p.heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      p.heading += dh * Math.min(1, step * 10.0);

      // Stride-matched gait phase -> ZERO foot skating/sliding!
      const strideLen = p.activity === 'jog' ? 0.78 : 0.60;
      if (p.speed > 0.06) {
        p.gaitPhase += (p.speed / strideLen) * Math.PI * step;
      }
      const targetBlend = clamp(p.speed / 1.1, 0, 1.25);
      p.gaitBlend += (targetBlend - p.gaitBlend) * Math.min(1, step * 10.0);
    }

    this._syncSkinnedPool(step);
    this._syncInstances();
  }

  /** Dynamically bind the 24 real SkinnedMesh GLB characters to the closest visible citizens! */
  _syncSkinnedPool(step) {
    if (this.skinnedPool.length === 0) return;
    const fx = this.cameraFocusPos.x;
    const fz = this.cameraFocusPos.z;
    const maxDistSq = 74 * 74;

    // Clear previous assignments
    for (let i = 0; i < this.pedestrians.length; i++) {
      this.pedestrians[i]._skinnedActive = false;
    }
    for (let s = 0; s < this.skinnedPool.length; s++) {
      this.skinnedPool[s].assignedPed = null;
    }

    // Collect nearby pedestrians sorted closest-first
    const nearby = [];
    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];
      const dx = p.position.x - fx;
      const dz = p.position.z - fz;
      const d2 = dx * dx + dz * dz;
      if (d2 < maxDistSq) nearby.push({ p, d2 });
    }
    nearby.sort((a, b) => a.d2 - b.d2);

    // Match each nearby citizen to a matching archetype slot (or any free slot if archetype slots full!)
    const usedSlots = new Uint8Array(this.skinnedPool.length);
    let assignedCount = 0;
    for (let i = 0; i < nearby.length && assignedCount < this.skinnedPool.length; i++) {
      const ped = nearby[i].p;
      let chosenIdx = -1;
      for (let s = 0; s < this.skinnedPool.length; s++) {
        if (!usedSlots[s] && this.skinnedPool[s].key === ped.charKey) {
          chosenIdx = s;
          break;
        }
      }
      if (chosenIdx === -1) {
        for (let s = 0; s < this.skinnedPool.length; s++) {
          if (!usedSlots[s]) {
            chosenIdx = s;
            break;
          }
        }
      }
      if (chosenIdx !== -1) {
        usedSlots[chosenIdx] = 1;
        this.skinnedPool[chosenIdx].assignedPed = ped;
        ped._skinnedActive = true;
        assignedCount++;
      }
    }

    // Pose and place all active SkinnedMesh characters!
    for (let s = 0; s < this.skinnedPool.length; s++) {
      const slot = this.skinnedPool[s];
      const p = slot.assignedPed;
      if (!p) {
        slot.root.visible = false;
        continue;
      }
      slot.root.visible = true;
      const isKnocked = p.state === 'knocked';
      const isSeated = p.activity === 'seated' && p.state !== 'flee' && !isKnocked;
      const isChat = p.activity === 'chat' && p.state !== 'flee' && !isKnocked;
      const isFlee = p.state === 'flee';
      const isRun = p.activity === 'jog' || p.speed > 2.2;

      slot.root.position.set(p.position.x, p.position.y + (isSeated ? 0.08 : 0), p.position.z);
      slot.root.rotation.set(0, p.heading, 0);
      slot.root.scale.setScalar(p.scale);

      let poseState = 'idle';
      if (isKnocked) poseState = 'knocked';
      else if (isFlee) poseState = 'flee';
      else if (isSeated) poseState = 'sit';
      else if (p.speed > 0.25) poseState = isRun ? 'run' : 'walk';
      else if (isChat) poseState = 'chat';

      slot.rig.applyPose({
        state: poseState,
        phase: p.gaitPhase,
        time: this.elapsed + p.idlePhase,
        speed: p.speed,
        dt: step,
      });
    }
  }

  _syncInstances() {
    const t = this.elapsed;

    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];
      if (p._skinnedActive) {
        // Hide low-poly distant proxy when real animated SkinnedMesh GLB is active!
        _dummy.position.set(0, -300, 0);
        _dummy.scale.setScalar(0.0001);
        _dummy.updateMatrix();
        this.headInst.setMatrixAt(i, _dummy.matrix);
        this.hairInst.setMatrixAt(i, _dummy.matrix);
        this.torsoInst.setMatrixAt(i, _dummy.matrix);
        this.legLInst.setMatrixAt(i, _dummy.matrix);
        this.legRInst.setMatrixAt(i, _dummy.matrix);
        this.armLInst.setMatrixAt(i, _dummy.matrix);
        this.armRInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      const sc = p.scale;

      const isKnocked = p.state === 'knocked';
      const isSeated = p.activity === 'seated' && p.state !== 'flee' && !isKnocked;
      const isChat = p.activity === 'chat' && p.state !== 'flee' && !isKnocked;
      const isWaiting = p.state === 'wait_signal' || p.state === 'yield_car';
      const isJog = p.activity === 'jog' || p.state === 'flee';

      // Procedural kinematics (smooth natural walk/jog angles, seated café posture, or knocked flat!)
      const blendClamped = Math.min(1.0, p.gaitBlend);
      const swingAmp = isJog ? 0.62 : 0.44;
      const legSwing = isSeated ? -0.58 : Math.sin(p.gaitPhase) * swingAmp * blendClamped;
      const legRSwing = isSeated ? -0.52 : -legSwing;
      const armSwing = isSeated
        ? -0.58 + Math.sin(t * 2.1 + p.idlePhase) * 0.14
        : isChat
          ? -0.25 + Math.sin(t * 2.6 + p.idlePhase) * 0.22
          : p.state === 'flee'
            ? -1.45 + Math.sin(p.gaitPhase) * 0.55 // Arms raised in panic while fleeing!
            : -Math.sin(p.gaitPhase) * (isJog ? 0.68 : 0.36) * blendClamped;
      const armRSwing = isSeated
        ? -0.52 + Math.cos(t * 1.8 + p.idlePhase) * 0.16
        : isChat
          ? -0.18 + Math.cos(t * 2.2 + p.idlePhase) * 0.26
          : p.state === 'flee'
            ? -1.45 - Math.sin(p.gaitPhase) * 0.55
            : -armSwing;

      // Natural vertical stride bounce (peaks twice per gait cycle!)
      const bob = isSeated ? -0.28 : isKnocked ? 0.14 : Math.abs(Math.sin(p.gaitPhase)) * (isJog ? 0.072 : 0.042) * blendClamped;
      const torsoLean = isJog ? 0.11 : isSeated ? 0.05 : 0.02 * blendClamped;
      const headLookYaw = isWaiting
        ? Math.sin(t * 1.4 + p.idlePhase) * 0.45
        : isChat || isSeated
          ? Math.sin(t * 1.1 + p.idlePhase) * 0.22
          : 0;

      const baseX = p.position.x;
      const baseY = p.position.y + bob * sc;
      const baseZ = p.position.z;

      _eTmp.set(isKnocked ? -Math.PI * 0.48 : 0, p.heading, 0);
      _qRoot.setFromEuler(_eTmp);

      const writePart = (inst, lx, ly, lz, rx, ry, rz) => {
        _vOff.set(lx * sc, ly * sc, lz * sc).applyQuaternion(_qRoot);
        _dummy.position.set(baseX + _vOff.x, baseY + _vOff.y, baseZ + _vOff.z);
        _eTmp.set(rx, ry, rz);
        _qPart.setFromEuler(_eTmp);
        _dummy.quaternion.copy(_qRoot).multiply(_qPart);
        _dummy.scale.setScalar(sc);
        _dummy.updateMatrix();
        inst.setMatrixAt(i, _dummy.matrix);
      };

      // Head + Hair/Hat
      writePart(this.headInst, 0, 1.56, 0, 0, headLookYaw, 0);
      writePart(this.hairInst, 0, 1.56, 0, 0, headLookYaw, 0);

      // Torso (includes pelvis bridge down to hips for zero gaps!)
      writePart(this.torsoInst, 0, 1.11, 0, torsoLean, 0, 0);

      // Left & Right Legs (hip pivot at y = 0.83)
      writePart(this.legLInst, -0.095, 0.83, isSeated ? 0.06 : 0, legSwing, 0, 0);
      writePart(this.legRInst,  0.095, 0.83, isSeated ? 0.06 : 0, legRSwing, 0, 0);

      // Left & Right Arms (shoulder pivot snugly tucked into torso at x = ±0.215)
      writePart(this.armLInst, -0.215, 1.34, 0, armSwing, 0, 0.05);
      writePart(this.armRInst,  0.215, 1.34, 0, armRSwing, 0, -0.05);
    }

    this.headInst.instanceMatrix.needsUpdate = true;
    this.hairInst.instanceMatrix.needsUpdate = true;
    this.torsoInst.instanceMatrix.needsUpdate = true;
    this.legLInst.instanceMatrix.needsUpdate = true;
    this.legRInst.instanceMatrix.needsUpdate = true;
    this.armLInst.instanceMatrix.needsUpdate = true;
    this.armRInst.instanceMatrix.needsUpdate = true;
  }
}
