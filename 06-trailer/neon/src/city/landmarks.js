/**
 * Solmara Hand-Crafted Hero Landmarks (10 Signature Architectural Setpieces).
 * Includes crisp world-scaled UVs on Torre Solmara, sleek extruded cargo freighter bow,
 * seamless cliff plaza integration at Observatorio Helios, and classical pergola gardens.
 */

import * as THREE from 'three';
import { getTerrainHeight, getBridgeDeckY } from './terrain.js';
import { DISTRICTS } from './config.js';

/** Apply crisp world-scale non-stretched UVs on any BoxGeometry */
function tileBoxUVs(geo, w, h, d, tileX = 11, tileY = 14) {
  const uv = geo.attributes.uv;
  const norm = geo.attributes.normal;
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (ny > 0.5) {
      uv.setXY(i, (x + w * 0.5) / tileX, (z + d * 0.5) / tileX);
    } else if (nx > 0.5) {
      uv.setXY(i, (z + d * 0.5) / tileX, (y + h * 0.5) / tileY);
    } else {
      uv.setXY(i, (x + w * 0.5) / tileX, (y + h * 0.5) / tileY);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

export function buildLandmarks(materials) {
  const group = new THREE.Group();
  group.name = 'HeroLandmarks';
  const animated = {
    ferrisWheel: null,
    ferrisGondolas: [],
    lighthouseBeam: null,
    lighthouseBeamMat: null,
    fountainWater: null,
    emissiveGlassMats: [],
    ferrisLightMat: null,
    ferrisLedInstances: null,
    bridgeLightMat: null,
    observatorySlitMat: null,
    cranes: [],
    beaconMeshes: [],
  };

  group.add(buildTorreSolmara(materials, animated));
  group.add(buildPlazaDelSol(materials, animated));
  group.add(buildPuenteDelSol(materials, animated));
  group.add(buildHeliosObservatory(materials, animated));
  group.add(buildTorreCampana(materials));
  group.add(buildMuseoSolmara(materials, animated));
  group.add(buildJardinesPergola(materials));
  group.add(buildPierAndFerrisWheel(materials, animated));
  group.add(buildFaroSolmara(materials, animated));
  group.add(buildPortoFerroCranesAndShip(materials, animated));

  return { group, animated };
}

/** 1. TORRE SOLMARA — 124m Neo-Art-Deco Limestone & Aquamarine-Glass Flagship Tower */
function buildTorreSolmara(materials, animated) {
  const g = new THREE.Group();
  const x = 155, z = -30;
  const baseY = getTerrainHeight(x, z);
  g.position.set(x, baseY, z);

  // Dedicated non-vertex-colored glass material for hero tower
  const towerGlassMat = materials.glassCurtain.clone();
  towerGlassMat.vertexColors = false;
  animated.emissiveGlassMats.push(towerGlassMat);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(34, 4.0, 34), materials.whiteMarble);
  plinth.position.y = 0.5;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  g.add(plinth);

  const pod = new THREE.Mesh(new THREE.BoxGeometry(27, 11.5, 27), materials.whiteMarble);
  pod.position.y = 7.6;
  pod.castShadow = true;
  pod.receiveShadow = true;
  g.add(pod);

  const lobbyGeo = tileBoxUVs(new THREE.BoxGeometry(27.3, 5.4, 27.3), 27.3, 5.4, 27.3, 6.8, 5.4);
  const lobbyGlass = new THREE.Mesh(lobbyGeo, materials.shopfront);
  lobbyGlass.position.y = 5.0;
  g.add(lobbyGlass);

  const tiers = [
    { w: 22.4, h: 38, y: 13.4 },
    { w: 17.4, h: 28, y: 51.4 },
    { w: 12.2, h: 18, y: 79.4 },
  ];
  for (const t of tiers) {
    const coreGeo = tileBoxUVs(new THREE.BoxGeometry(t.w, t.h, t.w), t.w, t.h, t.w, 11.2, 14.0);
    const core = new THREE.Mesh(coreGeo, towerGlassMat);
    core.position.y = t.y + t.h * 0.5;
    core.castShadow = true;
    core.receiveShadow = true;
    g.add(core);

    for (const off of [-t.w * 0.34, 0, t.w * 0.34]) {
      const finNS = new THREE.Mesh(new THREE.BoxGeometry(1.45, t.h + 1.4, t.w + 1.2), materials.whiteMarble);
      finNS.position.set(off, t.y + t.h * 0.5 + 0.5, 0);
      finNS.castShadow = true;
      g.add(finNS);

      const finEW = new THREE.Mesh(new THREE.BoxGeometry(t.w + 1.2, t.h + 1.4, 1.45), materials.whiteMarble);
      finEW.position.set(0, t.y + t.h * 0.5 + 0.5, off);
      finEW.castShadow = true;
      g.add(finEW);
    }

    const band = new THREE.Mesh(new THREE.BoxGeometry(t.w + 1.8, 1.05, t.w + 1.8), materials.bronzeTrim);
    band.position.y = t.y + t.h + 0.2;
    g.add(band);
  }

  // Illuminated Golden Art-Deco Crown Lantern
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.8, 8.5, 8), materials.warmGlow);
  lantern.position.y = 101.6;
  g.add(lantern);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.65, 9.6, 1.3), materials.bronzeTrim);
    rib.position.set(Math.cos(a) * 5.1, 101.8, Math.sin(a) * 5.1);
    rib.rotation.y = -a;
    g.add(rib);
  }

  const cap = new THREE.Mesh(new THREE.ConeGeometry(4.3, 7.5, 8), materials.bronzeTrim);
  cap.position.y = 109.6;
  cap.castShadow = true;
  g.add(cap);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.72, 16, 8), materials.bronzeTrim);
  spire.position.y = 117.4;
  g.add(spire);

  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), materials.beaconRed);
  beacon.position.y = 125.6;
  g.add(beacon);

  return g;
}

