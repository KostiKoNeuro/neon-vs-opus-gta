/**
 * Road-Conforming Terrain Mesh, Merged Masonry Seawalls, Grand Canal Quays,
 * La Ribera Boardwalk, and Craggy Mediterranean Sierra Mountains.
 */

import * as THREE from 'three';
import { CANAL, CITY_META, clamp, smoothstep, lerp } from './config.js';
import { getTerrainHeight } from './terrain.js';

/** Fast indexed box accumulator so all seawalls, copings & docks merge into ~4 draw calls! */
class StaticBoxBucket {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.uvs = [];
    this.indices = [];
  }

  addBox(cx, cy, cz, w, h, d, rotY = 0, tileSize = 5.0) {
    const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
    const cos = Math.cos(rotY), sin = Math.sin(rotY);
    const rot = (lx, ly, lz) => [
      cx + lx * cos + lz * sin,
      cy + ly,
      cz - lx * sin + lz * cos,
    ];
    const rotN = (nx, ny, nz) => [
      nx * cos + nz * sin,
      ny,
      -nx * sin + nz * cos,
    ];

    const uW = w / tileSize;
    const uD = d / tileSize;
    const vH = h / tileSize;

    const pushFace = (a, b, c, e, nx, ny, nz, uM, vM) => {
      const p0 = rot(...a), p1 = rot(...b), p2 = rot(...c), p3 = rot(...e);
      const n = rotN(nx, ny, nz);
      const base = this.positions.length / 3;
      this.positions.push(...p0, ...p1, ...p2, ...p3);
      this.normals.push(...n, ...n, ...n, ...n);
      this.uvs.push(0, 0, uM, 0, uM, vM, 0, vM);
      this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };

    pushFace([-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd], 0, 0, 1, uW, vH);
    pushFace([hw, -hh, -hd], [-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd], 0, 0, -1, uW, vH);
    pushFace([hw, -hh, hd], [hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd], 1, 0, 0, uD, vH);
    pushFace([-hw, -hh, -hd], [-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd], -1, 0, 0, uD, vH);
    pushFace([-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd], [-hw, hh, -hd], 0, 1, 0, uW, uD);
  }

  toMesh(material, castShadow = true, receiveShadow = true) {
    if (this.positions.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geo.setIndex(this.indices);
    const m = new THREE.Mesh(geo, material);
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    return m;
  }
}

