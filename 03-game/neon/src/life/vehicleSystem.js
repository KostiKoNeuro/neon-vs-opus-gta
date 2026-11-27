/**
 * Solmara Multi-Class Autonomous Traffic & Drivable-Ready Vehicle System.
 *
 * Features:
 *   - 7 stylized procedural vehicle archetypes (Compact, Sedan, City Taxi, Coastal Convertible,
 *     Cargo Truck, Municipal Transit Bus, Coastal Police Cruiser) — all GPU-instanced!
 *   - Exact right-hand lane following, smooth Hermite intersection turns, true counter-clockwise
 *     roundabout circulation (Plaza del Sol, Museo Solmara, Observatorio Helios, Faro Solmara).
 *   - IDM-inspired car following, intersection & roundabout yield logic, traffic signal obedience
 *     (stopping cleanly before zebra crosswalks), pedestrian crosswalk yielding & deadlock prevention.
 *   - Dynamic headlights + additive road light-beam cones at dusk/night, glowing taillights that
 *     flare bright crimson when braking, taxi roof beacons, and pulsing red/blue police lightbars.
 *   - Dedicated off-lane parked cars (never blocking driving lanes!) exposed in the exact same
 *     Stage-3-ready `vehicles` registry with `takeControl()` / `releaseControl()` / `getEnterPoint()`.
 */

import * as THREE from 'three';
import { createRNG, randRange, pick, clamp } from '../city/config.js';

const _dummy = new THREE.Object3D();
const _col = new THREE.Color();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

function mergeParts(parts) {
  const positions = [];
  const normals = [];
  const indices = [];
  let offset = 0;
  for (const g of parts) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const idx = g.index;
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
    }
    if (idx) {
      for (let i = 0; i < idx.count; i++) indices.push(idx.getX(i) + offset);
    } else {
      for (let i = 0; i < pos.count; i++) indices.push(i + offset);
    }
    offset += pos.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  out.setIndex(indices);
  return out;
}