/** 2. PLAZA DEL SOL — Grand Civic Roundabout Sunburst Fountain at (115, 20) */
function buildPlazaDelSol(materials, animated) {
  const g = new THREE.Group();
  const x = 115, z = 20;
  const baseY = getTerrainHeight(x, z);
  g.position.set(x, baseY + 0.45, z);

  const basinWall = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 9.8, 1.2, 32), materials.whiteMarble);
  basinWall.position.y = 0.6;
  basinWall.receiveShadow = true;
  basinWall.castShadow = true;
  g.add(basinWall);

  const pool = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.2, 0.2, 32), materials.poolWater);
  pool.position.y = 1.05;
  g.add(pool);
  animated.fountainWater = pool;

  const ped = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.0, 2.8, 16), materials.whiteMarble);
  ped.position.y = 2.0;
  ped.castShadow = true;
  g.add(ped);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.46, 12, 36), materials.bronzeTrim);
  ring.position.y = 7.6;
  ring.castShadow = true;
  g.add(ring);

  const orb = new THREE.Mesh(new THREE.SphereGeometry(1.45, 16, 16), materials.bronzeTrim);
  orb.position.y = 7.6;
  orb.castShadow = true;
  g.add(orb);

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const ray = new THREE.Mesh(new THREE.ConeGeometry(0.24, 3.0, 6), materials.bronzeTrim);
    ray.position.set(Math.cos(a) * 3.0, 7.6 + Math.sin(a) * 3.0, 0);
    ray.rotation.z = a - Math.PI * 0.5;
    g.add(ray);
  }

  return g;
}

