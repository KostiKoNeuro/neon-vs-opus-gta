/**
 * Solmara Stage 4 Multi-Class Autonomous Traffic & Drivable Vehicle System.
 *
 * Upgraded with real CC0 3D GLB vehicles (Quaternius), glossy clearcoat metallic car paint
 * with sky/city reflections, dark reflective automotive glass, real HDR emissive headlights
 * & brake taillights that bloom at night, flashing police & emergency lightbars, Free Mode
 * instant vehicle spawner pool, and deadlock-free self-healing traffic AI!
 */

import * as THREE from 'three';
import { createRNG, randRange, pick, clamp } from '../city/config.js';
import { extractNormalizedParts, mergeBufferGeometries, mergeColoredParts } from '../assets/assetLoader.js';

const _dummy = new THREE.Object3D();
const _col = new THREE.Color();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

/** Real GLB model configuration per vehicle archetype (+Z forward, y=0 road contact) */
const ARCHETYPE_SPECS = {
  conv:      { modelKey: 'veh_sports',    targetLength: 4.38, rotY: 0,               paintMats: ['White'],            glassMats: ['Windows'], headMats: ['Headlights'], tailMats: ['TailLights'], paintable: true },
  sedan:     { modelKey: 'veh_sedan',     targetLength: 4.48, rotY: 0,               paintMats: ['Blue'],             glassMats: ['Windows'], headMats: ['Headlights'], tailMats: ['TailLights'], paintable: true },
  compact:   { modelKey: 'veh_suv',       targetLength: 4.30, rotY: 0,               paintMats: ['White'],            glassMats: ['Windows'], headMats: ['Headlights'], tailMats: ['TailLights'], paintable: true },
  taxi:      { modelKey: 'veh_taxi',      targetLength: 4.48, rotY: 0,               paintMats: ['Yellow'],           glassMats: ['Windows'], headMats: ['Headlights'], tailMats: ['TailLights'], paintable: false },
  police:    { modelKey: 'veh_police',    targetLength: 4.48, rotY: 0,               paintMats: [],                   glassMats: ['Windows'], headMats: ['Headlights'], tailMats: ['TailLights'], strobeMats: ['BlueLights', 'WhiteLights'], paintable: false },
  truck:     { modelKey: 'veh_truck',     targetLength: 6.20, rotY: Math.PI,         paintMats: ['FF9800', 'FF5722'], glassMats: ['FFFFFF'],  headMats: [],             tailMats: [],             paintable: true },
  bus:       { modelKey: 'veh_bus',       targetLength: 8.85, rotY: 0,               paintMats: [],                   glassMats: [],          headMats: [],             tailMats: [],             paintable: false, textured: true },
  ambulance: { modelKey: 'veh_ambulance', targetLength: 5.45, rotY: 0,               paintMats: [],                   glassMats: [],          headMats: [],             tailMats: [],             paintable: false, textured: true },
  firetruck: { modelKey: 'veh_firetruck', targetLength: 7.45, rotY: -Math.PI * 0.5,  paintMats: [],                   glassMats: [],          headMats: [],             tailMats: [],             paintable: false },
};

/** Fallback sleek geometry if any GLB failed to load */
function createFallbackBody(len = 4.2, w = 1.84, h = 1.35) {
  const g = new THREE.BoxGeometry(w, h * 0.72, len);
  g.translate(0, h * 0.52, 0);
  return g;
}

/** Build instancing-ready geometry layers from a loaded CC0 vehicle GLB */
function buildVehicleArchetypeFromGLB(type, assets) {
  const cfg = ARCHETYPE_SPECS[type] || ARCHETYPE_SPECS.sedan;
  const gltf = assets?.models?.[cfg.modelKey];

  if (!gltf) {
    const body = createFallbackBody(cfg.targetLength, 1.84, 1.38);
    return {
      paintGeo: body,
      detailGeo: null,
      glassGeo: null,
      headGeo: null,
      tailGeo: null,
      strobeGeo: null,
      texturedMat: null,
      paintable: cfg.paintable,
      halfLen: cfg.targetLength * 0.5,
      halfW: 0.94,
      height: 1.4,
      lightY: 0.62,
      frontZ: cfg.targetLength * 0.49,
      rearZ: -cfg.targetLength * 0.49,
      lightSpan: 0.65,
    };
  }

  const { parts, size } = extractNormalizedParts(gltf.scene, {
    rotY: cfg.rotY,
    targetLength: cfg.targetLength,
    centerXZ: true,
  });

  // Textured single-mesh GLBs (Bus, Ambulance) keep their baked diffuse texture with glossy clearcoat!
  if (cfg.textured && parts.length > 0) {
    const geos = parts.map((p) => p.geometry);
    const merged = mergeBufferGeometries(geos);
    const srcMat = parts[0].material;
    const texMat = new THREE.MeshPhysicalMaterial({
      map: srcMat?.map || null,
      color: srcMat?.color ? srcMat.color.clone() : new THREE.Color(0xffffff),
      roughness: 0.28,
      metalness: 0.18,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.55,
    });
    return {
      paintGeo: merged,
      detailGeo: null,
      glassGeo: null,
      headGeo: null,
      tailGeo: null,
      strobeGeo: null,
      texturedMat: texMat,
      paintable: false,
      halfLen: size.z * 0.5,
      halfW: size.x * 0.5,
      height: size.y,
      lightY: size.y * 0.28,
      frontZ: size.z * 0.498,
      rearZ: -size.z * 0.498,
      lightSpan: size.x * 0.36,
    };
  }

  const paintParts = [];
  const glassParts = [];
  const headParts = [];
  const tailParts = [];
  const strobeParts = [];
  const detailParts = [];

  for (const p of parts) {
    const mn = p.matName || '';
    if (cfg.headMats && cfg.headMats.includes(mn)) {
      headParts.push(p);
    } else if (cfg.tailMats && cfg.tailMats.includes(mn)) {
      tailParts.push(p);
    } else if (cfg.strobeMats && cfg.strobeMats.includes(mn)) {
      strobeParts.push(p);
    } else if (cfg.glassMats && cfg.glassMats.includes(mn)) {
      glassParts.push(p);
    } else if (cfg.paintable && cfg.paintMats && cfg.paintMats.includes(mn)) {
      paintParts.push(p);
    } else {
      detailParts.push(p);
    }
  }

  const paintGeo = paintParts.length > 0 ? mergeBufferGeometries(paintParts.map((p) => p.geometry)) : null;
  const glassGeo = glassParts.length > 0 ? mergeBufferGeometries(glassParts.map((p) => p.geometry)) : null;
  const headGeo = headParts.length > 0 ? mergeBufferGeometries(headParts.map((p) => p.geometry)) : null;
  const tailGeo = tailParts.length > 0 ? mergeBufferGeometries(tailParts.map((p) => p.geometry)) : null;
  const strobeGeo = strobeParts.length > 0 ? mergeBufferGeometries(strobeParts.map((p) => p.geometry)) : null;

  // For non-paintable multi-part vehicles (police, taxi, firetruck), merge glossy shell parts with baked vertex colors!
  let detailGeo = null;
  if (detailParts.length > 0) {
    detailGeo = mergeColoredParts(detailParts, {
      colorOverrideFn: (part) => {
        const mn = part.matName || '';
        // Give taxi rich Mediterranean amber-gold & crisp darker tires
        if (type === 'taxi' && mn === 'Yellow') return 0xf2b52c;
        if (mn === 'Black' || mn === '1A1A1A') return 0x1a1d22;
        if (mn === 'Grey' || mn === '455A64') return 0x8f9aa6; // Metallic alloy rims & trim!
        return null;
      },
    });
  }

  // If non-paintable and paintGeo is null, use detailGeo as the glossy body!
  const finalPaintGeo = paintGeo || (!cfg.paintable ? detailGeo : null);
  const finalDetailGeo = paintGeo ? detailGeo : null;

  return {
    paintGeo: finalPaintGeo,
    detailGeo: finalDetailGeo,
    glassGeo,
    headGeo,
    tailGeo,
    strobeGeo,
    texturedMat: null,
    paintable: cfg.paintable && Boolean(paintGeo),
    usesVertexColorBody: !paintGeo && Boolean(finalPaintGeo),
    halfLen: size.z * 0.5,
    halfW: size.x * 0.5,
    height: size.y,
    lightY: clamp(size.y * 0.42, 0.50, 0.92),
    frontZ: size.z * 0.496,
    rearZ: -size.z * 0.496,
    lightSpan: size.x * 0.36,
  };
}

/** Soft translucent headlight beam texture projected flat on the road ahead of cars at night */
function createHeadlightConeTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  for (const cx of [40, 88]) {
    const g = ctx.createRadialGradient(cx, 124, 2, cx, 72, 66);
    g.addColorStop(0.0, 'rgba(255, 252, 232, 0.82)');
    g.addColorStop(0.32, 'rgba(255, 244, 206, 0.34)');
    g.addColorStop(1.0, 'rgba(255, 240, 185, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function computeCumLen(pts) {
  const cum = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].z - pts[i - 1].z);
    cum.push(total);
  }
  return { cum, total };
}

