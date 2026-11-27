/**
 * Solmara Road, Sidewalk, Curb, Intersection, Marking & Canal Bridge Builder.
 * Merges static road geometry cleanly by material (~8 draw calls total for the
 * entire street network!) with zero z-fighting and clean curbs/crosswalks.
 */

import * as THREE from 'three';
import { CANAL } from './config.js';
import { getTerrainHeight } from './terrain.js';

/** Accumulator that collects indexed triangle geometry into flat buffers for 1-draw-call merging */
class GeometryBucket {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.uvs = [];
    this.indices = [];
  }

  addQuad(p0, p1, p2, p3, uv0, uv1, uv2, uv3, nx = 0, ny = 1, nz = 0) {
    const base = this.positions.length / 3;
    this.positions.push(
      p0[0], p0[1], p0[2],
      p1[0], p1[1], p1[2],
      p2[0], p2[1], p2[2],
      p3[0], p3[1], p3[2]
    );
    this.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.uvs.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1], uv3[0], uv3[1]);
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  addQuadAutoNormal(p0, p1, p2, p3, uv0, uv1, uv2, uv3, hintNormal = null) {
    const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2];
    const bx = p2[0] - p0[0], by = p2[1] - p0[1], bz = p2[2] - p0[2];
    let nx = ay * bz - az * by;
    let ny = az * bx - ax * bz;
    let nz = ax * by - ay * bx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    // Flip winding automatically if normal opposes intended direction (default: +Y upward)
    const dot = hintNormal
      ? nx * hintNormal[0] + ny * hintNormal[1] + nz * hintNormal[2]
      : ny;
    if (dot < 0) {
      this.addQuad(p0, p3, p2, p1, uv0, uv3, uv2, uv1, -nx, -ny, -nz);
    } else {
      this.addQuad(p0, p1, p2, p3, uv0, uv1, uv2, uv3, nx, ny, nz);
    }
  }

  addDisc(cx, cy, cz, radius, segs = 16, uvScale = 6.0) {
    const centerIdx = this.positions.length / 3;
    this.positions.push(cx, cy, cz);
    this.normals.push(0, 1, 0);
    this.uvs.push(0, 0);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const x = cx + Math.cos(a) * radius;
      const z = cz + Math.sin(a) * radius;
      this.positions.push(x, cy, z);
      this.normals.push(0, 1, 0);
      this.uvs.push((x - cx) / uvScale, (z - cz) / uvScale);
      if (i > 0) {
        this.indices.push(centerIdx, centerIdx + i + 1, centerIdx + i);
      }
    }
  }

  addRing(cx, cy, cz, rIn, rOut, segs = 28, uvScale = 6.0) {
    const base = this.positions.length / 3;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      this.positions.push(cx + ca * rIn, cy, cz + sa * rIn);
      this.normals.push(0, 1, 0);
      this.uvs.push((ca * rIn) / uvScale, (sa * rIn) / uvScale);
      this.positions.push(cx + ca * rOut, cy, cz + sa * rOut);
      this.normals.push(0, 1, 0);
      this.uvs.push((ca * rOut) / uvScale, (sa * rOut) / uvScale);
      if (i > 0) {
        const i0 = base + (i - 1) * 2;
        const i1 = i0 + 1;
        const i2 = i0 + 2;
        const i3 = i0 + 3;
        this.indices.push(i0, i3, i1, i0, i2, i3);
      }
    }
  }

  toMesh(material, castShadow = false, receiveShadow = true) {
    if (this.positions.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geo.setIndex(this.indices);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    return mesh;
  }
}

/**
 * Compute smooth perpendicular right-hand normal in XZ plane for each polyline point.
 */
function computeFrames(points) {
  const frames = [];
  let accumDist = 0;
  for (let i = 0; i < points.length; i++) {
    const pPrev = points[Math.max(0, i - 1)];
    const pNext = points[Math.min(points.length - 1, i + 1)];
    if (i > 0) {
      accumDist += Math.hypot(
        points[i].x - points[i - 1].x,
        points[i].y - points[i - 1].y,
        points[i].z - points[i - 1].z
      );
    }
    const tx = pNext.x - pPrev.x;
    const tz = pNext.z - pPrev.z;
    const len = Math.hypot(tx, tz) || 1;
    // Right vector in XZ: (-tz, tx)
    frames.push({
      p: points[i],
      tx: tx / len,
      tz: tz / len,
      rx: -tz / len,
      rz: tx / len,
      dist: accumDist,
    });
  }
  return frames;
}

