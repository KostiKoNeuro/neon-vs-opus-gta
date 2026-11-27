/**
 * Solmara Instanced Flora, Ornate Coastal Lamps, Café Terraces, Market Stalls,
 * Beach Loungers, Parked Coastal Cars & Harbor Sailboats.
 * Every InstancedMesh using per-instance colors keeps base material white (0xffffff)
 * so sunlit Mediterranean greens, lilacs, corals & pastel cars pop cleanly!
 */

import * as THREE from 'three';
import { createRNG, randRange, pick } from './config.js';
import { getTerrainHeight, isInCanal } from './terrain.js';
import { extractNormalizedParts, mergeBufferGeometries, mergeColoredParts } from '../assets/assetLoader.js';

const _dummy = new THREE.Object3D();
const _col = new THREE.Color();

/** Merge an array of positioned/scaled BufferGeometries into one single BufferGeometry */
function mergeSimpleGeos(parts) {
  const positions = [];
  const normals = [];
  const indices = [];
  let vertOffset = 0;

  for (const g of parts) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const idx = g.index;
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
    }
    if (idx) {
      for (let i = 0; i < idx.count; i++) indices.push(idx.getX(i) + vertOffset);
    } else {
      for (let i = 0; i < pos.count; i++) indices.push(i + vertOffset);
    }
    vertOffset += pos.count;
    g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  out.setIndex(indices);
  return out;
}

/** Curved palm trunk + lush 8-frond arched canopy */
function createPalmGeometries() {
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 8.2, 6, 6);
  const pos = trunkGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) + 4.1;
    const t = y / 8.2;
    pos.setX(i, pos.getX(i) + Math.pow(t, 1.8) * 1.15);
    pos.setY(i, y);
  }
  trunkGeo.computeVertexNormals();

  const frondPositions = [];
  const frondNormals = [];
  const frondIndices = [];
  const crownX = 1.15, crownY = 8.15;

  for (let f = 0; f < 9; f++) {
    const ang = (f / 9) * Math.PI * 2 + (f % 2) * 0.16;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const rx = -sa, rz = ca;
    const segs = 5;
    const len = 3.5 + (f % 2) * 0.55;
    const pitchBoost = f % 2 === 0 ? 0.55 : -0.15;
    const baseIdx = frondPositions.length / 3;

    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const dist = u * len;
      const droop = Math.sin(u * Math.PI * 0.75) * (0.9 + pitchBoost) - u * u * 1.45;
      const halfW = Math.sin(u * Math.PI) * 0.62;
      const cx = crownX + ca * dist;
      const cy = crownY + droop;
      const cz = sa * dist;

      frondPositions.push(cx - rx * halfW, cy - 0.1, cz - rz * halfW);
      frondNormals.push(0, 1, 0);
      frondPositions.push(cx, cy + 0.08, cz);
      frondNormals.push(0, 1, 0);
      frondPositions.push(cx + rx * halfW, cy - 0.1, cz + rz * halfW);
      frondNormals.push(0, 1, 0);

      if (s > 0) {
        const prev = baseIdx + (s - 1) * 3;
        const curr = baseIdx + s * 3;
        frondIndices.push(prev, curr, prev + 1, prev + 1, curr, curr + 1);
        frondIndices.push(prev + 1, curr + 1, prev + 2, prev + 2, curr + 1, curr + 2);
      }
    }
  }

  const crownGeo = new THREE.BufferGeometry();
  crownGeo.setAttribute('position', new THREE.Float32BufferAttribute(frondPositions, 3));
  crownGeo.setAttribute('normal', new THREE.Float32BufferAttribute(frondNormals, 3));
  crownGeo.setIndex(frondIndices);
  crownGeo.computeVertexNormals();

  return { trunkGeo, crownGeo };
}

/** Organic 3-tier Mediterranean Cypress Foliage Silhouette (never a sharp black triangle!) */
function createCypressCanopyGeo() {
  const p1 = new THREE.SphereGeometry(1.45, 8, 6);
  p1.scale(0.85, 2.3, 0.85);
  p1.translate(0, 3.8, 0);

  const p2 = new THREE.SphereGeometry(1.18, 8, 6);
  p2.scale(0.82, 2.2, 0.82);
  p2.translate(0, 6.2, 0);

  const p3 = new THREE.ConeGeometry(0.88, 3.4, 7);
  p3.translate(0, 8.8, 0);

  return mergeSimpleGeos([p1, p2, p3]);
}

/** Multi-cluster Mediterranean Umbrella Pine / Flowering Jacaranda Crown (4 sunlit puffy clusters!) */
function createUmbrellaCanopyGeo() {
  const c0 = new THREE.DodecahedronGeometry(2.35, 1);
  c0.scale(1.25, 0.62, 1.25);
  c0.translate(0, 5.2, 0);

  const c1 = new THREE.DodecahedronGeometry(1.8, 1);
  c1.scale(1.15, 0.65, 1.15);
  c1.translate(1.5, 4.7, 0.8);

  const c2 = new THREE.DodecahedronGeometry(1.75, 1);
  c2.scale(1.15, 0.65, 1.15);
  c2.translate(-1.45, 4.8, 0.7);

  const c3 = new THREE.DodecahedronGeometry(1.7, 1);
  c3.scale(1.15, 0.65, 1.15);
  c3.translate(0.1, 4.75, -1.55);

  return mergeSimpleGeos([c0, c1, c2, c3]);
}

/** Ornate Mediterranean Wrought-Iron Coastal Streetlamp Pole Geometry */
function createOrnateLampPoleGeo() {
  const plinth = new THREE.CylinderGeometry(0.18, 0.28, 0.9, 8);
  plinth.translate(0, 0.45, 0);
  const shaft = new THREE.CylinderGeometry(0.08, 0.14, 4.8, 7);
  shaft.translate(0, 3.25, 0);
  const collar = new THREE.CylinderGeometry(0.22, 0.14, 0.28, 8);
  collar.translate(0, 5.55, 0);
  const cap = new THREE.ConeGeometry(0.38, 0.35, 8);
  cap.translate(0, 6.28, 0);
  return mergeSimpleGeos([plinth, shaft, collar, cap]);
}