/** 3. PUENTE DEL SOL — Monumental Twin-Pylon Harbor Suspension Bridge (X=240, Z=152..355) */
function buildPuenteDelSol(materials, animated) {
  const g = new THREE.Group();
  const bx = 240;
  const towerZs = [196, 310];
  const towerTopY = 66.0;
  const deckHalfW = 10.6;

  for (const az of [150, 357]) {
    const deckY = getBridgeDeckY(az);
    const abut = new THREE.Mesh(new THREE.BoxGeometry(24, deckY + 4, 10), materials.quayStone);
    abut.position.set(bx, (deckY - 4) * 0.5, az);
    abut.castShadow = true;
    abut.receiveShadow = true;
    g.add(abut);
  }

  for (const tz of towerZs) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(27.5, 10.5, 9.5), materials.quayStone);
    pier.position.set(bx, -0.5, tz);
    pier.receiveShadow = true;
    pier.castShadow = true;
    g.add(pier);

    for (const side of [-1, 1]) {
      const lx = bx + side * (deckHalfW + 0.9);
      const legLower = new THREE.Mesh(new THREE.BoxGeometry(2.9, 34, 3.8), materials.bridgeVermilion);
      legLower.position.set(lx, 20, tz);
      legLower.castShadow = true;
      legLower.receiveShadow = true;
      g.add(legLower);

      const legUpper = new THREE.Mesh(new THREE.BoxGeometry(2.2, 30, 3.0), materials.bridgeVermilion);
      legUpper.position.set(lx, 51, tz);
      legUpper.castShadow = true;
      g.add(legUpper);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 3.4), materials.whiteMarble);
      cap.position.set(lx, towerTopY + 0.8, tz);
      g.add(cap);

      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), materials.beaconRed);
      beacon.position.set(lx, towerTopY + 2.4, tz);
      g.add(beacon);
    }

    const deckY = getBridgeDeckY(tz);
    for (const cy of [deckY - 2.2, 39, 57, 64.5]) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(deckHalfW * 2 + 2, 2.4, 2.5), materials.bridgeVermilion);
      brace.position.set(bx, cy, tz);
      brace.castShadow = true;
      g.add(brace);
    }
    const med = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 2.8, 12), materials.whiteMarble);
    med.rotation.x = Math.PI * 0.5;
    med.position.set(bx, 60.8, tz);
    g.add(med);
  }

  // Merge deck girder & sleek open coastal bridge railings into InstancedMeshes!
  const deckSegs = 28;
  const railHalfW = 9.75; // Aligns precisely with roadBuilder bridge corridorHalfWidth (9.8m)
  const girderGeo = new THREE.BoxGeometry(railHalfW * 1.94, 1.85, 8.0);
  const topRailGeo = new THREE.BoxGeometry(0.24, 0.16, 8.0);
  const midRailGeo = new THREE.BoxGeometry(0.16, 0.12, 8.0);
  const postGeo = new THREE.BoxGeometry(0.22, 1.15, 0.22);

  const girders = new THREE.InstancedMesh(girderGeo, materials.bridgeVermilion, deckSegs);
  const topRails = new THREE.InstancedMesh(topRailGeo, materials.whiteMarble, deckSegs * 2);
  const midRails = new THREE.InstancedMesh(midRailGeo, materials.bridgeVermilion, deckSegs * 2);
  const railPosts = new THREE.InstancedMesh(postGeo, materials.whiteMarble, deckSegs * 4);
  girders.castShadow = true;
  const dum = new THREE.Object3D();

  for (let i = 0; i < deckSegs; i++) {
    const z0 = 148 + (i / deckSegs) * 210;
    const z1 = 148 + ((i + 1) / deckSegs) * 210;
    const zm = (z0 + z1) * 0.5;
    const y0 = getBridgeDeckY(z0);
    const y1 = getBridgeDeckY(z1);
    const ym = (y0 + y1) * 0.5;
    const segLen = Math.hypot(z1 - z0, y1 - y0);
    const pitch = Math.atan2(y1 - y0, z1 - z0);

    // Girder sits cleanly BELOW deck (top at ym - 0.52) so ZERO red bleed-through on road!
    dum.position.set(bx, ym - 1.48, zm);
    dum.rotation.set(-pitch, 0, 0);
    dum.scale.set(1, 1, (segLen + 0.2) / 8.0);
    dum.updateMatrix();
    girders.setMatrixAt(i, dum.matrix);

    let rIdx = i * 2;
    let pIdx = i * 4;
    for (const side of [-1, 1]) {
      const rx = bx + side * railHalfW;
      dum.position.set(rx, ym + 1.24, zm);
      dum.rotation.set(-pitch, 0, 0);
      dum.scale.set(1, 1, (segLen + 0.15) / 8.0);
      dum.updateMatrix();
      topRails.setMatrixAt(rIdx, dum.matrix);

      dum.position.set(rx, ym + 0.72, zm);
      dum.updateMatrix();
      midRails.setMatrixAt(rIdx, dum.matrix);
      rIdx++;

      // Two vertical stanchion posts per railing segment
      dum.rotation.set(0, 0, 0);
      dum.scale.set(1, 1, 1);
      dum.position.set(rx, y0 + 0.74, z0 + 1.8);
      dum.updateMatrix();
      railPosts.setMatrixAt(pIdx++, dum.matrix);

      dum.position.set(rx, ym + 0.74, zm + 1.8);
      dum.updateMatrix();
      railPosts.setMatrixAt(pIdx++, dum.matrix);
    }
  }
  g.add(girders, topRails, midRails, railPosts);

  // Sweeping Main Suspension Cables + Instanced Suspender Ropes
  const cableMat = new THREE.MeshStandardMaterial({ color: 0xe6ddd0, roughness: 0.38, metalness: 0.65 });
  function cableY(z) {
    if (z <= towerZs[0]) {
      const t = (z - 148) / (towerZs[0] - 148);
      return 6.5 + (towerTopY - 6.5) * Math.pow(t, 1.45);
    } else if (z >= towerZs[1]) {
      const t = (358 - z) / (358 - towerZs[1]);
      return 6.5 + (towerTopY - 6.5) * Math.pow(t, 1.45);
    } else {
      const u = ((z - towerZs[0]) / (towerZs[1] - towerZs[0])) * 2 - 1;
      return 23.5 + (towerTopY - 23.5) * (u * u);
    }
  }

  const suspList = [];
  for (const side of [-1, 1]) {
    const cx = bx + side * (deckHalfW + 0.9);
    const pts = [];
    for (let z = 148; z <= 358; z += 5) pts.push(new THREE.Vector3(cx, cableY(z), z));
    const curve = new THREE.CatmullRomCurve3(pts);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 56, 0.42, 7, false), cableMat);
    cable.castShadow = true;
    g.add(cable);

    for (let z = 160; z <= 346; z += 9) {
      if (Math.abs(z - towerZs[0]) < 4 || Math.abs(z - towerZs[1]) < 4) continue;
      const topC = cableY(z), botD = getBridgeDeckY(z);
      if (topC - botD > 1.2) suspList.push({ x: cx, y: (topC + botD) * 0.5, z, len: topC - botD });
    }
  }
  const suspGeo = new THREE.CylinderGeometry(0.09, 0.09, 1.0, 5);
  const suspMesh = new THREE.InstancedMesh(suspGeo, materials.darkIron, suspList.length);
  suspList.forEach((s, i) => {
    dum.position.set(s.x, s.y, s.z);
    dum.rotation.set(0, 0, 0);
    dum.scale.set(1, s.len, 1);
    dum.updateMatrix();
    suspMesh.setMatrixAt(i, dum.matrix);
  });
  g.add(suspMesh);

  // Suspension cable necklace lights + deck lamp posts + illuminated pylon accent bands!
  const bridgeLightMat = new THREE.MeshStandardMaterial({
    color: 0xfff5db,
    emissive: 0xffd27d,
    emissiveIntensity: 0.4,
    roughness: 0.25,
  });
  animated.bridgeLightMat = bridgeLightMat;
  const neckCoords = [];
  for (const side of [-1, 1]) {
    const cx = bx + side * (deckHalfW + 0.9);
    for (let z = 154; z <= 352; z += 9) {
      neckCoords.push([cx, cableY(z) + 0.65, z, 1.15]);
    }
    // Bridge roadway lamps along deck parapet
    const rx = bx + side * (railHalfW - 0.15);
    for (let z = 158; z <= 348; z += 20) {
      neckCoords.push([rx, getBridgeDeckY(z) + 3.4, z, 1.0]);
    }
    // Warm vertical uplight globes along bridge pylon cross-braces
    for (const tz of towerZs) {
      neckCoords.push([cx, 39.2, tz, 1.5]);
      neckCoords.push([cx, 57.2, tz, 1.5]);
      neckCoords.push([cx, 64.8, tz, 1.4]);
    }
  }
  const neckGeo = new THREE.SphereGeometry(0.44, 7, 7);
  const neckInst = new THREE.InstancedMesh(neckGeo, bridgeLightMat, neckCoords.length);
  neckCoords.forEach((pt, i) => {
    dum.position.set(pt[0], pt[1], pt[2]);
    dum.rotation.set(0, 0, 0);
    dum.scale.setScalar(pt[3]);
    dum.updateMatrix();
    neckInst.setMatrixAt(i, dum.matrix);
  });
  g.add(neckInst);

  return g;
}