function slicePolyline(pts, cum, dStart, dEnd) {
  const out = [];
  const sampleAt = (d) => {
    if (d <= 0) return { ...pts[0] };
    const last = cum.length - 1;
    if (d >= cum[last]) return { ...pts[last] };
    for (let i = 0; i < last; i++) {
      if (d >= cum[i] && d <= cum[i + 1]) {
        const seg = Math.max(1e-5, cum[i + 1] - cum[i]);
        const t = (d - cum[i]) / seg;
        return {
          x: pts[i].x + (pts[i + 1].x - pts[i].x) * t,
          y: pts[i].y + (pts[i + 1].y - pts[i].y) * t,
          z: pts[i].z + (pts[i + 1].z - pts[i].z) * t,
        };
      }
    }
    return { ...pts[last] };
  };

  out.push(sampleAt(dStart));
  for (let i = 1; i < pts.length - 1; i++) {
    if (cum[i] > dStart + 0.4 && cum[i] < dEnd - 0.4) {
      out.push({ ...pts[i] });
    }
  }
  out.push(sampleAt(dEnd));
  return out;
}

function samplePath(pts, cum, d) {
  const last = pts.length - 1;
  const total = cum[last];
  const dc = clamp(d, 0, total);
  let idx = 0;
  while (idx < last - 1 && cum[idx + 1] < dc) idx++;
  const segLen = Math.max(1e-5, cum[idx + 1] - cum[idx]);
  const t = clamp((dc - cum[idx]) / segLen, 0, 1);
  const a = pts[idx];
  const b = pts[idx + 1];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const inv = 1 / (Math.hypot(dx, dy, dz) || 1);
  return {
    x: a.x + dx * t,
    y: a.y + dy * t,
    z: a.z + dz * t,
    tx: dx * inv,
    ty: dy * inv,
    tz: dz * inv,
  };
}

function buildConnectorPolyline(fromLane, toLane, node) {
  const p0 = fromLane.points[fromLane.points.length - 1];
  const p1 = toLane.points[0];

  if (node.isRoundabout) {
    const rIn = node.roundaboutRadius - 7.8;
    const rOut = node.roundaboutRadius + 1.2;
    const rMid = (rIn + rOut) * 0.5;
    const laneOffset = node.roundaboutRadius >= 20 ? (fromLane.laneIdx === 0 ? -1.45 : 1.55) : 0.0;
    const rRing = clamp(rMid + laneOffset, rIn + 1.6, rOut - 1.6);

    const a0 = Math.atan2(p0.z - node.z, p0.x - node.x);
    const a1 = Math.atan2(p1.z - node.z, p1.x - node.x);

    let delta = a1 - a0;
    while (delta > -0.18) delta -= Math.PI * 2;
    while (delta < -Math.PI * 2 - 0.18) delta += Math.PI * 2;

    const steps = Math.max(6, Math.ceil(Math.abs(delta) / 0.24));
    const pts = [{ ...p0 }];
    for (let i = 1; i < steps; i++) {
      const u = i / steps;
      const a = a0 + delta * u;
      const edgeBlend = Math.min(u * 4.5, (1 - u) * 4.5, 1.0);
      const rEntry = Math.hypot(p0.x - node.x, p0.z - node.z);
      const rExit = Math.hypot(p1.x - node.x, p1.z - node.z);
      const rEnd = u < 0.5 ? rEntry : rExit;
      const r = rEnd + (rRing - rEnd) * edgeBlend;
      pts.push({
        x: node.x + Math.cos(a) * r,
        y: p0.y + (p1.y - p0.y) * u,
        z: node.z + Math.sin(a) * r,
      });
    }
    pts.push({ ...p1 });
    const { cum, total } = computeCumLen(pts);
    return { points: pts, cum, length: total, isRoundaboutArc: true, nodeId: node.id };
  }

  const t0 = fromLane.endTangent;
  const t1 = toLane.startTangent;
  const chord = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  const handle = clamp(chord * 0.42, 1.5, 10.5);

  const c0x = p0.x + t0.x * handle;
  const c0z = p0.z + t0.z * handle;
  const c1x = p1.x - t1.x * handle;
  const c1z = p1.z - t1.z * handle;

  const segs = chord < 6 ? 4 : 9;
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const om = 1 - u;
    const x = om * om * om * p0.x + 3 * om * om * u * c0x + 3 * om * u * u * c1x + u * u * u * p1.x;
    const z = om * om * om * p0.z + 3 * om * om * u * c0z + 3 * om * u * u * c1z + u * u * u * p1.z;
    const y = p0.y + (p1.y - p0.y) * u;
    pts.push({ x, y, z });
  }
  const { cum, total } = computeCumLen(pts);
  return { points: pts, cum, length: total, isRoundaboutArc: false, nodeId: node.id };
}

export class VehicleSystem {
  constructor(cityData, materials, trafficSignals, propsData, assets = null) {
    this.cityData = cityData;
    this.materials = materials;
    this.signals = trafficSignals;
    this.busShelters = propsData?.busShelters || [];
    this.assets = assets;
    this.group = new THREE.Group();
    this.group.name = 'Vehicles';

    this.rng = createRNG(20260202);
    this.lanes = [];
    this.lanesByFromNode = new Map();
    this.connectorCache = new Map();

    this.vehicles = [];
    this.sandboxPool = {}; // type -> pre-allocated hidden vehicle for instant Free Mode spawning!
    this.spatialGrid = new Map();
    this.junctionOccupants = new Map();
    this.cellSize = 14;
    this.elapsed = 0;

    this._buildTrafficGraph();
    this._spawnVehicles();
    this._buildInstancedMeshes();
    this._syncInstances(0);
  }

  _buildTrafficGraph() {
    const { roadGraph } = this.cityData;
    const nodeMaxHW = new Map();
    for (const n of roadGraph.nodes) nodeMaxHW.set(n.id, 4.0);
    for (const e of roadGraph.edges) {
      nodeMaxHW.set(e.from, Math.max(nodeMaxHW.get(e.from), e.halfWidth));
      nodeMaxHW.set(e.to, Math.max(nodeMaxHW.get(e.to), e.halfWidth));
    }

    for (const edge of roadGraph.edges) {
      for (let li = 0; li < edge.lanes.length; li++) {
        const raw = edge.lanes[li];
        const fromNode = roadGraph.nodesMap.get(raw.fromNode);
        const toNode = roadGraph.nodesMap.get(raw.toNode);
        if (!fromNode || !toNode) continue;
        if (
          fromNode.type === 'endpoint' ||
          toNode.type === 'endpoint' ||
          fromNode.id === 'w2_zm180' ||
          toNode.id === 'w2_zm180'
        ) {
          continue;
        }

        const { cum, total } = computeCumLen(raw.points);
        if (total < 8) continue;

        const getTrim = (node, isEnd) => {
          if (node.type === 'bridge') return 0.0;
          if (node.isRoundabout) return node.roundaboutRadius + 2.2;
          if (node.type === 'curve') return 3.2;
          if (isEnd && node.hasTrafficLight) return nodeMaxHW.get(node.id) + 5.1;
          return nodeMaxHW.get(node.id) + 3.0;
        };

        let trimStart = getTrim(fromNode, false);
        let trimEnd = getTrim(toNode, true);
        if (trimStart + trimEnd > total - 6.0) {
          const scale = (total - 6.0) / Math.max(0.1, trimStart + trimEnd);
          trimStart *= scale;
          trimEnd *= scale;
        }

        const trimmedPts = slicePolyline(raw.points, cum, trimStart, total - trimEnd);
        const { cum: tCum, total: tLen } = computeCumLen(trimmedPts);

        const p0 = trimmedPts[0], p1 = trimmedPts[1];
        const sLen = Math.hypot(p1.x - p0.x, p1.z - p0.z) || 1;
        const startTangent = { x: (p1.x - p0.x) / sLen, z: (p1.z - p0.z) / sLen };

        const pe0 = trimmedPts[trimmedPts.length - 2], pe1 = trimmedPts[trimmedPts.length - 1];
        const eLen = Math.hypot(pe1.x - pe0.x, pe1.z - pe0.z) || 1;
        const endTangent = { x: (pe1.x - pe0.x) / eLen, z: (pe1.z - pe0.z) / eLen };

        const approachAxis = Math.abs(endTangent.z) >= Math.abs(endTangent.x) ? 'NS' : 'EW';
        const laneIdx = raw.id.endsWith('_1') ? 1 : 0;

        const lane = {
          id: raw.id,
          edgeId: edge.id,
          edgeName: edge.name,
          roadClass: edge.roadClass,
          isBridge: edge.isHarborBridge || edge.isCanalBridge,
          fromNodeId: fromNode.id,
          toNodeId: toNode.id,
          fromNode,
          toNode,
          laneIdx,
          speedLimit: raw.speedLimit * 0.25,
          points: trimmedPts,
          cum: tCum,
          length: tLen,
          startTangent,
          endTangent,
          approachAxis,
          district: toNode.district,
        };

        this.lanes.push(lane);
        if (!this.lanesByFromNode.has(fromNode.id)) this.lanesByFromNode.set(fromNode.id, []);
        this.lanesByFromNode.get(fromNode.id).push(lane);
      }
    }
  }