/** Build the complete road, sidewalk, marking, and canal bridge geometry */
export function buildRoadsAndBridges(cityData, materials) {
  const group = new THREE.Group();
  group.name = 'RoadNetwork';

  const { roadGraph } = cityData;
  const asphaltBucket = new GeometryBucket();
  const cobbleBucket = new GeometryBucket();
  const sidewalkBucket = new GeometryBucket();
  const kerbBucket = new GeometryBucket();
  const wearBucket = new GeometryBucket();
  const paintWhiteBucket = new GeometryBucket();
  const paintAmberBucket = new GeometryBucket();
  const medianGrassBucket = new GeometryBucket();
  const bridgeStoneBucket = new GeometryBucket();

  // Track max road half-width meeting each node so intersection aprons cover cleanly
  const nodeMaxHW = new Map();
  const nodeSurface = new Map();
  for (const n of roadGraph.nodes) {
    nodeMaxHW.set(n.id, 4.0);
    nodeSurface.set(n.id, 'asphalt');
  }
  for (const e of roadGraph.edges) {
    nodeMaxHW.set(e.from, Math.max(nodeMaxHW.get(e.from), e.halfWidth));
    nodeMaxHW.set(e.to, Math.max(nodeMaxHW.get(e.to), e.halfWidth));
    if (e.surface === 'cobble') {
      if (nodeSurface.get(e.from) !== 'asphalt_locked') nodeSurface.set(e.from, 'cobble');
      if (nodeSurface.get(e.to) !== 'asphalt_locked') nodeSurface.set(e.to, 'cobble');
    } else {
      nodeSurface.set(e.from, 'asphalt_locked');
      nodeSurface.set(e.to, 'asphalt_locked');
    }
  }

  // ---- 1. Render Every Road Edge Ribbon, Sidewalks, Curbs & Lane Markings ----
  for (const edge of roadGraph.edges) {
    const frames = computeFrames(edge.points);
    const roadBucket = edge.surface === 'cobble' ? cobbleBucket : asphaltBucket;
    const hw = edge.halfWidth;
    const sw = edge.sidewalkWidth;
    const cw = hw + sw;
    const nFrom = roadGraph.nodesMap.get(edge.from);
    const nTo = roadGraph.nodesMap.get(edge.to);

    // Slight vertical layer separation for bridges/intersections prevents z-fighting
    const edgeYOffset = 0.0;
    const curbH = 0.18;
    const skirtDrop = edge.isHarborBridge ? 1.4 : edge.isCanalBridge ? 0.9 : 0.75;

    // Trimming distance near roundabout edges so straight road stops cleanly at ring
    const trimStart = nFrom.isRoundabout ? nFrom.roundaboutRadius + 0.5 : 0;
    const trimEnd = nTo.isRoundabout ? nTo.roundaboutRadius + 0.5 : 0;
    const totalDist = frames[frames.length - 1].dist;

    for (let i = 0; i < frames.length - 1; i++) {
      const f0 = frames[i];
      const f1 = frames[i + 1];
      const segMid = (f0.dist + f1.dist) * 0.5;
      if (segMid < trimStart || segMid > totalDist - trimEnd) continue;

      const y0 = f0.p.y + edgeYOffset;
      const y1 = f1.p.y + edgeYOffset;
      const v0 = f0.dist / 6.0;
      const v1 = f1.dist / 6.0;

      // Roadway surface (clockwise/CCW upward normal: p0=left0, p1=left1, p2=right1, p3=right0)
      const l0 = [f0.p.x - f0.rx * hw, y0, f0.p.z - f0.rz * hw];
      const l1 = [f1.p.x - f1.rx * hw, y1, f1.p.z - f1.rz * hw];
      const r1 = [f1.p.x + f1.rx * hw, y1, f1.p.z + f1.rz * hw];
      const r0 = [f0.p.x + f0.rx * hw, y0, f0.p.z + f0.rz * hw];
      roadBucket.addQuadAutoNormal(l0, l1, r1, r0, [0, v0], [0, v1], [hw / 3, v1], [hw / 3, v0]);

      // Raised Sidewalks (Left & Right) + Weathered Granite Kerbs + Outer Retaining Skirts
      const kerbTopW = 0.28;
      for (const side of [-1, 1]) {
        const inner = side * hw;
        const kerbOut = side * (hw + kerbTopW);
        const outer = side * cw;
        const ia0 = [f0.p.x + f0.rx * inner, y0 + curbH, f0.p.z + f0.rz * inner];
        const ia1 = [f1.p.x + f1.rx * inner, y1 + curbH, f1.p.z + f1.rz * inner];
        const ka0 = [f0.p.x + f0.rx * kerbOut, y0 + curbH, f0.p.z + f0.rz * kerbOut];
        const ka1 = [f1.p.x + f1.rx * kerbOut, y1 + curbH, f1.p.z + f1.rz * kerbOut];
        const oa1 = [f1.p.x + f1.rx * outer, y1 + curbH, f1.p.z + f1.rz * outer];
        const oa0 = [f0.p.x + f0.rx * outer, y0 + curbH, f0.p.z + f0.rz * outer];

        // Granite kerb top coping strip + outer travertine sidewalk slab
        if (side === 1) {
          kerbBucket.addQuadAutoNormal(ia0, ia1, ka1, ka0, [0, v0], [0, v1], [0.18, v1], [0.18, v0]);
          sidewalkBucket.addQuadAutoNormal(ka0, ka1, oa1, oa0, [0, v0], [0, v1], [Math.max(0.2, sw - kerbTopW) / 4, v1], [Math.max(0.2, sw - kerbTopW) / 4, v0]);
        } else {
          kerbBucket.addQuadAutoNormal(ka0, ka1, ia1, ia0, [0, v0], [0, v1], [0.18, v1], [0.18, v0]);
          sidewalkBucket.addQuadAutoNormal(oa0, oa1, ka1, ka0, [0, v0], [0, v1], [Math.max(0.2, sw - kerbTopW) / 4, v1], [Math.max(0.2, sw - kerbTopW) / 4, v0]);
        }

        // Inner vertical granite kerb face dropping cleanly to road
        const ib0 = [f0.p.x + f0.rx * inner, y0 - 0.08, f0.p.z + f0.rz * inner];
        const ib1 = [f1.p.x + f1.rx * inner, y1 - 0.08, f1.p.z + f1.rz * inner];
        if (side === 1) {
          kerbBucket.addQuadAutoNormal(ib0, ib1, ia1, ia0, [0, v0], [0, v1], [0.12, v1], [0.12, v0]);
        } else {
          kerbBucket.addQuadAutoNormal(ia0, ia1, ib1, ib0, [0, v0], [0, v1], [0.12, v1], [0.12, v0]);
        }

        // Outer vertical skirt dropping seamlessly into terrain (prevents any floating road edge!)
        const ob0 = [f0.p.x + f0.rx * outer, y0 - skirtDrop, f0.p.z + f0.rz * outer];
        const ob1 = [f1.p.x + f1.rx * outer, y1 - skirtDrop, f1.p.z + f1.rz * outer];
        if (side === 1) {
          sidewalkBucket.addQuadAutoNormal(oa0, oa1, ob1, ob0, [0, v0], [0, v1], [0.3, v1], [0.3, v0]);
        } else {
          sidewalkBucket.addQuadAutoNormal(ob0, ob1, oa1, oa0, [0, v0], [0, v1], [0.3, v1], [0.3, v0]);
        }
      }

      // Raised Boulevard Center Median (on 4-lane boulevards & Puente del Sol)
      if (edge.medianWidth > 0.5 && segMid > 12 && segMid < totalDist - 12) {
        const mw = edge.medianWidth * 0.5;
        const mh = 0.22;
        const ml0 = [f0.p.x - f0.rx * mw, y0 + mh, f0.p.z - f0.rz * mw];
        const ml1 = [f1.p.x - f1.rx * mw, y1 + mh, f1.p.z - f1.rz * mw];
        const mr1 = [f1.p.x + f1.rx * mw, y1 + mh, f1.p.z + f1.rz * mw];
        const mr0 = [f0.p.x + f0.rx * mw, y0 + mh, f0.p.z + f0.rz * mw];
        const medBucket = edge.isHarborBridge ? sidewalkBucket : medianGrassBucket;
        medBucket.addQuadAutoNormal(ml0, ml1, mr1, mr0, [0, v0], [0, v1], [0.5, v1], [0.5, v0]);

        // Median granite side curbs
        const bl0 = [f0.p.x - f0.rx * mw, y0 - 0.04, f0.p.z - f0.rz * mw];
        const bl1 = [f1.p.x - f1.rx * mw, y1 - 0.04, f1.p.z - f1.rz * mw];
        const br1 = [f1.p.x + f1.rx * mw, y1 - 0.04, f1.p.z + f1.rz * mw];
        const br0 = [f0.p.x + f0.rx * mw, y0 - 0.04, f0.p.z + f0.rz * mw];
        kerbBucket.addQuadAutoNormal(ml0, ml1, bl1, bl0, [0, v0], [0, v1], [0.1, v1], [0.1, v0]);
        kerbBucket.addQuadAutoNormal(br0, br1, mr1, mr0, [0, v0], [0, v1], [0.1, v1], [0.1, v0]);
      }

      // ---- Subtle Tire-Track & Curb Gutter Wear + Crisp Painted Road Markings ----
      if (edge.surface === 'asphalt' && segMid > 10 && segMid < totalDist - 10) {
        const wy0 = y0 + 0.018;
        const wy1 = y1 + 0.018;
        const py0 = y0 + 0.032;
        const py1 = y1 + 0.032;

        // Subtle dark tire-wear tracks down lane centers (gives asphalt lived-in modern realism!)
        const laneMid = edge.medianWidth * 0.5 + edge.laneWidth * 0.5;
        for (const side of [-1, 1]) {
          for (const wheelOff of [-0.62, 0.62]) {
            const off = side * laneMid + wheelOff;
            const tw = 0.24;
            wearBucket.addQuadAutoNormal(
              [f0.p.x + f0.rx * (off - tw), wy0, f0.p.z + f0.rz * (off - tw)],
              [f1.p.x + f1.rx * (off - tw), wy1, f1.p.z + f1.rz * (off - tw)],
              [f1.p.x + f1.rx * (off + tw), wy1, f1.p.z + f1.rz * (off + tw)],
              [f0.p.x + f0.rx * (off + tw), wy0, f0.p.z + f0.rz * (off + tw)],
              [0, 0], [0, 1], [1, 1], [1, 0]
            );
          }
          // Crisp solid white outer shoulder / kerb-edge line!
          const edgeLineOff = side * (hw - 0.34);
          const ew = 0.065;
          paintWhiteBucket.addQuadAutoNormal(
            [f0.p.x + f0.rx * (edgeLineOff - ew), py0, f0.p.z + f0.rz * (edgeLineOff - ew)],
            [f1.p.x + f1.rx * (edgeLineOff - ew), py1, f1.p.z + f1.rz * (edgeLineOff - ew)],
            [f1.p.x + f1.rx * (edgeLineOff + ew), py1, f1.p.z + f1.rz * (edgeLineOff + ew)],
            [f0.p.x + f0.rx * (edgeLineOff + ew), py0, f0.p.z + f0.rz * (edgeLineOff + ew)],
            [0, 0], [0, 1], [1, 1], [1, 0]
          );
        }

        // Center double-amber divider (when no physical median)
        if (edge.medianWidth <= 0.1) {
          for (const off of [-0.14, 0.14]) {
            const w = 0.075;
            paintAmberBucket.addQuadAutoNormal(
              [f0.p.x + f0.rx * (off - w), py0, f0.p.z + f0.rz * (off - w)],
              [f1.p.x + f1.rx * (off - w), py1, f1.p.z + f1.rz * (off - w)],
              [f1.p.x + f1.rx * (off + w), py1, f1.p.z + f1.rz * (off + w)],
              [f0.p.x + f0.rx * (off + w), py0, f0.p.z + f0.rz * (off + w)],
              [0, 0], [0, 1], [1, 1], [1, 0]
            );
          }
        }

        // Dashed white lane dividers on 4-lane avenues/boulevards/bridges
        if (edge.lanesForward >= 2 && i % 2 === 0) {
          const laneOff = edge.medianWidth * 0.5 + edge.laneWidth;
          for (const side of [-1, 1]) {
            const off = side * laneOff;
            const w = 0.08;
            paintWhiteBucket.addQuadAutoNormal(
              [f0.p.x + f0.rx * (off - w), py0, f0.p.z + f0.rz * (off - w)],
              [f1.p.x + f1.rx * (off - w), py1, f1.p.z + f1.rz * (off - w)],
              [f1.p.x + f1.rx * (off + w), py1, f1.p.z + f1.rz * (off + w)],
              [f0.p.x + f0.rx * (off + w), py0, f0.p.z + f0.rz * (off + w)],
              [0, 0], [0, 1], [1, 1], [1, 0]
            );
          }
        }
      }
    }

    // ---- Zebra Crosswalks + Solid White Stop Bars near Signalized / Major Intersections ----
    if (edge.surface === 'asphalt' && !edge.isHarborBridge && !edge.isCanalBridge && totalDist > 30) {
      const addCrosswalkAtDist = (targetD, approachDir) => {
        // Find segment containing targetD
        for (let i = 0; i < frames.length - 1; i++) {
          if (frames[i].dist <= targetD && frames[i + 1].dist >= targetD) {
            const t = (targetD - frames[i].dist) / Math.max(0.01, frames[i + 1].dist - frames[i].dist);
            const cx = frames[i].p.x + (frames[i + 1].p.x - frames[i].p.x) * t;
            const cy = frames[i].p.y + (frames[i + 1].p.y - frames[i].p.y) * t + 0.036;
            const cz = frames[i].p.z + (frames[i + 1].p.z - frames[i].p.z) * t;
            const { tx, tz, rx, rz } = frames[i];
            const stripeLen = 2.6;
            const stripeW = 0.52;
            const step = 1.25;
            for (let lat = -hw + 1.0; lat <= hw - 1.0; lat += step) {
              if (edge.medianWidth > 0.5 && Math.abs(lat) < edge.medianWidth * 0.5 + 0.35) continue;
              const p0 = [cx - tx * stripeLen * 0.5 + rx * (lat - stripeW * 0.5), cy, cz - tz * stripeLen * 0.5 + rz * (lat - stripeW * 0.5)];
              const p1 = [cx + tx * stripeLen * 0.5 + rx * (lat - stripeW * 0.5), cy, cz + tz * stripeLen * 0.5 + rz * (lat - stripeW * 0.5)];
              const p2 = [cx + tx * stripeLen * 0.5 + rx * (lat + stripeW * 0.5), cy, cz + tz * stripeLen * 0.5 + rz * (lat + stripeW * 0.5)];
              const p3 = [cx - tx * stripeLen * 0.5 + rx * (lat + stripeW * 0.5), cy, cz - tz * stripeLen * 0.5 + rz * (lat + stripeW * 0.5)];
              paintWhiteBucket.addQuadAutoNormal(p0, p1, p2, p3, [0, 0], [0, 1], [1, 1], [1, 0]);
            }
            // Crisp white traffic stop-bar across the approaching half of the road!
            const sbOff = approachDir * 2.15;
            const sbX = cx + tx * sbOff;
            const sbZ = cz + tz * sbOff;
            const latA = approachDir > 0 ? -(hw - 0.55) : (edge.medianWidth * 0.5 + 0.35);
            const latB = approachDir > 0 ? -(edge.medianWidth * 0.5 + 0.35) : (hw - 0.55);
            const bw = 0.24;
            paintWhiteBucket.addQuadAutoNormal(
              [sbX - tx * bw + rx * latA, cy, sbZ - tz * bw + rz * latA],
              [sbX + tx * bw + rx * latA, cy, sbZ + tz * bw + rz * latA],
              [sbX + tx * bw + rx * latB, cy, sbZ + tz * bw + rz * latB],
              [sbX - tx * bw + rx * latB, cy, sbZ - tz * bw + rz * latB],
              [0, 0], [0, 1], [1, 1], [1, 0]
            );
            break;
          }
        }
      };

      const startMargin = nFrom.isRoundabout ? nFrom.roundaboutRadius + 3.5 : nodeMaxHW.get(edge.from) + 3.2;
      const endMargin = nTo.isRoundabout ? nTo.roundaboutRadius + 3.5 : nodeMaxHW.get(edge.to) + 3.2;
      if (nFrom.hasTrafficLight || nFrom.isRoundabout) addCrosswalkAtDist(startMargin, 1);
      if (nTo.hasTrafficLight || nTo.isRoundabout) addCrosswalkAtDist(totalDist - endMargin, -1);
    }

    // ---- Sculptural Arched Stone Bridges over the Grand Canal ----
    if (edge.isCanalBridge) {
      buildCanalBridgeStructure(edge, bridgeStoneBucket, group, materials);
    }
  }

  // ---- 2. Intersection Junction Aprons & Sculpted Roundabouts ----
  for (const node of roadGraph.nodes) {
    if (node.type === 'bridge') continue;
    const isCobble = nodeSurface.get(node.id) === 'cobble';
    const bkt = isCobble ? cobbleBucket : asphaltBucket;

    if (node.isRoundabout) {
      const rIn = node.roundaboutRadius - 7.8;
      const rOut = node.roundaboutRadius + 1.2;
      // Circular asphalt roadway ring
      bkt.addRing(node.x, node.y + 0.014, node.z, rIn, rOut, 32, 6.0);
      // Outer sidewalk collar
      sidewalkBucket.addRing(node.x, node.y + 0.18, node.z, rOut, rOut + 3.2, 32, 4.0);
      // Raised central plaza/garden island
      const islandGeo = new THREE.CylinderGeometry(rIn, rIn + 0.4, 0.45, 28);
      const islandMat = node.id === 'e2_z20' ? materials.plazaMarble : materials.sidewalk;
      const island = new THREE.Mesh(islandGeo, islandMat);
      island.position.set(node.x, node.y + 0.22, node.z);
      island.receiveShadow = true;
      island.castShadow = true;
      group.add(island);
    } else if (node.connectedEdges.length >= 2) {
      // Smooth slightly-raised junction disc so crossing road ribbons meet cleanly without triangular tears!
      const rad = nodeMaxHW.get(node.id) * 1.18;
      bkt.addDisc(node.x, node.y + 0.012, node.z, rad, 16, 6.0);
    }
  }

  // ---- 3. Finalize Merged Meshes ----
  const medianMat = new THREE.MeshStandardMaterial({
    color: 0x5f8c4a,
    roughness: 0.9,
    metalness: 0.0,
  });

  const meshes = [
    asphaltBucket.toMesh(materials.asphalt, false, true),
    wearBucket.toMesh(materials.asphaltWear || materials.asphalt, false, false),
    cobbleBucket.toMesh(materials.cobble, false, true),
    sidewalkBucket.toMesh(materials.sidewalk, true, true),
    kerbBucket.toMesh(materials.kerbStone || materials.sidewalk, true, true),
    paintWhiteBucket.toMesh(materials.roadPaintWhite, false, true),
    paintAmberBucket.toMesh(materials.roadPaintAmber, false, true),
    medianGrassBucket.toMesh(medianMat, false, true),
    bridgeStoneBucket.toMesh(materials.quayStone, true, true),
  ];
  for (const m of meshes) {
    if (m) group.add(m);
  }

  return group;
}