/** 4. OBSERVATORIO HELIOS — Perched cleanly inside Cabo Helios Roundabout Plaza (345, -245) */
function buildHeliosObservatory(materials, animated) {
  const g = new THREE.Group();
  const x = 345, z = -245;
  const baseY = getTerrainHeight(x, z);
  g.position.set(x, baseY, z);

  // Circular inner terrace fits INSIDE the 18m roundabout loop so roads flow smoothly around it!
  const terrace = new THREE.Mesh(new THREE.CylinderGeometry(11.6, 12.8, 3.6, 28), materials.quayStone);
  terrace.position.y = -0.6;
  terrace.receiveShadow = true;
  terrace.castShadow = true;
  g.add(terrace);

  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(11.2, 11.4, 0.7, 28), materials.whiteMarble);
  plaza.position.y = 1.4;
  plaza.receiveShadow = true;
  g.add(plaza);

  const drum = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 9.0, 10.5, 28), materials.whiteMarble);
  drum.position.y = 6.8;
  drum.castShadow = true;
  drum.receiveShadow = true;
  g.add(drum);

  const colGeo = new THREE.CylinderGeometry(0.42, 0.50, 9.8, 8);
  const cols = new THREE.InstancedMesh(colGeo, materials.whiteMarble, 14);
  cols.castShadow = true;
  const dum = new THREE.Object3D();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    dum.position.set(Math.cos(a) * 9.8, 6.5, Math.sin(a) * 9.8);
    dum.updateMatrix();
    cols.setMatrixAt(i, dum.matrix);
  }
  g.add(cols);

  const ring = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 10.5, 1.5, 28), materials.whiteMarble);
  ring.position.y = 11.8;
  ring.castShadow = true;
  g.add(ring);

  const brassRing = new THREE.Mesh(new THREE.TorusGeometry(9.0, 0.28, 8, 28), materials.bronzeTrim);
  brassRing.rotation.x = Math.PI * 0.5;
  brassRing.position.y = 12.8;
  g.add(brassRing);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(8.8, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.52),
    materials.copperPatina
  );
  dome.position.y = 12.4;
  dome.castShadow = true;
  g.add(dome);

  const obsSlitMat = new THREE.MeshStandardMaterial({
    color: 0x263240,
    emissive: 0x6ec8ff,
    emissiveIntensity: 0.0,
    roughness: 0.35,
  });
  animated.observatorySlitMat = obsSlitMat;
  const slit = new THREE.Mesh(
    new THREE.TorusGeometry(8.85, 0.75, 8, 20, Math.PI * 0.46),
    obsSlitMat
  );
  slit.position.y = 12.4;
  slit.rotation.y = Math.PI * 0.25;
  g.add(slit);

  // Twin side wings with small copper domes positioned cleanly inside the headland crown
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(6.8, 6.2, 6.2), materials.whiteMarble);
    wing.position.set(side * 10.2, 4.6, 0);
    wing.castShadow = true;
    wing.receiveShadow = true;
    g.add(wing);

    const miniDome = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      materials.copperPatina
    );
    miniDome.position.set(side * 11.2, 7.6, 0);
    miniDome.castShadow = true;
    g.add(miniDome);
  }

  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.4, 4.2, 8), materials.bronzeTrim);
  finial.position.y = 22.8;
  g.add(finial);

  return g;
}

/** 5. TORRE CAMPANA — Historic Hilltop Bell & Clock Tower in Solvana Alta (-275, -180) */
function buildTorreCampana(materials) {
  const g = new THREE.Group();
  const x = -275, z = -180;
  const baseY = getTerrainHeight(x, z);
  g.position.set(x, baseY, z);

  const piazza = new THREE.Mesh(new THREE.BoxGeometry(24, 5.0, 24), materials.quayStone);
  piazza.position.y = -2.2;
  piazza.receiveShadow = true;
  g.add(piazza);

  const warmStone = new THREE.MeshStandardMaterial({ color: 0xe8cfa8, roughness: 0.84, metalness: 0.03 });
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(8.6, 24, 8.6), warmStone);
  shaft.position.y = 12.2;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  g.add(shaft);

  for (const cy of [8, 16, 24]) {
    const corn = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.85, 9.6), materials.whiteMarble);
    corn.position.y = cy;
    corn.castShadow = true;
    g.add(corn);
  }

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const face = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.35, 20), materials.warmGlow);
    face.position.set(Math.sin(a) * 4.35, 20.0, Math.cos(a) * 4.35);
    face.rotation.x = Math.PI * 0.5;
    face.rotation.z = -a;
    g.add(face);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.18, 8, 20), materials.bronzeTrim);
    rim.position.set(Math.sin(a) * 4.5, 20.0, Math.cos(a) * 4.5);
    rim.rotation.y = a;
    g.add(rim);
  }

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.5, 6.2, 1.5), materials.whiteMarble);
      col.position.set(sx * 3.2, 27.4, sz * 3.2);
      col.castShadow = true;
      g.add(col);
    }
  }
  const bell = new THREE.Mesh(new THREE.ConeGeometry(1.45, 2.6, 12), materials.bronzeTrim);
  bell.position.y = 27.2;
  g.add(bell);

  const belfryTop = new THREE.Mesh(new THREE.BoxGeometry(9.4, 1.0, 9.4), materials.whiteMarble);
  belfryTop.position.y = 30.8;
  g.add(belfryTop);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(5.6, 11.5, 4), materials.copperPatina);
  spire.rotation.y = Math.PI * 0.25;
  spire.position.y = 37.0;
  spire.castShadow = true;
  g.add(spire);

  const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.25, 3.6, 6), materials.bronzeTrim);
  cross.position.y = 44.0;
  g.add(cross);

  return g;
}

