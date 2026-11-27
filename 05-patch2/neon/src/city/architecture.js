/**
 * Procedural District Architecture & Shipping Container Yard Builder.
 * Builds 230+ varied multi-part Mediterranean villas (with L-wings, gable & hip roofs,
 * courtyard walls), Art-Deco limestone towers, sunlit aquamarine glass towers,
 * Streamline-Moderne hotels, canal market lofts, sawtooth warehouses, and container yards
 * merged cleanly by material into ~15 draw calls!
 */

import * as THREE from 'three';
import { DISTRICTS, createRNG, randRange, pick } from './config.js';
import { getTerrainHeight } from './terrain.js';

class ColoredBucket {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.uvs = [];
    this.colors = [];
    this.indices = [];
    this._col = new THREE.Color();
  }

  addBox(cx, cy, cz, w, h, d, hexColor = 0xffffff, { uvTileX = 12, uvTileY = 14, skipBottom = true } = {}) {
    this._col.setHex(hexColor);
    const r = this._col.r, g = this._col.g, b = this._col.b;
    const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
    const x0 = cx - hw, x1 = cx + hw;
    const y0 = cy - hh, y1 = cy + hh;
    const z0 = cz - hd, z1 = cz + hd;

    const uW = w / uvTileX;
    const uD = d / uvTileX;
    const vH = h / uvTileY;
    const vTop = d / uvTileX;

    const pushFace = (p0, p1, p2, p3, nx, ny, nz, uMax, vMax) => {
      const base = this.positions.length / 3;
      this.positions.push(...p0, ...p1, ...p2, ...p3);
      this.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
      this.uvs.push(0, 0, uMax, 0, uMax, vMax, 0, vMax);
      this.colors.push(r, g, b, r, g, b, r, g, b, r, g, b);
      this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };

    pushFace([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, 1, uW, vH);
    pushFace([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, 0, -1, uW, vH);
    pushFace([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 1, 0, 0, uD, vH);
    pushFace([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], -1, 0, 0, uD, vH);
    pushFace([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 0, 1, 0, uW, vTop);
    if (!skipBottom) {
      pushFace([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, -1, 0, uW, vTop);
    }
  }

  addWalls(cx, cy, cz, w, h, d, hexColor = 0xffffff, { uvTileX = 12, uvTileY = 14 } = {}) {
    this._col.setHex(hexColor);
    const r = this._col.r, g = this._col.g, b = this._col.b;
    const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
    const x0 = cx - hw, x1 = cx + hw;
    const y0 = cy - hh, y1 = cy + hh;
    const z0 = cz - hd, z1 = cz + hd;

    const uW = Math.max(1, Math.round(w / uvTileX));
    const uD = Math.max(1, Math.round(d / uvTileX));
    const vH = Math.max(0.5, Math.round((h / uvTileY) * 4) / 4);

    const pushFace = (p0, p1, p2, p3, nx, ny, nz, uMax, vMax) => {
      const base = this.positions.length / 3;
      this.positions.push(...p0, ...p1, ...p2, ...p3);
      this.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
      this.uvs.push(0, 0, uMax, 0, uMax, vMax, 0, vMax);
      this.colors.push(r, g, b, r, g, b, r, g, b, r, g, b);
      this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };

    pushFace([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, 1, uW, vH);
    pushFace([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, 0, -1, uW, vH);
    pushFace([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 1, 0, 0, uD, vH);
    pushFace([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], -1, 0, 0, uD, vH);
  }

  addTri(p0, p1, p2, uv0, uv1, uv2, hexColor = 0xffffff) {
    this._col.setHex(hexColor);
    const r = this._col.r, g = this._col.g, b = this._col.b;
    const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2];
    const bx = p2[0] - p0[0], by = p2[1] - p0[1], bz = p2[2] - p0[2];
    let nx = ay * bz - az * by;
    let ny = az * bx - ax * bz;
    let nz = ax * by - ay * bx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const base = this.positions.length / 3;
    this.positions.push(...p0, ...p1, ...p2);
    this.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.uvs.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1]);
    this.colors.push(r, g, b, r, g, b, r, g, b);
    this.indices.push(base, base + 1, base + 2);
  }

  addQuad(p0, p1, p2, p3, uv0, uv1, uv2, uv3, hexColor = 0xffffff) {
    this._col.setHex(hexColor);
    const r = this._col.r, g = this._col.g, b = this._col.b;
    const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2];
    const bx = p2[0] - p0[0], by = p2[1] - p0[1], bz = p2[2] - p0[2];
    let nx = ay * bz - az * by;
    let ny = az * bx - ax * bz;
    let nz = ax * by - ay * bx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const base = this.positions.length / 3;
    this.positions.push(...p0, ...p1, ...p2, ...p3);
    this.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.uvs.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1], uv3[0], uv3[1]);
    this.colors.push(r, g, b, r, g, b, r, g, b, r, g, b);
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  addHipRoof(cx, baseY, cz, w, d, roofH, hexColor = 0xc25d3b, overhang = 0.65) {
    const hw = w * 0.5 + overhang;
    const hd = d * 0.5 + overhang;
    const x0 = cx - hw, x1 = cx + hw;
    const z0 = cz - hd, z1 = cz + hd;
    const topY = baseY + roofH;
    const tile = 4.2;

    if (w >= d) {
      const ridgeHalf = Math.max(0.4, (w - d) * 0.5 + 0.35);
      const rx0 = cx - ridgeHalf, rx1 = cx + ridgeHalf;
      this.addQuad([x0, baseY, z1], [x1, baseY, z1], [rx1, topY, cz], [rx0, topY, cz],
        [0, 0], [w / tile, 0], [w / tile * 0.75, roofH / 2.2], [w / tile * 0.25, roofH / 2.2], hexColor);
      this.addQuad([x1, baseY, z0], [x0, baseY, z0], [rx0, topY, cz], [rx1, topY, cz],
        [0, 0], [w / tile, 0], [w / tile * 0.75, roofH / 2.2], [w / tile * 0.25, roofH / 2.2], hexColor);
      this.addTri([x1, baseY, z1], [x1, baseY, z0], [rx1, topY, cz], [0, 0], [d / tile, 0], [d / (tile * 2), roofH / 2.2], hexColor);
      this.addTri([x0, baseY, z0], [x0, baseY, z1], [rx0, topY, cz], [0, 0], [d / tile, 0], [d / (tile * 2), roofH / 2.2], hexColor);
    } else {
      const ridgeHalf = Math.max(0.4, (d - w) * 0.5 + 0.35);
      const rz0 = cz - ridgeHalf, rz1 = cz + ridgeHalf;
      this.addQuad([x1, baseY, z1], [x1, baseY, z0], [cx, topY, rz0], [cx, topY, rz1],
        [0, 0], [d / tile, 0], [d / tile * 0.75, roofH / 2.2], [d / tile * 0.25, roofH / 2.2], hexColor);
      this.addQuad([x0, baseY, z0], [x0, baseY, z1], [cx, topY, rz1], [cx, topY, rz0],
        [0, 0], [d / tile, 0], [d / tile * 0.75, roofH / 2.2], [d / tile * 0.25, roofH / 2.2], hexColor);
      this.addTri([x0, baseY, z1], [x1, baseY, z1], [cx, topY, rz1], [0, 0], [w / tile, 0], [w / (tile * 2), roofH / 2.2], hexColor);
      this.addTri([x1, baseY, z0], [x0, baseY, z0], [cx, topY, rz0], [0, 0], [w / tile, 0], [w / (tile * 2), roofH / 2.2], hexColor);
    }
  }

  /** Pitched Gable Roof with Stucco Pediment Triangles (adds authentic Mediterranean variety!) */
  addGableRoof(cx, baseY, cz, w, d, roofH, roofCol, wallCol, wallBucket, overhang = 0.65) {
    const hw = w * 0.5 + overhang;
    const hd = d * 0.5 + overhang;
    const x0 = cx - hw, x1 = cx + hw;
    const z0 = cz - hd, z1 = cz + hd;
    const topY = baseY + roofH;
    const tile = 4.2;

    if (w >= d) {
      // Ridge runs East-West
      this.addQuad([x0, baseY, z1], [x1, baseY, z1], [x1, topY, cz], [x0, topY, cz],
        [0, 0], [w / tile, 0], [w / tile, roofH / 2.1], [0, roofH / 2.1], roofCol);
      this.addQuad([x1, baseY, z0], [x0, baseY, z0], [x0, topY, cz], [x1, topY, cz],
        [0, 0], [w / tile, 0], [w / tile, roofH / 2.1], [0, roofH / 2.1], roofCol);
      const gx0 = cx - w * 0.5, gx1 = cx + w * 0.5;
      const gz0 = cz - d * 0.5, gz1 = cz + d * 0.5;
      wallBucket.addTri([gx1, baseY, gz1], [gx1, baseY, gz0], [gx1, topY, cz], [0, 0], [1, 0], [0.5, 1], wallCol);
      wallBucket.addTri([gx0, baseY, gz0], [gx0, baseY, gz1], [gx0, topY, cz], [0, 0], [1, 0], [0.5, 1], wallCol);
    } else {
      // Ridge runs North-South
      this.addQuad([x1, baseY, z1], [x1, baseY, z0], [cx, topY, z0], [cx, topY, z1],
        [0, 0], [d / tile, 0], [d / tile, roofH / 2.1], [0, roofH / 2.1], roofCol);
      this.addQuad([x0, baseY, z0], [x0, baseY, z1], [cx, topY, z1], [cx, topY, z0],
        [0, 0], [d / tile, 0], [d / tile, roofH / 2.1], [0, roofH / 2.1], roofCol);
      const gx0 = cx - w * 0.5, gx1 = cx + w * 0.5;
      const gz0 = cz - d * 0.5, gz1 = cz + d * 0.5;
      wallBucket.addTri([gx0, baseY, gz1], [gx1, baseY, gz1], [cx, topY, gz1], [0, 0], [1, 0], [0.5, 1], wallCol);
      wallBucket.addTri([gx1, baseY, gz0], [gx0, baseY, gz0], [cx, topY, gz0], [0, 0], [1, 0], [0.5, 1], wallCol);
    }
  }

  addAwning(cx, y, cz, width, depth, drop, side, hexColor) {
    const hw = width * 0.5;
    const uRep = width / 2.5;
    if (side === 'south') {
      this.addQuad([cx - hw, y - drop, cz + depth], [cx + hw, y - drop, cz + depth],
        [cx + hw, y, cz], [cx - hw, y, cz], [0, 1], [uRep, 1], [uRep, 0], [0, 0], hexColor);
    } else if (side === 'north') {
      this.addQuad([cx + hw, y - drop, cz - depth], [cx - hw, y - drop, cz - depth],
        [cx - hw, y, cz], [cx + hw, y, cz], [0, 1], [uRep, 1], [uRep, 0], [0, 0], hexColor);
    } else if (side === 'east') {
      this.addQuad([cx + depth, y - drop, cz + hw], [cx + depth, y - drop, cz - hw],
        [cx, y, cz - hw], [cx, y, cz + hw], [0, 1], [uRep, 1], [uRep, 0], [0, 0], hexColor);
    } else {
      this.addQuad([cx - depth, y - drop, cz - hw], [cx - depth, y - drop, cz + hw],
        [cx, y, cz + hw], [cx, y, cz - hw], [0, 1], [uRep, 1], [uRep, 0], [0, 0], hexColor);
    }
  }

  addCylinder(cx, baseY, cz, rBottom, rTop, h, segs = 14, hexColor = 0xffffff) {
    this._col.setHex(hexColor);
    const r = this._col.r, g = this._col.g, b = this._col.b;
    const topY = baseY + h;
    const base = this.positions.length / 3;

    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      this.positions.push(cx + ca * rBottom, baseY, cz + sa * rBottom);
      this.normals.push(ca, 0, sa);
      this.uvs.push(i / segs * 3, 0);
      this.colors.push(r, g, b);

      this.positions.push(cx + ca * rTop, topY, cz + sa * rTop);
      this.normals.push(ca, 0, sa);
      this.uvs.push(i / segs * 3, h / 8);
      this.colors.push(r, g, b);

      if (i > 0) {
        const i0 = base + (i - 1) * 2;
        const i1 = i0 + 1, i2 = i0 + 2, i3 = i0 + 3;
        this.indices.push(i0, i1, i3, i0, i3, i2);
      }
    }

    if (rTop > 0.01) {
      const cIdx = this.positions.length / 3;
      this.positions.push(cx, topY, cz);
      this.normals.push(0, 1, 0);
      this.uvs.push(0.5, 0.5);
      this.colors.push(r, g, b);
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        this.positions.push(cx + Math.cos(a) * rTop, topY, cz + Math.sin(a) * rTop);
        this.normals.push(0, 1, 0);
        this.uvs.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
        this.colors.push(r, g, b);
        if (i > 0) {
          this.indices.push(cIdx, cIdx + i + 1, cIdx + i);
        }
      }
    }
  }

  toMesh(material, castShadow = true, receiveShadow = true) {
    if (this.positions.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geo.setIndex(this.indices);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    return mesh;
  }
}

export function buildDistrictArchitecture(cityData, materials) {
  const group = new THREE.Group();
  group.name = 'DistrictArchitecture';

  const rng = createRNG(909101);

  const stuccoBkt = new ColoredBucket();
  const roofClayBkt = new ColoredBucket();
  const artDecoBkt = new ColoredBucket();
  const glassBkt = new ColoredBucket();
  const medBkt = new ColoredBucket();
  const hotelBkt = new ColoredBucket();
  const indBkt = new ColoredBucket();
  const containerBkt = new ColoredBucket();
  const awningBkt = new ColoredBucket();
  const shopBkt = new ColoredBucket();
  const concreteBkt = new ColoredBucket();
  const bronzeBkt = new ColoredBucket();
  const ironBkt = new ColoredBucket();
  const glowBkt = new ColoredBucket();

  function addFlatRoofCrown(x, topY, z, w, d, wallCol, roofCol, { hasSpire = false, hasHelipad = false } = {}) {
    const pH = 0.85;
    const pT = 0.55;
    concreteBkt.addBox(x, topY - 0.15, z, w - 0.1, 0.3, d - 0.1, roofCol, { uvTileX: 10, uvTileY: 10 });
    stuccoBkt.addBox(x, topY + pH * 0.5, z + d * 0.5 - pT * 0.5, w + 0.12, pH, pT, wallCol);
    stuccoBkt.addBox(x, topY + pH * 0.5, z - d * 0.5 + pT * 0.5, w + 0.12, pH, pT, wallCol);
    stuccoBkt.addBox(x + w * 0.5 - pT * 0.5, topY + pH * 0.5, z, pT, pH, d - pT * 2 + 0.12, wallCol);
    stuccoBkt.addBox(x - w * 0.5 + pT * 0.5, topY + pH * 0.5, z, pT, pH, d - pT * 2 + 0.12, wallCol);

    if (hasHelipad && w > 14 && d > 14) {
      const rPad = Math.min(w, d) * 0.32;
      concreteBkt.addCylinder(x, topY + 0.05, z, rPad, rPad, 0.25, 20, 0x52575e);
      bronzeBkt.addBox(x - rPad * 0.28, topY + 0.32, z, 0.5, 0.08, rPad * 0.9, 0xf2c94c);
      bronzeBkt.addBox(x + rPad * 0.28, topY + 0.32, z, 0.5, 0.08, rPad * 0.9, 0xf2c94c);
      bronzeBkt.addBox(x, topY + 0.32, z, rPad * 0.56, 0.08, 0.5, 0xf2c94c);
    } else if (w > 11 && d > 11) {
      const pw = w * randRange(rng, 0.26, 0.42);
      const pd = d * randRange(rng, 0.26, 0.42);
      const ph = randRange(rng, 2.4, 4.2);
      stuccoBkt.addBox(x + randRange(rng, -w * 0.1, w * 0.1), topY + ph * 0.5, z + randRange(rng, -d * 0.1, d * 0.1), pw, ph, pd, wallCol);
      concreteBkt.addBox(x - w * 0.25, topY + 0.7, z + d * 0.2, 2.2, 1.3, 1.8, 0x8e9399);
    }

    if (hasSpire) {
      bronzeBkt.addBox(x, topY + 2.2, z, w * 0.32, 4.4, d * 0.32, 0xc99c52);
      bronzeBkt.addCylinder(x, topY + 4.4, z, 0.65, 0.14, 14.5, 8, 0xd8b16a);
      glowBkt.addBox(x, topY + 18.8, z, 0.48, 0.48, 0.48, 0xff4533);
    }
  }

  for (const b of cityData.buildings) {
    const { x, y, z, width: w, depth: d, height: h, foundationDepth } = b;

    const fCol = b.district === 'solvana' ? 0xbda98e : 0x928a7f;
    stuccoBkt.addBox(
      x,
      y - foundationDepth * 0.5 + 0.1,
      z,
      w + 0.5,
      foundationDepth + 0.2,
      d + 0.5,
      fCol,
      { uvTileX: 6, uvTileY: 6 }
    );

    if (b.archetype === 'artdeco_tower') {
      const podH = Math.min(7.2, h * 0.22);
      stuccoBkt.addBox(x, y + podH * 0.5, z, w, podH, d, b.wallColor);
      shopBkt.addWalls(x, y + 2.1, z, w + 0.16, 3.6, d + 0.16, 0xffffff, { uvTileX: 7, uvTileY: 4.5 });
      bronzeBkt.addBox(x, y + podH + 0.25, z, w + 0.8, 0.55, d + 0.8, 0xc7984f);

      const shaftW = w * 0.86;
      const shaftD = d * 0.86;
      const tier1H = b.setbacks > 0 ? (h - podH) * 0.68 : h - podH;
      artDecoBkt.addWalls(x, y + podH + tier1H * 0.5, z, shaftW, tier1H, shaftD, b.wallColor, {
        uvTileX: 11,
        uvTileY: 14,
      });
      const pilW = 1.35;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          stuccoBkt.addBox(
            x + sx * (shaftW * 0.5 - pilW * 0.3),
            y + podH + tier1H * 0.5,
            z + sz * (shaftD * 0.5 - pilW * 0.3),
            pilW, tier1H + 0.8, pilW, b.wallColor
          );
        }
      }
      stuccoBkt.addBox(x, y + podH + tier1H + 0.35, z, shaftW + 0.9, 0.7, shaftD + 0.9, b.wallColor);

      let curTop = y + podH + tier1H;
      let curW = shaftW, curD = shaftD;
      if (b.setbacks > 0) {
        const remH = h - podH - tier1H;
        curW = shaftW * 0.72;
        curD = shaftD * 0.72;
        artDecoBkt.addWalls(x, curTop + remH * 0.5, z, curW, remH, curD, b.wallColor, {
          uvTileX: 10,
          uvTileY: 13.5,
        });
        bronzeBkt.addBox(x, curTop + remH - 0.6, z, curW + 0.3, 0.6, curD + 0.3, 0xcfa254);
        curTop += remH;
      }
      addFlatRoofCrown(x, curTop, z, curW, curD, b.wallColor, b.roofColor, { hasSpire: b.hasSpire });
    } else if (b.archetype === 'glass_tower') {
      const podH = 6.0;
      stuccoBkt.addBox(x, y + podH * 0.5, z, w, podH, d, b.wallColor);
      shopBkt.addWalls(x, y + 2.1, z, w + 0.16, 3.6, d + 0.16, 0xffffff, { uvTileX: 7, uvTileY: 4.5 });
      stuccoBkt.addBox(x, y + podH + 0.2, z, w + 0.9, 0.5, d + 0.9, b.wallColor);

      const shaftW = w * 0.88;
      const shaftD = d * 0.88;
      const shaftH = h - podH;
      glassBkt.addWalls(x, y + podH + shaftH * 0.5, z, shaftW, shaftH, shaftD, 0xffffff, {
        uvTileX: 13,
        uvTileY: 16,
      });
      const midBandY = y + podH + shaftH * 0.55;
      stuccoBkt.addBox(x, midBandY, z, shaftW + 0.35, 1.4, shaftD + 0.35, b.wallColor);
      stuccoBkt.addBox(x, y + podH + shaftH * 0.5, z + shaftD * 0.5 + 0.15, 1.2, shaftH, 0.45, b.wallColor);
      stuccoBkt.addBox(x, y + podH + shaftH * 0.5, z - shaftD * 0.5 - 0.15, 1.2, shaftH, 0.45, b.wallColor);

      addFlatRoofCrown(x, y + h, z, shaftW, shaftD, b.wallColor, b.roofColor, { hasHelipad: b.hasHelipad });
    } else if (b.archetype === 'midtown_block') {
      const gfH = 4.4;
      stuccoBkt.addBox(x, y + gfH * 0.5, z, w, gfH, d, b.wallColor);
      shopBkt.addWalls(x, y + 2.0, z, w + 0.14, 3.2, d + 0.14, 0xffffff, { uvTileX: 6.5, uvTileY: 4.2 });
      stuccoBkt.addBox(x, y + gfH + 0.2, z, w + 0.65, 0.45, d + 0.65, b.wallColor);

      const upperH = h - gfH;
      artDecoBkt.addWalls(x, y + gfH + upperH * 0.5, z, w * 0.96, upperH, d * 0.96, b.wallColor, {
        uvTileX: 10.5,
        uvTileY: 13,
      });

      if (b.hasAwning) {
        awningBkt.addAwning(x, y + 3.9, z + d * 0.5, w * 0.72, 1.8, 0.75, 'south', b.awningColor);
        awningBkt.addAwning(x, y + 3.9, z - d * 0.5, w * 0.72, 1.8, 0.75, 'north', b.awningColor);
      }
      addFlatRoofCrown(x, y + h, z, w * 0.96, d * 0.96, b.wallColor, b.roofColor);
    } else if (b.archetype === 'med_villa') {
      // Split some villas into a stepped main block + shorter terraced annex wing so silhouettes are organic!
      const mainW = b.hasWing ? w * 0.72 : w;
      const mainD = b.hasWing ? d * 0.78 : d;
      const offX = b.hasWing ? (b.wingSide % 2 === 0 ? -w * 0.13 : w * 0.13) : 0;
      const offZ = b.hasWing ? (b.wingSide < 2 ? -d * 0.10 : d * 0.10) : 0;
      const mx = x + offX, mz = z + offZ;

      medBkt.addWalls(mx, y + h * 0.5, mz, mainW, h, mainD, b.wallColor, { uvTileX: 9.5, uvTileY: 9.8 });
      stuccoBkt.addBox(mx, y + 0.65, mz, mainW + 0.25, 1.3, mainD + 0.25, 0xd8cbb6);
      stuccoBkt.addBox(mx, y + h - 0.15, mz, mainW + 0.45, 0.35, mainD + 0.45, 0xf7f0e2);

      const roofH = Math.min(4.0, Math.min(mainW, mainD) * 0.28 + 0.95);
      if (b.roofType === 'gable_terracotta') {
        roofClayBkt.addGableRoof(mx, y + h, mz, mainW, mainD, roofH, b.roofColor, b.wallColor, stuccoBkt, 0.7);
      } else {
        roofClayBkt.addHipRoof(mx, y + h, mz, mainW, mainD, roofH, b.roofColor, 0.7);
      }

      // Stepped lower wing + rooftop sun-terrace pergola!
      if (b.hasWing) {
        const wingH = h * 0.62;
        const wingW = w * 0.58;
        const wingD = d * 0.56;
        const wx = x - offX * 1.15;
        const wz = z - offZ * 1.15;
        medBkt.addWalls(wx, y + wingH * 0.5, wz, wingW, wingH, wingD, b.wallColor, { uvTileX: 9.0, uvTileY: 9.5 });
        stuccoBkt.addBox(wx, y + wingH + 0.45, wz, wingW + 0.25, 0.9, wingD + 0.25, b.wallColor);
        concreteBkt.addBox(wx, y + wingH + 0.1, wz, wingW - 0.4, 0.2, wingD - 0.4, 0xc7a889);
      }

      // Rustic stucco chimney with terracotta cap
      const chX = mx + mainW * 0.22;
      const chZ = mz - mainD * 0.14;
      stuccoBkt.addBox(chX, y + h + roofH * 0.65, chZ, 0.95, roofH * 0.9 + 1.1, 0.95, b.wallColor);
      roofClayBkt.addBox(chX, y + h + roofH * 1.1 + 0.6, chZ, 1.2, 0.2, 1.2, b.roofColor);

      if (b.hasBalconies && h > 9.5) {
        const balY = y + h * 0.56;
        stuccoBkt.addBox(mx, balY, mz + mainD * 0.5 + 0.55, mainW * 0.56, 0.24, 1.1, 0xf2eadc);
        ironBkt.addBox(mx, balY + 0.55, mz + mainD * 0.5 + 1.02, mainW * 0.56, 0.85, 0.08, 0x2d3238);
      }
      if (b.hasAwning) {
        awningBkt.addAwning(mx, y + 3.5, mz + mainD * 0.5, mainW * 0.68, 1.65, 0.7, 'south', b.awningColor);
      }
    } else if (b.archetype === 'coastal_hotel') {
      const gfH = 4.4;
      stuccoBkt.addBox(x, y + gfH * 0.5, z, w, gfH, d, 0xfaf5eb);
      shopBkt.addWalls(x, y + 2.0, z, w + 0.16, 3.2, d + 0.16, 0xffffff, { uvTileX: 7, uvTileY: 4.5 });
      stuccoBkt.addBox(x, y + gfH + 0.15, z + d * 0.5 + 1.5, w * 0.6, 0.45, 3.0, 0xfaf5eb);
      awningBkt.addAwning(x, y + gfH - 0.1, z + d * 0.5, w * 0.8, 1.85, 0.7, 'south', b.awningColor);

      const upperH = h - gfH;
      hotelBkt.addWalls(x, y + gfH + upperH * 0.5, z, w * 0.92, upperH, d * 0.92, b.wallColor, {
        uvTileX: 11,
        uvTileY: 13,
      });

      const bandStep = 3.6;
      for (let by = y + gfH + bandStep; by < y + h - 1.0; by += bandStep) {
        stuccoBkt.addBox(x, by, z, w + 0.75, 0.55, d + 0.75, 0xfbf7ef);
      }
      stuccoBkt.addBox(x, y + h + 0.35, z, w + 0.5, 0.6, d + 0.5, b.accentColor);
      addFlatRoofCrown(x, y + h, z, w * 0.92, d * 0.92, 0xfbf7ef, b.roofColor);
    } else if (b.archetype === 'canal_loft') {
      const gfH = 4.2;
      stuccoBkt.addBox(x, y + gfH * 0.5, z, w, gfH, d, b.wallColor);
      shopBkt.addWalls(x, y + 1.9, z, w + 0.14, 3.1, d + 0.14, 0xffffff, { uvTileX: 6, uvTileY: 4.0 });
      awningBkt.addAwning(x, y + 3.7, z, d * 0.78, 1.95, 0.8, 'west', b.awningColor);
      awningBkt.addAwning(x, y + 3.7, z, d * 0.78, 1.75, 0.75, 'east', b.awningColor);

      const upperH = h - gfH;
      medBkt.addWalls(x, y + gfH + upperH * 0.5, z, w * 0.96, upperH, d * 0.96, b.wallColor, {
        uvTileX: 9.5,
        uvTileY: 10.2,
      });
      if (b.roofType === 'hip_terracotta') {
        roofClayBkt.addHipRoof(x, y + h, z, w * 0.96, d * 0.96, 2.8, b.roofColor, 0.6);
      } else {
        addFlatRoofCrown(x, y + h, z, w * 0.96, d * 0.96, b.wallColor, b.roofColor);
      }
    } else if (b.archetype === 'warehouse') {
      const bodyH = h * 0.78;
      indBkt.addBox(x, y + bodyH * 0.5, z, w, bodyH, d, b.wallColor, { uvTileX: 9, uvTileY: 8 });
      const bays = Math.max(2, Math.floor(d / 7.5));
      const bayD = d / bays;
      const toothH = 3.2;
      for (let i = 0; i < bays; i++) {
        const bz0 = z - d * 0.5 + i * bayD;
        const bz1 = bz0 + bayD;
        const topY = y + bodyH + toothH;
        const x0 = x - w * 0.5, x1 = x + w * 0.5;
        concreteBkt.addQuad(
          [x0, y + bodyH, bz1], [x1, y + bodyH, bz1], [x1, topY, bz0], [x0, topY, bz0],
          [0, 0], [w / 5, 0], [w / 5, 1.5], [0, 1.5], b.roofColor
        );
        glassBkt.addQuad(
          [x1, y + bodyH, bz0], [x0, y + bodyH, bz0], [x0, topY, bz0], [x1, topY, bz0],
          [0, 0], [w / 5, 0], [w / 5, 1], [0, 1], 0xb8dae6
        );
        indBkt.addTri([x1, y + bodyH, bz1], [x1, y + bodyH, bz0], [x1, topY, bz0], [0, 0], [1, 0], [1, 1], b.wallColor);
        indBkt.addTri([x0, y + bodyH, bz0], [x0, y + bodyH, bz1], [x0, topY, bz0], [0, 0], [1, 0], [0, 1], b.wallColor);
      }
    } else if (b.archetype === 'silo_complex') {
      concreteBkt.addBox(x, y + 2.2, z, w * 0.9, 4.4, d * 0.9, 0x8d8882);
      const rSilo = Math.min(w, d) * 0.21;
      const offX = w * 0.23, offZ = d * 0.23;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          concreteBkt.addCylinder(x + sx * offX, y + 4.2, z + sz * offZ, rSilo, rSilo, h * 0.85, 14, 0xd4cfc7);
          concreteBkt.addCylinder(x + sx * offX, y + 4.2 + h * 0.85, z + sz * offZ, rSilo, rSilo * 0.15, 1.8, 14, b.accentColor);
        }
      }
      ironBkt.addBox(x, y + 4.2 + h * 0.82, z, offX * 2.2, 0.7, 1.4, 0x3b4046);
    }
  }

  // ---- Vibrant Corrugated Shipping Container Yards in Porto Ferro ----
  const contColors = DISTRICTS.porto.containerPalette;
  const contL = 11.5, contW = 2.6, contH = 2.75;
  for (const yard of cityData.portStacks) {
    const cols = Math.max(1, Math.floor(yard.width / (contW + 1.0)));
    const rows = Math.max(1, Math.floor(yard.depth / (contL + 2.0)));
    const startX = yard.x - ((cols - 1) * (contW + 1.0)) * 0.5;
    const startZ = yard.z - ((rows - 1) * (contL + 2.0)) * 0.5;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (rng() < 0.15) continue;
        const cx = startX + c * (contW + 1.0);
        const cz = startZ + r * (contL + 2.0);
        const baseY = Math.max(getTerrainHeight(cx, cz), 2.62);
        const tiers = 1 + Math.floor(rng() * 3);
        for (let t = 0; t < tiers; t++) {
          containerBkt.addBox(cx, baseY + contH * (t + 0.5), cz, contW, contH, contL, pick(rng, contColors), {
            uvTileX: contL,
            uvTileY: contH,
          });
        }
      }
    }
  }

  // ---- Sculpted Mediterranean Pocket Piazza with Classical Tiered Fountain & Mosaic Paving ----
  for (const pl of cityData.plazas) {
    if (pl.type !== 'plaza') continue;
    const py = getTerrainHeight(pl.x, pl.z);
    // Warm limestone stepped terrace (deep skirt so zero floating on hill!)
    stuccoBkt.addBox(pl.x, py - 1.4, pl.z, pl.width, 3.2, pl.depth, 0xe8d9c0, { uvTileX: 4, uvTileY: 4 });
    // Decorative inlaid terracotta mosaic apron & octagonal border around fountain
    roofClayBkt.addCylinder(pl.x, py + 0.16, pl.z, 9.6, 9.6, 0.12, 8, 0xc77550);
    stuccoBkt.addCylinder(pl.x, py + 0.22, pl.z, 8.2, 8.2, 0.14, 24, 0xf2e8d6);

    // Sculpted 3-tier travertine & turquoise fountain!
    stuccoBkt.addCylinder(pl.x, py + 0.26, pl.z, 5.2, 5.4, 0.85, 24, 0xf6efe3);
    stuccoBkt.addCylinder(pl.x, py + 0.90, pl.z, 1.3, 1.0, 1.6, 16, 0xf6efe3);
    stuccoBkt.addCylinder(pl.x, py + 2.25, pl.z, 2.5, 2.7, 0.45, 20, 0xf6efe3);
    stuccoBkt.addCylinder(pl.x, py + 2.60, pl.z, 0.65, 0.45, 1.35, 12, 0xf6efe3);
    bronzeBkt.addCylinder(pl.x, py + 3.90, pl.z, 0.35, 0.08, 0.9, 10, 0xcfa254);

    // 4 stone benches framing the piazza fountain
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const bx = pl.x + Math.cos(a) * 11.2;
      const bz = pl.z + Math.sin(a) * 11.2;
      stuccoBkt.addBox(bx, py + 0.55, bz, 3.2, 0.65, 1.0, 0xf0e6d4);
    }

    const waterDisc = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 0.16, 24), materials.poolWater);
    waterDisc.position.set(pl.x, py + 1.02, pl.z);
    group.add(waterDisc);
  }

  const outMeshes = [
    stuccoBkt.toMesh(materials.stuccoWall, true, true),
    roofClayBkt.toMesh(materials.terracottaRoof, true, true),
    artDecoBkt.toMesh(materials.artDecoFacade, true, true),
    glassBkt.toMesh(materials.glassCurtain, true, true),
    medBkt.toMesh(materials.medFacade, true, true),
    hotelBkt.toMesh(materials.hotelFacade, true, true),
    indBkt.toMesh(materials.industrialFacade, true, true),
    containerBkt.toMesh(materials.containerMetal, true, true),
    awningBkt.toMesh(materials.awningFabric, true, true),
    shopBkt.toMesh(materials.shopfront, false, true),
    concreteBkt.toMesh(materials.concreteDark, true, true),
    bronzeBkt.toMesh(materials.bronzeTrim, true, true),
    ironBkt.toMesh(materials.darkIron, true, true),
    glowBkt.toMesh(materials.warmGlow, false, false),
  ];

  for (const m of outMeshes) {
    if (m) group.add(m);
  }

  return group;
}