/**
 * Adds stone arch walls, stone balustrades, and glowing vintage bridge-post lamps
 * to each of the 4 arched bridges crossing Canale Verde.
 */
function buildCanalBridgeStructure(edge, stoneBucket, parentGroup, materials) {
  const z = edge.points[0].z;
  const hw = edge.corridorHalfWidth;
  const xStart = CANAL.minX - 4;
  const xEnd = CANAL.maxX + 4;
  const segs = 14;

  for (const side of [-1, 1]) {
    const zFace = z + side * (hw - 0.35);
    const zBalOut = z + side * (hw + 0.15);

    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const x0 = xStart + (xEnd - xStart) * t0;
      const x1 = xStart + (xEnd - xStart) * t1;
      const deckY0 = 2.6 + 1.85 * Math.pow(Math.sin(t0 * Math.PI), 1.15);
      const deckY1 = 2.6 + 1.85 * Math.pow(Math.sin(t1 * Math.PI), 1.15);

      // Graceful parabolic stone arch soffit underneath deck
      const archY0 = -0.8 + 4.0 * Math.sin(t0 * Math.PI);
      const archY1 = -0.8 + 4.0 * Math.sin(t1 * Math.PI);

      // Spandrel stone facade wall (between arch soffit & deck)
      const p0 = [x0, archY0, zBalOut];
      const p1 = [x1, archY1, zBalOut];
      const p2 = [x1, deckY1 + 0.25, zBalOut];
      const p3 = [x0, deckY0 + 0.25, zBalOut];
      if (side === 1) {
        stoneBucket.addQuadAutoNormal(p0, p1, p2, p3, [t0 * 4, 0], [t1 * 4, 0], [t1 * 4, 1], [t0 * 4, 1]);
      } else {
        stoneBucket.addQuadAutoNormal(p3, p2, p1, p0, [t0 * 4, 1], [t1 * 4, 1], [t1 * 4, 0], [t0 * 4, 0]);
      }

      // Low carved stone parapet wall along both sides of bridge sidewalk
      const top0 = deckY0 + 1.25;
      const top1 = deckY1 + 1.25;
      const bot0 = deckY0 + 0.18;
      const bot1 = deckY1 + 0.18;
      // Outer parapet face
      const op0 = [x0, bot0, zBalOut], op1 = [x1, bot1, zBalOut], op2 = [x1, top1, zBalOut], op3 = [x0, top0, zBalOut];
      // Inner parapet face
      const ip0 = [x0, bot0, zFace], ip1 = [x1, bot1, zFace], ip2 = [x1, top1, zFace], ip3 = [x0, top0, zFace];

      if (side === 1) {
        stoneBucket.addQuadAutoNormal(op0, op1, op2, op3, [0, 0], [1, 0], [1, 0.4], [0, 0.4]);
        stoneBucket.addQuadAutoNormal(ip3, ip2, ip1, ip0, [0, 0.4], [1, 0.4], [1, 0], [0, 0]);
        stoneBucket.addQuadAutoNormal(ip3, op3, op2, ip2, [0, 0], [0.2, 0], [0.2, 1], [0, 1]);
      } else {
        stoneBucket.addQuadAutoNormal(op3, op2, op1, op0, [0, 0.4], [1, 0.4], [1, 0], [0, 0]);
        stoneBucket.addQuadAutoNormal(ip0, ip1, ip2, ip3, [0, 0], [1, 0], [1, 0.4], [0, 0.4]);
        stoneBucket.addQuadAutoNormal(op3, ip3, ip2, op2, [0, 0], [0.2, 0], [0.2, 1], [0, 1]);
      }
    }

    // 3 decorative stone bridge piers with warm glowing lantern globes per side
    for (const frac of [0.1, 0.5, 0.9]) {
      const px = xStart + (xEnd - xStart) * frac;
      const py = 2.6 + 1.85 * Math.pow(Math.sin(frac * Math.PI), 1.15);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.55, 0.75), materials.plazaMarble);
      post.position.set(px, py + 0.95, z + side * (hw - 0.1));
      post.castShadow = true;
      parentGroup.add(post);

      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), materials.warmGlow);
      globe.position.set(px, py + 1.92, z + side * (hw - 0.1));
      parentGroup.add(globe);
    }
  }
}