/** 6. MUSEO SOLMARA — Sculptural Cantilevered White-Shell Arts Pavilion (115, -286) */
function buildMuseoSolmara(materials, animated) {
  const g = new THREE.Group();
  const x = 115, z = -286;
  const baseY = getTerrainHeight(x, z);
  g.position.set(x, baseY, z);

  const terrace = new THREE.Mesh(new THREE.BoxGeometry(58, 6.5, 40), materials.whiteMarble);
  terrace.position.y = -2.4;
  terrace.receiveShadow = true;
  terrace.castShadow = true;
  g.add(terrace);

  const pool = new THREE.Mesh(new THREE.BoxGeometry(52, 0.25, 11), materials.poolWater);
  pool.position.set(0, 0.92, 13.5);
  g.add(pool);

  // Sunlit bright aquamarine gallery glass
  const museoGlass = materials.glassCurtain.clone();
  museoGlass.vertexColors = false;
  animated.emissiveGlassMats.push(museoGlass);
  const hall = new THREE.Mesh(new THREE.CylinderGeometry(16.5, 15.5, 11.2, 32), museoGlass);
  hall.scale.set(1.45, 1, 0.85);
  hall.position.set(0, 6.5, -2);
  hall.castShadow = true;
  g.add(hall);

  const shellGeo = new THREE.CylinderGeometry(24, 24, 52, 24, 1, true, -Math.PI * 0.34, Math.PI * 0.68);
  shellGeo.rotateZ(Math.PI * 0.5);
  const shellMat = new THREE.MeshStandardMaterial({
    color: 0xfbf7f0,
    roughness: 0.42,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const shell = new THREE.Mesh(shellGeo, shellMat);
  shell.scale.set(1.05, 0.48, 0.95);
  shell.position.set(0, 4.8, -1);
  shell.castShadow = true;
  shell.receiveShadow = true;
  g.add(shell);

  for (const ox of [-22, -11, 0, 11, 22]) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(19.5, 0.55, 8, 24, Math.PI * 0.62),
      materials.whiteMarble
    );
    rib.position.set(ox, 1.5, -1);
    rib.rotation.y = Math.PI * 0.5;
    rib.rotation.z = Math.PI * 0.19;
    rib.scale.set(1.0, 0.66, 1.0);
    g.add(rib);
  }

  return g;
}

/** 7. JARDINES DE MIRADOR — Classical Sunlit Stone Pergola & Sunken Reflecting Pool (74, -225) */
function buildJardinesPergola(materials) {
  const g = new THREE.Group();
  const x = 74, z = -226;
  const baseY = getTerrainHeight(x, z);
  g.position.set(x, baseY, z);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(36, 2.2, 24), materials.whiteMarble);
  deck.position.y = -0.8;
  deck.receiveShadow = true;
  g.add(deck);

  const pool = new THREE.Mesh(new THREE.BoxGeometry(24, 0.25, 10), materials.poolWater);
  pool.position.set(0, 0.36, 0);
  g.add(pool);

  // Instanced colonnade columns around north & south edges
  const colGeo = new THREE.CylinderGeometry(0.35, 0.42, 4.8, 8);
  const cols = new THREE.InstancedMesh(colGeo, materials.whiteMarble, 12);
  cols.castShadow = true;
  const dum = new THREE.Object3D();
  let idx = 0;
  for (const sz of [-8.2, 8.2]) {
    for (let i = 0; i < 6; i++) {
      dum.position.set(-14 + i * 5.6, 2.7, sz);
      dum.updateMatrix();
      cols.setMatrixAt(idx++, dum.matrix);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(30.5, 0.65, 1.1), materials.whiteMarble);
    beam.position.set(0, 5.2, sz);
    beam.castShadow = true;
    g.add(beam);
  }
  g.add(cols);
  return g;
}

