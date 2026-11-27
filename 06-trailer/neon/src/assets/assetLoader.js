/**
 * Solmara Asset Loader — Loads all CC0 3D GLB Models & Poly Haven PBR Textures once at startup.
 * Provides normalized, oriented templates for vehicles, animated characters, street props,
 * weapons, and PBR materials so every system runs with minimal draw calls and zero runtime stalls.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const MODEL_PATHS = {
  // Vehicles (Quaternius CC0)
  veh_sports:    './assets/models/vehicles/sports-car.glb',
  veh_sedan:     './assets/models/vehicles/car.glb',
  veh_suv:       './assets/models/vehicles/suv.glb',
  veh_taxi:      './assets/models/vehicles/taxi.glb',
  veh_police:    './assets/models/vehicles/police-car.glb',
  veh_bus:       './assets/models/vehicles/bus.glb',
  veh_truck:     './assets/models/vehicles/dump-truck.glb',
  veh_ambulance: './assets/models/vehicles/ambulance.glb',
  veh_firetruck: './assets/models/vehicles/fire-truck.glb',

  // Animated Skinned Characters (Quaternius CC0 Modular Men & Women)
  char_hero:         './assets/models/characters/hero_suit.glb',
  char_police:       './assets/models/characters/police_swat.glb',
  char_enemy:        './assets/models/characters/enemy_punk.glb',
  char_man_casual:   './assets/models/characters/man_casual.glb',
  char_man_casual2:  './assets/models/characters/man_casual2.glb',
  char_man_beach:    './assets/models/characters/man_beach.glb',
  char_man_worker:   './assets/models/characters/man_worker.glb',
  char_woman_casual: './assets/models/characters/woman_casual.glb',
  char_woman_formal: './assets/models/characters/woman_formal.glb',
  char_woman_suit:   './assets/models/characters/woman_suit.glb',

  // Street Props & Nature (Quaternius CC0)
  prop_lamp_single:  './assets/models/props/streetlight_single.glb',
  prop_lamp_double:  './assets/models/props/streetlight_double.glb',
  prop_lamp_modern:  './assets/models/props/street_light_modern.glb',
  prop_traffic_1:    './assets/models/props/traffic_light.glb',
  prop_traffic_2:    './assets/models/props/traffic_light_2.glb',
  prop_sign_stop:    './assets/models/props/sign_stop.glb',
  prop_sign_nopark:  './assets/models/props/sign_noparking.glb',
  prop_palm_1:       './assets/models/props/palm_1.glb',
  prop_palm_2:       './assets/models/props/palm_2.glb',
  prop_tree_common:  './assets/models/props/tree_common_1.glb',
  prop_tree_pine:    './assets/models/props/tree_pine_1.glb',
  prop_bush:         './assets/models/props/bush_1.glb',
  prop_bench:        './assets/models/props/bench_1.glb',
  prop_boat:         './assets/models/props/boat.glb',
  prop_boat_sail:    './assets/models/props/boat_sail.glb',
  prop_rooftop_ac:   './assets/models/props/rooftop_ac.glb',
  prop_rooftop_ant:  './assets/models/props/rooftop_antenna.glb',
  prop_crate:        './assets/models/props/crate.glb',
  prop_barrel:       './assets/models/props/barrel.glb',
  prop_barrier:      './assets/models/props/barrier.glb',

  // Weapons (Quaternius CC0)
  wpn_pistol: './assets/models/weapons/pistol.glb',
  wpn_smg:    './assets/models/weapons/smg.glb',
};

const TEXTURE_PATHS = {
  asphalt_diff:  { path: './assets/textures/asphalt_02_diff.jpg', srgb: true },
  asphalt_nor:   { path: './assets/textures/asphalt_02_nor.jpg', srgb: false },
  asphalt_rough: { path: './assets/textures/asphalt_02_rough.jpg', srgb: false },

  cobble_diff:   { path: './assets/textures/cobblestone_02_diff.jpg', srgb: true },
  cobble_nor:    { path: './assets/textures/cobblestone_02_nor.jpg', srgb: false },
  cobble_rough:  { path: './assets/textures/cobblestone_02_rough.jpg', srgb: false },

  concrete_diff: { path: './assets/textures/brushed_concrete_diff.jpg', srgb: true },
  concrete_nor:  { path: './assets/textures/brushed_concrete_nor.jpg', srgb: false },
  concrete_rough:{ path: './assets/textures/brushed_concrete_rough.jpg', srgb: false },

  roof_diff:     { path: './assets/textures/clay_roof_tiles_02_diff.jpg', srgb: true },
  roof_nor:      { path: './assets/textures/clay_roof_tiles_02_nor.jpg', srgb: false },
  roof_rough:    { path: './assets/textures/clay_roof_tiles_02_rough.jpg', srgb: false },
};

/**
 * Guarantee every vertex normal in a BufferGeometry is finite and unit-length.
 * When computeVertexNormals() runs on meshes containing degenerate/collinear triangles
 * (e.g., car.glb / taxi.glb), it outputs (0,0,0) normals which become NaN in vertex/fragment
 * normalize() and explode through UnrealBloomPass into huge black rectangles.
 */