/** Helper: extrude a 2D side profile (x=carZ forward, y=carY up) into a sleek 3D car body (+Z forward) */
function extrudeSideProfile(points2D, width, bevel = 0.05) {
  const shape = new THREE.Shape();
  shape.moveTo(points2D[0][0], points2D[0][1]);
  for (let i = 1; i < points2D.length; i++) {
    shape.lineTo(points2D[i][0], points2D[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -(width - bevel * 2) * 0.5);
  geo.rotateY(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/** Build wheel quad geometry (+Z forward) */
function makeWheelsGeo(halfW, wheelZFront, wheelZRear, radius = 0.34, width = 0.24) {
  const parts = [];
  for (const sx of [-halfW, halfW]) {
    for (const sz of [wheelZRear, wheelZFront]) {
      const w = new THREE.CylinderGeometry(radius, radius, width, 8);
      w.rotateZ(Math.PI * 0.5);
      w.translate(sx, radius, sz);
      parts.push(w);
    }
  }
  return mergeParts(parts);
}

/** Build sleek stylized vehicle meshes (+Z forward, y=0 road contact) */
function createVehicleArchetypeGeos() {
  // 1. Coastal Compact / Hatchback (3.85m × 1.76m, sleek sloped nose & hatch!)
  const compactBody = extrudeSideProfile(
    [
      [-1.88, 0.30], [1.90, 0.30], [1.92, 0.66], [1.56, 0.88],
      [0.86, 0.96], [0.46, 1.44], [-1.25, 1.44], [-1.72, 0.96], [-1.90, 0.72],
    ],
    1.76,
    0.05
  );
  const compactGlass = extrudeSideProfile(
    [
      [-1.56, 0.94], [0.78, 0.94], [0.42, 1.38], [-1.18, 1.38],
    ],
    1.80,
    0.0
  );
  const compactWheels = makeWheelsGeo(0.84, 1.18, -1.16, 0.33, 0.24);

  // 2. Executive Sedan / Taxi / Police (4.46m × 1.84m, fastback Mediterranean saloon!)
  const sedanBody = extrudeSideProfile(
    [
      [-2.20, 0.30], [2.22, 0.30], [2.24, 0.66], [1.96, 0.88],
      [0.98, 0.96], [0.48, 1.44], [-0.88, 1.44], [-1.52, 0.96],
      [-2.14, 0.90], [-2.22, 0.64],
    ],
    1.84,
    0.055
  );
  const sedanGlass = extrudeSideProfile(
    [
      [-1.38, 0.94], [0.88, 0.94], [0.44, 1.38], [-0.82, 1.38],
    ],
    1.88,
    0.0
  );
  const sedanWheels = makeWheelsGeo(0.88, 1.38, -1.36, 0.35, 0.25);

  // 3. Riviera Coastal Convertible / Roadster (4.24m × 1.84m, sculpted wedge & low cabin!)
  const convBody = (() => {
    const hull = extrudeSideProfile(
      [
        [-2.08, 0.28], [2.10, 0.28], [2.12, 0.62], [1.75, 0.86],
        [0.65, 0.92], [0.55, 0.78], [-0.85, 0.78], [-1.05, 0.92],
        [-2.04, 0.88], [-2.10, 0.62],
      ],
      1.84,
      0.05
    );
    const seatL = new THREE.BoxGeometry(0.46, 0.50, 0.22); seatL.translate(-0.42, 0.96, -0.45);
    const seatR = new THREE.BoxGeometry(0.46, 0.50, 0.22); seatR.translate(0.42, 0.96, -0.45);
    return mergeParts([hull, seatL, seatR]);
  })();
  const convGlass = (() => {
    const ws = new THREE.BoxGeometry(1.62, 0.48, 0.08);
    ws.rotateX(-0.62);
    ws.translate(0, 1.06, 0.56);
    return ws;
  })();
  const convWheels = makeWheelsGeo(0.89, 1.32, -1.28, 0.34, 0.25);

  // 4. Cargo Delivery Box Truck (6.10m × 2.18m, chamfered cab nose!)
  const truckBody = (() => {
    const cab = extrudeSideProfile(
      [
        [1.15, 0.42], [2.98, 0.42], [3.02, 1.15], [2.72, 2.12], [1.18, 2.16],
      ],
      2.06,
      0.04
    );
    const chassis = new THREE.BoxGeometry(2.02, 0.42, 5.85); chassis.translate(0, 0.62, 0);
    const cargo = new THREE.BoxGeometry(2.16, 2.28, 4.05); cargo.translate(0, 1.98, -0.96);
    return mergeParts([chassis, cab, cargo]);
  })();
  const truckGlass = (() => {
    const ws = new THREE.BoxGeometry(2.10, 0.74, 0.92); ws.translate(0, 1.72, 2.48);
    return ws;
  })();
  const truckWheels = makeWheelsGeo(1.02, 2.02, -1.75, 0.44, 0.30);

  // 5. Solmara Coastal Transit Bus (8.80m × 2.34m, sleek curved windshield brow!)
  const busBody = (() => {
    const shell = extrudeSideProfile(
      [
        [-4.36, 0.44], [4.34, 0.44], [4.40, 1.35], [4.24, 2.86], [-4.32, 2.92], [-4.38, 1.4],
      ],
      2.32,
      0.04
    );
    const acUnit = new THREE.BoxGeometry(1.35, 0.28, 2.8); acUnit.translate(0, 3.06, -0.6);
    return mergeParts([shell, acUnit]);
  })();
  const busGlass = (() => {
    const winBand = new THREE.BoxGeometry(2.38, 1.04, 7.98); winBand.translate(0, 2.04, 0.08);
    return winBand;
  })();
  const busWheels = makeWheelsGeo(1.12, 2.75, -2.55, 0.48, 0.32);

  return {
    compact: { body: compactBody, glass: compactGlass, wheels: compactWheels, halfLen: 1.95, halfW: 0.90, lightY: 0.64, frontZ: 1.93, rearZ: -1.91, lightSpan: 0.60 },
    sedan:   { body: sedanBody,   glass: sedanGlass,   wheels: sedanWheels,   halfLen: 2.25, halfW: 0.94, lightY: 0.64, frontZ: 2.25, rearZ: -2.23, lightSpan: 0.65 },
    taxi:    { body: sedanBody,   glass: sedanGlass,   wheels: sedanWheels,   halfLen: 2.25, halfW: 0.94, lightY: 0.64, frontZ: 2.25, rearZ: -2.23, lightSpan: 0.65 },
    police:  { body: sedanBody,   glass: sedanGlass,   wheels: sedanWheels,   halfLen: 2.25, halfW: 0.94, lightY: 0.64, frontZ: 2.25, rearZ: -2.23, lightSpan: 0.65 },
    conv:    { body: convBody,    glass: convGlass,    wheels: convWheels,    halfLen: 2.12, halfW: 0.94, lightY: 0.60, frontZ: 2.13, rearZ: -2.11, lightSpan: 0.64 },
    truck:   { body: truckBody,   glass: truckGlass,   wheels: truckWheels,   halfLen: 3.10, halfW: 1.10, lightY: 0.88, frontZ: 3.03, rearZ: -3.00, lightSpan: 0.78 },
    bus:     { body: busBody,     glass: busGlass,     wheels: busWheels,     halfLen: 4.45, halfW: 1.20, lightY: 0.94, frontZ: 4.42, rearZ: -4.40, lightSpan: 0.88 },
  };
}

/** Procedural mullioned window strip texture for Solmara Transit Buses */
function createBusWindowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1b474d'; // Teal bus frame/pillars
  ctx.fillRect(0, 0, 256, 64);

  const em = document.createElement('canvas');
  em.width = 256;
  em.height = 64;
  const ectx = em.getContext('2d');
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 64);

  const panes = 6;
  const pw = 256 / panes;
  for (let i = 0; i < panes; i++) {
    const x = i * pw + 5;
    const w = pw - 10;
    ctx.fillStyle = '#4e8494';
    ctx.fillRect(x, 8, w, 46);
    ctx.fillStyle = 'rgba(255, 244, 214, 0.35)';
    ctx.fillRect(x + 2, 10, w - 4, 16);

    ectx.fillStyle = i === 0 ? '#ffd98c' : '#ffe4a8';
    ectx.fillRect(x + 2, 10, w - 4, 42);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(em);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

/** Soft translucent headlight beam texture projected flat on the road ahead of cars at night */
function createHeadlightConeTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  // Dual overlapping warm-white beams fanning forward (+Y in UV -> +Z world)
  for (const cx of [44, 84]) {
    const g = ctx.createRadialGradient(cx, 122, 2, cx, 78, 62);
    g.addColorStop(0.0, 'rgba(255, 250, 224, 0.72)');
    g.addColorStop(0.35, 'rgba(255, 244, 200, 0.28)');
    g.addColorStop(1.0, 'rgba(255, 240, 185, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Compute cumulative arc-length array for a 3D polyline */
function computeCumLen(pts) {
  const cum = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].z - pts[i - 1].z);
    cum.push(total);
  }
  return { cum, total };
}

/** Slice a polyline between arc-lengths [dStart, dEnd] */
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

/** Fast polyline sampler returning position and unit tangent */
function samplePath(pts, cum, d) {
  const last = pts.length - 1;
  const total = cum[last];
  const dc = clamp(d, 0, total);
  let idx = 0;
  // Linear scan is ultra fast because polylines have only 4..16 vertices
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

/** Build smooth intersection Hermite curve or counter-clockwise roundabout circular arc */
function buildConnectorPolyline(fromLane, toLane, node) {
  const p0 = fromLane.points[fromLane.points.length - 1];
  const p1 = toLane.points[0];

  if (node.isRoundabout) {
    // True right-hand traffic counter-clockwise orbit (decreasing atan2(z, x) in Three.js XZ!)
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
      // Blend smoothly from entry radius into ring radius and back out to exit radius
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

  // Regular intersection or smooth curve: cubic Bezier matching end tangents!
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
  constructor(cityData, materials, trafficSignals, propsData) {
    this.cityData = cityData;
    this.materials = materials;
    this.signals = trafficSignals;
    this.busShelters = propsData?.busShelters || [];
    this.group = new THREE.Group();
    this.group.name = 'Vehicles';

    this.rng = createRNG(20260202);
    this.lanes = [];
    this.lanesByFromNode = new Map();
    this.connectorCache = new Map();

    // Public Stage-3-ready list of ALL vehicles (moving traffic + parked + police + buses)
    this.vehicles = [];
    this.spatialGrid = new Map(); // cellKey -> array of vehicles
    this.junctionOccupants = new Map(); // nodeId -> vehicle currently crossing unsignalized intersection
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
        // Skip dead-end pier spur & pedestrian-only Torre Campana bell tower piazza (w2_zm180)!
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
          if (isEnd && node.hasTrafficLight) return nodeMaxHW.get(node.id) + 5.1; // Cleanly behind zebra stripes!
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
          speedLimit: raw.speedLimit * 0.24, // Stylized world m/s (55 km/h -> ~13.2 m/s, crisp & watchable!)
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

    // Exclude immediate U-turn onto same edge unless roundabout turnaround (e.g., Faro Solmara)
    let valid = candidates.filter((l) => l.edgeId !== currentLane.edgeId);
    if (valid.length === 0) {
      valid = candidates; // Turnaround at Faro Solmara roundabout
    }

    // Buses prefer boulevards, avenues, and Puente del Sol bridge!
    if (vehicle.type === 'bus') {
      const major = valid.filter((l) => l.roadClass === 'boulevard' || l.roadClass === 'avenue' || l.roadClass === 'bridge');
      if (major.length > 0) valid = major;
    } else if (vehicle.type === 'truck') {
      // Trucks avoid narrow cobblestone hillside alleys unless forced
      const wide = valid.filter((l) => l.roadClass !== 'cobble');
      if (wide.length > 0) valid = wide;
    }

    // Weight by alignment (going straight & gentle turns preferred over constant sharp zigzags) + matching lane index
    let totalW = 0;
    const weights = valid.map((l) => {
      const dot = currentLane.endTangent.x * l.startTangent.x + currentLane.endTangent.z * l.startTangent.z;
      let w = dot > 0.72 ? 4.2 : dot > -0.2 ? 1.8 : 0.7;
      if (l.laneIdx === currentLane.laneIdx) w *= 1.55;
      if (l.roadClass === 'bridge') w *= 2.6; // Keep Puente del Sol streaming with cars & transit buses!
      if (vehicle.type === 'truck' && (l.district === 'porto' || l.roadClass === 'industrial')) w *= 2.4;
      if (vehicle.type === 'conv' && (l.district === 'ribera' || l.district === 'helios' || l.roadClass === 'scenic' || l.roadClass === 'bridge')) w *= 2.2;
      if (vehicle.type === 'taxi' && (l.district === 'aurelia' || l.district === 'ribera' || l.district === 'canale')) w *= 2.0;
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
    const archetypes = createVehicleArchetypeGeos();
    this.archetypeGeos = archetypes;

    const compactCols = [0xf5efe2, 0xe0604c, 0x3b96ab, 0xebb846, 0x628c6e, 0xe69a7c, 0xcbd6d8, 0xd46b7d];
    const sedanCols   = [0xd8dde0, 0x2c4a5e, 0x455059, 0xe8dfd0, 0x7a343b, 0x2b6b73, 0x383e46, 0xb8a992];
    const convCols    = [0xd94236, 0xfaf5eb, 0x2ca8ad, 0xf0b53e, 0x316296, 0xe8725a];
    const truckCols   = [0xf2ece1, 0xd15b3e, 0x35688c, 0x5c7c66, 0xc79238, 0x7c868e];

    let vSeq = 1;
    const spawnedPositions = [];
    const isClear = (x, z, minSep) => {
      for (let i = 0; i < spawnedPositions.length; i++) {
        if (Math.hypot(x - spawnedPositions[i].x, z - spawnedPositions[i].z) < minSep) return false;
      }
      return true;
    };

    const makeVehicleObj = (opts) => {
      const spec = archetypes[opts.type];
      const v = {
        id: opts.id || `veh_${vSeq++}`,
        type: opts.type,
        role: opts.role || 'civilian',
        customName: opts.customName || null,
        missionTag: opts.missionTag || null,
        isPolice: opts.type === 'police',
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
        radius: Math.hypot(spec.halfLen, spec.halfW),

        position: new THREE.Vector3(opts.x, opts.y, opts.z),
        velocity: new THREE.Vector3(),
        heading: opts.heading || 0,
        pitch: 0,
        roll: 0,
        speed: opts.isParked ? 0 : opts.initSpeed || 6.0,
        maxSpeed: opts.maxSpeed || 12.5,
        braking: 0,
        turnSignal: 0, // -1 left, 0 none, +1 right
        waitTimer: 0,
        busStopTimer: 0,
        lastBusStopIdx: -1,

        // Navigation cursor
        mode: 'lane', // 'lane' | 'connector'
        lane: opts.lane || null,
        nextLane: null,
        connector: null,
        dist: opts.dist || 0,

        // Stage 3 Gameplay Hooks!
        getEnterPoint() {
          // Driver-side door point (left of car heading)
          const leftX = Math.cos(this.heading);
          const leftZ = -Math.sin(this.heading);
          return new THREE.Vector3(
            this.position.x + leftX * (this.halfWidth + 0.95),
            this.position.y,
            this.position.z + leftZ * (this.halfWidth + 0.95)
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

    // 1. Spawn Active Moving Traffic Vehicles across all districts!
    const targetQuotas = [
      { type: 'bus',    count: 8,  role: 'transit' },
      { type: 'police', count: 10, role: 'police' },
      { type: 'taxi',   count: 18, role: 'taxi' },
      { type: 'truck',  count: 16, role: 'cargo' },
      { type: 'conv',   count: 16, role: 'civilian' },
      { type: 'sedan',  count: 34, role: 'civilian' },
      { type: 'compact',count: 32, role: 'civilian' },
    ];

    for (const q of targetQuotas) {
      let placed = 0;
      let attempts = 0;
      while (placed < q.count && attempts < 400) {
        attempts++;
        const lane = pick(rng, this.lanes);
        if (lane.length < 18) continue;

        // District & road-class affinity at spawn
        if (q.type === 'bus' && lane.roadClass !== 'boulevard' && lane.roadClass !== 'avenue' && lane.roadClass !== 'bridge') continue;
        if (q.type === 'truck' && lane.roadClass === 'cobble') continue;
        if (q.type === 'truck' && placed < 8 && lane.district !== 'porto' && lane.roadClass !== 'industrial' && lane.roadClass !== 'boulevard') continue;
        if (q.type === 'conv' && placed < 7 && lane.district !== 'ribera' && lane.district !== 'helios' && !lane.isBridge) continue;
        if (q.type === 'taxi' && placed < 9 && lane.district !== 'aurelia' && lane.district !== 'canale' && lane.district !== 'ribera') continue;

        const dist = randRange(rng, 4.0, lane.length - 6.0);
        const s = samplePath(lane.points, lane.cum, dist);
        if (!isClear(s.x, s.z, 17.5)) continue;

        let color = 0xffffff;
        let maxSpd = lane.speedLimit * randRange(rng, 0.88, 1.08);
        if (q.type === 'compact') color = pick(rng, compactCols);
        else if (q.type === 'sedan') color = pick(rng, sedanCols);
        else if (q.type === 'conv') { color = pick(rng, convCols); maxSpd *= 1.08; }
        else if (q.type === 'taxi') color = 0xf2b52c;
        else if (q.type === 'police') color = 0xf2f6fa;
        else if (q.type === 'truck') { color = pick(rng, truckCols); maxSpd *= 0.78; }
        else if (q.type === 'bus') { color = 0x268e96; maxSpd *= 0.76; }

        const v = makeVehicleObj({
          type: q.type,
          role: q.role,
          isParked: false,
          color,
          x: s.x,
          y: s.y,
          z: s.z,
          heading: Math.atan2(s.tx, s.tz),
          initSpeed: maxSpd * 0.65,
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

    // 2. Spawn 28 Neatly Parked Vehicles in Dedicated OFF-ROAD Bays (Zero Lane Blocking!)
    const parkingSpots = [
      // Punta Faro scenic overlook (near pf_spit)
      { x: 274, z: 374, yaw: Math.PI * 0.5, type: 'conv' },
      { x: 282, z: 379, yaw: -0.35, type: 'sedan' },
      { x: 287, z: 373, yaw: 0.4, type: 'compact' },
      // Porto Ferro container yard & freighter loading apron
      { x: 332, z: 126, yaw: 0, type: 'truck' },
      { x: 342, z: 126, yaw: 0, type: 'truck' },
      { x: 382, z: 126, yaw: Math.PI, type: 'truck' },
      { x: 332, z: 196, yaw: Math.PI * 0.5, type: 'truck' },
      { x: 368, z: 196, yaw: -Math.PI * 0.5, type: 'truck' },
      { x: 412, z: 68, yaw: 0, type: 'truck' },
      { x: 412, z: 112, yaw: Math.PI, type: 'truck' },
      // Aurelia Waterfront Marina parking apron (south of Avenida del Sol median, north of promenade trees)
      { x: -12, z: 136.5, yaw: Math.PI * 0.5, type: 'sedan' },
      { x: -2, z: 136.5, yaw: Math.PI * 0.5, type: 'conv' },
      { x: 18, z: 136.5, yaw: Math.PI * 0.5, type: 'taxi' },
      { x: 28, z: 136.5, yaw: Math.PI * 0.5, type: 'compact' },
      { x: 64, z: 136.5, yaw: -Math.PI * 0.5, type: 'sedan' },
      { x: 74, z: 136.5, yaw: -Math.PI * 0.5, type: 'conv' },
      { x: 136, z: 136.5, yaw: Math.PI * 0.5, type: 'police' },
      { x: 146, z: 136.5, yaw: Math.PI * 0.5, type: 'taxi' },
      { x: 180, z: 136.5, yaw: -Math.PI * 0.5, type: 'sedan' },
      // La Ribera coastal pull-offs (north edge of palm boardwalk)
      { x: -175, z: 134.8, yaw: Math.PI * 0.5, type: 'conv' },
      { x: -222, z: 134.8, yaw: Math.PI * 0.5, type: 'compact' },
      { x: -286, z: 134.8, yaw: -Math.PI * 0.5, type: 'conv' },
      { x: -318, z: 134.8, yaw: -Math.PI * 0.5, type: 'compact' },
      // Jardines de Mirador / Museo Solmara visitor parking apron
      { x: 82, z: -266, yaw: 0.2, type: 'sedan' },
      { x: 75, z: -266, yaw: 0.2, type: 'compact' },
      { x: 148, z: -266, yaw: -0.2, type: 'conv' },
      // Solvana Alta piazza side curb
      { x: -232, z: -158, yaw: Math.PI * 0.5, type: 'compact' },
      { x: -222, z: -158, yaw: Math.PI * 0.5, type: 'compact' },
    ];

    for (const sp of parkingSpots) {
      if (this.cityData.roadGraph.overlapsRoad(sp.x, sp.z, 0.2)) continue;
      const surf = this.cityData.getSurfaceAt(sp.x, sp.z);
      if (surf.y < 2.2) continue;
      // Check against building colliders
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
      else if (sp.type === 'police') color = 0xf2f6fa;

      const v = makeVehicleObj({
        type: sp.type,
        role: sp.type === 'police' ? 'police' : sp.type === 'taxi' ? 'taxi' : 'parked',
        isParked: true,
        color,
        x: sp.x,
        y: surf.y + 0.02,
        z: sp.z,
        heading: sp.yaw,
      });
      this.vehicles.push(v);
    }

    // 3. Stage 3 Signature Starter Getaway Car (Cherry-Red Riviera Roadster parked cleanly in open sunlight!)
    const starterY = this.cityData.getSurfaceAt(59.5, 24.4).y + 0.02;
    this.starterCar = makeVehicleObj({
      id: 'starter_roadster',
      type: 'conv',
      role: 'starter',
      customName: 'Riviera Spider GT',
      isParked: true,
      color: 0xe63932,
      x: 59.5,
      y: starterY,
      z: 24.4,
      heading: Math.PI * 0.5,
      maxHp: 130,
    });
    this.vehicles.push(this.starterCar);

    // 4. Pre-allocated Mission Special Vehicles (zero extra draw calls — share instanced buckets!)
    this.missionVehicles = {
      courier: makeVehicleObj({
        id: 'mission_courier',
        type: 'sedan',
        role: 'mission',
        missionTag: 'courier',
        customName: 'Directorate Gold Sedan',
        isParked: true,
        hidden: true,
        color: 0xf4c430,
        x: 0, y: -500, z: 0,
        maxHp: 140,
      }),
      hyper: makeVehicleObj({
        id: 'mission_hyper',
        type: 'conv',
        role: 'mission',
        missionTag: 'hyper',
        customName: 'Solmara V12 Prototype',
        isParked: true,
        hidden: true,
        color: 0x1ee8d6,
        x: 0, y: -500, z: 0,
        maxHp: 140,
      }),
      van1: makeVehicleObj({
        id: 'mission_van_1',
        type: 'truck',
        role: 'mission',
        missionTag: 'signal_van',
        customName: 'Signal Relay Van',
        isParked: true,
        hidden: true,
        color: 0x26313d,
        x: 0, y: -500, z: 0,
        maxHp: 110,
      }),
      van2: makeVehicleObj({
        id: 'mission_van_2',
        type: 'truck',
        role: 'mission',
        missionTag: 'signal_van',
        customName: 'Signal Relay Van',
        isParked: true,
        hidden: true,
        color: 0x26313d,
        x: 0, y: -500, z: 0,
        maxHp: 110,
      }),
      van3: makeVehicleObj({
        id: 'mission_van_3',
        type: 'truck',
        role: 'mission',
        missionTag: 'signal_van',
        customName: 'Signal Relay Van',
        isParked: true,
        hidden: true,
        color: 0x26313d,
        x: 0, y: -500, z: 0,
        maxHp: 110,
      }),
    };
    Object.values(this.missionVehicles).forEach((mv) => this.vehicles.push(mv));
  }

  _buildInstancedMeshes() {
    // Group vehicles by mesh archetype so each archetype uses 3 InstancedMeshes (body, glass, wheels)!
    const typeGroups = ['compact', 'sedan', 'conv', 'truck', 'bus'];
    this.meshBuckets = {};

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.30,
      metalness: 0.32,
      envMapIntensity: 1.25,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x274759,
      roughness: 0.14,
      metalness: 0.55,
      envMapIntensity: 1.4,
    });
    const busTex = createBusWindowTexture();
    this.busGlassMat = new THREE.MeshStandardMaterial({
      map: busTex.map,
      emissive: 0xffdf99,
      emissiveMap: busTex.emissiveMap,
      emissiveIntensity: 0.08,
      roughness: 0.22,
      metalness: 0.28,
    });
    const wheelMat = new THREE.MeshStandardMaterial({
      color: 0x22262b,
      roughness: 0.82,
      metalness: 0.12,
    });

    // Map taxi & police into 'sedan' geometry bucket (with separate roof signs/lightbars!)
    const bucketKeyFor = (t) => (t === 'taxi' || t === 'police' ? 'sedan' : t);

    for (const k of typeGroups) {
      const list = this.vehicles.filter((v) => bucketKeyFor(v.type) === k);
      if (list.length === 0) continue;
      const geos = this.archetypeGeos[k];
      const bMesh = new THREE.InstancedMesh(geos.body, bodyMat, list.length);
      const gMesh = new THREE.InstancedMesh(geos.glass, k === 'bus' ? this.busGlassMat : glassMat, list.length);
      const wMesh = new THREE.InstancedMesh(geos.wheels, wheelMat, list.length);
      bMesh.castShadow = true;
      bMesh.receiveShadow = true;
      bMesh.frustumCulled = false;
      gMesh.frustumCulled = false;
      wMesh.frustumCulled = false;

      list.forEach((v, i) => {
        v._bucketKey = k;
        v._bucketIdx = i;
        _col.setHex(v.color);
        bMesh.setColorAt(i, _col);
      });
      bMesh.instanceColor.needsUpdate = true;
      this.group.add(bMesh, gMesh, wMesh);
      this.meshBuckets[k] = { list, bMesh, gMesh, wMesh };
    }

    // Taxi glowing yellow roof signs (1 draw call!)
    this.taxis = this.vehicles.filter((v) => v.isTaxi);
    if (this.taxis.length > 0) {
      const taxiGeo = new THREE.BoxGeometry(0.62, 0.22, 0.28);
      this.taxiSignMat = new THREE.MeshStandardMaterial({
        color: 0xffe46b,
        emissive: 0xffc830,
        emissiveIntensity: 0.4,
        roughness: 0.25,
      });
      this.taxiSignMesh = new THREE.InstancedMesh(taxiGeo, this.taxiSignMat, this.taxis.length);
      this.taxiSignMesh.frustumCulled = false;
      this.group.add(this.taxiSignMesh);
    }

    // Police cruisers: cerulean livery stripe + red/blue roof lightbars (2 draw calls!)
    this.policeCars = this.vehicles.filter((v) => v.isPolice);
    if (this.policeCars.length > 0) {
      const stripeGeo = new THREE.BoxGeometry(1.86, 0.22, 4.30);
      const stripeMat = new THREE.MeshStandardMaterial({ color: 0x1e609c, roughness: 0.32, metalness: 0.25 });
      this.policeStripeMesh = new THREE.InstancedMesh(stripeGeo, stripeMat, this.policeCars.length);
      this.policeStripeMesh.frustumCulled = false;

      const barGeo = new THREE.BoxGeometry(0.46, 0.16, 0.24);
      const barMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      this.policeBarMesh = new THREE.InstancedMesh(barGeo, barMat, this.policeCars.length * 2);
      this.policeBarMesh.frustumCulled = false;

      this.group.add(this.policeStripeMesh, this.policeBarMesh);
    }

    // ALL Vehicle Headlights (2 per vehicle in 1 draw call!) & Taillights/Brake Lights (2 per vehicle in 1 draw call!)
    const total = this.vehicles.length;
    const lampGeo = new THREE.BoxGeometry(0.28, 0.15, 0.08);
    this.headlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.taillightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.headlightInst = new THREE.InstancedMesh(lampGeo, this.headlightMat, total * 2);
    this.taillightInst = new THREE.InstancedMesh(lampGeo, this.taillightMat, total * 2);
    this.headlightInst.frustumCulled = false;
    this.taillightInst.frustumCulled = false;
    this.group.add(this.headlightInst, this.taillightInst);

    // Translucent Additive Headlight Road-Beam Cones ahead of moving vehicles at dusk/night (1 draw call!)
    const coneTex = createHeadlightConeTexture();
    const coneGeo = new THREE.PlaneGeometry(4.2, 13.0);
    coneGeo.rotateX(-Math.PI * 0.5);
    coneGeo.translate(0, 0.14, 6.8);
    this.beamMat = new THREE.MeshBasicMaterial({
      map: coneTex,
      color: 0xfff3d1,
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

    // Subtle Ruby Red Brake/Taillight Road-Glow Wash behind moving cars at dusk/night (1 draw call!)
    const tailWashGeo = new THREE.PlaneGeometry(2.6, 3.2);
    tailWashGeo.rotateX(-Math.PI * 0.5);
    tailWashGeo.translate(0, 0.12, -3.2);
    this.tailWashMat = new THREE.MeshBasicMaterial({
      map: coneTex,
      color: 0xff2b1f,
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

  /** Instant O(1) repaint helper for Pay & Spray Garages or scorched wrecks */
  setVehicleColor(v, hexColor) {
    v.color = hexColor;
    const bucket = this.meshBuckets[v._bucketKey];
    if (bucket && v._bucketIdx !== undefined) {
      _col.setHex(hexColor);
      bucket.bMesh.setColorAt(v._bucketIdx, _col);
      bucket.bMesh.instanceColor.needsUpdate = true;
    }
  }

  _rebuildSpatialGrid() {
    this.spatialGrid.clear();
    const cs = this.cellSize;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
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

  /** Sample a future point `aheadDist` meters along vehicle V's active route */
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

    // Refresh active unsignalized intersection locks (prevents two perpendicular cars entering simultaneously!)
    this.junctionOccupants.clear();
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.mode === 'connector' && v.connector && !v.connector.isRoundaboutArc) {
        const nid = v.connector.nodeId;
        if (!this.junctionOccupants.has(nid)) this.junctionOccupants.set(nid, v);
      }
    }

    const nearVeh = [];
    const nearPed = [];

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.hidden) continue;

      // Damped knockback slide when rammed by player or explosion!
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

      const curPath = v.mode === 'lane' ? v.lane : v.connector;
      const distToEnd = curPath.length - v.dist;
      const fwdX = Math.sin(v.heading);
      const fwdZ = Math.cos(v.heading);
      const rightX = -fwdZ; // Right-hand perpendicular in XZ (+X east, +Z south): forward × up = (-fwdZ, fwdX)? Wait:
      // Let's check: forward=(sin h, cos h), up=(0,1,0) -> fwd × up = (-cos h, 0, sin h)!
      // Concrete check: heading=0 -> fwd=(0, 1) South -> right is West (-1, 0) = (-cos 0, sin 0)! YES!
      const rx = -fwdZ;
      const rz = fwdX;

      let desiredSpeed = v.maxSpeed;
      let stoppedForSignal = false;

      // Gentle slow-down in sharp turns & roundabouts
      if (v.mode === 'connector') {
        desiredSpeed = Math.min(desiredSpeed, v.connector.isRoundaboutArc ? 8.2 : 7.8);
      } else if (distToEnd < 16 && v.nextLane) {
        const dot = v.lane.endTangent.x * v.nextLane.startTangent.x + v.lane.endTangent.z * v.nextLane.startTangent.z;
        if (dot < 0.65 || v.lane.toNode.isRoundabout) {
          desiredSpeed = Math.min(desiredSpeed, 8.0);
        }
      }

      // 1. Municipal Bus Stops (pause briefly near coastal bus shelters!)
      if (v.isBus && v.mode === 'lane') {
        if (v.busStopTimer > 0) {
          v.busStopTimer -= step;
          desiredSpeed = 0;
        } else {
          for (let b = 0; b < this.busShelters.length; b++) {
            if (b === v.lastBusStopIdx) continue;
            const sh = this.busShelters[b];
            const d = Math.hypot(v.position.x - sh.x, v.position.z - sh.z);
            if (d < 9.5) {
              v.busStopTimer = 3.8;
              v.lastBusStopIdx = b;
              desiredSpeed = 0;
              break;
            }
          }
        }
      }

      // 2. Traffic Signal Compliance (smooth deceleration to stop line before zebra crosswalk!)
      if (v.mode === 'lane' && v.lane.toNode.hasTrafficLight && distToEnd < 28.0) {
        const sig = this.signals.getVehicleSignal(v.lane.toNodeId, v.lane.approachAxis);
        const stopGap = distToEnd - v.halfLength;
        const mustStop = sig === 'red' || (sig === 'yellow' && stopGap > 4.5);
        if (mustStop && stopGap > -0.8) {
          stoppedForSignal = true;
          const allowed = stopGap <= 0.8 ? 0 : Math.sqrt(Math.max(0, 2 * 4.2 * (stopGap - 0.6)));
          desiredSpeed = Math.min(desiredSpeed, allowed);
        }
      }

      // 2b. Unsignalized Intersection Reservation Lock (zero cross-traffic clipping!)
      if (
        v.mode === 'lane' &&
        !v.lane.toNode.hasTrafficLight &&
        !v.lane.toNode.isRoundabout &&
        v.lane.toNode.type !== 'bridge' &&
        v.lane.toNode.type !== 'curve' &&
        distToEnd < 16.0
      ) {
        const occ = this.junctionOccupants.get(v.lane.toNodeId);
        if (occ && occ !== v) {
          const stopGap = distToEnd - v.halfLength;
          if (stopGap > -0.4) {
            const allowed = stopGap <= 1.2 ? 0 : Math.sqrt(Math.max(0, 2 * 4.5 * (stopGap - 1.0)));
            desiredSpeed = Math.min(desiredSpeed, allowed);
          }
        }
      }

      // 3. Vehicle-to-Vehicle Collision Avoidance (Spatial Hash + Future Path Conflict!)
      this.queryNearbyVehicles(v.position.x, v.position.z, 26, nearVeh);

      // Precompute 2 lookahead points along V's actual future route (for turns/roundabouts!)
      const look1 = this._sampleAhead(v, v.halfLength + 4.0);
      const look2 = this._sampleAhead(v, v.halfLength + 9.5);
      const inIntersection = v.mode === 'connector';
      const enteringJunction = v.mode === 'lane' && distToEnd < v.halfLength + 9.0 && !v.lane.toNode.hasTrafficLight && v.lane.toNode.type !== 'bridge' && v.lane.toNode.type !== 'curve';

      let blockedByVehicle = false;

      for (let j = 0; j < nearVeh.length; j++) {
        const o = nearVeh[j];
        if (o === v) continue;

        const dx = o.position.x - v.position.x;
        const dz = o.position.z - v.position.z;
        const fwd = dx * fwdX + dz * fwdZ;
        const lat = Math.abs(dx * rx + dz * rz);
        const minGapSum = v.halfLength + o.halfLength;
        const latLimit = v.halfWidth + o.halfWidth + 0.52;

        // A. Direct forward car-following & immediate bumper protection
        if (fwd > 0.2 && fwd < minGapSum + 18.0 && lat < latLimit) {
          const hDot = fwdX * Math.sin(o.heading) + fwdZ * Math.cos(o.heading);
          const bumperGap = fwd - minGapSum;
          if (hDot > 0.25 || bumperGap < 5.5) {
            if (bumperGap < 2.2) {
              desiredSpeed = 0;
              blockedByVehicle = true;
            } else {
              const followSpd = o.speed + (bumperGap - 2.4) * 0.72;
              const safeBrake = Math.sqrt(Math.max(0, 2 * 4.5 * (bumperGap - 2.0)));
              desiredSpeed = Math.min(desiredSpeed, Math.max(0, Math.min(followSpd, safeBrake)));
              if (desiredSpeed < 1.2) blockedByVehicle = true;
            }
          }
        }

        // B. Lookahead path conflict (prevents clipping inside turns, merges & roundabouts!)
        const d1 = Math.hypot(o.position.x - look1.x, o.position.z - look1.z);
        const d2 = Math.hypot(o.position.x - look2.x, o.position.z - look2.z);
        const conflictR = v.halfWidth + o.halfWidth + 1.35;

        if (d1 < conflictR) {
          // Determine yield priority cleanly:
          // - Vehicles already inside a roundabout or connector have right-of-way over entering cars!
          // - Otherwise deterministic ID tie-breaker prevents mutual deadlocks!
          const oInRoundabout = o.mode === 'connector' && o.connector?.isRoundaboutArc;
          const vInRoundabout = v.mode === 'connector' && v.connector?.isRoundaboutArc;
          const mustYield =
            (oInRoundabout && !vInRoundabout) ||
            (o.mode === 'connector' && !inIntersection) ||
            (o.speed > v.speed + 1.5) ||
            (o.id < v.id);

          if (mustYield || d1 < v.halfWidth + o.halfWidth + 0.55) {
            desiredSpeed = 0;
            blockedByVehicle = true;
          }
        } else if (d2 < conflictR + 0.6 && (enteringJunction || inIntersection)) {
          const oInRoundabout = o.mode === 'connector' && o.connector?.isRoundaboutArc;
          if (oInRoundabout && !inIntersection) {
            desiredSpeed = Math.min(desiredSpeed, 2.2);
          } else if (o.id < v.id) {
            desiredSpeed = Math.min(desiredSpeed, 3.5);
          }
        }
      }

      // 4. Yield to Pedestrians on Crosswalks Ahead!
      if (pedestrianSystem) {
        pedestrianSystem.queryNearby(look1.x, look1.z, 9.5, nearPed);
        for (let p = 0; p < nearPed.length; p++) {
          const ped = nearPed[p];
          const dx = ped.position.x - v.position.x;
          const dz = ped.position.z - v.position.z;
          const fwd = dx * fwdX + dz * fwdZ;
          const lat = Math.abs(dx * rx + dz * rz);
          if (fwd > v.halfLength - 0.3 && fwd < v.halfLength + 9.5 && lat < v.halfWidth + 1.35) {
            const gap = fwd - v.halfLength;
            if (gap < 3.0) {
              desiredSpeed = 0;
            } else {
              desiredSpeed = Math.min(desiredSpeed, Math.sqrt(Math.max(0, 2 * 5.0 * (gap - 2.6))));
            }
          }
        }
      }

      // 5. Deadlock Safety (only at unsignalized yields if stuck > 4.2s and no immediate nose overlap)
      if (v.speed < 0.25 && !stoppedForSignal && blockedByVehicle) {
        v.waitTimer += step;
        if (v.waitTimer > 4.2) {
          // Creep gently forward if lowest-ID or overdue, clearing any rare 4-way stalemate
          desiredSpeed = Math.max(desiredSpeed, 3.2);
        }
      } else {
        v.waitTimer = 0;
      }

      // 6. Smooth Longitudinal Acceleration & Braking Dynamics
      const prevSpeed = v.speed;
      if (desiredSpeed > v.speed) {
        const accel = v.isBus || v.type === 'truck' ? 3.2 : 5.2;
        v.speed = Math.min(desiredSpeed, v.speed + accel * step);
      } else {
        const decel = desiredSpeed < 0.2 ? 9.5 : 6.8;
        v.speed = Math.max(desiredSpeed, v.speed - decel * step);
      }

      // Brake light flare state (smoothly lights up when decelerating or holding stopped!)
      const decelRate = (prevSpeed - v.speed) / Math.max(step, 0.001);
      const wantBrake = (decelRate > 1.2 || (v.speed < 0.45 && (stoppedForSignal || blockedByVehicle))) ? 1.0 : 0.0;
      v.braking += (wantBrake - v.braking) * Math.min(1, step * 12);

      // 7. Advance Distance Along Lane or Intersection Connector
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
          // Hold at unsignalized stop edge if another vehicle just claimed this intersection on this same frame
          const tn = v.lane.toNode;
          if (!tn.hasTrafficLight && !tn.isRoundabout && tn.type !== 'bridge' && tn.type !== 'curve') {
            const existing = this.junctionOccupants.get(tn.id);
            if (existing && existing !== v) {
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

      // 8. Smoothly Sample Pose + Road Slope Pitch + Gentle Corner Body Roll
      const s = samplePath(activePath.points, activePath.cum, v.dist);
      v.position.set(s.x, s.y + 0.02, s.z);

      const targetHeading = Math.atan2(s.tx, s.tz);
      let dh = targetHeading - v.heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      const turnStep = dh * Math.min(1, step * 11.0);
      v.heading += turnStep;

      const horiz = Math.hypot(s.tx, s.tz) || 1;
      const targetPitch = -Math.atan2(s.ty, horiz) + v.braking * 0.022;
      v.pitch += (targetPitch - v.pitch) * Math.min(1, step * 10);

      const targetRoll = clamp(-dh * v.speed * 0.015, -0.055, 0.055);
      v.roll += (targetRoll - v.roll) * Math.min(1, step * 8);

      v.velocity.set(Math.sin(v.heading) * v.speed, 0, Math.cos(v.heading) * v.speed);
    }

    this._syncInstances(dayState?.cityLightFactor || 0);
  }

  _syncInstances(nightFactor) {
    // 1. Update Vehicle Body / Cabin / Wheel InstancedMeshes
    for (const k of Object.keys(this.meshBuckets)) {
      const { list, bMesh, gMesh, wMesh } = this.meshBuckets[k];
      for (let i = 0; i < list.length; i++) {
        const v = list[i];
        if (v.hidden) {
          _dummy.position.set(0, -500, 0);
          _dummy.scale.setScalar(0.0001);
          _dummy.updateMatrix();
          bMesh.setMatrixAt(i, _dummy.matrix);
          gMesh.setMatrixAt(i, _dummy.matrix);
          wMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        _euler.set(v.pitch, v.heading, v.roll);
        _dummy.position.copy(v.position);
        _dummy.quaternion.setFromEuler(_euler);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        bMesh.setMatrixAt(i, _dummy.matrix);
        gMesh.setMatrixAt(i, _dummy.matrix);
        wMesh.setMatrixAt(i, _dummy.matrix);
      }
      bMesh.instanceMatrix.needsUpdate = true;
      gMesh.instanceMatrix.needsUpdate = true;
      wMesh.instanceMatrix.needsUpdate = true;
    }

    // Illuminated bus interior windows at night
    if (this.busGlassMat) {
      this.busGlassMat.emissiveIntensity = 0.04 + nightFactor * 1.45;
    }

    // 2. Taxi glowing roof signs
    if (this.taxiSignMesh) {
      this.taxiSignMat.emissiveIntensity = 0.25 + nightFactor * 2.1;
      for (let i = 0; i < this.taxis.length; i++) {
        const v = this.taxis[i];
        _euler.set(v.pitch, v.heading, v.roll);
        _dummy.quaternion.setFromEuler(_euler);
        _dummy.position.set(0, 1.58, -0.05).applyQuaternion(_dummy.quaternion).add(v.position);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        this.taxiSignMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.taxiSignMesh.instanceMatrix.needsUpdate = true;
    }

    // 3. Police livery stripe & alternating red/blue roof lightbars
    if (this.policeStripeMesh) {
      const flash = Math.sin(this.elapsed * 9.0) > 0;
      const fastFlash = Math.sin(this.elapsed * 20.0) > 0;
      for (let i = 0; i < this.policeCars.length; i++) {
        const v = this.policeCars[i];
        if (v.hidden) {
          _dummy.position.set(0, -500, 0);
          _dummy.scale.setScalar(0.0001);
          _dummy.updateMatrix();
          this.policeStripeMesh.setMatrixAt(i, _dummy.matrix);
          this.policeBarMesh.setMatrixAt(i * 2 + 0, _dummy.matrix);
          this.policeBarMesh.setMatrixAt(i * 2 + 1, _dummy.matrix);
          continue;
        }
        _euler.set(v.pitch, v.heading, v.roll);
        _dummy.quaternion.setFromEuler(_euler);
        _dummy.position.set(0, 0.56, 0).applyQuaternion(_dummy.quaternion).add(v.position);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        this.policeStripeMesh.setMatrixAt(i, _dummy.matrix);

        // High-intensity pursuit strobe when chasing or siren toggled!
        const urgent = (v.policePursuit || v.sirenActive) && !v.destroyed;
        const active = (!v.isParked || urgent) && !v.destroyed;
        const f = urgent ? fastFlash : flash;
        const leftLit = active && ((i % 2 === 0) ? f : !f);
        const rightLit = active && !leftLit;

        _dummy.position.set(-0.26, 1.57, -0.10).applyQuaternion(_dummy.quaternion).add(v.position);
        _dummy.scale.setScalar(urgent ? 1.25 : 1.0);
        _dummy.updateMatrix();
        this.policeBarMesh.setMatrixAt(i * 2 + 0, _dummy.matrix);
        _col.setHex(leftLit ? (urgent ? 0xff1e1e : 0xff2b2b) : 0x5c191c);
        this.policeBarMesh.setColorAt(i * 2 + 0, _col);

        _dummy.position.set(0.26, 1.57, -0.10).applyQuaternion(_dummy.quaternion).add(v.position);
        _dummy.updateMatrix();
        this.policeBarMesh.setMatrixAt(i * 2 + 1, _dummy.matrix);
        _col.setHex(rightLit ? (urgent ? 0x1ea8ff : 0x298cff) : 0x163459);
        this.policeBarMesh.setColorAt(i * 2 + 1, _col);
      }
      this.policeStripeMesh.instanceMatrix.needsUpdate = true;
      this.policeBarMesh.instanceMatrix.needsUpdate = true;
      if (this.policeBarMesh.instanceColor) this.policeBarMesh.instanceColor.needsUpdate = true;
    }

    // 4. Headlights & Dynamic Brake/Taillights on EVERY vehicle!
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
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

      const hlOn = !v.isParked && !v.destroyed && (nightFactor > 0.08 || v.policePursuit);
      const headHex = hlOn ? 0xfff8dc : v.isParked || v.destroyed ? 0x52565c : 0xdde6ea;

      const tailBright = !v.isParked && !v.destroyed && v.braking > 0.25;
      const tailHex = tailBright ? 0xff241c : (!v.isParked && !v.destroyed && nightFactor > 0.08) ? 0xc42018 : 0x591c1c;

      for (let s = 0; s < 2; s++) {
        const sx = s === 0 ? -spec.lightSpan : spec.lightSpan;

        _dummy.position.set(sx, spec.lightY, spec.frontZ).applyQuaternion(_dummy.quaternion).add(v.position);
        _dummy.updateMatrix();
        this.headlightInst.setMatrixAt(i * 2 + s, _dummy.matrix);
        _col.setHex(headHex);
        this.headlightInst.setColorAt(i * 2 + s, _col);

        _dummy.position.set(sx, spec.lightY, spec.rearZ).applyQuaternion(_dummy.quaternion).add(v.position);
        _dummy.updateMatrix();
        this.taillightInst.setMatrixAt(i * 2 + s, _dummy.matrix);
        _col.setHex(tailHex);
        this.taillightInst.setColorAt(i * 2 + s, _col);
      }
    }
    this.headlightInst.instanceMatrix.needsUpdate = true;
    this.taillightInst.instanceMatrix.needsUpdate = true;
    if (this.headlightInst.instanceColor) this.headlightInst.instanceColor.needsUpdate = true;
    if (this.taillightInst.instanceColor) this.taillightInst.instanceColor.needsUpdate = true;

    // 5. Headlight ground-projection beams & crimson taillight wash at dusk/night!
    const showBeams = nightFactor > 0.05;
    this.beamInst.visible = showBeams;
    this.tailWashInst.visible = showBeams;
    if (showBeams) {
      this.beamMat.opacity = clamp((nightFactor - 0.05) * 1.05, 0, 0.88);
      this.tailWashMat.opacity = clamp((nightFactor - 0.05) * 0.72, 0, 0.55);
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
        _dummy.scale.set(v.halfWidth / 0.92, 1, 1);
        _dummy.updateMatrix();
        this.beamInst.setMatrixAt(i, _dummy.matrix);

        // Brake flare expands the ruby rear light wash!
        const brakeScale = 0.85 + v.braking * 0.65;
        _dummy.scale.set(v.halfWidth / 0.92 * brakeScale, 1, brakeScale);
        _dummy.updateMatrix();
        this.tailWashInst.setMatrixAt(i, _dummy.matrix);
      }
      this.beamInst.instanceMatrix.needsUpdate = true;
      this.tailWashInst.instanceMatrix.needsUpdate = true;
    }
  }
}