/** 8. MUELLE DEL SOL & RUEDA DEL MAR — Timber Boardwalk Pier + Rotating Ferris Wheel (-255, 148..285) */
function buildPierAndFerrisWheel(materials, animated) {
  const g = new THREE.Group();
  const px = -255;

  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(16, 0.65, 138), materials.woodPier);
  pierDeck.position.set(px, 2.75, 217);
  pierDeck.receiveShadow = true;
  pierDeck.castShadow = true;
  g.add(pierDeck);

  const head = new THREE.Mesh(new THREE.BoxGeometry(30, 0.7, 32), materials.woodPier);
  head.position.set(px, 2.75, 270);
  head.receiveShadow = true;
  head.castShadow = true;
  g.add(head);

  // Instanced pilings & pier lamp posts (low draw calls!)
  const pilingMat = new THREE.MeshStandardMaterial({ color: 0x5c4634, roughness: 0.9 });
  const pileGeo = new THREE.CylinderGeometry(0.32, 0.38, 7.5, 7);
  const postGeo = new THREE.CylinderGeometry(0.1, 0.14, 3.6, 6);
  const lampGeo = new THREE.SphereGeometry(0.28, 8, 8);
  const pilesData = [], postsData = [];
  for (let pz = 156; pz <= 284; pz += 11) {
    const hw = pz > 254 ? 13.5 : 7.0;
    for (const side of [-1, 1]) {
      pilesData.push([px + side * hw, -0.8, pz]);
      if ((pz - 156) % 22 === 0) postsData.push([px + side * (hw - 0.3), pz]);
    }
  }
  const dum = new THREE.Object3D();
  const pileInst = new THREE.InstancedMesh(pileGeo, pilingMat, pilesData.length);
  pilesData.forEach((p, i) => { dum.position.set(p[0], p[1], p[2]); dum.updateMatrix(); pileInst.setMatrixAt(i, dum.matrix); });
  const postInst = new THREE.InstancedMesh(postGeo, materials.whiteMarble, postsData.length);
  const lampInst = new THREE.InstancedMesh(lampGeo, materials.warmGlow, postsData.length);
  postsData.forEach((p, i) => {
    dum.position.set(p[0], 4.8, p[1]); dum.updateMatrix(); postInst.setMatrixAt(i, dum.matrix);
    dum.position.set(p[0], 6.7, p[1]); dum.updateMatrix(); lampInst.setMatrixAt(i, dum.matrix);
  });
  g.add(pileInst, postInst, lampInst);

  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.05, 108), materials.whiteMarble);
    rail.position.set(px + side * 7.8, 3.55, 202);
    g.add(rail);
  }

  for (const [ox, oz, col] of [[-4.8, 194, 0x2fa3a8], [4.8, 224, 0xe86e58]]) {
    const kiosk = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.4, 6.2), materials.whiteMarble);
    kiosk.position.set(px + ox, 4.75, oz);
    kiosk.castShadow = true;
    g.add(kiosk);

    const roofMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.72 });
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 2.2, 4), roofMat);
    roof.rotation.y = Math.PI * 0.25;
    roof.position.set(px + ox, 7.55, oz);
    roof.castShadow = true;
    g.add(roof);
  }

  // RUEDA DEL MAR Ferris Wheel
  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(px, 3.05, 268);
  g.add(wheelGroup);

  const hubY = 22.0, wheelR = 17.5;
  for (const side of [-1, 1]) {
    for (const splay of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.75, 24.5, 8), materials.whiteMarble);
      leg.position.set(side * 3.8, hubY * 0.5, splay * 4.5);
      leg.rotation.x = -splay * 0.36;
      leg.castShadow = true;
      wheelGroup.add(leg);
    }
  }

  const axle = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 8.6, 14), materials.bridgeVermilion);
  axle.rotation.z = Math.PI * 0.5;
  axle.position.y = hubY;
  wheelGroup.add(axle);

  const rotor = new THREE.Group();
  rotor.position.y = hubY;
  wheelGroup.add(rotor);
  animated.ferrisWheel = rotor;

  for (const rx of [-1.6, 1.6]) {
    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(wheelR, 0.34, 8, 40), materials.whiteMarble);
    outerRim.rotation.y = Math.PI * 0.5;
    outerRim.position.x = rx;
    outerRim.castShadow = true;
    rotor.add(outerRim);

    const innerRim = new THREE.Mesh(new THREE.TorusGeometry(wheelR * 0.62, 0.2, 6, 32), materials.bridgeVermilion);
    innerRim.rotation.y = Math.PI * 0.5;
    innerRim.position.x = rx;
    rotor.add(innerRim);
  }

  // Instanced radial spokes (1 draw call for all 32 spokes!)
  const spokeGeo = new THREE.CylinderGeometry(0.11, 0.11, wheelR, 5);
  const spokeInst = new THREE.InstancedMesh(spokeGeo, materials.whiteMarble, 32);
  let sIdx = 0;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    for (const rx of [-1.6, 1.6]) {
      dum.position.set(rx, Math.sin(a) * wheelR * 0.5, Math.cos(a) * wheelR * 0.5);
      dum.rotation.set(Math.PI * 0.5 - a, 0, 0);
      dum.scale.setScalar(1);
      dum.updateMatrix();
      spokeInst.setMatrixAt(sIdx++, dum.matrix);
    }
  }
  rotor.add(spokeInst);

  // Festive Illuminated Rim LEDs around Rueda del Mar (1 instanced draw call — sparkles at night!)
  const ferrisLightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 0.3,
    roughness: 0.2,
  });
  animated.ferrisLightMat = ferrisLightMat;
  const ledGeo = new THREE.SphereGeometry(0.32, 6, 6);
  const ledCount = 64;
  const ledInst = new THREE.InstancedMesh(ledGeo, ferrisLightMat, ledCount);
  const ledPalette = [0xffd86b, 0xff6b52, 0x38e2e8, 0xfff4d6];
  const ledCol = new THREE.Color();
  let lIdx = 0;
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    for (const rx of [-1.85, 1.85]) {
      dum.position.set(rx, Math.sin(a) * wheelR, Math.cos(a) * wheelR);
      dum.rotation.set(0, 0, 0);
      dum.scale.setScalar(1);
      dum.updateMatrix();
      ledInst.setMatrixAt(lIdx, dum.matrix);
      ledCol.setHex(ledPalette[i % ledPalette.length]);
      ledInst.setColorAt(lIdx, ledCol);
      lIdx++;
    }
  }
  rotor.add(ledInst);
  animated.ferrisLedInstances = ledInst;

  const gondolaCols = [0xe86e58, 0x2fa3a8, 0xf2b544, 0xf7f2e8];
  const gondolaMats = gondolaCols.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 }));

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const gPivot = new THREE.Group();
    gPivot.position.set(0, Math.sin(a) * wheelR, Math.cos(a) * wheelR);
    rotor.add(gPivot);
    animated.ferrisGondolas.push(gPivot);

    const pod = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.3, 2.0), gondolaMats[i % gondolaMats.length]);
    pod.position.y = -1.6;
    pod.castShadow = true;
    gPivot.add(pod);
  }

  return g;
}