function ensureValidNormals(geometry, fallbackNormals = null) {
  if (!geometry.attributes.normal) {
    geometry.computeVertexNormals();
  }
  const norm = geometry.attributes.normal;
  if (!norm) return;

  let fixed = false;
  for (let i = 0; i < norm.count; i++) {
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);
    const len = Math.hypot(nx, ny, nz);

    if (!Number.isFinite(len) || len < 1e-4) {
      let rx = 0, ry = 1, rz = 0;
      if (fallbackNormals && i * 3 + 2 < fallbackNormals.length) {
        const fx = fallbackNormals[i * 3];
        const fy = fallbackNormals[i * 3 + 1];
        const fz = fallbackNormals[i * 3 + 2];
        const flen = Math.hypot(fx, fy, fz);
        if (Number.isFinite(flen) && flen >= 1e-4) {
          rx = fx / flen;
          ry = fy / flen;
          rz = fz / flen;
        }
      }
      norm.setXYZ(i, rx, ry, rz);
      fixed = true;
    } else if (Math.abs(len - 1.0) > 1e-3) {
      norm.setXYZ(i, nx / len, ny / len, nz / len);
      fixed = true;
    }
  }
  if (fixed) norm.needsUpdate = true;
}

/**
 * Extract baked local-space mesh parts from a static GLB scene (applying all node transforms,
 * orientation correction, uniform scale, and grounding bottom at y=0, centered in X/Z).
 * Returns array of { geometry, material, name, matName } ready for InstancedMesh or Groups!
 */
export function extractNormalizedParts(root, { rotY = 0, targetHeight = null, targetLength = null, scale = null, centerXZ = true } = {}) {
  root.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(root);
  const rawSize = rawBox.getSize(new THREE.Vector3());

  let sc = scale || 1.0;
  if (targetHeight && rawSize.y > 1e-4) {
    sc = targetHeight / rawSize.y;
  } else if (targetLength) {
    const rawLen = Math.abs(Math.sin(rotY)) > 0.7 ? rawSize.x : rawSize.z;
    if (rawLen > 1e-4) sc = targetLength / rawLen;
  }

  // Build wrapper to compute exact transformed bounding box
  const wrap = new THREE.Group();
  const clone = root.clone(true);
  clone.rotation.y = rotY;
  clone.scale.setScalar(sc);
  wrap.add(clone);
  wrap.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(wrap);
  const center = box.getCenter(new THREE.Vector3());
  const offsetX = centerXZ ? -center.x : 0;
  const offsetY = -box.min.y;
  const offsetZ = centerXZ ? -center.z : 0;

  const shiftMat = new THREE.Matrix4().makeTranslation(offsetX, offsetY, offsetZ);
  const parts = [];

  wrap.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const g = obj.geometry.clone();
    const mWorld = new THREE.Matrix4().multiplyMatrices(shiftMat, obj.matrixWorld);
    g.applyMatrix4(mWorld);
    const authoredNormals = g.attributes.normal ? new Float32Array(g.attributes.normal.array) : null;
    g.computeVertexNormals();
    ensureValidNormals(g, authoredNormals);
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    parts.push({
      name: obj.name || '',
      matName: mat?.name || '',
      geometry: g,
      material: mat ? mat.clone() : new THREE.MeshStandardMaterial({ color: 0xcccccc }),
    });
  });

  const finalSize = box.getSize(new THREE.Vector3());
  return { parts, size: finalSize };
}

/** Merge an array of BufferGeometries (matching attributes: position, normal, optional uv) */
export function mergeBufferGeometries(geos) {
  if (geos.length === 0) return null;
  if (geos.length === 1) return geos[0].clone();

  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let hasUV = geos.every((g) => Boolean(g.attributes.uv));
  let offset = 0;

  for (const g of geos) {
    const pos = g.attributes.position;
    ensureValidNormals(g);
    const norm = g.attributes.normal;
    const uv = hasUV ? g.attributes.uv : null;
    const idx = g.index;

    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
      if (uv) uvs.push(uv.getX(i), uv.getY(i));
    }
    if (idx) {
      for (let i = 0; i < idx.count; i++) indices.push(idx.getX(i) + offset);
    } else {
      for (let i = 0; i < pos.count; i++) indices.push(i + offset);
    }
    offset += pos.count;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  if (hasUV) out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  out.setIndex(indices);
  return out;
}

