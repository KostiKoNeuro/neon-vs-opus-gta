/**
 * Solmara: Sun & Sirens — Main Entry Point & Render Loop (Stage 4: The Patch).
 * Loads all CC0 3D GLB models & Poly Haven PBR textures asynchronously, constructs the
 * living Mediterranean harbor city, wires selective HDR Bloom + ACES Riviera Color Grading
 * post-processing, drives Story Mode, Free Mode Sandbox & Watch Mode, and enforces 50+ FPS.
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

import { loadAllAssets } from './assets/assetLoader.js';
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

// Living City Systems
import { DayNightCycle } from './life/dayNightCycle.js';
import { TrafficSignalSystem } from './life/trafficSignals.js';
import { VehicleSystem } from './life/vehicleSystem.js';
import { PedestrianSystem } from './life/pedestrianSystem.js';
import { LivingWorldSystem } from './life/livingWorld.js';

// Open-World Crime Action + Free Mode Sandbox + Localization
import { GameManager } from './game/gameManager.js';
import { t, getLang } from './i18n/i18n.js';

/**
 * Combined ACES Filmic Tone Mapping + Mediterranean Riviera Color Grading +
 * Subtle Speed Edge-Rush + Vignette + Exact sRGB Output ShaderPass (1 fast fullscreen pass!)
 */