/** 9. FARO SOLMARA — Striped Coastal Lighthouse on Punta Faro (82, 384) */
function buildFaroSolmara(materials, animated) {
  const g = new THREE.Group();
  const x = 82, z = 384;
  const baseY = getTerrainHeight(x, z);
  g.position.set(x, baseY, z);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 11.5, 5.5, 16), materials.quayStone);
  base.position.y = -1.4;
  base.receiveShadow = true;
  base.castShadow = true;
  g.add(base);

  const bands = 6, bandH = 4.2;
  for (let i = 0; i < bands; i++) {
    const r0 = 4.4 - i * 0.34;
    const r1 = 4.4 - (i + 1) * 0.34;
    const mat = i % 2 === 0 ? materials.whiteMarble : materials.bridgeVermilion;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, bandH, 20), mat);
    seg.position.y = 1.3 + i * bandH + bandH * 0.5;
    seg.castShadow = true;
    seg.receiveShadow = true;
    g.add(seg);
  }

  const topY = 1.3 + bands * bandH;
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 2.6, 1.1, 20), materials.darkIron);
  gallery.position.y = topY + 0.5;
  g.add(gallery);

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 3.6, 16), materials.warmGlow);
  lantern.position.y = topY + 2.8;
  g.add(lantern);

  const dome = new THREE.Mesh(new THREE.ConeGeometry(2.6, 3.2, 16), materials.copperPatina);
  dome.position.y = topY + 6.0;
  dome.castShadow = true;
  g.add(dome);

  // Soft Volumetric GLSL Golden Lighthouse Beam (fades smoothly to 0 along edges & distance!)
  const beamGroup = new THREE.Group();
  beamGroup.position.y = topY + 2.8;
  const beamMat = new THREE.ShaderMaterial({
    uniforms: {
      uStrength: { value: 0.26 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vec3 tn = normalMatrix * normal;
        vNormalV = dot(tn, tn) > 1e-6 ? normalize(tn) : vec3(0.0, 0.0, 1.0);
        vec3 vd = -mvPos.xyz;
        vViewDir = dot(vd, vd) > 1e-6 ? normalize(vd) : vec3(0.0, 0.0, 1.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uStrength;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        // Cone UV y = 1 at lantern tip, 0 at far open mouth -> fade cleanly to 0 at both ends!
        float along = smoothstep(0.0, 0.72, vUv.y) * smoothstep(1.0, 0.90, vUv.y);
        float edgeSoft = pow(max(abs(dot(vNormalV, vViewDir)), 1e-5), 1.9);
        float alpha = along * edgeSoft * uStrength;
        gl_FragColor = vec4(1.0, 0.90, 0.62, alpha);
      }
    `,
  });
  animated.lighthouseBeamMat = beamMat;
  for (const dir of [-1, 1]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(8.5, 58, 24, 1, true), beamMat);
    cone.rotation.z = dir * Math.PI * 0.5;
    cone.position.x = dir * 29;
    beamGroup.add(cone);
  }
  g.add(beamGroup);
  animated.lighthouseBeam = beamGroup;

  const cottage = new THREE.Mesh(new THREE.BoxGeometry(9.2, 4.4, 7.0), materials.whiteMarble);
  cottage.position.set(13.2, 2.2, 4.2);
  cottage.castShadow = true;
  cottage.receiveShadow = true;
  g.add(cottage);

  // Shuttered windows on keeper's cottage
  const cWin = new THREE.Mesh(new THREE.BoxGeometry(9.35, 1.4, 4.4), materials.shopfront);
  cWin.position.set(13.2, 2.6, 4.2);
  g.add(cWin);

  const cRoof = new THREE.Mesh(new THREE.ConeGeometry(6.8, 2.9, 4), materials.bridgeVermilion);
  cRoof.rotation.y = Math.PI * 0.25;
  cRoof.scale.set(1.24, 1, 0.94);
  cRoof.position.set(13.2, 5.85, 4.2);
  cRoof.castShadow = true;
  g.add(cRoof);

  return g;
}

/** 10. PORTO FERRO — 4 Towering Ship-to-Shore Gantry Cranes & Sleek Extruded Cargo Freighter */
function buildPortoFerroCranesAndShip(materials, animated) {
  const g = new THREE.Group();
  const quayY = 2.66;

  const craneZs = [-24, 42, 108, 174];
  const craneContColors = [0xc84434, 0x25688f, 0xd9962b, 0x2c7a62];
  craneZs.forEach((cz, cIdx) => {
    const cg = new THREE.Group();
    cg.position.set(424, quayY, cz);

    for (const sx of [-7.5, 7.5]) {
      for (const sz of [-5.2, 5.2]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(1.3, 28, 1.3), materials.craneOrange);
        leg.position.set(sx, 14, sz);
        leg.castShadow = true;
        cg.add(leg);
      }
      const bogie = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.8, 13.5), materials.darkIron);
      bogie.position.set(sx, 0.9, 0);
      cg.add(bogie);
    }

    const deckBeam = new THREE.Mesh(new THREE.BoxGeometry(18, 2.2, 12.2), materials.craneOrange);
    deckBeam.position.y = 26.5;
    deckBeam.castShadow = true;
    cg.add(deckBeam);

    const machHouse = new THREE.Mesh(new THREE.BoxGeometry(11, 5.2, 8.2), materials.whiteMarble);
    machHouse.position.set(-2, 30.2, 0);
    machHouse.castShadow = true;
    cg.add(machHouse);

    const apex = new THREE.Mesh(new THREE.BoxGeometry(2.2, 15, 10.5), materials.craneOrange);
    apex.position.set(4, 34, 0);
    apex.castShadow = true;
    cg.add(apex);

    // Warning aviation beacon atop crane apex
    const cBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 7, 7), materials.beaconRed);
    cBeacon.position.set(4, 42.0, 0);
    cg.add(cBeacon);

    const boom = new THREE.Mesh(new THREE.BoxGeometry(58, 1.9, 3.2), materials.craneOrange);
    boom.position.set(15, 27.6, 0);
    boom.castShadow = true;
    cg.add(boom);

    // Night port floodlight bars beneath crane boom illuminating container quay & ship!
    const flood = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 2.4), materials.warmGlow);
    flood.position.set(12, 26.4, 0);
    cg.add(flood);

    for (const sz of [-2.4, 2.4]) {
      const stay = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 40, 6), materials.darkIron);
      stay.position.set(22, 34.8, sz);
      stay.rotation.z = 1.24;
      cg.add(stay);
    }

    // Animated trolley carriage + hoisting cable + container spreader!
    const trolley = new THREE.Group();
    trolley.position.set(18, 26.4, 0);
    const carriage = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.1, 4.0), materials.darkIron);
    trolley.add(carriage);

    const cable = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.0, 0.14), materials.darkIron);
    cable.position.y = -6.0;
    cable.scale.y = 12.0;
    trolley.add(cable);

    const hoist = new THREE.Group();
    hoist.position.y = -12.0;
    const spreader = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.65, 11.4), materials.darkIron);
    hoist.add(spreader);

    const cargoMat = new THREE.MeshStandardMaterial({ color: craneContColors[cIdx % craneContColors.length], roughness: 0.56, metalness: 0.3 });
    const hangingBox = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.7, 11.2), cargoMat);
    hangingBox.position.y = -1.65;
    hangingBox.castShadow = true;
    hoist.add(hangingBox);
    trolley.add(hoist);
    cg.add(trolley);

    animated.cranes.push({
      trolley,
      cable,
      hoist,
      hangingBox,
      phase: cIdx * 1.65,
      speed: 0.14 + (cIdx % 2) * 0.035,
      overShip: cz > 10 && cz < 165,
    });

    g.add(cg);
  });

  // SLEEK MOORED CARGO FREIGHTER ("MV Solmara Star") with sculpted curved bow!
  const ship = new THREE.Group();
  ship.position.set(464, 0.0, 92);

  const hullDark = new THREE.MeshStandardMaterial({ color: 0x264459, roughness: 0.52, metalness: 0.28 });
  const hullRed = new THREE.MeshStandardMaterial({ color: 0xa6372b, roughness: 0.62, metalness: 0.16 });
  const deckGray = new THREE.MeshStandardMaterial({ color: 0x5c666e, roughness: 0.8 });

  // True curved ship planform extruded vertically (pointing smoothly South toward +Z!)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-11.5, -54);
  hullShape.lineTo(11.5, -54);
  hullShape.lineTo(12.2, 42);
  hullShape.quadraticCurveTo(11.5, 62, 0, 74);
  hullShape.quadraticCurveTo(-11.5, 62, -12.2, 42);
  hullShape.closePath();

  const lowerGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 3.4, bevelEnabled: false, curveSegments: 12 });
  lowerGeo.rotateX(Math.PI * 0.5);
  const lowerHull = new THREE.Mesh(lowerGeo, hullRed);
  lowerHull.position.y = 2.4;
  ship.add(lowerHull);

  const upperGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 6.4, bevelEnabled: false, curveSegments: 12 });
  upperGeo.rotateX(Math.PI * 0.5);
  const upperHull = new THREE.Mesh(upperGeo, hullDark);
  upperHull.position.y = 8.8;
  upperHull.castShadow = true;
  upperHull.receiveShadow = true;
  ship.add(upperHull);

  // Crisp white hull sheer line & raised forecastle bow deck
  const deckPlate = new THREE.Mesh(new THREE.BoxGeometry(22.5, 0.4, 92), deckGray);
  deckPlate.position.set(0, 8.95, -5);
  deckPlate.receiveShadow = true;
  ship.add(deckPlate);

  const bridge1 = new THREE.Mesh(new THREE.BoxGeometry(21, 14, 15.5), materials.whiteMarble);
  bridge1.position.set(0, 15.8, -38);
  bridge1.castShadow = true;
  ship.add(bridge1);

  const bridgeWings = new THREE.Mesh(new THREE.BoxGeometry(28, 3.2, 6.2), materials.whiteMarble);
  bridgeWings.position.set(0, 24.0, -36);
  bridgeWings.castShadow = true;
  ship.add(bridgeWings);

  const shipGlass = materials.glassCurtain.clone();
  shipGlass.vertexColors = false;
  animated.emissiveGlassMats.push(shipGlass);
  const bridgeGlass = new THREE.Mesh(new THREE.BoxGeometry(27.2, 1.5, 6.4), shipGlass);
  bridgeGlass.position.set(0, 24.2, -36);
  ship.add(bridgeGlass);

  const funnel = new THREE.Mesh(new THREE.BoxGeometry(4.2, 7.5, 5.8), materials.bridgeVermilion);
  funnel.position.set(0, 26.2, -43);
  funnel.castShadow = true;
  ship.add(funnel);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.45, 11, 6), materials.whiteMarble);
  mast.position.set(0, 30.8, -36);
  ship.add(mast);

  // Instanced deck shipping containers (1 draw call for all 75 deck containers!!)
  const cargoCols = DISTRICTS.porto.containerPalette;
  const contGeo = new THREE.BoxGeometry(3.3, 2.7, 12.2);
  const contMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.3 });
  const slots = [];
  for (let row = 0; row < 5; row++) {
    const cz = -18 + row * 14.2;
    for (let col = -2; col <= 2; col++) {
      const cx = col * 3.8;
      const tiers = 2 + ((row + Math.abs(col)) % 3 === 0 ? 2 : 1);
      for (let t = 0; t < tiers; t++) {
        slots.push([cx, 10.35 + t * 2.75, cz]);
      }
    }
  }
  const deckCargo = new THREE.InstancedMesh(contGeo, contMat, slots.length);
  deckCargo.castShadow = true;
  deckCargo.receiveShadow = true;
  const dum = new THREE.Object3D();
  const cTmp = new THREE.Color();
  slots.forEach((s, i) => {
    dum.position.set(s[0], s[1], s[2]);
    dum.rotation.set(0, 0, 0);
    dum.scale.setScalar(1);
    dum.updateMatrix();
    deckCargo.setMatrixAt(i, dum.matrix);
    cTmp.setHex(cargoCols[i % cargoCols.length]);
    deckCargo.setColorAt(i, cTmp);
  });
  ship.add(deckCargo);

  g.add(ship);
  return g;
}