export function buildTerrainAndQuays(cityData, materials) {
  const group = new THREE.Group();
  group.name = 'TerrainAndQuays';

  const { roadGraph } = cityData;
  const size = CITY_META.worldHalfSize * 2;
  const segs = 236;

  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const count = pos.count;
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, x / 28, z / 28);

    let y = getTerrainHeight(x, z);

    // Conform gently under road corridors so terrain never pokes through roads
    if (y > 0.6) {
      const nearest = roadGraph.findNearestRoad(x, z, { includeBridges: false });
      if (nearest && nearest.dist < nearest.edge.corridorHalfWidth + 4.5) {
        const blend = smoothstep(
          nearest.edge.corridorHalfWidth + 4.5,
          nearest.edge.corridorHalfWidth - 0.5,
          nearest.dist
        );
        const roadTargetY = nearest.point.y - 0.16;
        y = lerp(y, Math.min(y, roadTargetY), blend);
      }
    }

    pos.setY(i, y);
  }

  geo.computeVertexNormals();
  const norm = geo.attributes.normal;

  const cSeaDeep = new THREE.Color(0x135a6c);
  const cSeaShallow = new THREE.Color(0x3ab0b2);
  const cWetSand = new THREE.Color(0xd2aa78);
  const cDrySand = new THREE.Color(0xf0d6a4);
  const cUrbanBase = new THREE.Color(0xd3c6b0);
  const cSolvanaGround = new THREE.Color(0xcab99c);
  const cParkGrass = new THREE.Color(0x6d9950);
  const cHillGrass = new THREE.Color(0x7c9752);
  const cOliveScrub = new THREE.Color(0x678048);
  const cCliffRock = new THREE.Color(0xb0967b);
  const cDarkRock = new THREE.Color(0x826d5a);
  const cPortConcrete = new THREE.Color(0xa69f95);
  const tmp = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = norm.getY(i);

    if (y < -0.1) {
      const t = smoothstep(-4.2, -0.1, y);
      tmp.copy(cSeaDeep).lerp(cSeaShallow, t);
    } else if (x >= -425 && x <= -135 && z > 147 && z < 214) {
      const wetT = smoothstep(0.0, 0.9, y);
      tmp.copy(cWetSand).lerp(cDrySand, wetT);
    } else {
      const inPark = z < -185 && x > -145 && x < 245;
      const inPorto = x > 268 && z > -100 && z < 238;
      const inSolvana = x < -105 && z < 20 && z > -305;
      const inAurelia = x > -68 && x <= 268 && z >= -185 && z <= 154;
      const inRibera = x < -105 && z >= 20 && z <= 150;

      if (inPark) {
        const v = 0.5 + 0.5 * Math.sin(x * 0.04) * Math.cos(z * 0.04);
        tmp.copy(cParkGrass).lerp(cHillGrass, v * 0.48);
      } else if (inPorto) {
        tmp.copy(cPortConcrete);
      } else if (inAurelia || inRibera) {
        tmp.copy(cUrbanBase);
      } else if (inSolvana) {
        // Warm Mediterranean terracotta courtyard earth with subtle hillside garden grass patches
        const patch = 0.5 + 0.5 * Math.sin(x * 0.055) * Math.cos(z * 0.055);
        tmp.copy(cSolvanaGround).lerp(cHillGrass, patch * 0.34);
      } else {
        const scrubT = 0.5 + 0.5 * Math.sin(x * 0.025 + z * 0.02);
        tmp.copy(cHillGrass).lerp(cOliveScrub, scrubT);
      }

      const slopeRock = smoothstep(0.90, 0.70, ny);
      if (slopeRock > 0.01) {
        const darkMix = smoothstep(0.70, 0.44, ny);
        const rockCol = cCliffRock.clone().lerp(cDarkRock, darkMix * 0.48);
        tmp.lerp(rockCol, slopeRock);
      }
      if (y < 1.35 && !(x >= -425 && x <= -135 && z > 147)) {
        tmp.lerp(cCliffRock, smoothstep(1.35, 0.1, y) * 0.75);
      }
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const terrainMesh = new THREE.Mesh(geo, materials.terrain);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // ---- Merged Masonry Seawalls, Canal Quays, Promenades & Marina Docks (5 draw calls!) ----
  const stoneBkt = new StaticBoxBucket();
  const marbleBkt = new StaticBoxBucket();
  const walkBkt = new StaticBoxBucket();
  const woodBkt = new StaticBoxBucket();
  const ironBkt = new StaticBoxBucket();
  const quayY = CITY_META.quayElevation;

  function addQuayWall(x1, z1, x2, z2, thickness = 2.6, topY = quayY + 0.08) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) return;
    const h = topY + 2.2;
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;
    const angle = -Math.atan2(dz, dx);

    stoneBkt.addBox(cx, topY - h * 0.5, cz, len, h, thickness, angle, 5.5);
    marbleBkt.addBox(cx, topY + 0.12, cz, len + 0.2, 0.28, thickness + 0.45, angle, 4.0);
  }

  // Grand Canal West & East Stone Embankments + Ornate Iron Railings
  addQuayWall(CANAL.minX - 1.1, CANAL.startZ, CANAL.minX - 1.1, 152, 2.4);
  addQuayWall(CANAL.maxX + 1.1, CANAL.startZ, CANAL.maxX + 1.1, 152, 2.4);

  // Low decorative wrought-iron canal balustrades with stone bollards along both canal edges!
  for (const rx of [CANAL.minX - 1.2, CANAL.maxX + 1.2]) {
    for (let rz = -165; rz <= 102; rz += 10) {
      if (Math.abs(rz - 20) < 12 || Math.abs(rz + 80) < 12) continue;
      marbleBkt.addBox(rx, quayY + 0.55, rz, 0.45, 0.95, 0.45, 0, 2);
      if (rz + 10 <= 102 && Math.abs(rz + 5 - 20) >= 12 && Math.abs(rz + 5 + 80) >= 12) {
        ironBkt.addBox(rx, quayY + 0.85, rz + 5, 0.12, 0.08, 9.6, 0, 2);
        ironBkt.addBox(rx, quayY + 0.48, rz + 5, 0.08, 0.06, 9.6, 0, 2);
      }
    }
  }

  // Canal Walkways
  walkBkt.addBox(-109, quayY - 0.26, -30, 15, 0.6, 360, 0, 5.0);
  walkBkt.addBox(-59, quayY - 0.26, -30, 15, 0.6, 360, 0, 5.0);

  // Northern Canal Basin circular stone retaining ring
  const basinSegs = 28;
  for (let i = 0; i < basinSegs; i++) {
    const a0 = (i / basinSegs) * Math.PI * 2;
    const a1 = ((i + 1) / basinSegs) * Math.PI * 2;
    const midA = (a0 + a1) * 0.5;
    if (Math.sin(midA) > 0.82 && Math.abs(Math.cos(midA)) < 0.52) continue;
    const r = CANAL.basinRadius + 0.8;
    const x1 = CANAL.basinCenterX + Math.cos(a0) * r;
    const z1 = CANAL.basinCenterZ + Math.sin(a0) * r;
    const x2 = CANAL.basinCenterX + Math.cos(a1) * r;
    const z2 = CANAL.basinCenterZ + Math.sin(a1) * r;
    addQuayWall(x1, z1, x2, z2, 2.2, Math.max(quayY + 0.25, getTerrainHeight((x1 + x2) * 0.5, (z1 + z2) * 0.5)));
  }

  // Southern Waterfront Seawalls
  addQuayWall(-140, 151.5, CANAL.minX - 1.5, 151.5, 2.8);
  addQuayWall(CANAL.maxX + 1.5, 151.5, 286, 151.5, 2.8);
  addQuayWall(286, 151.5, 304, 231.5, 2.8);
  addQuayWall(304, 231.5, 438, 231.5, 3.0);
  addQuayWall(438, 231.5, 438, -108, 3.2);

  // Waterfront Promenades & Boardwalk
  marbleBkt.addBox(96, quayY - 0.24, 141.5, 326, 0.6, 20, 0, 5.0);
  woodBkt.addBox(-274, quayY - 0.2, 142, 268, 0.6, 12, 0, 5.0);
  addQuayWall(-408, 148, -140, 148, 1.4, quayY + 0.12);
  walkBkt.addBox(372, quayY - 0.28, 62, 130, 0.6, 336, 0, 6.0);

  // Floating Timber Marina Docks & Pilings
  function addMarinaFinger(x, zStart, length, width = 3.4) {
    woodBkt.addBox(x, 0.42, zStart + length * 0.5, width, 0.35, length, 0, 3.0);
    for (let pz = zStart + 4; pz <= zStart + length; pz += 9) {
      ironBkt.addBox(x - width * 0.45, 0.2, pz, 0.42, 3.8, 0.42, 0, 2);
      ironBkt.addBox(x + width * 0.45, 0.2, pz, 0.42, 3.8, 0.42, 0, 2);
    }
  }
  addMarinaFinger(-32, 152, 62, 3.6);
  addMarinaFinger(8, 152, 68, 3.6);
  addMarinaFinger(48, 152, 62, 3.6);
  woodBkt.addBox(8, 0.42, 168, 88, 0.35, 3.6, 0, 3.0);
  addMarinaFinger(-128, 152, 54, 3.4);

  for (const m of [
    stoneBkt.toMesh(materials.quayStone, true, true),
    marbleBkt.toMesh(materials.plazaMarble, true, true),
    walkBkt.toMesh(materials.sidewalk, false, true),
    woodBkt.toMesh(materials.woodPier, true, true),
    ironBkt.toMesh(materials.darkIron, true, true),
  ]) {
    if (m) group.add(m);
  }

  // ---- Distant Craggy Mediterranean Coastal Sierra Mountains ----
  group.add(buildDistantMountains());

  return group;
}

