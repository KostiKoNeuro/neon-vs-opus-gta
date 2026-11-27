/**
 * Solmara — Main Entry Point & Render Loop (Stage 2: Life).
 * Bootstraps Three.js WebGL2 renderer, builds the complete procedural city,
 * orchestrates the 24-hour day-night cycle, coordinated traffic lights, multi-class
 * autonomous vehicles, articulated walking pedestrians, harbor ferries, working port
 * cranes, fountains, seagulls & coastal helicopter, and exposes `window.__SOLMARA__`
 * for verification and Stage 3–4 gameplay takeover.
 */

import * as THREE from 'three';
import { generateCityData } from './city/cityData.js';
import { createMaterialLibrary } from './textures/proceduralTextures.js';
import { buildTerrainAndQuays } from './city/waterAndTerrain.js';
import { buildRoadsAndBridges } from './city/roadBuilder.js';
import { buildDistrictArchitecture } from './city/architecture.js';
import { buildLandmarks } from './city/landmarks.js';
import {
  getSunDirection,
  createSkyDome,
  bakeTimeOfDayEnvironments,
  createCoastalWater,
  setupLighting,
} from './city/environment.js';
import { buildFloraAndProps } from './city/props.js';
import { CameraController } from './camera/cameraController.js';
import { createHUD } from './ui/hud.js';
import { AmbientAudio } from './audio/ambientAudio.js';

// Stage 2 Living City Systems
import { DayNightCycle } from './life/dayNightCycle.js';
import { TrafficSignalSystem } from './life/trafficSignals.js';
import { VehicleSystem } from './life/vehicleSystem.js';
import { PedestrianSystem } from './life/pedestrianSystem.js';
import { LivingWorldSystem } from './life/livingWorld.js';

// Stage 3 Open-World Crime Action Game
import { GameManager } from './game/gameManager.js';