const SolmaraGradeShader = {
  uniforms: {
    tDiffuse:      { value: null },
    uExposure:     { value: 1.06 },
    uNightFactor:  { value: 0.0 },
    uSpeedFactor:  { value: 0.0 },
    uCinemaFactor: { value: 0.0 },
    uImpactFlash:  { value: 0.0 },
    uTime:         { value: 0.0 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uExposure;
    uniform float uNightFactor;
    uniform float uSpeedFactor;
    uniform float uCinemaFactor;
    uniform float uImpactFlash;
    uniform float uTime;
    varying vec2 vUv;

    vec3 acesFilmic(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    vec3 linearToSRGB(vec3 c) {
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), c));
    }

    float hashGrain(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);

      // Subtle radial speed-rush sampling at screen edges during high speed / Nitro!
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      if (uSpeedFactor > 0.02) {
        float edgeMask = smoothstep(0.08, 0.42, r2) * uSpeedFactor;
        vec2 dir = centered * (0.014 * edgeMask);
        vec3 s1 = texture2D(tDiffuse, vUv - dir).rgb;
        vec3 s2 = texture2D(tDiffuse, vUv - dir * 2.0).rgb;
        col = col * 0.52 + s1 * 0.30 + s2 * 0.18;
      }

      // Subtle anamorphic edge chromatic aberration on cinema trailer impacts & nitro!
      if (uCinemaFactor > 0.01 && (uImpactFlash > 0.02 || uSpeedFactor > 0.25)) {
        float caAmt = (uImpactFlash * 0.0065 + uSpeedFactor * 0.0022) * r2 * uCinemaFactor;
        vec2 caOff = centered * caAmt;
        col.r = texture2D(tDiffuse, vUv + caOff).r;
        col.b = texture2D(tDiffuse, vUv - caOff).b;
      }

      // ACES Filmic Tone Mapping
      col *= uExposure;
      col = acesFilmic(col);

      // Gentle Mediterranean Riviera Filmic Color Grading (warm golden highlights, crisp coastal shadows)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 warmTint = mix(vec3(1.03, 1.008, 0.968), vec3(1.055, 1.012, 0.945), uCinemaFactor);
      vec3 coolTint = mix(vec3(0.975, 0.998, 1.03), vec3(0.93, 0.975, 1.07), uNightFactor);
      col *= mix(coolTint, warmTint, smoothstep(0.22, 0.80, luma));

      // Gentle saturation & shadow-preserving toe lift (keeps asphalt grain & shadows rich, never crushed black!)
      float l2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l2), col, mix(1.06, 1.13, uCinemaFactor));
      col = pow(max(col, vec3(0.0)), vec3(mix(0.95, 0.97, uCinemaFactor)));

      // Delicate 35mm cinema film grain ONLY in trailer mode
      if (uCinemaFactor > 0.01) {
        float g = (hashGrain(vUv * vec2(1920.0, 1080.0) + fract(uTime * 17.3) * 100.0) - 0.5) * 0.016 * uCinemaFactor;
        col += vec3(g);
      }

      // Soft cinematic vignette
      float vig = 1.0 - r2 * mix(0.20, 0.34, uNightFactor);
      col *= clamp(vig, 0.72, 1.0);

      gl_FragColor = vec4(linearToSRGB(clamp(col, 0.0, 1.0)), 1.0);
    }
  `,
};

function createPostProcessing(renderer, scene, camera) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const rt = new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType,
    samples: 4,
  });

  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(w, h);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  // Half-res selective HDR bloom (threshold > 1.0 so ONLY headlights, taillights, sirens, lamps & sparks glow!)
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5))),
    0.22,
    0.42,
    1.02
  );
  composer.addPass(bloomPass);

  const gradePass = new ShaderPass(SolmaraGradeShader);
  composer.addPass(gradePass);

  const api = {
    enabled: true,
    composer,
    bloomPass,
    gradePass,
    sceneDrawCalls: 0,
    sceneTriangles: 0,
    setEnabled(flag) {
      this.enabled = Boolean(flag);
      renderer.toneMapping = this.enabled ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    },
    setSize(width, height) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(width, height);
      bloomPass.resolution.set(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5)));
    },
    render(dayState, speedFactor = 0, cinemaOpts = null) {
      if (!this.enabled) {
        renderer.render(scene, camera);
        this.sceneDrawCalls = renderer.info.render.calls;
        this.sceneTriangles = renderer.info.render.triangles;
        return;
      }
      const night = dayState?.cityLightFactor || 0;
      const cin = cinemaOpts?.cinemaFactor || 0;
      bloomPass.strength = THREE.MathUtils.lerp(0.18, 0.52, night) + cin * 0.08;
      bloomPass.threshold = THREE.MathUtils.lerp(1.06, 0.90, night);
      gradePass.uniforms.uExposure.value = renderer.toneMappingExposure || 1.06;
      gradePass.uniforms.uNightFactor.value = night;
      gradePass.uniforms.uSpeedFactor.value = speedFactor;
      gradePass.uniforms.uCinemaFactor.value = cin;
      gradePass.uniforms.uImpactFlash.value = cinemaOpts?.impactFlash || 0;
      gradePass.uniforms.uTime.value = cinemaOpts?.time || 0;
      composer.render();
    },
  };

  const origRender = renderPass.render.bind(renderPass);
  renderPass.render = (r, wb, rb, dt, ma) => {
    origRender(r, wb, rb, dt, ma);
    api.sceneDrawCalls = r.info.render.calls;
    api.sceneTriangles = r.info.render.triangles;
  };

  api.setEnabled(true);
  return api;
}

async function initSolmara() {
  const t0 = performance.now();
  const titleEl = document.getElementById('loading-title');
  const statusEl = document.getElementById('loading-status');
  const barFillEl = document.getElementById('loading-bar-fill');
  if (titleEl) titleEl.textContent = t('loading.title');
  if (statusEl) statusEl.textContent = t('loading.subtitle');

  // 1. Renderer Configuration (Soft Shadows + Integrated-GPU Friendly DPR Cap)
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

  // 2. Load All CC0 3D GLB Models & Poly Haven 1K PBR Textures in Parallel!
  const assets = await loadAllAssets(renderer, (done, total) => {
    const pct = Math.round((done / Math.max(1, total)) * 100);
    if (statusEl) statusEl.textContent = t('loading.progress', { pct });
    if (barFillEl) barFillEl.style.width = `${pct}%`;
  });
  if (statusEl) statusEl.textContent = t('loading.building');

  // 3. Scene & Perspective Camera
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.5, 3600);

  // 4. Dynamic 24-Hour Sky Dome, Pre-Baked Day/Sunset/Night PMREM Environments & Shadow Rig
  const sunDir = getSunDirection();
  const sky = createSkyDome(sunDir);
  scene.add(sky.mesh);
  const envMaps = bakeTimeOfDayEnvironments(renderer);
  scene.environment = envMaps.day;
  const lighting = setupLighting(scene, sunDir);

  // 5. Generate Deterministic City Data & Shared PBR Material Library
  const cityData = generateCityData();
  const materials = createMaterialLibrary(renderer, assets);

  // 6. Construct All City Geometry Modules (Upgraded with GLB Props & PBR Roads)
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

  const props = buildFloraAndProps(cityData, materials, assets);
  scene.add(props.group);

  // 7. Living City Systems (Real GLB Vehicles, Animated SkinnedMesh Pedestrians & Traffic Signals)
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

  const vehicles = new VehicleSystem(cityData, materials, trafficSignals, props, assets);
  scene.add(vehicles.group);

  const pedestrians = new PedestrianSystem(cityData, materials, trafficSignals, props, assets);
  scene.add(pedestrians.group);

  // 8. Selective HDR Bloom + Filmic Riviera Color Grading Post-Processing
  const postFx = createPostProcessing(renderer, scene, camera);

  // 9. Camera Controller, Watch HUD, Coastal Audio & Game Manager (Story + Free Mode!)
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
    assets,
    postFx,
  });

  // Remove loading overlay smoothly once first frame is ready
  const loaderEl = document.getElementById('loading-overlay');
  if (loaderEl) {
    loaderEl.classList.add('fade-out');
    setTimeout(() => loaderEl.remove(), 450);
  }

  // 10. Resize Handling
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    postFx.setSize(window.innerWidth, window.innerHeight);
  });

  // 11. Frame Loop & Live Telemetry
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

    const focusPos = game.getFocusPoint();
    trafficSignals.update(dt, dayState.cityLightFactor);
    vehicles.update(dt, dayState, pedestrians);
    pedestrians.update(dt, dayState, vehicles, focusPos);
    livingWorld.update(dt, dayState);
    ambientAudio.updateAtmosphere(dayState.nightFactor, camera.position.y);

    // Sky, water & hero landmark animations
    sky.uniforms.uTime.value = elapsed;
    water.uniforms.uTime.value = elapsed;

    if (landmarks.animated.ferrisWheel) {
      const ang = elapsed * 0.11;
      landmarks.animated.ferrisWheel.rotation.x = ang;
      for (const g of landmarks.animated.ferrisGondolas) {
        g.rotation.x = -ang;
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

  function computeSpeedFxFactor() {
    if (game.state === 'trailer') return game.trailer.speedFxFactor || 0;
    if (game.state !== 'playing' || !game.player.vehicle) return 0;
    const kmh = game.player.vehicle.speed * 3.6;
    const base = THREE.MathUtils.clamp((kmh - 95) / 90, 0, 0.72);
    return THREE.MathUtils.clamp(base + (game.player.turboActive ? 0.55 : 0), 0, 1);
  }

  function renderFrame(dt) {
    const f0 = performance.now();
    let dayState;

    if (game.state === 'trailer') {
      const tr = game.trailer.update(dt);
      const simDt = tr.simDt;
      dayState = stepWorld(simDt);
      game.update(simDt, dayState, currentFps);
      vehicles._syncInstances(dayState.cityLightFactor);
      lighting.updateShadowFocus(game.getFocusPoint());
    } else {
      if (!game.isGameCameraActive()) {
        cameraController.update(dt);
      }
      dayState = stepWorld(dt);
      game.update(dt, dayState, currentFps);

      // Re-sync vehicle instances AFTER player/police/mission moved cars so zero 1-frame lag!
      if (game.state === 'playing' || game.state === 'outcome') {
        vehicles._syncInstances(dayState.cityLightFactor);
      } else {
        lighting.updateShadowFocus(cameraController.target);
        hud.update(camera.position, cameraController.target, cameraController.mode, dayState);
      }
    }

    const jsMs = performance.now() - f0;
    jsMsSamples.push(jsMs);
    if (jsMsSamples.length > 45) jsMsSamples.shift();
    currentJsMs = jsMsSamples.reduce((a, b) => a + b, 0) / jsMsSamples.length;

    // Smart adaptive DPR + PostFX guard: keeps ordinary integrated laptops locked above 50+ FPS!
    if (game.state === 'playing' && fpsSamples.length >= 45 && currentFps < 48) {
      game.lowFpsStreak++;
      if (game.lowFpsStreak > 110) {
        if (renderer.getPixelRatio() > 0.95) {
          renderer.setPixelRatio(Math.max(0.85, renderer.getPixelRatio() - 0.25));
          postFx.setSize(window.innerWidth, window.innerHeight);
          game.lowFpsStreak = 0;
        } else if (postFx.enabled) {
          postFx.setEnabled(false);
          game.lowFpsStreak = 0;
        }
      }
    } else {
      game.lowFpsStreak = 0;
    }

    const cinemaOpts = game.state === 'trailer'
      ? { cinemaFactor: 1.0, impactFlash: game.trailer.impactFlash, time: game.trailer.time }
      : null;
    postFx.render(dayState, computeSpeedFxFactor(), cinemaOpts);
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
    postFx,
    assets,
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
      const stuckCount = vehicles.vehicles.filter(
        (v) => v.aiControlled && !v.isParked && !v.hidden && !v.destroyed && v.stallTimer > 6.0
      ).length;
      return {
        fps: Math.round(currentFps),
        jsFrameMs: Math.round(currentJsMs * 100) / 100,
        drawCalls: postFx.sceneDrawCalls || renderer.info.render.calls,
        triangles: postFx.sceneTriangles || renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        buildings: cityData.buildings.length,
        roadNodes: cityData.roadGraph.nodes.length,
        roadEdges: cityData.roadGraph.edges.length,
        vehicles: vehicles.vehicles.length,
        movingVehicles: vehicles.vehicles.filter((v) => !v.isParked && !v.hidden).length,
        stuckVehicles: stuckCount,
        pedestrians: pedestrians.pedestrians.length,
        signalIntersections: trafficSignals.intersections.size,
        hour: Math.round(ds.hour * 100) / 100,
        phase: ds.phase,
        gameState: game.state,
        lang: getLang(),
        freeMode: game.freeMode,
        worldMapOpen: game.worldMap.isOpen,
        customWaypoint: game.customWaypoint ? { x: Math.round(game.customWaypoint.x), z: Math.round(game.customWaypoint.z) } : null,
        postFx: postFx.enabled,
        quality: game.qualityMode,
        wantedStars: game.police.stars,
        policePursuers: game.police.pursuers.length,
        policeSpotted: game.police.spotted,
        evadeProgress: Math.round(game.police.evadeProgress * 100),
        playerHp: Math.round(game.player.hp),
        playerCash: game.player.cash,
        inVehicle: Boolean(game.player.vehicle),
        carTransition: Boolean(game.player.carTransition),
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
      postFx.render(ds, computeSpeedFxFactor());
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
      postFx.render(ds, 0);
    },
    startTrailer() {
      game.startTrailer();
    },
    stopTrailer() {
      game.stopTrailer();
    },
    seekTrailer(seconds = 0) {
      if (game.state !== 'trailer') game.startTrailer();
      const ds = game.trailer.seek(seconds);
      const cinemaOpts = { cinemaFactor: 1.0, impactFlash: game.trailer.impactFlash, time: game.trailer.time };
      postFx.render(ds, game.trailer.speedFxFactor || 0, cinemaOpts);
      return { time: game.trailer.time, hour: ds.hour, phase: ds.phase };
    },
  };

  // Auto-launch trailer immediately when opened with ?trailer, ?trailer=1, or ?mode=trailer!
  const urlParams = new URLSearchParams(window.location.search);
  const wantTrailer =
    urlParams.has('trailer') && urlParams.get('trailer') !== '0' && urlParams.get('trailer') !== 'false' ||
    (urlParams.get('mode') || '').toLowerCase() === 'trailer';
  if (wantTrailer) {
    game.startTrailer();
  }

  animate();
}

initSolmara();