/**
 * Merge an array of { geometry, material } parts into ONE single vertex-colored BufferGeometry
 * so complex multi-material GLBs render in a single GPU InstancedMesh draw call!
 */
export function mergeColoredParts(parts, { defaultHex = 0xcccccc, colorOverrideFn = null } = {}) {
  if (!parts || parts.length === 0) return null;
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];
  const tmpCol = new THREE.Color();
  let offset = 0;

  for (const part of parts) {
    const g = part.geometry;
    const pos = g.attributes.position;
    ensureValidNormals(g);
    const norm = g.attributes.normal;
    const vColAttr = g.attributes.color;
    const idx = g.index;

    const overrideHex = colorOverrideFn ? colorOverrideFn(part) : null;
    if (overrideHex !== null && overrideHex !== undefined) {
      tmpCol.setHex(overrideHex);
    } else if (part.material && part.material.color) {
      tmpCol.copy(part.material.color);
    } else {
      tmpCol.setHex(defaultHex);
    }

    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
      if (vColAttr && overrideHex === null) {
        colors.push(vColAttr.getX(i) * tmpCol.r, vColAttr.getY(i) * tmpCol.g, vColAttr.getZ(i) * tmpCol.b);
      } else {
        colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
      }
    }

    if (idx) {
      for (let i = 0; i < idx.count; i++) indices.push(idx.getX(i) + offset);
    } else {
      for (let i = 0; i < pos.count; i++) indices.push(i + offset);
    }
    offset += pos.count;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  out.setIndex(indices);
  return out;
}

/**
 * Clone a rigged SkinnedMesh character safely using SkeletonUtils.clone
 * with optional height normalization and material cloning for unique tinting.
 */
export function cloneSkinnedCharacter(gltf, { targetHeight = 1.78, cloneMaterials = false } = {}) {
  const cloned = SkeletonUtils.clone(gltf.scene);
  cloned.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(cloned);
  const size = box.getSize(new THREE.Vector3());
  const sc = size.y > 0.05 ? targetHeight / size.y : 1.0;

  const wrapper = new THREE.Group();
  cloned.scale.setScalar(sc);
  cloned.position.y = -box.min.y * sc;
  wrapper.add(cloned);

  cloned.traverse((o) => {
    if (o.isMesh) {
      o.frustumCulled = false;
      if (o.geometry) ensureValidNormals(o.geometry);
      if (cloneMaterials && o.material) {
        o.material = Array.isArray(o.material)
          ? o.material.map((m) => m.clone())
          : o.material.clone();
      }
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.roughness !== undefined) m.roughness = Math.max(0.45, m.roughness * 0.9);
        if (m.metalness !== undefined) m.metalness = Math.min(0.35, m.metalness);
      }
    }
  });

  return { root: wrapper, model: cloned, scale: sc };
}

/** Load all CC0 GLBs and Poly Haven PBR textures via bounded concurrency pool (safe for simple static HTTP servers!) */
export async function loadAllAssets(renderer, onProgress = null) {
  const gltfLoader = new GLTFLoader();
  const texLoader = new THREE.TextureLoader();
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const modelKeys = Object.keys(MODEL_PATHS);
  const texKeys = Object.keys(TEXTURE_PATHS);
  const total = modelKeys.length + texKeys.length;
  let loaded = 0;

  const tick = (label) => {
    loaded++;
    onProgress?.(loaded, total, label);
  };

  const models = {};
  const textures = {};

  const jobs = [
    ...modelKeys.map((key) => ({ kind: 'model', key })),
    ...texKeys.map((key) => ({ kind: 'tex', key })),
  ];

  const runJob = async (job) => {
    if (job.kind === 'model') {
      const url = MODEL_PATHS[job.key];
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          models[job.key] = await gltfLoader.loadAsync(url);
          break;
        } catch (err) {
          if (attempt === 1) {
            console.warn(`[Solmara Assets] Failed to load model ${job.key} (${url}):`, err);
          }
        }
      }
      tick(job.key);
    } else {
      const cfg = TEXTURE_PATHS[job.key];
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const tex = await texLoader.loadAsync(cfg.path);
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.anisotropy = aniso;
          tex.colorSpace = cfg.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          tex.needsUpdate = true;
          textures[job.key] = tex;
          break;
        } catch (err) {
          if (attempt === 1) {
            console.warn(`[Solmara Assets] Failed to load texture ${job.key} (${cfg.path}):`, err);
          }
        }
      }
      tick(job.key);
    }
  };

  // Run 6 parallel loaders so local python -m http.server stays fast & never drops sockets
  let cursor = 0;
  const workerCount = Math.min(6, jobs.length);
  const workers = Array.from({ length: workerCount }, async () => {
    while (cursor < jobs.length) {
      const idx = cursor++;
      await runJob(jobs[idx]);
    }
  });

  await Promise.all(workers);
  return { models, textures };
}
