/**
 * Solmara Coordinated Traffic Signal System.
 * Builds properly oriented 4-way corner signal gantries with glowing Red/Amber/Green
 * traffic lenses and synchronized Pedestrian Walk/Stop signals at every signalized
 * intersection in `cityData.roadGraph` — rendered in only 4 GPU draw calls!
 *
 * Exposes a clean query API consumed by vehicles, pedestrians, and future Stage 3–4
 * police/gameplay systems:
 *   - getVehicleSignal(nodeId, axis)   -> 'green' | 'yellow' | 'red'
 *   - getPedestrianSignal(nodeId, walkAxis) -> 'walk' | 'flash' | 'stop'
 */

import * as THREE from 'three';

const CYCLE_SEC = 28.8;
const GREEN_SEC = 11.0;
const YELLOW_SEC = 2.4;
const ALL_RED_SEC = 1.0;
const HALF_CYCLE = GREEN_SEC + YELLOW_SEC + ALL_RED_SEC; // 14.4s

const _dummy = new THREE.Object3D();
const _col = new THREE.Color();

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

function createLensGlowTex() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0.0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class TrafficSignalSystem {
  constructor(cityData, materials) {
    this.cityData = cityData;
    this.group = new THREE.Group();
    this.group.name = 'TrafficSignals';

    this.intersections = new Map(); // nodeId -> { node, offset, phase, nsState, ewState, nsPed, ewPed }
    this.gantries = []; // Visual instances bound to an intersection & axis

    this.elapsed = 0;
    this._buildIntersections(materials);
  }

  _buildIntersections(materials) {
    const { roadGraph } = this.cityData;
    const edgesById = new Map(roadGraph.edges.map((e) => [e.id, e]));

    // Compute per-node max road half-width for NS and EW approaches separately
    for (const node of roadGraph.nodes) {
      if (!node.hasTrafficLight) continue;

      let maxHW_NS = 5.0;
      let maxHW_EW = 5.0;
      const incomingApproaches = []; // { dx, dz, axis, edge } pointing FROM node OUT along edge

      for (const eId of node.connectedEdges) {
        const edge = edgesById.get(eId);
        if (!edge) continue;
        const pts = edge.points;
        const atStart = edge.from === node.id;
        const p0 = atStart ? pts[0] : pts[pts.length - 1];
        const p1 = atStart ? pts[Math.min(2, pts.length - 1)] : pts[Math.max(0, pts.length - 3)];
        const outX = p1.x - p0.x;
        const outZ = p1.z - p0.z;
        const len = Math.hypot(outX, outZ) || 1;
        const ux = outX / len;
        const uz = outZ / len;
        const axis = Math.abs(uz) >= Math.abs(ux) ? 'NS' : 'EW';

        if (axis === 'NS') maxHW_NS = Math.max(maxHW_NS, edge.halfWidth);
        else maxHW_EW = Math.max(maxHW_EW, edge.halfWidth);

        incomingApproaches.push({ ux, uz, axis, edge });
      }

      // Coordinated green-wave timing along avenues
      const phaseOffset = (((node.x * 0.045 + node.z * 0.038) % CYCLE_SEC) + CYCLE_SEC) % CYCLE_SEC;
      const inter = {
        node,
        phaseOffset,
        nsState: 'green',
        ewState: 'red',
        nsPed: 'walk', // Pedestrians walking N-S (across EW road)
        ewPed: 'stop', // Pedestrians walking E-W (across NS road)
      };
      this.intersections.set(node.id, inter);

      // Place one crisp cantilevered signal gantry on the right-hand sidewalk corner
      // for each incoming road approach (facing oncoming traffic!).
      for (const app of incomingApproaches) {
        // Incoming traffic travels TOWARD node with forward = (-ux, -uz).
        // Right-hand side of oncoming traffic: forward × up = (uz, -ux).
        const fwdX = -app.ux;
        const fwdZ = -app.uz;
        const rightX = -fwdZ; // = app.uz
        const rightZ = fwdX;  // = -app.ux

        const roadHW = app.edge.halfWidth;
        const crossHW = app.axis === 'NS' ? maxHW_EW : maxHW_NS;

        // Pole sits neatly on sidewalk corner behind the crosswalk!
        const backDist = crossHW + 2.4;
        const sideDist = roadHW + 0.95;
        const px = node.x + app.ux * backDist + rightX * sideDist;
        const pz = node.z + app.uz * backDist + rightZ * sideDist;
        const py = node.y + 0.18;

        // Local gantry frame:
        //   +Z faces approaching traffic (toward app.ux, app.uz)
        //   -X reaches LEFT across the roadway from the right-hand curb (arm extends along -X in local space?
        //   Let's check Three.js rotation.y = yaw:
        //     local +Z -> (sin(yaw), 0, cos(yaw))
        //     local +X -> (cos(yaw), 0, -sin(yaw))
        //   If local +Z points along (app.ux, app.uz), then yaw = atan2(app.ux, app.uz).
        //   Then local +X = (app.uz, 0, -app.ux) = (rightX, 0, rightZ)!
        //   So reaching LEFT from the right-hand curb OUT OVER the road is local -X!!
        const yaw = Math.atan2(app.ux, app.uz);
        const armReach = Math.min(4.8, roadHW * 0.68 + 0.8);

        this.gantries.push({
          inter,
          axis: app.axis,
          x: px,
          y: py,
          z: pz,
          yaw,
          armReach,
          // World positions of the 3 traffic lenses & pedestrian walk lens computed below
        });
      }
    }

    if (this.gantries.length === 0) return;

    // 1. Merged Signal Pole + Cantilever Arm + Signal Head Housing (1 InstancedMesh!)
    const mast = new THREE.CylinderGeometry(0.11, 0.15, 6.2, 7);
    mast.translate(0, 3.1, 0);
    const basePlinth = new THREE.CylinderGeometry(0.22, 0.28, 0.45, 7);
    basePlinth.translate(0, 0.22, 0);
    const arm = new THREE.CylinderGeometry(0.075, 0.095, 3.8, 6);
    arm.rotateZ(Math.PI * 0.5);
    arm.translate(-1.9, 5.95, 0);
    // Main hanging signal box facing +Z (oncoming cars)
    const headBox = new THREE.BoxGeometry(0.46, 1.32, 0.36);
    headBox.translate(-3.1, 5.65, 0.0);
    // Visor hoods above each lens for authentic street-level silhouette
    const hood1 = new THREE.BoxGeometry(0.44, 0.05, 0.22); hood1.translate(-3.1, 6.18, 0.22);
    const hood2 = new THREE.BoxGeometry(0.44, 0.05, 0.22); hood2.translate(-3.1, 5.78, 0.22);
    const hood3 = new THREE.BoxGeometry(0.44, 0.05, 0.22); hood3.translate(-3.1, 5.38, 0.22);
    // Secondary mast-mounted pedestrian signal box at eye-friendly 2.75m height
    const pedBox = new THREE.BoxGeometry(0.28, 0.54, 0.28);
    pedBox.translate(-0.22, 2.75, 0);

    const poleGeo = mergeParts([mast, basePlinth, arm, headBox, hood1, hood2, hood3, pedBox]);
    const poleInst = new THREE.InstancedMesh(poleGeo, materials.darkIron, this.gantries.length);
    poleInst.castShadow = true;

    // 2. All Signal Lenses (3 traffic lenses + 1 pedestrian indicator per gantry = 4 * N instances in 1 draw call!)
    const lensGeo = new THREE.CircleGeometry(0.135, 10);
    const lensMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    this.lensInst = new THREE.InstancedMesh(lensGeo, lensMat, this.gantries.length * 4);

    // 3. Soft additive night glow sprite on active traffic lens (1 draw call!)
    const glowTex = createLensGlowTex();
    const glowGeo = new THREE.PlaneGeometry(0.68, 0.68);
    this.glowMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.glowInst = new THREE.InstancedMesh(glowGeo, this.glowMat, this.gantries.length);

    const localPos = new THREE.Vector3();
    const qRot = new THREE.Quaternion();
    const yAxis = new THREE.Vector3(0, 1, 0);

    this.gantries.forEach((g, i) => {
      _dummy.position.set(g.x, g.y, g.z);
      _dummy.rotation.set(0, g.yaw, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      poleInst.setMatrixAt(i, _dummy.matrix);

      qRot.setFromAxisAngle(yAxis, g.yaw);

      // 3 Traffic lenses: Red (top 6.04), Yellow (mid 5.65), Green (bot 5.26)
      const lensYs = [6.04, 5.65, 5.26];
      g.lensWorldPos = [];
      for (let l = 0; l < 3; l++) {
        localPos.set(-3.1, lensYs[l], 0.195).applyQuaternion(qRot);
        const wx = g.x + localPos.x;
        const wy = g.y + localPos.y;
        const wz = g.z + localPos.z;
        g.lensWorldPos.push({ x: wx, y: wy, z: wz });
        _dummy.position.set(wx, wy, wz);
        _dummy.rotation.set(0, g.yaw, 0);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        this.lensInst.setMatrixAt(i * 4 + l, _dummy.matrix);
      }

      // 4th lens: Pedestrian indicator facing sideways across the road (-X direction)
      localPos.set(-0.37, 2.78, 0).applyQuaternion(qRot);
      _dummy.position.set(g.x + localPos.x, g.y + localPos.y, g.z + localPos.z);
      _dummy.rotation.set(0, g.yaw - Math.PI * 0.5, 0);
      _dummy.scale.setScalar(0.85);
      _dummy.updateMatrix();
      this.lensInst.setMatrixAt(i * 4 + 3, _dummy.matrix);

      // Initial glow position
      const p0 = g.lensWorldPos[0];
      _dummy.position.set(p0.x, p0.y, p0.z);
      _dummy.rotation.set(0, g.yaw, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      this.glowInst.setMatrixAt(i, _dummy.matrix);
    });

    this.group.add(poleInst, this.lensInst, this.glowInst);
    this._updateSignals(0, 0);
  }

  _updateSignals(t, nightFactor) {
    const dimRed = 0x261010;
    const dimAmb = 0x261f0e;
    const dimGrn = 0x0d2618;
    const litRed = 0xff3526;
    const litAmb = 0xffbf24;
    const litGrn = 0x1ef07c;
    const pedWalk = 0x4df5cf;
    const pedStop = 0xff4c29;

    const flashOn = Math.floor(t * 2.5) % 2 === 0;

    for (const inter of this.intersections.values()) {
      const cyc = (t + inter.phaseOffset) % CYCLE_SEC;
      if (cyc < GREEN_SEC) {
        inter.nsState = 'green';
        inter.ewState = 'red';
        inter.nsPed = cyc < GREEN_SEC - 2.6 ? 'walk' : 'flash';
        inter.ewPed = 'stop';
      } else if (cyc < GREEN_SEC + YELLOW_SEC) {
        inter.nsState = 'yellow';
        inter.ewState = 'red';
        inter.nsPed = 'stop';
        inter.ewPed = 'stop';
      } else if (cyc < HALF_CYCLE) {
        inter.nsState = 'red';
        inter.ewState = 'red';
        inter.nsPed = 'stop';
        inter.ewPed = 'stop';
      } else if (cyc < HALF_CYCLE + GREEN_SEC) {
        inter.nsState = 'red';
        inter.ewState = 'green';
        inter.nsPed = 'stop';
        inter.ewPed = cyc < HALF_CYCLE + GREEN_SEC - 2.6 ? 'walk' : 'flash';
      } else if (cyc < HALF_CYCLE + GREEN_SEC + YELLOW_SEC) {
        inter.nsState = 'red';
        inter.ewState = 'yellow';
        inter.nsPed = 'stop';
        inter.ewPed = 'stop';
      } else {
        inter.nsState = 'red';
        inter.ewState = 'red';
        inter.nsPed = 'stop';
        inter.ewPed = 'stop';
      }
    }

    if (!this.lensInst) return;

    this.glowMat.opacity = 0.22 + nightFactor * 0.62;

    for (let i = 0; i < this.gantries.length; i++) {
      const g = this.gantries[i];
      const state = g.axis === 'NS' ? g.inter.nsState : g.inter.ewState;
      const pedState = g.axis === 'NS' ? g.inter.ewPed : g.inter.nsPed;
      // Note: On an NS road gantry, the ped box faces across the NS road (pedestrians walking EW -> ewPed!)

      const isR = state === 'red';
      const isY = state === 'yellow';
      const isG = state === 'green';

      _col.setHex(isR ? litRed : dimRed);
      this.lensInst.setColorAt(i * 4 + 0, _col);
      _col.setHex(isY ? litAmb : dimAmb);
      this.lensInst.setColorAt(i * 4 + 1, _col);
      _col.setHex(isG ? litGrn : dimGrn);
      this.lensInst.setColorAt(i * 4 + 2, _col);

      const pedCol = pedState === 'walk' ? pedWalk : pedState === 'flash' ? (flashOn ? pedStop : dimRed) : pedStop;
      _col.setHex(pedCol);
      this.lensInst.setColorAt(i * 4 + 3, _col);

      // Snap soft halo glow to whichever lens is currently active!
      const activeIdx = isR ? 0 : isY ? 1 : 2;
      const lp = g.lensWorldPos[activeIdx];
      _dummy.position.set(lp.x, lp.y, lp.z);
      _dummy.rotation.set(0, g.yaw, 0);
      _dummy.scale.setScalar(1.0);
      _dummy.updateMatrix();
      this.glowInst.setMatrixAt(i, _dummy.matrix);
      _col.setHex(isR ? litRed : isY ? litAmb : litGrn);
      this.glowInst.setColorAt(i, _col);
    }

    this.lensInst.instanceColor.needsUpdate = true;
    this.glowInst.instanceMatrix.needsUpdate = true;
    if (this.glowInst.instanceColor) this.glowInst.instanceColor.needsUpdate = true;
  }

  update(dt, nightFactor = 0) {
    this.elapsed += dt;
    this._updateSignals(this.elapsed, nightFactor);
  }

  /** Query vehicle signal for approaching `nodeId` along `'NS'` or `'EW'` */
  getVehicleSignal(nodeId, axis) {
    const inter = this.intersections.get(nodeId);
    if (!inter) return 'green';
    return axis === 'NS' ? inter.nsState : inter.ewState;
  }

  /** Query pedestrian signal for walking along `walkAxis` ('NS' or 'EW') across the perpendicular road */
  getPedestrianSignal(nodeId, walkAxis) {
    const inter = this.intersections.get(nodeId);
    if (!inter) return 'walk';
    return walkAxis === 'NS' ? inter.nsPed : inter.ewPed;
  }
}