/** Stylized Compact Mediterranean Coastal Car Body + Cabin Geometries */
function createCarGeometries() {
  const lower = new THREE.BoxGeometry(1.85, 0.72, 4.15);
  lower.translate(0, 0.62, 0);
  const hood = new THREE.BoxGeometry(1.76, 0.34, 1.35);
  hood.translate(0, 1.05, 1.1);
  const bodyGeo = mergeSimpleGeos([lower, hood]);

  const cabinGeo = new THREE.BoxGeometry(1.62, 0.62, 2.05);
  cabinGeo.translate(0, 1.24, -0.22);

  const wParts = [];
  for (const sx of [-0.9, 0.9]) {
    for (const sz of [-1.25, 1.25]) {
      const w = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 10);
      w.rotateZ(Math.PI * 0.5);
      w.translate(sx, 0.34, sz);
      wParts.push(w);
    }
  }
  const wheelsGeo = mergeSimpleGeos(wParts);
  return { bodyGeo, cabinGeo, wheelsGeo };
}

export function buildFloraAndProps(cityData, materials, assets = null) {
  const group = new THREE.Group();
  group.name = 'FloraAndProps';
  const rng = createRNG(445566);

  const { roadGraph, buildings } = cityData;
  const animated = { boats: [] };

  function insideAnyBuilding(x, z, pad = 2.0) {
    for (let i = 0; i < buildings.length; i++) {
      const c = buildings[i].collider;
      if (x >= c.minX - pad && x <= c.maxX + pad && z >= c.minZ - pad && z <= c.maxZ + pad) {
        return true;
      }
    }
    return false;
  }

  const palms = [];
  const cypresses = [];
  const canopies = [];
  const lamps = [];
  const umbrellas = [];
  const cafeTables = [];
  const marketStalls = [];
  const planters = [];
  const benches = [];
  const loungers = [];
  const parkedCars = [];

  // A. Boulevard Median Palms, Streetlamps & Curb-Parked Cars
  const carPalette = [
    0xf5efe2, 0xd95f4a, 0x3b8ea5, 0xe8b548, 0x5c8068,
    0x334e68, 0xe29578, 0xc7d3d4, 0x8f5d52,
  ];

  for (const edge of roadGraph.edges) {
    if (edge.isHarborBridge || edge.isCanalBridge) continue;
    const pts = edge.points;

    if (edge.medianWidth >= 1.8) {
      let accum = 8;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const segLen = Math.hypot(b.x - a.x, b.z - a.z);
        if (accum > 21) {
          const mx = (a.x + b.x) * 0.5;
          const my = (a.y + b.y) * 0.5 + 0.22;
          const mz = (a.z + b.z) * 0.5;
          if (!roadGraph.nodes.some((n) => Math.hypot(mx - n.x, mz - n.z) < 18)) {
            palms.push({ x: mx, y: my, z: mz, scale: randRange(rng, 0.88, 1.18), rot: randRange(rng, 0, Math.PI * 2) });
          }
          accum = 0;
        }
        accum += segLen;
      }
    }

    let lampAccum = 12;
    let sideToggle = 1;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const segLen = Math.hypot(dx, dz) || 1;
      lampAccum += segLen;
      if (lampAccum >= 28) {
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5 + 0.18;
        const mz = (a.z + b.z) * 0.5;
        const rx = -dz / segLen, rz = dx / segLen;
        const off = edge.halfWidth + 0.65;
        const lx = mx + rx * sideToggle * off;
        const lz = mz + rz * sideToggle * off;
        const nearPlayerSpawn = Math.hypot(lx - 52.5, lz - 28.1) < 11.5;
        if (!nearPlayerSpawn && !roadGraph.nodes.some((n) => Math.hypot(lx - n.x, lz - n.z) < 13)) {
          lamps.push({ x: lx, y: my, z: lz, rot: Math.atan2(rz * -sideToggle, rx * -sideToggle) });
        }

        sideToggle *= -1;
        lampAccum = 0;
      }
    }
  }

  // B. La Ribera Boardwalk & Aurelia Waterfront Esplanade Palms, Lamps, Planters & Benches
  for (let x = -396; x <= -146; x += 14) {
    if (Math.abs(x + 255) < 13) continue;
    palms.push({ x, y: 2.7, z: 136.5, scale: randRange(rng, 0.95, 1.28), rot: randRange(rng, 0, Math.PI * 2) });
    if (rng() < 0.48) {
      palms.push({ x: x + 4, y: getTerrainHeight(x + 4, 155), z: 155, scale: randRange(rng, 0.85, 1.15), rot: randRange(rng, 0, Math.PI * 2) });
    }
    benches.push({ x: x + 7.0, y: 2.72, z: 146.5, rot: 0 });
  }
  for (let x = -54; x <= 218; x += 16) {
    if (Math.abs(x - 115) < 14) continue;
    palms.push({ x, y: 2.66, z: 145.5, scale: randRange(rng, 0.95, 1.25), rot: randRange(rng, 0, Math.PI * 2) });
    lamps.push({ x: x + 8, y: 2.66, z: 149.2, rot: Math.PI * 0.5 });
    benches.push({ x: x + 8, y: 2.66, z: 146.0, rot: 0 });
    planters.push({ x: x + 4, y: 2.66, z: 141.5 });
  }

  // C. Canale Verde Lively Café Terraces, Striped Market Stalls, Planters & Lamps (Both Quays!)
  const cafeColors = [0xd9563e, 0x288c94, 0xeba938, 0xf7f1e6, 0x3f8c6a];
  for (let z = -158; z <= 104; z += 11) {
    if (Math.abs(z - 20) < 16 || Math.abs(z + 80) < 16) continue;
    for (const qx of [-106.5, -61.5]) {
      const towardCanal = qx < -84 ? 1 : -1;
      if (Math.abs(z) % 22 < 11) {
        lamps.push({ x: qx + towardCanal * 4.4, y: 2.66, z, rot: 0 });
      }
      // Every café spot gets an umbrella + round bistro table + planter box!
      const uCol = pick(rng, cafeColors);
      umbrellas.push({ x: qx, y: 2.66, z: z + 3.5, scale: 1.05, color: uCol });
      cafeTables.push({ x: qx, y: 2.66, z: z + 3.5 });
      planters.push({ x: qx + towardCanal * 3.8, y: 2.66, z: z + 3.5 });

      // Periodic vibrant striped market stalls along the outer promenade!
      if (rng() < 0.36) {
        marketStalls.push({
          x: qx - towardCanal * 3.4,
          y: 2.66,
          z: z - 2.0,
          rot: towardCanal > 0 ? 0 : Math.PI,
          color: pick(rng, cafeColors),
        });
      }
    }
  }

  // D. La Ribera Golden Beach Parasols & Sun Loungers!
  const beachCols = [0xe86e58, 0x2fa3a8, 0xf2b544, 0xf7f2e8, 0x4592c4];
  for (let x = -392; x <= -152; x += 12) {
    if (Math.abs(x + 255) < 17) continue;
    for (const bz of [165, 179]) {
      const bx = x + randRange(rng, -2.0, 2.0);
      const bzz = bz + randRange(rng, -1.8, 1.8);
      const by = getTerrainHeight(bx, bzz);
      if (by > 0.45) {
        const col = pick(rng, beachCols);
        umbrellas.push({ x: bx, y: by, z: bzz, scale: randRange(rng, 0.95, 1.15), color: col });
        loungers.push({ x: bx - 1.25, y: by + 0.14, z: bzz + 0.35, color: col });
        loungers.push({ x: bx + 1.25, y: by + 0.14, z: bzz + 0.35, color: 0xfaf5ec });
      }
    }
  }

  // E. Rich Sunlit Mediterranean Trees (Botanical Park, Solvana Hills, Cabo Helios & Street Plazas)
  const canopyPalette = [
    0x4f7f44, 0x5d8d4a, 0x436f41, 0x6c9450, // Natural sunlit olive & Mediterranean umbrella pines
    0x587a48, 0x7b8c52,                     // Warm coastal oaks & sage
    0x877ba6,                               // Subtle muted Mediterranean Jacaranda lilac
  ];

  // Jardines de Mirador botanical park (tuned density for lush look + 60 FPS on integrated GPUs!)
  for (let i = 0; i < 95; i++) {
    const tx = randRange(rng, -135, 240);
    const tz = randRange(rng, -365, -188);
    if (isInCanal(tx, tz, 6.0)) continue;
    if (Math.hypot(tx - 115, tz + 286) < 35) continue;
    if (Math.hypot(tx - 74, tz + 226) < 22) continue; // Keep Jardines Pergola clear
    if (roadGraph.overlapsRoad(tx, tz, 3.2)) continue;
    if (insideAnyBuilding(tx, tz, 3.5)) continue;
    const ty = getTerrainHeight(tx, tz);
    if (ty < 2.3) continue;

    const r = rng();
    if (r < 0.34) {
      cypresses.push({ x: tx, y: ty, z: tz, scale: randRange(rng, 0.90, 1.42) });
    } else if (r < 0.84) {
      canopies.push({ x: tx, y: ty, z: tz, scale: randRange(rng, 0.90, 1.42), color: pick(rng, canopyPalette) });
    } else {
      palms.push({ x: tx, y: ty, z: tz, scale: randRange(rng, 0.88, 1.18), rot: randRange(rng, 0, Math.PI * 2) });
    }
  }

  // Solvana Alta hillside & northern Mediterranean foothill cypresses & olive groves!
  for (let i = 0; i < 105; i++) {
    const tx = randRange(rng, -430, -108);
    const tz = randRange(rng, -475, 25);
    if (roadGraph.overlapsRoad(tx, tz, 2.5)) continue;
    if (insideAnyBuilding(tx, tz, 2.2)) continue;
    if (Math.hypot(tx + 275, tz + 180) < 18) continue;
    const ty = getTerrainHeight(tx, tz);
    if (ty < 2.5) continue;
    if (rng() < 0.52) {
      cypresses.push({ x: tx, y: ty, z: tz, scale: randRange(rng, 0.92, 1.50) });
    } else {
      canopies.push({ x: tx, y: ty, z: tz, scale: randRange(rng, 0.88, 1.45), color: pick(rng, tz < -330 ? canopyPalette.slice(0, 4) : canopyPalette) });
    }
  }

  // Olive groves & pine woods carpeting the green northern hills behind Jardines de Mirador & Cabo Helios!
  for (let i = 0; i < 62; i++) {
    const tx = randRange(rng, -110, 395);
    const tz = randRange(rng, -480, -335);
    if (isInCanal(tx, tz, 6.0)) continue;
    const ty = getTerrainHeight(tx, tz);
    if (ty < 4.0) continue;
    if (rng() < 0.42) {
      cypresses.push({ x: tx, y: ty, z: tz, scale: randRange(rng, 0.95, 1.60) });
    } else {
      canopies.push({ x: tx, y: ty, z: tz, scale: randRange(rng, 1.0, 1.65), color: pick(rng, canopyPalette.slice(0, 4)) });
    }
  }

  // Cabo Helios headland & Punta Faro coastal pines
  for (let i = 0; i < 52; i++) {
    const tx = randRange(rng, 235, 435);
    const tz = randRange(rng, -345, -108);
    if (Math.hypot(tx - 345, tz + 245) < 26) continue;
    if (roadGraph.overlapsRoad(tx, tz, 3.0)) continue;
    const ty = getTerrainHeight(tx, tz);
    if (ty < 3.5) continue;
    if (rng() < 0.50) {
      cypresses.push({ x: tx, y: ty, z: tz, scale: randRange(rng, 0.85, 1.40) });
    } else {
      canopies.push({ x: tx, y: ty, z: tz, scale: randRange(rng, 0.80, 1.32), color: pick(rng, canopyPalette.slice(0, 4)) });
    }
  }
  for (let i = 0; i < 28; i++) {
    const tx = randRange(rng, 58, 298);
    const tz = randRange(rng, 355, 412);
    if (Math.hypot(tx - 82, tz - 384) < 16) continue;
    if (Math.hypot(tx - 95, tz - 388) < 9) continue; // Keeper cottage
    if (roadGraph.overlapsRoad(tx, tz, 3.5)) continue;
    const ty = getTerrainHeight(tx, tz);
    if (ty < 2.2) continue;
    if (rng() < 0.40) {
      cypresses.push({ x: tx, y: ty, z: tz, scale: randRange(rng, 0.78, 1.22) });
    } else {
      canopies.push({ x: tx, y: ty, z: tz, scale: randRange(rng, 0.72, 1.12), color: pick(rng, canopyPalette.slice(0, 4)) });
    }
  }

  // Coastal limestone boulders framing Punta Faro rocky breakwater & Cabo Helios cliffs (1 draw call!)
  const rockPts = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const rx = 82 + Math.cos(a) * randRange(rng, 22, 42);
    const rz = 384 + Math.sin(a) * randRange(rng, 18, 34);
    const ry = getTerrainHeight(rx, rz);
    if (ry > -0.6 && ry < 6.5 && !roadGraph.overlapsRoad(rx, rz, 4.0)) {
      rockPts.push({ x: rx, y: ry, z: rz, sx: randRange(rng, 1.6, 3.8), sy: randRange(rng, 1.0, 2.4), sz: randRange(rng, 1.6, 3.6), rot: randRange(rng, 0, Math.PI * 2) });
    }
  }
  if (rockPts.length > 0) {
    const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xb29a80, roughness: 0.94, flatShading: true });
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockPts.length);
    rockInst.castShadow = true;
    rockInst.receiveShadow = true;
    rockPts.forEach((rk, i) => {
      _dummy.position.set(rk.x, rk.y + rk.sy * 0.2, rk.z);
      _dummy.rotation.set(i * 0.4, rk.rot, i * 0.2);
      _dummy.scale.set(rk.sx, rk.sy, rk.sz);
      _dummy.updateMatrix();
      rockInst.setMatrixAt(i, _dummy.matrix);
    });
    group.add(rockInst);
  }

  // Aurelia Core street trees & courtyard planters
  for (let i = 0; i < 66; i++) {
    const tx = randRange(rng, -42, 235);
    const tz = randRange(rng, -175, 112);
    if (roadGraph.overlapsRoad(tx, tz, 2.4)) continue;
    if (insideAnyBuilding(tx, tz, 2.4)) continue;
    if (Math.hypot(tx - 155, tz + 30) < 24 || Math.hypot(tx - 115, tz - 20) < 26) continue;
    const ty = getTerrainHeight(tx, tz);
    if (ty < 2.4) continue;
    canopies.push({ x: tx, y: ty, z: tz, scale: randRange(rng, 0.76, 1.14), color: pick(rng, canopyPalette) });
  }

  // ---- 2. Emit GPU InstancedMeshes Using Ready-Made CC0 GLB Props & Flora! ----
  const models = assets?.models || {};

  // Helper: build single-draw-call vertex-colored InstancedMesh from any static GLB!
  const buildMergedGLBGeo = (modelKey, { targetHeight = null, scale = null, rotY = 0, excludeMats = [], onlyMats = null, colorOverrideFn = null } = {}) => {
    const gltf = models[modelKey];
    if (!gltf) return null;
    const { parts } = extractNormalizedParts(gltf.scene, { targetHeight, scale, rotY, centerXZ: true });
    const filtered = parts.filter((p) => {
      if (onlyMats) return onlyMats.includes(p.matName);
      return !excludeMats.includes(p.matName);
    });
    if (filtered.length === 0) return null;
    return mergeColoredParts(filtered, { colorOverrideFn });
  };

  const propVCMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.76,
    metalness: 0.08,
  });
  const propMetalVCMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.55,
    envMapIntensity: 1.3,
  });

  // 2a. Coastal Palm Trees (Quaternius CC0 PalmTree_1.glb — instanced!)
  const glbPalmGeo = buildMergedGLBGeo('prop_palm_1', {
    targetHeight: 9.2,
    colorOverrideFn: (p) => {
      if (p.matName === 'Wood') return 0x8d6e52;
      if (p.matName === 'Green') return 0x5c9646;
      if (p.matName === 'DarkGreen') return 0x3f7539;
      return null;
    },
  });
  if (glbPalmGeo) {
    const palmInst = new THREE.InstancedMesh(glbPalmGeo, propVCMat, palms.length);
    palmInst.castShadow = true;
    palmInst.receiveShadow = true;
    palms.forEach((p, i) => {
      _dummy.position.set(p.x, p.y - 0.12, p.z);
      _dummy.rotation.set(0, p.rot, 0);
      _dummy.scale.setScalar(p.scale);
      _dummy.updateMatrix();
      palmInst.setMatrixAt(i, _dummy.matrix);
    });
    group.add(palmInst);
  } else {
    const { trunkGeo, crownGeo } = createPalmGeometries();
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x8d7258, roughness: 0.92 });
    const palmCrownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.74, side: THREE.DoubleSide });
    const palmTrunks = new THREE.InstancedMesh(trunkGeo, barkMat, palms.length);
    const palmCrowns = new THREE.InstancedMesh(crownGeo, palmCrownMat, palms.length);
    palmTrunks.castShadow = true;
    palmCrowns.castShadow = true;
    palms.forEach((p, i) => {
      _dummy.position.set(p.x, p.y - 0.15, p.z);
      _dummy.rotation.set(0, p.rot, 0);
      _dummy.scale.setScalar(p.scale);
      _dummy.updateMatrix();
      palmTrunks.setMatrixAt(i, _dummy.matrix);
      palmCrowns.setMatrixAt(i, _dummy.matrix);
      _col.setHex(i % 2 === 0 ? 0x5c9646 : 0x6ea650);
      palmCrowns.setColorAt(i, _col);
    });
    group.add(palmTrunks, palmCrowns);
  }

  // 2b. Mediterranean Pines & Cypresses (Quaternius CC0 PineTree_1.glb)
  const glbPineGeo = buildMergedGLBGeo('prop_tree_pine', {
    targetHeight: 9.6,
    colorOverrideFn: (p) => (p.matName === 'Wood' ? 0x7a5c44 : 0x3b6e44),
  });
  if (glbPineGeo && cypresses.length > 0) {
    const pineInst = new THREE.InstancedMesh(glbPineGeo, propVCMat, cypresses.length);
    pineInst.castShadow = false; // Hillside trees skip shadow pass for blazing 60 FPS!
    pineInst.receiveShadow = true;
    cypresses.forEach((c, i) => {
      _dummy.position.set(c.x, c.y - 0.18, c.z);
      _dummy.rotation.set(0, i * 1.1, 0);
      _dummy.scale.set(c.scale * 0.82, c.scale, c.scale * 0.82);
      _dummy.updateMatrix();
      pineInst.setMatrixAt(i, _dummy.matrix);
    });
    group.add(pineInst);
  }

  // 2c. Lush Broadleaf & Flowering Jacaranda Trees (Quaternius CC0 CommonTree_1.glb — split trunk & tintable foliage!)
  const treeGltf = models.prop_tree_common;
  if (treeGltf && canopies.length > 0) {
    const { parts } = extractNormalizedParts(treeGltf.scene, { targetHeight: 7.4, centerXZ: true });
    const trunkParts = parts.filter((p) => p.matName === 'Wood');
    const leafParts = parts.filter((p) => p.matName !== 'Wood');
    const tGeo = trunkParts.length ? mergeBufferGeometries(trunkParts.map((p) => p.geometry)) : null;
    const lGeo = leafParts.length ? mergeBufferGeometries(leafParts.map((p) => p.geometry)) : null;
    if (tGeo && lGeo) {
      const tMat = new THREE.MeshStandardMaterial({ color: 0x7a5f48, roughness: 0.92 });
      const lMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });
      const tInst = new THREE.InstancedMesh(tGeo, tMat, canopies.length);
      const lInst = new THREE.InstancedMesh(lGeo, lMat, canopies.length);
      lInst.castShadow = false; // Saves ~400k shadow-pass triangles for 55-60 FPS on integrated laptops!
      lInst.receiveShadow = true;
      canopies.forEach((t, i) => {
        _dummy.position.set(t.x, t.y - 0.16, t.z);
        _dummy.rotation.set(0, i * 2.3, 0);
        _dummy.scale.setScalar(t.scale);
        _dummy.updateMatrix();
        tInst.setMatrixAt(i, _dummy.matrix);
        lInst.setMatrixAt(i, _dummy.matrix);
        _col.setHex(t.color);
        lInst.setColorAt(i, _col);
      });
      if (lInst.instanceColor) lInst.instanceColor.needsUpdate = true;
      group.add(tInst, lInst);
    }
  }

  // 2d. Ornate European Wrought-Iron Coastal Streetlamps (Quaternius CC0 Streetlight_Single.glb!)
  const lampGltf = models.prop_lamp_single;
  if (lampGltf && lamps.length > 0) {
    const { parts } = extractNormalizedParts(lampGltf.scene, { targetHeight: 6.4, centerXZ: true });
    const bodyParts = parts.filter((p) => p.matName !== 'Light' && p.matName !== 'Glass');
    const bulbParts = parts.filter((p) => p.matName === 'Light' || p.matName === 'Glass');
    const lampBodyGeo = mergeColoredParts(bodyParts, { defaultHex: 0x1e332c });
    const lampBulbGeo = bulbParts.length
      ? mergeBufferGeometries(bulbParts.map((p) => p.geometry))
      : new THREE.SphereGeometry(0.26, 8, 8).translate(0, 5.9, 0);

    const poleMesh = new THREE.InstancedMesh(lampBodyGeo, propMetalVCMat, lamps.length);
    const globeMesh = new THREE.InstancedMesh(lampBulbGeo, materials.warmGlow, lamps.length);
    poleMesh.castShadow = false; // Saves ~135k thin-pole shadow triangles while keeping full streetlamp silhouette!
    lamps.forEach((l, i) => {
      _dummy.position.set(l.x, l.y, l.z);
      _dummy.rotation.set(0, l.rot, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      poleMesh.setMatrixAt(i, _dummy.matrix);
      globeMesh.setMatrixAt(i, _dummy.matrix);
    });
    group.add(poleMesh, globeMesh);
  } else {
    const poleGeo = createOrnateLampPoleGeo();
    const globeGeo = new THREE.SphereGeometry(0.30, 8, 8);
    globeGeo.translate(0, 5.9, 0);
    const poleMesh = new THREE.InstancedMesh(poleGeo, materials.darkIron, lamps.length);
    const globeMesh = new THREE.InstancedMesh(globeGeo, materials.warmGlow, lamps.length);
    lamps.forEach((l, i) => {
      _dummy.position.set(l.x, l.y, l.z);
      _dummy.rotation.set(0, l.rot, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      poleMesh.setMatrixAt(i, _dummy.matrix);
      globeMesh.setMatrixAt(i, _dummy.matrix);
    });
    group.add(poleMesh, globeMesh);
  }

  // 2e. Authentic European Street Signs (Stop & No Parking GLBs at road corners!)
  const stopSignSpots = [];
  const noParkSpots = [];
  for (const node of roadGraph.nodes) {
    if (node.isRoundabout || node.type === 'bridge' || node.type === 'curve' || node.type === 'endpoint') continue;
    const off = 8.4;
    const sx = node.x + off;
    const sz = node.z + off;
    if (!roadGraph.overlapsRoad(sx, sz, 0.5) && !insideAnyBuilding(sx, sz, 1.0)) {
      const sy = Math.max(getTerrainHeight(sx, sz), node.y) + 0.16;
      if (node.hasTrafficLight) noParkSpots.push({ x: sx, y: sy, z: sz, rot: Math.PI * 0.5 });
      else stopSignSpots.push({ x: sx, y: sy, z: sz, rot: 0 });
    }
  }
  const stopGeo = buildMergedGLBGeo('prop_sign_stop', { targetHeight: 2.75 });
  if (stopGeo && stopSignSpots.length > 0) {
    const inst = new THREE.InstancedMesh(stopGeo, propMetalVCMat, stopSignSpots.length);
    stopSignSpots.forEach((s, i) => {
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.rotation.set(0, s.rot, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      inst.setMatrixAt(i, _dummy.matrix);
    });
    group.add(inst);
  }
  const noParkGeo = buildMergedGLBGeo('prop_sign_nopark', { targetHeight: 2.75 });
  if (noParkGeo && noParkSpots.length > 0) {
    const inst = new THREE.InstancedMesh(noParkGeo, propMetalVCMat, noParkSpots.length);
    noParkSpots.forEach((s, i) => {
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.rotation.set(0, s.rot, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      inst.setMatrixAt(i, _dummy.matrix);
    });
    group.add(inst);
  }

  // 2f. Architectural Rooftop Detail (Real CC0 HVAC AC Units & Telecom Antennas — breaks up boxy skylines!)
  const acSpots = [];
  const antSpots = [];
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    if (b.archetype === 'med_villa' || b.archetype === 'warehouse' || b.archetype === 'silo_complex') continue;
    if (b.width < 9 || b.depth < 9) continue;
    const topY = b.y + b.height;
    acSpots.push({
      x: b.x + (i % 2 === 0 ? 1 : -1) * b.width * 0.22,
      y: topY,
      z: b.z + (i % 3 === 0 ? -1 : 1) * b.depth * 0.22,
      rot: (i % 4) * Math.PI * 0.5,
      scale: randRange(rng, 1.0, 1.45),
    });
    if (b.height > 18 && i % 2 === 0) {
      antSpots.push({
        x: b.x - b.width * 0.28,
        y: topY,
        z: b.z - b.depth * 0.26,
        rot: i * 0.7,
        scale: randRange(rng, 1.0, 1.5),
      });
    }
  }
  const acGeo = buildMergedGLBGeo('prop_rooftop_ac', { targetHeight: 1.55 });
  if (acGeo && acSpots.length > 0) {
    const inst = new THREE.InstancedMesh(acGeo, propMetalVCMat, acSpots.length);
    acSpots.forEach((s, i) => {
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.rotation.set(0, s.rot, 0);
      _dummy.scale.setScalar(s.scale);
      _dummy.updateMatrix();
      inst.setMatrixAt(i, _dummy.matrix);
    });
    group.add(inst);
  }
  const antGeo = buildMergedGLBGeo('prop_rooftop_ant', { targetHeight: 4.8 });
  if (antGeo && antSpots.length > 0) {
    const inst = new THREE.InstancedMesh(antGeo, propMetalVCMat, antSpots.length);
    antSpots.forEach((s, i) => {
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.rotation.set(0, s.rot, 0);
      _dummy.scale.setScalar(s.scale);
      _dummy.updateMatrix();
      inst.setMatrixAt(i, _dummy.matrix);
    });
    group.add(inst);
  }

  // 2g. Porto Ferro Dock & Market Crates / Barrels (CC0 GLBs)
  const crateSpots = [];
  const barrelSpots = [];
  for (let z = -10; z <= 165; z += 18) {
    crateSpots.push({ x: 405, y: 2.66, z, rot: z * 0.2 });
    barrelSpots.push({ x: 407.2, y: 2.66, z: z + 2.2, rot: z * 0.4 });
  }
  const crateGeo = buildMergedGLBGeo('prop_crate', { targetHeight: 1.15 });
  if (crateGeo && crateSpots.length > 0) {
    const inst = new THREE.InstancedMesh(crateGeo, propVCMat, crateSpots.length);
    crateSpots.forEach((s, i) => {
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.rotation.set(0, s.rot, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      inst.setMatrixAt(i, _dummy.matrix);
    });
    group.add(inst);
  }
  const barrelGeo = buildMergedGLBGeo('prop_barrel', { targetHeight: 1.05 });
  if (barrelGeo && barrelSpots.length > 0) {
    const inst = new THREE.InstancedMesh(barrelGeo, propVCMat, barrelSpots.length);
    barrelSpots.forEach((s, i) => {
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.rotation.set(0, s.rot, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      inst.setMatrixAt(i, _dummy.matrix);
    });
    group.add(inst);
  }

  // Beach Parasols & Canale Verde Café Umbrellas (Striped Mediterranean fabric!)
  const umbPoleGeo = new THREE.CylinderGeometry(0.05, 0.06, 2.5, 5);
  umbPoleGeo.translate(0, 1.25, 0);
  const umbTopGeo = new THREE.ConeGeometry(1.85, 0.72, 10);
  umbTopGeo.translate(0, 2.55, 0);
  const umbTopMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: materials.awningFabric.map,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });
  const umbPoles = new THREE.InstancedMesh(umbPoleGeo, materials.whiteMarble, umbrellas.length);
  const umbTops = new THREE.InstancedMesh(umbTopGeo, umbTopMat, umbrellas.length);
  umbTops.castShadow = true;
  umbrellas.forEach((u, i) => {
    _dummy.position.set(u.x, u.y, u.z);
    _dummy.rotation.set(0, i * 0.7, 0);
    _dummy.scale.setScalar(u.scale);
    _dummy.updateMatrix();
    umbPoles.setMatrixAt(i, _dummy.matrix);
    umbTops.setMatrixAt(i, _dummy.matrix);
    _col.setHex(u.color);
    umbTops.setColorAt(i, _col);
  });
  group.add(umbPoles, umbTops);

  // Bistro Café Tables & Sculpted Backed Chairs under Canale Verde Umbrellas (1 draw call!)
  const tblTop = new THREE.CylinderGeometry(0.85, 0.85, 0.08, 12);
  tblTop.translate(0, 0.82, 0);
  const tblLeg = new THREE.CylinderGeometry(0.07, 0.24, 0.8, 8);
  tblLeg.translate(0, 0.4, 0);
  const chairParts = [tblTop, tblLeg];
  for (const ang of [0, 2.1, 4.2]) {
    const cx = Math.cos(ang) * 1.12;
    const cz = Math.sin(ang) * 1.12;
    const seat = new THREE.BoxGeometry(0.46, 0.08, 0.46);
    seat.translate(cx, 0.46, cz);
    const back = new THREE.BoxGeometry(0.46, 0.48, 0.07);
    back.rotateY(-ang + Math.PI * 0.5);
    back.translate(cx + Math.cos(ang) * 0.2, 0.72, cz + Math.sin(ang) * 0.2);
    const leg = new THREE.CylinderGeometry(0.05, 0.06, 0.46, 5);
    leg.translate(cx, 0.23, cz);
    chairParts.push(seat, back, leg);
  }
  const cafeGeo = mergeSimpleGeos(chairParts);
  const cafeMesh = new THREE.InstancedMesh(cafeGeo, materials.whiteMarble, cafeTables.length);
  cafeMesh.castShadow = true;
  cafeTables.forEach((t, i) => {
    _dummy.position.set(t.x, t.y, t.z);
    _dummy.rotation.set(0, i * 0.9, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    cafeMesh.setMatrixAt(i, _dummy.matrix);
  });
  group.add(cafeMesh);

  // Terracotta Promenade Planter Boxes with Lush CC0 GLB Shrubs (2 draw calls!)
  const potGeo = new THREE.BoxGeometry(1.4, 0.72, 1.4);
  potGeo.translate(0, 0.36, 0);
  const glbBushGeo = buildMergedGLBGeo('prop_bush', { targetHeight: 1.05, colorOverrideFn: () => 0x4b8744 });
  const shrubGeo = glbBushGeo || (() => {
    const g = new THREE.DodecahedronGeometry(0.68, 1);
    g.scale(1.1, 0.72, 1.1);
    g.translate(0, 0.95, 0);
    return g;
  })();
  const potMat = new THREE.MeshStandardMaterial({ color: 0xb85e3e, roughness: 0.85 });
  const potInst = new THREE.InstancedMesh(potGeo, potMat, planters.length);
  const shrubInst = new THREE.InstancedMesh(shrubGeo, glbBushGeo ? propVCMat : new THREE.MeshStandardMaterial({ color: 0x4f8c49, roughness: 0.84 }), planters.length);
  planters.forEach((p, i) => {
    _dummy.position.set(p.x, p.y, p.z);
    _dummy.rotation.set(0, i * 0.4, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    potInst.setMatrixAt(i, _dummy.matrix);
    if (glbBushGeo) {
      _dummy.position.set(p.x, p.y + 0.56, p.z);
      _dummy.updateMatrix();
    }
    shrubInst.setMatrixAt(i, _dummy.matrix);
  });
  group.add(potInst, shrubInst);

  // Canale Verde Market Stalls (2 draw calls: timber counter + colorful striped canopy!)
  if (marketStalls.length > 0) {
    const counter = new THREE.BoxGeometry(1.5, 1.0, 3.6); counter.translate(0, 0.5, 0);
    const p1 = new THREE.CylinderGeometry(0.06, 0.06, 2.6, 5); p1.translate(-0.65, 1.3, -1.65);
    const p2 = new THREE.CylinderGeometry(0.06, 0.06, 2.6, 5); p2.translate(-0.65, 1.3, 1.65);
    const p3 = new THREE.CylinderGeometry(0.06, 0.06, 2.3, 5); p3.translate(0.65, 1.15, -1.65);
    const p4 = new THREE.CylinderGeometry(0.06, 0.06, 2.3, 5); p4.translate(0.65, 1.15, 1.65);
    const stallBaseGeo = mergeSimpleGeos([counter, p1, p2, p3, p4]);
    const stallRoofGeo = new THREE.BoxGeometry(2.1, 0.14, 4.0);
    stallRoofGeo.rotateZ(-0.18);
    stallRoofGeo.translate(0, 2.52, 0);

    const stallBases = new THREE.InstancedMesh(stallBaseGeo, materials.woodPier, marketStalls.length);
    const stallRoofs = new THREE.InstancedMesh(stallRoofGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), marketStalls.length);
    stallRoofs.castShadow = true;
    marketStalls.forEach((s, i) => {
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.rotation.set(0, s.rot, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      stallBases.setMatrixAt(i, _dummy.matrix);
      stallRoofs.setMatrixAt(i, _dummy.matrix);
      _col.setHex(s.color);
      stallRoofs.setColorAt(i, _col);
    });
    group.add(stallBases, stallRoofs);
  }

  // Beach Sun Loungers on La Ribera Golden Sand (1 draw call!)
  const loungerGeo = new THREE.BoxGeometry(0.75, 0.22, 1.95);
  const loungerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const loungerInst = new THREE.InstancedMesh(loungerGeo, loungerMat, loungers.length);
  loungers.forEach((l, i) => {
    _dummy.position.set(l.x, l.y, l.z);
    _dummy.rotation.set(0.08, 0, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    loungerInst.setMatrixAt(i, _dummy.matrix);
    _col.setHex(l.color);
    loungerInst.setColorAt(i, _col);
  });
  group.add(loungerInst);

  // Waterfront Benches (Real CC0 GLB Bench!)
  const glbBenchGeo = buildMergedGLBGeo('prop_bench', { targetHeight: 0.96 });
  const benchGeo = glbBenchGeo || new THREE.BoxGeometry(2.2, 0.55, 0.75).translate(0, 0.35, 0);
  const benchMesh = new THREE.InstancedMesh(benchGeo, glbBenchGeo ? propVCMat : materials.woodPier, benches.length);
  benchMesh.castShadow = true;
  benches.forEach((b, i) => {
    _dummy.position.set(b.x, b.y, b.z);
    _dummy.rotation.set(0, b.rot, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    benchMesh.setMatrixAt(i, _dummy.matrix);
  });
  group.add(benchMesh);

  // Modernist Coastal Bus Shelters along Aurelia & Waterfront Avenues (2 draw calls!)
  const shelterSpots = [
    { x: 64, z: 29.2, rot: 0 },
    { x: 158, z: 10.8, rot: Math.PI },
    { x: 12, z: 130.8, rot: Math.PI },
    { x: 162, z: 130.8, rot: Math.PI },
    { x: -165, z: 130.8, rot: Math.PI },
    { x: 64, z: -70.8, rot: 0 },
  ];
  const shRoof = new THREE.BoxGeometry(5.2, 0.16, 2.0); shRoof.translate(0, 2.75, 0);
  const shP1 = new THREE.BoxGeometry(0.14, 2.75, 0.14); shP1.translate(-2.3, 1.37, -0.8);
  const shP2 = new THREE.BoxGeometry(0.14, 2.75, 0.14); shP2.translate(2.3, 1.37, -0.8);
  const shBench = new THREE.BoxGeometry(3.8, 0.45, 0.55); shBench.translate(0, 0.45, -0.45);
  const shFrameGeo = mergeSimpleGeos([shRoof, shP1, shP2, shBench]);
  const shGlassGeo = new THREE.BoxGeometry(4.5, 2.35, 0.08); shGlassGeo.translate(0, 1.45, -0.8);
  const shGlassMat = new THREE.MeshStandardMaterial({
    color: 0x8cc9d9,
    transparent: true,
    opacity: 0.42,
    roughness: 0.12,
    metalness: 0.3,
  });
  const shFrames = new THREE.InstancedMesh(shFrameGeo, materials.darkIron, shelterSpots.length);
  const shGlass = new THREE.InstancedMesh(shGlassGeo, shGlassMat, shelterSpots.length);
  shFrames.castShadow = true;
  shelterSpots.forEach((s, i) => {
    const sy = Math.max(getTerrainHeight(s.x, s.z), 2.6) + 0.18;
    _dummy.position.set(s.x, sy, s.z);
    _dummy.rotation.set(0, s.rot, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    shFrames.setMatrixAt(i, _dummy.matrix);
    shGlass.setMatrixAt(i, _dummy.matrix);
  });
  group.add(shFrames, shGlass);

  // Stage 2 VehicleSystem owns all moving & off-lane parked cars, and TrafficSignalSystem owns
  // all live 4-way signalized gantries, so static placeholders are omitted here.

  // ---- 4. La Ribera Lifeguard Towers ----
  for (const lx of [-328, -192]) {
    const lz = 178;
    const ly = getTerrainHeight(lx, lz);
    const tower = new THREE.Group();
    tower.position.set(lx, ly, lz);
    for (const sx of [-1.2, 1.2]) {
      for (const sz of [-1.2, 1.2]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.2, 0.22), materials.whiteMarble);
        leg.position.set(sx, 1.4, sz);
        tower.add(leg);
      }
    }
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.3, 2.6), materials.whiteMarble);
    cabin.position.y = 4.0;
    cabin.castShadow = true;
    tower.add(cabin);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.1, 4), materials.copperPatina);
    roof.rotation.y = Math.PI * 0.25;
    roof.position.y = 5.65;
    roof.castShadow = true;
    tower.add(roof);
    group.add(tower);
  }

  // ---- 5. Sculpted Moored Marina Sailboats, Open-Bay Yachts & Curved Canal Skiffs ----
  const hullWhite = new THREE.MeshStandardMaterial({ color: 0xfbf8f2, roughness: 0.35, metalness: 0.1 });
  const hullAccent = new THREE.MeshStandardMaterial({ color: 0x266c85, roughness: 0.45 });
  const sailCloth = new THREE.MeshStandardMaterial({ color: 0xfdfaf2, roughness: 0.85, side: THREE.DoubleSide });

  // Reusable sculpted yacht hull geometry (extruded pointed planform!)
  const boatShape = new THREE.Shape();
  boatShape.moveTo(-1.3, -3.8);
  boatShape.lineTo(1.3, -3.8);
  boatShape.lineTo(1.4, 1.6);
  boatShape.quadraticCurveTo(1.2, 4.2, 0, 5.4);
  boatShape.quadraticCurveTo(-1.2, 4.2, -1.4, 1.6);
  boatShape.closePath();
  const boatHullGeo = new THREE.ExtrudeGeometry(boatShape, { depth: 1.15, bevelEnabled: false, curveSegments: 8 });
  boatHullGeo.rotateX(Math.PI * 0.5);

  const sailShape = new THREE.Shape();
  sailShape.moveTo(0, 0); sailShape.lineTo(0, 8.4); sailShape.lineTo(-4.1, 0.2); sailShape.closePath();
  const sailGeo = new THREE.ShapeGeometry(sailShape);

  function makeSailboat(x, z, rotY, scale = 1.0, sailUp = false) {
    const b = new THREE.Group();
    b.position.set(x, 0.15, z);
    b.rotation.y = rotY;
    b.scale.setScalar(scale);

    const hull = new THREE.Mesh(boatHullGeo, hullWhite);
    hull.position.y = 1.05;
    hull.castShadow = true;
    b.add(hull);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.95, 3.3), hullWhite);
    cabin.position.set(0, 1.45, -0.4);
    b.add(cabin);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.25, 3.4), hullAccent);
    stripe.position.set(0, 1.55, -0.4);
    b.add(stripe);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 9.8, 6), materials.whiteMarble);
    mast.position.set(0, 5.8, 0.4);
    b.add(mast);

    if (sailUp) {
      const sail = new THREE.Mesh(sailGeo, sailCloth);
      sail.rotation.y = Math.PI * 0.5;
      sail.position.set(0.1, 1.9, 0.35);
      sail.castShadow = true;
      b.add(sail);
    }

    b.userData.phase = x * 0.13 + z * 0.09;
    animated.boats.push(b);
    group.add(b);
  }

  const marinaSlots = [
    [-38, 178, Math.PI * 0.5], [-26, 186, -Math.PI * 0.5], [-38, 198, Math.PI * 0.5],
    [2, 178, Math.PI * 0.5], [14, 188, -Math.PI * 0.5], [2, 202, Math.PI * 0.5], [14, 210, -Math.PI * 0.5],
    [42, 180, Math.PI * 0.5], [54, 192, -Math.PI * 0.5], [42, 204, Math.PI * 0.5],
    [-134, 176, Math.PI * 0.5], [-122, 192, -Math.PI * 0.5],
  ];
  for (const [bx, bz, rot] of marinaSlots) {
    makeSailboat(bx, bz, rot, randRange(rng, 0.88, 1.2), false);
  }

  const bayBoats = [
    [-125, 295, 0.45, 1.25], [-18, 285, 0.82, 1.15],
    [98, 255, -0.35, 1.3], [168, 315, 0.65, 1.2],
    [-190, 325, 0.25, 1.1], [338, 305, -0.55, 1.35],
  ];
  for (const [bx, bz, rot, sc] of bayBoats) {
    makeSailboat(bx, bz, rot, sc, true);
  }

  // Sculpted tapered wooden Canale Verde skiffs!
  const skiffShape = new THREE.Shape();
  skiffShape.moveTo(0, -3.1);
  skiffShape.quadraticCurveTo(1.05, -1.2, 0.95, 1.2);
  skiffShape.quadraticCurveTo(0.85, 2.4, 0, 3.1);
  skiffShape.quadraticCurveTo(-0.85, 2.4, -0.95, 1.2);
  skiffShape.quadraticCurveTo(-1.05, -1.2, 0, -3.1);
  const skiffGeo = new THREE.ExtrudeGeometry(skiffShape, { depth: 0.68, bevelEnabled: false, curveSegments: 8 });
  skiffGeo.rotateX(Math.PI * 0.5);

  for (const [cx, cz] of [[-97.0, 62], [-71.0, -22], [-97.0, -125], [-71.0, 86], [-97.0, -45], [-71.0, 42]]) {
    const skiff = new THREE.Mesh(skiffGeo, materials.woodPier);
    skiff.position.set(cx, 0.45, cz);
    skiff.castShadow = true;
    skiff.userData.phase = cz * 0.2;
    animated.boats.push(skiff);
    group.add(skiff);
  }

  return {
    group,
    animated,
    lampAnchors: lamps,
    cafeTables,
    loungers,
    busShelters: shelterSpots,
    benches,
  };
}