  _getConnector(fromLane, toLane) {
    const key = `${fromLane.id}>${toLane.id}`;
    let c = this.connectorCache.get(key);
    if (!c) {
      c = buildConnectorPolyline(fromLane, toLane, fromLane.toNode);
      this.connectorCache.set(key, c);
    }
    return c;
  }

  _pickNextLane(currentLane, vehicle) {
    const node = currentLane.toNode;
    const candidates = this.lanesByFromNode.get(node.id) || [];
    if (candidates.length === 0) return null;

    let valid = candidates.filter((l) => l.edgeId !== currentLane.edgeId);
    if (valid.length === 0) valid = candidates;

    if (vehicle.type === 'bus' || vehicle.type === 'firetruck') {
      const major = valid.filter((l) => l.roadClass === 'boulevard' || l.roadClass === 'avenue' || l.roadClass === 'bridge');
      if (major.length > 0) valid = major;
    } else if (vehicle.type === 'truck') {
      const wide = valid.filter((l) => l.roadClass !== 'cobble');
      if (wide.length > 0) valid = wide;
    }

    let totalW = 0;
    const weights = valid.map((l) => {
      const dot = currentLane.endTangent.x * l.startTangent.x + currentLane.endTangent.z * l.startTangent.z;
      let w = dot > 0.72 ? 4.4 : dot > -0.2 ? 1.8 : 0.7;
      if (l.laneIdx === currentLane.laneIdx) w *= 1.55;
      if (l.roadClass === 'bridge') w *= 2.6;
      if (vehicle.type === 'truck' && (l.district === 'porto' || l.roadClass === 'industrial')) w *= 2.4;
      if (vehicle.type === 'conv' && (l.district === 'ribera' || l.district === 'helios' || l.roadClass === 'scenic' || l.roadClass === 'bridge')) w *= 2.2;
      if (vehicle.type === 'taxi' && (l.district === 'aurelia' || l.district === 'canale' || l.district === 'ribera')) w *= 2.0;
      totalW += w;
      return w;
    });

    let r = this.rng() * totalW;
    for (let i = 0; i < valid.length; i++) {
      r -= weights[i];
      if (r <= 0) return valid[i];
    }
    return valid[valid.length - 1];
  }