/** Multi-octave craggy ridge function for natural Mediterranean coastal sierra silhouettes */
function mountainRidge(u, v) {
  const r1 = 1.0 - Math.abs(Math.sin(u * 13.0 + 0.4 + Math.sin(v * 3.1) * 0.45));
  const r2 = 1.0 - Math.abs(Math.sin(u * 29.0 - 1.1 + v * 4.2));
  const r3 = Math.sin(u * 53.0 + v * 11.0) * 0.5 + 0.5;
  const peakBand = Math.pow(r1, 1.5) * 0.62 + Math.pow(r2, 1.8) * 0.28 + r3 * 0.10;
  return peakBand;
}

/**
 * Stylized Mediterranean Sierra Mountain Range wrapping behind the northern and
 * western bay horizon — faceted craggy limestone ridges & olive foothills fading
 * softly into golden-hour coastal mist.
 */
function buildDistantMountains() {
  const grp = new THREE.Group();
  grp.name = 'DistantMountains';

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.96,
    metalness: 0.0,
    flatShading: true,
  });

  const segsR = 22;
  const segsA = 110;
  const rInner = 640;
  const rOuter = 1950;

  const positions = [];
  const colors = [];
  const indices = [];

  const cFoot = new THREE.Color(0x6c825c);
  const cMidRock = new THREE.Color(0x9c8b7e);
  const cCrag = new THREE.Color(0xcab6a6);
  const cHazePeak = new THREE.Color(0xdecbc0);
  const col = new THREE.Color();

  for (let ia = 0; ia <= segsA; ia++) {
    const u = ia / segsA;
    // Wrap gracefully from Far West (-162 deg) across North (-90 deg) to NE (-18 deg)
    const ang = lerp(-Math.PI * 0.92, -Math.PI * 0.10, u);
    const endFade = smoothstep(0.0, 0.18, u) * smoothstep(1.0, 0.80, u);

    for (let ir = 0; ir <= segsR; ir++) {
      const v = ir / segsR;
      const r = lerp(rInner, rOuter, v);
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;

      // Two layered range bands: nearer foothills + taller dramatic back sierra!
      const frontBand = Math.sin(clamp(v * 2.1, 0, 1) * Math.PI) * 0.48;
      const backBand = Math.sin(clamp((v - 0.18) / 0.82, 0, 1) * Math.PI);
      const crag = mountainRidge(u, v);
      const peakH = (frontBand * 85 + backBand * 185) * (0.38 + crag * 0.85) * endFade;
      const y = peakH - 9.0;

      positions.push(x, y, z);

      const ht = clamp(y / 205, 0, 1);
      col
        .copy(cFoot)
        .lerp(cMidRock, smoothstep(0.08, 0.42, ht))
        .lerp(cCrag, smoothstep(0.38, 0.72, ht))
        .lerp(cHazePeak, smoothstep(0.68, 1.0, ht) * 0.55);
      colors.push(col.r, col.g, col.b);
    }
  }

  for (let ia = 0; ia < segsA; ia++) {
    for (let ir = 0; ir < segsR; ir++) {
      const a = ia * (segsR + 1) + ir;
      const b = (ia + 1) * (segsR + 1) + ir;
      const c = (ia + 1) * (segsR + 1) + (ir + 1);
      const d = ia * (segsR + 1) + (ir + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, mat);
  grp.add(mesh);
  return grp;
}
