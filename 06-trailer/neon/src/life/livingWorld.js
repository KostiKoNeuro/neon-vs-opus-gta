/**
 * Solmara Living World Vignettes & Maritime / Aerial / Landmark Life.
 * Brings every corner of the city alive from sky to street in minimal draw calls:
 *   1. Solmara Express Twin-Deck Harbor Ferries (2 ferries cruising the bay with glowing cabins & wakes!)
 *   2. Active Harbor Sailboats & Speedboats gliding under Puente del Sol with animated water wakes
 *   3. Canale Verde Water Taxis / Skiffs cruising beneath the 4 arched stone bridges & northern basin
 *   4. Working Porto Ferro Gantry Cranes hoisting shipping containers off MV Solmara Star
 *   5. Shimmering Animated Fountain Jets in Plaza del Sol & Solvana Alta Piazza
 *   6. 28 Flapping Coastal Seagulls soaring over La Ribera cove, marina & Faro Solmara
 *   7. Solmara Coastal Tour Helicopter patrolling high over skyline & bay (with night searchlight!)
 *   8. Warm Catenary Bistro Festoon String Lights over Canale Verde & Muelle del Sol Pier at dusk/night!
 */

import * as THREE from 'three';
import { CANAL, createRNG, randRange, clamp } from '../city/config.js';
import { getTerrainHeight } from '../city/terrain.js';

const _dummy = new THREE.Object3D();
const _vPos = new THREE.Vector3();
const _vTan = new THREE.Vector3();
const _col = new THREE.Color();