  _spawnVehicles() {
    const rng = this.rng;
    this.archetypeGeos = {};
    for (const type of Object.keys(ARCHETYPE_SPECS)) {
      this.archetypeGeos[type] = buildVehicleArchetypeFromGLB(type, this.assets);
    }

    // Rich modern metallic automotive paint palettes!
    const compactCols = [0xf2ece0, 0xc8372d, 0x1e6f8c, 0xd49b2a, 0x2f6b4e, 0x3b4856, 0x8c2f48, 0xb8c4cc];
    const sedanCols   = [0xdce2e8, 0x1e3852, 0x2f3640, 0xe8dfd0, 0x7c222a, 0x1d5d63, 0x1c2128, 0xa89a84];
    const convCols    = [0xd92626, 0xf8f4ec, 0x12b8bd, 0xf2b524, 0x1d4e9e, 0xe85a2a, 0x258a58];
    const truckCols   = [0xe68422, 0xc94228, 0x2b5c82, 0x456e52, 0xd49c24, 0x62707a];

    let vSeq = 1;
    const spawnedPositions = [];
    const isClear = (x, z, minSep) => {
      for (let i = 0; i < spawnedPositions.length; i++) {
        if (Math.hypot(x - spawnedPositions[i].x, z - spawnedPositions[i].z) < minSep) return false;
      }
      return true;
    };

    const makeVehicleObj = (opts) => {
      const spec = this.archetypeGeos[opts.type] || this.archetypeGeos.sedan;
      const numId = vSeq++;
      const v = {
        id: opts.id || `veh_${numId}`,
        _numId: numId,
        type: opts.type,
        role: opts.role || 'civilian',
        customName: opts.customName || null,
        missionTag: opts.missionTag || null,
        isPolice: opts.type === 'police',
        isEmergency: opts.type === 'police' || opts.type === 'ambulance' || opts.type === 'firetruck',
        isTaxi: opts.type === 'taxi',
        isBus: opts.type === 'bus',
        isParked: Boolean(opts.isParked),
        aiControlled: !opts.isParked && !opts.hidden,
        playerControlled: false,
        policePursuit: false,
        sirenActive: false,
        occupied: !opts.isParked && !opts.hidden,
        hidden: Boolean(opts.hidden),
        destroyed: false,
        hp: opts.maxHp || 100,
        maxHp: opts.maxHp || 100,
        burnFuse: 0,
        knockVx: 0,
        knockVz: 0,
        knockTimer: 0,
        velY: 0,
        airborne: false,
        color: opts.color,
        halfLength: spec.halfLen,
        halfWidth: spec.halfW,
        height: spec.height,
        radius: Math.hypot(spec.halfLen, spec.halfW),

        position: new THREE.Vector3(opts.x, opts.y, opts.z),
        velocity: new THREE.Vector3(),
        heading: opts.heading || 0,
        pitch: 0,
        roll: 0,
        speed: opts.isParked ? 0 : opts.initSpeed || 6.0,
        maxSpeed: opts.maxSpeed || 12.8,
        braking: 0,
        turnSignal: 0,
        stallTimer: 0,
        ghostClearTimer: 0,
        dodgeOffset: 0,
        busStopTimer: 0,
        lastBusStopIdx: -1,

        mode: 'lane',
        lane: opts.lane || null,
        nextLane: null,
        connector: null,
        dist: opts.dist || 0,

        getEnterPoint() {
          const leftX = Math.cos(this.heading);
          const leftZ = -Math.sin(this.heading);
          return new THREE.Vector3(
            this.position.x + leftX * (this.halfWidth + 0.85),
            this.position.y,
            this.position.z + leftZ * (this.halfWidth + 0.85)
          );
        },
        takeControl() {
          this.aiControlled = false;
          this.policePursuit = false;
          this.playerControlled = true;
          this.isParked = false;
          this.occupied = true;
          this.knockTimer = 0;
          this.braking = 0;
          this.stallTimer = 0;
          this.ghostClearTimer = 0;
        },
        releaseControl() {
          this.aiControlled = false;
          this.playerControlled = false;
          this.isParked = true;
          this.occupied = false;
          this.sirenActive = false;
          this.speed = 0;
        },
      };
      return v;
    };

    // 1. Active Moving Traffic Vehicles across all districts (balanced density for smooth flow + 60 FPS!)
    const targetQuotas = [
      { type: 'bus',       count: 6,  role: 'transit' },
      { type: 'police',    count: 9,  role: 'police' },
      { type: 'ambulance', count: 3,  role: 'emergency' },
      { type: 'taxi',      count: 15, role: 'taxi' },
      { type: 'truck',     count: 12, role: 'cargo' },
      { type: 'conv',      count: 15, role: 'civilian' },
      { type: 'sedan',     count: 28, role: 'civilian' },
      { type: 'compact',   count: 24, role: 'civilian' },
    ];

    for (const q of targetQuotas) {
      let placed = 0;
      let attempts = 0;
      while (placed < q.count && attempts < 450) {
        attempts++;
        const lane = pick(rng, this.lanes);
        if (lane.length < 18) continue;

        if (q.type === 'bus' && lane.roadClass !== 'boulevard' && lane.roadClass !== 'avenue' && lane.roadClass !== 'bridge') continue;
        if (q.type === 'truck' && lane.roadClass === 'cobble') continue;
        if (q.type === 'truck' && placed < 6 && lane.district !== 'porto' && lane.roadClass !== 'industrial' && lane.roadClass !== 'boulevard') continue;
        if (q.type === 'conv' && placed < 7 && lane.district !== 'ribera' && lane.district !== 'helios' && !lane.isBridge) continue;
        if (q.type === 'taxi' && placed < 8 && lane.district !== 'aurelia' && lane.district !== 'canale' && lane.district !== 'ribera') continue;

        const dist = randRange(rng, 4.0, lane.length - 6.0);
        const s = samplePath(lane.points, lane.cum, dist);
        if (!isClear(s.x, s.z, 19.0)) continue;

        let color = 0xffffff;
        let maxSpd = lane.speedLimit * randRange(rng, 0.90, 1.12);
        if (q.type === 'compact') color = pick(rng, compactCols);
        else if (q.type === 'sedan') color = pick(rng, sedanCols);
        else if (q.type === 'conv') { color = pick(rng, convCols); maxSpd *= 1.10; }
        else if (q.type === 'taxi') color = 0xf2b52c;
        else if (q.type === 'police') color = 0xf2f6fa;
        else if (q.type === 'truck') { color = pick(rng, truckCols); maxSpd *= 0.82; }
        else if (q.type === 'bus') { color = 0xffffff; maxSpd *= 0.80; }
        else if (q.type === 'ambulance') { color = 0xffffff; maxSpd *= 1.02; }

        const v = makeVehicleObj({
          type: q.type,
          role: q.role,
          isParked: false,
          color,
          x: s.x,
          y: s.y,
          z: s.z,
          heading: Math.atan2(s.tx, s.tz),
          initSpeed: maxSpd * 0.72,
          maxSpeed: maxSpd,
          lane,
          dist,
        });
        v.nextLane = this._pickNextLane(lane, v);
        this.vehicles.push(v);
        spawnedPositions.push({ x: s.x, z: s.z });
        placed++;
      }
    }

    // 2. Off-Road Parked Vehicles (Zero Lane Blocking!)
    const parkingSpots = [
      { x: 274, z: 374, yaw: Math.PI * 0.5, type: 'conv' },
      { x: 282, z: 379, yaw: -0.35, type: 'sedan' },
      { x: 287, z: 373, yaw: 0.4, type: 'compact' },
      { x: 332, z: 126, yaw: 0, type: 'truck' },
      { x: 342, z: 126, yaw: 0, type: 'truck' },
      { x: 382, z: 126, yaw: Math.PI, type: 'truck' },
      { x: 332, z: 196, yaw: Math.PI * 0.5, type: 'truck' },
      { x: 368, z: 196, yaw: -Math.PI * 0.5, type: 'firetruck' },
      { x: 412, z: 68, yaw: 0, type: 'truck' },
      { x: -12, z: 136.5, yaw: Math.PI * 0.5, type: 'sedan' },
      { x: -2, z: 136.5, yaw: Math.PI * 0.5, type: 'conv' },
      { x: 18, z: 136.5, yaw: Math.PI * 0.5, type: 'taxi' },
      { x: 28, z: 136.5, yaw: Math.PI * 0.5, type: 'compact' },
      { x: 64, z: 136.5, yaw: -Math.PI * 0.5, type: 'sedan' },
      { x: 74, z: 136.5, yaw: -Math.PI * 0.5, type: 'conv' },
      { x: 136, z: 136.5, yaw: Math.PI * 0.5, type: 'police' },
      { x: 146, z: 136.5, yaw: Math.PI * 0.5, type: 'ambulance' },
      { x: 180, z: 136.5, yaw: -Math.PI * 0.5, type: 'sedan' },
      { x: -175, z: 134.8, yaw: Math.PI * 0.5, type: 'conv' },
      { x: -222, z: 134.8, yaw: Math.PI * 0.5, type: 'compact' },
      { x: -286, z: 134.8, yaw: -Math.PI * 0.5, type: 'conv' },
      { x: -318, z: 134.8, yaw: -Math.PI * 0.5, type: 'compact' },
      { x: 82, z: -266, yaw: 0.2, type: 'sedan' },
      { x: 148, z: -266, yaw: -0.2, type: 'conv' },
      { x: -232, z: -158, yaw: Math.PI * 0.5, type: 'compact' },
    ];

    for (const sp of parkingSpots) {
      if (this.cityData.roadGraph.overlapsRoad(sp.x, sp.z, 0.2)) continue;
      const surf = this.cityData.getSurfaceAt(sp.x, sp.z);
      if (surf.y < 2.2) continue;
      let hitBld = false;
      for (let i = 0; i < this.cityData.colliders.length; i++) {
        const c = this.cityData.colliders[i];
        if (sp.x > c.minX - 2.6 && sp.x < c.maxX + 2.6 && sp.z > c.minZ - 2.6 && sp.z < c.maxZ + 2.6) {
          hitBld = true;
          break;
        }
      }
      if (hitBld) continue;

      let color = pick(rng, compactCols);
      if (sp.type === 'sedan') color = pick(rng, sedanCols);
      else if (sp.type === 'conv') color = pick(rng, convCols);
      else if (sp.type === 'truck') color = pick(rng, truckCols);
      else if (sp.type === 'taxi') color = 0xf2b52c;
      else if (sp.type === 'police' || sp.type === 'ambulance' || sp.type === 'firetruck') color = 0xffffff;

      this.vehicles.push(makeVehicleObj({
        type: sp.type,
        role: sp.type === 'police' ? 'police' : sp.type === 'taxi' ? 'taxi' : 'parked',
        isParked: true,
        color,
        x: sp.x,
        y: surf.y + 0.02,
        z: sp.z,
        heading: sp.yaw,
      }));
    }

    // 3. Signature Starter Getaway Car (Cherry-Red Metallic Riviera Spider GT right ahead of spawn!)
    const starterY = this.cityData.getSurfaceAt(59.5, 24.4).y + 0.02;
    this.starterCar = makeVehicleObj({
      id: 'starter_roadster',
      type: 'conv',
      role: 'starter',
      customName: 'Riviera Spider GT',
      isParked: true,
      color: 0xd91e26,
      x: 59.5,
      y: starterY,
      z: 24.4,
      heading: Math.PI * 0.5,
      maxHp: 140,
    });
    this.vehicles.push(this.starterCar);

    // 4. Pre-allocated Mission Vehicles
    this.missionVehicles = {
      courier: makeVehicleObj({
        id: 'mission_courier', type: 'sedan', role: 'mission', missionTag: 'courier',
        customName: 'Directorate Gold Sedan', isParked: true, hidden: true, color: 0xf4c430,
        x: 0, y: -500, z: 0, maxHp: 140,
      }),
      hyper: makeVehicleObj({
        id: 'mission_hyper', type: 'conv', role: 'mission', missionTag: 'hyper',
        customName: 'Solmara V12 Prototype', isParked: true, hidden: true, color: 0x00e0d4,
        x: 0, y: -500, z: 0, maxHp: 150,
      }),
      van1: makeVehicleObj({
        id: 'mission_van_1', type: 'truck', role: 'mission', missionTag: 'signal_van',
        customName: 'Signal Relay Truck', isParked: true, hidden: true, color: 0x263442,
        x: 0, y: -500, z: 0, maxHp: 110,
      }),
      van2: makeVehicleObj({
        id: 'mission_van_2', type: 'truck', role: 'mission', missionTag: 'signal_van',
        customName: 'Signal Relay Truck', isParked: true, hidden: true, color: 0x263442,
        x: 0, y: -500, z: 0, maxHp: 110,
      }),
      van3: makeVehicleObj({
        id: 'mission_van_3', type: 'truck', role: 'mission', missionTag: 'signal_van',
        customName: 'Signal Relay Truck', isParked: true, hidden: true, color: 0x263442,
        x: 0, y: -500, z: 0, maxHp: 110,
      }),
    };
    Object.values(this.missionVehicles).forEach((mv) => this.vehicles.push(mv));

    // 5. Pre-allocated Free Mode Sandbox Vehicle Pool (2 slots per vehicle class so player can spawn ANY car anywhere!)
    const sandboxDefs = [
      { key: 'hyper',     type: 'conv',      missionTag: 'hyper', name: 'Solmara V12 Prototype', color: 0x00e5d8, maxHp: 180 },
      { key: 'conv',      type: 'conv',      missionTag: null,    name: 'Riviera Spider GT',     color: 0xe02424, maxHp: 150 },
      { key: 'sedan',     type: 'sedan',     missionTag: null,    name: 'Aurelia Saloon',        color: 0x1d4e89, maxHp: 140 },
      { key: 'compact',   type: 'compact',   missionTag: null,    name: 'Coastal Urban SUV',     color: 0xf0ece1, maxHp: 150 },
      { key: 'taxi',      type: 'taxi',      missionTag: null,    name: 'Solmara Taxi',          color: 0xf2b52c, maxHp: 130 },
      { key: 'police',    type: 'police',    missionTag: null,    name: 'Policia Interceptor',   color: 0xffffff, maxHp: 170 },
      { key: 'ambulance', type: 'ambulance', missionTag: null,    name: 'Solmara Med-Response',  color: 0xffffff, maxHp: 180 },
      { key: 'truck',     type: 'truck',     missionTag: null,    name: 'Porto Heavy Hauler',    color: 0xe68422, maxHp: 220 },
      { key: 'firetruck', type: 'firetruck', missionTag: null,    name: 'Solmara Fire Engine',   color: 0xffffff, maxHp: 260 },
      { key: 'bus',       type: 'bus',       missionTag: null,    name: 'Solmara Transit Bus',   color: 0xffffff, maxHp: 260 },
    ];
    for (const sd of sandboxDefs) {
      this.sandboxPool[sd.key] = [];
      for (let slot = 0; slot < 2; slot++) {
        const sv = makeVehicleObj({
          id: `sandbox_${sd.key}_${slot}`,
          type: sd.type,
          role: 'sandbox',
          missionTag: sd.missionTag,
          customName: sd.name,
          isParked: true,
          hidden: true,
          color: sd.color,
          x: 0, y: -500, z: 0,
          maxHp: sd.maxHp,
        });
        this.sandboxPool[sd.key].push(sv);
        this.vehicles.push(sv);
      }
    }
    this._sandboxCursor = {};
  }

