/**
 * Solmara — Main Entry Point & Render Loop.
 * Bootstraps Three.js WebGL2 renderer, builds the complete procedural city,
 * runs subtle ambient world motion, and exposes `window.__SOLMARA__` for
 * automated verification and Stage 2–4 extensions.
 */

import * as THREE from 'three';
import { generateCityData } from './city/cityData.js';
import { createMaterialLibrary } from './textures/proceduralTextures.js';
import { buildTerrainAndQuays } from './city/waterAndTerrain.js';
import { buildRoadsAndBridges } from './city/roadBuilder.js';
import { buildDistrictArchitecture } from './city/architecture.js';
import { buildLandmarks } from './city/landmarks.js';
import { getSunDirection, createSkyDome, bakeSkyEnvironment, createCoastalWater, setupLighting } from './city/environment.js';
import { buildFloraAndProps } from './city/props.js';
import { CameraController } from './camera/cameraController.js';
import { createHUD } from './ui/hud.js';
import { AmbientAudio } from './audio/ambientAudio.js';

function initSolmara() {
  const t0 = performance.now();

  // 1. Renderer Configuration (ACES Filmic + Soft Shadows + Adaptive Pixel Ratio)
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);

  // 2. Scene & Perspective Camera
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.6, 3600);

  // 3. Golden-Hour Sky, PMREM Environment Map & Sun Shadow Rig
  const sunDir = getSunDirection();
  const sky = createSkyDome(sunDir);
  scene.add(sky.mesh);
  scene.environment = bakeSkyEnvironment(renderer, sunDir);
  const lighting = setupLighting(scene, sunDir);

  // 4. Generate Deterministic City Data & Shared Procedural PBR Materials
  const cityData = generateCityData();
  const materials = createMaterialLibrary(renderer);

  // 5. Construct All City Geometry Modules
  const water = createCoastalWater(sunDir);
  scene.add(water.mesh);

  const terrainGroup = buildTerrainAndQuays(cityData, materials);
  scene.add(terrainGroup);

  const roadGroup = buildRoadsAndBridges(cityData, materials);
  scene.add(roadGroup);

  const archGroup = buildDistrictArchitecture(cityData, materials);
  scene.add(archGroup);

  const landmarks = buildLandmarks(materials);
  scene.add(landmarks.group);

  const props = buildFloraAndProps(cityData, materials);
  scene.add(props.group);

  // 6. Camera Controller, Minimal HUD & Procedural Coastal Audio
  const cameraController = new CameraController(camera, renderer.domElement, cityData);
  const ambientAudio = new AmbientAudio();
  const hud = createHUD(cityData, cameraController, ambientAudio);

  // Remove loading overlay smoothly once first frame is ready
  const loaderEl = document.getElementById('loading-overlay');
  if (loaderEl) {
    loaderEl.classList.add('fade-out');
    setTimeout(() => loaderEl.remove(), 450);
  }

  // 7. Resize Handling
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // 8. Frame Loop & Live Telemetry
  const clock = new THREE.Clock();
  let elapsed = 0;
  let fpsSamples = [];
  let currentFps = 60;

  function renderFrame(dt) {
    elapsed += dt;

    cameraController.update(dt);
    lighting.updateShadowFocus(cameraController.target);
    hud.update(camera.position, cameraController.target, cameraController.mode);

    // Subtle living ambient motion (water swells, drifting clouds, Ferris wheel, lighthouse, bobbing boats)
    sky.uniforms.uTime.value = elapsed;
    water.uniforms.uTime.value = elapsed;

    if (landmarks.animated.ferrisWheel) {
      const ang = elapsed * 0.11;
      landmarks.animated.ferrisWheel.rotation.x = ang;
      for (const g of landmarks.animated.ferrisGondolas) {
        g.rotation.x = -ang; // Keep passenger gondolas upright!
      }
    }
    if (landmarks.animated.lighthouseBeam) {
      landmarks.animated.lighthouseBeam.rotation.y = elapsed * 0.42;
    }
    for (let i = 0; i < props.animated.boats.length; i++) {
      const b = props.animated.boats[i];
      const ph = b.userData.phase || 0;
      b.position.y = 0.14 + Math.sin(elapsed * 1.3 + ph) * 0.08;
      b.rotation.z = Math.sin(elapsed * 1.1 + ph) * 0.028;
    }

    renderer.render(scene, camera);
  }

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    if (dt > 0.0001) {
      fpsSamples.push(1 / dt);
      if (fpsSamples.length > 45) fpsSamples.shift();
      currentFps = fpsSamples.reduce((a, b) => a + b, 0) / fpsSamples.length;
    }
    renderFrame(dt);
  }

  // Render frame 0 synchronously so startup is crisp and immediately visible
  renderFrame(0.016);
  const buildMs = Math.round(performance.now() - t0);

  // Expose structured runtime API for inspection, testing & future Stages 2–4
  window.__SOLMARA__ = {
    scene,
    camera,
    renderer,
    cityData,
    cameraController,
    hud,
    buildMs,
    getStats() {
      return {
        fps: Math.round(currentFps),
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        buildings: cityData.buildings.length,
        roadNodes: cityData.roadGraph.nodes.length,
        roadEdges: cityData.roadGraph.edges.length,
        buildMs,
      };
    },
    setView(pos, target, mode = 'orbit') {
      cameraController.setPose(pos, target, mode);
      lighting.updateShadowFocus(cameraController.target);
      hud.update(camera.position, cameraController.target, cameraController.mode);
      renderer.render(scene, camera);
    },
  };

  animate();
}

initSolmara();