function mergeNonIndexed(parts) {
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

function createWakeTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  // Soft V-shaped white foam wake trailing backward (-Y in UV -> -Z local)
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0.0, 'rgba(255,255,255,0.68)');
  g.addColorStop(0.35, 'rgba(240,250,255,0.34)');
  g.addColorStop(1.0, 'rgba(220,245,255,0.0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(56, 2);
  ctx.lineTo(72, 2);
  ctx.lineTo(122, 126);
  ctx.lineTo(86, 126);
  ctx.lineTo(64, 34);
  ctx.lineTo(42, 126);
  ctx.lineTo(6, 126);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class LivingWorldSystem {
  constructor(cityData, materials, landmarks) {
    this.cityData = cityData;
    this.materials = materials;
    this.landmarks = landmarks;
    this.group = new THREE.Group();
    this.group.name = 'LivingWorld';

    this.rng = createRNG(20260404);
    this.elapsed = 0;

    this.wakeMat = new THREE.MeshBasicMaterial({
      map: createWakeTexture(),
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    this.vessels = [];
    this.extraGlowLamps = [];

    this._buildHarborFerries();
    this._buildMovingBayBoats();
    this._buildCanalWaterTaxis();
    this._buildFountainJets();
    this._buildSeagulls();
    this._buildHelicopter();
    this._buildFestoonStringLights();
    this._buildEveningShopSigns();
  }

  /** 1. Two Sculpted Solmara Express Twin-Deck Harbor Ferries */
  _buildHarborFerries() {
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xf8f4ec, roughness: 0.35, metalness: 0.1 });
    const tealMat = new THREE.MeshStandardMaterial({ color: 0x228994, roughness: 0.38, metalness: 0.18 });
    const coralMat = new THREE.MeshStandardMaterial({ color: 0xd9563e, roughness: 0.48 });
    this.ferryWinMat = new THREE.MeshStandardMaterial({
      color: 0x3b6c7d,
      emissive: 0xffd78c,
      emissiveIntensity: 0.15,
      roughness: 0.16,
      metalness: 0.4,
    });

    // Smooth closed harbor loop (clear of marina fingers, piers, bridge piers at Z=196/310, and Punta Faro!)
    const route = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-140, 0.15, 255),
        new THREE.Vector3(-25, 0.15, 245),
        new THREE.Vector3(120, 0.15, 238),
        new THREE.Vector3(240, 0.15, 252), // Glides right underneath Puente del Sol center span!
        new THREE.Vector3(345, 0.15, 295),
        new THREE.Vector3(340, 0.15, 430),
        new THREE.Vector3(185, 0.15, 455),
        new THREE.Vector3(20, 0.15, 435),
        new THREE.Vector3(-85, 0.15, 345),
      ],
      true,
      'centripetal'
    );

    const hullShape = new THREE.Shape();
    hullShape.moveTo(-3.4, -9.2);
    hullShape.lineTo(3.4, -9.2);
    hullShape.lineTo(3.6, 5.2);
    hullShape.quadraticCurveTo(3.1, 9.5, 0, 11.4);
    hullShape.quadraticCurveTo(-3.1, 9.5, -3.6, 5.2);
    hullShape.closePath();
    const hullGeoRaw = new THREE.ExtrudeGeometry(hullShape, { depth: 2.1, bevelEnabled: false, curveSegments: 8 });
    hullGeoRaw.rotateX(Math.PI * 0.5);
    hullGeoRaw.translate(0, 2.0, 0);
    const deck1Geo = new THREE.BoxGeometry(6.4, 2.3, 13.8); deck1Geo.translate(0, 3.1, -1.2);
    const deck2Geo = new THREE.BoxGeometry(5.2, 2.0, 9.6); deck2Geo.translate(0, 5.2, -1.6);
    const mergedWhiteGeo = mergeNonIndexed([hullGeoRaw, deck1Geo, deck2Geo]);

    const win1Geo = new THREE.BoxGeometry(6.55, 1.05, 11.8); win1Geo.translate(0, 3.25, -0.8);
    const win2Geo = new THREE.BoxGeometry(5.35, 0.9, 8.2); win2Geo.translate(0, 5.3, -1.2);
    const mergedWinGeo = mergeNonIndexed([win1Geo, win2Geo]);

    const wakeGeo = new THREE.PlaneGeometry(11.5, 28);
    wakeGeo.rotateX(-Math.PI * 0.5);

    const stripeGeo = new THREE.BoxGeometry(7.35, 0.52, 16.5);
    const funnelGeo = new THREE.BoxGeometry(1.4, 2.1, 2.2);

    for (let f = 0; f < 2; f++) {
      const ferry = new THREE.Group();
      const body = new THREE.Mesh(mergedWhiteGeo, hullMat);
      body.castShadow = true;
      ferry.add(body);

      const stripe = new THREE.Mesh(stripeGeo, tealMat);
      stripe.position.set(0, 1.55, -0.5);
      ferry.add(stripe);

      const wins = new THREE.Mesh(mergedWinGeo, this.ferryWinMat);
      ferry.add(wins);

      const funnel = new THREE.Mesh(funnelGeo, coralMat);
      funnel.position.set(0, 6.8, -4.4);
      ferry.add(funnel);

      const wake = new THREE.Mesh(wakeGeo, this.wakeMat);
      wake.position.set(0, 0.08, -22.5);
      ferry.add(wake);

      this.group.add(ferry);
      this.vessels.push({
        mesh: ferry,
        curve: route,
        progress: f * 0.5,
        speed: 0.0082,
        bobAmp: 0.09,
        rollAmp: 0.025,
        phase: f * 2.4,
      });
    }
  }

  /** 2. Dynamic Bay Sailboats & Coastal Speedboats Gliding Through Harbor */
  _buildMovingBayBoats() {
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xfbf7ef, roughness: 0.32 });
    const sailMat = new THREE.MeshStandardMaterial({ color: 0xfdf9f0, roughness: 0.85, side: THREE.DoubleSide });
    const trimCols = [0x26798f, 0xd9563e, 0xe8a838, 0x2c6b58, 0x3b588c];

    const boatShape = new THREE.Shape();
    boatShape.moveTo(-1.25, -3.6);
    boatShape.lineTo(1.25, -3.6);
    boatShape.lineTo(1.35, 1.5);
    boatShape.quadraticCurveTo(1.15, 4.0, 0, 5.1);
    boatShape.quadraticCurveTo(-1.15, 4.0, -1.35, 1.5);
    boatShape.closePath();
    const hullGeo = new THREE.ExtrudeGeometry(boatShape, { depth: 1.05, bevelEnabled: false, curveSegments: 8 });
    hullGeo.rotateX(Math.PI * 0.5);

    const sailShape = new THREE.Shape();
    sailShape.moveTo(0, 0); sailShape.lineTo(0, 8.0); sailShape.lineTo(-3.9, 0.2); sailShape.closePath();
    const sailGeo = new THREE.ShapeGeometry(sailShape);

    const wakeGeo = new THREE.PlaneGeometry(5.5, 14);
    wakeGeo.rotateX(-Math.PI * 0.5);

    const routes = [
      // Outer cove sailboat loop west of pier
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-375, 0.14, 275), new THREE.Vector3(-310, 0.14, 345),
        new THREE.Vector3(-190, 0.14, 355), new THREE.Vector3(-135, 0.14, 295),
        new THREE.Vector3(-185, 0.14, 245), new THREE.Vector3(-330, 0.14, 235),
      ], true, 'centripetal'),
      // Mid-bay sparkling yacht circuit
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-45, 0.14, 270), new THREE.Vector3(65, 0.14, 295),
        new THREE.Vector3(175, 0.14, 285), new THREE.Vector3(170, 0.14, 225),
        new THREE.Vector3(60, 0.14, 235), new THREE.Vector3(-55, 0.14, 230),
      ], true, 'centripetal'),
      // Sleek speedboat zipping under Puente del Sol & around Punta Faro!
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(105, 0.14, 250), new THREE.Vector3(240, 0.14, 265),
        new THREE.Vector3(340, 0.14, 268), new THREE.Vector3(385, 0.14, 330),
        new THREE.Vector3(315, 0.14, 340), new THREE.Vector3(185, 0.14, 315),
      ], true, 'centripetal'),
    ];

    for (let i = 0; i < 6; i++) {
      const rIdx = i % routes.length;
      const isSpeedboat = rIdx === 2;
      const b = new THREE.Group();
      const hull = new THREE.Mesh(hullGeo, hullMat);
      hull.position.y = 1.0;
      hull.castShadow = true;
      b.add(hull);

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(2.0, 0.32, 3.4),
        new THREE.MeshStandardMaterial({ color: trimCols[i % trimCols.length], roughness: 0.4 })
      );
      trim.position.set(0, 1.35, -0.4);
      b.add(trim);

      if (!isSpeedboat) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 9.2, 6), hullMat);
        mast.position.set(0, 5.4, 0.35);
        const sail = new THREE.Mesh(sailGeo, sailMat);
        sail.rotation.y = Math.PI * 0.5;
        sail.position.set(0.1, 1.8, 0.3);
        sail.castShadow = true;
        b.add(mast, sail);
      } else {
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.72, 2.4), this.ferryWinMat);
        cabin.position.set(0, 1.48, 0.1);
        b.add(cabin);
      }

      const wake = new THREE.Mesh(wakeGeo, this.wakeMat);
      wake.position.set(0, 0.08, -10.0);
      b.add(wake);

      this.group.add(b);
      this.vessels.push({
        mesh: b,
        curve: routes[rIdx],
        progress: (i * 0.43) % 1,
        speed: isSpeedboat ? 0.022 : 0.0095 + (i % 2) * 0.002,
        bobAmp: 0.07,
        rollAmp: 0.045,
        phase: i * 1.7,
      });
    }
  }

  /** 3. Four Canale Verde Wooden Water Taxis / Gondolas Cruising the Grand Canal & Basin */
  _buildCanalWaterTaxis() {
    // Graceful loop down the east half of canal (x = -79), turning gently at harbor mouth,
    // gliding north up the west half (x = -89), circling the circular northern basin!
    const canalCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-79, 0.22, -195),
        new THREE.Vector3(-79, 0.22, -60),
        new THREE.Vector3(-79, 0.22, 65),
        new THREE.Vector3(-79, 0.22, 146),
        new THREE.Vector3(-84, 0.22, 168),
        new THREE.Vector3(-89, 0.22, 146),
        new THREE.Vector3(-89, 0.22, 65),
        new THREE.Vector3(-89, 0.22, -60),
        new THREE.Vector3(-89, 0.22, -195),
        new THREE.Vector3(-99, 0.22, -238),
        new THREE.Vector3(-84, 0.22, -260),
        new THREE.Vector3(-69, 0.22, -238),
      ],
      true,
      'centripetal'
    );

    const skiffShape = new THREE.Shape();
    skiffShape.moveTo(0, -3.5);
    skiffShape.quadraticCurveTo(1.2, -1.4, 1.1, 1.4);
    skiffShape.quadraticCurveTo(0.95, 2.8, 0, 3.6);
    skiffShape.quadraticCurveTo(-0.95, 2.8, -1.1, 1.4);
    skiffShape.quadraticCurveTo(-1.2, -1.4, 0, -3.5);
    const skiffGeo = new THREE.ExtrudeGeometry(skiffShape, { depth: 0.72, bevelEnabled: false, curveSegments: 8 });
    skiffGeo.rotateX(Math.PI * 0.5);

    const canopyCols = [0xd9563e, 0x26828a, 0xe0a136, 0x35785c];
    const wakeGeo = new THREE.PlaneGeometry(3.0, 8.0);
    wakeGeo.rotateX(-Math.PI * 0.5);

    for (let i = 0; i < 4; i++) {
      const boat = new THREE.Group();
      const hull = new THREE.Mesh(skiffGeo, this.materials.woodPier);
      hull.position.y = 0.65;
      hull.castShadow = true;
      boat.add(hull);

      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(1.85, 0.14, 3.1),
        new THREE.MeshStandardMaterial({ color: canopyCols[i % canopyCols.length], roughness: 0.8 })
      );
      canopy.position.set(0, 1.85, -0.2);
      canopy.castShadow = true;
      boat.add(canopy);

      // Warm glowing bow lantern on every canal boat (shimmers across canal water at night!)
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), this.materials.warmGlow);
      lantern.position.set(0, 1.15, 2.95);
      boat.add(lantern);

      const wake = new THREE.Mesh(wakeGeo, this.wakeMat);
      wake.position.set(0, 0.04, -6.2);
      boat.add(wake);

      this.group.add(boat);
      this.vessels.push({
        mesh: boat,
        curve: canalCurve,
        progress: i * 0.25,
        speed: 0.0068,
        bobAmp: 0.04,
        rollAmp: 0.02,
        phase: i * 1.5,
      });
    }
  }

  /** 4. Animated Water Spray Plumes in Plaza del Sol & Solvana Alta Fountains (1 draw call!) */
  _buildFountainJets() {
    this.fountainParticles = [];
    const fountains = [
      // Plaza del Sol grand sunburst fountain (115, 20)
      { x: 115, y: getTerrainHeight(115, 20) + 1.55, z: 20, ringR: 5.4, jets: 12, countPerJet: 7, hMax: 4.8, spread: 2.2 },
      // Solvana Alta tiered piazza fountain (-235, -130)
      { x: -235, y: getTerrainHeight(-235, -130) + 1.15, z: -130, ringR: 2.4, jets: 6, countPerJet: 6, hMax: 3.1, spread: 1.5 },
    ];

    for (const f of fountains) {
      for (let j = 0; j < f.jets; j++) {
        const ang = (j / f.jets) * Math.PI * 2;
        for (let k = 0; k < f.countPerJet; k++) {
          this.fountainParticles.push({
            cx: f.x,
            cy: f.y,
            cz: f.z,
            ang,
            ringR: f.ringR,
            hMax: f.hMax,
            spread: f.spread,
            phase: k / f.countPerJet + (j % 3) * 0.11,
            speed: 0.72 + (j % 2) * 0.12,
          });
        }
      }
    }

    const dropGeo = new THREE.SphereGeometry(0.042, 5, 4);
    this.fountainMat = new THREE.MeshStandardMaterial({
      color: 0xe2faff,
      emissive: 0x76d6ec,
      emissiveIntensity: 0.18,
      transparent: true,
      opacity: 0.28,
      roughness: 0.08,
      depthWrite: false,
    });
    this.fountainInst = new THREE.InstancedMesh(dropGeo, this.fountainMat, this.fountainParticles.length);
    this.fountainInst.frustumCulled = false;
    this.group.add(this.fountainInst);
  }

  /** 5. 28 Flapping Coastal Seagulls Soaring Above Bay, Pier, Canal & Lighthouse (3 draw calls!) */
  _buildSeagulls() {
    const rng = this.rng;
    this.birds = [];
    const flockCenters = [
      { x: -245, z: 225, y: 26, rMin: 35, rMax: 95 },  // La Ribera cove & Ferris wheel
      { x: -84,  z: 40,  y: 28, rMin: 24, rMax: 68 },  // Canale Verde bridges
      { x: 35,   z: 215, y: 30, rMin: 40, rMax: 110 }, // Aurelia Marina & bay
      { x: 110,  z: 365, y: 34, rMin: 30, rMax: 85 },  // Faro Solmara lighthouse
    ];

    for (let i = 0; i < 28; i++) {
      const fc = flockCenters[i % flockCenters.length];
      this.birds.push({
        cx: fc.x + randRange(rng, -20, 20),
        cz: fc.z + randRange(rng, -20, 20),
        baseY: fc.y + randRange(rng, -6, 18),
        radius: randRange(rng, fc.rMin, fc.rMax),
        angle: randRange(rng, 0, Math.PI * 2),
        angSpeed: (rng() < 0.5 ? 1 : -1) * randRange(rng, 0.14, 0.28),
        flapRate: randRange(rng, 5.2, 7.6),
        flapPhase: randRange(rng, 0, Math.PI * 2),
        scale: randRange(rng, 0.85, 1.25),
      });
    }

    const gullMat = new THREE.MeshStandardMaterial({ color: 0xfcfbf7, roughness: 0.7 });
    const bodyGeo = new THREE.ConeGeometry(0.16, 0.95, 5);
    bodyGeo.rotateX(Math.PI * 0.5);
    const wingGeo = new THREE.BoxGeometry(0.95, 0.04, 0.34);
    wingGeo.translate(0.47, 0, 0); // Pivoted at bird shoulder!

    this.gullBodyInst = new THREE.InstancedMesh(bodyGeo, gullMat, this.birds.length);
    this.gullWingLInst = new THREE.InstancedMesh(wingGeo, gullMat, this.birds.length);
    this.gullWingRInst = new THREE.InstancedMesh(wingGeo, gullMat, this.birds.length);
    this.gullBodyInst.frustumCulled = false;
    this.gullWingLInst.frustumCulled = false;
    this.gullWingRInst.frustumCulled = false;
    this.group.add(this.gullBodyInst, this.gullWingLInst, this.gullWingRInst);
  }

  /** 6. Solmara Coastal Patrol / Sightseeing Helicopter Orbiting Skyline & Harbor */
  _buildHelicopter() {
    const heli = new THREE.Group();
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfaf6ee, roughness: 0.32, metalness: 0.2 });
    const tealMat = new THREE.MeshStandardMaterial({ color: 0x268e96, roughness: 0.35, metalness: 0.25 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x223c4c, roughness: 0.12, metalness: 0.65 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.7, 4.6), whiteMat);
    heli.add(body);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.45, 4.4), tealMat);
    stripe.position.y = -0.2;
    heli.add(stripe);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(1.05, 10, 8), glassMat);
    nose.scale.set(0.96, 0.78, 1.15);
    nose.position.set(0, 0.05, 2.1);
    heli.add(nose);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 5.2), whiteMat);
    tail.position.set(0, 0.3, -4.4);
    heli.add(tail);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.45, 0.85), tealMat);
    fin.position.set(0, 0.85, -6.7);
    heli.add(fin);

    // Landing skids
    for (const sx of [-0.95, 0.95]) {
      const skid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 3.8), this.materials.darkIron);
      skid.position.set(sx, -1.25, 0.2);
      heli.add(skid);
    }

    // Main Rotor + Tail Rotor
    const mainRotor = new THREE.Group();
    mainRotor.position.set(0, 1.25, 0.2);
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.06, 0.32), this.materials.darkIron);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 9.4), this.materials.darkIron);
    mainRotor.add(blade1, blade2);
    heli.add(mainRotor);

    const tailRotor = new THREE.Group();
    tailRotor.position.set(0.28, 0.9, -6.8);
    const tb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.65, 0.18), this.materials.darkIron);
    tailRotor.add(tb);
    heli.add(tailRotor);

    // Blinking red anti-collision strobe + subtle night downward spotlight cone
    const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 6), this.materials.beaconRed);
    strobe.position.set(0, 1.65, -6.7);
    heli.add(strobe);

    // Soft volumetric GLSL night downward searchlight (fades smoothly to 0 at edges & ground!)
    const spotGeo = new THREE.ConeGeometry(7.2, 48, 18, 1, true);
    spotGeo.translate(0, -24, 0);
    this.heliSpotMat = new THREE.ShaderMaterial({
      uniforms: { uStrength: { value: 0.0 } },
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
          float along = smoothstep(0.0, 0.72, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
          float edgeSoft = pow(max(abs(dot(vNormalV, vViewDir)), 1e-5), 2.2);
          gl_FragColor = vec4(1.0, 0.93, 0.74, along * edgeSoft * uStrength);
        }
      `,
    });
    const spot = new THREE.Mesh(spotGeo, this.heliSpotMat);
    spot.position.set(0, -0.9, 2.2);
    spot.rotation.x = -0.35;
    heli.add(spot);

    this.heliCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-40, 108, 250),
        new THREE.Vector3(240, 104, 175),
        new THREE.Vector3(360, 112, -130),
        new THREE.Vector3(165, 138, -220),
        new THREE.Vector3(-120, 106, -155),
        new THREE.Vector3(-280, 96, 125),
      ],
      true,
      'centripetal'
    );

    this.heli = {
      group: heli,
      mainRotor,
      tailRotor,
      strobe,
      spot,
      progress: 0.15,
      overrideActive: false,
      overridePos: new THREE.Vector3(0, 80, 0),
      overrideYaw: 0,
      overridePitch: 0.08,
      overrideSpotStrength: 0,
    };
    this.group.add(heli);
  }

  /** 7. Warm Festive Catenary String Lights With Real Wires & Poles Along Canale Verde & Pier (3 draw calls!) */
  _buildFestoonStringLights() {
    const bulbs = [];
    const wireVerts = [];
    const postCoords = [];

    const addGarlandSpan = (x0, y0, z0, x1, y1, z1, sag = 0.65, bulbCount = 6) => {
      const segs = 8;
      for (let i = 0; i < segs; i++) {
        const u0 = i / segs, u1 = (i + 1) / segs;
        wireVerts.push(
          x0 + (x1 - x0) * u0, y0 + (y1 - y0) * u0 - Math.sin(u0 * Math.PI) * sag, z0 + (z1 - z0) * u0,
          x0 + (x1 - x0) * u1, y0 + (y1 - y0) * u1 - Math.sin(u1 * Math.PI) * sag, z0 + (z1 - z0) * u1
        );
      }
      for (let k = 1; k < bulbCount; k++) {
        const u = k / bulbCount;
        bulbs.push({
          x: x0 + (x1 - x0) * u,
          y: y0 + (y1 - y0) * u - Math.sin(u * Math.PI) * sag - 0.08,
          z: z0 + (z1 - z0) * u,
        });
      }
    };

    // Festoon garlands strung neatly on slender café poles along Canale Verde quays!
    for (const qx of [-106.5, -61.5]) {
      const side = qx < -84 ? 1 : -1;
      const xIn = qx + side * 3.8;
      const xOut = qx - side * 2.6;
      for (let z = -142; z <= 88; z += 18) {
        if (Math.abs(z - 20) < 18 || Math.abs(z + 80) < 18) continue;
        const zNext = z + 18;
        if (Math.abs(zNext - 20) < 18 || Math.abs(zNext + 80) < 18) continue;
        postCoords.push([xOut, 2.66, z], [xIn, 2.66, z]);
        // Cross-span overhead & zig-zag forward span
        addGarlandSpan(xOut, 6.2, z, xIn, 6.2, z, 0.55, 6);
        addGarlandSpan(xOut, 6.2, z, xIn, 6.2, zNext, 0.85, 7);
        this.extraGlowLamps.push({ x: qx, y: 5.5, z: (z + zNext) * 0.5, globeOffset: 0, haloScale: 0.72 });
      }
    }

    // Muelle del Sol boardwalk pier festoon garlands strung cleanly between pier lamp posts!
    for (let z = 156; z <= 244; z += 22) {
      addGarlandSpan(-255 - 6.7, 6.45, z, -255 + 6.7, 6.45, z, 0.95, 7);
      addGarlandSpan(-255 - 6.7, 6.45, z, -255 + 6.7, 6.45, z + 22, 1.15, 8);
      this.extraGlowLamps.push({ x: -255, y: 5.5, z: z + 11, globeOffset: 0, haloScale: 0.82 });
    }

    // Puente del Sol suspension bridge cable & pylon glow halos (adds iconic night sparkle across the bay!)
    for (const side of [-1, 1]) {
      const cx = 240 + side * 11.5;
      for (const tz of [196, 310]) {
        this.extraGlowLamps.push({ x: cx, y: 39.2, z: tz, globeOffset: 0, haloScale: 2.2 });
        this.extraGlowLamps.push({ x: cx, y: 57.2, z: tz, globeOffset: 0, haloScale: 2.2 });
      }
      for (let z = 162; z <= 346; z += 22) {
        const u = z <= 196 ? (z - 148) / 48 : z >= 310 ? (358 - z) / 48 : ((z - 196) / 114) * 2 - 1;
        const cy = (z <= 196 || z >= 310) ? 6.5 + 59.5 * Math.pow(Math.max(0, u), 1.45) : 23.5 + 42.5 * (u * u);
        this.extraGlowLamps.push({ x: cx, y: cy + 0.65, z, globeOffset: 0, haloScale: 1.15 });
      }
    }

    // 1. Dark wrought-iron catenary string wires (1 LineSegments draw call!)
    const wireGeo = new THREE.BufferGeometry();
    wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wireVerts, 3));
    const wireMat = new THREE.LineBasicMaterial({ color: 0x26292e });
    this.group.add(new THREE.LineSegments(wireGeo, wireMat));

    // 2. Slim black iron café string-light support posts (1 InstancedMesh draw call!)
    if (postCoords.length > 0) {
      const pGeo = new THREE.CylinderGeometry(0.045, 0.06, 3.6, 5);
      pGeo.translate(0, 1.8, 0);
      const pInst = new THREE.InstancedMesh(pGeo, this.materials.darkIron, postCoords.length);
      postCoords.forEach((pt, i) => {
        _dummy.position.set(pt[0], pt[1], pt[2]);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        pInst.setMatrixAt(i, _dummy.matrix);
      });
      this.group.add(pInst);
    }

    // 3. Petite warm amber festoon bulbs hanging right beneath the wires (1 InstancedMesh draw call!)
    const bulbGeo = new THREE.SphereGeometry(0.055, 6, 5);
    this.festoonMat = new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xffc666,
      emissiveIntensity: 0.2,
      roughness: 0.25,
    });
    const inst = new THREE.InstancedMesh(bulbGeo, this.festoonMat, bulbs.length);
    bulbs.forEach((b, i) => {
      _dummy.position.set(b.x, b.y, b.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      inst.setMatrixAt(i, _dummy.matrix);
    });
    this.group.add(inst);
  }

  /** 8. Tasteful Illuminated Mediterranean Boutique, Café & Hotel Marquee Strips (1 draw call!) */
  _buildEveningShopSigns() {
    const signs = [];
    const palette = [0xffcf7a, 0x5be3e8, 0xff8a65, 0xffe8b5, 0x7be0b8];
    const blds = this.cityData.buildings;
    for (let i = 0; i < blds.length; i++) {
      const b = blds[i];
      if (b.district !== 'aurelia' && b.district !== 'ribera' && b.district !== 'canale') continue;
      if (i % 2 !== 0) continue;
      const signW = Math.min(b.width * 0.42, 6.2);
      const col = palette[i % palette.length];
      // Mount crisp glowing fascia sign cleanly on southern (street-facing) facade above shopfront!
      signs.push({
        x: b.x,
        y: b.y + 4.35,
        z: b.z + b.depth * 0.5 + 0.14,
        w: signW,
        col,
      });
    }
    if (signs.length === 0) return;

    const signGeo = new THREE.BoxGeometry(1.0, 0.40, 0.12);
    this.shopSignMat = new THREE.MeshBasicMaterial({ color: 0x555555 });
    const inst = new THREE.InstancedMesh(signGeo, this.shopSignMat, signs.length);
    signs.forEach((s, i) => {
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(s.w, 1, 1);
      _dummy.updateMatrix();
      inst.setMatrixAt(i, _dummy.matrix);
      _col.setHex(s.col);
      inst.setColorAt(i, _col);
    });
    inst.instanceColor.needsUpdate = true;
    this.group.add(inst);
  }

  update(dt, dayState) {
    const step = Math.min(dt, 0.05);
    this.elapsed += step;
    const t = this.elapsed;
    const night = dayState?.cityLightFactor || 0;

    // 1. Update Ferries, Sailboats, Speedboats & Canale Verde Water Taxis
    if (this.ferryWinMat) {
      this.ferryWinMat.emissiveIntensity = 0.08 + night * 1.85;
    }
    for (let i = 0; i < this.vessels.length; i++) {
      const v = this.vessels[i];
      v.progress = (v.progress + v.speed * step) % 1;
      v.curve.getPointAt(v.progress, _vPos);
      v.curve.getTangentAt(v.progress, _vTan);
      v.mesh.position.set(
        _vPos.x,
        _vPos.y + Math.sin(t * 1.45 + v.phase) * v.bobAmp,
        _vPos.z
      );
      v.mesh.rotation.y = Math.atan2(_vTan.x, _vTan.z);
      v.mesh.rotation.z = Math.sin(t * 1.15 + v.phase) * v.rollAmp;
    }

    // 2. Animate Porto Ferro Gantry Cranes (gliding trolley + hoisting shipping containers!)
    const cranes = this.landmarks?.animated?.cranes;
    if (cranes) {
      for (let i = 0; i < cranes.length; i++) {
        const c = cranes[i];
        const cyc = (t * c.speed + c.phase) % (Math.PI * 2);
        // Smooth crane transfer cycle: slide boom out over ship -> lower -> hoist -> slide back over quay!
        const slide = Math.sin(cyc); // -1 (quay) .. +1 (over freighter)
        const tx = c.overShip ? 12 + slide * 18 : 8 + slide * 12;
        // Drop hoist down near ends of travel, lift high while traversing
        const endProximity = Math.pow(Math.abs(slide), 3.0);
        const dropLen = 5.2 + endProximity * 10.5;
        c.trolley.position.x = tx;
        c.hoist.position.y = -dropLen;
        c.cable.scale.y = dropLen;
        c.cable.position.y = -dropLen * 0.5;
      }
    }

    // 3. Animate Plaza del Sol & Solvana Piazza Fountain Spray Jets
    if (this.fountainInst) {
      this.fountainMat.emissiveIntensity = 0.12 + night * 0.95;
      for (let i = 0; i < this.fountainParticles.length; i++) {
        const fp = this.fountainParticles[i];
        const u = (t * fp.speed + fp.phase) % 1.0;
        // Parabolic upward arc spurting inward/outward from ring into central basin!
        const radial = fp.ringR * (1 - u * 0.52) + Math.sin(u * Math.PI) * fp.spread * 0.25;
        const py = fp.cy + Math.sin(u * Math.PI) * fp.hMax;
        const px = fp.cx + Math.cos(fp.ang) * radial;
        const pz = fp.cz + Math.sin(fp.ang) * radial;
        const sc = 0.50 + Math.sin(u * Math.PI) * 0.55;
        _dummy.position.set(px, py, pz);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(sc * 0.72, sc * 2.15, sc * 0.72);
        _dummy.updateMatrix();
        this.fountainInst.setMatrixAt(i, _dummy.matrix);
      }
      this.fountainInst.instanceMatrix.needsUpdate = true;
    }

    // 4. Animate Flapping Coastal Seagulls (fewer/higher at deep night)
    const gullScaleMult = clamp(1.0 - night * 0.55, 0.35, 1.0);
    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i];
      b.angle += b.angSpeed * step;
      const x = b.cx + Math.cos(b.angle) * b.radius;
      const z = b.cz + Math.sin(b.angle) * b.radius;
      const y = b.baseY + Math.sin(b.angle * 2.0 + b.flapPhase) * 3.8;
      // Tangent along circle
      const tx = -Math.sin(b.angle) * Math.sign(b.angSpeed);
      const tz = Math.cos(b.angle) * Math.sign(b.angSpeed);
      const yaw = Math.atan2(tx, tz);
      const bank = Math.sign(b.angSpeed) * 0.24;

      // Alternate active flapping bursts and graceful coastal glides!
      const glideWave = Math.sin(t * 0.65 + b.flapPhase);
      const flap = glideWave > -0.25 ? Math.sin(t * b.flapRate + b.flapPhase) * 0.62 : 0.14;
      const sc = b.scale * gullScaleMult;

      _dummy.position.set(x, y, z);
      _dummy.rotation.set(0, yaw, bank, 'YXZ');
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      this.gullBodyInst.setMatrixAt(i, _dummy.matrix);

      // Right wing (+X)
      _dummy.rotation.set(0, yaw, bank + flap, 'YXZ');
      _dummy.updateMatrix();
      this.gullWingRInst.setMatrixAt(i, _dummy.matrix);

      // Left wing (-X mirrored via scale.x = -sc)
      _dummy.rotation.set(0, yaw, bank - flap, 'YXZ');
      _dummy.scale.set(-sc, sc, sc);
      _dummy.updateMatrix();
      this.gullWingLInst.setMatrixAt(i, _dummy.matrix);
    }
    this.gullBodyInst.instanceMatrix.needsUpdate = true;
    this.gullWingLInst.instanceMatrix.needsUpdate = true;
    this.gullWingRInst.instanceMatrix.needsUpdate = true;

    // 5. Animate Solmara Coastal Helicopter (supports Stage 3 Police Pursuit Takeover!)
    if (this.heli) {
      if (this.heli.overrideActive) {
        this.heli.group.position.lerp(this.heli.overridePos, Math.min(1, step * 3.8));
        let dyaw = this.heli.overrideYaw - this.heli.group.rotation.y;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        this.heli.group.rotation.y += dyaw * Math.min(1, step * 4.2);
        this.heli.group.rotation.x += (this.heli.overridePitch - this.heli.group.rotation.x) * Math.min(1, step * 5);
        this.heliSpotMat.uniforms.uStrength.value = Math.max(night * 0.28, this.heli.overrideSpotStrength);
      } else {
        this.heli.progress = (this.heli.progress + 0.0085 * step) % 1;
        this.heliCurve.getPointAt(this.heli.progress, _vPos);
        this.heliCurve.getTangentAt(this.heli.progress, _vTan);
        this.heli.group.position.lerp(_vPos, Math.min(1, step * 2.5));
        this.heli.group.rotation.y = Math.atan2(_vTan.x, _vTan.z);
        this.heli.group.rotation.x = 0.08;
        this.heliSpotMat.uniforms.uStrength.value = night * 0.28;
      }
      this.heli.mainRotor.rotation.y += step * 28;
      this.heli.tailRotor.rotation.x += step * 36;
      this.heli.strobe.visible = Math.sin(t * 7.5) > 0.25;
    }

    // 6. Festive String Lights & Evening Boutique Marquee Signs
    if (this.festoonMat) {
      this.festoonMat.emissiveIntensity = 0.12 + night * 2.6;
    }
    if (this.shopSignMat) {
      const b = 0.26 + night * 0.88;
      this.shopSignMat.color.setRGB(b, b, b);
    }
  }
}