  /** Instant O(1) Free Mode vehicle spawner — places requested vehicle right at (x, y, z) */
  spawnSandboxVehicle(key, x, y, z, heading, colorOverride = null) {
    const slots = this.sandboxPool[key];
    if (!slots || slots.length === 0) return null;
    const idx = (this._sandboxCursor[key] || 0) % slots.length;
    this._sandboxCursor[key] = idx + 1;
    const v = slots[idx];
    v.hidden = false;
    v.destroyed = false;
    v.hp = v.maxHp;
    v.burnFuse = 0;
    v.isParked = true;
    v.aiControlled = false;
    v.playerControlled = false;
    v.policePursuit = false;
    v.sirenActive = false;
    v.speed = 0;
    v.pitch = 0;
    v.roll = 0;
    v.velY = 0;
    v.airborne = false;
    v.position.set(x, y + 0.04, z);
    v.heading = heading;
    if (colorOverride !== null && this.archetypeGeos[v.type]?.paintable) {
      this.setVehicleColor(v, colorOverride);
    }
    return v;
  }

  _buildInstancedMeshes() {
    this.meshBuckets = {};

    // Glossy Automotive Clearcoat Metallic Paint (tinted per-instance via setColorAt!)
    const paintBodyMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.22,
      metalness: 0.48,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.95,
    });

    // Glossy Clearcoat Body for Multi-Color Baked Vehicles (Police, Taxi, Firetruck)
    const vertexColorBodyMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.24,
      metalness: 0.36,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.75,
    });

    // Trim, Tires, Alloy Rims, Bumpers & Grilles
    const detailMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.52,
      metalness: 0.38,
      envMapIntensity: 1.15,
    });

    // Sleek Dark Reflective Automotive Glass
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0e1924,
      roughness: 0.06,
      metalness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 2.25,
    });

    // HDR Emissive Headlight & Brake Taillight Materials (bloom cleanly at night!)
    const hdrLampMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });

    for (const k of Object.keys(ARCHETYPE_SPECS)) {
      const list = this.vehicles.filter((v) => v.type === k);
      if (list.length === 0) continue;
      const spec = this.archetypeGeos[k];

      const bodyMat = spec.texturedMat
        ? spec.texturedMat
        : spec.paintable
          ? paintBodyMat
          : vertexColorBodyMat;

      const bMesh = new THREE.InstancedMesh(spec.paintGeo, bodyMat, list.length);
      bMesh.castShadow = true;
      bMesh.receiveShadow = true;
      bMesh.frustumCulled = false;

      let dMesh = null;
      if (spec.detailGeo) {
        dMesh = new THREE.InstancedMesh(spec.detailGeo, detailMat, list.length);
        dMesh.castShadow = false; // Main body bMesh casts the full vehicle shadow; saves ~160k shadow-pass tris!
        dMesh.receiveShadow = true;
        dMesh.frustumCulled = false;
      }

      let gMesh = null;
      if (spec.glassGeo) {
        gMesh = new THREE.InstancedMesh(spec.glassGeo, glassMat, list.length);
        gMesh.frustumCulled = false;
      }

      let hlMesh = null;
      if (spec.headGeo) {
        hlMesh = new THREE.InstancedMesh(spec.headGeo, hdrLampMat, list.length);
        hlMesh.frustumCulled = false;
      }

      let tlMesh = null;
      if (spec.tailGeo) {
        tlMesh = new THREE.InstancedMesh(spec.tailGeo, hdrLampMat, list.length);
        tlMesh.frustumCulled = false;
      }

      let strobeMesh = null;
      if (spec.strobeGeo) {
        strobeMesh = new THREE.InstancedMesh(spec.strobeGeo, hdrLampMat, list.length);
        strobeMesh.frustumCulled = false;
      }

      list.forEach((v, i) => {
        v._bucketKey = k;
        v._bucketIdx = i;
        if (spec.paintable) {
          _col.setHex(v.color);
          bMesh.setColorAt(i, _col);
        }
      });
      if (spec.paintable && bMesh.instanceColor) bMesh.instanceColor.needsUpdate = true;

      this.group.add(bMesh);
      if (dMesh) this.group.add(dMesh);
      if (gMesh) this.group.add(gMesh);
      if (hlMesh) this.group.add(hlMesh);
      if (tlMesh) this.group.add(tlMesh);
      if (strobeMesh) this.group.add(strobeMesh);

      this.meshBuckets[k] = { list, spec, bMesh, dMesh, gMesh, hlMesh, tlMesh, strobeMesh };
    }

    // Police & Emergency Flashing Strobe Bars (red/blue HDR strobes that bloom vividly!)
    this.policeCars = this.vehicles.filter((v) => v.isPolice);
    this.emergencyCars = this.vehicles.filter((v) => v.isEmergency);
    if (this.emergencyCars.length > 0) {
      const barGeo = new THREE.BoxGeometry(0.42, 0.14, 0.22);
      const barMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
      this.policeBarMesh = new THREE.InstancedMesh(barGeo, barMat, this.emergencyCars.length * 2);
      this.policeBarMesh.frustumCulled = false;
      this.group.add(this.policeBarMesh);
    }

    // Fallback Headlight & Taillight Lens Pairs ONLY for vehicles without dedicated GLB lamp meshes (bus, truck, ambulance, firetruck)
    this.lampVehicles = this.vehicles.filter((v) => !this.archetypeGeos[v.type]?.headGeo);
    if (this.lampVehicles.length > 0) {
      const lampGeo = new THREE.BoxGeometry(0.32, 0.16, 0.08);
      this.headlightInst = new THREE.InstancedMesh(lampGeo, hdrLampMat, this.lampVehicles.length * 2);
      this.taillightInst = new THREE.InstancedMesh(lampGeo, hdrLampMat, this.lampVehicles.length * 2);
      this.headlightInst.frustumCulled = false;
      this.taillightInst.frustumCulled = false;
      this.group.add(this.headlightInst, this.taillightInst);
    }

    // Additive Headlight Ground-Projection Road Beams at Dusk/Night (1 draw call!)
    const total = this.vehicles.length;
    const coneTex = createHeadlightConeTexture();
    const coneGeo = new THREE.PlaneGeometry(4.6, 15.5);
    coneGeo.rotateX(-Math.PI * 0.5);
    coneGeo.translate(0, 0.12, 8.2);
    this.beamMat = new THREE.MeshBasicMaterial({
      map: coneTex,
      color: 0xfff5dc,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.beamInst = new THREE.InstancedMesh(coneGeo, this.beamMat, total);
    this.beamInst.frustumCulled = false;
    this.group.add(this.beamInst);

    // Ruby Red Brake/Taillight Road-Glow Wash at Dusk/Night (soft radial fade — zero visible quad edge!)
    const tailWashTex = (() => {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(64, 48, 2, 64, 56, 54);
      g.addColorStop(0.0, 'rgba(255, 68, 48, 0.85)');
      g.addColorStop(0.45, 'rgba(255, 36, 24, 0.35)');
      g.addColorStop(0.82, 'rgba(220, 18, 12, 0.0)');
      g.addColorStop(1.0, 'rgba(220, 18, 12, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    const tailWashGeo = new THREE.PlaneGeometry(3.4, 4.2);
    tailWashGeo.rotateX(-Math.PI * 0.5);
    tailWashGeo.translate(0, 0.11, -3.2);
    this.tailWashMat = new THREE.MeshBasicMaterial({
      map: tailWashTex,
      color: 0xff3022,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.tailWashInst = new THREE.InstancedMesh(tailWashGeo, this.tailWashMat, total);
    this.tailWashInst.frustumCulled = false;
    this.group.add(this.tailWashInst);
  }

  /** Instant O(1) repaint helper for Costa Auto Bay Garages, Free Mode, or scorched wrecks */
  setVehicleColor(v, hexColor) {
    v.color = hexColor;
    const bucket = this.meshBuckets[v._bucketKey];
    if (bucket && bucket.spec.paintable && v._bucketIdx !== undefined) {
      _col.setHex(hexColor);
      bucket.bMesh.setColorAt(v._bucketIdx, _col);
      if (bucket.bMesh.instanceColor) bucket.bMesh.instanceColor.needsUpdate = true;
    }
  }

  _rebuildSpatialGrid() {
    this.spatialGrid.clear();
    const cs = this.cellSize;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.hidden) continue;
      const cx = Math.floor(v.position.x / cs);
      const cz = Math.floor(v.position.z / cs);
      const key = (cx + 1024) * 2048 + (cz + 1024);
      let cell = this.spatialGrid.get(key);
      if (!cell) {
        cell = [];
        this.spatialGrid.set(key, cell);
      }
      cell.push(v);
    }
  }

  queryNearbyVehicles(x, z, radius, outList = []) {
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
          const v = cell[i];
          const dx = v.position.x - x;
          const dz = v.position.z - z;
          if (dx * dx + dz * dz <= rSq) outList.push(v);
        }
      }
    }
    return outList;
  }

  _sampleAhead(v, aheadDist) {
    let rem = aheadDist;
    if (v.mode === 'lane') {
      const leftOnLane = v.lane.length - v.dist;
      if (rem <= leftOnLane) return samplePath(v.lane.points, v.lane.cum, v.dist + rem);
      rem -= leftOnLane;
      if (!v.nextLane) return samplePath(v.lane.points, v.lane.cum, v.lane.length);
      const conn = this._getConnector(v.lane, v.nextLane);
      if (rem <= conn.length) return samplePath(conn.points, conn.cum, rem);
      rem -= conn.length;
      return samplePath(v.nextLane.points, v.nextLane.cum, Math.min(rem, v.nextLane.length));
    } else {
      const leftOnConn = v.connector.length - v.dist;
      if (rem <= leftOnConn) return samplePath(v.connector.points, v.connector.cum, v.dist + rem);
      rem -= leftOnConn;
      if (v.nextLane) return samplePath(v.nextLane.points, v.nextLane.cum, Math.min(rem, v.nextLane.length));
      return samplePath(v.connector.points, v.connector.cum, v.connector.length);
    }
  }

  update(dt, dayState, pedestrianSystem = null) {
    const step = Math.min(dt, 0.05);
    this.elapsed += step;
    this._rebuildSpatialGrid();

    // Only actively MOVING, non-stalled vehicles can hold an unsignalized junction lock!
    this.junctionOccupants.clear();
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (!v.hidden && v.aiControlled && v.mode === 'connector' && v.connector && !v.connector.isRoundaboutArc) {
        if (v.speed > 1.2 && v.stallTimer < 2.0) {
          const nid = v.connector.nodeId;
          if (!this.junctionOccupants.has(nid)) this.junctionOccupants.set(nid, v);
        }
      }
    }

    const nearVeh = [];
    const nearPed = [];

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.hidden) continue;

      if (v.knockTimer > 0 && !v.playerControlled && !v.policePursuit) {
        v.knockTimer -= step;
        const nx = v.position.x + v.knockVx * step;
        const nz = v.position.z + v.knockVz * step;
        const surf = this.cityData.getSurfaceAt(nx, nz);
        if (surf.y > 1.2 || surf.onBridge) {
          v.position.set(nx, surf.y + 0.02, nz);
        }
        const damp = Math.exp(-4.5 * step);
        v.knockVx *= damp;
        v.knockVz *= damp;
        v.speed = Math.hypot(v.knockVx, v.knockVz);
        v.braking = 1.0;
        continue;
      }

      if (v.destroyed || !v.aiControlled || v.playerControlled || v.policePursuit) continue;

      if (v.ghostClearTimer > 0) v.ghostClearTimer = Math.max(0, v.ghostClearTimer - step);

      const curPath = v.mode === 'lane' ? v.lane : v.connector;
      const distToEnd = curPath.length - v.dist;
      const fwdX = Math.sin(v.heading);
      const fwdZ = Math.cos(v.heading);
      const rx = -fwdZ;
      const rz = fwdX;

      let desiredSpeed = v.maxSpeed;
      let stoppedForSignal = false;
      let blockedByVehicle = false;
      let targetDodge = 0;

      if (v.mode === 'connector') {
        desiredSpeed = Math.min(desiredSpeed, v.connector.isRoundaboutArc ? 8.8 : 8.4);
      } else if (distToEnd < 16 && v.nextLane) {
        const dot = v.lane.endTangent.x * v.nextLane.startTangent.x + v.lane.endTangent.z * v.nextLane.startTangent.z;
        if (dot < 0.65 || v.lane.toNode.isRoundabout) {
          desiredSpeed = Math.min(desiredSpeed, 8.6);
        }
      }

      // 1. Municipal Bus Stops (brief realistic pause, never holds up traffic long!)
      if (v.isBus && v.mode === 'lane') {
        if (v.busStopTimer > 0) {
          v.busStopTimer -= step;
          desiredSpeed = 0;
          stoppedForSignal = true; // Intentional stop
        } else {
          for (let b = 0; b < this.busShelters.length; b++) {
            if (b === v.lastBusStopIdx) continue;
            const sh = this.busShelters[b];
            if (Math.hypot(v.position.x - sh.x, v.position.z - sh.z) < 9.0) {
              v.busStopTimer = 2.6;
              v.lastBusStopIdx = b;
              desiredSpeed = 0;
              stoppedForSignal = true;
              break;
            }
          }
        }
      }

      // 2. Traffic Signal Compliance (clean stop before zebra crosswalk!)
      if (v.mode === 'lane' && v.lane.toNode.hasTrafficLight && distToEnd < 26.0) {
        const sig = this.signals.getVehicleSignal(v.lane.toNodeId, v.lane.approachAxis);
        const stopGap = distToEnd - v.halfLength;
        const mustStop = sig === 'red' || (sig === 'yellow' && stopGap > 4.2);
        if (mustStop && stopGap > -0.6) {
          stoppedForSignal = true;
          const allowed = stopGap <= 0.9 ? 0 : Math.sqrt(Math.max(0, 2 * 4.5 * (stopGap - 0.6)));
          desiredSpeed = Math.min(desiredSpeed, allowed);
        }
      }

      // 2b. Unsignalized Intersection Reservation (skipped if in deadlock-recovery ghostClear!)
      if (
        v.ghostClearTimer <= 0 &&
        v.mode === 'lane' &&
        !v.lane.toNode.hasTrafficLight &&
        !v.lane.toNode.isRoundabout &&
        v.lane.toNode.type !== 'bridge' &&
        v.lane.toNode.type !== 'curve' &&
        distToEnd < 14.0
      ) {
        const occ = this.junctionOccupants.get(v.lane.toNodeId);
        if (occ && occ !== v) {
          const stopGap = distToEnd - v.halfLength;
          if (stopGap > -0.4) {
            const allowed = stopGap <= 1.2 ? 0 : Math.sqrt(Math.max(0, 2 * 4.8 * (stopGap - 1.0)));
            desiredSpeed = Math.min(desiredSpeed, allowed);
            if (allowed < 1.0) blockedByVehicle = true;
          }
        }
      }

      // 3. Vehicle-to-Vehicle Avoidance & Self-Healing Deadlock Prevention!
      this.queryNearbyVehicles(v.position.x, v.position.z, 24, nearVeh);
      const look1 = this._sampleAhead(v, v.halfLength + 3.6);
      const look2 = this._sampleAhead(v, v.halfLength + 8.5);
      const inIntersection = v.mode === 'connector';

      for (let j = 0; j < nearVeh.length; j++) {
        const o = nearVeh[j];
        if (o === v || o.hidden) continue;

        const dx = o.position.x - v.position.x;
        const dz = o.position.z - v.position.z;
        const fwd = dx * fwdX + dz * fwdZ;
        const signedLat = dx * rx + dz * rz;
        const lat = Math.abs(signedLat);
        const minGapSum = v.halfLength + o.halfLength;
        const latLimit = v.halfWidth + o.halfWidth + 0.35;
        const hDot = fwdX * Math.sin(o.heading) + fwdZ * Math.cos(o.heading);

        // Ignore opposing traffic on opposite lanes unless dead-ahead overlap!
        if (hDot < -0.55 && lat > v.halfWidth + o.halfWidth - 0.15) continue;

        // A. Direct forward car-following
        if (fwd > 0.3 && fwd < minGapSum + 16.0 && lat < latLimit) {
          const bumperGap = fwd - minGapSum;
          const isStaticBlocker = (o.isParked || o.destroyed || (!o.aiControlled && !o.playerControlled && o.speed < 0.5));

          // Smoothly swerve around abandoned / parked cars dumped in a road lane!
          if (isStaticBlocker && bumperGap < 11.0) {
            targetDodge = signedLat >= 0 ? -2.4 : 2.4;
            if (Math.abs(v.dodgeOffset) > 1.35) {
              // Already shifted laterally clear of the parked car — keep driving past!
              desiredSpeed = Math.min(desiredSpeed, 6.2);
              continue;
            }
          }

          if (v.ghostClearTimer > 0 && !o.playerControlled) {
            // Self-healing pass-through if ever wedged in a multi-car stalemate!
            desiredSpeed = Math.min(desiredSpeed, 5.5);
            continue;
          }

          if (hDot > 0.25 || bumperGap < 4.5) {
            if (bumperGap < 1.9) {
              desiredSpeed = 0;
              blockedByVehicle = true;
            } else {
              const followSpd = o.speed + (bumperGap - 2.1) * 0.78;
              const safeBrake = Math.sqrt(Math.max(0, 2 * 4.8 * (bumperGap - 1.7)));
              desiredSpeed = Math.min(desiredSpeed, Math.max(0, Math.min(followSpd, safeBrake)));
              if (desiredSpeed < 1.2) blockedByVehicle = true;
            }
          }
        }

        // B. Lookahead path conflict inside turns & roundabouts (strict asymmetric priority -> ZERO mutual deadlock!)
        if (v.ghostClearTimer <= 0 && hDot > -0.45) {
          const d1 = Math.hypot(o.position.x - look1.x, o.position.z - look1.z);
          const d2 = Math.hypot(o.position.x - look2.x, o.position.z - look2.z);
          const conflictR = v.halfWidth + o.halfWidth + 0.95;

          if (d1 < conflictR) {
            const oInRoundabout = o.mode === 'connector' && o.connector?.isRoundaboutArc;
            const vInRoundabout = v.mode === 'connector' && v.connector?.isRoundaboutArc;
            const oMoving = o.speed > 1.0 && o.stallTimer < 2.2;
            const mustYield =
              o.playerControlled ||
              (oInRoundabout && !vInRoundabout && oMoving) ||
              (o.mode === 'connector' && !inIntersection && oMoving) ||
              (o._numId < v._numId && oMoving);

            if (mustYield) {
              desiredSpeed = 0;
              blockedByVehicle = true;
            }
          } else if (d2 < conflictR + 0.5 && inIntersection && o._numId < v._numId && o.speed > 1.5) {
            desiredSpeed = Math.min(desiredSpeed, 4.2);
          }
        }
      }

      // 4. Yield to Pedestrians on Crosswalks Ahead (with brief max wait so no eternal lock!)
      if (pedestrianSystem && v.ghostClearTimer <= 0 && v.stallTimer < 2.6) {
        pedestrianSystem.queryNearby(look1.x, look1.z, 8.5, nearPed);
        for (let p = 0; p < nearPed.length; p++) {
          const ped = nearPed[p];
          const dx = ped.position.x - v.position.x;
          const dz = ped.position.z - v.position.z;
          const fwd = dx * fwdX + dz * fwdZ;
          const lat = Math.abs(dx * rx + dz * rz);
          if (fwd > v.halfLength - 0.2 && fwd < v.halfLength + 8.5 && lat < v.halfWidth + 1.15) {
            const gap = fwd - v.halfLength;
            if (gap < 2.6) {
              desiredSpeed = 0;
              blockedByVehicle = true;
            } else {
              desiredSpeed = Math.min(desiredSpeed, Math.sqrt(Math.max(0, 2 * 5.2 * (gap - 2.3))));
            }
          }
        }
      }

      // 5. Guaranteed Anti-Deadlock Self-Healing Timer (NEVER resets on micro-jitter!)
      if (v.speed < 0.85 && !stoppedForSignal) {
        v.stallTimer += step;
        if (v.stallTimer > 2.8) {
          // Activate smooth clearance burst so traffic ALWAYS breaks out of any jam!
          v.ghostClearTimer = 2.6;
          v.stallTimer = 0;
          desiredSpeed = Math.max(desiredSpeed, 6.0);
        }
      } else if (v.speed > 2.4 || stoppedForSignal) {
        v.stallTimer = Math.max(0, v.stallTimer - step * 1.6);
      }

      // Smooth lateral dodge recovery around stopped obstacles
      v.dodgeOffset += (targetDodge - v.dodgeOffset) * Math.min(1, step * 3.8);

      // 6. Smooth Acceleration & Braking Dynamics
      const prevSpeed = v.speed;
      if (desiredSpeed > v.speed) {
        const accel = v.isBus || v.type === 'truck' || v.type === 'firetruck' ? 3.8 : 6.0;
        v.speed = Math.min(desiredSpeed, v.speed + accel * step);
      } else {
        const decel = desiredSpeed < 0.2 ? 10.5 : 7.2;
        v.speed = Math.max(desiredSpeed, v.speed - decel * step);
      }

      const decelRate = (prevSpeed - v.speed) / Math.max(step, 0.001);
      const wantBrake = (decelRate > 1.2 || (v.speed < 0.45 && (stoppedForSignal || blockedByVehicle))) ? 1.0 : 0.0;
      v.braking += (wantBrake - v.braking) * Math.min(1, step * 12);

      // 7. Advance Along Lane or Intersection Connector
      v.dist += v.speed * step;
      let activePath = curPath;
      while (v.dist >= activePath.length) {
        v.dist -= activePath.length;
        if (v.mode === 'lane') {
          if (!v.nextLane) v.nextLane = this._pickNextLane(v.lane, v);
          if (!v.nextLane) {
            v.dist = 0;
            break;
          }
          const tn = v.lane.toNode;
          if (v.ghostClearTimer <= 0 && !tn.hasTrafficLight && !tn.isRoundabout && tn.type !== 'bridge' && tn.type !== 'curve') {
            const existing = this.junctionOccupants.get(tn.id);
            if (existing && existing !== v && existing.speed > 1.2) {
              v.dist = v.lane.length - 0.05;
              v.speed = 0;
              break;
            }
            this.junctionOccupants.set(tn.id, v);
          }
          v.connector = this._getConnector(v.lane, v.nextLane);
          v.mode = 'connector';
          activePath = v.connector;
        } else {
          v.lane = v.nextLane;
          v.nextLane = this._pickNextLane(v.lane, v);
          v.connector = null;
          v.mode = 'lane';
          activePath = v.lane;
        }
      }

      // 8. Smooth Pose + Road Slope Pitch + Body Roll
      const s = samplePath(activePath.points, activePath.cum, v.dist);
      const pathRx = -s.tz;
      const pathRz = s.tx;
      v.position.set(s.x + pathRx * v.dodgeOffset, s.y + 0.02, s.z + pathRz * v.dodgeOffset);

      const targetHeading = Math.atan2(s.tx, s.tz);
      let dh = targetHeading - v.heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      v.heading += dh * Math.min(1, step * 11.5);

      const horiz = Math.hypot(s.tx, s.tz) || 1;
      const targetPitch = -Math.atan2(s.ty, horiz) + v.braking * 0.024;
      v.pitch += (targetPitch - v.pitch) * Math.min(1, step * 10);

      const targetRoll = clamp(-dh * v.speed * 0.016, -0.06, 0.06);
      v.roll += (targetRoll - v.roll) * Math.min(1, step * 8);

      v.velocity.set(Math.sin(v.heading) * v.speed, 0, Math.cos(v.heading) * v.speed);
    }

    this._syncInstances(dayState?.cityLightFactor || 0);
  }

  _syncInstances(nightFactor) {
    const fastFlash = Math.sin(this.elapsed * 20.0) > 0;
    const patrolFlash = Math.sin(this.elapsed * 9.0) > 0;

    // 1. Update All GLB Vehicle InstancedMesh Buckets!
    for (const k of Object.keys(this.meshBuckets)) {
      const { list, bMesh, dMesh, gMesh, hlMesh, tlMesh, strobeMesh } = this.meshBuckets[k];
      for (let i = 0; i < list.length; i++) {
        const v = list[i];
        if (v.hidden) {
          _dummy.position.set(0, -500, 0);
          _dummy.scale.setScalar(0.0001);
          _dummy.updateMatrix();
          bMesh.setMatrixAt(i, _dummy.matrix);
          if (dMesh) dMesh.setMatrixAt(i, _dummy.matrix);
          if (gMesh) gMesh.setMatrixAt(i, _dummy.matrix);
          if (hlMesh) hlMesh.setMatrixAt(i, _dummy.matrix);
          if (tlMesh) tlMesh.setMatrixAt(i, _dummy.matrix);
          if (strobeMesh) strobeMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        _euler.set(v.pitch, v.heading, v.roll);
        _dummy.position.copy(v.position);
        _dummy.quaternion.setFromEuler(_euler);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        bMesh.setMatrixAt(i, _dummy.matrix);
        if (dMesh) dMesh.setMatrixAt(i, _dummy.matrix);
        if (gMesh) gMesh.setMatrixAt(i, _dummy.matrix);

        if (hlMesh) {
          hlMesh.setMatrixAt(i, _dummy.matrix);
          const hlOn = !v.isParked && !v.destroyed && (nightFactor > 0.08 || v.policePursuit || v.playerControlled);
          if (hlOn) _col.setRGB(2.4, 2.25, 1.85); // HDR glow for bloom!
          else if (v.isParked || v.destroyed) _col.setHex(0x4a5058);
          else _col.setHex(0xe8eef2);
          hlMesh.setColorAt(i, _col);
        }

        if (tlMesh) {
          tlMesh.setMatrixAt(i, _dummy.matrix);
          const tailBright = !v.isParked && !v.destroyed && v.braking > 0.22;
          if (tailBright) _col.setRGB(3.1, 0.16, 0.12); // Intense HDR crimson brake flare!
          else if (!v.isParked && !v.destroyed && (nightFactor > 0.08 || v.playerControlled)) _col.setRGB(1.85, 0.14, 0.10);
          else _col.setHex(0x6b1414);
          tlMesh.setColorAt(i, _col);
        }

        if (strobeMesh) {
          strobeMesh.setMatrixAt(i, _dummy.matrix);
          const urgent = (v.policePursuit || v.sirenActive) && !v.destroyed;
          const active = (!v.isParked || urgent) && !v.destroyed;
          const f = urgent ? fastFlash : patrolFlash;
          if (active) {
            if ((i % 2 === 0) ? f : !f) _col.setRGB(2.8, 0.2, 0.2);
            else _col.setRGB(0.2, 1.4, 3.2);
          } else {
            _col.setHex(0x283848);
          }
          strobeMesh.setColorAt(i, _col);
        }
      }
      bMesh.instanceMatrix.needsUpdate = true;
      if (dMesh) dMesh.instanceMatrix.needsUpdate = true;
      if (gMesh) gMesh.instanceMatrix.needsUpdate = true;
      if (hlMesh) {
        hlMesh.instanceMatrix.needsUpdate = true;
        if (hlMesh.instanceColor) hlMesh.instanceColor.needsUpdate = true;
      }
      if (tlMesh) {
        tlMesh.instanceMatrix.needsUpdate = true;
        if (tlMesh.instanceColor) tlMesh.instanceColor.needsUpdate = true;
      }
      if (strobeMesh) {
        strobeMesh.instanceMatrix.needsUpdate = true;
        if (strobeMesh.instanceColor) strobeMesh.instanceColor.needsUpdate = true;
      }
    }

    // 2. Flashing HDR Red/Blue Roof Lightbars on Police / Ambulance / Firetruck!
    if (this.policeBarMesh) {
      for (let i = 0; i < this.emergencyCars.length; i++) {
        const v = this.emergencyCars[i];
        if (v.hidden) {
          _dummy.position.set(0, -500, 0);
          _dummy.scale.setScalar(0.0001);
          _dummy.updateMatrix();
          this.policeBarMesh.setMatrixAt(i * 2 + 0, _dummy.matrix);
          this.policeBarMesh.setMatrixAt(i * 2 + 1, _dummy.matrix);
          continue;
        }
        _euler.set(v.pitch, v.heading, v.roll);
        _dummy.quaternion.setFromEuler(_euler);

        const urgent = (v.policePursuit || v.sirenActive) && !v.destroyed;
        const active = (!v.isParked || urgent) && !v.destroyed;
        const f = urgent ? fastFlash : patrolFlash;
        const leftLit = active && ((i % 2 === 0) ? f : !f);
        const rightLit = active && !leftLit;
        const barY = v.type === 'police' ? v.height + 0.03 : v.height - 0.08;
        const barZ = v.type === 'police' ? -0.10 : v.halfLength * 0.42;

        _dummy.position.set(-0.24, barY, barZ).applyQuaternion(_dummy.quaternion).add(v.position);
        _dummy.scale.setScalar(urgent ? 1.25 : 0.95);
        _dummy.updateMatrix();
        this.policeBarMesh.setMatrixAt(i * 2 + 0, _dummy.matrix);
        if (leftLit) _col.setRGB(3.2, 0.18, 0.18);
        else _col.setHex(0x451618);
        this.policeBarMesh.setColorAt(i * 2 + 0, _col);

        _dummy.position.set(0.24, barY, barZ).applyQuaternion(_dummy.quaternion).add(v.position);
        _dummy.updateMatrix();
        this.policeBarMesh.setMatrixAt(i * 2 + 1, _dummy.matrix);
        if (rightLit) _col.setRGB(0.2, 1.5, 3.4);
        else _col.setHex(0x142c4a);
        this.policeBarMesh.setColorAt(i * 2 + 1, _col);
      }
      this.policeBarMesh.instanceMatrix.needsUpdate = true;
      if (this.policeBarMesh.instanceColor) this.policeBarMesh.instanceColor.needsUpdate = true;
    }

    // 3. Fallback HDR Lamps for Heavy Vehicles (Bus, Truck, Ambulance, Firetruck)
    if (this.headlightInst && this.taillightInst) {
      for (let i = 0; i < this.lampVehicles.length; i++) {
        const v = this.lampVehicles[i];
        if (v.hidden) {
          _dummy.position.set(0, -500, 0);
          _dummy.scale.setScalar(0.0001);
          _dummy.updateMatrix();
          this.headlightInst.setMatrixAt(i * 2 + 0, _dummy.matrix);
          this.headlightInst.setMatrixAt(i * 2 + 1, _dummy.matrix);
          this.taillightInst.setMatrixAt(i * 2 + 0, _dummy.matrix);
          this.taillightInst.setMatrixAt(i * 2 + 1, _dummy.matrix);
          continue;
        }
        const spec = this.archetypeGeos[v.type];
        _euler.set(v.pitch, v.heading, v.roll);
        _dummy.quaternion.setFromEuler(_euler);
        _dummy.scale.setScalar(1);

        const hlOn = !v.isParked && !v.destroyed && (nightFactor > 0.08 || v.playerControlled);
        const tailBright = !v.isParked && !v.destroyed && v.braking > 0.22;

        for (let s = 0; s < 2; s++) {
          const sx = s === 0 ? -spec.lightSpan : spec.lightSpan;

          _dummy.position.set(sx, spec.lightY, spec.frontZ).applyQuaternion(_dummy.quaternion).add(v.position);
          _dummy.updateMatrix();
          this.headlightInst.setMatrixAt(i * 2 + s, _dummy.matrix);
          if (hlOn) _col.setRGB(2.4, 2.25, 1.85);
          else _col.setHex(0xb8c2ca);
          this.headlightInst.setColorAt(i * 2 + s, _col);

          _dummy.position.set(sx, spec.lightY, spec.rearZ).applyQuaternion(_dummy.quaternion).add(v.position);
          _dummy.updateMatrix();
          this.taillightInst.setMatrixAt(i * 2 + s, _dummy.matrix);
          if (tailBright) _col.setRGB(3.1, 0.16, 0.12);
          else if (hlOn) _col.setRGB(1.8, 0.14, 0.10);
          else _col.setHex(0x5a1818);
          this.taillightInst.setColorAt(i * 2 + s, _col);
        }
      }
      this.headlightInst.instanceMatrix.needsUpdate = true;
      this.taillightInst.instanceMatrix.needsUpdate = true;
      if (this.headlightInst.instanceColor) this.headlightInst.instanceColor.needsUpdate = true;
      if (this.taillightInst.instanceColor) this.taillightInst.instanceColor.needsUpdate = true;
    }

    // 4. Headlight Ground-Projection Cones & Crimson Taillight Road Wash at Dusk/Night!
    const showBeams = nightFactor > 0.05;
    this.beamInst.visible = showBeams;
    this.tailWashInst.visible = showBeams;
    if (showBeams) {
      this.beamMat.opacity = clamp((nightFactor - 0.05) * 0.45, 0, 0.36);
      this.tailWashMat.opacity = clamp((nightFactor - 0.05) * 0.28, 0, 0.22);
      for (let i = 0; i < this.vehicles.length; i++) {
        const v = this.vehicles[i];
        if (v.hidden || v.isParked || v.destroyed) {
          _dummy.position.set(0, -500, 0);
          _dummy.scale.setScalar(0.0001);
          _dummy.updateMatrix();
          this.beamInst.setMatrixAt(i, _dummy.matrix);
          this.tailWashInst.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        _euler.set(v.pitch, v.heading, v.roll);
        _dummy.quaternion.setFromEuler(_euler);
        _dummy.position.copy(v.position);
        const wScale = v.halfWidth / 0.92;
        _dummy.scale.set(wScale, 1, v.playerControlled ? 1.35 : 1.0);
        _dummy.updateMatrix();
        this.beamInst.setMatrixAt(i, _dummy.matrix);

        const brakeScale = 0.85 + v.braking * 0.85;
        _dummy.scale.set(wScale * brakeScale, 1, brakeScale);
        _dummy.updateMatrix();
        this.tailWashInst.setMatrixAt(i, _dummy.matrix);
      }
      this.beamInst.instanceMatrix.needsUpdate = true;
      this.tailWashInst.instanceMatrix.needsUpdate = true;
    }
  }
}