function initSolmara() {
  const t0 = performance.now();

  // 1. Renderer Configuration (ACES Filmic + Soft Shadows + Integrated-GPU Friendly DPR Cap)
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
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

  // 3. Dynamic 24-Hour Sky Dome, Pre-Baked Day/Sunset/Night PMREM Environments & Shadow Rig
  const sunDir = getSunDirection();
  const sky = createSkyDome(sunDir);
  scene.add(sky.mesh);
  const envMaps = bakeTimeOfDayEnvironments(renderer);
  scene.environment = envMaps.day;
  const lighting = setupLighting(scene, sunDir);

  // 4. Generate Deterministic City Data & Shared Procedural PBR Materials
  const cityData = generateCityData();
  const materials = createMaterialLibrary(renderer);

  // 5. Construct All Stage 1 City Geometry Modules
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

  // 6. Stage 2 Living City Systems
  const trafficSignals = new TrafficSignalSystem(cityData, materials);
  scene.add(trafficSignals.group);

  const livingWorld = new LivingWorldSystem(cityData, materials, landmarks);
  scene.add(livingWorld.group);

  const dayNight = new DayNightCycle({
    scene,
    renderer,
    sky,
    water,
    lighting,
    materials,
    envMaps,
    landmarks,
    lampAnchors: props.lampAnchors,
    extraGlowLamps: livingWorld.extraGlowLamps,
  });

  const vehicles = new VehicleSystem(cityData, materials, trafficSignals, props);
  scene.add(vehicles.group);

  const pedestrians = new PedestrianSystem(cityData, materials, trafficSignals, props);
  scene.add(pedestrians.group);

  // 7. Camera Controller, Stage 2 Watch HUD, Coastal Audio & Stage 3 Game Manager
  const cameraController = new CameraController(camera, renderer.domElement, cityData);
  const ambientAudio = new AmbientAudio();
  const hud = createHUD(cityData, cameraController, ambientAudio);
  const game = new GameManager({
    scene,
    camera,
    renderer,
    cityData,
    lighting,
    dayNight,
    vehicles,
    pedestrians,
    livingWorld,
    cameraController,
    stage2Hud: hud,
    ambientAudio,
  });

  // Remove loading overlay smoothly once first frame is ready
  const loaderEl = document.getElementById('loading-overlay');
  if (loaderEl) {
    loaderEl.classList.add('fade-out');
    setTimeout(() => loaderEl.remove(), 450);
  }

  // 8. Resize Handling
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // 9. Frame Loop & Live Telemetry
  const clock = new THREE.Clock();
  let elapsed = 0;
  let fpsSamples = [];
  let jsMsSamples = [];
  let currentFps = 60;
  let currentJsMs = 2.0;

  function stepWorld(dt) {
    elapsed += dt;

    dayNight.update(dt, camera.position, game.isGameCameraActive() ? 'free' : cameraController.mode);
    const dayState = dayNight.getState();

    trafficSignals.update(dt, dayState.cityLightFactor);
    vehicles.update(dt, dayState, pedestrians);
    pedestrians.update(dt, dayState, vehicles);
    livingWorld.update(dt, dayState);
    ambientAudio.updateAtmosphere(dayState.nightFactor, camera.position.y);

    // Sky, water & hero landmark animations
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
      landmarks.animated.lighthouseBeam.rotation.y = elapsed * 0.48;
    }
    for (let i = 0; i < props.animated.boats.length; i++) {
      const b = props.animated.boats[i];
      const ph = b.userData.phase || 0;
      b.position.y = 0.14 + Math.sin(elapsed * 1.3 + ph) * 0.08;
      b.rotation.z = Math.sin(elapsed * 1.1 + ph) * 0.028;
    }

    return dayState;
  }

  function renderFrame(dt) {
    const f0 = performance.now();
    if (!game.isGameCameraActive()) {
      cameraController.update(dt);
    }
    const dayState = stepWorld(dt);
    game.update(dt, dayState, currentFps);

    // Re-sync vehicle instances AFTER player/police/mission moved cars so zero 1-frame lag!
    if (game.state === 'playing' || game.state === 'outcome') {
      vehicles._syncInstances(dayState.cityLightFactor);
    } else {
      lighting.updateShadowFocus(cameraController.target);
      hud.update(camera.position, cameraController.target, cameraController.mode, dayState);
    }

    const jsMs = performance.now() - f0;
    jsMsSamples.push(jsMs);
    if (jsMsSamples.length > 45) jsMsSamples.shift();
    currentJsMs = jsMsSamples.reduce((a, b) => a + b, 0) / jsMsSamples.length;

    // Smart adaptive DPR guard: if sustained FPS dips below 48 on modest integrated laptops,
    // smoothly trim pixelRatio so gameplay stays silky 50+ FPS!
    if (game.state === 'playing' && fpsSamples.length >= 45 && currentFps < 48) {
      game.lowFpsStreak++;
      if (game.lowFpsStreak > 120 && renderer.getPixelRatio() > 0.9) {
        renderer.setPixelRatio(Math.max(0.85, renderer.getPixelRatio() - 0.25));
        game.lowFpsStreak = 0;
      }
    } else {
      game.lowFpsStreak = 0;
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

  // Warm up traffic & pedestrians by 2.5s so opening frame immediately shows flowing traffic & crossings!
  for (let w = 0; w < 50; w++) {
    stepWorld(0.05);
  }
  dayNight.setHour(16.6, false);
  renderFrame(0.016);
  const buildMs = Math.round(performance.now() - t0);

  // Expose structured runtime API for inspection, testing & automated playtesting!
  window.__SOLMARA__ = {
    scene,
    camera,
    renderer,
    cityData,
    cameraController,
    hud,
    dayNight,
    trafficSignals,
    vehicles,
    pedestrians,
    livingWorld,
    game,
    buildMs,
    getStats() {
      const ds = dayNight.getState();
      return {
        fps: Math.round(currentFps),
        jsFrameMs: Math.round(currentJsMs * 100) / 100,
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        buildings: cityData.buildings.length,
        roadNodes: cityData.roadGraph.nodes.length,
        roadEdges: cityData.roadGraph.edges.length,
        vehicles: vehicles.vehicles.length,
        movingVehicles: vehicles.vehicles.filter((v) => !v.isParked && !v.hidden).length,
        pedestrians: pedestrians.pedestrians.length,
        signalIntersections: trafficSignals.intersections.size,
        hour: Math.round(ds.hour * 100) / 100,
        phase: ds.phase,
        gameState: game.state,
        wantedStars: game.police.stars,
        playerHp: Math.round(game.player.hp),
        playerCash: game.player.cash,
        inVehicle: Boolean(game.player.vehicle),
        activeMission: game.missions.activeMission?.def?.title || null,
        completedMissions: game.missions.completedMissions.size,
        stashesFound: game.missions.stashes.filter((s) => s.collected).length,
        buildMs,
      };
    },
    setTimeOfDay(hour, pause = true) {
      dayNight.setHour(hour, pause);
      const ds = dayNight.getState();
      trafficSignals.update(0, ds.cityLightFactor);
      vehicles._syncInstances(ds.cityLightFactor);
      livingWorld.update(0.001, ds);
      lighting.updateShadowFocus(game.getFocusPoint());
      hud.update(camera.position, cameraController.target, cameraController.mode, ds);
      renderer.render(scene, camera);
    },
    stepSimulation(seconds = 1.0, stepDt = 0.04) {
      const steps = Math.max(1, Math.round(seconds / stepDt));
      for (let i = 0; i < steps; i++) {
        renderFrame(stepDt);
      }
    },
    setView(pos, target, mode = 'orbit') {
      cameraController.setPose(pos, target, mode);
      const ds = dayNight.getState();
      lighting.updateShadowFocus(cameraController.target);
      lighting.updateLocalStreetLights(camera.position, props.lampAnchors, ds.cityLightFactor);
      hud.update(camera.position, cameraController.target, cameraController.mode, ds);
      renderer.render(scene, camera);
    },
  };

  animate();
}

initSolmara();
